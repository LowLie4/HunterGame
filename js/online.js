// Sala multijugador: lógica del anfitrión y de los invitados sobre un transporte cualquiera
// (Trystero en el juego, uno de memoria en los tests). Sin Three.js ni DOM.
//
// - El ANFITRIÓN manda: simula la partida a 60 Hz con los controles de todos, decide impactos,
//   puntos y fin de ronda, y envía instantáneas compactas a 20 Hz con los eventos ocurridos.
// - Los INVITADOS solo envían sus controles y dibujan lo que reciben: a los demás jugadores los
//   interpolan un poco en el pasado y a sí mismos se predicen (y se corrigen al llegar la instantánea).
//
// Transporte: { send(msg, peerId?), onMessage(fn(msg, peerId)), onPeerJoin(fn(peerId)),
//               onPeerLeave(fn(peerId)), leave() }

import * as S from './sim.js';
import { PHASE, EV } from './game.js';
import * as G from './game.js';
import { setRefEnabled } from './physics.js';
import * as P from './protocol.js';

const { MSG } = P;

// ===========================================================================
// Anfitrión
// ===========================================================================
export class HostRoom {
  constructor({ transport, code, profile, mapId = 'casa', huntTime, seed }) {
    this.t = transport;
    this.code = code;
    this.sim = S.createSim({ mapId, seed: seed ?? ((Math.random() * 1e9) | 0) });
    if (huntTime) this.sim.game.rules.huntTime = huntTime;
    this.localId = profile.id;
    this.peers = new Map();      // peerId -> id de jugador
    this.queues = new Map();     // id de jugador -> cola de controles
    this.chatLog = new Map();    // id -> tiempos de los últimos mensajes (antispam)
    this.nextNid = 0;
    this.seq = 0;
    this.ticks = 0;
    this.outEvents = [];
    this.rosterSig = '';
    this.roomSig = '';
    this.closed = false;
    this.onChat = null;          // (id, texto, frase) => void
    this.banned = new Set();     // ids base vetados en esta sala
    const me = S.addPlayer(this.sim, profile);
    me.nid = this.nextNid++;
    this.sim.events.length = 0;

    this.t.onMessage((m, peer) => this._onMessage(m, peer));
    this.t.onPeerLeave((peer) => this._onLeave(peer));
  }

  get room() {
    return { code: this.code, mapId: this.sim.map.id, huntTime: this.sim.game.rules.huntTime, host: this.localId };
  }

  _onMessage(m, peer) {
    if (this.closed || !Array.isArray(m)) return;
    switch (m[0]) {
      case MSG.HELLO: this._hello(m[1] || {}, peer); break;
      case MSG.CMD: {
        const id = this.peers.get(peer);
        const cq = id && this.queues.get(id);
        if (cq && Array.isArray(m[1])) P.queueCmds(cq, m[1].slice(0, 30).map(P.decodeCmd));
        break;
      }
      case MSG.CHAT: {
        const id = this.peers.get(peer);
        if (id) this.chat(m[2], m[3], id);
        break;
      }
    }
  }

  _hello(h, peer) {
    if (h.proto !== P.PROTO) { this.t.send([MSG.REJECT, 'version'], peer); return; }
    if (this.banned.has(P.baseId(h.id || ''))) { this.t.send([MSG.REJECT, 'banned'], peer); return; }
    const g = this.sim.game;
    // ¿Ya estaba dentro con otro canal? (se reconecta antes de que el anfitrión note la salida)
    if (this.peers.has(peer)) return;
    const connected = [...g.players.values()].filter((p) => p.connected).length;
    let id = String(h.id || '').slice(0, 40) || 'j' + Math.random().toString(36).slice(2, 8);
    const old = g.players.get(id);
    if (!old && connected >= P.MAX_PLAYERS) { this.t.send([MSG.REJECT, 'full'], peer); return; }
    // Mismo id en uso por otro jugador conectado (p. ej. dos pestañas del mismo navegador): id nuevo
    if (old && old.connected) id = id + '~' + Math.random().toString(36).slice(2, 6);
    const p = S.addPlayer(this.sim, { id, name: P.cleanName(h.name), color: Math.abs(h.color | 0) % P.COLOR_COUNT, hat: Math.abs(h.hat | 0) % P.HAT_COUNT });
    if (p.nid === undefined) p.nid = this.nextNid++;
    this.peers.set(peer, id);
    this.queues.set(id, P.makeCmdQueue());
    this.t.send([MSG.WELCOME, { proto: P.PROTO, id, room: this.room }], peer);
    this.t.send(P.encodeRoster(g, this.localId), peer);
    this.rosterSig = '';   // que se reenvíe a todos en el siguiente tick
  }

  _onLeave(peer) {
    const id = this.peers.get(peer);
    if (!id) return;
    this.peers.delete(peer);
    this.queues.delete(id);
    S.removePlayer(this.sim, id);
  }

  // Echa a un invitado de la sala. Con ban = true queda vetado y no puede volver a entrar;
  // si no, puede volver con el mismo código. Devuelve si se ha echado a alguien.
  kick(id, ban = false) {
    if (id === this.localId) return false;
    const peer = [...this.peers].find(([, pid]) => pid === id)?.[0];
    if (ban) this.banned.add(P.baseId(id));
    if (peer === undefined) return ban;
    this.t.send([MSG.KICK, ban ? 'ban' : 'kick'], peer);
    this._onLeave(peer);
    this.rosterSig = '';
    return true;
  }

  unbanAll() { this.banned.clear(); }

  // Un paso de 60 Hz. Devuelve los eventos del paso para el propio anfitrión.
  tick(localCmd) {
    const sim = this.sim;
    const inputs = new Map();
    if (localCmd) inputs.set(this.localId, localCmd);
    for (const [id, cq] of this.queues) {
      const c = P.nextCmd(cq);
      if (c) inputs.set(id, c);
    }
    S.step(sim, inputs);
    const evs = sim.events.splice(0);
    this.outEvents.push(...evs);
    this.ticks++;
    this._syncMeta();
    if (this.ticks % P.SNAP_EVERY === 0) this._sendSnapshot();
    return evs;
  }

  _sendSnapshot() {
    const acks = new Map();
    for (const [id, cq] of this.queues) acks.set(id, cq.ack);
    this.t.send(P.encodeSnapshot(this.sim, ++this.seq, this.outEvents, acks));
    this.outEvents = [];
  }

  _syncMeta() {
    const g = this.sim.game;
    const roster = P.encodeRoster(g, this.localId);
    const sig = JSON.stringify(roster);
    if (sig !== this.rosterSig) { this.rosterSig = sig; this.t.send(roster); }
    const room = JSON.stringify(this.room);
    if (room !== this.roomSig) { this.roomSig = room; this.t.send([MSG.ROOM, this.room]); }
  }

  // El anfitrión pulsa «Ir a la sala»: todos vuelven ya. Devuelve los eventos para el propio anfitrión.
  voteLobbyNow() {
    G.voteLobby(this.sim.game, this.localId, true);
    const evs = this.sim.events.splice(0);
    this.outEvents.push(...evs);
    this._sendSnapshot();
    return evs;
  }

  get connectedCount() {
    return [...this.sim.game.players.values()].filter((p) => p.connected).length;
  }

  canStart() {
    return this.sim.game.phase === PHASE.LOBBY && this.connectedCount >= 2;
  }

  startRound() {
    if (!this.canStart()) return false;
    for (const cq of this.queues.values()) cq.list.length = 0;
    return S.startRound(this.sim);
  }

  setMap(mapId) {
    if (this.sim.game.phase !== PHASE.LOBBY || mapId === this.sim.map.id) return false;
    S.changeMap(this.sim, mapId);
    return true;
  }

  setHuntTime(s) {
    if (this.sim.game.phase !== PHASE.LOBBY) return;
    this.sim.game.rules.huntTime = s;
  }

  // Chat: lo escribe el anfitrión (id = el suyo) o llega de un invitado
  chat(text, phrase, id = this.localId) {
    const t = P.cleanChat(text);
    const ph = Number.isInteger(phrase) && phrase >= 0 && phrase < P.PHRASES.length ? phrase : -1;
    if (!t && ph < 0) return;
    const now = Date.now();
    const log = (this.chatLog.get(id) || []).filter((x) => now - x < 5000);
    if (log.length >= 5) return;  // antispam: 5 mensajes cada 5 s
    log.push(now);
    this.chatLog.set(id, log);
    this.t.send([MSG.CHAT, id, t, ph]);
    if (this.onChat) this.onChat(id, t, ph);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try { this.t.send([MSG.CLOSE]); } catch { /* da igual */ }
    setTimeout(() => this.t.leave(), 300);
  }
}

// ===========================================================================
// Invitado
// ===========================================================================
export class GuestRoom {
  constructor({ transport, code, profile }) {
    this.t = transport;
    this.code = code;
    this.profile = profile;
    this.sim = null;
    this.localId = null;
    this.hostPeer = null;
    this.room = null;
    this.byNid = new Map();
    this.buffers = new Map();    // id -> estados recibidos para interpolar
    this.pending = [];           // controles enviados aún sin confirmar
    this.out = [];
    this.seq = 0;
    this.clock = 0;
    this.clockInit = false;
    this.lastSnapSeq = 0;
    this.lastHeard = 0;          // segundos desde el último mensaje del anfitrión
    this.hidden = new Set();
    this.inbox = [];             // eventos para dibujar y sonar
    this.corr = { x: 0, y: 0, z: 0 };
    this.closed = false;
    this.onRoom = null;          // (room, mapaCambiado) => void
    this.onRoster = null;
    this.onChat = null;
    this.onClose = null;         // (motivo) => void
    this._welcome = null;
  }

  // Busca al anfitrión y espera su bienvenida
  connect(timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const hello = [MSG.HELLO, { proto: P.PROTO, id: this.profile.id, name: this.profile.name, color: this.profile.color, hat: this.profile.hat }];
      let done = false;
      const timer = setTimeout(() => { if (!done) { done = true; reject(new Error('timeout')); } }, timeoutMs);
      this._welcome = { resolve: (v) => { if (!done) { done = true; clearTimeout(timer); resolve(v); } }, reject: (e) => { if (!done) { done = true; clearTimeout(timer); reject(e); } } };
      this.t.onPeerJoin((peer) => { if (!this.hostPeer) this.t.send(hello, peer); });
      this.t.onPeerLeave((peer) => { if (peer === this.hostPeer) this._close('host'); });
      this.t.onMessage((m, peer) => this._onMessage(m, peer));
      // Por si los demás ya estaban en la sala antes de registrar onPeerJoin
      this.t.send(hello);
    });
  }

  _onMessage(m, peer) {
    if (this.closed || !Array.isArray(m)) return;
    if (this.hostPeer && peer !== this.hostPeer) return;   // solo se escucha al anfitrión
    switch (m[0]) {
      case MSG.WELCOME: {
        if (this.hostPeer) return;
        const w = m[1] || {};
        if (w.proto !== P.PROTO) { this._welcome?.reject(new Error('version')); return; }
        this.hostPeer = peer;
        this.localId = String(w.id);
        this.room = w.room;
        this.sim = S.createSim({ mapId: w.room.mapId });
        this.lastHeard = 0;
        this._welcome?.resolve(this.room);
        break;
      }
      case MSG.REJECT: if (!this.hostPeer) this._welcome?.reject(new Error(String(m[1]))); break;
      case MSG.ROSTER: if (this.sim) this._roster(P.decodeRoster(m)); break;
      case MSG.ROOM: if (this.sim && m[1]) this._room(m[1]); break;
      case MSG.SNAP: if (this.sim) this._snapshot(P.decodeSnapshot(m)); break;
      case MSG.CHAT: if (this.onChat) this.onChat(String(m[1]), P.cleanChat(m[2]), m[3] | 0); break;
      case MSG.CLOSE: this._close('closed'); break;
      case MSG.KICK: this._close(m[1] === 'ban' ? 'banned' : 'kicked'); break;
    }
    this.lastHeard = 0;
  }

  _room(room) {
    const changed = room.mapId !== this.sim.map.id;
    this.room = room;
    if (changed) {
      S.changeMap(this.sim, room.mapId);
      this.hidden.clear();
      this.buffers.clear();
    }
    if (this.onRoom) this.onRoom(room, changed);
  }

  _roster(rows) {
    if (!rows) return;
    const g = this.sim.game;
    for (const r of rows) {
      let p = g.players.get(r.id);
      if (!p) p = S.addPlayer(this.sim, { id: r.id, name: r.name, color: r.color, hat: r.hat });
      p.nid = r.nid; p.name = r.name; p.color = r.color; p.hat = r.hat;
      p.connected = r.connected; p.total = r.total; p.isHost = r.host; p.lobbyVote = r.lobbyVote;
      if (!p.connected) { p.body = null; p.alive = false; }
      this.byNid.set(r.nid, p);
    }
    this.sim.events.length = 0;
    if (this.onRoster) this.onRoster();
  }

  _snapshot(s) {
    if (!s || s.seq <= this.lastSnapSeq) return;
    this.lastSnapSeq = s.seq;
    const sim = this.sim, g = sim.game;
    g.phase = s.phase; g.timer = s.timer; g.round = s.round; g.winner = s.winner;
    sim.tick = s.tick;
    // Reloj para interpolar a los demás
    if (!this.clockInit || Math.abs(this.clock - s.tick) > 30) { this.clock = s.tick; this.clockInit = true; }
    else this.clock += (s.tick - this.clock) * 0.1;

    // Objetos del mapa escondidos (alguien los ha copiado)
    const nowHidden = new Set(s.hidden);
    for (const i of nowHidden) if (!this.hidden.has(i)) { setRefEnabled(sim.world, i, false); this.inbox.push({ e: EV.HIDE_PROP, i }); }
    for (const i of this.hidden) if (!nowHidden.has(i)) { setRefEnabled(sim.world, i, true); this.inbox.push({ e: EV.SHOW_PROP, i }); }
    this.hidden = nowHidden;
    sim.hidden.clear();
    for (const i of nowHidden) sim.hidden.set(i, null);

    const seen = new Set();
    for (const row of s.players) {
      const p = this.byNid.get(row.nid);
      if (!p) continue;
      seen.add(p);
      if (p.id === this.localId) this._reconcile(p, row);
      else {
        P.applyPlayerState(p, row, true);
        let buf = this.buffers.get(p.id);
        if (!buf) this.buffers.set(p.id, buf = []);
        if (row.body) buf.push({ tick: s.tick, x: row.x, y: row.y, z: row.z, yaw: row.yaw, pitch: row.pitch, bodyYaw: row.bodyYaw, speed: Math.hypot(row.vx, row.vz) });
        else buf.length = 0;
        while (buf.length > 24) buf.shift();
      }
    }
    for (const p of g.players.values()) if (!seen.has(p)) p.body = null;

    for (const e of s.events) {
      if (e.e === EV.HIDE_PROP || e.e === EV.SHOW_PROP) continue;  // ya se ve por la lista de escondidos
      if (e.e === EV.ROUND_END && Array.isArray(e.table)) { g.lastRoundTable = e.table; g.lastReveal = Array.isArray(e.reveal) ? e.reveal : []; }
      this.inbox.push(e);
    }
  }

  // El propio jugador: estado del anfitrión + controles aún sin confirmar
  _reconcile(p, row) {
    const before = p.body ? { x: p.body.x, y: p.body.y, z: p.body.z } : null;
    const hadBody = !!p.body, wasType = p.ptype, wasTeam = p.team;
    P.applyPlayerState(p, row, false);
    p.connected = true;
    if (!row.body) { p.body = null; this.pending.length = 0; return; }
    P.setBodyFrom(p, row);
    while (this.pending.length && this.pending[0].seq <= row.ack) this.pending.shift();
    for (const c of this.pending) S.predictMove(this.sim, p, c.cmd);
    // Suavizar la corrección (si es pequeña) para que no dé tirones
    if (before && hadBody && wasType === p.ptype && wasTeam === p.team) {
      const dx = before.x - p.body.x, dy = before.y - p.body.y, dz = before.z - p.body.z;
      if (Math.hypot(dx, dy, dz) < 1.5) { this.corr.x += dx; this.corr.y += dy; this.corr.z += dz; }
      else this.corr.x = this.corr.y = this.corr.z = 0;
    } else this.corr.x = this.corr.y = this.corr.z = 0;
  }

  get me() { return this.sim && this.sim.game.players.get(this.localId); }

  // Un paso de 60 Hz del invitado: envía el control y predice el propio movimiento
  tick(cmd) {
    if (this.closed || !this.sim) return;
    this.seq++;
    this.out.push(P.encodeCmd(this.seq, cmd));
    const me = this.me;
    if (me && me.body && me.alive) {
      const c = { ...cmd, acts: [] };
      this.pending.push({ seq: this.seq, cmd: c });
      if (this.pending.length > 180) this.pending.shift();
      S.predictMove(this.sim, me, c);
    }
    if (this.out.length >= P.CMD_EVERY || (cmd.acts && cmd.acts.length)) {
      this.t.send([MSG.CMD, this.out], this.hostPeer);
      this.out = [];
    }
  }

  // Cada fotograma: reloj, temporizador visible y desconexión
  frame(dt) {
    if (this.closed || !this.sim) return;
    this.clock += dt * 60;
    const g = this.sim.game;
    if (P.phaseIsPlaying(g.phase) || g.phase === PHASE.END) g.timer = Math.max(0, g.timer - dt);
    const k = Math.exp(-dt * 12);
    this.corr.x *= k; this.corr.y *= k; this.corr.z *= k;
    this.lastHeard += dt;
    if (this.lastHeard > 12) this._close('lost');
  }

  takeEvents() { return this.inbox.splice(0); }

  // Posición para dibujar a otro jugador (interpolada en el pasado)
  sample(id) {
    const buf = this.buffers.get(id);
    return buf ? P.sampleBuffer(buf, this.clock - P.INTERP_TICKS) : null;
  }

  chat(text, phrase = -1) {
    if (!this.hostPeer) return;
    this.t.send([MSG.CHAT, null, P.cleanChat(text), phrase], this.hostPeer);
  }

  _close(reason) {
    if (this.closed) return;
    this.closed = true;
    try { this.t.leave(); } catch { /* da igual */ }
    if (this.onClose) this.onClose(reason);
  }

  leave() {
    this.onClose = null;
    this._close('left');
  }
}

export const CLOSE_TEXT = {
  host: 'El anfitrión se ha ido y la sala se ha cerrado.',
  closed: 'El anfitrión ha cerrado la sala.',
  lost: 'Se ha perdido la conexión con el anfitrión.',
  kicked: 'El anfitrión te ha echado de la sala. Puedes volver a entrar con el mismo código.',
  banned: 'El anfitrión te ha vetado en esta sala: no puedes volver a entrar.',
  left: '',
};
