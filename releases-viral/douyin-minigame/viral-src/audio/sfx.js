// Procedural Chinese pentatonic dynamic BGM + archetype weapon SFX + audit-grade mute stack
// 零外部音频文件、零版权风险、极简体积，全面符合微信/抖音/CrazyGames/Poki 音频审核规范
const { createAudioEngine, loadLocal, saveLocal } = require('../platform/adapter.js');

// D 宫古风五声音阶（宫 D / 商 E / 角 F# / 徵 A / 羽 B）频率表（Hz）
const BGM_NOTES = {
  D2: 73.42, E2: 82.41, A2: 110.00, B2: 123.47,
  D3: 146.83, E3: 164.81, Fs3: 185.00, A3: 220.00, B3: 246.94,
  D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440.00, B4: 493.88,
  D5: 587.33, E5: 659.25, Fs5: 739.99, A5: 880.00,
};

// 三套古风场景 16 步乐谱（零版权纯原创算法编排）
const BGM_THEMES = {
  menu: {
    bpm: 76,
    melody: ['D4', null, 'Fs4', 'A4', 'B4', null, 'A4', 'Fs4', 'E4', null, 'Fs4', 'E4', 'D4', null, 'A3', null],
    bass:   ['D3', null, null, null, 'B2', null, null, null, 'E3', null, null, null, 'A2', null, null, null],
    drum:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], // 极轻远鼓点缀
  },
  battle: {
    bpm: 124,
    melody: ['D4', 'A4', 'B4', 'A4', 'Fs4', 'E4', 'D4', null, 'E4', 'Fs4', 'A4', 'B4', 'D5', 'B4', 'A4', 'Fs4'],
    bass:   ['D2', null, 'D2', null, 'A2', null, 'B2', null, 'E2', null, 'E2', null, 'A2', null, 'A2', null],
    drum:   [2, 0, 1, 0, 2, 1, 1, 0, 2, 0, 1, 1, 2, 0, 2, 1], // 2=重战鼓, 1=小堂鼓
  },
  boss: {
    bpm: 134,
    melody: ['D5', 'D5', 'B4', 'A4', 'Fs4', 'A4', 'B4', 'D5', 'E5', 'D5', 'B4', 'A4', 'Fs4', 'E4', 'D4', 'A4'],
    bass:   ['D2', 'D2', null, 'D2', 'B2', null, 'A2', null, 'E2', 'E2', null, 'E2', 'A2', 'A2', 'B2', 'A2'],
    drum:   [2, 1, 2, 1, 2, 0, 2, 1, 2, 1, 2, 1, 2, 2, 1, 2], // 激昂密集战阵鼓
  },
};

class SoundEffects {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;

    const savedAudio = loadLocal('mingjiang_audio_pref_v1', null);
    this.bgmMuted = savedAudio ? !!savedAudio.bgmMuted : false;
    this.sfxMuted = savedAudio ? !!savedAudio.sfxMuted : false;

    // 系统级强制静音原因集合（'background' | 'ad' | 'platform'）
    this.systemMuteReasons = new Set();
    this.userInteracted = false;

    // 动态 BGM 状态机
    this.bgmScene = 'menu'; // 'menu' | 'battle' | 'boss' | 'silent'
    this.bgmIntense = false;
    this.bgmStep = 0;
    this.bgmStepTimer = 0;
    this.duckTimer = 0;
    this.duckDuration = 0;
  }

  get muted() {
    return this.bgmMuted && this.sfxMuted;
  }

  set muted(val) {
    const m = !!val;
    this.bgmMuted = m;
    this.sfxMuted = m;
    this._syncGains();
  }

  getAudioMode() {
    if (this.bgmMuted && this.sfxMuted) return 'muted';
    if (this.bgmMuted && !this.sfxMuted) return 'sfxOnly';
    return 'all';
  }

  isSystemMuted() {
    return this.systemMuteReasons.size > 0;
  }

  _persistPrefs(allowSave = true) {
    if (!allowSave) return;
    if (loadLocal('mingjiang_privacy_agreed_v1', false) !== true) return;
    saveLocal('mingjiang_audio_pref_v1', {
      bgmMuted: this.bgmMuted,
      sfxMuted: this.sfxMuted,
    });
  }

  unlock() {
    this.userInteracted = true;
    if (!this.ctx) {
      this.ctx = createAudioEngine();
      if (this.ctx) {
        this._buildBuses();
        this._buildNoise();
      }
    }
    this._syncGains();
    if (this.ctx && !this.isSystemMuted() && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      try { this.ctx.resume(); } catch (_) {}
    }
  }

  _buildBuses() {
    if (!this.ctx || typeof this.ctx.createGain !== 'function') return;
    try {
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this._syncGains();
    } catch (_) {
      this.masterGain = null;
      this.bgmGain = null;
      this.sfxGain = null;
    }
  }

  _syncGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime || 0;
    const sysMuted = this.isSystemMuted();
    try {
      if (this.masterGain && this.masterGain.gain) {
        this.masterGain.gain.setTargetAtTime(sysMuted ? 0 : 1, now, 0.025);
      }
      if (this.bgmGain && this.bgmGain.gain) {
        const duckScale = this.duckTimer > 0 ? 0.24 : 1.0;
        const targetBgm = (sysMuted || this.bgmMuted || this.bgmScene === 'silent') ? 0 : (0.34 * duckScale);
        this.bgmGain.gain.setTargetAtTime(targetBgm, now, 0.06);
      }
      if (this.sfxGain && this.sfxGain.gain) {
        this.sfxGain.gain.setTargetAtTime((sysMuted || this.sfxMuted) ? 0 : 0.96, now, 0.015);
      }
    } catch (_) {}
  }

  // 审核级强制静音开关（切后台 / 播激励广告 / 海外平台广告期间自动调用）
  setSystemMute(reason, muted) {
    const key = String(reason || 'system');
    if (muted) this.systemMuteReasons.add(key);
    else this.systemMuteReasons.delete(key);

    this._syncGains();
    if (!this.ctx) return;
    try {
      if (this.isSystemMuted()) {
        if (this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
          this.ctx.suspend();
        }
      } else if (this.userInteracted && (!this.bgmMuted || !this.sfxMuted)) {
        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
          this.ctx.resume();
        }
      }
    } catch (_) {}
  }

  toggleBgmMute() {
    this.bgmMuted = !this.bgmMuted;
    if (!this.bgmMuted) this.unlock();
    this._syncGains();
    this._persistPrefs(true);
    return this.bgmMuted;
  }

  toggleSfxMute() {
    this.sfxMuted = !this.sfxMuted;
    if (!this.sfxMuted) this.unlock();
    this._syncGains();
    this._persistPrefs(true);
    return this.sfxMuted;
  }

  // 首页三态循环开关：全音（BGM+SFX）→ 仅效（关BGM）→ 全静音 → 全音
  cycleAudioMode() {
    const cur = this.getAudioMode();
    if (cur === 'all') {
      this.bgmMuted = true;
      this.sfxMuted = false;
    } else if (cur === 'sfxOnly') {
      this.bgmMuted = true;
      this.sfxMuted = true;
    } else {
      this.bgmMuted = false;
      this.sfxMuted = false;
      this.unlock();
    }
    this._syncGains();
    this._persistPrefs(true);
    if (!this.sfxMuted) this.click();
    return this.getAudioMode();
  }

  toggleMute() {
    const next = this.cycleAudioMode();
    return next === 'muted';
  }

  // 大招/破阵瞬间压低 BGM（电影级 Ducking）
  duckBgm(duration = 1.55) {
    this.duckDuration = Math.max(this.duckDuration, duration);
    this.duckTimer = Math.max(this.duckTimer, duration);
    this._syncGains();
  }

  setBgmState(scene = 'menu', intense = false) {
    const valid = BGM_THEMES[scene] ? scene : (scene === 'silent' ? 'silent' : 'menu');
    if (this.bgmScene !== valid) {
      this.bgmScene = valid;
      this.bgmStep = 0;
      this.bgmStepTimer = 0.08;
      this._syncGains();
    }
    this.bgmIntense = !!intense;
  }

  // 由游戏主循环每帧驱动，保证零 setInterval 漂移与前后台严格同步
  updateBgm(dt, scene = null, intense = false) {
    if (scene !== null) this.setBgmState(scene, intense);
    if (this.duckTimer > 0) {
      this.duckTimer = Math.max(0, this.duckTimer - dt);
      if (this.duckTimer <= 0) this._syncGains();
    }
    if (!this.userInteracted || this.bgmMuted || this.isSystemMuted() || this.bgmScene === 'silent' || !this.ctx) {
      return;
    }
    const theme = BGM_THEMES[this.bgmScene];
    if (!theme) return;
    const effectiveBpm = theme.bpm * (this.bgmIntense && this.bgmScene !== 'menu' ? 1.18 : 1.0);
    const stepDur = 60 / effectiveBpm / 2; // 八分音符步长
    this.bgmStepTimer -= dt;
    if (this.bgmStepTimer <= 0) {
      this.bgmStepTimer = Math.max(0.05, stepDur);
      this._playBgmStep(theme, this.bgmStep, this.bgmScene, this.bgmIntense);
      this.bgmStep = (this.bgmStep + 1) % 16;
    }
  }

  _playBgmStep(theme, step, scene, intense) {
    const melKey = theme.melody[step];
    const bassKey = theme.bass[step];
    const drumFlag = theme.drum[step];

    if (melKey && BGM_NOTES[melKey]) {
      const f = BGM_NOTES[melKey];
      if (scene === 'menu') {
        this._guzhengPluck(f, 0.14, 0.72);
      } else if (scene === 'boss') {
        this._guzhengPluck(f, 0.15, 0.34);
        if (step % 4 === 0) this._fluteNote(f, 0.09, 0.42);
      } else {
        this._guzhengPluck(f, 0.14, 0.32);
      }
    }

    if (bassKey && BGM_NOTES[bassKey]) {
      this._guqinBass(BGM_NOTES[bassKey], scene === 'menu' ? 0.14 : 0.18, scene === 'menu' ? 1.05 : 0.44);
    }

    if (drumFlag === 2) {
      this._bgmDrum(106, 0.28, true);
    } else if (drumFlag === 1) {
      this._bgmDrum(scene === 'menu' ? 92 : 168, scene === 'menu' ? 0.10 : 0.15, false);
    }

    // 残血/狂暴/倒计时 15s 危急状态叠加双拍心跳急鼓！
    if (intense && scene !== 'menu' && (step % 2 === 0)) {
      this._bgmDrum(86, 0.20, true);
    }
  }

  _guzhengPluck(freq, vol, dur) {
    this._toneBus(this.bgmGain, freq, freq * 0.998, dur, vol, 'triangle', 0);
    this._toneBus(this.bgmGain, freq * 2, freq * 1.995, dur * 0.45, vol * 0.34, 'sine', 0);
  }

  _guqinBass(freq, vol, dur) {
    this._toneBus(this.bgmGain, freq, freq * 0.994, dur, vol, 'sine', 0);
    this._toneBus(this.bgmGain, freq * 1.5, freq * 1.495, dur * 0.55, vol * 0.22, 'triangle', 0);
  }

  _fluteNote(freq, vol, dur) {
    this._toneBus(this.bgmGain, freq * 0.98, freq, dur, vol, 'sine', 0.015);
  }

  _bgmDrum(pitch, vol, heavy) {
    this._toneBus(this.bgmGain, pitch, Math.max(34, pitch * 0.44), heavy ? 0.22 : 0.12, vol, 'sine', 0);
    this._noiseBus(this.bgmGain, heavy ? 0.09 : 0.05, heavy ? 460 : 1200, 1.0, vol * 0.36, 0);
  }

  _buildNoise() {
    if (!this.ctx || !this.ctx.createBuffer) return;
    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _toneBus(bus, freq, endFreq, dur, vol = 0.16, type = 'triangle', delay = 0) {
    if (!this.ctx || this.isSystemMuted()) return;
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
      gain.connect(bus || this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (_) {}
  }

  _noiseBus(bus, dur, freq, q = 1.2, vol = 0.15, delay = 0) {
    if (!this.ctx || !this.noiseBuffer || this.isSystemMuted()) return;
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
      gain.connect(bus || this.ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch (_) {}
  }

  _tone(freq, endFreq, dur, vol = 0.16, type = 'triangle', delay = 0) {
    if (this.sfxMuted || this.isSystemMuted() || !this.ctx) return;
    this._toneBus(this.sfxGain, freq, endFreq, dur, vol, type, delay);
  }

  _noise(dur, freq, q = 1.2, vol = 0.15, delay = 0) {
    if (this.sfxMuted || this.isSystemMuted() || !this.ctx) return;
    this._noiseBus(this.sfxGain, dur, freq, q, vol, delay);
  }

  click() {
    this.unlock();
    // 90s CPS2 / NeoGeo 清脆街机选单脉冲音
    this._tone(784, 1174.7, 0.042, 0.065, 'square');
    this._tone(523.3, 659.3, 0.055, 0.07, 'triangle', 0.012);
  }

  arcadeStart() {
    this.unlock();
    // 经典街机投币 + 1P START 双音叮声 (B5 -> E6)
    this._tone(987.77, 987.77, 0.075, 0.11, 'square', 0);
    this._tone(1318.51, 1318.51, 0.24, 0.12, 'square', 0.075);
    this._tone(659.25, 1318.51, 0.22, 0.09, 'triangle', 0.075);
  }

  whoosh(heavy = false) {
    this.unlock();
    this._noise(heavy ? 0.2 : 0.12, heavy ? 420 : 880, 0.8, heavy ? 0.14 : 0.09);
    if (heavy) this._tone(180, 75, 0.16, 0.08, 'sine');
  }

  // 三大兵种流派差异化挥砍音效（重锋 / 疾骑 / 阵谋）
  whooshByArchetype(archetype = 'heavy', heavy = false) {
    this.unlock();
    if (archetype === 'swift') {
      // 疾骑长枪/利刃：高频锐利破风啸
      this._noise(heavy ? 0.18 : 0.10, heavy ? 1350 : 1900, 1.4, heavy ? 0.14 : 0.10);
      this._tone(heavy ? 540 : 720, 290, 0.10, 0.07, 'sine');
    } else if (archetype === 'tactic') {
      // 阵谋佩剑/军阵：清越剑鸣风声
      this._noise(heavy ? 0.18 : 0.11, heavy ? 980 : 1480, 1.8, heavy ? 0.12 : 0.08);
      this._tone(heavy ? 880 : 1120, 620, 0.12, 0.06, 'triangle');
    } else {
      // 重锋大刀/方天画戟：沉重低频破空
      this._noise(heavy ? 0.22 : 0.14, heavy ? 360 : 620, 0.7, heavy ? 0.17 : 0.11);
      this._tone(heavy ? 150 : 210, 58, 0.18, heavy ? 0.12 : 0.07, 'sine');
    }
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

  // 三大兵种流派差异化命中材质音效
  hitByArchetype(archetype = 'heavy', heavy = false) {
    this.unlock();
    if (archetype === 'swift') {
      this._noise(heavy ? 0.15 : 0.08, heavy ? 1850 : 2300, 1.6, heavy ? 0.22 : 0.16);
      this._tone(heavy ? 360 : 480, 120, heavy ? 0.18 : 0.10, heavy ? 0.22 : 0.15, 'triangle');
      if (heavy) this._tone(1180, 680, 0.14, 0.11, 'sine');
    } else if (archetype === 'tactic') {
      this._noise(heavy ? 0.16 : 0.09, heavy ? 1450 : 1950, 1.9, heavy ? 0.20 : 0.15);
      this._tone(heavy ? 660 : 880, 320, heavy ? 0.20 : 0.12, heavy ? 0.17 : 0.12, 'triangle');
      this._tone(heavy ? 180 : 260, 74, heavy ? 0.20 : 0.11, heavy ? 0.20 : 0.13, 'sine');
    } else {
      if (heavy) this.hitHeavy();
      else this.hitLight();
    }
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
    this.unlock();
    // 街机开局清脆合成先导音 + 战阵重鼓
    this._tone(987.77, 1318.51, 0.11, 0.085, 'square', 0);
    this._tone(108, 52, 0.34, 0.28, 'sine', 0.04);
    this._tone(104, 50, 0.38, 0.26, 'sine', 0.24);
    this._tone(290, 276, 0.75, 0.12, 'triangle', 0.42);
    this._tone(435, 418, 0.65, 0.07, 'sine', 0.42);
    this._noise(0.35, 700, 0.6, 0.1, 0.42);
  }

  ultCutIn() {
    this.unlock();
    this.duckBgm(1.85);
    this._tone(140, 48, 0.55, 0.32, 'sawtooth', 0);
    this._tone(440, 220, 0.45, 0.16, 'triangle', 0.05);
    this._tone(660, 587, 0.6, 0.11, 'sine', 0.1);
    this._noise(0.45, 500, 0.5, 0.18, 0);
  }

  koGong() {
    this.unlock();
    this.duckBgm(1.6);
    this._tone(185, 168, 1.15, 0.26, 'triangle', 0);
    this._tone(278, 252, 0.95, 0.14, 'sine', 0.02);
    this._tone(92, 44, 0.7, 0.28, 'sine', 0);
    this._noise(0.55, 540, 0.8, 0.16, 0);
  }

  victory() {
    this.unlock();
    this.duckBgm(1.5);
    const notes = [293.66, 329.63, 369.99, 440.0, 587.33];
    notes.forEach((f, i) => {
      this._tone(f, f * 1.005, i === notes.length - 1 ? 0.65 : 0.22, 0.13, 'triangle', i * 0.11);
    });
  }

  defeat() {
    this.unlock();
    this.duckBgm(1.4);
    const notes = [369.99, 329.63, 293.66, 220.0];
    notes.forEach((f, i) => {
      this._tone(f, f * 0.99, i === notes.length - 1 ? 0.75 : 0.24, 0.12, 'sine', i * 0.14);
    });
  }

  counterSlash() {
    this.unlock();
    this._tone(1320, 1980, 0.18, 0.18, 'triangle', 0);
    this._tone(660, 220, 0.22, 0.24, 'sawtooth', 0.02);
    this._noise(0.18, 2200, 1.4, 0.22, 0.01);
  }

  evade() {
    this.unlock();
    this._noise(0.16, 1650, 1.8, 0.12, 0);
    this._tone(520, 980, 0.14, 0.08, 'sine', 0.02);
  }

  guardBreak() {
    this.unlock();
    this._tone(480, 110, 0.34, 0.28, 'sawtooth', 0);
    this._tone(1240, 420, 0.26, 0.16, 'square', 0);
    this._noise(0.28, 1900, 0.9, 0.26, 0);
  }

  fissureSlam() {
    this.unlock();
    this._tone(96, 28, 0.48, 0.36, 'sine', 0);
    this._tone(145, 42, 0.36, 0.24, 'triangle', 0.02);
    this._noise(0.38, 340, 0.5, 0.28, 0);
  }

  ultFinish() {
    this.unlock();
    this.duckBgm(1.4);
    this._tone(132, 46, 0.72, 0.34, 'sawtooth', 0);
    this._tone(392, 523.3, 0.52, 0.15, 'triangle', 0.04);
    this._noise(0.42, 850, 0.6, 0.22, 0);
  }

  comboChime(combo = 1) {
    this.unlock();
    const scale = [392.0, 440.0, 523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1174.7, 1318.5];
    const f = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this._tone(f, f * 1.015, 0.14, 0.11, 'triangle', 0);
    this._tone(f * 2, f * 2.01, 0.09, 0.05, 'sine', 0.01);
  }

  perfectFlash() {
    this.unlock();
    this._tone(1568, 2349, 0.24, 0.18, 'triangle', 0);
    this._tone(1046.5, 1568, 0.30, 0.13, 'sine', 0.02);
    this._tone(140, 38, 0.34, 0.30, 'sawtooth', 0.01);
    this._noise(0.22, 2600, 1.5, 0.22, 0);
  }

  tacticBell() {
    this.unlock();
    this._tone(523.3, 659.3, 0.24, 0.16, 'triangle', 0);
    this._tone(784.0, 1046.5, 0.36, 0.14, 'sine', 0.08);
    this._noise(0.18, 1800, 1.4, 0.10, 0);
  }
}

module.exports = { SoundEffects };
