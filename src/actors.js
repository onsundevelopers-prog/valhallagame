// Character painting: the exiled oath-keeper, the dead, and the beasts.
// All figures are drawn from layered vector shapes with painted gradients.

import { TAU, clamp, lerp, hash, rgba, smoothShape, text, radialShade, mixHex } from './core.js';

const SKIN = '#e0ab84';
const SKIN_D = '#ab7658';
const EDGE = '#0a0c10';
const IRON = '#5d6d7c';
const IRON_L = '#a8bac7';
const IRON_D = '#232c35';
const LEATHER = '#6b4c32';
const LEATHER_D = '#2b1d13';
const FUR = '#e0d0ae';
const FUR_D = '#9c8a6c';
const CLOTH = '#8a332e';
const CLOTH_D = '#371417';
const HAIR = '#e8dcc4';
const GOLD = '#e2b967';

function outline(ctx, color = EDGE, w = 1.4) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}

function limb(ctx, ax, ay, bx, by, w0, w1, fill, edge = EDGE) {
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
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
}

// The oath-keeper's bearded axe.
function drawAxe(ctx, hx, hy, ang, scale = 1, glow = 0) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang);
  const L = 30 * scale;
  // shaft
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.lineTo(2, 0);
  ctx.lineTo(2.5, -L);
  ctx.lineTo(-2.5, -L);
  ctx.closePath();
  const g = ctx.createLinearGradient(-3, 0, 3, 0);
  g.addColorStop(0, '#3a2b1c');
  g.addColorStop(0.5, '#7d6240');
  g.addColorStop(1, '#2a1e13');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  // leather grip
  ctx.fillStyle = '#26190f';
  ctx.fillRect(-3, -10 * scale, 6, 9 * scale);
  // axe head, bearded crescent
  ctx.beginPath();
  ctx.moveTo(0, -L + 2);
  ctx.quadraticCurveTo(19 * scale, -L - 1, 23 * scale, -L + 11);
  ctx.quadraticCurveTo(20 * scale, -L + 22, 10 * scale, -L + 26);
  ctx.quadraticCurveTo(9 * scale, -L + 14, 0, -L + 10);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, -L, 22 * scale, -L + 18);
  hg.addColorStop(0, '#d5e2ec');
  hg.addColorStop(0.4, '#8f9dab');
  hg.addColorStop(1, '#3a444e');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = '#0a0d11';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // rune etched on the blade
  ctx.strokeStyle = glow > 0 ? rgba('#9fe8ff', 0.4 + glow * 0.6) : 'rgba(180,210,230,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(6 * scale, -L + 9);
  ctx.lineTo(10 * scale, -L + 14);
  ctx.lineTo(6 * scale, -L + 16);
  ctx.stroke();
  // back spike
  ctx.beginPath();
  ctx.moveTo(0, -L + 4);
  ctx.lineTo(-6 * scale, -L + 8);
  ctx.lineTo(0, -L + 11);
  ctx.closePath();
  ctx.fillStyle = '#4a5560';
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.stroke();
  ctx.restore();
}

function drawShieldBack(ctx, x, y, a = -0.3) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 16, 0, 0, TAU);
  const g = ctx.createLinearGradient(-14, -16, 14, 16);
  g.addColorStop(0, '#9c4a38');
  g.addColorStop(0.5, '#5c2a22');
  g.addColorStop(1, '#2a1512');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(226,192,132,0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 9, 10, 0, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, TAU);
  ctx.fillStyle = '#b08a4a';
  ctx.fill();
  ctx.strokeStyle = '#20130c';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawCloak(ctx, sway, lift, lean, state) {
  const top = -46;
  const blow = state === 'dash' || state === 'sprint' ? 27 : state === 'run' ? 18 : state === 'walk' ? 12 : state === 'jump' || state === 'fall' ? 20 : 10;
  const b = blow + Math.sin(sway) * 4;
  ctx.beginPath();
  ctx.moveTo(6, top + 2);
  ctx.quadraticCurveTo(-6, top + 4, -10, top + 16);
  ctx.quadraticCurveTo(-b - 6, top + 20 + lift * 4, -b - 4, -8 + lift);
  ctx.quadraticCurveTo(-b + 6, -2 + lift, -10, 2 + lift * 0.6);
  ctx.quadraticCurveTo(-6, -4 + lift * 0.4, -4, -12 + lift * 0.3);
  ctx.quadraticCurveTo(-2, -24, 4, -30);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, top, -b, 0);
  g.addColorStop(0, CLOTH);
  g.addColorStop(0.55, '#5a2624');
  g.addColorStop(1, CLOTH_D);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,10,12,0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // folds
  ctx.strokeStyle = 'rgba(30,14,16,0.55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const t = i / 3;
    ctx.beginPath();
    ctx.moveTo(2 - t * 6, top + 6 + t * 4);
    ctx.quadraticCurveTo(-8 - b * t * 0.4, top + 24, -6 - b * (0.5 + t * 0.3), -6 + lift);
    ctx.stroke();
  }
  // tattered hem highlights
  ctx.strokeStyle = 'rgba(160,90,80,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-10, 2 + lift * 0.6);
  ctx.quadraticCurveTo(-b + 6, -2 + lift, -b - 4, -8 + lift);
  ctx.stroke();
}

function drawFurMantle(ctx) {
  ctx.save();
  ctx.beginPath();
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (0.95 + (i / 12) * 1.1);
    const r = 13 + (i % 2 ? 3 : 0) + hash(i * 3.7) * 2;
    pts.push([Math.cos(a) * r * 0.9 + 1, -44 + Math.sin(a) * r * 0.55]);
  }
  smoothShape(ctx, pts, true);
  const g = ctx.createLinearGradient(0, -56, 0, -34);
  g.addColorStop(0, FUR);
  g.addColorStop(1, FUR_D);
  ctx.fillStyle = g;
  ctx.fill();
  outline(ctx, 'rgba(20,14,10,0.8)', 1.2);
  ctx.restore();
}

function drawHead(ctx, hx, hy, tilt, beardSway, t, helmGlow) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(tilt);
  // neck
  ctx.fillStyle = SKIN_D;
  ctx.fillRect(-3, 4, 7, 6);
  // face
  ctx.beginPath();
  ctx.moveTo(-6, -6);
  ctx.quadraticCurveTo(2, -9, 7, -4);
  ctx.quadraticCurveTo(10, 2, 6, 7);
  ctx.quadraticCurveTo(1, 11, -4, 6);
  ctx.quadraticCurveTo(-7, 1, -6, -6);
  ctx.closePath();
  const fg = ctx.createLinearGradient(-6, -8, 8, 8);
  fg.addColorStop(0, SKIN);
  fg.addColorStop(1, SKIN_D);
  ctx.fillStyle = fg;
  ctx.fill();
  outline(ctx, 'rgba(30,18,12,0.75)', 1);
  // braided beard
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.quadraticCurveTo(0, 12 + beardSway, 3, 16 + beardSway * 0.6);
  ctx.quadraticCurveTo(7, 9, 6, 4);
  ctx.quadraticCurveTo(2, 8, -4, 2);
  ctx.closePath();
  const bg = ctx.createLinearGradient(0, 0, 4, 16);
  bg.addColorStop(0, '#e0d4bd');
  bg.addColorStop(1, '#a89a80');
  ctx.fillStyle = bg;
  ctx.fill();
  outline(ctx, 'rgba(30,20,12,0.5)', 0.8);
  // braid rings
  ctx.strokeStyle = 'rgba(70,50,30,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.lineTo(3, 6);
  ctx.moveTo(1, 11);
  ctx.lineTo(4, 10);
  ctx.stroke();
  // eye
  ctx.fillStyle = '#0d0f13';
  ctx.beginPath();
  ctx.ellipse(4.5, -1.5, 1.8, 1.2, 0, 0, TAU);
  ctx.fill();
  if (helmGlow > 0) {
    ctx.fillStyle = rgba('#8fe8ff', 0.8 * helmGlow);
    ctx.beginPath();
    ctx.arc(4.5, -1.5, 2.2, 0, TAU);
    ctx.fill();
  }
  // helmet: iron cap, nose guard, raven crest
  ctx.beginPath();
  ctx.moveTo(-9, -3);
  ctx.quadraticCurveTo(-10, -16, 1, -17);
  ctx.quadraticCurveTo(11, -15, 11, -4);
  ctx.quadraticCurveTo(6, -9, -9, -3);
  ctx.closePath();
  const hg = ctx.createLinearGradient(-9, -16, 9, -2);
  hg.addColorStop(0, '#c3d3df');
  hg.addColorStop(0.45, IRON);
  hg.addColorStop(1, IRON_D);
  ctx.fillStyle = hg;
  ctx.fill();
  outline(ctx, EDGE, 1.3);
  // nose guard
  ctx.beginPath();
  ctx.moveTo(4.5, -9);
  ctx.lineTo(7, -1);
  ctx.lineTo(5, 1);
  ctx.lineTo(3, -8);
  ctx.closePath();
  ctx.fillStyle = '#5f6d7a';
  ctx.fill();
  outline(ctx, EDGE, 0.8);
  // brow band
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-7, -8);
  ctx.quadraticCurveTo(1, -11, 9, -7);
  ctx.stroke();
  // raven crest feathers, swept back
  ctx.beginPath();
  ctx.moveTo(-2, -16);
  ctx.quadraticCurveTo(-16, -28, -30, -24);
  ctx.quadraticCurveTo(-16, -20, -6, -12);
  ctx.closePath();
  ctx.fillStyle = '#14161b';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1, -17);
  ctx.quadraticCurveTo(-10, -33, -24, -32);
  ctx.quadraticCurveTo(-10, -26, -1, -14);
  ctx.closePath();
  ctx.fillStyle = '#252b34';
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,190,215,0.28)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
}

function poseFor(o) {
  const t = o.t;
  const s = o.state;
  const p = o.atkP || 0;
  const runP = o.runPhase || 0;
  const pose = {
    lean: 0, bodyY: 0, headTilt: 0, beard: Math.sin(t * 1.6) * 0.8,
    hipF: 0.1, kneeF: 0.08, hipB: -0.14, kneeB: 0.12,
    shF: 0.2, elF: 0.3, shB: -0.2, elB: 0.4,
    axe: 0.75, axeScale: 1, sway: t * 1.4, lift: 0, weaponGlow: o.oath || 0,
    grip: 0,
  };
  switch (s) {
    case 'idle': {
      const br = Math.sin(t * 2.1);
      pose.bodyY = br * 0.7;
      pose.headTilt = Math.sin(t * 1.1) * 0.03;
      pose.lift = Math.sin(t * 1.3) * 1.5;
      pose.axe = 0.95 + Math.sin(t * 1.3) * 0.04;
      pose.shF = 0.15;
      pose.elF = 0.55;
      break;
    }
    case 'walk': {
      const ph = runP;
      pose.lean = 0.055;
      pose.bodyY = -Math.abs(Math.sin(ph * 2)) * 0.9;
      pose.hipF = Math.sin(ph) * 0.46;
      pose.kneeF = 0.16 + Math.max(0, -Math.sin(ph)) * 0.6;
      pose.hipB = Math.sin(ph + Math.PI) * 0.46;
      pose.kneeB = 0.16 + Math.max(0, -Math.sin(ph + Math.PI)) * 0.6;
      pose.shF = -Math.sin(ph) * 0.28 + 0.14;
      pose.elF = 0.55;
      pose.shB = Math.sin(ph) * 0.3;
      pose.elB = 0.5;
      pose.axe = 1.02 + Math.sin(ph) * 0.04;
      pose.sway = t * 2.2;
      pose.lift = 2 + Math.sin(ph * 2) * 1.1;
      pose.headTilt = Math.sin(ph) * 0.015;
      break;
    }
    case 'run': {
      const ph = runP;
      pose.lean = 0.16;
      pose.bodyY = -Math.abs(Math.sin(ph * 2)) * 1.6;
      pose.hipF = Math.sin(ph) * 0.85;
      pose.kneeF = 0.25 + Math.max(0, -Math.sin(ph)) * 1.1;
      pose.hipB = Math.sin(ph + Math.PI) * 0.85;
      pose.kneeB = 0.25 + Math.max(0, -Math.sin(ph + Math.PI)) * 1.1;
      pose.shF = -Math.sin(ph) * 0.55 + 0.1;
      pose.elF = 0.5;
      pose.shB = Math.sin(ph) * 0.55;
      pose.elB = 0.5;
      pose.axe = 1.35;
      pose.sway = t * 4;
      pose.lift = 6 + Math.sin(ph * 2) * 2;
      break;
    }
    case 'sprint': {
      const ph = runP;
      pose.lean = 0.28;
      pose.bodyY = -Math.abs(Math.sin(ph * 2)) * 2.5;
      pose.hipF = Math.sin(ph) * 1.12;
      pose.kneeF = 0.28 + Math.max(0, -Math.sin(ph)) * 1.38;
      pose.hipB = Math.sin(ph + Math.PI) * 1.12;
      pose.kneeB = 0.28 + Math.max(0, -Math.sin(ph + Math.PI)) * 1.38;
      pose.shF = -Math.sin(ph) * 0.88 - 0.16;
      pose.elF = 0.72;
      pose.shB = Math.sin(ph) * 0.9;
      pose.elB = 0.72;
      pose.axe = 1.68;
      pose.sway = t * 6;
      pose.lift = 12 + Math.sin(ph * 2) * 3;
      pose.headTilt = -0.04 + Math.sin(ph * 2) * 0.02;
      break;
    }
    case 'jump': {
      pose.hipF = 0.75; pose.kneeF = 1.3;
      pose.hipB = -0.2; pose.kneeB = 0.9;
      pose.shF = -0.6; pose.elF = 0.9;
      pose.shB = 0.7; pose.elB = 0.6;
      pose.lean = 0.1;
      pose.axe = 1.6;
      pose.lift = 16;
      break;
    }
    case 'fall': {
      pose.hipF = 0.35; pose.kneeF = 0.35;
      pose.hipB = -0.45; pose.kneeB = 0.55;
      pose.shF = -1.1; pose.elF = 0.4;
      pose.shB = 1.0; pose.elB = 0.5;
      pose.lean = -0.06;
      pose.axe = 1.1;
      pose.lift = 12;
      break;
    }
    case 'land': {
      const k = clamp(o.landT / 0.16, 0, 1);
      pose.bodyY = 6 * k;
      pose.hipF = 0.5 * k; pose.kneeF = 0.9 * k;
      pose.hipB = -0.35 * k; pose.kneeB = 0.7 * k;
      pose.lean = 0.2 * k;
      pose.axe = 1.0;
      break;
    }
    case 'dash': {
      pose.lean = 0.42;
      pose.hipF = -0.9; pose.kneeF = 0.35;
      pose.hipB = 0.80; pose.kneeB = 0.5;
      pose.shF = 1.5; pose.elF = 0.2;
      pose.shB = -1.4; pose.elB = 0.3;
      pose.axe = 1.9;
      pose.lift = 24;
      break;
    }
    case 'attack1': {
      // overhead chop
      const wind = clamp(p / 0.28, 0, 1);
      const strike = clamp((p - 0.28) / 0.4, 0, 1);
      pose.axe = lerp(-2.1, 0.55, strike);
      if (p < 0.28) pose.axe = lerp(0.5, -2.1, wind);
      pose.shF = lerp(-2.3, -0.4, strike);
      pose.elF = 0.35;
      pose.lean = lerp(-0.12, 0.3, strike);
      pose.hipF = 0.3 + strike * 0.2;
      pose.hipB = -0.3 - strike * 0.1;
      break;
    }
    case 'attack2': {
      // rising cut
      const strike = clamp(p / 0.42, 0, 1);
      pose.axe = lerp(1.5, -1.75, strike);
      pose.shF = lerp(1.2, -1.8, strike);
      pose.elF = 0.4;
      pose.lean = lerp(0.3, -0.05, strike);
      pose.hipF = 0.35;
      pose.hipB = -0.3;
      break;
    }
    case 'attack3': {
      // heavy two-handed spin
      const wind = clamp(p / 0.3, 0, 1);
      const spin = clamp((p - 0.3) / 0.55, 0, 1);
      pose.axe = p < 0.3 ? lerp(1.0, -0.8, wind) : -0.8 + spin * TAU * 1.35;
      pose.shF = Math.sin(pose.axe) * 0.8 - 0.4;
      pose.elF = 0.2;
      pose.lean = 0.22;
      pose.hipF = 0.45;
      pose.hipB = -0.4;
      pose.axeScale = 1.12;
      break;
    }
    case 'hurt': {
      const k = clamp(1 - (o.hurtT || 0) / 0.3, 0, 1);
      pose.lean = -0.3 * k;
      pose.headTilt = -0.2 * k;
      pose.shF = 0.8; pose.elF = 0.8;
      pose.hipF = -0.2; pose.hipB = 0.2;
      pose.axe = 1.2;
      break;
    }
    case 'heal': {
      pose.hipF = 0.6; pose.kneeF = 1.4;
      pose.hipB = -0.8; pose.kneeB = 1.5;
      pose.bodyY = 8;
      pose.shF = -1.4; pose.elF = 1.6;
      pose.lean = 0.18;
      pose.axe = 1.4;
      break;
    }
    case 'dead': {
      pose.lean = 0.5;
      pose.hipF = 0.5; pose.kneeF = 0.4;
      pose.hipB = -0.5; pose.kneeB = 0.4;
      pose.axe = 1.6;
      break;
    }
    default:
      break;
  }
  return pose;
}

export function drawViking(ctx, o) {
  const pose = poseFor(o);
  const facing = o.facing || 1;
  ctx.save();
  ctx.translate(o.x, o.y + pose.bodyY);
  if (o.deathT) {
    const k = clamp(o.deathT / 0.9, 0, 1);
    ctx.translate(0, k * 16);
    ctx.rotate(-facing * k * 1.25);
  }
  ctx.scale(facing * 1.08, 1.08);
  ctx.rotate(pose.lean * 0.5);
  if (o.flash > 0) ctx.filter = `brightness(${1 + o.flash * 1.6}) saturate(${1 - o.flash * 0.4})`;

  const hipY = -26;
  const hipFX = 3.5;
  const hipBX = -3.5;
  const shY = -44;

  // shield on the back
  drawShieldBack(ctx, -7, -32, -0.35);

  // cloak
  drawCloak(ctx, pose.sway, pose.lift, pose.lean, o.state);

  // back arm
  {
    const sx = hipBX + 1;
    const sy = shY + 2;
    const ex = sx + Math.sin(pose.shB) * 11;
    const ey = sy + Math.cos(pose.shB) * 11;
    const hx = ex + Math.sin(pose.shB + pose.elB) * 10;
    const hy = ey + Math.cos(pose.shB + pose.elB) * 10;
    limb(ctx, sx, sy, ex, ey, 4.6, 3.8, '#3f4a55');
    limb(ctx, ex, ey, hx, hy, 3.6, 3, '#37414b');
    ctx.beginPath();
    ctx.arc(hx, hy, 3.2, 0, TAU);
    ctx.fillStyle = SKIN_D;
    ctx.fill();
  }

  // legs
  const legFor = (hx, hy, a1, a2, front) => {
    const L1 = 14;
    const L2 = 13;
    const kx = hx + Math.sin(a1) * L1;
    const ky = hy + Math.cos(a1) * L1;
    const fx = kx + Math.sin(a1 + a2) * L2;
    const fy = ky + Math.cos(a1 + a2) * L2;
    limb(ctx, hx, hy, kx, ky, 6, 4.8, front ? '#4a4336' : '#3a3429');
    limb(ctx, kx, ky, fx, fy, 4.6, 3.4, front ? '#4a4336' : '#3a3429');
    // boot
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate((a1 + a2) * 0.4);
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-4, 4);
    ctx.lineTo(9, 5);
    ctx.lineTo(9, 0);
    ctx.closePath();
    ctx.fillStyle = LEATHER_D;
    ctx.fill();
    outline(ctx, '#0b0d10', 1);
    ctx.restore();
  };
  legFor(hipBX, hipY, pose.hipB, pose.kneeB, false);
  legFor(hipFX, hipY, pose.hipF, pose.kneeF, true);

  // torso
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-7, -44);
  ctx.quadraticCurveTo(-9, -34, -7, -25);
  ctx.quadraticCurveTo(0, -21, 8, -25);
  ctx.quadraticCurveTo(10, -34, 7, -44);
  ctx.quadraticCurveTo(0, -47, -7, -44);
  ctx.closePath();
  const tg = ctx.createLinearGradient(-8, -46, 8, -22);
  tg.addColorStop(0, IRON_L);
  tg.addColorStop(0.4, IRON);
  tg.addColorStop(1, IRON_D);
  ctx.fillStyle = tg;
  ctx.fill();
  outline(ctx, EDGE, 1.4);
  // chest plates
  ctx.strokeStyle = 'rgba(20,26,32,0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5, -38);
  ctx.quadraticCurveTo(0, -35, 5, -38);
  ctx.moveTo(-5, -32);
  ctx.quadraticCurveTo(0, -29, 5, -32);
  ctx.stroke();
  // tabard strips
  for (let i = 0; i < 4; i++) {
    const x = -6 + i * 4.5;
    ctx.beginPath();
    ctx.moveTo(x, -24);
    ctx.lineTo(x + 2.5, -24);
    ctx.lineTo(x + 2.5 + (i - 1.5) * 0.6, -12 + (i % 2) * 2);
    ctx.lineTo(x - 1, -13 + (i % 2) * 2);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#5b2422' : '#4d1f1f';
    ctx.fill();
  }
  outline(ctx, EDGE, 1.3);
  // belt
  ctx.fillStyle = LEATHER;
  ctx.fillRect(-8, -27, 16, 4);
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1;
  ctx.strokeRect(-8, -27, 16, 4);
  ctx.fillStyle = GOLD;
  ctx.fillRect(-1.5, -27, 4, 4);
  ctx.restore();

  // shoulder pauldron, front
  ctx.beginPath();
  ctx.moveTo(3, -46);
  ctx.quadraticCurveTo(12, -47, 12, -38);
  ctx.quadraticCurveTo(8, -34, 3, -36);
  ctx.closePath();
  const pg = ctx.createLinearGradient(3, -47, 12, -35);
  pg.addColorStop(0, IRON_L);
  pg.addColorStop(1, '#38424c');
  ctx.fillStyle = pg;
  ctx.fill();
  outline(ctx, EDGE, 1.2);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(7.5, -41, 4, 0.2, 2.6);
  ctx.stroke();

  // fur mantle
  drawFurMantle(ctx);

  // head
  drawHead(ctx, 1, -53, pose.headTilt, pose.beard, o.t, o.oath || 0);

  // front arm + axe
  {
    const sx = 4;
    const sy = shY + 1;
    const ex = sx + Math.sin(pose.shF) * 12;
    const ey = sy + Math.cos(pose.shF) * 12;
    const hx = ex + Math.sin(pose.shF + pose.elF) * 10;
    const hy = ey + Math.cos(pose.shF + pose.elF) * 10;
    // axe first so the hand sits on the shaft
    drawAxe(ctx, hx, hy, pose.axe + pose.shF * 0.35, pose.axeScale, pose.weaponGlow);
    limb(ctx, sx, sy, ex, ey, 5, 4, IRON);
    limb(ctx, ex, ey, hx, hy, 4, 3.2, '#48525d');
    ctx.beginPath();
    ctx.arc(hx, hy, 3.6, 0, TAU);
    ctx.fillStyle = SKIN;
    ctx.fill();
    ctx.strokeStyle = '#2a1c14';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // rim light along the front edge
  ctx.strokeStyle = rgba('#cfeaf5', 0.22);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(9, -41);
  ctx.quadraticCurveTo(11, -32, 7, -24);
  ctx.stroke();

  ctx.restore();
}

// ------------------------------------------------------------------ draugr

export function drawDraugr(ctx, o) {
  const t = o.t;
  const walk = o.walkPhase || 0;
  const flash = o.flash || 0;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(o.facing || -1, 1);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.8})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.8, 0, 1);
    ctx.translate(0, k * 10);
    ctx.rotate(k * 1.3);
    ctx.globalAlpha = 1 - k * 0.85;
  }
  const hunched = o.state === 'windup' ? -0.12 : 0.16;
  ctx.rotate(hunched * 0.4);
  // legs
  for (let i = 0; i < 2; i++) {
    const ph = walk + i * Math.PI;
    const hipX = i === 0 ? 3 : -3;
    const a = Math.sin(ph) * (o.state === 'chase' ? 0.6 : 0.25);
    const kx = hipX + Math.sin(a) * 11;
    const ky = -24 + Math.cos(a) * 11;
    limb(ctx, hipX, -24, kx, ky, 4.6, 3.6, '#4c4a3e');
    limb(ctx, kx, ky, kx + Math.sin(a) * 10, ky + Math.cos(a) * 10, 3.6, 2.6, '#42403a');
    ctx.fillStyle = '#26261f';
    ctx.fillRect(kx - 1, ky + 9, 8, 3);
  }
  // torso: ribs and mail rags
  ctx.beginPath();
  ctx.moveTo(-7, -42);
  ctx.quadraticCurveTo(-9, -31, -6, -23);
  ctx.lineTo(7, -23);
  ctx.quadraticCurveTo(9, -33, 6, -42);
  ctx.closePath();
  const tg = ctx.createLinearGradient(0, -42, 0, -22);
  tg.addColorStop(0, '#5b5a4c');
  tg.addColorStop(1, '#2b2b25');
  ctx.fillStyle = tg;
  ctx.fill();
  outline(ctx, '#14140f', 1.2);
  ctx.strokeStyle = 'rgba(20,20,14,0.7)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-5, -37 + i * 4);
    ctx.quadraticCurveTo(0, -34 + i * 4, 5, -37 + i * 4);
    ctx.stroke();
  }
  // rags
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-5 + i * 4, -23);
    ctx.lineTo(-3 + i * 4, -13 + (i % 2) * 3);
    ctx.lineTo(-1 + i * 4, -23);
    ctx.closePath();
    ctx.fillStyle = '#3a3a30';
    ctx.fill();
  }
  // arm holding axe
  const swing = o.state === 'attack' ? -1.6 + (o.atkP || 0) * 2.4 : o.state === 'windup' ? -2.4 : 0.5;
  const sx = 5, sy = -38;
  const ex = sx + Math.sin(swing) * 10;
  const ey = sy + Math.cos(swing) * 10;
  const hx = ex + Math.sin(swing + 0.4) * 9;
  const hy = ey + Math.cos(swing + 0.4) * 9;
  // weapon
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(swing + 0.4);
  ctx.fillStyle = '#4b3a26';
  ctx.fillRect(-1.5, -26, 3, 28);
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(11, -22);
  ctx.lineTo(9, -14);
  ctx.lineTo(0, -17);
  ctx.closePath();
  ctx.fillStyle = '#6e6252';
  ctx.fill();
  ctx.strokeStyle = '#191713';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  limb(ctx, sx, sy, ex, ey, 4, 3, '#57564a');
  limb(ctx, ex, ey, hx, hy, 3, 2.4, '#4e4d42');
  // head: rusted helm, jaw
  ctx.save();
  ctx.translate(1, -46);
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, TAU);
  ctx.fillStyle = '#8f8a78';
  ctx.fill();
  outline(ctx, '#14120e', 1);
  ctx.beginPath();
  ctx.moveTo(-7, -2);
  ctx.quadraticCurveTo(-8, -9, 0, -10);
  ctx.quadraticCurveTo(8, -9, 7, -2);
  ctx.quadraticCurveTo(0, -5, -7, -2);
  ctx.closePath();
  ctx.fillStyle = '#5c5b4e';
  ctx.fill();
  ctx.strokeStyle = '#1a1813';
  ctx.stroke();
  // jaw
  ctx.fillStyle = '#3a3a30';
  ctx.fillRect(-4, 3, 8, 4);
  // eyes
  ctx.fillStyle = '#7fe8ff';
  ctx.shadowColor = '#7fe8ff';
  ctx.shadowBlur = 8;
  ctx.fillRect(-4, -3, 2.5, 2);
  ctx.fillRect(1.5, -3, 2.5, 2);
  ctx.shadowBlur = 0;
  ctx.restore();
  ctx.restore();
}

// ------------------------------------------------------------------ wolf

export function drawWolf(ctx, o) {
  const t = o.t;
  const gait = o.walkPhase || 0;
  const flash = o.flash || 0;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(o.facing || -1, 1);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.8})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.8, 0, 1);
    ctx.translate(0, k * 8);
    ctx.rotate(k * 1.1);
    ctx.globalAlpha = 1 - k * 0.9;
  }
  const crouch = o.state === 'windup' ? 6 : o.state === 'lunge' ? -3 : 0;
  const bodyY = -26 + crouch + Math.sin(gait * 2) * 1.2;
  // legs
  for (let i = 0; i < 4; i++) {
    const front = i < 2;
    const x = front ? 12 - i * 6 : -14 + (i - 2) * 6;
    const ph = gait + (front ? 0 : Math.PI) + (i % 2) * 0.5;
    const a = Math.sin(ph) * 0.7;
    const kx = x + Math.sin(a) * 8;
    const ky = bodyY + 10 + Math.cos(a) * 6;
    ctx.strokeStyle = '#3c4a52';
    ctx.lineWidth = front ? 4.4 : 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, bodyY + 8);
    ctx.lineTo(kx, ky);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(kx, ky);
    ctx.lineTo(kx + Math.sin(a) * 5, ky + 8);
    ctx.stroke();
  }
  // body
  ctx.beginPath();
  ctx.moveTo(-22, bodyY - 4);
  ctx.quadraticCurveTo(-24, bodyY + 8, -12, bodyY + 10);
  ctx.lineTo(14, bodyY + 9);
  ctx.quadraticCurveTo(24, bodyY + 4, 24, bodyY - 4);
  ctx.quadraticCurveTo(12, bodyY - 14, -10, bodyY - 12);
  ctx.closePath();
  const bg = ctx.createLinearGradient(0, bodyY - 14, 0, bodyY + 12);
  bg.addColorStop(0, '#7b909c');
  bg.addColorStop(0.5, '#4f6570');
  bg.addColorStop(1, '#26343c');
  ctx.fillStyle = bg;
  ctx.fill();
  outline(ctx, '#131c21', 1.3);
  // mane with ice shards
  ctx.beginPath();
  ctx.moveTo(-14, bodyY - 11);
  for (let i = 0; i < 5; i++) {
    const x = -14 + i * 6;
    ctx.lineTo(x + 3, bodyY - 18 - hash(i * 3.1) * 6);
    ctx.lineTo(x + 6, bodyY - 10);
  }
  ctx.lineTo(14, bodyY - 8);
  ctx.quadraticCurveTo(0, bodyY - 20, -14, bodyY - 11);
  ctx.closePath();
  const mg = ctx.createLinearGradient(-16, bodyY - 20, 16, bodyY - 6);
  mg.addColorStop(0, '#b8d4de');
  mg.addColorStop(1, '#5b7784');
  ctx.fillStyle = mg;
  ctx.fill();
  outline(ctx, '#101a1f', 1.1);
  // head
  const hx = 24;
  const hy = bodyY - 8;
  ctx.beginPath();
  ctx.moveTo(hx - 8, hy - 6);
  ctx.quadraticCurveTo(hx + 6, hy - 10, hx + 14, hy);
  ctx.quadraticCurveTo(hx + 16, hy + 5, hx + 8, hy + 5);
  ctx.quadraticCurveTo(hx - 2, hy + 8, hx - 8, hy + 4);
  ctx.closePath();
  ctx.fillStyle = '#50646f';
  ctx.fill();
  outline(ctx, '#111a1f', 1.2);
  // ears
  ctx.beginPath();
  ctx.moveTo(hx - 5, hy - 8);
  ctx.lineTo(hx - 9, hy - 19);
  ctx.lineTo(hx + 1, hy - 9);
  ctx.closePath();
  ctx.fillStyle = '#3e525c';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx + 1, hy - 9);
  ctx.lineTo(hx + 4, hy - 18);
  ctx.lineTo(hx + 8, hy - 7);
  ctx.closePath();
  ctx.fillStyle = '#334650';
  ctx.fill();
  // eyes
  ctx.fillStyle = '#9ff0ff';
  ctx.shadowColor = '#8fe8ff';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.ellipse(hx + 3, hy - 1, 2.4, 1.6, -0.2, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  // frost breath
  ctx.globalAlpha = 0.25 + Math.sin(t * 2) * 0.08;
  ctx.beginPath();
  ctx.ellipse(hx + 18, hy + 4, 10, 5, 0.2, 0, TAU);
  ctx.fillStyle = '#cfeef8';
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ------------------------------------------------------------------ wisp

export function drawWisp(ctx, o) {
  const t = o.t;
  const bob = Math.sin(t * 2.2) * 4;
  const flash = o.flash || 0;
  ctx.save();
  ctx.translate(o.x, o.y + bob);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.8})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.7, 0, 1);
    ctx.globalAlpha = 1 - k;
    ctx.scale(1 + k * 0.6, 1 + k * 0.6);
  }
  // aura
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 46);
  g.addColorStop(0, 'rgba(150,235,255,0.4)');
  g.addColorStop(0.4, 'rgba(90,190,230,0.12)');
  g.addColorStop(1, 'rgba(60,140,200,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-50, -50, 100, 100);
  ctx.globalCompositeOperation = 'source-over';
  // trailing cloth
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  for (let i = 0; i < 4; i++) {
    const x = -8 + i * 5;
    ctx.quadraticCurveTo(x + Math.sin(t * 3 + i) * 3, 18 + i * 3, x + 3, 30 + i * 2);
    ctx.quadraticCurveTo(x + 4, 16 + i * 2, x + 5, 3);
  }
  ctx.closePath();
  const cg = ctx.createLinearGradient(0, 0, 0, 32);
  cg.addColorStop(0, 'rgba(110,160,190,0.85)');
  cg.addColorStop(1, 'rgba(40,70,95,0)');
  ctx.fillStyle = cg;
  ctx.fill();
  // hood
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.quadraticCurveTo(-12, -16, 0, -18);
  ctx.quadraticCurveTo(12, -16, 11, 0);
  ctx.quadraticCurveTo(0, 6, -11, 0);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, -18, 0, 4);
  hg.addColorStop(0, '#5f7f95');
  hg.addColorStop(1, '#2b3d4b');
  ctx.fillStyle = hg;
  ctx.fill();
  outline(ctx, '#101a22', 1.1);
  // bone mask
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.quadraticCurveTo(0, -13, 6, -8);
  ctx.quadraticCurveTo(7, 0, 0, 4);
  ctx.quadraticCurveTo(-7, 0, -6, -8);
  ctx.closePath();
  ctx.fillStyle = '#d9d2bd';
  ctx.fill();
  outline(ctx, '#2a2b26', 0.8);
  ctx.fillStyle = '#7fe8ff';
  ctx.shadowColor = '#7fe8ff';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.ellipse(-2.5, -5, 1.8, 1.2, 0, 0, TAU);
  ctx.ellipse(2.5, -5, 1.8, 1.2, 0, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
}

// ------------------------------------------------------------------ rootling

export function drawRootling(ctx, o) {
  const t = o.t;
  const flash = o.flash || 0;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(o.facing || 1, 1);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.8})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.6, 0, 1);
    ctx.globalAlpha = 1 - k;
    ctx.scale(1, 1 - k * 0.8);
  }
  const wob = Math.sin(t * 6 + o.seed) * 0.08;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(-9, -12);
  ctx.quadraticCurveTo(-4, -20, 0, -18 + wob * 10);
  ctx.quadraticCurveTo(6, -20, 7, -10);
  ctx.lineTo(12, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -20, 0, 0);
  g.addColorStop(0, '#8a5a6e');
  g.addColorStop(1, '#2a1622');
  ctx.fillStyle = g;
  ctx.fill();
  outline(ctx, '#120810', 1.1);
  // thorn legs
  ctx.strokeStyle = '#3a2030';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const x = -9 + i * 6;
    ctx.beginPath();
    ctx.moveTo(x, -3);
    ctx.lineTo(x + Math.sin(t * 8 + i) * 3, 0);
    ctx.stroke();
  }
  // eyes
  ctx.fillStyle = '#ffb0c8';
  ctx.shadowColor = '#ff7a9a';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(-2, -10, 1.6, 0, TAU);
  ctx.arc(3, -10, 1.6, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
}

// ------------------------------------------------------------------ sword swoosh

export function drawSwoosh(ctx, x, y, ang, arc, radius, alpha, color = '#cfe9f5') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, radius * 0.4, 0, 0, radius);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.7, rgba(color, 0.18 * alpha));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, radius, -arc / 2, arc / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(color, 0.4 * alpha);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.92, -arc / 2, arc / 2);
  ctx.stroke();
  ctx.restore();
}
