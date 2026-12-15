// World data: seven interconnected rooms.
// Solids are rectangles in room pixels: [x, y, w, h, kind].
// 'rock' is a solid mass, 'ledge' a thin shelf, 'column' a hanging pillar.

const R = (x, y, w, h, kind = 'rock') => ({ x, y, w, h, kind });

export const ROOMS = {
  strand: {
    name: 'Frostfall Strand',
    subtitle: 'The shore where the dead wash in',
    bg: 'strand',
    w: 1600,
    h: 576,
    ambient: 'snow',
    music: 'explore',
    palette: {
      rockLit: '#4a5d68', rockMid: '#28363e', rockDeep: '#0a1116',
      rim: '#c3dbe4', accent: '#7fd8e8', fog: '#a9c4d0', grade: '#24445e', gradeA: 0.16,
      glow: '#9fe8ff',
    },
    solids: [
      R(0, 0, 32, 576), R(1568, 0, 32, 576), R(0, 480, 1600, 96),
      R(352, 384, 176, 22, 'ledge'), R(624, 312, 144, 22, 'ledge'),
      R(848, 384, 160, 22, 'ledge'), R(1104, 288, 176, 22, 'ledge'),
    ],
    hazards: [],
    doors: [
      { x: 1518, y: 404, w: 50, h: 76, to: 'pass', tx: 110, ty: 440, label: 'Ashen Pass' },
    ],
    shrine: { x: 214, y: 480 },
    start: { x: 150, y: 480 },
    enemies: [
      { t: 'draugr', x: 700, y: 480 },
      { t: 'draugr', x: 980, y: 480 },
      { t: 'draugr', x: 1210, y: 480 },
    ],
    pickups: [{ t: 'shard', x: 1192, y: 262 }],
    lore: [
      {
        x: 1044, y: 480,
        title: 'The Last Oath',
        lines: [
          'I swore to hold the gate until the tree stood whole again.',
          'The gate is dust. The tree is failing. The oath remains.',
          '— carved by a hand that stopped halfway.',
        ],
      },
    ],
    decor: [
      { t: 'torch', x: 118, y: 480 }, { t: 'torch', x: 560, y: 480 },
      { t: 'torch', x: 1330, y: 480 }, { t: 'shipwreck', x: 1390, y: 480 },
      { t: 'bones', x: 460, y: 480 }, { t: 'bones', x: 830, y: 480 },
      { t: 'stones', x: 300, y: 480 },
    ],
  },

  pass: {
    name: 'Ashen Pass',
    subtitle: 'The mountain remembers every pyre',
    bg: 'pass',
    w: 1760,
    h: 576,
    ambient: 'ash',
    music: 'explore',
    palette: {
      rockLit: '#4b332c', rockMid: '#291a18', rockDeep: '#0b0706',
      rim: '#e8a06a', accent: '#ff8a3d', fog: '#b8836a', grade: '#4a2016', gradeA: 0.2,
      glow: '#ffb066',
    },
    solids: [
      R(0, 0, 1760, 32), R(0, 0, 32, 576), R(1728, 0, 32, 576),
      R(0, 440, 420, 136), R(540, 440, 400, 136), R(1060, 440, 700, 136),
      R(1266, 376, 110, 20, 'ledge'),
      R(1400, 312, 360, 24, 'ledge'),
      R(1600, 215, 40, 97, 'column'),
    ],
    hazards: [
      { x: 420, y: 528, w: 120, h: 48, kind: 'spike' },
      { x: 940, y: 520, w: 120, h: 56, kind: 'spike' },
    ],
    doors: [
      { x: 34, y: 364, w: 50, h: 76, to: 'strand', tx: 1462, ty: 480, label: 'Frostfall Strand' },
      { x: 1660, y: 236, w: 50, h: 76, to: 'barrow', tx: 1300, ty: 440, label: 'Hollow Barrow' },
      { x: 1660, y: 364, w: 50, h: 76, to: 'fen', tx: 96, ty: 480, label: 'Weeping Fen' },
    ],
    shrine: { x: 180, y: 440 },
    enemies: [
      { t: 'draugr', x: 300, y: 440 },
      { t: 'draugr', x: 760, y: 440 },
      { t: 'wolf', x: 1300, y: 440 },
      { t: 'wisp', x: 620, y: 300 },
    ],
    pickups: [{ t: 'mead', x: 1300, y: 350 }],
    lore: [
      {
        x: 900, y: 440,
        title: 'Wind over Ash',
        lines: [
          'The pass eats the cautious and the bold alike.',
          'Lean into the gale. The rune-bound learn to run on air.',
          'Beyond the black teeth the ground begins again.',
        ],
      },
    ],
    decor: [
      { t: 'torch', x: 120, y: 440 }, { t: 'torch', x: 700, y: 440 },
      { t: 'torch', x: 1500, y: 440 }, { t: 'bones', x: 240, y: 440 },
      { t: 'stones', x: 620, y: 440 }, { t: 'stones', x: 1180, y: 440 },
      { t: 'ashpile', x: 860, y: 440 },
    ],
  },

  barrow: {
    name: 'Hollow Barrow',
    subtitle: 'Kings without a kingdom',
    bg: 'barrow',
    w: 1440,
    h: 576,
    ambient: 'motes',
    music: 'explore',
    palette: {
      rockLit: '#4b566c', rockMid: '#28303f', rockDeep: '#080b12',
      rim: '#8fdcff', accent: '#4fd2e8', fog: '#7b8fae', grade: '#16244a', gradeA: 0.12,
      glow: '#6fe4ff',
    },
    solids: [
      R(0, 0, 1440, 32), R(0, 0, 32, 576), R(1408, 0, 32, 576),
      R(0, 440, 1440, 136),
      R(300, 32, 64, 236, 'column'), R(700, 32, 64, 300, 'column'), R(1000, 32, 64, 196, 'column'),
      R(120, 376, 150, 64), R(400, 320, 120, 20, 'ledge'),
      R(560, 240, 120, 20, 'ledge'), R(820, 300, 140, 20, 'ledge'), R(1150, 340, 140, 20, 'ledge'),
    ],
    hazards: [
      { x: 500, y: 420, w: 96, h: 20, kind: 'spike' },
      { x: 880, y: 420, w: 80, h: 20, kind: 'spike' },
    ],
    doors: [
      { x: 1348, y: 364, w: 50, h: 76, to: 'pass', tx: 1560, ty: 312, label: 'Ashen Pass' },
    ],
    shrine: { x: 384, y: 440 },
    enemies: [
      { t: 'draugr', x: 520, y: 440 },
      { t: 'draugr', x: 920, y: 440 },
      { t: 'wisp', x: 660, y: 200 },
      { t: 'wisp', x: 1120, y: 190 },
    ],
    pickups: [
      { t: 'rune_dash', x: 195, y: 338 },
      { t: 'heart', x: 1180, y: 310 },
      { t: 'shard', x: 610, y: 210 },
    ],
    lore: [
      {
        x: 640, y: 440,
        title: 'The Barrow Kings',
        lines: [
          'They buried their kings standing, so they could keep watch.',
          'The watch never ended. The kings never rested.',
          'The rune of the Quick Step was set here to carry the living out.',
        ],
      },
    ],
    decor: [
      { t: 'torch', x: 130, y: 376 }, { t: 'torch', x: 420, y: 440 },
      { t: 'torch', x: 620, y: 440 }, { t: 'torch', x: 1000, y: 440 },
      { t: 'torch', x: 1180, y: 440 }, { t: 'bones', x: 560, y: 440 },
      { t: 'roots', x: 760, y: 32 }, { t: 'sarcophagus', x: 1240, y: 440 },
    ],
  },

  fen: {
    name: 'Weeping Fen',
    subtitle: 'The water keeps what the fire leaves',
    bg: 'fen',
    w: 1760,
    h: 608,
    ambient: 'spores',
    music: 'explore',
    palette: {
      rockLit: '#3e4b41', rockMid: '#232c26', rockDeep: '#070b09',
      rim: '#bce0aa', accent: '#dfe878', fog: '#9db39c', grade: '#264236', gradeA: 0.2,
      glow: '#c8f08a',
    },
    solids: [
      R(0, 0, 1760, 32), R(0, 0, 32, 608), R(1728, 0, 32, 608),
      R(0, 480, 400, 128), R(700, 480, 260, 128),
      R(508, 452, 132, 36), R(960, 400, 160, 20, 'ledge'), R(1200, 340, 100, 20, 'ledge'),
      R(1360, 480, 400, 128),
    ],
    hazards: [
      { x: 400, y: 552, w: 300, h: 56, kind: 'water' },
      { x: 1120, y: 552, w: 240, h: 56, kind: 'water' },
    ],
    doors: [
      { x: 34, y: 404, w: 50, h: 76, to: 'pass', tx: 1600, ty: 440, label: 'Ashen Pass' },
      { x: 1678, y: 404, w: 50, h: 76, to: 'grotto', tx: 110, ty: 480, label: 'Whalebone Grotto' },
    ],
    shrine: { x: 168, y: 480 },
    enemies: [
      { t: 'wolf', x: 250, y: 480 },
      { t: 'wolf', x: 840, y: 480 },
      { t: 'wisp', x: 1010, y: 300 },
      { t: 'wisp', x: 1480, y: 400 },
      { t: 'draugr', x: 1560, y: 480 },
    ],
    pickups: [
      { t: 'shard', x: 1030, y: 372 },
      { t: 'heart', x: 1248, y: 312 },
    ],
    lore: [
      {
        x: 620, y: 480,
        title: 'What the Water Keeps',
        lines: [
          'The fen drank the valley and everyone in it.',
          'They still light lamps under the black water, for travellers who never come.',
          'Do not answer if they call your name.',
        ],
      },
    ],
    decor: [
      { t: 'torch', x: 120, y: 480 }, { t: 'reeds', x: 320, y: 480 },
      { t: 'stones', x: 560, y: 452 },
      { t: 'deadtree', x: 760, y: 480 }, { t: 'lantern', x: 980, y: 400 },
      { t: 'reeds', x: 1420, y: 480 }, { t: 'sunken', x: 1300, y: 528 },
      { t: 'reeds', x: 1660, y: 480 },
    ],
  },

  hall: {
    name: 'Fallen Hall',
    subtitle: 'Where the horns went silent',
    bg: 'hall',
    w: 1920,
    h: 576,
    ambient: 'embers',
    music: 'explore',
    palette: {
      rockLit: '#57432f', rockMid: '#33251a', rockDeep: '#0b0604',
      rim: '#f4cf94', accent: '#ffc061', fog: '#c4a37a', grade: '#4a2f1c', gradeA: 0.18,
      glow: '#ffcf8a',
    },
    solids: [
      R(0, 0, 1920, 32), R(0, 0, 32, 576), R(1888, 0, 32, 576), R(0, 460, 1920, 116),
      R(420, 360, 200, 22, 'ledge'), R(780, 380, 160, 22, 'ledge'),
      R(1100, 340, 200, 22, 'ledge'), R(1450, 380, 180, 22, 'ledge'),
    ],
    hazards: [],
    doors: [
      { x: 34, y: 384, w: 50, h: 76, to: 'grotto', tx: 1940, ty: 480, label: 'Whalebone Grotto' },
      { x: 1838, y: 384, w: 50, h: 76, to: 'forge', tx: 110, ty: 480, label: 'The Cinder Forge', sealed: 'cairn' },
    ],
    shrine: { x: 210, y: 460 },
    enemies: [
      { t: 'draugr', x: 760, y: 460 },
      { t: 'wisp', x: 660, y: 300 },
    ],
    boss: { t: 'cairn', x: 1420, y: 460, arena: [980, 1880] },
    pickups: [],
    lore: [
      {
        x: 620, y: 460,
        title: 'The Empty Halls',
        lines: [
          'High seat empty. Horns dry. The hearth cold for a hundred winters.',
          'Something still sits at the far end, counting the stones of its own grave.',
          'It does not want the hall. It wants the oath you carry.',
        ],
      },
    ],
    decor: [
      { t: 'torch', x: 140, y: 460 }, { t: 'shields', x: 300, y: 300 },
      { t: 'banner', x: 520, y: 32 }, { t: 'hearth', x: 900, y: 460 },
      { t: 'banner', x: 1260, y: 32 }, { t: 'benches', x: 1500, y: 460 },
      { t: 'shields', x: 1760, y: 300 }, { t: 'torch', x: 1800, y: 460 },
    ],
  },

  stair: {
    name: 'The Long Stair',
    subtitle: 'Every step a year',
    bg: 'stair',
    w: 1440,
    h: 760,
    ambient: 'motes',
    music: 'explore',
    palette: {
      rockLit: '#525879', rockMid: '#2e3252', rockDeep: '#0a0d1e',
      rim: '#d7dcff', accent: '#a9b8ff', fog: '#9aa2cf', grade: '#1e2450', gradeA: 0.14,
      glow: '#bcc6ff',
    },
    solids: [
      R(0, 0, 1440, 32), R(0, 0, 32, 760), R(1408, 0, 32, 760), R(0, 680, 1440, 80),
      R(200, 545, 200, 20, 'ledge'),
      R(480, 415, 200, 20, 'ledge'),
      R(760, 295, 200, 20, 'ledge'),
      R(1060, 170, 220, 20, 'ledge'),
      R(1260, 86, 148, 20, 'ledge'),
    ],
    hazards: [],
    doors: [
      { x: 34, y: 604, w: 50, h: 76, to: 'forge', tx: 1940, ty: 480, label: 'The Cinder Forge' },
      { x: 1286, y: 44, w: 50, h: 76, to: 'root', tx: 110, ty: 500, label: "Hrímnir's Root" },
    ],
    shrine: { x: 150, y: 680 },
    enemies: [
      { t: 'wolf', x: 300, y: 680 },
      { t: 'wisp', x: 700, y: 420 },
      { t: 'wisp', x: 980, y: 300 },
      { t: 'draugr', x: 1140, y: 170 },
    ],
    pickups: [
      { t: 'shard', x: 300, y: 519 },
      { t: 'heart', x: 1120, y: 144 },
    ],
    lore: [
      {
        x: 560, y: 680,
        title: 'The Long Stair',
        lines: [
          'The stair was built for gods. The gods stopped climbing.',
          'Now the wind climbs it, and the snow, and one stubborn dead man.',
          'At the top, the tree still breathes. Barely.',
        ],
      },
    ],
    decor: [
      { t: 'torch', x: 120, y: 680 }, { t: 'statue', x: 900, y: 680 },
      { t: 'banner', x: 1300, y: 560 }, { t: 'stones', x: 420, y: 680 },
      { t: 'torch', x: 1180, y: 170 },
    ],
  },

  root: {
    name: "Hrímnir's Root",
    subtitle: 'The heart of the dying tree',
    bg: 'root',
    w: 1760,
    h: 608,
    ambient: 'embers',
    music: 'boss',
    palette: {
      rockLit: '#4a3446', rockMid: '#281b2c', rockDeep: '#09060b',
      rim: '#ff9ab0', accent: '#7ff0ff', fog: '#b07fa8', grade: '#341030', gradeA: 0.22,
      glow: '#ff8fb0',
    },
    solids: [
      R(0, 0, 1760, 32), R(0, 0, 32, 608), R(1728, 0, 32, 608), R(0, 500, 1760, 108),
      R(300, 32, 54, 280, 'column'), R(1480, 32, 54, 300, 'column'),
      R(420, 400, 180, 20, 'ledge'), R(680, 330, 160, 20, 'ledge'),
      R(980, 400, 180, 20, 'ledge'), R(1250, 350, 160, 20, 'ledge'),
    ],
    hazards: [],
    doors: [
      { x: 34, y: 424, w: 50, h: 76, to: 'stair', tx: 200, ty: 680, label: 'The Long Stair' },
    ],
    shrine: { x: 170, y: 500 },
    enemies: [
      { t: 'wisp', x: 600, y: 300 },
      { t: 'wisp', x: 900, y: 260 },
    ],
    boss: { t: 'hrimnir', x: 1400, y: 500, arena: [1000, 1740] },
    pickups: [],
    lore: [
      {
        x: 560, y: 500,
        title: 'Hrímnir',
        lines: [
          'Beneath the frost kingdom something turns in its sleep.',
          'It has no name the gods would speak. The runes call it Hrímnir: the Winter That Wakes.',
          'It is not the end of the tree. It is the thing that eats the end.',
        ],
      },
    ],
    decor: [
      { t: 'roots', x: 800, y: 32 }, { t: 'roots', x: 1150, y: 32 },
      { t: 'torch', x: 120, y: 500 }, { t: 'statue', x: 1440, y: 500 },
      { t: 'bones', x: 700, y: 500 },
    ],
  },

  // ---------------------------------------------------------------- new rooms

  grotto: {
    name: 'Whalebone Grotto',
    subtitle: 'The sea keeps its dead below the fen',
    bg: 'grotto',
    w: 2080,
    h: 640,
    ambient: 'bubbles',
    music: 'explore',
    palette: {
      rockLit: '#39566a', rockMid: '#1d3341', rockDeep: '#060d14',
      rim: '#9ff0f2', accent: '#5fe6e0', fog: '#6fa2b8', grade: '#0f3550', gradeA: 0.22,
      glow: '#7fe9ff',
    },
    solids: [
      R(0, 0, 2080, 32), R(0, 0, 32, 640), R(2048, 0, 32, 640),
      R(0, 480, 400, 160), R(500, 480, 260, 160), R(860, 480, 420, 160), R(1380, 480, 700, 160),
      R(110, 386, 140, 20, 'ledge'), R(60, 296, 190, 20, 'ledge'),
      R(920, 390, 160, 20, 'ledge'), R(1160, 320, 150, 20, 'ledge'),
      R(1780, 392, 150, 20, 'ledge'), R(1580, 306, 160, 20, 'ledge'),
      R(1850, 150, 150, 20, 'ledge'),
    ],
    hazards: [
      { x: 400, y: 560, w: 100, h: 80, kind: 'water' },
      { x: 760, y: 560, w: 100, h: 80, kind: 'water' },
      { x: 1280, y: 560, w: 100, h: 80, kind: 'water' },
      { x: 1890, y: 150, w: 80, h: 330, kind: 'updraft' },
    ],
    doors: [
      { x: 34, y: 404, w: 50, h: 76, to: 'fen', tx: 1600, ty: 480, label: 'Weeping Fen' },
      { x: 34, y: 220, w: 50, h: 76, to: 'vault', tx: 110, ty: 500, label: 'The Drowned Vault' },
      { x: 1996, y: 404, w: 50, h: 76, to: 'hall', tx: 104, ty: 460, label: 'Fallen Hall', sealed: 'grotto_open' },
    ],
    shrine: { x: 170, y: 480 },
    seals: [
      { x: 1046, y: 392, w: 44, h: 88, hp: 28, name: 'Tide Seal' },
      { x: 1652, y: 218, w: 44, h: 88, hp: 28, name: 'Tide Seal' },
    ],
    enemies: [
      { t: 'brine', x: 650, y: 480 },
      { t: 'wisp', x: 1120, y: 300 },
      { t: 'draugr', x: 1460, y: 480 },
      { t: 'brine', x: 1760, y: 480 },
    ],
    pickups: [
      { t: 'shard', x: 592, y: 446 },
      { t: 'shard', x: 1230, y: 440 },
      { t: 'shard', x: 1670, y: 268 },
      { t: 'mead', x: 1924, y: 118 },
    ],
    lore: [
      {
        x: 548, y: 480,
        title: 'The Whalebone Road',
        lines: [
          'A whale swam up the fen when the sea still reached it. It did not swim back.',
          'The seals on the east gate were grown, not carved. Break them both and the way remembers itself.',
          'Where the water climbs, a drowned stair waits behind the old door.',
        ],
      },
    ],
    decor: [
      { t: 'lantern', x: 900, y: 420 }, { t: 'sunken', x: 1310, y: 592 },
      { t: 'bones', x: 1500, y: 480 }, { t: 'stones', x: 1700, y: 480 },
      { t: 'torch', x: 720, y: 480 }, { t: 'roots', x: 1900, y: 32 },
      { t: 'sunken', x: 430, y: 640 }, { t: 'sunken', x: 800, y: 640 },
    ],
  },

  vault: {
    name: 'The Drowned Vault',
    subtitle: 'What the tide swore to keep',
    bg: 'vault',
    w: 1280,
    h: 608,
    ambient: 'motes',
    music: 'explore',
    palette: {
      rockLit: '#4a5578', rockMid: '#252e4c', rockDeep: '#070a16',
      rim: '#cfe0ff', accent: '#8fb8ff', fog: '#8f9fc9', grade: '#1a2450', gradeA: 0.22,
      glow: '#b8d4ff',
    },
    solids: [
      R(0, 0, 1280, 32), R(0, 0, 32, 608), R(1248, 0, 32, 608), R(0, 500, 1280, 108),
      R(180, 420, 160, 20, 'ledge'), R(460, 340, 140, 20, 'ledge'),
      R(760, 420, 160, 20, 'ledge'), R(1040, 340, 150, 20, 'ledge'),
    ],
    hazards: [],
    doors: [
      { x: 34, y: 424, w: 50, h: 76, to: 'grotto', tx: 110, ty: 296, label: 'Whalebone Grotto' },
    ],
    shrine: { x: 150, y: 500 },
    enemies: [
      { t: 'brine', x: 560, y: 500 },
      { t: 'wisp', x: 700, y: 300 },
    ],
    boss: { t: 'abbess', x: 1080, y: 500, arena: [820, 1240] },
    pickups: [
      { t: 'heart', x: 252, y: 380 },
      { t: 'shard', x: 530, y: 300 },
      { t: 'shard', x: 840, y: 380 },
      { t: 'shard', x: 1116, y: 300 },
    ],
    lore: [
      {
        x: 420, y: 500,
        title: 'The Drowned Vow',
        lines: [
          'A vow spoken under the tide cannot be unsaid. The Abbess keeps every one of them.',
          'She was a seer before the water took her, and she still counts the debts of the living.',
          'Break her crown and the vault will let its treasures go.',
        ],
      },
    ],
    decor: [
      { t: 'lantern', x: 300, y: 420 }, { t: 'statue', x: 620, y: 500 },
      { t: 'sunken', x: 900, y: 560 }, { t: 'banner', x: 500, y: 32 },
      { t: 'roots', x: 1000, y: 32 }, { t: 'stones', x: 720, y: 500 },
    ],
  },

  forge: {
    name: 'The Cinder Forge',
    subtitle: 'Where the gods hammered their last blades',
    bg: 'forge',
    w: 2080,
    h: 640,
    ambient: 'embers',
    music: 'explore',
    palette: {
      rockLit: '#5b3a2c', rockMid: '#321d16', rockDeep: '#0b0504',
      rim: '#ffc27a', accent: '#ff7a3a', fog: '#c08560', grade: '#4f1f10', gradeA: 0.22,
      glow: '#ff9a52',
    },
    solids: [
      R(0, 0, 2080, 32), R(0, 0, 32, 640), R(2048, 0, 32, 640),
      R(0, 480, 520, 160), R(620, 480, 420, 160), R(1140, 480, 940, 160),
      R(300, 392, 150, 20, 'ledge'), R(700, 384, 150, 20, 'ledge'), R(980, 360, 90, 20, 'ledge'),
      R(1280, 372, 160, 20, 'ledge'), R(1500, 300, 160, 20, 'ledge'), R(1780, 372, 150, 20, 'ledge'),
    ],
    hazards: [
      { x: 520, y: 560, w: 100, h: 80, kind: 'lava' },
      { x: 1040, y: 560, w: 100, h: 80, kind: 'lava' },
      { x: 800, y: 404, w: 44, h: 76, kind: 'flame', period: 2.8, on: 1.05, phase: 0 },
      { x: 930, y: 404, w: 44, h: 76, kind: 'flame', period: 3.1, on: 1.15, phase: 1.4 },
      { x: 1330, y: 404, w: 44, h: 76, kind: 'flame', period: 2.6, on: 1.0, phase: 0.6 },
    ],
    doors: [
      { x: 34, y: 404, w: 50, h: 76, to: 'hall', tx: 1790, ty: 460, label: 'Fallen Hall' },
      { x: 1996, y: 404, w: 50, h: 76, to: 'stair', tx: 120, ty: 680, label: 'The Long Stair', sealed: 'slag' },
    ],
    shrine: { x: 150, y: 480 },
    enemies: [
      { t: 'ember', x: 760, y: 360 },
      { t: 'wisp', x: 960, y: 320 },
      { t: 'ember', x: 1180, y: 330 },
    ],
    boss: { t: 'slag', x: 1700, y: 480, arena: [1220, 2030] },
    pickups: [
      { t: 'shard', x: 372, y: 354 },
      { t: 'shard', x: 1018, y: 322 },
      { t: 'shard', x: 1570, y: 262 },
      { t: 'heart', x: 1850, y: 334 },
    ],
    lore: [
      {
        x: 680, y: 480,
        title: 'The Cinder Forge',
        lines: [
          'Here the gods beat swords into ploughshares, then beat the ploughshares back into swords.',
          'The last thing they forged was a hound to guard the coals. It has not cooled since.',
          'The stair beyond the forge leads up to the root. Nothing climbs back down the same.',
        ],
      },
    ],
    decor: [
      { t: 'hearth', x: 240, y: 480 }, { t: 'torch', x: 640, y: 480 },
      { t: 'anvil', x: 730, y: 480 }, { t: 'chain', x: 1100, y: 32 },
      { t: 'banner', x: 1420, y: 32 }, { t: 'anvil', x: 1900, y: 480 },
      { t: 'torch', x: 1960, y: 480 }, { t: 'bones', x: 1210, y: 480 },
    ],
  },
};

export const ROOM_ORDER = ['strand', 'pass', 'barrow', 'fen', 'grotto', 'vault', 'hall', 'forge', 'stair', 'root'];

export const ROOM_NAMES = Object.fromEntries(Object.entries(ROOMS).map(([k, v]) => [k, v.name]));

// Rooms whose weather and light come from lamps, fires and runes rather than sky.
export const INDOOR_ROOMS = new Set(['barrow', 'grotto', 'vault', 'hall', 'forge', 'root']);

// Travellers with real schedules: they keep to a range by day, draw close to
// their fire at night, pause to think, and greet the oath-keeper when near.
export const ROOM_NPCS = {
  strand: [{
    id: 'strand:sighvat', name: 'Sighvat the Unhoused', kind: 'skald',
    x: 318, y: 480, range: [250, 540], nightRange: [250, 372], speed: 30,
    lines: {
      day: [
        'The sea gave me back three times. I stopped counting it as luck.',
        'East is the Ashen Pass. The dead there are older and less polite.',
        'Read the stones. Then open the Study with C and commit what you read to memory.',
      ],
      night: [
        'Night is when the shore remembers. Keep near the flame.',
        'A rune stone lies east of here. The Study keeps whatever you learn.',
      ],
    },
  }],
  pass: [{
    id: 'pass:aslaug', name: 'Aslaug Ash-Cloaked', kind: 'pilgrim',
    x: 268, y: 440, range: [78, 392], nightRange: [80, 250], speed: 26,
    palette: ['#6b3d2c', '#2a1712', '#d9a06a'],
    lines: {
      day: [
        'The black teeth take the careless. Jump the fire, not the rock.',
        'Beyond the high ledges lies the Hollow Barrow. Something cold shines inside.',
        'A quick step through danger is worth ten careful ones. The rune is in the barrow.',
      ],
      night: [
        'Ash keeps the heat of the day. Stand close a moment.',
        'The barrow is east and up. The fen is east and down. Choose your cold.',
      ],
    },
  }],
  barrow: [{
    id: 'barrow:scholar', name: 'The Hollow Scholar', kind: 'shade',
    x: 1270, y: 440, range: [1215, 1315], nightRange: [1215, 1315], speed: 14,
    lines: {
      day: [
        'I studied the runes until my name wore out. You may call me Scholar.',
        'Press ENTER in the Study to turn what you have found into insight. Two entries wake the first boon.',
        'The Cairn Warden guards the Fallen Hall. It fears nothing but a patient axe.',
      ],
      night: [
        'The dead do not sleep. We simply stop being interesting to the dark.',
        'The Study is open to you at any hour. Press C.',
      ],
    },
  }],
  fen: [{
    id: 'fen:eyvind', name: 'Eyvind of the Reeds', kind: 'pilgrim',
    x: 760, y: 480, range: [720, 940], nightRange: [720, 860], speed: 24,
    palette: ['#3c5144', '#15211a', '#b9d38f'],
    lines: {
      day: [
        'The fen keeps what fire leaves. Lamplight, names, whole kingdoms.',
        'Water bites, then sets you back on safe ground. Do not trust the green still places.',
        'The Fallen Hall is east. The Warden inside has been counting the same stones for a hundred winters.',
      ],
      night: [
        'If the water calls your name, do not answer. It has not earned the favour.',
        'The reeds lean east when a storm is coming. They are leaning now.',
      ],
    },
  }],
  hall: [{
    id: 'hall:bruni', name: 'Bruni the Hearth-Tender', kind: 'skald',
    x: 286, y: 460, range: [90, 405], nightRange: [120, 380], speed: 28,
    palette: ['#7a4a2b', '#2a160d', '#f0bf7a'],
    lines: {
      day: [
        'I keep the hearth warm for guests who stopped arriving.',
        'The Warden sits at the east end. Strike the rune at its heart, and mind the red cracks in the floor.',
        'When it falls, the Long Stair opens. Wear warm boots.',
      ],
      night: [
        'Even a cold hall remembers fire. Sit a moment. The shrine remembers you.',
        'The Warden built itself out of graves. It wants the oath you are carrying.',
      ],
    },
  }],
  stair: [{
    id: 'stair:vedr', name: 'Vedr the Vigil', kind: 'skald',
    x: 1318, y: 60, range: [1292, 1348], nightRange: [1292, 1348], speed: 18,
    palette: ['#555c8c', '#1b1f3c', '#cfd8ff'],
    lines: {
      day: [
        'Every step up here costs a year. I paid mine gladly.',
        'The root is beyond that door. Hrímnir is already awake. It has been awake since before the gods left.',
        'Bring mead. Bring nerve. When the roof falls, keep moving.',
      ],
      night: [
        'The tree still breathes. Listen. Barely, but it breathes.',
        'Hrímnir eats endings. Do not let it swallow yours.',
      ],
    },
  }],
  grotto: [{
    id: 'grotto:hrefna', name: 'Hrefna the Lampwright', kind: 'pilgrim',
    x: 330, y: 480, range: [250, 388], nightRange: [250, 360], speed: 24,
    palette: ['#2f5f6b', '#10222b', '#a8f0e6'],
    lines: {
      day: [
        'These bones were a whale before the fen was a fen. The sea still visits it.',
        'The eastern gate is grown shut by two tide seals. Break both, and it opens.',
        'Hold upward where the bubbles rise. The old stair to the vault is on the far ledge, and the air will carry you.',
      ],
      night: [
        'The sea glows brightest when it thinks nobody is watching.',
        'If you hear singing behind the western door, that is the Abbess counting her debts.',
      ],
    },
  }],
  forge: [{
    id: 'forge:volund', name: 'Völund the Ash-Smith', kind: 'skald',
    x: 330, y: 480, range: [270, 400], nightRange: [270, 380], speed: 20,
    palette: ['#7a3a20', '#230d08', '#ffb066'],
    lines: {
      day: [
        'I shoe horses for nobody now. The coals do not care for company.',
        'The Slag Hound guards the stair door. It cannot turn quickly after a charge. Let it run past, then strike.',
        'The vents on the floor breathe fire in a slow rhythm. Count it, and walk between breaths.',
      ],
      night: [
        'A forge never truly sleeps. Neither does what I made in it.',
        'When the Hound falls, the Long Stair opens. Bring water. Bring nerve.',
      ],
    },
  }],
};

export const ROOM_TRAVELLER_COUNT = Object.values(ROOM_NPCS).reduce((n, list) => n + list.length, 0);
