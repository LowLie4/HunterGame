// Acústica sencilla (módulo puro, sin Web Audio ni DOM): cuánto se apaga un sonido al atravesar
// paredes, suelos y muebles del mapa. Sirve para que un silbido del piso de arriba o de otra sala
// suene más bajo y apagado, y así se sepa que no está delante.

// Clasifica las cajas de estructura del mapa (se calcula una vez por mapa)
const cache = new WeakMap();
function soundBoxes(map) {
  if (cache.has(map)) return cache.get(map);
  const out = [];
  for (const s of map.solids) {
    if (s.col === false || s.hidden) continue;
    const [x0, y0, z0, x1, y1, z1] = s.b;
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    let kind;
    if (h <= 0.4 && w >= 1.5 && d >= 1.5) kind = 'floor';          // losas de suelo y techo
    else if (h >= 1.5 && Math.max(w, d) >= 1.0) kind = 'wall';      // paredes y estanterías altas
    else kind = 'thing';                                            // muebles, escalones, barandillas
    out.push({ b: s.b, kind });
  }
  cache.set(map, out);
  return out;
}

// Tramo del segmento a→b dentro de la caja: longitud atravesada (0 si no la cruza)
function crossing(a, b, box) {
  let t0 = 0, t1 = 1;
  for (let k = 0; k < 3; k++) {
    const d = b[k] - a[k];
    const lo = box[k], hi = box[k + 3];
    if (Math.abs(d) < 1e-9) { if (a[k] <= lo || a[k] >= hi) return 0; continue; }
    let u0 = (lo - a[k]) / d, u1 = (hi - a[k]) / d;
    if (u0 > u1) [u0, u1] = [u1, u0];
    t0 = Math.max(t0, u0); t1 = Math.min(t1, u1);
    if (t0 >= t1) return 0;
  }
  return (t1 - t0) * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

// Cuenta lo que hay entre el que escucha y el sonido
export function occlusion(map, from, to) {
  const r = { walls: 0, floors: 0, things: 0 };
  for (const s of soundBoxes(map)) {
    if (crossing(from, to, s.b) < 0.04) continue;
    if (s.kind === 'floor') r.floors++;
    else if (s.kind === 'wall') r.walls++;
    else r.things++;
  }
  return r;
}

// Volumen (0..1) y frecuencia de corte del filtro (Hz; 0 = sin filtro) según lo que se atraviesa.
// Un suelo apaga más que una pared; los muebles apenas.
export function muffle(occ) {
  const things = Math.min(occ.things, 3);
  const vol = Math.max(0.1, Math.pow(0.5, occ.walls) * Math.pow(0.33, occ.floors) * Math.pow(0.88, things));
  const block = occ.walls + 1.6 * occ.floors + 0.25 * things;
  const cutoff = block > 0 ? Math.max(350, 5000 * Math.pow(0.45, block)) : 0;
  return { vol, cutoff };
}

// Atajo: volumen y filtro de un sonido en «to» oído desde «from»
export function soundThrough(map, from, to) {
  return muffle(occlusion(map, from, to));
}
