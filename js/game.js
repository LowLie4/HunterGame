// Reglas puras del juego: equipos, rondas, vida, impactos, silbidos, radar y puntos.
// Sin Three.js ni DOM. Las posiciones las pone sim.js en player.body (opcional aquí).

import { PROPS, WHISTLES } from './props.js';
import { makeRng } from './rng.js';

export const TEAM = { NONE: 0, HUNTER: 1, PROP: 2 };
export const PHASE = { LOBBY: 0, HIDE: 1, HUNT: 2, END: 3 };
export const PHASE_NAMES = ['Sala', 'Esconderse', 'Caza', 'Fin de ronda'];

// Códigos de evento (lista de red: SOLO CRECE POR EL FINAL)
export const EV = {
  PHASE: 0, SHOT: 1, HIT: 2, KILL: 3, DECOY: 4, HUNTER_DOWN: 5, WHISTLE: 6, DISGUISE: 7, NOFIT: 8,
  GRENADE: 9, BOOM: 10, RADAR: 11, ROUND_END: 12, HIDE_PROP: 13, SHOW_PROP: 14, JOIN: 15, LEAVE: 16,
  LOCK: 17, ANCHOR: 18, RESPAWN: 19, AIR_JUMP: 20,
};

export const RULES = {
  propAirJumps: 1,        // saltos extra en el aire de los objetos (doble salto)
  hideTime: 30,
  huntTime: 210,          // 3,5 min por defecto (configurable de 3 a 4 min)
  endTime: 20,            // segundos de la tabla de fin de ronda antes de la siguiente
  hunterHp: 100,
  whistleEvery: 30,       // silbido obligatorio
  whistleCooldown: 5,     // los silbidos manuales dan puntos como mucho una vez cada 5 s
  whistleGap: 0.12,       // silbar a mano no tiene espera (solo 0,12 s para no saturar el sonido)
  radarWindow: 60,        // último minuto
  radarEvery: 20,
  radarJitter: 7,         // metros de error de la marca del radar (la zona roja se dibuja con este radio)
  disguiseCooldown: 0.8,
  grenadesPerRound: 1,
  scoreKill: 100,
  scoreHunterWin: 50,
  scoreAccuracy: 50,      // × precisión
  scorePerSecond: 1,
  scoreWhistle: 8,
  scorePropWin: 50,
  nearRadius: 8,          // un objeto con un cazador a menos de 8 m (misma planta, sin paredes) suma puntos…
  nearScore: 4,           // …hasta 4 por segundo cuanto más cerca (así el cazador ve subir el marcador: «caliente»)
};

// Armas (lista de red: solo crece por el final)
export const WEAPONS = [
  { id: 'agua', name: 'Pistola de agua', rate: 0.1, dmg: 10, spread: 0.016, range: 16, penalty: 2 },
  { id: 'pintura', name: 'Lanzabolas de pintura', rate: 0.38, dmg: 22, spread: 0.028, range: 45, penalty: 6 },
];
export const GRENADE = { radius: 3.2, dmg: 95, fuse: 1.8, speed: 13 };

// Cazadores por número de jugadores: aprox. 1 por cada 2-3 objetos
export function hunterCount(n) {
  if (n < 2) return n >= 1 ? 1 : 0;
  return Math.max(1, Math.min(n - 1, Math.round(n / 3.5)));
}

export function createGame(opts = {}) {
  return {
    phase: PHASE.LOBBY,
    timer: 0,
    round: 0,
    practice: !!opts.practice,
    rules: { ...RULES, ...(opts.rules || {}) },
    players: new Map(),
    order: 0,
    events: [],
    rng: makeRng(opts.seed ?? 12345),
    winner: TEAM.NONE,
    radarTimer: 0,
    lastRoundTable: [],
    mapId: opts.mapId || 'casa',
  };
}

function emit(g, e) { g.events.push(e); }

function freshStats() {
  return { found: 0, shots: 0, hits: 0, whistles: 0, survived: 0, score: 0, near: 0, nearAcc: 0 };
}

export function addPlayer(g, info) {
  let p = g.players.get(info.id);
  if (p) {
    // Vuelve a entrar con el mismo id: recupera sus puntos y espera a la siguiente ronda
    p.connected = true;
    Object.assign(p, pick(info, ['name', 'color', 'hat']));
    emit(g, { e: EV.JOIN, id: p.id, back: 1 });
    return p;
  }
  p = {
    id: info.id, name: info.name || 'Jugador', color: info.color ?? 0, hat: info.hat ?? 0,
    joinOrder: g.order++, connected: true,
    team: TEAM.NONE, alive: false, hp: 0, maxHp: 0,
    ptype: -1, tint: 0, src: -1, rotLocked: false, anchored: false,
    weapon: 0, grenades: 0, cdFire: 0, cdDisguise: 0, cdWhistle: 0, cdWhistleGap: 0, whistleTimer: 0, lobbyVote: false,
    deadTime: 0, stats: freshStats(), total: 0, hunterTurns: 0, lastHunter: -1,
    body: null,
  };
  g.players.set(p.id, p);
  emit(g, { e: EV.JOIN, id: p.id });
  return p;
}

function pick(o, keys) {
  const r = {};
  for (const k of keys) if (o[k] !== undefined) r[k] = o[k];
  return r;
}

export function removePlayer(g, id) {
  const p = g.players.get(id);
  if (!p) return;
  p.connected = false;
  p.alive = false;
  emit(g, { e: EV.LEAVE, id });
  checkEnd(g);
}

export const connectedPlayers = (g) => [...g.players.values()].filter((p) => p.connected);
export const alivePlayers = (g, team) => [...g.players.values()].filter((p) => p.connected && p.alive && p.team === team);

// Elige cazadores: primero quien menos veces lo ha sido, luego quien hace más que no lo es
export function pickHunters(players, k) {
  return players.slice().sort((a, b) =>
    (a.hunterTurns - b.hunterTurns) || (a.lastHunter - b.lastHunter) || (a.joinOrder - b.joinOrder)
  ).slice(0, k);
}

// Tipos de objeto con los que empiezan los escondidos (pequeños y comunes del mapa)
export function startPropType(g, mapPropTypes) {
  const small = mapPropTypes.filter((t) => { const [w, h, d] = PROPS[t].size; return w * h * d < 0.05 && h > 0.08; });
  const list = small.length ? small : mapPropTypes;
  return list[Math.floor(g.rng() * list.length)];
}

// Prepara a un jugador para la ronda según su equipo
export function resetForRound(g, p, team, mapPropTypes) {
  p.team = team;
  p.alive = true;
  p.stats = freshStats();
  p.cdFire = 0; p.cdDisguise = 0; p.cdWhistle = 0; p.cdWhistleGap = 0; p.deadTime = 0;
  p.rotLocked = false; p.anchored = false; p.src = -1;
  if (team === TEAM.HUNTER) {
    p.hp = p.maxHp = g.rules.hunterHp;
    p.ptype = -1;
    p.grenades = g.rules.grenadesPerRound;
  } else {
    p.ptype = startPropType(g, mapPropTypes);
    p.tint = 0;
    p.hp = p.maxHp = PROPS[p.ptype].hp;
    p.grenades = 0;
    // Primer silbido obligatorio a un tiempo algo distinto para cada uno
    p.whistleTimer = g.rules.whistleEvery + g.rng() * 4;
  }
}

export function startRound(g, mapPropTypes) {
  const list = connectedPlayers(g);
  if (list.length < 1) return false;
  g.round++;
  const k = hunterCount(list.length);
  const hunters = new Set(pickHunters(list, k).map((p) => p.id));
  for (const p of g.players.values()) {
    if (!p.connected) { p.team = TEAM.NONE; p.alive = false; continue; }
    const isH = hunters.has(p.id);
    resetForRound(g, p, isH ? TEAM.HUNTER : TEAM.PROP, mapPropTypes);
    if (isH) { p.hunterTurns++; p.lastHunter = g.round; }
  }
  g.winner = TEAM.NONE;
  setPhase(g, PHASE.HIDE, g.rules.hideTime);
  g.radarTimer = 0;
  return true;
}

// Modo práctica: un solo jugador elige equipo y juega sin reloj
export function startPractice(g, id, team, mapPropTypes) {
  const p = g.players.get(id);
  g.round = Math.max(1, g.round);
  resetForRound(g, p, team, mapPropTypes);
  g.winner = TEAM.NONE;
  setPhase(g, PHASE.HUNT, Infinity);
}

export function setPhase(g, phase, time) {
  if (phase === PHASE.END) for (const p of g.players.values()) p.lobbyVote = false;
  g.phase = phase;
  g.timer = time;
  emit(g, { e: EV.PHASE, phase, time });
}

// Los cazadores no pueden moverse ni ver mientras los objetos se esconden
export function canMove(g, p) {
  if (!p.alive || !p.connected) return false;
  return !(p.team === TEAM.HUNTER && g.phase === PHASE.HIDE);
}

export function canShoot(g, p) {
  return p.alive && p.team === TEAM.HUNTER && (g.phase === PHASE.HUNT);
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------
export function setDisguise(g, id, type, tint = 0, src = -1) {
  const p = g.players.get(id);
  if (!p || !p.alive || p.team !== TEAM.PROP) return false;
  if (g.phase !== PHASE.HIDE && g.phase !== PHASE.HUNT) return false;
  if (p.cdDisguise > 0 || !PROPS[type]) return false;
  // Se conserva el porcentaje de vida: cambiar de objeto no cura
  const frac = p.maxHp > 0 ? p.hp / p.maxHp : 1;
  p.ptype = type;
  p.tint = tint;
  p.src = src;
  p.maxHp = PROPS[type].hp;
  p.hp = Math.max(1, Math.round(p.maxHp * frac));
  p.cdDisguise = g.rules.disguiseCooldown;
  emit(g, { e: EV.DISGUISE, id, t: type, tint, src });
  return true;
}

export function whistle(g, id, manual) {
  const p = g.players.get(id);
  if (!p || !p.alive || p.team !== TEAM.PROP) return false;
  if (manual) {
    // Se puede silbar sin parar; los puntos solo cuentan si han pasado 5 s desde el último que puntuó
    if (p.cdWhistleGap > 0) return false;
    p.cdWhistleGap = g.rules.whistleGap;
    if (p.cdWhistle <= 0 && g.phase === PHASE.HUNT) {
      p.cdWhistle = g.rules.whistleCooldown;
      p.stats.whistles++;
      p.stats.score += g.rules.scoreWhistle;
    }
  }
  const s = Math.floor(g.rng() * WHISTLES.length);
  const b = p.body;
  emit(g, { e: EV.WHISTLE, id, s, m: manual ? 1 : 0, pos: b ? [b.x, b.y + 0.3, b.z] : null });
  return true;
}

export function registerShot(g, hunterId) {
  const h = g.players.get(hunterId);
  if (h) h.stats.shots++;
}

// Un cazador acierta a un jugador escondido
export function hitPlayer(g, hunterId, victimId, dmg) {
  const h = g.players.get(hunterId), v = g.players.get(victimId);
  if (!h || !v || !v.alive || v.team !== TEAM.PROP) return false;
  h.stats.hits++;
  v.hp = Math.max(0, v.hp - dmg);
  emit(g, { e: EV.HIT, id: victimId, by: hunterId, hp: v.hp });
  if (v.hp <= 0) kill(g, hunterId, victimId);
  return true;
}

function kill(g, hunterId, victimId) {
  const h = g.players.get(hunterId), v = g.players.get(victimId);
  v.alive = false;
  v.deadTime = 0;
  if (h) { h.stats.found++; h.stats.score += g.rules.scoreKill; }
  emit(g, { e: EV.KILL, id: victimId, by: hunterId });
  checkEnd(g);
}

// Un cazador dispara a un objeto que NO es un jugador: pierde vida
export function hitDecoy(g, hunterId, penalty, ref = -1) {
  const h = g.players.get(hunterId);
  if (!h || !h.alive || h.team !== TEAM.HUNTER) return false;
  h.hp = Math.max(0, h.hp - penalty);
  emit(g, { e: EV.DECOY, id: hunterId, hp: h.hp, ref });
  if (h.hp <= 0) {
    h.alive = false;
    h.deadTime = 0;
    emit(g, { e: EV.HUNTER_DOWN, id: hunterId });
    checkEnd(g);
  }
  return true;
}

// ---------------------------------------------------------------------------
// Paso de reglas
// ---------------------------------------------------------------------------
export function tick(g, dt) {
  for (const p of g.players.values()) {
    if (p.cdFire > 0) p.cdFire -= dt;
    if (p.cdDisguise > 0) p.cdDisguise -= dt;
    if (p.cdWhistle > 0) p.cdWhistle -= dt;
    if (p.cdWhistleGap > 0) p.cdWhistleGap -= dt;
    if (!p.alive) p.deadTime += dt;
  }
  if (g.phase === PHASE.LOBBY) return;
  g.timer -= dt;

  if (g.phase === PHASE.HUNT) {
    for (const p of g.players.values()) {
      if (!p.connected || !p.alive || p.team !== TEAM.PROP) continue;
      p.stats.survived += dt;
      p.whistleTimer -= dt;
      if (p.whistleTimer <= 0) {
        p.whistleTimer += g.rules.whistleEvery;
        whistle(g, p.id, false);
      }
    }
    // Radar del último minuto
    if (!g.practice && g.timer <= g.rules.radarWindow) {
      g.radarTimer -= dt;
      if (g.radarTimer <= 0) {
        g.radarTimer = g.rules.radarEvery;
        radar(g);
      }
    }
  }

  if (g.timer <= 0) {
    if (g.phase === PHASE.HIDE) setPhase(g, PHASE.HUNT, g.rules.huntTime);
    else if (g.phase === PHASE.HUNT) endRound(g, alivePlayers(g, TEAM.PROP).length > 0 ? TEAM.PROP : TEAM.HUNTER);
    else if (g.phase === PHASE.END) setPhase(g, PHASE.LOBBY, 0);
  }
}

function radar(g) {
  const pts = [];
  for (const p of alivePlayers(g, TEAM.PROP)) {
    if (!p.body) continue;
    // Punto al azar repartido por igual en todo el círculo (si no, el centro delataría al objeto)
    const a = g.rng() * Math.PI * 2, r = Math.sqrt(g.rng()) * g.rules.radarJitter;
    pts.push([p.body.x + Math.cos(a) * r, p.body.y, p.body.z + Math.sin(a) * r]);
  }
  emit(g, { e: EV.RADAR, pts });
}

// Comprueba si la ronda ha terminado antes de tiempo
export function checkEnd(g) {
  if (g.practice || g.phase !== PHASE.HUNT && g.phase !== PHASE.HIDE) return;
  const props = alivePlayers(g, TEAM.PROP).length;
  const hunters = alivePlayers(g, TEAM.HUNTER).length;
  const anyProps = [...g.players.values()].some((p) => p.connected && p.team === TEAM.PROP);
  const anyHunters = [...g.players.values()].some((p) => p.connected && p.team === TEAM.HUNTER);
  if (props === 0 && anyHunters) endRound(g, TEAM.HUNTER);
  else if (props === 0 && !anyHunters) endRound(g, TEAM.NONE);
  else if (hunters === 0 && g.phase === PHASE.HUNT) endRound(g, TEAM.PROP);
  else if (!anyProps || !anyHunters) endRound(g, anyProps ? TEAM.PROP : TEAM.HUNTER);
}

export function endRound(g, winner) {
  if (g.phase === PHASE.END) return;
  g.winner = winner;
  const table = [];
  for (const p of g.players.values()) {
    if (p.team === TEAM.NONE) continue;
    const s = p.stats;
    if (p.team === TEAM.PROP) {
      s.score += Math.floor(s.survived) * g.rules.scorePerSecond;
      if (p.alive && p.connected) s.score += g.rules.scorePropWin;
    } else {
      const acc = s.shots > 0 ? s.hits / s.shots : 0;
      s.score += Math.round(acc * g.rules.scoreAccuracy);
      if (winner === TEAM.HUNTER) s.score += g.rules.scoreHunterWin;
    }
    p.total += s.score;
    table.push(roundRow(p));
  }
  table.sort((a, b) => b.score - a.score);
  g.lastRoundTable = table;
  g.lastReveal = revealSpots(g);
  setPhase(g, PHASE.END, g.rules.endTime);
  emit(g, { e: EV.ROUND_END, winner, table, reveal: g.lastReveal });
}

// Puntos por aguantar con un cazador cerca. dist: distancia al cazador más cercano que lo ve
// (misma planta y sin paredes de por medio; eso lo decide sim.js). Devuelve los puntos sumados.
export function nearScore(g, id, dist, dt) {
  const p = g.players.get(id);
  if (!p || g.phase !== PHASE.HUNT || !p.alive || p.team !== TEAM.PROP) return 0;
  const r = g.rules.nearRadius;
  if (!(dist <= r)) return 0;
  p.stats.near += dt;
  p.stats.nearAcc += g.rules.nearScore * Math.max(0.25, 1 - dist / r) * dt;
  const whole = Math.floor(p.stats.nearAcc);
  p.stats.nearAcc -= whole;
  p.stats.score += whole;
  return whole;
}

// En la tabla de fin de ronda: un jugador pide volver ya a la sala. Si lo pide el anfitrión
// (force) o ya lo han pedido todos los conectados, se vuelve sin esperar a que acabe la cuenta.
export function voteLobby(g, id, force = false) {
  if (g.phase !== PHASE.END) return false;
  const p = g.players.get(id);
  if (!p) return false;
  p.lobbyVote = true;
  if (force || lobbyVotes(g).ready >= lobbyVotes(g).total) setPhase(g, PHASE.LOBBY, 0);
  return true;
}

// Cuántos conectados han pedido volver a la sala
export function lobbyVotes(g) {
  const on = [...g.players.values()].filter((p) => p.connected);
  return { ready: on.filter((p) => p.lobbyVote).length, total: on.length };
}

// Dónde estaba cada objeto al acabar la ronda (los que aguantaron y dónde encontraron a los demás).
// [id, x, y, z, aguantó (1/0)] con dos decimales: viaja en el evento de fin de ronda.
export function revealSpots(g) {
  const out = [];
  const r2 = (v) => Math.round(v * 100) / 100;
  for (const p of g.players.values()) {
    if (p.team !== TEAM.PROP || !p.connected || !p.body) continue;
    out.push([p.id, r2(p.body.x), r2(p.body.y), r2(p.body.z), p.alive ? 1 : 0]);
  }
  return out;
}

export function accuracy(s) {
  return s.shots > 0 ? Math.round((s.hits / s.shots) * 100) : 0;
}

export function roundRow(p) {
  const s = p.stats;
  return {
    id: p.id, name: p.name, team: p.team, alive: p.alive,
    found: s.found, survived: Math.floor(s.survived), whistles: s.whistles,
    accuracy: accuracy(s), shots: s.shots, score: s.score, total: p.total,
  };
}

// Tabla acumulada de todas las rondas
export function totalsTable(g) {
  return [...g.players.values()]
    .map((p) => ({ id: p.id, name: p.name, total: p.total, connected: p.connected, team: p.team, alive: p.alive }))
    .sort((a, b) => b.total - a.total);
}
