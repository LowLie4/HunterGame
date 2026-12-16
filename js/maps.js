// Mapas como DATOS. Módulo puro: genera cajas de estructura, objetos colocados y decoración.
// IMPORTANTE (red): el orden de MAP_IDS es el identificador que viaja por la red. Solo crece por el final.

import { PROPS, PROP_INDEX } from './props.js';
import { DECOR } from './decor.js';
import { makeRng, hashString } from './rng.js';

const PI = Math.PI, H = PI / 2;
// Materiales de fachada: su lado de la pared es el de fuera (lleva contraventanas, no rodapiés)
const EXTERIOR = new Set(['fachada', 'fachada2', 'tablas_ext', 'encalado']);
const RUSTICO = new Set(['madera_vieja']);
// Materiales sin rodapié ni moldura (chapa, hormigón, fachadas de tienda)
const DESNUDO = new Set(['chapa', 'chapa_blanca', 'hormigon', 'fachada_tienda', 'ladrillo', 'fachada_oficina', 'casco', 'casco_azul', 'granero']);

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
      if (DESNUDO.has(m)) continue;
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
// Ayudas compartidas por los mapas de tienda
// ---------------------------------------------------------------------------
// Caja invisible con colisión (límites del mapa, coches…)
function invisible(b, x0, y0, z0, x1, y1, z1, ao = false) {
  b.box(x0, y0, z0, x1, y1, z1, 'nada', true);
  Object.assign(b.solids[b.solids.length - 1], { hidden: true, ao });
}

// Valla del perímetro con paredes invisibles altas para no salir saltando
function perimeter(b, x0, z0, x1, z1, m, h = 1.8, top = 12) {
  b.box(x0, 0, z0 - 0.2, x1, h, z0, m);
  b.box(x0, 0, z1, x1, h, z1 + 0.2, m);
  b.box(x0 - 0.2, 0, z0, x0, h, z1, m);
  b.box(x1, 0, z0, x1 + 0.2, h, z1, m);
  invisible(b, x0 - 0.2, h, z0 - 0.2, x1 + 0.2, top, z0);
  invisible(b, x0 - 0.2, h, z1, x1 + 0.2, top, z1 + 0.2);
  invisible(b, x0 - 0.2, h, z0, x0, top, z1);
  invisible(b, x1, h, z0, x1 + 0.2, top, z1);
}

// Coche aparcado: decoración + caja de colisión. alongZ: el coche mira a lo largo de z.
function car(b, x, z, alongZ = true, flip = false) {
  b.decor('coche', x, 0, z, (alongZ ? 0 : H) + (flip ? PI : 0));
  const hx = alongZ ? 0.92 : 2.05, hz = alongZ ? 2.05 : 0.92;
  invisible(b, x - hx, 0, z - hz, x + hx, 1.45, z + hz, true);
}

// Estantería de dos caras a lo largo de z (góndola). ys: alturas de las baldas (la primera es el zócalo).
// Devuelve una función para llenar una balda: fill(side, nivel, ids, hueco)
function gondola(b, cx, z0, z1, ys, depth = 0.45, top = 2.0, m = 'chapa_blanca', mb = 'repisa') {
  const sp = 0.08;
  b.box(cx - sp, 0, z0, cx + sp, top, z1, m);                                  // espalda
  b.box(cx - sp - depth, 0, z0, cx + sp + depth, ys[0], z1, m);               // zócalo
  for (const y of ys.slice(1)) b.box(cx - sp - depth, y - 0.04, z0, cx + sp + depth, y, z1, mb);
  b.box(cx - sp - depth - 0.02, 0, z0 - 0.06, cx + sp + depth + 0.02, top, z0, m); // laterales
  b.box(cx - sp - depth - 0.02, 0, z1, cx + sp + depth + 0.02, top, z1 + 0.06, m);
  return (side, lv, ids, gap = 0.08, skip = 0.15) => {
    const y = ys[lv], x = cx + side * (sp + depth / 2 + 0.01);
    let z = z0 + 0.06;
    let k = 0;
    while (true) {
      const id = ids[k % ids.length];
      const def = PROPS[PROP_INDEX[id]];
      const w = def.size[0];
      if (z + w > z1 - 0.06) break;
      if (b.rng() >= skip) b.prop(id, x, y, z + w / 2, side > 0 ? H : -H);
      z += w + gap;
      k++;
    }
  };
}

// Estantería pegada a una pared a lo largo de x, mirando a +z (dir = 1) o a -z (dir = -1).
// ys: alturas de las baldas sobre base (la primera es el zócalo). Devuelve fill(nivel, ids, hueco, salto).
function wallShelf(b, x0, x1, zw, dir, ys, depth = 0.5, top = 2.1, m = 'mueble', mb = 'repisa', base = 0) {
  const za = dir > 0 ? zw : zw - depth, zb = dir > 0 ? zw + depth : zw;
  b.box(x0, base, za, x1, base + ys[0], zb, m);
  for (const y of ys.slice(1)) b.box(x0, base + y - 0.04, za, x1, base + y, zb, mb);
  b.box(x0 - 0.06, base, za, x0, base + top, zb, m);
  b.box(x1, base, za, x1 + 0.06, base + top, zb, m);
  return (lv, ids, gap = 0.08, skip = 0.15) => {
    const y = base + ys[lv], z = zw + dir * (depth / 2 + 0.01);
    let x = x0 + 0.06, k = 0;
    while (true) {
      const id = ids[k % ids.length];
      const w = PROPS[PROP_INDEX[id]].size[0];
      if (x + w > x1 - 0.06) break;
      if (b.rng() >= skip) b.prop(id, x + w / 2, y, z, dir > 0 ? 0 : PI);
      x += w + gap;
      k++;
    }
  };
}

// Igual, pero pegada a una pared a lo largo de z (en x = xw), mirando a +x (dir = 1) o a -x (dir = -1)
function wallShelfZ(b, z0, z1, xw, dir, ys, depth = 0.5, top = 2.1, m = 'mueble', mb = 'repisa', base = 0) {
  const xa = dir > 0 ? xw : xw - depth, xb = dir > 0 ? xw + depth : xw;
  b.box(xa, base, z0, xb, base + ys[0], z1, m);
  for (const y of ys.slice(1)) b.box(xa, base + y - 0.04, z0, xb, base + y, z1, mb);
  b.box(xa, base, z0 - 0.06, xb, base + top, z0, m);
  b.box(xa, base, z1, xb, base + top, z1 + 0.06, m);
  return (lv, ids, gap = 0.08, skip = 0.15) => {
    const y = base + ys[lv], x = xw + dir * (depth / 2 + 0.01);
    let z = z0 + 0.06, k = 0;
    while (true) {
      const id = ids[k % ids.length];
      const w = PROPS[PROP_INDEX[id]].size[0];
      if (z + w > z1 - 0.06) break;
      if (b.rng() >= skip) b.prop(id, x, y, z + w / 2, dir > 0 ? H : -H);
      z += w + gap;
      k++;
    }
  };
}

// Mostrador o mesa maciza con tapa de otro material
function counter(b, x0, z0, x1, z1, h, side = 'mueble', top = 'encimera') {
  b.box(x0, 0, z0, x1, h, z1, { py: top, ny: side, px: side, nx: side, pz: side, nz: side });
}

// ---------------------------------------------------------------------------
// MAPA 2: Supermercado
// ---------------------------------------------------------------------------
function buildSuper() {
  const b = new MapBuilder('super');
  const L0 = 0, L1 = 3.0, ROOF = 5.2;
  b.levels = [L0, L1, ROOF];
  const IN = 'pared_super', OUT = 'chapa', HG = 'hormigon';
  const door = (a, w, h = 2.6) => [a, a + w, L0, L0 + h];

  // ----- Suelos -----
  b.floor(-4, -12, 34, 0, 0, 'asfalto', 'tierra');   // aparcamiento
  b.floor(-4, 0, 0, 28, 0, 'asfalto', 'tierra');     // callejón oeste
  b.floor(30, 0, 34, 28, 0, 'asfalto', 'tierra');    // muelle este
  b.floor(0, 0, 30, 20, 0, 'terrazo', 'tierra');     // sala de ventas
  b.floor(0, 20, 30, 28, 0, HG, 'tierra');           // almacén
  b.box(-4, 0, -1.6, 34, 0.12, 0, 'acera');          // acera delante de la tienda
  perimeter(b, -4, -12, 34, 28, 'valla');

  // ----- Paredes y techo -----
  const y0 = -0.2, y1 = ROOF - 0.2;
  b.wallX(0, -0.1, 30.1, y0, y1, OUT, IN, [door(12, 4, 2.8), [2, 9, 1.0, 2.6], [19, 27, 1.0, 2.6]]);
  b.wallX(28, -0.1, 30.1, y0, y1, HG, OUT);
  b.wallZ(0, 0, 28, y0, y1, OUT, IN, [door(10.8, 1.4), door(23, 1.4)]);
  b.wallZ(30, 0, 28, y0, y1, IN, OUT, [door(17, 1.4), door(21.5, 4, 3.4)]);
  // Pared entre la sala y el almacén, con dos puertas batientes
  b.wallX(20, 0.1, 29.9, L0, y1, IN, HG, [door(3, 2), door(25, 2)]);
  b.floor(0, 0, 30, 28, ROOF, 'chapa', 'yeso');      // techo

  // ----- Cajas registradoras (cerca de la entrada) -----
  for (const x of [3.5, 7.5, 20.5, 24.5]) {
    counter(b, x, 2.4, x + 0.9, 5.0, 0.9, 'chapa_blanca', 'cinta');
    b.prop('caja_registradora', x + 0.45, 0.9, 4.6, -H);
    b.prop('bolsa_compra', x + 0.45, 0.9, 3.2, b.rng() * 6);
    b.prop('papelera', x + 1.3, 0, 4.7);
  }
  b.prop('monitor', 4.0, 0.9, 2.7, -H);
  b.prop('silla_oficina', 8.95, 0, 4.0, -H, 1);
  b.prop('silla_oficina', 21.95, 0, 3.6, -H, 0);

  // ----- Góndolas (pasillos) -----
  const ys = [0.14, 0.64, 1.14, 1.64];
  const temas = [
    [['lata', 'lata', 'tarro'], ['caja_cereales', 'galletero'], ['lata', 'ketchup'], ['caja_cereales']],
    [['garrafa', 'botella_agua'], ['botella_agua', 'botella_aceite'], ['botella_leche', 'brick_leche'], ['botella_aceite', 'ketchup']],
    [['bolsa_patatas', 'caja_cereales'], ['bolsa_patatas'], ['galletero', 'tarro', 'cafetera'], ['bolsa_patatas', 'lata']],
    [['paquete_papel'], ['detergente', 'detergente', 'cubo'], ['detergente', 'paquete_papel'], ['paquete_papel']],
    [['caja_carton', 'paquete_papel'], ['brick_leche', 'tarro'], ['lata', 'caja_cereales'], ['garrafa', 'detergente']],
  ];
  [7, 11, 15, 19, 23].forEach((cx, gi) => {
    const fill = gondola(b, cx, 7, 15.5, ys);
    for (const side of [-1, 1]) for (let lv = 0; lv < 4; lv++) {
      const ids = temas[gi][(lv + (side > 0 ? 1 : 0)) % 4];
      fill(side, lv, ids, 0.3 + b.rng() * 0.3, 0.3);
    }
    b.decor('cartel_pasillo', cx, y1, 11.2, H);
  });
  // Islas de ofertas entre pasillos y frigoríficos
  b.prop('palet_cajas', 13.0, 0, 17.4, 0);
  b.prop('palet_cajas', 17.4, 0, 17.4, 0.1);
  b.prop('palet', 9.0, 0, 17.4, 0);
  for (const [x, z] of [[8.7, 17.2], [9.3, 17.6], [8.9, 17.7]]) b.prop('garrafa', x, 0.14, z, b.rng() * 6);
  b.prop('caja_carton', 21.0, 0, 17.5, 0.2); b.prop('caja_carton', 21.0, 0.42, 17.5, -0.1);

  // ----- Frigoríficos (pared norte de la sala) -----
  const nev = wallShelf(b, 6.2, 23.8, 19.9, -1, [0.3, 0.8, 1.3, 1.8], 0.75, 2.3, 'chapa_blanca', 'chapa');
  b.box(6.2, 2.3, 19.1, 23.8, 2.55, 19.9, 'chapa_blanca');
  nev(0, ['queso', 'jamon'], 0.15, 0.2);
  nev(1, ['brick_leche', 'brick_leche', 'botella_leche'], 0.08, 0.3);
  nev(2, ['caja_huevos', 'queso'], 0.1, 0.3);
  nev(3, ['lata', 'botella_agua', 'tarro'], 0.08, 0.35);

  // ----- Frutería (oeste) -----
  counter(b, 1.0, 7.5, 3.4, 10.5, 0.75, 'mueble', 'repisa');
  counter(b, 1.0, 12.5, 3.4, 15.5, 0.75, 'mueble', 'repisa');
  const frutaA = [['caja_manzanas', 1.6, 8.2], ['caja_naranjas', 2.7, 8.2], ['caja_naranjas', 1.6, 9.8], ['caja_manzanas', 2.7, 9.8]];
  for (const [id, x, z] of frutaA) b.prop(id, x, 0.75, z, H);
  b.prop('sandia', 1.7, 0.75, 13.2, 0.4); b.prop('sandia', 2.6, 0.75, 13.3, -0.3);
  b.prop('pina', 1.5, 0.75, 14.3); b.prop('pina', 1.9, 0.75, 14.9, 1);
  b.prop('platanos', 2.8, 0.75, 14.4, 0.6); b.prop('lechuga', 2.9, 0.75, 15.1);
  b.prop('calabaza', 3.9, 0, 7.0, 0.3); b.prop('calabaza', 0.7, 0, 16.6);
  b.prop('bascula', 3.9, 0, 11.6, H);
  b.prop('cesta_compra', 3.9, 0, 16.6, 0.5);
  b.prop('maceta', 0.6, 0, 6.2);
  for (const z of [8.5, 14]) b.decor('fluorescente', 2.2, y1, z, H);

  // ----- Panadería (este) -----
  counter(b, 26.4, 8.0, 27.2, 16.0, 1.0, 'mueble', 'encimera');
  b.prop('tarta', 26.8, 1.0, 9.0);
  b.prop('barra_pan', 26.8, 1.0, 10.5, H); b.prop('barra_pan', 26.85, 1.0, 11.4, H + 0.1);
  b.prop('rosquilla', 26.8, 1.0, 12.4); b.prop('rosquilla', 26.7, 1.0, 12.7); b.prop('rosquilla', 26.95, 1.0, 12.55);
  b.prop('bascula', 26.8, 1.0, 14.2, -H);
  b.prop('caja_registradora', 26.8, 1.0, 15.4, -H);
  const pan = (() => {
    const ysP = [0.2, 0.75, 1.3, 1.85];
    b.box(29.3, 0, 8.0, 29.9, ysP[0], 16.0, 'mueble');
    for (const y of ysP.slice(1)) b.box(29.3, y - 0.04, 8.0, 29.9, y, 16.0, 'repisa');
    return ysP;
  })();
  for (let z = 8.5; z < 15.6; z += 0.75) b.prop('barra_pan', 29.6, pan[1], z, H + (b.rng() - 0.5) * 0.1);
  for (let z = 8.4; z < 15.8; z += 0.5) if (b.rng() < 0.75) b.prop('rosquilla', 29.55, pan[2], z);
  b.prop('bolsa_compra', 29.6, pan[3], 9.0, -H); b.prop('bolsa_compra', 29.6, pan[3], 12.0, -H); b.prop('galletero', 29.6, pan[3], 14.0);
  b.prop('bolsa_compra', 29.6, pan[0], 13.5, -H);
  b.prop('cubo_fregona', 28.3, 0, 6.8, 0.5);
  b.prop('senal_suelo', 25.0, 0, 6.4, 0.8);

  // ----- Entrada -----
  for (let i = 0; i < 5; i++) b.prop('carrito', 12.6 + i * 0.12, 0, 1.4 + i * 0.32, 0, 0);
  for (let i = 0; i < 3; i++) b.prop('cesta_compra', 16.4, i * 0.21, 1.0, 0.05 * i);
  b.prop('maquina_bebidas', 10.5, 0, 0.5);
  b.prop('extintor', 1.0, 0, 0.3);
  b.prop('extintor', 29.6, 0, 19.0);
  b.prop('papelera', 16.8, 0, 2.2);
  b.prop('senal_suelo', 14.0, 0, 6.0, 0.3);
  for (const z of [3, 6.4, 11, 17.6]) for (const x of [4, 10, 16, 22, 27]) b.decor('fluorescente', x, y1, z, H);
  b.decor('letrero_super', 14, 3.9, -0.1, PI);

  // ----- Almacén -----
  b.floor(0.1, 20.1, 9.0, 27.9, L1, 'tablas', HG);   // altillo de la oficina
  b.stairs(9 + 15 * 0.375, 20.4, 'x-', 1.2, L0, L1);
  b.rail(9.0, 21.7, 9.0, 27.9, L1);
  b.box(0.1, 0, 26.9, 0.5, L1 - 0.2, 27.3, 'chapa');   // columnas del altillo
  b.box(8.6, 0, 26.9, 9.0, L1 - 0.2, 27.3, 'chapa');
  b.box(8.6, 0, 22.1, 9.0, L1 - 0.2, 22.5, 'chapa');
  // Oficina del altillo
  const mesa = b.prop('mesa_oficina', 3.0, L1, 26.9, PI);
  b.on(mesa, 'monitor', 0.2, 0);
  b.prop('silla_oficina', 3.1, L1, 25.9, 0.2);
  b.prop('archivador', 0.5, L1, 23.0, H);
  b.prop('archivador', 0.5, L1, 23.6, H);
  b.prop('dispensador_agua', 6.0, L1, 27.5);
  b.prop('papelera', 5.2, L1, 27.5);
  b.prop('caja_carton', 7.9, L1, 26.9, 0.2); b.prop('caja_carton', 8.0, L1, 26.4, -0.3);
  const mesa2 = b.prop('mesa_oficina', 5.5, L1, 22.0, H);
  b.on(mesa2, 'caja_registradora', 0.1, 0); b.on(mesa2, 'libros_pila', -0.4, 0.1, 0.3);
  b.prop('silla_oficina', 6.4, L1, 22.2, -H);
  // Debajo del altillo: cuarto de limpieza y bidones
  b.prop('cubo_fregona', 1.0, 0, 27.3, 0.3);
  b.prop('bidon', 2.0, 0, 27.3); b.prop('bidon', 2.65, 0, 27.4);
  b.prop('cubo', 0.6, 0, 25.0); b.prop('cono_trafico', 6.6, 0, 26.0); b.prop('cono_trafico', 7.2, 0, 26.4, 0.4);
  b.prop('palet', 4.8, 0, 24.9, H);
  for (const [x, z, n] of [[1.0, 21.5, 2], [1.6, 22.4, 1], [6.8, 21.4, 3]]) for (let i = 0; i < n; i++) b.prop('caja_carton', x, i * 0.42, z, b.rng() * 0.5 - 0.25);
  // Estanterías de palés (dos alturas transitables)
  const rack = (x0, x1, z0, z1) => {
    for (let x = x0; x <= x1 + 0.01; x += 3) b.box(x - 0.05, 0, z0, x + 0.05, L1 + 1.2, z0 + 0.1, 'chapa'), b.box(x - 0.05, 0, z1 - 0.1, x + 0.05, L1 + 1.2, z1, 'chapa');
    b.box(x0 - 0.05, 1.44, z0, x1 + 0.05, 1.5, z1, 'chapa');
    b.box(x0 - 0.05, L1 - 0.06, z0, x1 + 0.05, L1, z1, 'chapa');
  };
  rack(12, 24, 23.4, 24.6);
  rack(11, 29, 26.6, 27.8);
  const pal = (x, y, z, id = 'palet_cajas') => b.prop(id, x, y, z, 0);
  for (const x of [13.5, 19.5, 22.5]) pal(x, 1.5, 24.0);
  for (const x of [16.5]) pal(x, 0, 24.0);
  for (const x of [13.5, 22.5]) pal(x, L1, 24.0);
  pal(18.0, L1, 24.0, 'palet');
  for (const x of [12.5, 18.5, 24.5]) pal(x, 1.5, 27.2);
  for (const x of [15.5, 27.5]) pal(x, 0, 27.2);
  for (const x of [15.5, 21.5, 27.5]) pal(x, L1, 27.2);
  b.prop('caja_carton', 21.5, 1.5, 27.2); b.prop('bidon', 12.5, L1, 27.2); b.prop('garrafa', 24.2, L1, 27.0);
  // Suelo del almacén
  b.prop('carretilla_mano', 23.6, 0, 21.2, -0.4);
  b.prop('palet', 18.0, 0, 21.9, 0.1); b.prop('palet', 18.0, 0.14, 21.9, -0.05); b.prop('palet', 18.0, 0.28, 21.95, 0.08);
  b.prop('palet_cajas', 21.7, 0, 22.0, H);
  b.prop('bidon', 28.9, 0, 20.8); b.prop('bidon', 29.3, 0, 21.6, 0, 1);
  b.prop('caja_carton', 25.0, 0, 25.6, 0.3); b.prop('caja_carton', 25.6, 0, 25.4, -0.2);
  b.prop('cubo', 10.6, 0, 26.1); b.prop('extintor', 10.4, 0, 27.6);
  for (const x of [4, 12, 20, 26]) b.decor('fluorescente', x, y1, 24.5, 0);

  // ----- Exterior: aparcamiento, callejones y muelle -----
  for (const [x, z, a, f] of [[1.5, -7, true, false], [7.5, -7.2, true, true], [22.5, -6.8, true, false], [28.5, -7.1, true, true]]) car(b, x, z, a, f);
  for (let x = 0; x <= 33; x += 3) b.decor('raya', x, 0, -7, 0);
  b.prop('carrito', 20.6, 0, -3.6, 0.6); b.prop('carrito', 18.6, 0, -8.6, 2.2);
  b.prop('carrito', 6.0, 0, -10.6, -0.4);
  b.prop('cono_trafico', 12.0, 0, -10.5); b.prop('cono_trafico', 13.0, 0, -10.6, 0.5); b.prop('cono_trafico', 27.0, 0, -3.0);
  b.prop('banco_jardin', 6.0, 0.12, -1.0, PI); b.prop('banco_jardin', 22.5, 0.12, -1.0, PI);
  b.prop('papelera', 8.0, 0.12, -1.1); b.prop('papelera', 20.3, 0.12, -1.1);
  b.prop('maceta', 11.0, 0.12, -0.8); b.prop('maceta', 17.0, 0.12, -0.8);
  b.prop('contenedor', -2.0, 0, 4.0, H); b.prop('contenedor', -2.0, 0, 6.2, H, 1); b.prop('contenedor', -2.0, 0, 19.0, H, 2);
  b.prop('bidon', -3.2, 0, 26.6); b.prop('palet', -2.2, 0, 23.0, H); b.prop('caja_carton', -1.0, 0, 9.0, 0.4);
  b.prop('cubo', -3.4, 0, 14.4); b.prop('bolsa_compra', -0.6, 0, 16.0, 1.2);
  // Muelle de carga
  b.prop('palet_cajas', 32.6, 0, 24.0, H); b.prop('palet_cajas', 32.6, 0, 25.4, H);
  b.prop('palet', 31.2, 0, 19.0); b.prop('palet', 31.2, 0.14, 19.0, 0.1);
  b.prop('contenedor', 32.8, 0, 14.0, -H); b.prop('contenedor', 32.8, 0, 3.0, -H, 2);
  b.prop('bidon', 33.3, 0, 7.0); b.prop('bidon', 33.3, 0, 7.7, 0, 2); b.prop('cono_trafico', 31.0, 0, 27.0);
  b.prop('carretilla_mano', 31.3, 0, 21.0, 0.6);
  b.prop('caja_carton', 33.2, 0, 10.8, 0.2); b.prop('caja_carton', 33.2, 0, 11.4, -0.3);
  for (const [x, z] of [[-3, -11], [33, -11], [-3, -1.2], [33, -1.2], [16, -11.2]]) b.decor('farola', x, 0, z);
  b.tree(-2.6, -9.6); b.tree(32.5, -9.8, 'pino');
  for (const [x, z] of [[-3, -4], [33, -4.5], [5.6, -11.3], [22, -11.3]]) b.decor('arbusto', x, 0, z, b.rng() * 6);

  return {
    id: 'super',
    name: 'Supermercado',
    desc: 'Pasillos, cajas, almacén con altillo y aparcamiento.',
    dark: false,
    music: 'super',
    indoor: [-0.4, -0.4, 30.4, 28.4],
    outside: { ground: '#9fcf86', hill: '#a8d895' },
    sky: { top: '#4fb0ff', bottom: '#e2f4ff', fog: '#d6eeff', fogNear: 60, fogFar: 160 },
    sun: { color: '#fff6e4', intensity: 1.55, ambient: 1.1 },
    levels: [L0, L1, ROOF],
    bounds: { min: [-4, -1, -12], max: [34, 12, 28] },
    spawns: {
      hunter: [[12, 0, -4], [14, 0, -3], [16, 0, -4], [18, 0, -3], [13, 0, -9], [17, 0, -9.5]],
      prop: [[14, 0, 9], [5, 0, 11], [25, 0, 12], [15.2, 0, 17.4], [3, 0, 18], [27, 0, 18.5], [12, 0, 22.4], [24, 0, 25.5], [4, L1, 24.5], [2, 0, 23.6]],
    },
    solids: b.solids,
    props: b.props,
    deco: b.deco,
  };
}

// ---------------------------------------------------------------------------
// MAPA 3: Juguetería de noche (oscuro: se juega con linterna)
// ---------------------------------------------------------------------------
function buildJugueteria() {
  const b = new MapBuilder('jugueteria');
  const L0 = 0, L1 = 3.4, TOP = 6.8;
  b.levels = [L0, L1, TOP];
  const IN = 'pared_noche', OUT = 'fachada_tienda', SUELO = 'suelo_juguetes';
  const door = (a, w, h = 2.4) => [a, a + w, L0, L0 + h];

  // ----- Calle, aceras y callejones -----
  b.floor(-4, -10, 26, -4.5, 0, 'asfalto', 'tierra');
  b.box(-4, 0, -4.5, 26, 0.12, 0, 'acera');
  b.floor(-4, 0, 0, 20, 0, 'acera', 'tierra');
  b.floor(22, 0, 26, 20, 0, 'acera', 'tierra');
  b.floor(0, 18, 22, 20, 0, 'asfalto', 'tierra');
  perimeter(b, -4, -10, 26, 20, 'valla');
  // Edificios al otro lado de la calle (solo fondo)
  b.box(-6, 0, -16, 28, 10, -10.4, 'fachada2');
  for (let x = -2; x <= 24; x += 3.2) for (const y of [3.2, 6.4]) if (b.rng() < 0.55) b.decor('ventana_luz', x, y, -10.38, 0);

  // ----- Tienda -----
  b.floor(0, 0, 22, 18, 0, SUELO, 'tierra');
  const y0 = -0.2, y1 = TOP - 0.2;
  b.wallX(0, -0.1, 22.1, y0, y1, OUT, IN, [door(9, 4, 2.8), [1.5, 7.5, 0.7, 2.7], [14.5, 20.5, 0.7, 2.7], [2, 7, L1 + 0.9, L1 + 2.4], [15, 20, L1 + 0.9, L1 + 2.4]]);
  b.wallX(18, -0.1, 22.1, y0, y1, IN, OUT, [door(10, 1.4)]);
  b.wallZ(0, 0, 18, y0, y1, OUT, IN, [door(8, 1.4)]);
  b.wallZ(22, 0, 18, y0, y1, IN, OUT, [[11, 13, 1.0, 2.6]]);
  // Pared de la trastienda (planta baja)
  b.wallX(14.5, 0.1, 21.9, L0, L1 - 0.2, IN, 'hormigon', [door(2, 1.4), door(18.6, 1.4)]);
  // Altillo alrededor de un hueco central (de 6 a 16 en x, de 5 a 13 en z)
  b.floor(0, 0, 22, 5, L1, SUELO, 'yeso');
  b.floor(0, 13, 22, 18, L1, SUELO, 'yeso');
  b.floor(0, 5, 6, 13, L1, SUELO, 'yeso');
  b.floor(16, 5, 22, 13, L1, SUELO, 'yeso');
  b.floor(0, 0, 22, 18, TOP, 'chapa', 'yeso');      // techo
  // Escaleras (una a cada lado del hueco) y barandillas
  const run = b.stairs(6.2, 13 - 17 * 0.375, 'z+', 1.2, L0, L1);
  b.stairs(14.6, 5 + run, 'z-', 1.2, L0, L1);
  b.rail(7.4, 13, 16, 13, L1);
  b.rail(6, 5, 14.6, 5, L1);
  b.rail(6, 5, 6, 13, L1);
  b.rail(16, 5, 16, 13, L1);

  // ----- Planta baja: escaparates -----
  counter(b, 1.5, 0.1, 7.5, 1.3, 0.6, 'mueble', 'repisa');
  counter(b, 14.5, 0.1, 20.5, 1.3, 0.6, 'mueble', 'repisa');
  b.prop('osito', 2.3, 0.6, 0.7, 0.2); b.prop('robot', 3.4, 0.6, 0.7, -0.2); b.prop('cohete', 4.5, 0.6, 0.7);
  b.prop('caja_regalo', 5.6, 0.6, 0.7, 0.3); b.prop('coche_juguete', 6.7, 0.6, 0.7, 0.6);
  b.prop('casa_munecas', 15.6, 0.6, 0.7); b.prop('dinosaurio', 17.2, 0.6, 0.7, 1.2);
  b.prop('unicornio', 18.4, 0.6, 0.7, -0.5); b.prop('lampara_luna', 19.6, 0.6, 0.7);
  b.prop('estrella_luz', 16.6, 0.6, 1.05, 0.1);

  // ----- Planta baja: estanterías -----
  const ysT = [0.2, 0.75, 1.3, 1.85];
  const oeste1 = wallShelfZ(b, 1.6, 7.6, 0.1, 1, ysT, 0.5, 2.3);
  oeste1(0, ['pelota', 'caja_regalo'], 0.12, 0.2); oeste1(1, ['cubo_letras', 'peonza', 'torre_bloques'], 0.1, 0.2);
  oeste1(2, ['juego_mesa', 'caja_musica'], 0.1, 0.2); oeste1(3, ['guitarra_juguete', 'cohete'], 0.15, 0.2);
  const oeste2 = wallShelfZ(b, 9.8, 14.2, 0.1, 1, ysT, 0.5, 2.3);
  oeste2(0, ['tambor', 'cubo_playa'], 0.1, 0.2); oeste2(1, ['xilofono', 'mochila'], 0.1, 0.2);
  oeste2(2, ['hucha', 'muneca', 'patito'], 0.1, 0.2); oeste2(3, ['globo_terraqueo', 'caja_sorpresa'], 0.1, 0.2);
  const fondo1 = wallShelf(b, 4.4, 9.6, 14.4, -1, ysT, 0.5, 2.3);
  fondo1(0, ['caja_regalo', 'pelota'], 0.12, 0.2); fondo1(1, ['coche_juguete', 'tren_juguete'], 0.12, 0.2);
  fondo1(2, ['robot', 'piano_juguete'], 0.1, 0.2); fondo1(3, ['avion_juguete', 'muneca_trapo'], 0.1, 0.2);
  const fondo2 = wallShelf(b, 12.0, 17.6, 14.4, -1, ysT, 0.5, 2.3);
  fondo2(0, ['tambor', 'juego_mesa'], 0.12, 0.2); fondo2(1, ['osito', 'conejo_peluche'], 0.1, 0.2);
  fondo2(2, ['gato_peluche', 'hucha'], 0.1, 0.2); fondo2(3, ['lampara_luna', 'estrella_luz'], 0.12, 0.2);

  // ----- Planta baja: mesas y mostrador -----
  counter(b, 2.0, 3.0, 4.4, 4.4, 0.8, 'mueble', 'repisa');
  b.prop('coche_juguete', 2.5, 0.8, 3.4, 0.4); b.prop('coche_juguete', 3.3, 0.8, 3.5, -0.3); b.prop('tren_juguete', 3.9, 0.8, 3.7, 0.1);
  b.prop('camion_juguete', 2.7, 0.8, 4.0, H);
  counter(b, 2.0, 10.4, 4.4, 11.8, 0.8, 'mueble', 'repisa');
  b.prop('juego_mesa', 2.6, 0.8, 10.8, 0.2); b.prop('xilofono', 3.6, 0.8, 10.8); b.prop('piano_juguete', 2.7, 0.8, 11.4, PI);
  b.prop('caja_musica', 3.8, 0.8, 11.4, -0.4);
  counter(b, 19.5, 6.0, 20.3, 10.0, 1.0, 'mueble', 'encimera');
  b.prop('caja_registradora', 19.9, 1.0, 7.0, -H); b.prop('monitor', 19.9, 1.0, 8.4, -H); b.prop('hucha', 19.9, 1.0, 9.5, -H);
  b.prop('silla_oficina', 21.2, 0, 8.0, -H, 2);
  b.prop('papelera', 21.4, 0, 6.2);
  b.prop('extintor', 21.7, 0, 13.8); b.prop('extintor', 0.4, 0, 0.4);
  b.prop('maceta', 8.4, 0, 0.5); b.prop('maceta', 13.6, 0, 0.5);
  b.prop('caballito', 5.0, 0, 9.0, 1.2);
  b.prop('triciclo', 17.4, 0, 12.2, 2.4);
  b.prop('pelota_saltarina', 17.0, 0, 6.0); b.prop('pelota_saltarina', 18.0, 0, 6.6, 1, 2);
  b.prop('papelera', 10.8, 0, 13.7);

  // ----- Castillo de juegos en el hueco central -----
  const CM = 'fachada_tienda';
  const cx0 = 9.0, cx1 = 13.2, cz0 = 7.4, cz1 = 11.0;
  for (const [x, z] of [[cx0, cz0], [cx1 - 0.9, cz0], [cx0, cz1 - 0.9], [cx1 - 0.9, cz1 - 0.9]]) {
    b.box(x, 0, z, x + 0.9, 2.2, z + 0.9, CM);
    b.decor('torre_tejado', x + 0.45, 2.2, z + 0.45, 0);
  }
  b.box(cx0 + 0.9, 0, cz1 - 0.6, cx1 - 0.9, 1.4, cz1 - 0.3, CM);             // muro norte
  b.box(cx0, 0, cz0 + 0.9, cx0 + 0.3, 1.4, cz1 - 0.9, CM);                   // muro oeste
  b.box(cx1 - 0.3, 0, cz0 + 0.9, cx1, 1.4, cz1 - 0.9, CM);                   // muro este
  b.box(cx0 + 0.9, 0, cz0 + 0.3, 10.5, 1.4, cz0 + 0.6, CM);                  // muro sur con puerta
  b.box(11.7, 0, cz0 + 0.3, cx1 - 0.9, 1.4, cz0 + 0.6, CM);
  b.box(10.5, 1.9, cz0 + 0.3, 11.7, 2.2, cz0 + 0.6, CM);                     // dintel
  b.prop('caja_sorpresa', 10.0, 0, 9.0); b.prop('dado_gigante', 12.2, 0, 9.6, 0.4); b.prop('torre_bloques', 11.0, 0, 9.8);
  b.prop('cubo_letras', 10.2, 0, 10.0, 0.3); b.prop('cubo_letras', 10.4, 0, 9.85, -0.2, 2); b.prop('peonza', 11.8, 0, 8.6);
  b.prop('osito', 11.9, 0, 9.0, -0.8);
  b.decor('estrella_colgante', 11.1, y1, 9.2, 0);

  // ----- Piscina de bolas -----
  const pm = 'mueble';
  b.box(17.5, 0, 1.7, 21.5, 0.6, 1.9, pm); b.box(17.5, 0, 4.5, 21.5, 0.6, 4.7, pm);
  b.box(17.5, 0, 1.9, 17.7, 0.6, 4.5, pm); b.box(21.3, 0, 1.9, 21.5, 0.6, 4.5, pm);
  for (let x = 17.95; x < 21.2; x += 0.42) for (let z = 2.15; z < 4.4; z += 0.42) {
    if (b.rng() < 0.22) continue;
    b.prop('pelota', x + (b.rng() - 0.5) * 0.1, 0, z + (b.rng() - 0.5) * 0.1, b.rng() * 6);
  }

  // ----- Trastienda -----
  const almacen = wallShelf(b, 1.0, 9.0, 17.9, -1, [0.2, 0.9, 1.6, 2.3], 0.6, 2.7, 'chapa', 'chapa');
  for (let lv = 0; lv < 4; lv++) almacen(lv, ['caja_carton', 'caja_regalo'], 0.1, 0.25);
  b.prop('palet_cajas', 13.0, 0, 16.2);
  b.prop('palet', 15.6, 0, 16.4); b.prop('palet', 15.6, 0.14, 16.4, 0.08);
  for (const [x, z, n] of [[19.0, 16.8, 3], [21.2, 15.2, 1], [5.5, 15.4, 2], [12.4, 15.0, 1]]) for (let i = 0; i < n; i++) b.prop('caja_carton', x, i * 0.42, z, b.rng() * 0.4 - 0.2);
  b.prop('carretilla_mano', 17.4, 0, 17.2, PI + 0.3);
  b.prop('cubo_fregona', 20.8, 0, 17.3, 0.4);
  b.prop('baul', 9.0, 0, 15.2, 0.1);
  b.prop('caja_regalo', 14.0, 0, 15.1, 0.5);
  b.decor('lampara_techo', 10, L1 - 0.2, 16, 0);

  // ----- Altillo -----
  // Lado sur: peluches grandes, casita y mesitas
  b.prop('oso_gigante', 1.4, L1, 1.3, 0.6);
  b.prop('tienda_juego', 20.6, L1, 1.5);
  b.prop('casa_munecas', 11.0, L1, 0.5);
  const m1 = b.prop('mesa_infantil', 6.5, L1, 2.6);
  b.chairsAround(m1, 'silla_infantil', 1, true);
  b.on(m1, 'juego_mesa', 0.1, 0); b.on(m1, 'lampara_luna', -0.25, 0.1);
  const m2 = b.prop('mesa_infantil', 15.0, L1, 2.4, 0.1);
  b.chairsAround(m2, 'silla_infantil', 1, false);
  b.on(m2, 'peonza', 0.2, 0); b.on(m2, 'cubo_letras', -0.2, 0.05, 0.3);
  b.prop('piano_juguete', 9.0, L1, 3.9, PI); b.prop('tambor', 12.8, L1, 3.4);
  b.prop('cubo_letras', 3.4, L1, 4.0, 0.5); b.prop('cubo_letras', 3.6, L1, 4.2, -0.3); b.prop('torre_bloques', 4.2, L1, 3.2);
  b.prop('dado_gigante', 18.4, L1, 3.6, 0.4);
  // Lado norte: estantería de peluches
  const pel = wallShelf(b, 1.0, 21.0, 17.9, -1, ysT, 0.5, 2.3, 'mueble', 'repisa', L1);
  pel(0, ['osito', 'gato_peluche', 'conejo_peluche'], 0.1, 0.2); pel(1, ['unicornio', 'muneca_trapo', 'patito'], 0.1, 0.2);
  pel(2, ['muneca', 'osito', 'conejo_peluche'], 0.1, 0.2); pel(3, ['estrella_luz', 'osito', 'lampara_luna'], 0.12, 0.25);
  b.prop('dinosaurio', 4.0, L1, 15.2, 0.8); b.prop('dinosaurio', 15.6, L1, 15.0, -2.2, 2);
  b.prop('caballito', 9.5, L1, 15.0, 0.3);
  b.prop('baul', 19.6, L1, 14.6, PI);
  b.prop('gato_peluche', 12.5, L1, 15.4, 2.0);
  // Lado oeste: juguetes de construir, robots y cohetes
  const rob = wallShelfZ(b, 5.6, 12.4, 0.1, 1, ysT, 0.5, 2.3, 'mueble', 'repisa', L1);
  rob(0, ['tren_juguete', 'robot'], 0.1, 0.2); rob(1, ['robot', 'coche_juguete'], 0.1, 0.2);
  rob(2, ['avion_juguete', 'globo_terraqueo'], 0.1, 0.2); rob(3, ['cohete', 'robot'], 0.15, 0.2);
  b.prop('caja_sorpresa', 3.0, L1, 7.0); b.prop('robot', 2.4, L1, 10.8, 0.6, 1); b.prop('mochila', 4.6, L1, 11.8, 0.3);
  b.prop('barco_juguete', 3.8, L1, 8.6, 1.2);
  // Lado este: bicis, patinetes y deporte
  b.prop('bici_infantil', 18.6, L1, 7.0, 0.2);
  b.prop('triciclo', 20.4, L1, 6.4, -0.4);
  b.prop('patinete', 21.4, L1, 9.8, 0, 1); b.prop('patinete', 20.9, L1, 9.9, 0.1, 3);
  b.prop('monopatin', 17.4, L1, 11.4, 1.3);
  b.prop('pelota_saltarina', 19.2, L1, 11.8); b.prop('pelota', 18.3, L1, 9.6); b.prop('pelota', 17.6, L1, 8.8, 0, 3);
  b.prop('cubo_playa', 20.8, L1, 12.3, 0.4); b.prop('mochila', 21.5, L1, 11.2, -H);
  // Luces del techo
  for (const [x, z] of [[8, 6.5], [13.5, 7.2], [9.6, 11.8], [14.2, 11.4], [7.6, 9.5]]) b.decor('estrella_colgante', x, y1, z, b.rng() * 3);
  b.decor('luna_colgante', 12.4, y1, 6.0, 0.3);
  for (const [x, z] of [[3, 2.5], [11, 2.5], [19, 2.5], [3, 15.5], [11, 15.5], [19, 15.5], [3, 9], [19, 9]]) b.decor('lampara_techo', x, y1, z, 0);
  for (const [x, z] of [[3, 6], [3, 12], [16, 3], [6, 3]]) b.decor('lampara_techo', x, L1 - 0.2, z, 0);

  // ----- Calle -----
  b.decor('neon_tienda', 11, 3.6, -0.1, PI);
  car(b, 1.5, -7.6, false); car(b, 21.0, -7.4, false, true);
  for (const x of [-2, 6, 16, 24]) b.decor('farola', x, 0.12, -3.9);
  b.prop('banco_jardin', 4.0, 0.12, -3.6, 0); b.prop('banco_jardin', 18.0, 0.12, -3.6, 0);
  b.prop('papelera', 7.4, 0.12, -3.7); b.prop('papelera', 14.6, 0.12, -3.7);
  b.prop('maceta', 8.4, 0.12, -0.6); b.prop('maceta', 13.6, 0.12, -0.6);
  b.prop('cono_trafico', 10.0, 0, -9.2); b.prop('cono_trafico', 11.0, 0, -9.3, 0.4);
  b.prop('caja_regalo', 21.2, 0.12, -1.0, 0.4);
  // Callejones
  b.prop('contenedor', 4.0, 0, 19.2, 0); b.prop('contenedor', 16.0, 0, 19.2, 0, 2);
  b.prop('caja_carton', 7.0, 0, 19.3, 0.3); b.prop('caja_carton', 7.6, 0, 19.4, -0.2);
  b.prop('cubo', 13.0, 0, 19.5); b.prop('palet', 20.4, 0, 19.3);
  b.prop('contenedor', 24.4, 0, 15.0, H, 1); b.prop('patinete', 23.2, 0, 4.0, 0.3);
  b.prop('caja_carton', 24.8, 0, 8.0, 0.4); b.prop('cubo', 23.0, 0, 10.4);
  b.prop('papelera', -2.4, 0, 3.0); b.prop('caja_carton', -2.0, 0, 13.0, 0.2); b.prop('palet', -2.6, 0, 16.4, H);
  b.prop('maceta', -0.7, 0, 7.0); b.prop('maceta', -0.7, 0, 10.4);
  for (const [x, z] of [[-3, 2], [24.8, 18.8], [-3, 18.8]]) b.decor('farola', x, 0, z);
  b.tree(-2.8, -1.6, 'pino'); b.tree(24.8, -1.4);

  return {
    id: 'jugueteria',
    name: 'Juguetería de noche',
    desc: 'Oscuro: se juega con linterna. Altillo, castillo y trastienda.',
    dark: true,
    music: 'jugueteria',
    indoor: [-0.4, -0.4, 22.4, 18.4],
    outside: { ground: '#27304a', hill: '#222a44' },
    sky: { top: '#0b0a26', bottom: '#2b2156', fog: '#17142f', fogNear: 30, fogFar: 110 },
    sun: { color: '#a9b8ff', intensity: 0.55, ambient: 0.5 },
    levels: [L0, L1, TOP],
    bounds: { min: [-4, -1, -10], max: [26, 12, 20] },
    spawns: {
      hunter: [[6, 0, -7], [9, 0, -7], [12, 0, -7], [15, 0, -7], [8, 0, -8.5], [14, 0, -8.5]],
      prop: [[11, 0, 3], [4.5, 0, 6.5], [11, 0, 12.2], [5, 0, 16.2], [17.6, 0, 9.4], [3, L1, 3.2], [19, L1, 9], [11, L1, 15.5], [3, L1, 9.2], [15, 0, 3.2]],
    },
    solids: b.solids,
    props: b.props,
    deco: b.deco,
  };
}

// ---------------------------------------------------------------------------
// MAPA 4: Colegio
// ---------------------------------------------------------------------------
// Aula: pizarra en la pared oeste (x0) y pupitres mirando hacia ella
function classroom(b, x0, z0, x1, z1, y, opts = {}) {
  const zm = (z0 + z1) / 2;
  b.decor('pizarra', x0 + 0.02, y + 1.55, zm, H);
  const mesa = b.prop('mesa_profesor', x0 + 1.25, y, zm, H);
  b.on(mesa, 'caja_tizas', -0.5, -0.1, 0.3); b.on(mesa, opts.mesa || 'libros_pila', 0.2, 0.3);
  b.prop('silla_escolar', x0 + 0.45, y, zm - 0.2, H);
  const cosas = ['libro', 'cuaderno', 'estuche', 'bote_lapices', 'manzana', 'cuaderno', 'fiambrera'];
  for (let x = x0 + 2.4; x <= x1 - 0.9; x += 1.4) {
    for (let z = z0 + 1.2; z <= z1 - (opts.back ?? 1.6); z += 1.4) {
      const d = b.prop('pupitre', x, y, z, -H);
      b.prop('silla_escolar', x + 0.45, y, z + (b.rng() - 0.5) * 0.08, -H + (b.rng() - 0.5) * 0.3);
      if (b.rng() < 0.75) b.on(d, cosas[Math.floor(b.rng() * cosas.length)], (b.rng() - 0.5) * 0.3, (b.rng() - 0.5) * 0.15, b.rng() * 2);
      if (b.rng() < 0.3) b.prop('mochila', x + 0.75, y, z + 0.45, -H + (b.rng() - 0.5));
    }
  }
  b.prop('papelera', x1 - 0.3, y, z0 + 0.3);
  b.wall('reloj_pared', 'o', zm + 2.0, x0 + 0.1, y + 2.2);
  for (const z of [z0 + 1.5, z1 - 1.5]) b.decor('fluorescente', (x0 + x1) / 2, y + 3.2, z, 0);
}

// Mesa de trabajo maciza a cierta altura de suelo
function bench(b, x0, z0, x1, z1, y, h, side = 'mueble', top = 'encimera') {
  b.box(x0, y, z0, x1, y + h, z1, { py: top, ny: side, px: side, nx: side, pz: side, nz: side });
}

function buildColegio() {
  const b = new MapBuilder('colegio');
  const L0 = 0, L1 = 3.4, TOP = 6.8;
  b.levels = [L0, L1, TOP];
  const IN = 'pared_cole', OUT = 'ladrillo', SUELO = 'linoleo';
  const door = (a, w, y = L0, h = 2.4) => [a, a + w, y, y + h];
  const win = (a, w, y, s = 1.0, t = 2.4) => [a, a + w, y + s, y + t];

  // ----- Exterior: suelos y valla -----
  b.floor(-6, -14, 34, -5, 0, 'asfalto', 'tierra');       // aparcamiento
  b.floor(-6, -5, 34, 0, 0, 'acera', 'tierra');           // acera de la entrada
  b.floor(-6, 0, 0, 14, 0, 'acera', 'tierra');            // lado oeste
  b.floor(28, 0, 34, 14, 0, 'acera', 'tierra');           // lado este
  b.floor(-6, 14, 6, 26, 0, 'cesped', 'tierra');          // patio
  b.floor(6, 14, 22, 26, 0, 'pista', 'tierra');
  b.floor(22, 14, 34, 26, 0, 'cesped', 'tierra');
  perimeter(b, -6, -14, 34, 26, 'valla');

  // ----- Suelos y techos del edificio -----
  b.floor(0, 0, 28, 9, L0, SUELO, 'tierra');
  b.floor(0, 9, 12, 14, L0, 'gimnasio', 'tierra');
  b.floor(12, 9, 28, 14, L0, SUELO, 'tierra');
  // Primera planta (el gimnasio tiene doble altura; hueco de la escalera en el vestíbulo)
  b.floor(0, 0, 18.2, 9, L1, SUELO, 'yeso');
  b.floor(18.2, 1.6, 28, 9, L1, SUELO, 'yeso');
  b.floor(24.6, 0, 28, 1.6, L1, SUELO, 'yeso');
  b.floor(12, 9, 28, 14, L1, SUELO, 'yeso');
  b.floor(0, 0, 28, 14, TOP, 'chapa', 'yeso');           // tejado

  // ----- Paredes exteriores (dos plantas) -----
  const y0 = -0.2, y1 = TOP - 0.2, ya = L1 - 0.2;   // cada planta lleva su tramo de pared (los huecos no se solapan)
  b.wallX(0, -0.1, 28.1, y0, ya, OUT, IN, [win(1.5, 5, L0), win(9.5, 7, L0), door(25, 2.6, L0, 2.6)]);
  b.wallX(0, -0.1, 28.1, ya, y1, OUT, IN, [win(1.5, 6, L1), win(10.5, 6, L1), win(22, 5, L1)]);
  b.wallX(14, -0.1, 28.1, y0, ya, IN, OUT, [door(8, 2, L0, 2.6), win(21.5, 5, L0)]);
  b.wallX(14, -0.1, 28.1, ya, y1, IN, OUT, [win(1, 10, L1, 0.8, 2.6), win(13, 6, L1), win(21.5, 5, L1)]);
  b.wallZ(0, 0, 14, y0, ya, OUT, IN, [win(1.5, 3, L0), door(6.9, 1.4), win(10, 3, L0, 1.2, 2.6)]);
  b.wallZ(0, 0, 14, ya, y1, OUT, IN, [win(1.5, 3, L1), win(10, 3, L1, 0.8, 2.6)]);
  b.wallZ(28, 0, 14, y0, ya, IN, OUT, [door(3, 1.4), win(10, 3, L0)]);
  b.wallZ(28, 0, 14, ya, y1, IN, OUT, [win(2, 3, L1), door(12, 1.4, L1)]);

  // ----- Paredes interiores: planta baja -----
  const g1 = L1 - 0.2;
  b.wallX(6, 0.1, 18, L0, g1, IN, IN, [door(3, 1.2), door(10, 1.4), door(15.6, 1.4)]);
  b.wallZ(8, 0.1, 5.9, L0, g1, IN, IN);
  b.wallZ(18, 0.1, 5.9, L0, g1, IN, IN, [door(2.4, 1.4)]);
  b.wallX(9, 0.1, 27.9, L0, g1, IN, IN, [door(4, 2.4, L0, 2.6), door(15, 1.4), door(24.4, 1.2)]);
  b.wallZ(12, 9.1, 13.9, L0, y1, IN, IN);                  // gimnasio | biblioteca y laboratorio
  b.wallZ(20, 9.1, 13.9, L0, g1, IN, IN);
  // ----- Paredes interiores: primera planta -----
  b.wallX(6, 0.1, 18.2, L1, y1, IN, IN, [door(5, 1.2, L1), door(13, 1.2, L1)]);
  b.wallZ(9, 0.1, 5.9, L1, y1, IN, IN);
  b.wallZ(18, 1.7, 5.9, L1, y1, IN, IN, [door(3, 1.2, L1)]);
  b.wallX(9, 12.1, 27.9, L1, y1, IN, IN, [door(15, 1.4, L1), door(22, 1.4, L1)]);
  b.wallZ(20, 9.1, 13.9, L1, y1, IN, IN);
  // Balconada sobre el gimnasio y barandilla del hueco de la escalera
  b.rail(0.1, 9, 12, 9, L1);
  b.rail(18.2, 1.6, 24.6, 1.6, L1);
  // Escalera del vestíbulo (sube hacia el este, pegada a la fachada)
  b.stairs(18.2, 0.2, 'x+', 1.3, L0, L1);
  // Escalera de incendios exterior (lado este) con rellano en la puerta de arriba
  b.stairs(28.3, 12 - 17 * 0.375, 'z+', 1.2, L0, L1, 'chapa');
  b.box(28.1, L1 - 0.2, 12, 29.9, L1, 14.0, 'chapa');
  b.rail(29.9, 12, 29.9, 14, L1);
  b.rail(28.1, 14, 29.9, 14, L1);

  // ----- Aulas -----
  classroom(b, 0.1, 0.1, 7.9, 5.9, L0, { mesa: 'globo_terraqueo' });               // aula 1
  classroom(b, 20.1, 9.1, 27.9, 13.9, L0, { back: 1.3 });                          // aula 2
  classroom(b, 0.1, 0.1, 8.9, 5.9, L1, { mesa: 'monitor' });                        // aula 3
  classroom(b, 9.1, 0.1, 17.9, 5.9, L1, { mesa: 'globo_terraqueo' });               // aula 4
  b.wall('estanteria', 'e', 1.6, 7.9, L0); b.fillShelf(b.props.length - 1);
  b.wall('estanteria', 'e', 1.6, 8.9, L1);
  b.fillShelf(b.props.length - 1, [{ id: 'bote_pintura' }, null, { id: 'caja_tizas' }]);

  // ----- Comedor -----
  bench(b, 8.1, 0.5, 8.8, 5.0, L0, 0.9);
  for (const z of [0.9, 1.5, 2.1]) b.prop('bandeja', 8.45, 0.9, z, H);
  b.prop('bandeja', 8.45, 0.924, 1.5, H + 0.05);
  b.prop('olla', 8.45, 0.9, 3.2, H); b.prop('cafetera', 8.45, 0.9, 4.0); b.prop('manzana', 8.4, 0.9, 4.6); b.prop('manzana', 8.55, 0.9, 4.7);
  for (const [x, z] of [[10.5, 2.0], [14.5, 2.0], [10.5, 4.2], [14.5, 4.2]]) {
    const t = b.prop('mesa_comedor', x, L0, z);
    b.chairsAround(t, 'silla_escolar', 2, false);
    b.on(t, 'bandeja', -0.45, 0.25, 0); b.on(t, 'bandeja', 0.45, -0.25, PI);
    if (b.rng() < 0.7) b.on(t, 'brick_leche', 0.0, 0.1);
    b.on(t, b.rng() < 0.5 ? 'fiambrera' : 'manzana', 0.6, 0.25, b.rng() * 3);
  }
  b.prop('papelera', 17.6, L0, 0.4); b.prop('contenedor', 12.5, L0, 5.35, PI, 1);
  for (const x of [11, 15]) b.decor('fluorescente', x, g1, 3, H);

  // ----- Vestíbulo -----
  bench(b, 19.0, 3.0, 21.0, 3.6, L0, 1.0, 'mueble', 'repisa');
  for (const [x, t] of [[19.3, 0], [19.8, 1], [20.3, 2], [20.75, 0]]) b.prop('trofeo', x, 1.0, 3.3, 0, t);
  const conserje = b.prop('mesa_oficina', 24.0, L0, 3.6);
  b.on(conserje, 'monitor', 0.3, 0, PI); b.on(conserje, 'cuaderno', -0.4, 0.1, 0.3);
  b.prop('silla_oficina', 24.0, L0, 2.8, 0);
  b.prop('banco_gimnasio', 27.6, L0, 1.3, H);
  b.prop('maceta', 27.4, L0, 5.4); b.prop('maceta', 18.6, L0, 5.5); b.prop('extintor', 18.35, L0, 2.2);
  b.decor('tablon', 27.88, 1.6, 5.0, -H);

  // ----- Pasillos con taquillas -----
  const fila = (x0, x1, y, lado, zw) => { for (let x = x0 + 0.23; x <= x1 - 0.22; x += 0.47) b.wall('taquilla', lado, x, zw, y); };
  fila(0.5, 3.9, L0, 'n', 8.9); fila(6.6, 11.9, L0, 'n', 8.9); fila(12.2, 14.8, L0, 'n', 8.9); fila(16.6, 23.9, L0, 'n', 8.9);
  fila(4.4, 9.8, L0, 's', 6.1); fila(11.6, 14.1, L0, 's', 6.1);
  fila(12.3, 14.8, L1, 'n', 8.9); fila(16.6, 21.8, L1, 'n', 8.9); fila(23.6, 27.6, L1, 'n', 8.9);
  fila(0.3, 4.8, L1, 's', 6.1); fila(6.4, 12.8, L1, 's', 6.1); fila(14.4, 17.9, L1, 's', 6.1);
  b.prop('dispensador_agua', 15.0, L0, 6.35); b.prop('papelera', 17.6, L0, 6.35);
  b.prop('extintor', 0.4, L0, 6.45); b.prop('papelera', 26.0, L0, 8.5);
  b.prop('papelera', 0.4, L1, 8.5); b.prop('extintor', 27.6, L1, 6.4);
  b.prop('banco_gimnasio', 3.0, L1, 8.55, 0);
  for (const x of [3, 10, 17, 24]) { b.decor('fluorescente', x, g1, 7.5, 0); b.decor('fluorescente', x, y1, 7.5, 0); }
  b.decor('tablon', 9.0, L0 + 1.6, 6.12, 0);
  b.decor('tablon', 19.0, L1 + 1.6, 8.88, PI);

  // ----- Gimnasio (doble altura) -----
  b.prop('colchoneta', 2.2, L0, 12.9); b.prop('colchoneta', 2.25, 0.22, 12.85, 0.04);
  b.prop('colchoneta', 9.6, L0, 10.6, H + 0.05, 1);
  b.prop('plinto', 6.0, L0, 11.6);
  b.prop('banco_gimnasio', 0.45, L0, 11.5, H);
  b.prop('carro_balones', 10.9, L0, 13.3);
  for (const [x, z, id] of [[3.5, 10.8, 'balon_baloncesto'], [7.2, 12.9, 'pelota'], [4.6, 13.2, 'balon_baloncesto'], [8.4, 11.9, 'pelota'], [1.5, 10.2, 'pelota']]) b.prop(id, x, L0, z, b.rng() * 6);
  for (const [x, z] of [[4.2, 12.0], [7.6, 10.2], [10.6, 12.0]]) b.prop('aro', x, L0, z, b.rng() * 3);
  for (const [x, z] of [[3.0, 10.4], [5.0, 10.4], [7.0, 13.4]]) b.prop('cono_trafico', x, L0, z);
  b.decor('canasta_pared', 11.9, 0, 11.5, -H);
  b.decor('canasta_pared', 0.1, 0, 11.5, H);
  for (const x of [3.6, 4.8, 6.0]) b.decor('espaldera', x, 0, 13.9, PI);
  for (const x of [3, 9]) b.decor('fluorescente', x, y1, 11.5, H);

  // ----- Biblioteca -----
  for (let x = 12.75; x < 19.4; x += 1.05) b.fillShelf(b.wall('estanteria', 'n', x, 13.9, L0), b.rng() < 0.3 ? [null, { id: 'globo_terraqueo' }] : []);
  for (const z of [10.2, 11.25]) b.fillShelf(b.wall('estanteria', 'e', z, 19.9, L0));
  const lt = b.prop('mesa_comedor', 15.0, L0, 11.6);
  b.chairsAround(lt, 'silla_escolar', 2, false);
  b.on(lt, 'libros_pila', -0.5, 0.1, 0.3); b.on(lt, 'libro', 0.3, -0.2, 1.2); b.on(lt, 'cuaderno', 0.5, 0.2, 0.2); b.on(lt, 'globo_terraqueo', -0.1, -0.2);
  b.prop('carrito_libros', 13.2, L0, 10.0);
  b.decor('fluorescente', 16, g1, 11.5, 0);

  // ----- Primera planta: vestíbulo de arriba con rincón de pintura -----
  const art = b.prop('mesa_comedor', 25.6, L1, 4.2);
  for (const [lx, lz] of [[-0.6, -0.2], [-0.2, 0.25], [0.3, -0.15], [0.65, 0.2]]) b.on(art, 'bote_pintura', lx, lz);
  b.on(art, 'cuaderno', 0.1, 0.05, 0.4);
  b.chairsAround(art, 'silla_escolar', 1, false);
  b.prop('caballete', 20.6, L1, 3.8, 0.3); b.prop('caballete', 22.6, L1, 3.5, -0.2);
  b.prop('maceta', 27.4, L1, 5.4); b.prop('banco_gimnasio', 27.6, L1, 2.4, H);
  b.decor('tablon', 27.88, L1 + 1.6, 4.6, -H);

  // ----- Laboratorio -----
  bench(b, 13.0, 10.4, 18.6, 11.0, L1, 0.9);
  bench(b, 13.0, 12.2, 18.6, 12.8, L1, 0.9);
  const labY = L1 + 0.9;
  b.prop('microscopio', 13.6, labY, 10.7); b.prop('microscopio', 16.0, labY, 10.7, 0.3); b.prop('microscopio', 14.8, labY, 12.5, PI);
  for (const [x, z] of [[14.3, 10.6], [14.5, 10.85], [17.2, 10.7], [16.2, 12.4], [17.6, 12.6], [13.5, 12.5]]) b.prop('matraz', x, labY, z);
  b.prop('bote_lapices', 18.2, labY, 10.7); b.prop('cuaderno', 15.4, labY, 12.5, 0.5);
  for (const x of [13.4, 14.4, 17.6]) b.prop('silla_escolar', x, L1, 10.05, 0);   // hueco libre delante de la puerta
  for (const x of [13.6, 15.4, 17.2]) b.prop('silla_escolar', x, L1, 11.85, 0);
  b.prop('esqueleto', 19.4, L1, 13.4, -2.4);
  b.decor('pizarra', 12.12, L1 + 1.55, 11.6, H);
  b.decor('fluorescente', 16, y1, 11.5, 0);

  // ----- Sala de profesores -----
  const pt = b.prop('mesa_comedor', 23.5, L1, 11.8);
  b.chairsAround(pt, 'silla', 2, false);
  b.on(pt, 'cafetera', -0.6, 0.1); b.on(pt, 'libros_pila', 0.4, -0.2, 0.4); b.on(pt, 'cuaderno', 0.1, 0.25, 1.4);
  b.wall('sofa', 'o', 11.5, 20.1, L1);
  b.wall('archivador', 'n', 20.5, 13.9, L1); b.wall('archivador', 'n', 21.0, 13.9, L1);
  b.prop('dispensador_agua', 27.6, L1, 9.6);
  const po = b.prop('mesa_oficina', 25.6, L1, 9.55);
  b.on(po, 'monitor', 0, 0.05);
  b.prop('silla_oficina', 25.6, L1, 10.35);
  b.prop('maceta', 27.4, L1, 10.6);
  b.decor('fluorescente', 24, y1, 11.5, 0);

  // ----- Fuera: entrada y aparcamiento -----
  for (const x of [2, 5, 23, 26.5]) car(b, x, -9.6, true, x > 20);
  for (let x = 0.5; x <= 28; x += 3) b.decor('raya', x, 0, -9.6, 0);
  b.decor('letrero_cole', 26.3, 3.1, -0.1, PI);
  b.decor('mastil', 14, 0, -2.6, 0);
  b.prop('bici_infantil', 19.0, 0, -1.2, H, 0); b.prop('bici_infantil', 19.0, 0, -2.0, H); b.prop('patinete', 20.2, 0, -1.4, 0.3, 2);
  b.prop('banco_jardin', 6.0, 0, -0.8, PI); b.prop('banco_jardin', 10.5, 0, -0.8, PI);
  b.prop('papelera', 8.3, 0, -0.6); b.prop('papelera', 22.0, 0, -0.6);
  b.prop('maceta', 24.4, 0, -0.5); b.prop('maceta', 28.2, 0, -0.5);
  for (const x of [1, 3, 5, 9, 11]) b.hedge(x, -4.6);
  b.tree(-4.5, -3.0); b.tree(32.5, -3.2, 'pino'); b.tree(-4.4, -12.4, 'pino'); b.tree(32.4, -12.2);
  for (const [x, z] of [[-3, -12.8], [31, -12.8], [17, -4.6]]) b.decor('farola', x, 0, z);
  // Lados del edificio
  b.prop('contenedor', -2.2, 0, 4.0, H); b.prop('contenedor', -2.2, 0, 11.4, H, 2);
  b.prop('caja_carton', -1.0, 0, 1.6, 0.3); b.prop('caja_carton', -0.9, 0, 2.2, -0.2); b.prop('cubo', -4.6, 0, 9.4);
  b.prop('cono_trafico', 31.6, 0, 1.0); b.prop('cono_trafico', 32.2, 0, 1.6);
  b.prop('banco_jardin', 32.9, 0, 9.0, -H); b.prop('papelera', 32.9, 0, 11.0);

  // ----- Patio -----
  for (const [z, yaw] of [[15.0, 0], [25.0, PI]]) {
    b.decor('canasta', 14, 0, z, yaw);
    const pz = z + (yaw ? 0.6 : -0.6);
    invisible(b, 13.9, 0, pz - 0.1, 14.1, 3.0, pz + 0.1, true);
  }
  b.decor('raya', 14, 0, 20, H, 0, 1);
  for (const x of [7, 21]) { b.decor('raya', x, 0, 17.3, 0); b.decor('raya', x, 0, 22.7, 0); }
  b.decor('columpio', 0.5, 0, 21.5, 0);
  for (const sx of [-1.6, 1.6]) invisible(b, 0.5 + sx - 0.12, 0, 20.7, 0.5 + sx + 0.12, 2.4, 22.3, true);
  // Arenero
  b.box(25, 0, 18, 29, 0.25, 22, { py: 'arena', ny: 'repisa', px: 'repisa', nx: 'repisa', pz: 'repisa', nz: 'repisa' });
  b.prop('cubo_playa', 26.2, 0.25, 19.4, 0.4); b.prop('cubo_playa', 27.8, 0.25, 20.8, 2.0, 1); b.prop('pelota', 26.8, 0.25, 21.0, 0, 2);
  b.prop('banco_jardin', -3.0, 0, 15.6, 0); b.prop('banco_jardin', 31.0, 0, 15.6, 0);
  b.prop('banco_gimnasio', 6.6, 0, 20, H); b.prop('banco_gimnasio', 21.4, 0, 20, H);
  b.prop('balon_baloncesto', 12.0, 0, 18.4); b.prop('balon_baloncesto', 16.2, 0, 22.0); b.prop('pelota', 9.0, 0, 23.6, 0, 1);
  b.prop('papelera', 5.4, 0, 15.0); b.prop('papelera', 22.6, 0, 15.0);
  b.prop('mochila', 6.4, 0, 18.3, 0.3); b.prop('mochila', 21.6, 0, 22.4, 2.6, 4);
  b.prop('dispensador_agua', -0.6, 0, 15.4);
  b.prop('cono_trafico', 9, 0, 16); b.prop('cono_trafico', 19, 0, 24);
  b.tree(-4.2, 18.0); b.tree(-4.0, 24.0, 'pino'); b.tree(3.5, 24.6); b.tree(24.2, 24.4, 'pino'); b.tree(32.0, 19.6); b.tree(31.6, 24.2);
  for (const [x, z] of [[-1.5, 24.8], [26.0, 15.6], [32.8, 15.2], [3.5, 15.4]]) b.decor('arbusto', x, 0, z, b.rng() * 6);
  for (const [x, z] of [[-3, 21], [2.5, 17.5], [24, 23], [30, 22.5], [33, 18]]) b.decor('flores', x, 0, z, b.rng() * 6);

  return {
    id: 'colegio',
    name: 'Colegio',
    desc: 'Aulas, gimnasio con balconada, comedor, biblioteca, laboratorio y patio.',
    dark: false,
    music: 'colegio',
    indoor: [-0.4, -0.4, 28.4, 14.4],
    outside: { ground: '#8fd27e', hill: '#a3dc8c' },
    sky: { top: '#58b4ff', bottom: '#dff3ff', fog: '#d4ecff', fogNear: 60, fogFar: 160 },
    sun: { color: '#fff3d8', intensity: 1.6, ambient: 1.08 },
    levels: [L0, L1, TOP],
    bounds: { min: [-6, -1, -14], max: [34, 12, 26] },
    spawns: {
      hunter: [[12, 0, -9], [14, 0, -9], [16, 0, -9], [13, 0, -11.5], [15, 0, -11.5], [14, 0, -7]],
      prop: [[4, 0, 7.5], [12.5, 0, 3.1], [7.8, 0, 11.25], [17.4, 0, 10.2], [21, 0, 7.5], [21.3, 0, 13.3], [4, L1, 7.5], [26.5, L1, 2.4], [16, L1, 7.5], [14.5, L1, 11.5], [2, 0, 18], [30, 0, 18]],
    },
    solids: b.solids,
    props: b.props,
    deco: b.deco,
  };
}

// ---------------------------------------------------------------------------
// MAPA 5: Oficina (sala diáfana en forma de L llena de puestos con ordenador)
// ---------------------------------------------------------------------------
// Isla de puestos: dos filas de mesas enfrentadas con una mampara en medio.
// Recorre n puestos de 1,4 m a lo largo de x desde x0 con la línea central en z0 (alongZ = false),
// o a lo largo de z desde z0 con la línea central en x0 (alongZ = true).
function deskIsland(b, x0, z0, n, alongZ = false) {
  const W = 1.4, D = 0.8, len = n * W;
  // (a, c): a = coordenada a lo largo de la isla, c = desplazamiento desde la línea central
  const P = (a, c) => (alongZ ? [x0 + c, z0 + a] : [x0 + a, z0 + c]);   // devuelve [x, z]
  const box = (a0, a1, y0, y1, c0, c1, m) => {
    if (alongZ) b.box(x0 + c0, y0, z0 + a0, x0 + c1, y1, z0 + a1, m);
    else b.box(x0 + a0, y0, z0 + c0, x0 + a1, y1, z0 + c1, m);
  };
  box(0, len, 0.72, 0.76, -D - 0.02, D + 0.02, { py: 'mesa_clara', ny: 'chapa_blanca', px: 'mesa_clara', nx: 'mesa_clara', pz: 'mesa_clara', nz: 'mesa_clara' });
  box(0, len, 0.76, 1.36, -0.02, 0.02, 'mampara');
  for (let i = 0; i <= n; i++) {
    const a = i * W;
    box(a - (i === n ? 0.05 : 0), a + (i === 0 ? 0.05 : 0), 0, 0.72, -D + 0.08, D - 0.08, 'chapa_blanca');   // patas
    box(a - 0.03, a + 0.03, 0.76, 1.5, -0.04, 0.04, 'chapa_blanca');                                          // poste
    if (i > 0 && i < n) box(a - 0.015, a + 0.015, 0.76, 1.15, -0.62, 0.62, 'mampara');                       // separador
  }
  const yawFace = (sg) => (alongZ ? (sg < 0 ? -H : H) : (sg < 0 ? PI : 0));   // mirando hacia el que se sienta
  const extras = ['taza', 'termo', 'auriculares', 'bolsa_papel', 'cuaderno', 'bote_lapices', 'grapadora', 'carpeta',
    'ventilador_mesa', 'bolsa_nevera', 'botella_agua', 'fiambrera', 'taza', 'auriculares', 'libros_pila', 'manzana'];
  const top = 0.76;
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * W;
    // Guirnalda sobre la mampara
    const [gx, gz] = P(a, 0);
    b.decor('espumillon', gx, 1.36, gz, alongZ ? H : 0);
    for (const sg of [-1, 1]) {
      const face = yawFace(sg);
      if (b.rng() < 0.1) continue;     // algún puesto vacío
      const laptop = b.rng() < 0.15;
      const [mx, mz] = P(a + (b.rng() - 0.5) * 0.1, sg * (laptop ? 0.4 : 0.28));
      b.prop(laptop ? 'portatil' : 'monitor', mx, top, mz, face + (b.rng() - 0.5) * 0.2);
      if (!laptop) { const [kx, kz] = P(a, sg * 0.6); b.prop('teclado', kx, top, kz, face + (b.rng() - 0.5) * 0.15); }
      if (b.rng() < 0.7) { const [tx, tz] = P(a + 0.47, sg * 0.42); b.prop('telefono_oficina', tx, top, tz, face + 0.2); }
      if (b.rng() < 0.85) { const [ex, ez] = P(a - 0.45, sg * (0.3 + b.rng() * 0.3)); b.prop(extras[Math.floor(b.rng() * extras.length)], ex, top, ez, b.rng() * 6); }
      if (b.rng() < 0.85) {
        const [cx, cz] = P(a + (b.rng() - 0.5) * 0.3, sg * (1.2 + b.rng() * 0.1));
        b.prop('silla_oficina', cx, 0, cz, face + PI + (b.rng() - 0.5) * 0.6, b.rng() < 0.7 ? 1 : 0);
      }
      if (b.rng() < 0.2) { const [bx, bz] = P(a + 0.55, sg * 1.05); b.prop('mochila', bx, 0, bz, face + PI + (b.rng() - 0.5)); }
      else if (b.rng() < 0.12) { const [bx, bz] = P(a - 0.4, sg * 0.45); b.prop('papelera', bx, 0, bz); }   // debajo de la mesa
    }
  }
}

function buildOficina() {
  const b = new MapBuilder('oficina');
  const L0 = 0, CEIL = 3.2, ROOF = 3.4, TOP = 6.2;
  b.levels = [L0, ROOF, TOP];
  const IN = 'pared_oficina', OUT = 'fachada_oficina', SUELO = 'suelo_oficina', TECHO = 'techo_placas';
  const door = (a, w, h = 2.4, y = L0) => [a, a + w, y, y + h];
  const win = (a, w, s = 1.0, t = 2.4) => [a, a + w, L0 + s, L0 + t];

  // ----- Exterior: suelos y valla -----
  b.floor(-8, -10, 46, -4, 0, 'asfalto', 'tierra');      // calle
  b.floor(-8, -4, 46, 0, 0, 'acera', 'tierra');          // acera de la entrada
  b.floor(-8, 0, 0, 40, 0, 'cesped', 'tierra');          // jardín oeste
  b.floor(0, 32, 14, 40, 0, 'cesped', 'tierra');         // jardín norte
  b.floor(36, 0, 46, 12, 0, 'acera', 'tierra');          // lado este (escalera de incendios)
  b.floor(14, 12, 46, 14, 0, 'acera', 'tierra');
  b.floor(14, 14, 16, 40, 0, 'acera', 'tierra');
  b.floor(16, 14, 46, 40, 0, 'asfalto', 'tierra');       // aparcamiento en el hueco de la L
  perimeter(b, -8, -10, 46, 40, 'valla');

  // ----- Suelo, falso techo y azotea -----
  b.floor(0, 0, 36, 12, L0, SUELO, 'tierra');
  b.floor(0, 12, 14, 32, L0, SUELO, 'tierra');
  b.floor(0, 0, 36, 12, ROOF, 'grava', TECHO);
  b.floor(0, 12, 14, 18.6, ROOF, 'grava', TECHO);
  b.floor(1.6, 18.6, 14, 32, ROOF, 'grava', TECHO);      // hueco de la escalera en x 0..1,6
  b.floor(0, 25.9, 1.6, 32, ROOF, 'grava', TECHO);

  // ----- Fachada (una planta) -----
  const y0 = -0.2;
  b.wallX(0, -0.1, 36.1, y0, CEIL, OUT, IN, [win(1.2, 3.6), win(6.2, 3.6), win(11.2, 3.6), win(16.2, 3.6), win(21.2, 3.6), win(26.2, 3.4),
    door(31.5, 2.0, 2.5)]);
  b.wallZ(36, 0, 12, y0, CEIL, IN, OUT);
  b.wallX(12, 13.9, 36.1, y0, CEIL, IN, OUT, [win(15.6, 3.6), win(20.6, 3.0), door(28.0, 1.6)]);
  b.wallZ(14, 12, 32, y0, CEIL, IN, OUT, [win(13.2, 3.0), win(17.4, 2.6), door(22.2, 1.6), win(27.5, 3.0)]);
  b.wallX(32, -0.1, 14.1, y0, CEIL, IN, OUT, [win(1.4, 4.0), win(8.5, 4.0)]);
  b.wallZ(0, 0, 32, y0, CEIL, OUT, IN, [win(1.4, 3.6), win(6.8, 3.6), win(13.8, 1.6, 1.6), win(20.2, 2.4), win(27.4, 3.0)]);
  // Pretil de la azotea (con hueco para la escalera de incendios) y caseta de la escalera
  const P0 = CEIL, P1 = ROOF + 1.0;
  b.wallX(0, -0.1, 36.1, P0, P1, OUT, 'hormigon');
  b.wallZ(36, 0, 12, P0, P1, 'hormigon', OUT, [[7.6, 9.2, ROOF, P1 + 0.1]]);
  b.wallX(12, 14.1, 36.1, P0, P1, 'hormigon', OUT);
  b.wallZ(14, 12, 32, P0, P1, 'hormigon', OUT);
  b.wallX(32, -0.1, 14.1, P0, P1, 'hormigon', OUT);
  b.wallZ(0, 0, 17, P0, P1, OUT, 'hormigon');
  b.wallZ(0, 26, 32, P0, P1, OUT, 'hormigon');
  const C1 = TOP - 0.2;
  b.wallZ(0, 17, 26, P0, C1, OUT, IN);
  b.wallZ(4, 17, 26, P0, C1, IN, OUT, [door(17.4, 1.4, 2.3, ROOF)]);
  b.wallX(17, -0.1, 4.1, P0, C1, OUT, IN);
  b.wallX(26, -0.1, 4.1, P0, C1, IN, OUT);
  b.floor(-0.2, 16.8, 4.2, 26.2, TOP, 'chapa', IN);
  b.rail(1.6, 18.6, 1.6, 25.9, ROOF);

  // ----- Paredes interiores -----
  b.wallX(8.5, 30, 35.9, L0, CEIL, IN, IN, [door(31, 1.2)]);           // archivo
  b.wallZ(30, 8.6, 11.9, L0, CEIL, IN, IN);
  b.wallX(12, 0.1, 4, L0, CEIL, IN, IN);                               // aseos
  b.wallZ(4, 12, 17, L0, CEIL, IN, IN, [door(15.4, 1.2)]);
  b.wallX(17, 0.1, 4, L0, CEIL, IN, IN);
  b.wallZ(4, 17, 26, L0, CEIL, IN, IN, [door(24.4, 1.4)]);             // escalera
  b.wallX(26, 0.1, 13.9, L0, CEIL, IN, IN, [door(5.2, 1.2), door(9.6, 1.4)]);   // reuniones y office
  b.wallZ(7, 26.1, 31.9, L0, CEIL, IN, IN);
  // Escalera a la azotea (sube hacia el sur, pegada a la fachada oeste)
  b.stairs(0.2, 25.0, 'z-', 1.3, L0, ROOF);
  // Pilares
  for (const [x, z] of [[8.4, 5.5], [16.4, 5.5], [8.4, 10.6], [16.4, 10.6], [23.8, 10.6], [9.0, 13.0], [9.0, 21.0]]) {
    b.box(x - 0.25, L0, z - 0.25, x + 0.25, CEIL, z + 0.25, IN);
  }
  b.decor('cartel_dea', 8.4, 2.3, 5.76, 0);
  b.decor('cartel_dea', 16.4, 2.3, 5.24, PI);
  for (const [x, z, yaw] of [[32.5, 0.12, 0], [4.7, 24.4, H], [28.8, 11.88, PI], [13.88, 23.0, -H]]) b.decor('salida', x, 2.75, z, yaw);

  // ----- Puestos de trabajo -----
  for (const x of [1.6, 9.6, 17.6]) { deskIsland(b, x, 3.2, 4); deskIsland(b, x, 7.8, 4); }
  for (const x of [6.85, 11.15]) deskIsland(b, x, 14.0, 4, true);

  // ----- Reprografía y supervisión -----
  b.wall('fotocopiadora', 's', 25.4, 0.1, L0);
  b.wall('destructora', 's', 24.4, 0.1, L0);
  const mi = b.wall('mesa_oficina', 's', 27.8, 0.1, L0);
  b.on(mi, 'impresora', -0.3, 0); b.on(mi, 'caja_archivo', 0.4, 0, 0.1);
  b.prop('caja_carton', 29.0, L0, 0.45, 0.2); b.prop('caja_carton', 29.0, 0.42, 0.45, -0.1);
  for (const x of [25.0, 26.0]) { b.prop('armario_metal', x, L0, 5.55, PI); b.prop('armario_metal', x, L0, 6.05, 0); }
  b.prop('arbol_navidad', 25.0, 1.95, 5.8);
  b.prop('caja_regalo', 26.0, 1.95, 5.8, 0.3);
  b.prop('caja_archivo', 26.2, L0, 4.85, 0.1); b.prop('caja_archivo', 26.2, 0.27, 4.85, -0.1);
  for (const [x, yaw] of [[25.3, 0], [27.0, 0]]) {
    const t = b.prop('mesa_oficina', x, L0, 9.6, yaw + PI);
    b.on(t, 'monitor', 0.1, 0.05); b.on(t, 'teclado', 0.1, -0.2); b.on(t, b.rng() < 0.5 ? 'taza' : 'termo', -0.45, -0.1);
    b.prop('silla_oficina', x, L0, 10.35, PI + 0.3);
  }
  b.prop('pizarra_ruedas', 28.6, L0, 9.6, -H);
  b.prop('papelera', 24.6, L0, 11.6);

  // ----- Recepción -----
  bench(b, 33.0, 4.0, 35.8, 4.6, L0, 1.05, 'mesa_clara', 'mesa_clara');
  b.prop('monitor', 34.3, 1.05, 4.3, 0); b.prop('telefono_oficina', 35.1, 1.05, 4.35, -0.3);
  b.prop('arbol_navidad', 33.4, 1.05, 4.3); b.prop('grapadora', 34.9, 1.05, 4.2, 0.4);
  b.prop('silla_oficina', 34.3, L0, 5.4, PI);
  b.wall('sofa', 'e', 2.0, 35.9, L0);
  b.prop('mesa_centro', 34.1, L0, 2.0, H);
  b.prop('libros_pila', 34.1, 0.45, 1.8, 0.4); b.prop('taza', 34.2, 0.45, 2.3);
  b.prop('maceta', 35.55, L0, 0.45); b.prop('maceta', 30.2, L0, 0.45);
  b.prop('perchero', 30.9, L0, 0.55); b.prop('paraguero', 34.1, L0, 0.35);
  b.decor('enrollable', 30.0, 0, 2.2, H);
  invisible(b, 29.85, 0, 1.75, 30.15, 2.1, 2.65);
  b.prop('dispensador_agua', 35.6, L0, 8.1);
  b.prop('papelera', 29.6, L0, 8.1);
  b.wall('reloj_pared', 'e', 6.5, 35.9, 2.2);

  // ----- Archivo -----
  for (const x of [30.65, 31.7, 32.75]) {
    const e = b.wall('estanteria', 'n', x, 11.9, L0);
    for (const y of [0.05, 0.52, 1.02, 1.52]) {
      for (const lx of [-0.3, 0.05, 0.32]) if (b.rng() < 0.8) b.at(e, b.rng() < 0.6 ? 'carpeta' : 'caja_archivo', lx, y, 0.0);
    }
  }
  b.wall('archivador', 'n', 34.0, 11.9, L0); b.wall('archivador', 'n', 34.5, 11.9, L0);
  b.wall('armario_metal', 'e', 10.0, 35.9, L0);
  for (const [x, z, n] of [[33.4, 9.4, 2], [31.0, 10.0, 1]]) for (let i = 0; i < n; i++) b.prop('caja_archivo', x, i * 0.27, z, b.rng() * 0.4 - 0.2);
  b.prop('caja_carton', 34.8, L0, 9.1, 0.3);

  // ----- Pasillo principal: taquillas y plantas -----
  for (let x = 1.0; x < 7.0; x += 0.95) b.wall('armario_metal', 'n', x, 11.9, L0);
  b.prop('maceta', 13.6, L0, 11.6); b.prop('maceta', 0.5, L0, 0.5); b.prop('extintor', 13.7, L0, 0.35);
  b.prop('papelera', 7.8, L0, 11.65); b.prop('cubo_fregona', 19.2, L0, 11.6);
  b.wall('reloj_pared', 's', 18.7, 0.1, 2.5);
  b.decor('tablon', 22.8, 1.6, 11.88, PI);

  // ----- Aseos -----
  b.box(0.1, L0, 14.45, 1.5, 2.0, 14.55, IN);
  b.wall('inodoro', 'o', 13.2, 0.1, L0); b.wall('inodoro', 'o', 15.8, 0.1, L0);
  b.prop('rollo_papel', 0.35, L0, 13.75); b.prop('rollo_papel', 0.35, L0, 16.35);
  b.wall('lavabo', 'n', 3.0, 16.9, L0);
  b.wall('cubo_fregona', 'e', 12.6, 3.9, L0);
  b.prop('papelera', 3.6, L0, 13.6);

  // ----- Zona de descanso (brazo norte) -----
  b.prop('sofa', 7.8, L0, 23.6, PI);
  b.prop('mesa_centro', 7.8, L0, 22.3);
  b.prop('sillon', 5.7, L0, 22.2, H); b.prop('sillon', 9.95, L0, 22.0, -H);
  b.prop('libro', 7.6, 0.45, 22.3, 0.5); b.prop('taza', 8.1, 0.45, 22.2);
  b.prop('maceta', 13.5, L0, 20.4); b.prop('dispensador_agua', 13.6, L0, 21.4);
  b.prop('lampara_pie', 4.5, L0, 21.0);
  b.prop('maceta', 4.5, L0, 13.0);

  // ----- Sala de reuniones -----
  const mr = b.prop('mesa_comedor', 3.3, L0, 29.2, H);
  b.chairsAround(mr, 'silla_oficina', 2, false);
  b.on(mr, 'portatil', 0.4, -0.2, PI); b.on(mr, 'cuaderno', -0.4, 0.2, 0.3); b.on(mr, 'botella_agua', 0.0, 0.3);
  b.on(mr, 'termo', -0.1, -0.3); b.on(mr, 'telefono_oficina', 0.6, 0.25, 0.4);
  b.prop('pizarra_ruedas', 6.3, L0, 29.2, -H);
  b.wall('maceta', 'n', 0.6, 31.9, L0);
  b.decor('tablon', 3.5, 1.6, 26.12, 0);

  // ----- Office (cocina) -----
  counter(b, 7.2, 31.3, 12.4, 31.9, 0.9, 'mueble', 'encimera');
  b.prop('microondas', 7.7, 0.9, 31.55, PI); b.prop('microondas', 8.3, 0.9, 31.55, PI);
  b.prop('cafetera', 9.4, 0.9, 31.55, PI); b.prop('galletero', 10.2, 0.9, 31.5);
  b.prop('platanos', 11.0, 0.9, 31.55, 0.4); b.prop('botella_leche', 11.8, 0.9, 31.55);
  b.wall('nevera', 'n', 13.2, 31.9, L0);
  b.wall('maquina_bebidas', 'o', 27.2, 7.1, L0);
  const mc = b.prop('mesa_comedor', 10.8, L0, 28.6);
  b.chairsAround(mc, 'silla', 2, false);
  b.on(mc, 'fiambrera', -0.5, 0.2); b.on(mc, 'manzana', 0.2, -0.25); b.on(mc, 'brick_leche', 0.6, 0.2); b.on(mc, 'taza', -0.1, -0.2);
  b.prop('papelera', 13.6, L0, 26.4); b.prop('garrafa', 7.4, L0, 30.6);

  // ----- Luces del techo -----
  const panel = (x, z) => b.decor('panel_luz', x, CEIL, z, 0);
  for (let x = 2.4; x < 30; x += 3.6) for (const z of [1.8, 5.5, 10.0]) panel(x, z);
  for (const z of [14.5, 18.5, 22.5]) for (const x of [6.0, 11.0]) panel(x, z);
  for (const [x, z] of [[32, 2.5], [32, 6.5], [33, 10.2], [2, 14.5], [2.2, 29], [10.5, 29]]) panel(x, z);
  for (const [x, z] of [[4.2, 5.5], [12.6, 5.5], [20.4, 5.5], [8.6, 17.0]]) b.decor('rejilla_aire', x, CEIL, z, 0);

  // ----- Azotea -----
  for (const [x, z] of [[6, 2.0], [8.0, 2.0], [22, 9.6]]) { b.decor('maquina_aire', x, ROOF, z, 0); invisible(b, x - 0.7, ROOF, z - 0.3, x + 0.7, ROOF + 0.9, z + 0.3, true); }
  b.decor('deposito', 30, ROOF, 4.0, 0); invisible(b, 29.25, ROOF, 3.25, 30.75, ROOF + 2.0, 4.75, true);
  b.decor('antena', 33.5, ROOF, 10.5, 0); invisible(b, 33.45, ROOF, 10.45, 33.55, ROOF + 3, 10.55);
  b.decor('maquina_aire', 10.5, ROOF, 30.6, PI); invisible(b, 9.8, ROOF, 30.3, 11.2, ROOF + 0.9, 30.9, true);
  b.prop('banco_jardin', 8.0, ROOF, 18.0, -H); b.prop('papelera', 8.2, ROOF, 16.8);
  b.prop('maceta', 13.5, ROOF, 12.5); b.prop('maceta', 0.5, ROOF, 0.5);
  b.prop('palet', 16.0, ROOF, 3.0, 0.1); b.prop('caja_carton', 16.0, ROOF + 0.14, 3.0, 0.3);
  b.prop('bidon', 18.0, ROOF, 2.0); b.prop('cubo', 25.0, ROOF, 8.0); b.prop('cono_trafico', 35.0, ROOF, 6.5);
  b.prop('garrafa', 4.6, ROOF, 9.4); b.prop('caja_carton', 12.6, ROOF, 27.5, 0.5);

  // ----- Escalera de incendios (fachada este) -----
  b.stairs(36.3, 1.0, 'z+', 1.2, L0, ROOF, 'chapa');
  b.box(36.1, ROOF - 0.2, 7.375, 37.7, ROOF, 9.4, 'chapa');
  b.rail(37.7, 7.375, 37.7, 9.4, ROOF);
  b.rail(36.1, 9.4, 37.7, 9.4, ROOF);

  // ----- Fuera: calle, entrada y aparcamiento -----
  b.decor('letrero_oficina', 32.5, 2.9, 0, PI);
  for (const x of [2, 8, 20, 40]) car(b, x, -7.0, false, x > 15);
  for (const x of [-4, 10, 24, 38]) b.decor('farola', x, 0, -3.5);
  for (const x of [5, 16, 27]) b.tree(x, -2.4);
  b.prop('banco_jardin', 8.6, 0, -2.8, PI); b.prop('papelera', 14.0, 0, -0.5); b.prop('maceta', 30.8, 0, -0.5); b.prop('maceta', 34.2, 0, -0.5);
  for (const x of [18, 21, 24, 30, 33, 42]) car(b, x, 19.5, true, x > 28);
  for (const x of [19, 25, 28, 34, 40]) car(b, x, 31.0, true, x < 30);
  for (let x = 16.5; x <= 44; x += 3) { b.decor('raya', x, 0, 19.5, 0); b.decor('raya', x, 0, 31.0, 0); }
  b.prop('contenedor', 24.0, 0, 13.0); b.prop('contenedor', 22.6, 0, 13.0, 0, 1);
  b.prop('banco_jardin', 31.0, 0, 13.0); b.prop('papelera', 32.6, 0, 12.6); b.prop('maceta', 27.0, 0, 12.5);
  b.prop('cono_trafico', 15.0, 0, 26.0); b.prop('cono_trafico', 15.2, 0, 27.0);
  b.prop('bici_infantil', 15.0, 0, 15.0, 0);
  b.prop('caja_carton', 39.0, 0, 4.0, 0.3); b.prop('palet', 40.5, 0, 10.0, 0.2);
  // Jardines
  b.tree(-4, 4); b.tree(-5, 14, 'pino'); b.tree(-4, 24); b.tree(-5, 36, 'pino'); b.tree(4, 37); b.tree(11, 36.5, 'pino');
  b.tree(44, 2, 'pino'); b.tree(44, 38); b.tree(30, 38.5, 'pino');
  for (const z of [6, 10, 30]) b.hedge(-1.5, z, true);
  b.prop('banco_jardin', -3.0, 0, 18.0, H); b.prop('papelera', -3.0, 0, 20.0);
  b.prop('contenedor', 3.0, 0, 33.5, PI); b.prop('contenedor', 5.0, 0, 33.5, PI, 2);
  for (const [x, z] of [[-6, 9], [-2, 28], [8, 38], [-6, 31]]) b.decor('flores', x, 0, z, b.rng() * 6);
  for (const [x, z] of [[-6.5, 1], [12.5, 33.5], [44.5, 12]]) b.decor('arbusto', x, 0, z, b.rng() * 6);

  return {
    id: 'oficina',
    name: 'Oficina',
    desc: 'Sala diáfana en L llena de puestos, recepción, archivo, office, azotea y aparcamiento.',
    dark: false,
    music: 'oficina',
    indoor: [-0.4, -0.4, 36.4, 32.4],
    outside: { ground: '#8fd27e', hill: '#a3dc8c' },
    sky: { top: '#5fb0f0', bottom: '#e4f2ff', fog: '#d8ebfa', fogNear: 60, fogFar: 170 },
    sun: { color: '#fff6e4', intensity: 1.55, ambient: 1.12 },
    levels: [L0, ROOF, TOP],
    bounds: { min: [-8, -1, -10], max: [46, 12, 40] },
    spawns: {
      hunter: [[11, 0, -1.3], [19, 0, -1.3], [22, 0, -1.3], [25, 0, -1.3], [14, 0, -5.2], [18, 0, -5.2], [22, 0, -5.2]],
      prop: [[4, 0, 10.6], [12.4, 0, 10.6], [20, 0, 10.6], [31.5, 0, 6.5], [6.2, 0, 25.2], [2.0, 0, 27.4], [12.5, 0, 26.8],
        [33.2, 0, 10.0], [20, ROOF, 6], [8, ROOF, 28], [2.4, 0, 15.8], [13.0, 0, 24.0]],
    },
    solids: b.solids,
    props: b.props,
    deco: b.deco,
  };
}

// ---------------------------------------------------------------------------
// MAPA 6: Barco de crucero (amarrado en el muelle)
// ---------------------------------------------------------------------------
// Losa de suelo con agujeros rectangulares [x0, z0, x1, z1] (huecos de escalera)
function slab(b, x0, z0, x1, z1, y, top, bottom = 'yeso', holes = [], t = 0.2) {
  const h = holes.find((q) => q[0] < x1 && q[2] > x0 && q[1] < z1 && q[3] > z0);
  if (!h) { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) b.floor(x0, z0, x1, z1, y, top, bottom, t); return; }
  const rest = holes.filter((q) => q !== h);
  const a0 = Math.max(h[0], x0), c0 = Math.max(h[1], z0), a1 = Math.min(h[2], x1), c1 = Math.min(h[3], z1);
  slab(b, x0, z0, a0, z1, y, top, bottom, rest, t);
  slab(b, a1, z0, x1, z1, y, top, bottom, rest, t);
  slab(b, a0, z0, a1, c0, y, top, bottom, rest, t);
  slab(b, a0, c1, a1, z1, y, top, bottom, rest, t);
}

// Contorno del casco (popa en x = 0, proa escalonada hacia x = 60). El interior queda a la izquierda.
const CASCO = [[0, 0], [52, 0], [52, 0.5], [54, 0.5], [54, 1.5], [56, 1.5], [56, 3], [58, 3], [58, 5], [60, 5],
  [60, 11], [58, 11], [58, 13], [56, 13], [56, 14.5], [54, 14.5], [54, 15.5], [52, 15.5], [52, 16], [0, 16]];

function buildBarco() {
  const b = new MapBuilder('barco');
  const SEA = -3, L0 = 0, L1 = 3.4, L2 = 6.8;
  const C0 = L1 - 0.2, C1 = L2 - 0.2, BORDA = L1 + 1.0, BR = L2 + 2.8;
  b.levels = [L0, L1, L2];
  const IN = 'pared_barco', HULL = 'casco', DECK = 'cubierta', ALF = 'moqueta_roja';
  const door = (a, w, y, h = 2.3) => [a, a + w, y, y + h];
  const win = (a, w, y, s = 1.0, t = 2.4) => [a, a + w, y + s, y + t];
  const ojo = (x, y = L0) => [x - 0.3, x + 0.3, y + 1.3, y + 1.9];

  // ----- Muelle -----
  b.box(-10, SEA, -16, 70, 0, -1.5, { py: 'muelle', ny: 'hormigon', px: 'hormigon', nx: 'hormigon', pz: 'hormigon', nz: 'hormigon' });
  b.box(-10, 0, -16.2, 70, 1.8, -16, 'valla');
  b.box(-10.2, 0, -16.2, -10, 1.8, -1.5, 'valla');
  b.box(70, 0, -16.2, 70.2, 1.8, -1.5, 'valla');
  invisible(b, -10.2, 1.8, -16.2, 70.2, 12, -16);
  invisible(b, -10.2, 1.8, -16, -10, 12, -1.5);
  invisible(b, 70, 1.8, -16, 70.2, 12, -1.5);
  // Borde del agua: pared invisible (abierta en la pasarela de carga; baja bajo la pasarela de arriba)
  for (const [x0, x1, top] of [[-10, 32.4, 12], [32.4, 34, L1 - 0.2], [34, 45, 12], [48, 70, 12]]) invisible(b, x0, 0, -1.7, x1, top, -1.5);
  b.trim(-10, 0, -1.7, 70, 0.12, -1.5, 'barandilla');

  // ----- Casco -----
  const huecos = {
    '0': [ojo(3), ojo(7), ...[0, 1, 2, 3, 4, 5].map((k) => ojo(20 + 4 * k)), door(45, 3, L0, 2.6), [32.4, 34, L1, BORDA + 0.1]],
    '16': [ojo(3), ojo(7), ...[0, 1, 2, 3, 4, 5].map((k) => ojo(20 + 4 * k))],
    'x0': [ojo(5.3), ojo(10.7)],
  };
  for (let i = 0; i < CASCO.length; i++) {
    const [ax, az] = CASCO[i], [bx, bz] = CASCO[(i + 1) % CASCO.length];
    const dx = Math.sign(bx - ax), dz = Math.sign(bz - az);
    const nx = -dz, nz = dx;   // normal hacia dentro
    if (dz === 0) {
      const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx);
      const hs = az === 0 && x1 > 50 ? huecos['0'] : az === 16 && x1 > 50 ? huecos['16'] : [];
      b.wallX(az, x0 - 0.1, x1 + 0.1, SEA, BORDA, nz > 0 ? HULL : IN, nz > 0 ? IN : HULL, hs);
      const o = nz > 0 ? -0.13 : 0.13;
      b.trim(x0 - 0.13, SEA, az + o - 0.03, x1 + 0.13, SEA + 1.4, az + o + 0.03, 'casco_azul');
      const inv = (a0, a1) => invisible(b, a0, BORDA, az - 0.1, a1, 10.5, az + 0.1);
      if (az === 0 && x1 > 50) { inv(x0 - 0.1, 32.4); inv(34, x1 + 0.1); } else inv(x0 - 0.1, x1 + 0.1);
    } else {
      const z0 = Math.min(az, bz), z1 = Math.max(az, bz);
      b.wallZ(ax, z0 - 0.1, z1 + 0.1, SEA, BORDA, nx > 0 ? HULL : IN, nx > 0 ? IN : HULL, ax === 0 ? huecos.x0 : []);
      const o = nx > 0 ? -0.13 : 0.13;
      b.trim(ax + o - 0.03, SEA, z0 - 0.13, ax + o + 0.03, SEA + 1.4, z1 + 0.13, 'casco_azul');
      invisible(b, ax - 0.1, BORDA, z0 - 0.1, ax + 0.1, 10.5, z1 + 0.1);
    }
  }
  for (const x of [3, 7, 20, 24, 28, 32, 36, 40]) { b.decor('ojo_buey', x, 1.6, -0.12, 0); b.decor('ojo_buey', x, 1.6, 16.12, 0); }
  for (const z of [5.3, 10.7]) b.decor('ojo_buey', -0.12, 1.6, z, H);
  b.decor('ancla_casco', 55, 1.6, 0.38, PI); b.decor('ancla_casco', 55, 1.6, 15.62, 0);
  b.decor('letrero_barco', 12.0, 1.9, -0.1, PI);

  // ----- Cubierta 1 (camarotes, máquinas, lavandería y bodega) -----
  slab(b, 0, 0, 12, 16, L0, 'chapa', 'tierra');
  slab(b, 12, 0, 18, 16, L0, ALF, 'tierra');
  slab(b, 18, 7, 42, 9, L0, ALF, 'tierra');
  slab(b, 18, 0, 42, 7, L0, 'moqueta', 'tierra');
  slab(b, 18, 9, 42, 16, L0, 'moqueta', 'tierra');
  slab(b, 42, 0, 52, 9, L0, 'hormigon', 'tierra');
  slab(b, 42, 9, 52, 16, L0, 'baldosa', 'tierra');
  b.wallZ(52, 0.1, 15.9, L0, C0, IN, IN);
  b.wallZ(12, 0.1, 15.9, L0, C0, IN, IN, [door(10.5, 1.6, L0)]);
  b.wallZ(18, 0.1, 15.9, L0, C0, IN, IN, [door(7.2, 1.6, L0)]);
  b.wallZ(42, 0.1, 15.9, L0, C0, IN, IN, [door(7.2, 1.6, L0)]);
  const puertas = [0, 1, 2, 3, 4, 5].map((k) => door(18.4 + 4 * k, 1.1, L0));
  b.wallX(7, 18, 42, L0, C0, IN, IN, puertas);
  b.wallX(9, 18, 42, L0, C0, IN, IN, puertas);
  for (const x of [22, 26, 30, 34, 38]) { b.wallZ(x, 0.1, 6.9, L0, C0, IN, IN); b.wallZ(x, 9.1, 15.9, L0, C0, IN, IN); }
  b.wallX(9, 42.1, 51.9, L0, C0, IN, IN, [door(46.5, 1.5, L0)]);
  // Escaleras: la principal (vestíbulo) y la de servicio (bodega → proa)
  b.stairs(12.4, 2.8, 'z+', 1.3, L0, L1);
  b.stairs(50.4, 1.4, 'z+', 1.3, L0, L1, 'chapa');
  // Luces
  for (let x = 20; x < 42; x += 4) { b.decor('panel_luz', x, C0, 8, 0); b.decor('panel_luz', x, C0, 3.5, 0); b.decor('panel_luz', x, C0, 12.5, 0); }
  for (const [x, z] of [[3, 8], [8, 8], [15.5, 4], [15.5, 12], [45, 4.5], [49, 12.5], [45, 12.5]]) b.decor('panel_luz', x, C0, z, 0);

  // Sala de máquinas
  b.box(2.5, L0, 3.0, 9.5, 1.5, 5.4, { py: 'chapa', ny: 'chapa', px: 'chapa_blanca', nx: 'chapa_blanca', pz: 'chapa_blanca', nz: 'chapa_blanca' });
  b.box(3.0, 1.5, 3.4, 9.0, 2.1, 5.0, 'chapa');
  b.box(2.5, L0, 10.6, 9.5, 1.5, 13.0, { py: 'chapa', ny: 'chapa', px: 'chapa_blanca', nx: 'chapa_blanca', pz: 'chapa_blanca', nz: 'chapa_blanca' });
  b.box(3.0, 1.5, 11.0, 9.0, 2.1, 12.6, 'chapa');
  for (const z of [6.2, 9.8]) b.box(0.1, 2.75, z - 0.12, 11.9, 2.99, z + 0.12, 'barandilla');
  b.prop('bidon', 1.0, L0, 1.0); b.prop('bidon', 1.65, L0, 0.75); b.prop('barril', 0.8, L0, 15.1);
  b.prop('caja_madera', 10.9, L0, 0.75, 0.1); b.prop('caja_madera', 10.9, 0.62, 0.75, -0.15);
  b.prop('rollo_cuerda', 4.0, 2.1, 4.2);
  b.prop('caja_carton', 6.3, 2.1, 4.2, 0.3); b.prop('cubo', 8.2, 2.1, 4.2);
  b.prop('extintor', 11.6, L0, 6.6); b.prop('extintor', 0.35, L0, 9.4);
  b.prop('carretilla_mano', 10.8, L0, 14.9, 0.4);
  const ctl = b.wall('mesa_oficina', 'o', 8.0, 0.1, L0);
  b.on(ctl, 'monitor', 0.1, 0.05); b.on(ctl, 'teclado', 0.1, -0.2); b.on(ctl, 'taza', -0.5, -0.1);
  b.prop('silla_oficina', 1.25, L0, 8.0, -H + 0.2);
  b.wall('armario_metal', 'n', 4.5, 15.9, L0); b.wall('armario_metal', 'n', 5.45, 15.9, L0);
  b.prop('boya', 11.3, L0, 2.2); b.prop('cubo_fregona', 11.5, L0, 13.4);
  b.prop('palet', 6.0, L0, 7.0, 0.05); b.prop('caja_carton', 5.8, 0.14, 7.0, 0.2); b.prop('caja_carton', 6.4, 0.14, 7.1, -0.2);
  b.prop('barril', 6.5, 2.1, 11.8); b.prop('bidon', 4.0, 2.1, 11.8);

  // Vestíbulo de camarotes (con la escalera principal)
  b.wall('sofa', 'n', 16.2, 15.9, L0);
  b.prop('mesa_centro', 16.2, L0, 14.0);
  b.wall('maquina_bebidas', 'e', 3.0, 17.9, L0);
  b.prop('maceta', 14.4, L0, 15.4); b.prop('maceta', 17.5, L0, 0.5);
  b.prop('carro_equipaje', 16.0, L0, 4.2, 0.2);
  b.prop('maleta_ruedas', 16.0, 0.15, 3.9, 0.1); b.prop('maleta', 16.0, 0.15, 4.5, 0);
  b.prop('maleta_ruedas', 14.8, L0, 11.0, 2.0); b.prop('papelera', 17.6, L0, 10.0);
  b.wall('reloj_pared', 'n', 15.5, 15.9, 2.2);
  b.prop('libros_pila', 16.0, 0.45, 13.9, 0.4); b.prop('taza', 16.5, 0.45, 14.1);

  // Camarotes (seis a cada lado del pasillo)
  const cosas = ['maleta', 'maleta_ruedas', 'bolsa_playa', 'mochila', 'zapatillas', 'osito', 'cesta_ropa', 'nevera_playa', 'flotador'];
  for (let k = 0; k < 6; k++) {
    const x0 = 18 + 4 * k;
    for (const lado of [0, 1]) {
      const sur = lado === 0;
      const zw = sur ? 0.1 : 15.9, yaw = sur ? 0 : PI, s = sur ? 1 : -1;
      const zc = zw + s * 1.05;
      const camas = [b.prop('cama_camarote', x0 + 0.65, L0, zc, yaw), b.prop('cama_camarote', x0 + 3.35, L0, zc, yaw)];
      const ms = b.wall('mesilla', sur ? 's' : 'n', x0 + 2, zw, L0);
      b.on(ms, 'lamparita', 0.1, 0); if (b.rng() < 0.6) b.on(ms, b.rng() < 0.5 ? 'libro' : 'prismaticos', -0.12, 0.05, 0.4);
      b.wall('armario', sur ? 'n' : 's', x0 + 3.0, sur ? 6.9 : 9.1, L0);
      for (const c of camas) {
        const r = b.rng();
        if (r < 0.35) b.on(c, 'toalla', 0, 0.3, 0.3);
        else if (r < 0.55) b.on(c, 'cojin', 0, 0.1, 0.4);
        else if (r < 0.7) b.on(c, 'gato_peluche', 0.1, 0.2, 1.0);
      }
      const n = 1 + Math.floor(b.rng() * 2);
      for (let i = 0; i < n; i++) {
        const id = cosas[Math.floor(b.rng() * cosas.length)];
        b.prop(id, x0 + 1.6 + i * 0.85, L0, zw + s * (3.9 + b.rng() * 0.5), b.rng() * 6);
      }
      if (b.rng() < 0.5) b.prop('papelera', x0 + 3.5, L0, zw + s * 4.6);
      if (b.rng() < 0.35) b.prop('maceta', x0 + 2.0, L0, zw + s * 5.9);
    }
  }
  b.prop('carrito_limpieza', 30.0, L0, 7.37, 0);
  b.prop('extintor', 41.7, L0, 7.3);

  // Lavandería
  for (let i = 0; i < 6; i++) b.wall('lavadora', 'n', 43.0 + i * 0.7, 15.9, L0);
  b.prop('cesta_ropa', 47.6, L0, 15.4); b.prop('cesta_ropa', 48.3, L0, 15.5, 0.4);
  b.prop('tabla_planchar', 45.0, L0, 12.6, 0.1);
  b.prop('carrito_limpieza', 50.5, L0, 13.2, H);
  const est = b.wall('estanteria', 'o', 11.0, 42.1, L0);
  for (const y of [0.52, 1.02, 1.52]) { b.at(est, 'toalla', -0.25, y, 0); b.at(est, 'toalla', 0.2, y, 0); }
  b.at(est, 'bote_champu', 0.3, 0.05, 0); b.at(est, 'cubo', -0.2, 0.05, 0);
  b.prop('cubo_fregona', 51.4, L0, 9.6); b.prop('papelera', 43.0, L0, 9.5);

  // Bodega de carga
  b.prop('palet_cajas', 43.2, L0, 1.0, 0); b.prop('palet_cajas', 43.2, L0, 2.3, 0.05);
  b.prop('palet', 49.0, L0, 0.7, 0.1);
  b.prop('caja_madera', 48.7, 0.14, 0.7, 0.2);
  for (const [x, z, n] of [[44.4, 5.2, 2], [45.2, 5.2, 1], [48.6, 5.6, 3]]) for (let i = 0; i < n; i++) b.prop('caja_madera', x, i * 0.62, z, (b.rng() - 0.5) * 0.3);
  const carro = b.prop('carro_equipaje', 46.5, L0, 4.0, H);
  b.on(carro, 'maleta', 0, 0.2); b.on(carro, 'maleta_ruedas', 0, -0.25, 0.2);
  b.prop('barril', 49.4, L0, 8.4); b.prop('barril', 48.8, L0, 8.5); b.prop('bidon', 43.0, L0, 6.8);
  b.prop('carretilla_mano', 48.2, L0, 3.0, -0.5);
  b.prop('contenedor', 44.0, L0, 3.9, H);
  b.prop('cono_trafico', 45.3, L0, 0.5); b.prop('cono_trafico', 48.2, L0, 0.5);
  b.prop('rollo_cuerda', 49.6, L0, 5.6);

  // ----- Cubierta 2 (paseo, tienda, vestíbulo, comedor y teatro) -----
  const hueco1 = [12.2, 2.6, 13.9, 9.4], hueco2 = [50.2, 1.2, 51.9, 8.0];
  slab(b, 0, 0, 4, 16, L1, DECK, 'yeso');
  slab(b, 4, 0, 46, 2.5, L1, DECK, 'yeso');
  slab(b, 4, 13.5, 46, 16, L1, DECK, 'yeso');
  slab(b, 46, 0, 52, 16, L1, DECK, 'yeso', [hueco2]);
  slab(b, 52, 0.5, 54, 15.5, L1, DECK, 'yeso');
  slab(b, 54, 1.5, 56, 14.5, L1, DECK, 'yeso');
  slab(b, 56, 3, 58, 13, L1, DECK, 'yeso');
  slab(b, 58, 5, 60, 11, L1, DECK, 'yeso');
  slab(b, 4, 2.5, 12, 13.5, L1, 'parquet', 'yeso');
  slab(b, 12, 2.5, 20, 13.5, L1, 'terrazo', 'yeso', [hueco1]);
  slab(b, 20, 2.5, 46, 13.5, L1, ALF, 'yeso');
  b.rail(13.95, 2.6, 13.95, 8.7, L1);
  b.rail(50.15, 1.2, 50.15, 7.2, L1); b.rail(51.95, 1.2, 51.95, 7.2, L1); b.rail(50.2, 1.15, 51.9, 1.15, L1);
  // Paredes de la superestructura
  const lados = [win(5, 3, L1), door(9, 1.4, L1), win(13, 2, L1), door(15.6, 1.4, L1), win(17.6, 1.8, L1), win(21, 3, L1),
    win(25, 3, L1), win(29, 3, L1), door(32.6, 1.4, L1), door(36.8, 1.4, L1)];
  b.wallX(2.5, 3.9, 46.1, L1, C1, HULL, IN, lados);
  b.wallX(13.5, 3.9, 46.1, L1, C1, IN, HULL, lados.filter((h) => h[0] !== 5));
  b.wallZ(4, 2.5, 13.5, L1, C1, HULL, IN, [win(3.2, 2.6, L1), door(7.3, 1.4, L1), win(9.8, 2.6, L1)]);
  b.wallZ(46, 2.5, 13.5, L1, C1, IN, HULL);
  b.wallZ(12, 2.6, 13.4, L1, C1, IN, IN, [door(10.5, 1.4, L1)]);
  b.wallZ(20, 2.6, 13.4, L1, C1, IN, IN, [door(10.4, 2.0, L1)]);
  b.wallZ(36, 2.6, 13.4, L1, C1, IN, IN, [door(7.2, 1.6, L1)]);
  b.stairs(18.4, 3.8, 'z+', 1.3, L1, L2, 'escalera');

  // Pasarela de embarque (escalera en el muelle → paseo de babor)
  b.stairs(26.0, -4.8, 'x+', 1.4, 0, L1, 'chapa');
  b.box(32.4, L1 - 0.2, -4.8, 34, L1, 0, 'chapa');
  b.box(32.5, 0, -4.7, 32.7, L1 - 0.2, -4.5, 'chapa'); b.box(33.7, 0, -4.7, 33.9, L1 - 0.2, -4.5, 'chapa');
  b.box(33.7, 0, -1.9, 33.9, L1 - 0.2, -1.7, 'chapa');
  b.rail(32.4, -4.8, 34, -4.8, L1); b.rail(34, -4.8, 34, 0, L1); b.rail(32.4, -3.4, 32.4, 0, L1);
  invisible(b, 32.3, L1 + 1.0, -1.5, 32.5, 10.5, 0); invisible(b, 33.9, L1 + 1.0, -1.5, 34.1, 10.5, 0);
  // Pasarela de carga (al nivel del muelle → bodega)
  b.box(45, -0.2, -1.6, 48, 0, 0.1, 'chapa');
  b.rail(45, -1.6, 45, 0, 0); b.rail(48, -1.6, 48, 0, 0);
  invisible(b, 44.9, 1.0, -1.6, 45.1, 10, 0); invisible(b, 47.9, 1.0, -1.6, 48.1, 10, 0);

  // Paseo exterior: bancos, salvavidas y botes salvavidas colgados
  for (const x of [6.5, 12.5, 23, 27, 39.5, 43.5]) { b.wall('banco_jardin', 'n', x, 2.4, L1); b.wall('banco_jardin', 's', x, 13.6, L1); }
  for (const x of [11, 19, 30, 41]) { b.wall('salvavidas', 's', x, 0.1, L1); b.wall('salvavidas', 'n', x, 15.9, L1); }
  for (const x of [9, 17, 25, 41]) for (const z of [1.3, 14.7]) {
    b.decor('bote_salvavidas', x, 5.3, z, 0);
    invisible(b, x - 1.85, 5.3, z - 0.75, x + 1.85, 6.25, z + 0.75, true);
  }
  for (const x of [15, 36]) { b.prop('papelera', x, L1, 0.4); b.prop('maceta', x + 0.8, L1, 15.55); }
  b.prop('tumbona', 21.0, L1, 1.25, H); b.prop('tumbona', 21.0, L1, 14.75, H);
  // Popa
  b.stairs(0.5, 3.0, 'z+', 1.3, L1, L2, 'escalera');
  b.prop('noray', 2.8, L1, 0.6); b.prop('noray', 2.8, L1, 15.4);
  b.prop('rollo_cuerda', 3.0, L1, 1.6); b.prop('rollo_cuerda', 2.9, L1, 14.3);
  b.prop('ancla', 2.2, L1, 12.0, H); b.wall('salvavidas', 'o', 13.0, 0.1, L1);
  b.prop('boya', 3.4, L1, 11.0);
  // Proa
  b.decor('mastil', 59.4, L1, 8, 0); invisible(b, 59.3, L1, 7.9, 59.5, L1 + 6, 8.1);
  for (const z of [2.0, 14.0]) { b.prop('noray', 53.0, L1, z); b.prop('rollo_cuerda', 54.6, L1, z + (z < 8 ? 0.4 : -0.4)); }
  b.prop('noray', 57.0, L1, 4.0); b.prop('noray', 57.0, L1, 12.0);
  b.prop('ancla', 55.5, L1, 8.0, -H);
  b.prop('caja_madera', 47.0, L1, 14.5, 0.3); b.prop('caja_madera', 47.0, L1 + 0.62, 14.5, -0.1);
  b.prop('barril', 48.0, L1, 15.2); b.prop('boya', 49.1, L1, 14.4);
  b.prop('salvavidas', 52.8, L1, 8.0, H); b.prop('prismaticos', 57.0, L1 + 0.52, 4.0, 0.5);

  // Tienda de recuerdos
  const balda = wallShelf(b, 4.2, 8.8, 13.4, -1, [0.12, 0.62, 1.12, 1.62], 0.5, 2.1, 'mueble', 'repisa', L1);
  balda(0, ['osito', 'gato_peluche', 'barco_juguete']); balda(1, ['taza', 'prismaticos', 'patito', 'caja_regalo']);
  balda(2, ['barco_juguete', 'globo_terraqueo', 'taza']); balda(3, ['osito', 'patito', 'caja_regalo', 'boya']);
  bench(b, 10.2, 4.0, 11.6, 5.6, L1, 1.0, 'mueble', 'encimera');
  b.prop('caja_registradora', 10.9, L1 + 1.0, 4.6, -H); b.prop('telefono_oficina', 10.9, L1 + 1.0, 5.3, -H);
  const exp = b.prop('mesa_comedor', 7.2, L1, 7.5, H);
  b.on(exp, 'bolsa_playa', -0.5, -0.2); b.on(exp, 'cubo_playa', 0.4, 0.2); b.on(exp, 'pelota', 0.0, 0.25); b.on(exp, 'toalla', 0.2, -0.25, 0.3);
  b.on(exp, 'flotador', -0.4, 0.2);
  b.prop('paraguero', 4.5, L1, 2.9); b.prop('perchero', 11.5, L1, 12.9); b.prop('maceta', 4.5, L1, 6.7);
  b.prop('maleta_ruedas', 9.5, L1, 11.4, 0.3); b.prop('maleta_ruedas', 10.0, L1, 11.5, -0.2);
  b.prop('nevera_playa', 5.0, L1, 11.0, 0.2); b.prop('sombrilla', 9.5, L1, 8.8);

  // Vestíbulo central con las dos escaleras
  b.decor('lampara_techo', 16.0, C1, 8.0, 0); b.decor('lampara_techo', 16.0, C1, 4.5, 0);
  bench(b, 14.6, 12.6, 17.6, 13.4, L1, 1.05, IN, 'mesa_clara');
  b.prop('monitor', 16.0, L1 + 1.05, 12.95, PI); b.prop('telefono_oficina', 16.9, L1 + 1.05, 13.0, PI);
  b.prop('silla_oficina', 16.0, L1, 12.0, 0);
  b.prop('piano', 16.0, L1, 6.0, 0);
  b.prop('sillon', 15.0, L1, 9.6, H); b.prop('sillon', 17.4, L1, 10.0, -H);
  b.prop('mesa_centro', 16.2, L1, 9.8, H); b.prop('jarron', 16.2, L1 + 0.45, 9.8);
  b.prop('maceta', 12.5, L1, 13.0); b.prop('maceta', 19.5, L1, 13.0); b.prop('maceta', 14.3, L1, 2.95);
  b.prop('carro_equipaje', 17.4, L1, 7.5, 0.1);

  // Comedor
  const platos = ['taza', 'tetera', 'coctel', 'frutero', 'botella_agua', 'jarron', 'tarta', 'taza', 'coctel'];
  for (const x of [22.5, 26.0, 29.5]) for (const z of [4.6, 8.0, 11.4]) {
    const t = b.prop('mesa_redonda', x, L1, z, b.rng() * 0.5);
    for (let k = 0; k < 4; k++) {
      if (b.rng() < 0.12) continue;
      const a = k * H + PI / 4 + (b.rng() - 0.5) * 0.3;
      b.prop('silla', x + Math.sin(a) * 0.84, L1, z + Math.cos(a) * 0.84, a + PI);
    }
    b.on(t, platos[Math.floor(b.rng() * platos.length)], 0.15, 0.1, b.rng() * 6);
    if (b.rng() < 0.7) b.on(t, platos[Math.floor(b.rng() * platos.length)], -0.2, -0.15, b.rng() * 6);
  }
  b.prop('cubitera', 24.2, L1, 6.3); b.prop('cubitera', 27.8, L1, 9.7);
  // Bufé
  bench(b, 32.6, 4.0, 34.6, 6.6, L1, 0.92, 'mueble', 'encimera');
  bench(b, 32.6, 9.4, 34.6, 12.0, L1, 0.92, 'mueble', 'encimera');
  const T = L1 + 0.92;
  for (const [id, x, z] of [['tarta', 33.1, 4.5], ['queso', 34.0, 4.6], ['jamon', 33.6, 5.4], ['frutero', 33.1, 6.2], ['sandia', 34.1, 6.2],
    ['pina', 33.1, 9.9], ['platanos', 34.0, 9.9], ['rosquilla', 33.2, 10.7], ['galletero', 34.1, 10.8], ['cafetera', 33.2, 11.5], ['tetera', 34.0, 11.5]]) {
    b.prop(id, x, T, z, b.rng() * 6);
  }
  b.prop('bandeja', 33.6, T, 4.5, 0.2); b.prop('bandeja', 33.6, T, 11.0, -0.1);
  b.prop('carrito_limpieza', 35.4, L1, 12.9, 0);
  b.prop('maceta', 20.5, L1, 3.0); b.prop('maceta', 35.5, L1, 3.0);
  b.decor('lampara_techo', 26, C1, 4.6, 0); b.decor('lampara_techo', 26, C1, 11.4, 0); b.decor('lampara_techo', 29.5, C1, 8, 0); b.decor('lampara_techo', 22.5, C1, 8, 0);

  // Teatro
  bench(b, 43.4, 3.0, 45.9, 13.0, L1, 0.5, 'mueble', 'tablas');
  b.decor('telon', 45.8, L1 + 0.5, 8.0, -H);
  b.prop('piano', 44.4, L1 + 0.5, 4.5, -H);
  b.prop('tambor', 44.6, L1 + 0.5, 10.6); b.prop('guitarra_juguete', 45.2, L1 + 0.5, 11.6, -H);
  b.prop('trofeo', 44.2, L1 + 0.5, 8.0); b.prop('perchero', 45.4, L1 + 0.5, 12.6);
  for (let r = 0; r < 4; r++) for (const z of [4.2, 5.0, 5.8, 6.6, 9.4, 10.2, 11.0, 11.8]) {
    if (b.rng() < 0.1) continue;
    b.prop('silla', 38.6 + r * 1.2, L1, z, H);
  }
  b.prop('sillon', 36.9, L1, 3.3, H + 0.3); b.prop('papelera', 36.5, L1, 12.9);
  for (const z of [4.5, 11.5]) b.decor('lampara_techo', 41, C1, z, 0);

  // ----- Cubierta 3 (sol: piscina, bar, chimenea y puente de mando) -----
  slab(b, 4, 2.5, 46, 13.5, L2, DECK, 'yeso', [[18.2, 3.6, 19.9, 10.4]]);
  slab(b, 0.2, 9.375, 4, 11.6, L2, DECK, 'yeso');
  b.rail(18.15, 3.6, 18.15, 9.6, L2); b.rail(19.95, 3.6, 19.95, 9.6, L2); b.rail(18.2, 3.55, 19.9, 3.55, L2);
  b.rail(4, 2.5, 39, 2.5, L2); b.rail(4, 13.5, 39, 13.5, L2);
  b.rail(4, 2.5, 4, 9.375, L2); b.rail(4, 11.6, 4, 13.5, L2);
  b.rail(0.25, 9.375, 0.25, 11.6, L2); b.rail(0.2, 11.6, 4, 11.6, L2); b.rail(1.8, 9.375, 4, 9.375, L2);
  // Chimenea
  b.decor('chimenea', 10.0, L2, 8.0, 0);
  invisible(b, 8.2, L2, 6.5, 11.8, L2 + 5.4, 9.5, true);
  // Piscina
  const P0 = [23, 5.5, 31, 10.5];
  b.box(P0[0], L2, P0[1], P0[2], L2 + 0.5, P0[1] + 0.3, 'azulejo');
  b.box(P0[0], L2, P0[3] - 0.3, P0[2], L2 + 0.5, P0[3], 'azulejo');
  b.box(P0[0], L2, P0[1] + 0.3, P0[0] + 0.3, L2 + 0.5, P0[3] - 0.3, 'azulejo');
  b.box(P0[2] - 0.3, L2, P0[1] + 0.3, P0[2], L2 + 0.5, P0[3] - 0.3, 'azulejo');
  b.box(P0[0] + 0.3, L2, P0[1] + 0.3, P0[2] - 0.3, L2 + 0.38, P0[3] - 0.3, 'piscina', false);
  b.decor('banderines', 27, L2 + 3.2, 5.0, 0); b.decor('banderines', 27, L2 + 3.2, 11.0, 0);
  invisible(b, 21.8, L2, 4.9, 22.0, L2 + 3.3, 5.1); invisible(b, 32.0, L2, 4.9, 32.2, L2 + 3.3, 5.1);
  invisible(b, 21.8, L2, 10.9, 22.0, L2 + 3.3, 11.1); invisible(b, 32.0, L2, 10.9, 32.2, L2 + 3.3, 11.1);
  for (const [x, z] of [[21.9, 5.0], [32.1, 5.0], [21.9, 11.0], [32.1, 11.0]]) b.box(x - 0.05, L2, z - 0.05, x + 0.05, L2 + 3.25, z + 0.05, 'barandilla', false);
  b.prop('flotador', 23.6, L2 + 0.5, 5.65, 0); b.prop('flotador', 30.3, L2 + 0.5, 10.35, 0);
  b.prop('pelota', 25.0, L2 + 0.5, 10.35);
  for (const x of [22.6, 23.8, 25.0, 27.4, 28.6, 31.4]) b.prop('tumbona', x, L2, 3.6, PI);
  for (const x of [22.6, 23.8, 26.2, 28.6, 29.8, 31.0]) b.prop('tumbona', x, L2, 12.4, 0);
  b.prop('sombrilla', 26.2, L2, 3.9); b.prop('sombrilla', 30.2, L2, 3.9); b.prop('sombrilla', 25.0, L2, 12.1);
  for (const [id, x, z] of [['toalla', 22.6, 3.4], ['bolsa_playa', 24.4, 3.2], ['coctel', 27.4, 3.2], ['cubo_playa', 32.2, 4.1],
    ['nevera_playa', 27.4, 12.0], ['bolsa_playa', 32.2, 12.4], ['toalla', 29.8, 12.6], ['cubo_playa', 21.0, 12.8]]) b.prop(id, x, L2 + (id === 'toalla' || id === 'coctel' ? 0.36 : 0), z, b.rng() * 6);
  // Bar
  for (const [z0, z1] of [[4.2, 7.2], [8.8, 11.8]]) bench(b, 34.0, z0, 34.6, z1, L2, 1.05, 'mueble', 'encimera');
  for (const [z0, z1] of [[4.2, 6.8], [9.2, 11.8]]) bench(b, 37.8, z0, 38.6, z1, L2, 0.95, 'mueble', 'encimera');
  for (const z of [5.0, 6.0, 7.0, 9.0, 10.0, 11.0]) b.prop('taburete', 33.5, L2, z);
  for (const [id, z] of [['coctel', 5.2], ['coctel', 6.6], ['taza', 9.3], ['coctel', 9.9], ['botella_agua', 11.2], ['coctel', 10.6]]) b.prop(id, 34.3, L2 + 1.05, z, b.rng() * 6);
  for (const [id, z] of [['botella_agua', 4.6], ['botella_leche', 5.0], ['cafetera', 6.0], ['nevera_playa', 9.7], ['frutero', 10.7], ['cubitera', 10.4]]) {
    if (id === 'cubitera') b.prop(id, 37.4, L2, z); else b.prop(id, 38.2, L2 + 0.95, z, -H);
  }
  b.prop('nevera', 36.1, L2, 12.9, PI);
  // Popa de la cubierta de sol
  for (const z of [3.6, 12.4]) for (const x of [5.2, 6.4]) b.prop('tumbona', x, L2, z, z < 8 ? PI : 0);
  b.prop('sombrilla', 7.0, L2, 8.0); b.prop('mesa_centro', 5.5, L2, 8.0, H); b.prop('coctel', 5.5, L2 + 0.45, 7.8);
  b.prop('pelota', 14.0, L2, 4.0); b.prop('cubo_playa', 14.6, L2, 12.6); b.prop('papelera', 16.8, L2, 12.9);
  b.prop('banco_jardin', 15.0, L2, 3.1, 0); b.prop('maceta', 21.0, L2, 3.0); b.prop('maceta', 2.2, L2, 11.1);
  // Puente de mando
  b.wallX(2.5, 38.9, 46.1, L2, BR, HULL, IN, [win(40, 2.2, L2, 1.1, 2.3), win(43, 2.2, L2, 1.1, 2.3)]);
  b.wallX(13.5, 38.9, 46.1, L2, BR, IN, HULL, [win(40, 2.2, L2, 1.1, 2.3), win(43, 2.2, L2, 1.1, 2.3)]);
  b.wallZ(39, 2.5, 13.5, L2, BR, HULL, IN, [win(4, 2.4, L2, 1.1, 2.3), door(7.3, 1.4, L2), win(10, 2.4, L2, 1.1, 2.3)]);
  b.wallZ(46, 2.5, 13.5, L2, BR, IN, HULL, [win(3.4, 9.2, L2, 1.1, 2.4)]);
  b.box(38.8, BR, 2.3, 46.3, BR + 0.2, 13.7, { py: 'chapa', ny: 'yeso', px: HULL, nx: HULL, pz: HULL, nz: HULL });
  b.decor('radar_barco', 42.5, BR + 0.2, 8.0, 0);
  b.decor('consola', 45.4, L2, 8.0, -H); invisible(b, 45.05, L2, 6.8, 45.9, L2 + 1.0, 9.2, true);
  b.prop('timon', 44.2, L2, 8.0, H);
  b.prop('silla_oficina', 43.1, L2, 6.6, H + 0.3);
  b.prop('prismaticos', 45.4, L2 + 1.0, 6.95, 0.3);
  const mapa = b.wall('mesa_oficina', 'n', 41.5, 13.4, L2);
  b.on(mapa, 'globo_terraqueo', -0.4, 0); b.on(mapa, 'portatil', 0.3, 0.05, PI); b.on(mapa, 'taza', 0.0, -0.1);
  b.prop('silla_oficina', 41.5, L2, 12.2, 0.2);
  b.prop('extintor', 39.4, L2, 3.0); b.prop('perchero', 39.5, L2, 12.9);
  b.prop('telefono_oficina', 45.4, L2 + 1.0, 9.0, -H);

  // ----- Muelle: terminal, contenedores, grúa y coches -----
  const TW = 'pared_oficina', TF = 'fachada_oficina';
  b.wallX(-8, 1.9, 12.1, L0, 3.0, TF, TW, [win(3, 2.5, L0), door(7.0, 1.6, L0, 2.4)]);
  b.wallX(-15, 1.9, 12.1, L0, 3.0, TW, TF);
  b.wallZ(2, -15, -8, L0, 3.0, TF, TW, [win(-13.5, 2.5, L0)]);
  b.wallZ(12, -15, -8, L0, 3.0, TW, TF, [win(-13.5, 2.5, L0)]);
  b.box(1.8, 3.0, -15.2, 12.2, 3.2, -7.8, { py: 'chapa', ny: TW, px: TF, nx: TF, pz: TF, nz: TF });
  slab(b, 2, -15, 12, -8, 0.02, 'baldosa', 'hormigon', [], 0.02);
  bench(b, 8.5, -14.9, 11.9, -14.3, L0, 1.05, 'mesa_clara', 'mesa_clara');
  b.prop('monitor', 10.2, 1.05, -14.6, 0); b.prop('telefono_oficina', 11.2, 1.05, -14.55, 0.3);
  b.prop('silla_oficina', 10.2, 0.02, -13.7, PI);
  for (const x of [4.0, 6.2]) { b.prop('banco_jardin', x, 0.02, -10.5, 0); b.prop('banco_jardin', x, 0.02, -12.6, PI); }
  b.wall('maquina_bebidas', 'o', -9.0, 2.1, 0.02); b.wall('dispensador_agua', 'o', -14.5, 2.1, 0.02);
  b.prop('papelera', 11.6, 0.02, -8.4); b.prop('maceta', 2.5, 0.02, -8.5);
  b.prop('maleta_ruedas', 5.2, 0.02, -11.5, 1.0); b.prop('carro_equipaje', 9.0, 0.02, -11.0, 0.3);
  b.decor('panel_luz', 5, 3.0, -11.5, 0); b.decor('panel_luz', 9.5, 3.0, -11.5, 0);
  // Contenedores (decoración con colisión)
  const cont = (x, y, z, yaw = 0) => {
    b.decor('contenedor_mar', x, y, z, yaw);
    const along = Math.abs(Math.sin(yaw)) < 0.5;
    const hx = along ? 3 : 1.2, hz = along ? 1.2 : 3;
    invisible(b, x - hx, y, z - hz, x + hx, y + 2.6, z + hz, true);
  };
  cont(41, 0, -13.8); cont(41, 2.6, -13.8); cont(48, 0, -13.8); cont(41, 0, -10.6);
  cont(64.5, 0, -12.5, H); cont(67.4, 0, -12.5, H); cont(67.4, 2.6, -12.5, H);
  b.decor('grua', 57, 0, -9.5, 0);
  for (const [x, z] of [[54, -11.5], [60, -11.5], [54, -7.5], [60, -7.5]]) invisible(b, x - 0.25, 0, z - 0.25, x + 0.25, 9, z + 0.25);
  b.prop('caja_madera', 44.8, 0, -11.0, 0.2); b.prop('caja_madera', 44.8, 0.62, -11.0, -0.1); b.prop('caja_madera', 45.6, 0, -11.4, 0.5);
  b.prop('palet_cajas', 52.4, 0, -13.6, 0); b.prop('palet', 52.0, 0, -11.6, 0.1); b.prop('barril', 53.8, 0, -12.2);
  b.prop('barril', 36.8, 0, -12.0); b.prop('bidon', 36.9, 0, -11.2); b.prop('caja_madera', 41.0, 2.6, -10.6, 0.3);
  b.prop('rollo_cuerda', 62.0, 0, -4.0); b.prop('carretilla_mano', 50.0, 0, -6.0, 0.6);
  b.prop('cono_trafico', 44.5, 0, -3.0); b.prop('cono_trafico', 48.5, 0, -3.0);
  for (let x = -6; x <= 66; x += 8) b.prop('noray', x, 0, -2.2);
  b.prop('rollo_cuerda', 8.2, 0, -2.6); b.prop('rollo_cuerda', 40.5, 0, -2.5);
  car(b, -5.0, -12.0, true); car(b, 16.5, -13.2, false); car(b, 23.0, -13.2, false, true);
  for (const x of [-4, 14, 30, 50, 66]) b.decor('farola', x, 0, -6.8);
  b.prop('banco_jardin', 19.0, 0, -10.6, 0); b.prop('papelera', 20.6, 0, -10.6);
  b.prop('maceta', 13.0, 0, -8.6); b.prop('maceta', 1.2, 0, -8.6);
  b.prop('maleta', 24.0, 0, -9.8, 0.4); b.prop('maleta_ruedas', 25.5, 0, -6.5, 0.8);
  b.prop('boya', -8.5, 0, -14.8); b.prop('boya', -7.8, 0, -14.6);
  b.prop('contenedor', -2.0, 0, -15.2); b.prop('contenedor', -0.3, 0, -15.2, 0, 1);
  for (const [x, y, z] of [[-6, 0.52, -2.2], [26, 0.52, -2.2], [41, 5.2, -13.8], [57.5, 9.8, -9.5], [3, BORDA, 15.95], [59.4, L1 + 6.1, 8]]) b.decor('gaviota', x, y, z, b.rng() * 6);

  return {
    id: 'barco',
    name: 'Barco de crucero',
    desc: 'Tres cubiertas: camarotes, comedor, teatro, piscina y puente de mando, amarrado en el muelle.',
    dark: false,
    music: 'barco',
    indoor: [-0.2, -0.2, 60.2, 16.2],
    outside: { ground: '#2f9bd6', hill: '#8fd27e', y: SEA, sea: true },
    sky: { top: '#4fa8f0', bottom: '#e0f4ff', fog: '#d4ecfa', fogNear: 70, fogFar: 190 },
    sun: { color: '#fff4dc', intensity: 1.6, ambient: 1.12 },
    levels: [L0, L1, L2],
    bounds: { min: [-12, -4, -18], max: [72, 14, 20] },
    spawns: {
      hunter: [[16, 0, -6], [19, 0, -6], [22, 0, -6], [25, 0, -8], [16, 0, -9], [20, 0, -8.5], [23, 0, -10]],
      prop: [[15.5, 0, 6.5], [34.5, 0, 8], [45, 0, 6.5], [6, 0, 8], [16, L1, 4.3], [28, L1, 6.3], [40, L1, 8], [2.5, L1, 8],
        [48, L1, 10], [14, L2, 6], [30, L2, 4.4], [42, L2, 9.5]],
    },
    solids: b.solids,
    props: b.props,
    deco: b.deco,
  };
}

// ---------------------------------------------------------------------------
// MAPA 7: Granja
// ---------------------------------------------------------------------------
// Valla de madera recta (tramos de 2 m) con colisión. huecos: [a, b] a lo largo de la valla.
function fence(b, x0, z0, x1, z1, huecos = []) {
  const alongX = Math.abs(z1 - z0) < 0.01;
  const a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
  for (let a = a0; a < a1 - 0.01; a += 2) {
    const c = Math.min(a + 1, a1 - 1);
    if (huecos.some(([h0, h1]) => c - 1 < h1 - 0.01 && c + 1 > h0 + 0.01)) continue;   // tramo que pisa un hueco
    if (alongX) { b.decor('valla_madera', c, 0, z0, 0); invisible(b, c - 1, 0, z0 - 0.08, c + 1, 1.1, z0 + 0.08); }
    else { b.decor('valla_madera', x0, 0, c, H); invisible(b, x0 - 0.08, 0, c - 1, x0 + 0.08, 1.1, c + 1); }
  }
}

// Tejado a dos aguas (solo visual) sobre una caja de paredes [x0, z0, x1, z1] con techo plano en y
function gableRoof(b, x0, z0, x1, z1, y, h, gable, alero = 0.4) {
  b.solids.push({ b: [x0 - alero, y + 0.02, z0 - alero, x1 + alero, y + h, z1 + alero], m: 'tejado', col: false, roof: true,
    gable, under: 'madera_vieja', gx: [x0, x1], gz: [z0, z1] });
}

function buildGranja() {
  const b = new MapBuilder('granja');
  const L0 = 0, L1 = 3.0, L2 = 6.0, C0 = L1 - 0.2, C1 = L2 - 0.2;
  b.levels = [L0, L1, L2];
  const OUT = 'encalado', IN0 = 'papel_amarillo', IN1 = 'papel_azul', MV = 'madera_vieja', GR = 'granero';
  const door = (a, w, y = L0, h = 2.3) => [a, a + w, y, y + h];
  const win = (a, w, y = L0, s = 0.9, t = 2.2) => [a, a + w, y + s, y + t];

  // ----- Suelos -----
  const CASA = [6, 4, 18, 14], GRANERO = [26, 22, 44, 38], GALL = [50, 6, 56, 10], HUERTO = [4, 24, 22, 42], CHARCA = [28, 42, 38, 50];
  const CAMINO = [28, -8, 32, 12], CAMINO2 = [18, 8, 28, 12], PATIO = [18, 12, 48, 22], POCILGA = [50, 20, 58, 28];
  slab(b, -6, -8, 66, 56, 0, 'cesped', 'tierra', [CASA, GRANERO, GALL, HUERTO, CHARCA, CAMINO, CAMINO2, PATIO, POCILGA]);
  for (const r of [CAMINO, CAMINO2, PATIO, POCILGA, CHARCA]) slab(b, r[0], r[1], r[2], r[3], 0, 'tierra', 'tierra');
  slab(b, ...HUERTO, 0, 'surcos', 'tierra');
  slab(b, ...GRANERO, 0, 'paja', 'tierra');
  slab(b, ...GALL, 0, 'paja', 'tierra');
  slab(b, ...CASA, 0, 'baldosa', 'tierra');
  perimeter(b, -6, -8, 66, 56, 'valla');

  // ----- Casa de campo (dos plantas y azotea) -----
  slab(b, 5.9, 3.9, 18.1, 14.1, L1, 'parquet', 'yeso', [[6.1, 5.0, 7.5, 10.8]]);
  slab(b, 5.9, 3.9, 18.1, 14.1, L2, 'baldosa', 'yeso', [[7.5, 5.0, 8.9, 11.0]]);
  b.wallX(4, 5.9, 18.1, L0, C0, OUT, IN0, [win(7.6, 1.5), win(10.2, 1.6), door(13.6, 1.4)]);
  b.wallX(14, 5.9, 18.1, L0, C0, IN0, OUT, [door(10.0, 1.2), win(13, 1.4), win(14.8, 1.4)]);
  b.wallZ(6, 4, 14, L0, C0, OUT, IN0, [win(11.4, 1.4)]);
  b.wallZ(18, 4, 14, L0, C0, IN0, OUT, [door(9.4, 1.2), win(12, 1.2)]);
  b.wallX(4, 5.9, 18.1, L1, C1, OUT, IN1, [win(9, 1.6, L1), win(12, 1.6, L1), win(15.4, 1.6, L1)]);
  b.wallX(14, 5.9, 18.1, L1, C1, IN1, OUT, [win(12, 1.6, L1), win(15.4, 1.6, L1)]);
  b.wallZ(6, 4, 14, L1, C1, OUT, IN1, [win(11.4, 1.4, L1)]);
  b.wallZ(18, 4, 14, L1, C1, IN1, OUT, [win(5.6, 1.4, L1), win(10.6, 1.4, L1)]);
  // Pretil de la azotea
  b.wallX(4, 5.9, 18.1, L2, L2 + 1.0, OUT, OUT); b.wallX(14, 5.9, 18.1, L2, L2 + 1.0, OUT, OUT);
  b.wallZ(6, 4.1, 13.9, L2, L2 + 1.0, OUT, OUT); b.wallZ(18, 4.1, 13.9, L2, L2 + 1.0, OUT, OUT);
  // Zócalo de piedra (cortado en las puertas)
  for (const [x0, x1] of [[5.8, 13.6], [15.0, 18.2]]) b.box(x0, 0, 3.8, x1, 0.4, 3.9, 'piedra');
  for (const [x0, x1] of [[5.8, 10.0], [11.2, 18.2]]) b.box(x0, 0, 14.1, x1, 0.4, 14.2, 'piedra');
  // Tabiques
  b.wallZ(12.5, 4.1, 8.0, L0, C0, IN0, IN0);
  b.wallZ(9.2, 4.1, 13.9, L1, C1, IN1, IN1, [door(12.0, 1.2, L1)]);
  b.wallX(9, 9.3, 17.9, L1, C1, IN1, IN1, [door(14.0, 1.2, L1)]);
  // Escaleras (dos tramos en el mismo hueco)
  b.stairs(6.2, 5.0, 'z+', 1.2, L0, L1, 'escalera');
  b.stairs(7.6, 10.8, 'z-', 1.2, L1, L2, 'escalera');
  b.rail(7.45, 5.6, 7.45, 11.0, L2); b.rail(8.95, 5.6, 8.95, 11.0, L2); b.rail(7.5, 11.05, 8.9, 11.05, L2);
  // Porche de la entrada
  b.box(12.6, 2.55, 2.4, 16.0, 2.7, 3.9, { py: 'tejado', ny: 'tablas', px: 'tablas', nx: 'tablas', pz: 'tablas', nz: 'tablas' });
  for (const x of [12.7, 15.75]) b.box(x, 0, 2.5, x + 0.15, 2.55, 2.65, 'tablas');
  // Luces
  for (const [x, z] of [[10, 9], [15, 6], [15, 11]]) b.decor('lampara_techo', x, C0, z, 0);
  for (const [x, z] of [[13.5, 11.5], [13.5, 6.5], [7.6, 12.4]]) b.decor('lampara_techo', x, C1, z, 0);

  // Cocina (pared norte)
  counter(b, 12.4, 13.3, 16.6, 13.9, 0.9, 'mueble', 'encimera');
  b.wall('horno', 'n', 17.1, 13.9, L0); b.wall('nevera', 'n', 12.0, 13.9, L0);
  for (const [id, x] of [['tetera', 12.8], ['olla', 13.5], ['tarro', 14.2], ['barra_pan', 14.9], ['botella_leche', 15.6], ['cesta_huevos', 16.2]]) b.prop(id, x, 0.9, 13.6, b.rng() * 0.6 - 0.3);
  b.prop('sarten', 17.1, 0.925, 13.55, 0.3);
  const mesa = b.prop('mesa_comedor', 14.6, L0, 10.6);
  b.chairsAround(mesa, 'silla', 2, false);
  b.on(mesa, 'frutero', -0.4, 0); b.on(mesa, 'queso', 0.3, 0.1); b.on(mesa, 'jarron', 0.0, -0.2); b.on(mesa, 'caja_huevos', 0.6, -0.2);
  b.prop('lechera', 17.5, L0, 12.6); b.prop('lechera', 17.5, L0, 12.1);
  b.prop('cesta_mimbre', 11.4, L0, 13.6);
  // Salón
  b.wall('sofa', 'e', 6.0, 17.9, L0);
  b.prop('mesa_centro', 16.2, L0, 6.0, H);
  b.prop('libros_pila', 16.2, 0.45, 5.8, 0.4); b.prop('taza', 16.3, 0.45, 6.4);
  b.prop('mecedora', 13.6, L0, 6.6, H + 0.6);
  b.wall('reloj_pie', 'o', 7.0, 12.6, L0);
  b.wall('comoda', 's', 16.4, 4.1, L0);
  b.prop('tele', 16.1, 0.9, 4.35, 0); b.prop('radio', 16.75, 0.9, 4.4, -0.2);
  b.prop('gato_peluche', 14.2, L0, 8.6, 0.8);
  // Rincón de la entrada y la colada
  b.wall('estanteria', 'n', 8.6, 13.9, L0);
  b.fillShelf(b.props.length - 1, [{ id: 'radio' }, null, { id: 'tarro' }]);
  b.wall('lavadora', 's', 9.0, 4.1, L0); b.prop('cesta_ropa', 10.0, L0, 4.5); b.prop('tabla_planchar', 10.4, L0, 6.6, 0.1);
  b.prop('perchero', 12.0, L0, 4.5); b.prop('paraguero', 11.3, L0, 4.4); b.prop('zapatillas', 8.2, L0, 11.8, 0.4);
  // Dormitorio
  const cama = b.wall('cama', 'n', 14.5, 13.9, L1);
  b.on(cama, 'cojin', 0.2, 0.2, 0.3);
  for (const x of [13.1, 15.9]) { const m = b.wall('mesilla', 'n', x, 13.9, L1); b.on(m, 'lamparita', 0, 0); }
  b.wall('armario', 's', 11.0, 9.1, L1); b.wall('comoda', 's', 16.6, 9.1, L1);
  b.prop('baul', 14.5, L1, 11.0, 0); b.prop('zapatillas', 12.2, L1, 11.6, 0.6);
  b.prop('jarron', 16.6, L1 + 0.9, 9.35);
  // Cuarto de costura
  b.prop('mecedora', 11.0, L1, 6.0, 0.4); b.prop('ovillo', 11.6, L1, 5.0); b.prop('cesta_ropa', 10.0, L1, 4.6);
  b.wall('baul', 's', 15.0, 4.1, L1); b.prop('maleta', 15.0, L1 + 0.6, 4.4, 0);
  b.prop('lampara_pie', 17.5, L1, 8.5); b.prop('osito', 16.8, L1, 6.0, 2.4); b.prop('caballito', 13.6, L1, 7.0, 0.7);
  b.wall('reloj_pared', 'e', 7.0, 17.9, L1 + 1.6);
  // Azotea
  b.decor('tendedero', 13.5, L2, 12.0, 0);
  b.prop('tumbona', 16.8, L2, 7.0, PI); b.prop('sombrilla', 15.4, L2, 6.0);
  b.prop('mesa_centro', 12.5, L2, 6.5, 0.2); b.prop('silla', 11.4, L2, 6.4, H); b.prop('tetera', 12.4, L2 + 0.45, 6.4);
  for (const [x, z] of [[6.6, 13.4], [17.4, 13.4], [17.4, 4.6], [10.0, 4.6]]) b.prop('maceta', x, L2, z);
  b.prop('cesta_ropa', 11.2, L2, 12.8); b.prop('palet', 15.0, L2, 9.8, 0.1); b.prop('caja_madera', 15.0, L2 + 0.14, 9.8, 0.3);
  b.prop('pajarera', 10.4, L2, 9.0);

  // ----- Granero (doble altura con pajar en altillo) -----
  const [gx0, gz0, gx1, gz1] = GRANERO, GT = 5.0;
  b.wallX(gz0, gx0 - 0.1, gx1 + 0.1, L0, GT, GR, MV, [win(27.5, 1.5, L0, 3.6, 4.4), [32, 36.8, 0, 3.6], win(39.5, 1.5, L0, 3.6, 4.4)]);
  b.wallX(gz1, gx0 - 0.1, gx1 + 0.1, L0, GT, MV, GR, [win(28, 1.5, L0, 3.6, 4.4), [41, 43.4, 0, 3.0]]);
  b.wallZ(gx0, gz0, gz1, L0, GT, GR, MV, [win(26, 1.4, L0, 3.6, 4.4), win(33, 1.4, L0, 3.6, 4.4)]);
  b.wallZ(gx1, gz0, gz1, L0, GT, MV, GR, [door(29.5, 1.5, L0, 2.4), win(34.5, 1.4, L0, 1.2, 2.4)]);
  b.floor(gx0 - 0.1, gz0 - 0.1, gx1 + 0.1, gz1 + 0.1, GT + 0.2, 'tejado', MV);
  gableRoof(b, gx0 - 0.1, gz0 - 0.1, gx1 + 0.1, gz1 + 0.1, GT + 0.2, 3.6, GR);
  b.decor('veleta', 35, GT + 0.2 + 3.6, 30, 0);
  b.decor('hoja_granero', 30.7, 0, 21.7, 0); b.decor('hoja_granero', 38.1, 0, 21.7, 0);
  // Altillo del pajar y su escalera
  slab(b, gx0 + 0.1, gz0 + 0.1, 33.0, gz1 - 0.1, L1, 'tablas', MV);
  slab(b, 33.0, 36.4, 34.9, gz1 - 0.1, L1, 'tablas', MV);
  b.stairs(40.5, 36.6, 'x-', 1.2, L0, L1, MV);
  b.rail(33.0, gz0 + 0.1, 33.0, 36.4, L1); b.rail(33.0, 36.4, 34.9, 36.4, L1);
  for (let k = 0; k < 4; k++) b.box(33.0 + 0.03, 0, 23 + k * 4.2, 33.17, L1 - 0.2, 23.17 + k * 4.2, MV);
  // Cuadras bajo el altillo
  for (const z of [26, 30, 34]) b.box(gx0 + 0.1, 0, z - 0.06, 29.5, 1.4, z + 0.06, MV);
  b.prop('vaca', 27.6, L0, 24.0, H); b.prop('abrevadero', 26.5, L0, 28.0, H);
  b.prop('bala_paja', 27.2, L0, 29.4, 0.1); b.prop('cubo', 28.6, L0, 27.0);
  b.prop('vaca', 27.6, L0, 32.0, H); b.prop('lechera', 29.0, L0, 33.4); b.prop('saco', 26.5, L0, 30.8, H);
  b.prop('bala_paja', 27.2, L0, 37.4, 0); b.prop('bala_paja', 27.2, 0.48, 37.4, 0.1); b.prop('horca', 29.2, L0, 35.0, 0.3);
  b.prop('farol', 31.5, L0, 37.6);
  // Nave del granero
  b.decor('tractor', 39.5, 0, 28.0, PI); invisible(b, 38.7, 0, 26.6, 40.3, 2.45, 29.4, true);
  for (const [x, z, n] of [[42.8, 23.0, 3], [42.8, 23.5, 2], [41.8, 23.0, 2], [36.0, 33.5, 1]]) {
    for (let i = 0; i < n; i++) b.prop('bala_paja', x, i * 0.48, z, (b.rng() - 0.5) * 0.1);
  }
  b.prop('bala_redonda', 36.8, L0, 26.0, 0.2);
  for (const [x, z] of [[43.5, 33.0], [43.5, 33.5], [43.2, 34.0]]) b.prop('saco', x, L0, z, -H + (b.rng() - 0.5) * 0.4);
  b.prop('carretilla', 35.6, L0, 30.8, 0.6); b.prop('rueda_carro', 33.6, L0, 31.5, H);
  b.prop('bidon', 43.4, L0, 36.0); b.prop('barril', 43.5, L0, 34.9); b.prop('horca', 43.6, L0, 27.0, -H);
  b.prop('caja_madera', 38.5, L0, 32.6, 0.2); b.prop('caja_madera', 38.5, 0.62, 32.6, -0.1); b.prop('cubo', 37.3, L0, 32.3);
  // Pajar (arriba)
  for (const [x, z, n] of [[27.0, 23.0, 2], [28.0, 23.0, 1], [27.0, 26.5, 1], [31.8, 24.2, 2], [27.0, 35.5, 3], [28.0, 35.5, 2]]) {
    for (let i = 0; i < n; i++) b.prop('bala_paja', x, L1 + i * 0.48, z, (b.rng() - 0.5) * 0.1);
  }
  b.prop('bala_redonda', 29.5, L1, 30.0, 0.1); b.prop('bala_redonda', 27.2, L1, 32.0, H);
  b.prop('saco', 31.6, L1, 34.0, 0.4); b.prop('saco', 32.2, L1, 34.4, -0.3); b.prop('horca', 32.4, L1, 28.0, 0.2);
  b.prop('baul', 30.4, L1, 37.4, PI); b.prop('farol', 31.2, L1, 26.8); b.prop('cesta_mimbre', 29.0, L1, 24.0);
  b.prop('gato_peluche', 30.6, L1, 33.0, 2.0);
  for (const [x, z] of [[29.5, 26], [29.5, 34], [38, 26], [38, 34]]) b.decor('lampara_techo', x, GT + 0.2, z, 0);

  // ----- Gallinero y su corral -----
  b.wallX(GALL[1], GALL[0] - 0.1, GALL[2] + 0.1, L0, 2.2, GR, MV, [door(52.4, 1.2, L0, 1.9)]);
  b.wallX(GALL[3], GALL[0] - 0.1, GALL[2] + 0.1, L0, 2.2, MV, GR, [win(54, 0.8, L0, 1.2, 1.7)]);
  b.wallZ(GALL[0], GALL[1], GALL[3], L0, 2.2, GR, MV);
  b.wallZ(GALL[2], GALL[1], GALL[3], L0, 2.2, MV, GR, [win(7.6, 0.8, L0, 1.2, 1.7)]);
  b.floor(GALL[0] - 0.1, GALL[1] - 0.1, GALL[2] + 0.1, GALL[3] + 0.1, 2.35, 'tejado', MV, 0.15);
  gableRoof(b, GALL[0] - 0.1, GALL[1] - 0.1, GALL[2] + 0.1, GALL[3] + 0.1, 2.35, 1.2, GR, 0.3);
  bench(b, 50.1, 9.2, 55.9, 9.9, L0, 0.7, MV, MV);
  for (const x of [50.7, 52.0, 54.0, 55.3]) b.prop(b.rng() < 0.5 ? 'gallina' : 'cesta_huevos', x, 0.7, 9.55, PI + (b.rng() - 0.5));
  b.prop('saco', 55.4, L0, 6.6, 0.3); b.prop('cubo', 50.6, L0, 6.6);
  fence(b, 48, 2, 60, 2, [[52, 54]]); fence(b, 48, 2, 48, 14); fence(b, 60, 2, 60, 14); fence(b, 48, 14, 60, 14);
  for (const [x, z] of [[49.4, 3.6], [51.0, 4.4], [55.0, 3.4], [57.6, 4.8], [58.6, 11.5], [49.2, 12.0], [57.0, 8.0]]) b.prop('gallina', x, L0, z, b.rng() * 6);
  b.prop('abrevadero', 57.4, L0, 12.8); b.prop('saco', 59.2, L0, 2.8, 0.2);

  // ----- Pocilga -----
  fence(b, 50, 20, 58, 20); fence(b, 50, 28, 58, 28); fence(b, 58, 20, 58, 28); fence(b, 50, 20, 50, 28, [[22.5, 23.5]]);
  for (const [x, z, yaw] of [[52.5, 21.6, 0.4], [55.6, 22.4, 2.0], [54.0, 26.0, 4.0], [56.6, 26.6, 1.0]]) b.prop('cerdo', x, L0, z, yaw);
  b.prop('abrevadero', 54.0, L0, 24.0, 0.1); b.prop('cubo', 51.0, L0, 27.2); b.prop('saco', 57.2, L0, 24.4, 0.5);

  // ----- Corral de las ovejas -----
  fence(b, 48, 42, 60, 42, [[53.5, 54.5]]); fence(b, 48, 54, 60, 54); fence(b, 48, 42, 48, 54); fence(b, 60, 42, 60, 54);
  for (const [x, z, yaw] of [[50, 44, 0.3], [52.5, 47, 2.2], [56, 45, 4.1], [58, 49, 1.2], [50.5, 51, 3.0], [54.5, 52, 5.0]]) b.prop('oveja', x, L0, z, yaw);
  b.prop('bala_redonda', 55.5, L0, 49.5, 0.6); b.prop('abrevadero', 51.0, L0, 47.5, H);
  b.prop('bala_paja', 58.8, L0, 53.0, H);

  // ----- Huerto (con maizal) -----
  fence(b, 4, 24, 22, 24, [[12, 14]]); fence(b, 4, 42, 22, 42); fence(b, 4, 24, 4, 42); fence(b, 22, 24, 22, 42, [[32, 34]]);
  for (let z = 25.6; z < 34; z += 1.4) for (let x = 6; x < 21; x += 2) if (Math.abs(x - 13) > 1.2) b.decor('cultivo', x, 0, z, 0);
  for (let z = 35.2; z < 41.5; z += 1.3) for (let x = 6; x < 21; x += 1.6) b.decor('maiz', x + (b.rng() - 0.5) * 0.4, 0, z, b.rng() * 6);
  b.prop('espantapajaros', 13.0, L0, 30.0, 0);
  for (const [id, x, z] of [['calabaza', 6.6, 26.3], ['calabaza', 8.9, 29.1], ['calabaza', 18.4, 27.7], ['lechuga', 10.6, 25.6], ['lechuga', 16.2, 31.2],
    ['caja_zanahorias', 17.2, 25.3], ['caja_manzanas', 20.6, 33.6], ['regadera', 13.6, 32.8], ['cubo', 5.0, 33.6], ['sandia', 19.0, 30.2],
    ['caja_zanahorias', 7.4, 34.0], ['calabaza', 14.8, 38.4], ['regadera', 9.0, 37.6]]) b.prop(id, x, L0, z, b.rng() * 6);
  b.prop('carretilla', 12.4, L0, 34.2, H + 0.3);
  for (let x = 5.2; x < 21; x += 1.5) b.prop('girasol', x, L0, 41.4, (b.rng() - 0.5) * 0.4);

  // ----- Estanque -----
  b.box(CHARCA[0] + 0.3, 0, CHARCA[1] + 0.3, CHARCA[2] - 0.3, 0.22, CHARCA[3] - 0.3, 'estanque', false);
  for (const [x, z] of [[28.4, 44], [29, 49.4], [33, 42.3], [37.6, 46], [36, 49.7], [31.2, 42.4]]) b.decor('juncos', x, 0, z, b.rng() * 6);
  b.prop('patito', 27.6, L0, 45.6, 0.4); b.prop('patito', 27.7, L0, 46.1, 0.7); b.prop('patito', 38.4, L0, 44.0, 2.0);
  b.prop('banco_jardin', 33.0, L0, 40.8, PI); b.prop('tocon', 39.2, L0, 48.0); b.prop('cubo_playa', 38.6, L0, 49.2);
  b.prop('boya', 39.0, L0, 42.6);

  // ----- Patio, silo, pozo y alrededores -----
  b.decor('silo', 48.5, 0, 33.0, 0); invisible(b, 46.6, 0, 31.1, 50.4, 8.5, 34.9, true);
  b.decor('pozo', 22.5, 0, 17.5, 0); invisible(b, 21.75, 0, 16.75, 23.25, 1.0, 18.25, true);
  b.decor('molino', 2.0, 0, 50.0, 0.6); invisible(b, 0.6, 0, 48.6, 3.4, 8, 51.4, true);
  b.decor('tractor', 42.0, 0, 15.5, H + 0.3); invisible(b, 40.6, 0, 14.6, 43.4, 2.45, 16.4, true);
  car(b, 22.5, 4.0, true);
  for (const [x, z, n] of [[24.5, 20.6, 2], [25.5, 20.6, 1], [45.6, 20.4, 3], [46.6, 20.4, 2], [44.8, 13.0, 1]]) for (let i = 0; i < n; i++) b.prop('bala_paja', x, i * 0.48, z, (b.rng() - 0.5) * 0.15);
  b.prop('bala_redonda', 36.0, L0, 18.4, 0.3); b.prop('bala_redonda', 38.0, L0, 19.6, -0.4);
  for (const [x, z] of [[40.0, 21.2], [40.6, 21.3]]) b.prop('lechera', x, L0, z);
  b.prop('rueda_carro', 25.6, L0, 21.75, 0); b.prop('carretilla', 27.0, L0, 14.6, 1.2);
  b.prop('perro', 15.0, L0, 1.6, 0.4); b.prop('triciclo', 19.0, L0, 2.4, 0.8); b.prop('bici_infantil', 4.8, L0, 8.0, 0.1);
  b.prop('lenya', 19.0, L0, 6.4, H); b.prop('tocon', 20.4, L0, 7.6); b.prop('tocon', 3.6, L0, 2.0);
  b.prop('maceta', 12.2, L0, 3.4); b.prop('maceta', 16.4, L0, 3.4); b.prop('banco_jardin', 9.0, L0, 2.8, 0);
  b.prop('seta_jardin', 4.4, L0, 12.6); b.prop('pajarera', 4.0, L0, 4.0);
  b.prop('barril', 45.0, L0, 36.0); b.prop('bidon', 45.0, L0, 37.0); b.prop('palet', 45.4, L0, 24.4, H);
  b.prop('caja_madera', 45.4, 0.14, 24.0, 0.2);
  b.prop('abrevadero', 30.0, L0, 19.8, 0.1); b.prop('saco', 33.4, L0, 14.0, 0.6); b.prop('cubo', 34.0, L0, 14.4);
  b.prop('farol', 19.4, L0, 9.0); b.prop('contenedor', 1.0, L0, -6.6, 0); b.prop('cono_trafico', 33.4, L0, -6.6);
  b.prop('gallina', 23.6, L0, 13.0, 2.0); b.prop('gallina', 34.6, L0, 16.6, 0.7); b.prop('perro', 31.2, L0, 21.2, PI);
  b.prop('caja_manzanas', -2.2, L0, 9.6, 0.3); b.prop('cesta_mimbre', -2.6, L0, 13.4); b.prop('banco_jardin', -3.4, L0, 18.0, H);
  // Frutales y árboles
  for (const [x, z] of [[-2, 2], [-3, 7], [1.5, 11], [-3.5, 13], [1, 18], [-3, 23], [-2, 30], [1.5, 37], [25, 52], [44, 50], [63, 20], [63, 34], [63, 6]]) b.tree(x, z);
  for (const [x, z] of [[-4, 42], [8, 52], [16, 52], [63, -4], [22, -5], [40, -5]]) b.tree(x, z, 'pino');
  for (const z of [-3, 1]) { b.hedge(26, z, true); b.hedge(34, z, true); }
  for (const [x, z] of [[24, -6.5], [36, -6.5], [5, 2.5], [19.5, 2.4], [40, 40], [24, 40]]) b.decor('flores', x, 0, z, b.rng() * 6);
  for (const [x, z] of [[-5, 34], [46, 46], [61, 40], [10, 46]]) b.decor('arbusto', x, 0, z, b.rng() * 6);
  for (const [x, z] of [[27.4, -6.0], [32.6, -6.0], [20, 15], [44, 18]]) b.decor('farola', x, 0, z);

  return {
    id: 'granja',
    name: 'Granja',
    desc: 'Casa de campo con azotea, granero con pajar, gallinero, pocilga, huerto con maizal y estanque.',
    dark: false,
    music: 'granja',
    indoor: [5.8, 3.8, 18.2, 14.2],
    outside: { ground: '#8fd27e', hill: '#a3dc8c' },
    sky: { top: '#5fb0f0', bottom: '#fff2d8', fog: '#e4efe0', fogNear: 60, fogFar: 170 },
    sun: { color: '#fff1d6', intensity: 1.6, ambient: 1.12 },
    levels: [L0, L1, L2],
    bounds: { min: [-6, -1, -8], max: [66, 12, 56] },
    spawns: {
      hunter: [[27, 0, -5], [30, 0, -5], [33, 0, -5], [30, 0, -2], [30, 0, 1], [36.5, 0, -2.5], [23.5, 0, -2.5]],
      prop: [[15.4, 0, 8.2], [10, 0, 9.5], [12.5, L1, 10.5], [14, L2, 9], [36, 0, 35.5], [30.5, L1, 28], [53, 0, 7.8], [9, 0, 28],
        [33, 0, 40], [24, 0, 15], [54, 0, 44.5], [19.5, 0, 39]],
    },
    solids: b.solids,
    props: b.props,
    deco: b.deco,
  };
}

// ---------------------------------------------------------------------------
// Lista de mapas (orden de red: solo crece por el final)
// ---------------------------------------------------------------------------
export const MAP_IDS = ['casa', 'super', 'jugueteria', 'colegio', 'oficina', 'barco', 'granja'];
export const MAP_INFO = {
  casa: { name: 'Casa de la abuela', desc: 'Salón, cocina, baño, dormitorio, desván y jardín.', ready: true },
  super: { name: 'Supermercado', desc: 'Pasillos, cajas, almacén con altillo y aparcamiento.', ready: true },
  jugueteria: { name: 'Juguetería de noche', desc: 'Oscuro, con linterna. Altillo, castillo y trastienda.', ready: true },
  colegio: { name: 'Colegio', desc: 'Aulas, gimnasio con balconada, comedor, biblioteca, laboratorio y patio.', ready: true },
  oficina: { name: 'Oficina', desc: 'Sala diáfana en L llena de puestos, recepción, archivo, office y azotea.', ready: true },
  barco: { name: 'Barco de crucero', desc: 'Camarotes, comedor, teatro, piscina, puente de mando y muelle.', ready: true },
  granja: { name: 'Granja', desc: 'Casa de campo, granero con pajar, gallinero, pocilga, huerto y estanque.', ready: true },
};
const BUILDERS = { casa: buildCasa, super: buildSuper, jugueteria: buildJugueteria, colegio: buildColegio, oficina: buildOficina, barco: buildBarco, granja: buildGranja };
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
