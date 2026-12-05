// Herramienta de desarrollo: comprueba que la partida en línea sigue cuando el anfitrión oculta la pestaña
// (cambia de pestaña o minimiza). Dos pestañas con el transporte local (?red=local). Para imitar una
// pestaña oculta se marca document.hidden y se corta el bucle de dibujo (requestAnimationFrame).
// Uso: node tools/check-fondo.mjs [segundos-oculta]
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const secs = +(process.argv[2] || 15);
const lat = 40;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/?red=local&lat=${lat}`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.addInitScript(() => localStorage.setItem('escondecosas.ajustes', JSON.stringify({ quality: 'baja' })));
const errors = [];
const report = {};
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

async function abrir(nombre) {
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${nombre}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${nombre}] ${e.message}`));
  await page.goto(url);
  await page.waitForFunction(() => window.__escondecosas, null, { timeout: 30000 });
  // nombre distinto en cada pestaña (comparten localStorage, así que también el id del perfil)
  await page.fill('#inp-name', nombre);
  return page;
}
const visible = (page, sel) => page.waitForSelector(sel, { state: 'visible', timeout: 30000 });
const ev = (page, fn, arg) => page.evaluate(fn, arg);

const A = await abrir('Ana');
await A.click('#btn-create');
await visible(A, '#scr-room');
const code = (await A.textContent('#room-code')).trim();
const B = await abrir('Bea');
await B.click('[data-go="join"]');
await B.fill('#inp-code', code);
await B.click('#btn-join');
await visible(B, '#scr-room');
await A.waitForFunction(() => document.querySelectorAll('#room-players li').length === 2, null, { timeout: 15000 });
await A.click('#btn-start');
await B.waitForFunction(() => window.__escondecosas.session.sim.game.phase === 1, null, { timeout: 15000 });

const estado = () => Promise.all([
  ev(A, () => ({ tick: window.__escondecosas.session.sim.tick, timer: +window.__escondecosas.session.sim.game.timer.toFixed(1) })),
  ev(B, () => ({ timer: +window.__escondecosas.session.sim.game.timer.toFixed(1), lost: !window.__escondecosas.session || window.__escondecosas.session.guest?.closed || false })),
]);
const [a0, b0] = await estado();
// Ocultar la pestaña del anfitrión
await ev(A, () => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  window.requestAnimationFrame = () => 0;
  document.dispatchEvent(new Event('visibilitychange'));
});
await new Promise((r) => setTimeout(r, secs * 1000));
const [a1, b1] = await estado();
const ticks = a1.tick - a0.tick;
console.log(JSON.stringify({ antes: { a0, b0 }, despues: { a1, b1 }, ticksOculta: ticks, esperados: secs * 60 }));
check(ticks > secs * 60 * 0.8, `el anfitrión oculto apenas simula: ${ticks} pasos en ${secs} s`);
check(!b1.lost, 'el invitado se ha desconectado');
check(b0.timer - b1.timer > secs * 0.8 || b1.timer > b0.timer, `el reloj del invitado no avanza (${b0.timer} → ${b1.timer})`);
console.log(errors.length ? 'Errores:\n' + errors.join('\n') : 'Sin errores de consola.');
console.log(fails.length ? 'FALLOS:\n' + fails.join('\n') : 'Todas las comprobaciones han pasado.');
await browser.close();
server.close();
process.exit(fails.length || errors.length ? 1 : 0);
