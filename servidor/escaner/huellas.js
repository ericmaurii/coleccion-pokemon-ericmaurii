// Comparación de imágenes: un modelo pequeño (DINOv2), en tu PC, resume cada carta en 384 números.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export const DIMENSIONES = 384;
const LADO = 224;
const MEDIA = [0.485, 0.456, 0.406];
const DESVIACION = [0.229, 0.224, 0.225];

export function crearHuellas({ carpetaModelo, carpetaIndice, indiceExtra }) {
  let modelo;
  function cargarModelo() {
    modelo ??= (async () => {
      const { AutoModel, Tensor, env } = await import('@huggingface/transformers');
      env.cacheDir = carpetaModelo; // se descarga una vez (unos 25 MB)
      return { red: await AutoModel.from_pretrained('Xenova/dinov2-small', { dtype: 'q8' }), Tensor };
    })().catch((error) => { modelo = undefined; throw error; });
    return modelo;
  }

  async function calcular(imagen) {
    const { red, Tensor } = await cargarModelo();
    const rgb = await sharp(imagen).flatten({ background: '#808080' }).resize(LADO, LADO, { fit: 'fill' })
      .removeAlpha().toColourspace('srgb').raw().toBuffer();
    const datos = new Float32Array(3 * LADO * LADO);
    for (let i = 0; i < LADO * LADO; i++) {
      for (let c = 0; c < 3; c++) datos[c * LADO * LADO + i] = (rgb[i * 3 + c] / 255 - MEDIA[c]) / DESVIACION[c];
    }
    const { last_hidden_state: salida } = await red({ pixel_values: new Tensor('float32', datos, [1, 3, LADO, LADO]) });
    const vector = salida.data.slice(0, DIMENSIONES);
    const norma = Math.hypot(...vector) || 1;
    return Int8Array.from(vector, (v) => Math.max(-127, Math.min(127, Math.round((v / norma) * 508))));
  }

  // El índice viene con la app; las cartas nuevas se añaden en la carpeta de datos.
  const leer = (carpeta) => {
    try {
      const ids = JSON.parse(fs.readFileSync(path.join(carpeta, 'ids.json'), 'utf8'));
      const bytes = fs.readFileSync(path.join(carpeta, 'huellas.bin'));
      const vectores = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length);
      return vectores.length === ids.length * DIMENSIONES ? { ids, vectores } : { ids: [], vectores: new Int8Array() };
    } catch {
      return { ids: [], vectores: new Int8Array() };
    }
  };
  let indice;
  function cargarIndice() {
    if (!indice) {
      indice = new Map();
      for (const carpeta of [carpetaIndice, indiceExtra].filter(Boolean)) {
        const { ids, vectores } = leer(carpeta);
        ids.forEach((id, i) => indice.set(id, vectores.subarray(i * DIMENSIONES, (i + 1) * DIMENSIONES)));
      }
    }
    return indice;
  }

  const parecido = (a, b) => {
    let punto = 0, na = 0, nb = 0;
    for (let i = 0; i < DIMENSIONES; i++) { punto += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
    return punto / (Math.sqrt(na * nb) || 1);
  };

  // Calcula las que faltan y las guarda en `destino`.
  async function completar(cartas, destino, avance = () => {}) {
    const faltan = cartas.filter((c) => !cargarIndice().has(c.id));
    if (!faltan.length) return 0;
    await cargarModelo();
    const previo = leer(destino);
    const ids = [...previo.ids];
    const trozos = [Buffer.from(previo.vectores.buffer, previo.vectores.byteOffset, previo.vectores.length)];
    const guardar = () => {
      fs.mkdirSync(destino, { recursive: true });
      fs.writeFileSync(path.join(destino, 'huellas.bin'), Buffer.concat(trozos));
      fs.writeFileSync(path.join(destino, 'ids.json'), JSON.stringify(ids));
    };
    let hechas = 0;
    for (let i = 0; i < faltan.length; i += 16) {
      const bajadas = await Promise.all(faltan.slice(i, i + 16).map(async (c) => {
        try {
          const r = await fetch(`${c.imagen}/low.webp`, { signal: AbortSignal.timeout(30_000) });
          return r.ok ? { id: c.id, datos: Buffer.from(await r.arrayBuffer()) } : null;
        } catch { return null; }
      }));
      for (const b of bajadas.filter(Boolean)) {
        try {
          const v = await calcular(b.datos);
          ids.push(b.id);
          trozos.push(Buffer.from(v.buffer));
          cargarIndice().set(b.id, v);
          hechas++;
        } catch { /* imagen estropeada: se deja sin huella */ }
      }
      if (i % 800 === 0) guardar();
      avance(Math.min(i + 16, faltan.length), faltan.length);
    }
    guardar();
    return hechas;
  }

  return { calcular, cargarIndice, parecido, completar };
}
