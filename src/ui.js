// Interface painting: title, HUD, menus, map, lore, endings.

import {
  W, H, TAU, clamp, lerp, rgba, text, wrapText, makeCanvas, easeOutCubic, hash,
} from './core.js';
import { IMAGES, drawVignette } from './art.js';
import { Audio } from './audio.js';

const GOLD = '#d8bd86';
const BONE = '#e9e2d2';
const DIM = '#9aa3a8';
const INK = '#0a0c10';

function panel(ctx, x, y, w, h, alpha = 0.86) {
  ctx.save();
  ctx.fillStyle = rgba('#0a0e13', alpha);
  ctx.fillRect(x, y, w, h);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, 'rgba(210,190,150,0.12)');
  g.addColorStop(0.5, 'rgba(210,190,150,0.02)');
  g.addColorStop(1, 'rgba(0,0,0,0.2)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(216,189,134,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.strokeStyle = 'rgba(216,189,134,0.8)';
  ctx.lineWidth = 2;
  const c = 12;
  for (const [cx, cy, dx, dy] of [
    [x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1],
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
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - 12, y);
  ctx.moveTo(x + 12, y);
  ctx.lineTo(x + w / 2, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x + 5, y);
  ctx.lineTo(x, y + 6);
  ctx.lineTo(x - 5, y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawButton(ctx, label, x, y, selected, t, small = false) {
  const size = small ? 16 : 22;
  ctx.save();
  if (selected) {
    const pulse = 0.55 + Math.sin(t * 3) * 0.2;
    ctx.globalAlpha = 1;
    ctx.fillStyle = rgba('#d8bd86', 0.07);
    ctx.fillRect(x - 160, y - size, 320, size + 12);
    ctx.strokeStyle = rgba('#d8bd86', pulse * 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 150, y - size - 4);
    ctx.lineTo(x + 150, y - size - 4);
    ctx.moveTo(x - 150, y + 8);
    ctx.lineTo(x + 150, y + 8);
    ctx.stroke();
  }
  text(ctx, label, x, y, {
    size,
    align: 'center',
    color: selected ? BONE : DIM,
    spacing: small ? 2 : 4,
    shadow: selected ? 'rgba(0,0,0,0.8)' : null,
  });
  if (selected) {
    const bx = x - ctx.measureText(label).width / 2 - 34;
    ctx.fillStyle = rgba('#d8bd86', 0.8);
    const d = 4 + Math.sin(t * 4) * 1.4;
    ctx.beginPath();
    ctx.moveTo(bx - d, y - size * 0.35);
    ctx.lineTo(bx + d, y - size * 0.35);
    ctx.lineTo(bx, y + 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawTitle(ctx, t, sel, hasSave, saveInfo) {
  const img = IMAGES['bg/strand'];
  ctx.save();
  ctx.fillStyle = '#06090e';
  ctx.fillRect(0, 0, W, H);
  if (img && img.complete) {
    const scale = Math.max((W * 1.16) / img.width, (H * 1.2) / img.height);
    const iw = img.width * scale;
    const ih = img.height * scale;
    const ox = (W - iw) / 2 + Math.sin(t * 0.05) * 40;
    const oy = (H - ih) / 2 + Math.cos(t * 0.04) * 18;
    ctx.drawImage(img, ox, oy, iw, ih);
    const wash = ctx.createLinearGradient(0, 0, 0, H);
    wash.addColorStop(0, 'rgba(10,16,26,0.55)');
    wash.addColorStop(0.55, 'rgba(8,12,18,0.45)');
    wash.addColorStop(1, 'rgba(4,6,9,0.92)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);
  }
  for (let i = 0; i < 44; i++) {
    const seed = i * 7.13;
    const x = (hash(seed) * W + t * (6 + hash(seed + 2) * 12)) % W;
    const y = H - ((t * (10 + hash(seed + 3) * 22) + hash(seed + 4) * H) % H);
    const a = 0.15 + Math.sin(t * 2 + seed) * 0.1;
    ctx.fillStyle = rgba('#ffd9a0', Math.max(0, a));
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  const titleY = 168;
  ctx.save();
  ctx.globalAlpha = 1;
  text(ctx, 'RAGNARÖK', W / 2, titleY, {
    size: 76, align: 'center', color: '#f0e7d6', spacing: 14, weight: '300',
    shadow: 'rgba(0,0,0,0.85)',
  });
  text(ctx, 'THE LAST OATH', W / 2, titleY + 42, {
    size: 20, align: 'center', color: GOLD, spacing: 12, weight: '400',
  });
  ornament(ctx, W / 2, titleY + 66, 260);
  ctx.restore();
  const items = ['NEW OATH', ...(hasSave ? ['CONTINUE'] : []), 'CONTROLS'];
  const baseY = 330;
  items.forEach((label, i) => {
    drawButton(ctx, label, W / 2, baseY + i * 46, sel === i, t);
  });
  text(ctx, 'Walk the broken realms. Keep the oath. Choose what the tree becomes.', W / 2, H - 74, {
    size: 14, align: 'center', color: 'rgba(220,226,232,0.6)', spacing: 0.6, italic: true,
  });
  text(ctx, '↑ ↓  choose     ENTER  begin', W / 2, H - 44, {
    size: 12, align: 'center', color: 'rgba(200,208,216,0.45)', spacing: 2,
  });
  if (saveInfo) {
    text(ctx, saveInfo, W - 26, H - 22, { size: 11, align: 'right', color: 'rgba(200,208,216,0.4)' });
  }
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
    g.addColorStop(0, '#f0a0a0');
    g.addColorStop(0.5, '#c34a4a');
    g.addColorStop(1, '#7d2222');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#2a0f12';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,220,0.5)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.quadraticCurveTo(-7, 0, -2, 3);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(20,22,26,0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,190,180,0.35)';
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
    ctx.fillStyle = '#f5e2b0';
    ctx.fillRect(-5, -8, 10, 2.5);
  } else {
    ctx.fillStyle = 'rgba(20,22,26,0.5)';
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
  ctx.globalAlpha = filled ? 1 : 0.32;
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
  ctx.fillStyle = filled ? '#dfe8ef' : 'rgba(120,130,140,0.45)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#2b333a' : 'rgba(160,160,160,0.4)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
}

export function drawHUD(ctx, game, t) {
  const p = game.player;
  ctx.save();
  const hx = 30;
  const hy = 34;
  for (let i = 0; i < p.hpMax; i++) {
    heartIcon(ctx, hx + i * 22, hy, i < p.hp);
  }
  for (let i = 0; i < p.meadMax; i++) {
    meadIcon(ctx, hx + 4 + i * 18, hy + 26, i < p.mead);
  }
  const axeX = hx + 4 + p.meadMax * 18 + 10;
  for (let i = 0; i < (p.axeMax || 0); i++) {
    axeIcon(ctx, axeX + i * 17, hy + 26, i < p.axes);
  }
  if (game.shards > 0) {
    ctx.save();
    ctx.translate(hx, hy + 50);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(5, 0);
    ctx.lineTo(0, 6);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fillStyle = 'rgba(200,180,255,0.9)';
    ctx.fill();
    ctx.restore();
    text(ctx, String(game.shards), hx + 12, hy + 54, { size: 13, color: 'rgba(220,214,232,0.8)' });
  }
  const abil = [];
  abil.push(['AXE', 'F']);
  if (game.hasDash) abil.push(['DASH', 'SHIFT']);
  if (game.hasDoubleJump) abil.push(['WOLF LEAP', 'JUMP x2']);
  let ay = H - 42;
  for (const [name, key] of abil.reverse()) {
    text(ctx, name, 30, ay, { size: 10, color: 'rgba(190,220,235,0.5)', spacing: 2 });
    text(ctx, key, 30 + ctx.measureText(name).width + 62, ay, { size: 10, color: 'rgba(190,220,235,0.3)', spacing: 1 });
    ay -= 16;
  }
  const obj = game.objective ? game.objective() : '';
  if (obj) {
    text(ctx, 'OATH', W - 30, 30, { size: 10, align: 'right', color: 'rgba(216,189,134,0.62)', spacing: 3 });
    text(ctx, obj, W - 30, 50, { size: 13, align: 'right', color: 'rgba(232,226,214,0.9)', shadow: 'rgba(0,0,0,0.85)' });
  }
  ctx.restore();

  if (game.bossFight && !game.bossFight.dead && game.bossFight.state !== 'dormant') {
    const b = game.bossFight;
    const w = 430;
    const x = W / 2 - w / 2;
    const y = H - 62;
    ctx.save();
    ctx.fillStyle = 'rgba(6,8,12,0.72)';
    ctx.fillRect(x - 14, y - 26, w + 28, 46);
    ctx.strokeStyle = 'rgba(200,170,120,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 14.5, y - 26.5, w + 29, 47);
    text(ctx, b.name, W / 2, y - 8, { size: 15, align: 'center', color: '#e8dcc4', spacing: 4 });
    ctx.fillStyle = 'rgba(30,14,16,0.9)';
    ctx.fillRect(x, y + 2, w, 8);
    const pct = b.barPct;
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, '#8a2230');
    g.addColorStop(0.6, '#c8433f');
    g.addColorStop(1, '#e8a06a');
    ctx.fillStyle = g;
    ctx.fillRect(x, y + 2, w * pct, 8);
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeRect(x + 0.5, y + 2.5, w - 1, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, y + 2, w * pct, 2);
    ctx.restore();
  }
}

export function drawBanner(ctx, game) {
  if (game.roomBanner <= 0) return;
  const t = game.roomBanner;
  const a = t > 2.6 ? (3.4 - t) / 0.8 : Math.min(1, t / 1.1);
  ctx.save();
  ctx.globalAlpha = clamp(a, 0, 1);
  const y = 96;
  text(ctx, game.room.name, W / 2, y, { size: 30, align: 'center', color: '#e9e2d2', spacing: 6, weight: '300', shadow: 'rgba(0,0,0,0.9)' });
  text(ctx, game.room.subtitle, W / 2, y + 24, { size: 13, align: 'center', color: rgba(GOLD, 0.85), spacing: 2, italic: true });
  ornament(ctx, W / 2, y + 42, 200, GOLD, 0.5 * a);
  ctx.restore();
}

export function drawMessage(ctx, game) {
  if (!game.message) return;
  const m = game.message;
  const a = Math.min(1, m.t / 0.6) * Math.min(1, (m.max - m.t) / 0.3);
  ctx.save();
  ctx.globalAlpha = clamp(a, 0, 1);
  const lines = wrapText(ctx, m.text, 620, 16);
  const h = lines.length * 22 + 18;
  const y = H - 128 - h;
  ctx.fillStyle = 'rgba(6,9,13,0.6)';
  ctx.fillRect(W / 2 - 330, y, 660, h);
  ctx.strokeStyle = 'rgba(216,189,134,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(W / 2 - 330.5, y + 0.5, 661, h - 1);
  lines.forEach((ln, i) => {
    text(ctx, ln, W / 2, y + 24 + i * 22, { size: 16, align: 'center', color: '#e6dfd0' });
  });
  ctx.restore();
}

export function drawInteractPrompt(ctx, game) {
  if (!game.nearInteract || game.loreOpen || game.transition) return;
  const p = game.player;
  const x = clamp(p.x - game.cam.x, 90, W - 90);
  const y = clamp(p.y - game.cam.y - 76, 60, H - 60);
  ctx.save();
  const a = 0.7 + Math.sin(game.time * 3) * 0.2;
  ctx.globalAlpha = a;
  const label = `[E]  ${game.nearInteract.text}`;
  ctx.font = "14px 'Iowan Old Style', Palatino, Georgia, serif";
  const w = ctx.measureText(label).width + 26;
  ctx.fillStyle = 'rgba(6,9,13,0.78)';
  ctx.fillRect(x - w / 2, y - 16, w, 24);
  ctx.strokeStyle = 'rgba(216,189,134,0.5)';
  ctx.strokeRect(x - w / 2 + 0.5, y - 15.5, w - 1, 23);
  text(ctx, label, x, y + 1, { size: 14, align: 'center', color: '#efe6d2', spacing: 0.5 });
  ctx.restore();
}

export function drawLore(ctx, game, t) {
  if (!game.loreOpen) return;
  const l = game.loreOpen;
  const a = Math.min(1, (l.t || 0) + 0.2);
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.55)';
  ctx.fillRect(0, 0, W, H);
  const w = 660;
  const h = 250;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2 + 20;
  panel(ctx, x, y, w, h, 0.92);
  text(ctx, l.title, W / 2, y + 46, { size: 26, align: 'center', color: '#efe6d2', spacing: 4, weight: '300' });
  ornament(ctx, W / 2, y + 62, 220);
  l.lines.forEach((ln, i) => {
    const lines = wrapText(ctx, ln, w - 90, 16);
    lines.forEach((line, j) => {
      text(ctx, line, W / 2, y + 96 + i * 40 + j * 21, {
        size: 16, align: 'center', color: 'rgba(226,220,206,0.86)', italic: true,
      });
    });
  });
  text(ctx, 'E  or  ESC  to close', W / 2, y + h - 18, { size: 11, align: 'center', color: 'rgba(200,208,216,0.4)', spacing: 2 });
  ctx.restore();
}

export const PAUSE_ITEMS = ['RESUME', 'MAP', 'CONTROLS', 'SOUND', 'ABANDON RUN'];

export function drawPause(ctx, game, sel, t, muted) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.72)';
  ctx.fillRect(0, 0, W, H);
  const w = 420;
  const h = 360;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'THE OATH WAITS', W / 2, y + 50, { size: 22, align: 'center', color: '#efe6d2', spacing: 5, weight: '300' });
  ornament(ctx, W / 2, y + 66, 180);
  PAUSE_ITEMS.forEach((label, i) => {
    const l = label === 'SOUND' ? `SOUND   ${muted ? 'OFF' : 'ON'}` : label;
    drawButton(ctx, l, W / 2, y + 118 + i * 46, sel === i, t, true);
  });
  text(ctx, `deaths ${game.deaths}   shards ${game.shards}`, W / 2, y + h - 18, {
    size: 11, align: 'center', color: 'rgba(200,208,216,0.35)', spacing: 1,
  });
  ctx.restore();
}

export function drawControls(ctx, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.8)';
  ctx.fillRect(0, 0, W, H);
  const w = 700;
  const h = 430;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'THE OATH-KEEPER', W / 2, y + 46, { size: 24, align: 'center', color: '#efe6d2', spacing: 5, weight: '300' });
  ornament(ctx, W / 2, y + 64, 240);
  const rows = [
    ['A  D   /   ←  →', 'Walk and run'],
    ['SPACE  /  Z', 'Jump  (again in air: Wolf\'s Leap)'],
    ['J  /  X', 'Strike  (combo of three)'],
    ['SHIFT  /  K', 'Rune dash — pass through danger'],
    ['L  /  V', 'Drink mead, mend two wounds'],
    ['E', 'Rest, read, remember'],
    ['TAB  /  M', 'Map of the fractured realms'],
    ['ESC  /  P', 'Pause'],
  ];
  rows.forEach(([k, d], i) => {
    const yy = y + 104 + i * 34;
    text(ctx, k, x + 60, yy, { size: 15, color: GOLD, spacing: 1 });
    text(ctx, d, x + 280, yy, { size: 15, color: 'rgba(230,224,212,0.85)' });
  });
  text(ctx, 'Gamepad supported: A jump, X strike, B dash, Y mead, D-pad move.', W / 2, y + h - 44, {
    size: 12, align: 'center', color: 'rgba(200,208,216,0.45)',
  });
  text(ctx, 'ENTER  or  ESC  to return', W / 2, y + h - 20, { size: 11, align: 'center', color: 'rgba(200,208,216,0.4)', spacing: 2 });
  ctx.restore();
}

const MAP_LAYOUT = {
  strand: [0, 2], pass: [1, 2], barrow: [2, 1], fen: [2, 3], hall: [3, 3], stair: [4, 2], root: [5, 1],
};
const MAP_LINKS = [
  ['strand', 'pass'], ['pass', 'barrow'], ['pass', 'fen'], ['fen', 'hall'], ['hall', 'stair'], ['stair', 'root'],
];

export function drawMap(ctx, game, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,5,8,0.86)';
  ctx.fillRect(0, 0, W, H);
  const w = 820;
  const h = 500;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h);
  text(ctx, 'THE FRACTURED REALMS', W / 2, y + 44, { size: 22, align: 'center', color: '#efe6d2', spacing: 5, weight: '300' });
  ornament(ctx, W / 2, y + 60, 260);
  const cw = 110;
  const ch = 46;
  const gx = 112;
  const gy = 76;
  const ox = x + 62;
  const oy = y + 86;
  const pos = (id) => ({ x: ox + MAP_LAYOUT[id][0] * gx, y: oy + MAP_LAYOUT[id][1] * gy });
  ctx.strokeStyle = 'rgba(216,189,134,0.22)';
  ctx.lineWidth = 1.4;
  for (const [a, b] of MAP_LINKS) {
    const pa = pos(a);
    const pb = pos(b);
    ctx.beginPath();
    ctx.moveTo(pa.x + cw, pa.y + ch / 2);
    ctx.lineTo(pa.x + cw + (pb.x - pa.x - cw) / 2, pa.y + ch / 2);
    ctx.lineTo(pa.x + cw + (pb.x - pa.x - cw) / 2, pb.y + ch / 2);
    ctx.lineTo(pb.x, pb.y + ch / 2);
    ctx.stroke();
  }
  for (const id of Object.keys(MAP_LAYOUT)) {
    const pnt = pos(id);
    const seen = game.visited && game.visited.has(id);
    const current = game.roomId === id;
    ctx.fillStyle = seen ? 'rgba(24,32,40,0.9)' : 'rgba(12,15,19,0.7)';
    ctx.fillRect(pnt.x, pnt.y, cw, ch);
    ctx.strokeStyle = current ? '#e0c78c' : seen ? 'rgba(216,189,134,0.55)' : 'rgba(180,190,200,0.18)';
    ctx.lineWidth = current ? 2 : 1;
    ctx.strokeRect(pnt.x + 0.5, pnt.y + 0.5, cw - 1, ch - 1);
    const label = seen ? game.roomNames[id] : 'UNKNOWN';
    text(ctx, label, pnt.x + cw / 2, pnt.y + ch / 2 + 5, {
      size: seen ? 12 : 10, align: 'center',
      color: current ? '#f2e6c8' : seen ? 'rgba(226,220,206,0.75)' : 'rgba(200,208,216,0.25)',
      spacing: 1,
    });
    if (current) {
      const glow = 0.5 + Math.sin(t * 3) * 0.3;
      ctx.strokeStyle = rgba('#ffe3a8', glow);
      ctx.lineWidth = 1;
      ctx.strokeRect(pnt.x - 3.5, pnt.y - 3.5, cw + 7, ch + 7);
    }
    if (seen && ROOM_BOSS[id]) {
      const bx = pnt.x + cw - 12;
      const by = pnt.y + 12;
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, TAU);
      ctx.fillStyle = game.flags[ROOM_BOSS[id]] ? 'rgba(150,200,180,0.7)' : 'rgba(220,90,90,0.9)';
      ctx.fill();
    }
  }
  text(ctx, 'Red mark: a guardian still stands.  Lit halls are halls you have walked.', W / 2, y + h - 48, {
    size: 11, align: 'center', color: 'rgba(200,208,216,0.42)',
  });
  text(ctx, 'TAB  /  ESC  to close', W / 2, y + h - 22, { size: 11, align: 'center', color: 'rgba(200,208,216,0.4)', spacing: 2 });
  ctx.restore();
}

const ROOM_BOSS = { hall: 'cairn', root: 'hrimnir' };

export function drawDeath(ctx, game, t) {
  const a = clamp((game.player.deathT - 0.4) / 0.8, 0, 1);
  ctx.save();
  ctx.globalAlpha = a * 0.82;
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = a;
  text(ctx, 'YOU FALL', W / 2, H / 2 - 10, { size: 44, align: 'center', color: '#e7dccb', spacing: 10, weight: '300' });
  text(ctx, 'The oath does not release you.', W / 2, H / 2 + 28, {
    size: 15, align: 'center', color: 'rgba(216,189,134,0.75)', italic: true,
  });
  ctx.restore();
}

export function drawEnding(ctx, game, ending, t, stats) {
  ctx.save();
  ctx.fillStyle = '#04060a';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 50; i++) {
    const seed = i * 3.71;
    const x = (hash(seed) * W + t * (4 + hash(seed + 6) * 10)) % W;
    const y = H - ((t * (8 + hash(seed + 7) * 16) + hash(seed + 8) * H) % H);
    ctx.fillStyle = rgba(ending === 'take' ? '#a9e8ff' : '#ffc98a', 0.12 + Math.sin(t * 2 + seed) * 0.08);
    ctx.fillRect(x, y, 1.8, 1.8);
  }
  const y0 = 90;
  text(ctx, ending === 'take' ? 'THE OATH CARRIED' : 'THE OATH RELEASED', W / 2, y0, {
    size: 34, align: 'center', color: '#f0e7d6', spacing: 8, weight: '300',
  });
  ornament(ctx, W / 2, y0 + 26, 280);
  const lines = ending === 'take'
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
  lines.forEach((ln, i) => {
    const row = wrapText(ctx, ln, 700, 17);
    row.forEach((line, j) => {
      text(ctx, line, W / 2, 210 + i * 44 + j * 24, {
        size: 17, align: 'center', color: 'rgba(232,226,212,0.88)', italic: true,
      });
    });
  });
  text(ctx, `Time ${stats.time}   ·   Deaths ${stats.deaths}   ·   Shards ${stats.shards}   ·   Hearts ${stats.hearts}`, W / 2, H - 96, {
    size: 13, align: 'center', color: 'rgba(216,189,134,0.7)', spacing: 1,
  });
  text(ctx, 'ENTER  return to the shore', W / 2, H - 54, { size: 12, align: 'center', color: 'rgba(200,208,216,0.45)', spacing: 2 });
  ctx.restore();
}

export function drawChoice(ctx, t, sel) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,6,10,0.9)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'THE ROOT IS OPEN', W / 2, 150, { size: 34, align: 'center', color: '#f0e7d6', spacing: 8, weight: '300' });
  ornament(ctx, W / 2, 176, 260);
  text(ctx, 'The World Tree is dying. Whatever you do now, it will remember.', W / 2, 216, {
    size: 16, align: 'center', color: 'rgba(226,220,206,0.8)', italic: true,
  });
  const opts = [
    ['TAKE THE ROOT INTO YOURSELF', 'The tree lives. You become its heart.'],
    ['LET THE TREE FALL', 'The realms end. The dead rest.'],
  ];
  opts.forEach(([label, sub], i) => {
    const y = 300 + i * 92;
    const selected = sel === i;
    if (selected) {
      ctx.fillStyle = 'rgba(216,189,134,0.08)';
      ctx.fillRect(W / 2 - 290, y - 34, 580, 74);
      ctx.strokeStyle = rgba('#d8bd86', 0.45);
      ctx.lineWidth = 1;
      ctx.strokeRect(W / 2 - 290.5, y - 34.5, 581, 75);
    }
    text(ctx, label, W / 2, y, { size: 20, align: 'center', color: selected ? BONE : DIM, spacing: 3 });
    text(ctx, sub, W / 2, y + 24, { size: 13, align: 'center', color: selected ? 'rgba(216,189,134,0.85)' : 'rgba(150,158,166,0.6)', italic: true });
  });
  ctx.restore();
}

export function drawSealWarning(ctx, t) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
