// En qué idioma está escrita una carta, a partir del texto leído.
import { sinTildes } from './utiles.js';

// Las palabras de la franja de debilidad y retirada pesan más: salen en casi todas las cartas.
const PALABRAS = {
  es: [['debilidad', 'retirada'], ['entrenador', 'baraja', 'rival', 'carta', 'cartas', 'puedes', 'moneda', 'puntos', 'cuando', 'los', 'las', 'monedas', 'puede', 'sale', 'cara', 'lanza', 'defensor', 'banca', 'activo', 'proximo']],
  en: [['weakness', 'retreat'], ['your', 'the', 'opponent', 'deck', 'damage', 'this', 'each', 'you', 'with', 'card']],
  fr: [['faiblesse', 'retraite'], ['votre', 'adversaire', 'dresseur', 'degats', 'vous', 'une', 'les', 'des', 'cette', 'pioche']],
  de: [['schwache', 'ruckzug', 'resistenz'], ['deinem', 'deines', 'gegner', 'gegners', 'karte', 'karten', 'schaden', 'dein', 'und', 'diese']],
  it: [['debolezza', 'ritirata', 'resistenza'], ['avversario', 'allenatore', 'mazzo', 'danni', 'tuo', 'questo', 'puoi', 'della', 'carta', 'gli']],
  pt: [['fraqueza', 'recuo', 'recuar'], ['oponente', 'baralho', 'treinador', 'voce', 'seu', 'sua', 'pode', 'uma', 'nao']]
};

// Admite una letra mal leída en las palabras largas.
function casi(leida, buscada) {
  if (leida === buscada) return true;
  if (buscada.length < 7 || Math.abs(leida.length - buscada.length) > 1) return false;
  let i = 0;
  while (i < leida.length && leida[i] === buscada[i]) i++;
  const resto = (a, b) => leida.slice(a) === buscada.slice(b);
  return resto(i + 1, i + 1) || resto(i + 1, i) || resto(i, i + 1);
}

// Devuelve el idioma, o null si no está claro.
export function detectarIdioma(texto) {
  const leidas = [...new Set(sinTildes(texto).split(/[^a-z]+/).filter((p) => p.length >= 3))];
  const puntos = Object.entries(PALABRAS).map(([idioma, [claves, otras]]) => {
    const hay = (p) => leidas.some((l) => casi(l, p));
    return [idioma, claves.filter(hay).length * 3 + otras.filter(hay).length];
  }).sort((a, b) => b[1] - a[1]);
  const [[primero, n], [, segundo]] = puntos;
  return n >= 2 && n > segundo ? primero : null;
}
