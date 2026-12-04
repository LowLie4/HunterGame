// Convierte las piezas (datos) en geometría Three.js con colores por vértice.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

import { makeOccluders, aoAt } from './ao.js';

const tmpColor = new THREE.Color();

// Segmentos según el nivel de detalle (0 bajo, 1 medio, 2 alto)
const SEG = {
  sph: [[10, 7], [14, 10], [20, 14]],
  tor: [[6, 12], [8, 18], [10, 26]],
  cap: [[3, 8], [4, 12], [5, 16]],
  rbox: [2, 2, 3],
};
const segN = (n, detail) => (n >= 8 ? Math.round(n * [0.75, 1.15, 1.6][detail]) : n);

function partGeometry(part, detail) {
  const d = part.d;
  switch (part.s) {
    case 'box': {
      // En calidad media y alta las cajas llevan un pequeño bisel: brillan en los bordes como un juguete
      const m = Math.min(d[0], d[1], d[2]);
      if (detail > 0 && m > 0.025 && !part.sharp) return new RoundedBoxGeometry(d[0], d[1], d[2], 1, Math.min(0.012, m * 0.18));
      return new THREE.BoxGeometry(d[0], d[1], d[2]);
    }
    case 'rbox': {
      const q = Math.min(part.q ?? 0.03, d[0] / 2 - 0.001, d[1] / 2 - 0.001, d[2] / 2 - 0.001);
      return new RoundedBoxGeometry(d[0], d[1], d[2], SEG.rbox[detail], Math.max(0.002, q));
    }
    case 'cyl': return new THREE.CylinderGeometry(d[0], d[1], d[2], segN(part.n ?? 12, detail));
    case 'cone': return new THREE.ConeGeometry(d[0], d[1], segN(part.n ?? 12, detail));
    case 'sph': return new THREE.SphereGeometry(d[0], SEG.sph[detail][0], SEG.sph[detail][1]);
    case 'ico': return new THREE.IcosahedronGeometry(d[0], 0);
    case 'tor': return new THREE.TorusGeometry(d[0], d[1], SEG.tor[detail][0], SEG.tor[detail][1], part.a ?? Math.PI * 2);
    case 'cap': return new THREE.CapsuleGeometry(d[0], d[1], SEG.cap[detail][0], SEG.cap[detail][1]);
    default: throw new Error('Forma desconocida ' + part.s);
  }
}

// Rugosidad por material de sonido del objeto (0 brillante, 1 mate)
export const ROUGHNESS = { madera: 0.6, metal: 0.3, ceramica: 0.22, tela: 0.95, plastico: 0.35, carton: 0.9, cristal: 0.12 };

// Une las piezas en una sola geometría.
// height: alto total para el falso sombreado de abajo.
// opts: { flat (sin sombreado de abajo ni suelo), detail (0..2), rough (rugosidad por defecto), ao (true) }
// Cada pieza puede llevar g (rugosidad propia) y e (brillo propio, para bombillas y pantallas).
export function partsGeometry(parts, height = 1, opts = {}) {
  const detail = opts.detail ?? 1;
  const geos = [];
  for (const part of parts) {
    let g = partGeometry(part, detail);
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    if (part.k) g.scale(part.k[0], part.k[1], part.k[2]);
    if (part.r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(part.r[0], part.r[1], part.r[2])));
    g.translate(part.p[0], part.p[1], part.p[2]);
    g.computeBoundingBox();
    geos.push(g);
  }
  // Oclusión entre piezas (y con el suelo): cada pieza es una caja que tapa a las demás
  const boxes = geos.map((g) => ({ min: g.boundingBox.min.toArray(), max: g.boundingBox.max.toArray() }));
  const all = boxes.reduce((a, b) => ({ min: a.min.map((v, i) => Math.min(v, b.min[i])), max: a.max.map((v, i) => Math.max(v, b.max[i])) }));
  const span = Math.max(all.max[0] - all.min[0], all.max[1] - all.min[1], all.max[2] - all.min[2]);
  const R = Math.min(0.22, Math.max(0.025, span * 0.14));
  if (!opts.flat) boxes.push({ min: [-50, -1, -50], max: [50, 0, 50] });
  const occ = { boxes, grid: null };
  const aoOpts = { radius: R, offset: R * 0.08, strength: 0.42, floor: 0.58 };
  geos.forEach((g, gi) => {
    const part = parts[gi];
    const pos = g.attributes.position, nor = g.attributes.normal;
    const col = new Float32Array(pos.count * 3);
    const pm = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { pm[i * 2] = part.g ?? opts.rough ?? 0.6; pm[i * 2 + 1] = part.e ?? 0; }
    tmpColor.set(part.c).convertSRGBToLinear();
    aoOpts.skip = gi;
    for (let i = 0; i < pos.count; i++) {
      // Falso sombreado: un poco más oscuro abajo, como un juguete con luz de arriba
      const y = pos.getY(i);
      let f = opts.flat ? 1 : 0.84 + 0.16 * Math.min(1, Math.max(0, y / Math.max(0.05, height)));
      if (opts.ao !== false) f *= aoAt(occ, pos.getX(i), y, pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i), aoOpts);
      col[i * 3] = tmpColor.r * f; col[i * 3 + 1] = tmpColor.g * f; col[i * 3 + 2] = tmpColor.b * f;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('pmat', new THREE.BufferAttribute(pm, 2));
  });
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

// ---------------------------------------------------------------------------
// Cazador: muñeco redondeado con gorra (o sombrero elegido) y linterna. Mira hacia -z.
// ---------------------------------------------------------------------------
export const PLAYER_COLORS = ['#ef4b4b', '#4a9df8', '#5cc96b', '#ffd23f', '#9b6bf2', '#ff9a3c', '#ff8fc1', '#2ec4b6', '#8d6e63', '#3d5afe'];
export const HATS = ['Gorra', 'Gorro de lana', 'Corona', 'Hélice', 'Chistera', 'Lazo', 'Cocinero', 'Cuernos'];

const H = Math.PI / 2;
function hatParts(hat, color) {
  const y = 1.5;
  switch (hat) {
    case 1: return [
      { s: 'sph', c: color, p: [0, y + 0.02, 0], d: [0.235], k: [1, 0.75, 1] },
      { s: 'cyl', c: '#fff8ee', p: [0, y - 0.04, 0], d: [0.24, 0.24, 0.07], n: 14 },
      { s: 'sph', c: '#fff8ee', p: [0, y + 0.21, 0], d: [0.07] },
    ];
    case 2: return [
      { s: 'cyl', c: '#ffc94a', p: [0, y + 0.06, 0], d: [0.2, 0.2, 0.12], n: 10 },
      ...[0, 1, 2, 3, 4].map((i) => ({ s: 'cone', c: '#ffc94a', p: [Math.cos(i * 1.2566) * 0.17, y + 0.16, Math.sin(i * 1.2566) * 0.17], d: [0.05, 0.1], n: 4 })),
      { s: 'sph', c: '#ef4b4b', p: [0, y + 0.06, -0.2], d: [0.03] },
    ];
    case 3: return [
      { s: 'sph', c: '#4a9df8', p: [0, y, 0], d: [0.235], k: [1, 0.6, 1] },
      { s: 'cyl', c: '#ffd23f', p: [0, y + 0.15, 0], d: [0.015, 0.015, 0.1], n: 6 },
      { s: 'box', c: '#ef4b4b', p: [0, y + 0.2, 0], d: [0.4, 0.015, 0.06] },
      { s: 'box', c: '#5cc96b', p: [0, y + 0.205, 0], d: [0.06, 0.015, 0.4] },
    ];
    case 4: return [
      { s: 'cyl', c: '#33292b', p: [0, y - 0.02, 0], d: [0.28, 0.28, 0.02], n: 16 },
      { s: 'cyl', c: '#33292b', p: [0, y + 0.13, 0], d: [0.17, 0.17, 0.3], n: 14 },
      { s: 'cyl', c: color, p: [0, y + 0.03, 0], d: [0.175, 0.175, 0.05], n: 14 },
    ];
    case 5: return [
      { s: 'sph', c: color, p: [-0.09, y + 0.08, 0.05], d: [0.08], k: [1.2, 0.8, 0.5] },
      { s: 'sph', c: color, p: [0.09, y + 0.08, 0.05], d: [0.08], k: [1.2, 0.8, 0.5] },
      { s: 'sph', c: '#fff8ee', p: [0, y + 0.08, 0.05], d: [0.04] },
    ];
    case 6: return [
      { s: 'cyl', c: '#ffffff', p: [0, y + 0.05, 0], d: [0.2, 0.2, 0.14], n: 14 },
      { s: 'sph', c: '#ffffff', p: [0, y + 0.2, 0], d: [0.2], k: [1.1, 0.7, 1.1] },
    ];
    case 7: return [
      { s: 'sph', c: '#9aa5b1', p: [0, y, 0], d: [0.24], k: [1, 0.65, 1] },
      { s: 'cone', c: '#fff8ee', p: [-0.24, y + 0.1, 0], d: [0.05, 0.22], n: 8, r: [0, 0, 0.9] },
      { s: 'cone', c: '#fff8ee', p: [0.24, y + 0.1, 0], d: [0.05, 0.22], n: 8, r: [0, 0, -0.9] },
    ];
    default: return [
      { s: 'sph', c: color, p: [0, y, 0], d: [0.235], k: [1, 0.68, 1] },
      { s: 'cyl', c: color, p: [0, y - 0.04, -0.2], d: [0.17, 0.17, 0.025], n: 12, k: [1, 1, 0.8] },
      { s: 'sph', c: '#fff8ee', p: [0, y + 0.15, 0], d: [0.035] },
    ];
  }
}

// Ojos del cazador (van aparte para poder parpadear)
export const HUNTER_EYES = [
  { s: 'sph', c: '#33292b', p: [-0.08, 1.4, -0.22], d: [0.035], k: [1, 1.3, 0.6], g: 0.15 },
  { s: 'sph', c: '#33292b', p: [0.08, 1.4, -0.22], d: [0.035], k: [1, 1.3, 0.6], g: 0.15 },
  { s: 'sph', c: '#ffffff', p: [-0.07, 1.415, -0.243], d: [0.01] },
  { s: 'sph', c: '#ffffff', p: [0.09, 1.415, -0.243], d: [0.01] },
];

export function hunterParts(colorIdx = 0, hat = 0, withEyes = true) {
  const c = PLAYER_COLORS[colorIdx % PLAYER_COLORS.length];
  return [
    { s: 'cap', c, p: [0, 0.72, 0], d: [0.3, 0.42], g: 0.4 },                   // cuerpo
    { s: 'sph', c: '#fff8ee', p: [0, 0.68, -0.18], d: [0.2], k: [1, 1.2, 0.5] }, // barriga
    { s: 'sph', c: '#ffd3b0', p: [0, 1.36, 0], d: [0.25], g: 0.55 },            // cabeza
    ...(withEyes ? HUNTER_EYES : []),
    { s: 'rbox', c: '#33292b', p: [0, 0.95, -0.27], d: [0.1, 0.06, 0.03], q: 0.012 }, // hebilla del peto
    { s: 'sph', c: '#ffd3b0', p: [-0.245, 1.37, 0], d: [0.05], k: [0.6, 1, 1] },   // orejas
    { s: 'sph', c: '#ffd3b0', p: [0.245, 1.37, 0], d: [0.05], k: [0.6, 1, 1] },
    { s: 'sph', c: '#ff9f8a', p: [0, 1.33, -0.25], d: [0.04] },                 // nariz
    { s: 'sph', c: '#ff8fc1', p: [-0.15, 1.31, -0.18], d: [0.035], k: [1, 0.6, 0.4] },
    { s: 'sph', c: '#ff8fc1', p: [0.15, 1.31, -0.18], d: [0.035], k: [1, 0.6, 0.4] },
    { s: 'cap', c, p: [-0.33, 0.82, -0.05], d: [0.08, 0.25], r: [0.5, 0, 0.3] }, // brazos
    { s: 'cap', c, p: [0.33, 0.82, -0.12], d: [0.08, 0.25], r: [1.2, 0, -0.2] },
    { s: 'sph', c: '#ffd3b0', p: [-0.38, 0.66, -0.15], d: [0.08] },
    { s: 'sph', c: '#ffd3b0', p: [0.36, 0.86, -0.35], d: [0.08] },
    { s: 'cyl', c: '#5c6670', p: [0.36, 0.88, -0.5], d: [0.05, 0.04, 0.22], n: 8, r: [H, 0, 0] }, // linterna
    { s: 'cyl', c: '#fff3b0', p: [0.36, 0.88, -0.615], d: [0.055, 0.055, 0.02], n: 8, r: [H, 0, 0] },
    { s: 'sph', c: '#33292b', p: [-0.13, 0.1, -0.04], d: [0.12], k: [1, 0.7, 1.4], g: 0.3 }, // pies
    { s: 'sph', c: '#33292b', p: [0.13, 0.1, -0.04], d: [0.12], k: [1, 0.7, 1.4], g: 0.3 },
    { s: 'box', c: '#fff8ee', p: [-0.13, 0.02, -0.06], d: [0.19, 0.04, 0.28] }, // suelas
    { s: 'box', c: '#fff8ee', p: [0.13, 0.02, -0.06], d: [0.19, 0.04, 0.28] },
    ...hatParts(hat, c),
  ];
}

// Arma en primera persona (mira a -z). 0 = agua, 1 = pintura
export function gunParts(kind) {
  if (kind === 1) return [
    { s: 'rbox', c: '#9b6bf2', p: [0, 0, 0], d: [0.09, 0.11, 0.36], q: 0.03 },
    { s: 'cyl', c: '#33292b', p: [0, 0.02, -0.25], d: [0.025, 0.03, 0.18], n: 10, r: [H, 0, 0] },
    { s: 'cyl', c: '#ffd23f', p: [0, 0.09, 0.04], d: [0.045, 0.035, 0.08], n: 10 },
    { s: 'rbox', c: '#33292b', p: [0, -0.1, 0.07], d: [0.06, 0.14, 0.07], q: 0.02, r: [0.3, 0, 0] },
    { s: 'sph', c: '#ef4b4b', p: [0.015, 0.135, 0.04], d: [0.02] }, { s: 'sph', c: '#4a9df8', p: [-0.015, 0.135, 0.05], d: [0.02] },
  ];
  return [
    { s: 'rbox', c: '#2ec4b6', p: [0, 0, 0], d: [0.1, 0.12, 0.3], q: 0.04 },
    { s: 'cyl', c: '#ff9a3c', p: [0, 0.02, -0.21], d: [0.02, 0.035, 0.14], n: 10, r: [H, 0, 0] },
    { s: 'cyl', c: '#4a9df8', p: [0, 0.12, 0.0], d: [0.06, 0.06, 0.14], n: 12, r: [H, 0, 0] },
    { s: 'rbox', c: '#ff9a3c', p: [0, -0.1, 0.07], d: [0.06, 0.14, 0.07], q: 0.02, r: [0.3, 0, 0] },
    { s: 'box', c: '#ffd23f', p: [0, -0.05, -0.02], d: [0.02, 0.06, 0.03] },
  ];
}

// Ojos de un objeto disfrazado (solo los ven sus compañeros). Se colocan en el frente (+z).
export function eyesGeometry(size) {
  const [w, h, d] = size;
  const r = Math.max(0.02, Math.min(0.07, Math.min(w, h) * 0.14));
  const y = Math.max(r * 1.2, h * 0.68), x = Math.min(w * 0.22, r * 1.6), z = d / 2 + r * 0.3;
  return partsGeometry([
    { s: 'sph', c: '#ffffff', p: [-x, y, z], d: [r] },
    { s: 'sph', c: '#ffffff', p: [x, y, z], d: [r] },
    { s: 'sph', c: '#1a1a1a', p: [-x, y, z + r * 0.6], d: [r * 0.55] },
    { s: 'sph', c: '#1a1a1a', p: [x, y, z + r * 0.6], d: [r * 0.55] },
    { s: 'sph', c: '#ffffff', p: [-x + r * 0.15, y + r * 0.2, z + r * 1.05], d: [r * 0.16] },
    { s: 'sph', c: '#ffffff', p: [x + r * 0.15, y + r * 0.2, z + r * 1.05], d: [r * 0.16] },
  ], 1, { flat: true, ao: false, rough: 0.15 });
}

// ---------------------------------------------------------------------------
// Estructura del mapa: cajas con material por cara y UV en coordenadas del mundo.
// Devuelve una geometría con atributos position, normal, color, tuv (uv) y layer (capa de textura).
// ---------------------------------------------------------------------------
const FACES = {
  px: { n: [1, 0, 0], v: (a, b) => [[b[0], a[1], b[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]]], uv: (p) => [-p[2], p[1]] },
  nx: { n: [-1, 0, 0], v: (a, b) => [[a[0], a[1], a[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]], [a[0], b[1], a[2]]], uv: (p) => [p[2], p[1]] },
  py: { n: [0, 1, 0], v: (a, b) => [[a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]]], uv: (p) => [p[0], -p[2]] },
  ny: { n: [0, -1, 0], v: (a, b) => [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]]], uv: (p) => [p[0], p[2]] },
  pz: { n: [0, 0, 1], v: (a, b) => [[a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]], uv: (p) => [p[0], p[1]] },
  nz: { n: [0, 0, -1], v: (a, b) => [[b[0], a[1], a[2]], [a[0], a[1], a[2]], [a[0], b[1], a[2]], [b[0], b[1], a[2]]], uv: (p) => [-p[0], p[1]] },
};

// extra: cajas que también tapan luz (muebles grandes) para la oclusión ambiental
export function structureGeometry(solids, tex, levels, extra = []) {
  const pos = [], nor = [], col = [], uv = [], lay = [], idx = [];
  // Cajas que oscurecen rincones: la estructura visible (y troncos marcados con ao) más los muebles grandes
  const occBoxes = [];
  for (const s of solids) if (!s.roof && (!s.hidden || s.ao)) occBoxes.push({ min: s.b.slice(0, 3), max: s.b.slice(3, 6) });
  for (const e of extra) occBoxes.push(e);
  const occ = makeOccluders(occBoxes);
  const aoOpts = { radius: 1.0, offset: 0.04, strength: 0.72, floor: 0.35 };
  let vcount = 0;
  const push = (p, n, c, u, l) => { pos.push(...p); nor.push(...n); col.push(c, c, c); uv.push(...u); lay.push(l); return vcount++; };
  const tri = (a, b, c) => idx.push(a, b, c);
  for (const s of solids) {
    if (s.hidden) continue;
    const b = s.b;
    if (s.roof) { roof(s, tex, push, tri); continue; }
    const a = [b[0], b[1], b[2]], z = [b[3], b[4], b[5]];
    for (const [k, f] of Object.entries(FACES)) {
      const m = typeof s.m === 'string' ? s.m : (s.m[k] || s.m.py || 'yeso');
      if (m === 'nada') continue;
      // Caras pegadas al suelo por abajo no se ven
      if (k === 'ny' && Math.abs(b[1]) < 0.01 && b[4] > 0.05) continue;
      const layer = tex.index[m] ?? 0, sc = tex.scale[m] ?? 1;
      const v = f.v(a, z);
      // La cara se divide en una rejilla para que la oscuridad de los rincones tenga degradado
      const du = v[1].map((x, i) => x - v[0][i]), dv = v[3].map((x, i) => x - v[0][i]);
      const lu = Math.hypot(...du), lv = Math.hypot(...dv);
      const step = lu * lv > 120 ? 0.7 : 0.42;
      const nu = Math.max(1, Math.ceil(lu / step)), nv = Math.max(1, Math.ceil(lv / step));
      const base = vcount;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const su = i / nu, sv = j / nv;
        const p = [v[0][0] + du[0] * su + dv[0] * sv, v[0][1] + du[1] * su + dv[1] * sv, v[0][2] + du[2] * su + dv[2] * sv];
        const c = s.noAo ? 1 : aoAt(occ, p[0], p[1], p[2], f.n[0], f.n[1], f.n[2], aoOpts);
        push(p, f.n, c, f.uv(p).map((x) => x / sc), layer);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const c00 = base + j * (nu + 1) + i, c10 = c00 + 1, c01 = c00 + nu + 1, c11 = c01 + 1;
        tri(c00, c10, c11); tri(c00, c11, c01);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('tuv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('layer', new THREE.Float32BufferAttribute(lay, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// Tejado a dos aguas a lo largo de X dentro de la caja b, con alero (cara de abajo) y hastiales
function roof(s, tex, push, tri) {
  const [x0, y0, z0, x1, y1, z1] = s.b;
  const zm = (z0 + z1) / 2;
  const tl = tex.index.tejado, ul = tex.index[s.under || 'madera_vieja'], fl = tex.index[s.gable || 'fachada'];
  const ts = tex.scale.tejado, us = tex.scale[s.under || 'madera_vieja'], fs = tex.scale[s.gable || 'fachada'];
  const quad = (pts, n, l, uvs, c = 1) => {
    const i = pts.map((p, k) => push(p, n, c, uvs[k], l));
    tri(i[0], i[1], i[2]); tri(i[0], i[2], i[3]);
  };
  const slope = (za, zb) => {
    const n = new THREE.Vector3(0, Math.abs(zb - za), (za - zb) > 0 ? (y1 - y0) : -(y1 - y0)).normalize();
    const nn = n.toArray();
    const len = Math.hypot(zb - za, y1 - y0);
    // vértices en orden antihorario visto desde fuera
    let pts = [[x0, y0, za], [x1, y0, za], [x1, y1, zb], [x0, y1, zb]];
    let uvs = [[x0 / ts, 0], [x1 / ts, 0], [x1 / ts, len / ts], [x0 / ts, len / ts]];
    if (za < zb) { pts = [pts[1], pts[0], pts[3], pts[2]]; uvs = [uvs[1], uvs[0], uvs[3], uvs[2]]; }
    quad(pts, nn, tl, uvs);
    // Cara de abajo (alero visto desde el jardín), algo más oscura
    const rp = [pts[1], pts[0], pts[3], pts[2]], ru = [uvs[1], uvs[0], uvs[3], uvs[2]].map(([u, w]) => [u * ts / us, w * ts / us]);
    quad(rp, nn.map((x) => -x), ul, ru, 0.7);
  };
  slope(z0, zm);
  slope(z1, zm);
  // Hastiales (triángulos de los lados), un poco metidos respecto al alero
  const gx0 = s.gx ? s.gx[0] : x0, gx1 = s.gx ? s.gx[1] : x1;
  const gz0 = s.gz ? s.gz[0] : z0, gz1 = s.gz ? s.gz[1] : z1;
  const gy1 = y0 + (y1 - y0) * ((zm - gz0) / (zm - z0));
  for (const [x, nx] of [[gx0, -1], [gx1, 1]]) {
    const t = [[x, y0, gz0], [x, y0, gz1], [x, gy1, zm]];
    const order = nx < 0 ? [0, 1, 2] : [0, 2, 1];
    const i = order.map((k) => push(t[k], [nx, 0, 0], 1, [t[k][2] / fs, t[k][1] / fs], fl));
    tri(i[0], i[1], i[2]);
  }
}
