import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROPS, PROP_INDEX, hpFromSize, propBodySize, WHISTLES, WHISTLE_NAMES } from '../js/props.js';
import { DECOR } from '../js/decor.js';
import { getMap, availableMaps, mapColliders, propBoxes, MAP_IDS } from '../js/maps.js';
import { createWorld, createBody, bodyBlocked } from '../js/physics.js';

const SHAPES = new Set(['box', 'rbox', 'cyl', 'cone', 'sph', 'ico', 'tor', 'cap']);

test('catálogo: ids únicos, tamaños y vida razonables, piezas válidas', () => {
  const ids = new Set();
  for (const p of PROPS) {
    assert.ok(!ids.has(p.id), 'id repetido ' + p.id);
    ids.add(p.id);
    assert.equal(p.size.length, 3);
    for (const v of p.size) assert.ok(v > 0.02 && v < 3, p.id + ' tamaño');
    assert.ok(p.hp >= 30 && p.hp <= 250, p.id + ' vida ' + p.hp);
    assert.ok(p.parts.length > 0, p.id);
    for (const part of p.parts) {
      assert.ok(SHAPES.has(part.s), p.id + ' forma ' + part.s);
      assert.match(part.c, /^#[0-9a-f]{6}$/i, p.id + ' color');
      assert.equal(part.p.length, 3);
      // El centro de cada pieza queda dentro de la caja del objeto (con margen)
      const [w, h, d] = p.size;
      assert.ok(Math.abs(part.p[0]) <= w / 2 + 0.06, `${p.id}: pieza fuera en x (${part.p[0]})`);
      assert.ok(part.p[1] >= -0.06 && part.p[1] <= h + 0.06, `${p.id}: pieza fuera en y (${part.p[1]})`);
      assert.ok(Math.abs(part.p[2]) <= d / 2 + 0.06, `${p.id}: pieza fuera en z (${part.p[2]})`);
    }
    if (p.hit) for (const hb of p.hit) assert.equal(hb.length, 6, p.id + ' sub-caja');
  }
  assert.equal(PROP_INDEX.taza, 0, 'el orden de red no puede cambiar');
  assert.equal(PROP_INDEX.tetera, 1);
  assert.ok(hpFromSize([2, 1, 1]) > hpFromSize([0.1, 0.1, 0.1]));
  assert.equal(WHISTLES.length, WHISTLE_NAMES.length);
});

test('el cuerpo de un disfraz nunca es diminuto', () => {
  for (let i = 0; i < PROPS.length; i++) {
    const [hx, h, hz] = propBodySize(i);
    assert.ok(hx >= 0.09 && hz >= 0.09 && h >= 0.18);
  }
});

test('decoración: piezas válidas', () => {
  for (const [id, d] of Object.entries(DECOR)) {
    assert.ok(d.parts.length > 0, id);
    for (const part of d.parts) assert.ok(SHAPES.has(part.s), id);
  }
});

test('lista de mapas: el orden de red no cambia', () => {
  assert.deepEqual(MAP_IDS.slice(0, 3), ['casa', 'super', 'jugueteria']);
  assert.ok(availableMaps().includes('casa'));
});

for (const id of availableMaps()) {
  test(`mapa ${id}: al menos 40 tipos de objeto distintos`, () => {
    const m = getMap(id);
    const types = new Set(m.props.map((p) => p.t));
    assert.ok(types.size >= 40, 'tipos: ' + types.size);
    assert.ok(m.props.length >= 150, 'objetos: ' + m.props.length);
  });

  test(`mapa ${id}: varias alturas y puntos de aparición libres`, () => {
    const m = getMap(id);
    assert.ok(m.levels.length >= 3);
    const world = createWorld(mapColliders(m));
    for (const [team, list] of Object.entries(m.spawns)) {
      assert.ok(list.length >= 6, team);
      for (const [x, y, z] of list) {
        const b = createBody(x, y + 0.05, z, 0.32, 1.72);
        assert.equal(bodyBlocked(world, b), false, `aparición ${team} bloqueada en ${x},${y},${z}`);
      }
    }
  });

  test(`mapa ${id}: los objetos están dentro de los límites y no se meten en paredes`, () => {
    const m = getMap(id);
    const walls = createWorld(mapColliders({ ...m, props: [] }));
    const bad = [];
    m.props.forEach((p, i) => {
      const [mx, , mz] = m.bounds.min, [Mx, , Mz] = m.bounds.max;
      assert.ok(p.x > mx && p.x < Mx && p.z > mz && p.z < Mz, 'fuera: ' + i);
      for (const bx of propBoxes(p)) {
        // encoger un poco para tolerar contactos
        const s = 0.03;
        const hx = (bx.max[0] - bx.min[0]) / 2 - s, hz = (bx.max[2] - bx.min[2]) / 2 - s, h = (bx.max[1] - bx.min[1]) - 2 * s;
        if (hx <= 0 || hz <= 0 || h <= 0) continue;
        const body = createBody((bx.min[0] + bx.max[0]) / 2, bx.min[1] + s, (bx.min[2] + bx.max[2]) / 2, hx, h, hz);
        if (bodyBlocked(walls, body)) bad.push(`${PROPS[p.t].id}#${i} en ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`);
      }
    });
    assert.deepEqual(bad, []);
  });

  test(`mapa ${id}: los objetos apoyan en algo (no flotan)`, () => {
    const m = getMap(id);
    const all = createWorld(mapColliders(m));
    const floating = [];
    m.props.forEach((p, i) => {
      const def = PROPS[p.t];
      if (def.id === 'reloj_pared') return; // va colgado en la pared
      // Un cuerpo fino justo por debajo de la base debe tocar algo
      const body = createBody(p.x, p.y - 0.06, p.z, 0.04, 0.05, 0.04);
      const self = all.boxes.filter((b) => b.ref === i);
      for (const b of self) b.solid = false;
      if (!bodyBlocked(all, body)) floating.push(`${def.id}#${i} en ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`);
      for (const b of self) b.solid = !def.ghost;
    });
    assert.deepEqual(floating, []);
  });
}
