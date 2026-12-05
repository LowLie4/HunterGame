// Comprobación en navegador sin cabeza del botón «Ir a la sala» en la tabla de fin de ronda.
// Dos pestañas en la misma sala con el transporte local (?red=local). Solo herramienta de desarrollo.
// Uso: node tools/check-fin.mjs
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
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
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
await guest.evaluate((c) => window.__escondecosas.joinWithCode(c), code);
await guest.waitForFunction(() => window.__escondecosas.session?.guest, null, { timeout: 15000 });
await host.waitForFunction(() => window.__escondecosas.session.host.connectedCount >= 2, null, { timeout: 15000 });
await host.evaluate(() => { const s = window.__escondecosas.session, r = s.sim.game.rules; r.hideTime = 0.5; r.huntTime = 1; r.endTime = 60; s.host.startRound(); });
for (let i = 0; i < 20; i++) { await guest.waitForTimeout(1000); const f = [await fase(host), await fase(guest)]; if (i % 4 === 0) console.log('fases', f); if (f[1] === 3) break; }
await guest.waitForSelector('#btn-to-lobby', { state: 'visible', timeout: 10000 });
await host.waitForSelector('#btn-to-lobby', { state: 'visible', timeout: 10000 });
await guest.screenshot({ path: path.join(root, 'tools', 'capturas', 'fin-invitado.png') });
await guest.click('#btn-to-lobby');
await host.waitForFunction(() => /listos/.test(document.querySelector('#btn-to-lobby-txt')?.textContent || ''), null, { timeout: 5000 });
const txtInv = await guest.textContent('#btn-to-lobby-txt');
const txtAnf = await host.textContent('#btn-to-lobby-txt');
await host.screenshot({ path: path.join(root, 'tools', 'capturas', 'fin-anfitrion.png') });
await host.click('#btn-to-lobby');
await guest.waitForFunction(() => window.__escondecosas.session.sim.game.phase === 0, null, { timeout: 5000 });
await guest.waitForTimeout(500);
console.log({ txtInv, txtAnf, faseAnf: await fase(host), faseInv: await fase(guest), salaVisible: await guest.isVisible('#scr-room').catch(() => '?') });
console.log(errores.length ? 'Errores: ' + errores.join(' | ') : 'Sin errores de consola.');
await browser.close();
server.close();
