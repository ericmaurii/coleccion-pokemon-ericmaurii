// Campos para apuntar que una carta está gradeada: empresa, nota, certificado y lo que vale.
import { EMPRESAS } from './mercado.js';
import { deDolares, hayDolar } from './moneda.js';
import { leerCodigo } from './codigo.js';

export function camposGradeo({ h, previo, traerPsa }) {
  const empresa = h('select', {}, h('option', { value: '' }, 'No, está sin gradear'),
    Object.entries(EMPRESAS).map(([v, e]) => h('option', { value: v }, e.nombre)));
  empresa.value = previo?.empresa || '';
  const nota = h('input', { type: 'number', min: 1, max: 10, step: 0.5, inputmode: 'decimal', value: previo?.nota ?? '' });
  const certificado = h('input', { type: 'text', maxlength: 30, value: previo?.certificado ?? '' });
  const valor = h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal', value: previo?.valor ?? '' });
  let origen = previo?.origen || 'tuyo';
  valor.addEventListener('input', () => { origen = 'tuyo'; });
  const info = h('p', { class: 'suave' });
  const boton = traerPsa && hayDolar() && h('button', { type: 'button', onclick: async () => {
    boton.disabled = true;
    try {
      const fila = (await traerPsa()).find((f) => f.empresa === empresa.value && f.nota === Number(nota.value));
      if (!fila) info.textContent = 'La fuente no tiene precio para esa nota: anótalo tú.';
      else {
        valor.value = deDolares(fila.precio);
        origen = 'psa';
        info.textContent = 'Precio de ventas PSA en eBay, convertido a euros. Guarda para conservarlo.';
      }
    } catch (error) { info.textContent = error.message; } finally { boton.disabled = false; }
  } }, 'Traer precio PSA');
  const leer = h('button', { type: 'button', onclick: async () => {
    const hallado = await leerCodigo({ h, donde: leer.closest('dialog') || document.body });
    if (!hallado) return;
    certificado.value = hallado.certificado;
    if (hallado.empresa) { empresa.value = hallado.empresa; pintar(); }
    info.textContent = `Certificado ${hallado.certificado} leído.${hallado.empresa ? '' : ' Elige la empresa.'} La nota escríbela como sale en la etiqueta.`;
  } }, '▥ Leer código de la funda');
  const caja = h('div', {},
    h('div', { class: 'campos' }, h('label', {}, 'Nota', nota), h('label', {}, 'N.º de certificado', certificado),
      h('label', { class: 'ancho' }, 'Valor gradeada (€)', valor)), boton, info);
  const pintar = () => {
    caja.hidden = !empresa.value;
    nota.required = Boolean(empresa.value);
    if (boton) boton.hidden = empresa.value !== 'PSA';
    const e = EMPRESAS[empresa.value];
    info.textContent = e ? `Nota ${e.escala}. ${e.nota}` : '';
  };
  empresa.addEventListener('change', pintar);
  pintar();
  return {
    nodo: h('div', {}, h('label', {}, '¿Está gradeada?', empresa), leer, caja),
    leer: () => (empresa.value ? {
      empresa: empresa.value, nota: Number(nota.value), certificado: certificado.value.trim(),
      valor: valor.value === '' ? null : Number(valor.value), origen
    } : null)
  };
}
export const etiquetaGradeo = (g) => `${g.empresa} ${g.nota}`;
