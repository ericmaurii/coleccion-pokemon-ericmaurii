// Las imágenes de tus cartas se descargan una vez y quedan en tu PC.
import fs from 'node:fs';
import path from 'node:path';

const nombreSeguro = (texto) => texto.replace(/[^A-Za-z0-9.-]/g, (c) => `_${c.charCodeAt(0).toString(16)}`);

export function crearImagenes(carpeta) {
  return async function archivoDe(idioma, cartaId, calidad, url) {
    const archivo = path.resolve(carpeta, 'imagenes', idioma, `${nombreSeguro(cartaId)}-${calidad}.webp`);
    if (fs.existsSync(archivo)) return archivo;
    const respuesta = await fetch(`${url}/${calidad}.webp`, { signal: AbortSignal.timeout(20_000) });
    if (!respuesta.ok) return null;
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    fs.writeFileSync(`${archivo}.tmp`, Buffer.from(await respuesta.arrayBuffer()));
    fs.renameSync(`${archivo}.tmp`, archivo);
    return archivo;
  };
}
