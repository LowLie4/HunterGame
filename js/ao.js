// Oclusión ambiental aproximada (oscurecer rincones, juntas y bases) a partir de cajas.
// Módulo PURO: sin Three.js ni DOM. Se calcula una vez al cargar el mapa o al crear un objeto
// y se guarda en el color de cada vértice, así no cuesta nada al dibujar.
//
// Idea: para un punto de una superficie con normal n, cada caja cercana que esté "delante"
// (en el lado de la normal) tapa parte del cielo. Se agrupa por dirección (6 ejes) y en cada
// dirección cuenta solo la caja que más tapa, para que dos cajas pegadas no oscurezcan el doble.

const CELL = 2;

// boxes: [{ min:[x,y,z], max:[x,y,z] }]
export function makeOccluders(boxes, cell = CELL) {
  const grid = new Map();
  boxes.forEach((b, i) => {
    const x0 = Math.floor(b.min[0] / cell), x1 = Math.floor(b.max[0] / cell);
    const z0 = Math.floor(b.min[2] / cell), z1 = Math.floor(b.max[2] / cell);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const k = x * 73856093 ^ z * 19349663;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    }
  });
  return { boxes, grid, cell, stamp: new Int32Array(boxes.length), tick: 0 };
}

// Lista de cajas cerca de un punto (sin repetir)
function nearby(occ, x, z, r, out) {
  out.length = 0;
  if (!occ.grid) { for (let i = 0; i < occ.boxes.length; i++) out.push(i); return out; }
  occ.tick++;
  const c = occ.cell;
  const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
  const z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
  for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
    const l = occ.grid.get(gx * 73856093 ^ gz * 19349663);
    if (!l) continue;
    for (const i of l) if (occ.stamp[i] !== occ.tick) { occ.stamp[i] = occ.tick; out.push(i); }
  }
  return out;
}

const _list = [];
const _bins = new Float64Array(6);

// Devuelve un factor de luz entre `floor` (muy tapado) y 1 (nada tapado).
// opts: { radius, offset, strength, floor, skip (índice de caja a ignorar) }
export function aoAt(occ, px, py, pz, nx, ny, nz, opts = {}) {
  const R = opts.radius ?? 0.8;
  const off = opts.offset ?? 0.04;
  const k = opts.strength ?? 0.55;
  const skip = opts.skip ?? -1;
  // Punto un poco separado de la superficie: así la propia caja queda "detrás"
  const x = px + nx * off, y = py + ny * off, z = pz + nz * off;
  _bins.fill(0);
  for (const i of nearby(occ, x, z, R, _list)) {
    if (i === skip) continue;
    const b = occ.boxes[i];
    if (b.max[1] < y - R || b.min[1] > y + R) continue;
    const qx = Math.min(Math.max(x, b.min[0]), b.max[0]);
    const qy = Math.min(Math.max(y, b.min[1]), b.max[1]);
    const qz = Math.min(Math.max(z, b.min[2]), b.max[2]);
    let vx = qx - x, vy = qy - y, vz = qz - z;
    const d = Math.hypot(vx, vy, vz);
    if (d >= R) continue;
    if (d < 1e-6) {
      // El punto toca la caja (rincón): la dirección es hacia el centro, sin la parte de la normal
      vx = (b.min[0] + b.max[0]) / 2 - x; vy = (b.min[1] + b.max[1]) / 2 - y; vz = (b.min[2] + b.max[2]) / 2 - z;
      const dn = vx * nx + vy * ny + vz * nz;
      vx -= dn * nx; vy -= dn * ny; vz -= dn * nz;
      if (Math.hypot(vx, vy, vz) < 1e-6) { vx = nx; vy = ny; vz = nz; }
    } else if ((vx * nx + vy * ny + vz * nz) / d < -0.05) continue; // detrás de la superficie
    const len = Math.hypot(vx, vy, vz);
    const along = (vx * nx + vy * ny + vz * nz) / len;
    // Cuánto sobresale la caja por delante de la superficie (una tira baja tapa poco)
    const ext = Math.max(
      (b.max[0] - x) * nx, (b.min[0] - x) * nx,
    ) + Math.max((b.max[1] - y) * ny, (b.min[1] - y) * ny) + Math.max((b.max[2] - z) * nz, (b.min[2] - z) * nz);
    const size = along > 0.7 ? 1 : Math.min(1, Math.max(0, ext) / (R * 0.6));
    const f = 1 - d / R;
    const w = k * f * f * size * (along > 0.7 ? 1.15 : 1);
    // Eje dominante → casilla
    const ax = Math.abs(vx), ay = Math.abs(vy), az = Math.abs(vz);
    const bin = ax >= ay && ax >= az ? (vx > 0 ? 0 : 1) : ay >= az ? (vy > 0 ? 2 : 3) : (vz > 0 ? 4 : 5);
    if (w > _bins[bin]) _bins[bin] = w;
  }
  let a = 1;
  for (let i = 0; i < 6; i++) a *= 1 - Math.min(0.9, _bins[i]);
  return Math.max(opts.floor ?? 0.38, a);
}
