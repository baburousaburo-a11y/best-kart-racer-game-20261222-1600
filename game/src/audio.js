// Procedural WebAudio: engine hum that tracks your speed, countdown beeps,
// item jingles, boost whooshes, spins, and a little finish fanfare. No audio
// files, nothing fetched — oscillators and filtered noise only. The context
// is created on the first user gesture, as browsers require.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, seconds, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + seconds);
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  noise(seconds, { gain = 0.25, from = 400, to = 2400, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + seconds);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter).connect(env).connect(this.master);
    source.start(t0);
  }

  // A two-oscillator engine whose pitch follows speed and boost.
  setEngine(speedRatio, boosting, running) {
    if (!this.ctx) return;
    if (!running) {
      if (this.engineGain) this.engineGain.gain.value = 0;
      return;
    }
    if (!this.engineOsc) {
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      const sub = this.ctx.createOscillator();
      sub.type = 'square';
      this.engineSub = sub;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      sub.connect(filter);
      filter.connect(this.engineGain).connect(this.master);
      this.engineOsc.start();
      sub.start();
    }
    const base = 55 + speedRatio * 165 + (boosting ? 38 : 0);
    const now = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(base, now, 0.06);
    this.engineSub.frequency.setTargetAtTime(base * 0.5 + 2, now, 0.06);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.045 + speedRatio * 0.05, now, 0.09);
  }

  countdownBeep(final) {
    this.tone(final ? 880 : 440, final ? 0.55 : 0.22, { type: 'square', gain: 0.16 });
  }

  itemBox() {
    this.tone(660, 0.09, { type: 'triangle', gain: 0.18 });
    this.tone(990, 0.12, { type: 'triangle', gain: 0.18, delay: 0.07 });
  }

  itemDealt() {
    for (let i = 0; i < 4; i++) {
      this.tone(520 + i * 160, 0.1, { type: 'triangle', gain: 0.15, delay: i * 0.06 });
    }
  }

  boost(superTurbo = false) {
    this.noise(superTurbo ? 0.7 : 0.45, { gain: 0.22, from: 500, to: superTurbo ? 4200 : 3000 });
    this.tone(superTurbo ? 300 : 240, 0.4, { type: 'sawtooth', gain: 0.06, slideTo: superTurbo ? 900 : 640 });
  }

  shieldUp() {
    this.tone(520, 0.3, { type: 'sine', gain: 0.16, slideTo: 1040 });
  }

  star() {
    const notes = [784, 988, 1175, 1568, 1175, 1568];
    notes.forEach((freq, i) => this.tone(freq, 0.16, { type: 'triangle', gain: 0.16, delay: i * 0.09 }));
  }

  bombDrop() {
    this.tone(300, 0.25, { type: 'sine', gain: 0.14, slideTo: 90 });
  }

  seekerFire() {
    this.tone(1200, 0.35, { type: 'sawtooth', gain: 0.07, slideTo: 2400 });
  }

  explosion() {
    this.noise(0.5, { gain: 0.4, from: 900, to: 90 });
    this.tone(120, 0.45, { type: 'sine', gain: 0.3, slideTo: 40 });
  }

  shieldBlock() {
    this.tone(740, 0.2, { type: 'triangle', gain: 0.18, slideTo: 1180 });
    this.noise(0.18, { gain: 0.12, from: 1800, to: 3200 });
  }

  spin() {
    this.tone(700, 0.55, { type: 'square', gain: 0.1, slideTo: 160 });
  }

  bump() {
    this.noise(0.12, { gain: 0.16, from: 300, to: 120 });
  }

  driftScreech() {
    this.noise(0.28, { gain: 0.05, from: 2400, to: 3400 });
  }

  lapBell(finalLap) {
    this.tone(finalLap ? 1047 : 784, 0.3, { type: 'triangle', gain: 0.18 });
    this.tone(finalLap ? 1319 : 988, 0.4, { type: 'triangle', gain: 0.18, delay: 0.14 });
  }

  fanfare(won) {
    const notes = won ? [523, 659, 784, 1047, 784, 1047] : [392, 440, 523, 659];
    notes.forEach((freq, i) => {
      this.tone(freq, 0.34, { type: 'triangle', gain: 0.2, delay: i * 0.16 });
      this.tone(freq / 2, 0.34, { type: 'sine', gain: 0.12, delay: i * 0.16 });
    });
  }

  click() {
    this.tone(700, 0.06, { type: 'triangle', gain: 0.12 });
  }
}
