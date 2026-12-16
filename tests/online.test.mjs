import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HostRoom, GuestRoom } from '../js/online.js';
import { TEAM, PHASE, EV } from '../js/game.js';
import { emptyCmd, ACT } from '../js/sim.js';

// Red de pruebas en memoria: los mensajes pasan por JSON (como en la red de verdad)
// y se entregan cuando el test llama a flush(), con el retraso (en vueltas) que se quiera.
function makeHub() {
  const nodes = new Map();
  let queue = [];
  let n = 0;
  const hub = {
    delay: 0,
    join() {
      const id = 'p' + (++n);
      const h = { msg: [], join: [], leave: [] };
      const node = {
        id, h,
        send(m, to) {
          const data = JSON.stringify(m);
          const targets = to ? [to] : [...nodes.keys()].filter((k) => k !== id);
          for (const t of targets) queue.push({ from: id, to: t, data, wait: hub.delay });
        },
        onMessage(fn) { h.msg.push(fn); },
        onPeerJoin(fn) { h.join.push(fn); },
        onPeerLeave(fn) { h.leave.push(fn); },
        leave() { hub.drop(id); },
      };
      for (const [oid, o] of nodes) { o.h.join.forEach((f) => f(id)); }
      nodes.set(id, node);
      return node;
    },
    drop(id) {
      if (!nodes.delete(id)) return;
      queue = queue.filter((q) => q.to !== id && q.from !== id);
      for (const o of nodes.values()) o.h.leave.forEach((f) => f(id));
    },
    flush() {
      const now = queue;
      queue = [];
      for (const q of now) {
        if (q.wait > 0) { q.wait--; queue.push(q); continue; }
        const node = nodes.get(q.to);
        if (node) node.h.msg.forEach((f) => f(JSON.parse(q.data), q.from));
      }
    },
  };
  return hub;
}

const perfil = (id, name) => ({ id, name, color: 1, hat: 0 });

async function sala(nGuests = 2, delay = 0) {
  const hub = makeHub();
  hub.delay = delay;
  const host = new HostRoom({ transport: hub.join(), code: 'ABCDE', profile: perfil('anfi', 'Anfitriona'), seed: 9 });
  const guests = [];
  for (let i = 0; i < nGuests; i++) {
    const g = new GuestRoom({ transport: hub.join(), code: 'ABCDE', profile: perfil('inv' + i, 'Invitado ' + i) });
    const p = g.connect(2000);
    for (let k = 0; k < 10 + delay * 2; k++) hub.flush();
    await p;
    guests.push(g);
  }
  // un par de ticks para que lleguen lista y sala
  for (let k = 0; k < 3; k++) { host.tick(emptyCmd()); hub.flush(); }
  return { hub, host, guests };
}

// Avanza n ticks: anfitrión e invitados a la vez
function correr(s, n, cmds = {}) {
  for (let i = 0; i < n; i++) {
    for (const g of s.guests) if (!g.closed) g.tick(cmds[g.localId] ? { ...cmds[g.localId] } : emptyCmd());
    s.host.tick(cmds[s.host.localId] || emptyCmd());
    s.hub.flush();
    for (const g of s.guests) g.frame(1 / 60);
  }
}

test('crear sala y unirse: todos se ven con su nombre', async () => {
  const s = await sala(2);
  assert.equal(s.host.connectedCount, 3);
  for (const g of s.guests) {
    assert.equal(g.room.code, 'ABCDE');
    assert.equal(g.room.mapId, 'casa');
    const nombres = [...g.sim.game.players.values()].map((p) => p.name).sort();
    assert.deepEqual(nombres, ['Anfitriona', 'Invitado 0', 'Invitado 1']);
    assert.ok(g.sim.game.players.get('anfi').isHost);
  }
});

test('la ronda empieza en el anfitrión y los invitados la ven', async () => {
  const s = await sala(2);
  assert.ok(s.host.canStart());
  assert.ok(s.host.startRound());
  correr(s, 6);
  for (const g of s.guests) {
    assert.equal(g.sim.game.phase, PHASE.HIDE);
    assert.ok(Math.abs(g.sim.game.timer - s.host.sim.game.timer) < 0.3);
    const me = g.me;
    assert.ok(me.body, 'el invitado tiene cuerpo');
    assert.ok(me.team === TEAM.HUNTER || me.team === TEAM.PROP);
    assert.equal(me.team, s.host.sim.game.players.get(g.localId).team);
  }
  const hunters = [...s.host.sim.game.players.values()].filter((p) => p.team === TEAM.HUNTER);
  assert.equal(hunters.length, 1);
});

test('el invitado se mueve: el anfitrión lo mueve igual y la predicción coincide', async () => {
  const s = await sala(1, 2);   // con retraso de red
  s.host.startRound();
  correr(s, 10);
  const g = s.guests[0];
  // Que el invitado sea un objeto (puede moverse durante el escondite)
  const hp = s.host.sim.game.players.get(g.localId);
  if (hp.team !== TEAM.PROP) { s.host.sim.game.phase = PHASE.HUNT; s.host.sim.game.timer = 200; }
  correr(s, 10);
  const x0 = hp.body.x, z0 = hp.body.z;
  correr(s, 90, { [g.localId]: { mx: 0, mz: 1, yaw: 0.6, pitch: 0, btn: 0, acts: [] } });
  correr(s, 30);  // se para y se asienta
  const moved = Math.hypot(hp.body.x - x0, hp.body.z - z0);
  assert.ok(moved > 2, `el anfitrión lo ha movido ${moved.toFixed(2)} m`);
  const me = g.me;
  const err = Math.hypot(me.body.x - hp.body.x, me.body.y - hp.body.y, me.body.z - hp.body.z);
  assert.ok(err < 0.05, `predicción y anfitrión coinciden (error ${err.toFixed(3)} m)`);
});

test('los demás jugadores se interpolan cerca de su posición real', async () => {
  const s = await sala(1);
  s.host.startRound();
  s.host.sim.game.phase = PHASE.HUNT; s.host.sim.game.timer = 200;
  correr(s, 60, { anfi: { mx: 1, mz: 0, yaw: 0, pitch: 0, btn: 0, acts: [] } });
  const g = s.guests[0];
  const st = g.sample('anfi');
  const real = s.host.sim.game.players.get('anfi').body;
  assert.ok(st, 'hay estado interpolado');
  const d = Math.hypot(st.x - real.x, st.z - real.z);
  assert.ok(d < 1.2, `se dibuja un poco en el pasado (${d.toFixed(2)} m)`);
});

test('las acciones del invitado llegan: silbar y transformarse', async () => {
  const s = await sala(1);
  s.host.startRound();
  const g = s.guests[0];
  const hp = s.host.sim.game.players.get(g.localId);
  if (hp.team !== TEAM.PROP) {
    // que el anfitrión sea el cazador
    const host = s.host.sim.game.players.get('anfi');
    host.team = TEAM.HUNTER; hp.team = TEAM.PROP;
  }
  s.host.sim.game.phase = PHASE.HUNT; s.host.sim.game.timer = 200;
  correr(s, 3);
  const evs = [];
  correr(s, 1, { [g.localId]: { mx: 0, mz: 0, yaw: 0, pitch: 0, btn: 0, acts: [4] } });
  correr(s, 6);
  evs.push(...g.takeEvents());
  assert.ok(evs.some((e) => e.e === EV.WHISTLE && e.id === g.localId), 'el silbido vuelve como evento');
  assert.equal(hp.stats.whistles, 1);
});

test('si se va un invitado la partida sigue; al volver con el mismo código recupera sus puntos', async () => {
  const s = await sala(2);
  s.host.startRound();
  correr(s, 5);
  const g1 = s.guests[1];
  const id = g1.localId;
  s.host.sim.game.players.get(id).total = 321;
  g1.leave();
  s.hub.flush();
  correr(s, 3);
  const p = s.host.sim.game.players.get(id);
  assert.equal(p.connected, false);
  assert.ok([PHASE.HIDE, PHASE.HUNT].includes(s.host.sim.game.phase) || s.host.sim.game.phase === PHASE.END);
  // Vuelve a entrar
  const g2 = new GuestRoom({ transport: s.hub.join(), code: 'ABCDE', profile: perfil(id, 'Invitado 1') });
  const pr = g2.connect(2000);
  for (let k = 0; k < 5; k++) s.hub.flush();
  await pr;
  assert.equal(g2.localId, id);
  assert.equal(s.host.sim.game.players.get(id).connected, true);
  assert.equal(s.host.sim.game.players.get(id).total, 321);
});

test('dos pestañas con el mismo perfil reciben ids distintos', async () => {
  const hub = makeHub();
  const host = new HostRoom({ transport: hub.join(), code: 'QWERT', profile: perfil('mismo', 'A') });
  const g = new GuestRoom({ transport: hub.join(), code: 'QWERT', profile: perfil('mismo', 'B') });
  const pr = g.connect(2000);
  for (let k = 0; k < 5; k++) hub.flush();
  await pr;
  assert.notEqual(g.localId, 'mismo');
  assert.equal(host.connectedCount, 2);
});

test('si se va el anfitrión, los invitados reciben el aviso', async () => {
  const s = await sala(1);
  let motivo = null;
  s.guests[0].onClose = (r) => { motivo = r; };
  s.hub.drop('p1');   // el primero en entrar al concentrador es el anfitrión
  assert.equal(motivo, 'host');
  // Y si cierra a propósito, llega el mensaje de cierre
  const s2 = await sala(1);
  let m2 = null;
  s2.guests[0].onClose = (r) => { m2 = r; };
  s2.host.close();
  s2.hub.flush();
  assert.equal(m2, 'closed');
});

test('versión distinta: no se entra', async () => {
  const hub = makeHub();
  new HostRoom({ transport: hub.join(), code: 'QWERT', profile: perfil('h', 'H') });
  const t = hub.join();
  let respuesta = null;
  t.onMessage((m) => { respuesta = m; });
  t.send([0, { proto: 999, id: 'x' }]);
  hub.flush(); hub.flush();
  assert.deepEqual(respuesta, [2, 'version']);
});

test('chat: el anfitrión lo reparte a todos y frena el spam', async () => {
  const s = await sala(2);
  const recibidos = [];
  s.guests[1].onChat = (id, t, ph) => recibidos.push([id, t, ph]);
  s.guests[0].chat('hola <a>', -1);
  s.guests[0].chat('', 2);
  for (let i = 0; i < 10; i++) s.guests[0].chat('spam ' + i);
  s.hub.flush(); s.hub.flush();
  assert.deepEqual(recibidos[0], ['inv0', 'hola <a>', -1]);
  assert.deepEqual(recibidos[1], ['inv0', '', 2]);
  assert.equal(recibidos.length, 5, 'máximo 5 mensajes cada 5 s');
});

test('el fin de ronda llega con su tabla y se vuelve a la sala', async () => {
  const s = await sala(1);
  s.host.sim.game.rules.hideTime = 0.1;
  s.host.sim.game.rules.huntTime = 0.2;
  s.host.sim.game.rules.endTime = 0.2;
  s.host.startRound();
  const evs = [];
  for (let i = 0; i < 40; i++) { correr(s, 1); evs.push(...s.guests[0].takeEvents()); }
  const fin = evs.find((e) => e.e === EV.ROUND_END);
  assert.ok(fin, 'llega el fin de ronda');
  assert.equal(fin.table.length, 2);
  assert.equal(s.guests[0].sim.game.lastRoundTable.length, 2);
  assert.equal(s.guests[0].sim.game.lastReveal.length, 1, 'llega dónde estaba el objeto');
  assert.equal(s.guests[0].sim.game.phase, PHASE.LOBBY);
  assert.ok(s.host.canStart(), 'se puede empezar otra');
});

// Lleva la sala a la tabla de fin de ronda (con cuenta atrás larga)
function hastaFin(s) {
  const r = s.host.sim.game.rules;
  r.hideTime = 0.1; r.huntTime = 0.2; r.endTime = 30;
  s.host.startRound();
  for (let i = 0; i < 40 && s.host.sim.game.phase !== PHASE.END; i++) correr(s, 1);
  correr(s, 6);
  assert.equal(s.host.sim.game.phase, PHASE.END);
}

test('fin de ronda: los invitados piden volver a la sala y se vuelve cuando lo piden todos', async () => {
  const s = await sala(2);
  hastaFin(s);
  const [a, b] = s.guests;
  correr(s, 1, { [a.localId]: { ...emptyCmd(), acts: [ACT.LOBBY] } });
  correr(s, 6);
  assert.equal(s.host.sim.game.phase, PHASE.END, 'falta gente por pedirlo');
  assert.ok(b.sim.game.players.get(a.localId).lobbyVote, 'los demás ven quién lo ha pedido');
  correr(s, 1, { [b.localId]: { ...emptyCmd(), acts: [ACT.LOBBY] }, [s.host.localId]: { ...emptyCmd(), acts: [ACT.LOBBY] } });
  correr(s, 6);
  assert.equal(s.host.sim.game.phase, PHASE.LOBBY);
  assert.equal(a.sim.game.phase, PHASE.LOBBY);
});

test('fin de ronda: el anfitrión lleva a todos a la sala sin esperar', async () => {
  const s = await sala(1);
  hastaFin(s);
  const evs = s.host.voteLobbyNow();
  assert.ok(evs.some((e) => e.e === EV.PHASE && e.phase === PHASE.LOBBY));
  correr(s, 3);
  assert.equal(s.guests[0].sim.game.phase, PHASE.LOBBY);
  assert.ok(s.host.canStart());
  // En la siguiente tabla de fin de ronda los votos empiezan de cero
  hastaFin(s);
  assert.ok([...s.host.sim.game.players.values()].every((p) => !p.lobbyVote));
});

test('el anfitrión cambia a los mapas nuevos y los invitados juegan en ellos', async () => {
  const s = await sala(2);
  for (const mapId of ['super', 'jugueteria']) {
    assert.ok(s.host.setMap(mapId));
    correr(s, 4);
    for (const g of s.guests) { assert.equal(g.room.mapId, mapId); assert.equal(g.sim.map.id, mapId); }
    assert.ok(s.host.startRound());
    correr(s, 6);
    for (const g of s.guests) { assert.equal(g.sim.game.phase, PHASE.HIDE); assert.ok(g.me.body); }
    // volver a la sala para poder cambiar de mapa: se acaba la ronda a la fuerza
    s.host.sim.game.phase = PHASE.LOBBY;
    correr(s, 4);
  }
});

// Un invitado nuevo intenta entrar en la sala ya creada
async function entrar(s, id, name = 'Otra vez') {
  const g = new GuestRoom({ transport: s.hub.join(), code: 'ABCDE', profile: perfil(id, name) });
  const p = g.connect(2000);
  for (let k = 0; k < 10; k++) s.hub.flush();
  try { await p; return { g, ok: true }; } catch (e) { return { g, ok: false, err: e.message }; }
}

test('el anfitrión echa a un invitado: se le avisa y puede volver a entrar', async () => {
  const s = await sala(2);
  const [a] = s.guests;
  let motivo = null;
  a.onClose = (r) => { motivo = r; };
  assert.equal(s.host.kick('inv0'), true);
  correr(s, 4);
  assert.equal(motivo, 'kicked');
  assert.equal(s.host.connectedCount, 2);
  assert.equal(s.guests[1].sim.game.players.get('inv0').connected, false, 'los demás lo ven fuera');
  const otra = await entrar(s, 'inv0', 'Invitado 0');
  assert.equal(otra.ok, true, 'puede volver a entrar');
  assert.equal(s.host.connectedCount, 3);
  assert.equal(s.host.kick('anfi'), false, 'el anfitrión no se echa a sí mismo');
});

test('el anfitrión veta a un invitado: no puede volver a entrar en esa sala (ni con otra pestaña)', async () => {
  const s = await sala(2);
  let motivo = null;
  s.guests[0].onClose = (r) => { motivo = r; };
  assert.equal(s.host.kick('inv0', true), true);
  correr(s, 4);
  assert.equal(motivo, 'banned');
  const otra = await entrar(s, 'inv0');
  assert.equal(otra.ok, false);
  assert.equal(otra.err, 'banned');
  const pestaña = await entrar(s, 'inv0~ab12');
  assert.equal(pestaña.err, 'banned');
  assert.equal(s.host.connectedCount, 2);
  // Los demás siguen pudiendo entrar, y al quitar los vetos vuelve a poder
  assert.equal((await entrar(s, 'nuevo')).ok, true);
  s.host.unbanAll();
  assert.equal((await entrar(s, 'inv0')).ok, true);
});
