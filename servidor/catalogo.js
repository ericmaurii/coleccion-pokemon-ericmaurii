// El catálogo en el PC: copia local de colecciones y listas de cartas.
import fs from 'node:fs';
import path from 'node:path';
import { transaccion } from './bd.js';
import { DIA } from '../comun/utiles.js';
import { crearBusqueda, descargarColecciones } from '../comun/busqueda.js';

export { IDIOMAS } from '../comun/utiles.js';

export function crearCatalogo({ bd, pedir, carpeta }) {
  const listas = new Map();
  const enCurso = new Map();
  const unaVez = (clave, funcion) => {
    if (!enCurso.has(clave)) enCurso.set(clave, funcion().finally(() => enCurso.delete(clave)));
    return enCurso.get(clave);
  };

  async function guardarColecciones(idioma) {
    const colecciones = await descargarColecciones(pedir, idioma);
    const guardar = bd.prepare(`INSERT OR REPLACE INTO colecciones
      (id, idioma, nombre, siglas, serie, fecha, total_oficial) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    transaccion(bd, () => {
      for (const c of colecciones) guardar.run(c.id, idioma, c.nombre, c.siglas, c.serie, c.fecha, c.total);
      bd.prepare('INSERT OR REPLACE INTO sincronizaciones VALUES (?, ?)')
        .run(`colecciones-${idioma}`, new Date().toISOString());
    });
  }

  async function colecciones(idioma) {
    const marca = bd.prepare('SELECT fecha FROM sincronizaciones WHERE clave = ?').get(`colecciones-${idioma}`);
    if (!marca || Date.now() - Date.parse(marca.fecha) > 7 * DIA) {
      try {
        await unaVez(`colecciones-${idioma}`, () => guardarColecciones(idioma));
      } catch (error) {
        if (!marca) throw error; // sin copia previa no hay nada que enseñar
      }
    }
    return bd.prepare(`SELECT id, nombre, siglas, serie, fecha, total_oficial AS total FROM colecciones
      WHERE idioma = ? ORDER BY fecha DESC, nombre`).all(idioma);
  }

  // Lista breve de todas las cartas de un idioma: con ella se busca sin distinguir tildes.
  async function lista(idioma) {
    const archivo = path.join(carpeta, 'catalogo', `cartas-${idioma}.json`);
    let copia = listas.get(idioma);
    if (!copia && fs.existsSync(archivo)) {
      try {
        copia = { fecha: fs.statSync(archivo).mtimeMs, cartas: JSON.parse(fs.readFileSync(archivo, 'utf8')) };
        listas.set(idioma, copia);
      } catch { /* copia estropeada: se vuelve a descargar */ }
    }
    if (copia && Date.now() - copia.fecha < DIA) return copia.cartas;
    try {
      return await unaVez(`cartas-${idioma}`, async () => {
        const cartas = await pedir(`/${idioma}/cards`) || [];
        fs.mkdirSync(path.dirname(archivo), { recursive: true });
        fs.writeFileSync(archivo, JSON.stringify(cartas));
        listas.set(idioma, { fecha: Date.now(), cartas });
        return cartas;
      });
    } catch (error) {
      if (copia) return copia.cartas;
      throw error;
    }
  }

  return { colecciones, lista, ...crearBusqueda({ pedir, colecciones, lista }) };
}
