# Colección Pokémon: normas para Claude

App personal de colección de cartas. Node 24 + Express + `node:sqlite`; web sin compilación en `web/`, pensada primero para móvil. Se ejecuta en el Windows del usuario y se abre por la wifi de casa.

## Cómo trabajar
- Escribe en **español** y en **lenguaje llano**: el usuario no es programador y está empezando con las cartas; explica los términos.
- Por **fases**: al final de cada una, di cómo probarla y espera su visto bueno. Se sube directo a `main`, sin PR.
- Sin servicios de pago (si propones uno, pregunta antes). Sin scraping. Datos, imágenes y precios solo de TCGdex.
- El repositorio es **público**: nada personal en Git (base de datos, fotos, exportaciones, direcciones).

## Fases
1. Base de datos, alta manual, colección con buscador y filtros. **Hecha, pendiente de visto bueno.**
2. Precios (Cardmarket, EUR), historial, actualización cada X días (7) y botón; poner al día al arrancar; filtro y orden por precio; valor total.
3. Escaneo por foto. Antes de programarlo, comparar OCR (nombre y número), comparación de imágenes y su combinación con fotos reales suyas, y enseñar aciertos. Siempre confirma él antes de guardar.
4. Exportar e importar (CSV y copia completa), pulido visual.

## Lo aprendido de TCGdex
- Precio: usar `trend`; `null` o `0` es «sin precio», nunca 0 €. Mostrar la fecha (`updated`) y que es orientativo: no distingue idioma ni estado, ni siempre primera edición.
- Precios por versión en `variants_detailed[].pricing.cardmarket`; reglas de los campos `-holo` en `precioDe` (`servidor/versiones.js`). Falta que él compare un par de reverse con la web de Cardmarket.
- Versiones: se leen de la respuesta en inglés (códigos fijos; en español vienen traducidos).
- La búsqueda de la API distingue tildes: se busca sobre la lista descargada.
- Muchas colecciones antiguas no tienen imagen en español: se usa la inglesa y se avisa.
- La serie `tcgp` es del juego de móvil: se excluye.

## Antes de subir
`npm test`, y probar en el navegador a 390 px y en ordenador lo que se vea.
