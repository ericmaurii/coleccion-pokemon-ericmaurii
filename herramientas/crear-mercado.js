// Prepara sitio/mercado/cajas.json con los ficheros de precios que Cardmarket publica para descargar
// (no es su API ni se lee su web). Se ejecuta en cada publicación; si falla, la app sale sin cajas.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://downloads.s3.cardmarket.com/productCatalog';
const destino = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'sitio', 'mercado');
export const TIPOS = {
  'Pokémon Display': 'Caja de sobres', 'Pokémon Elite Trainer Boxes': 'Caja de entrenador élite',
  'Pokémon Box Set': 'Colección especial', 'Pokémon Tins': 'Lata', 'Pokémon Booster': 'Sobre',
  'Pokémon Blisters': 'Blíster', 'Pokémon Theme Decks': 'Mazo', 'Pokémon Trainer Kits': 'Kit de entrenador'
};

export function juntar(productos, precios) {
  const porId = new Map(precios.map((p) => [p.idProduct, p]));
  const numero = (n) => (typeof n === 'number' && n > 0 ? n : null);
  return productos.filter((p) => TIPOS[p.categoryName]).map((p) => {
    const q = porId.get(p.idProduct);
    return [p.idProduct, p.name, TIPOS[p.categoryName], numero(q?.trend), numero(q?.low), String(p.dateAdded).slice(0, 10)];
  });
}

async function bajar(ruta) {
  const respuesta = await fetch(`${BASE}/${ruta}`, { signal: AbortSignal.timeout(120_000) });
  if (!respuesta.ok) throw new Error(`${ruta}: ${respuesta.status}`);
  return respuesta.json();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const [catalogo, guia] = await Promise.all([bajar('productList/products_nonsingles_6.json'), bajar('priceGuide/price_guide_6.json')]);
    const productos = juntar(catalogo.products, guia.priceGuides);
    fs.mkdirSync(destino, { recursive: true });
    fs.writeFileSync(path.join(destino, 'cajas.json'), JSON.stringify({ fecha: guia.createdAt, productos }));
    console.log(`Mercado: ${productos.length} productos cerrados.`);
  } catch (error) {
    console.warn(`Mercado sin actualizar: ${error.message}`);
  }
}
