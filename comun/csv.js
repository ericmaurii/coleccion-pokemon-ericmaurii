export class ErrorCopia extends Error {}
const CABECERA = ['id_carta', 'idioma', 'nombre', 'coleccion', 'numero', 'tipo', 'primera_edicion', 'detalle', 'estado', 'cantidad', 'fecha_alta', 'precio_eur', 'fecha_precio', 'empresa', 'nota', 'certificado', 'valor_gradeada_eur', 'pagado_eur', 'notas', 'lugar'];

// Excel en español separa con punto y coma. Se neutralizan las celdas que parezcan fórmulas.
const celda = (v) => {
  let t = v == null ? '' : String(v);
  if (/^[=+\-@\t]/.test(t)) t = `'${t}`;
  return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};

export function escribirCsv(cartas) {
  const filas = cartas.map((c) => [c.cartaId, c.idioma, c.nombre, c.coleccion, c.numero, c.tipo,
    c.primeraEdicion ? 'si' : 'no', c.extra, c.estado, c.cantidad, c.fechaAlta,
    c.precio == null ? 'sin precio' : String(c.precio).replace('.', ','), c.precioFecha,
    c.gradeo?.empresa, c.gradeo ? String(c.gradeo.nota).replace('.', ',') : '', c.gradeo?.certificado,
    c.gradeo?.valor == null ? '' : String(c.gradeo.valor).replace('.', ','), c.pagado == null ? '' : String(c.pagado).replace('.', ','), c.notas, c.lugar]);
  return `\ufeff${[CABECERA, ...filas].map((f) => f.map(celda).join(';')).join('\r\n')}\r\n`;
}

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
