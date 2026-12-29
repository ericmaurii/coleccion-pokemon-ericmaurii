// En el PC: compara la imagen y lee el texto; la puntuación es la común.
import sharp from 'sharp';
import { coleccionDe } from '../../comun/utiles.js';
import { puntuar } from '../../comun/puntuar.js';

export { cartasConImagen, parecidoNombres, numerosLeidos } from '../../comun/puntuar.js';

export function crearIdentificador({ huellas, lector, catalogo }) {
  return async function identificar(carta, idioma) {
    const [colecciones, lista] = await Promise.all([catalogo.colecciones(idioma), catalogo.lista(idioma)]);
    const sets = new Map(colecciones.map((c) => [c.id, c]));
    const setDe = (c) => sets.get(coleccionDe(c));
    const cartas = lista.filter(setDe);

    // Imagen: se prueba derecha y del revés.
    const indice = huellas.cargarIndice();
    const porImagen = new Map();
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

    let texto = null;
    try {
      texto = await lector.leer(carta);
    } catch (error) {
      console.error('No se pudo leer el texto:', error.message);
    }
    return { metodos: puntuar({ cartas, setDe, porImagen, texto }), avisoImagen };
  };
}
