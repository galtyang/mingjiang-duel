// 全民破阵 · 爆款实验版核心配置：全国34省市战区荣誉榜 + 每日3关地狱冲榜 + 3大军师锦囊 + 微信群战书生成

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
    subtitle: '10秒爽破 · 轻松热身',
    clearRate: '91.4%通关',
    accent: '#78F0A4',
    badge: '通关率 91.4% · 10秒爽破',
    diff: 0,
    hpMult: 0.56,
    powerMult: 0.58,
    defMult: 1.24,
    skinIdx: 0,
    roundsToWin: 1,
    rewardPts: 3,
    quote: '报上名来！先过我这先锋营，再谈替家乡冲榜！',
  },
  {
    floor: 2,
    tag: '第 2 关',
    title: '地狱名将',
    subtitle: '九成九止步此关 · 锦囊翻盘',
    clearRate: '0.48%通关',
    accent: '#FF8658',
    badge: '今日全服通关率仅 0.48%',
    diff: 2,
    hpMult: 1.18,
    powerMult: 1.06,
    defMult: 0.94,
    skinIdx: 2,
    roundsToWin: 1,
    rewardPts: 15,
    quote: '九成九的挑战者都倒在这关！善用「完美一闪」与「锦囊」方有一线生机！',
  },
  {
    floor: 3,
    tag: '第 3 关',
    title: '无双封神',
    subtitle: '终极封神 · 战区狂加50分',
    clearRate: '0.09%通关',
    accent: '#E69CFF',
    badge: '终极封神 · 战区 +50 积分',
    diff: 3,
    hpMult: 1.36,
    powerMult: 1.18,
    defMult: 0.88,
    skinIdx: 3,
    roundsToWin: 1,
    rewardPts: 50,
    quote: '能闯到无双之巅者万中无一！胜我，你便是今日名震全国的破阵之王！',
  },
];

export const VIRAL_TACTICS = [
  { id: 'heal',   name: '回春', icon: '🍵', color: '#58E89E', desc: '瞬回38%气血' },
  { id: 'rage',   name: '借东风', icon: '🔥', color: '#FF9A3C', desc: '怒气瞬满放绝技' },
  { id: 'shield', name: '金刚盾', icon: '🛡', color: '#64D4FF', desc: '5秒霸体减伤60%' },
];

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

export function buildViralShareText({ provinceName, heroName, enemyName, won, floor, maxCombo, parries, beatPct, enemyHpPct, perfectFlashes }) {
  if (won && floor >= 2) {
    return `🏆【名将破阵·全民冲榜】我代表「${provinceName}」用${heroName}单手打穿今日0.48%地狱名将${enemyName}！最高${maxCombo}连斩、${perfectFlashes}次完美一闪、${parries}次神级弹反，超越全国${beatPct}%玩家！群里还有谁敢替家乡出战？`;
  }
  if (won) {
    return `⚔️【名将破阵】刚用${heroName}替「${provinceName}」10秒秒杀先锋，正在冲击今日0.48%通关率地狱名将${enemyName}！打出${maxCombo}连击，超越${beatPct}%玩家！`;
  }
  if (enemyHpPct <= 25) {
    return `😤 气死了！！差最后${enemyHpPct}%血就能代表「${provinceName}」斩杀今日地狱名将${enemyName}！${heroName}已打出${maxCombo}连斩，兄弟们快来帮家乡补最后一刀！`;
  }
  return `🔥 今日0.48%地狱名将${enemyName}太猛了！我代表「${provinceName}」正在苦战，已连斩${maxCombo}下，群里有没有高手能一指破阵？`;
}
