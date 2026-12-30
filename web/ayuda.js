// Guía «Cómo se usa»: qué hace cada cosa y dónde está. Los nombres en «» son los de los botones.
import { icono } from './iconos.js';

const TEMAS = [
  ['camara', 'Meter cartas', [
    'En «Añadir», toca «Escanear» y apunta a la carta. Antes de guardar, confirma que es la tuya.',
    'Si se equivoca, toca «No es esta» o «↻ Mal escaneada: repetir».',
    'Si todas son del mismo idioma, elígelo arriba (donde pone «Idioma: automático») y no tendrá que leerlo cada vez.',
    'Con poca luz, usa «Luz», si tu móvil lo permite.',
    'Las japonesas no se escanean: escribe el nombre en español, o el número como 025/165, y elige el idioma al añadirla.',
    'Sin cámara, usa «Subir una foto».']],
  ['lupa', '¿La tengo?', [
    'En «Colección», toca «¿La tengo?» y escanea una carta en la tienda o antes de cambiarla.',
    'Te dice cuántas tienes, dónde están y si la tienes apuntada en «Busco».']],
  ['rejilla', 'Tu colección', [
    'Toca una carta para ver su ficha. Desliza para pasar a la siguiente y toca la imagen para ampliarla.',
    '«Filtros y orden» sube un panel para ver, por ejemplo, solo las repetidas o las de un sitio.',
    'Sitio: escribe «Dónde la guardas» al añadirla, o usa «Poner sitio a varias».',
    'En la ficha puedes apuntar el estado, lo que pagaste, notas y si está gradeada.']],
  ['album', 'Álbumes', [
    'Enseñan cuántas tienes de cada colección y cuáles faltan.',
    '«Ver como carpeta» muestra páginas de 4, 9 o 12 huecos, como tu carpeta.']],
  ['busco', 'Busco', [
    'Cartas: al añadir, abre «No la tengo: la busco». Cajas: en «Mercado», toca «Busco».',
    'Si pones cuánto pagarías, verás un aviso al abrir la app cuando baje a ese precio. No es una notificación del móvil.',
    '«Enviar la lista» la comparte sin precios.']],
  ['cerrado', 'Cajas y sobres', [
    'En «Mercado», pestaña «Cajas», toca «Lo tengo». Aparecen en «Cerrado» y suman al valor.',
    'Con «Comparar» ves cuál de varias te sale mejor.']],
  ['ventas', 'Vender', [
    '«Repetidas» enseña lo que te sobra y permite enviar la lista.',
    'Al vender, abre la carta (o «Cerrado») y toca «La he vendido». En «Ventas» ves lo ganado y puedes deshacerlo.']],
  ['subida', 'Precios', [
    'Se actualizan solos cada día al abrir la app. En «Precios» está «Actualizar precios ahora».',
    'Son orientativos (Cardmarket): no distinguen idioma ni estado. «Sin precio» es que no hay dato; no se inventa.',
    'El valor de las gradeadas necesita tu clave gratuita: «Mercado», pestaña «Gradeadas». No hay japonesas.']],
  ['guardar', 'No perder nada', [
    'En «Copias», conecta GitHub una vez y se guarda sola. Mira de vez en cuando que la fecha de «última» sea reciente.',
    'Móvil nuevo: conecta GitHub con el mismo repositorio y toca «Recuperar».',
    'No pegues tus claves en chats ni se las des a nadie.',
    'Sin cobertura puedes ver tu colección. Para escanear y ver precios al día, mejor con conexión.']]
];

export function verAyuda(h) {
  return [h('p', { class: 'volver' }, h('a', { href: '#/' }, '← Volver a mi colección')), h('h1', {}, icono('ayuda'), 'Cómo se usa'),
    h('p', { class: 'suave' }, 'Toca un tema para abrirlo.'),
    ...TEMAS.map(([dibujo, tema, pasos]) => h('details', { class: 'producto' }, h('summary', {}, h('strong', {}, icono(dibujo), tema)),
      h('ul', {}, pasos.map((paso) => h('li', {}, paso)))))];
}
