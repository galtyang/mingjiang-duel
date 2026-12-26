// Unified runtime adapter: works seamlessly on both Web Browser and WeChat Mini Game (wx)

export const isWeChat = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';

export function createMainCanvas() {
  if (isWeChat) {
    return wx.createCanvas();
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
  return c;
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
  return {
    width: window.innerWidth,
    height: window.innerHeight,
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
  return { left: 0, right: 0, top: 0, bottom: 0 };
}

export function bindResize(cb) {
  if (isWeChat) {
    if (typeof wx.onWindowResize === 'function') {
      wx.onWindowResize(cb);
    }
    return () => {};
  }
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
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
