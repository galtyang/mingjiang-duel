// Unified runtime adapter: WeChat Mini Game (wx), Douyin Mini Game (tt), CrazyGames SDK v3, Poki & Web Browser

const isDouyin = typeof tt !== 'undefined' && typeof tt.createCanvas === 'function';
const isWeChat = !isDouyin && typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
const isMiniGame = isWeChat || isDouyin;
const miniApi = isDouyin ? tt : (isWeChat ? wx : null);

let _cgInitDone = false;
let _cgInitPromise = null;
let _cgEnv = 'none'; // 'crazygames' | 'local' | 'disabled' | 'none'
let _cgLoadingStarted = false;
let _cgLoadingStopped = false;
let _cgGameplayActive = false;
let _cgSettingsBound = false;
let _cgMuteAudio = false;
const _cgMuteListeners = new Set();

function isCrazyGamesBuild() {
  if (isMiniGame || typeof window === 'undefined') return false;
  return window.__CRAZYGAMES_BUILD__ === true || !!(window.CrazyGames && window.CrazyGames.SDK);
}

function isOverseasBuild() {
  if (isMiniGame || typeof window === 'undefined') return false;
  return window.__OVERSEAS_BUILD__ === true || isCrazyGamesBuild() || !!(window.PokiSDK);
}

function isItchFreeBonusBuild() {
  if (isMiniGame || typeof window === 'undefined') return false;
  return window.__ITCH_BUILD__ === true;
}

function getCrazyGamesEnv() {
  if (!isCrazyGamesBuild()) return 'none';
  if (_cgInitDone) return _cgEnv;
  try {
    const env = window.CrazyGames && window.CrazyGames.SDK && window.CrazyGames.SDK.environment;
    if (typeof env === 'string' && env) return env;
  } catch (_) {}
  return _cgEnv;
}

function isCrazyGamesSdkActive() {
  if (isMiniGame || typeof window === 'undefined') return false;
  if (!(window.CrazyGames && window.CrazyGames.SDK)) return false;
  if (!_cgInitDone) return false;
  return _cgEnv === 'crazygames' || _cgEnv === 'local';
}

function _emitPlatformMute(muted) {
  _cgMuteAudio = !!muted;
  _cgMuteListeners.forEach((cb) => {
    try { cb(_cgMuteAudio); } catch (_) {}
  });
}

function registerPlatformMuteListener(cb) {
  if (typeof cb !== 'function') return () => {};
  _cgMuteListeners.add(cb);
  if (isCrazyGamesSdkActive()) {
    try { cb(_cgMuteAudio); } catch (_) {}
  }
  return () => {
    _cgMuteListeners.delete(cb);
  };
}

function initCrazyGamesSdk(options = {}) {
  if (options && typeof options.onMuteChange === 'function') {
    _cgMuteListeners.add(options.onMuteChange);
  }
  if (_cgInitPromise) return _cgInitPromise;

  if (isMiniGame || typeof window === 'undefined' || !window.CrazyGames || !window.CrazyGames.SDK) {
    _cgInitDone = true;
    _cgEnv = 'none';
    return Promise.resolve({ active: false, env: 'none', muteAudio: false });
  }

  const sdk = window.CrazyGames.SDK;
  const timeoutMs = Math.max(400, Number(options.timeoutMs) || 3200);

  _cgInitPromise = (async () => {
    let timedOut = false;
    try {
      if (typeof sdk.init === 'function') {
        await Promise.race([
          Promise.resolve(sdk.init()),
          new Promise((resolve) => setTimeout(() => { timedOut = true; resolve(); }, timeoutMs)),
        ]);
      }
    } catch (_) {
      _cgInitDone = true;
      _cgEnv = 'disabled';
      return { active: false, env: 'disabled', muteAudio: false };
    }

    let env = 'disabled';
    try {
      const rawEnv = sdk.environment;
      if (rawEnv === 'crazygames' || rawEnv === 'local' || rawEnv === 'disabled') {
        env = rawEnv;
      } else if (!timedOut && sdk.game) {
        env = 'local';
      }
    } catch (_) {
      env = 'disabled';
    }
    if (timedOut && env !== 'crazygames' && env !== 'local') {
      env = 'disabled';
    }

    _cgEnv = env;
    _cgInitDone = true;
    const active = env === 'crazygames' || env === 'local';

    if (active && sdk.game) {
      if (!_cgLoadingStarted && typeof sdk.game.loadingStart === 'function') {
        _cgLoadingStarted = true;
        try { sdk.game.loadingStart(); } catch (_) {}
      }
      try {
        const initMuted = !!(sdk.game.settings && sdk.game.settings.muteAudio);
        _emitPlatformMute(initMuted);
      } catch (_) {}
      if (!_cgSettingsBound && typeof sdk.game.addSettingsChangeListener === 'function') {
        _cgSettingsBound = true;
        try {
          sdk.game.addSettingsChangeListener((key, value) => {
            if (key === 'muteAudio') _emitPlatformMute(!!value);
          });
        } catch (_) {}
      }
    }

    return { active, env, muteAudio: _cgMuteAudio };
  })();

  return _cgInitPromise;
}

function notifyCrazyGamesLoadingStop() {
  if (_cgLoadingStopped || !isCrazyGamesSdkActive()) return false;
  _cgLoadingStopped = true;
  try {
    const sdk = window.CrazyGames && window.CrazyGames.SDK;
    if (sdk && sdk.game && typeof sdk.game.loadingStop === 'function') {
      sdk.game.loadingStop();
      return true;
    }
  } catch (_) {}
  return false;
}

function resetPlatformRuntimeForTests() {
  _cgInitDone = false;
  _cgInitPromise = null;
  _cgEnv = 'none';
  _cgLoadingStarted = false;
  _cgLoadingStopped = false;
  _cgGameplayActive = false;
  _cgSettingsBound = false;
  _cgMuteAudio = false;
  _cgMuteListeners.clear();
}

function getPlatformKind() {
  if (isDouyin) return 'douyin';
  if (isWeChat) return 'wechat';
  if (typeof window !== 'undefined') {
    if (isCrazyGamesBuild()) return 'crazygames';
    if (window.PokiSDK) return 'poki';
  }
  return 'web';
}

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

let _mainCanvasCache = null;

function createMainCanvas() {
  if (_mainCanvasCache) return _mainCanvasCache;
  if (isMiniGame && miniApi) {
    const c = miniApi.createCanvas();
    try { _patchRoundRect(c.getContext('2d')); } catch (_) {}
    _mainCanvasCache = c;
    return c;
  }
  const existing = document.getElementById('gameCanvas');
  if (existing) {
    _mainCanvasCache = existing;
    return existing;
  }
  const c = document.createElement('canvas');
  c.id = 'gameCanvas';
  document.body.appendChild(c);
  _mainCanvasCache = c;
  return c;
}

function createOffscreenCanvas(w, h) {
  let c;
  if (isMiniGame && miniApi) {
    c = miniApi.createCanvas();
  } else {
    c = document.createElement('canvas');
  }
  c.width = Math.max(1, Math.round(w || 1));
  c.height = Math.max(1, Math.round(h || 1));
  try { _patchRoundRect(c.getContext('2d')); } catch (_) {}
  return c;
}

let _safeProbeEl = null;
function _ensureSafeProbe() {
  if (isMiniGame || typeof document === 'undefined' || !document.body) return null;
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

function getViewport() {
  if (isMiniGame && miniApi) {
    let info = null;
    try {
      info = typeof miniApi.getWindowInfo === 'function'
        ? miniApi.getWindowInfo()
        : (typeof miniApi.getSystemInfoSync === 'function' ? miniApi.getSystemInfoSync() : null);
    } catch (_) {}
    const w = (info && info.windowWidth > 60) ? info.windowWidth : 390;
    const h = (info && info.windowHeight > 60) ? info.windowHeight : 844;
    const dpr = Math.max(1, Math.min((info && info.pixelRatio) || 2, 2.5));
    return { width: Math.round(w), height: Math.round(h), dpr };
  }
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  const docEl = typeof document !== 'undefined' ? document.documentElement : null;
  const rawW = (vv && vv.width > 0) ? vv.width : (window.innerWidth || (docEl && docEl.clientWidth) || 390);
  const innerH = window.innerHeight || 0;
  const clientH = (docEl && docEl.clientHeight) || 0;
  const vvH = (vv && vv.height > 0) ? vv.height : 0;
  const candidates = [vvH, innerH, clientH].filter((v) => v > 120);
  const rawH = candidates.length > 0 ? Math.min(...candidates) : 760;
  return {
    width: Math.round(rawW),
    height: Math.round(rawH),
    dpr: Math.min(window.devicePixelRatio || 1, 2.5),
  };
}

function raf(cb) {
  if (typeof requestAnimationFrame === 'function') {
    return requestAnimationFrame(cb);
  }
  return setTimeout(() => cb(Date.now()), 16);
}

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function isTouchDevice() {
  if (isMiniGame) return true;
  if (typeof window === 'undefined') return false;
  return (
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    'ontouchstart' in window ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
  );
}

function vibrate(type = 'light') {
  try {
    if (isMiniGame && miniApi && typeof miniApi.vibrateShort === 'function') {
      miniApi.vibrateShort({ type });
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = type === 'heavy' ? 28 : type === 'medium' ? 16 : 8;
      navigator.vibrate(ms);
    }
  } catch (_) {}
}

let _safeAreaCache = null;

function invalidateSafeAreaCache() {
  _safeAreaCache = null;
}

function getSafeAreaInsets() {
  if (_safeAreaCache) return _safeAreaCache;
  if (isMiniGame && miniApi) {
    try {
      const info = typeof miniApi.getWindowInfo === 'function' ? miniApi.getWindowInfo() : miniApi.getSystemInfoSync();
      const sa = info && info.safeArea;
      if (sa) {
        _safeAreaCache = {
          left: Math.max(0, sa.left || 0),
          right: Math.max(0, (info.windowWidth || 0) - (sa.right || info.windowWidth || 0)),
          top: Math.max(0, sa.top || 0),
          bottom: Math.max(0, (info.windowHeight || 0) - (sa.bottom || info.windowHeight || 0)),
        };
        return _safeAreaCache;
      }
    } catch (_) {}
  }
  try {
    const el = _ensureSafeProbe();
    if (el && typeof window !== 'undefined' && window.getComputedStyle) {
      const cs = window.getComputedStyle(el);
      _safeAreaCache = {
        top: Math.max(0, parseFloat(cs.paddingTop) || 0),
        right: Math.max(0, parseFloat(cs.paddingRight) || 0),
        bottom: Math.max(0, parseFloat(cs.paddingBottom) || 0),
        left: Math.max(0, parseFloat(cs.paddingLeft) || 0),
      };
      return _safeAreaCache;
    }
  } catch (_) {}
  _safeAreaCache = { left: 0, right: 0, top: 0, bottom: 0 };
  return _safeAreaCache;
}

function bindResize(cb) {
  const wrapped = () => {
    invalidateSafeAreaCache();
    cb();
  };
  if (isMiniGame && miniApi) {
    if (typeof miniApi.onWindowResize === 'function') {
      miniApi.onWindowResize(wrapped);
    }
    return () => {};
  }
  const onOrient = () => setTimeout(wrapped, 80);
  window.addEventListener('resize', wrapped);
  window.addEventListener('orientationchange', onOrient);
  const vv = window.visualViewport;
  if (vv && typeof vv.addEventListener === 'function') {
    vv.addEventListener('resize', wrapped);
    vv.addEventListener('scroll', wrapped);
  }
  return () => {
    window.removeEventListener('resize', wrapped);
    window.removeEventListener('orientationchange', onOrient);
    if (vv && typeof vv.removeEventListener === 'function') {
      vv.removeEventListener('resize', wrapped);
      vv.removeEventListener('scroll', wrapped);
    }
  };
}

function bindPointer(canvas, handlers) {
  if (isMiniGame && miniApi) {
    const mapTouches = (res) =>
      (res.changedTouches || []).map((t) => ({
        id: t.identifier,
        x: t.clientX ?? t.pageX ?? 0,
        y: t.clientY ?? t.pageY ?? 0,
      }));
    const onStart = (res) => handlers.onDown(mapTouches(res));
    const onMove = (res) => handlers.onMove(mapTouches(res));
    const onEnd = (res) => handlers.onUp(mapTouches(res));
    miniApi.onTouchStart(onStart);
    miniApi.onTouchMove(onMove);
    miniApi.onTouchEnd(onEnd);
    miniApi.onTouchCancel(onEnd);
    return () => {
      if (miniApi.offTouchStart) miniApi.offTouchStart(onStart);
      if (miniApi.offTouchMove) miniApi.offTouchMove(onMove);
      if (miniApi.offTouchEnd) miniApi.offTouchEnd(onEnd);
      if (miniApi.offTouchCancel) miniApi.offTouchCancel(onEnd);
    };
  }

  const mapClientPoint = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const lw = canvas._logicalW || rect.width || 1;
    const lh = canvas._logicalH || rect.height || 1;
    return {
      x: rect.width > 0 ? ((clientX - rect.left) * lw) / rect.width : 0,
      y: rect.height > 0 ? ((clientY - rect.top) * lh) / rect.height : 0,
    };
  };

  // 支持原生多指 TouchEvent 的移动端/平板直接走原生触摸通道，避免 iOS Safari / iframe 下 PointerEvent + setPointerCapture 多指丢触
  const hasNativeTouch = typeof window !== 'undefined' && 'ontouchstart' in window;
  const mapTouchList = (list) => {
    const out = [];
    if (!list) return out;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const pt = mapClientPoint(t.clientX, t.clientY);
      out.push({ id: `t_${t.identifier}`, x: pt.x, y: pt.y });
    }
    return out;
  };

  const onTouchStart = (ev) => {
    if (ev.cancelable) ev.preventDefault();
    const pts = mapTouchList(ev.changedTouches);
    if (pts.length > 0) handlers.onDown(pts);
  };
  const onTouchMove = (ev) => {
    if (ev.cancelable) ev.preventDefault();
    const pts = mapTouchList(ev.changedTouches);
    if (pts.length > 0) handlers.onMove(pts);
  };
  const onTouchEnd = (ev) => {
    if (ev.cancelable) ev.preventDefault();
    const pts = mapTouchList(ev.changedTouches);
    if (pts.length > 0) handlers.onUp(pts);
  };

  const down = (ev) => {
    if (hasNativeTouch && ev.pointerType === 'touch') return;
    const pt = mapClientPoint(ev.clientX, ev.clientY);
    if (canvas.setPointerCapture && ev.pointerId != null) {
      try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
    }
    handlers.onDown([{ id: `p_${ev.pointerId ?? 0}`, x: pt.x, y: pt.y }]);
  };
  const move = (ev) => {
    if (hasNativeTouch && ev.pointerType === 'touch') return;
    const pt = mapClientPoint(ev.clientX, ev.clientY);
    handlers.onMove([{ id: `p_${ev.pointerId ?? 0}`, x: pt.x, y: pt.y }]);
  };
  const up = (ev) => {
    if (hasNativeTouch && ev.pointerType === 'touch') return;
    const pt = mapClientPoint(ev.clientX, ev.clientY);
    handlers.onUp([{ id: `p_${ev.pointerId ?? 0}`, x: pt.x, y: pt.y }]);
  };

  const preventDefault = (ev) => {
    if (ev.cancelable) ev.preventDefault();
  };
  canvas.addEventListener('pointerdown', down, { passive: true });
  canvas.addEventListener('pointermove', move, { passive: true });
  canvas.addEventListener('pointerup', up, { passive: true });
  canvas.addEventListener('pointercancel', up, { passive: true });
  canvas.addEventListener('touchstart', onTouchStart, { passive: false });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  canvas.addEventListener('touchend', onTouchEnd, { passive: false });
  canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });
  canvas.addEventListener('contextmenu', preventDefault);

  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    canvas.removeEventListener('touchstart', onTouchStart);
    canvas.removeEventListener('touchmove', onTouchMove);
    canvas.removeEventListener('touchend', onTouchEnd);
    canvas.removeEventListener('touchcancel', onTouchEnd);
    canvas.removeEventListener('contextmenu', preventDefault);
  };
}

function bindKeyboard(onKeyChange) {
  if (isMiniGame || typeof window === 'undefined') return () => {};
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

function createAudioEngine() {
  if (isMiniGame && miniApi && typeof miniApi.createWebAudioContext === 'function') {
    try { return miniApi.createWebAudioContext(); } catch (_) {}
  }
  if (typeof window !== 'undefined') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      try { return new Ctx(); } catch (_) {}
    }
  }
  return null;
}

function saveLocal(key, val) {
  try {
    const s = JSON.stringify(val);
    if (isMiniGame && miniApi && typeof miniApi.setStorageSync === 'function') {
      miniApi.setStorageSync(key, s);
      return;
    }
    if (isCrazyGamesSdkActive() && window.CrazyGames.SDK.data && typeof window.CrazyGames.SDK.data.setItem === 'function') {
      try { window.CrazyGames.SDK.data.setItem(key, s); } catch (_) {}
    }
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, s);
  } catch (_) {}
}

function loadLocal(key, fallback) {
  try {
    let s = null;
    if (isMiniGame && miniApi && typeof miniApi.getStorageSync === 'function') {
      s = miniApi.getStorageSync(key);
    } else {
      if (isCrazyGamesSdkActive() && window.CrazyGames.SDK.data && typeof window.CrazyGames.SDK.data.getItem === 'function') {
        try { s = window.CrazyGames.SDK.data.getItem(key); } catch (_) {}
      }
      if (!s && typeof localStorage !== 'undefined') {
        s = localStorage.getItem(key);
      }
    }
    if (!s) return fallback;
    return JSON.parse(s);
  } catch (_) {
    return fallback;
  }
}

function removeLocal(key) {
  try {
    if (isMiniGame && miniApi && typeof miniApi.removeStorageSync === 'function') {
      miniApi.removeStorageSync(key);
      return;
    }
    if (isCrazyGamesSdkActive() && window.CrazyGames.SDK.data && typeof window.CrazyGames.SDK.data.removeItem === 'function') {
      try { window.CrazyGames.SDK.data.removeItem(key); } catch (_) {}
    }
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch (_) {}
}

function clearAllPlatformStorage(keys = []) {
  const defaults = [
    'mingjiang_privacy_agreed_v1',
    'mingjiang_viral_v1',
    'mingjiang_viral_state_v1',
    'mingjiang_skins',
    'mingjiang_skins_v1',
    'mingjiang_selected_skins_v1',
    'mingjiang_weapon_skins',
    'mingjiang_weapon_skins_v1',
    'mingjiang_selected_weapons_v1',
    'mingjiang_tower',
    'mingjiang_tower_clear_date',
    'mingjiang_gauntlet_clear_date',
    'mingjiang_ws_url',
    'mingjiang_douyin_sidebar_date',
    'mingjiang_audio_pref_v1',
    ...keys,
  ];
  for (const k of defaults) removeLocal(k);
}

function copyTextUniversal(text) {
  try {
    if (isMiniGame && miniApi && typeof miniApi.setClipboardData === 'function') {
      miniApi.setClipboardData({ data: String(text || '') });
      return true;
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(String(text || '')).catch(() => {});
      return true;
    }
    if (typeof document !== 'undefined' && document.body) {
      const ta = document.createElement('textarea');
      ta.value = String(text || '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { document.execCommand('copy'); } catch (_) {}
      document.body.removeChild(ta);
      return true;
    }
  } catch (_) {}
  return false;
}

// 微信首版过审防驳回判定①：处于微信小游戏且尚未填入正式流量主 adunit-xxxx 时，自动切至「首版限免」直领，杜绝假广告倒计时驳回！
function isWeChatAuditFreeAdMode(adConfig, forceWeChat = null) {
  const inWx = forceWeChat === null ? isWeChat : !!forceWeChat;
  if (!inWx) return false;
  const unitId = String((adConfig && adConfig.wechatRewardedId) || '').trim();
  return !unitId || unitId.includes('PLACEHOLDER');
}

// 微信首版过审防驳回判定②：处于微信小游戏且尚未配置已备案自建 WSS 域名时，自动隐藏联机大厅防微信拦截网络报错！
function isWeChatOnlineAllowed(netConfig, forceWeChat = null) {
  const inWx = forceWeChat === null ? isWeChat : !!forceWeChat;
  if (!inWx) return true;
  return !!String((netConfig && netConfig.wechatRelayUrl) || '').trim();
}

// 统一激励视频广告调度：支持微信 / 抖音 / CrazyGames SDK v3 / Poki，自动触发广告期静音与暂停钩子
function showPlatformRewardedAd(adConfig, onReward, onFallbackUI, onCancel, hooks = {}) {
  const cfg = adConfig || {};
  const notifyStart = () => { try { if (hooks && hooks.onAdStart) hooks.onAdStart(); } catch (_) {} };
  const notifyEnd = () => { try { if (hooks && hooks.onAdEnd) hooks.onAdEnd(); } catch (_) {} };

  // 1. 微信小游戏原生激励视频（未填正式 adunit 时直接首版限免发奖，绝不弹出模拟假广告倒计时！）
  if (isWeChat) {
    if (isWeChatAuditFreeAdMode(cfg, true)) {
      if (onReward) onReward();
      return { ok: true, mode: 'wx_audit_free' };
    }
    if (typeof wx.createRewardedVideoAd === 'function') {
      const unitId = String(cfg.wechatRewardedId || '').trim();
      try {
        const ad = wx.createRewardedVideoAd({ adUnitId: unitId });
        const handleClose = (res) => {
          ad.offClose(handleClose);
          notifyEnd();
          if (!res || res.isEnded) onReward();
          else if (onCancel) onCancel();
        };
        ad.onClose(handleClose);
        notifyStart();
        ad.show().catch(() => {
          ad.load().then(() => ad.show()).catch(() => {
            ad.offClose(handleClose);
            notifyEnd();
            // 微信真机偶发无广告填充时温和提示，绝不伪造假广告遮罩
            if (onCancel) onCancel();
          });
        });
        return { ok: true, mode: 'wechat_ad' };
      } catch (_) { notifyEnd(); }
    }
  }

  // 2. 抖音小游戏原生激励视频
  if (isDouyin && typeof tt.createRewardedVideoAd === 'function') {
    const unitId = String(cfg.douyinRewardedId || '').trim();
    if (unitId && !unitId.includes('PLACEHOLDER')) {
      try {
        const ad = tt.createRewardedVideoAd({ adUnitId: unitId });
        const handleClose = (res) => {
          ad.offClose(handleClose);
          notifyEnd();
          if (res && res.isEnded) onReward();
          else if (onCancel) onCancel();
        };
        ad.onClose(handleClose);
        notifyStart();
        ad.show().catch(() => {
          ad.load().then(() => ad.show()).catch(() => {
            ad.offClose(handleClose);
            notifyEnd();
            if (onFallbackUI) onFallbackUI();
            else onReward();
          });
        });
        return { ok: true, mode: 'douyin_ad' };
      } catch (_) { notifyEnd(); }
    }
  }

  // 3. 海外 CrazyGames SDK v3 激励视频（严守 2026 QA 红线：仅 adStarted 才静音暂停，adError/disabled 绝不弹假广告！）
  if (isCrazyGamesBuild()) {
    if (!isCrazyGamesSdkActive() || !window.CrazyGames || !window.CrazyGames.SDK || !window.CrazyGames.SDK.ad || typeof window.CrazyGames.SDK.ad.requestAd !== 'function') {
      if (onCancel) onCancel('ad_unavailable');
      return { ok: false, mode: 'crazygames_disabled' };
    }
    let started = false;
    let settled = false;
    try {
      window.CrazyGames.SDK.ad.requestAd('rewarded', {
        adStarted: () => {
          if (settled || started) return;
          started = true;
          notifyStart();
        },
        adFinished: () => {
          if (settled) return;
          settled = true;
          if (started) notifyEnd();
          if (onReward) onReward();
        },
        adError: (err) => {
          if (settled) return;
          settled = true;
          if (started) notifyEnd();
          if (onCancel) onCancel('ad_error', err);
        },
      });
      return { ok: true, mode: 'crazygames_rewarded' };
    } catch (err) {
      if (!settled) {
        settled = true;
        if (started) notifyEnd();
        if (onCancel) onCancel('ad_exception', err);
      }
      return { ok: false, mode: 'crazygames_error' };
    }
  }

  // 4. 海外 Poki SDK 激励视频
  if (typeof window !== 'undefined' && window.PokiSDK && typeof window.PokiSDK.rewardedBreak === 'function') {
    try {
      notifyStart();
      window.PokiSDK.rewardedBreak().then((success) => {
        notifyEnd();
        if (success) onReward();
        else if (onCancel) onCancel();
      }).catch(() => {
        notifyEnd();
        if (onFallbackUI) onFallbackUI();
      });
      return { ok: true, mode: 'poki_ad' };
    } catch (_) { notifyEnd(); }
  }

  // 4.5 海外 itch.io 纯净离线版：无广告 SDK，点击激励项直接免等发奖
  if (isItchFreeBonusBuild()) {
    if (onReward) onReward();
    return { ok: true, mode: 'itch_free_bonus' };
  }

  // 5. 未配置正式广告位 ID 或网页体验模式：回退至内置 3 秒模拟激励视频弹窗
  if (onFallbackUI) onFallbackUI();
  else onReward();
  return { ok: true, mode: 'fallback_sim' };
}

// 海外 CrazyGames SDK v3 过关/重开自然断点 Midgame 插屏广告（仅 adStarted 才静音暂停，任何错误/冷却无缝继续绝不卡死）
function requestPlatformMidgameAd(hooks = {}) {
  const onStart = () => { try { if (hooks && hooks.onAdStart) hooks.onAdStart(); } catch (_) {} };
  const onEnd = () => { try { if (hooks && hooks.onAdEnd) hooks.onAdEnd(); } catch (_) {} };
  const finish = (info) => { try { if (hooks && hooks.onComplete) hooks.onComplete(info); } catch (_) {} };

  if (!isCrazyGamesSdkActive() || !window.CrazyGames || !window.CrazyGames.SDK || !window.CrazyGames.SDK.ad || typeof window.CrazyGames.SDK.ad.requestAd !== 'function') {
    finish({ shown: false, reason: 'inactive' });
    return { ok: false, mode: 'midgame_skipped' };
  }

  let started = false;
  let settled = false;
  try {
    window.CrazyGames.SDK.ad.requestAd('midgame', {
      adStarted: () => {
        if (settled || started) return;
        started = true;
        onStart();
      },
      adFinished: () => {
        if (settled) return;
        settled = true;
        if (started) onEnd();
        finish({ shown: true, reason: 'finished' });
      },
      adError: (err) => {
        if (settled) return;
        settled = true;
        if (started) onEnd();
        finish({ shown: false, reason: 'error', error: err });
      },
    });
    return { ok: true, mode: 'crazygames_midgame' };
  } catch (err) {
    if (!settled) {
      settled = true;
      if (started) onEnd();
      finish({ shown: false, reason: 'exception', error: err });
    }
    return { ok: false, mode: 'crazygames_midgame_error' };
  }
}

function showRewardedAd(onReward, onFallbackUI, adConfig) {
  return showPlatformRewardedAd(adConfig, onReward, onFallbackUI);
}

// 统一前后台生命周期监听（微信 onHide/onShow + 抖音 onHide/onShow + 浏览器 visibilitychange/pagehide/blur/focus）
function bindAppLifecycle(onHide, onShow) {
  if (isMiniGame && miniApi) {
    if (typeof miniApi.onHide === 'function') miniApi.onHide(() => { try { onHide && onHide(); } catch (_) {} });
    if (typeof miniApi.onShow === 'function') miniApi.onShow(() => { try { onShow && onShow(); } catch (_) {} });
    return () => {};
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  const handleVis = () => {
    if (document.hidden) onHide && onHide();
    else onShow && onShow();
  };
  const handleBlur = () => { onHide && onHide(); };
  const handleFocus = () => { if (!document.hidden) onShow && onShow(); };
  const handlePageHide = () => { onHide && onHide(); };
  document.addEventListener('visibilitychange', handleVis);
  window.addEventListener('blur', handleBlur);
  window.addEventListener('focus', handleFocus);
  window.addEventListener('pagehide', handlePageHide);
  return () => {
    document.removeEventListener('visibilitychange', handleVis);
    window.removeEventListener('blur', handleBlur);
    window.removeEventListener('focus', handleFocus);
    window.removeEventListener('pagehide', handlePageHide);
  };
}

// 海外平台（CrazyGames SDK v3 / Poki）游戏状态生命周期通知（对 CrazyGames 严格成对去重，仅在 active 环境上报）
function notifyPlatformGameplay(state) {
  if (typeof window === 'undefined') return;
  try {
    if (isCrazyGamesSdkActive() && window.CrazyGames.SDK.game) {
      const g = window.CrazyGames.SDK.game;
      if (state === 'start') {
        if (!_cgGameplayActive && typeof g.gameplayStart === 'function') {
          _cgGameplayActive = true;
          g.gameplayStart();
        }
      } else if (state === 'stop') {
        if (_cgGameplayActive && typeof g.gameplayStop === 'function') {
          _cgGameplayActive = false;
          g.gameplayStop();
        }
      } else if (state === 'happytime' && typeof g.happytime === 'function') {
        g.happytime();
      }
    }
  } catch (_) {}
  try {
    if (window.PokiSDK) {
      if (state === 'start' && typeof window.PokiSDK.gameplayStart === 'function') window.PokiSDK.gameplayStart();
      else if (state === 'stop' && typeof window.PokiSDK.gameplayStop === 'function') window.PokiSDK.gameplayStop();
    }
  } catch (_) {}
}

// 平台原生客服会话或邮箱兜底
function openPlatformCustomerService(contactEmail = '') {
  try {
    if (isWeChat && typeof wx.openCustomerServiceConversation === 'function') {
      wx.openCustomerServiceConversation({
        showMessageCard: true,
        sendMessageTitle: '一指格斗 · 玩家客服与建议反馈',
      });
      return { ok: true, mode: 'wechat' };
    }
    if (isDouyin && typeof tt.openCustomerServiceConversation === 'function') {
      tt.openCustomerServiceConversation({ type: 1 });
      return { ok: true, mode: 'douyin' };
    }
  } catch (_) {}
  if (contactEmail) copyTextUniversal(contactEmail);
  return { ok: true, mode: 'copy' };
}

// 不同意隐私协议时退出小游戏
function exitPlatformApp() {
  try {
    if (isWeChat && typeof wx.exitMiniProgram === 'function') {
      wx.exitMiniProgram({});
      return true;
    }
    if (isDouyin && typeof tt.exitMiniProgram === 'function') {
      tt.exitMiniProgram({});
      return true;
    }
  } catch (_) {}
  return false;
}

// 抖音小游戏审核必查加分能力：侧边栏复访检测与跳转
function checkDouyinSidebarAvailable(cb) {
  if (!isDouyin || typeof tt.checkScene !== 'function') {
    if (cb) cb(false);
    return;
  }
  try {
    tt.checkScene({
      scene: 'sidebar',
      success: (res) => { if (cb) cb(!!(res && res.isExist)); },
      fail: () => { if (cb) cb(false); },
    });
  } catch (_) {
    if (cb) cb(false);
  }
}

function navigateToDouyinSidebar(onSuccess, onFail) {
  if (!isDouyin || typeof tt.navigateToScene !== 'function') {
    if (onFail) onFail();
    return;
  }
  try {
    tt.navigateToScene({
      scene: 'sidebar',
      success: () => { if (onSuccess) onSuccess(); },
      fail: () => { if (onFail) onFail(); },
    });
  } catch (_) {
    if (onFail) onFail();
  }
}

module.exports = { isDouyin, isWeChat, isMiniGame, isCrazyGamesBuild, isOverseasBuild, isItchFreeBonusBuild, getCrazyGamesEnv, isCrazyGamesSdkActive, registerPlatformMuteListener, initCrazyGamesSdk, notifyCrazyGamesLoadingStop, resetPlatformRuntimeForTests, getPlatformKind, createMainCanvas, createOffscreenCanvas, getViewport, raf, nowMs, isTouchDevice, vibrate, invalidateSafeAreaCache, getSafeAreaInsets, bindResize, bindPointer, bindKeyboard, createAudioEngine, saveLocal, loadLocal, removeLocal, clearAllPlatformStorage, copyTextUniversal, isWeChatAuditFreeAdMode, isWeChatOnlineAllowed, showPlatformRewardedAd, requestPlatformMidgameAd, showRewardedAd, bindAppLifecycle, notifyPlatformGameplay, openPlatformCustomerService, exitPlatformApp, checkDouyinSidebarAvailable, navigateToDouyinSidebar };
