// Procedural Chinese martial sound synthesizer (zero external audio files required)
import { createAudioEngine } from '../platform/adapter.js';

export class SoundEffects {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      this.ctx = createAudioEngine();
      if (this.ctx) this._buildNoise();
    }
    if (this.ctx && this.ctx.state === 'suspended' && this.ctx.resume) {
      try { this.ctx.resume(); } catch (_) {}
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _buildNoise() {
    if (!this.ctx || !this.ctx.createBuffer) return;
    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _tone(freq, endFreq, dur, vol = 0.16, type = 'triangle', delay = 0) {
    if (this.muted || !this.ctx) return;
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (_) {}
  }

  _noise(dur, freq, q = 1.2, vol = 0.15, delay = 0) {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    try {
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, t);
      filter.Q.setValueAtTime(q, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch (_) {}
  }

  click() {
    this.unlock();
    this._tone(520, 380, 0.06, 0.08, 'triangle');
  }

  whoosh(heavy = false) {
    this.unlock();
    this._noise(heavy ? 0.2 : 0.12, heavy ? 420 : 880, 0.8, heavy ? 0.14 : 0.09);
    if (heavy) this._tone(180, 75, 0.16, 0.08, 'sine');
  }

  hitLight() {
    this.unlock();
    this._noise(0.09, 1400, 1.1, 0.18);
    this._tone(210, 82, 0.1, 0.18, 'triangle');
  }

  hitHeavy() {
    this.unlock();
    this._noise(0.18, 650, 0.7, 0.25);
    this._tone(150, 42, 0.24, 0.28, 'sawtooth');
    this._tone(95, 36, 0.28, 0.22, 'sine');
  }

  block() {
    this.unlock();
    this._tone(920, 620, 0.09, 0.14, 'square');
    this._noise(0.06, 2800, 3.0, 0.12);
  }

  parry() {
    this.unlock();
    this._tone(1180, 1760, 0.18, 0.16, 'triangle');
    this._tone(880, 1320, 0.28, 0.12, 'sine', 0.02);
    this._noise(0.1, 3600, 4.0, 0.1);
  }

  dash() {
    this.unlock();
    this._noise(0.14, 1100, 0.6, 0.1);
    this._tone(260, 120, 0.1, 0.05, 'sine');
  }

  drumStart() {
    // War drum + bronze gong cue
    this.unlock();
    this._tone(108, 52, 0.34, 0.28, 'sine', 0);
    this._tone(104, 50, 0.38, 0.26, 'sine', 0.22);
    this._tone(290, 276, 0.75, 0.12, 'triangle', 0.42);
    this._tone(435, 418, 0.65, 0.07, 'sine', 0.42);
    this._noise(0.35, 700, 0.6, 0.1, 0.42);
  }

  ultCutIn() {
    // Deep dramatic chime + sweeping wind
    this.unlock();
    this._tone(140, 48, 0.55, 0.32, 'sawtooth', 0);
    this._tone(440, 220, 0.45, 0.16, 'triangle', 0.05);
    this._tone(660, 587, 0.6, 0.11, 'sine', 0.1);
    this._noise(0.45, 500, 0.5, 0.18, 0);
  }

  koGong() {
    this.unlock();
    this._tone(185, 168, 1.15, 0.26, 'triangle', 0);
    this._tone(278, 252, 0.95, 0.14, 'sine', 0.02);
    this._tone(92, 44, 0.7, 0.28, 'sine', 0);
    this._noise(0.55, 540, 0.8, 0.16, 0);
  }

  victory() {
    // Pentatonic fanfare (宫商角徵羽)
    this.unlock();
    const notes = [261.6, 293.7, 329.6, 392.0, 523.3];
    notes.forEach((f, i) => {
      this._tone(f, f * 1.005, i === notes.length - 1 ? 0.65 : 0.22, 0.13, 'triangle', i * 0.11);
    });
  }

  counterSlash() {
    // Crisp bronze chime + explosive steel riposte
    this.unlock();
    this._tone(1320, 1980, 0.18, 0.18, 'triangle', 0);
    this._tone(660, 220, 0.22, 0.24, 'sawtooth', 0.02);
    this._noise(0.18, 2200, 1.4, 0.22, 0.01);
  }

  evade() {
    // Airy silk whoosh + subtle upward chime
    this.unlock();
    this._noise(0.16, 1650, 1.8, 0.12, 0);
    this._tone(520, 980, 0.14, 0.08, 'sine', 0.02);
  }

  guardBreak() {
    // Shattering shield resonance
    this.unlock();
    this._tone(480, 110, 0.34, 0.28, 'sawtooth', 0);
    this._tone(1240, 420, 0.26, 0.16, 'square', 0);
    this._noise(0.28, 1900, 0.9, 0.26, 0);
  }

  fissureSlam() {
    // Heavy sub-bass earth crack
    this.unlock();
    this._tone(96, 28, 0.48, 0.36, 'sine', 0);
    this._tone(145, 42, 0.36, 0.24, 'triangle', 0.02);
    this._noise(0.38, 340, 0.5, 0.28, 0);
  }

  ultFinish() {
    // Dramatic gong crash + rising fifth
    this.unlock();
    this._tone(132, 46, 0.72, 0.34, 'sawtooth', 0);
    this._tone(392, 523.3, 0.52, 0.15, 'triangle', 0.04);
    this._noise(0.42, 850, 0.6, 0.22, 0);
  }

  comboChime(combo = 1) {
    // 跳一跳同款递增爽感音阶：五声宫商角徵羽逐级攀升，越连越上头！
    this.unlock();
    const scale = [392.0, 440.0, 523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1174.7, 1318.5];
    const f = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this._tone(f, f * 1.015, 0.14, 0.11, 'triangle', 0);
    this._tone(f * 2, f * 2.01, 0.09, 0.05, 'sine', 0.01);
  }

  perfectFlash() {
    // 完美蓄力「天地一闪」：清冽剑鸣 + 炸裂重鼓，爽到起鸡皮疙瘩！
    this.unlock();
    this._tone(1568, 2349, 0.24, 0.18, 'triangle', 0);
    this._tone(1046.5, 1568, 0.30, 0.13, 'sine', 0.02);
    this._tone(140, 38, 0.34, 0.30, 'sawtooth', 0.01);
    this._noise(0.22, 2600, 1.5, 0.22, 0);
  }

  tacticBell() {
    // 发动军师锦囊：古风鎏金铜钟 + 清风羽音
    this.unlock();
    this._tone(523.3, 659.3, 0.24, 0.16, 'triangle', 0);
    this._tone(784.0, 1046.5, 0.36, 0.14, 'sine', 0.08);
    this._noise(0.18, 1800, 1.4, 0.10, 0);
  }
}
