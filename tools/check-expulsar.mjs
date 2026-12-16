// Comprobación en navegador sin cabeza de «Echar» y «Vetar» en la sala (solo el anfitrión).
// El invitado echado ve el aviso y puede volver; el vetado no puede volver a entrar.
// Dos pestañas en la misma sala con el transporte local (?red=local). Solo herramienta de desarrollo.
// Uso: node tools/check-expulsar.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/?red=local`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const errores = [];
const abrir = async () => {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  await p.goto(url);
  await p.waitForFunction(() => !!window.__escondecosas);
  return p;
};
const fase = (p) => p.evaluate(() => window.__escondecosas.session.sim.game.phase);
const host = await abrir(), guest = await abrir();
await host.evaluate(() => window.__escondecosas.createRoom());
await host.waitForFunction(() => window.__escondecosas.session?.code);
const code = await host.evaluate(() => window.__escondecosas.session.code);
const unirse = async () => {
  await guest.evaluate((c) => window.__escondecosas.joinWithCode(c), code);
  await guest.waitForFunction(() => window.__escondecosas.session?.guest || !document.querySelector('#scr-notice')?.classList.contains('hidden'), null, { timeout: 20000 });
};
await unirse();
await host.waitForSelector('#room-players button[data-kick]:not([data-ban])', { timeout: 15000 });
const botonesInvitado = await guest.locator('#room-players button[data-kick]').count();
await host.screenshot({ path: path.join(root, 'tools', 'capturas', 'sala-expulsar.png') });
// 1) Echar: el invitado ve el aviso y vuelve a entrar con el mismo código
await host.click('#room-players button[data-kick]:not([data-ban])');
await guest.waitForFunction(() => !window.__escondecosas.session, null, { timeout: 10000 });
const aviso1 = await guest.textContent('#notice-text');
await guest.evaluate(() => document.querySelector('#scr-notice')?.classList.add('hidden'));
await unirse();
const vuelve = await guest.evaluate(() => !!window.__escondecosas.session?.guest);
await host.waitForFunction(() => window.__escondecosas.session.host.connectedCount >= 2, null, { timeout: 15000 });
// 2) Vetar (pide un segundo clic): el invitado no puede volver
await host.waitForSelector('#room-players button[data-ban]');
// Los dos clics seguidos en la misma página (sin pantalla, dos pestañas en 3D van muy lentas)
const pregunta = await host.evaluate(() => {
  const btn = () => document.querySelector('#room-players button[data-ban]');
  btn().click();
  const t = btn().textContent;
  btn().click();
  return t;
});
await guest.waitForFunction(() => !window.__escondecosas.session, null, { timeout: 10000 });
const aviso2 = await guest.textContent('#notice-text');
await guest.evaluate(() => document.querySelector('#scr-notice')?.classList.add('hidden'));
await unirse();
const entraVetado = await guest.evaluate(() => !!window.__escondecosas.session?.guest);
const aviso3 = await guest.textContent('#notice-text');
const quitar = await host.isVisible('#btn-unban');
await host.screenshot({ path: path.join(root, 'tools', 'capturas', 'sala-vetado.png') });
const r = { botonesInvitado, aviso1, vuelve, pregunta, aviso2, entraVetado, aviso3, quitar };
console.log(JSON.stringify(r, null, 2));
console.log(errores.length ? 'Errores:\n' + errores.join('\n') : 'Sin errores de consola.');
const ok = botonesInvitado === 0 && vuelve && pregunta.includes('Seguro') && !entraVetado && aviso3.includes('vetado') && quitar && !errores.length;
console.log(ok ? 'Todas las comprobaciones han pasado.' : 'ALGO HA FALLADO');
await browser.close();
server.close();
process.exit(ok ? 0 : 1);
