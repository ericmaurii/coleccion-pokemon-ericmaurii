// Precios: guardar el historial y mantenerlo al día.
import { transaccion } from './bd.js';
import { versionesDe } from './versiones.js';

const DIA = 24 * 60 * 60 * 1000;
export const hoy = (fecha = new Date()) => fecha.toLocaleDateString('sv-SE'); // AAAA-MM-DD, hora local
const redondear = (n) => Math.round(n * 100) / 100;

export function crearPrecios({ bd, pedir }) {
  const estado = { enCurso: false, hechas: 0, total: 0, fallos: 0 };
  let tarea = null;

  const ajuste = (clave) => bd.prepare('SELECT valor FROM ajustes WHERE clave = ?').get(clave)?.valor;
  const fijar = (clave, valor) => bd.prepare('INSERT OR REPLACE INTO ajustes VALUES (?, ?)').run(clave, String(valor));
  const dias = () => Number(ajuste('dias')) || 7;

  function guardar(versionId, precio, ahora = new Date()) {
    bd.prepare(`INSERT OR REPLACE INTO precios (version_id, dia, fecha_precio, trend, low, avg30, compartido)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(versionId, hoy(ahora), precio?.dia ?? null, precio?.trend ?? null, precio?.low ?? null, precio?.avg30 ?? null,
        precio?.compartido ? 1 : 0);
    bd.prepare('UPDATE versiones SET precio_consultado = ? WHERE id = ?').run(ahora.toISOString(), versionId);
  }

  // Foto del valor de la colección hoy. Las cartas sin precio se cuentan aparte, no valen 0.
  function anotarValor() {
    const r = bd.prepare(`
      SELECT coalesce(sum(m.cantidad * p.trend), 0) AS total,
        coalesce(sum(CASE WHEN p.trend IS NOT NULL THEN m.cantidad END), 0) AS con,
        coalesce(sum(CASE WHEN p.trend IS NULL THEN m.cantidad END), 0) AS sin
      FROM mi_coleccion m
      LEFT JOIN precios p ON p.version_id = m.version_id
        AND p.dia = (SELECT max(dia) FROM precios WHERE version_id = m.version_id)`).get();
    bd.prepare('INSERT OR REPLACE INTO valor_total VALUES (?, ?, ?, ?)').run(hoy(), redondear(r.total), r.con, r.sin);
  }

  async function preciosDeCarta(idioma, id) {
    const ruta = (i) => `/${i}/cards/${encodeURIComponent(id)}`;
    // Los códigos de versión salen de la respuesta en inglés; las japonesas solo están en japonés.
    const carta = (idioma !== 'ja' && await pedir(ruta('en'))) || await pedir(ruta(idioma));
    if (!carta) return new Map();
    const { conocidas, otras } = versionesDe(carta);
    return new Map([...conocidas, ...otras].map((v) => [v.clave, v]));
  }

  async function recorrer(todas) {
    const limite = new Date(Date.now() - dias() * DIA).toISOString();
    const pendientes = bd.prepare(`
      SELECT DISTINCT v.id, v.carta_id, v.idioma, v.tipo, v.primera_edicion, v.extra
      FROM versiones v JOIN mi_coleccion m ON m.version_id = v.id
      WHERE ? OR v.precio_consultado IS NULL OR v.precio_consultado < ?
      ORDER BY v.carta_id`).all(todas ? 1 : 0, limite);
    const porCarta = Map.groupBy(pendientes, (v) => `${v.idioma}/${v.carta_id}`);
    Object.assign(estado, { hechas: 0, total: porCarta.size, fallos: 0 });
    let seguidos = 0;
    for (const versiones of porCarta.values()) {
      try {
        const { idioma, carta_id: cartaId } = versiones[0];
        const nuevas = await preciosDeCarta(idioma, cartaId);
        transaccion(bd, () => {
          for (const v of versiones) {
            const nueva = nuevas.get([v.tipo, v.primera_edicion, v.extra].join('|'));
            if (nueva?.cardmarketId) {
              bd.prepare('UPDATE versiones SET cardmarket_id = ? WHERE id = ?').run(nueva.cardmarketId, v.id);
            }
            guardar(v.id, nueva?.precio);
          }
        });
        seguidos = 0;
      } catch (error) {
        estado.fallos++; // se reintentará: su fecha de consulta no cambia
        if (++seguidos >= 5) { console.error('Actualización de precios interrumpida:', error.message); break; }
      }
      estado.hechas++;
    }
    anotarValor();
    if (porCarta.size && estado.fallos < porCarta.size) fijar('ultima', new Date().toISOString());
  }

  // Solo una actualización a la vez.
  function actualizar({ todas = false } = {}) {
    if (!tarea) {
      estado.enCurso = true;
      tarea = recorrer(todas)
        .catch((error) => console.error('No se pudieron actualizar los precios:', error))
        .finally(() => { estado.enCurso = false; tarea = null; });
    }
    return tarea;
  }

  // Al arrancar pone al día lo atrasado (PC apagado) y vuelve a mirar cada hora.
  function programar() {
    actualizar();
    setInterval(() => actualizar(), 60 * 60 * 1000).unref();
  }

  const resumen = () => ({
    ...estado, dias: dias(), ultima: ajuste('ultima') ?? null,
    historial: bd.prepare('SELECT dia, total, con_precio AS conPrecio, sin_precio AS sinPrecio FROM valor_total ORDER BY dia').all()
  });

  const historialDe = (entradaId) => bd.prepare(`
    SELECT p.dia, p.trend FROM precios p JOIN mi_coleccion m ON m.version_id = p.version_id
    WHERE m.id = ? ORDER BY p.dia`).all(entradaId);

  return { actualizar, programar, resumen, guardar, anotarValor, historialDe, cambiarDias: (n) => fijar('dias', n) };
}
