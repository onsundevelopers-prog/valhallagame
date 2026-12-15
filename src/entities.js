// Enemies, projectiles and pickups.

import { aabb, clamp, sign, rand, pick, TAU, rgba, hash } from './core.js';
import { moveEntity, groundCheck, boxOf, hasLineOfSight } from './world.js';
import { drawDraugr, drawWolf, drawWisp, drawRootling, drawBrine, drawEmber } from './actors.js';
import { Audio } from './audio.js';
import { diffOf, enemyHp, enemyCooldown } from './difficulty.js';

const STATS = {
  draugr: { hp: 34, w: 24, h: 42, speed: 46, touch: 1, name: 'Draugr' },
  wolf: { hp: 26, w: 40, h: 34, speed: 74, touch: 1, name: 'Hrímwulf' },
  wisp: { hp: 20, w: 26, h: 34, speed: 34, touch: 1, name: 'Vættr' },
  rootling: { hp: 16, w: 22, h: 20, speed: 96, touch: 1, name: 'Rootling' },
  brine: { hp: 24, w: 38, h: 30, speed: 38, touch: 1, name: 'Brine-Spitter' },
  ember: { hp: 18, w: 30, h: 26, speed: 118, touch: 1, name: 'Cinderwing' },
};

export class Enemy {
  constructor(type, x, y) {
    const s = STATS[type] || STATS.draugr;
    this.type = type;
    this.name = s.name;
    this.x = x;
    this.y = y;
    this.w = s.w;
    this.h = s.h;
    this.vx = 0;
    this.vy = 0;
    this.hp = s.hp;
    this.maxHp = s.hp;
    this.speed = s.speed;
    this.touch = s.touch;
    this.facing = -1;
    this.state = 'idle';
    this.stateT = 0;
    this.t = rand(0, 10);
    this.flash = 0;
    this.dead = false;
    this.deathT = 0;
    this.grounded = false;
    this.homeX = x;
    this.homeY = y;
    this.aggro = false;
    this.atkCd = rand(0.4, 1.4);
    this.atkP = 0;
    this.walkPhase = 0;
    this.seed = Math.random() * 10;
    this.contactHurt = 0;
    this.spawnT = 0.45;
    this.alertT = 0;
    this.onGround = true;
    this.tellK = 1;
    this.cdK = 1;
    this.aggroK = 1;
    this._scaled = false;
    this.showHp = 0;
    this.diving = false;
  }

  update(dt, game) {
    if (!this._scaled) {
      this._scaled = true;
      const d = diffOf(game);
      this.maxHp = enemyHp(this.maxHp, game);
      this.hp = this.maxHp;
      this.speed *= d.enemySpeed;
      this.tellK = d.enemyTell;
      this.cdK = d.enemyCd;
      this.aggroK = d.enemyAggro;
    }
    this.t += dt;
    this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt * 5);
    this.showHp = Math.max(0, this.showHp - dt);
    if (this.spawnT > 0) {
      this.spawnT -= dt;
      if (this.type === 'ember') {
        this.y += Math.sin(this.t * 8) * 0.4;
        return;
      }
      this.vy += 1400 * dt;
      const r = moveEntity(this, dt, game.room, game.blockers());
      this.onGround = r.grounded || groundCheck(this, game.room, game.blockers());
      return;
    }
    if (this.dead) {
      this.deathT += dt;
      this.vy += 1400 * dt;
      moveEntity(this, dt, game.room, game.blockers());
      return;
    }
    const p = game.player;
    const dx = p.x - this.x;
    const dy = p.y - this.y;
    const distX = Math.abs(dx);
    const distY = Math.abs(dy);
    this.facing = dx > 0 ? 1 : -1;

    if (!this.aggro && distX < 300 * this.aggroK && distY < 160 && !p.dead) {
      this.aggro = true;
      this.state = 'alert';
      this.stateT = 0;
      this.alertT = 0.35;
    }

    if (this.type === 'ember') {
      this.updateEmber(dt, game, p, dx, dy);
      return;
    }
    if (this.type === 'wisp') this.updateWisp(dt, game, p, dx, dy);
    else if (this.type === 'wolf') this.updateWolf(dt, game, p, distX, distY);
    else if (this.type === 'brine') this.updateBrine(dt, game, p, distX, distY);
    else this.updateDraugr(dt, game, p, distX, distY);

    this.vy = Math.min(this.vy + 1700 * dt, 900);
    const r = moveEntity(this, dt, game.room, game.blockers());
    this.onGround = r.grounded || (this.grounded && this.vy >= 0);
    this.grounded = r.grounded;
    if (r.grounded) this.vy = 0;

    // contact damage
    if (this.type !== 'wisp' && this.state !== 'dead') {
      const pb = boxOf(p);
      if (aabb(pb, boxOf(this)) && p.iframes <= 0) {
        // only damage while the player is standing on the same level, so a jump is a safe pass
        p.hurt(this.touch, this.x, game);
      }
    }
  }

  updateDraugr(dt, game, p, distX, distY) {
    const speed = this.speed;
    if (this.state === 'alert') {
      this.alertT -= dt;
      this.vx = 0;
      if (this.alertT <= 0) {
        this.state = 'chase';
        this.stateT = 0;
      }
      return;
    }
    if (this.state === 'chase') {
      if (distX > 40) {
        this.vx = this.facing * speed;
      } else {
        this.vx = 0;
        if (this.atkCd <= 0) {
          this.state = 'windup';
          this.stateT = 0;
          this.vx = 0;
          this.atkP = 0;
        }
      }
      // do not walk off ledges
      if (this.onGround) {
        const probeX = this.x + this.facing * (this.w / 2 + 8);
        const probe = { x: probeX - 6, y: this.y + 4, w: 12, h: 40 };
        let solidBelow = false;
        for (const r of game.room.solids) {
          if (aabb(probe, r)) {
            solidBelow = true;
            break;
          }
        }
        if (!solidBelow) this.vx = 0;
      }
      this.walkPhase += Math.abs(this.vx) * dt * 0.12;
    } else if (this.state === 'windup') {
      this.vx = 0;
      if (this.stateT > 0.42 * this.tellK) {
        this.state = 'attack';
        this.stateT = 0;
        this.atkP = 0;
        this.didHit = false;
        Audio.play('swing');
      }
    } else if (this.state === 'attack') {
      this.atkP = clamp(this.stateT / 0.45, 0, 1);
      this.vx = this.facing * 40;
      if (this.stateT > 0.14 && this.stateT < 0.28 && !this.didHit) {
        const reach = 46;
        const box = {
          x: this.facing > 0 ? this.x + 6 : this.x - reach - 6,
          y: this.y - 44, w: reach, h: 44,
        };
        if (aabb(box, boxOf(p))) {
          p.hurt(this.touch, this.x, game);
          this.didHit = true;
        }
      }
      if (this.stateT > 0.5) {
        this.state = 'recover';
        this.stateT = 0;
        this.atkCd = rand(0.5, 1.0) * this.cdK;
      }
    } else if (this.state === 'recover') {
      this.vx = 0;
      if (this.stateT > 0.35) {
        this.state = 'chase';
        this.stateT = 0;
      }
    } else {
      // idle patrol
      this.vx = Math.sin(this.t * 0.7) * 16;
      this.walkPhase += dt * 3;
      if (distX < 240) this.state = 'chase';
    }
    this.atkCd = Math.max(0, this.atkCd - dt);
  }

  updateWolf(dt, game, p, distX, distY) {
    if (this.state === 'alert') {
      this.alertT -= dt;
      this.vx = 0;
      if (this.alertT <= 0) this.state = this.aggro ? 'chase' : 'idle';
      return;
    }
    if (this.state === 'chase') {
      this.vx = this.facing * this.speed;
      this.walkPhase += Math.abs(this.vx) * dt * 0.16;
      if (this.onGround) {
        const probe = { x: this.x + this.facing * (this.w / 2 + 10) - 8, y: this.y + 4, w: 16, h: 44 };
        let below = false;
        for (const r of game.room.solids) if (aabb(probe, r)) { below = true; break; }
        if (!below) this.vx = 0;
      }
      if (this.atkCd <= 0 && distX < 190 * this.aggroK && distY < 70) {
        this.state = 'windup';
        this.stateT = 0;
      }
    } else if (this.state === 'windup') {
      this.vx = 0;
      if (this.stateT > 0.42 * this.tellK) {
        this.state = 'lunge';
        this.stateT = 0;
        this.vx = this.facing * 460;
        this.vy = -180;
        this.didHit = false;
        Audio.play('swing');
      }
    } else if (this.state === 'lunge') {
      if (!this.didHit && this.stateT > 0.05 && aabb(boxOf(p), boxOf(this))) {
        p.hurt(this.touch, this.x, game);
        this.didHit = true;
      }
      if (this.stateT > 0.3) {
        this.state = 'recover';
        this.stateT = 0;
        this.vx = 0;
        this.atkCd = rand(0.9, 1.5) * this.cdK;
      }
    } else if (this.state === 'recover') {
      this.vx *= 0.9;
      if (this.stateT > 0.45) {
        this.state = 'chase';
        this.stateT = 0;
      }
    } else {
      this.vx = Math.sin(this.t * 0.5) * 20;
      this.walkPhase += dt * 2;
    }
    this.atkCd = Math.max(0, this.atkCd - dt);
  }

  updateWisp(dt, game, p, dx, dy) {
    if (this.state === 'alert') {
      this.alertT -= dt;
      this.vx *= 0.82;
      this.vy *= 0.82;
      if (this.alertT <= 0) {
        this.state = 'idle';
        this.stateT = 0;
      }
      return;
    }
    const targetY = this.homeY - 60 + Math.sin(this.t * 1.6) * 14;
    this.vx = clamp(dx * 0.6, -this.speed, this.speed) * (this.aggro ? 1 : 0.3);
    this.vy = clamp((targetY - this.y) * 2.2, -90, 90);
    if (this.state === 'windup') {
      this.vx *= 0.2;
      if (this.stateT > 0.55 * this.tellK) {
        const speed = 240;
        const ang = Math.atan2(p.y - 18 - (this.y - 18), p.x - this.x);
        game.projectiles.push(new Projectile(this.x, this.y - 18, Math.cos(ang) * speed, Math.sin(ang) * speed, 'rune', 1));
        this.state = 'idle';
        this.stateT = 0;
        this.atkCd = rand(1.6, 2.6) * this.cdK;
        Audio.play('blip');
      }
    } else if (this.aggro && this.atkCd <= 0 && Math.hypot(dx, dy) < 460 * this.aggroK) {
      this.state = 'windup';
      this.stateT = 0;
      this.vx = 0;
    }
    this.atkCd = Math.max(0, this.atkCd - dt);
  }

  hurt(dmg, dir, game) {
    if (this.dead) return;
    this.hp -= dmg;
    this.flash = 1;
    this.showHp = 2.4;
    this.vx = dir * (this.type === 'brine' ? 60 : this.type === 'ember' ? 150 : 120);
    if (this.type !== 'ember') this.vy = -60;
    this.aggro = true;
    if (this.hp <= 0) {
      this.dead = true;
      this.deathT = 0;
      this.state = 'dead';
      this.vy = this.type === 'ember' ? 40 : this.vy;
      Audio.play(this.type === 'wisp' ? 'barrier' : 'hit');
      game.onEnemyKilled(this);
    } else {
      this.state = this.type === 'wisp' ? 'idle' : this.type === 'ember' ? 'recover' : 'recover';
      this.stateT = 0;
      this.atkCd = 0.5 * this.cdK;
    }
  }

  // Brine-Spitter: a slow armoured tide-crab that lobs biting salt spittle.
  updateBrine(dt, game, p, distX, distY) {
    if (this.state === 'alert') {
      this.alertT -= dt;
      this.vx = 0;
      if (this.alertT <= 0) { this.state = 'chase'; this.stateT = 0; }
      return;
    }
    if (this.state === 'windup') {
      this.vx = 0;
      if (this.stateT > 0.62 * this.tellK) {
        this.state = 'attack';
        this.stateT = 0;
        this.didHit = false;
        const dir = this.facing;
        const vx = dir * 250;
        const tFlight = 0.85;
        const vy = (p.y - 16 - (this.y - 22) - 0.5 * 480 * tFlight * tFlight) / tFlight;
        game.projectiles.push(new Projectile(this.x + dir * 22, this.y - 22, vx, vy, 'bubble', 1, {
          gravity: 480, radius: 8, life: 3.2, color: '#8fe9ff',
        }));
        Audio.play('blip');
      }
      return;
    }
    if (this.state === 'attack') {
      this.vx *= 0.85;
      if (this.stateT > 0.28) { this.state = 'chase'; this.stateT = 0; }
      return;
    }
    if (this.state === 'recover') {
      this.vx = 0;
      if (this.stateT > 0.32) { this.state = 'chase'; this.stateT = 0; }
      return;
    }
    if (this.state === 'chase') {
      if (distX > 210) this.vx = this.facing * this.speed;
      else this.vx = 0;
      // never scuttle off a ledge
      if (this.onGround && this.vx !== 0) {
        const probe = { x: this.x + this.facing * (this.w / 2 + 9) - 7, y: this.y + 4, w: 14, h: 42 };
        let below = false;
        for (const r of game.room.solids) if (aabb(probe, r)) { below = true; break; }
        if (!below) this.vx = 0;
      }
      this.walkPhase += Math.abs(this.vx) * dt * 0.2;
      if (this.atkCd <= 0 && distX < 360 * this.aggroK && distY < 160) {
        this.state = 'windup';
        this.stateT = 0;
        this.vx = 0;
      }
    } else {
      this.vx = 0;
      this.walkPhase += dt * 1.2;
    }
    this.atkCd = Math.max(0, this.atkCd - dt);
  }

  // Cinderwing: a hovering forge-bat that folds its wings and dives.
  updateEmber(dt, game, p, dx, dy) {
    const room = game.room;
    this.atkCd = Math.max(0, this.atkCd - dt);
    if (this.spawnT <= 0 && this.dead) {
      this.deathT += dt;
      this.vy += 700 * dt;
      this.y = Math.min(room.h + 60, this.y + this.vy * dt);
      this.x += this.vx * dt;
      this.vx *= 0.96;
      return;
    }
    if (this.state === 'alert') {
      this.alertT -= dt;
      if (this.alertT <= 0) { this.state = 'hover'; this.stateT = 0; }
      return;
    }
    const hoverY = this.homeY - 30 + Math.sin(this.t * 2.6 + this.seed) * 12;
    if (this.state === 'windup') {
      this.vx *= 0.8;
      this.vy *= 0.8;
      if (this.stateT > 0.46 * this.tellK) {
        this.state = 'lunge';
        this.stateT = 0;
        const ang = Math.atan2(p.y - 20 - this.y, p.x - this.x);
        const sp = 300 * diffOf(game).enemySpeed;
        this.vx = Math.cos(ang) * sp;
        this.vy = Math.sin(ang) * sp;
        this.didHit = false;
        Audio.play('swing');
      }
    } else if (this.state === 'lunge') {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.walkPhase = (this.walkPhase || 0) + dt * 6;
      if (!this.didHit && !p.dead && aabb(boxOf(p), boxOf(this))) {
        p.hurt(this.touch, this.x, game);
        this.didHit = true;
      }
      if (this.stateT > 0.34) {
        this.state = 'recover';
        this.stateT = 0;
        this.atkCd = rand(1.5, 2.3) * this.cdK;
      }
    } else if (this.state === 'recover') {
      this.vx *= 0.9;
      this.vy *= 0.9;
      if (this.stateT > 0.55) { this.state = 'hover'; this.stateT = 0; }
    } else {
      // hover and circle toward the player, keeping a little height
      const wantX = p.x - this.facing * 70;
      const wantY = (this.aggro && !p.dead ? Math.min(hoverY, p.y - 70) : hoverY);
      const tx = this.aggro ? wantX : this.homeX;
      const ty = this.aggro ? Math.max(70, Math.min(room.h - 60, wantY)) : hoverY;
      this.vx = clamp((tx - this.x) * 2.0, -this.speed, this.speed);
      this.vy = clamp((ty - this.y) * 2.4, -this.speed, this.speed);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.walkPhase = (this.walkPhase || 0) + dt * 4;
      if (this.aggro && !p.dead && this.atkCd <= 0 && Math.hypot(dx, dy) < 330 * this.aggroK && this.stateT > 0.3) {
        this.state = 'windup';
        this.stateT = 0;
      }
    }
    // keep flyers inside the room
    this.x = clamp(this.x, 44, room.w - 44);
    this.y = clamp(this.y, 54, room.h - 40);
  }

  draw(ctx) {
    if (this.spawnT > 0) {
      // rising from the ground
      ctx.save();
      ctx.globalAlpha = 1 - this.spawnT / 0.45;
      ctx.translate(0, this.spawnT * 30);
      this.drawSelf(ctx);
      ctx.restore();
      return;
    }
    this.drawSelf(ctx);
    if (this.showHp > 0 && !this.dead && this.hp < this.maxHp) {
      const w = Math.max(26, this.w);
      const x = this.x - w / 2;
      const y = this.y - (this.type === 'ember' ? 0 : this.h) - 14;
      const a = clamp(this.showHp / 0.5, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(5,8,12,0.78)';
      ctx.fillRect(x - 1, y - 1, w + 2, 5);
      ctx.fillStyle = this.type === 'brine' ? '#7fe6f2' : this.type === 'ember' ? '#ffb066' : '#e88a7a';
      ctx.fillRect(x, y, w * clamp(this.hp / this.maxHp, 0, 1), 3);
      ctx.restore();
    }
  }

  drawSelf(ctx) {
    const o = {
      x: this.x, y: this.y, facing: this.facing, t: this.t, state: this.state,
      atkP: this.atkP, walkPhase: this.walkPhase, flash: this.flash,
      deathT: this.dead ? this.deathT : 0, seed: this.seed,
    };
    if (this.type === 'wolf') drawWolf(ctx, o);
    else if (this.type === 'wisp') drawWisp(ctx, o);
    else if (this.type === 'rootling') drawRootling(ctx, o);
    else if (this.type === 'brine') drawBrine(ctx, o);
    else if (this.type === 'ember') drawEmber(ctx, o);
    else drawDraugr(ctx, o);
  }
}

export class Projectile {
  constructor(x, y, vx, vy, kind = 'rune', dmg = 1, opts = {}) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.kind = kind;
    this.dmg = dmg;
    this.life = opts.life ?? 4;
    this.t = 0;
    this.dead = false;
    this.gravity = opts.gravity ?? 0;
    this.radius = opts.radius ?? 7;
    this.hostile = opts.hostile ?? true;
    this.color = opts.color ?? (kind === 'venom' ? '#a6ff7a' : kind === 'ember' ? '#ff9a55' : '#8fe6ff');
    this.spin = opts.spin ?? 0;
    this.attack = opts.attack ?? null;
  }

  update(dt, game) {
    this.t += dt;
    this.life -= dt;
    if (this.life <= 0) {
      this.dead = true;
      return;
    }
    this.vy += this.gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // terrain collision
    const box = { x: this.x - this.radius, y: this.y - this.radius, w: this.radius * 2, h: this.radius * 2 };
    for (const r of game.room.solids) {
      if (r.kind === 'ledge') continue;
      if (aabb(box, r)) {
        this.dead = true;
        if (this.kind === 'venom') game.spawnPool(this.x, this.y);
        return;
      }
    }
    if (this.x < 0 || this.x > game.room.w || this.y > game.room.h + 40) this.dead = true;
    if (this.hostile) {
      const pb = boxOf(game.player);
      if (aabb(box, pb)) {
        game.player.hurt(this.dmg, this.x, game);
        this.dead = true;
      }
    }
  }

  draw(ctx) {
    if (this.dead && this.kind !== 'venom') return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(this.x, this.y, 1, this.x, this.y, this.radius * 3.4);
    g.addColorStop(0, rgba(this.color, 0.95));
    g.addColorStop(0.35, rgba(this.color, 0.35));
    g.addColorStop(1, rgba(this.color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(this.x - this.radius * 4, this.y - this.radius * 4, this.radius * 8, this.radius * 8);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.ellipse(this.x, this.y, this.radius * 0.62, this.radius * 0.9, Math.atan2(this.vy, this.vx) + this.spin, 0, TAU);
    ctx.fill();
    if (this.kind === 'rock') {
      ctx.fillStyle = '#5a4a40';
      ctx.strokeStyle = '#1a1512';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

