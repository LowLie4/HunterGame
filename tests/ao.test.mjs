import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeOccluders, aoAt } from '../js/ao.js';
import { getMap } from '../js/maps.js';

const suelo = { min: [-5, -0.2, -5], max: [5, 0, 5] };
const pared = { min: [-5, 0, 2], max: [5, 3, 2.2] };
const paredIzq = { min: [-5, 0, -5], max: [-4.8, 3, 5] };

test('un suelo despejado no se oscurece', () => {
  const occ = makeOccluders([suelo]);
  assert.equal(aoAt(occ, 0, 0, -2, 0, 1, 0), 1);
});

test('el suelo junto a una pared se oscurece y más en el rincón', () => {
  const occ = makeOccluders([suelo, pared, paredIzq]);
  const lejos = aoAt(occ, 0, 0, -2, 0, 1, 0);
  const junto = aoAt(occ, 0, 0, 1.95, 0, 1, 0);
  const rincon = aoAt(occ, -4.75, 0, 1.95, 0, 1, 0);
  assert.ok(junto < lejos, `junto ${junto} < lejos ${lejos}`);
  assert.ok(rincon < junto, `rincón ${rincon} < junto ${junto}`);
  assert.ok(rincon >= 0.38);
});

test('la base de una pared se oscurece por el suelo y lo de detrás no cuenta', () => {
  const occ = makeOccluders([suelo, pared]);
  const base = aoAt(occ, 0, 0.02, 2, 0, 0, -1);
  const arriba = aoAt(occ, 0, 2.0, 2, 0, 0, -1);
  assert.ok(base < arriba);
  // Cara de atrás de la pared (mira a +z): el suelo acaba antes, no la oscurece por delante
  const detras = aoAt(occ, 0, 1.5, 2.2, 0, 0, 1);
  assert.equal(detras, 1);
});

test('dos tramos de pared pegados no oscurecen el doble', () => {
  const unaSola = makeOccluders([suelo, pared]);
  const dosTramos = makeOccluders([suelo, { min: [-5, 0, 2], max: [0, 3, 2.2] }, { min: [0, 0, 2], max: [5, 3, 2.2] }]);
  const a = aoAt(unaSola, 0, 0, 1.9, 0, 1, 0);
  const b = aoAt(dosTramos, 0, 0, 1.9, 0, 1, 0);
  assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);
});

test('una tira baja oscurece menos que una pared', () => {
  const tira = makeOccluders([suelo, { min: [-5, 0, 2], max: [5, 0.04, 2.2] }]);
  const alta = makeOccluders([suelo, pared]);
  assert.ok(aoAt(tira, 0, 0, 1.8, 0, 1, 0) > aoAt(alta, 0, 0, 1.8, 0, 1, 0));
});

test('la casa: el centro del salón está más claro que su rincón', () => {
  const map = getMap('casa');
  const boxes = map.solids.filter((s) => !s.hidden && !s.roof).map((s) => ({ min: s.b.slice(0, 3), max: s.b.slice(3, 6) }));
  const occ = makeOccluders(boxes);
  const centro = aoAt(occ, 3, 0, 2, 0, 1, 0);
  const rincon = aoAt(occ, 0.12, 0, 0.12, 0, 1, 0);
  assert.ok(rincon < centro - 0.2, `rincón ${rincon} centro ${centro}`);
});
