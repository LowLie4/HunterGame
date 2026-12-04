import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, createBody, stepBody, rayAABB, rayOBB, raycastWorld, bodyBlocked, setRefEnabled, rotatedHalf, DT, STEP_H } from '../js/physics.js';

const floor = { min: [-50, -1, -50], max: [50, 0, 50] };

function run(world, body, wx, wz, steps, opts = {}) {
  for (let i = 0; i < steps; i++) stepBody(world, body, wx, wz, opts);
}

test('un cuerpo cae y se queda apoyado en el suelo', () => {
  const w = createWorld([floor]);
  const b = createBody(0, 3, 0);
  run(w, b, 0, 0, 120);
  assert.ok(Math.abs(b.y) < 1e-3, 'y=' + b.y);
  assert.equal(b.onGround, true);
});

test('una pared detiene el movimiento', () => {
  const w = createWorld([floor, { min: [2, 0, -5], max: [2.2, 3, 5] }]);
  const b = createBody(0, 0, 0, 0.3, 1.7);
  run(w, b, 1, 0, 120);
  assert.ok(b.x <= 2 - 0.3 + 1e-3, 'x=' + b.x);
  assert.ok(b.x > 1.5);
});

test('se suben escalones bajos pero no muros altos', () => {
  const step = { min: [1, 0, -2], max: [3, STEP_H - 0.05, 2] };
  const w = createWorld([floor, step]);
  const b = createBody(0, 0, 0);
  run(w, b, 1, 0, 25);
  assert.ok(b.x > 1.2, 'ha subido: x=' + b.x);
  assert.ok(Math.abs(b.y - (STEP_H - 0.05)) < 0.02, 'y=' + b.y);

  const wall = { min: [1, 0, -2], max: [3, 1.0, 2] };
  const w2 = createWorld([floor, wall]);
  const b2 = createBody(0, 0, 0);
  run(w2, b2, 1, 0, 60);
  assert.ok(b2.x < 1, 'no atraviesa: x=' + b2.x);
});

test('se puede subir una escalera de bloques', () => {
  const boxes = [floor];
  for (let i = 0; i < 10; i++) boxes.push({ min: [1 + i * 0.375, 0, -1], max: [1 + (i + 1) * 0.375, (i + 1) * 0.2, 1] });
  boxes.push({ min: [4.75, 0, -1], max: [8, 2.0, 1] });
  const w = createWorld(boxes);
  const b = createBody(0, 0, 0);
  run(w, b, 1, 0, 90);
  assert.ok(b.x > 5, 'x=' + b.x);
  assert.ok(Math.abs(b.y - 2.0) < 0.02, 'arriba del todo: y=' + b.y);
});

test('saltar eleva al cuerpo y vuelve a caer', () => {
  const w = createWorld([floor]);
  const b = createBody(0, 0, 0);
  run(w, b, 0, 0, 5);
  stepBody(w, b, 0, 0, { jump: true, jumpV: 7 });
  let maxY = 0;
  for (let i = 0; i < 90; i++) { stepBody(w, b, 0, 0); maxY = Math.max(maxY, b.y); }
  assert.ok(maxY > 0.9 && maxY < 1.2, 'altura del salto ' + maxY);
  assert.ok(Math.abs(b.y) < 1e-3);
});

test('no atraviesa paredes finas aunque vaya rápido', () => {
  const w = createWorld([floor, { min: [1, 0, -5], max: [1.05, 3, 5] }]);
  const b = createBody(0, 0, 0);
  run(w, b, 1, 0, 120, { speed: 25, accel: 1000 });
  assert.ok(b.x < 1, 'x=' + b.x);
});

test('rayo contra caja alineada', () => {
  const t = rayAABB(0, 0, 0, 1, 0, 0, [2, -1, -1], [3, 1, 1]);
  assert.ok(Math.abs(t - 2) < 1e-9);
  assert.equal(rayAABB(0, 0, 0, -1, 0, 0, [2, -1, -1], [3, 1, 1]), -1);
  assert.equal(rayAABB(0, 5, 0, 1, 0, 0, [2, -1, -1], [3, 1, 1]), -1);
});

test('rayo contra caja girada', () => {
  // Caja larga en X girada 90°: pasa a ser larga en Z
  const obb = { x: 0, y: 0, z: 5, hx: 2, hy: 0.5, hz: 0.2, yaw: Math.PI / 2 };
  const t = rayOBB(0, 0, 0, 0, 0, 1, obb);
  assert.ok(Math.abs(t - 3) < 1e-6, 't=' + t);
  const t2 = rayOBB(1, 0, 0, 0, 0, 1, { ...obb, yaw: 0 });
  assert.ok(Math.abs(t2 - 4.8) < 1e-6, 't2=' + t2);
  assert.equal(rayOBB(1, 0, 0, 0, 0, 1, obb), -1);
});

test('raycastWorld devuelve el impacto más cercano y respeta objetos desactivados', () => {
  const w = createWorld([
    { min: [5, 0, -1], max: [6, 2, 1], ref: -1 },
    { min: [2, 0, -0.5], max: [3, 1, 0.5], ref: 7 },
  ]);
  const h = raycastWorld(w, 0, 0.5, 0, 1, 0, 0, 20);
  assert.equal(h.ref, 7);
  assert.ok(Math.abs(h.t - 2) < 1e-9);
  setRefEnabled(w, 7, false);
  const h2 = raycastWorld(w, 0, 0.5, 0, 1, 0, 0, 20);
  assert.equal(h2.ref, -1);
  assert.ok(Math.abs(h2.t - 5) < 1e-9);
  assert.equal(raycastWorld(w, 0, 0.5, 0, -1, 0, 0, 20), null);
});

test('raycastWorld encuentra cajas lejanas en diagonal (rejilla)', () => {
  const w = createWorld([{ min: [14, 0, 14], max: [15, 2, 15], ref: 3 }]);
  const d = 1 / Math.SQRT2;
  const h = raycastWorld(w, 0.5, 1, 0.5, d, 0, d, 40);
  assert.ok(h && h.ref === 3);
});

test('bodyBlocked y medio ancho girado', () => {
  const w = createWorld([{ min: [1, 0, -1], max: [2, 2, 1] }]);
  const b = createBody(0, 0, 0, 0.4, 1, 0.4);
  assert.equal(bodyBlocked(w, b), false);
  assert.equal(bodyBlocked(w, b, 0.7, 0, 0), true);
  const [hx, hz] = rotatedHalf(1, 0.2, Math.PI / 2);
  assert.ok(Math.abs(hx - 0.2) < 1e-9 && Math.abs(hz - 1) < 1e-9);
  assert.ok(DT > 0.016 && DT < 0.017);
});
