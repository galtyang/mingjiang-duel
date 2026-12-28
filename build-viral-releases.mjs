import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execSync } from 'node:child_process';
import { TITLE_CLASH_DATA_URI, HERO_ART_DATA_URIS, HERO_FACE_FOCUS } from './viral-src/data/artAssets.js';

const ROOT = process.cwd();
const ARTIFACT_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/54f262bc-b0ce-4a9c-9b5f-0201b453731a';
const COVER_SRC = path.join(ARTIFACT_DIR, 'mingjiang_store_cover_1798289902669.jpg');
const ICON_SRC = path.join(ARTIFACT_DIR, 'icon_onetap_guanyu_1798438149095.jpg');

// 1. 先构建最新版本 B 单文件 HTML
execSync('node build-viral.mjs', { stdio: 'inherit' });

// 严格隔离于 releases-viral/，绝不覆盖版本 A 的 releases/ 目录！
const OUT_ROOT = path.join(ROOT, 'releases-viral');
const WX_DIR = path.join(OUT_ROOT, 'wechat-minigame');
const DY_DIR = path.join(OUT_ROOT, 'douyin-minigame');
const ITCH_DIR = path.join(OUT_ROOT, 'overseas-itch');
const CG_DIR = path.join(OUT_ROOT, 'overseas-crazygames');
const POKI_DIR = path.join(OUT_ROOT, 'overseas-poki');

fs.rmSync(OUT_ROOT, { recursive: true, force: true });
for (const d of [WX_DIR, DY_DIR, ITCH_DIR, CG_DIR, POKI_DIR]) {
  fs.mkdirSync(d, { recursive: true });
}

// =========================================================================
// 工具：将 ES Module 源码精准转换为 100% 原生 CommonJS（零 import/export，
// 彻底规避微信/抖音开发者工具跳过 >500KB 转译或 ESM 兼容异常导致的黑屏！）
// =========================================================================
function transpileEsmToCjs(src, relLabel) {
  let code = src.replace(/\r\n/g, '\n');

  // 1) import { a, b as c } from './path.js'; （支持跨行）
  code = code.replace(
    /^import\s*\{([\s\S]*?)\}\s*from\s*(['"][^'"]+['"])\s*;?/gm,
    (_m, specifiers, modPath) => {
      const cleaned = specifiers
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.replace(/\s+as\s+/g, ': '))
        .join(', ');
      return `const { ${cleaned} } = require(${modPath});`;
    }
  );

  // 2) export const|let|var|function|class NAME
  const exported = [];
  code = code.replace(
    /^export\s+(const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm,
    (_m, kw, name) => {
      exported.push(name);
      return `${kw} ${name}`;
    }
  );

  // 校验绝对不能残留顶层 import/export 语句
  if (/^\s*(import|export)\b/m.test(code)) {
    const bad = code.split('\n').find((l) => /^\s*(import|export)\b/.test(l));
    throw new Error(`ESM->CJS 转换残留未处理语句 (${relLabel}): ${bad}`);
  }

  if (exported.length > 0) {
    code += `\nmodule.exports = { ${exported.join(', ')} };\n`;
  }

  // CommonJS 语法校验
  new vm.Script(`(function(exports, require, module, __filename, __dirname) {\n${code}\n})`, {
    filename: relLabel,
  });

  return code;
}

function decodeDataUriToFile(uri, outPath) {
  const m = String(uri || '').match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!m) throw new Error(`无效图片 Data URI: ${outPath}`);
  const buf = Buffer.from(m[2], 'base64');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

// 为微信/抖音小游戏构建纯 CommonJS 源码树 + 本地外置 assets/*.jpg（消除 959KB 超限与 Base64 兼容黑屏）
function buildMiniGameSourceTree(targetRoot, platformTag) {
  const assetsDir = path.join(targetRoot, 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });

  // 解码并外置 19 张高清本地图片
  const titleRel = 'assets/title.jpg';
  decodeDataUriToFile(TITLE_CLASH_DATA_URI, path.join(targetRoot, titleRel));
  const heroRelMap = {};
  for (const [id, uri] of Object.entries(HERO_ART_DATA_URIS)) {
    const rel = `assets/hero_${id}.jpg`;
    decodeDataUriToFile(uri, path.join(targetRoot, rel));
    heroRelMap[id] = rel;
  }

  // 生成超轻量 (~2KB) 原生本地路径图片加载模块（纯 CommonJS）
  const liteArtAssetsCjs = `// Lightweight native local-file image loader for WeChat/Douyin Mini Game (zero >500KB JS bloat)
const TITLE_CLASH_DATA_URI = ${JSON.stringify(titleRel)};
const HERO_ART_DATA_URIS = ${JSON.stringify(heroRelMap, null, 2)};
const HERO_FACE_FOCUS = ${JSON.stringify(HERO_FACE_FOCUS)};

const _imgCache = {};

function _createNativeImage() {
  if (typeof tt !== 'undefined' && typeof tt.createImage === 'function') return tt.createImage();
  if (typeof wx !== 'undefined' && typeof wx.createImage === 'function') return wx.createImage();
  if (typeof Image !== 'undefined') return new Image();
  return null;
}

function _loadImage(key, relPath) {
  if (!relPath) return null;
  const cached = _imgCache[key];
  if (cached) {
    return cached._ready ? cached : null;
  }
  const img = _createNativeImage();
  if (!img) return null;
  img._ready = false;
  img.onload = function () {
    img._ready = true;
  };
  img.onerror = function (err) {
    img._ready = false;
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[artAssets] image load failed:', relPath, err);
    }
  };
  img.src = relPath;
  if (img.complete && (img.naturalWidth > 0 || img.width > 0)) {
    img._ready = true;
  }
  _imgCache[key] = img;
  return img._ready ? img : null;
}

function getTitleArtImage() {
  return _loadImage('__title__', TITLE_CLASH_DATA_URI);
}

function getHeroArtImage(id) {
  const p = HERO_ART_DATA_URIS[id];
  return p ? _loadImage('hero_' + id, p) : null;
}

function hasHeroArt(id) {
  return !!HERO_ART_DATA_URIS[id];
}

// 预加载首页主视觉与常用武将头像（原生本地文件极速零卡顿）
if (_createNativeImage()) {
  getTitleArtImage();
  Object.keys(HERO_ART_DATA_URIS).forEach(function (id) { getHeroArtImage(id); });
}

module.exports = {
  TITLE_CLASH_DATA_URI,
  HERO_ART_DATA_URIS,
  HERO_FACE_FOCUS,
  getTitleArtImage,
  getHeroArtImage,
  hasHeroArt,
};
`;

  // 递归遍历 viral-src 并全部转为纯 CommonJS（单文件全部 < 450 KB）
  const srcRoot = path.join(ROOT, 'viral-src');
  const dstRoot = path.join(targetRoot, 'viral-src');

  function walkAndConvert(curSrc, curDst) {
    fs.mkdirSync(curDst, { recursive: true });
    for (const entry of fs.readdirSync(curSrc, { withFileTypes: true })) {
      const s = path.join(curSrc, entry.name);
      const d = path.join(curDst, entry.name);
      if (entry.isDirectory()) {
        walkAndConvert(s, d);
      } else if (entry.name.endsWith('.js')) {
        const rel = path.relative(srcRoot, s).replace(/\\/g, '/');
        let outCode;
        if (rel === 'data/artAssets.js') {
          outCode = liteArtAssetsCjs;
          new vm.Script(`(function(exports, require, module){${outCode}})`, { filename: `${platformTag}/${rel}` });
        } else {
          const raw = fs.readFileSync(s, 'utf8');
          outCode = transpileEsmToCjs(raw, `${platformTag}/${rel}`);
        }
        const byteLen = Buffer.byteLength(outCode, 'utf8');
        if (byteLen >= 450 * 1024) {
          throw new Error(`${platformTag}/${rel} 体积过大 (${(byteLen / 1024).toFixed(1)} KB >= 450 KB)，将触发微信开发者工具跳过编译！`);
        }
        fs.writeFileSync(d, outCode, 'utf8');
      } else {
        fs.copyFileSync(s, d);
      }
    }
  }

  walkAndConvert(srcRoot, dstRoot);
}

const commonGameJson = JSON.stringify({
  deviceOrientation: 'portrait',
  showStatusBar: false,
  networkTimeout: {
    request: 15000,
    connectSocket: 15000,
  },
}, null, 2) + '\n';

// =========================================================================
// 2. 微信小程序游戏发布包 (wechat-minigame) — 纯 CommonJS + 本地 assets/*.jpg
// =========================================================================
const wxGameJs = `// 微信小游戏入口文件 — 《一指格斗》版本 B（纯 CommonJS，零 >500KB 大文件跳编译黑屏风险）
// 已内置正式 AppID wx4a8fe958e54603f6，在微信开发者工具中「导入项目」选择本目录即可直接预览、真机调试与上传。

function _showFatalOnCanvas(err) {
  try {
    if (typeof console !== 'undefined' && console.error) console.error('[一指格斗 启动异常]', err);
    if (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function') {
      const c = (typeof globalThis !== 'undefined' && globalThis.__mjMainCanvas) || wx.createCanvas();
      const ctx = c && c.getContext && c.getContext('2d');
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#2B0E0E';
        ctx.fillRect(0, 0, c.width || 390, c.height || 844);
        ctx.fillStyle = '#FFE49E';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText('《一指格斗》启动异常：', 20, 80);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '14px sans-serif';
        const msg = String((err && (err.stack || err.message)) || err || 'Unknown Error');
        msg.split('\\n').slice(0, 8).forEach(function (line, i) {
          ctx.fillText(line.slice(0, 64), 20, 114 + i * 22);
        });
      }
    }
  } catch (_) {}
}

try {
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rr = Math.min(Array.isArray(r) ? r[0] : r || 0, Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
      return this;
    };
  }

  if (typeof wx !== 'undefined') {
    try { wx.setKeepScreenOn && wx.setKeepScreenOn({ keepScreenOn: true }); } catch (_) {}
    try { wx.showShareMenu && wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] }); } catch (_) {}
    try {
      wx.onShareAppMessage && wx.onShareAppMessage(function () {
        return {
          title: '一指格斗 — 关公战秦琼，单指连招弹反超爽！',
          imageUrl: 'share.jpg',
        };
      });
    } catch (_) {}
  }

  const mainMod = require('./viral-src/main.js');
  mainMod.bootGame();
} catch (err) {
  _showFatalOnCanvas(err);
}
`;

const wxProjectConfig = JSON.stringify({
  description: '一指格斗 — 微信小程序游戏正式发布工程（版本B）',
  packOptions: { ignore: [{ type: 'file', value: '.DS_Store' }] },
  setting: {
    urlCheck: false,
    es6: true,
    enhance: true,
    postcss: false,
    minified: false,
    newFeature: true,
    autoAudits: false,
  },
  compileType: 'game',
  libVersion: '3.4.0',
  appid: 'wx4a8fe958e54603f6',
  projectname: 'mingjiang-viral-wechat',
  condition: {},
}, null, 2) + '\n';

fs.writeFileSync(path.join(WX_DIR, 'game.js'), wxGameJs, 'utf8');
fs.writeFileSync(path.join(WX_DIR, 'game.json'), commonGameJson, 'utf8');
fs.writeFileSync(path.join(WX_DIR, 'project.config.json'), wxProjectConfig, 'utf8');
buildMiniGameSourceTree(WX_DIR, 'wechat');
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(WX_DIR, 'share.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(WX_DIR, 'icon.jpg'));

// =========================================================================
// 3. 抖音小游戏发布包 (douyin-minigame) — 纯 CommonJS + 本地 assets/*.jpg
// =========================================================================
const dyGameJs = `// 抖音小游戏入口文件 — 《一指格斗》版本 B（纯 CommonJS + 本地图片外置）
// 在抖音开发者工具中「导入项目」选择本目录，填入你在抖音开放平台申请的正式 AppID 即可预览上传。
try {
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rr = Math.min(Array.isArray(r) ? r[0] : r || 0, Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
      return this;
    };
  }

  if (typeof tt !== 'undefined') {
    try { tt.setKeepScreenOn && tt.setKeepScreenOn({ keepScreenOn: true }); } catch (_) {}
    try { tt.showShareMenu && tt.showShareMenu({ withShareTicket: true }); } catch (_) {}
    try {
      tt.onShareAppMessage && tt.onShareAppMessage(function () {
        return {
          title: '一指格斗 — 18位历史名将单指连招格斗，来和我3局2胜！',
          imageUrl: 'share.jpg',
        };
      });
    } catch (_) {}
  }

  const mainMod = require('./viral-src/main.js');
  mainMod.bootGame();
} catch (err) {
  if (typeof console !== 'undefined' && console.error) console.error('[一指格斗 抖音启动异常]', err);
}
`;

const dyProjectConfig = JSON.stringify({
  setting: {
    urlCheck: false,
    es6: true,
    postcss: false,
    minified: false,
    newFeature: true,
  },
  appid: 'testAppId',
  projectname: 'mingjiang-viral-douyin',
  condition: {},
}, null, 2) + '\n';

fs.writeFileSync(path.join(DY_DIR, 'game.js'), dyGameJs, 'utf8');
fs.writeFileSync(path.join(DY_DIR, 'game.json'), commonGameJson, 'utf8');
fs.writeFileSync(path.join(DY_DIR, 'project.config.json'), dyProjectConfig, 'utf8');
buildMiniGameSourceTree(DY_DIR, 'douyin');
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(DY_DIR, 'share.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(DY_DIR, 'icon.jpg'));

// =========================================================================
// 4. 海外三套 HTML5 成品包 (itch.io / CrazyGames / Poki)
// =========================================================================
const baseHtml = fs.readFileSync(path.join(ROOT, 'dist/mingjiang-viral.html'), 'utf8');

function buildOverseasHtml(sdkHeadSnippet = '', sdkBootSnippet = '', replaceBoot = false) {
  let out = baseHtml
    .replace('<html lang="zh-CN">', '<html lang="en">')
    .replace(/<meta name="apple-mobile-web-app-title" content="[^"]*"\s*\/>/, '<meta name="apple-mobile-web-app-title" content="One-Tap Fighter" />')
    .replace(/%E6%AD%A6/g, '%E2%9A%94')
    .replace(/<title>[^<]*<\/title>/, '<title>One-Tap Fighter — 1v1 Martial Arts Fighter</title>')
    .replace(
      /<meta name="description" content="[^"]*"\s*\/>/,
      '<meta name="description" content="One-Tap Fighter — Fast-paced one-finger 1v1 ancient martial arts fighting game with 18 legendary generals, perfect parry & flash-slash combos, Endless Roguelite Tower, and 2P Local duels." />'
    );
  if (sdkHeadSnippet) {
    out = out.replace('</head>', `  ${sdkHeadSnippet}\n</head>`);
  }
  if (sdkBootSnippet) {
    out = out.replace('bootGame();', replaceBoot ? sdkBootSnippet : `${sdkBootSnippet}\nbootGame();`);
  }
  return out;
}

// 4A. itch.io & Cloudflare Pages（100% 离线纯净单文件，强制默认英文、跳过中国 12+ 隐私窗、激励改 Free Bonus）
const itchHead = `<script>window.__OVERSEAS_BUILD__ = true; window.__ITCH_BUILD__ = true;</script>`;
fs.writeFileSync(path.join(ITCH_DIR, 'index.html'), buildOverseasHtml(itchHead), 'utf8');

// 4B. CrazyGames SDK v3 完整正式包（含 __CRAZYGAMES_BUILD__ 标识 + 异步 await initCrazyGamesSdk() 先就绪后启动）
const cgHead = [
  `<script>window.__CRAZYGAMES_BUILD__ = true; window.__OVERSEAS_BUILD__ = true;</script>`,
  `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>`,
].join('\n  ');
const cgBoot = `(function () {
  var booted = false;
  function startOnce() {
    if (booted) return;
    booted = true;
    bootGame();
  }
  try {
    initCrazyGamesSdk({ timeoutMs: 3200 }).then(startOnce, startOnce);
  } catch (_) {
    startOnce();
  }
})();`;
fs.writeFileSync(path.join(CG_DIR, 'index.html'), buildOverseasHtml(cgHead, cgBoot, true), 'utf8');
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(CG_DIR, 'cover.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(CG_DIR, 'icon.jpg'));

// 4C. Poki SDK v2 预接入包
const pokiHead = [
  `<script>window.__OVERSEAS_BUILD__ = true;</script>`,
  `<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>`,
].join('\n  ');
const pokiBoot = `try { if (window.PokiSDK && window.PokiSDK.init) { window.PokiSDK.init().then(function(){ try { window.PokiSDK.gameLoadingFinished(); } catch(_){} }).catch(function(){}); } } catch (_) {}`;
fs.writeFileSync(path.join(POKI_DIR, 'index.html'), buildOverseasHtml(pokiHead, pokiBoot), 'utf8');
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(POKI_DIR, 'cover.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(POKI_DIR, 'icon.jpg'));

// =========================================================================
// 5. 新版海外英文商店文案 (releases-viral/STORE_COPY_EN.md)
// =========================================================================
const storeCopyEn = `# One-Tap Fighter — Global Store Copy (itch.io / CrazyGames / Poki)

## Game Title (<= 35 chars, matches in-game title screen)
One-Tap Fighter

## Short Tagline
18 Legendary Generals · One-Finger Flash-Slash 1v1 Fighter · Endless Roguelite & 2P Local!

## Full Description
Step into ink-and-gold ancient battlefields in **One-Tap Fighter**, a fast-paced 1v1 martial arts fighting game built for instant play on both desktop and mobile browsers!

### Key Highlights
- **18 Iconic Historical Generals**: Guan Yu, Xiang Yu, Yue Fei, Hua Mulan, Lu Bu, Huo Qubing, Bai Qi, Mu Guiying, Qin Qiong, Xin Qiji, Han Xin, Qi Jiguang, Li Cunxiao, Xue Rengui, Yang Zaixing, Chang Yuchun, Li Guang, and Zhao Kuangyin — each with authentic weapon styles, multi-hit martial combos, crouch-counter strikes, aerial plunge attacks, and cinematic ultimates.
- **One-Finger Flash-Slash OR Classic Controls**: Toggle anytime between effortless One-Finger combat (tap Attack for auto-closing combos, hold inside the golden sweet-spot for a guard-breaking **Perfect Flash**, tap **Parry** on red flashes to riposte) and full Classic Arcade controls.
- **Endless Roguelite Martial Tower**: Defeat scaling bosses and draft 1 of 3 ancient Art-of-War tactics after every floor — build explosive vampiric, critical, infinite-fury, or counter-parry synergies!
- **Daily 3-Stage Trial & 6-Floor Tower**: Conquer daily blessings, climb the 6-floor gauntlet, and unlock 126 collectible armor & weapon skins in the Royal Armory.
- **2P Local Versus**: Share one keyboard with a friend for instant head-to-head martial duels.

## Controls
- **Desktop Keyboard (1P)**: \`A\` / \`D\` Move · \`W\` Jump · \`C\` Crouch · \`S\` Parry / Block (Direction + \`S\` = Dodge) · \`J\` or \`Space\` Attack (Tap = Combo, Hold = Golden Flash-Slash) · \`U\` / \`K\` Skill 1 · \`I\` / \`L\` Skill 2 · \`O\` Ultimate · \`Esc\` / \`P\` Pause
- **2P Local Keyboard**: P2 uses \`←\` / \`→\` Move · \`↑\` Jump · \`↓\` Block/Dodge · Numpad \`1\` Attack · \`4\` / \`5\` Skills · \`6\` Ultimate
- **Mobile & Touch**: Virtual 360° Joystick + One-Finger 3-Button Deck (Attack / Parry-Dash / Smart Skill-Ultimate), or switch to Classic Multi-Button layout mid-battle.

## CrazyGames HTML5 SDK v3 Integration Summary
- \`SDK.init()\` awaited before boot with \`environment\` guard (\`'crazygames'\` / \`'local'\` / \`'disabled'\`).
- \`loadingStart\` / \`loadingStop\`, strict paired \`gameplayStart\` / \`gameplayStop\`, and \`happytime()\` on major victories.
- \`requestAd('midgame')\` & \`requestAd('rewarded')\` with audio-mute/pause strictly inside \`adStarted\`, graceful \`adError\` fallback, zero ad-stacking, and zero rewarded buttons inside active combat.
- \`SDK.game.settings.muteAudio\` & \`addSettingsChangeListener\` synced with game audio, plus \`SDK.data\` cloud save sync.

## Recommended Tags
\`fighting\`, \`martial-arts\`, \`roguelike\`, \`1v1\`, \`action\`, \`2d\`, \`2-player\`, \`boss-rush\`, \`mobile\`, \`sword\`
`;
fs.writeFileSync(path.join(OUT_ROOT, 'STORE_COPY_EN.md'), storeCopyEn, 'utf8');

// =========================================================================
// 6. 压缩为 5 个可直接上传的 ZIP 成品包并校验体积上限
// =========================================================================
execSync(`python3 -c "
import os, zipfile

def zip_dir(src, out_zip, limit_mb):
    with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for root, _, files in os.walk(src):
            for f in sorted(files):
                full = os.path.join(root, f)
                rel = os.path.relpath(full, src)
                zf.write(full, rel)
    sz = os.path.getsize(out_zip)
    mb = sz / (1024 * 1024)
    print(f'{out_zip}: {sz} bytes ({mb:.2f} MB) [limit {limit_mb} MB] ->', 'OK' if mb < limit_mb else 'OVER_LIMIT!')
    assert mb < limit_mb, f'{out_zip} exceeds {limit_mb} MB!'

zip_dir('releases-viral/wechat-minigame', 'releases-viral/mingjiang-viral-wechat.zip', 4.0)
zip_dir('releases-viral/douyin-minigame', 'releases-viral/mingjiang-viral-douyin.zip', 4.0)
zip_dir('releases-viral/overseas-itch', 'releases-viral/mingjiang-viral-itch.zip', 8.0)
zip_dir('releases-viral/overseas-crazygames', 'releases-viral/mingjiang-viral-crazygames.zip', 8.0)
zip_dir('releases-viral/overseas-poki', 'releases-viral/mingjiang-viral-poki.zip', 8.0)
"`, { stdio: 'inherit' });
