/* Hilo aparte para lo pesado del escáner (OpenCV y el modelo), así la pantalla no se congela. */
/* global importScripts, cv */
importScripts('../vendor/opencv.js');

const base = new URL('../', self.location.href).href;
let listo;
function preparar() {
  listo ??= (async () => {
    const [recorte, huella, transformers] = await Promise.all([
      import('../comun/recorte.js'), import('../comun/huella.js'), import('../vendor/transformers/transformers.min.js')
    ]);
    // Todo se sirve desde esta misma web: no se conecta con nadie más.
    const { env, AutoModel, Tensor } = transformers;
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.localModelPath = `${base}modelo/`;
    env.backends.onnx.wasm.wasmPaths = `${base}vendor/ort/`;
    env.backends.onnx.wasm.numThreads = 1;
    const opencv = await new Promise((ok) => {
      if (cv instanceof Promise) cv.then((m) => ok({ m }));
      else if (cv.Mat) ok({ m: cv });
      else cv.onRuntimeInitialized = () => ok({ m: cv });
    });
    const red = await AutoModel.from_pretrained('Xenova/dinov2-small', { dtype: 'q8' });
    return { cv: opencv.m, recorte, huella, red, Tensor };
  })().catch((error) => { listo = undefined; throw error; });
  return listo;
}

function pixeles(mapa, maximo) {
  const escala = Math.min(1, maximo / Math.max(mapa.width, mapa.height));
  const [ancho, alto] = [Math.round(mapa.width * escala), Math.round(mapa.height * escala)];
  const ctx = new OffscreenCanvas(ancho, alto).getContext('2d');
  ctx.drawImage(mapa, 0, 0, ancho, alto);
  return { data: ctx.getImageData(0, 0, ancho, alto).data, ancho, alto, canales: 4 };
}

async function huellaDe({ huella, red, Tensor }, lienzo, girada) {
  const { LADO, entradaDelModelo, comprimir } = huella;
  const ctx = new OffscreenCanvas(LADO, LADO).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (girada) { ctx.translate(LADO, LADO); ctx.rotate(Math.PI); }
  ctx.drawImage(lienzo, 0, 0, LADO, LADO);
  const datos = entradaDelModelo(ctx.getImageData(0, 0, LADO, LADO).data, 4);
  const { last_hidden_state: salida } = await red({ pixel_values: new Tensor('float32', datos, [1, 3, LADO, LADO]) });
  return comprimir(salida.data);
}

let indice;
async function cargarIndice(dimensiones) {
  if (!indice) {
    const [ids, bytes] = await Promise.all([
      fetch(`${base}indice/ids.json`).then((r) => r.json()),
      fetch(`${base}indice/huellas.bin`).then((r) => r.arrayBuffer())
    ]);
    const vectores = new Int8Array(bytes);
    if (vectores.length !== ids.length * dimensiones) throw new Error('El índice de imágenes está incompleto.');
    indice = new Map(ids.map((id, i) => [id, vectores.subarray(i * dimensiones, (i + 1) * dimensiones)]));
  }
  return indice;
}

const tareas = {
  async esquinas({ mapa }) {
    const m = await preparar();
    return m.recorte.detectar(m.cv, pixeles(mapa, 700));
  },
  // Devuelve la carta enderezada y cuánto se parece a cada carta candidata.
  async comparar({ mapa, esquinas, ids }) {
    const m = await preparar();
    const { ANCHO, ALTO, enderezar } = m.recorte;
    const salida = enderezar(m.cv, pixeles(mapa, 1600), esquinas);
    const lienzo = new OffscreenCanvas(ANCHO, ALTO);
    lienzo.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(salida.buffer), ANCHO, ALTO), 0, 0);
    const huellas = await cargarIndice(m.huella.DIMENSIONES);
    const vistas = [await huellaDe(m, lienzo, false), await huellaDe(m, lienzo, true)];
    const parecidos = [];
    for (const id of ids) {
      const h = huellas.get(id);
      if (h) parecidos.push([id, Math.max(...vistas.map((v) => m.huella.parecido(v, h)))]);
    }
    return { parecidos, carta: lienzo.transferToImageBitmap() };
  }
};

self.onmessage = async ({ data: { numero, tarea, datos } }) => {
  try {
    const resultado = await tareas[tarea](datos);
    self.postMessage({ numero, resultado }, resultado.carta ? [resultado.carta] : []);
  } catch (error) {
    self.postMessage({ numero, error: String(error?.message || error) });
  }
};
