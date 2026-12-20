// Every sound in the game is synthesised with the Web Audio API (no audio files to download).

const AC = window.AudioContext || window.webkitAudioContext;

// C major pentatonic, two octaves
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
const TABLA = 'D.n.t.n.D.nnt.n.';

class GameAudio {
  constructor() {
    this.ctx = null;
    this.sfxOn = true;
    this.musicOn = true;
    this.playing = false;
    this.musicLevel = 0.32;
  }

  ensure() {
    if (!AC) return null;
    if (!this.ctx) {
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = 0.9;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp);
      comp.connect(c.destination);
      this.sfx = c.createGain();
      this.sfx.gain.value = 1;
      this.sfx.connect(this.master);
      this.mus = c.createGain();
      this.mus.gain.value = 0;
      this.mus.connect(this.master);
      // a soft echo for the music
      this.echo = c.createDelay(1);
      this.echo.delayTime.value = 0.31;
      const fb = c.createGain();
      fb.gain.value = 0.28;
      const wet = c.createGain();
      wet.gain.value = 0.35;
      this.echo.connect(fb);
      fb.connect(this.echo);
      this.echo.connect(wet);
      wet.connect(this.mus);
      const len = c.sampleRate;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setSfx(on) { this.sfxOn = on; }
  setMusic(on) {
    this.musicOn = on;
    if (on) this.startMusic(); else this.stopMusic();
  }

  play(name, ...args) {
    if (!this.sfxOn || !this.ensure()) return;
    try { this['_' + name]?.(...args); } catch (e) { /* never let a sound break the game */ }
  }

  // ---------- building blocks ----------
  tone({ type = 'sine', f = 440, f2 = 0, t = 0, dur = 0.15, vol = 0.3, attack = 0.005, dest = this.sfx }) {
    const c = this.ctx, now = c.currentTime + t;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, now);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(dest);
    o.start(now);
    o.stop(now + dur + 0.03);
  }

  hiss({ t = 0, dur = 0.1, vol = 0.3, type = 'bandpass', f = 2000, f2 = 0, q = 1, dest = this.sfx }) {
    const c = this.ctx, now = c.currentTime + t;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.frequency.setValueAtTime(f, now);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now + dur);
    fl.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(dest);
    s.start(now, Math.random() * 0.5);
    s.stop(now + dur + 0.05);
  }

  brass(f, t, dur, vol) {
    const c = this.ctx, now = c.currentTime + t;
    const o = c.createOscillator(), o2 = c.createOscillator();
    o.type = 'sawtooth'; o2.type = 'sawtooth';
    o.frequency.value = f; o2.frequency.value = f; o2.detune.value = 9;
    const fl = c.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(f * 1.4, now);
    fl.frequency.linearRampToValueAtTime(f * 5, now + 0.05);
    fl.frequency.exponentialRampToValueAtTime(f * 2, now + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.03);
    g.gain.setValueAtTime(vol, now + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(fl); o2.connect(fl);
    fl.connect(g);
    g.connect(this.sfx);
    o.start(now); o2.start(now);
    o.stop(now + dur + 0.05); o2.stop(now + dur + 0.05);
  }

  // ---------- sound effects ----------
  _tap() { this.tone({ f: 520, f2: 880, dur: 0.07, vol: 0.22 }); }
  _back() { this.tone({ f: 700, f2: 420, dur: 0.08, vol: 0.2 }); }
  _rustle(d = 1) {
    const n = Math.floor(d / 0.05);
    for (let i = 0; i < n; i++) {
      this.hiss({ t: i * 0.05 + Math.random() * 0.02, dur: 0.05 + Math.random() * 0.05, vol: 0.04 + Math.random() * 0.08, f: 2500 + Math.random() * 3000, q: 0.8 });
    }
  }
  _whoosh() { this.hiss({ dur: 0.35, vol: 0.22, f: 400, f2: 2600, q: 1.2 }); }
  _grab() {
    this.tone({ f: 420, f2: 190, dur: 0.11, vol: 0.3 });
    this.hiss({ dur: 0.12, vol: 0.12, f: 3600, q: 0.7 });
  }
  _unfold() {
    this.hiss({ dur: 0.08, vol: 0.15, f: 3000 });
    this.hiss({ t: 0.09, dur: 0.12, vol: 0.18, f: 2200 });
    this.tone({ t: 0.16, type: 'triangle', f: 660, f2: 990, dur: 0.2, vol: 0.18 });
  }
  _fanfare() {
    [523.25, 659.25, 783.99].forEach((f, i) => this.brass(f, i * 0.1, 0.32, 0.1));
    this.brass(1046.5, 0.32, 0.8, 0.11);
    this.brass(783.99, 0.32, 0.8, 0.07);
    this.brass(659.25, 0.32, 0.8, 0.06);
  }
  _chime() { [880, 1318.5, 1760].forEach((f, i) => this.tone({ t: i * 0.08, f, dur: 0.7, vol: 0.14 })); }
  _bubble() { this.tone({ f: 300, f2: 950, dur: 0.09, vol: 0.18 }); }
  _tick() { this.tone({ type: 'square', f: 1500, dur: 0.03, vol: 0.06 }); }
  _whistle() {
    this.tone({ type: 'sine', f: 2100, f2: 2300, dur: 0.18, vol: 0.12 });
    this.tone({ t: 0.2, type: 'sine', f: 2100, f2: 2400, dur: 0.3, vol: 0.12 });
  }
  _drumroll(d = 1.5) {
    const n = Math.floor(d / 0.045);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      this.hiss({ t: i * 0.045, dur: 0.05, vol: 0.05 + 0.22 * k, f: 1800, q: 0.9 });
      this.tone({ t: i * 0.045, type: 'triangle', f: 180, f2: 120, dur: 0.05, vol: 0.03 + 0.06 * k });
    }
  }
  _caught() {
    this.tone({ f: 150, f2: 40, dur: 0.6, vol: 0.6 });
    this.hiss({ dur: 0.35, vol: 0.4, type: 'lowpass', f: 1400 });
    [820, 1240, 1660, 2210].forEach((f, i) => this.tone({ t: 0.02, f, dur: 0.9 - i * 0.15, vol: 0.1 }));
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone({ t: 0.4 + i * 0.08, type: 'triangle', f, dur: 0.28, vol: 0.2 }));
  }
  _wrong() {
    const c = this.ctx;
    [392, 370, 349.2, 329.6].forEach((f, i) => {
      const last = i === 3, now = c.currentTime + i * 0.3, dur = last ? 0.9 : 0.26;
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(f, now);
      if (last) {
        const l = c.createOscillator(), lg = c.createGain();
        l.frequency.value = 6; lg.gain.value = 9;
        l.connect(lg); lg.connect(o.frequency);
        l.start(now); l.stop(now + dur);
      }
      const fl = c.createBiquadFilter();
      fl.type = 'lowpass'; fl.frequency.value = 900;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.15, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(fl); fl.connect(g); g.connect(this.sfx);
      o.start(now); o.stop(now + dur + 0.05);
    });
  }
  _coin(t = 0) {
    const p = 1 + (Math.random() - 0.5) * 0.12;
    this.tone({ t, f: 1760 * p, dur: 0.1, vol: 0.14 });
    this.tone({ t: t + 0.05, f: 2637 * p, dur: 0.26, vol: 0.12 });
  }
  _coins(count = 6) { for (let i = 0; i < count; i++) this._coin(i * 0.07); }
  _win() {
    const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
    seq.forEach((f, i) => this.brass(f, i * 0.12, i === seq.length - 1 ? 1 : 0.22, 0.1));
    for (let i = 0; i < 12; i++) this.tone({ t: 0.9 + i * 0.05, f: 2000 + Math.random() * 2200, dur: 0.15, vol: 0.05 });
  }
  _lose() { [392, 349.2, 311.1, 261.6].forEach((f, i) => this.tone({ t: i * 0.22, type: 'triangle', f, dur: 0.4, vol: 0.18 })); }
  _levelup() { [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => this.tone({ t: i * 0.07, type: 'triangle', f, dur: 0.35, vol: 0.17 })); }
  _spin() { this.tone({ type: 'square', f: 950, dur: 0.02, vol: 0.06 }); }
  _splash() { this.hiss({ dur: 0.4, vol: 0.18, f: 600, f2: 3000, q: 0.8 }); this.tone({ f: 200, f2: 520, dur: 0.25, vol: 0.15, type: 'triangle' }); }

  // ---------- background music: soft tanpura drone, tabla and a sitar-like melody ----------
  startMusic() {
    if (!this.musicOn || this.playing || !this.ensure()) return;
    const c = this.ctx;
    this.playing = true;
    this.mus.gain.cancelScheduledValues(c.currentTime);
    this.mus.gain.setTargetAtTime(this.musicLevel, c.currentTime, 0.6);
    this.step = 0;
    this.cycle = 0;
    this.nextTime = c.currentTime + 0.1;
    this.makePhrases();
    this.startDrone();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.schedule(), 60);
  }

  stopMusic() {
    if (!this.ctx) return;
    this.playing = false;
    clearInterval(this.timer);
    const c = this.ctx;
    this.mus.gain.cancelScheduledValues(c.currentTime);
    this.mus.gain.setTargetAtTime(0, c.currentTime, 0.25);
    const d = this.drone;
    this.drone = null;
    if (d) setTimeout(() => d.forEach((o) => { try { o.stop(); } catch (e) {} }), 1200);
  }

  duck(level) {
    if (!this.ctx || !this.playing) return;
    this.mus.gain.setTargetAtTime(this.musicLevel * level, this.ctx.currentTime, 0.3);
  }

  startDrone() {
    const c = this.ctx;
    const fl = c.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = 520;
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 0.09; lg.gain.value = 160;
    lfo.connect(lg); lg.connect(fl.frequency);
    const g = c.createGain();
    g.gain.value = 0.045;
    fl.connect(g); g.connect(this.mus);
    const oscs = [130.81, 196.0, 261.63].map((f, i) => {
      const o = c.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = (i - 1) * 4;
      o.connect(fl); o.start();
      return o;
    });
    lfo.start();
    this.drone = [...oscs, lfo];
  }

  makePhrases() {
    const walk = (len, start) => {
      const out = [];
      let idx = start;
      for (let i = 0; i < len; i++) {
        if (Math.random() < (i % 2 ? 0.55 : 0.22)) { out.push(-1); continue; }
        idx = Math.max(0, Math.min(SCALE.length - 1, idx + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
        out.push(idx);
      }
      out[out.length - 1] = -1;
      return out;
    };
    this.phA = walk(16, 5);
    this.phB = walk(16, 7);
  }

  schedule() {
    if (!this.playing) return;
    const spb = 60 / 92 / 2;
    while (this.nextTime < this.ctx.currentTime + 0.25) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += spb;
      this.step++;
      if (this.step >= 64) {
        this.step = 0;
        this.cycle++;
        if (this.cycle % 3 === 0) this.makePhrases();
      }
    }
  }

  playStep(s, t) {
    const c = this.ctx, s16 = s % 16, ch = TABLA[s16];
    const dt = t - c.currentTime;
    if (ch === 'D') {
      this.tone({ t: dt, f: 120, f2: 55, dur: 0.35, vol: 0.32, dest: this.mus });
      this.hiss({ t: dt, dur: 0.05, vol: 0.06, f: 3500, q: 2, dest: this.mus });
    } else if (ch === 'n') {
      this.tone({ t: dt, f: 740, dur: 0.12, vol: 0.1, dest: this.mus, type: 'triangle' });
      this.hiss({ t: dt, dur: 0.03, vol: 0.05, f: 5000, q: 3, dest: this.mus });
    } else if (ch === 't') {
      this.tone({ t: dt, f: 520, dur: 0.2, vol: 0.09, dest: this.mus });
    }
    // tanpura pluck every two beats
    if (s16 % 4 === 0) {
      const f = [196.0, 261.63, 261.63, 130.81][(s16 / 4) | 0];
      this.pluck(f, dt, 1.6, 0.05, 900);
    }
    const phrase = [this.phA, this.phA, this.phB, this.phA][(s / 16) | 0];
    const note = phrase[s16];
    if (note >= 0) this.pluck(SCALE[note], dt, 0.55, 0.075, 2600, true);
  }

  pluck(f, dt, dur, vol, cutoff, echo = false) {
    const c = this.ctx, now = c.currentTime + dt;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.975, now);
    o.frequency.exponentialRampToValueAtTime(f, now + 0.05);
    const fl = c.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.setValueAtTime(cutoff, now);
    fl.frequency.exponentialRampToValueAtTime(cutoff * 0.3, now + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(fl); fl.connect(g); g.connect(this.mus);
    if (echo) g.connect(this.echo);
    o.start(now); o.stop(now + dur + 0.05);
  }
}

export const audio = new GameAudio();

export function vibrate(pattern) {
  if (audio.vibrateOn && navigator.vibrate) {
    try { navigator.vibrate(pattern); } catch (e) {}
  }
}

document.addEventListener('visibilitychange', () => {
  if (!audio.ctx) return;
  if (document.hidden) audio.ctx.suspend().catch(() => {});
  else audio.ctx.resume().catch(() => {});
});
