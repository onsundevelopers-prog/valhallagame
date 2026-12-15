// Boot, adaptive renderer, fixed-step loop, settings and the outer state machine.

import { W, H, clamp, text } from './core.js';
import { loadImages } from './art.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Cinematics } from './cinematic.js';
import { StudyScreen } from './study.js';
import {
  drawTitle, drawHUD, drawBanner, drawMessage, drawInteractPrompt, drawLore, drawDialogue,
  drawPause, drawControls, drawSettings, drawMap, drawDeath, drawEnding, drawChoice,
  PAUSE_ITEMS, SETTING_ROWS,
} from './ui.js';

const SAVE_KEY = 'ragnarok-last-oath-save-v1';
const SETTINGS_KEY = 'ragnarok-settings-v1';
const STEP = 1 / 60;
const RENDER_SCALE_OPTIONS = ['auto', 'high', '4k'];

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });

// ------------------------------------------------------------------ state

const cinematics = new Cinematics();
const studyScreen = new StudyScreen();

let game = new Game();
let save = null;
let settings = loadSettings();
let mode = 'title';
let titleSel = 0;
let pauseSel = 0;
let choiceSel = 0;
let settingsSel = 0;
let endingKind = null;
let controlsReturn = 'title';
let settingsReturn = 'title';
let studyReturn = 'play';
let mapReturn = 'play';
let t = 0;
let acc = 0;
let last = 0;
let frameCount = 0;
let introT = 0;
let endingT = 0;

// Adaptive renderer: the logical canvas is always 960x540. The backing store
// scales independently of simulation speed so 4K displays get crisp edges
// without forcing every device to pay for 4K pixels.
const display = {
  scale: 1, sx: 1, sy: 1, bw: 960, bh: 540,
  mode: 'auto', targetRatio: 1, autoScale: 0,
  ema: 16.7, fps: 60, lowT: 0, highT: 0,
};

// ------------------------------------------------------------------ storage

function loadSettings() {
  const base = { music: 0.8, ambience: 0.8, sfx: 0.85, shake: 1, renderScale: 'auto', muted: false };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return base;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return base;
    for (const k of ['music', 'ambience', 'sfx', 'shake']) {
      if (typeof d[k] === 'number' && Number.isFinite(d[k])) base[k] = clamp(d[k], 0, 1);
    }
    if (RENDER_SCALE_OPTIONS.includes(d.renderScale)) base.renderScale = d.renderScale;
    base.muted = !!d.muted;
  } catch (e) { /* private mode or blocked storage: keep defaults */ }
  return base;
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) { /* storage unavailable */ }
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !data.room) return null;
    return data;
  } catch (e) {
    return null;
  }
}

function saveGame() {
  if (!game.room) return;
  try {
    const data = game.serialize();
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    save = data;
  } catch (e) { /* storage may be full or blocked */ }
}

function saveInfoText() {
  if (!save) return '';
  const studied = save.study
    ? (save.study.studiedLore?.length || 0) + (save.study.studiedBeasts?.length || 0)
    : 0;
  const time = save.playTime ? ` · ${fmtTime(save.playTime)}` : '';
  const study = studied ? ` · ${studied} studied` : '';
  return `last oath: ${save.roomName || save.room}${time}${study}`;
}

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

// ------------------------------------------------------------------ display

function computeDisplayRatio() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = rect.width || W;
  return clamp((w * dpr) / W, 1, 4);
}

function setBacking(scale) {
  const s = clamp(scale, 1, 4);
  const bw = Math.max(W, Math.round(W * s));
  const bh = Math.max(H, Math.round(H * s));
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  display.scale = bw / W;
  display.sx = bw / W;
  display.sy = bh / H;
  display.bw = bw;
  display.bh = bh;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
}

function applyRenderMode(initial = false) {
  display.targetRatio = computeDisplayRatio();
  if (settings.renderScale === 'high') {
    display.mode = 'high';
    setBacking(2);
    return;
  }
  if (settings.renderScale === '4k') {
    display.mode = '4k';
    setBacking(4);
    return;
  }
  display.mode = 'auto';
  if (initial || !(display.autoScale > 0)) {
    display.autoScale = clamp(Math.min(display.targetRatio, 2), 1, 4);
  }
  display.autoScale = clamp(display.autoScale, 1, Math.max(1, display.targetRatio));
  setBacking(display.autoScale);
}

function trackPerformance(raw) {
  if (!(raw > 0) || raw > 0.25) return;
  const ms = raw * 1000;
  display.ema = display.ema * 0.93 + Math.min(ms, 80) * 0.07;
  display.fps = 1000 / Math.max(1, display.ema);
  if (display.mode !== 'auto') return;
  if (display.ema > 19.5) {
    display.highT = 0;
    display.lowT += raw;
    if (display.lowT > 1.2 && display.autoScale > 1.01) {
      display.autoScale = Math.max(1, display.autoScale - 0.25);
      display.lowT = 0;
      setBacking(display.autoScale);
    }
  } else if (display.ema < 15.5) {
    display.lowT = 0;
    display.highT += raw;
    if (display.highT > 2.5 && display.autoScale < display.targetRatio - 0.01) {
      display.autoScale = Math.min(display.targetRatio, display.autoScale + 0.5);
      display.highT = 0;
      setBacking(display.autoScale);
    }
  } else {
    display.lowT = Math.max(0, display.lowT - raw * 0.5);
    display.highT = Math.max(0, display.highT - raw * 0.5);
  }
}

function qualityInfo() {
  const label = settings.renderScale === 'auto' ? 'AUTO' : settings.renderScale.toUpperCase();
  return `${label}  ·  ${display.bw}×${display.bh} BACKING  ·  ${Math.round(display.fps)} FPS`;
}

// ------------------------------------------------------------------ settings

function applySettings() {
  Audio.setVolumes({ music: settings.music, ambience: settings.ambience, sfx: settings.sfx });
  Audio.setMuted(!!settings.muted);
  if (game) game.shakeScale = settings.shake;
  applyRenderMode(false);
}

function adjustSetting(row, dir, absolute = null) {
  if (!row) return;
  if (row.type === 'slider') {
    const cur = settings[row.key] ?? 0.5;
    const next = absolute != null ? absolute : cur + dir * 0.1;
    settings[row.key] = Math.round(clamp(next, 0, 1) * 20) / 20;
  } else if (row.type === 'choice') {
    const opts = row.options;
    let idx = opts.indexOf(settings[row.key]);
    if (idx < 0) idx = 0;
    idx = absolute != null ? absolute : (idx + dir + opts.length) % opts.length;
    settings[row.key] = opts[clamp(idx, 0, opts.length - 1)];
  } else {
    settings[row.key] = absolute != null ? !!absolute : !settings[row.key];
  }
  applySettings();
  saveSettings();
  Audio.play('ui');
}

function settingsRowAt(px, py) {
  const y0 = H / 2 - 223;
  for (let i = 0; i < SETTING_ROWS.length; i++) {
    const yy = y0 + 118 + i * 48;
    if (px >= 186 && px <= 782 && py >= yy - 20 && py <= yy + 20) return i;
  }
  return -1;
}

// ------------------------------------------------------------------ flow

function resetGame() {
  game = new Game();
  game.shakeScale = settings.shake;
  game.onProgress = () => saveGame();
  game.onEnding = () => {};
  return game;
}

function newGame() {
  resetGame();
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  save = null;
  titleSel = 0;
  introT = 0;
  game.loadRoom('strand', 150, 480);
  Audio.init();
  Audio.setRegion('strand');
  Audio.setAmbience('strand');
  Audio.setMood('explore');
  mode = 'cutscene';
  cinematics.play('opening', game, {}, () => {
    mode = 'play';
    introT = 0;
    saveGame();
  });
}

function continueGame() {
  if (!save) return;
  resetGame();
  game.applySave(save);
  Audio.init();
  Audio.setMood(game.room?.music || 'explore');
  mode = 'play';
  introT = 0;
  saveGame();
}

function returnToTitle() {
  save = loadSave();
  resetGame();
  mode = 'title';
  titleSel = 0;
  pauseSel = 0;
  endingKind = null;
  introT = 0;
  endingT = 0;
  Audio.setMood('title');
  Audio.setRegion('strand');
  Audio.setAmbience('strand');
  display.lowT = 0;
  display.highT = 0;
}

function startPendingCutscene(kind, data, after = 'play') {
  mode = 'cutscene';
  cinematics.play(kind, game, data || {}, () => {
    if (after === 'ending') {
      mode = 'ending';
      endingT = 0;
      Audio.setMood('ending');
    } else {
      mode = 'play';
    }
  });
}

function openStudy(returnMode) {
  studyReturn = returnMode;
  studyScreen.open();
  mode = 'study';
  Audio.play('ui');
}

function startEnding(kind) {
  endingKind = kind;
  Audio.play('victory');
  Audio.setMood('ending');
  startPendingCutscene(kind === 'take' ? 'endingTake' : 'endingRelease', {}, 'ending');
}

function finishEnding() {
  endingKind = null;
  returnToTitle();
  Audio.play('uiSelect');
}

function menuItems() {
  return ['NEW OATH', ...(save ? ['CONTINUE'] : []), 'CONTROLS', 'SETTINGS'];
}

function activateTitle(label) {
  if (label === 'NEW OATH') newGame();
  else if (label === 'CONTINUE') continueGame();
  else if (label === 'CONTROLS') {
    controlsReturn = 'title';
    mode = 'controls';
  } else if (label === 'SETTINGS') {
    settingsReturn = 'title';
    settingsSel = 0;
    mode = 'settings';
  }
}

function titleItemAt(px, py) {
  const items = menuItems();
  for (let i = 0; i < items.length; i++) {
    const y = 326 + i * 43;
    if (px >= W / 2 - 172 && px <= W / 2 + 172 && py >= y - 30 && py <= y + 16) return i;
  }
  return -1;
}

function pauseItemAt(px, py) {
  const y0 = H / 2 - 218 + 123;
  for (let i = 0; i < PAUSE_ITEMS.length; i++) {
    const y = y0 + i * 40;
    if (px >= W / 2 - 165 && px <= W / 2 + 165 && py >= y - 22 && py <= y + 14) return i;
  }
  return -1;
}

function doPauseItem(label) {
  switch (label) {
    case 'RESUME':
      mode = 'play';
      break;
    case 'STUDY':
      openStudy('pause');
      break;
    case 'MAP':
      mapReturn = 'pause';
      mode = 'map';
      break;
    case 'CONTROLS':
      controlsReturn = 'pause';
      mode = 'controls';
      break;
    case 'SETTINGS':
      settingsReturn = 'pause';
      settingsSel = 0;
      mode = 'settings';
      break;
    case 'ABANDON RUN':
      returnToTitle();
      break;
    default:
      break;
  }
}

// ------------------------------------------------------------------- update

function update(dt) {
  Input.update();
  t += dt;

  if (!Audio.unlocked && (Input.anyKeyPressed || Input.pointer.justClicked)) {
    applySettings();
    Audio.init();
    Audio.tick();
  }
  Audio.tick();

  switch (mode) {
    case 'title': {
      const items = menuItems();
      titleSel = clamp(titleSel, 0, items.length - 1);
      if (Input.justPressed('up')) { titleSel = (titleSel - 1 + items.length) % items.length; Audio.play('ui'); }
      if (Input.justPressed('down')) { titleSel = (titleSel + 1) % items.length; Audio.play('ui'); }
      if (Input.pointer.justClicked) {
        const hit = titleItemAt(Input.pointer.x, Input.pointer.y);
        if (hit >= 0) {
          titleSel = hit;
          Audio.play('uiSelect');
          activateTitle(items[hit]);
          return;
        }
      }
      if (Input.justPressed('confirm') || Input.justPressed('jump')) {
        Audio.play('uiSelect');
        activateTitle(items[titleSel]);
      }
      return;
    }

    case 'cutscene': {
      if (Input.justPressed('confirm') || Input.justPressed('jump') || Input.justPressed('interact') ||
          Input.justPressed('back') || Input.justPressed('pause') || Input.justPressed('study') ||
          Input.pointer.justClicked) {
        if (cinematics.skip()) Audio.play('uiSelect');
      }
      cinematics.update(dt, game);
      return;
    }

    case 'controls': {
      if (Input.justPressed('confirm') || Input.justPressed('back') || Input.justPressed('interact') ||
          Input.justPressed('pause') || Input.pointer.justClicked) {
        Audio.play('ui');
        mode = controlsReturn === 'pause' && game.room ? 'pause' : 'title';
      }
      return;
    }

    case 'settings': {
      if (Input.justPressed('back') || Input.justPressed('pause')) {
        saveSettings();
        Audio.play('ui');
        mode = settingsReturn === 'pause' && game.room ? 'pause' : 'title';
        return;
      }
      if (Input.pointer.justClicked) {
        const hit = settingsRowAt(Input.pointer.x, Input.pointer.y);
        if (hit >= 0) {
          settingsSel = hit;
          const row = SETTING_ROWS[hit];
          if (row.type === 'slider') {
            const bx = W / 2 - 330 + 284;
            const bw = 268;
            if (Input.pointer.x >= bx - 10 && Input.pointer.x <= bx + bw + 10) {
              adjustSetting(row, 0, clamp((Input.pointer.x - bx) / bw, 0, 1));
            } else {
              Audio.play('ui');
            }
          } else if (row.type === 'choice') {
            const bx = W / 2 - 330 + 284;
            const idx = clamp(Math.floor((Input.pointer.x - bx) / 92), 0, row.options.length - 1);
            adjustSetting(row, 0, idx);
          } else {
            adjustSetting(row, 1);
          }
          return;
        }
      }
      if (Input.justPressed('up')) {
        settingsSel = (settingsSel - 1 + SETTING_ROWS.length) % SETTING_ROWS.length;
        Audio.play('ui');
      }
      if (Input.justPressed('down')) {
        settingsSel = (settingsSel + 1) % SETTING_ROWS.length;
        Audio.play('ui');
      }
      const row = SETTING_ROWS[settingsSel];
      if (Input.justPressed('left')) adjustSetting(row, -1);
      if (Input.justPressed('right')) adjustSetting(row, 1);
      if (Input.justPressed('confirm')) {
        if (row.type === 'choice') adjustSetting(row, 1);
        else if (row.type === 'toggle') adjustSetting(row, 0);
        else Audio.play('ui');
      }
      return;
    }

    case 'study': {
      const res = studyScreen.update(dt, game, Input, Audio);
      if (res === 'close') {
        Audio.play('ui');
        mode = studyReturn === 'pause' && game.room ? 'pause' : 'play';
      }
      return;
    }

    case 'map': {
      if (Input.justPressed('map') || Input.justPressed('back') || Input.justPressed('pause') ||
          Input.justPressed('confirm') || Input.pointer.justClicked) {
        Audio.play('ui');
        mode = mapReturn === 'pause' && game.room ? 'pause' : 'play';
      }
      return;
    }

    case 'pause': {
      if (Input.justPressed('up')) {
        pauseSel = (pauseSel - 1 + PAUSE_ITEMS.length) % PAUSE_ITEMS.length;
        Audio.play('ui');
      }
      if (Input.justPressed('down')) {
        pauseSel = (pauseSel + 1) % PAUSE_ITEMS.length;
        Audio.play('ui');
      }
      if (Input.pointer.justClicked) {
        const hit = pauseItemAt(Input.pointer.x, Input.pointer.y);
        if (hit >= 0) {
          pauseSel = hit;
          Audio.play('uiSelect');
          doPauseItem(PAUSE_ITEMS[pauseSel]);
          return;
        }
      }
      if (Input.justPressed('pause') || Input.justPressed('back')) {
        mode = 'play';
        Audio.play('ui');
        return;
      }
      if (Input.justPressed('confirm')) {
        Audio.play('uiSelect');
        doPauseItem(PAUSE_ITEMS[pauseSel]);
      }
      return;
    }

    case 'choice': {
      if (Input.justPressed('up') || Input.justPressed('down') || Input.justPressed('left') || Input.justPressed('right')) {
        choiceSel = 1 - choiceSel;
        Audio.play('ui');
      }
      if (Input.pointer.justClicked) {
        const py = Input.pointer.y;
        const px = Input.pointer.x;
        if (Math.abs(px - W / 2) <= 310) {
          for (let i = 0; i < 2; i++) {
            const y = 318 + i * 96;
            if (py >= y - 42 && py <= y + 42) {
              choiceSel = i;
              Audio.play('uiSelect');
              startEnding(choiceSel === 0 ? 'take' : 'release');
              return;
            }
          }
        }
      }
      if (Input.justPressed('confirm') || Input.justPressed('jump')) {
        Audio.play('uiSelect');
        startEnding(choiceSel === 0 ? 'take' : 'release');
      }
      return;
    }

    case 'ending': {
      endingT += dt;
      if (endingT > 0.9 && (Input.justPressed('confirm') || Input.justPressed('jump') ||
          Input.justPressed('back') || Input.pointer.justClicked)) {
        finishEnding();
      }
      return;
    }

    default:
      break;
  }

  // ---- playing
  if (mode !== 'play' || !game.room) return;
  game.shakeScale = settings.shake;

  if (game.loreOpen) {
    game.loreOpen.t = (game.loreOpen.t || 0) + dt;
    if (Input.justPressed('study')) {
      game.loreOpen = null;
      openStudy('play');
      return;
    }
    if (Input.justPressed('interact') || Input.justPressed('back') || Input.justPressed('confirm') ||
        Input.justPressed('jump') || Input.pointer.justClicked) {
      game.loreOpen = null;
      Audio.play('ui');
    }
    return;
  }

  if (game.dialogueOpen) {
    const d = game.dialogueOpen;
    d.t = (d.t || 0) + dt;
    const line = d.lines[d.line] || '';
    d.chars = Math.min(line.length, (d.chars || 0) + dt * 46);
    if (Input.justPressed('interact') || Input.justPressed('confirm') || Input.justPressed('jump') ||
        Input.justPressed('back') || Input.pointer.justClicked) {
      if (d.chars < line.length) {
        d.chars = line.length;
      } else if (d.line < d.lines.length - 1) {
        d.line += 1;
        d.chars = 0;
        Audio.play('talk');
      } else {
        game.dialogueOpen = null;
        Audio.play('ui');
      }
    }
    return;
  }

  if (Input.justPressed('pause')) {
    mode = 'pause';
    pauseSel = 0;
    Audio.play('ui');
    return;
  }
  if (Input.justPressed('map')) {
    mapReturn = 'play';
    mode = 'map';
    Audio.play('ui');
    return;
  }
  if (Input.justPressed('study')) {
    openStudy('play');
    return;
  }

  introT += dt;
  game.update(dt);

  if (game.pendingCinematic) {
    const c = game.pendingCinematic;
    game.pendingCinematic = null;
    startPendingCutscene(c.kind, { boss: c.boss || null }, 'play');
    return;
  }

  if (game.flags.hrimnir && game.roomId === 'root' && !game.player.dead &&
      game.bosses.every((b) => b.dead && b.deathT > 2.6)) {
    mode = 'choice';
    choiceSel = 0;
    Audio.play('ui');
  }
}

// -------------------------------------------------------------------- render

function renderFrame() {
  ctx.setTransform(display.sx, 0, 0, display.sy, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();

  if (mode === 'cutscene') {
    cinematics.draw(ctx, game);
    ctx.restore();
    return;
  }

  if (mode === 'ending') {
    const studied = game.study
      ? game.study.studiedLore.length + game.study.studiedBeasts.length
      : 0;
    drawEnding(ctx, game, endingKind || 'take', endingT, {
      time: fmtTime(game.playTime),
      deaths: game.deaths,
      shards: game.shards,
      hearts: game.player.hpMax,
      study: studied,
    });
    ctx.restore();
    return;
  }

  const titleLike = mode === 'title' || ((mode === 'controls' || mode === 'settings') && !game.room);
  if (titleLike || !game.room) {
    drawTitle(ctx, t, titleSel, menuItems(), saveInfoText(), null);
    if (mode === 'controls') drawControls(ctx, t);
    else if (mode === 'settings') drawSettings(ctx, t, settingsSel, settings, qualityInfo());
    ctx.restore();
    return;
  }

  game.shakeScale = settings.shake;
  game.draw(ctx);

  if (mode === 'play') {
    drawHUD(ctx, game, t);
    drawBanner(ctx, game);
    if (!game.dialogueOpen && !game.loreOpen) drawMessage(ctx, game);
    drawInteractPrompt(ctx, game);
    if (game.player.dead) drawDeath(ctx, game, t);
    if (introT < 6 && game.roomId === 'strand' && !game.loreOpen && !game.dialogueOpen) {
      const a = clamp(introT / 0.6, 0, 1) * clamp((6 - introT) / 1.2, 0, 1);
      if (a > 0.01) {
        ctx.save();
        ctx.globalAlpha = a * 0.9;
        text(ctx, 'A D  move    SPACE  jump    J  strike    E  interact    C  Study    ESC  pause', W / 2, H - 24, {
          size: 11, align: 'center', color: '#d7dfe4', spacing: 1.8, display: true, shadow: 'rgba(0,0,0,0.95)',
        });
        ctx.restore();
      }
    }
    if (game.loreOpen) drawLore(ctx, game, t);
    if (game.dialogueOpen) drawDialogue(ctx, game, t);
  } else if (mode === 'pause') {
    drawPause(ctx, game, pauseSel, t, !!(Audio.muted || settings.muted));
  } else if (mode === 'map') {
    drawMap(ctx, game, t);
  } else if (mode === 'controls') {
    drawControls(ctx, t);
  } else if (mode === 'settings') {
    drawSettings(ctx, t, settingsSel, settings, qualityInfo());
  } else if (mode === 'study') {
    studyScreen.draw(ctx, game);
  } else if (mode === 'choice') {
    drawChoice(ctx, t, choiceSel);
  }

  ctx.restore();
}

// ---------------------------------------------------------------------- loop

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  if (document.hidden) return;
  frameCount++;
  const dt = clamp(Number.isFinite(raw) ? raw : STEP, 0.0001, 0.1);
  acc += dt;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    update(STEP);
    acc -= STEP;
    steps++;
  }
  if (steps === 5) acc = Math.min(acc, STEP);
  trackPerformance(raw);
  renderFrame();
}

function onVisibilityChange() {
  if (!document.hidden) {
    last = performance.now();
    acc = 0;
    display.lowT = 0;
    display.highT = 0;
  }
}

function onResize() {
  applyRenderMode(false);
}

// ---------------------------------------------------------------------- boot

async function boot() {
  // Painted backdrops and bundled fonts load before the title appears.
  const images = loadImages({
    'bg/strand': 'assets/bg/strand.png',
    'bg/pass': 'assets/bg/pass.png',
    'bg/barrow': 'assets/bg/barrow.png',
    'bg/fen': 'assets/bg/fen.png',
    'bg/hall': 'assets/bg/hall.png',
    'bg/stair': 'assets/bg/stair.png',
    'bg/root': 'assets/bg/root.png',
  });
  let fonts = Promise.resolve();
  if (document.fonts && document.fonts.load) {
    fonts = Promise.all([
      document.fonts.load('500 20px Cinzel'),
      document.fonts.load('600 20px Cinzel'),
      document.fonts.load('500 20px "Cormorant Garamond"'),
      document.fonts.load('italic 500 20px "Cormorant Garamond"'),
    ]).catch(() => {});
  }
  try {
    await Promise.all([images, fonts]);
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
  } catch (e) { /* missing images fall back to painted procedural backdrops */ }

  settings = loadSettings();
  save = loadSave();
  Audio.setVolumes({ music: settings.music, ambience: settings.ambience, sfx: settings.sfx });
  Audio.setMuted(!!settings.muted);
  Audio.setMood('title');
  Audio.setRegion('strand');
  Audio.setAmbience('strand');

  applyRenderMode(true);
  Input.init();
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const bootEl = document.getElementById('boot');
  if (bootEl) {
    bootEl.style.opacity = '0';
    setTimeout(() => { bootEl.style.display = 'none'; }, 420);
  }

  window.GAME = {
    get game() { return game; },
    set game(v) { game = v; },
    get mode() { return mode; },
    set mode(v) { mode = v; },
    get frames() { return frameCount; },
    get t() { return t; },
    Audio,
    Input,
    cinematics,
    study: studyScreen,
    get settings() { return settings; },
    get display() { return display; },
    get fps() { return Math.round(display.fps); },
    get quality() {
      return {
        renderMode: settings.renderScale,
        scale: display.scale,
        width: display.bw,
        height: display.bh,
        fps: Math.round(display.fps),
        emaMs: +display.ema.toFixed(2),
        targetRatio: display.targetRatio,
      };
    },
    saveGame,
    newGame,
    continueGame,
    returnToTitle,
    start: () => newGame(),
    skipCutscene: () => cinematics.skip(),
    startEnding,
    setRenderScale: (m) => {
      if (!RENDER_SCALE_OPTIONS.includes(m)) return false;
      settings.renderScale = m;
      applySettings();
      saveSettings();
      return true;
    },
    playCinematic: (kind, data = {}, after = 'play') => {
      if (!game.room) return false;
      startPendingCutscene(kind, data, after);
      return true;
    },
    warp: (id, x, y) => {
      if (!game.room) resetGame();
      mode = 'play';
      game.loadRoom(id, x, y);
      introT = 99;
    },
    give: (what) => {
      if (what === 'all' || what === 'runes') {
        game.hasDash = true;
        game.hasDoubleJump = true;
      }
      if (what === 'study') {
        for (const i of [0, 1, 2, 3, 4, 5, 6]) {
          const id = `${['strand', 'pass', 'barrow', 'fen', 'hall', 'stair', 'root'][i]}:lore:0`;
          if (!game.study.discoveredLore.includes(id)) game.study.discoveredLore.push(id);
        }
        for (const b of ['draugr', 'wolf', 'wisp', 'rootling', 'cairn', 'hrimnir']) {
          if (!game.study.seenBeasts.includes(b)) game.study.seenBeasts.push(b);
        }
      }
    },
  };

  last = performance.now();
  acc = 0;
  requestAnimationFrame(frame);
}

boot();
