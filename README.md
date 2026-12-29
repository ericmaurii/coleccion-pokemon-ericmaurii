# Mi colección Pokémon

App personal para guardar tu colección de cartas. Funciona en tu PC con Windows y se abre desde el PC y desde el móvil, en la wifi de casa. Los datos de las cartas vienen de [TCGdex](https://tcgdex.dev).

## Arrancar en Windows

### La primera vez

1. Instala **Node.js** desde <https://nodejs.org>: botón de la versión **LTS** (24 o posterior) y «Siguiente» hasta el final.
2. Descarga la app: en la página del repositorio en GitHub, botón verde **Code → Download ZIP**.
3. Descomprime el ZIP en una carpeta que no vayas a borrar, por ejemplo `Documentos\coleccion-pokemon`.
4. Haz doble clic en **`arrancar.bat`**. Si Windows avisa de que protegió tu PC, pulsa **Más información → Ejecutar de todas formas**.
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

## Tus datos

Todo lo tuyo está en la carpeta **`datos`**, junto a la app (la base de datos es `datos\coleccion.db`). No se sube a GitHub.

**Para actualizar la app** (hasta que lleguen las copias de seguridad de la fase 4): cierra la ventana negra, descarga el ZIP nuevo y copia sus archivos **encima** de tu carpeta. No borres `datos`.

La app no tiene contraseña: cualquiera conectado a tu wifi que sepa la dirección puede verla y cambiarla.

## Estado

- [x] Fase 1: base de datos, alta manual, colección con buscador y filtros.
- [x] Fase 2: precios, historial y actualización automática.
- [ ] Fase 3: escaneo por foto.
- [ ] Fase 4: copias de seguridad y pulido visual.

## Para desarrollar

```
npm install
npm test
```
