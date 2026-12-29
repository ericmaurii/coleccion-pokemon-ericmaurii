// Escaneo en vivo: la cámara busca la carta, dispara sola, la reconoce y espera un toque para
// guardar. Nunca guarda sin ese toque.
const RECONOCIDA = 0.65; // por debajo, lo que hay delante no se parece a ninguna carta
const QUIETA = 0.025; // cuánto pueden moverse las esquinas entre dos miradas (fracción de la imagen)

export const hayCamara = () => Boolean(navigator.mediaDevices?.getUserMedia);

const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Una carta mide 63 × 88 mm: se descartan otros rectángulos (una pantalla, una mesa...).
function pareceCarta(esquinas, ancho, alto) {
  const p = esquinas.map(([x, y]) => [x * ancho, y * alto]);
  const lado = (a, b) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]);
  const [a, b] = [(lado(0, 1) + lado(2, 3)) / 2, (lado(1, 2) + lado(3, 0)) / 2];
  const proporcion = Math.min(a, b) / Math.max(a, b);
  return proporcion > 0.6 && proporcion < 0.85;
}

export async function escanearEnVivo({ h, api, avisar, euros, imagenDeCarta, idioma: elegido, idiomas, estados, aMano, japonesa }) {
  const idioma = elegido === 'ja' ? 'es' : elegido; // las japonesas no se reconocen
  let flujo;
  try {
    flujo = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false
    });
  } catch {
    throw new Error('No puedo usar la cámara. Permite el acceso en los ajustes del navegador o usa «Subir una foto».');
  }

  const video = h('video', { playsinline: true, muted: true, autoplay: true });
  const marco = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
  const capa = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  capa.append(marco);
  const pie = h('div', { class: 'pie', 'aria-live': 'polite' });
  const panel = h('div', { class: 'vivo' }, h('div', { class: 'visor' }, video, capa, h('div', { class: 'haz' })), pie);
  document.body.append(panel);
  video.muted = true;
  video.srcObject = flujo;

  let abierto = true;
  let guardadas = 0;
  let modo = 'buscando'; // 'buscando' | 'ocupado' | 'resultado' | 'esperando'
  let anterior = null;
  let quietas = 0;
  let huellaVista = null; // miniatura de la última carta atendida, para no repetirla
  let ultimaVista = null;
  let forzar = false;

  function cerrar() {
    if (!abierto) return;
    abierto = false;
    flujo.getTracks().forEach((t) => t.stop());
    panel.remove();
    window.removeEventListener('hashchange', cerrar);
    if (guardadas) avisar(guardadas === 1 ? '1 carta guardada.' : `${guardadas} cartas guardadas.`);
  }
  window.addEventListener('hashchange', cerrar);

  const botonCerrar = () => h('button', { type: 'button', onclick: cerrar }, 'Terminar');
  function mensaje(texto) {
    pie.replaceChildren(h('p', {}, texto), h('div', { class: 'botones' },
      h('button', { type: 'button', class: 'principal', onclick: () => { forzar = true; modo = 'buscando'; } }, 'Capturar ya'),
      botonCerrar()));
  }
  let textoActual = '';
  const decir = (texto) => { if (texto !== textoActual) { textoActual = texto; mensaje(texto); } };

  function foto(maximo, calidad) {
    const escala = Math.min(1, maximo / Math.max(video.videoWidth, video.videoHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(video.videoWidth * escala);
    lienzo.height = Math.round(video.videoHeight * escala);
    lienzo.getContext('2d').drawImage(video, 0, 0, lienzo.width, lienzo.height);
    return { lienzo, base64: lienzo.toDataURL('image/jpeg', calidad).split(',')[1] };
  }

  function miniatura(lienzo, esquinas) {
    const xs = esquinas.map((p) => p[0] * lienzo.width);
    const ys = esquinas.map((p) => p[1] * lienzo.height);
    const mini = document.createElement('canvas');
    [mini.width, mini.height] = [12, 16];
    const ctx = mini.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(lienzo, Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0, 0, 12, 16);
    const { data } = ctx.getImageData(0, 0, 12, 16);
    return Array.from({ length: 192 }, (_, i) => (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3);
  }
  const distinta = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length > 18;

  function seguir(siguiente) {
    huellaVista = ultimaVista;
    modo = 'esperando';
    textoActual = '';
    decir(siguiente);
  }

  async function mostrar(r, dudosa = false) {
    modo = 'resultado';
    marco.setAttribute('points', '');
    textoActual = '';
    navigator.vibrate?.(60);
    // El idioma se lee mientras ya estás viendo la carta.
    let aplicar = () => {};
    let leyendo = Boolean(r.idiomaPendiente);
    r.idiomaPendiente?.then((leido) => {
      leyendo = false;
      if (r.elegidoAMano) return; // manda lo que hayas elegido tú
      if (leido) Object.assign(r, { idioma: leido, idiomaDetectado: true });
      if (abierto) aplicar();
    });
    const elegir = async (carta, lengua = r.idiomaDetectado ? r.idioma : carta.idioma || r.idioma || idioma) => {
      pie.replaceChildren(h('p', {}, `${carta.nombre}…`));
      try {
        const ficha = await api(`/api/cartas/${lengua}/${encodeURIComponent(carta.id)}`);
        if (abierto) confirmar(ficha, carta);
      } catch (error) {
        avisar(error.message);
        if (abierto) seguir('No se pudo cargar. Aparta la carta y vuelve a ponerla.');
      }
    };
    // Las propuestas y, debajo, un buscador: siempre hay forma de dar con la carta sin salir.
    function otras(aviso) {
      const rejilla = h('div', { class: 'rejilla' });
      const pintar = (cartas) => rejilla.replaceChildren(...cartas.map((c) => h('button', { type: 'button', class: 'carta', onclick: () => elegir(c) },
        imagenDeCarta(c.imagen && `${c.imagen}/low.webp`, c.nombre), h('strong', {}, c.nombre),
        h('span', { class: 'suave' }, `${c.coleccion} · ${c.numero}`))));
      pintar(r.cartas);
      let espera;
      let turno = 0;
      const buscar = h('input', { type: 'search', placeholder: 'O escribe el nombre o número', 'aria-label': 'Buscar la carta', oninput: () => {
        clearTimeout(espera);
        espera = setTimeout(async () => {
          const mio = ++turno;
          if (!buscar.value.trim()) return pintar(r.cartas);
          try {
            const { cartas } = await api(`/api/buscar?${new URLSearchParams({ idioma: 'es', texto: buscar.value })}`);
            if (mio === turno) pintar(cartas);
          } catch (error) { avisar(error.message); }
        }, 400);
      } });
      pie.replaceChildren(
        h('p', {}, aviso || 'Toca la tuya:'), buscar, rejilla,
        h('div', { class: 'botones' },
          h('button', { type: 'button', onclick: () => { aMano(r.escaneo); cerrar(); avisar('Búscala por nombre o número.'); } }, 'Añadir a mano'),
          h('button', { type: 'button', onclick: () => seguir('Pon la siguiente carta.') }, 'Saltar')));
    }

    function confirmar(ficha, carta) {
      const { conocidas, otras: resto } = ficha.versiones;
      const lengua = h('select', { 'aria-label': 'Idioma' },
        Object.entries(idiomas).map(([c, n]) => h('option', { value: c }, n)));
      lengua.value = ficha.idioma;
      const aviso = h('p', { class: 'suave' });
      let tocado = false;
      const pintarAviso = () => {
        aviso.textContent = leyendo ? 'Leyendo el idioma…'
          : !r.idiomaDetectado ? 'No he podido leer el idioma: elígelo.' : '';
        aviso.hidden = !aviso.textContent;
      };
      pintarAviso();
      aplicar = () => {
        if (!aviso.isConnected) return; // ya se guardó o se pasó a otra
        pintarAviso();
        if (r.idiomaDetectado && !tocado && r.idioma !== ficha.idioma) elegir(carta, r.idioma);
      };
      lengua.addEventListener('change', async () => {
        tocado = true;
        r.idiomaDetectado = true;
        r.idioma = lengua.value;
        r.elegidoAMano = true;
        leyendo = false;
        try {
          if (lengua.value === 'ja') {
            await japonesa(carta, r.escaneo);
            if (abierto) seguir('Pon la siguiente carta.');
            return;
          }
          const otra = await api(`/api/cartas/${lengua.value}/${encodeURIComponent(carta.id)}`);
          if (abierto) confirmar(otra, carta);
        } catch (error) { // sin conexión: se queda como estaba
          avisar(error.message);
          lengua.value = ficha.idioma;
        }
      });
      const grupo = (titulo, lista) => lista.length > 0 && h('optgroup', { label: titulo },
        lista.map((v) => h('option', { value: v.clave }, v.etiqueta)));
      const version = h('select', { 'aria-label': 'Variante' }, grupo('Versiones que constan', conocidas), grupo('Otras', resto));
      const estado = h('select', { 'aria-label': 'Estado' }, estados.map(([v, n]) => h('option', { value: v }, n)));
      estado.value = localStorage.getItem('estado') || 'NM';
      const cantidad = h('input', { type: 'number', min: 1, max: 9999, inputmode: 'numeric', value: 1, 'aria-label': 'Cantidad' });
      const precio = h('strong', {});
      const pintarPrecio = () => {
        const v = [...conocidas, ...resto].find((x) => x.clave === version.value);
        precio.textContent = v?.precio ? euros(v.precio.trend) : 'sin precio';
      };
      version.addEventListener('change', pintarPrecio);
      pintarPrecio();
      const guardar = h('button', { type: 'button', class: 'principal', onclick: async () => {
        guardar.disabled = true;
        tocado = true; // ya no se recarga la ficha aunque llegue ahora el idioma
        try {
          await api('/api/coleccion', { method: 'POST', body: {
            idioma: ficha.idioma, cartaId: ficha.id, version: version.value, estado: estado.value, cantidad: Number(cantidad.value), escaneo: r.escaneo
          } });
          localStorage.setItem('estado', estado.value);
          guardadas++;
          seguir(`Guardada: ${ficha.nombre}. Pon la siguiente carta.`);
        } catch (error) {
          guardar.disabled = false;
          avisar(error.message);
        }
      } }, '✓ Guardar');
      pie.replaceChildren(...[
        h('div', { class: 'hallada' },
          imagenDeCarta(ficha.imagen && `${ficha.imagen}/low.webp`, ficha.nombre),
          h('div', {}, h('h2', {}, ficha.nombre),
            h('div', { class: 'suave' }, `${ficha.coleccion} · ${ficha.numero}/${ficha.totalColeccion ?? '?'}`),
            precio)),
        aviso,
        h('div', { class: 'campos' }, lengua, version, estado, cantidad),
        h('div', { class: 'botones' }, guardar,
          h('button', { type: 'button', onclick: () => otras() }, 'No es esta'),
          h('button', { type: 'button', onclick: () => seguir('Pon la siguiente carta.') }, 'Saltar'))
      ].filter(Boolean));
    }
    if (dudosa) otras('No estoy segura. Toca la tuya o escribe su nombre:');
    else await elegir(r.cartas[0]);
  }

  async function identificar(esquinas) {
    modo = 'ocupado';
    panel.classList.add('leyendo');
    textoActual = '';
    pie.replaceChildren(h('p', {}, 'Identificando…'), h('div', { class: 'botones' }, botonCerrar()));
    const { base64 } = foto(1600, 0.9);
    const r = await api('/api/escaner/identificar', { method: 'POST', body: { foto: base64, esquinas, idioma, rapido: true } });
    panel.classList.remove('leyendo');
    if (!abierto) return;
    await mostrar(r, !r.cartas.length || r.confianza < RECONOCIDA);
  }

  async function mirar() {
    if (modo === 'resultado' || modo === 'ocupado' || !video.videoWidth) return;
    const { lienzo, base64 } = foto(640, 0.7);
    const { esquinas, detectada } = await api('/api/escaner/esquinas', { method: 'POST', body: { foto: base64 } });
    if (!abierto || modo === 'resultado' || modo === 'ocupado') return;
    const hay = detectada && pareceCarta(esquinas, lienzo.width, lienzo.height);

    // El contorno se dibuja en las mismas medidas que el vídeo, que se ve entero.
    capa.setAttribute('viewBox', `0 0 ${lienzo.width} ${lienzo.height}`);
    marco.setAttribute('points', hay ? esquinas.map(([x, y]) => `${x * lienzo.width},${y * lienzo.height}`).join(' ') : '');

    if (forzar) {
      forzar = false;
      const usar = hay ? esquinas : [[0.1, 0.08], [0.9, 0.08], [0.9, 0.92], [0.1, 0.92]];
      ultimaVista = miniatura(lienzo, usar);
      return identificar(usar);
    }
    if (!hay) {
      anterior = null;
      quietas = Math.min(quietas, 0);
      if (modo === 'esperando') { modo = 'buscando'; textoActual = ''; }
      return decir('Pon una carta delante, sobre un fondo liso.');
    }
    const vista = miniatura(lienzo, esquinas);
    if (modo === 'esperando') {
      if (!distinta(vista, huellaVista)) return;
      modo = 'buscando';
    }
    const quieta = anterior && esquinas.every(([x, y], i) => Math.hypot(x - anterior[i][0], y - anterior[i][1]) < QUIETA);
    anterior = esquinas;
    quietas = quieta ? quietas + 1 : Math.min(quietas, 0);
    decir('Sujeta quieta…');
    if (quietas >= 1) {
      quietas = 0;
      ultimaVista = vista;
      await identificar(esquinas);
    }
  }

  mensaje('Preparando el escáner… la primera vez tarda (mejor con wifi).');
  await video.play().catch(() => {});
  (async () => {
    let fallos = 0;
    while (abierto) {
      try {
        if (!document.hidden) await mirar();
        fallos = 0;
      } catch (error) {
        if (++fallos >= 3) { avisar(error.message); cerrar(); break; }
        modo = 'buscando';
        textoActual = '';
      }
      await pausa(80);
    }
  })();
}
