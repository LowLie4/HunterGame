// Decoración que NO se puede copiar (árboles, cuadros, alfombras…). Módulo puro: piezas como datos.
// Igual formato de piezas que props.js. No viaja por la red (cada cliente la genera igual).

const box = (c, x, y, z, w, h, d, r) => ({ s: 'box', c, p: [x, y, z], d: [w, h, d], r });
const rbox = (c, x, y, z, w, h, d, q = 0.03, r) => ({ s: 'rbox', c, p: [x, y, z], d: [w, h, d], q, r });
const cyl = (c, x, y, z, rt, rb, h, n = 12, r) => ({ s: 'cyl', c, p: [x, y, z], d: [rt, rb, h], n, r });
const sph = (c, x, y, z, rad, k, r) => ({ s: 'sph', c, p: [x, y, z], d: [rad], k, r });
const ico = (c, x, y, z, rad, k, r) => ({ s: 'ico', c, p: [x, y, z], d: [rad], k, r });
const cone = (c, x, y, z, rad, h, n = 12, r) => ({ s: 'cone', c, p: [x, y, z], d: [rad, h], n, r });

export const DECOR = {
  arbol: { ground: true, parts: [
    cyl('#8a5126', 0, 1.0, 0, 0.16, 0.22, 2.0, 8),
    ico('#4cbf5a', 0, 2.6, 0, 1.2, [1, 0.9, 1]),
    ico('#5fd36b', 0.5, 3.2, 0.2, 0.8),
    ico('#3fae4f', -0.5, 3.0, -0.3, 0.85),
  ] },
  pino: { ground: true, parts: [
    cyl('#8a5126', 0, 0.6, 0, 0.14, 0.18, 1.2, 8),
    cone('#2e9e5b', 0, 1.8, 0, 1.0, 1.6, 8),
    cone('#3fb86a', 0, 2.7, 0, 0.75, 1.3, 8),
    cone('#5cc96b', 0, 3.5, 0, 0.45, 1.0, 8),
  ] },
  arbusto: { ground: true, parts: [
    ico('#4cbf5a', 0, 0.4, 0, 0.55, [1.2, 0.8, 1]),
    ico('#5fd36b', 0.35, 0.5, 0.1, 0.35),
    sph('#ff8fc1', 0.2, 0.75, 0.3, 0.06), sph('#ffd23f', -0.3, 0.65, 0.25, 0.06), sph('#ff8fc1', -0.1, 0.8, -0.2, 0.06),
  ] },
  flores: { fine: true, ground: true, parts: [
    ...[[0, 0], [0.25, 0.1], [-0.2, 0.15], [0.1, -0.22], [-0.15, -0.18]].flatMap(([x, z], i) => [
      cyl('#2e9e5b', x, 0.12, z, 0.01, 0.01, 0.24, 4),
      sph(['#ef4b4b', '#ffd23f', '#ff8fc1', '#9b6bf2', '#ffffff'][i], x, 0.26, z, 0.05, [1, 0.6, 1]),
    ]),
  ] },
  cuadro: { fine: true, parts: [
    box('#c17f3e', 0, 0, 0, 0.7, 0.55, 0.04),
    box('#9fd8ff', 0, 0.05, 0.022, 0.6, 0.35, 0.01),
    box('#5cc96b', 0, -0.13, 0.022, 0.6, 0.1, 0.01),
    sph('#ffd23f', 0.18, 0.12, 0.025, 0.05, [1, 1, 0.2]),
  ] },
  cuadro_retrato: { fine: true, parts: [
    rbox('#ffc94a', 0, 0, 0, 0.42, 0.55, 0.04, 0.02),
    box('#ffe0d0', 0, 0, 0.022, 0.32, 0.44, 0.01),
    sph('#ffd3b0', 0, 0.04, 0.03, 0.08, [1, 1.1, 0.2]),
    sph('#9aa5b1', 0, 0.1, 0.03, 0.09, [1.1, 0.7, 0.2]),
    box('#9b6bf2', 0, -0.16, 0.028, 0.22, 0.12, 0.01),
  ] },
  alfombra: { fine: true, parts: [
    rbox('#e85d75', 0, 0.006, 0, 2.6, 0.012, 1.8, 0.006),
    rbox('#ffd23f', 0, 0.008, 0, 2.2, 0.012, 1.4, 0.006),
    rbox('#4a9df8', 0, 0.01, 0, 1.6, 0.012, 0.9, 0.006),
  ] },
  alfombra_redonda: { fine: true, parts: [
    cyl('#7fe0c0', 0, 0.006, 0, 1.0, 1.0, 0.012, 20),
    cyl('#fff8ee', 0, 0.009, 0, 0.7, 0.7, 0.012, 20),
    cyl('#9b6bf2', 0, 0.012, 0, 0.35, 0.35, 0.012, 20),
  ] },
  lampara_techo: { fine: true, parts: [
    cyl('#5c6670', 0, -0.2, 0, 0.01, 0.01, 0.4, 4),
    cyl('#ffe9c4', 0, -0.5, 0, 0.12, 0.3, 0.22, 14),
    { ...sph('#fff3b0', 0, -0.6, 0, 0.07), e: 0.9 },
  ] },
  cortina: { fine: true, parts: [
    box('#ff8fc1', -0.62, 0, 0, 0.3, 1.3, 0.05),
    box('#ff8fc1', 0.62, 0, 0, 0.3, 1.3, 0.05),
    cyl('#c17f3e', 0, 0.68, 0, 0.02, 0.02, 1.7, 6, [0, 0, Math.PI / 2]),
  ] },
  buzon: { ground: true, parts: [
    cyl('#8a5126', 0, 0.5, 0, 0.04, 0.04, 1.0, 6),
    rbox('#ef4b4b', 0, 1.1, 0, 0.22, 0.25, 0.4, 0.08),
  ] },
  farola: { ground: true, parts: [
    cyl('#33292b', 0, 1.4, 0, 0.05, 0.08, 2.8, 8),
    { ...sph('#fff3b0', 0, 2.95, 0, 0.18), e: 0.9 },
    cone('#33292b', 0, 3.15, 0, 0.22, 0.18, 8),
  ] },
  // Seto recortado de 2 m (lleva una caja de colisión aparte, ver MapBuilder.hedge)
  seto: { ground: true, rough: 0.95, parts: [
    rbox('#3f9e46', 0, 0.5, 0, 2.0, 1.0, 0.8, 0.28),
    ico('#4cbf5a', -0.6, 0.95, 0.05, 0.28, [1.3, 0.6, 1.1]),
    ico('#58c560', 0.1, 0.98, -0.08, 0.3, [1.4, 0.55, 1.1]),
    ico('#4cbf5a', 0.7, 0.94, 0.06, 0.26, [1.3, 0.6, 1.1]),
    sph('#ff8fc1', -0.4, 0.6, 0.41, 0.045), sph('#ffffff', 0.3, 0.75, 0.41, 0.045), sph('#ffd23f', 0.75, 0.45, -0.41, 0.045),
    sph('#ffffff', -0.8, 0.4, -0.41, 0.045),
  ] },
};
