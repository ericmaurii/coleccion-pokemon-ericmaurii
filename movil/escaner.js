// El escáner en el móvil: recorte e imagen en el hilo aparte; lectura del texto con Tesseract.
import { coleccionDe } from '../comun/utiles.js';
import { puntuar } from '../comun/puntuar.js';
import { ANCHO, ALTO } from '../comun/recorte.js';

const base = new URL('../', import.meta.url).href;

export function crearEscaner(nucleo) {
  let trabajador;
  const esperando = new Map();
  let numero = 0;

  function pedirAlHilo(tarea, datos) {
    if (!trabajador) {
      trabajador = new Worker(`${base}movil/trabajador.js`);
      trabajador.onmessage = ({ data }) => {
        const espera = esperando.get(data.numero);
        esperando.delete(data.numero);
        if (data.error) espera?.fallo(new Error(data.error));
        else espera?.ok(data.resultado);
      };
      trabajador.onerror = () => {
        for (const e of esperando.values()) e.fallo(new Error('No se pudo cargar el escáner. Revisa la conexión.'));
        esperando.clear();
        trabajador = undefined;
      };
    }
    return new Promise((ok, fallo) => {
      esperando.set(++numero, { ok, fallo });
      trabajador.postMessage({ numero, tarea, datos }, [datos.mapa]);
    });
  }

  const abrir = async (base64) => createImageBitmap(await (await fetch(`data:image/jpeg;base64,${base64}`)).blob());

  let lector;
  function cargarLector() {
    lector ??= (async () => {
      await new Promise((ok, fallo) => {
        const etiqueta = document.createElement('script');
        etiqueta.src = `${base}vendor/tesseract/tesseract.min.js`;
        etiqueta.onload = ok;
        etiqueta.onerror = () => fallo(new Error('No se pudo cargar el lector de texto.'));
        document.head.append(etiqueta);
      });
      const t = await window.Tesseract.createWorker(['spa', 'eng'], 1, {
        workerPath: `${base}vendor/tesseract/worker.min.js`, corePath: `${base}vendor/tesseract-core`,
        langPath: `${base}vendor/idiomas`, gzip: true
      });
      await t.setParameters({ tessedit_pageseg_mode: '11', user_defined_dpi: '200' });
      return t;
    })().catch((error) => { lector = undefined; throw error; });
    return lector;
  }

  async function leer(carta) {
    const zona = async (arriba, alto, izquierda = 0, ancho = 1) => {
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.round(ancho * ANCHO * 3);
      lienzo.height = Math.round(alto * ALTO * 3);
      const ctx = lienzo.getContext('2d');
      ctx.filter = 'grayscale(1) contrast(1.3)';
      ctx.drawImage(carta, izquierda * ANCHO, arriba * ALTO, ancho * ANCHO, alto * ALTO, 0, 0, lienzo.width, lienzo.height);
      return (await (await cargarLector()).recognize(lienzo)).data.text;
    };
    return {
      nombre: await zona(0.02, 0.12),
      pie: `${await zona(0.89, 0.1, 0, 0.55)}\n${await zona(0.89, 0.1, 0.45, 0.55)}`
    };
  }

  const esquinas = async (base64) => pedirAlHilo('esquinas', { mapa: await abrir(base64) });

  async function identificar(base64, marcadas, idioma) {
    const [colecciones, lista] = await Promise.all([nucleo.colecciones(idioma), nucleo.lista(idioma)]);
    const sets = new Map(colecciones.map((c) => [c.id, c]));
    const setDe = (c) => sets.get(coleccionDe(c));
    const cartas = lista.filter(setDe);
    const { parecidos, carta } = await pedirAlHilo('comparar', { mapa: await abrir(base64), esquinas: marcadas, ids: cartas.map((c) => c.id) });
    let texto = null;
    try {
      texto = await leer(carta);
    } catch (error) {
      console.error('No se pudo leer el texto:', error);
    }
    const metodos = puntuar({ cartas, setDe, porImagen: new Map(parecidos), texto });
    return { escaneo: nucleo.apuntarPropuesta(metodos), aviso: null, cartas: await nucleo.porIds(idioma, metodos.combinado.slice(0, 6)) };
  }

  return { esquinas, identificar };
}
