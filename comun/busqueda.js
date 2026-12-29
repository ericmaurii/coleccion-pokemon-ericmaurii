// Descargar colecciones, buscar cartas y montar su ficha. Igual en el PC y en el móvil:
// cada uno decide dónde guarda las copias (`colecciones` y `lista`).
import { DIGITAL, enTandas, sinTildes, numeroLimpio, coleccionDe } from './utiles.js';
import { versionesDe } from './versiones.js';
import { coleccionEs, palabraEs } from './espanol.js';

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

const sinPrecios = ({ conocidas, otras }) => ({
  conocidas: conocidas.map((v) => ({ ...v, precio: null })), otras: otras.map((v) => ({ ...v, precio: null }))
});

export function crearBusqueda({ pedir, colecciones, lista }) {
  const mapaDeColecciones = async (idioma) => new Map((await colecciones(idioma)).map((c) => [c.id, c]));

  // De las japonesas solo se piden las colecciones que hacen falta: todas son más de 200.
  const sueltas = new Map();
  async function coleccionJa(id) {
    if (!sueltas.has(id)) {
      const c = await pedir(`/ja/sets/${encodeURIComponent(id)}`).catch(() => null);
      if (!c) return null;
      sueltas.set(id, { id: c.id, nombre: c.name, siglas: c.abbreviation?.official ?? null, fecha: c.releaseDate ?? null, total: c.cardCount?.official ?? null });
    }
    return sueltas.get(id);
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
        id: c.id, nombre: c.name, numero: c.localId, coleccion: coleccionEs(set.nombre),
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
    let porId = await mapaDeColecciones(idioma);
    let todas = await lista(idioma);
    const soloIngles = new Set();
    if (idioma === 'es') {
      // Las que no se publicaron en español también se encuentran, con su nombre inglés.
      try {
        const tiene = new Set(todas.map((c) => c.id));
        const extra = (await lista('en')).filter((c) => !tiene.has(c.id));
        porId = new Map([...await mapaDeColecciones('en'), ...porId]);
        for (const c of extra) soloIngles.add(c.id);
        todas = [...todas, ...extra];
      } catch { /* sin la lista inglesa se busca solo en español */ }
    }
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
    const encontradas = todas.filter((c) => {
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
    const cartas = (await resumenes(idioma, trozo, porId)).map((c) => ({ ...c, idioma: soloIngles.has(c.id) ? 'en' : idioma }));
    return { total: encontradas.length, cartas };
  }

  // Las japonesas van en colecciones propias, con otros identificadores: se proponen las que
  // son del mismo Pokémon o del mismo ilustrador que la carta elegida, para tocar la que sea.
  async function japonesas(id) {
    const ruta = `/cards/${encodeURIComponent(id)}`;
    const carta = await pedir(`/en${ruta}`) || await pedir(`/es${ruta}`);
    if (!carta) return { total: 0, cartas: [] };
    const filtrar = async (campo, valor) => await pedir(`/ja/cards?${campo}=eq:${encodeURIComponent(valor)}`) || [];
    const [delPokemon, delDibujante] = await Promise.all([
      Promise.all((carta.dexId || []).map((n) => filtrar('dexId', n))).then((l) => l.flat()),
      carta.illustrator ? filtrar('illustrator', carta.illustrator) : []
    ]);
    const dibujante = new Set(delDibujante.map((c) => c.id));
    // Sin número de Pokédex (entrenadores, energías) solo queda el ilustrador.
    const posibles = [...new Map((delPokemon.length ? delPokemon : delDibujante).map((c) => [c.id, c])).values()];

    const [suyas, original] = await Promise.all([
      enTandas([...new Set(posibles.map(coleccionDe))], 8, coleccionJa), mapaDeColecciones('en')
    ]);
    const porId = new Map(suyas.filter(Boolean).map((c) => [c.id, c]));
    const salio = Date.parse(original.get(carta.set?.id)?.fecha || '') || Date.now();
    const lejos = (c) => Math.abs((Date.parse(porId.get(coleccionDe(c))?.fecha || '') || 0) - salio);
    const puntos = (c) => (dibujante.has(c.id) ? 2 : 0) + (c.image ? 1 : 0);
    const validas = posibles.filter((c) => porId.has(coleccionDe(c)))
      .sort((a, b) => puntos(b) - puntos(a) || lejos(a) - lejos(b)).slice(0, 150);
    const cartas = (await resumenes('ja', validas, porId)).map((c) => ({ ...c, idioma: 'ja' }));
    // La misma carta suele coincidir en Pokémon, dibujante y fecha: si solo hay una así, es esa.
    const coincide = (c) => {
      const dias = (salio - Date.parse(porId.get(coleccionDe(c))?.fecha || '')) / 86_400_000;
      return dibujante.has(c.id) && dias >= -30 && dias <= 200;
    };
    const mismas = delPokemon.length ? validas.filter(coincide) : [];
    return { total: validas.length, cartas, exacta: mismas.length === 1 ? cartas.find((c) => c.id === mismas[0].id) : null };
  }

  // Todas las cartas de una colección, para ver cuántas tienes y cuáles faltan.
  async function album(id) {
    let porDefecto = null;
    for (const idioma of ['es', 'en', 'ja']) {
      const c = await pedir(`/${idioma}/sets/${encodeURIComponent(id)}`).catch(() => null);
      if (!c?.cards?.length) continue;
      porDefecto = {
        id: c.id, nombre: coleccionEs(c.name), idioma,
        cartas: c.cards.map((x) => ({ id: x.id, numero: x.localId, nombre: x.name, imagen: x.image || null }))
      };
      break;
    }
    return porDefecto;
  }

  // El nombre en español de un Pokémon japonés sale de su número de Pokédex (el nombre más
  // corto de sus cartas es el de la especie) más la coletilla impresa (ex, V, GX...).
  async function nombreEnEspanol(carta) {
    const especies = await Promise.all((carta.dexId || []).map(async (n) => {
      const cartas = await pedir(`/es/cards?dexId=eq:${encodeURIComponent(n)}`).catch(() => null) || [];
      return cartas.map((c) => c.name).sort((a, b) => a.length - b.length)[0];
    }));
    if (!especies.length || !especies.every(Boolean)) return null;
    const coletilla = carta.name.match(/(V-UNION|VSTAR|VMAX|GX|EX|ex|V)$/)?.[1];
    const region = [['ヒスイ', 'de Hisui'], ['アローラ', 'de Alola'], ['ガラル', 'de Galar'], ['パルデア', 'de Paldea']]
      .find(([marca]) => carta.name.includes(marca))?.[1];
    return [especies.join(' y '), region, coletilla].filter(Boolean).join(' ');
  }

  // Ficha completa de una carta. Las versiones salen de la respuesta en inglés (códigos fijos);
  // rareza y tipos, en español siempre que exista, para que los filtros no se dupliquen.
  async function ficha(idioma, id) {
    const pedirEn = (i) => pedir(`/${i}/cards/${encodeURIComponent(id)}`);
    // Si TCGdex no tiene la carta en ese idioma, se usan los datos en español (o en inglés):
    // lo que manda es el idioma de la carta que tienes en la mano.
    let carta = null;
    let fuente;
    for (fuente of [...new Set([idioma, 'es', 'en', 'ja'])]) {
      carta = await pedirEn(fuente);
      if (carta) break;
    }
    if (!carta || carta.image?.includes(`/${DIGITAL}/`)) return null;
    const prestada = fuente !== idioma;
    const japonesa = fuente === 'ja';
    const otraCarta = prestada && (idioma === 'ja' || japonesa); // oriental y occidental no son la misma
    const opcional = async (i) => {
      if (i === fuente) return carta;
      if (japonesa) return null; // las japonesas van en colecciones propias
      try { return await pedirEn(i); } catch { return null; }
    };
    const [ingles, espanol] = await Promise.all([opcional('en'), opcional('es')]);
    const comun = espanol || carta;
    const imagen = carta.image || ingles?.image || espanol?.image || null;
    // Los identificadores de colección son los mismos en occidente: no hace falta descargar la
    // lista de cada idioma (tarda) solo para la fecha y las siglas.
    const delSet = async (i) => (await colecciones(i)).find((c) => c.id === carta.set.id);
    const set = japonesa ? await coleccionJa(carta.set.id) : await delSet('es') || await delSet('en');
    return {
      id: carta.id, idioma, nombre: carta.name, nombreEs: japonesa ? await nombreEnEspanol(carta) : null, prestada, numero: carta.localId,
      coleccionId: carta.set.id, coleccion: coleccionEs(carta.set.name), coleccionFecha: set?.fecha ?? null,
      siglas: set?.siglas ?? null, totalColeccion: carta.set.cardCount?.official ?? null,
      rareza: comun.rarity && !['None', 'Ninguno', 'Ninguna'].includes(comun.rarity) ? palabraEs(comun.rarity) : null,
      categoria: palabraEs(comun.category ?? null), tipos: (comun.types || []).map(palabraEs),
      imagen, imagenIdioma: imagen ? (carta.image ? fuente : ingles?.image ? 'en' : 'es') : null,
      // El precio de una occidental no vale para una japonesa: es otra carta.
      versiones: otraCarta ? sinPrecios(versionesDe(ingles || carta)) : versionesDe(ingles || carta)
    };
  }

  return { buscar, porIds, ficha, japonesas, album };
}
