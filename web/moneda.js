// Los precios se guardan en euros; aquí solo se cambia cómo se enseñan, con el tipo de cambio
// oficial del Banco Central Europeo que se publica con la app.
export const MONEDAS = { EUR: '€', USD: 'US$', GBP: '£', CHF: 'CHF', JPY: '¥', MXN: 'MX$' };
let tasas = { EUR: 1 };
let fecha = '';

export async function cargarCambio() {
  const datos = await fetch('mercado/cambio.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (datos?.tasas) { tasas = { ...datos.tasas, EUR: 1 }; fecha = datos.fecha; }
}
export const disponibles = () => Object.keys(MONEDAS).filter((m) => tasas[m]);
export const moneda = () => { const m = localStorage.getItem('moneda'); return tasas[m] && MONEDAS[m] ? m : 'EUR'; };
export const ponerMoneda = (m) => localStorage.setItem('moneda', m);
export const simbolo = () => MONEDAS[moneda()];
export const dinero = (euros) => (euros == null ? 'sin precio'
  : (euros * tasas[moneda()]).toLocaleString('es-ES', { style: 'currency', currency: moneda() }));
export const aEuros = (cantidad) => cantidad / tasas[moneda()];
export const hayDolar = () => Boolean(tasas.USD);
export const deDolares = (dolares) => Math.round((dolares / tasas.USD) * 100) / 100;
export const avisoCambio = () => (moneda() === 'EUR' ? ''
  : `Convertido de euros al cambio del BCE del ${new Date(`${fecha}T12:00:00`).toLocaleDateString('es-ES')}.`);
