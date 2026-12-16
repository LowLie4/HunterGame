// Punto de entrada: estados de pantalla, bucle de juego (física a 60 Hz con paso fijo), entrada, HUD
// y unión con la sala multijugador (anfitrión o invitado).
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import * as S from './sim.js';
import { TEAM, PHASE, EV, WEAPONS, PHASE_NAMES } from './game.js';
import * as G from './game.js';
import { PROPS, WHISTLES, moveNoise, propBodySize } from './props.js';
import { getMap } from './maps.js';
import { soundThrough } from './acoustics.js';
import { DT, raycastWorld } from './physics.js';
import { PLAYER_COLORS } from './models.js';
import * as P from './protocol.js';
import { HostRoom, GuestRoom, CLOSE_TEXT } from './online.js';
import { openTransport } from './net.js';
import * as UI from './ui.js';

const { $ } = UI;
const profile = UI.loadProfile();
const settings = UI.loadSettings();
const canvas = $('#game');
const input = new Input(canvas);
const audio = new AudioSys();

let renderer = null;
// session: { mode: 'practice' | 'host' | 'guest', practice, sim, localId, paused, host?, guest?, code?, lastPhase, specId }
let session = null;
const view = { yaw: 0, pitch: 0 };
let acc = 0, alpha = 0, lastTime = performance.now();
let aimIdx = -1;
let menuAngle = 0;
let debugCam = null;          // { pos, look, focusY } solo para capturas automáticas
const prev = new Map();       // posiciones del paso anterior para interpolar
const noiseTrack = new Map(); // distancia recorrida para el ruido al moverse
const renderHidden = new Set();
const fpsMeter = { t: 0, n: 0, fps: 0 };
let joinToken = null;         // para cancelar una conexión en curso
let pendingGuest = null;
let roomRefresh = 0;

const isOnline = () => !!session && session.mode !== 'practice';
const local = () => session && session.sim.game.players.get(session.localId);
const colorOf = (p) => PLAYER_COLORS[(p?.color ?? 0) % PLAYER_COLORS.length];

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------
function boot() {
  try {
    renderer = new Renderer(canvas, settings.quality);
  } catch (err) {
    console.error(err);
    UI.show('loading');
    $('#loading-text').textContent = 'Tu navegador no puede mostrar gráficos 3D (WebGL 2). Prueba con otro navegador o actualiza el tuyo.';
    return;
  }
  renderer.setFov(settings.fov);
  applySettings();
  renderer.loadMap(getMap(availableMap(settings.map)));

  UI.buildProfile(profile, () => UI.saveProfile(profile));
  UI.buildChangelog();
  UI.buildMaps($('#practice-maps'), availableMap(settings.map), (id) => { settings.map = id; UI.saveSettings(settings); });
  UI.bindSettings(settings, (k) => { UI.saveSettings(settings); applySettings(k); });
  bindMenu();
  bindOnline();
  UI.show('menu');
  // Enlace directo a una sala: …#sala=ABCDE
  const m = /sala=([a-z]{5})/i.exec(location.hash);
  if (m) { $('#inp-code').value = m[1].toUpperCase(); UI.push('join'); }

  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('pagehide', () => { if (session?.host) session.host.close(); if (session?.guest) session.guest.leave(); });
  input.on(onAction);
  requestAnimationFrame(frame);
  startBackgroundClock();
  setInterval(backgroundTick, 250);  // por si el Worker no está disponible
  // Gancho para pruebas automáticas en el navegador (herramienta de desarrollo)
  window.__escondecosas = { get session() { return session; }, renderer, view, startPractice, input, audio, setDebugCam: (c) => { debugCam = c; }, createRoom, joinWithCode, leaveOnline, sendChat };
}

function availableMap(id) {
  try { getMap(id); return id; } catch { return 'casa'; }
}

function applySettings(k) {
  if (!k || k === 'quality') { if (k) renderer.setQuality(settings.quality); }
  if (!k || k === 'fov') renderer.setFov(settings.fov);
  if (!k || k === 'post') renderer.setPost(settings.post !== false);
  input.sens = settings.sens;
  input.invertY = settings.invertY;
  audio.setVolumes({ master: settings.master, sfx: settings.sfx, music: settings.music });
  UI.toggle('#debug', 'hidden', !settings.fps);
}

function bindMenu() {
  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); audio.init(); audio.play('clic'); UI.push(go.dataset.go); if (go.dataset.go === 'join') setTimeout(() => $('#inp-code').focus(), 50); return; }
    if (e.target.closest('[data-back]')) { audio.play('clic'); UI.back(); return; }
    const pr = e.target.closest('[data-practice]');
    if (pr) { audio.init(); audio.play('clic'); startPractice(+pr.dataset.practice); }
    if (e.target.closest('#btn-to-lobby')) goToLobby();
    if (e.target.closest('#btn-explore')) { audio.play('clic'); exploreEnd(); }
  });
  document.addEventListener('mouseover', (e) => { if (e.target.closest('.btn:not(:disabled)')) audio.play('hover'); });
  $('#btn-resume').onclick = () => { audio.play('clic'); resume(); };
  $('#btn-switch').onclick = () => {
    if (!session || !session.practice) return;
    const me = local();
    S.startPractice(session.sim, session.localId, me.team === TEAM.HUNTER ? TEAM.PROP : TEAM.HUNTER);
    view.pitch = 0;
    resume();
  };
  $('#btn-quit').onclick = () => { audio.play('clic'); quit(); };
  canvas.addEventListener('click', () => {
    if (session && !input.locked && input.enabled) { audio.init(); input.lock(); }
    else if (session && session.sim.game.phase === PHASE.END && !input.locked) exploreEnd();
  });
}

// ---------------------------------------------------------------------------
// Partida de práctica (un jugador, sin rivales)
// ---------------------------------------------------------------------------
function startPractice(team) {
  const map = getMap(availableMap(settings.map));
  const sim = S.createSim({ mapId: map.id, practice: true, seed: (Math.random() * 1e9) | 0 });
  S.addPlayer(sim, { id: profile.id, name: profile.name, color: profile.color, hat: profile.hat });
  S.startPractice(sim, profile.id, team);
  sim.events.length = 0;
  session = { mode: 'practice', practice: true, sim, localId: profile.id, paused: false, lastPhase: sim.game.phase };
  useMap(sim);
  view.yaw = 0; view.pitch = 0;
  acc = 0;
  UI.show(null);
  $('#hud').classList.remove('hidden');
  input.enabled = true;
  input.lock();
  audio.play('empieza');
  UI.toast(team === TEAM.HUNTER ? '¡A cazar! Ojo: disparar a objetos te quita vida' : '¡Escóndete! Apunta a un objeto y pulsa E', team === TEAM.HUNTER ? 'red' : '');
}

// Prepara el dibujo para el mapa de una simulación (y limpia restos de la anterior)
function useMap(sim) {
  if (renderer.map !== sim.map) renderer.loadMap(sim.map);
  for (const idx of renderHidden) renderer.setPropHidden(idx, false);
  renderHidden.clear();
  renderer.clearSplats();
  renderer.world = sim.world;
  prev.clear();
  noiseTrack.clear();
}

// ¿Está el jugador dentro de la partida (no en la sala ni en la tabla final)?
function inGame() {
  if (!session) return false;
  if (session.practice) return true;
  return P.phaseIsPlaying(session.sim.game.phase);
}

function pause() {
  if (!session || session.paused) return;
  session.paused = true;
  input.enabled = false;
  closeChat();
  UI.show('pause');
  $('#btn-switch').classList.toggle('hidden', !session.practice);
  $('#quit-label').textContent = session.mode === 'host' ? 'Cerrar la sala' : session.mode === 'guest' ? 'Salir de la sala' : 'Salir al menú';
}

function resume() {
  if (!session) return;
  UI.show(null);
  input.lock();
  // Si el navegador no deja capturar el ratón, se sigue igualmente
  session.paused = false;
  input.enabled = inGame();
}

function quit() {
  if (isOnline()) { leaveOnline(); return; }
  session = null;
  cleanupGame();
  UI.show('menu');
}

function cleanupGame() {
  input.enabled = false;
  input.unlock();
  closeChat();
  $('#hud').classList.add('hidden');
  $('#results').classList.add('hidden');
  $('#scores').classList.add('hidden');
  renderer.syncPlayers([], 0, null);
  renderer.showViewModel(false);
  renderer.setOutline(-1);
  renderer.setReveal(null);
  revealIds = null;
  $('#end-hint').classList.add('hidden');
}

// ---------------------------------------------------------------------------
// Multijugador: crear sala, unirse, sala de espera
// ---------------------------------------------------------------------------
function bindOnline() {
  $('#btn-create').onclick = () => { audio.init(); audio.play('clic'); createRoom(); };
  $('#join-form').onsubmit = (e) => {
    e.preventDefault();
    audio.init();
    const code = P.normalizeCode($('#inp-code').value);
    if (!code) { $('#join-error').textContent = 'El código tiene 5 letras (sin I ni O).'; audio.play('nocabe'); return; }
    $('#join-error').textContent = '';
    audio.play('clic');
    joinWithCode(code);
  };
  $('#inp-code').addEventListener('input', () => { $('#join-error').textContent = ''; });
  $('#btn-cancel').onclick = () => {
    audio.play('clic');
    joinToken = null;
    if (pendingGuest) { pendingGuest.leave(); pendingGuest = null; }
    UI.show('menu');
  };
  $('#btn-notice').onclick = () => { audio.play('clic'); UI.show('menu'); };
  $('#btn-leave').onclick = () => { audio.play('clic'); leaveOnline(); };
  $('#btn-start').onclick = () => {
    if (session?.mode !== 'host') return;
    if (session.host.startRound()) { audio.play('clic'); input.lock(); }
  };
  // Echar o vetar a un jugador desde la lista de la sala (solo el anfitrión). Vetar pide un segundo clic.
  $('#room-players').onclick = (e) => {
    const b = e.target.closest('button[data-kick]');
    if (!b || session?.mode !== 'host') return;
    const id = b.dataset.kick, ban = b.dataset.ban === '1';
    const p = session.sim.game.players.get(id);
    if (!p) return;
    if (ban && !(banAsk && banAsk.id === id && performance.now() < banAsk.until)) {
      banAsk = { id, until: performance.now() + 4000 };
      audio.play('clic');
      refreshRoom(false);
      return;
    }
    banAsk = null;
    if (session.host.kick(id, ban)) {
      audio.play('clic');
      UI.toast(ban ? `${p.name} ha sido vetado en esta sala` : `${p.name} ha sido expulsado (puede volver a entrar)`, ban ? 'red' : 'blue');
    }
    refreshRoom(false);
  };
  $('#btn-unban').onclick = () => {
    if (session?.mode !== 'host') return;
    session.host.unbanAll();
    audio.play('clic');
    UI.toast('Se han quitado los vetos de la sala', 'blue');
    refreshRoom(false);
  };
  $('#btn-copy').onclick = () => {
    if (!session?.code) return;
    const url = location.origin + location.pathname + location.search + '#sala=' + session.code;
    const done = (ok) => { $('#btn-copy').textContent = ok ? '¡Copiado!' : session.code; setTimeout(() => { $('#btn-copy').textContent = 'Copiar enlace'; }, 1600); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => done(true), () => done(false));
    else done(false);
  };
  $('#room-time').onclick = (e) => {
    const v = +e.target.dataset.v;
    if (!v || session?.mode !== 'host') return;
    session.host.setHuntTime(v);
    settings.huntTime = v;
    UI.saveSettings(settings);
    audio.play('clic');
    refreshRoom(true);
  };
  $('#room-chat').onsubmit = (e) => {
    e.preventDefault();
    const inp = $('#room-chat-input');
    if (inp.value.trim()) sendChat(inp.value, -1);
    inp.value = '';
  };
  $('#chat-form').onsubmit = (e) => {
    e.preventDefault();
    const inp = $('#chat-input');
    if (inp.value.trim()) sendChat(inp.value, -1);
    closeChat();
  };
  $('#chat-input').addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.preventDefault(); closeChat(); } });
  $('#chat-input').addEventListener('blur', () => closeChat());
}

function showConnect(text, sub) {
  $('#connect-text').textContent = text;
  $('#connect-sub').textContent = sub || 'Buscando a los demás jugadores por internet. Puede tardar unos segundos.';
  UI.show('connect');
}

function notice(title, text) {
  $('#notice-title').textContent = title;
  $('#notice-text').textContent = text;
  UI.show('notice');
}

async function createRoom() {
  if (session) return;
  const code = P.makeRoomCode();
  const token = joinToken = {};
  showConnect('Creando la sala…', 'Preparando la conexión entre jugadores.');
  let t;
  try { t = await openTransport(code, P.turnServers(settings.turn)); } catch (err) {
    console.error(err);
    notice('No se ha podido crear la sala', 'Tu navegador no ha podido abrir la conexión multijugador. Prueba a recargar la página.');
    return;
  }
  if (joinToken !== token) { t.leave(); return; }
  joinToken = null;
  const huntTime = [180, 210, 240].includes(settings.huntTime) ? settings.huntTime : 210;
  const host = new HostRoom({ transport: t, code, profile, mapId: availableMap(settings.map), huntTime });
  host.onChat = chatMessage;
  let avisado = 0;
  t.onIceFailure(() => {
    if (performance.now() - avisado < 20000) return;
    avisado = performance.now();
    UI.toast('Alguien encuentra la sala pero no logra conectar. Mira Ajustes → Conexión multijugador.', 'red');
  });
  beginOnline({ mode: 'host', host, sim: host.sim, localId: profile.id, code });
}

async function joinWithCode(code) {
  if (session) return;
  const token = joinToken = {};
  showConnect(`Buscando la sala ${code}…`);
  let t;
  try { t = await openTransport(code, P.turnServers(settings.turn)); } catch (err) {
    console.error(err);
    notice('No se ha podido entrar', 'Tu navegador no ha podido abrir la conexión multijugador. Prueba a recargar la página.');
    return;
  }
  if (joinToken !== token) { t.leave(); return; }
  const guest = pendingGuest = new GuestRoom({ transport: t, code, profile });
  try {
    await guest.connect(25000);
  } catch (err) {
    guest.leave();
    if (joinToken !== token) return;
    joinToken = null; pendingGuest = null;
    const msg = err.message === 'timeout' && t.iceFailed()
      ? `La sala ${code} existe, pero vuestros ordenadores no han podido conectarse directamente (pasa con algunos routers y redes). `
        + 'Configura un servidor TURN en Ajustes → Conexión multijugador (basta con que lo tenga uno de los dos, mejor ambos) y vuelve a probar.'
      : err.message === 'timeout'
      ? `No se encuentra la sala ${code}. Comprueba el código y que quien la creó siga dentro.`
      : P.REJECT_REASONS[err.message] || 'No se ha podido entrar en la sala.';
    notice('No se ha podido entrar', msg);
    return;
  }
  if (joinToken !== token) { guest.leave(); return; }
  joinToken = null; pendingGuest = null;
  guest.onChat = chatMessage;
  guest.onRoster = () => refreshRoom(false);
  guest.onRoom = (room, changed) => { if (changed) useMap(guest.sim); refreshRoom(true); };
  guest.onClose = (reason) => {
    session = null;
    cleanupGame();
    $('#chat').classList.add('hidden');
    notice('Sala cerrada', CLOSE_TEXT[reason] || 'La sala se ha cerrado.');
    audio.play('derrota');
  };
  beginOnline({ mode: 'guest', guest, sim: guest.sim, localId: guest.localId, code });
}

function beginOnline(s) {
  session = { ...s, practice: false, paused: false, lastPhase: -1, specId: null };
  useMap(s.sim);
  $('#chat-log').innerHTML = '';
  $('#chat').classList.remove('hidden');
  $('#room-chat-input').value = '';
  acc = 0;
  audio.play('mensaje');
}

function leaveOnline() {
  if (!session) return;
  if (session.host) session.host.close();
  if (session.guest) session.guest.leave();
  session = null;
  cleanupGame();
  $('#chat').classList.add('hidden');
  UI.show('menu');
}

// Cambios de fase de la sala: sala de espera ↔ partida ↔ tabla de la ronda
function syncPhase() {
  const ph = session.sim.game.phase;
  if (ph === session.lastPhase) return;
  const old = session.lastPhase;
  session.lastPhase = ph;
  const me = local();
  if (ph === PHASE.LOBBY) {
    session.paused = false;
    cleanupGame();
    $('#chat').classList.add('lobby');
    UI.show('room');
    refreshRoom(true);
    return;
  }
  $('#chat').classList.remove('lobby');
  if (P.phaseIsPlaying(ph) && !P.phaseIsPlaying(old)) {
    // Empieza una ronda (o se entra con ella ya empezada)
    if (!session.paused) UI.show(null);
    $('#hud').classList.remove('hidden');
    $('#results').classList.add('hidden');
    input.enabled = !session.paused;
    input.lock();
    renderer.clearSplats();
    view.yaw = 0; view.pitch = 0;
    prev.clear();
    session.specId = null;
    if (old !== -1 || ph === PHASE.HIDE) audio.play('empieza');
    if (!me || me.team === TEAM.NONE) UI.toast('Estás mirando: juegas en la siguiente ronda', 'blue');
    else if (me.team === TEAM.HUNTER) UI.toast('Eres CAZADOR: espera con los ojos cerrados', 'red');
    else UI.toast('Eres un OBJETO: ¡escóndete! (E para transformarte)');
    if (!input.locked) setTimeout(() => { if (session && !input.locked && inGame()) UI.toast('Haz clic en la pantalla para mirar con el ratón', 'blue'); }, 1500);
  }
  if (P.phaseIsPlaying(ph)) { renderer.setReveal(null); revealIds = null; }
  if (ph === PHASE.END) {
    input.enabled = false;
    lobbyAsked = false;
    input.unlock();   // ratón libre para poder pulsar «Ir a la sala»
    applyReveal();
    closeChat();
    if (!session.paused) UI.show(null);
    $('#hud').classList.remove('hidden');
    showResults();
    const w = session.sim.game.winner;
    audio.play(me && me.team !== TEAM.NONE && me.team === w ? 'victoria' : 'derrota');
  }
}

let banAsk = null;   // { id, until }: «Vetar» pulsado una vez, esperando confirmación

function refreshRoom(full) {
  if (!isOnline()) return;
  const sim = session.sim, g = sim.game;
  const isHost = session.mode === 'host';
  UI.setText('#room-code', session.code);
  const hostId = isHost ? session.localId : [...g.players.values()].find((p) => p.isHost)?.id;
  const list = [...g.players.values()].filter((p) => p.connected).sort((a, b) => a.joinOrder - b.joinOrder);
  UI.setText('#room-count', `${list.length}/${P.MAX_PLAYERS}`);
  UI.setHTML('#room-players', list.map((p) =>
    `<li class="${p.id === session.localId ? 'me' : ''}"><span class="dot" style="background:${colorOf(p)}"></span>` +
    `<span class="name">${UI.esc(p.name)}${p.id === session.localId ? ' (tú)' : ''}</span>` +
    `${p.id === hostId ? '<svg title="Anfitrión"><use href="#i-crown"/></svg>' : ''}<span class="pts">${p.total} pts</span>` +
    (isHost && p.id !== session.localId
      ? `<button class="kick" data-kick="${UI.esc(p.id)}" title="Echar de la sala (podrá volver a entrar)">Echar</button>` +
        `<button class="kick ban${banAsk && banAsk.id === p.id && performance.now() < banAsk.until ? ' ask' : ''}" data-kick="${UI.esc(p.id)}" data-ban="1" title="Vetar: no podrá volver a entrar en esta sala">` +
        `${banAsk && banAsk.id === p.id && performance.now() < banAsk.until ? '¿Seguro?' : 'Vetar'}</button>`
      : '') + '</li>').join(''));
  const vetos = isHost ? session.host.banned.size : 0;
  UI.toggle('#btn-unban', 'hidden', !vetos);
  if (vetos) UI.setText('#btn-unban', vetos === 1 ? 'Quitar el veto (1)' : `Quitar los vetos (${vetos})`);
  if (full) {
    UI.buildMaps($('#room-maps'), sim.map.id, (id) => {
      if (session?.mode !== 'host') return;
      if (session.host.setMap(id)) {
        settings.map = id; UI.saveSettings(settings);
        useMap(session.sim);
        audio.play('clic');
      }
      refreshRoom(true);
    });
  }
  $('#room-maps').classList.toggle('locked', !isHost);
  if (!isHost) for (const b of document.querySelectorAll('#room-maps .map-card')) b.disabled = true;
  const huntTime = isHost ? g.rules.huntTime : session.guest.room?.huntTime;
  for (const b of document.querySelectorAll('#room-time button')) b.classList.toggle('sel', +b.dataset.v === huntTime);
  $('#room-time').classList.toggle('locked', !isHost);
  $('#btn-start').classList.toggle('hidden', !isHost);
  if (isHost) $('#btn-start').disabled = !session.host.canStart();
  const hostName = g.players.get(hostId)?.name ?? 'el anfitrión';
  UI.setText('#room-wait', isHost ? (list.length < 2 ? 'Hacen falta al menos 2 jugadores' : g.round ? `Ronda ${g.round} terminada` : '¡Todo listo!')
    : `Esperando a que ${hostName} empiece la ronda…`);
  UI.setText('#room-hint', isHost ? 'Pasa este código a tus amigos: entran con «Unirse con código» (o con el enlace).'
    : `Estás en la sala de ${hostName}. Solo el anfitrión elige mapa y duración.`);
}

// ---------------------------------------------------------------------------
// Chat y frases rápidas
// ---------------------------------------------------------------------------
function sendChat(text, phrase) {
  if (!isOnline()) return;
  if (session.host) session.host.chat(text, phrase);
  else session.guest.chat(text, phrase);
}

function chatMessage(id, text, phrase) {
  if (!session) return;
  const p = session.sim.game.players.get(id);
  const d = document.createElement('div');
  const body = phrase >= 0 ? `<span class="phrase">${UI.esc(P.PHRASES[phrase] ?? '')}</span>` : UI.esc(text);
  d.innerHTML = `<b style="color:${colorOf(p)}">${UI.esc(p?.name ?? '?')}:</b>${body}`;
  const log = $('#chat-log');
  log.appendChild(d);
  while (log.children.length > 8) log.firstChild.remove();
  setTimeout(() => d.classList.add('old'), 10000);
  if (id !== session.localId) audio.play('mensaje');
}

function openChat() {
  if (!isOnline() || input.typing) return;
  input.typing = true;
  input.keys.clear();
  input.mouse.left = input.mouse.right = false;
  $('#chat').classList.add('open');
  $('#chat-form').classList.remove('hidden');
  const inp = $('#chat-input');
  inp.value = '';
  setTimeout(() => inp.focus(), 0);
}

function closeChat() {
  if (!input.typing) return;
  input.typing = false;
  $('#chat').classList.remove('open');
  $('#chat-form').classList.add('hidden');
  $('#chat-input').blur();
  canvas.focus();
}

// ---------------------------------------------------------------------------
// Entrada: acciones de un toque
// ---------------------------------------------------------------------------
const pendingActs = [];
function onAction(a) {
  if (a === 'unlocked') { closeChat(); if (session && !session.paused && inGame()) pause(); else showEndTable(); return; }
  if (a === 'locked') { if (session && session.paused) { UI.show(null); session.paused = false; input.enabled = inGame(); } return; }
  if (a === 'pause' || a === 'escape') {
    if (session && !session.paused && inGame()) { input.unlock(); pause(); }
    else if (session && session.sim.game.phase === PHASE.END) { input.unlock(); showEndTable(); }
    return;
  }
  if (a === 'scores') { if (session && !session.paused) showScores(true); return; }
  if (a === 'scoresUp') { showScores(false); return; }
  if (!session || session.paused || !input.enabled) return;
  if (a === 'chat') { openChat(); return; }
  if (a.startsWith('phrase')) { sendChat('', +a.slice(6) - 1); return; }
  const me = local();
  if (!me) return;
  if (spectating(me)) {
    if (a === 'primary' || a === 'use') { session.specId = nextSpectate(1); audio.play('clic'); }
    return;
  }
  switch (a) {
    case 'primary': if (me.team === TEAM.PROP) pendingActs.push({ a: S.ACT.USE, target: aimIdx }); break;
    case 'use': pendingActs.push({ a: S.ACT.USE, target: aimIdx }); break;
    case 'lock': pendingActs.push(S.ACT.LOCK); break;
    case 'anchor': pendingActs.push(S.ACT.ANCHOR); break;
    case 'whistle': pendingActs.push(S.ACT.WHISTLE); break;
    case 'grenade': case 'secondary': pendingActs.push(S.ACT.GRENADE); break;
    case 'weapon': case 'weaponPrev': if (me.team === TEAM.HUNTER) { pendingActs.push(S.ACT.WEAPON); audio.play('clic'); } break;
    case 'flashlight': renderer.flashOn = !renderer.flashOn; audio.play('clic'); break;
    case 'padConnected': UI.toast('Mando conectado', 'blue'); break;
  }
}

// ---------------------------------------------------------------------------
// Bucle principal
// ---------------------------------------------------------------------------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  input.pollPad();
  fpsMeter.t += dt; fpsMeter.n++;
  if (fpsMeter.t >= 0.5) { fpsMeter.fps = Math.round(fpsMeter.n / fpsMeter.t); fpsMeter.t = 0; fpsMeter.n = 0; }

  if (session) {
    const look = input.look(dt);
    if (!session.paused) {
      view.yaw += look.yaw;
      view.pitch = Math.max(-1.45, Math.min(1.45, view.pitch + look.pitch));
    }
    simulate(dt, 6);
  } else {
    input.look(dt);
  }
  draw(dt);
}

// Avanza la partida (pasos fijos de 60 Hz) y la red. Lo llama el bucle de dibujo y, con la pestaña
// oculta o minimizada, el reloj de fondo (el navegador deja de dibujar, pero la partida en línea
// tiene que seguir: si no, el anfitrión la pararía para todos y los invitados se desconectarían).
function simulate(dt, maxSteps) {
  if (!session) return;
  if (session.guest) session.guest.frame(dt);
  // La práctica se para en pausa; en línea la partida sigue (el anfitrión simula para todos)
  if (session && !(session.practice && session.paused)) {
    acc += dt;
    let n = 0;
    while (session && acc >= DT && n < maxSteps) { tick(); acc -= DT; n++; }
    if (n >= maxSteps) acc = 0;
    alpha = acc / DT;
  }
  if (session?.guest) handleEvents(session.guest.takeEvents());
  if (isOnline()) {
    syncPhase();
    roomRefresh -= dt;
    if (roomRefresh <= 0 && session.sim.game.phase === PHASE.LOBBY) { roomRefresh = 0.5; refreshRoom(false); }
  }
}

// Reloj de fondo: un Worker (sus temporizadores no se frenan con la pestaña oculta) avisa cada 20 ms.
// Solo se usa con la pestaña oculta y en una partida en línea; con la pestaña visible manda el dibujo.
function startBackgroundClock() {
  let worker;
  try {
    const src = 'setInterval(() => postMessage(0), 20);';
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  } catch {
    return; // sin Workers: queda el temporizador normal de abajo
  }
  worker.onmessage = backgroundTick;
}
function backgroundTick() {
  if (!document.hidden || !session || !isOnline()) return;
  const now = performance.now();
  const dt = Math.min(0.5, (now - lastTime) / 1000);
  lastTime = now;
  simulate(dt, 30);
}

function tick() {
  const sim = session.sim;
  const active = !session.paused && input.enabled && !input.typing;
  let cmd;
  if (active) {
    const mv = input.move();
    let btn = 0;
    if (input.held('jump')) btn |= S.BTN.JUMP;
    if (input.held('fire')) btn |= S.BTN.FIRE;
    cmd = { mx: mv.mx, mz: mv.mz, yaw: view.yaw, pitch: view.pitch, btn, acts: pendingActs.splice(0) };
  } else {
    pendingActs.length = 0;
    cmd = { mx: 0, mz: 0, yaw: view.yaw, pitch: view.pitch, btn: 0, acts: [] };
  }
  if (lobbyAsked) { cmd.acts.push(S.ACT.LOBBY); lobbyAsked = false; }
  if (session.guest) {
    const me = local();
    if (me && me.body) prev.set(me.id, { x: me.body.x, y: me.body.y, z: me.body.z });
    session.guest.tick(cmd);
    return;
  }
  for (const p of sim.game.players.values()) if (p.body) prev.set(p.id, { x: p.body.x, y: p.body.y, z: p.body.z });
  if (session.host) handleEvents(session.host.tick(cmd));
  else {
    S.step(sim, new Map([[session.localId, cmd]]));
    handleEvents(sim.events.splice(0));
  }
}

// Posición interpolada entre el paso anterior y el actual
function lerpPos(p) {
  const b = p.body, a = prev.get(p.id);
  if (!a) return { x: b.x, y: b.y, z: b.z };
  return { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha, z: a.z + (b.z - a.z) * alpha };
}

// Dónde dibujar a un jugador: en el invitado, a los demás se les interpola en el pasado
function renderPos(p) {
  if (session.guest) {
    if (p.id !== session.localId) {
      const s = session.guest.sample(p.id);
      if (s) return s;
    } else {
      const pos = lerpPos(p), c = session.guest.corr;
      pos.x += c.x; pos.y += c.y; pos.z += c.z;
      return pos;
    }
  }
  return lerpPos(p);
}

const spectating = (me) => isOnline() && (!me || !me.alive || !me.body || me.team === TEAM.NONE);

function spectateList() {
  return [...session.sim.game.players.values()].filter((p) => p.connected && p.alive && p.body && p.team !== TEAM.NONE && p.id !== session.localId);
}

function nextSpectate(step) {
  const list = spectateList();
  if (!list.length) return null;
  const i = list.findIndex((p) => p.id === session.specId);
  return list[(i + step + list.length) % list.length].id;
}

function orbitCamera(dt) {
  menuAngle += dt * 0.06;
  const m = renderer.map;
  const cx = (m.bounds.min[0] + m.bounds.max[0]) / 2, cz = (m.bounds.min[2] + m.bounds.max[2]) / 2;
  const R = 30;
  renderer.camera.position.set(cx + Math.cos(menuAngle) * R, 15, cz + Math.sin(menuAngle) * R);
  renderer.camera.lookAt(cx, 3, cz);
}

function draw(dt) {
  if (!renderer) return;
  audio.music(session ? session.sim.map.music : null);
  if (!session || (isOnline() && session.sim.game.phase === PHASE.LOBBY)) {
    // Cámara fija para capturas automáticas (herramienta de desarrollo)
    if (debugCam && !session) {
      renderer.camera.position.set(...debugCam.pos);
      renderer.camera.lookAt(...debugCam.look);
      renderer.render(dt, debugCam.focusY ?? 0);
      return;
    }
    // Fondo del menú y de la sala: la cámara da vueltas alrededor del mapa
    if (session) renderer.syncPlayers([], 0, null);
    orbitCamera(dt);
    renderer.render(dt, 0);
    return;
  }
  const sim = session.sim;
  const me = local();
  const states = [];
  const positions = new Map();
  for (const p of sim.game.players.values()) {
    if (!p.body || !p.connected) continue;
    const pos = renderPos(p);
    positions.set(p.id, pos);
    const isMe = p.id === session.localId;
    states.push({
      id: p.id, team: p.team, alive: p.alive, x: pos.x, y: pos.y, z: pos.z,
      yaw: isMe ? view.yaw : (pos.yaw ?? p.yaw), bodyYaw: isMe ? p.bodyYaw : (pos.bodyYaw ?? p.bodyYaw),
      ptype: p.ptype, tint: p.tint, color: p.color, hat: p.hat,
      speed: pos.speed ?? Math.hypot(p.body.vx, p.body.vz),
    });
    movementNoise(p, pos);
  }
  const spec = spectating(me);
  const xray = sim.game.phase === PHASE.END ? revealIds : null;
  renderer.syncPlayers(states, me ? me.team : 0, me && me.team === TEAM.HUNTER && !spec ? me.id : null, xray);

  aimIdx = -1;
  let focusY = 0;
  let specName = '';
  if (spec) {
    renderer.showViewModel(false);
    renderer.setOutline(-1);
    if (!spectateList().some((p) => p.id === session.specId)) session.specId = nextSpectate(0);
    const t = session.specId && sim.game.players.get(session.specId);
    const pos = t && positions.get(t.id);
    if (pos) {
      const h = t.team === TEAM.PROP ? propBodySize(t.ptype)[1] : 1.6;
      renderer.setThirdPerson(pos.x, pos.y + h * 0.8 + 0.3, pos.z, view.yaw, view.pitch, 3.5 + h, sim.world);
      focusY = pos.y + 0.5;
      specName = t.name;
    } else orbitCamera(dt);
  } else if (me && me.body) {
    const pos = positions.get(me.id) || lerpPos(me);
    focusY = pos.y + 0.5;
    if (me.team === TEAM.HUNTER) {
      renderer.setFirstPerson(pos.x, pos.y + S.EYE, pos.z, view.yaw, view.pitch);
      renderer.showViewModel(me.alive, me.weapon, Math.hypot(me.body.vx, me.body.vz));
      renderer.setOutline(-1);
    } else {
      const def = PROPS[me.ptype];
      const [, h] = propBodySize(me.ptype);
      const dist = 2.0 + Math.max(...def.size) * 1.5;
      renderer.setThirdPerson(pos.x, pos.y + h * 0.8 + 0.3, pos.z, view.yaw, view.pitch, dist, sim.world);
      renderer.showViewModel(false);
      aimIdx = findAim(sim, me);
      renderer.setOutline(aimIdx);
    }
  }
  const cam = renderer.camera;
  audio.setListener([cam.position.x, cam.position.y, cam.position.z], S.aimDir(view.yaw, view.pitch));
  renderer.render(dt, focusY);
  updateHud(sim, me, spec, specName);
}

// Objeto del mapa al que apunta el escondido (rayo desde la cámara)
function findAim(sim, me) {
  if (!me.alive) return -1;
  const cam = renderer.camera.position;
  const d = S.aimDir(view.yaw, view.pitch);
  const hit = raycastWorld(sim.world, cam.x, cam.y, cam.z, d[0], d[1], d[2], 14);
  if (!hit || hit.ref < 0) return -1;
  return S.canCopy(sim, me, hit.ref) && sim.map.props[hit.ref].t !== me.ptype ? hit.ref : -1;
}

// Ruido al moverse: los objetos grandes hacen más ruido; los cazadores, pasos
function movementNoise(p, pos) {
  if (!p.alive || !p.body || !p.body.onGround) return;
  const last = noiseTrack.get(p.id);
  if (!last) { noiseTrack.set(p.id, { x: pos.x, z: pos.z, d: 0 }); return; }
  const step = Math.hypot(pos.x - last.x, pos.z - last.z);
  last.x = pos.x; last.z = pos.z;
  if (step > 2) return;   // reaparición: no cuenta
  last.d += step;
  const isMe = p.id === session.localId;
  if (p.team === TEAM.PROP) {
    const k = moveNoise(p.ptype);
    if (last.d > 0.55) { last.d = 0; audio.play('arrastre', { pos: isMe ? null : [pos.x, pos.y, pos.z], k: 0.25 + k, vol: isMe ? 0.5 : 1, ref: 1.5 + k * 4 }); }
  } else if (last.d > 1.7) {
    last.d = 0;
    audio.play('paso', { pos: isMe ? null : [pos.x, pos.y, pos.z], vol: isMe ? 0.6 : 1 });
  }
}

// ---------------------------------------------------------------------------
// Eventos de la simulación → sonido, efectos y avisos
// ---------------------------------------------------------------------------
function playerPos(sim, id) {
  const p = sim.game.players.get(id);
  return p && p.body ? [p.body.x, p.body.y + 0.4, p.body.z] : null;
}

function handleEvents(evs) {
  if (!session || !evs.length) return;
  const sim = session.sim, me = local();
  const myId = session.localId;
  const nameOf = (id) => UI.esc(sim.game.players.get(id)?.name ?? '?');
  for (const e of evs) {
    switch (e.e) {
      case EV.SHOT: {
        const shooter = sim.game.players.get(e.id);
        const mine = e.id === myId;
        renderer.shotEffect(e.o, e.to, e.w, e.k, e.n, colorOf(shooter), mine);
        audio.play(e.w === 1 ? 'pintura' : 'agua', { pos: mine ? null : e.o, vol: mine ? 0.7 : 1 });
        if (e.k > 0) setTimeout(() => audio.play('splat', { pos: e.to, vol: 0.6 }), 60);
        if (mine && e.k === 3) { UI.hitMarker(); audio.play('acierto'); }
        if (mine && e.k === 2) {
          audio.play('fallo');
          UI.flashDamage();
          UI.toast(`¡Eso no era un jugador! −${WEAPONS[e.w].penalty}`, 'red');
        }
        break;
      }
      case EV.HIT:
        if (e.id === myId) { UI.flashDamage(); audio.play('fallo'); }
        break;
      case EV.KILL: {
        UI.feed(`<b>${nameOf(e.by)}</b> ha encontrado a <b>${nameOf(e.id)}</b>`);
        const pos = playerPos(sim, e.id);
        if (pos) { renderer.burst(pos, '#ffd23f', 24, 5, 0.06); audio.play('eliminado', { pos }); }
        if (e.id === myId) UI.toast(session.practice ? '¡Te han encontrado!' : '¡Te han encontrado! Ahora miras a los demás', 'red');
        break;
      }
      case EV.ROUND_END: if (session.sim.game.phase === PHASE.END) applyReveal(); break;
      case EV.HUNTER_DOWN:
        UI.feed(`<b>${nameOf(e.id)}</b> se ha quedado sin pintura (disparó a muebles)`);
        audio.play('cazador_fuera', { pos: e.id === myId ? null : playerPos(sim, e.id) });
        if (e.id === myId) UI.toast(session.practice ? 'Sin vida… vuelves en 3 s' : 'Sin vida: eliminado esta ronda', 'red');
        break;
      case EV.WHISTLE: {
        const mine = e.id === myId;
        const pos = e.pos || playerPos(sim, e.id);
        // Paredes y suelos de por medio lo apagan: así se nota si está en otra sala o en otro piso
        const m = !mine && pos ? soundThrough(sim.map, renderer.camera.position.toArray(), [pos[0], pos[1] + 0.3, pos[2]]) : { vol: 1, cutoff: 0 };
        audio.play(WHISTLES[e.s], { pos: mine ? null : pos, vol: mine ? 0.6 : 1.4 * m.vol, ref: 4, cutoff: m.cutoff });
        if (mine && !e.m) UI.toast('¡Silbido obligatorio!', 'blue');
        break;
      }
      case EV.DISGUISE: {
        const pos = playerPos(sim, e.id);
        if (pos) renderer.burst(pos, '#ffffff', 14, 3, 0.07);
        audio.play('disfraz', { pos: e.id === myId ? null : pos });
        if (e.id === myId) UI.toast('Ahora eres: ' + PROPS[e.t].name);
        break;
      }
      case EV.NOFIT: if (e.id === myId) { UI.toast('Aquí no cabes', 'red'); audio.play('nocabe'); } break;
      case EV.LOCK: if (e.id === myId) audio.play(e.v ? 'bloqueo' : 'desbloqueo'); break;
      case EV.ANCHOR: if (e.id === myId) audio.play(e.v ? 'ancla' : 'desbloqueo'); break;
      case EV.GRENADE: renderer.grenadeSpawn(e.g, e.pos, e.vel); audio.play('granada', { pos: e.id === myId ? null : e.pos }); break;
      case EV.BOOM: {
        const h = sim.game.players.get(e.id);
        renderer.grenadeRemoveNear(e.pos);
        renderer.boomEffect(e.pos, colorOf(h));
        audio.play('boom', { pos: e.pos, ref: 5 });
        break;
      }
      case EV.RADAR:
        if (me && me.team === TEAM.HUNTER) { renderer.radar(e.pts, session.sim.game.rules.radarJitter + 0.4); audio.play('radar'); UI.toast('¡Radar! Zonas marcadas en rojo', 'red'); }
        break;
      case EV.HIDE_PROP: renderer.setPropHidden(e.i, true); renderHidden.add(e.i); break;
      case EV.SHOW_PROP: renderer.setPropHidden(e.i, false); renderHidden.delete(e.i); break;
      case EV.RESPAWN: if (e.id === myId) UI.toast('¡De vuelta!', 'green'); break;
      case EV.AIR_JUMP:
        // nubecilla bajo el objeto y un «fiu» que también oyen los demás (delata un poco)
        renderer.burst(e.pos, '#ffffff', 10, 2.2, 0.05);
        audio.play('doble_salto', { pos: e.id === myId ? null : e.pos });
        break;
      case EV.PHASE:
        if (e.phase === PHASE.HUNT && !session.practice) { audio.play('empieza'); UI.toast('¡Empieza la caza!', 'red'); }
        break;
      case EV.JOIN:
        if (!session.practice && e.id !== myId) { UI.feed(`<b>${nameOf(e.id)}</b> ${e.back ? 'ha vuelto a' : 'ha entrado en'} la sala`); audio.play('mensaje'); }
        break;
      case EV.LEAVE:
        if (!session.practice) UI.feed(`<b>${nameOf(e.id)}</b> se ha ido de la sala`);
        break;
    }
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const ICON = (id) => `<svg><use href="#i-${id}"/></svg>`;
const teamIcon = (t) => (t === TEAM.HUNTER ? `<span class="hunter">${ICON('hunter')}</span>` : t === TEAM.PROP ? `<span class="prop">${ICON('prop')}</span>` : '');
let scoresOpen = false, scoresTimer = 0;

function showScores(on) {
  scoresOpen = on && !!session;
  UI.toggle('#scores', 'hidden', !scoresOpen);
  if (scoresOpen) { scoresTimer = 0; renderScores(); }
}

function renderScores() {
  const g = session.sim.game;
  const list = [...g.players.values()].filter((p) => p.connected);
  const playingNow = P.phaseIsPlaying(g.phase) && !session.practice;
  // Durante la ronda, la tabla enseña lo mismo que el marcador (se actualiza cada pocos segundos)
  const round = (p) => (playingNow && boardShown.has(p.id) ? boardShown.get(p.id).pts - p.total : session.guest ? p.netScore ?? 0 : p.stats.score);
  const found = (p) => (session.guest ? p.netFound ?? 0 : p.stats.found);
  list.sort((a, b) => (b.total + round(b)) - (a.total + round(a)));
  const playing = P.phaseIsPlaying(g.phase);
  UI.setHTML('#scores', `<h2>Puntos${session.practice ? '' : ` · Ronda ${g.round || 1}`}</h2><table class="table">
    <tr><th>Jugador</th><th class="n">Encontrados</th><th class="n">Esta ronda</th><th class="n">Total</th></tr>` +
    list.map((p) => `<tr class="${p.id === session.localId ? 'me' : ''}${playing && !p.alive ? ' out' : ''}"><td>${playing ? teamIcon(p.team) : ''} ${UI.esc(p.name)}</td>` +
      `<td class="n">${found(p)}</td><td class="n">${round(p)}</td><td class="n">${p.total + (g.phase === PHASE.END ? 0 : round(p))}</td></tr>`).join('') + '</table>');
}

function showResults() {
  const g = session.sim.game;
  const w = g.winner;
  const title = w === TEAM.HUNTER ? '<h2 class="win-hunter">¡Ganan los cazadores!</h2>' : w === TEAM.PROP ? '<h2 class="win-prop">¡Ganan los objetos!</h2>' : '<h2>Ronda terminada</h2>';
  const rows = (g.lastRoundTable || []).map((r) =>
    `<tr class="${r.id === session.localId ? 'me' : ''}"><td>${teamIcon(r.team)} ${UI.esc(r.name)}</td>` +
    `<td class="n">${r.team === TEAM.HUNTER ? r.found : r.alive ? '¡Sí!' : 'No'}</td>` +
    `<td class="n">${r.team === TEAM.HUNTER ? r.accuracy + ' %' : r.survived + ' s'}</td>` +
    `<td class="n">${r.team === TEAM.PROP ? r.whistles : '—'}</td><td class="n">+${r.score}</td><td class="n">${r.total}</td></tr>`).join('');
  if (!rows) {
    UI.setHTML('#results-box', `${title}<p>Has entrado al final de la ronda: jugarás en la siguiente.</p><p id="results-next"></p>`);
    $('#results').classList.remove('hidden');
    return;
  }
  UI.setHTML('#results-box', `${title}<table class="table"><tr><th>Jugador</th><th class="n">Encontrados / vivo</th><th class="n">Puntería / tiempo</th>` +
    `<th class="n">Silbidos</th><th class="n">Ronda</th><th class="n">Total</th></tr>${rows}</table><p id="results-next"></p>${lobbyButton()}`);
  $('#results').classList.remove('hidden');
}

// Botón para volver ya a la sala sin esperar la cuenta atrás. El anfitrión lleva a todos;
// un invitado pide volver y se vuelve en cuanto lo han pedido todos.
let lobbyAsked = false;
function lobbyButton() {
  return `<div class="results-actions"><button class="btn big blue" id="btn-explore">${ICON('eye')}<span>Ver dónde estaban</span></button>` +
    `<button class="btn big green" id="btn-to-lobby">${ICON('door')}<span id="btn-to-lobby-txt">Ir a la sala</span></button></div>`;
}

// Fin de ronda: marcas de dónde estaba cada objeto y siluetas que se ven a través de las paredes
let revealIds = null;
function applyReveal() {
  const g = session.sim.game;
  const list = g.lastReveal || [];
  const name = (id) => g.players.get(id)?.name || '?';
  renderer.setReveal(list.map(([id, x, y, z, alive]) => ({ id, x, y, z, alive: !!alive, name: name(id) })));
  revealIds = new Set(list.filter((r) => r[4]).map((r) => r[0]));
}

// Fin de ronda: se cierra la tabla y se puede andar por el mapa para ver dónde estaba cada uno.
// Esc vuelve a la tabla (con el botón «Ir a la sala»).
function exploreEnd() {
  if (!session || session.sim.game.phase !== PHASE.END) return;
  $('#results').classList.add('hidden');
  $('#end-hint').classList.remove('hidden');
  input.enabled = true;
  input.lock();
}

function showEndTable() {
  if (!session || session.sim.game.phase !== PHASE.END) return;
  input.enabled = false;
  $('#end-hint').classList.add('hidden');
  $('#results').classList.remove('hidden');
}

function goToLobby() {
  if (!session || session.sim.game.phase !== PHASE.END) return;
  audio.play('clic');
  if (session.guest) { lobbyAsked = true; return; }
  if (session.host) handleEvents(session.host.voteLobbyNow());
}

function updateLobbyButton(g) {
  const btn = $('#btn-to-lobby');
  if (!btn) return;
  const me = local();
  const v = G.lobbyVotes(g);
  let txt = 'Ir a la sala';
  if (session.host) txt = v.ready > 0 ? `Ir a la sala ya (${v.ready}/${v.total} listos)` : 'Ir a la sala ya';
  else if (me && me.lobbyVote) txt = `Esperando a los demás (${v.ready}/${v.total} listos)`;
  else if (v.ready > 0) txt = `Ir a la sala (${v.ready}/${v.total} listos)`;
  UI.setText('#btn-to-lobby-txt', txt);
  btn.disabled = !session.host && !!(me && me.lobbyVote);
}

// Marcador fijo a la derecha durante la ronda: puntos de todos (total + esta ronda).
// Los puntos se suman al momento, pero lo que se ve solo se actualiza cada BOARD_EVERY ms: así sirve de pista
// («hay alguien cerca») sin chivar paso a paso si te acercas. Si a alguien le han subido, sale un ▲ verde.
const BOARD_EVERY = 5000;
const boardShown = new Map();   // id -> { pts, until }
let boardAt = 0, boardRefresh = 0;
const livePts = (p) => p.total + (session.guest ? p.netScore ?? 0 : p.stats.score);
const shownPts = (p) => boardShown.get(p.id)?.pts ?? livePts(p);
function renderBoard(g) {
  const now = performance.now();
  const list = [...g.players.values()].filter((p) => p.connected && p.team !== TEAM.NONE);
  if (now >= boardRefresh) {
    boardRefresh = now + BOARD_EVERY;
    for (const p of list) {
      const pts = livePts(p), l = boardShown.get(p.id);
      if (!l) boardShown.set(p.id, { pts, until: 0 });
      else { if (pts > l.pts) l.until = now + 2500; l.pts = pts; }
    }
  }
  list.sort((a, b) => shownPts(b) - shownPts(a));
  UI.setHTML('#board', '<h3>Puntos</h3>' + list.map((p) => {
    const cls = [p.id === session.localId ? 'me' : '', !p.alive ? 'out' : '', (boardShown.get(p.id)?.until ?? 0) > now ? 'rising' : ''].join(' ');
    return `<div class="row-b ${cls}">${teamIcon(p.team)}<span class="nm">${UI.esc(p.name)}</span><span class="up">▲</span><b>${shownPts(p)}</b></div>`;
  }).join(''));
}

function updateHud(sim, me, spec, specName) {
  const g = sim.game;
  const roundOn = !session.practice && (g.phase === PHASE.HIDE || g.phase === PHASE.HUNT);
  UI.toggle('#board', 'hidden', !roundOn || scoresOpen);
  if (roundOn) { const t = performance.now(); if (t - boardAt > 200) { boardAt = t; renderBoard(g); } }   // sigue al día aunque esté abierta la tabla (Tab)
  else { boardShown.clear(); boardRefresh = 0; }
  if (settings.fps) UI.setText('#debug', `${fpsMeter.fps} FPS · ${renderer.drawCalls} llamadas · ${(renderer.triangles / 1000).toFixed(0)}k triángulos`);
  if (scoresOpen) { scoresTimer -= 1 / 60; if (scoresTimer <= 0) { scoresTimer = 0.25; renderScores(); } }
  if (g.phase === PHASE.END) {
    UI.setText('#results-next', `Volvéis a la sala en ${Math.ceil(g.timer)} s`); updateLobbyButton(g);
    UI.setHTML('#end-hint', `${ICON('eye')}<span>Mira dónde estaba cada uno · <b>Esc</b> para ver los puntos · sala en ${Math.ceil(g.timer)} s</span>`);
  }
  UI.toggle('#spectate', 'hidden', !spec || g.phase === PHASE.END);
  if (spec) UI.setHTML('#spectate', specName ? `${ICON('eye')}<span>Mirando a <b>${UI.esc(specName)}</b> · clic para cambiar</span>` : `${ICON('eye')}<span>Mirando la partida</span>`);
  UI.setText('#hud-phase', session.practice ? 'Práctica' : PHASE_NAMES[g.phase]);
  UI.setText('#hud-time', UI.fmtTime(g.timer));
  UI.toggle('#hud-timer', 'hurry', g.phase === PHASE.HUNT && g.timer < 30);
  const props = [...g.players.values()].filter((p) => p.team === TEAM.PROP && p.alive && p.connected).length;
  UI.toggle('#hud-alive', 'hidden', session.practice);
  UI.setHTML('#hud-alive', `${ICON('prop')}<span>Quedan ${props}</span>`);
  const playing = me && !spec;
  for (const id of ['#hud-left', '#hud-right', '#hud-help', '#crosshair']) UI.toggle(id, 'hidden', !playing);
  UI.toggle('#hud-team', 'hidden', !playing);
  if (!playing) { UI.toggle('#blind', 'hidden', true); UI.toggle('#hud-prompt', 'hidden', true); return; }

  const hunter = me.team === TEAM.HUNTER;
  UI.setHTML('#hud-team', hunter ? `${ICON('hunter')}<span>Cazador</span>` : `${ICON('prop')}<span>Objeto</span>`);
  UI.toggle('#hud-team', 'hunter', hunter);
  UI.toggle('#hud-team', 'prop', !hunter);

  const frac = me.maxHp > 0 ? me.hp / me.maxHp : 0;
  $('#hud-hpbar').style.width = (frac * 100).toFixed(1) + '%';
  UI.toggle('#hud-hpbar', 'low', frac < 0.3);
  UI.setText('#hud-hptext', String(Math.ceil(me.hp)));

  UI.toggle('#hud-disguise', 'hidden', hunter);
  if (!hunter && me.ptype >= 0) UI.setHTML('#hud-disguise', `Eres: <b>${PROPS[me.ptype].name}</b>`);

  UI.toggle('#hud-weapon', 'hidden', !hunter);
  if (hunter) {
    const w = WEAPONS[me.weapon];
    UI.setHTML('#hud-weapon', `${ICON(me.weapon === 1 ? 'paint' : 'drop')}<span>${w.name}</span><span class="gren${me.grenades ? '' : ' empty'}">${ICON('bomb')}×${me.grenades}</span>`);
  }
  UI.setHTML('#hud-status', hunter ? (renderer.flashOn ? `<span class="pill on">${ICON('flash')}Linterna</span>` : '')
    : `<span class="pill ${me.rotLocked ? 'on' : ''}">${ICON(me.rotLocked ? 'lock' : 'rotate')}${me.rotLocked ? 'Giro bloqueado' : 'Giro libre'}</span>` +
      (me.anchored ? `<span class="pill on">${ICON('anchor')}Pegado al suelo</span>` : ''));
  UI.toggle('#crosshair', 'prop', !hunter);

  if (!hunter && aimIdx >= 0) {
    UI.setHTML('#hud-prompt', `<kbd>E</kbd> Transformarse en <b>${PROPS[sim.map.props[aimIdx].t].name}</b>`);
    UI.toggle('#hud-prompt', 'hidden', false);
  } else UI.toggle('#hud-prompt', 'hidden', true);

  const extra = session.practice ? '' : '<br><kbd>T</kbd> chat · <kbd>1</kbd>-<kbd>9</kbd> frases · <kbd>Tab</kbd>';
  UI.setHTML('#hud-help', (hunter
    ? '<kbd>Clic</kbd> disparar · <kbd>Rueda</kbd> arma<br><kbd>G</kbd> granada · <kbd>L</kbd> linterna<br>¡Disparar a muebles quita vida!'
    : '<kbd>E</kbd> transformarse · <kbd>R</kbd> bloquear giro<br><kbd>F</kbd> pegarse al suelo · <kbd>Q</kbd> silbar<br><kbd>Espacio</kbd> ×2 doble salto') + extra);

  const blind = hunter && g.phase === PHASE.HIDE && me.alive;
  UI.toggle('#blind', 'hidden', !blind);
  if (blind) UI.setText('#blind-time', String(Math.ceil(g.timer)));
}

boot();
