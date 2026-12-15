// Interface painting: title, HUD, dialogue, menus, settings, map, endings.

import {
  W, H, TAU, clamp, lerp, rgba, text, wrapText, easeOutCubic, hash, rrect,
  DISPLAY_FONT, BODY_FONT,
} from './core.js';
import { IMAGES, drawVignette } from './art.js';
import { insightOf, totalStudyEntries } from './study.js';
import { Input, keyLabel, REMAP_ACTIONS, DEFAULT_BINDINGS } from './input.js';

const GOLD = '#d8bd86';
const BONE = '#e9e2d2';
const DIM = '#98a3aa';
const CYAN = '#9fe8ff';

function panel(ctx, x, y, w, h, alpha = 0.9) {
  ctx.save();
  rrect(ctx, x, y, w, h, 4);
  ctx.clip();
  const base = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
  base.addColorStop(0, rgba('#111a25', alpha));
  base.addColorStop(0.45, rgba('#0a1018', Math.min(1, alpha + 0.03)));
  base.addColorStop(1, rgba('#05080d', Math.min(1, alpha + 0.05)));
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  const sheen = ctx.createLinearGradient(x, y, x, y + 62);
  sheen.addColorStop(0, 'rgba(216,189,134,0.11)');
  sheen.addColorStop(1, 'rgba(216,189,134,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, 62);
  const side = ctx.createLinearGradient(x, y, x + w, y);
  side.addColorStop(0, 'rgba(0,0,0,0.18)');
  side.addColorStop(0.2, 'rgba(0,0,0,0)');
  side.addColorStop(0.8, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = side;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.save();
  rrect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 4);
  ctx.strokeStyle = 'rgba(216,189,134,0.32)';
  ctx.lineWidth = 1;
  ctx.stroke();
  rrect(ctx, x + 5.5, y + 5.5, w - 11, h - 11, 2);
  ctx.strokeStyle = 'rgba(216,189,134,0.1)';
  ctx.stroke();
  // corner brackets
  ctx.strokeStyle = 'rgba(232,207,154,0.8)';
  ctx.lineWidth = 1.6;
  const c = 13;
  for (const [cx, cy, dx, dy] of [
    [x + 2, y + 2, 1, 1], [x + w - 2, y + 2, -1, 1], [x + 2, y + h - 2, 1, -1], [x + w - 2, y + h - 2, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * c, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * c);
    ctx.stroke();
  }
  ctx.restore();
}

function ornament(ctx, x, y, w, color = GOLD, alpha = 0.7) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  const g = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.5, rgba(color, 0.9));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - w / 2, y - 0.5, w, 1);
  ctx.fillStyle = rgba('#0a1018', 0.95);
  ctx.beginPath();
  ctx.arc(x, y, 8, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, y - 5.5);
  ctx.lineTo(x + 5.5, y);
  ctx.lineTo(x, y + 5.5);
  ctx.lineTo(x - 5.5, y);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = rgba(color, 0.8);
  ctx.fillRect(x - 1, y - 1, 2, 2);
  ctx.restore();
}

function drawButton(ctx, label, x, y, selected, t, small = false, width = 320) {
  const size = small ? 15 : 20;
  ctx.save();
  if (selected) {
    const pulse = 0.6 + Math.sin(t * 3.2) * 0.22;
    rrect(ctx, x - width / 2, y - size - 8, width, size + 18, 2);
    const bg = ctx.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
    bg.addColorStop(0, 'rgba(216,189,134,0.02)');
    bg.addColorStop(0.5, `rgba(216,189,134,${0.08 + pulse * 0.05})`);
    bg.addColorStop(1, 'rgba(216,189,134,0.02)');
    ctx.fillStyle = bg;
    ctx.fill();
    const edge = ctx.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
    edge.addColorStop(0, rgba(GOLD, 0));
    edge.addColorStop(0.5, rgba(GOLD, 0.4 + pulse * 0.3));
    edge.addColorStop(1, rgba(GOLD, 0));
    ctx.fillStyle = edge;
    ctx.fillRect(x - width / 2 + 10, y - size - 9, width - 20, 1);
    ctx.fillRect(x - width / 2 + 10, y + 9, width - 20, 1);
  }
  text(ctx, label, x, y, {
    size, align: 'center', color: selected ? BONE : 'rgba(178,188,194,0.78)',
    spacing: small ? 2.4 : 3.8, display: true, weight: selected ? '600' : '500',
    shadow: selected ? 'rgba(0,0,0,0.85)' : null,
  });
  if (selected) {
    ctx.font = `600 ${size}px ${DISPLAY_FONT}`;
    const tw = ctx.measureText(label).width + Math.max(0, label.length - 1) * (small ? 2.4 : 3.8);
    const bx = x - tw / 2 - 26;
    ctx.fillStyle = rgba(GOLD, 0.9);
    const d = 4 + Math.sin(t * 4) * 1.2;
    ctx.beginPath();
    ctx.moveTo(bx - d, y - size * 0.42);
    ctx.lineTo(bx + d * 0.6, y - size * 0.42);
    ctx.lineTo(bx - d * 0.2, y + 1.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawTitle(ctx, t, sel, items, saveInfo = '', stats = null) {
  const img = IMAGES['bg/strand'];
  ctx.save();
  ctx.fillStyle = '#05080d';
  ctx.fillRect(0, 0, W, H);

  if (img && img.complete) {
    const scale = Math.max((W * 1.16) / img.width, (H * 1.18) / img.height);
    const iw = img.width * scale;
    const ih = img.height * scale;
    const ox = (W - iw) / 2 + Math.sin(t * 0.045) * 26 - 10;
    const oy = (H - ih) / 2 + Math.cos(t * 0.035) * 10 - 8;
    ctx.drawImage(img, ox, oy, iw, ih);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1b2c');
    g.addColorStop(0.6, '#132a3d');
    g.addColorStop(1, '#05080d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // atmospheric wash and readable lower field
  const wash = ctx.createLinearGradient(0, 0, 0, H);
  wash.addColorStop(0, 'rgba(6,12,22,0.58)');
  wash.addColorStop(0.42, 'rgba(5,10,18,0.18)');
  wash.addColorStop(0.72, 'rgba(4,7,12,0.66)');
  wash.addColorStop(1, 'rgba(3,5,9,0.96)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, W, H);
  const side = ctx.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, 'rgba(3,6,10,0.55)');
  side.addColorStop(0.35, 'rgba(3,6,10,0)');
  side.addColorStop(0.75, 'rgba(3,6,10,0.05)');
  side.addColorStop(1, 'rgba(3,6,10,0.58)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, W, H);

  // aurora ribbons drifting above the horizon
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let b = 0; b < 3; b++) {
    const yb = 58 + b * 27;
    ctx.beginPath();
    ctx.moveTo(-30, yb + 40);
    for (let x = -30; x <= W + 30; x += 24) {
      ctx.lineTo(x, yb + Math.sin(x * 0.006 + t * 0.24 + b * 1.7) * 20 + Math.sin(x * 0.013 - t * 0.17) * 8);
    }
    ctx.lineTo(W + 30, yb + 96);
    ctx.lineTo(-30, yb + 96);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, yb - 20, 0, yb + 96);
    g.addColorStop(0, rgba(b === 1 ? '#70e0c8' : '#66b8f0', 0.11 - b * 0.02));
    g.addColorStop(1, 'rgba(80,180,230,0)');
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.restore();

  // snow drifting through the foreground
  for (let i = 0; i < 54; i++) {
    const seed = i * 7.13;
    const x = (hash(seed) * (W + 60) + t * (8 + hash(seed + 2) * 18)) % (W + 60) - 30;
    const y = H - ((t * (14 + hash(seed + 3) * 28) + hash(seed + 4) * H) % (H + 20));
    const a = 0.1 + (Math.sin(t * 1.6 + seed) * 0.5 + 0.5) * 0.32;
    ctx.fillStyle = rgba('#e4f2fa', a);
    ctx.beginPath();
    ctx.arc(x + Math.sin(t + seed) * 8, y, 0.8 + hash(seed + 5) * 1.3, 0, TAU);
    ctx.fill();
  }
  // two ravens crossing the far sky
  for (let i = 0; i < 2; i++) {
    const rx = ((t * (14 + i * 5) + i * 330) % (W + 140)) - 70;
    const ry = 104 + i * 34 + Math.sin(t * 0.8 + i * 2) * 9;
    const f = Math.sin(t * 6 + i * 1.7);
    ctx.save();
    ctx.translate(rx, ry);
    ctx.scale(1.2 - i * 0.25, 1.2 - i * 0.25);
    ctx.fillStyle = 'rgba(8,12,17,0.75)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 1.8, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-1, -1); ctx.quadraticCurveTo(-8, -3 - f * 4, -15, -2 + f * 2); ctx.quadraticCurveTo(-7, 1, -1, 1.2); ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1, -1); ctx.quadraticCurveTo(8, -3 - f * 4, 15, -2 + f * 2); ctx.quadraticCurveTo(7, 1, 1, 1.2); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // title lockup
  const titleY = 152;
  text(ctx, 'THE SAGA OF THE LAST OATH-KEEPER', W / 2, titleY - 68, {
    size: 10, align: 'center', color: rgba(GOLD, 0.68), spacing: 5, display: true,
  });
  text(ctx, 'RAGNARÖK', W / 2, titleY, {
    size: 78, align: 'center', color: '#f3ead9', spacing: 15, display: true, weight: '500',
    shadow: 'rgba(0,0,0,0.9)',
  });
  const underline = ctx.createLinearGradient(W / 2 - 240, 0, W / 2 + 240, 0);
  underline.addColorStop(0, 'rgba(216,189,134,0)');
  underline.addColorStop(0.5, 'rgba(216,189,134,0.6)');
  underline.addColorStop(1, 'rgba(216,189,134,0)');
  ctx.fillStyle = underline;
  ctx.fillRect(W / 2 - 240, titleY + 15, 480, 1);
  text(ctx, 'THE LAST OATH', W / 2, titleY + 44, {
    size: 19, align: 'center', color: GOLD, spacing: 11, display: true, weight: '500',
    shadow: 'rgba(0,0,0,0.8)',
  });
  ornament(ctx, W / 2, titleY + 68, 300, GOLD, 0.8);

  const baseY = 326;
  items.forEach((label, i) => {
    drawButton(ctx, label, W / 2, baseY + i * 43, sel === i, t, false, 330);
  });

  // save summary plaque
  if (saveInfo) {
    const y = baseY + items.length * 43 + 8;
    ctx.save();
    const a = 0.6 + Math.sin(t * 1.8) * 0.08;
    ctx.fillStyle = 'rgba(8,13,19,0.5)';
    rrect(ctx, W / 2 - 215, y - 14, 430, 27, 2);
    ctx.fill();
    ctx.strokeStyle = rgba(GOLD, 0.18);
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, saveInfo, W / 2, y + 4, { size: 12, align: 'center', color: rgba('#cbd5db', a), spacing: 1.4, italic: true });
    ctx.restore();
  }

  text(ctx, 'Walk the broken realms. Keep the oath. Choose what the tree becomes.', W / 2, H - 62, {
    size: 16, align: 'center', color: 'rgba(220,226,232,0.7)', spacing: 0.4, italic: true,
    shadow: 'rgba(0,0,0,0.8)',
  });
  text(ctx, '↑ ↓  choose     ENTER  confirm     click  select', W / 2, H - 36, {
    size: 10, align: 'center', color: 'rgba(190,202,210,0.46)', spacing: 2.4,
  });
  if (stats) {
    text(ctx, stats, W - 26, H - 20, { size: 10, align: 'right', color: 'rgba(190,202,210,0.36)', spacing: 1.2 });
  }
  text(ctx, 'v2.0  ·  THE STUDY EDITION', 26, H - 20, { size: 9, color: 'rgba(190,202,210,0.28)', spacing: 1.8, display: true });
  drawVignette(ctx, 1);
  ctx.restore();
}

function heartIcon(ctx, x, y, filled, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-11, -1, -7, -10, 0, -4.5);
  ctx.bezierCurveTo(7, -10, 11, -1, 0, 7);
  ctx.closePath();
  if (filled) {
    const g = ctx.createLinearGradient(0, -8, 0, 8);
    g.addColorStop(0, '#f2aaaa');
    g.addColorStop(0.5, '#c34a4a');
    g.addColorStop(1, '#7d2222');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#2a0f12';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,225,225,0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.quadraticCurveTo(-7, 0, -2, 3);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(14,18,24,0.62)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,190,180,0.36)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}

function meadIcon(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-5, -7);
  ctx.quadraticCurveTo(0, -10, 5, -7);
  ctx.quadraticCurveTo(4, 4, 2, 7);
  ctx.lineTo(-3, 7);
  ctx.quadraticCurveTo(-5, 2, -5, -7);
  ctx.closePath();
  if (filled) {
    const g = ctx.createLinearGradient(0, -8, 0, 8);
    g.addColorStop(0, '#e8c07a');
    g.addColorStop(1, '#8a5a2a');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#2a1a0c';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f7e4b4';
    ctx.fillRect(-5, -8, 10, 2.5);
  } else {
    ctx.fillStyle = 'rgba(14,18,24,0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,190,180,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function axeIcon(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = filled ? 1 : 0.3;
  ctx.strokeStyle = filled ? '#7a5730' : 'rgba(200,190,180,0.6)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-1, -6);
  ctx.lineTo(-1, 6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1, -6);
  ctx.quadraticCurveTo(8, -4, 6, 2);
  ctx.lineTo(0, 1);
  ctx.closePath();
  ctx.fillStyle = filled ? '#dfe8ef' : 'rgba(120,130,140,0.4)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#2b333a' : 'rgba(160,160,160,0.35)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
}

function hasDashPill(game) {
  return !!game.hasDash;
}

function diamond(ctx, x, y, r, fill, stroke = null) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function drawHUD(ctx, game, t) {
  const p = game.player;
  ctx.save();

  const uiS = clamp(Number(game.uiScale) || 1, 0.85, 1.3);
  // vitality plate (top-left cluster scales around its corner)
  ctx.save();
  ctx.translate(18, 16);
  ctx.scale(uiS, uiS);
  ctx.translate(-18, -16);
  const plateW = Math.max(176, 44 + p.hpMax * 22);
  const plateH = 78;
  const pg = ctx.createLinearGradient(22, 18, 22 + plateW, 18 + plateH);
  pg.addColorStop(0, 'rgba(5,9,14,0.72)');
  pg.addColorStop(0.7, 'rgba(5,9,14,0.42)');
  pg.addColorStop(1, 'rgba(5,9,14,0)');
  ctx.fillStyle = pg;
  rrect(ctx, 18, 16, plateW + 26, plateH, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(216,189,134,0.35)';
  ctx.fillRect(22, 18, 2, 56);

  const hx = 38;
  const hy = 38;
  for (let i = 0; i < p.hpMax; i++) {
    const low = i === Math.max(0, p.hp - 1) && p.hp / p.hpMax < 0.4;
    heartIcon(ctx, hx + i * 22, hy + (low ? Math.sin(t * 7) * 1.2 : 0), i < p.hp);
  }
  for (let i = 0; i < p.meadMax; i++) meadIcon(ctx, hx + 4 + i * 18, hy + 25, i < p.mead);
  const axeX = hx + 4 + p.meadMax * 18 + 12;
  for (let i = 0; i < (p.axeMax || 0); i++) axeIcon(ctx, axeX + i * 17, hy + 25, i < p.axes);

  {
    const hasShards = game.shards > 0;
    ctx.save();
    ctx.translate(30, 75);
    diamond(ctx, 0, 0, 6, hasShards ? 'rgba(200,180,255,0.9)' : 'rgba(150,160,175,0.45)', hasShards ? 'rgba(255,255,255,0.55)' : 'rgba(200,210,220,0.25)');
    ctx.restore();
    text(ctx, String(game.shards), 43, 80, {
      size: 13, color: hasShards ? 'rgba(224,218,236,0.86)' : 'rgba(160,172,182,0.5)', weight: '500',
    });
  }
  ctx.restore();

  // ability pills — key names follow the player's bindings. Hidden while touch
  // controls are on screen because the touch pad carries its own buttons.
  if (!game.touchUi) {
    ctx.save();
    ctx.translate(24, H - 10);
    ctx.scale(uiS, uiS);
    ctx.translate(-24, -(H - 10));
    const kl = (a) => keyLabel(Input.primaryCode(a));
    const abil = [['STUDY', kl('study'), true], ['AXE', kl('throw'), true]];
    if (hasDashPill(game)) abil.push(['DASH', kl('dash'), true]);
    if (game.hasDoubleJump) abil.push(["WOLF'S LEAP", `${kl('jump')} x2`, true]);
    if (game.hasNova) abil.push(['RUNE NOVA', game.player.novaCd > 0.05 ? `${Math.ceil(game.player.novaCd)}s` : kl('special'), true]);
    let ay = H - 30;
    for (const [name, key] of abil.reverse()) {
      ctx.fillStyle = 'rgba(6,10,15,0.5)';
      rrect(ctx, 24, ay - 14, 176, 21, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(216,189,134,0.4)';
      ctx.fillRect(24, ay - 14, 2, 21);
      text(ctx, name, 34, ay + 1, { size: 10, color: 'rgba(200,224,236,0.72)', spacing: 1.6, display: true });
      text(ctx, key, 190, ay + 1, { size: 10, align: 'right', color: 'rgba(200,212,220,0.44)', spacing: 1.2, display: true });
      ay -= 25;
    }
    ctx.restore();
  }

  // oath objective (top-right cluster scales around its corner)
  ctx.save();
  ctx.translate(W - 26, 18);
  ctx.scale(uiS, uiS);
  ctx.translate(-(W - 26), -18);
  const obj = game.objective ? game.objective() : '';
  if (obj) {
    ctx.font = `500 15px ${BODY_FONT}`;
    const tw = Math.min(360, ctx.measureText(obj).width + 28);
    const ox = W - 26 - tw;
    const og = ctx.createLinearGradient(ox, 20, W - 26, 80);
    og.addColorStop(0, 'rgba(5,9,14,0)');
    og.addColorStop(0.35, 'rgba(5,9,14,0.52)');
    og.addColorStop(1, 'rgba(5,9,14,0.62)');
    ctx.fillStyle = og;
    rrect(ctx, ox - 12, 18, tw + 22, 68, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(216,189,134,0.5)';
    ctx.fillRect(W - 28, 22, 2, 44);
    diamond(ctx, W - 62, 34, 4.5, rgba(GOLD, 0.9), null);
    const diffTag = game.difficulty ? `  ·  ${String(game.difficulty).toUpperCase()}` : '';
    text(ctx, 'OATH' + diffTag, W - 40, 33, { size: 10, align: 'right', color: 'rgba(216,189,134,0.75)', spacing: 3, display: true });
    const rows = wrapText(ctx, obj, 320, 15);
    rows.slice(0, 2).forEach((row, i) => {
      text(ctx, row, W - 40, 54 + i * 18, {
        size: 15, align: 'right', color: 'rgba(238,232,220,0.92)', shadow: 'rgba(0,0,0,0.85)',
      });
    });
  }
  ctx.restore();

  // boss bar
  ctx.save();
  ctx.translate(W / 2, H - 10);
  ctx.scale(uiS, uiS);
  ctx.translate(-W / 2, -(H - 10));
  if (game.bossFight && !game.bossFight.dead && game.bossFight.state !== 'dormant') {
    const b = game.bossFight;
    const w = game.touchUi ? 360 : 450;
    const x = W / 2 - w / 2;
    const y = H - 64;
    ctx.fillStyle = 'rgba(5,8,12,0.78)';
    rrect(ctx, x - 18, y - 31, w + 36, 54, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(216,189,134,0.32)';
    ctx.lineWidth = 1;
    rrect(ctx, x - 17.5, y - 30.5, w + 35, 53, 3);
    ctx.stroke();
    text(ctx, b.name.toUpperCase(), W / 2, y - 11, {
      size: 15, align: 'center', color: '#eee4cf', spacing: 4, display: true, weight: '500',
      shadow: 'rgba(0,0,0,0.9)',
    });
    text(ctx, b.subtitle, W / 2, y + 2, { size: 11, align: 'center', color: 'rgba(216,189,134,0.62)', italic: true });
    ctx.fillStyle = 'rgba(24,12,15,0.95)';
    ctx.fillRect(x, y + 9, w, 8);
    const pct = b.barPct;
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, '#8a2230');
    g.addColorStop(0.55, '#c8433f');
    g.addColorStop(1, '#e8a06a');
    ctx.fillStyle = g;
    ctx.fillRect(x, y + 9, w * pct, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x, y + 9, w * pct, 2);
    ctx.fillStyle = 'rgba(10,8,10,0.8)';
    ctx.fillRect(x + w * 0.5 - 1, y + 7, 2, 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 9.5, w - 1, 7);
  }
  ctx.restore();
  ctx.restore();
}

export function drawBanner(ctx, game) {
  if (game.roomBanner <= 0) return;
  const rt = game.roomBanner;
  const elapsed = 3.2 - rt;
  const a = clamp(elapsed / 0.55, 0, 1) * clamp(rt / 0.8, 0, 1);
  if (a <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = a;
  const y = 98 - (1 - clamp(elapsed / 0.55, 0, 1)) * 10;
  const g = ctx.createLinearGradient(W / 2 - 300, 0, W / 2 + 300, 0);
  g.addColorStop(0, 'rgba(4,7,11,0)');
  g.addColorStop(0.5, 'rgba(4,7,11,0.5)');
  g.addColorStop(1, 'rgba(4,7,11,0)');
  ctx.fillStyle = g;
  ctx.fillRect(W / 2 - 300, y - 34, 600, 88);
  text(ctx, game.room.name.toUpperCase(), W / 2, y, {
    size: 28, align: 'center', color: '#f0e8d8', spacing: 7, display: true, weight: '500',
    shadow: 'rgba(0,0,0,0.9)',
  });
  text(ctx, game.room.subtitle, W / 2, y + 24, { size: 15, align: 'center', color: rgba(GOLD, 0.88), spacing: 0.8, italic: true });
  ornament(ctx, W / 2, y + 41, 230, GOLD, 0.6);
  ctx.restore();
}

export function drawMessage(ctx, game) {
  if (!game.message) return;
  const m = game.message;
  const a = Math.min(1, m.t / 0.6) * Math.min(1, (m.max - m.t) / 0.3);
  ctx.save();
  ctx.globalAlpha = clamp(a, 0, 1);
  const lines = wrapText(ctx, m.text, 620, 17);
  const h = lines.length * 23 + 24;
  const y = H - 146 - h;
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(6,10,15,0.84)');
  g.addColorStop(1, 'rgba(4,7,11,0.62)');
  ctx.fillStyle = g;
  rrect(ctx, W / 2 - 340, y, 680, h, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,189,134,0.26)';
  ctx.lineWidth = 1;
  rrect(ctx, W / 2 - 339.5, y + 0.5, 679, h - 1, 3);
  ctx.stroke();
  ctx.fillStyle = rgba(GOLD, 0.75);
  diamond(ctx, W / 2 - 324, y + h / 2, 3.5, rgba(GOLD, 0.75));
  diamond(ctx, W / 2 + 324, y + h / 2, 3.5, rgba(GOLD, 0.75));
  lines.forEach((ln, i) => {
    text(ctx, ln, W / 2, y + 27 + i * 23, { size: 17, align: 'center', color: '#ede5d6' });
  });
  ctx.restore();
}

export function drawInteractPrompt(ctx, game) {
  if (!game.nearInteract || game.loreOpen || game.transition || game.dialogueOpen) return;
  const p = game.player;
  const x = clamp(p.x - game.cam.x, 120, W - 120);
  const y = clamp(p.y - game.cam.y - 78, 70, H - 84);
  ctx.save();
  const a = 0.82 + Math.sin(game.time * 3) * 0.12;
  ctx.globalAlpha = a;
  const label = game.nearInteract.text;
  ctx.font = `500 16px ${BODY_FONT}`;
  const tw = ctx.measureText(label).width;
  const w = tw + 66;
  ctx.fillStyle = 'rgba(5,9,14,0.86)';
  rrect(ctx, x - w / 2, y - 18, w, 30, 15);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,189,134,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = rgba(GOLD, 0.92);
  ctx.beginPath();
  ctx.arc(x - w / 2 + 19, y - 3, 10, 0, TAU);
  ctx.fill();
  text(ctx, 'E', x - w / 2 + 19, y + 1.5, { size: 12, align: 'center', color: '#0b1016', display: true, weight: '600' });
  text(ctx, label, x + 12, y + 1.5, { size: 16, align: 'center', color: '#f1e8d5', spacing: 0.2 });
  ctx.restore();
}

export function drawLore(ctx, game, t) {
  if (!game.loreOpen) return;
  const l = game.loreOpen;
  const openK = easeOutCubic(clamp((l.t || 0) / 0.28, 0, 1));
  ctx.save();
  ctx.fillStyle = `rgba(3,5,8,${0.58 * openK})`;
  ctx.fillRect(0, 0, W, H);
  // lay out first so the panel can fit any entry
  ctx.font = `500 18px ${BODY_FONT}`;
  const w = 690;
  const innerW = w - 104;
  const rows = [];
  l.lines.forEach((ln, li) => {
    const parts = wrapText(ctx, ln, innerW, 18);
    parts.forEach((row, j) => rows.push({ row, gap: j === parts.length - 1 ? 15 : 25 }));
  });
  const textH = rows.reduce((s, r) => s + r.gap, 0);
  const h = 158 + textH + 50;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2 + 12 + (1 - openK) * 16;
  ctx.globalAlpha = openK;
  panel(ctx, x, y, w, h, 0.95);
  ctx.fillStyle = 'rgba(159,232,255,0.05)';
  ctx.fillRect(x + 1, y + 1, w - 2, 76);
  text(ctx, 'RUNE STONE', W / 2, y + 31, { size: 10, align: 'center', color: 'rgba(216,189,134,0.7)', spacing: 3.6, display: true });
  text(ctx, l.title, W / 2, y + 64, { size: 27, align: 'center', color: '#f2e9d8', spacing: 2.4, display: true, weight: '500' });
  ornament(ctx, W / 2, y + 80, 230, GOLD, 0.65);
  let ly = y + 112;
  rows.forEach((r, i) => {
    text(ctx, r.row, W / 2, ly, { size: 18, align: 'center', color: 'rgba(234,227,214,0.92)', italic: true });
    ly += r.gap;
  });
  const note = l.isNew ? 'NEW LORE RECORDED IN THE STUDY  ·  PRESS C TO STUDY IT' : 'RECORDED IN THE STUDY  ·  PRESS C TO OPEN IT';
  ctx.fillStyle = rgba(GOLD, 0.2);
  ctx.fillRect(x + 40, y + h - 58, w - 80, 1);
  text(ctx, note, W / 2, y + h - 34, { size: 9, align: 'center', color: rgba(GOLD, 0.74), spacing: 2.2, display: true });
  text(ctx, 'E  or  ESC  to close', W / 2, y + h - 16, { size: 11, align: 'center', color: 'rgba(200,208,216,0.46)', spacing: 1.8 });
  ctx.restore();
}

// Vector traveller sigils: drawn with paths so they never depend on fallback fonts.
function drawTravellerSigil(ctx, x, y, kind) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 'shade') {
    ctx.strokeStyle = rgba(CYAN, 0.85);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(2.5, 0, 12, 0.55, Math.PI * 1.6);
    ctx.stroke();
    ctx.fillStyle = rgba(CYAN, 0.9);
    ctx.beginPath();
    ctx.arc(9.5, -4.5, 2.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(GOLD, 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 19, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  } else if (kind === 'skald') {
    ctx.strokeStyle = rgba(GOLD, 0.88);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-1, -14);
    ctx.lineTo(-1, 14);
    ctx.moveTo(-1, -3);
    ctx.lineTo(9, -13);
    ctx.moveTo(-1, -3);
    ctx.lineTo(-11, -13);
    ctx.stroke();
  } else {
    ctx.strokeStyle = rgba(GOLD, 0.88);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, -14);
    ctx.lineTo(-6, 14);
    ctx.moveTo(-6, -14);
    ctx.lineTo(7, -8);
    ctx.lineTo(-6, -1);
    ctx.moveTo(-6, -1);
    ctx.lineTo(8, 13);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawDialogue(ctx, game, t) {
  const d = game.dialogueOpen;
  if (!d) return;
  const line = d.lines[d.line] || '';
  const shown = d.line === d.lines.length - 1 && d.full ? line : line.slice(0, Math.floor((d.chars || 0)));
  const x = 96;
  const w = W - 192;
  const h = 136;
  const y = H - h - 26;
  ctx.save();
  ctx.fillStyle = 'rgba(3,6,10,0.42)';
  ctx.fillRect(0, H - 200, W, 200);
  panel(ctx, x, y, w, h, 0.94);
  // portrait medallion
  const px = x + 48;
  const py = y + 58;
  ctx.fillStyle = 'rgba(20,30,40,0.9)';
  ctx.beginPath();
  ctx.arc(px, py, 31, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = rgba(GOLD, 0.55);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = rgba(GOLD, 0.22);
  ctx.beginPath();
  ctx.arc(px, py, 25, 0, TAU);
  ctx.stroke();
  drawTravellerSigil(ctx, px, py, d.npc.kind);
  text(ctx, d.npc.name.toUpperCase(), x + 96, y + 36, {
    size: 15, color: BONE, spacing: 2.4, display: true, weight: '500',
  });
  text(ctx, 'TRAVELLER', x + w - 28, y + 34, {
    size: 9, align: 'right', color: 'rgba(200,190,160,0.42)', spacing: 2,
  });
  ctx.fillStyle = rgba(GOLD, 0.22);
  ctx.fillRect(x + 96, y + 48, w - 130, 1);
  const rows = wrapText(ctx, shown, w - 140, 19);
  rows.slice(0, 3).forEach((row, i) => {
    text(ctx, row, x + 96, y + 76 + i * 24, { size: 19, color: 'rgba(236,229,216,0.94)' });
  });
  const done = shown.length >= line.length;
  text(ctx, done ? (d.line < d.lines.length - 1 ? 'E / ENTER  continue' : 'E / ENTER  close') : '...', x + w - 28, y + h - 16, {
    size: 11, align: 'right', color: rgba(GOLD, 0.66), spacing: 1.6,
  });
  // line pips
  for (let i = 0; i < d.lines.length; i++) {
    ctx.fillStyle = i === d.line ? rgba(GOLD, 0.85) : 'rgba(180,190,200,0.22)';
    ctx.beginPath();
    ctx.arc(x + 98 + i * 12, y + h - 20, i === d.line ? 2.6 : 1.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export const PAUSE_ITEMS = ['RESUME', 'STUDY', 'MAP', 'SHOP', 'CONTROLS', 'SETTINGS', 'ABANDON RUN'];
export const PAUSE_GEOM = { w: 444, h: 474, firstItemY: 112, step: 38 };

export function drawPause(ctx, game, sel, t, muted) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.76)';
  ctx.fillRect(0, 0, W, H);
  const w = PAUSE_GEOM.w;
  const h = PAUSE_GEOM.h;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'THE OATH WAITS', W / 2, y + 44, { size: 23, align: 'center', color: '#f0e8d8', spacing: 4.4, display: true, weight: '500' });
  text(ctx, game.room ? game.room.name : '', W / 2, y + 64, { size: 13, align: 'center', color: rgba(GOLD, 0.6), italic: true });
  ornament(ctx, W / 2, y + 79, 190);
  PAUSE_ITEMS.forEach((label, i) => {
    let l = label;
    if (label === 'STUDY') l = `STUDY   ${insightOf(game.study)}/${totalStudyEntries()}`;
    if (label === 'SHOP') l = `SHOP   ${game.shards} shards`;
    if (label === 'SETTINGS' && muted) l = 'SETTINGS   (MUTED)';
    drawButton(ctx, l, W / 2, y + PAUSE_GEOM.firstItemY + i * PAUSE_GEOM.step, sel === i, t, true, 310);
  });
  const done = game.study.studiedLore.length + game.study.studiedBeasts.length;
  text(ctx, `falls ${game.deaths}   ·   shards ${game.shards}   ·   insight ${done}`, W / 2, y + h - 38, {
    size: 11, align: 'center', color: 'rgba(200,208,216,0.44)', spacing: 1.2,
  });
  text(ctx, '↑ ↓ choose    ENTER confirm    ESC resume', W / 2, y + h - 18, {
    size: 9, align: 'center', color: 'rgba(200,208,216,0.32)', spacing: 1.6,
  });
  ctx.restore();
}

export function drawControls(ctx, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.84)';
  ctx.fillRect(0, 0, W, H);
  const w = 760;
  const h = 482;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'THE OATH-KEEPER', W / 2, y + 44, { size: 24, align: 'center', color: '#f0e8d8', spacing: 4.6, display: true, weight: '500' });
  ornament(ctx, W / 2, y + 61, 250);
  const rows = [
    ['A  D   /   ARROWS', 'Walk left and right. The stick also gives fine control.'],
    ['SPACE  /  Z', "Jump. Press again in the air for Wolf's Leap."],
    ['SHIFT  /  K', 'Rune dash. Pass through danger unharmed.'],
    ['CTRL  /  G  (hold)', 'Sprint. On touch, push the stick to the rim or hold RUN.'],
    ['J  /  X', 'Strike. Chain three blows for a heavy spin.'],
    ['F  /  Q', 'Throw a hand axe. It returns; two may be carried.'],
    ['R', 'Rune Nova: a ring of rune-fire, once bought at the Shop.'],
    ['L  /  V', 'Drink mead. Mend wounds; the Study can strengthen it.'],
    ['E', 'Rest at shrines, read rune stones, speak with travellers.'],
    ['C  /  U', 'Open the Study: lore, beasts, and oath boons.'],
    ['TAB  /  M', 'Map of the fractured realms.'],
    ['ESC  /  P', 'Pause: Study, Shop, Settings, Map and more.'],
  ];
  rows.forEach(([k, d], i) => {
    const yy = y + 96 + i * 27;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(216,189,134,0.035)';
      ctx.fillRect(x + 40, yy - 17, w - 80, 24);
    }
    text(ctx, k, x + 62, yy, { size: 11, color: GOLD, spacing: 1.4, display: true });
    text(ctx, d, x + 252, yy, { size: 15, color: 'rgba(232,226,214,0.88)' });
  });
  text(ctx, 'Gamepad: stick / D-pad move · A jump · X strike · B dash · Y interact · LB throw · RB Nova · LT/RT sprint · Start pause.', W / 2, y + h - 40, {
    size: 10, align: 'center', color: 'rgba(200,208,216,0.44)',
  });
  text(ctx, 'Touch: drag the left stick to move · STRIKE · JUMP · DASH · AXE · MEAD · NOVA · USE · RUN. Rebind keys in Settings.', W / 2, y + h - 26, {
    size: 10, align: 'center', color: 'rgba(200,208,216,0.4)',
  });
  text(ctx, 'ENTER  /  ESC  /  E   return', W / 2, y + h - 10, { size: 9, align: 'center', color: 'rgba(200,208,216,0.36)', spacing: 1.8 });
  ctx.restore();
}

export const SETTINGS_TABS = ['GAME', 'AUDIO', 'ACCESS', 'CONTROLS'];
export const SETTINGS_GEOM = { w: 704, h: 516, tabsY: 86, tabsW: 132, tabsH: 26, tabsGap: 8, rowsY: 146, rowStep: 38 };
export const SETTING_ROWS = [
  { key: 'difficulty', label: 'DIFFICULTY', type: 'choice', options: ['story', 'normal', 'hard'], labels: ['STORY', 'NORMAL', 'HARD'], tab: 0 },
  { key: 'renderScale', label: 'RENDER SCALE', type: 'choice', options: ['auto', 'high', '4k'], labels: ['AUTO', 'HIGH', '4K'], tab: 0 },
  { key: 'uiScale', label: 'INTERFACE SIZE', type: 'choice', options: [0.85, 1, 1.15, 1.3], labels: ['85%', '100%', '115%', '130%'], tab: 0 },
  { key: 'music', label: 'MUSIC', type: 'slider', tab: 1 },
  { key: 'ambience', label: 'AMBIENCE', type: 'slider', tab: 1 },
  { key: 'sfx', label: 'EFFECTS', type: 'slider', tab: 1 },
  { key: 'muted', label: 'MASTER MUTE', type: 'toggle', tab: 1 },
  { key: 'reduceMotion', label: 'REDUCED MOTION', type: 'toggle', tab: 2 },
  { key: 'reduceFlashing', label: 'REDUCE FLASHING', type: 'toggle', tab: 2 },
  { key: 'shake', label: 'SCREEN SHAKE', type: 'toggle', tab: 2 },
  { key: 'touchMode', label: 'TOUCH CONTROLS', type: 'choice', options: ['auto', 'on', 'off'], labels: ['AUTO', 'ON', 'OFF'], tab: 3 },
  { key: 'touchSize', label: 'TOUCH SIZE', type: 'range', min: 0.85, max: 1.25, step: 0.05, tab: 3 },
  { key: 'touchOpacity', label: 'TOUCH OPACITY', type: 'slider', tab: 3 },
  { key: 'touchLayout', label: 'TOUCH LAYOUT', type: 'choice', options: ['standard', 'lefty', 'custom'], labels: ['RIGHT', 'LEFT', 'CUSTOM'], tab: 3 },
  { key: 'editTouch', label: 'MOVE TOUCH BUTTONS', type: 'action', action: 'touchLayout', actionLabel: 'EDIT LAYOUT', tab: 3 },
  { key: 'keyLayout', label: 'KEYBOARD LAYOUT', type: 'choice', options: ['physical', 'character'], labels: ['PHYSICAL', 'LETTERS'], tab: 3 },
  { key: 'rebind', label: 'REBIND KEYS', type: 'action', action: 'rebind', actionLabel: 'OPEN', tab: 3 },
  { key: 'resetBindings', label: 'RESET KEY BINDINGS', type: 'action', action: 'resetBindings', actionLabel: 'RESET', tab: 3 },
];

export function settingsRowsForTab(tab) {
  return SETTING_ROWS.map((row, index) => ({ row, index })).filter((e) => e.row.tab === tab);
}

function tabRect(i) {
  const n = SETTINGS_TABS.length;
  const total = n * SETTINGS_GEOM.tabsW + (n - 1) * SETTINGS_GEOM.tabsGap;
  const x0 = W / 2 - total / 2;
  const y0 = H / 2 - SETTINGS_GEOM.h / 2;
  return { x: x0 + i * (SETTINGS_GEOM.tabsW + SETTINGS_GEOM.tabsGap), y: y0 + SETTINGS_GEOM.tabsY, w: SETTINGS_GEOM.tabsW, h: SETTINGS_GEOM.tabsH };
}

function choiceWidth(n) {
  return n <= 1 ? 140 : n === 2 ? 112 : n === 3 ? 94 : 84;
}

// Pointer hit test for the settings panel. Returns tab / row data.
export function settingsHit(px, py, tab) {
  for (let i = 0; i < SETTINGS_TABS.length; i++) {
    const r = tabRect(i);
    if (px >= r.x - 2 && px <= r.x + r.w + 2 && py >= r.y - 6 && py <= r.y + r.h + 4) return { kind: 'tab', tab: i };
  }
  const x0 = W / 2 - SETTINGS_GEOM.w / 2;
  const y0 = H / 2 - SETTINGS_GEOM.h / 2;
  const rows = settingsRowsForTab(tab);
  for (let i = 0; i < rows.length; i++) {
    const yy = y0 + SETTINGS_GEOM.rowsY + i * SETTINGS_GEOM.rowStep;
    if (py < yy - 17 || py > yy + 19) continue;
    const entry = rows[i];
    const row = entry.row;
    const bx = x0 + 302;
    const bw = 252;
    if (row.type === 'slider' || row.type === 'range') {
      if (px >= bx - 14 && px <= bx + bw + 14) return { kind: 'row', local: i, index: entry.index, row, slider: clamp((px - bx) / bw, 0, 1) };
      return { kind: 'row', local: i, index: entry.index, row };
    }
    if (row.type === 'choice') {
      const n = row.options.length;
      const wopt = choiceWidth(n);
      for (let j = 0; j < n; j++) {
        const ox = bx + j * (wopt + 6);
        if (px >= ox - 2 && px <= ox + wopt + 2) return { kind: 'row', local: i, index: entry.index, row, option: j };
      }
      return { kind: 'row', local: i, index: entry.index, row };
    }
    return { kind: 'row', local: i, index: entry.index, row };
  }
  return null;
}

export function drawSettings(ctx, t, sel, settings, qualityInfo = '', tab = 0) {
  tab = clamp(tab | 0, 0, SETTINGS_TABS.length - 1);
  const rows = settingsRowsForTab(tab);
  sel = clamp(sel | 0, 0, Math.max(0, rows.length - 1));
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.84)';
  ctx.fillRect(0, 0, W, H);
  const w = SETTINGS_GEOM.w;
  const h = SETTINGS_GEOM.h;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'SETTINGS', W / 2, y + 42, { size: 23, align: 'center', color: '#f0e8d8', spacing: 5, display: true, weight: '500' });
  text(ctx, SETTINGS_TABS[tab] + '  —  changes apply at once and are saved', W / 2, y + 62, { size: 12, align: 'center', color: rgba(GOLD, 0.62), italic: true });
  ornament(ctx, W / 2, y + 74, 220);
  SETTINGS_TABS.forEach((label, i) => {
    const r = tabRect(i);
    const active = i === tab;
    ctx.fillStyle = active ? rgba(GOLD, 0.18) : 'rgba(14,21,29,0.72)';
    rrect(ctx, r.x, r.y, r.w, r.h, 3);
    ctx.fill();
    ctx.strokeStyle = active ? rgba(GOLD, 0.72) : 'rgba(150,165,175,0.22)';
    ctx.lineWidth = 1;
    rrect(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 3);
    ctx.stroke();
    text(ctx, label, r.x + r.w / 2, r.y + 17, {
      size: 10, align: 'center', color: active ? BONE : 'rgba(168,180,188,0.62)', spacing: 1.7, display: true,
      weight: active ? '600' : '500',
    });
  });
  rows.forEach((entry, i) => {
    const row = entry.row;
    const yy = y + SETTINGS_GEOM.rowsY + i * SETTINGS_GEOM.rowStep;
    const active = i === sel;
    if (active) {
      ctx.fillStyle = 'rgba(216,189,134,0.08)';
      ctx.fillRect(x + 36, yy - 15, w - 72, 34);
      ctx.fillStyle = rgba(GOLD, 0.8);
      ctx.fillRect(x + 36, yy - 15, 2, 34);
    }
    text(ctx, row.label, x + 64, yy + 5, {
      size: 12, color: active ? BONE : 'rgba(190,200,206,0.72)', spacing: 2, display: true, weight: active ? '600' : '500',
    });
    const bx = x + 302;
    const bw = 252;
    if (row.type === 'slider' || row.type === 'range') {
      const min = row.type === 'range' ? row.min : 0;
      const max = row.type === 'range' ? row.max : 1;
      const raw = settings[row.key] ?? (min + max) / 2;
      const val = clamp(Number.isFinite(raw) ? raw : (min + max) / 2, min, max);
      const frac = (val - min) / (max - min);
      ctx.fillStyle = 'rgba(20,28,36,0.95)';
      ctx.fillRect(bx, yy - 2, bw, 5);
      const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, '#6b8fa8');
      g.addColorStop(1, GOLD);
      ctx.fillStyle = g;
      ctx.fillRect(bx, yy - 2, bw * frac, 5);
      ctx.fillStyle = active ? '#fff1cc' : 'rgba(216,189,134,0.8)';
      diamond(ctx, bx + bw * frac, yy + 0.5, 6, ctx.fillStyle);
      text(ctx, `${Math.round(val * 100)}%`, x + w - 42, yy + 5, {
        size: 12, align: 'right', color: active ? BONE : 'rgba(190,200,206,0.62)', weight: '500',
      });
    } else if (row.type === 'choice') {
      const n = row.options.length;
      const wopt = choiceWidth(n);
      const idx = Math.max(0, row.options.indexOf(settings[row.key]));
      row.options.forEach((opt, j) => {
        const ox = bx + j * (wopt + 6);
        const on = j === idx;
        ctx.fillStyle = on ? rgba(GOLD, 0.16) : 'rgba(16,24,32,0.7)';
        rrect(ctx, ox, yy - 12, wopt, 25, 2);
        ctx.fill();
        ctx.strokeStyle = on ? rgba(GOLD, 0.7) : 'rgba(150,165,175,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + 0.5, yy - 11.5, wopt - 1, 24);
        const lab = row.labels ? row.labels[j] : String(opt).toUpperCase();
        text(ctx, lab, ox + wopt / 2, yy + 4, {
          size: 10, align: 'center', color: on ? BONE : 'rgba(160,172,180,0.56)', spacing: 1.3, display: true,
        });
      });
    } else if (row.type === 'action') {
      const aw = 152;
      ctx.fillStyle = rgba(GOLD, active ? 0.14 : 0.06);
      rrect(ctx, bx, yy - 12, aw, 25, 2);
      ctx.fill();
      ctx.strokeStyle = rgba(GOLD, active ? 0.66 : 0.3);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, yy - 11.5, aw - 1, 24);
      text(ctx, row.actionLabel || 'OPEN', bx + aw / 2, yy + 4, {
        size: 10, align: 'center', color: active ? BONE : 'rgba(206,196,174,0.66)', spacing: 1.5, display: true,
      });
    } else {
      const on = !!settings[row.key];
      ctx.fillStyle = on ? rgba(GOLD, 0.18) : 'rgba(16,24,32,0.7)';
      rrect(ctx, bx, yy - 12, 92, 25, 2);
      ctx.fill();
      ctx.strokeStyle = on ? rgba(GOLD, 0.7) : 'rgba(150,165,175,0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, yy - 11.5, 91, 24);
      text(ctx, on ? 'ON' : 'OFF', bx + 46, yy + 4, {
        size: 10, align: 'center', color: on ? BONE : 'rgba(160,172,180,0.6)', spacing: 1.8, display: true,
      });
    }
  });
  // small explanations for the active row
  const activeRow = rows[sel]?.row;
  const notes = {
    difficulty: 'Story: gentler foes. Normal: the intended oath. Hard: harder blows, faster foes, shorter tells.',
    renderScale: 'Auto adapts to keep the frame smooth. High and 4K sharpen the canvas.',
    uiScale: 'Scales the HUD, boss bar, prompts and banners. World view stays the same.',
    reduceMotion: 'Calmer camera, fewer particles, no screen shake, no hitstop.',
    reduceFlashing: 'Dims screen flashes and the low-health pulse.',
    shake: 'Camera kick on heavy blows. Turn off to remove all shake.',
    touchMode: 'Auto shows touch controls on touch screens. On always shows them. Off hides them.',
    touchSize: 'Size of the joystick and action buttons.',
    touchOpacity: 'Transparency of the touch controls.',
    touchLayout: 'Right-handed, left-handed, or your own dragged layout.',
    editTouch: 'Drag the joystick and buttons where your thumbs rest best.',
    keyLayout: 'Letters follows printed keys on AZERTY, QWERTZ and other layouts.',
    rebind: 'Pick an action, then press its new key.',
    resetBindings: 'Returns every key to the default.',
  };
  if (activeRow && notes[activeRow.key]) {
    text(ctx, notes[activeRow.key], W / 2, y + h - 68, { size: 12, align: 'center', color: 'rgba(200,210,218,0.62)', italic: true });
  }
  if (qualityInfo) {
    text(ctx, qualityInfo, W / 2, y + h - 48, { size: 10, align: 'center', color: 'rgba(170,200,214,0.52)', spacing: 0.8 });
  }
  text(ctx, '↑ ↓  choose     ← →  adjust     ENTER  change     Q / TAB  tabs     ESC  return', W / 2, y + h - 22, {
    size: 10, align: 'center', color: 'rgba(200,208,216,0.44)', spacing: 1.3,
  });
  ctx.restore();
}

// ---------------------------------------------------------------- rebind keys

const REBIND_GEOM = { w: 684, h: 510, cols: [32, 350], colW: 302, rowsY: 112, rowStep: 42, half: 8 };

function rebindRowRect(i) {
  const x0 = W / 2 - REBIND_GEOM.w / 2;
  const y0 = H / 2 - REBIND_GEOM.h / 2;
  const col = i < REBIND_GEOM.half ? 0 : 1;
  const row = i < REBIND_GEOM.half ? i : i - REBIND_GEOM.half;
  return { x: x0 + REBIND_GEOM.cols[col], y: y0 + REBIND_GEOM.rowsY + row * REBIND_GEOM.rowStep, w: REBIND_GEOM.colW, h: REBIND_GEOM.rowStep - 4 };
}

export function rebindHit(px, py) {
  const x0 = W / 2 - REBIND_GEOM.w / 2;
  const y0 = H / 2 - REBIND_GEOM.h / 2;
  for (let i = 0; i < REMAP_ACTIONS.length; i++) {
    const r = rebindRowRect(i);
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return { kind: 'row', index: i };
  }
  const by = y0 + REBIND_GEOM.h - 52;
  if (py >= by && py <= by + 30) {
    if (px >= W / 2 - 164 && px <= W / 2 - 20) return { kind: 'rebind' };
    if (px >= W / 2 + 20 && px <= W / 2 + 164) return { kind: 'back' };
  }
  return null;
}

export function drawRebind(ctx, t, sel, capturing, message) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.88)';
  ctx.fillRect(0, 0, W, H);
  const w = REBIND_GEOM.w;
  const h = REBIND_GEOM.h;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'REBIND KEYS', W / 2, y + 42, { size: 23, align: 'center', color: '#f0e8d8', spacing: 5, display: true, weight: '500' });
  text(ctx, capturing ? 'Press the new key now…  ESC cancels' : 'Pick an action, then press its new key', W / 2, y + 63, {
    size: 13, align: 'center', color: capturing ? '#ffe3a8' : rgba(GOLD, 0.64), italic: true,
  });
  ornament(ctx, W / 2, y + 77, 220);
  const x0 = x;
  const y0 = y;
  void x0; void y0;
  REMAP_ACTIONS.forEach(([action, label], i) => {
    const r = rebindRowRect(i);
    const active = i === sel;
    if (active) {
      ctx.fillStyle = rgba(GOLD, capturing ? 0.16 + 0.05 * Math.sin(t * 6) : 0.1);
      rrect(ctx, r.x, r.y, r.w, r.h, 2);
      ctx.fill();
      ctx.fillStyle = rgba(GOLD, 0.85);
      ctx.fillRect(r.x, r.y, 2, r.h);
    }
    text(ctx, label, r.x + 14, r.y + 24, {
      size: 12, color: active ? BONE : 'rgba(200,206,212,0.76)', spacing: 0.8,
    });
    const custom = DEFAULT_BINDINGS[action] ? Input.primaryCode(action) : null;
    const shown = custom && Input.customBindings[action] ? keyLabel(custom) : keyLabel(custom || DEFAULT_BINDINGS[action]?.[0]);
    const kw = 104;
    const kx = r.x + r.w - kw - 8;
    ctx.fillStyle = active ? rgba(GOLD, 0.2) : 'rgba(16,24,32,0.75)';
    rrect(ctx, kx, r.y + 6, kw, r.h - 12, 2);
    ctx.fill();
    ctx.strokeStyle = active ? rgba(GOLD, 0.75) : 'rgba(150,165,175,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(kx + 0.5, r.y + 6.5, kw - 1, r.h - 13);
    text(ctx, shown, kx + kw / 2, r.y + 22, {
      size: 10, align: 'center', color: active ? '#fff1cc' : 'rgba(206,212,216,0.7)', spacing: 1.2, display: true,
    });
  });
  if (message) {
    text(ctx, message, W / 2, y + h - 72, { size: 12, align: 'center', color: 'rgba(190,230,240,0.78)', italic: true });
  }
  const by = y + h - 52;
  for (const [bx, label, hot] of [[W / 2 - 92, capturing ? 'PRESS A KEY…' : 'REBIND', true], [W / 2 + 92, 'DONE', false]]) {
    ctx.fillStyle = hot ? rgba(GOLD, 0.2) : 'rgba(16,24,32,0.8)';
    rrect(ctx, bx - 72, by, 144, 28, 3);
    ctx.fill();
    ctx.strokeStyle = rgba(GOLD, hot ? 0.7 : 0.32);
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 71.5, by + 0.5, 143, 27);
    text(ctx, label, bx, by + 18, { size: 10, align: 'center', color: BONE, spacing: 1.5, display: true });
  }
  text(ctx, 'ENTER  rebind selected     ESC / BACKSPACE  return     keys are saved at once', W / 2, y + h - 12, {
    size: 10, align: 'center', color: 'rgba(200,208,216,0.42)', spacing: 1.3,
  });
  ctx.restore();
}

const MAP_LAYOUT = {
  strand: [0, 2], pass: [1, 2], barrow: [2, 1], fen: [2, 3], grotto: [3, 3],
  vault: [3, 1], hall: [4, 3], forge: [5, 3], stair: [6, 2], root: [7, 1],
};
const MAP_LINKS = [
  ['strand', 'pass'], ['pass', 'barrow'], ['pass', 'fen'], ['fen', 'grotto'], ['grotto', 'vault'],
  ['grotto', 'hall'], ['hall', 'forge'], ['forge', 'stair'], ['stair', 'root'],
];
const ROOM_BOSS = { hall: 'cairn', forge: 'slag', root: 'hrimnir', vault: 'abbess' };

export function drawMap(ctx, game, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.88)';
  ctx.fillRect(0, 0, W, H);
  const w = 880;
  const h = 504;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'THE FRACTURED REALMS', W / 2, y + 44, { size: 22, align: 'center', color: '#f0e8d8', spacing: 4.6, display: true, weight: '500' });
  ornament(ctx, W / 2, y + 60, 260);
  text(ctx, `STUDY  ${insightOf(game.study)} / ${totalStudyEntries()}`, x + w - 36, y + 40, {
    size: 10, align: 'right', color: rgba(GOLD, 0.6), spacing: 2, display: true,
  });
  const cw = 96;
  const ch = 46;
  const gx = 102;
  const gy = 68;
  const ox = x + 40;
  const oy = y + 88;
  const pos = (id) => ({ x: ox + MAP_LAYOUT[id][0] * gx, y: oy + MAP_LAYOUT[id][1] * gy });
  // paths: straight for neighbours in a row or column, elbow otherwise
  for (const [a, b] of MAP_LINKS) {
    const pa = pos(a);
    const pb = pos(b);
    const ac = { x: pa.x + cw / 2, y: pa.y + ch / 2 };
    const bc = { x: pb.x + cw / 2, y: pb.y + ch / 2 };
    ctx.strokeStyle = 'rgba(216,189,134,0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (Math.abs(pa.y - pb.y) < 1) {
      ctx.moveTo(pa.x + cw, ac.y);
      ctx.lineTo(pb.x, bc.y);
    } else if (Math.abs(pa.x - pb.x) < 1) {
      const top = pa.y < pb.y ? pa : pb;
      const bot = pa.y < pb.y ? pb : pa;
      ctx.moveTo(top.x + cw / 2, top.y + ch);
      ctx.lineTo(bot.x + cw / 2, bot.y);
    } else {
      const midX = pa.x + cw + (pb.x - pa.x - cw) / 2;
      ctx.moveTo(pa.x + cw, ac.y);
      ctx.lineTo(midX, ac.y);
      ctx.lineTo(midX, bc.y);
      ctx.lineTo(pb.x, bc.y);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(216,189,134,0.5)';
    ctx.beginPath();
    ctx.arc(bc.x, bc.y, 2.2, 0, TAU);
    ctx.fill();
  }
  for (const id of Object.keys(MAP_LAYOUT)) {
    const pnt = pos(id);
    const seen = game.visited && game.visited.has(id);
    const current = game.roomId === id;
    const g = ctx.createLinearGradient(pnt.x, pnt.y, pnt.x, pnt.y + ch);
    g.addColorStop(0, seen ? 'rgba(32,44,56,0.92)' : 'rgba(12,16,21,0.72)');
    g.addColorStop(1, seen ? 'rgba(13,20,28,0.92)' : 'rgba(8,11,15,0.72)');
    ctx.fillStyle = g;
    rrect(ctx, pnt.x, pnt.y, cw, ch, 2);
    ctx.fill();
    ctx.strokeStyle = current ? '#f0d596' : seen ? 'rgba(216,189,134,0.5)' : 'rgba(170,182,192,0.16)';
    ctx.lineWidth = current ? 2 : 1;
    ctx.stroke();
    const label = seen ? game.roomNames[id].toUpperCase() : 'UNKNOWN';
    const words = label.split(' ');
    let rows = seen && words.length >= 2 ? [words[0], words.slice(1).join(' ')] : [label];
    if (rows.length === 1 && label.length > 11) rows = [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')];
    rows.slice(0, 2).forEach((row, j) => {
      text(ctx, row, pnt.x + cw / 2, pnt.y + ch / 2 + (rows.length > 1 ? -4 + j * 12 : 4), {
        size: seen ? 9 : 8, align: 'center',
        color: current ? '#fff2d4' : seen ? 'rgba(230,224,212,0.8)' : 'rgba(190,200,208,0.25)',
        spacing: seen ? 0.8 : 1, display: true, weight: current ? '600' : '500',
      });
    });
    if (current) {
      const glow = 0.55 + Math.sin(t * 3) * 0.28;
      ctx.strokeStyle = rgba('#ffe3a8', glow);
      ctx.lineWidth = 1;
      rrect(ctx, pnt.x - 3.5, pnt.y - 3.5, cw + 7, ch + 7, 3);
      ctx.stroke();
      diamond(ctx, pnt.x + cw / 2, pnt.y - 12 - Math.sin(t * 3) * 2, 4, rgba('#ffe3a8', 0.9));
    }
    if (seen && ROOM_BOSS[id]) {
      const bx = pnt.x + cw - 11;
      const by = pnt.y + 11;
      const dead = game.flags[ROOM_BOSS[id]];
      diamond(ctx, bx, by, 4.5, dead ? 'rgba(150,210,190,0.8)' : 'rgba(230,96,96,0.92)', 'rgba(0,0,0,0.4)');
    }
    if (seen && id === game.roomId) {
      // a small marker for the oath-keeper
      const rx = pnt.x + Math.min(cw - 14, Math.max(14, ((game.player.x / game.room.w) * cw)));
      ctx.fillStyle = CYAN;
      ctx.beginPath();
      ctx.arc(rx, pnt.y + ch - 7, 2.4, 0, TAU);
      ctx.fill();
    }
  }
  // legend
  const ly = y + h - 62;
  ctx.fillStyle = 'rgba(216,189,134,0.14)';
  ctx.fillRect(x + 40, ly - 12, w - 80, 1);
  diamond(ctx, x + 52, ly + 5, 4, 'rgba(230,96,96,0.9)');
  text(ctx, 'A guardian still stands', x + 64, ly + 9, { size: 13, color: 'rgba(210,214,218,0.62)' });
  diamond(ctx, x + 224, ly + 5, 4, 'rgba(150,210,190,0.8)');
  text(ctx, 'Guardian laid to rest', x + 236, ly + 9, { size: 13, color: 'rgba(210,214,218,0.62)' });
  ctx.fillStyle = CYAN;
  ctx.beginPath();
  ctx.arc(x + 402, ly + 5, 2.8, 0, TAU);
  ctx.fill();
  text(ctx, 'Your place in the hall', x + 413, ly + 9, { size: 13, color: 'rgba(210,214,218,0.62)' });
  text(ctx, 'TAB  /  ESC  to close', W / 2, y + h - 18, { size: 10, align: 'center', color: 'rgba(200,208,216,0.42)', spacing: 1.8 });
  ctx.restore();
}

export function drawDeath(ctx, game, t) {
  const a = clamp((game.player.deathT - 0.35) / 0.9, 0, 1);
  if (a <= 0.01) return;
  ctx.save();
  ctx.fillStyle = `rgba(4,5,8,${a * 0.86})`;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = a;
  const g = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 420);
  g.addColorStop(0, 'rgba(90,18,24,0.24)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'YOU FALL', W / 2, H / 2 - 8, { size: 46, align: 'center', color: '#ece1d0', spacing: 9, display: true, weight: '500', shadow: 'rgba(0,0,0,0.9)' });
  ornament(ctx, W / 2, H / 2 + 14, 200, GOLD, 0.6);
  text(ctx, 'The oath does not release you.', W / 2, H / 2 + 44, {
    size: 17, align: 'center', color: 'rgba(216,189,134,0.8)', italic: true,
  });
  text(ctx, 'The last shrine calls you back.', W / 2, H / 2 + 70, {
    size: 12, align: 'center', color: 'rgba(200,208,216,0.42)', spacing: 1.6,
  });
  ctx.restore();
}

export function drawEnding(ctx, game, ending, t, stats) {
  ctx.save();
  const e = clamp(t / 1.2, 0, 1);
  ctx.fillStyle = '#04060a';
  ctx.fillRect(0, 0, W, H);
  // backdrop gradient and motes
  const take = ending === 'take';
  const bg = ctx.createRadialGradient(W / 2, H * 0.36, 30, W / 2, H * 0.45, 540);
  bg.addColorStop(0, take ? 'rgba(40,86,104,0.5)' : 'rgba(96,58,34,0.46)');
  bg.addColorStop(0.6, 'rgba(10,14,20,0.3)');
  bg.addColorStop(1, 'rgba(4,6,10,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 64; i++) {
    const seed = i * 3.71;
    const x = (hash(seed) * (W + 40) + t * (5 + hash(seed + 6) * 14)) % (W + 40) - 20;
    const y = H - ((t * (9 + hash(seed + 7) * 22) + hash(seed + 8) * H) % (H + 20));
    const a = 0.16 + (Math.sin(t * 2 + seed) * 0.5 + 0.5) * 0.24;
    ctx.fillStyle = rgba(take ? '#b6ecff' : '#ffcf96', a);
    const s = 1 + hash(seed + 2) * 2;
    ctx.beginPath();
    ctx.arc(x, y + Math.sin(t * 0.7 + seed) * 4, s, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = e;
  const y0 = 84;
  text(ctx, 'THE SAGA IS CARVED', W / 2, y0 - 30, { size: 10, align: 'center', color: rgba(GOLD, 0.62), spacing: 4, display: true });
  text(ctx, take ? 'THE OATH CARRIED' : 'THE OATH RELEASED', W / 2, y0 + 8, {
    size: 38, align: 'center', color: '#f2e9d8', spacing: 7, display: true, weight: '500', shadow: 'rgba(0,0,0,0.9)',
  });
  ornament(ctx, W / 2, y0 + 34, 300);
  const lines = take
    ? [
        'You take the root into your chest. It does not hurt. It remembers.',
        'The World Tree stops dying because you become the reason it lives:',
        'a heart of stone and sap, beating under a frozen kingdom.',
        'The dead lie down. The realms hold. Somewhere far below, a new oath is carved',
        'into the bark, in a hand you almost recognise as your own.',
      ]
    : [
        'You let the root go. The tree sighs once, and the nine realms come apart',
        'like a held breath let out. There is no fire. Only a long, quiet falling away.',
        'The dead finally rest. The living find new ground. The hall finds a new silence.',
        'You were the last oath. Now you are only a story the snow tells.',
      ];
  let ly = 190;
  ctx.font = `italic 500 19px ${BODY_FONT}`;
  lines.forEach((ln, i) => {
    const row = wrapText(ctx, ln, 720, 19);
    row.forEach((line, j) => {
      text(ctx, line, W / 2, ly + i * 33 + j * 25, {
        size: 19, align: 'center', color: 'rgba(235,229,216,0.9)', italic: true,
      });
    });
  });
  // stats strip
  const sy = H - 126;
  ctx.fillStyle = 'rgba(8,12,18,0.66)';
  rrect(ctx, W / 2 - 300, sy, 600, 54, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(216,189,134,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const cells = [['TIME', stats.time], ['FALLS', String(stats.deaths)], ['SHARDS', String(stats.shards)], ['HEARTS', String(stats.hearts)], ['STUDY', `${stats.study ?? 0}/${totalStudyEntries()}`]];
  cells.forEach(([label, val], i) => {
    const cx = W / 2 - 250 + i * 122;
    text(ctx, label, cx, sy + 20, { size: 8, align: 'center', color: 'rgba(160,185,200,0.55)', spacing: 1.8, display: true });
    text(ctx, val, cx, sy + 42, { size: 17, align: 'center', color: '#f0e8d8', display: true, weight: '500' });
  });
  text(ctx, 'ENTER  return to the shore', W / 2, H - 44, {
    size: 11, align: 'center', color: 'rgba(200,208,216,0.46)', spacing: 2.2,
  });
  ctx.restore();
}

export function drawChoice(ctx, t, sel) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,6,10,0.9)';
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, 560);
  g.addColorStop(0, 'rgba(30,86,104,0.32)');
  g.addColorStop(0.5, 'rgba(62,28,52,0.14)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // roots framing the choice
  ctx.save();
  ctx.strokeStyle = 'rgba(126,160,180,0.18)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const sx = i * 160 - 30;
    ctx.lineWidth = 7 - (i % 3) * 2;
    ctx.beginPath();
    ctx.moveTo(sx, H + 10);
    ctx.bezierCurveTo(sx + 30, H - 120, sx + 90 + Math.sin(t * 0.4 + i) * 8, 80 + i * 20, sx + 150, -20);
    ctx.stroke();
  }
  ctx.restore();
  const pulse = 0.75 + Math.sin(t * 2) * 0.2;
  diamond(ctx, W / 2, 110, 7, rgba(CYAN, pulse), '#f0fdff');
  text(ctx, 'THE ROOT IS OPEN', W / 2, 168, { size: 36, align: 'center', color: '#f2e9d8', spacing: 7, display: true, weight: '500', shadow: 'rgba(0,0,0,0.9)' });
  ornament(ctx, W / 2, 192, 280);
  text(ctx, 'The World Tree is dying. Whatever you do now, it will remember.', W / 2, 230, {
    size: 18, align: 'center', color: 'rgba(230,224,212,0.84)', italic: true,
  });
  const opts = [
    ['TAKE THE ROOT INTO YOURSELF', 'The tree lives. You become its heart.'],
    ['LET THE TREE FALL', 'The realms end. The dead rest.'],
  ];
  opts.forEach(([label, sub], i) => {
    const y = 318 + i * 96;
    const selected = sel === i;
    if (selected) {
      const bg = ctx.createLinearGradient(W / 2 - 300, 0, W / 2 + 300, 0);
      bg.addColorStop(0, 'rgba(216,189,134,0)');
      bg.addColorStop(0.5, 'rgba(216,189,134,0.12)');
      bg.addColorStop(1, 'rgba(216,189,134,0)');
      ctx.fillStyle = bg;
      rrect(ctx, W / 2 - 300, y - 36, 600, 76, 3);
      ctx.fill();
      ctx.strokeStyle = rgba(GOLD, 0.5 + Math.sin(t * 3) * 0.2);
      ctx.lineWidth = 1;
      rrect(ctx, W / 2 - 300, y - 36, 600, 76, 3);
      ctx.stroke();
      diamond(ctx, W / 2 - 278, y, 4, rgba(GOLD, 0.9));
      diamond(ctx, W / 2 + 278, y, 4, rgba(GOLD, 0.9));
    }
    text(ctx, label, W / 2, y, {
      size: 21, align: 'center', color: selected ? BONE : 'rgba(160,170,178,0.7)', spacing: 3, display: true,
      weight: selected ? '600' : '500',
    });
    text(ctx, sub, W / 2, y + 25, {
      size: 16, align: 'center', color: selected ? 'rgba(216,189,134,0.9)' : 'rgba(150,158,166,0.55)', italic: true,
    });
  });
  text(ctx, '↑ ↓  weigh your choice     ENTER  decide', W / 2, H - 42, {
    size: 10, align: 'center', color: 'rgba(200,208,216,0.42)', spacing: 2,
  });
  ctx.restore();
}

export function drawSealWarning(ctx, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
