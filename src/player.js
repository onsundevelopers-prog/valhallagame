// The oath-keeper: movement, combat, damage and animation state.

import { clamp, sign, lerp, approach, TAU } from './core.js';
import { moveEntity, groundCheck, boxOf } from './world.js';
import { Input } from './input.js';
import { drawViking, drawSwoosh } from './actors.js';
import { Audio } from './audio.js';
import { damageTaken, playerIframes, diffOf } from './difficulty.js';

const GRAV = 2100;
const MAX_FALL = 930;
const RUN = 220;
const SPRINT = 278;
const ACCEL = 2150;
const AIR_ACCEL = 1380;
const FRICTION = 2650;
const JUMP = 675;
const DOUBLE_JUMP = 612;
const DASH_SPEED = 550;
const DASH_TIME = 0.19;
const DASH_CD = 0.42;
const AXE_SPEED = 430;
const AXE_DMG = 13;
const AXE_MAX = 2;
const AXE_RECHARGE = 1.2;
const NOVA_CD = 9;

const ATTACKS = [
  { dur: 0.32, active: [0.07, 0.19], reach: 50, height: 44, dmg: 10, lunge: 95, arc: 2.4 },
  { dur: 0.34, active: [0.06, 0.18], reach: 54, height: 42, dmg: 11, lunge: 115, arc: 2.9 },
  { dur: 0.5, active: [0.14, 0.3], reach: 64, height: 54, dmg: 19, lunge: 155, arc: 4.6 },
];

export class Player {
  constructor() {
    this.w = 20;
    this.h = 42;
    this.reset(0, 0);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = true;
    this.onGround = true;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.atkBuffer = 0;
    this.jumpsLeft = 2;
    this.dashT = 0;
    this.dashCd = 0;
    this.airDash = true;
    this.iframes = 0;
    this.hurtT = 0;
    this.state = 'idle';
    this.stateT = 0;
    this.animT = 0;
    this.runPhase = 0;
    this.landT = 0;
    this.atk = null;
    this.atkP = 0;
    this.comboIndex = 0;
    this.comboWindow = 0;
    this.hitSet = new Set();
    this.dead = false;
    this.deathT = 0;
    this.healT = 0;
    this.healed = false;
    this.throwT = 0;
    this.novaT = 0;
    this.novaCd = 0;
    this.interactT = 0;
    this.oath = 0;
    this.flash = 0;
    this.hp = this.hpMax ?? 6;
    this.mead = this.meadMax ?? 3;
    this.safeX = x;
    this.safeY = y;
    this.dashTrail = [];
    this.stepT = 0;
    this.sprintDir = 0;
    this.lastTapDir = 0;
    this.lastTapT = -10;
    this.axes = this.axeMax ?? AXE_MAX;
    this.axeMax = this.axeMax ?? AXE_MAX;
    this.axeRecharge = 0;
    this.axe = null;
  }

  get hp() { return this._hp; }
  set hp(v) { this._hp = v; }

  box() {
    return { x: this.x - this.w / 2, y: this.y - this.h, w: this.w, h: this.h };
  }

  update(dt, game) {
    const inp = Input;
    this.animT += dt;
    this.stateT += dt;
    this.iframes = Math.max(0, this.iframes - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.flash = Math.max(0, this.flash - dt * 6);
    this.landT = Math.max(0, this.landT - dt);
    this.comboWindow = Math.max(0, this.comboWindow - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.atkCd = Math.max(0, (this.atkCd || 0) - dt);
    this.atkBuffer = Math.max(0, this.atkBuffer - dt);
    this.throwT = Math.max(0, this.throwT - dt);
    this.novaT = Math.max(0, this.novaT - dt);
    this.novaCd = Math.max(0, this.novaCd - dt);
    this.interactT = Math.max(0, this.interactT - dt);
    this.oath = clamp(1 - this.hp / Math.max(1, this.hpMax), 0, 1);

    if (this.dead) {
      this.deathT += dt;
      this.vy = Math.min(this.vy + GRAV * dt, MAX_FALL);
      moveEntity(this, dt, game.room, game.blockers());
      return;
    }

    if (this.dashT > 0) {
      this.updateDash(dt, game);
      return;
    }

    // --- horizontal intent (keyboard, analog touch stick and gamepad)
    const move = inp.axisX();
    const moving = Math.abs(move) > 0.18;
    const attacking = this.atk && this.atk !== 'air';

    if (this.healT > 0) {
      this.healT -= dt;
      this.vx = approach(this.vx, 0, FRICTION * dt);
      if (!this.healed && this.healT < 0.42) {
        this.healed = true;
        const mend = (game.studyBonuses?.heal ?? 2) + diffOf(game).healBonus;
        this.hp = Math.min(this.hpMax, this.hp + mend);
        this.mead -= 1;
        game.healGlow(this);
      }
      if (this.healT <= 0) this.state = 'idle';
    } else {
      if (moving) {
        const dir = move > 0 ? 1 : -1;
        this.facing = dir;
        // Double-tap a direction on the ground (or hold Sprint) for a long stride.
        const tapped = (dir > 0 && inp.justPressed('right')) || (dir < 0 && inp.justPressed('left'));
        if (tapped && Math.abs(move) > 0.7) {
          if (this.onGround && this.lastTapDir === dir && this.animT - this.lastTapT < 0.3) this.sprintDir = dir;
          this.lastTapDir = dir;
          this.lastTapT = this.animT;
        }
        if (this.sprintDir !== 0 && (this.sprintDir !== dir || !this.onGround)) this.sprintDir = 0;
        const heldSprint = inp.wantsSprint() && Math.abs(move) > 0.45;
        const sprinting = this.onGround && (heldSprint || this.sprintDir === dir);
        const max = sprinting ? SPRINT : RUN;
        const control = attacking ? 0.3 : 1;
        const accel = (this.onGround ? ACCEL : AIR_ACCEL) * control;
        const target = move * max * (attacking ? 0.6 : 1);
        this.vx = approach(this.vx, target, accel * dt * Math.max(0.55, Math.abs(move)));
        if (this.onGround && !attacking) {
          this.stepT += dt * (sprinting ? 1.4 : 1);
          if (this.stepT > (sprinting ? 0.23 : 0.28)) {
            this.stepT = 0;
            game.footstep(this);
          }
        }
      } else {
        this.sprintDir = 0;
        this.vx = approach(this.vx, 0, (this.onGround ? FRICTION : FRICTION * 0.4) * dt);
        if (this.onGround && Math.abs(this.vx) < 5) this.vx = 0;
      }
    }

    // --- jump (with input buffer, coyote time and variable height)
    if (inp.justPressed('jump')) this.jumpBuffer = 0.13;
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.onGround) {
      this.coyote = 0.1;
      this.jumpsLeft = game.hasDoubleJump ? 2 : 1;
      this.airDash = true;
    } else {
      this.coyote = Math.max(0, this.coyote - dt);
      // jump buffered just before touching the ground still works
    }

    if (this.jumpBuffer > 0 && this.healT <= 0) {
      if (this.coyote > 0) {
        this.vy = -JUMP;
        this.jumpBuffer = 0;
        this.coyote = 0;
        this.jumpsLeft -= 1;
        this.onGround = false;
        game.puff(this.x, this.y, 7, 0.5);
        Audio.play('jump');
      } else if (this.jumpsLeft > 0 && game.hasDoubleJump) {
        this.vy = -DOUBLE_JUMP;
        this.jumpBuffer = 0;
        this.jumpsLeft -= 1;
        this.airDash = true;
        game.doubleJumpBurst(this.x, this.y);
        Audio.play('doublejump');
      }
    }
    if (inp.justReleased('jump') && this.vy < -120) this.vy *= 0.45;

    // --- dash (cancels attack recovery and heals: responsive dodging)
    if (inp.justPressed('dash') && game.hasDash && this.dashCd <= 0 && (this.onGround || this.airDash)) {
      this.startDash(game);
    }

    // --- attacks (buffered and chained)
    if (inp.justPressed('attack')) this.atkBuffer = 0.14;
    if (this.atkBuffer > 0 && !this.atk && this.healT <= 0 && this.dashT <= 0) {
      this.atkBuffer = 0;
      this.startAttack(game);
    }

    // --- heal
    if (inp.justPressed('heal') && this.mead > 0 && this.hp < this.hpMax && this.onGround && !this.atk && this.healT <= 0) {
      this.healT = 0.82;
      this.healed = false;
      this.state = 'heal';
      this.vx = 0;
      Audio.play('heal');
      game.healGlow(this);
    }

    // --- Rune Nova (shop ability)
    if (inp.justPressed('special') && game.hasNova && this.novaCd <= 0 && this.healT <= 0 && this.dashT <= 0) {
      this.startNova(game);
    }

    // --- thrown axe
    if (inp.justPressed('throw') && !this.axe && this.axes > 0 && this.healT <= 0 && this.dashT <= 0) {
      this.throwAxe(game);
    }
    // --- small interaction gesture (does not block movement)
    if (inp.justPressed('interact') && (game.nearInteract || game.dialogueOpen || game.loreOpen)) this.interactT = 0.26;

    if (this.axes < this.axeMax && !this.axe) {
      this.axeRecharge -= dt;
      if (this.axeRecharge <= 0) {
        this.axes += 1;
        this.axeRecharge = this.axes < this.axeMax ? AXE_RECHARGE * (game.studyBonuses?.axeRechargeMul ?? 1) : 0;
      }
    }
    this.updateAxe(dt, game);

    // --- attack progress
    if (this.atk) {
      const def = ATTACKS[this.atkIndex];
      const t = this.stateT;
      this.atkP = clamp(t / def.dur, 0, 1);
      if (t >= def.active[0] && t <= def.active[1]) {
        const box = {
          x: this.facing > 0 ? this.x + 4 : this.x - def.reach - 4,
          y: this.y - def.height - 4,
          w: def.reach,
          h: def.height,
        };
        game.hitEnemies(box, def.dmg + game.bonusDamage, this.facing, this);
      }
      if (t >= def.dur) {
        this.atk = null;
        this.atkIndex = 0;
        this.stateT = 0;
      }
    }

    // --- gravity
    this.vy = Math.min(this.vy + GRAV * dt, MAX_FALL);

    const wasAir = !this.onGround;
    const r = moveEntity(this, dt, game.room, game.blockers());
    this.onGround = r.grounded || groundCheck(this, game.room, game.blockers());
    if (r.grounded) {
      this.vy = 0;
      if (wasAir) {
        this.landT = 0.16;
        Audio.play('land');
        game.puff(this.x, this.y, 10, 0.9);
        game.shake(1.6);
      }
    }

    // hazards
    if (game.checkHazards()) return;

    if (this.onGround) {
      this.safeX = this.x;
      this.safeY = this.y;
    }

    if (this.onGround && Math.abs(this.vx) > 24) this.runPhase += Math.abs(this.vx) * 0.0125 * dt;
    this.updateState();
  }

  throwAxe(game) {
    this.axes -= 1;
    this.axeRecharge = AXE_RECHARGE * (game.studyBonuses?.axeRechargeMul ?? 1);
    this.throwT = 0.24;
    this.axe = {
      x: this.x + this.facing * 14,
      y: this.y - 30,
      vx: this.facing * AXE_SPEED,
      vy: -40,
      spin: 0,
      t: 0,
      phase: 'out',
      sid: ++game.swingId,
    };
    Audio.play('axe');
    game.puff(this.x + this.facing * 10, this.y - 28, 5, 0.4);
  }

  startNova(game) {
    this.atk = null;
    this.healT = 0;
    this.novaT = 0.38;
    const mul = (game.studyBonuses?.novaCdMul ?? 1);
    this.novaCd = NOVA_CD * mul;
    this.iframes = Math.max(this.iframes, 0.55);
    this.vx = 0;
    Audio.play('nova');
    game.runeNova(this);
  }

  updateAxe(dt, game) {
    const a = this.axe;
    if (!a) return;
    a.t += dt;
    a.spin += dt * (a.phase === 'out' ? 26 : 18);
    if (a.phase === 'out') {
      a.vy += 700 * dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      const box = { x: a.x - 10, y: a.y - 10, w: 20, h: 20 };
      for (const r of game.room.solids.concat(game.blockers())) {
        if (r.kind === 'ledge') continue;
        if (box.x < r.x + r.w && box.x + box.w > r.x && box.y < r.y + r.h && box.y + box.h > r.y) {
          a.phase = 'return';
          break;
        }
      }
      if (a.t > 0.55) a.phase = 'return';
    } else {
      const dx = this.x - a.x;
      const dy = this.y - 24 - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = 780;
      a.x += (dx / d) * sp * dt;
      a.y += (dy / d) * sp * dt;
      if (d < 24) {
        this.axe = null;
        this.axeRecharge = AXE_RECHARGE * 0.6 * (game.studyBonuses?.axeRechargeMul ?? 1);
        Audio.play('axeCatch');
        return;
      }
    }
    const dir = a.phase === 'out' ? sign(a.vx) || this.facing : this.facing;
    game.hitEnemies({ x: a.x - 11, y: a.y - 11, w: 22, h: 22 }, AXE_DMG + game.bonusDamage, dir, this, a.sid);
  }

  startDash(game) {
    this.dashT = DASH_TIME;
    this.dashCd = DASH_CD * (game.studyBonuses?.dashCdMul ?? 1);
    this.iframes = Math.max(this.iframes, DASH_TIME + 0.06);
    if (!this.onGround) this.airDash = false;
    this.atk = null;
    this.atkIndex = 0;
    this.healT = 0;
    this.vx = this.facing * DASH_SPEED;
    this.vy = 0;
    Audio.play('dash');
    game.dashBurst(this);
  }

  updateDash(dt, game) {
    this.dashT -= dt;
    this.vx = this.facing * DASH_SPEED;
    this.vy = 0;
    this.x += this.vx * dt;
    // simple wall stop
    const box = this.box();
    for (const r of game.room.solids.concat(game.blockers())) {
      if (r.kind === 'ledge') continue;
      if (
        box.x < r.x + r.w && box.x + box.w > r.x &&
        box.y < r.y + r.h && box.y + box.h > r.y
      ) {
        if (this.facing > 0) this.x = r.x - this.w / 2 - 0.01;
        else this.x = r.x + r.w + this.w / 2 + 0.01;
        this.dashT = 0;
        game.shake(2);
      }
    }
    if (game.frame % 2 === 0) game.dashGhost(this);
    if (this.dashT <= 0) {
      this.vx = this.facing * RUN * 0.6;
      this.dashT = 0;
    }
    this.state = 'dash';
    this.stateT = 0;
    moveEntity(this, 0, game.room, game.blockers());
    this.onGround = groundCheck(this, game.room, game.blockers());
    if (game.checkHazards()) return;
  }

  startAttack(game) {
    const next = this.comboWindow > 0 ? (this.comboIndex % 3) + 1 : 1;
    this.comboIndex = next;
    this.atkIndex = next - 1;
    this.atk = 'ground';
    this.comboWindow = ATTACKS[next - 1].dur + 0.24;
    this.stateT = 0;
    this.throwT = 0;
    this.hitSet.clear();
    const def = ATTACKS[next - 1];
    this.vx = this.facing * def.lunge * 0.6;
    if (!this.onGround) this.vx *= 0.5;
    Audio.play(next === 3 ? 'swingHeavy' : next === 2 ? 'swing2' : 'swing');
    game.swingFx(this, next);
  }

  updateState() {
    if (this.dead) {
      this.state = 'dead';
    } else if (this.hurtT > 0.16) {
      this.state = 'hurt';
    } else if (this.healT > 0) {
      this.state = 'heal';
    } else if (this.dashT > 0) {
      this.state = 'dash';
    } else if (this.novaT > 0) {
      this.state = 'nova';
    } else if (this.atk) {
      this.state = 'attack' + this.comboIndex;
    } else if (this.throwT > 0) {
      this.state = 'throw';
    } else if (this.interactT > 0) {
      this.state = 'interact';
    } else if (this.landT > 0) {
      this.state = 'land';
    } else if (!this.onGround) {
      this.state = this.vy < -40 ? 'jump' : 'fall';
    } else if (Math.abs(this.vx) > SPRINT - 14) {
      this.state = 'sprint';
    } else if (Math.abs(this.vx) > 168) {
      this.state = 'run';
    } else if (Math.abs(this.vx) > 24) {
      this.state = 'walk';
    } else {
      this.state = 'idle';
    }
  }

  hurt(amount, srcX, game) {
    if (this.dead || this.iframes > 0) return false;
    const dmg = damageTaken(amount, game);
    this.hp -= dmg;
    this.iframes = playerIframes(game);
    this.hurtT = 0.34;
    this.flash = 1;
    this.healT = 0;
    this.novaT = 0;
    this.atk = null;
    this.throwT = 0;
    const dir = this.x < srcX ? -1 : 1;
    this.vx = dir * 185;
    this.vy = -225;
    this.state = 'hurt';
    this.stateT = 0;
    Audio.play('hurt');
    game.onPlayerHurt(dmg);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(game);
    }
    return true;
  }

  die(game) {
    if (this.dead) return;
    this.dead = true;
    this.deathT = 0;
    this.axe = null;
    this.state = 'dead';
    this.vx = 0;
    this.vy = -120;
    Audio.play('death');
    game.onPlayerDeath();
  }

  draw(ctx, game) {
    // contact shadow keeps the figure grounded against the painted world
    let groundY = this.y + 260;
    for (const r of game.room.solids) {
      if (this.x > r.x - 4 && this.x < r.x + r.w + 4 && r.y >= this.y - 2) {
        if (r.y < groundY) groundY = r.y;
      }
    }
    const drop = Math.max(0, groundY - this.y);
    const shadowA = Math.max(0, 0.4 - drop * 0.0022) * (this.dead ? 0.4 : 1);
    if (shadowA > 0.02) {
      ctx.save();
      ctx.globalAlpha = shadowA;
      ctx.fillStyle = '#04070a';
      ctx.beginPath();
      ctx.ellipse(this.x, groundY - 2, 18 - drop * 0.03, 4.6 - drop * 0.01, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const look = game.playerLook || { skin: 'default', axe: 'steel' };
    const o = {
      x: this.x,
      y: this.y,
      facing: this.facing,
      state: this.state,
      t: this.animT,
      runPhase: this.runPhase,
      atkP: this.state === 'nova' ? clamp(1 - this.novaT / 0.38, 0, 1)
        : this.state === 'throw' ? clamp(1 - this.throwT / 0.24, 0, 1)
        : this.atkP,
      landT: this.landT,
      hurtT: this.hurtT,
      flash: this.flash,
      oath: this.oath,
      deathT: this.dead ? this.deathT : 0,
      look,
    };
    if (this.iframes > 0 && !this.dead && this.dashT <= 0 && Math.sin(this.animT * 40) > 0.2) {
      ctx.globalAlpha = 0.58;
    }
    drawViking(ctx, o);
    ctx.globalAlpha = 1;

    // weapon arc during the active part of a swing
    if (this.atk) {
      const def = ATTACKS[this.atkIndex];
      const t = this.stateT;
      if (t > def.active[0] * 0.7 && t < def.active[1] + 0.08) {
        const k = (t - def.active[0]) / Math.max(0.01, def.active[1] - def.active[0]);
        const alpha = clamp(1 - Math.abs(k - 0.5) * 1.4, 0, 1);
        const y = this.y - 32;
        let ang = 0;
        if (this.comboIndex === 1) ang = lerp(-2.2, 0.7, k);
        else if (this.comboIndex === 2) ang = lerp(1.5, -1.7, k);
        else ang = -0.8 + k * TAU * 1.2;
        const col = look.axe === 'rune' ? '#9fe8ff' : look.axe === 'gilded' ? '#ffe2a0' : '#cfe9f5';
        drawSwoosh(ctx, this.x + this.facing * 6, y, this.facing > 0 ? ang : Math.PI - ang, def.arc * 0.5, def.reach * 0.95, alpha, col);
      }
    }
  }
}
