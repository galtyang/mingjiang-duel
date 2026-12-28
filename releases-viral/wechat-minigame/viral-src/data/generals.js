// Historically inspired ancient Chinese generals roster
// Each general features authentic visual traits, weapon type, stats, and 3 signature skills.

const GENERALS = [
  {
    id: 'xiangyu',
    name: '项羽',
    courtesy: '西楚霸王',
    era: '秦汉之际',
    titleSeal: '楚',
    weaponName: '天龙破城戟',
    weaponType: 'halberd',
    bio: '力能扛鼎，气压山河。重甲冲阵，招式大开大合，霸气无匹。',
    defaultStage: 'gaixia',
    stats: {
      maxHp: 1760,
      speed: 252,
      attackSpeed: 0.78, // 重戟大开大合，出招慢但压迫极强
      jumpVel: 585,
      power: 1.32,       // 单次重击伤害全将最高
      defense: 0.78,     // 玄铁重甲，承伤 -22%
      reach: 1.10,
      weight: 1.22,
    },
    styleTag: '慢攻重伤 · 玄铁重甲',
    ratings: { 伤害: 99, 攻速: 58, 防御: 94, 移速: 68 },
    palette: {
      primary: '#1E1A18',     // 玄铁重甲
      secondary: '#9E2622',   // 绛红战袍
      accent: '#D4A544',      // 鎏金兽吞
      trim: '#4A1816',
      skin: '#D6A47E',
      glow: '#D93B2B',
      ink: '#1A1312',
      plume: '#B82B27',
    },
    skills: {
      s1: {
        name: '破釜沉舟',
        short: '破釜',
        cd: 5.5,
        rageGain: 14,
        desc: '霸体突进猛撞，横戟重劈破防击退',
        color: '#B52B27',
      },
      s2: {
        name: '力拔山兮',
        short: '拔山',
        cd: 7.5,
        rageGain: 18,
        desc: '高跃砸地震裂大地，冲天击飞敌将',
        color: '#C87628',
      },
      ult: {
        name: '霸王举鼎',
        short: '举鼎',
        quote: '力拔山兮气盖世，千钧巨鼎镇乾坤！',
        rageCost: 100,
        desc: '双臂高举千钧青铜巨鼎，轰然砸裂大地迸发三段震岳熔岩',
        color: '#E03C28',
      },
    },
    combos: [
      { dmg: 52, startup: 0.12, active: 0.12, recovery: 0.21, range: 120, knockX: 125, knockY: 0, hitstun: 0.28, hitstop: 0.055, arc: 'high' },
      { dmg: 64, startup: 0.14, active: 0.13, recovery: 0.24, range: 128, knockX: 165, knockY: 0, hitstun: 0.32, hitstop: 0.065, arc: 'low' },
      { dmg: 96, startup: 0.18, active: 0.16, recovery: 0.30, range: 150, knockX: 380, knockY: -220, hitstun: 0.46, hitstop: 0.11, arc: 'slam', heavy: true },
    ],
  },
  {
    id: 'guanyu',
    name: '关羽',
    courtesy: '武圣云长',
    era: '三国 · 蜀汉',
    titleSeal: '义',
    weaponName: '青龙偃月刀',
    weaponType: 'guandao',
    bio: '美髯公丹凤眼，青龙刀寒光凛冽。攻守兼备，长刀挥斩如龙。',
    defaultStage: 'hulao',
    stats: {
      maxHp: 1700,
      speed: 278,
      attackSpeed: 0.96, // 沉稳有力，长刀劈砍节奏均衡
      jumpVel: 610,
      power: 1.22,       // 单刀威力扎实强劲
      defense: 0.82,     // 青鳞甲胄，承伤 -18%
      reach: 1.20,
      weight: 1.06,
    },
    styleTag: '沉稳斩击 · 攻守兼备',
    ratings: { 伤害: 91, 攻速: 74, 防御: 86, 移速: 78 },
    palette: {
      primary: '#1E5B46',     // 翠绿战袍
      secondary: '#173E31',   // 青鳞甲
      accent: '#CFA042',      // 金龙纹
      trim: '#A82622',        // 红缨饰
      skin: '#C86E58',        // 面如重枣
      glow: '#2FA37A',
      ink: '#13241D',
      plume: '#2B6E56',
    },
    skills: {
      s1: {
        name: '拖刀计',
        short: '拖刀',
        cd: 5.0,
        rageGain: 15,
        desc: '佯退蓄势后回身疾斩，距离远暴击高',
        color: '#2A7A5E',
      },
      s2: {
        name: '单刀赴会',
        short: '单刀',
        cd: 6.8,
        rageGain: 18,
        desc: '碧绿旋龙吸附拉近，接重刀击飞敌将',
        color: '#3A8E6E',
      },
      ult: {
        name: '青龙啸天',
        short: '青龙',
        quote: '青龙出水，谁堪一击！',
        rageCost: 100,
        desc: '斩出全屏蜿蜒青龙刀气波并裂地收招',
        color: '#28A87E',
      },
    },
    combos: [
      { dmg: 44, startup: 0.09, active: 0.11, recovery: 0.16, range: 136, knockX: 118, knockY: 0, hitstun: 0.25, hitstop: 0.045, arc: 'mid' },
      { dmg: 54, startup: 0.10, active: 0.12, recovery: 0.18, range: 144, knockX: 142, knockY: 0, hitstun: 0.28, hitstop: 0.055, arc: 'high' },
      { dmg: 80, startup: 0.14, active: 0.15, recovery: 0.25, range: 162, knockX: 320, knockY: -190, hitstun: 0.40, hitstop: 0.09, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'yuefei',
    name: '岳飞',
    courtesy: '精忠武穆',
    era: '南宋',
    titleSeal: '忠',
    weaponName: '沥泉神枪',
    weaponType: 'spear',
    bio: '三十功名尘与土，八千里路云和月。银枪迅疾连刺，破阵如风。',
    defaultStage: 'yanyun',
    stats: {
      maxHp: 1560,
      speed: 316,
      attackSpeed: 1.18, // 沥泉枪法疾如骤雨，起手极快
      jumpVel: 635,
      power: 0.92,       // 单刺均衡精准，靠连段打爆发
      defense: 0.94,     // 明光轻中铠，承伤 -6%
      reach: 1.16,
      weight: 0.96,
    },
    styleTag: '疾枪连刺 · 均衡灵动',
    ratings: { 伤害: 78, 攻速: 88, 防御: 76, 移速: 90 },
    palette: {
      primary: '#CBD3DB',     // 银白明光铠
      secondary: '#1F3A56',   // 靛青内衬
      accent: '#C99B3B',      // 鎏金胸镜
      trim: '#B82B27',        // 绯红披巾
      skin: '#DFB694',
      glow: '#4A89C4',
      ink: '#172330',
      plume: '#EEF2F5',
    },
    skills: {
      s1: {
        name: '回马枪',
        short: '回马',
        cd: 4.8,
        rageGain: 14,
        desc: '瞬身绕后背刺，兼具穿阵与破防',
        color: '#2E6294',
      },
      s2: {
        name: '满江红',
        short: '江红',
        cd: 6.5,
        rageGain: 18,
        desc: '沥泉神枪六连疾刺，绽开绯红梅花',
        color: '#B8332E',
      },
      ult: {
        name: '怒发冲冠',
        short: '怒发',
        quote: '靖康耻，犹未雪！',
        rageCost: 100,
        desc: '斜降枪雨并贯通全屏炽蓝枪光',
        color: '#3B7EC0',
      },
    },
    combos: [
      { dmg: 36, startup: 0.06, active: 0.09, recovery: 0.12, range: 138, knockX: 88, knockY: 0, hitstun: 0.22, hitstop: 0.03, arc: 'thrust' },
      { dmg: 42, startup: 0.07, active: 0.10, recovery: 0.13, range: 146, knockX: 108, knockY: 0, hitstun: 0.24, hitstop: 0.04, arc: 'thrust' },
      { dmg: 64, startup: 0.10, active: 0.13, recovery: 0.20, range: 160, knockX: 275, knockY: -160, hitstun: 0.36, hitstop: 0.07, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'mulan',
    name: '花木兰',
    courtesy: '巾帼将军',
    era: '北魏',
    titleSeal: '飒',
    weaponName: '花弧双刃',
    weaponType: 'twinblade',
    bio: '朔气传金柝，寒光照铁衣。身法矫健凌厉，善借疾速连击制敌。',
    defaultStage: 'chibi',
    stats: {
      maxHp: 1480,
      speed: 360,
      attackSpeed: 1.38, // 双刃快若闪电，全将攻速第一
      jumpVel: 668,
      power: 0.78,       // 单次伤害偏轻，但连击极高频
      defense: 1.08,     // 轻甲灵动，承伤 +8%（惧重击）
      reach: 0.94,
      weight: 0.86,
    },
    styleTag: '极速连刃 · 高敏轻甲',
    ratings: { 伤害: 68, 攻速: 99, 防御: 64, 移速: 99 },
    palette: {
      primary: '#8F292E',     // 绛红轻铠
      secondary: '#2A2326',   // 玄铁鳞裙
      accent: '#D8AE5A',      // 铜金护腕
      trim: '#E34E45',        // 绯红发带
      skin: '#E6BFA0',
      glow: '#DF5A4E',
      ink: '#241416',
      plume: '#D93B3B',
    },
    skills: {
      s1: {
        name: '疾风掠影',
        short: '掠影',
        cd: 4.2,
        rageGain: 14,
        desc: '花瓣残影极速穿阵，可闪避弹道斩击',
        color: '#C9443C',
      },
      s2: {
        name: '万里戎机',
        short: '戎机',
        cd: 6.0,
        rageGain: 17,
        desc: '升龙上挑接空中双刃十字坠地裂纹',
        color: '#B56E2E',
      },
      ult: {
        name: '铁衣寒光',
        short: '寒光',
        quote: '谁说女子不如男！',
        rageCost: 100,
        desc: '月下暗影七连瞬身十字斩爆裂红瓣',
        color: '#E65248',
      },
    },
    combos: [
      { dmg: 29, startup: 0.045, active: 0.075, recovery: 0.095, range: 106, knockX: 72, knockY: 0, hitstun: 0.21, hitstop: 0.025, arc: 'high' },
      { dmg: 35, startup: 0.055, active: 0.085, recovery: 0.105, range: 114, knockX: 88, knockY: 0, hitstun: 0.23, hitstop: 0.03, arc: 'low' },
      { dmg: 56, startup: 0.08, active: 0.11, recovery: 0.16, range: 128, knockX: 245, knockY: -200, hitstun: 0.34, hitstop: 0.065, arc: 'cross', heavy: true },
    ],
  },
  {
    id: 'lvbu',
    name: '吕布',
    courtesy: '飞将无双',
    era: '东汉末年',
    titleSeal: '狂',
    weaponName: '方天画戟',
    weaponType: 'fangtian',
    bio: '人中吕布，马中赤兔。紫金冠双雉翎，画戟横扫天下无双。',
    defaultStage: 'hulao',
    stats: {
      maxHp: 1520,
      speed: 304,
      attackSpeed: 1.04, // 攻速中快，压迫感极强
      jumpVel: 630,
      power: 1.09,       // 画戟高爆发
      defense: 0.94,     // 承伤 -6%
      reach: 1.22,
      weight: 1.10,
    },
    styleTag: '狂戟爆发 · 霸道长兵',
    ratings: { 伤害: 95, 攻速: 82, 防御: 80, 移速: 86 },
    palette: {
      primary: '#1E1824',     // 玄紫黑铠
      secondary: '#7A1F3D',   // 绛紫战袍
      accent: '#E0AD45',      // 赤金兽冠
      trim: '#D93B33',        // 绯红长翎
      skin: '#DFB08A',
      glow: '#E03B5A',
      ink: '#160F1A',
      plume: '#E83B33',
    },
    skills: {
      s1: {
        name: '戟破千军',
        short: '破军',
        cd: 5.0,
        rageGain: 15,
        desc: '霸体疾冲长距横戟突刺，强力破防击退',
        color: '#C22848',
      },
      s2: {
        name: '无双乱舞',
        short: '乱舞',
        cd: 6.8,
        rageGain: 18,
        desc: '三段高速回旋戟岚，掀起赤雷火花',
        color: '#A83268',
      },
      ult: {
        name: '战神降临',
        short: '战神',
        quote: '谁能挡我方天画戟！',
        rageCost: 100,
        desc: '紫雷领域裂地，四段巨型雷戟风暴',
        color: '#FF385C',
      },
    },
    combos: [
      { dmg: 44, startup: 0.08, active: 0.11, recovery: 0.15, range: 140, knockX: 120, knockY: 0, hitstun: 0.25, hitstop: 0.045, arc: 'high' },
      { dmg: 52, startup: 0.09, active: 0.12, recovery: 0.17, range: 148, knockX: 145, knockY: 0, hitstun: 0.28, hitstop: 0.055, arc: 'low' },
      { dmg: 82, startup: 0.13, active: 0.15, recovery: 0.23, range: 168, knockX: 350, knockY: -220, hitstun: 0.42, hitstop: 0.09, arc: 'slam', heavy: true },
    ],
  },
  {
    id: 'huoqubing',
    name: '霍去病',
    courtesy: '冠军侯',
    era: '西汉',
    titleSeal: '封',
    weaponName: '汉环首长矛',
    weaponType: 'spear',
    bio: '封狼居胥，饮马瀚海。千里奔袭破匈奴，大汉铁骑所向披靡。',
    defaultStage: 'yanyun',
    stats: {
      maxHp: 1560,
      speed: 344,
      attackSpeed: 1.24, // 奔袭疾矛，起手极快
      jumpVel: 650,
      power: 0.92,       // 灵巧爆发均衡
      defense: 0.91,     // 汉铁扎甲，承伤 -9%
      reach: 1.18,
      weight: 0.94,
    },
    styleTag: '千里奔袭 · 炽金骑枪',
    ratings: { 伤害: 82, 攻速: 92, 防御: 79, 移速: 97 },
    palette: {
      primary: '#232429',     // 玄黑汉铁扎甲
      secondary: '#9E2420',   // 汉绯赤红战袍
      accent: '#E0AE46',      // 鎏金虎符甲饰
      trim: '#E88A2E',        // 炽金枪芒
      skin: '#DFAF8A',
      glow: '#E8922E',
      ink: '#151212',
      plume: '#D93B2B',
    },
    skills: {
      s1: {
        name: '千里奔袭',
        short: '奔袭',
        cd: 4.5,
        rageGain: 15,
        desc: '无敌高速冲阵穿透敌身，回身反刺破防',
        color: '#C86D24',
      },
      s2: {
        name: '横扫漠北',
        short: '漠北',
        cd: 6.2,
        rageGain: 18,
        desc: '腾空旋刺卷起大漠金砂气旋，三段连击',
        color: '#D9822B',
      },
      ult: {
        name: '封狼居胥',
        short: '居胥',
        quote: '匈奴未灭，何以家为！',
        rageCost: 100,
        desc: '大汉赤金领域降临，金焰骑枪齐发贯日',
        color: '#FF9E36',
      },
    },
    combos: [
      { dmg: 35, startup: 0.055, active: 0.085, recovery: 0.115, range: 138, knockX: 88, knockY: 0, hitstun: 0.22, hitstop: 0.03, arc: 'thrust' },
      { dmg: 42, startup: 0.065, active: 0.095, recovery: 0.125, range: 146, knockX: 108, knockY: 0, hitstun: 0.24, hitstop: 0.035, arc: 'thrust' },
      { dmg: 66, startup: 0.095, active: 0.125, recovery: 0.19, range: 162, knockX: 285, knockY: -185, hitstun: 0.36, hitstop: 0.07, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'baiqi',
    name: '白起',
    courtesy: '大秦战神',
    era: '战国 · 秦',
    titleSeal: '武',
    weaponName: '玄铁重剑',
    weaponType: 'greatsword',
    bio: '料敌合变，战无不胜。玄铁重剑震慑六国，以战养战威势骇人。',
    defaultStage: 'gaixia',
    stats: {
      maxHp: 1700,
      speed: 266,
      attackSpeed: 0.86, // 重剑沉稳压制
      jumpVel: 595,
      power: 1.24,       // 高伤重斩
      defense: 0.82,     // 墨黑秦甲，承伤 -18%
      reach: 1.14,
      weight: 1.16,
    },
    styleTag: '武安重剑 · 破甲汲气',
    ratings: { 伤害: 94, 攻速: 66, 防御: 90, 移速: 72 },
    palette: {
      primary: '#1E1D20',     // 墨黑秦甲
      secondary: '#5C1B1B',   // 暗赭战袍
      accent: '#C49446',      // 古铜铭纹
      trim: '#CC2E2E',        // 猩红剑气
      skin: '#CFA082',
      glow: '#D13030',
      ink: '#121012',
      plume: '#8E2020',
    },
    skills: {
      s1: {
        name: '武安冷锋',
        short: '冷锋',
        cd: 5.2,
        rageGain: 14,
        desc: '武安君冷剑破甲重斩，挂裂伤并汲气养战',
        color: '#A82222',
      },
      s2: {
        name: '长平合围',
        short: '合围',
        cd: 7.0,
        rageGain: 18,
        desc: '重剑贯地唤起双侧秦军剑柱夹击，叠加裂伤',
        color: '#8C2020',
      },
      ult: {
        name: '武安剑阵',
        short: '剑阵',
        quote: '长平一战，阻我秦锋者皆伏！',
        rageCost: 100,
        desc: '墨铁古战场剑阵裂地，引爆裂伤破敌重阵',
        color: '#E62E2E',
      },
    },
    combos: [
      { dmg: 48, startup: 0.11, active: 0.12, recovery: 0.19, range: 126, knockX: 118, knockY: 0, hitstun: 0.27, hitstop: 0.05, arc: 'high' },
      { dmg: 58, startup: 0.12, active: 0.13, recovery: 0.21, range: 134, knockX: 150, knockY: 0, hitstun: 0.30, hitstop: 0.06, arc: 'low' },
      { dmg: 88, startup: 0.16, active: 0.15, recovery: 0.27, range: 154, knockX: 360, knockY: -200, hitstun: 0.44, hitstop: 0.10, arc: 'slam', heavy: true },
    ],
  },
  {
    id: 'muguiying',
    name: '穆桂英',
    courtesy: '巾帼元帅',
    era: '北宋',
    titleSeal: '帅',
    weaponName: '梨花红缨枪',
    weaponType: 'spear',
    bio: '大破天门阵，挂帅震辽东。梨花枪法刚柔并济，远程气劲控场。',
    defaultStage: 'chibi',
    stats: {
      maxHp: 1580,
      speed: 342,
      attackSpeed: 1.30, // 灵巧疾枪
      jumpVel: 655,
      power: 1.02,       // 控场连打均衡有力
      defense: 0.91,     // 凤铠护身，承伤 -9%
      reach: 1.14,
      weight: 0.90,
    },
    styleTag: '梨花控场 · 远程气劲',
    ratings: { 伤害: 72, 攻速: 93, 防御: 72, 移速: 96 },
    palette: {
      primary: '#9E2A32',     // 绯红凤铠
      secondary: '#F0E6D2',   // 象牙战裙
      accent: '#E0B454',      // 鎏金凤冠
      trim: '#F06A82',        // 桃红枪缨
      skin: '#E8C2A6',
      glow: '#F05E7C',
      ink: '#241418',
      plume: '#F26B8A',
    },
    skills: {
      s1: {
        name: '梨花落雨',
        short: '梨花',
        cd: 4.4,
        rageGain: 14,
        desc: '挥出三道梨花枪气远程压制并施加破防印记',
        color: '#D6486A',
      },
      s2: {
        name: '降龙破阵',
        short: '降龙',
        cd: 6.2,
        rageGain: 17,
        desc: '降龙木引绯红旋风枪舞，击碎护甲衔接绝技',
        color: '#C8763A',
      },
      ult: {
        name: '大破天门阵',
        short: '天门阵',
        quote: '天门虽险，看我降龙梨花一枪破之！',
        rageCost: 100,
        desc: '天门八卦阵裂，漫天梨花枪雨贯穿破防目标',
        color: '#FF5E82',
      },
    },
    combos: [
      { dmg: 32, startup: 0.05, active: 0.08, recovery: 0.11, range: 128, knockX: 82, knockY: 0, hitstun: 0.21, hitstop: 0.025, arc: 'thrust' },
      { dmg: 38, startup: 0.06, active: 0.09, recovery: 0.12, range: 136, knockX: 98, knockY: 0, hitstun: 0.23, hitstop: 0.03, arc: 'thrust' },
      { dmg: 60, startup: 0.09, active: 0.12, recovery: 0.18, range: 150, knockX: 270, knockY: -190, hitstun: 0.35, hitstop: 0.065, arc: 'cross', heavy: true },
    ],
  },
  {
    id: 'qinqiong',
    name: '秦琼',
    courtesy: '唐初门神',
    era: '唐初',
    titleSeal: '门',
    weaponName: '虎头鎏金双锏',
    weaponType: 'twinmace',
    bio: '勇武绝伦，义薄云天。手持虎头鎏金双锏，以撒手锏威震隋唐，后世奉为门神。',
    defaultStage: 'hulao',
    stats: {
      maxHp: 1720,
      speed: 276,
      attackSpeed: 0.94, // 双锏沉稳浑厚
      jumpVel: 605,
      power: 1.18,       // 破甲重击
      defense: 0.80,     // 门神金甲，承伤 -20%
      reach: 1.06,
      weight: 1.14,
    },
    styleTag: '双锏破甲 · 门神厚铠',
    ratings: { 伤害: 88, 攻速: 72, 防御: 93, 移速: 75 },
    palette: {
      primary: '#26242C',     // 玄金重铠
      secondary: '#B03028',   // 门神绯袍
      accent: '#E8B84A',      // 鎏金虎纹
      trim: '#F2C94C',        // 金锏雷光
      skin: '#DBA984',
      glow: '#F2B83B',
      ink: '#161210',
      plume: '#D93B2B',
    },
    skills: {
      s1: {
        name: '撒手锏',
        short: '撒手',
        cd: 5.0,
        rageGain: 15,
        desc: '掷出回旋鎏金虎头锏，远程破防重击',
        color: '#D49A2A',
      },
      s2: {
        name: '门神镇岳',
        short: '镇岳',
        cd: 6.6,
        rageGain: 18,
        desc: '双锏震地唤起金雷冲击波，震飞破防',
        color: '#B84228',
      },
      ult: {
        name: '双锏荡寇',
        short: '荡寇',
        quote: '有我秦琼在此，妖邪退散！',
        rageCost: 100,
        desc: '金光门神领域降临，双锏连环雷轰破阵',
        color: '#FFD04A',
      },
    },
    combos: [
      { dmg: 44, startup: 0.09, active: 0.11, recovery: 0.16, range: 118, knockX: 118, knockY: 0, hitstun: 0.26, hitstop: 0.05, arc: 'high' },
      { dmg: 52, startup: 0.10, active: 0.12, recovery: 0.18, range: 124, knockX: 146, knockY: 0, hitstun: 0.29, hitstop: 0.06, arc: 'cross' },
      { dmg: 80, startup: 0.14, active: 0.14, recovery: 0.24, range: 140, knockX: 335, knockY: -210, hitstun: 0.42, hitstop: 0.10, arc: 'slam', heavy: true },
    ],
  },
  {
    id: 'xinqiji',
    name: '辛弃疾',
    courtesy: '稼轩词宗',
    era: '南宋',
    titleSeal: '稼',
    weaponName: '龙泉长剑',
    weaponType: 'sword',
    bio: '醉里挑灯看剑，梦回吹角连营。五十骑直闯金营，文武双全的抗金奇将。',
    defaultStage: 'yanyun',
    stats: {
      maxHp: 1580,
      speed: 336,
      attackSpeed: 1.24, // 剑法凌厉飘逸，出招迅捷
      jumpVel: 652,
      power: 1.04,       // 灵巧剑气爆发
      defense: 0.90,     // 宋制明光轻甲，承伤 -10%
      reach: 1.15,
      weight: 0.94,
    },
    styleTag: '醉剑长虹 · 破阵奇袭',
    ratings: { 伤害: 84, 攻速: 92, 防御: 80, 移速: 94 },
    palette: {
      primary: '#1E404A',     // 苍青战袍
      secondary: '#E6DBC4',   // 宣纸白铠
      accent: '#E0B24C',      // 鎏金玉饰
      trim: '#E88A38',        // 挑灯暖焰
      skin: '#E0B896',
      glow: '#38B6A8',
      ink: '#122026',
      plume: '#4EC4B8',
    },
    skills: {
      s1: {
        name: '醉里挑灯',
        short: '挑灯',
        cd: 4.8,
        rageGain: 15,
        desc: '举葫芦仰头饮酒后醉步斜挑，刺出暖金灯火剑气破防压制',
        color: '#D97B28',
      },
      s2: {
        name: '破阵子',
        short: '破阵',
        cd: 6.2,
        rageGain: 18,
        desc: '五十骑奔袭化作碧青残影三连突刺，穿透阵型',
        color: '#2A8F84',
      },
      ult: {
        name: '沙场秋点兵',
        short: '点兵',
        quote: '八百里分麾下炙，五十弦翻塞外声！',
        rageCost: 100,
        desc: '秋风金营领域降临，万道青金剑光贯日',
        color: '#46D4C4',
      },
    },
    combos: [
      { dmg: 36, startup: 0.055, active: 0.085, recovery: 0.115, range: 132, knockX: 90, knockY: 0, hitstun: 0.22, hitstop: 0.03, arc: 'high' },
      { dmg: 44, startup: 0.065, active: 0.095, recovery: 0.125, range: 140, knockX: 112, knockY: 0, hitstun: 0.24, hitstop: 0.035, arc: 'cross' },
      { dmg: 68, startup: 0.095, active: 0.125, recovery: 0.19, range: 158, knockX: 290, knockY: -190, hitstun: 0.36, hitstop: 0.07, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'hanxin',
    name: '韩信',
    courtesy: '汉初兵仙',
    era: '西汉',
    titleSeal: '谋',
    weaponName: '楚汉令旗剑',
    weaponType: 'flagsword',
    bio: '国士无双，用兵如神。十面埋伏破西楚，背水一战定三秦，以谋制胜。',
    defaultStage: 'gaixia',
    stats: {
      maxHp: 1520,
      speed: 332,
      attackSpeed: 1.26, // 灵动迅捷
      jumpVel: 650,
      power: 0.96,       // 阵法持续压制
      defense: 0.95,     // 素甲儒将
      reach: 1.12,
      weight: 0.92,
    },
    styleTag: '谋略控场 · 阵法剑气',
    ratings: { 伤害: 79, 攻速: 92, 防御: 74, 移速: 93 },
    palette: {
      primary: '#1E3B4A',     // 青玉将袍
      secondary: '#E0C998',   // 兵符素甲
      accent: '#CFA042',      // 汉金印饰
      trim: '#4EC4D8',        // 谋阵青光
      skin: '#E0B998',
      glow: '#4EC4D8',
      ink: '#102028',
      plume: '#4EC4D8',
    },
    skills: {
      s1: {
        name: '十面埋伏',
        short: '埋伏',
        cd: 4.8,
        rageGain: 14,
        desc: '敌将周身唤出青金伏兵剑柱夹击',
        color: '#2A8AA0',
      },
      s2: {
        name: '背水一战',
        short: '背水',
        cd: 6.2,
        rageGain: 18,
        desc: '无敌高速突进横剑，破防并激发青涛',
        color: '#349EB8',
      },
      ult: {
        name: '多多益善',
        short: '益善',
        quote: '韩信点兵，多多益善！',
        rageCost: 100,
        desc: '兵仙金阵降临，连环剑柱与青龙剑光齐发',
        color: '#5ED8EE',
      },
    },
    combos: [
      { dmg: 34, startup: 0.055, active: 0.085, recovery: 0.115, range: 128, knockX: 86, knockY: 0, hitstun: 0.22, hitstop: 0.03, arc: 'high' },
      { dmg: 40, startup: 0.065, active: 0.095, recovery: 0.125, range: 136, knockX: 104, knockY: 0, hitstun: 0.24, hitstop: 0.035, arc: 'cross' },
      { dmg: 64, startup: 0.095, active: 0.125, recovery: 0.19, range: 152, knockX: 280, knockY: -180, hitstun: 0.36, hitstop: 0.07, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'qijiguang',
    name: '戚继光',
    courtesy: '抗倭名将',
    era: '明代',
    titleSeal: '威',
    weaponName: '戚家倭刀',
    weaponType: 'odachi',
    bio: '封侯非我意，但愿海波平。创鸳鸯阵，执辛酉长刀与火龙火箭荡平倭患。',
    defaultStage: 'yanyun',
    stats: {
      maxHp: 1620,
      speed: 314,
      attackSpeed: 1.16, // 长刀疾斩均衡
      jumpVel: 635,
      power: 1.06,       // 凌厉斩击
      defense: 0.88,     // 靛蓝鸳鸯铠，承伤 -12%
      reach: 1.20,
      weight: 1.02,
    },
    styleTag: '修长苗刀 · 烈焰火箭',
    ratings: { 伤害: 85, 攻速: 86, 防御: 82, 移速: 88 },
    palette: {
      primary: '#1E2C42',     // 靛蓝鸳鸯铠
      secondary: '#B53228',   // 大明绯袍
      accent: '#DFB054',      // 鎏金虎头带
      trim: '#FF8444',        // 烈焰刀光
      skin: '#DEB28E',
      glow: '#FF7836',
      ink: '#121822',
      plume: '#C93828',
    },
    skills: {
      s1: {
        name: '火龙出水',
        short: '火龙',
        cd: 4.8,
        rageGain: 15,
        desc: '发射大明烈焰火箭弹，远程爆裂破防',
        color: '#D95826',
      },
      s2: {
        name: '鸳鸯阵斩',
        short: '阵斩',
        cd: 6.2,
        rageGain: 18,
        desc: '修长倭刀三段居合突进连斩，势若奔雷',
        color: '#2A4E78',
      },
      ult: {
        name: '荡平海疆',
        short: '海疆',
        quote: '封侯非我意，但愿海波平！',
        rageCost: 100,
        desc: '赤海领域降临，火龙齐发接居合十字绝斩',
        color: '#FF8A42',
      },
    },
    combos: [
      { dmg: 38, startup: 0.065, active: 0.095, recovery: 0.13, range: 144, knockX: 102, knockY: 0, hitstun: 0.23, hitstop: 0.035, arc: 'mid' },
      { dmg: 46, startup: 0.075, active: 0.105, recovery: 0.14, range: 152, knockX: 122, knockY: 0, hitstun: 0.25, hitstop: 0.04, arc: 'high' },
      { dmg: 72, startup: 0.11, active: 0.13, recovery: 0.21, range: 170, knockX: 310, knockY: -190, hitstun: 0.38, hitstop: 0.08, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'licunxiao',
    name: '李存孝',
    courtesy: '飞虎太保',
    era: '唐末五代',
    titleSeal: '虎',
    weaponName: '禹王槊 · 毕燕挝',
    weaponType: 'ji',
    bio: '王不过项，将不过李。十三太保之首，十八骑取长安，左手毕燕挝、右手禹王槊，白虎寒芒冠绝三军。',
    defaultStage: 'jinyang',
    stats: {
      maxHp: 1640,
      speed: 318,
      attackSpeed: 1.04,
      jumpVel: 640,
      power: 1.16,
      defense: 0.90,
      reach: 1.18,
      weight: 1.04,
    },
    styleTag: '白虎双持 · 疾猛连击',
    ratings: { 伤害: 94, 攻速: 84, 防御: 82, 移速: 86 },
    palette: {
      primary: '#1E2D3E',
      secondary: '#DCE6F2',
      accent: '#5CE0FF',
      trim: '#E8F6FF',
      skin: '#E0BA96',
      glow: '#7CE8FF',
      ink: '#0F1620',
      plume: '#B8ECFF',
    },
    skills: {
      s1: { name: '飞虎擒将', short: '擒将', cd: 4.8, rageGain: 16, desc: '禹王槊挟白虎寒芒重砸裂地，施加破甲印记', color: '#4AD4F6' },
      s2: { name: '毕燕碎甲', short: '碎甲', cd: 6.0, rageGain: 18, desc: '霸体疾冲双持毕燕挝连扣，破防挑空重摔', color: '#8AE8FF' },
      ult: { name: '将不过李', short: '不过李', quote: '王不过项，将不过李！接我禹王槊！', rageCost: 100, desc: '白虎裂穹降世，禹王槊携毕燕挝三连贯天斩', color: '#78E8FF' },
    },
    combos: [
      { dmg: 44, startup: 0.08, active: 0.10, recovery: 0.14, range: 146, knockX: 112, knockY: 0, hitstun: 0.25, hitstop: 0.04, arc: 'mid' },
      { dmg: 52, startup: 0.09, active: 0.11, recovery: 0.15, range: 154, knockX: 135, knockY: 0, hitstun: 0.27, hitstop: 0.045, arc: 'high' },
      { dmg: 84, startup: 0.125, active: 0.14, recovery: 0.23, range: 174, knockX: 345, knockY: -220, hitstun: 0.42, hitstop: 0.09, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'xuerengui',
    name: '薛仁贵',
    courtesy: '白袍战神',
    era: '唐代',
    titleSeal: '白',
    weaponName: '方天戟·震天弓',
    weaponType: 'halberd',
    bio: '将军三箭定天山，壮士长歌入汉关。白袍银甲，远程神射与画戟阵战兼备。',
    defaultStage: 'tianshan',
    stats: {
      maxHp: 1640,
      speed: 318,
      attackSpeed: 1.12,
      jumpVel: 640,
      power: 1.08,
      defense: 0.88,
      reach: 1.22,
      weight: 1.02,
    },
    styleTag: '白袍神射 · 戟箭双绝',
    ratings: { 伤害: 88, 攻速: 84, 防御: 84, 移速: 86 },
    palette: {
      primary: '#E6EEF4',
      secondary: '#2B5E8E',
      accent: '#E8C262',
      trim: '#62C8FF',
      skin: '#E4BA96',
      glow: '#78D8FF',
      ink: '#141C24',
      plume: '#F8FBFF',
    },
    skills: {
      s1: { name: '龙门破阵', short: '龙门', cd: 4.5, rageGain: 15, desc: '拉满震天弓疾射寒星破甲箭，远程破防封敌', color: '#4EAEE8' },
      s2: { name: '白袍惊幽', short: '惊幽', cd: 6.0, rageGain: 18, desc: '白袍疾闪贯阵突进，方天画戟挑飞破甲', color: '#2B689E' },
      ult: { name: '三箭定天山', short: '定天山', quote: '将军三箭定天山，壮士长歌入汉关！', rageCost: 100, desc: '天山雪岭现世，三道破穹神箭接雪崩绝技', color: '#84E0FF' },
    },
    combos: [
      { dmg: 38, startup: 0.065, active: 0.095, recovery: 0.13, range: 146, knockX: 100, knockY: 0, hitstun: 0.23, hitstop: 0.035, arc: 'mid' },
      { dmg: 45, startup: 0.075, active: 0.105, recovery: 0.14, range: 154, knockX: 120, knockY: 0, hitstun: 0.25, hitstop: 0.04, arc: 'high' },
      { dmg: 72, startup: 0.105, active: 0.13, recovery: 0.20, range: 172, knockX: 305, knockY: -195, hitstun: 0.38, hitstop: 0.075, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'yangzaixing',
    name: '杨再兴',
    courtesy: '铁胆忠魂',
    era: '南宋',
    titleSeal: '忠',
    weaponName: '忠魂铁枪',
    weaponType: 'spear',
    bio: '单枪匹马闯重围，小商桥畔孤胆破万军。岳家军头号猛将，疾枪如电、忠勇无双。',
    defaultStage: 'xiaoshang',
    stats: {
      maxHp: 1560,
      speed: 356,
      attackSpeed: 1.32,
      jumpVel: 660,
      power: 1.06,
      defense: 0.94,
      reach: 1.18,
      weight: 0.96,
    },
    styleTag: '单骑银枪 · 极速连刺',
    ratings: { 伤害: 86, 攻速: 95, 防御: 76, 移速: 94 },
    palette: {
      primary: '#7E1E1C',
      secondary: '#D4DCE4',
      accent: '#F0C458',
      trim: '#FF5442',
      skin: '#E0B490',
      glow: '#FF5A44',
      ink: '#180E0C',
      plume: '#E03428',
    },
    skills: {
      s1: { name: '单骑闯阵', short: '闯阵', cd: 4.4, rageGain: 16, desc: '疾影三连银枪穿心直刺，撕裂敌阵护甲', color: '#D93B2B' },
      s2: { name: '孤胆小商', short: '小商', cd: 5.8, rageGain: 18, desc: '奋勇突进旋枪乱舞，疾风连段强破防线', color: '#F26A42' },
      ult: { name: '银枪忠魂裂', short: '忠魂裂', quote: '单骑孤胆小商桥，吾枪不折誓不还！', rageCost: 100, desc: '小商风雪箭雨中单骑逆冲，炽烈忠魂枪芒贯阵', color: '#FF6248' },
    },
    combos: [
      { dmg: 34, startup: 0.052, active: 0.085, recovery: 0.11, range: 138, knockX: 88, knockY: 0, hitstun: 0.22, hitstop: 0.03, arc: 'mid' },
      { dmg: 40, startup: 0.06, active: 0.09, recovery: 0.12, range: 146, knockX: 104, knockY: 0, hitstun: 0.24, hitstop: 0.035, arc: 'high' },
      { dmg: 66, startup: 0.09, active: 0.12, recovery: 0.18, range: 162, knockX: 285, knockY: -185, hitstun: 0.36, hitstop: 0.07, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'changyuchun',
    name: '常遇春',
    courtesy: '常十万',
    era: '明初',
    titleSeal: '锋',
    weaponName: '虎头湛金枪',
    weaponType: 'spear',
    bio: '自号常十万，横行天下无敌手。采石矶飞舸抢滩先锋，开国第一猛将。',
    defaultStage: 'caishi',
    stats: {
      maxHp: 1720,
      speed: 306,
      attackSpeed: 1.04,
      jumpVel: 625,
      power: 1.18,
      defense: 0.85,
      reach: 1.22,
      weight: 1.12,
    },
    styleTag: '十万先锋 · 刚猛破阵',
    ratings: { 伤害: 94, 攻速: 78, 防御: 88, 移速: 82 },
    palette: {
      primary: '#9E241C',
      secondary: '#261C18',
      accent: '#F5C852',
      trim: '#FF9838',
      skin: '#DEB08A',
      glow: '#FFB638',
      ink: '#160E0A',
      plume: '#FFE078',
    },
    skills: {
      s1: { name: '采石飞舟', short: '飞舟', cd: 4.8, rageGain: 16, desc: '湛金枪横扫卷起采石金焰江浪，震晕强敌', color: '#E88C28' },
      s2: { name: '横行十万', short: '十万', cd: 6.2, rageGain: 18, desc: '霸体先锋铁骑式重枪突贯，震慑接绝技必中', color: '#C83424' },
      ult: { name: '虎贲破江山', short: '破江山', quote: '吾领十万横行天下，何阵不可破！', rageCost: 100, desc: '采石矶烈焰战舰破浪冲阵，十万金戈横扫千军', color: '#FFC042' },
    },
    combos: [
      { dmg: 42, startup: 0.072, active: 0.098, recovery: 0.135, range: 146, knockX: 108, knockY: 0, hitstun: 0.24, hitstop: 0.038, arc: 'mid' },
      { dmg: 50, startup: 0.082, active: 0.108, recovery: 0.145, range: 154, knockX: 128, knockY: 0, hitstun: 0.26, hitstop: 0.042, arc: 'high' },
      { dmg: 78, startup: 0.115, active: 0.135, recovery: 0.215, range: 172, knockX: 330, knockY: -205, hitstun: 0.40, hitstop: 0.085, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'liguang',
    name: '李广',
    courtesy: '飞将军',
    era: '西汉',
    titleSeal: '飞',
    weaponName: '射石神弓',
    weaponType: 'bow',
    bio: '但使龙城飞将在，不教胡马度阴山。猿臂善射，箭没巨石，匈奴畏称飞将军。',
    defaultStage: 'longcheng',
    stats: {
      maxHp: 1520,
      speed: 364,
      attackSpeed: 1.34,
      jumpVel: 668,
      power: 1.04,
      defense: 0.94,
      reach: 1.16,
      weight: 0.92,
    },
    styleTag: '猿臂神射 · 疾走灵箭',
    ratings: { 伤害: 84, 攻速: 96, 防御: 74, 移速: 96 },
    palette: {
      primary: '#22262E',
      secondary: '#9E3224',
      accent: '#E8BC58',
      trim: '#FFAA48',
      skin: '#DEB692',
      glow: '#FFC254',
      ink: '#101216',
      plume: '#C83828',
    },
    skills: {
      s1: { name: '大漠追风', short: '追风', cd: 4.2, rageGain: 15, desc: '猿臂连珠疾射破风金箭，叠加裂伤封走位', color: '#E0922C' },
      s2: { name: '飞将回马', short: '回马', cd: 5.6, rageGain: 17, desc: '轻身滑步反手劲射，进退如风引破裂伤', color: '#B84228' },
      ult: { name: '没羽射石', short: '射石', quote: '但使龙城飞将在，看我一箭没巨石！', rageCost: 100, desc: '大漠孤月飞将拉满雕弓，没羽神箭贯穿青石', color: '#FFD264' },
    },
    combos: [
      { dmg: 33, startup: 0.05, active: 0.082, recovery: 0.108, range: 132, knockX: 84, knockY: 0, hitstun: 0.21, hitstop: 0.028, arc: 'high' },
      { dmg: 39, startup: 0.058, active: 0.088, recovery: 0.118, range: 140, knockX: 100, knockY: 0, hitstun: 0.23, hitstop: 0.032, arc: 'mid' },
      { dmg: 64, startup: 0.088, active: 0.118, recovery: 0.175, range: 158, knockX: 278, knockY: -175, hitstun: 0.35, hitstop: 0.068, arc: 'sweep', heavy: true },
    ],
  },
  {
    id: 'zhaokuangyin',
    name: '赵匡胤',
    courtesy: '宋太祖',
    era: '北宋',
    titleSeal: '祖',
    weaponName: '盘龙金棍',
    weaponType: 'staff',
    bio: '一条盘龙棍打下大宋四百州。创太祖长拳与盘龙棍法，陈桥兵变开创大宋基业。',
    defaultStage: 'chenqiao',
    stats: {
      maxHp: 1680,
      speed: 316,
      attackSpeed: 1.14,
      jumpVel: 638,
      power: 1.10,
      defense: 0.86,
      reach: 1.20,
      weight: 1.06,
    },
    styleTag: '太祖长拳 · 盘龙金棍',
    ratings: { 伤害: 90, 攻速: 85, 防御: 88, 移速: 84 },
    palette: {
      primary: '#C89222',
      secondary: '#7A1E1C',
      accent: '#FFF0A0',
      trim: '#FFE066',
      skin: '#E4BA94',
      glow: '#FFE26A',
      ink: '#1C140A',
      plume: '#FFE888',
    },
    skills: {
      s1: { name: '盘龙扫宇', short: '盘龙', cd: 4.6, rageGain: 16, desc: '盘龙金棍旋风横扫，吸取敌方怒气震退强敌', color: '#E8B428' },
      s2: { name: '太祖长拳', short: '长拳', cd: 5.8, rageGain: 18, desc: '收棍踏步施展太祖长拳冲天炮拳接飞踢，刚猛破势', color: '#E07824' },
      ult: { name: '盘龙定九州', short: '定九州', quote: '太祖长拳定乾坤，一条盘龙扫四百州！', rageCost: 100, desc: '帝王金龙拳意降世，太祖长拳连击接盘龙棍震裂山河', color: '#FFE87A' },
    },
    combos: [
      { dmg: 38, startup: 0.064, active: 0.092, recovery: 0.128, range: 142, knockX: 100, knockY: 0, hitstun: 0.23, hitstop: 0.035, arc: 'mid' },
      { dmg: 46, startup: 0.074, active: 0.102, recovery: 0.138, range: 150, knockX: 120, knockY: 0, hitstun: 0.25, hitstop: 0.04, arc: 'fist' },
      { dmg: 74, startup: 0.108, active: 0.132, recovery: 0.20, range: 168, knockX: 315, knockY: -195, hitstun: 0.39, hitstop: 0.08, arc: 'slam', heavy: true },
    ],
  },
];

// 6 distinct Small-Skill -> Ultimate Synergy Types across all 18 generals
const SYNERGY_TYPES = {
  stunSureHit: { id: 'stunSureHit', name: '霸王震慑', desc: '小技震慑击晕 → 绝技必中(无视闪避/格挡)+35%伤', color: '#FFE484' },
  armorBreak: { id: 'armorBreak', name: '梨花破甲', desc: '小技施加破甲(+15%易伤) → 绝技必破防+35%伤', color: '#FF9E64' },
  rageSteal: { id: 'rageSteal', name: '兵仙奇谋', desc: '小技夺怒18点 → 绝技返还30%怒气+30%伤', color: '#7CE8FF' },
  lifeDrain: { id: 'lifeDrain', name: '武圣汲气', desc: '小技刻下战印 → 绝技回复14%体力+28%伤', color: '#7CF096' },
  windShadow: { id: 'windShadow', name: '飞将疾风', desc: '小技疾风加速 → 绝技瞬影双斩+32%伤', color: '#D8A6FF' },
  bleedBurst: { id: 'bleedBurst', name: '武安裂伤', desc: '小技挂6秒裂伤 → 绝技引爆全额裂伤+38%伤', color: '#FF6B78' },
};

const COMBO_PROFILES = {
  // 4-Hit Heavy Powerhouses (高武力/破阵：霸王铁拳正蹬、常遇春战靴猛蹬)
  xiangyu:     { hits: 4, mults: [0.88, 0.98, 1.16, 1.54], arcs: ['mid', 'frontKick', 'fist', 'slam'], syn: 'stunSureHit', plunge: 'magma', radar: { 武力: 98, 攻速: 42, 守御: 86, 身法: 38, 破阵: 96, 气势: 88 } },
  licunxiao:   { hits: 5, mults: [0.76, 0.86, 0.96, 1.10, 1.42], arcs: ['thrust', 'knee', 'frontKick', 'low', 'sweep'], syn: 'armorBreak', plunge: 'frost', radar: { 武力: 94, 攻速: 78, 守御: 72, 身法: 80, 破阵: 92, 气势: 84 } },
  changyuchun: { hits: 4, mults: [0.86, 0.96, 1.14, 1.50], arcs: ['low', 'frontKick', 'high', 'slam'], syn: 'stunSureHit', plunge: 'magma', radar: { 武力: 93, 攻速: 52, 守御: 78, 身法: 48, 破阵: 96, 气势: 80 } },
  // 5-Hit Balanced Masters (赵匡胤太祖长拳腿、岳飞岳家拳腿、吕布旋风踢、杨再兴飞膝；关羽/秦琼/薛仁贵回归纯粹兵器美学)
  guanyu:      { hits: 5, mults: [0.74, 0.82, 0.92, 1.06, 1.38], arcs: ['high', 'mid', 'low', 'cross', 'sweep'], syn: 'lifeDrain', plunge: 'dragon', radar: { 武力: 92, 攻速: 62, 守御: 88, 身法: 52, 破阵: 84, 气势: 90 } },
  lvbu:        { hits: 5, mults: [0.75, 0.84, 0.94, 1.08, 1.40], arcs: ['thrust', 'mid', 'spinKick', 'cross', 'sweep'], syn: 'windShadow', plunge: 'magma', radar: { 武力: 96, 攻速: 86, 守御: 46, 身法: 88, 破阵: 90, 气势: 58 } },
  yuefei:      { hits: 5, mults: [0.72, 0.82, 0.92, 1.04, 1.36], arcs: ['thrust', 'fist', 'frontKick', 'thrust', 'sweep'], syn: 'lifeDrain', plunge: 'dragon', radar: { 武力: 80, 攻速: 68, 守御: 92, 身法: 60, 破阵: 72, 气势: 94 } },
  qinqiong:    { hits: 5, mults: [0.74, 0.82, 0.90, 1.04, 1.36], arcs: ['mid', 'cross', 'high', 'low', 'slam'], syn: 'lifeDrain', plunge: 'dragon', radar: { 武力: 78, 攻速: 56, 守御: 96, 身法: 48, 破阵: 82, 气势: 86 } },
  zhaokuangyin:{ hits: 5, mults: [0.74, 0.82, 0.92, 1.05, 1.36], arcs: ['mid', 'fist', 'uppercut', 'spinKick', 'slam'], syn: 'rageSteal', plunge: 'magma', radar: { 武力: 82, 攻速: 74, 守御: 86, 身法: 58, 破阵: 70, 气势: 94 } },
  yangzaixing: { hits: 5, mults: [0.72, 0.80, 0.90, 1.04, 1.38], arcs: ['thrust', 'knee', 'thrust', 'kick', 'sweep'], syn: 'armorBreak', plunge: 'flame', radar: { 武力: 90, 攻速: 84, 守御: 44, 身法: 86, 破阵: 88, 气势: 66 } },
  xuerengui:   { hits: 5, mults: [0.72, 0.82, 0.90, 1.02, 1.36], arcs: ['thrust', 'mid', 'cross', 'high', 'sweep'], syn: 'armorBreak', plunge: 'frost', radar: { 武力: 78, 攻速: 82, 守御: 64, 身法: 88, 破阵: 72, 气势: 90 } },
  // 6-Hit Tactical & Sword Forms (戚继光《拳经三十二势》冲拳正蹬、穆桂英灵巧侧踢；韩信/白起/辛弃疾纯剑法)
  muguiying:   { hits: 6, mults: [0.62, 0.68, 0.76, 0.86, 0.96, 1.28], arcs: ['thrust', 'cross', 'kick', 'mid', 'high', 'sweep'], syn: 'armorBreak', plunge: 'frost', radar: { 武力: 62, 攻速: 90, 守御: 54, 身法: 92, 破阵: 84, 气势: 86 } },
  hanxin:      { hits: 6, mults: [0.60, 0.68, 0.75, 0.84, 0.94, 1.26], arcs: ['high', 'thrust', 'mid', 'cross', 'low', 'sweep'], syn: 'rageSteal', plunge: 'dragon', radar: { 武力: 52, 攻速: 86, 守御: 50, 身法: 94, 破阵: 68, 气势: 98 } },
  baiqi:       { hits: 6, mults: [0.62, 0.70, 0.78, 0.86, 0.96, 1.28], arcs: ['low', 'high', 'thrust', 'cross', 'mid', 'sweep'], syn: 'bleedBurst', plunge: 'dragon', radar: { 武力: 92, 攻速: 72, 守御: 54, 身法: 62, 破阵: 94, 气势: 76 } },
  xinqiji:     { hits: 6, mults: [0.62, 0.68, 0.76, 0.84, 0.94, 1.26], arcs: ['high', 'cross', 'thrust', 'low', 'mid', 'sweep'], syn: 'bleedBurst', plunge: 'flame', radar: { 武力: 68, 攻速: 84, 守御: 52, 身法: 86, 破阵: 64, 气势: 95 } },
  qijiguang:   { hits: 6, mults: [0.62, 0.68, 0.76, 0.84, 0.95, 1.26], arcs: ['mid', 'fist', 'frontKick', 'high', 'low', 'sweep'], syn: 'rageSteal', plunge: 'flame', radar: { 武力: 66, 攻速: 80, 守御: 92, 身法: 54, 破阵: 74, 气势: 88 } },
  // 7-Hit Swift & Archery Combos (花木兰凌厉连环腿+双刃；霍去病纯汉矛突骑、李广纯飞将神弓)
  mulan:       { hits: 7, mults: [0.54, 0.60, 0.66, 0.72, 0.80, 0.92, 1.22], arcs: ['high', 'kick', 'cross', 'spinKick', 'knee', 'mid', 'sweep'], syn: 'windShadow', plunge: 'frost', radar: { 武力: 58, 攻速: 98, 守御: 40, 身法: 96, 破阵: 62, 气势: 84 } },
  huoqubing:   { hits: 7, mults: [0.55, 0.61, 0.67, 0.73, 0.82, 0.92, 1.22], arcs: ['thrust', 'mid', 'cross', 'thrust', 'high', 'low', 'sweep'], syn: 'windShadow', plunge: 'frost', radar: { 武力: 74, 攻速: 94, 守御: 44, 身法: 97, 破阵: 72, 气势: 82 } },
  liguang:     { hits: 7, mults: [0.54, 0.60, 0.66, 0.72, 0.80, 0.90, 1.20], arcs: ['thrust', 'high', 'mid', 'thrust', 'cross', 'low', 'sweep'], syn: 'bleedBurst', plunge: 'frost', radar: { 武力: 68, 攻速: 95, 守御: 42, 身法: 94, 破阵: 66, 气势: 86 } },
};

GENERALS.forEach((g) => {
  const prof = COMBO_PROFILES[g.id];
  if (!prof) return;
  g.synergyType = prof.syn;
  g.plungeStyle = prof.plunge;
  g.radar = prof.radar;
  const baseDmg = (g.combos && g.combos[0] ? g.combos[0].dmg : 36) * 1.05;
  const baseRange = g.combos && g.combos[0] ? g.combos[0].range : 140;
  g.combos = prof.mults.map((m, idx) => {
    const isLast = idx === prof.hits - 1;
    const stepFrac = idx / Math.max(1, prof.hits - 1);
    const speedFactor = prof.hits >= 7 ? 0.76 : prof.hits === 6 ? 0.82 : prof.hits === 5 ? 0.90 : 1.0;
    return {
      dmg: Math.round(baseDmg * m),
      startup: +( (0.048 + stepFrac * 0.032) * speedFactor ).toFixed(3),
      active: +( (0.078 + (isLast ? 0.034 : 0.01)) * speedFactor ).toFixed(3),
      recovery: +( (isLast ? 0.21 : 0.105 + stepFrac * 0.025) * speedFactor ).toFixed(3),
      range: Math.round(baseRange + (isLast ? 26 : idx * 4)),
      knockX: isLast ? 295 : 58 + idx * 14,
      knockY: isLast ? -195 : 0,
      hitstun: +(isLast ? 0.38 : 0.21 + stepFrac * 0.04).toFixed(2),
      hitstop: +(isLast ? 0.075 : 0.026 + stepFrac * 0.01).toFixed(3),
      arc: prof.arcs[idx] || 'mid',
      heavy: isLast,
    };
  });
});

const GENERAL_MAP = Object.fromEntries(GENERALS.map((g) => [g.id, g]));

// 2 daily-tower skins + 1 Ultimate Gauntlet (6-win tower) exclusive skin per general
// 每款皮肤绑定独立国漫动态主题（theme）、双眸燃芒色（eyeGlow）与实效短句（fxDesc），彻底告别简单改色！
const GENERAL_SKINS = {
  xiangyu: [
    { name: '江东墨霸', theme: 'inkWave',    eyeGlow: '#66D0FF', fxDesc: '江东墨涛翻涌 · 宣纸金箔飘飞', palette: { primary: '#141B24', secondary: '#244A68', accent: '#E8C563', trim: '#1C3044', glow: '#4AA8E8', plume: '#5AC4FF' } },
    { name: '赤焰破釜', theme: 'flameWings', eyeGlow: '#FF8638', fxDesc: '破釜焚船烈焰 · 熔岩火星冲霄', palette: { primary: '#3A1412', secondary: '#D93B20', accent: '#FFE066', trim: '#6B1A12', glow: '#FF7032', plume: '#FF9E36' } },
    { name: '焚天战尊', theme: 'bloodAsura', eyeGlow: '#FF3858', fxDesc: '焚天赤月烈焰 · 破阵裂甲霸威', palette: { primary: '#14080E', secondary: '#8E1024', accent: '#FFE878', trim: '#FF3858', glow: '#FF2E62', plume: '#FF9448' } },
  ],
  guanyu: [
    { name: '白马义从', theme: 'frostSnow',  eyeGlow: '#82F2E0', fxDesc: '白马踏雪寒芒 · 银霜六棱冰晶', palette: { primary: '#D4DCE4', secondary: '#2E5B4C', accent: '#E6B84C', trim: '#D93B33', glow: '#64E6B8', plume: '#F2F6F8' } },
    { name: '丹心赤龙', theme: 'warBanner',  eyeGlow: '#FF6B42', fxDesc: '丹心赤龙大纛 · 残阳烈焰余烬', palette: { primary: '#6E1E1A', secondary: '#2B1412', accent: '#F2C04B', trim: '#FF5C42', glow: '#FF5E42', plume: '#FFD060' } },
    { name: '武圣帝君', theme: 'jadeDragon', eyeGlow: '#48FFD0', fxDesc: '翡翠青龙绕身 · 丹凤圣瞳金轮', palette: { primary: '#0C3A2C', secondary: '#C89218', accent: '#FFF4A8', trim: '#48FFD0', glow: '#44FFC0', plume: '#FFE878' } },
  ],
  yuefei: [
    { name: '霜雪忠魂', theme: 'frostSnow',  eyeGlow: '#82D4FF', fxDesc: '漫天朔雪凝霜 · 寒冰枪意护体', palette: { primary: '#E8F0F8', secondary: '#2A4E78', accent: '#8CC8FF', trim: '#4A89C4', glow: '#78D0FF', plume: '#FFFFFF' } },
    { name: '残阳江红', theme: 'warBanner',  eyeGlow: '#FF7448', fxDesc: '满江红旗猎猎 · 残阳烽火漫卷', palette: { primary: '#3A1D1D', secondary: '#B8332E', accent: '#F2C45A', trim: '#FF6A48', glow: '#FF6848', plume: '#FFD480' } },
    { name: '岳王忠烈', theme: 'goldDragon', eyeGlow: '#66E2FF', fxDesc: '精忠真龙护岳 · 天星忠魂神环', palette: { primary: '#122442', secondary: '#EAEFF6', accent: '#FFE888', trim: '#52D0FF', glow: '#58DAFF', plume: '#FFFFFF' } },
  ],
  mulan: [
    { name: '朔风雪刃', theme: 'frostSnow',   eyeGlow: '#78E8FF', fxDesc: '朔风雪刃飘零 · 寒梅霜花旋舞', palette: { primary: '#2B3E52', secondary: '#1E2A38', accent: '#E8F0F8', trim: '#6AC4E8', glow: '#6CE0FF', plume: '#D8F2FF' } },
    { name: '霓裳金凰', theme: 'phoenixSilk', eyeGlow: '#FFC848', fxDesc: '金凰展翼吐焰 · 霓裳彩帛纷飞', palette: { primary: '#B87B22', secondary: '#382214', accent: '#FFF0A0', trim: '#FF7058', glow: '#FFB836', plume: '#FFE68A' } },
    { name: '九天玄凰', theme: 'phoenixSilk', eyeGlow: '#FF8AD8', fxDesc: '九天玄凰神羽 · 敦煌飞花仙袂', palette: { primary: '#481238', secondary: '#F8E4C8', accent: '#FFE68A', trim: '#FF78C8', glow: '#FF86D0', plume: '#FFEAF6' } },
  ],
  lvbu: [
    { name: '虎牢霸尊', theme: 'thunderWing', eyeGlow: '#B078FF', fxDesc: '虎牢紫电裂空 · 玄冥战雾翻腾', palette: { primary: '#121218', secondary: '#3B2858', accent: '#B8A0FF', trim: '#7850E8', glow: '#9B6BFF', plume: '#D0B0FF' } },
    { name: '赤兔焚天', theme: 'flameWings',  eyeGlow: '#FF6832', fxDesc: '赤兔烈焰战翼 · 焚天熔火流光', palette: { primary: '#4A1214', secondary: '#B8261E', accent: '#FFD04A', trim: '#FF7028', glow: '#FF5E28', plume: '#FFB84A' } },
    { name: '九霄霆尊', theme: 'thunderWing', eyeGlow: '#DF74FF', fxDesc: '九霄紫雷神翼 · 裂空霆光弧影', palette: { primary: '#120A1E', secondary: '#5E1888', accent: '#FFE484', trim: '#D458FF', glow: '#D966FF', plume: '#F2B8FF' } },
  ],
  huoqubing: [
    { name: '瀚海玉狼', theme: 'desertWolf', eyeGlow: '#66F0D4', fxDesc: '瀚海玉狼虚影 · 漠北碧风疾卷', palette: { primary: '#1E3438', secondary: '#2A6B6E', accent: '#9AFCE0', trim: '#4EC4B8', glow: '#5CE6C8', plume: '#B8FFF0' } },
    { name: '烈日封禅', theme: 'desertWolf', eyeGlow: '#FFD048', fxDesc: '封狼烈日金轮 · 万丈曜光掠沙', palette: { primary: '#4A2C12', secondary: '#C87624', accent: '#FFF2A6', trim: '#FF9E36', glow: '#FFC438', plume: '#FFE68A' } },
    { name: '天狼冠军', theme: 'baguaStar',  eyeGlow: '#66F6FF', fxDesc: '天狼星轨神环 · 冠军曜星破胡', palette: { primary: '#0E2434', secondary: '#D49A28', accent: '#FFF6BA', trim: '#52F0FF', glow: '#58F6FF', plume: '#E4FCFF' } },
  ],
  baiqi: [
    { name: '玄冥寒锋', theme: 'moonSword',  eyeGlow: '#68B4FF', fxDesc: '玄冥寒月剑阵 · 幽蓝飞剑游走', palette: { primary: '#141B24', secondary: '#1F3A56', accent: '#8CC4E8', trim: '#4A89C4', glow: '#5EA8F0', plume: '#9CD4FF' } },
    { name: '赤玉秦甲', theme: 'bloodAsura', eyeGlow: '#FF4050', fxDesc: '秦皇赤月悬空 · 赤玉暗纹脉动', palette: { primary: '#3A1218', secondary: '#8E1E28', accent: '#FFE084', trim: '#FF4048', glow: '#FF3848', plume: '#FF7880' } },
    { name: '武安玄尊', theme: 'bloodAsura', eyeGlow: '#FF3860', fxDesc: '武安剑海意气 · 赤虹锋芒冲霄', palette: { primary: '#0D0910', secondary: '#6E0E1E', accent: '#F2D078', trim: '#FF2A48', glow: '#FF3256', plume: '#FF8A9A' } },
  ],
  muguiying: [
    { name: '月下桂影', theme: 'moonSword',   eyeGlow: '#C4A8FF', fxDesc: '清月桂花飞影 · 星辉银丝绕身', palette: { primary: '#2B3054', secondary: '#E8E4F0', accent: '#FFE68A', trim: '#9B8CE8', glow: '#B89EFF', plume: '#E0D4FF' } },
    { name: '朱雀挂帅', theme: 'phoenixSilk', eyeGlow: '#FF8A44', fxDesc: '朱雀火羽展翅 · 挂帅赤帛飞扬', palette: { primary: '#B8341E', secondary: '#FFE4C4', accent: '#FFD04A', trim: '#FF7836', glow: '#FF8444', plume: '#FFD480' } },
    { name: '天波神将', theme: 'phoenixSilk', eyeGlow: '#DA96FF', fxDesc: '天波紫金神羽 · 破阵霓光仙带', palette: { primary: '#2A1844', secondary: '#F2D69A', accent: '#FFF4A8', trim: '#C878FF', glow: '#D48EFF', plume: '#FFF2C8' } },
  ],
  qinqiong: [
    { name: '玉面门神', theme: 'gateCloud',   eyeGlow: '#78E4FF', fxDesc: '祥云瑞光护门 · 玉面宝盾灵纹', palette: { primary: '#D8E0E8', secondary: '#2A5478', accent: '#FFD04A', trim: '#6CC4FF', glow: '#6CE0FF', plume: '#FFFFFF' } },
    { name: '紫电金锏', theme: 'thunderWing', eyeGlow: '#DF72FF', fxDesc: '紫霄奔雷电弧 · 金锏霆光炸裂', palette: { primary: '#2A1B38', secondary: '#8A2A58', accent: '#FFE68A', trim: '#D958FF', glow: '#D86AFF', plume: '#FFE084' } },
    { name: '护国天尊', theme: 'gateCloud',   eyeGlow: '#FFE058', fxDesc: '护国金光祥云 · 门神天尊法轮', palette: { primary: '#2E1E0C', secondary: '#D49824', accent: '#FFF6AE', trim: '#FFE066', glow: '#FFD448', plume: '#FFF8D8' } },
  ],
  xinqiji: [
    { name: '醉月青莲', theme: 'moonSword',  eyeGlow: '#74ECFF', fxDesc: '醉月清辉映莲 · 青莲剑影随风', palette: { primary: '#1D2B42', secondary: '#D8E8F0', accent: '#88E0FF', trim: '#46C4D8', glow: '#66E6FF', plume: '#C8F4FF' } },
    { name: '烽火连营', theme: 'flameWings', eyeGlow: '#FF983A', fxDesc: '连营烽火冲天 · 挑灯火星漫卷', palette: { primary: '#422018', secondary: '#D95820', accent: '#FFE07A', trim: '#FF9E36', glow: '#FF9436', plume: '#FFD47A' } },
    { name: '稼轩剑仙', theme: 'moonSword',  eyeGlow: '#5CFFE4', fxDesc: '太虚御剑青莲 · 剑仙灵剑凌空', palette: { primary: '#0E2430', secondary: '#E8F6F8', accent: '#FFE888', trim: '#48F2D8', glow: '#52FFE0', plume: '#D8FFF8' } },
  ],
  hanxin: [
    { name: '玄谋星盘', theme: 'baguaStar', eyeGlow: '#84B4FF', fxDesc: '玄谋星轨慢转 · 兵仙奇门阵纹', palette: { primary: '#181E38', secondary: '#2A3468', accent: '#FFE07A', trim: '#7898FF', glow: '#78A8FF', plume: '#C4D4FF' } },
    { name: '汉王拜将', theme: 'inkWave',   eyeGlow: '#FFB83A', fxDesc: '登坛拜将墨卷 · 鎏金汉风翻涌', palette: { primary: '#581A1A', secondary: '#F0DEC0', accent: '#F2C04B', trim: '#D94A38', glow: '#F2A92E', plume: '#FFE68A' } },
    { name: '太初星相', theme: 'baguaStar', eyeGlow: '#6AF2FF', fxDesc: '太初八卦天盘 · 二十八宿星连', palette: { primary: '#0A1428', secondary: '#203C68', accent: '#FFF09A', trim: '#58E4FF', glow: '#62EEFF', plume: '#D2F8FF' } },
  ],
  qijiguang: [
    { name: '靖海玄浪', theme: 'inkWave',    eyeGlow: '#52EAD8', fxDesc: '沧溟墨浪惊涛 · 靖海碧波翻卷', palette: { primary: '#122630', secondary: '#1D5868', accent: '#A8F0E8', trim: '#38C8C0', glow: '#48E0D4', plume: '#C8FFF8' } },
    { name: '炎虎镇倭', theme: 'flameWings', eyeGlow: '#FF7838', fxDesc: '炎虎赤焰啸海 · 龙筒烈火纷飞', palette: { primary: '#3A1812', secondary: '#B83418', accent: '#FFE066', trim: '#FF8444', glow: '#FF7032', plume: '#FFC44A' } },
    { name: '镇海龙王', theme: 'jadeDragon', eyeGlow: '#50FFE4', fxDesc: '镇海沧龙盘身 · 惊涛御水神环', palette: { primary: '#0A1E30', secondary: '#1C567A', accent: '#FFE878', trim: '#48F0D8', glow: '#44FFE0', plume: '#C4FFF8' } },
  ],
  licunxiao: [
    { name: '太保赤虎', theme: 'flameWings',  eyeGlow: '#FF7232', fxDesc: '赤虎烈焰啸阵 · 猛将灼气冲天', palette: { primary: '#461412', secondary: '#C83222', accent: '#FFE074', trim: '#FF8438', glow: '#FF6A2E', plume: '#FFB84A' } },
    { name: '冥王破军', theme: 'thunderWing', eyeGlow: '#AF74FF', fxDesc: '冥王破军紫雷 · 暗影雷弧跳动', palette: { primary: '#14121E', secondary: '#3E2258', accent: '#D8B8FF', trim: '#9860FF', glow: '#A46BFF', plume: '#C8A0FF' } },
    { name: '霸王无双', theme: 'bloodAsura',  eyeGlow: '#FF5436', fxDesc: '无双赤虎霸气 · 裂地熔岩战纹', palette: { primary: '#1A0C10', secondary: '#B81C24', accent: '#FFF088', trim: '#FF5428', glow: '#FF4E2E', plume: '#FFD866' } },
  ],
  xuerengui: [
    { name: '安东金甲', theme: 'gateCloud',  eyeGlow: '#FFD854', fxDesc: '安东鎏金祥云 · 曜金护体宝辉', palette: { primary: '#382B18', secondary: '#D49E32', accent: '#FFF2A8', trim: '#FFE066', glow: '#FFD048', plume: '#FFF6D0' } },
    { name: '天山玄龙', theme: 'jadeDragon', eyeGlow: '#66E4FF', fxDesc: '天山冰蓝玄龙 · 寒渊龙气盘绕', palette: { primary: '#142434', secondary: '#244A6E', accent: '#B8ECFF', trim: '#52C8FF', glow: '#5CE0FF', plume: '#E6F8FF' } },
    { name: '白衣神王', theme: 'frostSnow',  eyeGlow: '#92ECFF', fxDesc: '天山飞雪白袍 · 冰晶神环御风', palette: { primary: '#E8F2FC', secondary: '#245488', accent: '#FFE878', trim: '#78DCFF', glow: '#84E6FF', plume: '#FFFFFF' } },
  ],
  yangzaixing: [
    { name: '忠烈商桥', theme: 'bloodAsura', eyeGlow: '#FF5040', fxDesc: '商桥丹心孤胆 · 炽烈忠魂枪芒', palette: { primary: '#4A0E12', secondary: '#B82228', accent: '#FFE48C', trim: '#FF4838', glow: '#FF4838', plume: '#FF8272' } },
    { name: '忠魂金枪', theme: 'warBanner',  eyeGlow: '#82D4FF', fxDesc: '岳家银枪忠纛 · 凛冽铁骑战风', palette: { primary: '#243044', secondary: '#E8EEF2', accent: '#FFE074', trim: '#78C4FF', glow: '#7CD0FF', plume: '#FFFFFF' } },
    { name: '战神不灭', theme: 'warBanner',  eyeGlow: '#FF584C', fxDesc: '不灭战魂大纛 · 赤金战火长燃', palette: { primary: '#380C12', secondary: '#F2E6D2', accent: '#FFE878', trim: '#FF4848', glow: '#FF5248', plume: '#FFE898' } },
  ],
  changyuchun: [
    { name: '开平玄铠', theme: 'gateCloud',  eyeGlow: '#72C0FF', fxDesc: '开平玄铁战云 · 锋芒护体灵光', palette: { primary: '#181E28', secondary: '#2C425E', accent: '#F0C454', trim: '#5CA8E8', glow: '#66B8FF', plume: '#B8E0FF' } },
    { name: '十万赤龙', theme: 'flameWings', eyeGlow: '#FF8432', fxDesc: '十万先锋赤焰 · 破阵烈火羽芒', palette: { primary: '#4E1410', secondary: '#D93B20', accent: '#FFF08A', trim: '#FF8A32', glow: '#FF7A2E', plume: '#FFD866' } },
    { name: '鄂王神威', theme: 'goldDragon', eyeGlow: '#FF9A3C', fxDesc: '鄂王炽金真龙 · 破敌龙威神环', palette: { primary: '#22140C', secondary: '#D48A1C', accent: '#FFF4A8', trim: '#FF6A28', glow: '#FF8A32', plume: '#FFE688' } },
  ],
  liguang: [
    { name: '飞将银鳞', theme: 'frostSnow',  eyeGlow: '#84DAFF', fxDesc: '塞北银鳞飞雪 · 霜羽箭意绕身', palette: { primary: '#C8D2DC', secondary: '#2E4458', accent: '#FFE488', trim: '#74C8FF', glow: '#7AD4FF', plume: '#FFFFFF' } },
    { name: '没羽金弓', theme: 'desertWolf', eyeGlow: '#FFC848', fxDesc: '没羽落日金轮 · 胡沙穿石光矢', palette: { primary: '#3E2612', secondary: '#C86E22', accent: '#FFF2A6', trim: '#FFA436', glow: '#FFC442', plume: '#FFE88A' } },
    { name: '穿石天弓', theme: 'baguaStar',  eyeGlow: '#78ECFF', fxDesc: '穿石星矢阵轮 · 天穹流星贯日', palette: { primary: '#121E2A', secondary: '#D8A236', accent: '#FFF4B0', trim: '#66E0FF', glow: '#70E8FF', plume: '#E8F8FF' } },
  ],
  zhaokuangyin: [
    { name: '陈桥紫金', theme: 'thunderWing', eyeGlow: '#E8A4FF', fxDesc: '陈桥紫气东来 · 紫金雷云龙兴', palette: { primary: '#321E48', secondary: '#B88424', accent: '#FFF0A0', trim: '#D988FF', glow: '#E6A0FF', plume: '#FFE898' } },
    { name: '太祖玄龙', theme: 'goldDragon',  eyeGlow: '#FFD44C', fxDesc: '太祖玄金盘龙 · 帝王真龙护驾', palette: { primary: '#161A22', secondary: '#B88A20', accent: '#FFE878', trim: '#FFAE38', glow: '#FFD04A', plume: '#FFF2A8' } },
    { name: '天命真龙', theme: 'goldDragon',  eyeGlow: '#FFE670', fxDesc: '五爪天命金龙 · 九霄御龙圣环', palette: { primary: '#26123C', secondary: '#E8B832', accent: '#FFF8C4', trim: '#FFD858', glow: '#FFE066', plume: '#FFF8DC' } },
  ],
};

const SKIN_TIERS = [
  { id: 0, name: '传世', en: 'Classic',  stars: 1, color: '#C8B89A', glow: 'rgba(212, 185, 130, 0.35)' },
  { id: 1, name: '珍品', en: 'Rare',     stars: 2, color: '#F2C452', glow: 'rgba(242, 196, 82, 0.55)' },
  { id: 2, name: '绝世', en: 'Mythic',   stars: 3, color: '#FF7048', glow: 'rgba(255, 112, 72, 0.68)' },
  { id: 3, name: '终极', en: 'Ultimate', stars: 4, color: '#E890FF', glow: 'rgba(220, 110, 255, 0.80)' },
];

const WEAPON_SKINS = {
  xiangyu: [
    { name: '鎏金裂穹戟', desc: '赤金锻锋，挥戟带熔岩星火', blade: '#FFE28A', edge: '#FF9436', aura: '#FFB838', spark: 'flame' },
    { name: '幽冥霸王戟', desc: '玄铁淬火，暗红雷芒绕刃', blade: '#9E6CFF', edge: '#FF4052', aura: '#D93860', spark: 'void' },
  ],
  guanyu: [
    { name: '寒玉偃月刀', desc: '昆仑翠玉凝霜，刀气清寒', blade: '#A8FFF0', edge: '#46E8D8', aura: '#48F0D2', spark: 'frost' },
    { name: '赤焰武圣刀', desc: '丹心烈火焚锋，金龙腾焰', blade: '#FFE084', edge: '#FF5436', aura: '#FF6A38', spark: 'flame' },
  ],
  yuefei: [
    { name: '冰魄沥泉枪', desc: '寒星点翠，枪出如霜龙', blade: '#D8F2FF', edge: '#68C8FF', aura: '#64C8FF', spark: 'frost' },
    { name: '丹心破虏枪', desc: '金龙缠杆，赤芒贯长虹', blade: '#FFE496', edge: '#FF6444', aura: '#FF6A48', spark: 'flame' },
  ],
  mulan: [
    { name: '霜月寒光刃', desc: '朔风双弧，冰晶掠影生辉', blade: '#E4F8FF', edge: '#66E0FF', aura: '#6CE0FF', spark: 'frost' },
    { name: '金凰流火刃', desc: '赤金双刃，凤羽火尾随身', blade: '#FFF0A0', edge: '#FF8438', aura: '#FFB836', spark: 'flame' },
  ],
  lvbu: [
    { name: '紫电无双戟', desc: '虎牢紫雷缠月牙，紫弧迸裂', blade: '#D8B8FF', edge: '#9B6BFF', aura: '#A46BFF', spark: 'void' },
    { name: '赤兔焚天戟', desc: '烈焰流金双月，破阵无双', blade: '#FFE07A', edge: '#FF5828', aura: '#FF6428', spark: 'flame' },
  ],
  huoqubing: [
    { name: '瀚海玉龙枪', desc: '大漠青玉锻锋，疾风碧芒', blade: '#B8FFF0', edge: '#48E8C8', aura: '#52ECC8', spark: 'jade' },
    { name: '封狼烈日枪', desc: '鎏金日耀枪尖，破胡惊沙', blade: '#FFF2A6', edge: '#FFA832', aura: '#FFC438', spark: 'gold' },
  ],
  baiqi: [
    { name: '玄冥寒铁剑', desc: '幽蓝寒铁重剑，剑气凛冽', blade: '#B8DCFF', edge: '#56A4F8', aura: '#5EA8F0', spark: 'frost' },
    { name: '赤玉武安剑', desc: '秦皇赤玉铸刃，赤虹冲霄', blade: '#FFB0B8', edge: '#FF3648', aura: '#FF3848', spark: 'void' },
  ],
  muguiying: [
    { name: '桂月星河枪', desc: '紫银星辉凝穗，枪花如星', blade: '#E6DCFF', edge: '#B492FF', aura: '#B89EFF', spark: 'void' },
    { name: '朱雀赤凰枪', desc: '火羽鎏金红缨，炽烈夺目', blade: '#FFE6A0', edge: '#FF7836', aura: '#FF8444', spark: 'flame' },
  ],
  qinqiong: [
    { name: '玉龙寒霜双锏', desc: '白玉鎏银四棱，寒雷护门', blade: '#D8F4FF', edge: '#62D8FF', aura: '#6CE0FF', spark: 'frost' },
    { name: '紫霄金雷双锏', desc: '紫金锻锏，电芒交错震岳', blade: '#FFE694', edge: '#D958FF', aura: '#D86AFF', spark: 'void' },
  ],
  xinqiji: [
    { name: '青莲醉月剑', desc: '碧空剑影如水，月华流转', blade: '#C8F8FF', edge: '#5CE4FF', aura: '#66E6FF', spark: 'jade' },
    { name: '烽火破阵剑', desc: '赤金灯火绕刃，醉看剑鸣', blade: '#FFE68A', edge: '#FF8E36', aura: '#FF9436', spark: 'flame' },
  ],
  hanxin: [
    { name: '玄星点将剑', desc: '星盘蓝金仪剑，阵纹随锋', blade: '#C8D8FF', edge: '#749EFF', aura: '#78A8FF', spark: 'jade' },
    { name: '汉王鎏金剑', desc: '赤金雕龙王剑，统御百万', blade: '#FFF0A0', edge: '#F2A92E', aura: '#F2B836', spark: 'gold' },
  ],
  qijiguang: [
    { name: '靖海玄浪刀', desc: '沧溟碧波苗刀，斩浪如雪', blade: '#C0FFF8', edge: '#40E0D0', aura: '#48E0D4', spark: 'jade' },
    { name: '炎虎镇海刀', desc: '熔金赤虎刀脊，烈斩惊涛', blade: '#FFE684', edge: '#FF7032', aura: '#FF7838', spark: 'flame' },
  ],
  licunxiao: [
    { name: '鎏金裂地槊', desc: '赤金重锻虎首槊，砸地生雷', blade: '#FFE28A', edge: '#FF8432', aura: '#FF7A2E', spark: 'flame' },
    { name: '紫电毕燕槊', desc: '玄铁紫芒绕锋，霸绝天下', blade: '#D4B4FF', edge: '#9E62FF', aura: '#A46BFF', spark: 'void' },
  ],
  xuerengui: [
    { name: '寒玉震天戟', desc: '天山冰玉锻戟，霜芒破空', blade: '#D8F6FF', edge: '#62D2FF', aura: '#6CE0FF', spark: 'frost' },
    { name: '赤日定山戟', desc: '赤金日耀双锋，威震安东', blade: '#FFF09E', edge: '#FFB438', aura: '#FFC842', spark: 'gold' },
  ],
  yangzaixing: [
    { name: '赤焰断桥枪', desc: '烈焰赤芒缠杆，孤胆破阵', blade: '#FFD2B8', edge: '#FF4E38', aura: '#FF543C', spark: 'flame' },
    { name: '霜银忠义枪', desc: '白银寒星枪尖，势如飞电', blade: '#E4F4FF', edge: '#70C8FF', aura: '#78D4FF', spark: 'frost' },
  ],
  changyuchun: [
    { name: '烈日湛金枪', desc: '赤金虎头吞口，十万锋芒', blade: '#FFF098', edge: '#FFA032', aura: '#FFB838', spark: 'gold' },
    { name: '沧浪破矶枪', desc: '碧浪玄铁长枪，飞舸抢滩', blade: '#C0F8FF', edge: '#4EC8F0', aura: '#58D2FF', spark: 'jade' },
  ],
  liguang: [
    { name: '白羽射石弓', desc: '天山雪羽神弓，箭无虚发', blade: '#E8F6FF', edge: '#78D4FF', aura: '#80DCFF', spark: 'frost' },
    { name: '落日穿云弓', desc: '赤金雕弓火矢，没羽穿石', blade: '#FFE892', edge: '#FF9832', aura: '#FFB438', spark: 'flame' },
  ],
  zhaokuangyin: [
    { name: '鎏金盘龙棍', desc: '赤金九龙盘绕，威震四百州', blade: '#FFF2A2', edge: '#FFD048', aura: '#FFE062', spark: 'gold' },
    { name: '玉龙镇州棍', desc: '紫玉鎏金齐眉棍，龙气浩荡', blade: '#E8D8FF', edge: '#C484FF', aura: '#D492FF', spark: 'void' },
  ],
};

function getSkinInfo(generalId, skinIdx = 0) {
  const g = GENERAL_MAP[generalId];
  const tier = SKIN_TIERS[skinIdx] || SKIN_TIERS[0];
  if (!g) return { name: '原皮', theme: null, eyeGlow: null, fxDesc: '名将传世原貌 · 国潮厚涂水墨', palette: {}, tier };
  if (skinIdx === 0) return { name: '原皮', theme: null, eyeGlow: null, fxDesc: '名将传世原貌 · 国潮厚涂水墨', palette: g.palette, tier };
  const list = GENERAL_SKINS[generalId] || [];
  const s = list[skinIdx - 1];
  return s
    ? {
      name: s.name,
      theme: s.theme || null,
      eyeGlow: s.eyeGlow || (s.palette && s.palette.glow) || '#FFE68A',
      fxDesc: s.fxDesc || '国漫高阶战甲 · 专属流光特效',
      palette: { ...g.palette, ...s.palette },
      tier,
    }
    : { name: '原皮', theme: null, eyeGlow: null, fxDesc: '名将传世原貌 · 国潮厚涂水墨', palette: g.palette, tier: SKIN_TIERS[0] };
}

function getWeaponSkinInfo(generalId, weaponIdx = 0) {
  const g = GENERAL_MAP[generalId];
  const tier = SKIN_TIERS[weaponIdx] || SKIN_TIERS[0];
  const baseName = g ? g.weaponName : '原配神兵';
  if (!g || weaponIdx === 0) {
    return {
      idx: 0,
      name: `${baseName} · 原铸`,
      desc: '名将传世原配兵刃，古朴凌厉',
      blade: '#E2E8EE',
      edge: g ? g.palette.glow : '#E0B556',
      aura: g ? g.palette.glow : '#E0B556',
      spark: 'none',
      tier: SKIN_TIERS[0],
    };
  }
  const list = WEAPON_SKINS[generalId] || [];
  const w = list[weaponIdx - 1];
  return w ? { idx: weaponIdx, ...w, tier } : getWeaponSkinInfo(generalId, 0);
}

const HERO_SKIN_ORNAMENTS = {
  guanyu:       { back: 'jadeDragon',  crown: 'emperorMian',  flag: '义' },
  xiangyu:      { back: 'flameWings',  crown: 'overlordHorn', flag: '霸' },
  lvbu:         { back: 'thunderWing', crown: 'demonPlume',   flag: '无' },
  yuefei:       { back: 'warBanner',   crown: 'marshalGold',  flag: '忠' },
  mulan:        { back: 'phoenixSilk', crown: 'phoenixCrown', flag: '花' },
  muguiying:    { back: 'phoenixSilk', crown: 'phoenixCrown', flag: '帅' },
  zhaokuangyin: { back: 'goldDragon',  crown: 'songImperial', flag: '宋' },
  baiqi:        { back: 'bloodAsura',  crown: 'overlordHorn', flag: '秦' },
  huoqubing:    { back: 'desertWolf',  crown: 'marshalGold',  flag: '汉' },
  hanxin:       { back: 'baguaStar',   crown: 'marshalGold',  flag: '兵' },
  xinqiji:      { back: 'moonSword',   crown: 'scholarCrown', flag: '词' },
  qijiguang:    { back: 'inkWave',     crown: 'marshalGold',  flag: '戚' },
  qinqiong:     { back: 'gateCloud',   crown: 'tangWing',     flag: '唐' },
  licunxiao:    { back: 'bloodAsura',  crown: 'overlordHorn', flag: '虎' },
  xuerengui:    { back: 'frostSnow',   crown: 'tangWing',     flag: '薛' },
  yangzaixing:  { back: 'warBanner',   crown: 'marshalGold',  flag: '杨' },
  changyuchun:  { back: 'warBanner',   crown: 'overlordHorn', flag: '锋' },
  liguang:      { back: 'desertWolf',  crown: 'marshalGold',  flag: '飞' },
};

function applyGeneralSkin(general, skinIdx = 0) {
  if (!general || !skinIdx) {
    return general
      ? { ...general, skinIdx: 0, isUltimate: false, skinTheme: null, skinFxDesc: '名将传世原貌 · 国潮厚涂水墨' }
      : general;
  }
  const info = getSkinInfo(general.id, skinIdx);
  const baseOrn = HERO_SKIN_ORNAMENTS[general.id] || { back: 'gateCloud', crown: 'marshalGold', flag: general.titleSeal || '武' };
  const theme = info.theme || baseOrn.back;
  const orn = { ...baseOrn, back: theme };
  const richPal = {
    ...info.palette,
    _skinIdx: skinIdx,
    _skinTheme: theme,
    _eyeGlow: info.eyeGlow || info.palette.glow || '#FFE68A',
    _ornament: orn,
  };
  return {
    ...general,
    skinIdx,
    isUltimate: skinIdx === 3,
    skinTier: info.tier,
    skinName: info.name,
    skinTheme: theme,
    skinFxDesc: info.fxDesc,
    palette: richPal,
  };
}

function applyWeaponSkin(general, weaponIdx = 0) {
  if (!general) return general;
  const wInfo = getWeaponSkinInfo(general.id, weaponIdx);
  if (!weaponIdx) return { ...general, weaponSkinIdx: 0, weaponSkin: wInfo };
  return {
    ...general,
    weaponSkinIdx: weaponIdx,
    weaponSkin: wInfo,
    palette: {
      ...general.palette,
      weaponGlow: wInfo.edge,
      glow: wInfo.aura || general.palette.glow,
    },
  };
}

// 3-way martial archetype counter triangle (三军克制):
// 重锋 (heavy) > 疾骑 (swift) > 阵谋 (tactic) > 重锋 (heavy)
const ARCHETYPES = {
  heavy:  { id: 'heavy',  name: '重锋', desc: '重兵破阵', beats: 'swift',  color: '#E0603C' },
  swift:  { id: 'swift',  name: '疾骑', desc: '轻骑奇袭', beats: 'tactic', color: '#42B4D6' },
  tactic: { id: 'tactic', name: '阵谋', desc: '兵法阵战', beats: 'heavy',  color: '#5CC270' },
};

const GENERAL_ARCHETYPE_MAP = {
  xiangyu: 'heavy',
  guanyu: 'heavy',
  lvbu: 'heavy',
  qinqiong: 'heavy',
  licunxiao: 'heavy',
  changyuchun: 'heavy',
  huoqubing: 'swift',
  mulan: 'swift',
  xinqiji: 'swift',
  muguiying: 'swift',
  yangzaixing: 'swift',
  liguang: 'swift',
  yuefei: 'tactic',
  baiqi: 'tactic',
  hanxin: 'tactic',
  qijiguang: 'tactic',
  xuerengui: 'tactic',
  zhaokuangyin: 'tactic',
};

GENERALS.forEach((g) => {
  g.archetype = GENERAL_ARCHETYPE_MAP[g.id] || 'heavy';
});

// 18 Generals -> Unique Historical Home Stage (+bonus) & Weak Stage (-debuff)
const GENERAL_STAGE_AFFINITY = {
  lvbu:         { home: 'hulao',     weak: 'chibi',     homeNote: '虎牢关三英战吕布 · 威震群雄', weakNote: '赤壁水泽 · 赤兔铁骑难骋' },
  guanyu:       { home: 'xiangfan',  weak: 'chibi',     homeNote: '襄樊水淹七军 · 威震华夏',     weakNote: '江东水师主场 · 荆州受掣' },
  xiangyu:      { home: 'julu',      weak: 'gaixia',    homeNote: '巨鹿破釜沉舟 · 九战破秦',     weakNote: '垓下四面楚歌 · 霸王困局' },
  hanxin:       { home: 'gaixia',    weak: 'julu',      homeNote: '垓下十面埋伏 · 兵仙定鼎',     weakNote: '巨鹿破釜焦土 · 忌霸王硬拼' },
  huoqubing:    { home: 'qilian',    weak: 'taizhou',   homeNote: '祁连封狼居胥 · 饮马瀚海',     weakNote: '台州海礁泽国 · 骠骑难展' },
  yuefei:       { home: 'zhuxian',   weak: 'yanyun',    homeNote: '朱仙镇直捣黄龙 · 岳家军威',   weakNote: '燕云孤城雪原 · 粮道受阻' },
  baiqi:        { home: 'changping', weak: 'zhuxian',   homeNote: '长平绝谷断道 · 武安主场',     weakNote: '朱仙忠义严阵 · 奇袭难破' },
  mulan:        { home: 'yanyun',    weak: 'taizhou',   homeNote: '燕云万里赴戎机 · 朔风铁衣',   weakNote: '台州海港水战 · 非北疆所长' },
  muguiying:    { home: 'tianmen',   weak: 'changping', homeNote: '大破天门阵 · 挂帅出征',       weakNote: '长平狭谷绝地 · 骑阵受限' },
  qinqiong:     { home: 'xuanwu',    weak: 'qilian',    homeNote: '玄武雄门护帝京 · 门神之威',   weakNote: '祁连流沙大漠 · 重装步战受阻' },
  xinqiji:      { home: 'beigu',     weak: 'hulao',     homeNote: '京口北固挑灯看剑 · 豪气冲霄', weakNote: '虎牢坚城重关 · 不利轻骑突袭' },
  qijiguang:    { home: 'taizhou',   weak: 'qilian',    homeNote: '台州九战九捷 · 荡平倭患',     weakNote: '祁连狂沙大漠 · 水阵火器受限' },
  licunxiao:    { home: 'jinyang',   weak: 'chibi',     homeNote: '晋阳飞虎铁骑 · 将不过李',     weakNote: '赤壁水战江畔 · 重槊铁骑受限' },
  xuerengui:    { home: 'tianshan',  weak: 'julu',      homeNote: '三箭定天山 · 白袍战神主场',   weakNote: '巨鹿焦土烟尘 · 蔽目限神射' },
  yangzaixing:  { home: 'xiaoshang', weak: 'taizhou',   homeNote: '小商桥单骑孤胆 · 忠胆惊天',   weakNote: '台州海礁水战 · 单枪铁骑难展' },
  changyuchun:  { home: 'caishi',    weak: 'yanyun',    homeNote: '采石矶飞舸抢滩 · 常十万神威', weakNote: '燕云极寒北塞 · 苦寒损军气' },
  liguang:      { home: 'longcheng', weak: 'changping', homeNote: '龙城飞将驰骋 · 猿臂神射',     weakNote: '长平绝谷迷道 · 奇骑受困' },
  zhaokuangyin: { home: 'chenqiao',  weak: 'yanyun',    homeNote: '陈桥黄袍龙兴 · 盘龙定乾坤',   weakNote: '燕云北疆雪原 · 幽云旧恨受掣' },
};

GENERALS.forEach((g) => {
  const aff = GENERAL_STAGE_AFFINITY[g.id];
  if (aff) {
    g.homeStage = aff.home;
    g.weakStage = aff.weak;
    g.defaultStage = aff.home;
  }
});

function getStageAffinity(general, stageId) {
  if (!general || !stageId) return { status: 'neutral', label: '', short: '', color: '#C8B89A', note: '' };
  const aff = GENERAL_STAGE_AFFINITY[general.id];
  if (!aff) return { status: 'neutral', label: '', short: '', color: '#C8B89A', note: '' };
  if (aff.home === stageId) {
    return {
      status: 'home',
      label: '主战场 · 地利加持',
      short: '地利↑',
      detail: '攻+10% 体+8% 速+6% 怒+15',
      color: '#FFE078',
      note: aff.homeNote,
    };
  }
  if (aff.weak === stageId) {
    return {
      status: 'weak',
      label: '不利战场 · 水土不服',
      short: '逆境↓',
      detail: '攻-8% 承伤+8% 速-6% 怒-10',
      color: '#F27A8A',
      note: aff.weakNote,
    };
  }
  return { status: 'neutral', label: '', short: '', color: '#C8B89A', note: '' };
}

function applyStageAffinity(general, stageId) {
  if (!general || !general.stats) return general;
  const aff = getStageAffinity(general, stageId);
  if (aff.status === 'home') {
    return {
      ...general,
      stageAffinity: aff,
      stats: {
        ...general.stats,
        maxHp: Math.round(general.stats.maxHp * 1.08),
        power: +(general.stats.power * 1.10).toFixed(3),
        speed: Math.round(general.stats.speed * 1.06),
      },
      startRageBonus: 15,
    };
  }
  if (aff.status === 'weak') {
    return {
      ...general,
      stageAffinity: aff,
      stats: {
        ...general.stats,
        maxHp: general.stats.maxHp,
        power: +(general.stats.power * 0.92).toFixed(3),
        defense: +((general.stats.defense || 1) * 1.08).toFixed(3),
        speed: Math.round(general.stats.speed * 0.94),
      },
      startRageBonus: -10,
    };
  }
  return { ...general, stageAffinity: aff, startRageBonus: 0 };
}

const GENERAL_DYNASTY = {
  xiangyu:      { key: 'qinchu', label: '秦楚之际' },
  baiqi:        { key: 'qinchu', label: '先秦' },
  hanxin:       { key: 'han',    label: '大汉' },
  huoqubing:    { key: 'han',    label: '大汉' },
  liguang:      { key: 'han',    label: '大汉' },
  lvbu:         { key: 'hanmo',  label: '汉末三国' },
  guanyu:       { key: 'hanmo',  label: '汉末三国' },
  mulan:        { key: 'beiwei', label: '北魏' },
  qinqiong:     { key: 'tang',   label: '大唐' },
  xuerengui:    { key: 'tang',   label: '大唐' },
  licunxiao:    { key: 'tang',   label: '大唐五代' },
  zhaokuangyin: { key: 'song',   label: '大宋' },
  muguiying:    { key: 'song',   label: '大宋' },
  yuefei:       { key: 'song',   label: '大宋' },
  yangzaixing:  { key: 'song',   label: '大宋' },
  xinqiji:      { key: 'song',   label: '大宋' },
  changyuchun:  { key: 'ming',   label: '大明' },
  qijiguang:    { key: 'ming',   label: '大明' },
};

function isSameDynasty(g1, g2) {
  if (!g1 || !g2) return null;
  const d1 = GENERAL_DYNASTY[g1.id];
  const d2 = GENERAL_DYNASTY[g2.id];
  if (!d1 || !d2 || d1.key !== d2.key) return null;
  return d1;
}

const GENERAL_WEATHER_AFFINITY = {
  lvbu:         { fav: 'sunny',     weak: 'rainstorm', favNote: '晴空战神威',     weakNote: '暴雨泥泞滞骑' },
  guanyu:       { fav: 'rainstorm', weak: 'sunny',     favNote: '水淹七军威势',   weakNote: '酷日水势难借' },
  xiangyu:      { fav: 'rainstorm', weak: 'snowstorm', favNote: '暴风破阵气盛',   weakNote: '寒雪冻甲耗力' },
  hanxin:       { fav: 'rainstorm', weak: 'sunny',     favNote: '背水雨夜奇谋',   weakNote: '烈阳伏兵难藏' },
  huoqubing:    { fav: 'sunny',     weak: 'rainstorm', favNote: '大漠晴空驰骋',   weakNote: '暴雨弓弦受潮' },
  yuefei:       { fav: 'snowstorm', weak: 'sunny',     favNote: '雪夜直捣黄龙',   weakNote: '酷暑重甲易疲' },
  baiqi:        { fav: 'cloudy',    weak: 'sunny',     favNote: '阴云凛冽长平',   weakNote: '晴明难隐奇兵' },
  mulan:        { fav: 'snowstorm', weak: 'rainstorm', favNote: '朔风雪原铁衣',   weakNote: '湿雨重衣滞步' },
  muguiying:    { fav: 'cloudy',    weak: 'snowstorm', favNote: '阴晦破阵如神',   weakNote: '暴雪枪阵受阻' },
  qinqiong:     { fav: 'cloudy',    weak: 'rainstorm', favNote: '阴城守门镇岳',   weakNote: '暴雨重锏沉滞' },
  xinqiji:      { fav: 'sunny',     weak: 'snowstorm', favNote: '晴昼铁骑如飞',   weakNote: '大雪马蹄打滑' },
  qijiguang:    { fav: 'rainstorm', weak: 'snowstorm', favNote: '海雨阵法严明',   weakNote: '严寒火器难燃' },
  licunxiao:    { fav: 'snowstorm', weak: 'rainstorm', favNote: '雪原飞虎突击',   weakNote: '暴雨泥潭陷蹄' },
  xuerengui:    { fav: 'snowstorm', weak: 'rainstorm', favNote: '白袍雪战天山',   weakNote: '暴雨湿羽难射' },
  yangzaixing:  { fav: 'snowstorm', weak: 'rainstorm', favNote: '雪桥单骑苦战',   weakNote: '暴雨泥泞陷马' },
  changyuchun:  { fav: 'sunny',     weak: 'snowstorm', favNote: '晴江抢滩神勇',   weakNote: '极寒损其锐气' },
  liguang:      { fav: 'sunny',     weak: 'rainstorm', favNote: '晴空百步穿杨',   weakNote: '暴雨蔽目失准' },
  zhaokuangyin: { fav: 'sunny',     weak: 'cloudy',    favNote: '旭日黄袍龙兴',   weakNote: '阴霾龙气受敛' },
};

function getWeatherAffinity(general, weatherId) {
  if (!general || !weatherId) return { status: 'neutral', atkMult: 1, spdMult: 1, defMult: 1, label: '', color: '#C8B89A' };
  const aff = GENERAL_WEATHER_AFFINITY[general.id];
  if (!aff) return { status: 'neutral', atkMult: 1, spdMult: 1, defMult: 1, label: '', color: '#C8B89A' };
  if (aff.fav === weatherId) {
    return { status: 'fav', atkMult: 1.08, spdMult: 1.06, defMult: 1.0, label: `天时↑ ${aff.favNote}`, color: '#FFE078' };
  }
  if (aff.weak === weatherId) {
    return { status: 'weak', atkMult: 0.93, spdMult: 0.94, defMult: 1.06, label: `逆天↓ ${aff.weakNote}`, color: '#FF8A96' };
  }
  return { status: 'neutral', atkMult: 1, spdMult: 1, defMult: 1, label: '', color: '#C8B89A' };
}

function getCounterRelation(attacker, defender) {
  const a = attacker && attacker.archetype && ARCHETYPES[attacker.archetype];
  const d = defender && defender.archetype && ARCHETYPES[defender.archetype];
  if (!a || !d) return { mult: 1.0, status: 'neutral', label: '' };
  if (a.beats === d.id) return { mult: 1.15, status: 'advantage', label: '克制 +15%' };
  if (d.beats === a.id) return { mult: 0.88, status: 'disadvantage', label: '被克 -12%' };
  return { mult: 1.0, status: 'neutral', label: '' };
}

// Pre-battle intro quotes & rival banter + narrow-victory respect quotes (<15% HP)
const INTRO_QUOTES = {
  xiangyu:   { open: '力拔山兮气盖世，何人敢接孤一戟！', reply: '区区阵前之敌，且看霸王破阵！' },
  guanyu:    { open: '关某青龙刀在此，请阁下赐教！', reply: '既逢豪杰，温酒未凉，请出招！' },
  yuefei:    { open: '精忠报国，沥泉枪下不容退步！', reply: '撼山易，撼岳家军难，接招吧！' },
  mulan:     { open: '谁说女子不如男？双刃之下见真章！', reply: '沙场点兵，莫以红妆轻看我！' },
  lvbu:      { open: '人中吕布，马中赤兔，谁敢与我一战！', reply: '方天画戟久未逢敌，来得正好！' },
  huoqubing: { open: '匈奴未灭，何以家为！看枪！', reply: '少年冠军侯在此，快马破敌阵！' },
  baiqi:     { open: '武安君剑出无回，尔等可做好觉悟？', reply: '沙场只论胜负，拔剑吧！' },
  muguiying: { open: '天门阵前，梨花枪从未逢敌手！', reply: '杨门女将在此，阁下小心了！' },
  qinqiong:  { open: '撒手双锏镇八方，请报上名来！', reply: '门神秦叔宝领教阁下高招！' },
  xinqiji:   { open: '醉里挑灯看剑，今日与君痛快一战！', reply: '金戈铁马气吞万里，请出招！' },
  hanxin:    { open: '兵仙布阵，胜负早已了然于胸。', reply: '多多益善，且看你如何破我十面埋伏！' },
  qijiguang:    { open: '封侯非我意，但愿海波平，请赐教！', reply: '戚家军苗刀阵已成，来吧！' },
  licunxiao:    { open: '王不过项，将不过李！谁敢接我禹王槊！', reply: '飞虎太保在此，且看尔等几合落马！' },
  xuerengui:    { open: '白袍战神薛仁贵在此，请阁下赐教！', reply: '三箭已定天山，今日再会天下英雄！' },
  yangzaixing:  { open: '岳家军杨再兴在此，单枪破敌阵！', reply: '铁胆忠魂不退半步，接枪吧！' },
  changyuchun:  { open: '吾乃常十万！今日定要痛快破阵！', reply: '湛金枪下无敌手，来战个痛快！' },
  liguang:      { open: '飞将军李广在此，箭出无虚发！', reply: '猿臂挽强弓，看你如何近我身！' },
  zhaokuangyin: { open: '一条盘龙棍定江山，阁下请出招！', reply: '太祖长拳盘龙棍，今日领教高招！' },
  soldier:      { open: '奉将军之命镇守前关，休想过去！', reply: '先锋甲士在此，先过我这一关！' },
};

const RIVAL_DIALOGUES = {
  'guanyu:lvbu':         ['三姓家奴，虎牢关之仇今日一并清算！', '红脸匹夫，凭你也配挡我方天画戟？'],
  'xiangyu:hanxin':      ['韩信！十面埋伏之恨，今日拿你试戟！', '霸王勇冠三军，却终究难破兵仙之阵！'],
  'xiangyu:baiqi':       ['秦将白起？看看是你的剑快，还是孤的戟沉！', '西楚霸王，今日便以战神之名领教！'],
  'xiangyu:licunxiao':   ['世人皆言王不过项、将不过李，今日便分高下！', '西楚霸王！李某早就想领教你的神力了！'],
  'yuefei:huoqubing':    ['冠军侯封狼居胥，岳某钦佩已久，请赐教！', '岳将军精忠贯日，今日痛快比试一场！'],
  'yuefei:yangzaixing':  ['再兴，今日演武切磋，莫要留手！', '遵元帅军令！末将铁枪请帅指点！'],
  'huoqubing:liguang':   ['李老将军猿臂神射，去病特来讨教！', '冠军侯少年英才，老夫今日便与你比试一番！'],
  'xuerengui:qinqiong':  ['秦老将军大唐门神，仁贵特来领教双锏！', '白袍小将三箭定天山，秦某拭目以待！'],
  'mulan:muguiying':     ['久闻杨门穆帅枪法无双，木兰特来领教！', '花将军代父从军美名扬，今日切磋一番！'],
  'qinqiong:guanyu':     ['武圣关公之名如雷贯耳，秦某双锏请教！', '叔宝忠义双全，关某不敢轻敌，请！'],
  'xinqiji:yuefei':      ['岳武穆在天之灵，且看稼轩一剑破阵！', '辛公词剑双绝，你我同心北望，请出招！'],
  'hanxin:baiqi':        ['战神白起攻城略地，可曾见过背水奇谋？', '纸上谈兵无用，剑锋之下见真章！'],
  'qijiguang:yuefei':    ['后学戚继光，特来领教岳武穆兵法枪术！', '戚将军抗倭护民，堪称吾辈楷模，请！'],
  'changyuchun:lvbu':    ['吕布号称无双，可敢接我常十万一枪？', '好狂的明将，看我方天画戟破你湛金枪！'],
  'zhaokuangyin:yuefei': ['岳卿精忠报国，朕以盘龙棍与卿切磋！', '微臣岳飞，不敢怠慢，请太祖赐教！'],
};

const NARROW_WIN_QUOTES = {
  xiangyu:      '好个硬骨头！天下英雄，唯君可称敌手！',
  guanyu:       '阁下武艺超群，关某险些败走，请受一拜！',
  yuefei:       '将军神勇非常，岳某侥幸险胜，佩服！',
  mulan:        '好俊的功夫！阁下确是真豪杰，木兰承让！',
  lvbu:         '哼……竟能逼我至此，你有资格记住吕布之名！',
  huoqubing:    '痛快！能与阁下酣战至此，实乃生平快事！',
  baiqi:        '险些折戟于此……阁下之勇，白起铭记于心。',
  muguiying:    '差之毫厘！阁下枪剑皆精，桂英由衷敬佩！',
  qinqiong:     '好一位盖世英雄！秦某险胜半招，失敬了！',
  xinqiji:      '棋逢对手，将遇良才！当浮一大白以敬阁下！',
  hanxin:       '险些算漏一招！阁下临阵之勇，韩信甘拜下风。',
  qijiguang:    '将军悍勇难当，戚某侥幸占得先机，深感敬服！',
  licunxiao:    '好沉的力道！世间竟有人能逼平我禹王槊，痛快！',
  xuerengui:    '阁下武略惊人，薛某险些折箭于此，深感敬佩！',
  yangzaixing:  '好一场激战！阁下堪称真猛将，再兴由衷佩服！',
  changyuchun:  '哈哈！好硬的骨头，差点掀翻我常十万，服了！',
  liguang:      '阁下身法如电，老夫险些失手，佩服佩服！',
  zhaokuangyin: '好俊的武艺！朕险胜半招，阁下确乃当世英才！',
};

const NARROW_LOSE_QUOTES = {
  xiangyu:      '哈哈！只差半招，痛快！来日再分高下！',
  guanyu:       '只输一筹，关某心服口服，来日再讨教！',
  yuefei:       '将军武略过人，岳某虽败犹荣，告辞！',
  mulan:        '差之毫厘，这一战打得痛快，多谢赐教！',
  lvbu:         '嘁……算你命硬！下次定叫你接不住这一戟！',
  huoqubing:    '好快的招！这一战过瘾，改日再与你决胜！',
  baiqi:        '胜负一线之间……你确实配做我的对手。',
  muguiying:    '好险的一战！将军枪法精妙，桂英佩服！',
  qinqiong:     '棋逢对手，输这半招秦某无怨无悔！',
  xinqiji:      '虽败犹欢！得遇此等劲敌，不虚此行！',
  hanxin:       '妙极，竟破了我最后一着，佩服佩服！',
  qijiguang:    '将军勇谋兼备，戚某甘拜下风，日后再战！',
  licunxiao:    '只差一线！你这身本事，李某记下了！',
  xuerengui:    '差之毫厘，阁下箭戟皆难挡，薛某心服！',
  yangzaixing:  '虽败犹荣！这一战打得浑身豪气激荡！',
  changyuchun:  '痛快！就差半枪，下回定叫你好看！',
  liguang:      '只输半招，阁下确有飞将之风，佩服！',
  zhaokuangyin: '好身手！输这半招朕心服口服，来日再战！',
  soldier:      '咳……末将拼尽全力，终究难挡将军神威！',
};

// >70% HP 碾压大胜：胜方冷哼霸气 + 败方叹服承认强大
const CRUSH_WIN_QUOTES = {
  xiangyu:      '哼，不堪一击！世间竟无一人可接孤三戟？',
  guanyu:       '哼，酒尚温热，尔等已然伏诛，何足道哉！',
  yuefei:       '哼，阵脚未稳便敢迎战，回去再练十年吧！',
  mulan:        '哼，连我的剑影都跟不上，也敢轻言沙场？',
  lvbu:         '哼！插标卖首之辈，也配见我方天画戟？',
  huoqubing:    '哼，太慢了！大漠铁骑踏过，岂容你喘息！',
  baiqi:        '哼，破绽百出，这般实力也敢直面武安君？',
  muguiying:    '哼，连天门阵的边都摸不着，未免太弱了些。',
  qinqiong:     '哼，双锏尚未发力，阁下便已落败，可惜。',
  xinqiji:      '哼，醉中挥剑亦能破阵，尔等气数尽矣！',
  hanxin:       '哼，胜负早在我弹指算中，何必徒劳挣扎。',
  qijiguang:    '哼，阵法严明如铁壁，尔等岂能撼动分毫！',
  licunxiao:    '哼，禹王槊尚未尽兴，尔等便已溃败？',
  xuerengui:    '哼，一箭未尽便分胜负，何须再动三箭！',
  yangzaixing:  '哼，连我三枪都接不住，也敢拦路？',
  changyuchun:  '哼，我常十万冲阵，尔等如土鸡瓦狗耳！',
  liguang:      '哼，百步之外便已锁定胜局，太慢了！',
  zhaokuangyin: '哼，盘龙棍尚未使出三成力，胜负已定！',
};

const CRUSH_LOSE_QUOTES = {
  xiangyu:      '可恨……竟有如此神力，今日是我大意了！',
  guanyu:       '强得惊人……关某今日技不如人，佩服！',
  yuefei:       '将军威势如山，岳某望尘莫及，心服口服。',
  mulan:        '好可怕的压迫感……阁下果然名不虚传！',
  lvbu:         '竟能压制于我？！好……你这身本事我认了！',
  huoqubing:    '好狠的招式！你确实比我想象的强上太多！',
  baiqi:        '竟被彻底看穿……你之强悍，世所罕见。',
  muguiying:    '滴水不漏……将军武艺高绝，桂英甘拜下风！',
  qinqiong:     '好沉的力道！阁下神威盖世，秦某折服！',
  xinqiji:      '好个绝世猛将，稼轩今日算是领教了！',
  hanxin:       '竟以绝对实力碾破奇阵……阁下实在强大！',
  qijiguang:    '名不虚传！这般身手，戚某输得心服口服。',
  licunxiao:    '竟然如此强横……你这身神力，我认栽了！',
  xuerengui:    '好惊人的压制力……薛某今日输得心服口服！',
  yangzaixing:  '好强……连我都冲不开你的防线，佩服！',
  changyuchun:  '竟然比我还猛？！今日算我常某看走眼了！',
  liguang:      '箭锋竟被尽数压制……阁下实力深不可测！',
  zhaokuangyin: '好生了得！天下竟有如此盖世猛将，佩服！',
  soldier:      '将军神威盖世……末将完全不是对手！',
};

// 15%~70% HP 战胜：胜方称赞不错的对手 + 败方回应约定再战
const NORMAL_WIN_QUOTES = {
  xiangyu:      '有点意思，你算是个不错的对手！',
  guanyu:       '阁下武艺扎实，确是难得的好对手！',
  yuefei:       '好枪法！能与将军交锋，岳某受益良多。',
  mulan:        '打得很畅快，你确实是个可敬的对手！',
  lvbu:         '还算有点本事，勉强够格陪我热身。',
  huoqubing:    '不错的身手！刚才那几招差点伤到我！',
  baiqi:        '能撑过我这么多招，你已胜过世间九成武将。',
  muguiying:    '招式凌厉，阁下确是个不可小觑的对手！',
  qinqiong:     '好功夫！与阁下切磋一场，甚是痛快！',
  xinqiji:      '痛快！阁下武艺不凡，不愧沙场名将！',
  hanxin:       '进退有度，阁下是个颇为棘手的好对手。',
  qijiguang:    '进退合度，阁下确有大将之风，承让了！',
  licunxiao:    '不错！能接我这么多槊，你算是个好对手！',
  xuerengui:    '阁下攻守兼备，确是一位难得的劲敌！',
  yangzaixing:  '痛快！阁下枪剑扎实，打得十分过瘾！',
  changyuchun:  '好本事！能挡住我几轮冲锋，算条汉子！',
  liguang:      '身手敏捷，阁下确是不可多得的对手！',
  zhaokuangyin: '武艺精湛，阁下确有大将风范，承让了！',
};

const NORMAL_LOSE_QUOTES = {
  xiangyu:      '哈哈，好本事！等孤调息片刻，再战三百回合！',
  guanyu:       '阁下刀法更胜一筹，关某记下了，来日再会！',
  yuefei:       '承教了！今日输得明白，改日定当再讨教！',
  mulan:        '你也很厉害！下次交手，我可不会再让了！',
  lvbu:         '算你赢这一阵！下次见面，定要讨回来！',
  huoqubing:    '好！你这招我记住了，下回定能破你！',
  baiqi:        '不错的交锋……下一次，不会再给你机会。',
  muguiying:    '将军果然好本领，待我精进枪法，再来领教！',
  qinqiong:     '阁下高招，秦某受教了，后会有期！',
  xinqiji:      '好一场酣战！改日温酒备剑，与君再续前缘！',
  hanxin:       '精彩！这一局算你占先，来日再弈一盘！',
  qijiguang:    '多谢赐教！将军实力不凡，戚某记在心里了！',
  licunxiao:    '哈哈，好招式！改日再来领教你的高招！',
  xuerengui:    '受教了！阁下武艺出众，他日定当再战！',
  yangzaixing:  '好一场激战！今日输得痛快，来日再分胜负！',
  changyuchun:  '不错！这一阵算你赢，下次看我再破你阵！',
  liguang:      '阁下功夫了得，老夫记下了，后会有期！',
  zhaokuangyin: '精彩对决！今日切磋甚欢，来日再续！',
  soldier:      '多谢将军手下留情，末将这就退下复命！',
};

function getIntroDialogue(p1Id, p2Id) {
  const k1 = `${p1Id}:${p2Id}`;
  const k2 = `${p2Id}:${p1Id}`;
  if (RIVAL_DIALOGUES[k1]) return [RIVAL_DIALOGUES[k1][0], RIVAL_DIALOGUES[k1][1]];
  if (RIVAL_DIALOGUES[k2]) return [RIVAL_DIALOGUES[k2][1], RIVAL_DIALOGUES[k2][0]];
  const q1 = INTRO_QUOTES[p1Id] || INTRO_QUOTES.guanyu;
  const q2 = INTRO_QUOTES[p2Id] || INTRO_QUOTES.soldier;
  return [q1.open, q2.reply];
}

function getNarrowWinQuote(winnerId) {
  return NARROW_WIN_QUOTES[winnerId] || '棋逢对手，险胜半招，阁下令人敬佩！';
}

function getEndDialogue(tierId, winnerId, loserId) {
  if (tierId === 'crush') {
    return [
      CRUSH_WIN_QUOTES[winnerId] || '哼，不堪一击，这便分出胜负了。',
      CRUSH_LOSE_QUOTES[loserId] || '好强的实力……今日输得心服口服！',
    ];
  }
  if (tierId === 'narrow') {
    return [
      NARROW_WIN_QUOTES[winnerId] || '棋逢对手，险胜半招，阁下令人敬佩！',
      NARROW_LOSE_QUOTES[loserId] || '只差半招，痛快！来日再分高下！',
    ];
  }
  return [
    NORMAL_WIN_QUOTES[winnerId] || '不错的身手，你确是个可敬的对手！',
    NORMAL_LOSE_QUOTES[loserId] || '阁下武艺高强，今日受教了，来日再战！',
  ];
}





module.exports = { GENERALS, SYNERGY_TYPES, GENERAL_MAP, GENERAL_SKINS, SKIN_TIERS, WEAPON_SKINS, getSkinInfo, getWeaponSkinInfo, applyGeneralSkin, applyWeaponSkin, ARCHETYPES, GENERAL_STAGE_AFFINITY, getStageAffinity, applyStageAffinity, GENERAL_DYNASTY, isSameDynasty, GENERAL_WEATHER_AFFINITY, getWeatherAffinity, getCounterRelation, INTRO_QUOTES, NARROW_WIN_QUOTES, NARROW_LOSE_QUOTES, CRUSH_WIN_QUOTES, CRUSH_LOSE_QUOTES, NORMAL_WIN_QUOTES, NORMAL_LOSE_QUOTES, getIntroDialogue, getNarrowWinQuote, getEndDialogue };
