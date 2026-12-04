// Física pura: movimiento de cuerpos con cajas alineadas (AABB), escalones, gravedad y rayos.
// Sin Three.js ni DOM: se prueba con Node. Todo en metros y segundos, eje Y hacia arriba.

export const DT = 1 / 60;
export const GRAVITY = 24;
export const STEP_H = 0.42;       // altura máxima que se sube sin saltar
export const MAX_FALL = 30;
const SUB = 0.08;                 // tamaño máximo de un subpaso (evita atravesar paredes)
const EPS = 1e-4;
const CELL = 2;                   // celda de la rejilla espacial

// ---------------------------------------------------------------------------
// Mundo: lista de cajas estáticas con rejilla para buscar rápido.
//  caja: { min:[x,y,z], max:[x,y,z], ref, solid, obb }
//    ref   = -1 estructura, >=0 índice de objeto del mapa
//    solid = si bloquea el paso (las alfombras no)
//    obb   = caja orientada exacta para disparos { x,y,z (centro), hx,hy,hz, c, s } (opcional)
// ---------------------------------------------------------------------------
export function createWorld(boxes) {
  const world = { boxes: [], grid: new Map(), stamp: 1, marks: null, disabled: new Set() };
  for (const b of boxes) addBox(world, b);
  return world;
}

export function addBox(world, b) {
  const box = { min: b.min.slice(), max: b.max.slice(), ref: b.ref ?? -1, solid: b.solid !== false, obb: b.obb || null, id: world.boxes.length };
  world.boxes.push(box);
  const x0 = Math.floor(box.min[0] / CELL), x1 = Math.floor(box.max[0] / CELL);
  const z0 = Math.floor(box.min[2] / CELL), z1 = Math.floor(box.max[2] / CELL);
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const k = x * 73856093 ^ z * 19349663;
    let cell = world.grid.get(k);
    if (!cell) world.grid.set(k, (cell = []));
    cell.push(box);
  }
  world.marks = null;
  return box;
}

// Desactiva/activa las cajas de un objeto del mapa (cuando su original se esconde)
export function setRefEnabled(world, ref, enabled) {
  if (enabled) world.disabled.delete(ref); else world.disabled.add(ref);
}

// Cajas sólidas que tocan el rectángulo XZ dado
export function queryBoxes(world, minx, minz, maxx, maxz, out = []) {
  out.length = 0;
  if (!world.marks || world.marks.length !== world.boxes.length) world.marks = new Uint32Array(world.boxes.length);
  const stamp = ++world.stamp;
  const x0 = Math.floor(minx / CELL), x1 = Math.floor(maxx / CELL);
  const z0 = Math.floor(minz / CELL), z1 = Math.floor(maxz / CELL);
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const cell = world.grid.get(x * 73856093 ^ z * 19349663);
    if (!cell) continue;
    for (const b of cell) {
      if (world.marks[b.id] === stamp) continue;
      world.marks[b.id] = stamp;
      if (!b.solid || (b.ref >= 0 && world.disabled.has(b.ref))) continue;
      out.push(b);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Cuerpos: { x,y,z (centro de los pies), vx,vy,vz, hx,hz (medio ancho), h (alto), onGround }
// ---------------------------------------------------------------------------
export function createBody(x, y, z, hx = 0.32, h = 1.75, hz = hx) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, hx, hz, h, onGround: false };
}

function overlapBox(body, x, y, z, b) {
  return x - body.hx < b.max[0] - EPS && x + body.hx > b.min[0] + EPS &&
         y < b.max[1] - EPS && y + body.h > b.min[1] + EPS &&
         z - body.hz < b.max[2] - EPS && z + body.hz > b.min[2] + EPS;
}

const tmp = [];
// ¿Choca el cuerpo en esa posición con algo? (para comprobar giros y cambios de tamaño)
export function bodyBlocked(world, body, x = body.x, y = body.y, z = body.z, extra = null) {
  const list = queryBoxes(world, x - body.hx, z - body.hz, x + body.hx, z + body.hz, tmp);
  for (const b of list) if (overlapBox(body, x, y, z, b)) return true;
  if (extra) for (const b of extra) if (overlapBox(body, x, y, z, b)) return true;
  return false;
}

function gather(world, body, dx, dy, dz, extra) {
  const minx = Math.min(body.x, body.x + dx) - body.hx - 0.1;
  const maxx = Math.max(body.x, body.x + dx) + body.hx + 0.1;
  const minz = Math.min(body.z, body.z + dz) - body.hz - 0.1;
  const maxz = Math.max(body.z, body.z + dz) + body.hz + 0.1;
  const list = queryBoxes(world, minx, minz, maxx, maxz, []);
  if (extra) for (const b of extra) list.push(b);
  return list;
}

// Mueve en un eje horizontal con subida automática de escalones
function moveHoriz(body, axis, d, boxes, canStep) {
  if (d === 0) return;
  const hx = axis === 0 ? body.hx : body.hz;
  let nx = axis === 0 ? body.x + d : body.x;
  let nz = axis === 2 ? body.z + d : body.z;
  let hit = null, rise = 0;
  for (const b of boxes) {
    if (!overlapBox(body, nx, body.y, nz, b)) continue;
    hit = hit || b;
    rise = Math.max(rise, b.max[1] - body.y);
  }
  if (!hit) { body.x = nx; body.z = nz; return; }
  // ¿Se puede subir como escalón?
  if (canStep && rise > 0 && rise <= STEP_H) {
    const ny = body.y + rise + EPS;
    let free = true;
    for (const b of boxes) if (overlapBox(body, nx, ny, nz, b)) { free = false; break; }
    if (free) { body.x = nx; body.z = nz; body.y = ny; body.stepped = true; return; }
  }
  // Empujar hacia fuera de lo que choca
  let pos = axis === 0 ? nx : nz;
  for (const b of boxes) {
    if (!overlapBox(body, axis === 0 ? pos : body.x, body.y, axis === 2 ? pos : body.z, b)) continue;
    pos = d > 0 ? Math.min(pos, b.min[axis] - hx - EPS * 2) : Math.max(pos, b.max[axis] + hx + EPS * 2);
  }
  // Si el empuje nos llevaría hacia atrás (ya estábamos dentro), quedarse quieto
  const cur = axis === 0 ? body.x : body.z;
  if ((d > 0 && pos < cur) || (d < 0 && pos > cur)) pos = cur;
  if (axis === 0) { body.x = pos; body.vx = 0; } else { body.z = pos; body.vz = 0; }
}

function moveVert(body, d, boxes) {
  if (d === 0) return;
  let ny = body.y + d;
  for (const b of boxes) {
    if (!overlapBox(body, body.x, ny, body.z, b)) continue;
    if (d < 0) { ny = Math.max(ny, b.max[1]); body.onGround = true; }
    else ny = Math.min(ny, b.min[1] - body.h - EPS);
    body.vy = 0;
  }
  if (d < 0 && ny > body.y) ny = body.y; // ya estaba dentro: no salir disparado
  body.y = ny;
}

// Paso de física de un cuerpo.
//  wx, wz: dirección deseada en el mundo (longitud <= 1)
//  opts: { speed, jump (bool), jumpV, accel, airAccel, extra (cajas extra: otros jugadores) }
export function stepBody(world, body, wx, wz, opts = {}, dt = DT) {
  const speed = opts.speed ?? 4.6;
  const accel = body.onGround ? (opts.accel ?? 50) : (opts.airAccel ?? 12);
  const tx = wx * speed, tz = wz * speed;
  const ax = tx - body.vx, az = tz - body.vz;
  const al = Math.hypot(ax, az), maxd = accel * dt;
  if (al <= maxd) { body.vx = tx; body.vz = tz; } else { body.vx += ax / al * maxd; body.vz += az / al * maxd; }
  if (opts.jump && body.onGround) { body.vy = opts.jumpV ?? 7.2; body.onGround = false; }
  body.vy = Math.max(-MAX_FALL, body.vy - GRAVITY * dt);

  const dx = body.vx * dt, dy = body.vy * dt, dz = body.vz * dt;
  const boxes = gather(world, body, dx, dy, dz, opts.extra);
  const wasGround = body.onGround;
  body.onGround = false;
  body.stepped = false;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / SUB));
  for (let i = 0; i < n; i++) {
    moveHoriz(body, 0, dx / n, boxes, wasGround);
    moveHoriz(body, 2, dz / n, boxes, wasGround);
    moveVert(body, dy / n, boxes);
  }
  // Pegarse al suelo al bajar escalones (evita ir dando saltitos)
  if (!body.onGround && wasGround && body.vy <= 0) {
    const save = body.y;
    moveVert(body, -STEP_H, boxes);
    if (!body.onGround) body.y = save;
    else body.vy = 0;
  }
  if (body.stepped) body.vy = Math.max(0, body.vy), body.onGround = true;
}

// ---------------------------------------------------------------------------
// Rayos
// ---------------------------------------------------------------------------
// Rayo contra caja alineada. Devuelve la distancia o -1.
export function rayAABB(ox, oy, oz, dx, dy, dz, min, max, tmax = Infinity) {
  let t0 = 0, t1 = tmax;
  const o = [ox, oy, oz], d = [dx, dy, dz];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < min[i] || o[i] > max[i]) return -1;
      continue;
    }
    const inv = 1 / d[i];
    let ta = (min[i] - o[i]) * inv, tb = (max[i] - o[i]) * inv;
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }
  return t0;
}

// Rayo contra caja orientada (giro solo en Y). obb = { x,y,z centro, hx,hy,hz, yaw }
export function rayOBB(ox, oy, oz, dx, dy, dz, obb, tmax = Infinity) {
  const c = Math.cos(obb.yaw || 0), s = Math.sin(obb.yaw || 0);
  // Pasar el rayo al espacio local (girar -yaw)
  const rx = ox - obb.x, rz = oz - obb.z;
  const lx = c * rx - s * rz, lz = s * rx + c * rz;
  const ldx = c * dx - s * dz, ldz = s * dx + c * dz;
  return rayAABB(lx, oy - obb.y, lz, ldx, dy, ldz, [-obb.hx, -obb.hy, -obb.hz], [obb.hx, obb.hy, obb.hz], tmax);
}

// Rayo contra el mundo (estructura y objetos del mapa, sólidos o no).
//  Devuelve { t, ref, box } del primer impacto o null.
export function raycastWorld(world, ox, oy, oz, dx, dy, dz, maxDist, skipRef = -2) {
  let best = null, bt = maxDist;
  // Recorremos solo las celdas que toca el segmento (en XZ)
  const ex = ox + dx * maxDist, ez = oz + dz * maxDist;
  const cells = segmentCells(ox, oz, ex, ez);
  if (!world.marks || world.marks.length !== world.boxes.length) world.marks = new Uint32Array(world.boxes.length);
  const stamp = ++world.stamp;
  for (const k of cells) {
    const cell = world.grid.get(k);
    if (!cell) continue;
    for (const b of cell) {
      if (world.marks[b.id] === stamp) continue;
      world.marks[b.id] = stamp;
      if (b.ref >= 0 && (b.ref === skipRef || world.disabled.has(b.ref))) continue;
      let t;
      if (b.obb) t = rayOBB(ox, oy, oz, dx, dy, dz, b.obb, bt);
      else t = rayAABB(ox, oy, oz, dx, dy, dz, b.min, b.max, bt);
      if (t >= 0 && t < bt) { bt = t; best = b; }
    }
  }
  return best ? { t: bt, ref: best.ref, box: best } : null;
}

// Celdas de la rejilla por las que pasa un segmento en XZ (recorrido DDA)
function segmentCells(x0, z0, x1, z1) {
  const out = [];
  let cx = Math.floor(x0 / CELL), cz = Math.floor(z0 / CELL);
  const ex = Math.floor(x1 / CELL), ez = Math.floor(z1 / CELL);
  const dx = x1 - x0, dz = z1 - z0;
  const sx = Math.sign(dx), sz = Math.sign(dz);
  const tdx = sx ? Math.abs(CELL / dx) : Infinity, tdz = sz ? Math.abs(CELL / dz) : Infinity;
  let tmx = sx ? ((sx > 0 ? (cx + 1) * CELL - x0 : x0 - cx * CELL) / Math.abs(dx)) : Infinity;
  let tmz = sz ? ((sz > 0 ? (cz + 1) * CELL - z0 : z0 - cz * CELL) / Math.abs(dz)) : Infinity;
  const push = (x, z) => { out.push(x * 73856093 ^ z * 19349663); };
  push(cx, cz);
  let guard = 0;
  while ((cx !== ex || cz !== ez) && guard++ < 400) {
    if (tmx < tmz) { cx += sx; tmx += tdx; } else { cz += sz; tmz += tdz; }
    push(cx, cz);
    // Para no perder cajas en las esquinas, añadimos también las vecinas en diagonal
    if (sx) push(cx - sx, cz);
    if (sz) push(cx, cz - sz);
  }
  return out;
}

// Caja alineada que envuelve una caja girada en Y (para colisiones de objetos girados)
export function rotatedAABB(cx, cy, cz, hx, hy, hz, yaw) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  const ex = c * hx + s * hz, ez = s * hx + c * hz;
  return { min: [cx - ex, cy - hy, cz - ez], max: [cx + ex, cy + hy, cz + ez] };
}

// Medio ancho alineado de un cuerpo de objeto girado
export function rotatedHalf(hx, hz, yaw) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  return [c * hx + s * hz, s * hx + c * hz];
}
