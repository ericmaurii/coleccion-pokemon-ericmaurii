// Única puerta de salida a TCGdex (https://tcgdex.dev).
export class ErrorTcgdex extends Error {}

export function crearTcgdex(base = process.env.TCGDEX_URL || 'https://api.tcgdex.net/v2') {
  return async function pedir(ruta) {
    let respuesta;
    try {
      respuesta = await fetch(base + ruta, { signal: AbortSignal.timeout(20_000) });
      if (respuesta.status === 404) return null;
      if (respuesta.ok) return await respuesta.json();
    } catch (causa) {
      throw new ErrorTcgdex('No se pudo conectar con TCGdex. Revisa la conexión a internet.', { cause: causa });
    }
    throw new ErrorTcgdex(`TCGdex respondió con un error (${respuesta.status}). Prueba dentro de un rato.`);
  };
}
