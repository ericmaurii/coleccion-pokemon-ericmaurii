// Encuentra la carta en la foto y la endereza.
import sharp from 'sharp';
import cvModulo from '@techstark/opencv-js';

export const ANCHO = 600;
export const ALTO = 825;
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
  return { data, ancho: info.width, alto: info.height };
}

// Devuelve las esquinas en orden: arriba-izquierda, arriba-derecha, abajo-derecha, abajo-izquierda.
export function ordenar(puntos) {
  const porSuma = [...puntos].sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  const [primera, tercera] = [porSuma[0], porSuma[3]];
  const [segunda, cuarta] = puntos.filter((p) => p !== primera && p !== tercera).sort((a, b) => (a[1] - a[0]) - (b[1] - b[0]));
  return [primera, segunda, tercera, cuarta];
}

export async function detectarEsquinas(foto) {
  const { cv } = await cargarCv();
  const { data, ancho, alto } = await pixeles(foto, 700);
  const sobrantes = [];
  const usar = (m) => { sobrantes.push(m); return m; };
  try {
    const original = usar(cv.matFromArray(alto, ancho, cv.CV_8UC3, data));
    const gris = usar(new cv.Mat());
    cv.cvtColor(original, gris, cv.COLOR_RGB2GRAY);
    cv.GaussianBlur(gris, gris, new cv.Size(5, 5), 0);
    let mejor = null;
    for (const [bajo, altoCanny] of [[50, 150], [20, 60]]) {
      const bordes = usar(new cv.Mat());
      cv.Canny(gris, bordes, bajo, altoCanny);
      cv.dilate(bordes, bordes, usar(cv.Mat.ones(3, 3, cv.CV_8U)));
      const contornos = usar(new cv.MatVector());
      cv.findContours(bordes, contornos, usar(new cv.Mat()), cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < contornos.size(); i++) {
        const contorno = usar(contornos.get(i));
        const casco = usar(new cv.Mat());
        cv.convexHull(contorno, casco);
        const area = cv.contourArea(casco);
        if (area < ancho * alto * 0.12 || (mejor && area <= mejor.area)) continue;
        const poligono = usar(new cv.Mat());
        cv.approxPolyDP(casco, poligono, 0.03 * cv.arcLength(casco, true), true);
        if (poligono.rows !== 4) continue;
        const puntos = [0, 1, 2, 3].map((n) => [poligono.data32S[n * 2], poligono.data32S[n * 2 + 1]]);
        mejor = { area, puntos };
      }
      if (mejor) break;
    }
    const esquinas = mejor
      ? ordenar(mejor.puntos).map(([x, y]) => [x / ancho, y / alto])
      : [[0.1, 0.08], [0.9, 0.08], [0.9, 0.92], [0.1, 0.92]];
    return { esquinas, detectada: Boolean(mejor) };
  } finally {
    for (const m of sobrantes) m.delete();
  }
}

// Endereza la carta marcada por las esquinas (fracciones de 0 a 1) a un PNG de 600×825.
export async function enderezar(foto, esquinas) {
  const { cv } = await cargarCv();
  const { data, ancho, alto } = await pixeles(foto, 1600);
  let puntos = esquinas.map(([x, y]) => [x * ancho, y * alto]);
  const lado = (a, b) => Math.hypot(puntos[a][0] - puntos[b][0], puntos[a][1] - puntos[b][1]);
  // Si la carta está tumbada, se gira para que quede de pie.
  if (lado(0, 1) > lado(1, 2)) puntos = [puntos[3], puntos[0], puntos[1], puntos[2]];
  const origen = cv.matFromArray(4, 1, cv.CV_32FC2, puntos.flat());
  const destino = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, ANCHO, 0, ANCHO, ALTO, 0, ALTO]);
  const entrada = cv.matFromArray(alto, ancho, cv.CV_8UC3, data);
  const matriz = cv.getPerspectiveTransform(origen, destino);
  const salida = new cv.Mat();
  try {
    cv.warpPerspective(entrada, salida, matriz, new cv.Size(ANCHO, ALTO), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
    return await sharp(Buffer.from(salida.data), { raw: { width: ANCHO, height: ALTO, channels: 3 } }).png().toBuffer();
  } finally {
    for (const m of [origen, destino, entrada, matriz, salida]) m.delete();
  }
}
