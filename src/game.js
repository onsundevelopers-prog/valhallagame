// World manager: rooms, entities, combat, camera, effects and painting order.

import {
  W, H, TAU, clamp, lerp, damp, rand, randInt, rgba, easeOutCubic,
  aabb, makeCanvas,
} from './core.js';
import { ROOMS, ROOM_NAMES, ROOM_NPCS, INDOOR_ROOMS } from './rooms.js';
import { Player } from './player.js';
import { Enemy, Projectile } from './entities.js';
import { Boss } from './bosses.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { moveEntity, groundCheck, boxOf, hazardOverlap } from './world.js';
import { Traveller, AmbientLife } from './life.js';
import {
  createStudyState, normalizeStudy, recordLoreFound, recordBeastSeen, recordBeastKill,
  recordTalked, getStudyBonuses, insightOf,
} from './study.js';
import {
  drawBackdrop, drawTerrain, drawHazards, drawDecor, drawFogBanks, drawGrade,
  drawVignette, drawGrain, drawForeground, drawShrine, drawDoor,
  drawPickup, drawLoreStele, Particles, Weather, drawDynamicLighting,
} from './art.js';

export class Game {
  constructor() {
    this.player = new Player();
    this.player.hpMax = 6;
    this.player.meadMax = 3;
    this.player.hp = 6;
    this.player.mead = 3;
    this.room = null;
    this.roomId = null;
    this.cam = { x: 0, y: 0, dx: 0, dy: 0 };
    this.camLook = 0;
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.bosses = [];
    this.gates = [];
    this.hazardFx = [];
    this.particles = new Particles();
    this.weather = new Weather();
    this.time = 0;
    this.frame = 0;
    this.hitstop = 0;
    this.shakeMag = 0;
    this.shakeT = 0;
    this.flashT = 0;
    this.flashColor = '#ffffff';
    this.transition = null;
    this.fadeAlpha = 0;
    this.roomBanner = 0;
    this.message = null;
    this.loreOpen = null;
    this.nearInteract = null;
    this.hasDash = false;
    this.hasDoubleJump = false;
    this.shards = 0;
    this.bonusDamage = 0;
    this.flags = { cairn: false, hrimnir: false };
    this.collected = new Set();
    this.swingId = 0;
    this.bossFight = null;
    this.deaths = 0;
    this.playTime = 0;
    this.tutorial = {};
    this.onProgress = null;
    this.onEnding = null;
    this.endingChoice = null;
    this.safePoint = { x: 0, y: 0, room: 'strand' };
    this.bgFade = 0;
    this.visited = new Set();
    this.roomNames = ROOM_NAMES;
    // Study archive, story beats already shown, and the living world.
    this.study = createStudyState();
    this.studyBonuses = { heal: 2, dashCdMul: 1, axeRechargeMul: 1 };
    this.storySeen = new Set();
    this.pendingCinematic = null;
    this.npcs = [];
    this.wildlife = null;
    this.dialogueOpen = null;
    this.worldTime = 0.38;
    this.dayLength = 480;
  }

  dayPhase() {
    return this.worldTime % 1;
  }

  isNight() {
    const p = this.dayPhase();
    return p < 0.24 || p > 0.76;
  }

  refreshStudyBonuses(announce = false) {
    if (!this.study) this.study = createStudyState();
    const b = getStudyBonuses(this.study);
    const newly = [];
    for (const id of b.boons) {
      if (!this.study.boons.includes(id)) {
        this.study.boons.push(id);
        newly.push(id);
        if (id === 'oath' && announce) {
          this.player.hpMax += 1;
          this.player.hp = Math.min(this.player.hpMax, this.player.hp + 1);
        }
      }
    }
    this.studyBonuses = {
      heal: b.heal,
      dashCdMul: b.dashCdMul,
      axeRechargeMul: b.axeRechargeMul,
      keenEdge: b.keenEdge,
      insight: b.insight,
    };
    const base = Math.min(12, Math.floor(this.shards / 2) * 2);
    this.bonusDamage = base + (b.keenEdge ? 2 : 0);
    if (announce) {
      const names = newly.map((id) => ({ keen: 'Keen Edge', mead: 'Mead Mastery', swift: 'Swift Runes', oath: 'Oathbound' }[id])).filter(Boolean);
      if (names.length) {
        this.hint(`STUDY BOON — ${names.join(' · ')}`, 4.5);
        this.flashScreen(0.45, '#ffe3a8');
        this.shake(4);
        this.particles.burst(this.player.x, this.player.y - 34, 24, {
          color: '#ffe3a8', speed: 130, life: 1.1, gravity: -70, glow: true, size: 2.6,
        });
      } else {
        this.hint('Insight deepens. Your oath is steadier.', 2.6);
      }
    }
    return newly;
  }

  refreshBonusDamage() {
    const base = Math.min(12, Math.floor(this.shards / 2) * 2);
    this.bonusDamage = base + (this.studyBonuses?.keenEdge ? 2 : 0);
  }

  serialize() {
    return {
      room: this.safePoint.room,
      x: Math.round(this.safePoint.x),
      y: Math.round(this.safePoint.y),
      roomName: ROOMS[this.safePoint.room]?.name,
      hpMax: this.player.hpMax,
      meadMax: this.player.meadMax,
      shards: this.shards,
      hasDash: this.hasDash,
      hasDoubleJump: this.hasDoubleJump,
      flags: { ...this.flags },
      collected: [...this.collected],
      deaths: this.deaths,
      playTime: this.playTime,
      visited: [...this.visited],
      study: JSON.parse(JSON.stringify(this.study)),
      storySeen: [...this.storySeen],
      worldTime: this.worldTime,
    };
  }

  applySave(d) {
    if (!d) return;
    this.hasDash = !!d.hasDash;
    this.hasDoubleJump = !!d.hasDoubleJump;
    this.shards = d.shards || 0;
    this.study = normalizeStudy(d.study);
    this.storySeen = new Set(Array.isArray(d.storySeen) ? d.storySeen : []);
    if (typeof d.worldTime === 'number' && Number.isFinite(d.worldTime)) this.worldTime = d.worldTime;
    this.flags = { cairn: false, hrimnir: false, ...(d.flags || {}) };
    this.collected = new Set(d.collected || []);
    this.deaths = d.deaths || 0;
    this.playTime = d.playTime || 0;
    this.visited = new Set(d.visited || ['strand']);
    this.player.hpMax = Math.max(6, d.hpMax || 6);
    this.player.meadMax = Math.max(2, d.meadMax || 3);
    this.refreshStudyBonuses(false);
    this.player.hp = this.player.hpMax;
    this.player.mead = this.player.meadMax;
    const room = ROOMS[d.room] ? d.room : 'strand';
    this.loadRoom(room, d.x ?? 150, d.y ?? 480);
    this.player.hp = this.player.hpMax;
    this.player.mead = this.player.meadMax;
    this.player.iframes = 1.2;
  }

  // ------------------------------------------------------------- room setup

  loadRoom(id, x, y, opts = {}) {
    const data = ROOMS[id];
    this.roomId = id;
    this.room = {
      ...data,
      id,
      solids: data.solids.map((r) => ({ ...r })),
      hazards: (data.hazards || []).map((r) => ({ ...r })),
      doors: (data.doors || []).map((d) => ({ ...d })),
      lore: (data.lore || []).map((l, i) => ({ ...l, id: `${id}:lore:${i}` })),
      decor: (data.decor || []).map((d) => ({ ...d })),
    };
    this.player.x = x;
    this.player.y = y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.atk = null;
    this.player.dashT = 0;
    this.player.healT = 0;
    this.player.iframes = Math.max(this.player.iframes, 0.35);
    this.player.safeX = x;
    this.player.safeY = y;
    this.safePoint = { x, y, room: id };
    this.dialogueOpen = null;
    this.loreOpen = null;

    this.enemies = (data.enemies || []).map((e) => new Enemy(e.t, e.x, e.y));
    for (const e of this.enemies) recordBeastSeen(this.study, e.type);
    this.projectiles = [];
    this.bosses = [];
    this.gates = [];
    this.hazardFx = [];
    this.particles.items.length = 0;
    this.bossFight = null;
    if (data.boss) {
      const defeated = this.flags[data.boss.t];
      if (!defeated) {
        this.bosses.push(new Boss(data.boss.t, data.boss.x, data.boss.y, data.boss.arena));
      }
      recordBeastSeen(this.study, data.boss.t);
    }
    this.pickups = (data.pickups || [])
      .map((p, i) => ({ ...p, key: `${id}:${i}` }))
      .filter((p) => !this.collected.has(p.key));

    // Travellers and wildlife are rebuilt for each room.
    this.npcs = (ROOM_NPCS[id] || []).map((def) => new Traveller(def));
    this.wildlife = new AmbientLife(id, data);

    this.weather.setMode(data.ambient || 'snow');
    Audio.setRegion(id);
    Audio.setAmbience(id);
    Audio.setMood(data.music || 'explore');
    this.visited.add(id);
    this.cam.x = clamp(x - W / 2, 0, Math.max(0, data.w - W));
    this.cam.y = clamp(y - H * 0.6, 0, Math.max(0, data.h - H));
    this.roomBanner = 3.2;
    this.bgFade = 1;

    if (id === 'strand' && !this.tutorial.started) {
      this.tutorial.started = true;
      this.hint('The oath pulls you east. Walk to the light.', 3.5);
    }
  }

  hint(text, time = 3) {
    this.message = { text, t: time, max: time };
  }

  // ---------------------------------------------------------------- update

  update(dt) {
    this.frame++;
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this.particles.update(dt * 0.25);
      return;
    }
    this.time += dt;
    this.playTime += dt;
    this.worldTime = (this.worldTime + dt / this.dayLength) % 1;
    this.roomBanner = Math.max(0, this.roomBanner - dt);
    if (this.message) {
      this.message.t -= dt;
      if (this.message.t <= 0) this.message = null;
    }
    this.shakeT = Math.max(0, this.shakeT - dt);
    this.flashT = Math.max(0, this.flashT - dt * 2.2);
    this.bgFade = Math.max(0, this.bgFade - dt * 0.8);

    if (this.transition) {
      this.updateTransition(dt);
      return;
    }

    if (this.loreOpen) return;

    const p = this.player;
    if (!p.dead) {
      p._dt = dt;
      p.update(dt, this);
    } else {
      p.update(dt, this);
      p.deathT += dt;
      if (p.deathT > 2.1) {
        this.deaths++;
        this.respawn();
      }
    }

    for (const n of this.npcs) n.update(dt, this);
    if (this.wildlife) this.wildlife.update(dt, this);
    for (const e of this.enemies) e.update(dt, this);
    for (const b of this.bosses) b.update(dt, this);
    for (const pr of this.projectiles) pr.update(dt, this);
    for (const h of this.hazardFx) this.updateHazardFx(h, dt);

    this.enemies = this.enemies.filter((e) => !(e.dead && e.deathT > 1.4));
    this.projectiles = this.projectiles.filter((p2) => !p2.dead);
    this.hazardFx = this.hazardFx.filter((h) => h.life > 0);

    this.updatePickups(dt);
    this.updateInteractions();
    this.updateCamera(dt);
    this.particles.update(dt);
    this.weather.update(dt, this.cam);

    // boss gate sealing
    if (this.bossFight && !this.bossFight.dead) {
      if (this.player.hp > 0) {
        // keep the player inside the arena
        const [a, b] = this.bossFight.arena;
        if (this.player.x < a + 30) this.player.x = a + 30;
        if (this.player.x > b - 30) this.player.x = b - 30;
      }
    }
  }

  // Keep weather, cloth, dust and idle poses alive while a cutscene holds gameplay still.
  updateAmbient(dt) {
    this.time += dt;
    this.shakeT = Math.max(0, this.shakeT - dt);
    this.flashT = Math.max(0, this.flashT - dt * 2.2);
    this.player.animT += dt;
    for (const b of this.bosses) b.t += dt;
    for (const n of this.npcs) n.t += dt;
    if (this.wildlife) this.wildlife.t += dt;
    this.particles.update(dt * 0.7);
    this.weather.update(dt, this.cam);
  }

  updateTransition(dt) {
    const tr = this.transition;
    tr.t += dt;
    if (tr.phase === 'out' && tr.t > 0.28) {
      tr.phase = 'in';
      tr.t = 0;
      this.loadRoom(tr.to, tr.tx, tr.ty, { fromDoor: true });
      this.roomBanner = 3.2;
    }
    if (tr.phase === 'in' && tr.t > 0.42) {
      this.transition = null;
    }
    this.fadeAlpha = tr.phase === 'out' ? clamp(tr.t / 0.28, 0, 1) : 1 - clamp(tr.t / 0.42, 0, 1);
  }

  updateCamera(dt) {
    const p = this.player;
    const maxX = Math.max(0, this.room.w - W);
    const maxY = Math.max(0, this.room.h - H);
    // Ease the look-ahead so a quick turn does not throw the frame sideways.
    const want = clamp(p.facing * 46 + p.vx * 0.05, -72, 72);
    this.camLook = damp(this.camLook, want, 9, dt);
    let tx = clamp(p.x - W / 2 + this.camLook, 0, maxX);
    let ty = clamp(p.y - H * 0.62, 0, maxY);
    const nx = damp(this.cam.x, tx, 6.5, dt);
    const ny = damp(this.cam.y, ty, 7.5, dt);
    this.cam.dx = nx - this.cam.x;
    this.cam.dy = ny - this.cam.y;
    this.cam.x = nx;
    this.cam.y = ny;
  }

  updatePickups(dt) {
    const p = this.player;
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      const dx = p.x - pk.x;
      const dy = p.y - 20 - pk.y;
      if (Math.hypot(dx, dy) < 34) {
        pk.taken = true;
        this.collected.add(pk.key);
        this.applyPickup(pk);
      }
    }
  }

  applyPickup(pk) {
    Audio.play('pickup');
    this.particles.burst(pk.x, pk.y, 16, { color: '#cfe9ff', speed: 150, life: 0.8, glow: true, size: 2.4 });
    if (pk.t === 'heart') {
      this.player.hpMax += 1;
      this.player.hp = this.player.hpMax;
      this.hint('A heart of stone. Your oath grows heavier.', 3);
      this.flashScreen(0.4, '#ff9ab0');
    } else if (pk.t === 'shard') {
      this.shards++;
      this.refreshBonusDamage();
      this.hint('Rune shard. Your blade remembers more.', 2.6);
    } else if (pk.t === 'mead') {
      this.player.meadMax += 1;
      this.player.mead = this.player.meadMax;
      this.hint('Horn of mead. One more breath before the end.', 2.6);
    } else if (pk.t === 'rune_dash') {
      this.hasDash = true;
      this.hint('RUNE OF THE QUICK STEP — press Shift to dash through danger.', 4.5);
      this.flashScreen(0.6, '#9ff0ff');
      Audio.play('rune');
      this.shake(7);
      if (!this.storySeen.has('rune')) {
        this.storySeen.add('rune');
        this.pendingCinematic = { kind: 'rune' };
      }
    }
    if (this.onProgress) this.onProgress();
  }

  openDialogue(npc) {
    if (this.dialogueOpen) return;
    this.dialogueOpen = { npc, lines: npc.dialogue(this), line: 0, t: 0 };
    recordTalked(this.study, npc.id);
    Audio.play('talk');
    if (this.onProgress) this.onProgress();
  }

  updateInteractions() {
    const p = this.player;
    this.nearInteract = null;
    const room = this.room;
    const candidates = [];
    if (room.shrine) {
      const s = room.shrine;
      if (Math.abs(p.x - s.x) < 64 && Math.abs(p.y - s.y) < 70) {
        candidates.push({
          dist: Math.abs(p.x - s.x) + 12,
          kind: 'shrine',
          text: 'Rest at the shrine',
          act: () => this.restAtShrine(),
        });
        if (!this.tutorial.shrine) {
          this.tutorial.shrine = true;
          this.hint('Shrines restore you and remember your oath. Press E.', 4);
        }
      }
    }
    for (const l of room.lore) {
      if (Math.abs(p.x - l.x) < 56 && Math.abs(p.y - l.y) < 70) {
        candidates.push({
          dist: Math.abs(p.x - l.x) + 14,
          kind: 'lore',
          text: 'Read the rune stone',
          act: () => {
            const isNew = recordLoreFound(this.study, l.id);
            this.loreOpen = { ...l, t: 0, isNew };
            Audio.play('uiSelect');
            if (isNew && this.onProgress) this.onProgress();
          },
        });
      }
    }
    for (const npc of this.npcs) {
      if (p.dead) break;
      if (Math.abs(p.x - npc.x) < 62 && Math.abs(p.y - npc.y) < 68) {
        candidates.push({
          dist: Math.abs(p.x - npc.x) + 2,
          kind: 'npc',
          text: `Speak with ${npc.name}`,
          act: () => this.openDialogue(npc),
        });
      }
    }
    if (candidates.length) {
      candidates.sort((a, b) => a.dist - b.dist);
      this.nearInteract = candidates[0];
    }
    if (this.nearInteract && Input.justPressed('interact')) this.nearInteract.act();

    // automatic doors
    const pb = boxOf(p);
    for (const d of room.doors) {
      if (aabb(pb, d)) {
        if (d.sealed && !this.flags[d.sealed]) {
          if (!this._sealedMsgT || this.time - this._sealedMsgT > 2.5) {
            this._sealedMsgT = this.time;
            this.hint('The way is sealed. Something in this hall still holds it shut.', 3);
            Audio.play('sealed');
          }
        } else {
          this.beginTransition(d);
        }
      }
    }
  }

  beginTransition(d) {
    if (this.transition) return;
    this.transition = { phase: 'out', t: 0, to: d.to, tx: d.tx, ty: d.ty };
    Audio.play('uiSelect');
  }

  restAtShrine() {
    const p = this.player;
    p.hp = p.hpMax;
    p.mead = p.meadMax;
    p.iframes = Math.max(p.iframes, 0.6);
    this.safePoint = { x: this.room.shrine.x + 34, y: this.room.shrine.y, room: this.roomId };
    Audio.play('shrine');
    this.particles.burst(p.x, p.y - 24, 22, { color: '#bff4ff', speed: 90, life: 1.2, gravity: -40, glow: true });
    this.hint('The oath is remembered. You are whole again.', 3);
    if (this.onProgress) this.onProgress();
  }

  respawn() {
    const sp = this.safePoint;
    this.player.reset(sp.x, sp.y);
    this.player.hpMax = this.player.hpMax;
    this.player.hp = this.player.hpMax;
    this.player.mead = this.player.meadMax;
    this.player.dead = false;
    this.player.deathT = 0;
    this.player.iframes = 1.5;
    const el = ROOMS[sp.room];
    if (!el) return;
    this.loadRoom(sp.room, sp.x, sp.y);
    this.hint('You rise. The oath does not let go.', 3);
  }

  // ---------------------------------------------------------------- combat

  // swingId is normally the sword's id; the thrown axe passes its own id so a
  // single throw can only damage each target once.
  hitEnemies(box, dmg, dir, player, swingId = null) {
    const id = swingId == null ? this.swingId : swingId;
    let hitSomething = false;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (e.hitSwing === id) continue;
      if (!aabb(box, boxOf(e))) continue;
      e.hurt(dmg, dir, this);
      e.hitSwing = id;
      hitSomething = true;
      this.hitSpark(box, dir, e);
    }
    for (const b of this.bosses) {
      if (b.dead || b.state === 'dormant' || b.state === 'wake') continue;
      if (b.hitSwing === id) continue;
      if (!aabb(box, b.weakBox())) continue;
      b.hurt(dmg, dir, this);
      b.hitSwing = id;
      hitSomething = true;
      this.hitSpark(b.weakBox(), dir, b, true);
    }
    if (hitSomething) {
      // a heavier blow holds the frame longer
      this.hitstop = clamp(0.042 + dmg * 0.0035, 0.045, 0.11);
      Audio.play('hit');
      this.shake(3 + Math.min(3, dmg * 0.12));
    }
  }

  // The oath line on the HUD. It reads the real progression flags.
  objective() {
    if (!this.hasDash) return 'Find the rune in the Hollow Barrow';
    if (!this.flags.cairn) return 'Face the Cairn Warden in the Fallen Hall';
    if (!this.flags.hrimnir) return this.roomId === 'root' ? 'Defeat Hrímnir, the Winter That Wakes' : 'Climb the Long Stair to Hrímnir';
    return 'Choose what the World Tree becomes';
  }

  hitSpark(box, dir, target, big = false) {
    const x = box.x + (dir > 0 ? box.w * 0.85 : box.w * 0.15);
    const y = box.y + box.h * 0.45;
    this.particles.burst(x, y, big ? 16 : 10, {
      color: '#ffe6b8', speed: 260, life: 0.34, gravity: 120, size: 2.2, kind: 'spark', glow: true,
    });
    this.particles.spawn({ x, y, life: 0.22, max: 0.22, size: 16, color: '#fff2cc', kind: 'ring', glow: true, gravity: 0 });
  }

  onEnemyKilled(enemy) {
    this.particles.burst(enemy.x, enemy.y - enemy.h * 0.5, 18, {
      color: '#9fd8e8', speed: 160, life: 0.9, gravity: 40, size: 2.6, glow: true,
    });
    this.shake(2.5);
    recordBeastKill(this.study, enemy.type);
    if (this.onProgress) this.onProgress();
  }

  onPlayerHurt(amount) {
    this.shake(7);
    this.flashScreen(0.5, '#ff5a5a');
    this.hitstop = 0.07;
    this.particles.burst(this.player.x, this.player.y - 26, 14, {
      color: '#c34a4a', speed: 170, life: 0.6, gravity: 420, size: 2.6,
    });
  }

  onPlayerDeath() {
    this.shake(12);
    this.flashScreen(0.7, '#000000');
  }

  onHeal() {
    this.particles.burst(this.player.x, this.player.y - 30, 18, {
      color: '#ffd48a', speed: 70, life: 1.0, gravity: -60, glow: true, size: 2.4,
    });
    this.flashScreen(0.25, '#ffd48a');
  }

  healGlow(player) {
    this.particles.spawn({
      x: player.x, y: player.y - 20, life: 0.8, max: 0.8, size: 26,
      color: 'rgba(255,210,140,0.5)', kind: 'ring', gravity: 0, glow: true,
    });
  }

  startBossFight(boss) {
    this.bossFight = boss;
    const [a, b] = boss.arena;
    this.gates = [
      { x: a - 26, y: 0, w: 26, h: this.room.h, kind: 'gate' },
      { x: b + 26, y: 0, w: 26, h: this.room.h, kind: 'gate' },
    ];
    this.roomBanner = 0;
    this.message = null;
    this.flashScreen(0.35, '#ff9a7a');
    this.shake(10);
    Audio.setMood('boss');
    Audio.play('gate');
    const sceneKey = 'boss:' + boss.type;
    if (!this.storySeen.has(sceneKey)) {
      this.storySeen.add(sceneKey);
      this.pendingCinematic = { kind: boss.type === 'cairn' ? 'bossCairn' : 'bossHrimnir', boss };
    }
    if (this.onProgress) this.onProgress();
  }

  onBossDefeated(boss) {
    this.shake(14);
    this.flashScreen(0.6, '#ffffff');
    this.gates = [];
    this.hazardFx = [];
    this.projectiles = this.projectiles.filter((pr) => !pr.hostile);
    this.bossFight = null;
    this.hitstop = 0.2;
    recordBeastKill(this.study, boss.type);
    Audio.setMood('explore');
    if (boss.type === 'cairn') {
      this.flags.cairn = true;
      this.hasDoubleJump = true;
      this.player.jumpsLeft = 2;
      this.hint("WOLF'S LEAP — press jump again in the air.", 5);
      this.safePoint = { x: boss.x - 100, y: 460, room: 'hall' };
      Audio.play('rune');
    } else {
      this.flags.hrimnir = true;
      this.safePoint = { x: boss.x - 200, y: 500, room: 'root' };
      if (this.onEnding) this.onEnding();
      Audio.setMood('ending');
    }
    if (this.onProgress) this.onProgress();
  }

  spawnEnemy(type, x, y) {
    const e = new Enemy(type, x, y);
    e.spawnT = 0.55;
    this.enemies.push(e);
  }

  slamFx(x, y) {
    this.particles.burst(x, y - 4, 26, {
      color: '#d8c6a8', speed: 260, life: 0.8, gravity: 520, size: 3.4, angle: -Math.PI / 2, spread: Math.PI,
    });
    this.particles.spawn({ x, y: y - 10, life: 0.5, max: 0.5, size: 70, color: 'rgba(255,220,170,0.4)', kind: 'ring', gravity: 0 });
  }

  rupture(x, y, dmg, delay = 0) {
    this.hazardFx.push({
      kind: 'rupture', x, y, w: 46, h: 60, life: 0.85 + delay, max: 0.85, delay, dmg, hitOnce: false,
    });
  }

  debris(x, y, delay, groundY = null) {
    let floor = groundY;
    if (floor == null) {
      floor = this.room.h;
      for (const r of this.room.solids) {
        if (r.kind !== 'ledge' && x > r.x && x < r.x + r.w && r.y >= y && r.y < floor) floor = r.y;
      }
    }
    this.hazardFx.push({
      kind: 'debris', x, y, w: 22, h: 22, life: 2.4, max: 2.4, delay, dmg: 1, vy: 0,
      hitOnce: false, startY: y, groundY: floor,
    });
  }

  spawnPool(x, y) {
    const groundY = this.room.solids.find((r) => x > r.x && x < r.x + r.w && y < r.y + 4)?.y ?? y + 10;
    this.hazardFx.push({
      kind: 'pool', x, y: groundY, w: 66, h: 14, life: 5, max: 5, dmg: 1, tick: 0,
    });
  }

  updateHazardFx(h, dt) {
    if (h.delay > 0) {
      h.delay -= dt;
      return;
    }
    h.life -= dt;
    const p = this.player;
    const pb = boxOf(p);
    if (h.kind === 'rupture') {
      const prog = 1 - h.life / h.max;
      const hh = 60 * Math.min(1, prog * 3.2);
      if (hh > 18 && !h.hitOnce) {
        const box = { x: h.x - h.w / 2, y: h.y - h.h, w: h.w, h: h.h };
        if (aabb(pb, box)) {
          p.hurt(h.dmg, h.x, this);
          h.hitOnce = true;
        }
      }
    } else if (h.kind === 'pool') {
      const box = { x: h.x - h.w / 2, y: h.y - 6, w: h.w, h: 10 };
      if (aabb(pb, box)) {
        h.tick -= dt;
        if (h.tick <= 0 && p.iframes <= 0) {
          p.hurt(1, h.x, this);
          h.tick = 0.8;
        }
      }
    } else if (h.kind === 'debris') {
      const floor = h.groundY ?? (h.startY + 200);
      const prog = clamp((h.max - h.life) / 0.9, 0, 1);
      h.vy += 1500 * dt;
      h.y = Math.min(h.y + h.vy * dt, floor - 14);
      if (h.y >= floor - 15 || prog > 0.9) {
        const box = { x: h.x - 20, y: floor - 46, w: 40, h: 46 };
        if (!h.hitOnce && aabb(pb, box)) {
          p.hurt(h.dmg, h.x, this);
          h.hitOnce = true;
        }
        if (h.life > 0.15) {
          h.life = 0.15;
          h.y = floor - 10;
          this.particles.burst(h.x, h.y, 12, { color: '#c8b8a8', speed: 180, life: 0.5, gravity: 500, size: 3 });
          this.slamFx(h.x, floor);
          this.shake(2.5);
        }
      }
    }
  }

  checkHazards() {
    const p = this.player;
    const hz = hazardOverlap(boxOf(p), this.room);
    if (!hz) return false;
    if (hz.kind === 'water') {
      p.hurt(1, p.x, this);
      Audio.play('splash');
      this.particles.burst(p.x, p.y - 6, 26, { color: '#8fe6f2', speed: 190, life: 0.85, gravity: 520, size: 2.8, glow: true });
      this.teleportSafe();
      return true;
    }
    p.hurt(1, p.x + p.facing, this);
    p.vy = -420;
    return true;
  }

  teleportSafe() {
    // The last safe footing in THIS room. A shrine in another room must never
    // pull the player across the map while they are standing in water.
    const p = this.player;
    const room = this.room;
    p.x = clamp(p.safeX || this.safePoint.x, 40, room.w - 40);
    p.y = clamp(p.safeY || this.safePoint.y, 40, room.h - 10);
    p.vx = 0;
    p.vy = 0;
  }

  footstep(player) {
    this.particles.spawn({
      x: player.x - player.facing * 6, y: player.y - 1, vx: -player.facing * 30, vy: -20,
      life: 0.4, max: 0.4, size: 2.6, color: 'rgba(200,220,230,0.25)', gravity: 30,
    });
    Audio.play('step');
  }

  puff(x, y, count, scale = 1) {
    this.particles.burst(x, y - 2, Math.round(count * 0.6), {
      color: 'rgba(210,225,235,0.5)', speed: 70 * scale, life: 0.45, gravity: 60, size: 3 * scale,
    });
  }

  doubleJumpBurst(x, y) {
    this.particles.spawn({ x, y: y - 6, life: 0.35, max: 0.35, size: 24, color: 'rgba(190,235,255,0.6)', kind: 'ring', gravity: 0 });
    this.particles.burst(x, y - 4, 12, { color: '#dff4ff', speed: 140, life: 0.4, gravity: 80, size: 2.4, glow: true });
  }

  dashBurst(player) {
    this.particles.burst(player.x - player.facing * 10, player.y - 22, 10, {
      color: 'rgba(180,230,255,0.6)', speed: 130, life: 0.32, gravity: 0, size: 3, glow: true,
    });
  }

  dashGhost(player) {
    this.particles.spawn({
      x: player.x, y: player.y, life: 0.22, max: 0.22, size: 16, kind: 'ghost',
      color: 'rgba(160,220,255,0.28)', gravity: 0, vx: 0, vy: 0, state: { facing: player.facing, t: this.time, state: 'dash' },
    });
  }

  // The thrown axe is drawn after the foreground so rocks cannot hide it.
  drawAxe(ctx) {
    const a = this.player && this.player.axe;
    if (!a) return;
    ctx.save();
    ctx.translate(a.x - this.cam.x, a.y - this.cam.y);
    // A faint cool halo separates the steel from dark stone and dark water.
    const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, 21);
    halo.addColorStop(0, 'rgba(205,228,244,0.32)');
    halo.addColorStop(1, 'rgba(205,228,244,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    // a thrown hand axe reads at this size; small blades vanish on dark stone
    ctx.scale(1.4, 1.4);
    ctx.rotate(a.spin);
    ctx.lineCap = 'round';
    // haft: dark rim, then oak
    ctx.strokeStyle = '#0d1013';
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(0, 10);
    ctx.stroke();
    ctx.strokeStyle = '#7a5430';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 9);
    ctx.stroke();
    const blade = () => {
      ctx.beginPath();
      ctx.moveTo(2, -10);
      ctx.quadraticCurveTo(15, -7, 11, 2);
      ctx.lineTo(1, 1);
      ctx.closePath();
    };
    ctx.strokeStyle = '#0b0f12';
    ctx.lineWidth = 3.4;
    blade();
    ctx.stroke();
    const bg = ctx.createLinearGradient(0, -10, 12, 4);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(1, '#a9b8c4');
    ctx.fillStyle = bg;
    blade();
    ctx.fill();
    // warm edge light: the one line that always survives a dark backdrop
    ctx.strokeStyle = 'rgba(255,226,168,0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2.4, -9.4);
    ctx.quadraticCurveTo(14.2, -6.4, 10.4, 1.2);
    ctx.stroke();
    ctx.restore();
  }

  swingFx(player, index) {
    this.swingId++;
    if (index === 3) this.shake(3);
  }

  shake(mag) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeT = Math.max(this.shakeT, 0.26);
  }

  flashScreen(a, color) {
    this.flashT = Math.max(this.flashT, a * 0.75);
    this.flashColor = color;
  }

  // ---------------------------------------------------------------- draw

  groundBelow(x, y) {
    let ground = this.room.h + 40;
    for (const r of this.room.solids) {
      if (x > r.x - 6 && x < r.x + r.w + 6 && r.y >= y - 2 && r.y < ground) ground = r.y;
    }
    return ground;
  }

  drawShadows(ctx) {
    ctx.save();
    ctx.fillStyle = '#030609';
    const blob = (x, y, w) => {
      const g = this.groundBelow(x, y - 2);
      const drop = Math.max(0, g - y);
      const a = Math.max(0, 0.34 - drop * 0.002) * 1;
      if (a <= 0.02) return;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.ellipse(x, g - 2, Math.max(6, w - drop * 0.025), Math.max(2, w * 0.24 - drop * 0.01), 0, 0, TAU);
      ctx.fill();
    };
    for (const e of this.enemies) if (!(e.dead && e.deathT > 0.5)) blob(e.x, e.y, e.w * 0.62);
    for (const b of this.bosses) if (!b.dead) blob(b.x, b.y, b.w * 0.46);
    ctx.restore();
  }

  collectLights() {
    const pal = this.room.palette;
    const lights = [];
    for (const d of this.room.decor || []) {
      if (d.t === 'torch') lights.push({ x: d.x, y: d.y - 44, r: 138, color: pal.glow || '#ffcf8a', strength: 0.82, flicker: true, bloom: 0.16 });
      else if (d.t === 'hearth') lights.push({ x: d.x, y: d.y - 14, r: 205, color: '#ff9a52', strength: 0.95, flicker: true, bloom: 0.2 });
      else if (d.t === 'lantern') lights.push({ x: d.x, y: d.y - 40, r: 112, color: '#ffe4a8', strength: 0.7, flicker: true, bloom: 0.16 });
      else if (d.t === 'ashpile') lights.push({ x: d.x, y: d.y - 10, r: 84, color: '#ff9c5a', strength: 0.5, flicker: true, bloom: 0.1 });
    }
    if (this.room.shrine && !this.bossFight) {
      lights.push({ x: this.room.shrine.x, y: this.room.shrine.y - 44, r: 150, color: '#8fe6ff', strength: 0.8, flicker: false, bloom: 0.15 });
    }
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      const color = pk.t === 'heart' ? '#ff8aa0' : pk.t === 'mead' ? '#ffc96b' : pk.t === 'rune_dash' ? '#9ff0ff' : '#c9b6ff';
      lights.push({ x: pk.x, y: pk.y, r: 76, color, strength: 0.55, flicker: false, bloom: 0.13 });
    }
    const p = this.player;
    if (p) {
      const low = p.hp / Math.max(1, p.hpMax) < 0.4;
      lights.push({ x: p.x, y: p.y - 26, r: 145, color: low ? '#9fc8d8' : '#bfe4f2', strength: 0.58, flicker: false, bloom: 0.055 });
      if (p.axe) lights.push({ x: p.axe.x, y: p.axe.y, r: 68, color: '#cfe8f8', strength: 0.55, flicker: false, bloom: 0.12 });
    }
    for (const pr of this.projectiles) lights.push({ x: pr.x, y: pr.y, r: 64, color: pr.color, strength: 0.7, flicker: false, bloom: 0.14 });
    for (const b of this.bosses) {
      if (b.dead) continue;
      lights.push({ x: b.x, y: b.y - (b.type === 'cairn' ? 124 : 150), r: 150, color: b.type === 'cairn' ? '#6fe4ff' : '#ff9ab8', strength: 0.62, flicker: false, bloom: 0.12 });
    }
    return lights;
  }

  draw(ctx, opts = {}) {
    if (!this.room) return;
    const cinematic = !!opts.cinematic;
    const cam = opts.cam || this.cam;
    const indoor = INDOOR_ROOMS.has(this.room.id);
    let sx = 0;
    let sy = 0;
    if (!cinematic && this.shakeT > 0) {
      const k = this.shakeT / 0.26;
      const sm = this.shakeScale ?? 1;
      sx = (Math.random() - 0.5) * this.shakeMag * k * 1.6 * sm;
      sy = (Math.random() - 0.5) * this.shakeMag * k * 1.2 * sm;
    }
    const camShake = { x: cam.x + sx, y: cam.y + sy, dx: cam.dx || 0, dy: cam.dy || 0 };

    drawBackdrop(ctx, this.room, camShake, this.time);
    drawFogBanks(ctx, this.room, camShake, this.time, this.room.id === 'fen' ? 1.4 : 1);
    if (this.wildlife) this.wildlife.drawBack(ctx, camShake, this.time);

    ctx.save();
    ctx.translate(-camShake.x, -camShake.y);

    const view = { x: camShake.x, y: camShake.y };
    drawTerrain(ctx, this.room, camShake, this.time, view);
    drawHazards(ctx, this.room, this.time);

    // doors and props
    for (const d of this.room.doors) {
      const locked = d.sealed && !this.flags[d.sealed];
      drawDoor(ctx, d, this.time, locked);
    }
    drawDecor(ctx, this.room, this.time);
    for (const l of this.room.lore) drawLoreStele(ctx, l, this.time, this.room.palette);
    if (this.room.shrine) drawShrine(ctx, this.room.shrine, this.time, this.bossFight ? false : true);

    // actors, pickups, hazards
    for (const pk of this.pickups) if (!pk.taken) drawPickup(ctx, pk, this.time);
    this.drawShadows(ctx);
    for (const n of this.npcs) n.draw(ctx, this);
    for (const e of this.enemies) e.draw(ctx);
    for (const b of this.bosses) b.draw(ctx);
    this.drawHazardFx(ctx);
    for (const pr of this.projectiles) pr.draw(ctx);
    this.player.draw(ctx, this);
    this.drawGates(ctx);
    this.particles.draw(ctx, camShake);
    ctx.restore();

    if (this.wildlife) this.wildlife.drawFront(ctx, camShake, this.time);
    drawForeground(ctx, this.room, camShake, this.time);
    this.drawAxe(ctx);
    drawDynamicLighting(ctx, this.room, camShake, this.time, this.collectLights(), this.dayPhase(), indoor);
    this.weather.draw(ctx);
    drawGrade(ctx, this.room, this.dayPhase(), indoor);
    drawVignette(ctx, 1);
    if (this.bossFight && !this.bossFight.dead) {
      // boss arena darkens at the edges
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(40,0,10,0.35)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    if (cinematic) return;
    if (!this.player.dead && this.player.hp / Math.max(1, this.player.hpMax) < 0.34) {
      const pulse = 0.14 + Math.sin(this.time * 5) * 0.06;
      const lg = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.92);
      lg.addColorStop(0, 'rgba(120,10,20,0)');
      lg.addColorStop(1, `rgba(150,16,28,${pulse})`);
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, W, H);
    }
    drawGrain(ctx, this.time);
    if (this.flashT > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.flashT;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // transition curtain
    if (this.transition) {
      ctx.save();
      ctx.globalAlpha = this.fadeAlpha;
      ctx.fillStyle = '#04060a';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      const label = ROOMS[this.transition.to]?.name;
      if (label && this.fadeAlpha > 0.6) {
        ctx.save();
        ctx.globalAlpha = clamp((this.fadeAlpha - 0.6) / 0.4, 0, 1);
        ctx.fillStyle = '#e6dcc6';
        ctx.font = "400 22px 'Cinzel', Palatino, Georgia, serif";
        ctx.textAlign = 'center';
        ctx.fillText(label.toUpperCase(), W / 2, H / 2);
        ctx.restore();
      }
    }
  }

  drawGates(ctx) {
    if (!this.gates.length) return;
    for (const g of this.gates) {
      const grad = ctx.createLinearGradient(g.x, 0, g.x + g.w, 0);
      grad.addColorStop(0, 'rgba(255,110,140,0.05)');
      grad.addColorStop(0.5, 'rgba(255,110,140,0.22)');
      grad.addColorStop(1, 'rgba(255,110,140,0.05)');
      ctx.fillStyle = grad;
      ctx.fillRect(g.x, g.y, g.w, g.h);
      ctx.strokeStyle = 'rgba(255,150,180,0.45)';
      ctx.lineWidth = 2;
      for (let y = 20; y < g.h; y += 44) {
        ctx.beginPath();
        ctx.moveTo(g.x + g.w / 2 - 8, y);
        ctx.lineTo(g.x + g.w / 2 + 8, y + 14);
        ctx.moveTo(g.x + g.w / 2 + 8, y);
        ctx.lineTo(g.x + g.w / 2 - 8, y + 14);
        ctx.stroke();
      }
    }
  }

  drawHazardFx(ctx) {
    for (const h of this.hazardFx) {
      if (h.delay > 0) {
        if (h.kind === 'rupture') {
          const a = 0.15 + Math.random() * 0.15;
          ctx.fillStyle = `rgba(255,150,120,${a})`;
          ctx.beginPath();
          ctx.ellipse(h.x, h.y - 2, 22, 5, 0, 0, TAU);
          ctx.fill();
        }
        continue;
      }
      const alpha = clamp(h.life / 0.4, 0, 1);
      if (h.kind === 'rupture') {
        const prog = 1 - h.life / h.max;
        const hh = 60 * Math.min(1, prog * 3.2);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(h.x - 22, h.y);
        ctx.lineTo(h.x - 8, h.y - hh * 0.8);
        ctx.lineTo(h.x, h.y - hh);
        ctx.lineTo(h.x + 10, h.y - hh * 0.75);
        ctx.lineTo(h.x + 22, h.y);
        ctx.closePath();
        const g = ctx.createLinearGradient(h.x, h.y - hh, h.x, h.y);
        g.addColorStop(0, '#ffd0b0');
        g.addColorStop(0.5, '#b4564a');
        g.addColorStop(1, '#3a1a1c');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#150a0c';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      } else if (h.kind === 'pool') {
        ctx.save();
        ctx.globalAlpha = clamp(h.life / 1.2, 0, 1) * 0.9;
        const g = ctx.createRadialGradient(h.x, h.y, 2, h.x, h.y, h.w / 2);
        g.addColorStop(0, 'rgba(150,255,120,0.55)');
        g.addColorStop(0.6, 'rgba(90,180,80,0.35)');
        g.addColorStop(1, 'rgba(50,100,50,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, h.w / 2, h.h / 2, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha *= 0.8;
        for (let i = 0; i < 3; i++) {
          const bx = h.x - 20 + i * 20 + Math.sin(this.time * 3 + i) * 6;
          ctx.fillStyle = 'rgba(190,255,160,0.5)';
          ctx.beginPath();
          ctx.arc(bx, h.y - 3 - Math.sin(this.time * 4 + i) * 3, 1.8, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      } else if (h.kind === 'debris') {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.life * 4);
        ctx.beginPath();
        ctx.moveTo(-11, -8);
        ctx.lineTo(8, -12);
        ctx.lineTo(12, 2);
        ctx.lineTo(2, 12);
        ctx.lineTo(-10, 6);
        ctx.closePath();
        ctx.fillStyle = '#6b5a50';
        ctx.fill();
        ctx.strokeStyle = '#1a1210';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}
