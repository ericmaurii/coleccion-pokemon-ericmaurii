import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { crearApp } from '../servidor/app.js';
import { versionesDe } from '../servidor/versiones.js';

// TCGdex de mentira, para que las pruebas no dependan de internet.
const set = { id: 'sv03.5', name: '151', releaseDate: '2023-09-22', cardCount: { official: 165 }, abbreviation: { official: 'MEW' }, serie: { name: 'Escarlata y Púrpura' } };
const carta = (idioma) => ({
  id: 'sv03.5-025', localId: '025', name: 'Pikachu', category: 'Pokémon',
  rarity: idioma === 'en' ? 'Common' : 'Común', types: [idioma === 'en' ? 'Lightning' : 'Rayo'],
  set: { id: 'sv03.5', name: '151', cardCount: { official: 165 } },
  variants: { normal: true, reverse: true },
  variants_detailed: [
    { type: idioma === 'en' ? 'normal' : 'básico', thirdParty: { cardmarket: 1 } },
    { type: idioma === 'en' ? 'reverse' : 'reversa', thirdParty: { cardmarket: 1 } }
  ]
});
const respuestas = {
  '/es/series': [{ id: 'sv' }, { id: 'tcgp' }],
  '/es/series/sv': { sets: [{ id: 'sv03.5' }] },
  '/es/sets/sv03.5': set,
  '/es/cards': [
    { id: 'sv03.5-025', localId: '025', name: 'Pikachu' },
    { id: 'sv03.5-001', localId: '001', name: 'Energía Planta' },
    { id: 'A1-025', localId: '025', name: 'Pikachu' }
  ],
  '/en/cards': [{ id: 'sv03.5-025', image: 'https://ejemplo.invalid/en/025' }],
  '/es/cards/sv03.5-025': carta('es'),
  '/en/cards/sv03.5-025': carta('en')
};

let servidor, base, datos, app;
before(async () => {
  datos = fs.mkdtempSync(path.join(os.tmpdir(), 'coleccion-'));
  app = crearApp({ datos, pedir: async (ruta) => respuestas[ruta] ?? null });
  servidor = app.listen(0, '127.0.0.1');
  await new Promise((listo) => servidor.once('listening', listo));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => {
  servidor.close();
  app.locals.bd.close();
  fs.rmSync(datos, { recursive: true, force: true });
});

const pedir = async (ruta, method = 'GET', body) => {
  const r = await fetch(base + ruta, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { estado: r.status, datos: await r.json() };
};
const alta = { idioma: 'es', cartaId: 'sv03.5-025', version: 'reverse|0|', estado: 'NM', cantidad: 2 };

test('busca sin tildes, por número y sin cartas del juego de móvil', async () => {
  const q = async (texto) => (await pedir(`/api/buscar?idioma=es&${texto}`)).datos;
  assert.equal((await q('texto=energia')).total, 1);
  const pikachu = await q('texto=pika');
  assert.equal(pikachu.total, 1);
  assert.equal(pikachu.cartas[0].imagenEnIngles, true);
  for (const numero of ['texto=025/165', 'texto=25', 'coleccion=sv03.5&numero=25']) {
    assert.equal((await q(numero)).cartas[0].id, 'sv03.5-025', numero);
  }
  assert.equal((await q('texto=25/999')).total, 0);
  assert.equal((await q('texto=')).total, 0);
});

test('la ficha usa códigos en inglés y textos en español', async () => {
  const { datos: ficha } = await pedir('/api/cartas/es/sv03.5-025');
  assert.equal(ficha.rareza, 'Común');
  assert.deepEqual(ficha.tipos, ['Rayo']);
  assert.deepEqual(ficha.versiones.conocidas.map((v) => v.etiqueta), ['Normal', 'Reverse holo']);
  assert.ok(ficha.versiones.otras.some((v) => v.etiqueta === 'Holo · Primera edición'));
});

test('añadir, sumar, cambiar de estado y quitar', async () => {
  const primera = await pedir('/api/coleccion', 'POST', alta);
  assert.equal(primera.estado, 201);
  assert.equal(primera.datos.version, 'Reverse holo');
  assert.equal((await pedir('/api/coleccion', 'POST', alta)).datos.cantidad, 4);

  const otra = (await pedir('/api/coleccion', 'POST', { ...alta, estado: 'PL', cantidad: 1 })).datos;
  const junta = await pedir(`/api/coleccion/${otra.id}`, 'PUT', { estado: 'NM', cantidad: 1 });
  assert.equal(junta.datos.cantidad, 5);
  assert.equal((await pedir('/api/coleccion')).datos.length, 1);

  assert.equal((await pedir(`/api/coleccion/${junta.datos.id}`, 'DELETE', {})).estado, 200);
  assert.deepEqual((await pedir('/api/coleccion')).datos, []);
});

test('rechaza datos raros y peticiones de otras webs', async () => {
  for (const cambio of [{ cantidad: 0 }, { cantidad: 1.5 }, { cantidad: '2' }, { estado: 'XX' }, { idioma: '__proto__' }, { version: 'dorada' }, { cartaId: 'no-existe' }]) {
    assert.equal((await pedir('/api/coleccion', 'POST', { ...alta, ...cambio })).estado, 400, JSON.stringify(cambio));
  }
  assert.equal((await fetch(`${base}/api/coleccion`, { method: 'POST', body: 'x' })).status, 415);
  const ajena = await new Promise((listo) => http.get(`${base}/api/coleccion`, { headers: { Host: 'web-ajena.com' } }, (r) => { r.resume(); listo(r.statusCode); }));
  assert.equal(ajena, 403);
});

test('versiones: con sello y sin datos detallados', () => {
  const con = versionesDe({ variants_detailed: [{ type: 'holo', subtype: 'shadowless', stamp: ['1st-edition'] }] });
  assert.equal(con.conocidas[0].etiqueta, 'Holo · Primera edición · Sin sombra');
  const sin = versionesDe({ variants: { holo: true, firstEdition: true } });
  assert.deepEqual(sin.conocidas.map((v) => v.etiqueta), ['Holo', 'Holo · Primera edición']);
});

test('precios: reverse usa la cifra brillante, 0 es sin precio y se guarda el historial', async () => {
  const cm = (extra) => ({ idProduct: 1, updated: '2026-01-10T00:00:00Z', trend: 1, 'trend-holo': 3, ...extra });
  const v = (lista) => versionesDe({ variants_detailed: lista.map(([type, c]) => ({ type, pricing: { cardmarket: c } })) }).conocidas;
  assert.deepEqual(v([['normal', cm()], ['reverse', cm()]]).map((x) => x.precio.trend), [1, 3]);
  assert.deepEqual(v([['holo', cm()], ['reverse', cm()]]).map((x) => x.precio.trend), [1, 3]);
  assert.equal(v([['holo', cm({ trend: 0 })]])[0].precio, null);
  assert.equal(v([['normal', cm()], ['reverse', cm({ 'trend-holo': null })]])[1].precio, null);

  respuestas['/en/cards/sv03.5-025'].variants_detailed[0].pricing = { cardmarket: cm() };
  respuestas['/en/cards/sv03.5-025'].variants_detailed[1].pricing = { cardmarket: cm() };
  const guardada = (await pedir('/api/coleccion', 'POST', alta)).datos;
  assert.equal(guardada.precio, 3);
  respuestas['/en/cards/sv03.5-025'].variants_detailed[1].pricing = { cardmarket: cm({ 'trend-holo': 4, updated: '2026-02-10T00:00:00Z' }) };
  app.locals.bd.exec("UPDATE precios SET dia = '2026-01-10'");
  await app.locals.precios.actualizar({ todas: true });
  assert.deepEqual((await pedir(`/api/coleccion/${guardada.id}/precios`)).datos.map((p) => p.trend), [3, 4]);
  const resumen = (await pedir('/api/precios')).datos;
  assert.equal(resumen.historial.at(-1).total, 8);
  assert.equal((await pedir('/api/precios/ajustes', 'PUT', { dias: 0 })).estado, 400);
});

test('copias: CSV de ida y vuelta, copia completa y archivos malos', async () => {
  await pedir('/api/coleccion', 'POST', alta);
  const antes = (await pedir('/api/coleccion')).datos;
  const csv = await (await fetch(`${base}/api/exportar/csv`)).text();
  const copia = await (await fetch(`${base}/api/exportar/copia`)).json();

  for (let vez = 0; vez < 2; vez++) {
    const r = (await pedir('/api/importar/csv', 'POST', { csv })).datos;
    assert.equal(r.fallidas, 0, r.errores.join());
  }
  assert.deepEqual((await pedir('/api/coleccion')).datos.map((c) => c.cantidad), antes.map((c) => c.cantidad));

  await pedir(`/api/coleccion/${antes[0].id}`, 'DELETE', {});
  assert.equal((await pedir('/api/importar/copia', 'POST', { copia })).estado, 200);
  assert.deepEqual((await pedir('/api/coleccion')).datos, antes);

  const rota = structuredClone(copia);
  rota.tablas.mi_coleccion[0].cantidad = -1;
  assert.equal((await pedir('/api/importar/copia', 'POST', { copia: rota })).estado, 400);
  rota.tablas.cartas[0].imagen = 'http://192.168.1.1/x';
  assert.equal((await pedir('/api/importar/copia', 'POST', { copia: rota })).estado, 400);
  assert.equal((await pedir('/api/importar/copia', 'POST', { copia: { app: 'otra' } })).estado, 400);
  assert.deepEqual((await pedir('/api/coleccion')).datos, antes);
  const malo = (await pedir('/api/importar/csv', 'POST', { csv: 'id_carta;idioma;estado;cantidad\nx;zz;NM;1' })).datos;
  assert.equal(malo.fallidas, 1);
});

test('escáner: valida la foto y apunta en qué puesto quedó la carta elegida', async () => {
  const { parecidoNombres, numerosLeidos } = await import('../servidor/escaner/identificar.js');
  const nombres = parecidoNombres('BASICO Pikachv PS60', ['Pikachu', 'Raichu']);
  assert.ok(nombres.get('Pikachu') > nombres.get('Raichu'));
  assert.deepEqual(numerosLeidos('MEW ES 025/165 ©2023'), [{ numero: '25', total: 165 }]);
  assert.equal((await pedir('/api/escaner/identificar', 'POST', { foto: 'x', idioma: 'es' })).estado, 400);
});
