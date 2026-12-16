// Texturas dibujadas en <canvas>. Todas las de la estructura tienen el mismo tamaño para ir en
// una sola textura por capas (DataArrayTexture) y dibujar todo el mapa en una llamada.
// Se dibujan siempre en un lienzo lógico de 256 px; en calidad alta se escalan a 512 px reales.
// El canal alfa guarda la RUGOSIDAD del material (0 = brillante, 1 = mate).

import { makeRng } from './rng.js';

export const TEX_SIZE = 256;

// Rugosidad de cada material (lo que no esté aquí es 0.9)
const ROUGH = {
  parquet: 0.5, tablas: 0.75, tablas_ext: 0.8, madera_vieja: 0.85, escalera: 0.55, repisa: 0.55,
  barandilla: 0.45, rodapie: 0.45, valla: 0.8, baldosa: 0.28, baldosa_azul: 0.28, azulejo: 0.22,
  azulejo_lav: 0.22, azulejo_bano: 0.2, moqueta: 1, yeso: 0.95, cesped: 1, tierra: 1, piedra: 0.85,
  ladrillo: 0.9, hollin: 1, encimera: 0.3, mueble: 0.4, tejado: 0.6, contraventana: 0.6,
  terrazo: 0.25, pared_super: 0.6, chapa: 0.4, chapa_blanca: 0.35, hormigon: 0.9, asfalto: 0.95,
  suelo_juguetes: 0.35, pared_noche: 0.8, fachada_tienda: 0.6, acera: 0.85, cinta: 0.7,
  linoleo: 0.3, pared_cole: 0.75, gimnasio: 0.32, pista: 0.9, arena: 1,
  suelo_oficina: 0.35, pared_oficina: 0.8, techo_placas: 0.95, mampara: 0.25, mesa_clara: 0.45, grava: 1, fachada_oficina: 0.5,
  casco: 0.4, casco_azul: 0.4, cubierta: 0.6, pared_barco: 0.55, moqueta_roja: 1, piscina: 0.15, muelle: 0.9,
  granero: 0.8, paja: 1, surcos: 1, estanque: 0.12, encalado: 0.85,
};

// Metros que ocupa una repetición de cada textura
const SCALE = {
  parquet: 1.6, baldosa: 1.2, baldosa_azul: 0.9, azulejo: 0.9, azulejo_lav: 0.9, azulejo_bano: 0.9,
  moqueta: 2, papel_amarillo: 1.4, papel_verde: 1.4, papel_rosa: 1.4, papel_azul: 1.4, yeso: 3,
  fachada: 2.5, cesped: 3, tierra: 3, piedra: 1.6, valla: 1.8, escalera: 1.2, barandilla: 1,
  ladrillo: 1.2, repisa: 1, hollin: 1, encimera: 1.5, mueble: 1.2, tablas: 2, tablas_ext: 2,
  madera_vieja: 2, tejado: 1.6, nada: 1, rodapie: 1, fachada2: 2.5, contraventana: 1.2,
  terrazo: 2.4, pared_super: 2, chapa: 1.6, chapa_blanca: 1.2, hormigon: 3, asfalto: 4,
  suelo_juguetes: 2, pared_noche: 2, fachada_tienda: 2, acera: 1.2, cinta: 1,
  linoleo: 1.6, pared_cole: 2, gimnasio: 2.4, pista: 3, arena: 2,
  suelo_oficina: 1.2, pared_oficina: 2.5, techo_placas: 1.2, mampara: 1.4, mesa_clara: 1.5, grava: 2.5, fachada_oficina: 2.4,
  casco: 2.4, casco_azul: 2.4, cubierta: 2.0, pared_barco: 1.6, moqueta_roja: 1.6, piscina: 1.2, muelle: 3,
  granero: 1.6, paja: 2, surcos: 2, estanque: 3, encalado: 2.5,
};

function ctx2d(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(size / TEX_SIZE, size / TEX_SIZE);
  return [c, g];
}

// Ruido suave por puntos (da textura sin parecer sucio)
function speckle(g, rng, n, colors, rmin = 1, rmax = 3, alpha = 0.25) {
  g.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[Math.floor(rng() * colors.length)];
    const r = rmin + rng() * (rmax - rmin);
    g.beginPath(); g.arc(rng() * TEX_SIZE, rng() * TEX_SIZE, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}

function planks(g, rng, base, dark, light, rows, vertical = false, gaps = true) {
  const S = TEX_SIZE, h = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rng() * S * 0.5;
    while (x < S) {
      const w = S * (0.35 + rng() * 0.45);
      const shade = 0.88 + rng() * 0.2;
      g.fillStyle = shadeHex(base, shade);
      if (vertical) g.fillRect(r * h, x, h, w); else g.fillRect(x, r * h, w, h);
      // vetas
      g.strokeStyle = dark; g.globalAlpha = 0.18; g.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) {
        const o = h * (0.25 + rng() * 0.5);
        g.beginPath();
        if (vertical) { g.moveTo(r * h + o, x); g.bezierCurveTo(r * h + o + 3, x + w / 3, r * h + o - 3, x + 2 * w / 3, r * h + o, x + w); }
        else { g.moveTo(x, r * h + o); g.bezierCurveTo(x + w / 3, r * h + o + 3, x + 2 * w / 3, r * h + o - 3, x + w, r * h + o); }
        g.stroke();
      }
      g.globalAlpha = 1;
      if (gaps) {
        g.fillStyle = dark;
        if (vertical) g.fillRect(r * h, x, h, 2); else g.fillRect(x, r * h, 2, h);
      }
      x += w;
    }
    if (gaps) {
      g.fillStyle = dark;
      if (vertical) g.fillRect(r * h, 0, 2, S); else g.fillRect(0, r * h, S, 2);
    }
    g.fillStyle = light; g.globalAlpha = 0.25;
    if (vertical) g.fillRect(r * h + 2, 0, 2, S); else g.fillRect(0, r * h + 2, S, 2);
    g.globalAlpha = 1;
  }
}

function tiles(g, n, colA, colB, grout, round = 6) {
  const S = TEX_SIZE, t = S / n;
  g.fillStyle = grout; g.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    g.fillStyle = (i + j) % 2 ? colA : colB;
    roundRect(g, i * t + 2, j * t + 2, t - 4, t - 4, round); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(g, i * t + 5, j * t + 5, t * 0.45, t * 0.18, 4); g.fill();
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export function shadeHex(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const gg = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${gg},${b})`;
}

function wallpaper(g, rng, base, motif, kind) {
  const S = TEX_SIZE;
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  if (kind === 'rayas') {
    for (let x = 0; x < S; x += 32) { g.fillStyle = motif; g.globalAlpha = 0.35; g.fillRect(x, 0, 12, S); g.globalAlpha = 1; }
  } else if (kind === 'flores') {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * 64 + (j % 2) * 32 + 16, y = j * 64 + 20;
      g.fillStyle = motif;
      for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; g.beginPath(); g.arc(x + Math.cos(a) * 7, y + Math.sin(a) * 7, 5, 0, 7); g.fill(); }
      g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
    }
  } else if (kind === 'lunares') {
    g.fillStyle = motif;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.arc(i * 32 + (j % 2) * 16 + 8, j * 32 + 8, 4, 0, 7); g.fill(); }
  } else if (kind === 'rombos') {
    g.strokeStyle = motif; g.lineWidth = 3; g.globalAlpha = 0.6;
    for (let i = -S; i < S * 2; i += 42) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke(); g.beginPath(); g.moveTo(i, S); g.lineTo(i + S, 0); g.stroke(); }
    g.globalAlpha = 1;
  }
  // zócalo suave abajo (la textura se repite, por eso es sutil)
  speckle(g, rng, 200, ['#ffffff', '#000000'], 1, 2, 0.04);
}

const DRAW = {
  parquet: (g, rng) => planks(g, rng, '#d9965a', '#8a5126', '#ffe0b0', 5),
  tablas: (g, rng) => planks(g, rng, '#c9925f', '#6e4426', '#f0c898', 4),
  tablas_ext: (g, rng) => planks(g, rng, '#d6a26f', '#7a4a2a', '#ffe0b0', 4),
  madera_vieja: (g, rng) => planks(g, rng, '#a8744a', '#5a3820', '#d9a878', 4, true),
  escalera: (g, rng) => planks(g, rng, '#c98a4f', '#7a4a2a', '#ffd9a8', 3),
  repisa: (g, rng) => planks(g, rng, '#b5763c', '#6e4426', '#e9b77a', 2, false, false),
  barandilla: (g) => { g.fillStyle = '#fff6e6'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE); },
  valla: (g, rng) => { planks(g, rng, '#fff4e0', '#d8c6a8', '#ffffff', 6, true); },
  baldosa: (g) => tiles(g, 4, '#fff1d6', '#ff9f8a', '#e0cbb0', 8),
  baldosa_azul: (g) => tiles(g, 4, '#e6f6ff', '#9fd8ff', '#c7dce8', 8),
  azulejo: (g) => tiles(g, 5, '#e7fff4', '#c7f2e0', '#cfe3da', 5),
  azulejo_lav: (g) => tiles(g, 5, '#fff7d6', '#ffe9a8', '#e6dcb8', 5),
  azulejo_bano: (g) => tiles(g, 6, '#f0f8ff', '#cfe6ff', '#c8d6e6', 5),
  moqueta: (g, rng) => { g.fillStyle = '#c9b6f2'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE); speckle(g, rng, 2500, ['#b49fe6', '#dccdff', '#a58ee0'], 1, 2.2, 0.5); },
  papel_amarillo: (g, rng) => wallpaper(g, rng, '#fff0b8', '#ffb347', 'flores'),
  papel_verde: (g, rng) => wallpaper(g, rng, '#d6f5d0', '#5cc96b', 'rayas'),
  papel_rosa: (g, rng) => wallpaper(g, rng, '#ffe0ec', '#ff8fc1', 'lunares'),
  papel_azul: (g, rng) => wallpaper(g, rng, '#dcedff', '#7fb5f5', 'rombos'),
  yeso: (g, rng) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE); speckle(g, rng, 400, ['#efe6d6', '#ffffff'], 2, 6, 0.4); },
  fachada: (g, rng) => {
    g.fillStyle = '#ffd9b3'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    speckle(g, rng, 600, ['#f5c79c', '#ffe6cc'], 2, 5, 0.5);
    g.strokeStyle = 'rgba(180,120,80,0.18)'; g.lineWidth = 2;
    for (let y = 0; y < TEX_SIZE; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(TEX_SIZE, y); g.stroke(); }
  },
  cesped: (g, rng) => {
    g.fillStyle = '#6cd06a'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    speckle(g, rng, 900, ['#58bf58', '#86e07c', '#4fae52'], 2, 5, 0.55);
    g.strokeStyle = '#3f9e46'; g.globalAlpha = 0.5; g.lineWidth = 1.5;
    for (let i = 0; i < 260; i++) { const x = rng() * TEX_SIZE, y = rng() * TEX_SIZE; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 4, y - 6 - rng() * 5); g.stroke(); }
    g.globalAlpha = 1;
  },
  tierra: (g, rng) => { g.fillStyle = '#9b6b45'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE); speckle(g, rng, 800, ['#86583a', '#b07d55'], 2, 5, 0.6); },
  piedra: (g, rng) => {
    g.fillStyle = '#cfc6b8'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    for (let i = 0; i < 18; i++) {
      g.fillStyle = shadeHex('#e8e0d2', 0.85 + rng() * 0.2);
      g.beginPath(); g.ellipse(rng() * TEX_SIZE, rng() * TEX_SIZE, 22 + rng() * 18, 16 + rng() * 12, rng() * 3, 0, 7); g.fill();
    }
  },
  ladrillo: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#e8d6c0'; g.fillRect(0, 0, S, S);
    const bh = S / 8, bw = S / 4;
    for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) {
      g.fillStyle = shadeHex('#e0664a', 0.85 + rng() * 0.25);
      roundRect(g, c * bw + (r % 2) * bw / 2 + 2, r * bh + 2, bw - 4, bh - 4, 4); g.fill();
    }
  },
  hollin: (g, rng) => { g.fillStyle = '#3a302c'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE); speckle(g, rng, 300, ['#ff9a3c', '#ffd23f'], 1, 3, 0.25); },
  encimera: (g, rng) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE); speckle(g, rng, 900, ['#d8d2c6', '#bfb8aa', '#ffffff'], 1, 3, 0.5); },
  mueble: (g) => {
    const S = TEX_SIZE; g.fillStyle = '#8fd3c2'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#6fb3a2'; g.lineWidth = 6; roundRect(g, 14, 14, S - 28, S - 28, 14); g.stroke();
    g.fillStyle = '#ffc94a'; g.beginPath(); g.arc(S - 40, S / 2, 8, 0, 7); g.fill();
  },
  tejado: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#b84a3a'; g.fillRect(0, 0, S, S);
    for (let r = 0; r < 6; r++) for (let c = -1; c < 7; c++) {
      g.fillStyle = shadeHex('#e0664a', 0.85 + rng() * 0.2);
      g.beginPath(); g.ellipse(c * 44 + (r % 2) * 22 + 22, r * 44 + 34, 22, 26, 0, 0, Math.PI); g.fill();
    }
  },
  nada: (g) => { g.fillStyle = '#ff00ff'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE); },
  // Rodapiés, marcos y molduras: madera pintada de blanco con una ranura
  rodapie: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#fffaf2'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 120, ['#f1e8da', '#ffffff'], 2, 5, 0.35);
    g.fillStyle = 'rgba(150,120,90,0.18)';
    for (let y = 0; y < S; y += 32) g.fillRect(0, y + 28, S, 2);
  },
  // Fachada de arriba: estuco crema con sillares suaves
  fachada2: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#fff1cf'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 600, ['#f6e2b4', '#fff8e6'], 2, 5, 0.5);
    g.strokeStyle = 'rgba(190,150,90,0.16)'; g.lineWidth = 2;
    for (let y = 0; y < S; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(S, y); g.stroke(); }
  },
  // Contraventanas verdes de lamas
  contraventana: (g) => {
    const S = TEX_SIZE; g.fillStyle = '#3fae7a'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 21) {
      g.fillStyle = '#2f8d61'; g.fillRect(0, y, S, 6);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, y + 7, S, 3);
    }
  },  // ----- Supermercado -----
  // Terrazo blanco con chinas de colores y juntas grandes
  terrazo: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#f3f0ea'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 1400, ['#c9c2b6', '#9aa5b1', '#e8b9a0', '#b8d4c8', '#ffffff'], 1, 3, 0.6);
    g.fillStyle = 'rgba(120,110,100,0.25)';
    g.fillRect(0, 0, S, 2); g.fillRect(0, 0, 2, S); g.fillRect(0, S / 2, S, 2); g.fillRect(S / 2, 0, 2, S);
  },
  // Pared del súper: blanca con una franja menta y otra amarilla
  pared_super: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#fbfbf6'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 200, ['#eeeee6', '#ffffff'], 2, 5, 0.35);
    g.fillStyle = '#8fe0c6'; g.fillRect(0, S * 0.7, S, S * 0.12);
    g.fillStyle = '#ffd96a'; g.fillRect(0, S * 0.84, S, S * 0.04);
  },
  // Chapa gris ondulada (exterior, techo, estanterías de almacén)
  chapa: (g) => {
    const S = TEX_SIZE; g.fillStyle = '#b9c3cc'; g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 16) {
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, 0, 5, S);
      g.fillStyle = 'rgba(60,70,80,0.18)'; g.fillRect(x + 10, 0, 4, S);
    }
  },
  // Chapa blanca lacada (góndolas, frigoríficos)
  chapa_blanca: (g) => {
    const S = TEX_SIZE; g.fillStyle = '#f2f5f8'; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(120,140,160,0.18)';
    for (let y = 0; y < S; y += 64) g.fillRect(0, y, S, 2);
    g.fillStyle = 'rgba(74,157,248,0.5)'; g.fillRect(0, S - 18, S, 10);
  },
  // Hormigón pulido del almacén
  hormigon: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#c8c6c0'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 900, ['#b5b2aa', '#d8d6d0', '#a9a69e'], 2, 7, 0.35);
    g.fillStyle = 'rgba(90,90,90,0.2)'; g.fillRect(0, 0, S, 2); g.fillRect(0, 0, 2, S);
  },
  // Asfalto gris azulado
  asfalto: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#6d7480'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 1800, ['#5c626c', '#80878f', '#4f5560'], 1, 2.5, 0.55);
  },
  // Cinta de caja: goma negra con franjas
  cinta: (g) => {
    const S = TEX_SIZE; g.fillStyle = '#3a3f46'; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    for (let y = 0; y < S; y += 24) g.fillRect(0, y, S, 6);
  },
  // ----- Juguetería -----
  // Suelo de damero pastel
  suelo_juguetes: (g) => tiles(g, 4, '#ffd6e6', '#cfe6ff', '#e9dff5', 10),
  // Pared lila con estrellitas
  pared_noche: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#c9b6f2'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 14; i++) {
      const x = rng() * S, y = rng() * S, r = 4 + rng() * 5;
      g.fillStyle = ['#fff3b0', '#ffffff', '#ffd6e6'][i % 3];
      g.beginPath();
      for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.closePath(); g.fill();
    }
  },
  // Fachada de la juguetería: rayas rosas y crema
  fachada_tienda: (g) => {
    const S = TEX_SIZE; g.fillStyle = '#ffe3ef'; g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 64) { g.fillStyle = '#ff9fc6'; g.fillRect(x, 0, 32, S); }
    g.fillStyle = 'rgba(255,255,255,0.25)'; for (let x = 0; x < S; x += 64) g.fillRect(x + 4, 0, 4, S);
  },
  // Baldosas de acera
  acera: (g, rng) => {
    tiles(g, 4, '#d9d4cc', '#cfc9c0', '#a9a39a', 3);
    speckle(g, rng, 500, ['#bdb6ac', '#e8e3db'], 1, 2.5, 0.4);
  },
  // ----- Colegio -----
  // Linóleo de baldosas crema y verde menta
  linoleo: (g, rng) => {
    tiles(g, 4, '#f6efdc', '#cdeedd', '#d9d2bf', 2);
    speckle(g, rng, 500, ['#e2dac4', '#ffffff'], 1, 2.5, 0.3);
  },
  // Pared de colegio: crema arriba y zócalo azul abajo
  pared_cole: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#fff4dc'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 200, ['#f3e6c8', '#ffffff'], 2, 5, 0.35);
    g.fillStyle = '#7fb5f5'; g.fillRect(0, S * 0.78, S, S * 0.22);
    g.fillStyle = '#4a9df8'; g.fillRect(0, S * 0.76, S, S * 0.025);
  },
  // Parqué claro del gimnasio con una línea de pista
  gimnasio: (g, rng) => {
    planks(g, rng, '#f0c88f', '#b88a55', '#fff0d0', 8, true, false);
    g.fillStyle = '#ef4b4b'; g.globalAlpha = 0.8; g.fillRect(0, TEX_SIZE * 0.48, TEX_SIZE, 6); g.globalAlpha = 1;
  },
  // Pista de goma verde
  pista: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#4fae7a'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 1500, ['#3f9a68', '#62c08c', '#468f66'], 1, 2.5, 0.5);
  },
  // Arena del arenero
  arena: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#f2d79a'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 1800, ['#e3c27d', '#fbe6b8', '#d8b56e'], 1, 2.5, 0.55);
  },
  // ----- Oficina -----
  // Baldosa grande gris clara con brillo
  suelo_oficina: (g, rng) => {
    tiles(g, 2, '#dfe3e6', '#d6dbdf', '#b9c0c6', 3);
    speckle(g, rng, 700, ['#c9cfd4', '#eef1f3', '#bfc6cc'], 1, 2.5, 0.35);
  },
  // Pared blanca lisa
  pared_oficina: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#f7f8f6'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 260, ['#eceeea', '#ffffff'], 2, 6, 0.35);
  },
  // Falso techo de placas con su rejilla
  techo_placas: (g, rng) => {
    const S = TEX_SIZE, n = 2, t = S / n;
    g.fillStyle = '#cfd3d6'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = '#f6f6f3'; g.fillRect(i * t + 3, j * t + 3, t - 6, t - 6);
    }
    speckle(g, rng, 1600, ['#dcdcd6', '#e8e8e2'], 0.6, 1.4, 0.6);
  },
  // Mampara de cristal esmerilado (opaca, con reflejos verdosos)
  mampara: (g, rng) => {
    const S = TEX_SIZE;
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, '#e6f3f1'); gr.addColorStop(1, '#c9e2df');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.globalAlpha = 0.35; g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(S * 0.1, S); g.lineTo(S * 0.35, 0); g.lineTo(S * 0.5, 0); g.lineTo(S * 0.25, S); g.fill();
    g.globalAlpha = 1;
    speckle(g, rng, 300, ['#ffffff', '#d5eae7'], 1, 3, 0.25);
  },
  // Tablero de mesa claro (laminado crema)
  mesa_clara: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#f1e6cf'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 900, ['#e7d9bd', '#f8efdd'], 1, 3, 0.4);
  },
  // Fachada de paneles claros con juntas
  fachada_oficina: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#a9b4bd'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? '#e9edf0' : '#dfe5ea';
      g.fillRect(i * S / 2 + 3, j * S / 2 + 3, S / 2 - 6, S / 2 - 6);
    }
    speckle(g, rng, 300, ['#f4f6f8', '#d0d7dd'], 1, 3, 0.3);
  },
  // Grava de la azotea
  grava: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#c9c3b8'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 2600, ['#b3ab9e', '#ddd7cc', '#a59d90', '#e8e3da'], 1.5, 3.5, 0.6);
  },
  // ----- Barco de crucero -----
  // Casco blanco de chapas con remaches
  casco: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#f7f9fb'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#dfe5ea';
    for (let k = 0; k < 2; k++) { g.fillRect(0, k * S / 2, S, 3); g.fillRect(k * S / 2 + (k ? 0 : S / 4), 0, 3, S); }
    g.fillStyle = '#c9d3dc';
    for (let x = 8; x < S; x += 16) for (const y of [8, S / 2 + 8]) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
    speckle(g, rng, 200, ['#ffffff', '#e8edf1'], 2, 5, 0.35);
  },
  // Franja azul marino de la obra viva
  casco_azul: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#1f4f8f'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#2a5fa6'; g.fillRect(0, 0, S, 6);
    speckle(g, rng, 300, ['#2a5fa6', '#1a4580'], 2, 5, 0.35);
  },
  // Tablas de teca de la cubierta, con juntas oscuras
  cubierta: (g, rng) => planks(g, rng, '#d8a46a', '#6b4a2e', '#f3cf9c', 8),
  // Paneles de madera clara de los pasillos y salones
  pared_barco: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#f5e6c8'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2; i++) {
      g.fillStyle = '#e8d2a8'; g.fillRect(i * S / 2, 0, 4, S);
      g.fillStyle = '#fff4dc'; g.fillRect(i * S / 2 + 4, 0, 2, S);
    }
    g.fillStyle = '#c98f55'; g.fillRect(0, S * 0.7, S, S * 0.3);
    g.fillStyle = '#b07a44'; g.fillRect(0, S * 0.7, S, 4);
    speckle(g, rng, 260, ['#ecd9b4', '#fff6e4'], 2, 5, 0.3);
  },
  // Moqueta roja con rombos dorados
  moqueta_roja: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#b8343a'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 1600, ['#a62d33', '#c84148'], 1, 2.5, 0.5);
    g.strokeStyle = '#e8b04a'; g.lineWidth = 3; g.globalAlpha = 0.7;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const cx = i * S / 2 + S / 4, cy = j * S / 2 + S / 4, r = S / 6;
      g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath(); g.stroke();
    }
    g.globalAlpha = 1;
  },
  // Agua de la piscina con reflejos
  piscina: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#3cc3e8'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#a8ecff'; g.lineWidth = 3; g.globalAlpha = 0.6;
    for (let k = 0; k < 14; k++) {
      const x = rng() * S, y = rng() * S, r = 10 + rng() * 20;
      g.beginPath(); g.arc(x, y, r, rng() * 3, rng() * 3 + 2); g.stroke();
    }
    g.globalAlpha = 1;
    speckle(g, rng, 200, ['#5fd6f5', '#2fb0da'], 3, 8, 0.4);
  },
  // Losas de hormigón del muelle
  muelle: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#b9b5ad'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 1800, ['#a8a49b', '#c9c5bd', '#9d998f'], 1, 3, 0.45);
    g.fillStyle = '#8f8b82'; g.fillRect(0, 0, S, 3); g.fillRect(0, 0, 3, S);
  },
  // ----- Granja -----
  // Tablas verticales rojas del granero
  granero: (g, rng) => planks(g, rng, '#c8473f', '#7a2620', '#e8786f', 6, true),
  // Paja suelta del suelo del establo
  paja: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#e8c76a'; g.fillRect(0, 0, S, S);
    g.lineWidth = 2;
    for (let i = 0; i < 420; i++) {
      g.strokeStyle = ['#d9b24f', '#f5dc8a', '#c99f3f'][i % 3]; g.globalAlpha = 0.7;
      const x = rng() * S, y = rng() * S, a = rng() * Math.PI, l = 8 + rng() * 14;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.globalAlpha = 1;
  },
  // Tierra arada con surcos
  surcos: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#9a6a45'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 4; k++) {
      g.fillStyle = '#7d5235'; g.fillRect(0, k * S / 4 + S / 8 - 6, S, 12);
      g.fillStyle = '#b07d55'; g.fillRect(0, k * S / 4 + 4, S, 6);
    }
    speckle(g, rng, 900, ['#86593a', '#a87650', '#6e4a30'], 1, 3, 0.5);
  },
  // Agua del estanque, verdosa
  estanque: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#4fb3a8'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#9fe3d8'; g.lineWidth = 2; g.globalAlpha = 0.5;
    for (let k = 0; k < 12; k++) { const x = rng() * S, y = rng() * S; g.beginPath(); g.ellipse(x, y, 14 + rng() * 16, 5 + rng() * 4, 0, 0, 7); g.stroke(); }
    g.globalAlpha = 1;
    speckle(g, rng, 120, ['#3e9e94', '#64c4b8'], 3, 8, 0.4);
  },
  // Pared encalada de la casa de campo
  encalado: (g, rng) => {
    const S = TEX_SIZE; g.fillStyle = '#fbf8f0'; g.fillRect(0, 0, S, S);
    speckle(g, rng, 500, ['#efe9dc', '#ffffff', '#e8e0cf'], 2, 7, 0.4);
  },
};

// Dibuja todas las texturas y devuelve { names, index, scale, data (Uint8Array con todas las capas), size }
export function buildTextureLayers(size = TEX_SIZE) {
  const names = Object.keys(DRAW);
  const px = size * size * 4;
  const data = new Uint8Array(px * names.length);
  names.forEach((n, i) => {
    const [, g] = ctx2d(size);
    DRAW[n](g, makeRng(i * 977 + 13));
    const img = g.getImageData(0, 0, size, size).data;
    const a = Math.round((ROUGH[n] ?? 0.9) * 255);
    for (let k = 3; k < px; k += 4) img[k] = a;
    data.set(img, i * px);
  });
  const index = Object.fromEntries(names.map((n, i) => [n, i]));
  return { names, index, scale: SCALE, data, size };
}

// Mancha de pintura (canal alfa) para las salpicaduras
export function splatCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const rng = makeRng(99);
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(64, 64, 34, 0, 7); g.fill();
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2, r = 30 + rng() * 26, s = 5 + rng() * 10;
    g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s, 0, 7); g.fill();
    g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a - 0.2) * r, 64 + Math.sin(a - 0.2) * r); g.lineTo(64 + Math.cos(a + 0.2) * r, 64 + Math.sin(a + 0.2) * r); g.fill();
  }
  return c;
}

// Mancha redonda y difusa para las sombras de contacto (canal alfa)
export function blobCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}
