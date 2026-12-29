// Genera indice/ (las huellas de todas las cartas con imagen). Uso: npm run indice
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearTcgdex } from '../servidor/tcgdex.js';
import { crearHuellas } from '../servidor/escaner/huellas.js';
import { cartasConImagen } from '../servidor/escaner/identificar.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pedir = crearTcgdex();
const carpeta = path.join(raiz, 'indice');
const cartas = cartasConImagen(await pedir('/es/cards'), await pedir('/en/cards'));
console.log(`${cartas.length} cartas con imagen`);
// Dos índices: la carta entera y solo el dibujo (para las cartas en otro idioma).
for (const soloArte of [false, true]) {
  const huellas = crearHuellas({ carpetaModelo: path.join(raiz, 'datos', 'modelo'), carpetaIndice: carpeta, soloArte });
  let aviso = 0;
  const hechas = await huellas.completar(cartas, carpeta, (n, total) => {
    if (n - aviso >= 1000 || n === total) { aviso = n; console.log(`${n}/${total}`); }
  });
  console.log(`${soloArte ? 'Dibujo' : 'Carta'}: añadidas ${hechas}`);
}
