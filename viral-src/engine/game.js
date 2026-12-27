// Main game coordinator: handles screens, Best-of-3 round flow, particles, hitstop, cut-ins, projectiles

import { GENERAL_MAP, GENERALS, GENERAL_SKINS, getSkinInfo, applyGeneralSkin, getWeaponSkinInfo, applyWeaponSkin, getCounterRelation, getIntroDialogue, getNarrowWinQuote, getEndDialogue, applyStageAffinity, isSameDynasty, getWeatherAffinity } from '../data/generals.js';
import { STAGE_MAP, STAGES, WEATHER_TYPES, WEATHER_LIST, getStageDefaultWeather, getStageAllowedWeathers, clampWeatherForStage } from '../data/stages.js';
import { VIRAL_PROVINCES, VIRAL_STAGES_PROFILE, VIRAL_TACTICS, getViralComboTier, computeViralBoard, buildViralShareText } from '../data/viralConfig.js';
import { createFighter, resetFighterForRound, updateFighter, getHurtbox, rectOverlap, WORLD } from './fighter.js';
import { BotAI } from '../ai/bot.js';
import { SoundEffects } from '../audio/sfx.js';
import { FriendRoomClient } from '../net/wechatRoom.js';
import { vibrate, saveLocal, loadLocal, showRewardedAd } from '../platform/adapter.js';

export class DuelGame {
  constructor() {
    this.sfx = new SoundEffects();
    this.bot = new BotAI(1);
    this.room = new FriendRoomClient();

    // Top-level screen: 'title' | 'select' | 'skins' | 'lobby' | 'battle' | 'result'
    this.screen = 'title';
    this.mode = 'viral'; // 'viral' | 'ai' | 'pvp' | 'tower' | 'gauntlet' | 'online'
    this.difficulty = 1; // 0 | 1 | 2
    this.roomInputCode = '';

    // 爆款实验版专属状态：一指破阵操控 + 全国34省市战区榜 + 3关全民冲榜 + 3大军师锦囊
    const viralSave = loadLocal('mingjiang_viral_v1', {
      provinceId: 'GD',
      myScore: 0,
      todayDate: '',
      todayFloor: 1,
      todayClears: 0,
      bestCombo: 0,
      controlScheme: 'onehand',
    });
    const todayStr = this._getTodayKey();
    this.viralProvinceId = viralSave.provinceId || 'GD';
    this.viralMyScore = viralSave.myScore || 0;
    this.viralFloor = viralSave.todayDate === todayStr ? (viralSave.todayFloor || 1) : 1;
    this.viralTodayClears = viralSave.todayDate === todayStr ? (viralSave.todayClears || 0) : 0;
    this.viralBestCombo = viralSave.bestCombo || 0;
    this.controlScheme = viralSave.controlScheme === 'classic' ? 'classic' : 'onehand';
    this.provinceModalOpen = false;
    this.tacticsUsed = { heal: false, rage: false, shield: false };
    this.viralToast = null; // { text, timer, maxTimer, color }
    this.viralLastGain = 0;

    const randStage = STAGES[Math.floor(Math.random() * STAGES.length)] || STAGES[0];
    this.p1Id = 'guanyu';
    this.p2Id = 'qinqiong';
    this.stageId = randStage.id;
    this.p1Random = false;
    this.p2Random = true;
    this.stageRandom = true;
    this.stagePage = 0;
    this.weatherId = 'auto'; // 'auto' | 'sunny' | 'cloudy' | 'rainstorm' | 'snowstorm'
    this.weather = 'sunny';
    this.weatherShiftTimer = 18;
    this.weatherBanner = null; // { weatherId, timer, maxTimer, text, sub }
    this.lightningAlpha = 0;
    this.selectTarget = 0; // 0 picking P1, 1 picking P2 (in pvp)

    // Persistent skin unlocks & selections: { [generalId]: { unlocked: [0], selected: 0 } }
    this.skinData = loadLocal('mingjiang_skins', {});
    this.weaponSkinData = loadLocal('mingjiang_weapon_skins', {});
    this.isPortraitMode = true;
    this.selectPreviewSkinIdx = null;
    this.skinPreviewGeneralId = this.p1Id;
    this.skinPreviewIdx = this.getSelectedSkin(this.p1Id);
    this.weaponPreviewIdx = this.getSelectedWeaponSkin(this.p1Id);
    this.skinPreviewTab = 'armor'; // 'armor' | 'weapon'
    this.skinPreviewView = 'bust'; // 'bust' (HD close-up card) | 'full' (full-body pose)
    this.skinPreviewPose = 'idle'; // 'idle' | 'attack' | 'block' | 'victory'
    this.skinPreviewPoseTime = 0;
    this.skinPreviewDir = 0; // 0: front-right, 1: back-right, 2: front-left, 3: back-left
    this.skinPreviewFacing = 1;
    this.skinPreviewBack = false;
    this.skinReturnScreen = 'title';
    const towerSave = loadLocal('mingjiang_tower', { bestStreak: 0, lastClearDate: '' });
    this.towerBest = towerSave.bestStreak || 0;
    this.towerLastClearDate = towerSave.lastClearDate || '';
    this.gauntletLastClearDate = towerSave.gauntletClearDate || '';
    this.towerCleared = false;
    this.towerFloor = 1;
    this.towerWins = 0;
    this.towerQueue = [];
    this.gauntletFloor = 1;
    this.gauntletQueue = [];
    this.gauntletReviveUsed = false;
    this.gauntletCleared = false;
    this.adOverlay = null; // { active: true, timer: 5.0, maxTimer: 5.0, onComplete }
    this.lastUnlockedSkin = null;

    this.fighters = [
      createFighter(this.getGeneralWithSkin(this.p1Id), 0, 495, 1),
      createFighter(GENERAL_MAP[this.p2Id], 1, 785, -1),
    ];

    // Match/round state
    this.phase = 'intro'; // 'intro' | 'fighting' | 'roundEnd' | 'matchEnd'
    this.round = 1;
    this.timer = WORLD.roundTime;
    this.phaseTimer = 0;
    this.matchElapsed = 0;
    this.bannerText = '';
    this.bannerSub = '';
    this.bannerColor = '#C99B3B';
    this.matchWinner = null;

    // Juice effects
    this.hitstop = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.zoom = 1;
    this.zoomTarget = 1;
    this.zoomTime = 0;
    this.zoomX = WORLD.width * 0.5;
    this.zoomY = WORLD.height * 0.5;
    this.ultDomain = null; // { color, timer, maxTimer, ownerSlot }
    this.cutIn = null; // { fighter, timer, maxTimer }
    this.blockPrompt = null; // { slot, timer, maxTimer, perfect }
    this.clashFlash = null; // { x, y, timer, maxTimer }
    this.spectators = []; // 2 guest historical generals cheering from sidelines
    this.spectatorAssists = [null, null]; // Same-dynasty sideline assist buffs
    this.introDialogue = null; // [p1Line, p2Line]
    this.introElapsed = 0;
    this.crowdExcite = [0, 0]; // [leftExcite, rightExcite] 0..1
    this.stageImpact = 0; // 0..1 shakes lanterns, stirs flames/waves/snow!
    this.victoryTier = null; // { id: 'crush'|'win'|'narrow', label, seal, color, hpPct, respectQuote }
    this.flashAlpha = 0;

    // World entities
    this.particles = [];
    this.ambient = [];
    this.projectiles = [];
    this.shockwaves = [];
    this.fissures = [];
    this.callouts = [];
    this.globalTime = 0;

    // Persistent win record (saved locally or via wx.setStorageSync)
    this.stats = loadLocal('mingjiang_stats', { wins: 0, matches: 0 });
    this.paused = false;

    this.room.onEvent = (msg) => {
      if (msg.type === 'ready') {
        if (msg.p1Id && GENERAL_MAP[msg.p1Id]) this.p1Id = msg.p1Id;
        if (msg.p2Id && GENERAL_MAP[msg.p2Id]) this.p2Id = msg.p2Id;
        if (msg.stageId && STAGE_MAP[msg.stageId]) this.stageId = msg.stageId;
        this.mode = 'online';
        this.startMatch();
      } else if (msg.type === 'inviteQuery' && msg.query && msg.query.room) {
        this.roomInputCode = String(msg.query.room);
        this.screen = 'lobby';
      }
    };

    const launch = this.room.getLaunchRoom();
    if (launch && launch.room) {
      this.roomInputCode = String(launch.room);
      this.mode = 'online';
      this.screen = 'lobby';
    }

    this._seedAmbient();
  }

  get stage() {
    return STAGE_MAP[this.stageId] || STAGES[0];
  }

  _seedAmbient() {
    this.ambient = [];
    for (let i = 0; i < 110; i++) {
      this.ambient.push({
        x: Math.random() * WORLD.width,
        y: Math.random() * WORLD.groundY,
        vx: -25 - Math.random() * 65,
        vy: Math.random() * 45 - 10,
        size: 1.4 + Math.random() * 3.8,
        alpha: 0.28 + Math.random() * 0.62,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  setP1(id) {
    if (!GENERAL_MAP[id]) return;
    this.p1Id = id;
    this.p1Random = false;
    this.selectPreviewSkinIdx = null;
    this.selectShowcaseTime = 0;
    this.selectShowcaseId = id;
    this.sfx.click();
  }

  setP2(id) {
    if (!GENERAL_MAP[id]) return;
    this.p2Id = id;
    this.p2Random = false;
    this.selectPreviewSkinIdx = null;
    this.selectShowcaseTime = 0;
    this.selectShowcaseId = id;
    this.sfx.click();
  }

  setSelectPreviewSkin(idx) {
    this.selectPreviewSkinIdx = Math.max(0, Math.min(3, idx));
    this.sfx.click();
  }

  setStage(id) {
    if (!STAGE_MAP[id]) return;
    this.stageId = id;
    this.stageRandom = false;
    if (this.weatherId !== 'auto') {
      const allowed = getStageAllowedWeathers(this.stage);
      if (!allowed.includes(this.weatherId)) {
        this.weatherId = 'auto';
      }
    }
    this.weather = clampWeatherForStage(this.stage, this.weatherId);
    this._seedAmbient();
    this.sfx.click();
  }

  toggleRandomP1() {
    this.p1Random = !this.p1Random;
    if (this.p1Random) {
      const pick = GENERALS[Math.floor(Math.random() * GENERALS.length)];
      this.p1Id = pick.id;
      this.selectShowcaseTime = 0;
      this.selectShowcaseId = pick.id;
    }
    this.sfx.click();
  }

  toggleRandomP2() {
    this.p2Random = !this.p2Random;
    if (this.p2Random) {
      const pool = GENERALS.filter((g) => g.id !== this.p1Id);
      const pick = pool[Math.floor(Math.random() * pool.length)] || GENERALS[0];
      this.p2Id = pick.id;
      this.selectShowcaseTime = 0;
      this.selectShowcaseId = pick.id;
    }
    this.sfx.click();
  }

  toggleRandomStage() {
    this.stageRandom = !this.stageRandom;
    if (this.stageRandom) {
      const pick = STAGES[Math.floor(Math.random() * STAGES.length)];
      this.stageId = pick.id;
      if (this.weatherId !== 'auto' && !getStageAllowedWeathers(this.stage).includes(this.weatherId)) {
        this.weatherId = 'auto';
      }
      this.weather = clampWeatherForStage(this.stage, this.weatherId);
      this._seedAmbient();
    }
    this.sfx.click();
  }

  cycleStagePage(delta) {
    const pageSize = 4;
    const totalPages = Math.ceil(STAGES.length / pageSize);
    this.stagePage = (this.stagePage + delta + totalPages) % totalPages;
    this.sfx.click();
  }

  cycleWeather() {
    const allowed = this.stageRandom ? WEATHER_LIST : getStageAllowedWeathers(this.stage);
    const order = ['auto', ...allowed];
    const idx = order.indexOf(this.weatherId);
    this.weatherId = order[(idx + 1) % order.length];
    this.weather = clampWeatherForStage(this.stage, this.weatherId);
    this._seedAmbient();
    this.sfx.click();
  }

  _shiftWeather(nextWeather, announce = true) {
    this.weather = nextWeather;
    this._seedAmbient();
    if (this.fighters && this.fighters.length >= 2) {
      this.fighters.forEach((f) => {
        f.weatherAffinity = getWeatherAffinity(f.data, nextWeather);
      });
    }
    if (announce) {
      const wt = WEATHER_TYPES[nextWeather] || WEATHER_TYPES.sunny;
      const p1Aff = this.fighters[0]?.weatherAffinity;
      const p2Aff = this.fighters[1]?.weatherAffinity;
      const notes = [];
      if (p1Aff && p1Aff.label) notes.push(`${this.fighters[0].data.name}:${p1Aff.label}`);
      if (p2Aff && p2Aff.label) notes.push(`${this.fighters[1].data.name}:${p2Aff.label}`);
      this.weatherBanner = {
        weatherId: nextWeather,
        timer: 3.6,
        maxTimer: 3.6,
        text: `${wt.icon} 天象骤变 · ${wt.name}！`,
        sub: notes.length ? notes.join('  |  ') : wt.desc,
      };
      if (nextWeather === 'rainstorm') {
        this.lightningAlpha = 0.65;
        this.shake(6, 0.22);
        this.sfx.fissureSlam();
      } else {
        this.sfx.whoosh(true);
      }
    }
  }

  setDifficulty(diff) {
    this.difficulty = Math.max(0, Math.min(2, diff));
    this.bot.difficulty = this.difficulty;
    this.sfx.click();
  }

  getUnlockedSkins(id) {
    const rec = this.skinData && this.skinData[id];
    const unlocked = rec && Array.isArray(rec.unlocked) ? rec.unlocked : [0];
    return unlocked.includes(0) ? unlocked : [0, ...unlocked];
  }

  getSelectedSkin(id) {
    const rec = this.skinData && this.skinData[id];
    const sel = rec && typeof rec.selected === 'number' ? rec.selected : 0;
    return this.getUnlockedSkins(id).includes(sel) ? sel : 0;
  }

  setSelectedSkin(id, skinIdx) {
    if (!this.getUnlockedSkins(id).includes(skinIdx)) return;
    if (!this.skinData[id]) this.skinData[id] = { unlocked: [0], selected: 0 };
    this.skinData[id].selected = skinIdx;
    saveLocal('mingjiang_skins', this.skinData);
    this.sfx.click();
  }

  getUnlockedWeaponSkins(id) {
    const rec = this.weaponSkinData && this.weaponSkinData[id];
    const unlocked = rec && Array.isArray(rec.unlocked) ? rec.unlocked : [0];
    return unlocked.includes(0) ? unlocked : [0, ...unlocked];
  }

  getSelectedWeaponSkin(id) {
    const rec = this.weaponSkinData && this.weaponSkinData[id];
    const sel = rec && typeof rec.selected === 'number' ? rec.selected : 0;
    return this.getUnlockedWeaponSkins(id).includes(sel) ? sel : 0;
  }

  setSelectedWeaponSkin(id, weaponIdx) {
    if (!this.getUnlockedWeaponSkins(id).includes(weaponIdx)) return;
    if (!this.weaponSkinData[id]) this.weaponSkinData[id] = { unlocked: [0], selected: 0 };
    this.weaponSkinData[id].selected = weaponIdx;
    saveLocal('mingjiang_weapon_skins', this.weaponSkinData);
    this.sfx.click();
  }

  getGeneralWithSkin(id, overrideSkinIdx = null, overrideWeaponIdx = null) {
    const base = GENERAL_MAP[id] || GENERALS[0];
    const sIdx = overrideSkinIdx != null ? overrideSkinIdx : this.getSelectedSkin(id);
    const wIdx = overrideWeaponIdx != null ? overrideWeaponIdx : this.getSelectedWeaponSkin(id);
    return applyWeaponSkin(applyGeneralSkin(base, sIdx), wIdx);
  }

  getTotalSkinProgress() {
    let armorUnlocked = 0;
    let weaponUnlocked = 0;
    const armorTotal = GENERALS.length * 4;
    const weaponTotal = GENERALS.length * 3;
    for (const g of GENERALS) {
      armorUnlocked += this.getUnlockedSkins(g.id).length;
      weaponUnlocked += this.getUnlockedWeaponSkins(g.id).length;
    }
    const unlocked = armorUnlocked + weaponUnlocked;
    const total = armorTotal + weaponTotal;
    // Collection rank tiers (starts at 36/126 with default armors+weapons)
    let rank = '初窥门径', rankEn = 'Initiate', rankColor = '#C8B89A', nextAt = 52;
    if (unlocked >= total) { rank = '天下无双'; rankEn = 'Grandmaster'; rankColor = '#FF784E'; nextAt = total; }
    else if (unlocked >= 104) { rank = '万象名将'; rankEn = 'Warlord'; rankColor = '#FFB842'; nextAt = total; }
    else if (unlocked >= 78) { rank = '武库藏锋'; rankEn = 'Armory Lord'; rankColor = '#FFE178'; nextAt = 104; }
    else if (unlocked >= 52) { rank = '披坚执锐'; rankEn = 'Vanguard'; rankColor = '#7CE8A4'; nextAt = 78; }
    return { unlocked, total, armorUnlocked, armorTotal, weaponUnlocked, weaponTotal, rank, rankEn, rankColor, nextAt };
  }

  openSkins(generalId = null, tab = 'armor') {
    this.skinReturnScreen = this.screen === 'select' ? 'select' : 'title';
    const targetId = generalId && GENERAL_MAP[generalId] ? generalId : this.p1Id;
    this.skinPreviewGeneralId = targetId;
    this.skinPreviewIdx = this.getSelectedSkin(targetId);
    this.weaponPreviewIdx = this.getSelectedWeaponSkin(targetId);
    this.skinPreviewTab = tab === 'weapon' ? 'weapon' : 'armor';
    this.skinPreviewView = 'bust';
    this.skinPreviewPose = 'idle';
    this.skinPreviewPoseTime = 0;
    this.skinPreviewDir = 0;
    this.skinPreviewFacing = 1;
    this.skinPreviewBack = false;
    this.screen = 'skins';
    this.sfx.click();
  }

  setSkinPreviewView(view) {
    this.skinPreviewView = view === 'full' ? 'full' : 'bust';
    this.skinPreviewPoseTime = 0;
    this.sfx.click();
  }

  closeSkins() {
    this.screen = this.skinReturnScreen === 'select' ? 'select' : 'title';
    this.sfx.click();
  }

  setSkinPreviewGeneral(id) {
    if (!GENERAL_MAP[id]) return;
    this.skinPreviewGeneralId = id;
    this.skinPreviewIdx = this.getSelectedSkin(id);
    this.weaponPreviewIdx = this.getSelectedWeaponSkin(id);
    this.skinPreviewPose = 'idle';
    this.skinPreviewPoseTime = 0;
    this.sfx.click();
  }

  setSkinPreviewTab(tab) {
    this.skinPreviewTab = tab === 'weapon' ? 'weapon' : 'armor';
    this.skinPreviewPoseTime = 0;
    this.sfx.click();
  }

  setSkinPreviewSkin(idx) {
    this.skinPreviewIdx = Math.max(0, Math.min(3, idx));
    this.skinPreviewPoseTime = 0;
    this.sfx.click();
  }

  setWeaponPreviewSkin(idx) {
    this.weaponPreviewIdx = Math.max(0, Math.min(2, idx));
    this.skinPreviewPoseTime = 0;
    this.sfx.click();
  }

  setSkinPreviewPose(pose) {
    this.skinPreviewPose = pose;
    this.skinPreviewPoseTime = 0;
    if (pose === 'attack') this.sfx.whoosh(false);
    else this.sfx.click();
  }

  flipSkinPreviewFacing() {
    this.skinPreviewDir = ((this.skinPreviewDir || 0) + 1) % 4;
    this.skinPreviewFacing = (this.skinPreviewDir === 0 || this.skinPreviewDir === 1) ? 1 : -1;
    this.skinPreviewBack = (this.skinPreviewDir === 1 || this.skinPreviewDir === 3);
    this.sfx.click();
  }

  _refillTowerQueue() {
    const pool = GENERALS.filter((g) => g.id !== this.p1Id).map((g) => g.id);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.towerQueue = pool;
  }

  _getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  isTowerClearedToday() {
    return !!this.towerLastClearDate && this.towerLastClearDate === this._getTodayKey();
  }

  isGauntletClearedToday() {
    return !!this.gauntletLastClearDate && this.gauntletLastClearDate === this._getTodayKey();
  }

  getDailyGeneral(excludeId = this.p1Id) {
    const key = this._getTodayKey();
    const parts = key.split('-').map(Number);
    const dayNum = Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
    let idx = ((dayNum % GENERALS.length) + GENERALS.length) % GENERALS.length;
    if (GENERALS[idx].id === excludeId) {
      idx = (idx + 1) % GENERALS.length;
    }
    return GENERALS[idx];
  }

  createSoldierForGeneral(leader) {
    const base = leader || GENERALS[0];
    const p = base.palette || {};
    return {
      id: 'soldier',
      isSoldier: true,
      leaderId: base.id,
      leaderName: base.name,
      name: `${base.name}亲兵`,
      courtesy: `${base.name}部 · 先锋甲士`,
      title: `${base.name}部 · 先锋甲士`,
      titleSeal: '兵',
      era: base.era,
      weaponName: '铁枪圆盾',
      weaponType: 'spear',
      weapon: '铁枪圆盾',
      quote: `奉${base.name}将军令，挡我者退！`,
      stats: {
        maxHp: 185,
        speed: 275,
        attackSpeed: 0.82,
        jumpVel: 540,
        power: 0.55,
        defense: 1.15,
        reach: 0.90,
        weight: 0.90,
      },
      palette: {
        primary: p.primary || '#55606A',
        secondary: '#3A3E44',
        accent: p.accent || p.glow || '#C8A862',
        glow: p.glow || '#E6C272',
        skin: '#DFB792',
        ink: p.ink || '#1B1714',
        weapon: '#CFD8DF',
        cape: p.primary || '#6B5240',
        armor: '#59626B',
        trim: '#B8A88A',
        plume: p.primary || '#6B5240',
      },
      skills: {
        s1: { name: '扎枪', short: '扎枪', cd: 99, rageGain: 0, color: p.glow || '#C8A862' },
        s2: { name: '盾击', short: '盾击', cd: 99, rageGain: 0, color: p.accent || '#B8A88A' },
        ult: { name: '军阵', short: '军阵', quote: `奉${base.name}将军令！`, rageCost: 100, color: p.glow || '#C8A862' },
      },
      combos: [
        { dmg: 38, startup: 0.14, active: 0.11, recovery: 0.24, range: 112, knockX: 115, knockY: 0, hitstun: 0.22, hitstop: 0.04, arc: 'thrust' },
        { dmg: 44, startup: 0.16, active: 0.12, recovery: 0.28, range: 118, knockX: 145, knockY: 0, hitstun: 0.24, hitstop: 0.05, arc: 'high' },
        { dmg: 58, startup: 0.20, active: 0.13, recovery: 0.34, range: 124, knockX: 240, knockY: -120, hitstun: 0.32, hitstop: 0.06, arc: 'thrust', heavy: true },
      ],
    };
  }

  startTower() {
    if (this.isTowerClearedToday()) {
      this.sfx.click();
      return false;
    }
    this.mode = 'tower';
    this.towerFloor = 1;
    this.towerWins = 0;
    this.towerCleared = false;
    this.lastUnlockedSkin = null;
    if (this.p1Random) {
      this.p1Id = GENERALS[Math.floor(Math.random() * GENERALS.length)].id;
    }
    this.dailyBossId = this.getDailyGeneral(this.p1Id).id;
    this.p2Id = this.dailyBossId;
    this.startMatch();
    return true;
  }

  nextTowerFloor() {
    if (this.towerCleared || this.towerWins >= 2 || this.isTowerClearedToday()) return false;
    this.mode = 'tower';
    this.towerFloor = 2;
    this.lastUnlockedSkin = null;
    this.p2Id = this.dailyBossId || this.getDailyGeneral(this.p1Id).id;
    this.startMatch();
    return true;
  }

  setMode(mode) {
    if (mode === 'tower' && this.isTowerClearedToday()) {
      this.sfx.click();
      return;
    }
    if (mode === 'gauntlet' && this.isGauntletClearedToday()) {
      this.sfx.click();
      return;
    }
    this.mode = (mode === 'pvp' || mode === 'tower' || mode === 'gauntlet') ? mode : 'ai';
    this.sfx.click();
  }

  openSelect() {
    if (this.mode === 'tower' && this.isTowerClearedToday()) {
      this.mode = 'ai';
    }
    if (this.mode === 'gauntlet' && this.isGauntletClearedToday()) {
      this.mode = 'ai';
    }
    this.screen = 'select';
    this.selectTarget = 0;
    this.sfx.click();
  }

  getTowerProfile(floor = this.towerFloor) {
    if (floor <= 1) {
      return { diff: 0, hpMult: 1.0, powerMult: 1.0, defMult: 1.0, label: '先锋亲兵 · 简单', isSoldier: true };
    }
    return { diff: 3, hpMult: 1.38, powerMult: 1.28, defMult: 0.88, label: '每日名将 · 极难', isSoldier: false };
  }

  getGauntletProfile(floor = this.gauntletFloor) {
    const table = [
      { diff: 1, pct: 50, hpMult: 0.80, powerMult: 0.68, defMult: 1.18, roundsToWin: 1, skinIdx: 0, label: '第1关(50%实力) · 一局定胜', quote: '这一战我只用50%的实力迎接你的挑战，希望你能顺利去往下一层！' },
      { diff: 1, pct: 60, hpMult: 0.96, powerMult: 0.82, defMult: 1.08, roundsToWin: 1, skinIdx: 1, label: '第2关(60%实力) · 一局定胜', quote: '能踏上第二重不错，这一场我使出60%的实力，看看你的成色！' },
      { diff: 2, pct: 70, hpMult: 1.12, powerMult: 0.95, defMult: 0.98, roundsToWin: 1, skinIdx: 1, label: '第3关(70%实力) · 一局定胜', quote: '已过半途？我将拿出70%的本事迎战，可不会再留余地了！' },
      { diff: 2, pct: 80, hpMult: 1.28, powerMult: 1.09, defMult: 0.90, roundsToWin: 1, skinIdx: 2, label: '第4关(80%实力) · 一局定胜', quote: '第四重守关，80%战力全开！能接住这一关再谈无双！' },
      { diff: 3, pct: 90, hpMult: 1.44, powerMult: 1.22, defMult: 0.84, roundsToWin: 2, skinIdx: 2, label: '第5关(90%实力) · 三局两胜', quote: '三局两胜，我以90%的真功夫奉陪到底，休想轻易过关！' },
      { diff: 3, pct: 100, hpMult: 1.60, powerMult: 1.36, defMult: 0.78, roundsToWin: 2, skinIdx: 3, label: '终极关(100%实力) · 三局两胜', quote: '绝境之巅，100%全力以赴！胜过我，这身终极神装便归你！' },
    ];
    return table[Math.max(0, Math.min(5, floor - 1))];
  }

  startGauntlet() {
    if (this.isGauntletClearedToday()) {
      this.sfx.click();
      return false;
    }
    this.mode = 'gauntlet';
    this.gauntletFloor = 1;
    this.gauntletReviveUsed = false;
    this.gauntletCleared = false;
    this.lastUnlockedSkin = null;
    if (this.p1Random) {
      this.p1Id = GENERALS[Math.floor(Math.random() * GENERALS.length)].id;
    }
    const pool = GENERALS.filter((g) => g.id !== this.p1Id).map((g) => g.id);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.gauntletQueue = pool.slice(0, 6);
    this.startMatch();
    return true;
  }

  nextGauntletFloor() {
    if (this.mode !== 'gauntlet') return;
    this.gauntletFloor = Math.min(6, this.gauntletFloor + 1);
    this.lastUnlockedSkin = null;
    this.startMatch();
  }

  reviveGauntletWithAd() {
    if (this.mode !== 'gauntlet' || this.gauntletReviveUsed) return;
    const grantRevive = () => {
      this.gauntletReviveUsed = true;
      this.adOverlay = null;
      this.startMatch();
    };
    showRewardedAd(grantRevive, () => {
      this.adOverlay = {
        active: true,
        timer: 4.5,
        maxTimer: 4.5,
        onComplete: grantRevive,
      };
    });
  }

  _saveViralState() {
    saveLocal('mingjiang_viral_v1', {
      provinceId: this.viralProvinceId,
      myScore: this.viralMyScore,
      todayDate: this._getTodayKey(),
      todayFloor: this.viralFloor,
      todayClears: this.viralTodayClears,
      bestCombo: this.viralBestCombo,
      controlScheme: this.controlScheme,
    });
  }

  getViralProfile(floor = this.viralFloor) {
    return VIRAL_STAGES_PROFILE[Math.max(0, Math.min(2, (floor || 1) - 1))] || VIRAL_STAGES_PROFILE[0];
  }

  getViralBoard() {
    const key = this._getTodayKey();
    const parts = key.split('-').map(Number);
    const seed = parts[0] * 31 + parts[1] * 13 + parts[2];
    return computeViralBoard(this.viralProvinceId, this.viralMyScore, seed);
  }

  showToast(text, color = '#FFE88E', dur = 2.6) {
    this.viralToast = { text, color, timer: dur, maxTimer: dur };
  }

  setProvince(id) {
    const found = VIRAL_PROVINCES.find((p) => p.id === id);
    if (!found) return;
    this.viralProvinceId = found.id;
    this.provinceModalOpen = false;
    this._saveViralState();
    this.sfx.click();
    this.showToast(`⚑ 已切换战区：代表【${found.name}】出战！`, '#FFE88E', 2.4);
  }

  toggleControlScheme() {
    this.controlScheme = this.controlScheme === 'onehand' ? 'classic' : 'onehand';
    this._saveViralState();
    this.sfx.click();
    this.showToast(
      this.controlScheme === 'onehand'
        ? '⚡ 已切至「一指破阵」极简爽战模式'
        : '🎮 已切至「经典手搓」全按键格斗模式',
      '#7CE8FF',
      2.2
    );
  }

  startViralRush(floorOverride = null) {
    this.mode = 'viral';
    if (floorOverride != null) {
      this.viralFloor = Math.max(1, Math.min(3, floorOverride));
    }
    this.provinceModalOpen = false;
    this.viralLastGain = 0;
    this.startMatch();
    return true;
  }

  nextViralFloor() {
    this.mode = 'viral';
    this.viralFloor = Math.min(3, (this.viralFloor || 1) + 1);
    this._saveViralState();
    this.viralLastGain = 0;
    this.startMatch();
    return true;
  }

  useTactic(tacticId) {
    if (this.screen !== 'battle' || this.phase !== 'fighting' || this.paused) return false;
    if (!this.tacticsUsed || this.tacticsUsed[tacticId]) return false;
    const p1 = this.fighters && this.fighters[0];
    if (!p1 || p1.hp <= 0) return false;
    this.tacticsUsed[tacticId] = true;
    if (this.sfx.tacticBell) this.sfx.tacticBell();
    else this.sfx.parry();
    vibrate('heavy');

    if (tacticId === 'heal') {
      const heal = Math.round(p1.maxHp * 0.38);
      p1.hp = Math.min(p1.maxHp, p1.hp + heal);
      this.spawnPetals(p1.x, p1.y - 80, '#58E89E', 18);
      this.spawnShockwave(p1.x, p1.y - 70, '#58E89E', 145);
      this.spawnCallout(p1.x, p1.y - 172, '🍵 华佗回春!', '#7CF0A8', 28);
    } else if (tacticId === 'rage') {
      p1.rage = p1.maxRage;
      this.spawnSparks(p1.x, p1.y - 80, '#FFE478', 24);
      this.spawnShockwave(p1.x, p1.y - 70, '#FF9A3C', 165);
      this.spawnCallout(p1.x, p1.y - 172, '🔥 借东风 · 满怒!', '#FFE478', 28);
    } else if (tacticId === 'shield') {
      p1.shieldBuffTimer = 5.0;
      p1.superArmor = true;
      this.spawnShockwave(p1.x, p1.y - 70, '#64D4FF', 155);
      this.spawnCallout(p1.x, p1.y - 172, '🛡 金刚霸体 5秒!', '#7CE8FF', 28);
    }
    return true;
  }

  copyShareBoast() {
    const p1 = this.fighters[0];
    const p2 = this.fighters[1];
    const r = this.matchReport || { maxCombo: 0, parries: 0, beatPct: 88.8, perfectFlashes: 0 };
    const prov = VIRAL_PROVINCES.find((p) => p.id === this.viralProvinceId) || VIRAL_PROVINCES[0];
    const won = !!(this.matchWinner && this.matchWinner.slot === 0);
    const enemyHpPct = p2 && p2.maxHp > 0 ? Math.max(1, Math.round((p2.hp / p2.maxHp) * 100)) : 0;
    const text = buildViralShareText({
      provinceName: prov.name,
      heroName: p1 ? p1.data.name : '关羽',
      enemyName: p2 ? p2.data.name : '秦琼',
      won,
      floor: this.mode === 'viral' ? this.viralFloor : 2,
      maxCombo: r.maxCombo || 0,
      parries: r.parries || 0,
      beatPct: r.beatPct || 88.8,
      enemyHpPct,
      perfectFlashes: r.perfectFlashes || 0,
    });
    this.sfx.click();
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      } else if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch (_) {}
    this.showToast('✅ 微信群战书已复制！快发群里炫耀约战！', '#88FFA8', 3.2);
    return text;
  }

  startMatch() {
    if ((this.mode === 'tower' && this.isTowerClearedToday()) || (this.mode === 'gauntlet' && this.isGauntletClearedToday())) {
      this.mode = 'ai';
      this.sfx.click();
      return;
    }
    this.tacticsUsed = { heal: false, rage: false, shield: false };
    this.viralLastGain = 0;
    // Resolve random stage / P1 / P2 selections on match launch
    if (this.stageRandom) {
      const randStage = STAGES[Math.floor(Math.random() * STAGES.length)];
      this.stageId = randStage.id;
      this._seedAmbient();
    }
    // 每日挑战与绝境爬塔已在开赛第1关锁定出战名将，避免中途换将导致送错终极皮肤或撞车
    if (this.p1Random && this.mode !== 'tower' && this.mode !== 'gauntlet' && this.mode !== 'viral') {
      const randP1 = GENERALS[Math.floor(Math.random() * GENERALS.length)];
      this.p1Id = randP1.id;
    }
    let g1 = this.getGeneralWithSkin(this.p1Id);
    let p2Id = this.p2Id;
    if (this.mode === 'viral') {
      const daily = this.getDailyGeneral(g1.id);
      const pool = GENERALS.filter((g) => g.id !== g1.id && g.id !== daily.id);
      if (this.viralFloor === 1) {
        p2Id = (pool[0] || daily).id;
      } else if (this.viralFloor === 2) {
        p2Id = daily.id;
      } else {
        p2Id = (pool[pool.length - 1] || daily).id;
      }
      this.p2Id = p2Id;
    } else if (this.mode === 'tower') {
      const boss = this.getDailyGeneral(g1.id);
      this.dailyBossId = boss.id;
      p2Id = boss.id;
      this.p2Id = p2Id;
    } else if (this.mode === 'gauntlet') {
      if (!this.gauntletQueue || this.gauntletQueue.length < 6) {
        const pool = GENERALS.filter((g) => g.id !== g1.id).map((g) => g.id);
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        this.gauntletQueue = pool.slice(0, 6);
      }
      p2Id = this.gauntletQueue[(this.gauntletFloor - 1) % this.gauntletQueue.length] || GENERALS[0].id;
      this.p2Id = p2Id;
    } else if (this.p2Random) {
      const pool = GENERALS.filter((g) => g.id !== g1.id);
      const randP2 = pool[Math.floor(Math.random() * pool.length)] || GENERALS[0];
      p2Id = randP2.id;
      this.p2Id = p2Id;
    } else if (this.mode === 'ai' && p2Id === g1.id) {
      const alt = GENERALS.find((g) => g.id !== g1.id) || GENERALS[0];
      p2Id = alt.id;
      this.p2Id = p2Id;
    }
    const bossBase = GENERAL_MAP[p2Id] || GENERALS[0];
    const viralProf = this.mode === 'viral' ? this.getViralProfile(this.viralFloor) : null;
    const gauntletProf = this.mode === 'gauntlet' ? this.getGauntletProfile(this.gauntletFloor) : null;
    let g2 = this.mode === 'viral'
      ? (this.viralFloor === 1 ? this.createSoldierForGeneral(bossBase) : applyGeneralSkin(bossBase, viralProf.skinIdx))
      : this.mode === 'tower'
        ? (this.towerFloor === 1 ? this.createSoldierForGeneral(bossBase) : applyGeneralSkin(bossBase, 1))
        : gauntletProf
          ? applyGeneralSkin(bossBase, gauntletProf.skinIdx)
          : bossBase;

    const towerProf = this.mode === 'viral' ? viralProf : this.mode === 'tower' ? this.getTowerProfile(this.towerFloor) : gauntletProf;
    if (towerProf) {
      g2 = {
        ...g2,
        stats: {
          ...g2.stats,
          maxHp: Math.round(g2.stats.maxHp * towerProf.hpMult),
          power: +(g2.stats.power * towerProf.powerMult).toFixed(2),
          defense: +(Math.max(0.62, (g2.stats.defense ?? 1) * towerProf.defMult)).toFixed(2),
        },
      };
    }

    // Apply historical home-stage bonus (+10% atk, +8% hp, +6% spd, +15 rage) & weak-stage debuff (-8% atk, +8% dmg taken, -6% spd, -10 rage)
    g1 = applyStageAffinity(g1, this.stageId);
    g2 = applyStageAffinity(g2, this.stageId);

    // Pick 2 non-participating historical generals as cheering sideline spectators!
    const guestPool = GENERALS.filter((g) => g.id !== g1.id && g.id !== p2Id);
    for (let i = guestPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [guestPool[i], guestPool[j]] = [guestPool[j], guestPool[i]];
    }
    this.spectators = guestPool.slice(0, 2);

    // Check same-dynasty sideline assist (同朝援阵: 攻+8%, 血+6%, 怒+15)
    const applyDynastyAssist = (gen, guest) => {
      const dyn = isSameDynasty(gen, guest);
      if (!dyn) return { gen, assist: null };
      const assist = {
        dynastyKey: dyn.key,
        dynastyLabel: dyn.label,
        guestName: guest.name,
        detail: '攻+8% 血+6% 怒+15',
      };
      return {
        gen: {
          ...gen,
          dynastyAssist: assist,
          stats: {
            ...gen.stats,
            maxHp: Math.round(gen.stats.maxHp * 1.06),
            power: +(gen.stats.power * 1.08).toFixed(3),
          },
          startRageBonus: (gen.startRageBonus || 0) + 15,
        },
        assist,
      };
    };

    const res1 = applyDynastyAssist(g1, this.spectators[0]);
    const res2 = applyDynastyAssist(g2, this.spectators[1]);
    g1 = res1.gen;
    g2 = res2.gen;
    this.spectatorAssists = [res1.assist, res2.assist];

    this.fighters = [
      createFighter(g1, 0, 360, 1),
      createFighter(g2, 1, 920, -1),
    ];
    this.bot.difficulty = towerProf ? towerProf.diff : this.difficulty;
    this.bot.reset();
    this.round = 1;
    this.matchElapsed = 0;
    this.weatherShiftCount = 0;
    this.matchWinner = null;
    this.paused = false;
    this.victoryTier = null;
    this.koSlowmo = 0;
    this.koFlash = null;
    this.matchStats = [
      { maxCombo: 0, blocks: 0, parries: 0, guardBreaks: 0, synergyHits: 0, totalDamage: 0, perfectFlashes: 0 },
      { maxCombo: 0, blocks: 0, parries: 0, guardBreaks: 0, synergyHits: 0, totalDamage: 0, perfectFlashes: 0 },
    ];
    this.matchReport = null;
    this.screen = 'battle';
    this._startRound();
  }

  openLobby() {
    this.mode = 'online';
    this.screen = 'lobby';
    this.sfx.click();
  }

  skipEntrance() {
    if (this.phase !== 'entrance') return;
    this.fighters[0].x = this.isPortraitMode ? 520 : 360;
    this.fighters[1].x = this.isPortraitMode ? 760 : 920;
    this.fighters[0].state = 'idle';
    this.fighters[1].state = 'idle';
    this.cineCam = null;
    this._resetPortraitCam = true;
    this.entranceAct = 'done';
    this.phase = 'intro';
    this.phaseTimer = 0.72;
    this.bannerText = '决胜负！';
    this.bannerSub = `${this.fighters[0].data.name}  对决  ${this.fighters[1].data.name}`;
    this.bannerColor = '#D93B2B';
    this.sfx.drumStart();
  }

  skipRoundEnd() {
    if (this.phase !== 'roundEnd') return;
    this.phaseTimer = 0;
  }

  _startRound() {
    const isEntrance = this.round === 1;
    // 竖屏可视区中心 640、单屏宽约 470（安全可见区间 [450, 830]），确保入场第 1 帧起双方完整立于屏内绝不出界！
    const p1Start = this.isPortraitMode ? 520 : 360;
    const p2Start = this.isPortraitMode ? 760 : 920;
    const p1Init = isEntrance ? (this.isPortraitMode ? 475 : 260) : p1Start;
    const p2Init = isEntrance ? (this.isPortraitMode ? 805 : 1020) : p2Start;
    resetFighterForRound(this.fighters[0], p1Init, 1);
    resetFighterForRound(this.fighters[1], p2Init, -1);
    this._resetPortraitCam = true;
    const startWeather = clampWeatherForStage(this.stage, this.weatherId);
    this.weather = startWeather;
    this.weatherShiftTimer = 15 + Math.random() * 7;
    this.weatherBanner = null;
    this.lightningAlpha = 0;
    this.fighters.forEach((f) => {
      f.weatherAffinity = getWeatherAffinity(f.data, startWeather);
      f.shieldBuffTimer = 0;
    });
    this._seedAmbient();
    this.timer = WORLD.roundTime;
    this.projectiles = [];
    this.shockwaves = [];
    this.fissures = [];
    this.callouts = [];
    this.particles = [];
    this.cutIn = null;
    this.ultDomain = null;
    this.blockPrompt = null;
    this.clashFlash = null;
    this.koSlowmo = 0;
    this.koFlash = null;
    this.zoom = 1;
    this.zoomTarget = 1;
    this.zoomTime = 0;
    this.cineCam = null;
    this.hitstop = 0;
    this.stageImpact = 0.35;
    this.crowdExcite = [0.9, 0.9];
    this.roundEndElapsed = 0;
    this.roundEndReturn = null;

    if (isEntrance) {
      this.phase = 'entrance';
      if (this.mode === 'viral') {
        // 全民破阵爆款快节奏：直切 1.75 秒超燃亮兵 + 墨锋眼神「决」字砸落，瞬间开砍拒绝拖沓！
        const vp = this.getViralProfile(this.viralFloor);
        this.introElapsed = 2.35;
        this.entranceAct = 'pose';
        this.phaseTimer = 1.75;
        this.fighters[0].x = p1Start;
        this.fighters[1].x = p2Start;
        this.fighters[0].state = 'entrancePose';
        this.fighters[1].state = 'entrancePose';
        this.fighters[0].stateTime = 0;
        this.fighters[1].stateTime = 0;
        this.introDialogue = null;
        this.bannerText = '';
        this.bannerSub = `${vp.title} · ${vp.badge}`;
      } else {
        this.introElapsed = 0;
        this.entranceAct = 'establishing';
        this.phaseTimer = 5.85;
        this.introDialogue = getIntroDialogue(this.fighters[0].id, this.fighters[1].id);
        this.fighters[0].state = 'idle';
        this.fighters[1].state = 'idle';
        this.bannerText = '';
        if (this.mode === 'tower') {
          const boss = this.getDailyGeneral(this.p1Id);
          this.bannerSub = this.towerFloor === 1
            ? `第 1 / 2 关 · ${boss.name}麾下先锋亲兵`
            : `第 2 / 2 关 · 今日名将 ${boss.name}（极难）`;
        } else if (this.mode === 'gauntlet') {
          const gp = this.getGauntletProfile(this.gauntletFloor);
          this.bannerSub = `绝境爬塔 ${this.gauntletFloor}/6 关 · ${gp.label}`;
          if (this.introDialogue && gp.quote) {
            this.introDialogue = [this.introDialogue[0], gp.quote];
          }
        } else {
          this.bannerSub = `${this.fighters[0].data.name}  对决  ${this.fighters[1].data.name}`;
        }
      }
    } else {
      this.phase = 'intro';
      this.phaseTimer = 1.45;
      this.entranceAct = 'done';
      this.introDialogue = null;
      this.bannerText = `第${this.round === 1 ? '一' : this.round === 2 ? '二' : '三'}局`;
      this.bannerSub = '严阵以待';
    }
    this.bannerColor = '#D4A544';
    this.sfx.drumStart();
    vibrate('medium');
  }

  shake(mag, dur) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, dur);
    this.stageImpact = Math.min(1, Math.max(this.stageImpact, mag / 12));
  }

  zoomPulse(target = 1.08, dur = 0.25, x = WORLD.width * 0.5, y = WORLD.height * 0.5) {
    this.zoomTarget = Math.max(this.zoomTarget, target);
    this.zoomTime = Math.max(this.zoomTime, dur);
    this.zoomX = x;
    this.zoomY = y;
  }

  triggerCutIn(fighter) {
    this.cutIn = { fighter, timer: 0.85, maxTimer: 0.85 };
    this.ultDomain = { color: fighter.data.palette.glow, timer: 1.55, maxTimer: 1.55, ownerSlot: fighter.slot };
    this.hitstop = Math.max(this.hitstop, 0.38);
    this.flashAlpha = 0.52;
    this.shake(15, 0.38);
    this.crowdExcite[fighter.slot] = 1.0;
    this.stageImpact = 1.0;
    this.zoomPulse(1.12, 0.65, fighter.x, fighter.y - 80);
    vibrate('heavy');
  }

  spawnInkBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 340;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 3 + Math.random() * 7,
        color: i % 3 === 0 ? '#1A1715' : color,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
        gravity: 560,
      });
    }
  }

  spawnPetals(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 260;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 40,
        y: y + (Math.random() - 0.5) * 40,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        size: 4 + Math.random() * 5,
        color: i % 2 === 0 ? color : '#FFF2D6',
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        gravity: 160,
        petal: true,
        rot: Math.random() * Math.PI * 2,
      });
    }
  }

  spawnFissure(x, width = 200, color = '#E07A3C') {
    const segs = [];
    const n = 7;
    for (let i = 0; i <= n; i++) {
      segs.push({
        dx: -width * 0.5 + (width * i) / n,
        dy: i === 0 || i === n ? 0 : (Math.random() - 0.3) * 26,
      });
    }
    this.fissures.push({
      x,
      y: WORLD.groundY + 4,
      segs,
      color,
      life: 1.8,
      maxLife: 1.8,
    });
  }

  spawnSparks(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 180 + Math.random() * 420;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 2 + Math.random() * 3.5,
        color,
        life: 0.16 + Math.random() * 0.22,
        maxLife: 0.38,
        gravity: 160,
      });
    }
  }

  spawnDust(x, y, count = 6, dir = 0) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y - Math.random() * 8,
        vx: dir * (40 + Math.random() * 90) + (Math.random() - 0.5) * 70,
        vy: -30 - Math.random() * 65,
        size: 6 + Math.random() * 10,
        color: 'rgba(182, 160, 128, 0.55)',
        life: 0.3 + Math.random() * 0.25,
        maxLife: 0.55,
        gravity: -40,
      });
    }
  }

  spawnShockwave(x, y, color, maxRadius = 150) {
    this.shockwaves.push({
      x,
      y,
      color,
      radius: 18,
      maxRadius,
      life: 0.38,
      maxLife: 0.38,
    });
  }

  spawnProjectile(p) {
    this.projectiles.push({
      ...p,
      hitSet: new Set(),
      maxLife: p.life,
    });
  }

  spawnCallout(x, y, text, color = '#E8C563', size = 22) {
    if (!text) return;
    while (this.callouts.length >= 2) this.callouts.shift();
    let ox = x;
    let oy = y;
    for (const c of this.callouts) {
      if (Math.abs(c.x - ox) < 72 && Math.abs(c.y - oy) < 40) {
        oy -= 34;
      }
    }
    this.callouts.push({
      x: ox,
      y: oy,
      text,
      color,
      size,
      vy: -64,
      life: 0.62,
      maxLife: 0.62,
    });
  }

  tryHit(attacker, defender, box, opts) {
    if (this.phase !== 'fighting') return false;
    if (defender.state === 'knockdown') return false;

    const hurt = getHurtbox(defender);
    if (!rectOverlap(box, hurt)) return false;

    const isUltStrike = !!(opts.isUlt || attacker.state === 'ult');
    const ultSyn = isUltStrike ? attacker.ultSynergyType : null;
    const isSureHit = ultSyn === 'stunSureHit' || !!opts.sureHit;

    // Dash Evasion reward! (Skipped when Ult triggers Sure-Hit synergy, e.g. Xiang Yu stun -> Ult!)
    if (defender.invuln > 0 && !isSureHit) {
      if ((defender.state === 'dash' || defender.state === 'skill1') && defender.evadeCooldown <= 0) {
        defender.evadeCooldown = 0.45;
        defender.rage = Math.min(defender.maxRage, defender.rage + 10);
        this.sfx.evade();
        this.spawnShockwave(defender.x, defender.y - 70, '#E8DCBC', 85);
        this.spawnCallout(defender.x, defender.y - 155, '闪避', '#EAF5FF', 22);
      }
      return false;
    }

    const hitX = (Math.max(box.x, hurt.x) + Math.min(box.x + box.w, hurt.x + hurt.w)) * 0.5;
    const hitY = (Math.max(box.y, hurt.y) + Math.min(box.y + box.h, hurt.y + hurt.h)) * 0.5;
    const pushDir = defender.x >= attacker.x ? 1 : -1;

    // Check Guard / Perfect Parry -> bypassed if breakGuard or Ult Synergy!
    const effectiveBreakGuard = !!opts.breakGuard || ultSyn === 'armorBreak' || isSureHit;
    const isBlocking = defender.state === 'block' && !effectiveBreakGuard;
    const defStat = this.matchStats && this.matchStats[defender.slot];
    const atkStat = this.matchStats && this.matchStats[attacker.slot];
    if (isBlocking && defender.parryWindow > 0) {
      if (defStat) {
        defStat.blocks += 1;
        defStat.parries += 1;
      }
      this.sfx.parry();
      this.hitstop = Math.max(this.hitstop, 0.11);
      this.shake(8, 0.18);
      this.zoomPulse(1.07, 0.24, hitX, hitY);
      defender.rage = Math.min(defender.maxRage, defender.rage + 20);
      defender.counterReady = 1.25; // generous deflect window: press Attack to clash & push apart!
      this.blockPrompt = { slot: defender.slot, timer: 1.25, maxTimer: 1.25, perfect: true };
      defender.flashTimer = 0.18;
      attacker.vx = -pushDir * 190;
      this.spawnSparks(hitX, hitY, '#FFF2A6', 22);
      this.spawnShockwave(hitX, hitY, '#FFE484', 120);
      this.spawnCallout(hitX, hitY - 46, '完美格挡', '#FFE484', 26);
      vibrate('medium');
      return true;
    }

    // Historical armor defense mitigation + 3-way archetype counter + weather affinity + 6-type Ultimate Synergy boosts + 爆款金刚盾/连击增伤
    const defMod = (defender.data.stats.defense ?? 1.0) * (defender.weatherAffinity ? defender.weatherAffinity.defMult : 1.0);
    const shieldMod = defender.shieldBuffTimer > 0 ? 0.40 : 1.0;
    const atkWeatherMod = attacker.weatherAffinity ? attacker.weatherAffinity.atkMult : 1.0;
    const counter = getCounterRelation(attacker.data, defender.data);
    const ultMod = opts.isUlt ? 1.45 : 1.0;
    const armorBreakBonus = defender.armorBreakTimer > 0 ? 1.15 : 1.0;
    const nextComboTier = getViralComboTier((attacker.comboCounter || 0) + 1);
    const viralComboMod = (this.mode === 'viral' && attacker.slot === 0 && nextComboTier) ? nextComboTier.dmgBonus : 1.0;
    const synergyMod = ultSyn === 'bleedBurst' ? 1.38
      : (ultSyn === 'stunSureHit' || ultSyn === 'armorBreak') ? 1.35
      : ultSyn === 'windShadow' ? 1.32
      : ultSyn === 'rageSteal' ? 1.30
      : ultSyn === 'lifeDrain' ? 1.28
      : 1.0;
    const totalMod = defMod * shieldMod * counter.mult * ultMod * atkWeatherMod * armorBreakBonus * synergyMod * viralComboMod;

    if (isBlocking) {
      if (defStat) defStat.blocks += 1;
      const reduced = Math.max(1, Math.round(opts.dmg * 0.20 * totalMod));
      defender.hp = Math.max(1, defender.hp - reduced);
      defender.rage = Math.min(defender.maxRage, defender.rage + 10);
      defender.counterReady = 0.95; // normal block also opens a quick deflect window!
      this.blockPrompt = { slot: defender.slot, timer: 0.95, maxTimer: 0.95, perfect: false };
      defender.vx = pushDir * (opts.knockX * 0.35);
      attacker.rage = Math.min(attacker.maxRage, attacker.rage + (opts.rageGain ?? 5) * 0.5);
      this.sfx.block();
      this.hitstop = Math.max(this.hitstop, 0.045);
      this.spawnSparks(hitX, hitY, '#F2C97D', 10);
      this.spawnShockwave(hitX, hitY, '#A7C5DC', 68);
      return true;
    }

    // Clean hit (or Guard Break / Counter Hit)
    const wasGuardBroken = defender.state === 'block' && effectiveBreakGuard;
    const dmg = Math.max(1, Math.round(opts.dmg * totalMod));
    defender.hp = Math.max(0, defender.hp - dmg);
    defender.flashTimer = 0.14;
    attacker.comboCounter += 1;
    attacker.comboDecay = this.controlScheme === 'onehand' ? 2.65 : 2.2;
    if (atkStat) {
      atkStat.totalDamage += dmg;
      if (attacker.comboCounter > atkStat.maxCombo) atkStat.maxCombo = attacker.comboCounter;
      if (wasGuardBroken) atkStat.guardBreaks += 1;
      if (ultSyn) atkStat.synergyHits += 1;
    }
    if (attacker.slot === 0 && attacker.comboCounter > this.viralBestCombo) {
      this.viralBestCombo = attacker.comboCounter;
    }

    attacker.rage = Math.min(attacker.maxRage, attacker.rage + (opts.rageGain ?? 7));
    defender.rage = Math.min(defender.maxRage, defender.rage + Math.min(14, dmg * 0.08));

    // 6-Type Small Skill -> Ultimate Synergy Link (精简为2字状态短词)
    if (!isUltStrike && (attacker.state === 'skill1' || attacker.state === 'skill2' || opts.isSkill)) {
      const syn = attacker.data.synergyType || 'armorBreak';
      attacker.ultLinkTimer = 6.0;
      if (syn === 'stunSureHit') {
        if (defender.stunMarkTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, '震慑', '#FFE484', 22);
        defender.stunMarkTimer = 6.0;
      } else if (syn === 'armorBreak') {
        if (defender.armorBreakTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, '破甲', '#FF9E64', 22);
        defender.armorBreakTimer = 6.0;
      } else if (syn === 'rageSteal') {
        const stolen = Math.min(defender.rage, 18);
        defender.rage = Math.max(0, defender.rage - 18);
        attacker.rage = Math.min(attacker.maxRage, attacker.rage + Math.max(6, Math.round(stolen * 0.6)));
        if (defender.rageMarkTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, '夺怒', '#7CE8FF', 22);
        defender.rageMarkTimer = 6.0;
      } else if (syn === 'lifeDrain') {
        if (defender.bloodMarkTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, '血契', '#7CF096', 22);
        defender.bloodMarkTimer = 6.0;
      } else if (syn === 'windShadow') {
        if (attacker.windTimer <= 0) this.spawnCallout(attacker.x, attacker.y - 165, '疾风', '#D8A6FF', 22);
        attacker.windTimer = 6.0;
        attacker.cd.dash = 0;
      } else if (syn === 'bleedBurst') {
        if (defender.bleedTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, '裂伤', '#FF6B78', 22);
        defender.bleedTimer = 6.0;
      }
    }

    if (wasGuardBroken) {
      this.sfx.guardBreak();
      this.shake(13, 0.26);
      this.zoomPulse(1.07, 0.24, hitX, hitY);
      this.spawnShockwave(hitX, hitY, '#FF7058', 135);
      this.spawnSparks(hitX, hitY, '#FF9B70', 20);
      vibrate('heavy');
    } else if (opts.isCounter) {
      this.sfx.counterSlash();
      this.shake(14, 0.28);
      this.zoomPulse(1.09, 0.26, hitX, hitY);
      this.spawnShockwave(hitX, hitY, '#FFE484', 165);
      this.spawnInkBurst(hitX, hitY, '#FFE484', 22);
      this.spawnSparks(hitX, hitY, '#FFFFFF', 18);
      vibrate('heavy');
    } else if (opts.heavy) {
      this.sfx.hitHeavy();
      this.shake(11, 0.20);
      if (opts.isUlt) this.zoomPulse(1.06, 0.22, hitX, hitY);
      this.spawnInkBurst(hitX, hitY, attacker.data.palette.glow, 18);
      this.spawnSparks(hitX, hitY, '#FCE39C', 14);
      vibrate('heavy');
    } else {
      this.sfx.hitLight();
      this.shake(5, 0.10);
      this.spawnInkBurst(hitX, hitY, attacker.data.palette.glow, 8);
      this.spawnSparks(hitX, hitY, '#FCE39C', 7);
      vibrate('light');
    }

    // 爆款多巴胺正反馈：《跳一跳》式五声音阶递增编钟连击爽音！
    if (attacker.slot === 0 && attacker.comboCounter >= 2 && this.sfx.comboChime) {
      this.sfx.comboChime(attacker.comboCounter);
    }

    this.hitstop = Math.max(this.hitstop, opts.hitstop ?? 0.05);

    // 仅在打出特殊效果（破防/弹反/克制）或高连招时显示极简提示，不再显示具体掉血数值
    const hitTier = getViralComboTier(attacker.comboCounter);
    if (wasGuardBroken) {
      this.spawnCallout(hitX, hitY - 40, '破防!', '#FF9060', 28);
    } else if (opts.isCounter) {
      this.spawnCallout(hitX, hitY - 40, '弹反!', '#FFE484', 28);
    } else if (hitTier && (attacker.comboCounter === hitTier.min)) {
      this.spawnCallout(hitX, hitY - 48, `${attacker.comboCounter}连 · ${hitTier.label}!`, hitTier.color, 27);
      if (attacker.comboCounter >= 8) {
        this.shake(10, 0.18);
        this.spawnShockwave(hitX, hitY, hitTier.color, 130);
      }
    } else if (counter.status === 'advantage' && (opts.heavy || opts.isUlt)) {
      this.spawnCallout(hitX, hitY - 40, '克制!', '#FFE084', 24);
    } else if (attacker.comboCounter >= 3 && (attacker.comboCounter === 3 || attacker.comboCounter === 5 || attacker.comboCounter >= 7)) {
      this.spawnCallout(hitX, hitY - 44, `${attacker.comboCounter}连击!`, '#FFE484', 24);
    }

    // Extra dazzling impact ring & directional streak burst on heavy/ult/counter hits
    if (opts.heavy || opts.isCounter || opts.isUlt) {
      this.spawnShockwave(hitX, hitY, opts.isCounter ? '#FFE484' : attacker.data.palette.glow, opts.isUlt ? 165 : 115);
    }

    // Lifesteal sustain (保留回血与花瓣特效，不再飘数字)
    if (opts.lifesteal && attacker.hp > 0 && attacker.hp < attacker.maxHp) {
      const heal = Math.max(1, Math.round(dmg * opts.lifesteal));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      this.spawnPetals(attacker.x, attacker.y - 80, '#74F0A8', 6);
    }

    // Apply knockback unless defender has super armor
    if (!defender.superArmor || defender.hp <= 0) {
      const weightMod = 1 / Math.max(0.2, defender.data.stats.weight || 1.0);
      const comboCount = attacker.comboCounter || 1;
      const forceKnockdown = !opts.isUlt && comboCount >= 6;
      defender.vx = pushDir * ((forceKnockdown ? Math.max(260, opts.knockX) : opts.knockX) * weightMod);
      if (opts.knockY < 0 || forceKnockdown) {
        defender.vy = (forceKnockdown ? Math.min(-250, opts.knockY || 0) : opts.knockY) * weightMod;
        defender.y = Math.min(defender.y, WORLD.groundY - 2);
      }
      if (defender.hp <= 0 || opts.knockY < -240 || forceKnockdown) {
        defender.state = 'knockdown';
        defender.stateTime = 0;
        defender.stateDur = defender.hp <= 0 ? 1.8 : 0.72;
        defender.superArmor = false;
        if (forceKnockdown && defender.hp > 0) {
          this.spawnCallout(defender.x, defender.y - 150, '倒地保护!', '#D8EEFF', 20);
        }
      } else {
        const stunScale = Math.max(0.55, 1 - Math.max(0, comboCount - 1) * 0.09);
        defender.state = 'hit';
        defender.stateTime = 0;
        defender.stateDur = (opts.hitstun ?? 0.24) * stunScale;
      }
    }

    if (defender.hp <= 0) {
      this._finishRound(attacker, false, !!opts.isUlt);
    }

    return true;
  }

  _buildMatchReport(winner, hpPct) {
    const p1Stat = (this.matchStats && this.matchStats[0]) || { maxCombo: 0, blocks: 0, parries: 0, guardBreaks: 0, synergyHits: 0, perfectFlashes: 0, totalDamage: 0 };
    const isP1Win = winner && winner.slot === 0;
    const p2 = this.fighters && this.fighters[1];
    const enemyRemainHpPct = (!isP1Win && p2 && p2.maxHp > 0) ? Math.max(1, Math.round((p2.hp / p2.maxHp) * 100)) : 0;
    const isNearMiss = !isP1Win && enemyRemainHpPct > 0 && enemyRemainHpPct <= 28;
    const elapsed = Math.max(1, this.matchElapsed || 1);
    const diffBonus = this.mode === 'gauntlet' ? 75 : (this.mode === 'tower' || this.mode === 'viral') ? 65 : (this.difficulty * 22);

    let score = isP1Win ? 510 : 155;
    if (isP1Win) score += Math.round(hpPct * 165);
    score += Math.min(145, p1Stat.maxCombo * 19);
    score += Math.min(135, p1Stat.blocks * 11 + p1Stat.parries * 30);
    score += Math.min(90, (p1Stat.perfectFlashes || 0) * 28);
    score += Math.min(85, p1Stat.guardBreaks * 16 + p1Stat.synergyHits * 20 + (isP1Win && elapsed <= 35 ? 25 : 0));
    score += isP1Win ? diffBonus : Math.round(diffBonus * 0.35);
    score = Math.max(80, Math.min(998, Math.round(score)));

    // 映射真实有层次感的全服超越百分比（15.2% ~ 99.6%）
    let beatPct;
    if (score >= 860) beatPct = 95.0 + Math.min(4.6, ((score - 860) / 138) * 4.6);
    else if (score >= 730) beatPct = 82.0 + ((score - 730) / 130) * 12.9;
    else if (score >= 600) beatPct = 66.0 + ((score - 600) / 130) * 15.9;
    else if (score >= 420) beatPct = 42.0 + ((score - 420) / 180) * 23.9;
    else beatPct = 15.2 + Math.max(0, (score - 80) / 340) * 26.5;
    beatPct = +Math.max(12.4, Math.min(99.6, beatPct)).toFixed(1);

    // 纯正古中国风战绩段位篆印（告别英文 SSS/A/B！）
    const rank = score >= 860
      ? { title: '无双', seal: '尊', color: '#FFE478', desc: '冠绝群雄 · 威震九州' }
      : score >= 730
        ? { title: '绝世', seal: '雄', color: '#FF9448', desc: '运筹如神 · 势不可挡' }
        : score >= 600
          ? { title: '骁勇', seal: '骁', color: '#7CE8D8', desc: '攻守兼备 · 名将风采' }
          : score >= 420
            ? { title: '精锐', seal: '锐', color: '#C8DCFF', desc: '沉稳应战 · 锋芒初露' }
            : { title: '历战', seal: '勇', color: '#D4BEA0', desc: '百战磨砺 · 再接再厉' };

    return {
      maxCombo: p1Stat.maxCombo,
      blocks: p1Stat.blocks,
      parries: p1Stat.parries,
      guardBreaks: p1Stat.guardBreaks,
      synergyHits: p1Stat.synergyHits,
      perfectFlashes: p1Stat.perfectFlashes || 0,
      hpPct: Math.max(0, Math.round(hpPct * 100)),
      enemyRemainHpPct,
      isNearMiss,
      elapsed,
      score,
      beatPct,
      rank,
    };
  }

  _finishRound(winner, byTimeout, byUlt = false) {
    if (this.phase !== 'fighting') return;
    const loser = winner === this.fighters[0] ? this.fighters[1] : this.fighters[0];
    winner.wins += 1;
    this.phase = 'roundEnd';
    this.phaseTimer = 2.45;
    winner.state = 'victory';
    winner.stateTime = 0;
    if (loser.state !== 'knockdown') {
      loser.state = 'defeat';
      loser.stateTime = 0;
    }

    const hpPct = winner.maxHp > 0 ? winner.hp / winner.maxHp : 0;
    const koTitle = byTimeout
      ? '鸣金收兵'
      : byUlt
        ? '绝杀破阵！'
        : hpPct < 0.15
          ? '绝境破阵！'
          : '破 阵！';
    const koSub = byTimeout ? `${winner.data.name} 占先胜出` : `${winner.data.name} 一击定乾坤`;

    // 拳皇98 风格慢动作烈闪 + 古风「破阵！」巨字终结爆发
    this.koSlowmo = byTimeout ? 0.35 : 0.78;
    this.koFlash = {
      timer: byTimeout ? 0.85 : 1.15,
      maxTimer: byTimeout ? 0.85 : 1.15,
      isUlt: !!byUlt,
      title: koTitle,
      sub: koSub,
      seal: byTimeout ? '止' : byUlt ? '绝' : '破',
      color: winner.slot === 0 ? '#FFE278' : '#FF7862',
    };
    this.bannerText = '';
    this.bannerSub = koSub;
    this.bannerColor = winner.slot === 0 ? '#D4A544' : '#C9443C';
    this.sfx.koGong();
    this.shake(byUlt ? 18 : 13, 0.42);
    this.flashAlpha = byUlt ? 0.56 : 0.38;
    this.hitstop = byTimeout ? 0.08 : 0.14;
    this.zoomPulse(byUlt ? 1.14 : 1.09, 0.65, loser.x, loser.y - 80);
    vibrate('heavy');

    const roundsNeeded = (this.mode === 'tower' || this.mode === 'viral')
      ? 1
      : this.mode === 'gauntlet'
        ? this.getGauntletProfile(this.gauntletFloor).roundsToWin
        : WORLD.roundsToWin;
    this.crowdExcite[winner.slot] = 1.0;
    this.roundEndElapsed = 0;
    if (winner.wins >= roundsNeeded) {
      this.matchWinner = winner;
      this.matchReport = this._buildMatchReport(winner, hpPct);
      const p1HomeX = this.isPortraitMode ? 540 : 390;
      const p2HomeX = this.isPortraitMode ? 740 : 890;
      this.roundEndReturn = {
        active: true,
        delay: this.mode === 'viral' ? 0.62 : 0.92,
        duration: this.mode === 'viral' ? 0.38 : 0.48,
        captured: false,
        p1StartX: this.fighters[0].x,
        p2StartX: this.fighters[1].x,
        p1TargetX: p1HomeX,
        p2TargetX: p2HomeX,
        done: false,
      };
      const tierId = hpPct > 0.70 ? 'crush' : (hpPct < 0.15 ? 'narrow' : 'win');
      const endDialogue = getEndDialogue(tierId, winner.id, loser.id);
      if (tierId === 'crush') {
        this.victoryTier = {
          id: 'crush',
          label: '威震三军',
          seal: '威',
          color: '#FFE178',
          hpPct,
          respectQuote: endDialogue[0],
          endDialogue,
          winnerSlot: winner.slot,
          loserSlot: loser.slot,
        };
        this.phaseTimer = this.mode === 'viral' ? 2.35 : 4.65;
      } else if (tierId === 'narrow') {
        const respectQuote = endDialogue[0] || getNarrowWinQuote(winner.id);
        this.victoryTier = {
          id: 'narrow',
          label: '险中求胜',
          seal: '险',
          color: '#7CE8D8',
          hpPct,
          respectQuote,
          endDialogue,
          winnerSlot: winner.slot,
          loserSlot: loser.slot,
        };
        this.phaseTimer = this.mode === 'viral' ? 2.45 : 4.85;
      } else {
        this.victoryTier = {
          id: 'win',
          label: '凯旋大胜',
          seal: '胜',
          color: '#E0B556',
          hpPct,
          respectQuote: endDialogue[0],
          endDialogue,
          winnerSlot: winner.slot,
          loserSlot: loser.slot,
        };
        this.phaseTimer = this.mode === 'viral' ? 2.35 : 4.65;
      }
      if (this.mode === 'ai' || this.mode === 'tower' || this.mode === 'gauntlet' || this.mode === 'viral') {
        this.stats.matches += 1;
        if (winner.slot === 0) this.stats.wins += 1;
        saveLocal('mingjiang_stats', this.stats);
      }
      if (this.mode === 'viral') {
        if (winner.slot === 0) {
          const vp = this.getViralProfile(this.viralFloor);
          this.viralLastGain = vp.rewardPts;
          this.viralMyScore += vp.rewardPts;
          if (this.viralFloor >= 3) {
            this.viralTodayClears += 1;
          }
          // 通关第 2/3 关顺手解锁 1 款该武将珍稀皮肤，增强收集上头感！
          if (this.viralFloor >= 2) {
            const unlocked = this.getUnlockedSkins(this.p1Id);
            const targetIdx = this.viralFloor >= 3 ? [3, 2, 1].find((idx) => !unlocked.includes(idx)) : [1, 2].find((idx) => !unlocked.includes(idx));
            if (targetIdx != null) {
              if (!this.skinData[this.p1Id]) this.skinData[this.p1Id] = { unlocked: [0], selected: 0 };
              this.skinData[this.p1Id].unlocked = [...unlocked, targetIdx];
              this.skinData[this.p1Id].selected = targetIdx;
              saveLocal('mingjiang_skins', this.skinData);
              const info = getSkinInfo(this.p1Id, targetIdx);
              this.lastUnlockedSkin = { id: this.p1Id, idx: targetIdx, name: info.name, kind: 'armor', ultimate: targetIdx === 3 };
            }
          }
        } else {
          this.viralLastGain = 0;
        }
        this._saveViralState();
      }
      if (this.mode === 'tower' && winner.slot === 0) {
        this.towerWins += 1;
        if (this.towerWins > this.towerBest) {
          this.towerBest = this.towerWins;
          saveLocal('mingjiang_tower', { bestStreak: this.towerBest, lastClearDate: this.towerLastClearDate, gauntletClearDate: this.gauntletLastClearDate });
        }
        if (this.towerWins >= 2) {
          this.towerCleared = true;
          const wasClearedToday = this.isTowerClearedToday();
          this.towerLastClearDate = this._getTodayKey();
          saveLocal('mingjiang_tower', { bestStreak: this.towerBest, lastClearDate: this.towerLastClearDate, gauntletClearDate: this.gauntletLastClearDate });
          if (!wasClearedToday) {
            const unlocked = this.getUnlockedSkins(this.p1Id);
            const nextLocked = [1, 2].find((idx) => !unlocked.includes(idx));
            if (nextLocked != null) {
              if (!this.skinData[this.p1Id]) this.skinData[this.p1Id] = { unlocked: [0], selected: 0 };
              this.skinData[this.p1Id].unlocked = [...unlocked, nextLocked];
              this.skinData[this.p1Id].selected = nextLocked;
              saveLocal('mingjiang_skins', this.skinData);
              const info = getSkinInfo(this.p1Id, nextLocked);
              this.lastUnlockedSkin = { id: this.p1Id, idx: nextLocked, name: info.name, kind: 'armor' };
            } else {
              const unlockedW = this.getUnlockedWeaponSkins(this.p1Id);
              const nextLockedW = [1, 2].find((idx) => !unlockedW.includes(idx));
              if (nextLockedW != null) {
                if (!this.weaponSkinData[this.p1Id]) this.weaponSkinData[this.p1Id] = { unlocked: [0], selected: 0 };
                this.weaponSkinData[this.p1Id].unlocked = [...unlockedW, nextLockedW];
                this.weaponSkinData[this.p1Id].selected = nextLockedW;
                saveLocal('mingjiang_weapon_skins', this.weaponSkinData);
                const wInfo = getWeaponSkinInfo(this.p1Id, nextLockedW);
                this.lastUnlockedSkin = { id: this.p1Id, idx: nextLockedW, name: wInfo.name, kind: 'weapon' };
              }
            }
          }
        }
      } else if (this.mode === 'gauntlet' && winner.slot === 0 && this.gauntletFloor >= 6) {
        this.gauntletCleared = true;
        this.gauntletLastClearDate = this._getTodayKey();
        saveLocal('mingjiang_tower', { bestStreak: this.towerBest, lastClearDate: this.towerLastClearDate, gauntletClearDate: this.gauntletLastClearDate });
        const unlocked = this.getUnlockedSkins(this.p1Id);
        if (!unlocked.includes(3)) {
          if (!this.skinData[this.p1Id]) this.skinData[this.p1Id] = { unlocked: [0], selected: 0 };
          this.skinData[this.p1Id].unlocked = [...unlocked, 3];
        }
        this.skinData[this.p1Id].selected = 3;
        saveLocal('mingjiang_skins', this.skinData);
        const info = getSkinInfo(this.p1Id, 3);
        this.lastUnlockedSkin = { id: this.p1Id, idx: 3, name: info.name, kind: 'armor', ultimate: true };
      }
    }
  }

  update(rawDt) {
    const dt = Math.min(rawDt, 0.05);
    this.globalTime += dt;

    if (this.viralToast) {
      this.viralToast.timer -= dt;
      if (this.viralToast.timer <= 0) this.viralToast = null;
    }

    if (this.adOverlay && this.adOverlay.active) {
      this.adOverlay.timer -= dt;
      if (this.adOverlay.timer <= 0) {
        const cb = this.adOverlay.onComplete;
        this.adOverlay = null;
        if (cb) cb();
      }
      return;
    }

    // Update ambient ink dust / embers / snow even on title screen
    this._updateAmbient(dt);

    if (this.screen === 'skins') {
      this.skinPreviewPoseTime += dt;
      if (this.skinPreviewPose === 'attack' && this.skinPreviewPoseTime > 0.72) {
        this.skinPreviewPose = 'idle';
        this.skinPreviewPoseTime = 0;
      }
      return;
    }

    if (this.screen === 'select') {
      this.selectShowcaseTime = (this.selectShowcaseTime || 0) + dt;
      return;
    }

    if (this.screen !== 'battle' || this.paused) return;

    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.6);
    if (this.lightningAlpha > 0) this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 2.8);
    if (this.weather === 'rainstorm' && Math.random() < dt * 0.22) {
      this.lightningAlpha = 0.45 + Math.random() * 0.3;
    }
    if (this.weatherBanner) {
      this.weatherBanner.timer -= dt;
      if (this.weatherBanner.timer <= 0) this.weatherBanner = null;
    }
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      if (this.shakeTime <= 0) this.shakeMag = 0;
    }

    if (this.zoomTime > 0) {
      this.zoomTime -= dt;
      if (this.zoomTime <= 0) this.zoomTarget = 1;
    }
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, dt * 12);

    if (this.ultDomain) {
      this.ultDomain.timer -= dt;
      if (this.ultDomain.timer <= 0) this.ultDomain = null;
    }

    if (this.cutIn) {
      this.cutIn.timer -= dt;
      if (this.cutIn.timer <= 0) this.cutIn = null;
    }

    if (this.blockPrompt) {
      this.blockPrompt.timer -= dt;
      if (this.blockPrompt.timer <= 0) this.blockPrompt = null;
    }

    if (this.clashFlash) {
      this.clashFlash.timer -= dt;
      if (this.clashFlash.timer <= 0) this.clashFlash = null;
    }
    if (this.koFlash) {
      this.koFlash.timer -= dt;
      if (this.koFlash.timer <= 0) this.koFlash = null;
    }

    this.stageImpact = Math.max(0, this.stageImpact - dt * 1.15);
    this.crowdExcite[0] = Math.max(0.15, this.crowdExcite[0] - dt * 0.45);
    this.crowdExcite[1] = Math.max(0.15, this.crowdExcite[1] - dt * 0.45);

    if (this.hitstop > 0) {
      this.hitstop -= dt;
      this._updateParticles(dt * 0.2);
      return;
    }

    const [p1, p2] = this.fighters;

    if (this.phase === 'entrance') {
      this.introElapsed += dt;
      this.phaseTimer -= dt;
      const el = this.introElapsed;

      const p1Spot = this.isPortraitMode ? 520 : 360;
      const p2Spot = this.isPortraitMode ? 760 : 920;
      const p1Far = this.isPortraitMode ? 475 : 260;
      const p2Far = this.isPortraitMode ? 805 : 1020;

      if (this.mode === 'viral') {
        // 爆款极速 1.65s 拔刃开阵：0~0.55s 踏步亮相，0.55~1.15s 齐亮神兵拔刃寒芒，1.15~1.65s 眼神对峙即刻开打！
        if (el < 0.55) {
          this.entranceAct = 'stride';
          const easeW = 1 - Math.pow(1 - Math.min(1, el / 0.55), 3);
          p1.x = p1Far + (p1Spot - p1Far) * easeW;
          p2.x = p2Far - (p2Far - p2Spot) * easeW;
          p1.facing = 1; p2.facing = -1;
          p1.state = 'walk'; p2.state = 'walk';
          p1.animPhase += dt * 12; p2.animPhase += dt * 12;
          this.cineCam = { zoom: 1.0 + easeW * 0.05, x: 640, y: 440 };
        } else if (el < 1.15) {
          if (this.entranceAct !== 'pose') {
            this.entranceAct = 'pose';
            p1.state = 'entrancePose'; p1.stateTime = 0;
            p2.state = 'entrancePose'; p2.stateTime = 0;
            this.sfx.parry();
            this.stageImpact = 0.45;
          } else {
            p1.state = 'entrancePose'; p1.stateTime += dt;
            p2.state = 'entrancePose'; p2.stateTime += dt;
          }
          p1.x = p1Spot; p2.x = p2Spot;
          p1.facing = 1; p2.facing = -1;
          this.cineCam = { zoom: 1.07, x: 640, y: 440 };
        } else {
          if (this.entranceAct !== 'eyeClash') {
            this.entranceAct = 'eyeClash';
            this.shake(8, 0.18);
            this.sfx.drumStart();
          }
          p1.x = p1Spot; p2.x = p2Spot;
          p1.facing = 1; p2.facing = -1;
          p1.state = 'idle'; p2.state = 'idle';
          const pull = Math.min(1, (el - 1.15) / 0.45);
          this.cineCam = pull < 1 ? { zoom: 1.07 - 0.07 * pull, x: 640, y: 440 } : null;
        }
      } else if (el < 1.30) {
        // 第1段（0.00~1.30s）：侍魂2 宽银幕古战场静谧风声全景 + 镜头缓慢微推（双雄从第1帧即清晰立于战场内！）
        this.entranceAct = 'establishing';
        const p = el / 1.30;
        this.cineCam = {
          zoom: 1.0 + p * (this.isPortraitMode ? 0.04 : 0.08),
          x: 640,
          y: 440,
        };
        p1.x = p1Far; p2.x = p2Far;
        p1.facing = 1; p2.facing = -1;
        p1.state = 'idle'; p2.state = 'idle';
        p1.animPhase += dt * 2.6; p2.animPhase += dt * 2.6;
        this.crowdExcite = [0.75, 0.75];
      } else if (el < 2.90) {
        // 第2段（1.30~2.90s）：双雄大步踏阵 -> 齐亮专属历史兵刃起手式 + 拔刃十字寒芒！
        const p = (el - 1.30) / 1.60;
        const walkP = Math.min(1, p / 0.36);
        const easeW = 1 - Math.pow(1 - walkP, 3);
        p1.x = p1Far + (p1Spot - p1Far) * easeW;
        p2.x = p2Far - (p2Far - p2Spot) * easeW;
        p1.facing = 1; p2.facing = -1;
        if (walkP < 1) {
          this.entranceAct = 'stride';
          p1.state = 'walk'; p2.state = 'walk';
          p1.animPhase += dt * 11; p2.animPhase += dt * 11;
          if (Math.random() < 0.35) {
            this.spawnDust(p1.x, WORLD.groundY, 1, -1);
            this.spawnDust(p2.x, WORLD.groundY, 1, 1);
          }
        } else {
          if (this.entranceAct !== 'pose') {
            this.entranceAct = 'pose';
            p1.state = 'entrancePose'; p1.stateTime = 0;
            p2.state = 'entrancePose'; p2.stateTime = 0;
            this.sfx.parry(); // 清冽金属拔刃出鞘声！
            this.stageImpact = 0.45;
          } else {
            p1.state = 'entrancePose'; p1.stateTime += dt;
            p2.state = 'entrancePose'; p2.stateTime += dt;
          }
          p1.animPhase += dt * 3.8; p2.animPhase += dt * 3.8;
        }
        const zoomIn = (this.isPortraitMode ? 1.04 : 1.08) + Math.min(1, p * 1.4) * (this.isPortraitMode ? 0.08 : 0.14);
        this.cineCam = { zoom: zoomIn, x: 640, y: 440 };
      } else if (el < 4.10) {
        // 第3段（2.90~4.10s）：侍魂2 标志性墨锋斜切双雄眼神杀气特写对峙！
        if (this.entranceAct !== 'eyeClash') {
          this.entranceAct = 'eyeClash';
          this.shake(9, 0.22);
          this.sfx.drumStart();
          this.crowdExcite = [1.0, 1.0];
        }
        p1.x = p1Spot; p2.x = p2Spot;
        p1.facing = 1; p2.facing = -1;
        p1.state = 'entrancePose'; p1.stateTime += dt * 0.4;
        p2.state = 'entrancePose'; p2.stateTime += dt * 0.4;
        this.cineCam = { zoom: this.isPortraitMode ? 1.09 : 1.16, x: 640, y: 440 };
      } else {
        // 第4段（4.10~5.85s）：刀光收归真实战场，丝滑拉回1.0x，双雄嘴边短促喝阵
        this.entranceAct = 'banter';
        const bp = Math.min(1, (el - 4.10) / 0.45);
        const pull = 1 - Math.pow(1 - bp, 3);
        const z0 = this.isPortraitMode ? 1.08 : 1.14;
        this.cineCam = bp < 1 ? { zoom: z0 - (z0 - 1.0) * pull, x: 640, y: 440 } : null;
        p1.x = p1Spot; p2.x = p2Spot;
        p1.facing = 1; p2.facing = -1;
        p1.state = 'idle'; p2.state = 'idle';
        p1.animPhase += dt * 3.5; p2.animPhase += dt * 3.5;
      }

      if (this.phaseTimer <= 0) {
        this.entranceAct = 'done';
        this.cineCam = null;
        this.phase = 'intro';
        if (this.mode === 'viral') {
          const vp = this.getViralProfile(this.viralFloor);
          this.phaseTimer = 0.48;
          this.bannerText = '决胜负！';
          this.bannerSub = `${vp.tag} · ${vp.title}`;
          this.bannerColor = '#D93B2B';
        } else {
          this.phaseTimer = 1.18;
          this.bannerText = '第一局';
          this.bannerSub = `${p1.data.name}  对决  ${p2.data.name}`;
          this.bannerColor = '#E5BE6E';
        }
        this.sfx.drumStart();
      }
      this._updateParticles(dt);
      return;
    }

    if (this.phase === 'intro') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0.62 && this.bannerText !== '决胜负！') {
        this.bannerText = '决胜负！';
        this.bannerSub = `${p1.data.name}  对决  ${p2.data.name}`;
        this.bannerColor = '#D93B2B';
        this.sfx.drumStart();
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.bannerText = '';
      }
    } else if (this.phase === 'fighting') {
      this.timer = Math.max(0, this.timer - dt);
      this.matchElapsed += dt;
      // Dynamic mid-battle weather shift! (一场战斗最多变化一次，且严格适配当前古战场真实地理气候！)
      if ((this.weatherShiftCount || 0) < 1) {
        this.weatherShiftTimer -= dt;
        if (this.weatherShiftTimer <= 0) {
          const allowed = getStageAllowedWeathers(this.stage);
          const candidates = allowed.filter((w) => w !== this.weather);
          if (candidates.length > 0) {
            const nextW = candidates[Math.floor(Math.random() * candidates.length)];
            this._shiftWeather(nextW, true);
          }
          this.weatherShiftCount = (this.weatherShiftCount || 0) + 1;
        }
      }
      if (this.mode === 'ai' || this.mode === 'tower' || this.mode === 'gauntlet' || this.mode === 'viral') {
        this.bot.update(p2, p1, dt);
      } else if (this.mode === 'online' && this.room.status === 'connected') {
        const remote = this.room.role === 'guest' ? p1 : p2;
        this.room.consumeRemoteInput(remote.input);
      }
      if (this.timer <= 0) {
        const w = p1.hp >= p2.hp ? p1 : p2;
        this._finishRound(w, true);
      }
    } else if (this.phase === 'roundEnd') {
      this.roundEndElapsed = (this.roundEndElapsed || 0) + dt;
      this.phaseTimer -= dt;
      if (this.koSlowmo > 0) {
        this.koSlowmo = Math.max(0, this.koSlowmo - dt);
      }
      if (this.phaseTimer <= 0) {
        if (this.matchWinner) {
          this.screen = 'result';
          this.phase = 'matchEnd';
          this.sfx.victory();
        } else {
          this.round += 1;
          this._startRound();
        }
      }
    }

    // 拳皇98 风格 KO 终结慢动作物理缩放（慢放看清绝杀击飞瞬间，随即恢复常速归位发言！）
    const fighterDt = (this.phase === 'roundEnd' && this.koSlowmo > 0) ? dt * 0.24 : dt;
    updateFighter(p1, p2, fighterDt, this);
    updateFighter(p2, p1, fighterDt, this);

    // 整局结束「收兵归位动画」：玩家控制角色回到左边，电脑/P2回到右边（双人对战双方同步平滑归位！）
    if (this.phase === 'roundEnd' && this.roundEndReturn && this.roundEndReturn.active) {
      const rr = this.roundEndReturn;
      const rel = this.roundEndElapsed || 0;
      if (rel >= rr.delay) {
        if (!rr.captured) {
          rr.captured = true;
          rr.p1StartX = p1.x;
          rr.p2StartX = p2.x;
          rr.p1TargetX = this.isPortraitMode ? 540 : 390;
          rr.p2TargetX = this.isPortraitMode ? 740 : 890;
        }
        const rawT = Math.min(1, (rel - rr.delay) / rr.duration);
        // 平滑三次缓动 easeInOutCubic
        const ease = rawT < 0.5
          ? 4 * rawT * rawT * rawT
          : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

        const moveFighterHome = (f, sx, tx, finalFacing) => {
          const dist = Math.abs(tx - sx);
          f.vx = 0;
          f.vy = 0;
          f.x = sx + (tx - sx) * ease;
          if (rawT < 1 && dist > 18) {
            // 轻跃纵步归位弧线
            const hopH = Math.min(44, 14 + dist * 0.08);
            f.y = WORLD.groundY - Math.sin(rawT * Math.PI) * hopH;
            f.facing = tx >= sx ? 1 : -1;
            f.state = 'walk';
            f.animPhase += dt * 14;
          } else {
            f.y = WORLD.groundY;
            f.facing = finalFacing;
            const isWin = this.matchWinner && f.slot === this.matchWinner.slot;
            const targetState = isWin ? 'victory' : 'defeat';
            if (f.state !== targetState) {
              f.state = targetState;
              f.stateTime = 0;
            }
          }
        };

        moveFighterHome(p1, rr.p1StartX, rr.p1TargetX, 1);
        moveFighterHome(p2, rr.p2StartX, rr.p2TargetX, -1);

        if (rawT >= 1 && !rr.done) {
          rr.done = true;
          this.spawnDust(rr.p1TargetX, WORLD.groundY, 8, -1);
          this.spawnDust(rr.p2TargetX, WORLD.groundY, 8, 1);
        }
      }
    }

    this._updateProjectiles(dt);
    this._updateParticles(dt);
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.life -= dt;
      const opp = p.owner.slot === 0 ? this.fighters[1] : this.fighters[0];
      if (!p.hitSet.has(opp.slot)) {
        const box = { x: p.x - p.w * 0.5, y: p.y - p.h * 0.5, w: p.w, h: p.h };
        if (this.tryHit(p.owner, opp, box, {
          dmg: p.dmg,
          knockX: 430,
          knockY: -300,
          hitstun: 0.50,
          hitstop: 0.11,
          heavy: true,
          breakGuard: p.breakGuard,
          isUlt: !!p.isUlt,
          rageGain: 0,
        })) {
          p.hitSet.add(opp.slot);
        }
      }
      if (p.life <= 0 || p.x < -180 || p.x > WORLD.width + 180) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      if (p.petal) p.rot += dt * 6;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      const t = 1 - s.life / s.maxLife;
      s.radius = 18 + (s.maxRadius - 18) * (1 - Math.pow(1 - t, 3));
      if (s.life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.fissures.length - 1; i >= 0; i--) {
      this.fissures[i].life -= dt;
      if (this.fissures[i].life <= 0) this.fissures.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.y += c.vy * dt;
      c.vy *= Math.pow(0.25, dt);
      c.life -= dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  _updateAmbient(dt) {
    const st = this.stage;
    const w = this.screen === 'battle' || this.screen === 'select'
      ? (this.weather || getStageDefaultWeather(st))
      : getStageDefaultWeather(st);
    for (const a of this.ambient) {
      a.phase += dt * 1.8;
      if (w === 'rainstorm') {
        a.x += (a.vx * 2.8 - 140) * dt;
        a.y += (580 + Math.abs(a.vy) * 4.5) * dt;
      } else if (w === 'snowstorm') {
        a.x += (a.vx * 1.6 + Math.sin(a.phase) * 38) * dt;
        a.y += (88 + Math.abs(a.vy) * 1.8) * dt;
      } else if (st.particleType === 'ember') {
        a.x += (a.vx + Math.sin(a.phase) * 18) * dt;
        a.y -= (24 + Math.abs(a.vy) * 0.6) * dt;
      } else {
        a.x += a.vx * dt;
        a.y += (w === 'cloudy' ? 16 : 6) * dt + Math.sin(a.phase) * 14 * dt;
      }
      if (a.x < -30) a.x = WORLD.width + 30;
      if (a.x > WORLD.width + 40) a.x = -20;
      if (a.y < -20) a.y = WORLD.groundY + 20;
      if (a.y > WORLD.groundY + 30) a.y = -10;
    }
  }
}
