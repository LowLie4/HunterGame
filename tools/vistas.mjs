// Herramienta de desarrollo: hace capturas del mapa desde varias cámaras fijas para comparar
// la calidad gráfica. No forma parte del juego.
// Uso: node tools/vistas.mjs [calidad: baja|media|alta] [carpeta-de-capturas] [mapa: casa|super|jugueteria|colegio|oficina|barco|granja]
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const quality = process.argv[2] || 'alta';
const mapId = process.argv[4] || 'casa';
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
await page.evaluate(async ([q, id]) => {
  window.__escondecosas.renderer.setQuality(q);
  document.querySelectorAll('.screen').forEach((s) => s.classList.add('hidden'));
  const { getMap } = await import('/js/maps.js');
  if (window.__escondecosas.renderer.map?.id !== id) window.__escondecosas.renderer.loadMap(getMap(id));
}, [quality, mapId]);

const L1 = 3.2, L2 = 6.4;
const ALL_VIEWS = {
  casa: {
    fachada: { pos: [-13, 3.5, -9], look: [8, 3.5, 5] },
    jardin: { pos: [25, 2.2, 19], look: [12, 2.5, 6] },
    salon: { pos: [10.4, 1.6, 0.8], look: [3, 0.7, 6] },
    cocina: { pos: [11.8, 1.6, 0.8], look: [18, 0.7, 6] },
    recibidor: { pos: [7.4, 1.6, 8.8], look: [1, 1.4, 13] },
    bano: { pos: [14.6, 1.6, 8.6], look: [19, 0.6, 13] },
    dormitorio: { pos: [10.2, L1 + 1.6, 0.8], look: [3, L1 + 0.5, 3.5], focusY: L1 + 0.5 },
    desvan: { pos: [18.5, L2 + 1.6, 12.5], look: [8, L2 + 0.5, 4], focusY: L2 + 0.5 },
  },
  super: {
    fachada: { pos: [3, 3, -11], look: [15, 2.5, 0] },
    entrada: { pos: [14, 1.7, 0.6], look: [14, 0.8, 10] },
    pasillo: { pos: [9, 1.6, 6], look: [9, 0.8, 16] },
    cajas: { pos: [27, 2.2, 6.5], look: [14, 0.6, 2] },
    fruteria: { pos: [6, 1.7, 17], look: [1.5, 0.6, 9] },
    almacen: { pos: [28.5, 2.2, 21], look: [12, 1.5, 25] },
    altillo: { pos: [8.4, 3 + 1.6, 21], look: [1, 3.4, 26], focusY: 3.4 },
    muelle: { pos: [33, 2.5, -4], look: [31, 1, 20] },
  },
  jugueteria: {
    calle: { pos: [-2, 2.5, -9], look: [11, 2.5, 0] },
    entrada: { pos: [11, 1.7, 0.6], look: [11, 1.2, 10] },
    castillo: { pos: [7.4, 1.8, 4.4], look: [11, 1, 9] },
    bolas: { pos: [15.2, 1.8, 6.4], look: [19.5, 0.3, 2.8] },
    trastienda: { pos: [20, 1.7, 15.2], look: [8, 1, 16.5] },
    altillo_sur: { pos: [20, 3.4 + 1.6, 4], look: [4, 3.4 + 0.5, 1.5], focusY: 3.9 },
    altillo_norte: { pos: [2.5, 3.4 + 1.6, 13.4], look: [16, 3.4 + 0.6, 16.5], focusY: 3.9 },
    atrio: { pos: [17, 3.4 + 1.7, 4.6], look: [9, 0.5, 11], focusY: 3.9 },
  },
  colegio: {
    fachada: { pos: [4, 3, -12.5], look: [18, 3, 0] },
    vestibulo: { pos: [27.4, 1.7, 5.6], look: [19, 1.2, 1] },
    pasillo: { pos: [27.4, 1.7, 7.5], look: [0, 1.2, 7.5] },
    aula: { pos: [7.5, 1.8, 5.4], look: [0.5, 0.8, 2.5] },
    comedor: { pos: [17.4, 1.8, 0.6], look: [9, 0.6, 4] },
    gimnasio: { pos: [11, 3.4 + 1.7, 8.0], look: [3, 0.5, 12.5], focusY: 0.5 },
    biblioteca: { pos: [19.4, 1.8, 9.6], look: [13, 1, 13] },
    laboratorio: { pos: [19.5, 3.4 + 1.8, 9.6], look: [12.5, 3.9, 12.5], focusY: 3.9 },
    patio: { pos: [27, 3.2, 25.3], look: [10, 1, 16] },
  },
  oficina: {
    fachada: { pos: [8, 3, -8.5], look: [24, 2, 2] },
    sala: { pos: [0.8, 2.3, 11.3], look: [14, 0.6, 3] },
    puestos: { pos: [9.3, 1.6, 0.6], look: [2, 0.9, 6] },
    brazo: { pos: [12.8, 2.2, 12.6], look: [6, 0.6, 21] },
    recepcion: { pos: [29.4, 1.8, 8.0], look: [35, 0.8, 1.5] },
    office: { pos: [7.6, 1.8, 26.6], look: [12, 0.9, 31] },
    azotea: { pos: [1.5, 3.4 + 2.2, 1.0], look: [20, 3.4, 10], focusY: 3.6 },
    aparcamiento: { pos: [42, 3.2, 38], look: [20, 1, 16] },
  },
  barco: {
    muelle: { pos: [6, 4, -13], look: [30, 3, 6] },
    proa: { pos: [70, 9, -10], look: [45, 3, 8] },
    camarotes: { pos: [41.5, 1.7, 8.0], look: [20, 1.2, 8] },
    camarote: { pos: [27.0, 1.7, 6.2], look: [24, 0.6, 1.5] },
    comedor: { pos: [21, 3.4 + 1.8, 3.4], look: [33, 3.4 + 0.6, 11], focusY: 3.9 },
    teatro: { pos: [37, 3.4 + 2.0, 12.6], look: [45, 3.4 + 0.8, 6], focusY: 3.9 },
    piscina: { pos: [16.5, 6.8 + 2.5, 12.5], look: [30, 6.8, 6], focusY: 7.2 },
    puente: { pos: [39.6, 6.8 + 1.8, 12.6], look: [45.5, 6.8 + 0.8, 5], focusY: 7.2 },
    maquinas: { pos: [11.4, 1.8, 14.8], look: [3, 0.8, 4], focusY: 0.5 },
  },
  granja: {
    entrada: { pos: [30, 4, -7], look: [30, 2, 20] },
    patio: { pos: [20, 3, 16], look: [40, 2, 28] },
    granero: { pos: [43, 1.8, 23], look: [30, 1.5, 34], focusY: 0.5 },
    pajar: { pos: [32.5, 3 + 1.7, 23], look: [27, 3.4, 33], focusY: 3.4 },
    casa: { pos: [17.3, 1.7, 4.6], look: [9, 0.8, 12], focusY: 0.5 },
    dormitorio: { pos: [10, 3 + 1.7, 9.6], look: [15, 3.5, 13.5], focusY: 3.4 },
    azotea: { pos: [7, 6 + 1.8, 13], look: [18, 6, 4], focusY: 6.4 },
    huerto: { pos: [3, 3, 23], look: [16, 0.5, 36] },
    corrales: { pos: [46, 3.5, 0], look: [55, 0.5, 20] },
  },
};
const VIEWS = ALL_VIEWS[mapId];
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
