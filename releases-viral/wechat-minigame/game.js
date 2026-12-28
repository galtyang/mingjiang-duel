// 微信小游戏入口文件 — 《一指格斗：名将》版本 B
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
