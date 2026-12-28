// Lightweight zero-dependency ZH / EN localization for WeChat & Overseas H5 releases
const { loadLocal, saveLocal, isWeChat } = require('../platform/adapter.js');

function detectDefaultLang() {
  const saved = loadLocal('mingjiang_lang', '');
  if (saved === 'en' || saved === 'zh') return saved;
  if (isWeChat) return 'zh';
  try {
    const nav = (typeof navigator !== 'undefined' && (navigator.language || (navigator.languages && navigator.languages[0]))) || 'zh';
    return String(nav).toLowerCase().startsWith('zh') ? 'zh' : 'en';
  } catch (_) {
    return 'zh';
  }
}

let currentLang = detectDefaultLang();

function getLang() {
  return currentLang;
}

function isEn() {
  return currentLang === 'en';
}

function toggleLang() {
  currentLang = currentLang === 'zh' ? 'en' : 'zh';
  saveLocal('mingjiang_lang', currentLang);
  return currentLang;
}

const EN_GENERAL_NAMES = {
  xiangyu: 'Xiang Yu',
  guanyu: 'Guan Yu',
  yuefei: 'Yue Fei',
  mulan: 'Hua Mulan',
  lvbu: 'Lu Bu',
  huoqubing: 'Huo Qubing',
  baiqi: 'Bai Qi',
  muguiying: 'Mu Guiying',
  qinqiong: 'Qin Qiong',
  xinqiji: 'Xin Qiji',
  hanxin: 'Han Xin',
  qijiguang: 'Qi Jiguang',
  licunxiao: 'Li Cunxiao',
  xuerengui: 'Xue Rengui',
  yangzaixing: 'Yang Zaixing',
  changyuchun: 'Chang Yuchun',
  liguang: 'Li Guang',
  zhaokuangyin: 'Zhao Kuangyin',
  soldier: 'Vanguard Guard',
};

const EN_ARCHETYPES = {
  heavy: 'Heavy',
  swift: 'Swift',
  tactic: 'Tactic',
};

const STRINGS = {
  titleMain: { zh: '一指格斗', en: 'ONE-TAP FIGHTER' },
  titleSub: { zh: '单指极简动作格斗 · 关公战秦琼 · 一指连招弹反一闪', en: 'One-Tap Dynasty 1v1 Fighter · Instant Combos, Parries & Flash-Slash' },
  modeAi: { zh: '人机演武', en: 'VS AI' },
  modePvp: { zh: '双人同屏', en: '2P Local' },
  modeDaily: { zh: '每日名将', en: 'Daily Boss' },
  modeDailyDone: { zh: '今日已通关', en: 'Cleared' },
  modeOnline: { zh: '好友联机', en: 'Online 1v1' },
  ctaSelect: { zh: '挥师选将', en: 'CHOOSE HERO' },
  ctaDaily: { zh: '挑战名将', en: 'DAILY DUEL' },
  footerTag: { zh: '18位历史名将 · 19大战场 · 微信小游戏架构', en: '18 Historical Generals · 19 Battlefields · 3-Way Counter' },
  selectTitle: { zh: '点 将 台', en: 'SELECT GENERAL' },
  back: { zh: '返回', en: 'Back' },
  startBattle: { zh: '登坛开战', en: 'FIGHT!' },
  startDaily: { zh: '迎战名将', en: 'CHALLENGE' },
  clearedToday: { zh: '今日已通关', en: 'CLEARED TODAY' },
  comeTomorrow: { zh: '明日再来挑战', en: 'Return Tomorrow' },
  pause: { zh: '暂停', en: 'Pause' },
  resume: { zh: '继续', en: 'Resume' },
  sound: { zh: '音效', en: 'SFX' },
  muted: { zh: '静音', en: 'Mute' },
  pixel64: { zh: '64位', en: '64-Bit' },
  inkStyle: { zh: '水墨', en: 'Ink' },
  landscape: { zh: '横屏', en: 'Wide' },
  portrait: { zh: '竖屏', en: 'Tall' },
  advLabel: { zh: '克制 +15%', en: 'Counter +15%' },
  disLabel: { zh: '被克 -12%', en: 'Weak -12%' },
  rematch: { zh: '再战一场', en: 'Rematch' },
  reselect: { zh: '重选名将', en: 'Roster' },
  backSelect: { zh: '返回点将', en: 'Roster' },
  nextBoss: { zh: '迎战名将', en: 'Face Boss' },
  retryDaily: { zh: '重新挑战', en: 'Retry' },
  victoryDaily: { zh: '威震天下 · 两战全胜', en: 'DAILY CHAMPION!' },
  victoryTag: { zh: '凯旋', en: 'VICTORY' },
  deckHint: {
    zh: '滑轨移动 · 方向+挡 = 闪避(后退0.1s无敌) · 短按连斩 / 长按破防',
    en: 'Slide Move · Dir+Block = Dodge (0.1s i-frame) · Tap Combo / Hold Heavy',
  },
  btnMove: { zh: '移', en: 'MOV' },
  btnJump: { zh: '跃', en: 'JMP' },
  btnBlock: { zh: '挡', en: 'BLK' },
  btnDodgeHint: { zh: '闪', en: 'EVD' },
  btnAtk: { zh: '斩', en: 'ATK' },
  btnCharge: { zh: '绝', en: 'ULT' },
  skinWardrobe: { zh: '名将宝阁', en: 'ROYAL ARMORY' },
  skinWardrobeBtn: { zh: '名将宝阁', en: 'Armory' },
  skinPreviewBtn: { zh: '宝阁试穿', en: 'Armory' },
  skinTabArmor: { zh: '战甲皮肤', en: 'Armor Skins' },
  skinTabWeapon: { zh: '神兵皮肤', en: 'Weapon Skins' },
  skinEquipped: { zh: '已装备', en: 'Equipped' },
  skinEquipArmor: { zh: '装备此战甲', en: 'Equip Armor' },
  skinEquipWeapon: { zh: '装备此神兵', en: 'Equip Weapon' },
  skinLocked: { zh: '未解锁', en: 'Locked' },
  skinUnlockHint: { zh: '通关「每日名将」解锁', en: 'Clear Daily Boss to unlock' },
  skinGoDaily: { zh: '前往每日名将', en: 'Challenge Daily Boss' },
  poseIdle: { zh: '待机', en: 'Idle' },
  poseAttack: { zh: '挥斩', en: 'Slash' },
  poseBlock: { zh: '格挡', en: 'Block' },
  poseVictory: { zh: '凯旋', en: 'Win' },
  poseFlip: { zh: '转身', en: 'Flip' },
  viewBust: { zh: '立绘特写', en: 'Portrait' },
  viewFull: { zh: '全身动作', en: 'Full Body' },
  blockPromptBanner: { zh: '⚡ 格挡成功！速按【斩】架开兵器！', en: '⚡ BLOCKED! TAP [ATK] TO DEFLECT!' },
  blockPromptPerfect: { zh: '⚡ 完美格挡！速按【斩】架开兵器！', en: '⚡ PERFECT PARRY! TAP [ATK] TO CLASH!' },
};

function t(key) {
  const entry = STRINGS[key];
  if (!entry) return key;
  return entry[currentLang] || entry.zh;
}

function generalDisplayName(data) {
  if (!data) return '';
  if (currentLang !== 'en') return data.name;
  if (data.isSoldier) {
    const leaderEn = EN_GENERAL_NAMES[data.leaderId] || data.leaderName || 'General';
    return `${leaderEn}'s Guard`;
  }
  return EN_GENERAL_NAMES[data.id] || data.name;
}

function archetypeDisplayName(archId, fallbackZh) {
  if (currentLang === 'en') return EN_ARCHETYPES[archId] || fallbackZh;
  return fallbackZh;
}

module.exports = { getLang, isEn, toggleLang, EN_GENERAL_NAMES, EN_ARCHETYPES, t, generalDisplayName, archetypeDisplayName };
