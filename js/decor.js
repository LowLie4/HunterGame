// Decoración que NO se puede copiar (árboles, cuadros, alfombras…). Módulo puro: piezas como datos.
// Igual formato de piezas que props.js. No viaja por la red (cada cliente la genera igual).

const box = (c, x, y, z, w, h, d, r) => ({ s: 'box', c, p: [x, y, z], d: [w, h, d], r });
const rbox = (c, x, y, z, w, h, d, q = 0.03, r) => ({ s: 'rbox', c, p: [x, y, z], d: [w, h, d], q, r });
const cyl = (c, x, y, z, rt, rb, h, n = 12, r) => ({ s: 'cyl', c, p: [x, y, z], d: [rt, rb, h], n, r });
const sph = (c, x, y, z, rad, k, r) => ({ s: 'sph', c, p: [x, y, z], d: [rad], k, r });
const ico = (c, x, y, z, rad, k, r) => ({ s: 'ico', c, p: [x, y, z], d: [rad], k, r });
const cone = (c, x, y, z, rad, h, n = 12, r) => ({ s: 'cone', c, p: [x, y, z], d: [rad, h], n, r });
const tor = (c, x, y, z, rad, tube, r, a) => ({ s: 'tor', c, p: [x, y, z], d: [rad, tube], r, a });
const cap = (c, x, y, z, rad, len, r) => ({ s: 'cap', c, p: [x, y, z], d: [rad, len], r });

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
  // ----- Supermercado -----
  // Coche aparcado (lleva colisión aparte, ver MapBuilder.car)
  coche: { ground: true, parts: [
    rbox('#ffffff', 0, 0.55, 0, 1.8, 0.7, 4.0, 0.25),
    rbox('#ffffff', 0, 1.15, -0.2, 1.6, 0.6, 2.2, 0.22),
    box('#9fd8ff', 0, 1.15, 0.92, 1.45, 0.45, 0.05, [-0.45, 0, 0]),
    box('#9fd8ff', 0, 1.15, -1.32, 1.45, 0.42, 0.05, [0.45, 0, 0]),
    box('#9fd8ff', 0.81, 1.15, -0.2, 0.02, 0.4, 1.9),
    box('#9fd8ff', -0.81, 1.15, -0.2, 0.02, 0.4, 1.9),
    ...[[-0.82, 1.3], [0.82, 1.3], [-0.82, -1.3], [0.82, -1.3]].flatMap(([x, z]) => [
      cyl('#33292b', x, 0.34, z, 0.34, 0.34, 0.24, 14, [0, 0, Math.PI / 2]),
      cyl('#d7dde3', x * 1.04, 0.34, z, 0.16, 0.16, 0.2, 10, [0, 0, Math.PI / 2]),
    ]),
    { ...sph('#fff3b0', 0.6, 0.62, 2.0, 0.12, [1, 0.7, 0.3]), e: 0.6 },
    { ...sph('#fff3b0', -0.6, 0.62, 2.0, 0.12, [1, 0.7, 0.3]), e: 0.6 },
    sph('#ef4b4b', 0.65, 0.65, -2.0, 0.1, [1, 0.6, 0.3]), sph('#ef4b4b', -0.65, 0.65, -2.0, 0.1, [1, 0.6, 0.3]),
    box('#5c6670', 0, 0.32, 2.02, 1.7, 0.16, 0.08), box('#5c6670', 0, 0.32, -2.02, 1.7, 0.16, 0.08),
  ] },
  // Fluorescente colgado del techo (el origen está en el techo)
  fluorescente: { fine: true, parts: [
    cyl('#5c6670', -0.6, -0.15, 0, 0.008, 0.008, 0.3, 4), cyl('#5c6670', 0.6, -0.15, 0, 0.008, 0.008, 0.3, 4),
    box('#e8edf2', 0, -0.32, 0, 1.6, 0.06, 0.26),
    { ...box('#f4fbff', 0, -0.36, 0, 1.5, 0.03, 0.18), e: 0.95 },
  ] },
  // Letrero luminoso del súper (centrado en su parte de atrás, mirando a +z)
  letrero_super: { parts: [
    rbox('#4a9df8', 0, 0, 0.1, 6.0, 1.1, 0.2, 0.1),
    { ...rbox('#ffffff', 0, 0, 0.21, 5.6, 0.8, 0.04, 0.08), e: 0.5 },
    ...[-2.2, -1.1, 0, 1.1, 2.2].map((x, i) => ({ ...sph(['#ef4b4b', '#ffd23f', '#5cc96b', '#ff9a3c', '#9b6bf2'][i], x, 0, 0.24, 0.3, [1, 1, 0.2]), e: 0.4 })),
  ] },
  // Raya blanca del aparcamiento
  raya: { fine: true, ground: true, parts: [box('#f4f4f4', 0, 0.006, 0, 0.12, 0.012, 4.6)] },
  // Cartel colgante de pasillo
  cartel_pasillo: { fine: true, parts: [
    cyl('#5c6670', -0.4, -0.3, 0, 0.006, 0.006, 0.6, 4), cyl('#5c6670', 0.4, -0.3, 0, 0.006, 0.006, 0.6, 4),
    rbox('#ffd23f', 0, -0.75, 0, 1.2, 0.4, 0.05, 0.05),
    box('#33292b', 0, -0.75, 0.03, 0.7, 0.08, 0.01), box('#33292b', 0, -0.75, -0.03, 0.7, 0.08, 0.01),
  ] },
  // ----- Juguetería de noche -----
  // Estrella colgante que brilla (el origen está en el techo)
  estrella_colgante: { fine: true, parts: [
    cyl('#c9c2e8', 0, -0.4, 0, 0.004, 0.004, 0.8, 4),
    ...[0, 1, 2, 3, 4].map((i) => ({ ...cone('#ffe14d', Math.sin(i * 1.2566) * 0.12, -0.95 + Math.cos(i * 1.2566) * 0.12, 0, 0.07, 0.16, 4, [0, 0, -i * 1.2566]), e: 0.95 })),
    { ...sph('#ffe14d', 0, -0.95, 0, 0.1, [1, 1, 0.45]), e: 0.95 },
  ] },
  // Luna de papel colgante
  luna_colgante: { fine: true, parts: [
    cyl('#c9c2e8', 0, -0.5, 0, 0.004, 0.004, 1.0, 4),
    { ...sph('#fff3b0', 0, -1.3, 0, 0.32, [1, 1, 0.35]), e: 0.95 },
  ] },
  // Letrero de neón de la juguetería (mirando a +z)
  neon_tienda: { parts: [
    rbox('#3a2a66', 0, 0, 0.06, 5.2, 1.2, 0.12, 0.12),
    ...[-1.9, -0.95, 0, 0.95, 1.9].map((x, i) => ({ ...tor(['#ff8fc1', '#7fe0ff', '#ffe14d', '#9be8a8', '#d8b4ff'][i], x, 0, 0.14, 0.3, 0.05), e: 1 })),
    { ...box('#ff8fc1', 0, -0.48, 0.14, 4.6, 0.06, 0.04), e: 1 },
  ] },
  // Tejado cónico de torre de castillo con banderín
  torre_tejado: { parts: [
    cone('#ef4b4b', 0, 0.45, 0, 0.64, 0.9, 8),
    cyl('#5c6670', 0, 1.05, 0, 0.012, 0.012, 0.4, 4),
    box('#ffd23f', 0.12, 1.15, 0, 0.22, 0.14, 0.01),
  ] },
  // Ventana encendida de un edificio lejano (decoración del fondo)
  ventana_luz: { fine: true, parts: [{ ...box('#ffd98a', 0, 0, 0, 1.0, 1.2, 0.04), e: 0.8 }] },
  // ----- Colegio -----
  // Pizarra verde con marco y bandeja (centrada, mirando a +z)
  pizarra: { fine: true, parts: [
    box('#c17f3e', 0, 0, 0.02, 3.0, 1.3, 0.04),
    box('#2e7d5b', 0, 0, 0.045, 2.84, 1.14, 0.01),
    box('#ffffff', -0.8, 0.2, 0.052, 0.6, 0.03, 0.004), box('#ffffff', -0.6, 0.05, 0.052, 0.9, 0.03, 0.004),
    box('#ffd23f', 0.5, 0.15, 0.052, 0.04, 0.4, 0.004, [0, 0, 0.6]), box('#ffffff', 0.7, -0.15, 0.052, 0.5, 0.03, 0.004),
    box('#c17f3e', 0, -0.68, 0.08, 2.9, 0.04, 0.12),
  ] },
  // Tablón de corcho con papeles
  tablon: { fine: true, parts: [
    box('#c17f3e', 0, 0, 0.02, 1.6, 1.0, 0.04),
    box('#d9a868', 0, 0, 0.042, 1.5, 0.9, 0.01),
    ...[[-0.5, 0.2, '#ffffff'], [-0.1, 0.25, '#fff3b0'], [0.35, 0.15, '#9fd8ff'], [-0.35, -0.2, '#ffd0e4'], [0.2, -0.22, '#ffffff'], [0.55, -0.15, '#c8f5c0']].map(([x, y, c]) => box(c, x, y, 0.05, 0.3, 0.36, 0.005)),
  ] },
  // Canasta de baloncesto exterior con poste (lleva colisión aparte)
  canasta: { ground: true, parts: [
    cyl('#5c6670', 0, 1.5, -0.6, 0.07, 0.08, 3.0, 10),
    box('#5c6670', 0, 2.95, -0.35, 0.08, 0.08, 0.55),
    box('#ffffff', 0, 3.05, -0.05, 1.6, 1.05, 0.05),
    box('#ef4b4b', 0, 2.85, -0.02, 0.55, 0.42, 0.01),
    box('#ffffff', 0, 2.85, -0.015, 0.47, 0.34, 0.01),
    tor('#ff9a3c', 0, 2.75, 0.22, 0.22, 0.018, [Math.PI / 2, 0, 0]),
  ] },
  // Canasta de pared del gimnasio (el origen es la pared)
  canasta_pared: { parts: [
    box('#5c6670', 0, 3.0, 0.3, 0.08, 0.08, 0.6),
    box('#ffffff', 0, 3.1, 0.6, 1.4, 0.9, 0.05),
    box('#4a9df8', 0, 2.9, 0.63, 0.5, 0.38, 0.01),
    tor('#ff9a3c', 0, 2.75, 0.85, 0.22, 0.018, [Math.PI / 2, 0, 0]),
  ] },
  // Espaldera de gimnasio (barras de madera contra la pared, mirando a +z)
  espaldera: { parts: [
    box('#c17f3e', -0.45, 1.25, 0.06, 0.08, 2.5, 0.08), box('#c17f3e', 0.45, 1.25, 0.06, 0.08, 2.5, 0.08),
    ...Array.from({ length: 10 }, (_, i) => cyl('#e9b77a', 0, 0.2 + i * 0.25, 0.06, 0.025, 0.025, 0.9, 6, [0, 0, Math.PI / 2])),
  ] },
  // Mástil con bandera de colores (sin símbolos)
  mastil: { ground: true, parts: [
    cyl('#c9d3dc', 0, 3.0, 0, 0.04, 0.06, 6.0, 8),
    sph('#ffc94a', 0, 6.05, 0, 0.08),
    box('#4a9df8', 0.5, 5.55, 0, 0.9, 0.2, 0.02), box('#ffd23f', 0.5, 5.35, 0, 0.9, 0.2, 0.02), box('#5cc96b', 0.5, 5.15, 0, 0.9, 0.2, 0.02),
  ] },
  // Columpio doble (lleva colisión aparte en los postes)
  columpio: { ground: true, parts: [
    cyl('#ef4b4b', -1.6, 1.15, -0.6, 0.06, 0.06, 2.5, 8, [0.25, 0, 0]), cyl('#ef4b4b', -1.6, 1.15, 0.6, 0.06, 0.06, 2.5, 8, [-0.25, 0, 0]),
    cyl('#ef4b4b', 1.6, 1.15, -0.6, 0.06, 0.06, 2.5, 8, [0.25, 0, 0]), cyl('#ef4b4b', 1.6, 1.15, 0.6, 0.06, 0.06, 2.5, 8, [-0.25, 0, 0]),
    cyl('#ffd23f', 0, 2.35, 0, 0.06, 0.06, 3.4, 8, [0, 0, Math.PI / 2]),
    ...[-0.7, 0.7].flatMap((x) => [
      cyl('#5c6670', x - 0.2, 1.55, 0, 0.01, 0.01, 1.6, 4), cyl('#5c6670', x + 0.2, 1.55, 0, 0.01, 0.01, 1.6, 4),
      rbox('#4a9df8', x, 0.72, 0, 0.5, 0.05, 0.22, 0.02),
    ]),
  ] },
  // Letrero del colegio (mirando a +z)
  letrero_cole: { parts: [
    rbox('#ffffff', 0, 0, 0.06, 3.6, 0.8, 0.12, 0.08),
    ...[-1.3, -0.65, 0, 0.65, 1.3].map((x, i) => rbox(['#ef4b4b', '#ffd23f', '#5cc96b', '#4a9df8', '#9b6bf2'][i], x, 0, 0.13, 0.45, 0.45, 0.04, 0.08, [0, 0, (i - 2) * 0.12])),
  ] },
  // ----- Oficina -----
  // Panel de luz cuadrado del falso techo (el origen está en el techo; mira hacia abajo)
  panel_luz: { parts: [
    box('#e8edf2', 0, -0.012, 0, 0.62, 0.024, 0.62),
    { ...box('#fffaf0', 0, -0.026, 0, 0.56, 0.006, 0.56), e: 1 },
  ] },
  // Rejilla del aire acondicionado en el techo
  rejilla_aire: { fine: true, parts: [
    box('#e8ecef', 0, -0.02, 0, 0.62, 0.04, 0.62),
    box('#9aa5b1', 0, -0.043, 0, 0.3, 0.006, 0.3),
    ...[-0.24, 0.24].map((x) => box('#c9d3dc', x, -0.043, 0, 0.06, 0.006, 0.44)),
    ...[-0.24, 0.24].map((z) => box('#c9d3dc', 0, -0.043, z, 0.44, 0.006, 0.06)),
  ] },
  // Espumillón verde con dos bolas, para poner encima de las mamparas (1,4 m a lo largo de x)
  espumillon: { fine: true, parts: [
    ...[-0.56, -0.28, 0, 0.28, 0.56].map((x, i) => cyl(i % 2 ? '#3fae4f' : '#2e9e5b', x, 0.03, 0, 0.055, 0.055, 0.3, 6, [0, 0, Math.PI / 2])),
    sph('#ffc94a', -0.35, -0.06, 0.05, 0.045), sph('#ef4b4b', 0.4, -0.05, -0.05, 0.04),
  ] },
  // Cartel verde del desfibrilador (corazón y rayo) y de salida de emergencia
  cartel_dea: { fine: true, parts: [
    box('#2fa866', 0, 0, 0.01, 0.42, 0.16, 0.02),
    sph('#ffffff', -0.13, 0.01, 0.021, 0.045, [1, 1, 0.2]),
    box('#ffffff', 0.07, 0, 0.021, 0.18, 0.04, 0.004),
  ] },
  salida: { fine: true, parts: [
    box('#2fa866', 0, 0, 0.01, 0.4, 0.15, 0.02),
    { ...box('#ffffff', -0.08, 0, 0.021, 0.04, 0.1, 0.004), e: 0.5 },
    { ...box('#ffffff', 0.07, 0, 0.021, 0.16, 0.03, 0.004), e: 0.5 },
  ] },
  // Enrollable publicitario (sin letras ni logos): soporte y lona azul
  enrollable: { ground: true, parts: [
    rbox('#9aa5b1', 0, 0.04, 0, 0.85, 0.08, 0.22, 0.03),
    box('#4a8fd8', 0, 1.06, 0, 0.8, 1.96, 0.01),
    box('#ffffff', 0, 1.6, 0.007, 0.6, 0.04, 0.004), box('#ffffff', 0, 1.5, 0.007, 0.4, 0.03, 0.004),
    box('#9fd8ff', 0, 0.75, 0.007, 0.7, 0.6, 0.004),
    box('#c9d3dc', 0, 2.05, 0, 0.82, 0.03, 0.03),
  ] },
  // Máquina exterior del aire acondicionado (azotea)
  maquina_aire: { ground: true, parts: [
    rbox('#e8ecef', 0, 0.45, 0, 1.4, 0.9, 0.6, 0.04),
    cyl('#5c6670', -0.3, 0.45, 0.301, 0.3, 0.3, 0.01, 18, [Math.PI / 2, 0, 0]),
    cyl('#33292b', -0.3, 0.45, 0.305, 0.08, 0.08, 0.01, 10, [Math.PI / 2, 0, 0]),
    box('#c9d3dc', 0.42, 0.45, 0.301, 0.36, 0.7, 0.01),
    cyl('#9aa5b1', 0.6, 0.15, -0.36, 0.03, 0.03, 0.3, 6),
  ] },
  // Depósito de agua sobre patas
  deposito: { ground: true, parts: [
    ...[[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, z]) => box('#9aa5b1', x, 0.4, z, 0.08, 0.8, 0.08)),
    cyl('#ffffff', 0, 1.35, 0, 0.75, 0.75, 1.1, 18),
    cyl('#c9d3dc', 0, 1.95, 0, 0.3, 0.75, 0.12, 18),
  ] },
  // Antena de la azotea
  antena: { ground: true, parts: [
    cyl('#9aa5b1', 0, 1.5, 0, 0.03, 0.04, 3.0, 6),
    ...[2.2, 2.6, 2.95].map((y, i) => box('#c9d3dc', 0, y, 0, 0.9 - i * 0.2, 0.03, 0.03)),
    cyl('#ef4b4b', 0, 3.05, 0, 0.05, 0.05, 0.08, 8),
  ] },
  // Letrero de la oficina sobre la puerta (formas de colores, sin texto)
  letrero_oficina: { parts: [
    rbox('#33292b', 0, 0, 0.06, 3.0, 0.6, 0.12, 0.06),
    { ...rbox('#4a9df8', -1.0, 0, 0.13, 0.36, 0.36, 0.04, 0.18), e: 0.4 },
    ...[-0.4, 0.2, 0.8].map((x, i) => box(['#ffffff', '#9fd8ff', '#ffffff'][i], x, 0, 0.13, 0.45, 0.08, 0.02)),
  ] },
  // ----- Barco de crucero -----
  // Bote salvavidas colgado (4 m a lo largo de x; origen en la quilla)
  bote_salvavidas: { ground: true, parts: [
    rbox('#ff8a2a', 0, 0.35, 0, 3.6, 0.7, 1.5, 0.3),
    sph('#ff8a2a', 1.8, 0.4, 0, 0.72, [0.5, 0.5, 1]),
    sph('#ff8a2a', -1.8, 0.4, 0, 0.72, [0.4, 0.5, 1]),
    rbox('#fff8ee', 0, 0.85, 0, 3.0, 0.4, 1.3, 0.2),
    ...[-1.0, 0, 1.0].map((x) => { const p = rbox('#4a9df8', x, 0.88, 0.66, 0.5, 0.22, 0.02, 0.06); return p; }),
    ...[-1.7, 1.7].map((x) => box('#9aa5b1', x, 1.3, 0, 0.06, 0.8, 0.06)),
  ] },
  // Chimenea del barco (origen en la base)
  chimenea: { ground: true, parts: [
    rbox('#fff8ee', 0, 2.0, 0, 3.6, 4.0, 3.0, 0.6),
    rbox('#2d6cc0', 0, 3.4, 0, 3.66, 0.6, 3.06, 0.6),
    rbox('#ef4b4b', 0, 4.25, 0, 3.66, 0.5, 3.06, 0.6),
    rbox('#33292b', 0, 4.7, 0, 3.3, 0.4, 2.7, 0.5),
    cyl('#5c6670', -0.6, 5.0, 0, 0.35, 0.35, 0.6, 12),
    cyl('#5c6670', 0.6, 5.0, 0, 0.35, 0.35, 0.6, 12),
  ] },
  // Contenedor de carga (6 x 2,6 x 2,4 m) a lo largo de x
  contenedor_mar: { ground: true, parts: [
    box('#ef4b4b', 0, 1.3, 0, 6.0, 2.6, 2.4),
    ...[-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4].flatMap((x) => [box('#c0392b', x, 1.3, 1.21, 0.18, 2.4, 0.03), box('#c0392b', x, 1.3, -1.21, 0.18, 2.4, 0.03)]),
    box('#c0392b', 3.01, 1.3, 0, 0.03, 2.5, 2.3),
    ...[-0.5, 0.5].map((z) => box('#9aa5b1', 3.03, 1.3, z, 0.03, 2.3, 0.05)),
  ] },
  // Grúa del muelle (pórtico de 4 patas; origen en el centro de la base)
  grua: { ground: true, parts: [
    ...[[-3, -2], [3, -2], [-3, 2], [3, 2]].map(([x, z]) => box('#ffc94a', x, 4.5, z, 0.5, 9.0, 0.5)),
    box('#ffc94a', 0, 9.2, -2, 6.5, 0.6, 0.5), box('#ffc94a', 0, 9.2, 2, 6.5, 0.6, 0.5),
    box('#ffc94a', -3, 9.2, 0, 0.5, 0.6, 4.5), box('#ffc94a', 3, 9.2, 0, 0.5, 0.6, 4.5),
    box('#ffc94a', 0, 10.0, 4.0, 1.2, 0.8, 14.0),
    rbox('#4a9df8', 0, 10.9, -1.5, 2.2, 1.6, 2.2, 0.15),
    box('#9fd8ff', 0, 11.0, -0.39, 1.8, 0.8, 0.02),
    box('#33292b', 0, 7.5, 9.0, 0.04, 4.2, 0.04),
    box('#5c6670', 0, 5.3, 9.0, 0.8, 0.3, 0.8),
    ...[[-3, -2], [3, -2], [-3, 2], [3, 2]].map(([x, z]) => box('#33292b', x, 0.15, z, 0.9, 0.3, 0.9)),
  ] },
  // Radar del puente de mando
  radar_barco: { ground: true, parts: [
    cyl('#9aa5b1', 0, 0.8, 0, 0.06, 0.08, 1.6, 8),
    box('#fff8ee', 0, 1.7, 0, 1.8, 0.12, 0.2),
    sph('#ef4b4b', 0, 1.9, 0, 0.08),
    cyl('#fff8ee', 0.8, 1.2, 0.5, 0.25, 0.25, 0.25, 12),
  ] },
  // Guirnalda de banderines (a lo largo de x, 6 m)
  banderines: { fine: true, parts: [
    box('#5c6670', 0, 0, 0, 6.0, 0.015, 0.015),
    ...Array.from({ length: 15 }, (_, i) => cone(['#ef4b4b', '#ffd23f', '#4a9df8', '#5cc96b', '#ff8fc1'][i % 5], -2.8 + i * 0.4, -0.12, 0, 0.1, 0.24, 3, [Math.PI, 0, 0])),
  ] },
  // Letrero del barco: ola y sol (sin texto)
  letrero_barco: { parts: [
    rbox('#2d6cc0', 0, 0, 0.06, 4.0, 0.9, 0.12, 0.2),
    { ...sph('#ffd23f', -1.4, 0.05, 0.13, 0.28, [1, 1, 0.2]), e: 0.5 },
    ...[-0.5, 0.3, 1.1].map((x) => tor('#ffffff', x, -0.1, 0.13, 0.22, 0.05, [0, 0, 0], Math.PI)),
  ] },
  // Gaviota posada
  gaviota: { fine: true, ground: true, parts: [
    sph('#ffffff', 0, 0.12, 0, 0.09, [1, 0.8, 1.6]),
    sph('#ffffff', 0, 0.22, 0.1, 0.06),
    cone('#ffc94a', 0, 0.22, 0.18, 0.02, 0.07, 4, [Math.PI / 2, 0, 0]),
    box('#9aa5b1', 0.08, 0.14, -0.03, 0.03, 0.06, 0.18), box('#9aa5b1', -0.08, 0.14, -0.03, 0.03, 0.06, 0.18),
    box('#ffc94a', 0.03, 0.03, 0, 0.01, 0.06, 0.01), box('#ffc94a', -0.03, 0.03, 0, 0.01, 0.06, 0.01),
  ] },
  // Ancla pintada en el casco (mira a +z)
  ancla_casco: { fine: true, parts: [
    box('#33292b', 0, 0, 0.02, 0.12, 1.2, 0.04),
    box('#33292b', 0, 0.35, 0.02, 0.6, 0.1, 0.04),
    tor('#33292b', 0, -0.25, 0.02, 0.4, 0.06, [0, 0, Math.PI], Math.PI),
    tor('#33292b', 0, 0.68, 0.02, 0.1, 0.04),
  ] },
  // Aro del ojo de buey (alrededor de un hueco de 0,6 m)
  ojo_buey: { fine: true, parts: [tor('#c9d3dc', 0, 0, 0, 0.33, 0.05)] },
  // Consola del puente de mando
  consola: { ground: true, parts: [
    rbox('#5c6670', 0, 0.45, 0, 2.4, 0.9, 0.7, 0.05),
    box('#33292b', 0, 0.95, 0.05, 2.3, 0.1, 0.6, [-0.35, 0, 0]),
    ...[-0.8, 0, 0.8].map((x) => ({ ...box('#7fe0c0', x, 0.98, 0.1, 0.5, 0.01, 0.3, [-0.35, 0, 0]), e: 0.7 })),
    ...[-0.4, 0.4].map((x) => sph('#ef4b4b', x, 1.0, 0.3, 0.04)),
  ] },
  // Telón del escenario (rojo, mira a +z)
  telon: { parts: [
    ...Array.from({ length: 12 }, (_, i) => cyl(i % 2 ? '#c0392b' : '#ef4b4b', -2.75 + i * 0.5, 1.5, 0, 0.16, 0.16, 3.0, 8)),
    box('#ffc94a', 0, 3.05, 0.15, 6.2, 0.3, 0.1),
  ] },
  // ----- Granja -----
  // Tractor (mira a +z; origen en el centro de la base)
  tractor: { ground: true, parts: [
    rbox('#ef4b4b', 0, 1.0, 0.5, 1.1, 0.7, 1.6, 0.12),
    rbox('#ef4b4b', 0, 1.25, -0.55, 1.2, 0.9, 1.0, 0.1),
    box('#9fd8ff', 0, 2.0, -0.55, 1.1, 0.7, 0.9),
    rbox('#ffffff', 0, 2.42, -0.55, 1.3, 0.08, 1.1, 0.04),
    ...[[-0.55, 0.45], [0.55, 0.45], [-0.55, -0.45], [0.55, -0.45]].map(([x, z]) => box('#5c6670', x, 2.0, z * 1.1 - 0.55, 0.06, 0.8, 0.06)),
    cyl('#5c6670', 0.3, 1.8, 1.0, 0.05, 0.05, 0.8, 8),
    ...[-0.72, 0.72].map((x) => cyl('#33292b', x, 0.75, -0.6, 0.75, 0.75, 0.4, 18, [0, 0, Math.PI / 2])),
    ...[-0.72, 0.72].map((x) => cyl('#ffd23f', x, 0.75, -0.6, 0.4, 0.4, 0.42, 14, [0, 0, Math.PI / 2])),
    ...[-0.62, 0.62].map((x) => cyl('#33292b', x, 0.42, 1.05, 0.42, 0.42, 0.3, 16, [0, 0, Math.PI / 2])),
    ...[-0.62, 0.62].map((x) => cyl('#ffd23f', x, 0.42, 1.05, 0.22, 0.22, 0.32, 12, [0, 0, Math.PI / 2])),
    ...[-0.35, 0.35].map((x) => { const p = sph('#fff3b0', x, 1.1, 1.31, 0.08); return { ...p, e: 0.5 }; }),
  ] },
  // Molino de viento (aspas en el plano XY, mirando a +z)
  molino: { ground: true, parts: [
    cyl('#fff8ee', 0, 3.0, 0, 1.1, 1.6, 6.0, 12),
    cone('#c0392b', 0, 6.7, 0, 1.4, 1.4, 12),
    box('#8a5126', 0, 1.0, 1.45, 0.9, 2.0, 0.1),
    box('#9fd8ff', 0, 4.0, 1.2, 0.5, 0.6, 0.1),
    cyl('#5c6670', 0, 6.0, 1.3, 0.15, 0.15, 0.5, 10, [Math.PI / 2, 0, 0]),
    ...[0, 1, 2, 3].map((i) => box('#f5e6c8', Math.cos(i * Math.PI / 2 + 0.3) * 2.3, 6.0 + Math.sin(i * Math.PI / 2 + 0.3) * 2.3, 1.6, 0.9, 4.2, 0.05, [0, 0, i * Math.PI / 2 + 0.3 - Math.PI / 2])),
  ] },
  // Silo de grano (cilindro con tejado cónico)
  silo: { ground: true, parts: [
    cyl('#c9d3dc', 0, 3.5, 0, 2.0, 2.0, 7.0, 20),
    ...[1.2, 2.6, 4.0, 5.4].map((y) => cyl('#9aa5b1', 0, y, 0, 2.03, 2.03, 0.1, 20)),
    cone('#ef4b4b', 0, 7.6, 0, 2.15, 1.3, 20),
    box('#5c6670', 0, 3.5, 2.05, 0.4, 7.0, 0.06),
  ] },
  // Pozo de piedra con tejadillo
  pozo: { ground: true, parts: [
    cyl('#b8b0a0', 0, 0.4, 0, 0.75, 0.8, 0.8, 14),
    cyl('#3a5f80', 0, 0.79, 0, 0.6, 0.6, 0.02, 14),
    ...[-0.7, 0.7].map((x) => box('#8a5126', x, 1.25, 0, 0.1, 1.7, 0.1)),
    box('#8a5126', 0, 1.6, 0, 1.4, 0.08, 0.08),
    box('#c0392b', 0, 2.2, 0.35, 1.8, 0.06, 0.9, [0.6, 0, 0]),
    box('#c0392b', 0, 2.2, -0.35, 1.8, 0.06, 0.9, [-0.6, 0, 0]),
    cyl('#9aa5b1', 0, 1.2, 0, 0.12, 0.1, 0.2, 10),
  ] },
  // Valla de madera de 2 m a lo largo de x
  valla_madera: { ground: true, parts: [
    ...[-0.95, 0, 0.95].map((x) => box('#c98f55', x, 0.55, 0, 0.12, 1.1, 0.12)),
    box('#e0a86a', 0, 0.85, 0.07, 2.0, 0.14, 0.04),
    box('#e0a86a', 0, 0.45, 0.07, 2.0, 0.14, 0.04),
  ] },
  // Hilera de plantas de huerto (2 m a lo largo de x)
  cultivo: { fine: true, ground: true, parts: [
    ...[-0.8, -0.4, 0, 0.4, 0.8].flatMap((x, i) => [
      ico(i % 2 ? '#5cc96b' : '#3fae4f', x, 0.15, 0, 0.17, [1, 0.8, 1]),
      ico('#7ad66b', x + 0.08, 0.24, 0.05, 0.1),
    ]),
  ] },
  // Matas de maíz altas
  maiz: { ground: true, parts: [
    ...[[-0.5, -0.3], [0, 0.2], [0.5, -0.2], [-0.2, 0.45], [0.35, 0.5]].flatMap(([x, z], i) => [
      cyl('#5cc96b', x, 0.9, z, 0.03, 0.04, 1.8, 5),
      box('#3fae4f', x + 0.15, 1.0, z, 0.4, 0.04, 0.12, [0, i, 0.5]),
      box('#3fae4f', x - 0.15, 1.4, z, 0.4, 0.04, 0.12, [0, i + 1, -0.5]),
      cyl('#ffd23f', x + 0.05, 1.3, z, 0.05, 0.05, 0.25, 6, [0, 0, 0.2]),
    ]),
  ] },
  // Juncos de la orilla del estanque
  juncos: { fine: true, ground: true, parts: [
    ...[[-0.2, 0], [0, 0.15], [0.2, -0.1], [0.05, -0.2], [-0.15, 0.2]].flatMap(([x, z], i) => [
      cyl('#4cbf5a', x, 0.45, z, 0.012, 0.02, 0.9, 4, [0.1 * (i - 2), 0, 0.08 * (2 - i)]),
      cap('#8a5126', x, 0.85, z, 0.03, 0.12),
    ]),
  ] },
  // Tendedero con ropa (4 m a lo largo de x)
  tendedero: { fine: true, ground: true, parts: [
    ...[-2, 2].map((x) => box('#9aa5b1', x, 0.9, 0, 0.06, 1.8, 0.06)),
    box('#fff8ee', 0, 1.75, 0, 4.0, 0.015, 0.015),
    ...[[-1.3, '#ef4b4b'], [-0.6, '#4a9df8'], [0.2, '#ffffff'], [0.9, '#ffd23f'], [1.5, '#5cc96b']].map(([x, c]) => box(c, x, 1.48, 0, 0.5, 0.55, 0.02)),
  ] },
  // Veleta con gallo
  veleta: { parts: [
    cyl('#5c6670', 0, 0.6, 0, 0.025, 0.025, 1.2, 6),
    box('#5c6670', 0, 0.7, 0, 0.6, 0.02, 0.02), box('#5c6670', 0, 0.7, 0, 0.02, 0.02, 0.6),
    sph('#33292b', 0, 1.25, 0, 0.12, [1.4, 1, 0.3]),
    cone('#33292b', -0.22, 1.32, 0, 0.12, 0.2, 4, [0, 0, 0.8]),
  ] },
  // Puerta grande del granero, abierta (hoja en X, mira a +z)
  hoja_granero: { parts: [
    box('#c0392b', 0, 1.8, 0, 2.4, 3.6, 0.08),
    box('#fff8ee', 0, 1.8, 0.05, 2.3, 0.12, 0.02, [0, 0, 0.98]),
    box('#fff8ee', 0, 1.8, 0.05, 2.3, 0.12, 0.02, [0, 0, -0.98]),
    box('#fff8ee', 0, 3.55, 0.05, 2.4, 0.12, 0.02), box('#fff8ee', 0, 0.06, 0.05, 2.4, 0.12, 0.02),
  ] },
};
