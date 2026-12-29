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
    env.backends.onnx.wasm.wasmPaths = {
      mjs: `${base}vendor/ort/ort-wasm-simd-threaded.mjs`, wasm: `${base}vendor/ort/ort-wasm-simd-threaded.wasm`
    };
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

// zona: si se da (fracciones de la carta), solo se mira esa parte.
async function huellaDe({ huella, red, Tensor }, lienzo, girada, zona) {
  const { LADO, entradaDelModelo, comprimir } = huella;
  const ctx = new OffscreenCanvas(LADO, LADO).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (girada) { ctx.translate(LADO, LADO); ctx.rotate(Math.PI); }
  const { x, y, ancho, alto } = zona || { x: 0, y: 0, ancho: 1, alto: 1 };
  ctx.drawImage(lienzo, x * lienzo.width, y * lienzo.height, ancho * lienzo.width, alto * lienzo.height, 0, 0, LADO, LADO);
  const datos = entradaDelModelo(ctx.getImageData(0, 0, LADO, LADO).data, 4);
  const { last_hidden_state: salida } = await red({ pixel_values: new Tensor('float32', datos, [1, 3, LADO, LADO]) });
  return comprimir(salida.data);
}

const indices = new Map();
function cargarIndice(dimensiones, fichero = 'huellas', nombres = 'ids') {
  if (!indices.has(fichero)) {
    indices.set(fichero, (async () => {
      const [ids, bytes] = await Promise.all([
        fetch(`${base}indice/${nombres}.json`).then((r) => r.json()),
        fetch(`${base}indice/${fichero}.bin`).then((r) => r.arrayBuffer())
      ]);
      const vectores = new Int8Array(bytes);
      if (vectores.length !== ids.length * dimensiones) throw new Error('El índice de imágenes está incompleto.');
      return new Map(ids.map((id, i) => [id, vectores.subarray(i * dimensiones, (i + 1) * dimensiones)]));
    })().catch((error) => { indices.delete(fichero); throw error; }));
  }
  return indices.get(fichero);
}
// El índice de los dibujos: sirve para cartas en otro idioma, donde cambia toda la letra.
const cargarArte = (dimensiones) => cargarIndice(dimensiones, 'arte', 'arte-ids');

const tareas = {
  async esquinas({ mapa }) {
    const m = await preparar();
    return m.recorte.detectar(m.cv, pixeles(mapa, 700));
  },
  // Deja cargados el recorte, el modelo y el índice antes del primer escaneo.
  async preparar() {
    const m = await preparar();
    await cargarIndice(m.huella.DIMENSIONES);
    await cargarArte(m.huella.DIMENSIONES);
    await huellaDe(m, new OffscreenCanvas(m.recorte.ANCHO, m.recorte.ALTO).transferToImageBitmap(), false).catch(() => {});
    return {};
  },
  async enderezar({ mapa, esquinas }) {
    const m = await preparar();
    const { ANCHO, ALTO, enderezar } = m.recorte;
    const salida = enderezar(m.cv, pixeles(mapa, 1600), esquinas);
    const lienzo = new OffscreenCanvas(ANCHO, ALTO);
    lienzo.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(salida.buffer), ANCHO, ALTO), 0, 0);
    return { carta: lienzo.transferToImageBitmap() };
  },
  // Cuánto se parece la carta enderezada a cada candidata.
  async comparar({ mapa, ids }) {
    const m = await preparar();
    const [huellas, artes] = await Promise.all([cargarIndice(m.huella.DIMENSIONES), cargarArte(m.huella.DIMENSIONES)]);
    const comparar = async (girada) => {
      const vista = await huellaDe(m, mapa, girada);
      return ids.filter((id) => huellas.has(id)).map((id) => [id, m.huella.parecido(vista, huellas.get(id))]);
    };
    const mejor = (lista) => lista.reduce((n, [, p]) => Math.max(n, p), 0);
    let parecidos = await comparar(false);
    let girada = false;
    // Solo se prueba del revés si derecha no convence: ahorra la mitad del tiempo.
    if (mejor(parecidos) < 0.75) {
      const girados = await comparar(true);
      if (mejor(girados) > mejor(parecidos)) [parecidos, girada] = [girados, true];
    }
    const dibujo = await huellaDe(m, mapa, girada, m.huella.ARTE);
    parecidos = parecidos.map(([id, p]) => [id, artes.has(id) ? m.huella.combinar(p, m.huella.parecido(dibujo, artes.get(id))) : p]);
    return { parecidos, girada };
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
