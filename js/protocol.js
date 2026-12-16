// Protocolo de red PURO (sin Three.js ni DOM): códigos de sala, mensajes, instantáneas compactas,
// controles y chat. Lo usan el anfitrión y los invitados; se puede probar desde Node.
//
// REGLA: todas las listas que viajan por la red (MSG, SNAP_FIELDS, ROSTER_FIELDS, CMD_FIELDS,
// PHRASES…) SOLO CRECEN POR EL FINAL. Nunca reordenar ni borrar: para retirar algo se marca obsoleto.

import { PHASE, TEAM } from './game.js';
import { propBodySize } from './props.js';
import { rotatedHalf } from './physics.js';

export const PROTO = 1;            // versión del protocolo (si no coincide, no se entra)
export const APP_ID = 'escondecosas-v1';
export const MAX_PLAYERS = 12;
export const SNAP_EVERY = 3;       // ticks de 60 Hz entre instantáneas → 20 Hz
export const CMD_EVERY = 2;        // los invitados envían sus controles a 30 Hz (2 ticks por mensaje)
export const INTERP_TICKS = 7;     // los demás se dibujan ~115 ms en el pasado para interpolar
export const MAX_CHAT = 120;
// Cuántos colores y sombreros hay (deben coincidir con PLAYER_COLORS y HATS de models.js)
export const COLOR_COUNT = 10;
export const HAT_COUNT = 8;

// Tipos de mensaje
export const MSG = {
  HELLO: 0,     // invitado → anfitrión: { proto, id, name, color, hat }
  WELCOME: 1,   // anfitrión → invitado: { proto, id, room }
  REJECT: 2,    // anfitrión → invitado: motivo
  ROSTER: 3,    // anfitrión → todos: lista de jugadores
  ROOM: 4,      // anfitrión → todos: mapa y ajustes de la sala
  SNAP: 5,      // anfitrión → todos: instantánea + eventos
  CMD: 6,       // invitado → anfitrión: controles
  CHAT: 7,      // chat y frases rápidas (los invitados lo mandan al anfitrión y él lo reparte)
  CLOSE: 8,     // anfitrión → todos: la sala se cierra
  KICK: 9,      // anfitrión → un invitado: le echa ('kick': puede volver; 'ban': vetado en esta sala)
};

export const REJECT_REASONS = {
  version: 'Tu versión del juego no coincide con la del anfitrión. Recarga la página.',
  full: 'La sala está llena.',
  banned: 'El anfitrión te ha vetado en esta sala: no puedes volver a entrar.',
};

// Identificador base de un jugador (sin el sufijo «~xxxx» de una segunda pestaña): sirve para los vetos
export const baseId = (id) => String(id).split('~')[0];

// Frases rápidas (teclas 1–9)
export const PHRASES = ['¡Hola!', '¡Buena suerte!', '¡Por aquí!', '¡Te encontré!', '¡Jajaja!', '¡Casi!', '¡Bien jugado!', '¿Dónde estáis?', '¡Corre!'];

// ---------------------------------------------------------------------------
// Códigos de sala: 5 letras, sin I ni O (y sin números, así no hay 0 ni 1)
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Servidores TURN (repetidor para cuando dos ordenadores no pueden hablar directamente:
// routers estrictos, redes de empresa o de móvil). No es un servidor nuestro: es un servicio público
// o el que configure el jugador en Ajustes. Solo se usa si la conexión directa falla.
// ---------------------------------------------------------------------------
export const DEFAULT_TURN = [
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
];

// custom: { url, user, pass } de los ajustes. url admite varias direcciones separadas por comas o espacios.
// Devuelve la lista para Trystero (turnConfig): primero la del jugador y después la pública.
export function turnServers(custom, withDefault = true) {
  const out = [];
  const urls = String(custom?.url || '').split(/[\s,;]+/).map((u) => u.trim()).filter((u) => /^turns?:[^\s]+$/i.test(u));
  if (urls.length) {
    const e = { urls };
    if (custom.user) e.username = String(custom.user).trim();
    if (custom.pass) e.credential = String(custom.pass);
    out.push(e);
  }
  if (withDefault) out.push(...DEFAULT_TURN);
  return out;
}

// ¿Es un error de Trystero de «no se pudo conectar tras intercambiar SDP» (falta un TURN que funcione)?
export function isIceFailure(err) {
  const t = String(err?.error?.message ?? err?.error ?? err?.message ?? err ?? '');
  return /after exchanging SDP|turnConfig|ICE/i.test(t);
}

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LEN = 5;

export function makeRoomCode(rng = Math.random) {
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) s += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  return s;
}

// Limpia lo que escribe el usuario (minúsculas, espacios, guiones). Devuelve null si no es válido.
export function normalizeCode(text) {
  if (typeof text !== 'string') return null;
  const s = text.toUpperCase().replace(/[\s\-_.]/g, '');
  if (s.length !== CODE_LEN) return null;
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null;
  return s;
}

// ---------------------------------------------------------------------------
// Cuantización
// ---------------------------------------------------------------------------
const q = (v, k) => Math.round((v || 0) * k);
const POS = 100, VEL = 100, ANG = 1000, HP = 10;

function wrapAngle(a) {
  a = a % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ---------------------------------------------------------------------------
// Instantánea
// ---------------------------------------------------------------------------
// Campos de cada jugador en la instantánea (solo crece por el final)
export const SNAP_FIELDS = [
  'nid', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch', 'bodyYaw', 'team', 'alive', 'hp', 'maxHp',
  'ptype', 'tint', 'weapon', 'grenades', 'flags', 'airJumps', 'ack', 'score', 'found',
];
const F = Object.fromEntries(SNAP_FIELDS.map((k, i) => [k, i]));

export const FLAG = { BODY: 1, ON_GROUND: 2, JUMP_HELD: 4, ROT_LOCKED: 8, ANCHORED: 16 };

// Datos de la partida (anfitrión) → mensaje compacto
// acks: Map(id -> último control aplicado de ese jugador)
export function encodeSnapshot(sim, seq, events = [], acks = null) {
  const g = sim.game;
  const players = [];
  for (const p of g.players.values()) {
    if (!p.connected || p.nid === undefined) continue;
    const b = p.body;
    const flags = (b ? FLAG.BODY : 0) | (b && b.onGround ? FLAG.ON_GROUND : 0) | (p.jumpHeld ? FLAG.JUMP_HELD : 0) |
      (p.rotLocked ? FLAG.ROT_LOCKED : 0) | (p.anchored ? FLAG.ANCHORED : 0);
    const row = new Array(SNAP_FIELDS.length);
    row[F.nid] = p.nid;
    row[F.x] = b ? q(b.x, POS) : 0; row[F.y] = b ? q(b.y, POS) : 0; row[F.z] = b ? q(b.z, POS) : 0;
    row[F.vx] = b ? q(b.vx, VEL) : 0; row[F.vy] = b ? q(b.vy, VEL) : 0; row[F.vz] = b ? q(b.vz, VEL) : 0;
    row[F.yaw] = q(wrapAngle(p.yaw || 0), ANG); row[F.pitch] = q(p.pitch, ANG); row[F.bodyYaw] = q(wrapAngle(p.bodyYaw || 0), ANG);
    row[F.team] = p.team; row[F.alive] = p.alive ? 1 : 0;
    row[F.hp] = q(p.hp, HP); row[F.maxHp] = q(p.maxHp, HP);
    row[F.ptype] = p.ptype; row[F.tint] = p.tint || 0; row[F.weapon] = p.weapon || 0; row[F.grenades] = p.grenades || 0;
    row[F.flags] = flags; row[F.airJumps] = p.airJumps || 0;
    row[F.ack] = acks ? (acks.get(p.id) ?? 0) : 0;
    row[F.score] = p.stats ? p.stats.score : 0; row[F.found] = p.stats ? p.stats.found : 0;
    players.push(row);
  }
  const hidden = [...sim.hidden.keys()].sort((a, b) => a - b);
  const timer = isFinite(g.timer) ? q(g.timer, 10) : -1;
  return [MSG.SNAP, seq, sim.tick, g.phase, timer, g.round, g.winner, players, hidden, cleanEvents(events)];
}

// Los eventos van tal cual, pero sin valores que JSON no sabe guardar (Infinity, NaN)
function cleanEvents(events) {
  return events.map((e) => {
    let out = e;
    for (const k in e) {
      const v = e[k];
      if (typeof v === 'number' && !isFinite(v)) { if (out === e) out = { ...e }; out[k] = -1; }
    }
    return out;
  });
}

export function decodeSnapshot(m) {
  if (!Array.isArray(m) || m[0] !== MSG.SNAP) return null;
  const [, seq, tick, phase, timer, round, winner, rows, hidden, events] = m;
  const players = [];
  for (const r of rows || []) {
    if (!Array.isArray(r)) continue;
    const get = (k, d = 0) => (F[k] < r.length && typeof r[F[k]] === 'number' ? r[F[k]] : d);
    const flags = get('flags');
    players.push({
      nid: get('nid', -1),
      body: !!(flags & FLAG.BODY),
      x: get('x') / POS, y: get('y') / POS, z: get('z') / POS,
      vx: get('vx') / VEL, vy: get('vy') / VEL, vz: get('vz') / VEL,
      yaw: get('yaw') / ANG, pitch: get('pitch') / ANG, bodyYaw: get('bodyYaw') / ANG,
      team: get('team'), alive: !!get('alive'), hp: get('hp') / HP, maxHp: get('maxHp') / HP,
      ptype: get('ptype', -1), tint: get('tint'), weapon: get('weapon'), grenades: get('grenades'),
      onGround: !!(flags & FLAG.ON_GROUND), jumpHeld: !!(flags & FLAG.JUMP_HELD),
      rotLocked: !!(flags & FLAG.ROT_LOCKED), anchored: !!(flags & FLAG.ANCHORED),
      airJumps: get('airJumps'), ack: get('ack'), score: get('score'), found: get('found'),
    });
  }
  return {
    seq, tick, phase, timer: timer < 0 ? Infinity : timer / 10, round, winner,
    players, hidden: Array.isArray(hidden) ? hidden : [], events: Array.isArray(events) ? events : [],
  };
}

// Tamaño de la caja de colisión según equipo, disfraz y giro (igual que en sim.js)
export function bodyShape(team, ptype, bodyYaw) {
  if (team === TEAM.PROP && ptype >= 0) {
    const [hx0, h, hz0] = propBodySize(ptype);
    const [hx, hz] = rotatedHalf(hx0, hz0, bodyYaw || 0);
    return { hx, h, hz };
  }
  return { hx: 0.3, h: 1.72, hz: 0.3 };
}

// Aplica una fila decodificada a un jugador. Si `withBody` es falso solo se copia el estado
// (vida, equipo, disfraz…) y la posición la gestiona quien llama (predicción o interpolación).
export function applyPlayerState(p, s, withBody = true) {
  p.team = s.team; p.alive = s.alive; p.hp = s.hp; p.maxHp = s.maxHp;
  p.ptype = s.ptype; p.tint = s.tint; p.weapon = s.weapon; p.grenades = s.grenades;
  p.rotLocked = s.rotLocked; p.anchored = s.anchored;
  p.yaw = s.yaw; p.pitch = s.pitch;
  p.netScore = s.score; p.netFound = s.found;
  if (!s.body) { p.body = null; return; }
  if (!withBody && p.body) return;
  setBodyFrom(p, s);
}

export function setBodyFrom(p, s) {
  const shape = bodyShape(s.team, s.ptype, s.bodyYaw);
  if (!p.body) p.body = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hx: 0.3, h: 1.72, hz: 0.3, onGround: false };
  const b = p.body;
  b.x = s.x; b.y = s.y; b.z = s.z; b.vx = s.vx; b.vy = s.vy; b.vz = s.vz;
  b.hx = shape.hx; b.hz = shape.hz; b.h = shape.h; b.onGround = s.onGround;
  p.bodyYaw = s.bodyYaw; p.jumpHeld = s.jumpHeld; p.airJumps = s.airJumps;
}

// ---------------------------------------------------------------------------
// Lista de jugadores (cambia poco: entradas, salidas, puntos al acabar la ronda)
// ---------------------------------------------------------------------------
export const ROSTER_FIELDS = ['nid', 'id', 'name', 'color', 'hat', 'connected', 'total', 'host', 'lobbyVote'];

export function encodeRoster(game, hostId) {
  const rows = [];
  for (const p of game.players.values()) {
    if (p.nid === undefined) continue;
    rows.push([p.nid, p.id, p.name, p.color, p.hat, p.connected ? 1 : 0, p.total, p.id === hostId ? 1 : 0, p.lobbyVote ? 1 : 0]);
  }
  return [MSG.ROSTER, rows];
}

export function decodeRoster(m) {
  if (!Array.isArray(m) || m[0] !== MSG.ROSTER || !Array.isArray(m[1])) return null;
  return m[1].filter(Array.isArray).map((r) => ({
    nid: r[0], id: String(r[1]), name: cleanName(r[2]), color: r[3] | 0, hat: r[4] | 0,
    connected: !!r[5], total: +r[6] || 0, host: !!r[7], lobbyVote: !!r[8],
  }));
}

export function cleanName(s) {
  const t = String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
  return t || 'Jugador';
}

// ---------------------------------------------------------------------------
// Controles (invitado → anfitrión)
// ---------------------------------------------------------------------------
// Cada control: [seq, mx, mz, yaw, pitch, btn, acts]; acts: código o [código, objetivo]
export function encodeCmd(seq, c) {
  const acts = (c.acts || []).map((a) => (typeof a === 'number' ? a : [a.a, a.target ?? -1]));
  return [seq, q(c.mx, 100), q(c.mz, 100), q(c.yaw, ANG), q(c.pitch, ANG), c.btn | 0, acts];
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Decodifica y valida (lo que llega de la red no es de fiar)
export function decodeCmd(r) {
  if (!Array.isArray(r) || r.length < 6) return null;
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
  const acts = [];
  if (Array.isArray(r[6])) {
    for (const a of r[6].slice(0, 8)) {
      if (typeof a === 'number') acts.push(a | 0);
      else if (Array.isArray(a)) acts.push({ a: num(a[0]) | 0, target: num(a[1]) | 0 });
    }
  }
  return {
    seq: num(r[0]) | 0,
    cmd: {
      mx: clamp(num(r[1]) / 100, -1, 1), mz: clamp(num(r[2]) / 100, -1, 1),
      yaw: num(r[3]) / ANG, pitch: clamp(num(r[4]) / ANG, -1.6, 1.6),
      btn: num(r[5]) & 3, acts,
    },
  };
}

// Cola de controles de un invitado en el anfitrión: se aplica uno por tick.
// Si se acumulan (tirones de red) se tiran los más viejos, pero sus acciones no se pierden.
export function makeCmdQueue() {
  return { list: [], lastSeq: 0, ack: 0, last: null };
}

export function queueCmds(cq, decoded) {
  for (const d of decoded) {
    if (!d || d.seq <= cq.lastSeq) continue;
    cq.lastSeq = d.seq;
    cq.list.push(d);
  }
}

export function nextCmd(cq, maxQueue = 4) {
  if (cq.list.length > maxQueue) {
    const drop = cq.list.splice(0, cq.list.length - 2);
    const acts = drop.flatMap((d) => d.cmd.acts);
    cq.list[0].cmd.acts = acts.concat(cq.list[0].cmd.acts);
  }
  const d = cq.list.shift();
  if (!d) return null;
  cq.ack = d.seq;
  cq.last = d.cmd;
  return d.cmd;
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------
export function cleanChat(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_CHAT);
}

// ---------------------------------------------------------------------------
// Interpolación de los demás jugadores (invitado)
// ---------------------------------------------------------------------------
export function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// buf: [{ tick, x, y, z, yaw, pitch, bodyYaw }] ordenado por tick. Devuelve el estado en `t`.
export function sampleBuffer(buf, t) {
  if (!buf.length) return null;
  if (t <= buf[0].tick) return buf[0];
  const last = buf[buf.length - 1];
  if (t >= last.tick) return last;
  for (let i = buf.length - 1; i > 0; i--) {
    const a = buf[i - 1], b = buf[i];
    if (t >= a.tick) {
      const k = (t - a.tick) / Math.max(1e-6, b.tick - a.tick);
      // Un salto grande (reaparición) no se interpola
      if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 4) return k < 0.5 ? a : b;
      return {
        tick: t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k,
        yaw: lerpAngle(a.yaw, b.yaw, k), pitch: a.pitch + (b.pitch - a.pitch) * k, bodyYaw: lerpAngle(a.bodyYaw, b.bodyYaw, k),
        speed: b.speed,
      };
    }
  }
  return last;
}

export function phaseIsPlaying(phase) {
  return phase === PHASE.HIDE || phase === PHASE.HUNT;
}
