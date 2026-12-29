// Cuentas de las listas: qué sobra para vender o cambiar, y qué ha subido o bajado.
const ESTADOS = ['M', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO'];
const puesto = (estado) => (ESTADOS.includes(estado) ? ESTADOS.indexOf(estado) : ESTADOS.length);
const version = (c) => [c.idioma, c.cartaId, c.tipo, c.primeraEdicion ? 1 : 0, c.extra].join('|');

// De cada versión se queda una copia (la gradeada o, si no, la de mejor estado); el resto sobra.
export function sobrantes(cartas) {
  const filas = [];
  for (const grupo of Map.groupBy(cartas, version).values()) {
    grupo.sort((a, b) => Boolean(b.gradeo) - Boolean(a.gradeo) || puesto(a.estado) - puesto(b.estado));
    grupo.forEach((c, i) => {
      const sobran = c.cantidad - (i === 0 ? 1 : 0);
      if (sobran > 0) filas.push({ ...c, sobran });
    });
  }
  return filas.sort((a, b) => (b.precio ?? -1) - (a.precio ?? -1));
}

// Los dos últimos precios distintos en el tiempo de un registro { dias: { 'AAAA-MM-DD': { trend } } }.
export function cambio(registro) {
  const dias = Object.keys(registro?.dias || {}).sort().filter((d) => registro.dias[d].trend != null);
  if (dias.length < 2) return null;
  const [desde, hasta] = dias.slice(-2);
  const antes = registro.dias[desde].trend;
  const ahora = registro.dias[hasta].trend;
  return antes === ahora ? null : { desde, antes, ahora, diferencia: Math.round((ahora - antes) * 100) / 100 };
}

export const alPrecio = (b) => b.precio != null && b.maximo != null && b.precio <= b.maximo;
