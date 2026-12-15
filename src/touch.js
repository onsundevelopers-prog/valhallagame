// On-screen touch controls: floating joystick, multitouch action buttons,
// small menu pills, custom positions, size and opacity. All input is fed
// into Input through its touch bridge so every mechanic works unchanged.

import { W, H, TAU, clamp, text, rgba, lerp } from './core.js';

export const TOUCH_DEFAULTS = {
  touchMode: 'auto',        // auto | on | off
  touchSize: 1,             // 0.85 .. 1.25
  touchOpacity: 0.82,       // 0.25 .. 1
  touchLayout: 'standard',  // standard | lefty | custom
  touchPos: null,           // { id: [x, y] } in logical 960x540 space
};

const GOLD = '#d8bd86';
const BONE = '#efe6d2';

// Base layout for right-handed play. Positions are logical canvas pixels.
export const TOUCH_BUTTONS = [
  { id: 'strike', action: 'attack', label: 'STRIKE', r: 40, x: 866, y: 386 },
  { id: 'jump', action: 'jump', label: 'JUMP', r: 36, x: 768, y: 434 },
  { id: 'dash', action: 'dash', label: 'DASH', r: 31, x: 898, y: 292 },
  { id: 'throw', action: 'throw', label: 'AXE', r: 30, x: 800, y: 326 },
  { id: 'heal', action: 'heal', label: 'MEAD', r: 27, x: 704, y: 472 },
  { id: 'nova', action: 'special', label: 'NOVA', r: 28, x: 700, y: 396, need: 'nova' },
  { id: 'interact', action: 'interact', label: 'USE', r: 30, x: 702, y: 308, contextual: true },
  { id: 'run', action: 'sprint', label: 'RUN', r: 27, x: 268, y: 470 },
];

export const TOUCH_MENU = [
  { id: 'menuStudy', action: 'study', label: 'STUDY', x: W / 2 - 88, y: 24, w: 74, h: 24 },
  { id: 'menuMap', action: 'map', label: 'MAP', x: W / 2, y: 24, w: 62, h: 24 },
  { id: 'menuPause', action: 'pause', label: 'PAUSE', x: W / 2 + 86, y: 24, w: 70, h: 24 },
];

const JOY_DEFAULT = { x: 146, y: 392, r: 62 };

export class TouchControls {
  constructor() {
    this.canvas = null;
    this.enabled = false;
    this.mode = 'title';
    this.editMode = false;
    this.settings = null;
    this.onLayoutChange = null;
    // pointer state
    this.pointers = new Map();       // pointerId -> { kind, key, originX, originY, x, y, action }
    this.pressed = new Set();        // ids currently held
    this.ripples = [];               // { x, y, r, max, t, color }
    this.joy = { active: false, id: null, ox: JOY_DEFAULT.x, oy: JOY_DEFAULT.y, x: JOY_DEFAULT.x, y: JOY_DEFAULT.y, ax: 0, ay: 0 };
    this.drag = null;                // layout editor drag { id, dx, dy }
    this.coarse = false;
    this.t = 0;
    this.lastMode = null;
  }

  init() {
    if (this._bound) return;
    this._bound = true;
    this.canvas = document.getElementById('game');
    if (!this.canvas) return;
    try {
      this.coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
        (navigator.maxTouchPoints || 0) > 0;
    } catch (e) { this.coarse = false; }

    const opts = { passive: false };
    this.canvas.addEventListener('pointerdown', (e) => this.onDown(e), opts);
    this.canvas.addEventListener('pointermove', (e) => this.onMove(e), opts);
    this.canvas.addEventListener('pointerup', (e) => this.onUp(e), opts);
    this.canvas.addEventListener('pointercancel', (e) => this.onUp(e, true), opts);
    this.canvas.addEventListener('lostpointercapture', (e) => this.onUp(e, true), opts);
    // Stop scroll, pinch zoom, double-tap zoom and long-press menus during play.
    this.canvas.addEventListener('touchmove', (e) => {
      if (this.enabled || this.editMode) e.preventDefault();
    }, opts);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    const stopGesture = (e) => e.preventDefault();
    document.addEventListener('gesturestart', stopGesture, opts);
    document.addEventListener('gesturechange', stopGesture, opts);
    document.addEventListener('dblclick', (e) => {
      if (this.enabled) e.preventDefault();
    }, opts);
  }

  setSettings(settings) {
    this.settings = settings;
  }

  setEditMode(on, settings = null, onChange = null) {
    this.editMode = !!on;
    if (settings) this.settings = settings;
    if (onChange) this.onLayoutChange = onChange;
    this.releaseAll();
    this.drag = null;
  }

  // ------------------------------------------------------------- geometry

  get size() {
    return clamp((this.settings && this.settings.touchSize) || 1, 0.85, 1.25);
  }

  get opacity() {
    return clamp((this.settings && this.settings.touchOpacity) || 0.82, 0.25, 1);
  }

  get layout() {
    return (this.settings && this.settings.touchLayout) || 'standard';
  }

  isVisible(mode, Input) {
    if (this.editMode) return false;
    if (mode !== 'play') return false;
    const s = this.settings || {};
    const modeSet = s.touchMode || 'auto';
    if (modeSet === 'off') return false;
    if (modeSet === 'on') return true;
    // AUTO: show while the player is using touch, or on a touch-first device
    // before any keyboard or gamepad input arrives.
    if (Input && Input.touch.active) return true;
    const usedOther = Input && (Input.lastInputType === 'keyboard' || Input.lastInputType === 'gamepad');
    return this.coarse && !usedOther;
  }

  // Saved/custom position for a control, or its default.
  basePos(id) {
    const custom = this.settings && this.settings.touchPos;
    if (this.layout === 'custom' && custom && Array.isArray(custom[id])) {
      return { x: custom[id][0], y: custom[id][1] };
    }
    if (id === 'joystick') {
      return this.layout === 'lefty'
        ? { x: W - JOY_DEFAULT.x, y: JOY_DEFAULT.y }
        : { x: JOY_DEFAULT.x, y: JOY_DEFAULT.y };
    }
    const b = TOUCH_BUTTONS.find((x) => x.id === id);
    if (!b) return { x: 0, y: 0 };
    if (this.layout === 'lefty') return { x: W - b.x, y: b.y };
    return { x: b.x, y: b.y };
  }

  posFor(btn) {
    const k = this.size;
    if (this.layout === 'custom') return this.basePos(btn.id);
    const anchor = btn.id === 'run' ? { x: 150, y: 400 } : { x: 782, y: 400 };
    const p = this.basePos(btn.id);
    return { x: anchor.x + (p.x - anchor.x) * k, y: anchor.y + (p.y - anchor.y) * k };
  }

  radiusFor(btn) {
    return btn.r * (0.86 + 0.14 * this.size) * (0.92 + 0.08 * this.size);
  }

  joyPos() {
    const p = this.basePos('joystick');
    return { x: p.x, y: p.y, r: JOY_DEFAULT.r * (0.86 + 0.14 * this.size) };
  }

  visibleButtons(game) {
    const out = [];
    for (const b of TOUCH_BUTTONS) {
      if (b.need === 'nova' && !(game && game.hasNova)) continue;
      if (b.contextual && !(game && game.nearInteract)) continue;
      out.push(b);
    }
    return out;
  }

  // ------------------------------------------------------------- pointers

  local(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  onDown(e) {
    if (!this.canvas) return;
    const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (this.editMode) {
      e.preventDefault();
      const p = this.local(e);
      this.editDown(e, p);
      return;
    }
    if (!isTouch) return; // mouse users keep the normal click flow
    const Input = this.InputRef;
    const game = this.gameRef;
    if (game && (game.dialogueOpen || game.loreOpen)) return;
    // AUTO mode: a real touch brings the controls back after keyboard or gamepad use.
    const modeSet = (this.settings && this.settings.touchMode) || 'auto';
    if (this.mode === 'play' && modeSet !== 'off' && Input) {
      Input.lastInputType = 'touch';
      Input.touch.active = true;
      this.enabled = true;
    }
    if (!this.enabled) return;
    e.preventDefault();
    if (e.stopPropagation) e.stopPropagation();
    const p = this.local(e);
    try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }

    // menu pills first
    for (const m of TOUCH_MENU) {
      if (Math.abs(p.x - m.x) <= m.w / 2 + 6 && Math.abs(p.y - m.y) <= m.h / 2 + 8) {
        this.pointers.set(e.pointerId, { kind: 'menu', id: m.id, action: m.action, x: p.x, y: p.y });
        this.pressed.add(m.id);
        if (Input) Input.touchDown(m.action);
        this.ripple(m.x, m.y, 20, GOLD);
        return;
      }
    }

    // action buttons
    const btns = this.visibleButtons(game);
    for (const b of btns) {
      const c = this.posFor(b);
      const r = this.radiusFor(b) + 10;
      if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 <= r * r) {
        this.pointers.set(e.pointerId, { kind: 'button', id: b.id, action: b.action, x: p.x, y: p.y, cx: c.x, cy: c.y });
        this.pressed.add(b.id);
        if (Input) Input.touchDown(b.action);
        this.ripple(c.x, c.y, this.radiusFor(b) + 10, BONE);
        return;
      }
    }

    // floating joystick: touch anywhere on the left side below the menu row
    if (p.x < W * 0.46 && p.y > 96) {
      if (this.joy.active) return; // one joystick finger only
      this.joy.active = true;
      this.joy.id = e.pointerId;
      this.joy.ox = p.x;
      this.joy.oy = p.y;
      this.joy.x = p.x;
      this.joy.y = p.y;
      this.joy.ax = 0;
      this.joy.ay = 0;
      this.pointers.set(e.pointerId, { kind: 'joy' });
      this.pressed.add('joystick');
      this.ripple(p.x, p.y, 70, GOLD);
    }
  }

  onMove(e) {
    if (!this.canvas) return;
    if (this.editMode) {
      e.preventDefault();
      this.editMove(e);
      return;
    }
    const rec = this.pointers.get(e.pointerId);
    if (!rec) return;
    e.preventDefault();
    const p = this.local(e);
    if (rec.kind === 'joy') {
      this.moveJoy(p.x, p.y);
    }
  }

  moveJoy(x, y) {
    const maxR = 58 * (0.86 + 0.14 * this.size);
    let dx = x - this.joy.ox;
    let dy = y - this.joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    this.joy.x = this.joy.ox + dx;
    this.joy.y = this.joy.oy + dy;
    const mag = clamp(d / maxR, 0, 1);
    const dead = 0.16;
    const ax = mag > dead ? (dx / (d || 1)) * ((mag - dead) / (1 - dead)) : 0;
    this.joy.ax = ax;
    this.joy.ay = mag > dead ? (dy / (d || 1)) * ((mag - dead) / (1 - dead)) : 0;
    const Input = this.InputRef;
    if (!Input) return;
    Input.touchMove(ax);
    if (ax > 0.2) {
      if (!Input.touch.held.has('right')) { if (Input.touch.held.has('left')) Input.touchUp('left'); Input.touchDown('right', ax); }
      else Input.touchMove(ax);
    } else if (ax < -0.2) {
      if (!Input.touch.held.has('left')) { if (Input.touch.held.has('right')) Input.touchUp('right'); Input.touchDown('left', ax); }
      else Input.touchMove(ax);
    } else {
      if (Input.touch.held.has('right')) Input.touchUp('right');
      if (Input.touch.held.has('left')) Input.touchUp('left');
    }
  }

  onUp(e, cancelled = false) {
    if (!this.canvas) return;
    if (this.editMode) {
      this.drag = null;
      return;
    }
    const rec = this.pointers.get(e.pointerId);
    if (!rec) return;
    e.preventDefault();
    const Input = this.InputRef;
    if (rec.kind === 'joy') {
      this.joy.active = false;
      this.joy.id = null;
      this.joy.ax = 0;
      this.joy.ay = 0;
      if (Input) {
        Input.touchUp('left');
        Input.touchUp('right');
        Input.touchMove(0);
      }
    } else {
      this.pressed.delete(rec.id);
      if (Input) Input.touchUp(rec.action);
    }
    this.pointers.delete(e.pointerId);
    if (!cancelled) {
      try { this.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
  }

  releaseAll() {
    const Input = this.InputRef;
    for (const [, rec] of this.pointers) {
      if (rec.kind === 'button' || rec.kind === 'menu') {
        if (Input) Input.touchUp(rec.action);
      }
    }
    this.pointers.clear();
    this.pressed.clear();
    this.joy.active = false;
    this.joy.id = null;
    this.joy.ax = 0;
    this.joy.ay = 0;
    if (Input) {
      Input.touchUp('left');
      Input.touchUp('right');
      Input.touchMove(0);
    }
  }

  ripple(x, y, r, color) {
    this.ripples.push({ x, y, r: r * 0.6, max: r + 14, t: 0, life: 0.32, color });
    if (this.ripples.length > 12) this.ripples.shift();
  }

  // ------------------------------------------------------------- layout editor

  editDown(e, p) {
    const items = this.editItems();
    // top-most first
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      const r = Math.max(it.r, 30) + 8;
      if ((p.x - it.x) ** 2 + (p.y - it.y) ** 2 <= r * r) {
        if (this.layout !== 'custom') this.convertToCustom();
        const cur = this.basePos(it.id);
        this.drag = { id: it.id, dx: p.x - cur.x, dy: p.y - cur.y, pointerId: e.pointerId };
        try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        e.stopPropagation && e.stopPropagation();
        return;
      }
    }
  }

  editMove(e) {
    if (!this.drag || e.pointerId !== this.drag.pointerId) return;
    const p = this.local(e);
    const id = this.drag.id;
    const x = clamp(p.x - this.drag.dx, 34, W - 34);
    const y = clamp(p.y - this.drag.dy, 40, H - 30);
    if (!this.settings.touchPos) this.settings.touchPos = {};
    this.settings.touchPos[id] = [Math.round(x), Math.round(y)];
    if (this.onLayoutChange) this.onLayoutChange();
  }

  convertToCustom() {
    if (!this.settings) return;
    const pos = {};
    pos.joystick = [this.basePos('joystick').x, this.basePos('joystick').y];
    for (const b of TOUCH_BUTTONS) {
      const c = this.posFor(b);
      pos[b.id] = [Math.round(c.x), Math.round(c.y)];
    }
    this.settings.touchPos = pos;
    this.settings.touchLayout = 'custom';
    if (this.onLayoutChange) this.onLayoutChange();
  }

  resetLayout() {
    if (!this.settings) return;
    this.settings.touchLayout = 'standard';
    this.settings.touchPos = null;
    if (this.onLayoutChange) this.onLayoutChange();
  }

  editItems(game = null) {
    const items = [];
    const jp = this.basePos('joystick');
    items.push({ id: 'joystick', label: 'JOYSTICK', x: jp.x, y: jp.y, r: JOY_DEFAULT.r * (0.86 + 0.14 * this.size) });
    const fakeGame = game || { hasNova: true, nearInteract: true };
    for (const b of TOUCH_BUTTONS) {
      // All handles are editable, including NOVA and USE, so the layout is
      // ready the moment those controls appear.
      const c = this.layout === 'custom' ? this.basePos(b.id) : this.posFor(b);
      items.push({ id: b.id, label: b.label, x: c.x, y: c.y, r: this.radiusFor(b) });
    }
    return items;
  }

  // ------------------------------------------------------------- frame update

  update(dt, game, Input, mode) {
    this.InputRef = Input;
    this.gameRef = game;
    this.mode = mode;
    this.t += dt;
    this.enabled = !this.editMode && this.isVisible(mode, Input);
    if (mode !== 'play' && !this.editMode) this.releaseAll();
    for (const rp of this.ripples) rp.t += dt;
    this.ripples = this.ripples.filter((rp) => rp.t < rp.life);
  }

  // ------------------------------------------------------------- painting

  draw(ctx, game) {
    if (this.editMode) return;
    if (!this.enabled) return;
    ctx.save();
    ctx.globalAlpha = this.opacity;
    const gameBtns = this.visibleButtons(game);
    const pressed = this.pressed;
    const gameForState = game;

    // joystick
    const hp = this.joyPos();
    const jx = this.joy.active ? this.joy.ox : hp.x;
    const jy = this.joy.active ? this.joy.oy : hp.y;
    if (!this.joy.active) {
      const bx = hp.x;
      const by = hp.y;
      // faint resting ring
      ctx.strokeStyle = rgba(GOLD, 0.28);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx, by, hp.r, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(6,10,15,0.26)';
      ctx.beginPath(); ctx.arc(bx, by, hp.r, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(GOLD, 0.05 + 0.02 * Math.sin(this.t * 2));
      ctx.beginPath(); ctx.arc(bx, by, hp.r * 0.52, 0, TAU); ctx.fill();
      // arrows
      for (const dir of [-1, 1]) {
        ctx.fillStyle = rgba(BONE, 0.34);
        ctx.beginPath();
        const ax = bx + dir * (hp.r - 13);
        ctx.moveTo(ax + dir * 6, by);
        ctx.lineTo(ax - dir * 3, by - 5);
        ctx.lineTo(ax - dir * 3, by + 5);
        ctx.closePath(); ctx.fill();
      }
      text(ctx, 'MOVE', bx, by + hp.r + 15, { size: 9, align: 'center', color: rgba(BONE, 0.45), spacing: 1.8, display: true });
    } else {
      // active floating stick
      ctx.strokeStyle = rgba(GOLD, 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(this.joy.ox, this.joy.oy, hp.r, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(6,10,15,0.34)';
      ctx.beginPath(); ctx.arc(this.joy.ox, this.joy.oy, hp.r, 0, TAU); ctx.fill();
      const kx = this.joy.x;
      const ky = this.joy.y;
      const kg = ctx.createRadialGradient(kx - 6, ky - 7, 2, kx, ky, hp.r * 0.54);
      kg.addColorStop(0, 'rgba(240,226,196,0.9)');
      kg.addColorStop(0.6, 'rgba(150,130,94,0.82)');
      kg.addColorStop(1, 'rgba(54,44,30,0.85)');
      ctx.fillStyle = kg;
      ctx.beginPath(); ctx.arc(kx, ky, hp.r * 0.48, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(12,10,8,0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = rgba(GOLD, 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(kx, ky, hp.r * 0.28, 0, TAU); ctx.stroke();
    }

    // action buttons
    for (const b of gameBtns) {
      const c = this.posFor(b);
      const r = this.radiusFor(b);
      const isPressed = pressed.has(b.id);
      const enabledBtn = b.id !== 'heal' || (gameForState && gameForState.player.mead > 0 && gameForState.player.hp < gameForState.player.hpMax);
      const rr = isPressed ? r * 0.93 : r;
      ctx.save();
      ctx.translate(c.x, c.y);
      // soft outer shadow
      ctx.fillStyle = 'rgba(2,4,7,0.42)';
      ctx.beginPath(); ctx.arc(0, 3, rr + 3, 0, TAU); ctx.fill();
      // face
      const g = ctx.createRadialGradient(-rr * 0.3, -rr * 0.42, rr * 0.1, 0, 0, rr);
      if (isPressed) {
        g.addColorStop(0, 'rgba(255,236,196,0.55)');
        g.addColorStop(0.6, 'rgba(196,160,100,0.55)');
        g.addColorStop(1, 'rgba(88,66,36,0.66)');
      } else {
        g.addColorStop(0, 'rgba(54,70,86,0.58)');
        g.addColorStop(0.65, 'rgba(16,25,35,0.62)');
        g.addColorStop(1, 'rgba(6,10,15,0.7)');
      }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.fill();
      // rings
      ctx.strokeStyle = isPressed ? rgba('#fff1cc', 0.95) : rgba(GOLD, enabledBtn ? 0.62 : 0.28);
      ctx.lineWidth = isPressed ? 2.2 : 1.6;
      ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba(GOLD, 0.22);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, rr - 5, 0, TAU); ctx.stroke();
      // labels
      const fs = b.id === 'strike' ? 12 : b.label.length >= 5 ? 9 : 10;
      text(ctx, b.label, 0, 1, {
        size: fs, align: 'center', baseline: 'middle', color: isPressed ? '#fff7e4' : rgba(BONE, enabledBtn ? 0.9 : 0.42),
        spacing: b.id === 'strike' ? 1.4 : 1, display: true, weight: '600',
      });
      // small glyphs under labels
      this.drawGlyph(ctx, b.id, 0, -rr * 0.42, rr, isPressed ? '#fff1cc' : rgba(GOLD, 0.82));
      ctx.restore();
      if (isPressed && b.id === 'heal') this.spark(c.x, c.y, rr);
    }

    // menu pills
    for (const m of TOUCH_MENU) {
      const on = pressed.has(m.id);
      ctx.fillStyle = on ? rgba(GOLD, 0.34) : 'rgba(6,10,15,0.56)';
      this.roundRect(ctx, m.x - m.w / 2, m.y - m.h / 2, m.w, m.h, 11);
      ctx.fill();
      ctx.strokeStyle = rgba(GOLD, on ? 0.85 : 0.42);
      ctx.lineWidth = 1.2;
      this.roundRect(ctx, m.x - m.w / 2, m.y - m.h / 2, m.w, m.h, 11);
      ctx.stroke();
      text(ctx, m.label, m.x, m.y + 1, {
        size: 9, align: 'center', baseline: 'middle', color: on ? '#fff3d6' : rgba(BONE, 0.8), spacing: 1.6, display: true,
      });
    }

    // press ripples
    for (const rp of this.ripples) {
      const k = clamp(rp.t / rp.life, 0, 1);
      ctx.strokeStyle = rgba(rp.color, (1 - k) * 0.55);
      ctx.lineWidth = 2 * (1 - k) + 0.6;
      ctx.beginPath(); ctx.arc(rp.x, rp.y, lerp(rp.r, rp.max, k), 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  spark(x, y, r) {
    // tiny heal-ready twinkle
    const a = 0.5 + Math.sin(this.t * 6) * 0.3;
    const g = this.ctxRef && null;
    void g;
  }

  roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  drawGlyph(ctx, id, x, y, r, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    const s = r * 0.24;
    if (id === 'jump') {
      ctx.beginPath(); ctx.moveTo(0, s * 0.8); ctx.lineTo(0, -s * 0.8); ctx.moveTo(-s * 0.6, -s * 0.2); ctx.lineTo(0, -s * 0.9); ctx.lineTo(s * 0.6, -s * 0.2); ctx.stroke();
    } else if (id === 'strike') {
      // two crossed axe strokes
      ctx.beginPath(); ctx.moveTo(-s, s); ctx.lineTo(s, -s); ctx.moveTo(s, s); ctx.lineTo(-s, -s); ctx.stroke();
    } else if (id === 'dash') {
      ctx.beginPath(); ctx.moveTo(-s, -s * 0.5); ctx.lineTo(0, -s * 0.5); ctx.moveTo(-s * 0.5, 0); ctx.lineTo(s, 0); ctx.moveTo(-s, s * 0.5); ctx.lineTo(0, s * 0.5); ctx.stroke();
    } else if (id === 'throw') {
      ctx.beginPath(); ctx.arc(0, 0, s * 0.75, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke();
    } else if (id === 'heal') {
      ctx.beginPath(); ctx.moveTo(0, -s * 0.8); ctx.lineTo(0, s * 0.8); ctx.moveTo(-s * 0.8, 0); ctx.lineTo(s * 0.8, 0); ctx.stroke();
    } else if (id === 'nova') {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const rr = i % 2 ? s * 0.42 : s;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.stroke();
    } else if (id === 'interact') {
      ctx.beginPath(); ctx.arc(0, 0, s * 0.85, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, s * 0.28, 0, TAU); ctx.fill();
    } else if (id === 'run') {
      ctx.beginPath(); ctx.moveTo(-s, -s * 0.6); ctx.lineTo(-s * 0.1, 0); ctx.lineTo(-s, s * 0.6);
      ctx.moveTo(0, -s * 0.6); ctx.lineTo(s * 0.9, 0); ctx.lineTo(0, s * 0.6); ctx.stroke();
    }
    ctx.restore();
  }

  // Layout editor overlay: handles and instruction plate.
  drawEditor(ctx, game) {
    ctx.save();
    ctx.fillStyle = 'rgba(3,5,9,0.72)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'TOUCH LAYOUT', W / 2, 44, { size: 24, align: 'center', color: BONE, spacing: 5, display: true, weight: '600' });
    text(ctx, 'Drag any control to a new place. Drag the joystick ring to move its resting spot.', W / 2, 68, {
      size: 14, align: 'center', color: rgba(GOLD, 0.75), italic: true,
    });
    // safe-area frame
    ctx.strokeStyle = 'rgba(216,189,134,0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(18, 18, W - 36, H - 36);
    ctx.setLineDash([]);
    const items = this.editItems(game);
    for (const it of items) {
      const dragging = this.drag && this.drag.id === it.id;
      const g = ctx.createRadialGradient(it.x - it.r * 0.3, it.y - it.r * 0.4, 2, it.x, it.y, it.r);
      g.addColorStop(0, dragging ? 'rgba(255,236,196,0.6)' : 'rgba(58,78,96,0.7)');
      g.addColorStop(1, dragging ? 'rgba(150,118,68,0.75)' : 'rgba(8,14,20,0.8)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(it.x, it.y, it.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = dragging ? '#fff1cc' : rgba(GOLD, 0.75);
      ctx.lineWidth = dragging ? 2.4 : 1.6;
      ctx.beginPath(); ctx.arc(it.x, it.y, it.r, 0, TAU); ctx.stroke();
      text(ctx, it.label, it.x, it.y + 1, {
        size: it.r > 50 ? 10 : 9, align: 'center', baseline: 'middle', color: BONE, spacing: 1, display: true,
      });
      // drag knob
      ctx.fillStyle = rgba(GOLD, 0.8);
      ctx.beginPath(); ctx.arc(it.x + it.r * 0.72, it.y - it.r * 0.72, 5, 0, TAU); ctx.fill();
    }
    text(ctx, 'ENTER / tap SAVE to keep   ·   R reset to standard   ·   ESC cancel', W / 2, H - 40, {
      size: 12, align: 'center', color: 'rgba(220,214,200,0.7)',
    });
    // buttons
    const save = { x: W / 2 - 70, y: H - 74, w: 128, h: 26 };
    const reset = { x: W / 2 + 72, y: H - 74, w: 128, h: 26 };
    for (const [b, label, hot] of [[save, 'SAVE LAYOUT', true], [reset, 'RESET', false]]) {
      ctx.fillStyle = hot ? rgba(GOLD, 0.22) : 'rgba(16,24,32,0.8)';
      this.roundRect(ctx, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 4);
      ctx.fill();
      ctx.strokeStyle = rgba(GOLD, hot ? 0.75 : 0.32);
      ctx.lineWidth = 1;
      this.roundRect(ctx, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 4);
      ctx.stroke();
      text(ctx, label, b.x, b.y + 4, { size: 11, align: 'center', color: BONE, spacing: 1.6, display: true });
    }
    this._editorButtons = { save, reset };
    ctx.restore();
  }

  editorHit(p) {
    const b = this._editorButtons;
    if (!b) return null;
    for (const k of ['save', 'reset']) {
      const r = b[k];
      if (Math.abs(p.x - r.x) <= r.w / 2 && Math.abs(p.y - r.y) <= r.h / 2) return k;
    }
    return null;
  }
}

export const Touch = new TouchControls();
