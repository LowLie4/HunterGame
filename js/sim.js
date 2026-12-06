// Simulación pura de la partida (la ejecuta el anfitrión y el modo práctica):
// aplica controles, mueve cuerpos, resuelve disparos, granadas y disfraces. Sin Three.js ni DOM.

import { DT, createWorld, createBody, stepBody, bodyBlocked, raycastWorld, rayOBB, rotatedHalf, setRefEnabled, GRAVITY } from './physics.js';
import { getMap, mapColliders, levelAt } from './maps.js';
import { PROPS, propBodySize } from './props.js';
import * as G from './game.js';
import { makeRng } from './rng.js';

const { TEAM, PHASE, EV } = G;

export const HUNTER_BODY = { hx: 0.3, h: 1.72 };
export const EYE = 1.55;
export const USE_RANGE = 4.0;      // distancia máxima para copiar un objeto
export const SPEED = { hunter: 4.9, prop: 4.5 };
export const JUMP = { hunter: 7.0, prop: 6.8, propAir: 6.2 };  // propAir: segundo salto de los objetos

// Botones mantenidos (bits)
export const BTN = { JUMP: 1, FIRE: 2 };
// Acciones de un solo toque (lista de red: solo crece por el final)
export const ACT = { USE: 1, LOCK: 2, ANCHOR: 3, WHISTLE: 4, GRENADE: 5, WEAPON: 6, LOBBY: 7 };

export function emptyCmd() {
  return { mx: 0, mz: 0, yaw: 0, pitch: 0, btn: 0, acts: [] };
}

export function createSim(opts = {}) {
  const map = getMap(opts.mapId || 'casa');
  const world = createWorld(mapColliders(map));
  const game = G.createGame({ practice: opts.practice, rules: opts.rules, seed: opts.seed, mapId: map.id });
  const types = [...new Set(map.props.map((p) => p.t))];
  return {
    map, world, game, types,
    events: game.events,       // eventos compartidos con las reglas
    grenades: [],
    hidden: new Map(),         // índice de objeto escondido -> id del jugador que lo copió
    pendingShow: new Set(),
    time: 0, tick: 0,
    rng: makeRng((opts.seed ?? 777) ^ 0x5bd1e995),
  };
}

export function addPlayer(sim, info) {
  const p = G.addPlayer(sim.game, info);
  p.cmd = p.cmd || emptyCmd();
  return p;
}

// Cambia de mapa conservando jugadores y puntos (sala multijugador entre rondas)
export function changeMap(sim, mapId) {
  const map = getMap(mapId);
  sim.map = map;
  sim.world = createWorld(mapColliders(map));
  sim.walls = null;
  sim.types = [...new Set(map.props.map((p) => p.t))];
  sim.hidden.clear();
  sim.pendingShow.clear();
  sim.grenades.length = 0;
  sim.game.mapId = map.id;
  for (const p of sim.game.players.values()) p.body = null;
}

// Cada 0,25 s: los objetos con un cazador cerca que los «ve» (misma planta y sin paredes ni suelos
// de por medio) suman puntos. Los muebles no tapan: solo cuenta la estructura del mapa.
export const NEAR_EVERY = 15;
function nearHunters(sim) {
  const g = sim.game;
  if (g.phase !== PHASE.HUNT) return;
  if (!sim.walls) sim.walls = createWorld(mapColliders({ ...sim.map, props: [] }));
  const alive = (t) => [...g.players.values()].filter((q) => q.connected && q.alive && q.body && q.team === t);
  const hunters = alive(TEAM.HUNTER);
  if (!hunters.length) return;
  const R = g.rules.nearRadius;
  for (const p of alive(TEAM.PROP)) {
    const lv = levelAt(sim.map, p.body.y);
    let best = Infinity;
    for (const h of hunters) {
      const d = Math.hypot(h.body.x - p.body.x, h.body.z - p.body.z);
      if (d > R || d >= best || levelAt(sim.map, h.body.y) !== lv) continue;
      if (sees(sim.walls, p.body, h.body, d)) best = d;
    }
    if (best <= R) G.nearScore(g, p.id, best, NEAR_EVERY * DT);
  }
}

// ¿Hay línea libre entre dos cuerpos? Se prueba a ras de suelo y a media altura (el objeto puede
// estar debajo de una mesa y el cazador de pie al lado).
function sees(walls, a, b, d) {
  for (const [ya, yb] of [[0.3, 0.3], [Math.min(0.9, a.h * 0.6), 1.4]]) {
    const ox = a.x, oy = a.y + ya, oz = a.z;
    const dx = b.x - ox, dy = b.y + yb - oy, dz = b.z - oz;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.05) return true;
    const hit = raycastWorld(walls, ox, oy, oz, dx / len, dy / len, dz / len, len);
    if (!hit) return true;
  }
  return d < 0.4;
}

// Predicción en el invitado: mueve solo a un jugador con un control, igual que el anfitrión.
// No aplica acciones ni dispara, y los eventos que salgan (doble salto) se descartan.
export function predictMove(sim, p, cmd) {
  if (!p || !p.body || !p.alive || !p.connected) return;
  p.cmd = cmd;
  const live = [...sim.game.players.values()].filter((q) => q.connected && q.alive && q.body);
  const keep = sim.events;
  sim.events = [];
  movePlayer(sim, p, live);
  sim.events = keep;
}

export function removePlayer(sim, id) {
  const p = sim.game.players.get(id);
  if (!p) return;
  releaseSource(sim, p);
  G.removePlayer(sim.game, id);
  p.body = null;
}

// ---------------------------------------------------------------------------
// Rondas
// ---------------------------------------------------------------------------
export function startRound(sim) {
  for (const idx of [...sim.hidden.keys()]) showProp(sim, idx);
  sim.grenades.length = 0;
  if (!G.startRound(sim.game, sim.types)) return false;
  spawnAll(sim);
  return true;
}

export function startPractice(sim, id, team) {
  const p = sim.game.players.get(id);
  releaseSource(sim, p);
  G.startPractice(sim.game, id, team, sim.types);
  spawnPlayer(sim, p, 0);
}

function spawnAll(sim) {
  const counts = { [TEAM.HUNTER]: 0, [TEAM.PROP]: 0 };
  const order = [...sim.game.players.values()].filter((p) => p.connected && p.team !== TEAM.NONE);
  // Barajar el orden de aparición de los escondidos para que no salgan siempre en el mismo sitio
  const offset = Math.floor(sim.rng() * 100);
  for (const p of order) spawnPlayer(sim, p, counts[p.team]++ + (p.team === TEAM.PROP ? offset : 0));
  for (const p of sim.game.players.values()) if (p.team === TEAM.NONE || !p.connected) p.body = null;
}

// Al acabar la ronda: los eliminados reaparecen en su salida y los objetos se despegan del suelo
function freeAll(sim) {
  const counts = { [TEAM.HUNTER]: 0, [TEAM.PROP]: 0 };
  for (const p of sim.game.players.values()) {
    if (!p.connected || p.team === TEAM.NONE) continue;
    p.anchored = false;
    if (p.alive && p.body) continue;
    p.alive = true;
    p.hp = p.maxHp;
    p.deadTime = 0;
    spawnPlayer(sim, p, counts[p.team]++);
  }
}

export function spawnPlayer(sim, p, n = 0) {
  const list = p.team === TEAM.HUNTER ? sim.map.spawns.hunter : sim.map.spawns.prop;
  const [x, y, z] = list[n % list.length];
  if (p.team === TEAM.HUNTER) {
    p.body = createBody(x, y + 0.05, z, HUNTER_BODY.hx, HUNTER_BODY.h);
    p.yaw = 0;
  } else {
    const [hx, h, hz] = propBodySize(p.ptype);
    p.body = createBody(x, y + 0.05, z, hx, h, hz);
    p.yaw = 0;
    p.bodyYaw = 0;
  }
  p.pitch = 0;
}

// ---------------------------------------------------------------------------
// Paso de simulación
// ---------------------------------------------------------------------------
// inputs: Map(id -> cmd). Si un jugador no envía nada se reutiliza su último control.
export function step(sim, inputs) {
  const g = sim.game;
  sim.tick++;
  sim.time += DT;

  for (const p of g.players.values()) {
    const cmd = inputs && inputs.get(p.id);
    if (cmd) {
      // Las acciones se consumen una vez; el resto del control se queda
      const acts = cmd.acts || [];
      p.cmd = { ...cmd, acts: [] };
      for (const a of acts) doAction(sim, p, a);
    }
  }

  // Cuerpos de los vivos como obstáculos para los demás
  const live = [...g.players.values()].filter((p) => p.connected && p.alive && p.body);
  for (const p of live) movePlayer(sim, p, live);
  for (const p of live) if (p.team === TEAM.HUNTER) tryFire(sim, p);
  stepGrenades(sim);
  G.tick(g, DT);
  if (sim.tick % NEAR_EVERY === 0) nearHunters(sim);

  // Objetos originales pendientes de volver a aparecer (cuando nadie los ocupa)
  for (const idx of [...sim.pendingShow]) {
    const pr = sim.map.props[idx];
    const blocked = live.some((p) => p.alive && p.body && Math.abs(p.body.x - pr.x) < 1.2 && Math.abs(p.body.z - pr.z) < 1.2 && Math.abs(p.body.y - pr.y) < 1.5);
    if (!blocked) showProp(sim, idx);
  }

  // Fin de ronda: todos pueden moverse (los eliminados vuelven a aparecer y nadie sigue pegado al suelo)
  if (g.phase === PHASE.END && !g.practice) {
    if (!sim.endFreed) { sim.endFreed = true; freeAll(sim); }
  } else sim.endFreed = false;

  // Práctica: el cazador que se queda sin vida vuelve a aparecer
  if (g.practice) {
    for (const p of g.players.values()) {
      if (p.connected && !p.alive && p.team !== TEAM.NONE && p.deadTime > 3) {
        G.resetForRound(g, p, p.team, sim.types);
        spawnPlayer(sim, p, 0);
        sim.events.push({ e: EV.RESPAWN, id: p.id });
      }
    }
  }
}

function movePlayer(sim, p, live) {
  const g = sim.game, cmd = p.cmd, b = p.body;
  const extra = [];
  for (const o of live) {
    if (o === p || !o.body) continue;
    const ob = o.body;
    if (Math.abs(ob.x - b.x) > 3 || Math.abs(ob.z - b.z) > 3) continue;
    extra.push({ min: [ob.x - ob.hx, ob.y, ob.z - ob.hz], max: [ob.x + ob.hx, ob.y + ob.h, ob.z + ob.hz] });
  }
  p.yaw = cmd.yaw;
  p.pitch = cmd.pitch;
  const can = G.canMove(g, p) && !p.anchored;
  let wx = 0, wz = 0;
  if (can) {
    const s = Math.sin(cmd.yaw), c = Math.cos(cmd.yaw);
    // adelante = (-sin, -cos); derecha = (cos, -sin)
    wx = -s * cmd.mz + c * cmd.mx;
    wz = -c * cmd.mz - s * cmd.mx;
    const l = Math.hypot(wx, wz);
    if (l > 1) { wx /= l; wz /= l; }
  }
  if (p.anchored) { b.vx = 0; b.vz = 0; }
  // Giro del objeto: sigue a la cámara si no está bloqueado
  if (p.team === TEAM.PROP && !p.rotLocked && !p.anchored) turnProp(sim, p, cmd.yaw + Math.PI, extra);
  const isH = p.team === TEAM.HUNTER;
  // Doble salto (solo objetos): hay que soltar y volver a pulsar en el aire
  const jumpBtn = !!(cmd.btn & BTN.JUMP);
  const pressed = jumpBtn && !p.jumpHeld;
  p.jumpHeld = jumpBtn;
  if (b.onGround) p.airJumps = isH ? 0 : (g.rules.propAirJumps ?? 0);
  else if (can && pressed && p.airJumps > 0) {
    p.airJumps--;
    b.vy = JUMP.propAir;
    sim.events.push({ e: EV.AIR_JUMP, id: p.id, pos: [b.x, b.y, b.z] });
  }
  stepBody(sim.world, b, wx, wz, {
    speed: isH ? SPEED.hunter : SPEED.prop,
    jumpV: isH ? JUMP.hunter : JUMP.prop,
    jump: can && (cmd.btn & BTN.JUMP),
    extra,
  });
  // Red de seguridad: si cae fuera del mundo, vuelve a aparecer
  if (b.y < -20) spawnPlayer(sim, p, 0);
}

// Intenta girar el objeto; si al girar choca con algo, se queda como estaba
function turnProp(sim, p, yaw, extra) {
  const b = p.body;
  const [hx0, , hz0] = propBodySize(p.ptype);
  const [nhx, nhz] = rotatedHalf(hx0, hz0, yaw);
  const ohx = b.hx, ohz = b.hz;
  b.hx = nhx; b.hz = nhz;
  if (bodyBlocked(sim.world, b, b.x, b.y, b.z, extra)) { b.hx = ohx; b.hz = ohz; return false; }
  p.bodyYaw = yaw;
  return true;
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------
function doAction(sim, p, a) {
  const g = sim.game;
  const code = typeof a === 'number' ? a : a.a;
  if (code === ACT.LOBBY) { G.voteLobby(g, p.id); return; }   // vale también para muertos y espectadores
  if (!p.alive || !p.body) return;
  switch (code) {
    case ACT.USE: if (p.team === TEAM.PROP) tryDisguise(sim, p, a.target); break;
    case ACT.LOCK:
      if (p.team === TEAM.PROP) { p.rotLocked = !p.rotLocked; sim.events.push({ e: EV.LOCK, id: p.id, v: p.rotLocked ? 1 : 0 }); }
      break;
    case ACT.ANCHOR:
      if (p.team === TEAM.PROP && (p.anchored || p.body.onGround)) {
        p.anchored = !p.anchored;
        sim.events.push({ e: EV.ANCHOR, id: p.id, v: p.anchored ? 1 : 0 });
      }
      break;
    case ACT.WHISTLE: if (p.team === TEAM.PROP) G.whistle(g, p.id, true); break;
    case ACT.GRENADE: if (G.canShoot(g, p) && p.grenades > 0) throwGrenade(sim, p); break;
    case ACT.WEAPON: if (p.team === TEAM.HUNTER) p.weapon = (p.weapon + 1) % G.WEAPONS.length; break;
  }
}

// Comprueba que un objeto del mapa se puede copiar desde donde está el jugador
export function canCopy(sim, p, idx) {
  const pr = sim.map.props[idx];
  if (!pr || sim.hidden.has(idx)) return false;
  const [w, h, d] = PROPS[pr.t].size;
  const b = p.body;
  const dx = pr.x - b.x, dz = pr.z - b.z, dy = (pr.y + h / 2) - (b.y + b.h / 2);
  return Math.hypot(dx, dy, dz) <= USE_RANGE + Math.max(w, d, h) / 2;
}

function tryDisguise(sim, p, idx) {
  const g = sim.game;
  if (typeof idx !== 'number' || !canCopy(sim, p, idx)) return false;
  if (p.cdDisguise > 0) return false;
  const pr = sim.map.props[idx];
  const def = PROPS[pr.t];
  const b = p.body;
  const [hx0, h, hz0] = propBodySize(pr.t);
  const yaw = p.rotLocked || p.anchored ? p.bodyYaw : p.cmd.yaw + Math.PI;
  const [hx, hz] = rotatedHalf(hx0, hz0, yaw);
  // ¿Cabe aquí? Si no, se prueba un poco más arriba y a los lados
  const old = { hx: b.hx, hz: b.hz, h: b.h, x: b.x, y: b.y, z: b.z };
  b.hx = hx; b.hz = hz; b.h = h;
  const tries = [[0, 0, 0], [0, 0.05, 0], [0, 0.25, 0]];
  for (const r of [0.3, 0.6, 1.0]) for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    tries.push([Math.cos(a) * r, 0.05, Math.sin(a) * r]);
  }
  let ok = false;
  for (const [ox, oy, oz] of tries) {
    if (!bodyBlocked(sim.world, b, old.x + ox, old.y + oy, old.z + oz)) {
      b.x = old.x + ox; b.y = old.y + oy; b.z = old.z + oz; ok = true; break;
    }
  }
  if (!ok) {
    Object.assign(b, old);
    sim.events.push({ e: EV.NOFIT, id: p.id });
    return false;
  }
  releaseSource(sim, p);
  const src = def.unique ? idx : -1;
  if (!G.setDisguise(g, p.id, pr.t, pr.tint, src)) { Object.assign(b, old); return false; }
  p.bodyYaw = yaw;
  if (def.unique) hideProp(sim, idx, p.id);
  return true;
}

function hideProp(sim, idx, byId) {
  sim.hidden.set(idx, byId);
  sim.pendingShow.delete(idx);
  setRefEnabled(sim.world, idx, false);
  sim.events.push({ e: EV.HIDE_PROP, i: idx });
}

function showProp(sim, idx) {
  sim.hidden.delete(idx);
  sim.pendingShow.delete(idx);
  setRefEnabled(sim.world, idx, true);
  sim.events.push({ e: EV.SHOW_PROP, i: idx });
}

// El jugador deja de ser la copia de un objeto único: el original vuelve cuando haya sitio
function releaseSource(sim, p) {
  if (!p) return;
  for (const [idx, who] of sim.hidden) if (who === p.id) { sim.hidden.set(idx, null); sim.pendingShow.add(idx); }
}

// ---------------------------------------------------------------------------
// Disparos
// ---------------------------------------------------------------------------
export function aimDir(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}

function tryFire(sim, p) {
  const g = sim.game;
  if (!(p.cmd.btn & BTN.FIRE) || p.cdFire > 0 || !G.canShoot(g, p)) return;
  const w = G.WEAPONS[p.weapon];
  p.cdFire = w.rate;
  G.registerShot(g, p.id);
  // Dispersión leve
  const yaw = p.yaw + (sim.rng() - 0.5) * 2 * w.spread;
  const pitch = p.pitch + (sim.rng() - 0.5) * 2 * w.spread;
  const d = aimDir(yaw, pitch);
  const o = [p.body.x, p.body.y + EYE, p.body.z];
  const hit = castShot(sim, o, d, w.range, p.id);
  const to = hit ? hit.point : [o[0] + d[0] * w.range, o[1] + d[1] * w.range, o[2] + d[2] * w.range];
  let kind = 0;
  if (hit && hit.player) { kind = 3; G.hitPlayer(g, p.id, hit.player.id, w.dmg); }
  else if (hit && hit.ref >= 0) { kind = 2; G.hitDecoy(g, p.id, w.penalty, hit.ref); }
  else if (hit) kind = 1;
  sim.events.push({ e: EV.SHOT, id: p.id, w: p.weapon, o, to, k: kind, n: hit ? hit.normal : null, v: hit && hit.player ? hit.player.id : null });
}

// Rayo contra el mundo y contra los jugadores escondidos vivos
export function castShot(sim, o, d, range, shooterId) {
  const wh = raycastWorld(sim.world, o[0], o[1], o[2], d[0], d[1], d[2], range);
  let best = wh ? { t: wh.t, ref: wh.ref, box: wh.box } : null;
  for (const q of sim.game.players.values()) {
    if (!q.alive || !q.connected || q.team !== TEAM.PROP || !q.body || q.id === shooterId) continue;
    const obb = playerOBB(q);
    const t = rayOBB(o[0], o[1], o[2], d[0], d[1], d[2], obb, best ? best.t : range);
    if (t >= 0 && (!best || t < best.t)) best = { t, player: q, obb };
  }
  if (!best) return null;
  const point = [o[0] + d[0] * best.t, o[1] + d[1] * best.t, o[2] + d[2] * best.t];
  const normal = best.obb ? obbNormal(best.obb, point) : best.box.obb ? obbNormal(best.box.obb, point) : aabbNormal(best.box, point);
  return { ...best, point, normal };
}

export function playerOBB(q) {
  const b = q.body;
  if (q.team === TEAM.PROP) {
    const [hx, h, hz] = propBodySize(q.ptype);
    return { x: b.x, y: b.y + h / 2, z: b.z, hx, hy: h / 2, hz, yaw: q.bodyYaw || 0 };
  }
  return { x: b.x, y: b.y + b.h / 2, z: b.z, hx: b.hx, hy: b.h / 2, hz: b.hz, yaw: 0 };
}

function aabbNormal(box, p) {
  let best = Infinity, n = [0, 1, 0];
  for (let i = 0; i < 3; i++) {
    const dmin = Math.abs(p[i] - box.min[i]), dmax = Math.abs(p[i] - box.max[i]);
    if (dmin < best) { best = dmin; n = [0, 0, 0]; n[i] = -1; }
    if (dmax < best) { best = dmax; n = [0, 0, 0]; n[i] = 1; }
  }
  return n;
}

function obbNormal(obb, p) {
  const c = Math.cos(obb.yaw || 0), s = Math.sin(obb.yaw || 0);
  const rx = p[0] - obb.x, rz = p[2] - obb.z;
  const l = [c * rx - s * rz, p[1] - obb.y, s * rx + c * rz];
  const hh = [obb.hx, obb.hy, obb.hz];
  let best = Infinity, ax = 1, sg = 1;
  for (let i = 0; i < 3; i++) {
    const dd = hh[i] - Math.abs(l[i]);
    if (dd < best) { best = dd; ax = i; sg = Math.sign(l[i]) || 1; }
  }
  const ln = [0, 0, 0]; ln[ax] = sg;
  // de local a mundo (girar +yaw)
  return [c * ln[0] + s * ln[2], ln[1], -s * ln[0] + c * ln[2]];
}

// ---------------------------------------------------------------------------
// Granadas de pintura
// ---------------------------------------------------------------------------
function throwGrenade(sim, p) {
  p.grenades--;
  G.registerShot(sim.game, p.id);
  const d = aimDir(p.yaw, p.pitch);
  const o = [p.body.x + d[0] * 0.4, p.body.y + EYE - 0.1, p.body.z + d[2] * 0.4];
  const sp = G.GRENADE.speed;
  const gr = { id: sim.tick, by: p.id, x: o[0], y: o[1], z: o[2], vx: d[0] * sp, vy: d[1] * sp + 3, vz: d[2] * sp, t: 0 };
  sim.grenades.push(gr);
  sim.events.push({ e: EV.GRENADE, id: p.id, g: gr.id, pos: o, vel: [gr.vx, gr.vy, gr.vz] });
}

function stepGrenades(sim) {
  for (let i = sim.grenades.length - 1; i >= 0; i--) {
    const gr = sim.grenades[i];
    gr.t += DT;
    gr.vy -= GRAVITY * DT;
    const dx = gr.vx * DT, dy = gr.vy * DT, dz = gr.vz * DT;
    const len = Math.hypot(dx, dy, dz);
    let boom = gr.t >= G.GRENADE.fuse;
    if (len > 0 && !boom) {
      const hit = castShot(sim, [gr.x, gr.y, gr.z], [dx / len, dy / len, dz / len], len, gr.by);
      if (hit) {
        gr.x = hit.point[0] - dx / len * 0.05; gr.y = hit.point[1] - dy / len * 0.05; gr.z = hit.point[2] - dz / len * 0.05;
        boom = true;
      }
    }
    if (!boom) { gr.x += dx; gr.y += dy; gr.z += dz; continue; }
    explode(sim, gr);
    sim.grenades.splice(i, 1);
  }
}

function explode(sim, gr) {
  const g = sim.game, R = G.GRENADE.radius;
  const h = g.players.get(gr.by);
  const hitsBefore = h ? h.stats.hits : 0;
  for (const q of g.players.values()) {
    if (!q.alive || !q.connected || q.team !== TEAM.PROP || !q.body) continue;
    const b = q.body;
    // distancia al punto más cercano de su caja
    const cx = Math.max(b.x - b.hx, Math.min(gr.x, b.x + b.hx));
    const cy = Math.max(b.y, Math.min(gr.y, b.y + b.h));
    const cz = Math.max(b.z - b.hz, Math.min(gr.z, b.z + b.hz));
    const dist = Math.hypot(cx - gr.x, cy - gr.y, cz - gr.z);
    if (dist > R) continue;
    G.hitPlayer(g, gr.by, q.id, Math.round(G.GRENADE.dmg * (1 - 0.5 * dist / R)));
  }
  // La granada cuenta como un único disparo: si dio a varios, solo un acierto
  if (h && h.stats.hits - hitsBefore > 1) h.stats.hits = hitsBefore + 1;
  sim.events.push({ e: EV.BOOM, id: gr.by, pos: [gr.x, gr.y, gr.z] });
}
