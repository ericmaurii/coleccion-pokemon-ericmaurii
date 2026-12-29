// Traduce las versiones que da TCGdex a las que elige el jugador.
const TIPOS = { normal: 'normal', holo: 'holo', reverse: 'reverse', básico: 'normal', reversa: 'reverse' };
const ETIQUETA_TIPO = { normal: 'Normal', holo: 'Holo', reverse: 'Reverse holo' };
const DETALLES = {
  unlimited: 'Tirada ilimitada', shadowless: 'Sin sombra', '1999-2000-copyright': 'Copyright 1999-2000',
  'no-e-reader': 'Sin e-Reader', jumbo: 'Tamaño gigante', 'set-logo': 'Sello de la colección',
  'pre-release': 'Sello de presentación', staff: 'Sello Staff', snowflake: 'Sello copo de nieve',
  '25th-celebration': 'Sello 25 aniversario', '30th-anniversary': 'Sello 30 aniversario',
  'player-rewards-program': 'Sello Player Rewards', 'pokemon-together': 'Sello Pokémon Together',
  cosmos: 'Brillo cosmos', 'cracked-ice': 'Brillo hielo roto',
  energy: 'Brillo energía', gold: 'Brillo dorado', masterball: 'Brillo Master Ball',
  pokeball: 'Brillo Poké Ball', quickball: 'Brillo Veloz Ball', rainbow: 'Brillo arcoíris'
};
const detalle = (codigo) => DETALLES[codigo] || codigo.replaceAll('-', ' ');

export const claveVersion = (v) => [v.tipo, v.primeraEdicion ? 1 : 0, v.extra].join('|');

export function etiquetaVersion(v) {
  return [ETIQUETA_TIPO[v.tipo], v.primeraEdicion && 'Primera edición', v.extra].filter(Boolean).join(' · ');
}

function version(tipo, primeraEdicion = false, extra = '', cardmarketId = null) {
  const v = { tipo, primeraEdicion, extra, cardmarketId };
  return { ...v, clave: claveVersion(v), etiqueta: etiquetaVersion(v) };
}

// Devuelve las versiones que constan para la carta y, aparte, las básicas que no constan
// (los datos pueden estar incompletos y la carta que tienes en la mano manda).
export function versionesDe(carta) {
  const conocidas = new Map();
  const apuntar = (v) => { if (!conocidas.has(v.clave)) conocidas.set(v.clave, v); };

  for (const d of carta.variants_detailed || []) {
    const tipo = TIPOS[d.type];
    if (!tipo) continue;
    const sellos = d.stamp || [];
    const extra = [d.subtype, ...sellos.filter((s) => s !== '1st-edition'), d.foil, d.size === 'jumbo' && d.size]
      .filter(Boolean).map(detalle).join(' · ');
    apuntar(version(tipo, sellos.includes('1st-edition'), extra, d.thirdParty?.cardmarket ?? null));
  }

  if (!conocidas.size) {
    const tiene = carta.variants || {};
    for (const tipo of ['normal', 'holo', 'reverse']) {
      if (!tiene[tipo]) continue;
      apuntar(version(tipo));
      if (tiene.firstEdition && tipo !== 'reverse') apuntar(version(tipo, true));
    }
  }

  const otras = [
    version('normal'), version('holo'), version('reverse'),
    version('normal', true), version('holo', true)
  ].filter((v) => !conocidas.has(v.clave));
  return { conocidas: [...conocidas.values()], otras };
}
