import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/protocol.js';
import * as S from '../js/sim.js';
import { TEAM, PHASE } from '../js/game.js';
import { makeRng } from '../js/rng.js';

const viaRed = (m) => JSON.parse(JSON.stringify(m));

test('códigos de sala: 5 letras sin I, O, 0 ni 1', () => {
  const rng = makeRng(5);
  for (let i = 0; i < 500; i++) {
    const c = P.makeRoomCode(rng);
    assert.match(c, /^[A-Z]{5}$/);
    assert.ok(!/[IO01]/.test(c), c);
  }
  assert.ok(!P.CODE_ALPHABET.includes('I') && !P.CODE_ALPHABET.includes('O'));
});

test('el código escrito a mano se limpia y se valida', () => {
  assert.equal(P.normalizeCode(' abc-de '), 'ABCDE');
  assert.equal(P.normalizeCode('ab cd e'), 'ABCDE');
  assert.equal(P.normalizeCode('ABCD'), null);
  assert.equal(P.normalizeCode('ABCDEF'), null);
  assert.equal(P.normalizeCode('ABCDO'), null);
  assert.equal(P.normalizeCode('ABC1E'), null);
  assert.equal(P.normalizeCode(null), null);
});

function partida() {
  const sim = S.createSim({ mapId: 'casa', seed: 3 });
  for (const [i, id] of ['a', 'b', 'c'].entries()) {
    const p = S.addPlayer(sim, { id, name: id.toUpperCase(), color: i });
    p.nid = i;
  }
  S.startRound(sim);
  for (let i = 0; i < 30; i++) S.step(sim, new Map([['a', { mx: 0.5, mz: 1, yaw: 0.3, pitch: 0.1, btn: 0, acts: [] }]]));
  return sim;
}

test('la instantánea va y vuelve por la red sin perder el estado', () => {
  const sim = partida();
  const m = viaRed(P.encodeSnapshot(sim, 7, [{ e: 0, phase: 1, time: Infinity }], new Map([['b', 42]])));
  const s = P.decodeSnapshot(m);
  assert.equal(s.seq, 7);
  assert.equal(s.tick, sim.tick);
  assert.equal(s.phase, sim.game.phase);
  assert.ok(Math.abs(s.timer - sim.game.timer) < 0.06);
  assert.equal(s.players.length, 3);
  for (const row of s.players) {
    const p = [...sim.game.players.values()].find((q) => q.nid === row.nid);
    assert.ok(Math.abs(row.x - p.body.x) <= 0.005 && Math.abs(row.y - p.body.y) <= 0.005 && Math.abs(row.z - p.body.z) <= 0.005);
    assert.equal(row.team, p.team);
    assert.equal(row.ptype, p.ptype);
    assert.equal(row.alive, p.alive);
    assert.ok(Math.abs(row.hp - p.hp) < 0.06);
    if (p.id === 'b') assert.equal(row.ack, 42);
  }
  // Infinity no sobrevive a JSON: se manda como -1
  assert.equal(s.events[0].time, -1);
});

test('instantáneas de otra versión: campos de más se ignoran y los que faltan valen 0', () => {
  const sim = partida();
  const m = viaRed(P.encodeSnapshot(sim, 1));
  m[7][0].push(999, 998);                          // versión futura con más campos
  m[7][1] = m[7][1].slice(0, 12);                  // versión vieja con menos campos
  const s = P.decodeSnapshot(m);
  assert.equal(s.players.length, 3);
  assert.equal(s.players[1].grenades, 0);
  assert.equal(s.players[1].ptype, -1);
  assert.ok(typeof s.players[0].x === 'number');
});

test('las listas de red solo crecen por el final', () => {
  // Si alguien reordena o borra, estos índices cambian y se rompe la compatibilidad
  assert.deepEqual(P.SNAP_FIELDS.slice(0, 23), ['nid', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch', 'bodyYaw', 'team', 'alive', 'hp', 'maxHp',
    'ptype', 'tint', 'weapon', 'grenades', 'flags', 'airJumps', 'ack', 'score', 'found']);
  assert.deepEqual(Object.values(P.MSG).slice(0, 9), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(P.MSG.SNAP, 5);
  assert.equal(P.MSG.CMD, 6);
  assert.deepEqual(P.ROSTER_FIELDS.slice(0, 8), ['nid', 'id', 'name', 'color', 'hat', 'connected', 'total', 'host']);
});

test('los controles se validan: valores raros se recortan', () => {
  const enc = viaRed(P.encodeCmd(5, { mx: 0.7, mz: -1, yaw: 2.5, pitch: 0.3, btn: 3, acts: [4, { a: 1, target: 17 }] }));
  const d = P.decodeCmd(enc);
  assert.equal(d.seq, 5);
  assert.ok(Math.abs(d.cmd.mx - 0.7) < 0.01 && d.cmd.mz === -1);
  assert.ok(Math.abs(d.cmd.yaw - 2.5) < 0.001);
  assert.deepEqual(d.cmd.acts, [4, { a: 1, target: 17 }]);
  const malo = P.decodeCmd([1, 9999, -9999, 'x', 99999, 255, [[1, 'y'], 'z']]);
  assert.equal(malo.cmd.mx, 1);
  assert.equal(malo.cmd.mz, -1);
  assert.equal(malo.cmd.yaw, 0);
  assert.ok(malo.cmd.pitch <= 1.6);
  assert.equal(malo.cmd.btn, 3);
  assert.deepEqual(malo.cmd.acts, [{ a: 1, target: 0 }]);
  assert.equal(P.decodeCmd('basura'), null);
});

test('cola de controles: uno por tick, sin repetidos y sin perder acciones al recortar', () => {
  const cq = P.makeCmdQueue();
  const mk = (seq, acts = []) => ({ seq, cmd: { mx: 0, mz: 1, yaw: 0, pitch: 0, btn: 0, acts } });
  P.queueCmds(cq, [mk(1), mk(2, [4]), mk(2), mk(3)]);
  assert.equal(cq.list.length, 3);
  assert.ok(P.nextCmd(cq));
  assert.equal(cq.ack, 1);
  P.queueCmds(cq, [mk(4), mk(5), mk(6, [2]), mk(7)]);
  const c = P.nextCmd(cq);       // había 6: se tiran los viejos pero sus acciones pasan al siguiente
  assert.deepEqual(c.acts, [4, 2]);
  assert.equal(cq.ack, 6);
  assert.ok(P.nextCmd(cq));
  assert.equal(P.nextCmd(cq), null);
  assert.equal(cq.ack, 7);
});

test('la lista de jugadores limpia los nombres', () => {
  const sim = partida();
  sim.game.players.get('a').name = '<b>Hola</b>\u0007';
  const r = P.decodeRoster(viaRed(P.encodeRoster(sim.game, 'a')));
  assert.equal(r.length, 3);
  assert.equal(r[0].name, 'bHola/b');
  assert.equal(r[0].host, true);
  assert.equal(r[1].host, false);
});

test('el chat se recorta y no deja caracteres de control', () => {
  assert.equal(P.cleanChat('  hola\nqué tal  '), 'hola qué tal');
  assert.equal(P.cleanChat('x'.repeat(500)).length, P.MAX_CHAT);
  assert.equal(P.cleanChat(42), '');
});

test('interpolación: entre dos estados, ángulos por el camino corto y sin interpolar teletransportes', () => {
  const buf = [
    { tick: 0, x: 0, y: 0, z: 0, yaw: 3.0, pitch: 0, bodyYaw: 0 },
    { tick: 3, x: 3, y: 0, z: 0, yaw: -3.0, pitch: 0, bodyYaw: 0 },
    { tick: 6, x: 30, y: 0, z: 0, yaw: -3.0, pitch: 0, bodyYaw: 0 },
  ];
  const a = P.sampleBuffer(buf, 1.5);
  assert.ok(Math.abs(a.x - 1.5) < 1e-9);
  assert.ok(Math.abs(Math.abs(a.yaw) - Math.PI) < 0.01, `yaw ${a.yaw}`);
  assert.equal(P.sampleBuffer(buf, 4).x, 3);
  assert.equal(P.sampleBuffer(buf, 5.5).x, 30);
  assert.equal(P.sampleBuffer(buf, 99).x, 30);
  assert.equal(P.sampleBuffer(buf, -5).x, 0);
});

test('la caja de colisión se reconstruye igual que en la simulación', () => {
  const sim = partida();
  for (const p of sim.game.players.values()) {
    const s = P.bodyShape(p.team, p.ptype, p.bodyYaw);
    assert.ok(Math.abs(s.hx - p.body.hx) < 1e-9 && Math.abs(s.hz - p.body.hz) < 1e-9 && Math.abs(s.h - p.body.h) < 1e-9, p.team === TEAM.HUNTER ? 'cazador' : 'objeto');
  }
  assert.equal(sim.game.phase, PHASE.HIDE);
});

test('servidores TURN: el del jugador primero, el público después y direcciones inválidas fuera', async () => {
  const { turnServers, DEFAULT_TURN, isIceFailure } = await import('../js/protocol.js');
  assert.deepEqual(turnServers(undefined), DEFAULT_TURN);
  assert.deepEqual(turnServers({ url: '' }, false), []);
  assert.deepEqual(turnServers({ url: 'http://malo.com' }, false), []);
  const l = turnServers({ url: ' turn:a.ejemplo:3478, turns:a.ejemplo:443?transport=tcp ; nada', user: ' ana ', pass: 'x y' });
  assert.deepEqual(l[0], { urls: ['turn:a.ejemplo:3478', 'turns:a.ejemplo:443?transport=tcp'], username: 'ana', credential: 'x y' });
  assert.equal(l.length, 1 + DEFAULT_TURN.length);
  for (const e of DEFAULT_TURN) for (const u of e.urls) assert.match(u, /^turns?:/);
  assert.ok(isIceFailure({ error: 'Trystero: could not connect to peer abc after exchanging SDP; configure TURN via turnConfig or rtcConfig.iceServers' }));
  assert.ok(isIceFailure(new Error('could not connect to peer x after exchanging SDP')));
  assert.equal(isIceFailure({ error: 'relay socket closed' }), false);
});
