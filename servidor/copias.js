// Exportar, importar y copia automática.
import fs from 'node:fs';
import path from 'node:path';
import { transaccion } from './bd.js';
import { hoy } from './precios.js';

// El orden importa: cada tabla va después de aquellas de las que depende.
const TABLAS = ['colecciones', 'sincronizaciones', 'cartas', 'versiones', 'mi_coleccion', 'precios', 'valor_total', 'ajustes', 'escaneos'];
const CABECERA = ['id_carta', 'idioma', 'nombre', 'coleccion', 'numero', 'tipo', 'primera_edicion', 'detalle', 'estado', 'cantidad', 'fecha_alta', 'precio_eur', 'fecha_precio'];
export class ErrorCopia extends Error {}

// Excel en español separa con punto y coma. Se neutralizan las celdas que parezcan fórmulas.
const celda = (v) => {
  let t = v == null ? '' : String(v);
  if (/^[=+\-@\t]/.test(t)) t = `'${t}`;
  return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};

export function leerCsv(texto) {
  const limpio = texto.replace(/^\ufeff/, '');
  const separador = limpio.split('\n', 1)[0].includes(';') ? ';' : ',';
  const filas = [[]];
  let valor = '';
  let comillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (comillas) {
      if (c === '"' && limpio[i + 1] === '"') { valor += '"'; i++; } else if (c === '"') comillas = false; else valor += c;
    } else if (c === '"') comillas = true;
    else if (c === separador) { filas.at(-1).push(valor); valor = ''; } else if (c === '\n') { filas.at(-1).push(valor); valor = ''; filas.push([]); } else if (c !== '\r') valor += c;
  }
  filas.at(-1).push(valor);
  const [cabecera, ...resto] = filas.filter((f) => f.some((v) => v !== ''));
  if (!cabecera) throw new ErrorCopia('El archivo está vacío.');
  return resto.map((f) => Object.fromEntries(cabecera.map((n, i) => [n.trim(), (f[i] ?? '').replace(/^'(?=[=+\-@\t])/, '')])));
}

export function crearCopias({ bd, coleccion, catalogo, precios, carpeta, idiomas, estados }) {
  function csv() {
    const filas = coleccion.listar().map((c) => [c.cartaId, c.idioma, c.nombre, c.coleccion, c.numero, c.tipo,
      c.primeraEdicion ? 'si' : 'no', c.extra, c.estado, c.cantidad, c.fechaAlta,
      c.precio == null ? 'sin precio' : String(c.precio).replace('.', ','), c.precioFecha]);
    return `\ufeff${[CABECERA, ...filas].map((f) => f.map(celda).join(';')).join('\r\n')}\r\n`;
  }

  // Cada fila fija la cantidad de esa carta: importar dos veces el mismo archivo no la duplica.
  async function importarCsv(texto) {
    const filas = leerCsv(texto);
    if (!filas.length || !('id_carta' in filas[0])) throw new ErrorCopia('No parece un CSV exportado por esta app (falta la columna id_carta).');
    if (filas.length > 5000) throw new ErrorCopia('Demasiadas filas (máximo 5000).');
    let importadas = 0;
    const errores = [];
    for (const [i, f] of filas.entries()) {
      const mal = (motivo) => errores.push(`Línea ${i + 2}: ${motivo}`);
      const cantidad = Number(f.cantidad);
      if (!Object.hasOwn(idiomas, f.idioma)) { mal('idioma desconocido'); continue; }
      if (!estados.includes(f.estado)) { mal('estado desconocido'); continue; }
      if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 9999) { mal('cantidad no válida'); continue; }
      if (!f.id_carta || f.id_carta.length > 60) { mal('falta la carta'); continue; }
      try {
        const ficha = await catalogo.ficha(f.idioma, f.id_carta);
        const version = ficha && [...ficha.versiones.conocidas, ...ficha.versiones.otras].find((v) =>
          v.tipo === f.tipo && v.primeraEdicion === (f.primera_edicion === 'si') && v.extra === (f.detalle || ''));
        if (!version) { mal('no encuentro esa carta o esa versión'); continue; }
        const guardada = coleccion.anadir(ficha, version, f.estado, cantidad);
        const fecha = Number.isNaN(Date.parse(f.fecha_alta)) ? guardada.fechaAlta : new Date(f.fecha_alta).toISOString();
        bd.prepare('UPDATE mi_coleccion SET cantidad = ?, fecha_alta = ? WHERE id = ?').run(cantidad, fecha, guardada.id);
        importadas++;
      } catch (error) {
        mal(error.message);
      }
    }
    precios.anotarValor();
    return { importadas, errores: errores.slice(0, 20), fallidas: errores.length };
  }

  const completa = () => ({
    app: 'coleccion-pokemon', formato: 1, fecha: new Date().toISOString(),
    tablas: Object.fromEntries(TABLAS.map((t) => [t, bd.prepare(`SELECT * FROM ${t}`).all()]))
  });

  function guardarEnDisco(nombre) {
    const dir = path.join(carpeta, 'copias');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, nombre), JSON.stringify(completa()));
  }

  // Sustituye todo por lo que diga la copia. Antes guarda lo que había.
  function restaurar(copia) {
    if (copia?.app !== 'coleccion-pokemon' || copia.formato !== 1 || TABLAS.some((t) => !Array.isArray(copia.tablas?.[t]))) {
      throw new ErrorCopia('Ese archivo no es una copia completa de esta app.');
    }
    if (copia.tablas.cartas.some((c) => c.imagen != null && !String(c.imagen).startsWith('https://assets.tcgdex.net/'))) {
      throw new ErrorCopia('La copia contiene direcciones de imagen que no son de TCGdex.');
    }
    guardarEnDisco(`antes-de-restaurar-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    try {
      transaccion(bd, () => {
        for (const t of [...TABLAS].reverse()) bd.exec(`DELETE FROM ${t}`);
        for (const t of TABLAS) {
          const columnas = bd.prepare(`SELECT name FROM pragma_table_info('${t}')`).all().map((c) => c.name);
          const insertar = bd.prepare(`INSERT INTO ${t} (${columnas.join(', ')}) VALUES (${columnas.map(() => '?').join(', ')})`);
          for (const fila of copia.tablas[t]) insertar.run(...columnas.map((c) => fila[c] ?? null));
        }
      });
    } catch {
      throw new ErrorCopia('La copia está dañada: no se ha cambiado nada.');
    }
    return { cartas: copia.tablas.mi_coleccion.length };
  }

  // Una copia al día, se guardan las 7 últimas.
  function automatica() {
    try {
      if (!coleccion.listar().length) return;
      guardarEnDisco(`auto-${hoy()}.json`);
      const dir = path.join(carpeta, 'copias');
      for (const viejo of fs.readdirSync(dir).filter((f) => f.startsWith('auto-')).sort().slice(0, -7)) fs.rmSync(path.join(dir, viejo));
    } catch (error) {
      console.error('No se pudo hacer la copia automática:', error.message);
    }
  }

  function programar() {
    automatica();
    setInterval(automatica, 6 * 60 * 60 * 1000).unref();
  }

  return { csv, importarCsv, completa, restaurar, programar };
}
