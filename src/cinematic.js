// In-engine cinematic director. Every scene is rendered from the real rooms,
// characters and painted backdrops; skipping a scene always lands in a valid state.

import {
  W, H, TAU, clamp, lerp, rgba, text, wrapText, easeOutCubic, easeInOutSine, hash,
} from './core.js';
import { drawWorldTree } from './art.js';
import { drawViking } from './actors.js';

const GOLD = '#d8bd86';
const BONE = '#efe6d2';
const BAR = 38;

const clamp01 = (v) => clamp(v, 0, 1);
const smooth = (v) => easeInOutSine(clamp01(v));
const mixCam = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) });
const camOn = (x, y) => ({ x: x - W / 2, y: y - H / 2 });

function drawWorld(ctx, game, cam, zoom = 1) {
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-W / 2, -H / 2);
  game.draw(ctx, { cinematic: true, cam });
  ctx.restore();
}

function titleCard(ctx, alpha, main, sub, y = 126) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  text(ctx, main, W / 2, y, {
    size: 38, align: 'center', color: '#f6eddb', spacing: 7, display: true, weight: '500',
    shadow: 'rgba(0,0,0,0.95)',
  });
  ctx.fillStyle = rgba(GOLD, 0.55);
  ctx.fillRect(W / 2 - 150, y + 14, 300, 1);
  text(ctx, sub, W / 2, y + 38, {
    size: 16, align: 'center', color: rgba(GOLD, 0.9), spacing: 1.8, italic: true, shadow: 'rgba(0,0,0,0.9)',
  });
  ctx.restore();
}

function softGlow(ctx, x, y, r, color, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.45, rgba(color, alpha * 0.35));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function drawOpeningMotes(ctx, t, color = '#aee6f6', count = 28) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const seed = i * 4.13;
    const x = (hash(seed) * W + Math.sin(t * 0.4 + i) * 30 + t * (6 + hash(seed + 2) * 10)) % W;
    const y = H - ((hash(seed + 3) * H + t * (10 + hash(seed + 5) * 16)) % H);
    const a = 0.15 + Math.max(0, Math.sin(t * 1.7 + seed)) * 0.35;
    ctx.fillStyle = rgba(color, a);
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + hash(seed + 6) * 1.7, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ scripts

function buildScript(kind, data) {
  if (kind === 'opening') {
    return {
      duration: 23,
      label: 'THE SAGA BEGINS',
      shots: [
        {
          dur: 5.2, fadeIn: 0.8, fadeOut: 0.7,
          title: { main: 'FROSTFALL STRAND', sub: 'Where the dead wash in', at: 0.9, until: 4.3 },
          lines: [{ at: 0.7, until: 4.8, speaker: "THE SKALD'S RECORD", text: 'The World Tree is dying, and the nine realms are coming loose.' }],
          render(ctx, c, k, lt, game) {
            const cam = { x: lerp(-14, 430, smooth(k)), y: 18 };
            drawWorld(ctx, game, cam, lerp(1.04, 1.1, k));
            drawOpeningMotes(ctx, c.t);
          },
        },
        {
          dur: 5.0, fadeIn: 0.6, fadeOut: 0.6,
          lines: [{ at: 0.5, until: 4.5, speaker: "THE SKALD'S RECORD", text: 'You were exiled for an oath you kept.' }],
          render(ctx, c, k, lt, game) {
            const cam = { x: -329 + k * 7, y: 181 - k * 5 };
            drawWorld(ctx, game, cam, lerp(2.45, 2.9, smooth(k)));
            // breath mist and rim light near the close-up figure
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 3; i++) {
              const ph = (c.t * 0.55 + i * 0.33) % 1;
              const a = Math.sin(ph * Math.PI) * 0.12;
              ctx.fillStyle = rgba('#d8eef7', a);
              ctx.beginPath();
              ctx.ellipse(500 + ph * 46, 236 - ph * 20, 6 + ph * 16, 3 + ph * 7, -0.2, 0, TAU);
              ctx.fill();
            }
            ctx.restore();
            // cold rim light on the oath-keeper's helm
            softGlow(ctx, 436, 206, 110, '#7fd8e8', 0.07);
            drawOpeningMotes(ctx, c.t + 4, '#bfe4f2', 18);
          },
        },
        {
          dur: 5.0, fadeIn: 0.6, fadeOut: 0.6,
          lines: [{ at: 0.5, until: 4.5, speaker: "THE SKALD'S RECORD", text: 'The gods are gone. The dead are not.' }],
          render(ctx, c, k, lt, game) {
            const cam = { x: lerp(520, 780, smooth(k)), y: 22 };
            drawWorld(ctx, game, cam, 1.08);
            // wind-driven snow and a cold sun break on the horizon
            softGlow(ctx, 690 - k * 40, 150, 150, '#7fd8e8', 0.1);
            drawOpeningMotes(ctx, c.t + 9, '#d4ecf6', 42);
          },
        },
        {
          dur: 5.2, fadeIn: 0.6, fadeOut: 0.6,
          lines: [{ at: 0.6, until: 4.6, speaker: "THE SKALD'S RECORD", text: 'Now you must keep it again.' }],
          render(ctx, c, k, lt, game) {
            const zoom = 1.1;
            const actorX = lerp(420, 950, smooth(k));
            const cam = { x: actorX - 418, y: 22 };
            drawWorld(ctx, game, cam, zoom);
            // The oath-keeper runs east through the frame while the shore slides past.
            const sx = (actorX - cam.x - W / 2) * zoom + W / 2;
            const sy = (480 - cam.y - H / 2) * zoom + H / 2;
            ctx.save();
            ctx.fillStyle = 'rgba(3,6,10,0.35)';
            ctx.beginPath();
            ctx.ellipse(sx, sy - 2, 22, 5.5, 0, 0, TAU);
            ctx.fill();
            ctx.restore();
            drawViking(ctx, {
              x: sx, y: sy, facing: 1, state: 'run', t: c.t, runPhase: c.t * 9.2,
              atkP: 0, landT: 0, hurtT: 0, flash: 0, oath: 0.25, deathT: 0,
            });
            drawOpeningMotes(ctx, c.t + 14, '#d4ecf6', 30);
          },
        },
        {
          dur: 2.6, fadeIn: 0.6, fadeOut: 0.8,
          title: { main: 'KEEP THE OATH', sub: 'The road east is waiting', at: 0.55, until: 2.15, y: 214 },
          render(ctx, c, k) {
            ctx.fillStyle = '#04070b';
            ctx.fillRect(0, 0, W, H);
            softGlow(ctx, W / 2, H * 0.42, 280, '#4f9ab8', 0.16);
            drawOpeningMotes(ctx, c.t, '#bfe4f2', 24);
            ornamentLine(ctx, W / 2, H * 0.58, 260);
          },
        },
      ],
    };
  }

  if (kind === 'bossCairn' || kind === 'bossHrimnir') {
    const cairn = kind === 'bossCairn';
    return {
      duration: cairn ? 3.9 : 4.3,
      label: cairn ? 'THE FALLEN HALL' : "HRÍMNIR'S ROOT",
      boss: data.boss,
      shots: [{
        dur: cairn ? 3.9 : 4.3, fadeIn: 0.35, fadeOut: 0.45,
        lines: cairn
          ? [{ at: 0.7, until: 3.6, speaker: 'THE CAIRN WARDEN', text: 'Keeper of a grave that was never filled.' }]
          : [
              { at: 0.6, until: 2.35, speaker: 'THE RUNES', text: 'It has no name the gods would speak. They call it Hrímnir.' },
              { at: 2.4, until: 4.05, speaker: 'THE RUNES', text: 'The Winter That Wakes. The thing that eats the end.' },
            ],
        render(ctx, c, k, lt, game) {
          const b = data.boss;
          if (!b || !game.room) return;
          const focusY = b.y - (cairn ? 105 : 135);
          if (cairn) {
            const cam = mixCam(camOn(b.x + 70, focusY + 8), camOn(b.x, focusY), smooth(k));
            drawWorld(ctx, game, cam, lerp(1.08, 1.3, smooth(k)));
            // cold ember streaks frame the guardian
            softGlow(ctx, W * 0.5, H * 0.55, 210, '#6fe4ff', 0.07 + Math.sin(lt * 3) * 0.02);
          } else {
            const cam = mixCam(camOn(b.x + 35, focusY + 22), camOn(b.x, focusY), smooth(k));
            drawWorld(ctx, game, cam, lerp(0.98, 1.14, smooth(k)));
            softGlow(ctx, W * 0.5, H * 0.52, 280, '#ff8fb0', 0.08 + Math.sin(lt * 2.4) * 0.025);
          }
          // rising motes in the foreground
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 16; i++) {
            const sd = i * 2.31;
            const x = (hash(sd) * W + Math.sin(c.t + i) * 20) % W;
            const y = H - ((hash(sd + 2) * H + c.t * (18 + hash(sd + 4) * 22)) % (H + 60)) + 20;
            ctx.fillStyle = rgba(cairn ? '#9fe8ff' : '#ff9ab8', 0.2 + hash(sd + 7) * 0.25);
            ctx.fillRect(x, y, 1.6, 1.6);
          }
          ctx.restore();
        },
      }],
    };
  }

  if (kind === 'rune') {
    return {
      duration: 5.6,
      label: 'THE HOLLOW BARROW',
      shots: [{
        dur: 5.6, fadeIn: 0.4, fadeOut: 0.5,
        title: { main: 'QUICK STEP', sub: 'Rune of the oath-keeper', at: 1.1, until: 4.9 },
        lines: [
          { at: 0.4, until: 2.6, speaker: 'THE RUNE', text: 'Blood of the oath-keeper. You have learned to move between dangers.' },
          { at: 2.9, until: 5.3, speaker: 'THE RUNE', text: 'Press SHIFT to dash. Nothing in the dark can hold you.' },
        ],
        render(ctx, c, k, lt, game) {
          const p = game.player;
          const cam = mixCam(camOn(p.x + 20, p.y - 70), camOn(p.x, p.y - 55), smooth(k));
          drawWorld(ctx, game, cam, lerp(1.12, 1.62, smooth(k)));
          const cx = W / 2;
          const cy = H / 2 + 26;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const pulse = 0.5 + Math.sin(c.t * 4) * 0.2;
          for (let r = 0; r < 3; r++) {
            const rad = 46 + r * 34 + ((c.t * 46 + r * 22) % 60);
            ctx.strokeStyle = rgba('#9fe8ff', (1 - ((c.t * 46 + r * 22) % 60) / 60) * 0.3 * pulse + 0.08);
            ctx.lineWidth = 2 - r * 0.4;
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, TAU);
            ctx.stroke();
          }
          for (let i = 0; i < 6; i++) {
            const a = c.t * 1.8 + i * (TAU / 6);
            const rr = 72 + Math.sin(c.t * 2 + i) * 8;
            const x = cx + Math.cos(a) * rr;
            const y = cy + Math.sin(a) * rr * 0.72;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(a + Math.PI / 4);
            ctx.fillStyle = rgba('#c9f6ff', 0.55 * pulse);
            ctx.fillRect(-4, -4, 8, 8);
            ctx.restore();
          }
          ctx.restore();
          softGlow(ctx, cx, cy, 190, '#7fe0ff', 0.1 + pulse * 0.04);
        },
      }],
    };
  }

  if (kind === 'endingTake' || kind === 'endingRelease') {
    const take = kind === 'endingTake';
    const color = take ? '#9fe8ff' : '#ffc98a';
    return {
      duration: 13.4,
      label: take ? 'THE OATH CARRIED' : 'THE OATH RELEASED',
      shots: [
        {
          dur: 7.0, fadeIn: 0.7, fadeOut: 0.9,
          lines: take
            ? [
                { at: 0.5, until: 3.0, speaker: 'THE ROOT', text: 'You take the root into your chest.' },
                { at: 3.1, until: 5.5, speaker: 'THE ROOT', text: 'It does not hurt. It remembers.' },
                { at: 5.6, until: 6.9, speaker: 'THE ROOT', text: 'The tree stops dying because you become the reason it lives.' },
              ]
            : [
                { at: 0.5, until: 3.0, speaker: 'THE ROOT', text: 'You let the root go.' },
                { at: 3.1, until: 5.5, speaker: 'THE ROOT', text: 'The tree sighs once, and the nine realms come apart.' },
                { at: 5.6, until: 6.9, speaker: 'THE ROOT', text: 'No fire. Only a long, quiet falling away.' },
              ],
          render(ctx, c, k, lt, game) {
            const p = game.player;
            const cam = mixCam(camOn(p.x + (take ? -20 : 30), p.y - 120), camOn(p.x, p.y - 105), smooth(k));
            drawWorld(ctx, game, cam, lerp(take ? 1.35 : 1.28, 1.05, smooth(k)));
            const pulse = 0.5 + Math.sin(c.t * (take ? 3 : 2.2)) * 0.22;
            softGlow(ctx, W * 0.5, H * 0.46, 250, color, 0.09 + pulse * 0.07);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 26; i++) {
              const sd = i * 3.37;
              const rise = (c.t * (22 + hash(sd + 2) * 36) + hash(sd) * H) % (H + 80);
              const x = (hash(sd + 4) * W + Math.sin(c.t * 0.6 + i) * 24 + W) % W;
              const y = H + 30 - rise;
              ctx.fillStyle = rgba(color, (take ? 0.3 : 0.4) * (0.5 + hash(sd + 6) * 0.5));
              ctx.beginPath();
              ctx.arc(x, y, 0.8 + hash(sd + 8) * 2.2, 0, TAU);
              ctx.fill();
            }
            ctx.restore();
          },
        },
        {
          dur: 6.4, fadeIn: 0.7, fadeOut: 0.8, world: false,
          title: { main: take ? 'THE OATH CARRIED' : 'THE OATH RELEASED', sub: take ? 'A heart of stone and sap, beating under a frozen kingdom' : 'You were the last oath. Now you are only a story the snow tells.', at: 1.1, until: 5.9 },
          render(ctx, c, k, lt) {
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, take ? '#081722' : '#170d0b');
            g.addColorStop(0.55, take ? '#0d2432' : '#22120d');
            g.addColorStop(1, '#04060a');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);
            // the World Tree on the horizon
            const fade = take ? 0.5 : clamp(1 - lt / 4.2, 0, 1) * 0.45;
            const grow = take ? 1.22 + lt * 0.028 : 1.4 - lt * 0.018;
            ctx.save();
            ctx.globalAlpha = fade;
            const pal = { rim: take ? '#a8ecff' : '#ffc98a' };
            drawWorldTree(ctx, W * 0.5 - 10, H * 0.88, grow, pal, 0.85, c.t);
            ctx.restore();
            softGlow(ctx, W / 2, H * 0.56, 270, color, take ? 0.12 + Math.sin(c.t * 2.8) * 0.05 : Math.max(0, 0.18 - lt * 0.025));
            // motes: steady glow when carried, rising embers when released
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < 64; i++) {
              const sd = i * 5.11;
              const sx = W * 0.5 + (hash(sd) - 0.5) * (take ? 360 : 620);
              const spread = take ? 1 : 0.35 + lt * 0.22;
              const speed = take ? 10 + hash(sd + 2) * 18 : 26 + hash(sd + 2) * 60;
              const rise = (hash(sd + 3) * H + lt * speed) % H;
              const x = sx + Math.sin(lt * 0.7 + i) * (take ? 22 : 44 * spread);
              const y = H - rise;
              ctx.fillStyle = rgba(color, (take ? 0.26 : 0.55) * (0.4 + hash(sd + 5) * 0.6) * (take ? 1 : clamp(1.2 - lt / 5, 0, 1)));
              ctx.beginPath();
              ctx.arc(x, y, 0.8 + hash(sd + 7) * 2.2, 0, TAU);
              ctx.fill();
            }
            ctx.restore();
            // silhouette of the shore below
            ctx.fillStyle = 'rgba(2,4,7,0.88)';
            ctx.beginPath();
            ctx.moveTo(0, H);
            for (let x = 0; x <= W; x += 30) {
              ctx.lineTo(x, H - 44 - Math.abs(Math.sin(x * 0.006 + 1.2)) * 34 - Math.sin(x * 0.021) * 8);
            }
            ctx.lineTo(W, H);
            ctx.closePath();
            ctx.fill();
          },
        },
      ],
    };
  }

  // Unknown scene: a short, safe title fade so progression can never break.
  return {
    duration: 1.2,
    label: 'THE SAGA',
    shots: [{ dur: 1.2, render(ctx, c, k) { ctx.fillStyle = '#04060a'; ctx.fillRect(0, 0, W, H); } }],
  };
}

function ornamentLine(ctx, x, y, w) {
  ctx.save();
  const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, rgba(GOLD, 0));
  g.addColorStop(0.5, rgba(GOLD, 0.6));
  g.addColorStop(1, rgba(GOLD, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - w / 2, y, w, 1);
  ctx.restore();
}

// ------------------------------------------------------------------ director

export class Cinematics {
  constructor() {
    this.cur = null;
    this.t = 0;
  }

  get active() {
    return !!this.cur;
  }

  play(kind, game, data, onDone) {
    const script = buildScript(kind, data || {});
    this.cur = { kind, game, data: data || {}, script, onDone, t: 0, total: script.duration, finished: false, skipLock: 0.5 };
  }

  update(dt, game) {
    const c = this.cur;
    if (!c) return;
    c.t += dt;
    c.skipLock = Math.max(0, c.skipLock - dt);
    if (game) game.updateAmbient(dt);
    if (c.data && c.data.boss && (c.kind === 'bossCairn' || c.kind === 'bossHrimnir')) {
      c.data.boss.eyeGlow = clamp(c.t / 1.3, 0, 1);
      c.data.boss.mouth = 0.3 + Math.sin(c.t * 3) * 0.2;
    }
    if (c.t >= c.total) this.finish();
  }

  finish() {
    const c = this.cur;
    if (!c || c.finished) return;
    c.finished = true;
    this.cur = null;
    if (typeof c.onDone === 'function') c.onDone();
  }

  skip() {
    const c = this.cur;
    if (!c || c.t < c.skipLock) return false;
    this.finish();
    return true;
  }

  draw(ctx, game) {
    const c = this.cur;
    if (!c) return;
    let acc = 0;
    let shot = c.script.shots[c.script.shots.length - 1];
    let localT = c.t - acc;
    for (const s of c.script.shots) {
      if (c.t < acc + s.dur) {
        shot = s;
        localT = c.t - acc;
        break;
      }
      acc += s.dur;
    }
    const k = clamp01(localT / shot.dur);

    // scene
    if (shot.world !== false) {
      shot.render(ctx, c, k, localT, game);
    } else {
      shot.render(ctx, c, k, localT, game);
    }

    // shot-local fade
    const fi = shot.fadeIn ?? 0.5;
    const fo = shot.fadeOut ?? 0.5;
    const fade = Math.max(1 - clamp01(localT / Math.max(0.01, fi)), 1 - clamp01((shot.dur - localT) / Math.max(0.01, fo)));
    if (fade > 0.001) {
      ctx.save();
      ctx.fillStyle = `rgba(4,6,10,${fade})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // title card inside the shot
    if (shot.title && localT >= shot.title.at && localT <= shot.title.until) {
      const a = Math.min(1, (localT - shot.title.at) / 0.5) * Math.min(1, (shot.title.until - localT) / 0.5);
      titleCard(ctx, clamp01(a), shot.title.main, shot.title.sub, shot.title.y ?? 126);
    }

    // letterbox
    const barK = easeOutCubic(clamp01(c.t / 0.55)) * easeOutCubic(clamp01((c.total - c.t) / 0.5));
    const bh = BAR * barK;
    if (bh > 0.5) {
      ctx.save();
      ctx.fillStyle = '#020305';
      ctx.fillRect(0, 0, W, bh);
      ctx.fillRect(0, H - bh, W, bh);
      ctx.fillStyle = rgba(GOLD, 0.22);
      ctx.fillRect(0, bh, W, 1);
      ctx.fillRect(0, H - bh - 1, W, 1);
      if (bh > 28) {
        ctx.globalAlpha = clamp((bh - 28) / 8, 0, 1);
        text(ctx, c.script.label || 'THE LAST OATH', 26, 24, { size: 9, color: rgba(GOLD, 0.62), spacing: 2.8, display: true });
        text(ctx, 'RAGNARÖK  ·  THE LAST OATH', W - 26, 24, { size: 9, align: 'right', color: 'rgba(200,208,216,0.34)', spacing: 2.2, display: true });
      }
      ctx.restore();
    }

    // subtitles
    if (shot.lines) {
      for (const ln of shot.lines) {
        if (localT < ln.at || localT > ln.until) continue;
        const a = Math.min(1, (localT - ln.at) / 0.35) * Math.min(1, (ln.until - localT) / 0.35);
        ctx.save();
        ctx.globalAlpha = clamp01(a);
        const plate = ctx.createLinearGradient(0, H - 142, 0, H - BAR);
        plate.addColorStop(0, 'rgba(3,5,9,0)');
        plate.addColorStop(0.5, 'rgba(3,5,9,0.62)');
        plate.addColorStop(1, 'rgba(3,5,9,0.72)');
        ctx.fillStyle = plate;
        ctx.fillRect(0, H - 142, W, 104);
        text(ctx, ln.speaker, W / 2, H - 100, { size: 10, align: 'center', color: rgba(GOLD, 0.85), spacing: 3.2, display: true });
        const shown = ln.text.slice(0, Math.max(0, Math.floor((localT - ln.at) * 48)));
        const rows = wrapText(ctx, shown, 760, 20);
        rows.slice(0, 2).forEach((row, i) => {
          text(ctx, row, W / 2, H - 75 + i * 24, {
            size: 20, align: 'center', color: '#f1e9da', shadow: 'rgba(0,0,0,0.95)',
          });
        });
        ctx.restore();
      }
    }

    // skip hint
    if (c.t > 0.7) {
      const a = 0.42 + Math.sin(c.t * 2.4) * 0.1;
      text(ctx, 'ENTER  SKIP', W - 26, H - 13, { size: 9, align: 'right', color: `rgba(214,222,228,${a})`, spacing: 2.2, display: true });
    }

    // end fade
    const endFade = clamp01((c.t - (c.total - 0.65)) / 0.65);
    if (endFade > 0.001) {
      ctx.fillStyle = `rgba(4,6,10,${endFade})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
}
