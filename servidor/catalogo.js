// El catálogo: lo que existe según TCGdex (colecciones y cartas), con copia local.
import fs from 'node:fs';
import path from 'node:path';
import { transaccion } from './bd.js';
import { versionesDe } from './versiones.js';

export const IDIOMAS = { es: 'Español', en: 'Inglés', ja: 'Japonés', fr: 'Francés', de: 'Alemán', it: 'Italiano', pt: 'Portugués' };
const DIGITAL = 'tcgp'; // Pokémon TCG Pocket: cartas del juego de móvil, no físicas
const DIA = 24 * 60 * 60 * 1000;

export const sinTildes = (texto) => String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const numeroLimpio = (n) => String(n).trim().toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1');
const coleccionDe = (carta) => carta.id.slice(0, -(String(carta.localId).length + 1));

async function enTandas(lista, tamano, funcion) {
  const resultados = [];
  for (let i = 0; i < lista.length; i += tamano) {
    resultados.push(...await Promise.all(lista.slice(i, i + tamano).map(funcion)));
  }
  return resultados;
}

export function crearCatalogo({ bd, pedir, carpeta }) {
  const listas = new Map();
  const enCurso = new Map();
  const unaVez = (clave, funcion) => {
    if (!enCurso.has(clave)) enCurso.set(clave, funcion().finally(() => enCurso.delete(clave)));
    return enCurso.get(clave);
  };

  async function descargarColecciones(idioma) {
    const series = (await pedir(`/${idioma}/series`) || []).filter((s) => s.id !== DIGITAL);
    const detalles = await enTandas(series, 6, (s) => pedir(`/${idioma}/series/${encodeURIComponent(s.id)}`));
    const ids = detalles.flatMap((s) => (s?.sets || []).map((c) => c.id));
    const colecciones = (await enTandas(ids, 8, (id) => pedir(`/${idioma}/sets/${encodeURIComponent(id)}`))).filter(Boolean);
    const guardar = bd.prepare(`INSERT OR REPLACE INTO colecciones
      (id, idioma, nombre, siglas, serie, fecha, total_oficial) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    transaccion(bd, () => {
      for (const c of colecciones) {
        guardar.run(c.id, idioma, c.name, c.abbreviation?.official ?? null, c.serie?.name ?? null,
          c.releaseDate ?? null, c.cardCount?.official ?? null);
      }
      bd.prepare('INSERT OR REPLACE INTO sincronizaciones VALUES (?, ?)')
        .run(`colecciones-${idioma}`, new Date().toISOString());
    });
  }

  async function colecciones(idioma) {
    const marca = bd.prepare('SELECT fecha FROM sincronizaciones WHERE clave = ?').get(`colecciones-${idioma}`);
    if (!marca || Date.now() - Date.parse(marca.fecha) > 7 * DIA) {
      try {
        await unaVez(`colecciones-${idioma}`, () => descargarColecciones(idioma));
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

  async function buscar({ idioma, texto = '', coleccion = '', numero = '', pagina = 1 }) {
    const porId = new Map((await colecciones(idioma)).map((c) => [c.id, c]));
    let nombre = texto.trim();
    let total = null;
    // "025/165" (o solo "25") escrito en el buscador es un número, no un nombre.
    const escrito = (numero.trim() || nombre).match(/^([A-Za-z]{0,4}\d{1,4}[a-z]?)(?:\s*\/\s*[A-Za-z]{0,4}(\d{1,4}))?$/);
    if (escrito) {
      if (!numero.trim()) nombre = '';
      numero = escrito[1];
      total = escrito[2] ? Number(escrito[2]) : null;
    }
    if (!nombre && !numero.trim() && !coleccion) return { total: 0, cartas: [] };

    const buscado = sinTildes(nombre);
    const encontradas = (await lista(idioma)).filter((c) => {
      const set = porId.get(coleccionDe(c));
      if (!set) return false;
      if (coleccion && set.id !== coleccion) return false;
      if (total !== null && set.total !== total) return false;
      if (numero.trim() && numeroLimpio(c.localId) !== numeroLimpio(numero)) return false;
      return !buscado || sinTildes(c.name).includes(buscado);
    });
    encontradas.sort((a, b) => {
      const [x, y] = [porId.get(coleccionDe(a)), porId.get(coleccionDe(b))];
      return (y.fecha || '').localeCompare(x.fecha || '')
        || String(a.localId).localeCompare(String(b.localId), 'es', { numeric: true });
    });

    const trozo = encontradas.slice((pagina - 1) * 60, pagina * 60);
    return { total: encontradas.length, cartas: await resumenes(idioma, trozo, porId) };
  }

  // Los datos que se enseñan de cada resultado (búsqueda y escáner).
  async function resumenes(idioma, trozo, porId) {
    let ingles;
    if (idioma !== 'en' && idioma !== 'ja' && trozo.some((c) => !c.image)) {
      try {
        ingles = new Map((await lista('en')).map((c) => [c.id, c.image]));
      } catch { /* sin imagen de repuesto */ }
    }
    return trozo.map((c) => {
      const set = porId.get(coleccionDe(c));
      const imagen = c.image || ingles?.get(c.id) || null;
      return {
        id: c.id, nombre: c.name, numero: c.localId, coleccion: set.nombre,
        siglas: set.siglas, totalColeccion: set.total, imagen,
        imagenEnIngles: !c.image && Boolean(imagen)
      };
    });
  }

  async function porIds(idioma, ids) {
    const porId = new Map((await colecciones(idioma)).map((c) => [c.id, c]));
    const cartas = new Map((await lista(idioma)).map((c) => [c.id, c]));
    return resumenes(idioma, ids.map((id) => cartas.get(id)).filter(Boolean), porId);
  }

  // Ficha completa de una carta. Las versiones salen de la respuesta en inglés (códigos fijos);
  // rareza y tipos, en español siempre que exista, para que los filtros no se dupliquen.
  async function ficha(idioma, id) {
    const pedirEn = (i) => pedir(`/${i}/cards/${encodeURIComponent(id)}`);
    const carta = await pedirEn(idioma);
    if (!carta || carta.image?.includes(`/${DIGITAL}/`)) return null;
    const opcional = async (i) => {
      if (i === idioma) return carta;
      if (idioma === 'ja') return null; // las japonesas van en colecciones propias
      try { return await pedirEn(i); } catch { return null; }
    };
    const [ingles, espanol] = await Promise.all([opcional('en'), opcional('es')]);
    const comun = espanol || carta;
    const imagen = carta.image || ingles?.image || null;
    const set = (await colecciones(idioma)).find((c) => c.id === carta.set.id);
    return {
      id: carta.id, idioma, nombre: carta.name, numero: carta.localId,
      coleccionId: carta.set.id, coleccion: carta.set.name, coleccionFecha: set?.fecha ?? null,
      siglas: set?.siglas ?? null, totalColeccion: carta.set.cardCount?.official ?? null,
      rareza: comun.rarity && !['None', 'Ninguno', 'Ninguna'].includes(comun.rarity) ? comun.rarity : null,
      categoria: comun.category ?? null, tipos: comun.types || [],
      imagen, imagenIdioma: imagen ? (carta.image ? idioma : 'en') : null,
      versiones: versionesDe(ingles || carta)
    };
  }

  return { colecciones, lista, buscar, porIds, ficha };
}
