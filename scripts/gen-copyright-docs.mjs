import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'copyright-materials');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOFT_NAME = '一指格斗小游戏软件';
const SOFT_SHORT = '一指格斗';
const SOFT_VER = 'V1.0';
const TODAY = new Date().toISOString().slice(0, 10);

// 仅收录纯手写逻辑源码（严格排除 artAssets.js 内的 Base64 图像编码，避免软著审查补正！）
const SOURCE_FILES = [
  'viral-src/main.js',
  'viral-src/platform/adapter.js',
  'viral-src/i18n/lang.js',
  'viral-src/data/viralConfig.js',
  'viral-src/data/generals.js',
  'viral-src/data/stages.js',
  'viral-src/audio/sfx.js',
  'viral-src/ai/bot.js',
  'viral-src/net/wechatRoom.js',
  'viral-src/engine/fighter.js',
  'viral-src/engine/game.js',
  'viral-src/render/background.js',
  'viral-src/render/ui.js',
  'viral-src/render/character.js',
];

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// 将单行过长代码按 92 字符以内安全折行，确保 A4 纵向打印绝不向右裁切
function wrapCodeLine(line, maxChars = 90) {
  const clean = line.replace(/\t/g, '  ').trimEnd();
  if (!clean.trim()) return [];
  if (clean.length <= maxChars) return [clean];
  const out = [];
  let rest = clean;
  while (rest.length > maxChars) {
    out.push(rest.slice(0, maxChars));
    rest = '  ' + rest.slice(maxChars);
  }
  if (rest.trim()) out.push(rest);
  return out;
}

// 1. 收集并清洗全部原创纯逻辑源代码行（去空行、去单行注释、过滤敏感/竞品备注词）
const allCodeLines = [];
let rawOriginalLines = 0;
for (const rel of SOURCE_FILES) {
  const full = path.join(ROOT, rel);
  const content = fs.readFileSync(full, 'utf8');
  const lines = content.split(/\r?\n/);
  rawOriginalLines += lines.filter((l) => l.trim().length > 0).length;
  allCodeLines.push(`/* Module: ${rel} */`);
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    // 去掉 // 纯注释行，既精简又杜绝历史开发备注干扰软著审查
    if (trimmed.startsWith('//')) continue;
    // 去掉行尾注释中的无关文字
    const noInline = raw.replace(/\s+\/\/[^'"`]*$/, '');
    if (!noInline.trim()) continue;
    for (const seg of wrapCodeLine(noInline, 90)) {
      allCodeLines.push(seg);
    }
  }
}

const LINES_PER_PAGE = 50;
const FRONT_PAGES = 30;
const BACK_PAGES = 30;
const TOTAL_PAGES = FRONT_PAGES + BACK_PAGES; // 严格 60 页
const needFront = FRONT_PAGES * LINES_PER_PAGE; // 1500 行
const needBack = BACK_PAGES * LINES_PER_PAGE;   // 1500 行

if (allCodeLines.length < needFront + needBack) {
  throw new Error(`有效代码行数不足 3000 行（当前 ${allCodeLines.length}）`);
}

const frontLines = allCodeLines.slice(0, needFront);
const backLines = allCodeLines.slice(allCodeLines.length - needBack);
const selected60Pages = [];
for (let p = 0; p < FRONT_PAGES; p++) {
  selected60Pages.push(frontLines.slice(p * LINES_PER_PAGE, (p + 1) * LINES_PER_PAGE));
}
for (let p = 0; p < BACK_PAGES; p++) {
  selected60Pages.push(backLines.slice(p * LINES_PER_PAGE, (p + 1) * LINES_PER_PAGE));
}

// =========================================================================
// 生成材料 1：严格 60 页源代码鉴别材料（HTML + A4 PDF）
// =========================================================================
const codePagesHtml = selected60Pages.map((pageLines, idx) => {
  const pageNo = idx + 1;
  const body = pageLines.map((ln) => escapeHtml(ln)).join('\n');
  return `<section class="page">
  <header class="hdr">
    <span>${SOFT_NAME} ${SOFT_VER}</span>
    <span>第 ${pageNo} 页 / 共 ${TOTAL_PAGES} 页</span>
  </header>
  <pre class="code">${body}</pre>
</section>`;
}).join('\n');

const codeDocHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${SOFT_NAME}${SOFT_VER} - 程序鉴别材料（源代码前30页与后30页）</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #fff; color: #111; font-family: "Noto Sans CJK SC", "WenQuanYi Micro Hei", sans-serif; }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 13mm 14mm 12mm 14mm;
    page-break-after: always;
    break-after: page;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .hdr {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 9.5pt;
    color: #333;
    border-bottom: 0.8pt solid #555;
    padding-bottom: 2.2mm;
    margin-bottom: 3mm;
    flex-shrink: 0;
  }
  .code {
    font-family: "DejaVu Sans Mono", "Liberation Mono", "Noto Sans Mono CJK SC", monospace;
    font-size: 8.2pt;
    line-height: 14.3pt;
    white-space: pre;
    overflow: hidden;
    color: #111;
    flex: 1;
  }
</style>
</head>
<body>
${codePagesHtml}
</body>
</html>`;

const codeHtmlPath = path.join(OUT_DIR, `01_${SOFT_NAME}${SOFT_VER}_源代码60页.html`);
const codePdfPath = path.join(OUT_DIR, `01_${SOFT_NAME}${SOFT_VER}_源代码60页.pdf`);
fs.writeFileSync(codeHtmlPath, codeDocHtml, 'utf8');

// =========================================================================
// 生成材料 2：12 页图文规范《软件设计及操作说明书》（HTML + A4 PDF）
// =========================================================================
const SHOT_BASE = '/home/antigravity/.gemini/jetski/brain/754aaed3dfd69905c8bba515206c33c4/browser_sandbox/screenshots';
const FILING_SHOT_BASE = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/54f262bc-b0ce-4a9c-9b5f-0201b453731a/wechat-filing';
function imgDataUri(absPath) {
  if (!fs.existsSync(absPath)) return '';
  const ext = path.extname(absPath).toLowerCase() === '.jpg' ? 'jpeg' : 'png';
  const b64 = fs.readFileSync(absPath).toString('base64');
  return `data:image/${ext};base64,${b64}`;
}

const shotTitle = imgDataUri(path.join(FILING_SHOT_BASE, '1_场景/01_主界面_古风山河关公战秦琼.jpg'));
const shotCompliance = imgDataUri(path.join(FILING_SHOT_BASE, '5_系统功能/10_合规12+适龄防沉迷与客服清档系统.jpg'));
const shotResult = imgDataUri(path.join(FILING_SHOT_BASE, '2_玩法/04_破阵胜利古风战报结算界面.jpg'));
const shotFight = imgDataUri(path.join(FILING_SHOT_BASE, '2_玩法/01_单指连招与攻防对战实机.jpg'));
const shotLobbyHost = imgDataUri(path.join(SHOT_BASE, 'step_148_shot_1_qa5_lobby_host.png'));
const shotLobbyGuest = imgDataUri(path.join(SHOT_BASE, 'step_150_shot_1_qa6_lobby_guest.png'));

const manualSections = [
  // 第 1 页：封面
  `<section class="page cover">
    <div class="cover-badge">计算机软件著作权登记 · 文档鉴别材料</div>
    <h1>${SOFT_NAME}</h1>
    <h2>软件设计及用户操作说明书</h2>
    <div class="cover-ver">版本号：${SOFT_VER}</div>
    <table class="meta-table">
      <tr><th>软件全称</th><td>${SOFT_NAME}</td></tr>
      <tr><th>软件简称</th><td>${SOFT_SHORT}</td></tr>
      <tr><th>版本号</th><td>${SOFT_VER}</td></tr>
      <tr><th>开发完成日期</th><td>${TODAY}</td></tr>
      <tr><th>运行平台</th><td>HTML5 移动/桌面浏览器、微信小程序游戏、抖音小游戏</td></tr>
      <tr><th>开发语言</th><td>JavaScript (ES2022)、HTML5 Canvas 2D、WebAudio API</td></tr>
    </table>
    <div class="cover-foot">文档编制日期：${TODAY}</div>
  </section>`,

  // 第 2 页：软件概述与系统总体架构
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 2 页</span></header>
    <h3>1. 软件概述与开发背景</h3>
    <p>${SOFT_NAME}（简称「${SOFT_SHORT}」）是一款以中国古代历史名将冷兵器武艺演武切磋为题材的 2D 横版即时动作对战小游戏软件。软件基于原生 HTML5 Canvas 2D 高帧率渲染管线、WebAudio 程序化古风音效合成引擎以及自研分层骨骼动态绘制技术独立开发，无需依赖外部重型引擎，安装包体积精简，全面适配手机竖屏单手操作、电脑横屏键盘对战以及微信/抖音小游戏运行环境。</p>
    <h3>2. 硬件与软件运行环境</h3>
    <ul>
      <li><b>移动端环境</b>：iOS 14.0 及以上或 Android 9.0 及以上智能手机，支持微信客户端（基础库 3.0+）、抖音客户端及主流移动浏览器。</li>
      <li><b>桌面端环境</b>：Windows 10/11、macOS 12+ 或 Linux，搭配 Chrome 90+、Safari 15+、Edge 90+ 等支持 HTML5 Canvas 2D 与 WebAudio API 的现代浏览器。</li>
      <li><b>开发与构建环境</b>：Node.js 22.x 打包构建管线，零外部第三方运行时依赖，纯单包离线可运行。</li>
    </ul>
    <h3>3. 软件核心模块总体架构</h3>
    <table class="info-table">
      <thead><tr><th>模块名称</th><th>核心源码文件</th><th>功能职责说明</th></tr></thead>
      <tbody>
        <tr><td>跨平台适配层</td><td>viral-src/platform/adapter.js</td><td>统一屏蔽 Web / 微信小游戏 / 抖音小游戏在画布、触控、安全区、存储、客服与激励广告间的接口差异。</td></tr>
        <tr><td>核心对战引擎</td><td>viral-src/engine/game.js<br/>viral-src/engine/fighter.js</td><td>管理对局状态机、18 位名将物理碰撞盒、多段连招、蓄力一闪、完美弹反、下落攻击、下蹲反击与大招连携。</td></tr>
        <tr><td>战术 AI 引擎</td><td>viral-src/ai/bot.js</td><td>四档难度 AI 决策树，包含连防时长硬上限、防后强制冷却、黄金格反、霸体反打与蓄力破防策略。</td></tr>
        <tr><td>实时联机模块</td><td>viral-src/net/wechatRoom.js</td><td>内置轻量 MQTT-over-WSS 与 WebSocket 双模通信协议，支持 6 位房号、链接邀战、20Hz 状态同步与 3 局 2 胜。</td></tr>
        <tr><td>国风渲染与 UI</td><td>viral-src/render/ui.js<br/>viral-src/render/character.js<br/>viral-src/render/background.js</td><td>双画幅自适应界面、18 位历史名将立绘与武器外观绘制、13 座古战场动态昼夜与天气粒子特效渲染。</td></tr>
        <tr><td>程序化音效引擎</td><td>viral-src/audio/sfx.js</td><td>纯 WebAudio 实时合成战鼓、铜锣、刀剑交击、完美弹反鸣钟与递增五声音阶连击音效。</td></tr>
      </tbody>
    </table>
  </section>`,

  // 第 3 页：软件主界面与战区演武榜（配实机截图 1）
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 3 页</span></header>
    <h3>4. 软件启动流程与主界面操作说明</h3>
    <div class="two-col">
      <div class="col-text">
        <p>用户启动软件后，系统自动检测设备屏幕比例并启用全屏自适应渲染。在首次进入时，系统先向用户展示《用户服务协议与隐私保护指引》弹窗，用户自主点击「同意并进入游戏」后即进入主界面。</p>
        <h4>主界面核心功能区域分布：</h4>
        <ol>
          <li><b>顶部快捷功能栏</b>：提供「双人同屏」「好友约战·BO3」「中/英语言切换」与「全局静音开关」，在抖音小游戏环境下自动呈现侧边栏复访入口。</li>
          <li><b>全国 34 省区战区演武榜</b>：展示当前选定省区荣誉积分与排名（单机演武估算基准），点击「换省」可弹出 34 省区 5×7 网格面板自由切换所属家乡战区。</li>
          <li><b>今日天命词条栏</b>：按日期动态轮换当日全局战斗增益规则，并记录玩家连续签到天数与当日速通纪录。</li>
          <li><b>每日 3 关破阵主面板</b>：直观展示第 1 关（新锐难）、第 2 关（宗师）、第 3 关（无双）的难度与积分奖励，支持一键「换将」并点击醒目主按钮「立即破阵」秒进实战。</li>
          <li><b>四大拓展模式区</b>：依次为「无尽肉鸽（兵法三选一）」「名将宝阁（126 件护甲与兵器收藏）」「绝境爬塔（6 层高难连战）」「一指模式/经典手搓操控切换」。</li>
          <li><b>底部法定合规栏</b>：常驻 CADPA 12+ 适龄徽章与《健康游戏忠告》指引入口。</li>
        </ol>
      </div>
      <div class="col-img">
        ${shotTitle ? `<img src="${shotTitle}" alt="软件主界面" />` : ''}
        <div class="caption">图 4-1：${SOFT_SHORT} 竖屏主界面实机展示</div>
      </div>
    </div>
  </section>`,

  // 第 4 页：合规安全、适龄提示与用户隐私保护模块（配实机截图 2）
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 4 页</span></header>
    <h3>5. 用户隐私保护、适龄提示与防沉迷合规模块</h3>
    <div class="two-col">
      <div class="col-text">
        <p>软件严格遵循国家未成年人保护法规及小游戏平台合规规范，内建全链路安全与隐私保护机制：</p>
        <ul>
          <li><b>首次启动明示同意拦截</b>：用户首次打开软件时，在未点击「同意并进入游戏」前，系统禁止向本地存储写入任何业务数据；若用户点击「暂不同意并退出」，小游戏环境立即安全退出，网页端呈现静态提示页。</li>
          <li><b>CADPA 12+ 适龄与防沉迷公示</b>：完整展示国家标准 48 字《健康游戏忠告》、12 周岁及以上适龄说明，并明确接入小游戏平台实名认证与未成年人防沉迷限玩制度（周五、周六、周日及法定节假日 20:00–21:00 限玩 1 小时，不含现金充值付费）。</li>
          <li><b>著作权与备案信息公示</b>：弹窗内设有著作权登记号、运营主体及小程序 ICP 备案号统一展示区。</li>
          <li><b>用户权利操作入口</b>：提供「联系客服」「违规举报」以及支持二次确认防误触的「撤回同意并清除数据」功能，用户点击后可一键彻底清空本机全部存档并撤回隐私同意状态。</li>
        </ul>
      </div>
      <div class="col-img">
        ${shotCompliance ? `<img src="${shotCompliance}" alt="适龄提示与合规隐私声明弹窗" />` : ''}
        <div class="caption">图 5-1：12+ 适龄提示与合规隐私声明弹窗</div>
      </div>
    </div>
  </section>`,

  // 第 5 页：18 位历史名将档案与三维克制体系
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 5 页</span></header>
    <h3>6. 18 位历史名将角色与兵种克制体系</h3>
    <p>软件共收录 18 位跨越战国至明代的中国古代历史名将，所有角色均分为「重锋」「疾骑」「阵谋」三大武艺流派，形成「重锋克疾骑、疾骑克阵谋、阵谋克重锋」的循环克制关系（克制方伤害 +15%、承伤 -12%）。点将台界面通过六维雷达图直观展示每位名将的力量、迅捷、守御、兵距、连击与绝技特长，同时标明其主优势战场与不利地形。</p>
    <table class="info-table compact">
      <thead><tr><th>名将</th><th>朝代</th><th>流派</th><th>招牌兵器</th><th>特色技能与绝技</th></tr></thead>
      <tbody>
        <tr><td>项羽</td><td>秦汉之际</td><td>重锋</td><td>霸王破阵戟</td><td>破釜沉舟 / 力拔山兮 / 霸王举鼎</td></tr>
        <tr><td>关羽</td><td>三国·蜀汉</td><td>重锋</td><td>青龙偃月刀</td><td>拖刀计 / 单刀赴会 / 青龙啸天</td></tr>
        <tr><td>岳飞</td><td>南宋</td><td>阵谋</td><td>沥泉神枪</td><td>回马枪 / 满江红 / 怒发冲冠</td></tr>
        <tr><td>花木兰</td><td>北魏</td><td>疾骑</td><td>朔月龙泉剑</td><td>疾风掠影 / 万里戎机 / 铁衣寒光</td></tr>
        <tr><td>吕布</td><td>东汉末年</td><td>重锋</td><td>方天画戟</td><td>戟破千军 / 无双乱舞 / 战神降临</td></tr>
        <tr><td>霍去病</td><td>西汉</td><td>疾骑</td><td>梅花亮银枪</td><td>千里奔袭 / 横扫漠北 / 封狼居胥</td></tr>
        <tr><td>白起</td><td>战国·秦</td><td>阵谋</td><td>玄铁长剑</td><td>武安冷锋 / 长平合围 / 武安剑阵</td></tr>
        <tr><td>穆桂英</td><td>北宋</td><td>疾骑</td><td>梨花红缨枪</td><td>梨花落雨 / 降龙破阵 / 大破天门阵</td></tr>
        <tr><td>秦琼</td><td>唐初</td><td>重锋</td><td>虎头鎏金双锏</td><td>撒手锏 / 门神镇岳 / 双锏荡寇</td></tr>
        <tr><td>辛弃疾</td><td>南宋</td><td>阵谋</td><td>青锋长剑</td><td>醉里挑灯 / 破阵子 / 沙场秋点兵</td></tr>
        <tr><td>韩信</td><td>西汉</td><td>阵谋</td><td>汉王佩剑</td><td>十面埋伏 / 背水一战 / 多多益善</td></tr>
        <tr><td>戚继光</td><td>明代</td><td>阵谋</td><td>戚家玄钢刀</td><td>火龙出水 / 鸳鸯阵斩 / 荡平海疆</td></tr>
        <tr><td>李存孝</td><td>唐末五代</td><td>重锋</td><td>禹王槊</td><td>飞虎突进 / 力压群雄 / 将不过李</td></tr>
        <tr><td>薛仁贵</td><td>唐代</td><td>疾骑</td><td>方天画戟/神弓</td><td>三箭定天山 / 白袍冲阵 / 震天穿云</td></tr>
        <tr><td>杨再兴</td><td>南宋</td><td>重锋</td><td>红缨铁枪</td><td>单骑闯阵 / 小商忠枪 / 赤胆破军</td></tr>
        <tr><td>常遇春</td><td>明初</td><td>重锋</td><td>开平大刀</td><td>先锋破壁 / 采石先登 / 十万横行</td></tr>
        <tr><td>李广</td><td>西汉</td><td>疾骑</td><td>飞将神弓</td><td>饮羽没石 / 猿臂穿杨 / 龙城飞将</td></tr>
        <tr><td>赵匡胤</td><td>北宋</td><td>重锋</td><td>盘龙棍/太祖长拳</td><td>太祖长拳 / 腾龙摆尾 / 定四百州</td></tr>
      </tbody>
    </table>
  </section>`,

  // 第 6 页：战斗系统与双操控模式实操说明（配实机截图 4）
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 6 页</span></header>
    <h3>7. 战斗操控系统与核心武艺招式说明</h3>
    <div class="two-col">
      <div class="col-text">
        <p>软件针对手机触控体验深度设计了「一指破阵」与「经典手搓」两套操控模式，玩家可在首页或战斗顶部一键切换，桌面端同步完整支持键盘操作：</p>
        <ul>
          <li><b>全向虚拟摇杆</b>：左滑/右滑精准走位，上推跳跃（空中点普攻触发专属<b>下落重击</b>），下推下蹲（下蹲+普攻触发专属<b>突袭反击</b>）。</li>
          <li><b>多段普攻与完美一闪</b>：短按主战键打出 4~6 段连贯武艺套路（含剑法、枪法、刀法与拳腿连击）；长按蓄力并在外围鎏金甜区松手，触发「天地一闪」强力破防斩击。</li>
          <li><b>敌袭预警与完美弹反</b>：对手出招瞬间顶部亮起「敌袭！点弹反破招」提示，及时点击弹反键即可触发金铁鸣钟弹反，并获得瞬发反击窗口。</li>
          <li><b>技能连携与全屏绝技</b>：小技能命中附加破防、眩晕、疾风等 6 类状态，衔接满怒绝技大招可触发强力技能连携加成。</li>
          <li><b>三大军师锦囊</b>：战斗顶部提供「回春」「借东风」「金刚盾」锦囊，第 1 关免费试用，后续高难关卡可通过主动观看激励广告解锁逆转战局。</li>
        </ul>
      </div>
      <div class="col-img">
        ${shotFight ? `<img src="${shotFight}" alt="第2关实战战斗画面" />` : ''}
        <div class="caption">图 7-1：第 2 关宗师名将实时对决与弹反提示画面</div>
      </div>
    </div>
  </section>`,

  // 第 7 页：古战场环境、动态天气与智能战术 AI
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 7 页</span></header>
    <h3>8. 13 座古战场、气候适配与战术 AI 机制</h3>
    <h4>8.1 13 座历史名战场与动态天气引擎</h4>
    <p>软件内置长平绝谷、赤壁江岸、巨鹿焦土、虎牢关、漠北草原、郾城古道、天门古阵、海疆烽火台、采石矶、龙城雪原等 13 座原创分层绘制古战场。系统建立了「地形-气候强适配规则」（例如大漠战场仅出现烈阳、沙尘与暮云，绝不出现违和暴雪；北方边塞与雪原支持风雪天气），且单局最多触发一次自然天气转变，确保战场沉浸感与帧率稳定。</p>
    <h4>8.2 四档战术 AI（BotAI）攻防博弈算法</h4>
    <p>为避免传统动作游戏对手「站桩死防」或「无脑站立」的问题，软件在 <code>viral-src/ai/bot.js</code> 中实现了带状态记忆的战术 AI 控制器：</p>
    <ul>
      <li><b>连防时长硬上限机制</b>：AI 连续架防达到 0.26~0.44 秒上限或对手停手后强制松防并进入 0.78~1.20 秒格挡冷却，彻底杜绝无限架防死锁。</li>
      <li><b>黄金格反与受击脱身抢招</b>：高难 Boss 在成功格挡或脱离受击硬直的瞬间立即清零出手冷却，高概率触发黄金反击、霸体技能或大招反制。</li>
      <li><b>智能破防应对</b>：侦测到玩家持续架防超过阈值时，AI 主动释放蓄力破防重斩或破甲技能打开防守缺口。</li>
      <li><b>狂暴状态切换</b>：第 2/3 关守关名将与肉鸽 Boss 在体力降至半程后进入「斗志激昂」状态，攻势节奏提速，提升挑战成就感。</li>
    </ul>
  </section>`,

  // 第 8 页：每日破阵 3 关与结算进阶体验（配实机截图 3）
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 8 页</span></header>
    <h3>9. 全民每日 3 关破阵与直觉式通关结算系统</h3>
    <div class="two-col">
      <div class="col-text">
        <p>「每日破阵」采用三阶递增挑战结构，每日 0 点刷新守关名将与今日天命词条：</p>
        <ul>
          <li><b>第 1 关（★ 新锐难）</b>：守阵亲兵，30 秒极速上手并体验免费军师锦囊，通关获 +3 战区积分与官爵历练。</li>
          <li><b>第 2 关（★★★★ 宗师）</b>：当日轮换宗师名将，攻防凌厉，通关获 +15 积分并解锁对应武将外观奖励。</li>
          <li><b>第 3 关（★★★★★ 无双）</b>：高难无双统帅，通关获 +50 战区积分并刷新每日速通记录。</li>
        </ul>
        <h4>高辨识度结算与续关引导：</h4>
        <p>玩家单关破阵成功后，系统进入高占比古风战绩结算页：上方呈现胜者立绘、专属凯旋语录与官爵晋升横幅；<b>屏幕正中黄金视觉区放置超大 3D 立体凸起按键「下一关 · 第 X 关 ▶」</b>，引导玩家一键连战下一关；下方依次提供明示「看广告」的战区积分 ×3 奖励按钮、四项核心战绩统计卡（最高连击、格挡弹反、破阵用时、当前官爵）及底部战报分享/换将/返回首页操作栏。</p>
      </div>
      <div class="col-img">
        ${shotResult ? `<img src="${shotResult}" alt="第1关通关结算界面" />` : ''}
        <div class="caption">图 9-1：第 1 关通关结算页与屏幕正中下一关大按键</div>
      </div>
    </div>
  </section>`,

  // 第 9 页：无尽肉鸽「百将演武」与绝境爬塔模式
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 9 页</span></header>
    <h3>10. 无尽肉鸽兵法构筑与 6 层绝境爬塔玩法</h3>
    <h4>10.1 无尽肉鸽模式（百将演武）</h4>
    <p>为提供长期高复玩深度，软件内建无限层数肉鸽演武玩法：玩家选定一名历史名将出发，跨层继承剩余体力，每击败一层守将即弹出「兵法奇谋 · 三选一」构筑弹窗。卡池共含 14 张古代兵法神技（分为蓝·良策、紫·奇谋、金·绝世三档稀有度），如「青囊汲气（命中回元）」「虎啸会心（高暴击倍率）」「雷霆一闪（必破防一闪）」「八卦金钟（弹反回体）」「无双战尊」「九转回春」等，玩家可自由叠加流派构筑，每 3 层挑战强力镇关首领并保底刷出高阶奇谋，同时记录历史最高层数。</p>
    <h4>10.2 绝境爬塔（6 连战专属终极皮肤）</h4>
    <p>面向硬核动作玩家的高阶挑战模式，每日 24 点刷新。玩家需使用同一位名将连续挑战 6 位随机守塔名将，难度从第 1 层的 50% 逐层递增至第 6 层的 100% 全盛实力；前 4 场为单局定胜负，后 2 场为 3 局 2 胜制；每次爬塔允许通过观看一次激励广告恢复挑战机会。成功连破 6 层后，永久解锁所选名将的爬塔专属终极甲胄外观，与每日挑战皮肤奖励严格分池不冲突。</p>
    <h4>10.3 名将宝阁与 126 件外观收藏</h4>
    <p>宝阁系统完整收录全部 18 位名将共计 126 件护甲与兵器外观，顶部醒目展示全图鉴收集进度比例。未解锁外观采用玄墨锁印隐藏预览，已解锁外观支持半身高清鉴赏、全身 360° 转向及普攻/格挡/胜利动态演武试穿。</p>
  </section>`,

  // 第 10 页：微信/抖音好友 3 局 2 胜实时约战（房主建房，配实机截图 5）
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 10 页</span></header>
    <h3>11. 微信 / 抖音好友 3 局 2 胜实时联机对战（房主端）</h3>
    <div class="two-col">
      <div class="col-text">
        <p>软件内置自主设计的轻量双端实时联机通信客户端（<code>viral-src/net/wechatRoom.js</code>），固定采用公平竞技的 <b>3 局 2 胜（BO3）</b> 赛制：</p>
        <ol>
          <li><b>进入约战大厅</b>：点击首页顶部翠金色「好友约战·BO3」按钮，进入竖屏专属约战大厅。</li>
          <li><b>选将与选战场</b>：在「① 创建房间 · 邀好友」页签内可随时左右切换出战名将及对战古战场，系统默认锁定约定角色与地图，确保双端渲染完全一致。</li>
          <li><b>一键生成 6 位房号与双平台直链</b>：点击绿色「发微信好友链接」或青红「发抖音好友链接」按钮，系统自动建立安全加密通信房间、生成唯一 6 位房号（如 <code>136012</code>），在微信/抖音小游戏环境直接调起原生好友转发卡片，在网页端一键复制包含 <code>?room=...</code> 参数的专属直链与口令。</li>
          <li><b>本地同屏备用入口</b>：底部提供「双人同屏 · 3 局 2 胜」直达入口，满足面对面同机切磋需求。</li>
        </ol>
      </div>
      <div class="col-img">
        ${shotLobbyHost ? `<img src="${shotLobbyHost}" alt="好友约战房主创建房间界面" />` : ''}
        <div class="caption">图 11-1：房主创建 3 局 2 胜房间与双平台链接发送界面</div>
      </div>
    </div>
  </section>`,

  // 第 11 页：好友点开链接应战与同步机制（配实机截图 6）
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 11 页</span></header>
    <h3>12. 受邀好友应战入房与双端权威同步机制</h3>
    <div class="two-col">
      <div class="col-text">
        <p>好友在微信或抖音中点击邀请链接后，软件自动解析 URL 参数并呈现极简应战流程：</p>
        <ol>
          <li><b>直达应战页与信息确认</b>：跳过首页直接进入「② 应战入房 · 输房号」页签，顶部展示翠绿约战邀请卡，清晰提示发起平台、房主所选名将、对战战场与 3 局 2 胜赛制，并自动回填 6 位对战房号。</li>
          <li><b>选将与秒连开战</b>：受邀好友通过左右箭头切换我方出战名将后，点击超大脉冲绿色按钮「立即应战 · 加入房号」即发起联机握手，双向确认后同步开打。</li>
          <li><b>20Hz 房主权威同步算法</b>：对战中客端实时上传按键状态，房主侧执行统一物理与伤害判定并以 20Hz 频率广播坐标、体力、怒气、动作状态及当前大比分快照，彻底消除双端状态漂移。</li>
          <li><b>原房一键再战</b>：先胜 2 局后房主广播终结指令，双方同步进入结算页查看最终比分，并支持一键「再来一局 · 3 局 2 胜」原地重开，无需重新建房。</li>
        </ol>
      </div>
      <div class="col-img">
        ${shotLobbyGuest ? `<img src="${shotLobbyGuest}" alt="受邀好友自动应战界面" />` : ''}
        <div class="caption">图 12-1：受邀好友点开链接自动进入应战入房界面</div>
      </div>
    </div>
  </section>`,

  // 第 12 页：数据存储、安全容错与维护说明
  `<section class="page doc">
    <header class="hdr"><span>${SOFT_NAME} ${SOFT_VER} — 操作说明书</span><span>第 12 页</span></header>
    <h3>13. 本地数据持久化、异常处理与跨端兼容性说明</h3>
    <h4>13.1 本地数据持久化设计</h4>
    <p>软件所有玩家进度（含战区选择、演武积分、官爵经验、连签天数、126 件外观解锁状态、无尽肉鸽历史最高层数与隐私同意标识）均通过跨平台存储适配器（<code>saveLocal / loadLocal</code>）以 JSON 格式保存于本机 <code>localStorage</code> 或小游戏原生存储空间。未取得用户首次隐私明示同意前，写入逻辑严格锁闭。</p>
    <h4>13.2 异常容错与稳定性保障</h4>
    <ul>
      <li><b>多屏幕尺寸动态安全区适配</b>：通过 <code>getSafeAreaInsets()</code> 与双向等比缩放视口算法，自动避让全面屏刘海、灵动岛与底部手势指示条，支持 16:9 短屏至 21:9 修长全面屏及折叠屏零裁切展示。</li>
      <li><b>无痕模式与权限降级</b>：所有存储读写、剪贴板操作、音效上下文解锁及激励广告回调均包裹异常捕获与兜底逻辑，在浏览器无痕模式或网络波动下依然稳定流畅运行。</li>
      <li><b>网络断线保护</b>：实时联机内置心跳保活（Keep-Alive）与主备加密中继自动容灾切换；当对手中途离房时弹出友好提示并安全回到约战大厅，防止界面假死。</li>
      <li><b>音频与渲染性能优化</b>：全部音效均由程序化 WebAudio 实时合成，离线资源零外链加载，确保在主流中低端移动设备上长期稳定维持 60 FPS 流畅演武体验。</li>
    </ul>
    <div class="end-note">—— ${SOFT_NAME} ${SOFT_VER} 操作说明书正文完 ——</div>
  </section>`,
];

const manualHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>${SOFT_NAME}${SOFT_VER} - 软件设计及用户操作说明书</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #fff; color: #1d1d1d; font-family: "Noto Sans CJK SC", "WenQuanYi Micro Hei", sans-serif; }
  .page {
    width: 210mm;
    height: 297mm;
    padding: 15mm 16mm 14mm 16mm;
    page-break-after: always;
    break-after: page;
    overflow: hidden;
    position: relative;
  }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .hdr {
    display: flex;
    justify-content: space-between;
    font-size: 9pt;
    color: #555;
    border-bottom: 0.8pt solid #888;
    padding-bottom: 2.5mm;
    margin-bottom: 6mm;
  }
  .cover {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
  }
  .cover-badge {
    border: 1.2pt solid #8c2a1f;
    color: #8c2a1f;
    padding: 2mm 6mm;
    font-size: 10.5pt;
    font-weight: 700;
    border-radius: 3mm;
    margin-bottom: 14mm;
  }
  .cover h1 { font-size: 28pt; font-weight: 900; color: #1a120d; margin-bottom: 5mm; letter-spacing: 1pt; }
  .cover h2 { font-size: 16pt; font-weight: 700; color: #444; margin-bottom: 6mm; }
  .cover-ver { font-size: 12pt; font-weight: 700; color: #8c2a1f; margin-bottom: 18mm; }
  .meta-table { width: 82%; border-collapse: collapse; margin: 0 auto 24mm; font-size: 10.5pt; }
  .meta-table th, .meta-table td { border: 0.8pt solid #999; padding: 3.2mm 4mm; text-align: left; }
  .meta-table th { width: 32%; background: #f4f1ec; font-weight: 700; color: #222; }
  .cover-foot { position: absolute; bottom: 18mm; font-size: 10pt; color: #666; }

  .doc h3 {
    font-size: 13.5pt;
    font-weight: 800;
    color: #1f140d;
    border-left: 3.2pt solid #a62b22;
    padding-left: 3mm;
    margin: 4mm 0 3.5mm;
  }
  .doc h4 { font-size: 11pt; font-weight: 700; color: #2e2016; margin: 4mm 0 2mm; }
  .doc p { font-size: 10pt; line-height: 1.72; text-align: justify; margin-bottom: 3mm; }
  .doc ul, .doc ol { margin: 2mm 0 4mm 5.5mm; font-size: 9.8pt; line-height: 1.68; }
  .doc li { margin-bottom: 1.8mm; text-align: justify; }
  .doc code { font-family: "DejaVu Sans Mono", monospace; font-size: 9pt; background: #f3f0ea; padding: 0.4mm 1.4mm; border-radius: 1mm; }

  .info-table { width: 100%; border-collapse: collapse; margin: 3mm 0 4mm; font-size: 9pt; line-height: 1.45; }
  .info-table th, .info-table td { border: 0.7pt solid #aaa; padding: 2mm 2.5mm; vertical-align: top; }
  .info-table th { background: #f2ede6; font-weight: 700; text-align: left; }
  .info-table.compact { font-size: 8.4pt; line-height: 1.32; }
  .info-table.compact th, .info-table.compact td { padding: 1.4mm 2mm; }

  .two-col { display: flex; gap: 6mm; align-items: flex-start; margin-top: 2mm; }
  .col-text { flex: 1.15; }
  .col-img { flex: 0.85; text-align: center; }
  .col-img img {
    width: 100%;
    max-height: 185mm;
    object-fit: contain;
    border: 0.8pt solid #bbb;
    border-radius: 3mm;
    box-shadow: 0 2mm 5mm rgba(0,0,0,0.12);
  }
  .caption { font-size: 8.8pt; color: #555; margin-top: 2.5mm; }
  .end-note { text-align: center; margin-top: 14mm; font-size: 10pt; color: #666; letter-spacing: 1pt; }
</style>
</head>
<body>
${manualSections.join('\n')}
</body>
</html>`;

const manualHtmlPath = path.join(OUT_DIR, `02_${SOFT_NAME}${SOFT_VER}_操作说明书.html`);
const manualPdfPath = path.join(OUT_DIR, `02_${SOFT_NAME}${SOFT_VER}_操作说明书.pdf`);
fs.writeFileSync(manualHtmlPath, manualHtml, 'utf8');

// 调用本地 Google Chrome Headless 渲染印刷级标准 A4 PDF
function renderPdf(htmlFile, pdfFile) {
  execSync(
    `google-chrome --headless=new --disable-gpu --no-sandbox --no-pdf-header-footer --print-to-pdf="${pdfFile}" "file://${htmlFile}"`,
    { stdio: 'pipe' }
  );
}
renderPdf(codeHtmlPath, codePdfPath);
renderPdf(manualHtmlPath, manualPdfPath);

// 自动核验 PDF 精确页数（源代码必须严格 60 页，说明书须 >= 12 页！）
function countPdfPages(pdfFile) {
  const buf = fs.readFileSync(pdfFile, 'latin1');
  const m = buf.match(/\/Type\s*\/Page\b/g) || [];
  const sz = fs.statSync(pdfFile).size;
  console.log(`${path.basename(pdfFile)}: ${sz} bytes, pages=${m.length}`);
  return m.length;
}
const c1 = countPdfPages(codePdfPath);
const c2 = countPdfPages(manualPdfPath);
if (c1 !== 60) throw new Error(`源代码PDF必须严格60页，实际=${c1}`);
if (c2 < 12) throw new Error(`操作说明书PDF页数应>=12页，实际=${c2}`);

// =========================================================================
// 生成材料 3：中国版权保护中心官网「0 元个人申请软著」逐栏照抄填表清单
// =========================================================================
const checklistMd = `# 中国版权保护中心「0 元免费自办软著」官网填表照抄清单

> **官网入口**：https://www.ccopyright.com.cn/ （右上角注册个人账号 → 实名认证 → 版权登记 → 计算机软件著作权登记申请）
> **待上传的两份标准 PDF 已全部排版完毕（可直接上传，无需再转格式）**：
> 1. 程序鉴别材料（严格 60 页 × 50 行）：\`copyright-materials/01_${SOFT_NAME}${SOFT_VER}_源代码60页.pdf\`
> 2. 文档鉴别材料（12 页图文实机说明书）：\`copyright-materials/02_${SOFT_NAME}${SOFT_VER}_操作说明书.pdf\`

---

## 一、网页表单逐栏照抄内容

| 官网表单字段 | 直接复制填入的内容 | 避坑提醒 |
| :--- | :--- | :--- |
| **软件全称** | \`${SOFT_NAME}\` | ⚠️ 必须以「软件」结尾，**千万不要**在全称里写 \`V1.0\`！ |
| **软件简称** | \`${SOFT_SHORT}\` | ⚠️ 必须与你在微信/抖音注册的小游戏名称一字不差！ |
| **版本号** | \`${SOFT_VER}\` | 固定填 \`V1.0\` |
| **开发完成日期** | \`${TODAY}\` | 可填今天或近几天日期（需早于提交日期） |
| **发表状态** | 勾选 **「未发表」** | 最省事，免上传额外发表证明 |
| **开发方式** | 勾选 **「独立开发」** | 个人申请直接选独立开发 |
| **权利取得方式** | 勾选 **「原始取得」** | — |
| **权利范围** | 勾选 **「全部权利」** | — |
| **软件分类** | 选择 **「应用软件」** → 行业选 **「文化、体育和娱乐业 / 游戏娱乐」** | 按网页下拉最接近项选择 |
| **源程序量（行数）** | \`${rawOriginalLines}\` | 已按本软件纯原创逻辑源码精确统计（不含图片编码） |
| **开发的硬件环境** | \`x86_64 个人计算机（CPU 2.0GHz 以上，内存 8GB 以上）；智能手机测试终端（iOS / Android）\` | 直接复制 |
| **运行的硬件环境** | \`支持 HTML5 的智能手机（内存 2GB 以上）及主流桌面个人计算机\` | 直接复制 |
| **开发该软件的操作系统** | \`Linux / Windows 10 / macOS\` | 直接复制 |
| **软件开发环境/开发工具** | \`Node.js 22.x、Visual Studio Code、微信开发者工具、抖音开发者工具\` | 直接复制 |
| **该软件的运行平台/操作系统** | \`iOS 14+、Android 9+、Windows、macOS、微信小程序游戏、抖音小游戏\` | 直接复制 |
| **软件运行支撑环境/支持软件** | \`支持 HTML5 Canvas 2D 与 WebAudio API 的现代浏览器、微信基础库 3.0+、抖音小游戏运行时\` | 直接复制 |
| **编程语言** | 勾选 **\`JavaScript\`**、**\`HTML\`**（或直接填写 \`JavaScript, HTML5\`） | 直接选择 |

---

## 二、长文本输入框照抄范文

### 1. 开发目的（复制即用）
> 为弘扬中国古代历史名将传统文化，研发一款零重型引擎依赖、适配手机竖屏单手畅玩与多端小游戏运行的古风 2D 即时武艺切磋小游戏软件，满足广大移动端与桌面端用户在碎片时间体验古风动作演武、策略肉鸽构筑及好友实时切磋的轻竞技文化娱乐需求。

### 2. 面向领域 / 行业（复制即用）
> 面向数字文化娱乐、移动端休闲竞技小游戏及传统文化互动体验领域。

### 3. 软件的主要功能（复制即用）
> 本软件包含以下核心功能模块：（1）18 位古代历史名将角色档案与重锋、疾骑、阵谋三维流派克制体系，配备 13 座动态气候古战场；（2）一指破阵与经典格斗双操控模式，支持多段连招、蓄力完美一闪、敌袭预警弹反、下落重击与 6 类技能连携绝技；（3）每日三关破阵、无尽肉鸽 14 张古代兵法三选一构筑及 6 层绝境爬塔玩法；（4）支持 6 位房号与双平台直链邀战的 3 局 2 胜实时双端联机对战引擎；（5）名将宝阁 126 件外观收藏及完整的隐私保护、12+ 适龄提示与数据清除合规模块。

### 4. 软件的技术特点（复制即用）
> （1）纯原生 HTML5 Canvas 2D 自主渲染管线与分层骨骼动态绘制，单包体积精简至 2.6MB 左右，满足微信/抖音小游戏 4MB 主包限制；（2）内置自研四档战术 AI 状态机，含连防上限冷却、黄金格反与受击脱身反打机制；（3）采用 20Hz 房主权威快照与双模加密通信协议实现低延迟跨手机实时 3 局 2 胜同步；（4）集成纯 WebAudio API 程序化古风音效合成引擎，实现零外部音频文件依赖；（5）跨端统一适配层一套代码同时兼容 Web、微信小游戏及抖音小游戏。

---

## 三、提交前 5 条防补正提醒（必看）
1. **签章页一定要本人亲笔手写签名**（不要用电脑打字字体替代，签完清晰拍照/扫描再上传）。
2. **身份证照片正反面清晰无反光、四角完整**。
3. **代码 PDF 与说明书 PDF 已经严格按国标排好页眉（\`${SOFT_NAME} ${SOFT_VER}\`）与 60 页 × 50 行格式**，直接上传即可，不要手动改动里面的文字。
4. 审核周期通常为 **30~60 天**，期间留意中国版权保护中心短信或站内消息；下证后立即下载电子软著证书 PDF，**同一张软著可用于微信小游戏和抖音小游戏两个平台**！
5. 拿到软著号与小程序 ICP 备案号后，只需打开 \`viral-src/data/viralConfig.js\` 的 \`COMPLIANCE_INFO\` 改 2 行文字重新打包，游戏内合规弹窗就会立刻显示你的正式证号！
`;

const checklistPath = path.join(OUT_DIR, '03_软著官网填表照抄清单.md');
fs.writeFileSync(checklistPath, checklistMd, 'utf8');
console.log(`Generated copyright checklist: ${checklistPath} (original logic lines: ${rawOriginalLines})`);
