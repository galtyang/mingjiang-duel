import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const ARTIFACT_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/54f262bc-b0ce-4a9c-9b5f-0201b453731a';
const COVER_SRC = path.join(ARTIFACT_DIR, 'mingjiang_store_cover_1798289902669.jpg');
const ICON_SRC = path.join(ARTIFACT_DIR, 'mingjiang_game_icon_1798289888480.jpg');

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

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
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
// 2. 微信小程序游戏发布包 (wechat-minigame)
// =========================================================================
const wxGameJs = `// 微信小游戏入口文件 — 《一指格斗：名将》版本 B
// 在微信开发者工具中「导入项目」选择本目录并将 project.config.json 中的 appid 换为你的正式 AppID 即可真机调试与上传。
import { bootGame } from './viral-src/main.js';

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
    wx.onShareAppMessage && wx.onShareAppMessage(() => ({
      title: '一指格斗：名将 — 关公战秦琼，单指连招弹反超爽！',
      imageUrl: 'share.jpg',
    }));
  } catch (_) {}
}

bootGame();
`;

const wxProjectConfig = JSON.stringify({
  description: '一指格斗：名将 — 微信小程序游戏正式发布工程（版本B）',
  packOptions: { ignore: [{ type: 'file', value: '.DS_Store' }] },
  setting: {
    urlCheck: false,
    es6: true,
    enhance: true,
    postcss: false,
    minified: true,
    newFeature: true,
    autoAudits: false,
  },
  compileType: 'game',
  libVersion: '3.4.0',
  appid: 'touristappid',
  projectname: 'mingjiang-viral-wechat',
  condition: {},
}, null, 2) + '\n';

fs.writeFileSync(path.join(WX_DIR, 'game.js'), wxGameJs, 'utf8');
fs.writeFileSync(path.join(WX_DIR, 'game.json'), commonGameJson, 'utf8');
fs.writeFileSync(path.join(WX_DIR, 'project.config.json'), wxProjectConfig, 'utf8');
copyDir(path.join(ROOT, 'viral-src'), path.join(WX_DIR, 'viral-src'));
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(WX_DIR, 'share.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(WX_DIR, 'icon.jpg'));

// =========================================================================
// 3. 抖音小游戏发布包 (douyin-minigame)
// =========================================================================
const dyGameJs = `// 抖音小游戏入口文件 — 《一指格斗：名将》版本 B
// 在抖音开发者工具中「导入项目」选择本目录，填入你在抖音开放平台申请的正式 AppID 即可预览上传。
import { bootGame } from './viral-src/main.js';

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
    tt.onShareAppMessage && tt.onShareAppMessage(() => ({
      title: '一指格斗：名将 — 18位历史名将单指连招格斗，来和我3局2胜！',
      imageUrl: 'share.jpg',
    }));
  } catch (_) {}
}

bootGame();
`;

const dyProjectConfig = JSON.stringify({
  setting: {
    urlCheck: false,
    es6: true,
    postcss: false,
    minified: true,
    newFeature: true,
  },
  appid: 'testAppId',
  projectname: 'mingjiang-viral-douyin',
  condition: {},
}, null, 2) + '\n';

fs.writeFileSync(path.join(DY_DIR, 'game.js'), dyGameJs, 'utf8');
fs.writeFileSync(path.join(DY_DIR, 'game.json'), commonGameJson, 'utf8');
fs.writeFileSync(path.join(DY_DIR, 'project.config.json'), dyProjectConfig, 'utf8');
copyDir(path.join(ROOT, 'viral-src'), path.join(DY_DIR, 'viral-src'));
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(DY_DIR, 'share.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(DY_DIR, 'icon.jpg'));

// =========================================================================
// 4. 海外三套 HTML5 成品包 (itch.io / CrazyGames / Poki)
// =========================================================================
const baseHtml = fs.readFileSync(path.join(ROOT, 'dist/mingjiang-viral.html'), 'utf8');

function buildOverseasHtml(sdkHeadSnippet = '', sdkBootSnippet = '') {
  let out = baseHtml
    .replace('<html lang="zh-CN">', '<html lang="en">')
    .replace(/<title>[^<]*<\/title>/, '<title>One-Tap Fighter: Dynasty — 1v1 Ancient Martial Arts Game</title>')
    .replace(
      /<meta name="description" content="[^"]*"\s*\/>/,
      '<meta name="description" content="One-Tap Fighter: Dynasty — Fast-paced one-finger 1v1 ancient Chinese martial arts fighter with 18 legendary generals, perfect parry & flash-slash combos, Endless Roguelike mode, and live Best-of-3 friend duels." />'
    );
  // 默认在非中文浏览器下免去繁琐配置，且海外包首次体验直接支持隐私确认与英文标题
  if (sdkHeadSnippet) {
    out = out.replace('</head>', `  ${sdkHeadSnippet}\n</head>`);
  }
  if (sdkBootSnippet) {
    out = out.replace('bootGame();', `${sdkBootSnippet}\nbootGame();`);
  }
  return out;
}

// 4A. itch.io & Cloudflare Pages（100% 离线零外链）
fs.writeFileSync(path.join(ITCH_DIR, 'index.html'), buildOverseasHtml(), 'utf8');
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(ITCH_DIR, 'cover.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(ITCH_DIR, 'icon.jpg'));

// 4B. CrazyGames SDK v3 预接入包
const cgHead = `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>`;
const cgBoot = `try { if (window.CrazyGames && window.CrazyGames.SDK && window.CrazyGames.SDK.init) { window.CrazyGames.SDK.init().catch(function(){}); } } catch (_) {}`;
fs.writeFileSync(path.join(CG_DIR, 'index.html'), buildOverseasHtml(cgHead, cgBoot), 'utf8');
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(CG_DIR, 'cover.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(CG_DIR, 'icon.jpg'));

// 4C. Poki SDK v2 预接入包
const pokiHead = `<script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>`;
const pokiBoot = `try { if (window.PokiSDK && window.PokiSDK.init) { window.PokiSDK.init().then(function(){ try { window.PokiSDK.gameLoadingFinished(); } catch(_){} }).catch(function(){}); } } catch (_) {}`;
fs.writeFileSync(path.join(POKI_DIR, 'index.html'), buildOverseasHtml(pokiHead, pokiBoot), 'utf8');
if (fs.existsSync(COVER_SRC)) fs.copyFileSync(COVER_SRC, path.join(POKI_DIR, 'cover.jpg'));
if (fs.existsSync(ICON_SRC)) fs.copyFileSync(ICON_SRC, path.join(POKI_DIR, 'icon.jpg'));

// =========================================================================
// 5. 新版海外英文商店文案 (releases-viral/STORE_COPY_EN.md)
// =========================================================================
const storeCopyEn = `# One-Tap Fighter: Dynasty (一指格斗：名将) — Version B Global Store Copy

## Short Tagline (itch.io / CrazyGames / Poki)
18 Legendary Chinese Generals · One-Finger Flash-Slash 1v1 Fighter · Endless Roguelike & Live Best-of-3 Friend Duels!

## Full Description
Step into ink-and-gold ancient battlefields in **One-Tap Fighter: Dynasty (一指格斗：名将)**, an adrenaline-pumping 1v1 historical martial arts fighting game built for instant play on both mobile and desktop!

### Key Highlights
- **18 Iconic Historical Generals**: Guan Yu, Xiang Yu, Yue Fei, Hua Mulan, Lu Bu, Huo Qubing, Bai Qi, Mu Guiying, Qin Qiong, Xin Qiji, Han Xin, Qi Jiguang, Li Cunxiao, Xue Rengui, Yang Zaixing, Chang Yuchun, Li Guang, and Zhao Kuangyin — each with authentic weapon styles, multi-hit martial combos, crouch-counter strikes, aerial plunge attacks, and full-screen cinematic ultimates.
- **One-Finger Flash-Slash OR Classic Controls**: Seamlessly toggle between effortless One-Finger combat (hold Attack inside the golden sweet-spot to unleash a Guard-Breaking **Perfect Flash-Slash**, tap **Parry** to counter-riposte) and full Classic Arcade controls!
- **Endless Roguelike Martial Tower**: Defeat scaling historical guardians and draft 1 of 3 ancient Art-of-War blessings after every floor — build explosive vampiric, critical, infinite-rage, or counter-parry synergies!
- **Daily 3-Stage Challenge & 6-Floor Gauntlet**: Conquer escalating Master & Peerless guardians to unlock collectible armor & weapon skins across 126 royal armory cosmetics.
- **Live Best-of-3 Friend Duels**: Generate a 6-digit room link in one tap and duel friends in real time (Best of 3), or play 2P Local on the same device.

## Controls
- **Mobile Touch (One-Finger Mode)**: Virtual joystick (Move / Jump / Crouch) · Tap **Slash** (Multi-hit combo) / Hold **Slash** (Golden Flash-Slash Guard-Break) · **Parry / Dodge** · **Smart Skill / Ultimate**
- **Desktop Keyboard (P1)**: \`A\` / \`D\` Move · \`W\` Jump · \`S\` Crouch / Block · \`J\` Attack (Hold = Flash-Slash) · \`K\` Skill 1 · \`L\` Skill 2 · \`U\` Ultimate · \`Space\` Dash
- **2P Local Keyboard**: Arrow Keys + \`1\` / \`2\` / \`3\` / \`4\`

## Recommended Tags
\`fighting\`, \`martial-arts\`, \`roguelike\`, \`1v1\`, \`action\`, \`2d\`, \`html5\`, \`mobile-friendly\`, \`historical\`, \`boss-rush\`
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
