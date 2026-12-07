import { clamp } from './utils.js';

/**
 * Fully procedural audio: dark ambient music, rain/room tone, footsteps,
 * paper, stamps, UI clicks, slot machine, revolver and thunder.
 * Everything is synthesized at runtime, so the project ships without audio files.
 */
export class AudioManager {
  constructor(settings) {
    this.settings = { ...settings };
    this.ctx = null;
    this.bus = {};
    this.started = false;
    this.currentScene = 'menu';
    this.noiseBuffer = null;
    this.stepToggle = false;
    this._lastFootstep = 0;
  }

  applySettings(settings) {
    this.settings = { ...this.settings, ...settings };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : Math.pow(clamp(this.settings.master, 0, 1), 1.4);
    const music = Math.pow(clamp(this.settings.music, 0, 1), 1.25);
    const sfx = Math.pow(clamp(this.settings.sfx, 0, 1), 1.2);
    const ambience = Math.pow(clamp(this.settings.ambience, 0, 1), 1.15);
    const ui = Math.pow(clamp(this.settings.ui, 0, 1), 1.2);
    this.bus.master.gain.cancelScheduledValues(now);
    this.bus.master.gain.linearRampToValueAtTime(master, now + 0.08);
    this.bus.music.gain.linearRampToValueAtTime(music * 0.42, now + 0.08);
    this.bus.sfx.gain.linearRampToValueAtTime(sfx * 0.72, now + 0.08);
    this.bus.ambience.gain.linearRampToValueAtTime(ambience * 0.55, now + 0.08);
    this.bus.ui.gain.linearRampToValueAtTime(ui * 0.5, now + 0.08);
  }

  init(scene = 'menu') {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.setScene(scene);
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
      const ctx = this.ctx;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 20;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.25;
      compressor.connect(ctx.destination);

      const master = ctx.createGain();
      master.connect(compressor);

      const music = ctx.createGain();
      const sfx = ctx.createGain();
      const ambience = ctx.createGain();
      const ui = ctx.createGain();
      music.connect(master);
      sfx.connect(master);
      ambience.connect(master);
      ui.connect(master);
      this.bus = { master, music, sfx, ambience, ui, compressor };
      this.noiseBuffer = this._makeNoise(3);
      this._buildAmbience();
      this._buildMusic();
      this.applySettings(this.settings);
      this.setScene(scene);
      this.started = true;
      if (ctx.state === 'suspended') ctx.resume();
    } catch (err) {
      console.warn('Audio unavailable', err);
      this.ctx = null;
    }
  }

  _makeNoise(seconds = 2) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.015 * white) / 1.015;
      data[i] = white * 0.65 + last * 2.4;
    }
    return buffer;
  }

  _loopNoise(filterType, frequency, q, gainValue) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    src.connect(filter).connect(gain).connect(this.bus.ambience);
    src.start();
    return { src, filter, gain };
  }

  _buildAmbience() {
    this.ambience = {};
    this.ambience.rain = this._loopNoise('bandpass', 2200, 0.35, 0.0);
    this.ambience.rain2 = this._loopNoise('highpass', 5200, 0.5, 0.0);
    this.ambience.room = this._loopNoise('lowpass', 280, 0.7, 0.0);
    this.ambience.wind = this._loopNoise('bandpass', 420, 0.9, 0.0);

    const ctx = this.ctx;
    const humGain = ctx.createGain();
    humGain.gain.value = 0;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 620;
    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 60;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 120;
    const o2g = ctx.createGain();
    o2g.gain.value = 0.35;
    o1.connect(humFilter);
    o2.connect(o2g).connect(humFilter);
    humFilter.connect(humGain).connect(this.bus.ambience);
    o1.start();
    o2.start();
    this.ambience.hum = { gain: humGain, filter: humFilter };

    // Fridge compressor / electrical click layer for the house.
    const fridge = ctx.createOscillator();
    fridge.type = 'square';
    fridge.frequency.value = 42;
    const fridgeGain = ctx.createGain();
    fridgeGain.gain.value = 0;
    const fridgeFilter = ctx.createBiquadFilter();
    fridgeFilter.type = 'lowpass';
    fridgeFilter.frequency.value = 90;
    fridge.connect(fridgeFilter).connect(fridgeGain).connect(this.bus.ambience);
    fridge.start();
    this.ambience.fridge = { osc: fridge, gain: fridgeGain };
  }

  _buildMusic() {
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.value = 0.9;
    const delay = ctx.createDelay(2.5);
    delay.delayTime.value = 1.35;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    filter.connect(gain);
    gain.connect(this.bus.music);
    gain.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(this.bus.music);

    const frequencies = [55, 82.41, 110, 164.81];
    const types = ['sine', 'triangle', 'sine', 'sine'];
    const oscs = frequencies.map((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = types[i];
      osc.frequency.value = freq;
      osc.detune.value = i % 2 ? 5 : -4;
      const g = ctx.createGain();
      g.gain.value = [0.3, 0.15, 0.12, 0.06][i];
      osc.connect(g).connect(filter);
      osc.start();
      return { osc, gain: g };
    });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    this.music = { oscs, filter, gain, delay };
  }

  setScene(scene) {
    this.currentScene = scene;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const ramp = (param, value) => {
      param.cancelScheduledValues(now);
      param.linearRampToValueAtTime(value, now + 1.2);
    };
    const a = this.ambience;
    if (scene === 'booth') {
      ramp(a.rain.gain.gain, 0.22);
      ramp(a.rain2.gain.gain, 0.07);
      ramp(a.room.gain.gain, 0.09);
      ramp(a.wind.gain.gain, 0.05);
      ramp(a.hum.gain.gain, 0.03);
      ramp(a.fridge.gain.gain, 0.0);
      this.music.oscs.forEach((o) => {
        o.osc.frequency.linearRampToValueAtTime(55 * (o.osc.frequency.value > 100 ? 2 : 1), now + 2);
      });
      this.music.filter.frequency.linearRampToValueAtTime(360, now + 2);
    } else if (scene === 'house') {
      ramp(a.rain.gain.gain, 0.05);
      ramp(a.rain2.gain.gain, 0.012);
      ramp(a.room.gain.gain, 0.04);
      ramp(a.wind.gain.gain, 0.018);
      ramp(a.hum.gain.gain, 0.006);
      ramp(a.fridge.gain.gain, 0.02);
      this.music.filter.frequency.linearRampToValueAtTime(620, now + 2);
    } else if (scene === 'casino') {
      ramp(a.rain.gain.gain, 0.04);
      ramp(a.rain2.gain.gain, 0.01);
      ramp(a.room.gain.gain, 0.06);
      ramp(a.wind.gain.gain, 0.01);
      ramp(a.hum.gain.gain, 0.02);
      ramp(a.fridge.gain.gain, 0.0);
      this.music.filter.frequency.linearRampToValueAtTime(300, now + 2);
    } else {
      ramp(a.rain.gain.gain, 0.16);
      ramp(a.rain2.gain.gain, 0.04);
      ramp(a.room.gain.gain, 0.03);
      ramp(a.wind.gain.gain, 0.08);
      ramp(a.hum.gain.gain, 0.0);
      ramp(a.fridge.gain.gain, 0.0);
      this.music.filter.frequency.linearRampToValueAtTime(470, now + 2);
    }
  }

  _gainNode(value = 0) {
    const g = this.ctx.createGain();
    g.gain.value = value;
    return g;
  }

  _noise({ duration = 0.15, gain = 0.15, type = 'bandpass', freq = 900, q = 0.7, attack = 0.004, target = 'sfx' }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = this._gainNode(0);
    src.connect(filter).connect(g).connect(this.bus[target]);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  _tone({ freq = 440, duration = 0.2, type = 'sine', gain = 0.1, slide = null, delay = 0, target = 'sfx' }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), now + duration);
    const g = this._gainNode(0);
    osc.connect(g).connect(this.bus[target]);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  ui() {
    if (!this.ctx) return;
    // Clicks bubble through both the delegated UI listener and the panel's
    // own handler. A short throttle keeps that from stacking into a louder
    // double tick.
    const now = performance.now();
    if (now - (this._lastUiSound || 0) < 45) return;
    this._lastUiSound = now;
    this._tone({ freq: 880, duration: 0.045, type: 'square', gain: 0.05, target: 'ui' });
    this._noise({ duration: 0.03, gain: 0.04, freq: 3000, type: 'highpass', target: 'ui' });
  }

  /** Very quiet tick for pointer hover on menu entries and buttons. */
  hover() {
    if (!this.ctx) return;
    this._tone({ freq: 1460, duration: 0.026, type: 'sine', gain: 0.014, target: 'ui' });
  }

  /**
   * Soft two-step cue for toasts and world notifications. It is deliberately
   * quieter and lower than `ui()` so it never doubles as a button click.
   */
  notify(tone = 'neutral') {
    if (!this.ctx) return;
    const base = tone === 'red' || tone === 'danger' ? 392 : tone === 'amber' ? 493.88 : 587.33;
    this._tone({ freq: base, duration: 0.1, type: 'triangle', gain: 0.028, target: 'ui' });
    this._tone({ freq: base * 1.5, duration: 0.13, type: 'triangle', gain: 0.02, delay: 0.075, target: 'ui' });
  }

  paper() {
    this._noise({ duration: 0.24, gain: 0.09, freq: 2600, type: 'highpass', q: 0.4 });
    this._noise({ duration: 0.1, gain: 0.04, freq: 1600, type: 'bandpass' });
  }

  stamp() {
    this._tone({ freq: 92, duration: 0.22, type: 'sine', gain: 0.32, slide: 42 });
    this._noise({ duration: 0.09, gain: 0.22, freq: 700, type: 'lowpass' });
    this._noise({ duration: 0.04, gain: 0.1, freq: 2400, type: 'bandpass' });
  }

  success() {
    this._tone({ freq: 523.25, duration: 0.16, type: 'triangle', gain: 0.06 });
    this._tone({ freq: 783.99, duration: 0.3, type: 'triangle', gain: 0.05, delay: 0.12 });
  }

  error() {
    this._tone({ freq: 140, duration: 0.22, type: 'sawtooth', gain: 0.09, slide: 88 });
    this._tone({ freq: 116, duration: 0.32, type: 'square', gain: 0.035, delay: 0.06 });
  }

  footstep(surface = 'wood') {
    const now = performance.now();
    if (now - this._lastFootstep < 130) return;
    this._lastFootstep = now;
    this.stepToggle = !this.stepToggle;
    const base = surface === 'tile' ? 1450 : surface === 'road' ? 900 : 650;
    this._noise({
      duration: 0.12,
      gain: 0.075,
      freq: base + (this.stepToggle ? 120 : -90) + Math.random() * 100,
      type: 'bandpass',
      q: 1.1
    });
    this._tone({ freq: 70, duration: 0.09, type: 'sine', gain: 0.035, slide: 48 });
  }

  door() {
    this._tone({ freq: 180, duration: 1.15, type: 'sawtooth', gain: 0.025, slide: 95 });
    this._noise({ duration: 0.7, gain: 0.09, freq: 500, type: 'bandpass', q: 1.6 });
    this._noise({ duration: 0.15, gain: 0.14, freq: 180, type: 'lowpass' });
  }

  cough() {
    this._noise({ duration: 0.2, gain: 0.12, freq: 750, type: 'bandpass', q: 1.6 });
    this._noise({ duration: 0.35, gain: 0.07, freq: 420, type: 'lowpass' });
  }

  thunder() {
    if (!this.ctx) return;
    this._noise({ duration: 2.6, gain: 0.16, freq: 180, type: 'lowpass', attack: 0.08 });
    this._noise({ duration: 1.4, gain: 0.08, freq: 500, type: 'bandpass', attack: 0.04 });
    this._tone({ freq: 52, duration: 2.4, type: 'sine', gain: 0.1, slide: 32 });
  }

  gunshot() {
    if (!this.ctx) return;
    this._noise({ duration: 0.5, gain: 0.5, freq: 1400, type: 'lowpass', attack: 0.002 });
    this._tone({ freq: 110, duration: 0.8, type: 'sine', gain: 0.45, slide: 30 });
    this._tone({ freq: 55, duration: 1.4, type: 'sine', gain: 0.2, slide: 25, delay: 0.05 });
  }

  dryFire() {
    this._noise({ duration: 0.06, gain: 0.18, freq: 2400, type: 'bandpass', q: 2 });
    this._tone({ freq: 280, duration: 0.05, type: 'square', gain: 0.06 });
  }

  coin() {
    this._tone({ freq: 1046, duration: 0.12, type: 'square', gain: 0.045 });
    this._tone({ freq: 1568, duration: 0.22, type: 'square', gain: 0.035, delay: 0.07 });
  }

  slot() {
    for (let i = 0; i < 3; i++) {
      this._noise({ duration: 0.04, gain: 0.08, freq: 1800 + i * 300, type: 'bandpass', q: 2 });
    }
    this._tone({ freq: 180, duration: 0.2, type: 'sawtooth', gain: 0.04, slide: 120 });
  }

  phone() {
    for (let i = 0; i < 2; i++) {
      this._tone({ freq: 440, duration: 0.18, type: 'sine', gain: 0.05, delay: i * 0.45 });
      this._tone({ freq: 480, duration: 0.18, type: 'sine', gain: 0.045, delay: i * 0.45 });
    }
  }

  heartbeat() {
    this._tone({ freq: 58, duration: 0.16, type: 'sine', gain: 0.2, slide: 36 });
    this._tone({ freq: 52, duration: 0.22, type: 'sine', gain: 0.14, slide: 32, delay: 0.18 });
  }

  radio() {
    if (!this.ctx) return;
    // Short static burst + a faint carrier tone, like tuning a booth radio.
    this._noise({ duration: 0.28, gain: 0.07, freq: 2800, type: 'bandpass', q: 0.8, target: 'sfx' });
    this._noise({ duration: 0.12, gain: 0.03, freq: 700, type: 'lowpass', target: 'sfx' });
    this._tone({ freq: 220, duration: 0.18, type: 'triangle', gain: 0.012, target: 'sfx' });
  }

  siren() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this._gainNode(0.03);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.linearRampToValueAtTime(880, now + 0.45);
    osc.frequency.linearRampToValueAtTime(620, now + 0.9);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    osc.connect(filter).connect(g).connect(this.bus.sfx);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.03, now + 0.1);
    g.gain.linearRampToValueAtTime(0.0001, now + 1.05);
    osc.start(now);
    osc.stop(now + 1.1);
  }

  static click() {
    // static helper for settings test before an instance exists
  }
}
