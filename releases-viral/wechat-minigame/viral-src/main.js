// Shared application bootstrap invoked by both index.html (Web) and game.js (WeChat Mini Game)

const { DuelGame } = require('./engine/game.js');
const { GameRenderer } = require('./render/ui.js');
const { isEn } = require('./i18n/lang.js');
const { createMainCanvas, getViewport, bindResize, bindPointer, bindKeyboard, bindAppLifecycle, initCrazyGamesSdk, registerPlatformMuteListener, notifyCrazyGamesLoadingStop, isCrazyGamesBuild, raf, nowMs } = require('./platform/adapter.js');

function bootGame() {
  const canvas = createMainCanvas();
  const ctx = canvas.getContext('2d');
  const game = new DuelGame();
  const renderer = new GameRenderer();
  if (typeof globalThis !== 'undefined') {
    globalThis.__mjGame = game;
    globalThis.__mjRenderer = renderer;
  }

  // 审核级前后台音频生命周期：切后台/锁屏立刻静音，切回前台自动恢复
  bindAppLifecycle(
    () => game.sfx.setSystemMute('background', true),
    () => game.sfx.setSystemMute('background', false),
  );

  // CrazyGames SDK v3 音频 muteAudio 同步 + 首屏 loadingStop 上报
  registerPlatformMuteListener((muted) => {
    game.sfx.setSystemMute('platform', !!muted);
  });
  if (isCrazyGamesBuild()) {
    initCrazyGamesSdk().then(() => {
      notifyCrazyGamesLoadingStop();
    }).catch(() => {});
  }

  let viewW = 390;
  let viewH = 844;
  let viewDpr = 2;

  function resize() {
    const vp = getViewport();
    viewW = vp.width;
    viewH = vp.height;
    viewDpr = vp.dpr || 1;
    canvas._logicalW = viewW;
    canvas._logicalH = viewH;
    canvas.width = Math.max(1, Math.round(viewW * viewDpr));
    canvas.height = Math.max(1, Math.round(viewH * viewDpr));
    if (canvas.style) {
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
    }
    ctx.setTransform(viewDpr, 0, 0, viewDpr, 0, 0);
  }

  resize();
  bindResize(resize);

  // Track active multi-touch pointers mapped to virtual controls
  const activeTouches = new Map();
  let sliderPointerId = null;

  function updateSliderFromPoint(px, py, wx, wy) {
    const s = renderer.moveSlider;
    if (!s) return false;
    const x = s.screenSpace ? px : wx;
    const y = s.screenSpace ? py : wy;
    if (s.isCircle) {
      const dx = x - s.cx;
      const dy = y - s.cy;
      const hitR = s.R + 28;
      if (sliderPointerId === null && (dx * dx + dy * dy > hitR * hitR)) {
        return false;
      }
      const maxOffset = Math.max(14, s.R - s.knobR * 0.72);
      const dist = Math.hypot(dx, dy);
      if (dist > maxOffset && dist > 0) {
        renderer.moveKnobX = dx / dist;
        renderer.moveKnobY = dy / dist;
      } else {
        renderer.moveKnobX = Math.max(-1, Math.min(1, dx / maxOffset));
        renderer.moveKnobY = Math.max(-1, Math.min(1, dy / maxOffset));
      }
      return true;
    }
    const padX = s.screenSpace ? 28 : 42;
    const padY = s.screenSpace ? 26 : 36;
    if (sliderPointerId === null) {
      if (x < s.x - padX || x > s.x + s.w + padX || y < s.y - padY || y > s.y + s.h + padY) {
        return false;
      }
    }
    const cx = s.x + s.w * 0.5;
    const maxOffset = Math.max(16, s.w * 0.5 - s.knobR * 0.85);
    const raw = Math.max(-1, Math.min(1, (x - cx) / maxOffset));
    renderer.moveKnobX = raw;
    renderer.moveKnobY = 0;
    return true;
  }

  const getLocalSlot = () => (game.mode === 'online' && game.room && game.room.role === 'guest' ? 1 : 0);
  const getLocalFighter = () => game.fighters[getLocalSlot()] || game.fighters[0];

  function syncTouchToFighter() {
    if (game.adBlockingPause || game.screen !== 'battle' || game.paused || game.phase === 'reviveOffer' || game.phase === 'rogueDraft') return;
    const localSlot = getLocalSlot();
    const inp = game.fighters[localSlot].input;
    const singleSideKeys = game.mode !== 'pvp';
    let left = keys.has('KeyA') || (singleSideKeys && keys.has('ArrowLeft'));
    let right = keys.has('KeyD') || (singleSideKeys && keys.has('ArrowRight'));
    let jump = keys.has('KeyW') || (singleSideKeys && keys.has('ArrowUp'));
    let block = keys.has('KeyS') || (singleSideKeys && keys.has('ArrowDown'));
    let crouch = keys.has('KeyC');
    let attackHeld = keys.has('KeyJ');

    // Continuous 360-degree joystick (Left/Right move, Up=Jump, Down=Crouch)
    if (sliderPointerId !== null) {
      if (renderer.moveKnobX < -0.22) left = true;
      else if (renderer.moveKnobX > 0.22) right = true;
      if (renderer.moveKnobY < -0.34) jump = true;
      else if (renderer.moveKnobY > 0.28) crouch = true;
    }

    for (const id of activeTouches.values()) {
      if (id === 'left') left = true;
      if (id === 'right') right = true;
      if (id === 'jump') jump = true;
      if (id === 'block') block = true;
      if (id === 'parryDash' && !(left || right)) block = true;
      if (id === 'attack') attackHeld = true;
    }

    inp.left = left;
    inp.right = right;
    inp.jump = jump;
    inp.crouch = crouch;
    inp.block = block;
    inp.attackHeld = attackHeld;

    if (game.mode === 'pvp') {
      const i2 = game.fighters[1].input;
      i2.left = keys.has('ArrowLeft');
      i2.right = keys.has('ArrowRight');
      i2.jump = keys.has('ArrowUp');
      i2.block = keys.has('ArrowDown');
      i2.attackHeld = keys.has('Digit1') || keys.has('Numpad1');
    }
  }

  function findTouchControl(px, py, wx, wy) {
    // Check dedicated portrait screen-space touch deck first
    for (const r of renderer.screenTouchRegions) {
      const dx = px - r.cx;
      const dy = py - r.cy;
      if (dx * dx + dy * dy <= r.r * r.r) return r.id;
    }
    for (const r of renderer.touchRegions) {
      const dx = wx - r.cx;
      const dy = wy - r.cy;
      if (dx * dx + dy * dy <= r.r * r.r) return r.id;
    }
    return null;
  }

  function triggerAction(fighter, id) {
    if (!fighter) return;
    if (id === 'attack') fighter.input.attackPressed = true;
    else if (id === 'dash') fighter.input.dashPressed = true;
    else if (id === 's1') fighter.input.s1Pressed = true;
    else if (id === 's2') fighter.input.s2Pressed = true;
    else if (id === 'ult') fighter.input.ultPressed = true;
    else if (id === 'smartSkill') {
      // 一指破阵智能绝技：满怒自动释放无双大招，未满交替释放可用小招，零心智负担！
      if (fighter.rage >= fighter.maxRage) {
        fighter.input.ultPressed = true;
      } else {
        const preferS1 = !fighter._smartToggle;
        if (preferS1 && fighter.cd.s1 <= 0) {
          fighter._smartToggle = true;
          fighter.input.s1Pressed = true;
        } else if (!preferS1 && fighter.cd.s2 <= 0) {
          fighter._smartToggle = false;
          fighter.input.s2Pressed = true;
        } else if (fighter.cd.s1 <= 0) {
          fighter._smartToggle = true;
          fighter.input.s1Pressed = true;
        } else if (fighter.cd.s2 <= 0) {
          fighter._smartToggle = false;
          fighter.input.s2Pressed = true;
        } else {
          fighter.input.attackPressed = true;
        }
      }
    } else if (id === 'parryDash') {
      // 一指弹反/闪避：推摇杆时疾闪突围，原地轻点触发超级宽容 0.34s 绝世弹反！
      if (Math.abs(renderer.moveKnobX) > 0.24 && fighter.cd.dash <= 0) {
        fighter.input.dashPressed = true;
      } else {
        fighter.input.block = true;
        if (fighter.state === 'idle' || fighter.state === 'walk' || fighter.state === 'block') {
          fighter.parryWindow = Math.max(fighter.parryWindow || 0, 0.34);
        }
      }
    }
  }

  bindPointer(canvas, {
    onDown(pts) {
      if (game.adBlockingPause) return;
      game.sfx.unlock();
      for (const p of pts) {
        const w = renderer.screenToWorld(p.x, p.y);
        // Check regular UI buttons first
        let hitBtn = false;
        for (let i = renderer.buttons.length - 1; i >= 0; i--) {
          const b = renderer.buttons[i];
          if (w.x >= b.x && w.x <= b.x + b.w && w.y >= b.y && w.y <= b.y + b.h) {
            b.action();
            hitBtn = true;
            break;
          }
        }
        if (hitBtn) continue;

        if (game.screen === 'battle' && !game.paused) {
          const localF = getLocalFighter();
          // Dedicated buttons take priority if touched directly; otherwise check move slider
          const cid = findTouchControl(p.x, p.y, w.x, w.y);
          if (cid && cid !== 'left' && cid !== 'right') {
            activeTouches.set(p.id, cid);
            triggerAction(localF, cid);
          } else if (sliderPointerId === null && updateSliderFromPoint(p.x, p.y, w.x, w.y)) {
            sliderPointerId = p.id;
          } else if (cid) {
            activeTouches.set(p.id, cid);
            triggerAction(localF, cid);
          }
        }
      }
    },
    onMove(pts) {
      if (game.adBlockingPause || game.screen !== 'battle' || game.paused) return;
      for (const p of pts) {
        const w = renderer.screenToWorld(p.x, p.y);
        if (p.id === sliderPointerId) {
          updateSliderFromPoint(p.x, p.y, w.x, w.y);
          continue;
        }
        if (!activeTouches.has(p.id)) continue;
        const cid = findTouchControl(p.x, p.y, w.x, w.y);
        const prev = activeTouches.get(p.id);
        if (cid && cid !== prev) {
          activeTouches.set(p.id, cid);
          if (cid === 'dash' || cid === 'attack' || cid === 's1' || cid === 's2' || cid === 'ult' || cid === 'smartSkill' || cid === 'parryDash') {
            triggerAction(getLocalFighter(), cid);
          }
        }
      }
    },
    onUp(pts) {
      for (const p of pts) {
        if (p.id === sliderPointerId) {
          sliderPointerId = null;
          renderer.moveKnobX = 0;
          renderer.moveKnobY = 0;
        }
        activeTouches.delete(p.id);
      }
    },
  });

  const keys = new Set();
  bindKeyboard((code, isDown) => {
    if (game.adBlockingPause) {
      if (!isDown) keys.delete(code);
      return;
    }
    if (isDown) {
      game.sfx.unlock();
      const firstPress = !keys.has(code);
      keys.add(code);
      if (firstPress && game.screen === 'battle' && (code === 'Escape' || code === 'KeyP')) {
        if (typeof game.setPaused === 'function') game.setPaused(!game.paused);
        else game.paused = !game.paused;
        return;
      }
      if (firstPress && game.screen === 'battle' && !game.paused) {
        const localF = getLocalFighter();
        if (code === 'KeyJ') localF.input.attackPressed = true;
        else if (code === 'Space') localF.input.dashPressed = true;
        else if (code === 'KeyU' || code === 'KeyK') localF.input.s1Pressed = true;
        else if (code === 'KeyI' || code === 'KeyL') localF.input.s2Pressed = true;
        else if (code === 'KeyO') localF.input.ultPressed = true;

        if (game.mode === 'pvp') {
          const p2 = game.fighters[1];
          if (code === 'Digit1' || code === 'Numpad1') p2.input.attackPressed = true;
          else if (code === 'Slash' || code === 'Numpad0') p2.input.dashPressed = true;
          else if (code === 'Digit4' || code === 'Numpad4') p2.input.s1Pressed = true;
          else if (code === 'Digit5' || code === 'Numpad5') p2.input.s2Pressed = true;
          else if (code === 'Digit6' || code === 'Numpad6') p2.input.ultPressed = true;
        }
      } else if (firstPress && game.screen === 'title' && code === 'Enter') {
        game.openSelect();
      }
    } else {
      keys.delete(code);
    }
  });

  let last = nowMs();
  let lastScreen = game.screen;
  function loop(ts) {
    raf(loop);
    const curTs = (typeof ts === 'number' && Number.isFinite(ts)) ? ts : nowMs();
    const rawDt = (curTs - last) / 1000;
    last = curTs;
    const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(0.05, rawDt)) : 0.016;
    if (game.adBlockingPause || game.screen !== lastScreen || game.screen !== 'battle' || game.paused) {
      if (activeTouches.size > 0 || sliderPointerId !== null) {
        activeTouches.clear();
        sliderPointerId = null;
        renderer.moveKnobX = 0;
        renderer.moveKnobY = 0;
      }
      lastScreen = game.screen;
    }
    try {
      if (!game.adBlockingPause) {
        syncTouchToFighter();
        if (game.screen === 'battle' && game.mode === 'online' && game.room.status === 'connected') {
          const localSlot = getLocalSlot();
          game.room.sendInput(game.fighters[localSlot].input, curTs);
        }
        game.update(dt);
        if (game.screen === 'battle' && game.mode === 'online' && game.room.status === 'connected' && game.room.role === 'host') {
          game.room.sendHostState(game, curTs);
        }
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) console.error('[game.update]', err);
    }
    try {
      ctx.setTransform(viewDpr, 0, 0, viewDpr, 0, 0);
      renderer.render(ctx, game, viewW, viewH, new Set(activeTouches.values()));
      if (!loop._loaderDismissed) {
        loop._loaderDismissed = true;
        if (typeof document !== 'undefined') {
          const loader = document.getElementById('mjLoader');
          if (loader) {
            loader.style.opacity = '0';
            loader.style.pointerEvents = 'none';
            setTimeout(() => { try { loader.remove(); } catch (_) {} }, 260);
          }
        }
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) console.error('[renderer.render]', err);
      try {
        ctx.setTransform(viewDpr, 0, 0, viewDpr, 0, 0);
        ctx.fillStyle = '#2A0D0D';
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.fillStyle = '#FFE8B0';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(isEn() ? 'Render error (see console):' : '渲染异常，请查看控制台:', 16, 60);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '12px sans-serif';
        ctx.fillText(String((err && err.message) || err || 'unknown').slice(0, 120), 16, 86, Math.max(200, viewW - 32));
      } catch (_) {}
    }
  }

  raf(loop);
  return { game, renderer };
}

module.exports = { bootGame };
