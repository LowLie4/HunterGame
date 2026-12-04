// Herramienta de desarrollo: prueba el multijugador en Chromium sin cabeza con DOS pestañas que se
// hablan por el transporte local (?red=local, BroadcastChannel) en vez de por internet.
// Crea una sala, se une con el código, chatea, juega una ronda, se va, vuelve y cierra la sala.
// Uso: node tools/check-online.mjs [carpeta-de-capturas] [retraso-ms]
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'tools', 'capturas'));
const lat = +(process.argv[3] || 60);
fs.mkdirSync(outDir, { recursive: true });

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

// --- Crear sala ---
const A = await abrir('Ana');
await A.click('#btn-create');
await visible(A, '#scr-room');
const code = (await A.textContent('#room-code')).trim();
report.codigo = code;
check(/^[A-HJ-NP-Z]{5}$/.test(code), 'código de sala raro: ' + code);

// --- Unirse con el código ---
const B = await abrir('Bea');
await B.click('[data-go="join"]');
await B.fill('#inp-code', code.toLowerCase());
await B.click('#btn-join');
await visible(B, '#scr-room');
await A.waitForFunction(() => document.querySelectorAll('#room-players li').length === 2, null, { timeout: 15000 });
report.jugadoresAnfitrion = await A.$$eval('#room-players li .name', (l) => l.map((x) => x.textContent));
report.jugadoresInvitado = await B.$$eval('#room-players li .name', (l) => l.map((x) => x.textContent));
check(report.jugadoresInvitado.length === 2, 'el invitado no ve a los dos jugadores');
check(await B.isHidden('#btn-start'), 'el invitado no debería ver «Empezar ronda»');
await A.screenshot({ path: path.join(outDir, 'online-1-sala.png') });

// --- Chat en la sala ---
await B.fill('#room-chat-input', '¡Hola desde la otra pestaña!');
await B.press('#room-chat-input', 'Enter');
await A.waitForFunction(() => document.querySelector('#chat-log').textContent.includes('otra pestaña'), null, { timeout: 10000 });
report.chat = await A.textContent('#chat-log');

// --- Cambiar la duración (solo el anfitrión) y empezar ---
await A.click('#room-time button[data-v="180"]');
await B.waitForFunction(() => document.querySelector('#room-time button.sel')?.dataset.v === '180', null, { timeout: 10000 });
await A.click('#btn-start');
await B.waitForFunction(() => window.__escondecosas.session?.sim.game.phase === 1, null, { timeout: 15000 });
await B.waitForSelector('#scr-room', { state: 'hidden' });
const equipos = await ev(A, () => { const s = window.__escondecosas.session; return [...s.sim.game.players.values()].map((p) => [p.name, p.team]); });
report.equipos = equipos;
check(equipos.filter(([, t]) => t === 1).length === 1 && equipos.filter(([, t]) => t === 2).length === 1, 'reparto de equipos raro');
const guestTeam = await ev(B, () => { const s = window.__escondecosas.session; return s.sim.game.players.get(s.localId).team; });
report.equipoInvitado = guestTeam === 1 ? 'cazador' : 'objeto';
// Acortar el escondite para probar la caza
await ev(A, () => { window.__escondecosas.session.sim.game.timer = 0.3; });
await B.waitForFunction(() => window.__escondecosas.session?.sim.game.phase === 2, null, { timeout: 15000 });

// --- El invitado se mueve con W: el anfitrión lo ve moverse y la predicción coincide ---
const posHost = () => ev(A, () => { const s = window.__escondecosas.session; const p = [...s.sim.game.players.values()].find((q) => q.name === 'Bea'); return [p.body.x, p.body.y, p.body.z]; });
const posGuest = () => ev(B, () => { const s = window.__escondecosas.session; const b = s.sim.game.players.get(s.localId).body; return [b.x, b.y, b.z]; });
const h0 = await posHost();
await ev(B, () => { window.__escondecosas.input.keys.add('KeyW'); });
await B.waitForTimeout(1200);
await ev(B, () => { window.__escondecosas.input.keys.delete('KeyW'); });
await B.waitForTimeout(1200);
const h1 = await posHost(), g1 = await posGuest();
report.movidoEnAnfitrion = +Math.hypot(h1[0] - h0[0], h1[2] - h0[2]).toFixed(2);
report.diferenciaPrediccion = +Math.hypot(h1[0] - g1[0], h1[1] - g1[1], h1[2] - g1[2]).toFixed(3);
check(report.movidoEnAnfitrion > 1, 'el anfitrión no ve moverse al invitado');
check(report.diferenciaPrediccion < 0.15, 'la predicción del invitado no coincide con el anfitrión');
// Y el invitado ve al anfitrión donde está
const vistaInvitado = await ev(B, () => { const s = window.__escondecosas.session; const host = [...s.sim.game.players.values()].find((p) => p.name === 'Ana'); return s.guest.sample(host.id); });
const hostReal = await ev(A, () => { const s = window.__escondecosas.session; const b = s.sim.game.players.get(s.localId).body; return [b.x, b.z]; });
report.anfitrionVistoDesdeInvitado = vistaInvitado ? +Math.hypot(vistaInvitado.x - hostReal[0], vistaInvitado.z - hostReal[1]).toFixed(2) : null;
check(vistaInvitado && report.anfitrionVistoDesdeInvitado < 0.5, 'el invitado no ve al anfitrión en su sitio');

// --- Frase rápida con la tecla 3 durante la partida ---
await B.keyboard.press('Digit3');
await A.waitForFunction(() => document.querySelector('#chat-log').textContent.includes('Por aquí'), null, { timeout: 10000 });
await A.screenshot({ path: path.join(outDir, 'online-2-anfitrion.png') });
await B.screenshot({ path: path.join(outDir, 'online-3-invitado.png') });
report.llamadasInvitado = await ev(B, () => window.__escondecosas.renderer.drawCalls);

// --- Tabla con Tab ---
await B.keyboard.down('Tab');
await B.waitForTimeout(300);
check(await B.isVisible('#scores'), 'no se ve la tabla de puntos con Tab');
await B.keyboard.up('Tab');

// --- El invitado se va: la sala sigue; vuelve a entrar con el mismo código ---
await B.close();
await A.waitForFunction(() => window.__escondecosas.session.host.connectedCount === 1, null, { timeout: 15000 });
report.trasIrseInvitado = await ev(A, () => ['Sala', 'Esconderse', 'Caza', 'Fin de ronda'][window.__escondecosas.session.sim.game.phase]);
const C = await abrir('Bea');
await C.click('[data-go="join"]');
await C.fill('#inp-code', code);
await C.click('#btn-join');
await C.waitForFunction(() => window.__escondecosas.session?.guest, null, { timeout: 20000 });
await A.waitForFunction(() => window.__escondecosas.session.host.connectedCount === 2, null, { timeout: 15000 });
report.vuelveAEntrar = true;
await C.waitForTimeout(1500);
await C.screenshot({ path: path.join(outDir, 'online-4-vuelve.png') });

// --- El anfitrión cierra la sala: el invitado recibe el aviso ---
await ev(A, () => window.__escondecosas.leaveOnline());
await visible(C, '#scr-notice');
report.aviso = await C.textContent('#notice-text');
check(/cerrado/.test(report.aviso), 'aviso de cierre raro: ' + report.aviso);

console.log(JSON.stringify(report, null, 2));
console.log(errors.length ? 'Errores de consola:\n' + errors.join('\n') : 'Sin errores de consola.');
console.log(fails.length ? 'FALLOS:\n- ' + fails.join('\n- ') : 'Todas las comprobaciones han pasado.');
await browser.close();
server.close();
process.exit(fails.length || errors.length ? 1 : 0);
