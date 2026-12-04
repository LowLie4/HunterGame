// Mapas como DATOS. Módulo puro: genera cajas de estructura, objetos colocados y decoración.
// IMPORTANTE (red): el orden de MAP_IDS es el identificador que viaja por la red. Solo crece por el final.

import { PROPS, PROP_INDEX } from './props.js';
import { DECOR } from './decor.js';
import { makeRng, hashString } from './rng.js';

const PI = Math.PI, H = PI / 2;
// Materiales de fachada: su lado de la pared es el de fuera (lleva contraventanas, no rodapiés)
const EXTERIOR = new Set(['fachada', 'fachada2', 'tablas_ext']);
const RUSTICO = new Set(['madera_vieja']);

// ---------------------------------------------------------------------------
// Constructor de mapas
// ---------------------------------------------------------------------------
class MapBuilder {
  constructor(id) {
    this.id = id;
    this.solids = [];   // { b:[x0,y0,z0,x1,y1,z1], m: material | {px,nx,py,ny,pz,nz}, col: bool }
    this.props = [];    // { t, x, y, z, yaw, tint }
    this.deco = [];     // { d, x, y, z, yaw, rx, k }
    this.rng = makeRng(hashString(id));
    this.levels = [0];  // alturas de los suelos (para rodapiés y molduras)
  }

  // Caja solo visual (sin colisión): rodapiés, marcos, molduras, contraventanas…
  trim(x0, y0, z0, x1, y1, z1, m = 'rodapie') { this.box(x0, y0, z0, x1, y1, z1, m, false); }

  // Caja de estructura. m: nombre de material o materiales por cara
  box(x0, y0, z0, x1, y1, z1, m, col = true) {
    this.solids.push({ b: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], m, col });
  }

  // Suelo (losa). La cara de arriba es el suelo y la de abajo el techo del piso inferior.
  floor(x0, z0, x1, z1, y, top, bottom = 'yeso', t = 0.2) {
    this.box(x0, y - t, z0, x1, y, z1, { py: top, ny: bottom, px: bottom, nx: bottom, pz: bottom, nz: bottom });
  }

  // Pared a lo largo de X (en z fijo). mNeg = cara que mira a -z, mPos = cara que mira a +z.
  // huecos: [a, b, y0, y1] en coordenadas absolutas de x e y.
  wallX(z, x0, x1, y0, y1, mNeg, mPos, huecos = [], t = 0.2) {
    this._wall(0, z, x0, x1, y0, y1, mNeg, mPos, huecos, t);
  }

  // Pared a lo largo de Z (en x fijo). mNeg = cara que mira a -x, mPos = cara que mira a +x.
  wallZ(x, z0, z1, y0, y1, mNeg, mPos, huecos = [], t = 0.2) {
    this._wall(2, x, z0, z1, y0, y1, mNeg, mPos, huecos, t);
  }

  _wall(axis, c, a0, a1, y0, y1, mNeg, mPos, huecos, t) {
    const mats = axis === 0
      ? { nz: mNeg, pz: mPos, px: mNeg, nx: mNeg, py: mNeg, ny: mNeg }
      : { nx: mNeg, px: mPos, pz: mNeg, nz: mNeg, py: mNeg, ny: mNeg };
    // Caja en coordenadas de la pared: s a lo largo, y en altura, o0..o1 de grosor respecto al centro
    const put = (s0, s1, ya, yb, o0, o1, m, col) => {
      if (s1 - s0 < 0.005 || yb - ya < 0.005) return;
      if (axis === 0) this.box(s0, ya, c + o0, s1, yb, c + o1, m, col);
      else this.box(c + o0, ya, s0, c + o1, yb, s1, m, col);
    };
    const seg = (s0, s1, ya, yb) => put(s0, s1, ya, yb, -t / 2, t / 2, mats, true);
    const hs = huecos.slice().sort((p, q) => p[0] - q[0]);
    const floorY = this.levels.filter((l) => l >= y0 - 0.001).reduce((a, b) => Math.min(a, b), Infinity);
    const fy = floorY === Infinity ? y0 : floorY;
    const isDoor = (h) => h[2] - fy < 0.3;
    const T = t / 2;
    // Alféizar blanco bajo cada ventana (sobresale un poco por los dos lados)
    for (const [ha, hb, hy0] of hs) {
      if (hy0 - y0 < 0.4) continue;
      put(ha - 0.06, hb + 0.06, hy0 - 0.06, hy0, -T - 0.07, T + 0.07, 'barandilla', true);
    }
    // Marcos de puertas y ventanas (atraviesan la pared y sobresalen 3 cm por cada lado)
    for (const h of hs) {
      const [ha, hb, hy0, hy1] = h;
      const w = isDoor(h) ? 0.09 : 0.07;
      const top = Math.min(y1, hy1 + w);
      if (ha - w >= a0 - 0.001) put(ha - w, ha, isDoor(h) ? fy : hy0, top, -T - 0.03, T + 0.03, 'rodapie', false);
      if (hb + w <= a1 + 0.001) put(hb, hb + w, isDoor(h) ? fy : hy0, top, -T - 0.03, T + 0.03, 'rodapie', false);
      if (hy1 < y1 - 0.01) put(Math.max(a0, ha - w), Math.min(a1, hb + w), hy1, top, -T - 0.03, T + 0.03, 'rodapie', false);
    }
    // Por cada lado: rodapié y moldura (dentro) o contraventanas y jardineras (fuera)
    for (const [side, m] of [[-1, mNeg], [1, mPos]]) {
      const o0 = side < 0 ? -T - 0.022 : T, o1 = side < 0 ? -T : T + 0.022;
      if (EXTERIOR.has(m)) {
        for (const h of hs) {
          const [ha, hb, hy0, hy1] = h;
          if (isDoor(h)) continue;
          const sw = (hb - ha) / 2 + 0.02;
          const clear = (s0, s1) => s0 >= a0 + 0.1 && s1 <= a1 - 0.1 && !hs.some((g) => g !== h && s1 > g[0] - 0.12 && s0 < g[1] + 0.12);
          const so0 = side < 0 ? -T - 0.075 : T + 0.035, so1 = side < 0 ? -T - 0.035 : T + 0.075;
          if (clear(ha - 0.08 - sw, ha - 0.08) && clear(hb + 0.08, hb + 0.08 + sw)) {
            put(ha - 0.08 - sw, ha - 0.08, hy0, hy1, so0, so1, 'contraventana', false);
            put(hb + 0.08, hb + 0.08 + sw, hy0, hy1, so0, so1, 'contraventana', false);
          }
          // Jardinera con flores bajo las ventanas grandes
          if (hy0 - fy > 0.85 && hb - ha >= 1.4) {
            const j0 = side < 0 ? -T - 0.3 : T + 0.02, j1 = side < 0 ? -T - 0.02 : T + 0.3;
            put(ha + 0.1, hb - 0.1, hy0 - 0.3, hy0 - 0.08, j0, j1, { py: 'tierra', px: 'contraventana', nx: 'contraventana', pz: 'contraventana', nz: 'contraventana', ny: 'contraventana' }, false);
            const mid = (j0 + j1) / 2;
            for (let k = 0; k < Math.floor((hb - ha) / 0.6); k++) {
              const sx = ha + 0.35 + k * 0.6;
              if (axis === 0) this.decor('flores', sx, hy0 - 0.08, c + mid, this.rng() * 6, 0, 0.55);
              else this.decor('flores', c + mid, hy0 - 0.08, sx, this.rng() * 6, 0, 0.55);
            }
          }
        }
        continue;
      }
      // Rodapié (se corta en las puertas)
      if (!RUSTICO.has(m)) {
        let cur = a0;
        for (const h of hs) {
          if (!isDoor(h)) continue;
          put(cur, h[0] - 0.09, fy, fy + 0.1, o0, o1, 'rodapie', false);
          cur = h[1] + 0.09;
        }
        put(cur, a1, fy, fy + 0.1, o0, o1, 'rodapie', false);
      }
      // Moldura en el techo
      if (!RUSTICO.has(m) && y1 - fy > 2.2) {
        const m0 = side < 0 ? -T - 0.06 : T, m1 = side < 0 ? -T : T + 0.06;
        put(a0, a1, y1 - 0.09, y1, m0, m1, 'rodapie', false);
      }
    }
    let cur = a0;
    for (const [ha, hb, hy0, hy1] of hs) {
      seg(cur, ha, y0, y1);
      seg(ha, hb, y0, hy0);
      seg(ha, hb, hy1, y1);
      cur = hb;
    }
    seg(cur, a1, y0, y1);
  }

  // Escalera de bloques. dir: 'x+', 'x-', 'z+', 'z-' (hacia donde sube). Empieza en (x, z) a la altura y0.
  stairs(x, z, dir, width, y0, y1, m = 'escalera', run = 0.375) {
    const n = Math.round((y1 - y0) / 0.2);
    const rise = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      const a = i * run, b = (i + 1) * run, top = y0 + (i + 1) * rise;
      if (dir === 'x+') this.box(x + a, y0, z, x + b, top, z + width, m);
      if (dir === 'x-') this.box(x - b, y0, z, x - a, top, z + width, m);
      if (dir === 'z+') this.box(x, y0, z + a, x + width, top, z + b, m);
      if (dir === 'z-') this.box(x, y0, z - b, x + width, top, z - a, m);
    }
    return n * run;
  }

  // Barandilla baja (una caja fina)
  rail(x0, z0, x1, z1, y, h = 1.0, m = 'barandilla') {
    const t = 0.08;
    if (Math.abs(z1 - z0) < Math.abs(x1 - x0)) this.box(x0, y, z0 - t / 2, x1, y + h, z0 + t / 2, m);
    else this.box(x0 - t / 2, y, z0, x0 + t / 2, y + h, z1, m);
  }

  // Coloca un objeto. Devuelve su índice.
  prop(id, x, y, z, yaw = 0, tint) {
    const t = PROP_INDEX[id];
    if (t === undefined) throw new Error('Objeto desconocido: ' + id);
    const def = PROPS[t];
    if (tint === undefined) tint = def.tints ? Math.floor(this.rng() * def.tints.length) : 0;
    this.props.push({ t, x, y, z, yaw, tint });
    return this.props.length - 1;
  }

  // Objeto con la espalda pegada a una pared. lado: 'n' (pared en zw, mira a -z), 's', 'e', 'o'
  wall(id, lado, along, w, y, gap = 0.03) {
    const d = PROPS[PROP_INDEX[id]].size[2];
    if (lado === 'n') return this.prop(id, along, y, w - d / 2 - gap, PI);
    if (lado === 's') return this.prop(id, along, y, w + d / 2 + gap, 0);
    if (lado === 'o') return this.prop(id, w + d / 2 + gap, y, along, H);
    return this.prop(id, w - d / 2 - gap, y, along, -H);
  }

  // Encima de otro objeto, en coordenadas locales del padre
  on(parent, id, lx = 0, lz = 0, yawOff = 0, tint) {
    const p = this.props[parent], pd = PROPS[p.t];
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const top = topOf(pd, lx, lz);
    return this.prop(id, p.x + c * lx + s * lz, p.y + top, p.z - s * lx + c * lz, p.yaw + yawOff, tint);
  }

  // A cierta altura dentro de un mueble (estantes), coordenadas locales
  at(parent, id, lx, ly, lz, yawOff = 0, tint) {
    const p = this.props[parent];
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    return this.prop(id, p.x + c * lx + s * lz, p.y + ly, p.z - s * lx + c * lz, p.yaw + yawOff, tint);
  }

  // Sillas alrededor de una mesa rectangular (mirando hacia el centro)
  chairsAround(table, id = 'silla', perSide = 1, ends = true) {
    const p = this.props[table], [w, , d] = PROPS[p.t].size;
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const put = (lx, lz, yaw) => this.prop(id, p.x + c * lx + s * lz, p.y, p.z - s * lx + c * lz, p.yaw + yaw);
    for (let i = 0; i < perSide; i++) {
      const lx = perSide === 1 ? 0 : -w / 2 + (w / perSide) * (i + 0.5);
      put(lx, d / 2 + 0.22, PI);
      put(lx, -d / 2 - 0.22, 0);
    }
    if (ends) { put(w / 2 + 0.22, 0, -H); put(-w / 2 - 0.22, 0, H); }
  }

  // Llena una estantería de libros y cosas
  fillShelf(shelf, extras = []) {
    const boards = [0.05, 0.52, 1.02, 1.52];
    boards.forEach((y, bi) => {
      let x = -0.42;
      const extra = extras[bi];
      while (x < 0.4) {
        if (extra && x > -0.05 && !extra.done) {
          this.at(shelf, extra.id, 0.18, y, 0.0);
          extra.done = true;
          x += 0.32;
          continue;
        }
        if (this.rng() < 0.12) { x += 0.08; continue; }
        this.at(shelf, 'libro', x + 0.03, y, 0.0, (this.rng() - 0.5) * 0.08);
        x += 0.065;
      }
    });
  }

  decor(d, x, y, z, yaw = 0, rx = 0, k = 1) {
    if (!DECOR[d]) throw new Error('Decoración desconocida: ' + d);
    this.deco.push({ d, x, y, z, yaw, rx, k });
  }

  // Árbol: decoración + tronco sólido
  tree(x, z, kind = 'arbol') {
    this.decor(kind, x, 0, z, this.rng() * PI * 2);
    this.box(x - 0.2, 0, z - 0.2, x + 0.2, 3.5, z + 0.2, 'nada', true);
    Object.assign(this.solids[this.solids.length - 1], { hidden: true, ao: true });
  }

  // Seto de 2 m a lo largo de x o de z (decoración con colisión)
  hedge(x, z, alongZ = false) {
    this.decor('seto', x, 0, z, alongZ ? H : 0);
    const hx = alongZ ? 0.4 : 1, hz = alongZ ? 1 : 0.4;
    this.box(x - hx, 0, z - hz, x + hx, 1.0, z + hz, 'nada', true);
    Object.assign(this.solids[this.solids.length - 1], { hidden: true, ao: true });
  }
}

// Altura de la superficie de apoyo de un objeto (para poner cosas encima)
function topOf(def, lx, lz) {
  if (def.id === 'mesa_comedor') return 0.78;
  if (def.id === 'mesa_centro') return 0.445;
  if (def.id === 'mesilla') return 0.53;
  if (def.id === 'comoda') return 0.9;
  if (def.id === 'sofa' || def.id === 'sillon') return 0.52;
  if (def.id === 'cama') return 0.52;
  if (def.id === 'horno') return 0.925;
  return def.size[1];
}

// ---------------------------------------------------------------------------
// MAPA 1: Casa de la abuela
// ---------------------------------------------------------------------------
function buildCasa() {
  const b = new MapBuilder('casa');
  const L0 = 0, L1 = 3.2, L2 = 6.4, TOP = 9.0;
  b.levels = [L0, L1, L2];
  const F = 'fachada', F2 = 'fachada2', F3 = 'tablas_ext';
  const door = (a, w = 1.2, y = 0, h = 2.2) => [a, a + w, y, y + h];
  const win = (a, w, y, sill = 1.0, top = 2.1) => [a, a + w, y + sill, y + top];

  // ----- Terreno y jardín -----
  b.floor(-6, -10, 26, 0, 0, 'cesped', 'tierra');      // sur
  b.floor(-6, 14, 26, 20, 0, 'cesped', 'tierra');      // norte
  b.floor(-6, 0, 0, 14, 0, 'cesped', 'tierra');        // oeste
  b.floor(20, 0, 26, 14, 0, 'cesped', 'tierra');       // este
  b.floor(-1.2, 9.4, 0, 11.8, 0.02, 'piedra', 'tierra', 0.22);     // escalón de la puerta
  // Valla alrededor
  const V = 'valla';
  b.box(-6, 0, -10.2, 26, 1.8, -10, V);
  b.box(-6, 0, 20, 26, 1.8, 20.2, V);
  b.box(-6.2, 0, -10, -6, 1.8, 20, V);
  b.box(26, 0, -10, 26.2, 1.8, 20, V);
  // Paredes invisibles altas para no salir del mapa saltando
  b.box(-6.2, 1.8, -10.2, 26.2, 12, -10, 'nada'); b.solids[b.solids.length - 1].hidden = true;
  b.box(-6.2, 1.8, 20, 26.2, 12, 20.2, 'nada'); b.solids[b.solids.length - 1].hidden = true;
  b.box(-6.2, 1.8, -10, -6, 12, 20, 'nada'); b.solids[b.solids.length - 1].hidden = true;
  b.box(26, 1.8, -10, 26.2, 12, 20, 'nada'); b.solids[b.solids.length - 1].hidden = true;
  // Camino de piedra
  b.box(-6, 0, 9.6, -1.2, 0.02, 11.6, 'piedra');

  // ----- Planta baja (suelo y techos) -----
  b.floor(0, 0, 11, 8, L0, 'parquet', 'tierra');           // salón
  b.floor(11, 0, 20, 8, L0, 'baldosa', 'tierra');          // cocina
  b.floor(0, 8, 8, 14, L0, 'parquet', 'tierra');           // recibidor
  b.floor(8, 8, 14, 14, L0, 'baldosa', 'tierra');          // lavadero
  b.floor(14, 8, 20, 14, L0, 'baldosa_azul', 'tierra');    // baño

  // Paredes exteriores planta baja (de -0.2 a 3.0)
  const y0 = -0.2, y1 = L1 - 0.2;
  b.wallX(0, -0.1, 20.1, y0, y1, F, 'papel_amarillo', [win(2.5, 2, L0), win(7, 2, L0), win(11.6, 1.6, L0, 1.1)]);
  b.wallX(14, -0.1, 20.1, y0, y1, 'papel_verde', F, [win(10, 2, L0)]);
  b.wallZ(0, 0, 14, y0, y1, F, 'papel_amarillo', [win(3, 2, L0), door(10, 1.2, L0)]);
  b.wallZ(20, 0, 14, y0, y1, 'azulejo', F, [door(2, 1.2, L0), win(10.5, 1, L0, 1.3, 2.0)]);
  // Interiores planta baja (de 0 a 3.0)
  b.wallZ(11, 0.1, 7.9, L0, y1, 'papel_amarillo', 'azulejo', [door(3, 1.6, L0, 2.4)]);
  b.wallX(8, 0.1, 8, L0, y1, 'papel_amarillo', 'papel_verde', [door(3, 1.4, L0)]);
  b.wallX(8, 8, 11, L0, y1, 'papel_amarillo', 'azulejo_lav');
  b.wallX(8, 11, 14, L0, y1, 'azulejo', 'azulejo_lav', [door(12.6, 1.2, L0)]);
  b.wallX(8, 14, 19.9, L0, y1, 'azulejo', 'azulejo_bano');
  b.wallZ(8, 8.1, 13.9, L0, y1, 'papel_verde', 'azulejo_lav', [door(9, 1.2, L0)]);
  b.wallZ(14, 8.1, 13.9, L0, y1, 'azulejo_lav', 'azulejo_bano', [door(9.4, 1.2, L0)]);

  // Chimenea del salón (pegada a la pared z=8). El hueco del fuego es un escondite pequeño.
  b.box(6, 0, 7.3, 6.4, 0.95, 7.9, 'ladrillo');
  b.box(7.6, 0, 7.3, 8.0, 0.95, 7.9, 'ladrillo');
  b.box(5.9, 0.95, 7.2, 8.1, 1.2, 7.9, 'repisa');
  b.box(6.2, 1.2, 7.6, 7.8, y1, 7.9, 'ladrillo');
  b.box(6.4, 0, 7.75, 7.6, 0.95, 7.9, 'hollin');

  // Encimeras de la cocina
  b.box(19.3, 0, 3.6, 19.9, 0.9, 7.9, { py: 'encimera', ny: 'mueble', px: 'mueble', nx: 'mueble', pz: 'mueble', nz: 'mueble' });
  b.box(14.4, 0, 0.1, 19.9, 0.9, 0.7, { py: 'encimera', ny: 'mueble', px: 'mueble', nx: 'mueble', pz: 'mueble', nz: 'mueble' });
  b.box(15.2, 1.7, 0.1, 19.9, 2.4, 0.45, 'mueble');            // armarios altos

  // Estantes del lavadero
  b.box(8.15, 1.4, 12.9, 11.5, 1.45, 13.9, 'repisa');
  b.box(8.15, 0.6, 12.9, 11.5, 0.65, 13.9, 'repisa');

  // Escalera principal (recibidor -> planta 1), contra la pared norte
  b.stairs(1, 12.7, 'x+', 1.2, L0, L1);
  // Hueco bajo la escalera tapado (no se puede entrar por debajo)
  b.box(1, 0, 12.6, 7, 0.01, 12.7, 'escalera');

  // ----- Planta 1 -----
  b.floor(0, 0, 11, 8, L1, 'moqueta');                     // dormitorio
  b.floor(11, 0, 20, 8, L1, 'parquet');                    // cuarto de costura
  b.floor(0, 8, 20, 12.6, L1, 'parquet');                  // pasillo (sin el hueco de la escalera)
  b.floor(0, 12.6, 1, 14, L1, 'parquet');
  b.floor(7, 12.6, 20, 14, L1, 'parquet');
  b.rail(1, 12.6, 7, 12.6, L1);
  b.rail(1, 12.6, 1, 14, L1);
  const z0 = L1 - 0.2, z1 = L2 - 0.2;
  b.wallX(0, -0.1, 20.1, z0, z1, F2, 'papel_rosa', [win(2.5, 2, L1), door(8, 1.2, L1), win(14, 2, L1), win(17.5, 1.5, L1)]);
  b.wallX(14, -0.1, 20.1, z0, z1, 'papel_azul', F2, [win(10, 2, L1), win(15, 2, L1)]);
  b.wallZ(0, 0, 14, z0, z1, F2, 'papel_rosa', [win(3, 2, L1), win(10, 1, L1)]);
  b.wallZ(20, 0, 14, z0, z1, 'papel_azul', F2, [win(3, 2, L1), win(11, 1.5, L1)]);
  b.wallZ(11, 0.1, 7.9, L1, z1, 'papel_rosa', 'papel_azul', [door(5.8, 1.2, L1)]);
  b.wallX(8, 0.1, 11, L1, z1, 'papel_rosa', 'papel_azul', [door(5, 1.2, L1)]);
  b.wallX(8, 11, 19.9, L1, z1, 'papel_azul', 'papel_azul', [door(11.5, 1.2, L1)]);
  // Balcón y escalera exterior (camino alternativo al dormitorio)
  b.floor(6, -1.6, 14.4, 0, L1, 'tablas_ext', 'tablas_ext');
  b.rail(6, -1.6, 14.4, -1.6, L1);
  b.rail(6, -1.6, 6, 0, L1);
  b.stairs(20, -1.5, 'x-', 1.4, L0, L1);

  // Escalera al desván (en el pasillo, sube hacia -x)
  b.stairs(19, 8.1, 'x-', 1.2, L1, L2);
  b.rail(13, 9.4, 19, 9.4, L2);
  b.rail(19, 8.1, 19, 9.4, L2);

  // ----- Desván -----
  b.floor(0, 0, 20, 8.1, L2, 'tablas', 'yeso');
  b.floor(0, 8.1, 13, 9.4, L2, 'tablas', 'yeso');
  b.floor(19, 8.1, 20, 9.4, L2, 'tablas', 'yeso');
  b.floor(0, 9.4, 20, 14, L2, 'tablas', 'yeso');
  const a0 = L2 - 0.2;
  b.wallX(0, -0.1, 20.1, a0, TOP, F3, 'madera_vieja', [win(4, 1.2, L2, 0.9, 1.8)]);
  b.wallX(14, -0.1, 20.1, a0, TOP, 'madera_vieja', F3, [win(14, 1.2, L2, 0.9, 1.8)]);
  b.wallZ(0, 0, 14, a0, TOP, F3, 'madera_vieja', [win(6, 1.2, L2, 0.9, 1.8)]);
  b.wallZ(20, 0, 14, a0, TOP, 'madera_vieja', F3, [win(4, 1.2, L2, 0.9, 1.8)]);
  b.floor(-0.1, -0.1, 20.1, 14.1, TOP + 0.2, 'tejado', 'madera_vieja');
  // Altillo del desván: plataforma baja donde solo caben objetos pequeños
  b.box(1, L2, 1, 6, L2 + 1.2, 5, { py: 'tablas', ny: 'madera_vieja', px: 'madera_vieja', nx: 'madera_vieja', pz: 'madera_vieja', nz: 'madera_vieja' });
  b.box(6, L2, 3.6, 6.6, L2 + 0.4, 4.6, 'madera_vieja');
  b.box(6, L2, 2.6, 6.6, L2 + 0.8, 3.6, 'madera_vieja');
  // Cornisas blancas entre plantas (por fuera)
  for (const y of [L1 - 0.1, L2 - 0.1, TOP]) {
    b.box(-0.22, y - 0.16, -0.22, 20.22, y, -0.1, 'barandilla');
    b.box(-0.22, y - 0.16, 14.1, 20.22, y, 14.22, 'barandilla');
    b.box(-0.22, y - 0.16, -0.1, -0.1, y, 14.1, 'barandilla');
    b.box(20.1, y - 0.16, -0.1, 20.22, y, 14.1, 'barandilla');
  }
  // Zócalo de ladrillo por fuera
  b.box(-0.16, 0, -0.16, 20.16, 0.45, -0.1, 'ladrillo');
  b.box(-0.16, 0, 14.1, 20.16, 0.45, 14.16, 'ladrillo');
  b.box(-0.16, 0, -0.1, -0.1, 0.45, 9.95, 'ladrillo');
  b.box(-0.16, 0, 11.25, -0.1, 0.45, 14.1, 'ladrillo');
  b.box(20.1, 0, -0.1, 20.16, 0.45, 1.95, 'ladrillo');
  b.box(20.1, 0, 3.25, 20.16, 0.45, 14.1, 'ladrillo');
  // Tejado a dos aguas (solo visual), con alero, tabla de remate, cumbrera y chimenea
  const RY0 = TOP + 0.02, RY1 = TOP + 4.3, RZ = 7.0;
  b.solids.push({ b: [-0.55, RY0, -0.65, 20.55, RY1, 14.65], m: 'tejado', col: false, roof: true, gable: 'tablas_ext', under: 'madera_vieja', gx: [-0.1, 20.1], gz: [-0.1, 14.1] });
  b.trim(-0.55, RY0 - 0.14, -0.7, 20.55, RY0 + 0.06, -0.6);
  b.trim(-0.55, RY0 - 0.14, 14.6, 20.55, RY0 + 0.06, 14.7);
  b.trim(-0.6, RY1 - 0.08, RZ - 0.16, 20.6, RY1 + 0.12, RZ + 0.16, 'tejado');
  b.trim(6.35, TOP + 0.2, 7.35, 7.45, RY1 + 1.0, 8.35, 'ladrillo');
  b.trim(6.25, RY1 + 1.0, 7.25, 7.55, RY1 + 1.15, 8.45, 'piedra');
  b.trim(6.6, RY1 + 1.15, 7.6, 7.2, RY1 + 1.35, 8.1, 'hollin');
  // Porche de la puerta principal
  b.box(-1.5, 2.5, 9.15, 0.0, 2.66, 12.05, { py: 'tejado', ny: 'rodapie', px: 'rodapie', nx: 'rodapie', pz: 'rodapie', nz: 'rodapie' });
  b.box(-1.44, 0.02, 9.25, -1.3, 2.5, 9.39, 'rodapie');
  b.box(-1.44, 0.02, 11.81, -1.3, 2.5, 11.95, 'rodapie');
  // Parterres con flores junto a la fachada
  const parterre = { py: 'tierra', px: 'ladrillo', nx: 'ladrillo', pz: 'ladrillo', nz: 'ladrillo', ny: 'tierra' };
  b.box(0.4, 0, -0.95, 5.6, 0.14, -0.16, parterre);
  b.box(20.16, 0, 5.0, 20.95, 0.14, 9.5, parterre);
  for (let x = 0.8; x < 5.4; x += 0.75) b.decor('flores', x, 0.14, -0.55, b.rng() * 6, 0, 0.8);
  for (let z = 5.4; z < 9.3; z += 0.75) b.decor('flores', 20.55, 0.14, z, b.rng() * 6, 0, 0.8);

  // ----- Objetos: salón -----
  b.decor('alfombra', 4.2, 0, 3.6);
  const sofa = b.prop('sofa', 4.2, 0, 5.6, PI);
  b.on(sofa, 'cojin', -0.6, 0.1, 0.2);
  b.on(sofa, 'cojin', 0.6, 0.1, -0.3);
  b.on(sofa, 'gato_peluche', 0.1, 0.1, 0.4);
  const mesa = b.prop('mesa_centro', 4.2, 0, 3.7);
  b.on(mesa, 'tetera', -0.2, 0.05);
  b.on(mesa, 'taza', 0.15, 0.12); b.on(mesa, 'taza', 0.32, -0.1, 1);
  b.on(mesa, 'libros_pila', 0.35, 0.15, 0.3);
  b.prop('sillon', 1.6, 0, 3.4, H);
  b.prop('sillon', 6.9, 0, 3.4, -H);
  const tvMueble = b.wall('comoda', 's', 4.2, 0.1, 0);
  b.on(tvMueble, 'tele', 0, 0);
  b.on(tvMueble, 'jarron', -0.42, 0.05);
  b.prop('lampara_pie', 0.55, 0, 0.6);
  b.prop('lampara_pie', 7.6, 0, 6.8);
  const est1 = b.wall('estanteria', 'e', 1.3, 10.9, 0);
  b.fillShelf(est1, [null, { id: 'radio' }, null, { id: 'muneca' }]);
  const est2 = b.wall('estanteria', 'e', 2.4, 10.9, 0);
  b.fillShelf(est2, [{ id: 'caja_carton' }, null, { id: 'reloj_pared' }, null]);
  b.wall('piano', 'o', 6.3, 0.1, 0);
  b.prop('mecedora', 9.3, 0, 6.4, -2.4);
  b.prop('maceta', 10.4, 0, 7.4);
  b.prop('maceta', 0.5, 0, 7.4);
  b.prop('cesta_mimbre', 9.8, 0, 3.0, -0.4);
  b.on(b.props.length - 1, 'ovillo', 0.1, 0, 0);
  b.prop('ovillo', 9.4, 0, 3.6); b.prop('ovillo', 9.3, 0, 3.3);
  // Repisa de la chimenea
  b.prop('reloj_pared', 7.0, 1.2, 7.52, PI);
  b.prop('muneca', 6.05, 1.2, 7.45, PI);
  b.prop('jarron', 7.95, 1.2, 7.45, PI);
  b.decor('cuadro', 4.2, 2.0, 7.88, PI);
  b.decor('cuadro_retrato', 0.12, 1.8, 6.2, H);
  b.decor('cortina', 3.5, 1.9, 0.13, 0);
  b.decor('cortina', 8.0, 1.9, 0.13, 0);
  b.decor('lampara_techo', 4.2, 3.0, 3.6);
  b.wall('reloj_pared', 'o', 1.4, 0.1, 1.8);

  // ----- Cocina -----
  const mesaC = b.prop('mesa_comedor', 15.6, 0, 4.6);
  b.chairsAround(mesaC, 'silla', 1, true);
  b.on(mesaC, 'frutero', 0, 0);
  b.on(mesaC, 'taza', -0.5, 0.2); b.on(mesaC, 'taza', 0.5, -0.25);
  b.on(mesaC, 'botella_leche', 0.3, 0.2);
  b.wall('nevera', 'n', 11.55, 7.9, 0);
  const horno = b.wall('horno', 'n', 17.6, 7.9, 0);
  b.on(horno, 'olla', -0.16, 0.1);
  b.on(horno, 'sarten', 0.2, -0.12, 0.5);
  b.wall('papelera', 'n', 14.4, 7.9, 0);
  b.wall('cubo', 'n', 18.6, 7.9, 0);
  // Encimera este (x 19.3..19.9, z 3.6..7.9)
  b.prop('tostadora', 19.6, 0.9, 4.2, -H);
  b.prop('cafetera', 19.6, 0.9, 4.8, -H);
  b.prop('tetera', 19.6, 0.9, 5.4, -H);
  b.prop('galletero', 19.65, 0.9, 6.0, -H);
  b.prop('tarro', 19.65, 0.9, 6.4, -H); b.prop('tarro', 19.65, 0.9, 6.6, -H);
  b.prop('botella_leche', 19.7, 0.9, 7.0, -H);
  // Encimera sur (x 14.4..19.9, z 0.1..0.7)
  b.prop('olla', 15.0, 0.9, 0.4); b.prop('taza', 15.7, 0.9, 0.35); b.prop('taza', 15.9, 0.9, 0.42);
  b.prop('tarro', 16.6, 0.9, 0.35); b.prop('frutero', 17.4, 0.9, 0.4); b.prop('rollo_papel', 18.3, 0.9, 0.4);
  b.prop('sarten', 19.0, 0.9, 0.4, 0.4);
  // Encima de los armarios altos
  b.prop('tarro', 15.6, 2.4, 0.28); b.prop('galletero', 16.5, 2.4, 0.28); b.prop('caja_carton', 18.6, 2.4, 0.34);
  b.prop('maceta', 11.5, 0, 0.5);
  b.wall('reloj_pared', 'n', 15.6, 7.9, 1.8);
  b.decor('lampara_techo', 15.6, 3.0, 4.6);
  b.decor('alfombra_redonda', 15.6, 0, 4.6);

  // ----- Recibidor -----
  b.wall('reloj_pie', 's', 6.4, 8.1, 0);
  b.prop('perchero', 0.6, 0, 8.7);
  b.wall('paraguero', 'o', 9.2, 0.1, 0);
  b.prop('zapatillas', 1.2, 0, 11.6, 0.3);
  const comR = b.wall('comoda', 'e', 11.3, 7.9, 0);
  b.on(comR, 'lamparita', 0.35, 0);
  b.on(comR, 'cesta_mimbre', -0.2, 0, 0.3);
  b.prop('maceta', 7.4, 0, 12.2);
  b.prop('silla', 3.6, 0, 11.2, 0.4);
  b.prop('maleta', 4.8, 0, 9.0, 0.2);
  b.decor('cuadro_retrato', 3.0, 1.7, 8.12, 0);
  b.decor('alfombra_redonda', 3.8, 0, 10.6);
  b.decor('lampara_techo', 4, 3.0, 10.4);

  // ----- Lavadero -----
  b.wall('lavadora', 'n', 12.0, 13.9, 0);
  b.wall('lavadora', 'n', 12.7, 13.9, 0);
  b.wall('cesta_ropa', 'n', 13.5, 13.9, 0);
  b.prop('tabla_planchar', 10.6, 0, 10.4, 0.3);
  b.prop('cesta_ropa', 9.0, 0, 11.6, 0.5);
  b.prop('cubo', 9.6, 0, 8.5); b.prop('cubo', 10.0, 0, 8.55);
  b.prop('caja_carton', 8.6, 0, 8.6, 0.2);
  b.prop('regadera', 11.2, 0, 8.5, 1.0);
  b.prop('rollo_papel', 9.0, 1.45, 13.4); b.prop('rollo_papel', 9.15, 1.45, 13.4); b.prop('rollo_papel', 9.07, 1.56, 13.4);
  b.prop('caja_carton', 10.3, 1.45, 13.4); b.prop('bote_champu', 11.0, 1.45, 13.5);
  b.prop('cubo', 8.8, 0.65, 13.4); b.prop('toalla', 9.9, 0.65, 13.4); b.prop('papelera', 11.0, 0.65, 13.4);
  b.decor('lampara_techo', 11, 3.0, 11);

  // ----- Baño -----
  b.wall('banera', 'n', 17.8, 13.9, 0);
  b.prop('patito', 17.4, 0.62, 13.35, 0.5);
  b.wall('inodoro', 'e', 12.6, 19.9, 0);
  b.prop('rollo_papel', 19.7, 0, 11.6);
  b.prop('rollo_papel', 19.7, 0, 11.75); b.prop('rollo_papel', 19.7, 0.11, 11.68);
  b.wall('lavabo', 's', 17.0, 8.1, 0);
  b.prop('bote_champu', 17.15, 0.87, 8.35); b.prop('bote_champu', 16.85, 0.87, 8.35);
  b.wall('cesta_ropa', 'o', 12.8, 14.1, 0);
  b.prop('toalla', 15.0, 0, 8.4); b.prop('patito', 15.3, 0, 9.2, 2);
  b.prop('papelera', 18.6, 0, 8.4);
  b.decor('alfombra_redonda', 17.0, 0, 10.6, 0, 0, 0.6);
  b.decor('lampara_techo', 17, 3.0, 11);

  // ----- Dormitorio (planta 1) -----
  const cama = b.wall('cama', 's', 5.4, 0.1, L1);
  b.on(cama, 'bolsa_agua', 0.3, 0.3, 0.5);
  b.on(cama, 'gato_peluche', -0.4, -0.3, 0.3);
  b.on(cama, 'cojin', 0.4, -0.5, -0.2);
  const m1 = b.wall('mesilla', 's', 4.33, 0.1, L1);
  b.on(m1, 'lamparita', 0, 0);
  const m2 = b.wall('mesilla', 's', 6.45, 0.1, L1);
  b.on(m2, 'lamparita', 0, 0);
  b.on(m2, 'taza', 0.12, 0.1);
  b.wall('armario', 'o', 6.4, 0.1, L1);
  const com = b.wall('comoda', 'e', 2.6, 10.9, L1);
  b.on(com, 'muneca', -0.3, 0); b.on(com, 'muneca', 0.05, 0, 0.3); b.on(com, 'jarron', 0.38, 0);
  b.prop('mecedora', 9.0, L1, 5.6, -2.5);
  b.prop('ovillo', 9.6, L1, 6.2); b.prop('cesta_mimbre', 8.4, L1, 6.6, 0.3);
  b.prop('cesta_ropa', 1.0, L1, 7.2);
  b.prop('zapatillas', 4.2, L1, 2.4, -0.2);
  b.prop('maleta', 2.0, L1, 4.9, 1.2);
  b.prop('maceta', 10.4, L1, 0.6);
  b.wall('reloj_pared', 's', 5.4, 0.1, L1 + 1.8);
  b.decor('alfombra', 5.4, L1, 3.6, H);
  b.decor('cortina', 3.5, L1 + 1.9, 0.13, 0);
  b.decor('cuadro', 0.12, L1 + 1.8, 3.0, H);
  b.decor('lampara_techo', 5.0, L2 - 0.2, 3.6);

  // ----- Cuarto de costura -----
  const mesaK = b.prop('mesa_comedor', 15.5, L1, 2.0);
  b.on(mesaK, 'maquina_coser', -0.3, 0);
  b.on(mesaK, 'ovillo', 0.4, 0.2); b.on(mesaK, 'ovillo', 0.55, 0.0); b.on(mesaK, 'lamparita', 0.6, -0.3);
  b.prop('silla', 15.2, L1, 3.0, PI);
  b.prop('maniqui', 12.0, L1, 1.0, 0.6);
  b.prop('maniqui', 18.8, L1, 6.8, -2.6);
  const est3 = b.wall('estanteria', 'n', 14.0, 7.9, L1);
  b.fillShelf(est3, [{ id: 'cesta_mimbre' }, null, { id: 'radio' }, null]);
  const est4 = b.wall('estanteria', 'n', 15.1, 7.9, L1);
  b.fillShelf(est4, [null, { id: 'libros_pila' }, null, { id: 'tarro' }]);
  b.prop('sillon', 18.2, L1, 3.6, -1.8);
  b.prop('cesta_mimbre', 19.2, L1, 1.0, 0.2);
  b.prop('caja_carton', 19.2, L1, 7.3, 0.3);
  b.on(b.props.length - 1, 'ovillo', 0, 0);
  b.prop('lampara_pie', 19.4, L1, 5.0);
  b.decor('alfombra_redonda', 15.5, L1, 4.4);
  b.decor('lampara_techo', 15.5, L2 - 0.2, 4);

  // ----- Pasillo de arriba -----
  const comP = b.wall('comoda', 'n', 10.5, 13.9, L1);
  b.on(comP, 'jarron', 0, 0); b.on(comP, 'radio', 0.3, 0);
  b.prop('maceta', 8.4, L1, 13.4);
  b.prop('silla', 12.2, L1, 13.4, PI);
  b.prop('caja_carton', 19.4, L1, 13.4); b.prop('caja_carton', 18.9, L1, 13.4, 0.4);
  b.prop('baul', 16.0, L1, 13.5, PI);
  b.prop('paraguero', 0.4, L1, 9.0);
  b.wall('reloj_pared', 'n', 6.0, 13.9, L1 + 1.8);
  b.decor('cuadro', 9.5, L1 + 1.7, 8.12, 0);
  b.decor('cuadro_retrato', 13.4, L1 + 1.7, 13.88, PI);
  b.decor('lampara_techo', 10, L2 - 0.2, 11);

  // ----- Desván -----
  b.prop('baul', 10.0, L2, 0.6);
  b.prop('baul', 18.6, L2, 2.0, -H);
  b.prop('maleta', 9.0, L2, 0.5, 0.1);
  b.prop('maleta', 2.0, L2 + 1.2, 2.0, 0.5); // en el altillo
  b.prop('muneca', 3.5, L2 + 1.2, 1.6, 0.3);
  b.prop('gato_peluche', 4.6, L2 + 1.2, 3.8, -0.8);
  b.prop('caja_carton', 2.4, L2 + 1.2, 4.1);
  b.prop('caballito', 8.6, L2, 6.0, 0.7);
  b.prop('tele', 12.4, L2, 0.6);
  b.prop('sillon', 14.2, L2, 4.5, 2.6);
  b.prop('lampara_pie', 12.0, L2, 12.6);
  b.prop('mecedora', 3.0, L2, 11.0, 1.2);
  b.prop('maniqui', 6.8, L2, 12.8, 2.8);
  const est5 = b.wall('estanteria', 'n', 9.0, 13.9, L2);
  b.fillShelf(est5, [{ id: 'caja_carton' }, { id: 'radio' }, null, { id: 'muneca' }]);
  // Pilas de cajas que forman pasillos
  for (const [x, z, n] of [[4.0, 8.0, 3], [4.6, 8.0, 2], [11.0, 9.8, 2], [16.4, 6.0, 3], [17.0, 6.0, 1], [2.0, 13.2, 2], [14.0, 12.8, 2], [7.4, 3.0, 1]]) {
    for (let i = 0; i < n; i++) b.prop('caja_carton', x, L2 + i * 0.42, z, b.rng() * 0.4 - 0.2);
  }
  b.prop('libros_pila', 15.5, L2, 10.2, 0.4);
  b.prop('cesta_mimbre', 6.0, L2, 10.0, 0.9);
  b.prop('olla', 12.8, L2, 10.2); b.prop('cubo', 18.9, L2, 12.8);
  b.prop('lamparita', 8.2, L2, 3.8);
  b.prop('reloj_pared', 19.0, L2, 9.9, -0.4);
  b.decor('lampara_techo', 8, TOP, 7);
  b.decor('lampara_techo', 15, TOP, 7);

  // ----- Jardín -----
  b.prop('banco_jardin', -3.5, 0, -2.0, H);
  b.prop('banco_jardin', 10.0, 0, -8.6);
  b.prop('carretilla', 23.0, 0, 6.0, 0.4);
  b.prop('regadera', 22.6, 0, 7.4, 1.2);
  b.prop('cubo', 23.6, 0, 7.6);
  b.prop('maceta', 21.0, 0, 1.2); b.prop('maceta', 21.0, 0, 4.0);
  b.prop('seta_jardin', 2.0, 0, -5.0); b.prop('seta_jardin', 2.6, 0, -5.6); b.prop('seta_jardin', 16.0, 0, -6.0);
  b.prop('seta_jardin', -4.0, 0, 16.0); b.prop('seta_jardin', 24.0, 0, 17.6);
  b.prop('pajarera', -4.6, 0, 6.0, H);
  b.prop('caja_carton', 23.4, 0, 12.8, 0.3); b.prop('caja_carton', 23.8, 0, 13.4, -0.2);
  b.prop('cesta_mimbre', 4.0, 0, -8.0, 0.3);
  // Balcón
  b.prop('maceta', 6.5, L1, -1.1); b.prop('maceta', 12.0, L1, -1.1);
  b.prop('silla', 10.2, L1, -0.8, 0.3); b.prop('regadera', 7.6, L1, -1.2, 0.2);
  // Árboles y arbustos
  b.tree(-3.8, -7.6); b.tree(5.0, -7.8, 'pino'); b.tree(14.0, -8.4); b.tree(23.6, -7.4, 'pino');
  b.tree(-4.4, 3.0, 'pino'); b.tree(23.8, 10.0); b.tree(2.0, 17.6); b.tree(12.0, 18.0, 'pino'); b.tree(20.0, 17.0);
  for (const [x, z] of [[-1.5, -1.5], [19.0, -3.5], [-2.0, 13.0], [8.0, 15.4], [16.5, 15.6], [22.0, -0.5], [-5, 9]]) b.decor('arbusto', x, 0, z, b.rng() * 6);
  for (const [x, z] of [[1, -3], [6, -4.5], [11, -5], [-2, -6], [18, -5.5], [22, 3], [-4, 12], [4, 16], [14, 17], [24, 15]]) b.decor('flores', x, 0, z, b.rng() * 6);
  b.decor('buzon', -5.0, 0, 12.2, H);
  // Setos junto a la valla
  for (const x of [17, 19, 21, 23, 25]) b.hedge(x, -9.55);
  for (const z of [-8.5, -6.5, -4.5]) b.hedge(-5.55, z, true);
  b.decor('farola', -5.2, 0, 8.6);

  return {
    id: 'casa',
    name: 'Casa de la abuela',
    desc: 'Salón, cocina, baño, dormitorio, desván y jardín.',
    dark: false,
    music: 'casa',
    indoor: [-0.6, -1.8, 20.6, 14.6],
    outside: { ground: '#86cf73', hill: '#9bd88a' },  // prado y colinas más allá de la valla (solo visual)  // zona cubierta: dentro, lo de pisos de arriba no da sombra
    sky: { top: '#5ab8ff', bottom: '#d8f1ff', fog: '#cfeaff', fogNear: 55, fogFar: 150 },
    sun: { color: '#fff4dc', intensity: 1.6, ambient: 1.05 },
    levels: [L0, L1, L2, TOP + 0.2],
    bounds: { min: [-6, -1, -10], max: [26, 12, 20] },
    spawns: {
      hunter: [[2.5, 0, 9.5], [4.5, 0, 9.8], [6.0, 0, 10.2], [2.0, 0, 10.8], [5.0, 0, 11.4], [3.0, 0, 9.0]],
      prop: [[3.0, 0, 2.0], [5.5, 0, 2.2], [8.5, 0, 1.6], [13.0, 0, 2.6], [15.0, 0, 6.6], [9.0, 0, 9.5], [16.0, 0, 11.0], [4.0, L1, 6.6], [15.0, L1, 5.0], [8.0, L1, 11.0], [10.0, L2, 5.0], [-2.0, 0, -4.0]],
    },
    solids: b.solids,
    props: b.props,
    deco: b.deco,
  };
}

// ---------------------------------------------------------------------------
// Lista de mapas (orden de red: solo crece por el final)
// ---------------------------------------------------------------------------
export const MAP_IDS = ['casa', 'super', 'jugueteria'];
export const MAP_INFO = {
  casa: { name: 'Casa de la abuela', desc: 'Salón, cocina, baño, dormitorio, desván y jardín.', ready: true },
  super: { name: 'Supermercado', desc: 'Pasillos, cajas, almacén y parking.', ready: false },
  jugueteria: { name: 'Juguetería de noche', desc: 'Oscuro: se juega con linterna.', ready: false },
};
const BUILDERS = { casa: buildCasa };
const cache = new Map();

export function getMap(id) {
  if (!BUILDERS[id]) throw new Error('Mapa no disponible: ' + id);
  if (!cache.has(id)) cache.set(id, BUILDERS[id]());
  return cache.get(id);
}

export const availableMaps = () => MAP_IDS.filter((id) => MAP_INFO[id].ready);

// ---------------------------------------------------------------------------
// Colisiones del mapa: cajas para physics.createWorld
// ---------------------------------------------------------------------------
export function mapColliders(map) {
  const out = [];
  for (const s of map.solids) {
    if (s.col === false) continue;
    out.push({ min: s.b.slice(0, 3), max: s.b.slice(3, 6), ref: -1, solid: true });
  }
  map.props.forEach((p, i) => {
    for (const box of propBoxes(p)) out.push({ ...box, ref: i });
  });
  return out;
}

// Cajas de colisión (AABB + OBB exacta) de un objeto colocado
export function propBoxes(p) {
  const def = PROPS[p.t];
  const [w, h, d] = def.size;
  const subs = def.hit || [[0, h / 2, 0, w / 2, h / 2, d / 2]];
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  return subs.map(([lx, ly, lz, hx, hy, hz]) => {
    const cx = p.x + c * lx + s * lz, cz = p.z - s * lx + c * lz, cy = p.y + ly;
    const ac = Math.abs(c), as = Math.abs(s);
    const ex = ac * hx + as * hz, ez = as * hx + ac * hz;
    return {
      min: [cx - ex, cy - hy, cz - ez], max: [cx + ex, cy + hy, cz + ez],
      solid: !def.ghost,
      obb: { x: cx, y: cy, z: cz, hx, hy, hz, yaw: p.yaw },
    };
  });
}

// Nivel (piso) en el que está una altura dada
export function levelAt(map, y) {
  let lv = 0;
  for (let i = 0; i < map.levels.length - 1; i++) if (y >= map.levels[i] - 0.5) lv = i;
  return lv;
}
