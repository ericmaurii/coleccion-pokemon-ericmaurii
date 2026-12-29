// Encontrar la carta en la foto y enderezarla, con OpenCV (PC y móvil).
export const ANCHO = 600;
export const ALTO = 825;

// Devuelve las esquinas en orden: arriba-izquierda, arriba-derecha, abajo-derecha, abajo-izquierda.
export function ordenar(puntos) {
  const porSuma = [...puntos].sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  const [primera, tercera] = [porSuma[0], porSuma[3]];
  const [segunda, cuarta] = puntos.filter((p) => p !== primera && p !== tercera).sort((a, b) => (a[1] - a[0]) - (b[1] - b[0]));
  return [primera, segunda, tercera, cuarta];
}

// Lado corto entre lado largo de un cuadrilátero con las esquinas en orden.
export function proporcion(p) {
  const lado = (a, b) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]);
  const [a, b] = [(lado(0, 1) + lado(2, 3)) / 2, (lado(1, 2) + lado(3, 0)) / 2];
  return Math.min(a, b) / (Math.max(a, b) || 1);
}

const tipo = (cv, canales) => (canales === 4 ? cv.CV_8UC4 : cv.CV_8UC3);

export function detectar(cv, { data, ancho, alto, canales }) {
  const sobrantes = [];
  const usar = (m) => { sobrantes.push(m); return m; };
  try {
    const original = usar(cv.matFromArray(alto, ancho, tipo(cv, canales), data));
    const gris = usar(new cv.Mat());
    cv.cvtColor(original, gris, canales === 4 ? cv.COLOR_RGBA2GRAY : cv.COLOR_RGB2GRAY);
    // Con poca luz el borde de la carta casi no destaca: se reparte antes el contraste.
    cv.normalize(gris, gris, 0, 255, cv.NORM_MINMAX);
    cv.GaussianBlur(gris, gris, new cv.Size(5, 5), 0);
    // Se prueban todos los umbrales antes de elegir: con uno alto a veces solo se ve el marco del
    // dibujo, y quedarse con él recortaba la carta por dentro.
    const candidatas = [];
    for (const [bajo, altoCanny] of [[50, 150], [20, 60], [8, 24]]) {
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
        if (area < ancho * alto * 0.08) continue;
        const poligono = usar(new cv.Mat());
        cv.approxPolyDP(casco, poligono, 0.03 * cv.arcLength(casco, true), true);
        if (poligono.rows !== 4) continue;
        const puntos = ordenar([0, 1, 2, 3].map((n) => [poligono.data32S[n * 2], poligono.data32S[n * 2 + 1]]));
        candidatas.push({ area, puntos, forma: proporcion(puntos) });
      }
    }
    // Gana la más grande con forma de carta (63 × 88 mm); si ninguna la tiene, la más grande.
    const mayor = (lista) => lista.reduce((m, c) => (!m || c.area > m.area ? c : m), null);
    const mejor = mayor(candidatas.filter((c) => c.forma > 0.63 && c.forma < 0.82)) || mayor(candidatas);
    const esquinas = mejor
      ? mejor.puntos.map(([x, y]) => [x / ancho, y / alto])
      : [[0.1, 0.08], [0.9, 0.08], [0.9, 0.92], [0.1, 0.92]];
    return { esquinas, detectada: Boolean(mejor) };
  } finally {
    for (const m of sobrantes) m.delete();
  }
}

// Endereza la carta marcada por las esquinas (fracciones de 0 a 1) a ANCHO×ALTO.
export function enderezar(cv, { data, ancho, alto, canales }, esquinas) {
  let puntos = esquinas.map(([x, y]) => [x * ancho, y * alto]);
  const lado = (a, b) => Math.hypot(puntos[a][0] - puntos[b][0], puntos[a][1] - puntos[b][1]);
  // Si la carta está tumbada, se gira para que quede de pie.
  if (lado(0, 1) > lado(1, 2)) puntos = [puntos[3], puntos[0], puntos[1], puntos[2]];
  const origen = cv.matFromArray(4, 1, cv.CV_32FC2, puntos.flat());
  const destino = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, ANCHO, 0, ANCHO, ALTO, 0, ALTO]);
  const entrada = cv.matFromArray(alto, ancho, tipo(cv, canales), data);
  const matriz = cv.getPerspectiveTransform(origen, destino);
  const salida = new cv.Mat();
  try {
    cv.warpPerspective(entrada, salida, matriz, new cv.Size(ANCHO, ALTO), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
    return new Uint8Array(salida.data);
  } finally {
    for (const m of [origen, destino, entrada, matriz, salida]) m.delete();
  }
}
