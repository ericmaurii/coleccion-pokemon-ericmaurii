# Mi colección Pokémon

App personal para guardar tu colección de cartas. Funciona sola en el móvil; también hay una versión para el PC con Windows. Los datos de las cartas vienen de [TCGdex](https://tcgdex.dev).

## En el móvil (sin PC)

Abre **<https://ericmaurii.github.io/coleccion-pokemon-ericmaurii/>** en el navegador del móvil y añádela a la pantalla de inicio:

- **iPhone (Safari):** botón Compartir → **Añadir a pantalla de inicio**.
- **Android (Chrome):** menú de tres puntos → **Añadir a pantalla de inicio** o **Instalar aplicación**.

Hazlo **antes de guardar cartas** y usa siempre ese icono: en iPhone, el icono y Safari guardan colecciones distintas, y Safari puede borrar los datos de una web que no se usa en una semana.

- Tu colección se guarda **solo en el móvil**. Descarga copias desde la pestaña **Copias**.
- La web es pública, pero cada visitante ve su propia colección, nunca la tuya.
- El primer escaneo descarga unos 50 MB: mejor con wifi.
- Los precios se ponen al día al abrir la app.
- Para pasar cartas desde la versión de PC: en el PC descarga el **CSV** y en el móvil pulsa **Importar CSV**.

La web se vuelve a publicar con cada cambio y cada lunes. GitHub pausa la publicación semanal si el repositorio pasa 60 días sin cambios; se reactiva en la pestaña **Actions**.

## Versión para el PC (opcional)

Funciona en tu PC con Windows y guarda la colección allí. No se comparte sola con la del móvil.



### La primera vez

1. Instala **Node.js** desde <https://nodejs.org>: botón de la versión **LTS** (24 o posterior) y «Siguiente» hasta el final.
2. Descarga la app: en la página del repositorio en GitHub, botón verde **Code → Download ZIP**.
3. Descomprime el ZIP en una carpeta que no vayas a borrar, por ejemplo `Documentos\coleccion-pokemon`.
4. Haz doble clic en **`arrancar.bat`** (la primera vez tarda varios minutos: descarga unos cientos de MB de componentes). Si Windows avisa de que protegió tu PC, pulsa **Más información → Ejecutar de todas formas**.
5. Si el **Firewall de Windows** pregunta por Node.js, marca **Redes privadas** y pulsa **Permitir acceso**. Sin esto el móvil no puede entrar.

Se abre una ventana negra con las direcciones y la app en el navegador. **No cierres la ventana** mientras la uses; para apagar la app, ciérrala.

### Desde el móvil

1. El PC encendido, con la app arrancada, y el móvil en la misma wifi.
2. Escribe en el navegador del móvil la dirección «En el móvil» de la ventana negra, algo como `http://192.168.1.20:3210`.
3. Para tenerla a mano: menú del navegador → **Añadir a pantalla de inicio**.

Si no carga: comprueba que la wifi de Windows está como **red privada** (Configuración → Red e Internet → Wi-Fi → propiedades de tu red), que no usas la wifi de invitados y que permitiste Node.js en el firewall.

## Precios

Vienen de Cardmarket a través de TCGdex, en euros, y son **orientativos**: no distinguen el idioma ni el estado de tu carta. Si no hay dato verás «sin precio» y esa carta no suma en el total.

Se actualizan solos cada 7 días (puedes cambiarlo en la pestaña **Precios**, donde también está «Actualizar precios ahora»). Si el PC estaba apagado, se pone al día al arrancar. La gráfica empieza el día en que añades cada carta: no hay precios anteriores.

## Desde cualquier wifi o con datos móviles

[Tailscale](https://tailscale.com) (gratis para uso personal) une tu PC y tu móvil en una red privada, estés donde estés.

1. Instálalo en el PC desde <https://tailscale.com/download> e inicia sesión.
2. Instala la app **Tailscale** en el móvil e inicia sesión **con la misma cuenta**. Actívala.
3. Arranca la app de cartas y abre en el móvil la dirección «Desde fuera (Tailscale)», que empieza por `100.`.

El PC tiene que seguir encendido y con la app abierta. No abras puertos en el router: la app no tiene contraseña.

## Añadir a mano

Escribe el nombre **en español** (o el número, como `025/165`) y toca tu carta. Después elige **Idioma de tu carta**. Si es japonesa, la app te enseña las versiones japonesas de ese Pokémon o ilustrador para que toques la tuya (o filtres por el número impreso): TCGdex las guarda aparte y muchas no tienen imagen ni precio. Si la tuya no sale, **No sale: japonesa con datos en español** la guarda como japonesa, con nombre e imagen en español y sin precio. Lo mismo con cualquier idioma que TCGdex no tenga para esa carta: se respeta el idioma que elijas. Si la japonesa no tiene imagen, se usa la de la carta que habías buscado. Las japonesas se enseñan en tu colección con el nombre en español.

## Tandas, progreso y copias

- **Errores:** «Mal escaneada: repetir» descarta lo leído; «Deshacer» quita la última carta guardada.
- **Tanda:** arriba del escáner puedes fijar el idioma de todas las cartas que vas a pasar. Con japonés, si hay una sola japonesa del mismo Pokémon, dibujante y fecha, se propone directamente.
- **Repetidas:** filtro y orden por copias; al añadir una que ya tienes, se avisa. En **Precios**, tus 10 más valiosas.
- **Progreso por colección:** desde **Colección**, cuántas tienes de cada una, cuáles faltan y (a petición) lo que cuestan.
- **Aviso de copia:** con 5 cartas nuevas sin copia, o alguna de hace más de una semana, la app te lo recuerda.

## Gradeo y moneda

- **Código de la funda:** con la cámara o una foto se lee el QR o código de barras, se rellena el certificado y se abre la comprobación en la web de la empresa.
- **El valor de una gradeada se busca solo** (al guardarla y al actualizar precios), con tu clave; a mano solo si la fuente no lo tiene.
- Cada carta de tu colección puede marcarse como gradeada (empresa, nota, certificado y valor), con lo que pagaste y notas. Una gradeada cuenta por su valor como gradeada; sin él, «sin precio».
- En la cabecera se elige la moneda (euros, dólares, libras…), al cambio oficial del BCE. Lo que escribes se guarda en euros.

## Copia automática en GitHub

En **Copias** se puede conectar un repositorio **privado** propio con una clave de acceso limitada a él (permiso «Contents: Read and write»). La app guarda ahí `copia-coleccion.json` cuando algo cambia; el historial de Git conserva las versiones anteriores. No pisa sola una copia que no haya salido de ese móvil.

## Todo en español

Las colecciones, rarezas y tipos se muestran en español, también en cartas japonesas (los nombres de las colecciones japonesas son traducción propia). En el móvil los precios se actualizan una vez al día, al abrir la app.

En la ficha se pasa de carta en carta (botones o deslizando) siguiendo la lista, y al tocar la imagen se amplía.

Al escanear, la pantalla no se apaga y hay botón de linterna si el móvil lo permite. Una restauración se puede deshacer desde **Copias**.

## Producto cerrado, sitio y carpeta

- **Cerrado:** en Mercado → Cajas, «Lo tengo» apunta una caja o un sobre; su precio de tendencia suma al valor de la colección.
- **Dónde está:** cada carta puede llevar su sitio (carpeta, caja…), con filtro y buscador.
- **Carpeta:** en un álbum, «Ver como carpeta» enseña páginas de 4, 9 o 12 huecos.
- **Busco:** «Enviar la lista» comparte las que te faltan, sin precios. También admite cajas y sobres («⭐ Busco» en Mercado → Cajas), con aviso al bajar a tu precio.
- **Sitio a varias:** «📍 Poner sitio a varias» marca cartas en la colección y les pone el mismo sitio.
- **Ventas de cerrado:** «La he vendido» en Cerrado lo apunta en Ventas y se puede deshacer.

La app trae una guía corta en **❓ Cómo se usa** (al final de la colección y en **Copias**).

## Sin cobertura

Una vez abierta la app con conexión, sin ella se puede ver la colección con las imágenes ya vistas y usar «¿La tengo?» (si el escáner se usó antes con conexión). No hay precios nuevos ni se pueden añadir cartas.

## Listas

- **Busco:** cartas que quieres, con el precio máximo que pagarías; se marcan cuando bajan hasta él.
- **Para vender o cambiar:** las copias repetidas, con su valor, para enviar la lista.
- **¿La tengo?:** con la cámara, dice si la carta ya está en la colección y cuánto vale, sin guardar nada.
- **Mis ventas:** al vender una carta sale de la colección y queda el importe; se puede deshacer.
- **Completar colecciones:** desde el álbum se apuntan en «Busco» todas las que faltan.
- **Qué ha cambiado** (en Precios): lo que más ha subido y bajado desde la consulta anterior.

## Mercado

- **Cajas:** productos cerrados con el precio en euros de los ficheros que Cardmarket publica para descargar, renovados cada día. Compara hasta cuatro, por precio por sobre o frente a la tendencia.
- **Cartas:** valor sin gradear (Cardmarket) o por casa de gradeo y nota, comparación con lo que te piden y enlace a las ventas de eBay. También desde la ficha de tu carta.
- **Gradeadas:** anota empresa, nota, certificado y precios. Con una clave gratuita de PokemonPriceTracker (uso personal) se consultan ventas PSA de cartas en inglés, en dólares.

## Escanear una carta

**En el móvil:** en **Añadir**, pulsa **📷 Escanear** y ve poniendo cartas delante de la cámara. La app detecta la carta, la reconoce y lee su idioma sola; tú solo compruebas y pulsas **✓ Guardar** (nunca guarda nada sin ese toque). Después pon la siguiente. Si no consigue leer el idioma, usa el elegido en **Añadir** y te avisa. Si no dispara sola, pulsa **Capturar ya**.


En la pestaña **Añadir**, pulsa **Hacer foto** (o **Subir una foto**):

1. Comprueba que los 4 puntos amarillos están en las esquinas de la carta; arrástralos si no.
2. Pulsa **Identificar** y toca tu carta entre las propuestas. Si no está, **Ninguna: buscar a mano**.
3. Elige variante, estado y cantidad, y guarda. Nunca se añade nada sin que confirmes.

Sale mejor con luz de día, sin reflejos, sobre un fondo liso de otro color y con la carta fuera de la funda. El primer escaneo necesita internet y tarda más: descarga un modelo de reconocimiento (unos 25 MB). Las fotos no se guardan ni salen de tu PC. No reconoce cartas japonesas.

Debajo de los botones, **Aciertos del escáner** cuenta cuántas veces acertó cada método con tus cartas.

## Copias de seguridad

En la pestaña **Copias**:
- **Copia completa:** un archivo con todo, también el historial de precios. Es la que sirve para recuperar o cambiar de PC.
- **CSV:** la lista de tus cartas para abrir con Excel. Se puede volver a importar.

Además la app guarda sola una copia diaria en `datos\copias` (las 7 últimas). Están en el mismo disco, así que descarga alguna a un USB o a la nube.

## Tus datos

Todo lo tuyo está en la carpeta **`datos`**, junto a la app (la base de datos es `datos\coleccion.db`). No se sube a GitHub.

**Para actualizar la app:** haz antes una copia completa, cierra la ventana negra, descarga el ZIP nuevo y copia sus archivos **encima** de tu carpeta. No borres `datos`.

La app no tiene contraseña: cualquiera conectado a tu wifi que sepa la dirección puede verla y cambiarla.

## Estado

- [x] Fase 1: base de datos, alta manual, colección con buscador y filtros.
- [x] Fase 2: precios, historial y actualización automática.
- [x] Fase 3: escaneo por foto (falta medir aciertos con fotos reales).
- [x] Fase 4: copias de seguridad y pulido visual.

## Para desarrollar

```
npm install
npm test
npm run sitio         # prepara la web del móvil en sitio/
npm run indice        # huellas de las cartas nuevas para el escáner
npm run probar-fotos  # aciertos con las fotos de la carpeta fotos/
```
