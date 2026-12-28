// 微信小游戏入口文件 — 《一指格斗》版本 B（纯 CommonJS，零 >500KB 大文件跳编译黑屏风险）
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
        msg.split('\n').slice(0, 8).forEach(function (line, i) {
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
