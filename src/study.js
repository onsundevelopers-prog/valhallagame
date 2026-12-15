// The Study: a persistent archive of lore, beasts and oath insights.
// Discovery fills the archive; deliberate study turns knowledge into boons.

import { W, H, TAU, clamp, rgba, text, wrapText, easeOutCubic } from './core.js';
import { ROOMS, ROOM_TRAVELLER_COUNT } from './rooms.js';

const GOLD = '#d8bd86';
const BONE = '#efe6d2';
const DIM = '#98a3aa';
const CYAN = '#9fe8ff';

export const LORE_ARCHIVE = Object.entries(ROOMS).flatMap(([roomId, room]) =>
  (room.lore || []).map((l, i) => ({
    id: `${roomId}:lore:${i}`,
    roomId,
    roomName: room.name,
    title: l.title,
    lines: l.lines,
    hint: `A rune stone stands in ${room.name}.`,
  }))
);

export const BESTIARY = [
  {
    id: 'draugr', name: 'Draugr', epithet: 'The restless dead',
    stats: [['Vitality', '34'], ['Pace', 'Slow'], ['Threat', 'Melee']],
    lore: 'A king\'s guard that forgot which king it served. It closes distance with a rusted axe and pauses before every swing.',
    tell: 'Its shoulders rise before a strike. Step through the wind-up or answer with a quick cut.',
    hint: 'The drowned dead walk the shore and the mountain.',
  },
  {
    id: 'wolf', name: 'Hrímwulf', epithet: 'Winter given teeth',
    stats: [['Vitality', '26'], ['Pace', 'Fast'], ['Threat', 'Lunge']],
    lore: 'Frost-wolves hunt the high passes in silence. Their coats carry splinters of ice that sing when the wind turns.',
    tell: 'It crouches low before leaping. A lunge carries it far, but it cannot turn in the air.',
    hint: 'Listen for paws on frost in Ashen Pass and the lower halls.',
  },
  {
    id: 'wisp', name: 'Vættr', epithet: 'Lantern of the dead',
    stats: [['Vitality', '20'], ['Pace', 'Drifting'], ['Threat', 'Ranged']],
    lore: 'A bone-masked light that once guided travellers out of the bogs. Now it guides them somewhere else.',
    tell: 'Its hood flares before it looses a rune-bolt. Keep moving or cut the light from the air.',
    hint: 'Pale lights drift through the barrows and the fen.',
  },
  {
    id: 'rootling', name: 'Rootling', epithet: 'A splinter of the tree',
    stats: [['Vitality', '16'], ['Pace', 'Quick'], ['Threat', 'Swarm']],
    lore: 'When Hrímnir tears at the World Tree, the wounded roots sometimes tear back.',
    tell: 'Small and quick, but fragile. A single heavy blow scatters it.',
    hint: 'The roots of Hrímnir stir when their master wakes.',
  },
  {
    id: 'cairn', name: 'The Cairn Warden', epithet: 'Keeper of an empty grave',
    stats: [['Vitality', '330'], ['Pace', 'Heavy'], ['Threat', 'Guardian']],
    lore: 'A grave that was never filled, stacked into the shape of a man. It does not want the hall. It wants the oath you carry.',
    tell: 'When the ground glows red, it is about to rupture. Strike the rune at its heart between blows.',
    hint: 'Something counts stones at the far end of the Fallen Hall.',
  },
  {
    id: 'hrimnir', name: 'Hrímnir', epithet: 'The Winter That Wakes',
    stats: [['Vitality', '520'], ['Pace', 'Ancient'], ['Threat', 'Caliph of the root']],
    lore: 'It has no name the gods would speak. The runes call it Hrímnir: not the end of the tree, but the thing that eats the end.',
    tell: 'Venom pools where its spit lands. Ice falls from the roof. When the roots open, the floor itself becomes its weapon.',
    hint: 'Climb the Long Stair to the heart of the dying tree.',
  },
];

export const BOONS = [
  { id: 'keen', name: 'Keen Edge', req: 2, desc: '+2 damage to every axe strike and thrown axe.' },
  { id: 'mead', name: 'Mead Mastery', req: 5, desc: 'Each horn of mead mends 3 wounds instead of 2.' },
  { id: 'swift', name: 'Swift Runes', req: 8, desc: 'Dash recovers 22% faster. Thrown axes return 15% sooner.' },
  { id: 'oath', name: 'Oathbound', req: 13, desc: '+1 maximum heart. The tree remembers your name.' },
];

export const STUDY_TABS = ['LORE', 'BEASTS', 'OATH'];
const LORE_IDS = new Set(LORE_ARCHIVE.map((e) => e.id));
const BEAST_IDS = new Set(BESTIARY.map((e) => e.id));

export function createStudyState() {
  return {
    discoveredLore: [],
    studiedLore: [],
    seenBeasts: [],
    studiedBeasts: [],
    kills: {},
    talked: [],
    boons: [],
  };
}

const uniqueValid = (arr, valid) => [...new Set(Array.isArray(arr) ? arr : [])].filter((k) => valid.has(k));

export function normalizeStudy(raw) {
  const base = createStudyState();
  if (!raw || typeof raw !== 'object') return base;
  base.discoveredLore = uniqueValid(raw.discoveredLore, LORE_IDS);
  base.studiedLore = uniqueValid(raw.studiedLore, LORE_IDS).filter((k) => base.discoveredLore.includes(k));
  base.seenBeasts = uniqueValid(raw.seenBeasts, BEAST_IDS);
  base.studiedBeasts = uniqueValid(raw.studiedBeasts, BEAST_IDS).filter((k) => base.seenBeasts.includes(k));
  base.boons = uniqueValid(raw.boons, new Set(BOONS.map((b) => b.id)));
  if (raw.kills && typeof raw.kills === 'object') {
    for (const id of BEAST_IDS) {
      const n = Number(raw.kills[id]);
      if (Number.isFinite(n) && n > 0) base.kills[id] = Math.min(9999, Math.floor(n));
    }
  }
  base.talked = [...new Set(Array.isArray(raw.talked) ? raw.talked.filter((x) => typeof x === 'string') : [])].slice(0, 32);
  return base;
}

export function loreById(id) {
  return LORE_ARCHIVE.find((e) => e.id === id) || null;
}

export function beastById(id) {
  return BESTIARY.find((e) => e.id === id) || null;
}

export function recordLoreFound(study, id) {
  if (!LORE_IDS.has(id)) return false;
  if (!study.discoveredLore.includes(id)) study.discoveredLore.push(id);
  return true;
}

export function recordBeastSeen(study, id) {
  if (!BEAST_IDS.has(id)) return false;
  if (!study.seenBeasts.includes(id)) {
    study.seenBeasts.push(id);
    return true;
  }
  return false;
}

export function recordBeastKill(study, id) {
  if (!BEAST_IDS.has(id)) return false;
  recordBeastSeen(study, id);
  study.kills[id] = Math.min(9999, (study.kills[id] || 0) + 1);
  return true;
}

export function recordTalked(study, id) {
  if (!id) return false;
  if (!study.talked.includes(id)) {
    study.talked.push(id);
    return true;
  }
  return false;
}

export function insightOf(study) {
  return study.studiedLore.length + study.studiedBeasts.length;
}

export function totalStudyEntries() {
  return LORE_ARCHIVE.length + BESTIARY.length;
}

export function getStudyBonuses(study) {
  const insight = insightOf(study);
  const has = (id) => study.boons.includes(id) || insight >= BOONS.find((b) => b.id === id).req;
  return {
    insight,
    boons: BOONS.filter((b) => insight >= b.req).map((b) => b.id),
    keenEdge: has('keen'),
    meadMastery: has('mead'),
    swiftRunes: has('swift'),
    oathbound: has('oath'),
    bonusDamage: has('keen') ? 2 : 0,
    heal: has('mead') ? 3 : 2,
    dashCdMul: has('swift') ? 0.78 : 1,
    axeRechargeMul: has('swift') ? 0.85 : 1,
  };
}

export function tryStudy(game, tab, index) {
  const study = game.study;
  if (tab === 0) {
    const entry = LORE_ARCHIVE[index];
    if (!entry) return { ok: false, reason: 'empty' };
    if (!study.discoveredLore.includes(entry.id)) return { ok: false, reason: 'undiscovered', entry };
    if (study.studiedLore.includes(entry.id)) return { ok: false, reason: 'already', entry };
    study.studiedLore.push(entry.id);
    const newly = game.refreshStudyBonuses(true);
    return { ok: true, entry, newly, insight: insightOf(study) };
  }
  if (tab === 1) {
    const entry = BESTIARY[index];
    if (!entry) return { ok: false, reason: 'empty' };
    if (!study.seenBeasts.includes(entry.id)) return { ok: false, reason: 'undiscovered', entry };
    if (study.studiedBeasts.includes(entry.id)) return { ok: false, reason: 'already', entry };
    study.studiedBeasts.push(entry.id);
    const newly = game.refreshStudyBonuses(true);
    return { ok: true, entry, newly, insight: insightOf(study) };
  }
  return { ok: false, reason: 'none' };
}

// ------------------------------------------------------------------ painting

function panel(ctx, x, y, w, h, alpha = 0.94) {
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, rgba('#101822', alpha));
  g.addColorStop(0.45, rgba('#0a1018', alpha));
  g.addColorStop(1, rgba('#05080d', Math.min(1, alpha + 0.04)));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  const sheen = ctx.createLinearGradient(x, y, x + w, y);
  sheen.addColorStop(0, 'rgba(216,189,134,0.08)');
  sheen.addColorStop(0.3, 'rgba(216,189,134,0)');
  sheen.addColorStop(0.7, 'rgba(216,189,134,0.035)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.15)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(216,189,134,0.42)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.strokeStyle = 'rgba(216,189,134,0.85)';
  ctx.lineWidth = 2;
  const c = 14;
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

function divider(ctx, x1, y, x2, alpha = 0.35) {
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

function statusDot(ctx, x, y, state) {
  ctx.save();
  if (state === 'studied') {
    diamond(ctx, x, y, 5.5, GOLD, '#fff1cc', 1);
    ctx.fillStyle = 'rgba(255,225,160,0.35)';
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, TAU);
    ctx.fill();
  } else if (state === 'known') {
    diamond(ctx, x, y, 4.5, null, GOLD, 1.3);
  } else {
    diamond(ctx, x, y, 3.5, 'rgba(150,160,170,0.25)', null);
  }
  ctx.restore();
}

function drawBoonGlyph(ctx, x, y, id, active, t) {
  ctx.save();
  ctx.translate(x, y);
  const col = active ? GOLD : 'rgba(150,162,172,0.45)';
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 1.6;
  if (active) {
    ctx.shadowColor = rgba(GOLD, 0.6);
    ctx.shadowBlur = 10 + Math.sin(t * 3 + x) * 3;
  }
  if (id === 'keen') {
    ctx.beginPath();
    ctx.moveTo(-9, 9); ctx.lineTo(6, -8); ctx.lineTo(10, -10); ctx.lineTo(8, -5); ctx.lineTo(-7, 11);
    ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 3); ctx.lineTo(-3, 10); ctx.stroke();
  } else if (id === 'mead') {
    ctx.beginPath();
    ctx.moveTo(-9, -7); ctx.quadraticCurveTo(0, -11, 9, -7); ctx.quadraticCurveTo(6, 6, 3, 9);
    ctx.lineTo(-3, 9); ctx.quadraticCurveTo(-6, 6, -9, -7); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-7, -3); ctx.quadraticCurveTo(0, 0, 7, -3); ctx.stroke();
  } else if (id === 'swift') {
    ctx.beginPath(); ctx.moveTo(-11, -5); ctx.lineTo(-1, -5); ctx.lineTo(-4, -10);
    ctx.moveTo(-6, 2); ctx.lineTo(4, 2); ctx.lineTo(1, -3);
    ctx.moveTo(-2, 9); ctx.lineTo(9, 9); ctx.lineTo(6, 4); ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(8, -5); ctx.lineTo(8, 2); ctx.quadraticCurveTo(0, 10, -8, 2);
    ctx.lineTo(-8, -5); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 5); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.stroke();
  }
  ctx.restore();
}

export class StudyScreen {
  constructor() {
    this.tab = 0;
    this.sel = [0, 0, 0];
    this.t = 0;
    this.opened = 0;
    this.feedback = null;
    this.rows = [];
  }

  open() {
    this.t = 0;
    this.opened = 0;
    this.feedback = null;
    this.tab = 0;
    this.sel = [0, 0, 0];
  }

  currentList() {
    return this.tab === 0 ? LORE_ARCHIVE : this.tab === 1 ? BESTIARY : [];
  }

  say(textValue, tone = 'neutral') {
    this.feedback = { text: textValue, tone, t: 3.2 };
  }

  update(dt, game, Input, Audio) {
    this.t += dt;
    this.opened = Math.min(1, this.opened + dt * 3.2);
    if (this.feedback) {
      this.feedback.t -= dt;
      if (this.feedback.t <= 0) this.feedback = null;
    }
    if (Input.justPressed('back') || Input.justPressed('study')) return 'close';
    const list = this.currentList();
    if (Input.justPressed('left') || Input.justPressed('right')) {
      const dir = Input.justPressed('right') ? 1 : -1;
      this.tab = (this.tab + dir + STUDY_TABS.length) % STUDY_TABS.length;
      Audio.play('ui');
      this.feedback = null;
      return null;
    }
    if (list.length) {
      if (Input.justPressed('up')) {
        this.sel[this.tab] = (this.sel[this.tab] + list.length - 1) % list.length;
        Audio.play('ui');
        this.feedback = null;
      }
      if (Input.justPressed('down')) {
        this.sel[this.tab] = (this.sel[this.tab] + 1) % list.length;
        Audio.play('ui');
        this.feedback = null;
      }
    }
    if (Input.justPressed('confirm')) {
      if (this.tab === 2) {
        const boons = getStudyBonuses(game.study);
        const next = BOONS.find((b) => boons.insight < b.req);
        this.say(next ? `Next insight: ${next.name} at ${next.req} studied entries.` : 'Every insight has been earned. The Study is complete.', 'info');
        Audio.play('ui');
        return null;
      }
      const res = tryStudy(game, this.tab, this.sel[this.tab]);
      if (res.ok) {
        Audio.play('study');
        let msg = `Studied: ${res.entry.name || res.entry.title}.  +1 Insight`;
        if (res.newly && res.newly.length) {
          const names = res.newly.map((id) => BOONS.find((b) => b.id === id)?.name).filter(Boolean).join(', ');
          msg = `Insight ${res.insight}/${totalStudyEntries()} — Boon earned: ${names}`;
          Audio.play('rune');
        }
        this.say(msg, 'good');
        if (typeof game.onProgress === 'function') game.onProgress();
      } else if (res.reason === 'already') {
        this.say('Already studied. Its lesson is part of you now.', 'info');
        Audio.play('ui');
      } else {
        this.say('Not yet found. Walk the realms and listen.', 'warn');
        Audio.play('sealed');
      }
    }
    return null;
  }

  draw(ctx, game) {
    const state = game.study;
    const insight = insightOf(state);
    const total = totalStudyEntries();
    const openK = easeOutCubic(clamp(this.opened, 0, 1));
    ctx.save();
    ctx.fillStyle = `rgba(3,5,9,${0.82 * openK})`;
    ctx.fillRect(0, 0, W, H);
    // soft world-light glow behind the panel
    const amb = ctx.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.5, 560);
    amb.addColorStop(0, `rgba(120,170,200,${0.1 * openK})`);
    amb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = amb;
    ctx.fillRect(0, 0, W, H);

    const px = 36;
    const py = 24 + (1 - openK) * 14;
    const pw = W - 72;
    const ph = H - 48;
    ctx.globalAlpha = openK;
    panel(ctx, px, py, pw, ph, 0.95);

    // header
    text(ctx, 'THE STUDY', px + 30, py + 44, {
      size: 28, color: BONE, spacing: 6, weight: '600', display: true, shadow: 'rgba(0,0,0,0.8)',
    });
    text(ctx, 'What the oath-keeper carries in memory', px + 31, py + 64, {
      size: 14, color: 'rgba(216,189,134,0.72)', italic: true, spacing: 0.6,
    });
    // insight counter
    diamond(ctx, px + pw - 194, py + 37, 8, rgba(CYAN, 0.9), '#f0fdff', 1.2);
    text(ctx, 'INSIGHT', px + pw - 176, py + 33, { size: 10, color: 'rgba(200,225,235,0.6)', spacing: 2.4 });
    text(ctx, `${insight} / ${total}`, px + pw - 30, py + 45, {
      size: 24, align: 'right', color: BONE, weight: '500', display: true,
    });
    const barW = 150;
    const barX = px + pw - 30 - barW;
    ctx.fillStyle = 'rgba(20,28,36,0.9)';
    ctx.fillRect(barX, py + 56, barW, 4);
    const barG = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    barG.addColorStop(0, '#6fa8c8');
    barG.addColorStop(1, '#d8bd86');
    ctx.fillStyle = barG;
    ctx.fillRect(barX, py + 56, barW * clamp(insight / total, 0, 1), 4);
    divider(ctx, px + 24, py + 78, px + pw - 24, 0.32);

    // tabs
    const tabsX = px + 34;
    const tabsY = py + 104;
    let tx = tabsX;
    STUDY_TABS.forEach((label, i) => {
      const active = this.tab === i;
      const count = i === 0
        ? `${state.studiedLore.length}/${LORE_ARCHIVE.length}`
        : i === 1 ? `${state.studiedBeasts.length}/${BESTIARY.length}` : `${BOONS.filter((b) => insight >= b.req).length}/${BOONS.length}`;
      const labelFull = `${label}  ${count}`;
      ctx.font = `${active ? '600' : '500'} 14px 'Cinzel', Georgia, serif`;
      const w = ctx.measureText(labelFull).width;
      text(ctx, labelFull, tx, tabsY, {
        size: 14, color: active ? BONE : 'rgba(154,168,178,0.6)', spacing: 2.4, display: true,
        weight: active ? '600' : '500',
      });
      if (active) {
        const pulse = 0.65 + Math.sin(this.t * 3) * 0.2;
        ctx.fillStyle = rgba(GOLD, pulse);
        ctx.fillRect(tx, tabsY + 10, w, 2);
        ctx.fillStyle = rgba(GOLD, 0.08);
        ctx.fillRect(tx - 10, tabsY - 20, w + 20, 36);
      }
      tx += w + 44;
    });
    text(ctx, 'A  D  switch archive', px + pw - 30, tabsY, {
      size: 10, align: 'right', color: 'rgba(180,192,200,0.4)', spacing: 1.6,
    });
    divider(ctx, px + 24, py + 128, px + pw - 24, 0.2);

    const bodyY = py + 142;
    const bodyH = ph - 142 - 58;

    if (this.tab === 2) {
      this.drawOath(ctx, game, px + 28, bodyY, pw - 56, bodyH, insight);
    } else {
      const list = this.currentList();
      const selIdx = clamp(this.sel[this.tab], 0, Math.max(0, list.length - 1));
      const listX = px + 28;
      const listW = 272;
      // list panel
      ctx.fillStyle = 'rgba(5,9,14,0.52)';
      ctx.fillRect(listX, bodyY, listW, bodyH);
      ctx.strokeStyle = 'rgba(216,189,134,0.18)';
      ctx.lineWidth = 1;
      ctx.strokeRect(listX + 0.5, bodyY + 0.5, listW - 1, bodyH - 1);
      const rowH = 37;
      list.forEach((entry, i) => {
        const y = bodyY + 8 + i * rowH;
        const active = i === selIdx;
        const isLore = this.tab === 0;
        const known = isLore ? state.discoveredLore.includes(entry.id) : state.seenBeasts.includes(entry.id);
        const studied = isLore ? state.studiedLore.includes(entry.id) : state.studiedBeasts.includes(entry.id);
        if (active) {
          const glow = ctx.createLinearGradient(listX, y, listX + listW, y);
          glow.addColorStop(0, rgba(GOLD, 0.16));
          glow.addColorStop(0.7, rgba(GOLD, 0.055));
          glow.addColorStop(1, rgba(GOLD, 0));
          ctx.fillStyle = glow;
          ctx.fillRect(listX + 1, y, listW - 2, rowH - 3);
          ctx.fillStyle = rgba(GOLD, 0.85);
          ctx.fillRect(listX + 1, y, 2, rowH - 3);
        }
        statusDot(ctx, listX + 21, y + 17, studied ? 'studied' : known ? 'known' : 'unknown');
        text(ctx, String(i + 1).padStart(2, '0'), listX + 34, y + 21, {
          size: 9, color: 'rgba(170,185,195,0.36)', spacing: 1.2,
        });
        text(ctx, known ? (entry.name || entry.title) : (isLore ? '— unread rune —' : '— unknown beast —'), listX + 58, y + 22, {
          size: known ? 15 : 13, color: active ? BONE : known ? 'rgba(225,219,205,0.78)' : 'rgba(140,152,160,0.42)',
          italic: !known || isLore, weight: isLore ? '500' : '500',
        });
      });

      const detailX = listX + listW + 16;
      const detailW = px + pw - 28 - detailX;
      ctx.fillStyle = 'rgba(10,16,23,0.52)';
      ctx.fillRect(detailX, bodyY, detailW, bodyH);
      ctx.strokeStyle = 'rgba(216,189,134,0.18)';
      ctx.strokeRect(detailX + 0.5, bodyY + 0.5, detailW - 1, bodyH - 1);
      const entry = list[selIdx];
      if (entry) {
        if (this.tab === 0) this.drawLoreDetail(ctx, entry, state, detailX + 28, bodyY + 20, detailW - 56, bodyH - 36);
        else this.drawBeastDetail(ctx, entry, state, detailX + 28, bodyY + 20, detailW - 56, bodyH - 36);
      }
    }

    // footer
    divider(ctx, px + 24, py + ph - 46, px + pw - 24, 0.28);
    text(ctx, '↑ ↓  choose     A  D  archive     ENTER  study     ESC / C  close', px + 32, py + ph - 22, {
      size: 11, color: 'rgba(196,205,212,0.52)', spacing: 1.6,
    });
    const fb = this.feedback;
    if (fb) {
      const a = clamp(fb.t / 0.45, 0, 1);
      const col = fb.tone === 'good' ? '#ffe3a8' : fb.tone === 'warn' ? '#ffb0a0' : fb.tone === 'info' ? '#bfe1ee' : '#d8d2c4';
      ctx.globalAlpha = openK * a;
      text(ctx, fb.text, px + pw - 32, py + ph - 22, { size: 13, align: 'right', color: col, italic: true });
      ctx.globalAlpha = openK;
    }
    ctx.restore();
  }

  drawLoreDetail(ctx, entry, state, x, y, w, h) {
    const known = state.discoveredLore.includes(entry.id);
    const studied = state.studiedLore.includes(entry.id);
    text(ctx, `LORE  ·  ${entry.roomName.toUpperCase()}`, x, y + 10, {
      size: 10, color: 'rgba(216,189,134,0.6)', spacing: 2.2,
    });
    text(ctx, known ? entry.title : 'An unread stone', x, y + 42, {
      size: 25, color: known ? BONE : 'rgba(185,195,200,0.55)', display: true, weight: '500', italic: !known,
    });
    const badge = studied ? 'STUDIED' : known ? 'DISCOVERED · NOT YET STUDIED' : 'UNDISCOVERED';
    const badgeCol = studied ? CYAN : known ? GOLD : 'rgba(150,160,170,0.5)';
    text(ctx, badge, x + w, y + 12, { size: 9, align: 'right', color: badgeCol, spacing: 2.2 });
    divider(ctx, x, y + 58, x + w, 0.25);

    if (!known) {
      ctx.save();
      ctx.strokeStyle = 'rgba(160,180,195,0.16)';
      ctx.lineWidth = 1.5;
      diamond(ctx, x + w / 2, y + 126, 34, null, 'rgba(160,180,195,0.18)', 1.5);
      diamond(ctx, x + w / 2, y + 126, 18, null, 'rgba(160,180,195,0.12)', 1);
      ctx.restore();
      text(ctx, 'The runes here have not been read.', x + w / 2, y + 196, {
        size: 17, align: 'center', color: 'rgba(205,212,216,0.62)', italic: true,
      });
      text(ctx, entry.hint, x + w / 2, y + 224, {
        size: 14, align: 'center', color: 'rgba(216,189,134,0.6)',
      });
      return;
    }
    let ly = y + 90;
    entry.lines.forEach((ln) => {
      const rows = wrapText(ctx, ln, w, 18);
      rows.forEach((row, j) => {
        text(ctx, row, x, ly + j * 25, {
          size: 18, color: 'rgba(233,226,212,0.9)', italic: true, weight: '500',
        });
      });
      ly += rows.length * 25 + 12;
    });
    text(ctx, `Found in ${entry.roomName}`, x, y + h - 30, {
      size: 11, color: 'rgba(180,195,205,0.45)', spacing: 1.6,
    });
    if (!studied) {
      text(ctx, 'Press ENTER to commit this to memory.', x, y + h - 8, {
        size: 13, color: rgba(GOLD, 0.8), italic: true,
      });
    }
  }

  drawBeastDetail(ctx, entry, state, x, y, w, h) {
    const known = state.seenBeasts.includes(entry.id);
    const studied = state.studiedBeasts.includes(entry.id);
    const kills = state.kills[entry.id] || 0;
    text(ctx, 'BEAST  ·  THE OATH-KEEPER\'S MARGINALIA', x, y + 10, {
      size: 10, color: 'rgba(216,189,134,0.6)', spacing: 2.2,
    });
    text(ctx, known ? entry.name : 'Something unseen', x, y + 42, {
      size: 25, color: known ? BONE : 'rgba(185,195,200,0.55)', display: true, weight: '500', italic: !known,
    });
    if (known) {
      text(ctx, entry.epithet, x, y + 62, { size: 15, color: 'rgba(216,189,134,0.72)', italic: true });
    }
    const badge = studied ? 'STUDIED' : known ? 'SEEN · NOT YET STUDIED' : 'UNSEEN';
    text(ctx, badge, x + w, y + 12, {
      size: 9, align: 'right', color: studied ? CYAN : known ? GOLD : 'rgba(150,160,170,0.5)', spacing: 2.2,
    });
    divider(ctx, x, y + (known ? 78 : 58), x + w, 0.25);
    if (!known) {
      diamond(ctx, x + w / 2, y + 128, 34, null, 'rgba(160,180,195,0.18)', 1.5);
      text(ctx, 'No beast of this name has crossed your path.', x + w / 2, y + 196, {
        size: 17, align: 'center', color: 'rgba(205,212,216,0.62)', italic: true,
      });
      text(ctx, entry.hint, x + w / 2, y + 224, {
        size: 14, align: 'center', color: 'rgba(216,189,134,0.6)',
      });
      return;
    }
    let sy = y + 96;
    entry.stats.forEach(([label, value], i) => {
      const sx = x + i * Math.min(160, w / 3);
      ctx.fillStyle = 'rgba(20,30,40,0.62)';
      ctx.fillRect(sx, sy, Math.min(148, w / 3 - 10), 42);
      ctx.strokeStyle = 'rgba(216,189,134,0.2)';
      ctx.strokeRect(sx + 0.5, sy + 0.5, Math.min(148, w / 3 - 10) - 1, 41);
      text(ctx, label.toUpperCase(), sx + 10, sy + 15, { size: 8, color: 'rgba(160,180,195,0.52)', spacing: 1.6 });
      text(ctx, value, sx + 10, sy + 34, { size: 15, color: BONE, weight: '500' });
    });
    let ly = sy + 68;
    const rows = wrapText(ctx, entry.lore, w, 16);
    rows.forEach((row, j) => {
      text(ctx, row, x, ly + j * 22, { size: 16, color: 'rgba(232,226,214,0.86)', italic: true });
    });
    ly += rows.length * 22 + 10;
    if (studied) {
      const tell = wrapText(ctx, entry.tell, w - 22, 14);
      ctx.fillStyle = 'rgba(159,232,255,0.06)';
      ctx.fillRect(x, ly - 4, w, tell.length * 20 + 28);
      ctx.fillStyle = rgba(CYAN, 0.55);
      ctx.fillRect(x, ly - 4, 2, tell.length * 20 + 28);
      text(ctx, 'WHAT THE STUDY TEACHES', x + 12, ly + 12, { size: 9, color: rgba(CYAN, 0.75), spacing: 1.8 });
      tell.forEach((row, j) => {
        text(ctx, row, x + 12, ly + 30 + j * 20, { size: 14, color: 'rgba(222,238,242,0.86)' });
      });
    } else {
      text(ctx, 'Press ENTER to study this beast (+1 Insight).', x, ly + 8, {
        size: 13, color: rgba(GOLD, 0.8), italic: true,
      });
    }
    if (kills > 0) {
      text(ctx, `Overcome: ${kills}`, x + w, y + h - 8, {
        size: 10, align: 'right', color: 'rgba(180,195,205,0.42)', spacing: 1.4,
      });
    }
  }

  drawOath(ctx, game, x, y, w, h, insight) {
    const study = game.study;
    const bonuses = getStudyBonuses(study);
    text(ctx, 'Knowledge becomes strength. Every two entries committed to memory wake the next boon.', x, y + 14, {
      size: 15, color: 'rgba(225,220,208,0.78)', italic: true,
    });
    const cardW = (w - 3 * 14) / 4;
    BOONS.forEach((boon, i) => {
      const active = insight >= boon.req;
      const cx = x + i * (cardW + 14);
      const cy = y + 34;
      const ch = 190;
      const g = ctx.createLinearGradient(cx, cy, cx, cy + ch);
      g.addColorStop(0, active ? 'rgba(36,48,58,0.86)' : 'rgba(12,18,25,0.7)');
      g.addColorStop(1, active ? 'rgba(12,20,28,0.9)' : 'rgba(7,11,16,0.75)');
      ctx.fillStyle = g;
      ctx.fillRect(cx, cy, cardW, ch);
      ctx.strokeStyle = active ? rgba(GOLD, 0.62 + Math.sin(this.t * 2.4 + i) * 0.12) : 'rgba(140,155,165,0.2)';
      ctx.lineWidth = active ? 1.5 : 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, ch - 1);
      drawBoonGlyph(ctx, cx + cardW / 2, cy + 36, boon.id, active, this.t);
      text(ctx, boon.name, cx + cardW / 2, cy + 76, {
        size: 15, align: 'center', color: active ? BONE : 'rgba(170,180,186,0.58)', display: true, weight: '500', spacing: 1,
      });
      text(ctx, active ? 'AWAKE' : `NEEDS ${boon.req} INSIGHT`, cx + cardW / 2, cy + 96, {
        size: 8, align: 'center', color: active ? CYAN : 'rgba(156,168,176,0.45)', spacing: 1.8,
      });
      const rows = wrapText(ctx, boon.desc, cardW - 24, 13);
      rows.forEach((row, j) => {
        text(ctx, row, cx + cardW / 2, cy + 122 + j * 18, {
          size: 13, align: 'center', color: active ? 'rgba(230,224,212,0.85)' : 'rgba(150,160,168,0.5)',
        });
      });
      if (!active) {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(cx + 18, cy + ch - 20, cardW - 36, 3);
        ctx.fillStyle = rgba(GOLD, 0.6);
        ctx.fillRect(cx + 18, cy + ch - 20, (cardW - 36) * clamp(insight / boon.req, 0, 1), 3);
      }
    });

    const sy = y + 250;
    divider(ctx, x, sy, x + w, 0.25);
    const stats = [
      ['Oath', game.objective()],
      ['Time walked', `${Math.floor(game.playTime / 60)}m ${Math.floor(game.playTime % 60)}s`],
      ['Falls', String(game.deaths)],
      ['Shards', String(game.shards)],
      ['Rune shards', game.bonusDamage > 0 ? `+${game.bonusDamage} blade damage` : 'none yet'],
      ['Travellers met', `${study.talked.length} / ${ROOM_TRAVELLER_COUNT}`],
    ];
    const colW = w / 3;
    stats.forEach(([label, value], i) => {
      const sx = x + (i % 3) * colW;
      const yy = sy + 30 + Math.floor(i / 3) * 48;
      text(ctx, String(label).toUpperCase(), sx, yy, { size: 9, color: 'rgba(160,180,195,0.5)', spacing: 1.8 });
      const clipped = wrapText(ctx, String(value), colW - 26, 15)[0];
      text(ctx, clipped, sx, yy + 22, { size: 15, color: 'rgba(230,224,212,0.88)', weight: '500' });
    });
    if (bonuses.insight > 0) {
      text(ctx, 'Press ENTER for a hint about the next insight.', x + w, y + h - 8, {
        size: 11, align: 'right', color: 'rgba(190,200,210,0.45)', italic: true,
      });
    }
  }
}
