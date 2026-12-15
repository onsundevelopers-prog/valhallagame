// Living world: travelling NPCs with daily schedules and ambient wildlife.
// Both react to the player and to the passage of the in-world day.

import { TAU, clamp, lerp, hash, rgba, text } from './core.js';
import { INDOOR_ROOMS } from './rooms.js';

const EDGE = '#090b0e';

function limb(ctx, ax, ay, bx, by, w0, w1, fill) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.beginPath();
  ctx.moveTo(ax + nx * w0, ay + ny * w0);
  ctx.lineTo(bx + nx * w1, by + ny * w1);
  ctx.arc(bx, by, w1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.lineTo(ax - nx * w0, ay - ny * w0);
  ctx.arc(ax, ay, w0, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.1;
  ctx.stroke();
}

export class Traveller {
  constructor(def) {
    this.id = def.id;
    this.name = def.name;
    this.kind = def.kind || 'pilgrim';
    this.lines = def.lines || { day: ['...'], night: ['...'] };
    this.palette = def.palette || (this.kind === 'skald'
      ? ['#7a3a2e', '#2c1312', '#f0c27a']
      : this.kind === 'shade'
        ? ['#486b83', '#172633', '#a8efff']
        : ['#5a5340', '#201c14', '#d8c692']);
    this.x = def.x;
    this.y = def.y;
    this.homeX = def.x;
    this.dayRange = def.range || [def.x - 70, def.x + 70];
    this.nightRange = def.nightRange || this.dayRange;
    this.speed = def.speed || 26;
    this.facing = 1;
    this.t = hash(def.x * 0.37 + def.y) * 10;
    this.state = 'idle';
    this.stateT = 0;
    this.pauseT = 1.5 + hash(def.x) * 2;
    this.targetX = def.x;
    this.walkPhase = 0;
    this.greetCd = 0;
    this.greeting = 0;
    this.near = false;
  }

  scheduleRange(game) {
    return game.isNight() ? this.nightRange : this.dayRange;
  }

  update(dt, game) {
    this.t += dt;
    this.stateT += dt;
    this.greetCd = Math.max(0, this.greetCd - dt);
    this.greeting = Math.max(0, this.greeting - dt);
    const [min, max] = this.scheduleRange(game);
    this.x = clamp(this.x, min, max);
    if (this.targetX < min || this.targetX > max) this.targetX = clamp(this.targetX, min, max);

    const p = game.player;
    const dx = p.x - this.x;
    const dy = p.y - this.y;
    const near = Math.abs(dx) < 86 && Math.abs(dy) < 64 && !p.dead;
    this.near = near;

    if (near) {
      // Turn toward the player and stop to listen. Greet once per approach.
      if (Math.abs(dx) > 6) this.facing = dx > 0 ? 1 : -1;
      if (!this._wasNear && this.greetCd <= 0) {
        this.greetCd = 6;
        this.greeting = 1.6;
        this.targetX = this.x;
        this.pauseT = Math.max(this.pauseT, 1.8);
      }
    } else {
      // Daily schedule: walk a leg of the patrol, then stop and ponder.
      if (this.pauseT > 0) {
        this.pauseT -= dt;
        this.state = this.kind === 'shade' ? 'ponder' : 'idle';
      } else {
        const tx = this.targetX;
        const d = tx - this.x;
        if (Math.abs(d) < 4) {
          this.state = 'ponder';
          this.stateT = 0;
          this.pauseT = 1.8 + hash(this.t * 0.71 + this.x) * 3.2;
          const a = this.dayRange;
          const b = this.nightRange;
          const lo = game.isNight() ? b[0] : a[0];
          const hi = game.isNight() ? b[1] : a[1];
          this.targetX = lerp(lo, hi, 0.12 + hash(this.x * 0.13 + this.t) * 0.76);
        } else {
          this.facing = d > 0 ? 1 : -1;
          const speed = this.kind === 'shade' ? this.speed * 0.8 : this.speed;
          this.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
          this.state = 'walk';
          this.walkPhase += dt * (5.2 + speed * 0.045);
        }
      }
    }
    this._wasNear = near;
  }

  dialogue(game) {
    const night = game.isNight();
    const pool = (night ? this.lines.night : this.lines.day) || this.lines.day;
    return pool;
  }

  draw(ctx, game) {
    const near = this.near;
    const [c1, c2, glow] = this.palette;
    const bob = Math.sin(this.t * 1.9) * 0.9;
    const walking = this.state === 'walk';
    const swing = walking ? Math.sin(this.walkPhase) : 0;
    const gest = this.greeting > 0 ? Math.sin((1.6 - this.greeting) * 9) * 0.14 : 0;
    const float = this.kind === 'shade' ? Math.sin(this.t * 1.5) * 3 - 3 : 0;

    // ground shadow
    ctx.save();
    ctx.globalAlpha = this.kind === 'shade' ? 0.2 : 0.34;
    ctx.fillStyle = '#030507';
    ctx.beginPath();
    ctx.ellipse(this.x, this.y - 1, 16, 4.5, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(this.x, this.y + float);
    if (this.kind === 'shade') ctx.globalAlpha = 0.78 + Math.sin(this.t * 1.7) * 0.08;
    ctx.scale(this.facing, 1);
    ctx.translate(0, bob);

    // An untalked traveller has a small pale rune above the hood.
    if (game && !game.study.talked.includes(this.id)) {
      const pulse = 0.55 + Math.sin(this.t * 3) * 0.25;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, -66, 1, 0, -66, 16);
      g.addColorStop(0, rgba(glow, 0.55 * pulse));
      g.addColorStop(1, rgba(glow, 0));
      ctx.fillStyle = g;
      ctx.fillRect(-18, -84, 36, 36);
      ctx.restore();
      ctx.save();
      ctx.translate(0, -8 - Math.sin(this.t * 2.2) * 1.4);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = rgba(glow, 0.75 * pulse);
      ctx.fillRect(-2.6 + 0, -2.6, 5.2, 5.2);
      ctx.restore();
    }

    // Cloak tail / silhouette behind the body
    ctx.beginPath();
    ctx.moveTo(-7, -36);
    ctx.quadraticCurveTo(-15, -24, -14 - Math.sin(this.t * 2.1) * 2, -5);
    ctx.quadraticCurveTo(-4, -2, 8, -5);
    ctx.quadraticCurveTo(11, -22, 7, -36);
    ctx.closePath();
    const cg = ctx.createLinearGradient(0, -40, 0, -2);
    cg.addColorStop(0, c1);
    cg.addColorStop(1, c2);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // legs / boots
    const stride = 4;
    limb(ctx, -3, -15, -3 - swing * stride, -1, 3.4, 2.6, c2);
    limb(ctx, 3, -15, 3 + swing * stride, -1, 3.4, 2.6, '#2a2119');
    ctx.fillStyle = '#1b130d';
    ctx.fillRect(-7 - swing * stride, -3, 8, 3.2);
    ctx.fillRect(-1 + swing * stride, -3, 8, 3.2);

    // walking staff or lantern pole
    const armSwing = walking ? -swing * 0.3 : gest;
    if (this.kind !== 'shade') {
      ctx.save();
      ctx.translate(8, -25);
      ctx.rotate(0.04 + armSwing * 0.4);
      ctx.strokeStyle = '#241a12';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(0, -28);
      ctx.stroke();
      if (this.kind === 'skald' || this.kind === 'pilgrim') {
        // a small hanging lantern gives each traveller a moving pool of light
        const lx = 1 + Math.sin(this.t * 2.6) * 0.8;
        ctx.strokeStyle = '#1b140e';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, -28);
        ctx.lineTo(lx, -23);
        ctx.stroke();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const lg = ctx.createRadialGradient(lx, -19, 1, lx, -19, 34);
        lg.addColorStop(0, rgba(glow, 0.42));
        lg.addColorStop(0.4, rgba(glow, 0.12));
        lg.addColorStop(1, rgba(glow, 0));
        ctx.fillStyle = lg;
        ctx.fillRect(lx - 36, -55, 72, 72);
        ctx.restore();
        ctx.fillStyle = '#ffe6a8';
        ctx.fillRect(lx - 2.2, -22, 4.4, 6);
        ctx.strokeStyle = '#2a1c10';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx - 3, -23, 6, 8);
      }
      ctx.restore();
    }

    // torso, mantle
    ctx.beginPath();
    ctx.moveTo(-8, -37);
    ctx.quadraticCurveTo(-10, -25, -7, -13);
    ctx.lineTo(8, -13);
    ctx.quadraticCurveTo(11, -26, 8, -37);
    ctx.quadraticCurveTo(0, -41, -8, -37);
    ctx.closePath();
    const tg = ctx.createLinearGradient(-8, -38, 8, -14);
    tg.addColorStop(0, c1);
    tg.addColorStop(0.6, c2);
    tg.addColorStop(1, '#0c1015');
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // satchel strap
    ctx.strokeStyle = 'rgba(20,15,11,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -35);
    ctx.lineTo(6, -18);
    ctx.stroke();

    // arm: book for the shade, gesture for everyone else
    const hx = 9 + gest * 16;
    const hy = -26 - (this.greeting > 0 ? 5 + Math.abs(gest) * 20 : 0);
    limb(ctx, 4, -34, 8, -26, 3.2, 2.6, c1);
    limb(ctx, 8, -26, hx, hy, 2.6, 2.2, c1);
    ctx.beginPath();
    ctx.arc(hx, hy, 2.6, 0, TAU);
    ctx.fillStyle = this.kind === 'shade' ? '#cfe3ea' : '#c99570';
    ctx.fill();

    if (this.kind === 'shade') {
      // an open book and a scholar's cowl
      ctx.save();
      ctx.translate(10, -27);
      ctx.rotate(-0.15);
      ctx.fillStyle = '#d9d2bd';
      ctx.fillRect(-7, -6, 14, 9);
      ctx.strokeStyle = '#3a3430';
      ctx.lineWidth = 1;
      ctx.strokeRect(-7, -6, 14, 9);
      ctx.beginPath();
      ctx.moveTo(0, -6); ctx.lineTo(0, 3); ctx.stroke();
      ctx.restore();
    }

    // head and hood
    const headY = -46;
    ctx.beginPath();
    ctx.moveTo(-9, headY + 4);
    ctx.quadraticCurveTo(-12, headY - 10, -2, headY - 14);
    ctx.quadraticCurveTo(10, headY - 14, 11, headY - 2);
    ctx.quadraticCurveTo(9, headY + 7, 2, headY + 8);
    ctx.quadraticCurveTo(-4, headY + 9, -9, headY + 4);
    ctx.closePath();
    const hg = ctx.createLinearGradient(-9, headY - 14, 9, headY + 8);
    hg.addColorStop(0, c1);
    hg.addColorStop(1, c2);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    if (this.kind === 'shade') {
      // bone-pale mask
      ctx.beginPath();
      ctx.moveTo(-2, headY - 5);
      ctx.quadraticCurveTo(5, headY - 8, 7, headY - 1);
      ctx.quadraticCurveTo(6, headY + 6, 1, headY + 7);
      ctx.quadraticCurveTo(-3, headY + 3, -2, headY - 5);
      ctx.closePath();
      ctx.fillStyle = '#d7d5c8';
      ctx.fill();
      ctx.save();
      ctx.fillStyle = glow;
      ctx.shadowColor = glow;
      ctx.shadowBlur = 7;
      ctx.fillRect(1.5, headY - 1, 2, 1.8);
      ctx.shadowBlur = 0;
      ctx.restore();
    } else {
      // weathered face, eye, and a braided beard for skalds
      ctx.beginPath();
      ctx.moveTo(-1, headY - 4);
      ctx.quadraticCurveTo(6, headY - 6, 8, headY);
      ctx.quadraticCurveTo(8, headY + 6, 2, headY + 7);
      ctx.quadraticCurveTo(-2, headY + 4, -1, headY - 4);
      ctx.closePath();
      ctx.fillStyle = '#c99570';
      ctx.fill();
      ctx.strokeStyle = 'rgba(35,20,14,0.7)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.fillStyle = '#15110e';
      ctx.beginPath();
      ctx.ellipse(4.2, headY, 1.2, 1, 0, 0, TAU);
      ctx.fill();
      if (this.kind === 'skald') {
        ctx.beginPath();
        ctx.moveTo(0, headY + 4);
        ctx.quadraticCurveTo(3, headY + 14, 5, headY + 18);
        ctx.quadraticCurveTo(8, headY + 10, 6, headY + 5);
        ctx.closePath();
        ctx.fillStyle = '#d7c9ad';
        ctx.fill();
        ctx.strokeStyle = 'rgba(35,25,16,0.55)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      // rim light from the lantern
      ctx.strokeStyle = rgba(glow, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(7, headY - 8);
      ctx.quadraticCurveTo(12, headY - 1, 9, headY + 5);
      ctx.stroke();
    }

    // little embers / motes around the shade
    if (this.kind === 'shade') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const a = this.t * 1.4 + i * 2.1;
        ctx.fillStyle = rgba(glow, 0.35);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 12, -34 + Math.sin(a * 1.3) * 16, 1.3, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------ ambient life

function makeBird(room, i) {
  return {
    x: 100 + hash(i * 3.7 + room.w) * (room.w - 200),
    y: 80 + hash(i * 5.3 + room.h) * 190,
    homeY: 100 + hash(i * 9.1) * 150,
    vx: (hash(i * 2.1) - 0.5) * 16,
    vy: 0,
    ph: hash(i * 7.3) * 10,
    flap: 5 + hash(i) * 3,
    size: 0.75 + hash(i * 4.4) * 0.55,
    alarm: 0,
  };
}

export class AmbientLife {
  constructor(roomId, room) {
    this.roomId = roomId;
    this.t = 0;
    const outdoor = !INDOOR_ROOMS.has(roomId);
    const birdCount = roomId === 'strand' ? 5 : roomId === 'pass' ? 3 : roomId === 'fen' ? 2 : roomId === 'stair' ? 4 : 0;
    const moteCount = roomId === 'fen' ? 22 : roomId === 'barrow' ? 16 : roomId === 'hall' ? 10 : roomId === 'root' ? 20 : roomId === 'stair' ? 10 : 0;
    this.birds = [];
    for (let i = 0; i < birdCount; i++) this.birds.push(makeBird(room, i));
    this.motes = [];
    for (let i = 0; i < moteCount; i++) {
      this.motes.push({
        x: hash(i * 4.1 + room.w) * room.w,
        y: 170 + hash(i * 6.7 + room.h) * 270,
        r: 1 + hash(i * 2.9) * 1.7,
        ph: hash(i * 8.3) * 10,
        sp: 8 + hash(i * 1.7) * 16,
        amp: 14 + hash(i * 5.5) * 28,
      });
    }
    this.outdoor = outdoor;
  }

  update(dt, game) {
    this.t += dt;
    const p = game.player;
    for (const b of this.birds) {
      b.ph += dt;
      b.alarm = Math.max(0, b.alarm - dt);
      const dx = p.x - b.x;
      const dy = p.y - 20 - b.y;
      const d = Math.hypot(dx, dy);
      if (d < 130 && !p.dead && b.alarm <= 0.1) {
        b.alarm = 2.6;
        b.vx = -Math.sign(dx || 1) * (42 + Math.random() * 30);
        b.vy = -46 - Math.random() * 24;
        b.y = Math.max(46, b.y);
      }
      if (b.alarm > 0) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vy += 18 * dt;
        b.vx *= 0.995;
      } else {
        b.x += (b.vx + Math.cos(b.ph * 0.7) * 11) * dt;
        b.y += Math.sin(b.ph * 1.1) * 8 * dt + (b.homeY - b.y) * 0.16 * dt;
        if (Math.cos(b.ph * 0.7) > 0.92) b.vx = Math.sign(b.vx || 1) * (12 + hash(b.ph) * 14);
      }
      if (b.x < 60) { b.x = 60; b.vx = Math.abs(b.vx); }
      if (b.x > game.room.w - 60) { b.x = game.room.w - 60; b.vx = -Math.abs(b.vx); }
      if (b.y < 50) b.y = 50;
      if (b.y > 330) b.y = 330;
    }
    for (const m of this.motes) {
      m.ph += dt * (0.7 + m.r * 0.15);
      m.x += Math.cos(m.ph * 0.31 + m.sp) * m.sp * 0.22 * dt;
      m.y += Math.sin(m.ph * 0.47) * m.sp * 0.3 * dt;
      if (m.x < 20) m.x = game.room.w - 20;
      if (m.x > game.room.w - 20) m.x = 20;
      if (m.y < 120) m.y = 450;
      if (m.y > 460) m.y = 140;
    }
  }

  drawBack(ctx, cam, time) {
    // birds sit behind terrain but in front of the far painting
    ctx.save();
    for (const b of this.birds) {
      const sx = b.x - cam.x * 0.82;
      const sy = b.y - cam.y * 0.55;
      if (sx < -40 || sx > 1000) continue;
      const dir = b.alarm > 0 ? Math.sign(b.vx || 1) : Math.cos(b.ph * 0.7) > 0 ? 1 : -1;
      const flap = Math.sin(b.ph * (b.alarm > 0 ? 17 : b.flap * 1.7));
      const lift = b.alarm > 0 ? 0.7 : 0.32;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(dir * b.size, b.size);
      ctx.fillStyle = 'rgba(8,11,15,0.86)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 2, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-1, -1);
      ctx.quadraticCurveTo(-8, -3 - flap * 4 * lift, -14, -2 + flap * 2.5);
      ctx.quadraticCurveTo(-7, 1, -1, 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(1, -1);
      ctx.quadraticCurveTo(7, -3 - flap * 4 * lift, 13, -2 + flap * 2.5);
      ctx.quadraticCurveTo(7, 1, 1, 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(5, 0); ctx.lineTo(10, 1.4); ctx.lineTo(5, 2); ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  drawFront(ctx, cam, time) {
    const col = this.roomId === 'fen' ? '#d7e87a' : this.roomId === 'root' ? '#ff9ac4' : this.roomId === 'hall' ? '#ffd08a' : '#9fe8ff';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.motes) {
      const sx = m.x - cam.x;
      const sy = m.y - cam.y;
      if (sx < -20 || sx > 980 || sy < -20 || sy > 560) continue;
      const pulse = 0.35 + Math.sin(m.ph * 2.1 + m.sp) * 0.3;
      const g = ctx.createRadialGradient(sx, sy, 0.4, sx, sy, m.r * 6);
      g.addColorStop(0, rgba(col, 0.65 * pulse));
      g.addColorStop(0.4, rgba(col, 0.16 * pulse));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(sx - m.r * 7, sy - m.r * 7, m.r * 14, m.r * 14);
      ctx.fillStyle = rgba(col, 0.7 * pulse);
      ctx.beginPath();
      ctx.arc(sx, sy + Math.sin(m.ph * 2.7) * m.amp * 0.25, m.r * 0.7, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
