// Core math, geometry and canvas helpers.

export const W = 960;
export const H = 540;
export const TAU = Math.PI * 2;

// Bundled fonts: Cinzel for carved display lettering, Cormorant for voice and body.
export const DISPLAY_FONT = "'Cinzel', 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif";
export const BODY_FONT = "'Cormorant Garamond', 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif";

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const approach = (v, target, step) =>
  v < target ? Math.min(v + step, target) : Math.max(v - step, target);
export const sign = (v) => (v < 0 ? -1 : v > 0 ? 1 : 0);
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t) => t * t * t;
export const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
export const easeOutBack = (t) => {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

export function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Deterministic pseudo-random values, used so painted terrain keeps its shape.
export function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7 + 74.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise1(x) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash(i), hash(i + 1), u) * 2 - 1;
}

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const chance = (p) => Math.random() < p;

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

// Draw a smooth closed (or open) shape through points using quadratic midpoints.
export function smoothShape(ctx, pts, close = true) {
  const n = pts.length;
  if (n < 2) return;
  ctx.beginPath();
  if (!close) {
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    ctx.lineTo(pts[n - 1][0], pts[n - 1][1]);
    return;
  }
  const mx0 = (pts[n - 1][0] + pts[0][0]) / 2;
  const my0 = (pts[n - 1][1] + pts[0][1]) / 2;
  ctx.moveTo(mx0, my0);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.closePath();
}

export function rrect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function linearShade(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

export function radialShade(ctx, x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

export function rgba(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function mixHex(a, b, t) {
  const pa = parseInt(a.replace('#', ''), 16);
  const pb = parseInt(b.replace('#', ''), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

// Tapered limb / bone shape used by the character renderers.
export function bone(ctx, ax, ay, bx, by, w0, w1, fill, outline, lw = 1) {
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
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function text(ctx, str, x, y, opts = {}) {
  const {
    size = 18,
    font = null,
    color = '#e8e2d4',
    align = 'left',
    baseline = 'alphabetic',
    weight = '500',
    spacing = 0,
    alpha = 1,
    shadow = null,
    italic = false,
    display = false,
  } = opts;
  // Headings and tracked labels use the display face unless explicitly set.
  const useDisplay = display || weight === '300' || weight === '600' || (!font && !italic && spacing >= 3.5 && size >= 14);
  const family = font || (useDisplay ? DISPLAY_FONT : BODY_FONT);
  const faceWeight = useDisplay && (weight === '300' || weight === '400') ? '400' : weight;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${italic ? 'italic ' : ''}${faceWeight} ${size}px ${family}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  // The shadow must use the same spacing as the letters, or a spaced heading
  // shows a second, narrower copy of itself behind the text.
  const chars = [...str];
  const widths = spacing ? chars.map((c) => ctx.measureText(c).width + spacing) : null;
  const total = widths ? widths.reduce((a, b) => a + b, 0) - spacing : 0;
  const startX = spacing ? (align === 'center' ? x - total / 2 : align === 'right' ? x - total : x) : x;
  const paint = (fill, dx, dy) => {
    ctx.fillStyle = fill;
    if (!widths) {
      ctx.textAlign = align;
      ctx.fillText(str, x + dx, y + dy);
      return;
    }
    ctx.textAlign = 'left';
    let cx = startX;
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cx + dx, y + dy);
      cx += widths[i];
    }
  };
  if (shadow) paint(shadow, 1.5, 2.5);
  paint(color, 0, 0);
  ctx.restore();
}

export function wrapText(ctx, str, maxWidth, size = 18, font = null) {
  ctx.save();
  ctx.font = `500 ${size}px ${font || BODY_FONT}`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}
