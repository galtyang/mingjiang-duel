// 全民破阵 · 爆款实验版核心配置：全国34省市战区荣誉榜 + 每日3关宗师冲榜 + 3大军师锦囊 + 微信群战书生成

const VIRAL_PROVINCES = [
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

const VIRAL_STAGES_PROFILE = [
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
    roundTime: 60,
    rewardPts: 3,
    repeatPts: 1,
    expReward: 20,
    repeatExp: 8,
    freeTactics: true,
    bossRage: false,
    rageBurst: 0,
    rageDmgBonus: 1.0,
    rageShieldDur: 0,
    quote: '报上名来！先过我这先锋营，再谈替家乡冲榜！',
  },
  {
    floor: 2,
    tag: '第 2 关',
    title: '宗师名将',
    subtitle: '半程激昂 · 首通解锁名将皮',
    clearRate: '★★★ 宗师',
    accent: '#FF8658',
    badge: '宗师守关 · 激昂斗志来袭',
    diff: 2,
    hpMult: 1.18,
    powerMult: 1.05,
    defMult: 0.95,
    skinIdx: 2,
    roundsToWin: 1,
    roundTime: 60,
    rewardPts: 15,
    repeatPts: 5,
    expReward: 65,
    repeatExp: 20,
    freeTactics: false,
    bossRage: true,
    rageBurst: 25,
    rageDmgBonus: 1.10,
    rageShieldDur: 1.2,
    quote: '能闯至此关算有几分本事！待我斗志激昂，看你如何接招！',
  },
  {
    floor: 3,
    tag: '第 3 关',
    title: '无双封神',
    subtitle: '58秒无双硬仗 · 首通+50分',
    clearRate: '★★★★★ 无双',
    accent: '#E69CFF',
    badge: '无双决胜 · 首通战区 +50 分',
    diff: 3,
    hpMult: 1.42,
    powerMult: 1.18,
    defMult: 0.92,
    skinIdx: 3,
    roundsToWin: 1,
    roundTime: 58,
    rewardPts: 50,
    repeatPts: 15,
    expReward: 150,
    repeatExp: 45,
    freeTactics: false,
    bossRage: true,
    rageBurst: 35,
    rageDmgBonus: 1.11,
    rageShieldDur: 1.3,
    quote: '无双之巅，唯强手可登！单局硬碰硬，胜我便名震九州！',
  },
];

const VIRAL_TACTICS = [
  { id: 'heal',   name: '回春', icon: '🍵', color: '#58E89E', desc: '瞬回26%体力' },
  { id: 'rage',   name: '借东风', icon: '🔥', color: '#FF9A3C', desc: '瞬增60%怒气' },
  { id: 'shield', name: '金刚盾', icon: '🛡', color: '#64D4FF', desc: '3.2秒霸体减伤45%' },
];

// 每日 24 点轮换的「今日天命」我方专属祝福（仅对我方生效，绝不反向强化 Boss！）
const VIRAL_DAILY_MODIFIERS = [
  { id: 'shura',    seal: '锋', name: '锐锋破竹', tag: '我方攻+35%', shortRule: '我方全招式伤害 +35%', desc: '今日我方专属天命：您所有普攻、技能与绝技伤害提升 35%，助您强势破关！', tip: '推荐重锋猛将开场抢攻，迅速把 Boss 打进破防与斩杀线！', color: '#FF6B5A' },
  { id: 'parryHeal',seal: '壁', name: '铁壁回春', tag: '弹反瞬回体', shortRule: '我方弹反/格挡瞬回体力', desc: '今日我方专属天命：您每次成功格挡或完美弹反，立即回复自身体力！', tip: '紧盯顶部红光预警按「弹反」，一边破招反杀一边持续回血！', color: '#58F0A8' },
  { id: 'rageStorm',seal: '怒', name: '烈火蓄势', tag: '我方双倍怒', shortRule: '我方怒气回复速度翻倍', desc: '今日我方专属天命：您的普攻、受击与技能攒怒速度翻倍，绝技连发！', tip: '善用小技能衔接满怒大招触发连携，一局轰出 2~3 次全屏绝技！', color: '#FFB84D' },
  { id: 'comboWind',seal: '风', name: '连招如风', tag: '连击伤翻倍', shortRule: '我方连击倍率加成翻倍', desc: '今日我方专属天命：您打出高连击段数时，连击增伤倍率额外翻倍！', tip: '疾骑快攻名将连续压制叠连段，打出畅快淋漓的连击爆发！', color: '#7CE8FF' },
  { id: 'desperate',seal: '昂', name: '背水一战', tag: '残血攻+40%', shortRule: '我方体力<40% 攻+40%', desc: '今日我方专属天命：当您体力低于 40% 时全攻暴涨 +40%，绝境越战越勇！', tip: '残血别慌！趁 +40% 攻击加成打出「完美一闪」或大招极限翻盘！', color: '#FF86D0' },
  { id: 'flashGod', seal: '闪', name: '疾影一闪', tag: '一闪+35%伤', shortRule: '我方完美一闪额外 +35% 伤', desc: '今日我方专属天命：您长按蓄力触发「完美一闪」时额外造成 +35% 破防伤害！', tip: '按住主战键看外围鎏金环松手，一刀破防重创第 3 关无双 Boss！', color: '#FFE878' },
];

// 每日登录「7 日连签阶梯大礼」（7 天循环领不完 + 累计连签送开局怒气祝福！）
const VIRAL_LOGIN_REWARDS = [
  { day: 1, title: '积分 +10',   sub: '官爵历练 +30',     pts: 10,  exp: 30,  kind: 'pts',    icon: '🏅', accent: '#78F0A4' },
  { day: 2, title: '积分 +15',   sub: '历练+45·启战气',   pts: 15,  exp: 45,  kind: 'pts',    icon: '🔥', accent: '#7CE0FF' },
  { day: 3, title: '限定神兵皮', sub: '永久兵器+20分',    pts: 20,  exp: 50,  kind: 'weapon', icon: '⚔',  accent: '#FFD86B', major: true },
  { day: 4, title: '积分 +25',   sub: '历练+60·战气升',   pts: 25,  exp: 60,  kind: 'pts',    icon: '⚡', accent: '#98D8FF' },
  { day: 5, title: '名将战甲皮', sub: '永久战甲+30分',    pts: 30,  exp: 80,  kind: 'armor',  icon: '🛡', accent: '#FF9E64', major: true },
  { day: 6, title: '积分 +40',   sub: '历练+90·满战气',   pts: 40,  exp: 90,  kind: 'pts',    icon: '👑', accent: '#E8A4FF' },
  { day: 7, title: '史诗双皮肤大礼', sub: '永久战甲+神兵双外观 + 100 战区积分 + 160 历练！', pts: 100, exp: 160, kind: 'bundle', icon: '🎁', accent: '#FFE878', grand: true },
];

function getLoginStreakBonus(streakDays = 0) {
  const s = Math.max(0, Number(streakDays) || 0);
  if (s >= 6) return { ragePct: 35, label: '连签6天+ · 开局自带+35%怒气', short: '开局+35%怒' };
  if (s >= 4) return { ragePct: 25, label: '连签4天+ · 开局自带+25%怒气', short: '开局+25%怒' };
  if (s >= 2) return { ragePct: 15, label: '连签2天+ · 开局自带+15%怒气', short: '开局+15%怒' };
  return { ragePct: 0, label: '连签满2天解锁：开局自带+15%怒气祝福！', short: '连签2天送怒气' };
}

function getDailyModifier(dayKey = '') {
  const parts = String(dayKey || '2026-12-27').split('-').map(Number);
  const seed = (parts[0] || 2026) * 372 + (parts[1] || 1) * 31 + (parts[2] || 1);
  return VIRAL_DAILY_MODIFIERS[((seed % VIRAL_DAILY_MODIFIERS.length) + VIRAL_DAILY_MODIFIERS.length) % VIRAL_DAILY_MODIFIERS.length];
}

// 18 位名将独立「官爵武魂」长线养成阶梯（永不封顶，驱动全名将收集与练满！）
const VIRAL_HERO_RANKS = [
  { level: 1, title: '校尉',   minExp: 0,    color: '#D8C6A8', seal: '尉' },
  { level: 2, title: '都尉',   minExp: 50,   color: '#94E8B8', seal: '都' },
  { level: 3, title: '偏将军', minExp: 140,  color: '#7CE0FF', seal: '偏' },
  { level: 4, title: '镇国大将', minExp: 300, color: '#FFD86B', seal: '镇' },
  { level: 5, title: '封疆柱国', minExp: 560, color: '#FF9858', seal: '柱' },
  { level: 6, title: '无双武圣', minExp: 960, color: '#F09EFF', seal: '圣' },
];

function getViralHeroRank(exp = 0) {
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

function getViralComboTier(combo) {
  if (combo >= 18) return { min: 18, title: '陆地剑仙', label: '陆地剑仙', color: '#FF70FF', glow: '#FF86FF', mult: 1.32, dmgBonus: 1.32 };
  if (combo >= 12) return { min: 12, title: '天下无双', label: '天下无双', color: '#FFE670', glow: '#FFB830', mult: 1.24, dmgBonus: 1.24 };
  if (combo >= 8)  return { min: 8,  title: '横扫千军', label: '横扫千军', color: '#FF8644', glow: '#FF6024', mult: 1.16, dmgBonus: 1.16 };
  if (combo >= 5)  return { min: 5,  title: '锐不可当', label: '锐不可当', color: '#66E8FF', glow: '#40C8FF', mult: 1.10, dmgBonus: 1.10 };
  if (combo >= 3)  return { min: 3,  title: '势如破竹', label: '势如破竹', color: '#B8FF94', glow: '#58E078', mult: 1.05, dmgBonus: 1.05 };
  return null;
}

function computeViralBoard(myProvinceId, myScore = 0, daySeed = 1) {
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
const VIRAL_ROGUE_CARDS = [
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

// 统一商业化激励视频广告位配置（拿到微信/抖音正式广告位 ID 后直接填入此处，无需改业务代码）
const PLATFORM_AD_CONFIG = {
  wechatRewardedId: '', // 微信流量主激励视频 ID，例如 'adunit-xxxxxxxxxxxxxxxx'（未填时微信首版自动切至「首版限免」直领，防审核驳回！）
  douyinRewardedId: '', // 抖音流量主激励视频 ID，例如 'xxxxxxxxxxxx'
};

// 微信小游戏已备案自建联机域名配置位（未配置时微信首版自动隐藏好友联机按钮，零域名成本快速过审；上线后填入 wss://你的备案域名/ws 即可秒开！）
const PLATFORM_NET_CONFIG = {
  wechatRelayUrl: '', // 例如 'wss://duel.yourdomain.com/ws'
};

// 法定合规与适龄提示标准配置（对标主流微信小程序/抖音小游戏全套 10 大合规展示项）
const COMPLIANCE_INFO = {
  appName: '一指格斗',
  version: 'V1.0',
  ageTag: '12+',
  copyrightOwner: '一指格斗研发团队',
  copyrightRegNo: '软著登记受理中',
  icpFilingNo: '小程序ICP备案审核中',
  supportEmail: 'support@mingjiangduel.game',
  healthAdvice: '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。',
  privacySummary: [
    '欢迎体验《一指格斗》！在您开始游戏前，请仔细阅读并了解以下隐私与服务要点：',
    '1. 最小必要本地存储：您的通关进度、外观解锁与设置仅保存在本机本地存储，不采集通讯录、位置或敏感身份信息。',
    '2. 好友联机与激励广告：仅当您主动发起好友约战或点击「看广告」按钮时，才会传输房间指令或拉起平台官方广告组件。',
    '3. 未成年人保护：本游戏适用 12 周岁及以上用户，严格执行国家防沉迷限玩规定，且不含任何现金充值与付费抽奖功能。',
    '4. 您的权利：您可随时在首页底部「12+ 合规与帮助」中联系客服、举报反馈或一键撤回隐私授权并清空全部本地数据。',
  ],
  ageDetails: [
    '1. 本游戏为古代历史名将冷兵器武艺切磋对战作品，适用于年满 12 周岁及以上的用户，建议未成年人在家长监护下使用。',
    '2. 游戏画面为国风武侠漫画演武风格，无真实暴力血腥内容，无陌生人自由文本聊天功能。',
    '3. 未成年人防沉迷：接入小游戏平台实名认证与防沉迷体系，未满 18 周岁用户仅可在周五、周六、周日及法定节假日每日 20:00–21:00 体验 1 小时。',
    '4. 消费提示：当前为纯体验/激励广告模式（IAA），不含任何充值付费与现金抽奖功能。',
  ],
  privacyDetails: [
    '· 本地存储：您的战绩、外观解锁与设置仅保存在本机本地存储，可随时点击下方「撤回同意并清除数据」一键彻底清空。',
    '· 演武榜单：首页战区荣誉榜与战绩评定为单机演武估算基准，接入官方联机服后同步真实数据。',
    '· 好友联机：发起好友 3 局 2 胜约战时仅传输 6 位房间号与按键指令，不采集通讯录或聊天内容。',
  ],
};

function rollRogueCards(ownedCounts = {}, floor = 1, forceHighRarity = false) {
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

function summarizeRogueMods(ownedCounts = {}) {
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

function buildViralShareText({ provinceName, heroName, enemyName, won, floor, maxCombo, parries, beatPct, enemyHpPct, perfectFlashes, heroRankTitle = '', elapsedSec = 0, mode = 'viral', rogueCardsCount = 0 }) {
  const rankTag = heroRankTitle ? `[${heroRankTitle}]` : '';
  const speedTag = elapsedSec > 0 ? `${Math.round(elapsedSec)}秒` : '';
  if (mode === 'roguelike') {
    return `【一指格斗·无尽肉鸽】我用${rankTag}${heroName}携 ${rogueCardsCount} 道古代兵法奇谋连闯至第 ${floor} 层，最高打出 ${maxCombo} 连击！快来单指切磋破纪录！`;
  }
  if (won && floor >= 3) {
    return `【一指格斗·无双封神】我用${rankTag}${heroName}${speedTag}单局力克无双守将${enemyName}，为「${provinceName}」战区添彩！最高 ${maxCombo} 连击、${perfectFlashes} 次完美一闪！`;
  }
  if (won && floor >= 2) {
    return `【一指格斗·每日破阵】我代表「${provinceName}」用${rankTag}${heroName}${speedTag}击败宗师名将${enemyName}！最高 ${maxCombo} 连击、${perfectFlashes} 次完美一闪、${parries} 次弹反！`;
  }
  if (won) {
    return `【一指格斗】刚用${rankTag}${heroName}${speedTag}单指连招首捷，正在挑战宗师名将${enemyName}！最高打出 ${maxCombo} 连击，演武评分 ${beatPct}！`;
  }
  if (enemyHpPct <= 28) {
    return `【一指格斗】好可惜！只差对手最后 ${enemyHpPct}% 体力就能击败宗师名将${enemyName}！我用${heroName}打出了 ${maxCombo} 连击，等你来切磋！`;
  }
  return `【一指格斗】今日宗师名将${enemyName}半程激昂太硬核了！我用${heroName}已打出 ${maxCombo} 连击，欢迎来切磋单指连招格斗！`;
}

module.exports = { VIRAL_PROVINCES, VIRAL_STAGES_PROFILE, VIRAL_TACTICS, VIRAL_DAILY_MODIFIERS, VIRAL_LOGIN_REWARDS, getLoginStreakBonus, getDailyModifier, VIRAL_HERO_RANKS, getViralHeroRank, getViralComboTier, computeViralBoard, VIRAL_ROGUE_CARDS, PLATFORM_AD_CONFIG, PLATFORM_NET_CONFIG, COMPLIANCE_INFO, rollRogueCards, summarizeRogueMods, buildViralShareText };
