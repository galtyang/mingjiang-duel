// 抖音小游戏入口文件 — 《一指格斗》版本 B（纯 CommonJS + 本地图片外置）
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
