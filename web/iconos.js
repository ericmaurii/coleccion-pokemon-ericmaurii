// Iconos propios de la app, dibujados a mano en SVG. El contorno toma el color del texto y los
// rellenos usan los colores de la Pokédex. Son dibujos fijos: nunca llevan datos de fuera.
const A = '#ffcb05'; // amarillo
const R = '#e3263a'; // rojo
const Z = '#47b7f5'; // azul
const B = '#fff';
const relleno = (color, d) => `<path fill="${color}" d="${d}"/>`;
const circulo = (color, x, y, r) => `<circle fill="${color}" cx="${x}" cy="${y}" r="${r}"/>`;
const caja = (color, x, y, ancho, alto, radio = 2) => `<rect fill="${color}" x="${x}" y="${y}" width="${ancho}" height="${alto}" rx="${radio}"/>`;
const linea = (d, color = 'currentColor') => `<path stroke="${color}" d="${d}"/>`;
const estrella = 'M12 5.500l1.900 3.900 4.300.6-3.100 3 .7 4.300-3.800-2-3.800 2 .7-4.300-3.100-3 4.300-.6z';

const DIBUJOS = {
  camara: caja(R, 2, 7, 20, 14, 3) + relleno(R, 'M7.500 7l1.500-3h6l1.500 3') + circulo(B, 12, 14, 4.500) + circulo(Z, 12, 14, 2.200) + circulo(A, 18.500, 10.500, 1.200),
  lugar: relleno(R, 'M12 22s-7.500-7-7.500-12.500a7.500 7.500 0 0 1 15 0C19.500 15 12 22 12 22z') + circulo(B, 12, 9.500, 3),
  busco: caja(Z, 4, 2, 16, 20, 2.500) + relleno(A, estrella),
  ayuda: circulo(Z, 12, 12, 10) + linea('M9 9.500a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.100-1.500 2.400', B) + circulo(B, 12, 17.800, 1.300),
  lupa: circulo(Z, 10, 10, 7) + circulo(B, 8, 8, 2) + linea('M15.500 15.500L21 21'),
  album: caja(R, 4, 3, 16, 18) + linea('M8 3v18') + circulo(B, 14, 10, 3.200) + linea('M10.800 10h6.400'),
  repetidas: caja(Z, 3, 3, 12, 16) + caja(A, 9, 6, 12, 16),
  ventas: circulo(A, 12, 12, 10) + linea('M15.500 8.500a5 5 0 1 0 0 7M6.500 10.500h7M6.500 13.500h6', '#111'),
  cerrado: relleno(A, 'M12 2.500l9 4.500v10l-9 4.500-9-4.500V7z') + linea('M3 7l9 4.500L21 7M12 11.500v10') + linea('M7.500 4.800l9 4.500', R),
  rejilla: caja(A, 3, 3, 8, 8) + caja(Z, 13, 3, 8, 8) + caja(Z, 3, 13, 8, 8) + caja(R, 13, 13, 8, 8),
  carpeta: relleno(Z, 'M2 5c4-1.500 7-1 10 1 3-2 6-2.500 10-1v14c-4-1.500-7-1-10 1-3-2-6-2.500-10-1z') + linea('M12 6v14') + caja(A, 4.500, 8, 5, 7, 1) + caja(B, 14.500, 8, 5, 7, 1),
  subida: linea('M3 19h18M5 15l5-5 3 3 6-7M15 6h4v4'),
  luz: relleno(A, 'M5 3h14l-4 7H9z') + caja(R, 9, 10, 6, 11),
  codigo: caja(B, 2, 4, 20, 16) + linea('M6 8v8M9 8v8M11.500 8v8M15 8v8M18 8v8', '#111'),
  info: circulo(Z, 12, 12, 10) + linea('M12 11v6', B) + circulo(B, 12, 7.500, 1.300),
  alerta: relleno(A, 'M12 3l10 18H2z') + linea('M12 9.500v5', '#111') + circulo('#111', 12, 17.500, .9),
  guardar: caja(Z, 3, 3, 18, 18, 3) + caja(B, 7, 3, 10, 6, 1) + caja(A, 7, 13, 10, 8, 1),
  anadir: caja(Z, 4, 2, 16, 20, 2.500) + circulo(A, 12, 12, 5.500) + linea('M12 9v6M9 12h6', '#111'),
  mercado: relleno(R, 'M4 9h16l-1 12H5z') + linea('M8 9V7a4 4 0 0 1 8 0v2') + circulo(B, 12, 15, 2.500),
  copias: relleno(Z, 'M7 19a5 5 0 0 1-.5-10 6 6 0 0 1 11.300 1.500A4.300 4.300 0 0 1 17 19z') + linea('M12 16v-6M9.500 12.500L12 10l2.500 2.500', '#111')
};

export function icono(nombre) {
  const marco = document.createElement('span');
  marco.className = 'ico';
  marco.setAttribute('aria-hidden', 'true');
  marco.innerHTML = `<svg viewBox="0 0 24 24">${DIBUJOS[nombre]}</svg>`;
  return marco;
}
export const NOMBRES = Object.keys(DIBUJOS);
