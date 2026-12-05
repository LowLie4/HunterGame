// Sonidos generados con Web Audio (sin archivos). Efectos con posición 3D, silbidos y música por mapa.
import { SONGS, musicStep, midiToHz } from './music.js';

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, sfx: 0.9, music: 0.5 };
  }

  // Debe llamarse tras un gesto del usuario (clic o tecla)
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.sfx = this.ctx.createGain();
    this.sfx.connect(this.master);
    this.musicBus = this.ctx.createGain();
    this.musicBus.connect(this.master);
    this.applyVolumes();
    // Ruido blanco reutilizable
    const len = this.ctx.sampleRate * 1;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.vol.master;
    this.sfx.gain.value = this.vol.sfx;
    this.musicBus.gain.value = this.vol.music * 0.5;
  }

  setListener(pos, fwd) {
    if (!this.ctx) return;
    const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(pos[0], t); l.positionY.setValueAtTime(pos[1], t); l.positionZ.setValueAtTime(pos[2], t);
      l.forwardX.setValueAtTime(fwd[0], t); l.forwardY.setValueAtTime(fwd[1], t); l.forwardZ.setValueAtTime(fwd[2], t);
      l.upX.setValueAtTime(0, t); l.upY.setValueAtTime(1, t); l.upZ.setValueAtTime(0, t);
    } else {
      l.setPosition(...pos); l.setOrientation(...fwd, 0, 1, 0);
    }
  }

  // Salida para un sonido: con posición 3D o directa
  _out(opts) {
    const g = this.ctx.createGain();
    g.gain.value = opts.vol ?? 1;
    if (opts.pos) {
      const p = this.ctx.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = opts.ref ?? 2.5;
      p.maxDistance = 60;
      p.rolloffFactor = opts.rolloff ?? 1.1;
      if (p.positionX) { p.positionX.value = opts.pos[0]; p.positionY.value = opts.pos[1]; p.positionZ.value = opts.pos[2]; }
      else p.setPosition(...opts.pos);
      // Sonido apagado (detrás de paredes o en otro piso): filtro de graves
      if (opts.cutoff) {
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = opts.cutoff; f.Q.value = 0.7;
        g.connect(f); f.connect(p);
      } else g.connect(p);
      p.connect(this.sfx);
    } else g.connect(this.sfx);
    return g;
  }

  play(name, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const f = SOUNDS[name];
    if (!f) return;
    const out = this._out(opts);
    f(this, out, this.ctx.currentTime + 0.005, opts);
    // liberar nodos al terminar
    setTimeout(() => out.disconnect(), 4000);
  }

  // Música del mapa (null para silencio). Se puede llamar en cada fotograma: solo cambia si cambia el id.
  music(id) {
    if (!this.ctx) return;
    const want = SONGS[id] ? id : null;
    if ((this.song ? this.song.id : null) === want) return;
    this._stopMusic();
    if (!want) return;
    const now = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(1, now + 2);
    out.connect(this.musicBus);
    this.song = { id: want, s: SONGS[want], step: 0, t: now + 0.1, out };
    this.musicTimer = setInterval(() => this._tickMusic(), 120);
  }

  _tickMusic() {
    const song = this.song;
    if (!song || this.ctx.state !== 'running') return;
    const e = 60 / song.s.bpm / 2;
    const now = this.ctx.currentTime;
    if (song.t < now) song.t = now + 0.05;            // la pestaña estuvo en segundo plano
    while (song.t < now + 0.4) {
      for (const n of musicStep(song.s, song.step)) this._note(song.out, song.s, n, song.t, e);
      song.t += e;
      song.step++;
    }
  }

  _note(out, s, n, t, e) {
    if (n.part === 'hat') { this.noiseBurst(out, t, 0.035, n.vol, 'highpass', 7000); return; }
    const f = midiToHz(n.midi), dur = n.dur * e;
    if (n.part === 'pad') { this.osc(out, s.pad, f, f, t, dur, n.vol, 0.25); return; }
    if (n.part === 'bass') { this.osc(out, s.bass, f, f, t, dur, n.vol, 0.01); return; }
    const v = s.lead === 'square' ? n.vol * 0.45 : n.vol;
    this.osc(out, s.lead, f, f, t, s.bell ? dur * 2.5 : dur * 0.9, v, 0.008);
    if (s.bell) this.osc(out, 'sine', f * 2, f * 2, t, dur * 1.4, v * 0.35, 0.004);   // brillo de caja de música
  }

  _stopMusic() {
    clearInterval(this.musicTimer);
    if (this.song) {
      const o = this.song.out, now = this.ctx.currentTime;
      o.gain.cancelScheduledValues(now);
      o.gain.setValueAtTime(Math.max(0.0001, o.gain.value), now);
      o.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
      setTimeout(() => o.disconnect(), 1200);
    }
    this.song = null;
  }

  // Utilidades de síntesis
  osc(out, type, f0, f1, t, dur, vol = 0.3, attack = 0.005) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.02);
    return o;
  }

  noiseBurst(out, t, dur, vol, type = 'bandpass', f0 = 1000, f1 = f0, q = 1) {
    const s = this.ctx.createBufferSource(), flt = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise;
    flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(flt); flt.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  // Oscilador con vibrato
  vib(out, type, f, t, dur, vol, rate, depth, f1) {
    const o = this.osc(out, type, f, f1 ?? f, t, dur, vol, 0.02);
    const l = this.ctx.createOscillator(), lg = this.ctx.createGain();
    l.frequency.value = rate; lg.gain.value = depth;
    l.connect(lg); lg.connect(o.frequency);
    l.start(t); l.stop(t + dur + 0.02);
    return o;
  }
}

const SOUNDS = {
  // Armas
  agua: (a, o, t) => { a.noiseBurst(o, t, 0.12, 0.35, 'bandpass', 2200, 900, 1.5); a.osc(o, 'sine', 900, 500, t, 0.06, 0.08); },
  pintura: (a, o, t) => { a.osc(o, 'sine', 220, 60, t, 0.12, 0.5); a.noiseBurst(o, t, 0.05, 0.25, 'highpass', 3000); },
  splat: (a, o, t) => { a.noiseBurst(o, t, 0.16, 0.35, 'lowpass', 1400, 300); },
  acierto: (a, o, t) => { a.osc(o, 'triangle', 880, 880, t, 0.09, 0.25); a.osc(o, 'triangle', 1320, 1320, t + 0.06, 0.12, 0.2); },
  fallo: (a, o, t) => { a.osc(o, 'square', 320, 130, t, 0.28, 0.12); },
  granada: (a, o, t) => { a.noiseBurst(o, t, 0.25, 0.2, 'bandpass', 600, 2000, 2); },
  boom: (a, o, t) => { a.osc(o, 'sine', 110, 30, t, 0.7, 0.8); a.noiseBurst(o, t, 0.6, 0.6, 'lowpass', 1600, 120); for (let i = 0; i < 4; i++) a.noiseBurst(o, t + 0.1 + i * 0.06, 0.12, 0.25, 'lowpass', 900, 300); },
  eliminado: (a, o, t) => { [523, 659, 784, 1046].forEach((f, i) => a.osc(o, 'triangle', f, f, t + i * 0.07, 0.18, 0.22)); },
  cazador_fuera: (a, o, t) => { [392, 330, 262, 196].forEach((f, i) => a.osc(o, 'square', f, f * 0.97, t + i * 0.12, 0.2, 0.12)); },
  // Disfraz
  disfraz: (a, o, t) => { a.noiseBurst(o, t, 0.3, 0.3, 'bandpass', 400, 3000, 1.2); a.osc(o, 'sine', 300, 1100, t, 0.25, 0.2); },
  nocabe: (a, o, t) => { a.osc(o, 'square', 200, 200, t, 0.1, 0.12); a.osc(o, 'square', 150, 150, t + 0.13, 0.14, 0.12); },
  bloqueo: (a, o, t) => { a.osc(o, 'triangle', 600, 900, t, 0.08, 0.2); },
  desbloqueo: (a, o, t) => { a.osc(o, 'triangle', 900, 600, t, 0.08, 0.2); },
  ancla: (a, o, t) => { a.osc(o, 'sine', 160, 90, t, 0.18, 0.4); a.noiseBurst(o, t, 0.08, 0.2, 'lowpass', 600); },
  // Silbidos (mismo orden que WHISTLES en props.js)
  pitido: (a, o, t) => { a.vib(o, 'sine', 1500, t, 0.22, 0.35, 12, 40, 1900); a.vib(o, 'sine', 1900, t + 0.28, 0.32, 0.35, 12, 50, 1400); },
  pedo: (a, o, t) => {
    const flt = a.ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 420; flt.connect(o);
    a.vib(flt, 'sawtooth', 95, t, 0.75, 0.6, 23, 25, 70);
    a.noiseBurst(flt, t, 0.7, 0.3, 'lowpass', 300, 120);
  },
  claxon: (a, o, t) => { for (const k of [0, 0.28]) { a.osc(o, 'square', 392, 392, t + k, 0.22, 0.18, 0.01); a.osc(o, 'square', 494, 494, t + k, 0.22, 0.14, 0.01); } },
  risa: (a, o, t) => {
    const flt = a.ctx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 1100; flt.Q.value = 2; flt.connect(o);
    for (let i = 0; i < 5; i++) a.osc(flt, 'sawtooth', 420 - i * 25, 380 - i * 25, t + i * 0.13, 0.1, 0.6, 0.01);
  },
  cuac: (a, o, t) => {
    const flt = a.ctx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 1300; flt.Q.value = 3; flt.connect(o);
    a.osc(flt, 'sawtooth', 700, 420, t, 0.18, 0.7); a.osc(flt, 'sawtooth', 680, 400, t + 0.24, 0.2, 0.7);
  },
  boing: (a, o, t) => { a.vib(o, 'sine', 160, t, 0.7, 0.4, 14, 90, 520); },
  grillo: (a, o, t) => { for (let i = 0; i < 6; i++) a.osc(o, 'sine', 4200, 4400, t + i * 0.07 + (i > 2 ? 0.15 : 0), 0.05, 0.12); },
  trompeta: (a, o, t) => {
    const flt = a.ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 1800; flt.connect(o);
    [523, 659, 784].forEach((f, i) => a.osc(flt, 'sawtooth', f, f, t + i * 0.13, 0.14, 0.25, 0.02));
    a.vib(flt, 'sawtooth', 1046, t + 0.4, 0.4, 0.25, 7, 15);
  },
  // Movimiento
  paso: (a, o, t, op) => { a.noiseBurst(o, t, 0.06, 0.12 * (op.k ?? 1), 'lowpass', 500, 200); },
  arrastre: (a, o, t, op) => { a.noiseBurst(o, t, 0.18, 0.18 * (op.k ?? 1), 'bandpass', 300 + 400 * (1 - (op.k ?? 1)), 200, 0.8); },
  salto: (a, o, t) => { a.osc(o, 'sine', 300, 600, t, 0.12, 0.12); },
  doble_salto: (a, o, t) => { a.osc(o, 'sine', 420, 980, t, 0.14, 0.16); a.noiseBurst(o, t, 0.1, 0.12, 'bandpass', 1800, 600); },
  // Interfaz y ronda
  clic: (a, o, t) => { a.osc(o, 'triangle', 700, 900, t, 0.05, 0.15); },
  hover: (a, o, t) => { a.osc(o, 'sine', 1200, 1300, t, 0.03, 0.05); },
  tic: (a, o, t) => { a.osc(o, 'square', 880, 880, t, 0.06, 0.1); },
  empieza: (a, o, t) => { [392, 523, 659, 784].forEach((f, i) => a.osc(o, 'square', f, f, t + i * 0.09, 0.16, 0.12)); },
  victoria: (a, o, t) => { [523, 659, 784, 659, 784, 1046].forEach((f, i) => a.osc(o, 'triangle', f, f, t + i * 0.11, 0.2, 0.25)); },
  derrota: (a, o, t) => { [523, 494, 466, 440].forEach((f, i) => a.osc(o, 'triangle', f, f * 0.98, t + i * 0.18, 0.25, 0.22)); },
  radar: (a, o, t) => { a.osc(o, 'sine', 1200, 1200, t, 0.15, 0.25); a.osc(o, 'sine', 1200, 1200, t + 0.25, 0.3, 0.2); },
  mensaje: (a, o, t) => { a.osc(o, 'sine', 990, 1320, t, 0.08, 0.12); },
};
