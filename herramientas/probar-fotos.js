// Mide cuántas acierta cada método con fotos reales.
// Pon las fotos en fotos/ con el identificador de la carta como nombre (sv03.5-025.jpg) y ejecuta: npm run probar-fotos
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirBaseDeDatos } from '../servidor/bd.js';
import { crearTcgdex } from '../servidor/tcgdex.js';
import { crearCatalogo } from '../servidor/catalogo.js';
import { crearHuellas } from '../servidor/escaner/huellas.js';
import { crearLector } from '../servidor/escaner/texto.js';
import { crearIdentificador } from '../servidor/escaner/identificar.js';
import { detectarEsquinas, enderezar } from '../servidor/escaner/recorte.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const datos = path.join(raiz, 'datos');
const carpeta = process.argv[2] || path.join(raiz, 'fotos');
const idioma = process.argv[3] || 'es';

const bd = abrirBaseDeDatos(datos);
const catalogo = crearCatalogo({ bd, pedir: crearTcgdex(), carpeta: datos });
const huellas = crearHuellas({ carpetaModelo: path.join(datos, 'modelo'), carpetaIndice: path.join(raiz, 'indice'), indiceExtra: path.join(datos, 'indice') });
const lector = crearLector(datos);
const identificar = crearIdentificador({ huellas, lector, catalogo });

const fotos = fs.existsSync(carpeta) ? fs.readdirSync(carpeta).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)) : [];
const cuenta = { texto: [0, 0], imagen: [0, 0], combinado: [0, 0] };
let detectadas = 0;
for (const archivo of fotos) {
  // "sv03.5-025 (2).jpg" sirve para una segunda foto de la misma carta.
  const id = archivo.replace(/\.[^.]+$/, '').replace(/ \(\d+\)$/, '');
  const foto = fs.readFileSync(path.join(carpeta, archivo));
  const { esquinas, detectada } = await detectarEsquinas(foto);
  detectadas += detectada ? 1 : 0;
  const { metodos } = await identificar(await enderezar(foto, esquinas), idioma);
  const puestos = Object.entries(metodos).map(([m, lista]) => {
    const puesto = lista.indexOf(id) + 1;
    if (puesto === 1) cuenta[m][0]++;
    if (puesto >= 1 && puesto <= 3) cuenta[m][1]++;
    return `${m} ${puesto || '-'}`;
  });
  console.log(`${archivo}: ${detectada ? 'bordes sí' : 'bordes NO'}; puesto: ${puestos.join(', ')}`);
}
await lector.cerrar();
if (!fotos.length) console.log(`No hay fotos en ${carpeta}`);
else {
  console.log(`\n${fotos.length} fotos, bordes detectados en ${detectadas}.`);
  for (const [m, [primera, tres]] of Object.entries(cuenta)) console.log(`${m.padEnd(10)} a la primera ${primera}  entre las tres ${tres}`);
}
