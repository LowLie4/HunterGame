// Catálogo de objetos disfrazables. Módulo PURO (sin Three.js): las piezas son datos que
// `models.js` convierte en geometría. Origen de cada objeto: centro de la base (y = 0 en el suelo),
// el frente mira hacia +z.
//
// IMPORTANTE (red): el orden de PROPS es el identificador numérico que viaja en las
// instantáneas. Solo se añaden objetos AL FINAL; nunca se reordena ni se borra.
//
// Pieza: { s: forma, c: color, p: [x,y,z] centro, d: dimensiones, r: [rx,ry,rz], k: escala [sx,sy,sz] }
//   box/rbox  d = [ancho, alto, fondo] (rbox lleva q = radio del borde)
//   cyl       d = [radioArriba, radioAbajo, alto]   (n = segmentos)
//   cone      d = [radio, alto]
//   sph       d = [radio]                           (k para achatar)
//   ico       d = [radio]
//   tor       d = [radio, grosor]                   (en el plano XY; a = arco)
//   cap       d = [radio, largo]

const H = Math.PI / 2;

const box = (c, x, y, z, w, h, d, r) => ({ s: 'box', c, p: [x, y, z], d: [w, h, d], r });
const rbox = (c, x, y, z, w, h, d, q = 0.03, r) => ({ s: 'rbox', c, p: [x, y, z], d: [w, h, d], q, r });
const cyl = (c, x, y, z, rt, rb, h, n = 12, r) => ({ s: 'cyl', c, p: [x, y, z], d: [rt, rb, h], n, r });
const cone = (c, x, y, z, rad, h, n = 12, r) => ({ s: 'cone', c, p: [x, y, z], d: [rad, h], n, r });
const sph = (c, x, y, z, rad, k, r) => ({ s: 'sph', c, p: [x, y, z], d: [rad], k, r });
const ico = (c, x, y, z, rad, k, r) => ({ s: 'ico', c, p: [x, y, z], d: [rad], k, r });
const tor = (c, x, y, z, rad, tube, r, a) => ({ s: 'tor', c, p: [x, y, z], d: [rad, tube], r, a });
const cap = (c, x, y, z, rad, len, r) => ({ s: 'cap', c, p: [x, y, z], d: [rad, len], r });

// Colores de juguete
const C = {
  blanco: '#fff8ee', crema: '#ffe9c4', negro: '#33292b', gris: '#9aa5b1', grisOsc: '#5c6670',
  madera: '#c17f3e', maderaOsc: '#8a5126', maderaClara: '#e9b77a', rojo: '#ef4b4b', rojoOsc: '#c0392b',
  naranja: '#ff9a3c', amarillo: '#ffd23f', verde: '#5cc96b', verdeOsc: '#2e9e5b', menta: '#7fe0c0',
  azul: '#4a9df8', azulOsc: '#2d6cc0', celeste: '#9fd8ff', morado: '#9b6bf2', rosa: '#ff8fc1',
  rosaClaro: '#ffd0e4', marron: '#7a4a2a', beige: '#e8d3b0', metal: '#c9d3dc', oro: '#ffc94a',
  tierra: '#8b5a3c', piel: '#ffd3b0', papel: '#fdfdf6',
};

// Tintes para objetos que cambian de color en cada copia (se multiplican por el color de las piezas)
const TINTES_VIVOS = ['#ef4b4b', '#4a9df8', '#5cc96b', '#ffd23f', '#9b6bf2', '#ff9a3c', '#ff8fc1', '#7fe0c0'];
const TINTES_SUAVES = ['#ffffff', '#ffe0e0', '#e0ecff', '#e4ffe0', '#fff3c4', '#f0e0ff'];

// Vida a partir del volumen: los grandes aguantan más (pero se ven más).
export function hpFromSize([w, h, d]) {
  const v = Math.cbrt(Math.max(1e-6, w * h * d));
  return Math.round(Math.min(250, Math.max(30, 20 + 200 * v)));
}

// def: crea la entrada del catálogo.
//  mat: material de sonido (madera, metal, ceramica, tela, plastico, carton, cristal)
//  unique: si es true, al copiarlo el original se esconde (objetos únicos y llamativos)
//  ghost: sin colisión para caminar (alfombras y cosas planas)
//  hit: sub-cajas [cx,cy,cz,hx,hy,hz] en espacio local para colisiones y disparos (por defecto, la caja entera)
function def(id, name, size, parts, o = {}) {
  return {
    id, name, size, parts,
    hp: o.hp ?? hpFromSize(size),
    mat: o.mat ?? 'madera',
    unique: !!o.unique,
    ghost: !!o.ghost,
    hit: o.hit ?? null,
    tints: o.tints ?? null,
    maps: o.maps ?? ['casa'],
  };
}

// Patas de mueble: 4 patas en las esquinas
function legs(c, w, d, h, t = 0.05, inset = 0.06) {
  const x = w / 2 - inset, z = d / 2 - inset;
  return [[-x, -z], [x, -z], [-x, z], [x, z]].map(([px, pz]) => box(c, px, h / 2, pz, t, h, t));
}

// Caja de fruta: listones de madera con fruta encima
function crate(fruit, fruit2) {
  return [
    box(C.maderaClara, 0, 0.015, 0, 0.5, 0.03, 0.36),
    box(C.maderaClara, 0, 0.12, 0.17, 0.5, 0.2, 0.02),
    box(C.maderaClara, 0, 0.12, -0.17, 0.5, 0.2, 0.02),
    box(C.madera, 0.24, 0.12, 0, 0.02, 0.22, 0.36),
    box(C.madera, -0.24, 0.12, 0, 0.02, 0.22, 0.36),
    ...[[-0.15, -0.08], [0, -0.08], [0.15, -0.08], [-0.15, 0.08], [0, 0.08], [0.15, 0.08]].map(([x, z], i) => sph(i % 3 === 1 ? fruit2 : fruit, x, 0.2, z, 0.07)),
    sph(fruit, -0.07, 0.27, 0, 0.07), sph(fruit2, 0.08, 0.27, 0.01, 0.07),
  ];
}

// Osito de peluche (k = escala: 1 para el pequeño, más para el gigante)
function teddy(k, col) {
  const s = (c, x, y, z, r, kk) => sph(c, x * k, y * k, z * k, r * k, kk);
  return [
    s(col, 0, 0.16, 0, 0.14, [1, 1.1, 0.9]),
    s(col, 0, 0.35, 0.01, 0.11),
    s(col, -0.08, 0.44, 0, 0.04), s(col, 0.08, 0.44, 0, 0.04),
    s(C.crema, 0, 0.33, 0.1, 0.045, [1, 0.8, 0.8]),
    s(C.negro, 0, 0.345, 0.14, 0.015),
    s(col, -0.12, 0.05, 0.08, 0.05, [1, 0.8, 1.3]), s(col, 0.12, 0.05, 0.08, 0.05, [1, 0.8, 1.3]),
    s(col, -0.14, 0.2, 0.04, 0.045, [0.8, 1.3, 0.8]), s(col, 0.14, 0.2, 0.04, 0.045, [0.8, 1.3, 0.8]),
    s(C.negro, -0.04, 0.38, 0.095, 0.012), s(C.negro, 0.04, 0.38, 0.095, 0.012),
    s(C.crema, 0, 0.17, 0.1, 0.07, [1, 1.1, 0.4]),
  ];
}

export const PROPS = [
  // 0
  def('taza', 'Taza', [0.13, 0.1, 0.1], [
    cyl(C.blanco, 0, 0.045, 0, 0.045, 0.04, 0.09, 12),
    cyl(C.rojo, 0, 0.07, 0, 0.0455, 0.0455, 0.018, 12),
    tor(C.blanco, 0.052, 0.05, 0, 0.022, 0.007),
  ], { mat: 'ceramica', tints: TINTES_SUAVES }),
  // 1
  def('tetera', 'Tetera', [0.38, 0.27, 0.25], [
    sph(C.azul, 0, 0.11, 0, 0.12, [1, 0.85, 1]),
    cyl(C.azul, 0, 0.21, 0, 0.06, 0.07, 0.03),
    sph(C.oro, 0, 0.24, 0, 0.025),
    cyl(C.azul, 0.14, 0.15, 0, 0.012, 0.025, 0.13, 8, [0, 0, -0.9]),
    tor(C.azul, -0.13, 0.13, 0, 0.055, 0.012),
    cyl(C.blanco, 0, 0.11, 0, 0.122, 0.122, 0.02, 16),
  ], { mat: 'ceramica', tints: TINTES_SUAVES }),
  // 2
  def('cojin', 'Cojín', [0.46, 0.16, 0.46], [
    rbox(C.rosa, 0, 0.08, 0, 0.44, 0.15, 0.44, 0.07),
    sph(C.blanco, 0, 0.155, 0, 0.025),
  ], { mat: 'tela', tints: TINTES_VIVOS }),
  // 3
  def('lampara_pie', 'Lámpara de pie', [0.48, 1.65, 0.48], [
    cyl(C.maderaOsc, 0, 0.03, 0, 0.18, 0.2, 0.06, 16),
    cyl(C.oro, 0, 0.7, 0, 0.022, 0.022, 1.3, 8),
    { ...cyl(C.crema, 0, 1.47, 0, 0.14, 0.24, 0.34, 14), e: 0.35 },
    { ...cyl(C.amarillo, 0, 1.31, 0, 0.05, 0.05, 0.04, 8), e: 0.9 },
    cyl(C.oro, 0, 0.07, 0, 0.04, 0.05, 0.04, 8),
    cyl(C.oro, 0, 1.28, 0, 0.03, 0.03, 0.05, 8),
  ], { mat: 'metal' }),
  // 4
  def('lamparita', 'Lamparita', [0.3, 0.5, 0.3], [
    sph(C.menta, 0, 0.11, 0, 0.11, [1, 1, 1]),
    cyl(C.oro, 0, 0.25, 0, 0.015, 0.015, 0.1, 6),
    { ...cyl(C.crema, 0, 0.39, 0, 0.09, 0.15, 0.2, 14), e: 0.35 },
    cyl(C.oro, 0, 0.215, 0, 0.035, 0.045, 0.025, 10),
    sph(C.blanco, 0.04, 0.15, 0.09, 0.02, [1, 1, 0.4]),
  ], { mat: 'ceramica', tints: TINTES_SUAVES }),
  // 5
  def('maceta', 'Maceta', [0.45, 0.78, 0.45], [
    cyl(C.naranja, 0, 0.15, 0, 0.17, 0.12, 0.3, 12),
    cyl(C.tierra, 0, 0.29, 0, 0.16, 0.16, 0.02, 12),
    ico(C.verde, 0, 0.5, 0, 0.18, [1, 1.1, 1]),
    ico(C.verdeOsc, 0.1, 0.62, 0.05, 0.12),
    ico(C.verde, -0.08, 0.66, -0.06, 0.11),
  ], { mat: 'ceramica' }),
  // 6
  def('reloj_pared', 'Reloj de pared', [0.42, 0.42, 0.08], [
    cyl(C.maderaOsc, 0, 0.21, 0, 0.21, 0.21, 0.06, 20, [H, 0, 0]),
    cyl(C.crema, 0, 0.21, 0.02, 0.17, 0.17, 0.04, 20, [H, 0, 0]),
    box(C.negro, 0, 0.26, 0.045, 0.015, 0.11, 0.01),
    box(C.negro, 0.04, 0.21, 0.045, 0.09, 0.015, 0.01),
  ], { mat: 'madera' }),
  // 7
  def('reloj_pie', 'Reloj de pie', [0.56, 2.0, 0.38], [
    rbox(C.maderaOsc, 0, 0.9, 0, 0.5, 1.8, 0.34, 0.03),
    rbox(C.madera, 0, 1.92, 0, 0.56, 0.16, 0.38, 0.04),
    cyl(C.crema, 0, 1.6, 0.17, 0.17, 0.17, 0.03, 20, [H, 0, 0]),
    box(C.negro, 0, 1.64, 0.19, 0.015, 0.11, 0.01),
    box(C.celeste, 0, 0.8, 0.165, 0.3, 0.8, 0.02),
    cyl(C.oro, 0, 0.75, 0.18, 0.07, 0.07, 0.02, 14, [H, 0, 0]),
    box(C.oro, 0, 1.0, 0.18, 0.015, 0.45, 0.01),
  ], { mat: 'madera', unique: true }),
  // 8
  def('cesta_ropa', 'Cesta de la ropa', [0.52, 0.62, 0.42], [
    rbox(C.maderaClara, 0, 0.25, 0, 0.5, 0.5, 0.4, 0.06),
    sph(C.azul, -0.1, 0.5, 0, 0.14, [1, 0.6, 1]),
    sph(C.rosa, 0.1, 0.52, 0.05, 0.13, [1, 0.6, 1]),
    sph(C.blanco, 0.05, 0.55, -0.08, 0.1, [1, 0.6, 1]),
  ], { mat: 'tela' }),
  // 9
  def('tostadora', 'Tostadora', [0.32, 0.22, 0.2], [
    rbox(C.metal, 0, 0.1, 0, 0.3, 0.2, 0.18, 0.05),
    box(C.negro, -0.06, 0.2, 0, 0.03, 0.02, 0.13),
    box(C.negro, 0.06, 0.2, 0, 0.03, 0.02, 0.13),
    box(C.rojo, 0.155, 0.13, 0, 0.02, 0.03, 0.05),
    rbox(C.naranja, -0.06, 0.205, 0, 0.025, 0.05, 0.11, 0.01),
  ], { mat: 'metal', tints: ['#ffffff', '#ffd0d0', '#d0e4ff'] }),
  // 10
  def('rollo_papel', 'Rollo de papel', [0.12, 0.11, 0.12], [
    cyl(C.papel, 0, 0.055, 0, 0.058, 0.058, 0.11, 14),
    cyl(C.beige, 0, 0.056, 0, 0.022, 0.022, 0.112, 8),
  ], { mat: 'carton' }),
  // 11
  def('muneca', 'Muñeca de porcelana', [0.24, 0.42, 0.2], [
    cone(C.rosa, 0, 0.13, 0, 0.11, 0.26, 12),
    sph(C.blanco, 0, 0.3, 0, 0.065),
    sph(C.amarillo, 0, 0.33, -0.015, 0.07, [1, 0.8, 1]),
    cap(C.blanco, 0.07, 0.2, 0, 0.018, 0.07, [0, 0, 0.5]),
    cap(C.blanco, -0.07, 0.2, 0, 0.018, 0.07, [0, 0, -0.5]),
    box(C.rojoOsc, 0, 0.28, 0.064, 0.025, 0.01, 0.005),
  ], { mat: 'ceramica', tints: TINTES_SUAVES }),
  // 12
  def('gato_peluche', 'Gato de peluche', [0.36, 0.38, 0.48], [
    sph(C.naranja, 0, 0.14, -0.04, 0.15, [1, 0.9, 1.3]),
    sph(C.naranja, 0, 0.27, 0.13, 0.11),
    cone(C.naranja, -0.06, 0.37, 0.13, 0.04, 0.08, 6),
    cone(C.naranja, 0.06, 0.37, 0.13, 0.04, 0.08, 6),
    sph(C.rosa, 0, 0.25, 0.235, 0.02),
    cap(C.naranja, 0, 0.2, -0.24, 0.03, 0.16, [-0.7, 0, 0]),
  ], { mat: 'tela', tints: ['#ffffff', '#d9d9d9', '#ffe0b0', '#c8b0ff'] }),
  // 13
  def('maleta', 'Maleta vieja', [0.72, 0.5, 0.24], [
    rbox(C.marron, 0, 0.23, 0, 0.7, 0.46, 0.22, 0.04),
    box(C.beige, -0.2, 0.23, 0, 0.05, 0.465, 0.225),
    box(C.beige, 0.2, 0.23, 0, 0.05, 0.465, 0.225),
    tor(C.negro, 0, 0.48, 0, 0.06, 0.012, [0, 0, 0], Math.PI),
  ], { mat: 'tela', tints: ['#ffffff', '#c0d0ff', '#ffd0d0', '#d0ffd8'] }),
  // 14
  def('bolsa_agua', 'Bolsa de agua caliente', [0.3, 0.07, 0.44], [
    rbox(C.rojo, 0, 0.035, -0.03, 0.28, 0.06, 0.34, 0.03),
    cyl(C.rojo, 0, 0.035, 0.17, 0.035, 0.035, 0.08, 10, [H, 0, 0]),
    cyl(C.negro, 0, 0.035, 0.21, 0.04, 0.04, 0.02, 10, [H, 0, 0]),
  ], { mat: 'plastico', tints: ['#ffffff', '#ffd0f0', '#d0e8ff'] }),
  // 15
  def('sofa', 'Sofá', [2.0, 0.9, 0.9], [
    rbox(C.verde, 0, 0.25, 0.05, 1.8, 0.3, 0.8, 0.06),
    rbox(C.verde, 0, 0.6, -0.33, 1.9, 0.6, 0.24, 0.08),
    rbox(C.verdeOsc, -0.9, 0.38, 0.03, 0.2, 0.56, 0.84, 0.08),
    rbox(C.verdeOsc, 0.9, 0.38, 0.03, 0.2, 0.56, 0.84, 0.08),
    rbox(C.menta, -0.4, 0.45, 0.08, 0.78, 0.14, 0.66, 0.06),
    rbox(C.menta, 0.4, 0.45, 0.08, 0.78, 0.14, 0.66, 0.06),
    rbox(C.menta, -0.4, 0.68, -0.17, 0.76, 0.36, 0.12, 0.06, [-0.12, 0, 0]),
    rbox(C.menta, 0.4, 0.68, -0.17, 0.76, 0.36, 0.12, 0.06, [-0.12, 0, 0]),
    ...[-0.6, -0.2, 0.2, 0.6].map((x) => sph(C.verdeOsc, x, 0.7, -0.105, 0.018, [1, 1, 0.5])),
    ...legs(C.maderaOsc, 1.9, 0.8, 0.1, 0.06),
  ], { mat: 'tela', tints: ['#ffffff', '#ffc0c0', '#c0d4ff', '#ffe6a0'] }),
  // 16
  def('sillon', 'Sillón', [1.0, 1.0, 0.9], [
    rbox(C.rosa, 0, 0.25, 0.05, 0.8, 0.3, 0.8, 0.06),
    rbox(C.rosa, 0, 0.66, -0.34, 0.9, 0.7, 0.22, 0.08),
    rbox(C.rojo, -0.42, 0.4, 0.02, 0.16, 0.5, 0.84, 0.07),
    rbox(C.rojo, 0.42, 0.4, 0.02, 0.16, 0.5, 0.84, 0.07),
    rbox(C.rosaClaro, 0, 0.45, 0.08, 0.66, 0.12, 0.66, 0.05),
    rbox(C.rosaClaro, 0, 0.72, -0.19, 0.64, 0.4, 0.11, 0.05, [-0.12, 0, 0]),
    sph(C.rojo, 0, 0.74, -0.125, 0.02, [1, 1, 0.5]),
    ...legs(C.maderaOsc, 0.9, 0.8, 0.1, 0.06),
  ], { mat: 'tela', tints: ['#ffffff', '#c0f0ff', '#e0c0ff'] }),
  // 17
  def('mesa_centro', 'Mesa baja', [1.1, 0.45, 0.62], [
    rbox(C.madera, 0, 0.41, 0, 1.1, 0.07, 0.62, 0.025),
    rbox(C.maderaOsc, 0, 0.12, 0, 0.95, 0.03, 0.5, 0.01),
    ...legs(C.maderaOsc, 1.1, 0.62, 0.4, 0.06, 0.07),
  ], { mat: 'madera' }),
  // 18
  def('mesa_comedor', 'Mesa de comedor', [1.8, 0.78, 1.0], [
    rbox(C.madera, 0, 0.75, 0, 1.8, 0.06, 1.0, 0.025),
    ...legs(C.maderaOsc, 1.8, 1.0, 0.74, 0.08, 0.1),
    box(C.maderaOsc, 0, 0.67, 0.4, 1.5, 0.1, 0.03), box(C.maderaOsc, 0, 0.67, -0.4, 1.5, 0.1, 0.03),
    box(C.maderaOsc, 0.8, 0.67, 0, 0.03, 0.1, 0.7), box(C.maderaOsc, -0.8, 0.67, 0, 0.03, 0.1, 0.7),
  ], { mat: 'madera', hit: [[0, 0.75, 0, 0.9, 0.03, 0.5], [-0.8, 0.37, -0.4, 0.04, 0.37, 0.04], [0.8, 0.37, -0.4, 0.04, 0.37, 0.04], [-0.8, 0.37, 0.4, 0.04, 0.37, 0.04], [0.8, 0.37, 0.4, 0.04, 0.37, 0.04]] }),
  // 19
  def('silla', 'Silla', [0.46, 0.98, 0.46], [
    rbox(C.madera, 0, 0.45, 0, 0.46, 0.05, 0.46, 0.02),
    ...legs(C.maderaOsc, 0.46, 0.46, 0.44, 0.045, 0.04),
    box(C.maderaOsc, -0.19, 0.72, -0.2, 0.045, 0.52, 0.045),
    box(C.maderaOsc, 0.19, 0.72, -0.2, 0.045, 0.52, 0.045),
    rbox(C.madera, 0, 0.86, -0.2, 0.42, 0.18, 0.04, 0.015),
    rbox(C.rojo, 0, 0.485, 0.01, 0.38, 0.03, 0.38, 0.012),
    ...[-0.08, 0, 0.08].map((x) => box(C.maderaOsc, x, 0.64, -0.2, 0.035, 0.26, 0.025)),
    box(C.maderaOsc, 0, 0.14, -0.19, 0.34, 0.03, 0.03), box(C.maderaOsc, 0, 0.14, 0.19, 0.34, 0.03, 0.03),
  ], { mat: 'madera', tints: ['#ffffff', '#ffe0b0', '#d0e0ff'] }),
  // 20
  def('estanteria', 'Estantería', [1.0, 2.0, 0.36], [
    box(C.maderaOsc, -0.48, 1.0, 0, 0.04, 2.0, 0.36),
    box(C.maderaOsc, 0.48, 1.0, 0, 0.04, 2.0, 0.36),
    box(C.madera, 0, 1.0, -0.165, 0.92, 2.0, 0.03),
    ...[0.03, 0.5, 1.0, 1.5, 1.98].map((y) => box(C.madera, 0, y, 0, 0.92, 0.04, 0.34)),
    box(C.maderaOsc, 0, 0.06, 0.16, 0.92, 0.12, 0.03),
    box(C.maderaOsc, 0, 1.94, 0.165, 1.0, 0.08, 0.03),
  ], { mat: 'madera', hit: [[-0.48, 1, 0, 0.02, 1, 0.18], [0.48, 1, 0, 0.02, 1, 0.18], [0, 1, -0.165, 0.46, 1, 0.015], ...[0.03, 0.5, 1.0, 1.5, 1.98].map((y) => [0, y, 0, 0.46, 0.02, 0.17])] }),
  // 21
  def('libro', 'Libro', [0.06, 0.25, 0.18], [
    box(C.blanco, 0, 0.125, 0, 0.055, 0.25, 0.18),
    box(C.papel, 0, 0.125, 0.004, 0.045, 0.235, 0.175),
    box(C.oro, 0.0, 0.2, 0.0, 0.057, 0.02, 0.182),
  ], { mat: 'carton', tints: TINTES_VIVOS }),
  // 22
  def('libros_pila', 'Pila de libros', [0.3, 0.24, 0.22], [
    box(C.rojo, 0, 0.03, 0, 0.28, 0.06, 0.21),
    box(C.azul, 0.01, 0.09, 0, 0.26, 0.06, 0.2, [0, 0.12, 0]),
    box(C.verde, -0.01, 0.15, 0, 0.27, 0.06, 0.2, [0, -0.08, 0]),
    box(C.amarillo, 0, 0.21, 0, 0.24, 0.06, 0.18, [0, 0.2, 0]),
  ], { mat: 'carton' }),
  // 23
  def('tele', 'Televisor antiguo', [0.62, 0.62, 0.48], [
    rbox(C.maderaOsc, 0, 0.24, 0, 0.62, 0.46, 0.46, 0.06),
    { ...rbox('#4d6378', -0.06, 0.25, 0.22, 0.42, 0.34, 0.04, 0.05), g: 0.1, e: 0.12 },
    rbox(C.negro, -0.06, 0.25, 0.214, 0.46, 0.38, 0.03, 0.04),
    ...[-0.12, -0.04, 0.04].map((x) => box(C.negro, 0.23 + x * 0.3, 0.08, 0.232, 0.02, 0.05, 0.01)),
    cyl(C.oro, 0.23, 0.32, 0.23, 0.03, 0.03, 0.03, 10, [H, 0, 0]),
    cyl(C.oro, 0.23, 0.2, 0.23, 0.03, 0.03, 0.03, 10, [H, 0, 0]),
    cyl(C.gris, -0.08, 0.56, 0, 0.008, 0.008, 0.25, 5, [0, 0, 0.5]),
    cyl(C.gris, 0.08, 0.56, 0, 0.008, 0.008, 0.25, 5, [0, 0, -0.5]),
  ], { mat: 'plastico' }),
  // 24
  def('nevera', 'Nevera', [0.72, 1.8, 0.7], [
    rbox(C.celeste, 0, 0.9, 0, 0.72, 1.8, 0.7, 0.1),
    box(C.grisOsc, 0, 1.2, 0.351, 0.68, 0.02, 0.01),
    rbox(C.metal, 0.27, 1.45, 0.37, 0.04, 0.3, 0.04, 0.015),
    rbox(C.metal, 0.27, 0.85, 0.37, 0.04, 0.4, 0.04, 0.015),
    sph(C.rojo, -0.15, 1.5, 0.355, 0.03, [1, 1, 0.4]),
    sph(C.amarillo, -0.05, 1.38, 0.355, 0.025, [1, 1, 0.4]), sph(C.verde, -0.2, 0.9, 0.355, 0.028, [1, 1, 0.4]),
    rbox(C.blanco, -0.12, 1.0, 0.352, 0.14, 0.18, 0.006, 0.003),
    box(C.grisOsc, 0, 0.07, 0.346, 0.6, 0.06, 0.01),
    sph(C.amarillo, -0.05, 1.42, 0.355, 0.025, [1, 1, 0.4]),
  ], { mat: 'metal', unique: true }),
  // 25
  def('horno', 'Cocina de gas', [0.7, 0.92, 0.62], [
    rbox(C.blanco, 0, 0.44, 0, 0.7, 0.88, 0.62, 0.04),
    box(C.negro, 0, 0.9, 0, 0.66, 0.02, 0.58),
    ...[[-0.16, -0.14], [0.16, -0.14], [-0.16, 0.14], [0.16, 0.14]].map(([x, z]) => cyl(C.grisOsc, x, 0.915, z, 0.07, 0.07, 0.02, 10)),
    rbox(C.grisOsc, 0, 0.42, 0.31, 0.5, 0.36, 0.02, 0.02),
    { ...rbox('#2b3340', 0, 0.42, 0.318, 0.36, 0.2, 0.01, 0.01), g: 0.08 },
    ...[-0.22, 0.22].map((x) => cyl(C.negro, x, 0.915, 0, 0.012, 0.012, 0.02, 6)),
    box(C.metal, 0, 0.66, 0.33, 0.45, 0.025, 0.03),
    ...[-0.24, -0.08, 0.08, 0.24].map((x) => cyl(C.negro, x, 0.8, 0.32, 0.025, 0.025, 0.03, 8, [H, 0, 0])),
  ], { mat: 'metal' }),
  // 26
  def('olla', 'Olla', [0.42, 0.25, 0.3], [
    cyl(C.rojo, 0, 0.1, 0, 0.14, 0.13, 0.2, 14),
    cyl(C.rojo, 0, 0.21, 0, 0.145, 0.145, 0.02, 14),
    sph(C.negro, 0, 0.235, 0, 0.025),
    box(C.negro, 0.17, 0.16, 0, 0.07, 0.025, 0.04),
    box(C.negro, -0.17, 0.16, 0, 0.07, 0.025, 0.04),
  ], { mat: 'metal', tints: ['#ffffff', '#b0d0ff', '#c0ffc0', '#ffe080'] }),
  // 27
  def('sarten', 'Sartén', [0.5, 0.07, 0.28], [
    cyl(C.negro, -0.08, 0.03, 0, 0.14, 0.12, 0.05, 16),
    cyl(C.grisOsc, -0.08, 0.056, 0, 0.12, 0.12, 0.005, 16),
    rbox(C.maderaOsc, 0.17, 0.045, 0, 0.18, 0.03, 0.035, 0.012),
  ], { mat: 'metal' }),
  // 28
  def('jarron', 'Jarrón con flores', [0.26, 0.55, 0.26], [
    sph(C.azul, 0, 0.12, 0, 0.1, [1, 1.2, 1]),
    cyl(C.azul, 0, 0.25, 0, 0.05, 0.04, 0.08, 10),
    cyl(C.verdeOsc, 0, 0.36, 0, 0.006, 0.006, 0.2, 4),
    sph(C.rojo, 0, 0.47, 0, 0.045),
    sph(C.amarillo, 0.07, 0.43, 0.02, 0.04),
    sph(C.rosa, -0.06, 0.44, -0.03, 0.04),
  ], { mat: 'cristal', tints: TINTES_SUAVES }),
  // 29
  def('radio', 'Radio antigua', [0.42, 0.3, 0.2], [
    rbox(C.madera, 0, 0.14, 0, 0.42, 0.28, 0.2, 0.06),
    rbox(C.crema, -0.07, 0.15, 0.095, 0.22, 0.18, 0.02, 0.03),
    cyl(C.oro, 0.13, 0.19, 0.1, 0.03, 0.03, 0.03, 10, [H, 0, 0]),
    cyl(C.oro, 0.13, 0.09, 0.1, 0.025, 0.025, 0.03, 10, [H, 0, 0]),
  ], { mat: 'madera' }),
  // 30
  def('maquina_coser', 'Máquina de coser', [0.48, 0.36, 0.22], [
    rbox(C.negro, 0, 0.03, 0, 0.46, 0.06, 0.22, 0.02),
    rbox(C.negro, 0.15, 0.18, 0, 0.1, 0.28, 0.12, 0.03),
    rbox(C.negro, -0.02, 0.29, 0, 0.42, 0.09, 0.12, 0.04),
    rbox(C.negro, -0.19, 0.17, 0, 0.07, 0.17, 0.1, 0.02),
    cyl(C.oro, 0.22, 0.27, 0, 0.05, 0.05, 0.03, 12, [0, 0, H]),
    box(C.oro, -0.02, 0.29, 0.062, 0.3, 0.02, 0.005),
  ], { mat: 'metal' }),
  // 31
  def('ovillo', 'Ovillo de lana', [0.14, 0.13, 0.14], [
    sph(C.rojo, 0, 0.065, 0, 0.065),
    tor(C.rojoOsc, 0, 0.065, 0, 0.06, 0.008, [0.4, 0, 0]),
    tor(C.rojoOsc, 0, 0.065, 0, 0.06, 0.008, [1.4, 0.6, 0]),
  ], { mat: 'tela', tints: TINTES_VIVOS }),
  // 32
  def('mecedora', 'Mecedora', [0.62, 1.05, 0.95], [
    box(C.maderaOsc, -0.27, 0.04, 0, 0.05, 0.05, 0.9, [0.0, 0, 0]),
    box(C.maderaOsc, 0.27, 0.04, 0, 0.05, 0.05, 0.9, [0.0, 0, 0]),
    ...legs(C.madera, 0.58, 0.5, 0.42, 0.045, 0.04).map((l) => ({ ...l, p: [l.p[0], l.p[1] + 0.04, l.p[2]] })),
    rbox(C.madera, 0, 0.48, 0, 0.56, 0.05, 0.52, 0.02),
    rbox(C.madera, 0, 0.8, -0.27, 0.56, 0.6, 0.05, 0.02, [-0.15, 0, 0]),
    rbox(C.crema, 0, 0.52, 0.0, 0.48, 0.05, 0.46, 0.02),
  ], { mat: 'madera' }),
  // 33
  def('cama', 'Cama', [1.5, 1.05, 2.1], [
    rbox(C.maderaOsc, 0, 0.25, 0, 1.5, 0.2, 2.0, 0.04),
    rbox(C.blanco, 0, 0.42, 0.02, 1.42, 0.16, 1.94, 0.06),
    rbox(C.azul, 0, 0.5, 0.25, 1.46, 0.04, 1.45, 0.02),
    rbox(C.blanco, -0.35, 0.55, -0.78, 0.55, 0.13, 0.32, 0.06),
    rbox(C.blanco, 0.35, 0.55, -0.78, 0.55, 0.13, 0.32, 0.06),
    rbox(C.madera, 0, 0.6, -1.02, 1.5, 0.9, 0.08, 0.04),
    rbox(C.blanco, 0, 0.52, -0.45, 1.46, 0.05, 0.14, 0.02),
    rbox(C.maderaClara, 0, 0.72, -0.975, 1.1, 0.4, 0.02, 0.02),
    ...[-0.71, 0.71].map((x) => cyl(C.maderaOsc, x, 0.52, -1.02, 0.045, 0.045, 0.98, 10)),
    ...[-0.71, 0.71].map((x) => sph(C.oro, x, 1.0, -1.02, 0.045)),
    ...legs(C.maderaOsc, 1.5, 2.0, 0.15, 0.08, 0.06),
  ], { mat: 'tela', unique: true }),
  // 34
  def('mesilla', 'Mesilla de noche', [0.46, 0.56, 0.4], [
    rbox(C.madera, 0, 0.3, 0, 0.46, 0.46, 0.4, 0.03),
    box(C.maderaClara, 0, 0.36, 0.2, 0.38, 0.14, 0.01),
    sph(C.oro, 0, 0.36, 0.21, 0.02),
    ...legs(C.maderaOsc, 0.44, 0.38, 0.08, 0.04, 0.04),
  ], { mat: 'madera' }),
  // 35
  def('comoda', 'Cómoda', [1.1, 0.92, 0.5], [
    rbox(C.madera, 0, 0.48, 0, 1.1, 0.84, 0.5, 0.03),
    ...[0.24, 0.48, 0.72].map((y) => box(C.maderaClara, 0, y, 0.25, 1.0, 0.2, 0.01)),
    ...[0.24, 0.48, 0.72].map((y) => sph(C.oro, 0, y, 0.26, 0.025)),
    ...legs(C.maderaOsc, 1.06, 0.46, 0.08, 0.05, 0.04),
  ], { mat: 'madera' }),
  // 36
  def('armario', 'Armario', [1.2, 2.1, 0.62], [
    rbox(C.maderaOsc, 0, 1.03, 0, 1.2, 2.0, 0.62, 0.04),
    box(C.madera, -0.29, 1.03, 0.31, 0.56, 1.8, 0.01),
    box(C.madera, 0.29, 1.03, 0.31, 0.56, 1.8, 0.01),
    rbox(C.madera, 0, 2.06, 0, 1.26, 0.08, 0.66, 0.02),
    sph(C.oro, -0.05, 1.05, 0.32, 0.025),
    sph(C.oro, 0.05, 1.05, 0.32, 0.025),
    box(C.maderaOsc, 0, 0.04, 0.02, 1.16, 0.08, 0.6),
    ...[-0.29, 0.29].flatMap((x) => [rbox(C.maderaClara, x, 1.48, 0.318, 0.4, 0.62, 0.008, 0.01), rbox(C.maderaClara, x, 0.62, 0.318, 0.4, 0.62, 0.008, 0.01)]),
  ], { mat: 'madera', unique: true }),
  // 37
  def('lavadora', 'Lavadora', [0.6, 0.86, 0.6], [
    rbox(C.blanco, 0, 0.43, 0, 0.6, 0.86, 0.6, 0.05),
    cyl(C.grisOsc, 0, 0.4, 0.3, 0.19, 0.19, 0.02, 20, [H, 0, 0]),
    cyl(C.celeste, 0, 0.4, 0.31, 0.15, 0.15, 0.02, 20, [H, 0, 0]),
    box(C.grisOsc, 0, 0.76, 0.3, 0.5, 0.1, 0.01),
    cyl(C.rojo, 0.18, 0.76, 0.31, 0.03, 0.03, 0.02, 10, [H, 0, 0]),
    tor(C.metal, 0, 0.4, 0.315, 0.17, 0.02),
    { ...cyl(C.celeste, 0, 0.4, 0.312, 0.12, 0.12, 0.01, 16, [H, 0, 0]), g: 0.08 },
    ...[-0.18, -0.1].map((x) => sph(C.blanco, x, 0.76, 0.305, 0.015)),
    box(C.grisOsc, 0, 0.03, 0.29, 0.5, 0.04, 0.01),
  ], { mat: 'metal' }),
  // 38
  def('inodoro', 'Inodoro', [0.42, 0.8, 0.68], [
    rbox(C.blanco, 0, 0.62, -0.25, 0.42, 0.36, 0.16, 0.04),
    cyl(C.blanco, 0, 0.2, 0.05, 0.14, 0.12, 0.4, 14),
    sph(C.blanco, 0, 0.38, 0.08, 0.2, [1, 0.35, 1.25]),
    cyl(C.celeste, 0, 0.42, 0.08, 0.18, 0.2, 0.03, 16),
    box(C.metal, 0.12, 0.76, -0.25, 0.06, 0.02, 0.03),
  ], { mat: 'ceramica' }),
  // 39
  def('lavabo', 'Lavabo', [0.58, 0.97, 0.46], [
    cyl(C.blanco, 0, 0.35, -0.06, 0.08, 0.1, 0.7, 12),
    rbox(C.blanco, 0, 0.8, 0, 0.58, 0.14, 0.46, 0.05),
    cyl(C.celeste, 0, 0.875, 0.03, 0.17, 0.17, 0.01, 16),
    cyl(C.metal, 0, 0.9, -0.17, 0.02, 0.02, 0.1, 8),
    box(C.metal, 0, 0.95, -0.12, 0.03, 0.03, 0.1),
  ], { mat: 'ceramica' }),
  // 40
  def('banera', 'Bañera', [1.7, 0.62, 0.78], [
    rbox(C.blanco, 0, 0.32, 0, 1.7, 0.5, 0.78, 0.15),
    rbox(C.celeste, 0, 0.47, 0, 1.5, 0.22, 0.6, 0.1),
    ...[[-0.7, -0.28], [0.7, -0.28], [-0.7, 0.28], [0.7, 0.28]].map(([x, z]) => sph(C.oro, x, 0.05, z, 0.06)),
    cyl(C.metal, -0.8, 0.62, 0, 0.02, 0.02, 0.2, 8),
  ], { mat: 'ceramica', unique: true }),
  // 41
  def('cubo', 'Cubo', [0.32, 0.4, 0.32], [
    cyl(C.azul, 0, 0.15, 0, 0.15, 0.12, 0.3, 14),
    tor(C.grisOsc, 0, 0.3, 0, 0.14, 0.008, [0, 0, 0], Math.PI),
  ], { mat: 'plastico', tints: TINTES_VIVOS }),
  // 42
  def('regadera', 'Regadera', [0.5, 0.32, 0.2], [
    cyl(C.verde, 0, 0.12, 0, 0.1, 0.1, 0.24, 12),
    cyl(C.verde, 0.17, 0.2, 0, 0.015, 0.025, 0.24, 8, [0, 0, -1.0]),
    cyl(C.verdeOsc, 0.26, 0.27, 0, 0.04, 0.02, 0.03, 8, [0, 0, -1.0]),
    tor(C.verde, -0.04, 0.24, 0, 0.08, 0.015, [0, 0, 0], Math.PI),
  ], { mat: 'metal', tints: TINTES_VIVOS }),
  // 43
  def('caja_carton', 'Caja de cartón', [0.52, 0.42, 0.42], [
    box('#d9a066', 0, 0.21, 0, 0.52, 0.42, 0.42),
    box('#c48a4f', 0, 0.42, 0, 0.53, 0.01, 0.1),
    box('#f2e6c9', 0.1, 0.25, 0.211, 0.18, 0.1, 0.005),
  ], { mat: 'carton' }),
  // 44
  def('baul', 'Baúl', [0.92, 0.6, 0.52], [
    rbox(C.marron, 0, 0.22, 0, 0.9, 0.44, 0.5, 0.03),
    cyl(C.marron, 0, 0.44, 0, 0.25, 0.25, 0.9, 12, [0, 0, H]),
    box(C.oro, -0.3, 0.3, 0, 0.05, 0.6, 0.52),
    box(C.oro, 0.3, 0.3, 0, 0.05, 0.6, 0.52),
    box(C.oro, 0, 0.42, 0.255, 0.08, 0.1, 0.02),
  ], { mat: 'madera', hit: [[0, 0.3, 0, 0.46, 0.3, 0.26]] }),
  // 45
  def('caballito', 'Caballito balancín', [0.95, 0.85, 0.32], [
    box(C.rojo, 0, 0.04, -0.1, 0.9, 0.05, 0.05),
    box(C.rojo, 0, 0.04, 0.1, 0.9, 0.05, 0.05),
    sph(C.blanco, 0, 0.45, 0, 0.17, [1.6, 0.9, 0.9]),
    ...legs(C.blanco, 0.5, 0.24, 0.3, 0.05, 0.03).map((l) => ({ ...l, p: [l.p[0], l.p[1] + 0.06, l.p[2]] })),
    cap(C.blanco, 0.28, 0.62, 0, 0.07, 0.16, [0, 0, -0.6]),
    sph(C.blanco, 0.38, 0.74, 0, 0.09, [1.4, 0.9, 0.85]),
    box(C.amarillo, 0.24, 0.69, 0, 0.18, 0.06, 0.04, [0, 0, -0.6]),
    rbox(C.rojo, -0.02, 0.6, 0, 0.26, 0.04, 0.24, 0.02),
  ], { mat: 'madera', tints: ['#ffffff', '#ffe8c0', '#e0d0ff'] }),
  // 46
  def('perchero', 'Perchero', [0.55, 1.85, 0.55], [
    cyl(C.maderaOsc, 0, 0.92, 0, 0.03, 0.035, 1.8, 8),
    cyl(C.maderaOsc, 0, 0.03, 0, 0.22, 0.25, 0.05, 12),
    cap(C.maderaOsc, 0.12, 1.72, 0, 0.018, 0.14, [0, 0, -0.8]),
    cap(C.maderaOsc, -0.12, 1.72, 0, 0.018, 0.14, [0, 0, 0.8]),
    rbox(C.rojo, 0.12, 1.35, 0.04, 0.32, 0.55, 0.14, 0.06),
    sph(C.amarillo, -0.15, 1.6, 0.0, 0.1, [1, 0.6, 1]),
  ], { mat: 'madera' }),
  // 47
  def('paraguero', 'Paragüero', [0.26, 0.85, 0.26], [
    cyl(C.azulOsc, 0, 0.27, 0, 0.12, 0.11, 0.54, 12),
    cyl(C.rojo, 0.03, 0.66, 0, 0.01, 0.01, 0.4, 5, [0, 0, -0.1]),
    tor(C.rojo, 0.07, 0.86, 0, 0.035, 0.01, [0, 0, 0], Math.PI),
    cyl(C.amarillo, -0.03, 0.6, 0.03, 0.04, 0.01, 0.35, 8),
  ], { mat: 'ceramica' }),
  // 48
  def('tabla_planchar', 'Tabla de planchar', [1.25, 0.88, 0.38], [
    rbox(C.celeste, 0, 0.84, 0, 1.2, 0.04, 0.36, 0.1),
    cone(C.celeste, 0.66, 0.84, 0, 0.18, 0.18, 3, [0, 0, -H]),
    box(C.metal, 0, 0.42, 0, 0.04, 0.95, 0.04, [0, 0, 0.6]),
    box(C.metal, 0, 0.42, 0, 0.04, 0.95, 0.04, [0, 0, -0.6]),
  ], { mat: 'metal', hit: [[0, 0.84, 0, 0.62, 0.04, 0.18], [0, 0.42, 0, 0.3, 0.42, 0.03]] }),
  // 49
  def('papelera', 'Papelera', [0.3, 0.34, 0.3], [
    cyl(C.verdeOsc, 0, 0.17, 0, 0.14, 0.11, 0.34, 12),
    sph(C.papel, 0.03, 0.33, 0, 0.06),
  ], { mat: 'plastico', tints: TINTES_VIVOS }),
  // 50
  def('frutero', 'Frutero', [0.34, 0.18, 0.34], [
    cyl(C.blanco, 0, 0.04, 0, 0.16, 0.08, 0.08, 14),
    sph(C.rojo, -0.06, 0.1, 0, 0.05),
    sph(C.naranja, 0.06, 0.1, 0.02, 0.05),
    sph(C.verde, 0, 0.11, -0.06, 0.045),
    cap(C.amarillo, 0.0, 0.14, 0.05, 0.025, 0.12, [0, 0, H]),
  ], { mat: 'ceramica' }),
  // 51
  def('galletero', 'Bote de galletas', [0.22, 0.28, 0.22], [
    cyl(C.crema, 0, 0.12, 0, 0.1, 0.1, 0.24, 14),
    cyl(C.rojo, 0, 0.245, 0, 0.105, 0.105, 0.03, 14),
    sph(C.rojo, 0, 0.27, 0, 0.025),
    cyl(C.marron, 0, 0.12, 0.1, 0.035, 0.035, 0.005, 10, [H, 0, 0]),
  ], { mat: 'ceramica', tints: TINTES_SUAVES }),
  // 52
  def('banco_jardin', 'Banco de jardín', [1.5, 0.88, 0.62], [
    ...[-0.18, -0.06, 0.06, 0.18].map((z) => rbox(C.madera, 0, 0.45, z, 1.5, 0.04, 0.1, 0.015)),
    ...[0.6, 0.75].map((y) => rbox(C.madera, 0, y, -0.27, 1.5, 0.1, 0.04, 0.015)),
    box(C.negro, -0.65, 0.23, 0, 0.06, 0.45, 0.5),
    box(C.negro, 0.65, 0.23, 0, 0.06, 0.45, 0.5),
    box(C.negro, -0.65, 0.65, -0.28, 0.06, 0.45, 0.05),
    box(C.negro, 0.65, 0.65, -0.28, 0.06, 0.45, 0.05),
  ], { mat: 'madera' }),
  // 53
  def('carretilla', 'Carretilla', [0.72, 0.62, 1.35], [
    rbox(C.rojo, 0, 0.45, -0.1, 0.66, 0.3, 0.8, 0.08),
    cyl(C.negro, 0, 0.17, 0.45, 0.17, 0.17, 0.08, 14, [0, 0, H]),
    cyl(C.metal, 0, 0.17, 0.45, 0.05, 0.05, 0.1, 8, [0, 0, H]),
    box(C.grisOsc, -0.26, 0.35, -0.3, 0.04, 0.04, 1.1, [-0.15, 0, 0]),
    box(C.grisOsc, 0.26, 0.35, -0.3, 0.04, 0.04, 1.1, [-0.15, 0, 0]),
    box(C.grisOsc, -0.22, 0.15, -0.4, 0.04, 0.3, 0.04),
    box(C.grisOsc, 0.22, 0.15, -0.4, 0.04, 0.3, 0.04),
  ], { mat: 'metal', tints: ['#ffffff', '#a0d0ff', '#b0ffb0'] }),
  // 54
  def('pajarera', 'Casita de pájaros', [0.34, 0.42, 0.3], [
    box(C.amarillo, 0, 0.14, 0, 0.26, 0.28, 0.26),
    box(C.rojo, -0.08, 0.33, 0, 0.2, 0.025, 0.32, [0, 0, 0.7]),
    box(C.rojo, 0.08, 0.33, 0, 0.2, 0.025, 0.32, [0, 0, -0.7]),
    cyl(C.negro, 0, 0.17, 0.13, 0.04, 0.04, 0.01, 10, [H, 0, 0]),
    cyl(C.maderaOsc, 0, 0.08, 0.16, 0.01, 0.01, 0.07, 5, [H, 0, 0]),
  ], { mat: 'madera', tints: ['#ffffff', '#c0f0ff', '#ffc0e0'] }),
  // 55
  def('zapatillas', 'Zapatillas de estar en casa', [0.26, 0.09, 0.3], [
    rbox(C.rosa, -0.065, 0.04, 0, 0.11, 0.07, 0.28, 0.035),
    rbox(C.rosa, 0.065, 0.04, 0.02, 0.11, 0.07, 0.28, 0.035),
    sph(C.blanco, -0.065, 0.08, 0.1, 0.035),
    sph(C.blanco, 0.065, 0.08, 0.12, 0.035),
  ], { mat: 'tela', tints: TINTES_SUAVES }),
  // 56
  def('maniqui', 'Maniquí de costura', [0.45, 1.6, 0.4], [
    cyl(C.maderaOsc, 0, 0.04, 0, 0.18, 0.2, 0.06, 3),
    cyl(C.maderaOsc, 0, 0.5, 0, 0.02, 0.02, 0.9, 6),
    sph(C.beige, 0, 1.18, 0, 0.19, [1, 1.5, 0.8]),
    cyl(C.maderaOsc, 0, 1.52, 0, 0.04, 0.05, 0.08, 8),
    cone(C.rosa, 0, 0.92, 0, 0.22, 0.35, 12),
  ], { mat: 'tela' }),
  // 57
  def('piano', 'Piano', [1.5, 1.43, 0.62], [
    rbox(C.negro, 0, 0.75, -0.12, 1.5, 1.1, 0.38, 0.04),
    rbox(C.negro, 0, 0.7, 0.12, 1.5, 0.08, 0.38, 0.02),
    box(C.blanco, 0, 0.75, 0.18, 1.3, 0.03, 0.18),
    ...Array.from({ length: 9 }, (_, i) => box(C.negro, -0.56 + i * 0.14, 0.775, 0.14, 0.05, 0.02, 0.1)),
    box(C.negro, -0.68, 0.35, 0.2, 0.08, 0.7, 0.08),
    box(C.negro, 0.68, 0.35, 0.2, 0.08, 0.7, 0.08),
    rbox(C.negro, 0, 1.3, -0.12, 1.54, 0.05, 0.4, 0.02),
    cyl(C.oro, 0.4, 1.38, -0.12, 0.05, 0.05, 0.1, 8),
  ], { mat: 'madera', unique: true }),
  // 58
  def('cafetera', 'Cafetera', [0.16, 0.24, 0.14], [
    cyl(C.metal, 0, 0.05, 0, 0.055, 0.065, 0.1, 8),
    cyl(C.metal, 0, 0.15, 0, 0.065, 0.05, 0.1, 8),
    cone(C.negro, 0, 0.215, 0, 0.03, 0.03, 8),
    box(C.negro, -0.08, 0.13, 0, 0.03, 0.1, 0.02),
    cone(C.metal, 0.06, 0.18, 0, 0.02, 0.05, 6, [0, 0, -0.8]),
  ], { mat: 'metal' }),
  // 59
  def('botella_leche', 'Botella de leche', [0.1, 0.3, 0.1], [
    cyl(C.blanco, 0, 0.1, 0, 0.045, 0.045, 0.2, 12),
    cyl(C.blanco, 0, 0.24, 0, 0.025, 0.045, 0.08, 12),
    cyl(C.azul, 0, 0.285, 0, 0.027, 0.027, 0.03, 10),
    cyl(C.azul, 0, 0.1, 0, 0.046, 0.046, 0.06, 12),
  ], { mat: 'cristal' }),
  // 60
  def('tarro', 'Tarro de mermelada', [0.14, 0.18, 0.14], [
    cyl(C.rojoOsc, 0, 0.07, 0, 0.065, 0.065, 0.14, 12),
    cyl(C.blanco, 0, 0.155, 0, 0.068, 0.068, 0.03, 12),
    cyl(C.rojo, 0, 0.17, 0, 0.04, 0.07, 0.02, 12),
  ], { mat: 'cristal', tints: ['#ffffff', '#ffb000', '#9b6bf2', '#ff8040'] }),
  // 61
  def('cesta_mimbre', 'Cesta de mimbre', [0.46, 0.4, 0.32], [
    rbox(C.maderaClara, 0, 0.12, 0, 0.44, 0.24, 0.3, 0.05),
    box(C.rojo, 0, 0.245, 0, 0.42, 0.015, 0.28),
    tor(C.maderaClara, 0, 0.24, 0, 0.17, 0.015, [0, 0, 0], Math.PI),
  ], { mat: 'madera' }),
  // 62
  def('patito', 'Patito de goma', [0.16, 0.15, 0.13], [
    sph(C.amarillo, 0, 0.045, 0, 0.06, [1.3, 0.8, 1]),
    sph(C.amarillo, 0.035, 0.1, 0, 0.04),
    cone(C.naranja, 0.085, 0.095, 0, 0.018, 0.035, 6, [0, 0, -H]),
  ], { mat: 'plastico' }),
  // 63
  def('toalla', 'Toallas dobladas', [0.36, 0.14, 0.26], [
    rbox(C.celeste, 0, 0.035, 0, 0.34, 0.065, 0.24, 0.03),
    rbox(C.rosa, 0, 0.1, 0, 0.32, 0.065, 0.23, 0.03),
  ], { mat: 'tela', tints: TINTES_SUAVES }),
  // 64
  def('bote_champu', 'Bote de champú', [0.09, 0.24, 0.07], [
    rbox(C.morado, 0, 0.09, 0, 0.085, 0.18, 0.06, 0.025),
    cyl(C.blanco, 0, 0.2, 0, 0.022, 0.022, 0.05, 8),
    box(C.blanco, 0, 0.09, 0.031, 0.06, 0.06, 0.003),
  ], { mat: 'plastico', tints: TINTES_VIVOS }),
  // 65
  def('seta_jardin', 'Seta de jardín', [0.42, 0.45, 0.42], [
    cyl(C.blanco, 0, 0.13, 0, 0.07, 0.09, 0.26, 10),
    sph(C.rojo, 0, 0.27, 0, 0.21, [1, 0.6, 1]),
    sph(C.blanco, 0.1, 0.37, 0.08, 0.03),
    sph(C.blanco, -0.09, 0.38, -0.03, 0.035),
    sph(C.blanco, 0.0, 0.4, -0.1, 0.025),
  ], { mat: 'ceramica' }),
  // =====================================================================
  // SUPERMERCADO (del 66 en adelante)
  // =====================================================================
  // 66
  def('lata', 'Lata de conservas', [0.09, 0.12, 0.09], [
    cyl(C.blanco, 0, 0.06, 0, 0.044, 0.044, 0.1, 12),
    cyl(C.metal, 0, 0.113, 0, 0.042, 0.044, 0.014, 12),
    cyl(C.metal, 0, 0.006, 0, 0.044, 0.042, 0.012, 12),
    cyl(C.crema, 0, 0.06, 0, 0.0445, 0.0445, 0.035, 12),
  ], { mat: 'metal', tints: TINTES_VIVOS, maps: ['super'] }),
  // 67
  def('caja_cereales', 'Caja de cereales', [0.22, 0.3, 0.08], [
    box(C.blanco, 0, 0.15, 0, 0.21, 0.3, 0.075),
    box(C.crema, 0, 0.23, 0.039, 0.16, 0.06, 0.004),
    sph(C.naranja, 0, 0.1, 0.039, 0.055, [1, 0.6, 0.12]),
    sph(C.amarillo, 0.025, 0.12, 0.043, 0.022, [1, 1, 0.3]),
  ], { mat: 'carton', tints: TINTES_VIVOS, maps: ['super'] }),
  // 68
  def('botella_agua', 'Botella de agua', [0.09, 0.32, 0.09], [
    cyl(C.celeste, 0, 0.12, 0, 0.042, 0.042, 0.24, 12),
    cyl(C.celeste, 0, 0.27, 0, 0.018, 0.042, 0.06, 12),
    cyl(C.azul, 0, 0.31, 0, 0.02, 0.02, 0.02, 8),
    cyl(C.azul, 0, 0.13, 0, 0.0435, 0.0435, 0.07, 12),
  ], { mat: 'plastico', maps: ['super'] }),
  // 69
  def('garrafa', 'Garrafa de agua', [0.2, 0.34, 0.15], [
    rbox(C.celeste, 0, 0.13, 0, 0.2, 0.26, 0.15, 0.05),
    cyl(C.celeste, 0.04, 0.28, 0, 0.03, 0.05, 0.05, 10),
    cyl(C.azul, 0.04, 0.32, 0, 0.032, 0.032, 0.03, 10),
    tor(C.celeste, -0.04, 0.27, 0, 0.04, 0.012),
    box(C.azul, 0, 0.13, 0.076, 0.14, 0.08, 0.004),
  ], { mat: 'plastico', maps: ['super'] }),
  // 70
  def('brick_leche', 'Brik de leche', [0.09, 0.22, 0.07], [
    box(C.blanco, 0, 0.09, 0, 0.09, 0.18, 0.07),
    box(C.blanco, 0, 0.2, 0, 0.09, 0.03, 0.012),
    box(C.azul, 0, 0.07, 0, 0.092, 0.05, 0.072),
    cyl(C.azul, 0.02, 0.19, 0.015, 0.012, 0.012, 0.015, 8),
  ], { mat: 'carton', tints: ['#ffffff', '#ffe0b0', '#e0f0ff', '#ffd6e6'], maps: ['super'] }),
  // 71
  def('bolsa_patatas', 'Bolsa de patatas fritas', [0.22, 0.3, 0.09], [
    rbox(C.blanco, 0, 0.14, 0, 0.2, 0.24, 0.08, 0.035),
    box(C.blanco, 0, 0.275, 0, 0.21, 0.03, 0.02),
    box(C.blanco, 0, 0.015, 0, 0.21, 0.03, 0.02),
    sph(C.amarillo, 0, 0.13, 0.04, 0.05, [1.2, 1, 0.25]),
  ], { mat: 'plastico', tints: TINTES_VIVOS, maps: ['super'] }),
  // 72
  def('barra_pan', 'Barra de pan', [0.6, 0.08, 0.09], [
    cap(C.maderaClara, 0, 0.04, 0, 0.04, 0.5, [0, 0, H]),
    box(C.crema, -0.12, 0.072, 0, 0.06, 0.01, 0.03, [0, 0.5, 0]),
    box(C.crema, 0, 0.076, 0, 0.06, 0.01, 0.03, [0, 0.5, 0]),
    box(C.crema, 0.12, 0.072, 0, 0.06, 0.01, 0.03, [0, 0.5, 0]),
  ], { mat: 'tela', maps: ['super'] }),
  // 73
  def('sandia', 'Sandía', [0.38, 0.3, 0.3], [
    sph(C.verdeOsc, 0, 0.15, 0, 0.15, [1.25, 1, 1]),
    sph(C.verde, 0, 0.15, 0, 0.152, [1.2, 0.35, 1.02]),
    cyl(C.marron, 0.18, 0.17, 0, 0.008, 0.008, 0.04, 4, [0, 0, H]),
  ], { mat: 'tela', maps: ['super'] }),
  // 74
  def('pina', 'Piña', [0.18, 0.42, 0.18], [
    sph(C.oro, 0, 0.13, 0, 0.085, [1, 1.5, 1]),
    cone(C.verdeOsc, 0, 0.32, 0, 0.06, 0.16, 6),
    cone(C.verde, 0.03, 0.3, 0, 0.03, 0.14, 4, [0, 0, -0.4]),
    cone(C.verde, -0.03, 0.3, 0, 0.03, 0.14, 4, [0, 0, 0.4]),
  ], { mat: 'tela', maps: ['super'] }),
  // 75
  def('caja_manzanas', 'Caja de manzanas', [0.5, 0.34, 0.36], crate(C.rojo, '#9be05a'), { mat: 'madera', maps: ['super'] }),
  // 76
  def('caja_naranjas', 'Caja de naranjas', [0.5, 0.34, 0.36], crate(C.naranja, C.amarillo), { mat: 'madera', maps: ['super'] }),
  // 77
  def('platanos', 'Racimo de plátanos', [0.28, 0.12, 0.18], [
    cap(C.amarillo, 0, 0.035, -0.05, 0.028, 0.2, [0.15, 0, H]),
    cap(C.amarillo, 0, 0.04, 0, 0.03, 0.21, [0, 0, H]),
    cap(C.amarillo, 0, 0.035, 0.05, 0.028, 0.2, [-0.15, 0, H]),
    cyl(C.marron, -0.13, 0.05, 0, 0.012, 0.015, 0.04, 6, [0, 0, H]),
  ], { mat: 'tela', maps: ['super'] }),
  // 78
  def('calabaza', 'Calabaza', [0.42, 0.34, 0.42], [
    sph(C.naranja, 0, 0.15, 0, 0.17, [1.15, 0.85, 1.15]),
    sph(C.naranja, 0.07, 0.15, 0, 0.14, [1, 0.95, 1.2]),
    sph(C.naranja, -0.07, 0.15, 0, 0.14, [1, 0.95, 1.2]),
    cyl(C.verdeOsc, 0, 0.3, 0, 0.02, 0.03, 0.08, 6),
  ], { mat: 'tela', maps: ['super'] }),
  // 79
  def('carrito', 'Carrito de la compra', [0.6, 1.02, 0.95], [
    box(C.metal, 0, 0.45, 0.02, 0.56, 0.02, 0.8),
    box(C.metal, 0.27, 0.68, 0.02, 0.02, 0.46, 0.8),
    box(C.metal, -0.27, 0.68, 0.02, 0.02, 0.46, 0.8),
    box(C.metal, 0, 0.68, 0.41, 0.56, 0.46, 0.02),
    box(C.metal, 0, 0.68, -0.37, 0.56, 0.4, 0.02),
    cyl(C.rojo, 0, 0.97, -0.43, 0.025, 0.025, 0.58, 8, [0, 0, H]),
    box(C.grisOsc, 0.25, 0.25, -0.36, 0.03, 0.44, 0.03), box(C.grisOsc, -0.25, 0.25, -0.36, 0.03, 0.44, 0.03),
    box(C.grisOsc, 0.25, 0.25, 0.36, 0.03, 0.44, 0.03), box(C.grisOsc, -0.25, 0.25, 0.36, 0.03, 0.44, 0.03),
    box(C.metal, 0, 0.12, 0, 0.5, 0.03, 0.76),
    ...[[-0.22, 0.34], [0.22, 0.34], [-0.22, -0.34], [0.22, -0.34]].map(([x, z]) => cyl(C.negro, x, 0.05, z, 0.05, 0.05, 0.04, 10, [0, 0, H])),
    box(C.azul, 0, 0.62, 0.425, 0.3, 0.12, 0.01),
  ], { mat: 'metal', hit: [[0, 0.7, 0.02, 0.3, 0.3, 0.43], [0, 0.23, 0, 0.27, 0.23, 0.4]], maps: ['super'] }),
  // 80
  def('cesta_compra', 'Cesta de la compra', [0.46, 0.3, 0.32], [
    rbox(C.rojo, 0, 0.11, 0, 0.44, 0.22, 0.3, 0.03),
    box(C.rojoOsc, 0, 0.215, 0, 0.4, 0.01, 0.26),
    tor(C.negro, 0, 0.21, 0.08, 0.12, 0.012, [0, 0, 0], Math.PI),
    tor(C.negro, 0, 0.21, -0.08, 0.12, 0.012, [0, 0, 0], Math.PI),
  ], { mat: 'plastico', maps: ['super'] }),
  // 81
  def('paquete_papel', 'Paquete de papel higiénico', [0.38, 0.24, 0.26], [
    ...[[-0.125, -0.065], [0, -0.065], [0.125, -0.065], [-0.125, 0.065], [0, 0.065], [0.125, 0.065]].map(([x, z]) => cyl(C.blanco, x, 0.115, z, 0.062, 0.062, 0.22, 12)),
    box(C.celeste, 0, 0.12, 0, 0.385, 0.08, 0.265),
    box(C.azul, 0, 0.233, 0, 0.1, 0.01, 0.2),
  ], { mat: 'tela', maps: ['super'] }),
  // 82
  def('detergente', 'Botella de detergente', [0.2, 0.34, 0.12], [
    rbox(C.blanco, 0, 0.13, 0, 0.19, 0.26, 0.11, 0.04),
    cyl(C.blanco, 0.05, 0.29, 0, 0.03, 0.03, 0.06, 10),
    tor(C.blanco, -0.045, 0.27, 0, 0.04, 0.014),
    box(C.crema, 0, 0.12, 0.056, 0.13, 0.11, 0.004),
  ], { mat: 'plastico', tints: TINTES_VIVOS, maps: ['super'] }),
  // 83
  def('caja_huevos', 'Caja de huevos', [0.3, 0.08, 0.12], [
    rbox(C.beige, 0, 0.03, 0, 0.3, 0.06, 0.12, 0.015),
    ...[-0.1, 0, 0.1].flatMap((x) => [sph(C.beige, x, 0.06, -0.028, 0.03, [1, 0.6, 1]), sph(C.beige, x, 0.06, 0.028, 0.03, [1, 0.6, 1])]),
  ], { mat: 'carton', maps: ['super'] }),
  // 84
  def('queso', 'Queso', [0.34, 0.14, 0.34], [
    cyl(C.amarillo, 0, 0.07, 0, 0.165, 0.165, 0.12, 20),
    cyl(C.oro, 0, 0.07, 0, 0.17, 0.17, 0.09, 20),
    box(C.rojo, 0, 0.132, 0, 0.12, 0.005, 0.08),
  ], { mat: 'tela', maps: ['super'] }),
  // 85
  def('jamon', 'Pata de jamón', [0.66, 0.2, 0.24], [
    sph(C.rojoOsc, 0.08, 0.1, 0, 0.2, [1.4, 0.48, 0.55]),
    sph(C.marron, 0.08, 0.11, 0, 0.19, [1.42, 0.45, 0.5]),
    cyl(C.maderaOsc, -0.25, 0.09, 0, 0.03, 0.045, 0.16, 8, [0, 0, H]),
    cyl(C.blanco, -0.31, 0.09, 0, 0.022, 0.022, 0.06, 8, [0, 0, H]),
  ], { mat: 'tela', maps: ['super'] }),
  // 86
  def('tarta', 'Tarta de fresa', [0.32, 0.24, 0.32], [
    cyl(C.blanco, 0, 0.01, 0, 0.16, 0.16, 0.02, 20),
    cyl(C.rosaClaro, 0, 0.07, 0, 0.14, 0.14, 0.1, 20),
    cyl(C.crema, 0, 0.155, 0, 0.11, 0.12, 0.07, 20),
    cyl(C.rosa, 0, 0.195, 0, 0.1, 0.11, 0.015, 20),
    ...[0, 1, 2, 3, 4].map((i) => sph(C.rojo, Math.cos(i * 1.257) * 0.07, 0.215, Math.sin(i * 1.257) * 0.07, 0.022)),
  ], { mat: 'tela', unique: true, maps: ['super'] }),
  // 87
  def('rosquilla', 'Rosquilla glaseada', [0.13, 0.05, 0.13], [
    tor(C.maderaClara, 0, 0.022, 0, 0.042, 0.022, [H, 0, 0]),
    tor(C.rosa, 0, 0.032, 0, 0.042, 0.017, [H, 0, 0]),
  ], { mat: 'tela', tints: ['#ffffff', '#c38a5a', '#fff2a8', '#d8b4ff'], maps: ['super'] }),
  // 88
  def('ketchup', 'Bote de kétchup', [0.08, 0.22, 0.06], [
    rbox(C.rojo, 0, 0.08, 0, 0.075, 0.16, 0.055, 0.025),
    cyl(C.blanco, 0, 0.18, 0, 0.022, 0.03, 0.04, 8),
    cyl(C.blanco, 0, 0.21, 0, 0.008, 0.016, 0.02, 6),
    box(C.verde, 0, 0.08, 0.028, 0.05, 0.05, 0.003),
  ], { mat: 'plastico', maps: ['super'] }),
  // 89
  def('senal_suelo', 'Señal de suelo mojado', [0.34, 0.62, 0.3], [
    box(C.amarillo, 0, 0.3, 0.07, 0.32, 0.6, 0.02, [-0.25, 0, 0]),
    box(C.amarillo, 0, 0.3, -0.07, 0.32, 0.6, 0.02, [0.25, 0, 0]),
    sph(C.negro, 0, 0.33, 0.077, 0.05, [1, 1, 0.15], [-0.25, 0, 0]),
    box(C.negro, 0, 0.18, 0.11, 0.2, 0.025, 0.01, [-0.25, 0, 0]),
  ], { mat: 'plastico', maps: ['super'] }),
  // 90
  def('palet', 'Palé', [1.2, 0.14, 1.0], [
    ...[-0.5, -0.25, 0, 0.25, 0.5].map((x) => box(C.maderaClara, x, 0.13, 0, 0.14, 0.022, 1.0)),
    ...[-0.4, 0, 0.4].map((z) => box(C.madera, 0, 0.065, z, 1.2, 0.1, 0.1)),
    ...[-0.5, 0, 0.5].map((x) => box(C.maderaClara, x, 0.008, 0, 0.12, 0.016, 1.0)),
  ], { mat: 'madera', maps: ['super'] }),
  // 91
  def('palet_cajas', 'Palé con cajas', [1.2, 1.12, 1.0], [
    ...[-0.4, 0, 0.4].map((z) => box(C.madera, 0, 0.065, z, 1.2, 0.13, 0.1)),
    box(C.maderaClara, 0, 0.135, 0, 1.2, 0.02, 1.0),
    rbox(C.beige, -0.3, 0.385, -0.25, 0.58, 0.48, 0.48, 0.02),
    rbox(C.beige, 0.3, 0.385, -0.25, 0.58, 0.48, 0.48, 0.02),
    rbox(C.beige, -0.3, 0.385, 0.25, 0.58, 0.48, 0.48, 0.02),
    rbox(C.beige, 0.3, 0.385, 0.25, 0.58, 0.48, 0.48, 0.02),
    rbox(C.crema, -0.3, 0.865, 0, 0.58, 0.48, 0.96, 0.02),
    rbox(C.beige, 0.3, 0.865, 0, 0.58, 0.48, 0.96, 0.02),
    box(C.rojo, 0, 0.62, 0.497, 0.3, 0.06, 0.005),
    box(C.celeste, 0, 1.108, 0, 1.18, 0.01, 0.98),
  ], { mat: 'carton', maps: ['super'] }),
  // 92
  def('extintor', 'Extintor', [0.2, 0.58, 0.18], [
    cyl(C.rojo, 0, 0.24, 0, 0.075, 0.075, 0.46, 12),
    sph(C.rojo, 0, 0.47, 0, 0.075, [1, 0.5, 1]),
    box(C.negro, 0, 0.52, 0, 0.05, 0.06, 0.05),
    box(C.negro, 0.04, 0.55, 0, 0.1, 0.015, 0.03),
    cyl(C.negro, -0.07, 0.36, 0.02, 0.012, 0.012, 0.3, 6, [0.3, 0, 0.2]),
    box(C.blanco, 0, 0.26, 0.074, 0.08, 0.12, 0.004),
  ], { mat: 'metal', maps: ['super', 'jugueteria'] }),
  // 93
  def('maquina_bebidas', 'Máquina de bebidas', [0.92, 1.9, 0.76], [
    rbox(C.rojo, 0, 0.95, 0, 0.92, 1.9, 0.76, 0.05),
    { ...box('#bfe6ff', -0.12, 1.15, 0.382, 0.56, 1.1, 0.01), e: 0.55 },
    ...[0, 1, 2, 3].flatMap((r) => [-0.3, -0.12, 0.06].map((x, i) => cyl(['#4a9df8', '#ffd23f', '#5cc96b'][i], x, 0.72 + r * 0.26, 0.37, 0.03, 0.03, 0.12, 8))),
    box(C.negro, 0.3, 1.2, 0.385, 0.16, 0.3, 0.01),
    box(C.negro, -0.12, 0.3, 0.385, 0.5, 0.14, 0.02),
    box(C.blanco, 0, 1.75, 0.384, 0.8, 0.14, 0.01),
  ], { mat: 'metal', unique: true, maps: ['super'] }),
  // 94
  def('monitor', 'Ordenador', [0.48, 0.42, 0.22], [
    box(C.grisOsc, 0, 0.01, 0, 0.2, 0.02, 0.16),
    box(C.grisOsc, 0, 0.1, -0.03, 0.04, 0.18, 0.03),
    rbox(C.negro, 0, 0.27, 0, 0.48, 0.3, 0.04, 0.015),
    { ...box('#7fb5f5', 0, 0.27, 0.021, 0.43, 0.25, 0.003), e: 0.5 },
  ], { mat: 'plastico', maps: ['super', 'jugueteria'] }),
  // 95
  def('caja_registradora', 'Caja registradora', [0.42, 0.3, 0.4], [
    rbox(C.grisOsc, 0, 0.05, 0, 0.42, 0.1, 0.4, 0.02),
    rbox(C.gris, 0, 0.15, 0.02, 0.38, 0.1, 0.3, 0.03, [-0.25, 0, 0]),
    ...[-0.1, -0.03, 0.04, 0.11].flatMap((x) => [0.06, 0.0].map((z) => box(C.blanco, x, 0.21, z + 0.04, 0.05, 0.02, 0.04))),
    box(C.negro, 0, 0.26, -0.15, 0.2, 0.08, 0.02),
    { ...box('#7fe0c0', 0, 0.26, -0.139, 0.16, 0.05, 0.003), e: 0.5 },
  ], { mat: 'metal', maps: ['super', 'jugueteria'] }),
  // 96
  def('bascula', 'Báscula', [0.32, 0.34, 0.3], [
    rbox(C.blanco, 0, 0.05, 0, 0.32, 0.1, 0.3, 0.03),
    cyl(C.metal, 0, 0.115, 0.03, 0.12, 0.12, 0.02, 16),
    rbox(C.blanco, 0, 0.22, -0.12, 0.22, 0.2, 0.05, 0.02),
    { ...box('#ffe14d', 0, 0.24, -0.094, 0.15, 0.06, 0.003), e: 0.4 },
  ], { mat: 'plastico', maps: ['super'] }),
  // 97
  def('cubo_fregona', 'Cubo con fregona', [0.46, 1.1, 0.36], [
    rbox(C.amarillo, 0, 0.17, 0, 0.44, 0.3, 0.34, 0.06),
    box(C.grisOsc, 0.08, 0.36, 0, 0.18, 0.1, 0.3),
    cyl(C.celeste, -0.1, 0.62, 0, 0.014, 0.014, 0.95, 6, [0, 0, 0.12]),
    cyl(C.crema, -0.06, 0.3, 0, 0.07, 0.08, 0.16, 8),
    ...[[-0.18, 0.14], [0.18, 0.14], [-0.18, -0.14], [0.18, -0.14]].map(([x, z]) => sph(C.negro, x, 0.025, z, 0.025)),
  ], { mat: 'plastico', maps: ['super'] }),
  // 98
  def('carretilla_mano', 'Carretilla de almacén', [0.52, 1.3, 0.5], [
    box(C.rojo, -0.2, 0.66, -0.15, 0.04, 1.2, 0.04),
    box(C.rojo, 0.2, 0.66, -0.15, 0.04, 1.2, 0.04),
    box(C.rojo, 0, 0.9, -0.15, 0.4, 0.03, 0.03),
    box(C.rojo, 0, 0.5, -0.15, 0.4, 0.03, 0.03),
    cyl(C.negro, 0, 1.25, -0.15, 0.025, 0.025, 0.5, 8, [0, 0, H]),
    box(C.metal, 0, 0.02, 0.05, 0.4, 0.03, 0.38),
    cyl(C.negro, -0.24, 0.1, -0.12, 0.1, 0.1, 0.06, 12, [0, 0, H]),
    cyl(C.negro, 0.24, 0.1, -0.12, 0.1, 0.1, 0.06, 12, [0, 0, H]),
  ], { mat: 'metal', maps: ['super'] }),
  // 99
  def('cono_trafico', 'Cono', [0.38, 0.62, 0.38], [
    box(C.naranja, 0, 0.02, 0, 0.38, 0.04, 0.38),
    cone(C.naranja, 0, 0.32, 0, 0.15, 0.58, 12),
    cyl(C.blanco, 0, 0.34, 0, 0.075, 0.098, 0.1, 12),
  ], { mat: 'plastico', maps: ['super'] }),
  // 100
  def('contenedor', 'Contenedor de reciclaje', [1.5, 1.35, 1.0], [
    rbox(C.verde, 0, 0.7, 0, 1.46, 1.1, 0.96, 0.06),
    rbox(C.verdeOsc, 0, 1.28, -0.01, 1.5, 0.1, 1.0, 0.04, [-0.06, 0, 0]),
    box(C.blanco, 0, 0.75, 0.485, 0.4, 0.3, 0.01),
    ...[[-0.6, 0.38], [0.6, 0.38], [-0.6, -0.38], [0.6, -0.38]].map(([x, z]) => cyl(C.negro, x, 0.08, z, 0.08, 0.08, 0.06, 10, [0, 0, H])),
  ], { mat: 'plastico', tints: ['#ffffff', '#ffe066', '#7fb5f5'], maps: ['super'] }),
  // 101
  def('bidon', 'Bidón', [0.56, 0.88, 0.56], [
    cyl(C.azul, 0, 0.44, 0, 0.27, 0.27, 0.86, 16),
    cyl(C.azulOsc, 0, 0.3, 0, 0.28, 0.28, 0.04, 16),
    cyl(C.azulOsc, 0, 0.6, 0, 0.28, 0.28, 0.04, 16),
    cyl(C.metal, 0.12, 0.875, 0.05, 0.04, 0.04, 0.02, 8),
  ], { mat: 'metal', tints: ['#ffffff', '#ff8a7a', '#9be8a8', '#ffe066'], maps: ['super'] }),
  // 102
  def('silla_oficina', 'Silla de oficina', [0.62, 1.0, 0.62], [
    rbox(C.grisOsc, 0, 0.48, 0, 0.5, 0.08, 0.48, 0.04),
    rbox(C.grisOsc, 0, 0.78, -0.22, 0.46, 0.5, 0.07, 0.04),
    cyl(C.metal, 0, 0.27, 0, 0.025, 0.025, 0.36, 8),
    ...[0, 1, 2, 3, 4].map((i) => box(C.negro, Math.cos(i * 1.257) * 0.14, 0.06, Math.sin(i * 1.257) * 0.14, 0.28, 0.03, 0.04, [0, -i * 1.257, 0])),
    ...[0, 1, 2, 3, 4].map((i) => sph(C.negro, Math.cos(i * 1.257) * 0.27, 0.03, Math.sin(i * 1.257) * 0.27, 0.03)),
  ], { mat: 'plastico', tints: ['#ffffff', '#4a9df8', '#ef4b4b'], maps: ['super', 'jugueteria'] }),
  // 103
  def('mesa_oficina', 'Mesa de oficina', [1.4, 0.76, 0.7], [
    box(C.blanco, 0, 0.74, 0, 1.4, 0.04, 0.7),
    box(C.gris, 0.5, 0.36, 0, 0.36, 0.72, 0.64),
    box(C.grisOsc, 0.5, 0.55, 0.322, 0.3, 0.012, 0.01),
    box(C.grisOsc, 0.5, 0.3, 0.322, 0.3, 0.012, 0.01),
    box(C.gris, -0.66, 0.36, 0, 0.04, 0.72, 0.6),
  ], { mat: 'madera', maps: ['super'] }),
  // 104
  def('archivador', 'Archivador', [0.46, 1.32, 0.6], [
    rbox(C.gris, 0, 0.66, 0, 0.46, 1.32, 0.6, 0.02),
    ...[0.2, 0.52, 0.84, 1.16].flatMap((y) => [box(C.metal, 0, y, 0.301, 0.4, 0.28, 0.01), box(C.grisOsc, 0, y + 0.06, 0.31, 0.12, 0.025, 0.02)]),
  ], { mat: 'metal', maps: ['super'] }),
  // 105
  def('dispensador_agua', 'Fuente de agua', [0.34, 1.3, 0.34], [
    rbox(C.blanco, 0, 0.45, 0, 0.32, 0.9, 0.32, 0.04),
    cyl(C.celeste, 0, 1.1, 0, 0.13, 0.13, 0.38, 14),
    cyl(C.azul, 0, 0.92, 0, 0.06, 0.13, 0.05, 14),
    box(C.azul, -0.06, 0.7, 0.165, 0.04, 0.05, 0.03),
    box(C.rojo, 0.06, 0.7, 0.165, 0.04, 0.05, 0.03),
    box(C.grisOsc, 0, 0.55, 0.15, 0.2, 0.02, 0.06),
  ], { mat: 'plastico', maps: ['super'] }),
  // 106
  def('bolsa_compra', 'Bolsa de la compra', [0.32, 0.46, 0.2], [
    box(C.beige, 0, 0.17, 0, 0.32, 0.34, 0.2),
    cap(C.maderaClara, -0.06, 0.38, 0, 0.03, 0.18, [0, 0, 0.3]),
    ico(C.verde, 0.07, 0.36, 0.02, 0.07),
    cyl(C.blanco, 0.0, 0.36, -0.05, 0.035, 0.035, 0.12, 8),
  ], { mat: 'carton', maps: ['super'] }),
  // 107
  def('lechuga', 'Lechuga', [0.22, 0.17, 0.22], [
    ico(C.verde, 0, 0.08, 0, 0.1, [1, 0.8, 1]),
    ico('#9be8a8', 0.02, 0.11, 0.01, 0.07),
    sph(C.verdeOsc, -0.05, 0.07, 0.05, 0.05, [1, 0.6, 1]),
  ], { mat: 'tela', maps: ['super'] }),
  // 108
  def('botella_aceite', 'Botella de aceite', [0.09, 0.34, 0.09], [
    cyl('#c9c23a', 0, 0.12, 0, 0.042, 0.042, 0.24, 12),
    cyl('#c9c23a', 0, 0.27, 0, 0.016, 0.042, 0.06, 12),
    cyl(C.verdeOsc, 0, 0.315, 0, 0.018, 0.018, 0.03, 8),
    cyl(C.oro, 0, 0.12, 0, 0.0435, 0.0435, 0.08, 12),
  ], { mat: 'cristal', maps: ['super'] }),

  // =====================================================================
  // JUGUETERÍA DE NOCHE (del 109 en adelante)
  // =====================================================================
  // 109
  def('osito', 'Osito de peluche', [0.36, 0.48, 0.32], teddy(1, C.madera), { mat: 'tela', tints: ['#ffffff', '#fff0d0', '#ffd6e6', '#e0ecff'], maps: ['jugueteria'] }),
  // 110
  def('oso_gigante', 'Oso de peluche gigante', [1.15, 1.54, 1.02], [...teddy(3.2, C.maderaClara), box(C.rojo, 0, 0.98, 0.3, 0.34, 0.12, 0.06), sph(C.rojoOsc, 0, 0.98, 0.33, 0.05)], { mat: 'tela', unique: true, maps: ['jugueteria'] }),
  // 111
  def('robot', 'Robot de juguete', [0.3, 0.52, 0.22], [
    rbox(C.metal, 0, 0.2, 0, 0.24, 0.24, 0.18, 0.03),
    rbox(C.metal, 0, 0.4, 0, 0.18, 0.14, 0.16, 0.03),
    { ...sph('#7fe0c0', -0.045, 0.41, 0.08, 0.025, [1, 1, 0.4]), e: 0.8 },
    { ...sph('#7fe0c0', 0.045, 0.41, 0.08, 0.025, [1, 1, 0.4]), e: 0.8 },
    cyl(C.grisOsc, 0, 0.49, 0, 0.008, 0.008, 0.05, 4),
    { ...sph(C.rojo, 0, 0.51, 0, 0.018), e: 0.7 },
    box(C.rojo, 0, 0.22, 0.092, 0.12, 0.08, 0.01),
    box(C.grisOsc, -0.06, 0.04, 0, 0.07, 0.08, 0.12), box(C.grisOsc, 0.06, 0.04, 0, 0.07, 0.08, 0.12),
    box(C.metal, -0.14, 0.22, 0, 0.04, 0.16, 0.05), box(C.metal, 0.14, 0.22, 0, 0.04, 0.16, 0.05),
  ], { mat: 'metal', tints: ['#ffffff', '#ffd6a0', '#c8e0ff', '#ffc8c8'], maps: ['jugueteria'] }),
  // 112
  def('cohete', 'Cohete de juguete', [0.26, 0.62, 0.26], [
    cyl(C.blanco, 0, 0.28, 0, 0.07, 0.07, 0.36, 12),
    cone(C.rojo, 0, 0.53, 0, 0.07, 0.16, 12),
    { ...sph(C.celeste, 0, 0.36, 0.065, 0.03, [1, 1, 0.4]), e: 0.4 },
    ...[0, 1, 2].map((i) => box(C.rojo, Math.cos(i * 2.094) * 0.09, 0.15, Math.sin(i * 2.094) * 0.09, 0.08, 0.16, 0.02, [0, -i * 2.094, 0])),
    cone(C.naranja, 0, 0.06, 0, 0.05, 0.1, 8, [Math.PI, 0, 0]),
  ], { mat: 'plastico', maps: ['jugueteria'] }),
  // 113
  def('coche_juguete', 'Coche de juguete', [0.22, 0.16, 0.38], [
    rbox(C.blanco, 0, 0.07, 0, 0.2, 0.08, 0.36, 0.03),
    rbox(C.blanco, 0, 0.12, -0.03, 0.17, 0.07, 0.18, 0.03),
    box(C.celeste, 0, 0.125, 0.06, 0.15, 0.05, 0.01, [-0.5, 0, 0]),
    ...[[-0.1, 0.11], [0.1, 0.11], [-0.1, -0.11], [0.1, -0.11]].map(([x, z]) => cyl(C.negro, x, 0.04, z, 0.04, 0.04, 0.03, 10, [0, 0, H])),
    { ...sph(C.amarillo, -0.06, 0.07, 0.18, 0.015), e: 0.6 }, { ...sph(C.amarillo, 0.06, 0.07, 0.18, 0.015), e: 0.6 },
  ], { mat: 'plastico', tints: TINTES_VIVOS, maps: ['jugueteria'] }),
  // 114
  def('camion_juguete', 'Camión volquete', [0.32, 0.3, 0.6], [
    rbox(C.amarillo, 0, 0.16, 0.18, 0.28, 0.2, 0.2, 0.03),
    box(C.celeste, 0, 0.2, 0.285, 0.22, 0.08, 0.01),
    box(C.amarillo, 0, 0.08, -0.05, 0.28, 0.05, 0.5),
    rbox(C.naranja, 0, 0.18, -0.12, 0.3, 0.16, 0.34, 0.02, [0.15, 0, 0]),
    ...[[-0.14, 0.18], [0.14, 0.18], [-0.14, -0.18], [0.14, -0.18]].map(([x, z]) => cyl(C.negro, x, 0.055, z, 0.055, 0.055, 0.04, 10, [0, 0, H])),
  ], { mat: 'plastico', maps: ['jugueteria'] }),
  // 115
  def('tren_juguete', 'Tren de madera', [0.24, 0.34, 0.52], [
    box(C.rojo, 0, 0.07, 0, 0.2, 0.06, 0.5),
    cyl(C.azul, 0, 0.16, 0.08, 0.08, 0.08, 0.26, 12, [H, 0, 0]),
    box(C.verde, 0, 0.2, -0.14, 0.2, 0.2, 0.16),
    box(C.amarillo, 0, 0.31, -0.14, 0.22, 0.03, 0.2),
    cyl(C.negro, 0, 0.29, 0.15, 0.03, 0.025, 0.1, 8),
    ...[[-0.11, 0.15], [0.11, 0.15], [-0.11, -0.15], [0.11, -0.15], [-0.11, 0], [0.11, 0]].map(([x, z]) => cyl(C.amarillo, x, 0.05, z, 0.05, 0.05, 0.03, 10, [0, 0, H])),
  ], { mat: 'madera', maps: ['jugueteria'] }),
  // 116
  def('pelota', 'Pelota', [0.24, 0.24, 0.24], [
    sph(C.blanco, 0, 0.12, 0, 0.12),
    tor(C.amarillo, 0, 0.12, 0, 0.12, 0.012, [0, 0, 0]),
    tor(C.amarillo, 0, 0.12, 0, 0.12, 0.012, [0, H, 0]),
  ], { mat: 'plastico', tints: TINTES_VIVOS, maps: ['jugueteria'] }),
  // 117
  def('cubo_letras', 'Cubo de letras', [0.15, 0.15, 0.15], [
    rbox(C.maderaClara, 0, 0.075, 0, 0.15, 0.15, 0.15, 0.015),
    box(C.rojo, 0, 0.075, 0.076, 0.08, 0.08, 0.004),
    box(C.azul, 0.076, 0.075, 0, 0.004, 0.08, 0.08),
    box(C.verde, 0, 0.151, 0, 0.08, 0.004, 0.08),
  ], { mat: 'madera', tints: TINTES_SUAVES, maps: ['jugueteria'] }),
  // 118
  def('torre_bloques', 'Torre de bloques', [0.24, 0.48, 0.24], [
    box(C.rojo, 0, 0.04, 0, 0.24, 0.08, 0.24),
    box(C.amarillo, 0.01, 0.12, 0, 0.2, 0.08, 0.2, [0, 0.3, 0]),
    box(C.azul, 0, 0.2, 0.01, 0.18, 0.08, 0.18, [0, -0.2, 0]),
    box(C.verde, 0, 0.28, 0, 0.16, 0.08, 0.16, [0, 0.5, 0]),
    cyl(C.morado, 0, 0.36, 0, 0.07, 0.07, 0.08, 10),
    cone(C.naranja, 0, 0.44, 0, 0.07, 0.08, 10),
  ], { mat: 'madera', maps: ['jugueteria'] }),
  // 119
  def('caja_regalo', 'Caja de regalo', [0.4, 0.44, 0.4], [
    box(C.rosa, 0, 0.17, 0, 0.38, 0.34, 0.38),
    box(C.rosa, 0, 0.35, 0, 0.4, 0.04, 0.4),
    box(C.amarillo, 0, 0.185, 0, 0.06, 0.37, 0.405),
    box(C.amarillo, 0, 0.185, 0, 0.405, 0.37, 0.06),
    tor(C.amarillo, -0.05, 0.4, 0, 0.045, 0.015, [0, 0, 0.4]),
    tor(C.amarillo, 0.05, 0.4, 0, 0.045, 0.015, [0, 0, -0.4]),
  ], { mat: 'carton', tints: ['#ffffff', '#c8e0ff', '#d8ffd0', '#fff3b0', '#e8d0ff'], maps: ['jugueteria'] }),
  // 120
  def('tambor', 'Tambor', [0.36, 0.3, 0.36], [
    cyl(C.rojo, 0, 0.13, 0, 0.17, 0.17, 0.24, 16),
    cyl(C.blanco, 0, 0.26, 0, 0.175, 0.175, 0.02, 16),
    cyl(C.oro, 0, 0.02, 0, 0.178, 0.178, 0.03, 16),
    cyl(C.oro, 0, 0.245, 0, 0.178, 0.178, 0.025, 16),
    cyl(C.maderaClara, 0.06, 0.29, 0, 0.01, 0.01, 0.26, 6, [0, 0.4, H - 0.1]),
  ], { mat: 'tela', maps: ['jugueteria'] }),
  // 121
  def('xilofono', 'Xilófono', [0.46, 0.09, 0.22], [
    box(C.madera, 0, 0.02, -0.06, 0.46, 0.03, 0.03), box(C.madera, 0, 0.02, 0.06, 0.46, 0.03, 0.03),
    ...['#ef4b4b', '#ff9a3c', '#ffd23f', '#5cc96b', '#4a9df8', '#9b6bf2'].map((c, i) => box(c, -0.19 + i * 0.075, 0.05, 0, 0.06, 0.02, 0.2 - i * 0.015)),
    sph(C.rojo, 0.18, 0.075, 0.08, 0.02),
  ], { mat: 'madera', maps: ['jugueteria'] }),
  // 122
  def('dinosaurio', 'Dinosaurio de juguete', [0.26, 0.5, 0.62], [
    sph(C.verde, 0, 0.22, 0, 0.13, [0.9, 0.9, 1.4]),
    sph(C.verde, 0, 0.38, 0.2, 0.08, [0.9, 0.85, 1.2]),
    cone(C.verde, 0, 0.2, -0.24, 0.06, 0.22, 8, [-H - 0.3, 0, 0]),
    box(C.verdeOsc, -0.07, 0.06, 0.05, 0.06, 0.12, 0.08), box(C.verdeOsc, 0.07, 0.06, 0.05, 0.06, 0.12, 0.08),
    box(C.verdeOsc, -0.07, 0.06, -0.1, 0.06, 0.12, 0.08), box(C.verdeOsc, 0.07, 0.06, -0.1, 0.06, 0.12, 0.08),
    ...[0, 1, 2, 3].map((i) => cone(C.amarillo, 0, 0.34 - i * 0.015, 0.1 - i * 0.1, 0.03, 0.06, 4)),
    sph(C.negro, -0.05, 0.41, 0.25, 0.012), sph(C.negro, 0.05, 0.41, 0.25, 0.012),
  ], { mat: 'plastico', tints: ['#ffffff', '#ffb0b0', '#b0d0ff', '#ffe08a'], maps: ['jugueteria'] }),
  // 123
  def('unicornio', 'Unicornio de peluche', [0.24, 0.5, 0.44], [
    sph(C.blanco, 0, 0.2, 0, 0.12, [0.9, 0.85, 1.3]),
    sph(C.blanco, 0, 0.35, 0.14, 0.08, [0.85, 0.9, 1.1]),
    cone(C.oro, 0, 0.45, 0.17, 0.02, 0.1, 6, [0.4, 0, 0]),
    ...[[-0.06, 0.08], [0.06, 0.08], [-0.06, -0.08], [0.06, -0.08]].map(([x, z]) => cyl(C.blanco, x, 0.05, z, 0.03, 0.03, 0.1, 8)),
    sph(C.rosa, 0, 0.34, 0.04, 0.05, [0.6, 1.2, 1.4]),
    sph(C.morado, 0, 0.2, -0.17, 0.05, [0.7, 1.4, 1]),
    sph(C.negro, -0.045, 0.37, 0.2, 0.011), sph(C.negro, 0.045, 0.37, 0.2, 0.011),
  ], { mat: 'tela', maps: ['jugueteria'] }),
  // 124
  def('conejo_peluche', 'Conejo de peluche', [0.24, 0.5, 0.22], [
    sph(C.rosaClaro, 0, 0.12, 0, 0.11, [1, 1.05, 0.9]),
    sph(C.rosaClaro, 0, 0.28, 0.01, 0.08),
    cap(C.rosaClaro, -0.035, 0.4, 0, 0.025, 0.1, [0, 0, 0.15]),
    cap(C.rosaClaro, 0.035, 0.4, 0, 0.025, 0.1, [0, 0, -0.15]),
    sph(C.blanco, 0, 0.26, 0.07, 0.03),
    sph(C.blanco, 0, 0.08, -0.1, 0.035),
    sph(C.negro, -0.03, 0.3, 0.07, 0.01), sph(C.negro, 0.03, 0.3, 0.07, 0.01),
  ], { mat: 'tela', tints: ['#ffffff', '#ffffff', '#e0e0e0', '#ffe8c8'], maps: ['jugueteria'] }),
  // 125
  def('casa_munecas', 'Casa de muñecas', [0.9, 1.06, 0.48], [
    box(C.rosaClaro, 0, 0.36, 0, 0.88, 0.72, 0.43),
    box(C.blanco, 0, 0.36, 0.005, 0.02, 0.7, 0.43),
    box(C.blanco, 0, 0.37, 0.005, 0.86, 0.02, 0.43),
    { ...cone(C.rojo, 0, 0.88, 0, 0.66, 0.34, 4, [0, Math.PI / 4, 0]), k: [1, 1, 0.55] },
    box(C.amarillo, -0.2, 0.15, 0.218, 0.12, 0.2, 0.01),
    box(C.celeste, 0.2, 0.55, 0.218, 0.14, 0.12, 0.01),
    box(C.celeste, -0.2, 0.55, 0.218, 0.14, 0.12, 0.01),
    box(C.verde, 0.2, 0.17, 0.218, 0.14, 0.14, 0.01),
  ], { mat: 'madera', unique: true, maps: ['jugueteria'] }),
  // 126
  def('muneca_trapo', 'Muñeca de trapo', [0.26, 0.46, 0.14], [
    cyl(C.rojo, 0, 0.12, 0, 0.05, 0.1, 0.22, 10),
    sph(C.piel, 0, 0.3, 0, 0.07),
    sph(C.naranja, 0, 0.33, -0.015, 0.075, [1.05, 0.9, 1]),
    sph(C.naranja, -0.075, 0.27, 0, 0.03), sph(C.naranja, 0.075, 0.27, 0, 0.03),
    cap(C.piel, -0.1, 0.17, 0, 0.02, 0.1, [0, 0, 0.5]), cap(C.piel, 0.1, 0.17, 0, 0.02, 0.1, [0, 0, -0.5]),
    sph(C.negro, -0.022, 0.31, 0.062, 0.008), sph(C.negro, 0.022, 0.31, 0.062, 0.008),
    box(C.blanco, 0, 0.1, 0.06, 0.08, 0.1, 0.01),
  ], { mat: 'tela', tints: ['#ffffff', '#c8e0ff', '#d8ffd0'], maps: ['jugueteria'] }),
  // 127
  def('peonza', 'Peonza', [0.18, 0.2, 0.18], [
    cone(C.rojo, 0, 0.05, 0, 0.09, 0.1, 14, [Math.PI, 0, 0]),
    cyl(C.amarillo, 0, 0.11, 0, 0.09, 0.09, 0.03, 14),
    cone(C.azul, 0, 0.15, 0, 0.07, 0.05, 14),
    cyl(C.madera, 0, 0.18, 0, 0.012, 0.012, 0.05, 6),
  ], { mat: 'madera', tints: TINTES_SUAVES, maps: ['jugueteria'] }),
  // 128
  def('patinete', 'Patinete', [0.34, 0.86, 0.72], [
    rbox(C.blanco, 0, 0.08, -0.04, 0.13, 0.03, 0.56, 0.015),
    cyl(C.negro, 0, 0.05, 0.3, 0.05, 0.05, 0.03, 12, [0, 0, H]),
    cyl(C.negro, 0, 0.05, -0.3, 0.05, 0.05, 0.03, 12, [0, 0, H]),
    cyl(C.metal, 0, 0.45, 0.28, 0.018, 0.018, 0.8, 8, [0.1, 0, 0]),
    cyl(C.negro, 0, 0.84, 0.32, 0.02, 0.02, 0.34, 8, [0, 0, H]),
  ], { mat: 'metal', tints: ['#9adcff', '#ffb0d0', '#b0ffc0', '#ffe080'], maps: ['jugueteria'] }),
  // 129
  def('bici_infantil', 'Bici infantil', [0.44, 0.7, 0.95], [
    tor(C.negro, 0, 0.18, 0.3, 0.16, 0.025, [0, H, 0]),
    tor(C.negro, 0, 0.18, -0.3, 0.16, 0.025, [0, H, 0]),
    box(C.rojo, 0, 0.32, 0, 0.04, 0.04, 0.6, [0.2, 0, 0]),
    box(C.rojo, 0, 0.36, -0.2, 0.04, 0.34, 0.04, [-0.2, 0, 0]),
    rbox(C.negro, 0, 0.53, -0.24, 0.12, 0.04, 0.2, 0.02),
    cyl(C.rojo, 0, 0.42, 0.3, 0.02, 0.02, 0.5, 8, [0.3, 0, 0]),
    cyl(C.negro, 0, 0.66, 0.36, 0.02, 0.02, 0.42, 8, [0, 0, H]),
    ...[-1, 1].map((s) => cyl(C.blanco, s * 0.12, 0.05, -0.38, 0.05, 0.05, 0.02, 10, [0, 0, H])),
  ], { mat: 'metal', unique: true, maps: ['jugueteria'] }),
  // 130
  def('triciclo', 'Triciclo', [0.56, 0.6, 0.66], [
    tor(C.negro, 0, 0.17, 0.22, 0.15, 0.03, [0, H, 0]),
    tor(C.negro, -0.22, 0.1, -0.2, 0.09, 0.025, [0, H, 0]),
    tor(C.negro, 0.22, 0.1, -0.2, 0.09, 0.025, [0, H, 0]),
    box(C.azul, 0, 0.25, 0, 0.06, 0.06, 0.46),
    box(C.azul, 0, 0.12, -0.2, 0.46, 0.05, 0.06),
    rbox(C.amarillo, 0, 0.36, -0.08, 0.2, 0.06, 0.2, 0.03),
    cyl(C.azul, 0, 0.4, 0.22, 0.02, 0.02, 0.4, 8),
    cyl(C.rojo, 0, 0.58, 0.22, 0.022, 0.022, 0.38, 8, [0, 0, H]),
  ], { mat: 'metal', maps: ['jugueteria'] }),
  // 131
  def('globo_terraqueo', 'Globo terráqueo', [0.32, 0.48, 0.32], [
    cyl(C.madera, 0, 0.02, 0, 0.1, 0.12, 0.04, 12),
    cyl(C.oro, 0, 0.1, 0, 0.012, 0.012, 0.14, 6),
    sph(C.azul, 0, 0.3, 0, 0.15),
    ico(C.verde, 0.06, 0.34, 0.1, 0.07, [1, 1, 0.5]),
    ico(C.verde, -0.08, 0.24, 0.09, 0.06, [1, 1, 0.5]),
    tor(C.oro, 0, 0.3, 0, 0.16, 0.008, [0, H, 0.4]),
  ], { mat: 'plastico', maps: ['jugueteria'] }),
  // 132
  def('juego_mesa', 'Caja de juego de mesa', [0.42, 0.08, 0.3], [
    box(C.azul, 0, 0.035, 0, 0.42, 0.07, 0.3),
    box(C.amarillo, 0, 0.071, 0, 0.3, 0.003, 0.2),
    sph(C.rojo, -0.08, 0.075, 0.03, 0.03, [1, 0.2, 1]),
    sph(C.verde, 0.08, 0.075, -0.03, 0.03, [1, 0.2, 1]),
  ], { mat: 'carton', tints: TINTES_SUAVES, maps: ['jugueteria'] }),
  // 133
  def('piano_juguete', 'Piano de juguete', [0.5, 0.36, 0.3], [
    rbox(C.rosa, 0, 0.17, -0.04, 0.5, 0.3, 0.2, 0.03),
    box(C.blanco, 0, 0.22, 0.09, 0.44, 0.03, 0.1),
    ...[-0.16, -0.1, 0.02, 0.08, 0.14].map((x) => box(C.negro, x, 0.24, 0.07, 0.03, 0.02, 0.06)),
    ...[[-0.2, 0.08], [0.2, 0.08], [-0.2, -0.12], [0.2, -0.12]].map(([x, z]) => cyl(C.rosa, x, 0.02, z, 0.02, 0.02, 0.04, 6)),
  ], { mat: 'plastico', maps: ['jugueteria'] }),
  // 134
  def('tienda_juego', 'Tienda de juego', [1.2, 1.62, 1.2], [
    cone(C.crema, 0, 0.7, 0, 0.6, 1.4, 6),
    cyl(C.rosa, 0, 0.25, 0, 0.475, 0.525, 0.12, 6),
    cyl(C.celeste, 0, 0.75, 0, 0.3, 0.345, 0.1, 6),
    ...[0, 1, 2].map((i) => cyl(C.madera, Math.cos(i * 2.094) * 0.03, 1.48, Math.sin(i * 2.094) * 0.03, 0.012, 0.012, 0.28, 4, [Math.sin(i * 2.094) * 0.25, 0, -Math.cos(i * 2.094) * 0.25])),
    box(C.amarillo, 0.08, 1.56, 0, 0.12, 0.07, 0.01),
  ], { mat: 'tela', unique: true, hit: [[0, 0.5, 0, 0.45, 0.5, 0.45], [0, 1.15, 0, 0.2, 0.2, 0.2]], maps: ['jugueteria'] }),
  // 135
  def('lampara_luna', 'Lamparita de luna', [0.28, 0.32, 0.18], [
    cyl(C.blanco, 0, 0.02, 0, 0.08, 0.09, 0.04, 12),
    { ...sph('#fff3b0', 0, 0.18, 0, 0.13, [1, 1, 0.6]), e: 0.95 },
    { ...sph('#f0dc8a', 0.04, 0.22, 0.07, 0.025, [1, 1, 0.4]), e: 0.6 },
    { ...sph('#f0dc8a', -0.05, 0.14, 0.07, 0.02, [1, 1, 0.4]), e: 0.6 },
  ], { mat: 'plastico', maps: ['jugueteria'] }),
  // 136
  def('estrella_luz', 'Estrella luminosa', [0.34, 0.36, 0.1], [
    box(C.blanco, 0, 0.02, 0, 0.16, 0.04, 0.1),
    ...[0, 1, 2, 3, 4].map((i) => ({ ...cone('#ffe14d', Math.sin(i * 1.2566) * 0.08, 0.2 + Math.cos(i * 1.2566) * 0.08, 0, 0.05, 0.12, 4, [0, 0, -i * 1.2566]), e: 0.9 })),
    { ...sph('#ffe14d', 0, 0.2, 0, 0.07, [1, 1, 0.5]), e: 0.9 },
  ], { mat: 'plastico', maps: ['jugueteria'] }),
  // 137
  def('caja_musica', 'Caja de música', [0.24, 0.3, 0.2], [
    rbox(C.rosa, 0, 0.06, 0, 0.24, 0.12, 0.18, 0.02),
    rbox(C.rosaClaro, 0, 0.2, -0.1, 0.24, 0.18, 0.02, 0.01, [-0.2, 0, 0]),
    cyl(C.oro, 0, 0.13, 0, 0.04, 0.04, 0.02, 10),
    sph(C.blanco, 0, 0.19, 0, 0.025, [1, 1.6, 1]),
    cone(C.rosaClaro, 0, 0.165, 0, 0.04, 0.05, 8),
  ], { mat: 'madera', maps: ['jugueteria'] }),
  // 138
  def('caja_sorpresa', 'Caja sorpresa', [0.22, 0.48, 0.22], [
    box(C.azul, 0, 0.1, 0, 0.2, 0.2, 0.2),
    box(C.amarillo, 0, 0.1, 0.101, 0.12, 0.12, 0.003),
    cyl(C.metal, 0, 0.26, 0, 0.03, 0.03, 0.14, 8),
    sph(C.blanco, 0, 0.36, 0, 0.06),
    cone(C.rojo, 0, 0.44, 0, 0.05, 0.08, 8),
    sph(C.rojo, 0, 0.36, 0.06, 0.015),
    box(C.azul, 0, 0.3, -0.105, 0.2, 0.2, 0.012, [-0.15, 0, 0]),
    cyl(C.oro, 0.11, 0.12, 0, 0.01, 0.01, 0.06, 6, [0, 0, H]),
  ], { mat: 'madera', maps: ['jugueteria'] }),
  // 139
  def('hucha', 'Hucha de cerdito', [0.28, 0.22, 0.18], [
    sph(C.rosa, 0, 0.11, 0, 0.09, [1.35, 1, 1]),
    cyl(C.rosa, 0.12, 0.11, 0, 0.035, 0.035, 0.03, 10, [0, 0, H]),
    cone(C.rosa, 0.06, 0.2, 0.04, 0.025, 0.04, 6), cone(C.rosa, 0.06, 0.2, -0.04, 0.025, 0.04, 6),
    ...[[-0.06, 0.04], [0.06, 0.04], [-0.06, -0.04], [0.06, -0.04]].map(([x, z]) => cyl(C.rosa, x, 0.02, z, 0.018, 0.018, 0.04, 6)),
    box(C.negro, -0.02, 0.2, 0, 0.06, 0.004, 0.012),
  ], { mat: 'ceramica', maps: ['jugueteria'] }),
  // 140
  def('avion_juguete', 'Avión de juguete', [0.5, 0.18, 0.46], [
    cap(C.blanco, 0, 0.08, 0, 0.05, 0.34, [H, 0, 0]),
    box(C.rojo, 0, 0.08, 0.02, 0.5, 0.02, 0.12),
    box(C.rojo, 0, 0.1, -0.19, 0.18, 0.015, 0.06),
    box(C.rojo, 0, 0.15, -0.19, 0.015, 0.1, 0.06),
    { ...sph(C.celeste, 0, 0.11, 0.12, 0.03, [1, 0.8, 1.5]), e: 0.3 },
    cyl(C.grisOsc, 0, 0.08, 0.23, 0.012, 0.012, 0.02, 6, [H, 0, 0]),
  ], { mat: 'plastico', tints: ['#ffffff', '#c8e0ff', '#ffe080'], maps: ['jugueteria'] }),
  // 141
  def('barco_juguete', 'Barco de juguete', [0.2, 0.46, 0.5], [
    rbox(C.rojo, 0, 0.05, 0, 0.18, 0.1, 0.42, 0.04),
    box(C.blanco, 0, 0.13, -0.04, 0.14, 0.06, 0.2),
    cyl(C.madera, 0, 0.27, 0.02, 0.008, 0.008, 0.34, 6),
    box(C.blanco, 0, 0.28, 0.09, 0.01, 0.22, 0.13),
    cone(C.amarillo, 0, 0.44, 0.02, 0.015, 0.04, 4),
  ], { mat: 'madera', maps: ['jugueteria'] }),
  // 142
  def('cubo_playa', 'Cubo y pala', [0.24, 0.3, 0.22], [
    cyl(C.amarillo, 0, 0.09, 0, 0.1, 0.075, 0.18, 12),
    tor(C.rojo, 0, 0.16, 0, 0.1, 0.008, [0, 0, 0], Math.PI),
    box(C.azul, 0.06, 0.2, 0, 0.03, 0.16, 0.012, [0, 0, -0.4]),
    box(C.azul, 0.1, 0.12, 0, 0.06, 0.06, 0.012, [0, 0, -0.4]),
  ], { mat: 'plastico', tints: ['#ffffff', '#b0d0ff', '#ffb0d0'], maps: ['jugueteria'] }),
  // 143
  def('mochila', 'Mochila', [0.3, 0.42, 0.2], [
    rbox(C.blanco, 0, 0.19, 0, 0.3, 0.38, 0.16, 0.06),
    rbox(C.crema, 0, 0.12, 0.08, 0.22, 0.16, 0.06, 0.03),
    tor(C.grisOsc, 0, 0.36, -0.03, 0.06, 0.012, [0, 0, 0], Math.PI),
    sph(C.amarillo, 0.06, 0.25, 0.085, 0.025, [1, 1, 0.4]),
  ], { mat: 'tela', tints: TINTES_VIVOS, maps: ['jugueteria'] }),
  // 144
  def('monopatin', 'Monopatín', [0.22, 0.11, 0.78], [
    rbox(C.morado, 0, 0.08, 0, 0.21, 0.02, 0.76, 0.01),
    box(C.metal, 0, 0.055, 0.26, 0.14, 0.03, 0.04), box(C.metal, 0, 0.055, -0.26, 0.14, 0.03, 0.04),
    ...[[-0.08, 0.26], [0.08, 0.26], [-0.08, -0.26], [0.08, -0.26]].map(([x, z]) => cyl(C.amarillo, x, 0.028, z, 0.028, 0.028, 0.03, 10, [0, 0, H])),
  ], { mat: 'madera', tints: ['#ffffff', '#ff9a9a', '#9adcff'], maps: ['jugueteria'] }),
  // 145
  def('mesa_infantil', 'Mesita infantil', [0.8, 0.5, 0.6], [
    rbox(C.amarillo, 0, 0.48, 0, 0.8, 0.04, 0.6, 0.02),
    ...legs(C.rojo, 0.8, 0.6, 0.46, 0.05, 0.07),
  ], { mat: 'madera', maps: ['jugueteria'] }),
  // 146
  def('silla_infantil', 'Sillita infantil', [0.32, 0.56, 0.32], [
    rbox(C.blanco, 0, 0.28, 0, 0.32, 0.04, 0.32, 0.02),
    rbox(C.blanco, 0, 0.44, -0.14, 0.32, 0.24, 0.04, 0.02),
    ...legs(C.crema, 0.32, 0.32, 0.27, 0.04, 0.04),
  ], { mat: 'madera', tints: TINTES_VIVOS, maps: ['jugueteria'] }),
  // 147
  def('pelota_saltarina', 'Pelota saltarina', [0.5, 0.62, 0.5], [
    sph(C.blanco, 0, 0.24, 0, 0.24),
    tor(C.blanco, 0, 0.53, 0, 0.06, 0.02, [0, 0, 0]),
    cyl(C.blanco, 0, 0.47, 0, 0.02, 0.03, 0.06, 6),
    sph(C.negro, -0.07, 0.32, 0.215, 0.02), sph(C.negro, 0.07, 0.32, 0.215, 0.02),
    tor(C.negro, 0, 0.24, 0.232, 0.06, 0.008, [0, 0, Math.PI], Math.PI),
  ], { mat: 'plastico', tints: ['#ff9a3c', '#ff9aa0', '#9ad8ff', '#b8ff9a'], maps: ['jugueteria'] }),
  // 148
  def('dado_gigante', 'Dado gigante', [0.4, 0.4, 0.4], [
    rbox(C.blanco, 0, 0.2, 0, 0.4, 0.4, 0.4, 0.06),
    sph(C.negro, 0, 0.2, 0.2, 0.035, [1, 1, 0.3]),
    sph(C.negro, -0.1, 0.3, 0.2, 0.035, [1, 1, 0.3]), sph(C.negro, 0.1, 0.1, 0.2, 0.035, [1, 1, 0.3]),
    sph(C.negro, 0.2, 0.3, -0.1, 0.035, [0.3, 1, 1]), sph(C.negro, 0.2, 0.1, 0.1, 0.035, [0.3, 1, 1]),
    sph(C.negro, 0, 0.4, 0, 0.035, [1, 0.3, 1]),
  ], { mat: 'tela', tints: ['#ef4b4b', '#4a9df8', '#ffd23f', '#5cc96b'], maps: ['jugueteria'] }),
  // 149
  def('guitarra_juguete', 'Guitarra de juguete', [0.28, 0.68, 0.1], [
    sph(C.naranja, 0, 0.12, 0, 0.12, [1, 1, 0.4]),
    sph(C.naranja, 0, 0.28, 0, 0.09, [1, 1, 0.4]),
    sph(C.marron, 0, 0.2, 0.045, 0.035, [1, 1, 0.15]),
    box(C.maderaOsc, 0, 0.48, 0, 0.04, 0.3, 0.025),
    box(C.maderaOsc, 0, 0.64, 0, 0.07, 0.06, 0.03),
  ], { mat: 'madera', maps: ['jugueteria'] }),

  // =====================================================================
  // COLEGIO (del 150 en adelante)
  // =====================================================================
  // 150
  def('pupitre', 'Pupitre', [0.7, 0.74, 0.5], [
    rbox(C.maderaClara, 0, 0.72, 0, 0.7, 0.04, 0.5, 0.015),
    box(C.grisOsc, 0, 0.6, 0.02, 0.62, 0.02, 0.4),
    ...legs(C.azul, 0.7, 0.5, 0.7, 0.035, 0.05),
    box(C.azul, 0, 0.12, 0.2, 0.6, 0.025, 0.025),
  ], { mat: 'madera', tints: ['#ffffff', '#ffe0e0', '#e4ffe0', '#fff3c4'], maps: ['colegio'] }),
  // 151
  def('silla_escolar', 'Silla de clase', [0.42, 0.82, 0.42], [
    rbox(C.maderaClara, 0, 0.44, 0.02, 0.4, 0.03, 0.38, 0.012),
    rbox(C.maderaClara, 0, 0.68, -0.18, 0.4, 0.2, 0.025, 0.012, [-0.08, 0, 0]),
    ...legs(C.azul, 0.42, 0.42, 0.43, 0.03, 0.04),
    box(C.azul, -0.17, 0.6, -0.17, 0.03, 0.34, 0.03), box(C.azul, 0.17, 0.6, -0.17, 0.03, 0.34, 0.03),
  ], { mat: 'madera', tints: ['#ffffff', '#ffd0d0', '#d0ffd8', '#fff0b0'], maps: ['colegio'] }),
  // 152
  def('mesa_profesor', 'Mesa del profesor', [1.5, 0.78, 0.75], [
    rbox(C.madera, 0, 0.76, 0, 1.5, 0.04, 0.75, 0.015),
    box(C.maderaOsc, 0.48, 0.37, 0, 0.5, 0.74, 0.7),
    box(C.maderaOsc, -0.7, 0.37, 0, 0.06, 0.74, 0.7),
    box(C.maderaOsc, -0.1, 0.4, -0.33, 1.2, 0.5, 0.03),
    ...[0.6, 0.36, 0.12].map((y) => box(C.oro, 0.48, y, 0.355, 0.12, 0.02, 0.02)),
  ], { mat: 'madera', maps: ['colegio'] }),
  // 153
  def('taquilla', 'Taquilla', [0.45, 1.8, 0.5], [
    rbox(C.azul, 0, 0.9, 0, 0.45, 1.8, 0.5, 0.02),
    box(C.azulOsc, 0, 0.9, 0.252, 0.38, 1.7, 0.01),
    ...[1.5, 1.45, 1.4, 0.4, 0.35, 0.3].map((y) => box(C.negro, 0, y, 0.258, 0.26, 0.015, 0.004)),
    box(C.metal, 0.13, 0.95, 0.262, 0.03, 0.12, 0.02),
    box(C.blanco, 0, 1.68, 0.258, 0.14, 0.05, 0.004),
  ], { mat: 'metal', tints: ['#ffffff', '#ff9a9a', '#9be8a8', '#ffe066'], maps: ['colegio'] }),
  // 154
  def('estuche', 'Estuche', [0.22, 0.06, 0.08], [
    rbox(C.blanco, 0, 0.03, 0, 0.22, 0.06, 0.08, 0.025),
    box(C.negro, 0, 0.061, 0, 0.18, 0.004, 0.008),
    box(C.oro, 0.08, 0.061, 0, 0.02, 0.008, 0.016),
  ], { mat: 'tela', tints: TINTES_VIVOS, maps: ['colegio'] }),
  // 155
  def('cuaderno', 'Cuaderno', [0.21, 0.03, 0.3], [
    box(C.blanco, 0, 0.012, 0, 0.21, 0.024, 0.3),
    box(C.papel, 0.003, 0.012, 0, 0.2, 0.02, 0.29),
    ...[-0.12, -0.06, 0, 0.06, 0.12].map((z) => tor(C.metal, -0.105, 0.015, z, 0.012, 0.003, [0, H, 0])),
    box(C.blanco, 0.02, 0.025, 0.05, 0.12, 0.002, 0.06),
  ], { mat: 'carton', tints: TINTES_VIVOS, maps: ['colegio'] }),
  // 156
  def('bote_lapices', 'Bote de lápices', [0.12, 0.24, 0.12], [
    cyl(C.rojo, 0, 0.06, 0, 0.05, 0.045, 0.12, 12),
    ...[[0, 0, '#ffd23f'], [0.02, 0.015, '#4a9df8'], [-0.02, 0.01, '#5cc96b'], [0.01, -0.02, '#ff8fc1']].map(([x, z, c], i) => cyl(c, x, 0.16, z, 0.008, 0.008, 0.16, 6, [z * 6, 0, -x * 6])),
    ...[[0, 0], [0.02, 0.015], [-0.02, 0.01], [0.01, -0.02]].map(([x, z]) => cone(C.beige, x * 1.3, 0.245, z * 1.3, 0.008, 0.02, 6)),
  ], { mat: 'ceramica', tints: TINTES_SUAVES, maps: ['colegio'] }),
  // 157
  def('balon_baloncesto', 'Balón de baloncesto', [0.25, 0.25, 0.25], [
    sph(C.naranja, 0, 0.125, 0, 0.125),
    tor(C.negro, 0, 0.125, 0, 0.125, 0.005, [0, 0, 0]),
    tor(C.negro, 0, 0.125, 0, 0.125, 0.005, [0, H, 0]),
    tor(C.negro, 0, 0.125, 0, 0.125, 0.005, [H, 0, 0]),
  ], { mat: 'plastico', maps: ['colegio'] }),
  // 158
  def('colchoneta', 'Colchoneta', [1.8, 0.22, 1.0], [
    rbox(C.azul, 0, 0.11, 0, 1.8, 0.22, 1.0, 0.06),
    box(C.azulOsc, -0.3, 0.11, 0, 0.02, 0.222, 1.0),
    box(C.azulOsc, 0.3, 0.11, 0, 0.02, 0.222, 1.0),
    box(C.blanco, 0.7, 0.18, 0.502, 0.2, 0.06, 0.004),
  ], { mat: 'tela', tints: ['#ffffff', '#ff9a9a', '#9be8a8'], maps: ['colegio'] }),
  // 159
  def('plinto', 'Plinto', [1.2, 1.0, 0.6], [
    rbox(C.rojo, 0, 0.94, 0, 1.2, 0.12, 0.6, 0.05),
    box(C.maderaClara, 0, 0.7, 0, 1.12, 0.32, 0.56),
    box(C.maderaClara, 0, 0.4, 0, 1.16, 0.26, 0.58),
    box(C.maderaClara, 0, 0.14, 0, 1.2, 0.26, 0.6),
    ...[0.86, 0.55, 0.28].map((y) => box(C.madera, 0, y, 0.3, 1.1, 0.02, 0.01)),
  ], { mat: 'madera', maps: ['colegio'] }),
  // 160
  def('aro', 'Aro de gimnasia', [0.8, 0.06, 0.8], [
    tor(C.rojo, 0, 0.025, 0, 0.37, 0.022, [H, 0, 0]),
    box(C.blanco, 0.37, 0.025, 0, 0.05, 0.048, 0.05),
    box(C.blanco, -0.37, 0.025, 0, 0.05, 0.048, 0.05),
  ], { mat: 'plastico', tints: ['#ffffff', '#4a9df8', '#5cc96b', '#ffd23f'], maps: ['colegio'] }),
  // 161
  def('banco_gimnasio', 'Banco de gimnasio', [2.0, 0.4, 0.3], [
    rbox(C.maderaClara, 0, 0.37, 0, 2.0, 0.06, 0.3, 0.02),
    box(C.madera, -0.8, 0.17, 0, 0.06, 0.34, 0.26), box(C.madera, 0.8, 0.17, 0, 0.06, 0.34, 0.26),
    box(C.madera, 0, 0.08, 0, 1.6, 0.06, 0.08),
  ], { mat: 'madera', maps: ['colegio'] }),
  // 162
  def('carro_balones', 'Carro de balones', [0.8, 0.95, 0.55], [
    box(C.metal, 0, 0.12, 0, 0.78, 0.03, 0.52),
    ...[[-0.37, -0.24], [0.37, -0.24], [-0.37, 0.24], [0.37, 0.24]].map(([x, z]) => box(C.metal, x, 0.5, z, 0.03, 0.8, 0.03)),
    box(C.metal, 0, 0.9, 0.24, 0.78, 0.03, 0.03), box(C.metal, 0, 0.9, -0.24, 0.78, 0.03, 0.03),
    box(C.metal, 0, 0.5, 0.24, 0.78, 0.02, 0.02), box(C.metal, 0, 0.5, -0.24, 0.78, 0.02, 0.02),
    ...[[-0.2, -0.1, '#ff9a3c'], [0.18, 0.08, '#ef4b4b'], [0, -0.08, '#4a9df8'], [-0.15, 0.12, '#ffd23f'], [0.2, -0.12, '#5cc96b'], [0, 0.1, '#ff9a3c']].map(([x, z, c], i) => sph(c, x, 0.26 + (i > 3 ? 0.22 : 0), z, 0.12)),
    ...[[-0.33, -0.2], [0.33, -0.2], [-0.33, 0.2], [0.33, 0.2]].map(([x, z]) => cyl(C.negro, x, 0.04, z, 0.04, 0.04, 0.03, 8, [0, 0, H])),
  ], { mat: 'metal', hit: [[0, 0.5, 0, 0.4, 0.45, 0.27]], maps: ['colegio'] }),
  // 163
  def('bandeja', 'Bandeja de comida', [0.46, 0.1, 0.32], [
    rbox(C.celeste, 0, 0.012, 0, 0.46, 0.024, 0.32, 0.01),
    box(C.azul, 0, 0.026, -0.08, 0.42, 0.006, 0.006),
    cyl(C.blanco, -0.1, 0.035, 0.04, 0.09, 0.08, 0.03, 14),
    sph(C.amarillo, -0.12, 0.05, 0.04, 0.04, [1.3, 0.4, 1]), sph(C.rojo, -0.06, 0.05, 0.06, 0.025),
    cyl(C.blanco, 0.12, 0.05, 0.06, 0.035, 0.03, 0.06, 10),
    box(C.verde, 0.14, 0.03, -0.1, 0.1, 0.03, 0.06),
  ], { mat: 'plastico', maps: ['colegio'] }),
  // 164
  def('fiambrera', 'Fiambrera', [0.24, 0.1, 0.16], [
    rbox(C.blanco, 0, 0.04, 0, 0.24, 0.08, 0.16, 0.02),
    rbox(C.blanco, 0, 0.085, 0, 0.245, 0.02, 0.165, 0.008),
    box(C.blanco, 0, 0.08, 0.084, 0.06, 0.02, 0.01),
  ], { mat: 'plastico', tints: TINTES_VIVOS, maps: ['colegio'] }),
  // 165
  def('manzana', 'Manzana', [0.09, 0.11, 0.09], [
    sph(C.rojo, 0, 0.045, 0, 0.045, [1, 0.95, 1]),
    cyl(C.marron, 0, 0.095, 0, 0.004, 0.004, 0.025, 4),
    sph(C.verde, 0.012, 0.1, 0, 0.012, [1.4, 0.4, 0.8]),
  ], { mat: 'tela', tints: ['#ffffff', '#ffffff', '#c8ff8a', '#ffe066'], maps: ['colegio'] }),
  // 166
  def('trofeo', 'Trofeo', [0.2, 0.36, 0.2], [
    box(C.maderaOsc, 0, 0.04, 0, 0.16, 0.08, 0.16),
    cyl(C.oro, 0, 0.12, 0, 0.02, 0.05, 0.08, 10),
    cyl(C.oro, 0, 0.25, 0, 0.08, 0.035, 0.18, 14),
    tor(C.oro, -0.085, 0.27, 0, 0.035, 0.01), tor(C.oro, 0.085, 0.27, 0, 0.035, 0.01),
  ], { mat: 'metal', tints: ['#ffffff', '#e8eef5', '#ffb877'], maps: ['colegio'] }),
  // 167
  def('microscopio', 'Microscopio', [0.18, 0.36, 0.24], [
    rbox(C.blanco, 0, 0.02, 0, 0.16, 0.04, 0.22, 0.015),
    box(C.blanco, 0, 0.17, -0.08, 0.05, 0.26, 0.05),
    box(C.negro, 0, 0.12, 0.02, 0.12, 0.015, 0.1),
    cyl(C.negro, 0, 0.25, 0.0, 0.025, 0.025, 0.16, 10, [-0.4, 0, 0]),
    cyl(C.grisOsc, 0, 0.33, -0.03, 0.02, 0.02, 0.05, 8, [-0.4, 0, 0]),
    cyl(C.metal, 0.04, 0.17, -0.08, 0.025, 0.025, 0.02, 10, [0, 0, H]),
  ], { mat: 'metal', maps: ['colegio'] }),
  // 168
  def('matraz', 'Matraz', [0.14, 0.24, 0.14], [
    { ...cone('#9be8a8', 0, 0.06, 0, 0.065, 0.12, 14), e: 0.4 },
    cyl('#e0f4ff', 0, 0.17, 0, 0.018, 0.022, 0.1, 10),
    cyl(C.marron, 0, 0.225, 0, 0.02, 0.02, 0.03, 8),
  ], { mat: 'cristal', tints: ['#ffffff', '#ffc0e0', '#c0d8ff', '#fff0a0'], maps: ['colegio'] }),
  // 169
  def('esqueleto', 'Esqueleto de clase', [0.56, 1.78, 0.4], [
    cyl(C.grisOsc, 0, 0.02, 0, 0.18, 0.2, 0.04, 12),
    cyl(C.metal, 0, 0.5, -0.12, 0.012, 0.012, 0.95, 6),
    sph(C.blanco, 0, 1.62, 0, 0.11, [0.9, 1.05, 1]),
    sph(C.negro, -0.04, 1.64, 0.085, 0.02), sph(C.negro, 0.04, 1.64, 0.085, 0.02),
    cyl(C.blanco, 0, 1.25, 0, 0.025, 0.025, 0.4, 6),
    ...[1.38, 1.3, 1.22, 1.14].map((y, i) => tor(C.blanco, 0, y, 0, 0.12 - i * 0.012, 0.012, [H, 0, 0])),
    sph(C.blanco, 0, 0.98, 0, 0.12, [1.2, 0.5, 0.8]),
    cyl(C.blanco, -0.08, 0.52, 0, 0.02, 0.02, 0.86, 6), cyl(C.blanco, 0.08, 0.52, 0, 0.02, 0.02, 0.86, 6),
    cyl(C.blanco, -0.2, 1.2, 0, 0.018, 0.018, 0.6, 6, [0, 0, 0.2]), cyl(C.blanco, 0.2, 1.2, 0, 0.018, 0.018, 0.6, 6, [0, 0, -0.2]),
  ], { mat: 'plastico', unique: true, hit: [[0, 0.9, 0, 0.2, 0.9, 0.15]], maps: ['colegio'] }),
  // 170
  def('carrito_libros', 'Carrito de libros', [0.9, 1.0, 0.45], [
    box(C.madera, 0, 0.12, 0, 0.88, 0.04, 0.44), box(C.madera, 0, 0.55, 0, 0.88, 0.04, 0.44),
    box(C.madera, -0.42, 0.55, 0, 0.04, 0.85, 0.44), box(C.madera, 0.42, 0.55, 0, 0.04, 0.85, 0.44),
    ...[-0.3, -0.22, -0.14, -0.04, 0.05, 0.14, 0.26].map((x, i) => box(['#ef4b4b', '#4a9df8', '#5cc96b', '#ffd23f', '#9b6bf2', '#ff9a3c', '#7fe0c0'][i], x, 0.29, 0, 0.06, 0.28 - (i % 3) * 0.03, 0.3)),
    ...[-0.32, -0.2, -0.1, 0.02, 0.12, 0.24].map((x, i) => box(['#9b6bf2', '#ffd23f', '#ef4b4b', '#4a9df8', '#5cc96b', '#ff8fc1'][i], x, 0.71, 0, 0.07, 0.27 - (i % 2) * 0.04, 0.3)),
    ...[[-0.36, -0.18], [0.36, -0.18], [-0.36, 0.18], [0.36, 0.18]].map(([x, z]) => cyl(C.negro, x, 0.05, z, 0.05, 0.05, 0.03, 8, [0, 0, H])),
  ], { mat: 'madera', maps: ['colegio'] }),
  // 171
  def('caja_tizas', 'Caja de tizas', [0.14, 0.06, 0.1], [
    box(C.amarillo, 0, 0.02, 0, 0.14, 0.04, 0.1),
    ...[-0.04, -0.013, 0.013, 0.04].map((x, i) => cyl(['#ffffff', '#ff8fc1', '#9fd8ff', '#ffd23f'][i], x, 0.045, 0, 0.01, 0.01, 0.09, 6, [H, 0, 0])),
  ], { mat: 'carton', maps: ['colegio'] }),
  // 172
  def('caballete', 'Caballete de pintura', [0.7, 1.6, 0.6], [
    box(C.maderaClara, -0.25, 0.75, 0.05, 0.04, 1.5, 0.04, [0.12, 0, 0.12]),
    box(C.maderaClara, 0.25, 0.75, 0.05, 0.04, 1.5, 0.04, [0.12, 0, -0.12]),
    box(C.maderaClara, 0, 0.7, -0.2, 0.04, 1.4, 0.04, [-0.28, 0, 0]),
    box(C.maderaClara, 0, 0.62, 0.11, 0.62, 0.04, 0.08),
    box(C.blanco, 0, 1.02, 0.08, 0.6, 0.6, 0.02, [0.12, 0, 0]),
    sph(C.rojo, -0.1, 1.08, 0.095, 0.06, [1, 1, 0.1], [0.12, 0, 0]),
    sph(C.azul, 0.1, 0.96, 0.09, 0.08, [1.3, 0.6, 0.1], [0.12, 0, 0]),
    sph(C.amarillo, 0.15, 1.18, 0.1, 0.04, [1, 1, 0.1], [0.12, 0, 0]),
  ], { mat: 'madera', maps: ['colegio'] }),
  // 173
  def('bote_pintura', 'Bote de témpera', [0.12, 0.16, 0.12], [
    cyl(C.blanco, 0, 0.065, 0, 0.055, 0.055, 0.13, 12),
    cyl(C.rojo, 0, 0.14, 0, 0.045, 0.05, 0.03, 12),
    cyl(C.rojo, 0, 0.07, 0, 0.0555, 0.0555, 0.05, 12),
  ], { mat: 'plastico', tints: TINTES_VIVOS, maps: ['colegio'] }),
  // =====================================================================
  // OFICINA (del 174 en adelante)
  // =====================================================================
  // 174
  def('teclado', 'Teclado', [0.44, 0.04, 0.15], [
    rbox(C.negro, 0, 0.015, 0, 0.44, 0.03, 0.15, 0.01),
    ...[-0.045, 0, 0.045].map((z) => box(C.grisOsc, -0.02, 0.032, z, 0.34, 0.008, 0.032)),
    box(C.grisOsc, 0.17, 0.032, 0, 0.07, 0.008, 0.12),
    box(C.grisOsc, -0.04, 0.032, 0.058, 0.16, 0.008, 0.012),
  ], { mat: 'plastico', maps: ['oficina'] }),
  // 175
  def('telefono_oficina', 'Teléfono', [0.24, 0.13, 0.22], [
    rbox(C.grisOsc, 0, 0.04, 0, 0.24, 0.08, 0.22, 0.02, [-0.2, 0, 0]),
    cap(C.negro, -0.07, 0.1, 0.0, 0.025, 0.14, [H, 0, 0]),
    { ...box('#9fd8ff', 0.05, 0.085, -0.05, 0.1, 0.004, 0.05, [-0.2, 0, 0]), e: 0.4 },
    ...[-0.0, 0.03, 0.06, 0.09].flatMap((x) => [0.02, 0.05].map((z) => box(C.gris, x, 0.08 + z * 0.15, z + 0.02, 0.02, 0.006, 0.018))),
  ], { mat: 'plastico', maps: ['oficina'] }),
  // 176
  def('auriculares', 'Auriculares', [0.2, 0.2, 0.08], [
    tor(C.negro, 0, 0.1, 0, 0.085, 0.012, [0, 0, 0], Math.PI),
    cyl(C.negro, -0.085, 0.06, 0, 0.04, 0.04, 0.035, 12, [0, 0, H]),
    cyl(C.negro, 0.085, 0.06, 0, 0.04, 0.04, 0.035, 12, [0, 0, H]),
    cyl(C.rojo, 0.105, 0.06, 0, 0.018, 0.018, 0.006, 10, [0, 0, H]),
    cyl(C.grisOsc, -0.06, 0.03, 0.03, 0.006, 0.006, 0.08, 4, [0.6, 0, 0.5]),
  ], { mat: 'plastico', maps: ['oficina'] }),
  // 177
  def('termo', 'Termo', [0.09, 0.26, 0.09], [
    cyl(C.metal, 0, 0.11, 0, 0.042, 0.042, 0.22, 14),
    cyl(C.negro, 0, 0.235, 0, 0.038, 0.042, 0.05, 14),
    cyl(C.blanco, 0, 0.11, 0, 0.0425, 0.0425, 0.04, 14),
  ], { mat: 'metal', tints: ['#ffffff', '#c8ffd8', '#ffd0d0', '#d0e4ff'], maps: ['oficina'] }),
  // 178
  def('bolsa_papel', 'Bolsa de comida', [0.28, 0.34, 0.16], [
    box('#c99a62', 0, 0.15, 0, 0.28, 0.3, 0.16),
    box('#b5854d', 0, 0.31, 0, 0.28, 0.02, 0.16),
    tor('#b5854d', 0, 0.3, 0.0, 0.05, 0.008, [0, 0, 0], Math.PI),
    cyl(C.verdeOsc, 0, 0.17, 0.081, 0.07, 0.07, 0.004, 16, [H, 0, 0]),
    cyl(C.blanco, 0, 0.17, 0.083, 0.05, 0.05, 0.004, 16, [H, 0, 0]),
  ], { mat: 'carton', maps: ['oficina'] }),
  // 179
  def('impresora', 'Impresora', [0.52, 0.34, 0.46], [
    rbox(C.blanco, 0, 0.13, 0, 0.52, 0.26, 0.46, 0.03),
    rbox(C.grisOsc, 0, 0.29, -0.04, 0.48, 0.08, 0.36, 0.02),
    box(C.papel, 0, 0.2, 0.25, 0.3, 0.01, 0.1),
    box(C.grisOsc, 0.17, 0.27, 0.19, 0.12, 0.05, 0.08),
    { ...box('#7fe0c0', 0.17, 0.296, 0.2, 0.06, 0.004, 0.03), e: 0.6 },
  ], { mat: 'plastico', maps: ['oficina'] }),
  // 180
  def('fotocopiadora', 'Fotocopiadora', [0.72, 1.12, 0.66], [
    rbox(C.gris, 0, 0.4, 0, 0.72, 0.8, 0.64, 0.03),
    ...[0.15, 0.4, 0.62].map((y) => box(C.grisOsc, 0, y, 0.322, 0.62, 0.012, 0.01)),
    rbox(C.blanco, 0, 0.92, 0, 0.72, 0.24, 0.64, 0.03),
    box(C.grisOsc, 0, 1.05, -0.02, 0.62, 0.03, 0.54),
    box(C.grisOsc, 0.22, 1.02, 0.29, 0.22, 0.06, 0.1, [-0.4, 0, 0]),
    { ...box('#7fb5f5', 0.22, 1.05, 0.31, 0.16, 0.004, 0.06, [-0.4, 0, 0]), e: 0.6 },
    box(C.papel, -0.2, 0.86, 0.33, 0.26, 0.01, 0.06),
  ], { mat: 'metal', maps: ['oficina'] }),
  // 181
  def('destructora', 'Destructora de papel', [0.38, 0.62, 0.28], [
    rbox(C.grisOsc, 0, 0.27, 0, 0.36, 0.54, 0.26, 0.03),
    rbox(C.negro, 0, 0.58, 0, 0.38, 0.08, 0.28, 0.02),
    box(C.grisOsc, 0, 0.621, 0, 0.24, 0.004, 0.02),
    box(C.papel, 0, 0.3, 0.131, 0.2, 0.2, 0.002),
  ], { mat: 'plastico', maps: ['oficina'] }),
  // 182
  def('armario_metal', 'Armario metálico', [0.92, 1.95, 0.46], [
    rbox('#8d969e', 0, 0.975, 0, 0.92, 1.95, 0.46, 0.02),
    box('#7c858d', -0.226, 0.98, 0.232, 0.44, 1.86, 0.01),
    box('#7c858d', 0.226, 0.98, 0.232, 0.44, 1.86, 0.01),
    box(C.metal, -0.03, 1.0, 0.245, 0.025, 0.18, 0.02),
    box(C.metal, 0.03, 1.0, 0.245, 0.025, 0.18, 0.02),
    box(C.papel, -0.2, 1.5, 0.238, 0.2, 0.26, 0.003),
  ], { mat: 'metal', maps: ['oficina'] }),
  // 183
  def('caja_archivo', 'Caja de archivo', [0.36, 0.27, 0.3], [
    box('#e6d3ac', 0, 0.12, 0, 0.36, 0.24, 0.3),
    box('#d7c094', 0, 0.255, 0, 0.37, 0.03, 0.31),
    box(C.papel, 0, 0.13, 0.151, 0.16, 0.08, 0.003),
    box(C.grisOsc, 0, 0.19, 0.151, 0.08, 0.025, 0.004),
  ], { mat: 'carton', maps: ['oficina'] }),
  // 184
  def('carpeta', 'Archivador de anillas', [0.08, 0.32, 0.28], [
    rbox(C.azul, 0, 0.16, 0, 0.08, 0.32, 0.28, 0.008),
    box(C.blanco, 0, 0.2, 0.141, 0.05, 0.1, 0.003),
    cyl(C.blanco, 0, 0.08, 0.141, 0.014, 0.014, 0.004, 10, [H, 0, 0]),
  ], { mat: 'carton', tints: TINTES_VIVOS, maps: ['oficina'] }),
  // 185
  def('arbol_navidad', 'Arbolito de Navidad', [0.5, 0.92, 0.5], [
    cyl(C.rojo, 0, 0.07, 0, 0.12, 0.1, 0.14, 12),
    cone(C.verdeOsc, 0, 0.36, 0, 0.25, 0.36, 9),
    cone(C.verde, 0, 0.56, 0, 0.19, 0.3, 9),
    cone(C.verdeOsc, 0, 0.73, 0, 0.12, 0.24, 9),
    ...[[0.16, 0.3, 0.1, C.rojo], [-0.14, 0.34, 0.12, C.oro], [0.05, 0.48, -0.15, C.azul], [-0.1, 0.55, -0.08, C.rojo], [0.1, 0.62, 0.07, C.oro]].map(([x, y, z, c]) => sph(c, x, y, z, 0.03)),
    { ...ico(C.oro, 0, 0.88, 0, 0.05), e: 0.6 },
  ], { mat: 'plastico', maps: ['oficina'] }),
  // 186
  def('bolsa_nevera', 'Bolsa nevera', [0.34, 0.22, 0.22], [
    rbox(C.blanco, 0, 0.1, 0, 0.34, 0.2, 0.22, 0.04),
    box(C.gris, 0, 0.2, 0, 0.3, 0.012, 0.2),
    tor(C.grisOsc, 0, 0.2, 0, 0.08, 0.01, [0, 0, 0], Math.PI),
  ], { mat: 'tela', tints: ['#ffffff', '#d0e4ff', '#ffd0e4'], maps: ['oficina'] }),
  // 187
  def('microondas', 'Microondas', [0.5, 0.3, 0.38], [
    rbox(C.blanco, 0, 0.15, 0, 0.5, 0.3, 0.38, 0.02),
    box(C.negro, -0.06, 0.15, 0.191, 0.32, 0.22, 0.01),
    box(C.grisOsc, 0.18, 0.15, 0.191, 0.1, 0.24, 0.01),
    { ...box('#7fe0c0', 0.18, 0.24, 0.197, 0.06, 0.025, 0.003), e: 0.7 },
    box(C.metal, 0.11, 0.15, 0.2, 0.015, 0.16, 0.015),
  ], { mat: 'metal', maps: ['oficina'] }),
  // 188
  def('ventilador_mesa', 'Ventilador', [0.22, 0.32, 0.14], [
    cyl(C.blanco, 0, 0.015, 0, 0.07, 0.08, 0.03, 14),
    cyl(C.blanco, 0, 0.1, 0, 0.015, 0.015, 0.16, 6),
    tor(C.rosa, 0, 0.21, 0, 0.09, 0.012),
    cyl(C.rosaClaro, 0, 0.21, 0, 0.085, 0.085, 0.02, 16, [H, 0, 0]),
    sph(C.rosa, 0, 0.21, 0.02, 0.025),
  ], { mat: 'plastico', tints: ['#ffffff', '#d0e4ff', '#c8ffd8'], maps: ['oficina'] }),
  // 189
  def('grapadora', 'Grapadora', [0.06, 0.07, 0.18], [
    rbox(C.negro, 0, 0.012, 0, 0.055, 0.024, 0.18, 0.01),
    rbox(C.rojo, 0, 0.045, -0.005, 0.05, 0.03, 0.17, 0.012, [-0.08, 0, 0]),
  ], { mat: 'metal', maps: ['oficina'] }),
  // 190
  def('pizarra_ruedas', 'Pizarra blanca', [1.4, 1.85, 0.55], [
    ...[-0.62, 0.62].flatMap((x) => [
      box(C.metal, x, 0.95, 0, 0.04, 1.8, 0.04),
      box(C.metal, x, 0.06, 0, 0.06, 0.04, 0.5),
      sph(C.negro, x, 0.035, 0.22, 0.035), sph(C.negro, x, 0.035, -0.22, 0.035),
    ]),
    rbox(C.metal, 0, 1.25, 0, 1.2, 0.85, 0.05, 0.01),
    box(C.blanco, 0, 1.25, 0.027, 1.12, 0.77, 0.004),
    box(C.azul, -0.25, 1.45, 0.03, 0.4, 0.025, 0.003), box(C.rojo, 0.1, 1.3, 0.03, 0.55, 0.025, 0.003),
    box(C.verde, -0.1, 1.12, 0.03, 0.3, 0.025, 0.003, [0, 0, 0.5]),
    box(C.metal, 0, 0.8, 0.05, 1.1, 0.03, 0.08),
  ], { mat: 'metal', hit: [[0, 0.95, 0, 0.66, 0.95, 0.06], [0, 0.06, 0, 0.68, 0.06, 0.27]], maps: ['oficina'] }),
  // 191
  def('portatil', 'Portátil', [0.34, 0.24, 0.25], [
    rbox(C.gris, 0, 0.01, 0.02, 0.34, 0.02, 0.22, 0.008),
    box(C.grisOsc, 0, 0.021, 0.03, 0.28, 0.004, 0.1),
    rbox(C.gris, 0, 0.12, -0.1, 0.34, 0.22, 0.015, 0.008, [-0.25, 0, 0]),
    { ...box('#7fb5f5', 0, 0.12, -0.091, 0.3, 0.18, 0.003, [-0.25, 0, 0]), e: 0.5 },
  ], { mat: 'plastico', maps: ['oficina'] }),
  // ----- Barco de crucero -----
  // 192
  def('salvavidas', 'Salvavidas', [0.72, 0.74, 0.16], [
    tor(C.naranja, 0, 0.37, 0, 0.28, 0.075, [0.12, 0, 0]),
    ...[0, 1, 2, 3].map((i) => tor(C.blanco, 0, 0.37, 0, 0.28, 0.078, [0.12, 0, i * H + 0.3], 0.35)),
    box(C.grisOsc, 0, 0.02, 0.02, 0.3, 0.04, 0.14),
  ], { mat: 'plastico', tints: ['#ffffff', '#ffd0d0'], maps: ['barco'] }),
  // 193
  def('tumbona', 'Tumbona', [0.68, 0.86, 1.86], [
    rbox(C.blanco, 0, 0.32, 0.2, 0.66, 0.06, 1.3, 0.03),
    rbox(C.blanco, 0, 0.58, -0.66, 0.66, 0.06, 0.62, 0.03, [-1.0, 0, 0]),
    rbox(C.celeste, 0, 0.36, 0.2, 0.6, 0.04, 1.24, 0.02),
    rbox(C.celeste, 0, 0.6, -0.62, 0.6, 0.04, 0.56, 0.02, [-1.0, 0, 0]),
    ...[[-0.28, 0.8], [0.28, 0.8], [-0.28, -0.5], [0.28, -0.5]].map(([x, z]) => box(C.metal, x, 0.15, z, 0.04, 0.3, 0.04)),
  ], { mat: 'plastico', tints: ['#ffffff', '#ffe0b0', '#d0ffd8', '#ffd0e4'], maps: ['barco'] }),
  // 194
  def('sombrilla', 'Sombrilla', [1.9, 2.3, 1.9], [
    cyl(C.grisOsc, 0, 0.05, 0, 0.22, 0.25, 0.1, 14),
    cyl(C.blanco, 0, 1.1, 0, 0.025, 0.025, 2.1, 8),
    cone(C.rojo, 0, 2.08, 0, 0.95, 0.4, 8),
    cone(C.blanco, 0, 2.1, 0, 0.6, 0.27, 8),
    sph(C.blanco, 0, 2.3, 0, 0.04),
  ], { mat: 'tela', tints: ['#ffffff', '#c8e0ff', '#fff0a0', '#c8ffd8'], hit: [[0, 1.05, 0, 0.12, 1.05, 0.12], [0, 2.1, 0, 0.9, 0.18, 0.9]], maps: ['barco'] }),
  // 195
  def('flotador', 'Flotador', [0.72, 0.2, 0.72], [
    tor(C.rosa, 0, 0.1, 0, 0.26, 0.1, [H, 0, 0]),
    sph(C.blanco, 0.2, 0.17, 0.18, 0.04),
  ], { mat: 'plastico', tints: TINTES_VIVOS, maps: ['barco'] }),
  // 196
  def('coctel', 'Cóctel', [0.12, 0.26, 0.12], [
    cyl(C.celeste, 0, 0.01, 0, 0.045, 0.05, 0.02, 12),
    cyl(C.celeste, 0, 0.06, 0, 0.012, 0.012, 0.09, 6),
    cyl('#ffb347', 0, 0.15, 0, 0.06, 0.035, 0.1, 12),
    cyl(C.rojo, 0.02, 0.2, 0, 0.004, 0.004, 0.14, 4, [0, 0, -0.4]),
    cone(C.rosa, 0.05, 0.25, 0, 0.05, 0.03, 8),
    sph(C.amarillo, -0.04, 0.2, 0.02, 0.022),
  ], { mat: 'cristal', tints: ['#ffffff', '#ffc0e0', '#c0ffd0', '#c0d8ff'], maps: ['barco'] }),
  // 197
  def('taburete', 'Taburete de bar', [0.4, 0.78, 0.4], [
    cyl(C.metal, 0, 0.02, 0, 0.18, 0.2, 0.04, 14),
    cyl(C.metal, 0, 0.38, 0, 0.03, 0.03, 0.7, 8),
    tor(C.metal, 0, 0.3, 0, 0.14, 0.012, [H, 0, 0]),
    cyl(C.rojo, 0, 0.74, 0, 0.19, 0.18, 0.08, 16),
  ], { mat: 'metal', tints: ['#ffffff', '#c8e0ff', '#ffe0a0'], maps: ['barco'] }),
  // 198
  def('timon', 'Timón', [0.96, 1.4, 0.42], [
    rbox(C.maderaOsc, 0, 0.45, -0.05, 0.36, 0.9, 0.3, 0.05),
    cyl(C.oro, 0, 0.9, 0.1, 0.06, 0.06, 0.2, 10, [H, 0, 0]),
    tor(C.madera, 0, 0.95, 0.15, 0.36, 0.035),
    tor(C.oro, 0, 0.95, 0.15, 0.12, 0.03),
    ...[0, 1, 2, 3].map((i) => box(C.madera, 0, 0.95, 0.15, 0.04, 0.92, 0.04, [0, 0, i * Math.PI / 4])),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => cyl(C.maderaOsc, Math.cos(i * Math.PI / 4) * 0.44, 0.95 + Math.sin(i * Math.PI / 4) * 0.44, 0.15, 0.025, 0.02, 0.12, 6, [0, 0, i * Math.PI / 4 - H])),
  ], { mat: 'madera', unique: true, maps: ['barco'] }),
  // 199
  def('noray', 'Noray', [0.42, 0.52, 0.42], [
    cyl(C.grisOsc, 0, 0.03, 0, 0.21, 0.21, 0.06, 14),
    cyl(C.negro, 0, 0.26, 0, 0.13, 0.15, 0.42, 14),
    cyl(C.negro, 0, 0.48, 0, 0.19, 0.16, 0.08, 14),
    tor(C.beige, 0, 0.2, 0, 0.15, 0.025, [H, 0, 0]),
  ], { mat: 'metal', maps: ['barco'] }),
  // 200
  def('rollo_cuerda', 'Rollo de cuerda', [0.62, 0.2, 0.62], [
    tor(C.beige, 0, 0.04, 0, 0.24, 0.04, [H, 0, 0]),
    tor('#d9c08f', 0, 0.1, 0, 0.21, 0.04, [H, 0, 0]),
    tor(C.beige, 0, 0.16, 0, 0.17, 0.04, [H, 0, 0]),
    cyl(C.beige, 0.2, 0.03, 0.2, 0.035, 0.035, 0.2, 6, [H, 0, 0.6]),
  ], { mat: 'tela', maps: ['barco'] }),
  // 201
  def('ancla', 'Ancla', [0.78, 1.05, 0.2], [
    cyl(C.grisOsc, 0, 0.55, 0, 0.04, 0.04, 0.9, 8),
    tor(C.grisOsc, 0, 0.97, 0, 0.07, 0.025),
    box(C.grisOsc, 0, 0.82, 0, 0.42, 0.06, 0.06),
    tor(C.grisOsc, 0, 0.3, 0, 0.3, 0.045, [0, 0, Math.PI], Math.PI),
    cone(C.grisOsc, -0.3, 0.33, 0, 0.07, 0.14, 4),
    cone(C.grisOsc, 0.3, 0.33, 0, 0.07, 0.14, 4),
    box(C.grisOsc, 0, 0.03, 0, 0.3, 0.06, 0.18),
  ], { mat: 'metal', unique: true, maps: ['barco'] }),
  // 202
  def('maleta_ruedas', 'Maleta de ruedas', [0.44, 0.92, 0.28], [
    rbox(C.azul, 0, 0.38, 0, 0.42, 0.64, 0.26, 0.05),
    ...[-0.12, 0, 0.12].map((x) => box(C.azulOsc, x, 0.38, 0.131, 0.02, 0.56, 0.01)),
    ...[-0.15, 0.15].map((x) => box(C.grisOsc, x, 0.8, -0.09, 0.02, 0.24, 0.02)),
    box(C.grisOsc, 0, 0.91, -0.09, 0.32, 0.03, 0.03),
    ...[-0.16, 0.16].map((x) => cyl(C.negro, x, 0.03, -0.09, 0.03, 0.03, 0.03, 10, [0, 0, H])),
  ], { mat: 'plastico', tints: TINTES_VIVOS, maps: ['barco'] }),
  // 203
  def('mesa_redonda', 'Mesa redonda con mantel', [1.12, 0.76, 1.12], [
    cyl(C.blanco, 0, 0.74, 0, 0.56, 0.56, 0.04, 20),
    cyl(C.blanco, 0, 0.6, 0, 0.56, 0.6, 0.26, 20),
    cyl(C.maderaOsc, 0, 0.3, 0, 0.05, 0.05, 0.6, 8),
    cyl(C.maderaOsc, 0, 0.02, 0, 0.28, 0.3, 0.04, 14),
    cyl(C.rojo, 0, 0.761, 0, 0.26, 0.26, 0.004, 16),
  ], { mat: 'tela', tints: ['#ffffff', '#fff0d8', '#e8f0ff'], hit: [[0, 0.62, 0, 0.56, 0.14, 0.56], [0, 0.24, 0, 0.12, 0.24, 0.12]], maps: ['barco'] }),
  // 204
  def('caja_madera', 'Caja de madera', [0.72, 0.62, 0.62], [
    box(C.maderaClara, 0, 0.31, 0, 0.7, 0.6, 0.6),
    ...[0.04, 0.58].map((y) => box(C.madera, 0, y, 0, 0.72, 0.07, 0.62)),
    ...[-0.32, 0.32].map((x) => box(C.madera, x, 0.31, 0, 0.07, 0.62, 0.62)),
    box(C.madera, 0, 0.31, 0.305, 0.7, 0.07, 0.02, [0, 0, 0.7]),
  ], { mat: 'madera', maps: ['barco'] }),
  // 205
  def('prismaticos', 'Prismáticos', [0.2, 0.08, 0.16], [
    cyl(C.negro, -0.05, 0.04, 0, 0.035, 0.04, 0.15, 10, [H, 0, 0]),
    cyl(C.negro, 0.05, 0.04, 0, 0.035, 0.04, 0.15, 10, [H, 0, 0]),
    box(C.grisOsc, 0, 0.04, 0, 0.06, 0.03, 0.05),
    cyl(C.celeste, -0.05, 0.04, 0.076, 0.03, 0.03, 0.004, 10, [H, 0, 0]),
    cyl(C.celeste, 0.05, 0.04, 0.076, 0.03, 0.03, 0.004, 10, [H, 0, 0]),
  ], { mat: 'plastico', maps: ['barco'] }),
  // 206
  def('carro_equipaje', 'Carro de equipaje', [0.72, 1.6, 1.1], [
    rbox(C.rojoOsc, 0, 0.12, 0, 0.7, 0.06, 1.1, 0.02),
    ...[-0.32, 0.32].map((x) => cyl(C.oro, x, 0.85, -0.5, 0.025, 0.025, 1.5, 8)),
    ...[-0.32, 0.32].map((x) => cyl(C.oro, x, 0.85, 0.5, 0.025, 0.025, 1.5, 8)),
    tor(C.oro, 0, 1.6, -0.5, 0.32, 0.025, [0, 0, 0], Math.PI),
    tor(C.oro, 0, 1.6, 0.5, 0.32, 0.025, [0, 0, 0], Math.PI),
    box(C.oro, 0, 1.58, 0, 0.04, 0.04, 1.0),
    ...[[-0.3, -0.45], [0.3, -0.45], [-0.3, 0.45], [0.3, 0.45]].map(([x, z]) => cyl(C.negro, x, 0.05, z, 0.05, 0.05, 0.04, 10, [0, 0, H])),
  ], { mat: 'metal', hit: [[0, 0.8, 0, 0.36, 0.8, 0.55]], maps: ['barco'] }),
  // 207
  def('cubitera', 'Cubitera con pie', [0.32, 0.92, 0.32], [
    cyl(C.metal, 0, 0.02, 0, 0.14, 0.16, 0.04, 12),
    cyl(C.metal, 0, 0.35, 0, 0.02, 0.02, 0.66, 6),
    cyl(C.metal, 0, 0.74, 0, 0.13, 0.1, 0.2, 14),
    cyl(C.verdeOsc, 0.03, 0.83, 0, 0.035, 0.035, 0.2, 8, [0, 0, -0.25]),
    cyl(C.oro, 0.06, 0.92, 0, 0.018, 0.018, 0.04, 6, [0, 0, -0.25]),
    ...[[-0.05, 0.04], [0.05, -0.05], [-0.04, -0.05]].map(([x, z]) => box(C.celeste, x, 0.84, z, 0.04, 0.04, 0.04, [0.3, 0.5, 0])),
  ], { mat: 'metal', maps: ['barco'] }),
  // 208
  def('boya', 'Boya', [0.5, 0.84, 0.5], [
    sph(C.rojo, 0, 0.3, 0, 0.25, [1, 1.1, 1]),
    box(C.blanco, 0, 0.32, 0, 0.51, 0.1, 0.51),
    cyl(C.grisOsc, 0, 0.66, 0, 0.03, 0.03, 0.2, 6),
    sph(C.amarillo, 0, 0.8, 0, 0.05),
  ], { mat: 'plastico', tints: ['#ffffff', '#ffe08a', '#b8ffb0'], maps: ['barco'] }),
  // 209
  def('bolsa_playa', 'Bolsa de playa', [0.44, 0.48, 0.2], [
    rbox(C.amarillo, 0, 0.17, 0, 0.42, 0.32, 0.18, 0.05),
    ...[-0.1, 0.1].map((x) => box(C.blanco, x, 0.17, 0, 0.06, 0.322, 0.182)),
    tor(C.marron, 0, 0.33, 0, 0.12, 0.012, [0, 0, 0], Math.PI),
    rbox(C.rosa, 0.1, 0.37, 0, 0.18, 0.08, 0.1, 0.03),
  ], { mat: 'tela', tints: TINTES_VIVOS, maps: ['barco'] }),
  // 210
  def('barril', 'Barril', [0.56, 0.78, 0.56], [
    cyl(C.madera, 0, 0.39, 0, 0.25, 0.25, 0.7, 14),
    cyl(C.madera, 0, 0.39, 0, 0.28, 0.28, 0.36, 14),
    ...[0.06, 0.72].map((y) => cyl(C.grisOsc, 0, y, 0, 0.255, 0.255, 0.05, 14)),
    ...[0.27, 0.51].map((y) => cyl(C.grisOsc, 0, y, 0, 0.283, 0.283, 0.04, 14)),
    cyl(C.maderaOsc, 0, 0.75, 0, 0.23, 0.23, 0.02, 14),
  ], { mat: 'madera', maps: ['barco'] }),
  // 211
  def('nevera_playa', 'Nevera portátil', [0.58, 0.44, 0.38], [
    rbox(C.azul, 0, 0.16, 0, 0.56, 0.32, 0.36, 0.04),
    rbox(C.blanco, 0, 0.35, 0, 0.58, 0.08, 0.38, 0.04),
    box(C.blanco, 0, 0.42, 0, 0.32, 0.03, 0.06),
    ...[-0.2, 0.2].map((x) => box(C.blanco, x, 0.4, 0, 0.04, 0.06, 0.04)),
  ], { mat: 'plastico', tints: ['#ffffff', '#ffb0b0', '#b0ffc0', '#ffe080'], maps: ['barco'] }),
  // 212
  def('carrito_limpieza', 'Carrito de limpieza', [0.96, 1.1, 0.52], [
    box(C.grisOsc, 0, 0.12, 0, 0.94, 0.04, 0.5),
    box(C.grisOsc, 0, 0.55, 0, 0.94, 0.04, 0.5),
    box(C.grisOsc, 0, 0.98, 0, 0.94, 0.04, 0.5),
    ...[[-0.45, -0.23], [0.45, -0.23], [-0.45, 0.23], [0.45, 0.23]].map(([x, z]) => box(C.metal, x, 0.55, z, 0.03, 1.0, 0.03)),
    rbox(C.celeste, -0.25, 0.25, 0, 0.36, 0.22, 0.36, 0.03),
    rbox(C.rosa, 0.22, 0.25, 0, 0.36, 0.22, 0.36, 0.03),
    ...[-0.3, 0, 0.3].map((x, i) => rbox([C.blanco, C.celeste, C.blanco][i], x, 0.64, 0, 0.26, 0.14, 0.36, 0.03)),
    ...[-0.32, -0.12].map((x) => cyl(C.morado, x, 1.08, 0, 0.04, 0.04, 0.16, 8)),
    rbox(C.amarillo, 0.25, 1.05, 0, 0.26, 0.1, 0.2, 0.03),
    ...[[-0.42, -0.2], [0.42, -0.2], [-0.42, 0.2], [0.42, 0.2]].map(([x, z]) => sph(C.negro, x, 0.05, z, 0.05)),
  ], { mat: 'metal', maps: ['barco'] }),
  // 213
  def('cama_camarote', 'Cama de camarote', [0.96, 0.78, 2.0], [
    rbox(C.maderaClara, 0, 0.18, 0, 0.96, 0.26, 1.96, 0.04),
    rbox(C.blanco, 0, 0.38, 0.02, 0.9, 0.16, 1.9, 0.06),
    rbox(C.celeste, 0, 0.47, 0.22, 0.94, 0.04, 1.4, 0.02),
    rbox(C.blanco, 0, 0.52, -0.76, 0.6, 0.12, 0.3, 0.06),
    rbox(C.maderaClara, 0, 0.5, -0.98, 0.96, 0.56, 0.06, 0.03),
    rbox(C.amarillo, 0.2, 0.52, 0.5, 0.22, 0.06, 0.16, 0.02),
  ], { mat: 'tela', tints: ['#ffffff', '#ffe0e0', '#e0ffe0', '#fff0c0'], maps: ['barco'] }),
  // ----- Granja -----
  // 214
  def('gallina', 'Gallina', [0.3, 0.42, 0.42], [
    sph(C.blanco, 0, 0.18, 0, 0.14, [1, 0.9, 1.3]),
    sph(C.blanco, 0, 0.32, 0.12, 0.08),
    cone(C.naranja, 0, 0.32, 0.21, 0.025, 0.06, 6, [H, 0, 0]),
    box(C.rojo, 0, 0.41, 0.12, 0.02, 0.05, 0.07),
    sph(C.rojo, 0, 0.27, 0.17, 0.02),
    cone(C.blanco, 0, 0.26, -0.17, 0.08, 0.14, 6, [-1.0, 0, 0]),
    ...[-0.05, 0.05].map((x) => box(C.naranja, x, 0.03, 0, 0.02, 0.06, 0.02)),
  ], { mat: 'tela', tints: ['#ffffff', '#ffd9a8', '#c98f55', '#5c4a3c'], maps: ['granja'] }),
  // 215
  def('vaca', 'Vaca', [0.9, 1.45, 1.9], [
    rbox(C.blanco, 0, 0.92, -0.05, 0.86, 0.66, 1.4, 0.2),
    ...[[-0.25, 0.95, 0.2], [0.2, 1.05, -0.35], [0.3, 0.85, 0.3]].map(([x, y, z]) => sph(C.negro, x * 1.45, y, z, 0.18, [0.2, 1, 1])),
    rbox(C.blanco, 0, 1.15, 0.75, 0.42, 0.42, 0.44, 0.12),
    rbox(C.rosa, 0, 1.05, 0.98, 0.36, 0.2, 0.08, 0.06),
    ...[-0.24, 0.24].map((x) => cone(C.crema, x, 1.42, 0.7, 0.04, 0.12, 6)),
    ...[-0.12, 0.12].map((x) => sph(C.negro, x, 1.22, 0.97, 0.03)),
    ...[[-0.3, -0.55], [0.3, -0.55], [-0.3, 0.45], [0.3, 0.45]].map(([x, z]) => box(C.blanco, x, 0.3, z, 0.16, 0.6, 0.16)),
    sph(C.rosa, 0, 0.56, -0.35, 0.12),
    cyl(C.blanco, 0, 0.8, -0.78, 0.02, 0.02, 0.5, 6, [0.3, 0, 0]),
  ], { mat: 'tela', unique: true, maps: ['granja'] }),
  // 216
  def('cerdo', 'Cerdo', [0.5, 0.56, 0.9], [
    sph(C.rosa, 0, 0.32, 0, 0.24, [1, 0.95, 1.7]),
    cyl(C.rosa, 0, 0.32, 0.44, 0.09, 0.09, 0.06, 12, [H, 0, 0]),
    ...[-0.04, 0.04].map((x) => sph('#c0392b', x, 0.32, 0.475, 0.018)),
    ...[-0.12, 0.12].map((x) => cone(C.rosa, x, 0.52, 0.26, 0.05, 0.08, 4)),
    ...[-0.08, 0.08].map((x) => sph(C.negro, x, 0.4, 0.38, 0.02)),
    ...[[-0.12, -0.22], [0.12, -0.22], [-0.12, 0.22], [0.12, 0.22]].map(([x, z]) => cyl(C.rosa, x, 0.06, z, 0.045, 0.045, 0.12, 8)),
    tor(C.rosa, 0, 0.38, -0.42, 0.04, 0.012),
  ], { mat: 'tela', tints: ['#ffffff', '#ffd0d0', '#e8c8b0'], maps: ['granja'] }),
  // 217
  def('oveja', 'Oveja', [0.56, 0.82, 0.96], [
    ...[[0, 0.5, 0, 0.26], [0.14, 0.58, 0.2, 0.18], [-0.14, 0.58, 0.2, 0.18], [0.14, 0.58, -0.22, 0.18], [-0.14, 0.58, -0.22, 0.18], [0, 0.68, 0, 0.2]].map(([x, y, z, r]) => ico(C.blanco, x, y, z, r)),
    sph(C.negro, 0, 0.62, 0.4, 0.12, [0.85, 1, 1.2]),
    ...[-0.12, 0.12].map((x) => sph(C.negro, x, 0.66, 0.36, 0.06, [1.4, 0.5, 0.6])),
    ...[[-0.14, -0.25], [0.14, -0.25], [-0.14, 0.25], [0.14, 0.25]].map(([x, z]) => box(C.negro, x, 0.16, z, 0.07, 0.32, 0.07)),
  ], { mat: 'tela', maps: ['granja'] }),
  // 218
  def('bala_paja', 'Bala de paja', [0.95, 0.48, 0.48], [
    rbox('#f0cf6a', 0, 0.24, 0, 0.95, 0.48, 0.48, 0.05),
    ...[-0.25, 0.25].map((x) => box('#c98f55', x, 0.24, 0, 0.02, 0.49, 0.49)),
    box('#e0bb50', 0, 0.481, 0.1, 0.9, 0.004, 0.04), box('#e0bb50', 0, 0.481, -0.12, 0.9, 0.004, 0.04),
  ], { mat: 'tela', maps: ['granja'] }),
  // 219
  def('bala_redonda', 'Rollo de paja', [1.2, 1.2, 1.2], [
    cyl('#f0cf6a', 0, 0.6, 0, 0.6, 0.6, 1.2, 20, [0, 0, H]),
    cyl('#e0bb50', 0.601, 0.6, 0, 0.45, 0.45, 0.005, 20, [0, 0, H]),
    cyl('#e0bb50', -0.601, 0.6, 0, 0.45, 0.45, 0.005, 20, [0, 0, H]),
    tor('#d9a74a', 0.602, 0.6, 0, 0.25, 0.02, [0, H, 0]),
  ], { mat: 'tela', maps: ['granja'] }),
  // 220
  def('saco', 'Saco de grano', [0.46, 0.62, 0.32], [
    rbox(C.beige, 0, 0.27, 0, 0.44, 0.54, 0.3, 0.1),
    cyl(C.beige, 0, 0.56, 0, 0.08, 0.14, 0.1, 10),
    tor(C.marron, 0, 0.58, 0, 0.08, 0.012, [H, 0, 0]),
    box(C.rojo, 0, 0.3, 0.151, 0.2, 0.12, 0.004),
  ], { mat: 'tela', maps: ['granja'] }),
  // 221
  def('lechera', 'Lechera', [0.36, 0.7, 0.36], [
    cyl(C.metal, 0, 0.24, 0, 0.17, 0.18, 0.48, 16),
    cyl(C.metal, 0, 0.53, 0, 0.1, 0.17, 0.1, 16),
    cyl(C.metal, 0, 0.62, 0, 0.1, 0.1, 0.08, 14),
    cyl(C.gris, 0, 0.67, 0, 0.12, 0.12, 0.04, 14),
    ...[-0.18, 0.18].map((x) => tor(C.gris, x, 0.48, 0, 0.04, 0.012, [0, H, 0])),
  ], { mat: 'metal', maps: ['granja'] }),
  // 222
  def('cesta_huevos', 'Cesta de huevos', [0.34, 0.28, 0.28], [
    cyl(C.maderaClara, 0, 0.07, 0, 0.16, 0.13, 0.14, 12),
    tor(C.madera, 0, 0.14, 0, 0.12, 0.012, [0, 0, 0], Math.PI),
    ...[[-0.06, -0.03], [0.05, -0.05], [0, 0.06], [0.07, 0.04], [-0.07, 0.05]].map(([x, z]) => sph(C.crema, x, 0.15, z, 0.04, [1, 1.3, 1])),
  ], { mat: 'madera', maps: ['granja'] }),
  // 223
  def('espantapajaros', 'Espantapájaros', [1.2, 1.95, 0.34], [
    box(C.maderaOsc, 0, 0.9, 0, 0.06, 1.8, 0.06),
    box(C.maderaOsc, 0, 1.35, 0, 1.2, 0.06, 0.06),
    rbox(C.azul, 0, 1.15, 0, 0.5, 0.6, 0.26, 0.08),
    ...[-0.4, 0.4].map((x) => rbox(C.azul, x, 1.35, 0, 0.36, 0.16, 0.16, 0.06)),
    sph(C.beige, 0, 1.65, 0, 0.14),
    cyl('#e0bb50', 0, 1.79, 0, 0.26, 0.26, 0.03, 14),
    cyl('#e0bb50', 0, 1.86, 0, 0.12, 0.14, 0.14, 12),
    ...[-0.05, 0.05].map((x) => sph(C.negro, x, 1.68, 0.13, 0.02)),
    cone(C.naranja, 0, 1.63, 0.16, 0.025, 0.08, 6, [H, 0, 0]),
    box(C.rojo, 0, 1.2, 0.131, 0.12, 0.12, 0.004),
  ], { mat: 'tela', unique: true, hit: [[0, 0.6, 0, 0.08, 0.6, 0.08], [0, 1.45, 0, 0.6, 0.5, 0.15]], maps: ['granja'] }),
  // 224
  def('abrevadero', 'Abrevadero', [1.4, 0.5, 0.56], [
    rbox(C.grisOsc, 0, 0.27, 0, 1.4, 0.46, 0.56, 0.04),
    box('#5fb8e0', 0, 0.44, 0, 1.3, 0.02, 0.46),
    ...[-0.6, 0.6].map((x) => box(C.negro, x, 0.03, 0, 0.1, 0.06, 0.5)),
  ], { mat: 'metal', maps: ['granja'] }),
  // 225
  def('farol', 'Farol', [0.22, 0.42, 0.22], [
    box(C.negro, 0, 0.02, 0, 0.2, 0.04, 0.2),
    { ...cyl('#ffd98a', 0, 0.16, 0, 0.07, 0.07, 0.22, 10), e: 0.7 },
    ...[[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]].map(([x, z]) => box(C.negro, x, 0.16, z, 0.02, 0.24, 0.02)),
    cone(C.negro, 0, 0.32, 0, 0.12, 0.08, 4),
    tor(C.negro, 0, 0.38, 0, 0.04, 0.01),
  ], { mat: 'metal', maps: ['granja'] }),
  // 226
  def('rueda_carro', 'Rueda de carro', [1.0, 1.0, 0.16], [
    tor(C.madera, 0, 0.5, 0, 0.44, 0.05),
    tor(C.grisOsc, 0, 0.5, 0, 0.48, 0.02),
    cyl(C.maderaOsc, 0, 0.5, 0, 0.08, 0.08, 0.14, 10, [H, 0, 0]),
    ...[0, 1, 2, 3, 4, 5].map((i) => box(C.madera, 0, 0.5, 0, 0.04, 0.86, 0.04, [0, 0, i * Math.PI / 6])),
  ], { mat: 'madera', maps: ['granja'] }),
  // 227
  def('tocon', 'Tocón', [0.56, 0.46, 0.56], [
    cyl(C.marron, 0, 0.22, 0, 0.24, 0.28, 0.44, 12),
    cyl(C.maderaClara, 0, 0.441, 0, 0.23, 0.23, 0.01, 12),
    tor(C.madera, 0, 0.445, 0, 0.12, 0.012, [H, 0, 0]),
    box(C.verde, 0.2, 0.06, 0.18, 0.12, 0.08, 0.12),
  ], { mat: 'madera', maps: ['granja'] }),
  // 228
  def('lenya', 'Montón de leña', [1.1, 0.62, 0.5], [
    ...[0, 1, 2].flatMap((r) => [0, 1, 2, 3].slice(0, 4 - r).map((i) => cyl(i % 2 ? C.madera : C.maderaClara, -0.39 + (r * 0.13) + i * 0.26, 0.12 + r * 0.2, 0, 0.11, 0.11, 0.5, 9, [H, 0, 0]))),
  ], { mat: 'madera', maps: ['granja'] }),
  // 229
  def('girasol', 'Girasol', [0.5, 1.6, 0.3], [
    cyl(C.verdeOsc, 0, 0.7, 0, 0.025, 0.03, 1.4, 6),
    ...[-1, 1].map((sg) => sph(C.verde, sg * 0.1, 0.7, 0, 0.09, [1.4, 0.3, 0.8])),
    cyl('#7a4a2a', 0, 1.42, 0.04, 0.12, 0.12, 0.05, 14, [1.3, 0, 0]),
    ...Array.from({ length: 10 }, (_, i) => sph(C.amarillo, Math.cos(i * 0.628) * 0.17, 1.42 + Math.sin(i * 0.628) * 0.17, 0.02, 0.07, [1, 1, 0.3])),
  ], { mat: 'tela', hit: [[0, 0.7, 0, 0.06, 0.7, 0.06], [0, 1.42, 0, 0.25, 0.25, 0.08]], maps: ['granja'] }),
  // 230
  def('horca', 'Horca', [0.32, 1.6, 0.12], [
    cyl(C.madera, 0, 0.62, 0, 0.022, 0.022, 1.24, 6),
    box(C.grisOsc, 0, 1.26, 0, 0.26, 0.04, 0.04),
    ...[-0.11, 0, 0.11].map((x) => cone(C.grisOsc, x, 1.44, 0, 0.015, 0.32, 4)),
    box(C.madera, 0, 0.02, 0, 0.3, 0.04, 0.1),
  ], { mat: 'metal', maps: ['granja'] }),
  // 231
  def('caja_zanahorias', 'Caja de zanahorias', [0.5, 0.3, 0.36], crate(C.naranja, C.naranja).map((p) => (p.s === 'sph' ? { ...p, s: 'cone', d: [0.035, 0.2], r: [Math.PI, 0, 0.4] } : p)), { mat: 'madera', maps: ['granja'] }),
  // 232
  def('perro', 'Perro', [0.32, 0.56, 0.68], [
    sph(C.maderaClara, 0, 0.32, -0.04, 0.14, [1, 0.95, 1.8]),
    sph(C.maderaClara, 0, 0.46, 0.24, 0.11),
    rbox(C.maderaClara, 0, 0.43, 0.34, 0.09, 0.08, 0.1, 0.03),
    sph(C.negro, 0, 0.45, 0.39, 0.025),
    ...[-0.08, 0.08].map((x) => sph(C.marron, x, 0.5, 0.2, 0.05, [0.5, 1.4, 0.8])),
    ...[[-0.07, -0.18], [0.07, -0.18], [-0.07, 0.14], [0.07, 0.14]].map(([x, z]) => cyl(C.maderaClara, x, 0.1, z, 0.035, 0.035, 0.2, 6)),
    cyl(C.maderaClara, 0, 0.42, -0.3, 0.02, 0.025, 0.2, 6, [-0.7, 0, 0]),
    box(C.rojo, 0, 0.42, 0.18, 0.18, 0.04, 0.04),
  ], { mat: 'tela', tints: ['#ffffff', '#c09070', '#706050', '#fff0d0'], maps: ['granja'] }),
];

// Objetos que también aparecen en otros mapas (la etiqueta «maps» es informativa: no viaja por la red)
const TAMBIEN = {
  granja: ['calabaza', 'regadera', 'carretilla', 'cubo', 'maceta', 'banco_jardin', 'caja_manzanas', 'lechuga', 'sandia', 'cesta_mimbre',
    'pajarera', 'seta_jardin', 'caja_carton', 'palet', 'bidon', 'barril', 'caja_madera', 'rollo_cuerda', 'tetera', 'taza', 'olla', 'sarten',
    'horno', 'nevera', 'mesa_comedor', 'silla', 'sofa', 'sillon', 'mesa_centro', 'lampara_pie', 'lamparita', 'reloj_pared', 'reloj_pie',
    'estanteria', 'libro', 'libros_pila', 'cama', 'mesilla', 'armario', 'comoda', 'cesta_ropa', 'tele', 'radio', 'mecedora', 'jarron',
    'frutero', 'tarro', 'barra_pan', 'queso', 'caja_huevos', 'botella_leche', 'galletero', 'cojin', 'gato_peluche', 'patito', 'maleta',
    'lavadora', 'tabla_planchar', 'inodoro', 'lavabo', 'toalla', 'bote_champu', 'zapatillas', 'perchero', 'paraguero', 'cubo_fregona',
    'pina', 'pelota', 'triciclo', 'bici_infantil', 'cubo_playa', 'contenedor', 'cono_trafico', 'baul', 'osito', 'tostadora', 'maceta',
    'mochila', 'ovillo', 'lata', 'garrafa', 'botella_agua', 'tumbona', 'sombrilla', 'nevera_playa', 'boya', 'farol', 'caballito'],
  barco: ['cama', 'mesilla', 'lamparita', 'maleta', 'toalla', 'armario', 'cojin', 'lavadora', 'cesta_ropa', 'tabla_planchar', 'piano',
    'silla', 'sofa', 'sillon', 'mesa_centro', 'maceta', 'papelera', 'extintor', 'banco_jardin', 'caja_carton', 'palet', 'palet_cajas',
    'bidon', 'cubo', 'cubo_fregona', 'frutero', 'tarta', 'botella_agua', 'taza', 'tetera', 'bandeja', 'pelota', 'cubo_playa',
    'barco_juguete', 'libros_pila', 'libro', 'tele', 'monitor', 'silla_oficina', 'maquina_bebidas', 'contenedor', 'cono_trafico',
    'carretilla_mano', 'lavabo', 'bote_champu', 'zapatillas', 'perchero', 'jarron', 'lampara_pie', 'reloj_pared', 'cafetera',
    'galletero', 'platanos', 'sandia', 'pina', 'queso', 'tarta', 'trofeo', 'globo_terraqueo', 'osito', 'estanteria', 'telefono_oficina',
    'botella_leche', 'mochila', 'dispensador_agua', 'mesa_oficina', 'caja_regalo', 'rosquilla', 'paraguero', 'gato_peluche',
    'mesa_comedor', 'olla', 'sarten', 'horno', 'nevera', 'caja_manzanas', 'caja_naranjas', 'ketchup', 'lata', 'teclado', 'carpeta',
    'portatil', 'termo', 'auriculares', 'caja_archivo', 'armario_metal', 'cuaderno', 'patito', 'bolsa_compra', 'garrafa', 'caja_registradora', 'tambor', 'guitarra_juguete', 'jamon'],
  colegio: ['globo_terraqueo', 'libro', 'papelera', 'reloj_pared', 'libros_pila', 'mochila', 'monitor', 'estanteria', 'olla', 'cafetera',
    'mesa_comedor', 'brick_leche', 'contenedor', 'mesa_oficina', 'silla_oficina', 'maceta', 'extintor', 'dispensador_agua', 'pelota',
    'cono_trafico', 'silla', 'sofa', 'archivador', 'bici_infantil', 'patinete', 'banco_jardin', 'caja_carton', 'cubo', 'cubo_playa'],
  super: ['maceta', 'libros_pila', 'cubo', 'caja_carton', 'papelera', 'galletero', 'banco_jardin', 'cafetera', 'botella_leche', 'tarro'],
  oficina: ['monitor', 'silla_oficina', 'mesa_oficina', 'archivador', 'dispensador_agua', 'maceta', 'extintor', 'papelera', 'taza',
    'mochila', 'fiambrera', 'cuaderno', 'bote_lapices', 'libros_pila', 'libro', 'estanteria', 'cafetera', 'nevera', 'mesa_comedor', 'silla',
    'sofa', 'sillon', 'mesa_centro', 'maquina_bebidas', 'botella_agua', 'garrafa', 'caja_carton', 'cubo_fregona', 'inodoro', 'lavabo',
    'rollo_papel', 'reloj_pared', 'banco_jardin', 'cono_trafico', 'contenedor', 'tele', 'manzana', 'brick_leche', 'platanos', 'caja_regalo',
    'paraguero', 'perchero', 'lampara_pie', 'cubo', 'palet', 'bidon', 'cesta_mimbre', 'botella_leche', 'galletero', 'trofeo', 'bici_infantil'],
  jugueteria: ['maceta', 'muneca', 'gato_peluche', 'cubo', 'caja_carton', 'baul', 'caballito', 'papelera', 'banco_jardin', 'patito',
    'palet', 'palet_cajas', 'cubo_fregona', 'carretilla_mano', 'cono_trafico', 'contenedor'],
};
for (const [mapa, ids] of Object.entries(TAMBIEN)) {
  for (const id of ids) { const d = PROPS.find((p) => p.id === id); if (d && !d.maps.includes(mapa)) d.maps.push(mapa); }
}

// Índices por id de texto
export const PROP_INDEX = Object.fromEntries(PROPS.map((p, i) => [p.id, i]));
export const propById = (id) => PROPS[PROP_INDEX[id]];

// Medidas mínimas del cuerpo de un jugador disfrazado (para que no se cuele por rendijas imposibles)
export const MIN_PROP_BODY = 0.18;

// Medio-tamaño del cuerpo de un jugador disfrazado de este tipo: [hx, h, hz]
export function propBodySize(typeIndex) {
  const p = PROPS[typeIndex];
  return [
    Math.max(MIN_PROP_BODY, p.size[0]) / 2,
    Math.max(MIN_PROP_BODY, p.size[1]),
    Math.max(MIN_PROP_BODY, p.size[2]) / 2,
  ];
}

// Ruido que hace un objeto al moverse (0..1): los grandes hacen más ruido
export function moveNoise(typeIndex) {
  const [w, h, d] = PROPS[typeIndex].size;
  return Math.min(1, Math.cbrt(w * h * d) / 1.1);
}

// Sonidos de silbido (lista de red: solo crece por el final)
export const WHISTLES = ['pitido', 'pedo', 'claxon', 'risa', 'cuac', 'boing', 'grillo', 'trompeta'];
export const WHISTLE_NAMES = ['Pitido', 'Pedorreta', 'Claxon', 'Risa', 'Cuac', 'Boing', 'Grillo', 'Trompetilla'];
