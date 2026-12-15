// Procedural audio: region drones, combat music and synthesised sound effects.
// No audio files are needed; everything is generated at run time.

const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Mix levels. The buses carry the make-up gain because every voice is written
// as a small number; the compressor after the master acts as the limiter.
const MASTER_LEVEL = 0.9;
const MUSIC_LEVEL = 1.5;
const SFX_LEVEL = 1.9;
const AMBIENCE_LEVEL = 1.25;
const MOOD_LEVEL = { explore: 1, boss: 1.12, title: 0.92, ending: 1, none: 0.5 };

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.verbIn = null;
    this.noiseBuf = null;
    this.mood = 'none';
    this.pendingMood = 'none';
    this.region = 'strand';
    this.step = 0;
    this.nextTime = 0;
    this.stepDur = 60 / 74 / 2;
    this.rootNote = 50;
    this.scale = [0, 2, 3, 5, 7, 8, 10];
    this.drone = null;
    this.intensity = 0;
    this.lastAmbient = 0;
    this.ambienceBus = null;
    this.ambience = null;
    this.ambRegion = 'strand';
    this.nextAmbientEvent = 0;
    // User-facing mix, persisted by the settings screen.
    this.volumes = { master: 1, music: 0.8, ambience: 0.8, sfx: 0.85 };
  }

  applyVolumes(immediate = false) {
    if (!this.ctx) return;
    const t = this.now;
    const set = (param, target) => {
      param.cancelScheduledValues(t);
      if (immediate) param.setValueAtTime(target, t);
      else param.setTargetAtTime(target, t, 0.06);
    };
    const muted = this.muted;
    const v = this.volumes;
    if (this.master) set(this.master.gain, muted ? 0 : MASTER_LEVEL * v.master);
    if (this.musicBus) set(this.musicBus.gain, muted ? 0 : MUSIC_LEVEL * (MOOD_LEVEL[this.mood] ?? 1) * v.music);
    if (this.ambienceBus) set(this.ambienceBus.gain, muted ? 0 : AMBIENCE_LEVEL * v.ambience);
    if (this.sfxBus) set(this.sfxBus.gain, muted ? 0 : SFX_LEVEL * v.sfx);
  }

  setVolumes(partial = {}) {
    for (const key of ['master', 'music', 'ambience', 'sfx']) {
      if (typeof partial[key] === 'number') {
        this.volumes[key] = Math.min(1, Math.max(0, partial[key]));
      }
    }
    this.applyVolumes();
    return { ...this.volumes };
  }

  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    let ctx;
    try {
      ctx = new AC();
    } catch (e) {
      return false;
    }
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : MASTER_LEVEL * this.volumes.master;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -9;
    comp.knee.value = 6;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.18;
    master.connect(comp);
    comp.connect(ctx.destination);
    this.master = master;

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = MUSIC_LEVEL * this.volumes.music;
    this.musicBus.connect(master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = SFX_LEVEL * this.volumes.sfx;
    this.sfxBus.connect(master);

    this.ambienceBus = ctx.createGain();
    this.ambienceBus.gain.value = AMBIENCE_LEVEL * this.volumes.ambience;
    this.ambienceBus.connect(master);

    // A long hand-made impulse response gives the burials and halls their space.
    const conv = ctx.createConvolver();
    conv.buffer = this.makeImpulse(3.4, 3.2);
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    conv.connect(wet);
    wet.connect(master);
    this.verbIn = conv;

    // 2 seconds of white noise, reused by every noisy sound effect.
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    this.ready = true;
    this.startDrone();
    this.startAmbience();
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (1 - t * 0.2);
      }
    }
    return buf;
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  setMuted(m) {
    this.muted = m;
    this.applyVolumes();
  }

  startAmbience() {
    if (!this.ctx || this.ambience) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 0.55;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.setTargetAtTime(0.1, ctx.currentTime, 2.4);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceBus);
    src.start(0, 0.37);
    this.ambience = { src, filter, gain };
    this.setAmbience(this.ambRegion);
  }

  setAmbience(region) {
    const table = {
      strand: { freq: 480, q: 0.5, gain: 0.11 },
      pass: { freq: 640, q: 0.8, gain: 0.12 },
      barrow: { freq: 210, q: 0.7, gain: 0.08 },
      fen: { freq: 340, q: 1.2, gain: 0.12 },
      hall: { freq: 170, q: 0.45, gain: 0.085 },
      stair: { freq: 760, q: 0.95, gain: 0.13 },
      root: { freq: 130, q: 0.75, gain: 0.13 },
      grotto: { freq: 290, q: 1.4, gain: 0.12 },
      forge: { freq: 240, q: 0.6, gain: 0.1 },
      vault: { freq: 150, q: 0.8, gain: 0.085 },
    };
    const t = table[region] || table.strand;
    this.ambRegion = region;
    if (this.ambience) {
      const now = this.now;
      this.ambience.filter.frequency.setTargetAtTime(t.freq, now, 1.8);
      this.ambience.filter.Q.setTargetAtTime(t.q, now, 1.8);
      this.ambience.gain.gain.setTargetAtTime(t.gain, now, 2.0);
    }
  }

  toggleMuted() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  get unlocked() {
    return !!this.ctx;
  }

  startDrone() {
    if (!this.ctx || this.drone) return;
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.setTargetAtTime(0.2, ctx.currentTime, 2.0);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.7;
    const voices = [];
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'sine' : 'sawtooth';
      o.frequency.value = NOTE(this.rootNote - 12 + [0, 7, 12][i]);
      o.detune.value = (i - 1) * 7;
      const vg = ctx.createGain();
      vg.gain.value = i === 0 ? 0.55 : 0.16;
      o.connect(vg);
      vg.connect(filter);
      o.start();
      voices.push(o);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    filter.connect(g);
    g.connect(this.musicBus);
    const send = ctx.createGain();
    send.gain.value = 0.35;
    g.connect(send);
    send.connect(this.verbIn);
    this.drone = { voices, filter, gain: g, lfo };
  }

  setRegion(region, opts = {}) {
    const table = {
      strand: { root: 50, scale: [0, 2, 3, 5, 7, 8, 10], cutoff: 520 },
      pass: { root: 45, scale: [0, 1, 3, 5, 7, 8, 10], cutoff: 380 },
      barrow: { root: 43, scale: [0, 2, 3, 5, 6, 8, 10], cutoff: 300 },
      fen: { root: 48, scale: [0, 2, 3, 5, 7, 9, 10], cutoff: 340 },
      hall: { root: 41, scale: [0, 2, 4, 5, 7, 9, 10], cutoff: 460 },
      stair: { root: 48, scale: [0, 2, 3, 7, 8, 10, 12], cutoff: 620 },
      root: { root: 38, scale: [0, 1, 3, 4, 6, 8, 10], cutoff: 260 },
      grotto: { root: 45, scale: [0, 2, 5, 7, 9, 10, 12], cutoff: 330 },
      forge: { root: 40, scale: [0, 1, 3, 5, 6, 8, 10], cutoff: 420 },
      vault: { root: 36, scale: [0, 1, 3, 6, 8, 10, 12], cutoff: 230 },
    };
    const t = table[region] || table.strand;
    this.region = region;
    this.rootNote = t.root;
    this.scale = t.scale;
    if (this.drone) {
      const now = this.now;
      this.drone.voices.forEach((o, i) => {
        o.frequency.setTargetAtTime(NOTE(this.rootNote - 12 + [0, 7, 12][i]), now, 1.6);
      });
      this.drone.filter.frequency.setTargetAtTime(t.cutoff, now, 1.4);
    }
    if (opts.restart) this.nextTime = this.now + 0.2;
  }

  setMood(mood) {
    if (this.mood === mood) return;
    this.mood = mood;
    const speeds = { explore: 0.44, boss: 60 / 138 / 4, title: 0.7, ending: 0.6, none: 0.5 };
    this.stepDur = speeds[mood] || 0.44;
    this.step = 0;
    this.nextTime = this.now + 0.15;
    if (this.musicBus) {
      const target = this.muted ? 0 : MUSIC_LEVEL * (MOOD_LEVEL[mood] ?? 1) * this.volumes.music;
      this.musicBus.gain.setTargetAtTime(target, this.now, 0.6);
    }
  }

  tick() {
    if (!this.ready || !this.ctx) return;
    if (this.ctx.state === 'suspended') return;
    if (this.muted) return;
    const t = this.now;
    if (this.nextTime < t) this.nextTime = t + 0.05;
    let guard = 0;
    while (this.nextTime < t + 0.3 && guard++ < 32) {
      this.scheduleStep(this.nextTime, this.step);
      this.nextTime += this.stepDur;
      this.step++;
    }
    // Rare ambient colour: a raven, a crack of ice, a distant horn.
    if (t - this.lastAmbient > 14 + Math.random() * 22) {
      this.lastAmbient = t;
      if (this.mood !== 'boss') this.ambientOneShot(t);
    }
    if (t > this.nextAmbientEvent) {
      this.nextAmbientEvent = t + 4.5 + Math.random() * 9;
      this.ambientEvent(t);
    }
  }

  // Low, local colour for each region: wind, drips, fire crackle, root pulse.
  ambientEvent(t) {
    if (!this.ctx) return;
    const bus = this.ambienceBus;
    const r = Math.random();
    switch (this.ambRegion) {
      case 'strand':
        if (r < 0.55) this.noise(2.8, 'bandpass', 420 + Math.random() * 160, 0.6, 0.075, 230, t, bus);
        else this.blip(980 + Math.random() * 240, 'sawtooth', 0.16, 0.022, 520, true, bus, t + 0.12);
        break;
      case 'pass':
        this.noise(2.2, 'bandpass', 620, 0.8, 0.07, 300, t, bus);
        if (r < 0.35) this.noise(0.12, 'highpass', 2200, 1, 0.035, 1100, t + 1.2, bus);
        break;
      case 'barrow':
        if (r < 0.6) this.blip(1180 + Math.random() * 260, 'sine', 0.28, 0.035, 720, true, bus, t + 0.2);
        else this.noise(3.2, 'lowpass', 260, 0.8, 0.06, 150, t, bus);
        break;
      case 'fen':
        if (r < 0.5) this.blip(210 + Math.random() * 90, 'sine', 0.22, 0.04, 520, true, bus, t + 0.1);
        else this.noise(3.0, 'bandpass', 360, 1.4, 0.07, 260, t, bus);
        break;
      case 'hall':
        if (r < 0.65) {
          for (let i = 0; i < 3; i++) this.noise(0.04, 'bandpass', 1700 + Math.random() * 900, 3, 0.05, null, t + i * 0.11, bus);
        } else this.noise(3.0, 'lowpass', 190, 0.6, 0.06, 120, t, bus);
        break;
      case 'stair':
        this.noise(2.6, 'bandpass', 760 + Math.random() * 200, 1.1, 0.065, 420, t, bus);
        if (r < 0.28) this.blip(190, 'sine', 1.5, 0.035, 130, true, bus, t + 0.8);
        break;
      case 'root':
        this.blip(54, 'sine', 0.42, 0.11, 32, false, bus, t);
        this.blip(46, 'sine', 0.5, 0.075, 28, false, bus, t + 0.34);
        if (r < 0.4) this.noise(1.6, 'bandpass', 320, 1.5, 0.05, 180, t + 0.8, bus);
        break;
      case 'grotto':
        if (r < 0.6) this.blip(620 + Math.random() * 380, 'sine', 0.2, 0.055, 1200, true, bus, t + 0.1);
        else this.noise(2.6, 'bandpass', 300, 1.6, 0.075, 200, t, bus);
        break;
      case 'forge':
        if (r < 0.5) this.noise(0.06, 'highpass', 2600 + Math.random() * 900, 2.5, 0.07, null, t + (Math.random() < 0.5 ? 0.09 : 0), bus);
        else this.noise(2.8, 'lowpass', 180, 0.7, 0.085, 140, t, bus);
        if (r < 0.25) this.blip(110, 'triangle', 0.35, 0.05, 70, false, bus, t + 0.5);
        break;
      case 'vault':
        if (r < 0.55) {
          this.blip(72, 'sine', 0.7, 0.09, 38, false, bus, t);
          this.blip(108, 'sine', 0.5, 0.045, 60, true, bus, t + 0.3);
        } else this.noise(3.4, 'lowpass', 210, 0.8, 0.065, 130, t, bus);
        break;
      default:
        break;
    }
  }

  scheduleStep(t, step) {
    if (this.mood === 'none') return;
    if (this.mood === 'explore' || this.mood === 'title') {
      const slow = this.mood === 'title' ? 2 : 1;
      if (step % (8 * slow) === 0) this.pad(t, [0, 4, 7], 5.5, 0.1);
      if (step % (4 * slow) === 2 && Math.random() < 0.6) {
        const deg = this.scale[(Math.random() * this.scale.length) | 0];
        this.pluck(t, this.rootNote + 12 + deg + (Math.random() < 0.3 ? 12 : 0), 0.09, 'triangle');
      }
      if (Math.random() < 0.06) this.pluck(t + this.stepDur * 0.5, this.rootNote + 24 + this.scale[(Math.random() * 7) | 0], 0.05, 'sine');
      if (step % 32 === 0) this.pad(t, [0, 3, 7, 10], 8, 0.06);
    } else if (this.mood === 'boss') {
      const bar = Math.floor(step / 16) % 8;
      if (step % 16 === 0) this.kick(t);
      if (step % 16 === 8) this.kick(t, 0.7);
      if (step % 16 === 4 || step % 16 === 12) this.snare(t);
      if (step % 2 === 0) {
        const prog = [0, 0, -2, -2, -4, -4, -5, -5][bar];
        this.pluck(t, this.rootNote - 12 + prog + [0, 0, 7, 0, 12, 7, 0, 3][step % 8], 0.1, 'sawtooth', 400);
      }
      if (step % 32 === 0) this.pad(t, [0, 3, 7], 3.2, 0.09);
      if (step % 32 === 16) this.pad(t, [0, 5, 8], 3.2, 0.07);
      if (step % 64 === 0) this.horn(t);
    } else if (this.mood === 'ending') {
      if (step % 16 === 0) this.pad(t, [0, 4, 7, 11], 6, 0.1);
      if (step % 8 === 4) this.pluck(t, this.rootNote + 12 + this.scale[(Math.random() * 7) | 0], 0.07, 'triangle');
    }
  }

  ambientOneShot(t = this.now) {
    if (!this.ctx) return;
    const bus = this.ambienceBus;
    const r = Math.random();
    if (r < 0.4) {
      // distant raven, two calls
      this.blip(900 + Math.random() * 300, 'sawtooth', 0.18, 0.03, 380, true, bus, t + 0.05);
      this.blip(820, 'sawtooth', 0.12, 0.02, 420, true, bus, t + 0.28);
    } else if (r < 0.7) {
      this.noise(0.5, 'bandpass', 500, 2, 0.03, 240, t + 0.05, bus);
    } else {
      this.blip(this.rootNote - 12, 'sine', 1.6, 0.05, this.rootNote - 19, true, bus, t + 0.05);
    }
  }

  // ---- instrument voices -------------------------------------------------

  pad(t, intervals, dur, gain) {
    const ctx = this.ctx;
    if (!ctx) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.linearRampToValueAtTime(900, t + dur * 0.5);
    filter.frequency.linearRampToValueAtTime(340, t + dur);
    filter.Q.value = 0.8;
    intervals.forEach((iv, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? 'sine' : 'sawtooth';
      o.frequency.value = NOTE(this.rootNote + iv - 12);
      o.detune.value = (Math.random() - 0.5) * 12;
      const og = ctx.createGain();
      og.gain.value = i === 0 ? 0.7 : 0.22;
      o.connect(og);
      og.connect(filter);
      o.start(t);
      o.stop(t + dur + 0.1);
    });
    filter.connect(g);
    g.connect(this.musicBus);
    const send = ctx.createGain();
    send.gain.value = 0.6;
    g.connect(send);
    send.connect(this.verbIn);
  }

  pluck(t, midi, gain, type = 'triangle', cutoff = 2400) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = NOTE(midi);
    const g = ctx.createGain();
    const dur = type === 'sawtooth' ? 0.14 : 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    o.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    const send = ctx.createGain();
    send.gain.value = 0.25;
    g.connect(send);
    send.connect(this.verbIn);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  kick(t, gain = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5 * gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g);
    g.connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.35);
  }

  snare(t) {
    this.noise(0.16, 'highpass', 1200, 0.8, 0.08, 900, t, this.musicBus);
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.1);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g);
    g.connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.16);
  }

  horn(t) {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = NOTE(this.rootNote - 12);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(200, t);
    f.frequency.linearRampToValueAtTime(800, t + 0.4);
    f.frequency.linearRampToValueAtTime(250, t + 2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    o.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    const send = ctx.createGain();
    send.gain.value = 0.5;
    g.connect(send);
    send.connect(this.verbIn);
    o.start(t);
    o.stop(t + 2.3);
  }

  // ---- sound effects -----------------------------------------------------

  blip(freq, type = 'sine', dur = 0.12, gain = 0.2, slideTo = null, wet = false, bus = null, at = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = at ?? ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus || this.sfxBus);
    if (wet) {
      const s = ctx.createGain();
      s.gain.value = 0.42;
      g.connect(s);
      s.connect(this.verbIn);
    }
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur, type, freq, q, gain, sweepTo = null, at = null, bus = null) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = at ?? ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(bus || this.sfxBus);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'swing':
        this.noise(0.16, 'bandpass', 700, 1.4, 0.16, 2600);
        break;
      case 'swing2':
        this.noise(0.2, 'bandpass', 500, 1.2, 0.18, 3200);
        break;
      case 'swingHeavy':
        this.noise(0.3, 'bandpass', 300, 0.9, 0.22, 1800);
        this.blip(120, 'triangle', 0.18, 0.1, 60);
        break;
      case 'hit':
        this.noise(0.1, 'lowpass', 1600, 0.7, 0.2, 500);
        this.blip(220, 'square', 0.09, 0.09, 90);
        break;
      case 'hitStone':
        this.noise(0.12, 'highpass', 2400, 0.8, 0.16, 1200);
        this.blip(420, 'triangle', 0.1, 0.08, 180);
        break;
      case 'hurt':
        this.blip(300, 'square', 0.22, 0.12, 90);
        this.noise(0.18, 'bandpass', 600, 1, 0.14, 200);
        break;
      case 'jump':
        this.blip(320, 'triangle', 0.1, 0.06, 620);
        this.noise(0.1, 'highpass', 2000, 1, 0.03, 900);
        break;
      case 'doublejump':
        this.blip(480, 'triangle', 0.14, 0.06, 900);
        this.noise(0.14, 'bandpass', 1400, 1.2, 0.05, 2400);
        break;
      case 'land':
        this.noise(0.14, 'lowpass', 700, 0.8, 0.14, 180);
        this.blip(90, 'sine', 0.12, 0.14, 55);
        break;
      case 'dash':
        this.noise(0.26, 'bandpass', 1100, 1.1, 0.14, 300);
        this.blip(500, 'sawtooth', 0.18, 0.04, 200);
        break;
      case 'heal':
        [0, 4, 7, 12].forEach((n, i) => setTimeout(() => this.blip(NOTE(69 + n), 'sine', 0.5, 0.09, null, true), i * 90));
        break;
      case 'pickup':
        [0, 7, 12].forEach((n, i) => setTimeout(() => this.blip(NOTE(76 + n), 'triangle', 0.4, 0.06, null, true), i * 70));
        break;
      case 'rune':
        [0, 5, 10, 15].forEach((n, i) => setTimeout(() => this.blip(NOTE(62 + n), 'sine', 0.9, 0.07, null, true), i * 130));
        this.noise(1.2, 'bandpass', 400, 2, 0.05, 1800);
        break;
      case 'shrine':
        [0, 7, 12, 16].forEach((n, i) => setTimeout(() => this.blip(NOTE(57 + n), 'sine', 1.2, 0.07, null, true), i * 120));
        break;
      case 'death':
        this.blip(180, 'sawtooth', 1.1, 0.14, 42, true);
        this.noise(1.4, 'lowpass', 900, 0.7, 0.16, 120);
        break;
      case 'bossRoar':
        this.blip(78, 'sawtooth', 1.1, 0.2, 46, true);
        this.blip(117, 'square', 0.9, 0.07, 60, true);
        this.noise(1.2, 'lowpass', 800, 0.6, 0.16, 160);
        break;
      case 'axe':
        this.noise(0.22, 'bandpass', 900, 1.3, 0.16, 1900);
        this.blip(330, 'triangle', 0.12, 0.05, 170);
        break;
      case 'axeCatch':
        this.blip(880, 'triangle', 0.1, 0.06, 1200);
        this.noise(0.08, 'highpass', 2600, 1, 0.05, 1400);
        break;
      case 'slam':
        this.blip(70, 'sine', 0.5, 0.24, 34);
        this.noise(0.5, 'lowpass', 500, 0.7, 0.24, 90);
        break;
      case 'barrier':
        this.noise(0.5, 'bandpass', 1800, 2, 0.12, 400);
        this.blip(200, 'square', 0.35, 0.08, 70);
        break;
      case 'ui':
        this.blip(660, 'triangle', 0.06, 0.05, 760);
        break;
      case 'uiSelect':
        this.blip(440, 'triangle', 0.18, 0.08, 880, true);
        break;
      case 'sealed':
        this.blip(160, 'sawtooth', 0.5, 0.07, 90);
        break;
      case 'victory':
        [0, 4, 7, 12, 16].forEach((n, i) => setTimeout(() => this.blip(NOTE(50 + n), 'triangle', 1.8, 0.09, null, true), i * 140));
        break;
      case 'sting':
        this.noise(0.9, 'bandpass', 900, 1, 0.12, 200);
        this.blip(110, 'sawtooth', 0.9, 0.1, 55, true);
        break;
      case 'step':
        this.noise(0.075, 'lowpass', 520 + Math.random() * 180, 0.9, 0.055, 190);
        break;
      case 'study':
        [0, 5, 9, 12].forEach((n, i) => setTimeout(() => this.blip(NOTE(67 + n), 'triangle', 0.65, 0.065, null, true), i * 85));
        this.noise(0.7, 'bandpass', 900, 1.8, 0.035, 1800);
        break;
      case 'talk':
        this.blip(520 + Math.random() * 140, 'triangle', 0.045, 0.022, 600 + Math.random() * 80);
        break;
      case 'splash':
        this.noise(0.34, 'bandpass', 900, 0.8, 0.14, 260);
        this.blip(220, 'sine', 0.2, 0.06, 80);
        break;
      case 'gate':
        this.noise(0.6, 'lowpass', 420, 1.1, 0.16, 90);
        this.blip(96, 'sawtooth', 0.5, 0.07, 58, true);
        break;
      case 'wake':
        this.noise(1.3, 'bandpass', 260, 0.7, 0.12, 900);
        this.blip(70, 'sawtooth', 1.4, 0.12, 96, true);
        break;
      case 'nova':
        this.blip(120, 'sawtooth', 0.5, 0.16, 40, true);
        [0, 7, 12, 19, 24].forEach((n, i) => setTimeout(() => this.blip(NOTE(64 + n), 'sine', 0.8, 0.07, null, true), i * 45));
        this.noise(0.7, 'bandpass', 900, 1.6, 0.18, 260);
        break;
      case 'shard':
        [0, 5, 12].forEach((n, i) => setTimeout(() => this.blip(NOTE(79 + n), 'triangle', 0.26, 0.055, null, true), i * 55));
        break;
      case 'sealBreak':
        this.noise(0.55, 'highpass', 1800, 1.2, 0.16, 500);
        this.blip(520, 'triangle', 0.4, 0.1, 90);
        this.blip(160, 'sine', 0.5, 0.14, 60);
        break;
      case 'checkpoint':
        [0, 4, 7, 12].forEach((n, i) => setTimeout(() => this.blip(NOTE(60 + n), 'triangle', 0.7, 0.075, null, true), i * 95));
        this.noise(0.6, 'bandpass', 1200, 2, 0.05, 2400);
        break;
      case 'burn':
        this.noise(0.4, 'bandpass', 1100, 0.7, 0.16, 260);
        this.blip(240, 'sawtooth', 0.22, 0.08, 90);
        break;
    }
  }
}

export const Audio = new AudioEngine();
