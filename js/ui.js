// Interfaz: pantallas, HUD, avisos y ajustes guardados.
import { PLAYER_COLORS, HATS } from './models.js';
import { CHANGELOG, VERSION } from './version.js';
import { MAP_IDS, MAP_INFO } from './maps.js';
import { turnServers } from './protocol.js';

export const $ = (s) => document.querySelector(s);
export const $$ = (s) => [...document.querySelectorAll(s)];

// ---------------------------------------------------------------------------
// Perfil y ajustes (localStorage)
// ---------------------------------------------------------------------------
const LS_PROFILE = 'escondecosas.perfil';
const LS_SETTINGS = 'escondecosas.ajustes';

function load(key, def) {
  try { return { ...def, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { return { ...def }; }
}
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* modo privado */ } }

const NOMBRES = ['Tetera', 'Calcetín', 'Cojín', 'Zapatilla', 'Ovillo', 'Patito', 'Galleta', 'Botón', 'Tostada', 'Pompón'];
const ADJ = ['Veloz', 'Tímido', 'Saltarín', 'Risueño', 'Valiente', 'Despistado', 'Feliz', 'Curioso'];

export function loadProfile() {
  const p = load(LS_PROFILE, {});
  if (!p.id) p.id = 'j' + Math.random().toString(36).slice(2, 10);
  if (!p.name) p.name = NOMBRES[Math.floor(Math.random() * NOMBRES.length)] + ' ' + ADJ[Math.floor(Math.random() * ADJ.length)];
  if (p.color === undefined) p.color = Math.floor(Math.random() * PLAYER_COLORS.length);
  if (p.hat === undefined) p.hat = 0;
  save(LS_PROFILE, p);
  return p;
}
export const saveProfile = (p) => save(LS_PROFILE, p);

export const DEFAULT_SETTINGS = { quality: 'media', sens: 1, fov: 75, invertY: false, master: 0.8, sfx: 0.9, music: 0.5, fps: false, map: 'casa', post: true };
export function loadSettings() {
  const s = load(LS_SETTINGS, DEFAULT_SETTINGS);
  if (!['baja', 'media', 'alta'].includes(s.quality)) s.quality = 'media';
  return s;
}
export const saveSettings = (s) => save(LS_SETTINGS, s);

// ---------------------------------------------------------------------------
// Pantallas
// ---------------------------------------------------------------------------
const stack = [];
export function show(name) {
  $$('#screens .screen').forEach((s) => s.classList.add('hidden'));
  if (name) $('#scr-' + name).classList.remove('hidden');
  stack.length = 0;
  if (name) stack.push(name);
}
export function push(name) {
  const cur = stack[stack.length - 1];
  if (cur) $('#scr-' + cur).classList.add('hidden');
  stack.push(name);
  $('#scr-' + name).classList.remove('hidden');
}
export function back() {
  const cur = stack.pop();
  if (cur) $('#scr-' + cur).classList.add('hidden');
  const prev = stack[stack.length - 1];
  if (prev) $('#scr-' + prev).classList.remove('hidden');
  return prev;
}
export const current = () => stack[stack.length - 1] || null;

// ---------------------------------------------------------------------------
// Menú: perfil, mapas, ajustes, novedades
// ---------------------------------------------------------------------------
export function buildProfile(profile, onChange) {
  const name = $('#inp-name');
  name.value = profile.name;
  name.addEventListener('input', () => { profile.name = name.value.trim().slice(0, 16) || 'Jugador'; onChange(); });
  const colors = $('#colors');
  colors.innerHTML = '';
  PLAYER_COLORS.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'swatch' + (i === profile.color ? ' sel' : '');
    b.style.background = c;
    b.title = 'Color ' + (i + 1);
    b.onclick = () => { profile.color = i; $$('.swatch').forEach((x, k) => x.classList.toggle('sel', k === i)); onChange(); };
    colors.appendChild(b);
  });
  const hats = $('#hats');
  hats.innerHTML = '';
  HATS.forEach((h, i) => {
    const b = document.createElement('button');
    b.className = 'chip' + (i === profile.hat ? ' sel' : '');
    b.textContent = h;
    b.onclick = () => { profile.hat = i; $$('.chip').forEach((x, k) => x.classList.toggle('sel', k === i)); onChange(); };
    hats.appendChild(b);
  });
}

const MAP_THUMBS = {
  casa: 'linear-gradient(180deg,#5ab8ff 0 45%,#ffd9b3 45% 75%,#6cd06a 75%)',
  super: 'linear-gradient(180deg,#9fd8ff 0 40%,#ffffff 40% 70%,#9aa5b1 70%)',
  jugueteria: 'linear-gradient(180deg,#1b1538 0 50%,#9b6bf2 50% 75%,#ff8fc1 75%)',
  colegio: 'linear-gradient(180deg,#58b4ff 0 40%,#e0664a 40% 70%,#4fae7a 70%)',
  oficina: 'linear-gradient(180deg,#5fb0f0 0 35%,#e9edf0 35% 70%,#9fb0bd 70%)',
  barco: 'linear-gradient(180deg,#4fa8f0 0 30%,#fff8ee 30% 58%,#1f4f8f 58% 70%,#2f9bd6 70%)',
  granja: 'linear-gradient(180deg,#5fb0f0 0 35%,#c8473f 35% 60%,#f0cf6a 60% 72%,#8fd27e 72%)',
};

export function buildMaps(container, selected, onPick) {
  container.innerHTML = '';
  for (const id of MAP_IDS) {
    const info = MAP_INFO[id];
    const b = document.createElement('button');
    b.className = 'map-card' + (id === selected ? ' sel' : '');
    b.disabled = !info.ready;
    b.innerHTML = `<div class="thumb" style="background:${MAP_THUMBS[id]}"></div><b>${info.name}</b><small>${info.ready ? info.desc : 'Próximamente'}</small>`;
    b.onclick = () => { container.querySelectorAll('.map-card').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); onPick(id); };
    container.appendChild(b);
  }
}

export function buildChangelog() {
  $('#ver').textContent = 'Versión ' + VERSION;
  $('#changelog').innerHTML = CHANGELOG.map((c) =>
    `<h3>${c.version} · ${c.title}</h3><small class="muted">${c.date}</small><ul>${c.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('');
}

export function bindSettings(settings, apply) {
  const seg = $('#set-quality');
  const mark = () => $$('#set-quality button').forEach((b) => b.classList.toggle('sel', b.dataset.v === settings.quality));
  mark();
  seg.onclick = (e) => { const v = e.target.dataset.v; if (!v) return; settings.quality = v; mark(); apply('quality'); };
  const ranges = [['sens', (v) => v.toFixed(2)], ['fov', (v) => v + '°'], ['master', pct], ['sfx', pct], ['music', pct]];
  for (const [k, fmt] of ranges) {
    const el = $('#set-' + k), out = $('#set-' + k + '-v');
    el.value = settings[k];
    out.textContent = fmt(+el.value);
    el.oninput = () => { settings[k] = +el.value; out.textContent = fmt(+el.value); apply(k); };
  }
  const inv = $('#set-invert');
  inv.checked = settings.invertY;
  inv.onchange = () => { settings.invertY = inv.checked; apply('invertY'); };
  const post = $('#set-post');
  post.checked = settings.post !== false;
  post.onchange = () => { settings.post = post.checked; apply('post'); };
  const fps = $('#set-fps');
  fps.checked = settings.fps;
  fps.onchange = () => { settings.fps = fps.checked; apply('fps'); };
  // Servidor TURN propio (opcional)
  const turn = settings.turn || (settings.turn = { url: '', user: '', pass: '' });
  const tu = $('#set-turn-url'), tus = $('#set-turn-user'), tp = $('#set-turn-pass'), st = $('#set-turn-state');
  tu.value = turn.url || ''; tus.value = turn.user || ''; tp.value = turn.pass || '';
  const state = () => {
    const ok = turnServers(turn, false).length > 0;
    st.textContent = !turn.url ? 'Sin servidor propio: se usará solo el público.'
      : ok ? 'Servidor propio guardado. Se usará al crear o entrar en una sala.' : 'La dirección debe empezar por turn: o turns:';
  };
  const upd = () => { turn.url = tu.value.trim(); turn.user = tus.value.trim(); turn.pass = tp.value; state(); apply('turn'); };
  tu.oninput = tus.oninput = tp.oninput = upd;
  state();
}
const pct = (v) => Math.round(v * 100) + '%';

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
export function toast(text, color = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + color;
  t.textContent = text;
  const box = $('#toasts');
  box.appendChild(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => t.remove(), 2300);
}

export function feed(html) {
  const d = document.createElement('div');
  d.innerHTML = html;
  const box = $('#killfeed');
  box.prepend(d);
  while (box.children.length > 5) box.lastChild.remove();
  setTimeout(() => d.remove(), 7000);
}

export function flashDamage() {
  const d = $('#damage');
  d.classList.add('show');
  requestAnimationFrame(() => requestAnimationFrame(() => d.classList.remove('show')));
}

export function hitMarker() {
  const h = $('#hitmarker');
  h.classList.remove('show');
  void h.offsetWidth;
  h.classList.add('show');
}

export function fmtTime(s) {
  if (!isFinite(s)) return '∞';
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// Pequeña caché para no tocar el DOM si nada cambia
const last = {};
export function setText(sel, v) { if (last[sel] !== v) { last[sel] = v; $(sel).textContent = v; } }
export function setHTML(sel, v) { if (last['h' + sel] !== v) { last['h' + sel] = v; $(sel).innerHTML = v; } }
export function toggle(sel, cls, on) { const el = $(sel); if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on); }
