// Autopilot: drives the game with synthetic keyboard events only.
// No warps, no state writes. It reads the game state to decide what to press.
window.__bot = {
  log: [],
  task: 0,
  room: null,
  running: false,
  done: false,
  deaths: 0,
  lastX: 0,
  stallT: 0,
  atkCd: 0,
  jumpCd: 0,
  healCd: 0,
  lastNoteT: 0,

  start() {
    this.running = true;
    this.done = false;
    this.install();
    this.loop();
  },

  adv() {
    this.task += 1;
    const p = window.GAME.game.player;
    this.note('task ' + this.task + ' @' + Math.round(p.x) + ',' + Math.round(p.y));
  },

  note(msg) {
    const g = window.GAME.game;
    const p = g.player;
    this.log.push({
      t: +(performance.now() / 1000).toFixed(1),
      room: g.roomId,
      x: Math.round(p.x),
      y: Math.round(p.y),
      hp: p.hp,
      msg,
    });
    if (this.log.length > 800) this.log.shift();
  },

  install() {
    const self = this;
    this.codes = {
      left: 'ArrowLeft', right: 'ArrowRight', down: 'ArrowDown',
      jump: 'Space', attack: 'KeyJ', dash: 'ShiftLeft', heal: 'KeyL',
      interact: 'KeyE', confirm: 'Enter',
    };
    this.held = new Set();
    this.until = new Map();
    const kd = (code) => {
      if (this.held.has(code)) return;
      this.held.add(code);
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
    };
    const ku = (code) => {
      if (!this.held.has(code)) return;
      this.held.delete(code);
      this.until.delete(code);
      window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true }));
    };
    this.kd = kd;
    this.ku = ku;
    this.tap = (code, ms) => { kd(code); this.until.set(code, performance.now() + ms); };
    this.lr = (dir) => {
      if (dir > 0) { kd(this.codes.right); ku(this.codes.left); }
      else if (dir < 0) { kd(this.codes.left); ku(this.codes.right); }
      else { ku(this.codes.left); ku(this.codes.right); }
    };
    this.releaseAll = () => {
      for (const c of [...this.held]) ku(c);
      this.until.clear();
    };
    window.__botTick = () => self.step();
  },

  loop() {
    const tick = () => {
      if (this.done) return;
      try {
        this.step();
        this.heartbeat();
      } catch (e) {
        this.err = (this.err || '') + '\n' + (e && e.stack ? e.stack : e);
        this.errCount = (this.errCount || 0) + 1;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },

  heartbeat() {
    const now = performance.now();
    if (this._hb && now - this._hb < 260) return;
    this._hb = now;
    for (const code of this.held) {
      if (this.until && this.until.has(code)) continue;
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
    }
  },

  solidAt(x, y) {
    const g = window.GAME.game;
    if (!g.room) return false;
    for (const s of g.room.solids) {
      if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return true;
    }
    return false;
  },

  hazardAhead(dir) {
    const g = window.GAME.game;
    const p = g.player;
    for (const h of g.room.hazards || []) {
      const near = dir > 0 ? h.x - (p.x + 30) : p.x - 30 - (h.x + h.w);
      if (near > -12 && near < 26 && h.y < p.y + 30) return true;
    }
    return false;
  },

  nearestEnemy(range) {
    const g = window.GAME.game;
    const p = g.player;
    let best = null, bd = 1e9;
    for (const e of g.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - p.x, (e.y - p.y) * 0.6);
      if (d < range && d < bd) { bd = d; best = e; }
    }
    return best;
  },

  walkTo(x, tol = 10, noAuto = false) {
    const p = window.GAME.game.player;
    const dx = x - p.x;
    if (Math.abs(dx) <= tol) { this.lr(0); return true; }
    this.lr(Math.sign(dx));
    this._dir = Math.sign(dx);
    if (p.onGround) {
      const dir = Math.sign(dx);
      if (!noAuto && this.hazardAhead(dir) && this.jumpCd <= 0) {
        this.tap(this.codes.jump, 240);
        this.jumpCd = 0.5;
      }
    }
    return false;
  },

  leap(dir) {
    const p = window.GAME.game.player;
    this._dir = dir;
    this.lr(dir);
    if (p.onGround) {
      if (this.jumpCd <= 0) { this.tap(this.codes.jump, 270); this.jumpCd = 0.15; }
    } else if (p.vy > -70 && p.jumpsLeft > 0 && this.jumpCd <= 0) {
      this.tap(this.codes.jump, 200);
      this.jumpCd = 0.15;
    }
  },

  attack() {
    if (this.atkCd <= 0) { this.tap(this.codes.attack, 70); this.atkCd = 0.32; }
  },

  fightBoss(boss) {
    const p = window.GAME.game.player;
    if (!boss || boss.dead || boss.state === 'dormant' || boss.state === 'wake') {
      this.lr(0);
      return;
    }
    if (this.passive) {
      this.lr(0);
      return;
    }
    const dx = boss.x - p.x;
    const dist = Math.abs(dx);
    const dir = Math.sign(dx) || 1;
    const st = boss.stateT || 0;

    if (boss.state === 'dormant' || boss.state === 'wake') {
      this.lr(dir);
      return;
    }
    const calmish = boss.state === 'idle' || boss.state === 'enrage' || boss.state === 'summon';
    if (p.hp <= 4 && p.mead > 0 && dist > 130 && calmish && this.healCd <= 0) {
      this.lr(0);
      this.tap(this.codes.heal, 120);
      this.healCd = 3.2;
      return;
    }

    const arena = boss.arena || [0, 9999];
    const toward = p.x > arena[1] - 150 ? -1 : p.x < arena[0] + 150 ? 1 : dir;

    if (boss.type === 'cairn') {
      if (boss.state === 'sweep' || boss.state === 'rupture') {
        if (p.dashCd <= 0 && st > 0.34 && st < 0.6) {
          this.lr(toward);
          this.tap(this.codes.dash, 80);
        } else if (p.dashCd > 0.22) {
          this.lr(toward);
        } else {
          this.lr(0);
        }
        return;
      }
      if (boss.state === 'slam') {
        if (st > 0.32) {
          this.lr(0);
          if (p.onGround && this.jumpCd <= 0) { this.tap(this.codes.jump, 320); this.jumpCd = 0.5; }
          if (st > 0.64 && st < 0.92 && p.dashCd <= 0) this.tap(this.codes.dash, 70);
          return;
        }
        if (dist < 106) { this.lr(0); this.attack(); }
        else this.lr(dir);
        return;
      }
      if (dist > 96) this.lr(dir);
      else this.lr(0);
      if (dist < 112) this.attack();
      return;
    }

    if (boss.state === 'sweep') {
      const jt = boss.type === 'hrimnir' ? 0.5 : 0.26;
      if (st > jt && st < jt + 0.24) {
        this.lr(0);
        if (p.onGround && this.jumpCd <= 0) { this.tap(this.codes.jump, 330); this.jumpCd = 0.5; }
        return;
      }
      if (st < 0.2 && dist < 106) { this.lr(0); this.attack(); }
      else this.lr(dist > 100 ? dir : 0);
      return;
    }
    if (boss.state === 'slam') {
      if (st > 0.36) {
        this.lr(0);
        if (p.onGround && this.jumpCd <= 0) { this.tap(this.codes.jump, 320); this.jumpCd = 0.5; }
        if (st > 0.64 && st < 0.92 && p.dashCd <= 0) this.tap(this.codes.dash, 70);
        return;
      }
      if (dist < 106) { this.lr(0); this.attack(); }
      else this.lr(dir);
      return;
    }
    if (boss.state === 'burst' || boss.state === 'rupture') {
      this.lr(toward);
      if (p.dashCd <= 0) this.tap(this.codes.dash, 70);
      if (p.onGround && this.jumpCd <= 0) { this.tap(this.codes.jump, 250); this.jumpCd = 0.6; }
      return;
    }
    if (boss.state === 'debris') {
      this.lr(toward);
      if (p.dashCd <= 0) this.tap(this.codes.dash, 70);
      return;
    }
    if (boss.state === 'spit') {
      if (st > 0.46 && st < 0.82) {
        this.lr(0);
        if (p.onGround && this.jumpCd <= 0) { this.tap(this.codes.jump, 320); this.jumpCd = 0.5; }
        return;
      }
      if (dist < 106) { this.lr(0); this.attack(); }
      else this.lr(dir);
      return;
    }
    if (dist > 92) this.lr(dir);
    else this.lr(0);
    if (dist < 110) this.attack();
  },

  runTasks(tasks) {
    const g = window.GAME.game;
    const p = g.player;
    const t = tasks[this.task];
    if (!t) { this.lr(0); return true; }
    if (t.type === 'walk') {
      const done = this.walkTo(t.x, t.tol ?? 12, t.noAuto);
      if (done && p.onGround) this.adv();
      return false;
    }
    if (t.type === 'leap') {
      this.leap(t.dir);
      if (t.extra) this.attack(null);
      const past = t.dir === 0 ? true : t.dir > 0 ? p.x > t.x : p.x < t.x;
      if (p.onGround && Math.abs(p.y - (t.landY ?? p.y)) < 16 && past) {
        this.adv();
        this.jumpCd = 0;
      }
      return false;
    }
    if (t.type === 'land') {
      const okY = Math.abs(p.y - t.y) < 14;
      const okX = t.x == null || Math.abs(p.x - t.x) < 24;
      if (p.onGround && okY && okX) { this.adv(); this.jumpCd = 0; }
      else if (p.onGround) {
        if (t.x != null) this.walkTo(t.x, 8);
        if (!okY && this.jumpCd <= 0) { this.tap(this.codes.jump, 260); this.jumpCd = 0.5; }
      }
      return false;
    }
    if (t.type === 'boss') {
      this.fightBoss(g.bosses.find((b) => b.type === t.name));
      if (g.bosses.every((b) => b.dead)) { this.adv(); this.releaseAll(); }
      return false;
    }
    if (t.type === 'door') {
      if (g.roomId !== t.from) { this.adv(); return false; }
      this.walkTo(t.x, 10);
      return false;
    }
    if (t.type === 'wait') {
      this.lr(0);
      t.waitT = (t.waitT || 0) + 1 / 60;
      if (t.waitT > (t.ms || 500) / 1000) this.adv();
      return false;
    }
    if (t.type === 'until') {
      if (t.check(g, p)) this.adv();
      return false;
    }
    return false;
  },

  plans: {
    strand: [
      { type: 'walk', x: 1535 },
      { type: 'door', from: 'strand', x: 1535 },
    ],
    pass: [
      { type: 'walk', x: 408 },
      { type: 'leap', dir: 1, x: 560, landY: 440 },
      { type: 'walk', x: 928 },
      { type: 'leap', dir: 1, x: 1080, landY: 440 },
      { type: 'walk', x: 1240 },
      { type: 'land', y: 376, x: 1310 },
      { type: 'walk', x: 1386 },
      { type: 'land', y: 312, x: 1450 },
      { type: 'walk', x: 1586 },
      { type: 'land', y: 215, x: 1620 },
      { type: 'walk', x: 1690 },
      { type: 'door', from: 'pass', x: 1690 },
    ],
    barrow: [
      { type: 'walk', x: 985, noAuto: true },
      { type: 'leap', dir: -1, x: 850, landY: 440 },
      { type: 'walk', x: 640, noAuto: true },
      { type: 'leap', dir: -1, x: 460, landY: 440 },
      { type: 'walk', x: 285, noAuto: true },
      { type: 'land', y: 376, x: 200 },
      { type: 'until', check: (g) => g.hasDash },
      { type: 'walk', x: 330, noAuto: true },
      { type: 'walk', x: 640, noAuto: true },
      { type: 'leap', dir: 1, x: 700, landY: 440 },
      { type: 'walk', x: 985, noAuto: true },
      { type: 'leap', dir: 1, x: 1020, landY: 440 },
      { type: 'walk', x: 1360 },
      { type: 'door', from: 'barrow', x: 1380 },
    ],
    pass2: [
      { type: 'walk', x: 1392 },
      { type: 'land', y: 440, x: 1360 },
      { type: 'walk', x: 1690 },
      { type: 'door', from: 'pass', x: 1690 },
    ],
    fen: [
      { type: 'walk', x: 390 },
      { type: 'leap', dir: 1, x: 520, landY: 452 },
      { type: 'walk', x: 628 },
      { type: 'leap', dir: 1, x: 705, landY: 480 },
      { type: 'walk', x: 948 },
      { type: 'leap', dir: 1, x: 975, landY: 400 },
      { type: 'walk', x: 1108 },
      { type: 'leap', dir: 1, x: 1215, landY: 340 },
      { type: 'walk', x: 1288 },
      { type: 'leap', dir: 1, x: 1370, landY: 480 },
      { type: 'walk', x: 1705 },
      { type: 'door', from: 'fen', x: 1705 },
    ],
    hall: [
      { type: 'walk', x: 1020 },
      { type: 'boss', name: 'cairn' },
      { type: 'walk', x: 1855 },
      { type: 'door', from: 'hall', x: 1855 },
    ],
    stair: [
      { type: 'walk', x: 290 },
      { type: 'leap', dir: 0, landY: 545, x: 0 },
      { type: 'walk', x: 382 },
      { type: 'leap', dir: 1, x: 490, landY: 415 },
      { type: 'walk', x: 662 },
      { type: 'leap', dir: 1, x: 770, landY: 295 },
      { type: 'walk', x: 942 },
      { type: 'leap', dir: 1, x: 1070, landY: 170 },
      { type: 'walk', x: 1266 },
      { type: 'leap', dir: 0, landY: 60, x: 0 },
      { type: 'walk', x: 1310 },
      { type: 'door', from: 'stair', x: 1310 },
    ],
    root: [
      { type: 'walk', x: 1040 },
      { type: 'boss', name: 'hrimnir' },
      { type: 'until', check: (g) => window.GAME.mode !== 'play' },
    ],
  },

  step() {
    const G = window.GAME;
    const now = performance.now();
    if (this.until) {
      for (const [code, at] of [...this.until]) {
        if (now >= at) { this.ku(code); this.until.delete(code); }
      }
    }
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000);
    this._last = now;
    this.atkCd = Math.max(0, this.atkCd - dt);
    this.jumpCd = Math.max(0, this.jumpCd - dt);
    this.healCd = Math.max(0, this.healCd - dt);

    const mode = G.mode;
    if (mode === 'title') {
      this.lr(0);
      if (!this.titleT) { this.titleT = now; this.note('title'); }
      if (now - this.titleT > 700 && now - this.titleT < 900) this.tap(this.codes.confirm, 80);
      if (now - this.titleT > 900) this.titleT = null;
      return;
    }
    if (mode === 'cutscene') {
      this.lr(0);
      if (!this.cutT) {
        this.cutT = now;
        const kind = G.cinematics && G.cinematics.cur ? G.cinematics.cur.kind : '?';
        this.note('cutscene ' + kind);
      }
      if (now - this.cutT > 780 && now - this.cutT < 960) this.tap(this.codes.confirm, 80);
      if (now - this.cutT > 1200) this.cutT = null;
      return;
    }
    if (mode === 'choice') {
      this.lr(0);
      this.cutT = null;
      if (!this.choiceT) { this.choiceT = now; this.note('choice'); }
      if (now - this.choiceT > 1400 && now - this.choiceT < 1560) this.tap(this.codes.confirm, 80);
      return;
    }
    if (mode === 'ending') {
      if (!this.done) { this.done = true; this.running = false; this.releaseAll(); this.note('ENDING REACHED'); }
      return;
    }
    if (mode !== 'play') { this.lr(0); return; }

    const g = G.game;
    const p = g.player;
    if (g.roomId !== this.room) {
      this.room = g.roomId;
      this.task = 0;
      this.note('enter ' + g.roomId);
    }

    if (p.dead) {
      this.lr(0);
      if (!this.deadT) {
        this.deadT = now;
        this.deaths++;
        const bhp = g.bosses.map((b) => b.type + ':' + Math.round(b.hp)).join(',') || 'none';
        this.note('died (boss hp ' + bhp + ')');
      }
      if (now - this.deadT > 1400 && now - this.deadT < 1560) this.tap(this.codes.confirm, 80);
      return;
    }
    if (this.deadT) {
      this.deadT = null;
      this.task = 0;
      const bhp = g.bosses.map((b) => b.type + ':' + Math.round(b.hp)).join(',') || 'none';
      this.note('respawn (boss hp ' + bhp + ')');
    }

    if (Math.abs(p.x - this.lastX) < 4) {
      this.stallT += dt;
      if (this.stallT > 7) {
        this.note('STALL');
        this.stallT = 0;
      }
    } else { this.stallT = 0; this.lastX = p.x; }

    const bossAlive = g.bosses.some((b) => !b.dead && b.awake);
    const foe = this.nearestEnemy(70);
    if (!bossAlive && foe && Math.abs(foe.y - p.y) < 52) {
      if (g.roomId === 'stair' && p.y > 600) {
        const dx = foe.x - p.x;
        this.lr(Math.sign(dx) || 1);
        this.attack();
      } else if (g.roomId !== 'stair' && this.jumpCd <= 0) {
        const ahead = (foe.x - p.x) * (this._dir || 0) > 0;
        if (ahead) { this.tap(this.codes.jump, 240); this.jumpCd = 0.7; }
      }
    }

    const key = g.roomId === 'pass' && g.flags && g.hasDash && p.x > 1300 ? 'pass2' : g.roomId;
    const plan = this.plans[key];
    if (!plan) { this.lr(0); return; }
    if (g.roomId === 'stair' && p.onGround && p.y > 660 && this.task > 1 && this.task < 11) {
      this.task = 0;
      this.note('climb restart');
    }

    const shot = g.roomId !== 'stair' && g.projectiles.find((q) => Math.hypot(q.x - p.x, q.y - (p.y - 20)) < 115);
    if (shot && p.onGround && this.jumpCd <= 0) {
      this.tap(this.codes.jump, 300);
      this.jumpCd = 0.45;
    }

    if (p.hp <= 2 && p.mead > 0 && !foe && this.healCd <= 0) {
      this.lr(0);
      this.tap(this.codes.heal, 120);
      this.healCd = 2.6;
      return;
    }
    this.runTasks(plan);

    if (now - this.lastNoteT > 2000) {
      this.lastNoteT = now;
      this.note('tick');
    }
  },
};
return 'bot installed';
