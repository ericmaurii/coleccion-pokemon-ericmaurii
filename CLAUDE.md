# Colección Pokémon: normas para Claude

App personal de colección de cartas. La versión principal funciona **sola en el móvil** (la pidió para usarla sin PC): web en GitHub Pages con los datos en IndexedDB. Se conserva la versión de PC (Node 24 + Express + `node:sqlite`) hasta que confirme que la del móvil le funciona.

- `web/` pantallas compartidas; `web/api.js` (PC) y `movil/api.js` (móvil) son lo único que cambia.
- `comun/` lógica compartida; `movil/` datos y escáner en el navegador; `servidor/` el PC.
- `npm run sitio` genera `sitio/`; `.github/workflows/web.yml` la publica. Las librerías se sirven desde la propia web, sin llamar a terceros (solo a TCGdex).

## Cómo trabajar
- Escribe en **español** y en **lenguaje llano**: el usuario no es programador y está empezando con las cartas; explica los términos.
- Por **fases**: al final de cada una, di cómo probarla y espera su visto bueno. Se sube directo a `main`, sin PR.
- Sin servicios de pago (si propones uno, pregunta antes). Sin scraping. Datos, imágenes y precios solo de TCGdex.
- El repositorio es **público**: nada personal en Git (base de datos, fotos, exportaciones, direcciones).

## Estado
La fase 1 está aprobada. Pidió hacer las fases 2, 3 y 4 seguidas y valorarlas juntas al final. Queda pendiente medir el escáner con fotos reales suyas (`npm run probar-fotos`; la app también cuenta los aciertos al confirmar) y ajustar los pesos de `servidor/escaner/identificar.js`. Siempre confirma él antes de guardar una carta.

## Escáner
- `recorte.js` (OpenCV: esquinas y enderezado), `texto.js` (Tesseract), `huellas.js` (DINOv2), `identificar.js` (combinación).
- Simulación (100 imágenes del catálogo deformadas, optimista): texto 34 a la primera / 49 entre tres; imagen 95/99; combinado 96/98.
- `indice/` son las huellas del catálogo; se regenera o amplía con `npm run indice`. Las cartas nuevas se calculan en el PC, en `datos/indice`.

## Lo aprendido de TCGdex
- Precio: usar `trend`; `null` o `0` es «sin precio», nunca 0 €. Mostrar la fecha (`updated`) y que es orientativo: no distingue idioma ni estado, ni siempre primera edición.
- Precios por versión en `variants_detailed[].pricing.cardmarket`; reglas de los campos `-holo` en `precioDe` (`servidor/versiones.js`). Falta que él compare un par de reverse con la web de Cardmarket.
- Versiones: se leen de la respuesta en inglés (códigos fijos; en español vienen traducidos).
- La búsqueda de la API distingue tildes: se busca sobre la lista descargada.
- Muchas colecciones antiguas no tienen imagen en español: se usa la inglesa y se avisa.
- La serie `tcgp` es del juego de móvil: se excluye.

## Antes de subir
`npm test`, y probar en el navegador a 390 px y en ordenador lo que se vea.
