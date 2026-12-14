// Boot, main loop and the outer state machine.

import { W, H, clamp, TAU, rgba, text, wrapText } from './core.js';
import { loadImages, drawVignette } from './art.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import {
  drawTitle, drawHUD, drawBanner, drawMessage, drawInteractPrompt, drawLore,
  drawPause, drawControls, drawMap, drawDeath, drawEnding, drawChoice, PAUSE_ITEMS,
} from './ui.js';

const SAVE_KEY = 'ragnarok-last-oath-save-v1';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = true;
ctx.imageSmoothingQuality = 'high';

let game = new Game();
let save = null;
let mode = 'title';
let titleSel = 0;
let pauseSel = 0;
let choiceSel = 0;
let endingKind = null;
let t = 0;
let acc = 0;
let last = performance.now();
let prologueT = 0;
let prologueLines = [];
let introT = 0;

const menuItems = () => ['NEW OATH', ...(save ? ['CONTINUE'] : []), 'CONTROLS'];
const PROLOGUE = [
  'The World Tree is dying, and the nine realms are coming loose.',
  'The gods are gone. The dead are not.',
  'You were exiled for an oath you kept. Now you must keep it again.',
];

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
  } catch (e) {
    /* storage may be full or blocked */
  }
}

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function newGame() {
  game = new Game();
  game.onProgress = () => saveGame();
  game.onEnding = () => {
    /* handled by polling the boss state */
  };
  game.loadRoom('strand', 150, 480);
  prologueT = 0;
  prologueLines = PROLOGUE;
  mode = 'prologue';
  Audio.init();
  Audio.setRegion('strand');
  Audio.setMood('explore');
}

function continueGame() {
  game = new Game();
  game.onProgress = () => saveGame();
  game.applySave(save);
  mode = 'play';
  introT = 0;
  Audio.init();
  Audio.setMood('explore');
}

function returnToTitle() {
  save = loadSave();
  mode = 'title';
  titleSel = 0;
  game = new Game();
  Audio.setMood('title');
}

// ------------------------------------------------------------------- update

function update(dt) {
  Input.update();
  t += dt;

  if (!Audio.unlocked && (Input.anyKeyPressed || Input.pointer.clicked)) {
    Audio.init();
    Audio.setMood(mode === 'title' ? 'title' : 'explore');
  }
  Audio.tick();

  if (mode === 'title') {
    const items = menuItems();
    if (Input.justPressed('up')) {
      titleSel = (titleSel - 1 + items.length) % items.length;
      Audio.play('ui');
    }
    if (Input.justPressed('down')) {
      titleSel = (titleSel + 1) % items.length;
      Audio.play('ui');
    }
    if (Input.justPressed('confirm') || Input.justPressed('jump')) {
      Audio.play('uiSelect');
      const label = items[titleSel];
      if (label === 'NEW OATH') newGame();
      else if (label === 'CONTINUE') continueGame();
      else mode = 'controls';
    }
    if (Input.justPressed('back')) Audio.toggleMuted();
    return;
  }

  if (mode === 'prologue') {
    prologueT += dt;
    if (prologueT > 7.5 || Input.justPressed('confirm') || Input.justPressed('jump')) {
      mode = 'play';
      introT = 0;
    }
    return;
  }

  if (mode === 'controls') {
    if (Input.justPressed('confirm') || Input.justPressed('back') || Input.justPressed('interact')) {
      mode = save && !game.room ? 'title' : game.room ? 'pause' : 'title';
      if (mode === 'title') titleSel = 0;
    }
    return;
  }

  if (mode === 'ending') {
    if (Input.justPressed('confirm') || Input.justPressed('jump')) {
      endingKind = null;
      returnToTitle();
    }
    return;
  }

  if (mode === 'choice') {
    if (Input.justPressed('up') || Input.justPressed('down')) {
      choiceSel = 1 - choiceSel;
      Audio.play('ui');
    }
    if (Input.justPressed('confirm') || Input.justPressed('jump')) {
      endingKind = choiceSel === 0 ? 'take' : 'release';
      mode = 'ending';
      Audio.play('victory');
      Audio.setMood('ending');
    }
    return;
  }

  if (mode === 'map') {
    if (Input.justPressed('map') || Input.justPressed('back') || Input.justPressed('confirm')) {
      mode = 'play';
    }
    return;
  }

  if (mode === 'pause') {
    if (Input.justPressed('up')) {
      pauseSel = (pauseSel + PAUSE_ITEMS.length - 1) % PAUSE_ITEMS.length;
      Audio.play('ui');
    }
    if (Input.justPressed('down')) {
      pauseSel = (pauseSel + 1) % PAUSE_ITEMS.length;
      Audio.play('ui');
    }
    if (Input.justPressed('pause') || Input.justPressed('back')) mode = 'play';
    if (Input.justPressed('confirm') || Input.justPressed('attack')) {
      Audio.play('uiSelect');
      switch (PAUSE_ITEMS[pauseSel]) {
        case 'RESUME':
          mode = 'play';
          break;
        case 'MAP':
          mode = 'map';
          break;
        case 'CONTROLS':
          mode = 'controls';
          break;
        case 'SOUND':
          Audio.toggleMuted();
          break;
        case 'ABANDON RUN':
          returnToTitle();
          break;
      }
    }
    return;
  }

  // ---- playing
  if (game.loreOpen) {
    if (Input.justPressed('interact') || Input.justPressed('back') || Input.justPressed('confirm') || Input.justPressed('jump')) {
      game.loreOpen = null;
      Audio.play('ui');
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
    mode = 'map';
    Audio.play('ui');
    return;
  }

  introT += dt;
  game.update(dt);

  if (game.flags.hrimnir && game.bosses.every((b) => b.dead && b.deathT > 2.6) && !game.player.dead) {
    if (mode === 'play') {
      mode = 'choice';
      choiceSel = 0;
      choiceT = 0;
    }
  }
}

let choiceT = 0;
let frameCount = 0;

// -------------------------------------------------------------------- render

function render() {
  ctx.save();
  if (mode === 'title') {
    drawTitle(ctx, t, titleSel, !!save, save ? `last oath: ${save.roomName || save.room}` : '');
    ctx.restore();
    return;
  }

  if (mode === 'prologue') {
    ctx.fillStyle = '#05070b';
    ctx.fillRect(0, 0, W, H);
    const a = clamp(prologueT / 1.2, 0, 1);
    prologueLines.forEach((ln, i) => {
      const f = clamp((prologueT - 0.7 - i * 1.05) / 1.0, 0, 1);
      text(ctx, ln, W / 2, 220 + i * 44, {
        size: 20, align: 'center', color: `rgba(232,226,212,${f * 0.92})`, italic: true,
      });
    });
    text(ctx, 'press ENTER to walk', W / 2, H - 70, {
      size: 12, align: 'center', color: `rgba(216,189,134,${0.6 * a})`, spacing: 3,
    });
    drawVignette(ctx, 1);
    ctx.restore();
    return;
  }

  game.draw(ctx);

  if (mode !== 'ending' && mode !== 'choice') {
    drawHUD(ctx, game, t);
    drawBanner(ctx, game);
    drawMessage(ctx, game);
    drawInteractPrompt(ctx, game);
    if (game.player.dead) drawDeath(ctx, game, t);
    if (introT < 4.5 && game.roomId === 'strand') {
      const a = clamp(introT / 0.8, 0, 1) * clamp((4.5 - introT) / 1, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      text(ctx, 'A  D  move      SPACE  jump      J  strike', W / 2, H - 30, {
        size: 12, align: 'center', color: '#cfd8de', spacing: 2,
      });
      ctx.restore();
    }
  }

  if (mode === 'pause') drawPause(ctx, game, pauseSel, t, Audio.muted);
  if (mode === 'map') drawMap(ctx, game, t);
  if (mode === 'controls') drawControls(ctx, t);
  if (game.loreOpen) drawLore(ctx, game, t);
  if (mode === 'choice') drawChoice(ctx, t, choiceSel);
  if (mode === 'ending') {
    drawEnding(ctx, game, endingKind, t, {
      time: fmtTime(game.playTime),
      deaths: game.deaths,
      shards: game.shards,
      hearts: game.player.hpMax,
    });
  }
  ctx.restore();
}

// ---------------------------------------------------------------------- loop

function frame(now) {
  frameCount++;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  acc += dt;
  let steps = 0;
  while (acc >= 1 / 60 && steps < 5) {
    update(1 / 60);
    acc -= 1 / 60;
    steps++;
  }
  if (steps === 0) {
    // very high refresh rates: still update menus smoothly
    if (dt < 1 / 60) update(Math.max(dt, 1 / 240));
  }
  render();
  requestAnimationFrame(frame);
}

async function boot() {
  await loadImages({
    'bg/strand': 'assets/bg/strand.png',
    'bg/pass': 'assets/bg/pass.png',
    'bg/barrow': 'assets/bg/barrow.png',
    'bg/fen': 'assets/bg/fen.png',
    'bg/hall': 'assets/bg/hall.png',
    'bg/stair': 'assets/bg/stair.png',
    'bg/root': 'assets/bg/root.png',
  });
  const bootEl = document.getElementById('boot');
  if (bootEl) bootEl.style.display = 'none';
  Input.init();
  save = loadSave();
  Audio.setMood('title');
  window.GAME = {
    get game() { return game; },
    get mode() { return mode; },
    set mode(v) { mode = v; },
    get frames() { return frameCount; },
    Audio,
    Input,
    saveGame,
    newGame,
    start: () => newGame(),
    warp: (id, x, y) => {
      mode = 'play';
      game.loadRoom(id, x, y);
    },
    give: (what) => {
      if (what === 'all') {
        game.hasDash = true;
        game.hasDoubleJump = true;
      }
    },
  };
  last = performance.now();
  requestAnimationFrame(frame);
}

boot();
