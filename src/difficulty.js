// Difficulty rules. Every value here feeds real gameplay systems:
// damage taken, enemy health and speed, attack tells, cooldowns, rewards.

export const DIFFICULTIES = {
  story: {
    id: 'story',
    label: 'STORY',
    name: 'Story',
    blurb: 'A gentler saga. More hearts, more mead, softer blows and slower foes.',
    dmgTaken: 0.5,
    enemyHp: 0.75,
    enemySpeed: 0.88,
    enemyAggro: 0.85,
    enemyTell: 1.28,
    enemyCd: 1.22,
    bossHp: 0.72,
    bossCd: 1.2,
    bossTell: 1.22,
    bonusHearts: 2,
    bonusMead: 1,
    iframes: 1.45,
    healBonus: 1,
    shardsPerKill: 2,
    checkpointFrac: 0.5,
  },
  normal: {
    id: 'normal',
    label: 'NORMAL',
    name: 'Normal',
    blurb: 'The intended oath. Balanced foes, fair tells and steady rewards.',
    dmgTaken: 1,
    enemyHp: 1,
    enemySpeed: 1,
    enemyAggro: 1,
    enemyTell: 1,
    enemyCd: 1,
    bossHp: 1,
    bossCd: 1,
    bossTell: 1,
    bonusHearts: 0,
    bonusMead: 0,
    iframes: 1.05,
    healBonus: 0,
    shardsPerKill: 1,
    checkpointFrac: 0.5,
  },
  hard: {
    id: 'hard',
    label: 'HARD',
    name: 'Hard',
    blurb: 'A harsher trial. Tougher, faster foes with shorter warnings. Never unfair.',
    dmgTaken: 1,
    enemyHp: 1.3,
    enemySpeed: 1.12,
    enemyAggro: 1.18,
    enemyTell: 0.86,
    enemyCd: 0.82,
    bossHp: 1.25,
    bossCd: 0.84,
    bossTell: 0.88,
    bonusHearts: 0,
    bonusMead: 0,
    iframes: 0.95,
    healBonus: 0,
    shardsPerKill: 1,
    checkpointFrac: 0.5,
  },
};

export const DIFFICULTY_IDS = ['story', 'normal', 'hard'];

export function diffOf(game) {
  const id = game && game.difficulty;
  return DIFFICULTIES[id] || DIFFICULTIES.normal;
}

// Incoming damage after difficulty. Kept integer and readable: a 2-heart
// blow becomes 1 on Story, and a heavy blow costs one extra on Hard.
export function damageTaken(amount, game) {
  const d = diffOf(game);
  const n = Math.max(1, Math.round(amount));
  if (d.id === 'story') return n <= 1 ? 1 : Math.max(1, Math.ceil(n * 0.5));
  if (d.id === 'hard') return n >= 2 ? n + 1 : n;
  return n;
}

export function enemyHp(base, game) {
  return Math.max(1, Math.round(base * diffOf(game).enemyHp));
}

export function bossHp(base, game) {
  return Math.max(1, Math.round(base * diffOf(game).bossHp));
}

// Wind-up times never drop below a readable threshold.
export function tellTime(base, game) {
  const d = diffOf(game);
  const k = d.enemyTell;
  return Math.max(0.34, base * k);
}

export function bossTell(base, game) {
  return Math.max(0.4, base * diffOf(game).bossTell);
}

export function enemyCooldown(base, game) {
  return base * diffOf(game).enemyCd;
}

export function bossCooldown(base, game) {
  return base * diffOf(game).bossCd;
}

export function shardsForKill(game) {
  return diffOf(game).shardsPerKill;
}

export function playerIframes(game) {
  return diffOf(game).iframes;
}

export function bonusHeartsFor(game) {
  return diffOf(game).bonusHearts;
}

export function bonusMeadFor(game) {
  return diffOf(game).bonusMead;
}
