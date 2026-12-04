// Herramienta de desarrollo: hace capturas del mapa desde varias cámaras fijas para comparar
// la calidad gráfica. No forma parte del juego.
// Uso: node tools/vistas.mjs [calidad: baja|media|alta] [carpeta-de-capturas]
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const quality = process.argv[2] || 'alta';
const outDir = path.resolve(process.argv[3] || path.join(root, 'tools', 'capturas', 'vistas'));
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

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.__escondecosas, null, { timeout: 30000 });
await page.evaluate((q) => {
  window.__escondecosas.renderer.setQuality(q);
  document.querySelectorAll('.screen').forEach((s) => s.classList.add('hidden'));
}, quality);

const L1 = 3.2, L2 = 6.4;
const VIEWS = {
  fachada: { pos: [-13, 3.5, -9], look: [8, 3.5, 5] },
  jardin: { pos: [25, 2.2, 19], look: [12, 2.5, 6] },
  salon: { pos: [10.4, 1.6, 0.8], look: [3, 0.7, 6] },
  cocina: { pos: [11.8, 1.6, 0.8], look: [18, 0.7, 6] },
  recibidor: { pos: [7.4, 1.6, 8.8], look: [1, 1.4, 13] },
  bano: { pos: [14.6, 1.6, 8.6], look: [19, 0.6, 13] },
  dormitorio: { pos: [10.2, L1 + 1.6, 0.8], look: [3, L1 + 0.5, 3.5], focusY: L1 + 0.5 },
  desvan: { pos: [18.5, L2 + 1.6, 12.5], look: [8, L2 + 0.5, 4], focusY: L2 + 0.5 },
};
const report = {};
for (const [name, v] of Object.entries(VIEWS)) {
  await page.evaluate((c) => window.__escondecosas.setDebugCam(c), v);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(outDir, `${name}.png`) });
  report[name] = await page.evaluate(() => window.__escondecosas.renderer.drawCalls);
}
console.log('Llamadas de dibujo por vista (' + quality + '):', JSON.stringify(report));
console.log(errors.length ? 'Errores:\n' + errors.join('\n') : 'Sin errores de consola.');
await browser.close();
server.close();
process.exit(errors.length || Object.values(report).some((n) => n >= 150) ? 1 : 0);
