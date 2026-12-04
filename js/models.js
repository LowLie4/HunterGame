// Convierte las piezas (datos) en geometría Three.js con colores por vértice.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

const tmpColor = new THREE.Color();

function partGeometry(part) {
  const d = part.d;
  switch (part.s) {
    case 'box': return new THREE.BoxGeometry(d[0], d[1], d[2]);
    case 'rbox': {
      const q = Math.min(part.q ?? 0.03, d[0] / 2 - 0.001, d[1] / 2 - 0.001, d[2] / 2 - 0.001);
      return new RoundedBoxGeometry(d[0], d[1], d[2], 2, Math.max(0.002, q));
    }
    case 'cyl': return new THREE.CylinderGeometry(d[0], d[1], d[2], part.n ?? 12);
    case 'cone': return new THREE.ConeGeometry(d[0], d[1], part.n ?? 12);
    case 'sph': return new THREE.SphereGeometry(d[0], 12, 9);
    case 'ico': return new THREE.IcosahedronGeometry(d[0], 0);
    case 'tor': return new THREE.TorusGeometry(d[0], d[1], 6, 14, part.a ?? Math.PI * 2);
    case 'cap': return new THREE.CapsuleGeometry(d[0], d[1], 3, 8);
    default: throw new Error('Forma desconocida ' + part.s);
  }
}

// Une las piezas en una sola geometría. height: alto total para el falso sombreado de abajo.
export function partsGeometry(parts, height = 1, opts = {}) {
  const geos = [];
  for (const part of parts) {
    let g = partGeometry(part);
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    if (part.k) g.scale(part.k[0], part.k[1], part.k[2]);
    if (part.r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(part.r[0], part.r[1], part.r[2])));
    g.translate(part.p[0], part.p[1], part.p[2]);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    tmpColor.set(part.c).convertSRGBToLinear();
    for (let i = 0; i < pos.count; i++) {
      // Falso sombreado: un poco más oscuro abajo, como un juguete con luz de arriba
      const y = pos.getY(i);
      const f = opts.flat ? 1 : 0.78 + 0.22 * Math.min(1, Math.max(0, y / Math.max(0.05, height)));
      col[i * 3] = tmpColor.r * f; col[i * 3 + 1] = tmpColor.g * f; col[i * 3 + 2] = tmpColor.b * f;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  }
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

export function hunterParts(colorIdx = 0, hat = 0) {
  const c = PLAYER_COLORS[colorIdx % PLAYER_COLORS.length];
  return [
    { s: 'cap', c, p: [0, 0.72, 0], d: [0.3, 0.42] },                          // cuerpo
    { s: 'sph', c: '#fff8ee', p: [0, 0.68, -0.18], d: [0.2], k: [1, 1.2, 0.5] }, // barriga
    { s: 'sph', c: '#ffd3b0', p: [0, 1.36, 0], d: [0.25] },                     // cabeza
    { s: 'sph', c: '#33292b', p: [-0.08, 1.4, -0.22], d: [0.035], k: [1, 1.3, 0.6] },
    { s: 'sph', c: '#33292b', p: [0.08, 1.4, -0.22], d: [0.035], k: [1, 1.3, 0.6] },
    { s: 'sph', c: '#ff9f8a', p: [0, 1.33, -0.25], d: [0.04] },                 // nariz
    { s: 'sph', c: '#ff8fc1', p: [-0.15, 1.31, -0.18], d: [0.035], k: [1, 0.6, 0.4] },
    { s: 'sph', c: '#ff8fc1', p: [0.15, 1.31, -0.18], d: [0.035], k: [1, 0.6, 0.4] },
    { s: 'cap', c, p: [-0.33, 0.82, -0.05], d: [0.08, 0.25], r: [0.5, 0, 0.3] }, // brazos
    { s: 'cap', c, p: [0.33, 0.82, -0.12], d: [0.08, 0.25], r: [1.2, 0, -0.2] },
    { s: 'sph', c: '#ffd3b0', p: [-0.38, 0.66, -0.15], d: [0.08] },
    { s: 'sph', c: '#ffd3b0', p: [0.36, 0.86, -0.35], d: [0.08] },
    { s: 'cyl', c: '#5c6670', p: [0.36, 0.88, -0.5], d: [0.05, 0.04, 0.22], n: 8, r: [H, 0, 0] }, // linterna
    { s: 'cyl', c: '#fff3b0', p: [0.36, 0.88, -0.615], d: [0.055, 0.055, 0.02], n: 8, r: [H, 0, 0] },
    { s: 'sph', c: '#33292b', p: [-0.13, 0.1, -0.04], d: [0.12], k: [1, 0.7, 1.4] }, // pies
    { s: 'sph', c: '#33292b', p: [0.13, 0.1, -0.04], d: [0.12], k: [1, 0.7, 1.4] },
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
  ], 1, { flat: true });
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

export function structureGeometry(solids, tex, levels) {
  const pos = [], nor = [], col = [], uv = [], lay = [];
  const push = (p, n, c, u, l) => { pos.push(...p); nor.push(...n); col.push(c, c, c); uv.push(...u); lay.push(l); };
  for (const s of solids) {
    if (s.hidden) continue;
    const b = s.b;
    if (s.roof) { roof(s, tex, push); continue; }
    const a = [b[0], b[1], b[2]], z = [b[3], b[4], b[5]];
    for (const [k, f] of Object.entries(FACES)) {
      const m = typeof s.m === 'string' ? s.m : (s.m[k] || s.m.py || 'yeso');
      if (m === 'nada') continue;
      // Caras pegadas al suelo por abajo no se ven
      if (k === 'ny' && Math.abs(b[1]) < 0.01 && b[4] > 0.05) continue;
      const layer = tex.index[m] ?? 0, sc = tex.scale[m] ?? 1;
      const v = f.v(a, z);
      const vertical = f.n[1] === 0;
      const quad = v.map((p) => {
        // Oscurecer un poco la parte baja de las paredes (falsa oclusión)
        let c = 1;
        if (vertical) {
          const lv = baseLevel(levels, p[1]);
          const hgt = p[1] - lv;
          c = hgt < 0.05 ? 0.8 : 1;
        }
        return { p, u: f.uv(p).map((x) => x / sc), c };
      });
      for (const i of [0, 1, 2, 0, 2, 3]) push(quad[i].p, f.n, quad[i].c, quad[i].u, layer);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('tuv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('layer', new THREE.Float32BufferAttribute(lay, 1));
  g.computeBoundingSphere();
  return g;
}

function baseLevel(levels, y) {
  let best = -Infinity;
  for (const l of levels) if (l <= y + 0.001 && l > best) best = l;
  return best === -Infinity ? 0 : best;
}

// Tejado a dos aguas a lo largo de X dentro de la caja b
function roof(s, tex, push) {
  const [x0, y0, z0, x1, y1, z1] = s.b;
  const zm = (z0 + z1) / 2;
  const tl = tex.index.tejado, fl = tex.index.fachada;
  const ts = tex.scale.tejado, fs = tex.scale.fachada;
  const slope = (za, zb) => {
    const n = new THREE.Vector3(0, zb - za, -(y1 - y0)).normalize();
    if (n.y < 0) n.multiplyScalar(-1);
    const nn = [n.x, n.y, n.z];
    const len = Math.hypot(zb - za, y1 - y0);
    const pts = [[x0, y0, za, 0], [x1, y0, za, 0], [x1, y1, zb, len], [x0, y1, zb, len]];
    const order = za < zb ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    for (const i of order) { const p = pts[i]; push([p[0], p[1], p[2]], nn, 1, [p[0] / ts, p[3] / ts], tl); }
  };
  slope(z0, zm);
  slope(z1, zm);
  // Hastiales (triángulos de los lados)
  for (const [x, nx] of [[x0, -1], [x1, 1]]) {
    const tri = [[x, y0, z0], [x, y0, z1], [x, y1, zm]];
    const order = nx < 0 ? [0, 1, 2] : [0, 2, 1];
    for (const i of order) { const p = tri[i]; push(p, [nx, 0, 0], 1, [p[2] / fs, p[1] / fs], fl); }
  }
}
