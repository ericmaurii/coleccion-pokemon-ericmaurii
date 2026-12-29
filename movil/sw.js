// Guarda en el móvil la app, el escáner y las imágenes vistas, para que abra rápido y sin conexión.
const VERSION = '__VERSION__';
const APP = `app-${VERSION}`;
const PESADO = 'escaner-__PESADO__';
const INDICE = 'indice-__INDICE__';
const IMAGENES = 'imagenes';

self.addEventListener('install', (ev) => {
  // «reload» salta la caché del navegador: si no, la versión nueva podría quedarse con archivos viejos.
  ev.waitUntil(caches.open(APP).then((c) => c.addAll(__ARCHIVOS__.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    for (const nombre of await caches.keys()) if (![APP, PESADO, INDICE, IMAGENES, 'mercado'].includes(nombre)) await caches.delete(nombre);
    await self.clients.claim();
  })());
});

async function primeroGuardado(peticion, cajon) {
  const caja = await caches.open(cajon);
  const guardada = await caja.match(peticion);
  if (guardada) return guardada;
  const respuesta = await fetch(peticion);
  if (respuesta.ok) caja.put(peticion, respuesta.clone());
  return respuesta;
}

self.addEventListener('fetch', (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== 'GET') return;
  if (url.hostname === 'assets.tcgdex.net') {
    // Se piden con permiso CORS para que ocupen lo que pesan y no se llene el almacenamiento.
    ev.respondWith(primeroGuardado(new Request(url, { mode: 'cors' }), IMAGENES));
  } else if (url.origin === self.location.origin && url.pathname.includes('/mercado/') && url.pathname.endsWith('.json')) {
    // Los precios de cajas: los de hoy si hay conexión; si no, los últimos guardados.
    ev.respondWith(caches.open('mercado').then(async (caja) => {
      try {
        const respuesta = await fetch(ev.request, { cache: 'no-cache' });
        if (respuesta.ok) caja.put(ev.request, respuesta.clone());
        return respuesta;
      } catch {
        return (await caja.match(ev.request)) || Response.error();
      }
    }));
  } else if (url.origin === self.location.origin) {
    const cajon = /\/indice\//.test(url.pathname) ? INDICE : /\/(vendor|modelo)\//.test(url.pathname) ? PESADO : APP;
    ev.respondWith(primeroGuardado(ev.request, cajon));
  }
});
