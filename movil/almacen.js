// Los datos viven en el propio móvil (IndexedDB). Cuatro cajones: entradas, precios, meta y catalogo.
export const CAJONES = ['entradas', 'precios', 'meta', 'catalogo'];

export function abrirAlmacen(nombre = 'coleccion-pokemon') {
  const bd = new Promise((listo, fallo) => {
    const peticion = indexedDB.open(nombre, 1);
    peticion.onupgradeneeded = () => CAJONES.forEach((c) => peticion.result.createObjectStore(c));
    peticion.onsuccess = () => listo(peticion.result);
    peticion.onerror = () => fallo(peticion.error);
  });
  // Cada operación es una transacción: o se guarda entera o no se guarda.
  async function tx(cajones, modo, funcion) {
    const t = (await bd).transaction(cajones, modo);
    const resultado = funcion((c) => t.objectStore(c));
    await new Promise((listo, fallo) => {
      t.oncomplete = listo;
      t.onerror = t.onabort = () => fallo(t.error);
    });
    return resultado?.result;
  }
  return {
    leer: (cajon, clave) => tx([cajon], 'readonly', (c) => c(cajon).get(clave)),
    todos: (cajon) => tx([cajon], 'readonly', (c) => c(cajon).getAll()),
    claves: (cajon) => tx([cajon], 'readonly', (c) => c(cajon).getAllKeys()),
    poner: (cajon, clave, valor) => tx([cajon], 'readwrite', (c) => { c(cajon).put(valor, clave); }),
    borrar: (cajon, clave) => tx([cajon], 'readwrite', (c) => { c(cajon).delete(clave); }),
    // Sustituye de golpe el contenido de varios cajones (restaurar una copia).
    sustituir: (contenido) => tx(Object.keys(contenido), 'readwrite', (c) => {
      for (const [cajon, pares] of Object.entries(contenido)) {
        c(cajon).clear();
        for (const [clave, valor] of pares) c(cajon).put(valor, clave);
      }
    })
  };
}
