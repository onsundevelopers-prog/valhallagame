// The Peddler's Wares: a fully working shop for skins, weapon looks,
// dash effects, permanent charms and the Rune Nova ability.
// Purchases are stored in a small profile that survives New Oath.

import {
  W, H, TAU, clamp, text, wrapText, rrect, rgba, easeOutCubic, mixHex,
  DISPLAY_FONT, BODY_FONT,
} from './core.js';

const GOLD = '#d8bd86';
const BONE = '#efe6d2';
const CYAN = '#9fe8ff';
const SHARD = '#c9b6ff';
const EDGE = '#070a0d';
const DIM = 'rgba(176,190,200,0.58)';

// mixHex returns an rgb() string, so convert it back for translucent strokes.
function soft(hex, t, a) {
  const m = mixHex(hex, '#ffffff', t).match(/\d+/g) || [255, 255, 255];
  return `rgba(${m[0]},${m[1]},${m[2]},${a})`;
}

export const PROFILE_KEY = 'ragnarok-profile-v1';

// ------------------------------------------------------------------ items

export const SHOP_ITEMS = [
  {
    id: 'skin_ashwolf', name: 'Ashen Wolf', tag: 'SKIN', icon: 'skin', price: 10, slot: 'skin', value: 'ashwolf',
    subtitle: 'Skin · grey of the winter pack',
    desc: 'A wolf-pelt cloak and pale iron, worn by those who walked out of the white waste alone.',
    effect: "Changes the oath-keeper's armour, cloak and trim colours.",
    shortEffect: 'Appearance equipped.',
  },
  {
    id: 'axe_rune', name: 'Rune-Forged', tag: 'AXE', icon: 'axe', price: 12, slot: 'axe', value: 'rune',
    subtitle: 'Axe appearance · living runes',
    desc: 'The blade is cut with the same runes that cover the barrow stones. They answer when the axe swings.',
    effect: 'Tints the axe steel and lights its runes with cold cyan fire.',
    shortEffect: 'Axe appearance equipped.',
  },
  {
    id: 'skin_frostborn', name: 'Frostborn', tag: 'SKIN', icon: 'skin', price: 14, slot: 'skin', value: 'frostborn',
    subtitle: 'Skin · ice and silver',
    desc: 'Ice-blue wool, bright silver plates and a white beard touched by the northern cold.',
    effect: "Changes the oath-keeper's armour, cloak and trim colours.",
    shortEffect: 'Appearance equipped.',
  },
  {
    id: 'axe_gilded', name: 'Gilded', tag: 'AXE', icon: 'axe', price: 14, slot: 'axe', value: 'gilded',
    subtitle: 'Axe appearance · forge-gold',
    desc: 'A gift for a wealthy thane, or a bribe for a patient god. The gold has not dulled.',
    effect: 'Gives the axe a gold-inlaid blade and a warm forge glow.',
    shortEffect: 'Axe appearance equipped.',
  },
  {
    id: 'skin_bloodoath', name: 'Blood-Oath', tag: 'SKIN', icon: 'skin', price: 16, slot: 'skin', value: 'bloodoath',
    subtitle: 'Skin · ember and black iron',
    desc: 'Blackened armour with crimson trim. The old oath still burns somewhere under the soot.',
    effect: "Changes the oath-keeper's armour, cloak and trim colours.",
    shortEffect: 'Appearance equipped.',
  },
  {
    id: 'dash_ember', name: 'Ember Step', tag: 'DASH', icon: 'dash', price: 8, slot: 'dash', value: 'ember',
    subtitle: 'Dash effect · sparks',
    desc: 'Every quick step throws sparks from your heels, like a blade drawn across a whetstone.',
    effect: 'Dash ghosts and bursts glow orange with drifting embers.',
    shortEffect: 'Dash effect equipped.',
  },
  {
    id: 'dash_aurora', name: 'Aurora Step', tag: 'DASH', icon: 'dash', price: 10, slot: 'dash', value: 'aurora',
    subtitle: 'Dash effect · veil-light',
    desc: 'Light bends around the dash and trails behind it in green and violet ribbons.',
    effect: 'Dash ghosts and bursts shimmer with green-violet light.',
    shortEffect: 'Dash effect equipped.',
  },
  {
    id: 'charm_heart', name: 'Heart Rune', tag: 'CHARM', icon: 'heart', price: 18, slot: 'unlock', value: 'charm_heart',
    subtitle: 'Oath charm · permanent',
    desc: 'A palm-sized rune carved from red stone. It beats in time with your own heart and lends it one more beat.',
    effect: 'Permanently adds +1 maximum heart for every run.',
    shortEffect: 'Your heart grows stronger.',
  },
  {
    id: 'charm_mead', name: 'Deep Horn', tag: 'CHARM', icon: 'mead', price: 12, slot: 'unlock', value: 'charm_mead',
    subtitle: 'Oath charm · permanent',
    desc: 'An old war horn that never quite empties. One more mouthful of mead is one more breath.',
    effect: 'Permanently adds +1 mead capacity for every run.',
    shortEffect: 'Your mead horn runs deeper.',
  },
  {
    id: 'axe_satchel', name: 'Axe Satchel', tag: 'CHARM', icon: 'satchel', price: 14, slot: 'unlock', value: 'axe_satchel',
    subtitle: 'Oath charm · permanent',
    desc: 'A looped belt satchel with room for one more balanced throwing axe.',
    effect: 'Permanently lets you carry and throw one extra axe.',
    shortEffect: 'You can carry one more axe.',
  },
  {
    id: 'rune_nova', name: 'Rune Nova', tag: 'ABILITY', icon: 'nova', price: 24, slot: 'unlock', value: 'rune_nova',
    subtitle: 'Ability · charged blast',
    desc: 'A hard-won word of power. Gather your oath and let it out at once in a ring of light.',
    effect: 'Unlocks Rune Nova: press R (or the star button) to blast nearby foes. 9s recharge.',
    shortEffect: 'Rune Nova unlocked. Press R to cast.',
  },
];

const ITEM_BY_ID = new Map(SHOP_ITEMS.map((it) => [it.id, it]));
const COSMETIC_SLOTS = ['skin', 'axe', 'dash'];

const ICON_COLOR = {
  skin: '#d99272',
  axe: '#cfe4f2',
  dash: '#a5e8ff',
  heart: '#ff8fa3',
  mead: '#ffc96b',
  satchel: '#d8bd86',
  nova: '#c9b6ff',
};

// ------------------------------------------------------------------ profile

export function defaultProfile() {
  return { v: 1, owned: [], equipped: { skin: 'default', axe: 'steel', dash: 'steel' }, buys: 0 };
}

export function normalizeProfile(raw) {
  const out = defaultProfile();
  if (!raw || typeof raw !== 'object') return out;
  const ownedRaw = Array.isArray(raw.owned) ? raw.owned : [];
  out.owned = [...new Set(ownedRaw)].filter((id) => ITEM_BY_ID.has(id));
  const buys = Number(raw.buys);
  out.buys = Number.isFinite(buys) && buys > 0 ? Math.min(99999, Math.floor(buys)) : 0;
  const allowed = { skin: ['default'], axe: ['steel'], dash: ['steel'] };
  for (const it of SHOP_ITEMS) {
    if (out.owned.includes(it.id) && allowed[it.slot]) {
      if (!allowed[it.slot].includes(it.value)) allowed[it.slot].push(it.value);
    }
  }
  const eq = raw.equipped && typeof raw.equipped === 'object' ? raw.equipped : {};
  for (const slot of COSMETIC_SLOTS) {
    if (typeof eq[slot] === 'string' && allowed[slot].includes(eq[slot])) out.equipped[slot] = eq[slot];
  }
  return out;
}

export function loadProfile() {
  try {
    if (typeof localStorage === 'undefined') return defaultProfile();
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return defaultProfile();
    return normalizeProfile(JSON.parse(raw));
  } catch (e) {
    return defaultProfile();
  }
}

export function saveProfile(profile) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(PROFILE_KEY, JSON.stringify(normalizeProfile(profile)));
    return true;
  } catch (e) {
    return false;
  }
}

export function ownedCount(profile) {
  return normalizeProfile(profile).owned.length;
}

// ------------------------------------------------------------------ layout

const PX = 26;
const PY = 13;
const PW = 908;
const PH = 514;

const GRID = { x: 48, y: 102, w: 520, h: 346, cols: 2, rows: 6, gapX: 12, gapY: 7, cardH: 52 };
const CARD_W = (GRID.w - GRID.gapX) / 2;
const DETAIL = { x: 582, y: 102, w: 322, h: 346 };
const ACTION = { x: DETAIL.x + 22, y: DETAIL.y + DETAIL.h - 48, w: DETAIL.w - 44, h: 36 };
const CLOSE = { x: PX + PW - 98, y: PY + PH - 36, w: 72, h: 22 };
const SETTINGS_SAFE = { foot: PY + PH - 18 };
const FOOTER_LINE = 488;
const FEEDBACK_Y = 472;

function cardRect(i) {
  const col = i % GRID.cols;
  const row = Math.floor(i / GRID.cols);
  return {
    x: GRID.x + col * (CARD_W + GRID.gapX),
    y: GRID.y + row * (GRID.cardH + GRID.gapY),
    w: CARD_W,
    h: GRID.cardH,
  };
}

function inside(r, px, py) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

// ------------------------------------------------------------------ text

function fitText(ctx, str, maxW, size, opts = {}) {
  const { display = false, weight = '500', italic = false, spacing = 0 } = opts;
  const family = display ? DISPLAY_FONT : BODY_FONT;
  const s = String(str);
  ctx.save();
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${family}`;
  const measure = (value) => {
    if (!spacing) return ctx.measureText(value).width;
    const chars = [...value];
    return chars.reduce((a, c) => a + ctx.measureText(c).width + spacing, 0) - spacing;
  };
  if (measure(s) <= maxW) {
    ctx.restore();
    return s;
  }
  const ell = '...';
  let n = [...s].length;
  while (n > 1) {
    n -= 1;
    const test = [...s].slice(0, n).join('').replace(/[\s,.;:·-]+$/, '');
    if (measure(test + ell) <= maxW) {
      ctx.restore();
      return test + ell;
    }
  }
  ctx.restore();
  return ell;
}

function divider(ctx, x1, y, x2, alpha = 0.3) {
  ctx.save();
  const g = ctx.createLinearGradient(x1, y, x2, y);
  g.addColorStop(0, rgba(GOLD, 0));
  g.addColorStop(0.5, rgba(GOLD, alpha));
  g.addColorStop(1, rgba(GOLD, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x1, y, x2 - x1, 1);
  ctx.restore();
}

function diamond(ctx, x, y, r, fill, stroke = null, lw = 1) {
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
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function panel(ctx, x, y, w, h, alpha = 0.95) {
  ctx.save();
  rrect(ctx, x, y, w, h, 4);
  ctx.clip();
  const base = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
  base.addColorStop(0, rgba('#111b27', alpha));
  base.addColorStop(0.45, rgba('#0a1018', Math.min(1, alpha + 0.02)));
  base.addColorStop(1, rgba('#05080d', Math.min(1, alpha + 0.04)));
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  const sheen = ctx.createLinearGradient(x, y, x, y + 70);
  sheen.addColorStop(0, 'rgba(216,189,134,0.12)');
  sheen.addColorStop(1, 'rgba(216,189,134,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, 70);
  const side = ctx.createLinearGradient(x, y, x + w, y);
  side.addColorStop(0, 'rgba(0,0,0,0.2)');
  side.addColorStop(0.2, 'rgba(0,0,0,0)');
  side.addColorStop(0.8, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,0.26)');
  ctx.fillStyle = side;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.save();
  rrect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 4);
  ctx.strokeStyle = 'rgba(216,189,134,0.34)';
  ctx.lineWidth = 1;
  ctx.stroke();
  rrect(ctx, x + 5.5, y + 5.5, w - 11, h - 11, 2);
  ctx.strokeStyle = 'rgba(216,189,134,0.1)';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,207,154,0.85)';
  ctx.lineWidth = 1.6;
  const c = 14;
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

function ornament(ctx, x, y, w, color = GOLD, alpha = 0.65) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const g = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.5, rgba(color, 0.9));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - w / 2, y - 0.5, w, 1);
  ctx.fillStyle = rgba('#0a1018', 0.95);
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, TAU);
  ctx.fill();
  diamond(ctx, x, y, 5, null, color, 1);
  ctx.fillStyle = rgba(color, 0.85);
  ctx.fillRect(x - 1, y - 1, 2, 2);
  ctx.restore();
}

// ------------------------------------------------------------------ icons

function drawIcon(ctx, cx, cy, size, icon, color, opts = {}) {
  const { glow = 0, t = 0 } = opts;
  const k = size / 32;
  const light = mixHex(color, '#ffffff', 0.5);
  const lite = mixHex(color, '#ffffff', 0.26);
  const dark = mixHex(color, '#000000', 0.52);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (glow > 0) {
    ctx.shadowColor = rgba(color, 0.7 * Math.min(1, glow));
    ctx.shadowBlur = 12 * glow;
  }
  if (icon === 'skin') {
    // wolf-pelt hood and shoulders
    const body = ctx.createLinearGradient(-11, -13, 10, 13);
    body.addColorStop(0, light);
    body.addColorStop(0.45, color);
    body.addColorStop(1, dark);
    ctx.beginPath();
    ctx.moveTo(-11, 13);
    ctx.quadraticCurveTo(-14, 0, -8, -9);
    ctx.quadraticCurveTo(-3, -15, 3, -14);
    ctx.quadraticCurveTo(9, -12, 9, -4);
    ctx.lineTo(13, 13);
    ctx.closePath();
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // hood opening
    ctx.beginPath();
    ctx.ellipse(0, -5, 4.6, 6.2, -0.1, 0, TAU);
    ctx.fillStyle = 'rgba(9,13,19,0.92)';
    ctx.fill();
    ctx.strokeStyle = soft(color, 0.5, 0.6);
    ctx.lineWidth = 1;
    ctx.stroke();
    // face glint inside the hood
    ctx.fillStyle = rgba(BONE, 0.82);
    ctx.beginPath();
    ctx.ellipse(0.6, -4.2, 2.1, 2.7, 0, 0, TAU);
    ctx.fill();
    // fur mantle
    ctx.beginPath();
    ctx.moveTo(-11, 2);
    ctx.lineTo(-7, -1);
    ctx.lineTo(-5, 3);
    ctx.lineTo(-2, 0);
    ctx.lineTo(1, 4);
    ctx.lineTo(4, 0);
    ctx.lineTo(8, 3);
    ctx.lineTo(10, 0);
    ctx.strokeStyle = rgba('#f4ead2', 0.82);
    ctx.lineWidth = 2;
    ctx.stroke();
    // clasp
    diamond(ctx, 0, 7, 3.2, GOLD, EDGE, 0.8);
  } else if (icon === 'axe') {
    // bearded axe, angled
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-10, 13);
    ctx.lineTo(6, -8);
    ctx.stroke();
    ctx.strokeStyle = '#a07c52';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, 13);
    ctx.lineTo(6, -8);
    ctx.stroke();
    const blade = () => {
      ctx.beginPath();
      ctx.moveTo(2, -12);
      ctx.quadraticCurveTo(13, -13, 15, -3);
      ctx.quadraticCurveTo(14, 5, 8, 8);
      ctx.quadraticCurveTo(8, 1, 2, -3);
      ctx.closePath();
    };
    blade();
    const bg = ctx.createLinearGradient(3, -12, 14, 6);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.45, color);
    bg.addColorStop(1, dark);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // rune on the cheek
    ctx.strokeStyle = rgba('#ffffff', 0.8);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(7, -7);
    ctx.lineTo(10, -5);
    ctx.lineTo(7, -2);
    ctx.stroke();
    // back spike
    ctx.beginPath();
    ctx.moveTo(2, -11);
    ctx.lineTo(-4, -9);
    ctx.lineTo(1, -6);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.stroke();
  } else if (icon === 'dash') {
    // sweeping speed chevrons and a comet head
    const chev = (ox, oy, s, alpha) => {
      ctx.strokeStyle = EDGE;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ox - 7 * s, oy - 5 * s);
      ctx.lineTo(ox + 2 * s, oy);
      ctx.lineTo(ox - 7 * s, oy + 5 * s);
      ctx.stroke();
      ctx.strokeStyle = soft(color, 0.26, alpha);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox - 7 * s, oy - 5 * s);
      ctx.lineTo(ox + 2 * s, oy);
      ctx.lineTo(ox - 7 * s, oy + 5 * s);
      ctx.stroke();
    };
    chev(-9, -7, 0.8, 0.5);
    chev(-5, 0, 0.95, 0.78);
    chev(0, 7, 0.8, 0.55);
    ctx.beginPath();
    ctx.arc(9, -1, 4.4 + Math.sin(t * 4) * 0.4, 0, TAU);
    const cg = ctx.createRadialGradient(7.5, -2.5, 0.6, 9, -1, 5);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.55, light);
    cg.addColorStop(1, rgba(color, 0.15));
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (icon === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.bezierCurveTo(-9, 6, -15, 0, -13, -6);
    ctx.bezierCurveTo(-11, -12, -3, -12, 0, -6);
    ctx.bezierCurveTo(3, -12, 11, -12, 13, -6);
    ctx.bezierCurveTo(15, 0, 9, 6, 0, 13);
    ctx.closePath();
    const hg = ctx.createLinearGradient(-10, -11, 8, 13);
    hg.addColorStop(0, light);
    hg.addColorStop(0.4, color);
    hg.addColorStop(1, dark);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    diamond(ctx, 0, 0, 4.2, rgba('#2a0b12', 0.55), rgba('#fff1e4', 0.8), 1.1);
    ctx.strokeStyle = rgba('#fff1e4', 0.75);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(0, 3);
    ctx.moveTo(-3, 0);
    ctx.lineTo(3, 0);
    ctx.stroke();
  } else if (icon === 'mead') {
    // curved drinking horn with rim and drops
    ctx.beginPath();
    ctx.moveTo(-11, -10);
    ctx.bezierCurveTo(-7, 3, 0, 11, 13, 8);
    ctx.bezierCurveTo(8, 5, 6, -2, 4, -10);
    ctx.closePath();
    const mg = ctx.createLinearGradient(-10, -10, 10, 10);
    mg.addColorStop(0, light);
    mg.addColorStop(0.45, color);
    mg.addColorStop(1, dark);
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // rim
    ctx.beginPath();
    ctx.ellipse(-3.5, -10, 7.8, 2.8, 0.08, 0, TAU);
    ctx.fillStyle = '#e8d7ac';
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-3.5, -10, 5.2, 1.5, 0.08, 0, TAU);
    ctx.fillStyle = 'rgba(255,205,120,0.75)';
    ctx.fill();
    // bands
    ctx.strokeStyle = rgba('#2a1a10', 0.65);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(2, -4);
    ctx.quadraticCurveTo(4, 0, 6, 2);
    ctx.moveTo(-2, 1);
    ctx.quadraticCurveTo(0, 4, 2, 5);
    ctx.stroke();
    // drop
    ctx.beginPath();
    ctx.arc(11, 13.5 + Math.sin(t * 3) * 0.6, 1.6, 0, TAU);
    ctx.fillStyle = soft(color, 0.5, 0.85);
    ctx.fill();
  } else if (icon === 'satchel') {
    // strap
    ctx.strokeStyle = '#5a4028';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.quadraticCurveTo(0, -17, 9, -3);
    ctx.stroke();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-10.1, -3);
    ctx.quadraticCurveTo(0, -18.6, 11.1, -3);
    ctx.stroke();
    // bag body
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.quadraticCurveTo(-13, 12, -3, 13.5);
    ctx.lineTo(4, 13.5);
    ctx.quadraticCurveTo(13, 12, 10, -2);
    ctx.closePath();
    const sg = ctx.createLinearGradient(-10, -4, 10, 14);
    sg.addColorStop(0, mixHex(color, '#ffffff', 0.22));
    sg.addColorStop(0.5, color);
    sg.addColorStop(1, dark);
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // flap
    ctx.beginPath();
    ctx.moveTo(-11, -4);
    ctx.quadraticCurveTo(0, -10, 11, -4);
    ctx.lineTo(9, 3.5);
    ctx.quadraticCurveTo(0, 0, -9, 3.5);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    diamond(ctx, 0, 2.2, 3, '#f0d48f', EDGE, 0.9);
    // tiny axe heads tucked behind the flap
    ctx.strokeStyle = rgba('#cfe4f2', 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5.5, -13);
    ctx.lineTo(-9, -8);
    ctx.moveTo(5.5, -13);
    ctx.lineTo(9, -8);
    ctx.stroke();
  } else {
    // nova: eight-point star with orbit ring
    ctx.save();
    ctx.rotate(Math.sin(t * 1.4) * 0.12);
    const pts = 8;
    ctx.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const a = (i / (pts * 2)) * TAU - Math.PI / 2;
      const r = i % 2 === 0 ? 14.5 : 5.2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const ng = ctx.createRadialGradient(0, 0, 1, 0, 0, 15);
    ng.addColorStop(0, '#ffffff');
    ng.addColorStop(0.4, light);
    ng.addColorStop(1, color);
    ctx.fillStyle = ng;
    ctx.fill();
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, 15.6, 0.3, 2.5);
    ctx.strokeStyle = soft(color, 0.26, 0.65);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 15.6, 3.4, 5.6);
    ctx.stroke();
    diamond(ctx, 0, 0, 3.1, '#12101e', rgba('#ffffff', 0.85), 1);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ screen

export class ShopScreen {
  constructor() {
    this.t = 0;
    this.opened = 0;
    this.sel = 0;
    this.hover = -1;
    this.profile = defaultProfile();
    this.returnMode = 'play';
    this.confirmId = null;
    this.feedback = null;
    this.sparks = [];
    this.shake = 0;
    this.buyFlash = 0;
  }

  open(profile, returnMode = 'play') {
    let target = profile;
    if (!target || typeof target !== 'object') target = loadProfile();
    const norm = normalizeProfile(target);
    // Keep the caller's object identity so the game sees purchases at once.
    Object.assign(target, norm);
    this.profile = target;
    this.returnMode = returnMode || 'play';
    this.t = 0;
    this.opened = 0;
    this.sel = 0;
    this.hover = -1;
    this.confirmId = null;
    this.feedback = null;
    this.sparks = [];
    this.shake = 0;
    this.buyFlash = 0;
    return this;
  }

  say(textValue, tone = 'neutral') {
    this.feedback = { text: textValue, tone, t: 0 };
  }

  cardAt(px, py) {
    for (let i = 0; i < SHOP_ITEMS.length; i++) {
      if (inside(cardRect(i), px, py)) return i;
    }
    return -1;
  }

  moveSel(dc, dr, sfx) {
    const row = Math.floor(this.sel / GRID.cols);
    const col = this.sel % GRID.cols;
    let nr = row;
    let nc = col;
    if (dr !== 0) {
      nr = clamp(row + dr, 0, GRID.rows - 1);
      if (nr === GRID.rows - 1 && nc === 1) nc = 0;
    } else if (dc !== 0) {
      nc = clamp(col + dc, 0, GRID.cols - 1);
    }
    let idx = nr * GRID.cols + nc;
    if (idx >= SHOP_ITEMS.length) idx = SHOP_ITEMS.length - 1;
    if (idx !== this.sel) {
      this.sel = idx;
      this.confirmId = null;
      sfx('ui');
    }
  }

  isOwned(item) {
    return this.profile.owned.includes(item.id);
  }

  actionState(item, shards) {
    const owned = this.isOwned(item);
    const cosmetic = item.slot !== 'unlock';
    if (owned) {
      if (cosmetic) {
        if (this.profile.equipped[item.slot] === item.value) {
          return { kind: 'equipped', tone: 'cyan', primary: 'EQUIPPED', sub: 'currently worn' };
        }
        return { kind: 'equip', tone: 'gold', primary: 'EQUIP', sub: 'wear this appearance now' };
      }
      return { kind: 'owned', tone: 'cyan', primary: 'OWNED', sub: 'active in every run' };
    }
    if (shards >= item.price) {
      const confirming = this.confirmId === item.id;
      return {
        kind: 'buy',
        tone: 'gold',
        confirm: confirming,
        primary: confirming ? `CONFIRM  ·  ${item.price} SHARDS` : `BUY FOR ${item.price} SHARDS`,
        sub: confirming ? 'press again to seal the bargain' : 'click or press ENTER',
      };
    }
    const need = item.price - shards;
    return {
      kind: 'locked',
      tone: 'red',
      primary: 'NOT ENOUGH SHARDS',
      sub: `need ${need} more shard${need === 1 ? '' : 's'}`,
    };
  }

  spawnSparks(count, color) {
    const cx = DETAIL.x + DETAIL.w / 2;
    const cy = DETAIL.y + 54;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = 24 + Math.random() * 95;
      const life = 0.45 + Math.random() * 0.55;
      this.sparks.push({
        x: cx + Math.cos(a) * 6,
        y: cy + Math.sin(a) * 6,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 18,
        life,
        max: life,
        size: 1.4 + Math.random() * 2.2,
        color,
      });
    }
  }

  act(item, game, sfx) {
    if (!item || !game) return;
    const p = this.profile;
    const owned = this.isOwned(item);
    const cosmetic = item.slot !== 'unlock';
    const color = ICON_COLOR[item.icon] || GOLD;

    if (owned) {
      if (cosmetic) {
        if (p.equipped[item.slot] === item.value) {
          this.say(`${item.name} is already equipped.`, 'info');
          sfx('ui');
          return;
        }
        p.equipped[item.slot] = item.value;
        if (typeof game.equipPlayerLooks === 'function') game.equipPlayerLooks(p);
        saveProfile(p);
        this.say(`${item.name} equipped.`, 'good');
        sfx('uiSelect');
        this.spawnSparks(9, color);
      } else {
        this.say(`${item.name} is already owned and active.`, 'info');
        sfx('ui');
      }
      return;
    }

    const shards = Math.max(0, Math.floor(Number(game.shards) || 0));
    if (shards < item.price) {
      this.confirmId = null;
      this.shake = 0.3;
      const need = item.price - shards;
      this.say(`Not enough shards. You need ${need} more.`, 'bad');
      sfx('sealed');
      return;
    }

    if (this.confirmId !== item.id) {
      this.confirmId = item.id;
      this.say(`Confirm purchase: ${item.name} for ${item.price} shards. Press again to buy.`, 'info');
      sfx('ui');
      return;
    }

    // Second confirmation: complete the purchase.
    this.confirmId = null;
    game.shards = shards - item.price;
    if (!p.owned.includes(item.id)) p.owned.push(item.id);
    p.buys = Math.min(99999, (Number(p.buys) || 0) + 1);
    if (cosmetic) {
      p.equipped[item.slot] = item.value;
      if (typeof game.equipPlayerLooks === 'function') game.equipPlayerLooks(p);
      this.say(`${item.name} purchased and equipped.`, 'good');
    } else {
      if (typeof game.applyShopPurchase === 'function') game.applyShopPurchase(item, p);
      this.say(`${item.name} purchased. ${item.shortEffect || ''}`.trim(), 'good');
    }
    saveProfile(p);
    if (typeof game.onProgress === 'function') game.onProgress();
    sfx('pickup');
    this.spawnSparks(26, color);
    this.buyFlash = 0.5;
  }

  update(dt, game, Input, Audio) {
    if (!this.profile) return null;
    const step = clamp(dt || 0, 0, 0.1);
    this.t += step;
    this.opened = Math.min(1, this.opened + step * 4.5);
    this.shake = Math.max(0, this.shake - step);
    this.buyFlash = Math.max(0, this.buyFlash - step);
    if (this.feedback) {
      this.feedback.t += step;
      if (this.feedback.t > 3.8) this.feedback = null;
    }
    for (const s of this.sparks) {
      s.life -= step;
      s.x += s.vx * step;
      s.y += s.vy * step;
      s.vy += 95 * step;
      s.vx *= 1 - Math.min(0.9, step * 1.6);
    }
    if (this.sparks.length) this.sparks = this.sparks.filter((s) => s.life > 0);

    const sfx = (name) => {
      try {
        if (Audio && typeof Audio.play === 'function') Audio.play(name);
      } catch (e) { /* audio is optional */ }
    };
    if (!Input) return null;
    const pointer = Input.pointer || { x: -1, y: -1, justClicked: false };
    this.hover = this.cardAt(pointer.x, pointer.y);

    if (Input.justPressed('back') || Input.justPressed('pause')) {
      sfx('ui');
      return 'close';
    }

    const item = SHOP_ITEMS[this.sel] || SHOP_ITEMS[0];

    if (pointer.justClicked) {
      if (inside(CLOSE, pointer.x, pointer.y)) {
        sfx('ui');
        return 'close';
      }
      if (inside(ACTION, pointer.x, pointer.y)) {
        this.act(item, game, sfx);
        return null;
      }
      const hit = this.cardAt(pointer.x, pointer.y);
      if (hit >= 0) {
        if (hit !== this.sel) {
          this.sel = hit;
          this.confirmId = null;
          sfx('ui');
        } else {
          this.act(SHOP_ITEMS[hit], game, sfx);
        }
        return null;
      }
      // A click outside the grid and action cancels a pending confirmation.
      if (this.confirmId) {
        this.confirmId = null;
        this.say('Purchase cancelled.', 'neutral');
        sfx('ui');
      }
    }

    if (Input.justPressed('left')) this.moveSel(-1, 0, sfx);
    if (Input.justPressed('right')) this.moveSel(1, 0, sfx);
    if (Input.justPressed('up')) this.moveSel(0, -1, sfx);
    if (Input.justPressed('down')) this.moveSel(0, 1, sfx);
    if (Input.justPressed('confirm') || Input.justPressed('interact')) {
      this.act(SHOP_ITEMS[this.sel], game, sfx);
    }
    return null;
  }

  drawCard(ctx, item, i, shards, selItem) {
    const r = cardRect(i);
    const active = i === this.sel;
    const hovered = i === this.hover && !active;
    const owned = this.isOwned(item);
    const equipped = owned && item.slot !== 'unlock' && this.profile.equipped[item.slot] === item.value;
    const affordable = shards >= item.price;
    const color = ICON_COLOR[item.icon] || GOLD;
    const locked = !owned && !affordable;

    ctx.save();
    if (active) {
      const pulse = 0.55 + Math.sin(this.t * 3.2) * 0.2;
      rrect(ctx, r.x, r.y, r.w, r.h, 3);
      const bg = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
      bg.addColorStop(0, 'rgba(46,54,62,0.95)');
      bg.addColorStop(0.55, 'rgba(22,30,38,0.95)');
      bg.addColorStop(1, 'rgba(12,18,25,0.95)');
      ctx.fillStyle = bg;
      ctx.fill();
      const edge = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y);
      edge.addColorStop(0, rgba('#ffe3a8', 0.85 + pulse * 0.15));
      edge.addColorStop(0.6, rgba(GOLD, 0.35));
      edge.addColorStop(1, rgba(GOLD, 0.18));
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = rgba('#ffe3a8', 0.9);
      ctx.fillRect(r.x, r.y + 4, 2.5, r.h - 8);
      diamond(ctx, r.x - 0.5, r.y + r.h / 2, 4.2 + pulse, rgba('#ffe3a8', 0.95), null);
    } else {
      rrect(ctx, r.x, r.y, r.w, r.h, 3);
      const bg = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
      bg.addColorStop(0, owned ? 'rgba(20,30,38,0.82)' : 'rgba(13,20,28,0.8)');
      bg.addColorStop(1, 'rgba(7,11,16,0.82)');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = hovered ? rgba(GOLD, 0.55) : owned ? 'rgba(159,232,255,0.24)' : 'rgba(216,189,134,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // icon frame
    const ix = r.x + 26;
    const iy = r.y + r.h / 2;
    rrect(ctx, ix - 17, iy - 17, 34, 34, 2);
    const ig = ctx.createLinearGradient(ix - 17, iy - 17, ix + 17, iy + 17);
    ig.addColorStop(0, 'rgba(28,40,52,0.95)');
    ig.addColorStop(1, 'rgba(7,11,16,0.95)');
    ctx.fillStyle = ig;
    ctx.fill();
    ctx.strokeStyle = active ? rgba(GOLD, 0.75) : rgba(GOLD, 0.22);
    ctx.lineWidth = 1;
    ctx.stroke();
    // faint category glow behind icon
    const glow = ctx.createRadialGradient(ix, iy, 1, ix, iy, 24);
    glow.addColorStop(0, rgba(color, active ? 0.24 : 0.12));
    glow.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(ix - 24, iy - 24, 48, 48);
    drawIcon(ctx, ix, iy, 26, item.icon, color, { glow: active ? 0.55 : 0, t: this.t });

    // name
    const nameMax = r.w - 52 - 48;
    const nm = fitText(ctx, item.name, nameMax, 14.5, { display: true, weight: active ? '600' : '500', spacing: 0.7 });
    text(ctx, nm, r.x + 52, r.y + 22, {
      size: 14.5, color: active ? '#fff3dc' : owned ? 'rgba(235,229,216,0.92)' : locked ? 'rgba(200,198,192,0.72)' : 'rgba(232,226,214,0.9)',
      display: true, weight: active ? '600' : '500', spacing: 0.7,
    });

    // price, top right, for unowned items
    if (!owned) {
      const priceCol = affordable ? (active ? '#ffe9bd' : 'rgba(232,218,186,0.88)') : 'rgba(255,138,128,0.82)';
      const num = String(item.price);
      text(ctx, num, r.x + r.w - 11, r.y + 22, { size: 13, align: 'right', color: priceCol, display: true, weight: '600' });
      ctx.save();
      ctx.font = `600 13px ${DISPLAY_FONT}`;
      const nw = ctx.measureText(num).width;
      ctx.restore();
      diamond(ctx, r.x + r.w - 18 - nw, r.y + 17, 3.4, affordable ? SHARD : 'rgba(255,138,128,0.7)', null);
    } else if (equipped) {
      // small equipped mark on the right of the name line
      diamond(ctx, r.x + r.w - 15, r.y + 17, 3.6, CYAN, 'rgba(255,255,255,0.6)', 0.8);
    }

    // category tag and status line
    text(ctx, item.tag, r.x + 52, r.y + 40, { size: 8.5, color: 'rgba(216,189,134,0.56)', spacing: 1.5, display: true });
    let status = 'PURCHASABLE';
    let statusCol = '#ffe3a8';
    if (equipped) { status = 'EQUIPPED'; statusCol = CYAN; }
    else if (owned) { status = 'OWNED'; statusCol = 'rgba(159,232,255,0.8)'; }
    else if (locked) { status = 'LOCKED'; statusCol = 'rgba(255,142,132,0.86)'; }
    else if (active) { status = 'PURCHASABLE'; statusCol = '#ffe9bd'; }
    text(ctx, status, r.x + r.w - 11, r.y + 40, { size: 8.5, align: 'right', color: statusCol, spacing: 1.5, display: true });
    ctx.restore();
  }

  draw(ctx, game) {
    const p = this.profile || defaultProfile();
    const shards = Math.max(0, Math.floor(Number(game && game.shards) || 0));
    const openK = easeOutCubic(clamp(this.opened, 0, 1));
    const item = SHOP_ITEMS[this.sel] || SHOP_ITEMS[0];
    const color = ICON_COLOR[item.icon] || GOLD;

    ctx.save();
    // dim the world behind the wares
    ctx.fillStyle = `rgba(3,5,9,${0.84 * openK})`;
    ctx.fillRect(0, 0, W, H);
    const amb = ctx.createRadialGradient(W * 0.5, H * 0.44, 40, W * 0.5, H * 0.5, 560);
    amb.addColorStop(0, `rgba(150,130,90,${0.1 * openK})`);
    amb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = amb;
    ctx.fillRect(0, 0, W, H);

    ctx.globalAlpha = openK;
    ctx.translate(0, (1 - openK) * 12);

    panel(ctx, PX, PY, PW, PH, 0.95);

    // ---------------------------------------------------------- header
    text(ctx, "THE PEDDLER'S WARES", PX + 30, PY + 39, {
      size: 24, color: BONE, spacing: 4.6, weight: '600', display: true, shadow: 'rgba(0,0,0,0.8)',
    });
    text(ctx, 'Shards buy what the living still need.', PX + 31, PY + 59, {
      size: 14, color: 'rgba(216,189,134,0.72)', italic: true, spacing: 0.4,
    });

    // wallet
    const walletX = PX + PW - 30;
    text(ctx, 'SHARDS', walletX, PY + 24, {
      size: 9, align: 'right', color: 'rgba(216,189,134,0.62)', spacing: 2.4, display: true,
    });
    const shardStr = String(shards);
    ctx.save();
    ctx.font = `600 25px ${DISPLAY_FONT}`;
    const sw = ctx.measureText(shardStr).width;
    ctx.restore();
    text(ctx, shardStr, walletX, PY + 50, {
      size: 25, align: 'right', color: '#f4ebd8', weight: '600', display: true, shadow: 'rgba(0,0,0,0.8)',
    });
    const sxp = walletX - sw - 17;
    ctx.save();
    ctx.shadowColor = rgba(SHARD, 0.7);
    ctx.shadowBlur = 9 + Math.sin(this.t * 2.8) * 3;
    diamond(ctx, sxp, PY + 41, 7, rgba(SHARD, 0.92), 'rgba(255,255,255,0.7)', 1.1);
    ctx.restore();
    diamond(ctx, sxp, PY + 41, 3.2, 'rgba(255,255,255,0.55)', null);

    divider(ctx, PX + 24, PY + 78, PX + PW - 24, 0.34);

    // ---------------------------------------------------------- item grid
    for (let i = 0; i < SHOP_ITEMS.length; i++) {
      this.drawCard(ctx, SHOP_ITEMS[i], i, shards, item);
    }

    // ---------------------------------------------------------- detail panel
    ctx.save();
    rrect(ctx, DETAIL.x, DETAIL.y, DETAIL.w, DETAIL.h, 3);
    ctx.clip();
    const dg = ctx.createLinearGradient(DETAIL.x, DETAIL.y, DETAIL.x + DETAIL.w * 0.4, DETAIL.y + DETAIL.h);
    dg.addColorStop(0, 'rgba(20,30,40,0.86)');
    dg.addColorStop(0.5, 'rgba(10,16,23,0.9)');
    dg.addColorStop(1, 'rgba(5,8,13,0.92)');
    ctx.fillStyle = dg;
    ctx.fillRect(DETAIL.x, DETAIL.y, DETAIL.w, DETAIL.h);
    // category aura behind the preview
    const pcy = DETAIL.y + 54;
    const aura = ctx.createRadialGradient(DETAIL.x + DETAIL.w / 2, pcy, 4, DETAIL.x + DETAIL.w / 2, pcy, 120);
    aura.addColorStop(0, rgba(color, 0.2 + Math.sin(this.t * 2.4) * 0.04));
    aura.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = aura;
    ctx.fillRect(DETAIL.x, DETAIL.y, DETAIL.w, 140);
    ctx.restore();
    ctx.save();
    rrect(ctx, DETAIL.x + 0.5, DETAIL.y + 0.5, DETAIL.w - 1, DETAIL.h - 1, 3);
    ctx.strokeStyle = rgba(GOLD, 0.24);
    ctx.lineWidth = 1;
    ctx.stroke();
    rrect(ctx, DETAIL.x + 4.5, DETAIL.y + 4.5, DETAIL.w - 9, DETAIL.h - 9, 2);
    ctx.strokeStyle = rgba(GOLD, 0.07);
    ctx.stroke();
    ctx.restore();

    const dcx = DETAIL.x + DETAIL.w / 2;
    // preview medallion
    ctx.save();
    ctx.translate(dcx, pcy);
    const ringR = 34;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, TAU);
    const mg = ctx.createRadialGradient(0, -8, 3, 0, 0, ringR);
    mg.addColorStop(0, 'rgba(34,48,62,0.95)');
    mg.addColorStop(1, 'rgba(7,11,16,0.95)');
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.strokeStyle = rgba(GOLD, 0.55);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, ringR + 4.5, this.t * 0.25, this.t * 0.25 + 1.1);
    ctx.strokeStyle = rgba(GOLD, 0.35);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, ringR + 4.5, this.t * 0.25 + Math.PI, this.t * 0.25 + Math.PI + 1.1);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = i * (TAU / 4) + Math.PI / 4;
      diamond(ctx, Math.cos(a) * (ringR + 4.5), Math.sin(a) * (ringR + 4.5), 2.6, rgba(GOLD, 0.7), null);
    }
    ctx.restore();
    drawIcon(ctx, dcx, pcy + Math.sin(this.t * 2) * 1.4, 52, item.icon, color, {
      glow: 0.7 + (this.buyFlash > 0 ? this.buyFlash : 0) + Math.sin(this.t * 2.6) * 0.12, t: this.t,
    });

    // name + subtitle
    text(ctx, fitText(ctx, item.name, DETAIL.w - 40, 21, { display: true, weight: '600', spacing: 2 }), dcx, DETAIL.y + 114, {
      size: 21, align: 'center', color: BONE, display: true, weight: '600', spacing: 2, shadow: 'rgba(0,0,0,0.75)',
    });
    text(ctx, fitText(ctx, item.subtitle, DETAIL.w - 44, 13.5, { italic: true }), dcx, DETAIL.y + 133, {
      size: 13.5, align: 'center', color: 'rgba(216,189,134,0.72)', italic: true,
    });
    divider(ctx, DETAIL.x + 22, DETAIL.y + 143, DETAIL.x + DETAIL.w - 22, 0.28);

    // description
    const descLines = wrapText(ctx, item.desc, DETAIL.w - 52, 15).slice(0, 3);
    descLines.forEach((row, i) => {
      text(ctx, row, dcx, DETAIL.y + 166 + i * 18.5, {
        size: 15, align: 'center', color: 'rgba(232,226,214,0.86)', italic: true,
      });
    });

    // effect strip
    const ex = DETAIL.x + 18;
    const ey = DETAIL.y + 224;
    const ew = DETAIL.w - 36;
    ctx.fillStyle = 'rgba(159,232,255,0.055)';
    rrect(ctx, ex, ey, ew, 56, 2);
    ctx.fill();
    ctx.fillStyle = rgba(CYAN, 0.55);
    ctx.fillRect(ex, ey + 6, 2, 44);
    text(ctx, 'EFFECT', ex + 12, ey + 15, { size: 8.5, color: rgba(CYAN, 0.75), spacing: 2, display: true });
    const effectLines = wrapText(ctx, item.effect, ew - 24, 13).slice(0, 2);
    effectLines.forEach((row, i) => {
      text(ctx, row, ex + 12, ey + 32 + i * 15, { size: 13, color: 'rgba(224,238,242,0.9)' });
    });

    // action button
    const st = this.actionState(item, shards);
    const shakeDx = this.shake > 0 ? Math.sin(this.shake * 70) * this.shake * 16 : 0;
    ctx.save();
    ctx.translate(shakeDx, 0);
    const enabled = st.tone === 'gold';
    const pulse = 0.6 + Math.sin(this.t * 4) * 0.25;
    rrect(ctx, ACTION.x, ACTION.y, ACTION.w, ACTION.h, 2);
    if (enabled) {
      const bg = ctx.createLinearGradient(ACTION.x, 0, ACTION.x + ACTION.w, 0);
      if (st.confirm) {
        bg.addColorStop(0, 'rgba(216,189,134,0.1)');
        bg.addColorStop(0.5, `rgba(255,214,140,${0.24 + pulse * 0.12})`);
        bg.addColorStop(1, 'rgba(216,189,134,0.1)');
      } else {
        bg.addColorStop(0, 'rgba(216,189,134,0.07)');
        bg.addColorStop(0.5, `rgba(216,189,134,${0.15 + pulse * 0.06})`);
        bg.addColorStop(1, 'rgba(216,189,134,0.07)');
      }
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = rgba(st.confirm ? '#ffe0a0' : '#e8cf9a', 0.62 + pulse * 0.32);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // corner ticks
      ctx.strokeStyle = rgba('#ffe9bd', 0.85);
      ctx.lineWidth = 1.4;
      for (const [cx, cy, dx, dy] of [
        [ACTION.x + 1, ACTION.y + 1, 1, 1], [ACTION.x + ACTION.w - 1, ACTION.y + 1, -1, 1],
        [ACTION.x + 1, ACTION.y + ACTION.h - 1, 1, -1], [ACTION.x + ACTION.w - 1, ACTION.y + ACTION.h - 1, -1, -1],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * 7, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * 7);
        ctx.stroke();
      }
      diamond(ctx, ACTION.x + 18, ACTION.y + 16, 4.2 + pulse * 1.1, rgba('#ffe3a8', 0.95), null);
      diamond(ctx, ACTION.x + ACTION.w - 18, ACTION.y + 16, 4.2 + pulse * 1.1, rgba('#ffe3a8', 0.95), null);
    } else {
      ctx.fillStyle = st.tone === 'red' ? 'rgba(42,16,18,0.6)' : 'rgba(14,26,34,0.62)';
      ctx.fill();
      ctx.strokeStyle = st.tone === 'red' ? 'rgba(255,138,128,0.42)' : 'rgba(159,232,255,0.34)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    const primaryCol = enabled ? '#fff3d9' : st.tone === 'red' ? 'rgba(255,176,166,0.9)' : 'rgba(190,230,245,0.82)';
    const label = fitText(ctx, st.primary, ACTION.w - 54, 11.5, { display: true, weight: enabled ? '600' : '500', spacing: 1.6 });
    text(ctx, label, ACTION.x + ACTION.w / 2, ACTION.y + 15, {
      size: 11.5, align: 'center', color: primaryCol, display: true, weight: enabled ? '600' : '500', spacing: 1.6,
    });
    text(ctx, fitText(ctx, st.sub, ACTION.w - 30, 11.5, { italic: true }), ACTION.x + ACTION.w / 2, ACTION.y + 28.5, {
      size: 11.5, align: 'center',
      color: enabled ? 'rgba(232,220,196,0.64)' : st.tone === 'red' ? 'rgba(255,160,150,0.56)' : 'rgba(170,205,220,0.5)',
      italic: true,
    });
    ctx.restore();

    // ---------------------------------------------------------- sparks + feedback
    for (const s of this.sparks) {
      const a = clamp(s.life / s.max, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = openK * a;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (0.5 + a * 0.7), 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    if (this.feedback) {
      const fb = this.feedback;
      const fadeIn = clamp(fb.t / 0.18, 0, 1);
      const fadeOut = clamp((3.8 - fb.t) / 0.5, 0, 1);
      const a = Math.min(fadeIn, fadeOut);
      const col = fb.tone === 'good' ? '#ffe3a8' : fb.tone === 'bad' ? '#ffb0a0' : fb.tone === 'info' ? '#bfe1ee' : '#d8d2c4';
      const msg = fitText(ctx, fb.text, 760, 15.5, { italic: true });
      ctx.save();
      ctx.globalAlpha = openK * a;
      ctx.font = `italic 500 15.5px ${BODY_FONT}`;
      const tw = ctx.measureText(msg).width;
      ctx.fillStyle = 'rgba(4,7,11,0.72)';
      rrect(ctx, W / 2 - tw / 2 - 34, FEEDBACK_Y - 17, tw + 40, 26, 2);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.28);
      ctx.lineWidth = 1;
      ctx.stroke();
      diamond(ctx, W / 2 - tw / 2 - 16, FEEDBACK_Y - 4, 3.8, col, null);
      text(ctx, msg, W / 2 + 6, FEEDBACK_Y + 1, { size: 15.5, align: 'center', color: col, italic: true });
      ctx.restore();
    }

    // ---------------------------------------------------------- footer
    divider(ctx, PX + 24, FOOTER_LINE, PX + PW - 24, 0.24);
    text(ctx, 'ARROWS or CLICK  select     ·     ENTER or CLICK  buy / equip     ·     ESC or CLOSE  leave', PX + 28, SETTINGS_SAFE.foot, {
      size: 10, color: 'rgba(196,205,212,0.5)', spacing: 1.4,
    });

    // close button
    ctx.save();
    rrect(ctx, CLOSE.x, CLOSE.y, CLOSE.w, CLOSE.h, 2);
    ctx.fillStyle = 'rgba(16,24,32,0.8)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(216,189,134,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, 'CLOSE', CLOSE.x + CLOSE.w / 2, CLOSE.y + 15, {
      size: 10, align: 'center', color: 'rgba(232,224,208,0.8)', spacing: 1.8, display: true,
    });
    ctx.restore();

    ctx.restore();
  }
}
