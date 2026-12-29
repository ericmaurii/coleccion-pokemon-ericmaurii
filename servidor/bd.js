import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Cada cambio de la base de datos se añade al final: nunca se edita uno ya publicado.
const MIGRACIONES = [`
  CREATE TABLE colecciones (
    id TEXT NOT NULL, idioma TEXT NOT NULL, nombre TEXT NOT NULL, siglas TEXT,
    serie TEXT, fecha TEXT, total_oficial INTEGER,
    PRIMARY KEY (id, idioma)
  );
  CREATE TABLE sincronizaciones (clave TEXT PRIMARY KEY, fecha TEXT NOT NULL);
  CREATE TABLE cartas (
    id TEXT NOT NULL, idioma TEXT NOT NULL, coleccion_id TEXT NOT NULL,
    coleccion TEXT NOT NULL, coleccion_fecha TEXT, numero TEXT NOT NULL,
    nombre TEXT NOT NULL, rareza TEXT, categoria TEXT, tipos TEXT NOT NULL,
    imagen TEXT, imagen_idioma TEXT, actualizada TEXT NOT NULL,
    PRIMARY KEY (id, idioma)
  );
  CREATE TABLE versiones (
    id INTEGER PRIMARY KEY, carta_id TEXT NOT NULL, idioma TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('normal','holo','reverse')),
    primera_edicion INTEGER NOT NULL, extra TEXT NOT NULL, cardmarket_id INTEGER,
    UNIQUE (carta_id, idioma, tipo, primera_edicion, extra),
    FOREIGN KEY (carta_id, idioma) REFERENCES cartas (id, idioma)
  );
  CREATE TABLE mi_coleccion (
    id INTEGER PRIMARY KEY, version_id INTEGER NOT NULL REFERENCES versiones (id),
    estado TEXT NOT NULL, cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    fecha_alta TEXT NOT NULL,
    UNIQUE (version_id, estado)
  );
`, `
  ALTER TABLE versiones ADD COLUMN precio_consultado TEXT;
  -- Un registro por versión y día de consulta; trend vacío significa "sin precio".
  -- fecha_precio es la fecha que da Cardmarket.
  CREATE TABLE precios (
    version_id INTEGER NOT NULL REFERENCES versiones (id), dia TEXT NOT NULL, fecha_precio TEXT,
    trend REAL, low REAL, avg30 REAL, compartido INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (version_id, dia)
  );
  CREATE TABLE valor_total (dia TEXT PRIMARY KEY, total REAL NOT NULL, con_precio INTEGER NOT NULL, sin_precio INTEGER NOT NULL);
  CREATE TABLE ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
`, `
  -- En qué puesto quedó la carta que confirmaste con cada método (vacío: no apareció).
  CREATE TABLE escaneos (
    id INTEGER PRIMARY KEY, fecha TEXT NOT NULL, carta_id TEXT NOT NULL,
    texto INTEGER, imagen INTEGER, combinado INTEGER
  );
`];

export function abrirBaseDeDatos(carpeta) {
  fs.mkdirSync(carpeta, { recursive: true });
  const bd = new DatabaseSync(path.join(carpeta, 'coleccion.db'));
  bd.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const { user_version: version } = bd.prepare('PRAGMA user_version').get();
  for (let i = version; i < MIGRACIONES.length; i++) {
    transaccion(bd, () => bd.exec(`${MIGRACIONES[i]}; PRAGMA user_version = ${i + 1};`));
  }
  return bd;
}

export function transaccion(bd, funcion) {
  bd.exec('BEGIN');
  try {
    const resultado = funcion();
    bd.exec('COMMIT');
    return resultado;
  } catch (error) {
    bd.exec('ROLLBACK');
    throw error;
  }
}
