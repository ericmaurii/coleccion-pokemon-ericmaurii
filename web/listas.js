// Pantallas «Busco» (cartas que quieres) y «Para vender o cambiar» (las que te sobran).
import { sobrantes, alPrecio } from './comun/listas.js';

export function crearListas({ h, api, avisar, euros, fechaCorta, imagenDeCarta, imagenPropia, intentar, mostrar, idiomas, titulo, avisoPrecio }) {
  const volver = () => h('p', {}, h('a', { href: '#/' }, '← Volver a mi colección'));
  const detalle = (c) => `${c.coleccion} · ${c.numero} · ${idiomas()[c.idioma]} · ${c.version}`;

  let filtro = ''; // colección que se está mirando
  async function verBusco() {
    const lista = await api('/api/busco');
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
    return [volver(), h('h1', {}, '⭐ Busco'),
      h('p', { class: 'suave' }, `Cartas que quieres conseguir. Se te avisa cuando bajan a tu precio. ${avisoPrecio()}`),
      h('p', {}, h('a', { class: 'boton principal', href: '#/anadir' }, 'Buscar una carta para apuntar')),
      !lista.length && h('p', { class: 'suave' }, 'Aún no hay ninguna. Busca una carta en «Añadir» y toca «Apuntar en Busco».'),
      colecciones.length > 1 && h('p', {}, elegir),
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
    const cabecera = [volver(), h('h1', {}, '🔁 Para vender o cambiar'),
      h('p', { class: 'suave' }, 'Las copias que te sobran: de cada versión te quedas una, la gradeada o la de mejor estado.')];
    if (!filas.length) return [...cabecera, h('p', {}, 'No tienes ninguna carta repetida.')];
    return [...cabecera,
      h('div', { class: 'marcador' }, h('span', {}, 'Valor de lo que te sobra'), h('strong', {}, euros(total)), h('span', {}, `${copias} ${copias === 1 ? 'carta' : 'cartas'}`)),
      h('p', { class: 'suave' }, [sin && `${sin} sin precio, no suman.`, avisoPrecio()].filter(Boolean).join(' ')),
      h('p', {}, h('button', { type: 'button', class: 'principal', onclick: intentar(async () => {
        const text = textoLista(filas, total, sin);
        if (navigator.share) return navigator.share({ text }).catch((e) => { if (e.name !== 'AbortError') throw new Error('No se pudo compartir.'); });
        await navigator.clipboard.writeText(text);
        avisar('Lista copiada: pégala donde quieras.');
      }) }, 'Enviar la lista')),
      h('ol', { class: 'valiosas' }, filas.map((c) => h('li', {}, h('a', { href: `#/carta/${c.id}` },
        h('span', {}, `${c.sobran}× ${titulo(c)} · ${c.idioma.toUpperCase()} · ${c.numero} · ${c.estado}`), h('b', {}, euros(c.precio))))))];
  }

  async function verVentas() {
    const ventas = (await api('/api/ventas')).reverse();
    const ingresado = ventas.reduce((n, v) => n + v.cantidad * v.precio, 0);
    const conCoste = ventas.filter((v) => v.entrada.pagado != null);
    const ganado = conCoste.reduce((n, v) => n + v.cantidad * (v.precio - v.entrada.pagado), 0);
    return [volver(), h('h1', {}, '💶 Mis ventas'),
      !ventas.length && h('p', { class: 'suave' }, 'Aún no has apuntado ninguna. Abre una carta de tu colección y toca «La he vendido».'),
      ventas.length > 0 && h('div', { class: 'marcador' }, h('span', {}, 'Has ingresado'), h('strong', {}, euros(ingresado)),
        h('span', {}, ((n) => (n === 1 ? '1 carta vendida' : `${n} cartas vendidas`))(ventas.reduce((n, v) => n + v.cantidad, 0)))),
      conCoste.length > 0 && h('p', { class: 'veredicto' }, `${ganado >= 0 ? 'Ganancia' : 'Pérdida'}: ${euros(Math.abs(ganado))}`
        + (conCoste.length < ventas.length ? ' (solo cuentan las ventas de cartas con «lo que pagaste» apuntado).' : '.')),
      ...ventas.map((v) => h('div', { class: 'producto' },
        h('strong', {}, `${v.cantidad}× ${titulo(v.entrada)} · ${euros(v.precio)} c/u`),
        h('span', { class: 'suave' }, `${v.entrada.coleccion} · ${v.entrada.numero} · ${v.entrada.idioma.toUpperCase()} · ${fechaCorta(v.fecha)}`),
        h('button', { type: 'button', onclick: intentar(async () => {
          if (!confirm('¿Deshacer la venta? La carta vuelve a tu colección.')) return;
          await api(`/api/ventas/${v.id}`, { method: 'DELETE' });
          await mostrar();
        }) }, 'Deshacer venta')))];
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

  return { verBusco, verVender, verVentas, queHaCambiado };
}
