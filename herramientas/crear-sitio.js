// Junta en sitio/ la web que funciona sola en el móvil (para GitHub Pages). Uso: npm run sitio
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sitio = path.join(raiz, 'sitio');
const de = (...p) => path.join(raiz, ...p);
const a = (...p) => path.join(sitio, ...p);
const copiar = (origen, destino) => {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.cpSync(origen, destino, { recursive: true });
};
const modulos = (...p) => de('node_modules', ...p);

fs.rmSync(sitio, { recursive: true, force: true });
for (const f of ['estilos.css', 'app.js', 'vivo.js', 'mercado.js', 'moneda.js', 'gradeo.js', 'codigo.js', 'fuente.js', 'nube.js', 'listas.js', 'ayuda.js', 'iconos.js']) copiar(de('web', f), a(f));
copiar(de('comun'), a('comun'));
copiar(de('web', 'fuentes'), a('fuentes'));
for (const f of ['almacen.js', 'nucleo.js', 'escaner.js', 'trabajador.js', 'api.js']) copiar(de('movil', f), a('movil', f));
fs.writeFileSync(a('api.js'), "export * from './movil/api.js';\n");
const fecha = new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' });
fs.writeFileSync(a('movil', 'api.js'), fs.readFileSync(a('movil', 'api.js'), 'utf8').replace('__FECHA__', fecha));
copiar(de('movil', 'manifest.webmanifest'), a('manifest.webmanifest'));
for (const lado of [180, 192, 512]) await sharp(de('movil', 'icono.svg')).resize(lado, lado).png().toFile(a(`icono-${lado}.png`));

const html = fs.readFileSync(de('web', 'index.html'), 'utf8').replace('<link rel="icon" href="data:,">', `<link rel="icon" href="icono-192.png">
  <link rel="apple-touch-icon" href="icono-180.png">
  <link rel="manifest" href="manifest.webmanifest">
  <meta name="apple-mobile-web-app-capable" content="yes">`);
fs.writeFileSync(a('index.html'), html);

// Librerías del escáner, servidas por la propia web.
copiar(modulos('@techstark', 'opencv-js', 'dist', 'opencv.js'), a('vendor', 'opencv.js'));
copiar(modulos('@huggingface', 'transformers', 'dist', 'transformers.min.js'), a('vendor', 'transformers', 'transformers.min.js'));
// El motor del modelo en su versión ligera. De fábrica reserva hasta 4 GB de memoria y el iPhone
// se niega («Out of memory»): se le deja un tope de 512 MB, de sobra para este modelo.
for (const f of ['ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.mjs']) {
  copiar(modulos('onnxruntime-web', 'dist', f), a('vendor', 'ort', f));
}
const motor = a('vendor', 'ort', 'ort-wasm-simd-threaded.mjs');
const codigo = fs.readFileSync(motor, 'utf8');
if (!codigo.includes('maximum:65536')) throw new Error('El motor ha cambiado: revisa el tope de memoria.');
fs.writeFileSync(motor, codigo.replaceAll('maximum:65536', 'maximum:8192'));
for (const f of ['tesseract.min.js', 'worker.min.js']) copiar(modulos('tesseract.js', 'dist', f), a('vendor', 'tesseract', f));
for (const f of fs.readdirSync(modulos('tesseract.js-core')).filter((n) => /lstm.*\.(js|wasm)$/.test(n))) {
  copiar(modulos('tesseract.js-core', f), a('vendor', 'tesseract-core', f));
}
for (const i of ['spa', 'eng']) copiar(modulos('@tesseract.js-data', i, '4.0.0_best_int', `${i}.traineddata.gz`), a('vendor', 'idiomas', `${i}.traineddata.gz`));

// Lector de códigos de barras de las fundas (aparte del escáner, para no volver a bajar este).
copiar(modulos('zxing-wasm', 'dist', 'iife', 'reader', 'index.js'), a('codigo', 'lector.js'));
copiar(modulos('zxing-wasm', 'dist', 'reader', 'zxing_reader.wasm'), a('codigo', 'zxing_reader.wasm'));

const modelo = de('datos', 'modelo', 'Xenova', 'dinov2-small');
if (!fs.existsSync(modelo)) throw new Error('Falta el modelo: ejecuta antes "npm run indice".');
copiar(modelo, a('modelo', 'Xenova', 'dinov2-small'));
copiar(de('indice'), a('indice'));
fs.writeFileSync(a('.nojekyll'), '');

// La versión cambia cuando cambia algún archivo: así el móvil sabe que hay novedades.
const resumen = (archivos) => {
  const hash = createHash('sha256');
  for (const f of archivos.sort()) hash.update(f).update(fs.readFileSync(a(f)));
  return hash.digest('hex').slice(0, 12);
};
const todos = fs.readdirSync(sitio, { recursive: true }).filter((f) => fs.statSync(a(f)).isFile()).map((f) => f.split(path.sep).join('/'));
const esPesado = (f) => /^(vendor|modelo|indice)\//.test(f);
const ligeros = todos.filter((f) => !esPesado(f) && f !== '.nojekyll');
const sw = fs.readFileSync(de('movil', 'sw.js'), 'utf8')
  .replace('__VERSION__', resumen([...ligeros]))
  .replace('__PESADO__', resumen(todos.filter((f) => /^(vendor|modelo)\//.test(f))))
  .replace('__INDICE__', resumen(todos.filter((f) => f.startsWith('indice/'))))
  .replace('__ARCHIVOS__', JSON.stringify(['./', ...ligeros]));
fs.writeFileSync(a('sw.js'), sw);
console.log(`Web preparada en sitio/ (${todos.length + 1} archivos)`);
