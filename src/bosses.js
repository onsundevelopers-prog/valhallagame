// Four set-piece guardians: the Cairn Warden, Hrímnir, the Slag Hound and
// the Tidebound Abbess. Layered vector painting, fluid pose damping, readable
// attack tells, phase checkpoints and difficulty-scaled encounters.

import { TAU, clamp, lerp, rand, rgba, hash, damp, aabb, bone } from './core.js';
import { boxOf, moveEntity } from './world.js';
import { Projectile } from './entities.js';
import { Audio } from './audio.js';
import { diffOf, bossHp, bossTell, bossCooldown, damageTaken } from './difficulty.js';

const DEFS = {
  cairn: {
    hp: 330, w: 96, h: 150, wake: 1.6, enrage: 0.95, deathDur: 2.9,
    name: 'The Cairn Warden', subtitle: 'Keeper of a grave that was never filled',
    accent: '#7fe9ff',
  },
  hrimnir: {
    hp: 520, w: 150, h: 210, wake: 1.7, enrage: 1.1, deathDur: 3.1,
    name: 'Hrímnir', subtitle: 'The Winter That Wakes',
    accent: '#ff9ab8',
  },
  slag: {
    hp: 150, w: 120, h: 96, wake: 1.2, enrage: 0.85, deathDur: 2.75,
    name: 'The Slag Hound', subtitle: 'Fed on the bones of the forge',
    accent: '#ff9a55',
  },
  abbess: {
    hp: 190, w: 88, h: 150, wake: 1.25, enrage: 0.95, deathDur: 2.9,
    name: 'The Tidebound Abbess', subtitle: 'She keeps what the sea could not drown',
    accent: '#7fe8ff',
  },
};

// ------------------------------------------------------------------ helpers

const smooth = (v) => {
  const x = clamp(v, 0, 1);
  return x * x * (3 - 2 * x);
};

function polyPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function fillPoly(ctx, pts, fill, stroke = '#06080c', lw = 2) {
  polyPath(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function glowBlob(ctx, x, y, r, color, alpha) {
  if (!(r > 0) || !(alpha > 0.004)) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, rgba(color, Math.min(1, alpha)));
  g.addColorStop(0.45, rgba(color, Math.min(1, alpha * 0.32)));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function ringTelegraph(ctx, x, y, rx, ry, k, color, alpha = 0.55) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const a = clamp(alpha, 0, 1) * (0.55 + 0.45 * Math.sin(clamp(k, 0, 1) * Math.PI));
  ctx.strokeStyle = rgba(color, a * 0.4);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = rgba(color, a);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = rgba(color, a * 0.14);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawChainLinks(ctx, x0, y0, x1, y1, n, size, color = '#7a838d', bow = 0) {
  const mx = (x0 + x1) / 2 + bow;
  const my = (y0 + y1) / 2 + Math.abs(x1 - x0) * 0.04;
  ctx.save();
  let px = x0, py = y0;
  for (let i = 1; i <= n; i++) {
    const tt = i / n;
    const u = 1 - tt;
    const x = u * u * x0 + 2 * u * tt * mx + tt * tt * x1;
    const y = u * u * y0 + 2 * u * tt * my + tt * tt * y1;
    const ang = Math.atan2(y - py, x - px);
    ctx.save();
    ctx.translate((x + px) / 2, (y + py) / 2);
    ctx.rotate(ang + (i % 2 ? 0 : Math.PI / 2));
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 1.25, size * 0.7, 0, 0, TAU);
    ctx.strokeStyle = 'rgba(5,7,10,0.92)';
    ctx.lineWidth = size * 0.72;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = size * 0.36;
    ctx.stroke();
    ctx.restore();
    px = x;
    py = y;
  }
  ctx.restore();
}

// ------------------------------------------------------------------- class

export class Boss {
  constructor(type, x, y, arena) {
    const def = DEFS[type] || DEFS.cairn;
    this.type = DEFS[type] ? type : 'cairn';
    this.x = x;
    this.y = y;
    this.homeX = x;
    this.homeY = y;
    this.arena = arena || [x - 400, x + 400];
    this.w = def.w;
    this.h = def.h;
    this.name = def.name;
    this.subtitle = def.subtitle;
    this.baseHpMax = def.hp;
    this.hpMax = def.hp;
    this.hp = def.hp;
    this.wakeDur = def.wake;
    this.enrageDur = def.enrage;
    this.deathDur = def.deathDur;
    this._scaled = false;

    this.t = 0;
    this.state = 'dormant';
    this.stateT = 0;
    this.phase = 1;
    this.dead = false;
    this.deathT = 0;
    this.flash = 0;
    this.hitFlash = 0;
    this.awake = false;
    this.attackCd = 1.2;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1;
    this.nextAttack = null;
    this.attackName = null;
    this.lastAttack = null;
    this.attackP = 0;
    this.hitDone = false;
    this.hitCount = 0;
    this.shakeT = 0;
    this.introT = 0;
    this.summonCd = 5;
    this.tellT = 0.6;
    this.dashDur = 0.6;
    this.rockCount = 0;
    this.ruptureCount = 0;
    this.volleyWave = 0;
    this.lastPX = x - 220;
    this.lastPY = y;
    this.grounded = false;
    this.onGround = true;
    this.walkP = 0;
    this.blinkT = 0;
    this.checkpointReached = false;
    this.eyeGlow = 0;
    this.mouth = 0;

    // pose values eased every frame
    this.armSwing = 0;
    this.armLift = 0;
    this.armRot = 0.22;
    this.bladeRot = 0.15;
    this.bodyLean = 0;
    this.headTilt = 0;
    this.jaw = 0;
    this.lean = 0;
    this.crouch = 0;
    this.claw = 0;
    this.staffArm = 0.22;
    this.staffRot = 0.05;
    this.handRot = 0.18;
  }

  get barPct() {
    return clamp(this.hp / Math.max(1, this.hpMax), 0, 1);
  }

  box() {
    return { x: this.x - this.w / 2, y: this.y - this.h, w: this.w, h: this.h };
  }

  weakBox() {
    if (this.type === 'cairn') return { x: this.x - 56, y: this.y - 208, w: 112, h: 204 };
    if (this.type === 'hrimnir') return { x: this.x - 86, y: this.y - 184, w: 172, h: 184 };
    if (this.type === 'slag') return { x: this.x - 74, y: this.y - 110, w: 148, h: 110 };
    return { x: this.x - 54, y: this.y - 178, w: 108, h: 178 };
  }

  overlap(p, box) {
    return aabb(box, boxOf(p));
  }

  restoreCheckpoint(frac = 0.5, game = null) {
    if (game) {
      this.hpMax = bossHp(this.baseHpMax, game);
    } else if (!this._scaled) {
      this.hpMax = Math.max(1, this.hpMax);
    }
    this._scaled = true;
    this.hp = Math.max(1, Math.round(this.hpMax * clamp(frac, 0.05, 1)));
    this.phase = 2;
    this.checkpointReached = true;
    this.dead = false;
    this.deathT = 0;
    this.awake = true;
    this.state = 'idle';
    this.stateT = 0;
    this.introT = 0;
    this.attackCd = 1.4;
    this.vx = 0;
    this.vy = 0;
    this.x = this.homeX;
    this.y = this.homeY;
    this.facing = -1;
    this.flash = 0;
    this.hitFlash = 0;
    this.mouth = 0;
    this.jaw = 0;
    this.eyeGlow = 1;
    this.hitDone = false;
    this.tellT = 0.6;
    this.lastPX = this.homeX - 220;
    this.lastPY = this.homeY;
    this.armRot = 0.22;
    this.bladeRot = 0.15;
    this.armSwing = 0;
    this.armLift = 0;
    this.claw = 0;
    this.staffArm = 0.22;
    this.staffRot = 0.05;
    this.handRot = 0.18;
    this.bodyLean = 0;
    this.headTilt = 0;
    this.lean = 0;
    this.crouch = 0;
  }

  // ---------------------------------------------------------------- update

  update(dt, game) {
    this.t += dt;
    this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt * 4);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
    this.shakeT = Math.max(0, this.shakeT - dt * 4);
    this.summonCd = Math.max(0, this.summonCd - dt);
    this.blinkT = Math.max(0, (this.blinkT || 0) - dt);

    if (!this._scaled) {
      this._scaled = true;
      this.hpMax = bossHp(this.baseHpMax, game);
      this.hp = this.hpMax;
    }

    const p = game.player;
    if (p) {
      this.lastPX = p.x;
      this.lastPY = p.y;
    }
    const dx = p.x - this.x;
    const dy = p.y - this.y;

    if (this.state === 'dormant') {
      const [a, b] = this.arena;
      const inArena = p.x > a - 30 && p.x < b + 30;
      if (inArena || Math.abs(dx) < 300) {
        this.state = 'wake';
        this.stateT = 0;
        this.awake = true;
        this.eyeGlow = 0;
        game.startBossFight(this);
        Audio.play('bossRoar');
        game.shake(9);
      }
      this.updatePose(dt, game);
      return;
    }

    if (this.dead) {
      this.deathT += dt;
      this.updatePose(dt, game);
      return;
    }

    if (this.state === 'wake') {
      this.eyeGlow = clamp(this.stateT / 1.2, 0, 1);
      this.mouth = 0.22 + Math.sin(this.stateT * 3.2) * 0.22 + (this.type === 'cairn' ? 0.2 : 0.3);
      if (this.stateT >= this.wakeDur) {
        this.state = 'idle';
        this.stateT = 0;
        this.attackCd = bossCooldown(0.85, game);
        this.mouth = 0;
      }
      this.updatePose(dt, game);
      return;
    }

    if (this.introT > 0) {
      this.introT -= dt;
      this.updatePose(dt, game);
      return;
    }

    // A charging hound commits to its direction; other attacks keep tracking.
    const lockedCharge = this.type === 'slag' && this.state === 'charge'
      && this.stateT >= this.tellT && this.stateT < this.tellT + this.dashDur;
    if (!lockedCharge) this.facing = dx >= 0 ? 1 : -1;

    // Phase two begins at half health and becomes a checkpoint.
    if (this.phase === 1 && this.hp < this.hpMax * 0.5) {
      this.phase = 2;
      this.checkpointReached = true;
      if (game.onBossCheckpoint) game.onBossCheckpoint(this);
      this.state = 'enrage';
      this.stateT = 0;
      this.attackName = 'enrage';
      this.vx = 0;
      this.hitDone = true;
      Audio.play('bossRoar');
      game.shake(12);
      const col = this.type === 'slag' ? '#ff9a6a' : this.type === 'cairn' ? '#9fe8ff' : '#ffb0c8';
      game.flashScreen(0.4, col);
      if (game.particles && game.particles.burst) {
        game.particles.burst(this.x, this.y - this.h * 0.6, 22, {
          color: col, speed: 220, life: 0.9, glow: true, size: 2.6,
        });
      }
      this.updatePose(dt, game);
      return;
    }

    if (this.state === 'enrage') {
      if (this.stateT >= this.enrageDur) {
        this.state = 'idle';
        this.stateT = 0;
        this.attackCd = bossCooldown(0.4, game);
      }
      this.applyLocomotion(dt, game);
      this.updatePose(dt, game);
      return;
    }

    const dist = Math.abs(dx);
    if (this.state === 'idle') {
      this.idleMove(dt, game, dist);
      this.attackCd -= dt;
      if (this.attackCd <= 0) this.chooseAttack(dist, game);
    } else {
      this.runAttack(dt, game, dist);
    }
    this.applyLocomotion(dt, game);
    this.updatePose(dt, game);
  }

  idleMove(dt, game, dist) {
    const [a, b] = this.arena;
    if (this.type === 'cairn') {
      this.vx = dist > 185 ? this.facing * 48 : 0;
    } else if (this.type === 'slag') {
      this.vx = dist > 250 ? this.facing * 68 : 0;
    } else if (this.type === 'hrimnir') {
      const target = clamp(this.homeX + Math.sin(this.t * 0.5) * 30, a + 100, b - 100);
      this.x += (target - this.x) * Math.min(1, dt * 1.5);
      this.vx = 0;
    } else {
      if (dist < 190) this.vx = -this.facing * 74;
      else if (dist > 410) this.vx = this.facing * 58;
      else this.vx = Math.sin(this.t * 0.9) * 18;
    }
  }

  applyLocomotion(dt, game) {
    const [a, b] = this.arena;
    if (this.type === 'cairn' || this.type === 'slag') {
      const m = this.w / 2 + 14;
      this.x = clamp(this.x, a + m, b - m);
      this.vy = Math.min(this.vy + 2100 * dt, 950);
      const r = moveEntity(this, dt, game.room, game.blockers());
      this.grounded = r.grounded;
      this.onGround = r.grounded;
      if (r.grounded) this.vy = 0;
      this.x = clamp(this.x, a + m, b - m);
      if (this.state === 'idle' && Math.abs(this.vx) > 6) {
        this.walkP = (this.walkP || 0) + dt * (this.type === 'slag' ? 7.5 : 4.6);
      }
      if (this.type === 'slag' && this.state === 'charge' && this.stateT >= this.tellT && this.stateT < this.tellT + this.dashDur) {
        this.walkP = (this.walkP || 0) + dt * 26;
      }
    } else {
      this.x = clamp(this.x + this.vx * dt, a + 66, b - 66);
      this.y = this.homeY;
      this.vx = 0;
    }
  }

  chooseAttack(dist, game) {
    const pool = [];
    if (this.type === 'cairn') {
      if (dist < 235) pool.push('slam', 'sweep');
      if (dist > 130) pool.push('rocks');
      if (this.phase >= 2) pool.push('rupture', 'slam');
      if (!pool.length) pool.push('slam');
    } else if (this.type === 'hrimnir') {
      pool.push('sweep', 'spit', 'debris');
      if (this.phase >= 2) pool.push('summon', 'burst', 'spit');
    } else if (this.type === 'slag') {
      pool.push('charge', 'spit');
      if (dist < 175) pool.push('slam', 'charge');
      if (dist <= 320) pool.push('charge');
      else {
        const si = pool.indexOf('slam');
        if (si >= 0) pool.splice(si, 1);
      }
      if (this.phase >= 2) {
        pool.push('eruption');
        if (this.summonCd <= 0) pool.push('summon');
      }
    } else {
      pool.push('volley', 'wave', 'blink');
      if (dist < 190) pool.push('blink', 'wave');
      if (this.summonCd <= 0) pool.push('summon');
      if (this.phase >= 2) pool.push('ring', 'volley');
    }
    let pick = pool[(Math.random() * pool.length) | 0];
    if (pick === this.lastAttack && pool.length > 1) {
      const alt = pool.filter((x) => x !== pick);
      pick = alt[(Math.random() * alt.length) | 0];
    }
    this.lastAttack = pick;
    this.state = pick;
    this.attackName = pick;
    this.stateT = 0;
    this.hitDone = false;
    this.hitCount = 0;
    this.rockCount = 0;
    this.ruptureCount = 0;
    this.volleyWave = 0;
    this.vx = 0;
    const T = (base) => { this.tellT = bossTell(base, game); };
    if (this.type === 'cairn') {
      if (pick === 'slam') { T(0.72); Audio.play('swingHeavy'); }
      else if (pick === 'sweep') T(0.52);
      else if (pick === 'rocks') T(0.42);
      else T(0.4);
    } else if (this.type === 'hrimnir') {
      if (pick === 'sweep') { T(0.72); Audio.play('swingHeavy'); }
      else if (pick === 'spit') T(0.55);
      else if (pick === 'debris') T(0.45);
      else if (pick === 'summon') { T(0.5); Audio.play('bossRoar'); }
      else T(0.35);
    } else if (this.type === 'slag') {
      if (pick === 'charge') T(0.55);
      else if (pick === 'slam') { T(0.62); Audio.play('swingHeavy'); }
      else if (pick === 'spit') T(0.5);
      else if (pick === 'eruption') { T(0.42); Audio.play('bossRoar'); }
      else { T(0.5); Audio.play('bossRoar'); }
    } else {
      if (pick === 'volley') T(0.6);
      else if (pick === 'wave') T(0.62);
      else if (pick === 'blink') T(0.32);
      else if (pick === 'summon') { T(0.72); Audio.play('bossRoar'); }
      else T(0.45);
    }
  }

  endAttack(cd) {
    this.state = 'idle';
    this.stateT = 0;
    this.attackCd = cd;
    this.hitDone = false;
    this.hitCount = 0;
    this.mouth = 0;
    this.vx = 0;
  }

  runAttack(dt, game, dist) {
    if (this.type === 'cairn') this.runCairnAttack(dt, game, dist);
    else if (this.type === 'hrimnir') this.runHrimnirAttack(dt, game, dist);
    else if (this.type === 'slag') this.runSlagAttack(dt, game, dist);
    else this.runAbbessAttack(dt, game, dist);
  }

  runCairnAttack(dt, game, dist) {
    const p = game.player;
    const st = this.stateT;
    const tell = this.tellT;
    if (this.state === 'slam') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        this.cairnSlam(game);
      }
      if (st > tell + 0.52) this.endAttack(bossCooldown(0.75, game));
    } else if (this.state === 'sweep') {
      if (st >= tell && st < tell + 0.22 && !this.hitDone) {
        const box = { x: this.facing > 0 ? this.x + 6 : this.x - 196, y: this.y - 104, w: 190, h: 108 };
        if (this.overlap(p, box)) {
          p.hurt(damageTaken(2, game), this.x, game);
          this.hitDone = true;
        }
        game.shake(4);
      }
      if (st > tell + 0.48) this.endAttack(bossCooldown(0.7, game));
    } else if (this.state === 'rocks') {
      while (this.rockCount < 3 && st >= tell + this.rockCount * 0.24) {
        this.rockCount++;
        const tx = this.lastPX;
        const ty = this.lastPY - 26;
        const ang = Math.atan2(ty - (this.y - 112), tx - this.x) + rand(-0.1, 0.1);
        const sp = 390 + Math.random() * 70;
        game.projectiles.push(new Projectile(
          this.x + this.facing * 42, this.y - 114,
          Math.cos(ang) * sp, Math.sin(ang) * sp - 80,
          'rock', 1, { gravity: 620, radius: 9, life: 3.4 }
        ));
        Audio.play('swing');
      }
      if (st > tell + 1.02) this.endAttack(bossCooldown(0.6, game));
    } else if (this.state === 'rupture') {
      while (this.ruptureCount < 6 && st >= tell + this.ruptureCount * 0.14) {
        const sx = this.x + this.facing * (72 + this.ruptureCount * 62);
        const ex = clamp(sx, this.arena[0] + 20, this.arena[1] - 20);
        game.rupture(ex, this.y, 2);
        this.ruptureCount++;
        this.shakeT = 1;
      }
      if (st > tell + 0.9 + 6 * 0.14) this.endAttack(bossCooldown(0.8, game));
    } else {
      this.endAttack(bossCooldown(0.6, game));
    }
  }

  cairnSlam(game) {
    const p = game.player;
    const ix = this.x + this.facing * 20;
    game.shake(11);
    game.slamFx(ix, this.y);
    Audio.play('slam');
    for (const dir of [-1, 1]) {
      game.projectiles.push(new Projectile(ix + dir * 42, this.y - 20, dir * 420, 0, 'shock', 2, {
        radius: 14, life: 1.5, color: '#ffc48a', hostile: true, attack: 'wave',
      }));
    }
    if (this.overlap(p, { x: ix - 92, y: this.y - 46, w: 184, h: 50 })) {
      p.hurt(damageTaken(2, game), this.x, game);
    }
  }

  runHrimnirAttack(dt, game, dist) {
    const p = game.player;
    const st = this.stateT;
    const tell = this.tellT;
    const p2 = this.phase >= 2;
    if (this.state === 'sweep') {
      if (st >= tell && st < tell + 0.22 && !this.hitDone) {
        const reach = 430;
        const box = { x: this.facing > 0 ? this.x - 10 : this.x - reach, y: this.y - 74, w: reach + 10, h: 88 };
        if (this.overlap(p, box)) {
          p.hurt(damageTaken(2, game), this.x, game);
          this.hitDone = true;
        }
        game.shake(6);
      }
      if (st > tell + 0.45) this.endAttack(bossCooldown(0.85, game));
    } else if (this.state === 'spit') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        const n = p2 ? 5 : 3;
        const mx = this.x + this.facing * 62;
        const my = this.y - 152;
        const base = Math.atan2((this.lastPY - 24) - my, this.lastPX - mx);
        for (let i = 0; i < n; i++) {
          const ang = base + (i - (n - 1) / 2) * 0.15;
          game.projectiles.push(new Projectile(mx, my, Math.cos(ang) * 330, Math.sin(ang) * 330, 'venom', 1, {
            gravity: 420, radius: 8, life: 3, color: p2 ? '#ffb37a' : '#a6ff7a',
          }));
        }
        Audio.play('blip');
      }
      if (st > tell + 0.62) this.endAttack(bossCooldown(0.9, game));
    } else if (this.state === 'debris') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        this.shakeT = 1;
        for (let i = 0; i < 5; i++) {
          const x = clamp(this.lastPX + (i - 2) * 70 + rand(-16, 16), this.arena[0] + 20, this.arena[1] - 20);
          game.debris(x, this.y - 220, 0.28 + i * 0.12, this.y);
        }
        Audio.play('bossRoar');
      }
      if (st > tell + 1.35) this.endAttack(bossCooldown(0.8, game));
    } else if (this.state === 'summon') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        for (let i = 0; i < 2; i++) {
          const ex = clamp(this.x - this.facing * (110 + i * 84), this.arena[0] + 60, this.arena[1] - 60);
          game.spawnEnemy('rootling', ex, this.y);
        }
        Audio.play('bossRoar');
      }
      if (st > tell + 0.75) this.endAttack(bossCooldown(1.15, game));
    } else if (this.state === 'burst') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        this.shakeT = 1;
        for (let i = 0; i < 7; i++) {
          const x = clamp(this.lastPX + (i - 3) * 72, this.arena[0] + 24, this.arena[1] - 24);
          game.rupture(x, this.y, 2, 0.13 * Math.abs(i - 3));
        }
        Audio.play('slam');
      }
      if (st > tell + 1.1) this.endAttack(bossCooldown(1.0, game));
    } else {
      this.endAttack(bossCooldown(0.7, game));
    }
  }

  runSlagAttack(dt, game, dist) {
    const p = game.player;
    const st = this.stateT;
    const tell = this.tellT;
    const d = diffOf(game);
    if (this.state === 'charge') {
      if (st < tell) {
        this.vx = 0;
      } else if (st < tell + this.dashDur) {
        this.vx = this.facing * 500 * d.enemySpeed;
        if (!this.hitDone && this.overlap(p, { x: this.x - this.w / 2 - 6, y: this.y - this.h * 0.82, w: this.w + 12, h: this.h * 0.82 + 4 })) {
          p.hurt(damageTaken(2, game), this.x, game);
          this.hitDone = true;
        }
        if (game.particles && game.frame % 3 === 0) {
          game.particles.spawn({
            x: this.x - this.facing * 34, y: this.y - 18, vx: -this.facing * 50, vy: -34,
            life: 0.36, max: 0.36, size: 3.6, color: '#ffb066', gravity: -30, glow: true,
          });
        }
      } else {
        this.vx = 0;
        if (st > tell + this.dashDur + 0.72) this.endAttack(bossCooldown(0.75, game));
      }
    } else if (this.state === 'slam') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        const ix = this.x + this.facing * 34;
        game.shake(9);
        game.slamFx(ix, this.y);
        Audio.play('slam');
        for (const dir of [-1, 1]) {
          game.projectiles.push(new Projectile(ix + dir * 30, this.y - 20, dir * 390, 0, 'shock', 2, {
            radius: 13, life: 1.35, color: '#ffb066', hostile: true, attack: 'wave',
          }));
        }
        if (this.overlap(p, { x: this.x - 92, y: this.y - 48, w: 184, h: 52 })) {
          p.hurt(damageTaken(2, game), ix, game);
        }
      }
      if (st > tell + 0.55) this.endAttack(bossCooldown(0.85, game));
    } else if (this.state === 'spit') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        const mx = this.x + this.facing * 64;
        const my = this.y - 66;
        const base = Math.atan2((this.lastPY - 20) - my, this.lastPX - mx);
        for (let i = 0; i < 3; i++) {
          const ang = base + (i - 1) * 0.17;
          game.projectiles.push(new Projectile(mx, my, Math.cos(ang) * 360, Math.sin(ang) * 300 - 40, 'ember', 1, {
            gravity: 380, radius: 8, life: 2.8, color: '#ff9a55',
          }));
        }
        Audio.play('blip');
      }
      if (st > tell + 0.6) this.endAttack(bossCooldown(0.8, game));
    } else if (this.state === 'eruption') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        this.shakeT = 1;
        game.shake(8);
        Audio.play('slam');
        for (let i = 0; i < 6; i++) {
          const ex = this.x + this.facing * (104 + i * 74);
          if (ex < this.arena[0] + 20 || ex > this.arena[1] - 20) continue;
          game.rupture(ex, this.y, 2, 0.085 * i);
        }
      }
      if (st > tell + 1.05) this.endAttack(bossCooldown(0.9, game));
    } else if (this.state === 'summon') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        this.summonCd = 15;
        for (let i = 0; i < 2; i++) {
          const ex = clamp(this.x - this.facing * (88 + i * 70), this.arena[0] + 60, this.arena[1] - 60);
          game.spawnEnemy('ember', ex, this.y - 74);
        }
        Audio.play('bossRoar');
      }
      if (st > tell + 0.65) this.endAttack(bossCooldown(1.0, game));
    } else {
      this.endAttack(bossCooldown(0.6, game));
    }
  }

  runAbbessAttack(dt, game, dist) {
    const st = this.stateT;
    const tell = this.tellT;
    const p2 = this.phase >= 2;
    const castX = this.x + this.facing * 34;
    const castY = this.y - 122;
    if (this.state === 'volley') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        const n = p2 ? 5 : 3;
        const base = Math.atan2((this.lastPY - 24) - castY, this.lastPX - castX);
        for (let i = 0; i < n; i++) {
          const ang = base + (i - (n - 1) / 2) * 0.16;
          game.projectiles.push(new Projectile(castX, castY, Math.cos(ang) * 270, Math.sin(ang) * 270, 'rune', 1, {
            life: 3.2, radius: 7, color: '#8fe6ff',
          }));
        }
        Audio.play('blip');
      }
      if (st > tell + 0.62) this.endAttack(bossCooldown(0.8, game));
    } else if (this.state === 'summon') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        this.summonCd = 14;
        const kinds = ['wisp', 'brine'];
        for (let i = 0; i < 2; i++) {
          const ex = clamp(this.x + (i === 0 ? -1 : 1) * (78 + i * 14), this.arena[0] + 60, this.arena[1] - 60);
          const ey = kinds[i] === 'wisp' ? this.y - 76 : this.y;
          game.spawnEnemy(kinds[i], ex, ey);
        }
        Audio.play('bossRoar');
      }
      if (st > tell + 0.45) this.endAttack(bossCooldown(1.1, game));
    } else if (this.state === 'wave') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        game.shake(6);
        Audio.play('splash');
        for (const dir of [-1, 1]) {
          game.projectiles.push(new Projectile(this.x + dir * 34, this.y - 20, dir * 340, 0, 'shock', 1, {
            radius: 14, life: 1.9, color: '#7fe8ff', hostile: true, attack: 'tide',
          }));
        }
      }
      if (st > tell + 0.52) this.endAttack(bossCooldown(0.9, game));
    } else if (this.state === 'blink') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        const [a, b] = this.arena;
        const mid = (a + b) / 2;
        let nx = this.lastPX < mid ? this.lastPX + 240 : this.lastPX - 240;
        nx = clamp(nx, a + 84, b - 84);
        if (Math.abs(nx - this.x) < 90) nx = clamp(this.x + (nx >= this.x ? 150 : -150), a + 84, b - 84);
        if (game.particles && game.particles.burst) {
          game.particles.burst(this.x, this.y - 76, 14, { color: '#8fe6ff', speed: 120, life: 0.6, glow: true, size: 2.4 });
          game.particles.burst(nx, this.y - 76, 16, { color: '#c8f6ff', speed: 140, life: 0.65, glow: true, size: 2.6 });
        }
        this.x = nx;
        this.blinkT = 0.34;
        Audio.play('dash');
      }
      if (st > tell + 0.4) this.endAttack(bossCooldown(0.35, game));
    } else if (this.state === 'ring') {
      if (st >= tell && !this.hitDone) {
        this.hitDone = true;
        game.shake(7);
        Audio.play('slam');
        for (let i = 0; i < 7; i++) {
          const x = clamp(this.lastPX + (i - 3) * 72, this.arena[0] + 24, this.arena[1] - 24);
          game.rupture(x, this.y, 2, 0.12 * Math.abs(i - 3));
        }
      }
      if (st > tell + 1.05) this.endAttack(bossCooldown(0.9, game));
    } else {
      this.endAttack(bossCooldown(0.6, game));
    }
  }

  hurt(dmg, dir, game) {
    if (this.dead || this.state === 'dormant' || this.state === 'wake') return;
    this.hp -= dmg;
    this.flash = 1;
    this.hitFlash = 1;
    this.shakeT = 0.6;
    Audio.play(this.type === 'cairn' || this.type === 'slag' ? 'hitStone' : 'hit');
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(game);
    }
  }

  die(game) {
    if (this.dead) return;
    this.dead = true;
    this.deathT = 0;
    this.state = 'dead';
    this.vx = 0;
    this.vy = 0;
    this.checkpointReached = false;
    Audio.play('bossRoar');
    game.onBossDefeated(this);
  }

  // ------------------------------------------------------------------ pose

  updatePose(dt, game) {
    if (this.type === 'cairn') this.updatePoseCairn(dt);
    else if (this.type === 'hrimnir') this.updatePoseHrimnir(dt);
    else if (this.type === 'slag') this.updatePoseSlag(dt);
    else this.updatePoseAbbess(dt);
  }

  updatePoseCairn(dt) {
    const t = this.t;
    const st = this.stateT;
    const tell = this.tellT || 0.6;
    let arm = 0.22 + Math.sin(t * 1.5) * 0.03;
    let blade = 0.15 + Math.sin(t * 1.5) * 0.02;
    let lean = 0;
    let tilt = 0;
    let jaw = 0;
    const moving = this.state === 'idle' && Math.abs(this.vx) > 6;
    if (this.state === 'slam') {
      if (st < tell) {
        const k = smooth(st / tell);
        arm = lerp(0.22, -2.55, k);
        blade = lerp(0.15, -1.05, k);
        lean = -0.11 * k;
        tilt = -0.05 * k;
        jaw = 0.35 * k;
      } else {
        const k = smooth(clamp((st - tell) / 0.16, 0, 1));
        arm = lerp(-2.55, 0.72, k);
        blade = lerp(-1.05, 2.3, k);
        lean = lerp(-0.11, 0.22, k);
        tilt = lerp(-0.05, 0.08, k);
        jaw = 0.75;
      }
    } else if (this.state === 'sweep') {
      if (st < tell) {
        const k = smooth(st / tell);
        arm = lerp(0.22, -1.15, k);
        blade = lerp(0.15, -1.25, k);
        lean = -0.13 * k;
        jaw = 0.25 * k;
      } else {
        const k = smooth(clamp((st - tell) / 0.17, 0, 1));
        arm = lerp(-1.15, 1.15, k);
        blade = lerp(-1.25, 1.82, k);
        lean = lerp(-0.13, 0.17, k);
        tilt = 0.05 * k;
        jaw = 0.6;
      }
    } else if (this.state === 'rocks') {
      if (st < tell) {
        const k = smooth(st / tell);
        arm = lerp(0.22, -2.05, k);
        blade = lerp(0.15, -0.75, k);
        lean = -0.06 * k;
        jaw = 0.3 * k;
      } else {
        const k = smooth(clamp((st - tell) / 0.2, 0, 1));
        arm = lerp(-2.05, 0.78, k);
        blade = lerp(-0.75, 1.35, k);
        lean = lerp(-0.06, 0.11, k);
        jaw = 0.6;
      }
    } else if (this.state === 'rupture') {
      if (st < tell) {
        const k = smooth(st / tell);
        arm = lerp(0.22, -1.35, k);
        blade = lerp(0.15, -0.55, k);
        lean = -0.16 * k;
        jaw = 0.3 * k;
      } else {
        const k = smooth(clamp((st - tell) / 0.18, 0, 1));
        arm = lerp(-1.35, 0.55, k);
        blade = lerp(-0.55, 1.0, k);
        lean = lerp(-0.16, 0.3, k);
        jaw = 0.85;
      }
    } else if (this.state === 'enrage') {
      const k = Math.sin(clamp(st / Math.max(0.1, this.enrageDur), 0, 1) * Math.PI);
      arm = -0.85 - 0.22 * Math.sin(t * 11) * k;
      blade = -0.35;
      lean = -0.17 * k;
      tilt = -0.1 * k;
      jaw = 1;
    } else if (this.state === 'wake') {
      const k = 1 - clamp(st / this.wakeDur, 0, 1);
      arm += 0.12 * k;
      lean = -0.05 * k;
      jaw = 0.45 * k;
    } else if (this.state === 'dead') {
      arm = 0.5;
      blade = 1.2;
      lean = 0.35;
      jaw = 0.2;
    }
    if (moving) {
      arm += Math.sin(this.walkP) * 0.07;
      blade += Math.sin(this.walkP * 2) * 0.03;
    }
    this.armRot = damp(this.armRot, arm, 15, dt);
    this.bladeRot = damp(this.bladeRot, blade, 15, dt);
    this.bodyLean = damp(this.bodyLean, lean, 11, dt);
    this.headTilt = damp(this.headTilt, tilt, 10, dt);
    this.jaw = damp(this.jaw, jaw, 12, dt);
    this.armLift = this.bladeRot;
    this.armSwing = this.armRot;
  }

  updatePoseHrimnir(dt) {
    const t = this.t;
    const st = this.stateT;
    const tell = this.tellT || 0.6;
    let claw = Math.sin(t * 0.9) * 0.05;
    let lean = Math.sin(t * 0.8) * 0.015;
    let tilt = Math.sin(t * 1.1) * 0.03;
    let jaw = 0;
    if (this.state === 'sweep') {
      if (st < tell) {
        const k = smooth(st / tell);
        claw = -0.95 * k;
        lean = -0.1 * k;
        tilt = -0.05 * k;
      } else {
        const k = smooth(clamp((st - tell) / 0.18, 0, 1));
        claw = lerp(-0.95, 2.1, k);
        lean = lerp(-0.1, 0.16, k);
        tilt = lerp(-0.05, 0.1, k);
        jaw = 0.65;
      }
    } else if (this.state === 'spit') {
      if (st < tell) {
        const k = smooth(st / tell);
        tilt = -0.18 * k;
        lean = -0.07 * k;
        jaw = 0.25 + 0.55 * k;
        claw = -0.15 * k;
      } else {
        tilt = 0.12;
        lean = 0.08;
        jaw = 0.9;
      }
    } else if (this.state === 'debris') {
      if (st < tell) {
        const k = smooth(st / tell);
        tilt = -0.3 * k;
        lean = -0.08 * k;
        jaw = 0.8 * k;
        claw = -0.35 * k;
      } else {
        tilt = -0.12;
        lean = 0.02;
        jaw = 0.9;
        claw = -0.15;
      }
    } else if (this.state === 'summon') {
      tilt = -0.16;
      lean = -0.06;
      jaw = 1;
      claw = -0.4;
    } else if (this.state === 'burst') {
      if (st < tell) {
        const k = smooth(st / tell);
        tilt = -0.06 * k;
        claw = 0.7 * k;
        jaw = 0.5 * k;
      } else {
        tilt = 0.26;
        lean = 0.12;
        claw = 1.2;
        jaw = 0.85;
      }
    } else if (this.state === 'enrage') {
      const k = Math.sin(clamp(st / Math.max(0.1, this.enrageDur), 0, 1) * Math.PI);
      tilt = -0.26 * k + Math.sin(t * 10) * 0.02 * k;
      lean = -0.12 * k;
      jaw = 1;
      claw = -0.7 * k;
    } else if (this.state === 'wake') {
      const k = 1 - clamp(st / this.wakeDur, 0, 1);
      tilt = -0.14 * k;
      lean = -0.03 * k;
      jaw = 0.55 + 0.35 * k;
    } else if (this.state === 'dead') {
      tilt = 0.32;
      lean = 0.02;
      jaw = 0.25;
      claw = 0.9;
    }
    this.claw = damp(this.claw, claw, 12, dt);
    this.bodyLean = damp(this.bodyLean, lean, 10, dt);
    this.headTilt = damp(this.headTilt, tilt, 11, dt);
    this.jaw = damp(this.jaw, jaw, 11, dt);
    this.armSwing = this.claw;
  }

  updatePoseSlag(dt) {
    const t = this.t;
    const st = this.stateT;
    const tell = this.tellT || 0.6;
    const dd = this.dashDur || 0.6;
    let lean = 0;
    let crouch = 0;
    let jaw = 0.12 + Math.sin(t * 2.2) * 0.04;
    let headTilt = 0;
    if (this.state === 'slam') {
      if (st < tell) {
        const k = smooth(st / tell);
        lean = -0.26 * k;
        crouch = -4 * k;
        jaw = 0.5 * k;
        headTilt = 0.12 * k;
      } else {
        const k = smooth(clamp((st - tell) / 0.16, 0, 1));
        lean = lerp(-0.26, 0.24, k);
        crouch = lerp(-4, 5, k);
        jaw = lerp(0.5, 0.9, k);
        headTilt = lerp(0.12, -0.12, k);
      }
    } else if (this.state === 'charge') {
      if (st < tell) {
        const k = smooth(st / tell);
        crouch = 11 * k;
        lean = -0.07 * k;
        jaw = 0.7 * k;
        headTilt = 0.1 * k;
      } else if (st < tell + dd) {
        crouch = -2;
        lean = 0.14;
        jaw = 0.95;
        headTilt = -0.08;
      } else {
        crouch = 7;
        lean = -0.1;
        jaw = 0.7;
        headTilt = 0.06;
      }
    } else if (this.state === 'spit') {
      if (st < tell) {
        const k = smooth(st / tell);
        lean = -0.16 * k;
        jaw = 0.25 + 0.3 * k;
        headTilt = 0.16 * k;
        crouch = 1;
      } else {
        lean = 0.12;
        jaw = 1;
        headTilt = -0.1;
        crouch = 2;
      }
    } else if (this.state === 'eruption') {
      if (st < tell) {
        const k = smooth(st / tell);
        crouch = 6 * k;
        lean = -0.12 * k;
        jaw = 0.9 * k;
        headTilt = -0.14 * k;
      } else {
        crouch = 9;
        lean = 0.18;
        jaw = 1;
        headTilt = 0.16;
      }
    } else if (this.state === 'summon') {
      lean = -0.2;
      jaw = 1;
      headTilt = -0.28;
    } else if (this.state === 'enrage') {
      const k = Math.sin(clamp(st / Math.max(0.1, this.enrageDur), 0, 1) * Math.PI);
      lean = -0.1 * k;
      jaw = 1;
      crouch = 3 * k;
      headTilt = -0.22 * k;
    } else if (this.state === 'wake') {
      const k = 1 - clamp(st / this.wakeDur, 0, 1);
      jaw = 0.45 + 0.45 * k;
      headTilt = -0.2 * k;
      crouch = 6 * k;
    } else if (this.state === 'dead') {
      crouch = 16;
      lean = 0.08;
      jaw = 0.3;
      headTilt = 0.2;
    }
    this.lean = damp(this.lean, lean, 12, dt);
    this.crouch = damp(this.crouch, crouch, 12, dt);
    this.jaw = damp(this.jaw, jaw, 10, dt);
    this.headTilt = damp(this.headTilt, headTilt, 10, dt);
    this.bodyLean = damp(this.bodyLean, lean, 12, dt);
  }

  updatePoseAbbess(dt) {
    const t = this.t;
    const st = this.stateT;
    const tell = this.tellT || 0.6;
    let staffArm = 0.22 + Math.sin(t * 1.4) * 0.04;
    let staffRot = 0.05 + Math.sin(t * 1.5) * 0.025;
    let handRot = 0.18 + Math.sin(t * 1.7 + 1) * 0.04;
    let lean = 0;
    let tilt = Math.sin(t * 1.2) * 0.02;
    if (this.state === 'volley') {
      if (st < tell) {
        const k = smooth(st / tell);
        staffArm = lerp(0.22, 0.62, k);
        staffRot = lerp(0.05, 0.5, k);
        handRot = lerp(0.18, 1.25, k);
        lean = 0.04 * k;
      } else {
        staffArm = 0.66;
        staffRot = 0.56;
        handRot = 1.3;
        lean = 0.06;
      }
    } else if (this.state === 'summon') {
      if (st < tell) {
        const k = smooth(st / tell);
        staffArm = lerp(0.22, 2.45, k);
        staffRot = lerp(0.05, 0.18, k);
        handRot = lerp(0.18, 2.5, k);
        lean = -0.06 * k;
        tilt = -0.08 * k;
      } else {
        staffArm = 2.45;
        staffRot = 0.2;
        handRot = 2.5;
        lean = -0.08;
        tilt = -0.06;
      }
    } else if (this.state === 'wave') {
      if (st < tell) {
        const k = smooth(st / tell);
        staffArm = lerp(0.22, 0.15, k);
        staffRot = lerp(0.05, -0.72, k);
        handRot = lerp(0.18, 0.5, k);
        lean = -0.06 * k;
      } else {
        const k = smooth(clamp((st - tell) / 0.18, 0, 1));
        staffArm = lerp(0.15, 0.82, k);
        staffRot = lerp(-0.72, 1.15, k);
        handRot = lerp(0.5, 0.9, k);
        lean = lerp(-0.06, 0.1, k);
      }
    } else if (this.state === 'blink') {
      staffArm = 0.25;
      staffRot = 0.1;
      handRot = 0.9;
      lean = -0.02;
    } else if (this.state === 'ring') {
      if (st < tell) {
        const k = smooth(st / tell);
        staffArm = 0.4;
        staffRot = 0.25;
        handRot = lerp(0.18, 2.6, k);
        lean = -0.04 * k;
      } else {
        staffArm = 0.45;
        staffRot = 0.35;
        handRot = 2.6;
        lean = 0.05;
      }
    } else if (this.state === 'enrage') {
      const k = Math.sin(clamp(st / Math.max(0.1, this.enrageDur), 0, 1) * Math.PI);
      staffArm = 0.5 + 0.2 * Math.sin(t * 9) * k;
      staffRot = -0.25 * k;
      handRot = 1.5 + 0.2 * Math.sin(t * 8 + 1) * k;
      lean = -0.12 * k;
      tilt = -0.12 * k;
    } else if (this.state === 'wake') {
      const k = 1 - clamp(st / this.wakeDur, 0, 1);
      staffArm = 0.3 + 0.4 * k;
      staffRot = 0.12 * k;
      handRot = 0.3 + 0.6 * k;
      lean = -0.05 * k;
    } else if (this.state === 'dead') {
      staffArm = 0.05;
      staffRot = 0.5;
      handRot = -0.2;
      lean = 0.08;
      tilt = 0.2;
    }
    this.staffArm = damp(this.staffArm, staffArm, 13, dt);
    this.staffRot = damp(this.staffRot, staffRot, 13, dt);
    this.handRot = damp(this.handRot, handRot, 13, dt);
    this.lean = damp(this.lean, lean, 10, dt);
    this.headTilt = damp(this.headTilt, tilt, 10, dt);
    this.bodyLean = damp(this.bodyLean, lean, 10, dt);
  }

  // ------------------------------------------------------------------ draw

  draw(ctx) {
    if (this.dead && this.deathT > this.deathDur + 0.5) return;
    ctx.save();
    if (this.flash > 0.02 && !this.dead) {
      ctx.filter = `brightness(${1 + this.flash * 1.05}) saturate(${1 - this.flash * 0.3})`;
    }
    if (this.type === 'cairn') paintCairn(this, ctx);
    else if (this.type === 'hrimnir') paintHrimnir(this, ctx);
    else if (this.type === 'slag') paintSlag(this, ctx);
    else paintAbbess(this, ctx);
    ctx.restore();
  }
}

// ------------------------------------------------------- CAIRN WARDEN art

function drawCairnTelegraphs(b, ctx, f, enraged) {
  const st = b.stateT;
  const tell = b.tellT || 0.6;
  const col = enraged ? '#ffb066' : '#7fe9ff';
  ctx.save();
  ctx.translate(b.x, b.y);
  if (b.state === 'slam' && st < tell) {
    const k = clamp(st / tell, 0, 1);
    ringTelegraph(ctx, f * 14, 2, 78 + k * 52, 16 + k * 9, k, col, 0.82);
  } else if (b.state === 'sweep' && st < tell) {
    const k = clamp(st / tell, 0, 1);
    ctx.save();
    ctx.scale(f, 1);
    const g = ctx.createLinearGradient(10, 0, 212, 0);
    g.addColorStop(0, rgba(col, 0.03));
    g.addColorStop(1, rgba(col, 0.14 + k * 0.2));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(14, -4);
    ctx.quadraticCurveTo(118, -98, 204, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(col, 0.35 + k * 0.5);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(14, -4);
    ctx.quadraticCurveTo(118, -98, 204, -4);
    ctx.stroke();
    ctx.restore();
  } else if (b.state === 'rocks' && st < tell) {
    const k = clamp(st / tell, 0, 1);
    ringTelegraph(ctx, b.lastPX - b.x, b.lastPY - b.y - 18, 20 + k * 16, 7 + k * 4, k, '#ffc48a', 0.6);
  } else if (b.state === 'rupture' && st < tell) {
    const k = clamp(st / tell, 0, 1);
    ctx.save();
    ctx.scale(f, 1);
    const g = ctx.createLinearGradient(60, 0, 450, 0);
    g.addColorStop(0, rgba(col, 0.04));
    g.addColorStop(1, rgba('#ff9a6a', 0.2 + 0.3 * k));
    ctx.fillStyle = g;
    ctx.fillRect(64, -4, 380, 6);
    ctx.strokeStyle = rgba('#ffb066', 0.35 + 0.45 * k);
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(90 + i * 62, -2, 16 + k * 8, 5, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function paintCairn(b, ctx) {
  const t = b.t;
  const f = b.facing || 1;
  const enraged = b.phase === 2;
  const dying = b.dead ? clamp(b.deathT / b.deathDur, 0, 1) : 0;
  const fade = b.dead ? 1 - clamp((dying - 0.62) / 0.38, 0, 1) : 1;
  const pulse = 0.62 + Math.sin(t * (enraged ? 4.4 : 2.6)) * 0.28;
  const eyeK = clamp((b.eyeGlow ?? 1) * (b.state === 'dormant' ? 0.1 : 1) * (1 - clamp((dying - 0.2) / 0.4, 0, 1)), 0, 1);
  const jawOpen = clamp(Math.max(b.jaw || 0, b.mouth || 0), 0, 1);
  const glowCol = enraged ? '#ffb066' : '#7fe9ff';
  const glowCol2 = enraged ? '#ff7a4a' : '#3fd0e8';
  const heartCol = enraged ? '#ffe0b8' : '#d6fbff';
  const hurt = b.hitFlash || 0;
  const walking = b.state === 'idle' && Math.abs(b.vx) > 6;
  const step = walking ? Math.sin(b.walkP || 0) : 0;
  const bob = walking ? Math.abs(step) * 2.4 : 0;
  const breathe = Math.sin(t * 1.5) * 1.4;
  const rise = b.state === 'wake' ? 1 - clamp(b.stateT / b.wakeDur, 0, 1) : 0;
  const upperDy = -bob * 0.5 + breathe * 0.25 + rise * 8;

  drawCairnTelegraphs(b, ctx, f, enraged);

  ctx.save();
  ctx.translate(b.x - f * hurt * 6, b.y + (b.dead ? dying * 18 : 0));
  ctx.globalAlpha = fade;
  ctx.rotate((b.bodyLean * 0.2 + rise * 0.04) * f - f * hurt * 0.02);

  cairnCloak(ctx, b, t, f, enraged, pulse, glowCol);
  cairnLeg(ctx, -1, -86, step, true, enraged, glowCol);
  cairnLeg(ctx, 1, -86, -step, false, enraged, glowCol);

  ctx.save();
  ctx.translate(0, upperDy);
  cairnTassets(ctx, t);
  cairnTorso(ctx, t, enraged, pulse, glowCol, glowCol2, heartCol, breathe);
  ctx.save();
  ctx.scale(f, 1);
  cairnPauldron(ctx, 1, t, enraged, pulse, glowCol2);
  cairnPauldron(ctx, -1, t, enraged, pulse, glowCol2);
  ctx.restore();
  cairnHead(ctx, b, t, f, enraged, pulse, glowCol, glowCol2, heartCol, eyeK, jawOpen, dying);
  ctx.restore();

  // Both arms and the great blade, drawn in a facing-mirrored frame.
  ctx.save();
  ctx.scale(f, 1);
  cairnArms(ctx, b, t, enraged, pulse, glowCol, glowCol2, heartCol, upperDy);
  ctx.restore();

  if (b.dead) cairnDeathFx(ctx, b, glowCol, glowCol2, fade);
  if (enraged && !b.dead) {
    for (let i = 0; i < 7; i++) {
      const sd = i * 2.63 + 0.7;
      const px = (hash(sd) - 0.5) * 150;
      const py = -30 - ((hash(sd + 1.3) * 190 + t * (26 + hash(sd + 2.1) * 22)) % 190);
      const a = 0.3 + 0.4 * Math.sin(t * 5 + i * 1.7);
      glowBlob(ctx, px, py, 5, glowCol, 0.35 * a);
    }
  }
  ctx.restore();
}
function cairnCloak(ctx, b, t, f, enraged, pulse, glowCol) {
  const sway = Math.sin(t * 1.25) * 7 + (enraged ? 5 : 0);
  const bx = -f;
  const s1 = sway * 0.9;
  const s2 = sway * 0.55;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(bx * 2, -180);
  ctx.quadraticCurveTo(bx * 34, -184, bx * 58, -166);
  ctx.quadraticCurveTo(bx * (86 + s2), -136, bx * (94 + s1), -92);
  ctx.lineTo(bx * (74 + s1), -86);
  ctx.lineTo(bx * (90 + s1), -54);
  ctx.lineTo(bx * (66 + s2), -62);
  ctx.lineTo(bx * (76 + s1 * 0.8), -20);
  ctx.lineTo(bx * (52 + s2), -40);
  ctx.lineTo(bx * (44 + s1 * 0.9), -4);
  ctx.lineTo(bx * (26 + s2 * 0.6), -62);
  ctx.quadraticCurveTo(bx * 8, -108, bx * 2, -180);
  ctx.closePath();
  const cg = ctx.createLinearGradient(0, -180, bx * 96, -10);
  cg.addColorStop(0, enraged ? '#402d34' : '#2a3f4c');
  cg.addColorStop(0.45, enraged ? '#251923' : '#162631');
  cg.addColorStop(1, '#070d12');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(5,8,12,0.92)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(4,8,12,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const k = i / 2;
    ctx.beginPath();
    ctx.moveTo(bx * (10 + k * 6), -166);
    ctx.quadraticCurveTo(bx * (48 + k * 14), -112, bx * (62 + k * 10 + s2 * (0.5 + k * 0.4)), -30 - k * 12);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(glowCol, 0.22 + pulse * 0.22);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(bx * (86 + s2), -136);
  ctx.quadraticCurveTo(bx * (88 + s1), -92, bx * (74 + s1), -86);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx * (90 + s1), -54);
  ctx.lineTo(bx * (66 + s2), -62);
  ctx.lineTo(bx * (76 + s1 * 0.8), -20);
  ctx.stroke();
  ctx.fillStyle = rgba(glowCol, 0.35 + pulse * 0.2);
  for (let i = 0; i < 5; i++) {
    const hx = bx * (80 - i * 5 + s1 * (0.9 - i * 0.07));
    const hy = -50 + i * 7;
    ctx.fillRect(hx - 1.5, hy, 3, 5);
  }
  ctx.restore();
}

function cairnLeg(ctx, side, hipY, stride, shade, enraged, glowCol) {
  ctx.save();
  ctx.translate(side * 25, hipY);
  ctx.rotate(stride * 0.22);
  // thigh plate
  ctx.beginPath();
  ctx.moveTo(-17, 2); ctx.lineTo(16, 1); ctx.lineTo(16, 24); ctx.lineTo(12, 36); ctx.lineTo(-12, 36); ctx.lineTo(-16, 22);
  ctx.closePath();
  let g = ctx.createLinearGradient(-16, 0, 16, 36);
  g.addColorStop(0, shade ? '#7e93a5' : '#8fa4b6');
  g.addColorStop(0.5, '#4a5765');
  g.addColorStop(1, '#1c242d');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#070b0f';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(214,236,248,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-13, 6); ctx.lineTo(-12, 22);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10,14,19,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(2, 6); ctx.lineTo(2, 31);
  ctx.moveTo(-8, 18); ctx.lineTo(8, 14);
  ctx.stroke();
  // knee cop
  ctx.save();
  ctx.translate(0, 39);
  ctx.beginPath();
  ctx.moveTo(-14, 0); ctx.lineTo(-8, -10); ctx.lineTo(8, -10); ctx.lineTo(14, 0); ctx.lineTo(8, 10); ctx.lineTo(-8, 10);
  ctx.closePath();
  g = ctx.createLinearGradient(-14, -10, 14, 10);
  g.addColorStop(0, '#b3c4d3');
  g.addColorStop(0.45, '#5c6a79');
  g.addColorStop(1, '#202832');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#070b0f';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, TAU);
  ctx.fillStyle = '#a87f48';
  ctx.fill();
  ctx.strokeStyle = '#2b1d10';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  // shin plate
  ctx.beginPath();
  ctx.moveTo(-13, 46); ctx.lineTo(13, 46); ctx.lineTo(16, 64); ctx.lineTo(12, 76); ctx.lineTo(-11, 76); ctx.lineTo(-15, 62);
  ctx.closePath();
  g = ctx.createLinearGradient(-14, 46, 15, 76);
  g.addColorStop(0, '#748898');
  g.addColorStop(0.5, '#3b4652');
  g.addColorStop(1, '#141a21');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#070b0f';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(185,141,82,0.85)';
  ctx.fillRect(-13, 49, 26, 4);
  ctx.strokeStyle = rgba(glowCol, enraged ? 0.55 : 0.18);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-4, 56); ctx.lineTo(3, 62); ctx.lineTo(-1, 70);
  ctx.moveTo(8, 55); ctx.lineTo(5, 62);
  ctx.stroke();
  // stone sabaton
  ctx.beginPath();
  ctx.moveTo(-14, 74); ctx.lineTo(10, 74); ctx.lineTo(25, 80); ctx.lineTo(25, 86); ctx.lineTo(-14, 86);
  ctx.closePath();
  g = ctx.createLinearGradient(0, 74, 0, 86);
  g.addColorStop(0, '#7b8e9e');
  g.addColorStop(1, '#232c35');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#060a0e';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(8,11,15,0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-6, 79); ctx.lineTo(12, 79);
  ctx.stroke();
  ctx.fillStyle = 'rgba(96,124,86,0.5)';
  ctx.beginPath();
  ctx.ellipse(-8 - side * 2, 73, 7, 3, 0.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function cairnTassets(ctx, t) {
  ctx.save();
  const slabs = [[-31, 15, 40, 0.1], [-15, 14, 46, 0.04], [0, 16, 52, 0], [14, 14, 45, -0.04], [29, 15, 40, -0.1]];
  slabs.forEach(([sx, w, len, tilt], i) => {
    ctx.save();
    ctx.translate(sx + w / 2, -90);
    ctx.rotate(tilt + Math.sin(t * 1.4 + i) * 0.015);
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.lineTo(w / 2 + 1, len - 10); ctx.lineTo(0, len); ctx.lineTo(-w / 2 - 1, len - 10);
    ctx.closePath();
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, len);
    g.addColorStop(0, i % 2 ? '#6a7c8d' : '#7f93a4');
    g.addColorStop(0.55, '#3a4552');
    g.addColorStop(1, '#151c24');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#070a0e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#b98d52';
    ctx.beginPath();
    ctx.arc(0, 9, 2.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,14,19,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 17); ctx.lineTo(0, len - 12);
    ctx.moveTo(-4, 24); ctx.lineTo(4, 28);
    ctx.stroke();
    ctx.restore();
  });
  // fauld / waist block
  ctx.beginPath();
  ctx.moveTo(-31, -106); ctx.lineTo(31, -106); ctx.lineTo(28, -86); ctx.lineTo(-28, -86);
  ctx.closePath();
  const wg = ctx.createLinearGradient(-30, -106, 30, -86);
  wg.addColorStop(0, '#8196a8');
  wg.addColorStop(0.5, '#3f4b58');
  wg.addColorStop(1, '#161d25');
  ctx.fillStyle = wg;
  ctx.fill();
  ctx.strokeStyle = '#070a0e';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = '#a67d47';
  ctx.fillRect(-30, -100, 60, 4);
  ctx.beginPath();
  ctx.moveTo(0, -103); ctx.lineTo(6, -98); ctx.lineTo(0, -93); ctx.lineTo(-6, -98);
  ctx.closePath();
  ctx.fillStyle = '#e2b967';
  ctx.fill();
  ctx.strokeStyle = '#3a2814';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function cairnTorso(ctx, t, enraged, pulse, glowCol, glowCol2, heartCol, breathe) {
  ctx.save();
  ctx.translate(0, breathe * 0.5);
  // carved sarcophagus cuirass
  ctx.beginPath();
  ctx.moveTo(-35, -100); ctx.lineTo(-46, -113); ctx.lineTo(-52, -142); ctx.lineTo(-50, -162); ctx.lineTo(-40, -174);
  ctx.lineTo(-22, -178); ctx.lineTo(22, -178); ctx.lineTo(40, -174); ctx.lineTo(50, -162); ctx.lineTo(52, -142);
  ctx.lineTo(46, -113); ctx.lineTo(35, -100);
  ctx.closePath();
  const tg = ctx.createLinearGradient(-48, -178, 52, -100);
  tg.addColorStop(0, '#a3b7c8');
  tg.addColorStop(0.28, '#637483');
  tg.addColorStop(0.62, '#3a4653');
  tg.addColorStop(1, '#161d25');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.strokeStyle = '#06090d';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // bevels and seams
  ctx.strokeStyle = 'rgba(222,240,250,0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-43, -150); ctx.lineTo(-42, -119); ctx.lineTo(-31, -105);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(6,10,14,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-16, -174); ctx.lineTo(-14, -146);
  ctx.moveTo(18, -174); ctx.lineTo(15, -146); ctx.lineTo(23, -122);
  ctx.moveTo(-30, -124); ctx.lineTo(32, -128);
  ctx.stroke();
  // bronze collar band
  const colG = ctx.createLinearGradient(0, -181, 0, -165);
  colG.addColorStop(0, '#e2bd7e');
  colG.addColorStop(0.5, '#a67c46');
  colG.addColorStop(1, '#4d361d');
  ctx.fillStyle = colG;
  ctx.strokeStyle = '#1c130a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-40, -176);
  ctx.quadraticCurveTo(0, -166, 40, -176);
  ctx.lineTo(44, -168);
  ctx.quadraticCurveTo(0, -156, -44, -168);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  for (let i = -3; i <= 3; i++) {
    ctx.fillStyle = '#3a2814';
    ctx.beginPath();
    ctx.arc(i * 11, -171 + Math.abs(i) * 0.6, 1.6, 0, TAU);
    ctx.fill();
  }
  // knotwork carvings
  ctx.strokeStyle = 'rgba(18,24,31,0.55)';
  ctx.lineWidth = 1.8;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(s * 31, -148, 11, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 31, -148, 6, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  // hollow for the rune heart
  const cav = ctx.createRadialGradient(0, -134, 2, 0, -134, 28);
  cav.addColorStop(0, '#02070b');
  cav.addColorStop(0.7, '#07131b');
  cav.addColorStop(1, 'rgba(8,16,22,0)');
  ctx.fillStyle = cav;
  ctx.beginPath();
  ctx.ellipse(0, -134, 22, 27, 0, 0, TAU);
  ctx.fill();
  // cracks spreading from the heart
  const cracks = [
    [[-18, -148], [-32, -156], [-41, -150], [-48, -158]],
    [[17, -146], [30, -156], [42, -150]],
    [[-20, -128], [-34, -120], [-44, -126]],
    [[18, -126], [34, -116], [43, -122]],
    [[-8, -110], [-16, -98], [-10, -92]],
    [[9, -110], [17, -96], [12, -88]],
  ];
  cracks.forEach((pts, i) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
    ctx.strokeStyle = 'rgba(5,8,12,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = rgba(i % 2 ? glowCol : glowCol2, (enraged ? 0.55 : 0.2) + pulse * 0.35);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });
  // stone ribs framing the cavity
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const ry = -152 + i * 14;
      ctx.beginPath();
      ctx.moveTo(s * 31, ry);
      ctx.quadraticCurveTo(s * 22, ry + 3, s * 17, ry + 9);
      ctx.strokeStyle = '#0a0f14';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = i === 1 ? '#8fa3b4' : '#74889a';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  }
  // pulsing rune heart
  glowBlob(ctx, 0, -134, 46 + pulse * 14, glowCol, 0.42 + pulse * 0.25);
  ctx.save();
  ctx.translate(0, -134);
  ctx.scale(0.92 + pulse * 0.1, 0.92 + pulse * 0.1);
  ctx.beginPath();
  ctx.moveTo(0, -21); ctx.lineTo(13, -6); ctx.lineTo(8, 15); ctx.lineTo(0, 23); ctx.lineTo(-8, 15); ctx.lineTo(-13, -6);
  ctx.closePath();
  const hg = ctx.createLinearGradient(-12, -20, 12, 22);
  hg.addColorStop(0, '#ffffff');
  hg.addColorStop(0.35, heartCol);
  hg.addColorStop(0.7, enraged ? '#ff8a4a' : '#39bfe0');
  hg.addColorStop(1, enraged ? '#5a2414' : '#0c3a4c');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = '#041015';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, -19); ctx.lineTo(0, 14);
  ctx.moveTo(-11, -6); ctx.lineTo(0, 1); ctx.lineTo(10, -6);
  ctx.stroke();
  ctx.restore();
  // moss and weathering
  ctx.fillStyle = 'rgba(86,112,78,0.42)';
  for (const [mx, my, rx, ry, rot] of [[-44, -118, 7, 10, 0.4], [44, -136, 5, 9, -0.3], [24, -104, 9, 4, 0.2]]) {
    ctx.beginPath();
    ctx.ellipse(mx, my, rx, ry, rot, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function cairnPauldron(ctx, s, t, enraged, pulse, glowCol2) {
  ctx.save();
  ctx.translate(s * 55, -160);
  ctx.scale(s, 1);
  // curved stone horn rising from the pauldron
  ctx.beginPath();
  ctx.moveTo(-10, -8);
  ctx.quadraticCurveTo(-26, -30, -36, -52);
  ctx.quadraticCurveTo(-20, -46, -6, -28);
  ctx.quadraticCurveTo(2, -22, 4, -10);
  ctx.closePath();
  const hg = ctx.createLinearGradient(-32, -50, 4, -8);
  hg.addColorStop(0, '#c2d2de');
  hg.addColorStop(0.5, '#62717f');
  hg.addColorStop(1, '#222b34');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = '#06090d';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(9,13,18,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-12, -14);
  ctx.quadraticCurveTo(-22, -30, -31, -46);
  ctx.stroke();
  // main domed slab
  ctx.beginPath();
  ctx.moveTo(-24, 16);
  ctx.quadraticCurveTo(-30, -6, -12, -20);
  ctx.quadraticCurveTo(10, -28, 26, -12);
  ctx.quadraticCurveTo(36, 2, 30, 16);
  ctx.quadraticCurveTo(18, 26, 0, 24);
  ctx.quadraticCurveTo(-14, 24, -24, 16);
  ctx.closePath();
  const pg = ctx.createLinearGradient(-24, -24, 26, 24);
  pg.addColorStop(0, '#b3c5d4');
  pg.addColorStop(0.35, '#718291');
  pg.addColorStop(0.7, '#3d4956');
  pg.addColorStop(1, '#161d25');
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.strokeStyle = '#06090d';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // bronze rim + highlight
  ctx.strokeStyle = '#c59a5d';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-22, 14);
  ctx.quadraticCurveTo(-15, 22, 0, 22);
  ctx.quadraticCurveTo(17, 23, 28, 13);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,244,252,0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-14, -14);
  ctx.quadraticCurveTo(4, -22, 20, -10);
  ctx.stroke();
  // rivets and knot
  for (const [rx, ry] of [[-12, 4], [0, 12], [13, 6], [18, -4]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 2.2, 0, TAU);
    ctx.fillStyle = '#d0a265';
    ctx.fill();
    ctx.strokeStyle = '#33230f';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(10,14,19,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, -4);
  ctx.quadraticCurveTo(2, -10, 10, -2);
  ctx.quadraticCurveTo(2, 6, -8, 2);
  ctx.stroke();
  // second lower plate
  ctx.beginPath();
  ctx.moveTo(-22, 18);
  ctx.quadraticCurveTo(-4, 30, 28, 16);
  ctx.lineTo(24, 30);
  ctx.quadraticCurveTo(0, 38, -18, 28);
  ctx.closePath();
  ctx.fillStyle = '#313c48';
  ctx.fill();
  ctx.strokeStyle = '#06090d';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (enraged) {
    ctx.strokeStyle = rgba(glowCol2, 0.55 + pulse * 0.3);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-16, -6); ctx.lineTo(-6, 0); ctx.lineTo(-8, 8);
    ctx.moveTo(8, -12); ctx.lineTo(14, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function cairnHead(ctx, b, t, f, enraged, pulse, glowCol, glowCol2, heartCol, eyeK, jawOpen, dying) {
  ctx.save();
  ctx.translate(0, -176 - (b.state === 'wake' ? (1 - clamp(b.stateT / b.wakeDur, 0, 1)) * 6 : 0));
  ctx.rotate(-(b.headTilt || 0) * 0.7 * f + Math.sin(t * 1.2) * 0.015 * f);
  // neck
  ctx.beginPath();
  ctx.moveTo(-13, 8); ctx.lineTo(-16, -8); ctx.lineTo(16, -8); ctx.lineTo(13, 8);
  ctx.closePath();
  const ng = ctx.createLinearGradient(-14, -8, 14, 8);
  ng.addColorStop(0, '#5a6876');
  ng.addColorStop(1, '#141a21');
  ctx.fillStyle = ng;
  ctx.fill();
  ctx.strokeStyle = '#05080b';
  ctx.lineWidth = 2;
  ctx.stroke();
  // skull-helm
  ctx.beginPath();
  ctx.moveTo(-21, 2); ctx.lineTo(-23, -16); ctx.lineTo(-21, -32);
  ctx.quadraticCurveTo(-18, -46, -8, -52);
  ctx.quadraticCurveTo(0, -56, 8, -52);
  ctx.quadraticCurveTo(18, -46, 21, -32);
  ctx.lineTo(23, -16); ctx.lineTo(21, 2); ctx.lineTo(13, 10); ctx.lineTo(0, 12); ctx.lineTo(-13, 10);
  ctx.closePath();
  const sg = ctx.createLinearGradient(-22, -52, 24, 12);
  sg.addColorStop(0, '#c0d1dd');
  sg.addColorStop(0.3, '#768897');
  sg.addColorStop(0.68, '#3d4956');
  sg.addColorStop(1, '#141b22');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.strokeStyle = '#05080b';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // brow ridge
  ctx.beginPath();
  ctx.moveTo(-22, -28);
  ctx.quadraticCurveTo(0, -38, 22, -28);
  ctx.lineTo(20, -21);
  ctx.quadraticCurveTo(0, -30, -20, -21);
  ctx.closePath();
  const bg = ctx.createLinearGradient(0, -36, 0, -21);
  bg.addColorStop(0, '#cbdae5');
  bg.addColorStop(1, '#4c5967');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = '#05080b';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // nose guard
  ctx.beginPath();
  ctx.moveTo(-3.5, -28); ctx.lineTo(3.5, -28); ctx.lineTo(4.5, -6); ctx.lineTo(0, -1); ctx.lineTo(-4.5, -6);
  ctx.closePath();
  ctx.fillStyle = '#8fa3b4';
  ctx.fill();
  ctx.strokeStyle = '#05080b';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // forehead rune
  ctx.strokeStyle = rgba(glowCol, 0.5 + pulse * 0.35);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -48); ctx.lineTo(0, -39);
  ctx.moveTo(-4, -44); ctx.lineTo(0, -40); ctx.lineTo(4, -44);
  ctx.stroke();
  // cheek guards
  ctx.strokeStyle = 'rgba(6,10,14,0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-18, -14); ctx.lineTo(-13, 2);
  ctx.moveTo(18, -14); ctx.lineTo(13, 2);
  ctx.stroke();
  // eye sockets and burning rune eyes
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 10, -22);
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.6, 5, s * 0.16, 0, TAU);
    ctx.fillStyle = '#05090c';
    ctx.fill();
    ctx.strokeStyle = '#05080b';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (eyeK > 0.02) {
      glowBlob(ctx, 0, 0, 20, glowCol, 0.75 * eyeK);
      ctx.beginPath();
      ctx.moveTo(-4 * s, -0.5); ctx.lineTo(0, -3.2); ctx.lineTo(4 * s, -0.5); ctx.lineTo(0, 3.2);
      ctx.closePath();
      ctx.fillStyle = heartCol;
      ctx.globalAlpha *= eyeK;
      ctx.fill();
    }
    ctx.restore();
  }
  // mouth cavity and hinged jaw plate
  ctx.beginPath();
  ctx.moveTo(-13, -8); ctx.lineTo(13, -8); ctx.lineTo(11, 4 + jawOpen * 5); ctx.lineTo(0, 6 + jawOpen * 6); ctx.lineTo(-11, 4 + jawOpen * 5);
  ctx.closePath();
  ctx.fillStyle = '#04070a';
  ctx.fill();
  if (jawOpen > 0.05 && eyeK > 0.02) glowBlob(ctx, 0, 2 + jawOpen * 4, 16, glowCol, 0.35 * eyeK * jawOpen);
  ctx.save();
  ctx.translate(0, jawOpen * 8);
  ctx.rotate(jawOpen * 0.05);
  ctx.beginPath();
  ctx.moveTo(-14, -2); ctx.lineTo(14, -2); ctx.lineTo(11, 8); ctx.lineTo(0, 12); ctx.lineTo(-11, 8);
  ctx.closePath();
  const jg = ctx.createLinearGradient(-14, -2, 14, 12);
  jg.addColorStop(0, '#9eb2c2');
  jg.addColorStop(0.6, '#4e5c6a');
  jg.addColorStop(1, '#1a222b');
  ctx.fillStyle = jg;
  ctx.fill();
  ctx.strokeStyle = '#05080b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#0a0f14';
  for (let i = -3; i <= 3; i++) ctx.fillRect(i * 3.4 - 0.9, 0, 1.8, 5);
  ctx.restore();
  // crown of broken gravestone blades
  const crownLift = dying > 0.25 ? (dying - 0.25) * 18 : 0;
  const spikes = [
    { bx: -22, pts: [[-4, 2], [-10, -16], [-2, -24], [2, 2]], rot: -0.28 },
    { bx: -11, pts: [[-5, 2], [-8, -24], [-1, -34], [4, 2]], rot: -0.13 },
    { bx: 0, pts: [[-6, 2], [-8, -34], [0, -46], [8, -32], [5, 2]], rot: 0 },
    { bx: 11, pts: [[-4, 2], [1, -34], [8, -22], [5, 2]], rot: 0.13 },
    { bx: 22, pts: [[-2, 2], [2, -24], [10, -15], [4, 2]], rot: 0.28 },
  ];
  spikes.forEach((sp, i) => {
    ctx.save();
    ctx.translate(sp.bx, -46 + crownLift * (0.5 + i * 0.2));
    ctx.rotate(sp.rot + (dying > 0.25 ? dying * (i - 2) * 0.12 : 0));
    polyPath(ctx, sp.pts);
    const cg = ctx.createLinearGradient(-8, -44, 8, 0);
    cg.addColorStop(0, '#d2e0ea');
    cg.addColorStop(0.4, '#7c8fa0');
    cg.addColorStop(1, '#2a343e');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = '#05080b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(10,14,19,0.6)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -4); ctx.lineTo(0, -14 - (i === 2 ? 14 : 5));
    ctx.moveTo(-3, -9); ctx.lineTo(3, -6);
    ctx.stroke();
    ctx.restore();
  });
  // bronze diadem band with gem
  ctx.beginPath();
  ctx.moveTo(-24, -43);
  ctx.quadraticCurveTo(0, -50, 24, -43);
  ctx.lineTo(22, -36);
  ctx.quadraticCurveTo(0, -43, -22, -36);
  ctx.closePath();
  const dg = ctx.createLinearGradient(0, -50, 0, -36);
  dg.addColorStop(0, '#e8c485');
  dg.addColorStop(0.55, '#a67c46');
  dg.addColorStop(1, '#49341c');
  ctx.fillStyle = dg;
  ctx.fill();
  ctx.strokeStyle = '#140d07';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -47); ctx.lineTo(4.5, -42); ctx.lineTo(0, -37); ctx.lineTo(-4.5, -42);
  ctx.closePath();
  ctx.fillStyle = heartCol;
  ctx.globalAlpha *= 0.55 + 0.45 * eyeK;
  ctx.fill();
  ctx.strokeStyle = '#0a1117';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function cairnArms(ctx, b, t, enraged, pulse, glowCol, glowCol2, heartCol, upperDy) {
  const sy = -160 + upperDy;
  // ---- off-hand arm with a broken shackle chain
  {
    const rot = -0.2 + Math.sin(t * 1.4 + 0.6) * 0.04 + (enraged ? -0.12 : 0);
    const sx = -48;
    const hx = sx + Math.sin(rot) * 62;
    const hy = sy + Math.cos(rot) * 62;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-rot);
    ctx.beginPath();
    ctx.moveTo(-13, -4); ctx.lineTo(13, -4); ctx.lineTo(11, 22); ctx.lineTo(14, 34); ctx.lineTo(-14, 34); ctx.lineTo(-10, 20);
    ctx.closePath();
    let g = ctx.createLinearGradient(-13, 0, 13, 34);
    g.addColorStop(0, '#7f93a5');
    g.addColorStop(0.5, '#414d5a');
    g.addColorStop(1, '#171e26');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#06090d';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-11, 36); ctx.lineTo(0, 29); ctx.lineTo(11, 36); ctx.lineTo(11, 46); ctx.lineTo(0, 53); ctx.lineTo(-11, 46);
    ctx.closePath();
    ctx.fillStyle = '#8ea2b3';
    ctx.fill();
    ctx.strokeStyle = '#06090d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 41, 3, 0, TAU);
    ctx.fillStyle = '#a87f48';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-12, 50); ctx.lineTo(12, 50); ctx.lineTo(14, 73); ctx.lineTo(-10, 75); ctx.lineTo(-15, 64);
    ctx.closePath();
    g = ctx.createLinearGradient(-12, 50, 13, 75);
    g.addColorStop(0, '#6d8092');
    g.addColorStop(1, '#1a222b');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#06090d';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
    // gauntlet fist
    ctx.beginPath();
    ctx.moveTo(hx - 10, hy - 8); ctx.lineTo(hx + 8, hy - 10); ctx.lineTo(hx + 13, hy + 4); ctx.lineTo(hx + 5, hy + 12); ctx.lineTo(hx - 9, hy + 10); ctx.lineTo(hx - 13, hy + 1);
    ctx.closePath();
    g = ctx.createLinearGradient(hx - 12, hy - 10, hx + 12, hy + 12);
    g.addColorStop(0, '#9aafc0');
    g.addColorStop(1, '#252e39');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#06090d';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(8,11,15,0.6)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy - 7); ctx.lineTo(hx - 4, hy + 8);
    ctx.moveTo(hx + 3, hy - 7); ctx.lineTo(hx + 4, hy + 8);
    ctx.stroke();
    drawChainLinks(ctx, hx - 4, hy + 9, hx - 16 + Math.sin(t * 1.3) * 5, hy + 52, 5, 5.2, '#838c96', Math.sin(t * 1.1) * 5);
  }
  // ---- weapon arm and great tomb-blade
  {
    const aRot = b.armRot ?? 0.22;
    const bRot = b.bladeRot ?? 0.15;
    const sx = 48;
    const hx = sx + Math.sin(aRot) * 64;
    const hy = sy + Math.cos(aRot) * 64;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-aRot);
    ctx.beginPath();
    ctx.moveTo(-14, -5); ctx.lineTo(14, -5); ctx.lineTo(12, 23); ctx.lineTo(15, 35); ctx.lineTo(-15, 35); ctx.lineTo(-11, 21);
    ctx.closePath();
    let g = ctx.createLinearGradient(-14, 0, 14, 35);
    g.addColorStop(0, '#9bb0c2');
    g.addColorStop(0.5, '#4c5967');
    g.addColorStop(1, '#19212a');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#06090d';
    ctx.lineWidth = 2.3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214,236,248,0.3)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-10, 2); ctx.lineTo(-8, 21);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-12, 38); ctx.lineTo(0, 30); ctx.lineTo(12, 38); ctx.lineTo(12, 48); ctx.lineTo(0, 55); ctx.lineTo(-12, 48);
    ctx.closePath();
    ctx.fillStyle = '#93a8ba';
    ctx.fill();
    ctx.strokeStyle = '#06090d';
    ctx.lineWidth = 2.1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 43, 3.2, 0, TAU);
    ctx.fillStyle = '#b98d52';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-14, 52); ctx.lineTo(14, 52); ctx.lineTo(16, 76); ctx.lineTo(-11, 78); ctx.lineTo(-17, 65);
    ctx.closePath();
    g = ctx.createLinearGradient(-14, 52, 15, 78);
    g.addColorStop(0, '#8195a7');
    g.addColorStop(0.55, '#3d4956');
    g.addColorStop(1, '#151c24');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#06090d';
    ctx.lineWidth = 2.3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(185,141,82,0.85)';
    ctx.fillRect(-13, 56, 27, 3.5);
    ctx.restore();
    // hand
    ctx.beginPath();
    ctx.moveTo(hx - 11, hy - 9); ctx.lineTo(hx + 9, hy - 11); ctx.lineTo(hx + 14, hy + 4); ctx.lineTo(hx + 6, hy + 13); ctx.lineTo(hx - 10, hy + 11); ctx.lineTo(hx - 14, hy + 1);
    ctx.closePath();
    g = ctx.createLinearGradient(hx - 12, hy - 10, hx + 13, hy + 13);
    g.addColorStop(0, '#a5b9ca');
    g.addColorStop(1, '#28323d');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#06090d';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(bRot);
    drawGraveBlade(ctx, glowCol, glowCol2, pulse, enraged);
    ctx.restore();
  }
}

function drawGraveBlade(ctx, glowCol, glowCol2, pulse, enraged) {
  // Origin at the grip; the blade points up (-y).
  drawChainLinks(ctx, 2, 14, -8, 32, 3, 4, '#707a85', 3);
  // pommel
  ctx.beginPath();
  ctx.moveTo(0, 15); ctx.lineTo(6, 21); ctx.lineTo(0, 30); ctx.lineTo(-6, 21);
  ctx.closePath();
  const pg = ctx.createLinearGradient(-6, 15, 6, 29);
  pg.addColorStop(0, '#e8c485');
  pg.addColorStop(0.5, '#9c7340');
  pg.addColorStop(1, '#3c2a15');
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.strokeStyle = '#140d07';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // wrapped handle
  const hgd = ctx.createLinearGradient(-4, 0, 4, 0);
  hgd.addColorStop(0, '#5d4129');
  hgd.addColorStop(0.5, '#8d6a45');
  hgd.addColorStop(1, '#2d1f12');
  ctx.fillStyle = hgd;
  ctx.fillRect(-3.6, -16, 7.2, 33);
  ctx.strokeStyle = '#120c07';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-3.6, -16, 7.2, 33);
  ctx.strokeStyle = 'rgba(22,14,8,0.7)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(-3.6, -11 + i * 6);
    ctx.lineTo(3.6, -8 + i * 6);
    ctx.stroke();
  }
  // chipped tomb-blade
  ctx.beginPath();
  ctx.moveTo(-13, -14); ctx.lineTo(-15, -62); ctx.lineTo(-11, -68); ctx.lineTo(-15, -77); ctx.lineTo(-14, -104); ctx.lineTo(-10, -128); ctx.lineTo(0, -150);
  ctx.lineTo(9, -130); ctx.lineTo(14, -106); ctx.lineTo(14, -82); ctx.lineTo(10, -76); ctx.lineTo(14, -69); ctx.lineTo(13, -14);
  ctx.closePath();
  const bg = ctx.createLinearGradient(-15, 0, 15, 0);
  bg.addColorStop(0, '#e6f0f7');
  bg.addColorStop(0.24, '#9babb9');
  bg.addColorStop(0.55, '#5c6976');
  bg.addColorStop(0.82, '#2c353f');
  bg.addColorStop(1, '#141a20');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = '#05080c';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // fuller and lit edge
  ctx.strokeStyle = 'rgba(8,12,17,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -24); ctx.lineTo(0, -124);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(235,248,255,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-11.5, -20); ctx.lineTo(-13, -62);
  ctx.moveTo(-12.6, -77); ctx.lineTo(-12, -104); ctx.lineTo(-8.5, -125);
  ctx.stroke();
  // glowing runes down the fuller
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const runeY = [-34, -56, -80, -102];
  runeY.forEach((ry, i) => {
    const a = 0.5 + pulse * 0.45;
    glowBlob(ctx, 0, ry, 15, glowCol, 0.24 * a);
    ctx.strokeStyle = rgba(glowCol, 0.9 * a);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (i === 0) { ctx.moveTo(0, ry - 6); ctx.lineTo(0, ry + 6); ctx.moveTo(-4, ry - 3); ctx.lineTo(0, ry + 1); ctx.lineTo(4, ry - 3); }
    else if (i === 1) { ctx.moveTo(-4, ry - 5); ctx.lineTo(-4, ry + 5); ctx.lineTo(4, ry - 5); ctx.lineTo(4, ry + 5); }
    else if (i === 2) { ctx.moveTo(-4, ry - 5); ctx.lineTo(0, ry); ctx.lineTo(-4, ry + 5); ctx.moveTo(4, ry - 5); ctx.lineTo(0, ry); ctx.lineTo(4, ry + 5); }
    else { ctx.moveTo(-4, ry + 5); ctx.lineTo(0, ry - 5); ctx.lineTo(4, ry + 5); }
    ctx.stroke();
  });
  ctx.restore();
  if (enraged) {
    ctx.strokeStyle = rgba(glowCol2, 0.5 + pulse * 0.4);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-12, -88); ctx.lineTo(-4, -96); ctx.lineTo(-6, -108);
    ctx.moveTo(11, -118); ctx.lineTo(4, -124);
    ctx.stroke();
  }
  // bronze crossguard with a rune gem
  ctx.beginPath();
  ctx.moveTo(-36, -16);
  ctx.quadraticCurveTo(-26, -26, -10, -23);
  ctx.quadraticCurveTo(0, -19, 10, -23);
  ctx.quadraticCurveTo(26, -26, 36, -16);
  ctx.quadraticCurveTo(26, -9, 12, -12);
  ctx.quadraticCurveTo(0, -8, -12, -12);
  ctx.quadraticCurveTo(-26, -9, -36, -16);
  ctx.closePath();
  const gg = ctx.createLinearGradient(-34, -24, 34, -8);
  gg.addColorStop(0, '#f0cf93');
  gg.addColorStop(0.45, '#a67c46');
  gg.addColorStop(1, '#49341c');
  ctx.fillStyle = gg;
  ctx.fill();
  ctx.strokeStyle = '#150e07';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#2a1d10';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(s * 23, -16, 1.6, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(0, -26); ctx.lineTo(6, -18); ctx.lineTo(0, -10); ctx.lineTo(-6, -18);
  ctx.closePath();
  ctx.fillStyle = enraged ? '#ffe0b8' : '#c8f6ff';
  ctx.fill();
  ctx.strokeStyle = '#08222b';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function cairnDeathFx(ctx, b, glowCol, glowCol2, fade) {
  const k = clamp(b.deathT / b.deathDur, 0, 1);
  ctx.save();
  glowBlob(ctx, 0, -134, 90 + k * 80, glowCol, Math.max(0, 0.4 * (1 - k)));
  for (let i = 0; i < 20; i++) {
    const sd = i * 3.71 + 1.3;
    const startX = (hash(sd) - 0.5) * 170;
    const startY = -20 - hash(sd + 1.1) * 210;
    const t0 = 0.22 + hash(sd + 2.3) * 0.34;
    const kk = clamp((k - t0) / Math.max(0.05, 1 - t0), 0, 1);
    if (kk <= 0) continue;
    const px = startX * (1 + kk * 0.55);
    const py = startY * (1 - kk * kk) + 2;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((hash(sd + 4.4) - 0.5) * kk * 7);
    const w = 5 + hash(sd + 5.5) * 9;
    const h = 4 + hash(sd + 6.6) * 7;
    ctx.beginPath();
    ctx.moveTo(-w, -h * 0.6); ctx.lineTo(w * 0.8, -h); ctx.lineTo(w, h * 0.5); ctx.lineTo(-w * 0.2, h); ctx.lineTo(-w, h * 0.3);
    ctx.closePath();
    ctx.fillStyle = i % 3 === 0 ? '#8498aa' : i % 3 === 1 ? '#4d5a68' : '#2a333e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,13,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = Math.max(0, (1 - k) * 0.4);
  const dust = ctx.createRadialGradient(0, -6, 10, 0, -6, 120 + k * 30);
  dust.addColorStop(0, 'rgba(190,208,220,0.55)');
  dust.addColorStop(1, 'rgba(190,208,220,0)');
  ctx.fillStyle = dust;
  ctx.beginPath();
  ctx.ellipse(0, -4, 120 + k * 30, 22 + k * 8, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ----------------------------------------------------------- HRÍMNIR art

function drawHrimnirTelegraphs(b, ctx, f, col, enraged) {
  const st = b.stateT;
  const tell = b.tellT || 0.6;
  const k = clamp(st / tell, 0, 1);
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.scale(f, 1);
  if (b.state === 'sweep' && st < tell) {
    const g = ctx.createLinearGradient(0, 0, 440, 0);
    g.addColorStop(0, rgba(col, 0.03));
    g.addColorStop(1, rgba(col, 0.12 + k * 0.22));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(40, -6);
    ctx.quadraticCurveTo(240, -120, 432, -6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(col, 0.35 + k * 0.5);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(40, -6);
    ctx.quadraticCurveTo(240, -120, 432, -6);
    ctx.stroke();
  } else if (b.state === 'spit' && st < tell) {
    const tx = (b.lastPX - b.x) * f;
    const ty = b.lastPY - b.y - 24;
    ctx.strokeStyle = rgba(col, 0.12 + k * 0.26);
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(84, -158);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ringTelegraph(ctx, tx, ty, 18 + k * 12, 6 + k * 3, k, col, 0.5);
  } else if (b.state === 'debris' && st < tell) {
    for (let i = 0; i < 5; i++) {
      const wx = clamp(b.lastPX + (i - 2) * 70, b.arena[0] + 20, b.arena[1] - 20);
      const tx = (wx - b.x) * f;
      const a = 0.22 + k * 0.38;
      ctx.strokeStyle = rgba('#bfe8ff', a);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tx - 6, -166);
      ctx.lineTo(tx, -150 - k * 8);
      ctx.lineTo(tx + 6, -166);
      ctx.moveTo(tx, -214 + k * 30);
      ctx.lineTo(tx, -178 + k * 10);
      ctx.stroke();
    }
  } else if (b.state === 'burst' && st < tell) {
    for (let i = 0; i < 7; i++) {
      const wx = clamp(b.lastPX + (i - 3) * 72, b.arena[0] + 24, b.arena[1] - 24);
      ringTelegraph(ctx, (wx - b.x) * f, -2, 24, 7, k, enraged ? '#ffb066' : '#ff9a7a', 0.5);
    }
  }
  ctx.restore();
}

function paintHrimnir(b, ctx) {
  const t = b.t;
  const f = b.facing || 1;
  const enraged = b.phase === 2;
  const dying = b.dead ? clamp(b.deathT / b.deathDur, 0, 1) : 0;
  const fade = b.dead ? 1 - clamp((dying - 0.58) / 0.42, 0, 1) : 1;
  const eyeK = clamp((b.eyeGlow ?? 1) * (b.state === 'dormant' ? 0.12 : 1) * (1 - clamp((dying - 0.15) / 0.45, 0, 1)), 0, 1);
  const jawOpen = clamp(Math.max(b.jaw || 0, b.mouth || 0), 0, 1);
  const hurt = b.hitFlash || 0;
  const breathe = Math.sin(t * 1.1) * 4;
  const colA = enraged ? '#ff9ab8' : '#7fe8ff';
  const colB = enraged ? '#ff7a4a' : '#4fd2e8';
  const pulse = 0.6 + Math.sin(t * (enraged ? 3.6 : 2.2)) * 0.3;
  const sway = Math.sin(t * 0.8) * 10;
  const st = b.stateT;
  const tell = b.tellT || 0.6;

  drawHrimnirTelegraphs(b, ctx, f, colA, enraged);

  // front claw pose
  let upperA = 0.42 + Math.sin(t * 0.9) * 0.04;
  let bend = 0.55;
  if (b.state === 'sweep') {
    if (st < tell) {
      const k = smooth(st / tell);
      upperA = lerp(0.42, 2.45, k);
      bend = lerp(0.55, -0.75, k);
    } else {
      const k = smooth(clamp((st - tell) / 0.18, 0, 1));
      upperA = lerp(2.45, 0.92, k);
      bend = lerp(-0.75, 0.28, k);
    }
  } else if (b.state === 'burst') {
    if (st < tell) {
      const k = smooth(st / tell);
      upperA = lerp(0.42, 1.8, k);
      bend = lerp(0.55, 0.0, k);
    } else {
      upperA = 1.12;
      bend = 0.42;
    }
  } else if (b.state === 'enrage') {
    const k = Math.sin(clamp(st / Math.max(0.1, b.enrageDur), 0, 1) * Math.PI);
    upperA = 0.42 + 1.25 * k + Math.sin(t * 9) * 0.04;
    bend = 0.55 - 0.5 * k;
  } else if (b.state === 'summon') {
    upperA = 0.9;
    bend = 0.3;
  } else if (b.state === 'dead') {
    upperA = 1.05;
    bend = 0.35;
  }

  ctx.save();
  ctx.translate(b.x - f * hurt * 6, b.y + (b.dead ? dying * 70 : 0));
  ctx.globalAlpha = fade;
  ctx.rotate(b.bodyLean * 0.18 * f - f * hurt * 0.018);
  ctx.save();
  ctx.scale(f, 1);

  hrimRoots(ctx, t, b, colB, pulse, enraged, sway);
  hrimTail(ctx, t, b, colA, colB, pulse, enraged, sway);
  hrimWyrmLimb(ctx, t, -102, -80, 0.62, 0.52, false, colA, pulse, enraged);
  hrimBody(ctx, t, b, colA, colB, pulse, enraged, breathe);
  bone(ctx, 16, -112 + breathe * 0.4, 94, -164 + breathe * 0.6, 32, 22, enraged ? '#33243f' : '#232b49', '#07040a', 2.6);
  ctx.strokeStyle = rgba(colA, 0.22 + pulse * 0.12);
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(38 + i * 18, -128 - i * 10 + breathe * 0.5, 17, Math.PI * 0.85, Math.PI * 1.5);
    ctx.stroke();
  }
  hrimSkull(ctx, b, t, enraged, colA, colB, pulse, eyeK, jawOpen, dying, breathe);
  hrimWyrmLimb(ctx, t, 112, -84, upperA, bend, true, colA, pulse, enraged);
  if (b.dead) hrimDeathFx(ctx, b, colA, colB, pulse, dying, eyeK);
  ctx.restore();
  ctx.restore();
}

function hrimRoots(ctx, t, b, colB, pulse, enraged, sway) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const bx = -168 + i * 56;
    const sw = Math.sin(t * 0.7 + i * 1.3) * 9 + sway * 0.4;
    const ex = bx + sw * 1.4 - 18 + i * 5;
    const ey = -128 - (i % 3) * 16;
    ctx.strokeStyle = '#150c1d';
    ctx.lineWidth = 17 - (i % 3) * 3;
    ctx.beginPath();
    ctx.moveTo(bx, 26);
    ctx.bezierCurveTo(bx + sw, -34, bx - 30 + sw, -92, ex, ey);
    ctx.stroke();
    ctx.strokeStyle = enraged ? '#35203a' : '#2a1a35';
    ctx.lineWidth = 10 - (i % 2) * 2;
    ctx.beginPath();
    ctx.moveTo(bx, 24);
    ctx.bezierCurveTo(bx + sw, -34, bx - 30 + sw, -92, ex, ey);
    ctx.stroke();
    ctx.strokeStyle = rgba(colB, 0.14 + pulse * 0.1 + (enraged ? 0.1 : 0));
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(bx - 2, 10);
    ctx.bezierCurveTo(bx + sw - 2, -34, bx - 28 + sw, -90, ex - 2, ey + 5);
    ctx.stroke();
  }
  ctx.restore();
}

function hrimTail(ctx, t, b, colA, colB, pulse, enraged, sway) {
  const tw = sway * 0.7;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-40, -18);
  ctx.quadraticCurveTo(-120, -4, -168, -34 + tw * 0.3);
  ctx.quadraticCurveTo(-196, -48 + tw * 0.5, -206, -86 + tw);
  ctx.quadraticCurveTo(-178, -56 + tw * 0.5, -150, -48 + tw * 0.3);
  ctx.quadraticCurveTo(-112, -36, -66, -44);
  ctx.closePath();
  const tg = ctx.createLinearGradient(0, -70, 0, -10);
  tg.addColorStop(0, enraged ? '#6b3f58' : '#3d4664');
  tg.addColorStop(0.55, enraged ? '#3a2034' : '#20243c');
  tg.addColorStop(1, '#0a0810');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.strokeStyle = '#07040a';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // tail scales
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(-84 - i * 24, -36 + i * 2, 13, Math.PI * 0.2, Math.PI * 1.1);
    ctx.strokeStyle = 'rgba(8,6,14,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // glowing tail fin
  ctx.beginPath();
  ctx.moveTo(-198, -82 + tw);
  ctx.lineTo(-228, -118 + tw);
  ctx.lineTo(-192, -96 + tw * 0.8);
  ctx.lineTo(-188, -124 + tw * 0.8);
  ctx.lineTo(-172, -84 + tw * 0.6);
  ctx.closePath();
  const fg = ctx.createLinearGradient(-224, -120 + tw, -176, -84 + tw);
  fg.addColorStop(0, rgba(colA, 0.72));
  fg.addColorStop(1, rgba(colA, 0.22));
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.strokeStyle = '#0a0710';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function hrimBody(ctx, t, b, colA, colB, pulse, enraged, breathe) {
  ctx.save();
  ctx.translate(0, breathe * 0.35);
  // back ice fins (silhouette)
  for (let i = 0; i < 6; i++) {
    const fx = -104 + i * 31;
    const fy = -98 - Math.sin((i / 5) * Math.PI) * 28;
    const hgt = 24 + hash(i * 3.3 + 1) * 22;
    ctx.beginPath();
    ctx.moveTo(fx - 13, fy + 12);
    ctx.lineTo(fx - 8 + i * 2, fy - hgt);
    ctx.lineTo(fx + 12, fy + 8);
    ctx.closePath();
    const fg = ctx.createLinearGradient(fx, fy - hgt, fx, fy + 10);
    fg.addColorStop(0, rgba(colA, 0.82));
    fg.addColorStop(0.55, rgba(colA, 0.36));
    fg.addColorStop(1, 'rgba(20,16,42,0.9)');
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = '#07040a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,250,255,0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(fx - 6 + i * 2, fy - hgt * 0.7);
    ctx.lineTo(fx - 2, fy + 2);
    ctx.stroke();
  }
  // main coil / chest mass
  ctx.beginPath();
  ctx.moveTo(-150, 12);
  ctx.quadraticCurveTo(-176, -40, -132, -92);
  ctx.quadraticCurveTo(-70, -136, 10, -140);
  ctx.quadraticCurveTo(90, -138, 140, -96);
  ctx.quadraticCurveTo(182, -46, 150, 10);
  ctx.quadraticCurveTo(40, 24, -40, 22);
  ctx.closePath();
  const bg = ctx.createLinearGradient(0, -140, 0, 22);
  bg.addColorStop(0, enraged ? '#4d2e4e' : '#323c60');
  bg.addColorStop(0.45, enraged ? '#2a1830' : '#1e223c');
  bg.addColorStop(1, '#07050b');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = '#07040a';
  ctx.lineWidth = 3;
  ctx.stroke();
  // rim light along the back
  ctx.strokeStyle = rgba(colA, 0.26 + pulse * 0.1);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-138, -76);
  ctx.quadraticCurveTo(-70, -124, 8, -130);
  ctx.quadraticCurveTo(74, -130, 126, -92);
  ctx.stroke();
  // overlapping scale arcs
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 8; i++) {
      const sx = -112 + i * 30 + (row % 2) * 15;
      const sy = -86 + row * 25 + Math.sin(t * 1.1 + i) * 1.2;
      if (Math.abs(sx) > 122 - row * 5) continue;
      ctx.beginPath();
      ctx.moveTo(sx - 13, sy);
      ctx.quadraticCurveTo(sx, sy + 15, sx + 13, sy);
      ctx.strokeStyle = 'rgba(8,6,14,0.72)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = rgba(colA, 0.13 + row * 0.04);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sx - 8, sy + 1);
      ctx.quadraticCurveTo(sx, sy + 10, sx + 8, sy + 1);
      ctx.stroke();
    }
  }
  // glowing chest core
  glowBlob(ctx, 48, -84, 66 + pulse * 10, colB, 0.34 + pulse * 0.18);
  // crystalline ribs around the core
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const rx = 8 + i * 20;
    ctx.beginPath();
    ctx.moveTo(rx, -132 + i * 3);
    ctx.quadraticCurveTo(rx + 26, -86, rx + 4, -34 + i * 4);
    ctx.strokeStyle = '#08060f';
    ctx.lineWidth = 9.5;
    ctx.stroke();
    ctx.strokeStyle = i % 2 ? '#6d7ea6' : '#8595bd';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = rgba(colA, 0.35 + pulse * 0.2);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(48, -100);
  ctx.lineTo(61, -86);
  ctx.lineTo(54, -68);
  ctx.lineTo(43, -58);
  ctx.lineTo(36, -72);
  ctx.lineTo(35, -88);
  ctx.closePath();
  const cg = ctx.createLinearGradient(34, -100, 60, -58);
  cg.addColorStop(0, '#ffffff');
  cg.addColorStop(0.35, enraged ? '#ffd6c8' : '#d6fbff');
  cg.addColorStop(0.7, enraged ? '#ff7a5a' : '#3fbbe0');
  cg.addColorStop(1, enraged ? '#4a1a1a' : '#0b3348');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = '#051017';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // frost-rimed belly edge
  ctx.strokeStyle = 'rgba(220,240,255,0.16)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-140, 6);
  ctx.quadraticCurveTo(-40, 18, 40, 16);
  ctx.quadraticCurveTo(110, 16, 146, 4);
  ctx.stroke();
  ctx.restore();
}

function hrimWyrmLimb(ctx, t, sx, sy, upperA, bend, front, colA, pulse, enraged) {
  ctx.save();
  if (!front) {
    ctx.translate(sx, sy);
    ctx.scale(0.84, 0.84);
    ctx.translate(-sx, -sy);
  }
  const ex = sx + Math.sin(upperA) * 56;
  const ey = sy + Math.cos(upperA) * 56;
  const fa = upperA + bend;
  const wx = ex + Math.sin(fa) * 50;
  const wy = ey + Math.cos(fa) * 50;
  bone(ctx, sx, sy, ex, ey, 19, 14, front ? '#3c4566' : '#2a314c', '#07040a', 2.6);
  bone(ctx, ex, ey, wx, wy, 14, 9, front ? '#343c5c' : '#262c46', '#07040a', 2.4);
  // frost-lit ridge along the arm
  ctx.strokeStyle = rgba(colA, front ? 0.32 : 0.18);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx + (ex - sx) * 0.2, sy + (ey - sy) * 0.2 - 8);
  ctx.lineTo(ex, ey - 8);
  ctx.lineTo(wx, wy - 6);
  ctx.stroke();
  // elbow ice fin
  ctx.beginPath();
  ctx.moveTo(ex - 8, ey - 4);
  ctx.lineTo(ex - 22, ey - 24);
  ctx.lineTo(ex + 3, ey - 12);
  ctx.closePath();
  ctx.fillStyle = rgba(colA, 0.42);
  ctx.fill();
  ctx.strokeStyle = '#0a0710';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // three curved talons
  for (let c = -1; c <= 1; c++) {
    const ca = fa + c * 0.28;
    const c1x = wx + Math.sin(ca + 0.28) * 24;
    const c1y = wy + Math.cos(ca + 0.28) * 24;
    const c2x = c1x + Math.sin(ca + 0.85) * 22;
    const c2y = c1y + Math.cos(ca + 0.85) * 22;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(c1x, c1y, c2x, c2y);
    ctx.strokeStyle = '#07040a';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = c === 0 ? '#e2eef7' : '#a9c0d2';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.strokeStyle = rgba(colA, 0.45 + pulse * 0.25);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(wx + 2, wy);
    ctx.quadraticCurveTo(c1x - 1, c1y, c2x - 2, c2y - 2);
    ctx.stroke();
  }
  // wrist crystal guard
  ctx.beginPath();
  ctx.moveTo(wx - 7, wy - 11);
  ctx.lineTo(wx + 8, wy - 15);
  ctx.lineTo(wx + 13, wy - 3);
  ctx.lineTo(wx + 2, wy + 5);
  ctx.lineTo(wx - 9, wy);
  ctx.closePath();
  ctx.fillStyle = enraged ? '#6b4a70' : '#59668a';
  ctx.fill();
  ctx.strokeStyle = '#07040a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function hrimSkull(ctx, b, t, enraged, colA, colB, pulse, eyeK, jawOpen, dying, breathe) {
  ctx.save();
  ctx.translate(94, -166 + breathe * 0.6);
  ctx.rotate((b.headTilt || 0) * 0.85);
  // frost mane icicles behind the skull
  for (let i = 0; i < 5; i++) {
    const mx = -22 - i * 7;
    const sw = Math.sin(t * 1.5 + i * 0.9) * 6;
    const len = 34 + hash(i * 2.7 + 3) * 28;
    ctx.beginPath();
    ctx.moveTo(mx - 7, 4 + i * 3);
    ctx.quadraticCurveTo(mx - 16 + sw, 18 + len * 0.45, mx - 2 + sw, 16 + len);
    ctx.quadraticCurveTo(mx + 4 + sw * 0.5, 20 + len * 0.5, mx + 5, 4 + i * 3);
    ctx.closePath();
    const mg = ctx.createLinearGradient(mx, 4, mx + sw, 16 + len);
    mg.addColorStop(0, rgba(colA, 0.62));
    mg.addColorStop(1, rgba(colA, 0.06));
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,6,16,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // ear fins behind the jaw
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-18, -18 - s * 6);
    ctx.lineTo(-52, -30 - s * 18);
    ctx.lineTo(-34, -8 - s * 8);
    ctx.closePath();
    ctx.fillStyle = enraged ? '#6c425c' : '#3f4a70';
    ctx.fill();
    ctx.strokeStyle = '#07040a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // lower jaw (opens around hinge)
  ctx.save();
  ctx.translate(8, 8);
  ctx.rotate(0.05 + jawOpen * 0.34);
  ctx.beginPath();
  ctx.moveTo(-12, -4);
  ctx.lineTo(112, -4);
  ctx.quadraticCurveTo(128, 0, 134, 10);
  ctx.quadraticCurveTo(116, 22, 92, 28);
  ctx.lineTo(38, 30);
  ctx.quadraticCurveTo(10, 26, -12, 14);
  ctx.closePath();
  const jg = ctx.createLinearGradient(-10, -6, 120, 28);
  jg.addColorStop(0, enraged ? '#5e3a55' : '#4a3558');
  jg.addColorStop(0.55, enraged ? '#35203a' : '#2a1b38');
  jg.addColorStop(1, '#120b1a');
  ctx.fillStyle = jg;
  ctx.fill();
  ctx.strokeStyle = '#07040a';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // lower fangs pointing up from the jaw edge
  for (let i = 0; i < 8; i++) {
    const tx = 28 + i * 13 + hash(i * 1.9) * 3;
    const th = 7 + hash(i * 3.1 + 2) * 10;
    const tw = 5 + hash(i * 2.3) * 3;
    ctx.beginPath();
    ctx.moveTo(tx, -2);
    ctx.lineTo(tx + tw * 0.5, -2 - th);
    ctx.lineTo(tx + tw, -2);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#d9cbb4' : '#efe3ce';
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,28,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
  // dark mouth interior and throat fire
  ctx.beginPath();
  ctx.moveTo(34, 8);
  ctx.lineTo(126, 8);
  ctx.lineTo(106, 30 + jawOpen * 20);
  ctx.lineTo(44, 34 + jawOpen * 14);
  ctx.closePath();
  ctx.fillStyle = '#07050c';
  ctx.fill();
  glowBlob(ctx, 62, 14 + jawOpen * 8, 28 + jawOpen * 30, colB, 0.22 + jawOpen * 0.5 * Math.max(0.25, eyeK));
  // upper skull
  ctx.beginPath();
  ctx.moveTo(-42, 8);
  ctx.quadraticCurveTo(-52, -20, -30, -42);
  ctx.quadraticCurveTo(-2, -64, 38, -50);
  ctx.quadraticCurveTo(58, -40, 80, -22);
  ctx.lineTo(132, -14);
  ctx.quadraticCurveTo(158, -10, 168, 4);
  ctx.quadraticCurveTo(156, 16, 130, 16);
  ctx.lineTo(88, 16);
  ctx.quadraticCurveTo(62, 26, 34, 24);
  ctx.quadraticCurveTo(2, 32, -28, 22);
  ctx.closePath();
  const sg = ctx.createLinearGradient(-36, -60, 140, 28);
  sg.addColorStop(0, enraged ? '#c3829e' : '#9b7694');
  sg.addColorStop(0.34, enraged ? '#84506f' : '#6a486b');
  sg.addColorStop(0.7, '#3a2644');
  sg.addColorStop(1, '#150d1c');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.strokeStyle = '#07040a';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  // skull rim light
  ctx.strokeStyle = rgba(colA, 0.34 + pulse * 0.12);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-30, -39);
  ctx.quadraticCurveTo(-4, -59, 36, -47);
  ctx.quadraticCurveTo(57, -37, 78, -20);
  ctx.lineTo(130, -12);
  ctx.stroke();
  // cheek spikes and brow ridges
  ctx.beginPath();
  ctx.moveTo(-36, -6);
  ctx.lineTo(-76, 2);
  ctx.lineTo(-40, 12);
  ctx.closePath();
  ctx.fillStyle = enraged ? '#6e4460' : '#4c3b64';
  ctx.fill();
  ctx.strokeStyle = '#07040a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(10,7,16,0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-26, -26);
  ctx.quadraticCurveTo(22, -46, 70, -24);
  ctx.moveTo(78, -20);
  ctx.quadraticCurveTo(118, -16, 148, -6);
  ctx.stroke();
  // heavy brow plate over the main eyes
  ctx.beginPath();
  ctx.moveTo(-24, -32);
  ctx.quadraticCurveTo(18, -44, 58, -26);
  ctx.quadraticCurveTo(26, -34, -20, -24);
  ctx.closePath();
  ctx.fillStyle = 'rgba(20,12,30,0.55)';
  ctx.fill();
  // crack across the snout glowing in phase two
  ctx.strokeStyle = rgba(colB, enraged ? 0.55 + pulse * 0.3 : 0.18);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, -12);
  ctx.lineTo(86, -2);
  ctx.lineTo(94, 8);
  ctx.moveTo(120, -8);
  ctx.lineTo(112, 2);
  ctx.stroke();
  // nostril
  ctx.fillStyle = '#120a18';
  ctx.beginPath();
  ctx.ellipse(142, -2, 5, 2.6, -0.3, 0, TAU);
  ctx.fill();
  // crown of ice crystals and antlers
  const shards = [
    { x: -46, y: -32, tx: -84, ty: -84, w: 15 },
    { x: -24, y: -46, tx: -48, ty: -120, w: 18 },
    { x: -2, y: -54, tx: -12, ty: -140, w: 20 },
    { x: 20, y: -50, tx: 26, ty: -126, w: 18 },
    { x: 40, y: -42, tx: 64, ty: -102, w: 15 },
    { x: 58, y: -28, tx: 90, ty: -74, w: 12 },
  ];
  shards.forEach((sh, i) => {
    const fall = clamp((dying - 0.1 - i * 0.02) / 0.5, 0, 1);
    const tipX = sh.tx + (sh.tx < 0 ? -1 : 1) * fall * 34;
    const tipY = sh.ty + fall * fall * 190;
    const midX = (sh.x + tipX) / 2 + (sh.tx < 0 ? -4 : 4);
    const midY = (sh.y + tipY) / 2;
    ctx.save();
    if (fall > 0) { ctx.translate((sh.x + tipX) / 2, tipY); ctx.rotate(fall * (i - 2.5) * 0.5); ctx.translate(-(sh.x + tipX) / 2, -tipY); }
    ctx.beginPath();
    ctx.moveTo(sh.x - sh.w / 2, sh.y + 8);
    ctx.quadraticCurveTo(midX - sh.w * 0.3, midY, tipX, tipY);
    ctx.quadraticCurveTo(midX + sh.w * 0.34, midY, sh.x + sh.w / 2, sh.y + 8);
    ctx.closePath();
    const cg = ctx.createLinearGradient(sh.x, sh.y, tipX, tipY);
    cg.addColorStop(0, '#eaf7ff');
    cg.addColorStop(0.45, enraged ? '#ffb6cf' : '#8fe6ff');
    cg.addColorStop(1, enraged ? '#a8506e' : '#33558c');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = '#122033';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // crystal facets
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(sh.x, sh.y + 4);
    ctx.lineTo((sh.x + tipX) / 2, (sh.y + tipY) / 2);
    ctx.lineTo(tipX, tipY - 4);
    ctx.stroke();
    ctx.strokeStyle = rgba(colA, 0.3 + pulse * 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sh.x - sh.w * 0.25, sh.y + 2);
    ctx.lineTo(midX, midY);
    ctx.stroke();
    ctx.restore();
  });
  // upper fangs hanging from the lip
  const fangs = [[46, 12, 8], [62, 15, 11], [80, 17, 9], [98, 18, 14], [116, 16, 9], [134, 18, 16], [152, 12, 8]];
  fangs.forEach(([fx, fw, fh], i) => {
    ctx.beginPath();
    ctx.moveTo(fx - fw / 2, 14);
    ctx.lineTo(fx, 14 + fh);
    ctx.lineTo(fx + fw / 2, 14);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#efe3ce' : '#d6c8b0';
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,30,0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  });
  // cluster of burning eyes along the brow
  const eyes = [[-14, -28, 3.2], [4, -31, 4.0], [26, -29, 5.6], [48, -21, 4.2], [68, -17, 3.0]];
  eyes.forEach(([ex, ey, sz], i) => {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, sz + 2.6, sz + 1.4, -0.16, 0, TAU);
    ctx.fillStyle = 'rgba(8,5,13,0.86)';
    ctx.fill();
    if (eyeK > 0.02) {
      const a = eyeK * (0.65 + 0.3 * Math.sin(t * 2 + i * 1.7));
      glowBlob(ctx, ex, ey, sz * 4.2, colA, 0.5 * a);
      ctx.beginPath();
      ctx.ellipse(ex, ey, sz, sz * 0.56, 0, 0, TAU);
      ctx.fillStyle = enraged ? '#fff0f4' : '#eaffff';
      ctx.globalAlpha = clamp(a + 0.25, 0, 1);
      ctx.fill();
      ctx.globalAlpha *= clamp(a, 0, 1);
      ctx.fillStyle = '#0a0612';
      ctx.beginPath();
      ctx.ellipse(ex, ey, sz * 0.24, sz * 0.52, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  });
  // frost breath curling from the nostrils
  ctx.strokeStyle = rgba(colA, 0.2 + pulse * 0.12);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.moveTo(158, 2 + i * 4);
    ctx.quadraticCurveTo(174 + Math.sin(t * 1.6 + i) * 4, -2 + i * 6, 188 + Math.sin(t * 1.2 + i) * 5, 4 + i * 8);
    ctx.stroke();
  }
  ctx.restore();
}

function hrimDeathFx(ctx, b, colA, colB, pulse, dying, eyeK) {
  const k = clamp(b.deathT / b.deathDur, 0, 1);
  ctx.save();
  // shattering crown and rib splinters drifting down
  for (let i = 0; i < 16; i++) {
    const sd = i * 2.93 + 0.4;
    const startX = 30 + (hash(sd) - 0.5) * 190;
    const startY = -190 - hash(sd + 1.7) * 70;
    const t0 = 0.08 + hash(sd + 2.9) * 0.28;
    const kk = clamp((k - t0) / Math.max(0.05, 1 - t0), 0, 1);
    if (kk <= 0) continue;
    const px = startX + (hash(sd + 4.1) - 0.5) * kk * 70;
    const py = startY + kk * kk * 250;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((hash(sd + 5.3) - 0.5) * kk * 8 + kk * 2);
    const w = 4 + hash(sd + 6.7) * 7;
    const h = 14 + hash(sd + 7.9) * 20;
    ctx.beginPath();
    ctx.moveTo(0, -h); ctx.lineTo(w, -h * 0.25); ctx.lineTo(w * 0.35, h * 0.5); ctx.lineTo(-w * 0.5, h * 0.3); ctx.lineTo(-w, -h * 0.3);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? rgba(colA, 0.85) : '#d9ecf8';
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,14,28,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
  // cold flare that dies with the wyrm
  glowBlob(ctx, 46, -110, 120 + k * 70, colB, Math.max(0, 0.36 * (1 - k)));
  // frost mist rolling low
  ctx.globalAlpha = Math.max(0, (1 - k) * 0.42);
  const mist = ctx.createRadialGradient(20, -10, 20, 20, -10, 230);
  mist.addColorStop(0, 'rgba(200,235,255,0.5)');
  mist.addColorStop(1, 'rgba(200,235,255,0)');
  ctx.fillStyle = mist;
  ctx.beginPath();
  ctx.ellipse(20, -6, 230, 46 + k * 12, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------ SLAG HOUND art

function drawSlagTelegraphs(b, ctx, f, enraged) {
  const st = b.stateT;
  const tell = b.tellT || 0.6;
  const col = enraged ? '#ffd27a' : '#ff9a55';
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.scale(f, 1);
  if (b.state === 'charge' && st < tell) {
    const k = clamp(st / tell, 0, 1);
    const g = ctx.createLinearGradient(30, 0, 260, 0);
    g.addColorStop(0, rgba(col, 0.35));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(34, -3);
    ctx.lineTo(250, -6 - k * 8);
    ctx.lineTo(250, -1 + k * 3);
    ctx.lineTo(34, 3);
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = rgba(col, 0.35 + k * 0.45);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(70 + i * 46 + k * 18, -12);
      ctx.lineTo(92 + i * 46 + k * 26, -8);
      ctx.stroke();
    }
    ringTelegraph(ctx, 46, 0, 44 + k * 18, 10 + k * 4, k, col, 0.55);
  } else if (b.state === 'slam' && st < tell) {
    const k = clamp(st / tell, 0, 1);
    ringTelegraph(ctx, 34, 1, 70 + k * 52, 15 + k * 8, k, col, 0.8);
  } else if (b.state === 'spit' && st < tell) {
    const k = clamp(st / tell, 0, 1);
    const tx = (b.lastPX - b.x) * f;
    const ty = b.lastPY - b.y - 22;
    ctx.strokeStyle = rgba(col, 0.1 + k * 0.24);
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 9]);
    ctx.beginPath();
    ctx.moveTo(66, -68);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ringTelegraph(ctx, tx, ty, 16 + k * 12, 5 + k * 3, k, col, 0.45);
  } else if (b.state === 'eruption' && st < tell) {
    const k = clamp(st / tell, 0, 1);
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = rgba(col, 0.3 + k * 0.45);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(104 + i * 74, -2, 18 + k * 8, 5, 0, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function paintSlag(b, ctx) {
  const t = b.t;
  const f = b.facing || 1;
  const enraged = b.phase === 2;
  const dying = b.dead ? clamp(b.deathT / b.deathDur, 0, 1) : 0;
  const fade = b.dead ? 1 - clamp((dying - 0.62) / 0.38, 0, 1) : 1;
  const eyeK = clamp((b.eyeGlow ?? 1) * (b.state === 'dormant' ? 0.12 : 1) * (1 - clamp((dying - 0.2) / 0.4, 0, 1)), 0, 1);
  const jawOpen = clamp(Math.max(b.jaw || 0, b.mouth || 0), 0, 1);
  const hurt = b.hitFlash || 0;
  const heat = clamp(1 - dying * 1.15, 0, 1) * (enraged ? 1.0 : 0.82);
  const glowCol = '#ff9a55';
  const hotCol = enraged ? '#ffe09a' : '#ffd27a';
  const walking = b.state === 'idle' && Math.abs(b.vx) > 6;
  const st = b.stateT;
  const tell = b.tellT || 0.6;
  const dd = b.dashDur || 0.6;
  const charging = b.state === 'charge' && st >= tell && st < tell + dd;
  const moving = walking || charging;
  const walkP = b.walkP || 0;
  const legPhase = moving ? walkP : t * 1.2;
  const amp = moving ? 1 : 0.22;
  const bob = moving ? Math.abs(Math.sin(walkP)) * 2.2 : 0;
  const crouch = b.crouch || 0;
  const breathe = Math.sin(t * 2.2) * 1.3;

  drawSlagTelegraphs(b, ctx, f, enraged);

  ctx.save();
  ctx.translate(b.x - f * hurt * 5, b.y + (b.dead ? dying * 14 : 0));
  ctx.globalAlpha = fade;
  ctx.rotate((b.lean || 0) * 0.24 * f - f * hurt * 0.02);
  ctx.save();
  ctx.scale(f, 1);
  ctx.translate(0, crouch + bob * 0.4 + breathe * 0.3);

  slagTail(ctx, t, b, heat, glowCol, enraged);
  slagLeg(ctx, -48, -50, false, legPhase + Math.PI, amp, heat, glowCol, 0);
  slagLeg(ctx, 24, -52, false, legPhase + Math.PI * 0.55, amp, heat, glowCol, 0);
  slagBody(ctx, t, b, heat, glowCol, hotCol, enraged, breathe);
  slagMane(ctx, t, b, heat, glowCol, hotCol, enraged);
  slagHead(ctx, b, t, heat, glowCol, hotCol, enraged, eyeK, jawOpen);
  let lift = 0;
  if (b.state === 'slam') {
    lift = st < tell ? smooth(st / tell) * 1.0 : lerp(1.0, 0.14, smooth(clamp((st - tell) / 0.16, 0, 1)));
  } else if (b.state === 'eruption') {
    lift = st < tell ? smooth(st / tell) * 0.3 : 0.12;
  } else if (b.state === 'summon') {
    lift = 0.35;
  }
  slagLeg(ctx, -34, -48, true, legPhase + Math.PI, amp, heat, glowCol, 0);
  slagLeg(ctx, 40, -52, true, legPhase, amp, heat, glowCol, lift);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const nEmb = enraged ? 9 : 5;
  for (let i = 0; i < nEmb; i++) {
    const sd = i * 3.17 + 0.9;
    const ex = -40 + hash(sd) * 110;
    const rise = (t * (22 + hash(sd + 1.1) * 26) + hash(sd + 2.3) * 80) % 84;
    const ey = -80 - rise;
    const a = Math.max(0, 0.7 - rise / 90) * heat;
    ctx.fillStyle = rgba(i % 2 ? hotCol : glowCol, a);
    ctx.fillRect(ex + Math.sin(t * 3 + i) * 5, ey, 2.2, 2.6);
  }
  ctx.restore();

  if (b.dead) slagDeathFx(ctx, b, dying, fade, glowCol, hotCol);
  ctx.restore();
  ctx.restore();
}

function slagLeg(ctx, hipX, hipY, front, phase, amp, heat, glowCol, lift) {
  ctx.save();
  ctx.translate(hipX, hipY);
  const swing = Math.sin(phase) * 0.42 * amp;
  const a1 = 0.3 + swing + lift * 0.95;
  const bend = -0.55 - lift * 1.35;
  const ex = Math.sin(a1) * 25;
  const ey = Math.cos(a1) * 25;
  const a2 = a1 + bend;
  const px = ex + Math.sin(a2) * 24;
  const py = ey + Math.cos(a2) * 24;
  bone(ctx, 0, 0, ex, ey, 12, 9, front ? '#34303c' : '#1e1b23', '#060508', 2.3);
  bone(ctx, ex, ey, px, py, 9, 6.6, front ? '#423c49' : '#26222c', '#060508', 2.2);
  ctx.beginPath();
  ctx.arc(ex, ey, 6.2, 0, TAU);
  ctx.fillStyle = front ? '#5a5462' : '#2c2832';
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  glowBlob(ctx, ex, ey, 11, glowCol, 0.42 * heat);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-swing * 0.35 + lift * 0.55);
  ctx.beginPath();
  ctx.moveTo(-11, -7); ctx.lineTo(11, -8); ctx.lineTo(17, 0); ctx.lineTo(12, 5); ctx.lineTo(-12, 5); ctx.lineTo(-15, -1);
  ctx.closePath();
  const pg = ctx.createLinearGradient(0, -8, 0, 5);
  pg.addColorStop(0, front ? '#6a6372' : '#3c3742');
  pg.addColorStop(1, front ? '#221f27' : '#141217');
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let c = -1; c <= 1; c++) {
    ctx.beginPath();
    ctx.moveTo(10 + c * 3, 1);
    ctx.lineTo(20 + c * 4, 5);
    ctx.lineTo(11 + c * 3, 4);
    ctx.closePath();
    ctx.fillStyle = '#1b1820';
    ctx.fill();
    ctx.strokeStyle = '#060508';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(glowCol, 0.55 * heat);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-8, -4); ctx.lineTo(8, -4);
  ctx.moveTo(-3, -6); ctx.lineTo(-3, -2);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function slagTail(ctx, t, b, heat, glowCol, enraged) {
  const tw = Math.sin(t * 4.5) * 10;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-52, -50);
  ctx.quadraticCurveTo(-98, -64 + tw * 0.3, -122, -90 + tw);
  ctx.quadraticCurveTo(-100, -84 + tw * 0.5, -92, -74);
  ctx.quadraticCurveTo(-70, -70, -52, -70);
  ctx.closePath();
  const g = ctx.createLinearGradient(-120, -90, -50, -44);
  g.addColorStop(0, '#1a171e');
  g.addColorStop(0.6, '#322d36');
  g.addColorStop(1, '#0e0c11');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-116, -86 + tw);
  ctx.lineTo(-148, -112 + tw);
  ctx.lineTo(-120, -98 + tw);
  ctx.lineTo(-130, -126 + tw);
  ctx.lineTo(-102, -92 + tw);
  ctx.closePath();
  ctx.fillStyle = '#2e2a33';
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = rgba(glowCol, 0.5 * heat);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-116, -90 + tw);
  ctx.lineTo(-136, -106 + tw);
  ctx.stroke();
  ctx.restore();
}

function slagBody(ctx, t, b, heat, glowCol, hotCol, enraged, breathe) {
  ctx.save();
  // barrel torso of black basalt and iron plates
  ctx.beginPath();
  ctx.moveTo(-58, -44);
  ctx.quadraticCurveTo(-70, -64, -52, -84);
  ctx.quadraticCurveTo(-24, -100, 10, -98);
  ctx.quadraticCurveTo(46, -100, 64, -80);
  ctx.quadraticCurveTo(72, -58, 60, -38);
  ctx.quadraticCurveTo(36, -24, 6, -26);
  ctx.quadraticCurveTo(-30, -26, -58, -44);
  ctx.closePath();
  const bg = ctx.createLinearGradient(0, -100, 0, -24);
  bg.addColorStop(0, '#5a5564');
  bg.addColorStop(0.35, '#39343f');
  bg.addColorStop(0.75, '#211d26');
  bg.addColorStop(1, '#0d0b10');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,205,225,0.28)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-48, -82);
  ctx.quadraticCurveTo(-18, -98, 12, -96);
  ctx.quadraticCurveTo(40, -98, 58, -82);
  ctx.stroke();
  // overlapping iron plates
  const plates = [
    [[-44, -72], [-10, -86], [8, -66], [-20, -48], [-50, -54]],
    [[6, -86], [42, -86], [56, -64], [26, -50], [8, -66]],
    [[-46, -46], [-18, -42], [4, -52], [22, -38], [-10, -28], [-40, -32]],
    [[28, -48], [56, -58], [58, -40], [36, -28], [14, -36]],
  ];
  plates.forEach((pts, i) => {
    polyPath(ctx, pts);
    const pg = ctx.createLinearGradient(pts[0][0], pts[0][1] - 8, pts[2][0], pts[2][1] + 8);
    pg.addColorStop(0, i % 2 ? '#6a6473' : '#5b5564');
    pg.addColorStop(0.5, '#38333e');
    pg.addColorStop(1, '#1a171f');
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.strokeStyle = '#07060a';
    ctx.lineWidth = 2;
    ctx.stroke();
    const rx = pts[0][0] * 0.6 + pts[1][0] * 0.4;
    const ry = pts[0][1] * 0.6 + pts[1][1] * 0.4 + 3;
    ctx.beginPath();
    ctx.arc(rx, ry, 2, 0, TAU);
    ctx.fillStyle = '#8c7f72';
    ctx.fill();
  });
  // glowing seams between the plates
  ctx.strokeStyle = rgba(glowCol, 0.42 * heat + 0.16);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-46, -54); ctx.lineTo(-20, -48); ctx.lineTo(8, -66); ctx.lineTo(26, -50); ctx.lineTo(56, -64);
  ctx.moveTo(4, -52); ctx.lineTo(22, -38); ctx.lineTo(36, -28);
  ctx.stroke();
  // spine blades along the back
  for (let i = 0; i < 5; i++) {
    const bx = -46 + i * 15;
    const by = -90 - Math.sin((i / 4) * Math.PI) * 10;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by + 8);
    ctx.lineTo(bx - 16, by - 16 - (i === 2 ? 6 : 0));
    ctx.lineTo(bx + 6, by + 2);
    ctx.closePath();
    const sg = ctx.createLinearGradient(bx - 14, by - 16, bx + 4, by + 2);
    sg.addColorStop(0, '#6a6574');
    sg.addColorStop(1, '#1a171f');
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = '#060508';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = rgba(glowCol, 0.5 * heat);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by - 4);
    ctx.lineTo(bx - 12, by - 12);
    ctx.stroke();
  }
  // molten furnace core behind iron grille bars
  glowBlob(ctx, 34, -58, 44 + Math.sin(t * 4) * 4, glowCol, 0.4 * heat);
  ctx.beginPath();
  ctx.ellipse(34, -58, 13, 16, -0.1, 0, TAU);
  const cg = ctx.createRadialGradient(34, -58, 2, 34, -58, 17);
  cg.addColorStop(0, hotCol);
  cg.addColorStop(0.42, glowCol);
  cg.addColorStop(1, '#5a1d12');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = '#120807';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,10,8,0.82)';
  ctx.lineWidth = 2.2;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(23, -58 + i * 7);
    ctx.lineTo(45, -58 + i * 7);
    ctx.stroke();
  }
  // collar plates at the neck root
  ctx.beginPath();
  ctx.moveTo(38, -88);
  ctx.quadraticCurveTo(56, -94, 70, -80);
  ctx.lineTo(64, -64);
  ctx.quadraticCurveTo(50, -74, 34, -72);
  ctx.closePath();
  ctx.fillStyle = '#4a4452';
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

function slagMane(ctx, t, b, heat, glowCol, hotCol, enraged) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const n = enraged ? 11 : 9;
  for (let i = 0; i < n; i++) {
    const baseX = 18 + i * 5.6;
    const fl = Math.sin(t * 9 + i * 1.7) * 6;
    const len = 18 + hash(i * 3.1) * 26 + (enraged ? 9 : 0);
    const grad = ctx.createLinearGradient(baseX, -84, baseX + fl, -84 - len);
    grad.addColorStop(0, rgba(glowCol, 0.55 * heat));
    grad.addColorStop(0.55, rgba(enraged ? '#ff9a55' : '#ff7a3a', 0.28 * heat));
    grad.addColorStop(1, rgba(hotCol, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - 6, -82);
    ctx.quadraticCurveTo(baseX + fl * 0.4 - 3, -82 - len * 0.6, baseX + fl, -82 - len);
    ctx.quadraticCurveTo(baseX + fl * 0.4 + 5, -82 - len * 0.5, baseX + 6, -82);
    ctx.closePath();
    ctx.fill();
  }
  // furnace glow bleeding from the mouth
  glowBlob(ctx, 44, -82, 46 + Math.sin(t * 5) * 5, glowCol, 0.3 * heat);
  ctx.restore();
}

function slagHead(ctx, b, t, heat, glowCol, hotCol, enraged, eyeK, jawOpen) {
  ctx.save();
  ctx.translate(46, -72);
  ctx.rotate((b.headTilt || 0) * 0.9);
  // neck collar chain
  drawChainLinks(ctx, -20, 4, -8, 28, 4, 4.2, '#7b7480', 3);
  // heavy lower jaw
  ctx.save();
  ctx.translate(14, 10);
  ctx.rotate(0.05 + jawOpen * 0.36);
  ctx.beginPath();
  ctx.moveTo(-14, -2);
  ctx.lineTo(42, -2);
  ctx.quadraticCurveTo(56, 2, 62, 10);
  ctx.quadraticCurveTo(48, 20, 30, 22);
  ctx.lineTo(-14, 18);
  ctx.closePath();
  const jg = ctx.createLinearGradient(-12, -2, 56, 22);
  jg.addColorStop(0, '#544d5d');
  jg.addColorStop(0.6, '#2c2732');
  jg.addColorStop(1, '#131017');
  ctx.fillStyle = jg;
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 2.3;
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const tx = -2 + i * 10;
    const th = 5 + hash(i * 2.7 + 1) * 4;
    ctx.beginPath();
    ctx.moveTo(tx, 0);
    ctx.lineTo(tx + 4, -th);
    ctx.lineTo(tx + 8, 0);
    ctx.closePath();
    ctx.fillStyle = '#e0d2b8';
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,8,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
  // dark throat and furnace light
  ctx.beginPath();
  ctx.moveTo(8, 2);
  ctx.lineTo(56, 2);
  ctx.lineTo(62, 12 + jawOpen * 16);
  ctx.lineTo(10, 18 + jawOpen * 10);
  ctx.closePath();
  ctx.fillStyle = '#08060b';
  ctx.fill();
  glowBlob(ctx, 32, 8 + jawOpen * 6, 16 + jawOpen * 20, glowCol, 0.25 * heat + jawOpen * 0.6 * heat);
  // upper skull and muzzle
  ctx.beginPath();
  ctx.moveTo(-18, -14);
  ctx.quadraticCurveTo(-24, -32, -4, -38);
  ctx.quadraticCurveTo(14, -42, 28, -28);
  ctx.quadraticCurveTo(42, -18, 56, -10);
  ctx.quadraticCurveTo(70, -4, 72, 4);
  ctx.quadraticCurveTo(62, 10, 46, 8);
  ctx.lineTo(26, 10);
  ctx.quadraticCurveTo(10, 14, -4, 8);
  ctx.quadraticCurveTo(-16, 2, -18, -14);
  ctx.closePath();
  const hg = ctx.createLinearGradient(-14, -40, 60, 12);
  hg.addColorStop(0, enraged ? '#8a7a86' : '#7d7584');
  hg.addColorStop(0.42, '#4a4351');
  hg.addColorStop(1, '#17141b');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // brow and muzzle ridges
  ctx.strokeStyle = 'rgba(205,220,235,0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, -36);
  ctx.quadraticCurveTo(14, -40, 28, -27);
  ctx.quadraticCurveTo(42, -17, 58, -8);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(8,6,10,0.6)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(20, -22);
  ctx.lineTo(34, -12);
  ctx.lineTo(52, -4);
  ctx.moveTo(-6, -14);
  ctx.quadraticCurveTo(12, -6, 32, 4);
  ctx.stroke();
  // nostril
  ctx.fillStyle = '#0d0a10';
  ctx.beginPath();
  ctx.ellipse(60, -1, 4.2, 2.2, -0.3, 0, TAU);
  ctx.fill();
  // glowing nose crack
  ctx.strokeStyle = rgba(glowCol, 0.5 * heat + 0.15 * Math.sin(t * 5));
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(46, -6);
  ctx.lineTo(38, 0);
  ctx.lineTo(44, 6);
  ctx.moveTo(64, 2);
  ctx.lineTo(54, 4);
  ctx.stroke();
  // upper fangs
  const fangs = [[24, 7, 7], [34, 7, 10], [44, 7, 7], [54, 6, 11], [64, 5, 7]];
  fangs.forEach(([fx, fw, fh], i) => {
    ctx.beginPath();
    ctx.moveTo(fx - fw / 2, 8);
    ctx.lineTo(fx, 8 + fh);
    ctx.lineTo(fx + fw / 2, 8);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#e6d9c0' : '#cdbfa6';
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,8,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
  // burning eyes
  for (const [ex, ey, sz] of [[14, -17, 6.2], [0, -10, 3.4]]) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, sz + 2.4, sz * 0.8 + 1.4, -0.22, 0, TAU);
    ctx.fillStyle = 'rgba(7,5,9,0.9)';
    ctx.fill();
    if (eyeK > 0.02) {
      const a = eyeK * (0.7 + 0.3 * Math.sin(t * 4 + ex));
      glowBlob(ctx, ex, ey, sz * 3.8, glowCol, 0.6 * a);
      ctx.beginPath();
      ctx.moveTo(ex - sz, ey + 1);
      ctx.lineTo(ex + sz * 0.1, ey - sz * 0.72);
      ctx.lineTo(ex + sz, ey - 1);
      ctx.lineTo(ex + sz * 0.1, ey + sz * 0.5);
      ctx.closePath();
      ctx.fillStyle = hotCol;
      ctx.globalAlpha = clamp(eyeK * 0.9 + 0.1, 0, 1);
      ctx.fill();
    }
    ctx.restore();
  }
  // obsidian ram horn, cracked with lava
  ctx.beginPath();
  ctx.moveTo(2, -36);
  ctx.quadraticCurveTo(-14, -62, -42, -60);
  ctx.quadraticCurveTo(-60, -55, -56, -34);
  ctx.quadraticCurveTo(-42, -45, -29, -42);
  ctx.quadraticCurveTo(-13, -32, -5, -24);
  ctx.closePath();
  const hg2 = ctx.createLinearGradient(-56, -60, -2, -24);
  hg2.addColorStop(0, '#5a5462');
  hg2.addColorStop(0.55, '#2f2a35');
  hg2.addColorStop(1, '#141118');
  ctx.fillStyle = hg2;
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 2.3;
  ctx.stroke();
  ctx.strokeStyle = rgba(glowCol, 0.55 * heat + 0.1);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-8, -36);
  ctx.lineTo(-22, -46);
  ctx.lineTo(-34, -45);
  ctx.moveTo(-38, -54);
  ctx.lineTo(-46, -48);
  ctx.stroke();
  // second horn behind
  ctx.beginPath();
  ctx.moveTo(10, -40);
  ctx.quadraticCurveTo(4, -62, -16, -68);
  ctx.quadraticCurveTo(-2, -56, 2, -36);
  ctx.closePath();
  ctx.fillStyle = '#2a2530';
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 2;
  ctx.stroke();
  // ear plate
  ctx.beginPath();
  ctx.moveTo(-10, -26);
  ctx.lineTo(-34, -34);
  ctx.lineTo(-22, -16);
  ctx.closePath();
  ctx.fillStyle = '#38323f';
  ctx.fill();
  ctx.strokeStyle = '#060508';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
}

function slagDeathFx(ctx, b, dying, fade, glowCol, hotCol) {
  ctx.save();
  // ash and smoke curling off the cooling body
  for (let i = 0; i < 9; i++) {
    const sd = i * 3.41 + 0.6;
    const sx = -40 + hash(sd) * 100;
    const rise = ((dying * 90 + hash(sd + 1.2) * 40) % 96);
    const a = Math.max(0, (1 - rise / 96) * 0.3) * fade;
    ctx.fillStyle = `rgba(90,84,96,${a})`;
    ctx.beginPath();
    ctx.ellipse(sx + Math.sin(dying * 6 + i) * 8, -66 - rise, 10 + hash(sd + 2.4) * 8, 7, 0, 0, TAU);
    ctx.fill();
  }
  glowBlob(ctx, 30, -56, 60, glowCol, Math.max(0, 0.25 * (1 - dying * 1.5)));
  ctx.restore();
}

// ------------------------------------------------------ TIDEBOUND ABBESS art

function drawAbbessTelegraphs(b, ctx, f, col, enraged) {
  const st = b.stateT;
  const tell = b.tellT || 0.6;
  const k = clamp(st / tell, 0, 1);
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.scale(f, 1);
  if (b.state === 'volley' && st < tell) {
    const tx = (b.lastPX - b.x) * f;
    const ty = b.lastPY - b.y - 24;
    ctx.strokeStyle = rgba(col, 0.12 + k * 0.32);
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 9]);
    ctx.beginPath();
    ctx.moveTo(34, -122);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ringTelegraph(ctx, tx, ty, 20 + k * 14, 6 + k * 3, k, col, 0.55);
  } else if (b.state === 'wave' && st < tell) {
    for (const dir of [-1, 1]) {
      const g = ctx.createLinearGradient(0, 0, dir * 300, 0);
      g.addColorStop(0, rgba(col, 0.28 + k * 0.25));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(dir > 0 ? 20 : -300, -5, 280, 7);
      ringTelegraph(ctx, dir * 60, -1, 50 + k * 40, 9 + k * 4, k, col, 0.45);
    }
  } else if (b.state === 'ring' && st < tell) {
    for (let i = 0; i < 7; i++) {
      const wx = clamp(b.lastPX + (i - 3) * 72, b.arena[0] + 24, b.arena[1] - 24);
      ringTelegraph(ctx, (wx - b.x) * f, -3, 24, 7, k, enraged ? '#ffb0e0' : '#ff9ab8', 0.5);
    }
  } else if (b.state === 'summon' && st < tell) {
    ringTelegraph(ctx, -86, -3, 28 + k * 10, 8, k, col, 0.6);
    ringTelegraph(ctx, 86, -3, 28 + k * 10, 8, k, col, 0.6);
  } else if (b.state === 'blink' && st < tell) {
    ringTelegraph(ctx, 0, -3, 38 + k * 26, 10 + k * 4, k, col, 0.5);
  }
  ctx.restore();
}

function paintAbbess(b, ctx) {
  const t = b.t;
  const f = b.facing || 1;
  const enraged = b.phase === 2;
  const dying = b.dead ? clamp(b.deathT / b.deathDur, 0, 1) : 0;
  const fade = b.dead ? 1 - clamp((dying - 0.55) / 0.45, 0, 1) : 1;
  const eyeK = clamp((b.eyeGlow ?? 1) * (b.state === 'dormant' ? 0.1 : 1) * (1 - clamp((dying - 0.15) / 0.4, 0, 1)), 0, 1);
  const hurt = b.hitFlash || 0;
  const colA = enraged ? '#ffb0e0' : '#8feaf5';
  const colB = enraged ? '#ff7ab8' : '#4fb7e8';
  const pulse = 0.6 + Math.sin(t * (enraged ? 3.8 : 2.4)) * 0.3;
  const riseK = b.state === 'wake' ? 1 - clamp(b.stateT / b.wakeDur, 0, 1) : 0;
  const hover = 20 + Math.sin(t * 1.8) * 5 + riseK * 18 + dying * 14;
  const blinkA = b.blinkT > 0 ? clamp(0.3 + (0.34 - b.blinkT) * 2.2, 0.3, 1) : 1;

  drawAbbessTelegraphs(b, ctx, f, colA, enraged);

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.globalCompositeOperation = 'lighter';
  const gw = ctx.createRadialGradient(0, 0, 2, 0, 0, 48);
  gw.addColorStop(0, rgba(colB, 0.3 * eyeK));
  gw.addColorStop(1, rgba(colB, 0));
  ctx.fillStyle = gw;
  ctx.beginPath();
  ctx.ellipse(0, -2, 48, 10, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(b.x - f * hurt * 5, b.y);
  ctx.rotate((b.lean || 0) * 0.12 * f - f * hurt * 0.02);
  ctx.globalAlpha = fade * blinkA;
  ctx.save();
  ctx.scale(f, 1);
  ctx.translate(0, -hover);

  abbessVeil(ctx, t, b, colA, colB, pulse, enraged);
  abbessRobe(ctx, t, b, colA, colB, pulse, enraged, dying);
  abbessTorso(ctx, t, b, colA, colB, pulse, enraged);
  abbessArms(ctx, b, t, colA, colB, pulse, enraged, eyeK);
  abbessHead(ctx, b, t, colA, colB, pulse, enraged, eyeK, dying);
  if (b.dead) abbessDeathFx(ctx, b, dying, colA, colB, pulse);

  if (!b.dead) {
    for (let i = 0; i < 3; i++) {
      const a = t * 0.9 + i * 2.094;
      const ox = Math.cos(a) * 44;
      const oy = -96 + Math.sin(a * 1.3 + i) * 34;
      glowBlob(ctx, ox, oy, 9, colA, 0.38 + 0.2 * Math.sin(t * 3 + i));
      ctx.fillStyle = '#eaffff';
      ctx.beginPath();
      ctx.ellipse(ox, oy, 2.6, 1.4, a, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.restore();
}

function abbessVeil(ctx, t, b, colA, colB, pulse, enraged) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const sw = Math.sin(t * 1.6 + i * 1.3) * 9;
    const baseY = -100 + i * 17;
    const len = 66 + i * 15;
    ctx.beginPath();
    ctx.moveTo(-16, baseY);
    ctx.quadraticCurveTo(-46 - len * 0.4, baseY - 14 + sw, -36 - len, baseY + 20 + sw * 0.6);
    ctx.quadraticCurveTo(-52 - len * 0.6, baseY + 28 + sw, -22, baseY + 16);
    ctx.closePath();
    const g = ctx.createLinearGradient(-16, baseY, -36 - len, baseY + 24);
    g.addColorStop(0, rgba(enraged ? '#5c2b52' : '#1d4258', 0.72));
    g.addColorStop(0.6, rgba(enraged ? '#3a1b38' : '#123045', 0.4));
    g.addColorStop(1, rgba(colB, 0));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = rgba(colA, 0.2 + pulse * 0.16);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-22, baseY + 4);
    ctx.quadraticCurveTo(-46 - len * 0.4, baseY - 8 + sw, -34 - len, baseY + 20 + sw * 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

function abbessRobe(ctx, t, b, colA, colB, pulse, enraged, dying) {
  ctx.save();
  const sw = Math.sin(t * 1.5) * 8;
  const sw2 = Math.sin(t * 1.9 + 1.2) * 7;
  ctx.beginPath();
  ctx.moveTo(-20, -66);
  ctx.quadraticCurveTo(-32, -34, -38 - sw * 0.4, -6);
  ctx.quadraticCurveTo(-48 + sw, 10, -34, 22);
  ctx.lineTo(-22, 12);
  ctx.lineTo(-12, 25 + sw2 * 0.3);
  ctx.lineTo(-2, 12);
  ctx.lineTo(10, 24 - sw2 * 0.3);
  ctx.lineTo(22, 10);
  ctx.lineTo(34 + sw * 0.5, 20);
  ctx.quadraticCurveTo(40, 2, 34 + sw * 0.3, -20);
  ctx.quadraticCurveTo(28, -44, 20, -66);
  ctx.closePath();
  const rg = ctx.createLinearGradient(0, -70, 0, 24);
  rg.addColorStop(0, enraged ? '#482a4c' : '#1f4658');
  rg.addColorStop(0.45, enraged ? '#2b1832' : '#102b3c');
  rg.addColorStop(0.82, enraged ? '#190f22' : '#081824');
  rg.addColorStop(1, 'rgba(6,16,24,0.25)');
  ctx.fillStyle = rg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,10,16,0.85)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // inner panel
  ctx.beginPath();
  ctx.moveTo(-8, -60);
  ctx.quadraticCurveTo(-18, -24, -20 + sw * 0.5, 12);
  ctx.lineTo(-8, 20 + sw2 * 0.3);
  ctx.lineTo(2, 8);
  ctx.quadraticCurveTo(10, -26, 8, -60);
  ctx.closePath();
  ctx.fillStyle = enraged ? 'rgba(90,48,84,0.5)' : 'rgba(44,94,112,0.45)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,10,16,0.5)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // drapery folds
  ctx.strokeStyle = 'rgba(4,10,16,0.48)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 4; i++) {
    const fx = -22 + i * 13;
    ctx.beginPath();
    ctx.moveTo(fx, -58);
    ctx.quadraticCurveTo(fx - 5 + sw * 0.3, -22, fx - 2 + sw * (i % 2 ? 0.6 : -0.4), 10 + (i % 2) * 6);
    ctx.stroke();
  }
  // glowing hem embroidery
  ctx.strokeStyle = rgba(colA, 0.4 + pulse * 0.26);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-46 + sw, 8);
  ctx.lineTo(-34, 19);
  ctx.lineTo(-22, 10);
  ctx.lineTo(-12, 21);
  ctx.lineTo(-2, 10);
  ctx.lineTo(10, 20);
  ctx.lineTo(22, 8);
  ctx.lineTo(33 + sw * 0.5, 17);
  ctx.stroke();
  // barnacle clusters
  for (const [bx, by, br] of [[-26, -28, 5], [24, -10, 4.4], [-12, -4, 3.6], [18, -38, 3.4]]) {
    for (let j = 0; j < 3; j++) {
      ctx.beginPath();
      ctx.arc(bx + (j - 1) * br * 0.9, by + (j % 2) * br * 0.7, br * (0.5 + j * 0.12), Math.PI, TAU);
      ctx.fillStyle = j % 2 ? '#c9d4cf' : '#8fa6a8';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,16,20,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  // bubbles near the hem
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const bx = -26 + i * 13 + Math.sin(t * 2 + i) * 4;
    const by = 4 - ((t * (12 + i * 4) + i * 17) % 42);
    ctx.strokeStyle = rgba(colA, 0.3 + 0.2 * Math.sin(t * 3 + i));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(bx, by, 2 + (i % 2), 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function abbessTorso(ctx, t, b, colA, colB, pulse, enraged) {
  ctx.save();
  // fitted sea-priest bodice
  ctx.beginPath();
  ctx.moveTo(-20, -66);
  ctx.quadraticCurveTo(-23, -82, -28, -98);
  ctx.quadraticCurveTo(-30, -104, -14, -109);
  ctx.lineTo(14, -109);
  ctx.quadraticCurveTo(30, -104, 28, -98);
  ctx.quadraticCurveTo(23, -82, 20, -66);
  ctx.closePath();
  const bg = ctx.createLinearGradient(-26, -108, 26, -66);
  bg.addColorStop(0, enraged ? '#5c3860' : '#2a5a70');
  bg.addColorStop(0.5, enraged ? '#382241' : '#18384c');
  bg.addColorStop(1, enraged ? '#1c1226' : '#0a1c2a');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,10,16,0.9)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // corset seams and pearl buttons
  ctx.strokeStyle = 'rgba(6,14,22,0.55)';
  ctx.lineWidth = 1.5;
  for (const fx of [-10, 0, 10]) {
    ctx.beginPath();
    ctx.moveTo(fx * 0.7, -104);
    ctx.quadraticCurveTo(fx * 1.15, -86, fx * 0.85, -68);
    ctx.stroke();
  }
  ctx.fillStyle = '#d9ecec';
  for (const [px, py] of [[-10, -93], [0, -90], [10, -93], [-11, -77], [0, -74], [11, -77]]) {
    ctx.beginPath();
    ctx.arc(px, py, 1.8, 0, TAU);
    ctx.fill();
  }
  // barnacle-encrusted collar
  ctx.beginPath();
  ctx.moveTo(-28, -100);
  ctx.quadraticCurveTo(-16, -112, 0, -110);
  ctx.quadraticCurveTo(16, -112, 28, -100);
  ctx.quadraticCurveTo(20, -94, 0, -100);
  ctx.quadraticCurveTo(-20, -94, -28, -100);
  ctx.closePath();
  ctx.fillStyle = enraged ? '#b8849e' : '#a9c2c4';
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,20,0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // rope belt with hanging charms
  ctx.strokeStyle = '#b89a6c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-22, -66);
  ctx.quadraticCurveTo(0, -60, 22, -66);
  ctx.stroke();
  ctx.strokeStyle = '#6d5636';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-22, -69);
  ctx.quadraticCurveTo(0, -63, 22, -69);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const cx = -13 + i * 13;
    const sway = Math.sin(t * 1.8 + i) * 3;
    ctx.strokeStyle = '#b89a6c';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, -63);
    ctx.lineTo(cx + sway, -48);
    ctx.stroke();
    if (i === 1) {
      ctx.beginPath();
      ctx.moveTo(cx + sway, -48);
      ctx.lineTo(cx + sway + 4, -42);
      ctx.lineTo(cx + sway, -36);
      ctx.lineTo(cx + sway - 4, -42);
      ctx.closePath();
      ctx.fillStyle = colA;
      ctx.fill();
      ctx.strokeStyle = '#0c2028';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx + sway, -42, 4, 0, TAU);
      ctx.fillStyle = i === 0 ? '#c9d4cf' : '#d9ecec';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,16,20,0.8)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function abbessArms(ctx, b, t, colA, colB, pulse, enraged, eyeK) {
  const sleeve = (sx, sy, hx, hy, wide, back) => {
    const dx = hx - sx;
    const dy = hy - sy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const mx = sx + dx * 0.55;
    const my = sy + dy * 0.55;
    ctx.beginPath();
    ctx.moveTo(sx - nx * 7, sy - ny * 7);
    ctx.quadraticCurveTo(mx - nx * wide, my - ny * wide, hx - nx * 6, hy - ny * 6);
    ctx.lineTo(hx + nx * 6, hy + ny * 6);
    ctx.quadraticCurveTo(mx + nx * wide * 0.62, my + ny * wide * 0.62, sx + nx * 7, sy + ny * 7);
    ctx.closePath();
    const g = ctx.createLinearGradient(sx, sy, hx, hy);
    g.addColorStop(0, back ? (enraged ? '#3f2646' : '#17384c') : (enraged ? '#4e2d54' : '#1e475e'));
    g.addColorStop(0.6, back ? (enraged ? '#281832' : '#0e2436') : (enraged ? '#311d3c' : '#122c40'));
    g.addColorStop(1, back ? '#081420' : '#0a1a28');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(4,10,16,0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = rgba(colA, back ? 0.25 : 0.42 + pulse * 0.2);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx - nx * 6, hy - ny * 6);
    ctx.quadraticCurveTo(hx - dx * 0.06 - nx * 2, hy - dy * 0.06 - ny * 2, hx + nx * 6, hy + ny * 6);
    ctx.stroke();
  };
  const hand = (hx, hy, open) => {
    ctx.beginPath();
    ctx.ellipse(hx, hy, 5.4, 4.4, 0.2, 0, TAU);
    const hg = ctx.createLinearGradient(hx - 5, hy - 4, hx + 5, hy + 4);
    hg.addColorStop(0, '#e2ecef');
    hg.addColorStop(1, '#7a95a4');
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = '#0a1820';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    if (open) {
      ctx.strokeStyle = '#9fb8c3';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(hx + 2, hy - 2 + i * 1.4);
        ctx.lineTo(hx + 8, hy - 3 + i * 2.4);
        ctx.stroke();
      }
    }
  };
  ctx.save();
  // ---- free hand (behind the staff arm)
  const hr = b.handRot ?? 0.18;
  const fsx = -22, fsy = -98;
  const fhx = fsx + Math.sin(hr) * 32;
  const fhy = fsy + Math.cos(hr) * 32;
  sleeve(fsx, fsy, fhx, fhy, 17, true);
  hand(fhx, fhy, hr > 0.75);
  const casting = b.state === 'volley' || b.state === 'wave' || b.state === 'ring' || b.state === 'summon' || b.state === 'enrage';
  if (hr > 0.65 && casting) {
    glowBlob(ctx, fhx + Math.sin(hr) * 6, fhy - 2, 20 + pulse * 8, colA, (0.3 + pulse * 0.28) * Math.max(0.3, eyeK));
    ctx.save();
    ctx.translate(fhx + Math.sin(hr) * 8, fhy - 2);
    ctx.rotate(t * 1.8);
    ctx.strokeStyle = rgba(colA, 0.55 + pulse * 0.3);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, TAU);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
      ctx.lineTo(Math.cos(a + 0.6) * 13, Math.sin(a + 0.6) * 13);
    }
    ctx.stroke();
    ctx.restore();
  }
  // ---- staff arm (in front)
  const sr = b.staffArm ?? 0.22;
  const ssx = 22, ssy = -98;
  const shx = ssx + Math.sin(sr) * 34;
  const shy = ssy + Math.cos(sr) * 34;
  sleeve(ssx, ssy, shx, shy, 16, false);
  // rune trident staff, pivoting at the hand
  ctx.save();
  ctx.translate(shx, shy);
  ctx.rotate(b.staffRot ?? 0.05);
  // driftwood shaft
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#081018';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(0, -112);
  ctx.stroke();
  ctx.strokeStyle = '#584a52';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(0, -112);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(210,230,240,0.3)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-1.4, 38);
  ctx.lineTo(-1.4, -106);
  ctx.stroke();
  // bands and barnacles on the shaft
  for (const by of [-42, -86]) {
    ctx.fillStyle = '#c9a36a';
    ctx.fillRect(-4.6, by, 9.2, 4);
    ctx.strokeStyle = '#3a2a14';
    ctx.lineWidth = 1;
    ctx.strokeRect(-4.6, by, 9.2, 4);
  }
  for (const [bx, by, br] of [[-4, -22, 3.4], [4, -16, 2.8], [-3, -100, 3]]) {
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, TAU);
    ctx.fillStyle = '#9fb5b6';
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,16,20,0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // ribbons tied below the head
  for (let i = 0; i < 2; i++) {
    const sw = Math.sin(t * 2.6 + i * 1.5) * 6;
    ctx.beginPath();
    ctx.moveTo(-2 + i * 4, -104);
    ctx.quadraticCurveTo(-14 - i * 8 + sw, -88, -24 - i * 6 + sw * 1.3, -70 + i * 8);
    ctx.strokeStyle = rgba(i ? colA : colB, 0.65);
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  // trident head
  const hot = Math.max(0.25, eyeK) * (0.75 + pulse * 0.5);
  ctx.lineCap = 'round';
  const prong = (ex, ey, cx, cy) => {
    ctx.beginPath();
    ctx.moveTo(0, -108);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.strokeStyle = '#081018';
    ctx.lineWidth = 8.5;
    ctx.stroke();
    ctx.strokeStyle = enraged ? '#e0b6cc' : '#c3d5e0';
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.strokeStyle = rgba(colA, 0.6);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  };
  prong(0, -154, 0, -136);
  prong(-22, -144, -22, -126);
  prong(22, -144, 22, -126);
  // coral crossguard
  ctx.beginPath();
  ctx.moveTo(-16, -122);
  ctx.quadraticCurveTo(0, -116, 16, -122);
  ctx.quadraticCurveTo(4, -112, 0, -110);
  ctx.quadraticCurveTo(-4, -112, -16, -122);
  ctx.closePath();
  ctx.fillStyle = '#e6d9c0';
  ctx.fill();
  ctx.strokeStyle = '#2b1e14';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // glowing pearl in the trident's heart
  glowBlob(ctx, 0, -128, 26 + pulse * 14, colA, 0.5 * hot + 0.2);
  ctx.beginPath();
  ctx.arc(0, -128, 6.2, 0, TAU);
  const pg = ctx.createRadialGradient(-2, -130, 1, 0, -128, 7);
  pg.addColorStop(0, '#ffffff');
  pg.addColorStop(0.5, colA);
  pg.addColorStop(1, colB);
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.strokeStyle = '#07202c';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // charging sigils around the pearl
  if (casting && b.state !== 'blink') {
    ctx.save();
    ctx.translate(0, -128);
    ctx.rotate(-t * 2.2);
    ctx.strokeStyle = rgba('#eaffff', 0.4 + pulse * 0.4);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 12 + pulse * 3, 0.3, Math.PI * 1.25);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  hand(shx, shy, false);
  ctx.restore();
}

function abbessHead(ctx, b, t, colA, colB, pulse, enraged, eyeK, dying) {
  ctx.save();
  ctx.translate(0, -128);
  ctx.rotate((b.headTilt || 0) * 0.6 + Math.sin(t * 1.3) * 0.02);
  // ---- outer cowl (behind the face)
  ctx.beginPath();
  ctx.moveTo(-24, 24);
  ctx.quadraticCurveTo(-32, 0, -30, -24);
  ctx.quadraticCurveTo(-24, -44, 0, -50);
  ctx.quadraticCurveTo(24, -44, 30, -24);
  ctx.quadraticCurveTo(32, 0, 24, 24);
  ctx.lineTo(14, 16);
  ctx.lineTo(-14, 16);
  ctx.closePath();
  const cg = ctx.createLinearGradient(-28, -46, 26, 24);
  cg.addColorStop(0, enraged ? '#4a2a52' : '#1f4a5e');
  cg.addColorStop(0.5, enraged ? '#2c1834' : '#102c3e');
  cg.addColorStop(1, enraged ? '#170e20' : '#081824');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,10,16,0.92)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // dark inner hood
  ctx.beginPath();
  ctx.ellipse(1, -2, 17, 20, 0, 0, TAU);
  ctx.fillStyle = 'rgba(3,9,14,0.94)';
  ctx.fill();
  // ---- pale drowned face
  ctx.beginPath();
  ctx.moveTo(-13, -12);
  ctx.quadraticCurveTo(-16, 2, -10, 14);
  ctx.quadraticCurveTo(-5, 22, 0, 23);
  ctx.quadraticCurveTo(5, 22, 10, 14);
  ctx.quadraticCurveTo(16, 2, 13, -12);
  ctx.quadraticCurveTo(0, -20, -13, -12);
  ctx.closePath();
  const fg = ctx.createLinearGradient(-12, -16, 12, 20);
  fg.addColorStop(0, enraged ? '#f0dae6' : '#e6eff1');
  fg.addColorStop(0.55, enraged ? '#b598b6' : '#a3bac4');
  fg.addColorStop(1, enraged ? '#64506e' : '#566f7e');
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.strokeStyle = '#0b1a22';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // cheek shadow and brow
  ctx.strokeStyle = 'rgba(14,30,40,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-11, -3);
  ctx.quadraticCurveTo(-7, 4, -8, 10);
  ctx.moveTo(11, -3);
  ctx.quadraticCurveTo(7, 4, 8, 10);
  ctx.stroke();
  // eyes: dark hollows with sea-fire
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * 5.6, -3);
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.4, 3.2, s * 0.12, 0, TAU);
    ctx.fillStyle = 'rgba(5,12,18,0.9)';
    ctx.fill();
    if (eyeK > 0.03) {
      const a = eyeK * (0.7 + 0.3 * Math.sin(t * 3 + s));
      glowBlob(ctx, 0, 0, 12, colA, 0.55 * a);
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.6, 1.7, 0, 0, TAU);
      ctx.fillStyle = enraged ? '#fff0f8' : '#eaffff';
      ctx.globalAlpha = clamp(0.25 + a * 0.75, 0, 1);
      ctx.fill();
      ctx.fillStyle = '#0a1820';
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.8, 1.5, 0, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(10,24,34,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-3.4, 0.5);
      ctx.lineTo(3.4, 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }
  // nose and lips
  ctx.strokeStyle = 'rgba(22,40,52,0.5)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, -1);
  ctx.lineTo(-1.4, 6);
  ctx.lineTo(0.8, 7);
  ctx.stroke();
  ctx.strokeStyle = enraged ? '#7d3f62' : '#3d596a';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3.6, 12.2);
  ctx.quadraticCurveTo(0, 11.2, 3.6, 12.2);
  ctx.stroke();
  // wet hair strands framing the face
  ctx.strokeStyle = 'rgba(8,26,38,0.8)';
  ctx.lineWidth = 1.8;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 13, -9);
    ctx.quadraticCurveTo(s * 17, 4, s * 12, 17);
    ctx.moveTo(s * 9, -13);
    ctx.quadraticCurveTo(s * 13, -2, s * 10, 9);
    ctx.stroke();
  }
  // translucent sea-veil across the lower face
  ctx.beginPath();
  ctx.moveTo(-13, 2);
  ctx.quadraticCurveTo(0, 6, 13, 2);
  ctx.lineTo(11, 16);
  ctx.quadraticCurveTo(0, 21, -11, 16);
  ctx.closePath();
  ctx.fillStyle = rgba(colA, 0.16 + pulse * 0.06);
  ctx.fill();
  ctx.strokeStyle = rgba(colA, 0.4);
  ctx.lineWidth = 1;
  ctx.stroke();
  // small barnacles along the jaw
  for (const [bx, by, br] of [[-11, 12, 2.6], [10, 13, 2.2], [-8, 19, 2]]) {
    ctx.beginPath();
    ctx.arc(bx, by, br, Math.PI, TAU);
    ctx.fillStyle = '#c9d4cf';
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,16,20,0.7)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  // ---- front rim of the cowl over the forehead
  ctx.beginPath();
  ctx.moveTo(-27, 22);
  ctx.quadraticCurveTo(-34, -4, -30, -26);
  ctx.quadraticCurveTo(-22, -46, 0, -52);
  ctx.quadraticCurveTo(22, -46, 30, -26);
  ctx.quadraticCurveTo(34, -4, 27, 22);
  ctx.lineTo(20, 14);
  ctx.quadraticCurveTo(20, -8, 16, -18);
  ctx.quadraticCurveTo(8, -26, 0, -26);
  ctx.quadraticCurveTo(-8, -26, -16, -18);
  ctx.quadraticCurveTo(-20, -8, -20, 14);
  ctx.closePath();
  const rimG = ctx.createLinearGradient(-28, -48, 26, 20);
  rimG.addColorStop(0, enraged ? '#6a3e6e' : '#2c6078');
  rimG.addColorStop(0.5, enraged ? '#40254a' : '#1b4258');
  rimG.addColorStop(1, enraged ? '#1e1228' : '#0b2233');
  ctx.fillStyle = rimG;
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,10,16,0.92)';
  ctx.lineWidth = 2.3;
  ctx.stroke();
  ctx.strokeStyle = rgba(colA, 0.35 + pulse * 0.2);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-26, 14);
  ctx.quadraticCurveTo(-31, -8, -27, -27);
  ctx.quadraticCurveTo(-19, -43, 0, -48);
  ctx.stroke();
  // barnacle clusters on the cowl
  for (const [bx, by, br] of [[-24, -20, 3.6], [25, -14, 3.2], [22, -32, 2.6], [-21, -36, 2.4]]) {
    for (let j = 0; j < 2; j++) {
      ctx.beginPath();
      ctx.arc(bx + j * br * 0.9, by + (j % 2) * br * 0.6, br * 0.62, Math.PI, TAU);
      ctx.fillStyle = j % 2 ? '#d6e0da' : '#9bb1b2';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,16,20,0.75)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  // pearl drops hanging at the temples
  for (const s of [-1, 1]) {
    const sw = Math.sin(t * 1.8 + s) * 1.4;
    ctx.strokeStyle = '#c9a36a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(s * 28, -14);
    ctx.lineTo(s * 29 + sw, 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 29 + sw, 6, 3.2, 0, TAU);
    const pg = ctx.createRadialGradient(s * 29 + sw - 1, 5, 0.5, s * 29 + sw, 6, 3.4);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.6, colA);
    pg.addColorStop(1, colB);
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,20,28,0.8)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // ---- coral-bone crown tiara
  const spires = [
    { bx: -22, by: -40, tx: -34, ty: -68, w: 8, br: 1 },
    { bx: -12, by: -48, tx: -18, ty: -84, w: 9, br: 2 },
    { bx: 0, by: -52, tx: 0, ty: -96, w: 11, br: 3 },
    { bx: 12, by: -48, tx: 18, ty: -84, w: 9, br: 2 },
    { bx: 22, by: -40, tx: 34, ty: -68, w: 8, br: 1 },
  ];
  spires.forEach((sp, i) => {
    const fall = clamp((dying - 0.1 - i * 0.02) / 0.5, 0, 1);
    const tx = sp.tx + (sp.tx < 0 ? -1 : 1) * fall * 24;
    const ty = sp.ty + fall * fall * 150;
    ctx.save();
    if (fall > 0) {
      ctx.translate((sp.bx + tx) / 2, ty);
      ctx.rotate(fall * (i - 2) * 0.5);
      ctx.translate(-(sp.bx + tx) / 2, -ty);
    }
    const midX = (sp.bx + tx) / 2;
    const midY = (sp.by + ty) / 2;
    ctx.beginPath();
    ctx.moveTo(sp.bx - sp.w / 2, sp.by + 4);
    ctx.quadraticCurveTo(midX - sp.w * 0.9, midY, tx, ty);
    ctx.quadraticCurveTo(midX + sp.w * 0.9, midY, sp.bx + sp.w / 2, sp.by + 4);
    ctx.closePath();
    const cg2 = ctx.createLinearGradient(sp.bx, sp.by, tx, ty);
    cg2.addColorStop(0, '#f1e8d6');
    cg2.addColorStop(0.5, enraged ? '#e2b4cf' : '#c9d9d8');
    cg2.addColorStop(1, enraged ? '#a86490' : '#7498a8');
    ctx.fillStyle = cg2;
    ctx.fill();
    ctx.strokeStyle = '#1c2630';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    // little coral branches
    for (let j = 0; j < sp.br; j++) {
      const side = j % 2 ? 1 : -1;
      const by2 = sp.by + (ty - sp.by) * (0.42 + j * 0.2);
      ctx.beginPath();
      ctx.moveTo(sp.bx + (tx - sp.bx) * (0.42 + j * 0.2), by2 + 4);
      ctx.lineTo(sp.bx + (tx - sp.bx) * (0.42 + j * 0.2) + side * (9 - j * 2), by2 - 8);
      ctx.strokeStyle = '#1c2630';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = enraged ? '#e6b8d0' : '#d3e0dd';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    // tip pearl
    ctx.beginPath();
    ctx.arc(tx, ty + 1, 2.6, 0, TAU);
    ctx.fillStyle = '#f4ffff';
    ctx.fill();
    ctx.strokeStyle = '#1c2630';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  });
  // glowing brow jewel at the crown base
  glowBlob(ctx, 0, -50, 18 + pulse * 8, colA, 0.34 + 0.25 * eyeK);
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(4.6, -50);
  ctx.lineTo(0, -44);
  ctx.lineTo(-4.6, -50);
  ctx.closePath();
  ctx.fillStyle = enraged ? '#ffe0f0' : '#eaffff';
  ctx.fill();
  ctx.strokeStyle = '#0a2028';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
}

function abbessDeathFx(ctx, b, dying, colA, colB, pulse) {
  ctx.save();
  // the sea takes back its seer: foam, bubbles and rising motes of light
  const k = clamp(b.deathT / b.deathDur, 0, 1);
  glowBlob(ctx, 0, -110, 70 + k * 70, colA, Math.max(0, 0.34 * (1 - k)));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    const sd = i * 2.77 + 0.8;
    const px = (hash(sd) - 0.5) * 100;
    const startY = -30 - hash(sd + 1.3) * 120;
    const rise = k * (70 + hash(sd + 2.1) * 90);
    const a = Math.max(0, 1 - k) * (0.3 + hash(sd + 3.3) * 0.4);
    ctx.fillStyle = rgba(i % 2 ? colA : '#eaffff', a);
    ctx.beginPath();
    ctx.arc(px + Math.sin(k * 8 + i) * 10, startY - rise, 1.6 + hash(sd + 4.1) * 2.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 8; i++) {
    const sd = i * 3.31 + 1.4;
    const px = -40 + hash(sd) * 80 + Math.sin(k * 7 + i) * 8;
    const py = -20 - k * (40 + hash(sd + 1.9) * 80);
    ctx.strokeStyle = rgba(colA, Math.max(0, 0.55 * (1 - k * 0.9)));
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(px, py, 2.2 + hash(sd + 2.2) * 3.4, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

