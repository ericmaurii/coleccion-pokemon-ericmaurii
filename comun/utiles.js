export const IDIOMAS = { es: 'Español', en: 'Inglés', ja: 'Japonés', fr: 'Francés', de: 'Alemán', it: 'Italiano', pt: 'Portugués' };
export const ESTADOS = [
  ['MT', 'Mint', 'perfecta, como recién salida del sobre'],
  ['NM', 'Near Mint', 'casi perfecta, marcas mínimas'],
  ['EX', 'Excellent', 'desgaste leve en bordes o esquinas'],
  ['GD', 'Good', 'desgaste visible'],
  ['LP', 'Light Played', 'bastante usada'],
  ['PL', 'Played', 'muy usada'],
  ['PO', 'Poor', 'dañada: dobleces, roturas o manchas']
];
export const DIGITAL = 'tcgp'; // Pokémon TCG Pocket: cartas del juego de móvil, no físicas
export const DIA = 24 * 60 * 60 * 1000;
export const sinTildes = (texto) => String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const numeroLimpio = (n) => String(n).trim().toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1');
export const coleccionDe = (carta) => carta.id.slice(0, -(String(carta.localId).length + 1));
export const hoy = (fecha = new Date()) => fecha.toLocaleDateString('sv-SE'); // AAAA-MM-DD, hora local
export const redondear = (n) => Math.round(n * 100) / 100;

export async function enTandas(lista, tamano, funcion) {
  const resultados = [];
  for (let i = 0; i < lista.length; i += tamano) {
    resultados.push(...await Promise.all(lista.slice(i, i + tamano).map(funcion)));
  }
  return resultados;
}

// Lo que se escribe en una casilla de dinero, como número con punto: «12,50», «12.50» y «1.250,50»
// valen. Si no es un número se devuelve tal cual, para que se note.
export function conPunto(texto) {
  const t = String(texto).replace(/[\s€$]/g, '');
  if (t.includes(',')) return t.replaceAll('.', '').replace(',', '.');
  return /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replaceAll('.', '') : t;
}
