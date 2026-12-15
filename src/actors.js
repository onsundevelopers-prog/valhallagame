// Character painting: the exiled oath-keeper, the dead, and the beasts.
// Every figure is a layered canvas illustration: gradient volumes, cloth folds,
// fur tufts, metal highlights, faces and pose-driven animation.

import { TAU, clamp, lerp, hash, rgba, smoothShape } from './core.js';

const EDGE = '#080a0e';

function lg(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const s of stops) g.addColorStop(s[0], s[1]);
  return g;
}

function rg(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const s of stops) g.addColorStop(s[0], s[1]);
  return g;
}

function glow(ctx, x, y, r, color, a) {
  if (a <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rg(ctx, x, y, 1, r, [
    [0, rgba(color, a)],
    [0.42, rgba(color, a * 0.34)],
    [1, rgba(color, 0)],
  ]);
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function outline(ctx, color = EDGE, w = 1.2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineJoin = 'round';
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
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }
}

function feather(ctx, x, y, len, ang, w, fill, hi, edge = 'rgba(8,10,14,0.8)') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-w, -len * 0.45, 0, -len);
  ctx.quadraticCurveTo(w * 0.9, -len * 0.45, 0, 0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) outline(ctx, edge, 0.9);
  ctx.strokeStyle = hi;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.quadraticCurveTo(w * 0.2, -len * 0.5, 0, -len * 0.9);
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ the oath-keeper

export const PLAYER_SKINS = {
  default: {
    name: 'Oathkeeper', cloakTop: '#b14a3a', cloakMid: '#6f2526', cloakDeep: '#2c1015', cloakHi: '#e8785a',
    armorLo: '#343f4a', armorMid: '#637688', armorHi: '#c6d6e2', trim: '#e2b967', trimHi: '#fff0bf',
    leather: '#74522f', leatherDark: '#2c1d12', fur: '#eadcba', furDark: '#9c8a6c',
    beard: '#eadfc7', beardDark: '#a8987c', skin: '#e2ad86', skinDark: '#a9765a',
    tabard: '#7e2a26', tabardDark: '#3a1215', shieldWood: '#6d4a2c', shieldPaint: '#b54334', glow: '#9fe8ff',
  },
  ashwolf: {
    name: 'Ash-Wolf', cloakTop: '#5e6f7e', cloakMid: '#333f4b', cloakDeep: '#131920', cloakHi: '#a5bccf',
    armorLo: '#262d35', armorMid: '#4a5866', armorHi: '#b7c7d4', trim: '#b9c7d2', trimHi: '#f0f7fc',
    leather: '#4c3a2c', leatherDark: '#1e1611', fur: '#b8bfc4', furDark: '#656d74',
    beard: '#c9c3b4', beardDark: '#777266', skin: '#d8a886', skinDark: '#9c7158',
    tabard: '#3f4b57', tabardDark: '#1a222a', shieldWood: '#3f3a34', shieldPaint: '#7d93a4', glow: '#9fe8ff',
  },
  frostborn: {
    name: 'Frostborn', cloakTop: '#4a86b4', cloakMid: '#25506f', cloakDeep: '#0f2338', cloakHi: '#a8e2ff',
    armorLo: '#3b4d5c', armorMid: '#7f9fb4', armorHi: '#e6f6ff', trim: '#bfe9ff', trimHi: '#ffffff',
    leather: '#58606a', leatherDark: '#232a31', fur: '#f3f7fa', furDark: '#a9bcc9',
    beard: '#f6f2e8', beardDark: '#b9b3a4', skin: '#e4b596', skinDark: '#ad8069',
    tabard: '#2f6587', tabardDark: '#122c42', shieldWood: '#5a6c78', shieldPaint: '#8fd3ff', glow: '#7fdcff',
  },
  bloodoath: {
    name: 'Blood-Oath', cloakTop: '#7c1f22', cloakMid: '#430f14', cloakDeep: '#1b0609', cloakHi: '#d94a3d',
    armorLo: '#1e1c1e', armorMid: '#3f3a3a', armorHi: '#9c8f84', trim: '#ff9d4f', trimHi: '#ffe0b0',
    leather: '#4a2b1d', leatherDark: '#1d0f0a', fur: '#5a463c', furDark: '#2c211c',
    beard: '#d8c7ad', beardDark: '#87735c', skin: '#c99574', skinDark: '#8c5e47',
    tabard: '#a12c1f', tabardDark: '#4a110c', shieldWood: '#3f2a1f', shieldPaint: '#ff7a3d', glow: '#ff8a4a',
  },
};

const AXE_STYLES = {
  steel: ['#f2f7fc', '#b3c2cf', '#5c6977', '#2a323b'],
  rune: ['#e3fbff', '#7fcbe8', '#2a526c', '#0f2130'],
  gilded: ['#fff5cc', '#f0c66a', '#a9742b', '#593a15'],
};

function playerAxe(ctx, hx, hy, ang, sc, style, glowAmt, pal) {
  const stops = AXE_STYLES[style] || AXE_STYLES.steel;
  const glowing = style === 'rune' || style === 'gilded' || glowAmt > 0.5;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang);
  ctx.scale(sc, sc);
  const L = 36;
  // glowing halo behind the head
  if (glowing) glow(ctx, 9, -L + 12, 25, style === 'gilded' ? '#ffcf7a' : '#7fe8ff', 0.22 + glowAmt * 0.25);
  // haft
  ctx.fillStyle = lg(ctx, -2.6, 0, 2.6, 0, [[0, '#2a1c10'], [0.45, '#8a6a42'], [1, '#3a2917']]);
  ctx.beginPath();
  ctx.moveTo(-2.2, 10);
  ctx.lineTo(-2.5, -L + 3);
  ctx.lineTo(2.5, -L + 3);
  ctx.lineTo(2.2, 10);
  ctx.closePath();
  ctx.fill();
  outline(ctx, '#120c07', 1);
  // leather wraps
  for (let i = 0; i < 5; i++) {
    const yy = -4 - i * 2.6;
    ctx.strokeStyle = i % 2 ? '#3a2718' : '#8a6740';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-2.8, yy);
    ctx.lineTo(2.8, yy - 1.1);
    ctx.stroke();
  }
  // iron collar + pommel
  ctx.fillStyle = lg(ctx, -3, 0, 3, 0, [[0, pal.armorHi], [0.5, pal.trim], [1, '#3a2a18']]);
  ctx.fillRect(-3.2, -L + 7, 6.4, 5);
  outline(ctx, EDGE, 0.9);
  ctx.beginPath();
  ctx.ellipse(0, 10.5, 3.2, 2.6, 0, 0, TAU);
  ctx.fillStyle = pal.trim;
  ctx.fill();
  outline(ctx, EDGE, 0.9);
  // back spike
  ctx.beginPath();
  ctx.moveTo(-1, -L + 5);
  ctx.lineTo(-9, -L + 9);
  ctx.lineTo(-1, -L + 14);
  ctx.closePath();
  ctx.fillStyle = stops[2];
  ctx.fill();
  outline(ctx, EDGE, 1);
  // bearded blade
  const blade = () => {
    ctx.beginPath();
    ctx.moveTo(1, -L + 2);
    ctx.quadraticCurveTo(15, -L - 4, 25, -L + 7);
    ctx.quadraticCurveTo(27, -L + 15, 21, -L + 25);
    ctx.quadraticCurveTo(15, -L + 30, 11, -L + 30);
    ctx.quadraticCurveTo(12, -L + 19, 9, -L + 13);
    ctx.lineTo(1, -L + 11);
    ctx.closePath();
  };
  blade();
  ctx.fillStyle = lg(ctx, 0, -L, 24, -L + 26, [[0, stops[0]], [0.35, stops[1]], [0.72, stops[2]], [1, stops[3]]]);
  ctx.fill();
  outline(ctx, '#070a0e', 1.25);
  // bright bevel edge
  ctx.strokeStyle = rgba(stops[0], 0.9);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(2, -L + 3);
  ctx.quadraticCurveTo(15, -L - 2, 24, -L + 8);
  ctx.quadraticCurveTo(25.5, -L + 15, 20.5, -L + 24);
  ctx.stroke();
  // fuller groove
  ctx.strokeStyle = 'rgba(8,12,16,0.45)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(5, -L + 8);
  ctx.quadraticCurveTo(13, -L + 4, 18, -L + 11);
  ctx.stroke();
  // etched runes
  ctx.lineCap = 'round';
  ctx.strokeStyle = style === 'rune' ? rgba('#c8f8ff', 0.55 + glowAmt * 0.45)
    : style === 'gilded' ? rgba('#fff0b0', 0.8) : 'rgba(200,225,240,0.35)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(9, -L + 12);
  ctx.lineTo(13, -L + 18);
  ctx.lineTo(8, -L + 20);
  ctx.moveTo(13.5, -L + 13.5);
  ctx.lineTo(16.5, -L + 18.5);
  ctx.stroke();
  // light catch on the edge
  ctx.strokeStyle = pal.trimHi;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10, -L + 29);
  ctx.quadraticCurveTo(16, -L + 29, 21, -L + 24);
  ctx.stroke();
  ctx.restore();
}

function playerShield(ctx, x, y, a, pal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  // rim shadow
  ctx.beginPath();
  ctx.ellipse(0, 1.5, 16, 18.5, 0, 0, TAU);
  ctx.fillStyle = 'rgba(3,5,8,0.5)';
  ctx.fill();
  // wood field
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 17.5, 0, 0, TAU);
  ctx.fillStyle = lg(ctx, -15, -17, 15, 17, [[0, '#8f6a42'], [0.5, pal.shieldWood], [1, '#24170e']]);
  ctx.fill();
  // painted sigil halves
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, 12.5, 15, 0, 0, TAU);
  ctx.clip();
  ctx.fillStyle = rgba(pal.shieldPaint, 0.75);
  ctx.beginPath();
  ctx.moveTo(-13, -16);
  ctx.lineTo(13, -16);
  ctx.lineTo(13, 0);
  ctx.lineTo(-13, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,12,10,0.4)';
  ctx.lineWidth = 1;
  for (const px of [-7, 0, 7]) {
    ctx.beginPath();
    ctx.moveTo(px, -17);
    ctx.lineTo(px, 17);
    ctx.stroke();
  }
  // raven wing swirl
  ctx.strokeStyle = pal.trimHi;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-7, 4);
  ctx.quadraticCurveTo(0, -8, 7, 4);
  ctx.moveTo(-4, 6);
  ctx.quadraticCurveTo(0, 0, 4, 6);
  ctx.stroke();
  ctx.restore();
  // iron rim with rivets
  ctx.beginPath();
  ctx.ellipse(0, 0, 14.6, 17, 0, 0, TAU);
  ctx.strokeStyle = lg(ctx, -15, -17, 15, 17, [[0, pal.armorHi], [0.45, pal.armorMid], [1, '#1f262d']]);
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(6,8,11,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16.2, 18.7, 0, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * TAU + 0.2;
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * 14.6, Math.sin(ang) * 17, 1.1, 0, TAU);
    ctx.fillStyle = pal.armorHi;
    ctx.fill();
  }
  // iron boss
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.2, 6, 0, 0, TAU);
  ctx.fillStyle = rg(ctx, -1.6, -2, 0.5, 6.5, [[0, pal.armorHi], [0.55, pal.armorMid], [1, '#222a31']]);
  ctx.fill();
  outline(ctx, '#0a0d11', 1.2);
  ctx.restore();
}

function playerCloak(ctx, pose, pal, state) {
  const base = state === 'dash' ? 42 : state === 'sprint' ? 38 : state === 'run' ? 29
    : state === 'walk' ? 20 : (state === 'jump' || state === 'fall') ? 24
    : state === 'nova' ? 20 : 13;
  const blow = base + (pose.lift || 0) * 0.55 + Math.sin(pose.sway) * 3.4;
  const lift = pose.lift || 0;
  // inner lining, a touch lower and darker for depth
  ctx.beginPath();
  ctx.moveTo(2, -54);
  ctx.quadraticCurveTo(-8 - blow * 0.25, -44 + lift * 0.2, -13 - blow * 0.7, -26 + lift * 0.5);
  ctx.quadraticCurveTo(-17 - blow * 0.95, -14 + lift * 0.8, -15 - blow, -3 + lift + Math.sin(pose.sway + 0.9) * 2.4);
  ctx.quadraticCurveTo(-9 - blow * 0.8, -1 + lift * 0.85, -6 - blow * 0.6, -9 + lift * 0.7);
  ctx.quadraticCurveTo(-3 - blow * 0.3, -4 + lift * 0.45, 0, -14);
  ctx.lineTo(2, -54);
  ctx.closePath();
  ctx.fillStyle = pal.cloakDeep;
  ctx.fill();
  outline(ctx, 'rgba(10,6,8,0.9)', 1.2);
  // outer cloth
  const hem = -6 + lift * 0.92;
  ctx.beginPath();
  ctx.moveTo(6, -55);
  ctx.lineTo(-5, -55);
  ctx.quadraticCurveTo(-13 - blow * 0.35, -42 + lift * 0.2, -15 - blow * 0.7, -25 + lift * 0.5);
  ctx.quadraticCurveTo(-18 - blow * 0.95, -13 + lift * 0.78, -19 - blow, hem + Math.sin(pose.sway + 0.5) * 2.2);
  ctx.quadraticCurveTo(-14 - blow * 0.9, hem + 2 + Math.cos(pose.sway) * 1.2, -12 - blow * 0.82, hem - 5);
  ctx.quadraticCurveTo(-9 - blow * 0.74, hem + 1.5, -7 - blow * 0.68, hem - 3.5);
  ctx.quadraticCurveTo(-3 - blow * 0.52, hem - 4.5 + Math.sin(pose.sway + 1.4) * 1.6, -1 - blow * 0.4, -10 + lift * 0.5);
  ctx.quadraticCurveTo(-2, -26, 0, -42);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 4, -56, -20 - blow * 0.8, -4 + lift, [
    [0, pal.cloakTop], [0.42, pal.cloakMid], [0.82, pal.cloakDeep], [1, '#160a0d'],
  ]);
  ctx.fill();
  outline(ctx, 'rgba(14,8,10,0.92)', 1.4);
  // deep folds following the cloth
  ctx.lineCap = 'round';
  const folds = [
    [-2, -50, -10 - blow * 0.35, -30 + lift * 0.45, -15 - blow * 0.72, -9 + lift * 0.86, 0.5],
    [-1, -46, -6 - blow * 0.42, -28 + lift * 0.4, -9 - blow * 0.76, -8 + lift * 0.8, 0.36],
    [-4, -52, -14 - blow * 0.45, -36 + lift * 0.3, -17 - blow * 0.88, -16 + lift * 0.72, 0.28],
  ];
  for (const f of folds) {
    ctx.strokeStyle = `rgba(24,8,12,${f[6]})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(f[0], f[1]);
    ctx.quadraticCurveTo(f[2], f[3], f[4], f[5]);
    ctx.stroke();
  }
  // rim light on the top and trailing edge
  ctx.strokeStyle = rgba(pal.cloakHi, 0.7);
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-5, -55);
  ctx.quadraticCurveTo(-13 - blow * 0.35, -42 + lift * 0.2, -15 - blow * 0.7, -25 + lift * 0.5);
  ctx.quadraticCurveTo(-18 - blow * 0.95, -13 + lift * 0.78, -19 - blow, hem + Math.sin(pose.sway + 0.5) * 2.2);
  ctx.stroke();
  // worn trim near the hem
  ctx.strokeStyle = rgba(pal.trim, 0.35);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3, 2.4]);
  ctx.beginPath();
  ctx.moveTo(-16 - blow * 0.84, -14 + lift * 0.76);
  ctx.quadraticCurveTo(-11 - blow * 0.82, -8 + lift * 0.86, -8 - blow * 0.68, -12 + lift * 0.8);
  ctx.stroke();
  ctx.setLineDash([]);
  // brooch at the shoulder
  ctx.beginPath();
  ctx.arc(5.2, -54, 3.1, 0, TAU);
  ctx.fillStyle = rg(ctx, 4.4, -55, 0.4, 3.4, [[0, pal.trimHi], [0.6, pal.trim], [1, '#5c441f']]);
  ctx.fill();
  outline(ctx, EDGE, 1);
}

function playerFur(ctx, pal) {
  ctx.save();
  // dark base pelt
  ctx.beginPath();
  ctx.moveTo(-15, -51);
  ctx.quadraticCurveTo(-8, -59, 2, -58);
  ctx.quadraticCurveTo(12, -58, 15, -50);
  ctx.quadraticCurveTo(10, -43, 2, -45);
  ctx.quadraticCurveTo(-8, -43, -15, -51);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, -59, 0, -43, [[0, pal.fur], [0.55, pal.furDark], [1, '#3d3429']]);
  ctx.fill();
  outline(ctx, 'rgba(18,12,9,0.85)', 1.2);
  // layered tufts
  for (let i = 0; i < 10; i++) {
    const fx = -14 + i * 3.1;
    const baseY = -52.5 - Math.sin((i / 9) * Math.PI) * 4.2;
    const len = 6.5 + hash(i * 3.1 + 2) * 4.5;
    const ang = 2.75 + (i - 4.5) * 0.085 + (hash(i * 5.7) - 0.5) * 0.28;
    const fill = i % 2 ? pal.fur : pal.furDark;
    ctx.save();
    ctx.translate(fx, baseY);
    ctx.rotate(ang + Math.PI); // tuft points down and slightly outward
    ctx.beginPath();
    ctx.moveTo(-2.5, 0);
    ctx.quadraticCurveTo(-2.8, len * 0.55, 0, len);
    ctx.quadraticCurveTo(2.6, len * 0.55, 2.5, 0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,11,0.55)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.strokeStyle = rgba(pal.fur, 0.55);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(0.4, len * 0.72);
    ctx.stroke();
    ctx.restore();
  }
  // shoulder clasp
  ctx.beginPath();
  ctx.arc(7.5, -51, 2.4, 0, TAU);
  ctx.fillStyle = pal.trim;
  ctx.fill();
  outline(ctx, EDGE, 0.9);
  ctx.restore();
}

function playerHead(ctx, hx, hy, tilt, beardSway, pal, t, helmGlow, headUp = 0) {
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(tilt + headUp);
  // neck
  ctx.beginPath();
  ctx.moveTo(-4, 4);
  ctx.lineTo(-4.5, 11);
  ctx.lineTo(4.5, 11);
  ctx.lineTo(3.5, 4);
  ctx.closePath();
  ctx.fillStyle = pal.skinDark;
  ctx.fill();
  outline(ctx, 'rgba(24,14,10,0.8)', 0.9);
  // back hair under the helm, blowing slightly
  ctx.beginPath();
  ctx.moveTo(-8, -4);
  ctx.quadraticCurveTo(-14 - beardSway * 0.5, 2, -13 - beardSway * 0.8, 14 + Math.sin(t * 1.8) * 1.4);
  ctx.quadraticCurveTo(-9, 9, -6, 8);
  ctx.quadraticCurveTo(-6, 2, -7, -4);
  ctx.closePath();
  ctx.fillStyle = pal.beardDark;
  ctx.fill();
  outline(ctx, 'rgba(24,16,12,0.6)', 0.8);
  // face: strong brow, nose, cheek, jaw
  ctx.beginPath();
  ctx.moveTo(-5.5, -4);
  ctx.quadraticCurveTo(2, -8, 7.4, -5);
  ctx.quadraticCurveTo(9.4, -4.2, 10.2, -1.6);
  ctx.quadraticCurveTo(12.4, 0.4, 10.8, 2.2); // nose bridge + tip
  ctx.quadraticCurveTo(9.6, 3, 8.4, 2.8);
  ctx.quadraticCurveTo(8.2, 5, 6.4, 6.4);
  ctx.quadraticCurveTo(3.6, 9.6, -1, 8.2);
  ctx.quadraticCurveTo(-5, 5.4, -5.5, -4);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -6, -7, 9, 8, [[0, pal.skin], [0.55, pal.skin], [1, pal.skinDark]]);
  ctx.fill();
  outline(ctx, 'rgba(34,20,14,0.8)', 1);
  // cheek shadow + weathered crease
  ctx.strokeStyle = 'rgba(80,44,32,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(2.4, 2.2);
  ctx.quadraticCurveTo(1.2, 4.6, 2.2, 6.2);
  ctx.stroke();
  // scar across the cheekbone
  ctx.strokeStyle = 'rgba(140,70,58,0.75)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0.6, -1.4);
  ctx.lineTo(2.6, 2.2);
  ctx.stroke();
  // eye: white, iris, pupil, heavy brow
  ctx.fillStyle = '#f3ead9';
  ctx.beginPath();
  ctx.ellipse(4.6, -2.1, 2.2, 1.35, 0.06, 0, TAU);
  ctx.fill();
  ctx.fillStyle = helmGlow > 0.35 ? pal.glow : '#3c6a78';
  ctx.beginPath();
  ctx.arc(5.1, -2.1, 1.15, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#0b0d10';
  ctx.beginPath();
  ctx.arc(5.35, -2.05, 0.62, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(4.75, -2.5, 0.34, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#3c2a1e';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(2.4, -3.9);
  ctx.quadraticCurveTo(5, -4.8, 7.6, -3.3);
  ctx.stroke();
  // braided moustache framing the mouth
  ctx.strokeStyle = pal.beard;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(6.8, 3.4);
  ctx.quadraticCurveTo(9.4, 4.6, 9.2, 6.8 + Math.sin(t * 1.9) * 0.5);
  ctx.stroke();
  ctx.strokeStyle = rgba(pal.beardDark, 0.8);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(7.4, 4.2);
  ctx.quadraticCurveTo(9, 5.2, 9, 6.8);
  ctx.stroke();
  // great braided beard
  const bs = beardSway;
  ctx.beginPath();
  ctx.moveTo(-3.6, 4.2);
  ctx.quadraticCurveTo(-2, 10, 0.6, 14.5);
  ctx.quadraticCurveTo(3, 20 + bs * 0.7, 5.6 + bs * 0.8, 27 + bs);
  ctx.quadraticCurveTo(8 + bs * 0.6, 20, 7.2, 12);
  ctx.quadraticCurveTo(7.4, 7, 6, 4.6);
  ctx.quadraticCurveTo(2, 8, -3.6, 4.2);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, 3, 5, 27, [[0, pal.beard], [0.55, pal.beard], [1, pal.beardDark]]);
  ctx.fill();
  outline(ctx, 'rgba(28,20,14,0.6)', 0.9);
  // beard strands
  ctx.strokeStyle = rgba(pal.beardDark, 0.7);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(1.4, 8);
  ctx.quadraticCurveTo(2.2, 14, 3.6, 19 + bs * 0.6);
  ctx.moveTo(4.8, 7);
  ctx.quadraticCurveTo(5.6, 14, 5.6 + bs * 0.5, 23 + bs);
  ctx.stroke();
  // gold rings on the braid
  ctx.fillStyle = pal.trim;
  for (const [rx, ry, rr] of [[3.9, 17.5 + bs * 0.4, 0.28], [5.1 + bs * 0.3, 23 + bs * 0.7, 0.16]]) {
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(rr);
    ctx.fillRect(-2.2, -1.1, 4.4, 2.2);
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 0.6;
    ctx.strokeRect(-2.2, -1.1, 4.4, 2.2);
    ctx.restore();
  }
  // helmet dome
  ctx.beginPath();
  ctx.moveTo(-10, -3.2);
  ctx.quadraticCurveTo(-11.4, -17.5, 0.6, -18.5);
  ctx.quadraticCurveTo(11, -17.5, 11.8, -5);
  ctx.quadraticCurveTo(7, -9.6, 1, -9.4);
  ctx.quadraticCurveTo(-4, -9.2, -10, -3.2);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -10, -18, 10, -3, [[0, pal.armorHi], [0.38, pal.armorMid], [0.82, pal.armorLo], [1, '#12171d']]);
  ctx.fill();
  outline(ctx, EDGE, 1.35);
  // helm highlight
  ctx.strokeStyle = rgba(pal.armorHi, 0.75);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-6.6, -11.6);
  ctx.quadraticCurveTo(-3.4, -16.6, 2.2, -16.8);
  ctx.stroke();
  // brow band with rivets
  ctx.beginPath();
  ctx.moveTo(-9.6, -6.4);
  ctx.quadraticCurveTo(0, -11.6, 10.6, -6.8);
  ctx.lineTo(10.2, -4.2);
  ctx.quadraticCurveTo(0, -8.8, -9.4, -3.8);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -10, -9, 10, -4, [[0, pal.trim], [0.5, pal.trimHi], [1, pal.trim]]);
  ctx.fill();
  outline(ctx, 'rgba(20,14,8,0.85)', 0.9);
  for (const rx of [-6.4, -1.2, 4.2, 8.2]) {
    const ry = -7.5 - Math.cos(((rx - 0.5) / 9) * 1.2) * 0.2 + (rx < 0 ? -1.2 : 0);
    ctx.beginPath();
    ctx.arc(rx, ry - 0.8, 0.75, 0, TAU);
    ctx.fillStyle = 'rgba(40,28,12,0.75)';
    ctx.fill();
  }
  // nasal guard + cheek iron
  ctx.beginPath();
  ctx.moveTo(5.4, -8.6);
  ctx.lineTo(8.2, -2.6);
  ctx.lineTo(7, 0.6);
  ctx.lineTo(5.3, -1.4);
  ctx.lineTo(3.6, -8.2);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 3.5, -8, 8, 0, [[0, pal.armorHi], [1, pal.armorMid]]);
  ctx.fill();
  outline(ctx, EDGE, 0.9);
  // raven-wing crest, four swept feathers
  const crest = [[-0.22, 25, 3.6], [-0.52, 24, 3.3], [-0.82, 21, 3], [-1.12, 18, 2.7]];
  for (let i = 0; i < crest.length; i++) {
    const [ang, len, w] = crest[i];
    feather(ctx, -1 + i * 1.4, -15.2 + i * 0.9, len, ang, w, i === 0 ? '#2a313b' : '#151a20', 'rgba(170,200,225,0.55)', 'rgba(6,8,11,0.9)');
  }
  ctx.beginPath();
  ctx.arc(-0.6, -15.4, 2.5, 0, TAU);
  ctx.fillStyle = pal.trim;
  ctx.fill();
  outline(ctx, EDGE, 0.9);
  // helm rune glow when the oath burns low
  if (helmGlow > 0.05) {
    glow(ctx, 4.4, -2.4, 9 + helmGlow * 4, pal.glow, 0.35 * helmGlow);
  }
  ctx.restore();
}

function playerPose(o) {
  const t = o.t || 0;
  const s = o.state || 'idle';
  const p = clamp(o.atkP || 0, 0, 1.5);
  const runP = o.runPhase || 0;
  const breath = Math.sin(t * 2.1);
  const pose = {
    lean: 0, bodyY: 0, headTilt: 0, beard: Math.sin(t * 1.7) * 0.6 + 1.2, headUp: 0,
    hipF: 0.10, kneeF: -0.18, hipB: -0.12, kneeB: -0.14,
    shF: 0.2, elF: 0.62, shB: -0.14, elB: 0.5,
    axe: 0.86, axeScale: 1, sway: t * 1.4, lift: 2, weaponGlow: clamp(o.oath || 0, 0, 1),
    shieldRot: -0.32, breath, horn: false, spark: 0,
  };
  switch (s) {
    case 'idle': {
      pose.bodyY = breath * 0.6;
      pose.headTilt = Math.sin(t * 0.9) * 0.035;
      pose.headUp = Math.sin(t * 0.7) * 0.02;
      pose.lift = 2.4 + Math.sin(t * 1.2) * 1.6;
      pose.axe = 0.86 + Math.sin(t * 1.3) * 0.035;
      pose.shF = 0.18 + Math.sin(t * 1.2) * 0.025;
      pose.elF = 0.62;
      pose.sway = t * 1.4;
      break;
    }
    case 'walk': {
      const ph = runP;
      pose.lean = 0.07;
      pose.bodyY = -Math.abs(Math.sin(ph * 2)) * 0.7;
      pose.hipF = Math.sin(ph) * 0.52;
      pose.kneeF = -0.12 - Math.max(0, -Math.sin(ph)) * 0.62;
      pose.hipB = Math.sin(ph + Math.PI) * 0.52;
      pose.kneeB = -0.12 - Math.max(0, -Math.sin(ph + Math.PI)) * 0.62;
      pose.shF = -Math.sin(ph) * 0.24 + 0.18;
      pose.elF = 0.58;
      pose.shB = Math.sin(ph) * 0.32 + 0.04;
      pose.elB = 0.5;
      pose.axe = 0.98 + Math.sin(ph) * 0.04;
      pose.sway = t * 2.3;
      pose.lift = 3.5 + Math.sin(ph * 2) * 1.2;
      pose.headTilt = Math.sin(ph) * 0.018;
      break;
    }
    case 'run': {
      const ph = runP;
      pose.lean = 0.2;
      pose.bodyY = -Math.abs(Math.sin(ph * 2)) * 1.7;
      pose.hipF = Math.sin(ph) * 0.92;
      pose.kneeF = -0.14 - Math.max(0, -Math.sin(ph)) * 1.05;
      pose.hipB = Math.sin(ph + Math.PI) * 0.92;
      pose.kneeB = -0.14 - Math.max(0, -Math.sin(ph + Math.PI)) * 1.05;
      pose.shF = -Math.sin(ph) * 0.55 + 0.14;
      pose.elF = 0.66;
      pose.shB = Math.sin(ph) * 0.62 + 0.05;
      pose.elB = 0.58;
      pose.axe = 1.32;
      pose.sway = t * 4.2;
      pose.lift = 8 + Math.sin(ph * 2) * 2.2;
      pose.headTilt = -0.02;
      break;
    }
    case 'sprint': {
      const ph = runP;
      pose.lean = 0.36;
      pose.bodyY = -Math.abs(Math.sin(ph * 2)) * 2.6;
      pose.hipF = Math.sin(ph) * 1.12;
      pose.kneeF = -0.18 - Math.max(0, -Math.sin(ph)) * 1.32;
      pose.hipB = Math.sin(ph + Math.PI) * 1.12;
      pose.kneeB = -0.18 - Math.max(0, -Math.sin(ph + Math.PI)) * 1.32;
      pose.shF = -Math.sin(ph) * 0.86 - 0.12;
      pose.elF = 0.78;
      pose.shB = Math.sin(ph) * 0.94 + 0.05;
      pose.elB = 0.72;
      pose.axe = 1.62;
      pose.sway = t * 6;
      pose.lift = 15 + Math.sin(ph * 2) * 3;
      pose.headTilt = -0.05;
      break;
    }
    case 'jump': {
      pose.hipF = 0.72; pose.kneeF = -1.25;
      pose.hipB = -0.28; pose.kneeB = -0.72;
      pose.shF = -0.65; pose.elF = 0.95;
      pose.shB = 0.75; pose.elB = 0.55;
      pose.lean = 0.1;
      pose.axe = 1.55;
      pose.lift = 16;
      pose.headTilt = -0.05;
      break;
    }
    case 'fall': {
      pose.hipF = 0.36; pose.kneeF = -0.42;
      pose.hipB = -0.5; pose.kneeB = -0.62;
      pose.shF = -1.05; pose.elF = 0.45;
      pose.shB = 1.05; pose.elB = 0.5;
      pose.lean = -0.05;
      pose.axe = 1.05;
      pose.lift = 22;
      pose.sway = t * 5;
      break;
    }
    case 'land': {
      const k = clamp((o.landT || 0) / 0.16, 0, 1);
      pose.bodyY = 7 * k;
      pose.hipF = 0.55 * k + 0.1;
      pose.kneeF = -0.08 - 1.02 * k;
      pose.hipB = -0.42 * k - 0.1;
      pose.kneeB = -0.1 - 0.72 * k;
      pose.lean = 0.22 * k;
      pose.shF = 0.18 - 0.5 * k;
      pose.shB = 0.5 * k + 0.1;
      pose.axe = 0.95;
      pose.lift = 18 * k + 2;
      break;
    }
    case 'dash': {
      pose.lean = 0.46;
      pose.bodyY = 2;
      pose.hipF = -0.86; pose.kneeF = -0.35;
      pose.hipB = 0.86; pose.kneeB = -0.5;
      pose.shF = 1.35; pose.elF = 0.25;
      pose.shB = -1.35; pose.elB = 0.35;
      pose.axe = 1.86;
      pose.lift = 26;
      pose.sway = t * 8;
      pose.spark = 1;
      break;
    }
    case 'attack1': {
      const wind = clamp(p / 0.26, 0, 1);
      const strike = clamp((p - 0.26) / 0.36, 0, 1);
      pose.axe = p < 0.26 ? lerp(0.7, -2.25, wind) : lerp(-2.25, 0.62, strike);
      pose.shF = p < 0.26 ? lerp(0.2, -2.2, wind) : lerp(-2.2, -0.25, strike);
      pose.elF = 0.35;
      pose.lean = p < 0.26 ? lerp(0, -0.16, wind) : lerp(-0.16, 0.34, strike);
      pose.hipF = 0.26 + strike * 0.3;
      pose.kneeF = -0.2 - strike * 0.25;
      pose.hipB = -0.24 - strike * 0.12;
      pose.bodyY = p > 0.26 ? Math.sin(strike * Math.PI) * 1.4 : 0;
      pose.shB = 0.2 - strike * 0.55;
      pose.elB = 0.5;
      pose.lift = 4 + wind * 3 + strike * 4;
      break;
    }
    case 'attack2': {
      const wind = clamp(p / 0.08, 0, 1);
      const k = clamp((p - 0.08) / 0.38, 0, 1);
      pose.axe = p < 0.08 ? lerp(0.55, 1.65, wind) : lerp(1.65, -1.85, k);
      pose.shF = p < 0.08 ? lerp(0.2, 0.95, wind) : lerp(0.95, -1.75, k);
      pose.elF = 0.42;
      pose.lean = lerp(0.24, -0.06, k);
      pose.hipF = 0.3; pose.kneeF = -0.3;
      pose.hipB = -0.27; pose.kneeB = -0.2;
      pose.bodyY = -Math.sin(k * Math.PI) * 1.2;
      pose.shB = -0.3 + k * 0.55;
      pose.elB = 0.45;
      pose.lift = 4 + k * 6;
      break;
    }
    case 'attack3': {
      const wind = clamp(p / 0.3, 0, 1);
      const spin = clamp((p - 0.3) / 0.5, 0, 1);
      pose.axe = p < 0.3 ? lerp(1.0, -0.65, wind) : -0.65 + spin * TAU * 1.2;
      pose.shF = -0.35 + Math.sin(pose.axe) * 0.78;
      pose.elF = 0.25;
      pose.shB = 0.2 + Math.cos(pose.axe) * 0.42;
      pose.elB = 0.35;
      pose.lean = 0.24;
      pose.hipF = 0.4; pose.kneeF = -0.38;
      pose.hipB = -0.36; pose.kneeB = -0.3;
      pose.axeScale = 1.15;
      pose.bodyY = p > 0.3 ? -Math.abs(Math.sin(spin * Math.PI)) * 2.2 : 0;
      pose.lift = 8 + wind * 6 + spin * 8;
      pose.shieldRot = -0.32 - spin * 0.3;
      break;
    }
    case 'hurt': {
      const k = clamp(1 - (o.hurtT || 0) / 0.32, 0, 1);
      pose.lean = -0.34 * k;
      pose.headTilt = -0.22 * k;
      pose.shF = 0.85; pose.elF = 0.85;
      pose.shB = 0.9; pose.elB = 0.75;
      pose.hipF = -0.12; pose.kneeF = -0.3;
      pose.hipB = 0.28; pose.kneeB = -0.45;
      pose.axe = 1.15;
      pose.lift = 6 + 8 * k;
      pose.bodyY = 1.5 * k;
      pose.weaponGlow = 0;
      break;
    }
    case 'heal': {
      pose.bodyY = 9.5 + Math.sin(t * 3) * 0.5;
      pose.hipF = 0.78; pose.kneeF = -1.72;
      pose.hipB = -0.55; pose.kneeB = -1.45;
      pose.lean = 0.15;
      pose.shF = -1.35; pose.elF = 1.7;
      pose.shB = -0.55; pose.elB = 1.15;
      pose.axe = 1.48;
      pose.headUp = 0.16;
      pose.lift = 2;
      pose.horn = true;
      break;
    }
    case 'dead': {
      pose.lean = 0.4;
      pose.hipF = 0.35; pose.kneeF = -0.4;
      pose.hipB = -0.3; pose.kneeB = -0.5;
      pose.shF = 0.65; pose.elF = 0.5;
      pose.shB = 0.4; pose.elB = 0.4;
      pose.axe = 1.2;
      pose.lift = 10;
      break;
    }
    case 'throw': {
      const k = clamp(o.throwT ?? o.atkP ?? 0.55, 0, 1);
      const wind = clamp(k / 0.35, 0, 1);
      const rel = clamp((k - 0.35) / 0.3, 0, 1);
      pose.shB = k < 0.35 ? lerp(0.1, 2.45, wind) : lerp(2.45, 1.12, rel);
      pose.elB = k < 0.35 ? 0.55 : lerp(0.55, 0.12, rel);
      pose.shF = 0.15;
      pose.elF = 0.55;
      pose.lean = 0.06 + rel * 0.13;
      pose.axe = 0.94;
      pose.lift = 5 + rel * 5;
      break;
    }
    case 'nova': {
      const k = clamp(o.novaP ?? o.atkP ?? 0.5, 0, 1);
      const spread = clamp(k / 0.38, 0, 1);
      const settle = clamp((k - 0.55) / 0.45, 0, 1);
      pose.shF = lerp(0.2, -2.25, spread) + settle * 0.3;
      pose.elF = 0.25;
      pose.shB = lerp(-0.1, 2.15, spread) - settle * 0.25;
      pose.elB = 0.3;
      pose.lean = 0.04 - Math.sin(k * Math.PI) * 0.1;
      pose.axe = lerp(0.86, -2.35, spread);
      pose.axeScale = 1.08;
      pose.bodyY = -2.4 * Math.sin(k * Math.PI);
      pose.headUp = 0.17 * spread;
      pose.lift = 10 + spread * 12;
      pose.weaponGlow = 1;
      pose.spark = spread;
      pose.hipF = 0.24; pose.kneeF = -0.22;
      pose.hipB = -0.22; pose.kneeB = -0.2;
      break;
    }
    case 'interact': {
      pose.shF = 0.98; pose.elF = 0.52;
      pose.lean = 0.08;
      pose.headTilt = 0.05;
      pose.axe = 0.88;
      break;
    }
    default:
      break;
  }
  return pose;
}

function legJoints(hx, hy, a1, a2, L1 = 14.5, L2 = 14.5) {
  const kx = hx + Math.sin(a1) * L1;
  const ky = hy + Math.cos(a1) * L1;
  const s = a1 + a2;
  const fx = kx + Math.sin(s) * L2;
  const fy = ky + Math.cos(s) * L2;
  return { hx, hy, kx, ky, fx, fy, shin: s, thigh: a1 };
}

function armJoints(sx, sy, sh, el, l1 = 12, l2 = 11) {
  const ex = sx + Math.sin(sh) * l1;
  const ey = sy + Math.cos(sh) * l1;
  const hx = ex + Math.sin(sh + el) * l2;
  const hy = ey + Math.cos(sh + el) * l2;
  return { sx, sy, ex, ey, hx, hy };
}

function playerLeg(ctx, leg, front, pal) {
  const thighFill = lg(ctx, leg.hx, leg.hy, leg.kx, leg.ky, [[0, front ? pal.leather : '#3a2b1e'], [1, '#211811']]);
  limb(ctx, leg.hx, leg.hy, leg.kx, leg.ky, 6.4, 5.0, thighFill, EDGE);
  // trouser highlight
  ctx.strokeStyle = rgba(pal.leather, front ? 0.6 : 0.32);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(leg.hx + 2.2, leg.hy + 2);
  ctx.lineTo(leg.kx + 1.4, leg.ky - 2);
  ctx.stroke();
  // wrapped shin
  limb(ctx, leg.kx, leg.ky, leg.fx, leg.fy, 4.8, 3.5, lg(ctx, leg.kx, leg.ky, leg.fx, leg.fy, [[0, pal.leatherDark], [0.5, pal.leather], [1, pal.leatherDark]]), EDGE);
  const mx = lerp(leg.kx, leg.fx, 0.3);
  const my = lerp(leg.ky, leg.fy, 0.3);
  const nx = lerp(leg.kx, leg.fx, 0.65);
  const ny = lerp(leg.ky, leg.fy, 0.65);
  ctx.strokeStyle = 'rgba(20,14,10,0.55)';
  ctx.lineWidth = 1;
  for (const [ax, ay] of [[mx, my], [nx, ny]]) {
    ctx.beginPath();
    ctx.moveTo(ax - 4.6, ay - 1.3);
    ctx.lineTo(ax + 4.4, ay + 1.1);
    ctx.stroke();
  }
  // iron knee cop
  ctx.save();
  ctx.translate(leg.kx + 1.2, leg.ky - 0.2);
  ctx.rotate(leg.thigh * 0.5);
  ctx.beginPath();
  ctx.ellipse(0, 0, 4.6, 4, 0.2, 0, TAU);
  ctx.fillStyle = lg(ctx, -4, -4, 4, 4, [[0, pal.armorHi], [0.5, pal.armorMid], [1, pal.armorLo]]);
  ctx.fill();
  outline(ctx, EDGE, 1);
  ctx.beginPath();
  ctx.arc(0.4, -0.4, 2, 0, TAU);
  ctx.fillStyle = pal.trim;
  ctx.fill();
  ctx.restore();
  // boot
  ctx.save();
  ctx.translate(leg.fx, leg.fy);
  ctx.rotate(clamp(leg.shin * 0.5, -0.5, 0.5));
  ctx.beginPath();
  ctx.moveTo(-4.6, -6.2);
  ctx.lineTo(3.4, -6.2);
  ctx.quadraticCurveTo(8.6, -4.6, 10.4, -1.2);
  ctx.lineTo(10, 2);
  ctx.lineTo(-4.8, 2);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, -6, 2, 3, [[0, front ? pal.leather : pal.leatherDark], [1, pal.leatherDark]]);
  ctx.fill();
  outline(ctx, EDGE, 1.1);
  // fur cuff
  ctx.fillStyle = lg(ctx, 0, -8, 0, -4, [[0, pal.fur], [1, pal.furDark]]);
  ctx.beginPath();
  ctx.moveTo(-5, -6.4);
  for (let i = 0; i < 4; i++) ctx.lineTo(-4 + i * 2.2, -8 + (i % 2) * 1.2);
  ctx.lineTo(4, -6.4);
  ctx.lineTo(3, -5);
  ctx.lineTo(-4, -5);
  ctx.closePath();
  ctx.fill();
  outline(ctx, 'rgba(20,14,10,0.65)', 0.8);
  // iron toe cap + sole
  ctx.beginPath();
  ctx.moveTo(5.4, -3.4);
  ctx.quadraticCurveTo(9.6, -2.6, 10.2, 0.2);
  ctx.lineTo(5.2, 0.6);
  ctx.closePath();
  ctx.fillStyle = pal.armorMid;
  ctx.fill();
  outline(ctx, EDGE, 0.8);
  ctx.fillStyle = '#120d09';
  ctx.fillRect(-5, 1.7, 15.6, 1.8);
  ctx.strokeStyle = rgba(pal.leather, 0.5);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -4.2);
  ctx.lineTo(5.6, -3);
  ctx.stroke();
  ctx.restore();
}

function playerArm(ctx, arm, pal, back) {
  const mail = back ? '#333d47' : pal.armorMid;
  limb(ctx, arm.sx, arm.sy, arm.ex, arm.ey, 5.4, 4.6, lg(ctx, arm.sx, arm.sy, arm.ex, arm.ey, [[0, back ? pal.armorLo : pal.armorHi], [0.45, mail], [1, pal.armorLo]]), EDGE);
  // sleeve rings
  ctx.strokeStyle = 'rgba(12,16,20,0.4)';
  ctx.lineWidth = 0.9;
  for (let i = 1; i < 4; i++) {
    const k = i / 4;
    const x = lerp(arm.sx, arm.ex, k);
    const y = lerp(arm.sy, arm.ey, k);
    ctx.beginPath();
    ctx.moveTo(x - 4.2, y - 1);
    ctx.lineTo(x + 4.2, y + 0.8);
    ctx.stroke();
  }
  // leather bracer
  const bracer = lg(ctx, arm.ex, arm.ey, arm.hx, arm.hy, [[0, pal.leather], [0.55, pal.leatherDark], [1, pal.leather]]);
  limb(ctx, arm.ex, arm.ey, arm.hx, arm.hy, 4.5, 3.5, bracer, EDGE);
  // bracer band and stud
  const bx = lerp(arm.ex, arm.hx, 0.55);
  const by = lerp(arm.ey, arm.hy, 0.55);
  ctx.strokeStyle = pal.trim;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(bx - 3.4, by - 1.1);
  ctx.lineTo(bx + 3.4, by + 0.9);
  ctx.stroke();
  ctx.fillStyle = pal.trimHi;
  ctx.beginPath();
  ctx.arc(bx + 0.5, by + 0.2, 1, 0, TAU);
  ctx.fill();
  // glove
  ctx.beginPath();
  ctx.arc(arm.hx, arm.hy, 3.6, 0, TAU);
  ctx.fillStyle = back ? pal.leatherDark : pal.leather;
  ctx.fill();
  outline(ctx, EDGE, 1.1);
  ctx.strokeStyle = 'rgba(20,14,10,0.6)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(arm.hx, arm.hy, 2.2, 0.4, 2.6);
  ctx.stroke();
}

function playerTorso(ctx, pal, pose, t) {
  // silhouette of the torso under the armour
  const torso = () => {
    ctx.beginPath();
    ctx.moveTo(-8.4, -54.5);
    ctx.quadraticCurveTo(0, -57, 8.6, -54.5);
    ctx.quadraticCurveTo(10.6, -45, 9.2, -35);
    ctx.lineTo(7.4, -29);
    ctx.lineTo(-7, -29);
    ctx.lineTo(-9.4, -36);
    ctx.quadraticCurveTo(-10.4, -45, -8.4, -54.5);
    ctx.closePath();
  };
  torso();
  ctx.fillStyle = lg(ctx, -9, -55, 10, -29, [[0, pal.armorHi], [0.28, pal.armorMid], [0.72, pal.armorLo], [1, '#14191f']]);
  ctx.fill();
  // chainmail rows, clipped to the torso
  ctx.save();
  torso();
  ctx.clip();
  ctx.strokeStyle = rgba(pal.armorHi, 0.28);
  ctx.lineWidth = 0.8;
  for (let row = 0; row < 8; row++) {
    const y = -52 + row * 3.1;
    for (let i = 0; i < 7; i++) {
      const x = -9.8 + i * 3.1 + (row % 2 ? 1.5 : 0);
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
  }
  ctx.restore();
  torso();
  outline(ctx, EDGE, 1.4);
  // hanging tabard strips under the belt
  const sw = Math.sin(pose.sway) * 1.3;
  for (let i = 0; i < 3; i++) {
    const x0 = -6.6 + i * 4.6;
    const len = 15 + (i === 1 ? 4 : 0) + (i === 0 ? 2 : 0);
    ctx.beginPath();
    ctx.moveTo(x0, -30);
    ctx.lineTo(x0 + 4.2, -30);
    ctx.lineTo(x0 + 4.6 + sw * (0.5 + i * 0.3), -30 + len);
    ctx.lineTo(x0 + 2.2 + sw * (0.4 + i * 0.3), -30 + len + 2.4);
    ctx.lineTo(x0 - 0.2 + sw * (0.4 + i * 0.3), -30 + len);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, x0, -30, x0 + 4, -14, [[0, pal.tabard], [1, pal.tabardDark]]);
    ctx.fill();
    outline(ctx, EDGE, 1);
    ctx.strokeStyle = rgba(pal.trim, 0.8);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x0 + 2.1, -29);
    ctx.lineTo(x0 + 2.4 + sw * (0.45 + i * 0.3), -30 + len - 2);
    ctx.stroke();
  }
  // leather cuirass plate across chest and flank
  ctx.beginPath();
  ctx.moveTo(-2.2, -53.5);
  ctx.quadraticCurveTo(4.4, -52, 9.4, -52.6);
  ctx.quadraticCurveTo(10.8, -43, 9.2, -34.5);
  ctx.lineTo(4.2, -31.2);
  ctx.lineTo(-3.6, -33.8);
  ctx.quadraticCurveTo(-5.4, -43, -2.2, -53.5);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -4, -53, 10, -32, [[0, pal.leather], [0.5, '#5a3c22'], [1, pal.leatherDark]]);
  ctx.fill();
  outline(ctx, EDGE, 1.25);
  // cuirass tooling + stitches
  ctx.strokeStyle = rgba(pal.trim, 0.65);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(1.2, -51.4);
  ctx.quadraticCurveTo(3.2, -43, 2.2, -34.6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(24,14,8,0.65)';
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 4; i++) {
    const yy = -48 + i * 4;
    ctx.beginPath();
    ctx.moveTo(5.6, yy);
    ctx.lineTo(8.2, yy + 0.5);
    ctx.stroke();
  }
  // leather lames along the flank
  ctx.strokeStyle = 'rgba(20,13,8,0.6)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 3; i++) {
    const yy = -49 + i * 5;
    ctx.beginPath();
    ctx.moveTo(-6.2, yy);
    ctx.quadraticCurveTo(-3, yy + 1, -2.6, yy + 4.6);
    ctx.stroke();
  }
  // cross strap with gold buckle
  ctx.strokeStyle = pal.leatherDark;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-7.6, -50.4);
  ctx.lineTo(7.8, -37.4);
  ctx.stroke();
  ctx.strokeStyle = rgba(pal.trim, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-7.2, -50.2);
  ctx.lineTo(8, -37.2);
  ctx.stroke();
  ctx.save();
  ctx.translate(2.6, -44.5);
  ctx.rotate(-0.72);
  ctx.fillStyle = pal.trim;
  ctx.fillRect(-2.4, -2.2, 4.8, 4.4);
  outline(ctx, '#2a1d0c', 0.8);
  ctx.fillStyle = pal.leatherDark;
  ctx.fillRect(-1, -1.2, 2, 2.4);
  ctx.restore();
  // heavy belt + buckle
  ctx.beginPath();
  ctx.moveTo(-8.8, -32.6);
  ctx.quadraticCurveTo(0, -30.6, 9.4, -32.6);
  ctx.lineTo(9.4, -27.8);
  ctx.quadraticCurveTo(0, -25.8, -8.8, -27.8);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, -33, 0, -26, [[0, pal.leather], [0.5, '#4a301b'], [1, pal.leatherDark]]);
  ctx.fill();
  outline(ctx, EDGE, 1.2);
  for (const sx of [-5.8, -2.2, 5.6, 7.8]) {
    ctx.beginPath();
    ctx.arc(sx, -30, 0.9, 0, TAU);
    ctx.fillStyle = pal.trim;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-1.4, -34);
  ctx.lineTo(4, -34);
  ctx.lineTo(4.4, -27);
  ctx.lineTo(-1.8, -27);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -1, -34, 4, -27, [[0, pal.trimHi], [0.5, pal.trim], [1, '#7a5a25']]);
  ctx.fill();
  outline(ctx, EDGE, 1.1);
  ctx.fillStyle = rgba(pal.armorLo, 0.9);
  ctx.beginPath();
  ctx.moveTo(0.2, -32);
  ctx.lineTo(2.6, -32);
  ctx.lineTo(2.8, -29);
  ctx.lineTo(0.2, -29);
  ctx.closePath();
  ctx.fill();
  // tassets on the hip
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 8.6, -29.4);
    ctx.lineTo(side * 11.4, -28.8);
    ctx.lineTo(side * 11.8, -21.2);
    ctx.lineTo(side * 7.8, -20.2);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -29, 0, -20, [[0, pal.leather], [1, pal.leatherDark]]);
    ctx.fill();
    outline(ctx, EDGE, 1);
  }
  // front rim light
  ctx.strokeStyle = rgba(pal.armorHi, 0.5);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(8.2, -52.2);
  ctx.quadraticCurveTo(10.6, -44, 8.8, -35);
  ctx.stroke();
}

function playerPauldron(ctx, pal) {
  // lower lame
  ctx.beginPath();
  ctx.moveTo(1.5, -47.6);
  ctx.quadraticCurveTo(10.4, -49.6, 12.8, -43.2);
  ctx.quadraticCurveTo(9.4, -39.4, 3, -41.2);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 2, -48, 12, -41, [[0, pal.armorMid], [1, pal.armorLo]]);
  ctx.fill();
  outline(ctx, EDGE, 1.15);
  ctx.strokeStyle = rgba(pal.trim, 0.7);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(2.6, -46.6);
  ctx.quadraticCurveTo(9.6, -47.6, 11.8, -43.6);
  ctx.stroke();
  // upper plate
  ctx.beginPath();
  ctx.moveTo(-0.6, -56);
  ctx.quadraticCurveTo(7.4, -59.2, 13.4, -52.8);
  ctx.quadraticCurveTo(13.8, -47.2, 9.6, -45.2);
  ctx.quadraticCurveTo(4.2, -43.8, 0.2, -47.4);
  ctx.quadraticCurveTo(-1.6, -51.4, -0.6, -56);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, -58, 12, -46, [[0, pal.armorHi], [0.4, pal.armorMid], [1, pal.armorLo]]);
  ctx.fill();
  outline(ctx, EDGE, 1.3);
  // highlight sweep
  ctx.strokeStyle = rgba(pal.armorHi, 0.85);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(1.4, -55.4);
  ctx.quadraticCurveTo(6.6, -57, 10.8, -53.8);
  ctx.stroke();
  // gold knotwork + rivets
  ctx.strokeStyle = rgba(pal.trim, 0.9);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(1.8, -49.4);
  ctx.quadraticCurveTo(6.4, -47.6, 11.2, -50.2);
  ctx.moveTo(5, -53.8);
  ctx.lineTo(7.6, -49.4);
  ctx.lineTo(5.2, -47.2);
  ctx.stroke();
  for (const [rx, ry] of [[3.2, -52.4], [9.8, -52.6], [9.2, -46.8]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 0.95, 0, TAU);
    ctx.fillStyle = pal.trimHi;
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,20,10,0.7)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
}

export function drawViking(ctx, o) {
  const look = o.look || {};
  const pal = PLAYER_SKINS[look.skin] || PLAYER_SKINS.default;
  const axeStyle = AXE_STYLES[look.axe] ? look.axe : 'steel';
  const pose = playerPose(o);
  const facing = o.facing || 1;
  const state = o.state || 'idle';
  const t = o.t || 0;
  const S = 1.3;
  const hipY = -29;
  const legF = legJoints(3.8, hipY, pose.hipF, pose.kneeF);
  const legB = legJoints(-4.2, hipY, pose.hipB, pose.kneeB);
  const plant = ['idle', 'walk', 'run', 'sprint', 'attack1', 'attack2', 'attack3', 'interact', 'throw'].includes(state);
  const footShift = plant ? -Math.max(legF.fy, legB.fy) : 0;
  const shoulderY = -52.5;
  const armF = armJoints(5.2, shoulderY + 1.2, pose.shF, pose.elF);
  const armB = armJoints(-4.8, shoulderY + 1.2, pose.shB, pose.elB);
  const helmGlow = clamp(pose.weaponGlow + (look.axe && look.axe !== 'steel' ? 0.3 : 0), 0, 1);

  ctx.save();
  ctx.translate(o.x, o.y + (pose.bodyY + footShift) * S);
  if (o.deathT) {
    const k = clamp(o.deathT / 0.9, 0, 1);
    ctx.translate(0, k * 12 * S);
    ctx.rotate(-facing * k * 1.25);
  }
  ctx.scale(facing * S, S);
  // lean around the hips, not the feet
  ctx.translate(0, hipY);
  ctx.rotate(pose.lean * 0.55);
  ctx.translate(0, -hipY);
  if (o.flash > 0) ctx.filter = `brightness(${1 + o.flash * 1.5}) saturate(${1 - o.flash * 0.35})`;

  // speed streaks behind a dash
  if (state === 'dash') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const yy = -58 + i * 17;
      const len = 26 + hash(i * 3.1 + Math.floor(t * 30)) * 26;
      ctx.strokeStyle = rgba(pal.glow, 0.28 - i * 0.04);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-14, yy);
      ctx.lineTo(-14 - len, yy + 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // cloth, shield, far arm and legs
  playerCloak(ctx, pose, pal, state);
  playerShield(ctx, -10.5, -39, pose.shieldRot, pal);
  playerArm(ctx, armB, pal, true);
  playerLeg(ctx, legB, false, pal);
  playerLeg(ctx, legF, true, pal);

  // body
  playerTorso(ctx, pal, pose, t);
  playerFur(ctx, pal);
  playerPauldron(ctx, pal);
  playerHead(ctx, 2.4, -64.4, pose.headTilt, pose.beard, pal, t, helmGlow, pose.headUp);

  // mead horn while healing
  if (pose.horn) {
    const hk = 0.5 + 0.5 * Math.sin(t * 5);
    ctx.save();
    ctx.translate(7.2, -57.4);
    ctx.rotate(-0.62 - 0.08 * Math.sin(t * 3));
    ctx.beginPath();
    ctx.moveTo(-2, 2.6);
    ctx.quadraticCurveTo(5.6, 0.2, 10.4, -7.4);
    ctx.quadraticCurveTo(9.4, 0.6, 2.8, 6.2);
    ctx.quadraticCurveTo(0.4, 7.2, -2, 2.6);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, -2, 3, 10, -6, [[0, '#d8c8a4'], [0.5, '#f0e4c4'], [1, '#9c8762']]);
    ctx.fill();
    outline(ctx, '#2a1d12', 1);
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1.4, 1.4);
    ctx.lineTo(5.4, 2.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(9, -6.4);
    ctx.quadraticCurveTo(8.2, -2.4, 5.6, -0.4);
    ctx.quadraticCurveTo(7.4, -3, 7.4, -6.8);
    ctx.closePath();
    ctx.fillStyle = rgba('#ffd27a', 0.75 + hk * 0.2);
    ctx.fill();
    glow(ctx, 8.6, -3.2, 11, '#ffcf7a', 0.35 + hk * 0.15);
    ctx.restore();
  }

  // front arm, axe, and the hand wrapped back over the haft
  playerArm(ctx, armF, pal, false);
  const glowAmt = clamp(pose.weaponGlow * 0.85 + (axeStyle === 'rune' ? 0.35 : axeStyle === 'gilded' ? 0.3 : 0), 0, 1.2);
  playerAxe(ctx, armF.hx, armF.hy, pose.axe, pose.axeScale * (axeStyle === 'gilded' ? 1.05 : 1), axeStyle, glowAmt, pal);
  ctx.beginPath();
  ctx.arc(armF.hx, armF.hy, 3.5, 0, TAU);
  ctx.fillStyle = pal.leather;
  ctx.fill();
  outline(ctx, EDGE, 1.05);
  ctx.strokeStyle = 'rgba(20,14,10,0.65)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.arc(armF.hx + 0.4, armF.hy + 0.4, 2.1, -0.6, 2.4);
  ctx.stroke();

  // rune halo while casting Rune Nova
  if (state === 'nova' && pose.spark > 0.02) {
    const k = pose.spark;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(0, -34);
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = rgba(pal.glow, 0.65 * k);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 28 + k * 14, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = rgba(pal.trimHi, 0.7 * k);
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (22 + k * 12), Math.sin(a) * (22 + k * 12));
      ctx.lineTo(Math.cos(a) * (29 + k * 15), Math.sin(a) * (29 + k * 15));
      ctx.stroke();
    }
    glow(ctx, 0, 0, 44, pal.glow, 0.3 * k);
    ctx.restore();
  }

  // subtle body rim light
  ctx.strokeStyle = rgba(pal.armorHi, 0.35 + helmGlow * 0.2);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(9.6, -52.4);
  ctx.quadraticCurveTo(11.2, -44, 9.4, -35.4);
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ draugr

export function drawDraugr(ctx, o) {
  const t = o.t || 0;
  const walk = o.walkPhase || 0;
  const flash = o.flash || 0;
  const state = o.state || 'idle';
  const p = clamp(o.atkP || 0, 0, 1);
  const wind = state === 'windup';
  const attacking = state === 'attack';
  const moving = state === 'chase' || state === 'idle' || state === 'alert';
  const S = 1.06;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale((o.facing || -1) * S, S);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.7}) saturate(${1 - flash * 0.3})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.85, 0, 1);
    ctx.globalAlpha = 1 - k * 0.8;
    ctx.translate(-k * 8, k * 4);
    ctx.rotate(-k * 0.6);
  }
  const eye = wind ? 1 : 0.55 + Math.sin(t * 3.1) * 0.14;
  const lean = wind ? -0.15 : attacking ? 0.16 + p * 0.2 : 0.13 + Math.sin(t * 1.5) * 0.015;
  const bob = moving ? -Math.abs(Math.sin(walk * 1.1)) * 1.1 : Math.sin(t * 1.6) * 0.4;

  // ragged cloak streaming behind
  for (let i = 0; i < 3; i++) {
    const sw = Math.sin(t * 2.2 + i * 1.4 + walk * 0.4) * 2.4;
    ctx.beginPath();
    ctx.moveTo(-4 - i, -40 + i * 3);
    ctx.quadraticCurveTo(-14 - i * 3, -34 + i * 3 + sw, -22 - i * 4 + sw, -16 + i * 4);
    ctx.quadraticCurveTo(-16 - i * 3, -14 + i * 4, -13 - i * 2, -22 + i * 3);
    ctx.quadraticCurveTo(-9 - i, -26 + i * 2, -4 - i, -34 + i * 2);
    ctx.closePath();
    ctx.fillStyle = i === 1 ? '#3c332a' : '#28221d';
    ctx.fill();
    outline(ctx, 'rgba(8,7,6,0.85)', 1);
  }

  // cracked round shield on the back
  ctx.save();
  ctx.translate(-8.5, -31 + bob);
  ctx.rotate(-0.42);
  ctx.beginPath();
  ctx.ellipse(0, 0, 11.4, 13.4, 0, 0, TAU);
  ctx.fillStyle = lg(ctx, -11, -13, 11, 13, [[0, '#6b5740'], [0.5, '#3f3528'], [1, '#1a1611']]);
  ctx.fill();
  ctx.strokeStyle = lg(ctx, -11, -13, 11, 13, [[0, '#9a9482'], [0.5, '#56544a'], [1, '#22221d']]);
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,60,40,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-7, -6);
  ctx.lineTo(6, 6);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.8, 4.4, 0, 0, TAU);
  ctx.fillStyle = '#77705f';
  ctx.fill();
  outline(ctx, '#15140f', 1);
  ctx.restore();

  // back arm
  const armSw = wind ? -2.2 : attacking ? -1.6 + p * 2.2 : 0.55 + Math.sin(walk) * 0.18;
  const backArm = armJoints(-3.5, -38.5 + bob, 0.7 + Math.sin(walk) * 0.2, 0.5, 9, 8.5);
  limb(ctx, backArm.sx, backArm.sy, backArm.ex, backArm.ey, 4.4, 3.6, '#3a3c35', EDGE);
  limb(ctx, backArm.ex, backArm.ey, backArm.hx, backArm.hy, 3.6, 2.9, '#4a473c', EDGE);

  // legs
  const hipY = -23;
  const hipF = legJoints(3, hipY, moving ? Math.sin(walk * 1.1) * 0.48 : 0.08, -0.14 - (moving ? Math.max(0, -Math.sin(walk * 1.1)) * 0.55 : 0.05), 12, 12);
  const hipB = legJoints(-3.2, hipY, moving ? Math.sin(walk * 1.1 + Math.PI) * 0.48 : -0.12, -0.14 - (moving ? Math.max(0, -Math.sin(walk * 1.1 + Math.PI)) * 0.55 : 0.05), 12, 12);
  const shift = -Math.max(hipF.fy, hipB.fy);
  ctx.save();
  ctx.translate(0, shift);
  const drawLeg = (leg, front) => {
    limb(ctx, leg.hx, leg.hy, leg.kx, leg.ky, 5.4, 4.2, front ? '#4d4d42' : '#36362e', EDGE);
    // chain skirt edge
    ctx.beginPath();
    ctx.moveTo(leg.hx - 5, leg.hy + 4);
    ctx.lineTo(leg.hx + 5, leg.hy + 4);
    ctx.lineTo(leg.kx + 3.6, leg.ky - 2);
    ctx.lineTo(leg.kx - 3.6, leg.ky - 2);
    ctx.closePath();
    ctx.fillStyle = front ? '#5d5c4e' : '#44443a';
    ctx.fill();
    outline(ctx, '#12120e', 1);
    limb(ctx, leg.kx, leg.ky, leg.fx, leg.fy, 4.2, 3.1, lg(ctx, leg.kx, leg.ky, leg.fx, leg.fy, [[0, front ? '#7c7a6c' : '#5c5a50'], [0.5, front ? '#54544a' : '#3e3e36'], [1, '#24241f']]), EDGE);
    // binding wraps
    ctx.strokeStyle = 'rgba(18,16,12,0.6)';
    ctx.lineWidth = 0.9;
    for (const k of [0.35, 0.65]) {
      const wx = lerp(leg.kx, leg.fx, k);
      const wy = lerp(leg.ky, leg.fy, k);
      ctx.beginPath();
      ctx.moveTo(wx - 3.8, wy - 1);
      ctx.lineTo(wx + 3.8, wy + 1);
      ctx.stroke();
    }
    // rusted sabaton
    ctx.save();
    ctx.translate(leg.fx, leg.fy);
    ctx.rotate(clamp(leg.shin * 0.5, -0.45, 0.45));
    ctx.beginPath();
    ctx.moveTo(-4.2, -4.4);
    ctx.lineTo(3, -4.4);
    ctx.quadraticCurveTo(7.8, -2.8, 9.2, -0.4);
    ctx.lineTo(8.8, 2);
    ctx.lineTo(-4.4, 2);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -4, 4, 2, [[0, '#7b7566'], [1, '#2e2b25']]);
    ctx.fill();
    outline(ctx, EDGE, 1);
    ctx.fillStyle = 'rgba(130,74,40,0.55)';
    ctx.fillRect(2.2, -2.4, 4, 1.1);
    ctx.restore();
  };
  drawLeg(hipB, false);
  drawLeg(hipF, true);
  ctx.restore();

  // torso
  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(lean * 0.5);
  ctx.beginPath();
  ctx.moveTo(-7, -42);
  ctx.quadraticCurveTo(0, -45, 7.4, -42);
  ctx.quadraticCurveTo(9.2, -35, 7.8, -27);
  ctx.lineTo(-7.2, -27);
  ctx.quadraticCurveTo(-8.8, -35, -7, -42);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -8, -44, 8, -27, [[0, '#77746a'], [0.4, '#4c4b41'], [1, '#1f1f1a']]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(170,166,146,0.28)';
  ctx.lineWidth = 0.8;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(-8 + i * 3 + (row % 2 ? 1.5 : 0), -40 + row * 3, 1.4, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
  }
  ctx.restore();
  outline(ctx, '#100f0c', 1.3);
  // ribs showing through torn mail
  ctx.strokeStyle = 'rgba(16,14,11,0.7)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-2, -37 + i * 3.4);
    ctx.quadraticCurveTo(1.4, -35.8 + i * 3.4, 4.6, -37 + i * 3.4);
    ctx.stroke();
  }
  // tattered tabard
  for (let i = 0; i < 3; i++) {
    const x0 = -5.6 + i * 4;
    ctx.beginPath();
    ctx.moveTo(x0, -29);
    ctx.lineTo(x0 + 3.6, -29);
    ctx.lineTo(x0 + 3.8 + Math.sin(t * 2 + i) * 0.8, -17 - (i === 1 ? 3 : 0));
    ctx.lineTo(x0 + 1.8, -19);
    ctx.lineTo(x0 + 0.2, -16 - (i % 2 ? 2 : 0));
    ctx.closePath();
    ctx.fillStyle = i === 1 ? '#5a2c24' : '#3f201c';
    ctx.fill();
    outline(ctx, '#120b0a', 0.9);
  }
  // belt
  ctx.fillStyle = '#2c2016';
  ctx.fillRect(-7.6, -29.5, 15.4, 3.4);
  ctx.strokeStyle = '#0e0a07';
  ctx.lineWidth = 0.9;
  ctx.strokeRect(-7.6, -29.5, 15.4, 3.4);
  ctx.fillStyle = '#8d7f5f';
  ctx.fillRect(0.2, -29.8, 3, 4);
  ctx.strokeRect(0.2, -29.8, 3, 4);
  ctx.restore();

  // front pauldron with spikes
  ctx.save();
  ctx.translate(0, bob);
  ctx.rotate(lean * 0.5);
  ctx.beginPath();
  ctx.moveTo(1.6, -43.8);
  ctx.quadraticCurveTo(8.6, -45.6, 11.6, -39.6);
  ctx.quadraticCurveTo(9.8, -35.6, 3.4, -36.4);
  ctx.quadraticCurveTo(0.4, -39.4, 1.6, -43.8);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 2, -45, 11, -36, [[0, '#9a9380'], [0.45, '#5d594d'], [1, '#26241e']]);
  ctx.fill();
  outline(ctx, '#0e0d0a', 1.2);
  ctx.beginPath();
  ctx.moveTo(4, -44);
  ctx.lineTo(6, -51);
  ctx.lineTo(8.6, -44.2);
  ctx.closePath();
  ctx.fillStyle = '#6e6a5a';
  ctx.fill();
  outline(ctx, '#0e0d0a', 1);
  ctx.beginPath();
  ctx.moveTo(8.4, -43.4);
  ctx.lineTo(13.4, -48);
  ctx.lineTo(11, -40.4);
  ctx.closePath();
  ctx.fillStyle = '#555245';
  ctx.fill();
  outline(ctx, '#0e0d0a', 1);
  ctx.restore();

  // arm holding the axe
  const armF = armJoints(4.4, -38.2 + bob, armSw, wind ? 0.5 : attacking ? 0.35 : 0.42, 9, 8.5);
  // axe
  const axeAng = wind ? -1.95 : attacking ? -1.8 + p * 3.0 : 1.12 + Math.sin(walk) * 0.07;
  ctx.save();
  ctx.translate(armF.hx, armF.hy);
  ctx.rotate(axeAng);
  ctx.fillStyle = lg(ctx, -1.8, 0, 1.8, 0, [[0, '#2a1e13'], [0.5, '#6e563a'], [1, '#2a1e13']]);
  ctx.fillRect(-1.8, -27, 3.6, 34);
  ctx.strokeStyle = '#0f0b07';
  ctx.lineWidth = 0.9;
  ctx.strokeRect(-1.8, -27, 3.6, 34);
  ctx.beginPath();
  ctx.moveTo(1.4, -27);
  ctx.quadraticCurveTo(12, -29, 16.4, -21);
  ctx.quadraticCurveTo(15.6, -14, 9.2, -11);
  ctx.quadraticCurveTo(8.6, -17, 1.2, -19.4);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, -28, 15, -12, [[0, '#b9b09a'], [0.45, '#7d7462'], [1, '#3c362c']]);
  ctx.fill();
  outline(ctx, '#0c0b08', 1.1);
  ctx.strokeStyle = 'rgba(156,88,44,0.7)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(3, -20);
  ctx.quadraticCurveTo(8, -17, 11, -15);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,210,0.4)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(2.4, -26.2);
  ctx.quadraticCurveTo(12, -27.6, 15.4, -20.8);
  ctx.stroke();
  ctx.restore();
  limb(ctx, armF.sx, armF.sy, armF.ex, armF.ey, 4.6, 3.8, lg(ctx, armF.sx, armF.sy, armF.ex, armF.ey, [[0, '#8e8a7a'], [1, '#4a483d']]), EDGE);
  limb(ctx, armF.ex, armF.ey, armF.hx, armF.hy, 3.8, 3.0, '#5a574b', EDGE);
  ctx.beginPath();
  ctx.arc(armF.hx, armF.hy, 3.1, 0, TAU);
  ctx.fillStyle = '#8d8874';
  ctx.fill();
  outline(ctx, EDGE, 1);

  // head: rusted horned helm, jaw and burning eyes
  ctx.save();
  ctx.translate(2.2, -46.4 + bob);
  ctx.rotate((wind ? 0.12 : attacking ? 0.1 + p * 0.14 : 0.05) + Math.sin(t * 1.4) * 0.02);
  // skull / jaw
  ctx.beginPath();
  ctx.moveTo(-5.6, -2);
  ctx.quadraticCurveTo(0, -5, 5.6, -2.6);
  ctx.quadraticCurveTo(6.6, 2, 4.6, 5.4);
  ctx.lineTo(3.2, 7.4);
  ctx.lineTo(1.8, 5.2);
  ctx.lineTo(0.2, 7.6);
  ctx.lineTo(-1.4, 5);
  ctx.lineTo(-3.4, 6.4);
  ctx.quadraticCurveTo(-6.4, 2.4, -5.6, -2);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -5, -4, 5, 8, [[0, '#d6cdb4'], [0.55, '#9d947c'], [1, '#4e493d']]);
  ctx.fill();
  outline(ctx, '#15130f', 1.1);
  // teeth
  ctx.fillStyle = '#e9e1cb';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-3.4 + i * 2.2, 5.2);
    ctx.lineTo(-2.7 + i * 2.2, 7.8);
    ctx.lineTo(-1.8 + i * 2.2, 5.4);
    ctx.closePath();
    ctx.fill();
  }
  // rusted helm dome + nasal
  ctx.beginPath();
  ctx.moveTo(-8.2, -3.4);
  ctx.quadraticCurveTo(-9.4, -13.4, 0, -14.4);
  ctx.quadraticCurveTo(9, -13.4, 8.8, -3.6);
  ctx.quadraticCurveTo(3.6, -7.4, -8.2, -3.4);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -8, -14, 8, -3, [[0, '#b4ac96'], [0.4, '#716c5d'], [0.82, '#3b3830'], [1, '#1a1814']]);
  ctx.fill();
  outline(ctx, '#0d0c09', 1.25);
  ctx.fillStyle = 'rgba(140,76,38,0.5)';
  ctx.beginPath();
  ctx.moveTo(-5, -10);
  ctx.lineTo(-1, -12.6);
  ctx.lineTo(1.4, -9.6);
  ctx.lineTo(-2.6, -7.4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(3.2, -8);
  ctx.lineTo(5.6, -14);
  ctx.lineTo(1.6, -11.2);
  ctx.lineTo(3.4, -1.2);
  ctx.closePath();
  ctx.fillStyle = '#565246';
  ctx.fill();
  outline(ctx, '#0d0c09', 0.9);
  // curved horns
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 5.4 - 0.2, -11.4);
    ctx.quadraticCurveTo(side * 11.4, -16.4, side * 8.2, -22.8);
    ctx.quadraticCurveTo(side * 9.4, -15.8, side * 7.4, -9.8);
    ctx.closePath();
    ctx.fillStyle = side < 0 ? '#5e5848' : '#8a816a';
    ctx.fill();
    outline(ctx, '#0d0c09', 1);
    ctx.strokeStyle = 'rgba(220,204,160,0.4)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(side * 5.8 - 0.2, -12.6);
    ctx.quadraticCurveTo(side * 9.4, -16, side * 8.4, -20.6);
    ctx.stroke();
  }
  // burning eye sockets
  for (const side of [-1, 1]) {
    const ex = side * 2.7 + 0.8;
    ctx.beginPath();
    ctx.ellipse(ex, -3.2, 2.2, 1.7, side * 0.16, 0, TAU);
    ctx.fillStyle = '#0a1014';
    ctx.fill();
    glow(ctx, ex, -3.2, 5 + eye * 5, '#7fe8ff', 0.35 + eye * 0.45);
    ctx.beginPath();
    ctx.ellipse(ex, -3.2, 1.35, 0.95, side * 0.12, 0, TAU);
    ctx.fillStyle = rgba('#c8f8ff', 0.7 + eye * 0.3);
    ctx.fill();
  }
  // brow shadow
  ctx.strokeStyle = 'rgba(8,8,6,0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-5.4, -5.8);
  ctx.lineTo(-1, -4.4);
  ctx.moveTo(2.6, -4.4);
  ctx.lineTo(6.6, -5.8);
  ctx.stroke();
  ctx.restore();

  // drifting grave motes on death
  if (o.deathT) {
    const k = clamp(o.deathT / 0.85, 0, 1);
    for (let i = 0; i < 7; i++) {
      const a = hash(i * 3.3) * TAU;
      const r = k * (10 + hash(i * 7.1) * 24);
      glow(ctx, Math.cos(a) * r, -30 - k * 20 + Math.sin(a) * r * 0.5, 4, '#7fe8ff', (1 - k) * 0.5);
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ hrimwulf

export function drawWolf(ctx, o) {
  const t = o.t || 0;
  const gait = o.walkPhase || 0;
  const flash = o.flash || 0;
  const state = o.state || 'idle';
  const wind = state === 'windup';
  const lunge = state === 'lunge';
  const S = 1.06;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale((o.facing || -1) * S, S);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.7}) saturate(${1 - flash * 0.3})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.8, 0, 1);
    ctx.globalAlpha = 1 - k * 0.9;
    ctx.translate(0, k * 6);
    ctx.rotate(k * 0.85);
  }
  const crouch = wind ? 5.5 : state === 'recover' ? 2 : 0;
  const stretch = lunge ? -3 : 0;
  const bob = (state === 'chase' || state === 'idle' || state === 'alert')
    ? Math.sin(gait * 2) * 1.5 : Math.sin(t * 2.4) * 0.6;
  const cy = -23 + crouch + bob + stretch;
  const moving = state === 'chase' || state === 'idle' || state === 'alert';
  const amp = moving ? 1 : 0.25;

  // frost tail, bushy and carried low
  const tailSw = Math.sin(t * 2.2 + gait * 0.6) * 4;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-19, cy - 3);
  ctx.quadraticCurveTo(-30, cy - 10 + tailSw * 0.4, -41, cy - 2 + tailSw);
  ctx.quadraticCurveTo(-38, cy + 5 + tailSw, -32, cy + 4 + tailSw * 0.7);
  ctx.quadraticCurveTo(-25, cy + 7, -18, cy + 4);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -20, cy - 6, -40, cy + 5, [[0, '#5b7481'], [0.55, '#40565f'], [1, '#23333a']]);
  ctx.fill();
  outline(ctx, '#101a1f', 1.2);
  // tail fur streaks
  ctx.strokeStyle = 'rgba(190,220,232,0.4)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-22, cy - 2);
  ctx.quadraticCurveTo(-31, cy - 6 + tailSw * 0.4, -38, cy - 1 + tailSw * 0.9);
  ctx.stroke();
  ctx.restore();

  // far-side legs
  const drawLeg = (baseX, front, far, phaseOff) => {
    let ph = gait + phaseOff;
    let fxp;
    let fyp;
    let lift = 0;
    if (lunge) {
      fxp = baseX + (front ? 12 : -12);
      fyp = front ? -16 : -4;
    } else if (wind) {
      fxp = baseX + (front ? -3 : 5);
      fyp = 0;
      lift = front ? 0 : crouch;
    } else {
      const sw = moving ? Math.sin(ph) * 8 * amp : Math.sin(t * 1.6 + phaseOff) * 0.8;
      lift = moving ? Math.max(0, Math.sin(ph + 0.4)) * 4.4 * amp : 0;
      fxp = baseX + sw;
      fyp = -lift;
    }
    const hipX = baseX;
    const hipY = cy + 6;
    const kneeX = lerp(hipX, fxp, 0.5) + (front ? 4.5 : -5.5);
    const kneeY = lerp(hipY, fyp, 0.5) - 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0e171c';
    ctx.lineWidth = far ? 6 : 6.7;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(fxp, fyp - 2.2);
    ctx.stroke();
    ctx.strokeStyle = far ? '#34474f' : '#54707c';
    ctx.lineWidth = far ? 4.1 : 4.6;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(fxp, fyp - 2.2);
    ctx.stroke();
    // paw
    ctx.beginPath();
    ctx.ellipse(fxp + 1.6, fyp - 2.2, 5.2, 2.9, front ? 0.05 : -0.05, 0, TAU);
    ctx.fillStyle = far ? '#2f4148' : '#48606b';
    ctx.fill();
    outline(ctx, '#0e171c', 1.1);
    // claws
    ctx.strokeStyle = '#dfeef4';
    ctx.lineWidth = 1.1;
    for (let c = 0; c < 3; c++) {
      ctx.beginPath();
      ctx.moveTo(fxp + 4 + c * 1.2, fyp - 2.2);
      ctx.lineTo(fxp + 6.4 + c * 1.2, fyp - 0.4);
      ctx.stroke();
    }
  };
  drawLeg(-15, false, true, Math.PI + 0.35);
  drawLeg(12, true, true, 0.35);

  // body
  ctx.save();
  ctx.translate(0, cy);
  // hunched torso, deep chest and lean waist
  ctx.beginPath();
  ctx.moveTo(-21, -2);
  ctx.quadraticCurveTo(-27, -12, -14, -13);
  ctx.quadraticCurveTo(-3, -17, 6, -15);
  ctx.quadraticCurveTo(17, -16, 23, -8);
  ctx.quadraticCurveTo(25, 0, 19, 5);
  ctx.quadraticCurveTo(10, 10, -2, 9);
  ctx.quadraticCurveTo(-16, 9, -21, -2);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, -17, 0, 10, [[0, '#8ea6b2'], [0.32, '#5f7b88'], [0.72, '#3a515c'], [1, '#1b2930']]);
  ctx.fill();
  outline(ctx, '#0e171c', 1.35);
  // pale underbelly fur
  ctx.beginPath();
  ctx.moveTo(-12, 6.4);
  ctx.quadraticCurveTo(2, 11.4, 17, 4.4);
  ctx.quadraticCurveTo(6, 5.4, -4, 4.4);
  ctx.closePath();
  ctx.fillStyle = 'rgba(188,214,224,0.55)';
  ctx.fill();
  // fur streaks along the flank
  ctx.strokeStyle = 'rgba(200,228,238,0.35)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-15 + i * 8, -9 - (i % 2) * 2);
    ctx.quadraticCurveTo(-11 + i * 8, -4, -14 + i * 8, 3);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(12,24,30,0.4)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-8 + i * 9, -11);
    ctx.quadraticCurveTo(-3 + i * 9, -3, -10 + i * 9, 5);
    ctx.stroke();
  }
  // shoulder hump tufts
  for (let i = 0; i < 5; i++) {
    const tx = 2 + i * 4.4;
    ctx.beginPath();
    ctx.moveTo(tx - 2.4, -14.4);
    ctx.lineTo(tx + 0.4, -20 - hash(i * 3.1) * 3.4);
    ctx.lineTo(tx + 3.8, -13.6);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#7b97a4' : '#587481';
    ctx.fill();
    outline(ctx, '#0e171c', 0.9);
  }
  // ice-shard mane along the neck and back
  const shards = [[-10, -13, 11, -0.5], [-3, -15, 14, -0.35], [4, -16, 16, -0.25], [11, -15, 14, -0.15], [17, -12, 11, -0.05]];
  for (let i = 0; i < shards.length; i++) {
    const [sx, sy, len, ang] = shards[i];
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang + Math.sin(t * 1.3 + i) * 0.02);
    ctx.beginPath();
    ctx.moveTo(-3.6, 0);
    ctx.lineTo(0, -len);
    ctx.lineTo(3.8, 0.8);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, 0, 0, -len, [[0, '#4d8ca3'], [0.5, '#a4e4f4'], [1, '#f0fdff']]);
    ctx.fill();
    outline(ctx, '#0f2630', 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-0.6, -2);
    ctx.lineTo(-0.2, -len * 0.72);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore(); // body local

  // near-side legs
  drawLeg(-18, false, false, Math.PI);
  drawLeg(9, true, false, 0);

  // head
  ctx.save();
  const headDown = wind ? 3 : state === 'recover' ? 2.5 : 0;
  ctx.translate(21, cy - 8 + headDown);
  ctx.rotate(wind ? 0.16 : lunge ? -0.12 : state === 'recover' ? 0.2 : Math.sin(t * 1.5) * 0.03);
  // jaw opens in windup and lunge
  const jaw = wind ? 4.4 : lunge ? 5.6 : 0.8;
  // neck ruff
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-3 + i * 2.4, -6 + i * 1.3);
    ctx.lineTo(-7 + i * 2, -11 + i * 2.2);
    ctx.lineTo(0 + i * 2.6, -4 + i * 1.4);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#7e9aa6' : '#5b7783';
    ctx.fill();
    outline(ctx, '#0e171c', 0.9);
  }
  // lower jaw first
  ctx.save();
  ctx.translate(5, 4.2);
  ctx.rotate(jaw * 0.05);
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.quadraticCurveTo(10, 1.4 + jaw * 0.5, 17.6, 3.2 + jaw * 0.3);
  ctx.quadraticCurveTo(12, 5.4 + jaw, 0, 4.6);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, 0, 14, 8, [[0, '#425962'], [1, '#1e2d34']]);
  ctx.fill();
  outline(ctx, '#0c1519', 1.1);
  // lower fangs
  ctx.fillStyle = '#f1f8fb';
  for (let i = 0; i < 3; i++) {
    const tx = 9 + i * 3.2;
    ctx.beginPath();
    ctx.moveTo(tx, 1.6 + jaw * 0.3);
    ctx.lineTo(tx + 1.2, -1.8 - (i === 2 ? 1.6 : 0));
    ctx.lineTo(tx + 2.2, 2 + jaw * 0.3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // skull and upper muzzle
  ctx.beginPath();
  ctx.moveTo(-8, -4);
  ctx.quadraticCurveTo(-7, -13, 3, -13.4);
  ctx.quadraticCurveTo(12, -12.4, 15, -6.4);
  ctx.lineTo(29.4, -1.2);
  ctx.quadraticCurveTo(31, 1, 28.6, 3.2);
  ctx.lineTo(15, 3.6);
  ctx.quadraticCurveTo(6, 6.6, -3, 3.2);
  ctx.quadraticCurveTo(-9, 1, -8, -4);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -6, -13, 26, 6, [[0, '#9ab2be'], [0.42, '#67838f'], [0.8, '#3d545e'], [1, '#26373f']]);
  ctx.fill();
  outline(ctx, '#0c1519', 1.3);
  // upper lip / muzzle line
  ctx.strokeStyle = 'rgba(10,20,25,0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(14, 3.2);
  ctx.quadraticCurveTo(20, 1.4, 28, 2.2);
  ctx.stroke();
  // nose
  ctx.beginPath();
  ctx.moveTo(27.6, -1.8);
  ctx.quadraticCurveTo(32.4, -0.8, 31.2, 2.6);
  ctx.quadraticCurveTo(29, 3.8, 27.2, 2.8);
  ctx.quadraticCurveTo(27.8, 0.4, 26, -0.6);
  ctx.closePath();
  ctx.fillStyle = '#141b20';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.ellipse(29, 0.2, 1.5, 0.8, -0.2, 0, TAU);
  ctx.fill();
  // upper fangs
  ctx.fillStyle = '#f4fafc';
  for (let i = 0; i < 4; i++) {
    const tx = 13 + i * 3.4;
    const tl = i === 0 ? 5.2 : 2.8 + (i === 3 ? 1.2 : 0);
    ctx.beginPath();
    ctx.moveTo(tx, 3);
    ctx.lineTo(tx + 1.3, 3 + tl + jaw * 0.2);
    ctx.lineTo(tx + 2.5, 2.8);
    ctx.closePath();
    ctx.fill();
  }
  // ears
  for (const [ex, len, tip] of [[-3.4, 13.4, -3.4], [2.6, 12, -0.6]]) {
    ctx.beginPath();
    ctx.moveTo(ex - 3.4, -10.6);
    ctx.lineTo(ex + tip, -10.6 - len);
    ctx.lineTo(ex + 4.2, -10.2);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, ex, -10, ex + tip, -22, [[0, '#5c7885'], [1, '#314750']]);
    ctx.fill();
    outline(ctx, '#0c1519', 1.1);
    ctx.beginPath();
    ctx.moveTo(ex - 1.2, -10.6);
    ctx.lineTo(ex + tip * 0.72, -10.6 - len * 0.62);
    ctx.lineTo(ex + 2.4, -10.4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(26,44,52,0.8)';
    ctx.fill();
  }
  // brow and glowing eye
  ctx.beginPath();
  ctx.moveTo(2.4, -7.4);
  ctx.quadraticCurveTo(8.4, -9.8, 13.4, -6.6);
  ctx.strokeStyle = 'rgba(10,20,25,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(8.6, -5.2, 3.6, 2.2, -0.22, 0, TAU);
  ctx.fillStyle = '#0c1418';
  ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = rg(ctx, 8.6, -5.2, 0.6, wind || lunge ? 11 : 7, [[0, 'rgba(190,250,255,0.95)'], [0.35, 'rgba(110,220,250,0.4)'], [1, 'rgba(80,180,230,0)']]);
  ctx.fillRect(-2, -16, 22, 22);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(8.8, -5.2, 2.4, 1.35, -0.22, 0, TAU);
  ctx.fillStyle = '#e6ffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(9.4, -5.2, 0.72, 0, TAU);
  ctx.fillStyle = '#12303c';
  ctx.fill();
  // frost breath
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const breath = (wind ? 0.5 : 0.2) + Math.sin(t * 2.2) * 0.06;
  ctx.fillStyle = rg(ctx, 34, 3, 2, wind ? 22 : 14, [[0, `rgba(206,240,250,${breath})`], [1, 'rgba(190,235,250,0)']]);
  ctx.fillRect(18, -14, 36, 32);
  ctx.restore();
  ctx.restore(); // head
  ctx.restore();
}

// ------------------------------------------------------------------ wisp

export function drawWisp(ctx, o) {
  const t = o.t || 0;
  const flash = o.flash || 0;
  const state = o.state || 'idle';
  const wind = state === 'windup' ? 1 : 0;
  const bob = Math.sin(t * 2.2) * 4 + Math.sin(t * 0.9) * 2;
  const sway = Math.sin(t * 1.4) * 2.4;
  ctx.save();
  ctx.translate(o.x + sway * 0.5, o.y - 20 + bob);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.7})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.75, 0, 1);
    ctx.globalAlpha = 1 - k;
    ctx.translate(0, -k * 8);
    ctx.scale(1 + k * 0.55, 1 + k * 0.35);
  }

  // cold aura
  glow(ctx, 0, -6, 36 + wind * 12, '#6fd8f0', 0.34 + wind * 0.24 + Math.sin(t * 3.4) * 0.04);

  // trailing shroud ribbons
  for (let i = 0; i < 4; i++) {
    const bx = -8 + i * 5.4;
    const sw = Math.sin(t * 2.6 + i * 1.3) * 3.2;
    const len = 18 + (i % 2) * 6 + wind * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 2.6, 6);
    ctx.quadraticCurveTo(bx + sw * 0.5 - 2, 12 + len * 0.5, bx + sw, 12 + len);
    ctx.quadraticCurveTo(bx + sw * 0.5 + 2.8, 12 + len * 0.48, bx + 3, 7);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, bx, 6, bx, 12 + len, [[0, 'rgba(96,140,164,0.78)'], [0.55, 'rgba(50,86,110,0.42)'], [1, 'rgba(26,48,66,0)']]);
    ctx.fill();
  }

  // tattered onset shroud (outer cloak)
  ctx.beginPath();
  ctx.moveTo(0, -27 - wind * 3);
  ctx.quadraticCurveTo(-10 - wind * 2, -25, -13 - wind * 4, -14);
  ctx.quadraticCurveTo(-17 - wind * 6, -2, -15 - wind * 5, 9);
  ctx.lineTo(-11 - wind * 4, 5);
  ctx.lineTo(-8 - wind * 3, 14);
  ctx.lineTo(-4 - wind * 2, 6);
  ctx.lineTo(0, 13);
  ctx.lineTo(4 + wind * 2, 6);
  ctx.lineTo(8 + wind * 3, 14);
  ctx.lineTo(11 + wind * 4, 5);
  ctx.lineTo(15 + wind * 5, 9);
  ctx.quadraticCurveTo(17 + wind * 6, -2, 13 + wind * 4, -14);
  ctx.quadraticCurveTo(10 + wind * 2, -25, 0, -27 - wind * 3);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, -27, 0, 14, [[0, '#7c9fb2'], [0.38, '#47657a'], [0.78, '#24394a'], [1, '#101c27']]);
  ctx.fill();
  outline(ctx, '#0a141c', 1.3);
  // hood folds
  ctx.strokeStyle = 'rgba(12,26,38,0.55)';
  ctx.lineWidth = 1.4;
  for (const [x0, y0, cx, cy, x1, y1] of [[-7, -22, -11, -8, -9, 6], [7, -22, 11, -8, 9, 6], [-2, -26, -4, -8, -1, 8], [3, -26, 5, -9, 2, 8]]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }
  // pale rim light along the hood shoulders
  ctx.strokeStyle = 'rgba(170,224,240,0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-11, -17);
  ctx.quadraticCurveTo(-6, -25, 0, -26);
  ctx.quadraticCurveTo(6, -25, 11, -17);
  ctx.stroke();

  // spectral arms and bony hands
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * (10 + wind * 2.5), -5 - wind * 4);
    ctx.rotate(side * (wind ? -0.85 : 0.45));
    // sleeve
    ctx.beginPath();
    ctx.moveTo(0, -3.5);
    ctx.quadraticCurveTo(side * 5, 4, side * 3, 13);
    ctx.lineTo(side * -1, 11);
    ctx.quadraticCurveTo(side * -3.5, 4, 0, -3.5);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -3, 0, 13, [[0, '#5b7c92'], [1, 'rgba(30,52,70,0.45)']]);
    ctx.fill();
    outline(ctx, 'rgba(10,20,28,0.8)', 1);
    // thin bone hand with grasping fingers
    ctx.strokeStyle = '#d8d0b8';
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.5;
    for (let f = -1; f <= 1; f++) {
      ctx.beginPath();
      ctx.moveTo(side * 2, 12);
      ctx.quadraticCurveTo(side * (4 + f * 2.4), 16 + wind * 2, side * (2 + f * 3.4), 20 + wind * 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  // inner flame cradled in the chest
  const flick = Math.sin(t * 7.4) * 1.6 + Math.sin(t * 11.3) * 0.8;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.quadraticCurveTo(-8 - wind * 3, 2, -4 - wind * 2, -8 - wind * 5);
  ctx.quadraticCurveTo(-1, -3, 0 + flick * 0.4, -16 - wind * 7 + flick);
  ctx.quadraticCurveTo(3, -4, 5 + wind * 2, -9 - wind * 5);
  ctx.quadraticCurveTo(9 + wind * 3, 1, 0, 8);
  ctx.closePath();
  ctx.fillStyle = rg(ctx, 0, 0, 1, 15 + wind * 6, [[0, 'rgba(236,255,255,0.92)'], [0.4, 'rgba(120,230,255,0.62)'], [1, 'rgba(60,150,220,0)']]);
  ctx.fill();
  ctx.restore();
  glow(ctx, 0, -2, 19 + wind * 7, '#8fe8ff', 0.35 + wind * 0.2);

  // carved bone mask
  ctx.save();
  ctx.translate(0, -9 - wind * 2.5);
  ctx.rotate(wind ? -0.12 : Math.sin(t * 1.2) * 0.035);
  // antler-like bone horns
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 5.4, -8);
    ctx.quadraticCurveTo(side * 13, -14, side * 11.5, -24);
    ctx.quadraticCurveTo(side * 8.5, -16, side * 7.4, -9.4);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, side * 6, -22, side * 11, -8, [[0, '#f0e8d2'], [1, '#8d826a']]);
    ctx.fill();
    outline(ctx, '#1d1b15', 1);
    ctx.beginPath();
    ctx.moveTo(side * 10, -15.4);
    ctx.lineTo(side * 15.4, -19.4);
    ctx.lineTo(side * 10.8, -12.4);
    ctx.closePath();
    ctx.fillStyle = '#c9bfa4';
    ctx.fill();
    outline(ctx, '#1d1b15', 0.8);
  }
  // long mask shape
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.quadraticCurveTo(8, -12, 9.4, -3.4);
  ctx.quadraticCurveTo(9.4, 3.4, 4.8, 8.8);
  ctx.lineTo(2.2, 14.6);
  ctx.lineTo(0, 11.6);
  ctx.lineTo(-2.2, 14.6);
  ctx.lineTo(-4.8, 8.8);
  ctx.quadraticCurveTo(-9.4, 3.4, -9.4, -3.4);
  ctx.quadraticCurveTo(-8, -12, 0, -13);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -8, -13, 8, 13, [[0, '#f4ecd8'], [0.45, '#cfc5aa'], [1, '#776e5a']]);
  ctx.fill();
  outline(ctx, '#17150f', 1.2);
  // brow ridge and cheek shading
  ctx.strokeStyle = 'rgba(40,34,24,0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-8, -4.4);
  ctx.quadraticCurveTo(-3, -7.4, 0, -5.8);
  ctx.quadraticCurveTo(3, -7.4, 8, -4.4);
  ctx.moveTo(-5.8, 4.6);
  ctx.lineTo(-2.6, 7.6);
  ctx.moveTo(5.8, 4.6);
  ctx.lineTo(2.6, 7.6);
  ctx.stroke();
  // cracks
  ctx.strokeStyle = 'rgba(34,28,20,0.7)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(5.8, -10);
  ctx.lineTo(3.8, -6.4);
  ctx.lineTo(5.2, -3.4);
  ctx.moveTo(-4.4, 8.6);
  ctx.lineTo(-2.6, 6.2);
  ctx.stroke();
  // eye sockets with cold fire
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 3.6, -2, 2.9, 2.3, side * 0.28, 0, TAU);
    ctx.fillStyle = '#0a1319';
    ctx.fill();
  }
  // nasal slit
  ctx.beginPath();
  ctx.moveTo(0, 1.4);
  ctx.lineTo(1.5, 5.6);
  ctx.lineTo(0, 4.4);
  ctx.lineTo(-1.5, 5.6);
  ctx.closePath();
  ctx.fillStyle = '#0c141a';
  ctx.fill();
  for (const side of [-1, 1]) {
    const ex = side * 3.6;
    glow(ctx, ex, -2, 5.5 + wind * 3, '#7fe8ff', 0.5 + wind * 0.35);
    ctx.beginPath();
    ctx.ellipse(ex, -2, 1.55, 1.15, side * 0.25, 0, TAU);
    ctx.fillStyle = rgba('#d6fbff', 0.82 + wind * 0.18);
    ctx.fill();
  }
  ctx.restore();

  // whip of dissolving motes below
  for (let i = 0; i < 5; i++) {
    const px = Math.sin(t * 1.8 + i * 1.7) * (8 + i * 2);
    const py = 20 + i * 3 + Math.sin(t * 2.6 + i) * 2;
    glow(ctx, px, py, 4, '#7fdcf2', 0.32 - i * 0.05);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ rootling

export function drawRootling(ctx, o) {
  const t = o.t || 0;
  const walk = o.walkPhase || 0;
  const flash = o.flash || 0;
  const state = o.state || 'idle';
  const wind = state === 'windup';
  const attacking = state === 'attack';
  const p = clamp(o.atkP || 0, 0, 1);
  const S = 1.1;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale((o.facing || 1) * S, S);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.7})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.65, 0, 1);
    ctx.globalAlpha = 1 - k;
    ctx.translate(0, k * 2);
    ctx.rotate(k * 0.5);
    ctx.scale(1 + k * 0.25, 1 - k * 0.55);
  }
  const squash = wind ? 1 : 0;
  const bob = Math.sin(t * 5 + (o.seed || 0)) * 0.8;
  // back twig tendrils
  for (const [x0, y0, cx, cy, x1, y1] of [[-4, -16, -15, -24, -18, -31], [3, -17, 12, -27, 15, -33]]) {
    ctx.strokeStyle = '#2c1a14';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx + Math.sin(t * 2.4 + x0) * 1.6, cy, x1, y1);
    ctx.stroke();
    ctx.strokeStyle = '#6b4630';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx + Math.sin(t * 2.4 + x0) * 1.6, cy, x1, y1);
    ctx.stroke();
    glow(ctx, x1, y1, 3.4, '#ff8fb0', 0.35 + Math.sin(t * 4 + x1) * 0.1);
  }
  // four skittering root legs
  const legs = [[-8, 0, 0.2], [-2, 0.7, 0], [3, 2.2, 0.9], [9, 0.6, 0.4]];
  for (let i = 0; i < legs.length; i++) {
    const [lx, ph, side] = legs[i];
    const swing = Math.sin(walk * 1.8 + ph * 2.4) * (state === 'chase' ? 3.4 : 1.4);
    const lift = Math.max(0, Math.sin(walk * 1.8 + ph * 2.4 + 1)) * (state === 'chase' ? 2.2 : 0.7);
    const fx = lx + swing + (i < 2 ? -3 : 3);
    const fy = -lift;
    ctx.strokeStyle = '#140c09';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(lx * 0.8, -8);
    ctx.quadraticCurveTo(lx + (i < 2 ? -4 : 4), -5, fx, fy - 0.6);
    ctx.stroke();
    ctx.strokeStyle = i % 2 ? '#6d4831' : '#4c3021';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(lx * 0.8, -8);
    ctx.quadraticCurveTo(lx + (i < 2 ? -4 : 4), -5, fx, fy - 0.6);
    ctx.stroke();
  }
  // gnarled trunk body
  ctx.save();
  ctx.translate(0, bob + squash * 2.4);
  ctx.scale(1 + squash * 0.08, 1 - squash * 0.12);
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(7.4, -25.4, 9.8, -17);
  ctx.quadraticCurveTo(11.4, -10, 7.6, -4.4);
  ctx.quadraticCurveTo(2, -1.8, -4.4, -3.4);
  ctx.quadraticCurveTo(-10.6, -5.6, -10.4, -12.6);
  ctx.quadraticCurveTo(-10.6, -21, -4.4, -25);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -10, -25, 9, -3, [[0, '#8a5c40'], [0.42, '#5d3b2b'], [0.82, '#33201a'], [1, '#170d0b']]);
  ctx.fill();
  outline(ctx, '#110908', 1.35);
  // bark ridges
  ctx.strokeStyle = 'rgba(18,10,8,0.6)';
  ctx.lineWidth = 1.2;
  for (const [x0, y0, cxx, cyy, x1, y1] of [[-6, -22, -8, -14, -5, -6], [6, -22, 8, -14, 5, -6], [-1, -24, -2, -14, 1, -4]]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cxx, cyy, x1, y1);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(190,128,86,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-6.6, -19);
  ctx.quadraticCurveTo(-3.6, -23.4, 1.4, -24);
  ctx.stroke();
  // glowing cracks
  ctx.strokeStyle = rgba('#ff8fb0', 0.5 + Math.sin(t * 4) * 0.15 + (wind ? 0.3 : 0));
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(5.6, -6.4);
  ctx.lineTo(3.4, -10.4);
  ctx.lineTo(6.2, -13);
  ctx.moveTo(-6.4, -6.8);
  ctx.lineTo(-4.4, -10);
  ctx.stroke();
  // eyes: hollows with kindling glow
  for (const side of [-1, 1]) {
    const ex = side * 3.2 + 0.6;
    const ey = -15.4;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 2.6, 2, side * 0.2, 0, TAU);
    ctx.fillStyle = '#160b0d';
    ctx.fill();
    glow(ctx, ex, ey, wind ? 9 : 6.4, '#ff8fb0', 0.55 + (wind ? 0.3 : 0.05));
    ctx.beginPath();
    ctx.ellipse(ex, ey, 1.45, 1.05, side * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd6e2';
    ctx.fill();
  }
  // jagged knot mouth
  ctx.strokeStyle = '#130909';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-4.4, -9.4);
  ctx.lineTo(-2.2, -7.8);
  ctx.lineTo(-0.2, -9.2);
  ctx.lineTo(2, -7.6);
  ctx.lineTo(4.4, -9.2);
  ctx.stroke();
  // crown of thorn twigs
  for (const [tx, ty, ang, len] of [[-4, -25, -0.55, 9], [0, -26, 0.05, 11], [4, -25, 0.5, 8.5]]) {
    feather(ctx, tx, ty, len, ang, 2.2, '#5d3b2b', 'rgba(200,138,96,0.6)', '#150c0a');
  }
  ctx.restore();

  // lashing vine arms
  const armFor = (side) => {
    const sx = side * 8.4;
    const sy = -15 + bob;
    let ex;
    let ey;
    if (attacking) {
      ex = side * 12 + side * p * 13;
      ey = -12 - p * 2 + (side > 0 ? p * 6 : 0);
    } else if (wind) {
      ex = side * 13;
      ey = -25;
    } else {
      ex = side * 13 + Math.sin(t * 3 + side) * 1.4;
      ey = -7 + Math.cos(t * 2.6 + side) * 1.6;
    }
    ctx.strokeStyle = '#150c09';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(side * 14, sy - 4, ex, ey);
    ctx.stroke();
    ctx.strokeStyle = side > 0 ? '#7b5137' : '#5a3a29';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(side * 14, sy - 4, ex, ey);
    ctx.stroke();
    // thorn claw
    feather(ctx, ex, ey, 5.4, side * 0.7 + (attacking ? p * 1.4 : 0), 1.8, '#2a1811', 'rgba(200,138,96,0.5)', '#120908');
  };
  armFor(-1);
  armFor(1);
  // back spines
  for (let i = 0; i < 3; i++) {
    feather(ctx, -7.4 - i * 0.6, -12 - i * 3.4, 5 + i, -1.9 - i * 0.22, 1.8, '#3f271c', 'rgba(190,128,86,0.45)', '#150c0a');
  }
  // kindling motes rising
  if (wind || state === 'chase') {
    for (let i = 0; i < 3; i++) {
      const a = t * 3 + i * 2.1;
      glow(ctx, Math.sin(a) * 6, -22 - ((t * 10 + i * 5) % 12), 3, '#ff9ab8', 0.3);
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ brine-spitter

export function drawBrine(ctx, o) {
  const t = o.t || 0;
  const walk = o.walkPhase || 0;
  const flash = o.flash || 0;
  const state = o.state || 'idle';
  const wind = state === 'windup';
  const attacking = state === 'attack';
  const S = 1.02;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale((o.facing || 1) * S, S);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.8}) saturate(${1 - flash * 0.25})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.8, 0, 1);
    ctx.globalAlpha = 1 - k * 0.9;
    ctx.translate(0, k * 6);
    ctx.rotate(k * 0.12);
  }
  const rear = wind ? -4 : attacking ? 1.2 : 0;
  const scuttle = state === 'chase' || state === 'idle' || state === 'alert';
  const moving = Math.abs(walk) > 0.01 && scuttle;
  const bodyBob = Math.sin(t * 2.4) * 0.6;

  // six scuttling legs: far row first, then near row
  const drawLegs = (far) => {
    for (let i = 0; i < 3; i++) {
      const lx = -13 + i * 9;
      const ph = walk * 1.7 + i * 2.1 + (far ? 0.9 : 0);
      const swing = moving ? Math.sin(ph) * 4.6 : Math.sin(t * 1.8 + i) * 0.8;
      const lift = moving ? Math.max(0, Math.sin(ph + 0.6)) * 3.2 : 0;
      const fx = lx + (i - 1) * 4 + swing + (far ? -1 : 1);
      const fy = -lift;
      const sy = -9 + rear * 0.5 + (far ? -1 : 0);
      const kneeX = (lx + fx) / 2 + (i === 1 ? (i - 1) * 4 : (i - 1) * 3);
      const kneeY = sy - 6 - (i === 1 ? 2.5 : 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#071820';
      ctx.lineWidth = far ? 4.4 : 5.1;
      ctx.beginPath();
      ctx.moveTo(lx, sy);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(fx, fy - 1.5);
      ctx.stroke();
      ctx.strokeStyle = far ? '#1c4652' : '#347484';
      ctx.lineWidth = far ? 2.5 : 2.9;
      ctx.beginPath();
      ctx.moveTo(lx, sy);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(fx, fy - 1.5);
      ctx.stroke();
      ctx.strokeStyle = rgba('#9feaff', far ? 0.35 : 0.6);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY - 0.6);
      ctx.lineTo(fx - 1.4, fy - 2);
      ctx.stroke();
    }
  };
  drawLegs(true);

  // underbody and far claw
  ctx.save();
  ctx.translate(0, rear + bodyBob);
  ctx.beginPath();
  ctx.moveTo(-19, -13);
  ctx.quadraticCurveTo(-2, -6, 18, -10);
  ctx.quadraticCurveTo(23, -5, 15, -3);
  ctx.quadraticCurveTo(0, 0, -15, -4);
  ctx.quadraticCurveTo(-22, -7, -19, -13);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, -13, 0, 0, [[0, '#2e4a58'], [0.55, '#1b2e3a'], [1, '#0b141c']]);
  ctx.fill();
  outline(ctx, '#061016', 1.2);

  // far claw tucked behind
  ctx.strokeStyle = '#0a1c24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-13, -10);
  ctx.lineTo(-20, -5);
  ctx.stroke();
  ctx.strokeStyle = '#2c6470';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-13, -10);
  ctx.lineTo(-20, -5);
  ctx.stroke();

  // barnacle-crusted shell dome
  const shell = () => {
    ctx.beginPath();
    ctx.moveTo(-22, -11);
    ctx.quadraticCurveTo(-25, -24, -12, -32);
    ctx.quadraticCurveTo(0, -38, 13, -31);
    ctx.quadraticCurveTo(24, -24, 21, -11);
    ctx.quadraticCurveTo(10, -14, -2, -12);
    ctx.quadraticCurveTo(-13, -10, -22, -11);
    ctx.closePath();
  };
  shell();
  ctx.fillStyle = lg(ctx, -18, -37, 20, -10, [[0, '#a2e6e2'], [0.3, '#5ba6a8'], [0.65, '#28606c'], [1, '#0d2c38']]);
  ctx.fill();
  // shell plates / ridges
  ctx.save();
  shell();
  ctx.clip();
  ctx.strokeStyle = 'rgba(6,26,34,0.55)';
  ctx.lineWidth = 1.5;
  for (const [cx, cy, r] of [[-8, -14, 15], [2, -11, 19], [12, -13, 14]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(210,255,250,0.16)';
  ctx.beginPath();
  ctx.ellipse(-7, -28, 12, 4.4, -0.45, 0, TAU);
  ctx.fill();
  // mossy / rust patches
  ctx.fillStyle = 'rgba(150,116,62,0.4)';
  ctx.beginPath();
  ctx.ellipse(11, -22, 6, 3.4, 0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,228,150,0.25)';
  ctx.beginPath();
  ctx.ellipse(-14, -18, 4.6, 2.6, -0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
  shell();
  ctx.strokeStyle = '#05161d';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // rim highlight
  ctx.strokeStyle = 'rgba(190,246,255,0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-17, -22);
  ctx.quadraticCurveTo(-7, -35, 5, -34);
  ctx.stroke();
  // barnacle cones on the shell
  for (const [bx, by, br, ba] of [[-10, -29, 5, -0.3], [3, -33, 4.2, 0.05], [12, -28, 4.8, 0.35], [-2, -25, 3.4, -0.1]]) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ba);
    ctx.beginPath();
    ctx.moveTo(-br, 1.6);
    ctx.quadraticCurveTo(-br * 0.5, -br * 0.8, -1.6, -br * 1.25);
    ctx.lineTo(1.6, -br * 1.25);
    ctx.quadraticCurveTo(br * 0.5, -br * 0.8, br, 1.6);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, -br, 0, 2, [[0, '#f0e6ca'], [0.55, '#c3b58f'], [1, '#6e6248']]);
    ctx.fill();
    outline(ctx, '#201c14', 1);
    ctx.beginPath();
    ctx.moveTo(-1.6, -br * 1.25);
    ctx.lineTo(0, -br * 0.7);
    ctx.lineTo(1.6, -br * 1.25);
    ctx.closePath();
    ctx.fillStyle = '#2a2620';
    ctx.fill();
    ctx.restore();
  }
  // cracks when dead
  if (o.deathT) {
    const k = clamp(o.deathT / 0.8, 0, 1);
    ctx.strokeStyle = rgba('#08181e', 0.8 * k);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4, -34);
    ctx.lineTo(1, -26);
    ctx.lineTo(-3, -21);
    ctx.lineTo(4, -15);
    ctx.moveTo(1, -26);
    ctx.lineTo(10, -23);
    ctx.stroke();
  }

  // eye stalks, bobbing with a nervous rhythm
  for (const [sx, len, ph] of [[7, 12, 0], [14, 10, 1.4]]) {
    const sw = Math.sin(t * 2.2 + ph) * 1.6;
    const tipX = sx + sw + 1.5;
    const tipY = -31 - len * 0.45;
    ctx.strokeStyle = '#071a22';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, -27);
    ctx.quadraticCurveTo(sx + 2 + sw * 0.4, -27 - len * 0.3, tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = '#3a7e8c';
    ctx.lineWidth = 2.7;
    ctx.beginPath();
    ctx.moveTo(sx, -27);
    ctx.quadraticCurveTo(sx + 2 + sw * 0.4, -27 - len * 0.3, tipX, tipY);
    ctx.stroke();
    // glowing eye orb
    const eyeC = wind || attacking ? '#ffd27a' : '#9ff3ff';
    glow(ctx, tipX, tipY, wind ? 11 : 8, eyeC, 0.5 + (wind ? 0.3 : 0));
    ctx.beginPath();
    ctx.arc(tipX, tipY, 4.1, 0, TAU);
    ctx.fillStyle = rg(ctx, tipX - 1.2, tipY - 1.4, 0.4, 4.6, [[0, '#ffffff'], [0.45, eyeC], [1, '#1d4a5a']]);
    ctx.fill();
    outline(ctx, '#08171e', 1.1);
    ctx.beginPath();
    ctx.arc(tipX + 0.5, tipY, 1.5, 0, TAU);
    ctx.fillStyle = '#07151b';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tipX - 1.2, tipY - 1.4, 0.8, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
  }

  // glowing spittle sac under the mouth
  const swell = wind ? 4.2 : attacking ? 1.2 : 0.5 + Math.sin(t * 3) * 0.4;
  const sacX = 20.5;
  const sacY = -12.5 + (wind ? -1.8 : 0);
  glow(ctx, sacX, sacY, 12 + swell * 2.2, '#7feaff', 0.42 + swell * 0.08);
  ctx.beginPath();
  ctx.ellipse(sacX, sacY, 4.2 + swell * 0.8, 4.6 + swell, 0.1, 0, TAU);
  ctx.fillStyle = rg(ctx, sacX - 1.2, sacY - 1.4, 0.4, 5.4 + swell, [[0, 'rgba(240,255,255,0.95)'], [0.45, 'rgba(120,236,255,0.8)'], [1, 'rgba(40,130,180,0.55)']]);
  ctx.fill();
  outline(ctx, 'rgba(8,40,54,0.85)', 1);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(sacX - 1.4, sacY - 1.6, 1.4 + swell * 0.16, 0.9 + swell * 0.1, -0.3, 0, TAU);
  ctx.fill();

  // big crusher claw (front)
  const clawRaise = wind ? -1.0 : attacking ? 0.35 : 0;
  ctx.save();
  ctx.translate(17, -9.5);
  ctx.rotate(clawRaise);
  // arm
  ctx.strokeStyle = '#071a22';
  ctx.lineWidth = 6.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(9, -4);
  ctx.stroke();
  ctx.strokeStyle = '#3f8896';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(9, -4);
  ctx.stroke();
  // upper pincer
  ctx.beginPath();
  ctx.moveTo(7, -6);
  ctx.quadraticCurveTo(18, -11, 22, -4);
  ctx.quadraticCurveTo(17, -4.4, 13, -1.8);
  ctx.quadraticCurveTo(9, -2.4, 7, -6);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 7, -10, 21, -2, [[0, '#a8e6e2'], [0.5, '#4a949c'], [1, '#173c46']]);
  ctx.fill();
  outline(ctx, '#05161d', 1.2);
  // lower pincer
  ctx.beginPath();
  ctx.moveTo(8, -3);
  ctx.quadraticCurveTo(16, 2, 20, -1);
  ctx.quadraticCurveTo(14, 1, 9, 1.4);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 8, 2, 20, -1, [[0, '#4f9aa2'], [1, '#143843']]);
  ctx.fill();
  outline(ctx, '#05161d', 1.1);
  ctx.strokeStyle = rgba('#c8fbff', 0.7);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10, -6.4);
  ctx.quadraticCurveTo(16, -9, 20.6, -5);
  ctx.stroke();
  ctx.restore();

  drawLegs(false);
  ctx.restore();

  // bubbles rising when the sac is charged
  if (wind || attacking) {
    for (let i = 0; i < 4; i++) {
      const by = -18 - ((t * 24 + i * 9) % 22);
      const bx = 18 + i * 3 + Math.sin(t * 5 + i) * 2;
      glow(ctx, bx, by, 3.6, '#9ff3ff', 0.5 * (1 - (i / 4)));
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ cinderwing

export function drawEmber(ctx, o) {
  const t = o.t || 0;
  const flash = o.flash || 0;
  const state = o.state || 'idle';
  const wind = state === 'windup';
  const dive = state === 'lunge' || state === 'attack';
  const bob = Math.sin(t * 3.1) * 2.6;
  ctx.save();
  ctx.translate(o.x, o.y - 15 + bob);
  ctx.scale((o.facing || 1), 1);
  if (flash > 0) ctx.filter = `brightness(${1 + flash * 1.8})`;
  if (o.deathT) {
    const k = clamp(o.deathT / 0.7, 0, 1);
    ctx.globalAlpha = 1 - k * 0.9;
    ctx.translate(0, k * 12);
    ctx.rotate(k * 1.2);
  }
  const flap = dive ? -0.35 : wind ? 0.42 + Math.sin(t * 8) * 0.08 : Math.sin(t * 11) * 0.6;
  const lift = flap * 13;
  const wingLen = dive ? 0.82 : wind ? 0.92 : 1;
  const heat = wind || dive ? 1 : 0.72;
  glow(ctx, 0, -2, wind || dive ? 30 : 24, '#ff7a3a', (0.22 + (wind || dive ? 0.18 : 0)) * heat);

  const wing = (rootX, rootY, lenK, alpha, shade) => {
    const wx = rootX - 16 * lenK;
    const wy = rootY - 10 - lift;
    const t1x = rootX - 38 * lenK;
    const t1y = rootY - 14 - lift * 1.15;
    const t2x = rootX - 34 * lenK;
    const t2y = rootY - 1 - lift * 0.45;
    const t3x = rootX - 22 * lenK;
    const t3y = rootY + 7 - lift * 0.12;
    ctx.save();
    ctx.globalAlpha *= alpha;
    // membrane
    ctx.beginPath();
    ctx.moveTo(rootX, rootY);
    ctx.quadraticCurveTo(rootX - 10, rootY - 7 - lift, wx, wy);
    ctx.lineTo(t1x, t1y);
    ctx.quadraticCurveTo(wx - 7 * lenK, (t1y + t2y) / 2 - 1.4, t2x, t2y);
    ctx.quadraticCurveTo(wx - 4 * lenK, (t2y + t3y) / 2 + 1.6, t3x, t3y);
    ctx.quadraticCurveTo((t3x + rootX) / 2 - 2, rootY + 5, rootX, rootY);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, rootX, rootY, t1x, t3y, [[0, shade[0]], [0.5, shade[1]], [1, shade[2]]]);
    ctx.fill();
    ctx.strokeStyle = '#0a0709';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // burning trailing edge
    ctx.strokeStyle = rgba('#ff8a3a', 0.55 * heat);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t1x, t1y);
    ctx.quadraticCurveTo(wx - 7 * lenK, (t1y + t2y) / 2 - 1.4, t2x, t2y);
    ctx.quadraticCurveTo(wx - 4 * lenK, (t2y + t3y) / 2 + 1.6, t3x, t3y);
    ctx.stroke();
    ctx.strokeStyle = rgba('#ffd27a', 0.6 * heat);
    ctx.lineWidth = 0.9;
    ctx.stroke();
    // finger bones radiating from the wrist
    ctx.strokeStyle = '#1b1216';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2;
    for (const [fx, fy] of [[t1x, t1y], [t2x, t2y], [t3x, t3y]]) {
      ctx.beginPath();
      ctx.moveTo(rootX, rootY);
      ctx.lineTo(wx, wy);
      ctx.lineTo(fx, fy);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba('#ff9a4a', 0.5);
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(wx, wy - 0.6);
    ctx.lineTo(t1x * 0.86 + wx * 0.14, t1y * 0.86 + wy * 0.14);
    ctx.stroke();
    // claw tips
    for (const [fx, fy] of [[t1x, t1y], [t2x, t2y], [t3x, t3y]]) {
      ctx.beginPath();
      ctx.arc(fx, fy, 1.5, 0, TAU);
      ctx.fillStyle = '#ffd27a';
      ctx.fill();
    }
    ctx.restore();
  };

  // far wing, darker and slightly smaller
  wing(-1, -4, 0.82, 0.85, ['#171018', '#241722', '#1a1016']);

  // trailing ember tail
  ctx.strokeStyle = '#2a1a1c';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, 4);
  ctx.quadraticCurveTo(-15, 9 + Math.sin(t * 5) * 2, -22, 5 + Math.sin(t * 4) * 3);
  ctx.stroke();
  ctx.strokeStyle = rgba('#ff8a3a', 0.7 * heat);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-8, 5);
  ctx.quadraticCurveTo(-15, 9 + Math.sin(t * 5) * 2, -21, 5.4 + Math.sin(t * 4) * 3);
  ctx.stroke();

  // soot-black body with magma seams
  ctx.beginPath();
  ctx.moveTo(-8, 1);
  ctx.quadraticCurveTo(-10, -8, -2, -10);
  ctx.quadraticCurveTo(7, -11, 10, -3);
  ctx.quadraticCurveTo(11, 4, 3, 7);
  ctx.quadraticCurveTo(-4, 8, -8, 1);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, 0, -10, 2, 8, [[0, '#3c2c34'], [0.5, '#1d1419'], [1, '#0a0709']]);
  ctx.fill();
  outline(ctx, '#070508', 1.25);
  // ember seams across the flank
  ctx.strokeStyle = rgba('#ff9a4a', 0.55 + heat * 0.35);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-4, -6);
  ctx.lineTo(-1, -2.4);
  ctx.lineTo(-4, 2);
  ctx.moveTo(0, -5.4);
  ctx.lineTo(3, -1);
  ctx.lineTo(1, 3.6);
  ctx.stroke();
  // chest fur tufts
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(1 + i * 2.2, 5.6);
    ctx.lineTo(2.6 + i * 2.4, 9.4);
    ctx.lineTo(4 + i * 2.2, 5.2);
    ctx.closePath();
    ctx.fillStyle = '#23181d';
    ctx.fill();
    outline(ctx, '#070508', 0.8);
  }

  // head with ears, fangs and bright eyes
  ctx.save();
  ctx.translate(8, -3);
  ctx.rotate(dive ? 0.2 : wind ? -0.14 : 0);
  for (const [ex, ang, len] of [[-2.4, -0.45, 9.4], [2.2, 0.16, 10.4]]) {
    ctx.save();
    ctx.translate(ex, -5);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(0.4, -len);
    ctx.lineTo(3.2, 0.4);
    ctx.closePath();
    ctx.fillStyle = lg(ctx, 0, 0, 0, -len, [[0, '#2c1e24'], [1, '#120c10']]);
    ctx.fill();
    outline(ctx, '#070508', 1.1);
    ctx.fillStyle = rgba('#ff8a3a', 0.55 * heat);
    ctx.beginPath();
    ctx.moveTo(-1.2, -1);
    ctx.lineTo(0.4, -len * 0.68);
    ctx.lineTo(1.8, -0.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // skull
  ctx.beginPath();
  ctx.moveTo(-6, -5);
  ctx.quadraticCurveTo(0, -9, 6, -4.6);
  ctx.quadraticCurveTo(9.6, -1, 7.6, 3.6);
  ctx.lineTo(4.6, 4.6);
  ctx.lineTo(2.2, 6.4);
  ctx.lineTo(0.2, 4.4);
  ctx.lineTo(-3.2, 5.2);
  ctx.quadraticCurveTo(-7, 1, -6, -5);
  ctx.closePath();
  ctx.fillStyle = lg(ctx, -5, -8, 7, 6, [[0, '#4c3640'], [0.5, '#241820'], [1, '#0e0a0d']]);
  ctx.fill();
  outline(ctx, '#070508', 1.2);
  // fangs
  ctx.fillStyle = '#f3ead8';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(1 + i * 2, 4.2);
    ctx.lineTo(1.9 + i * 2, 7 - (i === 1 ? 1.2 : 0));
    ctx.lineTo(2.8 + i * 2, 4);
    ctx.closePath();
    ctx.fill();
  }
  // glowing eyes
  for (const [ex, ey] of [[0.4, -2.2], [5, -2.6]]) {
    glow(ctx, ex, ey, wind || dive ? 9 : 6, '#ff9a4a', 0.55 + (wind ? 0.25 : 0));
    ctx.beginPath();
    ctx.ellipse(ex, ey, 1.9, 1.35, -0.2, 0, TAU);
    ctx.fillStyle = '#ffdf9a';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(ex + 0.3, ey, 0.65, 1.1, 0, 0, TAU);
    ctx.fillStyle = '#3a1406';
    ctx.fill();
  }
  ctx.restore();

  // near wing in front
  wing(1, -3, wingLen, 1, ['#3a2630', '#241722', '#120b0f']);

  // drifting embers
  for (let i = 0; i < 4; i++) {
    const a = t * 2.6 + i * 1.9;
    const px = -12 - i * 4 + Math.sin(a) * 4;
    const py = -6 + Math.cos(a * 1.3) * 6 + i * 2;
    glow(ctx, px, py, 3, '#ff9a4a', (0.4 + (wind ? 0.2 : 0)) * (1 - i * 0.16));
  }
  // dive streak
  if (dive) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba('#ff8a3a', 0.35);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.lineTo(-40, 2);
    ctx.moveTo(-14, 4);
    ctx.lineTo(-32, 10);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ weapon arc

export function drawSwoosh(ctx, x, y, ang, arc, radius, alpha, color = '#cfe9f5') {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalCompositeOperation = 'lighter';
  const h = arc / 2;
  // soft wide wedge
  ctx.fillStyle = rg(ctx, 0, 0, radius * 0.3, radius, [[0, rgba(color, 0)], [0.68, rgba(color, 0.1 * alpha)], [0.92, rgba(color, 0.26 * alpha)], [1, rgba(color, 0)]]);
  ctx.beginPath();
  ctx.moveTo(Math.cos(-h) * radius * 0.36, Math.sin(-h) * radius * 0.36);
  ctx.arc(0, 0, radius, -h, h);
  ctx.lineTo(Math.cos(h) * radius * 0.36, Math.sin(h) * radius * 0.36);
  ctx.closePath();
  ctx.fill();
  // ghost trail
  ctx.strokeStyle = rgba(color, 0.16 * alpha);
  ctx.lineWidth = radius * 0.11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.86, -h * 0.92, h * 0.92);
  ctx.stroke();
  // bright outer edge
  ctx.strokeStyle = rgba('#ffffff', 0.5 * alpha);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.97, -h * 0.86, h * 0.86);
  ctx.stroke();
  // streaking inner arcs
  for (let i = 0; i < 3; i++) {
    const rr = radius * (0.72 + i * 0.07);
    const spread = h * (0.5 + i * 0.12);
    ctx.strokeStyle = rgba(color, (0.26 - i * 0.05) * alpha);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, rr, -spread, spread);
    ctx.stroke();
  }
  // hot leading tip
  for (const s of [-1, 1]) {
    const tx = Math.cos(h * 0.84) * radius * 0.95;
    const ty = s * Math.sin(h * 0.84) * radius * 0.95;
    ctx.fillStyle = rg(ctx, tx, ty, 0.2, 7, [[0, rgba('#ffffff', 0.6 * alpha)], [1, rgba(color, 0)]]);
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

