// 全民破阵 · 爆款实验版核心配置：全国34省市战区荣誉榜 + 每日3关宗师冲榜 + 3大军师锦囊 + 微信群战书生成

export const VIRAL_PROVINCES = [
  { id: 'GD', name: '广东', base: 14820 },
  { id: 'JS', name: '江苏', base: 13690 },
  { id: 'ZJ', name: '浙江', base: 12940 },
  { id: 'SD', name: '山东', base: 12180 },
  { id: 'SH', name: '上海', base: 11850 },
  { id: 'BJ', name: '北京', base: 11520 },
  { id: 'SC', name: '四川', base: 11260 },
  { id: 'HEN', name: '河南', base: 10940 },
  { id: 'HB', name: '湖北', base: 10310 },
  { id: 'HN', name: '湖南', base: 9960 },
  { id: 'FJ', name: '福建', base: 9420 },
  { id: 'AH', name: '安徽', base: 8950 },
  { id: 'HEB', name: '河北', base: 8620 },
  { id: 'SX', name: '陕西', base: 8290 },
  { id: 'CQ', name: '重庆', base: 7980 },
  { id: 'LN', name: '辽宁', base: 7650 },
  { id: 'JX', name: '江西', base: 7320 },
  { id: 'GX', name: '广西', base: 7040 },
  { id: 'YN', name: '云南', base: 6780 },
  { id: 'TJ', name: '天津', base: 6510 },
  { id: 'SHX', name: '山西', base: 6220 },
  { id: 'HLJ', name: '黑龙江', base: 5940 },
  { id: 'JL', name: '吉林', base: 5680 },
  { id: 'GZ', name: '贵州', base: 5410 },
  { id: 'GS', name: '甘肃', base: 5120 },
  { id: 'NMG', name: '内蒙古', base: 4860 },
  { id: 'XJ', name: '新疆', base: 4590 },
  { id: 'HI', name: '海南', base: 4320 },
  { id: 'NX', name: '宁夏', base: 3960 },
  { id: 'QH', name: '青海', base: 3710 },
  { id: 'XZ', name: '西藏', base: 3480 },
  { id: 'HK', name: '香港', base: 5210 },
  { id: 'MO', name: '澳门', base: 4120 },
  { id: 'TW', name: '台湾', base: 6080 },
];

export const VIRAL_STAGES_PROFILE = [
  {
    floor: 1,
    tag: '第 1 关',
    title: '牛刀小试',
    subtitle: '轻松破营 · 锦囊免费体验',
    clearRate: '★ 新锐难',
    accent: '#78F0A4',
    badge: '新锐试锋 · 锦囊免费试用',
    diff: 1,
    hpMult: 0.72,
    powerMult: 0.72,
    defMult: 1.15,
    skinIdx: 0,
    roundsToWin: 1,
    rewardPts: 3,
    expReward: 20,
    freeTactics: true,
    bossRage: false,
    rageBurst: 0,
    quote: '报上名来！先过我这先锋营，再谈替家乡冲榜！',
  },
  {
    floor: 2,
    tag: '第 2 关',
    title: '宗师名将',
    subtitle: '半程激昂 · 善用锦囊破局',
    clearRate: '★★★★ 宗师',
    accent: '#FF8658',
    badge: '宗师守关 · 激昂斗志来袭',
    diff: 3,
    hpMult: 1.56,
    powerMult: 1.32,
    defMult: 0.85,
    skinIdx: 2,
    roundsToWin: 1,
    rewardPts: 15,
    expReward: 65,
    freeTactics: false,
    bossRage: true,
    rageBurst: 38,
    quote: '能闯至此关算有几分本事！待我斗志激昂，看你如何接招！',
  },
  {
    floor: 3,
    tag: '第 3 关',
    title: '无双封神',
    subtitle: '40秒单局决胜 · 战区+50分',
    clearRate: '★★★★★ 无双',
    accent: '#E69CFF',
    badge: '无双决胜 · 战区 +50 积分',
    diff: 3,
    hpMult: 1.92,
    powerMult: 1.46,
    defMult: 0.80,
    skinIdx: 3,
    roundsToWin: 1,
    rewardPts: 50,
    expReward: 150,
    freeTactics: false,
    bossRage: true,
    rageBurst: 55,
    quote: '无双之巅，唯强手可登！单局定胜负，胜我便名震九州！',
  },
];

export const VIRAL_TACTICS = [
  { id: 'heal',   name: '回春', icon: '🍵', color: '#58E89E', desc: '瞬回26%体力' },
  { id: 'rage',   name: '借东风', icon: '🔥', color: '#FF9A3C', desc: '瞬增60%怒气' },
  { id: 'shield', name: '金刚盾', icon: '🛡', color: '#64D4FF', desc: '3.2秒霸体减伤45%' },
];

// 每日 24 点轮换的「天命异变」战局词条（皮肤毕业后依然天天有全新玩法！）
export const VIRAL_DAILY_MODIFIERS = [
  { id: 'shura',    name: '锐锋破竹', tag: '攻势+35%', desc: '今日异变：双方攻势威力 +35%，招招凌厉！', color: '#FF6B5A' },
  { id: 'parryHeal',name: '铁壁回春', tag: '弹反回气', desc: '今日异变：成功弹反/格挡可瞬回体力！', color: '#58F0A8' },
  { id: 'rageStorm',name: '烈火蓄势', tag: '双倍蓄怒', desc: '今日异变：双方怒气回复翻倍，绝技对轰！', color: '#FFB84D' },
  { id: 'comboWind',name: '连招如风', tag: '连击暴增', desc: '今日异变：高连击增伤翻倍，行云流水破阵！', color: '#7CE8FF' },
  { id: 'desperate',name: '背水一战', tag: '逆境昂扬', desc: '今日异变：体力低于40%时攻势暴涨 +40%！', color: '#FF86D0' },
  { id: 'flashGod', name: '疾影一闪', tag: '一闪强化', desc: '今日异变：蓄力完美一闪额外增伤 +30%！', color: '#FFE878' },
];

export function getDailyModifier(dayKey = '') {
  const parts = String(dayKey || '2026-12-27').split('-').map(Number);
  const seed = (parts[0] || 2026) * 372 + (parts[1] || 1) * 31 + (parts[2] || 1);
  return VIRAL_DAILY_MODIFIERS[((seed % VIRAL_DAILY_MODIFIERS.length) + VIRAL_DAILY_MODIFIERS.length) % VIRAL_DAILY_MODIFIERS.length];
}

// 18 位名将独立「官爵武魂」长线养成阶梯（永不封顶，驱动全名将收集与练满！）
export const VIRAL_HERO_RANKS = [
  { level: 1, title: '校尉',   minExp: 0,    color: '#D8C6A8', seal: '尉' },
  { level: 2, title: '都尉',   minExp: 50,   color: '#94E8B8', seal: '都' },
  { level: 3, title: '偏将军', minExp: 140,  color: '#7CE0FF', seal: '偏' },
  { level: 4, title: '镇国大将', minExp: 300, color: '#FFD86B', seal: '镇' },
  { level: 5, title: '封疆柱国', minExp: 560, color: '#FF9858', seal: '柱' },
  { level: 6, title: '无双武圣', minExp: 960, color: '#F09EFF', seal: '圣' },
];

export function getViralHeroRank(exp = 0) {
  let cur = VIRAL_HERO_RANKS[0];
  let next = VIRAL_HERO_RANKS[1] || null;
  for (let i = 0; i < VIRAL_HERO_RANKS.length; i++) {
    if (exp >= VIRAL_HERO_RANKS[i].minExp) {
      cur = VIRAL_HERO_RANKS[i];
      next = VIRAL_HERO_RANKS[i + 1] || null;
    }
  }
  const extraStar = cur.level >= 6 ? Math.floor((exp - cur.minExp) / 200) : 0;
  return { ...cur, exp, next, extraStar, fullTitle: extraStar > 0 ? `${cur.title}★${extraStar}` : cur.title };
}

export function getViralComboTier(combo) {
  if (combo >= 18) return { min: 18, title: '陆地剑仙', label: '陆地剑仙', color: '#FF70FF', glow: '#FF86FF', mult: 1.32, dmgBonus: 1.32 };
  if (combo >= 12) return { min: 12, title: '天下无双', label: '天下无双', color: '#FFE670', glow: '#FFB830', mult: 1.24, dmgBonus: 1.24 };
  if (combo >= 8)  return { min: 8,  title: '横扫千军', label: '横扫千军', color: '#FF8644', glow: '#FF6024', mult: 1.16, dmgBonus: 1.16 };
  if (combo >= 5)  return { min: 5,  title: '锐不可当', label: '锐不可当', color: '#66E8FF', glow: '#40C8FF', mult: 1.10, dmgBonus: 1.10 };
  if (combo >= 3)  return { min: 3,  title: '势如破竹', label: '势如破竹', color: '#B8FF94', glow: '#58E078', mult: 1.05, dmgBonus: 1.05 };
  return null;
}

export function computeViralBoard(myProvinceId, myScore = 0, daySeed = 1) {
  const list = VIRAL_PROVINCES.map((p, idx) => {
    const jitter = ((daySeed * 37 + idx * 91) % 340) - 120;
    const score = p.base + jitter + (p.id === myProvinceId ? myScore * 12 : 0);
    return { ...p, score };
  });
  list.sort((a, b) => b.score - a.score);
  list.forEach((p, idx) => { p.rank = idx + 1; });
  const myIndex = Math.max(0, list.findIndex((p) => p.id === myProvinceId));
  const myEntry = list[myIndex] || list[0];
  const above = myIndex > 0 ? list[myIndex - 1] : null;
  const gapToAbove = above ? Math.max(1, Math.ceil((above.score - myEntry.score) / 12)) : 0;
  return {
    top3: list.slice(0, 3),
    all: list,
    list,
    myRank: myIndex + 1,
    myEntry,
    myProv: myEntry,
    above,
    aboveProv: above,
    gapToAbove,
  };
}

// =========================================================================
// 无尽肉鸽「百将演武」14 张古代兵法神技卡池（蓝·良策 / 紫·奇谋 / 金·绝世）
// =========================================================================
export const VIRAL_ROGUE_CARDS = [
  { id: 'vamp',     name: '青囊汲气', rarity: 'epic',   seal: '汲', color: '#FF6478', desc: '每次命中转化 12% 攻势为自身体力回复', maxStack: 3 },
  { id: 'crit',     name: '虎啸会心', rarity: 'rare',   seal: '暴', color: '#FFAE4C', desc: '会心率 +26%，会心一击造成 1.80× 威力', maxStack: 3 },
  { id: 'flash',    name: '雷霆一闪', rarity: 'epic',   seal: '闪', color: '#FFE878', desc: '蓄力一闪威力 +50% 且必破防', maxStack: 3 },
  { id: 'combo',    name: '破军连击', rarity: 'rare',   seal: '连', color: '#7CE8FF', desc: '每次连击额外增伤 +6%（最高叠至 +120%）', maxStack: 3 },
  { id: 'rageGain', name: '连环火计', rarity: 'rare',   seal: '怒', color: '#FF8642', desc: '怒气回复速度 +70%，绝技释放不停', maxStack: 3 },
  { id: 'ultPow',   name: '借风破阵', rarity: 'epic',   seal: '绝', color: '#D88CFF', desc: '开局自带 +50% 怒气，绝技大招威力 +35%', maxStack: 2 },
  { id: 'beserk',   name: '背水一战', rarity: 'epic',   seal: '昂', color: '#FF5448', desc: '体力低于 45% 时，全场攻势威力 +48%', maxStack: 2 },
  { id: 'execute',  name: '破阵夺旗', rarity: 'rare',   seal: '破', color: '#FF8C72', desc: '对体力低于 32% 的对手额外造成 +65% 终结伤', maxStack: 2 },
  { id: 'parry',    name: '八卦金钟', rarity: 'rare',   seal: '御', color: '#64E8B8', desc: '所受攻势减免 16%，完美弹反瞬回 15% 体力', maxStack: 3 },
  { id: 'vital',    name: '华佗秘方', rarity: 'rare',   seal: '寿', color: '#64F096', desc: '立即回复 45% 体力，且体力上限永久 +20%', maxStack: 3 },
  { id: 'swift',    name: '轻功绝影', rarity: 'rare',   seal: '影', color: '#88C8FF', desc: '攻势威力 +18%，技能冷却缩减 22%', maxStack: 3 },
  { id: 'thorns',   name: '玄甲反震', rarity: 'rare',   seal: '震', color: '#B4D0FF', desc: '受击时反震 30% 劲力并震退近身对手', maxStack: 2 },
  { id: 'wushuang', name: '无双战尊', rarity: 'legend', seal: '尊', color: '#FFE468', desc: '【绝世】全攻 +30%、减伤 18%、体力上限 +25%！', maxStack: 2 },
  { id: 'immortal', name: '九转回春', rarity: 'legend', seal: '罡', color: '#F6A8FF', desc: '【绝世】危急濒危自动绝处回春并瞬回 45% 体力（每层限1次）！', maxStack: 1 },
];

// 法定合规与适龄提示标准文案（CADPA 12+ & 标准 48 字《健康游戏忠告》& 隐私声明）
export const COMPLIANCE_INFO = {
  ageTag: '12+',
  healthAdvice: '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
  ageDetails: [
    '1. 本游戏为古代历史名将冷兵器武艺切磋对战作品，适用于年满 12 周岁及以上的用户，建议未成年人在家长监护下使用。',
    '2. 游戏画面为国风武侠漫画演武风格，无真实暴力血腥内容，内含竞技对抗与好友切磋玩法。',
    '3. 当前版本为纯体验/激励广告演示模式，不含任何充值付费与抽奖消费功能。',
  ],
  privacyDetails: [
    '· 本地数据：您的战绩、外观解锁与出战选择仅保存在本机浏览器本地存储（localStorage），不会上传或泄露您的个人隐私信息。',
    '· 演武榜单：首页战区荣誉榜与战绩评定为单机演武估算基准，接入官方联机服后将同步真实数据。',
    '· 好友联机：开启好友 1v1 联机时仅传输实时房间号与按键指令，不采集通讯录或敏感身份数据。',
  ],
};

export function rollRogueCards(ownedCounts = {}, floor = 1, forceHighRarity = false) {
  const avail = VIRAL_ROGUE_CARDS.filter((c) => (ownedCounts[c.id] || 0) < (c.maxStack || 3));
  const pool = avail.length >= 3 ? avail : VIRAL_ROGUE_CARDS;
  const isBossFloor = floor > 0 && floor % 3 === 0;
  const weightOf = (c) => {
    if (forceHighRarity || isBossFloor) {
      return c.rarity === 'legend' ? 3.2 : c.rarity === 'epic' ? 3.5 : 1.0;
    }
    return c.rarity === 'legend' ? (floor >= 3 ? 1.4 : 0.65) : c.rarity === 'epic' ? 2.2 : 3.2;
  };
  const chosen = [];
  const remaining = [...pool];
  while (chosen.length < 3 && remaining.length > 0) {
    let totalW = 0;
    for (const c of remaining) totalW += weightOf(c);
    let r = Math.random() * totalW;
    let pickIdx = 0;
    for (let i = 0; i < remaining.length; i++) {
      r -= weightOf(remaining[i]);
      if (r <= 0) { pickIdx = i; break; }
    }
    chosen.push(remaining.splice(pickIdx, 1)[0]);
  }
  // 广告保底刷牌时强制至少 1 张金卡或紫卡！
  if (forceHighRarity && !chosen.some((c) => c.rarity === 'legend' || c.rarity === 'epic')) {
    const high = pool.find((c) => c.rarity === 'legend' || c.rarity === 'epic');
    if (high) chosen[0] = high;
  }
  return chosen;
}

export function summarizeRogueMods(ownedCounts = {}) {
  const s = (id) => ownedCounts[id] || 0;
  return {
    lifesteal: Math.min(0.40, s('vamp') * 0.12),
    critChance: Math.min(0.85, s('crit') * 0.26),
    critMult: 1.80,
    flashBonus: 1 + s('flash') * 0.50,
    flashBreak: s('flash') > 0,
    comboStep: s('combo') * 0.06,
    rageMult: 1 + s('rageGain') * 0.70,
    startRage: Math.min(100, s('ultPow') * 50),
    ultBonus: 1 + s('ultPow') * 0.35,
    lowHpAtkBonus: s('beserk') * 0.48,
    executeBonus: s('execute') * 0.65,
    dmgReduce: Math.min(0.55, s('parry') * 0.16 + s('wushuang') * 0.18),
    parryHealPct: Math.min(0.40, s('parry') * 0.15),
    atkBonus: 1 + s('swift') * 0.18 + s('wushuang') * 0.30,
    cdScale: Math.max(0.45, 1 - s('swift') * 0.22),
    thornsPct: Math.min(0.60, s('thorns') * 0.30),
    hasImmortal: s('immortal') > 0,
    totalCount: Object.values(ownedCounts).reduce((a, b) => a + b, 0),
  };
}

export function buildViralShareText({ provinceName, heroName, enemyName, won, floor, maxCombo, parries, beatPct, enemyHpPct, perfectFlashes, heroRankTitle = '', elapsedSec = 0, mode = 'viral', rogueCardsCount = 0 }) {
  const rankTag = heroRankTitle ? `[${heroRankTitle}]` : '';
  const speedTag = elapsedSec > 0 ? `${Math.round(elapsedSec)}秒` : '';
  if (mode === 'roguelike') {
    return `【名将破阵·百将演武】我用${rankTag}${heroName}携 ${rogueCardsCount} 道古代兵法奇谋连闯至第 ${floor} 层，最高打出 ${maxCombo} 连击！快来一起切磋破纪录！`;
  }
  if (won && floor >= 3) {
    return `【名将破阵·无双封神】我用${rankTag}${heroName}${speedTag}单局力克无双守将${enemyName}，为「${provinceName}」战区添彩！最高 ${maxCombo} 连击、${perfectFlashes} 次完美一闪！`;
  }
  if (won && floor >= 2) {
    return `【名将破阵·全民破阵】我代表「${provinceName}」用${rankTag}${heroName}${speedTag}攻破宗师名将${enemyName}！最高 ${maxCombo} 连击、${perfectFlashes} 次完美一闪、${parries} 次弹反！`;
  }
  if (won) {
    return `【名将破阵】刚用${rankTag}${heroName}${speedTag}破营首捷，正在挑战宗师名将${enemyName}！最高打出 ${maxCombo} 连击，演武评分 ${beatPct}！`;
  }
  if (enemyHpPct <= 28) {
    return `【名将破阵】好可惜！只差对手最后 ${enemyHpPct}% 体力就能攻破宗师名将${enemyName}！我用${heroName}打出了 ${maxCombo} 连击，等你来切磋！`;
  }
  return `【名将破阵】今日宗师名将${enemyName}半程激昂太硬核了！我用${heroName}已打出 ${maxCombo} 连击，欢迎来切磋一指破阵！`;
}
