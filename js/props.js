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
];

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
