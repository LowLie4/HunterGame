// Transporte de red. En el juego: Trystero con la estrategia Nostr (WebRTC entre jugadores, sin
// servidor propio; los relés Nostr públicos solo sirven para encontrarse). Para desarrollo hay un
// transporte local entre pestañas del mismo navegador (añade ?red=local a la dirección).
//
// Interfaz común: { send(msg, peerId?), onMessage(fn(msg, peerId)), onPeerJoin(fn(peerId)),
//                   onPeerLeave(fn(peerId)), leave() }
import { APP_ID, isIceFailure } from './protocol.js';

export function netMode() {
  const p = new URLSearchParams(location.search);
  return p.get('red') === 'local' ? 'local' : 'nostr';
}

// turn: lista de servidores TURN (ver protocol.turnServers)
export async function openTransport(code, turn = []) {
  return netMode() === 'local' ? localTransport(code) : trysteroTransport(code, turn);
}

// ---------------------------------------------------------------------------
// Trystero (Nostr)
// ---------------------------------------------------------------------------
async function trysteroTransport(code, turn) {
  // Se carga solo al jugar en línea (es un módulo grande)
  const { joinRoom } = await import('../vendor/trystero.mjs');
  const room = joinRoom({ appId: APP_ID, turnConfig: turn }, 'sala-' + code);
  const act = room.makeAction('m');
  const peerOf = (a) => (typeof a === 'string' ? a : a && a.peerId);
  const errors = [];
  const iceFail = [];
  room.onError?.((e) => {
    errors.push(e);
    console.warn('Red:', e?.error?.message ?? e?.message ?? e);
    if (isIceFailure(e)) iceFail.forEach((f) => f(e));
  });
  return {
    // Avisa cuando alguien encontró la sala pero no se pudo abrir la conexión directa
    onIceFailure(fn) { iceFail.push(fn); },
    iceFailed: () => errors.some(isIceFailure),
    kind: 'nostr',
    send(msg, to) {
      const p = to ? act.send(msg, { target: to }) : act.send(msg);
      if (p && p.catch) p.catch(() => { /* el otro se ha ido: no pasa nada */ });
    },
    onMessage(fn) { act.onMessage((data, ctx) => fn(data, peerOf(ctx))); },
    onPeerJoin(fn) { room.onPeerJoin((a) => fn(peerOf(a))); },
    onPeerLeave(fn) { room.onPeerLeave((a) => fn(peerOf(a))); },
    leave() { try { const r = room.leave(); if (r && r.catch) r.catch(() => {}); } catch { /* ya cerrada */ } },
    errors,
  };
}

// ---------------------------------------------------------------------------
// Local (BroadcastChannel): pestañas del mismo navegador. ?lat=80 añade retraso en ms.
// ---------------------------------------------------------------------------
function localTransport(code) {
  const ch = new BroadcastChannel('escondecosas-' + code);
  const self = 'L' + Math.random().toString(36).slice(2, 10);
  const lat = +new URLSearchParams(location.search).get('lat') || 0;
  const h = { msg: [], join: [], leave: [] };
  const peers = new Map();     // peerId -> último latido (ms)
  let closed = false;
  const post = (o) => { if (!closed) ch.postMessage(o); };
  const deliver = (fn) => (lat ? setTimeout(fn, lat) : fn());

  const seen = (id) => {
    const isNew = !peers.has(id);
    peers.set(id, performance.now());
    if (isNew) h.join.forEach((f) => f(id));
  };
  const gone = (id) => {
    if (!peers.delete(id)) return;
    h.leave.forEach((f) => f(id));
  };
  ch.onmessage = (ev) => {
    const o = ev.data;
    if (!o || o.from === self || (o.to && o.to !== self)) return;
    deliver(() => {
      if (closed) return;
      if (o.t === 'bye') { gone(o.from); return; }
      seen(o.from);
      if (o.t === 'hi') post({ t: 'beat', from: self, to: o.from });
      if (o.t === 'm') { const data = JSON.parse(o.data); h.msg.forEach((f) => f(data, o.from)); }
    });
  };
  post({ t: 'hi', from: self });
  const beat = setInterval(() => {
    post({ t: 'beat', from: self });
    const now = performance.now();
    for (const [id, t] of peers) if (now - t > 5000) gone(id);
  }, 1000);
  const bye = () => post({ t: 'bye', from: self });
  window.addEventListener('pagehide', bye);

  return {
    kind: 'local',
    onIceFailure() { /* en local no hay WebRTC */ },
    iceFailed: () => false,
    send(msg, to) { post({ t: 'm', from: self, to: to || null, data: JSON.stringify(msg) }); },
    onMessage(fn) { h.msg.push(fn); },
    onPeerJoin(fn) { h.join.push(fn); },
    onPeerLeave(fn) { h.leave.push(fn); },
    leave() {
      if (closed) return;
      bye();
      closed = true;
      clearInterval(beat);
      window.removeEventListener('pagehide', bye);
      ch.close();
    },
  };
}
