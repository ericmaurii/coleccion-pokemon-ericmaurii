import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sobrantes, cambio, alPrecio } from '../comun/listas.js';

const carta = (datos) => ({ idioma: 'es', cartaId: 'a-1', tipo: 'normal', primeraEdicion: false, extra: '', estado: 'NM', cantidad: 1, gradeo: null, precio: 2, ...datos });

test('de cada versión sobra todo menos la mejor copia', () => {
  const filas = sobrantes([carta({ id: 1, cantidad: 3, estado: 'LP' }), carta({ id: 2, estado: 'NM' }), carta({ id: 3, tipo: 'holo' })]);
  assert.deepEqual(filas.map((c) => [c.id, c.sobran]), [[1, 3]]);
  assert.deepEqual(sobrantes([carta({ id: 1 }), carta({ id: 2, gradeo: { empresa: 'PSA', nota: 9 } })]).map((c) => c.id), [1]);
});

test('el cambio compara los dos últimos días con precio', () => {
  const dias = (...precios) => ({ dias: Object.fromEntries(precios.map((trend, i) => [`2026-01-0${i + 1}`, { trend }])) });
  assert.deepEqual(cambio(dias(1, 2, null, 1.5)), { desde: '2026-01-02', antes: 2, ahora: 1.5, diferencia: -0.5 });
  assert.equal(cambio(dias(1)), null);
  assert.equal(cambio(dias(3, 3)), null);
});

test('una carta buscada está a tu precio solo si hay precio y máximo', () => {
  assert.equal(alPrecio({ precio: 4, maximo: 5 }), true);
  assert.equal(alPrecio({ precio: null, maximo: 5 }), false);
  assert.equal(alPrecio({ precio: 4, maximo: null }), false);
});
