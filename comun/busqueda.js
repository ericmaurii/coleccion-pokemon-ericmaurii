// Descargar colecciones, buscar cartas y montar su ficha. Igual en el PC y en el móvil:
// cada uno decide dónde guarda las copias (`colecciones` y `lista`).
import { DIGITAL, enTandas, sinTildes, numeroLimpio, coleccionDe } from './utiles.js';
import { versionesDe } from './versiones.js';

export async function descargarColecciones(pedir, idioma) {
  const series = (await pedir(`/${idioma}/series`) || []).filter((s) => s.id !== DIGITAL);
  const detalles = await enTandas(series, 6, (s) => pedir(`/${idioma}/series/${encodeURIComponent(s.id)}`));
  const ids = detalles.flatMap((s) => (s?.sets || []).map((c) => c.id));
  const colecciones = (await enTandas(ids, 8, (id) => pedir(`/${idioma}/sets/${encodeURIComponent(id)}`))).filter(Boolean);
  return colecciones.map((c) => ({
    id: c.id, nombre: c.name, siglas: c.abbreviation?.official ?? null, serie: c.serie?.name ?? null,
    fecha: c.releaseDate ?? null, total: c.cardCount?.official ?? null
  })).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || a.nombre.localeCompare(b.nombre));
}

export function crearBusqueda({ pedir, colecciones, lista }) {
  const mapaDeColecciones = async (idioma) => new Map((await colecciones(idioma)).map((c) => [c.id, c]));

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
    const porId = await mapaDeColecciones(idioma);
    const cartas = new Map((await lista(idioma)).map((c) => [c.id, c]));
    return resumenes(idioma, ids.map((id) => cartas.get(id)).filter(Boolean), porId);
  }

  async function buscar({ idioma, texto = '', coleccion = '', numero = '', pagina = 1 }) {
    const porId = await mapaDeColecciones(idioma);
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

  return { buscar, porIds, ficha };
}
