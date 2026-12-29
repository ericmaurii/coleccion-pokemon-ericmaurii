// Cuentas de la huella de una imagen, iguales en el PC, el móvil y al preparar el índice.
export const DIMENSIONES = 384;
export const LADO = 224;
// La ventana del dibujo (fracciones de la carta): es igual en todos los idiomas.
export const ARTE = { x: 0.08, y: 0.115, ancho: 0.84, alto: 0.365 };
const MEDIA = [0.485, 0.456, 0.406];
const DESVIACION = [0.229, 0.224, 0.225];

// pixeles: imagen de LADO×LADO con 3 o 4 valores por punto.
export function entradaDelModelo(pixeles, canales) {
  const datos = new Float32Array(3 * LADO * LADO);
  for (let i = 0; i < LADO * LADO; i++) {
    for (let c = 0; c < 3; c++) datos[c * LADO * LADO + i] = (pixeles[i * canales + c] / 255 - MEDIA[c]) / DESVIACION[c];
  }
  return datos;
}

export function comprimir(salida) {
  const vector = salida.slice(0, DIMENSIONES);
  const norma = Math.hypot(...vector) || 1;
  return Int8Array.from(vector, (v) => Math.max(-127, Math.min(127, Math.round((v / norma) * 508))));
}

export function parecido(a, b) {
  let punto = 0, na = 0, nb = 0;
  for (let i = 0; i < DIMENSIONES; i++) { punto += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return punto / (Math.sqrt(na * nb) || 1);
}

// La nota de una carta: a medias entre la carta entera y solo el dibujo.
export const combinar = (entera, dibujo) => (entera + dibujo) / 2;
