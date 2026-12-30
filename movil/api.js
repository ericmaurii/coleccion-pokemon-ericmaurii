// Las mismas "direcciones" que ofrece el servidor del PC, atendidas dentro del móvil.
import { IDIOMAS, ESTADOS, hoy } from '../comun/utiles.js';
import { abrirAlmacen } from './almacen.js';
import { crearNucleo } from './nucleo.js';
import { crearEscaner } from './escaner.js';
import { clave, ventasDe } from '../fuente.js';
import { configurada, subir } from '../nube.js';
import { coleccionEs } from '../comun/espanol.js';
import { cargarCambio, hayDolar, deDolares } from '../moneda.js';

async function pedir(ruta) {
  let respuesta;
  try {
    respuesta = await fetch(`https://api.tcgdex.net/v2${ruta}`, { signal: AbortSignal.timeout(20_000) });
    if (respuesta.status === 404) return null;
    if (respuesta.ok) return await respuesta.json();
  } catch {
    throw new Error('No se pudo conectar con TCGdex. Revisa la conexión a internet.');
  }
  throw new Error(`TCGdex respondió con un error (${respuesta.status}). Prueba dentro de un rato.`);
}

// Precio de una gradeada en euros, según las ventas que da la fuente.
async function buscarGradeada(cartaId, empresa, nota) {
  if (!clave()) return undefined;
  await cargarCambio();
  if (!hayDolar()) return undefined;
  const fila = (await ventasDe(cartaId)).find((f) => f.empresa === empresa && f.nota === nota);
  return fila ? deDolares(fila.precio) : null;
}
// Precios de cajas y sobres que se publican con la app (quedan guardados para usarlos sin conexión).
const cajas = () => fetch('mercado/cajas.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
const nucleo = crearNucleo({ almacen: abrirAlmacen(), pedir, buscarGradeada, cajas });
const escaner = crearEscaner(nucleo);

const RUTAS = [
  ['GET', /^\/api\/opciones$/, () => ({ idiomas: IDIOMAS, estados: ESTADOS, cambiarIdioma: true, prepararEscaner: true, mercado: true })],
  ['POST', /^\/api\/coleccion\/sitio$/, ({ body }) => nucleo.ponerSitio(body)],
  ['POST', /^\/api\/sellado\/(\d+)\/vender$/, ({ p, body }) => nucleo.venderSellado(Number(p[0]), body)],
  ['GET', /^\/api\/busco-cerrado$/, () => nucleo.buscoCerrado()],
  ['POST', /^\/api\/busco-cerrado$/, ({ body }) => nucleo.apuntarCerrado(body)],
  ['PUT', /^\/api\/busco-cerrado\/(\d+)$/, ({ p, body }) => nucleo.cambiarBuscoCerrado(Number(p[0]), body)],
  ['DELETE', /^\/api\/busco-cerrado\/(\d+)$/, ({ p }) => nucleo.borrarBuscoCerrado(Number(p[0]))],
  ['GET', /^\/api\/sellado$/, () => nucleo.sellado()],
  ['POST', /^\/api\/sellado$/, ({ body }) => nucleo.anadirSellado(body)],
  ['PUT', /^\/api\/sellado\/(\d+)$/, ({ p, body }) => nucleo.cambiarSellado(Number(p[0]), body)],
  ['DELETE', /^\/api\/sellado\/(\d+)$/, ({ p }) => nucleo.borrarSellado(Number(p[0]))],
  ['GET', /^\/api\/busco$/, () => nucleo.busco()],
  ['POST', /^\/api\/busco$/, ({ body }) => nucleo.apuntar(body)],
  ['PUT', /^\/api\/busco\/(\d+)$/, ({ p, body }) => nucleo.cambiarBusco(Number(p[0]), body)],
  ['DELETE', /^\/api\/busco\/(\d+)$/, ({ p }) => nucleo.borrarBusco(Number(p[0]))],
  ['POST', /^\/api\/busco\/faltan$/, ({ body }) => nucleo.apuntarFaltan(body)],
  ['GET', /^\/api\/ventas$/, () => nucleo.ventas()],
  ['DELETE', /^\/api\/ventas\/(\d+)$/, ({ p }) => nucleo.deshacerVenta(Number(p[0]))],
  ['POST', /^\/api\/coleccion\/(\d+)\/vender$/, ({ p, body }) => nucleo.vender(Number(p[0]), body)],
  ['GET', /^\/api\/cambios$/, () => nucleo.cambios()],
  ['GET', /^\/api\/vistos$/, () => nucleo.vistos()],
  ['PUT', /^\/api\/vistos$/, ({ body }) => nucleo.anotarVisto(body)],
  ['POST', /^\/api\/gradeadas\/actualizar$/, () => { nucleo.actualizarGradeadas(true); return {}; }],
  ['GET', /^\/api\/gradeadas$/, () => nucleo.gradeadas()],
  ['DELETE', /^\/api\/gradeadas\/(\d+)$/, ({ p }) => nucleo.borrarGradeada(Number(p[0]))],
  ['GET', /^\/api\/colecciones$/, async ({ q }) => (await nucleo.colecciones(q.idioma)).map((c) => ({ ...c, nombre: coleccionEs(c.nombre) }))],
  ['GET', /^\/api\/japonesas$/, ({ q }) => nucleo.japonesas(q.id)],
  ['GET', /^\/api\/albumes\/([^/]+)$/, async ({ p }) => {
    const album = await nucleo.album(decodeURIComponent(p[0]));
    if (!album) throw new Error('No se pudo cargar esa colección.');
    return album;
  }],
  ['GET', /^\/api\/buscar$/, ({ q }) => nucleo.buscar({ ...q, pagina: Number(q.pagina) || 1 })],
  ['GET', /^\/api\/cartas\/([^/]+)\/([^/]+)$/, async ({ p }) => {
    const ficha = await nucleo.ficha(p[0], decodeURIComponent(p[1]));
    if (!ficha) throw new Error('No se encontró esa carta en ese idioma.');
    return ficha;
  }],
  ['GET', /^\/api\/coleccion$/, async () => { await nucleo.completarNombres(); return nucleo.listar(); }],
  ['POST', /^\/api\/coleccion$/, ({ body }) => nucleo.anadir(body)],
  ['GET', /^\/api\/coleccion\/(\d+)$/, ({ p }) => nucleo.ver(Number(p[0]))],
  ['PUT', /^\/api\/coleccion\/(\d+)$/, ({ p, body }) => nucleo.cambiar(Number(p[0]), body)],
  ['DELETE', /^\/api\/coleccion\/(\d+)$/, ({ p }) => nucleo.borrar(Number(p[0]))],
  ['GET', /^\/api\/coleccion\/(\d+)\/precios$/, ({ p }) => nucleo.historialDe(Number(p[0]))],
  ['GET', /^\/api\/precios$/, () => nucleo.resumenPrecios()],
  ['POST', /^\/api\/precios\/actualizar$/, () => { nucleo.actualizar({ todas: true }); return nucleo.resumenPrecios(); }],
  ['PUT', /^\/api\/precios\/ajustes$/, ({ body }) => nucleo.cambiarDias(body.dias)],
  ['GET', /^\/api\/escaner\/aciertos$/, () => nucleo.aciertos()],
  ['POST', /^\/api\/escaner\/preparar$/, () => escaner.calentar()],
  ['POST', /^\/api\/escaner\/esquinas$/, ({ body }) => escaner.esquinas(body.foto)],
  ['POST', /^\/api\/escaner\/identificar$/, ({ body }) => {
    if (body.idioma === 'ja') throw new Error('El escáner no reconoce cartas japonesas: búscalas por colección y número.');
    return escaner.identificar(body.foto, body.esquinas, body.idioma, body.rapido, body.sinIdioma);
  }],
  ['GET', /^\/api\/anterior$/, async () => (await nucleo.hayAnterior()) || {}],
  ['POST', /^\/api\/anterior$/, () => nucleo.deshacerRestauracion()],
  ['GET', /^\/api\/copia$/, () => nucleo.copiaCompleta()],
  ['POST', /^\/api\/importar\/csv$/, ({ body }) => nucleo.importarCsv(body.csv)],
  ['POST', /^\/api\/importar\/copia$/, ({ body }) => nucleo.restaurar(body.copia)]
];

export async function api(direccion, { method = 'GET', body } = {}) {
  const url = new URL(direccion, 'http://local');
  for (const [metodo, patron, funcion] of RUTAS) {
    const p = metodo === method && url.pathname.match(patron);
    if (p) return funcion({ p: p.slice(1), q: Object.fromEntries(url.searchParams), body });
  }
  throw new Error('No existe.');
}

export const imagenPropia = (c, calidad) => (c.imagen ? `${c.imagen}/${calidad}.webp` : null);

async function guardarArchivo(nombre, tipo, contenido) {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  enlace.download = nombre;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 60_000);
}

export const descarga = (que) => ({
  href: '#/copias',
  onclick: async (ev) => {
    ev.preventDefault();
    if (que === 'csv') return guardarArchivo(`mi-coleccion-${hoy()}.csv`, 'text/csv;charset=utf-8', await nucleo.csv());
    await guardarArchivo(`copia-coleccion-${hoy()}.json`, 'application/json', JSON.stringify(await nucleo.copiaCompleta()));
    localStorage.setItem('ultimaCopia', hoy());
    localStorage.setItem('copiaHasta', new Date().toISOString());
  }
});

// La pone crear-sitio.js al publicar; sirve para saber qué versión tiene el móvil.
const VERSION = '__FECHA__';
export const textoCopias = () => {
  const ultima = localStorage.getItem('ultimaCopia');
  return `Versión de la app: ${VERSION}. ` + (configurada() ? 'Tu colección está en este móvil y se copia sola a GitHub. '
      : 'Tu colección está guardada solo en este móvil. Si lo pierdes o borras los datos del navegador, necesitarás una copia: conecta GitHub aquí abajo o descarga una completa a menudo. ')
    + (ultima ? `Última copia descargada: ${new Date(`${ultima}T12:00:00`).toLocaleDateString('es-ES')}.` : 'Todavía no has descargado ninguna.');
};

// Copia automática a GitHub: al abrir la app, al volver y al salir, si algo ha cambiado.
let ultimoIntento = 0;
function copiarSola() {
  if (!configurada() || Date.now() - ultimoIntento < 5 * 60 * 1000) return;
  ultimoIntento = Date.now();
  subir(() => nucleo.copiaCompleta()).catch(() => window.dispatchEvent(new Event('copia-fallida')));
}
export const copiarAhora = () => subir(() => nucleo.copiaCompleta(), { reemplazar: true });

// Los álbumes de tus colecciones quedan guardados, para verlos sin cobertura.
async function guardarAlbumes() {
  for (const id of new Set((await nucleo.listar()).map((c) => c.coleccionId))) await nucleo.album(id);
}

// Las miniaturas de todas tus cartas quedan guardadas (las guarda el «service worker» al pedirlas),
// para que la colección se vea entera sin cobertura aunque nunca hayas bajado hasta el final.
async function guardarImagenes() {
  await navigator.serviceWorker?.ready;
  if (!navigator.serviceWorker?.controller || !navigator.onLine) return;
  const cola = [...new Set((await nucleo.listar()).map((c) => c.imagen).filter(Boolean))];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (cola.length) await fetch(`${cola.pop()}/low.webp`, { mode: 'cors' }).catch(() => {});
  }));
}

// Al abrir la app (y al volver a ella) se ponen al día los precios atrasados.
// Una versión nueva no interrumpe: espera a que no haya ventana, cámara ni nada escribiéndose.
function recargarSinEstorbar() {
  const ocupada = () => document.querySelector('dialog[open], .vivo')
    || (!document.hidden && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName));
  if (ocupada()) setTimeout(recargarSinEstorbar, 3000); else location.reload();
}

export function alArrancar() {
  navigator.storage?.persist?.();
  nucleo.actualizar().finally(copiarSola);
  guardarAlbumes().catch(() => {});
  guardarImagenes().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) copiarSola(); else nucleo.actualizar().finally(copiarSola);
  });
  if ('serviceWorker' in navigator) {
    // Cuando llega una versión nueva se recarga sola: en el móvil la app casi nunca se cierra.
    const habia = navigator.serviceWorker.controller;
    if (habia) navigator.serviceWorker.addEventListener('controllerchange', recargarSinEstorbar, { once: true });
    navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' }).then((registro) => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) registro.update().catch(() => {}); });
    });
  }
}
