import { interpretar } from '../web/codigo.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juntar, leerCambio } from '../herramientas/crear-mercado.js';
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

test('lee el cambio del BCE', () => {
  assert.deepEqual(leerCambio("<Cube time='2026-01-02'><Cube currency='USD' rate='1.1'/><Cube currency='GBP' rate='0.8'/>"),
    { fecha: '2026-01-02', tasas: { USD: 1.1, GBP: 0.8 } });
  assert.equal(leerCambio('<html>error</html>'), null);
});

test('saca empresa y certificado del código de una funda', () => {
  assert.deepEqual(interpretar('https://www.psacard.com/cert/12345678/psa'), { empresa: 'PSA', certificado: '12345678' });
  assert.deepEqual(interpretar('https://www.cgccards.com/certlookup/4123456001/'), { empresa: 'CGC', certificado: '4123456001' });
  assert.deepEqual(interpretar('0087654321'), { empresa: '', certificado: '0087654321' });
  assert.equal(interpretar('hola'), null);
});
