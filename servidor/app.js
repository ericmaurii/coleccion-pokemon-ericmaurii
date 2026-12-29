import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { abrirBaseDeDatos } from './bd.js';
import { crearTcgdex, ErrorTcgdex } from './tcgdex.js';
import { crearCatalogo, IDIOMAS } from './catalogo.js';
import { crearColeccion, ESTADOS } from './coleccion.js';
import { crearImagenes } from './imagenes.js';
import { crearPrecios, hoy } from './precios.js';
import { crearEscaner } from './escaner/escaner.js';
import { crearCopias, ErrorCopia } from './copias.js';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');

class ErrorDatos extends Error {}
const exigir = (condicion, mensaje) => { if (!condicion) throw new ErrorDatos(mensaje); };
const texto = (valor, maximo = 80) => (typeof valor === 'string' ? valor.slice(0, maximo) : '');
const idiomaValido = (valor) => { exigir(Object.hasOwn(IDIOMAS, valor), 'Idioma no válido.'); return valor; };
const idValido = (valor) => { exigir(/^\d{1,12}$/.test(valor), 'Identificador no válido.'); return Number(valor); };
const estadoValido = (valor) => { exigir(ESTADOS.some(([c]) => c === valor), 'Estado no válido.'); return valor; };
const cantidadValida = (valor) => {
  exigir(Number.isInteger(valor) && valor >= 1 && valor <= 9999, 'La cantidad debe estar entre 1 y 9999.');
  return valor;
};

export function crearApp({ datos, pedir = crearTcgdex(), escaner: escanerPropio }) {
  const bd = abrirBaseDeDatos(datos);
  const catalogo = crearCatalogo({ bd, pedir, carpeta: datos });
  const precios = crearPrecios({ bd, pedir });
  const coleccion = crearColeccion(bd, precios);
  const imagen = crearImagenes(datos);
  const escaner = escanerPropio || crearEscaner({ bd, catalogo, datos });
  const copias = crearCopias({ bd, coleccion, catalogo, precios, carpeta: datos, idiomas: IDIOMAS, estados: ESTADOS.map(([c]) => c) });
  const app = express();
  app.disable('x-powered-by');

  // La app no tiene contraseña porque solo vive en tu wifi. Estas dos comprobaciones evitan
  // que una web cualquiera que visites pueda leer o cambiar tu colección a través del navegador.
  app.use((req, res, next) => {
    const host = (req.headers.host || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
    const propio = host === 'localhost' || net.isIP(host) || host === os.hostname().toLowerCase() || host.endsWith('.local');
    if (!propio) return res.status(403).json({ error: 'Dirección no permitida.' });
    if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json')) {
      return res.status(415).json({ error: 'Petición no permitida.' });
    }
    next();
  });
  app.use('/api/escaner', express.json({ limit: '8mb' }));
  app.use('/api/importar', express.json({ limit: '60mb' }));
  app.use(express.json({ limit: '20kb' }));

  app.get('/api/opciones', (req, res) => res.json({ idiomas: IDIOMAS, estados: ESTADOS }));

  app.get('/api/colecciones', async (req, res) => {
    res.json(await catalogo.colecciones(idiomaValido(req.query.idioma)));
  });

  app.get('/api/japonesas', async (req, res) => {
    res.json(await catalogo.japonesas(texto(req.query.id, 60)));
  });

  app.get('/api/albumes/:id', async (req, res) => {
    const album = await catalogo.album(texto(req.params.id, 60));
    if (!album) return res.status(404).json({ error: 'No se pudo cargar esa colección.' });
    res.json(album);
  });

  app.get('/api/buscar', async (req, res) => {
    res.json(await catalogo.buscar({
      idioma: idiomaValido(req.query.idioma),
      texto: texto(req.query.texto),
      coleccion: texto(req.query.coleccion, 40),
      numero: texto(req.query.numero, 12),
      pagina: Math.min(Math.max(Number.parseInt(req.query.pagina, 10) || 1, 1), 500)
    }));
  });

  app.get('/api/cartas/:idioma/:id', async (req, res) => {
    const ficha = await catalogo.ficha(idiomaValido(req.params.idioma), texto(req.params.id, 60));
    if (!ficha) return res.status(404).json({ error: 'No se encontró esa carta en ese idioma.' });
    res.json(ficha);
  });

  const fotoValida = (valor) => {
    exigir(typeof valor === 'string' && valor.length > 100 && /^[A-Za-z0-9+/]+=*$/.test(valor), 'Falta la foto.');
    return Buffer.from(valor, 'base64');
  };
  const leerFoto = async (tarea) => {
    try { return await tarea(); } catch (error) {
      if (/unsupported image|corrupt|Input buffer|premature/i.test(error.message)) throw new ErrorDatos('No se pudo abrir la foto. Prueba con otra.');
      throw error;
    }
  };

  app.post('/api/escaner/esquinas', async (req, res) => {
    const foto = fotoValida(req.body?.foto);
    res.json(await leerFoto(() => escaner.esquinas(foto)));
  });

  app.post('/api/escaner/identificar', async (req, res) => {
    const { esquinas, idioma } = req.body || {};
    const foto = fotoValida(req.body?.foto);
    idiomaValido(idioma);
    exigir(idioma !== 'ja', 'El escáner no reconoce cartas japonesas: búscalas por colección y número.');
    exigir(Array.isArray(esquinas) && esquinas.length === 4 && esquinas.every((p) => Array.isArray(p) && p.length === 2
      && p.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)), 'Esquinas no válidas.');
    res.json(await leerFoto(() => escaner.identificar(foto, esquinas, idioma)));
  });

  app.get('/api/escaner/aciertos', (req, res) => res.json(escaner.aciertos()));

  app.get('/api/coleccion', (req, res) => res.json(coleccion.listar()));

  const descargar = (res, nombre, tipo, contenido) => {
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
    res.type(tipo).send(contenido);
  };
  app.get('/api/exportar/csv', (req, res) => descargar(res, `mi-coleccion-${hoy()}.csv`, 'text/csv; charset=utf-8', copias.csv()));
  app.get('/api/exportar/copia', (req, res) => descargar(res, `copia-coleccion-${hoy()}.json`, 'application/json', JSON.stringify(copias.completa())));

  app.post('/api/importar/csv', async (req, res) => {
    exigir(typeof req.body?.csv === 'string', 'Falta el archivo.');
    res.json(await copias.importarCsv(req.body.csv));
  });

  app.post('/api/importar/copia', (req, res) => res.json(copias.restaurar(req.body?.copia)));

  app.get('/api/precios', (req, res) => res.json(precios.resumen()));

  app.post('/api/precios/actualizar', (req, res) => {
    precios.actualizar({ todas: true });
    res.status(202).json(precios.resumen());
  });

  app.put('/api/precios/ajustes', (req, res) => {
    const { dias } = req.body || {};
    exigir(Number.isInteger(dias) && dias >= 1 && dias <= 90, 'Los días deben estar entre 1 y 90.');
    precios.cambiarDias(dias);
    precios.actualizar();
    res.json(precios.resumen());
  });

  app.get('/api/coleccion/:id/precios', (req, res) => res.json(precios.historialDe(idValido(req.params.id))));

  app.get('/api/coleccion/:id', (req, res) => {
    const carta = coleccion.ver(idValido(req.params.id));
    if (!carta) return res.status(404).json({ error: 'Esa carta ya no está en tu colección.' });
    res.json(carta);
  });

  app.post('/api/coleccion', async (req, res) => {
    const { idioma, cartaId, version, estado, cantidad, escaneo } = req.body || {};
    idiomaValido(idioma); estadoValido(estado); cantidadValida(cantidad);
    exigir(typeof cartaId === 'string' && cartaId.length <= 60, 'Falta la carta.');
    const ficha = await catalogo.ficha(idioma, cartaId);
    exigir(ficha, 'No se encontró esa carta en ese idioma.');
    const elegida = [...ficha.versiones.conocidas, ...ficha.versiones.otras].find((v) => v.clave === version);
    exigir(elegida, 'Versión no válida para esta carta.');
    const guardada = coleccion.anadir(ficha, elegida, estado, cantidad);
    if (Number.isInteger(escaneo)) escaner.confirmar(escaneo, ficha.id);
    res.status(201).json(guardada);
  });

  app.put('/api/coleccion/:id', (req, res) => {
    const { estado, cantidad } = req.body || {};
    const carta = coleccion.cambiar(idValido(req.params.id), estadoValido(estado), cantidadValida(cantidad));
    if (!carta) return res.status(404).json({ error: 'Esa carta ya no está en tu colección.' });
    res.json(carta);
  });

  app.delete('/api/coleccion/:id', (req, res) => {
    if (!coleccion.borrar(idValido(req.params.id))) {
      return res.status(404).json({ error: 'Esa carta ya no está en tu colección.' });
    }
    res.json({ borrada: true });
  });

  app.get('/imagenes/:idioma/:id/:calidad', async (req, res) => {
    const { id, calidad } = req.params;
    const idioma = idiomaValido(req.params.idioma);
    exigir(calidad === 'low' || calidad === 'high', 'Calidad no válida.');
    const url = coleccion.imagenDe(idioma, id);
    const archivo = url && await imagen(idioma, id, calidad, url).catch(() => null);
    if (!archivo) return res.status(404).end();
    res.sendFile(archivo, { maxAge: '30d', dotfiles: 'allow' });
  });

  app.use(express.static(WEB));
  app.use('/api', (req, res) => res.status(404).json({ error: 'No existe.' }));

  app.use((error, req, res, _next) => {
    if (error instanceof ErrorDatos || error instanceof ErrorCopia) return res.status(400).json({ error: error.message });
    if (error instanceof ErrorTcgdex) return res.status(502).json({ error: error.message });
    if (error.status >= 400 && error.status < 500) return res.status(error.status).json({ error: 'Petición no válida.' });
    console.error(error);
    res.status(500).json({ error: 'Algo ha fallado. Mira la ventana negra de la app para ver el detalle.' });
  });

  app.locals.bd = bd;
  app.locals.precios = precios;
  app.locals.copias = copias;
  app.locals.escaner = escaner;
  return app;
}
