// Small monochrome line icons (24x24, stroke currentColor). Unknown names fall back to a sparkle.
const P = {
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  fireworks: 'M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8',
  rain: 'M7 14a4 4 0 0 1 .5-8 5 5 0 0 1 9.6 1.5A3.5 3.5 0 0 1 17 14H7zM8 17l-1 3M12 17l-1 3M16 17l-1 3',
  laser: 'M3 20L20 4M14 4h6v6M5 14l-2 2M9 18l-2 2',
  confetti: 'M5 20l4-12 8 8-12 4zM14 5l1 2M18 9l2 1M10 3l.5 2M19 14l2-1',
  clap: 'M8 12l-3-3M11 9l-3-3M14 8l-2-4M10 15l5 5 6-6-5-5-6 6zM4 20h4',
  hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-5.5a1.5 1.5 0 0 1 3 0V13m0-4.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.7-2.3L5 15.5a1.5 1.5 0 0 1 2.3-1.9L8 14.5',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  ghost: 'M6 20V10a6 6 0 0 1 12 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 20zM10 10v1M14 10v1',
  orb: 'M12 12m-4 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 3v2M12 19v2M3 12h2M19 12h2M6 6l1.5 1.5M16.5 16.5L18 18M18 6l-1.5 1.5M7.5 16.5L6 18',
  flame: 'M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z',
  snow: 'M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5',
  bolt: 'M13 2L5 13h6l-1 9 8-12h-6l1-8z',
  hole: 'M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 12m-7 0a7 7 0 1 0 14 0 7 7 0 1 0-14 0M3 12c3-5 15-5 18 0',
  portal: 'M12 12m-8 0a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 12m-4 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  pen: 'M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3',
  finger: 'M10 21v-9a2 2 0 0 1 4 0v9M10 12V4M14 14h3a2 2 0 0 1 2 2v5',
  trail: 'M3 17c4 0 4-10 9-10s4 10 9 10',
  stars: 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4L12 3zM18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z',
  glitch: 'M3 6h12M9 12h12M3 18h10M17 6h4M3 12h3M15 18h6',
  cheek: 'M12 12m-8 0a8 8 0 1 0 16 0 8 8 0 1 0-16 0M8 10h.01M16 10h.01M9 15c1 1 5 1 6 0',
  record: 'M12 12m-6 0a6 6 0 1 0 12 0 6 6 0 1 0-12 0',
  stop: 'M7 7h10v10H7z',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 13.5m-3.5 0a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19 12l2-1-1-3-2 .3-1.5-1.5.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L6 8.3 4 8l-1 3 2 1v0l-2 1 1 3 2-.3 1.5 1.5-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.5-1.5 2 .3 1-3-2-1z',
  trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  flip: 'M4 8h13l-3-3M20 16H7l3 3',
  close: 'M6 6l12 12M18 6L6 18',
  help: 'M12 12m-9 0a9 9 0 1 0 18 0 9 9 0 1 0-18 0M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01',
  shot: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M9 12h6',
};
export function icon(name, size = 18) {
  const d = P[name] || P.stars;
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}
