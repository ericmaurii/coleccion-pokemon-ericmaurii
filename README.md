# Mi colección Pokémon

App personal para guardar tu colección de cartas. Funciona en tu PC con Windows y se abre desde el PC y desde el móvil, en la wifi de casa. Los datos de las cartas vienen de [TCGdex](https://tcgdex.dev).

## Arrancar en Windows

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

## Escanear una carta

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
npm run indice        # huellas de las cartas nuevas para el escáner
npm run probar-fotos  # aciertos con las fotos de la carpeta fotos/
```
