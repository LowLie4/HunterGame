// Entrada: teclado, ratón (bloqueo del puntero) y mando (Gamepad API).

const KEY_ACTIONS = {
  KeyE: 'use', KeyR: 'lock', KeyF: 'anchor', KeyQ: 'whistle', KeyG: 'grenade', KeyX: 'weapon',
  KeyL: 'flashlight', KeyT: 'chat', Tab: 'scores', Enter: 'chat', KeyV: 'view',
  Digit1: 'phrase1', Digit2: 'phrase2', Digit3: 'phrase3', Digit4: 'phrase4', Digit5: 'phrase5',
  Digit6: 'phrase6', Digit7: 'phrase7', Digit8: 'phrase8', Digit9: 'phrase9',
};

// Botones del mando (distribución estándar)
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const PAD_ACTIONS = { [PAD.X]: 'use', [PAD.LB]: 'lock', [PAD.B]: 'anchor', [PAD.Y]: 'whistle', [PAD.LT]: 'grenade', [PAD.RB]: 'weapon', [PAD.START]: 'pause', [PAD.BACK]: 'scores', [PAD.RS]: 'flashlight', [PAD.UP]: 'phrase1', [PAD.RIGHT]: 'phrase2', [PAD.DOWN]: 'phrase3', [PAD.LEFT]: 'phrase4' };

export class Input {
  constructor(target) {
    this.target = target;
    this.keys = new Set();
    this.mouse = { dx: 0, dy: 0, left: false, right: false };
    this.handlers = new Set();
    this.enabled = false;           // solo se leen controles de juego cuando está activo
    this.typing = false;            // escribiendo en el chat
    this.sens = 1;
    this.invertY = false;
    this.padPrev = [];
    this.padActive = false;
    this.locked = false;

    window.addEventListener('keydown', (e) => this._key(e, true));
    window.addEventListener('keyup', (e) => this._key(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.left = this.mouse.right = false; });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouse.dx += e.movementX || 0;
      this.mouse.dy += e.movementY || 0;
    });
    target.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) { this.mouse.left = true; this._emit('primary'); }
      if (e.button === 2) { this.mouse.right = true; this._emit('secondary'); }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener('wheel', (e) => { if (this.locked && this.enabled) this._emit(e.deltaY > 0 ? 'weapon' : 'weaponPrev'); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.target;
      this._emit(this.locked ? 'locked' : 'unlocked');
    });
  }

  on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  _emit(a, extra) { for (const h of this.handlers) h(a, extra); }

  _key(e, down) {
    if (this.typing) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (down) {
      if (e.code === 'Tab') e.preventDefault();
      if (e.repeat) { this.keys.add(e.code); return; }
      this.keys.add(e.code);
      // Una pulsación muy corta (entre dos pasos de física) no se pierde: cuenta en el siguiente paso
      if (e.code === 'Space') this.jumpTap = true;
      const a = KEY_ACTIONS[e.code];
      if (a) this._emit(a, { down: true });
      if (e.code === 'Escape') this._emit('escape');
    } else {
      this.keys.delete(e.code);
      if (e.code === 'Tab') this._emit('scoresUp');
    }
  }

  lock() {
    if (document.pointerLockElement === this.target) return;
    const r = this.target.requestPointerLock && this.target.requestPointerLock();
    if (r && r.catch) r.catch(() => {});
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }

  // Ejes de movimiento: { mx (derecha +), mz (adelante +) }
  move() {
    let mx = 0, mz = 0;
    if (!this.enabled || this.typing) return { mx, mz };
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) mz += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) mz -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    const pad = this.pad;
    if (pad) {
      const x = dead(pad.axes[0]), y = dead(pad.axes[1]);
      if (x || y) { mx = x; mz = -y; }
    }
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    return { mx, mz };
  }

  held(name) {
    if (!this.enabled || this.typing) return false;
    const pad = this.pad;
    if (name === 'jump') {
      const tap = this.jumpTap;
      this.jumpTap = false;
      return tap || this.keys.has('Space') || !!(pad && pad.buttons[PAD.A]?.pressed);
    }
    if (name === 'fire') return this.mouse.left || !!(pad && pad.buttons[PAD.RT]?.value > 0.4);
    if (name === 'scores') return this.keys.has('Tab') || !!(pad && pad.buttons[PAD.BACK]?.pressed);
    return false;
  }

  // Giro acumulado de la cámara desde la última lectura (radianes)
  look(dt) {
    const s = 0.0022 * this.sens;
    let yaw = -this.mouse.dx * s, pitch = -this.mouse.dy * s * (this.invertY ? -1 : 1);
    this.mouse.dx = this.mouse.dy = 0;
    const pad = this.pad;
    if (pad && this.enabled) {
      const rx = dead(pad.axes[2]), ry = dead(pad.axes[3]);
      yaw -= rx * Math.abs(rx) * 3.2 * this.sens * dt;
      pitch -= ry * Math.abs(ry) * 2.4 * this.sens * dt * (this.invertY ? -1 : 1);
    }
    if (!this.enabled) return { yaw: 0, pitch: 0 };
    return { yaw, pitch };
  }

  // Leer el mando (una vez por fotograma)
  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const p of pads) if (p && p.connected) { pad = p; break; }
    this.pad = pad;
    if (!pad) { this.padPrev = []; return; }
    const now = pad.buttons.map((b) => b.pressed || b.value > 0.5);
    if (!this.padActive && now.some(Boolean)) { this.padActive = true; this._emit('padConnected'); }
    now.forEach((p, i) => {
      if (p && !this.padPrev[i]) {
        if (i === PAD.RT) this._emit('primary');
        const a = PAD_ACTIONS[i];
        if (a) this._emit(a, { down: true, pad: true });
      }
      if (!p && this.padPrev[i] && i === PAD.BACK) this._emit('scoresUp');
    });
    this.padPrev = now;
  }
}

function dead(v) { return Math.abs(v || 0) < 0.18 ? 0 : v; }
