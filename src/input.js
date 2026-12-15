// Keyboard + gamepad input with per-frame "pressed" edges.

import { W, H } from './core.js';

const BINDINGS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyZ'],
  attack: ['KeyJ', 'KeyX'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyK'],
  throw: ['KeyF', 'KeyQ'],
  heal: ['KeyL', 'KeyV'],
  interact: ['KeyE'],
  study: ['KeyC', 'KeyU'],
  map: ['Tab', 'KeyM'],
  pause: ['Escape', 'KeyP'],
  confirm: ['Enter', 'KeyE', 'KeyJ', 'Space'],
  back: ['Escape', 'Backspace'],
};

const CODE_TO_ACTIONS = {};
for (const [action, codes] of Object.entries(BINDINGS)) {
  for (const code of codes) {
    (CODE_TO_ACTIONS[code] ||= []).push(action);
  }
}

class InputManager {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.queue = new Set();
    this.releaseQueue = new Set();
    this.enabled = true;
    this.gamepadIndex = null;
    this.padPrev = [];
    this.anyKeyPressed = false;
    this.pointer = { x: 0, y: 0, clicked: false, justClicked: false };
  }

  init(target = window) {
    if (this._bound) return;
    this._bound = true;

    target.addEventListener('keydown', (e) => {
      // Do not steal browser shortcuts except for the game keys we use.
      const codes = CODE_TO_ACTIONS[e.code];
      if (codes) e.preventDefault();
      if (e.repeat) return;
      this.anyKeyPressed = true;
      this.down.add(e.code);
      if (codes) for (const a of codes) if (!this.down.has('__' + a)) this.queue.add(a);
      for (const a of codes || []) this.down.add('__' + a);
    });

    target.addEventListener('keyup', (e) => {
      const codes = CODE_TO_ACTIONS[e.code];
      if (codes) e.preventDefault();
      this.down.delete(e.code);
      if (!codes) return;
      for (const a of codes) {
        const stillHeld = BINDINGS[a].some((c) => this.down.has(c));
        if (!stillHeld) {
          this.down.delete('__' + a);
          this.releaseQueue.add(a);
        }
      }
    });

    target.addEventListener('blur', () => {
      this.down.clear();
      this.queue.clear();
    });

    window.addEventListener('gamepadconnected', (e) => {
      this.gamepadIndex = e.gamepad.index;
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.gamepadIndex = null;
    });

    const canvas = document.getElementById('game');
    if (canvas) {
      const toLocal = (ev) => {
        const r = canvas.getBoundingClientRect();
        // Logical 960x540 space, independent of the backing-store render scale.
        this.pointer.x = ((ev.clientX - r.left) / r.width) * W;
        this.pointer.y = ((ev.clientY - r.top) / r.height) * H;
      };
      canvas.addEventListener('pointermove', toLocal);
      canvas.addEventListener('pointerdown', (ev) => {
        toLocal(ev);
        this.pointer.clicked = true;
        this.anyKeyPressed = true;
        canvas.focus({ preventScroll: true });
        ev.preventDefault();
      });
    }
  }

  pollGamepad() {
    if (this.gamepadIndex === null || !navigator.getGamepads) return;
    const pad = navigator.getGamepads()[this.gamepadIndex];
    if (!pad) return;
    const ax = pad.axes[0] || 0;
    const ay = pad.axes[1] || 0;
    const b = pad.buttons.map((x) => x.pressed || x.value > 0.4);
    const map = {
      left: ax < -0.35 || b[14],
      right: ax > 0.35 || b[15],
      up: ay < -0.45 || b[12],
      down: ay > 0.45 || b[13],
      jump: b[0],
      attack: b[2] || b[3],
      dash: b[1] || b[5],
      throw: b[7] || b[10],
      heal: b[4],
      interact: b[3],
      pause: b[9],
      map: b[8],
      confirm: b[0],
      back: b[1],
    };
    for (const [action, held] of Object.entries(map)) {
      const was = !!this.padPrev[action];
      if (held && !was) this.queue.add(action);
      if (!held && was) this.releaseQueue.add(action);
      this.down.add('__pad_' + action);
      if (!held) this.down.delete('__pad_' + action);
    }
    this.padPrev = map;
  }

  update() {
    this.pollGamepad();
    this.pressed = this.queue;
    this.released = this.releaseQueue;
    this.queue = new Set();
    this.releaseQueue = new Set();
    this.pointer.justClicked = this.pointer.clicked;
    this.pointer.clicked = false;
  }

  isDown(action) {
    const codes = BINDINGS[action] || [];
    return this.down.has('__pad_' + action) || codes.some((c) => this.down.has(c)) || this.down.has('__' + action);
  }

  justPressed(action) {
    return this.pressed.has(action);
  }

  justReleased(action) {
    return this.released.has(action);
  }

  axisX() {
    return (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
  }
}

export const Input = new InputManager();
