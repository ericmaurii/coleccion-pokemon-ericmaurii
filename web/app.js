const vista = document.querySelector('#vista');
const dialogo = document.querySelector('#dialogo');
const TIPO_VERSION = { normal: 'Normal', holo: 'Holo', reverse: 'Reverse holo', primera: 'Primera edición' };

// Crea elementos sin usar HTML en texto: los nombres que llegan de fuera nunca se ejecutan.
function h(etiqueta, atributos = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === false || valor == null) continue;
    if (clave.startsWith('on')) e.addEventListener(clave.slice(2), valor);
    else if (clave === 'value' || clave === 'open') e[clave] = valor;
    else e.setAttribute(clave, valor === true ? '' : valor);
  }
  e.append(...hijos.flat().filter((x) => x !== false && x != null));
  return e;
}

async function api(ruta, { method = 'GET', body } = {}) {
  let respuesta;
  try {
    respuesta = await fetch(ruta, {
      method,
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {})
    });
  } catch {
    throw new Error('No hay conexión con la app. ¿Sigue encendido el PC?');
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.error || 'Algo ha fallado.');
  return datos;
}

let temporizador;
function avisar(mensaje) {
  document.querySelector('#aviso').textContent = mensaje;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { document.querySelector('#aviso').textContent = ''; }, 4000);
}

let opciones;
const cargarOpciones = async () => (opciones ??= await api('/api/opciones'));
const nombreEstado = (codigo) => opciones.estados.find(([c]) => c === codigo)?.[1] ?? codigo;

function selector(valor, lista, atributos = {}) {
  const s = h('select', atributos, lista.map(([v, t]) => h('option', { value: v }, t)));
  s.value = valor;
  return s;
}

function imagenDeCarta(url, nombre, clase = '') {
  const caja = h('div', { class: `imagen ${clase}` }, h('span', {}, 'Sin imagen'));
  if (url) {
    caja.append(h('img', { src: url, alt: nombre, loading: clase ? 'eager' : 'lazy', onerror: (ev) => ev.target.remove() }));
  }
  return caja;
}
const imagenPropia = (c, calidad) =>
  c.tieneImagen ? `/imagenes/${c.idioma}/${encodeURIComponent(c.cartaId)}/${calidad}` : null;

// ---------- Mi colección ----------
const filtros = { texto: '', coleccion: '', rareza: '', tipo: '', idioma: '', variante: '', orden: 'alta', invertir: false, abiertos: false };
const tiposDe = (c) => (c.tipos.length ? c.tipos : [c.categoria].filter(Boolean));
const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const porNumero = (a, b) => (a.coleccionFecha || '').localeCompare(b.coleccionFecha || '')
  || a.coleccion.localeCompare(b.coleccion, 'es') || a.numero.localeCompare(b.numero, 'es', { numeric: true });
const ORDENES = {
  alta: (a, b) => b.fechaAlta.localeCompare(a.fechaAlta) || b.id - a.id,
  nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es') || porNumero(a, b),
  numero: porNumero
};

function cumple(c) {
  const f = filtros;
  return (!f.texto || sinTildes(`${c.nombre} ${c.coleccion} ${c.numero}`).includes(sinTildes(f.texto)))
    && (!f.coleccion || c.coleccionId === f.coleccion)
    && (!f.rareza || (c.rareza || 'Sin rareza') === f.rareza)
    && (!f.tipo || tiposDe(c).includes(f.tipo))
    && (!f.idioma || c.idioma === f.idioma)
    && (!f.variante || (f.variante === 'primera' ? c.primeraEdicion : c.tipo === f.variante));
}

async function verColeccion() {
  const cartas = await api('/api/coleccion');
  if (!cartas.length) {
    return [h('h1', {}, 'Mi colección'), h('p', { class: 'suave' }, 'Todavía no hay cartas.'),
      h('a', { href: '#/anadir' }, h('button', { class: 'principal' }, 'Añadir la primera'))];
  }
  const resumen = h('p', { class: 'suave' });
  const rejilla = h('div', { class: 'rejilla' });

  function pintar() {
    const lista = cartas.filter(cumple).sort(ORDENES[filtros.orden]);
    if (filtros.invertir) lista.reverse();
    const copias = lista.reduce((n, c) => n + c.cantidad, 0);
    resumen.textContent = `${copias} ${copias === 1 ? 'carta' : 'cartas'} en total`
      + (lista.length < cartas.length ? ` (con los filtros puestos)` : '');
    rejilla.replaceChildren(...(lista.length ? lista.map((c) => h('a', { class: 'carta', href: `#/carta/${c.id}` },
      imagenDeCarta(imagenPropia(c, 'low'), c.nombre),
      c.cantidad > 1 && h('span', { class: 'cantidad' }, `×${c.cantidad}`),
      h('strong', {}, c.nombre),
      h('span', { class: 'suave' }, `${c.coleccion} · ${c.numero}`),
      h('span', { class: 'suave' }, `${c.idioma.toUpperCase()} · ${c.version} · ${c.estado}`)
    )) : [h('p', { class: 'suave ancho' }, 'Ninguna carta cumple esos filtros.')]));
  }

  const cambiar = (clave) => (ev) => { filtros[clave] = ev.target.value; pintar(); };
  const unicos = (pares) => [...new Map(pares)].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  const filtro = (titulo, clave, pares) => {
    if (!pares.some(([v]) => v === filtros[clave])) filtros[clave] = '';
    return h('label', {}, titulo, selector(filtros[clave], [['', 'Todo'], ...pares], { onchange: cambiar(clave) }));
  };

  const panel = h('details', { open: filtros.abiertos, ontoggle: (ev) => { filtros.abiertos = ev.target.open; } },
    h('summary', {}, 'Filtros y orden'),
    h('div', { class: 'campos' },
      filtro('Colección', 'coleccion', unicos(cartas.map((c) => [c.coleccionId, c.coleccion]))),
      filtro('Rareza', 'rareza', unicos(cartas.map((c) => [c.rareza || 'Sin rareza', c.rareza || 'Sin rareza']))),
      filtro('Tipo', 'tipo', unicos(cartas.flatMap((c) => tiposDe(c).map((t) => [t, t])))),
      filtro('Idioma', 'idioma', unicos(cartas.map((c) => [c.idioma, opciones.idiomas[c.idioma]]))),
      filtro('Variante', 'variante', Object.entries(TIPO_VERSION)),
      h('label', {}, 'Ordenar por', selector(filtros.orden,
        [['alta', 'Fecha de alta'], ['nombre', 'Nombre'], ['numero', 'Colección y número']], { onchange: cambiar('orden') })),
      h('button', { type: 'button', onclick: () => { filtros.invertir = !filtros.invertir; pintar(); } }, 'Invertir orden'),
      h('button', { type: 'button', onclick: () => {
        Object.assign(filtros, { texto: '', coleccion: '', rareza: '', tipo: '', idioma: '', variante: '' });
        mostrar();
      } }, 'Quitar filtros')));

  pintar();
  return [h('h1', {}, 'Mi colección'), resumen,
    h('input', { type: 'search', placeholder: 'Buscar en mi colección', value: filtros.texto,
      'aria-label': 'Buscar en mi colección', oninput: cambiar('texto') }),
    panel, rejilla];
}

// ---------- Ficha ----------
async function verCarta(id) {
  const c = await api(`/api/coleccion/${id}`);
  const estado = selector(c.estado, opciones.estados.map(([v, n, d]) => [v, `${n}: ${d}`]));
  const cantidad = h('input', { type: 'number', min: 1, max: 9999, inputmode: 'numeric', value: c.cantidad });
  const datos = [
    ['Colección', c.coleccion], ['Número', c.numero], ['Rareza', c.rareza || 'Sin rareza'],
    ['Tipo', tiposDe(c).join(', ') || '—'], ['Idioma', opciones.idiomas[c.idioma]], ['Variante', c.version],
    ['Estado', nombreEstado(c.estado)], ['Añadida', new Date(c.fechaAlta).toLocaleDateString('es-ES')]
  ];
  return [
    h('p', {}, h('a', { href: '#/' }, '← Volver a mi colección')),
    h('div', { class: 'ficha' },
      h('div', {}, imagenDeCarta(imagenPropia(c, 'high'), c.nombre, 'grande'),
        c.tieneImagen && c.imagenIdioma !== c.idioma && h('p', { class: 'suave' }, 'No hay imagen en tu idioma: se muestra la inglesa.')),
      h('div', {},
        h('h1', {}, c.nombre),
        h('dl', {}, datos.flatMap(([t, v]) => [h('dt', {}, t), h('dd', {}, v)])),
        h('form', { onsubmit: intentar(async (ev) => {
          ev.preventDefault();
          const guardada = await api(`/api/coleccion/${c.id}`, { method: 'PUT', body: { estado: estado.value, cantidad: Number(cantidad.value) } });
          avisar('Cambios guardados.');
          if (guardada.id === c.id) mostrar(); else location.hash = `#/carta/${guardada.id}`;
        }) },
          h('div', { class: 'campos' }, h('label', { class: 'ancho' }, 'Estado', estado), h('label', {}, 'Cantidad', cantidad)),
          h('div', { class: 'botones' },
            h('button', { class: 'principal' }, 'Guardar cambios'),
            h('button', { type: 'button', class: 'peligro', onclick: intentar(async () => {
              if (!confirm(`¿Quitar "${c.nombre}" (${c.version}) de tu colección?`)) return;
              await api(`/api/coleccion/${c.id}`, { method: 'DELETE' });
              avisar('Carta quitada.');
              location.hash = '#/';
            }) }, 'Quitar de la colección')))))
  ];
}

// ---------- Añadir ----------
const busqueda = { idioma: localStorage.getItem('idioma') || 'es', texto: '', coleccion: '', numero: '', pagina: 1, resultado: null };

async function elegir(carta) {
  const ficha = await api(`/api/cartas/${busqueda.idioma}/${encodeURIComponent(carta.id)}`);
  const { conocidas, otras } = ficha.versiones;
  const grupo = (titulo, lista) => lista.length > 0 && h('optgroup', { label: titulo },
    lista.map((v) => h('option', { value: v.clave }, v.etiqueta)));
  const version = h('select', {}, grupo('Versiones que constan', conocidas), grupo('Otras (si la tuya es distinta)', otras));
  const estado = selector('NM', opciones.estados.map(([v, n, d]) => [v, `${n}: ${d}`]));
  const cantidad = h('input', { type: 'number', min: 1, max: 9999, inputmode: 'numeric', value: 1 });
  const guardar = h('button', { class: 'principal' }, 'Guardar en mi colección');

  dialogo.replaceChildren(h('form', { onsubmit: intentar(async (ev) => {
    ev.preventDefault();
    guardar.disabled = true;
    try {
      await api('/api/coleccion', { method: 'POST', body: {
        idioma: ficha.idioma, cartaId: ficha.id, version: version.value, estado: estado.value, cantidad: Number(cantidad.value)
      } });
      dialogo.close();
      avisar(`Guardada: ${ficha.nombre}`);
    } finally {
      guardar.disabled = false;
    }
  }) },
    imagenDeCarta(ficha.imagen && `${ficha.imagen}/high.webp`, ficha.nombre, 'grande'),
    h('h1', {}, ficha.nombre),
    h('p', { class: 'suave' }, [ficha.coleccion, `${ficha.numero}/${ficha.totalColeccion ?? '?'}`, ficha.rareza, opciones.idiomas[ficha.idioma]].filter(Boolean).join(' · ')),
    ficha.imagen && ficha.imagenIdioma !== ficha.idioma && h('p', { class: 'suave' }, 'No hay imagen en tu idioma: se muestra la inglesa.'),
    h('div', { class: 'campos' },
      h('label', { class: 'ancho' }, 'Variante', version),
      h('label', { class: 'ancho' }, 'Estado', estado),
      h('label', {}, 'Cantidad', cantidad)),
    h('div', { class: 'botones' }, guardar,
      h('button', { type: 'button', onclick: () => dialogo.close() }, 'Cancelar'))));
  dialogo.showModal();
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
    if (!r.total) return resultados.replaceChildren(h('p', { class: 'suave' }, 'No hay ninguna carta así. Revisa el idioma, la colección o el número.'));
    resultados.replaceChildren(
      h('p', { class: 'suave' }, `${r.total} ${r.total === 1 ? 'resultado' : 'resultados'}. Toca tu carta.`),
      h('div', { class: 'rejilla' }, r.cartas.map((c) => h('button', { class: 'carta', type: 'button', onclick: intentar(() => elegir(c)) },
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
  const idioma = selector(busqueda.idioma, Object.entries(opciones.idiomas), { onchange: intentar(async (ev) => {
    Object.assign(busqueda, { idioma: ev.target.value, coleccion: '', resultado: null });
    localStorage.setItem('idioma', busqueda.idioma);
    await cargarColecciones();
    await buscar();
  }) });

  pintar();
  cargarColecciones().catch((error) => avisar(error.message));
  return [
    h('h1', {}, 'Añadir carta'),
    h('form', { onsubmit: (ev) => { ev.preventDefault(); clearTimeout(espera); buscar(); } },
      h('div', { class: 'campos' },
        h('label', {}, 'Idioma de tu carta', idioma),
        h('label', { class: 'ancho' }, 'Nombre (o número como 025/165)', h('input', { type: 'search', value: busqueda.texto, oninput: escribir('texto') })),
        h('label', {}, 'Colección', coleccion),
        h('label', {}, 'Número', h('input', { value: busqueda.numero, placeholder: '25', oninput: escribir('numero') }))),
      h('button', { hidden: true })),
    resultados
  ];
}

// ---------- Navegación ----------
function intentar(funcion) {
  return async (...args) => {
    try { await funcion(...args); } catch (error) { avisar(error.message); }
  };
}

let visita = 0;
async function mostrar() {
  const mia = ++visita;
  const [, seccion = '', id] = location.hash.split('/');
  const ruta = seccion === 'anadir' ? 'anadir' : 'coleccion';
  for (const a of document.querySelectorAll('.barra a')) a.classList.toggle('activa', a.dataset.ruta === ruta);
  let contenido;
  try {
    await cargarOpciones();
    if (seccion === 'anadir') contenido = await verAnadir();
    else if (seccion === 'carta') contenido = await verCarta(id);
    else contenido = await verColeccion();
  } catch (error) {
    contenido = [h('p', {}, error.message), h('p', {}, h('a', { href: '#/' }, 'Volver a mi colección'))];
  }
  if (mia === visita) vista.replaceChildren(...contenido);
}

dialogo.addEventListener('close', () => dialogo.replaceChildren());
window.addEventListener('hashchange', () => { dialogo.close(); window.scrollTo(0, 0); mostrar(); });
mostrar();
