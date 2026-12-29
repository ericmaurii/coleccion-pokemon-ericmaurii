// El escáner completo y la cuenta de sus aciertos.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectarEsquinas, enderezar } from './recorte.js';
import { crearHuellas } from './huellas.js';
import { crearLector } from './texto.js';
import { crearIdentificador, cartasConImagen } from './identificar.js';

const INDICE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'indice');
const METODOS = ['texto', 'imagen', 'combinado'];

export function crearEscaner({ bd, catalogo, datos }) {
  const extra = path.join(datos, 'indice');
  const huellas = crearHuellas({ carpetaModelo: path.join(datos, 'modelo'), carpetaIndice: INDICE, indiceExtra: extra });
  const lector = crearLector(datos);
  const identificar = crearIdentificador({ huellas, lector, catalogo });
  const pendientes = new Map();
  let ultimo = 0;

  async function buscarCarta(foto, esquinas, idioma) {
    const { metodos, avisoImagen } = await identificar(await enderezar(foto, esquinas), idioma);
    const escaneo = ++ultimo;
    pendientes.set(escaneo, metodos);
    pendientes.delete(escaneo - 20);
    return { escaneo, aviso: avisoImagen, cartas: await catalogo.porIds(idioma, metodos.combinado.slice(0, 6)) };
  }

  // Al confirmar una carta se apunta en qué puesto la puso cada método. La foto no se guarda.
  function confirmar(escaneo, cartaId) {
    const metodos = pendientes.get(escaneo);
    if (!metodos) return;
    pendientes.delete(escaneo);
    const puestos = METODOS.map((m) => metodos[m].indexOf(cartaId) + 1 || null);
    bd.prepare('INSERT INTO escaneos (fecha, carta_id, texto, imagen, combinado) VALUES (?, ?, ?, ?, ?)')
      .run(new Date().toISOString(), cartaId, ...puestos);
  }

  function aciertos() {
    const filas = bd.prepare('SELECT texto, imagen, combinado FROM escaneos').all();
    const de = (m) => ({
      primera: filas.filter((f) => f[m] === 1).length,
      entreTres: filas.filter((f) => f[m] !== null && f[m] <= 3).length
    });
    return { total: filas.length, ...Object.fromEntries(METODOS.map((m) => [m, de(m)])) };
  }

  // Cartas publicadas después de preparar la app: se calculan sus huellas en segundo plano.
  async function ponerAlDia() {
    try {
      if (!huellas.cargarIndice().size) return;
      const hechas = await huellas.completar(cartasConImagen(await catalogo.lista('es'), await catalogo.lista('en')), extra);
      if (hechas) console.log(`Escáner: añadidas ${hechas} cartas nuevas.`);
    } catch (error) {
      console.log('Escáner: no se pudieron añadir las cartas nuevas ahora (se intentará al volver a arrancar).', error.message);
    }
  }

  return { esquinas: detectarEsquinas, identificar: buscarCarta, confirmar, aciertos, ponerAlDia };
}
