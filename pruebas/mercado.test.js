import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juntar } from '../herramientas/crear-mercado.js';
import { leerVentas } from '../web/mercado.js';

test('junta productos y precios, y sin precio se queda sin precio', () => {
  const filas = juntar(
    [{ idProduct: 1, name: 'Caja', categoryName: 'Pokémon Display', dateAdded: '2026-01-02 00:00:00' },
      { idProduct: 2, name: 'Moneda', categoryName: 'Pokémon Coins', dateAdded: '' },
      { idProduct: 3, name: 'Lata', categoryName: 'Pokémon Tins', dateAdded: '2025-01-01 00:00:00' }],
    [{ idProduct: 1, trend: 100, low: 90 }, { idProduct: 3, trend: 0, low: null }]);
  assert.deepEqual(filas, [[1, 'Caja', 'Caja de sobres', 100, 90, '2026-01-02'], [3, 'Lata', 'Lata', null, null, '2025-01-01']]);
});

test('lee las ventas gradeadas y descarta lo que no tiene precio', () => {
  const filas = leerVentas({ data: { ebay: { salesByGrade: { psa9: { medianPrice: 50, count: 3 }, psa10: { smartMarketPrice: { price: 200 } }, ungraded: { medianPrice: 1 }, psa8: {} } } } });
  assert.deepEqual(filas, [{ empresa: 'PSA', nota: 10, precio: 200, ventas: null }, { empresa: 'PSA', nota: 9, precio: 50, ventas: 3 }]);
});
