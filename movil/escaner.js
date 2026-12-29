// El escáner en el móvil: recorte e imagen en el hilo aparte; lectura del texto con Tesseract.
import { coleccionDe } from '../comun/utiles.js';
import { puntuar } from '../comun/puntuar.js';
import { ANCHO, ALTO } from '../comun/recorte.js';
import { detectarIdioma } from '../comun/idioma.js';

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
      trabajador.postMessage({ numero, tarea, datos }, datos.mapa ? [datos.mapa] : []);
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

  async function zona(carta, arriba, alto, izquierda = 0, ancho = 1, escala = 3) {
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(ancho * ANCHO * escala);
    lienzo.height = Math.round(alto * ALTO * escala);
    const ctx = lienzo.getContext('2d');
    ctx.filter = 'grayscale(1) contrast(1.3)';
    ctx.drawImage(carta, izquierda * ANCHO, arriba * ALTO, ancho * ANCHO, alto * ALTO, 0, 0, lienzo.width, lienzo.height);
    return (await (await cargarLector()).recognize(lienzo)).data.text;
  }
  const leer = async (carta) => ({
    nombre: await zona(carta, 0.02, 0.12),
    pie: `${await zona(carta, 0.89, 0.1, 0, 0.55)}\n${await zona(carta, 0.89, 0.1, 0.45, 0.55)}`
  });
  // La mitad de abajo y, más ampliada, la franja de debilidad y retirada.
  const leerIdioma = async (carta) =>
    detectarIdioma(`${await zona(carta, 0.52, 0.43, 0, 1, 2)} ${await zona(carta, 0.82, 0.1)}`);
  const girar = (mapa) => {
    const lienzo = new OffscreenCanvas(ANCHO, ALTO);
    const ctx = lienzo.getContext('2d');
    ctx.translate(ANCHO, ALTO);
    ctx.rotate(Math.PI);
    ctx.drawImage(mapa, 0, 0);
    return lienzo.transferToImageBitmap();
  };
  const probar = (tarea) => tarea.catch((error) => { console.error('No se pudo leer el texto:', error); return null; });

  // Se llama al abrir «Añadir»: así el primer escaneo no tiene que esperar a descargarlo todo.
  // Una cosa detrás de otra, y sin el lector de texto: cargarlo todo a la vez dejaba al iPhone
  // sin memoria. El lector se carga la primera vez que se usa.
  function calentar() {
    (async () => {
      await pedirAlHilo('preparar', {});
      for (const idioma of ['es', 'en']) {
        await nucleo.lista(idioma);
        await nucleo.colecciones(idioma);
      }
    })().catch(() => {});
    return {};
  }

  const esquinas = async (base64) => pedirAlHilo('esquinas', { mapa: await abrir(base64) });

  // idioma: el que se usa si la carta no deja claro el suyo.
  // rapido: si la imagen tiene una favorita clara, no se lee el nombre ni el número. En las
  // pruebas, con esa ventaja (0,03) la imagen sola no falló nunca.
  async function identificar(base64, marcadas, idioma, rapido = false, sinIdioma = false) {
    const [enIngles, enEspanol] = await Promise.all([nucleo.lista('en'), nucleo.lista('es')]);
    const todas = [...new Set([...enEspanol, ...enIngles].map((c) => c.id))];
    let { carta } = await pedirAlHilo('enderezar', { mapa: await abrir(base64), esquinas: marcadas });
    const copia = await createImageBitmap(carta);
    const { parecidos, girada } = await pedirAlHilo('comparar', { mapa: copia, ids: todas });
    if (girada) carta = girar(carta);
    // Leer el idioma es lo más lento: en vivo no se espera, llega después.
    const lectura = sinIdioma ? Promise.resolve(null) : probar(leerIdioma(carta));
    const leido = rapido ? null : await lectura;
    const suyo = leido || idioma;

    // Las cartas del idioma de la carta y, si alguna no existe en él, la inglesa.
    const propias = await nucleo.lista(suyo);
    const tiene = new Set(propias.map((c) => c.id));
    const sets = new Map([...await nucleo.colecciones('en'), ...await nucleo.colecciones(suyo)].map((c) => [c.id, c]));
    const setDe = (c) => sets.get(coleccionDe(c));
    const cartas = [...propias, ...enIngles.filter((c) => !tiene.has(c.id))].filter(setDe);
    const porImagen = new Map(parecidos);
    for (const id of porImagen.keys()) if (!cartas.some((c) => c.id === id)) porImagen.delete(id);

    const [primera = 0, segunda = 0] = [...porImagen.values()].sort((a, b) => b - a);
    const clara = rapido && primera >= 0.75 && primera - segunda >= 0.03;
    const texto = clara ? null : await probar(leer(carta));
    const metodos = puntuar({ cartas, setDe, porImagen, texto });
    if (clara) delete metodos.texto; // no se ha usado: no cuenta ni como acierto ni como fallo

    const mejores = metodos.combinado.slice(0, 6);
    const encontradas = [
      ...(await nucleo.porIds(suyo, mejores)).map((c) => ({ ...c, idioma: suyo })),
      ...(await nucleo.porIds('en', mejores.filter((id) => !tiene.has(id)))).map((c) => ({ ...c, idioma: 'en' }))
    ].sort((a, b) => mejores.indexOf(a.id) - mejores.indexOf(b.id));
    return {
      escaneo: nucleo.apuntarPropuesta(metodos), aviso: null, confianza: primera,
      idioma: suyo, idiomaDetectado: Boolean(leido), idiomaPendiente: rapido && !sinIdioma ? lectura : null, cartas: encontradas
    };
  }

  return { esquinas, identificar, calentar };
}
