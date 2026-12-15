// Environment painting: parallax backdrops, carved stone, props, atmosphere.
// Everything is drawn with the canvas API in a painted, brushy style.

import {
  W, H, TAU, clamp, lerp, hash, hash2, noise1, rgba, mixHex,
  smoothShape, radialShade, linearShade, text, makeCanvas, rand,
} from './core.js';
import { drawViking } from './actors.js';

export const IMAGES = {};

export function loadImages(manifest) {
  const jobs = Object.entries(manifest).map(
    ([key, src]) =>
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          IMAGES[key] = img;
          resolve();
        };
        img.onerror = () => resolve();
        img.src = src;
      })
  );
  return Promise.all(jobs);
}

// ---------------------------------------------------------------- backdrop

const fogCache = new Map();
function fogSprite(color) {
  let c = fogCache.get(color);
  if (c) return c;
  c = makeCanvas(256, 128);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 64, 4, 128, 64, 120);
  grd.addColorStop(0, rgba(color, 0.55));
  grd.addColorStop(0.45, rgba(color, 0.28));
  grd.addColorStop(1, rgba(color, 0));
  g.fillStyle = grd;
  g.save();
  g.translate(128, 64);
  g.scale(1, 0.5);
  g.beginPath();
  g.arc(0, 0, 120, 0, TAU);
  g.fill();
  g.restore();
  fogCache.set(color, c);
  return c;
}

function silhouetteColor(pal, t) {
  return mixHex(pal.rockDeep, pal.fog, t);
}

export function drawBackdrop(ctx, room, cam, time) {
  const pal = room.palette;
  const img = IMAGES['bg/' + room.bg];

  // base sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, mixHex(pal.grade, '#05070b', 0.55));
  sky.addColorStop(0.55, mixHex(pal.grade, '#0b0f14', 0.3));
  sky.addColorStop(1, mixHex(pal.rockDeep, '#05070a', 0.4));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  if (img && img.complete) {
    const needW = W + Math.max(0, room.w - W) * 0.16 + 40;
    const scale = Math.max(needW / img.width, (H * 1.14) / img.height);
    const iw = img.width * scale;
    const ih = img.height * scale;
    const ox = (W - iw) / 2 - cam.x * 0.16;
    const oy = (H - ih) / 2 - Math.max(0, cam.y) * 0.1;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(img, ox, oy, iw, ih);
    ctx.restore();
    // atmospheric wash: pulls the plate into the room's grade
    const wash = ctx.createLinearGradient(0, 0, 0, H);
    wash.addColorStop(0, rgba(pal.grade, 0.42));
    wash.addColorStop(0.5, rgba(pal.grade, 0.2));
    wash.addColorStop(1, rgba(pal.rockDeep, 0.55));
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  } else if (room.id === 'stair') {
    drawStairSky(ctx, room, cam, time);
  } else {
    drawSkyFallback(ctx, room, cam, time);
  }

  drawMidLayer(ctx, room, cam, time);
  drawNearLayer(ctx, room, cam, time);
}

function drawStairSky(ctx, room, cam, time) {
  const pal = room.palette;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a0e24');
  g.addColorStop(0.45, '#182046');
  g.addColorStop(0.78, '#2b3358');
  g.addColorStop(1, '#141a30');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // stars
  for (let i = 0; i < 140; i++) {
    const sx = (hash(i * 3.17) * (W + 200) - cam.x * 0.02) % W;
    const sy = hash(i * 7.31) * H * 0.62;
    const a = 0.2 + hash(i * 5.7) * 0.6 + Math.sin(time * 1.4 + i) * 0.12;
    ctx.fillStyle = rgba('#dfe8ff', Math.max(0, a));
    const s = hash(i * 2.2) > 0.9 ? 2.2 : 1.3;
    ctx.fillRect((sx + W) % W, sy, s, s);
  }

  // moon and its halo
  const mx = W * 0.78 - cam.x * 0.03;
  const my = 96;
  const mg = ctx.createRadialGradient(mx, my, 8, mx, my, 190);
  mg.addColorStop(0, 'rgba(226,235,255,0.55)');
  mg.addColorStop(0.12, 'rgba(196,214,255,0.22)');
  mg.addColorStop(1, 'rgba(160,190,255,0)');
  ctx.fillStyle = mg;
  ctx.fillRect(mx - 200, my - 200, 400, 400);
  ctx.beginPath();
  ctx.arc(mx, my, 26, 0, TAU);
  ctx.fillStyle = 'rgba(236,242,255,0.9)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(mx - 9, my - 5, 6, 0, TAU);
  ctx.arc(mx + 8, my + 8, 4.5, 0, TAU);
  ctx.fillStyle = 'rgba(190,204,232,0.5)';
  ctx.fill();

  // cloud bands
  for (let i = 0; i < 5; i++) {
    const y = 170 + i * 62;
    const x = (-cam.x * (0.04 + i * 0.02) + time * (4 + i * 2)) % (W + 400) - 200;
    const cg = ctx.createLinearGradient(0, y - 30, 0, y + 30);
    cg.addColorStop(0, 'rgba(150,166,214,0)');
    cg.addColorStop(0.5, `rgba(150,166,214,${0.06 + (4 - i) * 0.015})`);
    cg.addColorStop(1, 'rgba(150,166,214,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(x - 260, y - 32, W + 520, 64);
  }

  // three mountain ranges in atmospheric perspective
  for (let layer = 0; layer < 3; layer++) {
    const off = cam.x * (0.03 + layer * 0.035);
    ctx.beginPath();
    ctx.moveTo(-20, H);
    for (let x = -20; x <= W + 40; x += 26) {
      const wx = x + off;
      const y = 350 - layer * 34
        - Math.abs(noise1(wx * 0.0035 + layer * 20)) * (100 + layer * 40)
        - noise1(wx * 0.02 + layer) * 12;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 40, H);
    ctx.closePath();
    ctx.fillStyle = rgba(mixHex('#10162c', '#5f6b9a', 0.25 + layer * 0.16), 0.9);
    ctx.fill();
  }

  // the great tree rising behind everything
  drawWorldTree(ctx, W * 0.42 - cam.x * 0.06, 500, 2.6, pal, 0.3, time);
  drawWorldTree(ctx, W * 0.86 - cam.x * 0.05, 560, 2.0, pal, 0.22, time);

  // floating rock islands
  for (let i = 0; i < 4; i++) {
    const ix = ((i * 380 - cam.x * 0.12 + 120) % (W + 500)) - 250;
    const iy = 120 + i * 74 + Math.sin(time * 0.3 + i) * 6;
    const s = 0.7 + hash(i) * 0.7;
    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.quadraticCurveTo(-20, -22, 30, -18);
    ctx.quadraticCurveTo(56, -6, 34, 10);
    ctx.quadraticCurveTo(6, 26, -22, 16);
    ctx.closePath();
    ctx.fillStyle = 'rgba(30,36,64,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,170,230,0.18)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
}

function drawSkyFallback(ctx, room, cam, time) {
  const pal = room.palette;
  // stars
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const x = (hash(i * 3.7) * room.w - cam.x * 0.05) % W;
    const y = hash(i * 9.1) * H * 0.6;
    const a = 0.15 + hash(i * 5.3) * 0.5;
    ctx.fillStyle = rgba(pal.rim, a);
    ctx.fillRect((x + W) % W, y, 1.6, 1.6);
  }
  ctx.restore();
  // aurora bands
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    const yBase = 60 + b * 34;
    ctx.moveTo(0, yBase);
    for (let x = 0; x <= W; x += 24) {
      ctx.lineTo(x, yBase + Math.sin(x * 0.006 + time * 0.25 + b) * 18);
    }
    ctx.lineTo(W, yBase + 60);
    ctx.lineTo(0, yBase + 60);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, yBase, 0, yBase + 70);
    g.addColorStop(0, rgba(pal.accent, 0.12));
    g.addColorStop(1, rgba(pal.accent, 0));
    ctx.fillStyle = g;
    ctx.fill();
  }
  // far mountains
  for (let layer = 0; layer < 2; layer++) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    const off = cam.x * (0.05 + layer * 0.04);
    for (let x = 0; x <= W + 40; x += 40) {
      const wx = x + off;
      const y = 300 - layer * 60 - noise1(wx * 0.004 + layer * 10) * 90 - noise1(wx * 0.02) * 20;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W + 40, H);
    ctx.closePath();
    ctx.fillStyle = silhouetteColor(pal, 0.18 + layer * 0.12);
    ctx.fill();
  }
}

function drawMidLayer(ctx, room, cam, time) {
  const pal = room.palette;
  const off = cam.x * 0.36;
  const yoff = Math.max(0, cam.y) * 0.2;
  ctx.save();
  ctx.globalAlpha = 0.75;

  const drawColonnade = (x, y, h, w, alpha) => {
    ctx.fillStyle = rgba(mixHex(pal.rockDeep, pal.fog, 0.22), alpha);
    ctx.fillRect(x, y, w, h);
    // capital + base
    ctx.fillRect(x - w * 0.3, y, w * 1.6, 10);
    ctx.fillRect(x - w * 0.35, y + h - 14, w * 1.7, 14);
    // arch between this and the next
  };

  if (room.id === 'barrow' || room.id === 'hall') {
    for (let i = 0; i < 9; i++) {
      const x = i * 260 - (off % 260) - 100;
      drawColonnade(x, 40 - yoff, 460, 46, 0.55);
      ctx.beginPath();
      ctx.moveTo(x + 28, 50 - yoff);
      ctx.quadraticCurveTo(x + 130, 6 - yoff, x + 232 + 28, 50 - yoff);
      ctx.lineTo(x + 232 + 28, 64 - yoff);
      ctx.quadraticCurveTo(x + 130, 22 - yoff, x + 28, 64 - yoff);
      ctx.closePath();
      ctx.fillStyle = rgba(mixHex(pal.rockDeep, pal.fog, 0.2), 0.45);
      ctx.fill();
    }
  } else if (room.id === 'fen') {
    for (let i = 0; i < 14; i++) {
      const x = i * 150 - (off % 150) - 60;
      const h = 190 + hash(i * 3.1) * 130;
      drawDeadTree(ctx, x, 470 - yoff, h, 0.22, mixHex(pal.rockDeep, pal.fog, 0.25), 0.5, i * 7.7);
    }
  } else if (room.id === 'strand') {
    for (let i = 0; i < 8; i++) {
      const x = i * 240 - (off % 240) - 80;
      const h = 120 + hash(i * 5.9) * 150;
      ctx.beginPath();
      ctx.moveTo(x - 40, 470 - yoff);
      ctx.quadraticCurveTo(x - 12, 470 - h, x + 6, 470 - yoff);
      ctx.closePath();
      ctx.fillStyle = rgba(mixHex(pal.rockDeep, pal.fog, 0.28), 0.6);
      ctx.fill();
    }
    // aurora above the sea
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      const yb = 70 + b * 30;
      ctx.moveTo(0, yb);
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, yb + Math.sin(x * 0.007 + time * 0.4 + b * 1.7) * 16);
      ctx.lineTo(W, yb + 54);
      ctx.lineTo(0, yb + 54);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, yb, 0, yb + 60);
      g.addColorStop(0, rgba(pal.accent, 0.1));
      g.addColorStop(1, rgba(pal.accent, 0));
      ctx.fillStyle = g;
      ctx.fill();
    }
  } else if (room.id === 'pass') {
    for (let i = 0; i < 12; i++) {
      const x = i * 170 - (off % 170) - 60;
      const h = 200 + hash(i * 8.3) * 220;
      const w = 34 + hash(i * 2.2) * 30;
      ctx.beginPath();
      ctx.moveTo(x - w, 500 - yoff);
      ctx.lineTo(x - w * 0.6, 500 - h);
      ctx.lineTo(x + w * 0.5, 500 - h * 0.92);
      ctx.lineTo(x + w, 500 - yoff);
      ctx.closePath();
      ctx.fillStyle = rgba(mixHex(pal.rockDeep, pal.fog, 0.24), 0.55);
      ctx.fill();
    }
  } else if (room.id === 'stair') {
    // distant stairs and colossal branches
    for (let i = 0; i < 12; i++) {
      const x = i * 130 - (off % 130) - 40;
      const y = 430 - i * 26 - yoff;
      ctx.fillStyle = rgba(mixHex(pal.rockDeep, pal.fog, 0.25), 0.35);
      ctx.fillRect(x, y, 130, 16);
      ctx.fillRect(x + 118, y, 16, 70);
    }
    drawWorldTree(ctx, W * 0.62 - off * 0.5, 300 - yoff * 0.4, 1.5, pal, 0.3, time);
  } else if (room.id === 'root') {
    for (let i = 0; i < 5; i++) {
      const x = i * 420 - (off % 420) - 100;
      ctx.beginPath();
      ctx.moveTo(x, 540);
      ctx.bezierCurveTo(x + 120, 380 - yoff, x + 260, 320 - yoff, x + 420, 300 - yoff);
      ctx.lineTo(x + 420, 330 - yoff);
      ctx.bezierCurveTo(x + 280, 350 - yoff, x + 150, 420 - yoff, x + 40, 540);
      ctx.closePath();
      ctx.fillStyle = rgba(mixHex(pal.rockDeep, pal.fog, 0.2), 0.5);
      ctx.fill();
    }
    drawWorldTree(ctx, W * 0.5 - off * 0.4, 320 - yoff * 0.4, 2.2, pal, 0.22, time);
  }
  ctx.restore();
}

function drawNearLayer(ctx, room, cam, time) {
  const pal = room.palette;
  const off = cam.x * 0.62;
  const yoff = Math.max(0, cam.y) * 0.4;
  ctx.save();
  if (room.id === 'fen') {
    for (let i = 0; i < 8; i++) {
      const x = i * 300 - (off % 300) - 100;
      const h = 150 + hash(i * 4.4) * 90;
      drawDeadTree(ctx, x, 520 - yoff, h, 0.3, mixHex(pal.rockDeep, '#000000', 0.3), 0.55, i * 3.3);
    }
  } else if (room.id === 'barrow' || room.id === 'root') {
    for (let i = 0; i < 8; i++) {
      const x = i * 340 - (off % 340) - 100;
      const y0 = -40;
      const h = 260 + hash(i * 6.1) * 120;
      ctx.beginPath();
      ctx.moveTo(x, y0 - yoff);
      ctx.bezierCurveTo(x + 8, y0 + h * 0.4 - yoff, x - 26, y0 + h * 0.7 - yoff, x + 4, y0 + h - yoff);
      ctx.lineWidth = 10;
      ctx.strokeStyle = rgba(mixHex(pal.rockDeep, '#000', 0.2), 0.5);
      ctx.stroke();
    }
  } else if (room.id === 'hall') {
    for (let i = 0; i < 6; i++) {
      const x = i * 400 - (off % 400) - 120;
      ctx.fillStyle = rgba(mixHex(pal.rockDeep, '#000', 0.25), 0.6);
      ctx.fillRect(x, -40 - yoff, 54, 300);
      ctx.fillRect(x - 12, 250 - yoff, 78, 16);
    }
  }
  ctx.restore();
}

function drawDeadTree(ctx, x, groundY, h, lean, color, alpha, seed) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  const branch = (x0, y0, ang, len, width, depth) => {
    if (depth <= 0 || len < 5) return;
    const x1 = x0 + Math.sin(ang) * len;
    const y1 = y0 - Math.cos(ang) * len;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.4 + Math.sin(seed + depth) * 5, y0 - len * 0.6, x1, y1);
    ctx.stroke();
    branch(x1, y1, ang - 0.45 - hash(seed + depth * 3) * 0.3, len * 0.66, width * 0.62, depth - 1);
    branch(x1, y1, ang + 0.4 + hash(seed + depth * 7) * 0.3, len * 0.6, width * 0.6, depth - 1);
  };
  branch(x, groundY, lean, h * 0.45, Math.max(2, h * 0.055), 4);
  ctx.restore();
}

export function drawWorldTree(ctx, x, y, scale, pal, alpha, time) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = rgba(pal.rim, 0.7);
  ctx.lineCap = 'round';
  const limb = (x0, y0, ang, len, w, d) => {
    if (d <= 0) return;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 - Math.sin(ang) * len;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + Math.cos(ang + 0.2) * len * 0.6, y0 - Math.sin(ang + 0.2) * len * 0.6, x1, y1);
    ctx.stroke();
    limb(x1, y1, ang + 0.5, len * 0.66, w * 0.6, d - 1);
    limb(x1, y1, ang - 0.35, len * 0.7, w * 0.58, d - 1);
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  limb(0, 0, Math.PI / 2 + 0.1, 90, 14, 4);
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------- terrain

export function drawTerrain(ctx, room, cam, time, view) {
  const pal = room.palette;
  const solids = room.solids;
  // sort so big masses sit behind thin shelves
  const ordered = solids.slice().sort((a, b) => (a.kind === 'ledge' ? 1 : 0) - (b.kind === 'ledge' ? 1 : 0));
  for (const r of ordered) {
    if (r.x + r.w < view.x - 40 || r.x > view.x + W + 40) continue;
    if (r.y + r.h < view.y - 40 || r.y > view.y + H + 40) continue;
    if (r.kind === 'ledge') drawLedge(ctx, r, pal, time, room);
    else drawMass(ctx, r, pal, time, room);
  }
}

function topProfile(r, amp = 7, step = 34) {
  const seed = r.x * 0.013 + r.y * 0.021;
  const pts = [];
  const n = Math.max(3, Math.round(r.w / step));
  for (let i = 0; i <= n; i++) {
    const x = r.x + (r.w * i) / n;
    // biased downward: the painted surface never rises above the collision top
    const wob = (hash2(seed + i * 1.7, i * 0.7) - 0.5) * amp;
    pts.push([x, r.y + 1 + Math.max(-1, Math.min(amp * 0.6, wob))]);
  }
  return pts;
}

function traceTop(ctx, pts) {
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
}

function drawMass(ctx, r, pal, time, room) {
  const seed = r.x * 0.013 + r.y * 0.021;
  const topPts = topProfile(r, 8);
  const bottom = r.y + r.h + 8;
  const taper = r.w > 90 ? Math.min(10, r.h * 0.12) : 0;
  const j1 = (hash2(r.x * 0.07, r.y * 0.11) - 0.5) * 5;
  const j2 = (hash2(r.x * 0.11, r.y * 0.05) - 0.5) * 5;
  ctx.beginPath();
  ctx.moveTo(r.x - 4 + j1, bottom);
  ctx.lineTo(r.x - 4 - taper, r.y + r.h * 0.55);
  ctx.lineTo(r.x - 3 + j1, topPts[0][1] + 7);
  traceTop(ctx, topPts);
  ctx.lineTo(r.x + r.w + 2 + j2, topPts[topPts.length - 1][1] + 7);
  ctx.lineTo(r.x + r.w + 4 + taper, r.y + r.h * 0.6);
  ctx.lineTo(r.x + r.w + 4 + j2, bottom);
  ctx.closePath();

  const g = ctx.createLinearGradient(0, r.y, 0, r.y + Math.min(r.h, 300));
  g.addColorStop(0, mixHex(pal.rockLit, pal.rockMid, 0.55));
  g.addColorStop(0.12, pal.rockMid);
  g.addColorStop(0.55, mixHex(pal.rockMid, pal.rockDeep, 0.8));
  g.addColorStop(1, pal.rockDeep);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba('#05070a', 0.75);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.clip();
  // deep shadow under the lip
  const lip = ctx.createLinearGradient(0, r.y, 0, r.y + 46);
  lip.addColorStop(0, rgba('#030507', 0.55));
  lip.addColorStop(1, rgba('#030507', 0));
  ctx.fillStyle = lip;
  ctx.fillRect(r.x - 6, r.y, r.w + 12, 46);
  // strata bands, wider and softer than before
  for (let i = 0; i < 5; i++) {
    const y = r.y + 34 + i * (Math.min(r.h, 260) / 5);
    if (y > r.y + r.h) break;
    ctx.beginPath();
    ctx.moveTo(r.x - 10, y);
    for (let x = r.x; x < r.x + r.w + 10; x += 40) {
      ctx.lineTo(x, y + Math.sin(x * 0.024 + i * 2 + seed) * 7);
    }
    ctx.lineWidth = 3 + hash(seed + i) * 6;
    ctx.strokeStyle = rgba(pal.rockDeep, 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r.x - 10, y - 5);
    for (let x = r.x; x < r.x + r.w + 10; x += 40) {
      ctx.lineTo(x, y - 5 + Math.sin(x * 0.024 + i * 2 + seed) * 7);
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(pal.rockLit, 0.12);
    ctx.stroke();
  }
  // cracks
  const cracks = Math.max(2, Math.round(r.w / 150));
  for (let i = 0; i < cracks; i++) {
    let cx = r.x + hash(seed + i * 3.3) * r.w;
    let cy = r.y + 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (hash(seed + i * 7 + s) - 0.5) * 30;
      cy += 14 + hash(seed + i * 3 + s) * 30;
      ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = rgba('#04060a', 0.55);
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  // embedded stones and small boulders
  for (let i = 0; i < 10; i++) {
    const sx = r.x + hash(seed + i * 11) * r.w;
    const sy = r.y + 22 + hash(seed + i * 13) * Math.min(r.h, 220);
    const rx = 5 + hash(seed + i) * 14;
    const ry = rx * (0.45 + hash(seed + i * 2) * 0.3);
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, hash(seed + i) * 3, 0, TAU);
    ctx.fillStyle = rgba(pal.rockDeep, 0.35);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx - 1, sy - 2, rx * 0.9, ry * 0.8, hash(seed + i) * 3, 0, TAU);
    ctx.fillStyle = rgba(pal.rockLit, 0.16);
    ctx.fill();
  }
  // side darkening so masses read as volumes
  const l = ctx.createLinearGradient(r.x - 4, 0, r.x + 34, 0);
  l.addColorStop(0, rgba('#030507', 0.6));
  l.addColorStop(1, rgba('#030507', 0));
  ctx.fillStyle = l;
  ctx.fillRect(r.x - 4, r.y, 38, r.h + 10);
  const rr = ctx.createLinearGradient(r.x + r.w + 4, 0, r.x + r.w - 34, 0);
  rr.addColorStop(0, rgba('#030507', 0.5));
  rr.addColorStop(1, rgba('#030507', 0));
  ctx.fillStyle = rr;
  ctx.fillRect(r.x + r.w - 34, r.y, 38, r.h + 10);
  ctx.restore();

  // snow / ash / moss cap
  const capColor = capOf(room.id, pal);
  const thick = 7 + hash(seed) * 5;
  ctx.beginPath();
  ctx.moveTo(r.x - 4, topPts[0][1] + 2);
  traceTop(ctx, topPts);
  ctx.lineTo(r.x + r.w + 4, topPts[topPts.length - 1][1] + 2);
  for (let i = topPts.length - 1; i >= 0; i--) {
    const p = topPts[i];
    const q = topPts[Math.max(i - 1, 0)];
    ctx.lineTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + thick * (0.55 + hash(seed + i) * 0.9));
  }
  ctx.closePath();
  const cg = ctx.createLinearGradient(0, r.y - 4, 0, r.y + thick + 8);
  cg.addColorStop(0, rgba(mixHex(capColor, '#ffffff', 0.5), 0.92));
  cg.addColorStop(1, rgba(capColor, 0.3));
  ctx.fillStyle = cg;
  ctx.fill();

  // dark lip line and a cold rim light
  ctx.beginPath();
  traceTop(ctx, topPts);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = rgba('#05070a', 0.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(topPts[0][0], topPts[0][1] - 1);
  traceTop(ctx, topPts.map((p) => [p[0], p[1] - 1]));
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = rgba(pal.rim, 0.4);
  ctx.stroke();
}

function drawLedge(ctx, r, pal, time, room) {
  const seed = r.x * 0.021 + r.y * 0.017;
  const depth = 34 + hash(seed) * 14;
  const pts = topProfile(r, 6, 30);
  const left = pts[0];
  const right = pts[pts.length - 1];
  // under-side with broken hanging rock
  const under = [];
  const chunks = 5;
  for (let i = 0; i <= chunks; i++) {
    const t = i / chunks;
    const x = right[0] - 8 - t * (r.w - 16);
    const y = r.y + depth * (i % 2 ? 0.55 : 1.0) + hash(seed + i * 5.3) * 16;
    under.push([x, y]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0], left[1]);
  traceTop(ctx, pts);
  ctx.lineTo(right[0] - 2, right[1] + 8);
  for (const p of under) ctx.lineTo(p[0], p[1]);
  ctx.lineTo(left[0] + 2, left[1] + 8);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, r.y - 2, 0, r.y + depth + 12);
  g.addColorStop(0, mixHex(pal.rockMid, pal.rockLit, 0.5));
  g.addColorStop(0.3, mixHex(pal.rockMid, pal.rockDeep, 0.35));
  g.addColorStop(1, pal.rockDeep);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = rgba('#05070a', 0.8);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.clip();
  // fracture lines follow the slab
  for (let i = 0; i < 3; i++) {
    const x = r.x + 14 + hash(seed + i * 9.1) * (r.w - 28);
    ctx.beginPath();
    ctx.moveTo(x, r.y + 6);
    ctx.lineTo(x + (hash(seed + i) - 0.5) * 14, r.y + depth);
    ctx.strokeStyle = rgba('#05070a', 0.4);
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
  ctx.restore();

  // snow cap with rounded drip edge
  const capColor = capOf(room ? room.id : 'strand', pal);
  ctx.beginPath();
  ctx.moveTo(left[0], left[1] + 1);
  traceTop(ctx, pts);
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    const q = pts[Math.max(i - 1, 0)];
    ctx.lineTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 5 + hash(seed + i) * 6);
  }
  ctx.closePath();
  ctx.fillStyle = rgba(mixHex(capColor, '#ffffff', 0.25), 0.72);
  ctx.fill();

  ctx.beginPath();
  traceTop(ctx, pts);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = rgba(pal.rim, 0.5);
  ctx.stroke();
  ctx.strokeStyle = rgba('#070a0d', 0.6);
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // hanging ice or roots under the slab
  for (let i = 0; i < 5; i++) {
    const x = r.x + 10 + hash(seed + i * 5) * (r.w - 20);
    const len = 5 + hash(seed + i * 9) * 16;
    ctx.beginPath();
    ctx.moveTo(x, r.y + depth * 0.7);
    ctx.lineTo(x + 1.5, r.y + depth * 0.7 + len);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = rgba(mixHex(capColor, '#ffffff', 0.4), 0.5);
    ctx.stroke();
  }
}

function capOf(id, pal) {
  switch (id) {
    case 'strand':
    case 'stair':
      return '#dfeaf2';
    case 'pass':
      return '#8a6a58';
    case 'barrow':
      return '#7fa8bd';
    case 'fen':
      return '#7c8f5f';
    case 'hall':
      return '#b99a63';
    case 'root':
      return '#b06a8a';
    default:
      return pal.rim;
  }
}

export function drawHazards(ctx, room, time) {
  const pal = room.palette;
  for (const hz of room.hazards || []) {
    if (hz.kind === 'water' || hz.kind === 'lava') {
      const lava = hz.kind === 'lava';
      ctx.save();
      const g = ctx.createLinearGradient(0, hz.y, 0, hz.y + hz.h);
      if (lava) {
        g.addColorStop(0, '#ffcf7a');
        g.addColorStop(0.18, '#f06a26');
        g.addColorStop(0.55, '#8a2410');
        g.addColorStop(1, '#230805');
      } else {
        g.addColorStop(0, rgba(mixHex(pal.rockDeep, '#0b2428', 0.55), 0.93));
        g.addColorStop(0.35, rgba(mixHex(pal.rockDeep, pal.accent, 0.12), 0.94));
        g.addColorStop(1, '#040709');
      }
      ctx.fillStyle = g;
      ctx.fillRect(hz.x, hz.y + 2, hz.w, hz.h);
      // reflected glow mirrored under the surface
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const refl = ctx.createLinearGradient(0, hz.y + 2, 0, hz.y + hz.h);
      refl.addColorStop(0, lava ? 'rgba(255,190,90,0.42)' : rgba(pal.accent, 0.16));
      refl.addColorStop(0.5, lava ? 'rgba(255,110,40,0.16)' : rgba(pal.accent, 0.03));
      refl.addColorStop(1, rgba(pal.accent, 0));
      ctx.fillStyle = refl;
      ctx.fillRect(hz.x, hz.y + 2, hz.w, hz.h);
      ctx.restore();
      // layered moving crests
      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath();
        ctx.moveTo(hz.x, hz.y + 4 + layer * 5);
        for (let x = hz.x; x <= hz.x + hz.w; x += 6) {
          const w = Math.sin(x * 0.055 + time * (lava ? 0.9 + layer * 0.5 : 1.5 + layer * 0.7) + layer * 2.1) * (lava ? 1.8 - layer * 0.5 : 2.2 - layer * 0.6);
          ctx.lineTo(x, hz.y + 3 + layer * 5 + w);
        }
        ctx.strokeStyle = lava
          ? `rgba(255,${layer === 0 ? 226 : 170},${layer === 0 ? 140 : 80},${layer === 0 ? 0.85 : 0.4})`
          : rgba(layer === 0 ? pal.accent : pal.rim, layer === 0 ? 0.38 : 0.16);
        ctx.lineWidth = layer === 0 ? 2 : 1.2;
        ctx.stroke();
      }
      // glints / bright crust drifting along the current
      for (let i = 0; i < 12; i++) {
        const gx = hz.x + ((i * 41 + time * (10 + (i % 4) * 4)) % hz.w);
        const gy = hz.y + 8 + (i % 5) * 8;
        const a = 0.1 + Math.max(0, Math.sin(time * 2.2 + i * 1.7)) * 0.22;
        if (lava) {
          // dark cooling crust plates on the molten surface
          ctx.fillStyle = 'rgba(40,12,8,0.6)';
          ctx.beginPath();
          ctx.ellipse(gx, hz.y + 6 + (i % 4) * 11, 12 + (i % 3) * 5, 3, 0, 0, TAU);
          ctx.fill();
          if (i % 3 === 0) {
            ctx.fillStyle = `rgba(255,225,150,${0.35 + a})`;
            ctx.beginPath();
            ctx.arc(hz.x + ((i * 67 + time * 14) % hz.w), hz.y + 5, 2.4 + (i % 2), 0, TAU);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = rgba(pal.rim, a);
          ctx.fillRect(gx, gy + Math.sin(time * 1.8 + i) * 1.2, 9 + (i % 3) * 5, 1.4);
        }
      }
      // low mist / heat glow over the surface line
      const mist = ctx.createLinearGradient(0, hz.y - 8, 0, hz.y + 22);
      mist.addColorStop(0, lava ? 'rgba(255,140,70,0)' : rgba(pal.fog, 0));
      mist.addColorStop(0.45, lava ? 'rgba(255,150,80,0.2)' : rgba(pal.fog, 0.1));
      mist.addColorStop(1, lava ? 'rgba(255,140,70,0)' : rgba(pal.fog, 0));
      ctx.fillStyle = mist;
      ctx.fillRect(hz.x - 10, hz.y - 10, hz.w + 20, 36);
      ctx.restore();
    } else if (hz.kind === 'flame') {
      const period = hz.period || 2.8;
      const on = hz.on || 1.0;
      const t = ((time + (hz.phase || 0)) % period + period) % period;
      const left = period - t;
      const active = t < on;
      const warn = !active && left < 0.65;
      ctx.save();
      const cx = hz.x + hz.w / 2;
      const baseY = hz.y + hz.h;
      // iron floor grate
      ctx.fillStyle = '#1b1412';
      ctx.fillRect(hz.x - 6, baseY - 8, hz.w + 12, 10);
      ctx.fillStyle = '#3a2a22';
      for (let i = 0; i < 5; i++) ctx.fillRect(hz.x - 2 + i * ((hz.w + 4) / 5), baseY - 7, 4, 8);
      const glow = ctx.createLinearGradient(0, baseY - 8, 0, hz.y - 20);
      if (active) {
        glow.addColorStop(0, 'rgba(255,170,80,0.55)');
        glow.addColorStop(1, 'rgba(255,110,40,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(hz.x - 12, hz.y - 20, hz.w + 24, hz.h + 20);
        // flame tongues
        for (let k = 0; k < 3; k++) {
          const px = cx + (k - 1) * 11;
          const hh = hz.h * (0.72 + 0.22 * Math.sin(time * 11 + k * 2.3 + hz.x));
          ctx.beginPath();
          ctx.moveTo(px - 10, baseY - 4);
          ctx.quadraticCurveTo(px - 12 + Math.sin(time * 9 + k) * 5, baseY - hh * 0.5, px + Math.sin(time * 8 + k * 1.7) * 6, baseY - 6 - hh);
          ctx.quadraticCurveTo(px + 13 + Math.sin(time * 7 + k) * 5, baseY - hh * 0.45, px + 10, baseY - 4);
          ctx.closePath();
          const fg = ctx.createLinearGradient(0, baseY - hh, 0, baseY);
          fg.addColorStop(0, 'rgba(255,240,190,0.95)');
          fg.addColorStop(0.4, 'rgba(255,150,60,0.9)');
          fg.addColorStop(1, 'rgba(180,50,20,0.75)');
          ctx.fillStyle = fg;
          ctx.fill();
        }
      } else {
        // warning shimmer just before the vent fires
        ctx.globalAlpha = warn ? 0.35 + 0.25 * Math.sin(time * 26) : 0.12;
        ctx.fillStyle = '#ff9a52';
        ctx.beginPath();
        ctx.ellipse(cx, baseY - 6, hz.w * 0.5, 5, 0, 0, TAU);
        ctx.fill();
        if (warn) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = '#ffd08a';
          for (let i = 0; i < 4; i++) {
            const yy = baseY - 10 - ((time * 70 + i * 19) % 34);
            ctx.fillRect(cx - 12 + i * 7, yy, 2, 4);
          }
        }
      }
      ctx.restore();
    } else if (hz.kind === 'updraft') {
      ctx.save();
      const g = ctx.createLinearGradient(hz.x, 0, hz.x + hz.w, 0);
      g.addColorStop(0, 'rgba(140,235,250,0)');
      g.addColorStop(0.5, 'rgba(150,235,250,0.12)');
      g.addColorStop(1, 'rgba(140,235,250,0)');
      ctx.fillStyle = g;
      ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
      ctx.strokeStyle = 'rgba(180,245,255,0.4)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const px = hz.x + hz.w * (0.14 + 0.72 * hash(i * 7.3 + hz.x));
        const prog = ((time * 0.55 + i * 0.19) % 1);
        const yy = hz.y + hz.h - prog * hz.h;
        const len = 14 + (i % 3) * 8;
        ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.7;
        ctx.beginPath();
        ctx.moveTo(px, yy + len);
        ctx.lineTo(px + Math.sin(time * 5 + i) * 4, yy);
        ctx.stroke();
      }
      for (let i = 0; i < 7; i++) {
        const px = hz.x + hz.w * (0.2 + 0.6 * hash(i * 3.1 + 2));
        const prog = ((time * 0.42 + i * 0.31) % 1);
        const yy = hz.y + hz.h - prog * hz.h;
        ctx.globalAlpha = 0.5 * Math.sin(prog * Math.PI);
        ctx.strokeStyle = 'rgba(200,250,255,0.8)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, yy, 3 + (i % 3), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      ctx.save();
      const teeth = Math.floor(hz.w / 14);
      for (let i = 0; i < teeth; i++) {
        const x = hz.x + i * (hz.w / teeth);
        const w = hz.w / teeth;
        const hh = 16 + hash(i + hz.x) * 18;
        ctx.beginPath();
        ctx.moveTo(x, hz.y + hz.h);
        ctx.lineTo(x + w / 2, hz.y + hz.h - hh);
        ctx.lineTo(x + w, hz.y + hz.h);
        ctx.closePath();
        const g = ctx.createLinearGradient(x, hz.y, x, hz.y + hz.h);
        g.addColorStop(0, mixHex(pal.rim, '#ffffff', 0.3));
        g.addColorStop(1, pal.rockDeep);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = rgba(pal.rockDeep, 0.9);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

// Tide seals: bolted stone tablets bound with living rune-water.
export function drawSeal(ctx, s, time, palette) {
  const pal = palette || {};
  const cx = s.x + s.w / 2;
  const cy = s.y + s.h / 2;
  const pulse = 0.55 + 0.45 * Math.sin(time * 3.2 + s.x * 0.01);
  ctx.save();
  // dark stone tablet
  const g = ctx.createLinearGradient(s.x, s.y, s.x + s.w, s.y + s.h);
  g.addColorStop(0, '#2e4652');
  g.addColorStop(0.5, '#1a2e3a');
  g.addColorStop(1, '#0c1820');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(s.x + 4, s.y);
  ctx.lineTo(s.x + s.w - 4, s.y);
  ctx.lineTo(s.x + s.w, s.y + 12);
  ctx.lineTo(s.x + s.w - 3, s.y + s.h);
  ctx.lineTo(s.x + 3, s.y + s.h);
  ctx.lineTo(s.x, s.y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,14,18,0.9)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // glowing rune sigil
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, 56);
  halo.addColorStop(0, `rgba(130,235,250,${0.35 + pulse * 0.25})`);
  halo.addColorStop(1, 'rgba(130,235,250,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - 60, cy - 60, 120, 120);
  ctx.strokeStyle = `rgba(160,245,255,${0.6 + pulse * 0.35})`;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx, cy + 22);
  ctx.moveTo(cx - 18, cy - 4);
  ctx.lineTo(cx, cy - 17);
  ctx.lineTo(cx + 18, cy - 4);
  ctx.moveTo(cx - 12, cy + 14);
  ctx.lineTo(cx, cy + 22);
  ctx.lineTo(cx + 12, cy + 14);
  ctx.stroke();
  // binding chains to floor and ceiling
  ctx.strokeStyle = 'rgba(190,235,245,0.4)';
  ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    const yy = s.y + 8 + k * ((s.h - 16) / 3);
    ctx.beginPath();
    ctx.moveTo(s.x - 10, yy);
    ctx.lineTo(s.x + 6, yy + 4);
    ctx.moveTo(s.x + s.w + 10, yy);
    ctx.lineTo(s.x + s.w - 6, yy + 4);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  // damage cracks
  const dmg = 1 - clamp((s.hp ?? 1) / Math.max(1, s.maxHp ?? s.hp ?? 1), 0, 1);
  if (dmg > 0.05) {
    ctx.strokeStyle = 'rgba(5,10,14,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x + 8, s.y + 10);
    ctx.lineTo(s.x + s.w * 0.55, s.y + s.h * 0.45);
    ctx.lineTo(s.x + 10, s.y + s.h * 0.75);
    if (dmg > 0.5) {
      ctx.moveTo(s.x + s.w - 6, s.y + 16);
      ctx.lineTo(s.x + s.w * 0.4, s.y + s.h * 0.62);
      ctx.lineTo(s.x + s.w - 8, s.y + s.h - 8);
    }
    ctx.stroke();
  }
  if (s.flash > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(200,250,255,${s.flash * 0.55})`;
    ctx.fillRect(s.x - 4, s.y - 4, s.w + 8, s.h + 8);
  }
  ctx.restore();
  void pal;
}

// ---------------------------------------------------------------- props

export function drawDecor(ctx, room, time) {
  for (const d of room.decor || []) {
    switch (d.t) {
      case 'torch': drawTorch(ctx, d.x, d.y, time, room.palette); break;
      case 'bones': drawBones(ctx, d.x, d.y, room.palette); break;
      case 'stones': drawStones(ctx, d.x, d.y, room.palette); break;
      case 'ashpile': drawAsh(ctx, d.x, d.y, room.palette, time); break;
      case 'shipwreck': drawShipwreck(ctx, d.x, d.y, room.palette); break;
      case 'reeds': drawReeds(ctx, d.x, d.y, room.palette, time); break;
      case 'deadtree': drawDeadTree(ctx, d.x, d.y, 160, -0.06, mixHex(room.palette.rockDeep, room.palette.fog, 0.3), 0.9, d.x); break;
      case 'lantern': drawLantern(ctx, d.x, d.y, time, room.palette); break;
      case 'sunken': drawSunken(ctx, d.x, d.y, room.palette); break;
      case 'shields': drawShields(ctx, d.x, d.y, room.palette); break;
      case 'banner': drawBanner(ctx, d.x, d.y, time, room.palette); break;
      case 'hearth': drawHearth(ctx, d.x, d.y, time, room.palette); break;
      case 'benches': drawBenches(ctx, d.x, d.y, room.palette); break;
      case 'roots': drawRoots(ctx, d.x, d.y, time, room.palette); break;
      case 'sarcophagus': drawSarcophagus(ctx, d.x, d.y, room.palette); break;
      case 'statue': drawStatue(ctx, d.x, d.y, room.palette); break;
      case 'anvil': drawAnvil(ctx, d.x, d.y, room.palette); break;
      case 'chain': drawChain(ctx, d.x, d.y, room.palette, time); break;
    }
  }
}

function drawAnvil(ctx, x, y, pal) {
  ctx.save();
  // iron anvil on an oak block
  ctx.fillStyle = '#2a1c12';
  ctx.fillRect(x - 16, y - 20, 32, 20);
  ctx.strokeStyle = '#120c08';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 16, y - 20, 32, 20);
  ctx.fillStyle = '#2b3038';
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 44);
  ctx.lineTo(x + 20, y - 44);
  ctx.lineTo(x + 30, y - 36);
  ctx.lineTo(x + 12, y - 31);
  ctx.lineTo(x + 8, y - 20);
  ctx.lineTo(x - 10, y - 20);
  ctx.lineTo(x - 14, y - 31);
  ctx.lineTo(x - 24, y - 34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0c1014';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,160,90,0.55)';
  ctx.fillRect(x - 20, y - 44, 38, 2.5);
  ctx.fillStyle = 'rgba(220,230,240,0.22)';
  ctx.fillRect(x - 22, y - 41, 30, 2);
  ctx.restore();
  void pal;
}

function drawChain(ctx, x, y, pal, time) {
  ctx.save();
  const sway = Math.sin(time * 0.9 + x * 0.01) * 0.05;
  ctx.translate(x, y);
  ctx.rotate(sway);
  ctx.strokeStyle = '#1a1e22';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 96);
  ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const yy = 8 + i * 13;
    ctx.strokeStyle = i % 2 ? '#4a5560' : '#333c44';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, yy, i % 2 ? 4 : 2.2, 6, 0, 0, TAU);
    ctx.stroke();
  }
  // hook at the end
  ctx.strokeStyle = '#5a6670';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(4, 104, 7, -0.4, Math.PI * 0.9);
  ctx.stroke();
  ctx.restore();
  void pal;
}

export function drawTorch(ctx, x, y, time, pal) {
  // wall bracket and flame; y is the ground line, the torch stands on it
  ctx.save();
  ctx.strokeStyle = '#241a14';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.sin(time * 0.8 + x) * 1.5, y - 40);
  ctx.stroke();
  ctx.fillStyle = '#3a2a20';
  ctx.fillRect(x - 5, y - 8, 10, 8);
  const fx = x;
  const fy = y - 44;
  const flick = 1 + Math.sin(time * 9 + x) * 0.12 + Math.sin(time * 14 + x * 2) * 0.06;
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, 70);
  glow.addColorStop(0, rgba(pal.glow || pal.accent, 0.42));
  glow.addColorStop(0.4, rgba(pal.accent, 0.12));
  glow.addColorStop(1, rgba(pal.accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(fx - 72, fy - 72, 144, 144);
  ctx.globalCompositeOperation = 'source-over';
  const flameH = 18 * flick;
  ctx.beginPath();
  ctx.moveTo(fx, fy - flameH);
  ctx.quadraticCurveTo(fx + 8, fy - flameH * 0.4, fx + 4, fy + 2);
  ctx.quadraticCurveTo(fx, fy + 6, fx - 4, fy + 2);
  ctx.quadraticCurveTo(fx - 8, fy - flameH * 0.4, fx, fy - flameH);
  const g = ctx.createLinearGradient(fx, fy - flameH, fx, fy + 4);
  g.addColorStop(0, '#fff3c4');
  g.addColorStop(0.45, '#ffb35c');
  g.addColorStop(1, '#d8502a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

function drawBones(ctx, x, y, pal) {
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#c9c2ae';
  ctx.fillStyle = '#b3ab97';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 3);
  ctx.lineTo(x + 8, y - 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 2);
  ctx.lineTo(x + 14, y - 6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + 20, y - 9, 6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2a2420';
  ctx.beginPath();
  ctx.arc(x + 18.5, y - 10, 1.6, 0, TAU);
  ctx.arc(x + 22.5, y - 10, 1.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawStones(ctx, x, y, pal) {
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const sx = x + i * 14 - 16;
    const sy = y - 4 - hash(i + x) * 4;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 8 + hash(i * 3) * 6, 5 + hash(i * 5) * 3, hash(i) * 2, 0, TAU);
    ctx.fillStyle = mixHex(pal.rockMid, pal.rockDeep, 0.35);
    ctx.fill();
    ctx.strokeStyle = rgba(pal.rockLit, 0.35);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawAsh(ctx, x, y, pal, time) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 4, x, y, 44);
  g.addColorStop(0, rgba('#6b5a4c', 0.5));
  g.addColorStop(1, rgba('#6b5a4c', 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, 44, 12, 0, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const px = x + Math.sin(time * 0.6 + i * 2) * 14;
    const py = y - ((time * 12 + i * 30) % 60);
    ctx.fillStyle = rgba('#ff9c5a', 0.4 * (1 - (y - py) / 60));
    ctx.fillRect(px, py, 1.6, 1.6);
  }
  ctx.restore();
}

function drawShipwreck(ctx, x, y, pal) {
  ctx.save();
  // broken prow leaning out of the ground
  ctx.beginPath();
  ctx.moveTo(x - 30, y + 4);
  ctx.quadraticCurveTo(x - 24, y - 96, x + 34, y - 128);
  ctx.quadraticCurveTo(x + 6, y - 66, x + 22, y + 4);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y - 128, x, y + 4);
  g.addColorStop(0, '#4b3a2c');
  g.addColorStop(1, '#1b1410');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#0c0907';
  ctx.lineWidth = 2;
  ctx.stroke();
  // plank lines
  for (let i = 1; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x - 24 + i * 2, y + 4 - i * 22);
    ctx.quadraticCurveTo(x + 2, y - 10 - i * 22, x + 20, y + 2 - i * 22);
    ctx.strokeStyle = 'rgba(20,14,10,0.6)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  // dragon nail head
  ctx.beginPath();
  ctx.arc(x + 30, y - 124, 7, 0, TAU);
  ctx.fillStyle = '#6c5a44';
  ctx.fill();
  ctx.strokeStyle = '#161009';
  ctx.stroke();
  ctx.restore();
}

function drawReeds(ctx, x, y, pal, time) {
  ctx.save();
  ctx.strokeStyle = rgba('#8b9a6a', 0.8);
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const bx = x + (hash(i + x) - 0.5) * 60;
    const h = 22 + hash(i * 3 + x) * 34;
    const sway = Math.sin(time * 0.9 + i * 0.7 + x * 0.01) * 4;
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx + sway * 0.5, y - h * 0.6, bx + sway, y - h);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.beginPath();
      ctx.ellipse(bx + sway, y - h - 3, 2, 6, 0, 0, TAU);
      ctx.fillStyle = '#6b5a3a';
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawLantern(ctx, x, y, time, pal) {
  ctx.save();
  ctx.strokeStyle = '#2a2118';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 34);
  ctx.stroke();
  const fy = y - 40 + Math.sin(time * 1.4 + x) * 2;
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, fy, 1, x, fy, 44);
  g.addColorStop(0, rgba('#ffe9a8', 0.6));
  g.addColorStop(0.35, rgba(pal.accent, 0.18));
  g.addColorStop(1, rgba(pal.accent, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - 46, fy - 46, 92, 92);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ffdf9a';
  ctx.beginPath();
  ctx.ellipse(x, fy, 3.5, 5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawSunken(ctx, x, y, pal) {
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#1b1a16';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - 70, y - 4);
  ctx.quadraticCurveTo(x, y + 16, x + 80, y - 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 20, y);
  ctx.lineTo(x - 4, y - 42);
  ctx.moveTo(x + 30, y - 2);
  ctx.lineTo(x + 44, y - 36);
  ctx.stroke();
  ctx.restore();
}

function drawShields(ctx, x, y, pal) {
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const sx = x + i * 46;
    const sy = y + (i % 2) * 8;
    ctx.beginPath();
    ctx.arc(sx, sy, 20, 0, TAU);
    ctx.fillStyle = i % 2 ? '#6b3f2a' : '#5a4a2a';
    ctx.fill();
    ctx.strokeStyle = '#2a1d12';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, TAU);
    ctx.fillStyle = '#9a8a5a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230,214,170,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 13, 0.6, 2.4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBanner(ctx, x, y, time, pal) {
  ctx.save();
  const len = 120;
  const sway = Math.sin(time * 0.7 + x) * 4;
  ctx.beginPath();
  ctx.moveTo(x - 20, y);
  ctx.quadraticCurveTo(x - 24 + sway, y + len * 0.5, x - 14 + sway, y + len);
  ctx.lineTo(x + 14 + sway, y + len - 10);
  ctx.lineTo(x + 22 + sway, y + len * 0.5);
  ctx.lineTo(x + 20, y);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y, x, y + len);
  g.addColorStop(0, '#5a2222');
  g.addColorStop(1, '#2c1010');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(210,180,120,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + 18);
  ctx.lineTo(x, y + 54);
  ctx.moveTo(x - 10, y + 30);
  ctx.lineTo(x + 10, y + 42);
  ctx.stroke();
  ctx.restore();
}

function drawHearth(ctx, x, y, time, pal) {
  ctx.save();
  // stone ring
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI;
    const sx = x + Math.cos(a) * 46;
    const sy = y - Math.sin(a) * 12;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 10, 7, 0, 0, TAU);
    ctx.fillStyle = mixHex(pal.rockMid, '#000', 0.4);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y - 6, 2, x, y - 6, 96);
  g.addColorStop(0, 'rgba(255,150,70,0.4)');
  g.addColorStop(0.35, 'rgba(255,110,50,0.14)');
  g.addColorStop(1, 'rgba(255,90,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - 100, y - 106, 200, 120);
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 3; i++) {
    const fh = 8 + Math.sin(time * 8 + i * 2) * 4;
    ctx.beginPath();
    ctx.ellipse(x - 10 + i * 10, y - 4, 7, fh, 0, 0, TAU);
    ctx.fillStyle = i === 1 ? 'rgba(255,220,140,0.75)' : 'rgba(255,140,60,0.5)';
    ctx.fill();
  }
  ctx.restore();
}

function drawBenches(ctx, x, y, pal) {
  ctx.save();
  for (let i = 0; i < 2; i++) {
    const bx = x + i * 90;
    ctx.save();
    ctx.translate(bx, y);
    ctx.rotate(-0.12 + i * 0.2);
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(-46, -12, 92, 10);
    ctx.fillStyle = '#241a10';
    ctx.fillRect(-38, -2, 8, 22);
    ctx.fillRect(30, -2, 8, 22);
    ctx.restore();
  }
  ctx.restore();
}

function drawRoots(ctx, x, y, time, pal) {
  ctx.save();
  ctx.strokeStyle = rgba(mixHex(pal.rockDeep, pal.fog, 0.25), 0.9);
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const bx = x + (hash(i + x) - 0.5) * 200;
    const len = 60 + hash(i * 3 + x) * 210;
    const sway = Math.sin(time * 0.5 + i) * 6;
    ctx.lineWidth = 2 + hash(i * 7) * 5;
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.bezierCurveTo(bx + sway, y + len * 0.3, bx - sway, y + len * 0.6, bx + sway * 0.5, y + len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSarcophagus(ctx, x, y, pal) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 54, y);
  ctx.lineTo(x - 46, y - 46);
  ctx.lineTo(x + 46, y - 46);
  ctx.lineTo(x + 54, y);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y - 46, x, y);
  g.addColorStop(0, mixHex(pal.rockLit, '#fff', 0.12));
  g.addColorStop(1, pal.rockDeep);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = rgba(pal.accent, 0.4);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 30, y - 34);
  ctx.lineTo(x + 30, y - 34);
  ctx.moveTo(x, y - 38);
  ctx.lineTo(x, y - 14);
  ctx.moveTo(x - 16, y - 26);
  ctx.lineTo(x + 16, y - 26);
  ctx.stroke();
  ctx.restore();
}

function drawStatue(ctx, x, y, pal) {
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = mixHex(pal.rockMid, '#000', 0.35);
  // plinth
  ctx.fillRect(x - 34, y - 26, 68, 26);
  // standing figure, axe down
  ctx.beginPath();
  ctx.moveTo(x - 18, y - 26);
  ctx.lineTo(x - 16, y - 96);
  ctx.lineTo(x - 26, y - 108);
  ctx.lineTo(x - 14, y - 126);
  ctx.lineTo(x + 10, y - 126);
  ctx.lineTo(x + 22, y - 108);
  ctx.lineTo(x + 12, y - 96);
  ctx.lineTo(x + 16, y - 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - 4, y - 150, 18, 8);
  ctx.beginPath();
  ctx.arc(x + 6, y - 138, 12, 0, TAU);
  ctx.fill();
  // axe
  ctx.fillRect(x + 22, y - 120, 4, 90);
  ctx.beginPath();
  ctx.moveTo(x + 26, y - 120);
  ctx.quadraticCurveTo(x + 52, y - 116, x + 46, y - 96);
  ctx.lineTo(x + 26, y - 100);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(pal.rim, 0.25);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 12, y - 120);
  ctx.lineTo(x - 14, y - 30);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- interactables

export function drawShrine(ctx, s, time, active) {
  const x = s.x;
  const y = s.y;
  ctx.save();
  // stone bowl on a rune pillar
  ctx.beginPath();
  ctx.moveTo(x - 20, y);
  ctx.lineTo(x - 14, y - 34);
  ctx.lineTo(x + 14, y - 34);
  ctx.lineTo(x + 20, y);
  ctx.closePath();
  ctx.fillStyle = '#2e3440';
  ctx.fill();
  ctx.strokeStyle = '#0c0f13';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = rgba(active ? '#7fd8e8' : '#5a6b72', 0.8);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 8);
  ctx.lineTo(x, y - 22);
  ctx.lineTo(x + 9, y - 8);
  ctx.stroke();
  // bowl
  ctx.beginPath();
  ctx.ellipse(x, y - 36, 22, 8, 0, 0, TAU);
  ctx.fillStyle = '#3a414d';
  ctx.fill();
  ctx.strokeStyle = '#0c0f13';
  ctx.stroke();
  const glowPulse = 0.55 + Math.sin(time * 2.2) * 0.2;
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y - 44, 2, x, y - 44, 66);
  g.addColorStop(0, rgba('#bff4ff', 0.5 * glowPulse));
  g.addColorStop(0.4, rgba('#5fd0ff', 0.16 * glowPulse));
  g.addColorStop(1, rgba('#3fa0ff', 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - 70, y - 114, 140, 140);
  ctx.globalCompositeOperation = 'source-over';
  // flame
  for (let i = 0; i < 3; i++) {
    const fh = 12 + Math.sin(time * 5 + i) * 4;
    ctx.beginPath();
    ctx.ellipse(x + (i - 1) * 5, y - 44 - fh * 0.3, 5, fh, 0, 0, TAU);
    ctx.fillStyle = i === 1 ? 'rgba(220,250,255,0.9)' : 'rgba(120,220,255,0.55)';
    ctx.fill();
  }
  ctx.restore();
}

export function drawDoor(ctx, d, time, locked) {
  const cx = d.x + d.w / 2;
  const y = d.y + d.h;
  ctx.save();
  // arch of stone
  ctx.beginPath();
  ctx.moveTo(d.x - 12, y);
  ctx.lineTo(d.x - 12, d.y + 18);
  ctx.quadraticCurveTo(d.x - 12, d.y - 10, cx, d.y - 10);
  ctx.quadraticCurveTo(d.x + d.w + 12, d.y - 10, d.x + d.w + 12, d.y + 18);
  ctx.lineTo(d.x + d.w + 12, y);
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#12161c';
  ctx.stroke();
  // darkness beyond
  ctx.beginPath();
  ctx.moveTo(d.x, y);
  ctx.lineTo(d.x, d.y + 20);
  ctx.quadraticCurveTo(d.x, d.y, cx, d.y);
  ctx.quadraticCurveTo(d.x + d.w, d.y, d.x + d.w, d.y + 20);
  ctx.lineTo(d.x + d.w, y);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, d.y, 0, y);
  g.addColorStop(0, locked ? 'rgba(120,40,60,0.85)' : 'rgba(10,14,20,0.95)');
  g.addColorStop(1, locked ? 'rgba(60,10,20,0.95)' : 'rgba(2,4,6,1)');
  ctx.fillStyle = g;
  ctx.fill();
  if (locked) {
    ctx.strokeStyle = rgba('#ff7a94', 0.5 + Math.sin(time * 3) * 0.2);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, d.y + 12);
    ctx.lineTo(cx, y - 8);
    ctx.stroke();
  }
  // rune lintel
  ctx.strokeStyle = rgba(locked ? '#ff8fa8' : '#8fe6ff', 0.5);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 12, d.y - 16);
  ctx.lineTo(cx, d.y - 22);
  ctx.lineTo(cx + 12, d.y - 16);
  ctx.stroke();
  ctx.restore();
}

export function drawPickup(ctx, p, time) {
  const x = p.x;
  const y = p.y + Math.sin(time * 2 + p.x) * 3;
  ctx.save();
  const color = p.t === 'heart' ? '#ff7a8a' : p.t === 'mead' ? '#ffc96b' : p.t === 'rune_dash' ? '#9ff0ff' : '#c9b6ff';
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 1, x, y, 44);
  g.addColorStop(0, rgba(color, 0.55));
  g.addColorStop(0.4, rgba(color, 0.16));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - 46, y - 46, 92, 92);
  ctx.globalCompositeOperation = 'source-over';
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 1.3) * 0.2);
  if (p.t === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.bezierCurveTo(-14, -2, -8, -14, 0, -6);
    ctx.bezierCurveTo(8, -14, 14, -2, 0, 9);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,235,0.9)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (p.t === 'mead') {
    ctx.beginPath();
    ctx.moveTo(-8, -9);
    ctx.lineTo(8, -9);
    ctx.lineTo(6, 9);
    ctx.lineTo(-6, 9);
    ctx.closePath();
    ctx.fillStyle = '#8a5a2a';
    ctx.fill();
    ctx.strokeStyle = '#2a1a0c';
    ctx.stroke();
    ctx.fillStyle = '#e8c98a';
    ctx.fillRect(-8, -11, 16, 4);
  } else if (p.t === 'rune_dash') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const r = i % 2 ? 9 : 15;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(160,240,255,0.85)';
    ctx.fill();
    ctx.strokeStyle = '#eaffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    // rune shard
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(9, -2);
    ctx.lineTo(0, 13);
    ctx.lineTo(-9, -2);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLoreStele(ctx, l, time, palette) {
  const x = l.x;
  const y = l.y;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 16, y);
  ctx.lineTo(x - 12, y - 62);
  ctx.lineTo(x, y - 74);
  ctx.lineTo(x + 12, y - 62);
  ctx.lineTo(x + 16, y);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y - 74, x, y);
  g.addColorStop(0, '#4a5560');
  g.addColorStop(1, '#151a1f');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#080b0e';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = rgba(palette.accent, 0.55 + Math.sin(time * 2) * 0.15);
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const yy = y - 18 - i * 12;
    ctx.beginPath();
    ctx.moveTo(x - 6, yy);
    ctx.lineTo(x + 6, yy);
    ctx.moveTo(x, yy + 4);
    ctx.lineTo(x, yy - 4);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- effects

export function drawFogBanks(ctx, room, cam, time, strength = 1) {
  const pal = room.palette;
  const sprite = fogSprite(pal.fog);
  ctx.save();
  ctx.globalAlpha = 0.22 * strength;
  for (let i = 0; i < 7; i++) {
    const speed = 6 + i * 2.2;
    const x = ((i * 340 + time * speed - cam.x * 0.5) % (W + 420)) - 210;
    const y = 360 + Math.sin(i * 2.1) * 70 - Math.max(0, cam.y) * 0.3;
    const sx = 1.6 + (i % 3) * 0.5;
    ctx.drawImage(sprite, x, y - 70 * sx, 300 * sx, 140 * sx);
  }
  ctx.restore();
}

export function drawVignette(ctx, strength = 1) {
  if (!drawVignette.cache) {
    const c = makeCanvas(W, H);
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.92);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(0.6, 'rgba(0,0,0,0.22)');
    grd.addColorStop(1, 'rgba(0,0,0,0.72)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    drawVignette.cache = c;
  }
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.drawImage(drawVignette.cache, 0, 0);
  ctx.restore();
}

export function drawGrain(ctx, time) {
  if (!drawGrain.cache) {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    const img = g.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 120 + Math.random() * 135;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 22;
    }
    g.putImageData(img, 0, 0);
    drawGrain.cache = c;
    drawGrain.pattern = ctx.createPattern(c, 'repeat');
  }
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.55;
  const ox = (time * 37) % 256;
  const oy = (time * 61) % 256;
  // One repeating overlay fill instead of a grid of tile draws.
  ctx.translate(ox, oy);
  ctx.fillStyle = drawGrain.pattern;
  ctx.fillRect(-256, -256, W + 512, H + 512);
  ctx.restore();
}

export function drawGrade(ctx, room, dayPhase = 0.5, indoor = false) {
  const pal = room.palette;
  const day = clamp((dayPhase - 0.25) / 0.5, 0, 1);
  const daylight = Math.sin(day * Math.PI);
  const night = indoor ? 0.2 : 1 - daylight;
  const twilight = indoor ? 0 : Math.sin(clamp(day, 0, 1) * Math.PI * 2) ** 2 * (daylight < 0.55 ? 1 : 0);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = rgba(pal.grade, pal.gradeA ?? 0.15);
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = rgba('#173352', night * 0.24);
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'soft-light';
  if (twilight > 0.01) {
    const tg = ctx.createLinearGradient(0, 0, 0, H);
    tg.addColorStop(0, rgba('#ff9a62', twilight * 0.24));
    tg.addColorStop(0.6, rgba('#ffb070', twilight * 0.06));
    tg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(0, 0, W, H);
  }
  const g = ctx.createRadialGradient(W * 0.5, H * 0.35, 40, W * 0.5, H * 0.4, H);
  g.addColorStop(0, rgba(pal.rim, 0.1));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// Half-resolution light buffer: darkness is erased around torches, shrines,
// the player, hazards and projectiles, then a soft colour bloom is added on top.
const LW = 480;
const LH = 270;
let lightBuf = null;
let lightCtx = null;

export function drawDynamicLighting(ctx, room, cam, time, lights, dayPhase = 0.5, indoor = false) {
  if (!lights || !lights.length) return;
  if (!lightBuf) {
    lightBuf = makeCanvas(LW, LH);
    lightCtx = lightBuf.getContext('2d');
  }
  const g = lightCtx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, LW, LH);
  const day = clamp((dayPhase - 0.25) / 0.5, 0, 1);
  const daylight = Math.sin(day * Math.PI);
  const night = indoor ? 0.75 : 1 - daylight * 0.75;
  const darkness = indoor ? 0.36 + night * 0.13 : 0.14 + night * 0.34;
  g.fillStyle = `rgba(3,7,14,${clamp(darkness, 0, 0.62)})`;
  g.fillRect(0, 0, LW, LH);
  g.globalCompositeOperation = 'destination-out';
  const sx = (x) => (x - cam.x) * 0.5;
  const sy = (y) => (y - cam.y) * 0.5;
  for (const l of lights) {
    const lx = sx(l.x);
    const ly = sy(l.y);
    const r = l.r * 0.5;
    if (lx < -r || lx > LW + r || ly < -r || ly > LH + r) continue;
    const flick = l.flicker ? 0.9 + Math.sin(time * 9 + l.x * 0.3) * 0.06 + Math.sin(time * 15 + l.y) * 0.04 : 1;
    const rad = Math.max(8, r * flick);
    const grd = g.createRadialGradient(lx, ly, 1, lx, ly, rad);
    const a = clamp((l.strength ?? 1) * 0.92, 0, 1);
    grd.addColorStop(0, `rgba(0,0,0,${a})`);
    grd.addColorStop(0.45, `rgba(0,0,0,${a * 0.55})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
  }
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lightBuf, 0, 0, W, H);
  // coloured light bloom in the same places
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    const x = l.x - cam.x;
    const y = l.y - cam.y;
    const r = l.r;
    if (x < -r || x > W + r || y < -r || y > H + r) continue;
    const flick = l.flicker ? 0.9 + Math.sin(time * 9 + l.x * 0.3) * 0.08 : 1;
    const grd = ctx.createRadialGradient(x, y, 2, x, y, r);
    const a = (l.bloom ?? 0.1) * flick;
    grd.addColorStop(0, rgba(l.color || '#ffd28a', a));
    grd.addColorStop(0.5, rgba(l.color || '#ffd28a', a * 0.35));
    grd.addColorStop(1, rgba(l.color || '#ffd28a', 0));
    ctx.fillStyle = grd;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}

export function drawForeground(ctx, room, cam, time) {
  const pal = room.palette;
  const off = cam.x * 1.16;
  ctx.save();
  ctx.fillStyle = 'rgba(5,7,9,0.85)';
  if (room.id === 'fen') {
    for (let i = 0; i < 5; i++) {
      const x = i * 380 - (off % 380) - 60;
      drawReedsSilhouette(ctx, x, H + 30, time + i);
    }
  } else if (room.id === 'barrow' || room.id === 'root') {
    for (let i = 0; i < 4; i++) {
      const x = i * 420 - (off % 420) - 40;
      ctx.beginPath();
      ctx.moveTo(x, -20);
      ctx.bezierCurveTo(x + 18, 90, x - 22, 150, x + 6, 230);
      ctx.lineWidth = 22;
      ctx.strokeStyle = 'rgba(4,5,8,0.8)';
      ctx.stroke();
    }
  } else if (room.id === 'strand' || room.id === 'stair') {
    for (let i = 0; i < 6; i++) {
      const x = i * 300 - (off % 300) - 50;
      ctx.beginPath();
      ctx.moveTo(x - 40, H + 20);
      ctx.quadraticCurveTo(x, H - 40 - hash(i) * 30, x + 46, H + 20);
      ctx.closePath();
      ctx.fillStyle = 'rgba(6,8,10,0.75)';
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawReedsSilhouette(ctx, x, y, t) {
  ctx.save();
  ctx.strokeStyle = 'rgba(4,7,6,0.9)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const bx = x + (hash(i + x) - 0.5) * 130;
    const h = 60 + hash(i * 3 + x) * 110;
    const sway = Math.sin(t * 0.7 + i) * 8;
    ctx.lineWidth = 3 + hash(i * 7) * 3;
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx + sway * 0.4, y - h * 0.6, bx + sway, y - h);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- particles

export class Particles {
  constructor() {
    this.items = [];
    this.density = 1;
  }

  spawn(o) {
    this.items.push({
      x: 0, y: 0, vx: 0, vy: 0, life: 1, max: 1, size: 2, color: '#fff',
      gravity: 0, drag: 0, kind: 'dot', spin: 0, angle: 0, ...o,
    });
  }

  burst(x, y, count, opts = {}) {
    count = Math.max(1, Math.round(count * (this.density ?? 1)));
    for (let i = 0; i < count; i++) {
      const a = opts.angle != null ? opts.angle + (Math.random() - 0.5) * (opts.spread ?? Math.PI * 2) : Math.random() * Math.PI * 2;
      const sp = (opts.speed ?? 120) * (0.4 + Math.random() * 0.8);
      this.spawn({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: (opts.life ?? 0.6) * (0.6 + Math.random() * 0.7),
        max: opts.life ?? 0.6,
        size: (opts.size ?? 3) * (0.6 + Math.random() * 0.9),
        color: opts.color ?? '#ffd9a0',
        gravity: opts.gravity ?? 300,
        drag: opts.drag ?? 1.6,
        kind: opts.kind ?? 'dot',
        glow: opts.glow ?? false,
      });
    }
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx -= p.vx * p.drag * dt;
      p.vy -= p.vy * p.drag * 0.4 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      p.age = (p.age || 0) + dt;
    }
  }

  draw(ctx, cam) {
    ctx.save();
    for (const p of this.items) {
      const a = clamp(p.life / p.max, 0, 1);
      const x = p.x - cam.x;
      const y = p.y - cam.y;
      if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
      ctx.globalAlpha = a;
      if (p.glow) ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.color;
      if (p.kind === 'ghost') {
        // afterimage of the oath-keeper's dash
        const st = p.state || {};
        ctx.globalAlpha = a * 0.46;
        drawViking(ctx, { x, y, facing: st.facing || 1, t: (st.t || 0) + p.age, state: 'dash', look: st.look });
        if (p.color) {
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(x, y - 26, 2, x, y - 26, 42);
          g.addColorStop(0, p.color);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(x - 44, y - 72, 88, 92);
        }
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'spark') {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(-p.size * 2, -p.size * 0.4, p.size * 4, p.size * 0.8);
        ctx.restore();
      } else if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2 * a + 1;
        ctx.beginPath();
        ctx.arc(x, y, p.size * (2 - a), 0, TAU);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, p.size * (0.4 + a * 0.6), 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
}

// Ambient weather, drawn in screen space with parallax drift.
export class Weather {
  constructor() {
    this.flakes = [];
    this.mode = 'snow';
    this.intensity = 1;
    this.intensityTarget = 1;
    this.t = 0;
    this.wind = 0;
    this.windTarget = 0;
    this.gustT = 0;
    this.density = 1;
  }

  setMode(mode) {
    this.mode = mode;
    this.flakes.length = 0;
    this.intensity = 1;
    this.intensityTarget = 1;
    this.wind = 0;
    this.windTarget = 0;
    this.gustT = 0;
    const n = mode === 'snow' ? 170 : mode === 'ash' ? 125 : mode === 'embers' ? 90 : mode === 'bubbles' ? 74 : 80;
    for (let i = 0; i < n; i++) this.flakes.push(this.make(true));
  }

  make(anywhere) {
    return {
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : (this.mode === 'embers' || this.mode === 'bubbles') ? H + 10 : -10,
      vy: 0.4 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.9,
      s: 0.6 + Math.random() * 1.8,
      ph: Math.random() * TAU,
      a: 0.2 + Math.random() * 0.6,
    };
  }

  update(dt, cam) {
    this.t += dt;
    // A slow living rhythm: gusts build and fade, flurries thicken and thin.
    this.gustT -= dt;
    if (this.gustT <= 0) {
      this.gustT = 6 + Math.random() * 9;
      this.intensityTarget = 0.68 + Math.random() * 0.55;
      this.windTarget = (Math.random() - 0.5) * 2.4;
    }
    this.intensity += (this.intensityTarget - this.intensity) * Math.min(1, dt * 0.6);
    this.wind += (this.windTarget - this.wind) * Math.min(1, dt * 0.5);
    const mul = (this.mode === 'embers' || this.mode === 'bubbles') ? -1 : 1;
    const speedK = 0.7 + this.intensity * 0.45;

    for (const f of this.flakes) {
      const gust = Math.sin(this.t * 0.6 + f.ph) * 0.6 + this.wind;
      f.x += (f.vx * speedK + gust) * dt * 60;
      f.y += f.vy * mul * speedK * dt * 60;
      f.x -= cam.dx * 0.35;
      f.y -= cam.dy * 0.2;
      if (f.y > H + 10 || f.y < -20) Object.assign(f, this.make(false));
      if (f.x < -20) f.x = W + 15;
      if (f.x > W + 20) f.x = -15;
    }
  }

  draw(ctx) {
    ctx.save();
    if (this.mode === 'foggy') return ctx.restore();
    const color = this.mode === 'snow' ? '#e8f3fa' : this.mode === 'ash' ? '#c9b6a8' : this.mode === 'embers' ? '#ffb066' : this.mode === 'bubbles' ? '#aeeefa' : '#cfe3d6';
    const active = Math.min(this.flakes.length, Math.ceil(this.flakes.length * clamp(this.intensity, 0.45, 1.25) * clamp(this.density ?? 1, 0, 1)));
    for (let i = 0; i < active; i++) {
      const f = this.flakes[i];
      const flicker = this.mode === 'embers' || this.mode === 'bubbles' ? 0.6 + Math.sin(this.t * 6 + f.ph) * 0.4 : 1 * clamp(0.6 + this.intensity * 0.5, 0.6, 1.1);
      ctx.globalAlpha = f.a * flicker * (this.mode === 'bubbles' ? 0.7 : 1);
      ctx.fillStyle = color;
      if (this.mode === 'embers') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillRect(f.x, f.y, f.s, f.s * 1.6);
        ctx.globalCompositeOperation = 'source-over';
      } else if (this.mode === 'bubbles') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.s, 0, TAU);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.s, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
