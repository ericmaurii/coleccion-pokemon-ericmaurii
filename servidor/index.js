import os from 'node:os';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error(`Tienes Node.js ${process.versions.node} y hace falta la versión 24 o posterior (https://nodejs.org).`);
  process.exit(1);
}

const { crearApp } = await import('./app.js');
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const puerto = Number(process.env.PUERTO) || 3210;
const app = crearApp({ datos: process.env.DATOS || path.join(raiz, 'datos') });

app.listen(puerto, '0.0.0.0', (error) => {
  if (error) {
    console.error(error.code === 'EADDRINUSE'
      ? `El puerto ${puerto} ya está en uso. ¿Tienes la app abierta en otra ventana?`
      : error.message);
    process.exit(1);
  }
  console.log('\nColección Pokémon en marcha. No cierres esta ventana mientras la uses.\n');
  console.log(`  En este PC:   http://localhost:${puerto}`);
  for (const red of Object.values(os.networkInterfaces()).flat()) {
    if (red.family !== 'IPv4' || red.internal) continue;
    // Tailscale usa direcciones de 100.64.x.x a 100.127.x.x.
    const [a, b] = red.address.split('.').map(Number);
    const donde = a === 100 && b >= 64 && b <= 127 ? 'Desde fuera (Tailscale):' : 'En el móvil:';
    console.log(`  ${donde}  http://${red.address}:${puerto}`);
  }
  console.log('');
  app.locals.precios.programar();
  app.locals.escaner.ponerAlDia();
  app.locals.copias.programar();
  if (process.env.ABRIR && process.platform === 'win32') exec(`start "" http://localhost:${puerto}`);
});
