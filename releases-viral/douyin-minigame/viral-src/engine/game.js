// Main game coordinator: handles screens, Best-of-3 round flow, particles, hitstop, cut-ins, projectiles

const { GENERAL_MAP, GENERALS, GENERAL_SKINS, getSkinInfo, applyGeneralSkin, getWeaponSkinInfo, applyWeaponSkin, getCounterRelation, getIntroDialogue, getNarrowWinQuote, getEndDialogue, applyStageAffinity, isSameDynasty, getWeatherAffinity } = require('../data/generals.js');
const { STAGE_MAP, STAGES, WEATHER_TYPES, WEATHER_LIST, getStageDefaultWeather, getStageAllowedWeathers, clampWeatherForStage } = require('../data/stages.js');
const { VIRAL_PROVINCES, VIRAL_STAGES_PROFILE, VIRAL_TACTICS, VIRAL_LOGIN_REWARDS, getLoginStreakBonus, getViralComboTier, computeViralBoard, buildViralShareText, getDailyModifier, getViralHeroRank, VIRAL_ROGUE_CARDS, rollRogueCards, summarizeRogueMods, PLATFORM_AD_CONFIG, PLATFORM_NET_CONFIG, COMPLIANCE_INFO } = require('../data/viralConfig.js');
const { createFighter, resetFighterForRound, updateFighter, getHurtbox, rectOverlap, WORLD } = require('./fighter.js');
const { BotAI } = require('../ai/bot.js');
const { SoundEffects } = require('../audio/sfx.js');
const { FriendRoomClient } = require('../net/wechatRoom.js');
const { isEn, generalDisplayName, weatherDisplayName, weatherDisplayDesc, skinDisplayName, weaponSkinDisplayName } = require('../i18n/lang.js');
const { vibrate, saveLocal, loadLocal, showPlatformRewardedAd, requestPlatformMidgameAd, isCrazyGamesBuild, isOverseasBuild, isItchFreeBonusBuild, isWeChatAuditFreeAdMode, isWeChatOnlineAllowed, notifyPlatformGameplay, openPlatformCustomerService, exitPlatformApp, clearAllPlatformStorage, checkDouyinSidebarAvailable, navigateToDouyinSidebar, isDouyin, isWeChat, copyTextUniversal } = require('../platform/adapter.js');

class DuelGame {
  constructor() {
    this.sfx = new SoundEffects();
    this.bot = new BotAI(1);
    this.room = new FriendRoomClient();
    this.isCrazyGames = isCrazyGamesBuild();
    this.isOverseas = isOverseasBuild();
    this.isItchFree = isItchFreeBonusBuild();
    this.adBlockingPause = false;
    this._hadRewardedAdThisRound = false;
    if (isWeChat && PLATFORM_NET_CONFIG && PLATFORM_NET_CONFIG.wechatRelayUrl && this.room.setWsUrl) {
      this.room.setWsUrl(PLATFORM_NET_CONFIG.wechatRelayUrl);
    }

    // Top-level screen: 'title' | 'select' | 'skins' | 'lobby' | 'battle' | 'result'
    this.screen = 'title';
    this.mode = 'viral'; // 'viral' | 'roguelike' | 'ai' | 'pvp' | 'tower' | 'gauntlet' | 'online'
    this.difficulty = 1; // 0 | 1 | 2
    this.freeDuelRoundsToWin = 2; // 自由单挑默认 3 局 2 胜（先胜 2 局，开战前可自由改 1 局快战）
    this.roomInputCode = '';

    // 爆款实验版专属状态：一指破阵操控 + 全国34省战区榜 + 3关冲榜 + 无尽肉鸽 + 商业化锦囊/续命/三倍积分 + 官爵/连签/首通/全通累计
    const viralSave = loadLocal('mingjiang_viral_v1', {
      provinceId: 'GD',
      myScore: 0,
      todayDate: '',
      todayFloor: 1,
      todayClears: 0,
      firstClearedToday: [false, false, false],
      fullClearDays: 0,
      loginStreakDays: 0,
      lastLoginClaimDate: '',
      loginCycleDay: 0,
      bestCombo: 0,
      controlScheme: 'onehand',
      streakDays: 0,
      lastWinDate: '',
      bestClearSec: 0,
      heroExp: {},
      rogueBestFloor: 0,
    });
    const todayStr = this._getTodayKey();
    const isSameDay = viralSave.todayDate === todayStr;
    this.viralLoadedDate = todayStr;
    this.viralProvinceId = VIRAL_PROVINCES.some((p) => p.id === viralSave.provinceId) ? viralSave.provinceId : 'GD';
    this.viralMyScore = viralSave.myScore || 0;
    this.viralFloor = isSameDay ? (viralSave.todayFloor || 1) : 1;
    this.viralTodayClears = isSameDay ? (viralSave.todayClears || 0) : 0;
    this.viralFirstClearedToday = isSameDay && Array.isArray(viralSave.firstClearedToday) && viralSave.firstClearedToday.length === 3
      ? viralSave.firstClearedToday.map(Boolean)
      : [false, false, false];
    this.viralFullClearDays = Math.max(0, Number(viralSave.fullClearDays) || 0);
    this.loginStreakDays = Math.max(0, Number(viralSave.loginStreakDays) || 0);
    this.lastLoginClaimDate = String(viralSave.lastLoginClaimDate || '');
    this.loginCycleDay = Math.max(0, Math.min(7, Number(viralSave.loginCycleDay) || 0));
    this.viralBestCombo = viralSave.bestCombo || 0;
    this.controlScheme = viralSave.controlScheme === 'classic' ? 'classic' : 'onehand';
    this.viralStreakDays = viralSave.streakDays || 0;
    this.viralLastWinDate = viralSave.lastWinDate || '';
    this.viralBestClearSec = viralSave.bestClearSec || 0;
    this.viralHeroExp = (viralSave.heroExp && typeof viralSave.heroExp === 'object') ? { ...viralSave.heroExp } : {};
    this.rogueBestFloor = viralSave.rogueBestFloor || 0;
    this.rogueFloor = 1;
    this.rogueCards = {};
    this.rogueDraft = null; // { cards: [...], rerolled: false, bossBonus: false }
    this.rogueHpRatio = 1.0;
    this.rogueRevivesLeft = 2;
    this.rogueImmortalUsed = false;
    this.rogueTotalPts = 0;
    this.provinceModalOpen = false;
    this.dailyLoginModalOpen = false;
    this.dailyModModalOpen = false;
    this.dailyRushModalOpen = false;
    this.settingsModalOpen = false;
    this.friendModalOpen = false;
    this._returnToDailyRushModal = false;
    this.lastLoginClaimResult = null;
    this.viralLastWasFirstClear = true;
    this.viralMilestoneSkin = null;
    this.tacticsUsed = { godmode: false };
    this.viralToast = null; // { text, timer, maxTimer, color }
    this.viralLastGain = 0;
    this.viralLastExpGain = 0;
    this.viralRankUp = null;
    this.viralNewSpeedRecord = false;
    this.bossEnraged = false;
    this.viralReviveUsed = false;
    this.viralReviveOffer = null; // { timer, maxTimer, bossHpPct, bossName }
    this.viralTripleClaimed = false;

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

    // Persistent win record (saved locally or via wx.setStorageSync / CrazyGames SDK.data)
    this.stats = loadLocal('mingjiang_stats', { wins: 0, matches: 0 });
    this.paused = false;
    // 海外发行版（CrazyGames / itch.io / Poki）直达核心玩法，跳过中国大陆 12+ 首次隐私遮罩
    const skipCnPrivacy = this.isCrazyGames || this.isOverseas;
    this.privacyAgreed = skipCnPrivacy ? true : (loadLocal('mingjiang_privacy_agreed_v1', false) === true);
    this.privacyModalOpen = skipCnPrivacy ? false : !this.privacyAgreed;
    this.privacyDeclined = false;
    this.revokeConfirmStep = false;
    this.complianceModalOpen = false;
    this.lobbyInviteMode = false; // 通过微信/抖音好友链接进入时直接展示受邀应战页
    this.douyinSidebarReady = isDouyin;
    this.douyinSidebarClaimedToday = loadLocal('mingjiang_douyin_sidebar_date', '') === todayStr;
    checkDouyinSidebarAvailable((ok) => {
      this.douyinSidebarReady = !!ok;
    });

    const applyIncomingInvite = (q) => {
      if (!q || !q.room) return;
      this.roomInputCode = String(q.room).replace(/\D/g, '').slice(0, 6);
      if (q.p1 && GENERAL_MAP[q.p1]) {
        this.p1Id = q.p1;
        this.room.meta.p1Id = q.p1;
      }
      if (q.stage && STAGE_MAP[q.stage]) {
        this.stageId = q.stage;
        this.room.meta.stageId = q.stage;
      }
      if (this.p2Id === this.p1Id) {
        this.p2Id = this.p1Id === 'qinqiong' ? 'guanyu' : 'qinqiong';
      }
      this.room.inviteFrom = q.from || '';
      this.room.statusText = `已自动填入好友房号 ${this.roomInputCode} · 选好名将点「立即应战」秒开 3局2胜！`;
      this.lobbyInviteMode = true;
      this.mode = 'online';
      this.screen = 'lobby';
    };

    this.room.onEvent = (msg) => {
      if (msg.type === 'matchStart' || msg.type === 'ready') {
        if (msg.p1Id && GENERAL_MAP[msg.p1Id]) this.p1Id = msg.p1Id;
        if (msg.p2Id && GENERAL_MAP[msg.p2Id]) this.p2Id = msg.p2Id;
        if (msg.stageId && STAGE_MAP[msg.stageId]) this.stageId = msg.stageId;
        this.mode = 'online';
        this.lobbyInviteMode = false;
        this.startMatch();
        this.showToast('⚔ 好友已连线！3 局 2 胜实时对决正式开战！', '#88FFA8', 2.4);
      } else if (msg.type === 'matchEnd' && this.mode === 'online' && this.room.role === 'guest') {
        const [f0, f1] = this.fighters || [];
        if (f0 && f1) {
          f0.wins = msg.w0 ?? f0.wins;
          f1.wins = msg.w1 ?? f1.wins;
          const winner = msg.winnerSlot === 1 ? f1 : f0;
          this.matchWinner = winner;
          this.matchReport = this._buildMatchReport(winner, Math.max(0, winner.hp / Math.max(1, winner.maxHp)));
          this.screen = 'result';
          this.phase = 'matchEnd';
          this.sfx.victory();
        }
      } else if (msg.type === 'inviteQuery' && msg.query && msg.query.room) {
        applyIncomingInvite(msg.query);
      } else if (msg.type === 'peerLeft' && this.mode === 'online') {
        this.showToast('提示：好友已离开对战房间', '#FFE084', 2.8);
      }
    };

    const launch = this.room.getLaunchRoom();
    if (launch && launch.room) {
      applyIncomingInvite(launch);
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
      if (p1Aff && p1Aff.label) notes.push(`${generalDisplayName(this.fighters[0].data)}:${isEn() ? (p1Aff.labelEn || p1Aff.label) : p1Aff.label}`);
      if (p2Aff && p2Aff.label) notes.push(`${generalDisplayName(this.fighters[1].data)}:${isEn() ? (p2Aff.labelEn || p2Aff.label) : p2Aff.label}`);
      const wName = weatherDisplayName(nextWeather, wt.name);
      const wDesc = weatherDisplayDesc(nextWeather, wt.desc);
      this.weatherBanner = {
        weatherId: nextWeather,
        timer: 3.6,
        maxTimer: 3.6,
        text: isEn() ? `${wt.icon} WEATHER SHIFT · ${wName.toUpperCase()}!` : `${wt.icon} 天象骤变 · ${wt.name}！`,
        sub: notes.length && !isEn() ? notes.join('  |  ') : wDesc,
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

  setPaused(val) {
    const next = !!val;
    if (this.paused === next) return;
    this.paused = next;
    if (this.screen === 'battle') {
      notifyPlatformGameplay(next ? 'stop' : 'start');
    }
    this.sfx.click();
  }

  returnToTitle() {
    this.paused = false;
    this.screen = 'title';
    if (this._returnToDailyRushModal) {
      this._returnToDailyRushModal = false;
      this.dailyRushModalOpen = true;
    }
    notifyPlatformGameplay('stop');
    this.sfx.click();
  }

  // CrazyGames 过关/重开自然断点 Midgame 广告：若本局已播过激励广告则跳过防串播；广告出错/冷却/disabled 绝不卡死！
  runWithMidgameAd(nextAction) {
    const run = () => {
      try { if (typeof nextAction === 'function') nextAction(); } catch (_) {}
    };
    if (!this.isCrazyGames || this._hadRewardedAdThisRound) {
      run();
      return false;
    }
    requestPlatformMidgameAd({
      onAdStart: () => {
        this.adBlockingPause = true;
        this.sfx.setSystemMute('ad', true);
        notifyPlatformGameplay('stop');
      },
      onAdEnd: () => {
        this.adBlockingPause = false;
        this.sfx.setSystemMute('ad', false);
      },
      onComplete: () => {
        this.adBlockingPause = false;
        this.sfx.setSystemMute('ad', false);
        run();
      },
    });
    return true;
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
    return { unlocked, total, armorUnlocked, armorTotal, weaponUnlocked, weaponTotal, rank: isEn() ? rankEn : rank, rankZh: rank, rankEn, rankColor, nextAt };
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
    if (this.screen === 'battle') notifyPlatformGameplay('stop');
    this.paused = false;
    this.screen = 'select';
    this.selectTarget = 0;
    this.sfx.click();
  }

  openFreeDuel() {
    if (this.screen === 'battle') notifyPlatformGameplay('stop');
    this.paused = false;
    this.mode = 'ai';
    this.freeDuelRoundsToWin = 2; // 默认 3 局 2 胜
    this.p1Random = true;         // 默认双随机（我方随机 + 对手随机 + 战场随机，开战前均可改）
    this.p2Random = true;
    this.stageRandom = true;
    this.selectTarget = 0;
    this.screen = 'select';
    this.sfx.click();
  }

  toggleFreeDuelFormat() {
    this.freeDuelRoundsToWin = this.freeDuelRoundsToWin === 1 ? 2 : 1;
    this.sfx.click();
  }

  getTowerProfile(floor = this.towerFloor) {
    if (floor <= 1) {
      return { diff: 0, hpMult: 1.0, powerMult: 1.0, defMult: 1.0, label: '先锋亲兵 · 简单', labelEn: 'Vanguard · Easy', isSoldier: true };
    }
    return { diff: 3, hpMult: 1.38, powerMult: 1.28, defMult: 0.88, label: '每日名将 · 极难', labelEn: 'Daily Boss · Extreme', isSoldier: false };
  }

  getGauntletProfile(floor = this.gauntletFloor) {
    const table = [
      { diff: 1, pct: 50, hpMult: 0.80, powerMult: 0.68, defMult: 1.18, roundsToWin: 1, skinIdx: 0, label: '第1关(50%实力) · 一局定胜', labelEn: 'Floor 1 (50% Power) · 1 Round', quote: '这一战我只用50%的实力迎接你的挑战，希望你能顺利去往下一层！' },
      { diff: 1, pct: 60, hpMult: 0.96, powerMult: 0.82, defMult: 1.08, roundsToWin: 1, skinIdx: 1, label: '第2关(60%实力) · 一局定胜', labelEn: 'Floor 2 (60% Power) · 1 Round', quote: '能踏上第二重不错，这一场我使出60%的实力，看看你的成色！' },
      { diff: 2, pct: 70, hpMult: 1.12, powerMult: 0.95, defMult: 0.98, roundsToWin: 1, skinIdx: 1, label: '第3关(70%实力) · 一局定胜', labelEn: 'Floor 3 (70% Power) · 1 Round', quote: '已过半途？我将拿出70%的本事迎战，可不会再留余地了！' },
      { diff: 2, pct: 80, hpMult: 1.28, powerMult: 1.09, defMult: 0.90, roundsToWin: 1, skinIdx: 2, label: '第4关(80%实力) · 一局定胜', labelEn: 'Floor 4 (80% Power) · 1 Round', quote: '第四重守关，80%战力全开！能接住这一关再谈无双！' },
      { diff: 3, pct: 90, hpMult: 1.44, powerMult: 1.22, defMult: 0.84, roundsToWin: 2, skinIdx: 2, label: '第5关(90%实力) · 三局两胜', labelEn: 'Floor 5 (90% Power) · Best of 3', quote: '三局两胜，我以90%的真功夫奉陪到底，休想轻易过关！' },
      { diff: 3, pct: 100, hpMult: 1.60, powerMult: 1.36, defMult: 0.78, roundsToWin: 2, skinIdx: 3, label: '终极关(100%实力) · 三局两胜', labelEn: 'Final Floor (100% Power) · Best of 3', quote: '绝境之巅，100%全力以赴！胜过我，这身终极神装便归你！' },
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
      this.adBlockingPause = false;
      this.sfx.setSystemMute('ad', false);
      this._hadRewardedAdThisRound = true;
      this.gauntletReviveUsed = true;
      this.adOverlay = null;
      this.startMatch();
    };
    showPlatformRewardedAd(PLATFORM_AD_CONFIG, grantRevive, () => {
      this.sfx.setSystemMute('ad', true);
      this.adOverlay = {
        active: true,
        timer: 3.5,
        maxTimer: 3.5,
        title: isEn() ? '▶ Rewarded Ad · Tower Revive' : '▶ 激励广告 · 恢复爬塔挑战',
        sub: isEn() ? 'Resume your current Tower floor after the ad!' : '观看完毕即刻重振旗鼓，续战当前层！',
        onComplete: grantRevive,
      };
    }, (reason) => {
      this.adBlockingPause = false;
      this.sfx.setSystemMute('ad', false);
      const msg = isEn()
        ? (reason === 'ad_unavailable' || reason === 'ad_error' ? 'Rewarded ad unavailable right now' : 'Watch the full ad to revive your run')
        : '需完整观看激励广告才可恢复爬塔机会';
      this.showToast(msg, '#FFE084', 2.4);
    }, {
      onAdStart: () => {
        this.adBlockingPause = true;
        this.sfx.setSystemMute('ad', true);
        notifyPlatformGameplay('stop');
      },
      onAdEnd: () => {
        this.adBlockingPause = false;
        this.sfx.setSystemMute('ad', false);
      },
    });
  }

  _saveViralState() {
    if (!this.privacyAgreed) return;
    saveLocal('mingjiang_viral_v1', {
      provinceId: this.viralProvinceId,
      myScore: this.viralMyScore,
      todayDate: this._getTodayKey(),
      todayFloor: this.viralFloor,
      todayClears: this.viralTodayClears,
      firstClearedToday: Array.isArray(this.viralFirstClearedToday) ? this.viralFirstClearedToday.slice(0, 3) : [false, false, false],
      fullClearDays: this.viralFullClearDays || 0,
      loginStreakDays: this.loginStreakDays || 0,
      lastLoginClaimDate: this.lastLoginClaimDate || '',
      loginCycleDay: this.loginCycleDay || 0,
      bestCombo: this.viralBestCombo,
      controlScheme: this.controlScheme,
      streakDays: this.viralStreakDays,
      lastWinDate: this.viralLastWinDate,
      bestClearSec: this.viralBestClearSec,
      heroExp: this.viralHeroExp,
      rogueBestFloor: this.rogueBestFloor,
    });
  }

  _ensureViralDayFresh() {
    const today = this._getTodayKey();
    if (this.viralLoadedDate !== today) {
      this.viralLoadedDate = today;
      this.viralFloor = 1;
      this.viralTodayClears = 0;
      this.viralFirstClearedToday = [false, false, false];
    }
  }

  _getYesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  acceptPrivacy() {
    this.privacyAgreed = true;
    this.privacyModalOpen = false;
    this.privacyDeclined = false;
    this.revokeConfirmStep = false;
    saveLocal('mingjiang_privacy_agreed_v1', true);
    this.sfx.click();
    this.showToast(isEn() ? '✓ Terms accepted. Enjoy the duel!' : '✓ 已同意协议，祝您武运昌隆、适度游戏！', '#88FFA8', 2.4);
    return true;
  }

  declinePrivacy() {
    this.privacyAgreed = false;
    this.privacyModalOpen = false;
    this.privacyDeclined = true;
    this.sfx.click();
    exitPlatformApp();
    return true;
  }

  reopenPrivacyFromDeclined() {
    this.privacyDeclined = false;
    this.privacyModalOpen = true;
    this.sfx.click();
    return true;
  }

  openCustomerService() {
    this.sfx.click();
    const res = openPlatformCustomerService(COMPLIANCE_INFO.supportEmail);
    if (res.mode === 'wechat' || res.mode === 'douyin') {
      this.showToast(isEn() ? 'Opening support chat…' : '正在为您打开官方在线客服会话…', '#88FFA8', 2.4);
    } else {
      this.showToast(isEn() ? `✓ Support email copied: ${COMPLIANCE_INFO.supportEmail}` : `✓ 已复制客服邮箱 ${COMPLIANCE_INFO.supportEmail}，欢迎反馈！`, '#88FFA8', 3.0);
    }
    return res;
  }

  submitComplianceReport() {
    this.sfx.click();
    const txt = `[一指格斗违规/内容举报] 邮箱：${COMPLIANCE_INFO.supportEmail}`;
    copyTextUniversal(COMPLIANCE_INFO.supportEmail);
    this.showToast(isEn() ? `✓ Report contact copied: ${COMPLIANCE_INFO.supportEmail}` : `✓ 举报通道已就绪，已复制联系邮箱 ${COMPLIANCE_INFO.supportEmail}`, '#FFE88E', 3.0);
    return txt;
  }

  // 微信首版未填正式 adunit-xxxx 时返回 true：全游戏「看广告」按钮自动变为「✦ 首版限免」直领，杜绝假广告倒计时驳回！
  isWxFreeAdMode() {
    return isWeChatAuditFreeAdMode(PLATFORM_AD_CONFIG);
  }

  // itch.io 纯净离线版无第三方广告 SDK：英文版激励按钮切换为「✦ Free Bonus」直领，零假广告违和感
  isItchFreeMode() {
    return !!this.isItchFree;
  }

  // 微信首版未配已备案自建 WSS 域名时返回 false：首页自动隐藏联机按钮，零域名成本稳过审；填好 wechatRelayUrl 即秒开！
  isOnlineFeatureVisible() {
    return isWeChatOnlineAllowed(PLATFORM_NET_CONFIG);
  }

  revokePrivacyAndReset() {
    this.sfx.click();
    if (!this.revokeConfirmStep) {
      this.revokeConfirmStep = true;
      this.showToast(isEn() ? '⚠ Tap again to reset all local progress!' : '⚠ 再次点击「确认撤回并清档」将清空本地战绩与皮肤进度！', '#FF9888', 3.2);
      return false;
    }
    clearAllPlatformStorage(['mingjiang_stats']);
    this.viralMyScore = 0;
    this.viralFloor = 1;
    this.viralTodayClears = 0;
    this.viralFirstClearedToday = [false, false, false];
    this.viralFullClearDays = 0;
    this.loginStreakDays = 0;
    this.lastLoginClaimDate = '';
    this.loginCycleDay = 0;
    this.dailyLoginModalOpen = false;
    this.dailyModModalOpen = false;
    this.dailyRushModalOpen = false;
    this.settingsModalOpen = false;
    this.friendModalOpen = false;
    this._returnToDailyRushModal = false;
    this.lastLoginClaimResult = null;
    this.viralMilestoneSkin = null;
    this.viralBestCombo = 0;
    this.viralStreakDays = 0;
    this.viralLastWinDate = '';
    this.viralBestClearSec = 0;
    this.viralHeroExp = {};
    this.rogueBestFloor = 0;
    this.skinData = {};
    this.weaponSkinData = {};
    this.stats = { wins: 0, matches: 0 };
    this.towerBest = 0;
    this.towerLastClearDate = '';
    this.gauntletLastClearDate = '';
    this.douyinSidebarClaimedToday = false;
    this.complianceModalOpen = false;
    this.revokeConfirmStep = false;
    this.privacyAgreed = false;
    this.privacyModalOpen = true;
    this.privacyDeclined = false;
    this.screen = 'title';
    this.showToast(isEn() ? '✓ Local save data cleared.' : '✓ 已撤回隐私授权并清空全部本机存档数据', '#8CE0FF', 2.8);
    return true;
  }

  triggerDouyinSidebarGift() {
    this.sfx.click();
    const today = this._getTodayKey();
    if (this.douyinSidebarClaimedToday) {
      this.showToast('今日抖音侧边栏复访礼已领取，明日 0 点刷新！', '#FFE88E', 2.4);
      return false;
    }
    const grant = () => {
      this.douyinSidebarClaimedToday = true;
      this.viralMyScore += 15;
      if (this.privacyAgreed) {
        saveLocal('mingjiang_douyin_sidebar_date', today);
        this._saveViralState();
      }
      this.showToast('🎉 抖音侧边栏复访礼到账！战区演武积分 +15！', '#88FFA8', 3.0);
    };
    if (isDouyin) {
      navigateToDouyinSidebar(grant, grant);
    } else {
      grant();
    }
    return true;
  }

  getDailyModifierInfo() {
    return getDailyModifier(this._getTodayKey());
  }

  canClaimDailyLogin() {
    return this.lastLoginClaimDate !== this._getTodayKey();
  }

  getEffectiveLoginStreak() {
    const today = this._getTodayKey();
    const yKey = this._getYesterdayKey();
    if (this.lastLoginClaimDate === today || this.lastLoginClaimDate === yKey) {
      return Math.max(0, this.loginStreakDays || 0);
    }
    return 0;
  }

  // 今日在 7 日循环礼盒中对应的天数（1~7）：未领时展示今天可领项，已领时展示今天刚领项
  getLoginCycleDayIndex() {
    if (!this.canClaimDailyLogin()) {
      return Math.max(1, Math.min(7, this.loginCycleDay || 1));
    }
    return ((this.loginCycleDay || 0) % 7) + 1;
  }

  getTodayLoginReward() {
    return VIRAL_LOGIN_REWARDS[this.getLoginCycleDayIndex() - 1] || VIRAL_LOGIN_REWARDS[0];
  }

  getNextLoginReward() {
    const cur = this.getLoginCycleDayIndex();
    return VIRAL_LOGIN_REWARDS[cur % 7] || VIRAL_LOGIN_REWARDS[0];
  }

  getLoginRageBonus() {
    return getLoginStreakBonus(this.getEffectiveLoginStreak());
  }

  // 赠送 1 件未拥有的 1/2 阶常规战甲或限定神兵皮（严格保留 3 阶终极甲给绝境爬塔 6 连胜独占，绝不冲突！）
  _grantRandomNormalSkin(preferKind = 'any', equipIfCurrentHero = true) {
    const heroOrder = [this.p1Id, ...GENERALS.map((g) => g.id).filter((id) => id !== this.p1Id)];
    const tryArmor = () => {
      for (const gid of heroOrder) {
        const unlocked = this.getUnlockedSkins(gid);
        const idx = [1, 2].find((i) => !unlocked.includes(i));
        if (idx != null) {
          if (!this.skinData[gid]) this.skinData[gid] = { unlocked: [0], selected: 0 };
          this.skinData[gid].unlocked = [...unlocked, idx];
          if (equipIfCurrentHero && gid === this.p1Id) this.skinData[gid].selected = idx;
          if (this.privacyAgreed) saveLocal('mingjiang_skins', this.skinData);
          const info = getSkinInfo(gid, idx);
          const gName = (GENERAL_MAP[gid] && GENERAL_MAP[gid].name) || gid;
          return { id: gid, heroName: gName, idx, name: info.name, kind: 'armor', ultimate: false };
        }
      }
      return null;
    };
    const tryWeapon = () => {
      for (const gid of heroOrder) {
        const unlocked = this.getUnlockedWeaponSkins(gid);
        const idx = [1, 2].find((i) => !unlocked.includes(i));
        if (idx != null) {
          if (!this.weaponSkinData[gid]) this.weaponSkinData[gid] = { unlocked: [0], selected: 0 };
          this.weaponSkinData[gid].unlocked = [...unlocked, idx];
          if (equipIfCurrentHero && gid === this.p1Id) this.weaponSkinData[gid].selected = idx;
          if (this.privacyAgreed) saveLocal('mingjiang_weapon_skins', this.weaponSkinData);
          const info = getWeaponSkinInfo(gid, idx);
          const gName = (GENERAL_MAP[gid] && GENERAL_MAP[gid].name) || gid;
          return { id: gid, heroName: gName, idx, name: info.name, kind: 'weapon', ultimate: false };
        }
      }
      return null;
    };
    if (preferKind === 'weapon') return tryWeapon() || tryArmor();
    if (preferKind === 'armor') return tryArmor() || tryWeapon();
    return tryArmor() || tryWeapon();
  }

  claimDailyLogin(doubleWithAd = false) {
    this._ensureViralDayFresh();
    if (!this.canClaimDailyLogin()) {
      this.sfx.click();
      this.showToast(
        isEn() ? 'Today\'s check-in claimed! Come back tomorrow for the next gift.' : '今日登录大礼已领取，明日 0 点解锁下一份豪礼！',
        '#FFE88E',
        2.4
      );
      return false;
    }
    const rew = this.getTodayLoginReward();
    const doGrant = (mult) => {
      if (!this.canClaimDailyLogin()) return false;
      const today = this._getTodayKey();
      const yKey = this._getYesterdayKey();
      const pts = rew.pts * mult;
      const exp = rew.exp * mult;
      this.viralMyScore += pts;
      if (!this.viralHeroExp) this.viralHeroExp = {};
      const prevExp = this.viralHeroExp[this.p1Id] || 0;
      const prevRank = getViralHeroRank(prevExp);
      this.viralHeroExp[this.p1Id] = prevExp + exp;
      const nextRank = getViralHeroRank(this.viralHeroExp[this.p1Id]);

      const skins = [];
      let allOwnedBonus = 0;
      if (rew.kind === 'weapon') {
        const s = this._grantRandomNormalSkin('weapon');
        if (s) skins.push(s); else allOwnedBonus += 45;
      } else if (rew.kind === 'armor') {
        const s = this._grantRandomNormalSkin('armor');
        if (s) skins.push(s); else allOwnedBonus += 45;
      } else if (rew.kind === 'bundle') {
        const s1 = this._grantRandomNormalSkin('armor');
        const s2 = this._grantRandomNormalSkin('weapon');
        if (s1) skins.push(s1); else allOwnedBonus += 45;
        if (s2) skins.push(s2); else allOwnedBonus += 45;
      }
      if (allOwnedBonus > 0) this.viralMyScore += allOwnedBonus;

      this.loginStreakDays = this.lastLoginClaimDate === yKey ? (this.loginStreakDays || 0) + 1 : 1;
      this.lastLoginClaimDate = today;
      this.loginCycleDay = rew.day;
      this._saveViralState();

      this.lastLoginClaimResult = {
        day: rew.day,
        title: rew.title,
        titleEn: rew.titleEn,
        pts: pts + allOwnedBonus,
        exp,
        skins,
        doubled: mult > 1,
        streak: this.loginStreakDays,
        rankUp: nextRank.level > prevRank.level ? nextRank : null,
      };
      if (this.sfx.tacticBell) this.sfx.tacticBell();
      else this.sfx.click();
      vibrate('medium');
      const rageBonus = this.getLoginRageBonus();
      if (isEn()) {
        const skinTxt = skins.length ? ` · +${skins.length} Permanent Skin${skins.length > 1 ? 's' : ''}` : '';
        const rageTip = rageBonus.ragePct > 0 ? ` · ${rageBonus.shortEn}` : '';
        this.showToast(
          `🎁 Day ${rew.day} Claimed${mult > 1 ? ' (x2)' : ''}! +${pts + allOwnedBonus} Pts +${exp} XP${skinTxt}${rageTip}`,
          '#FFE878',
          3.8
        );
      } else {
        const skinTxt = skins.length ? ` · 获永久外观【${skins.map((x) => x.name).join(' + ')}】` : '';
        const rageTip = rageBonus.ragePct > 0 ? ` · ${rageBonus.short}` : '';
        this.showToast(
          `🎁 第${rew.day}天签到成功${mult > 1 ? '(×2)' : ''}！积分+${pts + allOwnedBonus} 历练+${exp}${skinTxt}${rageTip}`,
          '#FFE878',
          3.8
        );
      }
      return true;
    };

    if (doubleWithAd) {
      this.sfx.click();
      this._watchViralRewardedAd(
        isEn() ? `▶ Rewarded Ad · Day ${rew.day} Check-In x2` : `▶ 激励广告 · 第 ${rew.day} 天签到奖励 ×2`,
        isEn() ? `Get +${rew.pts * 2} Pts & +${rew.exp * 2} Hero XP after the ad!` : `观看完毕积分 +${rew.pts * 2}、官爵历练 +${rew.exp * 2}${rew.major || rew.grand ? ' + 永久外观大礼' : ''}！`,
        () => doGrant(2)
      );
      return true;
    }
    return doGrant(1);
  }

  getHeroRank(generalId = this.p1Id) {
    const exp = (this.viralHeroExp && this.viralHeroExp[generalId]) || 0;
    return getViralHeroRank(exp);
  }

  isTacticRequiresAd() {
    // CrazyGames 2026 QA 红线：实时战斗画面严禁出现激励广告按钮，3 枚军师锦囊纯免费策略技！
    if (this.isCrazyGames || this.isOverseas) return false;
    if (this.isWxFreeAdMode()) return false;
    if (this.mode === 'roguelike') {
      return (this.rogueFloor || 1) >= 2;
    }
    if (this.mode !== 'viral') return false;
    const vp = this.getViralProfile(this.viralFloor);
    return !vp.freeTactics;
  }

  _watchViralRewardedAd(title, sub, onReward) {
    const complete = () => {
      this.adBlockingPause = false;
      this.sfx.setSystemMute('ad', false);
      this.adOverlay = null;
      this._hadRewardedAdThisRound = true;
      if (onReward) onReward();
    };
    showPlatformRewardedAd(PLATFORM_AD_CONFIG, complete, () => {
      this.sfx.setSystemMute('ad', true);
      this.adOverlay = {
        active: true,
        timer: 3.0,
        maxTimer: 3.0,
        title: title || (isEn() ? '▶ Playing Rewarded Ad…' : '▶ 激励广告播放中…'),
        sub: sub || (isEn() ? 'Reward will unlock immediately after!' : '播放完毕立刻领取翻盘神技！'),
        onComplete: complete,
      };
    }, (reason) => {
      this.adBlockingPause = false;
      this.sfx.setSystemMute('ad', false);
      if (this.screen === 'battle' && this.phase === 'fighting' && !this.paused) {
        notifyPlatformGameplay('start');
      }
      const msg = isEn()
        ? (reason === 'ad_unavailable' || reason === 'ad_error' || reason === 'ad_exception'
          ? 'Rewarded ad unavailable right now'
          : 'Watch the full ad to claim your reward')
        : '需完整观看激励广告才可领取奖励';
      this.showToast(msg, '#FFE084', 2.4);
    }, {
      onAdStart: () => {
        this.adBlockingPause = true;
        this.sfx.setSystemMute('ad', true);
        notifyPlatformGameplay('stop');
      },
      onAdEnd: () => {
        this.adBlockingPause = false;
        this.sfx.setSystemMute('ad', false);
        if (this.screen === 'battle' && this.phase === 'fighting' && !this.paused) {
          notifyPlatformGameplay('start');
        }
      },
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
    this.showToast(
      isEn() ? `⚑ Region switched: Fighting for ${found.en || found.name}!` : `⚑ 已切换战区：代表【${found.name}】出战！`,
      '#FFE88E',
      2.4
    );
  }

  toggleControlScheme() {
    this.controlScheme = this.controlScheme === 'onehand' ? 'classic' : 'onehand';
    this._saveViralState();
    this.sfx.click();
    this.showToast(
      isEn()
        ? (this.controlScheme === 'onehand' ? '⚡ Switched to One-Tap Combo Mode' : '🎮 Switched to Classic Arcade Controls')
        : (this.controlScheme === 'onehand' ? '⚡ 已切至「一指破阵」极简爽战模式' : '🎮 已切至「经典手搓」全按键格斗模式'),
      '#7CE8FF',
      2.2
    );
  }

  isViralStageClearedToday(floor = this.viralFloor) {
    this._ensureViralDayFresh();
    const idx = Math.max(0, Math.min(2, (floor || 1) - 1));
    return !!(this.viralFirstClearedToday && this.viralFirstClearedToday[idx]);
  }

  isViralAllClearedToday() {
    this._ensureViralDayFresh();
    return !!(
      Array.isArray(this.viralFirstClearedToday)
      && this.viralFirstClearedToday.length === 3
      && this.viralFirstClearedToday[0]
      && this.viralFirstClearedToday[1]
      && this.viralFirstClearedToday[2]
    );
  }

  getNextUnclearViralFloor() {
    this._ensureViralDayFresh();
    for (let f = 1; f <= 3; f++) {
      if (!this.isViralStageClearedToday(f)) return f;
    }
    return null;
  }

  openDailyRushModal() {
    this._ensureViralDayFresh();
    const nextFl = this.getNextUnclearViralFloor();
    if (nextFl != null) {
      this.viralFloor = nextFl;
    }
    this.dailyRushModalOpen = true;
    this.provinceModalOpen = false;
    this.dailyLoginModalOpen = false;
    this.dailyModModalOpen = false;
    this.settingsModalOpen = false;
    this.friendModalOpen = false;
    this.sfx.click();
  }

  startViralRush(floorOverride = null) {
    this._ensureViralDayFresh();
    if (this.isViralAllClearedToday()) {
      this.dailyRushModalOpen = false;
      this.sfx.click();
      this.showToast(
        isEn()
          ? "✓ Today's 3-Stage Gauntlet is complete! Resets at midnight — enjoy Free Duel!"
          : '✓ 今日三关已圆满破阵！明日 0 点刷新，快去【自由单挑】畅战吧！',
        '#88FFA8',
        2.8
      );
      return false;
    }

    let targetFloor;
    if (floorOverride != null) {
      const reqFloor = Math.max(1, Math.min(3, floorOverride));
      if (this.isViralStageClearedToday(reqFloor)) {
        const nextFl = this.getNextUnclearViralFloor() || 3;
        this.viralFloor = nextFl;
        this.sfx.click();
        this.showToast(
          isEn()
            ? `✓ Stage ${reqFloor} already cleared today (once daily). Advance to Stage ${nextFl}!`
            : `✓ 第 ${reqFloor} 关今日已破阵（每日限通一次），请挑战第 ${nextFl} 关！`,
          '#FFE88E',
          2.6
        );
        return false;
      }
      targetFloor = reqFloor;
    } else {
      targetFloor = this.getNextUnclearViralFloor() || 1;
    }

    this.mode = 'viral';
    this.viralFloor = targetFloor;
    this.provinceModalOpen = false;
    this.dailyLoginModalOpen = false;
    this.dailyModModalOpen = false;
    this.dailyRushModalOpen = false;
    this.settingsModalOpen = false;
    this.friendModalOpen = false;
    this._returnToDailyRushModal = false;
    this.viralLastGain = 0;
    this.startMatch();
    return true;
  }

  nextViralFloor() {
    this._ensureViralDayFresh();
    if (this.isViralAllClearedToday()) {
      return this.startViralRush();
    }
    const nextFl = this.getNextUnclearViralFloor() || Math.min(3, (this.viralFloor || 1) + 1);
    return this.startViralRush(nextFl);
  }

  _executeTacticNow(tacticId = 'godmode') {
    const p1 = this.fighters && this.fighters[0];
    const p2 = this.fighters && this.fighters[1];
    if (!p1 || p1.hp <= 0) return false;
    this.tacticsUsed.godmode = true;
    if (this.sfx.tacticBell) this.sfx.tacticBell();
    else this.sfx.parry();
    vibrate('heavy');

    // 1. 解除自身挨打/倒地硬直（即使正在被 AI 连击也能瞬间打断反打！）
    if (p1.state === 'hit' || p1.state === 'knockdown') {
      p1.state = 'idle';
      p1.stateTime = 0;
    }
    p1.hitChainCount = 0;
    p1.escapeBurstLock = 0.65;

    // 2. 5.0 秒战神金身（完全无敌 + 霸体免疫硬直 + 全攻击自带破防）
    p1.godModeTimer = 5.0;
    p1.invuln = Math.max(p1.invuln || 0, 5.0);
    p1.superArmor = true;

    // 3. 瞬回 25% 体力 + 补 50% 怒气，保证 5 秒内可直接放大招反杀且结束不猝死
    const heal = Math.round(p1.maxHp * 0.25);
    p1.hp = Math.min(p1.maxHp, p1.hp + heal);
    p1.rage = Math.min(p1.maxRage, p1.rage + Math.round(p1.maxRage * 0.50));

    // 4. 霸气金光震退贴脸强敌，立刻抢回主动权
    if (p2 && p2.hp > 0) {
      const pushDir = p2.x >= p1.x ? 1 : -1;
      const dist = Math.abs(p2.x - p1.x);
      if (dist < 280) {
        p2.vx = pushDir * 420;
        p2.x = Math.max(WORLD.leftWall + 16, Math.min(WORLD.rightWall - 16, p2.x + pushDir * 42));
        p2.comboCounter = 0;
        if (['attack', 'heavy', 'charge', 'skill1', 'skill2'].includes(p2.state)) {
          p2.state = 'hit';
          p2.stateTime = 0;
          p2.stateDur = 0.34;
        }
      }
    }

    this.shake(11, 0.24);
    this.flashAlpha = 0.24;
    this.spawnPetals(p1.x, p1.y - 80, '#FFE878', 22);
    this.spawnSparks(p1.x, p1.y - 82, '#FFF6B0', 26);
    this.spawnShockwave(p1.x, p1.y - 74, '#FFE066', 230);
    this.spawnShockwave(p1.x, p1.y - 74, '#FFFDF0', 140);
    this.spawnCallout(
      p1.x,
      p1.y - 212,
      isEn() ? '✦ 5s INVINCIBLE!' : '✦ 5秒无敌金身!',
      '#FFE878',
      25
    );
    return true;
  }

  useTactic(tacticId = 'godmode') {
    if (this.screen !== 'battle' || this.phase !== 'fighting' || this.paused) return false;
    if (this.adOverlay && this.adOverlay.active) return false;
    if (!this.tacticsUsed || this.tacticsUsed.godmode) return false;
    const p1 = this.fighters && this.fighters[0];
    if (!p1 || p1.hp <= 0) return false;

    const tac = VIRAL_TACTICS[0];
    if (this.isTacticRequiresAd()) {
      this.sfx.click();
      this._watchViralRewardedAd(
        isEn() ? `▶ Rewarded Ad · Unlock "${tac ? tac.en : '5s Invincible'}"` : `▶ 激励广告 · 激活「${tac ? tac.name : '战神金身 · 5秒无敌'}」`,
        isEn() ? (tac ? tac.descEn : 'Knockback + 5s Invincible & Guard Break!') : (tac ? `广告完毕即刻触发：${tac.desc}！` : '震退强敌 + 5秒无敌破防 + 回体力补怒！'),
        () => this._executeTacticNow('godmode')
      );
      return true;
    }
    return this._executeTacticNow('godmode');
  }

  // 绝境重振：对手保持当前体力，我方看广告满体力重整旗鼓继续迎战！
  acceptViralRevive() {
    if (this.phase !== 'reviveOffer' || this.viralReviveUsed) return false;
    const p2 = this.fighters && this.fighters[1];
    const bossPct = p2 && p2.maxHp > 0 ? Math.max(1, Math.round((p2.hp / p2.maxHp) * 100)) : 15;
    this.sfx.click();
    this._watchViralRewardedAd(
      isEn() ? '▶ Rewarded Ad · Second Wind Revive' : '▶ 激励广告 · 绝境重振中…',
      isEn() ? `Enemy stays at ${bossPct}% HP! Revive with Full HP & 55% Rage!` : `对手仍剩 ${bossPct}% 体力！重振后满状态并自带 55% 怒气！`,
      () => {
        const p1 = this.fighters && this.fighters[0];
        const boss = this.fighters && this.fighters[1];
        if (!p1) return;
        if (this.mode === 'roguelike') {
          this.rogueRevivesLeft = Math.max(0, (this.rogueRevivesLeft || 0) - 1);
        } else {
          this.viralReviveUsed = true;
        }
        this.viralReviveOffer = null;
        p1.hp = p1.maxHp;
        p1.rage = Math.min(p1.maxRage, Math.max(p1.rage, Math.round(p1.maxRage * 0.55)));
        p1.state = 'idle';
        p1.stateTime = 0;
        p1.invuln = 1.6;
        p1.shieldBuffTimer = 2.0;
        p1.superArmor = true;
        if (boss) {
          const pushDir = boss.x >= p1.x ? 1 : -1;
          boss.vx = pushDir * 360;
          boss.vy = -140;
          boss.state = 'hit';
          boss.stateTime = 0;
          boss.stateDur = 0.45;
        }
        this.phase = 'fighting';
        notifyPlatformGameplay('start');
        this.shake(14, 0.30);
        this.spawnShockwave(p1.x, p1.y - 70, '#FFE478', 210);
        this.spawnCallout(p1.x, p1.y - 175, isEn() ? 'SECOND WIND! FIGHT ON!' : '绝境重振！乘胜反击！', '#FFE878', 28);
        if (this.sfx.tacticBell) this.sfx.tacticBell();
        this.showToast(
          isEn() ? '★ Revived with Full HP + 55% Rage! Finish the boss!' : '★ 绝境重振成功！对手保持当前余力，一举破阵！',
          '#FFE88E',
          2.8
        );
      }
    );
    return true;
  }

  declineViralRevive() {
    if (this.phase !== 'reviveOffer') return false;
    this.viralReviveOffer = null;
    this.phase = 'fighting';
    const p1 = this.fighters && this.fighters[0];
    const p2 = this.fighters && this.fighters[1];
    if (p1) p1.hp = 0;
    if (p2) this._finishRound(p2, false, false);
    return true;
  }

  // =========================================================================
  // 无尽肉鸽「百将演武」：14张古代兵法词条构筑 + 刷新保底金紫 + 「全都要」激励广告！
  // =========================================================================
  startRoguelike() {
    this.mode = 'roguelike';
    this.rogueFloor = 1;
    this.rogueCards = {};
    this.rogueDraft = null;
    this.rogueHpRatio = 1.0;
    this.rogueRevivesLeft = 2;
    this.rogueTotalPts = 0;
    this.provinceModalOpen = false;
    this.complianceModalOpen = false;
    this.startMatch();
    return true;
  }

  getRogueMods() {
    return summarizeRogueMods(this.rogueCards || {});
  }

  getRogueEnemyProfile(floor = this.rogueFloor) {
    const fl = Math.max(1, floor || 1);
    const isBoss = fl % 3 === 0;
    return {
      floor: fl,
      isBoss,
      tag: isBoss ? `第 ${fl} 层 · 镇关大将` : `百将第 ${fl} 层`,
      tagEn: isBoss ? `Floor ${fl} · Gate Boss` : `Endless Floor ${fl}`,
      title: isBoss ? '镇关大将' : '百将演武',
      titleEn: isBoss ? 'Gate Boss' : 'Endless Duel',
      diff: fl <= 1 ? 1 : fl <= 3 ? 2 : 3,
      hpMult: +(0.78 + (fl - 1) * 0.22 + (isBoss ? 0.36 : 0)).toFixed(2),
      powerMult: +(0.76 + (fl - 1) * 0.11 + (isBoss ? 0.18 : 0)).toFixed(2),
      defMult: +(Math.max(0.68, 1.12 - (fl - 1) * 0.04 - (isBoss ? 0.08 : 0))).toFixed(2),
      skinIdx: isBoss ? 3 : Math.min(2, Math.floor((fl - 1) / 2)),
      bossRage: isBoss || fl >= 4,
      rageBurst: isBoss ? 50 : 32,
      roundsToWin: 1,
      rewardPts: isBoss ? 12 : 4,
      expReward: isBoss ? 60 : 25,
    };
  }

  _applyRogueCardEffect(cardId) {
    if (!this.rogueCards) this.rogueCards = {};
    this.rogueCards[cardId] = (this.rogueCards[cardId] || 0) + 1;
    if (cardId === 'vital') {
      this.rogueHpRatio = Math.min(1, (this.rogueHpRatio || 0.5) + 0.45);
    } else if (cardId === 'wushuang') {
      this.rogueHpRatio = Math.min(1, (this.rogueHpRatio || 0.5) + 0.25);
    }
  }

  pickRogueCard(cardId) {
    if (this.phase !== 'rogueDraft' || !this.rogueDraft) return false;
    const card = (this.rogueDraft.cards || []).find((c) => c.id === cardId);
    if (!card) return false;
    this._applyRogueCardEffect(card.id);
    this.rogueDraft = null;
    this.rogueFloor += 1;
    if (this.rogueFloor - 1 > this.rogueBestFloor) {
      this.rogueBestFloor = this.rogueFloor - 1;
    }
    this._saveViralState();
    if (this.sfx.tacticBell) this.sfx.tacticBell();
    this.showToast(
      isEn() ? `◆ Acquired [${card.nameEn || card.name}]! Advancing to Floor ${this.rogueFloor}!` : `◆ 获得兵法【${card.name}】！挺进第 ${this.rogueFloor} 层！`,
      card.color || '#FFE88E',
      2.4
    );
    this.startMatch();
    return true;
  }

  // 肉鸽激励广告①：看广告保底刷新 3 张高阶（必出紫/金）兵法卡！
  rerollRogueDraftWithAd() {
    if (this.phase !== 'rogueDraft' || !this.rogueDraft) return false;
    this.sfx.click();
    this._watchViralRewardedAd(
      isEn() ? '▶ Rewarded Ad · High-Tier Reroll' : '▶ 激励广告 · 刷新高阶神兵法',
      isEn() ? 'Guaranteed Epic or Legendary Art-of-War cards!' : '广告播放完毕保底刷新出【紫·奇谋 / 金·绝世】高阶兵法卡！',
      () => {
        if (!this.rogueDraft) return;
        this.rogueDraft.cards = rollRogueCards(this.rogueCards, this.rogueFloor, true);
        this.rogueDraft.rerolled = true;
        if (this.sfx.tacticBell) this.sfx.tacticBell();
        this.showToast(
          isEn() ? '✦ Rerolled! Guaranteed high-tier Tactics ready!' : '✦ 天机重演成功！已保底刷出高阶奇谋神卡！',
          '#FFE468',
          2.6
        );
      }
    );
    return true;
  }

  // 肉鸽激励广告②：看广告「全都要！」一次性收走全部 3 张兵法卡！
  takeAllRogueCardsWithAd() {
    if (this.phase !== 'rogueDraft' || !this.rogueDraft) return false;
    const cards = [...(this.rogueDraft.cards || [])];
    if (cards.length === 0) return false;
    this.sfx.click();
    this._watchViralRewardedAd(
      isEn() ? '▶ Rewarded Ad · Take ALL 3 Tactics!' : '▶ 激励广告 · 三张兵法全都要！',
      isEn() ? `Claim [${cards.map((c) => c.nameEn || c.name).join(' + ')}] all at once!` : `广告播放完毕直接将【${cards.map((c) => c.name).join(' + ')}】全部收入囊中！`,
      () => {
        cards.forEach((c) => this._applyRogueCardEffect(c.id));
        this.rogueDraft = null;
        this.rogueFloor += 1;
        if (this.rogueFloor - 1 > this.rogueBestFloor) {
          this.rogueBestFloor = this.rogueFloor - 1;
        }
        this._saveViralState();
        if (this.sfx.tacticBell) this.sfx.tacticBell();
        this.showToast(
          isEn() ? `★ Claimed ALL 3 Tactics! Charging into Floor ${this.rogueFloor}!` : `★ 三张神兵法全收！战力飙升，冲向第 ${this.rogueFloor} 层！`,
          '#FFE468',
          3.0
        );
        this.startMatch();
      }
    );
    return true;
  }

  // 结算页看广告让本局战区积分 ×3 倍！（支持全民破阵 & 无尽肉鸽）
  claimViralTripleScore() {
    if (this.screen !== 'result' || (this.mode !== 'viral' && this.mode !== 'roguelike') || this.viralTripleClaimed) return false;
    const isP1Win = !!(this.matchWinner && this.matchWinner.slot === 0);
    if (this.mode === 'viral' && !isP1Win) return false;
    const baseGain = this.mode === 'roguelike'
      ? Math.max(4, this.rogueTotalPts || this.viralLastGain || 4)
      : (this.viralLastGain || this.getViralProfile(this.viralFloor).rewardPts);
    const extraGain = baseGain * 2;
    const prov = VIRAL_PROVINCES.find((p) => p.id === this.viralProvinceId) || VIRAL_PROVINCES[0];
    const provLabel = isEn() ? (prov.en || prov.name) : prov.name;
    this.sfx.click();
    this._watchViralRewardedAd(
      isEn() ? `▶ Rewarded Ad · 3x Score (+${extraGain} Pts)` : `▶ 激励广告 · 战区积分 ×3（+${extraGain} 分）`,
      isEn() ? `Earn +${extraGain} bonus points for ${provLabel}!` : `广告播放完毕立刻为【${prov.name}】战区额外增加 +${extraGain} 分！`,
      () => {
        this.viralTripleClaimed = true;
        this.viralMyScore += extraGain;
        this.viralLastGain = baseGain * 3;
        this._saveViralState();
        if (this.sfx.tacticBell) this.sfx.tacticBell();
        this.showToast(
          isEn() ? `★ 3x Score Claimed! +${this.viralLastGain} Pts for ${provLabel}!` : `★ 积分已 ×3！为【${prov.name}】战区共加 +${this.viralLastGain} 分！`,
          '#88FFA8',
          3.2
        );
      }
    );
    return true;
  }

  // 微信/抖音 3 局 2 胜好友约战一键邀战 & 结算原房再战
  shareFriendInvite(platform = 'wechat') {
    const g1 = GENERAL_MAP[this.p1Id] || GENERALS[0];
    const st = this.stage || STAGES[0];
    const res = this.room.shareInvite(generalDisplayName(g1), st.name, platform, this.p1Id, this.stageId);
    const platName = platform === 'douyin' ? '抖音好友' : '微信好友';
    this.showToast(
      isEn()
        ? `✓ Invite link copied (Room ${res.code})! Share with a friend for Best-of-3!`
        : `✓ 已生成${platName} 3局2胜对战链接（房号 ${res.code}），粘贴发给好友即可开打！`,
      '#88FFA8',
      3.4
    );
    this.sfx.click();
    return res;
  }

  rematchOnline() {
    if (this.mode !== 'online') return this.startMatch();
    if (this.room.status === 'connected') {
      this.room.requestRematch();
      this.showToast(
        isEn() ? '⚔ Starting a fresh Best-of-3 friend duel!' : '⚔ 正在开启新一轮 3 局 2 胜好友对战！',
        '#FFE88E',
        2.2
      );
      return true;
    }
    this.openLobby();
    return false;
  }

  copyShareBoast() {
    const p1 = this.fighters[0];
    const p2 = this.fighters[1];
    const r = this.matchReport || { maxCombo: 0, parries: 0, beatPct: 88.8, perfectFlashes: 0, elapsed: 0 };
    const prov = VIRAL_PROVINCES.find((p) => p.id === this.viralProvinceId) || VIRAL_PROVINCES[0];
    const won = !!(this.matchWinner && this.matchWinner.slot === 0);
    const enemyHpPct = p2 && p2.maxHp > 0 ? Math.max(1, Math.round((p2.hp / p2.maxHp) * 100)) : 0;
    const heroRank = this.getHeroRank(this.p1Id);
    const en = isEn();
    const text = buildViralShareText({
      provinceName: en ? (prov.en || prov.name) : prov.name,
      heroName: p1 ? generalDisplayName(p1.data) : (en ? 'Guan Yu' : '关羽'),
      enemyName: p2 ? generalDisplayName(p2.data) : (en ? 'Qin Qiong' : '秦琼'),
      won,
      floor: this.mode === 'roguelike' ? this.rogueFloor : (this.mode === 'viral' ? this.viralFloor : 2),
      maxCombo: r.maxCombo || 0,
      parries: r.parries || 0,
      beatPct: r.beatPct || 88.8,
      enemyHpPct,
      perfectFlashes: r.perfectFlashes || 0,
      heroRankTitle: en ? heroRank.fullTitleEn : heroRank.fullTitle,
      elapsedSec: r.elapsed || this.matchElapsed || 0,
      mode: this.mode,
      rogueCardsCount: this.getRogueMods().totalCount,
      en,
    });
    this.sfx.click();
    copyTextUniversal(text);
    this.showToast(
      en ? '✅ Battle report copied! Share your high score!' : '✅ 微信群战书已复制！快发群里炫耀约战！',
      '#88FFA8',
      3.2
    );
    return text;
  }

  startMatch() {
    if ((this.mode === 'tower' && this.isTowerClearedToday()) || (this.mode === 'gauntlet' && this.isGauntletClearedToday())) {
      this.mode = 'ai';
      this.sfx.click();
      return;
    }
    this._ensureViralDayFresh();
    this.tacticsUsed = { godmode: false };
    this.viralLastGain = 0;
    this.viralLastExpGain = 0;
    this.viralRankUp = null;
    this.viralNewSpeedRecord = false;
    this.viralLastWasFirstClear = true;
    this.viralMilestoneSkin = null;
    this.bossEnraged = false;
    this.viralReviveUsed = false;
    this.viralReviveOffer = null;
    this.viralTripleClaimed = false;
    this._hadRewardedAdThisRound = false;
    this.rogueDraft = null;
    this.rogueImmortalUsed = false;
    this.lastUnlockedSkin = null;
    // Resolve random stage / P1 / P2 selections on match launch (联机模式严格锁定双方约定的名将与战场!)
    if (this.stageRandom && this.mode !== 'online') {
      const randStage = STAGES[Math.floor(Math.random() * STAGES.length)];
      this.stageId = randStage.id;
      this._seedAmbient();
    }
    // 每日挑战、爬塔、全民冲榜、无尽肉鸽、好友联机锁死当前出战名将
    if (this.p1Random && this.mode !== 'tower' && this.mode !== 'gauntlet' && this.mode !== 'viral' && this.mode !== 'roguelike' && this.mode !== 'online') {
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
    } else if (this.mode === 'roguelike') {
      const pool = GENERALS.filter((g) => g.id !== g1.id);
      const idx = ((this.rogueFloor - 1) * 5 + Math.floor(Math.random() * 3)) % pool.length;
      p2Id = (pool[idx] || GENERALS[0]).id;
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
    } else if (this.p2Random && this.mode !== 'online') {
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
    const rogueProf = this.mode === 'roguelike' ? this.getRogueEnemyProfile(this.rogueFloor) : null;
    const gauntletProf = this.mode === 'gauntlet' ? this.getGauntletProfile(this.gauntletFloor) : null;
    const aiDiffProf = this.mode === 'ai'
      ? (this.difficulty === 0
          ? { diff: 0, hpMult: 0.85, powerMult: 0.82, defMult: 1.08, skinIdx: 0 }
          : this.difficulty === 2
            ? { diff: 2, hpMult: 1.18, powerMult: 1.10, defMult: 0.94, skinIdx: Math.random() < 0.5 ? 2 : 3 }
            : { diff: 1, hpMult: 1.00, powerMult: 1.00, defMult: 1.00, skinIdx: 1 })
      : null;
    const aiSkinIdx = this.mode === 'ai'
      ? ((!this.p2Random && this.getSelectedSkin(p2Id) > 0) ? this.getSelectedSkin(p2Id) : (this.p2Random ? aiDiffProf.skinIdx : this.getSelectedSkin(p2Id)))
      : 0;
    let g2 = this.mode === 'viral'
      ? (this.viralFloor === 1 ? this.createSoldierForGeneral(bossBase) : applyGeneralSkin(bossBase, viralProf.skinIdx))
      : this.mode === 'roguelike'
        ? (this.rogueFloor === 1 ? this.createSoldierForGeneral(bossBase) : applyGeneralSkin(bossBase, rogueProf.skinIdx))
        : this.mode === 'tower'
          ? (this.towerFloor === 1 ? this.createSoldierForGeneral(bossBase) : applyGeneralSkin(bossBase, 1))
          : gauntletProf
            ? applyGeneralSkin(bossBase, gauntletProf.skinIdx)
            : this.mode === 'ai'
              ? applyGeneralSkin(bossBase, aiSkinIdx)
              : bossBase;

    const towerProf = this.mode === 'viral'
      ? viralProf
      : this.mode === 'roguelike'
        ? rogueProf
        : this.mode === 'tower'
          ? this.getTowerProfile(this.towerFloor)
          : gauntletProf || aiDiffProf;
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

    // 无尽肉鸽：叠加玩家肉鸽兵法最大气血与开局怒气加成！
    if (this.mode === 'roguelike') {
      const vitalStacks = (this.rogueCards && this.rogueCards.vital) || 0;
      const wsStacks = (this.rogueCards && this.rogueCards.wushuang) || 0;
      const hpBonusMult = 1 + vitalStacks * 0.20 + wsStacks * 0.25;
      const rm = this.getRogueMods();
      g1 = {
        ...g1,
        stats: {
          ...g1.stats,
          maxHp: Math.round(g1.stats.maxHp * hpBonusMult),
        },
        startRageBonus: (g1.startRageBonus || 0) + (rm.startRage || 0),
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
        detail: '攻+8% 体+6% 怒+15',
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
    notifyPlatformGameplay('start');
    this._startRound();
  }

  openLobby(inviteMode = false) {
    if (this.screen === 'battle') notifyPlatformGameplay('stop');
    this.paused = false;
    this.mode = 'online';
    this.lobbyInviteMode = !!inviteMode;
    this.provinceModalOpen = false;
    this.complianceModalOpen = false;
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
    this.bannerText = isEn() ? 'FIGHT!' : '决胜负！';
    this.bannerSub = isEn()
      ? `${generalDisplayName(this.fighters[0].data)}  VS  ${generalDisplayName(this.fighters[1].data)}`
      : `${this.fighters[0].data.name}  对决  ${this.fighters[1].data.name}`;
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
    // 无尽肉鸽跨层继承气血比例（保底 30% 防落地秒杀！）
    if (this.mode === 'roguelike' && this.rogueFloor > 1) {
      const keepRatio = Math.max(0.30, Math.min(1, this.rogueHpRatio || 1));
      this.fighters[0].hp = Math.max(1, Math.round(this.fighters[0].maxHp * keepRatio));
    }
    // 每日连签战气祝福：连签满 2/4/6 天+ 开局自动注入 +15%/+25%/+35% 怒气！
    if (this.mode === 'viral' || this.mode === 'roguelike') {
      const streakBonus = this.getLoginRageBonus();
      if (streakBonus.ragePct > 0) {
        const bonusRage = Math.round(this.fighters[0].maxRage * (streakBonus.ragePct / 100));
        this.fighters[0].rage = Math.min(this.fighters[0].maxRage, this.fighters[0].rage + bonusRage);
      }
    }
    this._resetPortraitCam = true;
    const startWeather = clampWeatherForStage(this.stage, this.weatherId);
    this.weather = startWeather;
    this.weatherShiftTimer = 15 + Math.random() * 7;
    this.weatherBanner = null;
    this.lightningAlpha = 0;
    this.fighters.forEach((f) => {
      f.weatherAffinity = getWeatherAffinity(f.data, startWeather);
      f.shieldBuffTimer = 0;
      f.godModeTimer = 0;
    });
    this._seedAmbient();
    const viralProfRound = this.mode === 'viral' ? this.getViralProfile(this.viralFloor) : null;
    this.timer = (viralProfRound && viralProfRound.roundTime) ? viralProfRound.roundTime : WORLD.roundTime;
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
      if (this.mode === 'viral' || this.mode === 'roguelike') {
        const en = isEn();
        const rp = this.mode === 'roguelike' ? this.getRogueEnemyProfile(this.rogueFloor) : null;
        const vp = this.mode === 'viral' ? this.getViralProfile(this.viralFloor) : null;
        const subTitle = this.mode === 'roguelike'
          ? (en ? `${rp.tagEn} · ${this.getRogueMods().totalCount} Tactics` : `${rp.tag} · 已叠 ${this.getRogueMods().totalCount} 张兵法`)
          : (en ? `${vp.titleEn} · ${vp.badgeEn}` : `${vp.title} · ${vp.badge}`);
        const dMod = this.getDailyModifierInfo();
        const streakBonus = this.getLoginRageBonus();
        if (en) {
          const rageTip = streakBonus.ragePct > 0 ? ` · ${streakBonus.shortEn}` : '';
          this.showToast(`⚡ Blessing [${dMod.nameEn}]: ${dMod.shortRuleEn}${rageTip}`, dMod.color || '#FFE878', 3.4);
        } else {
          const rageTip = streakBonus.ragePct > 0 ? ` · ${streakBonus.short}` : '';
          this.showToast(`⚡ 今日天命「${dMod.name}」：${dMod.shortRule}${rageTip}`, dMod.color || '#FFE878', 3.4);
        }
        this.introElapsed = 0;
        this.entranceAct = 'stride';
        this.phaseTimer = 1.62;
        this.fighters[0].x = p1Init;
        this.fighters[1].x = p2Init;
        this.fighters[0].state = 'walk';
        this.fighters[1].state = 'walk';
        this.introDialogue = null;
        this.bannerText = '';
        this.bannerSub = subTitle;
      } else {
        const en = isEn();
        this.introElapsed = 0;
        this.entranceAct = en ? 'stride' : 'establishing';
        this.phaseTimer = en ? 1.65 : 5.85;
        this.introDialogue = en ? null : getIntroDialogue(this.fighters[0].id, this.fighters[1].id);
        this.fighters[0].state = en ? 'walk' : 'idle';
        this.fighters[1].state = en ? 'walk' : 'idle';
        this.bannerText = '';
        if (this.mode === 'tower') {
          const boss = this.getDailyGeneral(this.p1Id);
          this.bannerSub = this.towerFloor === 1
            ? (en ? `Stage 1/2 · ${generalDisplayName(boss)}'s Vanguard` : `第 1 / 2 关 · ${boss.name}麾下先锋亲兵`)
            : (en ? `Stage 2/2 · Daily Boss ${generalDisplayName(boss)}` : `第 2 / 2 关 · 今日名将 ${boss.name}（极难）`);
        } else if (this.mode === 'gauntlet') {
          const gp = this.getGauntletProfile(this.gauntletFloor);
          this.bannerSub = en
            ? `6-Floor Tower ${this.gauntletFloor}/6 · ${gp.labelEn}`
            : `绝境爬塔 ${this.gauntletFloor}/6 关 · ${gp.label}`;
          if (!en && this.introDialogue && gp.quote) {
            this.introDialogue = [this.introDialogue[0], gp.quote];
          }
        } else {
          this.bannerSub = en
            ? `${generalDisplayName(this.fighters[0].data)}  VS  ${generalDisplayName(this.fighters[1].data)}`
            : `${this.fighters[0].data.name}  对决  ${this.fighters[1].data.name}`;
        }
      }
    } else {
      this.phase = 'intro';
      this.phaseTimer = 1.45;
      this.entranceAct = 'done';
      this.introDialogue = null;
      this.bannerText = isEn() ? `ROUND ${this.round}` : `第${this.round === 1 ? '一' : this.round === 2 ? '二' : '三'}局`;
      this.bannerSub = isEn() ? 'READY TO FIGHT' : '严阵以待';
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

    // 有限倒地追击（OTG）：玩家（slot===0）倒地时受100%安全保护；敌方（slot===1）倒地后半段/起身过程中允许玩家再追砍最多 2 刀！
    let isOtgHit = false;
    if (defender.state === 'knockdown') {
      const allowOtg = defender.slot === 1 && attacker.slot === 0 && defender.hp > 0 && defender.stateTime >= 0.14 && (defender.otgHitsTaken || 0) < 2;
      if (!allowOtg) return false;
      isOtgHit = true;
    }

    const hurt = getHurtbox(defender);
    // 追击倒地敌将时向下延展受击盒至地面，保证普攻与技能稳稳砍实绝不挥空
    if (isOtgHit) {
      hurt.y = Math.min(hurt.y, WORLD.groundY - 102);
      hurt.h = Math.max(hurt.h, 102);
    }
    if (!rectOverlap(box, hurt)) return false;

    // 5 秒战神金身：绝对无敌（连敌方大招必中也能完美金身免疫！）
    if (defender.godModeTimer > 0) {
      if (defender.evadeCooldown <= 0) {
        defender.evadeCooldown = 0.35;
        this.sfx.parry();
        this.spawnSparks(defender.x, defender.y - 78, '#FFF4B0', 14);
        this.spawnShockwave(defender.x, defender.y - 74, '#FFE066', 96);
        this.spawnCallout(defender.x, defender.y - 155, isEn() ? 'INVINCIBLE!' : '金身免疫!', '#FFE878', 22);
      }
      return false;
    }

    const isUltStrike = !!(opts.isUlt || attacker.state === 'ult');
    const ultSyn = isUltStrike ? attacker.ultSynergyType : null;
    const isSureHit = ultSyn === 'stunSureHit' || !!opts.sureHit;

    // Dash Evasion reward! (Skipped when Ult triggers Sure-Hit synergy, e.g. Xiang Yu stun -> Ult!)
    if (defender.invuln > 0 && !isSureHit) {
      if ((defender.state === 'dash' || defender.state === 'skill1' || defender.state === 'backstab') && defender.evadeCooldown <= 0) {
        defender.evadeCooldown = 0.45;
        defender.rage = Math.min(defender.maxRage, defender.rage + 10);
        this.sfx.evade();
        this.spawnShockwave(defender.x, defender.y - 70, '#E8DCBC', 85);
        this.spawnCallout(defender.x, defender.y - 155, isEn() ? 'DODGE!' : '闪避', '#EAF5FF', 22);
      }
      return false;
    }

    const hitX = (Math.max(box.x, hurt.x) + Math.min(box.x + box.w, hurt.x + hurt.w)) * 0.5;
    const hitY = (Math.max(box.y, hurt.y) + Math.min(box.y + box.h, hurt.y + hurt.h)) * 0.5;
    const pushDir = defender.x >= attacker.x ? 1 : -1;

    const dailyMod = (this.mode === 'viral' || this.mode === 'roguelike') ? this.getDailyModifierInfo() : null;
    const rogueMods = this.mode === 'roguelike' ? this.getRogueMods() : null;
    const isFlashStrike = !!(attacker.state === 'heavy' && attacker.chargePower >= 1.5);

    // Check Guard / Perfect Parry -> bypassed if breakGuard, 5s Godmode, Ult Synergy, or 雷霆一闪破防!
    const effectiveBreakGuard = !!opts.breakGuard || attacker.godModeTimer > 0 || ultSyn === 'armorBreak' || isSureHit || (rogueMods && attacker.slot === 0 && isFlashStrike && rogueMods.flashBreak);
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
      const parryRageBonus = (dailyMod && dailyMod.id === 'rageStorm' && defender.slot === 0) ? 36 : 20;
      defender.rage = Math.min(defender.maxRage, defender.rage + parryRageBonus);
      defender.counterReady = 1.25;
      this.blockPrompt = { slot: defender.slot, timer: 1.25, maxTimer: 1.25, perfect: true };
      defender.flashTimer = 0.18;
      attacker.vx = -pushDir * 190;
      // 每日天命「铁壁回春」或肉鸽「八卦金钟」：仅对我方玩家生效，完美弹反瞬回体力！
      let parryHealPct = 0;
      if (dailyMod && dailyMod.id === 'parryHeal' && defender.slot === 0) parryHealPct += 0.14;
      if (rogueMods && defender.slot === 0 && rogueMods.parryHealPct > 0) parryHealPct += rogueMods.parryHealPct;
      if (parryHealPct > 0 && defender.hp < defender.maxHp) {
        defender.hp = Math.min(defender.maxHp, defender.hp + Math.round(defender.maxHp * parryHealPct));
        this.spawnPetals(defender.x, defender.y - 80, '#58F0A8', 10);
      }
      this.spawnSparks(hitX, hitY, '#FFF2A6', 22);
      this.spawnShockwave(hitX, hitY, '#FFE484', 120);
      this.spawnCallout(
        hitX,
        hitY - 46,
        isEn() ? (parryHealPct > 0 ? 'PARRY + HEAL!' : 'PERFECT PARRY!') : (parryHealPct > 0 ? '完美弹反 · 回春!' : '完美格挡'),
        '#FFE484',
        26
      );
      vibrate('medium');
      return true;
    }

    // Historical armor defense mitigation + 3-way archetype counter + weather affinity + 6-type Ultimate Synergy + 爆款金刚盾/天命/肉鸽/狂暴
    const defMod = (defender.data.stats.defense ?? 1.0) * (defender.weatherAffinity ? defender.weatherAffinity.defMult : 1.0);
    const shieldMod = defender.shieldBuffTimer > 0 ? 0.55 : 1.0;
    const atkWeatherMod = attacker.weatherAffinity ? attacker.weatherAffinity.atkMult : 1.0;
    const counter = getCounterRelation(attacker.data, defender.data);
    const ultMod = opts.isUlt ? 1.45 : 1.0;
    const armorBreakBonus = defender.armorBreakTimer > 0 ? 1.15 : 1.0;
    const nextComboTier = getViralComboTier((attacker.comboCounter || 0) + 1);
    let viralComboMod = ((this.mode === 'viral' || this.mode === 'roguelike') && attacker.slot === 0 && nextComboTier) ? nextComboTier.dmgBonus : 1.0;
    if (dailyMod && dailyMod.id === 'comboWind' && attacker.slot === 0 && viralComboMod > 1) {
      viralComboMod = 1 + (viralComboMod - 1) * 1.9;
    }

    // 每日天命词条增伤（严格仅对我方玩家 slot===0 生效，绝不反向强化 Boss！）+ Boss 半血激昂增伤（读取关卡精细数值）
    let dailyDmgMod = 1.0;
    if (dailyMod && attacker.slot === 0) {
      if (dailyMod.id === 'shura') dailyDmgMod *= 1.35;
      if (dailyMod.id === 'desperate' && attacker.hp <= attacker.maxHp * 0.40) dailyDmgMod *= 1.40;
      if (dailyMod.id === 'flashGod' && isFlashStrike) dailyDmgMod *= 1.35;
    }
    const curBossCfg = this.mode === 'viral'
      ? this.getViralProfile(this.viralFloor)
      : this.mode === 'roguelike'
        ? this.getRogueEnemyProfile(this.rogueFloor)
        : null;
    const bossRageAtkMod = (this.bossEnraged && attacker.slot === 1) ? ((curBossCfg && curBossCfg.rageDmgBonus) || 1.14) : 1.0;

    // 无尽肉鸽 14 张兵法词条实战增伤/减伤/暴击聚合
    let rogueDmgMod = 1.0;
    let isRogueCrit = false;
    if (rogueMods) {
      if (attacker.slot === 0) {
        rogueDmgMod *= rogueMods.atkBonus;
        if (isUltStrike) rogueDmgMod *= rogueMods.ultBonus;
        if (isFlashStrike) rogueDmgMod *= rogueMods.flashBonus;
        if (rogueMods.comboStep > 0) rogueDmgMod *= (1 + Math.min(1.20, (attacker.comboCounter || 0) * rogueMods.comboStep));
        if (rogueMods.lowHpAtkBonus > 0 && attacker.hp <= attacker.maxHp * 0.45) rogueDmgMod *= (1 + rogueMods.lowHpAtkBonus);
        if (rogueMods.executeBonus > 0 && defender.hp <= defender.maxHp * 0.32) rogueDmgMod *= (1 + rogueMods.executeBonus);
        if (rogueMods.critChance > 0 && Math.random() < rogueMods.critChance) {
          isRogueCrit = true;
          rogueDmgMod *= rogueMods.critMult;
        }
      }
      if (defender.slot === 0 && rogueMods.dmgReduce > 0) {
        rogueDmgMod *= (1 - rogueMods.dmgReduce);
      }
    }

    const synergyMod = ultSyn === 'bleedBurst' ? 1.38
      : (ultSyn === 'stunSureHit' || ultSyn === 'armorBreak') ? 1.35
      : ultSyn === 'windShadow' ? 1.32
      : ultSyn === 'rageSteal' ? 1.30
      : ultSyn === 'lifeDrain' ? 1.28
      : 1.0;
    const otgMod = isOtgHit ? 0.78 : 1.0;
    const totalMod = defMod * shieldMod * counter.mult * ultMod * atkWeatherMod * armorBreakBonus * synergyMod * viralComboMod * dailyDmgMod * bossRageAtkMod * rogueDmgMod * otgMod;

    if (isBlocking) {
      if (defStat) defStat.blocks += 1;
      const reduced = Math.max(1, Math.round(opts.dmg * 0.20 * totalMod));
      defender.hp = Math.max(1, defender.hp - reduced);
      defender.rage = Math.min(defender.maxRage, defender.rage + ((dailyMod && dailyMod.id === 'rageStorm' && defender.slot === 0) ? 18 : 10));
      if (dailyMod && dailyMod.id === 'parryHeal' && defender.slot === 0 && defender.hp < defender.maxHp) {
        defender.hp = Math.min(defender.maxHp, defender.hp + Math.round(defender.maxHp * 0.05));
      }
      defender.counterReady = 0.95;
      this.blockPrompt = { slot: defender.slot, timer: 0.95, maxTimer: 0.95, perfect: false };
      defender.vx = pushDir * (opts.knockX * 0.35);
      attacker.rage = Math.min(attacker.maxRage, attacker.rage + (opts.rageGain ?? 5) * 0.5);
      this.sfx.block();
      this.hitstop = Math.max(this.hitstop, 0.045);
      this.spawnSparks(hitX, hitY, '#F2C97D', 10);
      this.spawnShockwave(hitX, hitY, '#A7C5DC', 68);
      return true;
    }

    // Clean hit (or Guard Break / Counter Hit / OTG Follow-up)
    const wasGuardBroken = defender.state === 'block' && effectiveBreakGuard;
    const dmg = Math.max(1, Math.round(opts.dmg * totalMod));
    defender.hp = Math.max(0, defender.hp - dmg);
    defender.flashTimer = 0.14;
    attacker.comboCounter += 1;
    attacker.comboDecay = isOtgHit ? 2.8 : (this.controlScheme === 'onehand' ? 2.65 : 2.2);
    if (isOtgHit) {
      this.spawnSparks(hitX, WORLD.groundY - 26, '#FFE878', 16);
      this.spawnShockwave(hitX, WORLD.groundY - 18, '#FFBA48', 95);
      this.spawnCallout(defender.x, defender.y - 122, isEn() ? 'FOLLOW-UP!' : '倒地追击!', '#FFE478', 23);
    }
    if (atkStat) {
      atkStat.totalDamage += dmg;
      if (attacker.comboCounter > atkStat.maxCombo) atkStat.maxCombo = attacker.comboCounter;
      if (wasGuardBroken) atkStat.guardBreaks += 1;
      if (ultSyn) atkStat.synergyHits += 1;
    }
    if (attacker.slot === 0 && attacker.comboCounter > this.viralBestCombo) {
      this.viralBestCombo = attacker.comboCounter;
    }

    const atkRageMult = ((dailyMod && dailyMod.id === 'rageStorm' && attacker.slot === 0) ? 2.0 : 1.0) * ((rogueMods && attacker.slot === 0) ? rogueMods.rageMult : 1.0);
    const defRageMult = (dailyMod && dailyMod.id === 'rageStorm' && defender.slot === 0) ? 2.0 : 1.0;
    attacker.rage = Math.min(attacker.maxRage, attacker.rage + (opts.rageGain ?? 7) * atkRageMult);
    defender.rage = Math.min(defender.maxRage, defender.rage + Math.min(18, dmg * 0.08 * defRageMult));

    // 肉鸽「玄甲反震」：受击反弹 30% 伤害给近身敌将！
    if (rogueMods && defender.slot === 0 && rogueMods.thornsPct > 0 && attacker.hp > 1) {
      const refDmg = Math.max(1, Math.round(dmg * rogueMods.thornsPct));
      attacker.hp = Math.max(1, attacker.hp - refDmg);
      attacker.vx = -pushDir * 165;
      this.spawnSparks(attacker.x, attacker.y - 80, '#B4D0FF', 8);
    }

    // 6-Type Small Skill -> Ultimate Synergy Link (精简为2字状态短词)
    if (!isUltStrike && (attacker.state === 'skill1' || attacker.state === 'skill2' || opts.isSkill)) {
      const syn = attacker.data.synergyType || 'armorBreak';
      attacker.ultLinkTimer = 6.0;
      if (syn === 'stunSureHit') {
        if (defender.stunMarkTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, isEn() ? 'STUN MARK' : '震慑', '#FFE484', 22);
        defender.stunMarkTimer = 6.0;
      } else if (syn === 'armorBreak') {
        if (defender.armorBreakTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, isEn() ? 'SUNDER' : '破甲', '#FF9E64', 22);
        defender.armorBreakTimer = 6.0;
      } else if (syn === 'rageSteal') {
        const stolen = Math.min(defender.rage, 18);
        defender.rage = Math.max(0, defender.rage - 18);
        attacker.rage = Math.min(attacker.maxRage, attacker.rage + Math.max(6, Math.round(stolen * 0.6)));
        if (defender.rageMarkTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, isEn() ? 'RAGE DRAIN' : '夺怒', '#7CE8FF', 22);
        defender.rageMarkTimer = 6.0;
      } else if (syn === 'lifeDrain') {
        if (defender.bloodMarkTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, isEn() ? 'SEALED' : '战印', '#7CF096', 22);
        defender.bloodMarkTimer = 6.0;
      } else if (syn === 'windShadow') {
        if (attacker.windTimer <= 0) this.spawnCallout(attacker.x, attacker.y - 165, isEn() ? 'GALE' : '疾风', '#D8A6FF', 22);
        attacker.windTimer = 6.0;
        attacker.cd.dash = 0;
      } else if (syn === 'bleedBurst') {
        if (defender.bleedTimer <= 0) this.spawnCallout(defender.x, defender.y - 165, isEn() ? 'REND' : '裂伤', '#FF6B78', 22);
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
    } else if (opts.heavy || isRogueCrit) {
      this.sfx.hitByArchetype(attacker.data.archetype, true);
      this.shake(11, 0.20);
      if (opts.isUlt) this.zoomPulse(1.06, 0.22, hitX, hitY);
      this.spawnInkBurst(hitX, hitY, isRogueCrit ? '#FFE468' : attacker.data.palette.glow, 18);
      this.spawnSparks(hitX, hitY, '#FCE39C', 14);
      vibrate('heavy');
    } else {
      this.sfx.hitByArchetype(attacker.data.archetype, false);
      this.shake(5, 0.10);
      this.spawnInkBurst(hitX, hitY, attacker.data.palette.glow, 8);
      this.spawnSparks(hitX, hitY, '#FCE39C', 7);
      vibrate('light');
    }

    // 五声音阶递增编钟连击爽音
    if (attacker.slot === 0 && attacker.comboCounter >= 2 && this.sfx.comboChime) {
      this.sfx.comboChime(attacker.comboCounter);
    }

    this.hitstop = Math.max(this.hitstop, opts.hitstop ?? 0.05);

    const hitTier = getViralComboTier(attacker.comboCounter);
    const en = isEn();
    if (wasGuardBroken) {
      this.spawnCallout(hitX, hitY - 40, en ? 'GUARD BREAK!' : '破防!', '#FF9060', 28);
    } else if (opts.isCounter) {
      this.spawnCallout(hitX, hitY - 40, en ? 'COUNTER!' : '弹反!', '#FFE484', 28);
    } else if (isRogueCrit) {
      this.spawnCallout(hitX, hitY - 46, en ? '⚡ CRIT!' : '⚡会心!', '#FFE468', 27);
    } else if (hitTier && (attacker.comboCounter === hitTier.min)) {
      this.spawnCallout(
        hitX,
        hitY - 48,
        en ? `${attacker.comboCounter} HIT · ${hitTier.labelEn}!` : `${attacker.comboCounter}连 · ${hitTier.label}!`,
        hitTier.color,
        27
      );
      if (attacker.comboCounter >= 8) {
        this.shake(10, 0.18);
        this.spawnShockwave(hitX, hitY, hitTier.color, 130);
      }
    } else if (counter.status === 'advantage' && (opts.heavy || opts.isUlt)) {
      this.spawnCallout(hitX, hitY - 40, en ? 'COUNTER!' : '克制!', '#FFE084', 24);
    } else if (attacker.comboCounter >= 3 && (attacker.comboCounter === 3 || attacker.comboCounter === 5 || attacker.comboCounter >= 7)) {
      this.spawnCallout(hitX, hitY - 44, en ? `${attacker.comboCounter} HITS!` : `${attacker.comboCounter}连击!`, '#FFE484', 24);
    }

    if (opts.heavy || opts.isCounter || opts.isUlt || isRogueCrit) {
      this.spawnShockwave(hitX, hitY, isRogueCrit ? '#FFE468' : opts.isCounter ? '#FFE484' : attacker.data.palette.glow, opts.isUlt ? 165 : 115);
    }

    // 技能原生汲气 + 肉鸽「青囊汲气」回复体力
    const totalLifesteal = (opts.lifesteal || 0) + ((rogueMods && attacker.slot === 0) ? rogueMods.lifesteal : 0);
    if (totalLifesteal > 0 && attacker.hp > 0 && attacker.hp < attacker.maxHp) {
      const heal = Math.max(1, Math.round(dmg * totalLifesteal));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      this.spawnPetals(attacker.x, attacker.y - 80, '#74F0A8', 6);
    }

    // Boss「斗志激昂」爆发（第2/3关 & 无尽肉鸽镇关大将：体力跌破50%瞬发霸体战吼 + 怒气暴涨 + 猛攻提升！）
    if (defender.slot === 1 && !this.bossEnraged && defender.hp > 0 && defender.hp <= defender.maxHp * 0.50) {
      const stageCfg = this.mode === 'viral'
        ? this.getViralProfile(this.viralFloor)
        : this.mode === 'roguelike'
          ? this.getRogueEnemyProfile(this.rogueFloor)
          : null;
      if (stageCfg && stageCfg.bossRage) {
        this.bossEnraged = true;
        defender.rage = Math.min(defender.maxRage, defender.rage + (stageCfg.rageBurst || 38));
        defender.shieldBuffTimer = (stageCfg.rageShieldDur != null) ? stageCfg.rageShieldDur : 1.6;
        defender.superArmor = true;
        this.shake(15, 0.32);
        this.flashAlpha = 0.28;
        this.spawnShockwave(defender.x, defender.y - 80, '#FF4838', 220);
        this.spawnCallout(defender.x, defender.y - 175, en ? '⚡ BOSS ENRAGED!' : '⚡ 名将斗志激昂！', '#FF6852', 28);
        if (this.sfx.drumStart) this.sfx.drumStart();
        this.showToast(
          en ? `⚡ ${generalDisplayName(defender.data)} ENRAGED! Use Parry & Tactics to counter!` : `⚡ ${defender.data.name} 触发斗志激昂！攻势猛增，善用弹反与锦囊破局！`,
          '#FF8668',
          2.6
        );
      }
    }

    // 记录玩家受击连段（满 2 刀可随时按弹反/闪避/绕背触发震气脱身，同时触发顶部金身危急高光提醒！）
    if (defender.slot === 0 && defender.hp > 0) {
      defender.hitChainCount = (defender.hitChainCount || 0) + 1;
      defender.hitChainResetTimer = 1.65;
    }

    // Apply knockback unless defender has super armor
    if (isOtgHit && defender.hp > 0) {
      // 有限倒地追击（最多 2 刀）：微弹反馈但不无限重置倒地，吃满 2 刀后立即接帅气受身翻滚起身！
      defender.otgHitsTaken = (defender.otgHitsTaken || 0) + 1;
      defender.vx = pushDir * 125;
      defender.vy = -125;
      defender.y = Math.min(defender.y, WORLD.groundY - 2);
      if (defender.otgHitsTaken >= 2) {
        defender.stateTime = Math.max(defender.stateTime, defender.stateDur - 0.08);
      }
    } else if (!defender.superArmor || defender.hp <= 0) {
      const weightMod = 1 / Math.max(0.2, defender.data.stats.weight || 1.0);
      const comboCount = attacker.comboCounter || 1;
      const kdThreshold = defender.slot === 0 ? 4 : 6;
      const forceKnockdown = !opts.isUlt && comboCount >= kdThreshold;
      defender.vx = pushDir * ((forceKnockdown ? Math.max(260, opts.knockX) : opts.knockX) * weightMod);
      if (opts.knockY < 0 || forceKnockdown) {
        defender.vy = (forceKnockdown ? Math.min(-250, opts.knockY || 0) : opts.knockY) * weightMod;
        defender.y = Math.min(defender.y, WORLD.groundY - 2);
      }
      if (defender.hp <= 0 || opts.knockY < -240 || forceKnockdown) {
        defender.state = 'knockdown';
        defender.stateTime = 0;
        defender.stateDur = defender.hp <= 0 ? 1.8 : (defender.slot === 1 ? 0.78 : 0.72);
        defender.otgHitsTaken = 0;
        defender.superArmor = false;
        if (forceKnockdown && defender.hp > 0) {
          this.spawnCallout(defender.x, defender.y - 150, en ? 'KNOCKDOWN!' : '倒地保护!', '#D8EEFF', 20);
        }
      } else {
        const stunScale = Math.max(0.55, 1 - Math.max(0, comboCount - 1) * 0.09);
        defender.state = 'hit';
        defender.stateTime = 0;
        defender.stateDur = (opts.hitstun ?? 0.24) * stunScale;
      }
    }

    if (defender.hp <= 0) {
      // 无尽肉鸽绝世金卡「九转回春」：危急濒危自动绝处回春并瞬回 45% 体力！
      if (defender.slot === 0 && rogueMods && rogueMods.hasImmortal && !this.rogueImmortalUsed) {
        this.rogueImmortalUsed = true;
        defender.hp = Math.max(1, Math.round(defender.maxHp * 0.45));
        defender.state = 'idle';
        defender.invuln = 1.4;
        defender.shieldBuffTimer = 1.6;
        defender.superArmor = true;
        this.shake(14, 0.26);
        this.spawnShockwave(defender.x, defender.y - 80, '#F6A8FF', 210);
        this.spawnCallout(defender.x, defender.y - 175, en ? '★ NINE-LIVES REVIVE!' : '★ 九转回春 · 绝处逢生!', '#F6A8FF', 28);
        if (this.sfx.tacticBell) this.sfx.tacticBell();
        return true;
      }

      // 全民破阵第2/3关 或 无尽肉鸽 濒危时，拦截进入「绝境重振」激励广告满态续战弹窗！
      const canOfferRevive = defender.slot === 0 && (
        (this.mode === 'viral' && this.viralFloor >= 2 && !this.viralReviveUsed) ||
        (this.mode === 'roguelike' && (this.rogueRevivesLeft || 0) > 0)
      );
      if (canOfferRevive) {
        defender.hp = 1;
        this.phase = 'reviveOffer';
        notifyPlatformGameplay('stop');
        const bossPct = attacker.maxHp > 0 ? Math.max(1, Math.round((attacker.hp / attacker.maxHp) * 100)) : 20;
        this.viralReviveOffer = {
          timer: 7.5,
          maxTimer: 7.5,
          bossHpPct: bossPct,
          bossName: generalDisplayName(attacker.data),
        };
        this.shake(10, 0.22);
        return true;
      }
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

    // 演武基准评定百分位（15.2% ~ 99.6%，单机估算参考）
    let beatPct;
    if (score >= 860) beatPct = 95.0 + Math.min(4.6, ((score - 860) / 138) * 4.6);
    else if (score >= 730) beatPct = 82.0 + ((score - 730) / 130) * 12.9;
    else if (score >= 600) beatPct = 66.0 + ((score - 600) / 130) * 15.9;
    else if (score >= 420) beatPct = 42.0 + ((score - 420) / 180) * 23.9;
    else beatPct = 15.2 + Math.max(0, (score - 80) / 340) * 26.5;
    beatPct = +Math.max(12.4, Math.min(99.6, beatPct)).toFixed(1);

    // 纯正古中国风战绩段位篆印（中英双语）
    const rank = score >= 860
      ? { title: '无双', titleEn: 'PEERLESS', seal: '尊', sealEn: 'S+', color: '#FFE478', desc: '冠绝群雄 · 威震九州', descEn: 'Unmatched mastery across the realm' }
      : score >= 730
        ? { title: '绝世', titleEn: 'MASTER',   seal: '雄', sealEn: 'S',  color: '#FF9448', desc: '运筹如神 · 势不可挡', descEn: 'Unstoppable momentum & technique' }
        : score >= 600
          ? { title: '骁勇', titleEn: 'VALIANT',  seal: '骁', sealEn: 'A',  color: '#7CE8D8', desc: '攻守兼备 · 名将风采', descEn: 'Balanced offense and sharp parries' }
          : score >= 420
            ? { title: '精锐', titleEn: 'VETERAN',  seal: '锐', sealEn: 'B',  color: '#C8DCFF', desc: '沉稳应战 · 锋芒初露', descEn: 'Solid discipline in battle' }
            : { title: '历战', titleEn: 'WARRIOR',  seal: '勇', sealEn: 'C',  color: '#D4BEA0', desc: '百战磨砺 · 再接再厉', descEn: 'Forged in battle—strike again!' };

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
    const en = isEn();
    const winName = generalDisplayName(winner.data);
    const koTitle = en
      ? (byTimeout ? 'TIME UP!' : byUlt ? 'ULTIMATE KO!' : hpPct < 0.15 ? 'CLUTCH KO!' : 'VICTORY!')
      : (byTimeout ? '鸣金收兵' : byUlt ? '绝技破阵！' : hpPct < 0.15 ? '绝境破阵！' : '破 阵！');
    const koSub = en
      ? (byTimeout ? `${winName} Wins by Decision` : `${winName} Claims Victory!`)
      : (byTimeout ? `${winner.data.name} 占先胜出` : `${winner.data.name} 一击定乾坤`);

    // 慢动作烈闪 + 古风「破阵！」巨字终结爆发
    this.koSlowmo = byTimeout ? 0.35 : 0.78;
    this.koFlash = {
      timer: byTimeout ? 0.85 : 1.15,
      maxTimer: byTimeout ? 0.85 : 1.15,
      isUlt: !!byUlt,
      title: koTitle,
      sub: koSub,
      seal: en ? (byTimeout ? 'TIME' : byUlt ? 'ULT' : 'KO') : (byTimeout ? '止' : byUlt ? '绝' : '破'),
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

    // 好友约战（online）与同屏（pvp）严格固定 3 局 2 胜；自由单挑（ai）默认 3 局 2 胜且可在开战前自由调整！
    const roundsNeeded = (this.mode === 'tower' || this.mode === 'viral' || this.mode === 'roguelike')
      ? 1
      : (this.mode === 'online' || this.mode === 'pvp')
        ? 2
        : this.mode === 'ai'
          ? (this.freeDuelRoundsToWin || 2)
          : this.mode === 'gauntlet'
            ? this.getGauntletProfile(this.gauntletFloor).roundsToWin
            : WORLD.roundsToWin;
    if (this.mode === 'online' && this.room.role === 'host' && winner.wins >= roundsNeeded) {
      this.room.sendMatchEnd(winner.slot, this.fighters[0].wins, this.fighters[1].wins);
    }
    this.crowdExcite[winner.slot] = 1.0;
    this.roundEndElapsed = 0;
    const isFastViralMode = this.mode === 'viral' || this.mode === 'roguelike';
    if (winner.wins >= roundsNeeded) {
      this.matchWinner = winner;
      this.matchReport = this._buildMatchReport(winner, hpPct);
      const p1HomeX = this.isPortraitMode ? 540 : 390;
      const p2HomeX = this.isPortraitMode ? 740 : 890;
      this.roundEndReturn = {
        active: true,
        delay: isFastViralMode ? 0.55 : 0.92,
        duration: isFastViralMode ? 0.35 : 0.48,
        captured: false,
        p1StartX: this.fighters[0].x,
        p2StartX: this.fighters[1].x,
        p1TargetX: p1HomeX,
        p2TargetX: p2HomeX,
        done: false,
      };
      const tierId = hpPct > 0.70 ? 'crush' : (hpPct < 0.15 ? 'narrow' : 'win');
      const enEndMap = {
        crush: ['None can withstand my blade today!', 'Your martial mastery is truly peerless!'],
        narrow: ['A razor-thin clash — victory by a hair!', 'One more heartbeat and the duel was mine!'],
        win: ['Well fought! Victory belongs to the bold!', 'A worthy duel — we shall cross blades again!'],
      };
      const endDialogue = en ? enEndMap[tierId] : getEndDialogue(tierId, winner.id, loser.id);
      const rogueWinFast = this.mode === 'roguelike' && winner.slot === 0;
      if (tierId === 'crush') {
        this.victoryTier = {
          id: 'crush',
          label: en ? 'DOMINANT WIN' : '威震三军',
          seal: en ? 'S+' : '威',
          color: '#FFE178',
          hpPct,
          respectQuote: endDialogue ? endDialogue[0] : 'An overwhelming triumph on the battlefield!',
          endDialogue,
          winnerSlot: winner.slot,
          loserSlot: loser.slot,
        };
        this.phaseTimer = rogueWinFast ? 1.45 : isFastViralMode ? 2.25 : (en ? 3.2 : 4.65);
      } else if (tierId === 'narrow') {
        const respectQuote = endDialogue ? (endDialogue[0] || getNarrowWinQuote(winner.id)) : 'A razor-thin victory snatched from the brink!';
        this.victoryTier = {
          id: 'narrow',
          label: en ? 'CLUTCH VICTORY' : '险中求胜',
          seal: en ? '!' : '险',
          color: '#7CE8D8',
          hpPct,
          respectQuote,
          endDialogue,
          winnerSlot: winner.slot,
          loserSlot: loser.slot,
        };
        this.phaseTimer = rogueWinFast ? 1.50 : isFastViralMode ? 2.35 : (en ? 3.3 : 4.85);
      } else {
        this.victoryTier = {
          id: 'win',
          label: en ? 'TRIUMPH' : '凯旋大胜',
          seal: en ? 'W' : '胜',
          color: '#E0B556',
          hpPct,
          respectQuote: endDialogue ? endDialogue[0] : 'Well fought—victory belongs to the bold!',
          endDialogue,
          winnerSlot: winner.slot,
          loserSlot: loser.slot,
        };
        this.phaseTimer = rogueWinFast ? 1.45 : isFastViralMode ? 2.25 : (en ? 3.2 : 4.65);
      }
      if (this.mode === 'ai' || this.mode === 'tower' || this.mode === 'gauntlet' || this.mode === 'viral' || this.mode === 'roguelike') {
        this.stats.matches += 1;
        if (winner.slot === 0) this.stats.wins += 1;
        saveLocal('mingjiang_stats', this.stats);
      }

      // 通用长线成长写入：连续破阵天数火焰 + 18名将独立官爵晋升
      const awardLongTermProgress = (expGain) => {
        const today = this._getTodayKey();
        if (this.viralLastWinDate !== today) {
          const d = new Date();
          d.setDate(d.getDate() - 1);
          const yKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          this.viralStreakDays = this.viralLastWinDate === yKey ? (this.viralStreakDays || 0) + 1 : 1;
          this.viralLastWinDate = today;
        }
        const prevExp = (this.viralHeroExp && this.viralHeroExp[this.p1Id]) || 0;
        const prevRank = getViralHeroRank(prevExp);
        const nextExp = prevExp + expGain;
        if (!this.viralHeroExp) this.viralHeroExp = {};
        this.viralHeroExp[this.p1Id] = nextExp;
        const nextRank = getViralHeroRank(nextExp);
        this.viralLastExpGain = expGain;
        this.viralRankUp = nextRank.level > prevRank.level ? nextRank : null;
      };

      if (this.mode === 'viral') {
        this._ensureViralDayFresh();
        if (winner.slot === 0) {
          const vp = this.getViralProfile(this.viralFloor);
          const floorIdx = Math.max(0, Math.min(2, (this.viralFloor || 1) - 1));
          const isFirstClear = !(this.viralFirstClearedToday && this.viralFirstClearedToday[floorIdx]);
          this.viralLastWasFirstClear = isFirstClear;
          this.viralMilestoneSkin = null;

          const gainPts = isFirstClear ? vp.rewardPts : (vp.repeatPts || Math.max(1, Math.round(vp.rewardPts * 0.3)));
          const gainExp = isFirstClear ? (vp.expReward || 25) : (vp.repeatExp || Math.max(8, Math.round((vp.expReward || 25) * 0.3)));
          this.viralLastGain = gainPts;
          this.viralMyScore += gainPts;
          awardLongTermProgress(gainExp);

          // 破阵速通纪录（第2/3关刷新个人最快通关秒数，复刷也能冲速通榜！）
          const sec = Math.max(1, Math.round(this.matchElapsed || 1));
          if (this.viralFloor >= 2 && (!this.viralBestClearSec || sec < this.viralBestClearSec)) {
            this.viralBestClearSec = sec;
            this.viralNewSpeedRecord = true;
          }

          if (!Array.isArray(this.viralFirstClearedToday) || this.viralFirstClearedToday.length !== 3) {
            this.viralFirstClearedToday = [false, false, false];
          }
          if (isFirstClear) {
            this.viralFirstClearedToday[floorIdx] = true;
            // 奖励分层防冲突：每日冲榜仅解锁 1/2 阶常规战甲/神兵皮肤；3 阶终极神装严格保留给「绝境爬塔 6 连胜」独占！
            if (this.viralFloor === 2) {
              const s = this._grantRandomNormalSkin('any', true);
              if (s) this.lastUnlockedSkin = s;
            } else if (this.viralFloor >= 3) {
              this.viralFullClearDays = (this.viralFullClearDays || 0) + 1;
              if (this.viralFullClearDays % 3 === 0) {
                const ms = this._grantRandomNormalSkin('any', true);
                if (ms) {
                  this.viralMilestoneSkin = ms;
                  this.lastUnlockedSkin = ms;
                } else {
                  // 全部 1/2 阶常规皮肤已集齐时自动补偿 +60 战区积分！
                  this.viralMyScore += 60;
                  this.viralLastGain += 60;
                }
              }
            }
          }

          if (this.viralFloor >= 3) {
            this.viralTodayClears += 1;
          }
        } else {
          this.viralLastGain = 0;
          this.viralLastWasFirstClear = false;
          this.viralMilestoneSkin = null;
        }
        this._saveViralState();
      } else if (this.mode === 'roguelike') {
        if (winner.slot === 0) {
          const rp = this.getRogueEnemyProfile(this.rogueFloor);
          this.viralMyScore += rp.rewardPts;
          this.rogueTotalPts = (this.rogueTotalPts || 0) + rp.rewardPts;
          this.viralLastGain = this.rogueTotalPts;
          if (this.rogueFloor > this.rogueBestFloor) {
            this.rogueBestFloor = this.rogueFloor;
          }
          awardLongTermProgress(rp.expReward || 25);
          // 跨层回血 +22%（保底留出肉鸽血线紧张感，激励玩家选回血卡或看广告！）
          const p1 = this.fighters[0];
          const curRatio = p1 && p1.maxHp > 0 ? p1.hp / p1.maxHp : 0.5;
          this.rogueHpRatio = Math.min(1, curRatio + 0.22);
        } else {
          this.viralLastGain = this.rogueTotalPts || 0;
          if (this.rogueFloor - 1 > this.rogueBestFloor) {
            this.rogueBestFloor = Math.max(0, this.rogueFloor - 1);
          }
        }
        this._saveViralState();
      } else if (this.mode === 'ai') {
        this.viralLastGain = 0;
        if (winner.slot === 0) {
          awardLongTermProgress((this.freeDuelRoundsToWin || 2) >= 2 ? 25 : 12);
          this._saveViralState();
        }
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

  _resolveBgmState() {
    if (this.adBlockingPause || this.privacyModalOpen || this.privacyDeclined || (this.adOverlay && this.adOverlay.active)) {
      return { scene: 'silent', intense: false };
    }
    if (this.screen === 'battle') {
      if (this.paused) return { scene: 'menu', intense: false };
      const isBossBattle =
        (this.mode === 'viral' && this.viralFloor >= 2) ||
        (this.mode === 'tower' && this.towerFloor >= 2) ||
        (this.mode === 'gauntlet' && this.gauntletFloor >= 5) ||
        (this.mode === 'roguelike' && this.rogueFloor % 3 === 0);
      const [p1, p2] = this.fighters || [];
      const lowHp = !!(p1 && p2 && (p1.hp / Math.max(1, p1.maxHp) < 0.30 || p2.hp / Math.max(1, p2.maxHp) < 0.30));
      const intense = this.phase === 'fighting' && (this.bossEnraged || lowHp || this.timer <= 15);
      return { scene: isBossBattle ? 'boss' : 'battle', intense };
    }
    return { scene: 'menu', intense: false };
  }

  update(rawDt) {
    if (this.adBlockingPause) return;
    const dt = Math.min(rawDt, 0.05);
    this.globalTime += dt;

    // 实时驱动纯 WebAudio 动态国风五声音阶 BGM（自动切曲 + 危急提速 + 大招 Ducking）
    const bgmInfo = this._resolveBgmState();
    this.sfx.updateBgm(dt, bgmInfo.scene, bgmInfo.intense);

    if (this.viralToast) {
      this.viralToast.timer -= dt;
      if (this.viralToast.timer <= 0) this.viralToast = null;
    }

    if (this.adOverlay && this.adOverlay.active) {
      this.adOverlay.timer -= dt;
      if (this.adOverlay.timer <= 0) {
        const cb = this.adOverlay.onComplete;
        this.adOverlay = null;
        this.sfx.setSystemMute('ad', false);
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

    // 残血续命倒计时弹窗阶段（冻结战斗物理，倒计时归零自动判负进结算）
    if (this.phase === 'reviveOffer') {
      if (this.viralReviveOffer) {
        this.viralReviveOffer.timer -= dt;
        if (this.viralReviveOffer.timer <= 0) {
          this.declineViralRevive();
        }
      }
      this._updateParticles(dt * 0.35);
      return;
    }

    // 无尽肉鸽「三选一兵法」选卡阶段（冻结战斗物理，等玩家选卡或点「全都要/刷新」广告！）
    if (this.phase === 'rogueDraft') {
      this._updateParticles(dt * 0.35);
      return;
    }

    if (this.phase === 'entrance') {
      this.introElapsed += dt;
      this.phaseTimer -= dt;
      const el = this.introElapsed;

      const p1Spot = this.isPortraitMode ? 520 : 360;
      const p2Spot = this.isPortraitMode ? 760 : 920;
      const p1Far = this.isPortraitMode ? 475 : 260;
      const p2Far = this.isPortraitMode ? 805 : 1020;

      if (this.mode === 'viral' || this.mode === 'roguelike' || isEn()) {
        // 爆款/肉鸽/英文版极速 1.62~1.65s 拔刃开阵：0~0.55s 踏步亮相，0.55~1.15s 齐亮神兵拔刃寒芒，1.15~1.65s 眼神对峙即刻开打！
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
        p1.x = p1Spot;
        p2.x = p2Spot;
        p1.facing = 1;
        p2.facing = -1;
        p1.state = 'idle';
        p2.state = 'idle';
        p1.stateTime = 0;
        p2.stateTime = 0;
        const en = isEn();
        const p1Name = generalDisplayName(p1.data);
        const p2Name = generalDisplayName(p2.data);
        if (this.mode === 'viral') {
          const vp = this.getViralProfile(this.viralFloor);
          this.phaseTimer = 0.45;
          this.bannerText = en ? 'FIGHT!' : '决胜负！';
          this.bannerSub = en ? `${vp.tagEn} · ${vp.titleEn}` : `${vp.tag} · ${vp.title}`;
          this.bannerColor = '#D93B2B';
        } else if (this.mode === 'roguelike') {
          const rp = this.getRogueEnemyProfile(this.rogueFloor);
          this.phaseTimer = 0.45;
          this.bannerText = en
            ? (rp.isBoss ? 'GATE BOSS!' : `FLOOR ${this.rogueFloor}!`)
            : (rp.isBoss ? '镇关大将！' : `第 ${this.rogueFloor} 层！`);
          this.bannerSub = en ? `${p1Name}  VS  ${p2Name}` : `${p1.data.name}  切磋  ${p2.data.name}`;
          this.bannerColor = rp.isBoss ? '#C624D4' : '#D93B2B';
        } else if (this.mode === 'online' || (this.mode === 'ai' && (this.freeDuelRoundsToWin || 2) >= 2) || this.mode === 'pvp') {
          this.phaseTimer = this.mode === 'online' ? 0.95 : 1.15;
          const rLbl = en
            ? (this.round === 1 ? 'ROUND 1' : this.round === 2 ? 'ROUND 2' : 'FINAL ROUND')
            : (this.round === 1 ? '第一局' : this.round === 2 ? '第二局' : '决胜局');
          this.bannerText = en ? `${rLbl} · BO3` : `${rLbl} · 3局2胜`;
          this.bannerSub = en
            ? `${p1Name}  VS  ${p2Name} (${p1.wins}:${p2.wins})`
            : `${p1.data.name}  VS  ${p2.data.name}（比分 ${p1.wins}:${p2.wins}）`;
          this.bannerColor = this.mode === 'online' ? '#7CE8A8' : '#E5BE6E';
        } else {
          this.phaseTimer = 1.18;
          this.bannerText = en ? 'ROUND 1' : '第一局';
          this.bannerSub = en ? `${p1Name}  VS  ${p2Name}` : `${p1.data.name}  对决  ${p2.data.name}`;
          this.bannerColor = '#E5BE6E';
        }
        this.sfx.drumStart();
      }
      this._updateParticles(dt);
      return;
    }

    // 联机客端（受邀好友）应用房主 20Hz 权威状态快照，确保双端血条/位置/3局2胜比分 100% 一致！
    if (this.mode === 'online' && this.room.status === 'connected' && this.room.role === 'guest') {
      const snap = this.room.consumeRemoteState();
      if (snap && Array.isArray(snap.f) && snap.f.length === 2) {
        this.timer = snap.t ?? this.timer;
        if (snap.rd && snap.rd !== this.round) {
          this.round = snap.rd;
        }
        p1.wins = snap.w0 ?? p1.wins;
        p2.wins = snap.w1 ?? p2.wins;
        if (snap.ph && snap.ph !== this.phase && snap.ph !== 'matchEnd') {
          this.phase = snap.ph;
          if (snap.bTxt !== undefined) this.bannerText = snap.bTxt;
          if (snap.bSub !== undefined) this.bannerSub = snap.bSub;
        }
        [p1, p2].forEach((f, idx) => {
          const d = snap.f[idx];
          if (!d) return;
          const dx = d[0] - f.x;
          f.x = Math.abs(dx) > 95 ? d[0] : f.x + dx * 0.55;
          f.y = Math.abs(d[1] - f.y) > 70 ? d[1] : f.y + (d[1] - f.y) * 0.55;
          f.vx = d[2];
          f.vy = d[3];
          f.facing = d[4];
          f.hp = d[5];
          f.maxHp = d[6];
          f.rage = d[7];
          if (f.state !== d[8]) {
            f.state = d[8];
            f.stateTime = d[9];
            f.stateDur = d[10];
          }
          f.comboCount = d[11] || 0;
          f.shieldBuffTimer = d[12] ? Math.max(f.shieldBuffTimer, 0.2) : 0;
        });
      }
    }

    if (this.phase === 'intro') {
      this.phaseTimer -= dt;
      const fightTxt = isEn() ? 'FIGHT!' : '决胜负！';
      if (this.phaseTimer <= 0.62 && this.bannerText !== fightTxt && this.mode !== 'roguelike') {
        const en = isEn();
        const p1Name = generalDisplayName(p1.data);
        const p2Name = generalDisplayName(p2.data);
        const isBo3Mode = this.mode === 'online' || this.mode === 'pvp' || (this.mode === 'ai' && (this.freeDuelRoundsToWin || 2) >= 2);
        this.bannerText = fightTxt;
        this.bannerSub = isBo3Mode
          ? (en ? `Best-of-3 · ${p1Name} (${p1.wins}) VS (${p2.wins}) ${p2Name}` : `3局2胜 · ${p1.data.name} (${p1.wins}) VS (${p2.wins}) ${p2.data.name}`)
          : (en ? `${p1Name}  VS  ${p2Name}` : `${p1.data.name}  对决  ${p2.data.name}`);
        this.bannerColor = '#D93B2B';
        this.sfx.drumStart();
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
        this.bannerText = '';
        if (p1.state === 'entrancePose') { p1.state = 'idle'; p1.stateTime = 0; }
        if (p2.state === 'entrancePose') { p2.state = 'idle'; p2.stateTime = 0; }
      }
    } else if (this.phase === 'fighting') {
      this.timer = Math.max(0, this.timer - dt);
      this.matchElapsed += dt;
      // 无尽肉鸽「轻功绝影」加速技能冷却缩减
      if (this.mode === 'roguelike') {
        const rm = this.getRogueMods();
        if (rm.cdScale < 0.99) {
          const extraCd = dt * (1 / rm.cdScale - 1);
          if (p1.cd.s1 > 0) p1.cd.s1 = Math.max(0, p1.cd.s1 - extraCd);
          if (p1.cd.s2 > 0) p1.cd.s2 = Math.max(0, p1.cd.s2 - extraCd);
        }
      }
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
      if (this.mode === 'ai' || this.mode === 'tower' || this.mode === 'gauntlet' || this.mode === 'viral' || this.mode === 'roguelike') {
        this.bot.update(p2, p1, dt, { enraged: this.bossEnraged });
      } else if (this.mode === 'online' && this.room.status === 'connected') {
        const remote = this.room.role === 'guest' ? p1 : p2;
        this.room.consumeRemoteInput(remote.input);
      }
      if (this.timer <= 0 && !(this.mode === 'online' && this.room.role === 'guest')) {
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
          // 无尽肉鸽赢层：原地弹出「兵法奇谋 · 三选一」构筑弹窗！
          if (this.mode === 'roguelike' && this.matchWinner.slot === 0) {
            const isBossFloor = this.rogueFloor % 3 === 0;
            this.phase = 'rogueDraft';
            this.rogueDraft = {
              cards: rollRogueCards(this.rogueCards, this.rogueFloor, isBossFloor),
              rerolled: false,
              bossBonus: isBossFloor,
            };
            this.sfx.victory();
            notifyPlatformGameplay('stop');
            notifyPlatformGameplay('happytime');
            return;
          }
          this.screen = 'result';
          this.phase = 'matchEnd';
          const localSlot = (this.mode === 'online' && this.room && this.room.role === 'guest') ? 1 : 0;
          const isLocalWin = this.matchWinner && this.matchWinner.slot === localSlot;
          if (isLocalWin) this.sfx.victory();
          else this.sfx.defeat();
          notifyPlatformGameplay('stop');
          if (isLocalWin) notifyPlatformGameplay('happytime');
        } else if (!(this.mode === 'online' && this.room.role === 'guest')) {
          this.round += 1;
          this._startRound();
        }
      }
    }

    // 终结慢动作物理缩放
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

module.exports = { DuelGame };
