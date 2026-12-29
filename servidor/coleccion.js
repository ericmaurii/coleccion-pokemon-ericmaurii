// Tus cartas.
import { transaccion } from './bd.js';
import { etiquetaVersion } from './versiones.js';

export const ESTADOS = [
  ['MT', 'Mint', 'perfecta, como recién salida del sobre'],
  ['NM', 'Near Mint', 'casi perfecta, marcas mínimas'],
  ['EX', 'Excellent', 'desgaste leve en bordes o esquinas'],
  ['GD', 'Good', 'desgaste visible'],
  ['LP', 'Light Played', 'bastante usada'],
  ['PL', 'Played', 'muy usada'],
  ['PO', 'Poor', 'dañada: dobleces, roturas o manchas']
];

const CONSULTA = `
  SELECT m.id, m.estado, m.cantidad, m.fecha_alta AS fechaAlta,
    v.tipo, v.primera_edicion AS primeraEdicion, v.extra,
    c.id AS cartaId, c.idioma, c.nombre, c.numero, c.coleccion_id AS coleccionId, c.coleccion,
    c.coleccion_fecha AS coleccionFecha, c.rareza, c.categoria, c.tipos,
    c.imagen IS NOT NULL AS tieneImagen, c.imagen_idioma AS imagenIdioma,
    p.trend AS precio, p.fecha_precio AS precioFecha, p.dia AS precioConsultado, p.low AS precioDesde, p.avg30 AS precioMedia30,
    p.compartido AS precioCompartido
  FROM mi_coleccion m
  JOIN versiones v ON v.id = m.version_id
  JOIN cartas c ON c.id = v.carta_id AND c.idioma = v.idioma
  LEFT JOIN precios p ON p.version_id = v.id
    AND p.dia = (SELECT max(dia) FROM precios WHERE version_id = v.id)`;

function entrada(fila) {
  const primeraEdicion = Boolean(fila.primeraEdicion);
  return {
    ...fila, primeraEdicion, precioCompartido: Boolean(fila.precioCompartido), tipos: JSON.parse(fila.tipos), tieneImagen: Boolean(fila.tieneImagen),
    version: etiquetaVersion({ ...fila, primeraEdicion })
  };
}

export function crearColeccion(bd, precios) {
  const listar = () => bd.prepare(`${CONSULTA} ORDER BY m.fecha_alta DESC, m.id DESC`).all().map(entrada);
  const ver = (id) => {
    const fila = bd.prepare(`${CONSULTA} WHERE m.id = ?`).get(id);
    return fila ? entrada(fila) : null;
  };

  function sumar(versionId, estado, cantidad, fecha) {
    const { id } = bd.prepare(`INSERT INTO mi_coleccion (version_id, estado, cantidad, fecha_alta)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (version_id, estado) DO UPDATE SET cantidad = min(cantidad + excluded.cantidad, 9999)
      RETURNING id`).get(versionId, estado, cantidad, fecha);
    return id;
  }

  const anadir = (ficha, version, estado, cantidad) => transaccion(bd, () => {
    bd.prepare(`INSERT INTO cartas (id, idioma, coleccion_id, coleccion, coleccion_fecha, numero, nombre,
        rareza, categoria, tipos, imagen, imagen_idioma, actualizada)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id, idioma) DO UPDATE SET
        coleccion = excluded.coleccion, coleccion_fecha = excluded.coleccion_fecha, nombre = excluded.nombre,
        rareza = excluded.rareza, categoria = excluded.categoria, tipos = excluded.tipos,
        imagen = excluded.imagen, imagen_idioma = excluded.imagen_idioma, actualizada = excluded.actualizada`)
      .run(ficha.id, ficha.idioma, ficha.coleccionId, ficha.coleccion, ficha.coleccionFecha, String(ficha.numero),
        ficha.nombre, ficha.rareza, ficha.categoria, JSON.stringify(ficha.tipos), ficha.imagen,
        ficha.imagenIdioma, new Date().toISOString());
    const { id: versionId } = bd.prepare(`INSERT INTO versiones
        (carta_id, idioma, tipo, primera_edicion, extra, cardmarket_id) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (carta_id, idioma, tipo, primera_edicion, extra)
        DO UPDATE SET cardmarket_id = coalesce(excluded.cardmarket_id, cardmarket_id)
      RETURNING id`)
      .get(ficha.id, ficha.idioma, version.tipo, version.primeraEdicion ? 1 : 0, version.extra, version.cardmarketId);
    const id = sumar(versionId, estado, cantidad, new Date().toISOString());
    precios.guardar(versionId, version.precio);
    precios.anotarValor();
    return ver(id);
  });

  // Cambiar el estado puede juntar dos filas de la misma carta: se suman.
  const cambiar = (id, estado, cantidad) => transaccion(bd, () => {
    const actual = bd.prepare('SELECT * FROM mi_coleccion WHERE id = ?').get(id);
    if (!actual) return null;
    const gemela = bd.prepare('SELECT id FROM mi_coleccion WHERE version_id = ? AND estado = ? AND id <> ?')
      .get(actual.version_id, estado, id);
    if (gemela) {
      bd.prepare('DELETE FROM mi_coleccion WHERE id = ?').run(id);
      const destino = sumar(actual.version_id, estado, cantidad, actual.fecha_alta);
      precios.anotarValor();
      return ver(destino);
    }
    bd.prepare('UPDATE mi_coleccion SET estado = ?, cantidad = ? WHERE id = ?').run(estado, cantidad, id);
    precios.anotarValor();
    return ver(id);
  });

  const borrar = (id) => transaccion(bd, () => {
    const borrada = bd.prepare('DELETE FROM mi_coleccion WHERE id = ?').run(id).changes > 0;
    if (borrada) precios.anotarValor();
    return borrada;
  });
  const imagenDe = (idioma, cartaId) =>
    bd.prepare('SELECT imagen FROM cartas WHERE id = ? AND idioma = ?').get(cartaId, idioma)?.imagen;

  return { listar, ver, anadir, cambiar, borrar, imagenDe };
}
