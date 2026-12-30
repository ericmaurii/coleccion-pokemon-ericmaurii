import { icono } from './iconos.js';
// Campos para apuntar que una carta está gradeada: empresa, nota, certificado y lo que vale.
import { EMPRESAS } from './mercado.js';
import { clave } from './fuente.js';
import { leerCodigo } from './codigo.js';

export function camposGradeo({ h, previo }) {
  const empresa = h('select', {}, h('option', { value: '' }, 'No, está sin gradear'),
    Object.entries(EMPRESAS).map(([v, e]) => h('option', { value: v }, e.nombre)));
  empresa.value = previo?.empresa || '';
  const nota = h('input', { type: 'number', min: 1, max: 10, step: 0.5, inputmode: 'decimal', value: previo?.nota ?? '' });
  const certificado = h('input', { type: 'text', maxlength: 30, value: previo?.certificado ?? '' });
  // El valor lo busca la app sola; escribirlo es solo para lo que la fuente no tiene.
  const valor = h('input', { type: 'number', min: 0, step: 0.01, inputmode: 'decimal', value: previo?.origen === 'psa' ? '' : previo?.valor ?? '' });
  const info = h('p', { class: 'suave' });
  const comoSeValora = h('p', { class: 'suave' }, clave()
    ? 'El valor se busca solo al guardar (ventas en eBay de la carta en inglés).'
    : 'Para que el valor se busque solo, pon tu clave gratuita en Mercado → Gradeadas.');
  const leer = h('button', { type: 'button', onclick: async () => {
    const hallado = await leerCodigo({ h, donde: leer.closest('dialog') || document.body });
    if (!hallado) return;
    certificado.value = hallado.certificado;
    if (hallado.empresa) { empresa.value = hallado.empresa; pintar(); }
    info.textContent = `Certificado ${hallado.certificado} leído.${hallado.empresa ? '' : ' Elige la empresa.'} La nota escríbela como sale en la etiqueta.`;
  } }, icono('codigo'), 'Leer código de la funda');
  const caja = h('div', {},
    h('div', { class: 'campos' }, h('label', {}, 'Nota', nota), h('label', {}, 'N.º de certificado', certificado)), info, comoSeValora,
    h('details', {}, h('summary', {}, 'Poner el valor a mano (si no hay dato)'), h('label', {}, 'Valor gradeada (€)', valor)));
  const pintar = () => {
    caja.hidden = !empresa.value;
    nota.required = Boolean(empresa.value);
    const e = EMPRESAS[empresa.value];
    info.textContent = e ? `Nota ${e.escala}. ${e.nota}` : '';
  };
  empresa.addEventListener('change', pintar);
  pintar();
  return {
    nodo: h('div', {}, h('label', {}, '¿Está gradeada?', empresa), leer, caja),
    leer: () => {
      if (!empresa.value) return null;
      // Lo que vino de la fuente solo sirve si la empresa y la nota siguen siendo las mismas.
      const misma = previo?.empresa === empresa.value && previo?.nota === Number(nota.value);
      const aMano = valor.value !== '';
      const conservado = !aMano && previo?.origen === 'psa' && misma;
      return {
        empresa: empresa.value, nota: Number(nota.value), certificado: certificado.value.trim(),
        valor: aMano ? Number(valor.value) : conservado ? previo.valor : null, origen: conservado ? 'psa' : 'tuyo'
      };
    }
  };
}
export const etiquetaGradeo = (g) => `${g.empresa} ${g.nota}`;
