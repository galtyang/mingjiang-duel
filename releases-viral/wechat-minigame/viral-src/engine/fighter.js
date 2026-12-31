// Core 2D Fighter state machine — zero DOM dependencies (WeChat Mini Game ready)
const { isEn } = require('../i18n/lang.js');

const WORLD = {
  width: 1280,
  height: 720,
  groundY: 505,
  leftWall: 108,
  rightWall: 1172,
  gravity: 1680,
  roundTime: 60, // seconds per round -> BO3 finishes naturally in 1-3 minutes
  roundsToWin: 2,
};

const SKILL_ARCHETYPE = {
  licunxiao: 'xiangyu',
  yangzaixing: 'yuefei',
  changyuchun: 'lvbu',
};

function createFighter(general, slot, x, facing) {
  return {
    id: general.id,
    slot, // 0 = P1, 1 = P2
    data: general,
    x,
    y: WORLD.groundY,
    vx: 0,
    vy: 0,
    facing, // 1 = right, -1 = left
    hp: general.stats.maxHp,
    maxHp: general.stats.maxHp,
    displayHp: general.stats.maxHp, // trailing damage bar
    rage: Math.max(0, Math.min(100, 22 + (general.startRageBonus || 0))), // start with momentum + stage affinity
    maxRage: 100,
    stageAffinity: general.stageAffinity || { status: 'neutral', short: '', color: '#C8B89A' },

    state: 'idle', // idle | walk | jump | block | dash | hit | knockdown | charge | attack | heavy | counter | skill1 | skill2 | ult | victory | defeat
    stateTime: 0,
    stateDur: 0,
    superArmor: false,
    invuln: 0,
    shieldBuffTimer: 0,
    godModeTimer: 0, // 5 秒战神金身无敌+破防倒计时
    parryWindow: 0,
    counterReady: 0, // > 0 after blocking/parrying: press attack to trigger golden riposte!
    evadeCooldown: 0,
    chargeTime: 0,
    chargeMax: 0.45,
    chargePower: 1.0,
    isBackstep: false,
    isSlide: false,
    flashTimer: 0,

    // Combo & anti-stunlock / OTG system
    comboStep: 0,
    comboQueued: false,
    comboWindow: 0,
    currentMove: null,
    moveHitSet: new Set(),
    hitIndex: 0,
    hitCount: 0,
    comboCounter: 0,
    comboDecay: 0,
    hitChainCount: 0,
    hitChainResetTimer: 0,
    escapeBurstCd: 0,
    escapeBurstLock: 0,
    backstabDir: facing,
    otgHitsTaken: 0,
    armorBreakTimer: 0,
    stunMarkTimer: 0,
    bleedTimer: 0,
    windTimer: 0,
    bloodMarkTimer: 0,
    rageMarkTimer: 0,
    ultLinkTimer: 0,
    ultSynergyType: null,
    plungeLanded: false,

    // Cooldowns
    cd: { dash: 0, s1: 0, s2: 0, backstab: 0 },

    // Secondary physics for cape / beard / tassel / ribbon
    sway: 0,
    swayVel: 0,
    animPhase: slot * 1.7,
    _poseCache: { ready: false },
    _clothPhys: null,
    _dustPuffs: [],
    _lastVisualPhys: null,
    _oppX: NaN,
    _oppY: NaN,
    afterimages: [],
    slashArcs: [],
    wins: 0,

    // Input snapshot
    input: {
      left: false,
      right: false,
      jump: false,
      crouch: false,
      block: false,
      attackPressed: false,
      attackHeld: false,
      dashPressed: false,
      s1Pressed: false,
      s2Pressed: false,
      ultPressed: false,
    },
  };
}

function resetFighterForRound(f, x, facing) {
  f.x = x;
  f.y = WORLD.groundY;
  f.vx = 0;
  f.vy = 0;
  f.facing = facing;
  f.hp = f.maxHp;
  f.displayHp = f.maxHp;
  // Keep 30% of previous round rage + stage affinity start bonus
  const baseStartRage = Math.max(8, 22 + (f.data.startRageBonus || 0));
  f.rage = Math.max(baseStartRage, Math.min(55, Math.round(f.rage * 0.45) + Math.max(0, f.data.startRageBonus || 0)));
  f.state = 'idle';
  f.stateTime = 0;
  f.stateDur = 0;
  f.superArmor = false;
  f.invuln = 0;
  f.shieldBuffTimer = 0;
  f.godModeTimer = 0;
  f.parryWindow = 0;
  f.counterReady = 0;
  f.evadeCooldown = 0;
  f.chargeTime = 0;
  f.chargePower = 1.0;
  f.isBackstep = false;
  f.isSlide = false;
  f.flashTimer = 0;
  f.comboStep = 0;
  f.comboQueued = false;
  f.comboWindow = 0;
  f.currentMove = null;
  f.moveHitSet.clear();
  f.hitIndex = 0;
  f.comboCounter = 0;
  f.comboDecay = 0;
  f.hitChainCount = 0;
  f.hitChainResetTimer = 0;
  f.escapeBurstCd = 0;
  f.escapeBurstLock = 0;
  f.backstabDir = facing;
  f.otgHitsTaken = 0;
  f.armorBreakTimer = 0;
  f.stunMarkTimer = 0;
  f.ultLinkTimer = 0;
  f.ultSynergyType = null;
  f.cd.dash = 0;
  f.cd.s1 = 0;
  f.cd.s2 = 0;
  f.cd.backstab = 0;
  f.afterimages = [];
  f.slashArcs = [];
  f._clothPhys = null;
  f._dustPuffs = [];
  f._lastVisualPhys = null;
  if (f._poseCache) f._poseCache.ready = false;
  else f._poseCache = { ready: false };
}

function getHurtbox(f) {
  const halfW = f.id === 'xiangyu' ? 40 : f.id === 'mulan' ? 30 : 34;
  const h = f.state === 'knockdown' ? 62 : f.state === 'crouch' ? 88 : f.id === 'xiangyu' ? 148 : 140;
  return {
    x: f.x - halfW,
    y: f.y - h,
    w: halfW * 2,
    h,
  };
}

function rectOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function addSlashArc(f, opts) {
  f.slashArcs.push({
    x: opts.x ?? f.x + f.facing * 26,
    y: opts.y ?? f.y - 82,
    facing: f.facing,
    radius: opts.radius ?? 95,
    startAngle: opts.startAngle ?? -1.2,
    endAngle: opts.endAngle ?? 0.9,
    color: opts.color ?? f.data.palette.glow,
    accent: opts.accent ?? f.data.palette.accent,
    life: opts.life ?? 0.22,
    maxLife: opts.life ?? 0.22,
    thickness: opts.thickness ?? 18,
    kind: opts.kind ?? 'arc', // arc | thrust | cross | ring
  });
}

function startComboAttack(f, step, game) {
  const combos = f.data.combos || [];
  const safeStep = Math.max(0, Math.min(combos.length - 1, step));
  const raw = combos[safeStep] || combos[0];
  const spd = (f.data.stats.attackSpeed || 1) * (f.windTimer > 0 ? 1.18 : 1.0);
  // Scale timing by historical weapon speed (faster generals wind up & recover noticeably quicker)
  const move = {
    ...raw,
    startup: raw.startup / spd,
    active: raw.active / spd,
    recovery: raw.recovery / spd,
  };
  f.state = 'attack';
  f.stateTime = 0;
  f.stateDur = move.startup + move.active + move.recovery;
  f.comboStep = safeStep;
  f.comboQueued = false;
  f.currentMove = move;
  f.moveHitSet.clear();
  f.superArmor = f.shieldBuffTimer > 0 || f.godModeTimer > 0;
  const isLast = safeStep === combos.length - 1;
  // 一指破阵爆款模式：短按「斩」时若距离稍远自动轻功疾步贴身，彻底告别新手挥空空气！
  let lungeVx = isLast ? 185 : raw.arc === 'thrust' ? 145 : 95;
  if (game && game.controlScheme === 'onehand' && f.slot === 0 && game.fighters && game.fighters[1]) {
    const opp = game.fighters[1];
    const dx = opp.x - f.x;
    const dist = Math.abs(dx);
    if (dist > 118 && dist < 330) {
      f.facing = dx >= 0 ? 1 : -1;
      lungeVx = Math.min(460, Math.max(lungeVx, dist * 2.05));
      f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, state: 'dash', animPhase: f.animPhase, life: 0.16, maxLife: 0.16 });
    }
  }
  f.vx = f.facing * lungeVx;
  game.sfx.whooshByArchetype(f.data.archetype, isLast);
}

function startPlungeAttack(f, game) {
  f.state = 'plunge';
  f.stateTime = 0;
  f.stateDur = 0.85;
  f.plungeLanded = false;
  f.moveHitSet.clear();
  f.comboStep = 0;
  f.comboWindow = 0;
  f.vy = Math.max(f.vy, 920);
  f.vx = f.facing * 145;
  f.superArmor = f.shieldBuffTimer > 0 || f.godModeTimer > 0;
  addSlashArc(f, {
    radius: 108,
    startAngle: -0.35,
    endAngle: 1.55,
    thickness: 22,
    life: 0.28,
    color: f.data.palette.glow,
    kind: 'arc',
  });
  game.sfx.whooshByArchetype(f.data.archetype, true);
}

function startHeavyAttack(f, chargeTime, game) {
  const spd = f.data.stats.attackSpeed || 1;
  const norm = Math.min(1.05, Math.max(0, chargeTime / Math.max(0.5, f.chargeMax || 0.72)));
  // 鎏金完美蓄力区间 [0.56, 0.88]：精准松手爆发「天地一闪 · 完美破防」
  const isPerfectFlash = norm >= 0.56 && norm <= 0.88;
  const full = isPerfectFlash || chargeTime >= f.chargeMax - 0.02;
  const ratio = Math.min(1, Math.max(0, (chargeTime - 0.22) / (f.chargeMax - 0.22)));
  f.chargePower = isPerfectFlash ? 1.68 : (1.0 + ratio * 0.35);
  f.isPerfectFlashMove = isPerfectFlash;
  f.state = 'heavy';
  f.stateTime = 0;
  f.stateDur = (isPerfectFlash ? 0.46 : 0.54) / Math.max(0.75, spd * 0.92);
  f.superArmor = true;
  if (isPerfectFlash) f.invuln = Math.max(f.invuln, 0.24);
  f.moveHitSet.clear();
  f.comboWindow = 0;
  f.comboStep = 0;
  f.vx = f.facing * (isPerfectFlash ? 495 : full ? 360 : 280);
  if (isPerfectFlash) {
    f.rage = Math.min(f.maxRage, f.rage + 16);
    if (game.matchStats && game.matchStats[f.slot]) {
      game.matchStats[f.slot].perfectFlashes = (game.matchStats[f.slot].perfectFlashes || 0) + 1;
    }
    if (game.sfx.perfectFlash) game.sfx.perfectFlash();
    else game.sfx.whooshByArchetype(f.data.archetype, true);
    game.hitstop = Math.max(game.hitstop, 0.08);
    game.flashAlpha = Math.max(game.flashAlpha, 0.34);
    game.zoomPulse(1.11, 0.28, f.x + f.facing * 50, f.y - 80);
    game.spawnShockwave(f.x, f.y - 72, '#FFE878', 170);
    game.spawnSparks(f.x + f.facing * 26, f.y - 76, '#FFFCE0', 22);
    game.spawnCallout(f.x, f.y - 172, isEn() ? '⚡ FLASH-SLASH!' : '⚡ 完美一闪!', '#FFE870', 32);
  } else {
    game.sfx.whooshByArchetype(f.data.archetype, true);
    game.spawnCallout(f.x, f.y - 165, isEn() ? (full ? 'FULL GUARD BREAK' : 'HEAVY BREAK') : (full ? '蓄力破防' : '破防重击'), full ? '#FFE484' : '#FF8C52', full ? 26 : 22);
    if (full) {
      game.spawnShockwave(f.x, f.y - 70, '#FFE484', 120);
    }
  }
}

function startCounter(f, opp, game) {
  f.state = 'counter';
  f.stateTime = 0;
  f.stateDur = 0.44;
  f.counterReady = 0;
  f.superArmor = true;
  f.invuln = 0.22;
  f.moveHitSet.clear();
  f.facing = opp.x >= f.x ? 1 : -1;
  f.vx = f.facing * 480;
  f.rage = Math.min(f.maxRage, f.rage + 14);
  game.sfx.counterSlash();
  game.zoomPulse(1.09, 0.28, (f.x + opp.x) * 0.5, f.y - 80);
  game.flashAlpha = Math.max(game.flashAlpha, 0.28);
  game.spawnShockwave(f.x, f.y - 70, '#FFE484', 150);
  game.spawnCallout(f.x, f.y - 165, isEn() ? 'PARRY!' : '弹反!', '#FFE484', 28);
}

// Weapon Deflect / Clash Break: rapidly press Attack after blocking to cross-clash & push both generals apart to reset neutral!
function triggerWeaponDeflect(f, opp, game) {
  f.counterReady = 0;
  if (game.blockPrompt && game.blockPrompt.slot === f.slot) {
    game.blockPrompt = null;
  }

  const sepDir = opp.x === f.x ? f.facing : (opp.x > f.x ? 1 : -1);
  const midX = (f.x + opp.x) * 0.5;
  const midY = Math.min(f.y, opp.y) - 84;

  // Defender springs cleanly back with brief invulnerability & rage bonus
  f.state = 'dash';
  f.isBackstep = true;
  f.stateTime = 0;
  f.stateDur = 0.28;
  f.invuln = 0.34;
  f.superArmor = false;
  f.facing = sepDir;
  f.vx = -sepDir * 680;
  f.vy = 0;
  f.rage = Math.min(f.maxRage, f.rage + 12);

  // Attacker's weapon is deflected wide open and pushed far back to reset neutral
  if (opp.state !== 'ult') {
    opp.state = 'hit';
    opp.stateTime = 0;
    opp.stateDur = 0.30;
    opp.invuln = 0.32;
    opp.superArmor = false;
    opp.comboStep = 0;
    opp.comboQueued = false;
    opp.vx = sepDir * 780;
    opp.vy = 0;
  }

  // Dramatic metallic clash visual + audio feedback at weapon midpoint!
  game.clashFlash = { x: midX, y: midY, timer: 0.36, maxTimer: 0.36 };
  game.sfx.parry();
  game.sfx.counterSlash();
  game.hitstop = Math.max(game.hitstop, 0.14);
  game.shake(12, 0.24);
  game.zoomPulse(1.08, 0.26, midX, midY);
  game.flashAlpha = Math.max(game.flashAlpha, 0.26);
  game.spawnSparks(midX, midY, '#FFF4B8', 28);
  game.spawnShockwave(midX, midY, '#FFE484', 185);
  game.spawnShockwave(midX, midY, '#FFFFFF', 110);
  game.spawnDust(f.x, WORLD.groundY, 8, -sepDir);
  game.spawnDust(opp.x, WORLD.groundY, 10, sepDir);
  game.spawnCallout(midX, midY - 46, isEn() ? 'DEFLECT!' : '架开!', '#FFE68A', 34);
}

function startSkill(f, slot, opponent, game) {
  const id = SKILL_ARCHETYPE[f.id] || f.id;
  f.moveHitSet.clear();
  f.hitIndex = 0;
  f.stateTime = 0;
  f.comboQueued = false;
  f.superArmor = false;
  f.counterReady = 0;

  if (slot === 's1') {
    f.state = 'skill1';
    f.cd.s1 = f.data.skills.s1.cd;
    f.rage = Math.min(f.maxRage, f.rage + 8);
    if (id === 'xiangyu') {
      // 破釜沉舟: heavy armored bull-charge + guard-breaking earth cleave
      f.stateDur = 0.76;
      f.superArmor = true;
      f.vx = f.facing * 520;
      game.sfx.whoosh(true);
      game.spawnDust(f.x, WORLD.groundY, 10, -f.facing);
    } else if (id === 'guanyu') {
      // 拖刀计: deliberate retreat glint bait -> explosive lunging crescent crit
      f.stateDur = 0.84;
      f.vx = -f.facing * 290;
      game.sfx.whoosh(false);
    } else if (id === 'yuefei') {
      // 回马枪: swift cross-up dash BEHIND opponent + armor-piercing thrust
      f.stateDur = 0.70;
      f.invuln = 0.30;
      f.vx = f.facing * 560;
      game.sfx.dash();
    } else if (id === 'mulan') {
      // 疾风掠影: ultra-fast invincible petal-dash cleaving through + whipping roundhouse kick
      f.stateDur = 0.66;
      f.invuln = 0.36;
      f.vx = f.facing * 720;
      game.sfx.evade();
      game.spawnPetals(f.x, f.y - 75, '#E65248', 12);
    } else if (id === 'lvbu') {
      // 戟破千军: armored blitz charge + massive halberd cleave
      f.stateDur = 0.72;
      f.superArmor = true;
      f.vx = f.facing * 600;
      game.sfx.whoosh(true);
      game.spawnSparks(f.x, f.y - 70, '#FF385C', 10);
    } else if (id === 'huoqubing') {
      // 千里奔袭: high-speed invincible cavalry charge + return pierce
      f.stateDur = 0.66;
      f.invuln = 0.34;
      f.vx = f.facing * 700;
      game.sfx.evade();
      game.spawnPetals(f.x, f.y - 78, '#FF9E36', 10);
    } else if (id === 'baiqi') {
      // 杀神斩: heavy armor-breaking lifesteal greatsword cleave
      f.stateDur = 0.74;
      f.superArmor = true;
      f.vx = f.facing * 310;
      game.sfx.whoosh(true);
    } else if (id === 'muguiying') {
      // 梨花枪影: fires 3 fast pear-blossom spear energy bolts
      f.stateDur = 0.56;
      f.vx = -f.facing * 120;
      game.sfx.whoosh(false);
      game.spawnPetals(f.x + f.facing * 45, f.y - 82, '#F05E7C', 12);
    } else if (id === 'qinqiong') {
      // 撒手锏: lunging hurled golden tiger-mace strike (remote guard-break)
      f.stateDur = 0.62;
      f.superArmor = true;
      f.vx = f.facing * 180;
      game.sfx.whoosh(true);
      game.spawnSparks(f.x + f.facing * 40, f.y - 82, '#FFD04A', 12);
    } else if (id === 'xinqiji') {
      // 醉里挑灯: 举葫芦仰头饮酒(0~0.24s) -> 醉步斜挑刺出暖金灯火剑气(0.26s)
      f.stateDur = 0.68;
      f.vx = -f.facing * 55;
      game.sfx.click();
      game.spawnSparks(f.x + f.facing * 10, f.y - 96, '#FFD26A', 6);
    } else if (id === 'hanxin') {
      // 十面埋伏: 挥举金色令旗点地召唤青金伏兵剑柱
      f.stateDur = 0.58;
      f.vx = -f.facing * 80;
      game.sfx.whoosh(false);
    } else if (id === 'qijiguang') {
      // 火龙出水: 架起火龙筒齐射大明烈焰火箭弹
      f.stateDur = 0.58;
      f.vx = -f.facing * 100;
      game.sfx.whoosh(true);
      game.spawnSparks(f.x + f.facing * 50, f.y - 84, '#FF8444', 12);
    } else if (id === 'zhaokuangyin') {
      // 盘龙扫宇: 盘龙金棍旋风横扫接霸气战靴正蹬夺怒
      f.stateDur = 0.72;
      f.superArmor = true;
      f.vx = f.facing * 230;
      game.sfx.whoosh(true);
      game.spawnSparks(f.x + f.facing * 42, f.y - 76, '#FFE26A', 10);
    } else if (id === 'liguang') {
      // 大漠追风: 猿臂满弓连珠疾射三支破风金箭
      f.stateDur = 0.66;
      f.vx = -f.facing * 70;
      game.sfx.whoosh(false);
    } else if (id === 'xuerengui') {
      // 龙门破阵: 背负画戟举起震天弓满月蓄力射出寒星破甲箭
      f.stateDur = 0.66;
      f.vx = -f.facing * 60;
      game.sfx.whoosh(false);
      game.spawnSparks(f.x + f.facing * 36, f.y - 88, '#9BE6FF', 8);
    }
  } else if (slot === 's2') {
    f.state = 'skill2';
    f.cd.s2 = f.data.skills.s2.cd;
    f.rage = Math.min(f.maxRage, f.rage + 10);
    if (id === 'xiangyu') {
      // 力拔山兮: 收戟沉腰霸王重铁拳砸地起手 -> 拔戟高跃重砸裂地(李存孝保持疾冲飞膝连扣)
      if (f.id === 'licunxiao') {
        f.stateDur = 0.88;
        f.superArmor = true;
        f.vx = f.facing * 360;
      } else {
        f.stateDur = 0.98;
        f.superArmor = true;
        f.vx = f.facing * 190;
      }
      game.sfx.whoosh(true);
    } else if (id === 'guanyu') {
      // 单刀赴会: wide spinning jade vortex pulling opponent in + heavy cleave
      f.stateDur = 0.86;
      f.vx = f.facing * 240;
      game.sfx.whoosh(true);
    } else if (id === 'yuefei') {
      // 满江红: 岳家崩拳+贴身飞膝破甲起手，接沥泉神枪梅花连刺
      f.stateDur = 0.94;
      f.vx = f.facing * 200;
      game.sfx.whoosh(false);
      game.spawnPetals(f.x + f.facing * 40, f.y - 80, '#C83B33', 10);
    } else if (id === 'mulan') {
      // 万里戎机: 收刃凌空二连旋风腿踢浮空 -> 空中展开双刃十字坠地裂纹
      f.stateDur = 0.86;
      f.vy = -510;
      f.vx = f.facing * 260;
      game.sfx.whoosh(false);
    } else if (id === 'lvbu') {
      // 无双乱舞: 三段回旋戟岚穿插凌厉旋风高踢
      f.stateDur = 0.88;
      f.superArmor = true;
      f.vx = f.facing * 260;
      game.sfx.whoosh(true);
    } else if (id === 'huoqubing') {
      // 横扫漠北: soaring desert-gold whirlwind lance combo
      f.stateDur = 0.82;
      f.vy = -480;
      f.vx = f.facing * 300;
      game.sfx.whoosh(false);
    } else if (id === 'baiqi') {
      // 长平合围: 双手反握重剑垂直插地唤起双侧秦军剑柱夹击
      f.stateDur = 0.84;
      f.superArmor = true;
      f.vx = f.facing * 120;
      game.sfx.whoosh(true);
    } else if (id === 'muguiying') {
      // 降龙破阵: 梨花旋风枪舞穿插回旋侧鞭腿破甲
      f.stateDur = 0.82;
      f.vx = f.facing * 200;
      game.sfx.whoosh(true);
      game.spawnPetals(f.x, f.y - 75, '#F05E7C', 16);
    } else if (id === 'qinqiong') {
      // 门神镇岳: heavy twin-mace thunder ground slam
      f.stateDur = 0.82;
      f.superArmor = true;
      f.vy = -420;
      f.vx = f.facing * 220;
      game.sfx.whoosh(true);
    } else if (id === 'xinqiji') {
      // 破阵子: 50-rider swift cyan-gold afterimage triple thrust
      f.stateDur = 0.80;
      f.invuln = 0.22;
      f.vx = f.facing * 420;
      game.sfx.evade();
      game.spawnPetals(f.x, f.y - 75, '#46D4C4', 10);
    } else if (id === 'hanxin') {
      // 背水一战: invincible forward dash slash + azure wave
      f.stateDur = 0.72;
      f.invuln = 0.34;
      f.vx = f.facing * 640;
      game.sfx.evade();
    } else if (id === 'qijiguang') {
      // 鸳鸯阵斩: 前段收刀《拳经》冲拳+扫堂正蹬破防，末段拔刀居合斩收尾
      f.stateDur = 0.86;
      f.vx = f.facing * 270;
      game.sfx.whoosh(true);
    } else if (id === 'zhaokuangyin') {
      // 太祖长拳: 真实背负盘龙金棍！双拳连环奔雷冲拳->冲天炮拳->腾空二起脚旋风飞踢
      f.stateDur = 0.94;
      f.superArmor = true;
      f.vx = f.facing * 280;
      game.sfx.whoosh(true);
      game.spawnDust(f.x, WORLD.groundY, 8, -f.facing);
    } else if (id === 'liguang') {
      // 飞将回马: 轻身向后滑步腾跃，空中扭身反手满弓连射两支回马金箭
      f.stateDur = 0.74;
      f.invuln = 0.26;
      f.vx = -f.facing * 440;
      f.vy = -250;
      game.sfx.evade();
      game.spawnDust(f.x, WORLD.groundY, 7, f.facing);
    } else if (id === 'xuerengui') {
      // 白袍惊幽: 白袍疾闪贯阵突进，方天画戟二连挑飞破甲
      f.stateDur = 0.80;
      f.invuln = 0.24;
      f.vx = f.facing * 500;
      game.sfx.evade();
      game.spawnSparks(f.x + f.facing * 35, f.y - 75, '#A8ECFF', 10);
    }
  } else if (slot === 'ult') {
    f.state = 'ult';
    f.rage = 0;
    f.invuln = 0.88;
    f.superArmor = true;
    f.stateDur = 1.54;
    f.vx = 0;
    const syn = f.data.synergyType || 'armorBreak';
    const hasSynergy = (
      (syn === 'stunSureHit' && opponent && (opponent.stunMarkTimer > 0 || f.ultLinkTimer > 0)) ||
      (syn === 'armorBreak' && opponent && (opponent.armorBreakTimer > 0 || f.ultLinkTimer > 0)) ||
      (syn === 'rageSteal' && opponent && (opponent.rageMarkTimer > 0 || f.ultLinkTimer > 0)) ||
      (syn === 'lifeDrain' && opponent && (opponent.bloodMarkTimer > 0 || f.ultLinkTimer > 0)) ||
      (syn === 'windShadow' && (f.windTimer > 0 || f.ultLinkTimer > 0)) ||
      (syn === 'bleedBurst' && opponent && (opponent.bleedTimer > 0 || f.ultLinkTimer > 0))
    );
    if (hasSynergy) {
      f.ultSynergyType = syn;
      f.ultLinkTimer = 0;
      if (opponent) {
        opponent.stunMarkTimer = 0;
        opponent.armorBreakTimer = 0;
        opponent.rageMarkTimer = 0;
        opponent.bloodMarkTimer = 0;
      }
      if (syn === 'rageSteal') {
        f.rage = Math.min(f.maxRage, f.rage + 30);
        game.spawnCallout(f.x, f.y - 185, isEn() ? 'STRATEGIST LINK!' : '兵仙连携!', '#7CE8FF', 26);
      } else if (syn === 'lifeDrain') {
        const heal = Math.round(f.maxHp * 0.14);
        f.hp = Math.min(f.maxHp, f.hp + heal);
        game.spawnCallout(f.x, f.y - 185, isEn() ? 'VITAL LINK!' : '回元连携!', '#7CF096', 26);
      } else if (syn === 'windShadow') {
        game.spawnCallout(f.x, f.y - 185, isEn() ? 'GALE LINK!' : '疾风连携!', '#D8A6FF', 26);
      } else if (syn === 'bleedBurst') {
        if (opponent && opponent.bleedTimer > 0) {
          const burst = Math.round(opponent.bleedTimer * 26);
          opponent.hp = Math.max(1, opponent.hp - burst);
          opponent.bleedTimer = 0;
        }
        game.spawnCallout(f.x, f.y - 185, isEn() ? 'CRIMSON LINK!' : '武安连携!', '#FF6B78', 26);
      } else if (syn === 'stunSureHit') {
        game.spawnCallout(f.x, f.y - 185, isEn() ? (f.id === 'xiangyu' ? 'HEGEMON LINK!' : 'STUN LINK!') : (f.id === 'xiangyu' ? '霸王连携!' : '震慑连携!'), '#FFE484', 26);
      } else {
        game.spawnCallout(f.x, f.y - 185, isEn() ? 'SUNDER LINK!' : '破甲连携!', '#FF9E64', 26);
      }
    } else {
      f.ultSynergyType = null;
    }
    game.triggerCutIn(f);
    game.sfx.ultCutIn();
  }
}

function updateFighter(f, opp, dt, game) {
  const inp = f.input;
  if (opp) {
    f._oppX = opp.x;
    f._oppY = opp.y;
  }
  f.animPhase += dt * (f.state === 'walk' ? 11 : f.state === 'idle' ? 3.2 : 7);

  // Decay timers & DoT bleed tick
  if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);
  if (f.parryWindow > 0) f.parryWindow = Math.max(0, f.parryWindow - dt);
  if (f.godModeTimer > 0) {
    f.godModeTimer = Math.max(0, f.godModeTimer - dt);
    if (f.godModeTimer > 0) {
      f.invuln = Math.max(f.invuln, 0.16);
      f.superArmor = true;
    } else if (f.shieldBuffTimer <= 0 && !['heavy', 'counter', 'ult'].includes(f.state)) {
      f.superArmor = false;
    }
  }
  if (f.shieldBuffTimer > 0) {
    f.shieldBuffTimer = Math.max(0, f.shieldBuffTimer - dt);
    if (f.shieldBuffTimer > 0) f.superArmor = true;
  }
  if (f.escapeBurstCd > 0) f.escapeBurstCd = Math.max(0, f.escapeBurstCd - dt);
  if (f.escapeBurstLock > 0) f.escapeBurstLock = Math.max(0, f.escapeBurstLock - dt);
  if (f.hitChainResetTimer > 0) {
    f.hitChainResetTimer = Math.max(0, f.hitChainResetTimer - dt);
    if (f.hitChainResetTimer <= 0) f.hitChainCount = 0;
  }
  if (f.counterReady > 0) f.counterReady = Math.max(0, f.counterReady - dt);
  if (f.evadeCooldown > 0) f.evadeCooldown = Math.max(0, f.evadeCooldown - dt);
  if (f.flashTimer > 0) f.flashTimer = Math.max(0, f.flashTimer - dt);
  if (f.armorBreakTimer > 0) f.armorBreakTimer = Math.max(0, f.armorBreakTimer - dt);
  if (f.stunMarkTimer > 0) f.stunMarkTimer = Math.max(0, f.stunMarkTimer - dt);
  if (f.windTimer > 0) f.windTimer = Math.max(0, f.windTimer - dt);
  if (f.bloodMarkTimer > 0) f.bloodMarkTimer = Math.max(0, f.bloodMarkTimer - dt);
  if (f.rageMarkTimer > 0) f.rageMarkTimer = Math.max(0, f.rageMarkTimer - dt);
  if (f.ultLinkTimer > 0) f.ultLinkTimer = Math.max(0, f.ultLinkTimer - dt);
  if (f.bleedTimer > 0) {
    f.bleedTimer = Math.max(0, f.bleedTimer - dt);
    if (game.phase === 'fighting' && f.godModeTimer <= 0) {
      f.hp = Math.max(1, f.hp - 26 * dt);
    }
  }
  if (f.cd.dash > 0) f.cd.dash = Math.max(0, f.cd.dash - dt);
  if (f.cd.s1 > 0) f.cd.s1 = Math.max(0, f.cd.s1 - dt);
  if (f.cd.s2 > 0) f.cd.s2 = Math.max(0, f.cd.s2 - dt);
  if (f.cd.backstab > 0) f.cd.backstab = Math.max(0, f.cd.backstab - dt);
  if (f.comboWindow > 0) f.comboWindow = Math.max(0, f.comboWindow - dt);
  if (f.comboDecay > 0) {
    f.comboDecay -= dt;
    if (f.comboDecay <= 0) f.comboCounter = 0;
  }

  // Smooth trailing damage bar
  if (f.displayHp > f.hp) {
    f.displayHp = Math.max(f.hp, f.displayHp - dt * 280);
  } else {
    f.displayHp = f.hp;
  }

  // Afterimage & slash arc decay
  for (let i = f.afterimages.length - 1; i >= 0; i--) {
    f.afterimages[i].life -= dt;
    if (f.afterimages[i].life <= 0) f.afterimages.splice(i, 1);
  }
  for (let i = f.slashArcs.length - 1; i >= 0; i--) {
    f.slashArcs[i].life -= dt;
    if (f.slashArcs[i].life <= 0) f.slashArcs.splice(i, 1);
  }

  // Passive cape/beard spring sway
  const targetSway = Math.max(-1.2, Math.min(1.2, -f.vx * 0.0022 + Math.sin(f.animPhase * 0.9) * 0.14));
  f.swayVel += (targetSway - f.sway) * 28 * dt;
  f.swayVel *= Math.pow(0.08, dt);
  f.sway += f.swayVel * dt;

  // Auto face opponent when neutral/walking/blocking on ground
  const grounded = f.y >= WORLD.groundY - 1;
  if (['idle', 'walk', 'block'].includes(f.state) && grounded && Math.abs(opp.x - f.x) > 12) {
    f.facing = opp.x >= f.x ? 1 : -1;
  }

  // During round intro/outro states
  if (f.state === 'victory' || f.state === 'defeat') {
    f.vx *= Math.pow(0.01, dt);
    f.stateTime += dt;
    applyPhysics(f, dt);
    return;
  }

  if (f.state === 'entrancePose' && game && game.phase !== 'entrance') {
    f.state = 'idle';
    f.stateTime = 0;
  }

  const prevStateTime = f.stateTime;
  f.stateTime += dt;

  // Can accept new actions from neutral/walk/block/jump/crouch
  const canAct = ['idle', 'walk', 'block', 'jump', 'crouch'].includes(f.state);

  const startFlankBackstab = () => {
    f.state = 'backstab';
    f.stateTime = 0;
    f.stateDur = 0.38;
    // 起手至出刀全程无敌，绝不被 AI 普攻/连招中途拦截！
    f.invuln = Math.max(f.invuln, 0.44);
    f.cd.backstab = 1.0;
    f.moveHitSet.clear();
    f.comboStep = 0;
    f.comboWindow = 0;
    const toOpp = opp.x >= f.x ? 1 : -1;
    f.facing = toOpp;
    f.backstabDir = toOpp; // 锁定起手方向，保证 100% 落位在敌人背后，绝不反拉回正面
    f.vx = toOpp * 960;
    game.sfx.dash();
    game.spawnDust(f.x, WORLD.groundY, 7, -toOpp);
    game.spawnCallout(f.x, f.y - 155, isEn() ? 'FLANK!' : '疾影绕背!', f.data.palette.glow || '#FFE484', 22);
  };

  if (canAct && game.phase === 'fighting') {
    if (inp.ultPressed && f.rage >= f.maxRage) {
      startSkill(f, 'ult', opp, game);
    } else if (inp.attackPressed && f.counterReady > 0) {
      // Instant Weapon Deflect Clash Break after blocking or parrying!
      triggerWeaponDeflect(f, opp, game);
    } else if (inp.s2Pressed && f.cd.s2 <= 0) {
      startSkill(f, 's2', opp, game);
    } else if (inp.s1Pressed && f.cd.s1 <= 0) {
      startSkill(f, 's1', opp, game);
    } else if (inp.attackPressed && (inp.crouch || f.state === 'crouch') && grounded && f.cd.backstab <= 0) {
      // 下蹲 + 普攻（含下蹲+方向+普攻）：全程无敌疾影穿背破防斩！
      startFlankBackstab();
    } else if ((inp.dashPressed || (inp.block && (inp.left || inp.right))) && f.cd.dash <= 0) {
      const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const dir = moveDir !== 0 ? moveDir : f.facing;
      const isBackstep = moveDir === -f.facing;
      const closePassThrough = !isBackstep && f.slot === 0 && Math.abs(opp.x - f.x) < 175 && dir === (opp.x >= f.x ? 1 : -1);
      f.state = 'dash';
      f.stateTime = 0;
      f.isBackstep = isBackstep;
      f.isSlide = closePassThrough;
      if (isBackstep) {
        // 闪身退：动作利落、短冷却
        f.invuln = Math.max(f.invuln, 0.16);
        f.stateDur = 0.20;
        f.cd.dash = 0.72;
        f.vx = dir * (f.data.stats.speed * 2.55);
        game.sfx.evade();
        game.spawnDust(f.x, WORLD.groundY, 5, -dir);
      } else {
        // 前闪 / 贴脸穿背闪避：手机单指玩家推前+闪避即可直接穿过敌身绕到背后！
        f.invuln = Math.max(f.invuln, closePassThrough ? 0.30 : 0.24);
        f.stateDur = 0.24;
        f.cd.dash = 0.80;
        f.vx = dir * (closePassThrough ? Math.max(760, f.data.stats.speed * 2.85) : (f.data.stats.speed * 2.50));
        game.sfx.dash();
        game.spawnDust(f.x, WORLD.groundY, 7, -dir);
        if (closePassThrough) {
          game.spawnCallout(f.x, f.y - 148, isEn() ? 'SLIP BEHIND!' : '闪身穿背!', '#98ECFF', 20);
        }
      }
    } else if (inp.attackPressed && (!grounded || inp.jump)) {
      if (grounded && inp.jump) {
        f.vy = -f.data.stats.jumpVel * 0.65;
        f.y = WORLD.groundY - 40;
      }
      startPlungeAttack(f, game);
    } else if (inp.attackPressed) {
      // Short press vs Long press: enter brief charge stance when held, tap releases fast combo immediately
      if (inp.attackHeld) {
        f.state = 'charge';
        f.stateTime = 0;
        f.chargeTime = 0;
        f.vx *= 0.2;
      } else {
        const comboLen = (f.data.combos && f.data.combos.length) || 3;
        const nextStep = f.comboWindow > 0 ? (f.comboStep + 1) % comboLen : 0;
        startComboAttack(f, nextStep, game);
      }
    } else if (inp.block && grounded) {
      if (f.state !== 'block') {
        f.parryWindow = (game && game.controlScheme === 'onehand' && f.slot === 0) ? 0.34 : 0.22;
      }
      f.state = 'block';
      f.vx *= Math.pow(0.005, dt);
    } else if (inp.crouch && (inp.left || inp.right) && grounded && f.cd.dash <= 0) {
      // 下蹲 + 移动：低身穿身滑步（0.30s 无敌穿人，丝滑钻过 Boss 脚下到背后，不再原地钉死！）
      const slideDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      f.state = 'dash';
      f.stateTime = 0;
      f.stateDur = 0.24;
      f.isBackstep = false;
      f.isSlide = true;
      f.invuln = Math.max(f.invuln, 0.30);
      f.cd.dash = 0.72;
      f.facing = slideDir;
      f.vx = slideDir * Math.max(760, f.data.stats.speed * 2.85);
      game.sfx.dash();
      game.spawnDust(f.x, WORLD.groundY, 7, -slideDir);
      game.spawnCallout(f.x, f.y - 142, isEn() ? 'SLIDE!' : '滑步穿身!', '#A8F0FF', 20);
    } else if (inp.crouch && grounded) {
      f.state = 'crouch';
      f.vx *= Math.pow(0.01, dt);
    } else {
      // Standard walk / jump
      if (inp.jump && grounded) {
        f.vy = -f.data.stats.jumpVel;
        f.y = WORLD.groundY - 2;
        f.state = 'jump';
        game.spawnDust(f.x, WORLD.groundY, 5, 0);
      }
      const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      const spd = f.data.stats.speed * (f.weatherAffinity ? f.weatherAffinity.spdMult : 1) * (f.windTimer > 0 ? 1.18 : 1);
      const mod = dir === -f.facing ? 0.84 : 1.0;
      f.vx = dir * spd * mod;
      if (grounded) {
        f.state = dir !== 0 ? 'walk' : 'idle';
      } else {
        f.state = 'jump';
      }
    }
  } else if (f.state === 'charge') {
    f.vx *= Math.pow(0.02, dt);
    const prevCharge = f.chargeTime;
    f.chargeTime += dt;
    const perfStart = (f.chargeMax || 0.7) * 0.56;
    if (prevStateTime < 0.22 && f.chargeTime >= 0.22) {
      game.sfx.click();
      game.spawnSparks(f.x + f.facing * 20, f.y - 78, '#FFE484', 6);
    }
    // 跨入《跳一跳》式鎏金完美蓄力区间瞬间：清脆编钟「叮！」提示，松手即爆发天地一闪！
    if (prevCharge < perfStart && f.chargeTime >= perfStart) {
      game.sfx.parry();
      game.spawnShockwave(f.x, f.y - 74, '#FFE878', 85);
      game.spawnSparks(f.x + f.facing * 18, f.y - 82, '#FFFCE0', 12);
    }
    if (!inp.attackHeld) {
      if (f.chargeTime < 0.22) {
        const comboLen = (f.data.combos && f.data.combos.length) || 3;
        const nextStep = f.comboWindow > 0 ? (f.comboStep + 1) % comboLen : 0;
        startComboAttack(f, nextStep, game);
      } else {
        startHeavyAttack(f, f.chargeTime, game);
      }
    } else if (f.chargeTime >= f.chargeMax) {
      startHeavyAttack(f, f.chargeMax, game);
    }
  } else if (f.state === 'heavy') {
    f.vx *= Math.pow(0.05, dt);
    const spd = f.data.stats.attackSpeed || 1;
    const startup = 0.14 / Math.max(0.75, spd * 0.92);
    const activeEnd = startup + 0.18;
    if (prevStateTime < startup && f.stateTime >= startup) {
      const range = Math.round(158 * f.data.stats.reach);
      addSlashArc(f, {
        radius: range * 0.92,
        startAngle: -1.65,
        endAngle: 1.15,
        thickness: 34,
        life: 0.34,
        color: '#FF7048',
        accent: '#FFE98A',
      });
      if (f.chargePower >= 1.25) {
        game.spawnFissure(f.x + f.facing * 95, 175, '#FF9052');
        game.sfx.fissureSlam();
      }
    }
    if (f.stateTime >= startup && f.stateTime <= activeEnd && !f.moveHitSet.has(0)) {
      const range = Math.round(166 * f.data.stats.reach);
      const box = {
        x: f.facing > 0 ? f.x - 10 : f.x - range + 10,
        y: f.y - 160,
        w: range,
        h: 155,
      };
      const baseHeavy = f.data.combos[2].dmg * 1.32 * f.chargePower;
      if (game.tryHit(f, opp, box, {
        dmg: baseHeavy * f.data.stats.power,
        knockX: 430,
        knockY: -285,
        hitstun: 0.50,
        hitstop: 0.12,
        heavy: true,
        breakGuard: true,
        rageGain: 16,
      })) {
        f.moveHitSet.add(0);
        game.zoomPulse(1.07, 0.24, (f.x + opp.x) * 0.5, f.y - 80);
      }
    }
    if (f.stateTime >= f.stateDur) {
      f.superArmor = false;
      f.state = grounded ? 'idle' : 'jump';
    }
  } else if (f.state === 'counter') {
    f.vx *= Math.pow(0.08, dt);
    if (Math.random() < 0.75) {
      f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.22, maxLife: 0.22, state: 'counter' });
    }
    if (prevStateTime < 0.08 && f.stateTime >= 0.08) {
      addSlashArc(f, { radius: 168, startAngle: -1.65, endAngle: 1.15, thickness: 36, life: 0.34, color: '#FFE484', accent: '#FFFFFF' });
    }
    if (f.stateTime >= 0.07 && f.stateTime <= 0.28 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x - 10 : f.x - 190, y: f.y - 160, w: 200, h: 155 };
      if (game.tryHit(f, opp, box, {
        dmg: 138 * f.data.stats.power,
        knockX: 430,
        knockY: -270,
        hitstun: 0.55,
        hitstop: 0.13,
        heavy: true,
        breakGuard: true,
        isCounter: true,
        rageGain: 16,
      })) {
        f.moveHitSet.add(0);
      }
    }
    if (f.stateTime >= f.stateDur) {
      f.superArmor = false;
      f.state = grounded ? 'idle' : 'jump';
    }
  } else if (f.state === 'dash') {
    if (Math.random() < 0.75) {
      f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.22, maxLife: 0.22, state: 'dash' });
    }
    f.vx *= Math.pow(f.isSlide ? 0.55 : 0.35, dt);
    if (f.stateTime >= f.stateDur) {
      f.isSlide = false;
      f.state = grounded ? 'idle' : 'jump';
    }
  } else if (f.state === 'hit') {
    f.vx *= Math.pow(0.04, dt);
    // 玩家专属反制保护：连续挨打 ≥ 2 刀时，按弹反/闪避/下蹲攻击立刻触发「震气脱身」震开贴脸 AI 并拿回主动权！
    const wantsEscape = inp.block || inp.dashPressed || (inp.crouch && inp.attackPressed);
    if (f.slot === 0 && f.hitChainCount >= 2 && f.escapeBurstCd <= 0 && wantsEscape && game.phase === 'fighting') {
      const pushDir = opp.x >= f.x ? 1 : -1;
      f.hitChainCount = 0;
      f.escapeBurstCd = 1.8;
      f.escapeBurstLock = 0.58;
      f.invuln = Math.max(f.invuln, 0.44);
      f.comboStep = 0;
      opp.comboCounter = 0;
      opp.vx = pushDir * 310;
      opp.x = clampWall(opp.x + pushDir * 24);
      if (Math.abs(opp.x - f.x) < 240 && ['attack', 'heavy', 'charge', 'skill1', 'skill2'].includes(opp.state)) {
        opp.state = 'hit';
        opp.stateTime = 0;
        opp.stateDur = 0.26;
      }
      game.sfx.parry();
      game.shake(6, 0.14);
      game.spawnShockwave(f.x, f.y - 74, '#FFE478', 175);
      game.spawnSparks(f.x, f.y - 78, '#FFF4B0', 14);
      game.spawnCallout(f.x, f.y - 168, isEn() ? 'ESCAPE BURST!' : '震气脱身!', '#FFE678', 24);
      if (inp.crouch && inp.attackPressed && grounded && f.cd.backstab <= 0) {
        startFlankBackstab();
      } else {
        f.state = grounded ? 'idle' : 'jump';
        f.stateTime = 0;
      }
    } else if (f.stateTime >= f.stateDur && grounded) {
      f.state = 'idle';
      f.comboStep = 0;
      opp.comboCounter = 0;
    }
  } else if (f.state === 'knockdown') {
    f.vx *= Math.pow(0.03, dt);
    if (f.stateTime >= f.stateDur) {
      f.comboStep = 0;
      if (f.slot === 0) {
        // 玩家被击倒起身：保留完整 0.72s 安全无敌保护，绝不被 AI 压起身
        f.state = 'idle';
        f.invuln = Math.max(f.invuln, 0.72);
        f.hitChainCount = 0;
        f.otgHitsTaken = 0;
        opp.comboCounter = 0;
      } else if (f.otgHitsTaken > 0) {
        // 敌方吃下玩家倒地追击后：帅气「受身翻滚」后撤半步起身再战，连贯爽快又杜绝无限屈死
        const awayDir = f.x >= opp.x ? 1 : -1;
        f.state = 'dash';
        f.stateTime = 0;
        f.stateDur = 0.22;
        f.isBackstep = true;
        f.isSlide = false;
        f.invuln = Math.max(f.invuln, 0.28);
        f.vx = awayDir * 480;
        f.facing = -awayDir;
        f.otgHitsTaken = 0;
        opp.comboCounter = 0;
        game.sfx.evade();
        game.spawnDust(f.x, WORLD.groundY, 8, -awayDir);
        game.spawnCallout(f.x, f.y - 145, isEn() ? 'TECH ROLL!' : '受身起身!', '#C8E8FF', 19);
      } else {
        // 敌方未被追击自然起身：大幅缩短空气墙无敌（0.65s -> 0.14s），压起身不再挥空！
        f.state = 'idle';
        f.invuln = Math.max(f.invuln, 0.14);
        f.otgHitsTaken = 0;
        opp.comboCounter = 0;
      }
    }
  } else if (f.state === 'attack') {
    const move = f.currentMove;
    const maxStep = Math.max(2, ((f.data.combos && f.data.combos.length) || 3) - 1);
    f.vx *= Math.pow(0.03, dt);
    if (inp.attackPressed && f.comboStep < maxStep && f.stateTime > move.startup * 0.45) {
      f.comboQueued = true;
    }
    // Check slash / kick-wind / fist-shockwave spawn
    if (prevStateTime < move.startup && f.stateTime >= move.startup) {
      const isKick = move.arc === 'kick' || move.arc === 'frontKick' || move.arc === 'spinKick' || move.arc === 'knee';
      const isFist = move.arc === 'fist' || move.arc === 'uppercut';
      if (isFist) {
        addSlashArc(f, {
          x: f.x + f.facing * 44,
          y: f.y - (move.arc === 'uppercut' ? 98 : 82),
          radius: move.range * 0.62,
          startAngle: move.arc === 'uppercut' ? -0.95 : 0,
          endAngle: move.arc === 'uppercut' ? -0.95 : 0,
          thickness: 34,
          life: 0.25,
          kind: 'fistBurst',
          color: f.data.palette.glow || '#FFE066',
          accent: '#FFFDF0',
        });
        game.spawnShockwave(f.x + f.facing * 58, f.y - 82, '#FFE278', 84);
        game.spawnDust(f.x, WORLD.groundY, 5, -f.facing);
      } else if (isKick) {
        addSlashArc(f, {
          x: f.x + f.facing * 26,
          y: f.y - (move.arc === 'frontKick' ? 58 : move.arc === 'knee' ? 70 : 66),
          radius: move.range * 0.72,
          startAngle: move.arc === 'frontKick' ? -0.35 : move.arc === 'knee' ? 0.55 : 0.85,
          endAngle: move.arc === 'frontKick' ? 0.35 : move.arc === 'knee' ? -0.95 : -1.35,
          thickness: move.arc === 'spinKick' ? 28 : 22,
          life: 0.25,
          kind: 'kickArc',
          color: f.data.palette.glow || '#FFE484',
          accent: '#FFFFFF',
        });
        game.spawnDust(f.x, WORLD.groundY, 7, -f.facing);
      } else {
        addSlashArc(f, {
          radius: move.range * 0.82,
          startAngle: move.arc === 'low' ? 0.9 : move.arc === 'thrust' ? -0.15 : -1.35,
          endAngle: move.arc === 'low' ? -0.8 : move.arc === 'thrust' ? 0.15 : 0.95,
          thickness: move.heavy ? 28 : 16,
          life: move.heavy ? 0.30 : 0.19,
          kind: move.arc === 'thrust' ? 'thrust' : move.arc === 'cross' ? 'cross' : 'arc',
        });
      }
    }
    // Active hitbox
    if (f.stateTime >= move.startup && f.stateTime <= move.startup + move.active && !f.moveHitSet.has(0)) {
      const box = {
        x: f.facing > 0 ? f.x + 12 : f.x - 12 - move.range,
        y: f.y - 135,
        w: move.range,
        h: 118,
      };
      const isKick = move.arc === 'kick' || move.arc === 'frontKick' || move.arc === 'spinKick' || move.arc === 'knee';
      const isFist = move.arc === 'fist' || move.arc === 'uppercut';
      if (game.tryHit(f, opp, box, {
        dmg: move.dmg * f.data.stats.power,
        knockX: move.arc === 'frontKick' ? Math.max(move.knockX, 220) : move.knockX,
        knockY: move.arc === 'uppercut' || move.arc === 'spinKick' ? Math.min(move.knockY || 0, -145) : move.knockY,
        hitstun: move.hitstun + (isFist || isKick ? 0.04 : 0),
        hitstop: move.hitstop + (isFist || isKick ? 0.02 : 0),
        heavy: !!move.heavy || move.arc === 'frontKick',
        rageGain: move.heavy ? 12 : 8,
      })) {
        f.moveHitSet.add(0);
        if (isFist || isKick) {
          game.shake(isFist ? 7 : 6, 0.13);
          game.spawnSparks(opp.x, opp.y - 75, isFist ? '#FFE680' : '#E8F6FF', 10);
        }
      }
    }
    // Combo cancel
    if (f.comboQueued && f.stateTime >= move.startup + move.active + move.recovery * 0.32) {
      startComboAttack(f, f.comboStep + 1, game);
    } else if (f.stateTime >= f.stateDur) {
      f.comboWindow = 0.38;
      f.state = grounded ? 'idle' : 'jump';
    }
  } else if (f.state === 'plunge') {
    if (!f.plungeLanded) {
      f.vy = Math.max(f.vy, 880);
      if (Math.random() < 0.7) {
        f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.16, maxLife: 0.16 });
      }
      if (grounded) {
        f.plungeLanded = true;
        f.stateTime = 0;
        f.stateDur = 0.24;
        f.vx = 0;
        const pStyle = f.data.plungeStyle || 'dragon';
        const col = pStyle === 'magma' ? '#FF7838' : pStyle === 'flame' ? '#FF4E28' : pStyle === 'frost' ? '#7CE8FF' : '#FFE484';
        game.sfx.fissureSlam();
        game.shake(9, 0.22);
        game.spawnShockwave(f.x, WORLD.groundY - 4, col, pStyle === 'magma' ? 185 : 165);
        game.spawnShockwave(f.x, WORLD.groundY - 4, f.data.palette.glow || col, 115);
        game.spawnSparks(f.x, WORLD.groundY - 12, col, 18);
        if (pStyle === 'magma' || pStyle === 'flame') {
          game.spawnFissure(f.x + f.facing * 45, 165, col);
        }
        addSlashArc(f, {
          x: f.x,
          y: WORLD.groundY - 22,
          radius: 130,
          startAngle: -2.8,
          endAngle: 0.2,
          thickness: 24,
          life: 0.26,
          color: col,
          kind: 'ring',
        });
        const box = { x: f.x - 95, y: WORLD.groundY - 125, w: 190, h: 125 };
        game.tryHit(f, opp, box, {
          dmg: 48 * f.data.stats.power,
          knockX: 240,
          knockY: -180,
          hitstun: 0.34,
          hitstop: 0.065,
          heavy: true,
          rageGain: 12,
        });
      }
    } else {
      f.vx *= Math.pow(0.04, dt);
      if (f.stateTime >= f.stateDur) {
        f.state = 'idle';
      }
    }
  } else if (f.state === 'backstab') {
    const t = f.stateTime;
    const bDir = f.backstabDir || 1;
    if (t < 0.13) {
      if (Math.random() < 0.88) {
        f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.20, maxLife: 0.20 });
      }
    } else if (prevStateTime < 0.13 && t >= 0.13) {
      // 100% 锁定落位至起手时的敌人背后（若敌人贴墙角，则微推敌人让出背后身位，绝不拉回正面！）
      let targetX = opp.x + bDir * 82;
      if (targetX < WORLD.leftWall + 12) {
        opp.x = clampWall(WORLD.leftWall + 96);
        targetX = opp.x - 82;
      } else if (targetX > WORLD.rightWall - 12) {
        opp.x = clampWall(WORLD.rightWall - 96);
        targetX = opp.x + 82;
      }
      f.x = clampWall(targetX);
      f.facing = opp.x >= f.x ? 1 : -1;
      f.vx = 0;
      addSlashArc(f, {
        radius: 142,
        startAngle: -1.45,
        endAngle: 1.05,
        thickness: 26,
        life: 0.26,
        color: f.data.palette.glow || '#FFE484',
        kind: 'cross',
      });
      game.sfx.whoosh(true);
    } else {
      f.vx *= Math.pow(0.02, dt);
    }
    if (t >= 0.14 && t <= 0.31 && !f.moveHitSet.has(0)) {
      const box = {
        x: f.facing > 0 ? f.x - 14 : f.x - 166,
        y: f.y - 140,
        w: 180,
        h: 130,
      };
      if (game.tryHit(f, opp, box, {
        dmg: 62 * f.data.stats.power,
        knockX: 255,
        knockY: -125,
        hitstun: 0.38,
        hitstop: 0.075,
        heavy: true,
        breakGuard: true, // 绕背斩自带破防，直接撕开 Boss 防守架势！
        rageGain: 15,
      })) {
        f.moveHitSet.add(0);
      }
    }
    if (t >= f.stateDur) {
      f.state = grounded ? 'idle' : 'jump';
    }
  } else if (f.state === 'skill1') {
    updateSkill1(f, opp, prevStateTime, dt, game);
  } else if (f.state === 'skill2') {
    updateSkill2(f, opp, prevStateTime, dt, game);
  } else if (f.state === 'ult') {
    updateUltimate(f, opp, prevStateTime, dt, game);
  }

  // Clear edge-triggered button flags
  inp.attackPressed = false;
  inp.dashPressed = false;
  inp.s1Pressed = false;
  inp.s2Pressed = false;
  inp.ultPressed = false;

  applyPhysics(f, dt);

  // Soft body push apart so fighters don't stack directly on top of each other (bypassed during dash / backstab pass-through)
  const minDist = f.id === 'xiangyu' || opp.id === 'xiangyu' ? 68 : 58;
  const dist = opp.x - f.x;
  const passState = f.state === 'dash' || opp.state === 'dash' || f.state === 'backstab' || opp.state === 'backstab';
  if (Math.abs(dist) < minDist && Math.abs(opp.y - f.y) < 105 && f.invuln <= 0 && opp.invuln <= 0 && !passState) {
    const push = (minDist - Math.abs(dist)) * 0.5;
    const sign = dist >= 0 ? 1 : -1;
    f.x = clampWall(f.x - sign * push);
    opp.x = clampWall(opp.x + sign * push);
  }
  // In portrait full-screen mode, keep both fighters within max frame span (335px) so neither goes off-screen
  if (game.isPortraitMode && game.phase === 'fighting') {
    const maxSpan = 335;
    const span = opp.x - f.x;
    if (Math.abs(span) > maxSpan) {
      const sign = span >= 0 ? 1 : -1;
      const excess = (Math.abs(span) - maxSpan) * 0.5;
      f.x = clampWall(f.x + sign * excess);
      opp.x = clampWall(opp.x - sign * excess);
    }
  }
}

function updateSkill1(f, opp, prev, dt, game) {
  const t = f.stateTime;
  const id = SKILL_ARCHETYPE[f.id] || f.id;
  if (id === 'xiangyu') {
    // Charge -> slam cleave
    if (t < 0.35) {
      if (Math.random() < 0.65) f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.2, maxLife: 0.2 });
      f.vx *= Math.pow(0.65, dt);
    } else {
      f.vx *= Math.pow(0.02, dt);
    }
    if (prev < 0.32 && t >= 0.32) {
      game.sfx.whoosh(true);
      addSlashArc(f, { radius: 138, startAngle: -1.6, endAngle: 0.9, thickness: 32, life: 0.3, color: '#D93B2B' });
      game.spawnShockwave(f.x + f.facing * 85, WORLD.groundY, '#C84B31', 120);
      game.shake(11, 0.22);
    }
    if (t >= 0.14 && t <= 0.30 && !f.moveHitSet.has(0)) {
      const box = { x: f.x - 42, y: f.y - 135, w: 84, h: 120 };
      if (game.tryHit(f, opp, box, { dmg: 52, knockX: 200, knockY: -60, hitstun: 0.28, hitstop: 0.05, heavy: false, rageGain: 8 })) {
        f.moveHitSet.add(0);
      }
    }
    if (t >= 0.32 && t <= 0.50 && !f.moveHitSet.has(1)) {
      const box = { x: f.facing > 0 ? f.x : f.x - 165, y: f.y - 150, w: 165, h: 145 };
      if (game.tryHit(f, opp, box, { dmg: 98, knockX: 390, knockY: -260, hitstun: 0.45, hitstop: 0.1, heavy: true, rageGain: 12, breakGuard: true })) {
        f.moveHitSet.add(1);
      }
    }
  } else if (id === 'guanyu') {
    // Step back (0..0.28) -> fast lunge slash (0.28..0.52)
    if (t < 0.28) {
      f.vx *= Math.pow(0.15, dt);
    } else if (prev < 0.28 && t >= 0.28) {
      f.facing = opp.x >= f.x ? 1 : -1;
      f.vx = f.facing * 620;
      game.sfx.whoosh(true);
      addSlashArc(f, { radius: 150, startAngle: -1.3, endAngle: 1.0, thickness: 30, life: 0.3, color: '#2FA37A' });
    } else {
      f.vx *= Math.pow(0.05, dt);
    }
    if (t >= 0.30 && t <= 0.52 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x + 10 : f.x - 185, y: f.y - 145, w: 175, h: 130 };
      if (game.tryHit(f, opp, box, { dmg: 122, knockX: 360, knockY: -200, hitstun: 0.42, hitstop: 0.09, heavy: true, rageGain: 16 })) {
        f.moveHitSet.add(0);
      }
    }
  } else if (id === 'yuefei') {
    // Dash through (0..0.26), spin thrust back (0.28..0.50)
    if (prev < 0.26 && t >= 0.26) {
      f.facing = opp.x >= f.x ? 1 : -1;
      f.vx = f.facing * 120;
      game.sfx.whoosh(false);
      addSlashArc(f, { radius: 162, thickness: 22, life: 0.26, kind: 'thrust', color: '#4A89C4' });
    } else if (t < 0.26) {
      if (Math.random() < 0.75) f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.24, maxLife: 0.24 });
    } else {
      f.vx *= Math.pow(0.04, dt);
    }
    if (t >= 0.27 && t <= 0.46 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x : f.x - 178, y: f.y - 130, w: 178, h: 105 };
      if (game.tryHit(f, opp, box, { dmg: 112, knockX: 300, knockY: -130, hitstun: 0.36, hitstop: 0.08, heavy: true, rageGain: 15, breakGuard: true })) {
        f.moveHitSet.add(0);
      }
    }
  } else if (id === 'mulan') {
    // 疾风掠影: 极速双刃穿阵 -> 回身凌厉高鞭腿扫出绯红月牙腿风！
    if (t < 0.28) {
      if (Math.random() < 0.85) f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.26, maxLife: 0.26 });
    } else {
      f.vx *= Math.pow(0.02, dt);
    }
    if (prev < 0.14 && t >= 0.14) {
      addSlashArc(f, { radius: 118, kind: 'cross', thickness: 18, life: 0.24, color: '#E34E45' });
      game.sfx.whoosh(false);
    }
    if (t >= 0.08 && t <= 0.30 && !f.moveHitSet.has(0)) {
      const box = { x: f.x - 68, y: f.y - 130, w: 136, h: 115 };
      if (game.tryHit(f, opp, box, { dmg: 52, knockX: 90, knockY: -60, hitstun: 0.28, hitstop: 0.05, rageGain: 7 })) {
        f.moveHitSet.add(0);
      }
    }
    if (prev < 0.34 && t >= 0.34) {
      f.facing = opp.x >= f.x ? 1 : -1;
      f.vx = f.facing * 200;
    }
    if (prev < 0.40 && t >= 0.40) {
      game.sfx.whoosh(true);
      addSlashArc(f, {
        x: f.x + f.facing * 26,
        y: f.y - 72,
        radius: 132,
        startAngle: 0.95,
        endAngle: -1.35,
        thickness: 26,
        life: 0.26,
        kind: 'kickArc',
        color: '#E34E45',
        accent: '#FFF2C8',
      });
      game.spawnPetals(f.x + f.facing * 52, f.y - 72, '#E34E45', 10);
    }
    if (t >= 0.40 && t <= 0.56 && !f.moveHitSet.has(1)) {
      const box = { x: f.facing > 0 ? f.x - 10 : f.x - 155, y: f.y - 145, w: 165, h: 130 };
      if (game.tryHit(f, opp, box, { dmg: 56, knockX: 290, knockY: -195, hitstun: 0.36, hitstop: 0.075, heavy: true, rageGain: 8 })) {
        f.moveHitSet.add(1);
      }
    }
  } else if (id === 'lvbu') {
    if (t < 0.28) {
      if (Math.random() < 0.75) f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.24, maxLife: 0.24 });
      f.vx *= Math.pow(0.55, dt);
    } else {
      f.vx *= Math.pow(0.03, dt);
    }
    if (prev < 0.26 && t >= 0.26) {
      game.sfx.whoosh(true);
      game.shake(12, 0.24);
      addSlashArc(f, { radius: 178, startAngle: -1.65, endAngle: 1.1, thickness: 36, life: 0.34, color: '#FF385C', accent: '#FFE27D' });
      game.spawnShockwave(f.x + f.facing * 95, WORLD.groundY, '#FF385C', 150);
    }
    if (t >= 0.26 && t <= 0.48 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x - 10 : f.x - 195, y: f.y - 160, w: 205, h: 150 };
      if (game.tryHit(f, opp, box, { dmg: 126, knockX: 390, knockY: -240, hitstun: 0.46, hitstop: 0.10, heavy: true, breakGuard: true, rageGain: 15 })) {
        f.moveHitSet.add(0);
      }
    }
  } else if (id === 'huoqubing') {
    if (t < 0.24) {
      if (Math.random() < 0.85) f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.24, maxLife: 0.24 });
    } else {
      f.vx *= Math.pow(0.04, dt);
    }
    if (prev < 0.25 && t >= 0.25) {
      f.facing = opp.x >= f.x ? 1 : -1;
      game.sfx.whoosh(false);
      addSlashArc(f, { radius: 180, kind: 'thrust', thickness: 28, life: 0.30, color: '#FF9E36', accent: '#FFF2B2' });
      game.spawnPetals(opp.x, opp.y - 75, '#E8922E', 12);
    }
    if (t >= 0.25 && t <= 0.46 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x : f.x - 190, y: f.y - 140, w: 190, h: 125 };
      if (game.tryHit(f, opp, box, { dmg: 112, knockX: 300, knockY: -185, hitstun: 0.40, hitstop: 0.08, heavy: true, breakGuard: true, rageGain: 15 })) {
        f.moveHitSet.add(0);
      }
    }
  } else if (id === 'baiqi') {
    f.vx *= Math.pow(0.06, dt);
    if (prev < 0.24 && t >= 0.24) {
      game.sfx.whoosh(true);
      addSlashArc(f, { radius: 162, startAngle: -1.65, endAngle: 1.05, thickness: 34, life: 0.34, color: '#D13030', accent: '#C49446' });
      game.spawnInkBurst(f.x + f.facing * 80, f.y - 75, '#D13030', 18);
    }
    if (t >= 0.24 && t <= 0.48 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x - 10 : f.x - 178, y: f.y - 155, w: 188, h: 150 };
      if (game.tryHit(f, opp, box, { dmg: 128, knockX: 310, knockY: -160, hitstun: 0.44, hitstop: 0.10, heavy: true, breakGuard: true, lifesteal: 0.32, rageGain: 14 })) {
        f.moveHitSet.add(0);
      }
    }
  } else if (id === 'muguiying') {
    f.vx *= Math.pow(0.05, dt);
    const shots = [0.10, 0.22, 0.34];
    shots.forEach((st, idx) => {
      if (prev < st && t >= st) {
        game.sfx.whoosh(false);
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 52,
          y: WORLD.groundY - 78 + (idx - 1) * 18,
          vx: f.facing * 760,
          w: 76,
          h: 48,
          life: 1.15,
          dmg: 56,
          color: '#F05E7C',
          accent: '#FFE68A',
          kind: 'blossomSpear',
        });
      }
    });
  } else if (id === 'qinqiong') {
    // 撒手锏: hurls a spinning golden tiger-head mace + shock spark
    f.vx *= Math.pow(0.08, dt);
    if (prev < 0.16 && t >= 0.16) {
      game.sfx.whoosh(true);
      addSlashArc(f, { radius: 130, startAngle: -1.6, endAngle: 1.2, thickness: 28, life: 0.26, color: '#FFD04A', accent: '#FFFFFF' });
      game.spawnProjectile({
        owner: f,
        x: f.x + f.facing * 55,
        y: WORLD.groundY - 82,
        vx: f.facing * 780,
        w: 84,
        h: 62,
        life: 0.95,
        dmg: 112,
        color: '#F2B83B',
        accent: '#FFF6D0',
        kind: 'goldMace',
        breakGuard: true,
      });
    }
  } else if (id === 'xinqiji') {
    // 醉里挑灯: 0~0.24s 左手举酒葫芦仰头饮酒溅酒花 -> 0.26s 醉步前踏斜挑龙泉剑刺出暖金灯火剑气波！
    if (t < 0.24) {
      f.vx *= Math.pow(0.08, dt);
      if (prev < 0.10 && t >= 0.10) {
        game.spawnSparks(f.x + f.facing * 12, f.y - 104, '#FFD66E', 6);
      }
    } else {
      f.vx *= Math.pow(0.06, dt);
    }
    if (prev < 0.26 && t >= 0.26) {
      f.vx = f.facing * 260;
      game.sfx.whoosh(true);
      addSlashArc(f, {
        x: f.x + f.facing * 28,
        y: f.y - 78,
        radius: 155,
        startAngle: 0.95,
        endAngle: -1.25,
        thickness: 28,
        life: 0.30,
        color: '#E89238',
        accent: '#FFF6D2',
      });
      game.spawnProjectile({
        owner: f,
        x: f.x + f.facing * 56,
        y: WORLD.groundY - 84,
        vx: f.facing * 830,
        w: 118,
        h: 64,
        life: 1.15,
        dmg: 104,
        color: '#E88A38',
        accent: '#FFE894',
        kind: 'lanternSword',
        breakGuard: true,
      });
      game.spawnPetals(f.x + f.facing * 64, f.y - 84, '#E8B24C', 10);
    }
  } else if (id === 'hanxin') {
    // 十面埋伏: 挥举金色令旗点地召唤青金伏兵剑柱夹击
    f.vx *= Math.pow(0.05, dt);
    if (prev < 0.20 && t >= 0.20) {
      game.sfx.fissureSlam();
      game.shake(10, 0.22);
      const px1 = clampWall(opp.x - 65);
      const px2 = clampWall(opp.x + 65);
      [px1, px2].forEach((px) => {
        game.spawnShockwave(px, WORLD.groundY, '#4EC4D8', 110);
        game.spawnFissure(px, 110, '#4EC4D8');
        game.spawnSparks(px, WORLD.groundY - 70, '#FFE68A', 12);
      });
    }
    if (t >= 0.22 && t <= 0.46 && !f.moveHitSet.has(0)) {
      const box = { x: opp.x - 110, y: WORLD.groundY - 175, w: 220, h: 180 };
      if (game.tryHit(f, opp, box, { dmg: 108, knockX: 160, knockY: -280, hitstun: 0.42, hitstop: 0.08, heavy: true, rageGain: 14 })) {
        f.moveHitSet.add(0);
      }
    }
  } else if (id === 'qijiguang') {
    // 火龙出水: 架起火龙筒发射两道大明烈焰火箭弹
    f.vx *= Math.pow(0.05, dt);
    [0.14, 0.30].forEach((st, idx) => {
      if (prev < st && t >= st) {
        game.sfx.whoosh(true);
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 60,
          y: WORLD.groundY - 76 - idx * 14,
          vx: f.facing * 820,
          w: 112,
          h: 58,
          life: 1.25,
          dmg: 68,
          color: '#FF7836',
          accent: '#FFE88A',
          kind: 'fireDragon',
          breakGuard: idx === 1,
        });
      }
    });
  } else if (id === 'zhaokuangyin') {
    // 盘龙扫宇: 盘龙金棍旋风横扫(0.16s) -> 顺势踏步霸气战靴正蹬震退夺怒(0.42s)
    f.vx *= Math.pow(0.10, dt);
    if (prev < 0.16 && t >= 0.16) {
      game.sfx.whoosh(false);
      addSlashArc(f, { radius: 152, startAngle: -1.65, endAngle: 1.2, thickness: 26, life: 0.26, color: '#E8B428', accent: '#FFF6CC' });
    }
    if (t >= 0.16 && t <= 0.32 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x - 10 : f.x - 165, y: f.y - 145, w: 175, h: 135 };
      if (game.tryHit(f, opp, box, { dmg: 54, knockX: 110, knockY: -40, hitstun: 0.30, hitstop: 0.05, rageGain: 8 })) {
        f.moveHitSet.add(0);
      }
    }
    if (prev < 0.42 && t >= 0.42) {
      f.vx = f.facing * 260;
      game.sfx.whoosh(true);
      game.shake(9, 0.18);
      addSlashArc(f, {
        x: f.x + f.facing * 32,
        y: f.y - 62,
        radius: 136,
        startAngle: -0.35,
        endAngle: 0.35,
        thickness: 28,
        life: 0.26,
        kind: 'kickArc',
        color: '#FFE26A',
        accent: '#FFFFFF',
      });
      game.spawnShockwave(f.x + f.facing * 72, f.y - 62, '#FFE26A', 110);
    }
    if (t >= 0.42 && t <= 0.58 && !f.moveHitSet.has(1)) {
      const box = { x: f.facing > 0 ? f.x : f.x - 160, y: f.y - 135, w: 160, h: 125 };
      if (game.tryHit(f, opp, box, { dmg: 64, knockX: 360, knockY: -180, hitstun: 0.42, hitstop: 0.09, heavy: true, breakGuard: true, rageGain: 9 })) {
        f.moveHitSet.add(1);
      }
    }
  } else if (id === 'liguang') {
    // 大漠追风: 猿臂满弓连珠疾射三支金色破风神箭
    f.vx *= Math.pow(0.06, dt);
    [0.16, 0.30, 0.44].forEach((st, idx) => {
      if (prev < st && t >= st) {
        game.sfx.whoosh(idx === 2);
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 48,
          y: WORLD.groundY - 82 + (idx - 1) * 14,
          vx: f.facing * 920,
          w: 96,
          h: 34,
          life: 1.15,
          dmg: idx === 2 ? 52 : 36,
          color: '#FFD264',
          accent: '#FFFDF0',
          kind: 'goldArrow',
          breakGuard: idx === 2,
        });
        game.spawnSparks(f.x + f.facing * 46, WORLD.groundY - 82, '#FFE084', 6);
      }
    });
  } else if (id === 'xuerengui') {
    // 龙门破阵: 背负方天戟拉满震天弓，蓄力疾射冰蓝寒星破甲神箭
    f.vx *= Math.pow(0.06, dt);
    if (prev < 0.24 && t >= 0.24) {
      game.sfx.whoosh(true);
      game.shake(8, 0.16);
      game.spawnProjectile({
        owner: f,
        x: f.x + f.facing * 52,
        y: WORLD.groundY - 84,
        vx: f.facing * 960,
        w: 128,
        h: 44,
        life: 1.20,
        dmg: 112,
        color: '#88E0FF',
        accent: '#FFFFFF',
        kind: 'frostArrow',
        breakGuard: true,
      });
      game.spawnShockwave(f.x + f.facing * 44, WORLD.groundY - 84, '#9BE6FF', 95);
    }
  }

  if (t >= f.stateDur) {
    f.superArmor = false;
    f.state = f.y >= WORLD.groundY - 1 ? 'idle' : 'jump';
  }
}

function updateSkill2(f, opp, prev, dt, game) {
  const t = f.stateTime;
  const id = SKILL_ARCHETYPE[f.id] || f.id;

  if (id === 'xiangyu') {
    if (f.id === 'licunxiao') {
      // 毕燕碎甲 (李存孝): 疾冲贴身铁膝顶空(0.16s) -> 毕燕挝连扣重摔(0.42s)
      f.vx *= Math.pow(0.10, dt);
      if (prev < 0.16 && t >= 0.16) {
        game.sfx.whoosh(false);
        addSlashArc(f, {
          x: f.x + f.facing * 26,
          y: f.y - 68,
          radius: 120,
          startAngle: 0.6,
          endAngle: -1.1,
          thickness: 24,
          life: 0.24,
          kind: 'kickArc',
          color: '#7CE8FF',
          accent: '#FFFFFF',
        });
        game.spawnSparks(f.x + f.facing * 48, f.y - 68, '#7CE8FF', 10);
      }
      if (t >= 0.16 && t <= 0.30 && !f.moveHitSet.has(0)) {
        const box = { x: f.facing > 0 ? f.x - 10 : f.x - 140, y: f.y - 145, w: 150, h: 135 };
        if (game.tryHit(f, opp, box, { dmg: 54, knockX: 110, knockY: -260, hitstun: 0.36, hitstop: 0.06, rageGain: 8 })) f.moveHitSet.add(0);
      }
      if (prev < 0.44 && t >= 0.44) {
        f.vx = f.facing * 280;
        game.sfx.fissureSlam();
        game.shake(14, 0.28);
        addSlashArc(f, { radius: 168, startAngle: -1.65, endAngle: 1.2, thickness: 32, life: 0.30, color: '#5CE0FF', accent: '#FFFFFF' });
        game.spawnShockwave(f.x + f.facing * 65, WORLD.groundY, '#5CE0FF', 175);
      }
      if (t >= 0.44 && t <= 0.64 && !f.moveHitSet.has(1)) {
        const box = { x: f.facing > 0 ? f.x - 20 : f.x - 185, y: f.y - 165, w: 205, h: 160 };
        if (game.tryHit(f, opp, box, { dmg: 94, knockX: 340, knockY: -320, hitstun: 0.50, hitstop: 0.11, heavy: true, breakGuard: true, rageGain: 12 })) f.moveHitSet.add(1);
      }
    } else {
      // 力拔山兮 (项羽): 收戟沉腰轰出霸王重铁拳震击(0.16s) -> 拔戟高跃重砸裂地(0.28s起跳)
      if (prev < 0.16 && t >= 0.16) {
        game.sfx.whoosh(true);
        game.shake(10, 0.18);
        addSlashArc(f, {
          x: f.x + f.facing * 44,
          y: f.y - 84,
          radius: 132,
          startAngle: 0,
          endAngle: 0,
          thickness: 40,
          life: 0.26,
          kind: 'fistBurst',
          color: '#FF7836',
          accent: '#FFF4C8',
        });
        game.spawnShockwave(f.x + f.facing * 60, f.y - 80, '#E07A3C', 110);
      }
      if (t >= 0.16 && t <= 0.28 && !f.moveHitSet.has(1)) {
        const box = { x: f.facing > 0 ? f.x : f.x - 155, y: f.y - 140, w: 155, h: 130 };
        if (game.tryHit(f, opp, box, { dmg: 52, knockX: 110, knockY: -120, hitstun: 0.34, hitstop: 0.06, heavy: true, rageGain: 8 })) f.moveHitSet.add(1);
      }
      if (prev < 0.28 && t >= 0.28) {
        f.vy = -560;
        f.vx = f.facing * 260;
        game.sfx.whoosh(true);
      }
      if (f.y >= WORLD.groundY - 1 && t > 0.48 && !f.moveHitSet.has(0)) {
        f.moveHitSet.add(0);
        f.vx = 0;
        game.shake(18, 0.38);
        game.sfx.fissureSlam();
        game.zoomPulse(1.08, 0.28, f.x, WORLD.groundY - 40);
        game.spawnShockwave(f.x, WORLD.groundY, '#D48A3B', 260);
        game.spawnShockwave(f.x, WORLD.groundY, '#E03C28', 180);
        game.spawnFissure(f.x, 220, '#E07A3C');
        game.spawnInkBurst(f.x, WORLD.groundY - 12, '#2B2018', 28);
        const box = { x: f.x - 220, y: WORLD.groundY - 145, w: 440, h: 150 };
        game.tryHit(f, opp, box, { dmg: 112, knockX: 260, knockY: -490, hitstun: 0.58, hitstop: 0.13, heavy: true, rageGain: 12, breakGuard: true });
      }
    }
  } else if (id === 'guanyu') {
    // 单刀赴会: spinning jade vortex pulling opponent in then launching away
    f.vx *= Math.pow(0.18, dt);
    if (t >= 0.14 && t <= 0.40 && Math.abs(opp.x - f.x) < 260) {
      // Suction pull toward Guan Yu's blade vortex
      opp.x += (f.x + f.facing * 80 - opp.x) * Math.min(1, dt * 6.5);
    }
    if (prev < 0.18 && t >= 0.18) {
      game.sfx.whoosh(false);
      addSlashArc(f, { radius: 155, startAngle: -1.6, endAngle: 1.2, thickness: 28, life: 0.26, color: '#2FA37A', accent: '#E8C563' });
      game.spawnShockwave(f.x, f.y - 60, '#2FA37A', 150);
    }
    if (prev < 0.46 && t >= 0.46) {
      f.vx = f.facing * 290;
      game.sfx.whoosh(true);
      addSlashArc(f, { radius: 175, startAngle: 1.2, endAngle: -1.6, thickness: 36, life: 0.32, color: '#39D19E', accent: '#FFF6DE' });
    }
    if (t >= 0.18 && t <= 0.34 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x - 40 : f.x - 185, y: f.y - 150, w: 225, h: 140 };
      if (game.tryHit(f, opp, box, { dmg: 68, knockX: 60, knockY: -60, hitstun: 0.30, hitstop: 0.05, rageGain: 9 })) f.moveHitSet.add(0);
    }
    if (t >= 0.46 && t <= 0.66 && !f.moveHitSet.has(1)) {
      const box = { x: f.facing > 0 ? f.x - 25 : f.x - 195, y: f.y - 160, w: 220, h: 150 };
      if (game.tryHit(f, opp, box, { dmg: 98, knockX: 380, knockY: -260, hitstun: 0.46, hitstop: 0.10, heavy: true, rageGain: 12 })) f.moveHitSet.add(1);
    }
  } else if (id === 'yuefei') {
    // 满江红(岳飞) / 血战小商(杨再兴): 起手鹰爪崩拳(0.12s) + 贴身飞膝(0.26s)破甲，接沥泉神枪梅花连刺！
    const hits = [0.12, 0.26, 0.40, 0.54, 0.70];
    hits.forEach((ht, idx) => {
      if (prev < ht && t >= ht) {
        f.vx = f.facing * (idx === 4 ? 290 : 175);
        game.sfx.whoosh(idx === 4);
        const isLast = idx === 4;
        if (idx === 0) {
          addSlashArc(f, {
            x: f.x + f.facing * 42,
            y: f.y - 84,
            radius: 112,
            startAngle: 0,
            endAngle: 0,
            thickness: 34,
            life: 0.24,
            kind: 'fistBurst',
            color: '#FFE084',
            accent: '#FFFFFF',
          });
          game.spawnShockwave(f.x + f.facing * 52, f.y - 84, '#FFE084', 82);
        } else if (idx === 1) {
          addSlashArc(f, {
            x: f.x + f.facing * 24,
            y: f.y - 68,
            radius: 118,
            startAngle: 0.65,
            endAngle: -1.05,
            thickness: 24,
            life: 0.24,
            kind: 'kickArc',
            color: '#D93B33',
            accent: '#FFF6DE',
          });
        } else {
          addSlashArc(f, {
            x: f.x + f.facing * 26,
            y: f.y - 56 - ((idx % 3) * 24),
            radius: isLast ? 195 : 156,
            thickness: isLast ? 34 : 18,
            life: isLast ? 0.30 : 0.22,
            kind: 'thrust',
            color: isLast ? '#D93B33' : (idx % 2 === 0 ? '#4A89C4' : '#C83B33'),
            accent: '#FFF6DE',
          });
        }
        game.spawnPetals(f.x + f.facing * 95, f.y - 78, '#D93B33', isLast ? 14 : 5);
      }
      if (t >= ht && t <= ht + 0.10 && !f.moveHitSet.has(idx)) {
        const box = { x: f.facing > 0 ? f.x : f.x - 178, y: f.y - 140, w: 178, h: 120 };
        const isLast = idx === 4;
        if (game.tryHit(f, opp, box, {
          dmg: isLast ? 64 : (idx <= 1 ? 32 : 30),
          knockX: isLast ? 370 : 75,
          knockY: isLast ? -235 : (idx === 1 ? -110 : 0),
          hitstun: isLast ? 0.45 : 0.24,
          hitstop: isLast ? 0.09 : 0.035,
          heavy: isLast,
          breakGuard: idx === 1,
          rageGain: isLast ? 8 : 3,
        })) {
          f.moveHitSet.add(idx);
        }
      }
    });
    f.vx *= Math.pow(0.15, dt);
  } else if (id === 'mulan') {
    // 万里戎机: 收刃凌空二连旋风腿踢浮空(0.10s / 0.26s) -> 空中展开双刃十字坠斩裂地(0.46s)！
    if (prev < 0.10 && t >= 0.10) {
      addSlashArc(f, {
        x: f.x + f.facing * 24,
        y: f.y - 68,
        radius: 128,
        startAngle: 0.95,
        endAngle: -1.45,
        thickness: 26,
        life: 0.24,
        kind: 'kickArc',
        color: '#E34E45',
        accent: '#FFF4CE',
      });
      game.spawnPetals(f.x, f.y - 80, '#E34E45', 8);
    }
    if (t >= 0.10 && t <= 0.24 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x - 15 : f.x - 135, y: f.y - 165, w: 150, h: 165 };
      if (game.tryHit(f, opp, box, { dmg: 38, knockX: 85, knockY: -340, hitstun: 0.36, hitstop: 0.05, rageGain: 5 })) f.moveHitSet.add(0);
    }
    if (prev < 0.26 && t >= 0.26) {
      game.sfx.whoosh(false);
      addSlashArc(f, {
        x: f.x + f.facing * 28,
        y: f.y - 82,
        radius: 138,
        startAngle: -1.35,
        endAngle: 1.05,
        thickness: 28,
        life: 0.25,
        kind: 'kickArc',
        color: '#F2D28B',
        accent: '#E34E45',
      });
      game.spawnPetals(f.x + f.facing * 36, f.y - 82, '#F2D28B', 10);
    }
    if (t >= 0.26 && t <= 0.40 && !f.moveHitSet.has(3)) {
      const box = { x: f.facing > 0 ? f.x - 15 : f.x - 140, y: f.y - 175, w: 155, h: 165 };
      if (game.tryHit(f, opp, box, { dmg: 40, knockX: 110, knockY: -390, hitstun: 0.38, hitstop: 0.055, rageGain: 5 })) f.moveHitSet.add(3);
    }
    if (prev < 0.46 && t >= 0.46) {
      f.vy = 640;
      f.vx = f.facing * 280;
      addSlashArc(f, { radius: 152, kind: 'cross', thickness: 30, life: 0.32, color: '#F2D28B', accent: '#E34E45' });
      game.sfx.whoosh(true);
    }
    if (f.y >= WORLD.groundY - 1 && t > 0.48 && !f.moveHitSet.has(2)) {
      f.moveHitSet.add(2);
      game.spawnFissure(f.x, 120, '#F2D28B');
      game.spawnShockwave(f.x, WORLD.groundY, '#E34E45', 140);
      game.spawnPetals(f.x, WORLD.groundY - 10, '#E34E45', 14);
    }
    if (t >= 0.46 && t <= 0.68 && !f.moveHitSet.has(1)) {
      const box = { x: f.facing > 0 ? f.x - 25 : f.x - 155, y: f.y - 145, w: 180, h: 160 };
      if (game.tryHit(f, opp, box, { dmg: 84, knockX: 320, knockY: -185, hitstun: 0.44, hitstop: 0.10, heavy: true, rageGain: 10 })) f.moveHitSet.add(1);
    }
  } else if (id === 'lvbu') {
    // 无双乱舞(吕布) / 横行十万(常遇春): 三段狂风攻势，中段穿插凌厉旋风高踢/战靴猛蹬！
    const times = [0.16, 0.40, 0.64];
    times.forEach((ht, idx) => {
      if (prev < ht && t >= ht) {
        f.vx = f.facing * (idx === 2 ? 320 : 210);
        const isLast = idx === 2;
        game.sfx.whoosh(isLast);
        if (idx === 1) {
          addSlashArc(f, {
            x: f.x + f.facing * 30,
            y: f.y - 68,
            radius: 148,
            startAngle: f.id === 'changyuchun' ? -0.35 : 0.85,
            endAngle: f.id === 'changyuchun' ? 0.35 : -1.35,
            thickness: 28,
            life: 0.26,
            kind: 'kickArc',
            color: f.id === 'changyuchun' ? '#FFA838' : '#FF385C',
            accent: '#FFE894',
          });
        } else {
          addSlashArc(f, {
            radius: 175 + idx * 14,
            startAngle: idx % 2 === 0 ? -1.65 : 1.15,
            endAngle: idx % 2 === 0 ? 1.15 : -1.65,
            thickness: isLast ? 38 : 26,
            life: 0.30,
            color: isLast ? '#FF385C' : '#A83268',
            accent: '#FFE27D',
          });
        }
        game.spawnSparks(f.x + f.facing * 85, f.y - 78, '#FFE27D', 10);
      }
      if (t >= ht && t <= ht + 0.14 && !f.moveHitSet.has(idx)) {
        const box = { x: f.facing > 0 ? f.x - 20 : f.x - 205, y: f.y - 165, w: 225, h: 160 };
        const isLast = idx === 2;
        if (game.tryHit(f, opp, box, {
          dmg: isLast ? 78 : 48,
          knockX: isLast ? 400 : 140,
          knockY: isLast ? -270 : -60,
          hitstun: isLast ? 0.48 : 0.30,
          hitstop: isLast ? 0.11 : 0.055,
          heavy: isLast || idx === 1,
          breakGuard: idx === 1,
          rageGain: 6,
        })) f.moveHitSet.add(idx);
      }
    });
    f.vx *= Math.pow(0.12, dt);
  } else if (id === 'huoqubing') {
    // 横扫漠北: soaring desert-gold whirlwind lance combo
    const hits = [0.10, 0.26, 0.44];
    hits.forEach((ht, idx) => {
      if (prev < ht && t >= ht) {
        game.sfx.whoosh(idx === 2);
        addSlashArc(f, {
          radius: 150 + idx * 14,
          startAngle: idx % 2 === 0 ? 1.15 : -1.65,
          endAngle: idx % 2 === 0 ? -1.65 : 1.15,
          thickness: idx === 2 ? 34 : 24,
          life: 0.28,
          color: '#E8922E',
          accent: '#FFF2B2',
        });
        game.spawnPetals(f.x, f.y - 90, '#FFAE42', 9);
      }
      if (t >= ht && t <= ht + 0.14 && !f.moveHitSet.has(idx)) {
        const box = { x: f.facing > 0 ? f.x - 20 : f.x - 170, y: f.y - 165, w: 190, h: 165 };
        const isLast = idx === 2;
        if (game.tryHit(f, opp, box, {
          dmg: isLast ? 72 : 44,
          knockX: isLast ? 330 : 90,
          knockY: isLast ? -270 : -240,
          hitstun: 0.40,
          hitstop: isLast ? 0.08 : 0.04,
          heavy: isLast,
          rageGain: 6,
        })) f.moveHitSet.add(idx);
      }
    });
  } else if (id === 'baiqi') {
    // 长平合围: 双手反握重剑垂直贯地唤起双侧秦军剑柱夹击
    f.vx *= Math.pow(0.05, dt);
    if (prev < 0.26 && t >= 0.26) {
      game.sfx.fissureSlam();
      game.shake(14, 0.30);
      const px1 = clampWall(opp.x - 85);
      const px2 = clampWall(opp.x + 85);
      [px1, px2].forEach((px) => {
        game.spawnFissure(px, 140, '#D13030');
        game.spawnShockwave(px, WORLD.groundY, '#D13030', 140);
        game.spawnInkBurst(px, WORLD.groundY - 90, '#D13030', 18);
      });
    }
    if (t >= 0.28 && t <= 0.56 && !f.moveHitSet.has(0)) {
      const box = { x: opp.x - 130, y: WORLD.groundY - 190, w: 260, h: 195 };
      if (game.tryHit(f, opp, box, { dmg: 136, knockX: 180, knockY: -360, hitstun: 0.50, hitstop: 0.11, heavy: true, breakGuard: true, rageGain: 18 })) {
        f.moveHitSet.add(0);
      }
    }
  } else if (id === 'muguiying') {
    // 降龙破阵: 梨花旋风枪舞穿插中段灵巧回旋侧鞭腿破甲！
    f.vx *= Math.pow(0.14, dt);
    [0.14, 0.34, 0.54].forEach((ht, idx) => {
      if (prev < ht && t >= ht) {
        game.sfx.whoosh(idx === 2);
        if (idx === 1) {
          addSlashArc(f, {
            x: f.x + f.facing * 26,
            y: f.y - 70,
            radius: 142,
            startAngle: 0.85,
            endAngle: -1.35,
            thickness: 26,
            life: 0.26,
            kind: 'kickArc',
            color: '#F05E7C',
            accent: '#FFE68A',
          });
        } else {
          addSlashArc(f, { radius: 165 + idx * 14, startAngle: -1.7, endAngle: 1.4, thickness: 28, life: 0.28, color: '#F05E7C', accent: '#FFE68A' });
        }
        game.spawnPetals(f.x, f.y - 78, '#F05E7C', 14);
      }
      if (t >= ht && t <= ht + 0.14 && !f.moveHitSet.has(idx)) {
        const box = { x: f.x - 145, y: f.y - 155, w: 290, h: 155 };
        const isLast = idx === 2;
        if (game.tryHit(f, opp, box, {
          dmg: isLast ? 66 : 36,
          knockX: isLast ? 390 : 120,
          knockY: isLast ? -210 : -40,
          hitstun: 0.36,
          hitstop: isLast ? 0.08 : 0.04,
          heavy: isLast,
          breakGuard: isLast,
          rageGain: 6,
        })) f.moveHitSet.add(idx);
      }
    });
  } else if (id === 'qinqiong') {
    // 门神镇岳: leaping twin-mace thunder ground slam
    if (f.y >= WORLD.groundY - 1 && t > 0.22 && !f.moveHitSet.has(0)) {
      f.moveHitSet.add(0);
      f.vx = 0;
      game.shake(16, 0.34);
      game.sfx.fissureSlam();
      game.spawnShockwave(f.x, WORLD.groundY, '#FFD04A', 250);
      game.spawnFissure(f.x, 220, '#F2B83B');
      game.spawnSparks(f.x, WORLD.groundY - 20, '#FFF2A6', 24);
      const box = { x: f.x - 190, y: WORLD.groundY - 145, w: 380, h: 150 };
      game.tryHit(f, opp, box, { dmg: 146, knockX: 280, knockY: -440, hitstun: 0.56, hitstop: 0.12, heavy: true, breakGuard: true, rageGain: 18 });
    }
  } else if (id === 'xinqiji') {
    // 破阵子: 3 swift cyan-gold afterimage sword dashes
    const hits = [0.12, 0.30, 0.52];
    hits.forEach((ht, idx) => {
      if (prev < ht && t >= ht) {
        f.vx = f.facing * (idx === 2 ? 320 : 260);
        const isLast = idx === 2;
        game.sfx.whoosh(isLast);
        addSlashArc(f, {
          radius: 162 + idx * 14,
          kind: isLast ? 'cross' : 'thrust',
          thickness: isLast ? 34 : 22,
          life: 0.26,
          color: isLast ? '#E8B24C' : '#38B6A8',
          accent: '#FFFFFF',
        });
        game.spawnPetals(f.x + f.facing * 90, f.y - 78, '#46D4C4', isLast ? 14 : 6);
      }
      if (t >= ht && t <= ht + 0.13 && !f.moveHitSet.has(idx)) {
        const box = { x: f.facing > 0 ? f.x - 10 : f.x - 185, y: f.y - 150, w: 195, h: 140 };
        const isLast = idx === 2;
        if (game.tryHit(f, opp, box, {
          dmg: isLast ? 78 : 42,
          knockX: isLast ? 360 : 100,
          knockY: isLast ? -240 : -30,
          hitstun: isLast ? 0.44 : 0.24,
          hitstop: isLast ? 0.10 : 0.04,
          heavy: isLast,
          rageGain: 6,
        })) f.moveHitSet.add(idx);
      }
    });
    f.vx *= Math.pow(0.14, dt);
  } else if (id === 'hanxin') {
    // 背水一战: invincible forward dash slash + azure wave
    if (prev < 0.22 && t >= 0.22) {
      game.sfx.whoosh(true);
      addSlashArc(f, { radius: 165, startAngle: -1.65, endAngle: 1.25, thickness: 32, life: 0.30, color: '#4EC4D8', accent: '#FFE68A' });
      game.spawnShockwave(f.x + f.facing * 60, WORLD.groundY, '#4EC4D8', 150);
    }
    if (t >= 0.12 && t <= 0.42 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x - 10 : f.x - 180, y: f.y - 150, w: 190, h: 145 };
      if (game.tryHit(f, opp, box, { dmg: 122, knockX: 350, knockY: -220, hitstun: 0.44, hitstop: 0.09, heavy: true, breakGuard: true, rageGain: 16 })) {
        f.moveHitSet.add(0);
      }
    }
    f.vx *= Math.pow(0.12, dt);
  } else if (id === 'qijiguang') {
    // 鸳鸯阵斩: 收刀《拳经三十二势》懒扎衣冲拳(0.14s) -> 鸳鸯正蹬破防(0.34s) -> 拔刀倭刀居合疾斩(0.56s)！
    const hits = [0.14, 0.34, 0.56];
    hits.forEach((ht, idx) => {
      if (prev < ht && t >= ht) {
        f.vx = f.facing * (idx === 2 ? 320 : 220);
        const isLast = idx === 2;
        game.sfx.whoosh(isLast);
        if (idx === 0) {
          addSlashArc(f, {
            x: f.x + f.facing * 44,
            y: f.y - 84,
            radius: 118,
            startAngle: 0,
            endAngle: 0,
            thickness: 36,
            life: 0.25,
            kind: 'fistBurst',
            color: '#FF9E44',
            accent: '#FFF6DE',
          });
          game.spawnShockwave(f.x + f.facing * 56, f.y - 84, '#FF9E44', 86);
        } else if (idx === 1) {
          addSlashArc(f, {
            x: f.x + f.facing * 30,
            y: f.y - 62,
            radius: 132,
            startAngle: -0.35,
            endAngle: 0.35,
            thickness: 26,
            life: 0.25,
            kind: 'kickArc',
            color: '#4A89C4',
            accent: '#FFF6DE',
          });
        } else {
          addSlashArc(f, {
            radius: 192,
            startAngle: -1.7,
            endAngle: 1.25,
            thickness: 36,
            life: 0.30,
            color: '#FF7836',
            accent: '#FFF6DE',
          });
        }
        game.spawnSparks(f.x + f.facing * 85, f.y - 78, '#FF9E44', 10);
      }
      if (t >= ht && t <= ht + 0.14 && !f.moveHitSet.has(idx)) {
        const box = { x: f.facing > 0 ? f.x - 15 : f.x - 195, y: f.y - 155, w: 210, h: 150 };
        const isLast = idx === 2;
        if (game.tryHit(f, opp, box, {
          dmg: isLast ? 76 : 44,
          knockX: isLast ? 380 : 120,
          knockY: isLast ? -250 : -40,
          hitstun: isLast ? 0.46 : 0.28,
          hitstop: isLast ? 0.10 : 0.05,
          heavy: isLast || idx === 1,
          breakGuard: idx === 1,
          rageGain: 6,
        })) f.moveHitSet.add(idx);
      }
    });
    f.vx *= Math.pow(0.14, dt);
  } else if (id === 'zhaokuangyin') {
    // 太祖长拳 (赵匡胤专属！): 真实背负盘龙金棍 -> 左奔雷冲拳(0.14s) -> 右冲天炮拳上勾(0.36s) -> 腾空二起脚旋风飞踢(0.60s)！
    const beats = [0.14, 0.36, 0.60];
    beats.forEach((ht, idx) => {
      if (prev < ht && t >= ht) {
        f.vx = f.facing * (idx === 2 ? 320 : 250);
        if (idx === 2) f.vy = -290;
        const isKickFinal = idx === 2;
        game.sfx.whoosh(isKickFinal);
        game.shake(isKickFinal ? 13 : 8, isKickFinal ? 0.24 : 0.16);
        if (idx === 0) {
          addSlashArc(f, {
            x: f.x + f.facing * 46,
            y: f.y - 84,
            radius: 132,
            startAngle: 0,
            endAngle: 0,
            thickness: 38,
            life: 0.27,
            kind: 'fistBurst',
            color: '#FFE26A',
            accent: '#FFFFFF',
          });
          game.spawnShockwave(f.x + f.facing * 64, f.y - 84, '#FFE26A', 105);
        } else if (idx === 1) {
          addSlashArc(f, {
            x: f.x + f.facing * 46,
            y: f.y - 102,
            radius: 140,
            startAngle: -0.95,
            endAngle: -0.95,
            thickness: 42,
            life: 0.28,
            kind: 'fistBurst',
            color: '#FFAE38',
            accent: '#FFFDF0',
          });
          game.spawnShockwave(f.x + f.facing * 58, f.y - 104, '#FFB84A', 120);
        } else {
          addSlashArc(f, {
            x: f.x + f.facing * 32,
            y: f.y - 78,
            radius: 158,
            startAngle: 0.95,
            endAngle: -1.45,
            thickness: 32,
            life: 0.30,
            kind: 'kickArc',
            color: '#FFE87A',
            accent: '#FFFFFF',
          });
          game.spawnShockwave(f.x + f.facing * 70, f.y - 78, '#FFE87A', 150);
        }
        game.spawnSparks(f.x + f.facing * 68, f.y - 82, '#FFF2A6', isKickFinal ? 18 : 10);
        game.spawnDust(f.x, WORLD.groundY, 6, -f.facing);
      }
      if (t >= ht && t <= ht + 0.15 && !f.moveHitSet.has(idx)) {
        const box = { x: f.facing > 0 ? f.x - 10 : f.x - 175, y: f.y - 160, w: 185, h: 150 };
        const isLast = idx === 2;
        if (game.tryHit(f, opp, box, {
          dmg: isLast ? 66 : (idx === 1 ? 46 : 40),
          knockX: isLast ? 390 : 120,
          knockY: isLast ? -270 : (idx === 1 ? -220 : -30),
          hitstun: isLast ? 0.48 : 0.30,
          hitstop: isLast ? 0.11 : 0.055,
          heavy: isLast || idx === 1,
          breakGuard: isLast,
          rageGain: 6,
        })) f.moveHitSet.add(idx);
      }
    });
    f.vx *= Math.pow(0.14, dt);
  } else if (id === 'liguang') {
    // 飞将回马 (李广专属！): 轻身后跃空中扭身反手满弓连射两支破甲回马金箭
    f.vx *= Math.pow(0.20, dt);
    [0.20, 0.40].forEach((st, idx) => {
      if (prev < st && t >= st) {
        f.facing = opp.x >= f.x ? 1 : -1;
        game.sfx.whoosh(idx === 1);
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 44,
          y: f.y - 84,
          vx: f.facing * 980,
          w: 112,
          h: 40,
          life: 1.2,
          dmg: idx === 1 ? 74 : 52,
          color: '#FFAA48',
          accent: '#FFFDF0',
          kind: 'goldArrow',
          breakGuard: idx === 1,
        });
        game.spawnSparks(f.x + f.facing * 46, f.y - 84, '#FFD264', 10);
      }
    });
  } else if (id === 'xuerengui') {
    // 白袍惊幽 (薛仁贵专属！): 白袍疾闪贯阵突进，方天画戟二连挑飞破甲
    if (t < 0.24) {
      if (Math.random() < 0.8) f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.22, maxLife: 0.22 });
    } else {
      f.vx *= Math.pow(0.10, dt);
    }
    [0.18, 0.44].forEach((ht, idx) => {
      if (prev < ht && t >= ht) {
        f.vx = f.facing * (idx === 1 ? 300 : 240);
        game.sfx.whoosh(idx === 1);
        addSlashArc(f, {
          radius: idx === 1 ? 186 : 162,
          startAngle: idx === 0 ? 1.05 : -1.65,
          endAngle: idx === 0 ? -1.45 : 1.15,
          thickness: idx === 1 ? 34 : 24,
          life: 0.28,
          color: '#88E0FF',
          accent: '#FFFFFF',
        });
        game.spawnSparks(f.x + f.facing * 80, f.y - 84, '#A8ECFF', 12);
      }
      if (t >= ht && t <= ht + 0.15 && !f.moveHitSet.has(idx)) {
        const box = { x: f.facing > 0 ? f.x - 15 : f.x - 190, y: f.y - 165, w: 205, h: 155 };
        if (game.tryHit(f, opp, box, {
          dmg: idx === 1 ? 82 : 56,
          knockX: idx === 1 ? 370 : 120,
          knockY: idx === 1 ? -270 : -190,
          hitstun: idx === 1 ? 0.46 : 0.32,
          hitstop: idx === 1 ? 0.10 : 0.055,
          heavy: idx === 1,
          breakGuard: true,
          rageGain: 9,
        })) f.moveHitSet.add(idx);
      }
    });
  }

  if (t >= f.stateDur) {
    f.superArmor = false;
    f.state = f.y >= WORLD.groundY - 1 ? 'idle' : 'jump';
  }
}

function updateUltimate(f, opp, prev, dt, game) {
  const t = f.stateTime;
  const id = SKILL_ARCHETYPE[f.id] || f.id;

  if (id === 'xiangyu') {
    // 霸王卸甲: crimson flame dome + 3 escalating halberd cyclones + shattering ground cracks
    const steps = [0.34, 0.66, 1.02];
    if (prev < 0.28 && t >= 0.28) {
      game.spawnShockwave(f.x, WORLD.groundY, '#E03C28', 320);
      game.spawnFissure(f.x, 280, '#FF683B');
      game.sfx.fissureSlam();
      game.shake(15, 0.30);
    }
    steps.forEach((st, idx) => {
      if (prev < st && t >= st) {
        f.vx = f.facing * (idx === 2 ? 360 : 220);
        game.sfx[idx === 2 ? 'ultFinish' : 'whoosh'](true);
        game.zoomPulse(idx === 2 ? 1.12 : 1.05, 0.28, f.x + f.facing * 90, f.y - 90);
        addSlashArc(f, {
          radius: 185 + idx * 24,
          kind: 'halberdWhirl',
          startAngle: idx === 1 ? 1.2 : -1.65,
          endAngle: idx === 1 ? -1.55 : 1.15,
          thickness: 38 + idx * 10,
          life: 0.38,
          color: idx === 2 ? '#FF5232' : '#E03C28',
          accent: '#F7D060',
        });
        game.spawnShockwave(f.x + f.facing * 90, WORLD.groundY, '#F7B733', 190 + idx * 60);
        if (idx === 2) {
          game.spawnFissure(f.x + f.facing * 140, 340, '#FF7D3B');
          game.spawnInkBurst(f.x + f.facing * 130, f.y - 75, '#E03C28', 34);
          game.flashAlpha = 0.42;
        }
      }
      if (t >= st && t <= st + 0.16 && !f.moveHitSet.has(idx)) {
        const box = { x: f.facing > 0 ? f.x - 50 : f.x - 240, y: f.y - 200, w: 290, h: 205 };
        if (game.tryHit(f, opp, box, {
          dmg: idx === 2 ? 148 : 82,
          knockX: idx === 2 ? 520 : 120,
          knockY: idx === 2 ? -390 : -60,
          hitstun: 0.60,
          hitstop: idx === 2 ? 0.16 : 0.06,
          heavy: true,
          breakGuard: true,
          isUlt: true,
          rageGain: 0,
        })) f.moveHitSet.add(idx);
      }
    });
    f.vx *= Math.pow(0.08, dt);
  } else if (id === 'guanyu') {
    // 青龙啸天: undulating serpentine jade dragon wave + thunderous overhead cleave
    if (prev < 0.36 && t >= 0.36) {
      game.sfx.ultFinish();
      game.shake(16, 0.36);
      game.zoomPulse(1.10, 0.34, f.x + f.facing * 180, f.y - 95);
      addSlashArc(f, { radius: 215, startAngle: -1.7, endAngle: 1.25, thickness: 46, life: 0.44, color: '#28D196', accent: '#FFE68A' });
      game.spawnShockwave(f.x + f.facing * 60, WORLD.groundY, '#28D196', 240);
      game.spawnProjectile({
        owner: f,
        x: f.x + f.facing * 75,
        y: WORLD.groundY - 102,
        vx: f.facing * 660,
        w: 175,
        h: 210,
        life: 1.7,
        dmg: 205,
        color: '#22C78E',
        accent: '#FFE27D',
        kind: 'dragonWave',
        breakGuard: true,
        isUlt: true,
      });
    }
    if (prev < 0.80 && t >= 0.80) {
      f.vx = f.facing * 350;
      game.sfx.fissureSlam();
      game.spawnFissure(f.x + f.facing * 110, 220, '#28D196');
      addSlashArc(f, { radius: 190, startAngle: -1.65, endAngle: 1.05, thickness: 40, life: 0.36, color: '#3BE3AA', accent: '#FFFFFF' });
      game.flashAlpha = 0.32;
    }
    if (t >= 0.80 && t <= 1.02 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x : f.x - 220, y: f.y - 180, w: 220, h: 180 };
      if (game.tryHit(f, opp, box, { dmg: 102, knockX: 420, knockY: -300, hitstun: 0.50, hitstop: 0.12, heavy: true, breakGuard: true, isUlt: true, rageGain: 0 })) {
        f.moveHitSet.add(0);
      }
    }
    f.vx *= Math.pow(0.08, dt);
  } else if (id === 'yuefei') {
    // 怒发冲冠: diagonal storm-lance barrage + full-screen piercing azure/crimson beam + finishing charge
    const rainTimes = [0.24, 0.36, 0.48];
    rainTimes.forEach((rt, idx) => {
      if (prev < rt && t >= rt) {
        game.sfx.whoosh(false);
        const rx = clampWall(opp.x + (idx - 1) * 115);
        addSlashArc(f, { x: rx, y: WORLD.groundY - 120, radius: 180, kind: 'thrust', thickness: 24, life: 0.28, color: '#4A89C4', accent: '#FFF6DE' });
        game.spawnInkBurst(rx, WORLD.groundY - 25, '#D93B33', 14);
        game.spawnPetals(rx, WORLD.groundY - 75, '#D93B33', 8);
      }
    });
    if (prev < 0.52 && t >= 0.52) {
      game.sfx.ultFinish();
      game.shake(18, 0.38);
      game.zoomPulse(1.11, 0.36, f.x + f.facing * 200, f.y - 85);
      game.spawnProjectile({
        owner: f,
        x: f.x + f.facing * 60,
        y: WORLD.groundY - 86,
        vx: f.facing * 940,
        w: 220,
        h: 145,
        life: 1.4,
        dmg: 165,
        color: '#3B7EC0',
        accent: '#FFE07A',
        kind: 'spearBeam',
        breakGuard: true,
        isUlt: true,
      });
      addSlashArc(f, { radius: 225, kind: 'thrust', thickness: 40, life: 0.38, color: '#3B7EC0', accent: '#E85348' });
    }
    if (prev < 0.86 && t >= 0.86) {
      f.vx = f.facing * 560;
      addSlashArc(f, { radius: 205, kind: 'thrust', thickness: 34, life: 0.32, color: '#E85348', accent: '#FFF5D0' });
      game.spawnInkBurst(f.x, WORLD.groundY - 60, '#C83B33', 26);
      game.flashAlpha = 0.36;
    }
    if (t >= 0.86 && t <= 1.12 && !f.moveHitSet.has(0)) {
      const box = { x: f.facing > 0 ? f.x - 10 : f.x - 220, y: f.y - 160, w: 230, h: 145 };
      if (game.tryHit(f, opp, box, { dmg: 138, knockX: 460, knockY: -310, hitstun: 0.56, hitstop: 0.14, heavy: true, breakGuard: true, isUlt: true, rageGain: 0 })) {
        f.moveHitSet.add(0);
      }
    }
    f.vx *= Math.pow(0.1, dt);
  } else if (id === 'mulan') {
    // 铁衣寒光: moonlit ink-eclipse domain + 7 rapid star-cross dimension cuts + petal shatter detonation!
    const stamps = [0.24, 0.38, 0.52, 0.66, 0.80, 0.94, 1.16];
    stamps.forEach((st, idx) => {
      if (prev < st && t >= st) {
        const isFinal = idx === 6;
        f.afterimages.push({ x: f.x, y: f.y, facing: f.facing, life: 0.42, maxLife: 0.42 });
        const side = idx % 2 === 0 ? -1 : 1;
        f.x = clampWall(opp.x + side * (isFinal ? 120 : 80));
        f.facing = opp.x >= f.x ? 1 : -1;
        game.sfx[isFinal ? 'ultFinish' : 'whoosh'](isFinal);
        addSlashArc(f, {
          x: opp.x,
          y: opp.y - 78,
          radius: isFinal ? 215 : 128 + (idx % 3) * 16,
          kind: 'moonCross',
          thickness: isFinal ? 40 : 22,
          life: isFinal ? 0.46 : 0.26,
          color: isFinal ? '#FF4F46' : (idx % 2 === 0 ? '#F2D28B' : '#E65248'),
          accent: '#FFFFFF',
        });
        game.spawnPetals(opp.x, opp.y - 80, '#FF685E', isFinal ? 28 : 8);
        if (isFinal) {
          game.zoomPulse(1.15, 0.38, opp.x, opp.y - 85);
          game.spawnShockwave(opp.x, opp.y - 70, '#FF5C52', 240);
          game.spawnInkBurst(opp.x, opp.y - 75, '#E65248', 36);
          game.flashAlpha = 0.45;
          game.shake(18, 0.38);
        }
        const box = { x: opp.x - 125, y: opp.y - 175, w: 250, h: 185 };
        game.tryHit(f, opp, box, {
          dmg: isFinal ? 124 : 34,
          knockX: isFinal ? 410 : 40,
          knockY: isFinal ? -340 : -35,
          hitstun: 0.48,
          hitstop: isFinal ? 0.16 : 0.03,
          heavy: isFinal,
          breakGuard: true,
          isUlt: true,
          rageGain: 0,
        });
      }
    });
  } else if (id === 'lvbu') {
    // 战神降临: purple-crimson lightning fissures + 4 escalating giant halberd storms
    const stamps = [0.28, 0.56, 0.84, 1.16];
    stamps.forEach((st, idx) => {
      if (prev < st && t >= st) {
        const isFinal = idx === 3;
        f.vx = f.facing * (isFinal ? 380 : 220);
        game.sfx[isFinal ? 'ultFinish' : 'whoosh'](true);
        game.zoomPulse(isFinal ? 1.14 : 1.06, 0.30, f.x + f.facing * 100, f.y - 85);
        addSlashArc(f, {
          radius: 190 + idx * 24,
          kind: 'lightningHalberd',
          startAngle: idx % 2 === 0 ? -1.7 : 1.25,
          endAngle: idx % 2 === 0 ? 1.25 : -1.7,
          thickness: 36 + idx * 8,
          life: 0.40,
          color: isFinal ? '#FF385C' : '#A83268',
          accent: '#FFE27D',
        });
        game.spawnFissure(f.x + f.facing * (90 + idx * 35), 240, '#FF385C');
        game.spawnShockwave(f.x + f.facing * 100, WORLD.groundY, '#FF385C', 220 + idx * 45);
        if (isFinal) {
          game.spawnInkBurst(f.x + f.facing * 140, f.y - 80, '#FF385C', 36);
          game.flashAlpha = 0.46;
          game.shake(18, 0.40);
        }
      }
      if (t >= st && t <= st + 0.16 && !f.moveHitSet.has(idx)) {
        const isFinal = idx === 3;
        const box = { x: f.facing > 0 ? f.x - 50 : f.x - 250, y: f.y - 205, w: 300, h: 205 };
        if (game.tryHit(f, opp, box, {
          dmg: isFinal ? 132 : 66,
          knockX: isFinal ? 510 : 120,
          knockY: isFinal ? -380 : -60,
          hitstun: 0.56,
          hitstop: isFinal ? 0.15 : 0.055,
          heavy: true,
          breakGuard: true,
          isUlt: true,
          rageGain: 0,
        })) f.moveHitSet.add(idx);
      }
    });
    f.vx *= Math.pow(0.08, dt);
  } else if (id === 'huoqubing') {
    // 封狼居胥: blazing Han crimson-gold cavalry lance barrage + piercing sun-beam
    const volleys = [0.22, 0.34, 0.46, 0.58];
    volleys.forEach((ft, idx) => {
      if (prev < ft && t >= ft) {
        game.sfx.whoosh(false);
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 45,
          y: WORLD.groundY - 58 - (idx % 3) * 26,
          vx: f.facing * 900,
          w: 100,
          h: 54,
          life: 1.3,
          dmg: 40,
          color: '#FF9E36',
          accent: '#FFF2B2',
          kind: 'wolfLance',
          isUlt: true,
        });
        game.spawnPetals(f.x + f.facing * 60, f.y - 80, '#FFAE42', 9);
      }
    });
    if (prev < 0.78 && t >= 0.78) {
      game.sfx.ultFinish();
      game.shake(17, 0.36);
      game.zoomPulse(1.13, 0.34, f.x + f.facing * 180, f.y - 85);
      addSlashArc(f, { radius: 228, kind: 'thrust', thickness: 42, life: 0.44, color: '#FF9E36', accent: '#FFF6D0' });
      game.spawnProjectile({
        owner: f,
        x: f.x + f.facing * 70,
        y: WORLD.groundY - 84,
        vx: f.facing * 990,
        w: 240,
        h: 96,
        life: 1.4,
        dmg: 162,
        color: '#E8532E',
        accent: '#FFE27D',
        kind: 'wolfLance',
        breakGuard: true,
        isUlt: true,
      });
      game.flashAlpha = 0.42;
    }
    f.vx *= Math.pow(0.08, dt);
  } else if (id === 'baiqi') {
    // 武安剑阵: 5 cascading crimson earth-shattering sword pillars across the battlefield
    const pillars = [0.28, 0.46, 0.64, 0.82, 1.08];
    pillars.forEach((pt, idx) => {
      if (prev < pt && t >= pt) {
        const isFinal = idx === 4;
        const px = isFinal ? opp.x : clampWall(f.x + f.facing * (120 + idx * 140));
        game.sfx.fissureSlam();
        game.shake(isFinal ? 19 : 11, 0.28);
        game.spawnFissure(px, isFinal ? 300 : 160, '#E62E2E');
        game.spawnShockwave(px, WORLD.groundY, '#E62E2E', isFinal ? 260 : 140);
        game.spawnInkBurst(px, WORLD.groundY - 90, '#D13030', isFinal ? 36 : 16);
        addSlashArc(f, {
          x: px,
          y: WORLD.groundY,
          radius: isFinal ? 275 : 210,
          kind: 'bloodPillar',
          thickness: isFinal ? 68 : 44,
          life: isFinal ? 0.56 : 0.40,
          color: '#E62E2E',
          accent: '#E8B84A',
        });
        if (isFinal) {
          game.zoomPulse(1.13, 0.36, px, WORLD.groundY - 80);
          game.flashAlpha = 0.44;
        }
        const box = { x: px - (isFinal ? 140 : 85), y: WORLD.groundY - 220, w: isFinal ? 280 : 170, h: 225 };
        game.tryHit(f, opp, box, {
          dmg: isFinal ? 128 : 56,
          knockX: isFinal ? 380 : 80,
          knockY: isFinal ? -400 : -220,
          hitstun: 0.50,
          hitstop: isFinal ? 0.14 : 0.05,
          heavy: isFinal,
          breakGuard: true,
          lifesteal: 0.22,
          isUlt: true,
          rageGain: 0,
        });
      }
    });
  } else if (id === 'muguiying') {
    // 大破天门: pear-blossom volley + soaring golden sakura lance finale
    const volleys = [0.22, 0.36, 0.50, 0.64];
    volleys.forEach((vt, idx) => {
      if (prev < vt && t >= vt) {
        game.sfx.whoosh(false);
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 50,
          y: WORLD.groundY - 46 - (idx % 3) * 34,
          vx: f.facing * 820,
          w: 96,
          h: 64,
          life: 1.35,
          dmg: 44,
          color: '#FF5E82',
          accent: '#FFE68A',
          kind: 'blossomSpear',
          breakGuard: idx === 3,
          isUlt: true,
        });
        game.spawnPetals(f.x + f.facing * 80, f.y - 80, '#FF5E82', 12);
      }
    });
    if (prev < 0.90 && t >= 0.90) {
      game.sfx.ultFinish();
      game.shake(16, 0.36);
      game.zoomPulse(1.12, 0.34, opp.x, opp.y - 80);
      addSlashArc(f, { x: opp.x, y: opp.y - 78, radius: 210, kind: 'cross', thickness: 40, life: 0.44, color: '#FF5E82', accent: '#FFE68A' });
      game.spawnShockwave(opp.x, opp.y - 70, '#FFE68A', 240);
      game.spawnPetals(opp.x, opp.y - 80, '#FF5E82', 30);
      game.flashAlpha = 0.42;
      const box = { x: opp.x - 140, y: opp.y - 185, w: 280, h: 190 };
      game.tryHit(f, opp, box, {
        dmg: 126,
        knockX: 410,
        knockY: -330,
        hitstun: 0.50,
        hitstop: 0.14,
        heavy: true,
        breakGuard: true,
        isUlt: true,
        rageGain: 0,
      });
    }
  } else if (id === 'qinqiong') {
    // 双锏荡魔: golden door-god domain + 3 roaring thunder-mace detonations
    const stamps = [0.28, 0.62, 1.00];
    stamps.forEach((st, idx) => {
      if (prev < st && t >= st) {
        const isFinal = idx === 2;
        f.vx = f.facing * (isFinal ? 300 : 180);
        game.sfx[isFinal ? 'ultFinish' : 'fissureSlam']();
        game.shake(isFinal ? 18 : 12, 0.30);
        game.zoomPulse(isFinal ? 1.13 : 1.06, 0.30, f.x + f.facing * 80, f.y - 80);
        addSlashArc(f, {
          radius: 175 + idx * 24,
          kind: 'thunderRing',
          thickness: isFinal ? 42 : 28,
          life: 0.42,
          color: '#FFD04A',
          accent: '#FFFFFF',
        });
        if (idx === 1) {
          game.spawnProjectile({
            owner: f,
            x: f.x + f.facing * 55,
            y: WORLD.groundY - 82,
            vx: f.facing * 840,
            w: 112,
            h: 74,
            life: 1.1,
            dmg: 86,
            color: '#FFD04A',
            accent: '#FFFFFF',
            kind: 'goldMace',
            breakGuard: true,
            isUlt: true,
          });
        }
        game.spawnFissure(f.x + f.facing * (80 + idx * 30), isFinal ? 300 : 180, '#FFD04A');
        game.spawnShockwave(f.x + f.facing * 80, WORLD.groundY, '#F2B83B', isFinal ? 270 : 170);
        if (isFinal) {
          game.spawnSparks(f.x + f.facing * 110, f.y - 80, '#FFF6D0', 32);
          game.flashAlpha = 0.44;
        }
      }
      if (t >= st && t <= st + 0.16 && !f.moveHitSet.has(idx)) {
        const isFinal = idx === 2;
        const box = { x: f.facing > 0 ? f.x - 40 : f.x - 240, y: f.y - 195, w: 280, h: 200 };
        if (game.tryHit(f, opp, box, {
          dmg: isFinal ? 142 : 76,
          knockX: isFinal ? 480 : 140,
          knockY: isFinal ? -360 : -80,
          hitstun: 0.56,
          hitstop: isFinal ? 0.15 : 0.06,
          heavy: true,
          breakGuard: true,
          isUlt: true,
          rageGain: 0,
        })) f.moveHitSet.add(idx);
      }
    });
    f.vx *= Math.pow(0.08, dt);
  } else if (id === 'xinqiji') {
    // 沙场秋点兵: autumn-camp golden domain + cyan-gold lantern sword volley + giant flying Longquan sword
    [0.24, 0.38, 0.52].forEach((vt, idx) => {
      if (prev < vt && t >= vt) {
        game.sfx.whoosh(false);
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 50,
          y: WORLD.groundY - 52 - idx * 26,
          vx: f.facing * 880,
          w: 118,
          h: 62,
          life: 1.35,
          dmg: 46,
          color: idx === 1 ? '#E88A38' : '#46D4C4',
          accent: '#FFF6D0',
          kind: 'lanternSword',
          isUlt: true,
        });
        game.spawnPetals(f.x + f.facing * 70, f.y - 80, '#E8B24C', 10);
      }
    });
    if (prev < 0.84 && t >= 0.84) {
      game.sfx.ultFinish();
      game.shake(14, 0.32);
      game.zoomPulse(1.11, 0.32, f.x + f.facing * 180, f.y - 85);
      addSlashArc(f, { radius: 225, kind: 'thrust', thickness: 42, life: 0.42, color: '#46D4C4', accent: '#FFE68A' });
      game.spawnProjectile({
        owner: f,
        x: f.x + f.facing * 70,
        y: WORLD.groundY - 88,
        vx: f.facing * 980,
        w: 245,
        h: 110,
        life: 1.45,
        dmg: 162,
        color: '#38B6A8',
        accent: '#FFE27D',
        kind: 'lanternSword',
        breakGuard: true,
        isUlt: true,
      });
      game.flashAlpha = 0.36;
    }
    f.vx *= Math.pow(0.08, dt);
  } else if (id === 'hanxin') {
    // 多多益善: tactical jade formation domain + 4 cascading rotating strategist sword-array pillars
    [0.24, 0.42, 0.60, 0.88].forEach((pt, idx) => {
      if (prev < pt && t >= pt) {
        const isFinal = idx === 3;
        const px = isFinal ? opp.x : clampWall(opp.x + (idx - 1) * 95);
        game.sfx[isFinal ? 'ultFinish' : 'fissureSlam']();
        game.shake(isFinal ? 16 : 10, 0.26);
        game.spawnFissure(px, isFinal ? 260 : 140, '#4EC4D8');
        game.spawnShockwave(px, WORLD.groundY, '#4EC4D8', isFinal ? 240 : 130);
        game.spawnSparks(px, WORLD.groundY - 80, '#FFE68A', isFinal ? 28 : 12);
        addSlashArc(f, {
          x: px,
          y: WORLD.groundY,
          radius: isFinal ? 285 : 220,
          kind: 'tacticalArray',
          thickness: isFinal ? 76 : 50,
          life: isFinal ? 0.56 : 0.42,
          color: '#4EC4D8',
          accent: '#E0B24C',
        });
        if (isFinal) {
          game.zoomPulse(1.12, 0.34, px, WORLD.groundY - 80);
          game.flashAlpha = 0.40;
        }
        const box = { x: px - (isFinal ? 135 : 85), y: WORLD.groundY - 210, w: isFinal ? 270 : 170, h: 215 };
        game.tryHit(f, opp, box, {
          dmg: isFinal ? 132 : 58,
          knockX: isFinal ? 360 : 80,
          knockY: isFinal ? -360 : -200,
          hitstun: 0.48,
          hitstop: isFinal ? 0.13 : 0.05,
          heavy: isFinal,
          breakGuard: true,
          isUlt: true,
          rageGain: 0,
        });
      }
    });
  } else if (id === 'qijiguang') {
    // 荡平海疆: flaming Ming fireDragon rocket salvo + blistering cross odachi finisher
    [0.24, 0.40, 0.56].forEach((vt, idx) => {
      if (prev < vt && t >= vt) {
        game.sfx.whoosh(true);
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 55,
          y: WORLD.groundY - 56 - idx * 24,
          vx: f.facing * 860,
          w: 126,
          h: 64,
          life: 1.3,
          dmg: 54,
          color: '#FF7836',
          accent: '#FFE88A',
          kind: 'fireDragon',
          isUlt: true,
        });
      }
    });
    if (prev < 0.90 && t >= 0.90) {
      game.sfx.ultFinish();
      game.shake(17, 0.36);
      game.zoomPulse(1.13, 0.34, opp.x, opp.y - 80);
      addSlashArc(f, { x: opp.x, y: opp.y - 78, radius: 220, kind: 'cross', thickness: 44, life: 0.44, color: '#FF7836', accent: '#FFFFFF' });
      game.spawnShockwave(opp.x, opp.y - 70, '#FFE68A', 250);
      game.flashAlpha = 0.44;
      const box = { x: opp.x - 140, y: opp.y - 185, w: 280, h: 190 };
      game.tryHit(f, opp, box, {
        dmg: 138,
        knockX: 430,
        knockY: -340,
        hitstun: 0.52,
        hitstop: 0.14,
        heavy: true,
        breakGuard: true,
        isUlt: true,
        rageGain: 0,
      });
    }
  } else if (id === 'zhaokuangyin') {
    // 盘龙定九州: 前半段背棍双拳连轰太祖三十二势巨拳罡气(0.28s / 0.58s) -> 终结段拔出盘龙金棍裂地重劈(0.96s)！
    const stamps = [0.28, 0.58, 0.96];
    stamps.forEach((st, idx) => {
      if (prev < st && t >= st) {
        const isFinal = idx === 2;
        f.vx = f.facing * (isFinal ? 310 : 210);
        game.sfx[isFinal ? 'ultFinish' : 'whoosh'](true);
        game.shake(isFinal ? 18 : 11, isFinal ? 0.34 : 0.22);
        game.zoomPulse(isFinal ? 1.13 : 1.06, 0.28, f.x + f.facing * 85, f.y - 80);
        if (!isFinal) {
          addSlashArc(f, {
            x: f.x + f.facing * 52,
            y: f.y - (idx === 1 ? 104 : 84),
            radius: 175 + idx * 18,
            startAngle: idx === 1 ? -0.85 : 0,
            endAngle: idx === 1 ? -0.85 : 0,
            thickness: 48,
            life: 0.34,
            kind: 'fistBurst',
            color: '#FFE87A',
            accent: '#FFFFFF',
          });
          game.spawnShockwave(f.x + f.facing * 85, f.y - 84, '#FFE87A', 175);
        } else {
          addSlashArc(f, {
            radius: 220,
            startAngle: -2.0,
            endAngle: 1.25,
            thickness: 44,
            life: 0.42,
            color: '#FFE26A',
            accent: '#FFFFFF',
          });
          game.spawnFissure(f.x + f.facing * 125, 310, '#FFE26A');
          game.spawnShockwave(f.x + f.facing * 105, WORLD.groundY, '#E8B428', 270);
          game.spawnSparks(f.x + f.facing * 120, f.y - 78, '#FFF8D2', 30);
          game.flashAlpha = 0.42;
        }
      }
      if (t >= st && t <= st + 0.17 && !f.moveHitSet.has(idx)) {
        const isFinal = idx === 2;
        const box = { x: f.facing > 0 ? f.x - 30 : f.x - 240, y: f.y - 200, w: 270, h: 205 };
        if (game.tryHit(f, opp, box, {
          dmg: isFinal ? 144 : 78,
          knockX: isFinal ? 490 : 140,
          knockY: isFinal ? -370 : (idx === 1 ? -180 : -60),
          hitstun: 0.56,
          hitstop: isFinal ? 0.15 : 0.065,
          heavy: true,
          breakGuard: true,
          isUlt: true,
          rageGain: 0,
        })) f.moveHitSet.add(idx);
      }
    });
    f.vx *= Math.pow(0.08, dt);
  } else if (id === 'liguang') {
    // 没羽射石: 猿臂两支破风疾箭封路(0.28s / 0.50s) -> 满月没羽穿石神箭贯场(0.86s)
    [0.28, 0.50].forEach((vt, idx) => {
      if (prev < vt && t >= vt) {
        game.sfx.whoosh(false);
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 52,
          y: WORLD.groundY - 72 - idx * 24,
          vx: f.facing * 980,
          w: 118,
          h: 40,
          life: 1.3,
          dmg: 54,
          color: '#FFD264',
          accent: '#FFFFFF',
          kind: 'goldArrow',
          isUlt: true,
        });
      }
    });
    if (prev < 0.86 && t >= 0.86) {
      game.sfx.ultFinish();
      game.shake(16, 0.34);
      game.zoomPulse(1.12, 0.32, f.x + f.facing * 180, f.y - 84);
      game.spawnProjectile({
        owner: f,
        x: f.x + f.facing * 64,
        y: WORLD.groundY - 88,
        vx: f.facing * 1120,
        w: 240,
        h: 72,
        life: 1.45,
        dmg: 168,
        color: '#FFD264',
        accent: '#FFFDF0',
        kind: 'goldArrow',
        breakGuard: true,
        isUlt: true,
      });
      game.spawnShockwave(f.x + f.facing * 52, WORLD.groundY - 88, '#FFD264', 180);
      game.flashAlpha = 0.38;
    }
    f.vx *= Math.pow(0.08, dt);
  } else if (id === 'xuerengui') {
    // 三箭定天山: 背戟拉满震天弓，连发三道递增威力冰蓝破穹神箭！
    [0.26, 0.54, 0.88].forEach((vt, idx) => {
      if (prev < vt && t >= vt) {
        const isFinal = idx === 2;
        game.sfx[isFinal ? 'ultFinish' : 'whoosh'](true);
        game.shake(isFinal ? 16 : 9, isFinal ? 0.34 : 0.18);
        if (isFinal) {
          game.zoomPulse(1.12, 0.32, f.x + f.facing * 180, f.y - 86);
          game.flashAlpha = 0.40;
        }
        game.spawnProjectile({
          owner: f,
          x: f.x + f.facing * 56,
          y: WORLD.groundY - 64 - idx * 14,
          vx: f.facing * (960 + idx * 90),
          w: isFinal ? 235 : 138,
          h: isFinal ? 72 : 46,
          life: 1.4,
          dmg: isFinal ? 156 : 66,
          color: '#7CE0FF',
          accent: '#FFFFFF',
          kind: 'frostArrow',
          breakGuard: true,
          isUlt: true,
        });
        game.spawnShockwave(f.x + f.facing * 48, WORLD.groundY - 76, '#88E0FF', isFinal ? 210 : 120);
      }
    });
    f.vx *= Math.pow(0.08, dt);
  }

  if (t >= f.stateDur) {
    f.superArmor = false;
    f.state = f.y >= WORLD.groundY - 1 ? 'idle' : 'jump';
  }
}

function applyPhysics(f, dt) {
  f.x += f.vx * dt;
  f.y += f.vy * dt;

  if (f.y < WORLD.groundY) {
    f.vy += WORLD.gravity * dt;
  } else {
    f.y = WORLD.groundY;
    if (f.vy > 0) f.vy = 0;
  }

  f.x = clampWall(f.x);
}

function clampWall(x) {
  return Math.max(WORLD.leftWall, Math.min(WORLD.rightWall, x));
}

module.exports = { WORLD, createFighter, resetFighterForRound, getHurtbox, rectOverlap, addSlashArc, startComboAttack, startPlungeAttack, startHeavyAttack, startCounter, triggerWeaponDeflect, startSkill, updateFighter, clampWall };
