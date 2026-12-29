// Lightweight zero-dependency ZH / EN localization for WeChat, CrazyGames & Overseas H5 releases
const { loadLocal, saveLocal, isWeChat, isDouyin, isCrazyGamesBuild, isOverseasBuild } = require('../platform/adapter.js');

function detectDefaultLang() {
  if (isWeChat || isDouyin) return 'zh';
  if (isCrazyGamesBuild() || isOverseasBuild()) return 'en';
  const saved = loadLocal('mingjiang_lang', '');
  if (saved === 'en' || saved === 'zh') return saved;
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

function setLang(lang) {
  if (lang !== 'zh' && lang !== 'en') return currentLang;
  currentLang = lang;
  saveLocal('mingjiang_lang', currentLang);
  return currentLang;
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

const EN_GENERAL_PROFILES = {
  xiangyu:      { era: 'Chu-Han Era',      weapon: 'Sky-Piercer Halberd',  title: 'Hegemon of Chu',      s1: 'Sink the Boats',   s2: 'Mountain Lift',    ult: 'Cauldron Smash',    bio: 'Overlord of Western Chu with unmatched brute force and devastating guard-crushing sweeps.' },
  guanyu:       { era: 'Three Kingdoms',   weapon: 'Green Dragon Blade',   title: 'God of War',          s1: 'Trailing Blade',   s2: 'Lone Blade',       ult: 'Azure Dragon Roar', bio: 'Peerless blade master of Shu Han whose sweeping crescent arcs command battlefield spacing.' },
  yuefei:       { era: 'Southern Song',    weapon: 'Liquan Divine Spear',  title: 'Loyal Marshal',       s1: 'Back-Thrust',      s2: 'Crimson River',    ult: 'Wrath of Loyalty',  bio: 'Undefeated Song strategist wielding lightning spear combos and resolute counter-thrusts.' },
  mulan:        { era: 'Northern Wei',     weapon: 'Twin Blossom Blades',  title: 'Heroine of Frontier', s1: 'Gale Step',        s2: 'Frontier Dash',    ult: 'Moonlit Steel',     bio: 'Agile dual-blade warrior who dances past enemy strikes with blinding aerial slashes.' },
  lvbu:         { era: 'Late Han',         weapon: 'Sky Piercer Ji',       title: 'Flying General',      s1: 'Thousand Sweep',   s2: 'Peerless Flurry',  ult: 'War God Descent',   bio: 'The fiercest duelists\' nightmare, overwhelming opponents with relentless halberd reach.' },
  huoqubing:    { era: 'Western Han',      weapon: 'Han Cavalry Lance',    title: 'Champion Marquis',    s1: 'Steppes Charge',   s2: 'Northern Gale',    ult: 'Seal Langjuxu',     bio: 'Young cavalry prodigy who struck deep across the desert with unstoppable spear thrusts.' },
  baiqi:        { era: 'Warring States',   weapon: 'Obsidian Greatsword',  title: 'Lord of Wu\'an',      s1: 'Cold Edge',        s2: 'Changping Trap',   ult: 'Sword Formation',   bio: 'Master tactician of Qin whose lethal greatsword inflicts bleeding bursts and decisive traps.' },
  muguiying:    { era: 'Northern Song',    weapon: 'Pear-Blossom Spear',   title: 'Grand Commander',     s1: 'Petal Barrage',    s2: 'Dragon Breaker',   ult: 'Heaven Gate Raid',  bio: 'Famed female marshal blending graceful spear flurries with tactical formation breakers.' },
  qinqiong:     { era: 'Early Tang',       weapon: 'Twin Golden Maces',    title: 'Guardian General',    s1: 'Trump Mace',       s2: 'Mountain Guard',   ult: 'Twin Mace Tempest', bio: 'Chivalrous Tang vanguard wielding twin gilded maces that shatter heavy armor.' },
  xinqiji:      { era: 'Southern Song',    weapon: 'Longquan Longsword',   title: 'Sword Poet',          s1: 'Drunken Blade',    s2: 'Battle Ballad',    ult: 'Autumn Muster',     bio: 'Poet-general who takes a sip of wine before slicing foes with razor-sharp sword waves.' },
  hanxin:       { era: 'Western Han',      weapon: 'Command Banner Sword', title: 'Immortal Strategist', s1: 'Tenfold Ambush',   s2: 'Back to the River', ult: 'Grand Strategy',    bio: 'Military genius of Han who drains enemy rage and turns every opening into victory.' },
  qijiguang:    { era: 'Ming Dynasty',     weapon: 'Qi Family Saber',      title: 'Sea Pacifier',        s1: 'Fire Dragon Wave', s2: 'Mandarin Slash',   ult: 'Calm the Seas',     bio: 'Coastal defense innovator pairing swift saber draws with disciplined counter-formations.' },
  licunxiao:    { era: 'Late Tang',        weapon: 'Yu-King Mace & Claw',  title: 'Flying Tiger',        s1: 'Tiger Seize',      s2: 'Armor Shatter',    ult: 'Unmatched Valor',   bio: 'Legendary heavyweight duelist famed across the realm for crushing armor in single blows.' },
  xuerengui:    { era: 'Tang Dynasty',     weapon: 'Halberd & Sky Bow',    title: 'White-Robe Archer',   s1: 'Dragon Gate Rush', s2: 'White-Robe Gale',  ult: 'Three Arrows Peak', bio: 'Sharpshooter and halberdier who settled Mount Tianshan with three legendary arrows.' },
  yangzaixing:  { era: 'Southern Song',    weapon: 'Iron Loyalty Spear',   title: 'Fearless Rider',      s1: 'Lone Charge',      s2: 'Xiaoshang Fury',   ult: 'Silver Spear Soul', bio: 'Courageous spearman who charged alone through hostile lines with ferocious momentum.' },
  changyuchun:  { era: 'Early Ming',       weapon: 'Gilded Tiger Spear',   title: 'Vanguard of 100K',    s1: 'Caishi Assault',   s2: 'Hundred-Thousand', ult: 'Tiger Vanguard',    bio: 'Unstoppable Ming spear vanguard renowned for bold river-crossing blitz attacks.' },
  liguang:      { era: 'Western Han',      weapon: 'Stone-Piercer Bow',    title: 'Flying Archer',       s1: 'Desert Gale',      s2: 'Parthian Shot',    ult: 'Arrow Through Stone', bio: 'Frontier marksman whose legendary bowshot sank deep into solid rock.' },
  zhaokuangyin: { era: 'Northern Song',    weapon: 'Dragon Coil Staff',    title: 'Emperor Taizu',       s1: 'Dragon Sweep',     s2: 'Taizu Long Fist',  ult: 'Unite the Realm',   bio: 'Martial founder of Song mastering both the Dragon Staff and blistering Long Fist combos.' },
};

const EN_STAGE_NAMES = {
  hulao:     { name: 'Hulao Pass',       sub: 'Sunset Frontier Gate',   seal: 'PASS' },
  xiangfan:  { name: 'Xiangfan Flood',   sub: 'Stormy River Citadel',   seal: 'RAIN' },
  julu:      { name: 'Julu Scorched',    sub: 'Blazing Chu Frontline',  seal: 'FIRE' },
  gaixia:    { name: 'Gaixia Plains',    sub: 'Dusk Thunder Battlefield', seal: 'CHU' },
  qilian:    { name: 'Qilian Desert',    sub: 'Golden Steppe Dunes',    seal: 'SAND' },
  zhuxian:   { name: 'Zhuxian Town',     sub: 'Autumn Song Banner',     seal: 'YUE' },
  changping: { name: 'Changping Gorge',  sub: 'Moonlit Ravine Ambush',  seal: 'QIN' },
  yanyun:    { name: 'Yanyun Great Wall', sub: 'Snowy Northern Rampart', seal: 'WALL' },
  tianmen:   { name: 'Heaven Gate Array', sub: 'Mystic Twilight Matrix', seal: 'HEX' },
  xuanwu:    { name: 'Xuanwu Gate',      sub: 'Imperial Tang Dawn',     seal: 'TANG' },
  beigu:     { name: 'Beigu Pavilion',   sub: 'Lantern River Night',    seal: 'JADE' },
  taizhou:   { name: 'Taizhou Harbor',   sub: 'Stormy Coastal Defense', seal: 'SEA' },
  chibi:     { name: 'Red Cliffs',       sub: 'East Wind Fire Ships',   seal: 'RIVER' },
  jinyang:   { name: 'Jinyang Fortress', sub: 'Iron Bastion Sunset',    seal: 'IRON' },
  tianshan:  { name: 'Mount Tianshan',   sub: 'Frost Peak Frontier',    seal: 'SNOW' },
  xiaoshang: { name: 'Xiaoshang Bridge', sub: 'Winter Bridge Last Stand', seal: 'SNOW' },
  caishi:    { name: 'Caishi Cliff',     sub: 'River Assault Landing',  seal: 'WAVE' },
  longcheng: { name: 'Longcheng Steppes', sub: 'Frontier Sunset Sands', seal: 'DRGN' },
  chenqiao:  { name: 'Chenqiao Road',    sub: 'Spring Imperial Dawn',   seal: 'SONG' },
};

const EN_WEATHER_NAMES = {
  auto:      { name: 'Auto',      short: 'Auto', desc: 'Matches battlefield climate' },
  sunny:     { name: 'Clear Sun', short: 'Sun',  desc: 'Bright sky · Clear sight' },
  cloudy:    { name: 'Overcast',  short: 'Cloud', desc: 'Heavy clouds · Tense air' },
  rainstorm: { name: 'Storm',     short: 'Rain', desc: 'Thunder & torrential rain' },
  snowstorm: { name: 'Blizzard',  short: 'Snow', desc: 'Biting snow & frost winds' },
};

const EN_ARCHETYPES = {
  heavy: 'Heavy',
  swift: 'Swift',
  tactic: 'Tactic',
};

const EN_SKIN_TIERS = ['Classic Armor', 'Azure Warplate', 'Crimson Royal', 'Peerless Sovereign'];
const EN_WEAPON_SKIN_TIERS = ['Original Forge', 'Gilded Dragon', 'Celestial Relic'];

const STRINGS = {
  titleMain: { zh: '一指格斗', en: 'ONE-TAP FIGHTER' },
  titleSub: { zh: '单指极简动作格斗 · 关公战秦琼 · 一指连招弹反一闪', en: 'Dynasty 1v1 Fighter · Instant Combos, Parries & Flash-Slash' },
  modeAi: { zh: '人机演武', en: 'VS AI' },
  modePvp: { zh: '双人同屏', en: '2P Local' },
  modeDaily: { zh: '每日名将', en: 'Daily Boss' },
  modeDailyDone: { zh: '今日已通关', en: 'Cleared' },
  modeOnline: { zh: '好友联机', en: 'Online 1v1' },
  ctaSelect: { zh: '挥师选将', en: 'CHOOSE HERO' },
  ctaDaily: { zh: '挑战名将', en: 'DAILY DUEL' },
  footerTag: { zh: '18位历史名将 · 19大战场 · 微信小游戏架构', en: '18 Historical Generals · 19 Battlefields · Instant Action' },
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
  skinUnlockHint: { zh: '通关「每日破阵」或「绝境爬塔」解锁', en: 'Clear Daily Challenge or 6-Floor Tower to unlock' },
  skinGoDaily: { zh: '前往每日挑战', en: 'Go to Daily Challenge' },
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

function generalProfileEn(data) {
  if (!data) return { era: 'Dynasty', weapon: 'Blade', title: 'General', s1: 'Skill 1', s2: 'Skill 2', ult: 'Ultimate', bio: '' };
  if (data.isSoldier) {
    const leaderEn = EN_GENERAL_NAMES[data.leaderId] || 'General';
    return { era: 'Vanguard', weapon: 'Iron Spear & Shield', title: `${leaderEn}'s Vanguard`, s1: 'Spear Thrust', s2: 'Shield Bash', ult: 'Phalanx', bio: 'Elite vanguard captain guarding the general\'s camp.' };
  }
  return EN_GENERAL_PROFILES[data.id] || { era: 'Ancient China', weapon: 'Signature Weapon', title: 'General', s1: 'Skill 1', s2: 'Skill 2', ult: 'Ultimate', bio: '' };
}

function stageDisplayName(stage) {
  if (!stage) return '';
  if (currentLang !== 'en') return stage.name;
  const e = EN_STAGE_NAMES[stage.id];
  return e ? e.name : stage.name;
}

function stageDisplaySub(stage) {
  if (!stage) return '';
  if (currentLang !== 'en') return stage.subtitle || '';
  const e = EN_STAGE_NAMES[stage.id];
  return e ? e.sub : (stage.subtitle || '');
}

function stageDisplaySeal(stage) {
  if (!stage) return currentLang === 'en' ? 'WAR' : '战';
  if (currentLang !== 'en') return stage.sealChar || '战';
  const e = EN_STAGE_NAMES[stage.id];
  return e ? e.seal : 'WAR';
}

function weatherDisplayName(weatherId, fallbackZh = '') {
  if (currentLang !== 'en') return fallbackZh;
  const e = EN_WEATHER_NAMES[weatherId];
  return e ? e.name : (fallbackZh || 'Clear');
}

function weatherDisplayDesc(weatherId, fallbackZh = '') {
  if (currentLang !== 'en') return fallbackZh;
  const e = EN_WEATHER_NAMES[weatherId];
  return e ? e.desc : fallbackZh;
}

function skinDisplayName(info, idx = 0) {
  if (!info) return currentLang === 'en' ? (EN_SKIN_TIERS[idx] || 'Armor Skin') : '';
  if (currentLang !== 'en') return info.name || '';
  return info.nameEn || EN_SKIN_TIERS[idx] || `Armor Tier ${idx + 1}`;
}

function weaponSkinDisplayName(info, idx = 0) {
  if (!info) return currentLang === 'en' ? (EN_WEAPON_SKIN_TIERS[idx] || 'Weapon Skin') : '';
  if (currentLang !== 'en') return info.name || '';
  return info.nameEn || EN_WEAPON_SKIN_TIERS[idx] || `Weapon Tier ${idx + 1}`;
}

function archetypeDisplayName(archId, fallbackZh) {
  if (currentLang === 'en') return EN_ARCHETYPES[archId] || fallbackZh;
  return fallbackZh;
}

const EN_ULT_THEMES = {
  xiangyu:      { text: 'CHU',      sub: 'CAULDRON SMASH' },
  guanyu:       { text: 'WAR GOD',  sub: 'AZURE DRAGON ROAR' },
  yuefei:       { text: 'LOYALTY',  sub: 'WRATH OF LOYALTY' },
  mulan:        { text: 'MOON',     sub: 'MOONLIT STEEL' },
  lvbu:         { text: 'PEERLESS', sub: 'WAR GOD DESCENT' },
  huoqubing:    { text: 'CHAMPION', sub: 'SEAL LANGJUXU' },
  baiqi:        { text: 'BLADE',    sub: 'SWORD FORMATION' },
  muguiying:    { text: 'MATRIX',   sub: 'HEAVEN GATE RAID' },
  qinqiong:     { text: 'GUARDIAN', sub: 'TWIN MACE TEMPEST' },
  xinqiji:      { text: 'SWORD',    sub: 'AUTUMN MUSTER' },
  hanxin:       { text: 'TACTICS',  sub: 'TENFOLD AMBUSH' },
  qijiguang:    { text: 'OCEAN',    sub: 'CALM THE SEAS' },
  licunxiao:    { text: 'TIGER',    sub: 'UNMATCHED VALOR' },
  xuerengui:    { text: 'ARROW',    sub: 'THREE ARROWS PEAK' },
  yangzaixing:  { text: 'VALOR',    sub: 'SILVER SPEAR SOUL' },
  changyuchun:  { text: 'VANGUARD', sub: 'TIGER VANGUARD' },
  liguang:      { text: 'ARCHER',   sub: 'ARROW THROUGH STONE' },
  zhaokuangyin: { text: 'DRAGON',   sub: 'UNITE THE REALM' },
};

const EN_HERO_SEALS = {
  xiangyu: 'CHU', guanyu: 'SHU', yuefei: 'YUE', mulan: 'WEI', lvbu: 'LU', huoqubing: 'HAN',
  baiqi: 'QIN', muguiying: 'MU', qinqiong: 'TNG', xinqiji: 'XIN', hanxin: 'HAN', qijiguang: 'QI',
  licunxiao: 'LI', xuerengui: 'XUE', yangzaixing: 'YNG', changyuchun: 'MNG', liguang: 'BOW', zhaokuangyin: 'SNG',
  soldier: 'GRD',
};

const EN_FLAG_MAP = {
  忠: 'LOY', 武: 'WAR', 汉: 'HAN', 霸: 'CHU', 圣: 'GOD', 勇: 'BRV', 龙: 'DRG', 虎: 'TGR',
  神: 'MAX', 仙: 'TAC', 义: 'HON', 破: 'BRK', 帅: 'CMD', 将: 'GEN', 兵: 'GRD', 岳: 'YUE',
  楚: 'CHU', 秦: 'QIN', 唐: 'TNG', 宋: 'SNG', 明: 'MNG', 魏: 'WEI', 蜀: 'SHU', 飞: 'FLY',
};

function generalSealEn(dataOrId, fallbackZh = '武') {
  if (currentLang !== 'en') return (typeof dataOrId === 'object' && dataOrId ? dataOrId.titleSeal : '') || fallbackZh;
  const id = typeof dataOrId === 'object' && dataOrId ? (dataOrId.isSoldier ? 'soldier' : dataOrId.id) : String(dataOrId || '');
  return EN_HERO_SEALS[id] || 'WAR';
}

function flagTextEn(zhText = '武') {
  if (currentLang !== 'en') return zhText;
  const s = String(zhText || '').trim();
  if (!s || !/[\u4e00-\u9fff]/.test(s)) return s || 'WAR';
  return EN_FLAG_MAP[s] || EN_FLAG_MAP[s[0]] || 'WAR';
}


module.exports = { getLang, isEn, setLang, toggleLang, EN_GENERAL_NAMES, EN_GENERAL_PROFILES, EN_STAGE_NAMES, EN_WEATHER_NAMES, EN_ARCHETYPES, EN_SKIN_TIERS, EN_WEAPON_SKIN_TIERS, t, generalDisplayName, generalProfileEn, stageDisplayName, stageDisplaySub, stageDisplaySeal, weatherDisplayName, weatherDisplayDesc, skinDisplayName, weaponSkinDisplayName, archetypeDisplayName, EN_ULT_THEMES, generalSealEn, flagTextEn };
