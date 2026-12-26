// 微信小游戏入口文件 (WeChat Mini Game entry point)
// 在微信开发者工具中直接打开本目录（compileType: "game"）即可运行与真机预览。

import { bootGame } from './src/main.js';

// Polyfill roundRect for older WeChat Base Library versions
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

// Keep screen awake & enable native WeChat Share Card during 1v1 battles
if (typeof wx !== 'undefined') {
  if (typeof wx.setKeepScreenOn === 'function') {
    try { wx.setKeepScreenOn({ keepScreenOn: true }); } catch (_) {}
  }
  if (typeof wx.showShareMenu === 'function') {
    try { wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] }); } catch (_) {}
  }
  if (typeof wx.onShareAppMessage === 'function') {
    try {
      wx.onShareAppMessage(() => ({
        title: '名将破阵 — 12位历史名将1v1对决，来一局！',
        imageUrl: 'share.jpg',
      }));
    } catch (_) {}
  }
}

bootGame();
