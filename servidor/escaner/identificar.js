// Junta las dos pistas (texto leído e imagen) y ordena las cartas más probables.
import sharp from 'sharp';
import { sinTildes, numeroLimpio } from '../catalogo.js';

const DIGITAL = '/tcgp/';

// Cartas físicas con imagen: la española y, si falta, la inglesa.
export function cartasConImagen(es, en) {
  const imagenes = new Map(en.filter((c) => c.image).map((c) => [c.id, c.image]));
  for (const c of es) if (c.image) imagenes.set(c.id, c.image);
  return [...imagenes].filter(([, imagen]) => !imagen.includes(DIGITAL)).map(([id, imagen]) => ({ id, imagen }));
}

function distancia(a, b) {
  const fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const arriba = fila[j];
      fila[j] = Math.min(arriba + 1, fila[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = arriba;
    }
  }
  return fila[b.length];
}

const soloLetras = (t) => sinTildes(t).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// Cuánto se parece cada nombre de carta a algún trozo de lo leído (0 a 1).
export function parecidoNombres(leido, nombres) {
  const palabras = soloLetras(leido).split(' ').filter(Boolean).slice(0, 25);
  const trozos = [];
  for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= palabras.length; i++) trozos.push(palabras.slice(i, i + n).join(' '));
  const resultado = new Map();
  for (const nombre of nombres) {
    const limpio = soloLetras(nombre);
    let mejor = 0;
    for (const t of trozos) {
      if (limpio.length < 3 || Math.abs(t.length - limpio.length) > limpio.length * 0.4) continue;
      const s = 1 - distancia(t, limpio) / Math.max(t.length, limpio.length);
      // Entre dos nombres igual de parecidos gana el más largo ("Charizard ex" antes que "Charizard").
      const ajustado = s >= 0.6 ? s * (0.9 + Math.min(limpio.length, 20) / 200) : 0;
      if (ajustado > mejor) mejor = ajustado;
    }
    resultado.set(nombre, mejor);
  }
  return resultado;
}

export function numerosLeidos(pie) {
  return [...pie.matchAll(/(?<![0-9])([A-Z]{0,3}\d{1,3})\s*[/|]\s*([A-Z]{0,3}\d{2,3})(?![0-9])/g)]
    .map(([, numero, total]) => ({ numero: numeroLimpio(numero), total: Number(total.replace(/\D/g, '')) }));
}

export function crearIdentificador({ huellas, lector, catalogo }) {
  return async function identificar(carta, idioma) {
    const [colecciones, lista] = await Promise.all([catalogo.colecciones(idioma), catalogo.lista(idioma)]);
    const sets = new Map(colecciones.map((c) => [c.id, c]));
    const setDe = (c) => sets.get(c.id.slice(0, -(String(c.localId).length + 1)));
    const cartas = lista.filter(setDe);

    // Imagen: se prueba derecha y del revés.
    const indice = huellas.cargarIndice();
    let porImagen = new Map();
    let avisoImagen = null;
    try {
      const vistas = [await huellas.calcular(carta), await huellas.calcular(await sharp(carta).rotate(180).png().toBuffer())];
      for (const c of cartas) {
        const huella = indice.get(c.id);
        if (huella) porImagen.set(c.id, Math.max(...vistas.map((v) => huellas.parecido(v, huella))));
      }
    } catch (error) {
      console.error('No se pudo comparar la imagen:', error.message);
      avisoImagen = 'No se pudo usar la comparación de imágenes (la primera vez necesita internet).';
    }

    // Texto.
    const porTexto = new Map();
    const numeroExacto = new Set();
    try {
      const { nombre, pie } = await lector.leer(carta);
      const nombres = parecidoNombres(nombre, new Set(cartas.map((c) => c.name)));
      const numeros = numerosLeidos(pie);
      for (const c of cartas) {
        let puntos = nombres.get(c.name) || 0;
        for (const n of numeros) {
          if (numeroLimpio(c.localId) !== n.numero) continue;
          const completo = setDe(c).total === n.total;
          if (completo) numeroExacto.add(c.id);
          puntos = Math.max(puntos, (nombres.get(c.name) || 0) + (completo ? 1.5 : 0.3));
        }
        if (puntos > 0) porTexto.set(c.id, puntos);
      }
    } catch (error) {
      console.error('No se pudo leer el texto:', error.message);
    }

    const ordenar = (mapa) => [...mapa].sort((a, b) => b[1] - a[1]).slice(0, 50).map(([id]) => id);
    const imagen = ordenar(porImagen);
    const texto = ordenar(porTexto);
    const juntas = new Map([...imagen, ...texto].map((id) => [id,
      (porImagen.get(id) || 0) + 0.2 * Math.min(porTexto.get(id) || 0, 2.5) + (numeroExacto.has(id) ? 0.1 : 0)]));
    return { metodos: { texto, imagen, combinado: ordenar(juntas) }, avisoImagen };
  };
}
