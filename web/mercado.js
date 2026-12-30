/* Apartado Mercado: cajas cerradas (Cardmarket) y cartas gradeadas. Solo en la versión del móvil. */

import { dinero, aEuros, simbolo, deDolares, hayDolar, avisoCambio } from './moneda.js';
import { camposGradeo, etiquetaGradeo } from './gradeo.js';
import { icono } from './iconos.js';
import { leerCodigo } from './codigo.js';
import { clave, ventasDe as ventasPsa } from './fuente.js';

export { leerVentas } from './fuente.js';

// Empresas que gradean y dónde comprobar un certificado en su propia web.
export const EMPRESAS = {
  PSA: { nombre: 'PSA (EE. UU.)', escala: 'de 1 a 10', comprobar: (n) => `https://www.psacard.com/cert/${encodeURIComponent(n)}`, nota: 'La más reconocida y la que mejor suele venderse.' },
  BGS: { nombre: 'Beckett / BGS (EE. UU.)', escala: 'de 1 a 10, con medios puntos y cuatro subnotas', comprobar: () => 'https://www.beckett.com/grading/card-lookup', nota: 'Su 10 «Black Label» es muy difícil.' },
  CGC: { nombre: 'CGC Cards (EE. UU.)', escala: 'de 1 a 10, con medios puntos', comprobar: () => 'https://www.cgccards.com/certlookup/', nota: 'Suele venderse algo por debajo de PSA.' },
  SGC: { nombre: 'SGC (EE. UU.)', escala: 'de 1 a 10', comprobar: () => 'https://www.gosgc.com/', nota: 'Poco habitual en Pokémon.' },
  TAG: { nombre: 'TAG (EE. UU.)', escala: 'de 1 a 10', comprobar: () => 'https://taggrading.com/', nota: 'Gradea con ayuda de imágenes por ordenador.' },
  ACE: { nombre: 'ACE (Reino Unido)', escala: 'de 1 a 10', comprobar: () => 'https://acegrading.com/', nota: 'Habitual en Europa.' },
  Otra: { nombre: 'Otra', escala: 'la suya', comprobar: null, nota: '' }
};

export function crearMercado({ h, api, avisar, euros, fechaCorta, imagenDeCarta, intentar, dialogo, idiomas, abrirCarta }) {
  const pestanas = (activa) => h('div', { class: 'botones pestanas' },
    [['cajas', 'Cajas'], ['cartas', 'Cartas'], ['gradeadas', 'Gradeadas']].map(([id, nombre]) =>
      h('a', { class: `boton${activa === id ? ' principal' : ''}`, href: `#/mercado/${id}` }, nombre)));
  const enlace = (href, texto) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, texto);

  // ---------- Cajas ----------
  let cajas;
  const comparadas = new Map(); // id -> { producto, pedido, sobres }

  async function verCajas() {
    cajas ??= await fetch('mercado/cajas.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!cajas) return [h('h1', {}, 'Mercado'), pestanas('cajas'), h('p', {}, 'Ahora mismo no se han podido cargar los precios de cajas. Prueba más tarde.')];
    const todos = cajas.productos.map(([id, nombre, tipo, tendencia, desde, alta]) => ({ id, nombre, tipo, tendencia, desde, alta }));
    const texto = h('input', { type: 'search', placeholder: 'Nombre en inglés (p. ej. 151, 30th)', 'aria-label': 'Buscar producto' });
    const tipo = h('select', { 'aria-label': 'Tipo' }, h('option', { value: '' }, 'Todos los tipos'),
      [...new Set(todos.map((p) => p.tipo))].sort().map((t) => h('option', { value: t }, t)));
    tipo.value = 'Caja de sobres';
    const orden = h('select', { 'aria-label': 'Orden' }, [['nuevo', 'Más nuevos'], ['barato', 'Más baratos'], ['caro', 'Más caros']]
      .map(([v, n]) => h('option', { value: v }, n)));
    const lista = h('div', {});
    const comparador = h('div', {});

    function pintarComparador() {
      if (!comparadas.size) return comparador.replaceChildren();
      const veredicto = h('p', { class: 'veredicto' });
      const calcular = () => {
        const filas = [...comparadas.values()].map((c) => {
          const pedido = c.pedido ? aEuros(c.pedido) : 0;
          const paga = pedido || c.producto.tendencia;
          return { ...c, paga, porSobre: paga && c.sobres ? paga / c.sobres : null,
            frente: pedido && c.producto.tendencia ? pedido / c.producto.tendencia - 1 : null };
        });
        for (const f of filas) {
          f.resultado.textContent = [
            f.porSobre != null && `${euros(f.porSobre)} por sobre`,
            f.frente != null && `${Math.abs(Math.round(f.frente * 100))} % ${f.frente > 0 ? 'más cara' : 'más barata'} que la tendencia`
          ].filter(Boolean).join(' · ');
        }
        const conSobre = filas.filter((f) => f.porSobre != null);
        const conPrecio = filas.filter((f) => f.frente != null);
        if (filas.length > 1 && conSobre.length === filas.length) {
          const mejor = conSobre.reduce((a, b) => (b.porSobre < a.porSobre ? b : a));
          veredicto.textContent = `Sale mejor el sobre en: ${mejor.producto.nombre}.`;
        } else if (conPrecio.length > 1) {
          const mejor = conPrecio.reduce((a, b) => (b.frente < a.frente ? b : a));
          veredicto.textContent = mejor.frente > 0
            ? `Todas te las piden por encima del mercado; la que menos: ${mejor.producto.nombre}.`
            : `Mejor oferta frente al mercado: ${mejor.producto.nombre}.`;
        } else veredicto.textContent = 'Escribe cuánto te piden o cuántos sobres trae cada una y te digo cuál conviene.';
      };
      const tarjetas = [...comparadas.values()].map((c) => {
        const campo = (nombre, clave, extra) => h('label', {}, nombre, h('input', {
          type: 'number', min: 0, inputmode: 'decimal', ...extra, value: c[clave] || '',
          oninput: (ev) => { c[clave] = Number(ev.target.value) || 0; calcular(); }
        }));
        c.resultado = h('p', { class: 'cifra-peq' });
        return h('div', { class: 'producto' },
          h('strong', {}, c.producto.nombre),
          h('span', {}, `Tendencia ${euros(c.producto.tendencia)} · desde ${euros(c.producto.desde)}`),
          h('div', { class: 'campos' }, campo(`Te piden (${simbolo()})`, 'pedido', { step: '0.01' }), campo('Sobres que trae', 'sobres', { step: 1 })),
          c.resultado,
          h('button', { type: 'button', onclick: () => { comparadas.delete(c.producto.id); pintar(); pintarComparador(); } }, 'Quitar'));
      });
      comparador.replaceChildren(h('h2', {}, 'Comparativa'), ...tarjetas, veredicto);
      calcular();
    }

    function pintar() {
      const palabras = texto.value.toLowerCase().split(/\s+/).filter(Boolean);
      const visibles = todos.filter((p) => (!tipo.value || p.tipo === tipo.value) && palabras.every((w) => p.nombre.toLowerCase().includes(w)));
      const precio = (p, sin) => p.tendencia ?? sin;
      visibles.sort(orden.value === 'barato' ? (a, b) => precio(a, 1e12) - precio(b, 1e12)
        : orden.value === 'caro' ? (a, b) => precio(b, -1) - precio(a, -1)
          : (a, b) => b.alta.localeCompare(a.alta) || b.id - a.id);
      lista.replaceChildren(
        h('p', { class: 'suave' }, `${visibles.length} productos${visibles.length > 40 ? ', se muestran 40: escribe para afinar' : ''}`),
        ...visibles.slice(0, 40).map((p) => h('div', { class: 'producto' },
          h('strong', {}, p.nombre),
          h('span', {}, p.tendencia == null ? [h('b', {}, `desde ${euros(p.desde)}`), ` · sin tendencia · ${p.tipo}`] : [h('b', {}, euros(p.tendencia)), ` tendencia · desde ${euros(p.desde)} · ${p.tipo}`]),
          h('div', { class: 'botones' },
            h('button', { type: 'button', onclick: () => loTengo(p) }, 'Lo tengo'),
            h('button', { type: 'button', onclick: () => loBusco(p) }, icono('busco'), 'Busco')),
          h('div', { class: 'enlaces' },
            h('button', { type: 'button', class: 'enlace', disabled: comparadas.has(p.id) || null, onclick: () => {
              if (comparadas.size >= 4) return avisar('Compara como mucho cuatro a la vez.');
              comparadas.set(p.id, { producto: p, pedido: 0, sobres: 0 });
              pintar();
              pintarComparador();
            } }, comparadas.has(p.id) ? 'En la comparativa' : 'Comparar'),
            enlace(`https://www.cardmarket.com/es/Pokemon/Products?idProduct=${p.id}`, 'Ver ofertas')))));
    }
    texto.addEventListener('input', pintar);
    tipo.addEventListener('change', pintar);
    orden.addEventListener('change', pintar);
    pintar();
    pintarComparador();
    return [h('h1', {}, 'Mercado'), pestanas('cajas'),
      h('details', { class: 'info' }, h('summary', {}, icono('info'), `Precios orientativos del ${fechaCorta(cajas.fecha.slice(0, 10))}`),
        h('p', { class: 'suave' }, `Son de Cardmarket. ${avisoCambio()} No distinguen el idioma ni incluyen el envío, y «desde» puede ser una oferta en mal estado o en otro idioma. Toca «Comparar» en dos o más productos para ver cuál te conviene.`)),
      comparador, texto, h('div', { class: 'campos' }, tipo, orden), lista];
  }

  // Apunta en la colección una caja o un sobre que tienes.
  async function loTengo(p) {
    const usados = [...new Set([...await api('/api/sellado'), ...await api('/api/coleccion')].map((c) => c.lugar).filter(Boolean))];
    const cantidad = h('input', { type: 'number', min: 1, max: 9999, inputmode: 'numeric', value: 1 });
    const pagado = h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal' });
    const lugar = h('input', { list: 'lugares', maxlength: 60, placeholder: 'p. ej. Armario', autocomplete: 'off' });
    dialogo.replaceChildren(h('form', { onsubmit: intentar(async (ev) => {
      ev.preventDefault();
      await api('/api/sellado', { method: 'POST', body: {
        producto: p.id, cantidad: Number(cantidad.value), pagado: pagado.value === '' ? null : Number(pagado.value), lugar: lugar.value
      } });
      dialogo.close();
      avisar('Apuntado en «Cerrado».');
    }) },
      h('h1', {}, p.nombre),
      h('p', { class: 'suave' }, `${p.tipo} · ${p.tendencia == null ? 'sin precio de tendencia: no sumará al valor' : `tendencia ${euros(p.tendencia)}`}`),
      h('label', {}, 'Cuántos tienes', cantidad),
      h('label', {}, 'Lo que pagaste por cada uno (€, opcional)', pagado),
      h('label', {}, 'Dónde lo guardas (opcional)', lugar, h('datalist', { id: 'lugares' }, usados.map((v) => h('option', { value: v })))),
      h('div', { class: 'botones' }, h('button', { class: 'principal' }, 'Guardar'),
        h('button', { type: 'button', onclick: () => dialogo.close() }, 'Cancelar'))));
    dialogo.showModal();
  }

  // Una caja que quieres: se te avisa cuando baje a tu precio.
  function loBusco(p) {
    const maximo = h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal' });
    dialogo.replaceChildren(h('form', { onsubmit: intentar(async (ev) => {
      ev.preventDefault();
      await api('/api/busco-cerrado', { method: 'POST', body: { producto: p.id, maximo: maximo.value === '' ? null : Number(maximo.value) } });
      dialogo.close();
      avisar('Apuntado en «Busco».');
    }) },
      h('h1', {}, p.nombre),
      h('p', { class: 'suave' }, `${p.tipo} · ${p.tendencia == null ? 'ahora sin precio de tendencia' : `tendencia ${euros(p.tendencia)}`}`),
      h('label', {}, 'Pagarías hasta (€, opcional)', maximo),
      h('div', { class: 'botones' }, h('button', { class: 'principal' }, 'Apuntar'),
        h('button', { type: 'button', onclick: () => dialogo.close() }, 'Cancelar'))));
    dialogo.showModal();
  }

  // ---------- Gradeadas ----------
  // Añade a la colección una carta gradeada.
  function anadirGradeada(carta, versiones, previo, alGuardar) {
    const version = h('select', {}, [...versiones.conocidas, ...versiones.otras].map((v) => h('option', { value: v.clave }, v.etiqueta)));
    const gradeo = camposGradeo({ h, previo });
    const pagado = h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal', value: previo.pagado ?? '' });
    dialogo.replaceChildren(h('form', { onsubmit: intentar(async (ev) => {
      ev.preventDefault();
      const g = gradeo.leer();
      if (!g) return avisar('Elige la empresa que la ha gradeado.');
      const guardada = await api('/api/coleccion', { method: 'POST', body: {
        idioma: carta.idioma, cartaId: carta.id, version: version.value, estado: 'NM', cantidad: 1,
        gradeo: g, pagado: pagado.value === '' ? null : Number(pagado.value),
        repuesto: carta.imagen ? { imagen: carta.imagen, idioma: 'es' } : undefined
      } });
      await alGuardar?.();
      dialogo.close();
      location.hash = `#/carta/${guardada.id}`;
    }) },
      h('h1', {}, carta.nombre), h('p', { class: 'suave' }, `${carta.coleccion} · ${carta.numero}`),
      h('label', {}, 'Versión', version), gradeo.nodo,
      h('label', {}, 'Lo que pagaste (€)', pagado),
      h('div', { class: 'botones' }, h('button', { class: 'principal' }, 'Añadir a mi colección'),
        h('button', { type: 'button', onclick: () => dialogo.close() }, 'Cancelar'))));
    if (!dialogo.open) dialogo.showModal();
  }

  // Las que se apuntaron antes solo en Mercado: se pasan a la colección sin volver a escribirlas.
  async function pasar(g) {
    let datos;
    let idioma;
    for (idioma of ['es', 'en', 'ja']) {
      datos = await api(`/api/cartas/${idioma}/${encodeURIComponent(g.carta.id)}`).catch(() => null);
      if (datos) break;
    }
    if (!datos) return avisar('No se ha podido cargar la carta.');
    anadirGradeada({ ...g.carta, idioma }, datos.versiones, g, () => api(`/api/gradeadas/${g.id}`, { method: 'DELETE' }));
  }

  async function verGradeadas() {
    const antiguas = await api('/api/gradeadas');
    const mias = (await api('/api/coleccion')).filter((c) => c.gradeo);
    const suma = (lista, campo) => (lista.length ? dinero(lista.reduce((n, c) => n + c.cantidad * c[campo], 0)) : 'sin anotar');
    // Una funda que te encuentras (en una tienda, en internet…): leer el código y comprobarla.
    const leido = h('div', {});
    const mostrarFunda = (hallado) => {
      const tuya = mias.find((c) => c.gradeo.certificado === hallado.certificado);
      const casas = hallado.empresa ? [hallado.empresa] : ['PSA', 'CGC', 'BGS'];
      leido.replaceChildren(h('div', { class: 'producto' },
        h('strong', {}, `Certificado ${hallado.certificado}${hallado.empresa ? ` · ${hallado.empresa}` : ''}`),
        tuya ? h('a', { href: `#/carta/${tuya.id}` }, `Es una de las tuyas: ${tuya.nombreEs || tuya.nombre}`) : h('span', { class: 'suave' }, 'No está en tu colección.'),
        h('span', { class: 'suave' }, 'Abre la web de la empresa: allí salen la carta y la nota de ese número. Si no coinciden con la funda, desconfía.'),
        h('div', { class: 'botones' }, casas.map((e) => enlace(EMPRESAS[e].comprobar(hallado.certificado), `Comprobar en ${e}`)),
          h('a', { class: 'boton', href: '#/mercado/cartas' }, 'Ver cuánto vale'))));
    };
    const escanearFunda = h('button', { type: 'button', onclick: intentar(async () => {
      const hallado = await leerCodigo({ h });
      if (hallado) mostrarFunda(hallado);
    }) }, icono('codigo'), 'Leer el código de una funda');
    const aMano = h('input', { inputmode: 'numeric', maxlength: 14, placeholder: 'O escribe el n.º de certificado', 'aria-label': 'Número de certificado de una funda', onchange: () => {
      const certificado = aMano.value.replace(/\s/g, '');
      if (certificado) mostrarFunda({ empresa: '', certificado });
    } });

    const nuevaClave = h('input', { type: 'password', autocomplete: 'off', placeholder: clave() ? 'Clave guardada' : 'Pega aquí tu clave', 'aria-label': 'Clave de PokemonPriceTracker' });
    return [h('h1', {}, 'Mercado'), pestanas('gradeadas'),
      h('p', {}, h('a', { class: 'boton principal', href: '#/mercado/cartas' }, 'Consultar el valor de una carta')),
      h('p', {}, escanearFunda), aMano, leido,
      h('h2', {}, 'Mis cartas gradeadas'),
      mias.length ? h('p', {}, `Pagado ${suma(mias.filter((c) => c.pagado != null), 'pagado')} · valen ${suma(mias.filter((c) => c.precio != null), 'precio')}`)
        : h('p', { class: 'suave' }, 'Abre una carta de tu colección y di que está gradeada, o añádela desde «Cartas».'),
      ...mias.map((c) => h('div', { class: 'producto' },
        h('a', { href: `#/carta/${c.id}` }, h('strong', {}, `${c.nombreEs || c.nombre} · ${etiquetaGradeo(c.gradeo)}`)),
        h('span', { class: 'suave' }, `${c.coleccion} · ${c.numero}${c.gradeo.certificado ? ` · certificado ${c.gradeo.certificado}` : ''}`),
        h('span', {}, `Pagado ${c.pagado == null ? 'sin anotar' : dinero(c.pagado)} · vale ${c.precio == null ? 'sin precio' : dinero(c.precio)}`),
        c.gradeo.certificado && EMPRESAS[c.gradeo.empresa]?.comprobar && enlace(EMPRESAS[c.gradeo.empresa].comprobar(c.gradeo.certificado), 'Comprobar certificado'))),
      antiguas.length > 0 && h('h2', {}, 'Apuntadas antes (aún no están en tu colección)'),
      ...antiguas.map((g) => h('div', { class: 'producto' },
        h('strong', {}, `${g.carta.nombre} · ${etiquetaGradeo(g)}`),
        h('span', { class: 'suave' }, `${g.carta.coleccion} · ${g.carta.numero}`),
        h('div', { class: 'botones' },
          h('button', { type: 'button', class: 'principal', onclick: intentar(() => pasar(g)) }, 'Pasar a mi colección'),
          h('button', { type: 'button', onclick: intentar(async () => {
            if (!confirm(`¿Borrar ${g.carta.nombre} ${etiquetaGradeo(g)}?`)) return;
            await api(`/api/gradeadas/${g.id}`, { method: 'DELETE' });
            window.dispatchEvent(new HashChangeEvent('hashchange'));
          }) }, 'Borrar')))),
      h('details', {}, h('summary', {}, 'Precios gradeados: poner mi clave gratuita'),
        h('ol', {}, h('li', {}, 'Entra en ', enlace('https://www.pokemonpricetracker.com/api', 'pokemonpricetracker.com'), ' y crea una cuenta gratuita (no pide tarjeta).'),
          h('li', {}, 'Copia tu clave (API key).'), h('li', {}, 'Pégala aquí. Se queda solo en este móvil.')),
        nuevaClave,
        h('div', { class: 'botones' }, h('button', { type: 'button', onclick: () => {
          const v = nuevaClave.value.trim();
          if (v) localStorage.setItem('claveGradeadas', v); else localStorage.removeItem('claveGradeadas');
          if (v) api('/api/gradeadas/actualizar', { method: 'POST' }).catch(() => {});
          nuevaClave.value = '';
          avisar(v ? 'Clave guardada.' : 'Clave borrada.');
        } }, 'Guardar clave')),
        h('p', { class: 'suave' }, 'El plan gratis da 100 consultas al día, solo ventas de cartas en inglés. Sirve para uso personal.'))];
  }

  // ---------- Valor de una carta, para comprar o vender ----------
  const ventasVistas = new Map(); // para no gastar consultas al cambiar de casa o de nota
  const enDolares = (n) => (n == null ? 'sin precio' : n.toLocaleString('es-ES', { style: 'currency', currency: 'USD' }));
  const desdeDolares = (n) => (hayDolar() ? dinero(deDolares(n)) : enDolares(n));

  function verValor(apartado, inicial) {
    const idioma = h('select', { 'aria-label': 'Idioma' }, Object.entries(idiomas()).filter(([c]) => c !== 'ja').map(([c, n]) => h('option', { value: c }, n)));
    idioma.value = 'es';
    const detalle = h('div', {});
    const resultados = h('div', { class: 'rejilla' });
    let espera;
    let turno = 0;

    function elegirEntre(cartas, alElegir) {
      resultados.replaceChildren(...cartas.map((c) => h('button', { type: 'button', class: 'carta', onclick: intentar(() => alElegir(c)) },
        imagenDeCarta(c.imagen && `${c.imagen}/low.webp`, c.nombre), h('strong', {}, c.nombre), h('span', { class: 'suave' }, `${c.coleccion} · ${c.numero}`))));
    }

    async function japonesa(carta) {
      avisar('Buscando la japonesa…');
      const { cartas, exacta } = await api(`/api/japonesas?id=${encodeURIComponent(carta.id)}`);
      const poner = (c) => abrir({ ...c, imagen: c.imagen || carta.imagen });
      if (exacta) return poner(exacta);
      if (!cartas.length) return avisar('No encuentro la versión japonesa.');
      detalle.replaceChildren(h('p', {}, 'Elige la tuya por el número de abajo:'));
      elegirEntre(cartas, poner);
    }

    async function abrir(carta) {
      const mio = ++turno;
      resultados.replaceChildren();
      detalle.replaceChildren(h('p', {}, 'Consultando…'));
      const lengua = carta.idioma || idioma.value;
      const datos = await api(`/api/cartas/${lengua}/${encodeURIComponent(carta.id)}`);
      if (mio !== turno) return;
      const filas = datos.versiones.conocidas;
      const fecha = filas.find((v) => v.precio?.dia)?.precio.dia;
      const producto = filas.find((v) => v.cardmarketId)?.cardmarketId;
      const imagen = datos.imagen || carta.imagen;
      const deQuien = { id: carta.id, nombre: datos.nombre, numero: datos.numero, coleccion: datos.coleccion, imagen };

      const casa = h('select', { 'aria-label': 'Casa de gradeo' }, h('option', { value: '' }, 'Sin gradear (raw)'),
        Object.entries(EMPRESAS).filter(([c]) => c !== 'Otra').map(([c, e]) => h('option', { value: c }, e.nombre)));
      const nota = h('select', { 'aria-label': 'Nota' }, [10, 9.5, 9, 8.5, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => h('option', { value: n }, `Nota ${n}`)));
      const version = h('select', { 'aria-label': 'Versión' }, filas.map((v, i) => h('option', { value: i }, v.etiqueta)));
      const trato = h('input', { type: 'number', min: 0, step: '0.01', inputmode: 'decimal', 'aria-label': 'Precio del trato' });
      const etiquetaTrato = h('span', {});
      const cifra = h('p', { class: 'cifra' });
      const explicacion = h('div', {});
      const comparacion = h('p', { class: 'veredicto' });
      const enlaces = h('div', { class: 'botones' });
      const todas = h('div', {});
      let vistos = await api('/api/vistos');
      const claveVisto = () => `${lengua}/${carta.id}/${casa.value}/${nota.value}`;
      const visto = h('input', { type: 'number', min: 0, step: '0.01', inputmode: 'decimal', 'aria-label': 'Precio que has visto' });
      const cajaVisto = h('label', {}, 'Anota el precio que hayas visto (€)', visto);
      visto.addEventListener('change', intentar(async () => {
        vistos = await api('/api/vistos', { method: 'PUT', body: { clave: claveVisto(), precio: Number(visto.value) } });
        pintar();
      }));
      let ventas = null; // null: no consultado
      let fallo = '';

      function pintar() {
        const graduada = casa.value;
        nota.hidden = !graduada;
        version.hidden = Boolean(graduada) || filas.length < 2;
        let valor = null;
        let moneda = euros;
        if (!graduada) {
          const v = filas[Number(version.value) || 0];
          valor = v?.precio?.trend ?? null;
          explicacion.replaceChildren(h('p', { class: 'suave' }, v?.precio
            ? `Desde ${euros(v.precio.low)} · media de 30 días ${euros(v.precio.avg30)}. Cardmarket${fecha ? `, ${fechaCorta(fecha)}` : ''}: no distingue idioma ni estado.`
            : 'Cardmarket no tiene precio de esta carta.'));
        } else {
          const fila = ventas?.find((f) => f.empresa === graduada && f.nota === Number(nota.value));
          if (fila && !hayDolar()) moneda = enDolares;
          valor = fila ? (hayDolar() ? deDolares(fila.precio) : fila.precio) : null;
          const e = EMPRESAS[graduada];
          let texto = fila ? `Ventas en eBay (en dólares, convertidas)${fila.ventas ? ` (${fila.ventas} ventas)` : ''}. Fuente: PokemonPriceTracker, cartas en inglés.` : 'No tengo precio de esa casa con esa nota. Míralo en las ventas de eBay, abajo.';
          if (lengua === 'ja') texto = 'La fuente gratuita no tiene gradeadas japonesas. Míralo en las ventas de eBay, abajo.';
          else if (!clave()) texto = 'Falta tu clave gratuita (pestaña Gradeadas). Mientras, míralo en las ventas de eBay, abajo.';
          else if (fallo) texto = fallo;
          else if (!ventas) texto = 'Consultando ventas gradeadas…';
          explicacion.replaceChildren(h('p', { class: 'suave' }, texto), h('p', { class: 'suave' }, `${e.nombre}: ${e.escala}. ${e.nota}`));
        }
        // Sin precio de la fuente, vale el que hayas anotado tú (se dice que es tuyo).
        const mio = graduada ? vistos[claveVisto()] : null;
        cajaVisto.hidden = !graduada || valor != null;
        visto.value = mio?.precio ?? '';
        if (valor == null && mio) {
          valor = mio.precio;
          moneda = euros;
          explicacion.prepend(h('p', { class: 'suave' }, `Anotado por ti el ${fechaCorta(mio.dia)}.`));
        }
        cifra.textContent = moneda(valor);
        etiquetaTrato.textContent = `Te piden o quieres pedir (${moneda === enDolares ? 'US$' : simbolo()})`;
        const precio = moneda === enDolares ? Number(trato.value) : aEuros(Number(trato.value));
        const pct = precio > 0 && valor ? Math.round((precio / valor - 1) * 100) : null;
        comparacion.textContent = pct == null ? '' : pct === 0 ? 'Igual que el mercado.'
          : `${Math.abs(pct)} % ${pct > 0 ? 'por encima' : 'por debajo'} del mercado.`;
        const busca = [lengua === 'ja' ? 'pokemon japanese' : 'pokemon', carta.nombreIngles || datos.nombre, datos.numero, graduada, graduada && nota.value].filter(Boolean).join(' ');
        enlaces.replaceChildren(...[
          enlace(`https://www.ebay.es/sch/i.html?_nkw=${encodeURIComponent(busca)}&LH_Sold=1&LH_Complete=1`, 'Vendidas en eBay'),
          producto && enlace(`https://www.cardmarket.com/es/Pokemon/Products?idProduct=${producto}`, 'Ofertas en Cardmarket')].filter(Boolean));
      }

      async function consultarGradeadas() {
        if (!casa.value || ventas || lengua === 'ja' || !clave()) return;
        fallo = '';
        try {
          if (!ventasVistas.has(carta.id)) ventasVistas.set(carta.id, await ventasPsa(carta.id));
          ventas = ventasVistas.get(carta.id);
          todas.replaceChildren(ventas.length ? h('details', {}, h('summary', {}, 'Ver todas las notas con precio'),
            h('table', {}, ventas.map((f) => h('tr', {}, h('td', {}, `${f.empresa} ${f.nota}`), h('td', {}, desdeDolares(f.precio)), h('td', { class: 'suave' }, f.ventas ? `${f.ventas} ventas` : '')))))
            : '');
        } catch (error) {
          fallo = error.message;
        }
        pintar();
      }
      casa.addEventListener('change', () => { trato.value = ''; pintar(); consultarGradeadas(); });
      for (const s of [nota, version]) s.addEventListener('change', pintar);
      trato.addEventListener('input', pintar);

      detalle.replaceChildren(h('div', { class: 'producto' },
        h('div', { class: 'hallada' }, imagenDeCarta(imagen && `${imagen}/low.webp`, datos.nombre),
          h('div', {}, h('h2', {}, datos.nombre), h('div', { class: 'suave' }, `${datos.coleccion} · ${datos.numero} · ${idiomas()[lengua]}`),
            lengua !== 'ja' && h('button', { type: 'button', onclick: intentar(() => japonesa(carta)) }, 'Ver la japonesa'))),
        h('div', { class: 'campos' }, casa, nota, version),
        cifra, explicacion, cajaVisto,
        h('label', {}, etiquetaTrato, trato), comparacion,
        enlaces, todas,
        h('button', { type: 'button', onclick: () => anadirGradeada({ ...deQuien, idioma: lengua }, datos.versiones,
          { empresa: casa.value || 'PSA', nota: casa.value ? Number(nota.value) : 10 }) }, 'La tengo gradeada: añadirla'),
        h('button', { type: 'button', onclick: intentar(() => abrirCarta({ ...deQuien, idioma: lengua })) }, 'La tengo o la busco: apuntarla')));
      pintar();
    }

    const buscar = h('input', { type: 'search', placeholder: 'Nombre o número de la carta', 'aria-label': 'Buscar carta', oninput: () => {
      clearTimeout(espera);
      espera = setTimeout(intentar(async () => {
        const mio = ++turno;
        detalle.replaceChildren();
        if (!buscar.value.trim()) return resultados.replaceChildren();
        const { cartas } = await api(`/api/buscar?${new URLSearchParams({ idioma: idioma.value, texto: buscar.value })}`);
        if (mio !== turno) return;
        if (!cartas.length) return resultados.replaceChildren(h('p', { class: 'suave' }, 'No hay ninguna carta así.'));
        elegirEntre(cartas, abrir);
      }), 400);
    } });
    idioma.addEventListener('change', () => buscar.dispatchEvent(new Event('input')));
    if (inicial) intentar(() => abrir(inicial))();
    return [h('h1', {}, 'Mercado'), pestanas('cartas'), h('h2', {}, 'Valor de una carta'), buscar, h('div', { class: 'campos' }, idioma), resultados, detalle];
  }

  // #/mercado/cartas/<idioma>/<carta> abre directamente la ficha (desde tu colección).
  const mostrarApartado = (apartado, idiomaCarta, cartaId) => {
    if (apartado === 'gradeadas') return verGradeadas();
    if (apartado === 'cartas') return verValor(apartado, cartaId && { id: decodeURIComponent(cartaId), idioma: idiomaCarta });
    return verCajas();
  };
  return mostrarApartado;
}
