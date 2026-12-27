// Pure Canvas UI renderer (identical on Web & WeChat Mini Game)
// Manages hitboxes for buttons and multi-touch virtual combat controls.

import { GENERALS, GENERAL_MAP, getSkinInfo, getWeaponSkinInfo, ARCHETYPES, SYNERGY_TYPES, getCounterRelation, getStageAffinity } from '../data/generals.js';
import { t, isEn, toggleLang, generalDisplayName, archetypeDisplayName } from '../i18n/lang.js';
import { STAGES, STAGE_MAP, WEATHER_TYPES, getStageDefaultWeather } from '../data/stages.js';
import { WORLD } from '../engine/fighter.js';
import { drawStageBackground, drawStageEstablishingShot } from './background.js';
import { drawFighter, drawProjectile, drawGeneralPortrait, drawUltimateSetpiece, drawWeaponShowcase, drawHeroShowcaseBust, drawHeroFaceCloseUp } from './character.js';
import { getTitleArtImage } from '../data/artAssets.js';
import { isWeChat, isTouchDevice, getSafeAreaInsets, createOffscreenCanvas } from '../platform/adapter.js';

const FONT_SERIF = '"Songti SC", "STSong", "Noto Serif CJK SC", "KaiTi", "SimSun", Georgia, serif';
const FONT_SANS = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';
const PIXEL_W = 640;
const PIXEL_H = 360;

export class GameRenderer {
  constructor() {
    this.buttons = [];
    this.touchRegions = [];
    this.screenTouchRegions = [];
    this.moveSlider = null;
    this.moveKnobX = 0;
    this.moveKnobY = 0;
    this.isPortrait = true;
    this.battleOrientation = 'portrait'; // 'portrait' (default) | 'landscape' (user-selectable in battle)
    this.pixelMode = false;
    this._pixelCanvas = null;
    this._pixelCtx = null;
  }

  // 玄铁密匣封印（未获取战甲/神兵彻底不绘制任何原图或剪影，获取后方可解封见真容！）
  _drawSealedVault(ctx, x, y, w, h, title = '真容未启', sub = '获取后解封', compact = false) {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    ctx.save();
    // 纯不透明深墨玄铁底板，绝不透出下方任何内容
    const bg = ctx.createRadialGradient(cx, cy - h * 0.08, 8, cx, cy, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#242226');
    bg.addColorStop(0.55, '#161418');
    bg.addColorStop(1, '#0C0B0E');
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);

    // 暗金玄铁菱形暗纹
    ctx.strokeStyle = 'rgba(186, 162, 118, 0.08)';
    ctx.lineWidth = 1;
    const step = compact ? 18 : 26;
    for (let dx = -h; dx < w + h; dx += step) {
      ctx.beginPath();
      ctx.moveTo(x + dx, y); ctx.lineTo(x + dx + h, y + h);
      ctx.moveTo(x + dx + h, y); ctx.lineTo(x + dx, y + h);
      ctx.stroke();
    }

    // 交叉玄铁锁链
    ctx.strokeStyle = 'rgba(130, 120, 112, 0.42)';
    ctx.lineWidth = compact ? 3 : 5;
    ctx.setLineDash(compact ? [6, 4] : [10, 6]);
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 6); ctx.lineTo(x + w - 6, y + h - 6);
    ctx.moveTo(x + w - 6, y + 6); ctx.lineTo(x + 6, y + h - 6);
    ctx.stroke();
    ctx.setLineDash([]);

    // 中央古铜「封」字大锁印
    const r = compact ? Math.min(w, h) * 0.22 : Math.min(w, h) * 0.16;
    ctx.fillStyle = 'rgba(20, 16, 16, 0.96)';
    ctx.strokeStyle = 'rgba(218, 182, 108, 0.78)';
    ctx.lineWidth = compact ? 1.8 : 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy - (compact ? 12 : 24), r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(218, 182, 108, 0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy - (compact ? 12 : 24), r - 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#E8C476';
    ctx.font = `900 ${Math.round(r * 1.05)}px ${FONT_SERIF}`;
    ctx.fillText('封', cx, cy - (compact ? 11 : 23));

    // 锁印下方提示铭牌
    ctx.fillStyle = '#E5D6B6';
    ctx.font = `800 ${compact ? 12 : 17}px ${FONT_SERIF}`;
    ctx.fillText(`🔒 ${title}`, cx, cy + (compact ? 22 : 34));
    if (sub) {
      ctx.fillStyle = '#9C948A';
      ctx.font = `600 ${compact ? 9.5 : 12}px ${FONT_SANS}`;
      ctx.fillText(sub, cx, cy + (compact ? 38 : 58));
    }
    ctx.restore();
  }

  // 精确按像素宽断行的中文自动换行工具（真正做到标点避头、绝不溢出气泡边框）
  _wrapTextLines(ctx, rawText, maxWidth, maxLines = 3) {
    const text = String(rawText || '');
    if (!text) return [''];
    const noStartPunct = '，。！？、；：”’）】》,.!?;:';
    const lines = [];
    let cur = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = cur + ch;
      if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
        if (noStartPunct.includes(ch)) {
          // 若仅剩1~2个收尾标点（如 ！”），轻微放宽直接并入当前行；否则把上一行末字顺移到新行伴随标点
          const rest = text.slice(i);
          if (rest.length <= 2 && rest.split('').every((c) => noStartPunct.includes(c))) {
            cur = next;
            continue;
          }
          if (cur.length > 2) {
            lines.push(cur.slice(0, -1));
            cur = cur.slice(-1) + ch;
          } else {
            lines.push(cur);
            cur = ch;
          }
        } else {
          lines.push(cur);
          cur = ch;
        }
        if (lines.length >= maxLines) {
          break;
        }
      } else {
        cur = next;
      }
    }
    if (cur && lines.length < maxLines) {
      lines.push(cur);
    } else if (cur && lines.length === maxLines) {
      // 超出最大行数时在末行末尾优雅省略，绝不冲出边框
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}…`;
    }
    return lines.length ? lines : [''];
  }

  // 锚定人物嘴角的高精度暗金聊天气泡（自动撑高换行、严防越界、尖角直指人物嘴边）
  _drawMouthSpeechBubble(ctx, {
    mouthX,
    mouthY,
    fighter,
    subtitle = '',
    text = '',
    isLeft = true,
    active = true,
    fadeProg = 1,
    boundsX = 0,
    boundsW = 420,
    minTopY = 58,
    maxBottomY = Infinity,
    accentColor = null,
    compact = true,
    yShift = 0,
  }) {
    const a = Math.max(0, Math.min(1, fadeProg));
    if (a <= 0.01 || !text) return;

    const padX = compact ? 11 : 18;
    const padY = compact ? 8 : 13;
    const avatarR = compact ? 15 : 26;
    const avatarArea = avatarR * 2 + (compact ? 10 : 16);
    const titleFs = compact ? 11 : 16;
    const bodyFs = compact ? 12.5 : 18;
    const lineH = compact ? 16.5 : 24;
    const tailH = compact ? 11 : 15;
    const maxBubbleW = Math.min(boundsW - (compact ? 22 : 48), compact ? 236 : 470);
    const minBubbleW = compact ? 148 : 260;

    ctx.save();
    ctx.globalAlpha = a;
    const quoted = `“${text}”`;
    ctx.font = `700 ${bodyFs}px ${FONT_SANS}`;
    const maxTextW = Math.max(80, maxBubbleW - padX * 2 - avatarArea);
    let lines = this._wrapTextLines(ctx, quoted, maxTextW, 3);

    // 计算最紧凑且舒适的实际气泡宽度
    let longestLineW = 0;
    for (const ln of lines) {
      longestLineW = Math.max(longestLineW, ctx.measureText(ln).width);
    }
    ctx.font = `800 ${titleFs}px ${FONT_SERIF}`;
    const titleStr = subtitle ? `${fighter.data.name} · ${subtitle}` : fighter.data.name;
    const titleW = ctx.measureText(titleStr).width;
    const contentW = Math.max(longestLineW, titleW);
    const bw = Math.max(minBubbleW, Math.min(maxBubbleW, Math.ceil(contentW + padX * 2 + avatarArea + 6)));
    const bh = Math.ceil(padY * 2 + titleFs + 6 + lines.length * lineH);

    // 气泡自然偏向说话人物侧（窄屏贴边防挡对面人物），并严格夹紧在屏幕安全边界内，绝不裁切
    const preferredX = compact
      ? (isLeft ? boundsX + 10 : boundsX + boundsW - bw - 10)
      : (isLeft ? mouthX - bw * 0.34 : mouthX - bw * 0.66);
    const bx = Math.max(boundsX + 10, Math.min(boundsX + boundsW - bw - 10, preferredX));
    const rawBy = mouthY - bh - tailH - (compact ? 6 : 10) + yShift;
    const cappedBy = Number.isFinite(maxBottomY) ? Math.min(rawBy, maxBottomY - bh - tailH + yShift) : rawBy;
    const by = Math.max(minTopY, cappedBy);

    // 气泡尖角顶点精准指向人物嘴角方向
    const tailBaseX = Math.max(bx + 22, Math.min(bx + bw - 22, mouthX));
    const tipX = Math.max(bx + 10, Math.min(bx + bw - 10, mouthX + (isLeft ? 4 : -4)));
    const tipY = Math.min(mouthY + 2, by + bh + tailH + 12);

    const strokeCol = active
      ? (accentColor || (isLeft ? '#F4CE72' : '#FF8E72'))
      : (isLeft ? 'rgba(218, 178, 98, 0.48)' : 'rgba(224, 108, 86, 0.48)');
    const fillCol = active ? 'rgba(20, 14, 10, 0.94)' : 'rgba(16, 12, 9, 0.78)';

    // 先画圆角框 + 嘴角尖尾融合轮廓
    ctx.fillStyle = fillCol;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = active ? (compact ? 1.8 : 2.6) : (compact ? 1.1 : 1.6);
    if (active) {
      ctx.shadowColor = isLeft ? 'rgba(244, 206, 114, 0.42)' : 'rgba(255, 118, 86, 0.42)';
      ctx.shadowBlur = compact ? 10 : 16;
    }
    this._drawRoundRect(ctx, bx, by, bw, bh, compact ? 10 : 14);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 指向人物嘴角的三角气泡尾
    ctx.beginPath();
    ctx.moveTo(tailBaseX - (compact ? 7 : 10), by + bh - 1);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tailBaseX + (compact ? 7 : 10), by + bh - 1);
    ctx.closePath();
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tailBaseX - (compact ? 7 : 10), by + bh);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tailBaseX + (compact ? 7 : 10), by + bh);
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = active ? (compact ? 1.6 : 2.3) : 1.1;
    ctx.stroke();

    // 内裁切保护，确保文字与头像 100% 严格限制在气泡框内
    ctx.save();
    this._drawRoundRect(ctx, bx + 1, by + 1, bw - 2, bh - 2, compact ? 9 : 13);
    ctx.clip();

    // 头像
    const avX = isLeft ? bx + padX + avatarR : bx + bw - padX - avatarR;
    const avY = by + bh * 0.5;
    drawGeneralPortrait(ctx, fighter.data, avX, avY, avatarR, isLeft ? 1 : -1, false);
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(avX, avY, avatarR, 0, Math.PI * 2);
    ctx.stroke();

    // 标题 + 多行正文
    const tx = isLeft ? bx + padX + avatarArea : bx + bw - padX - avatarArea;
    ctx.textAlign = isLeft ? 'left' : 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = accentColor || (isLeft ? '#FFE69A' : '#FFB09A');
    ctx.font = `800 ${titleFs}px ${FONT_SERIF}`;
    ctx.fillText(titleStr, tx, by + padY);

    ctx.fillStyle = '#FFF8E8';
    ctx.font = `600 ${bodyFs}px ${FONT_SANS}`;
    const bodyTop = by + padY + titleFs + 5;
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, tx, bodyTop + idx * lineH);
    });

    ctx.restore();
    ctx.restore();
  }

  _ensurePixelBuffer() {
    if (!this._pixelCanvas) {
      this._pixelCanvas = createOffscreenCanvas(PIXEL_W, PIXEL_H);
      this._pixelCtx = this._pixelCanvas.getContext('2d');
      if (this._pixelCtx) {
        this._pixelCtx.imageSmoothingEnabled = false;
      }
    }
    return this._pixelCtx;
  }

  _drawPixelScanlines(ctx, w, h) {
    ctx.save();
    // Very gentle 64-bit HD-pixel feel — avoids eye fatigue from heavy CRT lines
    ctx.fillStyle = 'rgba(14, 9, 6, 0.03)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }
    ctx.restore();
  }

  render(ctx, game, viewW, viewH, activeIds = new Set()) {
    this.buttons = [];
    this.touchRegions = [];
    this.screenTouchRegions = [];
    this.moveSlider = null;
    this.activeIds = activeIds;
    // Title / Select / Lobby / Result are ALWAYS portrait; during battle the user can toggle 横屏/竖屏!
    this.isPortrait = game.screen !== 'battle' || this.battleOrientation === 'portrait';
    game.isPortraitMode = this.isPortrait;
    this.safe = getSafeAreaInsets();

    // Full-bleed dark ambient backdrop (edge-to-edge on phones, framed sidebars on wide screens)
    const st = game.stage;
    const bg = ctx.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, '#1C140F');
    bg.addColorStop(0.5, '#16100C');
    bg.addColorStop(1, '#0F0A07');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, viewW, viewH);

    // Stage geometry: 适配所有手机尺寸（矮屏/标准屏/全面屏/折叠屏/平板），宽屏自动居中为手机黄金比例
    const isWide = viewW > viewH * 0.72;
    const stageW = this.isPortrait && isWide ? Math.min(viewW, Math.round(viewH * 0.56)) : viewW;
    const stageX = Math.round((viewW - stageW) * 0.5);
    const safeTop = Math.max(this.safe.top || 0, 0);
    const safeBot = Math.max(this.safe.bottom || 0, 0);

    // Fill stage dark-gold ambient backdrop seamlessly edge-to-edge
    const sbg = ctx.createLinearGradient(stageX, 0, stageX, viewH);
    sbg.addColorStop(0, '#140F0C');
    sbg.addColorStop(0.5, '#19130E');
    sbg.addColorStop(1, '#0C0907');
    ctx.fillStyle = sbg;
    ctx.fillRect(stageX, 0, stageW, viewH);

    // Full-height dedicated portrait showcase for Royal Armory ('skins'), Title ('title'), and Select ('select')
    // 全手机尺寸双向等比安全居中：矮屏/微信短屏永不裁切顶部与底部按钮，超长屏优雅居中且外围暗金无缝延伸
    if (this.isPortrait && (game.screen === 'skins' || game.screen === 'title' || game.screen === 'select')) {
      const DESIGN_W = 420;
      const DESIGN_H = 760;
      const availH = Math.max(360, viewH - safeTop - safeBot);
      const portScale = Math.min(stageW / DESIGN_W, availH / DESIGN_H);
      const drawW = DESIGN_W * portScale;
      const drawH = DESIGN_H * portScale;
      // 仅在屏幕足够高且较宽时轻微舒展，但在矮屏上严格锁定 DESIGN_H=760 保证零裁切居中
      const PORT_W = DESIGN_W;
      const PORT_H = DESIGN_H;
      const portOx = stageX + (stageW - drawW) * 0.5;
      const portOy = safeTop + (availH - drawH) * 0.5;

      ctx.save();
      ctx.beginPath();
      ctx.rect(stageX, 0, stageW, viewH);
      ctx.clip();
      ctx.translate(portOx, portOy);
      ctx.scale(portScale, portScale);
      if (game.screen === 'skins') {
        this._renderSkins(ctx, game, PORT_W, PORT_H);
      } else if (game.screen === 'title') {
        this._renderTitlePortrait(ctx, game, PORT_W, PORT_H);
      } else {
        this._renderSelectPortrait(ctx, game, PORT_W, PORT_H);
      }
      ctx.restore();

      if (this.isPortrait && isWide) {
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 178, 86, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(stageX + 1, 1, stageW - 2, viewH - 2);
        ctx.restore();
      }
      this.transform = { scale: portScale, ox: portOx, oy: portOy };
      return;
    }

    // Compute transform inside the stage:
    // In portrait battle/result, adapt dynamically to ANY phone aspect ratio (short 16:9 to tall 21:9 & foldables)!
    let scale = Math.min(stageW / WORLD.width, viewH / WORLD.height);
    let ox = stageX + (stageW - WORLD.width * scale) * 0.5;
    let oy = (viewH - WORLD.height * scale) * 0.5;
    const isPortraitFullBattle = this.isPortrait && (game.screen === 'battle' || game.screen === 'result');
    // 动态触控区高度（矮屏紧凑防遮脚，长屏舒适贴拇指）
    this._portraitDeckH = Math.round(Math.max(152, Math.min(224, (viewH - safeTop - safeBot) * 0.285)));
    if (isPortraitFullBattle) {
      const hudBandH = safeTop + Math.round(stageW * 0.24) + 12;
      const deckReserve = (game.screen === 'battle' && game.phase !== 'entrance' && game.phase !== 'roundEnd')
        ? (this._portraitDeckH + safeBot + 8)
        : Math.max(96, Math.round(viewH * 0.16));
      const arenaBottomY = Math.max(hudBandH + 180, viewH - deckReserve);
      // 黄金居中地平线：在顶部 HUD 与底部触控区之间稳稳居中，人物绝不偏上、绝不被摇杆遮脚
      const groundScreenY = Math.round(Math.min(arenaBottomY - 6, Math.max(hudBandH + 170, hudBandH + (arenaBottomY - hudBandH) * 0.84)));
      const maxHeadroomScale = Math.max(0.46, (groundScreenY - hudBandH - 18) / 215);
      // 宽视野保证双方拉扯不出屏，同时受高度上限约束防止矮屏顶头
      scale = Math.min(stageW / 470, viewH / WORLD.height, maxHeadroomScale);
      const p1x = game.fighters[0]?.x ?? 490;
      const p2x = game.fighters[1]?.x ?? 790;
      const isReturning = game.phase === 'roundEnd' && game.roundEndReturn && game.roundEndReturn.active;
      const rawTargetX = isReturning
        ? 640
        : (game.cineCam && game.cineCam.zoom > 1.001 && Number.isFinite(game.cineCam.x))
          ? game.cineCam.x
          : (p1x + p2x) * 0.5;
      const targetCamX = Number.isFinite(rawTargetX) ? rawTargetX : 640;
      if (!Number.isFinite(this._portraitCamX)) this._portraitCamX = targetCamX;
      this._portraitCamX += (targetCamX - this._portraitCamX) * (isReturning ? 0.34 : 0.18);
      const visW = stageW / scale;
      const halfVis = visW * 0.5;
      const camX = Math.max(halfVis, Math.min(WORLD.width - halfVis, this._portraitCamX));
      ox = stageX + stageW * 0.5 - camX * scale;
      oy = Math.round(groundScreenY - WORLD.groundY * scale);
    }
    this._worldTransform = { scale, ox, oy };

    ctx.save();
    ctx.beginPath();
    ctx.rect(stageX, 0, stageW, viewH);
    ctx.clip();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // Camera transform helper for battle shake & punch zoom
    const applyBattleCam = (targetCtx, quantize = false) => {
      if (game.screen !== 'battle') return;
      if (game.cineCam && game.cineCam.zoom > 1.001) {
        targetCtx.translate(WORLD.width * 0.5, WORLD.height * 0.5);
        targetCtx.scale(game.cineCam.zoom, game.cineCam.zoom);
        targetCtx.translate(-game.cineCam.x, -game.cineCam.y);
      } else if (game.zoom > 1.001) {
        targetCtx.translate(game.zoomX, game.zoomY);
        targetCtx.scale(game.zoom, game.zoom);
        targetCtx.translate(-game.zoomX, -game.zoomY);
      }
      if (game.shakeTime > 0) {
        let sx = (Math.random() - 0.5) * game.shakeMag * 2;
        let sy = (Math.random() - 0.5) * game.shakeMag * 1.4;
        if (quantize) {
          sx = Math.round(sx / 2) * 2;
          sy = Math.round(sy / 2) * 2;
        }
        targetCtx.translate(sx, sy);
      }
    };

    const renderWorldPixelated = (drawWorldFn) => {
      if (!this.pixelMode) {
        ctx.save();
        applyBattleCam(ctx, false);
        drawWorldFn(ctx);
        ctx.restore();
        return;
      }
      const pctx = this._ensurePixelBuffer();
      if (!pctx) {
        ctx.save();
        applyBattleCam(ctx, false);
        drawWorldFn(ctx);
        ctx.restore();
        return;
      }
      pctx.save();
      pctx.setTransform(1, 0, 0, 1, 0, 0);
      pctx.clearRect(0, 0, PIXEL_W, PIXEL_H);
      pctx.scale(PIXEL_W / WORLD.width, PIXEL_H / WORLD.height);
      applyBattleCam(pctx, true);
      drawWorldFn(pctx);
      pctx.restore();

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this._pixelCanvas, 0, 0, WORLD.width, WORLD.height);
      ctx.restore();
    };

    // 1. Live stage background + high-res world pass
    const activeWeather = game.weather || getStageDefaultWeather(game.stage);
    const battleSceneCtx = {
      showCrowd: true,
      spectators: game.spectators,
      spectatorAssists: game.spectatorAssists,
      crowdExcite: game.crowdExcite,
      stageImpact: game.stageImpact,
      phase: game.phase,
      fighters: game.fighters,
      weather: activeWeather,
      lightningAlpha: game.lightningAlpha || 0,
    };
    const previewSceneCtx = { weather: activeWeather };
    if (game.screen === 'battle') {
      renderWorldPixelated((wctx) => {
        drawStageBackground(wctx, game.stage, game.globalTime, game.ambient, battleSceneCtx);
        this._renderBattleWorld(wctx, game, true);
      });
      if (!isPortraitFullBattle) {
        this._renderBattleWorldCallouts(ctx, game);
        this._renderBattle(ctx, game, true);
      }
    } else if (game.screen === 'result') {
      renderWorldPixelated((wctx) => {
        drawStageBackground(wctx, game.stage, game.globalTime, game.ambient, battleSceneCtx);
        this._renderBattleWorld(wctx, game, true);
      });
      if (!isPortraitFullBattle) {
        this._renderBattleWorldCallouts(ctx, game);
        this._renderResult(ctx, game);
      }
    } else if (game.screen === 'title') {
      renderWorldPixelated((wctx) => {
        drawStageBackground(wctx, game.stage, game.globalTime, game.ambient, previewSceneCtx);
        drawFighter(wctx, game.fighters[0], game.globalTime);
        drawFighter(wctx, game.fighters[1], game.globalTime);
      });
      this._renderTitle(ctx, game, true);
    } else if (game.screen === 'select') {
      renderWorldPixelated((wctx) => {
        drawStageBackground(wctx, game.stage, game.globalTime, game.ambient, previewSceneCtx);
      });
      this._renderSelect(ctx, game);
    } else if (game.screen === 'skins') {
      renderWorldPixelated((wctx) => {
        drawStageBackground(wctx, game.stage, game.globalTime, game.ambient, previewSceneCtx);
      });
      this._renderSkins(ctx, game);
    } else if (game.screen === 'lobby') {
      renderWorldPixelated((wctx) => {
        drawStageBackground(wctx, game.stage, game.globalTime, game.ambient, previewSceneCtx);
      });
      this._renderLobby(ctx, game);
    }

    ctx.restore();

    // Crisp Screen-Space Callouts in Portrait Full-Screen (high-res readable text regardless of zoom!)
    if (isPortraitFullBattle) {
      this._renderBattleWorldCallouts(ctx, game, this._worldTransform);
    }

    // In portrait full-screen battle/result, render HUD, banners & result fitted cleanly to any phone screen
    if (isPortraitFullBattle) {
      const availResH = Math.max(320, viewH - safeTop - safeBot);
      const hudScale = game.screen === 'result'
        ? Math.min(stageW / WORLD.width, availResH / WORLD.height)
        : stageW / WORLD.width;
      const hudOx = game.screen === 'result'
        ? stageX + (stageW - WORLD.width * hudScale) * 0.5
        : stageX;
      const hudTop = game.screen === 'result'
        ? safeTop + (availResH - WORLD.height * hudScale) * 0.5
        : Math.max(safeTop + 4, 8);
      ctx.save();
      ctx.beginPath();
      ctx.rect(stageX, 0, stageW, viewH);
      ctx.clip();
      ctx.translate(hudOx, hudTop);
      ctx.scale(hudScale, hudScale);
      // Map button hits to hud transform during HUD/Result draw
      this.transform = { scale: hudScale, ox: hudOx, oy: hudTop };
      if (game.screen === 'battle') {
        this._renderBattle(ctx, game, true);
      } else {
        this._renderResult(ctx, game);
      }
      ctx.restore();

      // 竖屏专属全屏入场动画（铺满完整 0..stageW x 0..viewH，含自适应换行嘴边战前发言）
      if (game.screen === 'battle' && game.phase === 'entrance' && !game.paused) {
        this._renderPortraitEntrance(ctx, game, stageX, stageW, viewH, hudScale, hudTop);
      }

      // 竖屏专属结算嘴边发言剧场（归位后玩家在左嘴边发言、电脑/P2在右嘴边发言，精准指向嘴角绝不超框！）
      if (game.screen === 'battle' && game.phase === 'roundEnd' && game.matchWinner && game.victoryTier && game.victoryTier.endDialogue && !game.paused) {
        this._renderPortraitRoundEndDialogue(ctx, game, stageX, stageW, viewH, hudScale, hudTop);
      }

      // Native-resolution stage name & weather plaque (always crisp & visible in portrait battle)
      if (game.screen === 'battle' && game.stage && !game.paused) {
        const wt = WEATHER_TYPES[game.weather || getStageDefaultWeather(game.stage)] || WEATHER_TYPES.sunny;
        const label = `${game.stage.name} · ${wt.icon} ${wt.name}`;
        ctx.save();
        ctx.font = `800 12.5px ${FONT_SERIF}`;
        const tw = ctx.measureText(label).width;
        const pw = Math.min(stageW - 24, tw + 42);
        const ph = 24;
        const px = stageX + (stageW - pw) * 0.5;
        const hideHud = game.phase === 'entrance' && (game.introElapsed || 0) < 9.40;
        const py = hideHud ? Math.max(safeTop + 8, 12) : Math.max(safeTop + Math.round(stageW * 0.145), 52);
        ctx.fillStyle = 'rgba(18, 12, 9, 0.72)';
        ctx.strokeStyle = 'rgba(228, 186, 98, 0.65)';
        ctx.lineWidth = 1.2;
        this._drawRoundRect(ctx, px, py, pw, ph, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#B5261E';
        ctx.strokeStyle = '#FFD98C';
        ctx.lineWidth = 1;
        this._drawRoundRect(ctx, px + 6, py + 4, 16, 16, 3.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF5DF';
        ctx.font = `900 10px ${FONT_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(game.stage.sealChar || '战', px + 14, py + 12.5);

        ctx.fillStyle = '#FFEBB4';
        ctx.font = `800 12.5px ${FONT_SERIF}`;
        ctx.fillText(label, px + 26 + (pw - 32) * 0.5, py + 12.5);
        ctx.restore();
      }
    }

    // Transparent floating thumb-zone controls overlaid on full-screen portrait battle (hidden during entrance & roundEnd return/speech!)
    if (this.isPortrait && game.screen === 'battle' && game.phase !== 'entrance' && game.phase !== 'roundEnd' && !game.paused) {
      this._renderPortraitTouchDeck(ctx, game, stageX, stageW, viewH, viewH);
    }

    // Subtle gilt-bronze vertical phone frame border when viewed on a wide desktop screen
    if (this.isPortrait && isWide) {
      ctx.save();
      ctx.strokeStyle = 'rgba(224, 178, 86, 0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(stageX + 1, 1, stageW - 2, viewH - 2);
      ctx.restore();
    }

    // Store transform for pointer hit-testing (keep HUD transform intact in portrait full-battle)
    if (!isPortraitFullBattle) {
      this.transform = { scale, ox, oy };
    }
  }

  screenToWorld(x, y) {
    const t = this.transform || { scale: 1, ox: 0, oy: 0 };
    return {
      x: (x - t.ox) / t.scale,
      y: (y - t.oy) / t.scale,
    };
  }

  _addBtn(id, x, y, w, h, action) {
    this.buttons.push({ id, x, y, w, h, action });
  }

  _addTouch(id, cx, cy, r, kind) {
    this.touchRegions.push({ id, cx, cy, r, kind });
  }

  _addScreenTouch(id, cx, cy, r, kind) {
    this.screenTouchRegions.push({ id, cx, cy, r, kind });
  }

  _drawRoundRect(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    const rr = Math.min(Array.isArray(r) ? r[0] : r || 0, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  _drawSeal(ctx, cx, cy, size, char, color = '#B52B27') {
    ctx.save();
    ctx.fillStyle = color;
    this._drawRoundRect(ctx, cx - size * 0.5, cy - size * 0.5, size, size, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.45)';
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, cx - size * 0.43, cy - size * 0.43, size * 0.86, size * 0.86, 4);
    ctx.stroke();
    ctx.fillStyle = '#F7EFE0';
    ctx.font = `bold ${Math.round(size * 0.62)}px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, cx, cy + 1);
    ctx.restore();
  }

  _renderTitle(ctx, game, skipFighters = false) {
    const titleArt = getTitleArtImage();
    if (titleArt) {
      const iw = titleArt.naturalWidth || titleArt.width || 576;
      const ih = titleArt.naturalHeight || titleArt.height || 768;
      const s = Math.max(WORLD.width / iw, WORLD.height / ih);
      const dw = iw * s;
      const dh = ih * s;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(titleArt, (WORLD.width - dw) * 0.5, (WORLD.height - dh) * 0.44, dw, dh);
      ctx.restore();
    } else if (!skipFighters) {
      drawFighter(ctx, game.fighters[0], game.globalTime);
      drawFighter(ctx, game.fighters[1], game.globalTime);
    }

    // Subtle dark scrim so calligraphy title & featured cards pop cleanly
    const g = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    g.addColorStop(0, 'rgba(14, 10, 8, 0.56)');
    g.addColorStop(0.45, 'rgba(14, 10, 8, 0.18)');
    g.addColorStop(1, 'rgba(12, 8, 6, 0.78)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Main title calligraphy
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#F5EBCE';
    ctx.font = `900 ${isEn() ? 78 : 104}px ${FONT_SERIF}`;
    ctx.fillText(t('titleMain'), 640, 186);

    // Cinnabar stamp next to title
    ctx.shadowBlur = 0;
    if (!isEn()) this._drawSeal(ctx, 886, 152, 46, '武');

    // Subtitle
    ctx.fillStyle = '#E0C07A';
    ctx.font = `600 ${isEn() ? 20 : 24}px ${FONT_SANS}`;
    ctx.fillText(t('titleSub'), 640, 258);
    ctx.restore();

    // 顶部左上边缘小挂件（不重要功能列到边上）：双人同屏 & 好友联机
    const drawDeskEdgePill = (id, x, y, w, lbl, fn) => {
      ctx.save();
      ctx.fillStyle = 'rgba(26, 18, 13, 0.78)';
      ctx.strokeStyle = 'rgba(204, 170, 108, 0.44)';
      ctx.lineWidth = 1.4;
      this._drawRoundRect(ctx, x, y, w, 38, 19);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(226, 212, 184, 0.88)';
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, x + w * 0.5, y + 19.5);
      ctx.restore();
      this._addBtn(id, x, y, w, 38, fn);
    };
    drawDeskEdgePill('mode_pvp', 36, 36, 114, `⚔ ${t('modePvp')}`, () => { game.setMode('pvp'); game.openSelect(); });
    drawDeskEdgePill('mode_online', 162, 36, 114, `🌐 ${t('modeOnline')}`, () => game.openLobby());

    // Helper: 斜切战帖路径 & 八角兵符路径
    const drawDeskChamfer = (x, y, w, h, cut = 18) => {
      ctx.beginPath();
      ctx.moveTo(x + cut, y); ctx.lineTo(x + w - cut, y); ctx.lineTo(x + w, y + cut);
      ctx.lineTo(x + w, y + h - cut); ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x + cut, y + h);
      ctx.lineTo(x, y + h - cut); ctx.lineTo(x, y + cut); ctx.closePath();
    };
    const drawDeskOctagon = (cx, cy, r) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 8) + i * (Math.PI / 4);
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.closePath();
    };

    // 第一梯队（中央双雄斜切战帖大卡）：每日名将挑战 & 绝境爬塔（6连胜）
    const towerDoneToday = game.isTowerClearedToday();
    const dailyBoss = game.getDailyGeneral(game.p1Id);
    const featY = 296, featW = 368, featH = 114, featGap = 28;
    const leftFeatX = 640 - featW - featGap * 0.5;
    const rightFeatX = 640 + featGap * 0.5;

    // 左大卡：每日名将挑战
    ctx.save();
    const dg = ctx.createLinearGradient(leftFeatX, featY, leftFeatX + featW, featY + featH);
    dg.addColorStop(0, towerDoneToday ? 'rgba(42,36,32,0.88)' : 'rgba(176, 44, 28, 0.96)');
    dg.addColorStop(1, towerDoneToday ? 'rgba(24,20,18,0.92)' : 'rgba(54, 16, 12, 0.96)');
    ctx.fillStyle = dg;
    ctx.strokeStyle = towerDoneToday ? 'rgba(150,140,120,0.4)' : '#FFE484';
    ctx.lineWidth = 2.6;
    drawDeskChamfer(leftFeatX, featY, featW, featH, 18);
    ctx.fill();
    ctx.stroke();
    drawGeneralPortrait(ctx, dailyBoss, leftFeatX + 58, featY + featH * 0.5, 36, 1, false);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = towerDoneToday ? '#B5AC9A' : '#FFE68A';
    ctx.font = `900 13px ${FONT_SANS}`;
    ctx.fillText(towerDoneToday ? '✓ 今日挑战已完成' : '★ 核心玩法 · 每日名将挑战', leftFeatX + 106, featY + 18);
    ctx.fillStyle = '#FFF7E4';
    ctx.font = `900 24px ${FONT_SERIF}`;
    ctx.fillText(`${dailyBoss.name} · ${dailyBoss.courtesy || '镇守名将'}`, leftFeatX + 106, featY + 42);
    ctx.fillStyle = '#FADCA0';
    ctx.font = `600 13.5px ${FONT_SANS}`;
    ctx.fillText(towerDoneToday ? '明日零点刷新 · 可前往绝境爬塔' : '连破2关 · 必得绝世战甲 / 神兵皮肤', leftFeatX + 106, featY + 78);
    ctx.restore();
    if (!towerDoneToday) {
      this._addBtn('mode_tower', leftFeatX, featY, featW, featH, () => {
        game.setMode('tower');
        game.openSelect();
      });
    }

    // 右大卡：绝境爬塔（6连胜赢终极皮肤 · 每日24点刷新，通关后变暗黑不可再点）
    const gauntletDoneToday = game.isGauntletClearedToday();
    ctx.save();
    const gg = ctx.createLinearGradient(rightFeatX, featY, rightFeatX + featW, featY + featH);
    if (gauntletDoneToday) {
      gg.addColorStop(0, 'rgba(38, 34, 38, 0.88)');
      gg.addColorStop(1, 'rgba(20, 18, 22, 0.94)');
    } else {
      gg.addColorStop(0, 'rgba(130, 44, 198, 0.96)');
      gg.addColorStop(1, 'rgba(38, 14, 68, 0.96)');
    }
    ctx.fillStyle = gg;
    ctx.strokeStyle = gauntletDoneToday ? 'rgba(140, 134, 148, 0.40)' : '#F0B6FF';
    ctx.lineWidth = 2.6;
    drawDeskChamfer(rightFeatX, featY, featW, featH, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = gauntletDoneToday ? 'rgba(28, 26, 30, 0.88)' : 'rgba(24, 10, 42, 0.88)';
    ctx.strokeStyle = gauntletDoneToday ? 'rgba(140, 134, 148, 0.45)' : '#E890FF';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(rightFeatX + 58, featY + featH * 0.5, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = gauntletDoneToday ? '#96909C' : '#F2C6FF';
    ctx.font = `900 26px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gauntletDoneToday ? '✓' : '巅', rightFeatX + 58, featY + featH * 0.5 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = gauntletDoneToday ? '#A8A2AE' : '#F2B8FF';
    ctx.font = `900 13px ${FONT_SANS}`;
    ctx.fillText(gauntletDoneToday ? '✓ 今日爬塔已通关' : '🏔 至尊挑战 · 绝境爬塔（6连胜）', rightFeatX + 106, featY + 18);
    ctx.fillStyle = gauntletDoneToday ? '#C6C0CC' : '#FFF5FF';
    ctx.font = `900 24px ${FONT_SERIF}`;
    ctx.fillText(gauntletDoneToday ? '明日 0 点刷新' : '六重险关 · 夺终极神装', rightFeatX + 106, featY + 42);
    ctx.fillStyle = gauntletDoneToday ? '#8A8490' : '#DFB8F2';
    ctx.font = `600 13.5px ${FONT_SANS}`;
    ctx.fillText(gauntletDoneToday ? '今日终极挑战已完成，明日再战' : '前4关单局 · 后2关BO3 · 满胜解锁', rightFeatX + 106, featY + 78);
    ctx.restore();
    if (!gauntletDoneToday) {
      this._addBtn('mode_gauntlet', rightFeatX, featY, featW, featH, () => {
        game.setMode('gauntlet');
        game.openSelect();
      });
    }

    // 第二梯队（异形古风器物徽章）：八角兵符「演武」 & 鎏金双环玉璧「宝阁」（已去除冗余选将按钮！）
    const sp = game.getTotalSkinProgress();
    const bCy = 524, bR = 62;
    const lBx = 520, rBx = 760;

    // 左：八角兵符「演武」
    ctx.save();
    const oG = ctx.createRadialGradient(lBx, bCy - 10, 8, lBx, bCy, bR);
    oG.addColorStop(0, 'rgba(92, 58, 28, 0.96)');
    oG.addColorStop(1, 'rgba(30, 20, 13, 0.96)');
    ctx.fillStyle = oG;
    ctx.strokeStyle = '#E8BE68';
    ctx.lineWidth = 2.4;
    drawDeskOctagon(lBx, bCy, bR);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 228, 148, 0.36)';
    ctx.lineWidth = 1.2;
    drawDeskOctagon(lBx, bCy, bR - 8);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 24px ${FONT_SERIF}`;
    ctx.fillText('演武', lBx, bCy - 8);
    ctx.fillStyle = '#D8C296';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillText('人机对决', lBx, bCy + 20);
    ctx.restore();
    this._addBtn('mode_ai', lBx - bR, bCy - bR, bR * 2, bR * 2, () => {
      game.setMode('ai');
      game.openSelect();
    });

    // 右：圆形玉璧「宝阁」
    ctx.save();
    const cG = ctx.createRadialGradient(rBx, bCy - 10, 8, rBx, bCy, bR);
    cG.addColorStop(0, 'rgba(62, 54, 34, 0.96)');
    cG.addColorStop(1, 'rgba(24, 18, 12, 0.96)');
    ctx.fillStyle = cG;
    ctx.strokeStyle = '#E8BE68';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(rBx, bCy, bR - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 228, 148, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(rBx, bCy, bR - 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 24px ${FONT_SERIF}`;
    ctx.fillText('宝阁', rBx, bCy - 8);
    ctx.fillStyle = '#D8C296';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.fillText(`${sp.unlocked}/${sp.total} 收藏`, rBx, bCy + 20);
    ctx.restore();
    this._addBtn('open_skins_title', rBx - bR, bCy - bR, bR * 2, bR * 2, () => game.openSkins(game.p1Id));

    // Language toggle pill (EN / 中文) next to Mute button
    ctx.save();
    ctx.fillStyle = 'rgba(30, 22, 16, 0.84)';
    ctx.strokeStyle = '#E5BE6E';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, 1084, 36, 92, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE69A';
    ctx.font = `700 17px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isEn() ? '中文' : 'EN', 1130, 58);
    ctx.restore();
    this._addBtn('lang_toggle', 1084, 36, 92, 44, () => {
      toggleLang();
      game.sfx.click();
    });

    // Mute button top right
    this._drawMuteButton(ctx, game, 1188, 36);

    // Bottom info strip
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(232, 220, 196, 0.8)';
    ctx.font = `500 17px ${FONT_SANS}`;
    const rec = game.stats.matches > 0
      ? (isEn() ? `Record: ${game.stats.wins}W / ${game.stats.matches}M   ·   ` : `累计战绩：${game.stats.wins} 胜 / ${game.stats.matches} 战   ·   `)
      : '';
    ctx.fillText(`${rec}${t('footerTag')}`, 640, 668);
    ctx.restore();
  }

  _renderTitlePortrait(ctx, game, W = 420, H = 824) {
    const activeWeather = game.weather || getStageDefaultWeather(game.stage);
    // 1. 全屏沉稳暗墨底 + 电影级国潮水墨《名将破阵》双雄对峙主视觉原画（彻底告别门童小人！）
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#140F0C');
    bg.addColorStop(0.55, '#120D0A');
    bg.addColorStop(1, '#0B0806');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const titleArt = getTitleArtImage();
    if (titleArt) {
      const iw = titleArt.naturalWidth || titleArt.width || 576;
      const ih = titleArt.naturalHeight || titleArt.height || 768;
      // 完整收纳双雄交锋于标题与战帖大卡之间的黄金视觉区
      const scaleW = (W * 1.06) / iw;
      const dw = iw * scaleW;
      const dh = ih * scaleW;
      const dx = (W - dw) * 0.5;
      const dy = Math.min(18, Math.round(H * 0.015));
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(titleArt, dx, dy, dw, dh);
      // 顶部与底部柔和暗墨渐隐融合，让标题耀眼、大卡沉稳、画面无任何接缝
      const topFade = ctx.createLinearGradient(0, 0, 0, Math.round(H * 0.24));
      topFade.addColorStop(0, 'rgba(12, 9, 7, 0.72)');
      topFade.addColorStop(0.65, 'rgba(12, 9, 7, 0.22)');
      topFade.addColorStop(1, 'rgba(12, 9, 7, 0)');
      ctx.fillStyle = topFade;
      ctx.fillRect(0, 0, W, Math.round(H * 0.24));

      const botFade = ctx.createLinearGradient(0, dy + dh * 0.62, 0, H);
      botFade.addColorStop(0, 'rgba(12, 9, 7, 0)');
      botFade.addColorStop(0.45, 'rgba(12, 9, 7, 0.78)');
      botFade.addColorStop(1, 'rgba(10, 7, 6, 0.96)');
      ctx.fillStyle = botFade;
      ctx.fillRect(0, dy + dh * 0.60, W, H - (dy + dh * 0.60));
      ctx.restore();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.clip();
      const bgScale = H / WORLD.height;
      const bgOx = (W - WORLD.width * bgScale) * 0.5;
      ctx.translate(bgOx, 0);
      ctx.scale(bgScale, bgScale);
      drawStageBackground(ctx, game.stage, game.globalTime, game.ambient, { weather: activeWeather });
      ctx.restore();
    }

    // Top-left Minor Mode Edge Pills (不重要的功能列到左上边缘，与右上 EN/音效 对称，绝不抢主视觉！)
    const drawEdgeMiniPill = (id, x, y, w, lbl, fn) => {
      ctx.save();
      ctx.fillStyle = 'rgba(22, 16, 12, 0.76)';
      ctx.strokeStyle = 'rgba(196, 164, 108, 0.44)';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, x, y, w, 28, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(222, 208, 180, 0.88)';
      ctx.font = `600 11px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, x + w * 0.5, y + 14.5);
      ctx.restore();
      this._addBtn(id, x, y, w, 28, fn);
    };
    drawEdgeMiniPill('mode_pvp', 12, 16, 62, '⚔ 同屏', () => { game.setMode('pvp'); game.openSelect(); });
    drawEdgeMiniPill('mode_online', 78, 16, 62, '🌐 联机', () => game.openLobby());

    // Top-right Language & Mute controls
    ctx.save();
    ctx.fillStyle = 'rgba(26, 18, 13, 0.80)';
    ctx.strokeStyle = 'rgba(229, 190, 110, 0.58)';
    ctx.lineWidth = 1.3;
    this._drawRoundRect(ctx, W - 122, 16, 50, 28, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE69A';
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isEn() ? '中文' : 'EN', W - 97, 30.5);
    ctx.restore();
    this._addBtn('lang_toggle', W - 122, 16, 50, 28, () => {
      toggleLang();
      game.sfx.click();
    });

    ctx.save();
    ctx.fillStyle = 'rgba(26, 18, 13, 0.80)';
    ctx.strokeStyle = 'rgba(229, 190, 110, 0.58)';
    ctx.lineWidth = 1.3;
    this._drawRoundRect(ctx, W - 66, 16, 54, 28, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = game.sfx.muted ? '#B8A890' : '#FFE69A';
    ctx.font = `700 11.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.sfx.muted ? t('muted') : t('sound'), W - 39, 30.5);
    ctx.restore();
    this._addBtn('mute_title', W - 66, 16, 54, 28, () => game.sfx.toggleMute());

    // Golden floating sparks for live cinematic atmosphere
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const px = ((i * 67 + game.globalTime * (14 + (i % 4) * 5)) % (W + 40)) - 20;
      const py = ((i * 53 + Math.sin(game.globalTime * 1.4 + i) * 18 + game.globalTime * 9) % (H * 0.65));
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(game.globalTime * 2.5 + i);
      ctx.fillStyle = i % 3 === 0 ? '#FFE68A' : '#FFB964';
      ctx.beginPath();
      ctx.arc(px, py, 1.5 + (i % 3) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Heroic Calligraphy Title & Ancient Scroll Crest
    const titleY = Math.max(82, Math.round(H * 0.108));
    ctx.save();
    const tGlow = ctx.createRadialGradient(W * 0.5, titleY, 10, W * 0.5, titleY, 145);
    tGlow.addColorStop(0, 'rgba(229, 190, 110, 0.24)');
    tGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = tGlow;
    ctx.beginPath();
    ctx.arc(W * 0.5, titleY, 145, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(229, 190, 110, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(W * 0.5 - 135, titleY - 34);
    ctx.lineTo(W * 0.5 + 135, titleY - 34);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#140B06';
    ctx.lineWidth = 7.5;
    ctx.font = `900 ${isEn() ? 38 : 52}px ${FONT_SERIF}`;
    ctx.strokeText(t('titleMain'), W * 0.5 - (isEn() ? 0 : 12), titleY);
    const titleGrad = ctx.createLinearGradient(0, titleY - 26, 0, titleY + 26);
    titleGrad.addColorStop(0, '#FFFDF0');
    titleGrad.addColorStop(0.55, '#FFE292');
    titleGrad.addColorStop(1, '#D49A3E');
    ctx.fillStyle = titleGrad;
    ctx.fillText(t('titleMain'), W * 0.5 - (isEn() ? 0 : 12), titleY);
    if (!isEn()) this._drawSeal(ctx, W * 0.5 + 118, titleY - 12, 26, '武');

    ctx.fillStyle = '#F2D694';
    ctx.font = `700 ${isEn() ? 12.5 : 13.5}px ${FONT_SANS}`;
    ctx.fillText(t('titleSub'), W * 0.5, titleY + 36);
    ctx.restore();

    // 2.5 双雄主视觉下方预留开阔视窗，不绘制几何门童小人！
    const dailyY = Math.max(362, Math.round(H * 0.478));

    // Helper: 古风斜切战帖 / 令牌异形路径（切角+顶部燕尾，告别呆板长方形！）
    const drawChamferCardPath = (x, y, w, h, cut = 18) => {
      ctx.beginPath();
      ctx.moveTo(x + cut, y);
      ctx.lineTo(x + w - cut, y);
      ctx.lineTo(x + w, y + cut);
      ctx.lineTo(x + w, y + h - cut);
      ctx.lineTo(x + w - cut, y + h);
      ctx.lineTo(x + cut, y + h);
      ctx.lineTo(x, y + h - cut);
      ctx.lineTo(x, y + cut);
      ctx.closePath();
    };

    // 3. 第一重要（中央绝对主角 · 左右双雄斜切古风战帖大卡）：每日名将挑战 & 绝境爬塔（均每日24点刷新，通关变暗黑锁定）
    const padX = 16;
    const cardGap = 12;
    const heroCardW = Math.floor((W - padX * 2 - cardGap) / 2);
    const heroCardH = Math.min(200, Math.max(176, Math.round(H * 0.252)));
    const towerDoneToday = game.isTowerClearedToday();
    const gauntletDoneToday = game.isGauntletClearedToday();
    const dailyBoss = game.getDailyGeneral(game.p1Id);
    const pulse = 0.5 + 0.5 * Math.sin(game.globalTime * 3.2);

    // 左雄大卡：每日名将挑战
    const lx = padX;
    ctx.save();
    const dGrad = ctx.createLinearGradient(lx, dailyY, lx + heroCardW, dailyY + heroCardH);
    if (towerDoneToday) {
      dGrad.addColorStop(0, 'rgba(34, 30, 28, 0.94)');
      dGrad.addColorStop(1, 'rgba(16, 14, 14, 0.97)');
    } else {
      dGrad.addColorStop(0, 'rgba(176, 44, 28, 0.96)');
      dGrad.addColorStop(0.55, 'rgba(104, 26, 18, 0.96)');
      dGrad.addColorStop(1, 'rgba(46, 14, 12, 0.98)');
    }
    ctx.fillStyle = dGrad;
    ctx.strokeStyle = towerDoneToday ? 'rgba(120, 114, 108, 0.42)' : '#FFE484';
    ctx.lineWidth = 2.4;
    if (!towerDoneToday) {
      ctx.shadowColor = `rgba(255, 174, 68, ${0.28 + pulse * 0.22})`;
      ctx.shadowBlur = 16;
    }
    drawChamferCardPath(lx, dailyY, heroCardW, heroCardH, 16);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 内部鎏金细框线
    ctx.strokeStyle = towerDoneToday ? 'rgba(120,114,108,0.18)' : 'rgba(255, 228, 132, 0.34)';
    ctx.lineWidth = 1.0;
    drawChamferCardPath(lx + 5, dailyY + 5, heroCardW - 10, heroCardH - 10, 12);
    ctx.stroke();

    // 顶部角标丝带
    ctx.fillStyle = towerDoneToday ? '#3E3A36' : '#E8AE3C';
    this._drawRoundRect(ctx, lx + heroCardW * 0.5 - 46, dailyY - 9, 92, 20, 10);
    ctx.fill();
    ctx.fillStyle = towerDoneToday ? '#A8A096' : '#1E1108';
    ctx.font = `900 10.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(towerDoneToday ? '✓ 今日已通关' : '★ 每日名将', lx + heroCardW * 0.5, dailyY + 1);

    // 居中守关名将大头像 + 鎏金光环（通关变暗灰）
    const dAvY = dailyY + 54;
    ctx.save();
    if (towerDoneToday) ctx.filter = 'grayscale(100%) brightness(0.45)';
    ctx.strokeStyle = towerDoneToday ? 'rgba(130,124,118,0.4)' : '#FFE484';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(lx + heroCardW * 0.5, dAvY, 34, 0, Math.PI * 2);
    ctx.stroke();
    drawGeneralPortrait(ctx, dailyBoss, lx + heroCardW * 0.5, dAvY, 31, 1, false);
    ctx.restore();

    ctx.fillStyle = towerDoneToday ? '#9E968C' : '#FFF7E2';
    ctx.font = `900 19px ${FONT_SERIF}`;
    ctx.fillText(dailyBoss.name, lx + heroCardW * 0.5, dailyY + 104);

    ctx.fillStyle = towerDoneToday ? '#78726A' : '#FAD896';
    ctx.font = `600 11px ${FONT_SANS}`;
    ctx.fillText(towerDoneToday ? '明日24点更新' : '连破2关 · 必得皮肤', lx + heroCardW * 0.5, dailyY + 126);

    // 底部玉印行动按钮
    if (!towerDoneToday) {
      const btnY = dailyY + heroCardH - 38;
      const bGrad = ctx.createLinearGradient(lx + 22, btnY, lx + heroCardW - 22, btnY + 26);
      bGrad.addColorStop(0, '#FFE484');
      bGrad.addColorStop(1, '#E0A434');
      ctx.fillStyle = bGrad;
      this._drawRoundRect(ctx, lx + 24, btnY, heroCardW - 48, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#241208';
      ctx.font = `900 12.5px ${FONT_SANS}`;
      ctx.fillText('立即挑战 →', lx + heroCardW * 0.5, btnY + 13.5);
    } else {
      const btnY = dailyY + heroCardH - 38;
      ctx.fillStyle = 'rgba(28, 26, 24, 0.85)';
      ctx.strokeStyle = 'rgba(110, 104, 98, 0.35)';
      ctx.lineWidth = 1;
      this._drawRoundRect(ctx, lx + 24, btnY, heroCardW - 48, 26, 13);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7E7870';
      ctx.font = `700 11.5px ${FONT_SANS}`;
      ctx.fillText('明日 0 点开放', lx + heroCardW * 0.5, btnY + 13.5);
    }
    ctx.restore();
    if (!towerDoneToday) {
      this._addBtn('mode_tower_card', lx, dailyY, heroCardW, heroCardH, () => {
        game.setMode('tower');
        game.openSelect();
      });
    }

    // 右雄大卡：绝境爬塔（6连胜赢终极皮肤 · 通关变暗黑不可再点）
    const rx = padX + heroCardW + cardGap;
    ctx.save();
    const gGrad = ctx.createLinearGradient(rx, dailyY, rx + heroCardW, dailyY + heroCardH);
    if (gauntletDoneToday) {
      gGrad.addColorStop(0, 'rgba(32, 30, 34, 0.94)');
      gGrad.addColorStop(1, 'rgba(15, 14, 18, 0.97)');
    } else {
      gGrad.addColorStop(0, 'rgba(134, 46, 206, 0.96)');
      gGrad.addColorStop(0.55, 'rgba(72, 24, 122, 0.96)');
      gGrad.addColorStop(1, 'rgba(30, 12, 54, 0.98)');
    }
    ctx.fillStyle = gGrad;
    ctx.strokeStyle = gauntletDoneToday ? 'rgba(120, 114, 128, 0.42)' : '#F0B6FF';
    ctx.lineWidth = 2.4;
    if (!gauntletDoneToday) {
      ctx.shadowColor = `rgba(208, 124, 255, ${0.30 + pulse * 0.24})`;
      ctx.shadowBlur = 16;
    }
    drawChamferCardPath(rx, dailyY, heroCardW, heroCardH, 16);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = gauntletDoneToday ? 'rgba(120,114,128,0.18)' : 'rgba(240, 182, 255, 0.34)';
    ctx.lineWidth = 1.0;
    drawChamferCardPath(rx + 5, dailyY + 5, heroCardW - 10, heroCardH - 10, 12);
    ctx.stroke();

    // 顶部角标丝带
    ctx.fillStyle = gauntletDoneToday ? '#3C3842' : '#D986FF';
    this._drawRoundRect(ctx, rx + heroCardW * 0.5 - 46, dailyY - 9, 92, 20, 10);
    ctx.fill();
    ctx.fillStyle = gauntletDoneToday ? '#A6A0AE' : '#1E0830';
    ctx.font = `900 10.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gauntletDoneToday ? '✓ 今日已通关' : '🏔 至尊爬塔', rx + heroCardW * 0.5, dailyY + 1);

    // 居中双环星辰「巅」字浮雕纹章
    const gAvY = dailyY + 54;
    if (!gauntletDoneToday) {
      ctx.save();
      ctx.translate(rx + heroCardW * 0.5, gAvY);
      ctx.rotate(game.globalTime * 0.45);
      ctx.strokeStyle = 'rgba(242, 194, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.fillStyle = gauntletDoneToday ? 'rgba(22, 20, 26, 0.90)' : 'rgba(28, 10, 48, 0.90)';
    ctx.strokeStyle = gauntletDoneToday ? 'rgba(120, 114, 128, 0.45)' : '#F2C0FF';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(rx + heroCardW * 0.5, gAvY, 29, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = gauntletDoneToday ? '#888290' : '#FFF2FF';
    ctx.font = `900 24px ${FONT_SERIF}`;
    ctx.fillText(gauntletDoneToday ? '✓' : '巅', rx + heroCardW * 0.5, gAvY + 1);

    ctx.fillStyle = gauntletDoneToday ? '#9E98A6' : '#FFF4FF';
    ctx.font = `900 19px ${FONT_SERIF}`;
    ctx.fillText('绝境爬塔', rx + heroCardW * 0.5, dailyY + 104);

    ctx.fillStyle = gauntletDoneToday ? '#787280' : '#E4BEFA';
    ctx.font = `600 11px ${FONT_SANS}`;
    ctx.fillText(gauntletDoneToday ? '明日24点更新' : '6连胜 · 夺终极神装', rx + heroCardW * 0.5, dailyY + 126);

    const gBtnY = dailyY + heroCardH - 38;
    if (!gauntletDoneToday) {
      const gbGrad = ctx.createLinearGradient(rx + 22, gBtnY, rx + heroCardW - 22, gBtnY + 26);
      gbGrad.addColorStop(0, '#F6C8FF');
      gbGrad.addColorStop(1, '#C56CE8');
      ctx.fillStyle = gbGrad;
      this._drawRoundRect(ctx, rx + 24, gBtnY, heroCardW - 48, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#200834';
      ctx.font = `900 12.5px ${FONT_SANS}`;
      ctx.fillText('登塔破阵 →', rx + heroCardW * 0.5, gBtnY + 13.5);
    } else {
      ctx.fillStyle = 'rgba(26, 24, 30, 0.85)';
      ctx.strokeStyle = 'rgba(110, 104, 118, 0.35)';
      ctx.lineWidth = 1;
      this._drawRoundRect(ctx, rx + 24, gBtnY, heroCardW - 48, 26, 13);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7E7886';
      ctx.font = `700 11.5px ${FONT_SANS}`;
      ctx.fillText('明日 0 点开放', rx + heroCardW * 0.5, gBtnY + 13.5);
    }
    ctx.restore();
    if (!gauntletDoneToday) {
      this._addBtn('mode_gauntlet', rx, dailyY, heroCardW, heroCardH, () => {
        game.setMode('gauntlet');
        game.openSelect();
      });
    }

    // 4. 次重要（中下方 · 两枚异形古风器物徽章：八角青铜兵符「人机演武」 & 鎏金双环玉璧「名将宝阁」，告别长方形！）
    const sp = game.getTotalSkinProgress();
    const badgeCy = dailyY + heroCardH + Math.max(66, Math.round((H - (dailyY + heroCardH) - 34) * 0.50));
    const badgeR = 46;
    const leftBadgeX = W * 0.30;
    const rightBadgeX = W * 0.70;

    // 左徽章：八角青铜兵符 —— 人机演武（点击直接进点将台选将演武）
    const drawOctagon = (cx, cy, r) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 8) + i * (Math.PI / 4);
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    ctx.save();
    const octG = ctx.createRadialGradient(leftBadgeX, badgeCy - 8, 6, leftBadgeX, badgeCy, badgeR);
    octG.addColorStop(0, 'rgba(92, 58, 28, 0.96)');
    octG.addColorStop(1, 'rgba(32, 22, 14, 0.96)');
    ctx.fillStyle = octG;
    ctx.strokeStyle = '#E8BE68';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(232, 190, 104, 0.30)';
    ctx.shadowBlur = 12;
    drawOctagon(leftBadgeX, badgeCy, badgeR);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 228, 148, 0.36)';
    ctx.lineWidth = 1.1;
    drawOctagon(leftBadgeX, badgeCy, badgeR - 6);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 19px ${FONT_SERIF}`;
    ctx.fillText('演武', leftBadgeX, badgeCy - 6);
    ctx.fillStyle = '#D8C296';
    ctx.font = `600 10.5px ${FONT_SANS}`;
    ctx.fillText('人机对决', leftBadgeX, badgeCy + 16);
    ctx.restore();
    this._addBtn('mode_ai', leftBadgeX - badgeR, badgeCy - badgeR, badgeR * 2, badgeR * 2, () => {
      game.setMode('ai');
      game.openSelect();
    });

    // 右徽章：鎏金双环圆形玉璧 —— 名将宝阁
    ctx.save();
    const orbG = ctx.createRadialGradient(rightBadgeX, badgeCy - 8, 6, rightBadgeX, badgeCy, badgeR);
    orbG.addColorStop(0, 'rgba(62, 54, 34, 0.96)');
    orbG.addColorStop(1, 'rgba(24, 18, 12, 0.96)');
    ctx.fillStyle = orbG;
    ctx.strokeStyle = '#E8BE68';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(232, 190, 104, 0.28)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(rightBadgeX, badgeCy, badgeR - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 228, 148, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(rightBadgeX, badgeCy, badgeR - 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 19px ${FONT_SERIF}`;
    ctx.fillText('宝阁', rightBadgeX, badgeCy - 6);
    ctx.fillStyle = '#D8C296';
    ctx.font = `600 10.5px ${FONT_SANS}`;
    ctx.fillText(`${sp.unlocked}/${sp.total} 收藏`, rightBadgeX, badgeCy + 16);
    ctx.restore();
    this._addBtn('open_skins_title', rightBadgeX - badgeR, badgeCy - badgeR, badgeR * 2, badgeR * 2, () => {
      game.openSkins(game.p1Id);
    });

    // 5. Bottom Record Footer
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(210, 196, 168, 0.72)';
    ctx.font = `500 11.5px ${FONT_SANS}`;
    const rec = game.stats.matches > 0
      ? (isEn() ? `Record: ${game.stats.wins}W / ${game.stats.matches}M` : `累计战绩：${game.stats.wins} 胜 / ${game.stats.matches} 战`)
      : '18位历代名将 · 19大古战场 · 四维动态天象';
    ctx.fillText(rec, W * 0.5, H - 15);
    ctx.restore();
  }

  _renderSelectPortrait(ctx, game, W = 420, H = 824) {
    const activeWeather = game.weather || getStageDefaultWeather(game.stage);
    // 1. Full-bleed dark wood & ink backdrop with subtle top stage sky wash
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#22160F');
    bg.addColorStop(0.5, '#150F0B');
    bg.addColorStop(1, '#0D0907');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle live stage background strip at top behind hero card
    ctx.save();
    ctx.globalAlpha = 0.30;
    ctx.beginPath();
    ctx.rect(0, 0, W, 300);
    ctx.clip();
    const bgS = 300 / WORLD.height * 1.25;
    ctx.translate((W - WORLD.width * bgS) * 0.5, 0);
    ctx.scale(bgS, bgS);
    drawStageBackground(ctx, game.stage, game.globalTime, game.ambient, { weather: activeWeather });
    ctx.restore();

    const pad = 12;
    const innerW = W - pad * 2;

    // 2. Top Header Bar (y = 10 .. 48)
    ctx.save();
    ctx.fillStyle = 'rgba(34, 24, 17, 0.92)';
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.58)';
    ctx.lineWidth = 1.5;
    this._drawRoundRect(ctx, pad, 10, 66, 34, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F5E7C8';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('← 返回', pad + 33, 27);
    this._addBtn('back_title', pad, 10, 66, 34, () => {
      game.screen = 'title';
      game.sfx.click();
    });

    ctx.fillStyle = '#FFE69A';
    ctx.font = `900 22px ${FONT_SERIF}`;
    ctx.fillText('点将台', W * 0.5 - 24, 27);
    this._drawSeal(ctx, W * 0.5 + 22, 14, 24, '兵');

    // Armory button top-right
    ctx.fillStyle = 'rgba(46, 32, 18, 0.92)';
    ctx.strokeStyle = '#E5BE6E';
    this._drawRoundRect(ctx, W - pad - 96, 10, 96, 34, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE69A';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillText(`✦ ${t('skinPreviewBtn')}`, W - pad - 48, 27);
    const isSinglePick = game.mode === 'tower' || game.mode === 'gauntlet';
    this._addBtn('select_open_skins', W - pad - 96, 10, 96, 34, () => game.openSkins(game.selectTarget === 0 || isSinglePick ? game.p1Id : game.p2Id));
    ctx.restore();

    // 3. P1 / P2 Picker Tabs + Random Toggles + Daily/Gauntlet Mode Badge (y = 52 .. 90)
    const p1Label = game.p1Random ? '🎲随机' : GENERAL_MAP[game.p1Id].name;
    const p2Label = game.p2Random ? '🎲随机' : GENERAL_MAP[game.p2Id].name;
    const tabH = 34;
    const tabY = 52;
    if (isSinglePick) {
      ctx.save();
      ctx.fillStyle = game.mode === 'gauntlet' ? '#9C42D6' : '#D4A544';
      ctx.strokeStyle = game.mode === 'gauntlet' ? '#F5C4FF' : '#FFF2CC';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, pad, tabY, 178, tabH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = game.mode === 'gauntlet' ? '#FFF6FF' : '#1A120C';
      ctx.font = `800 14px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(game.mode === 'gauntlet' ? `🏔 爬塔出战：${p1Label}` : `出战：${p1Label}`, pad + 89, tabY + 17);

      ctx.fillStyle = game.p1Random ? '#FFE484' : 'rgba(34, 26, 20, 0.9)';
      ctx.strokeStyle = '#E5BE6E';
      this._drawRoundRect(ctx, pad + 184, tabY, 64, tabH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = game.p1Random ? '#1A120C' : '#FFE484';
      ctx.font = `700 13px ${FONT_SANS}`;
      ctx.fillText('🎲随机', pad + 216, tabY + 17);
      ctx.restore();
      this._addBtn('rand_p1', pad + 184, tabY, 64, tabH, () => game.toggleRandomP1());
    } else {
      const tabs = [
        { idx: 0, label: `我方:${p1Label}`, x: pad, col: '#D4A544', isRand: game.p1Random, onRand: () => game.toggleRandomP1() },
        { idx: 1, label: `对手:${p2Label}`, x: pad + 144, col: '#C9443C', isRand: game.p2Random, onRand: () => game.toggleRandomP2() },
      ];
      tabs.forEach((tb) => {
        const act = game.selectTarget === tb.idx;
        ctx.save();
        ctx.fillStyle = act ? tb.col : 'rgba(34, 26, 20, 0.90)';
        ctx.strokeStyle = act ? '#FFF2CC' : 'rgba(212, 165, 68, 0.42)';
        ctx.lineWidth = 1.6;
        this._drawRoundRect(ctx, tb.x, tabY, 96, tabH, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = act ? '#1A120C' : '#E8DCC6';
        ctx.font = `800 12.5px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tb.label, tb.x + 48, tabY + 17);

        ctx.fillStyle = tb.isRand ? '#FFE484' : 'rgba(34, 26, 20, 0.90)';
        ctx.strokeStyle = '#E5BE6E';
        this._drawRoundRect(ctx, tb.x + 99, tabY, 40, tabH, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = tb.isRand ? '#1A120C' : '#FFE484';
        ctx.font = `700 13px ${FONT_SANS}`;
        ctx.fillText('🎲', tb.x + 119, tabY + 17);
        ctx.restore();
        this._addBtn(`tab_${tb.idx}`, tb.x, tabY, 96, tabH, () => { game.selectTarget = tb.idx; game.sfx.click(); });
        this._addBtn(`rand_p${tb.idx + 1}`, tb.x + 99, tabY, 40, tabH, tb.onRand);
      });
    }

    // Tower / Gauntlet quick toggle at right of tab row
    const towerDoneToday = game.isTowerClearedToday();
    const isTower = game.mode === 'tower' && !towerDoneToday;
    ctx.save();
    ctx.fillStyle = game.mode === 'gauntlet' ? '#7E2BB8' : towerDoneToday ? 'rgba(38,34,30,0.75)' : isTower ? '#C93C28' : 'rgba(34, 26, 20, 0.9)';
    ctx.strokeStyle = game.mode === 'gauntlet' ? '#F2B8FF' : towerDoneToday ? 'rgba(150,140,120,0.4)' : '#FFE484';
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, W - pad - 104, tabY, 104, tabH, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = towerDoneToday && game.mode !== 'gauntlet' ? '#9E9484' : '#FFF4D4';
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.mode === 'gauntlet' ? '🏔 6关爬塔' : (towerDoneToday ? '今日已通' : (isTower ? '★ 每日名将' : '每日名将')), W - pad - 52, tabY + 17);
    ctx.restore();
    if (!towerDoneToday || game.mode === 'gauntlet') {
      this._addBtn('select_tower_toggle', W - pad - 104, tabY, 104, tabH, () => {
        if (game.mode === 'gauntlet') game.setMode('ai');
        else game.setMode(isTower ? 'ai' : 'tower');
        game.selectTarget = 0;
      });
    }

    // 4. Active Hero Dynamic Ancient Portrait Card (y = 94 .. 290)
    const activeId = (isSinglePick || game.selectTarget === 0) ? game.p1Id : game.p2Id;
    const previewSkinIdx = game.selectPreviewSkinIdx != null ? game.selectPreviewSkinIdx : game.getSelectedSkin(activeId);
    const activeGen = game.getGeneralWithSkin(activeId, previewSkinIdx);
    if (game.selectShowcaseId !== activeId) {
      game.selectShowcaseId = activeId;
      game.selectShowcaseTime = 0;
    }
    const showT = game.selectShowcaseTime || 0;
    const enterEase = 1 - Math.pow(1 - Math.min(1, showT / 0.36), 3);

    const cardY = 94, cardH = 234;
    const upperH = 184;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 14, 10, 0.92)';
    ctx.strokeStyle = activeGen.palette.accent || '#D4A544';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, pad, cardY, innerW, cardH, 12);
    ctx.fill();
    ctx.stroke();

    // Left: Dynamic Ancient Hero Showcase Bust (未获取皮肤彻底封印，不绘制任何原图与剪影!)
    const isPrevUnlocked = game.getUnlockedSkins(activeId).includes(previewSkinIdx);
    ctx.save();
    this._drawRoundRect(ctx, pad + 6, cardY + 6, 144, upperH - 12, 10);
    ctx.clip();
    if (!isPrevUnlocked) {
      this._drawSealedVault(
        ctx,
        pad + 6,
        cardY + 6,
        144,
        upperH - 12,
        '真容未启',
        previewSkinIdx === 3 ? '绝境爬塔解封' : '每日挑战解封',
        true
      );
    } else {
      const bustBg = ctx.createRadialGradient(pad + 78, cardY + 90, 8, pad + 78, cardY + 90, 92);
      bustBg.addColorStop(0, 'rgba(54, 34, 22, 0.92)');
      bustBg.addColorStop(1, 'rgba(12, 10, 10, 0.98)');
      ctx.fillStyle = bustBg;
      ctx.fillRect(pad + 6, cardY + 6, 144, upperH - 12);
      drawHeroShowcaseBust(ctx, activeGen, pad + 70, cardY + 118, 0.92 * (0.86 + 0.14 * enterEase), game.globalTime, 1);
    }
    ctx.restore();

    // Right: Crisp Large Hero Info, Stage Affinity, Radar & Quick Skin Pills
    const rx = pad + 160;
    const rw = innerW - 168;
    const arch = activeGen.archetype && ARCHETYPES[activeGen.archetype];
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFF5DF';
    ctx.font = `900 24px ${FONT_SERIF}`;
    ctx.fillText(activeGen.name, rx, cardY + 10);

    if (arch) {
      ctx.save();
      ctx.fillStyle = arch.color;
      this._drawRoundRect(ctx, rx + 90, cardY + 12, 48, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#140E0A';
      ctx.font = `800 12px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arch.name, rx + 114, cardY + 23);
      ctx.restore();
    }

    ctx.fillStyle = activeGen.palette.accent || '#E5C478';
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.fillText(`${activeGen.era || ''} · ${activeGen.weaponName}`, rx, cardY + 38);

    // Home & Weak Stage Affinity
    const homeSt = STAGE_MAP[activeGen.homeStage];
    const weakSt = STAGE_MAP[activeGen.weakStage];
    ctx.fillStyle = '#FFE078';
    ctx.font = `700 11px ${FONT_SANS}`;
    ctx.fillText(`★主:${homeSt ? homeSt.name : ''} | ▼劣:${weakSt ? weakSt.name : ''}`, rx, cardY + 56);

    // Synergy tag & Combo count
    const synInfo = activeGen.synergyType && SYNERGY_TYPES[activeGen.synergyType];
    const hitCount = (activeGen.combos && activeGen.combos.length) || 4;
    ctx.fillStyle = synInfo ? synInfo.color : '#D8C8A8';
    ctx.font = `700 10.5px ${FONT_SANS}`;
    ctx.fillText(`${hitCount}段连击 · ${synInfo ? synInfo.name : '名将连携'}`, rx, cardY + 74);

    // Historical courtesy title on left of hexagon radar
    if (activeGen.courtesy) {
      ctx.fillStyle = '#C9B99B';
      ctx.font = `600 10.5px ${FONT_SERIF}`;
      ctx.fillText(`「${activeGen.courtesy}」`, rx, cardY + 93);
    }

    // Draw 6-axis Hexagon Radar Chart cleanly on right without touching top badge or skin buttons
    if (activeGen.radar) {
      this._drawHexRadar(ctx, rx + rw - 36, cardY + 77, 18.5, activeGen.radar, activeGen.palette.glow || '#E5BE6E');
    }

    // Quick 4-skin 2x2 selector grid inside right panel (sy = cardY + 120 .. 180，完整显示皮肤全称不截断!)
    const unlockedSkins = game.getUnlockedSkins(activeId);
    const selSkin = game.getSelectedSkin(activeId);
    const sw = Math.floor((rw - 5) / 2);
    const sh = 27;
    [0, 1, 2, 3].forEach((si) => {
      const sInfo = getSkinInfo(activeId, si);
      const unl = unlockedSkins.includes(si);
      const isEq = selSkin === si;
      const isPrev = previewSkinIdx === si;
      const sCol = si % 2;
      const sRow = Math.floor(si / 2);
      const sx = rx + sCol * (sw + 5);
      const sy = cardY + 120 + sRow * (sh + 4);
      ctx.save();
      ctx.fillStyle = isPrev ? 'rgba(212, 165, 68, 0.34)' : 'rgba(28, 20, 16, 0.88)';
      ctx.strokeStyle = isEq ? '#8FF0A4' : isPrev ? '#FFE484' : unl ? sInfo.tier.color : 'rgba(130, 120, 106, 0.35)';
      ctx.lineWidth = isPrev ? 1.8 : 1.1;
      this._drawRoundRect(ctx, sx, sy, sw, sh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isPrev ? '#FFF6D8' : unl ? '#E8DCC6' : '#8A7E70';
      const label = unl ? sInfo.name : `🔒${sInfo.name}`;
      ctx.font = `700 ${label.length > 6 ? 9 : 10}px ${FONT_SANS}`;
      ctx.fillText(label, sx + sw * 0.5, sy + sh * 0.5 + 0.5);
      ctx.restore();
      if (unl) {
        this._addBtn(`sel_skin_${si}`, sx, sy, sw, sh, () => {
          game.setSelectedSkin(activeId, si);
          game.setSelectPreviewSkin(si);
        });
      } else {
        this._addBtn(`sel_skin_view_${si}`, sx, sy, sw, sh, () => {
          game.setSelectPreviewSkin(si);
        });
      }
    });

    // Bottom Full-Width Hero Biography Strip (通栏完整显示全部武将简介，零省略号!)
    const bioTop = cardY + upperH;
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad + 10, bioTop);
    ctx.lineTo(pad + innerW - 10, bioTop);
    ctx.stroke();

    const bio = activeGen.bio || '';
    ctx.fillStyle = '#D8CBB2';
    ctx.font = `500 11px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const bioLines = this._wrapTextLines(ctx, bio, innerW - 22, 3);
    const bioLineH = bioLines.length >= 3 ? 13.5 : 16;
    const bioBlockH = bioLines.length * bioLineH;
    const bioStartY = bioTop + Math.max(4, Math.floor((cardH - upperH - bioBlockH) * 0.5));
    bioLines.forEach((ln, li) => {
      ctx.fillText(ln, pad + 11, bioStartY + li * bioLineH);
    });
    ctx.restore();

    // 5. 18-Generals 6x3 Large Touch Grid (y = 298 .. 496)
    const gridY = cardY + cardH + 8;
    const cols = 6, rows = 3;
    const gGapX = 6, gGapY = 6;
    const gw = (innerW - gGapX * (cols - 1)) / cols;
    const gh = 62;
    GENERALS.forEach((g, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const gx = pad + col * (gw + gGapX);
      const gy = gridY + row * (gh + gGapY);
      const isP1 = game.p1Id === g.id;
      const isP2 = game.p2Id === g.id;
      ctx.save();
      ctx.fillStyle = isP1 || isP2 ? 'rgba(66, 48, 32, 0.96)' : 'rgba(26, 20, 16, 0.90)';
      ctx.strokeStyle = isP1 ? '#FFE484' : isP2 ? '#E05848' : 'rgba(212, 165, 68, 0.34)';
      ctx.lineWidth = isP1 || isP2 ? 2.4 : 1.2;
      this._drawRoundRect(ctx, gx, gy, gw, gh, 8);
      ctx.fill();
      ctx.stroke();

      drawGeneralPortrait(ctx, g, gx + gw * 0.5, gy + 21, 17, 1, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isP1 || isP2 ? '#FFF7DC' : '#E2D4BA';
      ctx.font = `700 11.5px ${FONT_SERIF}`;
      ctx.fillText(g.name, gx + gw * 0.5, gy + 49);

      if (isP1 || isP2) {
        ctx.fillStyle = isP1 ? '#E5B842' : '#D94436';
        this._drawRoundRect(ctx, gx + gw - 18, gy + 2, 16, 13, 3);
        ctx.fill();
        ctx.fillStyle = '#140E0A';
        ctx.font = `900 9px ${FONT_SANS}`;
        ctx.fillText(isP1 ? '我' : '敌', gx + gw - 10, gy + 8.5);
      }
      ctx.restore();
      this._addBtn(`gen_${g.id}`, gx, gy, gw, gh, () => {
        if (isSinglePick || game.selectTarget === 0) game.setP1(g.id);
        else game.setP2(g.id);
      });
    });

    // 6. Stage Selector Row + Weather + Difficulty (y = gridY + 3*62 + 2*6 + 10 .. H - 80)
    let curY = gridY + rows * gh + (rows - 1) * gGapY + 10;
    const pageSize = 3;
    const totalPages = Math.ceil(STAGES.length / pageSize);
    const curPage = ((game.stagePage || 0) % totalPages + totalPages) % totalPages;
    const pageStages = STAGES.slice(curPage * pageSize, curPage * pageSize + pageSize);

    // Stage row: ◀ | 3 Stage cards | ▶ | 🎲
    const stH = 42;
    const navW = 28;
    const stRandW = 54;
    const stCardW = (innerW - navW * 2 - stRandW - 16) / 3;
    const drawMiniNav = (id, nx, lbl, fn) => {
      ctx.save();
      ctx.fillStyle = 'rgba(34, 26, 20, 0.90)';
      ctx.strokeStyle = 'rgba(212, 165, 68, 0.45)';
      ctx.lineWidth = 1.4;
      this._drawRoundRect(ctx, nx, curY, navW, stH, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE49A';
      ctx.font = `700 13px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, nx + navW * 0.5, curY + stH * 0.5);
      ctx.restore();
      this._addBtn(id, nx, curY, navW, stH, fn);
    };
    drawMiniNav('stage_prev', pad, '◀', () => {
      game.stagePage = (curPage - 1 + totalPages) % totalPages;
      game.sfx.click();
    });

    pageStages.forEach((st, i) => {
      const sx = pad + navW + 4 + i * (stCardW + 4);
      const act = !game.stageRandom && game.stageId === st.id;
      const aff = getStageAffinity(activeGen, st.id);
      ctx.save();
      ctx.fillStyle = act ? 'rgba(204, 156, 56, 0.94)' : 'rgba(30, 22, 17, 0.90)';
      ctx.strokeStyle = act ? '#FFF4CE' : aff.status === 'home' ? '#FFE078' : aff.status === 'weak' ? '#F27A8A' : 'rgba(212, 165, 68, 0.36)';
      ctx.lineWidth = act || aff.status !== 'neutral' ? 1.8 : 1.2;
      this._drawRoundRect(ctx, sx, curY, stCardW, stH, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = act ? '#1A120C' : '#EFE2C6';
      ctx.font = `700 13px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.name, sx + stCardW * 0.5, curY + stH * 0.5);
      if (aff.status === 'home' || aff.status === 'weak') {
        ctx.fillStyle = aff.status === 'home' ? '#E8B838' : '#C9384E';
        this._drawRoundRect(ctx, sx + stCardW - 18, curY + 2, 16, 13, 3);
        ctx.fill();
        ctx.fillStyle = aff.status === 'home' ? '#1A120A' : '#FFF4F4';
        ctx.font = `900 9px ${FONT_SANS}`;
        ctx.fillText(aff.status === 'home' ? '主' : '劣', sx + stCardW - 10, curY + 8.5);
      }
      ctx.restore();
      this._addBtn(`stage_${st.id}`, sx, curY, stCardW, stH, () => game.setStage(st.id));
    });

    const nextX = pad + navW + 4 + 3 * (stCardW + 4);
    drawMiniNav('stage_next', nextX, '▶', () => {
      game.stagePage = (curPage + 1) % totalPages;
      game.sfx.click();
    });

    const rStageX = nextX + navW + 4;
    ctx.save();
    ctx.fillStyle = game.stageRandom ? 'rgba(232, 184, 72, 0.94)' : 'rgba(34, 26, 20, 0.90)';
    ctx.strokeStyle = game.stageRandom ? '#FFF4CE' : '#E5BE6E';
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, rStageX, curY, stRandW, stH, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = game.stageRandom ? '#1A120C' : '#FFE49A';
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎲随机', rStageX + stRandW * 0.5, curY + stH * 0.5);
    ctx.restore();
    this._addBtn('stage_random', rStageX, curY, stRandW, stH, () => game.toggleRandomStage());

    // Weather + Difficulty row (y = curY + 48)
    curY += stH + 8;
    const wBtnW = game.mode === 'ai' ? 168 : innerW;
    const wt = game.weatherId === 'auto'
      ? { icon: '🌤', name: `随战场(${(WEATHER_TYPES[getStageDefaultWeather(game.stage)] || WEATHER_TYPES.sunny).short})`, color: '#E5CE9A' }
      : (WEATHER_TYPES[game.weatherId] || WEATHER_TYPES.sunny);
    ctx.save();
    ctx.fillStyle = 'rgba(28, 22, 18, 0.92)';
    ctx.strokeStyle = wt.color;
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, pad, curY, wBtnW, 38, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = wt.color;
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`天气：${wt.icon} ${wt.name}`, pad + wBtnW * 0.5, curY + 19);
    ctx.restore();
    this._addBtn('weather_cycle', pad, curY, wBtnW, 38, () => game.cycleWeather());

    if (game.mode === 'ai') {
      const diffs = ['初出', '老将', '无双'];
      const dw = (innerW - wBtnW - 12) / 3;
      diffs.forEach((lbl, i) => {
        const dx = pad + wBtnW + 6 + i * (dw + 3);
        const act = game.difficulty === i;
        ctx.save();
        ctx.fillStyle = act ? 'rgba(181, 43, 39, 0.94)' : 'rgba(30, 22, 17, 0.88)';
        ctx.strokeStyle = act ? '#FFE484' : 'rgba(212, 165, 68, 0.35)';
        ctx.lineWidth = 1.5;
        this._drawRoundRect(ctx, dx, curY, dw, 38, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = act ? '#FFF6E6' : '#C9B99B';
        ctx.font = `700 13px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, dx + dw * 0.5, curY + 19);
        ctx.restore();
        this._addBtn(`diff_${i}`, dx, curY, dw, 38, () => game.setDifficulty(i));
      });
    }

    // 7. Big Bottom Start Battle CTA (anchored near bottom of screen!)
    const startH = 62;
    const startY = Math.max(curY + 48, H - startH - 14);
    const towerLocked = game.mode === 'tower' && game.isTowerClearedToday();
    ctx.save();
    const sbg = ctx.createLinearGradient(pad, startY, pad, startY + startH);
    if (towerLocked) {
      sbg.addColorStop(0, '#4A433C');
      sbg.addColorStop(1, '#2D2824');
    } else {
      sbg.addColorStop(0, '#D43E32');
      sbg.addColorStop(1, '#8A1C16');
    }
    ctx.fillStyle = sbg;
    ctx.strokeStyle = towerLocked ? 'rgba(160,150,136,0.4)' : '#FFE484';
    ctx.lineWidth = 2.4;
    this._drawRoundRect(ctx, pad, startY, innerW, startH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = towerLocked ? '#B8AF9E' : '#FFF7E2';
    ctx.font = `900 22px ${FONT_SERIF}`;
    const startMainTxt = towerLocked
      ? '今日名将已通关'
      : game.mode === 'tower'
        ? '挑战今日名将'
        : game.mode === 'gauntlet'
          ? '开启绝境爬塔 (6连战)'
          : '登坛开战';
    ctx.fillText(startMainTxt, W * 0.5, startY + 23);

    ctx.fillStyle = towerLocked ? '#948B7B' : '#FADCA0';
    ctx.font = `600 12.5px ${FONT_SANS}`;
    const p1N = game.p1Random ? '🎲随机名将' : GENERAL_MAP[game.p1Id].name;
    const p2N = game.mode === 'tower'
      ? game.getDailyGeneral(game.p1Id).name
      : game.mode === 'gauntlet'
        ? '6位随机名将(送终极皮肤)'
        : (game.p2Random ? '🎲随机对手' : GENERAL_MAP[game.p2Id].name);
    const stN = game.stageRandom ? '🎲随机战场' : game.stage.name;
    ctx.fillText(`${p1N}  VS  ${p2N}  ·  ${stN}`, W * 0.5, startY + 46);
    ctx.restore();
    if (!towerLocked) {
      this._addBtn('start_battle', pad, startY, innerW, startH, () => {
        if (game.mode === 'gauntlet') game.startGauntlet();
        else if (game.mode === 'tower') game.startTower();
        else game.startMatch();
      });
    }
  }

  _renderSelect(ctx, game) {
    // Rich translucent ink panel backdrop
    ctx.fillStyle = 'rgba(18, 13, 10, 0.72)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Header
    ctx.save();
    ctx.fillStyle = '#F3E5C8';
    ctx.font = `900 40px ${FONT_SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText('点将台', 66, 62);
    this._drawSeal(ctx, 214, 48, 32, '兵');

    // Back button
    ctx.fillStyle = 'rgba(42, 32, 24, 0.88)';
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.55)';
    ctx.lineWidth = 1.8;
    this._drawRoundRect(ctx, 1126, 28, 92, 42, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EFE3C8';
    ctx.font = `600 18px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('返回', 1172, 50);
    this._addBtn('back_title', 1126, 28, 92, 42, () => {
      game.screen = 'title';
      game.sfx.click();
    });
    ctx.restore();

    // P1 / P2 picker indicator tabs + Random P1 / Random P2 buttons
    const p1Label = game.p1Random ? '🎲 随机' : GENERAL_MAP[game.p1Id].name;
    const p2Label = game.p2Random ? '🎲 随机' : GENERAL_MAP[game.p2Id].name;
    const isSinglePickDesktop = game.mode === 'tower' || game.mode === 'gauntlet';
    const pickTabs = isSinglePickDesktop
      ? [{ idx: 0, label: game.mode === 'gauntlet' ? `🏔 爬塔: ${p1Label}` : `出战: ${p1Label}`, x: 248, w: 168, col: game.mode === 'gauntlet' ? '#9C42D6' : '#D4A544', isRand: game.p1Random, onRand: () => game.toggleRandomP1() }]
      : [
          { idx: 0, label: `我方: ${p1Label}`, x: 248, w: 162, col: '#D4A544', isRand: game.p1Random, onRand: () => game.toggleRandomP1() },
          { idx: 1, label: game.mode === 'ai' ? `对手: ${p2Label}` : `后手: ${p2Label}`, x: 492, w: 162, col: '#C9443C', isRand: game.p2Random, onRand: () => game.toggleRandomP2() },
        ];
    pickTabs.forEach((tb) => {
      const act = game.selectTarget === tb.idx;
      ctx.save();
      ctx.fillStyle = act ? tb.col : 'rgba(34, 26, 20, 0.86)';
      ctx.strokeStyle = act ? '#FFF2CC' : 'rgba(212, 165, 68, 0.35)';
      ctx.lineWidth = 2;
      this._drawRoundRect(ctx, tb.x, 30, tb.w, 40, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = act ? '#1B130D' : '#E0D2B8';
      ctx.font = `700 16px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tb.label, tb.x + tb.w * 0.5, 51);

      // Dedicated Random toggle button right next to each fighter tab
      const rx = tb.x + tb.w + 6;
      const rw = 68;
      ctx.fillStyle = tb.isRand ? 'rgba(232, 184, 72, 0.94)' : 'rgba(34, 26, 20, 0.88)';
      ctx.strokeStyle = tb.isRand ? '#FFF6D4' : 'rgba(212, 165, 68, 0.45)';
      ctx.lineWidth = 1.8;
      this._drawRoundRect(ctx, rx, 30, rw, 40, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tb.isRand ? '#1B130D' : '#FFE49A';
      ctx.font = `700 14px ${FONT_SANS}`;
      ctx.fillText('🎲随机', rx + rw * 0.5, 51);
      ctx.restore();

      this._addBtn(`tab_${tb.idx}`, tb.x, 30, tb.w, 40, () => {
        game.selectTarget = tb.idx;
        game.sfx.click();
      });
      this._addBtn(`rand_p${tb.idx + 1}`, rx, 30, rw, 40, tb.onRand);
    });

    // Quick Tower Mode toggle pill inside Select screen!
    const towerDoneToday = game.isTowerClearedToday();
    const isTower = game.mode === 'tower' && !towerDoneToday;
    ctx.save();
    if (towerDoneToday) {
      ctx.fillStyle = 'rgba(38, 34, 30, 0.74)';
      ctx.strokeStyle = 'rgba(150, 140, 120, 0.38)';
    } else {
      ctx.fillStyle = isTower ? 'rgba(204, 68, 42, 0.94)' : 'rgba(34, 26, 20, 0.86)';
      ctx.strokeStyle = isTower ? '#FFE68A' : 'rgba(212, 165, 68, 0.48)';
    }
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, 738, 30, 178, 40, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = towerDoneToday ? 'rgba(196, 186, 164, 0.68)' : (isTower ? '#FFF6E2' : '#E8C563');
    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(towerDoneToday ? '今日已通关' : (isTower ? '● 每日名将' : '切换每日名将'), 827, 51);
    ctx.restore();
    if (!towerDoneToday) {
      this._addBtn('select_tower_toggle', 738, 30, 178, 40, () => {
        game.setMode(isTower ? 'ai' : 'tower');
        game.selectTarget = 0;
      });
    }
    // Quick Skin Gallery preview button on Select header
    const curPickId = game.selectTarget === 0 || game.mode === 'tower' ? game.p1Id : game.p2Id;
    ctx.save();
    ctx.fillStyle = 'rgba(46, 32, 18, 0.90)';
    ctx.strokeStyle = '#E5BE6E';
    ctx.lineWidth = 1.8;
    this._drawRoundRect(ctx, 930, 30, 148, 40, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE69A';
    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`✦ ${t('skinPreviewBtn')}`, 1004, 51);
    ctx.restore();
    this._addBtn('select_open_skins', 930, 30, 148, 40, () => game.openSkins(curPickId));
    if (game.towerBest > 0) {
      ctx.save();
      ctx.fillStyle = '#E0C07A';
      ctx.font = `600 13px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.fillText(`连胜 ${game.towerBest} 关`, 1088, 55);
      ctx.restore();
    }

    // Left: 3x6 General cards grid (all 18 historical generals visible at once, exact height match to right panel!)
    const cardW = 204, cardH = 65, gapX = 12, gapY = 7, gx0 = 56, gy0 = 96;
    GENERALS.forEach((g, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = gx0 + col * (cardW + gapX);
      const cy = gy0 + row * (cardH + gapY);
      const isP1 = game.p1Id === g.id;
      const isP2 = game.p2Id === g.id;

      ctx.save();
      const grad = ctx.createLinearGradient(cx, cy, cx, cy + cardH);
      grad.addColorStop(0, isP1 || isP2 ? 'rgba(66, 48, 34, 0.96)' : 'rgba(30, 23, 18, 0.90)');
      grad.addColorStop(1, 'rgba(20, 15, 12, 0.95)');
      ctx.fillStyle = grad;
      ctx.strokeStyle = isP1 ? '#E0B556' : isP2 ? '#D94A40' : 'rgba(212, 165, 68, 0.34)';
      ctx.lineWidth = isP1 || isP2 ? 2.6 : 1.4;
      if (this.pixelMode) {
        ctx.fillRect(cx, cy, cardW, cardH);
        ctx.strokeRect(cx, cy, cardW, cardH);
      } else {
        this._drawRoundRect(ctx, cx, cy, cardW, cardH, 8);
        ctx.fill();
        ctx.stroke();
      }

      // Compact HD Portrait
      drawGeneralPortrait(ctx, g, cx + 30, cy + 33, 21, 1, false);

      // Seal badge
      this._drawSeal(ctx, cx + 186, cy + 17, 18, g.titleSeal, g.palette.glow);

      // Name & weapon
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FAF0DA';
      ctx.font = `bold 17px ${FONT_SERIF}`;
      ctx.fillText(g.name, cx + 58, cy + 25);
      ctx.fillStyle = '#D4AF62';
      ctx.font = `500 11px ${FONT_SANS}`;
      ctx.fillText(g.weaponName, cx + 58, cy + 44);

      // Synergy & Combo hits tag (replaces raw dmg/spd bars)
      const synInfo = g.synergyType && SYNERGY_TYPES[g.synergyType];
      const hitN = (g.combos && g.combos.length) || 4;
      ctx.fillStyle = synInfo ? synInfo.color : '#E0B556';
      ctx.font = `700 10.5px ${FONT_SANS}`;
      ctx.fillText(`${hitN}段 · ${synInfo ? synInfo.name : g.styleTag}`, cx + 58, cy + 60);

      // Selected badge
      if (isP1) {
        ctx.fillStyle = '#E0B556';
        ctx.fillRect(cx + 4, cy + 4, 24, 14);
        ctx.fillStyle = '#18110B';
        ctx.font = `bold 9px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText('P1', cx + 16, cy + 14);
      } else if (isP2) {
        ctx.fillStyle = '#D94A40';
        ctx.fillRect(cx + 4, cy + 4, 24, 14);
        ctx.fillStyle = '#FFF5E0';
        ctx.font = `bold 9px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText(game.mode === 'ai' ? 'AI' : 'P2', cx + 16, cy + 14);
      }
      ctx.restore();

      this._addBtn(`pick_${g.id}`, cx, cy, cardW, cardH, () => {
        if (game.mode === 'tower') {
          game.setP1(g.id);
          game.selectTarget = 0;
        } else if (game.selectTarget === 0) {
          game.setP1(g.id);
          game.selectTarget = 1;
        } else {
          game.setP2(g.id);
          game.selectTarget = 0;
        }
      });
    });

    // Right: Selected General Showcase Stage (Heroic Entrance Animation + Refined Face Close-Up + Key Intro!)
    const activeId = (game.selectShowcaseId && GENERAL_MAP[game.selectShowcaseId])
      ? game.selectShowcaseId
      : (game.selectTarget === 0 || game.mode === 'tower' ? game.p1Id : game.p2Id);
    const unlockedSkinsTop = game.getUnlockedSkins(activeId);
    const selectedSkinTop = game.getSelectedSkin(activeId);
    const previewSkinTop = game.selectPreviewSkinIdx != null ? game.selectPreviewSkinIdx : selectedSkinTop;
    const isDesktopPrevUnlocked = unlockedSkinsTop.includes(previewSkinTop);
    const activeGen = game.getGeneralWithSkin(activeId, isDesktopPrevUnlocked ? previewSkinTop : selectedSkinTop);
    const animT = game.selectShowcaseTime || 0;
    const enterProg = Math.min(1, animT / 0.42);
    const enterEase = 1 - Math.pow(1 - enterProg, 3);
    const px = 716, py = 96, pw = 504, ph = 430;

    ctx.save();
    ctx.fillStyle = 'rgba(26, 20, 15, 0.92)';
    ctx.strokeStyle = enterProg < 1 ? activeGen.palette.glow : 'rgba(212, 165, 68, 0.48)';
    ctx.lineWidth = enterProg < 1 ? 2.8 : 2;
    this._drawRoundRect(ctx, px, py, pw, ph, 14);
    ctx.fill();
    ctx.stroke();

    // Heroic Entrance Burst Backdrop behind top showcase zone (clipped inside panel)
    ctx.save();
    this._drawRoundRect(ctx, px + 2, py + 2, pw - 4, 142, 12);
    ctx.clip();
    const glowBg = ctx.createRadialGradient(px + 86, py + 74, 10, px + 86, py + 74, 210);
    glowBg.addColorStop(0, `${activeGen.palette.glow || '#E0B556'}44`);
    glowBg.addColorStop(0.65, `${activeGen.palette.primary || '#2A1E16'}22`);
    glowBg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowBg;
    ctx.fillRect(px, py, pw, 144);

    // Sweeping golden weapon slash flash on selection (0 ~ 0.55s)
    if (animT < 0.55 && isDesktopPrevUnlocked) {
      const sp = animT / 0.55;
      ctx.strokeStyle = activeGen.palette.glow || '#FFE488';
      ctx.globalAlpha = (1 - sp) * 0.85;
      ctx.lineWidth = 6 * (1 - sp * 0.6);
      ctx.beginPath();
      ctx.arc(px + 82, py + 78, 42 + sp * 96, -1.2 + sp * 0.8, 0.6 + sp * 1.1);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Heroic Face Close-Up Medallion (未解锁皮肤彻底封印，绝不透图)
    if (!isDesktopPrevUnlocked) {
      this._drawSealedVault(ctx, px + 14, py + 12, 122, 122, '真容未启', '', true);
    } else {
      const faceScale = 0.56 * (0.72 + 0.28 * enterEase) + (animT < 0.28 ? Math.sin((animT / 0.28) * Math.PI) * 0.08 : 0);
      const faceSlideX = (1 - enterEase) * -46;
      drawHeroFaceCloseUp(ctx, activeGen, px + 76 + faceSlideX, py + 76, faceScale, game.globalTime, 1);
    }

    // Slamming Crimson Seal Stamp on top-right corner of showcase
    const stampProg = Math.max(0, Math.min(1, (animT - 0.14) / 0.18));
    if (stampProg > 0) {
      const stScale = 1.65 - 0.65 * stampProg;
      ctx.save();
      ctx.translate(px + pw - 26, py + 24);
      ctx.scale(stScale, stScale);
      ctx.globalAlpha = stampProg;
      this._drawSeal(ctx, 0, 0, 22, activeGen.titleSeal, activeGen.palette.glow);
      ctx.restore();
    }
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FAF0DA';
    ctx.font = `bold 32px ${FONT_SERIF}`;
    ctx.fillText(activeGen.name, px + 146 + (1 - enterEase) * 24, py + 56);

    // Style tag pill + Archetype badge (重锋/疾骑/阵谋)
    const arch = activeGen.archetype && ARCHETYPES[activeGen.archetype];
    if (arch) {
      ctx.save();
      ctx.fillStyle = arch.color;
      this._drawRoundRect(ctx, px + 260, py + 31, 52, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#140E0A';
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arch.name, px + 286, py + 45);
      ctx.restore();
    }
    if (activeGen.styleTag) {
      ctx.save();
      ctx.fillStyle = 'rgba(212, 165, 68, 0.16)';
      ctx.strokeStyle = activeGen.palette.glow;
      ctx.lineWidth = 1.4;
      this._drawRoundRect(ctx, px + 318, py + 31, 146, 26, 13);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F5DFAD';
      ctx.font = `600 11.5px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(activeGen.styleTag, px + 391, py + 45);
      ctx.restore();
    }

    ctx.fillStyle = activeGen.palette.accent;
    ctx.font = `600 16px ${FONT_SANS}`;
    const beatsName = arch && ARCHETYPES[arch.beats] ? ARCHETYPES[arch.beats].name : '';
    ctx.fillText(`${activeGen.era || ''} · ${activeGen.courtesy} · ${activeGen.weaponName}${beatsName ? ` · 克${beatsName}` : ''}`, px + 146, py + 84);
    ctx.fillStyle = '#C9BBA0';
    ctx.font = `500 13.5px ${FONT_SANS}`;
    const bioMaxW = Math.max(240, pw - 162);
    let bioLines = this._wrapTextLines(ctx, activeGen.bio || '', bioMaxW, 3);
    if (bioLines.length >= 3) {
      ctx.font = `500 12.5px ${FONT_SANS}`;
      bioLines = this._wrapTextLines(ctx, activeGen.bio || '', bioMaxW, 3);
    }
    const bioStep = bioLines.length >= 3 ? 16 : 19;
    const bioStart = bioLines.length >= 3 ? py + 104 : py + 110;
    bioLines.forEach((ln, li) => {
      ctx.fillText(ln, px + 146, bioStart + li * bioStep);
    });

    // 主劣战场与连携特色展示（不暴露原始攻速/血量/减伤数字）
    const synInfo = activeGen.synergyType && SYNERGY_TYPES[activeGen.synergyType];
    const hitCount = (activeGen.combos && activeGen.combos.length) || 4;
    const homeSt = STAGE_MAP[activeGen.homeStage];
    const weakSt = STAGE_MAP[activeGen.weakStage];
    const curAff = game.stageRandom ? { status: 'neutral' } : getStageAffinity(activeGen, game.stageId);
    ctx.fillStyle = curAff.status === 'home' ? '#FFE178' : curAff.status === 'weak' ? '#FF8D9C' : '#E5C98E';
    ctx.font = `600 12.5px ${FONT_SANS}`;
    const affInline = curAff.status === 'home'
      ? `★主场加成(${homeSt ? homeSt.name : ''})`
      : curAff.status === 'weak'
      ? `▼劣势衰减(${weakSt ? weakSt.name : ''})`
      : `★主:${homeSt ? homeSt.name : ''} / ▼劣:${weakSt ? weakSt.name : ''}`;
    ctx.fillText(
      `${hitCount}段套路连击 · ${synInfo ? synInfo.name : '名将连携'} · ${affInline}`,
      px + 24,
      py + 152
    );

    // 4-Skin Switcher Row (含原皮 + 2款日常战甲 + 第4款爬塔终极皮肤，支持原地点击预览!)
    const unlockedSkins = unlockedSkinsTop;
    const selectedSkin = selectedSkinTop;
    const previewSkin = previewSkinTop;
    [0, 1, 2, 3].forEach((si) => {
      const info = getSkinInfo(activeId, si);
      const unlocked = unlockedSkins.includes(si);
      const active = selectedSkin === si;
      const isPrev = previewSkin === si;
      const sw = 110, sh = 30, sx = px + 24 + si * (sw + 6), sy = py + 166;
      ctx.save();
      ctx.fillStyle = isPrev ? 'rgba(204, 154, 52, 0.36)' : unlocked ? 'rgba(255, 245, 224, 0.06)' : 'rgba(18, 14, 12, 0.76)';
      ctx.strokeStyle = active ? '#8FF0A4' : isPrev ? '#FFE68A' : unlocked ? 'rgba(212, 165, 68, 0.42)' : 'rgba(120, 110, 96, 0.35)';
      ctx.lineWidth = isPrev ? 2 : 1.2;
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.fillStyle = unlocked ? (info.palette.glow || '#D4A544') : '#524D48';
      ctx.fillRect(sx + 6, sy + 9, 12, 12);
      ctx.fillStyle = isPrev ? '#FFF6DC' : unlocked ? '#FAF0DA' : '#8C8274';
      ctx.font = `600 11px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(unlocked ? info.name : `🔒${info.name}`, sx + 22, sy + 15);
      ctx.restore();
      if (unlocked) {
        this._addBtn(`skin_${activeId}_${si}`, sx, sy, sw, sh, () => {
          game.setSelectedSkin(activeId, si);
          game.setSelectPreviewSkin(si);
        });
      } else {
        this._addBtn(`skin_prev_${activeId}_${si}`, sx, sy, sw, sh, () => {
          game.setSelectPreviewSkin(si);
        });
      }
    });

    // 3 Signature skills breakdown
    const skills = [
      { tag: '技一', s: activeGen.skills.s1 },
      { tag: '技二', s: activeGen.skills.s2 },
      { tag: '绝技', s: activeGen.skills.ult },
    ];
    skills.forEach((item, i) => {
      const sy = py + 206 + i * 70;
      ctx.fillStyle = 'rgba(255, 245, 224, 0.05)';
      this._drawRoundRect(ctx, px + 24, sy, pw - 48, 60, 8);
      ctx.fill();
      this._drawSeal(ctx, px + 54, sy + 30, 34, item.tag.slice(1), item.s.color);
      ctx.fillStyle = '#F7EBD2';
      ctx.font = `bold 18px ${FONT_SERIF}`;
      ctx.fillText(item.s.name, px + 84, sy + 24);
      ctx.fillStyle = '#C6B697';
      ctx.font = `500 13px ${FONT_SANS}`;
      ctx.fillText(item.s.desc, px + 84, sy + 46);
      if (item.s.cd) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#D4AF62';
        ctx.font = `600 13px ${FONT_SANS}`;
        ctx.fillText(`冷却 ${item.s.cd}s`, px + pw - 38, sy + 24);
        ctx.textAlign = 'left';
      } else {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#E86552';
        ctx.font = `600 13px ${FONT_SANS}`;
        ctx.fillText('满怒气释放', px + pw - 38, sy + 24);
        ctx.textAlign = 'left';
      }
    });
    ctx.restore();

    // Bottom Row: 13-Stage Paginated Selector + Random Stage + Difficulty + START CTA
    const by = 556;
    const pageSize = 4;
    const totalPages = Math.ceil(STAGES.length / pageSize);
    const pageIdx = Math.max(0, Math.min(totalPages - 1, game.stagePage || 0));
    const pageStages = STAGES.slice(pageIdx * pageSize, pageIdx * pageSize + pageSize);

    ctx.save();
    ctx.fillStyle = '#D4AF62';
    ctx.font = `600 15px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.fillText(`战场(${pageIdx + 1}/${totalPages})：`, 46, by + 28);
    ctx.restore();

    // Prev page button ◀
    const drawMiniPageBtn = (id, x, label, onClick) => {
      ctx.save();
      ctx.fillStyle = 'rgba(34, 26, 20, 0.90)';
      ctx.strokeStyle = 'rgba(212, 165, 68, 0.55)';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, x, by + 4, 34, 42, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE49A';
      ctx.font = `700 16px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + 17, by + 26);
      ctx.restore();
      this._addBtn(id, x, by + 4, 34, 42, onClick);
    };
    drawMiniPageBtn('stage_prev', 132, '◀', () => game.cycleStagePage(-1));

    // 4 stage buttons on current page (with 主 / 劣 badges for active general)
    pageStages.forEach((st, i) => {
      const sx = 172 + i * 126;
      const act = !game.stageRandom && game.stageId === st.id;
      const aff = getStageAffinity(activeGen, st.id);
      ctx.save();
      ctx.fillStyle = act ? 'rgba(200, 155, 60, 0.94)' : 'rgba(32, 24, 18, 0.88)';
      ctx.strokeStyle = act
        ? '#FFF2C8'
        : aff.status === 'home'
        ? 'rgba(255, 224, 120, 0.85)'
        : aff.status === 'weak'
        ? 'rgba(242, 122, 138, 0.78)'
        : 'rgba(212, 165, 68, 0.35)';
      ctx.lineWidth = act || aff.status !== 'neutral' ? 2.0 : 1.5;
      this._drawRoundRect(ctx, sx, by + 4, 118, 42, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = act ? '#1A130D' : '#E6D9C0';
      ctx.font = `600 16px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.name, sx + 59, by + 26);

      // Corner affinity badge: 主 (gold) / 劣 (crimson)
      if (aff.status === 'home' || aff.status === 'weak') {
        ctx.fillStyle = aff.status === 'home' ? '#E8B838' : '#C9384E';
        this._drawRoundRect(ctx, sx + 94, by + 2, 22, 16, 4);
        ctx.fill();
        ctx.fillStyle = aff.status === 'home' ? '#1A120A' : '#FFF4F4';
        ctx.font = `900 11px ${FONT_SANS}`;
        ctx.fillText(aff.status === 'home' ? '主' : '劣', sx + 105, by + 10);
      }
      ctx.restore();
      this._addBtn(`stage_${st.id}`, sx, by + 4, 118, 42, () => game.setStage(st.id));
    });

    // Next page button ▶
    drawMiniPageBtn('stage_next', 678, '▶', () => game.cycleStagePage(1));

    // Random Stage toggle button 🎲随机战场
    const rsx = 720, rsw = 114;
    ctx.save();
    ctx.fillStyle = game.stageRandom ? 'rgba(232, 184, 72, 0.94)' : 'rgba(34, 26, 20, 0.88)';
    ctx.strokeStyle = game.stageRandom ? '#FFF6D4' : 'rgba(212, 165, 68, 0.50)';
    ctx.lineWidth = 1.8;
    this._drawRoundRect(ctx, rsx, by + 4, rsw, 42, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = game.stageRandom ? '#1A130D' : '#FFE49A';
    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎲 随机战场', rsx + rsw * 0.5, by + 26);
    ctx.restore();
    this._addBtn('stage_random', rsx, by + 4, rsw, 42, () => game.toggleRandomStage());

    if (game.mode === 'ai') {
      ctx.save();
      ctx.fillStyle = '#D4AF62';
      ctx.font = `600 16px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.fillText('难度：', 62, 646);
      ctx.restore();

      const diffs = ['初出茅庐', '沙场老将', '天下无双'];
      diffs.forEach((lbl, i) => {
        const dx = 120 + i * 136;
        const dy = 622;
        const act = game.difficulty === i;
        ctx.save();
        ctx.fillStyle = act ? 'rgba(181, 43, 39, 0.92)' : 'rgba(32, 24, 18, 0.85)';
        ctx.strokeStyle = act ? '#F2B8A6' : 'rgba(212, 165, 68, 0.3)';
        ctx.lineWidth = 1.6;
        this._drawRoundRect(ctx, dx, dy, 124, 40, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = act ? '#FFF6E6' : '#C9B99B';
        ctx.font = `600 15px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, dx + 62, dy + 21);
        ctx.restore();
        this._addBtn(`diff_${i}`, dx, dy, 124, 40, () => game.setDifficulty(i));
      });
    } else if (game.mode === 'tower') {
      const dailyBoss = game.getDailyGeneral(game.p1Id);
      ctx.save();
      ctx.fillStyle = '#F5C468';
      ctx.font = `600 15px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.fillText(`今日名将：${dailyBoss.name} · 第1关亲兵，第2关名将本尊`, 62, 646);
      ctx.restore();
    }

    // Weather Selector Button (自动随战场 / 晴空烈阳 / 阴云压城 / 狂风暴雨 / 凛冽暴雪)
    {
      const wt = game.weatherId === 'auto'
        ? { icon: '🌤', name: `随战场(${(WEATHER_TYPES[getStageDefaultWeather(game.stage)] || WEATHER_TYPES.sunny).short})`, color: '#E5CE9A' }
        : (WEATHER_TYPES[game.weatherId] || WEATHER_TYPES.sunny);
      const wx = 548, wy = 622, ww = 286, wh = 40;
      ctx.save();
      ctx.fillStyle = 'rgba(28, 22, 18, 0.90)';
      ctx.strokeStyle = wt.color;
      ctx.lineWidth = 1.8;
      this._drawRoundRect(ctx, wx, wy, ww, wh, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = wt.color;
      ctx.font = `700 15px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`天气：${wt.icon} ${wt.name}（点击切换）`, wx + ww * 0.5, wy + 21);
      ctx.restore();
      this._addBtn('weather_cycle', wx, wy, ww, wh, () => game.cycleWeather());
    }

    // Start Battle Big Button
    const sbx = 910, sby = 562, sbw = 310, sbh = 98;
    const towerLocked = game.mode === 'tower' && game.isTowerClearedToday();
    ctx.save();
    const sbg = ctx.createLinearGradient(sbx, sby, sbx, sby + sbh);
    if (towerLocked) {
      sbg.addColorStop(0, '#443E38');
      sbg.addColorStop(1, '#2D2824');
    } else {
      sbg.addColorStop(0, '#CC3A30');
      sbg.addColorStop(1, '#8A1C16');
    }
    ctx.fillStyle = sbg;
    ctx.strokeStyle = towerLocked ? 'rgba(160, 148, 128, 0.45)' : '#F0C872';
    ctx.lineWidth = 3;
    if (!towerLocked) {
      ctx.shadowColor = 'rgba(181, 43, 39, 0.55)';
      ctx.shadowBlur = 18;
    }
    this._drawRoundRect(ctx, sbx, sby, sbw, sbh, 14);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = towerLocked ? '#BFB5A2' : '#FFF7E4';
    ctx.font = `900 34px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      towerLocked ? t('clearedToday') : (game.mode === 'gauntlet' ? '开启绝境爬塔 (6连战)' : game.mode === 'tower' ? t('startDaily') : t('startBattle')),
      sbx + sbw * 0.5,
      sby + sbh * 0.44
    );
    ctx.fillStyle = towerLocked ? 'rgba(196, 186, 164, 0.7)' : '#F7DFAB';
    ctx.font = `500 15px ${FONT_SANS}`;
    const dailyBoss = game.getDailyGeneral(game.p1Id);
    const p1Title = game.p1Random ? '🎲随机名将' : generalDisplayName(GENERAL_MAP[game.p1Id]);
    const p2Title = game.mode === 'tower'
      ? generalDisplayName(dailyBoss)
      : game.mode === 'gauntlet'
      ? '6位随机名将(送终极皮肤)'
      : (game.p2Random ? '🎲随机对手' : generalDisplayName(GENERAL_MAP[game.p2Id]));
    const stTitle = game.stageRandom ? '🎲随机战场' : game.stage.name;
    ctx.fillText(
      towerLocked ? t('comeTomorrow') : `${p1Title} VS ${p2Title} · ${stTitle}`,
      sbx + sbw * 0.5,
      sby + sbh * 0.74
    );
    ctx.restore();
    if (!towerLocked) {
      this._addBtn('launch_battle', sbx, sby, sbw, sbh, () => {
        if (game.mode === 'gauntlet') game.startGauntlet();
        else if (game.mode === 'tower') game.startTower();
        else game.startMatch();
      });
    }
  }

  _renderLobby(ctx, game) {
    // WeChat Friend 1v1 Room Lobby (pure Canvas with native keypad — zero DOM inputs required!)
    ctx.fillStyle = 'rgba(18, 13, 10, 0.80)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Header
    ctx.save();
    ctx.fillStyle = '#F3E5C8';
    ctx.font = `900 40px ${FONT_SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText('好友约战 · 微信 1V1', 76, 68);
    this._drawSeal(ctx, 456, 54, 34, '战');

    // Back button
    ctx.fillStyle = 'rgba(42, 32, 24, 0.9)';
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.55)';
    ctx.lineWidth = 1.8;
    this._drawRoundRect(ctx, 1110, 32, 100, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EFE3C8';
    ctx.font = `600 18px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('返回', 1160, 55);
    this._addBtn('lobby_back', 1110, 32, 100, 44, () => {
      if (game.room.status !== 'connected' && game.mode === 'online') {
        game.mode = 'ai';
      }
      game.screen = 'title';
      game.sfx.click();
    });
    ctx.restore();

    // Left Card: Host / Create Room + WeChat Invite
    const lx = 86, ly = 128, lw = 516, lh = 468;
    ctx.save();
    ctx.fillStyle = 'rgba(28, 21, 16, 0.94)';
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.55)';
    ctx.lineWidth = 2.4;
    this._drawRoundRect(ctx, lx, ly, lw, lh, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F5E4BE';
    ctx.font = `bold 28px ${FONT_SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText('开设战局 · 邀请好友', lx + 34, ly + 52);

    const g1 = GENERAL_MAP[game.p1Id];
    drawGeneralPortrait(ctx, g1, lx + 86, ly + 138, 44, 1);
    ctx.fillStyle = '#FAF0DA';
    ctx.font = `bold 24px ${FONT_SERIF}`;
    ctx.fillText(`出战名将：${g1.name}`, lx + 148, ly + 126);
    ctx.fillStyle = '#D4AF62';
    ctx.font = `500 16px ${FONT_SANS}`;
    ctx.fillText(`战场：${game.stage.name}  ·  点击右上角换将`, lx + 148, ly + 158);

    // Room code display box
    ctx.fillStyle = 'rgba(18, 12, 8, 0.85)';
    ctx.strokeStyle = '#E0B556';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, lx + 34, ly + 210, lw - 68, 86, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#C9B58C';
    ctx.font = `500 14px ${FONT_SANS}`;
    ctx.fillText('当前房间号', lx + lw * 0.5, ly + 234);
    ctx.fillStyle = '#FFE484';
    ctx.font = `900 40px ${FONT_SERIF}`;
    ctx.fillText(game.room.roomCode || '----', lx + lw * 0.5, ly + 272);

    // Buttons: 创建房间 & 微信邀请
    const b1x = lx + 34, b1y = ly + 322, bw = (lw - 84) * 0.5;
    ctx.fillStyle = '#B52B27';
    ctx.strokeStyle = '#F0C872';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, b1x, b1y, bw, 56, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFF5DF';
    ctx.font = `bold 21px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('创建房间', b1x + bw * 0.5, b1y + 29);
    this._addBtn('lobby_create', b1x, b1y, bw, 56, () => {
      game.room.createRoom(game.p1Id, game.stageId);
      game.sfx.click();
    });

    const b2x = b1x + bw + 16;
    ctx.fillStyle = '#1E7A56';
    ctx.strokeStyle = '#8FE8BE';
    this._drawRoundRect(ctx, b2x, b1y, bw, 56, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#F5FFF9';
    ctx.fillText('微信邀请好友', b2x + bw * 0.5, b1y + 29);
    this._addBtn('lobby_share', b2x, b1y, bw, 56, () => {
      game.room.shareInvite(g1.name, game.stage.name);
      game.sfx.click();
    });

    // Status message line
    ctx.fillStyle = '#E0C07A';
    ctx.font = `500 15px ${FONT_SANS}`;
    ctx.fillText(game.room.statusText, lx + lw * 0.5, ly + 422);
    ctx.restore();

    // Right Card: Join by Room Code (with Canvas Numeric Keypad for WeChat)
    const rx = 642, ry = 128, rw = 552, rh = 468;
    ctx.save();
    ctx.fillStyle = 'rgba(28, 21, 16, 0.94)';
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.55)';
    ctx.lineWidth = 2.4;
    this._drawRoundRect(ctx, rx, ry, rw, rh, 14);
    ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#F5E4BE';
    ctx.font = `bold 28px ${FONT_SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText('输入房号 · 应战入场', rx + 34, ry + 52);

    // Code readout
    ctx.fillStyle = 'rgba(18, 12, 8, 0.85)';
    ctx.strokeStyle = '#D4A544';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, rx + 34, ry + 94, rw - 68, 64, 10);
    ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = game.roomInputCode ? '#FFE484' : 'rgba(200, 182, 148, 0.5)';
    ctx.font = `900 34px ${FONT_SERIF}`;
    ctx.fillText(game.roomInputCode || '请输入 4 位房号', rx + rw * 0.5, ry + 127);

    // Keypad 3x4 (clean 18px clearance above 加入好友房间 button)
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '清空', '0', '退格'];
    const kw = 148, kh = 46, kgx = 18, kgy = 10, kx0 = rx + 36, ky0 = ry + 168;
    keys.forEach((k, idx) => {
      const col = idx % 3, row = Math.floor(idx / 3);
      const kx = kx0 + col * (kw + kgx);
      const ky = ky0 + row * (kh + kgy);
      ctx.fillStyle = 'rgba(54, 42, 32, 0.9)';
      ctx.strokeStyle = 'rgba(212, 165, 68, 0.4)';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, kx, ky, kw, kh, 8);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FAF0DA';
      ctx.font = `bold 20px ${FONT_SANS}`;
      ctx.fillText(k, kx + kw * 0.5, ky + kh * 0.5 + 1);
      this._addBtn(`kp_${k}`, kx, ky, kw, kh, () => {
        if (k === '清空') game.roomInputCode = '';
        else if (k === '退格') game.roomInputCode = game.roomInputCode.slice(0, -1);
        else if (game.roomInputCode.length < 4) game.roomInputCode += k;
        game.sfx.click();
      });
    });

    // Bottom action row inside right card: Join Room
    const jbx = rx + 36, jby = ry + 400, jbw = rw - 72;
    ctx.fillStyle = '#C87628';
    ctx.strokeStyle = '#FFE484';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, jbx, jby, jbw, 48, 9);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFF6E2';
    ctx.font = `bold 20px ${FONT_SANS}`;
    ctx.fillText('加入好友房间', jbx + jbw * 0.5, jby + 25);
    this._addBtn('lobby_join', jbx, jby, jbw, 48, () => {
      game.room.joinRoom(game.roomInputCode, game.p2Id);
      game.sfx.click();
    });
    ctx.restore();

    // Footer tip + Quick select / Preview match button
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(232, 220, 196, 0.78)';
    ctx.font = `500 15px ${FONT_SANS}`;
    ctx.fillText('已内置 Node.js WebSocket 转发服务 server/relay.mjs · 填入你的 WSS 地址即可支持微信好友跨设备实时 1v1', 640, 650);
    ctx.restore();

    // Quick swap general shortcut
    ctx.save();
    ctx.fillStyle = 'rgba(42, 32, 24, 0.9)';
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.55)';
    this._drawRoundRect(ctx, 940, 32, 150, 44, 8);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFE484';
    ctx.font = `600 17px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('更换名将', 1015, 55);
    this._addBtn('lobby_swap', 940, 32, 150, 44, () => {
      game.openSelect();
    });
    ctx.restore();
  }

  _renderBattleWorld(ctx, game, skipCallouts = false) {
    // Spectacular Ultimate Domain backdrop + radial ink speedlines!
    if (game.ultDomain) {
      const d = game.ultDomain;
      const ratio = Math.max(0, d.timer / d.maxTimer);
      const a = Math.min(1, ratio * 2.2) * 0.62;
      ctx.save();
      ctx.fillStyle = `rgba(12, 8, 8, ${a})`;
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);

      // Radial dynamic speedlines converging on center
      ctx.strokeStyle = d.color;
      ctx.globalAlpha = a * 0.85;
      for (let i = 0; i < 28; i++) {
        const ang = (i / 28) * Math.PI * 2 + game.globalTime * 0.8;
        const r1 = 190 + (i % 4) * 35;
        const r2 = 820;
        ctx.lineWidth = (i % 3 === 0 ? 4 : 2);
        ctx.beginPath();
        ctx.moveTo(640 + Math.cos(ang) * r1, 360 + Math.sin(ang) * r1 * 0.65);
        ctx.lineTo(640 + Math.cos(ang) * r2, 360 + Math.sin(ang) * r2 * 0.65);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Ground fissures from heavy slams & ultimates
    for (const f of game.fissures) {
      const a = Math.max(0, f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#140E0A';
      ctx.lineWidth = 7;
      ctx.beginPath();
      f.segs.forEach((s, i) => {
        if (i === 0) ctx.moveTo(f.x + s.dx, f.y + s.dy);
        else ctx.lineTo(f.x + s.dx, f.y + s.dy);
      });
      ctx.stroke();

      ctx.strokeStyle = f.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // Shockwaves on ground
    for (const s of game.shockwaves) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = a * 0.85;
      ctx.lineWidth = 8 * a + 2;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.radius, s.radius * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Unique full-screen cinematic ultimate set-pieces (giant spectral phantoms, sky rains, cavalry, etc.)
    if (game.fighters[0].state === 'ult') {
      drawUltimateSetpiece(ctx, game.fighters[0], game.fighters[1], game.globalTime);
    }
    if (game.fighters[1].state === 'ult') {
      drawUltimateSetpiece(ctx, game.fighters[1], game.fighters[0], game.globalTime);
    }

    // Fighters
    drawFighter(ctx, game.fighters[0], game.globalTime);
    drawFighter(ctx, game.fighters[1], game.globalTime);

    // Projectiles
    for (const p of game.projectiles) {
      drawProjectile(ctx, p, game.globalTime);
    }

    // Ink / spark / petal / dust particles
    for (const p of game.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (this.pixelMode) {
        const sz = Math.max(2, Math.round(p.size * (0.6 + 0.6 * a) / 2) * 2);
        const px = Math.round(p.x / 2) * 2;
        const py = Math.round(p.y / 2) * 2;
        ctx.fillRect(px - sz * 0.5, py - sz * 0.5, p.petal ? sz * 1.5 : sz, sz);
      } else if (p.petal) {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.4, p.size * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!skipCallouts) {
      this._renderBattleWorldCallouts(ctx, game);
    }
  }

  _renderBattleWorldCallouts(ctx, game, screenTransform = null) {
    // Floating damage & skill callouts rendered crisply in high-res screen coordinates
    for (const c of game.callouts) {
      const a = Math.max(0, Math.min(1, (c.life / c.maxLife) * 1.4));
      const sx = screenTransform ? screenTransform.ox + c.x * screenTransform.scale : c.x;
      const sy = screenTransform ? screenTransform.oy + c.y * screenTransform.scale : c.y;
      const sz = screenTransform ? Math.max(15, Math.min(24, Math.round(c.size * 0.72))) : c.size;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `900 ${sz}px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(14, 10, 8, 0.92)';
      ctx.lineWidth = screenTransform ? 3.5 : 4;
      ctx.strokeText(c.text, sx, sy);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, sx, sy);
      ctx.restore();
    }
  }

  _renderBattle(ctx, game, worldAlreadyRendered = false) {
    if (!worldAlreadyRendered) {
      this._renderBattleWorld(ctx, game, false);
    }

    // Impact white/gold screen flash
    if (game.flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 244, 214, ${game.flashAlpha})`;
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);
    }

    // Ultimate ink cut-in cinematic banner
    if (game.cutIn) {
      this._renderCutIn(ctx, game.cutIn);
    }

    // Battle top HUD (hidden during Acts 1-4 cinematic close-up shots so live camera pan is unobstructed)
    const hideHudForCinema = game.phase === 'entrance' && (game.introElapsed || 0) < 9.40;
    if (!hideHudForCinema) {
      this._renderBattleHUD(ctx, game);
    }

    // Virtual mobile / WeChat touch controls
    this._renderTouchControls(ctx, game);

    // Round intro / KO center banner
    if (game.bannerText) {
      ctx.save();
      ctx.fillStyle = 'rgba(18, 12, 8, 0.58)';
      ctx.fillRect(0, 248, WORLD.width, 138);
      ctx.strokeStyle = 'rgba(212, 165, 68, 0.8)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 248);
      ctx.lineTo(WORLD.width, 248);
      ctx.moveTo(0, 386);
      ctx.lineTo(WORLD.width, 386);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = game.bannerColor;
      ctx.font = `900 72px ${FONT_SERIF}`;
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 14;
      ctx.fillText(game.bannerText, 640, 304);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#F2E5C9';
      ctx.font = `600 22px ${FONT_SANS}`;
      ctx.fillText(game.bannerSub, 640, 358);
      ctx.restore();
    }

    // Weapon Deflect / Clash Break crossed-blade golden spark burst!
    if (game.clashFlash) {
      const cf = game.clashFlash;
      const ratio = Math.max(0, cf.timer / cf.maxTimer);
      const expand = 1.25 - ratio * 0.45;
      ctx.save();
      ctx.translate(cf.x, cf.y);
      ctx.globalAlpha = Math.min(1, ratio * 1.4);
      // Crossed golden steel clash X-rays
      for (const ang of [-0.62, 0.62]) {
        ctx.save();
        ctx.rotate(ang);
        const len = 148 * expand;
        const g = ctx.createLinearGradient(-len, 0, len, 0);
        g.addColorStop(0, 'rgba(255, 224, 120, 0)');
        g.addColorStop(0.35, '#FFE484');
        g.addColorStop(0.5, '#FFFFFF');
        g.addColorStop(0.65, '#FFE484');
        g.addColorStop(1, 'rgba(255, 224, 120, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.quadraticCurveTo(0, -16 * ratio, len, 0);
        ctx.quadraticCurveTo(0, 16 * ratio, -len, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // Bright molten core flash
      const core = ctx.createRadialGradient(0, 0, 2, 0, 0, 56 * expand);
      core.addColorStop(0, '#FFFFFF');
      core.addColorStop(0.45, 'rgba(255, 228, 120, 0.85)');
      core.addColorStop(1, 'rgba(255, 160, 48, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, 56 * expand, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Prominent Block Success Prompt Banner ("格挡成功！速按【斩】架开兵器！" + countdown bar)
    const p1 = game.fighters[0];
    if (game.phase === 'fighting' && game.blockPrompt && game.blockPrompt.slot === 0 && p1.counterReady > 0) {
      const bp = game.blockPrompt;
      const pct = Math.max(0, Math.min(1, p1.counterReady / (bp.maxTimer || 1)));
      const pulse = 0.82 + Math.sin(game.globalTime * 22) * 0.18;
      const pw = 520, ph = 52, px = 640 - pw * 0.5, py = 182;
      ctx.save();
      ctx.fillStyle = bp.perfect ? 'rgba(46, 26, 10, 0.94)' : 'rgba(26, 20, 14, 0.92)';
      ctx.strokeStyle = bp.perfect ? '#FFF09E' : '#FFE07A';
      ctx.lineWidth = 2.8;
      ctx.shadowColor = 'rgba(255, 214, 72, 0.72)';
      ctx.shadowBlur = 16 * pulse;
      this._drawRoundRect(ctx, px, py, pw, ph, 12);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#FFF7C8';
      ctx.font = `900 22px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bp.perfect ? t('blockPromptPerfect') : t('blockPromptBanner'), 640, py + 22);

      // Shrinking golden reaction window bar at bottom of prompt
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      this._drawRoundRect(ctx, px + 20, py + ph - 10, pw - 40, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = '#FFE478';
      this._drawRoundRect(ctx, px + 20, py + ph - 10, Math.max(8, (pw - 40) * pct), 5, 2.5);
      ctx.fill();
      ctx.restore();
    }

    // Five-Act Live-World Cinematic Entrance (11.50s deliberate pacing):
    // Act 1 (0~2.10): Stage Architectural Close-Up
    // Act 2 (2.10~4.40): Live-Arena Camera Pan across Sideline Civilians/Troops/Guest Generals
    // Act 3a (4.40~6.20) & Act 3b (6.20~8.00): Live-Arena Hero Walk-In Zoom + Refined HD Face Close-Up
    // Act 4 (8.00~9.40): Giant Zoomed "WHO VS WHO" Slam over Live Battlefield
    // Act 5 (9.40~11.50): Full Live Arena Pre-Battle Banter!
    if (game.phase === 'entrance' && !game.isPortraitMode) {
      const [f0, f1] = game.fighters;
      const el = game.introElapsed || 0;

      if (el < 2.10) {
        drawStageEstablishingShot(ctx, game.stage, game.globalTime, el / 2.10, game.bannerSub);
      } else if (el < 4.40) {
        this._renderSpectatorCloseUp(ctx, game, (el - 2.10) / 2.30);
      } else if (el < 6.20) {
        this._renderHeroFaceoffCloseUp(ctx, game, 0, (el - 4.40) / 1.80);
      } else if (el < 8.00) {
        this._renderHeroFaceoffCloseUp(ctx, game, 1, (el - 6.20) / 1.80);
      } else if (el < 9.40) {
        this._renderGiantVsSplash(ctx, game, (el - 8.00) / 1.40);
      }

      // Smooth ink-wash transitions between acts (no jarring center horizontal line)
      for (const cutT of [2.10, 4.40, 6.20, 8.00, 9.40]) {
        const dist = Math.abs(el - cutT);
        if (dist < 0.16) {
          const veilAlpha = (1 - dist / 0.16) * (cutT === 2.10 || cutT === 9.40 ? 0.65 : 0.42);
          ctx.save();
          ctx.fillStyle = `rgba(10, 7, 5, ${veilAlpha})`;
          ctx.fillRect(0, 0, WORLD.width, WORLD.height);
          ctx.restore();
        }
      }

      // Act 5 (el >= 9.50s): Unobstructed pre-battle banter between P1 and P2 on the live arena!
      if (el >= 9.50 && game.introDialogue) {
        const p1Active = el >= 9.50 && el < 10.50;
        const p2Active = el >= 10.50;

        const speaker = p2Active ? f1 : f0;
        ctx.save();
        const sg = ctx.createRadialGradient(speaker.x, WORLD.groundY, 10, speaker.x, WORLD.groundY, 92);
        sg.addColorStop(0, p2Active ? 'rgba(255, 130, 96, 0.45)' : 'rgba(255, 218, 108, 0.48)');
        sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(speaker.x, WORLD.groundY + 4, 92, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        const bPillW = 280, bPillH = 30;
        ctx.fillStyle = 'rgba(14, 10, 8, 0.72)';
        ctx.strokeStyle = 'rgba(229, 190, 110, 0.55)';
        ctx.lineWidth = 1.4;
        this._drawRoundRect(ctx, WORLD.width * 0.5 - bPillW * 0.5, WORLD.height - 42, bPillW, bPillH, 15);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFE89E';
        ctx.font = `700 15px ${FONT_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`战前寒暄 · ${game.stage.name}`, WORLD.width * 0.5, WORLD.height - 27);
        ctx.restore();

        const drawBanterCard = (fighter, text, isLeft, active, fadeProg) => {
          const anchorX = fighter ? fighter.x : (isLeft ? 360 : 920);
          const anchorY = (fighter ? fighter.y : WORLD.groundY) - 132;
          this._drawMouthSpeechBubble(ctx, {
            mouthX: anchorX + (isLeft ? 16 : -16),
            mouthY: anchorY,
            fighter,
            subtitle: fighter.data.courtesy || '名将',
            text,
            isLeft,
            active,
            fadeProg,
            boundsX: 16,
            boundsW: WORLD.width - 32,
            minTopY: 112,
            accentColor: isLeft ? '#FFE180' : '#FF8A70',
            compact: false,
          });
        };

        if (el >= 9.50) drawBanterCard(f0, game.introDialogue[0], true, p1Active, (el - 9.50) / 0.25);
        if (el >= 10.50) drawBanterCard(f1, game.introDialogue[1], false, p2Active, (el - 10.50) / 0.25);
      }

      // Compact Skip Entrance pill in top-right corner so center fighters & close-ups are unobstructed
      ctx.save();
      ctx.fillStyle = 'rgba(20, 14, 10, 0.72)';
      ctx.strokeStyle = 'rgba(232, 188, 96, 0.75)';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, 1126, 22, 128, 36, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE89E';
      ctx.font = `700 14px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('跳过开场 →', 1190, 40);
      ctx.restore();
      this._addBtn('skip_entrance', 1126, 22, 128, 36, () => game.skipEntrance());
    }

    // All-3-Tier Post-Battle Victory & Defeat Dialogue Theater (横屏嘴边跟随发言；竖屏由原生全屏 _renderPortraitRoundEndDialogue 渲染)
    if (game.phase === 'roundEnd' && !game.isPortraitMode && game.victoryTier && game.victoryTier.endDialogue && game.matchWinner) {
      const vt = game.victoryTier;
      const rel = game.roundEndElapsed || 0;
      const winner = game.matchWinner;
      const loser = winner === game.fighters[0] ? game.fighters[1] : game.fighters[0];
      const [winLine, loseLine] = vt.endDialogue;
      const hpPctNum = Math.max(1, Math.round((vt.hpPct || 0) * 100));

      // 归位完成后显示顶部紧凑战绩铭牌
      if (rel >= 0.68) {
        ctx.save();
        const badgeW = 360, badgeH = 44, badgeX = 640 - badgeW * 0.5, badgeY = 114;
        ctx.fillStyle = 'rgba(20, 14, 10, 0.90)';
        ctx.strokeStyle = vt.color;
        ctx.lineWidth = 2.4;
        this._drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 22);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = vt.color;
        ctx.font = `900 22px ${FONT_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`【${vt.label}】 ${winner.data.name} 胜 · 余血 ${hpPctNum}%`, 640, badgeY + 23);
        ctx.restore();
      }

      const drawEndMouthCard = (fighter, text, isWinner, active, fadeProg) => {
        const isLeft = fighter.slot === 0;
        const roleTag = isWinner
          ? (vt.id === 'crush' ? '碾压胜者' : vt.id === 'narrow' ? '险胜致敬' : '胜者')
          : (vt.id === 'crush' ? '败者叹服' : vt.id === 'narrow' ? '惜败回应' : '败者回应');
        // 锚定归位后该人物的真实嘴边位置（玩家在左、电脑/P2在右）
        const mouthX = fighter.x + (isLeft ? 18 : -18);
        const mouthY = fighter.y - (isWinner ? 128 : 108);
        this._drawMouthSpeechBubble(ctx, {
          mouthX,
          mouthY,
          fighter,
          subtitle: roleTag,
          text,
          isLeft,
          active,
          fadeProg,
          boundsX: 20,
          boundsW: WORLD.width - 40,
          minTopY: 168,
          accentColor: isWinner ? vt.color : '#F0A898',
          compact: false,
        });
      };

      // 待归位动画（0.22~0.70s）完成后，分别在左右人物嘴边发言！
      const winStart = 0.70;
      const loseStart = 2.05;
      const winnerActive = rel >= winStart && rel < loseStart;
      const loserActive = rel >= loseStart;
      if (rel >= winStart && winLine) drawEndMouthCard(winner, winLine, true, winnerActive, (rel - winStart) / 0.24);
      if (rel >= loseStart && loseLine) drawEndMouthCard(loser, loseLine, false, loserActive, (rel - loseStart) / 0.24);

      // Skip to Result Card button
      if (rel >= 0.70) {
        ctx.save();
        ctx.fillStyle = 'rgba(26, 18, 12, 0.90)';
        ctx.strokeStyle = 'rgba(232, 188, 96, 0.8)';
        ctx.lineWidth = 1.6;
        this._drawRoundRect(ctx, 1104, 656, 138, 40, 20);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFE89E';
        ctx.font = `700 15px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('查看战报 →', 1173, 676);
        ctx.restore();
        this._addBtn('skip_round_end', 1104, 656, 138, 40, () => game.skipRoundEnd());
      }
    }

    // Pause overlay
    if (game.paused) {
      ctx.save();
      ctx.fillStyle = 'rgba(14, 10, 8, 0.72)';
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);
      ctx.fillStyle = '#F5E7C8';
      ctx.font = `900 54px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.fillText('休战暂歇', 640, 260);
      const btns = [
        { id: 'resume', label: '继续激战', y: 330, fn: () => { game.paused = false; game.sfx.click(); } },
        { id: 'restart', label: '重开对决', y: 406, fn: () => game.startMatch() },
        { id: 'quit', label: '返回点将', y: 482, fn: () => { game.paused = false; game.openSelect(); } },
      ];
      btns.forEach((b) => {
        ctx.fillStyle = b.id === 'resume' ? '#B52B27' : 'rgba(46, 36, 28, 0.92)';
        ctx.strokeStyle = '#E0B862';
        ctx.lineWidth = 2;
        this._drawRoundRect(ctx, 510, b.y, 260, 56, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF5DF';
        ctx.font = `700 22px ${FONT_SANS}`;
        ctx.fillText(b.label, 640, b.y + 30);
        this._addBtn(`pause_${b.id}`, 510, b.y, 260, 56, b.fn);
      });
      ctx.restore();
    }
  }

  _renderCutIn(ctx, cutIn) {
    const f = cutIn.fighter;
    const p = cutIn.timer / cutIn.maxTimer;
    const alpha = Math.min(1, p * 3.2);
    const dir = f.slot === 0 ? 1 : -1;
    ctx.save();
    ctx.globalAlpha = alpha;
    // Diagonal ink banner band (pure calligraphy + vermilion seal, zero portrait!)
    ctx.fillStyle = 'rgba(16, 11, 9, 0.84)';
    ctx.beginPath();
    ctx.moveTo(0, 224);
    ctx.lineTo(WORLD.width, 182);
    ctx.lineTo(WORLD.width, 368);
    ctx.lineTo(0, 410);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = f.data.palette.glow || '#E8C268';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Dynamic ink-gold speed slashes
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(244, 206, 114, 0.24)';
    ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i++) {
      const sy = 296 + i * 24;
      ctx.beginPath();
      ctx.moveTo(0, sy + 20);
      ctx.lineTo(WORLD.width, sy - 20);
      ctx.stroke();
    }
    ctx.restore();

    // Vermilion classical seal emblem (名将朱砂字印，完全不渲染人物头像)
    const sealText = f.data.titleSeal || (f.data.name ? f.data.name[0] : '武');
    const sealX = f.slot === 0 ? 316 : 964;
    const sealY = 294;
    ctx.save();
    ctx.translate(sealX, sealY);
    ctx.rotate(dir * -0.06);
    ctx.fillStyle = '#B82924';
    ctx.strokeStyle = '#FFE496';
    ctx.lineWidth = 3;
    this._drawRoundRect(ctx, -38, -38, 76, 76, 10);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 228, 150, 0.55)';
    ctx.lineWidth = 1.4;
    this._drawRoundRect(ctx, -32, -32, 64, 64, 6);
    ctx.stroke();
    ctx.fillStyle = '#FFF5DC';
    ctx.font = `900 44px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sealText, 0, 2);
    ctx.restore();

    // Ultimate calligraphy
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.90)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = f.data.palette.accent || '#FFE69A';
    ctx.font = `900 72px ${FONT_SERIF}`;
    ctx.fillText(f.data.skills.ult.name, 640, 274);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFF2D6';
    ctx.font = `600 25px ${FONT_SERIF}`;
    ctx.fillText(`“${f.data.skills.ult.quote}”`, 640, 338);
    ctx.restore();
  }

  // 竖屏原生全屏 5 幕入场动画（铺满 0..stageW x 0..viewH，绝不压缩到顶部小盒子，彻底消除上中分层！）
  _renderPortraitEntrance(ctx, game, stageX, stageW, viewH, hudScale, hudTop) {
    const [f0, f1] = game.fighters;
    const el = game.introElapsed || 0;
    const cx = stageX + stageW * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(stageX, 0, stageW, viewH);
    ctx.clip();

    if (el < 2.10) {
      // 第 1 幕：古战场全景建立镜头（Cover 全屏铺满，无任何独立矩形区域）
      const coverS = Math.max(stageW / WORLD.width, viewH / WORLD.height);
      const coverOx = stageX + (stageW - WORLD.width * coverS) * 0.5;
      const coverOy = (viewH - WORLD.height * coverS) * 0.5;
      ctx.save();
      ctx.translate(coverOx, coverOy);
      ctx.scale(coverS, coverS);
      drawStageEstablishingShot(ctx, game.stage, game.globalTime, el / 2.10, game.bannerSub);
      ctx.restore();
    } else if (el < 4.40) {
      // 第 2 幕：全屏观战名将面部特写 + 战场风貌
      const p = (el - 2.10) / 2.30;
      const fade = Math.max(0, Math.min(1, p < 0.12 ? p / 0.12 : p > 0.88 ? (1 - p) / 0.12 : 1));
      const vig = ctx.createRadialGradient(cx, viewH * 0.5, stageW * 0.25, cx, viewH * 0.5, viewH * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(10, 6, 4, 0.34)');
      ctx.fillStyle = vig;
      ctx.fillRect(stageX, 0, stageW, viewH);

      const guests = game.spectators || [];
      const assists = game.spectatorAssists || [];
      ctx.save();
      ctx.globalAlpha = fade;
      if (guests.length >= 2) {
        const easeIn = Math.min(1, p * 2.8);
        const slide = (1 - Math.pow(1 - easeIn, 3)) * 34;
        const specXs = [cx - stageW * 0.24 - slide, cx + stageW * 0.24 + slide];
        const fy = Math.round(viewH * 0.19);
        for (let i = 0; i < 2; i++) {
          const gData = guests[i];
          const assist = assists[i];
          const fx = specXs[i];
          drawHeroFaceCloseUp(ctx, gData, fx, fy, 0.44, game.globalTime, i === 0 ? 1 : -1);
          const pw = 116, ph = assist ? 36 : 24;
          const px = fx - pw * 0.5, py = fy + 44;
          ctx.fillStyle = 'rgba(18, 13, 10, 0.84)';
          ctx.strokeStyle = assist ? '#FFE478' : 'rgba(229, 190, 110, 0.65)';
          ctx.lineWidth = assist ? 1.5 : 1.1;
          this._drawRoundRect(ctx, px, py, pw, ph, 8);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillStyle = '#FFECC0';
          ctx.font = `800 12px ${FONT_SERIF}`;
          ctx.fillText(`观战 · ${gData.name}`, fx, py + 4);
          if (assist) {
            ctx.fillStyle = '#FFD25A';
            ctx.font = `700 10px ${FONT_SANS}`;
            ctx.fillText(`★同朝援(${assist.dynastyLabel})`, fx, py + 20);
          }
        }
      }
      const caption = game.stage.crowdCaption || `${game.stage.name} · 群雄助威，三军观战`;
      ctx.fillStyle = '#FFE89E';
      ctx.font = `800 13px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 8;
      ctx.fillText(`【${game.stage.name}】 ${caption}`, cx, Math.round(viewH * 0.33));
      ctx.shadowBlur = 0;
      ctx.restore();
    } else if (el < 8.00) {
      // 第 3a / 3b 幕：主将迈步入场 + 全屏无缝高清面部特写圆镜
      const isP1 = el < 6.20;
      const slot = isP1 ? 0 : 1;
      const f = game.fighters[slot];
      const p = isP1 ? (el - 4.40) / 1.80 : (el - 6.20) / 1.80;
      const ease = 1 - Math.pow(1 - Math.min(1, p * 2.4), 3);
      const slideX = (1 - ease) * (isP1 ? -48 : 48);

      // 柔和全屏侧向聚光，无任何分界线
      const grad = ctx.createLinearGradient(stageX, 0, stageX, viewH);
      grad.addColorStop(0, 'rgba(12, 8, 6, 0.34)');
      grad.addColorStop(0.5, 'rgba(12, 8, 6, 0.08)');
      grad.addColorStop(1, 'rgba(12, 8, 6, 0.24)');
      ctx.fillStyle = grad;
      ctx.fillRect(stageX, 0, stageW, viewH);

      const faceX = cx + slideX;
      const faceY = Math.round(viewH * 0.20);
      drawHeroFaceCloseUp(ctx, f.data, faceX, faceY, 0.66, game.globalTime, isP1 ? 1 : -1);

      const assist = f.data.dynastyAssist || (game.spectatorAssists && game.spectatorAssists[slot]);
      const cardW = Math.min(stageW - 44, 290);
      const cardH = assist ? 74 : 58;
      const cardX = faceX - cardW * 0.5;
      const cardY = faceY + 62;
      ctx.save();
      ctx.fillStyle = 'rgba(18, 12, 9, 0.84)';
      ctx.strokeStyle = isP1 ? '#F2C866' : '#F0765C';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, cardX, cardY, cardW, cardH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = isP1 ? '#FFE89E' : '#FFB49E';
      ctx.font = `900 18px ${FONT_SERIF}`;
      ctx.fillText(`${f.data.name} · ${f.data.courtesy || '名将'}`, faceX, cardY + 8);
      ctx.fillStyle = '#E8D8B8';
      ctx.font = `600 11.5px ${FONT_SANS}`;
      ctx.fillText(`${f.data.era} · 兵刃：${f.data.weaponName}`, faceX, cardY + 33);
      if (assist) {
        ctx.fillStyle = '#FFD25A';
        ctx.font = `700 11px ${FONT_SANS}`;
        ctx.fillText(`★ 同朝观战助威(${assist.dynastyLabel}) · 战力加成`, faceX, cardY + 52);
      }
      ctx.restore();
    } else if (el < 9.40) {
      // 第 4 幕：全屏无缝「P1 VS P2」书法对决冲击
      const p = (el - 8.00) / 1.40;
      const slam = Math.min(1, p / 0.24);
      const slamEase = 1 - Math.pow(1 - slam, 4);
      const scaleBounce = p < 0.24 ? (1.85 - 0.85 * slamEase) : (1.0 + (p - 0.24) * 0.06);

      const bg = ctx.createRadialGradient(cx, viewH * 0.34, 40, cx, viewH * 0.38, viewH * 0.72);
      bg.addColorStop(0, 'rgba(82, 22, 14, 0.22)');
      bg.addColorStop(0.55, 'rgba(24, 12, 8, 0.20)');
      bg.addColorStop(1, 'rgba(8, 5, 4, 0.38)');
      ctx.fillStyle = bg;
      ctx.fillRect(stageX, 0, stageW, viewH);

      const vsY = Math.round(viewH * 0.26);
      // 柔和辐射速度线
      ctx.save();
      ctx.translate(cx, vsY);
      ctx.rotate(game.globalTime * 0.45);
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 206, 98, 0.09)' : 'rgba(230, 74, 42, 0.08)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * viewH, Math.sin(a) * viewH);
        ctx.lineTo(Math.cos(a + 0.08) * viewH, Math.sin(a + 0.08) * viewH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const offset = (1 - slamEase) * 90;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      // P1 Name
      ctx.save();
      ctx.translate(cx - stageW * 0.27 - offset, vsY);
      ctx.scale(scaleBounce, scaleBounce);
      ctx.font = `900 34px ${FONT_SERIF}`;
      ctx.strokeStyle = '#1B0E08';
      ctx.lineWidth = 6;
      ctx.strokeText(f0.data.name, 0, 0);
      ctx.fillStyle = '#FFE28A';
      ctx.fillText(f0.data.name, 0, 0);
      ctx.restore();
      // P2 Name
      ctx.save();
      ctx.translate(cx + stageW * 0.27 + offset, vsY);
      ctx.scale(scaleBounce, scaleBounce);
      ctx.font = `900 34px ${FONT_SERIF}`;
      ctx.strokeStyle = '#1B0A08';
      ctx.lineWidth = 6;
      ctx.strokeText(f1.data.name, 0, 0);
      ctx.fillStyle = '#FF866A';
      ctx.fillText(f1.data.name, 0, 0);
      ctx.restore();
      // VS
      ctx.save();
      ctx.translate(cx, vsY);
      ctx.scale(scaleBounce * 1.1, scaleBounce * 1.1);
      ctx.font = `italic 900 38px ${FONT_SERIF}`;
      ctx.strokeStyle = '#1B0A08';
      ctx.lineWidth = 7;
      ctx.strokeText('VS', 0, 0);
      ctx.fillStyle = '#FFF6D6';
      ctx.fillText('VS', 0, 0);
      ctx.restore();
      ctx.restore();
    } else if (el >= 9.50 && game.introDialogue) {
      // 第 5 幕：全屏原生清晰嘴边战前发言气泡（精准指向人物嘴角，自动多行换行，严防超框！）
      const p1Active = el >= 9.50 && el < 10.50;
      const p2Active = el >= 10.50;
      const wt = this._worldTransform || { scale: 1, ox: stageX, oy: 0 };
      const highestHeadY = wt.oy + (Math.min(f0.y, f1.y) - 166) * wt.scale;
      const drawPortBanter = (fighter, text, isLeft, active, fadeProg) => {
        const mouthX = wt.ox + (fighter.x + (isLeft ? 14 : -14)) * wt.scale;
        const mouthY = wt.oy + (fighter.y - 122) * wt.scale;
        // 若两人气泡同屏，将非当前发言者略微上提错层，避免长台词气泡重叠
        const yShift = isLeft ? (p2Active ? -82 : 0) : 0;
        this._drawMouthSpeechBubble(ctx, {
          mouthX,
          mouthY,
          fighter,
          subtitle: fighter.data.courtesy || '名将',
          text,
          isLeft,
          active,
          fadeProg,
          boundsX: stageX,
          boundsW: stageW,
          minTopY: Math.max((this.safe.top || 0) + 84, 90),
          maxBottomY: highestHeadY,
          accentColor: isLeft ? '#FFE180' : '#FF8A70',
          compact: true,
          yShift,
        });
      };
      if (el >= 9.50) drawPortBanter(f0, game.introDialogue[0], true, p1Active, (el - 9.50) / 0.25);
      if (el >= 10.50) drawPortBanter(f1, game.introDialogue[1], false, p2Active, (el - 10.50) / 0.25);
    }

    // 全屏无缝转场柔雾（覆盖完整 0..stageW x 0..viewH，绝无半截黑框）
    for (const cutT of [2.10, 4.40, 6.20, 8.00, 9.40]) {
      const dist = Math.abs(el - cutT);
      if (dist < 0.16) {
        const veilAlpha = (1 - dist / 0.16) * (cutT === 2.10 || cutT === 9.40 ? 0.58 : 0.36);
        ctx.fillStyle = `rgba(10, 7, 5, ${veilAlpha})`;
        ctx.fillRect(stageX, 0, stageW, viewH);
      }
    }

    // 右上角原生清晰「跳过开场 →」按钮（第5幕HUD血条出现后自动下移避让，零重叠！）
    const skW = 86, skH = 26;
    const skX = stageX + stageW - skW - 12;
    const hudShown = el >= 9.40;
    const skY = hudShown ? Math.max((this.safe.top || 0) + Math.round(stageW * 0.145), 52) : Math.max((this.safe.top || 0) + 8, 12);
    ctx.fillStyle = 'rgba(20, 14, 10, 0.76)';
    ctx.strokeStyle = 'rgba(232, 188, 96, 0.78)';
    ctx.lineWidth = 1.2;
    this._drawRoundRect(ctx, skX, skY, skW, skH, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE89E';
    ctx.font = `700 11.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('跳过开场 →', skX + skW * 0.5, skY + skH * 0.5 + 0.5);
    ctx.restore();

    // 将按钮映射回 hudScale/hudTop 坐标系，保持点击事件 100% 精准响应
    if (hudScale > 0) {
      this._addBtn(
        'skip_entrance',
        (skX - stageX) / hudScale,
        (skY - hudTop) / hudScale,
        skW / hudScale,
        skH / hudScale,
        () => game.skipEntrance()
      );
    }
  }

  // 竖屏原生高清结算嘴边发言剧场（归位后玩家在左嘴边说、电脑/P2在右嘴边回应，绝不超框、绝不偏离人物）
  _renderPortraitRoundEndDialogue(ctx, game, stageX, stageW, viewH, hudScale, hudTop) {
    const vt = game.victoryTier;
    if (!vt || !vt.endDialogue || !game.matchWinner) return;
    const rel = game.roundEndElapsed || 0;
    const winner = game.matchWinner;
    const loser = winner === game.fighters[0] ? game.fighters[1] : game.fighters[0];
    const [winLine, loseLine] = vt.endDialogue;
    const hpPctNum = Math.max(1, Math.round((vt.hpPct || 0) * 100));
    const safeTop = Math.max(this.safe.top || 0, 0);
    const safeBot = Math.max(this.safe.bottom || 0, 0);
    const wt = this._worldTransform || { scale: 1, ox: stageX, oy: 0 };

    ctx.save();
    ctx.beginPath();
    ctx.rect(stageX, 0, stageW, viewH);
    ctx.clip();

    // 顶部战绩评级铭牌（归位完成 rel >= 0.68s 准时弹出）
    const topBadgeY = Math.max(safeTop + Math.round(stageW * 0.145) + 32, 84);
    if (rel >= 0.68) {
      const bText = `【${vt.label}】 ${winner.data.name} 胜 · 余血 ${hpPctNum}%`;
      ctx.font = `900 14px ${FONT_SERIF}`;
      const bw = Math.min(stageW - 28, Math.max(190, ctx.measureText(bText).width + 36));
      const bh = 30;
      const bx = stageX + (stageW - bw) * 0.5;
      ctx.fillStyle = 'rgba(18, 13, 10, 0.90)';
      ctx.strokeStyle = vt.color;
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, bx, topBadgeY, bw, bh, 15);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = vt.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bText, stageX + stageW * 0.5, topBadgeY + bh * 0.5 + 0.5);
    }

    // 待双方平滑归位至左右初始位置后（rel >= 0.70s），在各自嘴角上方准时弹出跟随发言气泡！
    const winStart = 0.70;
    const loseStart = 2.05;
    const winnerActive = rel >= winStart && rel < loseStart;
    const loserActive = rel >= loseStart;

    const highestHeadY = wt.oy + (Math.min(winner.y, loser.y) - 166) * wt.scale;
    const drawFighterMouthEnd = (fighter, text, isWinner, active, fadeProg, yShift) => {
      const isLeft = fighter.slot === 0;
      const roleTag = isWinner
        ? (vt.id === 'crush' ? '碾压胜者' : vt.id === 'narrow' ? '险胜致敬' : '胜者')
        : (vt.id === 'crush' ? '败者叹服' : vt.id === 'narrow' ? '惜败回应' : '败者回应');
      const mouthX = wt.ox + (fighter.x + (isLeft ? 14 : -14)) * wt.scale;
      const mouthY = wt.oy + (fighter.y - (isWinner ? 118 : 98)) * wt.scale;
      this._drawMouthSpeechBubble(ctx, {
        mouthX,
        mouthY,
        fighter,
        subtitle: roleTag,
        text,
        isLeft,
        active,
        fadeProg,
        boundsX: stageX,
        boundsW: stageW,
        minTopY: topBadgeY + 38,
        maxBottomY: highestHeadY,
        accentColor: isWinner ? vt.color : '#F0A898',
        compact: true,
        yShift,
      });
    };

    if (rel >= winStart && winLine) {
      // 当败者开始接话时，胜者气泡优雅上移错层，确保两条长对话互不遮挡且双人面部 100% 完整露出
      drawFighterMouthEnd(winner, winLine, true, winnerActive, (rel - winStart) / 0.24, loserActive ? -82 : 0);
    }
    if (rel >= loseStart && loseLine) {
      drawFighterMouthEnd(loser, loseLine, false, loserActive, (rel - loseStart) / 0.24, 0);
    }

    // 底部居中「查看战报 →」按钮（避开底部安全区）
    if (rel >= 0.70) {
      const btnW = 132, btnH = 36;
      const btnX = stageX + (stageW - btnW) * 0.5;
      const btnY = viewH - safeBot - btnH - 22;
      ctx.fillStyle = 'rgba(24, 17, 12, 0.92)';
      ctx.strokeStyle = 'rgba(236, 194, 102, 0.85)';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, btnX, btnY, btnW, btnH, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE89E';
      ctx.font = `700 13.5px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('查看战报 →', btnX + btnW * 0.5, btnY + btnH * 0.5 + 0.5);

      if (hudScale > 0) {
        this._addBtn(
          'skip_round_end',
          (btnX - stageX) / hudScale,
          (btnY - hudTop) / hudScale,
          btnW / hudScale,
          btnH / hudScale,
          () => game.skipRoundEnd()
        );
      }
    }
    ctx.restore();
  }

  // Act 2: Live-Arena Sideline Camera Pan Overlay (no opaque backdrop — real trees, weather, civilians & guest generals show live!)
  _renderSpectatorCloseUp(ctx, game, prog) {
    const w = WORLD.width, h = WORLD.height;
    const p = Math.max(0, Math.min(1, prog));
    const fade = p < 0.12 ? (p / 0.12) : (p > 0.88 ? (1 - p) / 0.12 : 1);

    ctx.save();
    // Soft cinematic edge vignette keeping the zoomed live battlefield crystal clear
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, 260, w * 0.5, h * 0.5, 800);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(10, 6, 4, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Cinema widescreen letterbox bars (landscape only; portrait uses seamless vertical framing)
    if (!game.isPortraitMode) {
      ctx.fillStyle = '#0A0705';
      ctx.fillRect(0, 0, w, 66);
      ctx.fillRect(0, h - 66, w, 66);
      ctx.strokeStyle = 'rgba(228, 184, 96, 0.62)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 66); ctx.lineTo(w, 66);
      ctx.moveTo(0, h - 66); ctx.lineTo(w, h - 66);
      ctx.stroke();
    }

    // Live-scene atmospheric caption (below spectator medallions in portrait so it never collides with top plaque)
    ctx.globalAlpha = Math.max(0, Math.min(1, fade));
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 ${game.isPortraitMode ? 18 : 22}px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const caption = game.stage.crowdCaption || `${game.stage.name} · 群雄助威，三军观战`;
    ctx.fillText(`【${game.stage.name}】 ${caption}`, w * 0.5, game.isPortraitMode ? 396 : 34);

    // Sideline Spectator Face Close-Ups (场边观战名将面部特写!)
    const guests = game.spectators || [];
    const assists = game.spectatorAssists || [];
    if (guests.length >= 2) {
      const easeIn = Math.min(1, p * 2.8);
      const slide = (1 - Math.pow(1 - easeIn, 3)) * 80;
      const specSpots = game.isPortraitMode ? [520, 760] : [350, 930];
      const faceScale = game.isPortraitMode ? 0.78 : 0.96;
      for (let i = 0; i < 2; i++) {
        const gData = guests[i];
        const assist = assists[i];
        const fx = specSpots[i] + (i === 0 ? -slide : slide);
        const fy = game.isPortraitMode ? 245 : 275;
        drawHeroFaceCloseUp(ctx, gData, fx, fy, faceScale, game.globalTime, i === 0 ? 1 : -1);

        // Spectator name + dynasty assist pill below close-up
        const pw = 176, ph = assist ? 52 : 38;
        const px = fx - pw * 0.5, py = fy + (game.isPortraitMode ? 76 : 92);
        ctx.save();
        ctx.fillStyle = 'rgba(18, 13, 10, 0.88)';
        ctx.strokeStyle = assist ? '#FFE478' : 'rgba(229, 190, 110, 0.65)';
        ctx.lineWidth = assist ? 2 : 1.4;
        this._drawRoundRect(ctx, px, py, pw, ph, 10);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#FFECC0';
        ctx.font = `900 16px ${FONT_SERIF}`;
        ctx.fillText(`观战 · ${gData.name}`, fx, py + 7);
        if (assist) {
          ctx.fillStyle = '#FFD25A';
          ctx.font = `700 12px ${FONT_SANS}`;
          ctx.fillText(`★ 同朝援(${assist.dynastyLabel})`, fx, py + 29);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // Act 3a / 3b: Live-Arena Hero Walk-In Close-Up + Fused Ultra-Refined Hero Face Close-Up Medallion!
  _renderHeroFaceoffCloseUp(ctx, game, slot, prog) {
    const w = WORLD.width, h = WORLD.height;
    const p = Math.max(0, Math.min(1, prog));
    const f = game.fighters[slot];
    const isLeft = slot === 0;
    const ease = 1 - Math.pow(1 - Math.min(1, p * 2.4), 3);

    ctx.save();
    // Subtle directional spotlight on the live arena without hiding the real battlefield behind!
    const grad = ctx.createLinearGradient(isLeft ? w : 0, 0, isLeft ? w * 0.45 : w * 0.55, 0);
    grad.addColorStop(0, 'rgba(12, 8, 6, 0.72)');
    grad.addColorStop(1, 'rgba(12, 8, 6, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Cinema widescreen bars (landscape only)
    if (!game.isPortraitMode) {
      ctx.fillStyle = '#0A0705';
      ctx.fillRect(0, 0, w, 60);
      ctx.fillRect(0, h - 60, w, 60);
      ctx.strokeStyle = isLeft ? 'rgba(242, 200, 102, 0.65)' : 'rgba(240, 118, 92, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 60); ctx.lineTo(w, 60);
      ctx.moveTo(0, h - 60); ctx.lineTo(w, h - 60);
      ctx.stroke();
    }

    // Fused Ultra-Refined Hero Face Close-Up Lens positioned opposite the live striding fighter!
    const slideX = (1 - ease) * (isLeft ? 150 : -150);
    const faceX = (isLeft ? 940 : 340) + slideX;
    const faceY = 305;
    drawHeroFaceCloseUp(ctx, f.data, faceX, faceY, 1.38 + p * 0.06, game.globalTime, isLeft ? -1 : 1);

    // Hero Nameplate, Title, Weapon, Stage Affinity & Same-Dynasty Assist directly below the refined face close-up
    const assist = f.data.dynastyAssist || (game.spectatorAssists && game.spectatorAssists[slot]);
    const cardW = 410, cardH = assist ? 132 : 112;
    const cardX = faceX - cardW * 0.5;
    const cardY = 468;
    ctx.fillStyle = 'rgba(18, 12, 9, 0.90)';
    ctx.strokeStyle = isLeft ? '#FFE180' : '#FF8A72';
    ctx.lineWidth = 2.4;
    this._drawRoundRect(ctx, cardX, cardY, cardW, cardH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isLeft ? '#FFF2C6' : '#FFD6C8';
    ctx.font = `900 34px ${FONT_SERIF}`;
    ctx.fillText(`${f.data.name}`, faceX, cardY + 12);

    ctx.fillStyle = '#E6D6B4';
    ctx.font = `700 16px ${FONT_SANS}`;
    ctx.fillText(`${f.data.era || ''} · ${f.data.courtesy || ''} · ${f.data.weaponName || ''}`, faceX, cardY + 54);

    const aff = f.stageAffinity || f.data.stageAffinity;
    if (aff && aff.label) {
      ctx.fillStyle = aff.color;
      ctx.font = `800 15px ${FONT_SANS}`;
      ctx.fillText(`★ ${aff.label}（${aff.detail || ''}）`, faceX, cardY + 80);
    } else {
      ctx.fillStyle = '#C8B89A';
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillText(`战场 · ${game.stage.name}`, faceX, cardY + 80);
    }

    if (assist) {
      ctx.fillStyle = '#FFE488';
      ctx.font = `800 14px ${FONT_SANS}`;
      ctx.fillText(`⚑ 同朝援阵(${assist.guestName}) · ${assist.detail}`, faceX, cardY + 105);
    }

    // Top act banner
    ctx.fillStyle = isLeft ? '#FFE89E' : '#FFB4A0';
    ctx.font = `800 22px ${FONT_SERIF}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(isLeft ? `先手登场 · ${f.data.name}` : `迎战强敌 · ${f.data.name}`, w * 0.5, 31);
    ctx.restore();
  }

  // Act 4: Giant Zoomed "WHO VS WHO" Fiery Impact Slam overlaid directly on the LIVE Battlefield!
  _renderGiantVsSplash(ctx, game, prog) {
    const w = WORLD.width, h = WORLD.height;
    const p = Math.max(0, Math.min(1, prog));
    const [f0, f1] = game.fighters;
    const slam = Math.min(1, p / 0.24);
    const slamEase = 1 - Math.pow(1 - slam, 4);
    const scaleBounce = p < 0.24 ? (2.15 - 1.15 * slamEase) : (1.0 + (p - 0.24) * 0.08);

    ctx.save();
    // Translucent dramatic crimson-ink tint so the LIVE stage, weather & facing heroes remain visible!
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 120, w * 0.5, h * 0.5, 820);
    bg.addColorStop(0, 'rgba(82, 22, 14, 0.20)');
    bg.addColorStop(0.6, 'rgba(24, 12, 8, 0.26)');
    bg.addColorStop(1, 'rgba(8, 5, 4, 0.42)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Radiating golden impact speed rays
    ctx.save();
    ctx.translate(w * 0.5, h * 0.45);
    ctx.rotate(game.globalTime * 0.5);
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 206, 98, 0.14)' : 'rgba(230, 74, 42, 0.12)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 800, Math.sin(a) * 800);
      ctx.lineTo(Math.cos(a + 0.09) * 800, Math.sin(a + 0.09) * 800);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Giant zoomed P1 Name (Left) & P2 Name (Right) slamming inward
    const nameOffset = (1 - slamEase) * 260;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    ctx.save();
    ctx.translate(310 - nameOffset, h * 0.42);
    ctx.scale(scaleBounce, scaleBounce);
    ctx.font = `900 108px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#1B0E08';
    ctx.lineWidth = 14;
    ctx.strokeText(f0.data.name, 0, 0);
    const g1 = ctx.createLinearGradient(0, -56, 0, 56);
    g1.addColorStop(0, '#FFF9D6');
    g1.addColorStop(0.55, '#FFD364');
    g1.addColorStop(1, '#D48A28');
    ctx.fillStyle = g1;
    ctx.fillText(f0.data.name, 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(w - 310 + nameOffset, h * 0.42);
    ctx.scale(scaleBounce, scaleBounce);
    ctx.font = `900 108px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#1B0A08';
    ctx.lineWidth = 14;
    ctx.strokeText(f1.data.name, 0, 0);
    const g2 = ctx.createLinearGradient(0, -56, 0, 56);
    g2.addColorStop(0, '#FFE4D8');
    g2.addColorStop(0.55, '#FF7656');
    g2.addColorStop(1, '#B8261E');
    ctx.fillStyle = g2;
    ctx.fillText(f1.data.name, 0, 0);
    ctx.restore();

    // Center Monumental Fiery "VS" Emblem
    ctx.save();
    ctx.translate(w * 0.5, h * 0.42);
    const vsScale = p < 0.24 ? (2.8 - 1.8 * slamEase) : (1.0 + Math.sin(p * 12) * 0.04);
    ctx.scale(vsScale, vsScale);
    const vg = ctx.createRadialGradient(0, 0, 12, 0, 0, 118);
    vg.addColorStop(0, 'rgba(255, 240, 160, 0.95)');
    vg.addColorStop(0.45, 'rgba(235, 86, 32, 0.72)');
    vg.addColorStop(1, 'rgba(180, 28, 16, 0)');
    ctx.fillStyle = vg;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `italic 900 124px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#2A0D08';
    ctx.lineWidth = 16;
    ctx.strokeText('VS', 0, 4);
    ctx.fillStyle = '#FFF3B0';
    ctx.fillText('VS', 0, 4);
    ctx.restore();

    // Bottom Stage Banner ("决战 · <战场名>")
    ctx.fillStyle = 'rgba(14, 9, 6, 0.88)';
    ctx.strokeStyle = '#E8BE64';
    ctx.lineWidth = 2.6;
    this._drawRoundRect(ctx, w * 0.5 - 240, 534, 480, 56, 28);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 28px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(`决战 · ${game.stage.name}`, w * 0.5, 563);

    if (p < 0.16) {
      ctx.fillStyle = `rgba(255, 246, 210, ${(1 - p / 0.16) * 0.50})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    if (!game.isPortraitMode) {
      ctx.fillStyle = '#0A0705';
      ctx.fillRect(0, 0, w, 52);
      ctx.fillRect(0, h - 52, w, 52);
    }
    ctx.restore();
  }

  _renderBattleHUD(ctx, game) {
    const [p1, p2] = game.fighters;

    // P1 & P2 portraits
    drawGeneralPortrait(ctx, p1.data, 72, 62, 42, 1, this.pixelMode);
    drawGeneralPortrait(ctx, p2.data, 1208, 62, 42, -1, this.pixelMode);
    ctx.save();
    if (this.pixelMode) {
      ctx.strokeStyle = '#120C08';
      ctx.lineWidth = 6;
      ctx.strokeRect(28, 18, 88, 88);
      ctx.strokeRect(1164, 18, 88, 88);
      ctx.strokeStyle = '#E0B556';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(30, 20, 84, 84);
      ctx.strokeStyle = '#D94A40';
      ctx.strokeRect(1166, 20, 84, 84);
    } else {
      ctx.strokeStyle = '#E0B556';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(72, 62, 43, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#D94A40';
      ctx.beginPath(); ctx.arc(1208, 62, 43, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    // Health bars colored to match each general's authentic theme!
    const barW = 440, barH = 26, barY = 38;
    this._drawBar(ctx, 126, barY, barW, barH, p1.hp / p1.maxHp, p1.displayHp / p1.maxHp, p1.data.palette.glow, '#E3B04B', false);
    this._drawBar(ctx, 714, barY, barW, barH, p2.hp / p2.maxHp, p2.displayHp / p2.maxHp, p2.data.palette.glow, '#E3B04B', true);

    // Rage bars
    this._drawRageBar(ctx, 126, barY + 34, 340, 12, p1.rage / p1.maxRage, false, game.globalTime);
    this._drawRageBar(ctx, 814, barY + 34, 340, 12, p2.rage / p2.maxRage, true, game.globalTime);

    // Names, Archetype, Counter Status & Stage Affinity (地利↑ / 逆境↓)
    ctx.save();
    const p1Arch = p1.data.archetype && ARCHETYPES[p1.data.archetype];
    const p2Arch = p2.data.archetype && ARCHETYPES[p2.data.archetype];
    const p1Rel = getCounterRelation(p1.data, p2.data);
    const p1Aff = p1.stageAffinity || p1.data.stageAffinity;
    const p2Aff = p2.stageAffinity || p2.data.stageAffinity;
    ctx.font = `bold 20px ${FONT_SERIF}`;
    ctx.fillStyle = '#F7EBD2';
    ctx.textAlign = 'left';
    const p1Tag = p1Arch ? ` [${archetypeDisplayName(p1Arch.id, p1Arch.name)}]` : '';
    const p1Disp = `${generalDisplayName(p1.data)}${p1Tag}`;
    ctx.fillText(p1Disp, 126, 28);
    let p1ExtraX = 134 + ctx.measureText(p1Disp).width;
    if (p1Rel.label) {
      ctx.font = `700 13px ${FONT_SANS}`;
      ctx.fillStyle = p1Rel.status === 'advantage' ? '#FFE178' : '#FF8C7A';
      const relTxt = p1Rel.status === 'advantage' ? t('advLabel') : t('disLabel');
      ctx.fillText(relTxt, p1ExtraX, 27);
      p1ExtraX += ctx.measureText(relTxt).width + 8;
    }
    if (p1Aff && p1Aff.short) {
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.fillStyle = p1Aff.color;
      ctx.fillText(p1Aff.short, p1ExtraX, 27);
    }

    ctx.font = `bold 20px ${FONT_SERIF}`;
    ctx.fillStyle = '#F7EBD2';
    ctx.textAlign = 'right';
    const p2Tag = p2Arch ? `[${archetypeDisplayName(p2Arch.id, p2Arch.name)}] ` : '';
    const p2Disp = `${p2Tag}${generalDisplayName(p2.data)}`;
    ctx.fillText(p2Disp, 1154, 28);
    if (p2Aff && p2Aff.short) {
      const p2W = ctx.measureText(p2Disp).width;
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.fillStyle = p2Aff.color;
      ctx.fillText(p2Aff.short, 1146 - p2W, 27);
    }

    // Live Weather Affinity & Same-Dynasty Assist Status below rage bars
    const drawSideStatus = (fighter, assist, alignLeft, baseX) => {
      const parts = [];
      if (fighter.weatherAffinity && fighter.weatherAffinity.label) {
        parts.push({ text: fighter.weatherAffinity.label, color: fighter.weatherAffinity.color });
      }
      if (assist) {
        parts.push({ text: `★同朝援(${assist.guestName})`, color: '#FFE488' });
      }
      if (!parts.length) return;
      ctx.save();
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.textAlign = alignLeft ? 'left' : 'right';
      ctx.textBaseline = 'top';
      let curX = baseX;
      parts.forEach((pt) => {
        ctx.fillStyle = pt.color;
        ctx.fillText(pt.text, curX, 92);
        const w = ctx.measureText(pt.text).width + 10;
        curX += alignLeft ? w : -w;
      });
      ctx.restore();
    };
    const assists = game.spectatorAssists || [];
    drawSideStatus(p1, assists[0], true, 126);
    drawSideStatus(p2, assists[1], false, 1154);

    // BO3 win seals (tower and gauntlet floors 1-4 are single-round; gauntlet floors 5-6 are BO3!)
    const showSecondSeal = game.mode !== 'tower' && (game.mode !== 'gauntlet' || game.gauntletFloor >= 5);
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = p1.wins > i ? '#D93B2B' : 'rgba(255,255,255,0.18)';
      ctx.strokeStyle = '#E0B556';
      ctx.lineWidth = 2;
      if (i === 0 || showSecondSeal) {
        ctx.beginPath();
        ctx.arc(544 - i * 26, 86, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = p2.wins > i ? '#D93B2B' : 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(736 + i * 26, 86, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Center war-drum timer (square retro arcade clock in pixelMode)
    if (this.pixelMode) {
      ctx.fillStyle = '#120C08';
      ctx.fillRect(594, 16, 92, 78);
      ctx.fillStyle = '#241B14';
      ctx.fillRect(598, 20, 84, 70);
      ctx.strokeStyle = '#E0B556';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(598, 20, 84, 70);
    } else {
      ctx.fillStyle = '#241B14';
      ctx.strokeStyle = '#E0B556';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(640, 56, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const secs = Math.ceil(game.timer);
    ctx.fillStyle = secs <= 10 ? '#FF6A56' : '#FFF1CF';
    ctx.font = `900 34px ${FONT_SERIF}`;
    ctx.fillText(String(secs), 640, 57);
    ctx.restore();

    // Combo counters
    if (p1.comboCounter >= 2) {
      this._drawCombo(ctx, 130, 178, p1.comboCounter, '#E0B556', 'left');
    }
    if (p2.comboCounter >= 2) {
      this._drawCombo(ctx, 1150, 178, p2.comboCounter, '#E06452', 'right');
    }

    // Compact Pause, Mute, Pixel/Ink & Orientation (横屏/竖屏) toggles below top bar center
    const topBtns = [
      { id: 'pause_toggle', x: 488, label: game.paused ? t('resume') : t('pause'), color: '#EADCC0', bg: 'rgba(26, 19, 14, 0.78)', fn: () => { game.paused = !game.paused; game.sfx.click(); } },
      { id: 'battle_mute_toggle', x: 566, label: game.sfx.muted ? t('muted') : t('sound'), color: '#EADCC0', bg: 'rgba(26, 19, 14, 0.78)', fn: () => { game.sfx.toggleMute(); } },
      { id: 'pixel_mode_toggle', x: 644, label: this.pixelMode ? t('pixel64') : t('inkStyle'), color: this.pixelMode ? '#FFE184' : '#EADCC0', bg: 'rgba(54, 34, 18, 0.90)', fn: () => { this.pixelMode = !this.pixelMode; game.sfx.click(); } },
      { id: 'orient_toggle', x: 722, label: this.battleOrientation === 'portrait' ? t('landscape') : t('portrait'), color: '#9EE4FF', bg: 'rgba(26, 42, 58, 0.90)', fn: () => { this.battleOrientation = this.battleOrientation === 'portrait' ? 'landscape' : 'portrait'; game.sfx.click(); } },
    ];
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.58)';
    ctx.lineWidth = 1.8;
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    topBtns.forEach((b) => {
      ctx.fillStyle = b.bg;
      if (this.pixelMode) {
        ctx.fillRect(b.x, 108, 70, 28);
        ctx.strokeRect(b.x, 108, 70, 28);
      } else {
        this._drawRoundRect(ctx, b.x, 108, 70, 28, 6);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = b.color;
      ctx.fillText(b.label, b.x + 35, 123);
      this._addBtn(b.id, b.x, 108, 70, 28, b.fn);
    });
    ctx.restore();

    if (game.mode === 'tower' || game.mode === 'gauntlet') {
      const isG = game.mode === 'gauntlet';
      const prof = isG ? game.getGauntletProfile(game.gauntletFloor) : game.getTowerProfile(game.towerFloor);
      ctx.save();
      ctx.fillStyle = isG ? 'rgba(92, 26, 118, 0.90)' : 'rgba(128, 36, 26, 0.90)';
      ctx.strokeStyle = isG ? '#E890FF' : '#FFE68A';
      ctx.lineWidth = 1.6;
      ctx.fillRect(488, 142, 304, 24);
      ctx.strokeRect(488, 142, 304, 24);
      ctx.fillStyle = '#FFF5D0';
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isG ? `绝境爬塔第 ${game.gauntletFloor}/6 关 · ${prof.label}` : `每日名将第 ${game.towerFloor}/2 关 · ${prof.label} · 一局一胜`,
        640,
        154
      );
      ctx.restore();
    }

    // Persistent Current Battlefield & Live Weather Plaque in Battle HUD (landscape only; portrait draws native crisp plaque)
    if (game.stage && !game.isPortraitMode) {
      const wt = WEATHER_TYPES[game.weather || getStageDefaultWeather(game.stage)] || WEATHER_TYPES.sunny;
      const py = (game.mode === 'tower' || game.mode === 'gauntlet') ? 172 : 142;
      const pw = 310, ph = 28, px = 640 - pw * 0.5;
      ctx.save();
      ctx.fillStyle = 'rgba(20, 14, 10, 0.86)';
      ctx.strokeStyle = 'rgba(228, 186, 98, 0.72)';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, px, py, pw, ph, 14);
      ctx.fill();
      ctx.stroke();

      // Crimson mini seal
      ctx.fillStyle = '#B5261E';
      ctx.strokeStyle = '#FFD98C';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, px + 8, py + 4, 20, 20, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF5DF';
      ctx.font = `900 12px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(game.stage.sealChar || '战', px + 18, py + 14.5);

      // Battlefield name + Weather
      ctx.fillStyle = '#FFEBB4';
      ctx.font = `800 14px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${game.stage.name}  ·  ${wt.icon} ${wt.name}`, px + pw * 0.5 + 10, py + 14.5);
      ctx.restore();
    }

    // Dynamic Mid-Battle Weather Shift Alert Banner!
    if (game.weatherBanner && game.phase === 'fighting') {
      const wb = game.weatherBanner;
      const wt = WEATHER_TYPES[wb.weatherId] || WEATHER_TYPES.sunny;
      const fadeIn = Math.min(1, (wb.maxTimer - wb.timer) / 0.25);
      const fadeOut = Math.min(1, wb.timer / 0.35);
      const alpha = Math.min(fadeIn, fadeOut);
      const bw = 480, bh = 58, bx = 640 - bw * 0.5, by = 186;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(18, 14, 12, 0.92)';
      ctx.strokeStyle = wt.color;
      ctx.lineWidth = 2.4;
      this._drawRoundRect(ctx, bx, by, bw, bh, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = wt.color;
      ctx.font = `900 20px ${FONT_SERIF}`;
      ctx.fillText(wb.text, 640, by + 8);
      ctx.fillStyle = '#F2E5C9';
      ctx.font = `600 13px ${FONT_SANS}`;
      ctx.fillText(wb.sub, 640, by + 35);
      ctx.restore();
    }
  }

  _drawBar(ctx, x, y, w, h, ratio, trail, color, border, alignRight) {
    const r = Math.max(0, Math.min(1, ratio));
    const tr = Math.max(r, Math.min(1, trail));
    ctx.save();
    if (this.pixelMode) {
      // Classic arcade pixel health bar with stepped dark frame & segmented ticks
      ctx.fillStyle = '#120C08';
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = '#241812';
      ctx.fillRect(x, y, w, h);

      // Trailing damage bar
      const tw = Math.round((w * tr) / 4) * 4;
      ctx.fillStyle = '#F5D68A';
      ctx.fillRect(alignRight ? x + w - tw : x, y + 2, tw, h - 4);

      // Current HP fill (snapped to 4px pixel chunks)
      const fw = Math.round((w * r) / 4) * 4;
      ctx.fillStyle = r < 0.25 ? '#FF4E3A' : color;
      ctx.fillRect(alignRight ? x + w - fw : x, y + 2, fw, h - 4);
      // Top glossy retro highlight stripe
      ctx.fillStyle = 'rgba(255, 250, 230, 0.28)';
      ctx.fillRect(alignRight ? x + w - fw : x, y + 2, fw, 4);

      // Subtle vertical arcade segment ticks
      ctx.fillStyle = 'rgba(18, 12, 8, 0.35)';
      for (let sx = 44; sx < w; sx += 44) {
        ctx.fillRect(x + sx, y + 2, 2, h - 4);
      }

      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);
    } else {
      ctx.fillStyle = 'rgba(18, 12, 8, 0.78)';
      this._drawRoundRect(ctx, x, y, w, h, 5);
      ctx.fill();

      // Trailing damage bar
      ctx.fillStyle = '#F5D68A';
      const tw = w * tr;
      ctx.fillRect(alignRight ? x + w - tw : x, y + 2, tw, h - 4);

      // Current HP fill
      const fw = w * r;
      ctx.fillStyle = r < 0.25 ? '#FF4E3A' : color;
      ctx.fillRect(alignRight ? x + w - fw : x, y + 2, fw, h - 4);

      ctx.strokeStyle = border;
      ctx.lineWidth = 2.5;
      this._drawRoundRect(ctx, x, y, w, h, 5);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawRageBar(ctx, x, y, w, h, ratio, alignRight, time) {
    const r = Math.max(0, Math.min(1, ratio));
    const full = r >= 0.999;
    ctx.save();
    if (this.pixelMode) {
      ctx.fillStyle = '#120C08';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.fillStyle = '#241812';
      ctx.fillRect(x, y, w, h);
      const fw = Math.round((w * r) / 4) * 4;
      ctx.fillStyle = full ? (Math.sin(time * 12) > 0 ? '#FFF0A0' : '#F2A92E') : '#C8922E';
      ctx.fillRect(alignRight ? x + w - fw : x, y + 1, fw, h - 2);
      ctx.strokeStyle = full ? '#FFF7CC' : 'rgba(212, 165, 68, 0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
    } else {
      ctx.fillStyle = 'rgba(18, 12, 8, 0.72)';
      this._drawRoundRect(ctx, x, y, w, h, 4);
      ctx.fill();
      const fw = w * r;
      // Distinct molten-gold rage meter (pulses bright amber when 100% ready)
      ctx.fillStyle = full ? (Math.sin(time * 12) > 0 ? '#FFF0A0' : '#F2A92E') : '#C8922E';
      ctx.fillRect(alignRight ? x + w - fw : x, y + 1, fw, h - 2);
      ctx.strokeStyle = full ? '#FFF7CC' : 'rgba(212, 165, 68, 0.55)';
      ctx.lineWidth = 1.5;
      this._drawRoundRect(ctx, x, y, w, h, 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawCombo(ctx, x, y, count, color, align) {
    ctx.save();
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.font = `900 44px ${FONT_SERIF}`;
    ctx.strokeStyle = 'rgba(18, 12, 8, 0.85)';
    ctx.lineWidth = 5;
    const txt = `${count} 连击`;
    ctx.strokeText(txt, x, y);
    ctx.fillText(txt, x, y);
    ctx.restore();
  }

  _drawMoveSlider(ctx, x, y, w, h, knobR, screenSpace, activeLeft, activeRight, isCircle = false) {
    if (isCircle) {
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const R = Math.min(w, h) * 0.5;
      this.moveSlider = { x, y, w, h, knobR, screenSpace, isCircle: true, cx, cy, R };
      const nx = Math.max(-1, Math.min(1, this.moveKnobX || (activeRight ? 1 : activeLeft ? -1 : 0)));
      const ny = Math.max(-1, Math.min(1, this.moveKnobY || 0));
      const maxOff = Math.max(14, R - knobR * 0.72);
      const kx = cx + nx * maxOff;
      const ky = cy + ny * maxOff;
      const moving = Math.hypot(nx, ny) > 0.2;

      ctx.save();
      ctx.fillStyle = moving ? 'rgba(26, 20, 14, 0.44)' : 'rgba(18, 14, 10, 0.30)';
      ctx.strokeStyle = moving ? '#F2D07E' : 'rgba(224, 181, 86, 0.52)';
      ctx.lineWidth = moving ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(224, 181, 86, 0.20)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.52, 0, Math.PI * 2);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.round(R * 0.22)}px ${FONT_SANS}`;
      ctx.fillStyle = nx < -0.22 ? '#FFE68A' : 'rgba(240, 224, 188, 0.55)';
      ctx.fillText('◀', cx - R * 0.72, cy);
      ctx.fillStyle = nx > 0.22 ? '#FFE68A' : 'rgba(240, 224, 188, 0.55)';
      ctx.fillText('▶', cx + R * 0.72, cy);
      ctx.fillStyle = ny < -0.35 ? '#8CF0D4' : 'rgba(180, 240, 224, 0.65)';
      ctx.fillText('▲跃', cx, cy - R * 0.70);
      ctx.fillStyle = ny > 0.35 ? '#FFB478' : 'rgba(255, 200, 150, 0.65)';
      ctx.fillText('▼蹲', cx, cy + R * 0.70);

      ctx.save();
      ctx.translate(kx, ky);
      const kg = ctx.createRadialGradient(-knobR * 0.25, -knobR * 0.25, 2, 0, 0, knobR);
      kg.addColorStop(0, moving ? 'rgba(255, 233, 163, 0.92)' : 'rgba(224, 192, 122, 0.78)');
      kg.addColorStop(1, moving ? 'rgba(160, 108, 36, 0.85)' : 'rgba(72, 52, 32, 0.72)');
      ctx.fillStyle = kg;
      ctx.strokeStyle = moving ? '#FFF7D6' : 'rgba(229, 197, 123, 0.85)';
      ctx.lineWidth = moving ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, knobR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      return;
    }

    this.moveSlider = { x, y, w, h, knobR, screenSpace, isCircle: false };
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const maxOff = Math.max(16, w * 0.5 - knobR * 0.85);
    const norm = Math.max(-1, Math.min(1, this.moveKnobX || (activeRight ? 1 : activeLeft ? -1 : 0)));
    const kx = cx + norm * maxOff;
    const moving = Math.abs(norm) > 0.16;

    ctx.save();
    // Recessed warm bronze-ink horizontal track
    const tg = ctx.createLinearGradient(x, y, x, y + h);
    tg.addColorStop(0, 'rgba(22, 16, 12, 0.86)');
    tg.addColorStop(1, 'rgba(42, 31, 22, 0.78)');
    ctx.fillStyle = tg;
    ctx.strokeStyle = moving ? '#F2D07E' : 'rgba(212, 165, 68, 0.52)';
    ctx.lineWidth = moving ? 2.6 : 2;
    this._drawRoundRect(ctx, x, y, w, h, h * 0.5);
    ctx.fill();
    ctx.stroke();

    // Subtle track groove
    ctx.strokeStyle = 'rgba(224, 181, 86, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + knobR * 0.8, cy);
    ctx.lineTo(x + w - knobR * 0.8, cy);
    ctx.stroke();

    // Directional chevrons (light up on active slide direction)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(h * 0.30)}px ${FONT_SANS}`;
    ctx.fillStyle = norm < -0.16 ? '#FFE68A' : 'rgba(232, 212, 168, 0.52)';
    ctx.fillText('◀', x + h * 0.34, cy + 1);
    ctx.fillStyle = norm > 0.16 ? '#FFE68A' : 'rgba(232, 212, 168, 0.52)';
    ctx.fillText('▶', x + w - h * 0.34, cy + 1);

    // Floating draggable thumb knob
    ctx.save();
    ctx.translate(kx, cy);
    const kg = ctx.createRadialGradient(-knobR * 0.25, -knobR * 0.25, 2, 0, 0, knobR);
    kg.addColorStop(0, moving ? '#FFE9A3' : '#E0C07A');
    kg.addColorStop(0.65, moving ? '#C88D32' : '#7C5D32');
    kg.addColorStop(1, '#3E2C1A');
    ctx.fillStyle = kg;
    ctx.strokeStyle = moving ? '#FFF7D6' : '#E5C57B';
    ctx.lineWidth = moving ? 3 : 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, knobR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1D140D';
    ctx.font = `bold ${Math.round(knobR * 0.52)}px ${FONT_SERIF}`;
    ctx.fillText('移', 0, 1);
    ctx.restore();
    ctx.restore();
  }

  _drawShapeControl(ctx, cx, cy, r, label, subIcon, bg, border, shape, cd, maxCd, pressed) {
    ctx.save();
    ctx.translate(cx, cy);
    if (pressed) ctx.scale(0.91, 0.91);
    ctx.fillStyle = pressed ? 'rgba(255, 240, 200, 0.36)' : bg;
    ctx.strokeStyle = pressed ? '#FFFFFF' : border;
    ctx.lineWidth = pressed ? 3.2 : 2.5;

    ctx.beginPath();
    if (shape === 'shield') {
      // Iconic defense shield silhouette for Block (挡)
      ctx.moveTo(0, -r * 0.96);
      ctx.lineTo(r * 0.86, -r * 0.62);
      ctx.quadraticCurveTo(r * 0.92, r * 0.24, 0, r * 1.02);
      ctx.quadraticCurveTo(-r * 0.92, r * 0.24, -r * 0.86, -r * 0.62);
      ctx.closePath();
    } else if (shape === 'roundedSquare') {
      // Distinct rounded-square badge for Jump (跃)
      const s = r * 0.86;
      const rr = r * 0.34;
      ctx.moveTo(-s + rr, -s);
      ctx.arcTo(s, -s, s, s, rr);
      ctx.arcTo(s, s, -s, s, rr);
      ctx.arcTo(-s, s, -s, -s, rr);
      ctx.arcTo(-s, -s, s, -s, rr);
      ctx.closePath();
    } else {
      // Octagon / wind badge for Dash (闪)
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    if (cd > 0) {
      const frac = Math.min(1, cd / maxCd);
      ctx.fillStyle = 'rgba(10, 8, 6, 0.62)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 0.85, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFE7A8';
      ctx.font = `bold ${Math.round(r * 0.44)}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cd.toFixed(1), 0, 1);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (subIcon) {
        ctx.fillStyle = border;
        ctx.font = `bold ${Math.round(r * 0.34)}px ${FONT_SANS}`;
        ctx.fillText(subIcon, 0, -r * 0.34);
        ctx.fillStyle = '#FFF5DF';
        ctx.font = `bold ${Math.round(r * 0.48)}px ${FONT_SERIF}`;
        ctx.fillText(label, 0, r * 0.18);
      } else {
        ctx.fillStyle = '#FFF5DF';
        ctx.font = `bold ${Math.round(r * 0.52)}px ${FONT_SERIF}`;
        ctx.fillText(label, 0, 1);
      }
    }
    ctx.restore();
  }

  _drawOrnateDeckFrame(ctx, x, y, w, h) {
    ctx.save();
    // Rich carved mahogany-bronze lacquer gradient backdrop
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#3B281B');
    g.addColorStop(0.18, '#2C1D14');
    g.addColorStop(0.85, '#1D140E');
    g.addColorStop(1, '#140E0A');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    // Subtle woven diagonal silk-lattice texture
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(224, 178, 86, 0.055)';
    ctx.lineWidth = 1.2;
    for (let sx = -h; sx < w + h; sx += 22) {
      ctx.beginPath();
      ctx.moveTo(x + sx, y);
      ctx.lineTo(x + sx + h, y + h);
      ctx.moveTo(x + sx + h, y);
      ctx.lineTo(x + sx, y + h);
      ctx.stroke();
    }
    ctx.restore();

    // Double gilded bronze bevel borders
    ctx.strokeStyle = 'rgba(228, 180, 78, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    ctx.strokeStyle = 'rgba(228, 180, 78, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);

    // Traditional Chinese fretwork corner brackets (回纹角饰)
    const cl = 18;
    ctx.strokeStyle = '#F2C97D';
    ctx.lineWidth = 2.8;
    const corners = [
      [x + 6, y + 6, 1, 1],
      [x + w - 6, y + 6, -1, 1],
      [x + 6, y + h - 6, 1, -1],
      [x + w - 6, y + h - 6, -1, -1],
    ];
    corners.forEach(([cx, cy, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * cl, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * cl);
      ctx.stroke();
      ctx.fillStyle = '#E0B24C';
      ctx.fillRect(cx + dx * 4 - 2, cy + dy * 4 - 2, 4, 4);
    });

    // Subtle top gold highlight trim line
    const tg = ctx.createLinearGradient(x, y, x + w, y);
    tg.addColorStop(0, 'rgba(240, 198, 112, 0)');
    tg.addColorStop(0.5, 'rgba(255, 224, 138, 0.85)');
    tg.addColorStop(1, 'rgba(240, 198, 112, 0)');
    ctx.fillStyle = tg;
    ctx.fillRect(x, y, w, 3);
    ctx.restore();
  }

  _drawStoneInlayPad(ctx, cx, cy, rx, ry) {
    ctx.save();
    const pg = ctx.createRadialGradient(cx, cy - ry * 0.2, 8, cx, cy, Math.max(rx, ry));
    pg.addColorStop(0, 'rgba(224, 182, 92, 0.14)');
    pg.addColorStop(0.7, 'rgba(20, 14, 10, 0.32)');
    pg.addColorStop(1, 'rgba(12, 8, 6, 0.52)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 178, 86, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  _renderTouchControls(ctx, game) {
    // In portrait phone mode, large thumb controls are drawn in dedicated screen-space below the arena instead!
    if (this.isPortrait) return;

    const p1 = game.fighters[0];
    const touchOnly = isWeChat || isTouchDevice();

    // Subtle carved bronze control wing plates behind left & right clusters
    ctx.save();
    ctx.globalAlpha = 0.72;
    this._drawStoneInlayPad(ctx, 215, 616, 185, 72);
    this._drawStoneInlayPad(ctx, 1018, 608, 224, 82);
    ctx.restore();

    // 1. Natural horizontal slide joystick for Left / Right movement (warm bronze-gold)
    this._drawMoveSlider(ctx, 56, 580, 226, 76, 33, false, p1.input.left, p1.input.right);

    // 2. Jump button (teal rounded square) — Dash button removed! (Use Direction + Block to dodge!)
    const jumpPressed = this.activeIds && this.activeIds.has('jump');
    this._drawShapeControl(ctx, 344, 614, touchOnly ? 40 : 37, '跃', '▲', 'rgba(32, 98, 82, 0.90)', '#8CF0D4', 'roundedSquare', 0, 1, jumpPressed);
    this._addTouch('jump', 344, 614, 50, 'move');

    // 3. Defense (indigo shield — hold alone to block, press with Direction to Dodge/Backstep!)
    const blockPressed = this.activeIds && this.activeIds.has('block');
    const dashCd = p1.cd.dash || 0;
    this._drawShapeControl(ctx, 932, 622, touchOnly ? 42 : 39, '挡', dashCd > 0 ? '' : '闪', 'rgba(34, 62, 96, 0.92)', '#9ED4FF', 'shield', 0, 1, blockPressed);
    this._addTouch('block', 932, 622, 50, 'action');

    const s1 = p1.data.skills.s1;
    const s2 = p1.data.skills.s2;
    const ult = p1.data.skills.ult;
    const rageReady = p1.rage >= p1.maxRage;
    const canCounter = p1.counterReady > 0;
    const isCharging = p1.state === 'charge';
    const chargeReady = isCharging && p1.chargeTime >= 0.22;
    const atkLabel = canCounter ? '架开!' : chargeReady ? '重击' : isCharging ? '蓄力' : '斩';
    const atkBg = (canCounter || chargeReady) ? 'rgba(218, 165, 42, 0.96)' : isCharging ? 'rgba(212, 92, 38, 0.94)' : 'rgba(168, 42, 34, 0.90)';
    const atkBorder = (canCounter || chargeReady) ? '#FFF6BE' : '#F2C97D';

    const rageRatio = Math.max(0, Math.min(1, p1.rage / Math.max(1, p1.maxRage)));
    const actBtns = [
      { id: 'attack', cx: 1178, cy: 612, r: touchOnly ? 52 : 48, label: atkLabel, bg: atkBg, border: atkBorder, pulse: canCounter || chargeReady },
      { id: 's1', cx: 1044, cy: 622, r: touchOnly ? 38 : 35, label: s1.short, bg: 'rgba(42, 30, 22, 0.90)', border: s1.color, cd: p1.cd.s1, maxCd: s1.cd },
      { id: 's2', cx: 1072, cy: 548, r: touchOnly ? 35 : 33, label: s2.short, bg: 'rgba(42, 30, 22, 0.90)', border: s2.color, cd: p1.cd.s2, maxCd: s2.cd },
      { id: 'ult', cx: 824, cy: 612, r: touchOnly ? 42 : 39, label: isEn() ? 'ULT' : ult.short, bg: rageReady ? 'rgba(214, 54, 34, 0.96)' : 'rgba(10, 9, 9, 0.94)', border: rageReady ? '#FFE68A' : 'rgba(140, 120, 88, 0.45)', pulse: rageReady, fillProgress: rageReady ? null : rageRatio, dimText: !rageReady },
    ];
    actBtns.forEach((b) => {
      const pressed = this.activeIds && this.activeIds.has(b.id);
      this._drawCircleControl(ctx, b.cx, b.cy, b.r, b.label, b.bg, b.border, b.cd || 0, b.maxCd || 1, b.pulse, game.globalTime, pressed, b.fillProgress ?? null, !!b.dimText);
      if (b.id === 'attack' && isCharging) {
        const pct = Math.min(1, p1.chargeTime / p1.chargeMax);
        ctx.save();
        ctx.strokeStyle = '#FFF6BE';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(b.cx, b.cy, b.r + 3, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
        ctx.stroke();
        ctx.restore();
      }
      this._addTouch(b.id, b.cx, b.cy, b.r + 12, 'action');
    });

    // Subtle desktop keyboard hint (hidden on WeChat & touch mobile devices)
    if (!touchOnly) {
      ctx.save();
      ctx.fillStyle = 'rgba(242, 232, 212, 0.65)';
      ctx.font = `500 13px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      const hint = game.mode === 'pvp'
        ? 'P1: A/D移动 W跃 S挡(方向+S闪避) J短连/长蓄破防 U/I技 O绝技   |   P2: ←/→ ↑跃 ↓挡(方向+↓闪避) 1短/长 4/5技 6绝技'
        : '键盘: A/D移动 · W跃 · S格挡(方向+S闪避/后退0.1s无敌) · J短按连斩/长按蓄力破防 · U/I技 · O绝技';
      ctx.fillText(hint, 640, 704);
      ctx.restore();
    }
  }

  _renderPortraitTouchDeck(ctx, game, stageX, stageW, viewH) {
    const p1 = game.fighters[0];
    const deckBottom = viewH - Math.max((this.safe.bottom || 0) + 10, 14);
    const deckH = this._portraitDeckH || Math.round(Math.max(152, Math.min(224, viewH * 0.285)));
    const deckTop = deckBottom - deckH;
    const midY = deckTop + deckH * 0.54;
    const centerX = stageX + stageW * 0.5;
    const rightX = stageX + stageW;

    const s1 = p1.data.skills.s1;
    const s2 = p1.data.skills.s2;
    const ult = p1.data.skills.ult;
    const rageReady = p1.rage >= p1.maxRage;
    const canCounter = p1.counterReady > 0;
    const isCharging = p1.state === 'charge';
    const chargeReady = isCharging && p1.chargeTime >= 0.22;
    const atkLabel = isEn()
      ? (canCounter ? 'CLASH' : chargeReady ? 'HVY' : isCharging ? 'CHG' : 'ATK')
      : (canCounter ? '架开!' : chargeReady ? '重击' : isCharging ? '蓄力' : '斩');
    const atkBg = (canCounter || chargeReady) ? 'rgba(186, 134, 34, 0.56)' : isCharging ? 'rgba(176, 72, 26, 0.52)' : 'rgba(128, 28, 22, 0.44)';
    const atkBorder = (canCounter || chargeReady) ? '#FFF4B8' : 'rgba(228, 186, 104, 0.82)';
    const u = Math.min(stageW / 390, deckH / 212, 1.04);

    // 1. Transparent floating 360-degree circular joystick (Left/Right move, Up=Jump, Down=Crouch)
    this._drawMoveSlider(ctx, stageX + 20 * u, midY - 46 * u, 118 * u, 118 * u, 24 * u, true, p1.input.left, p1.input.right, true);

    // 2. Transparent Defense (Block/Dodge) — 玄铁暗金盾徽
    const mobDefBtns = [
      { id: 'block', cx: rightX - 138 * u, cy: midY + 68 * u, r: 27 * u, label: t('btnBlock'), sub: t('btnDodgeHint'), bg: 'rgba(18, 28, 42, 0.44)', border: 'rgba(182, 206, 228, 0.72)', shape: 'shield', kind: 'action' },
    ];
    mobDefBtns.forEach((b) => {
      const pressed = this.activeIds && this.activeIds.has(b.id);
      this._drawShapeControl(ctx, b.cx, b.cy, b.r, b.label, b.sub, b.bg, b.border, b.shape, b.cd || 0, b.maxCd || 1, pressed);
      this._addScreenTouch(b.id, b.cx, b.cy, b.r + 12 * u, b.kind);
    });

    // 3. Transparent Offense cluster (玄墨暗金琉璃技能圆钮)
    const rageRatio = Math.max(0, Math.min(1, p1.rage / Math.max(1, p1.maxRage)));
    const btns = [
      { id: 'attack', cx: rightX - 58 * u, cy: midY + 22 * u, r: 37 * u, label: atkLabel, bg: atkBg, border: atkBorder, pulse: canCounter || chargeReady, kind: 'action' },
      { id: 's1', cx: rightX - 134 * u, cy: midY - 14 * u, r: 26 * u, label: isEn() ? 'S1' : s1.short, bg: 'rgba(16, 12, 10, 0.48)', border: 'rgba(218, 178, 98, 0.72)', cd: p1.cd.s1, maxCd: s1.cd, kind: 'action' },
      { id: 's2', cx: rightX - 64 * u, cy: midY - 62 * u, r: 26 * u, label: isEn() ? 'S2' : s2.short, bg: 'rgba(16, 12, 10, 0.48)', border: 'rgba(218, 178, 98, 0.72)', cd: p1.cd.s2, maxCd: s2.cd, kind: 'action' },
      { id: 'ult', cx: centerX, cy: midY - 66 * u, r: 30 * u, label: isEn() ? 'ULT' : ult.short, bg: rageReady ? 'rgba(186, 42, 24, 0.68)' : 'rgba(10, 8, 8, 0.62)', border: rageReady ? '#FFE88E' : 'rgba(196, 164, 104, 0.52)', pulse: rageReady, fillProgress: rageReady ? null : rageRatio, dimText: !rageReady, kind: 'action' },
    ];
    btns.forEach((b) => {
      const pressed = this.activeIds && this.activeIds.has(b.id);
      this._drawCircleControl(ctx, b.cx, b.cy, b.r, b.label, b.bg, b.border, b.cd || 0, b.maxCd || 1, b.pulse, game.globalTime, pressed, b.fillProgress ?? null, !!b.dimText);
      this._addScreenTouch(b.id, b.cx, b.cy, b.r + 12 * u, b.kind);
    });
  }

  _drawCircleControl(ctx, cx, cy, r, label, bg, border, cd, maxCd, pulse = false, time = 0, pressed = false, fillProgress = null, dimText = false) {
    ctx.save();
    ctx.translate(cx, cy);
    if (pressed) ctx.scale(0.91, 0.91);
    if (pulse || pressed) {
      ctx.strokeStyle = pressed ? '#FFF4C8' : '#FFE68A';
      ctx.lineWidth = pressed ? 4.5 : 3.5;
      ctx.globalAlpha = pressed ? 0.85 : 0.45 + Math.sin(time * 10) * 0.3;
      ctx.beginPath();
      ctx.arc(0, 0, r + (pressed ? 4 : 6 + Math.sin(time * 10) * 3), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = pressed ? 'rgba(224, 181, 86, 0.38)' : bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = pressed ? 2.8 : 2.1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 玄金双圈细丝内环 + 顶部玻璃柔光弧线
    ctx.strokeStyle = 'rgba(238, 206, 134, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r - 4), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 240, 204, 0.20)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r - 2), -Math.PI * 0.82, -Math.PI * 0.18);
    ctx.stroke();

    // Bottom-up energy fill meter when charging (黑色圆底按蓄能进度自下而上填满)
    if (fillProgress !== null && fillProgress >= 0 && fillProgress < 1) {
      const p = Math.max(0, Math.min(1, fillProgress));
      if (p > 0.005) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1, r - 1.5), 0, Math.PI * 2);
        ctx.clip();
        const fillH = r * 2 * p;
        const fillTop = r - fillH;
        const fg = ctx.createLinearGradient(0, r, 0, fillTop);
        fg.addColorStop(0, 'rgba(186, 46, 28, 0.92)');
        fg.addColorStop(1, 'rgba(224, 142, 42, 0.92)');
        ctx.fillStyle = fg;
        ctx.fillRect(-r, fillTop, r * 2, fillH);
        // Glowing liquid horizon line
        ctx.strokeStyle = 'rgba(255, 224, 130, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r, fillTop);
        ctx.lineTo(r, fillTop);
        ctx.stroke();
        ctx.restore();

        // Outer progress ring arc
        ctx.save();
        ctx.strokeStyle = '#E8AE4C';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * p);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Cooldown shade arc
    if (cd > 0) {
      const frac = Math.min(1, cd / maxCd);
      ctx.fillStyle = 'rgba(10, 8, 6, 0.62)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFE7A8';
      ctx.font = `bold ${Math.round(r * 0.46)}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cd.toFixed(1), 0, 1);
    } else {
      ctx.fillStyle = dimText ? 'rgba(228, 218, 198, 0.55)' : '#FFF4DC';
      ctx.font = `bold ${Math.round(r * (label.length > 1 ? 0.42 : 0.52))}px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
    }
    ctx.restore();
  }

  _drawMuteButton(ctx, game, x, y) {
    ctx.save();
    ctx.fillStyle = 'rgba(28, 20, 15, 0.72)';
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.55)';
    ctx.lineWidth = 1.8;
    this._drawRoundRect(ctx, x, y, 56, 38, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F2E5C9';
    ctx.font = `600 15px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.sfx.muted ? '静音' : '音效', x + 28, y + 20);
    ctx.restore();
    this._addBtn('mute_toggle', x, y, 56, 38, () => game.sfx.toggleMute());
  }

  _renderResult(ctx, game) {
    const w = game.matchWinner || game.fighters[0];
    const [p1, p2] = game.fighters;
    const isP1Win = w.slot === 0;
    const isTower = game.mode === 'tower';
    const isGauntlet = game.mode === 'gauntlet';
    const isTowerCleared = (isTower && isP1Win && !!game.towerCleared) || (isGauntlet && isP1Win && !!game.gauntletCleared);
    const canAdRevive = isGauntlet && !isP1Win && !game.gauntletReviveUsed;
    const now = game.globalTime;

    ctx.fillStyle = isTowerCleared ? 'rgba(18, 10, 6, 0.84)' : 'rgba(14, 10, 8, 0.76)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    const cx = 640, cy = 360;

    // Spectacular Tower / Gauntlet Clear Victory Animation
    if (isTowerCleared) {
      ctx.save();
      ctx.translate(cx, cy);
      const rays = 16;
      ctx.rotate(now * 0.28);
      for (let i = 0; i < rays; i++) {
        const a0 = (i / rays) * Math.PI * 2;
        const a1 = a0 + (Math.PI / rays) * 0.85;
        ctx.fillStyle = isGauntlet
          ? (i % 2 === 0 ? 'rgba(232, 144, 255, 0.18)' : 'rgba(255, 210, 84, 0.10)')
          : (i % 2 === 0 ? 'rgba(255, 210, 84, 0.16)' : 'rgba(224, 92, 48, 0.08)');
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 720, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      for (let i = 0; i < 36; i++) {
        const seed = i * 97.3;
        const px = ((seed * 13.7 + Math.sin(now * 1.4 + i) * 60) % 1160) + 60;
        const py = ((now * (110 + (i % 5) * 28) + seed * 5.3) % 720);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(now * (2 + (i % 4)) + i);
        ctx.fillStyle = i % 3 === 0 ? '#FFE68A' : i % 3 === 1 ? (isGauntlet ? '#E890FF' : '#FF6A48') : '#FFF8DC';
        ctx.globalAlpha = 0.88;
        ctx.fillRect(-6, -3, 12, 6);
        ctx.restore();
      }

      for (let r = 0; r < 2; r++) {
        const phase = (now * 0.75 + r * 0.5) % 1;
        ctx.save();
        ctx.strokeStyle = isGauntlet ? '#E890FF' : '#FFE68A';
        ctx.globalAlpha = (1 - phase) * 0.58;
        ctx.lineWidth = 4 * (1 - phase) + 1;
        ctx.beginPath();
        ctx.arc(cx, cy - 12, 95 + phase * 310, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Center scroll card
    ctx.save();
    ctx.fillStyle = isTowerCleared ? 'rgba(38, 22, 12, 0.96)' : 'rgba(32, 24, 18, 0.96)';
    ctx.strokeStyle = isTowerCleared ? (isGauntlet ? '#E890FF' : '#FFE68A') : isP1Win ? '#E0B556' : '#C9443C';
    ctx.lineWidth = isTowerCleared ? 4.5 : 3.5;
    if (isTowerCleared) {
      ctx.shadowColor = isGauntlet ? 'rgba(220, 120, 255, 0.55)' : 'rgba(255, 208, 74, 0.55)';
      ctx.shadowBlur = 28;
    }
    this._drawRoundRect(ctx, cx - 330, cy - 246, 660, 492, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Big seal
    const vt = game.victoryTier;
    const sealChar = isTowerCleared ? '尊' : isP1Win ? (vt ? vt.seal : '胜') : '败';
    const sealColor = isTowerCleared
      ? (isGauntlet ? '#9E32C8' : '#D99220')
      : isP1Win
        ? (vt && vt.id === 'crush' ? '#D48A18' : vt && vt.id === 'narrow' ? '#1E7A6E' : '#C9382F')
        : '#4E433B';
    this._drawSeal(ctx, cx, cy - 172, 70, sealChar, sealColor);

    ctx.textAlign = 'center';
    ctx.fillStyle = isTowerCleared ? (isGauntlet ? '#F4B8FF' : '#FFE68A') : (vt && isP1Win ? vt.color : '#FAF0DA');
    ctx.font = `900 ${isTowerCleared ? 44 : 42}px ${FONT_SERIF}`;
    const bossName = game.getDailyGeneral(game.p1Id).name;
    const tierSuffix = vt ? vt.label : '凯旋';
    const heading = isTowerCleared
      ? (isGauntlet ? `登顶绝塔 · 终极飞升` : `威震天下 · ${tierSuffix}`)
      : isGauntlet
        ? (isP1Win ? `绝境爬塔 ${game.gauntletFloor}/6 关 · 胜` : `止步第 ${game.gauntletFloor}/6 关`)
        : isTower
          ? (isP1Win ? `第 ${game.towerFloor}/2 关 · ${tierSuffix}` : `止步第 ${game.towerFloor}/2 关`)
          : `${w.data.name} · ${tierSuffix}`;
    ctx.fillText(heading, cx, cy - 92);

    const portraitData = isTowerCleared && game.lastUnlockedSkin
      ? game.getGeneralWithSkin(game.p1Id, game.lastUnlockedSkin.idx)
      : w.data;
    if (isTowerCleared) {
      const pulse = 1 + Math.sin(now * 6) * 0.05;
      ctx.save();
      ctx.strokeStyle = isGauntlet ? '#E890FF' : '#FFE68A';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 62 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawGeneralPortrait(ctx, portraitData, cx, cy + 4, isTowerCleared ? 58 : 54, 1, false);

    const mm = Math.floor(game.matchElapsed / 60);
    const ss = Math.floor(game.matchElapsed % 60);
    const durText = mm > 0 ? `${mm}分${String(ss).padStart(2, '0')}秒` : `${ss}秒`;
    const hpPctTxt = vt ? `   ·   余血 ${Math.max(1, Math.round(vt.hpPct * 100))}%` : '';
    ctx.fillStyle = '#D4AF62';
    ctx.font = `600 18px ${FONT_SANS}`;
    if (isGauntlet) {
      ctx.fillText(
        isTowerCleared
          ? `${p1.data.name} 连胜 6 关登顶 · 荣获终极皮肤`
          : `比分 ${p1.wins} : ${p2.wins}   ·   进度 ${game.gauntletFloor} / 6 关${hpPctTxt}   ·   耗时 ${durText}`,
        cx,
        cy + 88
      );
      if (game.lastUnlockedSkin) {
        ctx.fillStyle = 'rgba(180, 72, 230, 0.30)';
        ctx.strokeStyle = '#E890FF';
        ctx.lineWidth = 2.2;
        this._drawRoundRect(ctx, cx - 252, cy + 104, 504, 36, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FCE6FF';
        ctx.font = `700 17px ${FONT_SANS}`;
        ctx.fillText(`👑 恭喜解锁【${p1.data.name}】终极皮肤：【${game.lastUnlockedSkin.name}】`, cx, cy + 122);
      } else if (isP1Win) {
        ctx.fillStyle = '#F2C8FF';
        ctx.font = `600 15px ${FONT_SANS}`;
        const nextRule = game.gauntletFloor + 1 >= 5 ? '三局两胜制' : '一局定胜负';
        ctx.fillText(`第 ${game.gauntletFloor + 1} 关（${nextRule}）整装待发，6胜赢终极皮肤！`, cx, cy + 120);
      } else if (canAdRevive) {
        ctx.fillStyle = '#FFE484';
        ctx.font = `600 15px ${FONT_SANS}`;
        ctx.fillText(`可看激励广告恢复 1 次挑战机会，保留进度续战第 ${game.gauntletFloor} 关！`, cx, cy + 120);
      }
    } else if (isTower) {
      ctx.fillText(
        isTowerCleared
          ? `${p1.data.name} 连胜 2 关通关 · 今日挑战已完成（明日再来）`
          : `比分 ${p1.wins} : ${p2.wins}   ·   已胜 ${game.towerWins} / 2 关${hpPctTxt}   ·   耗时 ${durText}`,
        cx,
        cy + 88
      );
      if (game.lastUnlockedSkin) {
        ctx.fillStyle = 'rgba(235, 184, 52, 0.28)';
        ctx.strokeStyle = '#FFE68A';
        ctx.lineWidth = 2.2;
        this._drawRoundRect(ctx, cx - 236, cy + 104, 472, 36, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF7B8';
        ctx.font = `700 17px ${FONT_SANS}`;
        const kindLabel = game.lastUnlockedSkin.kind === 'weapon' ? '新神兵皮肤' : '新战甲皮肤';
        ctx.fillText(`🎉 恭喜解锁${kindLabel}：【${game.lastUnlockedSkin.name}】`, cx, cy + 122);
      } else if (vt && vt.id === 'narrow' && vt.respectQuote) {
        ctx.fillStyle = '#8CF5E6';
        ctx.font = `600 15px ${FONT_SANS}`;
        ctx.fillText(`「${vt.respectQuote}」`, cx, cy + 120);
      } else if (isTowerCleared) {
        ctx.fillStyle = '#FFF0B2';
        ctx.font = `600 16px ${FONT_SANS}`;
        ctx.fillText(`${p1.data.name} 全部皮肤已集齐，威震天下！`, cx, cy + 120);
      } else if (isP1Win) {
        ctx.fillStyle = '#E8D6A8';
        ctx.font = `500 15px ${FONT_SANS}`;
        ctx.fillText(`下一关迎战今日名将【${bossName}】，胜则解锁新皮肤`, cx, cy + 118);
      }
    } else {
      ctx.fillText(`比分 ${p1.wins} : ${p2.wins}${hpPctTxt}   ·   耗时 ${durText}`, cx, cy + 92);
      if (vt && vt.id === 'narrow' && vt.respectQuote) {
        ctx.fillStyle = '#8CF5E6';
        ctx.font = `600 15px ${FONT_SANS}`;
        ctx.fillText(`「${vt.respectQuote}」`, cx, cy + 122);
      }
    }

    // Buttons
    const btns = isGauntlet
      ? [
          isTowerCleared
            ? { id: 'gauntlet_armory', label: '前往宝阁试穿', x: cx - 226, bg: '#8C28B0', fn: () => game.openSkins(game.p1Id) }
            : isP1Win
              ? { id: 'gauntlet_next', label: `战第 ${game.gauntletFloor + 1} 关 →`, x: cx - 226, bg: '#B52B27', fn: () => game.nextGauntletFloor() }
              : canAdRevive
                ? { id: 'gauntlet_ad_revive', label: '📺 广告复活(限1次)', x: cx - 226, bg: '#C87818', fn: () => game.reviveGauntletWithAd() }
                : { id: 'gauntlet_retry', label: '重新爬塔(第1关)', x: cx - 226, bg: '#B52B27', fn: () => game.startGauntlet() },
          { id: 'select', label: t('backSelect'), x: cx + 16, bg: '#3E3026', fn: () => game.openSelect() },
        ]
      : isTower
        ? [
            {
              id: isTowerCleared ? 'tower_done_today' : 'tower_next',
              label: isTowerCleared ? t('clearedToday') : isP1Win ? t('nextBoss') : t('retryDaily'),
              x: cx - 226,
              bg: isTowerCleared ? '#3A3530' : '#B52B27',
              disabled: isTowerCleared,
              fn: () => {
                if (isTowerCleared) return;
                if (isP1Win) game.nextTowerFloor();
                else game.startTower();
              },
            },
            { id: 'select', label: t('backSelect'), x: cx + 16, bg: '#3E3026', fn: () => game.openSelect() },
          ]
        : [
            { id: 'rematch', label: t('rematch'), x: cx - 226, bg: '#B52B27', fn: () => game.startMatch() },
            { id: 'select', label: t('reselect'), x: cx + 16, bg: '#3E3026', fn: () => game.openSelect() },
          ];
    btns.forEach((b) => {
      ctx.fillStyle = b.bg;
      ctx.strokeStyle = b.disabled ? 'rgba(160, 148, 128, 0.42)' : '#E5BE6E';
      ctx.lineWidth = 2.2;
      this._drawRoundRect(ctx, b.x, cy + 154, 210, 56, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = b.disabled ? 'rgba(200, 190, 170, 0.68)' : '#FFF6E2';
      ctx.font = `bold 20px ${FONT_SERIF}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, b.x + 105, cy + 183);
      if (!b.disabled) {
        this._addBtn(`res_${b.id}`, b.x, cy + 154, 210, 56, b.fn);
      }
    });

    // Built-in Rewarded Ad Countdown Modal Overlay (H5 fallback)
    if (game.adOverlay && game.adOverlay.active) {
      const rem = Math.max(1, Math.ceil(game.adOverlay.timer));
      ctx.fillStyle = 'rgba(8, 6, 4, 0.92)';
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);
      ctx.fillStyle = 'rgba(32, 22, 16, 0.98)';
      ctx.strokeStyle = '#FFE484';
      ctx.lineWidth = 3;
      this._drawRoundRect(ctx, cx - 240, cy - 120, 480, 240, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE69A';
      ctx.font = `900 28px ${FONT_SERIF}`;
      ctx.fillText('📺 激励广告播放中…', cx, cy - 52);
      ctx.fillStyle = '#E8D8B8';
      ctx.font = `600 18px ${FONT_SANS}`;
      ctx.fillText(`还剩 ${rem} 秒即可恢复挑战次数，续战第 ${game.gauntletFloor} 关`, cx, cy + 8);
      ctx.fillStyle = '#8C7E6A';
      ctx.font = `500 14px ${FONT_SANS}`;
      ctx.fillText('（微信小游戏正式环境将自动调起原生激励视频广告）', cx, cy + 58);
    }
    ctx.restore();
  }

  _renderSkins(ctx, game, W = 420, H = 820) {
    const gid = game.skinPreviewGeneralId || game.p1Id;
    const tab = game.skinPreviewTab === 'weapon' ? 'weapon' : 'armor';
    const sIdx = game.skinPreviewIdx || 0;
    const wIdx = game.weaponPreviewIdx || 0;
    const unlockedArmors = game.getUnlockedSkins(gid);
    const equippedArmor = game.getSelectedSkin(gid);
    const unlockedWeapons = game.getUnlockedWeaponSkins(gid);
    const equippedWeapon = game.getSelectedWeaponSkin(gid);

    const isArmorTab = tab === 'armor';
    const activeIdx = isArmorTab ? sIdx : wIdx;
    const isUnlocked = isArmorTab ? unlockedArmors.includes(sIdx) : unlockedWeapons.includes(wIdx);
    const isEquipped = isArmorTab ? equippedArmor === sIdx : equippedWeapon === wIdx;

    const previewGen = game.getGeneralWithSkin(gid, sIdx, wIdx);
    const armorInfo = getSkinInfo(gid, sIdx);
    const weaponInfo = getWeaponSkinInfo(gid, wIdx);
    const activeTier = isArmorTab ? armorInfo.tier : weaponInfo.tier;
    const pal = previewGen.palette;
    const sp = game.getTotalSkinProgress();
    const now = game.globalTime;

    // 0. Full-bleed imperial mahogany & obsidian temple backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#22160F');
    bg.addColorStop(0.42, '#140E0B');
    bg.addColorStop(1, '#0E0907');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle Chinese gold lattice frame along edges
    ctx.save();
    ctx.strokeStyle = 'rgba(224, 178, 86, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.restore();

    // =========================================================================
    // LAYER 1: Top Achievement Hall Header + Collection Rank + Gold Progress Bar
    // =========================================================================
    ctx.save();
    const hdrGrad = ctx.createLinearGradient(0, 0, 0, 88);
    hdrGrad.addColorStop(0, 'rgba(44, 28, 16, 0.96)');
    hdrGrad.addColorStop(1, 'rgba(20, 13, 9, 0.92)');
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(0, 0, W, 88);
    ctx.strokeStyle = 'rgba(224, 178, 86, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(10, 88);
    ctx.lineTo(W - 10, 88);
    ctx.stroke();

    // Back button
    ctx.fillStyle = 'rgba(34, 24, 16, 0.92)';
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.65)';
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, 14, 14, 68, 32, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F5E7C8';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`← ${t('back')}`, 48, 30);
    this._addBtn('skins_back', 14, 14, 68, 32, () => game.closeSkins());

    // Imperial Title
    ctx.fillStyle = '#FFE69A';
    ctx.font = `900 22px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(t('skinWardrobe'), W * 0.5, 29);

    // Collection Rank Badge (top right)
    const rankTxt = isEn() ? sp.rankEn : sp.rank;
    ctx.fillStyle = 'rgba(224, 178, 86, 0.16)';
    ctx.strokeStyle = sp.rankColor;
    ctx.lineWidth = 1.5;
    this._drawRoundRect(ctx, W - 106, 15, 92, 30, 15);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sp.rankColor;
    ctx.font = `800 12px ${FONT_SANS}`;
    ctx.fillText(`★ ${rankTxt}`, W - 60, 30);

    // 突出醒目的超大收藏比例仪表盘（大号百分比 + 粗鎏金进度条 + 战甲/神兵分类）
    const pct = Math.min(1, sp.total > 0 ? sp.unlocked / sp.total : 0);
    const pctInt = Math.round(pct * 100);
    const pctBoxW = 74;
    const barX = 16 + pctBoxW + 8, barY = 54, barW = W - 32 - pctBoxW - 8, barH = 24;

    // 左侧超大百分比鎏金徽章
    ctx.fillStyle = 'rgba(224, 178, 86, 0.18)';
    ctx.strokeStyle = '#FFE484';
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, 16, 51, pctBoxW, 30, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE888';
    ctx.font = `900 18px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${pctInt}%`, 16 + pctBoxW * 0.5, 66.5);

    // 右侧粗金进度条
    ctx.fillStyle = 'rgba(12, 9, 7, 0.88)';
    ctx.strokeStyle = 'rgba(229, 190, 110, 0.72)';
    ctx.lineWidth = 1.5;
    this._drawRoundRect(ctx, barX, barY, barW, barH, 12);
    ctx.fill();
    ctx.stroke();

    const fillG = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    fillG.addColorStop(0, '#B86E22');
    fillG.addColorStop(0.55, '#F4C852');
    fillG.addColorStop(1, '#FFF2A8');
    ctx.fillStyle = fillG;
    this._drawRoundRect(ctx, barX + 2, barY + 2, Math.max(14, (barW - 4) * pct), barH - 4, 10);
    ctx.fill();

    ctx.fillStyle = '#FFFDF0';
    ctx.font = `800 11.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 4;
    ctx.fillText(
      isEn()
        ? `Collected ${sp.unlocked}/${sp.total}  (Armor ${sp.armorUnlocked}/${sp.armorTotal} · Weapon ${sp.weaponUnlocked}/${sp.weaponTotal})`
        : `总收藏 ${sp.unlocked} / ${sp.total}  ·  战甲 ${sp.armorUnlocked}/${sp.armorTotal} · 神兵 ${sp.weaponUnlocked}/${sp.weaponTotal}`,
      barX + barW * 0.5,
      barY + barH * 0.5 + 0.5
    );
    ctx.shadowBlur = 0;
    ctx.restore();

    // =========================================================================
    // LAYER 2: Center Illuminated Imperial Pedestal Stage
    // =========================================================================
    const scaleComp = Math.min(1, Math.max(0.74, (H - 260) / 550));
    const extraH = Math.max(0, H - 820);
    const stX = 14, stY = 94, stW = W - 28, stH = Math.round((320 + extraH * 0.52) * scaleComp);
    const stCx = stX + stW * 0.5;
    const stageGlowCol = isArmorTab ? (pal.glow || activeTier.color) : (weaponInfo.edge || activeTier.color);

    ctx.save();
    const stGrad = ctx.createRadialGradient(stCx, stY + 175, 22, stCx, stY + 175, 220);
    stGrad.addColorStop(0, 'rgba(46, 30, 18, 0.96)');
    stGrad.addColorStop(0.62, 'rgba(20, 14, 10, 0.96)');
    stGrad.addColorStop(1, 'rgba(12, 8, 6, 0.98)');
    ctx.fillStyle = stGrad;
    ctx.strokeStyle = activeTier.color;
    ctx.lineWidth = activeIdx >= 2 ? 2.6 : 1.8;
    if (activeIdx >= 1) {
      ctx.shadowColor = activeTier.glow;
      ctx.shadowBlur = activeIdx >= 2 ? 18 : 10;
    }
    this._drawRoundRect(ctx, stX, stY, stW, stH, 16);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Clip animated rays & gold embers inside stage card
    ctx.save();
    this._drawRoundRect(ctx, stX + 2, stY + 2, stW - 4, stH - 4, 14);
    ctx.clip();

    // Ancient ink-wash mountain & drifting cloud-mist backdrop
    ctx.save();
    ctx.fillStyle = 'rgba(24, 17, 13, 0.55)';
    ctx.beginPath();
    ctx.moveTo(stX, stY + stH);
    ctx.lineTo(stX, stY + 210);
    ctx.quadraticCurveTo(stX + stW * 0.28, stY + 152, stX + stW * 0.55, stY + 198);
    ctx.quadraticCurveTo(stX + stW * 0.80, stY + 142, stX + stW, stY + 188);
    ctx.lineTo(stX + stW, stY + stH);
    ctx.closePath();
    ctx.fill();

    // Subtle drifting calligraphy mist ribbons
    ctx.strokeStyle = 'rgba(240, 212, 152, 0.14)';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    for (let m = 0; m < 2; m++) {
      const mx = Math.sin(now * 0.6 + m * 2.1) * 26;
      const my = stY + 160 + m * 68;
      ctx.beginPath();
      ctx.moveTo(stX + 20 + mx, my);
      ctx.quadraticCurveTo(stCx, my - 18, stX + stW - 20 + mx, my + 8);
      ctx.stroke();
    }
    ctx.restore();

    // Radial halo glow
    const aura = ctx.createRadialGradient(stCx, stY + 165, 16, stCx, stY + 165, 165);
    aura.addColorStop(0, stageGlowCol);
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 0.24 + Math.sin(now * 2.6) * 0.05;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(stCx, stY + 165, 165, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 22 floating ancient gold-leaf / blossom petals
    for (let i = 0; i < 22; i++) {
      const seed = i * 47.3;
      const px = stX + 18 + ((seed * 11.3 + Math.sin(now * 1.1 + i) * 28) % (stW - 36));
      const py = stY + stH - ((now * (22 + (i % 4) * 9) + seed * 3.1) % stH);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(now * 1.6 + i);
      ctx.fillStyle = i % 2 === 0 ? '#FFE68A' : stageGlowCol;
      ctx.globalAlpha = 0.28 + 0.42 * Math.abs(Math.sin(now * 2.2 + i));
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.8 + (i % 2) * 1.4, 1.3 + (i % 2) * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Illuminated double bronze pedestal rings
    const pedY = stY + 258;
    ctx.fillStyle = 'rgba(212, 165, 68, 0.16)';
    ctx.strokeStyle = stageGlowCol;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(stCx, pedY, 108, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 236, 170, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(stCx, pedY, 134, 29, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Centerpiece: HD Heroic Bust Portrait / Full-Body General (Armor Tab) OR Enlarged Floating Weapon (Weapon Tab)!
    // 未获取皮肤/神兵彻底封印为玄铁密匣「封」字大锁印，完全不绘制原图/人物/武器，绝不透图！
    const activeUnlocked = isArmorTab ? unlockedArmors.includes(activeIdx) : unlockedWeapons.includes(activeIdx);
    const isBustView = isArmorTab && game.skinPreviewView !== 'full';
    if (!activeUnlocked) {
      this._drawSealedVault(
        ctx,
        stX + 2,
        stY + 2,
        stW - 4,
        stH - 4,
        isArmorTab ? '战甲未启 · 封存密匣' : '神兵未启 · 封存密匣',
        isArmorTab && activeIdx === 3
          ? '通关绝境爬塔6连胜后解封真容'
          : '通关每日名将挑战后解封真容',
        false
      );
    } else {
      ctx.save();
      if (isArmorTab) {
        if (isBustView) {
          drawHeroShowcaseBust(ctx, previewGen, stCx, stY + Math.round(stH * 0.66), 2.02 * scaleComp, now, game.skinPreviewFacing || 1, !!game.skinPreviewBack);
        } else {
          const previewFighter = {
            id: previewGen.id,
            data: previewGen,
            slot: 0,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            facing: game.skinPreviewFacing || 1,
            backView: !!game.skinPreviewBack,
            state: game.skinPreviewPose || 'idle',
            stateTime: game.skinPreviewPoseTime || 0,
            stateDur: 0.65,
            animPhase: now * 3.4,
            capeSway: Math.sin(now * 2.6) * 0.24,
            rage: 0,
            maxRage: 100,
            invuln: 0,
            superArmor: false,
            parryWindow: game.skinPreviewPose === 'block' ? 0.1 : 0,
            counterReady: 0,
            isBackstep: false,
            chargeTime: 0,
            chargeMax: 0.7,
            flashTimer: 0,
            afterimages: [],
            slashArcs: [],
            comboStep: 1,
            currentMove: previewGen.combos[1],
          };
          ctx.save();
          ctx.translate(stCx, pedY - 6);
          ctx.scale(1.48, 1.48);
          drawFighter(ctx, previewFighter, now);
          ctx.restore();
        }
      } else {
        // Enlarged floating weapon showcase + ornate rune ring behind it!
        ctx.save();
        ctx.strokeStyle = stageGlowCol;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(stCx, stY + 178, 86, now * 0.4, now * 0.4 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        drawWeaponShowcase(ctx, previewGen.id, pal, weaponInfo, stCx, stY + 178, 1.48, now);
      }
      ctx.restore();
    }

    ctx.restore(); // end stage clip

    // Stage Top-Left: General Name + Tier Stars + Archetype
    const arch = previewGen.archetype && ARCHETYPES[previewGen.archetype];
    const stars = '★'.repeat(activeTier.stars);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFF6DE';
    ctx.font = `900 24px ${FONT_SERIF}`;
    ctx.fillText(generalDisplayName(previewGen), stX + 16, stY + 12);

    // Tier pill right next to name
    ctx.fillStyle = activeTier.color;
    ctx.font = `800 12px ${FONT_SANS}`;
    ctx.fillText(`${stars} ${isEn() ? activeTier.en : activeTier.name}`, stX + 16, stY + 42);
    if (arch) {
      ctx.fillStyle = arch.color;
      ctx.fillText(`· ${archetypeDisplayName(arch.id, arch.name)}`, stX + 90, stY + 42);
    }

    // Active skin/weapon name subtitle
    ctx.fillStyle = '#F5DFAD';
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.fillText(isArmorTab ? armorInfo.name : weaponInfo.name, stX + 16, stY + 60);

    // Stage Top-Right: Owned / Equipped / Locked Stamp
    const badgeTxt = isEquipped ? `✓ ${t('skinEquipped')}` : isUnlocked ? (isEn() ? 'Owned' : '已拥有') : `🔒 ${t('skinLocked')}`;
    ctx.fillStyle = isEquipped ? 'rgba(66, 168, 96, 0.34)' : isUnlocked ? 'rgba(224, 178, 86, 0.24)' : 'rgba(184, 58, 44, 0.34)';
    ctx.strokeStyle = isEquipped ? '#7CF096' : isUnlocked ? '#FFE68A' : '#FF8C7A';
    ctx.lineWidth = 1.5;
    this._drawRoundRect(ctx, stX + stW - 96, stY + 14, 82, 26, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isEquipped ? '#C2FFD0' : isUnlocked ? '#FFF2C0' : '#FFB8AC';
    ctx.font = `700 11.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, stX + stW - 55, stY + 27);

    // Stage Top-Right View Toggle (立绘特写 ↔ 全身动作) on Armor tab (仅已解锁时显示，避免未解锁误触)
    if (isArmorTab && activeUnlocked) {
      const vtX = stX + stW - 96, vtY = stY + 46;
      ctx.fillStyle = 'rgba(34, 24, 16, 0.90)';
      ctx.strokeStyle = 'rgba(224, 178, 86, 0.65)';
      ctx.lineWidth = 1.4;
      this._drawRoundRect(ctx, vtX, vtY, 82, 26, 13);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE69A';
      ctx.font = `700 11px ${FONT_SANS}`;
      ctx.fillText(isBustView ? t('viewFull') : t('viewBust'), vtX + 41, vtY + 13);
      this._addBtn('skin_view_toggle', vtX, vtY, 82, 26, () => {
        game.setSkinPreviewView(isBustView ? 'full' : 'bust');
      });
    }

    // Stage Bottom Bar: Pose Demo buttons (Armor tab) OR Weapon Lore Inscription (Weapon tab)
    if (!activeUnlocked) {
      ctx.fillStyle = 'rgba(18, 15, 16, 0.90)';
      ctx.strokeStyle = 'rgba(196, 162, 102, 0.38)';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, stX + 16, stY + stH - 42, stW - 32, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#C8BA9E';
      ctx.font = `600 11.5px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isArmorTab
          ? '「宝匣封缄中 · 获取该战甲后方可揭封瞻仰真容与全套演武动作」'
          : '「神兵封缄中 · 获取该神兵后方可出鞘赏析锋芒与铭文」',
        stCx,
        stY + stH - 27
      );
    } else if (isArmorTab) {
      if (isBustView) {
        // Bust mode: show general's heroic quote + Flip button
        ctx.fillStyle = 'rgba(24, 16, 11, 0.84)';
        ctx.strokeStyle = 'rgba(224, 178, 86, 0.35)';
        ctx.lineWidth = 1.2;
        this._drawRoundRect(ctx, stX + 14, stY + stH - 42, stW - 96, 30, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F0D9A8';
        ctx.font = `600 11.5px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const q = previewGen.skills && previewGen.skills.ult && previewGen.skills.ult.quote
          ? `「${previewGen.skills.ult.quote}」`
          : `「${previewGen.courtesy} · ${previewGen.weaponName}」`;
        ctx.fillText(q, stX + 14 + (stW - 96) * 0.5, stY + stH - 27);

        const fx = stX + stW - 74, fy = stY + stH - 42;
        ctx.fillStyle = 'rgba(38, 28, 18, 0.92)';
        ctx.strokeStyle = 'rgba(224, 178, 86, 0.55)';
        this._drawRoundRect(ctx, fx, fy, 60, 30, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFE69A';
        ctx.font = `700 12px ${FONT_SANS}`;
        ctx.fillText(t('poseFlip'), fx + 30, fy + 15);
        this._addBtn('skin_pose_flip', fx, fy, 60, 30, () => game.flipSkinPreviewFacing());
      } else {
        const poses = [
          { id: 'idle', label: t('poseIdle'), fn: () => game.setSkinPreviewPose('idle') },
          { id: 'attack', label: t('poseAttack'), fn: () => game.setSkinPreviewPose('attack') },
          { id: 'block', label: t('poseBlock'), fn: () => game.setSkinPreviewPose('block') },
          { id: 'victory', label: t('poseVictory'), fn: () => game.setSkinPreviewPose('victory') },
          { id: 'flip', label: t('poseFlip'), fn: () => game.flipSkinPreviewFacing() },
        ];
        const pbW = 66, pbGap = 7;
        const p0 = stX + (stW - (poses.length * pbW + (poses.length - 1) * pbGap)) * 0.5;
        const py = stY + stH - 42;
        poses.forEach((p, pi) => {
          const bx = p0 + pi * (pbW + pbGap);
          const cur = p.id !== 'flip' && game.skinPreviewPose === p.id;
          ctx.fillStyle = cur ? 'rgba(224, 172, 62, 0.94)' : 'rgba(34, 24, 16, 0.90)';
          ctx.strokeStyle = cur ? '#FFF4C2' : 'rgba(212, 165, 68, 0.45)';
          ctx.lineWidth = 1.4;
          this._drawRoundRect(ctx, bx, py, pbW, 30, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = cur ? '#18100A' : '#F2E5C9';
          ctx.font = `700 12px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.label, bx + pbW * 0.5, py + 15);
          this._addBtn(`skin_pose_${p.id}`, bx, py, pbW, 30, p.fn);
        });
      }
    } else {
      ctx.fillStyle = 'rgba(24, 16, 11, 0.84)';
      ctx.strokeStyle = 'rgba(224, 178, 86, 0.35)';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, stX + 16, stY + stH - 42, stW - 32, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F0D9A8';
      ctx.font = `600 12px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`「${weaponInfo.desc}」`, stCx, stY + stH - 27);
    }
    ctx.restore();

    // =========================================================================
    // LAYER 3: Armor / Weapon Dual Tabs + Tiered Skin Cards + Action CTA
    // =========================================================================
    const tabY = stY + stH + 8, tabW = (W - 36) * 0.5, tabH = Math.round(30 * scaleComp);
    const tabs = [
      { id: 'armor', label: `${t('skinTabArmor')} (${unlockedArmors.length}/4)`, x: 14 },
      { id: 'weapon', label: `${t('skinTabWeapon')} (${unlockedWeapons.length}/3)`, x: 22 + tabW },
    ];
    tabs.forEach((tb) => {
      const act = tab === tb.id;
      ctx.save();
      ctx.fillStyle = act ? 'rgba(204, 148, 46, 0.92)' : 'rgba(30, 21, 15, 0.88)';
      ctx.strokeStyle = act ? '#FFF2B2' : 'rgba(212, 165, 68, 0.42)';
      ctx.lineWidth = act ? 2 : 1.4;
      this._drawRoundRect(ctx, tb.x, tabY, tabW, tabH, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = act ? '#1A110A' : '#E5D6B8';
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tb.label, tb.x + tabW * 0.5, tabY + tabH * 0.5 + 0.5);
      ctx.restore();
      this._addBtn(`skin_tab_${tb.id}`, tb.x, tabY, tabW, tabH, () => game.setSkinPreviewTab(tb.id));
    });

    // 4 Armor Tiered Cards or 3 Weapon Tiered Cards
    const cardIds = isArmorTab ? [0, 1, 2, 3] : [0, 1, 2];
    const cardY = tabY + tabH + 6, cardH = Math.round(102 * scaleComp), cardGap = isArmorTab ? 6 : 8;
    const cardW = (W - 28 - cardGap * (cardIds.length - 1)) / cardIds.length;
    cardIds.forEach((idx) => {
      const cx = 14 + idx * (cardW + cardGap);
      const info = isArmorTab ? getSkinInfo(gid, idx) : getWeaponSkinInfo(gid, idx);
      const tier = info.tier;
      const u = isArmorTab ? unlockedArmors.includes(idx) : unlockedWeapons.includes(idx);
      const eq = isArmorTab ? equippedArmor === idx : equippedWeapon === idx;
      const sel = activeIdx === idx;

      const isUltCard = isArmorTab && idx === 3;
      ctx.save();
      if (!u) {
        ctx.fillStyle = sel ? 'rgba(42, 40, 42, 0.94)' : 'rgba(22, 20, 22, 0.92)';
      } else if (isUltCard) {
        const ug = ctx.createLinearGradient(cx, cardY, cx, cardY + cardH);
        ug.addColorStop(0, sel ? 'rgba(136, 56, 206, 0.45)' : 'rgba(62, 24, 96, 0.92)');
        ug.addColorStop(1, sel ? 'rgba(80, 28, 124, 0.45)' : 'rgba(28, 14, 44, 0.95)');
        ctx.fillStyle = ug;
        ctx.shadowColor = '#E890FF';
        ctx.shadowBlur = sel ? 14 : 6;
      } else {
        ctx.fillStyle = sel ? 'rgba(214, 160, 52, 0.24)' : 'rgba(26, 19, 14, 0.90)';
      }
      ctx.strokeStyle = !u ? (sel ? 'rgba(180, 174, 166, 0.72)' : 'rgba(104, 100, 96, 0.36)') : (sel ? (isUltCard ? '#F5C4FF' : '#FFE68A') : isUltCard ? '#D682FF' : tier.color);
      ctx.lineWidth = sel ? 2.4 : (u && isUltCard) ? 1.8 : 1.3;
      this._drawRoundRect(ctx, cx, cardY, cardW, cardH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Top tier accent stripe (未获取灰暗化)
      ctx.fillStyle = u ? tier.color : 'rgba(116, 112, 108, 0.45)';
      this._drawRoundRect(ctx, cx + 8, cardY + 5, cardW - 16, 3.5, 2);
      ctx.fill();

      // Tier label + stars
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = u ? tier.color : '#86827E';
      ctx.font = `700 ${isArmorTab ? 9.5 : 10.5}px ${FONT_SANS}`;
      ctx.fillText(`${'★'.repeat(tier.stars)} ${isEn() ? tier.en : tier.name}`, cx + cardW * 0.5, cardY + Math.round(cardH * 0.17));

      // Visual swatch: 未获取彻底封印为暗玄铁「封」字圆徽，绝不绘制原图、剪影或武器光晕！
      const swY = cardY + Math.round(cardH * 0.48);
      const swCx = cx + cardW * 0.5;
      const swR = Math.round(20 * scaleComp);
      ctx.save();
      if (!u) {
        // 纯不透明暗玄铁密印圆徽
        ctx.fillStyle = '#151316';
        ctx.strokeStyle = 'rgba(180, 152, 98, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(swCx, swY, swR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(140, 128, 114, 0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(swCx, swY, swR - 4, 0, Math.PI * 2);
        ctx.stroke();
        // 交叉细锁链
        ctx.strokeStyle = 'rgba(128, 118, 108, 0.42)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(swCx - swR * 0.62, swY - swR * 0.62);
        ctx.lineTo(swCx + swR * 0.62, swY + swR * 0.62);
        ctx.moveTo(swCx + swR * 0.62, swY - swR * 0.62);
        ctx.lineTo(swCx - swR * 0.62, swY + swR * 0.62);
        ctx.stroke();
        // 古铜「封」字
        ctx.fillStyle = '#D8B66E';
        ctx.font = `900 ${Math.round(swR * 0.82)}px ${FONT_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('封', swCx, swY + 1);
      } else if (isArmorTab) {
        const cardGen = game.getGeneralWithSkin(gid, idx, equippedWeapon);
        drawGeneralPortrait(ctx, cardGen, swCx, swY, swR, 1, false);
      } else {
        const swG = ctx.createRadialGradient(swCx, swY, 3, swCx, swY, 22);
        swG.addColorStop(0, info.blade);
        swG.addColorStop(0.55, info.edge);
        swG.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = swG;
        ctx.beginPath();
        ctx.arc(swCx, swY, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#18100A';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(swCx - 15, swY + 11);
        ctx.lineTo(swCx + 15, swY - 11);
        ctx.stroke();
        ctx.strokeStyle = info.blade;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.restore();

      // Skin Name
      ctx.fillStyle = sel ? '#FFF8DF' : u ? '#EFE2C6' : '#9C9080';
      ctx.font = `bold ${isArmorTab ? 11 : 12}px ${FONT_SERIF}`;
      const shortName = info.name.replace(/\s*·\s*原铸$/, '');
      const maxLen = isArmorTab ? 6 : 7;
      ctx.fillText(shortName.length > maxLen ? shortName.slice(0, maxLen) : shortName, cx + cardW * 0.5, cardY + Math.round(cardH * 0.78));

      // Status footer
      ctx.fillStyle = eq ? '#8FF0A4' : u ? '#FFE084' : idx === 3 ? '#D89CFF' : '#E08876';
      ctx.font = `700 10px ${FONT_SANS}`;
      ctx.fillText(eq ? `✓ ${t('skinEquipped')}` : u ? (isEn() ? 'Owned' : '可装备') : (idx === 3 && !isEn() ? '🏔 爬塔解锁' : `🔒 ${t('skinLocked')}`), cx + cardW * 0.5, cardY + Math.round(cardH * 0.92));
      ctx.restore();

      this._addBtn(`skin_card_${tab}_${idx}`, cx, cardY, cardW, cardH, () => {
        if (isArmorTab) game.setSkinPreviewSkin(idx);
        else game.setWeaponPreviewSkin(idx);
      });
    });

    // Primary Action Button
    const ctaY = cardY + cardH + 6, ctaH = Math.round(44 * scaleComp);
    const dailyCleared = game.isTowerClearedToday();
    const isUltimateLocked = isArmorTab && activeIdx === 3 && !isUnlocked;
    ctx.save();
    const ctaG = ctx.createLinearGradient(14, ctaY, 14, ctaY + ctaH);
    if (isEquipped) {
      ctaG.addColorStop(0, '#2B4E38');
      ctaG.addColorStop(1, '#1B3424');
    } else if (isUnlocked) {
      ctaG.addColorStop(0, '#D43E32');
      ctaG.addColorStop(1, '#8A1C16');
    } else if (isUltimateLocked) {
      ctaG.addColorStop(0, '#7B3AA8');
      ctaG.addColorStop(1, '#431D66');
    } else if (!dailyCleared) {
      ctaG.addColorStop(0, '#C47624');
      ctaG.addColorStop(1, '#7D4210');
    } else {
      ctaG.addColorStop(0, '#3D3731');
      ctaG.addColorStop(1, '#292521');
    }
    ctx.fillStyle = ctaG;
    ctx.strokeStyle = isEquipped ? '#7CF096' : isUnlocked ? '#FFE68A' : isUltimateLocked ? '#E2A8FF' : !dailyCleared ? '#F0C872' : 'rgba(150, 140, 120, 0.4)';
    ctx.lineWidth = 2.2;
    this._drawRoundRect(ctx, 14, ctaY, W - 28, ctaH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isEquipped ? '#C4FFD2' : '#FFF7E4';
    ctx.font = `900 ${Math.round(17 * Math.max(0.88, scaleComp))}px ${FONT_SERIF}`;
    const ctaMain = isEquipped
      ? `✓ ${t('skinEquipped')}`
      : isUnlocked
        ? (isArmorTab ? t('skinEquipArmor') : t('skinEquipWeapon'))
        : isUltimateLocked
          ? (isEn() ? 'Gauntlet 6-Win Unlock' : '挑战绝境爬塔 (6连胜解锁)')
          : dailyCleared
            ? t('clearedToday')
            : t('skinGoDaily');
    ctx.fillText(ctaMain, W * 0.5, ctaY + Math.round(ctaH * 0.38));

    ctx.fillStyle = 'rgba(248, 232, 198, 0.84)';
    ctx.font = `500 10.5px ${FONT_SANS}`;
    const ctaSub = isEquipped
      ? `${generalDisplayName(previewGen)} · ${isArmorTab ? armorInfo.name : weaponInfo.name}`
      : isUnlocked
        ? (isEn() ? 'Tap to apply immediately in battle' : '点击立即装备，战斗与刀光同步生效')
        : isUltimateLocked
          ? (isEn() ? 'Clear 6 Gauntlet floors with this hero' : `使用${generalDisplayName(previewGen)}打通绝境爬塔第6关即可解锁`)
          : dailyCleared
            ? t('comeTomorrow')
            : t('skinUnlockHint');
    ctx.fillText(ctaSub, W * 0.5, ctaY + Math.round(ctaH * 0.76));
    ctx.restore();

    if (isUnlocked && !isEquipped) {
      this._addBtn('skin_equip_cta', 14, ctaY, W - 28, ctaH, () => {
        if (isArmorTab) game.setSelectedSkin(gid, sIdx);
        else game.setSelectedWeaponSkin(gid, wIdx);
      });
    } else if (isUltimateLocked) {
      this._addBtn('skin_go_gauntlet_cta', 14, ctaY, W - 28, ctaH, () => {
        game.setP1(gid);
        game.setMode('gauntlet');
        game.openSelect();
      });
    } else if (!isUnlocked && !dailyCleared) {
      this._addBtn('skin_go_daily_cta', 14, ctaY, W - 28, ctaH, () => {
        game.setP1(gid);
        game.setMode('tower');
        game.openSelect();
      });
    }

    // =========================================================================
    // LAYER 4: Bottom 6x3 General Quick Switcher Strip (18 Generals, adaptive to full screen height)
    // =========================================================================
    const gx0 = 14, gy0 = ctaY + ctaH + 6, gGapX = 6, gGapY = 5;
    const gw = (W - 28 - gGapX * 5) / 6;
    const gh = Math.max(40, Math.min(68, Math.floor((H - gy0 - 10 - gGapY * 2) / 3)));
    const gPortR = Math.max(11, Math.min(15, Math.round(gh * 0.27)));
    GENERALS.forEach((g, i) => {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const x = gx0 + col * (gw + gGapX);
      const y = gy0 + row * (gh + gGapY);
      const active = g.id === gid;
      const gOwned = game.getUnlockedSkins(g.id).length + game.getUnlockedWeaponSkins(g.id).length;
      const isMax = gOwned >= 7;
      const gWithSkin = game.getGeneralWithSkin(g.id);

      ctx.save();
      ctx.fillStyle = active ? 'rgba(214, 160, 52, 0.28)' : 'rgba(24, 18, 14, 0.88)';
      ctx.strokeStyle = active ? '#FFE68A' : isMax ? '#7CF096' : 'rgba(212, 165, 68, 0.30)';
      ctx.lineWidth = active ? 2.2 : 1.2;
      this._drawRoundRect(ctx, x, y, gw, gh, 8);
      ctx.fill();
      ctx.stroke();

      drawGeneralPortrait(ctx, gWithSkin, x + gw * 0.5, y + Math.round(gh * 0.33), gPortR, 1, false);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#FFF6D8' : '#DDD0B6';
      ctx.font = `bold 10px ${FONT_SERIF}`;
      const nm = generalDisplayName(g);
      ctx.fillText(nm.length > 4 ? nm.slice(0, 4) : nm, x + gw * 0.5, y + Math.round(gh * 0.68));

      ctx.fillStyle = isMax ? '#98F5AC' : gOwned > 2 ? '#FFE68A' : '#9E907C';
      ctx.font = `700 8.5px ${FONT_SANS}`;
      ctx.fillText(`${gOwned}/7`, x + gw * 0.5, y + Math.round(gh * 0.87));
      ctx.restore();

      this._addBtn(`skin_gen_${g.id}`, x, y, gw, gh, () => game.setSkinPreviewGeneral(g.id));
    });
  }

  _drawHexRadar(ctx, cx, cy, r, radarObj, color = '#E5BE6E') {
    const keys = ['武力', '攻速', '守御', '身法', '破阵', '气势'];
    const safeCol = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#E5BE6E';
    ctx.save();
    // 2 concentric hexagon grid rings
    [0.55, 1.0].forEach((scaleF) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI * 0.5 + (i * Math.PI) / 3;
        const px = cx + Math.cos(a) * r * scaleF;
        const py = cy + Math.sin(a) * r * scaleF;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = scaleF === 1.0 ? 'rgba(229, 190, 110, 0.45)' : 'rgba(229, 190, 110, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    // Axis spokes & labels
    ctx.font = `600 8.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.5 + (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.strokeStyle = 'rgba(229, 190, 110, 0.20)';
      ctx.stroke();
      const lx = cx + Math.cos(a) * (r + 11);
      const ly = cy + Math.sin(a) * (r + 9);
      ctx.fillStyle = '#E8D8B4';
      ctx.fillText(keys[i], lx, ly);
    }
    // Stat polygon
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const val = Math.max(0.15, Math.min(1, (radarObj[keys[i]] || 75) / 100));
      const a = -Math.PI * 0.5 + (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * r * val;
      const py = cy + Math.sin(a) * r * val;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = `${safeCol}44`;
    ctx.fill();
    ctx.strokeStyle = safeCol;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }
}
