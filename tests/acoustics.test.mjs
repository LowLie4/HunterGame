import { test } from 'node:test';
import assert from 'node:assert/strict';
import { occlusion, muffle, soundThrough } from '../js/acoustics.js';
import { getMap } from '../js/maps.js';
import { WEAPONS } from '../js/game.js';

test('acústica: en la misma sala, sin nada en medio, suena entero', () => {
  const m = getMap('casa');
  const r = soundThrough(m, [3, 1.6, 2], [8, 0.8, 5]);   // salón
  assert.equal(r.vol, 1);
  assert.equal(r.cutoff, 0);
});

test('acústica: justo encima (otro piso) suena bajo y apagado', () => {
  const m = getMap('casa');
  const occ = occlusion(m, [4, 1.6, 4], [4, 3.2 + 0.4, 4]);
  assert.ok(occ.floors >= 1, 'cruza el techo');
  const r = muffle(occ);
  assert.ok(r.vol <= 0.4, 'volumen ' + r.vol);
  assert.ok(r.cutoff > 0 && r.cutoff < 2500);
});

test('acústica: detrás de una pared suena más bajo, y un piso apaga más que una pared', () => {
  const m = getMap('casa');
  const pared = soundThrough(m, [5, 1.6, 6], [15, 0.8, 6]);   // salón → cocina, lejos de la puerta
  assert.ok(pared.vol < 0.7 && pared.cutoff > 0);
  const piso = muffle({ walls: 0, floors: 1, things: 0 });
  const unaPared = muffle({ walls: 1, floors: 0, things: 0 });
  assert.ok(piso.vol < unaPared.vol && piso.cutoff < unaPared.cutoff);
  assert.ok(muffle({ walls: 9, floors: 9, things: 9 }).vol >= 0.1, 'nunca desaparece del todo');
});

test('acústica: funciona en los mapas nuevos', () => {
  // bajo el altillo de la oficina del súper y bajo el altillo de la juguetería
  for (const [id, a, b] of [['super', [4, 1.6, 24], [4, 3.4, 24]], ['jugueteria', [11, 1.6, 3], [11, 3.8, 3]]]) {
    const r = soundThrough(getMap(id), a, b);
    assert.ok(r.vol < 0.5 && r.cutoff > 0, id);
  }
});

test('la pistola de agua quita más vida que antes (10 por chorro)', () => {
  const agua = WEAPONS.find((w) => w.id === 'agua');
  assert.equal(agua.dmg, 10);
});
