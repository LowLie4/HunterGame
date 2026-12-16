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

test('casa: los adornos (rodapiés, marcos, molduras, contraventanas) no estorban al caminar', () => {
  const m = getMap('casa');
  // Solo los postes del porche son sólidos entre las piezas de remate
  const solidTrims = m.solids.filter((s) => s.col !== false && ['rodapie', 'contraventana'].includes(typeof s.m === 'string' ? s.m : ''));
  for (const s of solidTrims) assert.ok(s.b[0] < -1.2 && s.b[4] <= 2.6, 'remate sólido inesperado en ' + s.b.join(','));
  // Se puede cruzar la puerta principal, la del salón a la cocina y la del jardín trasero
  const world = createWorld(mapColliders(m));
  const pasos = [
    [[-1.0, 0.03, 10.6], [1.0, 0, 0]],   // puerta principal (hacia +x)
    [[9.8, 0, 3.8], [1.0, 0, 0]],        // salón → cocina
    [[19.0, 0, 2.6], [1.0, 0, 0]],       // cocina → jardín este
  ];
  for (const [[x, y, z], [dx]] of pasos) {
    const b = createBody(x, y, z);
    // el cuerpo cabe en el hueco a lo largo del camino
    for (let t = 0; t <= 2.2; t += 0.05) assert.ok(!bodyBlocked(world, b, x + dx * t, y + 0.05, z), `bloqueado en x=${(x + dx * t).toFixed(2)}, z=${z}`);
  }
});

test('decoración: todos los tipos usados en los mapas existen y el seto tiene colisión', () => {
  const m = getMap('casa');
  for (const d of m.deco) assert.ok(DECOR[d.d], d.d);
  const setos = m.deco.filter((d) => d.d === 'seto');
  assert.ok(setos.length >= 4);
  const world = createWorld(mapColliders(m));
  const b = createBody(setos[0].x, 0, setos[0].z);
  assert.ok(bodyBlocked(world, b, setos[0].x, 0.05, setos[0].z), 'el seto debería bloquear');
});

// Comprueba que un cuerpo de jugador puede recorrer un tramo recto sin chocar
function pasoLibre(world, [x, y, z], [dx, dz], len = 2.2) {
  const b = createBody(x, y, z);
  for (let t = 0; t <= len; t += 0.05) {
    const px = x + dx * t, pz = z + dz * t;
    if (bodyBlocked(world, b, px, y + 0.05, pz)) return `bloqueado en ${px.toFixed(2)},${pz.toFixed(2)}`;
  }
  return null;
}

test('supermercado: se puede entrar y dar la vuelta por varias puertas', () => {
  const m = getMap('super');
  const world = createWorld(mapColliders(m));
  const pasos = [
    [[14.0, 0.13, -1.2], [0, 1]],   // entrada principal
    [[-1.2, 0, 11.5], [1, 0]],      // puerta lateral oeste (frutería)
    [[4.0, 0, 18.9], [0, 1]],       // sala → almacén (bajo el altillo)
    [[26.0, 0, 18.9], [0, 1]],      // sala → almacén (este)
    [[28.8, 0, 23.5], [1, 0]],      // muelle de carga
    [[28.8, 0, 17.7], [1, 0]],      // salida de emergencia este
    [[-1.2, 0, 23.7], [1, 0]],      // puerta oeste del almacén
  ];
  for (const [p, d] of pasos) assert.equal(pasoLibre(world, p, d), null, 'paso en ' + p.join(','));
  // El altillo y la parte de arriba de las estanterías son transitables
  for (const [x, y, z] of [[4, 3.0, 24.5], [13.5, 3.0, 25.6], [9.2, 3.0, 21.0]]) {
    assert.equal(bodyBlocked(world, createBody(x, y + 0.05, z)), false, `arriba bloqueado en ${x},${y},${z}`);
  }
  assert.ok(m.levels.length >= 3);
});

test('juguetería: oscura, con puertas delantera, lateral y trasera, y altillo con dos escaleras', () => {
  const m = getMap('jugueteria');
  assert.equal(m.dark, true);
  const world = createWorld(mapColliders(m));
  const pasos = [
    [[11.0, 0.13, -1.2], [0, 1]],   // puerta principal
    [[-1.2, 0, 8.7], [1, 0]],       // puerta lateral oeste
    [[10.7, 0, 17.0], [0, 1]],      // trastienda → callejón
    [[2.7, 0, 13.3], [0, 1]],       // tienda → trastienda (oeste)
    [[19.3, 0, 13.3], [0, 1]],      // tienda → trastienda (este)
  ];
  for (const [p, d] of pasos) assert.equal(pasoLibre(world, p, d), null, 'paso en ' + p.join(','));
  // Lo alto de cada escalera conecta con el altillo
  for (const [x, z] of [[6.8, 12.8], [6.8, 13.6], [15.2, 5.2], [15.2, 4.4]]) {
    assert.equal(bodyBlocked(world, createBody(x, 3.45, z)), false, `escalera bloqueada en ${x},${z}`);
  }
});

test('cada objeto dice en qué mapas aparece', () => {
  const uso = new Map();
  for (const id of availableMaps()) for (const p of getMap(id).props) {
    const d = PROPS[p.t];
    if (!uso.has(d.id)) uso.set(d.id, new Set());
    uso.get(d.id).add(id);
  }
  for (const [id, mapas] of uso) for (const m of mapas) assert.ok(PROPS[PROP_INDEX[id]].maps.includes(m), `${id} sale en ${m}`);
});

test('colegio: puertas, escalera del vestíbulo, balconada y escalera de incendios', () => {
  const m = getMap('colegio');
  const world = createWorld(mapColliders(m));
  const pasos = [
    [[26.3, 0, -1.2], [0, 1]],      // entrada principal
    [[-1.2, 0, 7.6], [1, 0]],       // puerta oeste del pasillo
    [[5.2, 0, 7.6], [0, 1]],        // pasillo → gimnasio
    [[9.0, 0, 12.5], [0, 1]],       // gimnasio → patio
    [[26.8, 0, 3.7], [1, 0]],       // puerta este del vestíbulo
    [[26.4, 3.4, 12.7], [1, 0]],    // sala de profesores → escalera de incendios
    [[15.7, 3.4, 7.6], [0, 1]],     // pasillo de arriba → laboratorio
  ];
  for (const [p, d] of pasos) assert.equal(pasoLibre(world, p, d), null, 'paso en ' + p.join(','));
  for (const [x, y, z] of [[24.9, 3.4, 0.8], [29.0, 3.4, 13.0], [4, 3.4, 7.5]]) {
    assert.equal(bodyBlocked(world, createBody(x, y + 0.05, z)), false, `bloqueado en ${x},${y},${z}`);
  }
  // Desde la balconada se ve el gimnasio: no hay pared por encima de la barandilla
  assert.equal(bodyBlocked(world, createBody(6, 3.4 + 1.2, 9.0, 0.2, 0.5)), false);
});

test('oficina: puertas, escalera a la azotea, caseta y escalera de incendios', () => {
  const m = getMap('oficina');
  const world = createWorld(mapColliders(m));
  const R = 3.4;
  const pasos = [
    [[32.5, 0, -1.2], [0, 1]],      // entrada principal → recepción
    [[28.8, 0, 11.0], [0, 1]],      // puerta trasera → aparcamiento
    [[12.9, 0, 23.0], [1, 0]],      // brazo norte → aparcamiento
    [[4.7, 0, 16.0], [-1, 0]],      // aseos
    [[5.2, 0, 25.1], [-1, 0]],      // escalera
    [[5.8, 0, 25.0], [0, 1]],       // sala de reuniones
    [[10.3, 0, 25.0], [0, 1]],      // office
    [[31.6, 0, 7.4], [0, 1]],       // archivo
    [[8.4, 0, 9.9], [1, 0]],        // pasillo principal a lo largo
    [[2.8, R, 18.1], [1, 0]],       // caseta → azotea
    [[35.0, R, 8.4], [1, 0]],       // azotea → escalera de incendios
  ];
  for (const [p, d] of pasos) assert.equal(pasoLibre(world, p, d), null, 'paso en ' + p.join(','));
  // Se cabe de pie en cada peldaño de la escalera interior (hay hueco en el techo)
  for (let i = 0; i < 17; i++) {
    const y = (i + 1) * 0.2, z = 25.0 - (i + 0.5) * 0.375;
    assert.equal(bodyBlocked(world, createBody(0.85, y + 0.05, z, 0.15)), false, `peldaño ${i} bloqueado (z=${z.toFixed(2)})`);
  }
  // Rellano de la escalera de incendios y debajo de las mesas cabe un objeto pequeño
  assert.equal(bodyBlocked(world, createBody(36.9, R + 0.05, 8.4)), false);
  assert.equal(bodyBlocked(world, createBody(2.3, 0.05, 2.75, 0.2, 0.5)), false, 'debajo de una mesa');
});

test('barco: pasarelas, puertas, escaleras entre cubiertas y bordas que no dejan caer al mar', () => {
  const m = getMap('barco');
  const world = createWorld(mapColliders(m));
  const L1 = 3.4, L2 = 6.8;
  const pasos = [
    [[46.5, 0, -3.2], [0, 1]],       // muelle → pasarela de carga → bodega
    [[43.6, 0, 8.0], [-1, 0]],       // bodega → pasillo de camarotes
    [[40.0, 0, 8.0], [-1, 0], 20],   // pasillo de camarotes a lo largo
    [[18.95, 0, 8.0], [0, -1]],      // camarote
    [[30.95, 0, 8.0], [0, 1]],       // camarote del otro lado
    [[19.0, 0, 8.0], [-1, 0]],       // pasillo → vestíbulo
    [[13.0, 0, 11.3], [-1, 0]],      // vestíbulo → sala de máquinas
    [[47.25, 0, 8.0], [0, 1]],       // bodega → lavandería
    [[33.2, L1, -4.2], [0, 1], 4.4], // rellano del muelle → pasarela → paseo
    [[16.3, L1, 1.2], [0, 1]],       // paseo → vestíbulo
    [[19.0, L1, 11.4], [1, 0]],      // vestíbulo → comedor
    [[35.0, L1, 8.0], [1, 0]],       // comedor → teatro
    [[13.0, L1, 11.2], [-1, 0]],     // vestíbulo → tienda
    [[4.8, L1, 8.0], [-1, 0]],       // tienda → popa
    [[37.5, L1, 12.5], [0, 1]],      // teatro → paseo de estribor
    [[47.0, L1, 12.0], [1, 0], 8],   // paseo → proa
    [[2.5, L2, 10.5], [1, 0], 3],    // rellano de popa → cubierta de sol
    [[33.0, L2, 8.0], [1, 0], 6],    // bar → puente de mando
  ];
  for (const [p, d, len] of pasos) assert.equal(pasoLibre(world, p, d, len), null, 'paso en ' + p.join(','));
  // Salidas de las escaleras
  for (const [x, y, z] of [[13.05, L1, 9.9], [19.05, L2, 10.8], [51.05, L1, 8.5], [1.15, L2, 10.4], [33.2, L1, -4.0]]) {
    assert.equal(bodyBlocked(world, createBody(x, y + 0.05, z)), false, `salida de escalera bloqueada en ${x},${y},${z}`);
  }
  // Las bordas (con paredes invisibles) no dejan saltar al agua
  for (const [x, y, z] of [[20, L1 + 2.5, -0.05], [20, L1 + 2.5, 16.05], [-0.05, L1 + 2.5, 8], [59.95, L1 + 2.5, 8], [10, 1.5, -1.6]]) {
    assert.equal(bodyBlocked(world, createBody(x, y, z, 0.1, 0.5)), true, `se puede caer al agua por ${x},${y},${z}`);
  }
  // En la piscina se puede meter un objeto (el agua no tiene colisión)
  assert.equal(bodyBlocked(world, createBody(27, L2 + 0.05, 8, 0.3, 0.5)), false, 'piscina');
});

test('granja: puertas de la casa, granero, gallinero y corrales; escaleras a la azotea y al pajar', () => {
  const m = getMap('granja');
  const world = createWorld(mapColliders(m));
  const L1 = 3.0, L2 = 6.0;
  const pasos = [
    [[14.3, 0, 2.0], [0, 1]],        // puerta principal de la casa
    [[10.6, 0, 15.5], [0, -1]],      // puerta trasera (cocina)
    [[19.5, 0, 10.0], [-1, 0]],      // puerta lateral (al camino)
    [[34.4, 0, 19.5], [0, 1], 4],    // portón del granero
    [[42.2, 0, 39.5], [0, -1]],      // puerta norte del granero
    [[45.5, 0, 30.2], [-1, 0]],      // puerta este del granero
    [[53.0, 0, 4.0], [0, 1]],        // gallinero
    [[53.0, 0, 0.5], [0, 1]],        // corral de las gallinas
    [[48.5, 0, 23.0], [1, 0]],       // pocilga
    [[53.0, 0, 40.5], [0, 1]],       // corral de las ovejas
    [[13.0, 0, 22.5], [0, 1], 3],    // huerto
    [[22.8, 0, 33.0], [-1, 0]],      // huerto por el lado este
    [[30.0, 0, -6.0], [0, 1], 20],   // camino de la entrada al patio
    [[12.6, L1, 12.6], [-1, 0], 1.4],// pasillo → dormitorio
    [[14.6, L1, 10.0], [0, -1], 1.6],// dormitorio → cuarto de costura
  ];
  for (const [p, d, len] of pasos) assert.equal(pasoLibre(world, p, d, len), null, 'paso en ' + p.join(','));
  for (const [x, y, z] of [[6.8, L1, 11.6], [8.2, L2, 4.6], [33.9, L1, 37.2], [30.5, L1, 28.0]]) {
    assert.equal(bodyBlocked(world, createBody(x, y + 0.05, z)), false, `bloqueado en ${x},${y},${z}`);
  }
  // En el maizal y en el estanque uno se puede meter (no tienen colisión)
  assert.equal(bodyBlocked(world, createBody(12.0, 0.05, 38.0, 0.25, 0.6)), false, 'maizal');
  assert.equal(bodyBlocked(world, createBody(33.0, 0.05, 46.0, 0.3, 0.6)), false, 'estanque');
});
