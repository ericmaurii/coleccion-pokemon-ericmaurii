import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearNucleo } from '../movil/nucleo.js';

// El mismo almacén que en el móvil, pero en memoria.
function almacenDePrueba() {
  const cajones = Object.fromEntries(['entradas', 'precios', 'meta', 'catalogo'].map((c) => [c, new Map()]));
  const copia = (v) => (v === undefined ? v : structuredClone(v));
  return {
    leer: async (c, k) => copia(cajones[c].get(k)),
    todos: async (c) => [...cajones[c].values()].map(copia),
    claves: async (c) => [...cajones[c].keys()],
    poner: async (c, k, v) => { cajones[c].set(k, copia(v)); },
    borrar: async (c, k) => { cajones[c].delete(k); },
    lote: async (cambios) => {
      for (const [c, k, v] of cambios) { if (v === undefined) cajones[c].delete(k); else cajones[c].set(k, copia(v)); }
    },
    sustituir: async (contenido) => {
      for (const [c, pares] of Object.entries(contenido)) cajones[c] = new Map(pares.map(([k, v]) => [k, copia(v)]));
    }
  };
}

const cm = { idProduct: 1, updated: '2026-01-10T00:00:00Z', trend: 1, 'trend-holo': 3 };
const carta = {
  id: 'sv03.5-025', localId: '025', name: 'Pikachu', category: 'Pokémon', rarity: 'Común', types: ['Rayo'],
  set: { id: 'sv03.5', name: '151', cardCount: { official: 165 } },
  variants_detailed: [{ type: 'normal', pricing: { cardmarket: cm } }, { type: 'reverse', pricing: { cardmarket: cm } }]
};
const respuestas = {
  '/es/series': [{ id: 'sv' }], '/es/series/sv': { sets: [{ id: 'sv03.5' }] },
  '/es/sets/sv03.5': { id: 'sv03.5', name: '151', cardCount: { official: 165 } },
  '/es/cards': [{ id: 'sv03.5-025', localId: '025', name: 'Pikachu' }],
  '/en/cards': [], '/es/cards/sv03.5-025': carta, '/en/cards/sv03.5-025': carta
};
const nuevo = () => crearNucleo({ almacen: almacenDePrueba(), pedir: async (ruta) => respuestas[ruta] ?? null });
const alta = { idioma: 'es', cartaId: 'sv03.5-025', version: 'reverse|0|', estado: 'NM', cantidad: 2 };

test('móvil: añadir dos veces a la vez suma, con precio e historial', async () => {
  const n = nuevo();
  assert.equal((await n.buscar({ idioma: 'es', texto: 'pika' })).total, 1);
  await Promise.all([n.anadir(alta), n.anadir(alta)]);
  const [c] = await n.listar();
  assert.deepEqual([(await n.listar()).length, c.cantidad, c.precio, c.version], [1, 4, 3, 'Reverse holo']);
  assert.equal((await n.resumenPrecios()).historial.at(-1).total, 12);
  assert.equal((await n.historialDe(c.id)).length, 1);
  await assert.rejects(n.anadir({ ...alta, cantidad: 0 }));
  await assert.rejects(n.cambiar(c.id, { estado: 'XX', cantidad: 1 }));
});

test('móvil: copias de ida y vuelta, y archivos malos que no borran nada', async () => {
  const n = nuevo();
  await n.anadir(alta);
  const antes = await n.listar();
  const copia = await n.copiaCompleta();
  const csv = await n.csv();
  assert.equal((await n.importarCsv(csv)).fallidas, 0);
  assert.equal((await n.listar())[0].cantidad, 2);
  await n.borrar(antes[0].id);
  await n.restaurar(structuredClone(copia));
  assert.deepEqual(await n.listar(), antes);
  const mala = structuredClone(copia);
  mala.entradas[0].imagen = 'https://otra-web.invalid/x';
  await assert.rejects(n.restaurar(mala));
  await assert.rejects(n.restaurar({ app: 'coleccion-pokemon', formato: 1 }), /versión de PC/);
  assert.deepEqual(await n.listar(), antes);
});

test('idioma de la carta por el texto leído', async () => {
  const { detectarIdioma } = await import('../comun/idioma.js');
  assert.equal(detectarIdioma('Debilidad x2  Resistencia  Retirada'), 'es');
  assert.equal(detectarIdioma('weaknes resistance retreat cost'), 'en');
  assert.equal(detectarIdioma('Faiblesse Résistance Retraite'), 'fr');
  assert.equal(detectarIdioma('Schwäche Resistenz Rückzug'), 'de');
  assert.equal(detectarIdioma('Debolezza Resistenza Ritirata'), 'it');
  assert.equal(detectarIdioma('Fraqueza Resistência Recuo'), 'pt');
  assert.equal(detectarIdioma('x2 -30 120'), null);
});

test('móvil: vender saca la carta, apunta el importe y se puede deshacer', async () => {
  const n = nuevo();
  const { id } = await n.anadir({ ...alta, pagado: 1 });
  await assert.rejects(n.vender(id, { cantidad: 3, precio: 5 }));
  assert.equal((await n.vender(id, { cantidad: 2, precio: 5 })).quedan, 0);
  assert.equal((await n.listar()).length, 0);
  const [venta] = await n.ventas();
  assert.deepEqual([venta.cantidad, venta.precio, venta.entrada.pagado], [2, 5, 1]);
  const copia = await n.copiaCompleta();
  assert.equal(copia.meta.ventas.length, 1);
  await nuevo().restaurar(copia);
  await n.deshacerVenta(venta.id);
  assert.equal((await n.listar())[0].cantidad, 2);
  assert.equal((await n.ventas()).length, 0);
});

test('móvil: apuntar las que faltan no duplica', async () => {
  const n = nuevo();
  assert.equal((await n.apuntarFaltan({ idioma: 'es', ids: ['sv03.5-025', 'no-existe'] })).apuntadas, 1);
  assert.equal((await n.apuntarFaltan({ idioma: 'es', ids: ['sv03.5-025'] })).apuntadas, 0);
  assert.equal((await n.busco()).length, 1);
});

test('móvil: restaurar la copia equivocada se puede deshacer', async () => {
  const vieja = nuevo();
  await vieja.anadir({ ...alta, cantidad: 1 });
  const copia = await vieja.copiaCompleta();
  const n = nuevo();
  await n.anadir({ ...alta, cantidad: 7 });
  await n.restaurar(copia);
  assert.equal((await n.listar())[0].cantidad, 1);
  assert.equal((await n.copiaCompleta()).meta.anterior, undefined);
  await n.deshacerRestauracion();
  assert.equal((await n.listar())[0].cantidad, 7);
});

test('móvil: el sitio separa copias y viaja en el CSV', async () => {
  const n = nuevo();
  await n.anadir({ ...alta, cantidad: 1, lugar: 'Carpeta azul' });
  await n.anadir({ ...alta, cantidad: 2, lugar: 'Caja' });
  await n.anadir({ ...alta, cantidad: 1 });
  const porSitio = async (x) => (await x.listar()).map((c) => [c.lugar, c.cantidad]).sort();
  assert.deepEqual(await porSitio(n), [['Caja', 2], ['Carpeta azul', 2]]);
  const otro = nuevo();
  await otro.anadir({ ...alta, cantidad: 5, lugar: 'Caja' });
  await otro.importarCsv(await n.csv());
  assert.deepEqual(await porSitio(otro), [['Caja', 2], ['Carpeta azul', 2]]);
});

test('móvil: el producto cerrado cuenta en el valor, va en la copia y «sin precio» no suma', async () => {
  let precio = 100;
  const n = crearNucleo({ almacen: almacenDePrueba(), pedir: async (ruta) => respuestas[ruta] ?? null,
    cajas: async () => ({ fecha: '2026-03-01T00:00:00Z', productos: [[7, 'Caja 151', 'Caja de sobres', precio, 90], [8, 'Lata', 'Lata', null, 5]] }) });
  await n.anadirSellado({ producto: 7, cantidad: 2, pagado: 80, lugar: 'Armario' });
  await n.anadirSellado({ producto: 7, cantidad: 1, pagado: 80, lugar: 'Armario' });
  await n.anadirSellado({ producto: 8, cantidad: 1, pagado: null });
  const hoyValor = async () => (await n.resumenPrecios()).historial.at(-1);
  assert.deepEqual(await hoyValor().then((v) => [v.total, v.conPrecio, v.sinPrecio]), [300, 3, 1]);
  precio = 120;
  await n.actualizarSellado();
  assert.equal((await hoyValor()).total, 360);
  const copia = await n.copiaCompleta();
  const otro = nuevo();
  await otro.restaurar(copia);
  assert.equal((await otro.sellado()).length, 2);
  await assert.rejects(n.anadirSellado({ producto: 99, cantidad: 1 }));
});

test('móvil: poner sitio a varias junta solo las que son iguales en todo', async () => {
  const n = nuevo();
  await n.anadir({ ...alta, cantidad: 1, lugar: 'A' });
  await n.anadir({ ...alta, cantidad: 2, lugar: 'B' });
  await n.anadir({ ...alta, cantidad: 4, lugar: 'C', notas: 'regalo' });
  const ids = (await n.listar()).map((c) => c.id);
  await n.ponerSitio({ ids, lugar: 'Carpeta' });
  assert.deepEqual((await n.listar()).map((c) => [c.lugar, c.cantidad, c.notas]).sort(), [['Carpeta', 3, ''], ['Carpeta', 4, 'regalo']]);
});

test('móvil: vender una caja se apunta, se deshace y viaja en la copia; las cajas buscadas se ponen al día', async () => {
  let precio = 100;
  const conCajas = () => crearNucleo({ almacen: almacenDePrueba(), pedir: async (ruta) => respuestas[ruta] ?? null,
    cajas: async () => ({ fecha: '2026-03-01T00:00:00Z', productos: [[7, 'Caja 151', 'Caja de sobres', precio, 90]] }) });
  const n = conCajas();
  await n.anadirSellado({ producto: 7, cantidad: 2, pagado: 80 });
  const [s] = await n.sellado();
  assert.equal((await n.venderSellado(s.id, { cantidad: 2, precio: 110 })).quedan, 0);
  assert.equal((await n.sellado()).length, 0);
  const otro = conCajas();
  await otro.restaurar(await n.copiaCompleta());
  await otro.deshacerVenta((await otro.ventas())[0].id);
  assert.deepEqual((await otro.sellado()).map((x) => [x.cantidad, x.pagado]), [[2, 80]]);
  await n.apuntarCerrado({ producto: 7, maximo: 90 });
  precio = 85;
  await n.actualizarSellado();
  assert.deepEqual((await n.buscoCerrado()).map((b) => [b.precio, b.maximo]), [[85, 90]]);
});
