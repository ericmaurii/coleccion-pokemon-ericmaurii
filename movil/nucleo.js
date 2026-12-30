// Todo lo que en la versión de PC hace el servidor, sin pantalla: se puede probar aparte.
import { IDIOMAS, ESTADOS, DIA, hoy, redondear } from '../comun/utiles.js';
import { crearBusqueda, descargarColecciones } from '../comun/busqueda.js';
import { versionesDe, etiquetaVersion } from '../comun/versiones.js';
import { cambio, compactar } from '../comun/listas.js';
import { coleccionEs, palabraEs } from '../comun/espanol.js';
import { ErrorCopia, escribirCsv, leerCsv } from '../comun/csv.js';

const CODIGOS = ESTADOS.map(([c]) => c);
const IMAGENES = 'https://assets.tcgdex.net/';

export class ErrorDatos extends Error {}
const exigir = (condicion, mensaje) => { if (!condicion) throw new ErrorDatos(mensaje); };
const cantidadValida = (n) => { exigir(Number.isInteger(n) && n >= 1 && n <= 9999, 'La cantidad debe estar entre 1 y 9999.'); return n; };

export function crearNucleo({ almacen, pedir, buscarGradeada = async () => undefined, cajas = async () => null }) {
  // Los cambios se hacen de uno en uno para que dos toques seguidos no se pisen.
  let cola = Promise.resolve();
  const enOrden = (funcion) => {
    const tarea = cola.then(funcion);
    cola = tarea.catch(() => {});
    return tarea;
  };
  const meta = async (clave, defecto) => (await almacen.leer('meta', clave)) ?? defecto;

  // Copia local del catálogo; si no hay conexión se usa la anterior.
  const enCurso = new Map();
  const memoria = new Map();
  // Si la copia está vieja se usa igual y se renueva por detrás: nadie espera la descarga.
  function renovar(clave, descargar) {
    if (!enCurso.has(clave)) {
      enCurso.set(clave, (async () => {
        const datos = await descargar();
        memoria.set(clave, { fecha: Date.now(), datos });
        await almacen.poner('catalogo', clave, { fecha: Date.now(), datos });
        return datos;
      })().finally(() => enCurso.delete(clave)));
    }
    return enCurso.get(clave);
  }
  async function guardado(clave, caduca, descargar) {
    const copia = memoria.get(clave) || await almacen.leer('catalogo', clave);
    if (!copia) return renovar(clave, descargar);
    memoria.set(clave, copia);
    if (Date.now() - copia.fecha >= caduca) renovar(clave, descargar).catch(() => {});
    return copia.datos;
  }
  const colecciones = (idioma) => guardado(`colecciones-${idioma}`, 7 * DIA, () => descargarColecciones(pedir, idioma));
  const lista = (idioma) => guardado(`cartas-${idioma}`, DIA, async () => (await pedir(`/${idioma}/cards`)) || []);
  const busqueda = crearBusqueda({ pedir, colecciones, lista });
  const fichas = new Map();
  async function ficha(idioma, id) {
    const clave = `${idioma}/${id}`;
    const vista = fichas.get(clave);
    if (vista && Date.now() - vista.fecha < 2 * 60 * 1000) return vista.datos;
    const datos = await busqueda.ficha(idioma, id);
    if (datos) fichas.set(clave, { fecha: Date.now(), datos });
    return datos;
  }

  // Los álbumes vistos se guardan para poder abrirlos sin conexión.
  async function album(id) {
    try { return await guardado(`album-${id}`, 7 * DIA, async () => (await busqueda.album(id)) || Promise.reject(new ErrorDatos('No se pudo cargar esa colección.'))); }
    catch { return null; }
  }

  // ---------- Precios ----------
  // Se consultan una vez al día: lo que no sea de hoy está atrasado.
  const alDia = (fecha) => Boolean(fecha) && hoy(new Date(fecha)) === hoy();
  const clavePrecio = (e) => [e.idioma, e.cartaId, e.tipo, e.primeraEdicion ? 1 : 0, e.extra].join('|');

  async function guardarPrecio(clave, precio, ahora = new Date()) {
    const registro = (await almacen.leer('precios', clave)) || { dias: {} };
    registro.consultado = ahora.toISOString();
    registro.dias[hoy(ahora)] = {
      fechaPrecio: precio?.dia ?? null, trend: precio?.trend ?? null, low: precio?.low ?? null,
      avg30: precio?.avg30 ?? null, compartido: Boolean(precio?.compartido)
    };
    registro.dias = compactar(registro.dias, hoy(ahora));
    await almacen.poner('precios', clave, registro);
  }
  const ultimo = (registro) => {
    const dia = Object.keys(registro?.dias || {}).sort().at(-1);
    return dia ? { dia, ...registro.dias[dia] } : null;
  };

  // Lo guardado antes en japonés o inglés también se enseña en español.
  const traducida = (e) => ({ ...e, coleccion: coleccionEs(e.coleccion), rareza: palabraEs(e.rareza), categoria: palabraEs(e.categoria), tipos: (e.tipos || []).map(palabraEs) });
  async function presentar(guardada) {
    const e = traducida(guardada);
    const p = ultimo(await almacen.leer('precios', clavePrecio(e)));
    // Una gradeada vale lo que se le haya puesto como gradeada, nunca el precio sin gradear.
    if (e.gradeo) {
      return {
        ...e, version: etiquetaVersion(e), tieneImagen: Boolean(e.imagen), precio: e.gradeo.valor ?? null,
        precioSinGradear: p?.trend ?? null, precioFecha: e.gradeo.dia ?? null, precioConsultado: p?.dia ?? null,
        precioDesde: null, precioMedia30: null, precioCompartido: false
      };
    }
    return {
      ...e, version: etiquetaVersion(e), tieneImagen: Boolean(e.imagen),
      precio: p?.trend ?? null, precioFecha: p?.fechaPrecio ?? null, precioConsultado: p?.dia ?? null,
      precioDesde: p?.low ?? null, precioMedia30: p?.avg30 ?? null, precioCompartido: Boolean(p?.compartido)
    };
  }
  const listar = async () => (await Promise.all((await almacen.todos('entradas')).map(presentar)))
    .sort((a, b) => b.fechaAlta.localeCompare(a.fechaAlta) || b.id - a.id);
  const ver = async (id) => {
    const e = await almacen.leer('entradas', id);
    exigir(e, 'Esa carta ya no está en tu colección.');
    return presentar(e);
  };

  async function anotarValor() {
    const cartas = [...await listar(), ...await sellado()];
    const valor = await meta('valor', {});
    valor[hoy()] = {
      total: redondear(cartas.reduce((n, c) => n + c.cantidad * (c.precio ?? 0), 0)),
      conPrecio: cartas.reduce((n, c) => n + (c.precio == null ? 0 : c.cantidad), 0),
      sinPrecio: cartas.reduce((n, c) => n + (c.precio == null ? c.cantidad : 0), 0)
    };
    await almacen.poner('meta', 'valor', compactar(valor, hoy()));
  }

  // Pone a una gradeada el precio de la fuente. buscarGradeada da euros, null si la fuente no tiene
  // esa empresa y nota, o undefined si no se puede consultar (sin clave). Lo que falle se deja como está.
  async function valorarGradeada(id) {
    const e = await almacen.leer('entradas', id);
    if (!e?.gradeo || e.idioma === 'ja') return;
    const euros = await buscarGradeada(e.cartaId, e.gradeo.empresa, e.gradeo.nota);
    if (euros === undefined) return;
    await enOrden(async () => {
      const actual = await almacen.leer('entradas', id);
      if (!actual || claveGradeo(actual.gradeo) !== claveGradeo(e.gradeo)) return;
      const gradeo = { ...actual.gradeo, consultado: new Date().toISOString() };
      if (euros > 0) Object.assign(gradeo, { valor: euros, origen: 'psa', dia: hoy() });
      await almacen.poner('entradas', id, { ...actual, gradeo });
      await anotarValor();
    });
  }
  async function actualizarGradeadas(todas = false) {
    for (const e of await almacen.todos('entradas')) {
      if (!e.gradeo || (!todas && alDia(e.gradeo.consultado))) continue;
      try { await valorarGradeada(e.id); } catch (error) { if (!error.sinDato) return; } // sin conexión o sin consultas: otro día
    }
  }

  // Precios de todas las versiones de una carta, según la base de datos en inglés si la tiene.
  async function preciosDe(idioma, cartaId) {
    const ruta = (i) => `/${i}/cards/${encodeURIComponent(cartaId)}`;
    const carta = (idioma !== 'ja' && await pedir(ruta('en'))) || await pedir(ruta(idioma));
    const { conocidas, otras } = carta ? versionesDe(carta) : { conocidas: [], otras: [] };
    return new Map([...conocidas, ...otras].map((v) => [v.clave, v.precio]));
  }
  const claveVersion = (e) => [e.tipo, e.primeraEdicion ? 1 : 0, e.extra].join('|');

  const estadoPrecios = { enCurso: false, hechas: 0, total: 0, fallos: 0 };
  let tarea = null;
  async function recorrer(todas) {
    const porCarta = new Map();
    for (const e of await almacen.todos('entradas')) {
      const registro = await almacen.leer('precios', clavePrecio(e));
      if (!todas && registro && alDia(registro.consultado)) continue;
      const clave = `${e.idioma}/${e.cartaId}`;
      porCarta.set(clave, [...(porCarta.get(clave) || []), e]);
    }
    Object.assign(estadoPrecios, { hechas: 0, total: porCarta.size, fallos: 0 });
    if (!porCarta.size) return;
    // Seis a la vez: con cientos de cartas, de una en una tardaba minutos.
    let seguidos = 0;
    const cola = [...porCarta.values()];
    let siguiente = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (siguiente < cola.length && seguidos < 5) { // cinco fallos seguidos: no hay conexión
        const entradas = cola[siguiente++];
        try {
          const { idioma, cartaId } = entradas[0];
          const nuevas = await preciosDe(idioma, cartaId);
          for (const e of entradas) {
            await enOrden(() => guardarPrecio(clavePrecio(e), nuevas.get(claveVersion(e))));
          }
          seguidos = 0;
        } catch {
          estadoPrecios.fallos++;
          seguidos++;
        }
        estadoPrecios.hechas++;
      }
    }));
    await enOrden(anotarValor);
    if (estadoPrecios.fallos < porCarta.size) await almacen.poner('meta', 'ultima', new Date().toISOString());
  }
  function actualizar({ todas = false } = {}) {
    if (!tarea) {
      estadoPrecios.enCurso = true;
      tarea = recorrer(todas)
        .then(() => actualizarGradeadas(todas))
        .then(() => actualizarBusco(todas))
        .then(() => actualizarSellado())
        .catch((error) => console.error('No se pudieron actualizar los precios:', error))
        .finally(() => { estadoPrecios.enCurso = false; tarea = null; });
    }
    return tarea;
  }
  async function resumenPrecios() {
    const valor = await meta('valor', {});
    return {
      ...estadoPrecios, dias: await meta('dias', 7), ultima: await meta('ultima', null),
      historial: Object.keys(valor).sort().map((dia) => ({ dia, ...valor[dia] }))
    };
  }
  async function cambiarDias(n) {
    exigir(Number.isInteger(n) && n >= 1 && n <= 90, 'Los días deben estar entre 1 y 90.');
    await almacen.poner('meta', 'dias', n);
    actualizar();
    return resumenPrecios();
  }
  async function historialDe(id) {
    const e = await almacen.leer('entradas', id);
    const registro = e && !e.gradeo && await almacen.leer('precios', clavePrecio(e));
    return Object.keys(registro?.dias || {}).sort().map((dia) => ({ dia, trend: registro.dias[dia].trend }));
  }

  // ---------- Colección ----------
  const claveGradeo = (g) => (g ? `${g.empresa}|${g.nota}|${g.certificado}` : '');
  const igual = (a, b) => clavePrecio(a) === clavePrecio(b) && a.estado === b.estado && claveGradeo(a.gradeo) === claveGradeo(b.gradeo);
  // Dos copias guardadas en sitios distintos no se juntan: se perdería dónde está cada una.
  const misma = (a, b) => igual(a, b) && (a.lugar || '') === (b.lugar || '');
  const sitio = (v) => String(v ?? '').trim().slice(0, 60);

  // Lo que apunta el usuario sobre su carta. «undefined» significa que no se toca.
  const EMPRESAS = ['PSA', 'BGS', 'CGC', 'SGC', 'TAG', 'ACE', 'Otra'];
  const dinero = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
  function limpiarExtras({ gradeo, pagado, notas, lugar }) {
    const extras = {};
    if (lugar !== undefined) extras.lugar = sitio(lugar);
    if (pagado !== undefined) extras.pagado = dinero(pagado);
    if (notas !== undefined) extras.notas = String(notas ?? '').slice(0, 300);
    if (gradeo !== undefined) {
      extras.gradeo = null;
      if (gradeo) {
        exigir(EMPRESAS.includes(gradeo.empresa), 'Empresa de gradeo no válida.');
        exigir(Number.isFinite(gradeo.nota) && gradeo.nota >= 1 && gradeo.nota <= 10, 'Pon una nota entre 1 y 10.');
        const valor = dinero(gradeo.valor) || null;
        extras.gradeo = {
          empresa: gradeo.empresa, nota: gradeo.nota, certificado: String(gradeo.certificado ?? '').slice(0, 30),
          valor, origen: gradeo.origen === 'psa' ? 'psa' : 'tuyo', dia: valor == null ? null : hoy()
        };
      }
    }
    return extras;
  }

  async function fichaYVersion(idioma, cartaId, elegir) {
    const laFicha = await ficha(idioma, cartaId);
    exigir(laFicha, 'No se encontró esa carta en ese idioma.');
    const version = [...laFicha.versiones.conocidas, ...laFicha.versiones.otras].find(elegir);
    exigir(version, 'Versión no válida para esta carta.');
    return { ficha: laFicha, version };
  }

  async function guardarEntrada(ficha, version, estado, cantidad, { fijar = false, fechaAlta, extras = {}, exacta = false } = {}) {
    const entradas = await almacen.todos('entradas');
    const nueva = {
      cartaId: ficha.id, idioma: ficha.idioma, nombre: ficha.nombre, nombreEs: ficha.nombreEs || '', numero: String(ficha.numero),
      coleccionId: ficha.coleccionId, coleccion: ficha.coleccion, coleccionFecha: ficha.coleccionFecha,
      rareza: ficha.rareza, categoria: ficha.categoria, tipos: ficha.tipos,
      imagen: ficha.imagen, imagenIdioma: ficha.imagenIdioma,
      tipo: version.tipo, primeraEdicion: version.primeraEdicion, extra: version.extra, estado, gradeo: extras.gradeo ?? null, lugar: extras.lugar || ''
    };
    // Sin decir dónde se guarda, una copia nueva se suma a las que ya hubiera.
    const previa = entradas.find((e) => misma(e, nueva)) || (nueva.lugar || exacta ? undefined : entradas.find((e) => igual(e, nueva)));
    const id = previa?.id ?? entradas.reduce((n, e) => Math.max(n, e.id), 0) + 1;
    await almacen.poner('entradas', id, {
      ...nueva, id, nombreEs: nueva.nombreEs || previa?.nombreEs || '', lugar: nueva.lugar || previa?.lugar || '',
      pagado: extras.pagado ?? previa?.pagado ?? null, notas: extras.notas || previa?.notas || '',
      imagen: nueva.imagen || previa?.imagen || null, imagenIdioma: nueva.imagen ? nueva.imagenIdioma : previa?.imagenIdioma || null,
      cantidad: fijar || !previa ? cantidad : Math.min(previa.cantidad + cantidad, 9999),
      fechaAlta: fechaAlta || previa?.fechaAlta || new Date().toISOString()
    });
    await guardarPrecio(clavePrecio(nueva), version.precio);
    await anotarValor();
    return id;
  }

  async function anadir({ idioma, cartaId, version, estado, cantidad, escaneo, nombreEs, repuesto, gradeo, pagado, notas, lugar }) {
    const extras = limpiarExtras({ gradeo, pagado, notas, lugar });
    exigir(Object.hasOwn(IDIOMAS, idioma) && CODIGOS.includes(estado), 'Datos no válidos.');
    cantidadValida(cantidad);
    const { ficha, version: elegida } = await fichaYVersion(idioma, cartaId, (v) => v.clave === version);
    // Entrenadores y energías japoneses no tienen número de Pokédex: vale el nombre de la
    // carta que se buscó antes de elegirlos.
    const buscado = idioma === 'ja' && typeof nombreEs === 'string' ? nombreEs.slice(0, 80) : '';
    // Imagen de repuesto (de otro idioma) si la carta no tiene la suya: solo de TCGdex.
    const prestada = !ficha.imagen && Object.hasOwn(IDIOMAS, repuesto?.idioma)
      && String(repuesto.imagen).startsWith('https://assets.tcgdex.net/')
      ? { imagen: repuesto.imagen, imagenIdioma: repuesto.idioma } : {};
    const id = await enOrden(() => guardarEntrada({ ...ficha, ...prestada, nombreEs: ficha.nombreEs || buscado }, elegida, estado, cantidad, { extras }));
    if (Number.isInteger(escaneo)) await confirmarEscaneo(escaneo, ficha.id);
    await valorarGradeada(id).catch(() => {});
    return ver(id);
  }

  // Las japonesas guardadas antes de tener nombre en español lo reciben al abrir la colección.
  async function completarNombres() {
    for (const e of await almacen.todos('entradas')) {
      if (e.idioma !== 'ja' || e.nombreEs !== undefined) continue;
      try {
        const nombreEs = (await ficha('ja', e.cartaId))?.nombreEs || '';
        await enOrden(async () => {
          const actual = await almacen.leer('entradas', e.id);
          if (actual) await almacen.poner('entradas', e.id, { ...actual, nombreEs });
        });
      } catch { return; } // sin conexión: se intentará otro día
    }
  }

  const guardarCambios = (id, { estado, cantidad, idioma, gradeo, pagado, notas, lugar, soloUna }) => enOrden(async () => {
    exigir(CODIGOS.includes(estado), 'Estado no válido.');
    cantidadValida(cantidad);
    const extras = limpiarExtras({ gradeo, pagado, notas, lugar });
    let previo = await almacen.leer('entradas', id);
    exigir(previo, 'Esa carta ya no está en tu colección.');
    // Gradear una sola de varias copias: se aparta en una entrada propia y el resto se queda igual.
    if (soloUna && extras.gradeo && !previo.gradeo && cantidad > 1) {
      const nuevo = (await almacen.todos('entradas')).reduce((n, e) => Math.max(n, e.id), 0) + 1;
      await almacen.lote([['entradas', id, { ...previo, cantidad: cantidad - 1 }], ['entradas', nuevo, { ...previo, ...extras, id: nuevo, estado, cantidad: 1 }]]);
      await anotarValor();
      return ver(nuevo);
    }
    const actual = { ...previo, ...extras };
    if (idioma && idioma !== actual.idioma) {
      exigir(Object.hasOwn(IDIOMAS, idioma), 'Idioma no válido.');
      const laFicha = await ficha(idioma, actual.cartaId);
      exigir(laFicha, 'No se han podido cargar los datos de la carta en ese idioma.');
      const { conocidas, otras } = laFicha.versiones;
      const igual = [...conocidas, ...otras].find((v) => v.tipo === actual.tipo
        && v.primeraEdicion === actual.primeraEdicion && v.extra === actual.extra);
      const version = igual || { tipo: actual.tipo, primeraEdicion: actual.primeraEdicion, extra: actual.extra, precio: null };
      const nombreEs = idioma === 'ja' ? laFicha.nombreEs || actual.nombreEs || actual.nombre : '';
      await almacen.borrar('entradas', id);
      const imagen = laFicha.imagen ? {} : { imagen: actual.imagen, imagenIdioma: actual.imagenIdioma };
      const nueva = await guardarEntrada({ ...laFicha, ...imagen, nombreEs }, version, estado, cantidad,
        { fechaAlta: actual.fechaAlta, extras: { gradeo: actual.gradeo, pagado: actual.pagado, notas: actual.notas, lugar: actual.lugar } });
      return ver(nueva);
    }
    const gemela = (await almacen.todos('entradas')).find((e) => e.id !== id && misma(e, { ...actual, estado }));
    if (gemela) {
      await almacen.lote([['entradas', gemela.id, { ...gemela, cantidad: Math.min(gemela.cantidad + cantidad, 9999) }], ['entradas', id]]);
    } else {
      await almacen.poner('entradas', id, { ...actual, estado, cantidad });
    }
    await anotarValor();
    return ver(gemela?.id ?? id);
  });

  // La consulta del precio va fuera de la cola: tarda y no debe bloquear otros cambios.
  async function cambiar(id, datos) {
    const guardada = await guardarCambios(id, datos);
    if (!datos.gradeo) return guardada;
    await valorarGradeada(guardada.id).catch(() => {});
    return ver(guardada.id);
  }

  const borrar = (id) => enOrden(async () => {
    exigir(await almacen.leer('entradas', id), 'Esa carta ya no está en tu colección.');
    await almacen.borrar('entradas', id);
    await anotarValor();
    return { borrada: true };
  });

  // Pone el mismo sitio a muchas cartas de una vez. Las que quedan iguales en todo se juntan.
  const ponerSitio = ({ ids, lugar }) => enOrden(async () => {
    exigir(Array.isArray(ids) && ids.length > 0, 'Marca alguna carta.');
    const marcadas = new Set(ids);
    const donde = sitio(lugar);
    const entradas = await almacen.todos('entradas');
    const movidas = entradas.filter((e) => marcadas.has(e.id));
    const quietas = entradas.filter((e) => !marcadas.has(e.id));
    const cambios = [];
    for (const e of movidas) {
      const nueva = { ...e, lugar: donde };
      const gemela = quietas.find((q) => misma(q, nueva) && (q.pagado ?? null) === (e.pagado ?? null) && (q.notas || '') === (e.notas || ''));
      if (gemela) {
        gemela.cantidad = Math.min(gemela.cantidad + e.cantidad, 9999);
        cambios.push(['entradas', gemela.id, gemela], ['entradas', e.id]);
      } else {
        quietas.push(nueva);
        cambios.push(['entradas', e.id, nueva]);
      }
    }
    if (cambios.length) await almacen.lote(cambios);
    return { cambiadas: movidas.length };
  });

  // ---------- «Busco»: cartas que se quieren conseguir ----------
  const busco = () => meta('busco', []);
  const verBusco = async () => (await busco()).map((b) => ({ ...b, coleccion: coleccionEs(b.coleccion) }));
  const precioBusco = (precio) => ({ precio: precio?.trend ?? null, precioDia: precio?.dia ?? null, consultado: new Date().toISOString() });
  const maximoValido = (v) => (Number.isFinite(v) && v > 0 ? v : null);

  // Apunta de golpe las cartas que faltan de una colección, con su primera versión con precio.
  async function apuntarFaltan({ idioma, ids, avance = () => {} }) {
    exigir(Object.hasOwn(IDIOMAS, idioma) && Array.isArray(ids) && ids.length <= 1000, 'Datos no válidos.');
    const nuevas = [];
    let siguiente = 0, hechas = 0, fallos = 0;
    const yaEsta = new Set((await busco()).map((b) => `${b.idioma}/${b.cartaId}`));
    const cola = ids.filter((id) => !yaEsta.has(`${idioma}/${id}`));
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (siguiente < cola.length) {
        const id = cola[siguiente++];
        try {
          const f = await ficha(idioma, id);
          const { conocidas, otras } = f.versiones;
          const elegida = conocidas.find((v) => v.precio) || conocidas[0] || otras[0];
          nuevas.push({ ...datosBusco(f, elegida), maximo: null, ...precioBusco(elegida.precio) });
        } catch { fallos++; }
        avance(++hechas, cola.length);
      }
    }));
    await enOrden(async () => {
      const lista = await busco();
      let n = lista.reduce((m, b) => Math.max(m, b.id), 0);
      await almacen.poner('meta', 'busco', [...lista, ...nuevas.map((b) => ({ ...b, id: ++n }))]);
    });
    return { apuntadas: nuevas.length, fallos };
  }

  const datosBusco = (f, version) => ({
    cartaId: f.id, idioma: f.idioma, nombre: f.nombre, nombreEs: f.nombreEs || '', numero: String(f.numero), coleccion: f.coleccion,
    imagen: f.imagen || null, tipo: version.tipo, primeraEdicion: version.primeraEdicion, extra: version.extra, version: etiquetaVersion(version)
  });

  async function apuntar({ idioma, cartaId, version, maximo, nombreEs, repuesto }) {
    exigir(Object.hasOwn(IDIOMAS, idioma), 'Datos no válidos.');
    const { ficha, version: elegida } = await fichaYVersion(idioma, cartaId, (v) => v.clave === version);
    const prestada = !ficha.imagen && String(repuesto?.imagen).startsWith(IMAGENES) ? repuesto.imagen : null;
    return enOrden(async () => {
      const lista = await busco();
      const nueva = {
        ...datosBusco(ficha, elegida), nombreEs: ficha.nombreEs || String(nombreEs || '').slice(0, 80),
        imagen: ficha.imagen || prestada, maximo: maximoValido(maximo), ...precioBusco(elegida.precio)
      };
      const previa = lista.find((b) => b.idioma === nueva.idioma && b.cartaId === nueva.cartaId && claveVersion(b) === claveVersion(nueva));
      if (previa) Object.assign(previa, { ...nueva, maximo: nueva.maximo ?? previa.maximo });
      else lista.push({ ...nueva, id: lista.reduce((n, b) => Math.max(n, b.id), 0) + 1 });
      await almacen.poner('meta', 'busco', lista);
      return {};
    });
  }
  const cambiarBusco = (id, { maximo }) => enOrden(async () => {
    await almacen.poner('meta', 'busco', (await busco()).map((b) => (b.id === id ? { ...b, maximo: maximoValido(maximo) } : b)));
    return {};
  });
  const borrarBusco = (id) => enOrden(async () => {
    await almacen.poner('meta', 'busco', (await busco()).filter((b) => b.id !== id));
    return {};
  });
  async function actualizarBusco(todas = false) {
    const cola = (await busco()).filter((b) => todas || !alDia(b.consultado));
    const nuevos = new Map();
    let siguiente = 0, fallos = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (siguiente < cola.length && fallos < 5) { // sin conexión: otro día
        const b = cola[siguiente++];
        try { nuevos.set(b.id, precioBusco((await preciosDe(b.idioma, b.cartaId)).get(claveVersion(b)))); } catch { fallos++; }
      }
    }));
    if (nuevos.size) await enOrden(async () => {
      await almacen.poner('meta', 'busco', (await busco()).map((x) => ({ ...x, ...nuevos.get(x.id) })));
    });
  }

  // Cartas cuyo precio ha cambiado entre las dos últimas consultas.
  async function cambios() {
    const filas = [];
    for (const e of await almacen.todos('entradas')) {
      if (e.gradeo) continue;
      const c = cambio(await almacen.leer('precios', clavePrecio(e)));
      if (c) filas.push({ id: e.id, nombre: e.nombre, nombreEs: e.nombreEs, numero: e.numero, clave: clavePrecio(e), ...c });
    }
    // La misma carta en dos estados comparte precio: se cuenta una vez.
    return [...new Map(filas.map((f) => [f.clave, f])).values()];
  }

  // ---------- Ventas ----------
  const ventas = () => meta('ventas', []);
  // La carta vendida sale de la colección y queda apuntada, con todo lo necesario para deshacerlo.
  const vender = (id, { cantidad, precio }) => enOrden(async () => {
    const e = await almacen.leer('entradas', id);
    exigir(e, 'Esa carta ya no está en tu colección.');
    cantidadValida(cantidad);
    exigir(cantidad <= e.cantidad, `Solo tienes ${e.cantidad}.`);
    exigir(Number.isFinite(precio) && precio >= 0, 'Escribe por cuánto la has vendido.');
    const lista = await ventas();
    lista.push({ id: lista.reduce((n, v) => Math.max(n, v.id), 0) + 1, fecha: new Date().toISOString(), cantidad, precio, entrada: { ...e, cantidad } });
    await almacen.lote([['meta', 'ventas', lista], ['entradas', id, cantidad === e.cantidad ? undefined : { ...e, cantidad: e.cantidad - cantidad }]]);
    await anotarValor();
    return { quedan: e.cantidad - cantidad };
  });
  const deshacerVenta = (id) => enOrden(async () => {
    const lista = await ventas();
    const venta = lista.find((v) => v.id === id);
    exigir(venta, 'Esa venta ya no está.');
    const resto = ['meta', 'ventas', lista.filter((v) => v.id !== id)];
    if (venta.cerrado) {
      const cajasMias = await sellado();
      const c = venta.cerrado;
      const gemela = cajasMias.find((s) => s.producto === c.producto && s.pagado === c.pagado && s.lugar === c.lugar);
      if (gemela) gemela.cantidad = Math.min(gemela.cantidad + venta.cantidad, 9999);
      else cajasMias.push({ ...c, cantidad: venta.cantidad, id: cajasMias.some((s) => s.id === c.id) ? siguienteId(cajasMias) : c.id });
      await almacen.lote([['meta', 'sellado', cajasMias], resto]);
      await anotarValor();
      return {};
    }
    const entradas = await almacen.todos('entradas');
    const gemela = entradas.find((e) => misma(e, venta.entrada));
    const destino = gemela?.id ?? (entradas.some((e) => e.id === venta.entrada.id) ? entradas.reduce((n, e) => Math.max(n, e.id), 0) + 1 : venta.entrada.id);
    await almacen.lote([
      ['entradas', destino, gemela ? { ...gemela, cantidad: Math.min(gemela.cantidad + venta.cantidad, 9999) } : { ...venta.entrada, id: destino }],
      resto]);
    await anotarValor();
    return {};
  });
  const verVentas = async () => (await ventas()).map((v) => (v.entrada ? { ...v, entrada: traducida(v.entrada) } : v));
  const siguienteId = (lista) => lista.reduce((n, x) => Math.max(n, x.id), 0) + 1;
  const venderSellado = (id, { cantidad, precio }) => enOrden(async () => {
    const lista = await sellado();
    const s = lista.find((x) => x.id === id);
    exigir(s, 'Ese producto ya no está.');
    cantidadValida(cantidad);
    exigir(cantidad <= s.cantidad, `Solo tienes ${s.cantidad}.`);
    exigir(Number.isFinite(precio) && precio >= 0, 'Escribe por cuánto lo has vendido.');
    const hechas = await ventas();
    hechas.push({ id: siguienteId(hechas), fecha: new Date().toISOString(), cantidad, precio, cerrado: { ...s, cantidad } });
    const quedan = s.cantidad - cantidad;
    await almacen.lote([['meta', 'ventas', hechas],
      ['meta', 'sellado', quedan ? lista.map((x) => (x.id === id ? { ...x, cantidad: quedan } : x)) : lista.filter((x) => x.id !== id)]]);
    await anotarValor();
    return { quedan };
  });

  // ---------- Producto cerrado (cajas, sobres…) ----------
  const sellado = () => meta('sellado', []);
  async function anadirSellado({ producto, cantidad, pagado, lugar }) {
    const catalogo = await cajas();
    const fila = catalogo?.productos.find(([id]) => id === producto);
    exigir(fila, 'No se han podido cargar los datos de ese producto. Prueba con conexión.');
    const [, nombre, tipo, tendencia] = fila;
    cantidadValida(cantidad);
    return enOrden(async () => {
      const lista = await sellado();
      const nuevo = {
        producto, nombre, tipo, cantidad, pagado: dinero(pagado), lugar: sitio(lugar),
        precio: tendencia ?? null, precioDia: catalogo.fecha?.slice(0, 10) ?? null, fechaAlta: new Date().toISOString()
      };
      // Lo mismo, pagado igual y guardado en el mismo sitio, se suma.
      const previo = lista.find((s) => s.producto === producto && s.pagado === nuevo.pagado && s.lugar === nuevo.lugar);
      if (previo) previo.cantidad = Math.min(previo.cantidad + cantidad, 9999);
      else lista.push({ ...nuevo, id: lista.reduce((n, s) => Math.max(n, s.id), 0) + 1 });
      await almacen.poner('meta', 'sellado', lista);
      await anotarValor();
      return {};
    });
  }
  const cambiarSellado = (id, { cantidad, pagado, lugar }) => enOrden(async () => {
    cantidadValida(cantidad);
    await almacen.poner('meta', 'sellado', (await sellado()).map((s) => (s.id === id ? { ...s, cantidad, pagado: dinero(pagado), lugar: sitio(lugar) } : s)));
    await anotarValor();
    return {};
  });
  const borrarSellado = (id) => enOrden(async () => {
    await almacen.poner('meta', 'sellado', (await sellado()).filter((s) => s.id !== id));
    await anotarValor();
    return {};
  });
  const buscoCerrado = () => meta('buscoCerrado', []);
  async function apuntarCerrado({ producto, maximo }) {
    const catalogo = await cajas();
    const fila = catalogo?.productos.find(([id]) => id === producto);
    exigir(fila, 'No se han podido cargar los datos de ese producto. Prueba con conexión.');
    const [, nombre, tipo, tendencia] = fila;
    return enOrden(async () => {
      const lista = await buscoCerrado();
      const nuevo = { producto, nombre, tipo, maximo: maximoValido(maximo), precio: tendencia ?? null, precioDia: catalogo.fecha?.slice(0, 10) ?? null };
      const previo = lista.find((b) => b.producto === producto);
      if (previo) Object.assign(previo, { ...nuevo, maximo: nuevo.maximo ?? previo.maximo });
      else lista.push({ ...nuevo, id: siguienteId(lista) });
      await almacen.poner('meta', 'buscoCerrado', lista);
      return {};
    });
  }
  const cambiarBuscoCerrado = (id, { maximo }) => enOrden(async () => {
    await almacen.poner('meta', 'buscoCerrado', (await buscoCerrado()).map((b) => (b.id === id ? { ...b, maximo: maximoValido(maximo) } : b)));
    return {};
  });
  const borrarBuscoCerrado = (id) => enOrden(async () => {
    await almacen.poner('meta', 'buscoCerrado', (await buscoCerrado()).filter((b) => b.id !== id));
    return {};
  });

  // Precios del día para lo cerrado que tienes y el que buscas.
  async function actualizarSellado() {
    if (!(await sellado()).length && !(await buscoCerrado()).length) return;
    const catalogo = await cajas();
    if (!catalogo) return;
    const precios = new Map(catalogo.productos.map((p) => [p[0], p[3] ?? null]));
    const dia = catalogo.fecha?.slice(0, 10) ?? null;
    const alDiaDe = (lista) => (lista.every((s) => !precios.has(s.producto) || (s.precio === precios.get(s.producto) && s.precioDia === dia))
      ? null : lista.map((s) => (precios.has(s.producto) ? { ...s, precio: precios.get(s.producto), precioDia: dia } : s)));
    await enOrden(async () => {
      const buscadas = alDiaDe(await buscoCerrado());
      if (buscadas) await almacen.poner('meta', 'buscoCerrado', buscadas);
      const mias = alDiaDe(await sellado());
      if (!mias) return;
      await almacen.poner('meta', 'sellado', mias);
      await anotarValor();
    });
  }

  // ---------- Aciertos del escáner ----------
  const pendientes = new Map();
  let ultimoEscaneo = 0;
  function apuntarPropuesta(metodos) {
    pendientes.set(++ultimoEscaneo, metodos);
    pendientes.delete(ultimoEscaneo - 20);
    return ultimoEscaneo;
  }
  async function confirmarEscaneo(escaneo, cartaId) {
    const metodos = pendientes.get(escaneo);
    if (!metodos) return;
    pendientes.delete(escaneo);
    const puesto = (m) => (metodos[m] ? metodos[m].indexOf(cartaId) + 1 || null : undefined);
    await almacen.poner('meta', 'escaneos', [...await meta('escaneos', []),
      { fecha: new Date().toISOString(), cartaId, texto: puesto('texto'), imagen: puesto('imagen'), combinado: puesto('combinado') }]);
  }
  async function aciertos() {
    const filas = await meta('escaneos', []);
    const de = (m) => {
      const usadas = filas.filter((f) => f[m] !== undefined);
      return {
        total: usadas.length,
        primera: usadas.filter((f) => f[m] === 1).length,
        entreTres: usadas.filter((f) => f[m] !== null && f[m] <= 3).length
      };
    };
    return { total: filas.length, texto: de('texto'), imagen: de('imagen'), combinado: de('combinado') };
  }

  // ---------- Copias ----------
  const csv = async () => escribirCsv(await listar());

  async function importarCsv(texto) {
    const filas = leerCsv(texto);
    if (!filas.length || !('id_carta' in filas[0])) throw new ErrorCopia('No parece un CSV exportado por esta app (falta la columna id_carta).');
    if (filas.length > 5000) throw new ErrorCopia('Demasiadas filas (máximo 5000).');
    let importadas = 0;
    const errores = [];
    for (const [i, f] of filas.entries()) {
      try {
        const cantidad = cantidadValida(Number(f.cantidad));
        exigir(Object.hasOwn(IDIOMAS, f.idioma), 'idioma desconocido');
        exigir(CODIGOS.includes(f.estado), 'estado desconocido');
        exigir(f.id_carta && f.id_carta.length <= 60, 'falta la carta');
        const { ficha, version } = await fichaYVersion(f.idioma, f.id_carta, (v) =>
          v.tipo === f.tipo && v.primeraEdicion === (f.primera_edicion === 'si') && v.extra === (f.detalle || ''));
        const fechaAlta = Number.isNaN(Date.parse(f.fecha_alta)) ? undefined : new Date(f.fecha_alta).toISOString();
        const numero = (v) => (v ? Number(String(v).replace(',', '.')) : null);
        const extras = limpiarExtras({
          pagado: numero(f.pagado_eur), notas: f.notas || '', lugar: f.lugar || '',
          gradeo: f.empresa ? { empresa: f.empresa, nota: numero(f.nota), certificado: f.certificado, valor: numero(f.valor_gradeada_eur) } : null
        });
        await enOrden(() => guardarEntrada(ficha, version, f.estado, cantidad, { fijar: true, fechaAlta, extras, exacta: 'lugar' in f }));
        importadas++;
      } catch (error) {
        errores.push(`Línea ${i + 2}: ${error.message}`);
      }
    }
    return { importadas, errores: errores.slice(0, 20), fallidas: errores.length };
  }

  // Cartas gradeadas: lo que anota el usuario (empresa, nota, certificado y sus precios).
  const gradeadas = () => meta('gradeadas', []);
  const borrarGradeada = (id) => enOrden(async () => {
    await almacen.poner('meta', 'gradeadas', (await gradeadas()).filter((g) => g.id !== id));
    return {};
  });

  // Precios que el usuario ha visto y anota para una casa y nota de las que no hay fuente.
  const vistos = () => meta('vistos', {});
  const anotarVisto = ({ clave, precio }) => enOrden(async () => {
    exigir(typeof clave === 'string' && clave.length <= 100, 'Datos no válidos.');
    const todos = await vistos();
    if (Number.isFinite(precio) && precio > 0) todos[clave] = { precio, dia: hoy() };
    else delete todos[clave];
    await almacen.poner('meta', 'vistos', todos);
    return todos;
  });

  async function copiaCompleta() {
    const precios = {};
    for (const clave of await almacen.claves('precios')) precios[clave] = await almacen.leer('precios', clave);
    return {
      app: 'coleccion-pokemon', formato: 2, fecha: new Date().toISOString(),
      entradas: await almacen.todos('entradas'), precios,
      meta: { dias: await meta('dias', 7), ultima: await meta('ultima', null), valor: await meta('valor', {}), escaneos: await meta('escaneos', []), gradeadas: await gradeadas(), vistos: await vistos(), busco: await busco(), ventas: await ventas(), sellado: await sellado(), buscoCerrado: await buscoCerrado() }
    };
  }

  const restaurar = (copia) => enOrden(async () => {
    const texto = (v) => typeof v === 'string';
    const valida = copia?.app === 'coleccion-pokemon' && copia.formato === 2
      && Array.isArray(copia.entradas) && copia.precios && typeof copia.precios === 'object' && copia.meta
      && copia.entradas.every((e) => e && Number.isInteger(e.id) && Number.isInteger(e.cantidad) && e.cantidad > 0
        && [e.cartaId, e.idioma, e.nombre, e.numero, e.coleccion, e.tipo, e.extra, e.fechaAlta].every(texto)
        && CODIGOS.includes(e.estado) && Array.isArray(e.tipos)
        && (e.imagen == null || (texto(e.imagen) && e.imagen.startsWith(IMAGENES)))
        && (e.lugar === undefined || texto(e.lugar))
        && (e.gradeo == null || (EMPRESAS.includes(e.gradeo.empresa) && Number.isFinite(e.gradeo.nota))))
      && Object.values(copia.precios).every((p) => p && p.dias && typeof p.dias === 'object')
      && (copia.meta.gradeadas === undefined || (Array.isArray(copia.meta.gradeadas)
        && copia.meta.gradeadas.every((g) => g && Number.isInteger(g.id) && g.carta && typeof g.carta.nombre === 'string'
          && (g.carta.imagen == null || String(g.carta.imagen).startsWith(IMAGENES)))))
      && (copia.meta.sellado === undefined || (Array.isArray(copia.meta.sellado)
        && copia.meta.sellado.every((s) => s && [s.id, s.producto, s.cantidad].every(Number.isInteger) && s.cantidad > 0 && texto(s.nombre))))
      && (copia.meta.buscoCerrado === undefined || (Array.isArray(copia.meta.buscoCerrado)
        && copia.meta.buscoCerrado.every((b) => b && [b.id, b.producto].every(Number.isInteger) && texto(b.nombre))))
      && (copia.meta.busco === undefined || (Array.isArray(copia.meta.busco)
        && copia.meta.busco.every((b) => b && Number.isInteger(b.id) && [b.cartaId, b.idioma, b.nombre].every(texto)
          && (b.imagen == null || (texto(b.imagen) && b.imagen.startsWith(IMAGENES))))))
      && (copia.meta.ventas === undefined || (Array.isArray(copia.meta.ventas)
        && copia.meta.ventas.every((v) => v && Number.isInteger(v.id) && Number.isInteger(v.cantidad) && Number.isFinite(v.precio)
          && (v.cerrado ? Number.isInteger(v.cerrado.producto) && texto(v.cerrado.nombre)
            : v.entrada && [v.entrada.cartaId, v.entrada.idioma, v.entrada.nombre].every(texto)
              && (v.entrada.imagen == null || (texto(v.entrada.imagen) && v.entrada.imagen.startsWith(IMAGENES)))))));
    if (!valida) {
      throw new ErrorCopia(copia?.formato === 1
        ? 'Esa copia es de la versión de PC: en el móvil importa el CSV.'
        : 'Ese archivo no es una copia completa válida: no se ha cambiado nada.');
    }
    // Lo que había se aparta antes, por si la copia elegida no era la buena.
    const antes = await copiaCompleta();
    const hayAlgo = antes.entradas.length > 0 || antes.meta.sellado.length > 0;
    await almacen.sustituir({
      entradas: copia.entradas.map((e) => [e.id, e]),
      precios: Object.entries(copia.precios),
      meta: [...Object.entries(copia.meta).filter(([k]) => k !== 'anterior'), ...(hayAlgo ? [['anterior', antes]] : [])]
    });
    return { cartas: copia.entradas.length };
  });

  const hayAnterior = async () => { const a = await meta('anterior', null); return a && { fecha: a.fecha, cartas: a.entradas.length }; };
  async function deshacerRestauracion() {
    const antes = await meta('anterior', null);
    exigir(antes, 'No hay nada que deshacer.');
    return restaurar(antes);
  }

  return {
    ponerSitio, venderSellado, buscoCerrado, apuntarCerrado, cambiarBuscoCerrado, borrarBuscoCerrado, sellado, anadirSellado, cambiarSellado, borrarSellado, actualizarSellado, hayAnterior, deshacerRestauracion, colecciones, lista, ...busqueda, album, ficha, completarNombres, listar, ver, anadir, cambiar, borrar, actualizar, resumenPrecios, cambiarDias,
    historialDe, busco: verBusco, apuntar, apuntarFaltan, vender, deshacerVenta, ventas: verVentas, cambiarBusco, borrarBusco, actualizarBusco, cambios, gradeadas, borrarGradeada, actualizarGradeadas, vistos, anotarVisto, apuntarPropuesta, confirmarEscaneo, aciertos, csv, importarCsv, copiaCompleta, restaurar
  };
}
