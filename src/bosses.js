// Two set-piece bosses: the Cairn Warden and Hrímnir, the Winter That Wakes.

import { clamp, lerp, sign, rand, TAU, rgba, hash, mixHex, smoothShape } from './core.js';
import { boxOf, moveEntity, groundCheck } from './world.js';
import { Projectile, Enemy } from './entities.js';
import { Audio } from './audio.js';

export class Boss {
  constructor(type, x, y, arena) {
    this.type = type;
    this.x = x;
    this.y = y;
    this.homeX = x;
    this.arena = arena || [x - 400, x + 400];
    this.t = 0;
    this.state = 'dormant';
    this.stateT = 0;
    this.phase = 1;
    this.dead = false;
    this.deathT = 0;
    this.flash = 0;
    this.awake = false;
    this.attackCd = 1.2;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1;
    this.nextAttack = null;
    this.attackP = 0;
    this.hitDone = false;
    this.shakeT = 0;
    this.introT = 0;
    this.armSwing = 0;
    this.armLift = 0;
    this.bodyLean = 0;
    this.mouth = 0;
    this.eyeGlow = 0;
    this.summonCd = 6;
    this.hitFlash = 0;
    if (type === 'cairn') {
      this.hpMax = 330;
      this.name = 'The Cairn Warden';
      this.subtitle = 'Keeper of a grave that was never filled';
      this.w = 96;
      this.h = 150;
    } else {
      this.hpMax = 520;
      this.name = 'Hrímnir';
      this.subtitle = 'The Winter That Wakes';
      this.w = 150;
      this.h = 210;
    }
    this.hp = this.hpMax;
  }

  get barPct() {
    return clamp(this.hp / this.hpMax, 0, 1);
  }

  box() {
    return { x: this.x - this.w / 2, y: this.y - this.h, w: this.w, h: this.h };
  }

  weakBox() {
    if (this.type === 'cairn') return { x: this.x - 52, y: this.y - 200, w: 104, h: 190 };
    return { x: this.x - 70, y: this.y - 150, w: 140, h: 150 };
  }

  update(dt, game) {
    this.t += dt;
    this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt * 4);
    this.shakeT = Math.max(0, this.shakeT - dt * 4);
    const p = game.player;
    const dx = p.x - this.x;
    const dy = p.y - this.y;

    if (this.state === 'dormant') {
      if (Math.abs(dx) < 520 || p.x > this.arena[0]) {
        this.state = 'wake';
        this.stateT = 0;
        this.awake = true;
        game.startBossFight(this);
        Audio.play('bossRoar');
        game.shake(10);
      }
      return;
    }
    if (this.state === 'wake') {
      this.eyeGlow = clamp(this.stateT * 2, 0, 1);
      this.mouth = Math.sin(this.stateT * 3) * 0.5 + 0.5;
      if (this.stateT > 1.6) {
        this.state = 'idle';
        this.stateT = 0;
        this.attackCd = 0.8;
      }
      return;
    }
    if (this.dead) {
      this.deathT += dt;
      this.vy += 1600 * dt;
      if (this.y < game.room.h + 250) this.y += this.vy * dt;
      return;
    }

    if (this.introT > 0) {
      this.introT -= dt;
      return;
    }

    this.facing = dx > 0 ? 1 : -1;

    if (this.hp < this.hpMax * 0.5 && this.phase === 1) {
      this.phase = 2;
      this.state = 'enrage';
      this.stateT = 0;
      Audio.play('bossRoar');
      game.shake(12);
      game.flashScreen(0.5, '#ff9a7a');
      return;
    }

    if (this.state === 'enrage') {
      if (this.stateT > 1.1) {
        this.state = 'idle';
        this.stateT = 0;
        this.attackCd = 0.4;
      }
      return;
    }

    const dist = Math.abs(dx);

    if (this.state === 'idle') {
      this.bodyLean = lerp(this.bodyLean, 0, dt * 6);
      this.armLift = lerp(this.armLift, 0, dt * 6);
      this.armSwing = lerp(this.armSwing, 0, dt * 6);
      this.mouth = lerp(this.mouth, 0.15, dt * 3);
      this.attackCd -= dt;
      if (this.type === 'cairn') {
        if (dist > 190) {
          this.vx = this.facing * 46;
          this.walkP = (this.walkP || 0) + dt * 6;
        } else {
          this.vx = 0;
        }
        if (this.onGround !== false) {
          const wasY = this.y;
          this.vy += 2100 * dt;
          const r = moveEntity(this, dt, game.room, game.gates);
          this.grounded = r.grounded;
          if (r.grounded) this.vy = 0;
        }
        if (this.x < this.arena[0] + 70) this.x = this.arena[0] + 70;
        if (this.x > this.arena[1] - 70) this.x = this.arena[1] - 70;
      } else {
        this.x = lerp(this.x, this.homeX + Math.sin(this.t * 0.5) * 30, dt * 1.5);
        this.y = this.homeY || this.y;
      }
      if (this.attackCd <= 0) this.chooseAttack(dist, game);
    } else {
      this.runAttack(dt, game, dist);
    }
    this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
  }

  chooseAttack(dist, game) {
    this.stateT = 0;
    this.hitDone = false;
    if (this.type === 'cairn') {
      const options = [];
      if (dist < 230) options.push('slam', 'sweep');
      if (dist > 140) options.push('rocks');
      if (this.phase === 2) options.push('rupture', 'slam');
      const pick = options[(Math.random() * options.length) | 0];
      this.state = pick;
      this.attackName = pick;
      if (pick === 'rocks') this.rockCount = 0;
      if (pick === 'rupture') this.ruptureCount = 0;
      if (pick === 'slam') Audio.play('swingHeavy');
    } else {
      const options = ['sweep', 'spit', 'debris'];
      if (this.phase >= 2) options.push('summon', 'burst');
      const pick = options[(Math.random() * options.length) | 0];
      this.state = pick;
      this.attackName = pick;
    }
    this.stateT = 0;
  }

  runAttack(dt, game, dist) {
    const p = game.player;
    const st = this.stateT;
    if (this.type === 'cairn') {
      if (this.state === 'slam') {
        this.armLift = clamp(st / 0.65, 0, 1);
        this.bodyLean = -this.armLift * 0.2;
        if (st > 0.72 && !this.hitDone) {
          this.hitDone = true;
          this.slamImpact(game);
        }
        if (st > 1.15) this.endAttack(0.75);
      } else if (this.state === 'sweep') {
        const w = clamp(st / 0.5, 0, 1);
        this.armSwing = w < 1 ? -w * 2 : -2 + (st - 0.5) * 9;
        if (st > 0.55 && st < 0.72 && !this.hitDone) {
          const box = {
            x: this.facing > 0 ? this.x + 10 : this.x - 190,
            y: this.y - 100, w: 180, h: 100,
          };
          if (boxOf(p).x < box.x + box.w && boxOf(p).x + boxOf(p).w > box.x && boxOf(p).y < box.y + box.h && boxOf(p).y + boxOf(p).h > box.y) {
            p.hurt(2, this.x, game);
            this.hitDone = true;
          }
          game.shake(4);
        }
        if (st > 0.95) this.endAttack(0.7);
      } else if (this.state === 'rocks') {
        this.armLift = clamp(st / 0.5, 0, 1) * 0.7;
        if (st > 0.35 && this.rockCount < 3 && st > 0.35 + this.rockCount * 0.26) {
          this.rockCount++;
          const ang = Math.atan2(p.y - 30 - (this.y - 110), p.x - this.x) + rand(-0.12, 0.12);
          const sp = 380 + Math.random() * 90;
          game.projectiles.push(
            new Projectile(this.x + this.facing * 40, this.y - 108, Math.cos(ang) * sp, Math.sin(ang) * sp - 90, 'rock', 1, {
              gravity: 620, radius: 9, life: 3.4,
            })
          );
          Audio.play('swing');
        }
        if (st > 1.4) this.endAttack(0.6);
      } else if (this.state === 'rupture') {
        this.bodyLean = 0.2;
        if (st > 0.35 && this.ruptureCount < 6 && st > 0.35 + this.ruptureCount * 0.14) {
          const dir = this.facing;
          const sx = this.x + dir * (70 + this.ruptureCount * 62);
          game.rupture(sx, this.y, 2);
          this.ruptureCount++;
          this.shakeT = 1;
        }
        if (st > 1.5) this.endAttack(0.8);
      }
    } else {
      if (this.state === 'sweep') {
        const w = clamp(st / 0.7, 0, 1);
        this.armSwing = lerp(-0.6, 2.4, w);
        this.bodyLean = lerp(0, -0.15, w);
        if (st > 0.75 && st < 0.95 && !this.hitDone) {
          const box = {
            x: this.facing > 0 ? this.x - 30 : this.x - 520,
            y: this.y - 60, w: 520, h: 66,
          };
          const pb = boxOf(p);
          if (pb.x < box.x + box.w && pb.x + pb.w > box.x && pb.y + pb.h > box.y && pb.y < box.y + box.h) {
            p.hurt(2, this.x, game);
            this.hitDone = true;
          }
          game.shake(6);
        }
        if (st > 1.15) this.endAttack(0.85);
      } else if (this.state === 'spit') {
        this.mouth = clamp(st / 0.4, 0, 1);
        if (st > 0.55 && !this.hitDone) {
          for (let i = 0; i < 3; i++) {
            const ang = Math.atan2(p.y - 20 - (this.y - 120), p.x - this.x) + (i - 1) * 0.16;
            const sp = 330;
            game.projectiles.push(
              new Projectile(this.x + this.facing * 60, this.y - 120, Math.cos(ang) * sp, Math.sin(ang) * sp, 'venom', 1, {
                gravity: 420, radius: 8, life: 3, color: '#a6ff7a',
              })
            );
          }
          Audio.play('blip');
          this.hitDone = true;
        }
        if (st > 1.2) {
          this.mouth = 0;
          this.endAttack(0.9);
        }
      } else if (this.state === 'debris') {
        if (!this.hitDone) {
          this.shakeT = 1;
          for (let i = 0; i < 5; i++) {
            const x = p.x + (i - 2) * 70 + rand(-20, 20);
            game.debris(x, 24, 1.2 + i * 0.15, this.y);
          }
          Audio.play('bossRoar');
          this.hitDone = true;
        }
        if (st > 1.8) this.endAttack(0.8);
      } else if (this.state === 'summon') {
        this.mouth = 1;
        if (!this.hitDone) {
          for (let i = 0; i < 2; i++) {
            const ex = this.x - this.facing * (120 + i * 90);
            game.spawnEnemy('rootling', ex, this.y + 40);
          }
          Audio.play('bossRoar');
          this.hitDone = true;
        }
        if (st > 1.2) this.endAttack(1.2);
      } else if (this.state === 'burst') {
        if (!this.hitDone) {
          this.shakeT = 1;
          for (let i = 0; i < 7; i++) {
            game.rupture(p.x + (i - 3) * 74, this.y, 2, 0.15 * Math.abs(i - 3));
          }
          Audio.play('slam');
          this.hitDone = true;
        }
        if (st > 1.3) this.endAttack(1.0);
      }
    }
  }

  endAttack(cd) {
    this.state = 'idle';
    this.stateT = 0;
    this.attackCd = cd;
    this.armLift = 0;
    this.armSwing = 0;
    this.hitDone = false;
    this.mouth = 0;
  }

  slamImpact(game) {
    game.shake(11);
    game.slamFx(this.x, this.y);
    Audio.play('slam');
    for (const dir of [-1, 1]) {
      game.projectiles.push(
        new Projectile(this.x + dir * 60, this.y - 18, dir * 430, 0, 'shock', 2, {
          radius: 14, life: 1.5, color: '#ffc48a', hostile: true, attack: 'wave',
        })
      );
    }
    const pb = boxOf(game.player);
    const box = { x: this.x - 90, y: this.y - 40, w: 180, h: 44 };
    if (pb.x < box.x + box.w && pb.x + pb.w > box.x && pb.y + pb.h > box.y && pb.y < box.y + box.h) {
      game.player.hurt(2, this.x, game);
    }
  }

  hurt(dmg, dir, game) {
    if (this.dead || this.state === 'dormant' || this.state === 'wake') return;
    this.hp -= dmg;
    this.flash = 1;
    this.hitFlash = 1;
    this.shakeT = 0.6;
    Audio.play(this.type === 'cairn' ? 'hitStone' : 'hit');
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(game);
    }
  }

  die(game) {
    if (this.dead) return;
    this.dead = true;
    this.deathT = 0;
    this.vy = -100;
    Audio.play('bossRoar');
    game.onBossDefeated(this);
  }

  draw(ctx) {
    if (this.dead && this.deathT > 3.2) return;
    ctx.save();
    if (this.flash > 0.02 && !this.dead) {
      ctx.filter = `brightness(${1 + this.flash * 1.15}) saturate(${1 - this.flash * 0.35})`;
    }
    if (this.type === 'cairn') this.drawCairn(ctx);
    else this.drawHrimnir(ctx);
    ctx.restore();
  }

  drawCairn(ctx) {
    const t = this.t;
    const x = this.x;
    const y = this.y;
    const breathe = Math.sin(t * 1.5) * 2;
    const dying = this.dead ? clamp(this.deathT / 2.4, 0, 1) : 0;
    const seed = 11.3;

    const boulder = (cx, cy, w, h, sd, lit = 1) => {
      const pts = [];
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const rx = (w / 2) * (0.82 + hash(sd + i * 1.7) * 0.34);
        const ry = (h / 2) * (0.82 + hash(sd + i * 2.9) * 0.34);
        pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
      }
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      const g = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
      g.addColorStop(0, mixHex('#66727f', '#b9c8d4', 0.22 * lit));
      g.addColorStop(0.4, '#3e4652');
      g.addColorStop(1, '#12161c');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#080a0e';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.3, cy + h * 0.12);
      ctx.lineTo(cx - w * 0.05, cy - h * 0.3);
      ctx.lineTo(cx + w * 0.22, cy + h * 0.05);
      ctx.strokeStyle = 'rgba(10,13,17,0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(w, h) * 0.42, Math.PI * 1.05, Math.PI * 1.65);
      ctx.strokeStyle = 'rgba(190,220,240,0.16)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      for (let c = 0; c < 2; c++) {
        let px = cx + (hash(sd + c * 5.1) - 0.5) * w * 0.5;
        let py = cy - h * 0.3;
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let s = 0; s < 3; s++) {
          px += (hash(sd + c * 9 + s) - 0.5) * 12;
          py += h * 0.22;
          ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(6,8,11,0.5)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    };

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 1 - dying * 0.92;
    if (dying > 0) ctx.rotate(dying * 0.22);

    const walk = this.state === 'idle' && this.walkP ? Math.sin(this.walkP) * 3.5 : 0;
    for (const s of [-1, 1]) {
      const lx = s * 24 + walk * s;
      const lg = ctx.createLinearGradient(lx, -70, lx, 0);
      lg.addColorStop(0, '#5d6875');
      lg.addColorStop(1, '#1a1f26');
      ctx.beginPath();
      ctx.moveTo(lx - 21, 2);
      ctx.lineTo(lx - 15, -30);
      ctx.lineTo(lx - 18, -62);
      ctx.lineTo(lx + 15, -64);
      ctx.lineTo(lx + 19, -26);
      ctx.lineTo(lx + 22, 2);
      ctx.closePath();
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.strokeStyle = '#070a0d';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(lx, -40, 15, 9, 0, 0, TAU);
      ctx.fillStyle = '#3c4552';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,10,13,0.8)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(lx - 6, -56);
      ctx.lineTo(lx + 2, -44);
      ctx.lineTo(lx - 3, -30);
      ctx.strokeStyle = rgba('#6fe4ff', 0.25 + Math.sin(t * 2 + s) * 0.1);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    boulder(0, -68, 84, 44, seed);
    boulder(-2, -100, 96, 50, seed + 4.2);
    boulder(3, -132 + breathe * 0.3, 88, 46, seed + 8.4);
    boulder(-1, -162 + breathe, 74, 42, seed + 12.6);

    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * 52, -158);
      ctx.rotate(s * (s > 0 ? 0.22 : 0.32));
      boulder(0, 0, 62, 46, seed + (s > 0 ? 20 : 30));
      ctx.restore();
    }

    const pulse = 0.65 + Math.sin(t * 2.6) * 0.35;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const hg = ctx.createRadialGradient(0, -124, 3, 0, -124, 74);
    hg.addColorStop(0, rgba('#9fe8ff', 0.5 * pulse));
    hg.addColorStop(0.35, rgba('#4fd2e8', 0.16));
    hg.addColorStop(1, rgba('#4fd2e8', 0));
    ctx.fillStyle = hg;
    ctx.fillRect(-80, -200, 160, 160);
    ctx.restore();
    ctx.save();
    ctx.translate(0, -124);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + t * 0.35;
      const r = i % 2 ? 9 : 19;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = rgba('#c8f8ff', 0.8);
    ctx.fill();
    ctx.strokeStyle = '#f0ffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(0, -188 + breathe * 1.2);
    ctx.beginPath();
    ctx.moveTo(-24, 8);
    ctx.lineTo(-22, -12);
    ctx.quadraticCurveTo(-18, -28, 0, -30);
    ctx.quadraticCurveTo(19, -28, 22, -12);
    ctx.lineTo(24, 8);
    ctx.quadraticCurveTo(0, 22, -24, 8);
    ctx.closePath();
    const hg2 = ctx.createLinearGradient(0, -30, 0, 22);
    hg2.addColorStop(0, '#8d99a6');
    hg2.addColorStop(0.5, '#525c69');
    hg2.addColorStop(1, '#232a32');
    ctx.fillStyle = hg2;
    ctx.fill();
    ctx.strokeStyle = '#070a0d';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-18, 4);
    ctx.quadraticCurveTo(0, 12, 18, 4);
    ctx.strokeStyle = 'rgba(8,10,13,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const eg = ctx.createRadialGradient(0, -12, 1, 0, -12, 34);
    eg.addColorStop(0, rgba('#bff6ff', 0.95 * (0.4 + this.eyeGlow * 0.6)));
    eg.addColorStop(0.35, rgba('#6fe4ff', 0.3));
    eg.addColorStop(1, rgba('#6fe4ff', 0));
    ctx.fillStyle = eg;
    ctx.fillRect(-36, -46, 72, 72);
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(0, -12, 7.5, 5.5, 0, 0, TAU);
    ctx.fillStyle = '#e6ffff';
    ctx.fill();
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 20, -18);
      ctx.lineTo(s * 34, -40);
      ctx.lineTo(s * 40, -34);
      ctx.lineTo(s * 26, -14);
      ctx.closePath();
      ctx.fillStyle = '#3f4854';
      ctx.fill();
      ctx.strokeStyle = '#070a0d';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();

    const lift = this.armLift;
    const swing = this.armSwing;
    const drawArm = (side) => {
      ctx.save();
      ctx.translate(side * 66, -150);
      let rot = side > 0 ? 0.15 - swing * 0.7 : -0.1 + swing * 0.3;
      if (this.state === 'slam' && side > 0) rot = -1.7 + lift * 2.5;
      if (this.state === 'sweep') rot = -1.2 + swing * 0.9;
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-16, -6);
      ctx.lineTo(16, -8);
      ctx.lineTo(20, 52);
      ctx.lineTo(-18, 54);
      ctx.closePath();
      const ag = ctx.createLinearGradient(-16, 0, 20, 54);
      ag.addColorStop(0, '#75818e');
      ag.addColorStop(0.5, '#454e5a');
      ag.addColorStop(1, '#1b2027');
      ctx.fillStyle = ag;
      ctx.fill();
      ctx.strokeStyle = '#070a0d';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1, 66, 18, 0, TAU);
      const fg = ctx.createRadialGradient(-5, 58, 3, 1, 66, 20);
      fg.addColorStop(0, '#8a97a4');
      fg.addColorStop(1, '#2b333c');
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.strokeStyle = '#070a0d';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      if (side > 0) {
        ctx.save();
        ctx.translate(2, 78);
        ctx.scale(1.22, 1.22);
        ctx.fillStyle = '#3a2c20';
        ctx.fillRect(-4, -4, 8, 46);
        ctx.strokeStyle = '#120c08';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-4, -4, 8, 46);
        ctx.beginPath();
        ctx.moveTo(-30, 40);
        ctx.lineTo(30, 40);
        ctx.lineTo(24, 74);
        ctx.lineTo(-24, 74);
        ctx.closePath();
        const mg = ctx.createLinearGradient(-30, 40, 30, 74);
        mg.addColorStop(0, '#9aa6b2');
        mg.addColorStop(0.5, '#5b6672');
        mg.addColorStop(1, '#242b33');
        ctx.fillStyle = mg;
        ctx.fill();
        ctx.strokeStyle = '#070a0d';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.strokeStyle = rgba('#6fe4ff', 0.45 + Math.sin(t * 3) * 0.2);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-14, 54);
        ctx.lineTo(14, 54);
        ctx.moveTo(0, 46);
        ctx.lineTo(0, 64);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    };
    drawArm(-1);
    drawArm(1);

    for (let i = 0; i < 7; i++) {
      const bx = -46 + hash(seed + i * 3.1) * 92;
      const by = -170 + hash(seed + i * 7.7) * 120;
      ctx.beginPath();
      ctx.ellipse(bx, by, 5 + hash(i) * 7, 2.5 + hash(i * 2) * 3, hash(i) * 3, 0, TAU);
      ctx.fillStyle = 'rgba(110,140,120,0.22)';
      ctx.fill();
    }

    if (this.dead) {
      for (let i = 0; i < 16; i++) {
        const a = hash(i * 4.1) * TAU;
        const r = dying * (50 + hash(i * 7.7) * 120);
        ctx.fillStyle = rgba('#8a97a4', 1 - dying);
        ctx.fillRect(Math.cos(a) * r, -140 + Math.sin(a) * r + dying * 90, 7, 6);
      }
    }
    ctx.restore();
  }

  drawHrimnir(ctx) {
    const t = this.t;
    const breathe = Math.sin(t * 1.1) * 4;
    const dying = this.dead ? clamp(this.deathT / 3, 0, 1) : 0;
    const f = this.facing || -1;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.globalAlpha = 1 - dying;
    ctx.translate(0, dying * 96);

    ctx.save();
    ctx.strokeStyle = '#2a1a2c';
    ctx.lineCap = 'round';
    for (let i = 0; i < 13; i++) {
      const bx = -170 + i * 28;
      const sway = Math.sin(t * 0.8 + i) * 9;
      ctx.lineWidth = 5 + (i % 3) * 5;
      ctx.beginPath();
      ctx.moveTo(bx, 14);
      ctx.bezierCurveTo(bx + sway, -40, bx - 24 + sway, -86, bx + sway * 1.6, -126 - (i % 4) * 20);
      ctx.stroke();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(-190, 14);
    ctx.quadraticCurveTo(-210, -52, -140, -96);
    ctx.quadraticCurveTo(0, -128, 140, -96);
    ctx.quadraticCurveTo(210, -52, 190, 14);
    ctx.closePath();
    const bg = ctx.createLinearGradient(0, -132, 0, 14);
    bg.addColorStop(0, '#3a2440');
    bg.addColorStop(0.55, '#231428');
    bg.addColorStop(1, '#0c070f');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = '#08050a';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const maw = this.mouth;
    ctx.save();
    ctx.translate(10, -148 + breathe);
    ctx.scale(f, 1);

    const skullPath = () => {
      ctx.beginPath();
      ctx.moveTo(-118, 26);
      ctx.quadraticCurveTo(-142, -40, -70, -86);
      ctx.quadraticCurveTo(14, -126, 78, -82);
      ctx.quadraticCurveTo(120, -54, 152, -8);
      ctx.lineTo(126, 22);
      ctx.quadraticCurveTo(40, 34, -118, 26);
      ctx.closePath();
    };

    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#07040a';
    ctx.translate(0, 8);
    skullPath();
    ctx.scale(1.08, 1.12);
    ctx.fill();
    ctx.restore();

    skullPath();
    const hg = ctx.createLinearGradient(-90, -120, 120, 34);
    hg.addColorStop(0, '#9a6a84');
    hg.addColorStop(0.35, '#6b4462');
    hg.addColorStop(0.72, '#3d2640');
    hg.addColorStop(1, '#1c101f');
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = '#07040a';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-112, 14);
    ctx.quadraticCurveTo(-136, -38, -68, -82);
    ctx.quadraticCurveTo(14, -122, 78, -78);
    ctx.quadraticCurveTo(120, -50, 148, -6);
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(215,238,255,0.3)';
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 5; i++) {
      const y0 = -70 + i * 18;
      ctx.beginPath();
      ctx.moveTo(-100 + i * 10, y0);
      ctx.bezierCurveTo(-40 + i * 8, y0 - 12, 20 + i * 6, y0 + 10, 96 + i * 6, y0 - 4);
      ctx.strokeStyle = 'rgba(28,14,30,0.55)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    const eyeY = -52;
    for (let i = 0; i < 6; i++) {
      const ex = -78 + i * 30 + hash(i * 7.3) * 6;
      const sz = 3 + hash(i * 3.7) * 4;
      const open = 0.35 + hash(i * 2.3) * 0.3 + Math.sin(t * 1.8 + i * 1.7) * 0.2 + this.eyeGlow * 0.4;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, sz + 3, sz * 0.9 + 2, 0, 0, TAU);
      ctx.fillStyle = 'rgba(10,6,12,0.75)';
      ctx.fill();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(ex, eyeY, 1, ex, eyeY, 24);
      g.addColorStop(0, `rgba(190,250,255,${0.75 * open})`);
      g.addColorStop(0.35, `rgba(120,225,255,${0.22 * open})`);
      g.addColorStop(1, 'rgba(90,200,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(ex - 26, eyeY - 26, 52, 52);
      ctx.restore();
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, sz, sz * 0.5, 0, 0, TAU);
      ctx.fillStyle = 'rgba(226,255,255,0.95)';
      ctx.fill();
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-92, 26);
    ctx.quadraticCurveTo(-20, -8, 118, 10);
    ctx.quadraticCurveTo(140, 52, 60, 68);
    ctx.quadraticCurveTo(-30, 76, -92, 26);
    ctx.closePath();
    ctx.fillStyle = '#09050b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,3,8,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    const throat = ctx.createRadialGradient(6, 30, 4, 6, 34, 96);
    throat.addColorStop(0, `rgba(170,250,255,${0.5 + maw * 0.3})`);
    throat.addColorStop(0.45, 'rgba(90,200,240,0.22)');
    throat.addColorStop(1, 'rgba(40,120,170,0)');
    ctx.fillStyle = throat;
    ctx.fillRect(-100, -10, 250, 90);
    ctx.restore();
    ctx.restore();

    ctx.fillStyle = '#d3c1a6';
    for (let i = 0; i < 9; i++) {
      const tx = -78 + i * 26 + hash(i * 5.1) * 5;
      const th = 9 + hash(i + 9) * 20;
      const w = 8 + hash(i * 2.9) * 8;
      ctx.beginPath();
      ctx.moveTo(tx, 16);
      ctx.lineTo(tx + w * 0.5, 16 + th);
      ctx.lineTo(tx + w, 16);
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.translate(-10, 66);
    ctx.rotate(maw * 0.3);
    ctx.beginPath();
    ctx.moveTo(-104, -4);
    ctx.quadraticCurveTo(-40, 34, 128, 2);
    ctx.quadraticCurveTo(96, 52, 6, 54);
    ctx.quadraticCurveTo(-70, 50, -104, -4);
    ctx.closePath();
    const jg = ctx.createLinearGradient(-80, 0, 110, 46);
    jg.addColorStop(0, '#5a3a54');
    jg.addColorStop(0.6, '#33203a');
    jg.addColorStop(1, '#150c18');
    ctx.fillStyle = jg;
    ctx.fill();
    ctx.strokeStyle = '#07040a';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = '#b9a78d';
    for (let i = 0; i < 8; i++) {
      const tx = -74 + i * 24 + hash(i * 3.3) * 6;
      const th = 6 + hash(i + 4) * 12;
      const w = 6 + hash(i * 1.7) * 6;
      ctx.beginPath();
      ctx.moveTo(tx, -2);
      ctx.lineTo(tx + w * 0.5, -2 - th);
      ctx.lineTo(tx + w, -2);
      ctx.closePath();
      ctx.fill();
    }
    const mg = ctx.createRadialGradient(10, 20, 2, 10, 20, 80);
    mg.addColorStop(0, `rgba(150,250,255,${0.25 + maw * 0.25})`);
    mg.addColorStop(1, 'rgba(120,220,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = mg;
    ctx.fillRect(-80, -60, 200, 120);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();

    ctx.strokeStyle = '#40263c';
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const bx = -60 + i * 34;
      const sway = Math.sin(t * 0.9 + i * 1.3) * 4;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(bx, -96);
      ctx.bezierCurveTo(bx - 12 + sway, -140, bx + 26 + sway, -168, bx + 2 + sway, -206);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx + 2, -152);
      ctx.lineTo(bx - 26 + sway, -172);
      ctx.stroke();
    }
    ctx.restore(); // skull

    const swing = this.armSwing;
    for (let i = 0; i < 2; i++) {
      const dir = i === 0 ? -1 : 1;
      const ang = (i === 0 ? -0.35 : 0.45) + swing * (i === 0 ? 0.4 : 0.9) + Math.sin(t * 0.7 + i) * 0.05;
      ctx.save();
      ctx.translate(dir * 128, -66);
      ctx.rotate(dir * ang);
      ctx.strokeStyle = '#2f1c2c';
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(dir * 40, 90, dir * 18, 178);
      ctx.stroke();
      ctx.strokeStyle = '#5a3550';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(dir * 40, 90, dir * 18, 178);
      ctx.stroke();
      ctx.strokeStyle = '#2b1a2a';
      ctx.lineWidth = 7;
      for (let c = 0; c < 3; c++) {
        ctx.beginPath();
        ctx.moveTo(dir * 18, 176);
        ctx.lineTo(dir * (8 + c * 14), 210);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse2 = 0.55 + Math.sin(t * 2.4) * 0.35;
    const g2 = ctx.createRadialGradient(0, -110, 4, 0, -110, 140);
    g2.addColorStop(0, `rgba(140,240,255,${0.2 * pulse2})`);
    g2.addColorStop(0.5, 'rgba(120,200,255,0.05)');
    g2.addColorStop(1, 'rgba(120,200,255,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(-150, -250, 300, 270);
    ctx.restore();

    ctx.restore();
  }
}
