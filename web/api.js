// Versión de PC: la pantalla habla con el servidor. (La versión de móvil usa movil/api.js.)
export const copiarAhora = null;
export async function api(ruta, { method = 'GET', body } = {}) {
  let respuesta;
  try {
    respuesta = await fetch(ruta, {
      method,
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {})
    });
  } catch {
    throw new Error('No hay conexión con la app. ¿Sigue encendido el PC?');
  }
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.error || 'Algo ha fallado.');
  return datos;
}

export const imagenPropia = (c, calidad) =>
  c.tieneImagen ? `/imagenes/${c.idioma}/${encodeURIComponent(c.cartaId)}/${calidad}` : null;
export const descarga = (que) => ({ href: `/api/exportar/${que}`, download: true });
export const textoCopias = () => 'La app guarda sola una copia diaria en la carpeta datos\\copias del PC (las 7 últimas). Descarga de vez en cuando una copia completa y guárdala fuera del PC.';
export const alArrancar = () => {};
