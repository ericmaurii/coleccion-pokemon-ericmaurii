// Lee el código de barras o el QR de la funda de una carta gradeada, con la cámara o desde una foto.

// De lo leído se saca el número de certificado y, si el QR es un enlace, la empresa.
const WEBS = { PSA: /psacard\.com/i, CGC: /cgccards\.com|cgccomics\.com/i, BGS: /beckett\.com/i, SGC: /gosgc\.com|sgccard\.com/i, TAG: /taggrading\.com|taggd\.co/i, ACE: /acegrading\.com/i };
export function interpretar(texto) {
  const t = String(texto || '').trim();
  const empresa = Object.keys(WEBS).find((e) => WEBS[e].test(t)) || '';
  const enEnlace = /^https?:/i.test(t);
  const numeros = (enEnlace ? t.replace(/^https?:\/\/[^/]+/i, '') : t).match(/[A-Z]?\d{5,14}/gi);
  const certificado = numeros ? numeros.at(-1) : '';
  return certificado ? { empresa, certificado } : null;
}

let biblioteca;
function cargar() {
  return (biblioteca ??= new Promise((listo, fallo) => {
    const s = document.createElement('script');
    s.src = 'codigo/lector.js';
    s.onload = () => {
      window.ZXingWASM.prepareZXingModule({ overrides: { locateFile: (f) => new URL(`codigo/${f}`, location.href).href } });
      listo(window.ZXingWASM);
    };
    s.onerror = () => { biblioteca = undefined; fallo(new Error('No se pudo cargar el lector de códigos. Revisa la conexión.')); };
    document.head.append(s);
  }));
}
const OPCIONES = { formats: ['QRCode', 'Code128', 'Code39', 'ITF', 'DataMatrix'], tryHarder: true, maxNumberOfSymbols: 4 };
async function buscar(imagen) {
  const zx = await cargar();
  for (const r of await zx.readBarcodes(imagen, OPCIONES)) {
    const hallado = interpretar(r.text);
    if (hallado) return hallado;
  }
  return null;
}

// Devuelve { empresa, certificado } o null si se cancela.
export function leerCodigo({ h, donde = document.body }) {
  return new Promise((resolver) => {
    let abierto = true;
    let flujo;
    const video = h('video', { playsinline: true, muted: true, autoplay: true });
    const texto = h('p', { 'aria-live': 'polite' }, 'Enfoca el código de barras o el QR de la funda.');
    const foto = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (ev) => {
      const [archivo] = ev.target.files;
      ev.target.value = '';
      if (!archivo) return;
      texto.textContent = 'Leyendo la foto…';
      try {
        const hallado = await buscar(archivo);
        if (hallado) return terminar(hallado);
        texto.textContent = 'No veo ningún código en esa foto. Prueba con una más nítida y de cerca.';
      } catch (error) { texto.textContent = error.message; }
    } });
    const panel = h('div', { class: 'vivo' }, h('div', { class: 'visor' }, video),
      h('div', { class: 'pie' }, texto, h('div', { class: 'botones' },
        h('button', { type: 'button', class: 'principal', onclick: () => foto.click() }, 'Usar una foto'),
        h('button', { type: 'button', onclick: () => terminar(null) }, 'Cancelar')), foto));
    const cerrar = () => terminar(null);
    function terminar(resultado) {
      if (!abierto) return;
      abierto = false;
      flujo?.getTracks().forEach((t) => t.stop());
      panel.remove();
      window.removeEventListener('hashchange', cerrar);
      if (resultado) navigator.vibrate?.(60);
      resolver(resultado);
    }
    window.addEventListener('hashchange', cerrar);
    // Dentro de un diálogo abierto, el panel tiene que ir dentro para quedar encima.
    donde.append(panel);
    (async () => {
      flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      if (!abierto) return flujo.getTracks().forEach((t) => t.stop());
      video.muted = true;
      video.srcObject = flujo;
      await video.play().catch(() => {});
      await cargar();
      const lienzo = document.createElement('canvas');
      while (abierto) {
        if (video.videoWidth) {
          [lienzo.width, lienzo.height] = [video.videoWidth, video.videoHeight];
          const ctx = lienzo.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(video, 0, 0);
          const hallado = await buscar(ctx.getImageData(0, 0, lienzo.width, lienzo.height));
          if (hallado) return terminar(hallado);
        }
        await new Promise((ok) => setTimeout(ok, 200));
      }
    })().catch(() => { if (abierto) texto.textContent = 'No puedo usar la cámara: toca «Usar una foto».'; });
  });
}
