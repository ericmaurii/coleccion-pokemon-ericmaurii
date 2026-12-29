// Lectura del texto de la carta (OCR) con Tesseract, sin salir de tu PC.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { ANCHO, ALTO } from './recorte.js';

const require = createRequire(import.meta.url);

export function crearLector(carpeta) {
  let lector;
  function cargar() {
    lector ??= (async () => {
      // Los idiomas vienen con la instalación; Tesseract los quiere juntos en una carpeta.
      const idiomas = path.join(carpeta, 'ocr');
      fs.mkdirSync(idiomas, { recursive: true });
      for (const idioma of ['spa', 'eng']) {
        const origen = path.join(path.dirname(require.resolve(`@tesseract.js-data/${idioma}/package.json`)), '4.0.0_best_int', `${idioma}.traineddata.gz`);
        fs.copyFileSync(origen, path.join(idiomas, `${idioma}.traineddata.gz`));
      }
      const trabajador = await createWorker(['spa', 'eng'], 1, { langPath: idiomas, cachePath: idiomas, gzip: true });
      await trabajador.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: '200' });
      return trabajador;
    })().catch((error) => { lector = undefined; throw error; });
    return lector;
  }

  async function zona(carta, arriba, alto, izquierda = 0, ancho = 1) {
    const trozo = await sharp(carta)
      .extract({ left: Math.round(izquierda * ANCHO), top: Math.round(arriba * ALTO), width: Math.round(ancho * ANCHO), height: Math.round(alto * ALTO) })
      .resize({ width: Math.round(ancho * ANCHO * 3) }).grayscale().normalize().sharpen().png().toBuffer();
    const { data } = await (await cargar()).recognize(trozo);
    return data.text;
  }

  let cola = Promise.resolve();
  // Un solo lector: las fotos se leen de una en una.
  function leer(carta) {
    const tarea = cola.then(async () => ({
      nombre: await zona(carta, 0.02, 0.12),
      pie: `${await zona(carta, 0.89, 0.1, 0, 0.55)}\n${await zona(carta, 0.89, 0.1, 0.45, 0.55)}`
    }));
    cola = tarea.catch(() => {});
    return tarea;
  }

  const cerrar = async () => { if (lector) await (await lector).terminate(); lector = undefined; };
  return { leer, cerrar };
}
