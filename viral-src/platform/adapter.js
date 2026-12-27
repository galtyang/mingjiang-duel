// Unified runtime adapter: works seamlessly on both Web Browser and WeChat Mini Game (wx)

export const isWeChat = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';

function _patchRoundRect(ctx) {
  if (!ctx || typeof ctx.roundRect === 'function') return ctx;
  ctx.roundRect = function roundRectPolyfill(x, y, w, h, radii = 0) {
    const r = Math.max(0, Math.min(Array.isArray(radii) ? (radii[0] || 0) : (Number(radii) || 0), Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.quadraticCurveTo(x + w, y, x + w, y + r);
    this.lineTo(x + w, y + h - r);
    this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    this.lineTo(x + r, y + h);
    this.quadraticCurveTo(x, y + h, x, y + h - r);
    this.lineTo(x, y + r);
    this.quadraticCurveTo(x, y, x + r, y);
    this.closePath();
    return this;
  };
  return ctx;
}

if (typeof CanvasRenderingContext2D !== 'undefined' && CanvasRenderingContext2D.prototype && typeof CanvasRenderingContext2D.prototype.roundRect !== 'function') {
  _patchRoundRect(CanvasRenderingContext2D.prototype);
}

export function createMainCanvas() {
  if (isWeChat) {
    const c = wx.createCanvas();
    try { _patchRoundRect(c.getContext('2d')); } catch (_) {}
    return c;
  }
  const existing = document.getElementById('gameCanvas');
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.id = 'gameCanvas';
  document.body.appendChild(c);
  return c;
}

export function createOffscreenCanvas(w, h) {
  let c;
  if (isWeChat) {
    c = wx.createCanvas();
  } else {
    c = document.createElement('canvas');
  }
  c.width = w;
  c.height = h;
  try { _patchRoundRect(c.getContext('2d')); } catch (_) {}
  return c;
}

let _safeProbeEl = null;
function _ensureSafeProbe() {
  if (isWeChat || typeof document === 'undefined' || !document.body) return null;
  if (_safeProbeEl && _safeProbeEl.isConnected) return _safeProbeEl;
  const el = document.createElement('div');
  el.style.cssText = [
    'position:fixed',
    'left:0',
    'top:0',
    'width:0',
    'height:0',
    'visibility:hidden',
    'pointer-events:none',
    'padding-top:env(safe-area-inset-top, 0px)',
    'padding-right:env(safe-area-inset-right, 0px)',
    'padding-bottom:env(safe-area-inset-bottom, 0px)',
    'padding-left:env(safe-area-inset-left, 0px)',
  ].join(';');
  document.body.appendChild(el);
  _safeProbeEl = el;
  return el;
}

export function getViewport() {
  if (isWeChat) {
    const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
    return {
      width: info.windowWidth,
      height: info.windowHeight,
      dpr: Math.min(info.pixelRatio || 2, 2.5),
    };
  }
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  const rawW = (vv && vv.width > 0) ? vv.width : (window.innerWidth || (docEl && docEl.clientWidth) || 390);
  const innerH = window.innerHeight || 0;
  const clientH = (docEl && docEl.clientHeight) || 0;
  const vvH = (vv && vv.height > 0) ? vv.height : 0;
  // 取最小有效可视高度，彻底避免微信/Safari 底部工具栏把最底端按键压出屏幕
  const candidates = [vvH, innerH, clientH].filter((v) => v > 120);
  const rawH = candidates.length > 0 ? Math.min(...candidates) : 760;
  return {
    width: Math.round(rawW),
    height: Math.round(rawH),
    dpr: Math.min(window.devicePixelRatio || 1, 2.5),
  };
}

export function raf(cb) {
  if (typeof requestAnimationFrame === 'function') {
    return requestAnimationFrame(cb);
  }
  return setTimeout(() => cb(Date.now()), 16);
}

export function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function isTouchDevice() {
  if (isWeChat) return true;
  if (typeof window === 'undefined') return false;
  return (
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
  );
}

export function vibrate(type = 'light') {
  try {
    if (isWeChat && typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type });
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = type === 'heavy' ? 28 : type === 'medium' ? 16 : 8;
      navigator.vibrate(ms);
    }
  } catch (_) {}
}

export function getSafeAreaInsets() {
  if (isWeChat && typeof wx.getWindowInfo === 'function') {
    const info = wx.getWindowInfo();
    const sa = info.safeArea;
    if (sa) {
      return {
        left: Math.max(0, sa.left || 0),
        right: Math.max(0, (info.windowWidth || 0) - (sa.right || info.windowWidth || 0)),
        top: Math.max(0, sa.top || 0),
        bottom: Math.max(0, (info.windowHeight || 0) - (sa.bottom || info.windowHeight || 0)),
      };
    }
  }
  try {
    const el = _ensureSafeProbe();
    if (el && typeof window !== 'undefined' && window.getComputedStyle) {
      const cs = window.getComputedStyle(el);
      return {
        top: Math.max(0, parseFloat(cs.paddingTop) || 0),
        right: Math.max(0, parseFloat(cs.paddingRight) || 0),
        bottom: Math.max(0, parseFloat(cs.paddingBottom) || 0),
        left: Math.max(0, parseFloat(cs.paddingLeft) || 0),
      };
    }
  } catch (_) {}
  return { left: 0, right: 0, top: 0, bottom: 0 };
}

export function bindResize(cb) {
  if (isWeChat) {
    if (typeof wx.onWindowResize === 'function') {
      wx.onWindowResize(cb);
    }
    return () => {};
  }
  const onOrient = () => setTimeout(cb, 80);
  window.addEventListener('resize', cb);
  window.addEventListener('orientationchange', onOrient);
  const vv = window.visualViewport;
  if (vv && typeof vv.addEventListener === 'function') {
    vv.addEventListener('resize', cb);
    vv.addEventListener('scroll', cb);
  }
  return () => {
    window.removeEventListener('resize', cb);
    window.removeEventListener('orientationchange', onOrient);
    if (vv && typeof vv.removeEventListener === 'function') {
      vv.removeEventListener('resize', cb);
      vv.removeEventListener('scroll', cb);
    }
  };
}

export function bindPointer(canvas, handlers) {
  // Normalizes multi-touch and mouse input to { id, x, y } in CSS/logical pixels
  if (isWeChat) {
    const mapTouches = (res) =>
      (res.changedTouches || []).map((t) => ({
        id: t.identifier,
        x: t.clientX ?? t.pageX ?? 0,
        y: t.clientY ?? t.pageY ?? 0,
      }));
    const onStart = (res) => handlers.onDown(mapTouches(res));
    const onMove = (res) => handlers.onMove(mapTouches(res));
    const onEnd = (res) => handlers.onUp(mapTouches(res));
    wx.onTouchStart(onStart);
    wx.onTouchMove(onMove);
    wx.onTouchEnd(onEnd);
    wx.onTouchCancel(onEnd);
    return () => {
      if (wx.offTouchStart) wx.offTouchStart(onStart);
      if (wx.offTouchMove) wx.offTouchMove(onMove);
      if (wx.offTouchEnd) wx.offTouchEnd(onEnd);
      if (wx.offTouchCancel) wx.offTouchCancel(onEnd);
    };
  }

  const getLocal = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  };

  const down = (ev) => {
    const pt = getLocal(ev);
    if (canvas.setPointerCapture && ev.pointerId != null) {
      try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
    }
    handlers.onDown([{ id: ev.pointerId ?? 0, x: pt.x, y: pt.y }]);
  };
  const move = (ev) => {
    const pt = getLocal(ev);
    handlers.onMove([{ id: ev.pointerId ?? 0, x: pt.x, y: pt.y }]);
  };
  const up = (ev) => {
    const pt = getLocal(ev);
    handlers.onUp([{ id: ev.pointerId ?? 0, x: pt.x, y: pt.y }]);
  };

  const preventDefault = (ev) => {
    if (ev.cancelable) ev.preventDefault();
  };
  canvas.addEventListener('pointerdown', down, { passive: true });
  canvas.addEventListener('pointermove', move, { passive: true });
  canvas.addEventListener('pointerup', up, { passive: true });
  canvas.addEventListener('pointercancel', up, { passive: true });
  canvas.addEventListener('touchstart', preventDefault, { passive: false });
  canvas.addEventListener('touchmove', preventDefault, { passive: false });
  canvas.addEventListener('contextmenu', preventDefault);

  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    canvas.removeEventListener('touchstart', preventDefault);
    canvas.removeEventListener('touchmove', preventDefault);
    canvas.removeEventListener('contextmenu', preventDefault);
  };
}

export function bindKeyboard(onKeyChange) {
  if (isWeChat || typeof window === 'undefined') return () => {};
  const down = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key) || ['Space'].includes(e.code)) {
      e.preventDefault();
    }
    onKeyChange(e.code, true, e);
  };
  const up = (e) => {
    onKeyChange(e.code, false, e);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}

export function createAudioEngine() {
  if (isWeChat && typeof wx.createWebAudioContext === 'function') {
    try { return wx.createWebAudioContext(); } catch (_) {}
  }
  if (typeof window !== 'undefined') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      try { return new Ctx(); } catch (_) {}
    }
  }
  return null;
}

export function saveLocal(key, val) {
  try {
    const s = JSON.stringify(val);
    if (isWeChat) wx.setStorageSync(key, s);
    else if (typeof localStorage !== 'undefined') localStorage.setItem(key, s);
  } catch (_) {}
}

export function loadLocal(key, fallback) {
  try {
    const s = isWeChat ? wx.getStorageSync(key) : (typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null);
    if (!s) return fallback;
    return JSON.parse(s);
  } catch (_) {
    return fallback;
  }
}

export function showRewardedAd(onReward, onFallbackUI) {
  if (isWeChat && typeof wx.createRewardedVideoAd === 'function') {
    try {
      // If an adUnitId is configured later, wx.createRewardedVideoAd handles native WeChat ads
      const ad = wx.createRewardedVideoAd({ adUnitId: 'adunit-mingjiang-gauntlet-revive' });
      const handleClose = (res) => {
        ad.offClose(handleClose);
        if (!res || res.isEnded) onReward();
      };
      ad.onClose(handleClose);
      ad.show().catch(() => {
        ad.offClose(handleClose);
        if (onFallbackUI) onFallbackUI();
        else onReward();
      });
      return;
    } catch (_) {}
  }
  if (onFallbackUI) onFallbackUI();
  else onReward();
}
