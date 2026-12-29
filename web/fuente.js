// Precios de cartas gradeadas: ventas reales en eBay que reúne PokemonPriceTracker, consultadas con
// la clave gratuita del propio usuario. Solo hay cartas en inglés.
export const clave = () => localStorage.getItem('claveGradeadas') || '';

export function leerVentas(json) {
  const carta = Array.isArray(json?.data) ? json.data[0] : json?.data;
  const bloque = carta?.ebay?.salesByGrade || carta?.ebay || {};
  const filas = [];
  for (const [nombre, v] of Object.entries(bloque)) {
    const m = nombre.match(/^(psa|cgc|bgs|sgc|tag|ace)[ _-]?(\d+(?:[._]5)?)$/i);
    if (!m) continue;
    const precio = [v?.smartMarketPrice?.price, v?.smartMarketPrice, v?.medianPrice, v?.averagePrice, v?.avg].find((x) => typeof x === 'number' && x > 0);
    if (precio) filas.push({ empresa: m[1].toUpperCase(), nota: Number(m[2].replace('_', '.')), precio, ventas: v?.count ?? v?.salesCount ?? null });
  }
  return filas.sort((a, b) => a.empresa.localeCompare(b.empresa) || b.nota - a.nota);
}

export async function ventasDe(cartaId) {
  const en = await fetch(`https://api.tcgdex.net/v2/en/cards/${encodeURIComponent(cartaId)}`).then((r) => (r.ok ? r.json() : null));
  const tienda = en?.pricing?.tcgplayer || {};
  const producto = Object.values(tienda).find((v) => v?.productId)?.productId;
  if (!producto) throw Object.assign(new Error('No sé identificar esta carta en la fuente de gradeadas (solo tiene cartas en inglés).'), { sinDato: true });
  const r = await fetch(`https://www.pokemonpricetracker.com/api/v2/cards?tcgPlayerId=${producto}&includeEbay=true`, { headers: { Authorization: `Bearer ${clave()}` } });
  if (r.status === 401 || r.status === 403) throw new Error('La clave no vale. Revísala.');
  if (r.status === 429) throw new Error('Has gastado las consultas gratis de hoy. Mañana vuelven.');
  if (!r.ok) throw new Error(`La fuente de gradeadas no responde (${r.status}).`);
  return leerVentas(await r.json());
}
