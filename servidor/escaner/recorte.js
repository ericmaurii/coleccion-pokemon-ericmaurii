// En el PC: abrir la foto con sharp y pasarla a las cuentas comunes de OpenCV.
import sharp from 'sharp';
import cvModulo from '@techstark/opencv-js';
import { ANCHO, ALTO, detectar, enderezar as enderezarPixeles } from '../../comun/recorte.js';

export { ANCHO, ALTO };
let cvListo;
function cargarCv() {
  cvListo ??= new Promise((listo) => {
    if (cvModulo instanceof Promise) cvModulo.then((cv) => listo({ cv }));
    else if (cvModulo.Mat) listo({ cv: cvModulo });
    else cvModulo.onRuntimeInitialized = () => listo({ cv: cvModulo });
  });
  return cvListo; // envuelto en un objeto: el módulo de OpenCV no se puede devolver suelto en una promesa
}

async function pixeles(foto, maximo) {
  const { data, info } = await sharp(foto, { limitInputPixels: 50e6 }).rotate()
    .resize(maximo, maximo, { fit: 'inside', withoutEnlargement: true })
    .removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  return { data, ancho: info.width, alto: info.height, canales: 3 };
}

export async function detectarEsquinas(foto) {
  const { cv } = await cargarCv();
  return detectar(cv, await pixeles(foto, 700));
}

export async function enderezar(foto, esquinas) {
  const { cv } = await cargarCv();
  const salida = enderezarPixeles(cv, await pixeles(foto, 1600), esquinas);
  return sharp(Buffer.from(salida), { raw: { width: ANCHO, height: ALTO, channels: 3 } }).png().toBuffer();
}
