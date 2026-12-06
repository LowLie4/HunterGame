// Comprobación en navegador sin cabeza del marcador de la derecha (sube con un cazador cerca)
// y del botón «Ir a la sala» en la tabla de fin de ronda.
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
await guest.evaluate((c) => window.__escondecosas.joinWithCode(c), code);
await guest.waitForFunction(() => window.__escondecosas.session?.guest, null, { timeout: 15000 });
await host.waitForFunction(() => window.__escondecosas.session.host.connectedCount >= 2, null, { timeout: 15000 });
await host.evaluate(() => { const s = window.__escondecosas.session, r = s.sim.game.rules; r.hideTime = 0.5; r.huntTime = 16; r.endTime = 60; s.host.startRound(); });
await host.waitForFunction(() => window.__escondecosas.session.sim.game.phase === 2, null, { timeout: 15000 });
// El anfitrión pega al cazador junto al objeto (misma sala, a 2 m) y avanza 3 s de partida de golpe
// (en el navegador sin pantalla dibujar dos pestañas es muy lento y la simulación iría a trompicones)
const sumado = await host.evaluate(() => {
  const s = window.__escondecosas.session, g = s.sim.game;
  const ps = [...g.players.values()];
  const h = ps.find((p) => p.team === 1), o = ps.find((p) => p.team === 2);
  const cmd = { mx: 0, mz: 0, yaw: 0, pitch: 0, btn: 0, acts: [] };
  const antes = o.stats.score;
  for (let i = 0; i < 180; i++) { Object.assign(h.body, { x: o.body.x + 2, y: o.body.y, z: o.body.z, vx: 0, vz: 0 }); s.host.tick(cmd); }
  return o.stats.score - antes;
});
// El marcador visible solo se actualiza cada 5 s: el ▲ y los puntos nuevos llegan como mucho en ese tiempo
const t0 = Date.now();
await guest.waitForFunction(() => !!document.querySelector('#board .row-b.rising'), null, { timeout: 9000 });
console.log(`El marcador del invitado se actualizó a los ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const marcador = await guest.textContent('#board');
await guest.screenshot({ path: path.join(root, 'tools', 'capturas', 'marcador.png') });
console.log('Puntos sumados con el cazador cerca:', sumado, '· marcador del invitado:', marcador);
await host.evaluate(() => { window.__escondecosas.session.sim.game.timer = 0.05; });   // acabar ya la ronda
for (let i = 0; i < 40; i++) { await guest.waitForTimeout(1000); const f = [await fase(host), await fase(guest)]; if (f[1] === 3) break; }
await guest.waitForSelector('#btn-to-lobby', { state: 'visible', timeout: 25000 });
await host.waitForSelector('#btn-to-lobby', { state: 'visible', timeout: 25000 });
await guest.screenshot({ path: path.join(root, 'tools', 'capturas', 'fin-invitado.png') });
// Marcas de dónde estaba cada objeto y «Ver dónde estaban»: se puede andar y Esc vuelve a la tabla
const marcas = await guest.evaluate(() => window.__escondecosas.renderer?.revealGroup?.children.length ?? -1);
await guest.click('#btn-explore');
await guest.waitForFunction(() => document.querySelector('#results').classList.contains('hidden') && window.__escondecosas.input.enabled);
const antes = await guest.evaluate(() => { const s = window.__escondecosas.session, p = s.sim.game.players.get(s.localId); return [p.alive, p.body.x, p.body.z]; });
await guest.keyboard.down('w'); await guest.waitForTimeout(1500); await guest.keyboard.up('w');
const despues = await guest.evaluate(() => { const s = window.__escondecosas.session, p = s.sim.game.players.get(s.localId); return [p.alive, p.body.x, p.body.z]; });
// Mirar hacia los demás para la captura
await guest.evaluate(() => {
  const e = window.__escondecosas, s = e.session, me = s.sim.game.players.get(s.localId);
  const o = [...s.sim.game.players.values()].find((p) => p.id !== s.localId);
  e.view.yaw = Math.atan2(-(o.body.x - me.body.x), -(o.body.z - me.body.z));
});
await guest.waitForTimeout(800);
await guest.screenshot({ path: path.join(root, 'tools', 'capturas', 'fin-explorar.png') });
await guest.keyboard.press('Escape');
await guest.waitForTimeout(300);
const tablaOtraVez = await guest.isVisible('#results-box');
console.log({ marcas, antes, despues, movido: Math.hypot(despues[1] - antes[1], despues[2] - antes[2]).toFixed(2), tablaOtraVez });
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
