// Copia automática de la colección a un repositorio PRIVADO de GitHub del propio usuario. La clave
// se guarda solo en este móvil. Git conserva todas las versiones anteriores del archivo.
const ARCHIVO = 'copia-coleccion.json';
const leer = (c) => localStorage.getItem(c) || '';

export const ajustes = () => ({
  repo: leer('nubeRepo'), token: leer('nubeToken'), ultima: leer('nubeFecha'), error: leer('nubeError')
});
export const configurada = () => Boolean(leer('nubeRepo') && leer('nubeToken'));
// Motivo para avisar en la pantalla principal. Estar sin cobertura un rato no es motivo.
export function problema() {
  const { error, ultima } = ajustes();
  if (!configurada() || !error) return '';
  const reciente = ultima && Date.now() - Date.parse(ultima) < 2 * 86_400_000;
  return error.startsWith('No hay conexión') && reciente ? '' : error;
}
export function olvidar() {
  for (const c of ['nubeRepo', 'nubeToken', 'nubeFecha', 'nubeError', 'nubeSha', 'nubeHuella']) localStorage.removeItem(c);
}

async function github(ruta, { repo, token }, opciones = {}, formato = 'application/vnd.github.object+json') {
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${repo}${ruta}`, {
      ...opciones, cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, Accept: formato }
    });
  } catch { throw new Error('No hay conexión con GitHub.'); }
  if (r.status === 401) throw new Error('GitHub no acepta la clave: puede que haya caducado.');
  if (r.status === 403) throw new Error('La clave no tiene permiso para guardar: necesita «Contents: Read and write».');
  return r;
}

export async function conectar(repo, token) {
  const datos = { repo: repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/$/g, ''), token: token.trim() };
  if (!/^[\w.-]+\/[\w.-]+$/.test(datos.repo)) throw new Error('Escribe el repositorio así: usuario/nombre.');
  if (!datos.token) throw new Error('Pega la clave de GitHub.');
  const r = await github('', datos);
  if (r.status === 404) throw new Error('No encuentro ese repositorio, o la clave no tiene acceso a él.');
  if (!r.ok) throw new Error(`GitHub respondió con un error (${r.status}).`);
  // La copia lleva tu colección y lo que pagaste: en un repositorio público lo vería cualquiera.
  if ((await r.json()).private !== true) throw new Error('Ese repositorio es público. Usa uno privado.');
  olvidar();
  localStorage.setItem('nubeRepo', datos.repo);
  localStorage.setItem('nubeToken', datos.token);
}

async function shaRemoto() {
  const r = await github(`/contents/${ARCHIVO}`, ajustes());
  if (r.status === 404) return '';
  if (!r.ok) throw new Error(`GitHub respondió con un error (${r.status}).`);
  return (await r.json()).sha;
}

const aBase64 = (texto) => new Promise((listo) => {
  const lector = new FileReader();
  lector.onload = () => listo(lector.result.slice(lector.result.indexOf(',') + 1));
  lector.readAsDataURL(new Blob([texto]));
});
async function huella(copia) {
  const bytes = new TextEncoder().encode(JSON.stringify({ ...copia, fecha: '' }));
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const vacia = (c) => !c.entradas.length && !c.meta.gradeadas?.length && !c.meta.busco?.length && !c.meta.ventas?.length && !c.meta.sellado?.length && !c.meta.buscoCerrado?.length;

let enCurso;
// Sube la copia si ha cambiado. Nunca pisa sola una copia que no haya salido de este móvil: así un
// móvil recién estrenado (o borrado) no sustituye tu colección. «reemplazar» es pulsar el botón.
export function subir(crearCopia, { reemplazar = false } = {}) {
  return (enCurso ??= (async () => {
    const copia = await crearCopia();
    if (vacia(copia)) return 'vacia';
    const marca = await huella(copia);
    if (!reemplazar && marca === leer('nubeHuella')) return 'igual';
    const sha = await shaRemoto();
    if (!reemplazar && sha && sha !== leer('nubeSha')) {
      throw new Error('En GitHub hay una copia que no salió de este móvil. Recupérala, o toca «Guardar ahora» para sustituirla.');
    }
    const r = await github(`/contents/${ARCHIVO}`, ajustes(), {
      method: 'PUT',
      body: JSON.stringify({ message: `Copia de la colección (${copia.entradas.length} cartas)`, content: await aBase64(JSON.stringify(copia)), ...(sha && { sha }) })
    });
    if (!r.ok) throw new Error(`No se pudo guardar en GitHub (${r.status}).`);
    localStorage.setItem('nubeSha', (await r.json()).content.sha);
    localStorage.setItem('nubeHuella', marca);
    localStorage.setItem('nubeFecha', new Date().toISOString());
    return 'subida';
  })().then((resultado) => { localStorage.removeItem('nubeError'); return resultado; },
    (error) => { localStorage.setItem('nubeError', error.message); throw error; })
    .finally(() => { enCurso = undefined; }));
}

export async function bajar() {
  const sha = await shaRemoto();
  if (!sha) throw new Error('Todavía no hay ninguna copia en GitHub.');
  const r = await github(`/contents/${ARCHIVO}`, ajustes(), {}, 'application/vnd.github.raw+json');
  if (!r.ok) throw new Error(`No se pudo descargar la copia (${r.status}).`);
  return { copia: await r.json(), apuntar: () => {
    localStorage.setItem('nubeSha', sha);
    localStorage.removeItem('nubeHuella');
    localStorage.removeItem('nubeError');
  } };
}
