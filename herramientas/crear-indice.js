// Genera indice/ (las huellas de todas las cartas con imagen). Uso: npm run indice
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearTcgdex } from '../servidor/tcgdex.js';
import { crearHuellas } from '../servidor/escaner/huellas.js';
import { cartasConImagen } from '../servidor/escaner/identificar.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pedir = crearTcgdex();
const huellas = crearHuellas({ carpetaModelo: path.join(raiz, 'datos', 'modelo'), carpetaIndice: path.join(raiz, 'indice') });
const cartas = cartasConImagen(await pedir('/es/cards'), await pedir('/en/cards'));
console.log(`${cartas.length} cartas con imagen`);
let aviso = 0;
const hechas = await huellas.completar(cartas, path.join(raiz, 'indice'), (n, total) => {
  if (n - aviso >= 1000 || n === total) { aviso = n; console.log(`${n}/${total}`); }
});
console.log(`Añadidas ${hechas}`);
