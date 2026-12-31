import fs from 'node:fs';
import path from 'node:path';

const files = [
  'viral-src/platform/adapter.js',
  'viral-src/i18n/lang.js',
  'viral-src/data/viralConfig.js',
  'viral-src/data/generals.js',
  'viral-src/data/stages.js',
  'viral-src/data/artAssets.js',
  'viral-src/audio/sfx.js',
  'viral-src/engine/fighter.js',
  'viral-src/ai/bot.js',
  'viral-src/net/wechatRoom.js',
  'viral-src/engine/game.js',
  'viral-src/render/background.js',
  'viral-src/render/characterDetail.js',
  'viral-src/render/character.js',
  'viral-src/render/ui.js',
  'viral-src/main.js',
];

let js = '';
for (const f of files) {
  let code = fs.readFileSync(f, 'utf8');
  code = code.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');
  code = code.replace(/^export\s+(?=(const|let|var|function|class)\b)/gm, '');
  code = code.replace(/^\s*\/\/.*$/gm, '');
  code = code.replace(/\n{2,}/g, '\n');
  js += `\n/* ${f} */\n` + code.trim() + '\n';
}

const polyfill = `if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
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
}`;

const bundledScript = `(() => {\n${polyfill}\n${js}\nbootGame();\n})();`;
import vm from 'node:vm';
new vm.Script(bundledScript, { filename: 'mingjiang-viral-bundle.js' });

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <meta name="description" content="一指格斗 · 单指极简动作格斗（关公战秦琼、一指连招弹反、完美一闪、全国31省区战区榜、无尽肉鸽与自由单挑3局2胜）。" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="一指格斗" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="theme-color" content="#181310" />
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect x='4' y='4' width='56' height='56' rx='10' fill='%23C4261E' stroke='%23FFE484' stroke-width='4'/%3E%3Ctext x='32' y='44' font-size='34' font-family='serif' font-weight='bold' text-anchor='middle' fill='%23FFF5DF'%3E%E2%9A%94%3C/text%3E%3C/svg%3E" />
  <title>一指格斗 · 单指连招弹反版</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
    html, body { position: fixed; inset: 0; width: 100%; height: 100%; height: 100dvh; overflow: hidden; overscroll-behavior: none; background: #181310; touch-action: none; font-family: system-ui, -apple-system, sans-serif; }
    canvas { display: block; width: 100%; height: 100%; touch-action: none; }
    #mjLoader { position: fixed; inset: 0; z-index: 99; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; background: radial-gradient(circle at 50% 42%, #2B1912 0%, #140D0A 72%); color: #FFE8A6; transition: opacity 0.24s ease; padding: 24px; text-align: center; }
    #mjLoader .t { font-size: 26px; font-weight: 900; letter-spacing: 3px; text-shadow: 0 3px 0 #090608; }
    #mjLoader .bar { width: min(260px, 72vw); height: 12px; border: 2px solid #E5B95C; background: #120B08; padding: 2px; }
    #mjLoader .fill { width: 65%; height: 100%; background: linear-gradient(90deg, #D63A24, #FFD859); animation: mjPulse 1.1s ease-in-out infinite alternate; }
    #mjLoader .s { font-size: 13px; color: #D8C299; }
    @keyframes mjPulse { from { width: 28%; } to { width: 88%; } }
  </style>
</head>
<body>
  <canvas id="gameCanvas"></canvas>
  <div id="mjLoader"><div class="t">一指格斗</div><div class="bar"><div class="fill"></div></div><div class="s">正在进入古战场，请稍候…</div></div>
  <script>
${bundledScript}
  </script>
</body>
</html>
`;

for (const rel of ['dist/mingjiang-viral.html', 'docs/viral/index.html']) {
  const outPath = path.resolve(rel);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`Built ${outPath} (${Buffer.byteLength(html)} bytes) [bundle syntax OK]`);
}
