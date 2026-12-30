// Pantallas «Busco» (cartas que quieres) y «Para vender o cambiar» (las que te sobran).
import { sobrantes, alPrecio } from './comun/listas.js';
import { icono } from './iconos.js';

export function crearListas({ h, api, avisar, euros, fechaCorta, imagenDeCarta, intentar, mostrar, idiomas, titulo, avisoPrecio }) {
  // La explicación queda a un toque; lo importante, a la vista.
  const info = (resumen, texto) => h('details', { class: 'info' }, h('summary', {}, icono('info'), resumen), h('p', { class: 'suave' }, texto));
  const volver = () => h('p', { class: 'volver' }, h('a', { href: '#/' }, '← Volver a mi colección'));
  const detalle = (c) => `${c.coleccion} · ${c.numero} · ${idiomas()[c.idioma]} · ${c.version}`;

  async function compartir(text) {
    if (navigator.share) return navigator.share({ text }).catch((e) => { if (e.name !== 'AbortError') throw new Error('No se pudo compartir.'); });
    await navigator.clipboard.writeText(text);
    avisar('Lista copiada: pégala donde quieras.');
  }
  // Sin precios ni lo que pagarías: es para que te ayuden a encontrarlas.
  const textoBusco = (filas, cajas) => [
    ...(filas.length ? ['Cartas Pokémon que busco:', '', ...filas.map((b) => `• ${titulo(b)} — ${b.coleccion} ${b.numero} · ${idiomas()[b.idioma]} · ${b.version}`)] : []),
    ...(cajas.length ? ['', 'Producto cerrado que busco:', '', ...cajas.map((b) => `• ${b.nombre} (${b.tipo})`)] : [])].join('\n').trim();

  function cajaBuscada(b) {
    const maximo = h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal', value: b.maximo ?? '',
      onchange: intentar(async () => {
        await api(`/api/busco-cerrado/${b.id}`, { method: 'PUT', body: { maximo: maximo.value === '' ? null : Number(maximo.value) } });
        await mostrar();
      }) });
    return h('div', { class: `producto${alPrecio(b) ? ' a-precio' : ''}` }, h('strong', {}, b.nombre),
      h('span', {}, `${b.tipo} · `, h('b', {}, euros(b.precio)), b.precio != null && b.precioDia ? `, del ${fechaCorta(b.precioDia)}` : ''),
      alPrecio(b) && h('div', { class: 'veredicto' }, '¡Está a tu precio!'),
      h('label', {}, 'Pagarías hasta (€)', maximo),
      h('div', { class: 'botones' },
        h('a', { class: 'boton', href: `https://www.cardmarket.com/es/Pokemon/Products?idProduct=${b.producto}`, target: '_blank', rel: 'noopener noreferrer' }, 'Ver ofertas'),
        h('button', { type: 'button', onclick: intentar(async () => {
          if (!confirm(`¿Quitar "${b.nombre}" de la lista?`)) return;
          await api(`/api/busco-cerrado/${b.id}`, { method: 'DELETE' });
          await mostrar();
        }) }, 'Quitar')));
  }

  let filtro = ''; // colección que se está mirando
  async function verBusco() {
    const lista = await api('/api/busco');
    const cajas = (await api('/api/busco-cerrado')).sort((a, b) => alPrecio(b) - alPrecio(a) || b.id - a.id);
    const mias = await api('/api/coleccion');
    const tengo = new Set(mias.map((c) => `${c.idioma}/${c.cartaId}`));
    lista.sort((a, b) => alPrecio(b) - alPrecio(a) || (filtro ? a.numero.localeCompare(b.numero, 'es', { numeric: true }) : b.id - a.id));
    const colecciones = [...new Set(lista.map((b) => b.coleccion))].sort((a, b) => a.localeCompare(b, 'es'));
    if (!colecciones.includes(filtro)) filtro = '';
    const visibles = lista.filter((b) => !filtro || b.coleccion === filtro);
    const faltan = visibles.filter((b) => !tengo.has(`${b.idioma}/${b.cartaId}`));
    const sin = faltan.filter((b) => b.precio == null).length;
    const total = faltan.reduce((n, b) => n + (b.precio ?? 0), 0);
    const conseguidas = visibles.length - faltan.length;
    const quitar = async (cuales) => {
      for (const b of cuales) await api(`/api/busco/${b.id}`, { method: 'DELETE' });
      await mostrar();
    };
    const elegir = h('select', { 'aria-label': 'Colección', onchange: () => { filtro = elegir.value; mostrar(); } },
      h('option', { value: '' }, 'Todas las colecciones'), colecciones.map((c) => h('option', { value: c }, c)));
    elegir.value = filtro;
    return [volver(), h('h1', {}, icono('busco'), 'Busco'),
      info('Precios orientativos', `Cartas que quieres conseguir. Se te avisa cuando bajan a tu precio. ${avisoPrecio()}`),
      h('p', {}, h('a', { class: 'boton principal', href: '#/anadir' }, 'Buscar una carta para apuntar')),
      !lista.length && !cajas.length && h('p', { class: 'suave' }, 'Aún no hay ninguna. Busca una carta en «Añadir» y toca «Apuntar en Busco», o una caja en Mercado → Cajas.'),
      colecciones.length > 1 && h('p', {}, elegir),
      faltan.length + (filtro ? 0 : cajas.length) > 0 && h('p', {}, h('button', { type: 'button', onclick: intentar(() => compartir(textoBusco(faltan, filtro ? [] : cajas))) }, 'Enviar la lista')),
      !filtro && cajas.length > 0 && [h('h2', {}, icono('cerrado'), 'Cajas y sobres'), ...cajas.map(cajaBuscada), lista.length > 0 && h('h2', {}, 'Cartas')],
      faltan.length > 0 && h('p', { class: 'veredicto' }, `Conseguir ${faltan.length === 1 ? 'la que falta' : `las ${faltan.length} que faltan`}: unos ${euros(sin === faltan.length ? null : total)}${sin && sin < faltan.length ? ` (${sin} sin precio, no cuentan)` : ''}.`),
      (conseguidas > 0 || (filtro && visibles.length > 1)) && h('div', { class: 'botones' },
        conseguidas > 0 && h('button', { type: 'button', onclick: intentar(() => quitar(visibles.filter((b) => !faltan.includes(b)))) }, `Quitar las que ya tengo (${conseguidas})`),
        filtro && h('button', { type: 'button', onclick: intentar(async () => {
          if (confirm(`¿Quitar de la lista las ${visibles.length} de «${filtro}»?`)) await quitar(visibles);
        }) }, 'Quitar las de esta colección')),
      ...visibles.map((b) => {
        const maximo = h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal', value: b.maximo ?? '',
          onchange: intentar(async () => {
            await api(`/api/busco/${b.id}`, { method: 'PUT', body: { maximo: maximo.value === '' ? null : Number(maximo.value) } });
            await mostrar();
          }) });
        return h('div', { class: `producto${alPrecio(b) ? ' a-precio' : ''}` },
          h('div', { class: 'hallada' }, imagenDeCarta(b.imagen && `${b.imagen}/low.webp`, titulo(b)),
            h('div', {}, h('strong', {}, titulo(b)), h('div', { class: 'suave' }, detalle(b)),
              h('div', { class: 'precio' }, euros(b.precio)),
              alPrecio(b) && h('div', { class: 'veredicto' }, '¡Está a tu precio!'),
              tengo.has(`${b.idioma}/${b.cartaId}`) && h('div', { class: 'suave' }, 'Ya la tienes en tu colección.'))),
          h('label', {}, 'Pagarías hasta (€)', maximo),
          h('div', { class: 'botones' },
            h('a', { class: 'boton', href: `#/mercado/cartas/${b.idioma}/${encodeURIComponent(b.cartaId)}` }, 'Ver mercado'),
            h('button', { type: 'button', onclick: intentar(async () => {
              if (!confirm(`¿Quitar "${titulo(b)}" de la lista?`)) return;
              await api(`/api/busco/${b.id}`, { method: 'DELETE' });
              await mostrar();
            }) }, 'Quitar')));
      })];
  }

  function textoLista(filas, total, sin) {
    return ['Cartas Pokémon que vendo o cambio:', '',
      ...filas.map((c) => `• ${c.sobran}× ${titulo(c)} — ${c.coleccion} ${c.numero} · ${idiomas()[c.idioma]} · ${c.version} · ${c.estado}${c.gradeo ? ` · ${c.gradeo.empresa} ${c.gradeo.nota}` : ''} · ${c.precio == null ? 'sin precio' : euros(c.precio)}`),
      '', `Total orientativo: ${euros(total)}${sin ? ` (${sin} sin precio, no suman)` : ''}`].join('\n');
  }

  async function verVender() {
    const filas = sobrantes(await api('/api/coleccion'));
    const copias = filas.reduce((n, c) => n + c.sobran, 0);
    const sin = filas.reduce((n, c) => n + (c.precio == null ? c.sobran : 0), 0);
    const total = copias === sin ? null : filas.reduce((n, c) => n + c.sobran * (c.precio ?? 0), 0);
    const cabecera = [volver(), h('h1', {}, icono('repetidas'), 'Para vender o cambiar'),
      info('Precios orientativos', `Las copias que te sobran: de cada versión te quedas una, la gradeada o la de mejor estado. ${avisoPrecio()}`)];
    if (!filas.length) return [...cabecera, h('p', {}, 'No tienes ninguna carta repetida.')];
    return [...cabecera,
      h('div', { class: 'marcador' }, h('span', {}, 'Valor de lo que te sobra'), h('strong', {}, euros(total)), h('span', {}, `${copias} ${copias === 1 ? 'carta' : 'cartas'}`)),
      sin > 0 && h('p', { class: 'suave' }, `${sin} sin precio, no suman.`),
      h('p', {}, h('button', { type: 'button', class: 'principal', onclick: intentar(() => compartir(textoLista(filas, total, sin))) }, 'Enviar la lista')),
      h('ol', { class: 'valiosas' }, filas.map((c) => h('li', {}, h('a', { href: `#/carta/${c.id}` },
        h('span', {}, `${c.sobran}× ${titulo(c)} · ${c.idioma.toUpperCase()} · ${c.numero} · ${c.estado}`), h('b', {}, euros(c.precio))))))];
  }

  async function verVentas() {
    const ventas = (await api('/api/ventas')).reverse();
    const ingresado = ventas.reduce((n, v) => n + v.cantidad * v.precio, 0);
    const de = (v) => v.entrada || v.cerrado;
    const conCoste = ventas.filter((v) => de(v).pagado != null);
    const ganado = conCoste.reduce((n, v) => n + v.cantidad * (v.precio - de(v).pagado), 0);
    const cuantas = (filas, una, varias) => { const n = filas.reduce((s, v) => s + v.cantidad, 0); return n && `${n} ${n === 1 ? una : varias}`; };
    return [volver(), h('h1', {}, icono('ventas'), 'Mis ventas'),
      !ventas.length && h('p', { class: 'suave' }, 'Aún no has apuntado ninguna. Abre una carta de tu colección, o entra en «Cerrado», y toca «La he vendido».'),
      ventas.length > 0 && h('div', { class: 'marcador' }, h('span', {}, 'Has ingresado'), h('strong', {}, euros(ingresado)),
        h('span', {}, [cuantas(ventas.filter((v) => v.entrada), 'carta vendida', 'cartas vendidas'),
          cuantas(ventas.filter((v) => v.cerrado), 'producto cerrado', 'productos cerrados')].filter(Boolean).join(' · '))),
      conCoste.length > 0 && h('p', { class: 'veredicto' }, `${ganado >= 0 ? 'Ganancia' : 'Pérdida'}: ${euros(Math.abs(ganado))}`
        + (conCoste.length < ventas.length ? ' (solo cuentan las ventas con «lo que pagaste» apuntado).' : '.')),
      ...ventas.map((v) => h('div', { class: 'producto' },
        h('strong', {}, `${v.cantidad}× ${v.entrada ? titulo(v.entrada) : v.cerrado.nombre} · ${euros(v.precio)} c/u`),
        h('span', { class: 'suave' }, v.entrada ? `${v.entrada.coleccion} · ${v.entrada.numero} · ${v.entrada.idioma.toUpperCase()} · ${fechaCorta(v.fecha)}`
          : `${v.cerrado.tipo} · ${fechaCorta(v.fecha)}`),
        h('button', { type: 'button', onclick: intentar(async () => {
          if (!confirm('¿Deshacer la venta? Vuelve a tu colección.')) return;
          await api(`/api/ventas/${v.id}`, { method: 'DELETE' });
          await mostrar();
        }) }, 'Deshacer venta')))];
  }

  // Cajas, sobres y demás producto sin abrir que tienes.
  async function verCerrado() {
    const lista = await api('/api/sellado');
    const suma = (filas, campo) => filas.reduce((n, s) => n + s.cantidad * s[campo], 0);
    const conPrecio = lista.filter((s) => s.precio != null);
    const comprados = conPrecio.filter((s) => s.pagado != null);
    const unidades = lista.reduce((n, s) => n + s.cantidad, 0);
    return [volver(), h('h1', {}, icono('cerrado'), 'Producto cerrado'),
      info('Precios orientativos', 'Cajas, sobres y latas sin abrir. El precio es la «tendencia» de Cardmarket y no distingue el idioma.'),
      lista.length > 0 && h('div', { class: 'marcador' }, h('span', {}, 'Valor de lo cerrado'),
        h('strong', {}, euros(conPrecio.length ? suma(conPrecio, 'precio') : null)), h('span', {}, `${unidades} ${unidades === 1 ? 'producto' : 'productos'}`)),
      comprados.length > 0 && h('p', { class: 'veredicto' }, `Pagaste ${euros(suma(comprados, 'pagado'))} y valen ${euros(suma(comprados, 'precio'))}.`),
      h('p', {}, h('a', { class: 'boton principal', href: '#/mercado/cajas' }, 'Añadir desde Mercado')),
      !lista.length && h('p', { class: 'suave' }, 'Aún no hay nada. En Mercado → Cajas, busca el producto y toca «Lo tengo».'),
      ...lista.map((s) => {
        const numero = (valor, atributos) => h('input', { type: 'number', inputmode: 'decimal', value: valor ?? '', onchange: () => guardar(), ...atributos });
        const cantidad = numero(s.cantidad, { min: 1, max: 9999, step: 1 });
        const pagado = numero(s.pagado, { min: 0, step: 0.01 });
        const lugar = h('input', { maxlength: 60, value: s.lugar, onchange: () => guardar() });
        const guardar = intentar(async () => {
          await api(`/api/sellado/${s.id}`, { method: 'PUT', body: { cantidad: Number(cantidad.value), pagado: pagado.value === '' ? null : Number(pagado.value), lugar: lugar.value } });
          await mostrar();
        });
        const vendidas = h('input', { type: 'number', min: 1, max: s.cantidad, inputmode: 'numeric', value: 1 });
        const cobrado = h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal', required: true });
        const venta = h('details', { class: 'venta' }, h('summary', {}, icono('ventas'), 'La he vendido'),
          h('form', { onsubmit: intentar(async (ev) => {
            ev.preventDefault();
            await api(`/api/sellado/${s.id}/vender`, { method: 'POST', body: { cantidad: Number(vendidas.value), precio: Number(cobrado.value) } });
            avisar('Venta apuntada.');
            await mostrar();
          }) }, h('div', { class: 'campos' }, h('label', {}, 'Cuántos', vendidas), h('label', {}, 'Cobrado por cada uno (€)', cobrado)),
            h('button', { class: 'principal' }, 'Apuntar venta')));
        return h('div', { class: 'producto' }, h('strong', {}, s.nombre),
          h('span', {}, `${s.tipo} · `, h('b', {}, euros(s.precio)), s.precio != null && s.precioDia ? ` cada uno, del ${fechaCorta(s.precioDia)}` : ''),
          h('div', { class: 'campos' }, h('label', {}, 'Cuántos', cantidad), h('label', {}, 'Pagado cada uno (€)', pagado)),
          h('label', {}, 'Dónde está', lugar),
          h('div', { class: 'botones' },
            h('a', { class: 'boton', href: `https://www.cardmarket.com/es/Pokemon/Products?idProduct=${s.producto}`, target: '_blank', rel: 'noopener noreferrer' }, 'Ver ofertas'),
            h('button', { type: 'button', onclick: intentar(async () => {
              if (!confirm(`¿Quitar "${s.nombre}"?`)) return;
              await api(`/api/sellado/${s.id}`, { method: 'DELETE' });
              await mostrar();
            }) }, 'Quitar')), venta);
      })];
  }

  // Lo que más ha subido y bajado desde la consulta anterior de precios.
  async function queHaCambiado() {
    const cambios = await api('/api/cambios');
    const bloque = (rotulo, lista) => lista.length > 0 && [h('h3', {}, rotulo),
      h('ol', { class: 'valiosas' }, lista.slice(0, 5).map((c) => h('li', {}, h('a', { href: `#/carta/${c.id}` },
        h('span', {}, `${titulo(c)} · ${c.numero} · antes ${euros(c.antes)} (${fechaCorta(c.desde)})`),
        h('b', {}, `${c.diferencia > 0 ? '▲' : '▼'} ${euros(Math.abs(c.diferencia))}`)))))];
    return [h('h2', {}, 'Qué ha cambiado'),
      !cambios.length && h('p', { class: 'suave' }, 'Ningún cambio todavía. Se compara cada consulta de precios con la anterior.'),
      ...[bloque('Han subido', cambios.filter((c) => c.diferencia > 0).sort((a, b) => b.diferencia - a.diferencia)),
        bloque('Han bajado', cambios.filter((c) => c.diferencia < 0).sort((a, b) => a.diferencia - b.diferencia))].flat().filter(Boolean)];
  }

  return { verBusco, verVender, verVentas, verCerrado, queHaCambiado };
}
