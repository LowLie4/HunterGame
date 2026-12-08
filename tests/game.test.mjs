import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/game.js';
import { PROPS, PROP_INDEX } from '../js/props.js';

const { TEAM, PHASE, EV } = G;
const TYPES = [PROP_INDEX.taza, PROP_INDEX.tetera, PROP_INDEX.sofa, PROP_INDEX.libro];

function makeGame(n, opts = {}) {
  const g = G.createGame({ seed: 3, ...opts });
  for (let i = 0; i < n; i++) G.addPlayer(g, { id: 'p' + i, name: 'J' + i });
  return g;
}

function run(g, seconds) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) G.tick(g, 1 / 60);
}

test('número de cazadores: aprox. 1 por cada 2-3 objetos', () => {
  assert.equal(G.hunterCount(2), 1);
  assert.equal(G.hunterCount(3), 1);
  assert.equal(G.hunterCount(4), 1);
  assert.equal(G.hunterCount(6), 2);
  assert.equal(G.hunterCount(8), 2);
  assert.equal(G.hunterCount(9), 3);
  assert.equal(G.hunterCount(12), 3);
  for (let n = 2; n <= 12; n++) {
    const h = G.hunterCount(n), p = n - h;
    assert.ok(h >= 1 && p >= 1, 'n=' + n);
    if (n >= 5) assert.ok(p / h >= 1.5 && p / h <= 4, `n=${n}: ${p}/${h}`);
  }
});

test('los equipos se cambian cada ronda y todos acaban cazando', () => {
  const g = makeGame(4);
  const huntersByRound = [];
  for (let r = 0; r < 4; r++) {
    G.startRound(g, TYPES);
    huntersByRound.push(G.alivePlayers(g, TEAM.HUNTER).map((p) => p.id).join());
    G.endRound(g, TEAM.PROP);
  }
  assert.deepEqual(new Set(huntersByRound).size, 4, huntersByRound.join(' | '));
  // Con 2 jugadores, se alternan
  const g2 = makeGame(2);
  const seq = [];
  for (let r = 0; r < 4; r++) { G.startRound(g2, TYPES); seq.push(G.alivePlayers(g2, TEAM.HUNTER)[0].id); G.endRound(g2, TEAM.PROP); }
  assert.deepEqual(seq, ['p0', 'p1', 'p0', 'p1']);
});

test('fases: esconderse 30 s, caza, fin; los cazadores no se mueven al esconderse', () => {
  const g = makeGame(3, { rules: { huntTime: 180 } });
  G.startRound(g, TYPES);
  assert.equal(g.phase, PHASE.HIDE);
  const h = G.alivePlayers(g, TEAM.HUNTER)[0];
  const p = G.alivePlayers(g, TEAM.PROP)[0];
  assert.equal(G.canMove(g, h), false);
  assert.equal(G.canMove(g, p), true);
  assert.equal(G.canShoot(g, h), false);
  run(g, 30.05);
  assert.equal(g.phase, PHASE.HUNT);
  assert.equal(G.canMove(g, h), true);
  assert.equal(G.canShoot(g, h), true);
  run(g, 180.1);
  assert.equal(g.phase, PHASE.END);
  assert.equal(g.winner, TEAM.PROP, 'quedan objetos vivos: ganan los objetos');
});

test('ganan los cazadores si encuentran a todos', () => {
  const g = makeGame(3);
  G.startRound(g, TYPES);
  run(g, 31);
  const h = G.alivePlayers(g, TEAM.HUNTER)[0];
  for (const p of G.alivePlayers(g, TEAM.PROP)) {
    while (p.alive) G.hitPlayer(g, h.id, p.id, 50);
  }
  assert.equal(g.phase, PHASE.END);
  assert.equal(g.winner, TEAM.HUNTER);
  assert.equal(h.stats.found, 2);
});

test('disparar a un objeto que no es jugador quita vida al cazador hasta eliminarlo', () => {
  const g = makeGame(3);
  G.startRound(g, TYPES);
  run(g, 31);
  const h = G.alivePlayers(g, TEAM.HUNTER)[0];
  G.hitDecoy(g, h.id, 30);
  assert.equal(h.hp, 70);
  G.hitDecoy(g, h.id, 30); G.hitDecoy(g, h.id, 30);
  assert.equal(h.alive, true);
  G.hitDecoy(g, h.id, 30);
  assert.equal(h.alive, false);
  assert.ok(g.events.some((e) => e.e === EV.HUNTER_DOWN && e.id === h.id));
  // Sin cazadores vivos, ganan los objetos
  assert.equal(g.phase, PHASE.END);
  assert.equal(g.winner, TEAM.PROP);
});

test('al disfrazarse, la vida pasa a la del objeto conservando el porcentaje', () => {
  const g = makeGame(2);
  G.startRound(g, TYPES);
  const p = G.alivePlayers(g, TEAM.PROP)[0];
  p.cdDisguise = 0;
  assert.ok(G.setDisguise(g, p.id, PROP_INDEX.sofa));
  assert.equal(p.maxHp, PROPS[PROP_INDEX.sofa].hp);
  assert.equal(p.hp, p.maxHp);
  p.hp = Math.round(p.maxHp / 2);
  p.cdDisguise = 0;
  G.setDisguise(g, p.id, PROP_INDEX.taza);
  assert.equal(p.maxHp, PROPS[PROP_INDEX.taza].hp);
  assert.ok(Math.abs(p.hp - p.maxHp / 2) <= 1, 'mitad de vida: ' + p.hp + '/' + p.maxHp);
  // Los grandes aguantan más
  assert.ok(PROPS[PROP_INDEX.sofa].hp > PROPS[PROP_INDEX.taza].hp);
  // Enfriamiento entre disfraces
  assert.equal(G.setDisguise(g, p.id, PROP_INDEX.tetera), false);
  // Un cazador no se puede disfrazar
  const h = G.alivePlayers(g, TEAM.HUNTER)[0];
  assert.equal(G.setDisguise(g, h.id, PROP_INDEX.taza), false);
});

test('silbido obligatorio cada 30 s y silbidos manuales con puntos', () => {
  const g = makeGame(2);
  G.startRound(g, TYPES);
  run(g, 30.1);
  const p = G.alivePlayers(g, TEAM.PROP)[0];
  g.events.length = 0;
  run(g, 65);
  const forced = g.events.filter((e) => e.e === EV.WHISTLE && e.id === p.id && e.m === 0).length;
  assert.ok(forced >= 2 && forced <= 3, 'silbidos obligatorios: ' + forced);
  assert.ok(G.whistle(g, p.id, true));
  assert.equal(G.whistle(g, p.id, true), false, 'en el mismo instante no se repite');
  assert.equal(p.stats.whistles, 1);
  // Se puede silbar sin parar (Q sin espera), pero los puntos van como mucho cada 5 s
  g.events.length = 0;
  let ok = 0;
  for (let i = 0; i < 20; i++) { run(g, 0.15); if (G.whistle(g, p.id, true)) ok++; }
  assert.equal(ok, 20, 'cada pulsación silba');
  assert.equal(g.events.filter((e) => e.e === EV.WHISTLE && e.m === 1).length, 20);
  assert.equal(p.stats.whistles, 1, 'en 3 s no da más puntos');
  run(g, 2.5);
  assert.ok(G.whistle(g, p.id, true));
  assert.equal(p.stats.whistles, 2, 'pasados 5 s vuelve a puntuar');
});

test('radar en el último minuto, cada 20 s', () => {
  const g = makeGame(3, { rules: { huntTime: 120 } });
  G.startRound(g, TYPES);
  for (const p of g.players.values()) p.body = { x: 1, y: 0, z: 2 };
  run(g, 30.1);
  g.events.length = 0;
  run(g, 59);
  assert.equal(g.events.filter((e) => e.e === EV.RADAR).length, 0, 'aún no');
  run(g, 60);
  const radars = g.events.filter((e) => e.e === EV.RADAR);
  assert.ok(radars.length === 3, 'pulsos: ' + radars.length);
  assert.equal(radars[0].pts.length, 2);
  for (const [x, , z] of radars[0].pts) assert.ok(Math.hypot(x - 1, z - 2) <= g.rules.radarJitter + 1e-9);
  // La zona es amplia: el error medio de la marca es de varios metros (no señala al objeto)
  const errs = radars.flatMap((r) => r.pts.map(([x, , z]) => Math.hypot(x - 1, z - 2)));
  assert.ok(g.rules.radarJitter >= 6);
  assert.ok(errs.some((d) => d > 2), 'errores: ' + errs.map((d) => d.toFixed(1)).join(', '));
});

test('puntos por ronda y tabla acumulada', () => {
  const g = makeGame(3, { rules: { huntTime: 100 } });
  G.startRound(g, TYPES);
  run(g, 30.1);
  const h = G.alivePlayers(g, TEAM.HUNTER)[0];
  const [a, b] = G.alivePlayers(g, TEAM.PROP);
  run(g, 10);
  for (let i = 0; i < 4; i++) G.registerShot(g, h.id);
  while (a.alive) { G.registerShot(g, h.id); G.hitPlayer(g, h.id, a.id, 100); }
  G.whistle(g, b.id, true);
  run(g, 95);
  assert.equal(g.phase, PHASE.END);
  const rows = Object.fromEntries(g.lastRoundTable.map((r) => [r.id, r]));
  assert.equal(rows[h.id].found, 1);
  assert.equal(rows[h.id].accuracy, Math.round(100 * h.stats.hits / h.stats.shots));
  assert.ok(rows[b.id].survived >= 99, 'sobrevivió: ' + rows[b.id].survived);
  assert.equal(rows[b.id].whistles, 1);
  assert.ok(rows[b.id].score > rows[a.id].score);
  const totals1 = G.totalsTable(g);
  G.startRound(g, TYPES);
  G.endRound(g, TEAM.PROP);
  const totals2 = G.totalsTable(g);
  for (const r of totals1) assert.ok(totals2.find((x) => x.id === r.id).total >= r.total);
});

test('un jugador que se va no rompe la partida y puede volver a entrar', () => {
  const g = makeGame(4);
  G.startRound(g, TYPES);
  run(g, 31);
  const props = G.alivePlayers(g, TEAM.PROP);
  G.removePlayer(g, props[0].id);
  assert.equal(g.phase, PHASE.HUNT, 'la partida sigue');
  const back = G.addPlayer(g, { id: props[0].id, name: 'Vuelvo' });
  assert.equal(back.connected, true);
  assert.equal(back.alive, false, 'espera a la siguiente ronda');
  assert.equal(back.name, 'Vuelvo');
  assert.equal(g.players.size, 4);
  // Si se van todos los escondidos, ganan los cazadores
  for (const p of props.slice(1)) G.removePlayer(g, p.id);
  assert.equal(g.phase, PHASE.END);
  assert.equal(g.winner, TEAM.HUNTER);
});

test('modo práctica: sin final de ronda', () => {
  const g = G.createGame({ practice: true });
  G.addPlayer(g, { id: 'yo' });
  G.startPractice(g, 'yo', TEAM.HUNTER, TYPES);
  assert.equal(g.phase, PHASE.HUNT);
  run(g, 400);
  assert.equal(g.phase, PHASE.HUNT);
  G.hitDecoy(g, 'yo', 200);
  assert.equal(g.phase, PHASE.HUNT);
});
