// Boot, adaptive renderer, fixed-step loop, settings and the outer state machine.

import { W, H, clamp, text } from './core.js';
import { loadImages } from './art.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Cinematics } from './cinematic.js';
import { StudyScreen } from './study.js';
import { ShopScreen, loadProfile, saveProfile, defaultProfile } from './shop.js';
import { Touch } from './touch.js';
import { DIFFICULTIES } from './difficulty.js';
import { keyLabel, REMAP_ACTIONS } from './input.js';
import {
  drawTitle, drawHUD, drawBanner, drawMessage, drawInteractPrompt, drawLore, drawDialogue,
  drawPause, drawControls, drawSettings, drawRebind, drawMap, drawDeath, drawEnding, drawChoice,
  PAUSE_ITEMS, PAUSE_GEOM, SETTING_ROWS, SETTINGS_TABS, settingsRowsForTab, settingsHit, rebindHit,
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
const shopScreen = new ShopScreen();

let game = new Game();
let save = null;
let profile = defaultProfile();
let settings = loadSettings();
let mode = 'title';
let titleSel = 0;
let pauseSel = 0;
let choiceSel = 0;
let settingsSel = 0;
let settingsTab = 0;
let rebindSel = 0;
let rebindCapturing = false;
let rebindMsg = '';
let shopReturn = 'play';
let touchEditBackup = null;
let rebindElems = [];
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
  const base = {
    music: 0.8, ambience: 0.8, sfx: 0.85, shake: true, renderScale: 'auto', muted: false,
    difficulty: 'normal', uiScale: 1, reduceMotion: false, reduceFlashing: false,
    touchMode: 'auto', touchSize: 1, touchOpacity: 0.82, touchLayout: 'standard', touchPos: null,
    keyLayout: 'physical', bindings: {},
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return base;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return base;
    for (const k of ['music', 'ambience', 'sfx']) {
      if (typeof d[k] === 'number' && Number.isFinite(d[k])) base[k] = clamp(d[k], 0, 1);
    }
    // Older saves stored shake as 0..1; it is now a simple toggle.
    if (typeof d.shake === 'number') base.shake = d.shake > 0.05;
    else if (typeof d.shake === 'boolean') base.shake = d.shake;
    if (RENDER_SCALE_OPTIONS.includes(d.renderScale)) base.renderScale = d.renderScale;
    if (DIFFICULTIES[d.difficulty]) base.difficulty = d.difficulty;
    if ([0.85, 1, 1.15, 1.3].includes(d.uiScale)) base.uiScale = d.uiScale;
    base.reduceMotion = !!d.reduceMotion;
    base.reduceFlashing = !!d.reduceFlashing;
    base.muted = !!d.muted;
    if (['auto', 'on', 'off'].includes(d.touchMode)) base.touchMode = d.touchMode;
    if (typeof d.touchSize === 'number' && Number.isFinite(d.touchSize)) base.touchSize = clamp(d.touchSize, 0.85, 1.25);
    if (typeof d.touchOpacity === 'number' && Number.isFinite(d.touchOpacity)) base.touchOpacity = clamp(d.touchOpacity, 0.25, 1);
    if (['standard', 'lefty', 'custom'].includes(d.touchLayout)) base.touchLayout = d.touchLayout;
    if (d.touchPos && typeof d.touchPos === 'object') {
      const pos = {};
      for (const [k, v] of Object.entries(d.touchPos)) {
        if (Array.isArray(v) && v.length === 2 && Number.isFinite(v[0]) && Number.isFinite(v[1])) pos[k] = [clamp(v[0], 0, W), clamp(v[1], 0, H)];
      }
      base.touchPos = pos;
    }
    if (d.keyLayout === 'physical' || d.keyLayout === 'character') base.keyLayout = d.keyLayout;
    if (d.bindings && typeof d.bindings === 'object') {
      const b = {};
      for (const [act, code] of Object.entries(d.bindings)) {
        if (typeof code === 'string' && code) b[act] = code;
      }
      base.bindings = b;
    }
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
    saveProfile(profile);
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
  if (game) {
    game.shakeScale = settings.shake ? 1 : 0;
    game.reduceMotion = !!settings.reduceMotion;
    game.reduceFlashing = !!(settings.reduceFlashing || settings.reduceMotion);
    game.uiScale = clamp(Number(settings.uiScale) || 1, 0.85, 1.3);
    if (game.particles) game.particles.density = settings.reduceMotion ? 0.35 : 1;
    if (game.weather) game.weather.density = settings.reduceMotion ? 0.4 : 1;
    if (game.room && DIFFICULTIES[settings.difficulty] && game.difficulty !== settings.difficulty) {
      game.setDifficulty(settings.difficulty);
    }
  }
  Input.configure({ bindings: settings.bindings, keyLayout: settings.keyLayout });
  Touch.setSettings(settings);
  applyRenderMode(false);
}

function runSettingAction(action) {
  if (action === 'touchLayout') {
    touchEditBackup = { touchLayout: settings.touchLayout, touchPos: settings.touchPos ? JSON.parse(JSON.stringify(settings.touchPos)) : null };
    Touch.setEditMode(true, settings, () => saveSettings());
    mode = 'touchLayout';
    Audio.play('ui');
  } else if (action === 'rebind') {
    rebindSel = 0;
    rebindCapturing = false;
    rebindMsg = '';
    mode = 'rebind';
    Audio.play('ui');
  } else if (action === 'resetBindings') {
    Input.resetBindings();
    settings.bindings = {};
    saveSettings();
    Audio.play('uiSelect');
  }
}

function adjustSetting(row, dir, absolute = null, sliderFrac = null) {
  if (!row) return;
  if (row.type === 'slider' || row.type === 'range') {
    const min = row.type === 'range' ? row.min : 0;
    const max = row.type === 'range' ? row.max : 1;
    const step = row.step ?? 0.05;
    const cur = Number(settings[row.key]);
    let next;
    if (sliderFrac != null) next = min + (max - min) * sliderFrac;
    else next = (Number.isFinite(cur) ? cur : (min + max) / 2) + dir * step;
    next = clamp(next, min, max);
    next = Math.round((next - min) / step) * step + min;
    settings[row.key] = +clamp(next, min, max).toFixed(2);
  } else if (row.type === 'choice') {
    const opts = row.options;
    let idx = opts.findIndex((o) => String(o) === String(settings[row.key]));
    if (idx < 0) idx = 0;
    idx = absolute != null ? absolute : (idx + dir + opts.length) % opts.length;
    settings[row.key] = opts[clamp(idx, 0, opts.length - 1)];
  } else if (row.type === 'action') {
    runSettingAction(row.action);
    return;
  } else {
    settings[row.key] = absolute != null ? !!absolute : !settings[row.key];
  }
  // Choosing a difficulty in the menu sets the fresh-run default as well as applying at once.
  applySettings();
  saveSettings();
  Audio.play('ui');
}

function currentRebindAction() {
  return (REMAP_ACTIONS[clamp(rebindSel, 0, REMAP_ACTIONS.length - 1)] || REMAP_ACTIONS[0])[0];
}

function startRebind(action) {
  const label = (REMAP_ACTIONS.find(([a]) => a === action) || [action, action])[1];
  rebindCapturing = true;
  rebindMsg = 'Listening for a key…';
  Input.captureNextKey((code) => {
    rebindCapturing = false;
    if (code === 'Escape') {
      rebindMsg = 'Rebind cancelled.';
      return;
    }
    settings.bindings = { ...(settings.bindings || {}), [action]: code };
    Input.configure({ bindings: settings.bindings, keyLayout: settings.keyLayout });
    saveSettings();
    rebindMsg = `${label}: ${keyLabel(code)} saved.`;
    Audio.play('uiSelect');
  });
}

function finishTouchEdit(keep) {
  if (!keep && touchEditBackup) {
    settings.touchLayout = touchEditBackup.touchLayout;
    settings.touchPos = touchEditBackup.touchPos;
  }
  Touch.setEditMode(false);
  saveSettings();
  applySettings();
  mode = 'settings';
  settingsTab = 3;
  Audio.play('uiSelect');
}

// ------------------------------------------------------------------ flow

function resetGame() {
  game = new Game();
  if (!profile) profile = defaultProfile();
  game.setProfile(profile);
  game.shakeScale = settings.shake ? 1 : 0;
  game.reduceMotion = !!settings.reduceMotion;
  game.reduceFlashing = !!(settings.reduceFlashing || settings.reduceMotion);
  game.uiScale = clamp(Number(settings.uiScale) || 1, 0.85, 1.3);
  game.particles.density = settings.reduceMotion ? 0.35 : 1;
  game.weather.density = settings.reduceMotion ? 0.4 : 1;
  game.difficulty = DIFFICULTIES[settings.difficulty] ? settings.difficulty : 'normal';
  game.onProgress = () => {
    saveProfile(profile);
    saveGame();
  };
  game.onEnding = () => {};
  return game;
}

function newGame() {
  resetGame();
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  save = null;
  titleSel = 0;
  introT = 0;
  game.setDifficulty(settings.difficulty || 'normal', { fresh: true });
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
  const y0 = H / 2 - PAUSE_GEOM.h / 2 + PAUSE_GEOM.firstItemY;
  for (let i = 0; i < PAUSE_ITEMS.length; i++) {
    const y = y0 + i * PAUSE_GEOM.step;
    if (px >= W / 2 - 172 && px <= W / 2 + 172 && py >= y - 22 && py <= y + 12) return i;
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
    case 'SHOP':
      shopReturn = 'pause';
      shopScreen.open(profile, 'pause');
      mode = 'shop';
      Audio.play('uiSelect');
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
  Touch.update(dt, game, Input, mode);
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
      // Q / Tab switch categories so every row stays reachable by touch or mouse too.
      if (Input.justPressed('map')) {
        settingsTab = (settingsTab + 1) % SETTINGS_TABS.length;
        settingsSel = 0;
        Audio.play('ui');
        return;
      }
      if (Input.justPressed('throw')) {
        settingsTab = (settingsTab - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
        settingsSel = 0;
        Audio.play('ui');
        return;
      }
      const rows = settingsRowsForTab(settingsTab);
      settingsSel = clamp(settingsSel, 0, Math.max(0, rows.length - 1));
      if (Input.pointer.justClicked) {
        const hit = settingsHit(Input.pointer.x, Input.pointer.y, settingsTab);
        if (hit) {
          if (hit.kind === 'tab') {
            settingsTab = hit.tab;
            settingsSel = 0;
            Audio.play('ui');
            return;
          }
          settingsSel = hit.local;
          const row = hit.row;
          if (row.type === 'slider' || row.type === 'range') {
            if (hit.slider != null) adjustSetting(row, 0, null, hit.slider);
            else Audio.play('ui');
          } else if (row.type === 'choice') {
            if (hit.option != null) adjustSetting(row, 0, hit.option);
            else Audio.play('ui');
          } else if (row.type === 'action') {
            adjustSetting(row, 1);
          } else {
            adjustSetting(row, 1);
          }
          if (mode !== 'settings') return;
          return;
        }
      }
      if (Input.justPressed('up')) {
        settingsSel = (settingsSel - 1 + rows.length) % rows.length;
        Audio.play('ui');
      }
      if (Input.justPressed('down')) {
        settingsSel = (settingsSel + 1) % rows.length;
        Audio.play('ui');
      }
      const row = rows[settingsSel]?.row;
      if (row) {
        if (Input.justPressed('left')) adjustSetting(row, -1);
        if (Input.justPressed('right')) adjustSetting(row, 1);
        if (Input.justPressed('confirm')) {
          if (row.type === 'choice') adjustSetting(row, 1);
          else if (row.type === 'toggle') adjustSetting(row, 0);
          else if (row.type === 'action') adjustSetting(row, 1);
          else adjustSetting(row, 1);
        }
      }
      return;
    }

    case 'rebind': {
      if (rebindCapturing) return;
      if (Input.justPressed('back') || Input.justPressed('pause')) {
        Audio.play('ui');
        mode = 'settings';
        settingsTab = 3;
        return;
      }
      if (Input.pointer.justClicked) {
        const hit = rebindHit(Input.pointer.x, Input.pointer.y);
        if (hit) {
          if (hit.kind === 'back') {
            Audio.play('ui');
            mode = 'settings';
            settingsTab = 3;
            return;
          }
          if (hit.kind === 'rebind') {
            Audio.play('uiSelect');
            startRebind(currentRebindAction());
            return;
          }
          if (hit.kind === 'row') {
            if (rebindSel === hit.index) {
              Audio.play('uiSelect');
              startRebind(currentRebindAction());
            } else {
              rebindSel = hit.index;
              rebindMsg = '';
              Audio.play('ui');
            }
            return;
          }
        }
      }
      const n = REMAP_ACTIONS.length;
      if (Input.justPressed('up') || Input.justPressed('down')) {
        rebindSel = (rebindSel + (Input.justPressed('down') ? 1 : -1) + n) % n;
        rebindMsg = '';
        Audio.play('ui');
      }
      if (Input.justPressed('left') || Input.justPressed('right')) {
        const step = Input.justPressed('right') ? 1 : -1;
        rebindSel = (rebindSel + step + n) % n;
        rebindMsg = '';
        Audio.play('ui');
      }
      if (Input.justPressed('confirm') || Input.justPressed('interact')) {
        Audio.play('uiSelect');
        startRebind(currentRebindAction());
      }
      return;
    }

    case 'touchLayout': {
      if (Input.pointer.justClicked) {
        const hit = Touch.editorHit(Input.pointer);
        if (hit === 'save') {
          finishTouchEdit(true);
          return;
        }
        if (hit === 'reset') {
          Touch.resetLayout();
          saveSettings();
          Audio.play('ui');
          return;
        }
      }
      if (Input.justPressed('special')) {
        Touch.resetLayout();
        saveSettings();
        Audio.play('ui');
      }
      if (Input.justPressed('confirm') || Input.justPressed('interact')) {
        finishTouchEdit(true);
        return;
      }
      if (Input.justPressed('back') || Input.justPressed('pause')) {
        finishTouchEdit(false);
      }
      return;
    }

    case 'shop': {
      const res = shopScreen.update(dt, game, Input, Audio);
      if (res === 'close') {
        Audio.play('ui');
        mode = shopReturn === 'pause' && game.room ? 'pause' : 'play';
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

    const titleLike = mode === 'title' || (!game.room && ['controls', 'settings', 'rebind', 'touchLayout'].includes(mode));
  if (titleLike || !game.room) {
    drawTitle(ctx, t, titleSel, menuItems(), saveInfoText(), null);
    if (mode === 'controls') drawControls(ctx, t);
    else if (mode === 'settings') drawSettings(ctx, t, settingsSel, settings, qualityInfo(), settingsTab);
    else if (mode === 'rebind') drawRebind(ctx, t, rebindSel, rebindCapturing, rebindMsg);
    else if (mode === 'touchLayout') Touch.drawEditor(ctx, game);
    ctx.restore();
    return;
  }

  game.shakeScale = settings.shake ? 1 : 0;
  game.draw(ctx);
  const uiS = clamp(Number(game.uiScale) || 1, 0.85, 1.3);
  const scaled = (fn) => {
    if (Math.abs(uiS - 1) < 0.001) { fn(); return; }
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(uiS, uiS);
    ctx.translate(-W / 2, -H / 2);
    fn();
    ctx.restore();
  };

  if (mode === 'play') {
    game.touchUi = Touch.enabled && !game.loreOpen && !game.dialogueOpen;
    drawHUD(ctx, game, t);
    drawBanner(ctx, game);
    if (!game.dialogueOpen && !game.loreOpen) scaled(() => drawMessage(ctx, game));
    scaled(() => drawInteractPrompt(ctx, game));
    if (game.touchUi && !game.player.dead) Touch.draw(ctx, game);
    if (game.player.dead) drawDeath(ctx, game, t);
    if (introT < 6 && game.roomId === 'strand' && !game.loreOpen && !game.dialogueOpen) {
      const a = clamp(introT / 0.6, 0, 1) * clamp((6 - introT) / 1.2, 0, 1);
      if (a > 0.01) {
        ctx.save();
        ctx.globalAlpha = a * 0.9;
        const touchHint = game.touchUi;
        const hintText = touchHint
          ? 'LEFT STICK move    JUMP    STRIKE    DASH    AXE    USE  interact'
          : 'A  D  move    SPACE  jump    J  strike    E  interact    C  Study    ESC  pause';
        text(ctx, hintText, W / 2, touchHint ? H - 8 : H - 24, {
          size: touchHint ? 10 : 11, align: 'center', color: '#d7dfe4', spacing: 1.6, display: true, shadow: 'rgba(0,0,0,0.95)',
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
    drawSettings(ctx, t, settingsSel, settings, qualityInfo(), settingsTab);
  } else if (mode === 'rebind') {
    drawRebind(ctx, t, rebindSel, rebindCapturing, rebindMsg);
  } else if (mode === 'touchLayout') {
    Touch.drawEditor(ctx, game);
  } else if (mode === 'shop') {
    shopScreen.draw(ctx, game);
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
    'bg/grotto': 'assets/bg/grotto.png',
    'bg/forge': 'assets/bg/forge.png',
    'bg/vault': 'assets/bg/vault.png',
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
  // Optional URL helpers for testing on desktop: ?touch=1 forces the touch pad, ?difficulty=hard preselects a mode.
  try {
    const qp = new URLSearchParams(location.search);
    if (qp.get('touch') === '1') settings.touchMode = 'on';
    if (qp.get('difficulty') && DIFFICULTIES[qp.get('difficulty')]) settings.difficulty = qp.get('difficulty');
  } catch (e) { /* no URLSearchParams */ }
  save = loadSave();
  profile = loadProfile();
  Audio.setVolumes({ music: settings.music, ambience: settings.ambience, sfx: settings.sfx });
  Audio.setMuted(!!settings.muted);
  Audio.setMood('title');
  Audio.setRegion('strand');
  Audio.setAmbience('strand');

  applyRenderMode(true);
  Input.init();
  Touch.setSettings(settings);
  Touch.init();
  applySettings();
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
    shop: shopScreen,
    Touch,
    get profile() { return profile; },
    get settings() { return settings; },
    setSetting: (k, v) => {
      settings[k] = v;
      applySettings();
      saveSettings();
      return true;
    },
    applySettings,
    setDifficulty: (id) => {
      if (!DIFFICULTIES[id]) return false;
      settings.difficulty = id;
      if (game && game.room) game.setDifficulty(id);
      saveSettings();
      return true;
    },
    openShop: () => {
      if (!game.room) return false;
      shopReturn = 'pause';
      shopScreen.open(profile, 'pause');
      mode = 'shop';
      return true;
    },
    finishTouchEdit,
    startRebind,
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
        for (const room of ['strand', 'pass', 'barrow', 'fen', 'grotto', 'vault', 'hall', 'forge', 'stair', 'root']) {
          const id = `${room}:lore:0`;
          if (!game.study.discoveredLore.includes(id)) game.study.discoveredLore.push(id);
        }
        for (const b of ['draugr', 'wolf', 'wisp', 'rootling', 'brine', 'ember', 'cairn', 'slag', 'abbess', 'hrimnir']) {
          if (!game.study.seenBeasts.includes(b)) game.study.seenBeasts.push(b);
        }
      }
      if (what === 'shards') game.addShards(100);
      if (what === 'nova') game.hasNova = true;
      if (what === 'flags') { game.flags.cairn = true; game.flags.slag = true; game.flags.hrimnir = true; game.hasDash = true; game.hasDoubleJump = true; }
    },
  };

  last = performance.now();
  acc = 0;
  requestAnimationFrame(frame);
}

boot();
