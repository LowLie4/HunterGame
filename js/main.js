// Punto de entrada: estados de pantalla, bucle de juego (física a 60 Hz con paso fijo), entrada y HUD.
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import * as S from './sim.js';
import { TEAM, PHASE, EV, WEAPONS, PHASE_NAMES } from './game.js';
import { PROPS, WHISTLES, moveNoise, propBodySize } from './props.js';
import { getMap } from './maps.js';
import { DT, raycastWorld } from './physics.js';
import { PLAYER_COLORS } from './models.js';
import * as UI from './ui.js';

const { $, $$ } = UI;
const profile = UI.loadProfile();
const settings = UI.loadSettings();
const canvas = $('#game');
const input = new Input(canvas);
const audio = new AudioSys();

let renderer = null;
let session = null;           // { sim, localId, practice, paused }
const view = { yaw: 0, pitch: 0 };
let acc = 0, alpha = 0, lastTime = performance.now();
let aimIdx = -1;
let menuAngle = 0;
let debugCam = null;          // { pos, look, focusY } solo para capturas automáticas
const prev = new Map();       // posiciones del paso anterior para interpolar
const noiseTrack = new Map(); // distancia recorrida para el ruido al moverse
const renderHidden = new Set();
const fpsMeter = { t: 0, n: 0, fps: 0 };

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
  UI.show('menu');

  window.addEventListener('resize', () => renderer.resize());
  input.on(onAction);
  requestAnimationFrame(frame);
  // Gancho para pruebas automáticas en el navegador (herramienta de desarrollo)
  window.__escondecosas = { get session() { return session; }, renderer, view, startPractice, input, audio, setDebugCam: (c) => { debugCam = c; } };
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
    if (go) { e.preventDefault(); audio.init(); audio.play('clic'); UI.push(go.dataset.go); return; }
    if (e.target.closest('[data-back]')) { audio.play('clic'); UI.back(); return; }
    const pr = e.target.closest('[data-practice]');
    if (pr) { audio.init(); audio.play('clic'); startPractice(+pr.dataset.practice); }
  });
  document.addEventListener('mouseover', (e) => { if (e.target.closest('.btn:not(:disabled)')) audio.play('hover'); });
  $('#btn-resume').onclick = () => { audio.play('clic'); resume(); };
  $('#btn-switch').onclick = () => {
    if (!session) return;
    const me = local();
    S.startPractice(session.sim, session.localId, me.team === TEAM.HUNTER ? TEAM.PROP : TEAM.HUNTER);
    view.pitch = 0;
    resume();
  };
  $('#btn-quit').onclick = () => { audio.play('clic'); quit(); };
  canvas.addEventListener('click', () => { if (session && !input.locked) { audio.init(); input.lock(); } });
}

// ---------------------------------------------------------------------------
// Partida de práctica (un jugador, sin rivales)
// ---------------------------------------------------------------------------
function startPractice(team) {
  const map = getMap(availableMap(settings.map));
  if (renderer.map !== map) renderer.loadMap(map);
  for (const idx of renderHidden) renderer.setPropHidden(idx, false);
  renderHidden.clear();
  renderer.clearSplats();
  const sim = S.createSim({ mapId: map.id, practice: true, seed: (Math.random() * 1e9) | 0 });
  S.addPlayer(sim, { id: profile.id, name: profile.name, color: profile.color, hat: profile.hat });
  S.startPractice(sim, profile.id, team);
  sim.events.length = 0;
  session = { sim, localId: profile.id, practice: true, paused: false };
  renderer.world = sim.world;
  prev.clear();
  view.yaw = 0; view.pitch = 0;
  acc = 0;
  UI.show(null);
  $('#hud').classList.remove('hidden');
  input.enabled = true;
  input.lock();
  audio.play('empieza');
  UI.toast(team === TEAM.HUNTER ? '¡A cazar! Ojo: disparar a objetos te quita vida' : '¡Escóndete! Apunta a un objeto y pulsa E', team === TEAM.HUNTER ? 'red' : '');
}

function pause() {
  if (!session || session.paused) return;
  session.paused = true;
  input.enabled = false;
  UI.show('pause');
  $('#btn-switch').classList.toggle('hidden', !session.practice);
}

function resume() {
  if (!session) return;
  UI.show(null);
  input.lock();
  // Si el navegador no deja capturar el ratón, se sigue igualmente
  session.paused = false;
  input.enabled = true;
}

function quit() {
  session = null;
  input.enabled = false;
  input.unlock();
  $('#hud').classList.add('hidden');
  renderer.syncPlayers([], 0, null);
  renderer.showViewModel(false);
  renderer.setOutline(-1);
  UI.show('menu');
}

const local = () => session && session.sim.game.players.get(session.localId);

// ---------------------------------------------------------------------------
// Entrada: acciones de un toque
// ---------------------------------------------------------------------------
const pendingActs = [];
function onAction(a) {
  if (a === 'unlocked') { if (session && !session.paused) pause(); return; }
  if (a === 'locked') { if (session && session.paused) { UI.show(null); session.paused = false; input.enabled = true; } return; }
  if (a === 'pause' || a === 'escape') { if (session && !session.paused) { input.unlock(); pause(); } return; }
  if (!session || session.paused || !input.enabled) return;
  const me = local();
  if (!me) return;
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

  if (session && !session.paused) {
    const look = input.look(dt);
    view.yaw += look.yaw;
    view.pitch = Math.max(-1.45, Math.min(1.45, view.pitch + look.pitch));
    acc += dt;
    let n = 0;
    while (acc >= DT && n < 6) { tick(); acc -= DT; n++; }
    if (n >= 6) acc = 0;
    alpha = acc / DT;
  } else if (!session) {
    input.look(dt);
  }
  draw(dt);
}

function tick() {
  const sim = session.sim;
  for (const p of sim.game.players.values()) if (p.body) prev.set(p.id, { x: p.body.x, y: p.body.y, z: p.body.z });
  const mv = input.move();
  let btn = 0;
  if (input.held('jump')) btn |= S.BTN.JUMP;
  if (input.held('fire')) btn |= S.BTN.FIRE;
  const cmd = { mx: mv.mx, mz: mv.mz, yaw: view.yaw, pitch: view.pitch, btn, acts: pendingActs.splice(0) };
  S.step(sim, new Map([[session.localId, cmd]]));
  handleEvents(sim.events.splice(0));
}

// Posición interpolada entre el paso anterior y el actual
function lerpPos(p) {
  const b = p.body, a = prev.get(p.id);
  if (!a) return { x: b.x, y: b.y, z: b.z };
  return { x: a.x + (b.x - a.x) * alpha, y: a.y + (b.y - a.y) * alpha, z: a.z + (b.z - a.z) * alpha };
}

function draw(dt) {
  if (!renderer) return;
  if (!session) {
    // Cámara fija para capturas automáticas (herramienta de desarrollo)
    if (debugCam) {
      renderer.camera.position.set(...debugCam.pos);
      renderer.camera.lookAt(...debugCam.look);
      renderer.render(dt, debugCam.focusY ?? 0);
      return;
    }
    // Fondo del menú: la cámara da vueltas alrededor del mapa
    menuAngle += dt * 0.06;
    const m = renderer.map;
    const cx = (m.bounds.min[0] + m.bounds.max[0]) / 2, cz = (m.bounds.min[2] + m.bounds.max[2]) / 2;
    const R = 30;
    renderer.camera.position.set(cx + Math.cos(menuAngle) * R, 15, cz + Math.sin(menuAngle) * R);
    renderer.camera.lookAt(cx, 3, cz);
    renderer.render(dt, 0);
    return;
  }
  const sim = session.sim;
  const me = local();
  const states = [];
  for (const p of sim.game.players.values()) {
    if (!p.body) continue;
    const pos = lerpPos(p);
    states.push({ id: p.id, team: p.team, alive: p.alive, ...pos, yaw: p.id === session.localId ? view.yaw : p.yaw, bodyYaw: p.bodyYaw, ptype: p.ptype, tint: p.tint, color: p.color, hat: p.hat, speed: Math.hypot(p.body.vx, p.body.vz) });
    movementNoise(p, pos);
  }
  renderer.syncPlayers(states, me ? me.team : 0, me && me.team === TEAM.HUNTER ? me.id : null);

  aimIdx = -1;
  let focusY = 0;
  if (me && me.body) {
    const pos = lerpPos(me);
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
    const cam = renderer.camera;
    const f = S.aimDir(view.yaw, view.pitch);
    audio.setListener([cam.position.x, cam.position.y, cam.position.z], f);
  }
  renderer.render(dt, focusY);
  updateHud(sim, me);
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
  last.d += Math.hypot(pos.x - last.x, pos.z - last.z);
  last.x = pos.x; last.z = pos.z;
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
  const sim = session.sim, me = local();
  const myId = session.localId;
  for (const e of evs) {
    switch (e.e) {
      case EV.SHOT: {
        const shooter = sim.game.players.get(e.id);
        const color = PLAYER_COLORS[(shooter?.color ?? 0) % PLAYER_COLORS.length];
        const mine = e.id === myId;
        renderer.shotEffect(e.o, e.to, e.w, e.k, e.n, color, mine);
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
        const v = sim.game.players.get(e.id), by = sim.game.players.get(e.by);
        UI.feed(`<b>${UI.esc(by?.name ?? '?')}</b> ha encontrado a <b>${UI.esc(v?.name ?? '?')}</b>`);
        const pos = playerPos(sim, e.id);
        if (pos) { renderer.burst(pos, '#ffd23f', 24, 5, 0.06); audio.play('eliminado', { pos }); }
        if (e.id === myId) UI.toast('¡Te han encontrado!', 'red');
        break;
      }
      case EV.HUNTER_DOWN: {
        const h = sim.game.players.get(e.id);
        UI.feed(`<b>${UI.esc(h?.name ?? '?')}</b> se ha quedado sin pintura (disparó a muebles)`);
        audio.play('cazador_fuera', { pos: e.id === myId ? null : playerPos(sim, e.id) });
        if (e.id === myId) UI.toast(session.practice ? 'Sin vida… vuelves en 3 s' : 'Sin vida: eliminado esta ronda', 'red');
        break;
      }
      case EV.WHISTLE: {
        const mine = e.id === myId;
        const pos = e.pos || playerPos(sim, e.id);
        audio.play(WHISTLES[e.s], { pos: mine ? null : pos, vol: mine ? 0.6 : 1.4, ref: 4 });
        if (pos) renderer.notes(pos);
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
        renderer.boomEffect(e.pos, PLAYER_COLORS[(h?.color ?? 0) % PLAYER_COLORS.length]);
        audio.play('boom', { pos: e.pos, ref: 5 });
        break;
      }
      case EV.RADAR:
        if (me && me.team === TEAM.HUNTER) { renderer.radar(e.pts); audio.play('radar'); UI.toast('¡Radar! Zonas marcadas en rojo', 'red'); }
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
    }
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const ICON = (id) => `<svg><use href="#i-${id}"/></svg>`;

function updateHud(sim, me) {
  const g = sim.game;
  if (settings.fps) UI.setText('#debug', `${fpsMeter.fps} FPS · ${renderer.drawCalls} llamadas · ${(renderer.triangles / 1000).toFixed(0)}k triángulos`);
  if (!me) return;
  const hunter = me.team === TEAM.HUNTER;
  UI.setHTML('#hud-team', hunter ? `${ICON('hunter')}<span>Cazador</span>` : `${ICON('prop')}<span>Objeto</span>`);
  UI.toggle('#hud-team', 'hunter', hunter);
  UI.toggle('#hud-team', 'prop', !hunter);
  UI.setText('#hud-phase', session.practice ? 'Práctica' : PHASE_NAMES[g.phase]);
  UI.setText('#hud-time', UI.fmtTime(g.timer));
  UI.toggle('#hud-timer', 'hurry', g.phase === PHASE.HUNT && g.timer < 30);
  const props = [...g.players.values()].filter((p) => p.team === TEAM.PROP && p.alive && p.connected).length;
  UI.toggle('#hud-alive', 'hidden', session.practice);
  UI.setHTML('#hud-alive', `${ICON('prop')}<span>Quedan ${props}</span>`);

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
  UI.toggle('#crosshair', 'hidden', !me.alive);

  if (!hunter && aimIdx >= 0) {
    UI.setHTML('#hud-prompt', `<kbd>E</kbd> Transformarse en <b>${PROPS[sim.map.props[aimIdx].t].name}</b>`);
    UI.toggle('#hud-prompt', 'hidden', false);
  } else UI.toggle('#hud-prompt', 'hidden', true);

  UI.setHTML('#hud-help', hunter
    ? '<kbd>Clic</kbd> disparar · <kbd>Rueda</kbd> arma<br><kbd>G</kbd> granada · <kbd>L</kbd> linterna<br>¡Disparar a muebles quita vida!'
    : '<kbd>E</kbd> transformarse · <kbd>R</kbd> bloquear giro<br><kbd>F</kbd> pegarse al suelo · <kbd>Q</kbd> silbar<br>Los objetos grandes aguantan más');

  const blind = hunter && g.phase === PHASE.HIDE && me.alive;
  UI.toggle('#blind', 'hidden', !blind);
  if (blind) UI.setText('#blind-time', String(Math.ceil(g.timer)));
}

boot();
