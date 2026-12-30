import { conPunto } from './comun/utiles.js';
import { api, imagenPropia, descarga, textoCopias, alArrancar, copiarAhora } from './api.js';
import * as nube from './nube.js';
import { crearListas } from './listas.js';
import { verAyuda } from './ayuda.js';
import { icono } from './iconos.js';
import { sobrantes, alPrecio } from './comun/listas.js';
import { escanearEnVivo, hayCamara } from './vivo.js';
import { crearMercado } from './mercado.js';
import { camposGradeo, etiquetaGradeo } from './gradeo.js';
import { cargarCambio, disponibles, moneda, ponerMoneda, MONEDAS, dinero as euros, avisoCambio } from './moneda.js';

const vista = document.querySelector('#vista');
const dialogo = document.querySelector('#dialogo');
const TIPO_VERSION = { normal: 'Normal', holo: 'Holo', reverse: 'Reverse holo', primera: 'Primera edición' };

// Las casillas de dinero (y la nota de gradeo) admiten coma o punto: se enseñan con coma y el
// resto de la app las lee con punto. Con type="number" algunos móviles rechazan la coma.
const VALOR = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
function admitirComa(e, atributos) {
  Object.defineProperty(e, 'value', {
    get: () => conPunto(VALOR.get.call(e)),
    // Los céntimos se enseñan con sus dos cifras: 12,50.
    set: (v) => VALOR.set.call(e, (Number(atributos.step) === 0.01 && typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(2) : String(v ?? '')).replace('.', ','))
  });
  return { ...atributos, type: 'text', min: null, max: null, step: null, autocomplete: 'off',
    pattern: '\\s*[0-9]+([.,][0-9]+)*\\s*', title: 'Escribe una cantidad, por ejemplo 12,50' };
}

// Crea elementos sin usar HTML en texto: los nombres que llegan de fuera nunca se ejecutan.
function h(etiqueta, atributos = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  if (etiqueta === 'input' && atributos.inputmode === 'decimal') atributos = admitirComa(e, atributos);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === false || valor == null) continue;
    if (clave.startsWith('on')) e.addEventListener(clave.slice(2), valor);
    else if (clave === 'value' || clave === 'open') e[clave] = valor;
    else e.setAttribute(clave, valor === true ? '' : valor);
  }
  e.append(...hijos.flat().filter((x) => x !== false && x != null));
  return e;
}

let temporizador;
function avisar(mensaje) {
  document.querySelector('#aviso').textContent = mensaje;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { document.querySelector('#aviso').textContent = ''; }, 4000);
}

let opciones;
const cargarOpciones = async () => (opciones ??= await api('/api/opciones'));

// Selector de moneda de la cabecera (solo si se han podido cargar los tipos de cambio).
let cambioListo;
function prepararMoneda() {
  return (cambioListo ??= cargarCambio().then(() => {
    const s = document.querySelector('#moneda');
    if (!s || disponibles().length < 2) return;
    s.replaceChildren(...disponibles().map((m) => h('option', { value: m }, `${m} ${MONEDAS[m]}`)));
    s.value = moneda();
    s.hidden = false;
    s.addEventListener('change', () => { ponerMoneda(s.value); mostrar(); });
  }));
}
// Dónde se guarda, proponiendo los sitios que ya se han usado.
function campoLugar(valor, cosas) {
  const usados = [...new Set(cosas.map((c) => c.lugar).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const entrada = h('input', { list: 'lugares', maxlength: 60, value: valor || '', placeholder: 'p. ej. Carpeta azul, pág. 3', autocomplete: 'off' });
  return { entrada, nodo: h('label', {}, 'Dónde la guardas', entrada, h('datalist', { id: 'lugares' }, usados.map((v) => h('option', { value: v })))) };
}
const nombreEstado = (codigo) => opciones.estados.find(([c]) => c === codigo)?.[1] ?? codigo;

function selector(valor, lista, atributos = {}) {
  const s = h('select', atributos, lista.map(([v, t]) => h('option', { value: v }, t)));
  s.value = valor;
  return s;
}

// Las japonesas se enseñan con su nombre en español.
const titulo = (c) => c.nombreEs || c.nombre;
const avisoImagen = (c) =>
  `No hay imagen en tu idioma: se muestra la de la carta en ${(opciones.idiomas[c.imagenIdioma] || 'inglés').toLowerCase()}.`;
// Color de cada tipo de energía.
const TIPOS = { planta: '#4fae4a', fuego: '#f2673c', agua: '#3f9be8', rayo: '#f5c518', psiquico: '#b065c9', lucha: '#c5713d',
  oscur: '#4a6277', metal: '#8ea3ad', hada: '#e57fb0', dragon: '#b79a2e', incolor: '#b9b6ad' };
const colorTipo = (t) => Object.entries(TIPOS).find(([clave]) => sinTildes(t).startsWith(clave))?.[1];
const chipTipo = (t) => h('span', { class: 'tipo', style: `--tipo:${colorTipo(t) || '#8892aa'}` }, t);
const brilla = (c) => c.tipo === 'holo' || c.tipo === 'reverse';
function imagenDeCarta(url, nombre, clase = '') {
  const caja = h('div', { class: `imagen ${clase}` }, h('span', {}, 'Sin imagen'));
  if (url) {
    caja.append(h('img', { src: url, alt: nombre, loading: clase ? 'eager' : 'lazy', onerror: (ev) => ev.target.remove(),
      onload: () => caja.classList.add('cargada') }));
  }
  return caja;
}
const fechaCorta = (f) => new Date(f.length === 10 ? `${f}T12:00:00` : f).toLocaleDateString('es-ES');
const AVISO_PRECIO = 'Precio orientativo de Cardmarket («tendencia»). No distingue el idioma ni el estado de tu carta.';

// ---------- Mi colección ----------
const VACIOS = { texto: '', coleccion: '', rareza: '', tipo: '', idioma: '', variante: '', minimo: '', maximo: '', repetidas: '', gradeo: '', lugar: '' };
const filtros = { ...VACIOS, orden: 'alta', invertir: false, abiertos: false };
addEventListener('hashchange', () => { filtros.abiertos = false; });
const tiposDe = (c) => (c.tipos.length ? c.tipos : [c.categoria].filter(Boolean));
const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const porNumero = (a, b) => (a.coleccionFecha || '').localeCompare(b.coleccionFecha || '')
  || a.coleccion.localeCompare(b.coleccion, 'es') || a.numero.localeCompare(b.numero, 'es', { numeric: true });
const ORDENES = {
  alta: (a, b) => b.fechaAlta.localeCompare(a.fechaAlta) || b.id - a.id,
  nombre: (a, b) => titulo(a).localeCompare(titulo(b), 'es') || porNumero(a, b),
  numero: porNumero,
  precio: (a, b) => (b.precio ?? -1) - (a.precio ?? -1) || porNumero(a, b),
  copias: (a, b) => b.cantidad - a.cantidad || porNumero(a, b)
};
// Copias de cada carta en cada idioma, sumando sus distintos estados y variantes.
let copiasDe = new Map();
const claveCarta = (c) => `${c.idioma}/${c.cartaId}`;
const contarCopias = (cartas) => cartas.reduce((m, c) => m.set(claveCarta(c), (m.get(claveCarta(c)) || 0) + c.cantidad), new Map());

function cumple(c) {
  const f = filtros;
  return (!f.texto || sinTildes(`${titulo(c)} ${c.nombre} ${c.coleccion} ${c.numero} ${c.notas || ''} ${c.lugar || ''} ${c.gradeo?.certificado || ''}`).includes(sinTildes(f.texto)))
    && (!f.coleccion || c.coleccionId === f.coleccion)
    && (!f.rareza || (c.rareza || 'Sin rareza') === f.rareza)
    && (!f.tipo || tiposDe(c).includes(f.tipo))
    && (!f.idioma || c.idioma === f.idioma)
    && (!f.lugar || (f.lugar === '-' ? !c.lugar : c.lugar === f.lugar))
    && (!f.repetidas || copiasDe.get(claveCarta(c)) > 1)
    && (!f.gradeo || (f.gradeo === 'si' ? c.gradeo : f.gradeo === 'no' ? !c.gradeo : c.gradeo?.empresa === f.gradeo))
    && (!f.variante || (f.variante === 'primera' ? c.primeraEdicion : c.tipo === f.variante))
    && (f.minimo === '' || (c.precio != null && c.precio >= Number(f.minimo)))
    && (f.maximo === '' || (c.precio != null && c.precio <= Number(f.maximo)));
}

let ordenVisto = []; // las cartas tal como se ven en la lista
let marcadas = null; // cartas marcadas para ponerles sitio (null: no se está marcando)
async function verColeccion() {
  const cartas = await api('/api/coleccion');
  const cerrado = opciones.mercado ? await api('/api/sellado') : [];
  if (!cartas.length && !cerrado.length) {
    return [h('h1', {}, 'Mi colección'), h('p', { class: 'suave' }, 'Todavía no hay cartas.'),
      h('a', { href: '#/anadir' }, h('button', { class: 'principal' }, 'Añadir la primera')),
      avisoSinRed(), avisoNube(), botonLaTengo(), accesos(opciones.mercado ? (await api('/api/busco-cerrado')).filter(alPrecio).length : 0), enlaceAyuda()];
  }
  copiasDe = contarCopias(cartas);
  const resumen = h('p', { class: 'suave' });
  const total = h('strong', {});
  const cuantas = h('span', {});
  const rejilla = h('div', { class: 'rejilla' });

  function pintar() {
    const lista = cartas.filter(cumple).sort(ORDENES[filtros.orden]);
    if (filtros.invertir) lista.reverse();
    // Las cartas sin precio van siempre al final, se ordene como se ordene.
    if (filtros.orden === 'precio') lista.sort((a, b) => (a.precio == null) - (b.precio == null));
    const copias = lista.reduce((n, c) => n + c.cantidad, 0);
    const valor = lista.reduce((n, c) => n + c.cantidad * (c.precio ?? 0), 0);
    const sin = lista.reduce((n, c) => n + (c.precio == null ? c.cantidad : 0), 0);
    // Las cajas y sobres suman cuando se ve todo, sin filtros.
    const extra = lista.length === cartas.length ? cerrado : [];
    const conPrecio = extra.filter((s) => s.precio != null);
    const unidades = extra.reduce((n, s) => n + s.cantidad, 0);
    total.textContent = euros(copias === sin && !conPrecio.length ? null : valor + conPrecio.reduce((n, s) => n + s.cantidad * s.precio, 0));
    cuantas.textContent = [`${copias} ${copias === 1 ? 'carta' : 'cartas'}`,
      unidades && `${unidades} ${unidades === 1 ? 'producto cerrado' : 'productos cerrados'}`].filter(Boolean).join(' · ');
    resumen.textContent = [sin && sin < copias && `${sin} sin precio, no suman.`, lista.length < cartas.length && 'Viendo solo las del filtro.']
      .filter(Boolean).join(' ');
    ordenVisto = lista.map((c) => c.id);
    const activos = Object.keys(VACIOS).filter((k) => k !== 'texto' && filtros[k]).length;
    abridor.textContent = activos ? `Filtros y orden · ${activos}` : 'Filtros y orden';
    verCartas.textContent = `Ver ${lista.length} ${lista.length === 1 ? 'carta' : 'cartas'}`;
    for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.tipo === filtros.tipo));
    rejilla.replaceChildren(...(lista.length ? lista.map((c) => h('a', { class: `carta${brilla(c) ? ' brilla' : ''}`,
      href: `#/carta/${c.id}`, style: `--tipo:${colorTipo(tiposDe(c)[0] || '') || 'transparent'}` },
      imagenDeCarta(imagenPropia(c, 'low'), titulo(c)),
      c.cantidad > 1 && h('span', { class: 'cantidad' }, `×${c.cantidad}`),
      c.gradeo && h('span', { class: 'insignia' }, etiquetaGradeo(c.gradeo)),
      h('strong', {}, titulo(c)),
      h('span', { class: 'suave' }, `${c.coleccion} · ${c.numero}`),
      h('span', { class: 'suave' }, `${c.idioma.toUpperCase()} · ${c.version} · ${c.estado}`),
      h('span', { class: c.precio == null ? 'suave' : 'precio' }, euros(c.precio)),
      c.lugar && h('span', { class: 'suave' }, [icono('lugar'), c.lugar])
    )).map((carta, i) => (marcadas ? marcable(carta, lista[i].id) : carta)) : [h('p', { class: 'suave ancho' }, cartas.length ? 'Ninguna carta cumple esos filtros.' : 'Todavía no hay cartas.')]));
  }

  // Marcando, tocar una carta la marca en vez de abrirla.
  function marcable(carta, id) {
    carta.setAttribute('role', 'button');
    carta.setAttribute('aria-pressed', String(marcadas.has(id)));
    carta.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!marcadas.delete(id)) marcadas.add(id);
      carta.setAttribute('aria-pressed', String(marcadas.has(id)));
      contar();
    });
    return carta;
  }
  const marcador = h('strong', {});
  const contar = () => { marcador.textContent = `${marcadas?.size || 0} ${marcadas?.size === 1 ? 'carta marcada' : 'cartas marcadas'}`; };
  let barraSitio = false;
  if (marcadas) {
    contar();
    const donde = campoLugar('', cartas);
    barraSitio = h('form', { class: 'barra-sitio', onsubmit: intentar(async (ev) => {
      ev.preventDefault();
      if (!marcadas.size) return avisar('Toca las cartas que quieras marcar.');
      const r = await api('/api/coleccion/sitio', { method: 'POST', body: { ids: [...marcadas], lugar: donde.entrada.value } });
      avisar(donde.entrada.value.trim() ? `Sitio puesto a ${r.cambiadas}.` : `Sitio quitado a ${r.cambiadas}.`);
      marcadas = null;
      await mostrar();
    }) }, marcador, donde.nodo,
      h('div', { class: 'botones' }, h('button', { class: 'principal' }, 'Guardar sitio'),
        h('button', { type: 'button', onclick: () => { for (const id of ordenVisto) marcadas.add(id); contar(); pintar(); } }, 'Marcar todas'),
        h('button', { type: 'button', onclick: () => { marcadas = null; mostrar(); } }, 'Cancelar')));
  }

  const cambiar = (clave) => (ev) => { filtros[clave] = ev.target.value; pintar(); };
  const unicos = (pares) => [...new Map(pares)].sort((a, b) => a[1].localeCompare(b[1], 'es'));

  // Los filtros se abren en un panel que sube desde abajo; la lista cambia detrás mientras eliges.
  const controles = {};
  const desplegable = (clave, pares) => (controles[clave] = selector(filtros[clave], pares, { onchange: cambiar(clave) }));
  const filtro = (titulo, clave, pares) => {
    if (!pares.some(([v]) => v === filtros[clave])) filtros[clave] = '';
    return h('label', {}, titulo, desplegable(clave, [['', 'Todo'], ...pares]));
  };
  const verCartas = h('button', { class: 'principal' }, 'Ver cartas');
  const abridor = h('button', { type: 'button', class: 'enlace', onclick: () => { filtros.abiertos = true; panel.showModal(); } }, 'Filtros y orden');
  const panel = h('dialog', { class: 'hoja-filtros', 'aria-label': 'Filtrar y ordenar', onclose: () => { filtros.abiertos = false; } },
    h('form', { method: 'dialog' },
      h('h2', {}, 'Filtrar y ordenar'),
      h('div', { class: 'campos' },
        h('label', {}, 'Ordenar por', desplegable('orden',
          [['alta', 'Fecha de alta'], ['nombre', 'Nombre'], ['numero', 'Colección y número'], ['precio', 'Precio (caras primero)'], ['copias', 'Más copias primero']])),
        h('button', { type: 'button', class: 'al-pie', onclick: () => { filtros.invertir = !filtros.invertir; pintar(); } }, 'Invertir orden'),
        filtro('Colección', 'coleccion', unicos(cartas.map((c) => [c.coleccionId, c.coleccion]))),
        filtro('Rareza', 'rareza', unicos(cartas.map((c) => [c.rareza || 'Sin rareza', c.rareza || 'Sin rareza']))),
        filtro('Tipo', 'tipo', unicos(cartas.flatMap((c) => tiposDe(c).map((t) => [t, t])))),
        filtro('Idioma', 'idioma', unicos(cartas.map((c) => [c.idioma, opciones.idiomas[c.idioma]]))),
        filtro('Variante', 'variante', Object.entries(TIPO_VERSION)),
        opciones.mercado && filtro('Gradeo', 'gradeo', [['si', 'Solo gradeadas'], ['no', 'Sin gradear'],
          ...unicos(cartas.filter((c) => c.gradeo).map((c) => [c.gradeo.empresa, c.gradeo.empresa]))]),
        filtro('Repetidas', 'repetidas', [['si', 'Solo las repetidas']]),
        cartas.some((c) => c.lugar) && filtro('Dónde está', 'lugar', [...unicos(cartas.filter((c) => c.lugar).map((c) => [c.lugar, c.lugar])), ['-', 'Sin sitio apuntado']]),
        ...[['minimo', 'Precio desde (€)'], ['maximo', 'Precio hasta (€)']].map(([clave, titulo]) => h('label', {}, titulo,
          (controles[clave] = h('input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: filtros[clave], oninput: cambiar(clave) }))))),
      h('div', { class: 'botones' },
        h('button', { type: 'button', onclick: () => {
          Object.assign(filtros, VACIOS);
          for (const [clave, control] of Object.entries(controles)) control.value = filtros[clave];
          buscador.value = '';
          pintar();
        } }, 'Quitar filtros'),
        verCartas)));
  if (filtros.abiertos) setTimeout(() => panel.isConnected && !panel.open && panel.showModal());

  // Atajos por tipo de energía, con los tipos que tienes.
  const chips = h('div', { class: 'chips fila' }, [...new Set(cartas.flatMap(tiposDe))].filter(colorTipo).map((t) => h('button', {
    type: 'button', class: 'tipo', style: `--tipo:${colorTipo(t)}`, 'data-tipo': t,
    onclick: () => { filtros.tipo = filtros.tipo === t ? '' : t; mostrar(); } }, t)));

  const buscador = h('input', { type: 'search', placeholder: 'Buscar en mi colección', value: filtros.texto,
    'aria-label': 'Buscar en mi colección', oninput: cambiar('texto') });
  pintar();
  const enBusca = opciones.mercado ? [...await api('/api/busco'), ...await api('/api/busco-cerrado')] : [];
  return [h('h1', { class: 'solo-lector' }, 'Mi colección'),
    h('div', { class: 'marcador' }, h('span', {}, 'Valor de tu colección'), total, cuantas), resumen,
    avisoCambio() && h('p', { class: 'suave' }, avisoCambio()),
    avisoSinRed(), avisoNube(), avisoCopia(cartas),
    botonLaTengo(), accesos(enBusca.filter(alPrecio).length, sobrantes(cartas).reduce((n, c) => n + c.sobran, 0)), chips,
    buscador,
    h('div', { class: 'herramientas' }, abridor,
      opciones.mercado && !marcadas && h('button', { type: 'button', class: 'enlace', onclick: () => { marcadas = new Set(); mostrar(); } }, icono('lugar'), 'Poner sitio a varias')),
    marcadas && h('p', { class: 'veredicto' }, 'Toca las cartas y abajo escribe dónde las guardas. Con los filtros eliges cuáles ver.'),
    rejilla, !marcadas && enlaceAyuda(), barraSitio, panel];
}

function accesos(aPrecio = 0, repetidas = 0) {
  const uno = (href, dibujo, rotulo, numero, destacado) => h('a', { class: `acceso${destacado ? ' destacado' : ''}`, href },
    icono(dibujo), h('span', {}, rotulo), numero > 0 && h('b', {}, String(numero)));
  return h('nav', { class: 'accesos', 'aria-label': 'Listas' },
    uno('#/albumes', 'album', 'Álbumes'),
    opciones.mercado && [uno('#/busco', 'busco', 'Busco', aPrecio, aPrecio > 0), uno('#/vender', 'repetidas', 'Repetidas', repetidas), uno('#/ventas', 'ventas', 'Ventas'), uno('#/cerrado', 'cerrado', 'Cerrado')]);
}
const enlaceAyuda = () => opciones.mercado && h('p', { class: 'ayuda' }, h('a', { href: '#/ayuda' }, icono('ayuda'), 'Cómo se usa'));
const avisoSinRed = () => (navigator.onLine === false
  ? h('p', { class: 'aviso-copia' }, 'Sin conexión: ves lo que está guardado en el móvil.') : null);

// Si la copia automática está fallando, se dice aquí y no solo en Copias.
function avisoNube() {
  const motivo = opciones.mercado && nube.problema();
  return motivo ? h('div', { class: 'aviso-copia' }, h('p', {}, h('strong', {}, icono('alerta'), 'La copia en GitHub está fallando. '), motivo),
    h('a', { class: 'boton principal', href: '#/copias' }, 'Arreglarlo')) : null;
}

// Recuerda descargar la copia cuando hay cartas nuevas que solo están en el móvil.
let copiaPospuesta = false;
function avisoCopia(cartas) {
  if (!opciones.cambiarIdioma || copiaPospuesta || nube.configurada()) return null; // solo en el móvil sin copia en GitHub
  const desde = localStorage.getItem('copiaHasta') || '';
  const nuevas = cartas.filter((c) => c.fechaAlta > desde);
  const semana = Date.now() - 7 * 86_400_000;
  if (nuevas.length < 5 && !nuevas.some((c) => Date.parse(c.fechaAlta) < semana)) return null;
  const { onclick } = descarga('copia');
  const caja = h('div', { class: 'aviso-copia' },
    h('p', {}, `${nuevas.length === 1 ? 'Hay 1 carta' : `Hay ${nuevas.length} cartas`} sin copia de seguridad.`),
    h('div', { class: 'botones' },
      h('button', { type: 'button', class: 'principal', onclick: intentar(async (ev) => { await onclick(ev); caja.remove(); }) }, 'Descargar copia'),
      h('button', { type: 'button', onclick: () => { copiaPospuesta = true; caja.remove(); } }, 'Luego')));
  return caja;
}

// ---------- Progreso por colección ----------
const barraProgreso = (tienes, total) => h('progress', { max: total, value: tienes, 'aria-label': `${tienes} de ${total}` });
const misColecciones = async () => Map.groupBy(await api('/api/coleccion'), (c) => c.coleccionId);

async function verAlbumes() {
  const grupos = await misColecciones();
  const filas = await Promise.all([...grupos].map(async ([id, mias]) => {
    const album = await api(`/api/albumes/${encodeURIComponent(id)}`).catch(() => null);
    const tienes = new Set(mias.map((c) => c.cartaId)).size;
    return { id, nombre: mias[0].coleccion, tienes, total: album?.cartas.length };
  }));
  filas.sort((a, b) => b.tienes / (b.total || 1) - a.tienes / (a.total || 1));
  return [h('p', { class: 'volver' }, h('a', { href: '#/' }, '← Volver a mi colección')), h('h1', {}, 'Progreso por colección'),
    !filas.length && h('p', { class: 'suave' }, 'Todavía no hay cartas.'),
    ...filas.map((f) => h('a', { class: 'album', href: `#/album/${encodeURIComponent(f.id)}` },
      h('strong', {}, f.nombre),
      h('span', {}, f.total ? `${f.tienes} de ${f.total}` : `${f.tienes} (no se pudo cargar el total)`),
      f.total && barraProgreso(f.tienes, f.total)))];
}

// El álbum como la carpeta real: una página cada vez, con los huecos en su sitio.
const carpeta = { activa: localStorage.getItem('vistaCarpeta') === '1', huecos: Number(localStorage.getItem('huecos')) || 9, paginas: new Map() };
function vistaCarpeta(album, mias) {
  const hoja = h('div', {});
  function pintar() {
    const total = Math.max(1, Math.ceil(album.cartas.length / carpeta.huecos));
    const pagina = Math.min(carpeta.paginas.get(album.id) || 0, total - 1);
    const pasar = (salto) => {
      const otra = pagina + salto;
      if (otra >= 0 && otra < total) { carpeta.paginas.set(album.id, otra); pintar(); }
    };
    const trozo = album.cartas.slice(pagina * carpeta.huecos, (pagina + 1) * carpeta.huecos);
    const rejilla = h('div', { class: `hoja hoja-${carpeta.huecos}` }, Array.from({ length: carpeta.huecos }, (_, i) => {
      const c = trozo[i];
      if (!c) return h('div', { class: 'hueco vacio' });
      const mia = mias.get(c.id);
      return h(mia ? 'a' : 'div', { class: `hueco${mia ? '' : ' falta'}`, href: mia ? `#/carta/${mia.id}` : null, draggable: 'false' },
        imagenDeCarta(c.imagen && `${c.imagen}/low.webp`, c.nombre), h('span', { class: 'suave' }, `${c.numero}${mia ? ' ✓' : ' · falta'}`));
    }));
    let desde = null;
    let deslizado = false;
    rejilla.addEventListener('pointerdown', (ev) => { desde = ev.clientX; deslizado = false; });
    rejilla.addEventListener('pointerup', (ev) => {
      const tramo = desde == null ? 0 : ev.clientX - desde;
      desde = null;
      if (Math.abs(tramo) > 60) { deslizado = true; pasar(tramo < 0 ? 1 : -1); }
    });
    rejilla.addEventListener('click', (ev) => { if (deslizado) ev.preventDefault(); });
    const tamano = selector(String(carpeta.huecos), [['4', '4 huecos'], ['9', '9 huecos'], ['12', '12 huecos']], { 'aria-label': 'Huecos por página', onchange: () => {
      const primera = pagina * carpeta.huecos;
      carpeta.huecos = Number(tamano.value);
      localStorage.setItem('huecos', tamano.value);
      carpeta.paginas.set(album.id, Math.floor(primera / carpeta.huecos));
      pintar();
    } });
    hoja.replaceChildren(
      h('div', { class: 'pasar' },
        h('button', { type: 'button', disabled: pagina === 0, 'aria-label': 'Página anterior', onclick: () => pasar(-1) }, '‹'),
        h('strong', {}, `Página ${pagina + 1} de ${total}`),
        h('button', { type: 'button', disabled: pagina === total - 1, 'aria-label': 'Página siguiente', onclick: () => pasar(1) }, '›')),
      h('p', { class: 'suave' }, `Tienes ${trozo.filter((c) => mias.has(c.id)).length} de ${trozo.length} en esta página.`),
      rejilla, h('p', {}, tamano));
  }
  pintar();
  return hoja;
}

async function verAlbum(codigo) {
  const id = decodeURIComponent(codigo);
  const [album, grupos] = await Promise.all([api(`/api/albumes/${encodeURIComponent(id)}`), misColecciones()]);
  const mias = new Map((grupos.get(id) || []).map((c) => [c.cartaId, c]));
  const faltan = album.cartas.filter((c) => !mias.has(c.id));
  const coste = h('p', { class: 'suave' });
  const calcular = h('button', { type: 'button', onclick: intentar(async () => {
    calcular.disabled = true;
    let hechas = 0, suma = 0, sin = 0, siguiente = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (siguiente < faltan.length && coste.isConnected) {
        const c = faltan[siguiente++];
        const ficha = await api(`/api/cartas/${album.idioma}/${encodeURIComponent(c.id)}`).catch(() => null);
        const precio = ficha?.versiones.conocidas.find((v) => v.precio)?.precio.trend;
        if (precio == null) sin++; else suma += precio;
        coste.textContent = `Consultando ${++hechas} de ${faltan.length}…`;
      }
    }));
    coste.textContent = `Las ${faltan.length - sin} que faltan y tienen precio suman unos ${euros(suma)}.`
      + (sin ? ` ${sin} sin precio, no cuentan.` : '') + ' Precio orientativo de Cardmarket.';
  }) }, 'Calcular lo que falta');
  const apuntar = opciones.mercado && h('button', { type: 'button', onclick: intentar(async () => {
    apuntar.disabled = true;
    try {
      const r = await api('/api/busco/faltan', { method: 'POST', body: { idioma: album.idioma, ids: faltan.map((c) => c.id),
        avance: (n, total) => { apuntar.textContent = `Apuntando ${n} de ${total}…`; } } });
      avisar(r.fallos ? `Apuntadas ${r.apuntadas}; ${r.fallos} no se pudieron consultar.` : `Apuntadas ${r.apuntadas} en «Busco».`);
      location.hash = '#/busco';
    } finally {
      apuntar.disabled = false;
    }
  }) }, icono('busco'), `Apuntar ${faltan.length} en Busco`);
  return [h('p', { class: 'volver' }, h('a', { href: '#/albumes' }, '← Todas las colecciones')), h('h1', {}, album.nombre),
    h('p', {}, `Tienes ${album.cartas.length - faltan.length} de ${album.cartas.length}.`),
    barraProgreso(album.cartas.length - faltan.length, album.cartas.length),
    faltan.length > 0 && h('div', { class: 'botones' }, calcular, apuntar), coste,
    h('p', {}, h('button', { type: 'button', onclick: () => {
      carpeta.activa = !carpeta.activa;
      localStorage.setItem('vistaCarpeta', carpeta.activa ? '1' : '');
      mostrar();
    } }, carpeta.activa ? [icono('rejilla'), 'Ver todas seguidas'] : [icono('carpeta'), 'Ver como carpeta'])),
    carpeta.activa ? vistaCarpeta({ ...album, id }, mias) : h('div', { class: 'rejilla' }, album.cartas.map((c) => h(mias.has(c.id) ? 'a' : 'div',
      { class: `carta${mias.has(c.id) ? '' : ' falta'}`, href: mias.has(c.id) ? `#/carta/${mias.get(c.id).id}` : null },
      imagenDeCarta(c.imagen && `${c.imagen}/low.webp`, c.nombre),
      h('strong', {}, c.nombre),
      h('span', { class: 'suave' }, `${c.numero}${mias.has(c.id) ? ' · la tienes' : ' · falta'}`))))];
}

// ---------- Ficha ----------
// La carta a pantalla completa, para mirarla de cerca. Se cierra tocando.
function ampliar(url, nombre) {
  dialogo.classList.add('zoom');
  dialogo.replaceChildren(h('img', { src: url, alt: nombre, onclick: () => dialogo.close() }));
  dialogo.showModal();
}

const VOLVER = { album: 'al álbum', vender: 'a las repetidas', precios: 'a precios' };
async function verCarta(id) {
  const c = await api(`/api/coleccion/${id}`);
  const estado = selector(c.estado, opciones.estados.map(([v, n, d]) => [v, `${n}: ${d}`]));
  const cantidad = h('input', { type: 'number', min: 1, max: 9999, inputmode: 'numeric', value: c.cantidad });
  const lengua = opciones.cambiarIdioma && selector(c.idioma, Object.entries(opciones.idiomas));
  const datos = [
    ['Colección', c.coleccion], ['Número', c.numero], ['Rareza', c.rareza || 'Sin rareza'],
    ['Tipo', tiposDe(c).join(', ') || '—'], ['Idioma', opciones.idiomas[c.idioma]], ['Variante', c.version],
    ['Estado', nombreEstado(c.estado)], ['Añadida', new Date(c.fechaAlta).toLocaleDateString('es-ES')]
  ];
  const historial = await api(`/api/coleccion/${id}/precios`);
  const gradeo = opciones.mercado && camposGradeo({ h, previo: c.gradeo });
  const pagado = opciones.mercado && h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal', value: c.pagado ?? '' });
  const notas = opciones.mercado && h('textarea', { rows: 2, maxlength: 300 }, c.notas || '');
  const lugar = opciones.mercado && campoLugar(c.lugar, await api('/api/coleccion'));
  if (c.lugar) datos.push(['Guardada en', c.lugar]);
  const soloUna = opciones.mercado && !c.gradeo && c.cantidad > 1 && h('input', { type: 'checkbox', checked: true });
  const ganancia = c.pagado != null && c.precio != null ? c.precio - c.pagado : null;
  const vendidas = opciones.mercado && h('input', { type: 'number', min: 1, max: c.cantidad, inputmode: 'numeric', value: 1 });
  const cobrado = opciones.mercado && h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal', required: true });
  const venta = opciones.mercado && h('details', { class: 'venta' }, h('summary', {}, icono('ventas'), 'La he vendido'),
    h('form', { onsubmit: intentar(async (ev) => {
      ev.preventDefault();
      const r = await api(`/api/coleccion/${c.id}/vender`, { method: 'POST', body: { cantidad: Number(vendidas.value), precio: Number(cobrado.value) } });
      avisar('Venta apuntada.');
      if (r.quedan) return mostrar();
      ordenVisto = ordenVisto.filter((x) => x !== c.id);
      location.hash = '#/ventas';
    }) },
      h('div', { class: 'campos' }, h('label', {}, 'Cuántas', vendidas), h('label', {}, 'Cobrado por cada una (€)', cobrado)),
      h('button', { class: 'principal' }, 'Apuntar venta')));
  // Anterior y siguiente siguen el orden y los filtros de la lista; también deslizando el dedo.
  const puesto = origen === '#/' ? ordenVisto.indexOf(c.id) : -1;
  const pasar = (salto) => { const otra = ordenVisto[puesto + salto]; if (puesto >= 0 && otra != null) location.replace(`#/carta/${otra}`); };
  const paso = (salto, rotulo) => h('button', { type: 'button', disabled: ordenVisto[puesto + salto] == null, onclick: () => pasar(salto) }, rotulo);
  const foto = imagenDeCarta(imagenPropia(c, 'high'), titulo(c), 'grande');
  let desde = null;
  foto.addEventListener('pointerdown', (ev) => { desde = ev.clientX; });
  foto.addEventListener('pointerup', (ev) => {
    if (desde == null) return;
    const tramo = ev.clientX - desde;
    desde = null;
    if (Math.abs(tramo) > 60) pasar(tramo < 0 ? 1 : -1);
    else if (Math.abs(tramo) < 10 && c.tieneImagen) ampliar(imagenPropia(c, 'high'), titulo(c));
  });
  return [
    h('p', { class: 'volver' }, h('a', { href: VOLVER[origen.split('/')[1]] ? origen : '#/' }, `← Volver ${VOLVER[origen.split('/')[1]] || 'a mi colección'}`)),
    h('div', { class: 'ficha' },
      h('div', {}, foto,
        puesto >= 0 && ordenVisto.length > 1 && h('div', { class: 'pasar' }, paso(-1, '‹ Anterior'), h('span', { class: 'suave' }, `${puesto + 1} de ${ordenVisto.length}`), paso(1, 'Siguiente ›')),
        c.tieneImagen && c.imagenIdioma !== c.idioma && h('p', { class: 'suave' }, avisoImagen(c))),
      h('div', {},
        h('h1', {}, titulo(c)),
        h('div', { class: 'chips' }, tiposDe(c).map(chipTipo), h('span', { class: 'tipo', style: '--tipo:#8892aa' }, c.version)),
        c.nombreEs && h('p', { class: 'suave' }, c.nombre),
        h('p', { class: 'cifra' }, euros(c.precio)),
        ganancia != null && h('p', { class: 'veredicto' }, `Pagaste ${euros(c.pagado)}: ${ganancia >= 0 ? 'ganas' : 'pierdes'} ${euros(Math.abs(ganancia))} por copia.`),
        c.gradeo && h('p', { class: 'suave' }, [
          `Gradeada ${etiquetaGradeo(c.gradeo)}.`,
          c.precio == null ? (c.idioma === 'ja' ? 'Sin precio: la fuente gratuita no tiene gradeadas japonesas.' : 'Sin precio: la fuente no tiene ventas de esa empresa y nota.')
            : c.gradeo.origen === 'psa' ? `Valor de ventas en eBay (PokemonPriceTracker) del ${fechaCorta(c.precioFecha)}.` : `Valor anotado por ti el ${fechaCorta(c.precioFecha)}.`,
          c.precioSinGradear != null && `Sin gradear valdría unos ${euros(c.precioSinGradear)}.`
        ].filter(Boolean).join(' ')),
        !c.gradeo && h('p', { class: 'suave' }, [
          c.precio != null && c.precioFecha && `Precio del ${fechaCorta(c.precioFecha)}.`,
          c.precioConsultado ? `Consultado el ${fechaCorta(c.precioConsultado)}.` : 'Aún no consultado.',
          c.precio != null && c.precioDesde != null && `Ofertas desde ${euros(c.precioDesde)}.`,
          c.precio != null && c.precioMedia30 != null && `Media de 30 días: ${euros(c.precioMedia30)}.`
        ].filter(Boolean).join(' ')),
        h('p', { class: 'suave' }, `${AVISO_PRECIO} ${avisoCambio()}`),
        opciones.mercado && h('p', {}, h('a', { class: 'boton', href: `#/mercado/cartas/${c.idioma}/${encodeURIComponent(c.cartaId)}` }, 'Valor para comprar o vender')),
        c.precioCompartido && h('p', { class: 'suave' }, 'Cardmarket junta esta versión con otra: el precio puede no corresponder a la tuya.'),
        !c.gradeo && grafica(historial.map((p) => ({ dia: p.dia, valor: p.trend })), 'Evolución del precio'),
        h('dl', {}, datos.flatMap(([t, v]) => [h('dt', {}, t), h('dd', {}, v)])),
        h('form', { onsubmit: intentar(async (ev) => {
          ev.preventDefault();
          const extras = opciones.mercado ? {
            gradeo: gradeo.leer(), pagado: pagado.value === '' ? null : Number(pagado.value), notas: notas.value, lugar: lugar.entrada.value,
            soloUna: Boolean(soloUna && soloUna.checked)
          } : {};
          const guardada = await api(`/api/coleccion/${c.id}`, { method: 'PUT', body: { estado: estado.value, cantidad: Number(cantidad.value), idioma: lengua ? lengua.value : undefined, ...extras } });
          avisar('Cambios guardados.');
          if (guardada.id === c.id) mostrar(); else location.hash = `#/carta/${guardada.id}`;
        }) },
          h('div', { class: 'campos' }, lengua && h('label', { class: 'ancho' }, 'Idioma de tu carta', lengua), h('label', { class: 'ancho' }, 'Estado', estado), h('label', {}, 'Cantidad', cantidad)),
          gradeo && gradeo.nodo,
          soloUna && h('label', { class: 'casilla' }, soloUna, `Si la gradeas: solo una de las ${c.cantidad} copias`),
          pagado && h('label', {}, 'Lo que pagaste por copia (€)', pagado),
          lugar && lugar.nodo,
          notas && h('label', {}, 'Notas', notas),
          h('div', { class: 'botones' },
            h('button', { class: 'principal' }, 'Guardar cambios'),
            h('button', { type: 'button', class: 'peligro', onclick: intentar(async () => {
              if (!confirm(`¿Quitar "${titulo(c)}" (${c.version}) de tu colección?`)) return;
              await api(`/api/coleccion/${c.id}`, { method: 'DELETE' });
              ordenVisto = ordenVisto.filter((x) => x !== c.id);
              avisar('Carta quitada.');
              location.hash = '#/';
            }) }, 'Quitar de la colección'))), venta))
  ];
}

// ---------- Añadir ----------
// Se busca siempre en español; el idioma de la carta se elige al añadirla.
const busqueda = { idioma: 'es', texto: '', coleccion: '', numero: '', pagina: 1, resultado: null };

// Nombre en español e imagen de repuesto: muchas japonesas no tienen la suya, y se usa la de la
// carta que se había encontrado.
function completar(ficha, carta) {
  ficha.nombreEs ||= carta.nombreEs;
  const repuesto = carta.imagen ? carta : carta.original;
  if (!ficha.imagen && repuesto?.imagen) {
    Object.assign(ficha, { imagen: repuesto.imagen, imagenIdioma: repuesto.imagenEnIngles ? 'en' : repuesto.idioma === 'ja' ? 'es' : repuesto.idioma || 'es', imagenPrestada: true });
  }
}
const datosExtra = (ficha) => ({
  nombreEs: ficha.nombreEs, repuesto: ficha.imagenPrestada ? { imagen: ficha.imagen, idioma: ficha.imagenIdioma } : undefined
});

const yaTengo = (coleccion, ficha) => {
  const n = coleccion.filter((c) => c.cartaId === ficha.id && c.idioma === ficha.idioma).reduce((s, c) => s + c.cantidad, 0);
  return n ? `Ya la tienes: ${n} ${n === 1 ? 'copia' : 'copias'}.` : '';
};
let avisarGuardada = null; // lo pone el escáner en vivo para poder deshacer
async function elegir(carta, escaneo) {
  const ficha = await api(`/api/cartas/${carta.idioma || busqueda.idioma}/${encodeURIComponent(carta.id)}`);
  completar(ficha, carta);
  const { conocidas, otras } = ficha.versiones;
  const grupo = (titulo, lista) => lista.length > 0 && h('optgroup', { label: titulo },
    lista.map((v) => h('option', { value: v.clave }, v.etiqueta)));
  const version = h('select', {}, grupo('Versiones que constan', conocidas), grupo('Otras (si la tuya es distinta)', otras));
  const estado = selector('NM', opciones.estados.map(([v, n, d]) => [v, `${n}: ${d}`]));
  const cantidad = h('input', { type: 'number', min: 1, max: 9999, inputmode: 'numeric', value: 1 });
  const guardar = h('button', { class: 'principal' }, 'Guardar en mi colección');
  const gradeo = opciones.mercado && camposGradeo({ h });
  const pagado = opciones.mercado && h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal' });
  const coleccion = await api('/api/coleccion');
  const tengo = yaTengo(coleccion, ficha);
  const lugar = opciones.mercado && campoLugar('', coleccion);
  const lengua = selector(ficha.idioma, Object.entries(opciones.idiomas), { onchange: intentar(async () => {
    const nueva = lengua.value;
    lengua.disabled = guardar.disabled = true; // que no se guarde a medio cambiar
    avisar(`Cargando en ${opciones.idiomas[nueva].toLowerCase()}…`);
    try {
      if (nueva === 'ja' && !carta.original) await elegirJaponesa(carta, escaneo);
      else await elegir({ ...(carta.original || carta), idioma: nueva }, escaneo);
    } catch (error) {
      lengua.value = ficha.idioma;
      throw error;
    } finally {
      lengua.disabled = guardar.disabled = false;
    }
  }) });

  const maximo = opciones.mercado && h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal' });
  const quiero = opciones.mercado && h('details', {}, h('summary', {}, icono('busco'), 'No la tengo: la busco'),
    h('label', {}, 'Pagarías hasta (€, opcional)', maximo),
    h('button', { type: 'button', onclick: intentar(async () => {
      await api('/api/busco', { method: 'POST', body: { idioma: ficha.idioma, cartaId: ficha.id, version: version.value,
        maximo: maximo.value === '' ? null : Number(maximo.value), ...datosExtra(ficha) } });
      dialogo.close();
      avisar(`Apuntada en «Busco»: ${titulo(ficha)}`);
    }) }, 'Apuntar en Busco'));
  dialogo.replaceChildren(h('form', { onsubmit: intentar(async (ev) => {
    ev.preventDefault();
    guardar.disabled = true;
    try {
      const guardada = await api('/api/coleccion', { method: 'POST', body: {
        idioma: ficha.idioma, cartaId: ficha.id, version: version.value, estado: estado.value, cantidad: Number(cantidad.value), escaneo, ...datosExtra(ficha),
        ...(opciones.mercado ? { gradeo: gradeo.leer() ?? undefined, pagado: pagado.value === '' ? undefined : Number(pagado.value), lugar: lugar.entrada.value || undefined } : {})
      } });
      avisarGuardada?.(guardada, Number(cantidad.value), titulo(ficha));
      dialogo.close();
      avisar(`Guardada: ${titulo(ficha)}`);
    } finally {
      guardar.disabled = false;
    }
  }) },
    imagenDeCarta(ficha.imagen && `${ficha.imagen}/high.webp`, ficha.nombre, 'grande'),
    h('h1', {}, titulo(ficha)),
    ficha.nombreEs && h('p', { class: 'suave' }, ficha.nombre),
    tengo && h('p', { class: 'ya-tienes' }, tengo),
    h('p', { class: 'cifra' }, h('span', { id: 'precio-elegido' })),
    h('p', { class: 'suave', id: 'precio-fecha' }),
    h('p', { class: 'suave' }, [ficha.coleccion, `${ficha.numero}/${ficha.totalColeccion ?? '?'}`, ficha.rareza, opciones.idiomas[ficha.idioma]].filter(Boolean).join(' · ')),
    ficha.prestada
      ? h('p', { class: 'suave' }, `TCGdex no tiene esta carta en ${opciones.idiomas[ficha.idioma].toLowerCase()}: se guarda en ese idioma con los datos en español o inglés.`)
      : ficha.imagen && ficha.imagenIdioma !== ficha.idioma && h('p', { class: 'suave' }, avisoImagen(ficha)),
    carta.directa && h('p', { class: 'suave' }, `Japonesa ${ficha.numero}/${ficha.totalColeccion ?? '?'}: compara el número de abajo. `,
      h('button', { type: 'button', onclick: intentar(() => elegirJaponesa(carta.original, escaneo, true)) }, 'Ver otras')),
    h('div', { class: 'campos' },
      h('label', { class: 'ancho' }, 'Idioma de tu carta', lengua),
      h('label', { class: 'ancho' }, 'Variante', version),
      h('label', { class: 'ancho' }, 'Estado', estado),
      h('label', {}, 'Cantidad', cantidad)),
    lugar && lugar.nodo,
    gradeo && h('details', {}, h('summary', {}, 'Gradeo y precio pagado (opcional)'), gradeo.nodo, h('label', {}, 'Lo que pagaste por copia (€)', pagado)),
    quiero,
    h('div', { class: 'botones' }, guardar,
      h('button', { type: 'button', onclick: () => dialogo.close() }, 'Cancelar'))));
  const pintarPrecio = () => {
    const v = [...conocidas, ...otras].find((x) => x.clave === version.value);
    dialogo.querySelector('#precio-elegido').textContent = v?.precio ? euros(v.precio.trend) : 'Sin precio';
    dialogo.querySelector('#precio-fecha').textContent = v?.precio
      ? `Precio orientativo ${v.precio.dia ? `del ${fechaCorta(v.precio.dia)}` : 'sin fecha'}` : '';
  };
  version.addEventListener('change', pintarPrecio);
  pintarPrecio();
  if (!dialogo.open) dialogo.showModal();
  dialogo.scrollTop = 0;
}

// La japonesa se elige por el dibujo o por el número impreso, sin escribir en japonés.
async function elegirJaponesa(carta, escaneo, verTodas = false) {
  avisar('Buscando las versiones japonesas… (la primera vez tarda)');
  const { cartas, exacta } = await api(`/api/japonesas?id=${encodeURIComponent(carta.id)}`);
  if (exacta && !verTodas) return elegir({ ...exacta, original: carta, nombreEs: carta.nombre, directa: true }, escaneo);
  const conDatosEnEspanol = () => elegir({ ...carta, idioma: 'ja' }, escaneo);
  if (!cartas.length) return conDatosEnEspanol();
  const rejilla = h('div', { class: 'rejilla' });
  const pintar = (numero = '') => {
    const limpio = (t) => String(t).replace(/^0+/, '').toLowerCase();
    const visibles = cartas.filter((c) => !numero.trim() || limpio(c.numero) === limpio(numero.split('/')[0].trim()));
    rejilla.replaceChildren(...visibles.map((c) => h('button', { class: 'carta', type: 'button', onclick: intentar(() => elegir({ ...c, nombreEs: carta.nombre, original: carta }, escaneo)) },
      imagenDeCarta(c.imagen && `${c.imagen}/low.webp`, c.nombre),
      h('strong', {}, `${c.numero}/${c.totalColeccion ?? '?'}`),
      h('span', { class: 'suave' }, c.coleccion))));
    if (!visibles.length) rejilla.replaceChildren(h('p', { class: 'suave' }, 'Ninguna tiene ese número.'));
  };
  pintar();
  dialogo.replaceChildren(
    h('h1', {}, '¿Cuál es la tuya?'),
    h('p', { class: 'suave' }, 'Toca la que tenga tu mismo dibujo. Muchas no tienen imagen: escribe el número de abajo de tu carta.'),
    h('input', { inputmode: 'numeric', placeholder: 'Número, por ejemplo 006', 'aria-label': 'Número de tu carta', oninput: (ev) => pintar(ev.target.value) }),
    rejilla,
    h('div', { class: 'botones' },
      h('button', { type: 'button', class: 'principal', onclick: intentar(conDatosEnEspanol) }, 'No sale: japonesa con datos en español'),
      h('button', { type: 'button', onclick: () => dialogo.close() }, 'Cancelar')));
  if (!dialogo.open) dialogo.showModal();
  dialogo.scrollTop = 0;
}

async function verAnadir() {
  const resultados = h('div', {});
  const coleccion = h('select', { onchange: (ev) => { busqueda.coleccion = ev.target.value; buscar(); } });
  let turno = 0;
  let espera;

  async function cargarColecciones() {
    coleccion.replaceChildren(h('option', { value: '' }, 'Cargando colecciones… (la primera vez tarda)'));
    const idioma = busqueda.idioma;
    const lista = await api(`/api/colecciones?idioma=${idioma}`);
    if (idioma !== busqueda.idioma) return;
    const series = Map.groupBy(lista, (c) => c.serie || 'Otras');
    coleccion.replaceChildren(h('option', { value: '' }, 'Todas'),
      ...[...series].map(([serie, sets]) => h('optgroup', { label: serie },
        sets.map((c) => h('option', { value: c.id }, `${c.nombre}${c.siglas ? ` (${c.siglas})` : ''}`)))));
    coleccion.value = busqueda.coleccion;
  }

  function pintar() {
    const r = busqueda.resultado;
    if (!r) return resultados.replaceChildren();
    if (!r.total) return resultados.replaceChildren(h('p', { class: 'suave' }, 'No hay ninguna carta así. Revisa el nombre, la colección o el número.'));
    resultados.replaceChildren(
      h('p', { class: 'suave' }, `${r.total} ${r.total === 1 ? 'resultado' : 'resultados'}. Toca tu carta.`),
      h('div', { class: 'rejilla' }, r.cartas.map((c) => h('button', { class: 'carta', type: 'button', onclick: intentar(async () => {
        await elegir(c, escaneoPendiente);
        escaneoPendiente = undefined;
      }) },
        imagenDeCarta(c.imagen && `${c.imagen}/low.webp`, c.nombre),
        h('strong', {}, c.nombre),
        h('span', { class: 'suave' }, c.coleccion),
        h('span', { class: 'suave' }, `${c.numero}/${c.totalColeccion ?? '?'}${c.imagenEnIngles ? ' · imagen en inglés' : ''}`)))),
      r.cartas.length < r.total ? h('button', { type: 'button', class: 'ancho', onclick: intentar(() => buscar(busqueda.pagina + 1)) }, 'Ver más') : '');
  }

  async function buscar(pagina = 1) {
    const mio = ++turno;
    const { idioma, texto, coleccion: set, numero } = busqueda;
    if (!texto.trim() && !set && !numero.trim()) { busqueda.resultado = null; return pintar(); }
    if (pagina === 1) resultados.replaceChildren(h('p', { class: 'suave' }, 'Buscando…'));
    try {
      const r = await api(`/api/buscar?${new URLSearchParams({ idioma, texto, coleccion: set, numero, pagina })}`);
      if (mio !== turno) return;
      if (pagina > 1) r.cartas = [...busqueda.resultado.cartas, ...r.cartas];
      busqueda.resultado = r;
      busqueda.pagina = pagina;
      pintar();
    } catch (error) {
      if (mio === turno) resultados.replaceChildren(h('p', { class: 'suave' }, error.message));
    }
  }

  const escribir = (clave) => (ev) => {
    busqueda[clave] = ev.target.value;
    clearTimeout(espera);
    espera = setTimeout(buscar, 400);
  };
  pintar();
  if (opciones.prepararEscaner) api('/api/escaner/preparar', { method: 'POST' }).catch(() => {});
  cargarColecciones().catch((error) => avisar(error.message));
  const boton = (titulo, camara, clase) => {
    const entrada = h('input', { type: 'file', accept: 'image/*', capture: camara && 'environment', hidden: true,
      onchange: intentar(async (ev) => {
        const [archivo] = ev.target.files;
        ev.target.value = '';
        if (archivo) await escanear(archivo);
      }) });
    return [h('button', { type: 'button', class: clase, onclick: () => entrada.click() }, titulo), entrada];
  };
  return [
    h('h1', {}, 'Añadir carta'),
    h('div', { class: 'botones' },
      hayCamara()
        ? h('button', { type: 'button', class: 'principal', onclick: intentar(() => abrirCamara()) }, icono('camara'), 'Escanear')
        : boton([icono('camara'), 'Hacer foto'], true, 'principal'),
      boton('Subir una foto', false)),
    h('form', { onsubmit: (ev) => { ev.preventDefault(); clearTimeout(espera); buscar(); } },
      h('div', { class: 'campos' },
        h('label', { class: 'ancho' }, 'Nombre en español (o número como 025/165)', h('input', { type: 'search', value: busqueda.texto, oninput: escribir('texto') })),
        h('label', {}, 'Colección', coleccion),
        h('label', {}, 'Número', h('input', { value: busqueda.numero, placeholder: '25', oninput: escribir('numero') }))),
      h('button', { hidden: true })),
    resultados
  ];
}

function abrirCamara(consulta = false) {
  return escanearEnVivo({
    h, api, avisar, euros, imagenDeCarta, idioma: busqueda.idioma, idiomas: opciones.idiomas, estados: opciones.estados, consulta,
    aMano: (escaneo) => { escaneoPendiente = escaneo; location.hash = '#/anadir'; },
    completar, datosExtra, yaTengo,
    // Abre la lista de japonesas encima de la cámara y espera a que se cierre.
    japonesa: async (carta, escaneo, alGuardar) => {
      avisarGuardada = alGuardar;
      try {
        await elegirJaponesa(carta, escaneo, true);
        await new Promise((ok) => dialogo.addEventListener('close', ok, { once: true }));
      } finally {
        avisarGuardada = null;
      }
    }
  });
}
// En una tienda o una feria: mirar si ya la tienes y cuánto vale, sin guardar nada.
const botonLaTengo = () => opciones.mercado && hayCamara()
  && h('p', {}, h('button', { type: 'button', class: 'principal ancho-total', onclick: intentar(() => abrirCamara(true)) }, icono('lupa'), '¿La tengo?'));

// ---------- Escáner ----------
let escaneoPendiente; // si no está entre las propuestas y la buscas a mano, cuenta como fallo

// Reduce la foto en el móvil antes de enviarla (y respeta la orientación de la cámara).
async function reducir(archivo) {
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height));
  const lienzo = h('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  return { url: lienzo.toDataURL('image/jpeg', 0.9), ancho: lienzo.width, alto: lienzo.height };
}

async function escanear(archivo) {
  dialogo.replaceChildren(h('p', {}, 'Abriendo la foto…'));
  dialogo.showModal();
  try {
    const foto = await reducir(archivo);
    const base64 = foto.url.split(',')[1];
    const { esquinas, detectada } = await api('/api/escaner/esquinas', { method: 'POST', body: { foto: base64 } });
    pedirEsquinas(foto, base64, esquinas, detectada);
  } catch (error) {
    dialogo.close();
    throw error;
  }
}

function pedirEsquinas(foto, base64, esquinas, detectada) {
  const marco = svg('polygon', { class: 'marco' });
  const tiradores = esquinas.map(() => h('button', { type: 'button', class: 'tirador', 'aria-label': 'Mover esquina' }));
  const zona = h('div', { class: 'recorte' }, h('img', { src: foto.url, alt: 'Tu foto' }),
    svg('svg', { viewBox: '0 0 1 1', preserveAspectRatio: 'none' }, marco), tiradores);
  const pintar = () => {
    marco.setAttribute('points', esquinas.map((p) => p.join(',')).join(' '));
    tiradores.forEach((t, i) => { t.style.left = `${esquinas[i][0] * 100}%`; t.style.top = `${esquinas[i][1] * 100}%`; });
  };
  tiradores.forEach((t, i) => {
    t.addEventListener('pointerdown', (ev) => t.setPointerCapture(ev.pointerId));
    t.addEventListener('pointermove', (ev) => {
      if (!t.hasPointerCapture(ev.pointerId)) return;
      const caja = zona.getBoundingClientRect();
      const limitar = (n) => Math.min(1, Math.max(0, n));
      esquinas[i] = [limitar((ev.clientX - caja.left) / caja.width), limitar((ev.clientY - caja.top) / caja.height)];
      pintar();
    });
  });
  const boton = h('button', { class: 'principal', onclick: intentar(async () => {
    boton.disabled = true;
    boton.textContent = 'Identificando… (la primera vez tarda)';
    try {
      const r = await api('/api/escaner/identificar', { method: 'POST', body: { foto: base64, esquinas, idioma: busqueda.idioma } });
      escaneoPendiente = r.escaneo;
      proponer(r);
    } catch (error) {
      boton.disabled = false;
      boton.textContent = 'Identificar';
      throw error;
    }
  }) }, 'Identificar');
  pintar();
  dialogo.replaceChildren(
    h('p', {}, detectada ? 'Comprueba que los puntos están en las 4 esquinas de la carta.' : 'No he encontrado los bordes: arrastra los 4 puntos a las esquinas de la carta.'),
    zona,
    h('div', { class: 'botones' }, boton, h('button', { type: 'button', onclick: () => dialogo.close() }, 'Cancelar')));
}

function proponer(r) {
  const cerrar = h('button', { type: 'button', onclick: () => dialogo.close() }, 'Ninguna: buscar a mano');
  dialogo.replaceChildren(
    h('h1', {}, '¿Cuál es tu carta?'),
    r.aviso ? h('p', { class: 'suave' }, r.aviso) : '',
    r.idioma ? h('p', { class: 'suave' }, r.idiomaDetectado ? `Idioma detectado: ${opciones.idiomas[r.idioma]}.` : 'No he podido leer el idioma: compruébalo.') : '',
    r.cartas.length
      ? h('div', { class: 'rejilla' }, r.cartas.map((c, i) => h('button', { class: 'carta', type: 'button', onclick: intentar(async () => {
        dialogo.close();
        await elegir(c, r.escaneo);
        escaneoPendiente = undefined;
      }) },
        imagenDeCarta(c.imagen && `${c.imagen}/low.webp`, c.nombre),
        h('strong', {}, `${i + 1}. ${c.nombre}`),
        h('span', { class: 'suave' }, c.coleccion),
        h('span', { class: 'suave' }, `${c.numero}/${c.totalColeccion ?? '?'}`))))
      : h('p', {}, 'No he reconocido la carta. Prueba con más luz, sin reflejos y sobre un fondo liso.'),
    h('div', { class: 'botones' }, cerrar));
  dialogo.scrollTop = 0;
}

// ---------- Precios ----------
const SVG = 'http://www.w3.org/2000/svg';
function svg(etiqueta, atributos = {}, ...hijos) {
  const e = document.createElementNS(SVG, etiqueta);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  e.append(...hijos);
  return e;
}

// Gráfica de una sola línea. Los días sin precio dejan hueco: no se rellenan ni valen 0.
function grafica(puntos, titulo) {
  const conValor = puntos.filter((p) => p.valor != null);
  if (conValor.length < 2) {
    return h('p', { class: 'suave' }, `${titulo}: la gráfica aparecerá cuando haya precios de al menos dos días.`);
  }
  const [ancho, alto, izq, der, arr, aba] = [340, 180, 64, 10, 10, 24];
  const tiempo = (p) => Date.parse(`${p.dia}T12:00:00`);
  const [t0, t1] = [tiempo(puntos[0]), tiempo(puntos.at(-1))];
  const maximo = Math.max(...conValor.map((p) => p.valor)) * 1.1 || 1;
  const x = (p) => izq + ((tiempo(p) - t0) / (t1 - t0 || 1)) * (ancho - izq - der);
  const y = (v) => arr + (1 - v / maximo) * (alto - arr - aba);
  let trazo = '';
  let seguido = false;
  for (const p of puntos) {
    if (p.valor == null) { seguido = false; continue; }
    trazo += `${seguido ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p.valor).toFixed(1)}`;
    seguido = true;
  }
  const lectura = h('p', { class: 'suave', 'aria-live': 'polite' });
  const marca = svg('circle', { r: 5, class: 'marca' });
  const guia = svg('line', { y1: arr, y2: alto - aba, class: 'guia' });
  const senalar = (p) => {
    for (const [k, v] of Object.entries({ cx: x(p), cy: y(p.valor) })) marca.setAttribute(k, v);
    guia.setAttribute('x1', x(p));
    guia.setAttribute('x2', x(p));
    lectura.textContent = `${fechaCorta(p.dia)}: ${euros(p.valor)}`;
  };
  const texto = (t, xx, yy, ancla) => svg('text', { x: xx, y: yy, 'text-anchor': ancla }, t);
  const dibujo = svg('svg', { viewBox: `0 0 ${ancho} ${alto}`, class: 'grafica', role: 'img', 'aria-label': titulo },
    ...[0, 0.5, 1].flatMap((f) => [
      svg('line', { x1: izq, x2: ancho - der, y1: y(maximo * f), y2: y(maximo * f), class: 'rejilla-g' }),
      texto(euros(maximo * f), izq - 6, y(maximo * f) + 4, 'end')
    ]),
    texto(fechaCorta(puntos[0].dia), izq, alto - 6, 'start'), texto(fechaCorta(puntos.at(-1).dia), ancho - der, alto - 6, 'end'),
    guia, svg('path', { d: trazo, class: 'linea' }), marca);
  const apuntar = (ev) => {
    const caja = dibujo.getBoundingClientRect();
    const px = ((ev.clientX - caja.left) / caja.width) * ancho;
    senalar(conValor.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a)));
  };
  dibujo.addEventListener('pointermove', apuntar);
  dibujo.addEventListener('pointerdown', apuntar);
  senalar(conValor.at(-1));
  return h('figure', {}, h('figcaption', {}, titulo), lectura, dibujo,
    h('details', {}, h('summary', {}, 'Ver los datos en una tabla'),
      h('dl', {}, [...puntos].reverse().flatMap((p) => [h('dt', {}, fechaCorta(p.dia)), h('dd', {}, euros(p.valor))]))));
}

async function verPrecios() {
  const r = await api('/api/precios');
  const ultimo = r.historial.at(-1);
  const dias = h('input', { type: 'number', min: 1, max: 90, inputmode: 'numeric', value: r.dias });
  const seguir = () => {
    if (location.hash !== '#/precios') return;
    if (document.activeElement === dias) setTimeout(seguir, 1500); else mostrar();
  };
  if (r.enCurso) setTimeout(seguir, 1500);
  const mias = await api('/api/coleccion');
  const cerrado = opciones.mercado ? await api('/api/sellado') : [];
  const valiosas = mias.filter((c) => c.precio != null).sort((a, b) => b.precio - a.precio).slice(0, 10);
  const compradas = [...mias, ...cerrado].filter((c) => c.precio != null && c.pagado != null);
  const sumar = (campo) => compradas.reduce((n, c) => n + c.cantidad * c[campo], 0);
  const cambios = opciones.mercado ? await listas.queHaCambiado() : [];
  const porColeccion = [...Map.groupBy(mias.filter((c) => c.precio != null), (c) => c.coleccion)]
    .map(([nombre, cs]) => [nombre, cs.reduce((n, c) => n + c.cantidad * c.precio, 0)]);
  const enCerrado = cerrado.reduce((n, s) => n + s.cantidad * (s.precio ?? 0), 0);
  if (enCerrado) porColeccion.push(['Producto cerrado', enCerrado]);
  porColeccion.sort((a, b) => b[1] - a[1]);
  if (porColeccion.length > 7) porColeccion.splice(6, porColeccion.length, ['Las demás', porColeccion.slice(6).reduce((n, [, v]) => n + v, 0)]);
  const reparto = porColeccion.length > 1 && [h('h2', {}, 'Dónde está tu valor'),
    h('dl', { class: 'reparto' }, porColeccion.flatMap(([nombre, v]) => [h('dt', {}, h('span', {}, nombre), h('b', {}, euros(v))),
      h('dd', {}, h('i', { style: `width:${Math.max(1, (v / (porColeccion[0][1] || 1)) * 100)}%` }))]))];
  return [
    h('h1', {}, 'Precios'),
    h('p', { class: 'suave' }, 'Valor orientativo de tu colección'),
    h('p', { class: 'cifra' }, ultimo?.conPrecio ? euros(ultimo.total) : 'sin precio'),
    ultimo?.sinPrecio > 0 && h('p', { class: 'suave' }, ultimo.sinPrecio === 1 ? '1 sin precio: no está sumada.' : `${ultimo.sinPrecio} sin precio: no están sumadas.`),
    h('p', { class: 'suave' }, `${AVISO_PRECIO} ${avisoCambio()}`),
    compradas.length > 0 && h('p', { class: 'veredicto' },
      `De las que has apuntado lo que pagaste: pagado ${euros(sumar('pagado'))}, valen ${euros(sumar('precio'))}.`),
    grafica(r.historial.map((d) => ({ dia: d.dia, valor: d.conPrecio ? d.total : null })), 'Valor de la colección'),
    h('p', { class: 'suave' }, 'La línea también sube o baja cuando añades o quitas cartas.'),
    ...cambios,
    ...(reparto || []),
    valiosas.length > 0 && h('h2', {}, valiosas.length === 1 ? 'Tu carta más valiosa' : `Tus ${valiosas.length} cartas más valiosas`),
    valiosas.length > 0 && h('ol', { class: 'valiosas' }, valiosas.map((c) => h('li', {},
      h('a', { href: `#/carta/${c.id}` }, h('span', {}, `${titulo(c)} · ${c.idioma.toUpperCase()} · ${c.numero}${c.gradeo ? ` · ${etiquetaGradeo(c.gradeo)}` : ''}`), h('b', {}, euros(c.precio)))))),
    h('p', {}, r.enCurso ? `Actualizando ${r.hechas} de ${r.total}…`
      : r.ultima ? `Última actualización: ${new Date(r.ultima).toLocaleString('es-ES')}` : 'Todavía no se ha actualizado.'),
    !r.enCurso && r.fallos > 0 && h('p', { class: 'suave' }, `${r.fallos} cartas no se pudieron consultar; se reintentará.`),
    h('button', { class: 'principal', disabled: r.enCurso, onclick: intentar(async () => {
      await api('/api/precios/actualizar', { method: 'POST' });
      await mostrar();
    }) }, 'Actualizar precios ahora'),
    opciones.mercado ? h('p', { class: 'suave' }, 'Los precios se actualizan solos cada día, al abrir la app.') : h('form', { onsubmit: intentar(async (ev) => {
      ev.preventDefault();
      await api('/api/precios/ajustes', { method: 'PUT', body: { dias: Number(dias.value) } });
      avisar('Guardado.');
    }) },
      h('div', { class: 'campos' }, h('label', {}, 'Actualizar solos cada (días)', dias), h('button', {}, 'Guardar')))
  ];
}

// ---------- Copias ----------
function importar(titulo, aceptar, alElegir) {
  const entrada = h('input', { type: 'file', accept: aceptar, hidden: true, onchange: intentar(async (ev) => {
    const [archivo] = ev.target.files;
    ev.target.value = '';
    if (archivo) await alElegir(await archivo.text());
  }) });
  return [h('button', { type: 'button', onclick: () => entrada.click() }, titulo), entrada];
}

function seccionNube() {
  const a = nube.ajustes();
  if (!nube.configurada()) {
    const repo = h('input', { placeholder: 'usuario/pokedex-copias', autocapitalize: 'none', autocorrect: 'off', 'aria-label': 'Repositorio privado' });
    const token = h('input', { type: 'password', autocomplete: 'off', placeholder: 'Pega aquí la clave', 'aria-label': 'Clave de GitHub' });
    const enlace = (href, texto) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, texto);
    return h('div', { class: 'producto' }, h('strong', {}, 'Copia automática en GitHub'),
      h('ol', {},
        h('li', {}, enlace('https://github.com/new', 'Crea un repositorio'), ' llamado pokedex-copias y marca «Private».'),
        h('li', {}, enlace('https://github.com/settings/personal-access-tokens/new', 'Crea una clave'), ': en «Repository access» elige «Only select repositories» y ese repositorio; en «Permissions» añade «Contents» con «Read and write»; en «Expiration», la más larga. Toca «Generate token» y cópiala.'),
        h('li', {}, 'Escribe aquí el repositorio y pega la clave.')),
      h('label', {}, 'Repositorio', repo), h('label', {}, 'Clave', token),
      h('button', { type: 'button', class: 'principal', onclick: intentar(async () => {
        await nube.conectar(repo.value, token.value);
        try {
          const r = await copiarAhoraSiNueva();
          avisar(r === 'hay' ? 'Conectado. Ya había una copia: recupérala o sustitúyela.' : 'Conectado.');
        } finally { mostrar(); }
      }) }, 'Conectar'));
  }
  return h('div', { class: 'producto' }, h('strong', {}, 'Copia automática en GitHub'),
    h('span', {}, `${a.repo} · ${a.ultima ? `última: ${new Date(a.ultima).toLocaleString('es-ES')}` : 'aún sin copia desde este móvil'}`),
    a.error && h('span', { class: 'veredicto' }, a.error),
    h('span', { class: 'suave' }, 'Se guarda sola al abrir o cerrar la app, si algo ha cambiado.'),
    h('div', { class: 'botones' },
      h('button', { type: 'button', class: 'principal', onclick: intentar(async () => {
        try {
          const r = await copiarAhora();
          avisar(r === 'vacia' ? 'No hay cartas que guardar.' : 'Guardada en GitHub.');
        } finally { mostrar(); }
      }) }, 'Guardar ahora'),
      h('button', { type: 'button', onclick: intentar(async () => {
        const { copia, apuntar } = await nube.bajar();
        if (!confirm(`Se sustituirá lo que hay en este móvil por la copia de GitHub (${copia.entradas?.length ?? 0} entradas). ¿Seguir?`)) return;
        await api('/api/importar/copia', { method: 'POST', body: { copia } });
        apuntar();
        avisar('Colección recuperada.');
        location.hash = '#/';
      }) }, 'Recuperar'),
      h('button', { type: 'button', onclick: () => { if (confirm('¿Dejar de copiar en GitHub? Las copias ya guardadas no se borran.')) { nube.olvidar(); mostrar(); } } }, 'Desconectar')));
}
// Al conectar: si en GitHub ya había una copia, no se pisa.
async function copiarAhoraSiNueva() {
  try {
    await nube.subir(async () => (await api('/api/copia')));
    return 'ok';
  } catch (error) {
    if (error.message.startsWith('En GitHub hay una copia')) return 'hay';
    throw error;
  }
}

async function verCopias() {
  const anterior = opciones.mercado ? await api('/api/anterior') : {};
  const resultado = h('div', { 'aria-live': 'polite' });
  return [
    h('h1', {}, 'Copias de seguridad'),
    enlaceAyuda(),
    h('p', { class: 'suave' }, textoCopias()),
    opciones.mercado && seccionNube(),
    h('h2', {}, 'Guardar'),
    h('div', { class: 'botones' },
      h('a', { class: 'boton principal', ...descarga('copia') }, 'Copia completa'),
      h('a', { class: 'boton', ...descarga('csv') }, 'CSV (para Excel)')),
    h('p', { class: 'suave' }, 'La copia completa incluye el historial de precios. El CSV es solo la lista de tus cartas.'),
    h('h2', {}, 'Recuperar'),
    h('div', { class: 'botones' },
      importar('Restaurar copia completa', '.json,application/json', async (texto) => {
        if (!confirm('Esto sustituye TODA tu colección por la de la copia. ¿Seguir?')) return;
        let copia;
        try { copia = JSON.parse(texto); } catch { throw new Error('Ese archivo no es una copia completa.'); }
        const r = await api('/api/importar/copia', { method: 'POST', body: { copia } });
        resultado.replaceChildren(h('p', {}, `Restaurada: ${r.cartas} registros en tu colección.`));
      }),
      importar('Importar CSV', '.csv,text/csv', async (texto) => {
        resultado.replaceChildren(h('p', {}, 'Importando… puede tardar.'));
        const r = await api('/api/importar/csv', { method: 'POST', body: { csv: texto } })
          .catch((error) => { resultado.replaceChildren(); throw error; });
        resultado.replaceChildren(h('p', {}, `${r.importadas} filas importadas, ${r.fallidas} con errores.`),
          h('ul', {}, r.errores.map((e) => h('li', {}, e))));
      })),
    h('p', { class: 'suave' }, 'El CSV añade cartas y ajusta cantidades; no borra las que no aparezcan en él.'),
    resultado,
    anterior.fecha && h('p', {}, h('button', { type: 'button', onclick: intentar(async () => {
      if (!confirm(`¿Volver a lo que había antes de la última restauración (${anterior.cartas} entradas)?`)) return;
      await api('/api/anterior', { method: 'POST' });
      avisar('Restauración deshecha.');
      location.hash = '#/';
    }) }, `↶ Deshacer la última restauración (${anterior.cartas} entradas)`))
  ];
}

// ---------- Navegación ----------
function intentar(funcion) {
  return async (...args) => {
    try { await funcion(...args); } catch (error) { avisar(error.message); }
  };
}

let visita = 0;
let origen = '#/'; // desde dónde se abrió la ficha
async function mostrar() {
  const mia = ++visita;
  // Si la pantalla tarda, se ve que está cargando en vez de parecer colgada.
  const cargando = setTimeout(() => { if (mia === visita) document.body.classList.add('cargando'); }, 200);
  const [, seccion = '', id, ...resto] = location.hash.split('/');
  const ruta = ['anadir', 'mercado', 'precios', 'copias'].includes(seccion) ? seccion : 'coleccion';
  for (const a of document.querySelectorAll('.barra a')) a.classList.toggle('activa', a.dataset.ruta === ruta);
  let contenido;
  try {
    await cargarOpciones();
    if (opciones.mercado) await prepararMoneda();
    if (opciones.mercado) document.querySelector('[data-ruta="mercado"]').hidden = false;
    if (seccion === 'anadir') contenido = await verAnadir();
    else if (seccion === 'carta') contenido = await verCarta(id);
    else if (seccion === 'mercado' && opciones.mercado) contenido = await verMercado(id, ...resto);
    else if (seccion === 'albumes') contenido = await verAlbumes();
    else if (seccion === 'album') contenido = await verAlbum(id);
    else if (seccion === 'precios') contenido = await verPrecios();
    else if (seccion === 'busco' && opciones.mercado) contenido = await listas.verBusco();
    else if (seccion === 'vender' && opciones.mercado) contenido = await listas.verVender();
    else if (seccion === 'ventas' && opciones.mercado) contenido = await listas.verVentas();
    else if (seccion === 'cerrado' && opciones.mercado) contenido = await listas.verCerrado();
    else if (seccion === 'copias') contenido = await verCopias();
    else if (seccion === 'ayuda' && opciones.mercado) contenido = verAyuda(h);
    else contenido = await verColeccion();
  } catch (error) {
    contenido = [h('p', {}, error.message), h('p', {}, h('a', { href: '#/' }, 'Volver a mi colección'))];
  }
  clearTimeout(cargando);
  if (mia !== visita) return;
  document.body.classList.remove('cargando');
  vista.replaceChildren(...contenido.flat().filter((x) => x !== false && x != null));
  // Entrada suave solo al cambiar de pantalla, no al repintar la misma.
  if (vista.dataset.hash !== location.hash) {
    vista.dataset.hash = location.hash;
    vista.classList.remove('entra');
    void vista.offsetWidth;
    vista.classList.add('entra');
  }
}

const verMercado = crearMercado({ h, api, avisar, euros, fechaCorta, imagenDeCarta, intentar, dialogo, idiomas: () => opciones.idiomas, abrirCarta: elegir });
const listas = crearListas({ h, api, avisar, euros, fechaCorta, imagenDeCarta, intentar, mostrar, titulo,
  idiomas: () => opciones.idiomas, avisoPrecio: () => `${AVISO_PRECIO} ${avisoCambio()}` });
// La copia falla en segundo plano: si se está en la pantalla principal, se repinta para avisar.
for (const estado of ['online', 'offline']) window.addEventListener(estado, () => { if (['', '#/'].includes(location.hash)) mostrar(); });
window.addEventListener('copia-fallida', () => { if (['', '#/'].includes(location.hash)) mostrar(); });

dialogo.addEventListener('close', () => { dialogo.classList.remove('zoom'); dialogo.replaceChildren(); });
alArrancar();
// La barra de abajo usa los mismos dibujos que el resto de la app.
for (const [ruta, dibujo] of Object.entries({ coleccion: 'rejilla', anadir: 'anadir', mercado: 'mercado', precios: 'subida', copias: 'copias' })) {
  document.querySelector(`[data-ruta="${ruta}"] svg`).replaceWith(icono(dibujo));
}
// Ningún fallo se queda callado.
window.addEventListener('unhandledrejection', (ev) => avisar(ev.reason?.message || 'Algo ha fallado.'));
// Al volver de una carta (o de un álbum) se vuelve al mismo punto de la lista, no arriba del todo.
const posiciones = new Map();
window.addEventListener('hashchange', (ev) => {
  const de = ev.oldURL ? new URL(ev.oldURL).hash || '#/' : '';
  const a = location.hash || '#/';
  if (de) posiciones.set(de, window.scrollY);
  const volviendo = de.startsWith('#/carta/') || (a === '#/albumes' && de.startsWith('#/album/'));
  if (a.startsWith('#/carta/') && de.startsWith('#/album/')) origen = de;
  if (!de.startsWith('#/carta/') && (a.startsWith('#/carta/') || a.startsWith('#/album/') || !de)) origen = de || '#/';
  dialogo.close();
  if (a !== '#/') marcadas = null;
  window.scrollTo(0, 0);
  mostrar().then(() => { if (volviendo) window.scrollTo(0, posiciones.get(a) || 0); });
});
mostrar();
