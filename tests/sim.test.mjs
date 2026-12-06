import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/sim.js';
import { TEAM, PHASE, EV, WEAPONS } from '../js/game.js';
import { PROPS, PROP_INDEX } from '../js/props.js';

const { ACT, BTN } = S;

function cmd(o = {}) { return { ...S.emptyCmd(), ...o }; }
function steps(sim, n, inputs) { for (let i = 0; i < n; i++) S.step(sim, inputs); }

function practice(team) {
  const sim = S.createSim({ mapId: 'casa', practice: true, seed: 5 });
  const p = S.addPlayer(sim, { id: 'yo', name: 'Yo' });
  S.startPractice(sim, 'yo', team);
  steps(sim, 30);
  return { sim, p };
}

// Busca el objeto del mapa más cercano al jugador con un tipo dado
function nearest(sim, p, filter = () => true) {
  let best = -1, bd = Infinity;
  sim.map.props.forEach((pr, i) => {
    if (!filter(pr)) return;
    const d = Math.hypot(pr.x - p.body.x, pr.z - p.body.z) + Math.abs(pr.y - p.body.y) * 3;
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

test('el jugador anda hacia delante en la dirección de la cámara', () => {
  const { sim, p } = practice(TEAM.HUNTER);
  const x0 = p.body.x, z0 = p.body.z;
  // yaw = 0 mira hacia -z
  steps(sim, 20, new Map([['yo', cmd({ mz: 1, yaw: 0 })]]));
  assert.ok(p.body.z < z0 - 0.5, 'avanza hacia -z');
  assert.ok(Math.abs(p.body.x - x0) < 0.05);
  // yaw = -90º mira hacia +x
  const x1 = p.body.x;
  steps(sim, 20, new Map([['yo', cmd({ mz: 1, yaw: -Math.PI / 2 })]]));
  assert.ok(p.body.x > x1 + 0.5, 'avanza hacia +x');
});

test('un escondido se transforma en un objeto cercano y cambia su tamaño', () => {
  const { sim, p } = practice(TEAM.PROP);
  const target = nearest(sim, p, (pr) => PROPS[pr.t].id === 'sillon');
  assert.ok(target >= 0);
  const pr = sim.map.props[target];
  // Ponerse cerca del sillón en un sitio libre
  p.body.x = pr.x + 1.3; p.body.z = pr.z; p.body.y = pr.y + 0.05;
  steps(sim, 10);
  p.cdDisguise = 0;
  steps(sim, 1, new Map([['yo', cmd({ acts: [{ a: ACT.USE, target }] })]]));
  assert.equal(p.ptype, pr.t, 'disfrazado de sillón');
  assert.equal(p.maxHp, PROPS[pr.t].hp);
  assert.ok(Math.abs(p.body.h - PROPS[pr.t].size[1]) < 1e-6);
  assert.ok(sim.events.some((e) => e.e === EV.DISGUISE && e.id === 'yo'));
});

test('no se puede copiar un objeto que está demasiado lejos', () => {
  const { sim, p } = practice(TEAM.PROP);
  let far = -1;
  sim.map.props.forEach((pr, i) => { if (Math.hypot(pr.x - p.body.x, pr.z - p.body.z) > 12) far = i; });
  const before = p.ptype;
  p.cdDisguise = 0;
  steps(sim, 1, new Map([['yo', cmd({ acts: [{ a: ACT.USE, target: far }] })]]));
  assert.equal(p.ptype, before);
});

test('copiar un objeto único lo esconde y vuelve cuando se deja', () => {
  const { sim, p } = practice(TEAM.PROP);
  const target = nearest(sim, p, (pr) => PROPS[pr.t].unique);
  const pr = sim.map.props[target];
  p.body.x = pr.x + 0.2; p.body.z = pr.z + 2.0; p.body.y = pr.y + 0.1;
  p.cdDisguise = 0;
  steps(sim, 1, new Map([['yo', cmd({ acts: [{ a: ACT.USE, target }] })]]));
  if (p.ptype !== pr.t) {
    // Si no cabía allí, probamos desde más lejos
    p.body.z = pr.z + 3; p.cdDisguise = 0;
    steps(sim, 1, new Map([['yo', cmd({ acts: [{ a: ACT.USE, target }] })]]));
  }
  assert.equal(p.ptype, pr.t);
  assert.ok(sim.hidden.has(target), 'el original se esconde');
  assert.ok(sim.world.disabled.has(target));
  // Cambiar a otro objeto: el original vuelve cuando no estorba
  const other = nearest(sim, p, (q) => !PROPS[q.t].unique && PROPS[q.t].size[1] < 0.5);
  p.body.x = sim.map.props[other].x + 1.5; p.body.z = sim.map.props[other].z; p.body.y = sim.map.props[other].y + 0.2;
  p.cdDisguise = 0;
  steps(sim, 1, new Map([['yo', cmd({ acts: [{ a: ACT.USE, target: other }] })]]));
  steps(sim, 2);
  if (Math.hypot(p.body.x - pr.x, p.body.z - pr.z) > 1.5) assert.ok(!sim.hidden.has(target), 'el original ha vuelto');
});

test('bloquear la rotación y anclarse al suelo', () => {
  const { sim, p } = practice(TEAM.PROP);
  steps(sim, 5, new Map([['yo', cmd({ yaw: 0 })]]));
  const y0 = p.bodyYaw;
  steps(sim, 1, new Map([['yo', cmd({ yaw: 0, acts: [ACT.LOCK] })]]));
  assert.equal(p.rotLocked, true);
  steps(sim, 5, new Map([['yo', cmd({ yaw: 1.2 })]]));
  assert.equal(p.bodyYaw, y0, 'no gira');
  steps(sim, 1, new Map([['yo', cmd({ yaw: 1.2, acts: [ACT.ANCHOR] })]]));
  assert.equal(p.anchored, true);
  const x = p.body.x, z = p.body.z;
  steps(sim, 30, new Map([['yo', cmd({ mz: 1, yaw: 1.2 })]]));
  assert.ok(Math.hypot(p.body.x - x, p.body.z - z) < 1e-6, 'anclado no se mueve');
});

test('el cazador dispara: dar a un objeto del mapa le quita vida', () => {
  const { sim, p } = practice(TEAM.HUNTER);
  const target = nearest(sim, p, (pr) => PROPS[pr.t].size[1] > 1.0 && !PROPS[pr.t].hit);
  const pr = sim.map.props[target];
  const h = PROPS[pr.t].size[1];
  // Colocarse a 2.5 m y mirar al centro del objeto
  p.body.x = pr.x; p.body.z = pr.z + 2.5 + PROPS[pr.t].size[2] / 2; p.body.y = pr.y;
  steps(sim, 2);
  const dy = (pr.y + h * 0.6) - (p.body.y + S.EYE);
  const pitch = Math.atan2(dy, p.body.z - pr.z);
  const hp0 = p.hp;
  p.weapon = 1;
  steps(sim, 1, new Map([['yo', cmd({ yaw: 0, pitch, btn: BTN.FIRE })]]));
  const shot = sim.events.filter((e) => e.e === EV.SHOT).pop();
  assert.ok(shot, 'hay disparo');
  assert.equal(shot.k, 2, 'impacta en un objeto que no es jugador');
  assert.equal(p.hp, hp0 - WEAPONS[1].penalty);
});

test('el disparo del cazador hiere al jugador escondido (anfitrión con 2 jugadores)', () => {
  const sim = S.createSim({ mapId: 'casa', seed: 9 });
  S.addPlayer(sim, { id: 'a' });
  S.addPlayer(sim, { id: 'b' });
  S.startRound(sim);
  const g = sim.game;
  const hunter = [...g.players.values()].find((q) => q.team === TEAM.HUNTER);
  const prop = [...g.players.values()].find((q) => q.team === TEAM.PROP);
  assert.equal(g.phase, PHASE.HIDE);
  // Durante el escondite el cazador no se mueve
  const hz = hunter.body.z;
  steps(sim, 30, new Map([[hunter.id, cmd({ mz: 1 })]]));
  assert.equal(hunter.body.z, hz);
  // Saltar a la fase de caza
  g.timer = 0.001;
  steps(sim, 2);
  assert.equal(g.phase, PHASE.HUNT);
  // Poner al escondido delante del cazador, en un sitio despejado del jardín
  hunter.body.x = -2; hunter.body.z = -3; hunter.body.y = 0;
  prop.body.x = -2; prop.body.z = -6; prop.body.y = 0;
  steps(sim, 5);
  const hp0 = prop.hp;
  const dy = (prop.body.y + prop.body.h / 2) - (hunter.body.y + S.EYE);
  const pitch = Math.atan2(dy, 3);
  hunter.weapon = 1;
  steps(sim, 1, new Map([[hunter.id, cmd({ yaw: 0, pitch, btn: BTN.FIRE })]]));
  assert.ok(prop.hp < hp0, `vida ${prop.hp} < ${hp0}`);
  assert.equal(hunter.stats.hits, 1);
  // Seguir disparando hasta eliminarlo: ganan los cazadores
  for (let i = 0; i < 400 && g.phase !== PHASE.END; i++) S.step(sim, new Map([[hunter.id, cmd({ yaw: 0, pitch, btn: BTN.FIRE })]]));
  assert.equal(hunter.stats.found, 1, 'lo ha encontrado');
  assert.equal(g.phase, PHASE.END);
  assert.ok(prop.alive, 'al acabar la ronda vuelve a aparecer para poder moverse');
  assert.equal(g.winner, TEAM.HUNTER);
});

test('la granada salpica en área y solo hay una por ronda', () => {
  const sim = S.createSim({ mapId: 'casa', seed: 11 });
  S.addPlayer(sim, { id: 'a' }); S.addPlayer(sim, { id: 'b' }); S.addPlayer(sim, { id: 'c' });
  S.startRound(sim);
  const g = sim.game;
  g.timer = 0.001; steps(sim, 2);
  const hunter = [...g.players.values()].find((q) => q.team === TEAM.HUNTER);
  const props = [...g.players.values()].filter((q) => q.team === TEAM.PROP);
  hunter.body.x = 5; hunter.body.z = -3; hunter.body.y = 0;
  props[0].body.x = 4.6; props[0].body.z = -8.6; props[0].body.y = 0;
  props[1].body.x = 5.6; props[1].body.z = -8.6; props[1].body.y = 0;
  steps(sim, 5);
  const hp = props.map((q) => q.hp);
  // Lanzar hacia -z, un poco hacia abajo para que caiga cerca de ellos
  steps(sim, 1, new Map([[hunter.id, cmd({ yaw: 0, pitch: -0.05, acts: [ACT.GRENADE] })]]));
  assert.equal(hunter.grenades, 0);
  steps(sim, 150);
  assert.ok(sim.events.some((e) => e.e === EV.BOOM), 'explota');
  const hurt = props.filter((q, i) => q.hp < hp[i] || !q.alive).length;
  assert.ok(hurt >= 1, 'alguno salpicado');
  steps(sim, 1, new Map([[hunter.id, cmd({ acts: [ACT.GRENADE] })]]));
  assert.equal(sim.grenades.length, 0, 'no hay segunda granada');
});

test('la simulación es determinista con la misma semilla', () => {
  const run = () => {
    const sim = S.createSim({ mapId: 'casa', seed: 42 });
    S.addPlayer(sim, { id: 'a' }); S.addPlayer(sim, { id: 'b' });
    S.startRound(sim);
    sim.game.timer = 0.001;
    const inputs = new Map([['a', cmd({ mz: 1, mx: 0.3, yaw: 0.7, btn: BTN.FIRE | BTN.JUMP })], ['b', cmd({ mz: 1, yaw: -2 })]]);
    steps(sim, 240, inputs);
    return [...sim.game.players.values()].map((p) => [p.body.x.toFixed(5), p.body.y.toFixed(5), p.body.z.toFixed(5), p.hp]).join('|');
  };
  assert.equal(run(), run());
});

test('práctica: el cazador sin vida vuelve a aparecer', () => {
  const { sim, p } = practice(TEAM.HUNTER);
  p.hp = 1;
  sim.game.events.length = 0;
  const target = nearest(sim, p, (pr) => PROPS[pr.t].id === 'maleta');
  const pr = sim.map.props[target];
  void pr;
  // Forzar la pérdida de vida directamente
  p.alive = false; p.deadTime = 0;
  steps(sim, 60 * 3 + 5);
  assert.equal(p.alive, true);
  assert.equal(p.hp, 100);
});

test('ningún tipo usado en el mapa tiene un índice fuera del catálogo', () => {
  const sim = S.createSim({ mapId: 'casa' });
  for (const t of sim.types) assert.ok(PROPS[t]);
  assert.ok(PROP_INDEX.sofa >= 0);
});

// Salta, suelta y vuelve a pulsar en el aire; devuelve la altura máxima alcanzada
function alturaSalto(sim, p, doble, mantener = false) {
  const y0 = p.body.y;
  let max = y0;
  for (let i = 0; i < 90; i++) {
    let btn = 0;
    if (i < 3) btn = BTN.JUMP;                 // primer salto
    else if (mantener) btn = BTN.JUMP;          // sin soltar el botón
    else if (doble && i >= 18 && i < 21) btn = BTN.JUMP; // segundo toque en el aire
    S.step(sim, new Map([[p.id, cmd({ btn })]]));
    max = Math.max(max, p.body.y);
  }
  return max - y0;
}

test('doble salto: los objetos saltan más alto pulsando otra vez en el aire', () => {
  const { sim, p } = practice(TEAM.PROP);
  const simple = alturaSalto(sim, p, false);
  steps(sim, 60);
  const ev0 = sim.events.length;
  const doble = alturaSalto(sim, p, true);
  assert.ok(doble > simple + 0.4, `doble ${doble.toFixed(2)} > simple ${simple.toFixed(2)}`);
  assert.ok(sim.events.slice(ev0).some((e) => e.e === EV.AIR_JUMP && e.id === p.id), 'falta el evento de doble salto');
  // Mantener pulsado no da doble salto
  steps(sim, 60);
  const mantenido = alturaSalto(sim, p, false, true);
  assert.ok(mantenido < simple + 0.1, `mantenido ${mantenido.toFixed(2)}`);
});

test('doble salto: solo uno por salto y los cazadores no tienen', () => {
  const { sim, p } = practice(TEAM.PROP);
  // Tres toques en el aire: solo cuenta uno
  let n = 0;
  for (let i = 0; i < 90; i++) {
    const btn = i < 2 || (i >= 14 && i < 16) || (i >= 20 && i < 22) || (i >= 26 && i < 28) ? BTN.JUMP : 0;
    const before = sim.events.length;
    S.step(sim, new Map([[p.id, cmd({ btn })]]));
    n += sim.events.slice(before).filter((e) => e.e === EV.AIR_JUMP).length;
  }
  assert.equal(n, 1);
  // Al aterrizar se recarga
  steps(sim, 30);
  const doble = alturaSalto(sim, p, true);
  assert.ok(doble > 1.0, 'se recarga al tocar el suelo');

  const h = practice(TEAM.HUNTER);
  steps(h.sim, 60);
  const ev0 = h.sim.events.length;
  const sc = alturaSalto(h.sim, h.p, false);
  steps(h.sim, 60);
  const dc = alturaSalto(h.sim, h.p, true);
  assert.ok(sc > 0.5, 'el cazador sí salta normal: ' + sc.toFixed(2));
  assert.ok(Math.abs(dc - sc) < 0.05, 'el cazador no tiene doble salto');
  assert.ok(!h.sim.events.slice(ev0).some((e) => e.e === EV.AIR_JUMP));
});

test('los objetos suman puntos con un cazador cerca, pero no a través de paredes ni desde otra planta', () => {
  const sim = S.createSim({ mapId: 'colegio', seed: 3 });
  S.addPlayer(sim, { id: 'a' }); S.addPlayer(sim, { id: 'b' });
  S.startRound(sim);
  const g = sim.game;
  g.timer = 0.001; steps(sim, 2);
  assert.equal(g.phase, PHASE.HUNT);
  const hunter = [...g.players.values()].find((q) => q.team === TEAM.HUNTER);
  const prop = [...g.players.values()].find((q) => q.team === TEAM.PROP);
  const put = (q, x, y, z) => { Object.assign(q.body, { x, y, z, vx: 0, vy: 0, vz: 0 }); };
  const medir = (hx, hy, hz) => {
    const antes = prop.stats.score;
    for (let i = 0; i < 120; i++) { put(prop, 2, 0, 3); put(hunter, hx, hy, hz); S.step(sim, new Map()); }
    return prop.stats.score - antes;
  };
  // Misma aula, a 3 m: suma (unos 2,5 puntos por segundo durante 2 s)
  const cerca = medir(5, 0, 3);
  assert.ok(cerca >= 4, 'cerca: ' + cerca);
  // Aún más cerca suma más
  assert.ok(medir(3, 0, 3) > cerca);
  // Lejos (más de 8 m): nada
  assert.equal(medir(12, 0, 3), 0);
  // En el pasillo, detrás de la pared del aula: nada
  assert.equal(medir(6, 0, 7.5), 0);
  // Justo encima, en el aula de arriba: nada
  assert.equal(medir(2, 3.4, 3), 0);
  assert.ok(prop.stats.near > 0);
});

test('fin de ronda: se guarda dónde estaba cada objeto y todos pueden moverse', () => {
  const sim = S.createSim({ mapId: 'casa', seed: 11 });
  S.addPlayer(sim, { id: 'a' }); S.addPlayer(sim, { id: 'b' }); S.addPlayer(sim, { id: 'c' });
  S.startRound(sim);
  const g = sim.game;
  g.timer = 0.001; steps(sim, 2);
  const hunter = [...g.players.values()].find((q) => q.team === TEAM.HUNTER);
  const [p1, p2] = [...g.players.values()].filter((q) => q.team === TEAM.PROP);
  // p1 se queda pegado al suelo; a p2 lo encuentran
  p1.anchored = true;
  const sitio1 = [p1.body.x, p1.body.y, p1.body.z];
  p2.alive = false;
  const sitio2 = [p2.body.x, p2.body.z];
  g.timer = 0.001; steps(sim, 2);
  assert.equal(g.phase, PHASE.END);
  const rv = new Map(g.lastReveal.map((r) => [r[0], r]));
  assert.equal(rv.size, 2, 'solo los objetos');
  assert.equal(rv.get(p1.id)[4], 1, 'p1 aguantó');
  assert.equal(rv.get(p2.id)[4], 0, 'a p2 lo encontraron');
  assert.ok(Math.abs(rv.get(p1.id)[1] - sitio1[0]) < 0.02 && Math.abs(rv.get(p1.id)[3] - sitio1[2]) < 0.02);
  assert.ok(Math.abs(rv.get(p2.id)[1] - sitio2[0]) < 0.02 && Math.abs(rv.get(p2.id)[3] - sitio2[1]) < 0.02);
  const fin = g.events.find((e) => e.e === EV.ROUND_END) || sim.events.find((e) => e.e === EV.ROUND_END);
  assert.ok(!fin || Array.isArray(fin.reveal));
  // Todos vivos, nadie pegado y el que estaba pegado ya se mueve
  assert.ok([hunter, p1, p2].every((q) => q.alive && q.body));
  assert.equal(p1.anchored, false);
  const x0 = p1.body.x, z0 = p1.body.z;
  steps(sim, 40, new Map([[p1.id, cmd({ mz: 1 })]]));
  assert.ok(Math.hypot(p1.body.x - x0, p1.body.z - z0) > 0.3, 'se mueve en el fin de ronda');
});
