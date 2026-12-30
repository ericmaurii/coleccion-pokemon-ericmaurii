// Iconos propios: línea fina de un solo color (el del texto). Son dibujos fijos: nunca llevan
// datos de fuera.
const DIBUJOS = {
  camara: 'M4 8h3l1.500-2.500h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM15.500 13.500a3.500 3.500 0 1 1-7 0 3.500 3.500 0 0 1 7 0z',
  lugar: 'M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11zM14.200 10a2.200 2.200 0 1 1-4.400 0 2.200 2.200 0 0 1 4.400 0z',
  busco: 'M7 3h10a1 1 0 0 1 1 1v17l-6-4-6 4V4a1 1 0 0 1 1-1z',
  ayuda: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .9-1 1.700M12 17v.100',
  lupa: 'M17 10.500a6.500 6.500 0 1 1-13 0 6.500 6.500 0 0 1 13 0zM15.500 15.500L20 20',
  album: 'M6 3h13v18H6a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 6 3zM8.500 3v18',
  repetidas: 'M8 8h11v13H8zM5 16V3h11v2',
  ventas: 'M17.500 6.500a7 7 0 1 0 0 11M4 10.500h9M4 13.500h8',
  cerrado: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9',
  rejilla: 'M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z',
  carpeta: 'M12 6c-2.500-1.700-5.500-2-9-1v13c3.500-1 6.500-.7 9 1 2.500-1.700 5.500-2 9-1V5c-3.500-1-6.500-.7-9 1zM12 6v13',
  subida: 'M3 19h18M5 15l5-5 3 3 6-7M15 6h4v4',
  luz: 'M7 3h10v4l-2 3v11H9V10L7 7zM7 7h10M12 13v2',
  codigo: 'M4 6v12M7 6v12M11 6v12M14 6v12M17 6v12M20 6v12',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5.500M12 7.500v.100',
  alerta: 'M12 4l9 16H3zM12 10v4M12 17v.100',
  guardar: 'M5 4h11l4 4v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 4v5h7V4M8 20v-6h8v6',
  anadir: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M12 8v8M8 12h8',
  mercado: 'M4 9h16l-1 11H5zM8 9V7a4 4 0 0 1 8 0v2',
  copias: 'M12 3v11M8 10l4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2'
};

export function icono(nombre) {
  const marco = document.createElement('span');
  marco.className = 'ico';
  marco.setAttribute('aria-hidden', 'true');
  marco.innerHTML = `<svg viewBox="0 0 24 24"><path d="${DIBUJOS[nombre]}"/></svg>`;
  return marco;
}
export const NOMBRES = Object.keys(DIBUJOS);
