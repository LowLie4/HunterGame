// Herramienta de desarrollo: abre el juego en Chromium sin cabeza, comprueba acciones básicas,
// recoge errores de consola, mide llamadas de dibujo y guarda capturas. No forma parte del juego.
// Uso: node tools/check-browser.mjs [carpeta-de-capturas]
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'tools', 'capturas'));
fs.mkdirSync(outDir, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));

const report = {};
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: path.join(outDir, name + '.png') });
const calls = () => page.evaluate(() => window.__escondecosas.renderer.drawCalls);
const text = (sel) => page.evaluate((s) => document.querySelector(s).textContent, sel);

// Coloca al jugador local y lo orienta hacia un punto
const placeAndLook = (x, y, z, tx, ty, tz, eye = 1.55) => page.evaluate(([x, y, z, tx, ty, tz, eye]) => {
  const g = window.__escondecosas, s = g.session, p = s.sim.game.players.get(s.localId);
  Object.assign(p.body, { x, y, z, vx: 0, vy: 0, vz: 0 });
  const dx = tx - x, dz = tz - z, dy = ty - (y + eye);
  g.view.yaw = Math.atan2(-dx, -dz);
  g.view.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}, [x, y, z, tx, ty, tz, eye]);

await page.goto(url);
await page.waitForFunction(() => window.__escondecosas, null, { timeout: 30000 });
await wait(1500);
await shot('1-menu');
report.llamadasMenu = await calls();

// --- Objeto: apuntar al sofá y transformarse con E ---
await page.evaluate(() => window.__escondecosas.startPractice(2));
await wait(800);
await placeAndLook(4.2, 0, 2.4, 4.2, 0.3, 5.6, 1.2);
await wait(700);
report.aviso = await text('#hud-prompt');
check(/Transformarse en/.test(report.aviso), 'no aparece el aviso para transformarse: ' + report.aviso);
await page.keyboard.press('KeyE');
await wait(600);
report.disfraz = await text('#hud-disguise');
check(report.aviso.includes(report.disfraz.replace('Eres: ', '')), 'no se ha transformado en lo apuntado');
report.llamadasObjeto = await calls();
await shot('2-objeto-disfrazado');
// Bloquear rotación y anclarse
await page.keyboard.press('KeyR');
await page.keyboard.press('KeyF');
await wait(300);
report.estadoObjeto = await text('#hud-status');
check(/bloqueado/.test(report.estadoObjeto) && /Pegado/.test(report.estadoObjeto), 'no se bloquea el giro o no se ancla');
await page.keyboard.press('KeyQ');
await wait(300);

// --- Objeto: doble salto con la barra espaciadora (soltar y volver a pulsar en el aire) ---
const saltar = async (doble) => {
  // espera a estar en el suelo antes de medir
  await page.waitForFunction(() => { const g = window.__escondecosas; return g.session.sim.game.players.get(g.session.localId).body.onGround; }, null, { timeout: 10000 });
  await page.evaluate(() => {
    const g = window.__escondecosas, p = () => g.session.sim.game.players.get(g.session.localId);
    window.__y0 = p().body.y; window.__maxY = window.__y0; window.__vigila = true;
    const mira = () => { if (!window.__vigila) return; window.__maxY = Math.max(window.__maxY, p().body.y); requestAnimationFrame(mira); };
    requestAnimationFrame(mira);
  });
  await page.keyboard.down('Space'); await wait(80); await page.keyboard.up('Space');
  if (doble) { await wait(220); await page.keyboard.down('Space'); await wait(80); await page.keyboard.up('Space'); }
  await wait(400);
  await page.waitForFunction(() => { const g = window.__escondecosas; return g.session.sim.game.players.get(g.session.localId).body.onGround; }, null, { timeout: 10000 });
  return page.evaluate(() => { window.__vigila = false; return window.__maxY - window.__y0; });
};
await page.evaluate(() => window.__escondecosas.startPractice(2));
await wait(500);
await placeAndLook(3.0, 0, 2.0, 3.0, 0.5, 6.0, 1.2);
await wait(300);
report.saltoSimple = +(await saltar(false)).toFixed(2);
report.saltoDoble = +(await saltar(true)).toFixed(2);
check(report.saltoDoble > report.saltoSimple + 0.4, 'el doble salto no sube más que el simple');

// --- Cazador: disparar a un mueble (pierde vida) y a un jugador escondido (le quita vida) ---
await page.evaluate(() => window.__escondecosas.startPractice(1));
await wait(600);
await page.evaluate(() => window.__escondecosas.session.sim.game.players.get(window.__escondecosas.session.localId).weapon = 1);
await placeAndLook(1.6, 0, 1.2, 1.6, 0.55, 3.4); // hacia el sillón
await wait(300);
await page.evaluate(() => { window.__escondecosas.input.mouse.left = true; });
await wait(500);
await page.evaluate(() => { window.__escondecosas.input.mouse.left = false; });
await wait(300);
report.vidaCazador = +(await text('#hud-hptext'));
check(report.vidaCazador < 100, 'disparar a un mueble no quita vida al cazador');
await shot('3-cazador-mueble');

// Jugador escondido de prueba delante, en el jardín
await page.evaluate(async () => {
  const g = window.__escondecosas, sim = g.session.sim;
  const S = await import('./js/sim.js');
  const { TEAM } = await import('./js/game.js');
  const d = S.addPlayer(sim, { id: 'muñeco', name: 'Prueba', color: 3, hat: 2 });
  (await import('./js/game.js')).resetForRound(sim.game, d, TEAM.PROP, sim.types);
  S.spawnPlayer(sim, d, 0);
  Object.assign(d.body, { x: 4, y: 0, z: -7 });
  const h = S.addPlayer(sim, { id: 'otro', name: 'Otro', color: 1, hat: 3 });
  (await import('./js/game.js')).resetForRound(sim.game, h, TEAM.HUNTER, sim.types);
  S.spawnPlayer(sim, h, 0);
  Object.assign(h.body, { x: 6, y: 0, z: -6 });
});
await placeAndLook(4, 0, -3, 4, 0.12, -7);
await wait(300);
const hp0 = await page.evaluate(() => window.__escondecosas.session.sim.game.players.get('muñeco').hp);
await page.evaluate(() => { window.__escondecosas.input.mouse.left = true; });
await wait(450);
await page.evaluate(() => { window.__escondecosas.input.mouse.left = false; });
await wait(400);
const hp1 = await page.evaluate(() => window.__escondecosas.session.sim.game.players.get('muñeco').hp);
report.vidaEscondido = `${hp0} → ${hp1}`;
check(hp1 < hp0, 'el disparo no hiere al jugador escondido');
await placeAndLook(4, 0, -3, 5.5, 1, -6.5);
await wait(300);
await shot('4-cazador-jugadores');
report.llamadasCazador = await calls();

// Vista del salón con calidad alta
await page.evaluate(() => window.__escondecosas.renderer.setQuality('alta'));
await placeAndLook(9, 0, 1.2, 4, 0.5, 5);
await wait(800);
report.llamadasSalonAlta = await calls();
await shot('5-salon');
check(report.llamadasSalonAlta < 150, 'demasiadas llamadas de dibujo: ' + report.llamadasSalonAlta);

console.log(JSON.stringify(report, null, 2));
console.log(errors.length ? 'Errores de consola:\n' + errors.join('\n') : 'Sin errores de consola.');
console.log(fails.length ? 'FALLOS:\n- ' + fails.join('\n- ') : 'Todas las comprobaciones han pasado.');
await browser.close();
server.close();
process.exit(fails.length || errors.length ? 1 : 0);
