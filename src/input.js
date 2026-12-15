// Keyboard + gamepad + touch input with per-frame "pressed" edges.
// Keyboard bindings can be remapped, and "character" layout maps by the
// printed key instead of the physical position for non-QWERTY keyboards.

import { W, H, clamp } from './core.js';

export const DEFAULT_BINDINGS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyZ'],
  attack: ['KeyJ', 'KeyX'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyK'],
  sprint: ['ControlLeft', 'ControlRight', 'KeyG'],
  special: ['KeyR'],
  throw: ['KeyF', 'KeyQ'],
  heal: ['KeyL', 'KeyV'],
  interact: ['KeyE'],
  study: ['KeyC', 'KeyU'],
  map: ['Tab', 'KeyM'],
  pause: ['Escape', 'KeyP'],
  confirm: ['Enter', 'KeyE', 'KeyJ', 'Space'],
  back: ['Escape', 'Backspace'],
};

// Actions shown on the rebinding screen (in this order).
export const REMAP_ACTIONS = [
  ['left', 'Move left'], ['right', 'Move right'], ['up', 'Aim / climb up'], ['down', 'Drop / climb down'],
  ['jump', 'Jump'], ['attack', 'Strike'], ['dash', 'Rune dash'], ['sprint', 'Sprint (hold)'],
  ['special', 'Rune Nova'], ['throw', 'Throw axe'], ['heal', 'Drink mead'], ['interact', 'Interact'],
  ['study', 'Open the Study'], ['map', 'Open the map'], ['pause', 'Pause'],
];

const ACTION_SET = new Set(Object.keys(DEFAULT_BINDINGS));

// Character-layout events: map the printed key to a canonical code.
function eventCodeForCharacter(ev) {
  const k = ev.key;
  if (!k) return ev.code;
  if (k === ' ') return 'Space';
  if (k.length === 1) {
    const ch = k.toUpperCase();
    if (ch >= 'A' && ch <= 'Z') return 'Key' + ch;
    if (ch >= '0' && ch <= '9') return 'Digit' + ch;
    return ev.code;
  }
  switch (k) {
    case 'Enter': return 'Enter';
    case 'Escape': case 'Esc': return 'Escape';
    case 'Tab': return 'Tab';
    case 'Backspace': return 'Backspace';
    case 'ArrowLeft': return 'ArrowLeft';
    case 'ArrowRight': return 'ArrowRight';
    case 'ArrowUp': return 'ArrowUp';
    case 'ArrowDown': return 'ArrowDown';
    case 'Shift': return 'ShiftLeft';
    case 'Control': return 'ControlLeft';
    case 'Alt': return 'AltLeft';
    default: return ev.code;
  }
}

export function keyLabel(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map = {
    ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ArrowUp: 'UP', ArrowDown: 'DOWN',
    Space: 'SPACE', ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'L-CTRL', ControlRight: 'R-CTRL',
    AltLeft: 'L-ALT', AltRight: 'R-ALT', Enter: 'ENTER', Escape: 'ESC', Tab: 'TAB', Backspace: 'BACK',
    NumpadEnter: 'NUM ENTER', NumpadAdd: 'NUM +', NumpadSubtract: 'NUM -', Numpad0: 'NUM 0',
    Numpad1: 'NUM 1', Numpad2: 'NUM 2', Numpad3: 'NUM 3', Numpad4: 'NUM 4', Numpad5: 'NUM 5',
    Numpad6: 'NUM 6', Numpad7: 'NUM 7', Numpad8: 'NUM 8', Numpad9: 'NUM 9',
  };
  return map[code] || code.replace(/^Key/, '').replace(/^Digit/, '').toUpperCase();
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
    this.gamepadActive = false;
    this.padPrev = [];
    this.anyKeyPressed = false;
    this.lastInputType = null;
    this.pointer = { x: 0, y: 0, clicked: false, justClicked: false };
    // Touch state is written by TouchControls, read by the game.
    this.touch = { held: new Set(), axis: 0, active: false, interactHeld: false };
    this.customBindings = {};
    this.keyLayout = 'physical';
    this.codeToActions = {};
    this.captureCb = null;
    this._rebuildMap();
  }

  _rebuildMap() {
    const map = {};
    for (const action of Object.keys(DEFAULT_BINDINGS)) {
      const custom = this.customBindings[action];
      let codes = DEFAULT_BINDINGS[action];
      if (custom) codes = [custom, ...DEFAULT_BINDINGS[action].slice(1).filter((c) => c !== custom)];
      for (const code of codes) (map[code] ||= []).push(action);
    }
    this.codeToActions = map;
  }

  // settings: { bindings: { action: code }, keyLayout: 'physical' | 'character' }
  configure(opts = {}) {
    if (opts.bindings && typeof opts.bindings === 'object') {
      const next = {};
      for (const [action, code] of Object.entries(opts.bindings)) {
        if (ACTION_SET.has(action) && typeof code === 'string' && code) next[action] = code;
      }
      this.customBindings = next;
    }
    if (opts.keyLayout === 'physical' || opts.keyLayout === 'character') this.keyLayout = opts.keyLayout;
    this._rebuildMap();
  }

  resetBindings() {
    this.customBindings = {};
    this._rebuildMap();
  }

  primaryCode(action) {
    return this.customBindings[action] || DEFAULT_BINDINGS[action]?.[0] || null;
  }

  captureNextKey(cb) {
    this.captureCb = cb;
  }

  cancelCapture() {
    this.captureCb = null;
  }

  init(target = window) {
    if (this._bound) return;
    this._bound = true;

    target.addEventListener('keydown', (e) => {
      const mapped = this.keyLayout === 'character' ? eventCodeForCharacter(e) : e.code;
      if (this.captureCb) {
        // Rebinding swallows the key completely.
        e.preventDefault();
        const cb = this.captureCb;
        this.captureCb = null;
        cb(mapped, e);
        return;
      }
      const codes = this.codeToActions[mapped];
      if (codes) e.preventDefault();
      if (e.repeat) return;
      this.anyKeyPressed = true;
      this.lastInputType = 'keyboard';
      this.down.add(mapped);
      // Physical and character codes can collide; track by canonical action.
      if (codes) for (const a of codes) if (!this.down.has('__' + a)) this.queue.add(a);
      for (const a of codes || []) this.down.add('__' + a);
      // A real key means the player is not using touch right now.
      if (this.touch.active) this.touch.active = false;
    });

    target.addEventListener('keyup', (e) => {
      const mapped = this.keyLayout === 'character' ? eventCodeForCharacter(e) : e.code;
      const codes = this.codeToActions[mapped];
      if (codes) e.preventDefault();
      this.down.delete(mapped);
      if (!codes) return;
      for (const a of codes) {
        const stillHeld = this._actionHeldByKeyboard(a);
        if (!stillHeld) {
          this.down.delete('__' + a);
          this.releaseQueue.add(a);
        }
      }
    });

    target.addEventListener('blur', () => {
      this.down.clear();
      this.queue.clear();
      this.touch.held.clear();
      this.touch.axis = 0;
    });

    window.addEventListener('gamepadconnected', (e) => {
      this.gamepadIndex = e.gamepad.index;
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.gamepadIndex = null;
      this.gamepadActive = false;
    });

    const canvas = document.getElementById('game');
    if (canvas) {
      const toLocal = (ev) => {
        const r = canvas.getBoundingClientRect();
        this.pointer.x = ((ev.clientX - r.left) / r.width) * W;
        this.pointer.y = ((ev.clientY - r.top) / r.height) * H;
      };
      canvas.addEventListener('pointermove', toLocal);
      canvas.addEventListener('pointerdown', (ev) => {
        toLocal(ev);
        // Touch controls own their pointers; only plain clicks/drags reach menus.
        this.pointer.clicked = true;
        this.anyKeyPressed = true;
        if (ev.pointerType === 'mouse') this.lastInputType = 'keyboard';
        canvas.focus({ preventScroll: true });
        ev.preventDefault();
      });
    }
  }

  _actionHeldByKeyboard(action) {
    const custom = this.customBindings[action];
    let codes = DEFAULT_BINDINGS[action] || [];
    if (custom) codes = [custom, ...codes.slice(1).filter((c) => c !== custom)];
    return codes.some((c) => this.down.has(c));
  }

  // ------------------------------------------------------------------ touch bridge
  // TouchControls calls these on real pointer events.
  touchDown(action, analogAxis = null) {
    if (!ACTION_SET.has(action)) return;
    this.lastInputType = 'touch';
    if (analogAxis != null) this.touch.axis = clamp(analogAxis, -1, 1);
    if (this.touch.held.has(action)) return;
    this.touch.held.add(action);
    this.queue.add(action);
  }

  touchMove(analogAxis) {
    this.touch.axis = clamp(analogAxis, -1, 1);
    if (Math.abs(this.touch.axis) > 0.05) this.lastInputType = 'touch';
  }

  touchUp(action) {
    if (!this.touch.held.has(action)) return;
    this.touch.held.delete(action);
    this.releaseQueue.add(action);
  }

  touchClear() {
    for (const a of [...this.touch.held]) this.releaseQueue.add(a);
    this.touch.held.clear();
    this.touch.axis = 0;
  }

  pollGamepad() {
    if (this.gamepadIndex === null || !navigator.getGamepads) return;
    const pad = navigator.getGamepads()[this.gamepadIndex];
    if (!pad) return;
    const ax = pad.axes[0] || 0;
    const ay = pad.axes[1] || 0;
    const z = (v) => (Math.abs(v) > 0.28 ? v : 0);
    const b = pad.buttons.map((x) => x.pressed || x.value > 0.4);
    const map = {
      left: ax < -0.35 || b[14],
      right: ax > 0.35 || b[15],
      up: ay < -0.45 || b[12],
      down: ay > 0.45 || b[13],
      jump: b[0],
      attack: b[2],
      dash: b[1],
      sprint: b[6] || b[7],
      special: b[5],
      throw: b[10],
      heal: b[4],
      interact: b[3],
      pause: b[9],
      map: b[8],
      study: b[12] && b[4] ? false : b[11],
      confirm: b[0],
      back: b[1],
    };
    let any = false;
    for (const [action, held] of Object.entries(map)) {
      const was = !!this.padPrev[action];
      if (held && !was) {
        this.queue.add(action);
        any = true;
      }
      if (!held && was) this.releaseQueue.add(action);
      if (held) { this.down.add('__pad_' + action); any = true; }
      else this.down.delete('__pad_' + action);
    }
    if (any) {
      this.gamepadActive = true;
      this.lastInputType = 'gamepad';
      this.touch.active = false;
    }
    this.padAxis = z(ax);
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
    const custom = this.customBindings[action];
    let codes = DEFAULT_BINDINGS[action] || [];
    if (custom) codes = [custom, ...codes.slice(1).filter((c) => c !== custom)];
    return this.down.has('__pad_' + action) || this.touch.held.has(action) ||
      codes.some((c) => this.down.has(c)) || this.down.has('__' + action);
  }

  justPressed(action) {
    return this.pressed.has(action);
  }

  justReleased(action) {
    return this.released.has(action);
  }

  // Analog horizontal value in [-1, 1] from keyboard, touch stick or gamepad.
  axisX() {
    const kb = (this.isDown('right') && !this.down.has('__pad_right') && !(this.touch.held.has('right')) ? 1 : 0) -
      (this.isDown('left') && !this.down.has('__pad_left') && !(this.touch.held.has('left')) ? 1 : 0);
    let v = kb;
    if (this.touch.held.has('right')) v += Math.max(0.35, this.touch.axis);
    if (this.touch.held.has('left')) v += Math.min(-0.35, this.touch.axis);
    if (!this.touch.held.has('left') && !this.touch.held.has('right')) v += this.touch.axis;
    if (this.padAxis) v += this.padAxis;
    if (this.down.has('__pad_left')) v -= 1;
    if (this.down.has('__pad_right')) v += 1;
    return clamp(v, -1, 1);
  }

  // True when the player is asking for a sprint (keyboard hold, touch stick
  // pushed to the rim, touch sprint button or gamepad trigger).
  wantsSprint() {
    if (this.isDown('sprint')) return true;
    if (Math.abs(this.touch.axis) > 0.92) return true;
    return false;
  }

  clearFrame() {
    this.pressed = new Set();
    this.released = new Set();
    this.queue.clear();
    this.releaseQueue.clear();
    this.pointer.justClicked = false;
  }
}

export const Input = new InputManager();
