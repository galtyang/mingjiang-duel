// Pure Canvas UI renderer (identical on Web & WeChat Mini Game)
// Manages hitboxes for buttons and multi-touch virtual combat controls.

const { GENERALS, GENERAL_MAP, getSkinInfo, getWeaponSkinInfo, ARCHETYPES, SYNERGY_TYPES, getCounterRelation, getStageAffinity } = require('../data/generals.js');
const { t, isEn, toggleLang, generalDisplayName, generalProfileEn, archetypeDisplayName, stageDisplayName, stageDisplaySub, stageDisplaySeal, weatherDisplayName, skinDisplayName, weaponSkinDisplayName } = require('../i18n/lang.js');
const { STAGES, STAGE_MAP, WEATHER_TYPES, getStageDefaultWeather } = require('../data/stages.js');
const { VIRAL_PROVINCES, VIRAL_STAGES_PROFILE, VIRAL_TACTICS, VIRAL_LOGIN_REWARDS, COMPLIANCE_INFO, getViralComboTier } = require('../data/viralConfig.js');
const { WORLD } = require('../engine/fighter.js');
const { drawStageBackground, drawStageEstablishingShot } = require('./background.js');
const { drawFighter, drawProjectile, drawGeneralPortrait, drawUltimateSetpiece, drawWeaponShowcase, drawHeroShowcaseBust, drawHeroFaceCloseUp, getSkinnedHeroArt } = require('./character.js');
const { getTitleArtImage, HERO_FACE_FOCUS } = require('../data/artAssets.js');
const { isWeChat, isDouyin, isTouchDevice, getSafeAreaInsets, createOffscreenCanvas } = require('../platform/adapter.js');

const FONT_SERIF = '"Songti SC", "STSong", "Noto Serif CJK SC", "KaiTi", "SimSun", Georgia, serif';
const FONT_SANS = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';
class GameRenderer {
  constructor() {
    this.buttons = [];
    this.touchRegions = [];
    this.screenTouchRegions = [];
    this.moveSlider = null;
    this.moveKnobX = 0;
    this.moveKnobY = 0;
    this.isPortrait = true;
    this.battleOrientation = 'portrait'; // 'portrait' (default) | 'landscape' (user-selectable in battle)
    this.pixelMode = true; // 始终保持 32-bit 复古街机框体、KOF98 血条与像素原画美学
    this.retroFilter = false; // 默认实战原生高清锐利护眼；顶栏可一键开启自适应高密微像素滤镜
    this._pixelCanvas = null;
    this._pixelCtx = null;
    this._pixelBufW = 0;
    this._pixelBufH = 0;
  }

  // 玄铁密匣封印（未获取战甲/神兵彻底不绘制任何原图或剪影，获取后方可解封见真容！）
  _drawSealedVault(ctx, x, y, w, h, title = null, sub = null, compact = false) {
    title = title || (isEn() ? 'SEALED' : '真容未启');
    sub = sub || (isEn() ? 'Unlock to Reveal' : '获取后解封');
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
    const enLock = isEn();
    ctx.font = `900 ${Math.round(r * (enLock ? 0.54 : 1.05))}px ${enLock ? FONT_SANS : FONT_SERIF}`;
    ctx.fillText(enLock ? 'LOCK' : '封', cx, cy - (compact ? 11 : 23));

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

  _wrapTextLines(ctx, rawText, maxWidth, maxLines = 3) {
    const text = String(rawText || '');
    if (!text) return [''];
    if (!/[\u4e00-\u9fff]/.test(text) && text.includes(' ')) {
      const words = text.split(/\s+/);
      const lines = [];
      let cur = '';
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width > maxWidth && cur) {
          lines.push(cur);
          cur = w;
          if (lines.length >= maxLines) break;
        } else {
          cur = test;
        }
      }
      if (cur && lines.length < maxLines) lines.push(cur);
      return lines.length ? lines : [''];
    }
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
    const dispName = generalDisplayName(fighter.data);
    const titleStr = subtitle ? `${dispName} · ${subtitle}` : dispName;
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

  _ensurePixelBuffer(bufW, bufH) {
    if (!this._pixelCanvas || this._pixelBufW !== bufW || this._pixelBufH !== bufH) {
      this._pixelCanvas = createOffscreenCanvas(bufW, bufH);
      this._pixelCtx = this._pixelCanvas ? this._pixelCanvas.getContext('2d') : null;
      this._pixelBufW = bufW;
      this._pixelBufH = bufH;
      if (this._pixelCtx) {
        this._pixelCtx.imageSmoothingEnabled = false;
      }
    }
    return this._pixelCtx;
  }

  _drawPixelScanlines(ctx, stageX, stageW, viewH) {
    ctx.save();
    // 仅在玩家主动开启「微像素」档时叠加极轻柔护眼扫描线；默认高清模式 0 条纹无频闪
    if (this.retroFilter) {
      ctx.fillStyle = 'rgba(6, 5, 14, 0.045)';
      for (let y = 0; y < viewH; y += 4) {
        ctx.fillRect(stageX, y, stageW, 1);
      }
    }
    // 极轻柔街机显像管四角氛围暗晕（中心 60% 区域 100% 透亮不压暗）
    const vig = ctx.createRadialGradient(
      stageX + stageW * 0.5, viewH * 0.5, Math.min(stageW, viewH) * 0.56,
      stageX + stageW * 0.5, viewH * 0.5, Math.max(stageW, viewH) * 0.84
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4, 3, 10, 0.14)');
    ctx.fillStyle = vig;
    ctx.fillRect(stageX, 0, stageW, viewH);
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

    // Full-height dedicated portrait showcase for Royal Armory ('skins'), Title ('title'), Select ('select'), and Result ('result')
    // 全手机尺寸双向等比安全居中：矮屏/微信短屏永不裁切顶部与底部按钮，结算页占满 ~90% 屏幕彻底告别小邮票！
    if (this.isPortrait && (game.screen === 'skins' || game.screen === 'title' || game.screen === 'select' || game.screen === 'result' || game.screen === 'lobby')) {
      const DESIGN_W = 420;
      const DESIGN_H = 760;
      const availH = Math.max(360, viewH - safeTop - safeBot);
      const portScale = Math.min(stageW / DESIGN_W, availH / DESIGN_H);
      const drawW = DESIGN_W * portScale;
      const drawH = DESIGN_H * portScale;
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
      } else if (game.screen === 'result') {
        this._renderResultPortrait(ctx, game, PORT_W, PORT_H);
      } else if (game.screen === 'lobby') {
        this._renderLobbyPortrait(ctx, game, PORT_W, PORT_H);
      } else {
        this._renderSelectPortrait(ctx, game, PORT_W, PORT_H);
      }
      if (game.privacyModalOpen || game.privacyDeclined) {
        this._renderPrivacyGateModal(ctx, game, PORT_W, PORT_H);
      }
      ctx.restore();

      if (this.pixelMode) {
        this._drawPixelScanlines(ctx, stageX, stageW, viewH);
      }
      if (this.isPortrait && isWide) {
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 196, 86, 0.72)';
        ctx.lineWidth = 2;
        ctx.strokeRect(stageX + 1, 1, stageW - 2, viewH - 2);
        ctx.restore();
      }
      this._renderViralAdOverlay(ctx, game, viewW, viewH);
      this._renderViralToast(ctx, game, viewW);
      this.transform = { scale: portScale, ox: portOx, oy: portOy };
      return;
    }

    // Compute transform inside the stage:
    // In portrait battle/result, adapt dynamically to ANY phone aspect ratio (short 16:9 to tall 21:9 & foldables)!
    let scale = Math.min(stageW / WORLD.width, viewH / WORLD.height);
    let ox = stageX + (stageW - WORLD.width * scale) * 0.5;
    let oy = (viewH - WORLD.height * scale) * 0.5;
    const isPortraitFullBattle = this.isPortrait && game.screen === 'battle';
    // 动态触控区高度（矮屏紧凑防遮脚，长屏舒适贴拇指）
    this._portraitDeckH = Math.round(Math.max(148, Math.min(220, (viewH - safeTop - safeBot) * 0.285)));
    if (isPortraitFullBattle) {
      const hudBandH = safeTop + Math.round(stageW * 0.24) + 12;
      const bottomPad = Math.max(safeBot + 24, Math.round(viewH * 0.036), 26);
      const deckReserve = (game.screen === 'battle' && game.phase !== 'entrance' && game.phase !== 'roundEnd')
        ? (this._portraitDeckH + bottomPad)
        : Math.max(96, Math.round(viewH * 0.16));
      const arenaBottomY = Math.max(hudBandH + 170, viewH - deckReserve);
      // 黄金居中地平线：在顶部 HUD 与底部触控区之间稳稳居中，人物绝不偏上、绝不被摇杆遮脚
      const groundScreenY = Math.round(Math.min(arenaBottomY - 6, Math.max(hudBandH + 165, hudBandH + (arenaBottomY - hudBandH) * 0.84)));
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
      if (game._resetPortraitCam || !Number.isFinite(this._portraitCamX)) {
        this._portraitCamX = targetCamX;
        game._resetPortraitCam = false;
      } else {
        this._portraitCamX += (targetCamX - this._portraitCamX) * (isReturning ? 0.34 : 0.18);
      }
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
        // 以 cineCam 自身焦点为缩放中心，杜绝第 1 帧缩放启动时整个画面突兀上下跳动
        targetCtx.translate(game.cineCam.x, game.cineCam.y);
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
      if (!this.retroFilter) {
        ctx.save();
        applyBattleCam(ctx, false);
        drawWorldFn(ctx);
        ctx.restore();
        return;
      }
      // 可选「微像素」模式：严格按当前屏幕视口动态映射（横向始终 >= 360px~560px 细腻街机点阵，彻底杜绝竖屏大马赛克！）
      const targetBufW = Math.max(360, Math.min(560, Math.round(stageW * 0.88)));
      const bufScale = targetBufW / Math.max(1, stageW);
      const targetBufH = Math.max(240, Math.round(viewH * bufScale));
      const pctx = this._ensurePixelBuffer(targetBufW, targetBufH);
      if (!pctx) {
        ctx.save();
        applyBattleCam(ctx, false);
        drawWorldFn(ctx);
        ctx.restore();
        return;
      }
      pctx.save();
      pctx.setTransform(1, 0, 0, 1, 0, 0);
      pctx.imageSmoothingEnabled = false;
      pctx.clearRect(0, 0, targetBufW, targetBufH);
      pctx.scale(bufScale, bufScale);
      pctx.translate(ox - stageX, oy);
      pctx.scale(scale, scale);
      applyBattleCam(pctx, true);
      drawWorldFn(pctx);
      pctx.restore();

      const visX = (stageX - ox) / scale;
      const visY = -oy / scale;
      const visW = stageW / scale;
      const visH = viewH / scale;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this._pixelCanvas, visX, visY, visW, visH);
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
      this._renderBattleWorldCallouts(ctx, game);
      this._renderResult(ctx, game);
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

    if (game.privacyModalOpen || game.privacyDeclined) {
      this._renderPrivacyGateModal(ctx, game, WORLD.width, WORLD.height);
    } else if (game.complianceModalOpen) {
      this._renderComplianceModal(ctx, game, WORLD.width, WORLD.height);
    }

    ctx.restore();

    // Crisp Screen-Space Callouts in Portrait Full-Screen (high-res readable text regardless of zoom!)
    if (isPortraitFullBattle) {
      this._renderBattleWorldCallouts(ctx, game, this._worldTransform);
    }

    // In portrait full-screen battle, render HUD, Samurai-Shodown entrance, KOF-style ancient KO finish & banter
    if (isPortraitFullBattle) {
      const hudScale = stageW / WORLD.width;
      const hudOx = stageX;
      const hudTop = Math.max(safeTop + 4, 8);
      ctx.save();
      ctx.beginPath();
      ctx.rect(stageX, 0, stageW, viewH);
      ctx.clip();
      ctx.translate(hudOx, hudTop);
      ctx.scale(hudScale, hudScale);
      this.transform = { scale: hudScale, ox: hudOx, oy: hudTop };
      this._renderBattle(ctx, game, true);
      ctx.restore();

      // 侍魂2 风格竖屏剑戟映画入场动画（宽银幕黑边 + 竖排书法 + 双雄亮兵拔刃寒芒 + 墨锋斜切眼神杀气对峙）
      if (game.phase === 'entrance' && !game.paused) {
        this._renderPortraitEntrance(ctx, game, stageX, stageW, viewH, hudScale, hudTop);
      }

      // 拳皇98 风格慢动作烈闪 + 纯正古中国风「破阵！/绝杀破阵！」终结爆字
      if (game.phase === 'roundEnd' && game.koFlash && !game.paused) {
        this._renderKoFinishOverlay(ctx, game, stageX, 0, stageW, viewH);
      }

      // 竖屏专属结算嘴边发言剧场（慢动作破阵后归位，玩家在左嘴边说、电脑/P2在右嘴边回应）
      if (game.phase === 'roundEnd' && game.matchWinner && game.victoryTier && game.victoryTier.endDialogue && !game.paused) {
        this._renderPortraitRoundEndDialogue(ctx, game, stageX, stageW, viewH, hudScale, hudTop);
      }

      // Native-resolution stage name & weather plaque + 醒目易点原生高清「◀ 暂停/返回」按钮
      const en = isEn();
      const hideHud = game.phase === 'entrance' && (game.introElapsed || 0) < 4.10;
      const plaqueY = Math.max(safeTop + Math.round(stageW * 0.165), 60);
      if (game.stage && !game.paused && !hideHud) {
        // 左侧醒目暖铜鎏金「◀ 暂停」按钮（直接按原生分辨率绘制，绝不被缩放成蚂蚁！）
        const pbW = 74, pbH = 28;
        const pbX = stageX + 10;
        const pbY = plaqueY - 2;
        ctx.save();
        const pbg = ctx.createLinearGradient(pbX, pbY, pbX, pbY + pbH);
        pbg.addColorStop(0, '#A8541F');
        pbg.addColorStop(1, '#58200D');
        ctx.fillStyle = pbg;
        ctx.strokeStyle = '#FFE88E';
        ctx.lineWidth = 1.8;
        this._drawRoundRect(ctx, pbX, pbY, pbW, pbH, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF9E6';
        ctx.font = `900 12px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(en ? '❚❚ Pause' : '◀ 暂停', pbX + pbW * 0.5, pbY + pbH * 0.5 + 0.5);
        ctx.restore();
        if (hudScale > 0) {
          this._addBtn(
            'portrait_pause_btn',
            (pbX - 4 - stageX) / hudScale,
            (pbY - 4 - hudTop) / hudScale,
            (pbW + 8) / hudScale,
            (pbH + 8) / hudScale,
            () => game.setPaused(true)
          );
        }

        const curWeatherId = game.weather || getStageDefaultWeather(game.stage);
        const wt = WEATHER_TYPES[curWeatherId] || WEATHER_TYPES.sunny;
        const label = en
          ? `${stageDisplayName(game.stage)} · ${wt.icon} ${weatherDisplayName(curWeatherId, wt.name)}`
          : `${game.stage.name} · ${wt.icon} ${wt.name}`;
        ctx.save();
        ctx.font = `800 12px ${FONT_SERIF}`;
        const tw = ctx.measureText(label).width;
        const maxPw = Math.max(140, stageW - pbW - 30);
        const pw = Math.min(maxPw, tw + 40);
        const ph = 24;
        const px = Math.max(pbX + pbW + 8, stageX + (stageW - pw) * 0.5 + 14);
        const py = plaqueY;
        ctx.fillStyle = 'rgba(18, 12, 9, 0.74)';
        ctx.strokeStyle = 'rgba(228, 186, 98, 0.68)';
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
        ctx.font = `900 ${en ? 8.5 : 10}px ${FONT_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(en ? '⚔' : (game.stage.sealChar || '战'), px + 14, py + 12.5);

        ctx.fillStyle = '#FFEBB4';
        ctx.font = `800 11.5px ${FONT_SERIF}`;
        ctx.fillText(label, px + 26 + (pw - 32) * 0.5, py + 12.5, pw - 34);
        ctx.restore();

        // 爆款专属①：3合1 终极救命锦囊「✦ 战神金身 · 5秒无敌」（血量<48%或连挨2刀自动赤金脉动高光！）+ 一指/经典秒切
        if (game.phase === 'fighting') {
          const p1 = game.fighters[0];
          const p2 = game.fighters[1];
          const needAd = game.isTacticRequiresAd();
          const rowY = plaqueY + ph + 7;
          const rowH = 29;
          const modeW = en ? 74 : 68;
          const modeX = stageX + stageW - 10 - modeW;
          const btnX = stageX + 10;
          const btnW = Math.max(188, modeX - btnX - 8);
          const used = !!(game.tacticsUsed && game.tacticsUsed.godmode);
          const activeSec = (p1 && p1.godModeTimer > 0) ? p1.godModeTimer : 0;
          const isDanger = !used && p1 && p1.hp > 0 && (p1.hp <= p1.maxHp * 0.48 || (p1.hitChainCount || 0) >= 2);
          const pulseT = 0.5 + 0.5 * Math.sin(game.globalTime * (isDanger ? 8.5 : 4.2));

          ctx.save();
          if (activeSec > 0) {
            // 金身 5 秒生效中：鎏金能量进度条实时倒计时！
            const prog = Math.max(0, Math.min(1, activeSec / 5.0));
            ctx.fillStyle = 'rgba(28, 18, 6, 0.90)';
            ctx.strokeStyle = '#FFF094';
            ctx.lineWidth = 2.0;
            ctx.shadowColor = '#FFD448';
            ctx.shadowBlur = 12;
            this._drawRoundRect(ctx, btnX, rowY, btnW, rowH, 14.5);
            ctx.fill();
            ctx.save();
            this._drawRoundRect(ctx, btnX + 1, rowY + 1, btnW - 2, rowH - 2, 13.5);
            ctx.clip();
            const pg = ctx.createLinearGradient(btnX, rowY, btnX + btnW, rowY);
            pg.addColorStop(0, '#D47B14');
            pg.addColorStop(0.6, '#F4C438');
            pg.addColorStop(1, '#FFF3A8');
            ctx.fillStyle = pg;
            ctx.fillRect(btnX, rowY, btnW * prog, rowH);
            ctx.restore();
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const activeLabel = en ? `✦ INVINCIBLE + GUARD BREAK · ${activeSec.toFixed(1)}s` : `✦ 战神金身 · 无敌破防中 ${activeSec.toFixed(1)}s`;
            ctx.font = `900 ${en ? 11.5 : 12.5}px ${FONT_SANS}`;
            ctx.strokeStyle = 'rgba(26, 12, 2, 0.92)';
            ctx.lineWidth = 3.4;
            ctx.lineJoin = 'round';
            ctx.strokeText(activeLabel, btnX + btnW * 0.5, rowY + rowH * 0.5 + 0.5, btnW - 14);
            ctx.fillStyle = '#FFFDF2';
            ctx.fillText(activeLabel, btnX + btnW * 0.5, rowY + rowH * 0.5 + 0.5, btnW - 14);
          } else if (used) {
            ctx.fillStyle = 'rgba(20, 18, 16, 0.58)';
            ctx.strokeStyle = 'rgba(130, 124, 116, 0.36)';
            ctx.lineWidth = 1;
            this._drawRoundRect(ctx, btnX, rowY, btnW, rowH, 14.5);
            ctx.fill();
            ctx.stroke();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#8C8478';
            ctx.font = `800 11.5px ${FONT_SANS}`;
            ctx.fillText(en ? '✓ 5s Invincible Used' : '✓ 本局战神金身已释放', btnX + btnW * 0.5, rowY + rowH * 0.5 + 0.5, btnW - 14);
          } else {
            // 可用状态：危急时刻赤金强脉动呼吸放大提醒，一眼触发反杀冲动！
            const bg = ctx.createLinearGradient(btnX, rowY, btnX + btnW, rowY);
            if (isDanger) {
              bg.addColorStop(0, '#C82214');
              bg.addColorStop(0.5, '#EA6416');
              bg.addColorStop(1, '#B81C12');
            } else {
              bg.addColorStop(0, 'rgba(72, 42, 12, 0.94)');
              bg.addColorStop(0.5, 'rgba(116, 68, 18, 0.96)');
              bg.addColorStop(1, 'rgba(66, 38, 10, 0.94)');
            }
            ctx.fillStyle = bg;
            ctx.strokeStyle = isDanger ? '#FFF6A8' : '#FFE066';
            ctx.lineWidth = isDanger ? (2.2 + pulseT * 0.9) : (1.6 + pulseT * 0.4);
            ctx.shadowColor = isDanger ? 'rgba(255, 198, 64, 0.95)' : 'rgba(255, 210, 82, 0.55)';
            ctx.shadowBlur = isDanger ? (12 + pulseT * 10) : 7;
            this._drawRoundRect(ctx, btnX, rowY, btnW, rowH, 14.5);
            ctx.fill();
            ctx.stroke();
            ctx.shadowBlur = 0;

            const iconX = btnX + 16;
            const iconY = rowY + rowH * 0.5;
            if (needAd) {
              ctx.fillStyle = '#FFE878';
              ctx.beginPath();
              ctx.arc(iconX, iconY, 8.2, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#2A1204';
              ctx.beginPath();
              ctx.moveTo(iconX - 2.4, iconY - 4.0);
              ctx.lineTo(iconX + 4.2, iconY);
              ctx.lineTo(iconX - 2.4, iconY + 4.0);
              ctx.closePath();
              ctx.fill();
            } else {
              ctx.fillStyle = '#FFE878';
              ctx.beginPath();
              ctx.arc(iconX, iconY, 6.2, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#FFFFFF';
              ctx.beginPath();
              ctx.arc(iconX - 1.4, iconY - 1.4, 2.0, 0, Math.PI * 2);
              ctx.fill();
            }

            const btnText = en
              ? (isDanger ? 'DANGER! 5s INVINCIBLE COUNTER!' : '✦ 5s INVINCIBLE · GUARD BREAK')
              : needAd
                ? (isDanger ? '危！看广告 · 5秒无敌翻盘！' : '看广告 · 战神金身 5秒无敌破防')
                : (isDanger ? '危！点此 · 5秒无敌翻盘！' : '✦ 战神金身 · 5秒无敌破防');
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#FFFDF2';
            ctx.font = `900 ${en ? 11.2 : 12.2}px ${FONT_SANS}`;
            ctx.fillText(btnText, btnX + 16 + (btnW - 18) * 0.5, rowY + rowH * 0.5 + 0.5, btnW - 30);
          }
          ctx.restore();
          if (!used && hudScale > 0) {
            this._addBtn('tactic_godmode', (btnX - stageX) / hudScale, (rowY - hudTop) / hudScale, btnW / hudScale, rowH / hudScale, () => game.useTactic('godmode'));
          }

          // 右侧一指/经典模式秒切小胶囊
          ctx.save();
          const isOne = game.controlScheme === 'onehand';
          ctx.fillStyle = isOne ? 'rgba(168, 48, 22, 0.86)' : 'rgba(28, 36, 48, 0.84)';
          ctx.strokeStyle = isOne ? '#FFE484' : '#8CC8FF';
          ctx.lineWidth = 1.3;
          this._drawRoundRect(ctx, modeX, rowY, modeW, rowH, 14.5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFF9E8';
          ctx.font = `800 ${en ? 10 : 11}px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            en ? (isOne ? '⚡1-Tap' : '🎮Arcade') : (isOne ? '⚡一指' : '🎮经典'),
            modeX + modeW * 0.5,
            rowY + rowH * 0.5 + 0.5
          );
          ctx.restore();
          if (hudScale > 0) {
            this._addBtn('toggle_ctrl_battle', (modeX - stageX) / hudScale, (rowY - hudTop) / hudScale, modeW / hudScale, rowH / hudScale, () => game.toggleControlScheme());
          }

          // 关卡 + 今日天命异变 / 无尽肉鸽层数 / 好友约战或自由单挑3局2胜实时状态条
          let infoY = rowY + rowH + 6;
          if (game.mode === 'viral' || game.mode === 'roguelike' || game.mode === 'online' || game.mode === 'ai') {
            let tagTxt = '';
            let tagStroke = '#FFE484';
            if (game.mode === 'online') {
              const mySide = en
                ? (game.room && game.room.role === 'guest' ? 'Right' : 'Left')
                : (game.room && game.room.role === 'guest' ? '我方在右' : '我方在左');
              tagTxt = en
                ? `⚔ Online BO3 (${mySide}) · Score ${p1 ? p1.wins : 0}:${p2 ? p2.wins : 0} · Room ${game.room.roomCode || '----'}`
                : `⚔ 好友约战·3局2胜（${mySide}） · 比分 ${p1 ? p1.wins : 0} : ${p2 ? p2.wins : 0} · 房号 ${game.room.roomCode || '----'}`;
              tagStroke = '#7CE8A8';
            } else if (game.mode === 'ai') {
              const isBo3 = (game.freeDuelRoundsToWin || 2) >= 2;
              const diffLbl = en
                ? (['Easy', 'Normal', 'Master'][game.difficulty] || 'Normal')
                : (['初出', '老将', '无双'][game.difficulty] || '老将');
              tagTxt = isBo3
                ? (en
                  ? `⚔ Free Duel · Best of 3 (${diffLbl}) · Score ${p1 ? p1.wins : 0} : ${p2 ? p2.wins : 0}`
                  : `⚔ 自由单挑 · 3局2胜（${diffLbl}） · 比分 ${p1 ? p1.wins : 0} : ${p2 ? p2.wins : 0}`)
                : (en
                  ? `⚡ Free Duel · 1-Round Clash (${diffLbl})`
                  : `⚡ 自由单挑 · 1局快战（${diffLbl}）`);
              tagStroke = '#7CF0C8';
            } else if (game.mode === 'roguelike') {
              const dMod = game.getDailyModifierInfo();
              const rp = game.getRogueEnemyProfile(game.rogueFloor);
              const rm = game.getRogueMods();
              tagTxt = en
                ? `${rp.tagEn} · ${rm.totalCount} Tactics · Blessing: ${dMod.nameEn}`
                : `${rp.tag} · 叠卡${rm.totalCount}张 · 异变:${dMod.name}`;
              tagStroke = rp.isBoss ? '#F098FF' : '#7CE8FF';
            } else {
              const dMod = game.getDailyModifierInfo();
              const vp = game.getViralProfile(game.viralFloor);
              const prov = VIRAL_PROVINCES.find((v) => v.id === game.viralProvinceId) || VIRAL_PROVINCES[0];
              tagTxt = en
                ? `${vp.tagEn} · ${vp.titleEn} · Blessing: ${dMod.nameEn} · ⚑ ${prov.en || prov.name}`
                : `${vp.tag}·${vp.title}(${vp.clearRate}) · 异变:${dMod.name} · ⚑${prov.name}`;
              tagStroke = vp.accent;
            }
            if (game.bossEnraged && game.mode !== 'online') {
              tagTxt = en
                ? '⚡ BOSS ENRAGED! Attack Surge · Parry & Use Tactics!'
                : '⚡ 对手斗志激昂！攻势猛增 · 善用弹反/锦囊';
              tagStroke = '#FF5848';
            }
            ctx.save();
            ctx.font = `700 10.5px ${FONT_SANS}`;
            const tw2 = Math.min(stageW - 22, ctx.measureText(tagTxt).width + 20);
            const tx2 = stageX + (stageW - tw2) * 0.5;
            ctx.fillStyle = game.bossEnraged ? 'rgba(136, 22, 18, 0.86)' : 'rgba(24, 12, 10, 0.78)';
            ctx.strokeStyle = tagStroke;
            ctx.lineWidth = 1.2;
            this._drawRoundRect(ctx, tx2, infoY, tw2, 20, 10);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#FFECC4';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tagTxt, stageX + stageW * 0.5, infoY + 10.5, tw2 - 12);
            ctx.restore();
            infoY += 25;
          }

          // 爆款专属③：连击狂欢大称号 + 8连以上全屏四边炽金燃火光晕！
          if (p1 && p1.comboCounter >= 3) {
            const tier = getViralComboTier(p1.comboCounter);
            const col = tier ? tier.color : '#FFE478';
            const pop = 1 + 0.10 * Math.abs(Math.sin(game.globalTime * 11));
            ctx.save();
            ctx.translate(stageX + stageW * 0.5, infoY + 20);
            ctx.scale(pop, pop);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `900 ${en ? 19 : 22}px ${FONT_SERIF}`;
            ctx.strokeStyle = '#1C0905';
            ctx.lineWidth = 5;
            const cText = en
              ? (tier ? `${p1.comboCounter} HIT · ${tier.labelEn}!` : `${p1.comboCounter} COMBO!`)
              : (tier ? `${p1.comboCounter} 连击 · ${tier.label}！` : `${p1.comboCounter} 连击！`);
            ctx.strokeText(cText, 0, 0);
            ctx.fillStyle = col;
            ctx.fillText(cText, 0, 0);
            ctx.restore();

            if (p1.comboCounter >= 8) {
              ctx.save();
              const fireAlpha = 0.24 + 0.14 * Math.sin(game.globalTime * 12);
              const edgeGrad = ctx.createRadialGradient(
                stageX + stageW * 0.5, viewH * 0.45, stageW * 0.26,
                stageX + stageW * 0.5, viewH * 0.45, Math.max(stageW, viewH) * 0.68
              );
              edgeGrad.addColorStop(0, 'rgba(255, 160, 40, 0)');
              edgeGrad.addColorStop(1, `rgba(255, 92, 24, ${fireAlpha.toFixed(3)})`);
              ctx.fillStyle = edgeGrad;
              ctx.fillRect(stageX, 0, stageW, viewH);
              ctx.restore();
            }
          }

          // 爆款专属④：敌方攻击前摇「⚡ 敌袭！点弹反破招！」视觉提醒
          const p2Winding = p2 && (p2.state === 'attack' || p2.state === 'heavy' || p2.state === 'skill1' || p2.state === 'skill2') && p2.stateTime < 0.26 && p2.hp > 0;
          if (p2Winding && game.controlScheme === 'onehand') {
            ctx.save();
            const flash = 0.65 + 0.35 * Math.sin(game.globalTime * 28);
            const warnW = en ? 186 : 166;
            const warnX = stageX + (stageW - warnW) * 0.5;
            const warnY = infoY + (p1 && p1.comboCounter >= 3 ? 40 : 6);
            ctx.fillStyle = `rgba(182, 34, 24, ${(0.78 * flash).toFixed(2)})`;
            ctx.strokeStyle = '#FFE878';
            ctx.lineWidth = 1.8;
            this._drawRoundRect(ctx, warnX, warnY, warnW, 26, 13);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#FFFDF0';
            ctx.font = `900 12px ${FONT_SANS}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(en ? '⚡ INCOMING! TAP PARRY!' : '⚡ 敌袭！点「弹反」破招', warnX + warnW * 0.5, warnY + 13.5);
            ctx.restore();
          }
        }
      }

      // 印钞机2号弹窗：第2/3关或无尽肉鸽阵亡时的「残血续命 · 满血原残血收割」7.5秒倒计时大弹窗！
      if (game.phase === 'reviveOffer' && game.viralReviveOffer && !(game.adOverlay && game.adOverlay.active)) {
        this.buttons = [];
        const ro = game.viralReviveOffer;
        const secLeft = Math.max(1, Math.ceil(ro.timer));
        const pctProg = Math.max(0, Math.min(1, ro.timer / Math.max(0.1, ro.maxTimer)));
        const pulse = 0.5 + 0.5 * Math.sin(game.globalTime * 6.5);
        ctx.save();
        ctx.fillStyle = 'rgba(14, 6, 6, 0.84)';
        ctx.fillRect(stageX, 0, stageW, viewH);

        const mw = Math.min(stageW - 28, 342);
        const mh = 342;
        const mx = stageX + (stageW - mw) * 0.5;
        const my = Math.max(safeTop + 30, (viewH - mh) * 0.5);
        const mbg = ctx.createLinearGradient(mx, my, mx, my + mh);
        mbg.addColorStop(0, '#3C1612');
        mbg.addColorStop(0.55, '#220E0B');
        mbg.addColorStop(1, '#120807');
        ctx.fillStyle = mbg;
        ctx.strokeStyle = '#FFE484';
        ctx.lineWidth = 2.6;
        ctx.shadowColor = 'rgba(255, 120, 48, 0.45)';
        ctx.shadowBlur = 20;
        this._drawRoundRect(ctx, mx, my, mw, mh, 18);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        // 顶部倒计时圆环
        const cdCx = mx + mw * 0.5;
        const cdCy = my + 48;
        ctx.strokeStyle = 'rgba(255, 224, 132, 0.22)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(cdCx, cdCy, 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#FF6E44';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(cdCx, cdCy, 28, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pctProg);
        ctx.stroke();
        ctx.fillStyle = '#FFFDF0';
        ctx.font = `900 24px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${secLeft}`, cdCx, cdCy + 1);

        ctx.fillStyle = '#FFE88A';
        ctx.font = `900 ${en ? 18 : 20}px ${FONT_SERIF}`;
        const reviveHeadline = en
          ? (ro.bossHpPct <= 35
            ? `SO CLOSE! Enemy has only ${ro.bossHpPct}% HP!`
            : ro.bossHpPct <= 68
              ? `Enemy at ${ro.bossHpPct}% HP — Turn the Tide!`
              : 'Revive at Full Power & Strike Back!')
          : (ro.bossHpPct <= 35
            ? `就差一招！对手仅剩 ${ro.bossHpPct}% 体力！`
            : ro.bossHpPct <= 68
              ? `战局胶着！对手剩 ${ro.bossHpPct}% 体力，趁势逆转！`
              : `强敌凶猛！满态带怒重振，一举破阵！`);
        ctx.fillText(reviveHeadline, cdCx, my + 100, mw - 24);

        // 对手实时剩余体力进度条
        const barW = mw - 48, barH = 14, barX = mx + 24, barY = my + 122;
        ctx.fillStyle = 'rgba(10, 6, 5, 0.92)';
        ctx.strokeStyle = 'rgba(255, 160, 120, 0.55)';
        ctx.lineWidth = 1.2;
        this._drawRoundRect(ctx, barX, barY, barW, barH, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E63B2E';
        this._drawRoundRect(ctx, barX + 1.5, barY + 1.5, Math.max(8, (barW - 3) * (ro.bossHpPct / 100)), barH - 3, 5.5);
        ctx.fill();

        const isRogue = game.mode === 'roguelike';
        const subTip = en
          ? (isRogue
            ? `Keep all ${game.getRogueMods().totalCount} Tactics! (${game.rogueRevivesLeft} revives left)`
            : `Revive with Full HP + 55% Rage — ${ro.bossName} keeps current HP!`)
          : (isRogue
            ? `已叠 ${game.getRogueMods().totalCount} 张兵法全部保留！（本局剩余 ${game.rogueRevivesLeft} 次）`
            : `重振后我方满体力+55%怒气，${ro.bossName} 保持当前余力！`);
        ctx.fillStyle = '#F2DCB2';
        ctx.font = `700 11.5px ${FONT_SANS}`;
        ctx.fillText(subTip, cdCx, my + 156, mw - 24);

        // 明确标注「看广告」的脉冲重振按钮
        const bW = mw - 32, bH = 68, bX = mx + 16, bY = my + 180;
        const spScale = 1 + 0.02 * pulse;
        ctx.save();
        ctx.translate(bX + bW * 0.5, bY + bH * 0.5);
        ctx.scale(spScale, spScale);
        const bgG = ctx.createLinearGradient(-bW * 0.5, -bH * 0.5, bW * 0.5, bH * 0.5);
        bgG.addColorStop(0, '#FF6828');
        bgG.addColorStop(0.5, '#DC2B1C');
        bgG.addColorStop(1, '#A41812');
        ctx.fillStyle = bgG;
        ctx.strokeStyle = '#FFF4AE';
        ctx.lineWidth = 2.6;
        ctx.shadowColor = 'rgba(255, 198, 72, 0.55)';
        ctx.shadowBlur = 16;
        this._drawRoundRect(ctx, -bW * 0.5, -bH * 0.5, bW, bH, 14);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        const wxFreeRev = game.isWxFreeAdMode();
        const itchFreeRev = game.isItchFreeMode && game.isItchFreeMode();
        ctx.fillStyle = '#FFFDF2';
        ctx.font = `900 ${en ? 16.5 : 18.5}px ${FONT_SERIF}`;
        ctx.fillText(
          en ? (itchFreeRev ? '✦ FREE BONUS · FULL HP REVIVE!' : '▶ WATCH AD · FULL HP REVIVE!') : (wxFreeRev ? '✦ 首版限免 · 满态重振破阵！' : '▶ 看广告满态重振 · 乘胜破阵！'),
          0,
          -9,
          bW - 18
        );
        ctx.fillStyle = '#FFEBA6';
        ctx.font = `700 11px ${FONT_SANS}`;
        ctx.fillText(
          en ? (itchFreeRev ? 'Free Revive · Full HP + 55% Rage + Knockback' : 'Rewarded Ad · Full HP + 55% Rage + Knockback') : (wxFreeRev ? '首版限免福利 · 恢复满体力 + 55%怒气 + 震退对手' : '激励广告 · 恢复满体力 + 55%怒气 + 震退对手'),
          0,
          14,
          bW - 18
        );
        ctx.restore();
        if (hudScale > 0) {
          this._addBtn('viral_accept_revive', (bX - stageX) / hudScale, (bY - hudTop) / hudScale, bW / hudScale, bH / hudScale, () => game.acceptViralRevive());
        }

        // 合规清晰易点的放弃重振按钮（高对比度、无误触风险）
        const dW = 196, dH = 38, dX = cdCx - dW * 0.5, dY = my + mh - 52;
        ctx.fillStyle = 'rgba(46, 36, 28, 0.94)';
        ctx.strokeStyle = 'rgba(222, 200, 168, 0.72)';
        ctx.lineWidth = 1.4;
        this._drawRoundRect(ctx, dX, dY, dW, dH, 19);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#EFE2CE';
        ctx.font = `700 13px ${FONT_SANS}`;
        ctx.fillText(en ? 'Skip Revive · Results' : '放弃重振，直接结算', cdCx, dY + dH * 0.5 + 0.5);
        if (hudScale > 0) {
          this._addBtn('viral_decline_revive', (dX - stageX) / hudScale, (dY - hudTop) / hudScale, dW / hudScale, dH / hudScale, () => game.declineViralRevive());
        }
        ctx.restore();
      }

      // 无尽肉鸽「百将演武 · 兵法三选一」（含明示激励广告的「全都要」与「刷新高阶卡」）
      if (game.phase === 'rogueDraft' && game.rogueDraft && !(game.adOverlay && game.adOverlay.active)) {
        this.buttons = [];
        const draft = game.rogueDraft;
        const cards = draft.cards || [];
        const rm = game.getRogueMods();
        const hpPctNext = Math.min(100, Math.round((game.rogueHpRatio || 0.5) * 100));
        ctx.save();
        ctx.fillStyle = 'rgba(10, 7, 12, 0.88)';
        ctx.fillRect(stageX, 0, stageW, viewH);

        const mw = Math.min(stageW - 20, 366);
        const mh = Math.min(viewH - safeTop - safeBot - 24, 590);
        const mx = stageX + (stageW - mw) * 0.5;
        const my = Math.max(safeTop + 12, (viewH - mh) * 0.5);
        const mbg = ctx.createLinearGradient(mx, my, mx, my + mh);
        mbg.addColorStop(0, '#2A1828');
        mbg.addColorStop(0.55, '#19101A');
        mbg.addColorStop(1, '#0F0A10');
        ctx.fillStyle = mbg;
        ctx.strokeStyle = draft.bossBonus ? '#FFE468' : '#E298FF';
        ctx.lineWidth = 2.4;
        this._drawRoundRect(ctx, mx, my, mw, mh, 18);
        ctx.fill();
        ctx.stroke();

        const cx = mx + mw * 0.5;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFE88E';
        ctx.font = `900 ${en ? 19 : 22}px ${FONT_SERIF}`;
        ctx.fillText(
          en
            ? (draft.bossBonus ? `★ FLOOR ${game.rogueFloor} BOSS CLEARED!` : `◆ FLOOR ${game.rogueFloor} · PICK A TACTIC`)
            : (draft.bossBonus ? `★ 第 ${game.rogueFloor} 层镇关大将已破！` : `◆ 第 ${game.rogueFloor} 层破阵 · 择一兵法`),
          cx,
          my + 28,
          mw - 20
        );
        ctx.fillStyle = '#DEC8F2';
        ctx.font = `700 11px ${FONT_SANS}`;
        ctx.fillText(
          en
            ? `Active: ${rm.totalCount} Tactics · Next HP: ${hpPctNext}% · Tap a card for Floor ${game.rogueFloor + 1}`
            : `当前已叠 ${rm.totalCount} 张兵法 · 下层体力 ${hpPctNext}% · 点击卡片直接出征第 ${game.rogueFloor + 1} 层`,
          cx,
          my + 52,
          mw - 20
        );

        // 3 张纵向宽大古代兵法卡（清晰好点、品质发光）
        const listTop = my + 72;
        const adBlockH = 128;
        const availCardH = Math.max(240, mh - 72 - adBlockH - 18);
        const cGap = 9;
        const cardH = Math.min(104, Math.floor((availCardH - cGap * 2) / 3));
        const cardW = mw - 24;
        const cardX = mx + 12;

        cards.forEach((c, idx) => {
          const cy = listTop + idx * (cardH + cGap);
          const curStack = (game.rogueCards && game.rogueCards[c.id]) || 0;
          const isLegend = c.rarity === 'legend';
          const isEpic = c.rarity === 'epic';
          const rarLabel = en
            ? (isLegend ? 'LEGENDARY' : isEpic ? 'EPIC' : 'RARE')
            : (isLegend ? '绝世金策' : isEpic ? '紫阶奇谋' : '青囊良策');
          const rarCol = isLegend ? '#FFE468' : isEpic ? '#E498FF' : '#7CE0FF';

          ctx.save();
          const cg = ctx.createLinearGradient(cardX, cy, cardX + cardW, cy + cardH);
          if (isLegend) {
            cg.addColorStop(0, 'rgba(98, 62, 16, 0.96)');
            cg.addColorStop(1, 'rgba(42, 24, 10, 0.96)');
          } else if (isEpic) {
            cg.addColorStop(0, 'rgba(68, 28, 92, 0.96)');
            cg.addColorStop(1, 'rgba(28, 14, 42, 0.96)');
          } else {
            cg.addColorStop(0, 'rgba(26, 40, 56, 0.94)');
            cg.addColorStop(1, 'rgba(14, 22, 32, 0.96)');
          }
          ctx.fillStyle = cg;
          ctx.strokeStyle = rarCol;
          ctx.lineWidth = isLegend ? 2.4 : 1.7;
          if (isLegend || isEpic) {
            ctx.shadowColor = rarCol;
            ctx.shadowBlur = isLegend ? 12 : 6;
          }
          this._drawRoundRect(ctx, cardX, cy, cardW, cardH, 12);
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;

          // 左侧国风圆章兵法印
          const scx = cardX + 34, scy = cy + cardH * 0.5;
          ctx.fillStyle = 'rgba(18, 12, 16, 0.86)';
          ctx.strokeStyle = c.color || rarCol;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(scx, scy, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = c.color || rarCol;
          ctx.font = `900 ${en ? 19 : 22}px ${FONT_SERIF}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(en ? (c.sealEn || '★') : (c.seal || '谋'), scx, scy + 1);

          // 卡名 + 品质标签 + 叠层数
          ctx.textAlign = 'left';
          ctx.fillStyle = '#FFFDF2';
          ctx.font = `900 ${en ? 15.5 : 17}px ${FONT_SERIF}`;
          ctx.fillText(en ? (c.nameEn || c.name) : c.name, cardX + 68, cy + cardH * 0.30, cardW - 154);

          const tagStr = curStack > 0 ? `${rarLabel} · Lv.${curStack}→${curStack + 1}` : rarLabel;
          ctx.fillStyle = rarCol;
          ctx.font = `800 10px ${FONT_SANS}`;
          ctx.textAlign = 'right';
          ctx.fillText(tagStr, cardX + cardW - 12, cy + cardH * 0.28);

          // 效果说明（自动换行最多2行）
          ctx.textAlign = 'left';
          ctx.fillStyle = '#EFE2CE';
          ctx.font = `600 11.5px ${FONT_SANS}`;
          const lines = this._wrapTextLines(ctx, en ? (c.descEn || c.desc) : c.desc, cardW - 84, 2);
          lines.forEach((ln, li) => {
            ctx.fillText(ln, cardX + 68, cy + cardH * 0.60 + li * 16);
          });
          ctx.restore();

          if (hudScale > 0) {
            this._addBtn(`rogue_pick_${c.id}`, (cardX - stageX) / hudScale, (cy - hudTop) / hudScale, cardW / hudScale, cardH / hudScale, () => game.pickRogueCard(c.id));
          }
        });

        // 底部两大明示「看广告」激励大键
        const adTop = my + mh - adBlockH - 6;
        const allH = 58;
        const ag = ctx.createLinearGradient(cardX, adTop, cardX + cardW, adTop + allH);
        ag.addColorStop(0, '#E8521E');
        ag.addColorStop(0.5, '#C82278');
        ag.addColorStop(1, '#781EA8');
        ctx.fillStyle = ag;
        ctx.strokeStyle = '#FFF2A0';
        ctx.lineWidth = 2.4;
        ctx.shadowColor = 'rgba(255, 190, 92, 0.45)';
        ctx.shadowBlur = 14;
        this._drawRoundRect(ctx, cardX, adTop, cardW, allH, 13);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const wxFreeRogue = game.isWxFreeAdMode();
        const itchFreeRogue = game.isItchFreeMode && game.isItchFreeMode();
        ctx.fillStyle = '#FFFDF2';
        ctx.font = `900 ${en ? 16 : 18}px ${FONT_SERIF}`;
        ctx.fillText(
          en ? (itchFreeRogue ? '★ FREE BONUS · TAKE ALL 3 TACTICS!' : '★ WATCH AD · TAKE ALL 3 TACTICS!') : (wxFreeRogue ? '✦ 首版限免「全都要！」（三张全收！）' : '★ 看广告「全都要！」（三张全收！）'),
          cx,
          adTop + 21,
          cardW - 16
        );
        ctx.fillStyle = '#FFEAA6';
        ctx.font = `700 11px ${FONT_SANS}`;
        ctx.fillText(
          en ? (itchFreeRogue ? 'Free Bonus · Claim all 3 blessings & advance!' : 'Rewarded Ad · Claim all 3 blessings & advance!') : (wxFreeRogue ? '首版限免福利 · 战力瞬间暴涨，直冲下一层！' : '激励广告 · 战力瞬间暴涨，直冲下一层！'),
          cx,
          adTop + 43,
          cardW - 16
        );
        if (hudScale > 0) {
          this._addBtn('rogue_take_all_ad', (cardX - stageX) / hudScale, (adTop - hudTop) / hudScale, cardW / hudScale, allH / hudScale, () => game.takeAllRogueCardsWithAd());
        }

        const rrY = adTop + allH + 10;
        const rrH = 44;
        const rg = ctx.createLinearGradient(cardX, rrY, cardX + cardW, rrY);
        rg.addColorStop(0, '#8A5618');
        rg.addColorStop(0.5, '#C68828');
        rg.addColorStop(1, '#8A5618');
        ctx.fillStyle = rg;
        ctx.strokeStyle = '#FFE89E';
        ctx.lineWidth = 1.8;
        this._drawRoundRect(ctx, cardX, rrY, cardW, rrH, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFDF0';
        ctx.font = `800 ${en ? 12.5 : 13.5}px ${FONT_SANS}`;
        ctx.fillText(
          en ? (itchFreeRogue ? '✦ Free Bonus · Reroll (Guaranteed Epic / Legend!)' : '▶ Watch Ad · Reroll (Guaranteed Epic / Legend!)') : (wxFreeRogue ? '✦ 首版限免刷新词条 · 保底出【紫/金神卡】！' : '▶ 看广告刷新词条 · 保底出【紫/金神卡】！'),
          cx,
          rrY + rrH * 0.5 + 0.5,
          cardW - 16
        );
        if (hudScale > 0) {
          this._addBtn('rogue_reroll_ad', (cardX - stageX) / hudScale, (rrY - hudTop) / hudScale, cardW / hudScale, rrH / hudScale, () => game.rerollRogueDraftWithAd());
        }
        ctx.restore();
      }

      // 竖屏原生大号居中暂停菜单（含独立「背景音乐」「打击音效」双开关 + 返回点将/直回首页！）
      if (game.paused) {
        this.buttons = [];
        ctx.save();
        ctx.fillStyle = 'rgba(10, 7, 5, 0.80)';
        ctx.fillRect(stageX, 0, stageW, viewH);
        const mw = Math.min(stageW - 40, 320);
        const mh = 398;
        const mx = stageX + (stageW - mw) * 0.5;
        const my = Math.max(safeTop + 32, (viewH - mh) * 0.5);
        const mbg = ctx.createLinearGradient(mx, my, mx, my + mh);
        mbg.addColorStop(0, '#2B1B12');
        mbg.addColorStop(1, '#140C08');
        ctx.fillStyle = mbg;
        ctx.strokeStyle = '#FFE68A';
        ctx.lineWidth = 2.4;
        this._drawRoundRect(ctx, mx, my, mw, mh, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFE89E';
        ctx.font = `900 26px ${FONT_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(en ? 'PAUSED' : '休战暂歇', mx + mw * 0.5, my + 38);

        // 并排独立音频双开关：🎵 音乐：开/关  &  ⚔ 音效：开/关
        const aGap = 10;
        const aW = Math.floor((mw - 44 - aGap) * 0.5);
        const aH = 42;
        const aY = my + 68;
        const audioSwitches = [
          {
            id: 'pause_bgm_toggle',
            x: mx + 22,
            on: !game.sfx.bgmMuted,
            label: en ? (game.sfx.bgmMuted ? '🎵 BGM: OFF' : '🎵 BGM: ON') : (game.sfx.bgmMuted ? '🎵 音乐：关' : '🎵 音乐：开'),
            fn: () => {
              game.sfx.toggleBgmMute();
              game.showToast(
                en ? (game.sfx.bgmMuted ? 'Background music muted' : '✓ Background music ON') : (game.sfx.bgmMuted ? '已关闭背景音乐' : '✓ 已开启国风动态背景音乐'),
                '#FFE88E',
                1.8
              );
            },
          },
          {
            id: 'pause_sfx_toggle',
            x: mx + 22 + aW + aGap,
            on: !game.sfx.sfxMuted,
            label: en ? (game.sfx.sfxMuted ? '⚔ SFX: OFF' : '⚔ SFX: ON') : (game.sfx.sfxMuted ? '⚔ 音效：关' : '⚔ 音效：开'),
            fn: () => {
              game.sfx.toggleSfxMute();
              if (!game.sfx.sfxMuted) game.sfx.click();
              game.showToast(
                en ? (game.sfx.sfxMuted ? 'Sound effects muted' : '✓ Sound effects ON') : (game.sfx.sfxMuted ? '已关闭打击音效' : '✓ 已开启招式打击音效'),
                '#88FFA8',
                1.8
              );
            },
          },
        ];
        audioSwitches.forEach((sw) => {
          ctx.fillStyle = sw.on ? 'rgba(22, 108, 72, 0.94)' : 'rgba(56, 40, 32, 0.94)';
          ctx.strokeStyle = sw.on ? '#88FFC0' : 'rgba(200, 178, 146, 0.55)';
          ctx.lineWidth = 1.6;
          this._drawRoundRect(ctx, sw.x, aY, aW, aH, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = sw.on ? '#F6FFF9' : '#CFC0A8';
          ctx.font = `800 13px ${FONT_SANS}`;
          ctx.fillText(sw.label, sw.x + aW * 0.5, aY + aH * 0.5 + 0.5);
          if (hudScale > 0) {
            this._addBtn(sw.id, (sw.x - stageX) / hudScale, (aY - hudTop) / hudScale, aW / hudScale, aH / hudScale, sw.fn);
          }
        });

        const pBtns = [
          { id: 'resume', label: en ? '▶ Resume Duel' : '▶ 继续激战', bg: '#C42E24', border: '#FFE88E', fn: () => game.setPaused(false) },
          { id: 'restart', label: en ? '↻ Restart Match' : '↻ 重开对决', bg: '#4E341C', border: '#E8BE68', fn: () => game.runWithMidgameAd(() => (game.mode === 'roguelike' ? game.startRoguelike() : game.startMatch())) },
          { id: 'quit', label: en ? '◀ Select General' : '◀ 返回点将', bg: '#843816', border: '#FFE88E', fn: () => game.openSelect() },
          { id: 'home', label: en ? '⌂ Main Menu' : '⌂ 返回首页', bg: '#5C2612', border: '#F2C872', fn: () => game.returnToTitle() },
        ];
        const bw = mw - 44, bh = 50, bx = mx + 22;
        pBtns.forEach((b, idx) => {
          const by = my + 126 + idx * 62;
          ctx.fillStyle = b.bg;
          ctx.strokeStyle = b.border;
          ctx.lineWidth = 2;
          this._drawRoundRect(ctx, bx, by, bw, bh, 12);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFF9E8';
          ctx.font = `800 17px ${FONT_SANS}`;
          ctx.fillText(b.label, bx + bw * 0.5, by + bh * 0.5 + 0.5);
          if (hudScale > 0) {
            this._addBtn(`pause_${b.id}`, (bx - stageX) / hudScale, (by - hudTop) / hudScale, bw / hudScale, bh / hudScale, b.fn);
          }
        });
        ctx.restore();
      }
    }

    // Transparent floating thumb-zone controls overlaid on full-screen portrait battle (hidden during entrance, roundEnd, reviveOffer, rogueDraft & adOverlay!)
    if (this.isPortrait && game.screen === 'battle' && game.phase === 'fighting' && !game.paused && !(game.adOverlay && game.adOverlay.active)) {
      this._renderPortraitTouchDeck(ctx, game, stageX, stageW, viewH);
    }

    if (this.pixelMode) {
      this._drawPixelScanlines(ctx, stageX, stageW, viewH);
    }
    // Subtle gilt-bronze vertical phone frame border when viewed on a wide desktop screen
    if (this.isPortrait && isWide) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 196, 86, 0.72)';
      ctx.lineWidth = 2;
      ctx.strokeRect(stageX + 1, 1, stageW - 2, viewH - 2);
      ctx.restore();
    }

    // 全局通用 3 秒模拟激励视频弹窗（锦囊/残血续命/肉鸽全都要/积分×3统一渲染！）
    this._renderViralAdOverlay(ctx, game, viewW, viewH);

    // 全局爆款顶部悬浮 Toast（换省、切换操控、复制微信群战书即时反馈！）
    this._renderViralToast(ctx, game, viewW);

    // Store transform for pointer hit-testing (keep HUD transform intact in portrait full-battle)
    if (!isPortraitFullBattle) {
      this.transform = { scale, ox, oy };
    }
  }

  _renderViralAdOverlay(ctx, game, viewW, viewH) {
    if (!game.adOverlay || !game.adOverlay.active) return;
    this.buttons = [];
    const en = isEn();
    const ao = game.adOverlay;
    const rem = Math.max(1, Math.ceil(ao.timer));
    const prog = 1 - Math.max(0, Math.min(1, ao.timer / Math.max(0.1, ao.maxTimer || 3)));
    ctx.save();
    ctx.fillStyle = 'rgba(6, 5, 4, 0.90)';
    ctx.fillRect(0, 0, viewW, viewH);

    const mw = Math.min(viewW - 32, 344);
    const mh = 224;
    const mx = (viewW - mw) * 0.5;
    const my = (viewH - mh) * 0.5;
    const g = ctx.createLinearGradient(mx, my, mx, my + mh);
    g.addColorStop(0, '#2E1E14');
    g.addColorStop(1, '#140C08');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#FFE484';
    ctx.lineWidth = 2.4;
    this._drawRoundRect(ctx, mx, my, mw, mh, 18);
    ctx.fill();
    ctx.stroke();

    const cx = viewW * 0.5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 ${en ? 17 : 19}px ${FONT_SERIF}`;
    const cleanAdTitle = (ao.title || (en ? '▶ Playing Rewarded Ad…' : '▶ 激励视频播放中…')).replace(/📺\s*/g, '▶ ');
    ctx.fillText(cleanAdTitle, cx, my + 38, mw - 24);

    // 鎏金环形 3 秒倒计时进度圈
    const rCy = my + 96;
    ctx.strokeStyle = 'rgba(255, 224, 132, 0.22)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, rCy, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#FFE478';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, rCy, 26, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
    ctx.stroke();
    ctx.fillStyle = '#FFFDF0';
    ctx.font = `900 22px ${FONT_SANS}`;
    ctx.fillText(`${rem}s`, cx, rCy + 1);

    ctx.fillStyle = '#F2DCB2';
    ctx.font = `700 12.5px ${FONT_SANS}`;
    ctx.fillText(ao.sub || (en ? 'Reward unlocks right after!' : '倒计时结束立即发放奖励！'), cx, my + 150, mw - 28);

    ctx.fillStyle = '#9E8E78';
    ctx.font = `500 11px ${FONT_SANS}`;
    ctx.fillText(
      en ? '(Web preview simulation · Uses native ad SDK on portals)' : '（当前为实验版 3 秒模拟 · 上线微信自动接入原生激励视频）',
      cx,
      my + 188,
      mw - 24
    );
    ctx.restore();
  }

  _renderViralToast(ctx, game, viewW) {
    if (!game.viralToast || game.viralToast.timer <= 0) return;
    if (game.phase === 'rogueDraft' || game.rogueDraftOpen) return;
    const vt = game.viralToast;
    if (game.screen === 'result' && /Blessing|今日天命/.test(vt.text || '')) return;
    const alpha = Math.min(1, vt.timer / 0.35, (vt.maxTimer - vt.timer + 0.12) / 0.18);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = `800 13px ${FONT_SANS}`;
    const maxTw = Math.min(viewW - 24, 366);
    const tw = Math.min(maxTw, ctx.measureText(vt.text).width + 34);
    const th = 36;
    const tx = (viewW - tw) * 0.5;
    const baseTop = Math.max((this.safe && this.safe.top) || 0, 10);
    const ty = game.screen === 'lobby' ? baseTop + 6 : (game.screen === 'battle' ? baseTop + 148 : baseTop + 46);
    ctx.fillStyle = 'rgba(18, 12, 8, 0.96)';
    ctx.strokeStyle = vt.color || '#FFE88E';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(0,0,0,0.72)';
    ctx.shadowBlur = 14;
    this._drawRoundRect(ctx, tx, ty, tw, th, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = vt.color || '#FFE88E';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(vt.text, tx + tw * 0.5, ty + th * 0.5 + 0.5, tw - 20);
    ctx.restore();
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
    if (this.pixelMode) {
      const rawR = Array.isArray(r) ? r[0] : (r || 0);
      const c = rawR <= 1 ? 0 : Math.max(2, Math.min(Math.round(rawR * 0.62), Math.floor(Math.min(Math.abs(w), Math.abs(h)) * 0.34), 10));
      ctx.beginPath();
      ctx.moveTo(x + c, y);
      ctx.lineTo(x + w - c, y);
      ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h - c);
      ctx.lineTo(x + w - c, y + h);
      ctx.lineTo(x + c, y + h);
      ctx.lineTo(x, y + h - c);
      ctx.lineTo(x, y + c);
      ctx.closePath();
      return;
    }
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
    let ch = String(char || '');
    if (isEn() && /[\u4e00-\u9fff]/.test(ch)) {
      const m = { 决: 'GO', 合: 'R', 胜: 'W', 破: 'KO', 绝: 'KO', 战: 'VS', 尊: 'S', 韬: '★', 惜: '—', 武: '⚔', 兵: '⚔', 封: '🔒', 骁: 'A', 勇: 'B', 神: 'SS', 霸: 'S+' };
      ch = m[ch] || '★';
    }
    const isAscii = /^[\x00-\x7F]+$/.test(ch);
    const fScale = isAscii ? (ch.length >= 3 ? 0.36 : ch.length === 2 ? 0.46 : 0.62) : 0.62;
    ctx.save();
    ctx.fillStyle = color;
    this._drawRoundRect(ctx, cx - size * 0.5, cy - size * 0.5, size, size, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.45)';
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, cx - size * 0.43, cy - size * 0.43, size * 0.86, size * 0.86, 4);
    ctx.stroke();
    ctx.fillStyle = '#F7EFE0';
    ctx.font = `900 ${Math.round(size * fScale)}px ${isAscii ? FONT_SANS : FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, cx, cy + 1, size * 0.80);
    ctx.restore();
  }

  // 全游戏统一的高对比、易识别、大热区国风鎏金「◀ 返回」按钮
  _drawBackButton(ctx, id, x, y, w, h, label, onClick, fontSize = 15) {
    ctx.save();
    const bg = ctx.createLinearGradient(x, y, x, y + h);
    bg.addColorStop(0, '#A8541F');
    bg.addColorStop(0.55, '#7A3214');
    bg.addColorStop(1, '#4C1B0B');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#FFE88E';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(255, 206, 98, 0.36)';
    ctx.shadowBlur = 10;
    this._drawRoundRect(ctx, x, y, w, h, Math.min(11, h * 0.28));
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 内圈细金边增加国风牌匾质感
    ctx.strokeStyle = 'rgba(255, 240, 190, 0.38)';
    ctx.lineWidth = 1;
    this._drawRoundRect(ctx, x + 2.5, y + 2.5, w - 5, h - 5, Math.max(4, Math.min(9, h * 0.22)));
    ctx.stroke();

    ctx.fillStyle = '#FFF9E6';
    ctx.font = `900 ${fontSize}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 4;
    ctx.fillText(label || (isEn() ? '◀ Back' : '◀ 返回'), x + w * 0.5, y + h * 0.5 + 0.5);
    ctx.restore();

    // 点击热区四周额外扩展 5px，手机拇指盲点也必中！
    this._addBtn(id, x - 5, y - 5, w + 10, h + 10, onClick);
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
    const landTitle = t('titleMain');
    ctx.fillText(landTitle, 640, 186);

    // Cinnabar stamp next to title
    ctx.shadowBlur = 0;
    const landW = ctx.measureText(landTitle).width;
    if (!isEn()) this._drawSeal(ctx, 640 + landW * 0.5 + 36, 152, 46, '武');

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
    if (game.isOnlineFeatureVisible()) {
      drawDeskEdgePill('mode_online', 162, 36, 114, `🌐 ${t('modeOnline')}`, () => game.openLobby());
    }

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

    // Bottom info strip + 标准亮蓝 CADPA 12+ 适龄标记与完整 48 字《健康游戏忠告》
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(232, 220, 196, 0.8)';
    ctx.font = `500 15px ${FONT_SANS}`;
    const rec = game.stats.matches > 0
      ? (isEn() ? `Record: ${game.stats.wins}W / ${game.stats.matches}M   ·   ` : `累计战绩：${game.stats.wins} 胜 / ${game.stats.matches} 战   ·   `)
      : '';
    ctx.fillText(`${rec}${t('footerTag')}`, 640, 650);

    if (!isEn()) {
      this._drawCadpaBadge(ctx, 220, 666, 40, 44);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F2EAD8';
      ctx.font = `600 13px ${FONT_SANS}`;
      ctx.fillText('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', 270, 678);
      ctx.fillText('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', 270, 698);
    }
    ctx.restore();
    this._addBtn('open_compliance_modal_land', 210, 662, 860, 52, () => {
      game.complianceModalOpen = true;
      game.sfx.click();
    });
  }

  // 严格符合中国音数协（CADPA）团体标准的高对比亮蓝 12+ 适龄提示方标
  _drawCadpaBadge(ctx, x, y, w, h) {
    const r = Math.max(4, Math.min(8, Math.round(w * 0.16)));
    ctx.save();
    const rrPath = (px, py, pw, ph, rad) => {
      ctx.beginPath();
      ctx.moveTo(px + rad, py);
      ctx.arcTo(px + pw, py, px + pw, py + ph, rad);
      ctx.arcTo(px + pw, py + ph, px, py + ph, rad);
      ctx.arcTo(px, py + ph, px, py, rad);
      ctx.arcTo(px, py, px + pw, py, rad);
      ctx.closePath();
    };
    // 亮蓝国标实心底（#0084D4）+ 醒目纯白外描边
    ctx.fillStyle = '#0084D4';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    rrPath(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();

    // 底部纯白 CADPA 标识条
    const footH = Math.max(8, Math.round(h * 0.24));
    ctx.save();
    rrPath(x + 1, y + 1, w - 2, h - 2, Math.max(2, r - 1));
    ctx.clip();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h - footH, w, footH);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.max(6.8, Number((w * 0.19).toFixed(1)))}px ${FONT_SANS}`;
    ctx.fillText('适龄提示', x + w * 0.5, y + h * 0.18, w - 4);

    ctx.font = `900 ${Math.max(12, Math.round(w * 0.40))}px ${FONT_SANS}`;
    ctx.fillText(COMPLIANCE_INFO.ageTag, x + w * 0.5, y + h * 0.51, w - 4);

    ctx.fillStyle = '#0072BC';
    ctx.font = `900 ${Math.max(6.5, Number((w * 0.19).toFixed(1)))}px ${FONT_SANS}`;
    ctx.fillText('CADPA', x + w * 0.5, y + h - footH * 0.5 + 0.5, w - 4);
    ctx.restore();
  }

  _renderTitlePortrait(ctx, game, W = 420, H = 824) {
    const en = isEn();
    const activeWeather = game.weather || getStageDefaultWeather(game.stage);
    const board = game.getViralBoard();
    const myProv = board.myProv;
    const provLabel = (p) => (en ? (p.en || p.name) : p.name);
    const pulse = 0.5 + 0.5 * Math.sin(game.globalTime * 3.6);
    const hideCnHeader = game.isCrazyGames || game.isOverseas;

    // 1. 全屏玄金底 + 完整高透露出「关公战秦琼」双雄激战主视觉（60%+ 黄金画幅零黑框遮挡！）
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#140F0C');
    bg.addColorStop(0.55, '#120D0A');
    bg.addColorStop(1, '#0A0705');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const titleArt = getTitleArtImage();
    if (titleArt) {
      const iw = titleArt.naturalWidth || titleArt.width || 540;
      const ih = titleArt.naturalHeight || titleArt.height || 720;
      const scaleW = Math.max((W * 1.04) / iw, (H * 0.70) / ih);
      const dw = Math.round(iw * scaleW);
      const dh = Math.round(ih * scaleW);
      const dx = Math.round((W - dw) * 0.5);
      const dy = Math.round(H * 0.03);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(titleArt, dx, dy, dw, dh);

      // 仅在顶部标题区与底部按钮区做街机深靛玄金暗角，把中间整片画幅完整留给关公战秦琼像素主图
      const topFade = ctx.createLinearGradient(0, 0, 0, Math.round(H * 0.22));
      topFade.addColorStop(0, 'rgba(8, 7, 16, 0.86)');
      topFade.addColorStop(0.60, 'rgba(8, 7, 16, 0.32)');
      topFade.addColorStop(1, 'rgba(8, 7, 16, 0)');
      ctx.fillStyle = topFade;
      ctx.fillRect(0, 0, W, Math.round(H * 0.22));

      const botFade = ctx.createLinearGradient(0, Math.round(H * 0.52), 0, H);
      botFade.addColorStop(0, 'rgba(8, 7, 16, 0)');
      botFade.addColorStop(0.36, 'rgba(10, 8, 18, 0.78)');
      botFade.addColorStop(0.72, 'rgba(8, 6, 14, 0.95)');
      botFade.addColorStop(1, 'rgba(6, 5, 11, 0.99)');
      ctx.fillStyle = botFade;
      ctx.fillRect(0, Math.round(H * 0.52), W, H - Math.round(H * 0.52));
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

    // 街机像素飞溅火星方块粒子
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const px = Math.round(((i * 67 + game.globalTime * (13 + (i % 4) * 4)) % (W + 40)) - 20);
      const py = Math.round((i * 53 + Math.sin(game.globalTime * 1.4 + i) * 18 + game.globalTime * 8) % (H * 0.62));
      const sz = i % 3 === 0 ? 3 : 2;
      ctx.globalAlpha = 0.34 + 0.34 * Math.sin(game.globalTime * 3.0 + i);
      ctx.fillStyle = i % 3 === 0 ? '#FFF078' : '#FF7B2E';
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.restore();

    // 2. 顶部极简双角标：左上「⚑ 战区排名」街机切角铭牌，右上「🎵 静音 + ⚙ 设置」街机切角方钮
    const topY = 12;
    const provBadgeTxt = en ? `⚑ ${provLabel(myProv)} #${myProv.rank} ▸` : `⚑ ${myProv.name} · 第${myProv.rank}名 ▸`;
    ctx.save();
    ctx.font = `800 11px ${FONT_SANS}`;
    const provW = Math.min(168, Math.max(108, Math.round(ctx.measureText(provBadgeTxt).width + 24)));
    ctx.fillStyle = 'rgba(14, 12, 24, 0.78)';
    ctx.strokeStyle = '#F2C55C';
    ctx.lineWidth = 1.4;
    this._drawRoundRect(ctx, 14, topY, provW, 28, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF0B8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(provBadgeTxt, 14 + provW * 0.5, topY + 14.5, provW - 14);
    ctx.restore();
    this._addBtn('open_province_modal', 14, topY, provW, 28, () => {
      game.provinceModalOpen = true;
      game.sfx.click();
    });

    if (game.douyinSidebarReady && !hideCnHeader) {
      const sbX = 14 + provW + 6, sbW = 78;
      ctx.save();
      ctx.fillStyle = 'rgba(42, 18, 52, 0.84)';
      ctx.strokeStyle = game.douyinSidebarClaimedToday ? 'rgba(164,178,194,0.5)' : '#48F2EE';
      ctx.lineWidth = 1.3;
      this._drawRoundRect(ctx, sbX, topY, sbW, 28, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF8FC';
      ctx.font = `800 10px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(game.douyinSidebarClaimedToday ? '✓ 侧边已领' : '🎁 侧边+15', sbX + sbW * 0.5, topY + 14.5);
      ctx.restore();
      this._addBtn('douyin_sidebar_gift', sbX, topY, sbW, 28, () => game.triggerDouyinSidebarGift());
    }

    const drawTopCircleBtn = (id, cx, cy, icon, fn) => {
      ctx.save();
      ctx.fillStyle = 'rgba(14, 12, 24, 0.78)';
      ctx.strokeStyle = '#F2C55C';
      ctx.lineWidth = 1.4;
      this._drawRoundRect(ctx, cx - 14, cy - 14, 28, 28, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF4D4';
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, cx, cy + 0.5);
      ctx.restore();
      this._addBtn(id, cx - 17, cy - 17, 34, 34, fn);
    };

    const audioMode = game.sfx.getAudioMode();
    const audioIcon = audioMode === 'muted' ? '🔇' : (audioMode === 'sfxOnly' ? '⚔' : '🎵');
    drawTopCircleBtn('mute_title', W - 14 - 14 - 36, topY + 14, audioIcon, () => {
      const m = game.sfx.cycleAudioMode();
      const tip = en
        ? (m === 'all' ? '🎵 Music + Sound Effects ON' : (m === 'sfxOnly' ? '⚔ SFX Only (Music OFF)' : '🔇 All Audio Muted'))
        : (m === 'all' ? '🎵 已开启国风背景音乐 + 打击音效' : (m === 'sfxOnly' ? '⚔ 已关闭背景音乐（保留打击音效）' : '🔇 已切换为全部静音'));
      game.showToast(tip, '#FFE88E', 1.9);
    });
    drawTopCircleBtn('open_settings_modal', W - 14 - 14, topY + 14, '⚙', () => {
      game.settingsModalOpen = true;
      game.sfx.click();
    });

    // 3. 90年代街机立柜铬金双层立体大标题《一指格斗》+ 32-BIT ARCADE 眉标
    const titleY = Math.max(76, Math.round(H * 0.098));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'miter';

    // 顶部复古街机厅台头微标
    ctx.font = `900 9.5px ${FONT_SANS}`;
    ctx.strokeStyle = '#07050E';
    ctx.lineWidth = 3;
    const arcadeHeader = en ? '★ 1P  vs  CPU  ·  32-BIT ARCADE ★' : '★ 32-BIT 经典街机格斗 · 1P START ★';
    ctx.strokeText(arcadeHeader, W * 0.5, titleY - 30, W - 48);
    ctx.fillStyle = '#6CF6FF';
    ctx.fillText(arcadeHeader, W * 0.5, titleY - 30, W - 48);

    const titleStr = t('titleMain');
    ctx.font = `900 ${en ? 32 : 44}px ${FONT_SERIF}`;
    // 街机硬黑立体块状下投影 + 重黑外轮廓
    ctx.fillStyle = '#06040C';
    ctx.fillText(titleStr, W * 0.5 + 4, titleY + 4, W - 44);
    ctx.strokeStyle = '#090612';
    ctx.lineWidth = 7;
    ctx.strokeText(titleStr, W * 0.5, titleY, W - 44);

    // CPS2 / KOF 标志性白金 -> 烈阳黄 -> 炽赤橙三段铬金属渐变
    const titleGrad = ctx.createLinearGradient(0, titleY - 24, 0, titleY + 22);
    titleGrad.addColorStop(0, '#FFFFFF');
    titleGrad.addColorStop(0.38, '#FFE842');
    titleGrad.addColorStop(0.75, '#FF9418');
    titleGrad.addColorStop(1, '#D93814');
    ctx.fillStyle = titleGrad;
    ctx.fillText(titleStr, W * 0.5, titleY, W - 44);

    ctx.lineWidth = 3.6;
    ctx.font = `800 ${en ? 10.5 : 11.5}px ${FONT_SANS}`;
    const subTag = en ? 'ONE-TAP COMBOS  ·  PARRY  ·  18 DYNASTY GENERALS' : '一指连招  ·  弹反破阵  ·  十八位历史名将';
    ctx.strokeText(subTag, W * 0.5, titleY + 30, W - 36);
    ctx.fillStyle = '#FFF0A6';
    ctx.fillText(subTag, W * 0.5, titleY + 30, W - 36);
    ctx.restore();

    // 4. 右侧边缘轻量悬浮双挂件：🎁签到 + ⚡天命（街机切角金属徽章）
    const canSign = game.canClaimDailyLogin();
    const dMod = game.getDailyModifierInfo();
    const drawSideFloatBadge = (id, cx, cy, badgeChar, labelTxt, accentCol, hasDot, fn) => {
      ctx.save();
      ctx.fillStyle = 'rgba(14, 11, 22, 0.82)';
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, cx - 20, cy - 22, 40, 48, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 232, 132, 0.14)';
      this._drawRoundRect(ctx, cx - 12, cy - 17, 24, 22, 6);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFBEA';
      ctx.font = `900 ${en ? 10.5 : 13}px ${en ? FONT_SANS : FONT_SERIF}`;
      ctx.fillText(badgeChar, cx, cy - 5.5);

      ctx.fillStyle = accentCol;
      ctx.font = `800 9.5px ${FONT_SANS}`;
      ctx.fillText(labelTxt, cx, cy + 16);

      if (hasDot) {
        ctx.fillStyle = '#FF3020';
        ctx.strokeStyle = '#FFF8D8';
        ctx.lineWidth = 1.2;
        ctx.fillRect(cx + 10, cy - 22, 9, 9);
        ctx.strokeRect(cx + 10, cy - 22, 9, 9);
      }
      ctx.restore();
      this._addBtn(id, cx - 23, cy - 25, 46, 54, fn);
    };

    const floatX = W - 30;
    const floatY1 = titleY + 78;
    drawSideFloatBadge(
      'open_daily_login_modal',
      floatX,
      floatY1,
      canSign ? (en ? '🎁' : '礼') : '✓',
      en ? 'Gift' : (canSign ? '签到' : '已签'),
      canSign ? '#FFE448' : '#7EE8AD',
      canSign,
      () => {
        game.dailyLoginModalOpen = true;
        game.sfx.click();
      }
    );
    drawSideFloatBadge(
      'open_daily_mod_modal',
      floatX,
      floatY1 + 58,
      en ? (dMod.sealEn || 'BUF') : (dMod.seal || '命'),
      en ? 'Buff' : '天命',
      dMod.color || '#FFE084',
      false,
      () => {
        game.dailyModModalOpen = true;
        game.sfx.click();
      }
    );

    // 5. 黄金拇指区（方案 A 唯一绝对视觉焦点）：上主「立即开战·自由单挑 (1P START)」 + 下副「每日破阵·连续三关」
    const dockY = (game.isCrazyGames || en) ? (H - 88) : (H - 101);
    const dockH = 52;
    const subBtnH = 52;
    const subBtnY = dockY - 10 - subBtnH;
    const mainBtnH = 66;
    const mainBtnY = subBtnY - 10 - mainBtnH;
    const btnX = 22;
    const btnW = W - 44;

    // 5A. 第一超大街机主控开战键：⚔ 立即开战 · 自由单挑
    const scalePulse = 1 + 0.014 * Math.sin(game.globalTime * 4.6);
    const startBlink = Math.sin(game.globalTime * 7.5) > -0.2;
    ctx.save();
    ctx.translate(btnX + btnW * 0.5, mainBtnY + mainBtnH * 0.5);
    ctx.scale(scalePulse, scalePulse);

    // 街机按键硬黑+深赤 3D 机械底座厚度
    ctx.fillStyle = '#07050C';
    this._drawRoundRect(ctx, -btnW * 0.5 - 2, -mainBtnH * 0.5 + 4, btnW + 4, mainBtnH + 2, 14);
    ctx.fill();
    ctx.fillStyle = '#580B08';
    this._drawRoundRect(ctx, -btnW * 0.5, -mainBtnH * 0.5 + 4, btnW, mainBtnH, 14);
    ctx.fill();

    const pGrad = ctx.createLinearGradient(0, -mainBtnH * 0.5, 0, mainBtnH * 0.5);
    pGrad.addColorStop(0, '#FF7A1E');
    pGrad.addColorStop(0.45, '#E62B19');
    pGrad.addColorStop(1, '#8E0E0A');
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = startBlink ? '#FFFFA8' : '#FFD448';
    ctx.lineWidth = 2.8;
    this._drawRoundRect(ctx, -btnW * 0.5, -mainBtnH * 0.5, btnW, mainBtnH, 14);
    ctx.fill();
    ctx.stroke();

    // 顶部像素高光切边条 + 内层街机细金框
    ctx.strokeStyle = 'rgba(255, 250, 210, 0.42)';
    ctx.lineWidth = 1.2;
    this._drawRoundRect(ctx, -btnW * 0.5 + 4, -mainBtnH * 0.5 + 4, btnW - 8, mainBtnH - 8, 10);
    ctx.stroke();

    // 街机扫描流光
    const sweep = ((game.globalTime * 0.65) % 1.5) - 0.25;
    if (sweep >= 0 && sweep <= 1) {
      ctx.save();
      this._drawRoundRect(ctx, -btnW * 0.5, -mainBtnH * 0.5, btnW, mainBtnH, 14);
      ctx.clip();
      const sx = -btnW * 0.5 + sweep * btnW;
      const sg = ctx.createLinearGradient(sx - 36, 0, sx + 36, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,252,200,0.34)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx - 36, -mainBtnH * 0.5, 72, mainBtnH);
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#08050E';
    ctx.font = `900 ${en ? 20 : 22}px ${FONT_SERIF}`;
    ctx.fillText(en ? '⚔ PLAY NOW · FREE DUEL' : '⚔ 立即开战 · 自由单挑', 2, -7, btnW - 24);
    ctx.fillStyle = '#FFFFF2';
    ctx.fillText(en ? '⚔ PLAY NOW · FREE DUEL' : '⚔ 立即开战 · 自由单挑', 0, -9, btnW - 24);

    ctx.fillStyle = startBlink ? '#FFF27A' : '#FFD884';
    ctx.font = `800 ${en ? 10.6 : 11.2}px ${FONT_SANS}`;
    ctx.fillText(
      en ? '▶ 1P START · Best of 3 · Double Random' : '▶ 1P START · 3局2胜 · 默认双随机随时可改',
      0,
      15,
      btnW - 24
    );
    ctx.restore();
    this._addBtn('mode_free_duel', btnX, mainBtnY, btnW, mainBtnH, () => {
      if (game.sfx && typeof game.sfx.arcadeStart === 'function') game.sfx.arcadeStart();
      game.openFreeDuel();
    });

    // 5B. 第二核心按钮：🔥 每日破阵 · 连续三关（每日限通一次，点击弹出清爽准备卷轴）
    const allCleared = game.isViralAllClearedToday();
    const clearedCnt = (game.viralFirstClearedToday || []).filter(Boolean).length;
    const nextFl = game.getNextUnclearViralFloor() || 3;
    ctx.save();
    const sg2 = ctx.createLinearGradient(btnX, subBtnY, btnX + btnW, subBtnY + subBtnH);
    if (allCleared) {
      sg2.addColorStop(0, 'rgba(18, 56, 40, 0.92)');
      sg2.addColorStop(1, 'rgba(12, 34, 26, 0.94)');
    } else {
      sg2.addColorStop(0, 'rgba(64, 34, 16, 0.92)');
      sg2.addColorStop(1, 'rgba(34, 18, 10, 0.94)');
    }
    ctx.fillStyle = sg2;
    ctx.strokeStyle = allCleared ? 'rgba(126, 236, 174, 0.72)' : '#F4C464';
    ctx.lineWidth = 1.7;
    this._drawRoundRect(ctx, btnX, subBtnY, btnW, subBtnH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (allCleared) {
      ctx.fillStyle = '#9CFFBE';
      ctx.font = `900 ${en ? 14 : 15.5}px ${FONT_SERIF}`;
      ctx.fillText(
        en ? '✓ DAILY 3 STAGES CLEARED TODAY' : '✓ 今日三关已破 · 明日零点刷新',
        btnX + btnW * 0.5,
        subBtnY + 18,
        btnW - 28
      );
      ctx.fillStyle = '#CDEED8';
      ctx.font = `600 10px ${FONT_SANS}`;
      ctx.fillText(
        en ? 'Once Daily · Tap to view record & 3-day skin progress ▸' : '每日限通一次 · 点此查看战果与限定皮进度 ▸',
        btnX + btnW * 0.5,
        subBtnY + 37,
        btnW - 28
      );
    } else {
      ctx.fillStyle = '#FFF4D4';
      ctx.font = `900 ${en ? 14.5 : 16}px ${FONT_SERIF}`;
      ctx.fillText(
        en ? `🔥 DAILY GAUNTLET · FOR ${provLabel(myProv).toUpperCase()}` : `🔥 每日破阵 · 为【${myProv.name}】冲榜`,
        btnX + btnW * 0.5,
        subBtnY + 18,
        btnW - 36
      );
      ctx.fillStyle = '#F2CA7E';
      ctx.font = `700 10.2px ${FONT_SANS}`;
      ctx.fillText(
        en
          ? `Stage ${nextFl}/3 (${clearedCnt}/3 Done) · Once Daily · Win Exclusive Skin ▸`
          : `第 ${nextFl}/3 关（今日限通一次）· 全通赢战区高分与限定皮 ▸`,
        btnX + btnW * 0.5,
        subBtnY + 37,
        btnW - 26
      );

      // 右上角轻巧红点提示今日尚未破阵
      ctx.fillStyle = '#FF3824';
      ctx.strokeStyle = '#FFF8D8';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(btnX + btnW - 10, subBtnY + 6, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    this._addBtn('open_daily_rush_modal', btnX, subBtnY, btnW, subBtnH, () => game.openDailyRushModal());

    // 6. 底部极简扁平 4 图标导航坞（单一轻透磨砂条，彻底告别 4 个彩色发光杂框）
    const dockX = 16;
    const dockW = W - 32;
    ctx.save();
    ctx.fillStyle = 'rgba(18, 13, 10, 0.72)';
    ctx.strokeStyle = 'rgba(216, 180, 112, 0.28)';
    ctx.lineWidth = 1;
    this._drawRoundRect(ctx, dockX, dockY, dockW, dockH, 14);
    ctx.fill();
    ctx.stroke();

    const sp = game.getTotalSkinProgress();
    const canOnline = game.isOnlineFeatureVisible() && !hideCnHeader;
    const dockItems = [
      {
        id: 'mode_roguelike_start',
        icon: en ? '★' : '韬',
        col: '#FF9AB2',
        label: en ? 'Roguelike' : '无尽肉鸽',
        fn: () => game.startRoguelike(),
      },
      {
        id: 'mode_gauntlet_viral',
        icon: en ? '▲' : '巅',
        col: '#DFAAFF',
        label: en ? '6-Tower' : '绝境爬塔',
        fn: () => {
          if (game.isGauntletClearedToday()) {
            game.showToast(
              en ? '6-Floor Tower cleared today! Resets at midnight.' : '绝境爬塔今日已通关，明日 0 点刷新！',
              '#E49EFF',
              2.4
            );
          } else {
            game.setMode('gauntlet');
            game.openSelect();
          }
        },
      },
      {
        id: 'mode_online',
        icon: en ? '⚔' : '友',
        col: '#84F0C6',
        label: canOnline ? (en ? 'Friends' : '好友对战') : (en ? '2P Local' : '同屏双人'),
        fn: () => {
          if (canOnline) {
            game.friendModalOpen = true;
            game.sfx.click();
          } else {
            game.setMode('pvp');
            game.openSelect();
          }
        },
      },
      {
        id: 'open_skins_title',
        icon: en ? '◈' : '阁',
        col: '#F6CE76',
        label: en ? `Armory ${sp.unlocked}` : '名将宝阁',
        fn: () => game.openSkins(game.p1Id),
      },
    ];

    const cellW = dockW / dockItems.length;
    dockItems.forEach((it, idx) => {
      const cx = dockX + cellW * (idx + 0.5);
      if (idx > 0) {
        ctx.strokeStyle = 'rgba(216, 180, 112, 0.16)';
        ctx.beginPath();
        ctx.moveTo(dockX + cellW * idx, dockY + 11);
        ctx.lineTo(dockX + cellW * idx, dockY + dockH - 11);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 240, 200, 0.08)';
      ctx.strokeStyle = it.col;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, dockY + 17, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFF8E8';
      ctx.font = `900 ${en ? 10.5 : 11.5}px ${FONT_SERIF}`;
      ctx.fillText(it.icon, cx, dockY + 17.5);

      ctx.fillStyle = '#EADAC0';
      ctx.font = `700 ${en ? 10 : 10.8}px ${FONT_SANS}`;
      ctx.fillText(it.label, cx, dockY + 40, cellW - 8);
      this._addBtn(it.id, dockX + cellW * idx, dockY, cellW, dockH, it.fn);
    });
    ctx.restore();

    // 7. 最底栏：海外版极简键位提示；国内版严格展示 CADPA 12+ 亮蓝方标 + 法定完整 48 字《健康游戏忠告》
    if (game.isCrazyGames || en) {
      const compY = H - 27;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(220, 204, 174, 0.68)';
      ctx.font = `600 9px ${FONT_SANS}`;
      ctx.fillText('A/D Move · W Jump · S Parry/Dodge · J/Space Slash · K/L Skills · O Ult · P Pause', W * 0.5, compY + 10, W - 32);
      ctx.restore();
    } else {
      const compY = H - 43;
      ctx.save();
      // 轻透深底衬条，保证 12+ 亮蓝方标与 48 字忠告清晰锐利、不被背景图干扰
      ctx.fillStyle = 'rgba(8, 7, 14, 0.88)';
      ctx.fillRect(0, compY - 3, W, 46);
      const ageX = 14, ageY = compY + 1, ageW = 34, ageH = 36;
      this._drawCadpaBadge(ctx, ageX, ageY, ageW, ageH);

      const tx = ageX + ageW + 8;
      const maxTw = W - tx - 12;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F2EAD6';
      ctx.font = `600 10.2px ${FONT_SANS}`;
      ctx.fillText('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', tx, compY + 11.5, maxTw);
      ctx.fillText('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', tx, compY + 27.5, maxTw);
      ctx.restore();
      this._addBtn('open_compliance_modal', 8, compY - 3, W - 16, 44, () => {
        game.complianceModalOpen = true;
        game.sfx.click();
      });
    }

    // 8. 全国 31 战区演武榜选择弹窗（点击左上徽章按需展开）
    if (game.provinceModalOpen) {
      this.buttons = [];
      ctx.save();
      ctx.fillStyle = 'rgba(8, 6, 4, 0.84)';
      ctx.fillRect(0, 0, W, H);

      const mx = 14, my = 54, mw = W - 28, mh = H - 108;
      const mg = ctx.createLinearGradient(mx, my, mx, my + mh);
      mg.addColorStop(0, '#2B1B12');
      mg.addColorStop(1, '#140C08');
      ctx.fillStyle = mg;
      ctx.strokeStyle = '#FFE484';
      ctx.lineWidth = 2.4;
      this._drawRoundRect(ctx, mx, my, mw, mh, 18);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFE89E';
      ctx.font = `900 ${en ? 19 : 22}px ${FONT_SERIF}`;
      ctx.fillText(en ? '⚑ Choose Your Region · 31 Regions' : '⚑ 选择家乡战区 · 全国31省区', W * 0.5, my + 30);
      ctx.fillStyle = '#D8C29C';
      ctx.font = `600 11px ${FONT_SANS}`;
      ctx.fillText(
        en ? 'Every win earns honor points for your chosen region' : '单机演武估算榜 · 每赢 1 场为所选战区累计荣誉分',
        W * 0.5,
        my + 54,
        mw - 24
      );

      const cols = 5;
      const gGap = 6;
      const gx0 = mx + 12;
      const gy0 = my + 74;
      const cellW2 = Math.floor((mw - 24 - gGap * (cols - 1)) / cols);
      const cellH = Math.min(64, Math.floor((mh - 148 - gGap * 6) / 7));

      board.list.forEach((p, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = gx0 + col * (cellW2 + gGap);
        const cy = gy0 + row * (cellH + gGap);
        const isMe = p.id === game.viralProvinceId;
        const pName = provLabel(p);
        ctx.save();
        ctx.fillStyle = isMe ? 'rgba(186, 46, 26, 0.94)' : 'rgba(26, 18, 13, 0.90)';
        ctx.strokeStyle = isMe ? '#FFF09E' : 'rgba(216, 178, 102, 0.42)';
        ctx.lineWidth = isMe ? 2 : 1;
        this._drawRoundRect(ctx, cx, cy, cellW2, cellH, 9);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isMe ? '#FFFDF0' : '#F4E4C4';
        ctx.font = `900 ${en ? 10 : (p.name.length >= 3 ? 12 : 14)}px ${en ? FONT_SANS : FONT_SERIF}`;
        ctx.fillText(pName, cx + cellW2 * 0.5, cy + cellH * 0.36, cellW2 - 6);
        ctx.fillStyle = isMe ? '#FFE888' : '#C8AE78';
        ctx.font = `700 9px ${FONT_SANS}`;
        ctx.fillText(
          en ? `#${p.rank} · ${(p.score / 1000).toFixed(1)}k` : `#${p.rank} · ${(p.score / 10000).toFixed(1)}万`,
          cx + cellW2 * 0.5,
          cy + cellH * 0.72,
          cellW2 - 6
        );
        ctx.restore();
        this._addBtn(`pick_prov_${p.id}`, cx, cy, cellW2, cellH, () => game.setProvince(p.id));
      });

      const clW = mw - 64, clH = 44, clX = mx + 32, clY = my + mh - 56;
      this._drawBackButton(ctx, 'close_prov_modal', clX, clY, clW, clH, en ? '✕ Close' : '✕ 确认关闭', () => {
        game.provinceModalOpen = false;
        game.sfx.click();
      }, 15);
      ctx.restore();
    }

    // 9. 清爽「今日破阵 · 连续三关」准备卷轴弹窗 & 设置/好友对战轻量弹窗 & 签到/天命/合规弹窗
    if (game.dailyRushModalOpen) {
      this._renderDailyRushModal(ctx, game, W, H);
    }
    if (game.settingsModalOpen) {
      this._renderSettingsModal(ctx, game, W, H);
    }
    if (game.friendModalOpen) {
      this._renderFriendBattleModal(ctx, game, W, H);
    }
    if (game.dailyLoginModalOpen) {
      this._renderDailyLoginModal(ctx, game, W, H);
    }
    if (game.dailyModModalOpen) {
      this._renderDailyModModal(ctx, game, W, H);
    }
    if (game.complianceModalOpen) {
      this._renderComplianceModal(ctx, game, W, H);
    }
  }

  // 清爽「今日破阵 · 连续三关」准备卷轴弹窗（每日限通一次，无杂乱套娃）
  _renderDailyRushModal(ctx, game, W, H) {
    this.buttons = [];
    const en = isEn();
    const board = game.getViralBoard();
    const myProv = board.myProv;
    const provName = en ? (myProv.en || myProv.name) : myProv.name;
    const allCleared = game.isViralAllClearedToday();
    const nextFl = game.getNextUnclearViralFloor();
    const curGeneral = GENERAL_MAP[game.p1Id] || GENERALS[0];
    const heroRank = game.getHeroRank(game.p1Id);
    const dMod = game.getDailyModifierInfo();
    const fullDays = game.viralFullClearDays || 0;
    const cycleProg = fullDays % 3;
    const needDays = 3 - cycleProg;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 5, 4, 0.84)';
    ctx.fillRect(0, 0, W, H);

    const mw = Math.min(392, W - 28);
    const mh = 396;
    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    const mg = ctx.createLinearGradient(mx, my, mx, my + mh);
    mg.addColorStop(0, '#2F1A11');
    mg.addColorStop(1, '#140B08');
    ctx.fillStyle = mg;
    ctx.strokeStyle = '#FFE484';
    ctx.lineWidth = 2.2;
    this._drawRoundRect(ctx, mx, my, mw, mh, 18);
    ctx.fill();
    ctx.stroke();

    // 右上关闭 ✕
    const closeCx = mx + mw - 24, closeCy = my + 24;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.strokeStyle = 'rgba(255, 232, 168, 0.50)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(closeCx, closeCy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF4D4';
    ctx.font = `900 13px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✕', closeCx, closeCy + 0.5);
    this._addBtn('close_daily_rush_x', closeCx - 18, closeCy - 18, 36, 36, () => {
      game.dailyRushModalOpen = false;
      game.sfx.click();
    });

    // 标题 + 每日限通一次说明
    ctx.fillStyle = '#FFE88A';
    ctx.font = `900 ${en ? 19 : 21}px ${FONT_SERIF}`;
    ctx.fillText(en ? '🔥 Daily 3-Stage Gauntlet' : '🔥 每日破阵 · 连续三关', mx + mw * 0.5, my + 28, mw - 64);
    ctx.fillStyle = '#DFC8A0';
    ctx.font = `600 10.8px ${FONT_SANS}`;
    ctx.fillText(
      en
        ? `Once Daily · Fight for ${provName} (#${myProv.rank}) & Exclusive Skins`
        : `每日限通一次 · 为【${provName}】(第${myProv.rank}名)冲榜赢限定外观`,
      mx + mw * 0.5,
      my + 52,
      mw - 28
    );

    // 连续 3 关清爽卡片（✓已破 / ⚔当前挑战 / 🔒待破）
    const stY = my + 72;
    const stGap = 8;
    const stW = Math.floor((mw - 28 - stGap * 2) / 3);
    const stH = 92;
    VIRAL_STAGES_PROFILE.forEach((st, idx) => {
      const sx = mx + 14 + idx * (stW + stGap);
      const cleared = game.isViralStageClearedToday(st.floor);
      const isNext = !allCleared && nextFl === st.floor;
      ctx.save();
      ctx.fillStyle = cleared
        ? 'rgba(20, 56, 36, 0.88)'
        : (isNext ? 'rgba(164, 42, 22, 0.90)' : 'rgba(20, 14, 11, 0.82)');
      ctx.strokeStyle = cleared ? '#7EE8A8' : (isNext ? '#FFE884' : 'rgba(200, 168, 108, 0.30)');
      ctx.lineWidth = isNext ? 2.2 : 1.3;
      this._drawRoundRect(ctx, sx, stY, stW, stH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isNext ? '#FFFDF0' : (cleared ? '#C8FBE0' : '#B8A68C');
      ctx.font = `900 13px ${FONT_SERIF}`;
      ctx.fillText(en ? st.tagEn : st.tag, sx + stW * 0.5, stY + 20);

      ctx.fillStyle = isNext ? '#FFE478' : st.accent;
      ctx.font = `800 10px ${FONT_SANS}`;
      ctx.fillText(en ? st.clearRateEn : st.clearRate, sx + stW * 0.5, stY + 41, stW - 8);

      const rewTxt = en
        ? (st.floor === 2 ? `+${st.rewardPts} Pts + Skin` : `+${st.rewardPts} Pts`)
        : (st.floor === 2 ? `+${st.rewardPts}分 + 限定皮` : `+${st.rewardPts} 战区分`);
      ctx.fillStyle = '#EAD8B4';
      ctx.font = `700 9.5px ${FONT_SANS}`;
      ctx.fillText(rewTxt, sx + stW * 0.5, stY + 59, stW - 8);

      const statusTxt = cleared
        ? (en ? '✓ CLEARED' : '✓ 今日已破')
        : (isNext ? (en ? '⚔ CURRENT' : '⚔ 当前挑战') : (en ? '🔒 LOCKED' : '🔒 待破前关'));
      ctx.fillStyle = cleared ? '#88FFB4' : (isNext ? '#FFF2A6' : 'rgba(196, 176, 146, 0.65)');
      ctx.font = `800 9.2px ${FONT_SANS}`;
      ctx.fillText(statusTxt, sx + stW * 0.5, stY + 78, stW - 8);
      ctx.restore();
    });

    // 出战名将与换将行
    const row1Y = stY + stH + 14;
    const row1H = 54;
    ctx.fillStyle = 'rgba(18, 12, 9, 0.78)';
    ctx.strokeStyle = 'rgba(226, 186, 104, 0.34)';
    ctx.lineWidth = 1.1;
    this._drawRoundRect(ctx, mx + 14, row1Y, mw - 28, row1H, 12);
    ctx.fill();
    ctx.stroke();

    drawGeneralPortrait(ctx, curGeneral, mx + 40, row1Y + row1H * 0.5, 17, 1, false);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFF5DD';
    ctx.font = `900 14px ${FONT_SERIF}`;
    ctx.fillText(
      en ? `${generalDisplayName(curGeneral)}` : `${curGeneral.name}`,
      mx + 66,
      row1Y + 19,
      150
    );
    ctx.fillStyle = heroRank.color;
    ctx.font = `700 10px ${FONT_SANS}`;
    ctx.fillText(
      en ? `Rank: ${heroRank.fullTitleEn}` : `官爵：${heroRank.fullTitle}`,
      mx + 66,
      row1Y + 37,
      160
    );

    if (!allCleared) {
      const swW = 72, swH = 28, swX = mx + mw - 14 - swW - 10, swY = row1Y + (row1H - swH) * 0.5;
      ctx.fillStyle = 'rgba(92, 56, 26, 0.94)';
      ctx.strokeStyle = '#E8BE68';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, swX, swY, swW, swH, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFEAA4';
      ctx.font = `800 11px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText(en ? 'Swap ▸' : '换将 ▸', swX + swW * 0.5, swY + swH * 0.5 + 0.5);
      this._addBtn('quick_pick_hero', swX - 4, swY - 4, swW + 8, swH + 8, () => {
        game._returnToDailyRushModal = true;
        game.dailyRushModalOpen = false;
        game.mode = 'viral';
        game.openSelect();
      });
    }

    // 今日天命与累计 3 天全通送皮一行摘要
    const infoY = row1Y + row1H + 10;
    const infoH = 36;
    ctx.fillStyle = 'rgba(255, 228, 142, 0.08)';
    this._drawRoundRect(ctx, mx + 14, infoY, mw - 28, infoH, 9);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFE6A4';
    ctx.font = `700 10.2px ${FONT_SANS}`;
    const summaryTxt = en
      ? `⚡ Buff: ${dMod.nameEn}  ·  🎁 3-Day Clear Skin: ${cycleProg}/3 (${needDays}d left)`
      : `⚡今日天命：${dMod.name}  ·  🎁累计全通 ${cycleProg}/3 天送限定皮（差${needDays}天）`;
    ctx.fillText(summaryTxt, mx + mw * 0.5, infoY + infoH * 0.5 + 0.5, mw - 38);

    // 底部主战按钮
    const goY = my + mh - 68;
    const goH = 54;
    const goX = mx + 14;
    const goW = mw - 28;
    const gg = ctx.createLinearGradient(goX, goY, goX + goW, goY + goH);
    if (allCleared) {
      gg.addColorStop(0, '#1B8258');
      gg.addColorStop(1, '#105038');
    } else {
      gg.addColorStop(0, '#FF5E24');
      gg.addColorStop(1, '#B41E14');
    }
    ctx.fillStyle = gg;
    ctx.strokeStyle = allCleared ? '#98FFC4' : '#FFF2A6';
    ctx.lineWidth = 2.0;
    this._drawRoundRect(ctx, goX, goY, goW, goH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFDF4';
    ctx.font = `900 ${en ? 16 : 18}px ${FONT_SERIF}`;
    if (allCleared) {
      ctx.fillText(
        en ? '⚔ ALL 3 CLEARED · PLAY FREE DUEL ▸' : '⚔ 今日已圆满破阵 · 去自由单挑 ▸',
        goX + goW * 0.5,
        goY + goH * 0.5 + 0.5,
        goW - 20
      );
      this._addBtn('viral_to_free_duel_modal', goX, goY, goW, goH, () => {
        game.dailyRushModalOpen = false;
        game.openFreeDuel();
      });
    } else {
      ctx.fillText(
        en ? `⚔ START STAGE ${nextFl} OF 3 ▶` : `⚔ 开始破阵 · 第 ${nextFl} 关 ▶`,
        goX + goW * 0.5,
        goY + goH * 0.5 + 0.5,
        goW - 20
      );
      this._addBtn('viral_quick_start', goX, goY, goW, goH, () => game.startViralRush(nextFl));
    }
    ctx.restore();
  }

  // 右上角紧凑「⚙ 游戏设置」弹窗（收纳操控模式切换、音效、语言及适龄隐私入口）
  _renderSettingsModal(ctx, game, W, H) {
    this.buttons = [];
    const en = isEn();
    const isOneCtrl = game.controlScheme === 'onehand';
    const hideLang = game.isCrazyGames || game.isOverseas || isWeChat || isDouyin;
    const rows = 2 + (hideLang ? 0 : 1) + (game.isCrazyGames || game.isOverseas ? 0 : 1);
    const mw = Math.min(346, W - 36);
    const mh = 116 + rows * 54;
    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 5, 4, 0.82)';
    ctx.fillRect(0, 0, W, H);

    const mg = ctx.createLinearGradient(mx, my, mx, my + mh);
    mg.addColorStop(0, '#2B1B12');
    mg.addColorStop(1, '#140C08');
    ctx.fillStyle = mg;
    ctx.strokeStyle = '#FFE484';
    ctx.lineWidth = 2.0;
    this._drawRoundRect(ctx, mx, my, mw, mh, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE894';
    ctx.font = `900 ${en ? 18 : 20}px ${FONT_SERIF}`;
    ctx.fillText(en ? '⚙ Settings' : '⚙ 游戏设置', mx + mw * 0.5, my + 28);

    const drawSetBtn = (id, ry, label, valTxt, fn) => {
      const bx = mx + 16, bw = mw - 32, bh = 44;
      ctx.fillStyle = 'rgba(24, 16, 12, 0.90)';
      ctx.strokeStyle = 'rgba(232, 192, 112, 0.45)';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, bx, ry, bw, bh, 11);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#F5E6CA';
      ctx.font = `700 12.5px ${FONT_SANS}`;
      ctx.fillText(label, bx + 14, ry + bh * 0.5 + 0.5);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFE484';
      ctx.font = `800 12.5px ${FONT_SANS}`;
      ctx.fillText(valTxt, bx + bw - 14, ry + bh * 0.5 + 0.5);
      this._addBtn(id, bx, ry, bw, bh, fn);
    };

    let curY = my + 54;
    drawSetBtn(
      'toggle_ctrl_title',
      curY,
      en ? 'Control Mode' : '战斗操作模式',
      en ? (isOneCtrl ? '⚡ One-Tap Combo ↻' : '🎮 Classic Arcade ↻') : (isOneCtrl ? '⚡ 一指连招 ↻' : '🎮 经典手搓 ↻'),
      () => game.toggleControlScheme()
    );
    curY += 54;

    const audioMode = game.sfx.getAudioMode();
    const audioVal = en
      ? (audioMode === 'muted' ? '🔇 Muted ↻' : (audioMode === 'sfxOnly' ? '⚔ SFX Only ↻' : '🎵 Music + SFX ↻'))
      : (audioMode === 'muted' ? '🔇 全部静音 ↻' : (audioMode === 'sfxOnly' ? '⚔ 仅打击音效 ↻' : '🎵 音乐 + 音效 ↻'));
    drawSetBtn('mute_settings', curY, en ? 'Audio' : '音乐与音效', audioVal, () => {
      game.sfx.cycleAudioMode();
      game.sfx.click();
    });
    curY += 54;

    if (!hideLang) {
      drawSetBtn('lang_toggle', curY, en ? 'Language' : '界面语言', en ? 'English ↻' : '简体中文 ↻', () => {
        toggleLang();
        game.sfx.click();
      });
      curY += 54;
    }

    if (!game.isCrazyGames && !game.isOverseas) {
      drawSetBtn('settings_open_compliance', curY, '适龄提示与隐私客服', '12+ 详情 / 清档 ▸', () => {
        game.settingsModalOpen = false;
        game.complianceModalOpen = true;
        game.sfx.click();
      });
      curY += 54;
    }

    this._drawBackButton(ctx, 'close_settings_modal', mx + 36, my + mh - 52, mw - 72, 38, en ? '✕ Close' : '✕ 关闭', () => {
      game.settingsModalOpen = false;
      game.sfx.click();
    }, 13.5);
    ctx.restore();
  }

  // 底部「好友对战」清爽二选一弹窗（微信/抖音联机约战 BO3 或 同屏双人切磋）
  _renderFriendBattleModal(ctx, game, W, H) {
    this.buttons = [];
    const en = isEn();
    const mw = Math.min(352, W - 36);
    const mh = 252;
    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 5, 4, 0.82)';
    ctx.fillRect(0, 0, W, H);

    const mg = ctx.createLinearGradient(mx, my, mx, my + mh);
    mg.addColorStop(0, '#1B2D26');
    mg.addColorStop(1, '#0F1614');
    ctx.fillStyle = mg;
    ctx.strokeStyle = '#84F0C6';
    ctx.lineWidth = 2.0;
    this._drawRoundRect(ctx, mx, my, mw, mh, 16);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#B8FFE0';
    ctx.font = `900 ${en ? 18 : 20}px ${FONT_SERIF}`;
    ctx.fillText(en ? '⚔ Duel with Friends' : '⚔ 好友切磋对战', mx + mw * 0.5, my + 28);

    // 选项 1：微信/抖音链接远程约战 BO3
    const b1X = mx + 16, b1Y = my + 56, bW = mw - 32, bH = 58;
    const g1 = ctx.createLinearGradient(b1X, b1Y, b1X + bW, b1Y + bH);
    g1.addColorStop(0, '#167A52');
    g1.addColorStop(1, '#0F4E3C');
    ctx.fillStyle = g1;
    ctx.strokeStyle = '#98FFD0';
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, b1X, b1Y, bW, bH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF6';
    ctx.font = `900 15px ${FONT_SERIF}`;
    ctx.fillText(en ? '⚔ Online Room · Best of 3 ▶' : '⚔ 邀请微信/抖音好友 · 3局2胜 ▶', b1X + bW * 0.5, b1Y + 21, bW - 20);
    ctx.fillStyle = '#C4F8DF';
    ctx.font = `600 10.2px ${FONT_SANS}`;
    ctx.fillText(en ? 'Share room code or invite link for live BO3' : '发链接或房号即可跨手机实时联机对决', b1X + bW * 0.5, b1Y + 42, bW - 20);
    this._addBtn('friend_online_bo3', b1X, b1Y, bW, bH, () => {
      game.friendModalOpen = false;
      game.openLobby(false);
    });

    // 选项 2：同屏双人对战
    const b2Y = b1Y + bH + 12;
    ctx.fillStyle = 'rgba(26, 20, 16, 0.92)';
    ctx.strokeStyle = 'rgba(232, 194, 114, 0.55)';
    ctx.lineWidth = 1.4;
    this._drawRoundRect(ctx, b1X, b2Y, bW, bH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF2D6';
    ctx.font = `900 15px ${FONT_SERIF}`;
    ctx.fillText(en ? '⚔ 2P Local Same-Screen ▶' : '⚔ 同屏双人切磋 ▶', b1X + bW * 0.5, b2Y + 21, bW - 20);
    ctx.fillStyle = '#D8C29C';
    ctx.font = `600 10.2px ${FONT_SANS}`;
    ctx.fillText(en ? 'Two players on one device / keyboard' : '同一台设备左右分控面对面过招', b1X + bW * 0.5, b2Y + 42, bW - 20);
    this._addBtn('mode_pvp', b1X, b2Y, bW, bH, () => {
      game.friendModalOpen = false;
      game.setMode('pvp');
      game.openSelect();
    });

    this._drawBackButton(ctx, 'close_friend_modal', mx + 42, my + mh - 50, mw - 84, 36, en ? '✕ Close' : '✕ 关闭', () => {
      game.friendModalOpen = false;
      game.sfx.click();
    }, 13);
    ctx.restore();
  }

  // 每日登录「7 日连签阶梯大礼」弹窗（6+1 礼盒 + 连签开局怒气阶梯 + 免费领/看广告×2 双键）
  _renderDailyLoginModal(ctx, game, W, H) {
    this.buttons = [];
    const en = isEn();
    const pulse = 0.5 + 0.5 * Math.sin(game.globalTime * 4.2);
    const canSign = game.canClaimDailyLogin();
    const cycleDay = game.getLoginCycleDayIndex(); // 1..7
    const effStreak = game.getEffectiveLoginStreak();
    const todayRew = game.getTodayLoginReward();
    const nextRew = game.getNextLoginReward();

    ctx.save();
    ctx.fillStyle = 'rgba(7, 5, 4, 0.86)';
    ctx.fillRect(0, 0, W, H);

    const mw = Math.min(396, W - 24);
    const mh = Math.min(528, H - 52);
    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    const mg = ctx.createLinearGradient(mx, my, mx, my + mh);
    mg.addColorStop(0, '#321B12');
    mg.addColorStop(0.55, '#1D100B');
    mg.addColorStop(1, '#120A07');
    ctx.fillStyle = mg;
    ctx.strokeStyle = '#FFE484';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(255, 192, 68, 0.35)';
    ctx.shadowBlur = 18;
    this._drawRoundRect(ctx, mx, my, mw, mh, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 右上角关闭按钮
    const closeR = 15, closeCx = mx + mw - 24, closeCy = my + 24;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.strokeStyle = 'rgba(255, 232, 168, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(closeCx, closeCy, closeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF4D4';
    ctx.font = `900 14px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✕', closeCx, closeCy + 0.5);
    this._addBtn('close_login_modal_x', closeCx - 18, closeCy - 18, 36, 36, () => {
      game.dailyLoginModalOpen = false;
      game.sfx.click();
    });

    // 标题与副标题
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE888';
    ctx.font = `900 ${en ? 19 : 21}px ${FONT_SERIF}`;
    ctx.fillText(en ? '🎁 7-Day Daily Rewards' : '🎁 每日登录 · 7日连签大礼', mx + mw * 0.5, my + 28);
    ctx.fillStyle = '#E8D0A4';
    ctx.font = `700 11px ${FONT_SANS}`;
    const subStr = en
      ? (canSign
        ? `Day ${cycleDay} Ready to Claim · Streak: ${effStreak}d`
        : `Day ${cycleDay} Claimed · Streak: ${Math.max(1, effStreak)}d`)
      : (canSign
        ? `今日可领第 ${cycleDay} 天豪礼 · 已连续签到 ${effStreak} 天`
        : `今日第 ${cycleDay} 天豪礼已领 · 当前连签 ${Math.max(1, effStreak)} 天`);
    ctx.fillText(subStr, mx + mw * 0.5, my + 50, mw - 36);

    // 连签开局怒气祝福 3 档阶梯条
    const sy = my + 64;
    const sh = 48;
    const sx = mx + 12;
    const sw = mw - 24;
    ctx.fillStyle = 'rgba(14, 9, 7, 0.72)';
    ctx.strokeStyle = 'rgba(255, 206, 108, 0.42)';
    ctx.lineWidth = 1.2;
    this._drawRoundRect(ctx, sx, sy, sw, sh, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFE6A0';
    ctx.font = `800 10px ${FONT_SANS}`;
    ctx.fillText(
      en ? '🔥 Streak Fury Bonus (Active in Daily & Roguelite):' : '🔥 连签战气祝福（每日破阵 & 肉鸽开局自动生效）：',
      sx + 10,
      sy + 13,
      sw - 20
    );

    const tiers = en
      ? [
        { days: 2, label: '2d', perk: '+15% Fury' },
        { days: 4, label: '4d', perk: '+25% Fury' },
        { days: 6, label: '6d+', perk: '+35% Fury' },
      ]
      : [
        { days: 2, label: '连签2天', perk: '开局+15%怒' },
        { days: 4, label: '连签4天', perk: '开局+25%怒' },
        { days: 6, label: '连签6天+', perk: '开局+35%怒' },
      ];
    const tGap = 6;
    const tW = Math.floor((sw - 20 - tGap * 2) / 3);
    tiers.forEach((tr, i) => {
      const tx = sx + 10 + i * (tW + tGap);
      const ty = sy + 23;
      const th = 20;
      const active = effStreak >= tr.days;
      ctx.fillStyle = active ? 'rgba(208, 86, 22, 0.94)' : 'rgba(34, 24, 18, 0.90)';
      ctx.strokeStyle = active ? '#FFF09E' : 'rgba(190, 158, 104, 0.35)';
      ctx.lineWidth = active ? 1.5 : 1;
      this._drawRoundRect(ctx, tx, ty, tW, th, 10);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#FFFDF2' : '#B8A488';
      ctx.font = `800 9.5px ${FONT_SANS}`;
      ctx.fillText(`${active ? '✓' : ''}${tr.label}·${tr.perk}`, tx + tW * 0.5, ty + th * 0.5 + 0.5, tW - 6);
    });

    // 第 1~6 天 3×2 礼盒网格
    const gGap = 8;
    const gx0 = mx + 12;
    const gy0 = sy + sh + 10;
    const cellW = Math.floor((mw - 24 - gGap * 2) / 3);
    const cellH = Math.max(82, Math.min(96, Math.floor((mh - 266) / 2)));

    const claimedBeforeToday = canSign ? (cycleDay - 1) : cycleDay;
    for (let i = 0; i < 6; i++) {
      const rew = VIRAL_LOGIN_REWARDS[i];
      const col = i % 3;
      const row = Math.floor(i / 3);
      const cx = gx0 + col * (cellW + gGap);
      const cy = gy0 + row * (cellH + gGap);
      const isClaimed = rew.day <= claimedBeforeToday;
      const isToday = rew.day === cycleDay && canSign;

      ctx.save();
      const cg = ctx.createLinearGradient(cx, cy, cx, cy + cellH);
      if (isToday) {
        cg.addColorStop(0, 'rgba(156, 54, 18, 0.96)');
        cg.addColorStop(1, 'rgba(72, 24, 12, 0.96)');
      } else if (isClaimed) {
        cg.addColorStop(0, 'rgba(24, 58, 38, 0.90)');
        cg.addColorStop(1, 'rgba(14, 30, 22, 0.92)');
      } else if (rew.major) {
        cg.addColorStop(0, 'rgba(66, 36, 18, 0.92)');
        cg.addColorStop(1, 'rgba(32, 18, 12, 0.94)');
      } else {
        cg.addColorStop(0, 'rgba(34, 22, 16, 0.90)');
        cg.addColorStop(1, 'rgba(18, 12, 9, 0.94)');
      }
      ctx.fillStyle = cg;
      ctx.strokeStyle = isToday ? '#FFF08A' : isClaimed ? '#6AE69C' : (rew.major ? rew.accent : 'rgba(208, 174, 110, 0.40)');
      ctx.lineWidth = isToday ? (2.2 + pulse * 0.7) : (rew.major ? 1.6 : 1.1);
      if (isToday) {
        ctx.shadowColor = 'rgba(255, 214, 78, 0.55)';
        ctx.shadowBlur = 12;
      }
      this._drawRoundRect(ctx, cx, cy, cellW, cellH, 11);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 顶部天数条
      ctx.fillStyle = isToday ? 'rgba(255, 226, 102, 0.24)' : 'rgba(255, 255, 255, 0.06)';
      this._drawRoundRect(ctx, cx + 4, cy + 4, cellW - 8, 18, 7);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isToday ? '#FFF4B2' : (isClaimed ? '#92FFB8' : '#E2CCA2');
      ctx.font = `900 10px ${FONT_SANS}`;
      const dayTxt = en
        ? (isClaimed ? `Day ${rew.day} ✓` : (isToday ? `Day ${rew.day} · NOW` : `Day ${rew.day}`))
        : (isClaimed ? `第${rew.day}天 ✓` : (isToday ? `第${rew.day}天 · 可领` : `第 ${rew.day} 天`));
      ctx.fillText(dayTxt, cx + cellW * 0.5, cy + 13.5, cellW - 10);

      // 图标与奖励文字
      ctx.font = `700 22px ${FONT_SANS}`;
      ctx.fillText(rew.icon || '🎁', cx + cellW * 0.5, cy + cellH * 0.46);
      ctx.fillStyle = isToday ? '#FFFDF2' : (rew.major ? rew.accent : '#F6E8CC');
      ctx.font = `900 ${en ? 10.5 : 11.5}px ${FONT_SANS}`;
      ctx.fillText(en ? (rew.titleEn || rew.title) : rew.title, cx + cellW * 0.5, cy + cellH - 25, cellW - 10);
      ctx.fillStyle = isClaimed ? '#88E6AA' : '#C8B492';
      ctx.font = `600 9px ${FONT_SANS}`;
      ctx.fillText(
        isClaimed ? (en ? 'Claimed' : '已领取') : (en ? (rew.subEn || rew.sub) : rew.sub),
        cx + cellW * 0.5,
        cy + cellH - 10,
        cellW - 8
      );
      ctx.restore();
    }

    // 第 7 天史诗双皮肤终极横卡
    const d7 = VIRAL_LOGIN_REWARDS[6];
    const d7Y = gy0 + cellH * 2 + gGap * 2;
    const d7H = 74;
    const d7Claimed = d7.day <= claimedBeforeToday;
    const d7Today = d7.day === cycleDay && canSign;
    ctx.save();
    const d7G = ctx.createLinearGradient(gx0, d7Y, gx0 + mw - 24, d7Y + d7H);
    d7G.addColorStop(0, d7Today ? 'rgba(156, 38, 152, 0.96)' : 'rgba(84, 28, 96, 0.94)');
    d7G.addColorStop(0.55, d7Today ? 'rgba(186, 86, 22, 0.96)' : 'rgba(110, 48, 22, 0.94)');
    d7G.addColorStop(1, 'rgba(44, 18, 20, 0.96)');
    ctx.fillStyle = d7G;
    ctx.strokeStyle = d7Today ? '#FFF49E' : (d7Claimed ? '#74F0A8' : '#F4BEFF');
    ctx.lineWidth = d7Today ? 2.6 : 1.8;
    if (d7Today) {
      ctx.shadowColor = 'rgba(255, 206, 92, 0.65)';
      ctx.shadowBlur = 14;
    }
    this._drawRoundRect(ctx, gx0, d7Y, mw - 24, d7H, 12);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 30px ${FONT_SANS}`;
    ctx.fillText('🎁', gx0 + 36, d7Y + d7H * 0.52);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFE888';
    ctx.font = `900 ${en ? 13 : 14}px ${FONT_SERIF}`;
    ctx.fillText(en ? `Day 7 · ${d7.titleEn || d7.title}` : `第 7 天 · ${d7.title}`, gx0 + 68, d7Y + 25, mw - 170);
    ctx.fillStyle = '#FFF4DC';
    ctx.font = `700 10.5px ${FONT_SANS}`;
    ctx.fillText(en ? (d7.subEn || d7.sub) : d7.sub, gx0 + 68, d7Y + 49, mw - 104);

    // 右上角徽标
    ctx.fillStyle = d7Claimed ? '#249A5A' : '#E63822';
    this._drawRoundRect(ctx, gx0 + mw - 24 - 66, d7Y + 6, 58, 17, 8.5);
    ctx.fill();
    ctx.fillStyle = '#FFFDF0';
    ctx.font = `900 9.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      en ? (d7Claimed ? '✓ DONE' : (d7Today ? 'CLAIM' : 'GRAND')) : (d7Claimed ? '✓ 已领' : (d7Today ? '今日可领' : '终极大礼')),
      gx0 + mw - 24 - 37,
      d7Y + 15
    );
    ctx.restore();

    // 底部温馨提示条
    const tipY = d7Y + d7H + 10;
    const tipH = 34;
    ctx.fillStyle = canSign ? 'rgba(255, 224, 130, 0.10)' : 'rgba(46, 152, 86, 0.22)';
    ctx.strokeStyle = canSign ? 'rgba(255, 214, 114, 0.36)' : 'rgba(116, 240, 168, 0.55)';
    ctx.lineWidth = 1.1;
    this._drawRoundRect(ctx, gx0, tipY, mw - 24, tipH, 9);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = canSign ? '#FFE8A8' : '#A4FFC6';
    ctx.font = `700 10.5px ${FONT_SANS}`;
    const tipLine = en
      ? (canSign
        ? '💡 Infinite 7-day cycle · Free permanent skins on Days 3, 5 & 7'
        : `✓ Day ${cycleDay} claimed! Tomorrow unlocks [${nextRew.titleEn || nextRew.title}]`)
      : (canSign
        ? '💡 7日循环领不完 · 第3/5/7天永久送外观（与爬塔终极甲不冲突）'
        : `✓ 今日第 ${cycleDay} 天豪礼已领！明日 0 点解锁【${nextRew.title}】`);
    ctx.fillText(tipLine, mx + mw * 0.5, tipY + tipH * 0.5 + 0.5, mw - 38);

    // 底部操作按钮区
    const btnY = my + mh - 68;
    const btnH = 54;
    if (canSign) {
      const bGap = 10;
      const freeW = Math.floor((mw - 24 - bGap) * 0.42);
      const adW = (mw - 24 - bGap) - freeW;
      const adX = gx0 + freeW + bGap;

      // 左键：免费直接领取
      const fg = ctx.createLinearGradient(gx0, btnY, gx0, btnY + btnH);
      fg.addColorStop(0, '#5E4224');
      fg.addColorStop(1, '#342212');
      ctx.fillStyle = fg;
      ctx.strokeStyle = '#E8BE68';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, gx0, btnY, freeW, btnH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF4D4';
      ctx.font = `900 ${en ? 13.5 : 14}px ${FONT_SERIF}`;
      ctx.fillText(en ? '✓ Claim Free' : '✓ 免费领取', gx0 + freeW * 0.5, btnY + 21);
      ctx.fillStyle = '#DFC698';
      ctx.font = `600 10px ${FONT_SANS}`;
      ctx.fillText(en ? `Day ${todayRew.day} Reward` : `第${todayRew.day}天常规礼`, gx0 + freeW * 0.5, btnY + 39);
      this._addBtn('claim_login_free', gx0, btnY, freeW, btnH, () => game.claimDailyLogin(false));

      // 右键：看激励广告奖励 ×2
      const ag = ctx.createLinearGradient(adX, btnY, adX + adW, btnY + btnH);
      ag.addColorStop(0, '#FF681E');
      ag.addColorStop(0.55, '#D42A1C');
      ag.addColorStop(1, '#9E1812');
      ctx.fillStyle = ag;
      ctx.strokeStyle = '#FFF2A6';
      ctx.lineWidth = 2.2;
      ctx.shadowColor = `rgba(255, 198, 68, ${(0.35 + pulse * 0.35).toFixed(2)})`;
      ctx.shadowBlur = 14;
      this._drawRoundRect(ctx, adX, btnY, adW, btnH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#FFFDF2';
      ctx.font = `900 ${en ? 13.5 : 15}px ${FONT_SERIF}`;
      const itchFreeLogin = game.isItchFreeMode && game.isItchFreeMode();
      const adBtnLbl = en
        ? (itchFreeLogin ? '✦ Free Bonus · 2x Gift' : '▶ Watch Ad · 2x Bonus')
        : (game.isWxFreeAdMode() ? '✦ 首版限免 · 奖励 ×2' : '▶ 看广告 · 奖励 ×2');
      ctx.fillText(adBtnLbl, adX + adW * 0.5, btnY + 20, adW - 10);
      ctx.fillStyle = '#FFEAA4';
      ctx.font = `700 10px ${FONT_SANS}`;
      ctx.fillText(
        en ? `Pts +${todayRew.pts * 2} · XP +${todayRew.exp * 2}` : `积分+${todayRew.pts * 2} · 历练+${todayRew.exp * 2}`,
        adX + adW * 0.5,
        btnY + 39,
        adW - 10
      );
      this._addBtn('claim_login_ad', adX, btnY, adW, btnH, () => game.claimDailyLogin(true));
    } else {
      this._drawBackButton(ctx, 'close_login_modal_done', gx0, btnY + 4, mw - 24, 46, en ? '✓ Claimed · Back to Battle' : '✓ 今日已领 · 返回首页出战', () => {
        game.dailyLoginModalOpen = false;
        game.sfx.click();
      }, 15);
    }
    ctx.restore();
  }

  // 「今日天命详解 & 每日激励说明」轻弹窗
  _renderDailyModModal(ctx, game, W, H) {
    this.buttons = [];
    const en = isEn();
    const dMod = game.getDailyModifierInfo();
    const modName = en ? (dMod.nameEn || dMod.name) : dMod.name;
    const modRule = en ? (dMod.shortRuleEn || dMod.shortRule) : dMod.shortRule;
    const modDesc = en ? (dMod.descEn || dMod.desc) : dMod.desc;
    const modTip = en ? (dMod.tipEn || dMod.tip) : dMod.tip;
    const modSeal = en ? (dMod.sealEn || 'FATE') : (dMod.seal || '命');
    const fullDays = game.viralFullClearDays || 0;
    const cycleProg = fullDays % 3;
    const needDays = 3 - cycleProg;
    const activeFloor = Math.max(1, Math.min(3, game.viralFloor || 1));

    ctx.save();
    ctx.fillStyle = 'rgba(7, 5, 4, 0.86)';
    ctx.fillRect(0, 0, W, H);

    const mw = Math.min(392, W - 28);
    const mh = Math.min(470, H - 86);
    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    const mg = ctx.createLinearGradient(mx, my, mx, my + mh);
    mg.addColorStop(0, '#321B12');
    mg.addColorStop(1, '#140C08');
    ctx.fillStyle = mg;
    ctx.strokeStyle = dMod.color || '#FFE484';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = dMod.color || '#FFE484';
    ctx.shadowBlur = 16;
    this._drawRoundRect(ctx, mx, my, mw, mh, 18);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 顶部天命大篆印圆章
    const scx = mx + mw * 0.5;
    const scy = my + 48;
    ctx.fillStyle = 'rgba(18, 10, 8, 0.94)';
    ctx.strokeStyle = dMod.color || '#FFE478';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(scx, scy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = dMod.color || '#FFE478';
    ctx.font = `900 ${en ? 13 : 26}px ${en ? FONT_SANS : FONT_SERIF}`;
    ctx.fillText(modSeal, scx, scy + 1, 46);

    ctx.fillStyle = '#FFF8DC';
    ctx.font = `900 ${en ? 19 : 22}px ${FONT_SERIF}`;
    ctx.fillText(en ? `⚡ Daily Blessing · ${modName}` : `⚡ 今日天命 · ${modName}`, scx, my + 92, mw - 28);

    // 绿底安心徽标：仅对我方生效
    const badgeW = en ? 276 : 244, badgeH = 22, badgeX = scx - badgeW * 0.5, badgeY = my + 112;
    ctx.fillStyle = 'rgba(22, 118, 70, 0.90)';
    ctx.strokeStyle = '#8CFFBA';
    ctx.lineWidth = 1.2;
    this._drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F2FFF6';
    ctx.font = `800 10.5px ${FONT_SANS}`;
    ctx.fillText(
      en ? '✓ Player-Only Blessing · Never Buffs Bosses' : '✓ 我方专属祝福生效 · 绝不反向强化 Boss',
      scx,
      badgeY + 11.5,
      badgeW - 12
    );

    // 核心效果框
    const bx = mx + 14, bw = mw - 28, by = my + 144, bh = 124;
    ctx.fillStyle = 'rgba(14, 9, 7, 0.78)';
    ctx.strokeStyle = 'rgba(255, 214, 118, 0.45)';
    ctx.lineWidth = 1.3;
    this._drawRoundRect(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = dMod.color || '#FFE878';
    ctx.font = `900 ${en ? 13.5 : 15}px ${FONT_SANS}`;
    ctx.fillText(en ? `[ ${modRule} ]` : `【${modRule}】`, scx, by + 22, bw - 20);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFF2D6';
    ctx.font = `600 11.5px ${FONT_SANS}`;
    const descLines = this._wrapTextLines(ctx, modDesc, bw - 24, 3);
    descLines.forEach((ln, idx) => {
      ctx.fillText(ln, bx + 12, by + 46 + idx * 17);
    });

    ctx.fillStyle = '#98F4B8';
    ctx.font = `700 11px ${FONT_SANS}`;
    const tipLines = this._wrapTextLines(ctx, en ? (/^Tip:/i.test(modTip) ? `💡 ${modTip}` : `💡 Tip: ${modTip}`) : `💡 破关建议：${modTip}`, bw - 24, 2);
    tipLines.forEach((ln, idx) => {
      ctx.fillText(ln, bx + 12, by + 94 + idx * 15);
    });

    // 每日破阵奖励说明框（首通满奖 + 复刷不锁死 + 累计全通 3 天送皮）
    const iy = by + bh + 12, ih = 112;
    ctx.fillStyle = 'rgba(26, 17, 12, 0.84)';
    ctx.strokeStyle = 'rgba(232, 188, 96, 0.36)';
    ctx.lineWidth = 1.1;
    this._drawRoundRect(ctx, bx, iy, bw, ih, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFE488';
    ctx.font = `900 11.5px ${FONT_SANS}`;
    ctx.fillText(
      en ? '★ Daily Trial Perks (Resets at Midnight):' : '★ 每日破阵累计激励（每日 24:00 刷新天命与首通）：',
      bx + 12,
      iy + 18,
      bw - 22
    );
    ctx.fillStyle = '#EAD8B4';
    ctx.font = `600 10.5px ${FONT_SANS}`;
    ctx.fillText(
      en ? '• First Clear: 100% Points & XP on Stages 1/2/3' : '• 首通满额：每日第 1/2/3 关首次通关享 100% 积分与历练',
      bx + 12,
      iy + 40,
      bw - 22
    );
    ctx.fillText(
      en ? '• Once Daily: Clear all 3 stages in order (resets at midnight)' : '• 每日限通一次：连续三关按序破阵，全通锁榜更具荣誉感',
      bx + 12,
      iy + 60,
      bw - 22
    );
    ctx.fillStyle = '#98FFA8';
    ctx.font = `800 10.5px ${FONT_SANS}`;
    ctx.fillText(
      en
        ? `• 3-Day Skin Milestone: Clear all 3 stages (${cycleProg}/3, ${needDays} left)`
        : `• 累计全通送皮：每累计全通 3 天必送限定外观（当前 ${cycleProg}/3，差 ${needDays} 天）`,
      bx + 12,
      iy + 84,
      bw - 22
    );

    // 底部双按钮：返回 + 立即带天命出战
    const btnY = my + mh - 62;
    const btnH = 48;
    const bGap = 10;
    const backW = Math.floor(bw * 0.32);
    const goW = bw - backW - bGap;
    this._drawBackButton(ctx, 'close_daily_mod', bx, btnY, backW, btnH, en ? 'Back' : '返回', () => {
      game.dailyModModalOpen = false;
      game.sfx.click();
    }, 14);

    const allDone = game.isViralAllClearedToday();
    const goX = bx + backW + bGap;
    const goG = ctx.createLinearGradient(goX, btnY, goX + goW, btnY + btnH);
    goG.addColorStop(0, allDone ? '#1A8056' : '#FF5C24');
    goG.addColorStop(1, allDone ? '#104E36' : '#B81C14');
    ctx.fillStyle = goG;
    ctx.strokeStyle = allDone ? '#98FFC4' : '#FFF2A6';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, goX, btnY, goW, btnH, 12);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFDF2';
    ctx.font = `900 ${en ? 13.5 : 14.5}px ${FONT_SERIF}`;
    ctx.fillText(
      allDone
        ? (en ? '✓ All 3 Cleared · Play Free Duel' : '✓ 今日三关已破 · 去自由单挑')
        : (en ? `⚔ Fight with ${modName}!` : `⚔ 携「${modName}」立即出战！`),
      goX + goW * 0.5,
      btnY + btnH * 0.5 + 0.5,
      goW - 14
    );
    this._addBtn('start_with_daily_mod', goX, btnY, goW, btnH, () => {
      game.dailyModModalOpen = false;
      if (allDone) game.openFreeDuel();
      else game.startViralRush();
    });
    ctx.restore();
  }

  // 首次启动《用户服务协议与隐私保护指引》强拦截弹窗（横竖屏双适配，不同意前阻断一切交互）
  _renderPrivacyGateModal(ctx, game, W, H) {
    this.buttons = [];
    ctx.save();
    ctx.fillStyle = '#0C0806';
    ctx.fillRect(-60, -180, W + 120, H + 360);

    const isWideCanvas = W > 600;
    const mw = isWideCanvas ? 560 : Math.min(392, W - 28);
    const mh = game.privacyDeclined ? (isWideCanvas ? 310 : 330) : (isWideCanvas ? 570 : Math.min(646, H - 52));
    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    const mg = ctx.createLinearGradient(mx, my, mx, my + mh);
    mg.addColorStop(0, '#2A1D14');
    mg.addColorStop(1, '#120C08');
    ctx.fillStyle = mg;
    ctx.strokeStyle = '#E8C468';
    ctx.lineWidth = 2.4;
    this._drawRoundRect(ctx, mx, my, mw, mh, 18);
    ctx.fill();
    ctx.stroke();

    // 情况 A：玩家点了「暂不同意并退出」（小游戏端已调 exitMiniProgram，网页端显示礼貌退出提示页）
    if (game.privacyDeclined) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFE694';
      ctx.font = `900 22px ${FONT_SERIF}`;
      ctx.fillText('暂未同意隐私保护指引', W * 0.5, my + 56);

      ctx.fillStyle = '#E4D6BC';
      ctx.font = `600 13px ${FONT_SANS}`;
      const desc = '我们充分尊重您的选择，当前未写入任何本地存档数据。您可直接关闭当前页面退出，或随时重新阅读并同意后开启游戏。';
      const ls = this._wrapTextLines(ctx, desc, mw - 56, 4);
      ls.forEach((ln, i) => ctx.fillText(ln, W * 0.5, my + 112 + i * 22));

      const bw = mw - 72, bh = 50, bx = mx + 36, by = my + mh - 86;
      const bg = ctx.createLinearGradient(bx, by, bx, by + bh);
      bg.addColorStop(0, '#1D9B5A');
      bg.addColorStop(1, '#106238');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#92FFC4';
      ctx.lineWidth = 2;
      this._drawRoundRect(ctx, bx, by, bw, bh, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 16px ${FONT_SANS}`;
      ctx.fillText('重新阅读隐私指引并进入', bx + bw * 0.5, by + bh * 0.5 + 1);
      this._addBtn('privacy_reopen', bx, by, bw, bh, () => game.reopenPrivacyFromDeclined());
      ctx.restore();
      return;
    }

    // 情况 B：首次启动强弹《用户服务协议与隐私保护指引》
    this._drawCadpaBadge(ctx, mx + 16, my + 12, 36, 38);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 ${isWideCanvas ? 22 : 18.5}px ${FONT_SERIF}`;
    ctx.fillText('用户服务协议与隐私保护指引', mx + 62, my + 31);

    let cy = my + 58;
    // 标准 48 字《健康游戏忠告》专框
    ctx.fillStyle = 'rgba(18, 36, 52, 0.90)';
    ctx.strokeStyle = 'rgba(136, 212, 255, 0.45)';
    ctx.lineWidth = 1.2;
    const advBoxH = isWideCanvas ? 66 : 74;
    this._drawRoundRect(ctx, mx + 16, cy, mw - 32, advBoxH, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8CE0FF';
    ctx.font = `800 11.5px ${FONT_SANS}`;
    ctx.fillText('《健康游戏忠告》', mx + 26, cy + 16);
    ctx.fillStyle = '#F5ECD8';
    ctx.font = `600 11px ${FONT_SANS}`;
    const advLines = this._wrapTextLines(ctx, COMPLIANCE_INFO.healthAdvice, mw - 52, 3);
    advLines.forEach((ln, i) => ctx.fillText(ln, mx + 26, cy + 34 + i * 15.5));

    cy += advBoxH + 14;
    ctx.fillStyle = '#F2E4C8';
    ctx.font = `600 ${isWideCanvas ? 12.5 : 11.5}px ${FONT_SANS}`;
    (COMPLIANCE_INFO.privacySummary || []).forEach((item, idx) => {
      ctx.fillStyle = idx === 0 ? '#FFE698' : '#E6D8BE';
      const ls = this._wrapTextLines(ctx, item, mw - 38, 4);
      ls.forEach((ln) => {
        ctx.fillText(ln, mx + 18, cy);
        cy += isWideCanvas ? 18 : 16.5;
      });
      cy += isWideCanvas ? 8 : 6;
    });

    // 著作权与 ICP 备案公示条
    const infoBoxY = Math.min(cy + 4, my + mh - 134);
    const infoBoxH = 50;
    ctx.fillStyle = 'rgba(20, 14, 10, 0.88)';
    ctx.strokeStyle = 'rgba(220, 180, 96, 0.36)';
    ctx.lineWidth = 1;
    this._drawRoundRect(ctx, mx + 16, infoBoxY, mw - 32, infoBoxH, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#C9B48C';
    ctx.font = `600 10px ${FONT_SANS}`;
    ctx.fillText(`著作权登记：${COMPLIANCE_INFO.copyrightRegNo}`, mx + 24, infoBoxY + 17, mw - 48);
    ctx.fillText(`小程序备案：${COMPLIANCE_INFO.icpFilingNo}`, mx + 24, infoBoxY + 35, mw - 48);

    // 底部同等显著双按钮：左「暂不同意并退出」 / 右「同意并进入游戏」（严禁默认勾选）
    const btnY = my + mh - 66;
    const btnH = 48;
    const btnGap = 12;
    const leftW = Math.floor((mw - 32 - btnGap) * 0.44);
    const rightW = mw - 32 - btnGap - leftW;
    const lx = mx + 16;
    const rx = lx + leftW + btnGap;

    // 左键：暂不同意并退出（高对比度清晰可见）
    ctx.fillStyle = 'rgba(54, 42, 34, 0.96)';
    ctx.strokeStyle = 'rgba(228, 206, 174, 0.72)';
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, lx, btnY, leftW, btnH, 11);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#EFE2CC';
    ctx.font = `700 13.5px ${FONT_SANS}`;
    ctx.fillText('暂不同意并退出', lx + leftW * 0.5, btnY + btnH * 0.5 + 0.5);
    this._addBtn('privacy_decline', lx, btnY, leftW, btnH, () => game.declinePrivacy());

    // 右键：同意并进入游戏
    const okG = ctx.createLinearGradient(rx, btnY, rx, btnY + btnH);
    okG.addColorStop(0, '#1FA35E');
    okG.addColorStop(1, '#10663A');
    ctx.fillStyle = okG;
    ctx.strokeStyle = '#98FFC8';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, rx, btnY, rightW, btnH, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 15.5px ${FONT_SANS}`;
    ctx.fillText('✓ 同意并进入游戏', rx + rightW * 0.5, btnY + btnH * 0.5 + 0.5);
    this._addBtn('privacy_accept', rx, btnY, rightW, btnH, () => game.acceptPrivacy());

    ctx.restore();
  }

  // 完整 12+ 适龄提示 · 未成年人防沉迷 · 软著备案公示 · 客服/举报/一键清档弹窗（横竖屏通用）
  _renderComplianceModal(ctx, game, W, H) {
    this.buttons = [];
    ctx.save();
    ctx.fillStyle = '#0C0806';
    ctx.fillRect(-60, -180, W + 120, H + 360);

    const isWideCanvas = W > 600;
    const mw = isWideCanvas ? 660 : Math.min(394, W - 26);
    const mh = isWideCanvas ? 640 : Math.min(706, H - 36);
    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    const mg = ctx.createLinearGradient(mx, my, mx, my + mh);
    mg.addColorStop(0, '#281C14');
    mg.addColorStop(1, '#120C08');
    ctx.fillStyle = mg;
    ctx.strokeStyle = '#88D4FF';
    ctx.lineWidth = 2.2;
    this._drawRoundRect(ctx, mx, my, mw, mh, 18);
    ctx.fill();
    ctx.stroke();

    // 顶部标准亮蓝 CADPA 12+ 方标与标题
    this._drawCadpaBadge(ctx, mx + 16, my + 10, 36, 38);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 ${isWideCanvas ? 21 : 18}px ${FONT_SERIF}`;
    ctx.fillText('适龄提示 · 防沉迷与合规帮助', mx + 62, my + 29);

    // 1. 48 字《健康游戏忠告》
    let cy = my + 50;
    ctx.fillStyle = 'rgba(18, 34, 48, 0.90)';
    ctx.strokeStyle = 'rgba(136, 212, 255, 0.45)';
    ctx.lineWidth = 1.2;
    const advH = isWideCanvas ? 60 : 66;
    this._drawRoundRect(ctx, mx + 14, cy, mw - 28, advH, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8CE0FF';
    ctx.font = `800 11px ${FONT_SANS}`;
    ctx.fillText('《健康游戏忠告》', mx + 22, cy + 14);
    ctx.fillStyle = '#F5ECD8';
    ctx.font = `600 10.5px ${FONT_SANS}`;
    const advLines = this._wrapTextLines(ctx, COMPLIANCE_INFO.healthAdvice, mw - 46, 3);
    advLines.forEach((ln, i) => ctx.fillText(ln, mx + 22, cy + 30 + i * 14.5));

    // 2. 一、CADPA 12+ 适龄与国家未成年人防沉迷说明
    cy += advH + 12;
    ctx.fillStyle = '#FFE488';
    ctx.font = `800 12px ${FONT_SANS}`;
    ctx.fillText('一、CADPA 12+ 适龄与防沉迷说明', mx + 16, cy + 6);
    cy += 20;
    ctx.fillStyle = '#E8DAC2';
    ctx.font = `500 10.5px ${FONT_SANS}`;
    COMPLIANCE_INFO.ageDetails.forEach((item) => {
      const ls = this._wrapTextLines(ctx, item, mw - 34, 3);
      ls.forEach((ln) => { ctx.fillText(ln, mx + 16, cy); cy += 14; });
      cy += 3;
    });

    // 3. 二、著作权 / ICP 备案公示与隐私保护
    cy += 4;
    ctx.fillStyle = '#FFE488';
    ctx.font = `800 12px ${FONT_SANS}`;
    ctx.fillText('二、著作权、ICP 备案与隐私保护', mx + 16, cy + 6);
    cy += 18;
    const regBoxH = 54;
    ctx.fillStyle = 'rgba(20, 14, 10, 0.88)';
    ctx.strokeStyle = 'rgba(220, 180, 96, 0.36)';
    ctx.lineWidth = 1;
    this._drawRoundRect(ctx, mx + 14, cy, mw - 28, regBoxH, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E2CEAA';
    ctx.font = `600 10px ${FONT_SANS}`;
    ctx.fillText(`运营/著作权人：${COMPLIANCE_INFO.copyrightOwner}`, mx + 22, cy + 13, mw - 44);
    ctx.fillText(`软著登记号：${COMPLIANCE_INFO.copyrightRegNo}`, mx + 22, cy + 28, mw - 44);
    ctx.fillText(`ICP 备案号：${COMPLIANCE_INFO.icpFilingNo}`, mx + 22, cy + 43, mw - 44);

    cy += regBoxH + 10;
    ctx.fillStyle = '#D8C8AE';
    ctx.font = `500 10.5px ${FONT_SANS}`;
    COMPLIANCE_INFO.privacyDetails.forEach((item) => {
      const ls = this._wrapTextLines(ctx, item, mw - 34, 3);
      ls.forEach((ln) => { ctx.fillText(ln, mx + 16, cy); cy += 13.8; });
      cy += 2.5;
    });

    // 4. 三大商业过审必检操作键：联系客服 / 违规举报 / 撤回同意并清档
    const actY = my + mh - 104;
    const actH = 38;
    const actGap = 8;
    const actW = Math.floor((mw - 28 - actGap * 2) / 3);
    const actions = [
      { id: 'comp_cs', label: '💬 联系客服', bg: '#166846', bd: '#7CF2BE', fn: () => game.openCustomerService() },
      { id: 'comp_report', label: '🛡 违规举报', bg: '#7A5416', bd: '#FFE084', fn: () => game.submitComplianceReport() },
      {
        id: 'comp_revoke',
        label: game.revokeConfirmStep ? '⚠ 确认清档!' : '🗑 撤回并清档',
        bg: game.revokeConfirmStep ? '#C82218' : '#5E2420',
        bd: game.revokeConfirmStep ? '#FFDD88' : '#FF9A8A',
        fn: () => game.revokePrivacyAndReset(),
      },
    ];
    actions.forEach((ac, idx) => {
      const ax = mx + 14 + idx * (actW + actGap);
      ctx.fillStyle = ac.bg;
      ctx.strokeStyle = ac.bd;
      ctx.lineWidth = 1.4;
      this._drawRoundRect(ctx, ax, actY, actW, actH, 9);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFF9EC';
      ctx.font = `800 11.5px ${FONT_SANS}`;
      ctx.fillText(ac.label, ax + actW * 0.5, actY + actH * 0.5 + 0.5, actW - 8);
      this._addBtn(ac.id, ax, actY, actW, actH, ac.fn);
    });

    const clW = mw - 28, clH = 42, clX = mx + 14, clY = my + mh - 54;
    this._drawBackButton(ctx, 'close_compliance_modal', clX, clY, clW, clH, '✓ 我已知晓并关闭', () => {
      game.complianceModalOpen = false;
      game.revokeConfirmStep = false;
      game.sfx.click();
    }, 15);
    ctx.restore();
  }

  _renderSelectPortrait(ctx, game, W = 420, H = 824) {
    const en = isEn();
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

    // 2. Top Header Bar (y = 8 .. 46)
    this._drawBackButton(ctx, 'back_title', pad, 8, 92, 38, `◀ ${t('back')}`, () => {
      game.returnToTitle();
    }, 15);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE69A';
    ctx.font = `900 ${en ? 19 : 22}px ${FONT_SERIF}`;
    if (en) {
      ctx.fillText(game.mode === 'ai' ? '⚔ FREE DUEL' : '⚔ WARRIORS', W * 0.5, 27);
    } else {
      ctx.fillText(game.mode === 'ai' ? '自由单挑' : '点将台', W * 0.5 - 12, 27);
      this._drawSeal(ctx, W * 0.5 + (game.mode === 'ai' ? 44 : 34), 27, 24, game.mode === 'ai' ? '战' : '兵');
    }

    // Armory button top-right
    ctx.fillStyle = 'rgba(46, 32, 18, 0.94)';
    ctx.strokeStyle = '#E5BE6E';
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, W - pad - 96, 8, 96, 38, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE69A';
    ctx.font = `700 13.5px ${FONT_SANS}`;
    ctx.fillText(`✦ ${t('skinPreviewBtn')}`, W - pad - 48, 27.5);
    const isSinglePick = game.mode === 'tower' || game.mode === 'gauntlet' || game.mode === 'viral';
    this._addBtn('select_open_skins', W - pad - 96, 8, 96, 38, () => game.openSkins(game.selectTarget === 0 || isSinglePick ? game.p1Id : game.p2Id));
    ctx.restore();

    // 3. P1 / P2 Picker Tabs + Random Toggles + Free Duel BO3 / Mode Badge (y = 52 .. 90)
    const p1Label = game.p1Random && !isSinglePick ? (en ? '🎲Rand' : '🎲随机') : generalDisplayName(GENERAL_MAP[game.p1Id]);
    const p2Label = game.p2Random ? (en ? '🎲Rand' : '🎲随机') : generalDisplayName(GENERAL_MAP[game.p2Id]);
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
      ctx.font = `800 ${en ? 12.5 : 14}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        en
          ? (game.mode === 'gauntlet' ? `🏔 Tower: ${p1Label}` : `Fighter: ${p1Label}`)
          : (game.mode === 'gauntlet' ? `🏔 爬塔出战：${p1Label}` : `出战：${p1Label}`),
        pad + 89,
        tabY + 17,
        166
      );

      if (game.mode !== 'viral') {
        ctx.fillStyle = game.p1Random ? '#FFE484' : 'rgba(34, 26, 20, 0.9)';
        ctx.strokeStyle = '#E5BE6E';
        this._drawRoundRect(ctx, pad + 184, tabY, 64, tabH, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = game.p1Random ? '#1A120C' : '#FFE484';
        ctx.font = `700 ${en ? 11.5 : 13}px ${FONT_SANS}`;
        ctx.fillText(en ? '🎲Rand' : '🎲随机', pad + 216, tabY + 17);
        this._addBtn('rand_p1', pad + 184, tabY, 64, tabH, () => game.toggleRandomP1());
      }
      ctx.restore();
    } else {
      const tabs = [
        { idx: 0, label: en ? `P1:${p1Label}` : `我方:${p1Label}`, x: pad, col: '#D4A544', isRand: game.p1Random, onRand: () => game.toggleRandomP1() },
        { idx: 1, label: en ? `P2:${p2Label}` : `对手:${p2Label}`, x: pad + 144, col: '#C9443C', isRand: game.p2Random, onRand: () => game.toggleRandomP2() },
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
        ctx.font = `800 ${en ? 11 : 12.5}px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tb.label, tb.x + 48, tabY + 17, 88);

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

    // 右侧胶囊：自由单挑模式下为「⚔ 3局2胜 ↻ / ⚡ 1局快战 ↻」赛制自由切换（默认 3局2胜）；其他模式为模式徽标
    if (game.mode === 'ai') {
      const isBo3 = (game.freeDuelRoundsToWin || 2) >= 2;
      ctx.save();
      ctx.fillStyle = isBo3 ? 'rgba(20, 108, 86, 0.94)' : 'rgba(136, 72, 20, 0.94)';
      ctx.strokeStyle = isBo3 ? '#88FFD0' : '#FFE284';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, W - pad - 104, tabY, 104, tabH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF9E8';
      ctx.font = `800 ${en ? 10.5 : 11.5}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        en ? (isBo3 ? '⚔ Best of 3 ↻' : '⚡ 1 Round ↻') : (isBo3 ? '⚔ 3局2胜 ↻' : '⚡ 1局快战 ↻'),
        W - pad - 52,
        tabY + 17,
        96
      );
      ctx.restore();
      this._addBtn('select_bo3_toggle', W - pad - 104, tabY, 104, tabH, () => game.toggleFreeDuelFormat());
    } else if (game.mode === 'pvp') {
      ctx.save();
      ctx.fillStyle = 'rgba(28, 68, 98, 0.92)';
      ctx.strokeStyle = '#98DCFF';
      ctx.lineWidth = 1.5;
      this._drawRoundRect(ctx, W - pad - 104, tabY, 104, tabH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F2FAFF';
      ctx.font = `800 ${en ? 10.5 : 11.5}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(en ? '⚔ 2P Best of 3' : '⚔ 同屏3局2胜', W - pad - 52, tabY + 17, 96);
      ctx.restore();
    } else if (game.mode === 'viral') {
      ctx.save();
      ctx.fillStyle = 'rgba(148, 38, 22, 0.92)';
      ctx.strokeStyle = '#FFE484';
      ctx.lineWidth = 1.5;
      this._drawRoundRect(ctx, W - pad - 104, tabY, 104, tabH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF6E2';
      ctx.font = `800 ${en ? 10.5 : 11.5}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(en ? `★ Stage ${game.viralFloor}` : `★ 破阵第${game.viralFloor}关`, W - pad - 52, tabY + 17, 96);
      ctx.restore();
    } else {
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
      ctx.font = `700 ${en ? 11 : 12}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const modeToggleTxt = en
        ? (game.mode === 'gauntlet' ? '🏔 6-Tower' : (towerDoneToday ? 'Cleared' : (isTower ? '★ Daily' : 'Daily Boss')))
        : (game.mode === 'gauntlet' ? '🏔 6关爬塔' : (towerDoneToday ? '今日已通' : (isTower ? '★ 每日名将' : '每日名将')));
      ctx.fillText(modeToggleTxt, W - pad - 52, tabY + 17, 94);
      ctx.restore();
      if (!towerDoneToday || game.mode === 'gauntlet') {
        this._addBtn('select_tower_toggle', W - pad - 104, tabY, 104, tabH, () => {
          if (game.mode === 'gauntlet') game.openFreeDuel();
          else game.setMode(isTower ? 'ai' : 'tower');
          game.selectTarget = 0;
        });
      }
    }

    // 4. Active Hero Dynamic Ancient Portrait Card (y = 94 .. 290)
    const activeId = (isSinglePick || game.selectTarget === 0) ? game.p1Id : game.p2Id;
    const previewSkinIdx = game.selectPreviewSkinIdx != null ? game.selectPreviewSkinIdx : game.getSelectedSkin(activeId);
    const activeGen = game.getGeneralWithSkin(activeId, previewSkinIdx);
    const enProf = en ? generalProfileEn(activeGen) : null;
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
        en ? 'SEALED' : '真容未启',
        en ? (previewSkinIdx === 3 ? 'Clear Tower' : 'Daily Trial') : (previewSkinIdx === 3 ? '绝境爬塔解封' : '每日挑战解封'),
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
    ctx.font = `900 ${en ? 19 : 24}px ${FONT_SERIF}`;
    ctx.fillText(generalDisplayName(activeGen), rx, cardY + 10, en ? rw - 66 : 110);

    if (arch) {
      const abW = en ? 62 : 48;
      const abX = en ? (rx + rw - abW) : (rx + 90);
      ctx.save();
      ctx.fillStyle = arch.color;
      this._drawRoundRect(ctx, abX, cardY + 12, abW, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#140E0A';
      ctx.font = `800 ${en ? 10 : 12}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(archetypeDisplayName(activeGen.archetype, arch.name), abX + abW * 0.5, cardY + 23, abW - 6);
      ctx.restore();
    }

    ctx.fillStyle = activeGen.palette.accent || '#E5C478';
    ctx.font = `700 ${en ? 10.5 : 12}px ${FONT_SANS}`;
    const eraWepTxt = en ? `${enProf.era} · ${enProf.weapon}` : `${activeGen.era || ''} · ${activeGen.weaponName}`;
    ctx.fillText(eraWepTxt, rx, cardY + 38, rw);

    // Home & Weak Stage Affinity
    const homeSt = STAGE_MAP[activeGen.homeStage];
    const weakSt = STAGE_MAP[activeGen.weakStage];
    ctx.fillStyle = '#FFE078';
    ctx.font = `700 ${en ? 10 : 11}px ${FONT_SANS}`;
    const affTxt = en
      ? `★${homeSt ? stageDisplayName(homeSt) : ''} | ▼${weakSt ? stageDisplayName(weakSt) : ''}`
      : `★主:${homeSt ? homeSt.name : ''} | ▼劣:${weakSt ? weakSt.name : ''}`;
    ctx.fillText(affTxt, rx, cardY + 56, rw - 66);

    // Synergy tag & Combo count
    const synInfo = activeGen.synergyType && SYNERGY_TYPES[activeGen.synergyType];
    const synEnMap = { stunSureHit: 'Stun Lock', armorBreak: 'Armor Break', rageSteal: 'Fury Drain', lifeDrain: 'Life Steal', windShadow: 'Shadow Dash', bleedBurst: 'Bleed Burst' };
    const hitCount = (activeGen.combos && activeGen.combos.length) || 4;
    ctx.fillStyle = synInfo ? synInfo.color : '#D8C8A8';
    ctx.font = `700 ${en ? 10 : 10.5}px ${FONT_SANS}`;
    const synTxt = en
      ? `${hitCount}-Hit · ${synEnMap[activeGen.synergyType] || 'Synergy'}`
      : `${hitCount}段连击 · ${synInfo ? synInfo.name : '名将连携'}`;
    ctx.fillText(synTxt, rx, cardY + 74, rw - 68);

    // Historical courtesy title on left of hexagon radar
    if (en ? enProf.title : activeGen.courtesy) {
      ctx.fillStyle = '#C9B99B';
      ctx.font = `600 10px ${en ? FONT_SANS : FONT_SERIF}`;
      ctx.fillText(en ? `"${enProf.title}"` : `「${activeGen.courtesy}」`, rx, cardY + 93, rw - 70);
    }

    // Draw 6-axis Hexagon Radar Chart cleanly on right without touching top badge or skin buttons
    if (activeGen.radar) {
      this._drawHexRadar(ctx, rx + rw - 34, cardY + 86, 16.5, activeGen.radar, activeGen.palette.glow || '#E5BE6E');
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
      const sName = skinDisplayName(sInfo, si);
      const label = unl ? sName : `🔒${sName}`;
      ctx.font = `700 ${en ? 9.5 : (label.length > 6 ? 9 : 10)}px ${FONT_SANS}`;
      ctx.fillText(label, sx + sw * 0.5, sy + sh * 0.5 + 0.5, sw - 8);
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

    const bio = en ? (enProf.bio || '') : (activeGen.bio || '');
    ctx.fillStyle = '#D8CBB2';
    ctx.font = `500 ${en ? 10.5 : 11}px ${FONT_SANS}`;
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

    // 5. 18-Generals 6x3 Arcade Select Matrix (y = 298 .. 496)
    const gridY = cardY + cardH + 8;
    const cols = 6, rows = 3;
    const gGapX = 6, gGapY = 6;
    const gw = (innerW - gGapX * (cols - 1)) / cols;
    const gh = 62;
    const curBlink = Math.sin(game.globalTime * 11) > -0.25;
    GENERALS.forEach((g, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const gx = pad + col * (gw + gGapX);
      const gy = gridY + row * (gh + gGapY);
      const isP1 = (!game.p1Random || isSinglePick) && game.p1Id === g.id;
      const isP2 = !isSinglePick && !game.p2Random && game.p2Id === g.id;
      ctx.save();
      ctx.fillStyle = isP1 ? 'rgba(64, 48, 16, 0.96)' : isP2 ? 'rgba(62, 20, 22, 0.96)' : 'rgba(16, 14, 24, 0.92)';
      ctx.strokeStyle = isP1 ? (curBlink ? '#FFF59E' : '#F2B824') : isP2 ? (curBlink ? '#FF9A8A' : '#E63B2E') : 'rgba(196, 158, 76, 0.42)';
      ctx.lineWidth = isP1 || isP2 ? 2.4 : 1.3;
      this._drawRoundRect(ctx, gx, gy, gw, gh, 6);
      ctx.fill();
      ctx.stroke();

      drawGeneralPortrait(ctx, g, gx + gw * 0.5, gy + 21, 17, 1, this.pixelMode ? 'octagon' : false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isP1 || isP2 ? '#FFF9E4' : '#E6DAC2';
      ctx.font = `800 ${en ? 9.5 : 11.5}px ${en ? FONT_SANS : FONT_SERIF}`;
      ctx.fillText(generalDisplayName(g), gx + gw * 0.5, gy + 49, gw - 6);

      if (isP1 || isP2) {
        // KOF98 经典闪烁四角街机选人游标 (Arcade Corner Bracket Cursor)
        const bCol = isP1 ? (curBlink ? '#FFFFB8' : '#FFD426') : (curBlink ? '#FFC2B8' : '#FF4436');
        ctx.strokeStyle = bCol;
        ctx.lineWidth = 2.4;
        const cl = 7;
        ctx.beginPath();
        ctx.moveTo(gx - 1, gy + cl); ctx.lineTo(gx - 1, gy - 1); ctx.lineTo(gx + cl, gy - 1);
        ctx.moveTo(gx + gw - cl, gy - 1); ctx.lineTo(gx + gw + 1, gy - 1); ctx.lineTo(gx + gw + 1, gy + cl);
        ctx.moveTo(gx - 1, gy + gh - cl); ctx.lineTo(gx - 1, gy + gh + 1); ctx.lineTo(gx + cl, gy + gh + 1);
        ctx.moveTo(gx + gw - cl, gy + gh + 1); ctx.lineTo(gx + gw + 1, gy + gh + 1); ctx.lineTo(gx + gw + 1, gy + gh - cl);
        ctx.stroke();

        ctx.fillStyle = isP1 ? '#FFD426' : '#FF3B2E';
        ctx.fillRect(gx + gw - 21, gy + 1, 20, 13);
        ctx.fillStyle = isP1 ? '#0C0810' : '#FFFFFF';
        ctx.font = `900 8.5px ${FONT_SANS}`;
        ctx.fillText(isP1 ? '1P' : ((game.mode === 'pvp' || game.mode === 'online') ? '2P' : 'CPU'), gx + gw - 11, gy + 8);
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
      ctx.font = `700 ${en ? 11 : 13}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(stageDisplayName(st), sx + stCardW * 0.5, curY + stH * 0.5, stCardW - 10);
      if (aff.status === 'home' || aff.status === 'weak') {
        ctx.fillStyle = aff.status === 'home' ? '#E8B838' : '#C9384E';
        this._drawRoundRect(ctx, sx + stCardW - 18, curY + 2, 16, 13, 3);
        ctx.fill();
        ctx.fillStyle = aff.status === 'home' ? '#1A120A' : '#FFF4F4';
        ctx.font = `900 9px ${FONT_SANS}`;
        ctx.fillText(aff.status === 'home' ? (en ? '★' : '主') : (en ? '▼' : '劣'), sx + stCardW - 10, curY + 8.5);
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
    ctx.font = `700 ${en ? 10.5 : 12}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(en ? '🎲Rand' : '🎲随机', rStageX + stRandW * 0.5, curY + stH * 0.5);
    ctx.restore();
    this._addBtn('stage_random', rStageX, curY, stRandW, stH, () => game.toggleRandomStage());

    // Weather + Difficulty row (y = curY + 48)
    curY += stH + 8;
    const wBtnW = game.mode === 'ai' ? 168 : innerW;
    const defWId = getStageDefaultWeather(game.stage);
    const wt = game.weatherId === 'auto'
      ? {
        icon: '🌤',
        name: en ? `Auto (${weatherDisplayName(defWId)})` : `随战场(${(WEATHER_TYPES[defWId] || WEATHER_TYPES.sunny).short})`,
        color: '#E5CE9A',
      }
      : {
        ...(WEATHER_TYPES[game.weatherId] || WEATHER_TYPES.sunny),
        name: en ? weatherDisplayName(game.weatherId) : (WEATHER_TYPES[game.weatherId] || WEATHER_TYPES.sunny).name,
      };
    ctx.save();
    ctx.fillStyle = 'rgba(28, 22, 18, 0.92)';
    ctx.strokeStyle = wt.color;
    ctx.lineWidth = 1.6;
    this._drawRoundRect(ctx, pad, curY, wBtnW, 38, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = wt.color;
    ctx.font = `700 ${en ? 11.5 : 13}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(en ? `${wt.icon} ${wt.name}` : `天气：${wt.icon} ${wt.name}`, pad + wBtnW * 0.5, curY + 19, wBtnW - 10);
    ctx.restore();
    this._addBtn('weather_cycle', pad, curY, wBtnW, 38, () => game.cycleWeather());

    if (game.mode === 'ai') {
      const diffs = en ? ['Easy', 'Normal', 'Master'] : ['初出', '老将', '无双'];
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
        ctx.font = `700 ${en ? 11.5 : 13}px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, dx + dw * 0.5, curY + 19, dw - 6);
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
    ctx.font = `900 ${en ? 20 : 22}px ${FONT_SERIF}`;
    const isBo3Ai = game.mode === 'ai' && (game.freeDuelRoundsToWin || 2) >= 2;
    const startMainTxt = en
      ? (towerLocked
        ? 'Daily Boss Cleared'
        : game.mode === 'tower'
          ? 'CHALLENGE DAILY BOSS'
          : game.mode === 'gauntlet'
            ? 'START 6-FLOOR TOWER'
            : game.mode === 'viral'
              ? `⚔ FIGHT STAGE ${game.viralFloor}!`
              : game.mode === 'ai'
                ? (isBo3Ai ? '⚔ FIGHT NOW · BEST OF 3!' : '⚡ FIGHT NOW · 1 ROUND!')
                : '⚔ FIGHT NOW · BEST OF 3!')
      : (towerLocked
        ? '今日名将已通关'
        : game.mode === 'tower'
          ? '挑战今日名将'
          : game.mode === 'gauntlet'
            ? '开启绝境爬塔 (6连战)'
            : game.mode === 'viral'
              ? `⚔ 立即破阵 · 第 ${game.viralFloor} 关`
              : game.mode === 'ai'
                ? (isBo3Ai ? '⚔ 登坛开战 · 3局2胜' : '⚡ 登坛开战 · 1局快战')
                : '⚔ 登坛开战 · 3局2胜');
    ctx.fillText(startMainTxt, W * 0.5, startY + 23);

    ctx.fillStyle = towerLocked ? '#948B7B' : '#FADCA0';
    ctx.font = `600 ${en ? 11.5 : 12.5}px ${FONT_SANS}`;
    const p1N = (game.p1Random && !isSinglePick) ? (en ? '🎲Random' : '🎲随机名将') : generalDisplayName(GENERAL_MAP[game.p1Id]);
    const p2N = game.mode === 'tower'
      ? generalDisplayName(game.getDailyGeneral(game.p1Id))
      : game.mode === 'gauntlet'
        ? (en ? '6 Bosses (Win Mythic Skin)' : '6位随机名将(送终极皮肤)')
        : game.mode === 'viral'
          ? (en ? `Daily Stage ${game.viralFloor}` : `每日破阵第${game.viralFloor}关`)
          : (game.p2Random ? (en ? '🎲Random' : '🎲随机对手') : generalDisplayName(GENERAL_MAP[game.p2Id]));
    const stN = game.stageRandom ? (en ? '🎲Random Arena' : '🎲随机战场') : stageDisplayName(game.stage);
    ctx.fillText(`${p1N}  VS  ${p2N}  ·  ${stN}`, W * 0.5, startY + 46, innerW - 20);
    ctx.restore();
    if (!towerLocked) {
      this._addBtn('start_battle', pad, startY, innerW, startH, () => {
        if (game.mode === 'gauntlet') game.startGauntlet();
        else if (game.mode === 'tower') game.startTower();
        else if (game.mode === 'viral') game.startViralRush(game.viralFloor);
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

    // Back button (醒目大号暖铜鎏金返回键)
    this._drawBackButton(ctx, 'back_title', 1110, 24, 120, 48, `◀ ${t('back')}`, () => {
      game.screen = 'title';
      game.sfx.click();
    }, 19);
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

  // 手机竖屏专属「好友约战 · 3 局 2 胜」大厅（微信/抖音发链接直连 1v1 实时联机！）
  _renderLobbyPortrait(ctx, game, W = 420, H = 760) {
    const now = game.globalTime;
    const pulse = 0.5 + 0.5 * Math.sin(now * 5.0);
    const pad = 14;
    const innerW = W - pad * 2;

    // 1. 暗金古战书氛围底幕
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1F140E');
    bg.addColorStop(0.5, '#130D0A');
    bg.addColorStop(1, '#0B0806');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 顶部栏：返回键 + 标题 + 「3局2胜」印章
    this._drawBackButton(ctx, 'lobby_back', pad, 12, 84, 38, '◀ 返回', () => {
      if (game.room.status !== 'connected') {
        game.room.close();
        game.mode = 'viral';
      }
      game.lobbyInviteMode = false;
      game.screen = 'title';
      game.sfx.click();
    }, 14);

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE89E';
    ctx.font = `900 22px ${FONT_SERIF}`;
    ctx.fillText('好友约战 · 3局2胜', pad + 94, 31);

    // 右上角翠金「BO3」赛制铭牌
    ctx.fillStyle = 'rgba(20, 114, 72, 0.92)';
    ctx.strokeStyle = '#88FFC0';
    ctx.lineWidth = 1.4;
    this._drawRoundRect(ctx, W - pad - 68, 18, 68, 26, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F2FFF8';
    ctx.font = `800 11px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('三局两胜', W - pad - 34, 31.5);
    ctx.restore();

    // 2. 双模式切换页签：房主建房邀战 / 好友应战入房
    const tabY = 60, tabH = 38, tabGap = 8, tabW = (innerW - tabGap) * 0.5;
    const tabs = [
      { id: 'lobby_tab_host', label: '① 创建房间 · 邀好友', active: !game.lobbyInviteMode, fn: () => { game.lobbyInviteMode = false; game.sfx.click(); } },
      { id: 'lobby_tab_guest', label: '② 应战入房 · 输房号', active: !!game.lobbyInviteMode, fn: () => { game.lobbyInviteMode = true; game.sfx.click(); } },
    ];
    tabs.forEach((tb, idx) => {
      const tx = pad + idx * (tabW + tabGap);
      ctx.save();
      ctx.fillStyle = tb.active ? 'rgba(176, 48, 26, 0.94)' : 'rgba(32, 22, 16, 0.90)';
      ctx.strokeStyle = tb.active ? '#FFE88E' : 'rgba(198, 164, 108, 0.40)';
      ctx.lineWidth = tb.active ? 2 : 1.2;
      this._drawRoundRect(ctx, tx, tabY, tabW, tabH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tb.active ? '#FFFDF0' : '#D4C2A2';
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tb.label, tx + tabW * 0.5, tabY + tabH * 0.5 + 0.5);
      ctx.restore();
      this._addBtn(tb.id, tx, tabY, tabW, tabH, tb.fn);
    });

    const g1 = GENERAL_MAP[game.p1Id] || GENERALS[0];
    const g2 = GENERAL_MAP[game.p2Id] || GENERALS[1];
    const cycleGen = (curId, delta) => {
      const idx = Math.max(0, GENERALS.findIndex((g) => g.id === curId));
      return GENERALS[(idx + delta + GENERALS.length) % GENERALS.length].id;
    };
    const cycleStage = () => {
      const idx = Math.max(0, STAGES.findIndex((s) => s.id === game.stageId));
      game.stageId = STAGES[(idx + 1) % STAGES.length].id;
      game.room.updateHostSelection(game.p1Id, game.stageId);
      game.sfx.click();
    };

    if (!game.lobbyInviteMode) {
      // =====================================================================
      // 房主视角：选将建房 -> 一键发微信好友链接 / 发抖音好友链接（3局2胜）
      // =====================================================================
      const pickY = 108, pickH = 88;
      ctx.save();
      ctx.fillStyle = 'rgba(30, 20, 14, 0.94)';
      ctx.strokeStyle = 'rgba(226, 186, 98, 0.55)';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, pad, pickY, innerW, pickH, 13);
      ctx.fill();
      ctx.stroke();

      drawGeneralPortrait(ctx, g1, pad + 42, pickY + 44, 30, 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFE89E';
      ctx.font = `900 18px ${FONT_SERIF}`;
      ctx.fillText(`我方出战：${g1.name}`, pad + 82, pickY + 26);
      ctx.fillStyle = '#D8C4A0';
      ctx.font = `600 11px ${FONT_SANS}`;
      ctx.fillText(`${g1.era} · 战场：${game.stage.name}`, pad + 82, pickY + 48);

      // 快捷换将与换战场按钮
      const swY = pickY + 58;
      const miniBtn = (id, bx, bw, lbl, fn) => {
        ctx.fillStyle = 'rgba(64, 42, 24, 0.94)';
        ctx.strokeStyle = 'rgba(232, 194, 110, 0.65)';
        ctx.lineWidth = 1.1;
        this._drawRoundRect(ctx, bx, swY, bw, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF2D0';
        ctx.font = `700 10.5px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText(lbl, bx + bw * 0.5, swY + 12.5);
        this._addBtn(id, bx, swY, bw, 24, fn);
      };
      miniBtn('lobby_p1_prev', pad + 82, 66, '◀ 换将', () => {
        game.p1Id = cycleGen(game.p1Id, -1);
        game.room.updateHostSelection(game.p1Id, game.stageId);
        game.sfx.click();
      });
      miniBtn('lobby_p1_next', pad + 154, 66, '换将 ▶', () => {
        game.p1Id = cycleGen(game.p1Id, 1);
        game.room.updateHostSelection(game.p1Id, game.stageId);
        game.sfx.click();
      });
      miniBtn('lobby_stage_next', pad + 226, 82, '↻ 换战场', cycleStage);
      ctx.restore();

      // 6 位房号展示大卡片 + 创建房间键
      const boxY = 206, boxH = 152;
      const isOnlineWaiting = game.room.status === 'waiting' || game.room.status === 'connected';
      ctx.save();
      ctx.fillStyle = 'rgba(22, 15, 11, 0.96)';
      ctx.strokeStyle = isOnlineWaiting ? '#7CE8A8' : '#E0B556';
      ctx.lineWidth = 2;
      this._drawRoundRect(ctx, pad, boxY, innerW, boxH, 14);
      ctx.fill();
      ctx.stroke();

      // 顶部状态小灯 + 标题
      const dotCol = game.room.status === 'connected' ? '#58F096' : game.room.status === 'waiting' ? '#FFE468' : game.room.status === 'connecting' ? '#68D4FF' : '#A8947C';
      ctx.fillStyle = dotCol;
      ctx.beginPath();
      ctx.arc(pad + 22, boxY + 22, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#E8D8B8';
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillText(game.room.roomCode ? '专属 3 局 2 胜对战房间号（6位）' : '点击下方按钮创建专属对战房号', pad + 34, boxY + 22);

      // 居中超大 6 位数字房号
      ctx.textAlign = 'center';
      ctx.fillStyle = game.room.roomCode ? '#FFE678' : 'rgba(218, 198, 162, 0.36)';
      ctx.font = `900 40px ${FONT_SERIF}`;
      ctx.fillText(game.room.roomCode ? game.room.roomCode.split('').join(' ') : '- - - - - -', W * 0.5, boxY + 64);

      // 创建 / 刷新房间主按钮
      const crX = pad + 16, crY = boxY + 94, crW = innerW - 32, crH = 44;
      const crG = ctx.createLinearGradient(crX, crY, crX, crY + crH);
      crG.addColorStop(0, game.room.roomCode ? '#68421C' : '#DC341E');
      crG.addColorStop(1, game.room.roomCode ? '#3E2610' : '#841610');
      ctx.fillStyle = crG;
      ctx.strokeStyle = '#FFE89E';
      ctx.lineWidth = 1.8;
      this._drawRoundRect(ctx, crX, crY, crW, crH, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFDF0';
      ctx.font = `900 16px ${FONT_SANS}`;
      ctx.fillText(game.room.roomCode ? '↻ 重新生成新房号' : '⚔ 创建 3 局 2 胜对战房间', W * 0.5, crY + crH * 0.5 + 0.5);
      ctx.restore();
      this._addBtn('lobby_create', crX, crY, crW, crH, () => {
        game.room.createRoom(game.p1Id, game.stageId);
        game.sfx.click();
      });

      // 并排两大平台专属链接邀战大键：微信好友 vs 抖音好友！
      const shY = 370, shH = 92, shGap = 10, shW = (innerW - shGap) * 0.5;

      // 左：微信绿大按钮
      ctx.save();
      const wxG = ctx.createLinearGradient(pad, shY, pad, shY + shH);
      wxG.addColorStop(0, '#07C160');
      wxG.addColorStop(1, '#047C3E');
      ctx.fillStyle = wxG;
      ctx.strokeStyle = '#B8FFD8';
      ctx.lineWidth = 2.2;
      ctx.shadowColor = `rgba(7, 193, 96, ${(0.25 + pulse * 0.25).toFixed(2)})`;
      ctx.shadowBlur = 12;
      this._drawRoundRect(ctx, pad, shY, shW, shH, 14);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 17.5px ${FONT_SERIF}`;
      ctx.fillText('发微信好友链接', pad + shW * 0.5, shY + 30);
      ctx.fillStyle = '#DCFFEA';
      ctx.font = `700 11px ${FONT_SANS}`;
      ctx.fillText('一键复制微信直连网址', pad + shW * 0.5, shY + 54);
      ctx.fillStyle = '#A8FFD0';
      ctx.font = `600 10px ${FONT_SANS}`;
      ctx.fillText('微信点开秒进 3局2胜', pad + shW * 0.5, shY + 74);
      ctx.restore();
      this._addBtn('lobby_share_wx', pad, shY, shW, shH, () => game.shareFriendInvite('wechat'));

      // 右：抖音专属炫青红大按钮
      const dyX = pad + shW + shGap;
      ctx.save();
      const dyG = ctx.createLinearGradient(dyX, shY, dyX + shW, shY + shH);
      dyG.addColorStop(0, '#26182C');
      dyG.addColorStop(0.5, '#191422');
      dyG.addColorStop(1, '#2E1420');
      ctx.fillStyle = dyG;
      const dyBorder = ctx.createLinearGradient(dyX, shY, dyX + shW, shY + shH);
      dyBorder.addColorStop(0, '#25F4EE');
      dyBorder.addColorStop(0.5, '#FFFFFF');
      dyBorder.addColorStop(1, '#FE2C55');
      ctx.strokeStyle = dyBorder;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = `rgba(254, 44, 85, ${(0.22 + pulse * 0.22).toFixed(2)})`;
      ctx.shadowBlur = 12;
      this._drawRoundRect(ctx, dyX, shY, shW, shH, 14);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 17.5px ${FONT_SERIF}`;
      ctx.fillText('发抖音好友链接', dyX + shW * 0.5, shY + 30);
      ctx.fillStyle = '#9CF8F4';
      ctx.font = `700 11px ${FONT_SANS}`;
      ctx.fillText('一键复制抖音约战口令', dyX + shW * 0.5, shY + 54);
      ctx.fillStyle = '#FF9EB2';
      ctx.font = `600 10px ${FONT_SANS}`;
      ctx.fillText('发抖音私信点开即战', dyX + shW * 0.5, shY + 74);
      ctx.restore();
      this._addBtn('lobby_share_dy', dyX, shY, shW, shH, () => game.shareFriendInvite('douyin'));

      // 实时连线状态与直链回显卡片
      const stY = 474, stH = 148;
      ctx.save();
      ctx.fillStyle = 'rgba(24, 17, 13, 0.94)';
      ctx.strokeStyle = 'rgba(218, 178, 96, 0.42)';
      ctx.lineWidth = 1.4;
      this._drawRoundRect(ctx, pad, stY, innerW, stH, 13);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#FFE484';
      ctx.font = `800 12px ${FONT_SANS}`;
      ctx.fillText('● 当前战局状态', pad + 14, stY + 12);

      ctx.fillStyle = '#F5EAD4';
      ctx.font = `700 12px ${FONT_SANS}`;
      const stLines = this._wrapTextLines(ctx, game.room.statusText || '准备就绪', innerW - 28, 2);
      stLines.forEach((ln, i) => ctx.fillText(ln, pad + 14, stY + 32 + i * 17));

      const guideY = stY + 72;
      ctx.fillStyle = 'rgba(216, 200, 170, 0.82)';
      ctx.font = `600 11px ${FONT_SANS}`;
      ctx.fillText('玩法说明（3 局 2 胜实时跨手机联机）：', pad + 14, guideY);
      ctx.fillText('1. 点上方「发微信/抖音链接」自动建房并复制专属直链', pad + 14, guideY + 19);
      ctx.fillText('2. 粘贴发给好友，对方点开链接选好名将点「立即应战」', pad + 14, guideY + 37);
      ctx.fillText('3. 双方瞬间同步进入 3 局 2 胜决斗，先胜 2 局夺冠！', pad + 14, guideY + 55);
      ctx.restore();

      // 底部便捷同屏双人入口
      const btmY = 636, btmH = 44;
      ctx.save();
      ctx.fillStyle = 'rgba(42, 28, 18, 0.92)';
      ctx.strokeStyle = 'rgba(220, 184, 108, 0.55)';
      ctx.lineWidth = 1.4;
      this._drawRoundRect(ctx, pad, btmY, innerW, btmH, 11);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#F2DCB0';
      ctx.font = `700 13.5px ${FONT_SANS}`;
      ctx.fillText('⚔ 两人同在身边？点此进入「双人同屏 · 3局2胜」', W * 0.5, btmY + btmH * 0.5 + 0.5);
      ctx.restore();
      this._addBtn('lobby_pvp_quick', pad, btmY, innerW, btmH, () => {
        game.setMode('pvp');
        game.openSelect();
      });
    } else {
      // =====================================================================
      // 受邀好友视角（微信/抖音点开 ?room=XXXXXX 链接自动落在这里！）
      // =====================================================================
      const hasCode = game.roomInputCode && game.roomInputCode.length >= 4;
      const fromLbl = game.room.inviteFrom === 'dy' ? '抖音好友' : game.room.inviteFrom === 'wx' ? '微信好友' : '好友';

      // 邀战信息横卡
      const invY = 108, invH = 84;
      ctx.save();
      ctx.fillStyle = hasCode ? 'rgba(18, 56, 38, 0.94)' : 'rgba(30, 20, 14, 0.94)';
      ctx.strokeStyle = hasCode ? '#88FFC0' : 'rgba(218, 178, 96, 0.45)';
      ctx.lineWidth = 1.8;
      this._drawRoundRect(ctx, pad, invY, innerW, invH, 13);
      ctx.fill();
      ctx.stroke();

      drawGeneralPortrait(ctx, g1, pad + 42, invY + 42, 28, 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = hasCode ? '#A8FFD0' : '#FFE488';
      ctx.font = `900 15px ${FONT_SERIF}`;
      ctx.fillText(hasCode ? `✓ 收到${fromLbl} 3局2胜约战！` : '输入好友分享的房间号应战', pad + 80, invY + 26);
      ctx.fillStyle = '#F5EAD4';
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillText(hasCode ? `房主名将：${g1.name} · 战场：${game.stage.name}` : '也可直接点开好友发来的微信/抖音链接自动填号', pad + 80, invY + 50, innerW - 92);
      ctx.fillStyle = '#FFE478';
      ctx.font = `800 11px ${FONT_SANS}`;
      ctx.fillText(`赛制：3 局 2 胜（先赢 2 局夺冠）`, pad + 80, invY + 69);
      ctx.restore();

      // 选出我方应战名将（右侧 P2）
      const myY = 202, myH = 74;
      ctx.save();
      ctx.fillStyle = 'rgba(32, 22, 16, 0.94)';
      ctx.strokeStyle = 'rgba(232, 194, 108, 0.55)';
      ctx.lineWidth = 1.5;
      this._drawRoundRect(ctx, pad, myY, innerW, myH, 12);
      ctx.fill();
      ctx.stroke();
      drawGeneralPortrait(ctx, g2, pad + 38, myY + 37, 25, -1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFE89E';
      ctx.font = `900 16px ${FONT_SERIF}`;
      ctx.fillText(`我方应战：${g2.name}`, pad + 72, myY + 26);
      ctx.fillStyle = '#D8C29C';
      ctx.font = `600 11px ${FONT_SANS}`;
      ctx.fillText(`${g2.era} · ${g2.weaponName}`, pad + 72, myY + 49);

      const gBtn = (id, bx, lbl, fn) => {
        ctx.fillStyle = 'rgba(72, 46, 24, 0.94)';
        ctx.strokeStyle = '#FFE488';
        ctx.lineWidth = 1.2;
        this._drawRoundRect(ctx, bx, myY + 20, 62, 34, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFDF0';
        ctx.font = `800 12px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText(lbl, bx + 31, myY + 37.5);
        this._addBtn(id, bx, myY + 20, 62, 34, fn);
      };
      gBtn('lobby_p2_prev', W - pad - 138, '◀ 换将', () => { game.p2Id = cycleGen(game.p2Id, -1); game.sfx.click(); });
      gBtn('lobby_p2_next', W - pad - 70, '换将 ▶', () => { game.p2Id = cycleGen(game.p2Id, 1); game.sfx.click(); });
      ctx.restore();

      // 超大 70px 翠金脉冲「立即应战 · 开始 3 局 2 胜！」主按钮
      const goY = 286, goH = 70;
      ctx.save();
      const goG = ctx.createLinearGradient(pad, goY, pad, goY + goH);
      if (hasCode) {
        goG.addColorStop(0, '#10B862');
        goG.addColorStop(1, '#086838');
      } else {
        goG.addColorStop(0, '#5A4A3A');
        goG.addColorStop(1, '#342A22');
      }
      ctx.fillStyle = goG;
      ctx.strokeStyle = hasCode ? '#C8FFE0' : 'rgba(196, 178, 150, 0.45)';
      ctx.lineWidth = hasCode ? 2.6 : 1.4;
      if (hasCode) {
        ctx.shadowColor = `rgba(48, 232, 136, ${(0.30 + pulse * 0.30).toFixed(2)})`;
        ctx.shadowBlur = 16;
      }
      this._drawRoundRect(ctx, pad, goY, innerW, goH, 14);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFDF5';
      ctx.font = `900 22px ${FONT_SERIF}`;
      ctx.fillText(hasCode ? `⚔ 立即应战 · 加入房号 ${game.roomInputCode}` : '请先在下方输入 6 位房间号', W * 0.5, goY + 26);
      ctx.fillStyle = hasCode ? '#D8FFE8' : '#B8A890';
      ctx.font = `700 11.5px ${FONT_SANS}`;
      ctx.fillText(hasCode ? '点击立即连线房主 · 开启 3 局 2 胜实时 1v1！' : '或直接点开微信/抖音好友链接自动填入房号', W * 0.5, goY + 51);
      ctx.restore();
      this._addBtn('lobby_join', pad, goY, innerW, goH, () => {
        game.room.joinRoom(game.roomInputCode, game.p2Id);
        game.sfx.click();
      });

      // 6 位房号显示框 + 纯 Canvas 3×4 数字键盘（手机点触超级爽！）
      const inpY = 368, inpH = 48;
      ctx.save();
      ctx.fillStyle = 'rgba(18, 12, 8, 0.92)';
      ctx.strokeStyle = '#E0B556';
      ctx.lineWidth = 1.8;
      this._drawRoundRect(ctx, pad, inpY, innerW, inpH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = game.roomInputCode ? '#FFE678' : 'rgba(210, 190, 154, 0.45)';
      ctx.font = `900 28px ${FONT_SERIF}`;
      ctx.fillText(game.roomInputCode ? game.roomInputCode.split('').join(' ') : '请输入 4~6 位房号', W * 0.5, inpY + inpH * 0.5 + 1);
      ctx.restore();

      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '清空', '0', '退格'];
      const kGap = 8, kW = (innerW - kGap * 2) / 3, kH = 46, ky0 = 426;
      keys.forEach((k, idx) => {
        const col = idx % 3, row = Math.floor(idx / 3);
        const kx = pad + col * (kW + kGap);
        const ky = ky0 + row * (kH + kGap);
        ctx.save();
        ctx.fillStyle = 'rgba(46, 34, 24, 0.94)';
        ctx.strokeStyle = 'rgba(218, 178, 96, 0.46)';
        ctx.lineWidth = 1.4;
        this._drawRoundRect(ctx, kx, ky, kW, kH, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FAF0DA';
        ctx.font = `800 18px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(k, kx + kW * 0.5, ky + kH * 0.5 + 1);
        ctx.restore();
        this._addBtn(`kp_${k}`, kx, ky, kW, kH, () => {
          if (k === '清空') game.roomInputCode = '';
          else if (k === '退格') game.roomInputCode = game.roomInputCode.slice(0, -1);
          else if (game.roomInputCode.length < 6) game.roomInputCode += k;
          game.sfx.click();
        });
      });

      // 底部实时连线状态
      const fY = 656;
      ctx.save();
      ctx.fillStyle = 'rgba(24, 17, 13, 0.90)';
      ctx.strokeStyle = 'rgba(218, 178, 96, 0.36)';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, pad, fY, innerW, 56, 10);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFE496';
      ctx.font = `700 12px ${FONT_SANS}`;
      const rLines = this._wrapTextLines(ctx, game.room.statusText || '输入房号后点击「立即应战」', innerW - 24, 2);
      rLines.forEach((ln, i) => ctx.fillText(ln, W * 0.5, fY + (rLines.length === 1 ? 28 : 19 + i * 18)));
      ctx.restore();
    }
  }

  _renderLobby(ctx, game) {
    // 桌面横屏好友约战 3局2胜大厅（竖屏走上方 _renderLobbyPortrait）
    ctx.fillStyle = 'rgba(18, 13, 10, 0.80)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Header + 醒目左上角大号暖铜鎏金「◀ 返回」键
    this._drawBackButton(ctx, 'lobby_back', 42, 26, 128, 48, `◀ ${t('back')}`, () => {
      if (game.room.status !== 'connected' && game.mode === 'online') {
        game.mode = 'ai';
      }
      game.screen = 'title';
      game.sfx.click();
    }, 19);

    ctx.save();
    ctx.fillStyle = '#F3E5C8';
    ctx.font = `900 40px ${FONT_SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText('好友约战 · 3局2胜', 196, 68);
    this._drawSeal(ctx, 562, 54, 34, '战');
    ctx.restore();

    // Left Card: Host / Create Room + WeChat & Douyin Invite
    const lx = 86, ly = 128, lw = 516, lh = 468;
    ctx.save();
    ctx.fillStyle = 'rgba(28, 21, 16, 0.94)';
    ctx.strokeStyle = 'rgba(212, 165, 68, 0.55)';
    ctx.lineWidth = 2.4;
    this._drawRoundRect(ctx, lx, ly, lw, lh, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F5E4BE';
    ctx.font = `bold 26px ${FONT_SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText('开设战局 · 发微信/抖音链接（3局2胜）', lx + 34, ly + 50);

    const g1 = GENERAL_MAP[game.p1Id];
    drawGeneralPortrait(ctx, g1, lx + 86, ly + 132, 44, 1);
    ctx.fillStyle = '#FAF0DA';
    ctx.font = `bold 24px ${FONT_SERIF}`;
    ctx.fillText(`出战名将：${g1.name}`, lx + 148, ly + 120);
    ctx.fillStyle = '#D4AF62';
    ctx.font = `500 16px ${FONT_SANS}`;
    ctx.fillText(`战场：${game.stage.name}  ·  先胜2局夺魁`, lx + 148, ly + 152);

    // Room code display box
    ctx.fillStyle = 'rgba(18, 12, 8, 0.85)';
    ctx.strokeStyle = '#E0B556';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, lx + 34, ly + 196, lw - 68, 84, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#C9B58C';
    ctx.font = `500 14px ${FONT_SANS}`;
    ctx.fillText('6 位对战房号（点发链接自动创建）', lx + lw * 0.5, ly + 220);
    ctx.fillStyle = '#FFE484';
    ctx.font = `900 38px ${FONT_SERIF}`;
    ctx.fillText(game.room.roomCode || '------', lx + lw * 0.5, ly + 258);

    // Buttons: 发微信链接 & 发抖音链接
    const b1x = lx + 34, b1y = ly + 302, bw = (lw - 84) * 0.5;
    ctx.fillStyle = '#188848';
    ctx.strokeStyle = '#8FE8BE';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, b1x, b1y, bw, 56, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#F5FFF9';
    ctx.font = `bold 19px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('发微信好友链接', b1x + bw * 0.5, b1y + 29);
    this._addBtn('lobby_share_wx', b1x, b1y, bw, 56, () => {
      game.shareFriendInvite('wechat');
      game.sfx.click();
    });

    const b2x = b1x + bw + 16;
    ctx.fillStyle = '#1C1428';
    ctx.strokeStyle = '#38F2EE';
    this._drawRoundRect(ctx, b2x, b1y, bw, 56, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFF0F5';
    ctx.fillText('发抖音好友链接', b2x + bw * 0.5, b1y + 29);
    this._addBtn('lobby_share_dy', b2x, b1y, bw, 56, () => {
      game.shareFriendInvite('douyin');
      game.sfx.click();
    });

    // Status message line
    ctx.fillStyle = '#E0C07A';
    ctx.font = `500 15px ${FONT_SANS}`;
    ctx.fillText(game.room.statusText, lx + lw * 0.5, ly + 402);
    ctx.fillStyle = '#9FE8B8';
    ctx.font = `500 13px ${FONT_SANS}`;
    ctx.fillText('好友在微信或抖音点开链接后选将点「立即应战」即秒连开打', lx + lw * 0.5, ly + 432);
    ctx.restore();

    // Right Card: Join by Room Code (6-digit)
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
    ctx.fillText('输入房号 · 应战入场（3局2胜）', rx + 34, ry + 52);

    // Code readout
    ctx.fillStyle = 'rgba(18, 12, 8, 0.85)';
    ctx.strokeStyle = '#D4A544';
    ctx.lineWidth = 2;
    this._drawRoundRect(ctx, rx + 34, ry + 94, rw - 68, 64, 10);
    ctx.fill(); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = game.roomInputCode ? '#FFE484' : 'rgba(200, 182, 148, 0.5)';
    ctx.font = `900 32px ${FONT_SERIF}`;
    ctx.fillText(game.roomInputCode || '请输入 6 位房号', rx + rw * 0.5, ry + 127);

    // Keypad 3x4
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
        else if (game.roomInputCode.length < 6) game.roomInputCode += k;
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
    ctx.fillText('加入好友房间 · 3局2胜', jbx + jbw * 0.5, jby + 25);
    this._addBtn('lobby_join', jbx, jby, jbw, 48, () => {
      game.room.joinRoom(game.roomInputCode, game.p2Id);
      game.sfx.click();
    });
    ctx.restore();

    // Footer tip
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(232, 220, 196, 0.78)';
    ctx.font = `500 15px ${FONT_SANS}`;
    ctx.fillText('已内置实时暗号通道 · 微信/抖音互发直链跨手机即点即打 · 商用亦可切至自建 server/relay.mjs', 640, 650);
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

    // Battle top HUD (hidden during Samurai-Shodown entrance acts 1-3, shown seamlessly at banter/start)
    const hideHudForCinema = game.phase === 'entrance' && (game.introElapsed || 0) < 4.10;
    if (!hideHudForCinema) {
      this._renderBattleHUD(ctx, game);
    }

    // Virtual mobile / WeChat touch controls
    this._renderTouchControls(ctx, game);

    // 侍魂2 风格水墨挥毫「第一局 / 决胜负！」开战大印横幅
    if (game.bannerText) {
      const en = isEn();
      const isFightCall = game.bannerText === '决胜负！' || game.bannerText === '开战!' || game.bannerText === 'FIGHT!';
      ctx.save();
      const bg = ctx.createLinearGradient(0, 232, 0, 396);
      bg.addColorStop(0, 'rgba(12, 8, 6, 0)');
      bg.addColorStop(0.18, isFightCall ? 'rgba(64, 14, 10, 0.80)' : 'rgba(18, 12, 8, 0.76)');
      bg.addColorStop(0.82, isFightCall ? 'rgba(42, 10, 8, 0.80)' : 'rgba(18, 12, 8, 0.76)');
      bg.addColorStop(1, 'rgba(12, 8, 6, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 232, WORLD.width, 164);

      ctx.strokeStyle = isFightCall ? '#FFE484' : 'rgba(224, 178, 86, 0.82)';
      ctx.lineWidth = isFightCall ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.moveTo(140, 256); ctx.lineTo(WORLD.width - 140, 256);
      ctx.moveTo(140, 376); ctx.lineTo(WORLD.width - 140, 376);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${isFightCall ? (en ? 76 : 88) : (en ? 62 : 74)}px ${FONT_SERIF}`;
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#180A06';
      ctx.strokeText(game.bannerText, 640, 304, 620);
      ctx.fillStyle = isFightCall ? '#FFF4CE' : '#FFE69A';
      ctx.shadowColor = isFightCall ? 'rgba(255, 112, 48, 0.75)' : 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 18;
      ctx.fillText(game.bannerText, 640, 304, 620);
      ctx.shadowBlur = 0;

      // 右侧朱砂大印压阵
      this._drawSeal(ctx, isFightCall ? 878 : 834, 300, isFightCall ? 56 : 46, isFightCall ? (en ? 'GO' : '决') : (en ? 'R' : '合'), isFightCall ? '#C42822' : '#9E2A24');

      ctx.fillStyle = '#F5DFAD';
      ctx.font = `700 22px ${FONT_SERIF}`;
      ctx.fillText(game.bannerSub, 640, 356, 860);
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

    // 侍魂2 风格横屏剑戟映画入场（宽银幕黑边 + 竖排书法 + 双雄亮兵拔刃寒芒 + 墨锋斜切眼神杀气对峙）
    if (game.phase === 'entrance' && !game.isPortraitMode) {
      this._renderSamuraiEntrance(ctx, game, 0, 0, WORLD.width, WORLD.height, 1, 0, false);
    }

    // 拳皇98 风格慢动作烈闪 + 古风「破阵！/绝杀破阵！」终结爆字（横屏）
    if (game.phase === 'roundEnd' && !game.isPortraitMode && game.koFlash && !game.paused) {
      this._renderKoFinishOverlay(ctx, game, 0, 0, WORLD.width, WORLD.height);
    }

    // All-3-Tier Post-Battle Victory & Defeat Dialogue Theater (横屏嘴边跟随发言；竖屏由原生全屏 _renderPortraitRoundEndDialogue 渲染)
    if (game.phase === 'roundEnd' && !game.isPortraitMode && game.victoryTier && game.victoryTier.endDialogue && game.matchWinner) {
      const vt = game.victoryTier;
      const rel = game.roundEndElapsed || 0;
      const winner = game.matchWinner;
      const loser = winner === game.fighters[0] ? game.fighters[1] : game.fighters[0];
      const [winLine, loseLine] = vt.endDialogue;
      const hpPctNum = Math.max(1, Math.round((vt.hpPct || 0) * 100));

      // 慢动作破阵 + 归位完成后显示顶部古风战绩铭牌
      const enEnd = isEn();
      if (rel >= 1.20) {
        ctx.save();
        const badgeW = enEnd ? 430 : 380, badgeH = 44, badgeX = 640 - badgeW * 0.5, badgeY = 114;
        ctx.fillStyle = 'rgba(20, 14, 10, 0.90)';
        ctx.strokeStyle = vt.color;
        ctx.lineWidth = 2.4;
        this._drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 22);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = vt.color;
        ctx.font = `900 ${enEnd ? 19 : 22}px ${FONT_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const endBadgeTxt = enEnd
          ? `[${vt.label}] ${generalDisplayName(winner.data)} Wins · ${hpPctNum}% HP`
          : `【${vt.label}】 ${winner.data.name} 胜 · 余力 ${hpPctNum}%`;
        ctx.fillText(endBadgeTxt, 640, badgeY + 23, badgeW - 24);
        ctx.restore();
      }

      const drawEndMouthCard = (fighter, text, isWinner, active, fadeProg) => {
        const isLeft = fighter.slot === 0;
        const roleTag = enEnd
          ? (isWinner
            ? (vt.id === 'crush' ? 'Dominant' : vt.id === 'narrow' ? 'Clutch Win' : 'Victor')
            : (vt.id === 'crush' ? 'Humbled' : 'Defeated'))
          : (isWinner
            ? (vt.id === 'crush' ? '威震三军' : vt.id === 'narrow' ? '险中求胜' : '凯旋胜者')
            : (vt.id === 'crush' ? '败者叹服' : vt.id === 'narrow' ? '惜败回应' : '败者回应'));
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

      // 待慢动作破阵 + 归位动画（0.92~1.40s）完成后，分别在左右人物嘴边发言！
      const winStart = 1.40;
      const loseStart = 2.60;
      const winnerActive = rel >= winStart && rel < loseStart;
      const loserActive = rel >= loseStart;
      if (rel >= winStart && winLine) drawEndMouthCard(winner, winLine, true, winnerActive, (rel - winStart) / 0.24);
      if (rel >= loseStart && loseLine) drawEndMouthCard(loser, loseLine, false, loserActive, (rel - loseStart) / 0.24);

      // Skip to Result Card button
      if (rel >= 1.25) {
        ctx.save();
        ctx.fillStyle = 'rgba(26, 18, 12, 0.90)';
        ctx.strokeStyle = 'rgba(232, 188, 96, 0.85)';
        ctx.lineWidth = 1.8;
        this._drawRoundRect(ctx, 1094, 654, 148, 42, 21);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFE89E';
        ctx.font = `700 16px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isEn() ? 'Results →' : '查看战报 →', 1168, 675);
        ctx.restore();
        this._addBtn('skip_round_end', 1094, 654, 148, 42, () => game.skipRoundEnd());
      }
    }

    // Pause overlay（横屏专用；竖屏由原生高清大号居中暂停弹窗绘制，避免缩成小框）
    if (game.paused && !game.isPortraitMode) {
      const en = isEn();
      ctx.save();
      ctx.fillStyle = 'rgba(12, 8, 6, 0.80)';
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);
      ctx.fillStyle = 'rgba(26, 18, 13, 0.96)';
      ctx.strokeStyle = '#FFE484';
      ctx.lineWidth = 3;
      this._drawRoundRect(ctx, 410, 88, 460, 560, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFE89E';
      ctx.font = `900 ${en ? 42 : 50}px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(en ? 'PAUSED' : '休战暂歇', 640, 148);

      // 横屏并排双音频独立开关
      const lSwitches = [
        { id: 'pause_bgm_toggle', x: 470, on: !game.sfx.bgmMuted, label: en ? (game.sfx.bgmMuted ? '🎵 BGM: OFF' : '🎵 BGM: ON') : (game.sfx.bgmMuted ? '🎵 音乐：关' : '🎵 音乐：开'), fn: () => game.sfx.toggleBgmMute() },
        { id: 'pause_sfx_toggle', x: 648, on: !game.sfx.sfxMuted, label: en ? (game.sfx.sfxMuted ? '⚔ SFX: OFF' : '⚔ SFX: ON') : (game.sfx.sfxMuted ? '⚔ 音效：关' : '⚔ 音效：开'), fn: () => { game.sfx.toggleSfxMute(); if (!game.sfx.sfxMuted) game.sfx.click(); } },
      ];
      lSwitches.forEach((sw) => {
        ctx.fillStyle = sw.on ? 'rgba(22, 108, 72, 0.94)' : 'rgba(56, 40, 32, 0.94)';
        ctx.strokeStyle = sw.on ? '#88FFC0' : 'rgba(200, 178, 146, 0.55)';
        ctx.lineWidth = 2;
        this._drawRoundRect(ctx, sw.x, 194, 162, 50, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = sw.on ? '#F6FFF9' : '#CFC0A8';
        ctx.font = `800 ${en ? 16 : 18}px ${FONT_SANS}`;
        ctx.fillText(sw.label, sw.x + 81, 220);
        this._addBtn(sw.id, sw.x, 194, 162, 50, sw.fn);
      });

      const btns = [
        { id: 'resume', label: en ? '▶ Resume Battle' : '▶ 继续激战', y: 266, bg: '#C42E24', border: '#FFE88E', fn: () => { game.setPaused(false); game.sfx.click(); } },
        { id: 'restart', label: en ? '↻ Restart Match' : '↻ 重开对决', y: 344, bg: '#4E341C', border: '#E8BE68', fn: () => { game.setPaused(false); game.runWithMidgameAd(() => game.startMatch()); } },
        { id: 'quit', label: en ? '◀ Warrior Select' : '◀ 返回点将', y: 422, bg: '#7A3214', border: '#FFE88E', fn: () => { game.setPaused(false); game.openSelect(); } },
        { id: 'home', label: en ? '⌂ Main Menu' : '⌂ 返回首页', y: 500, bg: '#5C2612', border: '#F2C872', fn: () => { game.returnToTitle(); } },
      ];
      btns.forEach((b) => {
        ctx.fillStyle = b.bg;
        ctx.strokeStyle = b.border;
        ctx.lineWidth = 2.4;
        this._drawRoundRect(ctx, 470, b.y, 340, 62, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF9E8';
        ctx.font = `900 ${en ? 22 : 24}px ${FONT_SANS}`;
        ctx.fillText(b.label, 640, b.y + 32);
        this._addBtn(`pause_${b.id}`, 470, b.y, 340, 62, b.fn);
      });
      ctx.restore();
    }
  }

  _renderCutIn(ctx, cutIn) {
    const en = isEn();
    const f = cutIn.fighter;
    const p = cutIn.timer / cutIn.maxTimer;
    const alpha = Math.min(1, p * 3.2);
    const dir = f.slot === 0 ? 1 : -1;
    const enProf = en ? generalProfileEn(f.data) : null;
    ctx.save();
    if (this.isPortrait) ctx.translate(0, 326);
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
    const sealText = en ? 'ULT' : (f.data.titleSeal || (f.data.name ? f.data.name[0] : '武'));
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
    ctx.font = `900 ${en ? 24 : 44}px ${en ? FONT_SANS : FONT_SERIF}`;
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
    ctx.font = `900 ${en ? 54 : 72}px ${FONT_SERIF}`;
    ctx.fillText(en ? (enProf.ult || 'ULTIMATE') : f.data.skills.ult.name, 640, 274, 580);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#FFF2D6';
    ctx.font = `600 ${en ? 22 : 25}px ${FONT_SERIF}`;
    ctx.fillText(en ? `${generalDisplayName(f.data)} · ${enProf.title}` : `“${f.data.skills.ult.quote}”`, 640, 338, 600);
    ctx.restore();
  }

  // 竖屏入口：直接复用统一「侍魂2 风格剑戟映画入场」渲染器
  _renderPortraitEntrance(ctx, game, stageX, stageW, viewH, hudScale, hudTop) {
    this._renderSamuraiEntrance(ctx, game, stageX, 0, stageW, viewH, hudScale, hudTop, true);
  }

  // 侍魂2（真侍魂）风格一镜到底剑戟映画入场（竖屏/横屏双适配）：
  // 0.00~1.30 电影宽银幕黑边 + 竖排毛笔古战场名 + 朱砂方印 + 场边观战名将轻盈铭签
  // 1.30~2.90 真实战场双雄踏阵 + 18将专属历史亮兵起手式 + 拔刃十字寒芒
  // 2.90~4.10 墨锋斜切双雄新画风高清眼神杀气对峙 + 竖排毛笔姓名与朱红印
  // 4.10~5.85 刀光收归实战 + 双雄嘴边短促喝阵 -> 「第一局 · 决胜负！」
  _renderSamuraiEntrance(ctx, game, x0, y0, W, H, hudScale, hudTop, isPort) {
    const en = isEn();
    const [f0, f1] = game.fighters;
    const f0En = en ? generalProfileEn(f0.data) : null;
    const f1En = en ? generalProfileEn(f1.data) : null;
    const el = game.introElapsed || 0;
    const cx = x0 + W * 0.5;
    const cy = y0 + H * 0.5;
    const safeTop = isPort ? Math.max(this.safe.top || 0, 0) : 0;
    const safeBot = isPort ? Math.max(this.safe.bottom || 0, 0) : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, W, H);
    ctx.clip();

    // 1. 黑泽明/侍魂2 经典上下电影宽银幕黑边（0~0.32s平滑压出，4.10~4.55s干脆收起！）
    const barOpen = el < 0.32 ? el / 0.32 : el < 4.10 ? 1 : Math.max(0, 1 - (el - 4.10) / 0.42);
    const barEase = 1 - Math.pow(1 - barOpen, 3);
    const topBarH = Math.round((isPort ? Math.max(66, H * 0.105) : 78) * barEase);
    const botBarH = Math.round((isPort ? Math.max(76, H * 0.125) : 78) * barEase);

    // 柔和四角电影暗角，衬托真实古战场风貌（不糊任何背景、无生硬方框）
    const vig = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.28, cx, cy, Math.max(W, H) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(6, 4, 3, 0.46)');
    ctx.fillStyle = vig;
    ctx.fillRect(x0, y0, W, H);

    // 飘逸古风斜掠落叶/墨尘（侍魂2 战前静谧杀气呼吸感）
    ctx.save();
    for (let i = 0; i < 10; i++) {
      const sp = ((game.globalTime * (85 + (i % 4) * 26) + i * 97) % (W + 80)) - 40;
      const lx = x0 + W - sp;
      const ly = y0 + H * (0.22 + (i % 5) * 0.12) + Math.sin(game.globalTime * 2.8 + i) * 18;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(game.globalTime * 2.4 + i);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(232, 186, 98, 0.55)' : 'rgba(196, 78, 44, 0.52)';
      ctx.beginPath();
      ctx.ellipse(0, 0, isPort ? 5.5 : 8, isPort ? 2.2 : 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 辅助：竖排毛笔书法绘制
    const drawVerticalCalligraphy = (text, vx, vy, fontSize, fillCol, strokeCol) => {
      ctx.save();
      ctx.font = `900 ${fontSize}px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const step = fontSize * 1.12;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const py = vy + i * step;
        if (strokeCol) {
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = Math.max(3, fontSize * 0.16);
          ctx.strokeText(ch, vx, py);
        }
        ctx.fillStyle = fillCol;
        ctx.fillText(ch, vx, py);
      }
      ctx.restore();
    };

    if (el < 1.35) {
      // 第 1 段（0.00~1.30s）：古战场全景 + 竖排毛笔落字 + 朱砂方印 + 观战名将轻盈铭签
      const p = el / 1.30;
      const fade = Math.max(0, Math.min(1, p < 0.22 ? p / 0.22 : p > 0.84 ? (1 - p) / 0.16 : 1));
      ctx.save();
      ctx.globalAlpha = fade;
      const stageName = game.stage ? stageDisplayName(game.stage) : (en ? 'Ancient Arena' : '古战场');
      const wId = game.weather || getStageDefaultWeather(game.stage);
      const wt = WEATHER_TYPES[wId] || WEATHER_TYPES.sunny;
      const wtName = en ? weatherDisplayName(wId, wt.name) : wt.name;

      if (en) {
        const bW = Math.min(W - 36, isPort ? 280 : 420);
        const bH = isPort ? 56 : 70;
        const bx = cx - bW * 0.5;
        const by = topBarH + (isPort ? 22 : 34);
        ctx.fillStyle = 'rgba(12, 8, 6, 0.58)';
        ctx.strokeStyle = 'rgba(229, 190, 110, 0.65)';
        ctx.lineWidth = 1.5;
        this._drawRoundRect(ctx, bx, by, bW, bH, 10);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFF4D6';
        ctx.font = `900 ${isPort ? 20 : 28}px ${FONT_SERIF}`;
        ctx.fillText(stageName.toUpperCase(), cx, by + bH * 0.42, bW - 24);
        ctx.fillStyle = '#FFE494';
        ctx.font = `700 ${isPort ? 11 : 14}px ${FONT_SANS}`;
        ctx.fillText(`${wt.icon} ${wtName}`, cx, by + bH * 0.78);
      } else {
        const vx = isPort ? (x0 + W - 46) : (x0 + W - 96);
        const vy = isPort ? (topBarH + 54) : (topBarH + 76);
        const fz = isPort ? 30 : 44;

        // 淡墨宣纸竖条衬底
        ctx.fillStyle = 'rgba(12, 8, 6, 0.46)';
        ctx.fillRect(vx - fz * 0.85, vy - fz * 0.72, fz * 1.7, stageName.length * fz * 1.12 + fz * 1.45);
        ctx.strokeStyle = 'rgba(229, 190, 110, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(vx - fz * 0.85, vy - fz * 0.72, fz * 1.7, stageName.length * fz * 1.12 + fz * 1.45);

        drawVerticalCalligraphy(stageName, vx, vy, fz, '#FFF4D6', '#160B06');
        this._drawSeal(ctx, vx, vy + stageName.length * fz * 1.12 + 12, isPort ? 24 : 32, (game.stage && game.stage.sealChar) || '战', '#B82822');
      }

      // 左侧小字：天时气象与观战名将（含同朝代助威）
      const guests = game.spectators || [];
      const assists = game.spectatorAssists || [];
      const metaX = isPort ? (x0 + 24) : (x0 + 64);
      const metaY = isPort ? (topBarH + (en ? 88 : 28)) : (topBarH + 44);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      if (!en) {
        ctx.fillStyle = '#FFE494';
        ctx.font = `700 ${isPort ? 12.5 : 16}px ${FONT_SERIF}`;
        ctx.fillText(`天时 · ${wt.icon} ${wtName}`, metaX, metaY);
      }
      if (guests.length >= 2) {
        ctx.fillStyle = 'rgba(242, 228, 198, 0.88)';
        ctx.font = `600 ${isPort ? 11 : 14.5}px ${FONT_SANS}`;
        const guestLine = en
          ? `Spectators: ${generalDisplayName(guests[0])} · ${generalDisplayName(guests[1])}`
          : `观战名将：${guests[0].name} · ${guests[1].name}`;
        ctx.fillText(guestLine, metaX, metaY + (en ? 0 : (isPort ? 20 : 26)), W - 48);
        const activeAss = assists.filter(Boolean);
        if (activeAss.length > 0) {
          ctx.fillStyle = '#FFD25A';
          ctx.font = `700 ${isPort ? 11 : 14}px ${FONT_SANS}`;
          ctx.fillText(
            en ? '★ Same-Dynasty Cheer Boost Active!' : `★ 同朝助威：${activeAss.map((a) => `${a.dynastyLabel}军威加成`).join(' / ')}`,
            metaX,
            metaY + (en ? 18 : (isPort ? 38 : 48)),
            W - 48
          );
        }
      }
      ctx.restore();
    } else if (el < 2.90) {
      // 第 2 段（1.30~2.90s）：真实战场双雄踏阵亮兵 + 极简毛笔名号浮印（把画面主角完全还给双雄动作！）
      const p = (el - 1.30) / 1.60;
      const fade = Math.max(0, Math.min(1, p < 0.16 ? p / 0.16 : p > 0.88 ? (1 - p) / 0.12 : 1));
      ctx.save();
      ctx.globalAlpha = fade;
      const padX = isPort ? 18 : 54;
      const tagY = topBarH + (isPort ? 18 : 26);

      // 左侧 P1 名号 + 神兵
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `900 ${isPort ? (en ? 19 : 22) : 34}px ${FONT_SERIF}`;
      ctx.strokeStyle = '#140A06';
      ctx.lineWidth = isPort ? 4 : 6;
      const n0 = generalDisplayName(f0.data);
      const n1 = generalDisplayName(f1.data);
      ctx.strokeText(n0, x0 + padX, tagY);
      ctx.fillStyle = '#FFE488';
      ctx.fillText(n0, x0 + padX, tagY);
      ctx.fillStyle = '#E8D8B8';
      ctx.font = `600 ${isPort ? 10.5 : 15}px ${FONT_SANS}`;
      ctx.fillText(en ? `${f0En.title} · ${f0En.weapon}` : `${f0.data.courtesy || ''} · ${f0.data.weaponName}`, x0 + padX, tagY + (isPort ? 26 : 40), W * 0.46);

      // 右侧 P2 名号 + 神兵
      ctx.textAlign = 'right';
      ctx.font = `900 ${isPort ? (en ? 19 : 22) : 34}px ${FONT_SERIF}`;
      ctx.strokeText(n1, x0 + W - padX, tagY);
      ctx.fillStyle = '#FF9074';
      ctx.fillText(n1, x0 + W - padX, tagY);
      ctx.fillStyle = '#E8D8B8';
      ctx.font = `600 ${isPort ? 10.5 : 15}px ${FONT_SANS}`;
      ctx.fillText(en ? `${f1En.weapon} · ${f1En.title}` : `${f1.data.weaponName} · ${f1.data.courtesy || ''}`, x0 + W - padX, tagY + (isPort ? 26 : 40), W * 0.46);
      ctx.restore();
    } else if (el < 4.10) {
      // 第 3 段（2.90~4.10s）：侍魂2 灵魂桥段 —— 墨锋斜切双雄新画风高清眼神杀气对峙！
      const p = (el - 2.90) / 1.20;
      const slam = Math.min(1, p / 0.18);
      const slamEase = 1 - Math.pow(1 - slam, 4);
      const outFade = p > 0.84 ? Math.max(0, (1 - p) / 0.16) : 1;

      const art0 = getSkinnedHeroArt(f0.data);
      const art1 = getSkinnedHeroArt(f1.data);
      const bandTop = topBarH + (isPort ? H * 0.11 : H * 0.08);
      const bandBot = H - botBarH - (isPort ? H * 0.11 : H * 0.08);
      const bandMid = (bandTop + bandBot) * 0.5;
      const slant = isPort ? 44 : 92;

      ctx.save();
      ctx.globalAlpha = outFade;

      // 暗红墨云速线底幕
      ctx.fillStyle = 'rgba(10, 6, 5, 0.78)';
      ctx.fillRect(x0, bandTop - 16, W, (bandBot - bandTop) + 32);

      const drawEyeStrip = (artImg, gen, isFirst) => {
        const gEn = en ? generalProfileEn(gen) : null;
        ctx.save();
        ctx.beginPath();
        if (isPort) {
          if (isFirst) {
            ctx.moveTo(x0, bandTop);
            ctx.lineTo(x0 + W, bandTop);
            ctx.lineTo(x0 + W, bandMid - slant * 0.55);
            ctx.lineTo(x0, bandMid + slant * 0.55);
          } else {
            ctx.moveTo(x0, bandMid + slant * 0.55 + 6);
            ctx.lineTo(x0 + W, bandMid - slant * 0.55 + 6);
            ctx.lineTo(x0 + W, bandBot);
            ctx.lineTo(x0, bandBot);
          }
        } else {
          if (isFirst) {
            ctx.moveTo(x0, bandTop);
            ctx.lineTo(cx + slant, bandTop);
            ctx.lineTo(cx - slant, bandBot);
            ctx.lineTo(x0, bandBot);
          } else {
            ctx.moveTo(cx + slant + 8, bandTop);
            ctx.lineTo(x0 + W, bandTop);
            ctx.lineTo(x0 + W, bandBot);
            ctx.lineTo(cx - slant + 8, bandBot);
          }
        }
        ctx.closePath();
        ctx.clip();

        // 能量暗底
        const gCol = isFirst ? 'rgba(130, 82, 22, 0.88)' : 'rgba(128, 30, 22, 0.88)';
        const bg = ctx.createLinearGradient(x0, bandTop, x0 + W, bandBot);
        bg.addColorStop(0, '#120B08');
        bg.addColorStop(0.55, gCol);
        bg.addColorStop(1, '#120B08');
        ctx.fillStyle = bg;
        ctx.fillRect(x0, bandTop, W, bandBot - bandTop);

        // 狂涌水墨速度线
        ctx.strokeStyle = isFirst ? 'rgba(255, 224, 130, 0.16)' : 'rgba(255, 130, 100, 0.16)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 12; k++) {
          const ly = bandTop + ((k * 37 + game.globalTime * 120) % (bandBot - bandTop));
          ctx.beginPath();
          ctx.moveTo(x0, ly);
          ctx.lineTo(x0 + W, ly - (isFirst ? 18 : -18));
          ctx.stroke();
        }

        // 聚焦眼部与英武上半身的高清皮肤原画（带猛烈滑入惯性！）
        const slideOffset = (1 - slamEase) * (isFirst ? -120 : 120);
        if (artImg) {
          const iw = artImg.naturalWidth || artImg.width || 0;
          const ih = artImg.naturalHeight || artImg.height || 0;
          if (artImg.complete !== false && iw > 0 && ih > 0) {
            const focus = HERO_FACE_FOCUS[gen.id] || { cx: 0.5, cy: 0.34, span: 0.42 };
            const boxW = Math.max(10, isPort ? W : W * 0.58);
            const boxH = Math.max(10, isPort ? (bandBot - bandTop) * 0.56 : (bandBot - bandTop));
            const bx = isPort ? x0 : (isFirst ? x0 : cx - slant * 0.6);
            const by = isPort ? (isFirst ? bandTop : bandMid - slant * 0.45) : bandTop;
            let cropW = iw * 0.86;
            let cropH = cropW * (boxH / boxW);
            if (cropH > ih) {
              cropH = ih;
              cropW = Math.min(iw, cropH * (boxW / boxH));
            }
            cropW = Math.max(1, Math.min(iw, cropW));
            cropH = Math.max(1, Math.min(ih, cropH));
            const sx = Math.max(0, Math.min(iw - cropW, iw * focus.cx - cropW * 0.5));
            const sy = Math.max(0, Math.min(ih - cropH, ih * (focus.cy + 0.02) - cropH * 0.45));
            ctx.save();
            ctx.translate(bx + boxW * 0.5 + slideOffset, by + boxH * 0.5);
            if (!isFirst) ctx.scale(-1, 1);
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(artImg, sx, sy, cropW, cropH, -boxW * 0.54, -boxH * 0.54, boxW * 1.08, boxH * 1.08);
            ctx.restore();
          }
        }
        // 内侧暗墨压边，保证毛笔大名清晰锐利
        const sideShade = ctx.createLinearGradient(isFirst ? x0 : x0 + W, 0, isFirst ? x0 + W * 0.55 : x0 + W * 0.45, 0);
        sideShade.addColorStop(0, 'rgba(8, 5, 4, 0.78)');
        sideShade.addColorStop(1, 'rgba(8, 5, 4, 0)');
        ctx.fillStyle = sideShade;
        ctx.fillRect(x0, bandTop, W, bandBot - bandTop);

        // 毛笔大名 + 称号神兵
        const nameX = isFirst ? (x0 + (isPort ? 22 : 44)) : (x0 + W - (isPort ? 22 : 44));
        const nameY = isPort
          ? (isFirst ? bandTop + 42 : bandBot - 52)
          : (isFirst ? bandTop + 62 : bandBot - 82);
        const dispN = generalDisplayName(gen);
        ctx.textAlign = isFirst ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        ctx.font = `900 ${isPort ? (en ? 26 : 34) : (en ? 42 : 52)}px ${FONT_SERIF}`;
        ctx.strokeStyle = '#120806';
        ctx.lineWidth = isPort ? 6 : 8;
        ctx.strokeText(dispN, nameX + slideOffset * 0.4, nameY);
        ctx.fillStyle = isFirst ? '#FFE68A' : '#FF9A7E';
        ctx.fillText(dispN, nameX + slideOffset * 0.4, nameY);

        ctx.font = `700 ${isPort ? 11.5 : 17}px ${en ? FONT_SANS : FONT_SERIF}`;
        ctx.fillStyle = '#F6E8CC';
        ctx.fillText(
          en ? `${gEn.title} · ${gEn.weapon}` : `${gen.courtesy || '名将'} · ${gen.weaponName}`,
          nameX + slideOffset * 0.4,
          nameY + (isPort ? 26 : 38),
          W * 0.78
        );
        ctx.restore();
      };

      drawEyeStrip(art0, f0.data, true);
      drawEyeStrip(art1, f1.data, false);

      // 中央雪白鎏金斜劈墨锋刀光！
      ctx.save();
      ctx.strokeStyle = '#FFFDF0';
      ctx.shadowColor = '#FFE27A';
      ctx.shadowBlur = 18;
      ctx.lineWidth = (isPort ? 4.5 : 6.5) * (0.7 + 0.5 * (1 - slam));
      ctx.beginPath();
      if (isPort) {
        ctx.moveTo(x0, bandMid + slant * 0.55 + 3);
        ctx.lineTo(x0 + W, bandMid - slant * 0.55 + 3);
      } else {
        ctx.moveTo(cx + slant + 4, bandTop);
        ctx.lineTo(cx - slant + 4, bandBot);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 中央朱砂大印猛烈砸落
      const sealS = 1.65 - 0.65 * slamEase;
      ctx.translate(cx, isPort ? bandMid : cy);
      ctx.scale(sealS, sealS);
      this._drawSeal(ctx, 0, 0, isPort ? 52 : 70, en ? 'VS' : '决', '#C4261E');
      ctx.restore();

      ctx.restore();
    } else if (el >= 4.20 && game.introDialogue) {
      // 第 4 段（4.20~5.85s）：刀光收归真实战场，双雄嘴边短促喝阵交锋！
      const p1Active = el >= 4.20 && el < 5.02;
      const p2Active = el >= 5.02;
      const wt = isPort ? (this._worldTransform || { scale: 1, ox: x0, oy: 0 }) : { scale: 1, ox: 0, oy: 0 };
      const highestHeadY = wt.oy + (Math.min(f0.y, f1.y) - 166) * wt.scale;
      const sanitizeEnLine = (line, isFirst) => {
        if (!en) return line;
        if (!/[\u4e00-\u9fff]/.test(line || '')) return line;
        return isFirst ? 'Draw your blade — let us test our steel!' : 'Come! Show me the strength of a legend!';
      };
      const drawBanter = (fighter, text, isLeft, active, fadeProg) => {
        const mouthX = wt.ox + (fighter.x + (isLeft ? 14 : -14)) * wt.scale;
        const mouthY = wt.oy + (fighter.y - 122) * wt.scale;
        const yShift = isLeft ? (p2Active ? (isPort ? -82 : -52) : 0) : 0;
        this._drawMouthSpeechBubble(ctx, {
          mouthX,
          mouthY,
          fighter,
          subtitle: en ? generalProfileEn(fighter.data).title : (fighter.data.courtesy || '名将'),
          text: sanitizeEnLine(text, isLeft),
          isLeft,
          active,
          fadeProg,
          boundsX: x0,
          boundsW: W,
          minTopY: isPort ? Math.max(safeTop + 88, 92) : 112,
          maxBottomY: highestHeadY,
          accentColor: isLeft ? '#FFE180' : '#FF8A70',
          compact: isPort,
          yShift,
        });
      };
      if (el >= 4.20) drawBanter(f0, game.introDialogue[0], true, p1Active, (el - 4.20) / 0.22);
      if (el >= 5.02) drawBanter(f1, game.introDialogue[1], false, p2Active, (el - 5.02) / 0.22);
    }

    // 绘制上下电影宽银幕黑边（带暗金细线勾边，纯正黑泽明/侍魂2映画质感！）
    if (topBarH > 1) {
      ctx.fillStyle = '#070504';
      ctx.fillRect(x0, y0, W, topBarH);
      ctx.fillRect(x0, y0 + H - botBarH, W, botBarH);
      ctx.strokeStyle = 'rgba(229, 190, 110, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + topBarH); ctx.lineTo(x0 + W, y0 + topBarH);
      ctx.moveTo(x0, y0 + H - botBarH); ctx.lineTo(x0 + W, y0 + H - botBarH);
      ctx.stroke();

      // 下黑边居中一行古风对战副标
      if (botBarH > 32) {
        ctx.fillStyle = 'rgba(232, 206, 148, 0.86)';
        ctx.font = `700 ${isPort ? 12.5 : 17}px ${FONT_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const botSub = en
          ? `${generalDisplayName(f0.data)}  VS  ${generalDisplayName(f1.data)}`
          : (game.bannerSub || `${f0.data.name} 对决 ${f1.data.name}`);
        ctx.fillText(botSub, cx, y0 + H - botBarH * 0.5 - safeBot * 0.25, W - 24);
      }
    }

    // 右上角「跳过开场 →」清晰按钮（与血条错开零重叠）
    const skW = isPort ? 88 : 132;
    const skH = isPort ? 28 : 38;
    const skX = x0 + W - skW - (isPort ? 12 : 24);
    const hudShown = el >= 4.10;
    const skY = isPort
      ? (hudShown ? Math.max(safeTop + Math.round(W * 0.165), 60) : Math.max(safeTop + 10, 14))
      : 20;
    ctx.fillStyle = 'rgba(26, 17, 11, 0.82)';
    ctx.strokeStyle = 'rgba(238, 196, 102, 0.85)';
    ctx.lineWidth = 1.4;
    this._drawRoundRect(ctx, skX, skY, skW, skH, skH * 0.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE89E';
    ctx.font = `700 ${isPort ? 12 : 14.5}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(en ? 'Skip →' : '跳过开场 →', skX + skW * 0.5, skY + skH * 0.5 + 0.5);
    ctx.restore();

    if (hudScale > 0) {
      this._addBtn(
        'skip_entrance',
        (skX - x0) / hudScale,
        (skY - hudTop) / hudScale,
        skW / hudScale,
        skH / hudScale,
        () => game.skipEntrance()
      );
    }
  }

  // 拳皇98 风格慢动作烈闪 + 纯正古中国风「破阵！/绝杀破阵！/鸣金收兵」终结大爆字（绝无英文 K.O.！）
  _renderKoFinishOverlay(ctx, game, x0, y0, W, H) {
    const kf = game.koFlash;
    if (!kf) return;
    const prog = 1 - Math.max(0, Math.min(1, kf.timer / kf.maxTimer));
    const cx = x0 + W * 0.5;
    const cy = y0 + H * 0.40;
    const isPort = W < 620;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, W, H);
    ctx.clip();

    // 1. 拳皇98 经典开场 0~0.28s 烈红/炽白高频爆发闪屏（大招绝杀更震撼！）
    if (prog < 0.30) {
      const flashA = (1 - prog / 0.30) * (kf.isUlt ? 0.62 : 0.42);
      const pulse = Math.floor(prog * 36) % 2 === 0;
      ctx.fillStyle = pulse
        ? `rgba(255, 246, 224, ${flashA})`
        : `rgba(186, 28, 20, ${flashA * 0.95})`;
      ctx.fillRect(x0, y0, W, H);
    }

    // 2. 放射状暗金朱红冲击光束（拳皇98终结爆发感 × 古风墨韵）
    const rayAlpha = prog < 0.14 ? prog / 0.14 : Math.max(0, 1 - (prog - 0.14) / 0.86);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(prog * 0.45);
    ctx.globalAlpha = rayAlpha * (kf.isUlt ? 0.52 : 0.38);
    const rays = 18;
    const maxR = Math.hypot(W, H) * 0.72;
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rays) * 0.52;
      ctx.fillStyle = i % 2 === 0 ? '#FFE27A' : '#C82820';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3. 浓墨宣纸横卷冲击带 + 巨型狂草古风「破 阵！」+ 朱砂玉玺印
    const slam = Math.min(1, prog / 0.16);
    const slamEase = 1 - Math.pow(1 - slam, 4);
    const textScale = 2.15 - 1.15 * slamEase;
    const fadeOut = prog > 0.78 ? Math.max(0, (1 - prog) / 0.22) : 1;

    ctx.save();
    ctx.globalAlpha = fadeOut;
    const bandH = isPort ? 104 : 156;
    const bg = ctx.createLinearGradient(x0, cy - bandH * 0.5, x0, cy + bandH * 0.5);
    bg.addColorStop(0, 'rgba(14, 6, 5, 0)');
    bg.addColorStop(0.2, 'rgba(34, 10, 8, 0.86)');
    bg.addColorStop(0.8, 'rgba(20, 8, 6, 0.88)');
    bg.addColorStop(1, 'rgba(14, 6, 5, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(x0, cy - bandH * 0.5, W, bandH);

    // 上下炽金锋线
    ctx.strokeStyle = '#FFE484';
    ctx.lineWidth = isPort ? 2.4 : 3.4;
    ctx.beginPath();
    ctx.moveTo(x0 + 18, cy - bandH * 0.38); ctx.lineTo(x0 + W - 18, cy - bandH * 0.38);
    ctx.moveTo(x0 + 18, cy + bandH * 0.38); ctx.lineTo(x0 + W - 18, cy + bandH * 0.38);
    ctx.stroke();

    // 巨型古风胜负主字（破 阵！ / 绝杀破阵！ / 绝境破阵！ / 鸣金收兵）
    const en = isEn();
    ctx.save();
    ctx.translate(cx, cy - (isPort ? 8 : 12));
    ctx.scale(textScale, textScale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const fontSize = en
      ? (isPort ? (kf.title.length > 10 ? 28 : 38) : (kf.title.length > 10 ? 54 : 74))
      : (isPort ? (kf.title.length > 4 ? 42 : 54) : (kf.title.length > 4 ? 76 : 96));
    ctx.font = `900 ${fontSize}px ${FONT_SERIF}`;
    ctx.strokeStyle = '#180705';
    ctx.lineWidth = isPort ? 8 : 12;
    ctx.strokeText(kf.title, 0, 0, W - 40);
    const tg = ctx.createLinearGradient(0, -fontSize * 0.5, 0, fontSize * 0.5);
    tg.addColorStop(0, '#FFFDF0');
    tg.addColorStop(0.5, kf.color || '#FFE278');
    tg.addColorStop(1, '#E07828');
    ctx.fillStyle = tg;
    ctx.shadowColor = 'rgba(255, 110, 42, 0.85)';
    ctx.shadowBlur = 18;
    ctx.fillText(kf.title, 0, 0, W - 40);
    ctx.shadowBlur = 0;
    ctx.restore();

    // 右侧砸落朱砂玉玺方印（英文模式下若印文为汉字则用 KO/WIN）
    const sealChar = en && /[\u4e00-\u9fff]/.test(kf.seal || '') ? 'KO' : (kf.seal || (en ? 'KO' : '破'));
    const sealX = cx + (isPort ? Math.min(W * 0.36, 134) : 258);
    const sealS = 1.6 - 0.6 * slamEase;
    ctx.save();
    ctx.translate(sealX, cy - (isPort ? 10 : 14));
    ctx.scale(sealS, sealS);
    this._drawSeal(ctx, 0, 0, isPort ? 34 : 52, sealChar, '#C4221C');
    ctx.restore();

    // 下方古风副题
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFECC0';
    ctx.font = `700 ${isPort ? 13.5 : 22}px ${FONT_SERIF}`;
    ctx.fillText(kf.sub || '', cx, cy + (isPort ? 28 : 42), W - 28);
    ctx.restore();

    ctx.restore();
  }

  // 竖屏原生高清结算嘴边发言剧场（慢动作破阵后归位，玩家在左嘴边说、电脑/P2在右嘴边回应，绝不超框、绝不偏离人物）
  _renderPortraitRoundEndDialogue(ctx, game, stageX, stageW, viewH, hudScale, hudTop) {
    const en = isEn();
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

    // 顶部古风战绩评级铭牌（慢动作破阵结束 rel >= 1.20s 准时弹出）
    const topBadgeY = Math.max(safeTop + Math.round(stageW * 0.165) + 34, 92);
    if (rel >= 1.20) {
      const vtLabel = en
        ? (vt.id === 'crush' ? 'DOMINANT' : vt.id === 'narrow' ? 'CLUTCH' : 'VICTORY')
        : vt.label;
      const bText = en
        ? `[${vtLabel}] ${generalDisplayName(winner.data)} Wins · ${hpPctNum}% HP`
        : `【${vt.label}】 ${winner.data.name} 胜 · 余力 ${hpPctNum}%`;
      ctx.font = `900 ${en ? 12.5 : 14}px ${FONT_SERIF}`;
      const bw = Math.min(stageW - 24, Math.max(196, ctx.measureText(bText).width + 36));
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
      ctx.fillText(bText, stageX + stageW * 0.5, topBadgeY + bh * 0.5 + 0.5, bw - 14);
    }

    // 待慢动作破阵与平滑归位完成（rel >= 1.40s）后，在各自嘴角上方准时弹出跟随发言气泡！
    const winStart = 1.40;
    const loseStart = 2.60;
    const winnerActive = rel >= winStart && rel < loseStart;
    const loserActive = rel >= loseStart;

    const highestHeadY = wt.oy + (Math.min(winner.y, loser.y) - 166) * wt.scale;
    const sanitizeEndLine = (line, isWinner) => {
      if (!en) return line;
      if (!/[\u4e00-\u9fff]/.test(line || '')) return line;
      return isWinner
        ? (vt.id === 'crush' ? 'Unmatched across the realm!' : vt.id === 'narrow' ? 'A razor-thin triumph!' : 'Well fought — victory is mine!')
        : (vt.id === 'crush' ? 'Your martial prowess is overwhelming!' : 'A worthy duel. We shall meet again!');
    };
    const drawFighterMouthEnd = (fighter, text, isWinner, active, fadeProg, yShift) => {
      const isLeft = fighter.slot === 0;
      const roleTag = en
        ? (isWinner
          ? (vt.id === 'crush' ? 'Dominant' : vt.id === 'narrow' ? 'Clutch Win' : 'Victor')
          : (vt.id === 'crush' ? 'Humbled' : 'Defeated'))
        : (isWinner
          ? (vt.id === 'crush' ? '威震三军' : vt.id === 'narrow' ? '险中求胜' : '凯旋胜者')
          : (vt.id === 'crush' ? '败者叹服' : vt.id === 'narrow' ? '惜败回应' : '败者回应'));
      const mouthX = wt.ox + (fighter.x + (isLeft ? 14 : -14)) * wt.scale;
      const mouthY = wt.oy + (fighter.y - (isWinner ? 118 : 98)) * wt.scale;
      this._drawMouthSpeechBubble(ctx, {
        mouthX,
        mouthY,
        fighter,
        subtitle: roleTag,
        text: sanitizeEndLine(text, isWinner),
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
      drawFighterMouthEnd(winner, winLine, true, winnerActive, (rel - winStart) / 0.24, loserActive ? -82 : 0);
    }
    if (rel >= loseStart && loseLine) {
      drawFighterMouthEnd(loser, loseLine, false, loserActive, (rel - loseStart) / 0.24, 0);
    }

    // 底部居中「查看战报 →」按钮（避开底部安全区）
    if (rel >= 1.25) {
      const btnW = 142, btnH = 38;
      const btnX = stageX + (stageW - btnW) * 0.5;
      const btnY = viewH - safeBot - btnH - 26;
      ctx.fillStyle = 'rgba(130, 56, 20, 0.94)';
      ctx.strokeStyle = '#FFE88E';
      ctx.lineWidth = 1.8;
      this._drawRoundRect(ctx, btnX, btnY, btnW, btnH, 19);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF9E8';
      ctx.font = `800 14px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(en ? 'Results →' : '查看战报 →', btnX + btnW * 0.5, btnY + btnH * 0.5 + 0.5);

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

    // P1 & P2 arcade octagonal portraits + 1P / CPU plates
    const pShape = this.pixelMode ? 'octagon' : false;
    drawGeneralPortrait(ctx, p1.data, 72, 62, 42, 1, pShape);
    drawGeneralPortrait(ctx, p2.data, 1208, 62, 42, -1, pShape);
    ctx.save();
    if (this.pixelMode) {
      const oct = (cx, cy, r) => {
        const c = r * 0.28;
        ctx.beginPath();
        ctx.moveTo(cx - r + c, cy - r);
        ctx.lineTo(cx + r - c, cy - r);
        ctx.lineTo(cx + r, cy - r + c);
        ctx.lineTo(cx + r, cy + r - c);
        ctx.lineTo(cx + r - c, cy + r);
        ctx.lineTo(cx - r + c, cy + r);
        ctx.lineTo(cx - r, cy + r - c);
        ctx.lineTo(cx - r, cy - r + c);
        ctx.closePath();
      };
      ctx.strokeStyle = '#07050C';
      ctx.lineWidth = 6.5;
      oct(72, 62, 43); ctx.stroke();
      oct(1208, 62, 43); ctx.stroke();
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 3.2;
      oct(72, 62, 43); ctx.stroke();
      ctx.strokeStyle = '#FF4E3A';
      oct(1208, 62, 43); ctx.stroke();

      // 1P / CPU 街机角标
      ctx.font = `900 10px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0A0712';
      ctx.fillRect(48, 96, 48, 15);
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(48, 96, 48, 15);
      ctx.fillStyle = '#FFE878';
      ctx.fillText('1P', 72, 104);

      ctx.fillStyle = '#0A0712';
      ctx.fillRect(1184, 96, 48, 15);
      ctx.strokeStyle = '#FF4E3A';
      ctx.strokeRect(1184, 96, 48, 15);
      ctx.fillStyle = '#FF8A7A';
      ctx.fillText((game.mode === 'pvp' || game.mode === 'online') ? '2P' : 'CPU', 1208, 104);
    } else {
      ctx.strokeStyle = '#E0B556';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(72, 62, 43, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#D94A40';
      ctx.beginPath(); ctx.arc(1208, 62, 43, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    // Slanted KOF98 / Knights of Valour arcade health bars & POW/MAX rage gauges
    const barW = 440, barH = 26, barY = 38;
    this._drawBar(ctx, 126, barY, barW, barH, p1.hp / p1.maxHp, p1.displayHp / p1.maxHp, p1.data.palette.glow, '#FFE066', false);
    this._drawBar(ctx, 714, barY, barW, barH, p2.hp / p2.maxHp, p2.displayHp / p2.maxHp, p2.data.palette.glow, '#FFE066', true);

    // Rage bars (320px width leaves clean room for POW / MAX! badge)
    this._drawRageBar(ctx, 126, barY + 34, 310, 13, p1.rage / p1.maxRage, false, game.globalTime);
    this._drawRageBar(ctx, 844, barY + 34, 310, 13, p2.rage / p2.maxRage, true, game.globalTime);

    // Names, Archetype, Counter Status & Stage Affinity (地利↑ / 逆境↓)
    ctx.save();
    const p1Arch = p1.data.archetype && ARCHETYPES[p1.data.archetype];
    const p2Arch = p2.data.archetype && ARCHETYPES[p2.data.archetype];
    const p1Rel = getCounterRelation(p1.data, p2.data);
    const p1Aff = p1.stageAffinity || p1.data.stageAffinity;
    const p2Aff = p2.stageAffinity || p2.data.stageAffinity;
    ctx.font = `900 20px ${FONT_SERIF}`;
    ctx.strokeStyle = '#07050C';
    ctx.lineWidth = 4;
    ctx.fillStyle = '#FFF6DF';
    ctx.textAlign = 'left';
    const en = isEn();
    const affShortEn = (aff) => {
      if (!aff || !aff.short) return '';
      if (!en) return aff.short;
      return aff.status === 'home' ? 'Home↑' : aff.status === 'weak' ? 'Weak↓' : '';
    };
    const p1Tag = p1Arch ? ` [${archetypeDisplayName(p1Arch.id, p1Arch.name)}]` : '';
    const p1Disp = `${generalDisplayName(p1.data)}${p1Tag}`;
    ctx.strokeText(p1Disp, 126, 28);
    ctx.fillText(p1Disp, 126, 28);
    let p1ExtraX = 134 + ctx.measureText(p1Disp).width;
    if (p1Rel.label) {
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.fillStyle = p1Rel.status === 'advantage' ? '#FFE854' : '#FF8C7A';
      const relTxt = p1Rel.status === 'advantage' ? t('advLabel') : t('disLabel');
      ctx.strokeText(relTxt, p1ExtraX, 27);
      ctx.fillText(relTxt, p1ExtraX, 27);
      p1ExtraX += ctx.measureText(relTxt).width + 8;
    }
    if (p1Aff && p1Aff.short) {
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.fillStyle = p1Aff.color;
      ctx.strokeText(affShortEn(p1Aff), p1ExtraX, 27);
      ctx.fillText(affShortEn(p1Aff), p1ExtraX, 27);
    }

    ctx.font = `900 20px ${FONT_SERIF}`;
    ctx.fillStyle = '#FFF6DF';
    ctx.textAlign = 'right';
    const p2Tag = p2Arch ? `[${archetypeDisplayName(p2Arch.id, p2Arch.name)}] ` : '';
    const p2Disp = `${p2Tag}${generalDisplayName(p2.data)}`;
    ctx.strokeText(p2Disp, 1154, 28);
    ctx.fillText(p2Disp, 1154, 28);
    if (p2Aff && p2Aff.short) {
      const p2W = ctx.measureText(p2Disp).width;
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.fillStyle = p2Aff.color;
      ctx.strokeText(affShortEn(p2Aff), 1146 - p2W, 27);
      ctx.fillText(affShortEn(p2Aff), 1146 - p2W, 27);
    }

    // Live Weather Affinity & Same-Dynasty Assist Status below rage bars
    const drawSideStatus = (fighter, assist, alignLeft, baseX) => {
      const parts = [];
      if (fighter.weatherAffinity && fighter.weatherAffinity.label) {
        const wa = fighter.weatherAffinity;
        const waTxt = en
          ? (wa.mult > 1 ? 'Weather Buff↑' : wa.mult < 1 ? 'Weather Debuff↓' : 'Weather')
          : wa.label;
        parts.push({ text: waTxt, color: wa.color });
      }
      if (assist) {
        const gObj = assist.guestId ? GENERAL_MAP[assist.guestId] : null;
        const gName = en ? (gObj ? generalDisplayName(gObj) : 'Ally') : assist.guestName;
        parts.push({ text: en ? `★Dynasty Ally (${gName})` : `★同朝援(${gName})`, color: '#FFE488' });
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

    // BO3 arcade diamond win lamps
    const showSecondSeal =
      game.mode !== 'tower' &&
      game.mode !== 'viral' &&
      game.mode !== 'roguelike' &&
      (game.mode !== 'gauntlet' || game.gauntletFloor >= 5) &&
      (game.mode !== 'ai' || (game.freeDuelRoundsToWin || 2) >= 2);
    const drawWinGem = (gx, gy, lit) => {
      ctx.fillStyle = lit ? '#FF3824' : 'rgba(20, 16, 28, 0.78)';
      ctx.strokeStyle = lit ? '#FFF28C' : '#C89E46';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 8);
      ctx.lineTo(gx + 8, gy);
      ctx.lineTo(gx, gy + 8);
      ctx.lineTo(gx - 8, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    for (let i = 0; i < 2; i++) {
      if (i === 0 || showSecondSeal) {
        drawWinGem(544 - i * 24, 84, p1.wins > i);
        drawWinGem(736 + i * 24, 84, p2.wins > i);
      }
    }

    // Center KOF98 / CPS2 3D metallic arcade timer plaque
    const secs = Math.ceil(game.timer);
    if (this.pixelMode) {
      ctx.fillStyle = '#07050C';
      this._drawRoundRect(ctx, 592, 14, 96, 80, 12);
      ctx.fill();
      const tg = ctx.createLinearGradient(0, 18, 0, 90);
      tg.addColorStop(0, '#2A1E38');
      tg.addColorStop(1, '#100A18');
      ctx.fillStyle = tg;
      ctx.strokeStyle = secs <= 10 ? '#FF5238' : '#FFE066';
      ctx.lineWidth = 3.2;
      this._drawRoundRect(ctx, 596, 18, 88, 72, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFE074';
      ctx.font = `900 9.5px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TIME', 640, 28);

      ctx.font = `900 38px ${FONT_SANS}`;
      ctx.fillStyle = '#06040A';
      ctx.fillText(String(secs), 643, 62);
      const ng = ctx.createLinearGradient(0, 40, 0, 80);
      if (secs <= 10) {
        ng.addColorStop(0, '#FFF4B8');
        ng.addColorStop(0.5, '#FF4228');
        ng.addColorStop(1, '#B80E08');
      } else {
        ng.addColorStop(0, '#FFFFE0');
        ng.addColorStop(0.48, '#FFE438');
        ng.addColorStop(1, '#E67E12');
      }
      ctx.fillStyle = ng;
      ctx.fillText(String(secs), 640, 59);
    } else {
      ctx.fillStyle = '#241B14';
      ctx.strokeStyle = '#E0B556';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(640, 56, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = secs <= 10 ? '#FF6A56' : '#FFF1CF';
      ctx.font = `900 34px ${FONT_SERIF}`;
      ctx.fillText(String(secs), 640, 57);
    }
    ctx.restore();

    // Combo counters
    if (p1.comboCounter >= 2) {
      this._drawCombo(ctx, 130, 178, p1.comboCounter, '#E0B556', 'left');
    }
    if (p2.comboCounter >= 2) {
      this._drawCombo(ctx, 1150, 178, p2.comboCounter, '#E06452', 'right');
    }

    // Top HUD controls: 横屏显示完整4键；竖屏左上角已有原生高清大号「◀ 暂停」，此处仅留加宽3键防重复拥挤
    const topBtns = game.isPortraitMode
      ? [
          { id: 'battle_mute_toggle', x: 468, w: 108, label: game.sfx.muted ? t('muted') : t('sound'), color: '#F5E7C8', bg: 'rgba(26, 19, 14, 0.86)', border: 'rgba(212, 165, 68, 0.68)', fn: () => { game.sfx.toggleMute(); } },
          { id: 'pixel_mode_toggle', x: 586, w: 108, label: this.retroFilter ? t('pixel64') : t('inkStyle'), color: this.retroFilter ? '#FFE184' : '#A8FFDC', bg: 'rgba(54, 34, 18, 0.90)', border: 'rgba(212, 165, 68, 0.68)', fn: () => { this.retroFilter = !this.retroFilter; game.sfx.click(); } },
          { id: 'orient_toggle', x: 704, w: 108, label: this.battleOrientation === 'portrait' ? t('landscape') : t('portrait'), color: '#AEE8FF', bg: 'rgba(26, 42, 58, 0.90)', border: 'rgba(130, 198, 240, 0.68)', fn: () => { this.battleOrientation = this.battleOrientation === 'portrait' ? 'landscape' : 'portrait'; game.sfx.click(); } },
        ]
      : [
          { id: 'pause_toggle', x: 454, w: 94, label: en ? (game.paused ? '▶ Play' : '⏸ Pause') : (game.paused ? '▶ 继续' : '◀ 暂停'), color: '#FFF8E4', bg: '#8A3B16', border: '#FFE88E', fn: () => { game.setPaused(!game.paused); game.sfx.click(); } },
          { id: 'battle_mute_toggle', x: 556, w: 80, label: game.sfx.muted ? t('muted') : t('sound'), color: '#F5E7C8', bg: 'rgba(26, 19, 14, 0.84)', border: 'rgba(212, 165, 68, 0.65)', fn: () => { game.sfx.toggleMute(); } },
          { id: 'pixel_mode_toggle', x: 644, w: 84, label: this.retroFilter ? t('pixel64') : t('inkStyle'), color: this.retroFilter ? '#FFE184' : '#A8FFDC', bg: 'rgba(54, 34, 18, 0.90)', border: 'rgba(212, 165, 68, 0.65)', fn: () => { this.retroFilter = !this.retroFilter; game.sfx.click(); } },
          { id: 'orient_toggle', x: 736, w: 90, label: this.battleOrientation === 'portrait' ? t('landscape') : t('portrait'), color: '#AEE8FF', bg: 'rgba(26, 42, 58, 0.90)', border: 'rgba(130, 198, 240, 0.65)', fn: () => { this.battleOrientation = this.battleOrientation === 'portrait' ? 'landscape' : 'portrait'; game.sfx.click(); } },
        ];
    ctx.save();
    ctx.font = `800 15px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    topBtns.forEach((b) => {
      ctx.fillStyle = b.bg;
      ctx.strokeStyle = b.border;
      ctx.lineWidth = b.id === 'pause_toggle' ? 2.2 : 1.8;
      if (this.pixelMode) {
        ctx.fillRect(b.x, 104, b.w, 34);
        ctx.strokeRect(b.x, 104, b.w, 34);
      } else {
        this._drawRoundRect(ctx, b.x, 104, b.w, 34, 8);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = b.color;
      ctx.fillText(b.label, b.x + b.w * 0.5, 121.5);
      this._addBtn(b.id, b.x - 3, 101, b.w + 6, 40, b.fn);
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
        en
          ? (isG ? `Tower Floor ${game.gauntletFloor}/6` : `Daily Boss ${game.towerFloor}/2 · Single Round`)
          : (isG ? `绝境爬塔第 ${game.gauntletFloor}/6 关 · ${prof.label}` : `每日名将第 ${game.towerFloor}/2 关 · ${prof.label} · 一局一胜`),
        640,
        154
      );
      ctx.restore();
    }

    // Persistent Current Battlefield & Live Weather Plaque in Battle HUD (landscape only; portrait draws native crisp plaque)
    if (game.stage && !game.isPortraitMode) {
      const wId = game.weather || getStageDefaultWeather(game.stage);
      const wt = WEATHER_TYPES[wId] || WEATHER_TYPES.sunny;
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
      ctx.font = `900 ${en ? 9 : 12}px ${en ? FONT_SANS : FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(stageDisplaySeal(game.stage), px + 18, py + 14.5, 18);

      // Battlefield name + Weather
      ctx.fillStyle = '#FFEBB4';
      ctx.font = `800 14px ${FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${stageDisplayName(game.stage)}  ·  ${wt.icon} ${en ? weatherDisplayName(wId, wt.name) : wt.name}`, px + pw * 0.5 + 10, py + 14.5, pw - 42);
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
      const sk = alignRight ? 10 : -10;
      const poly = (px, py, pw, ph) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + pw, py);
        ctx.lineTo(px + pw + sk, py + ph);
        ctx.lineTo(px + sk, py + ph);
        ctx.closePath();
      };
      // 外层重黑立体阴影与双层铬金金属斜切框
      ctx.fillStyle = '#07050C';
      poly(x - 3, y - 3, w + 6, h + 6);
      ctx.fill();
      ctx.fillStyle = '#240B12';
      poly(x, y, w, h);
      ctx.fill();

      ctx.save();
      poly(x + 2, y + 2, w - 4, h - 4);
      ctx.clip();

      // 挨打延迟扣血亮红残影槽（KOF98 经典大段鲜红掉血反馈）
      const tw = Math.round((w * tr) / 4) * 4;
      if (tw > 0) {
        ctx.fillStyle = '#FF281E';
        ctx.fillRect(alignRight ? x + w - tw - 12 : x - 12, y, tw + 24, h);
      }

      // 街机亮柠黄 -> 炽金橙阶梯主血槽（<25% 残血红黄急促警报闪烁）
      const fw = Math.round((w * r) / 4) * 4;
      if (fw > 0) {
        const lowFlash = r < 0.25 && (Math.floor(Date.now() / 90) % 2 === 0);
        const hg = ctx.createLinearGradient(0, y + 2, 0, y + h - 2);
        if (lowFlash) {
          hg.addColorStop(0, '#FFF2A6');
          hg.addColorStop(0.35, '#FF3B24');
          hg.addColorStop(1, '#A80E08');
        } else {
          hg.addColorStop(0, '#FFFCA8');
          hg.addColorStop(0.28, '#FFE426');
          hg.addColorStop(0.76, '#F59B14');
          hg.addColorStop(1, '#C45B08');
        }
        ctx.fillStyle = hg;
        ctx.fillRect(alignRight ? x + w - fw - 12 : x - 12, y + 2, fw + 24, h - 4);
        ctx.fillStyle = 'rgba(255, 255, 240, 0.42)';
        ctx.fillRect(alignRight ? x + w - fw - 12 : x - 12, y + 2, fw + 24, 4);
      }

      // 街机 10% 像素刻度暗线
      ctx.fillStyle = 'rgba(10, 6, 14, 0.42)';
      for (let sx = 44; sx < w; sx += 44) {
        ctx.fillRect(x + sx, y + 2, 2, h - 4);
      }
      ctx.restore();

      poly(x, y, w, h);
      ctx.strokeStyle = r < 0.25 ? '#FF6E4A' : '#FFE074';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(18, 12, 8, 0.78)';
      this._drawRoundRect(ctx, x, y, w, h, 5);
      ctx.fill();
      ctx.fillStyle = '#FF3828';
      const tw = w * tr;
      ctx.fillRect(alignRight ? x + w - tw : x, y + 2, tw, h - 4);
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
      const flash = Math.sin(time * 16) > 0;
      ctx.fillStyle = '#07050C';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.fillStyle = '#141022';
      ctx.fillRect(x, y, w, h);
      const fw = Math.round((w * r) / 6) * 6;
      if (fw > 0) {
        const rg = ctx.createLinearGradient(0, y, 0, y + h);
        if (full) {
          rg.addColorStop(0, '#FFFFFF');
          rg.addColorStop(0.45, flash ? '#FFE838' : '#4CF5FF');
          rg.addColorStop(1, flash ? '#FF5E14' : '#1E88E5');
        } else {
          rg.addColorStop(0, '#7CF5FF');
          rg.addColorStop(0.5, '#26A8FF');
          rg.addColorStop(1, '#164CC4');
        }
        ctx.fillStyle = rg;
        ctx.fillRect(alignRight ? x + w - fw : x, y + 1, fw, h - 2);
      }
      ctx.fillStyle = 'rgba(8, 6, 16, 0.45)';
      for (let sx = 34; sx < w; sx += 34) {
        ctx.fillRect(x + sx, y + 1, 2, h - 2);
      }
      ctx.strokeStyle = full ? (flash ? '#FFF799' : '#7CF5FF') : '#D4A84E';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      // 街机 POW / MAX 爆气徽标
      const tagX = alignRight ? x - 44 : x + w + 6;
      ctx.fillStyle = full ? (flash ? '#FF3B1E' : '#D9820B') : '#1E1830';
      ctx.fillRect(tagX, y - 1, 38, h + 2);
      ctx.strokeStyle = full ? '#FFF4A3' : '#9E8244';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tagX, y - 1, 38, h + 2);
      ctx.fillStyle = full ? '#FFFFFF' : '#FFE082';
      ctx.font = `900 10px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(full ? 'MAX!' : 'POW', tagX + 19, y + h * 0.5 + 0.5);
    } else {
      ctx.fillStyle = 'rgba(18, 12, 8, 0.72)';
      this._drawRoundRect(ctx, x, y, w, h, 4);
      ctx.fill();
      const fw = w * r;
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
    const en = isEn();
    ctx.font = `900 ${en ? 40 : 44}px ${en ? FONT_SANS : FONT_SERIF}`;
    const txt = en ? `${count} HIT!` : `${count} 连斩!`;
    // 街机硬黑立体投影 + 粗黑外轮廓 + 火金烈橙阶梯渐变
    ctx.fillStyle = '#07050C';
    ctx.fillText(txt, x + 4, y + 4);
    ctx.strokeStyle = '#090610';
    ctx.lineWidth = 6;
    ctx.strokeText(txt, x, y);
    const cg = ctx.createLinearGradient(0, y - 34, 0, y + 8);
    cg.addColorStop(0, '#FFFDF0');
    cg.addColorStop(0.45, '#FFE436');
    cg.addColorStop(1, count >= 5 ? '#FF381E' : '#FF8814');
    ctx.fillStyle = cg;
    ctx.fillText(txt, x, y);
    ctx.restore();
  }

  _drawMoveSlider(ctx, x, y, w, h, knobR, screenSpace, activeLeft, activeRight, isCircle = false) {
    const en = isEn();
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
      ctx.font = `700 ${Math.round(R * (en ? 0.19 : 0.22))}px ${FONT_SANS}`;
      ctx.fillStyle = nx < -0.22 ? '#FFE68A' : 'rgba(240, 224, 188, 0.55)';
      ctx.fillText('◀', cx - R * 0.72, cy);
      ctx.fillStyle = nx > 0.22 ? '#FFE68A' : 'rgba(240, 224, 188, 0.55)';
      ctx.fillText('▶', cx + R * 0.72, cy);
      ctx.fillStyle = ny < -0.35 ? '#8CF0D4' : 'rgba(180, 240, 224, 0.65)';
      ctx.fillText(en ? '▲JMP' : '▲跃', cx, cy - R * 0.70);
      ctx.fillStyle = ny > 0.35 ? '#FFB478' : 'rgba(255, 200, 150, 0.65)';
      ctx.fillText(en ? '▼CRH' : '▼蹲', cx, cy + R * 0.70);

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
    const tg = ctx.createLinearGradient(x, y, x, y + h);
    tg.addColorStop(0, 'rgba(22, 16, 12, 0.86)');
    tg.addColorStop(1, 'rgba(42, 31, 22, 0.78)');
    ctx.fillStyle = tg;
    ctx.strokeStyle = moving ? '#F2D07E' : 'rgba(212, 165, 68, 0.52)';
    ctx.lineWidth = moving ? 2.6 : 2;
    this._drawRoundRect(ctx, x, y, w, h, h * 0.5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224, 181, 86, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + knobR * 0.8, cy);
    ctx.lineTo(x + w - knobR * 0.8, cy);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(h * 0.30)}px ${FONT_SANS}`;
    ctx.fillStyle = norm < -0.16 ? '#FFE68A' : 'rgba(232, 212, 168, 0.52)';
    ctx.fillText('◀', x + h * 0.34, cy + 1);
    ctx.fillStyle = norm > 0.16 ? '#FFE68A' : 'rgba(232, 212, 168, 0.52)';
    ctx.fillText('▶', x + w - h * 0.34, cy + 1);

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
    ctx.font = `bold ${Math.round(knobR * (en ? 0.38 : 0.52))}px ${en ? FONT_SANS : FONT_SERIF}`;
    ctx.fillText(en ? 'MOV' : '移', 0, 1);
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

    const en = isEn();
    const p1 = game.fighters[0];
    const touchOnly = isWeChat || isTouchDevice();

    // Subtle carved bronze control wing plates behind left & right clusters
    ctx.save();
    ctx.globalAlpha = 0.72;
    this._drawStoneInlayPad(ctx, 215, 616, 185, 72);
    this._drawStoneInlayPad(ctx, 1018, 608, 224, 82);
    ctx.restore();

    // 1. 360-degree circular joystick for Left/Right/Up(Jump)/Down(Crouch)
    this._drawMoveSlider(ctx, 64, 540, 144, 144, 30, false, p1.input.left, p1.input.right, true);

    // 2. Quick Jump helper button (teal rounded square) next to joystick
    const jumpPressed = this.activeIds && this.activeIds.has('jump');
    this._drawShapeControl(ctx, 272, 612, touchOnly ? 38 : 35, t('btnJump'), '▲', 'rgba(32, 98, 82, 0.90)', '#8CF0D4', 'roundedSquare', 0, 1, jumpPressed);
    this._addTouch('jump', 272, 612, 48, 'move');

    // 3. Defense (indigo shield — hold alone to block, press with Direction to Dodge/Backstep!)
    const blockPressed = this.activeIds && this.activeIds.has('block');
    const dashCd = p1.cd.dash || 0;
    this._drawShapeControl(ctx, 932, 616, touchOnly ? 42 : 39, t('btnBlock'), dashCd > 0 ? '' : t('btnDodgeHint'), 'rgba(34, 62, 96, 0.92)', '#9ED4FF', 'shield', 0, 1, blockPressed);
    this._addTouch('block', 932, 616, 50, 'action');

    const s1 = p1.data.skills.s1;
    const s2 = p1.data.skills.s2;
    const ult = p1.data.skills.ult;
    const rageReady = p1.rage >= p1.maxRage;
    const canCounter = p1.counterReady > 0;
    const isCharging = p1.state === 'charge';
    const chargeReady = isCharging && p1.chargeTime >= 0.22;
    const atkLabel = en
      ? (canCounter ? 'CLASH' : chargeReady ? 'HVY' : isCharging ? 'CHG' : 'ATK')
      : (canCounter ? '架开!' : chargeReady ? '重击' : isCharging ? '蓄力' : '斩');
    const atkBg = (canCounter || chargeReady) ? 'rgba(218, 165, 42, 0.96)' : isCharging ? 'rgba(212, 92, 38, 0.94)' : 'rgba(168, 42, 34, 0.90)';
    const atkBorder = (canCounter || chargeReady) ? '#FFF6BE' : '#F2C97D';

    const rageRatio = Math.max(0, Math.min(1, p1.rage / Math.max(1, p1.maxRage)));
    const actBtns = [
      { id: 'attack', cx: 1178, cy: 608, r: touchOnly ? 52 : 48, label: atkLabel, bg: atkBg, border: atkBorder, pulse: canCounter || chargeReady },
      { id: 's1', cx: 1044, cy: 616, r: touchOnly ? 38 : 35, label: en ? 'S1' : s1.short, bg: 'rgba(42, 30, 22, 0.90)', border: s1.color, cd: p1.cd.s1, maxCd: s1.cd },
      { id: 's2', cx: 1072, cy: 542, r: touchOnly ? 35 : 33, label: en ? 'S2' : s2.short, bg: 'rgba(42, 30, 22, 0.90)', border: s2.color, cd: p1.cd.s2, maxCd: s2.cd },
      { id: 'ult', cx: 824, cy: 608, r: touchOnly ? 42 : 39, label: en ? 'ULT' : ult.short, bg: rageReady ? 'rgba(214, 54, 34, 0.96)' : 'rgba(10, 9, 9, 0.94)', border: rageReady ? '#FFE68A' : 'rgba(140, 120, 88, 0.45)', pulse: rageReady, fillProgress: rageReady ? null : rageRatio, dimText: !rageReady },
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
      const hint = en
        ? (game.mode === 'pvp'
          ? 'P1: A/D Move · W Jump · S Block/Dodge · J Tap/Hold · U/I Skills · O Ult   |   P2: ←/→ ↑ ↓ · Numpad 1/4/5/6'
          : 'Keys: A/D Move · W Jump · C Crouch · S Parry/Dodge · J/Space Tap Combo or Hold Flash · U/I/K/L Skills · O Ult · Esc Pause')
        : (game.mode === 'pvp'
          ? 'P1: A/D移动 W跃 C蹲 S挡(方向+S闪避) J短连/长蓄破防 U/I技 O绝技   |   P2: ←/→ ↑跃 ↓挡(方向+↓闪避) 1短/长 4/5技 6绝技'
          : '键盘: A/D移动 · W跃 · C蹲 · S格挡(方向+S闪避/后退) · J短按连斩/长按破防 · U/I技 · O绝技');
      ctx.fillText(hint, 640, 704);
      ctx.restore();
    }
  }

  _renderPortraitTouchDeck(ctx, game, stageX, stageW, viewH) {
    const en = isEn();
    const p1 = game.fighters[0];
    const p2 = game.fighters[1];
    const safeTop = Math.max(this.safe.top || 0, 0);
    const safeBot = Math.max(this.safe.bottom || 0, 0);
    const safeLeft = Math.max(this.safe.left || 0, 0);
    const safeRight = Math.max(this.safe.right || 0, 0);

    // 底部硬安全缓冲线：始终在底部安全区（Home条/微信底栏）上方再留出 24~32px，彻底杜绝「▼蹲」与「挡」出屏！
    const bottomPad = Math.max(safeBot + 24, Math.round(viewH * 0.036), 26);
    const deckBottom = viewH - bottomPad;
    const deckH = this._portraitDeckH || Math.round(Math.max(148, Math.min(220, (viewH - safeTop - safeBot) * 0.285)));
    const centerX = stageX + stageW * 0.5;
    const rightX = stageX + stageW - safeRight;
    const leftX = stageX + safeLeft;

    const s1 = p1.data.skills.s1;
    const s2 = p1.data.skills.s2;
    const ult = p1.data.skills.ult;
    const rageReady = p1.rage >= p1.maxRage;
    const canCounter = p1.counterReady > 0;
    const isCharging = p1.state === 'charge';
    const chargeProg = isCharging ? Math.min(1, (p1.chargeTime || 0) / 0.85) : 0;
    const inPerfectZone = isCharging && chargeProg >= 0.56 && chargeProg <= 0.88;
    const chargeReady = isCharging && p1.chargeTime >= 0.22;
    const usableW = Math.max(280, stageW - safeLeft - safeRight);
    const u = Math.min(usableW / 390, deckH / 196, 1.0);
    const rageRatio = Math.max(0, Math.min(1, p1.rage / Math.max(1, p1.maxRage)));

    // =========================================================================
    // 爆款模式专属：「⚡ 一指破阵」极简 3 大盲按鎏金圆键（零误触 + 跳一跳完美一闪环！）
    // =========================================================================
    if (game.controlScheme === 'onehand') {
      const joyR = Math.round(48 * u);
      const joySize = joyR * 2;
      const joyX = Math.round(leftX + Math.max(12, 16 * u));
      const joyCy = Math.round(deckBottom - joyR - 10 * u);
      this._drawMoveSlider(ctx, joyX, joyCy - joyR, joySize, joySize, Math.round(20 * u), true, p1.input.left, p1.input.right, true);

      // 1. 右下超大主战键：⚔ 斩（长按触发蓄力弧环，56%~88%金区松手=完美一闪！）
      const atkR = Math.round(44 * u);
      const atkCx = Math.round(rightX - Math.max(12, 16 * u) - atkR);
      const atkCy = Math.round(deckBottom - atkR - 10 * u);
      const oneAtkLabel = en
        ? (canCounter ? 'CLASH!' : inPerfectZone ? 'FLASH!' : isCharging ? 'HOLD' : 'ATK')
        : (canCounter ? '架开!' : inPerfectZone ? '⚡一闪!' : isCharging ? '蓄力' : '斩');
      const oneAtkBg = inPerfectZone
        ? 'rgba(232, 172, 24, 0.82)'
        : (canCounter || chargeReady)
          ? 'rgba(186, 128, 30, 0.66)'
          : isCharging
            ? 'rgba(176, 68, 22, 0.60)'
            : 'rgba(148, 30, 22, 0.56)';
      const oneAtkBorder = inPerfectZone ? '#FFFFFF' : (canCounter || chargeReady) ? '#FFF4B8' : '#FFE08E';
      const atkPressed = this.activeIds && this.activeIds.has('attack');

      this._drawCircleControl(ctx, atkCx, atkCy, atkR, oneAtkLabel, oneAtkBg, oneAtkBorder, 0, 1, inPerfectZone || canCounter, game.globalTime, atkPressed, null, false);
      this._addScreenTouch('attack', atkCx, atkCy, atkR + 14 * u, 'action');

      if (isCharging) {
        const ringR = atkR + 9 * u;
        const startA = -Math.PI * 0.5;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(20, 14, 10, 0.72)';
        ctx.lineWidth = 7 * u;
        ctx.beginPath();
        ctx.arc(atkCx, atkCy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = inPerfectZone ? '#FFF8A6' : 'rgba(255, 214, 92, 0.82)';
        ctx.lineWidth = (inPerfectZone ? 9 : 7) * u;
        ctx.shadowColor = '#FFE468';
        ctx.shadowBlur = inPerfectZone ? 14 : 6;
        ctx.beginPath();
        ctx.arc(atkCx, atkCy, ringR, startA + Math.PI * 2 * 0.56, startA + Math.PI * 2 * 0.88);
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.strokeStyle = inPerfectZone ? '#FFFFFF' : chargeProg > 0.88 ? '#FF7852' : '#FFA84C';
        ctx.lineWidth = 4.5 * u;
        ctx.beginPath();
        ctx.arc(atkCx, atkCy, ringR, startA, startA + Math.PI * 2 * chargeProg);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 236, 178, 0.76)';
        ctx.font = `700 ${Math.max(8.5, Math.round(9 * u))}px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(en ? 'Hold:Flash' : '长按一闪', atkCx, atkCy + atkR * 0.56);
        ctx.restore();
      }

      // 2. 左副大键：🛡 弹反 / 闪
      const p2Winding = p2 && (p2.state === 'attack' || p2.state === 'heavy' || p2.state === 'skill1' || p2.state === 'skill2') && p2.stateTime < 0.28 && p2.hp > 0;
      const parryR = Math.round(31 * u);
      const parryCx = Math.round(atkCx - atkR - parryR - 14 * u);
      const parryCy = Math.round(deckBottom - parryR - 8 * u);
      const isMoving = Math.abs(this.moveKnobX || 0) > 0.24;
      const parryLabel = en
        ? (p2Winding ? 'PRY!' : isMoving ? 'DASH' : 'PARRY')
        : (p2Winding ? '⚡弹!' : isMoving ? '疾闪' : '弹反');
      const parryBg = p2Winding ? 'rgba(24, 128, 168, 0.78)' : 'rgba(18, 32, 48, 0.58)';
      const parryBorder = p2Winding ? '#8EF6FF' : 'rgba(164, 214, 242, 0.85)';
      const parryPressed = this.activeIds && this.activeIds.has('parryDash');
      this._drawCircleControl(ctx, parryCx, parryCy, parryR, parryLabel, parryBg, parryBorder, 0, 1, p2Winding, game.globalTime, parryPressed, null, false);
      this._addScreenTouch('parryDash', parryCx, parryCy, parryR + 14 * u, 'action');

      // 3. 上副大键：🔥 智能绝技
      const skR = Math.round(32 * u);
      const skCx = Math.round(atkCx - 16 * u);
      const skCy = Math.round(atkCy - atkR - skR - 12 * u);
      const preferS1 = !p1._smartToggle;
      const nextSkillObj = (preferS1 && p1.cd.s1 <= 0) ? s1 : (p1.cd.s2 <= 0 ? s2 : s1);
      const nextSkillCd = rageReady ? 0 : Math.min(p1.cd.s1, p1.cd.s2);
      const nextMaxCd = rageReady ? 1 : Math.min(s1.cd, s2.cd);
      const skLabel = rageReady ? (en ? 'ULT!' : ult.short) : (en ? 'SKILL' : nextSkillObj.short);
      const skBg = rageReady ? 'rgba(196, 42, 22, 0.82)' : 'rgba(10, 8, 8, 0.70)';
      const skBorder = rageReady ? '#FFE88E' : 'rgba(226, 184, 102, 0.72)';
      const skPressed = this.activeIds && this.activeIds.has('smartSkill');
      this._drawCircleControl(ctx, skCx, skCy, skR, skLabel, skBg, skBorder, nextSkillCd, nextMaxCd, rageReady, game.globalTime, skPressed, rageReady ? null : rageRatio, !rageReady && nextSkillCd > 0);
      this._addScreenTouch('smartSkill', skCx, skCy, skR + 14 * u, 'action');

      if (rageReady) {
        ctx.save();
        ctx.fillStyle = '#FFF6B8';
        ctx.font = `900 ${Math.max(9, Math.round(9.5 * u))}px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(en ? '⚡ULT READY' : '⚡满怒绝技', skCx, skCy - skR - 9 * u);
        ctx.restore();
      }
      return;
    }

    // =========================================================================
    // 经典手搓全按键操作台（随时可一键切回，完整保留全部硬核格斗键位！）
    // =========================================================================
    const atkLabel = en
      ? (canCounter ? 'CLASH' : chargeReady ? 'HVY' : isCharging ? 'CHG' : 'ATK')
      : (canCounter ? '架开!' : chargeReady ? '重击' : isCharging ? '蓄力' : '斩');
    const atkBg = (canCounter || chargeReady) ? 'rgba(186, 134, 34, 0.56)' : isCharging ? 'rgba(176, 72, 26, 0.52)' : 'rgba(128, 28, 22, 0.44)';
    const atkBorder = (canCounter || chargeReady) ? '#FFF4B8' : 'rgba(228, 186, 104, 0.82)';

    const joyR = Math.round(54 * u);
    const joySize = joyR * 2;
    const joyX = Math.round(leftX + Math.max(14, 18 * u));
    const joyCy = Math.round(deckBottom - joyR - 8 * u);
    const joyY = joyCy - joyR;
    this._drawMoveSlider(ctx, joyX, joyY, joySize, joySize, Math.round(22 * u), true, p1.input.left, p1.input.right, true);

    const blkR = Math.round(25 * u);
    const blkCx = Math.round(rightX - 134 * u);
    const blkCy = Math.round(deckBottom - blkR - 4 * u);
    const mobDefBtns = [
      { id: 'block', cx: blkCx, cy: blkCy, r: blkR, label: t('btnBlock'), sub: t('btnDodgeHint'), bg: 'rgba(18, 28, 42, 0.48)', border: 'rgba(182, 206, 228, 0.78)', shape: 'shield', kind: 'action' },
    ];
    mobDefBtns.forEach((b) => {
      const pressed = this.activeIds && this.activeIds.has(b.id);
      this._drawShapeControl(ctx, b.cx, b.cy, b.r, b.label, b.sub, b.bg, b.border, b.shape, b.cd || 0, b.maxCd || 1, pressed);
      this._addScreenTouch(b.id, b.cx, b.cy, b.r + 12 * u, b.kind);
    });

    const atkR = Math.round(35 * u);
    const atkCx = Math.round(rightX - Math.max(14, 18 * u) - atkR);
    const atkCy = Math.round(deckBottom - atkR - 22 * u);
    const s1R = Math.round(25 * u);
    const s2R = Math.round(25 * u);
    const ultR = Math.round(28 * u);
    const btns = [
      { id: 'attack', cx: atkCx, cy: atkCy, r: atkR, label: atkLabel, bg: atkBg, border: atkBorder, pulse: canCounter || chargeReady, kind: 'action' },
      { id: 's1', cx: Math.round(rightX - 132 * u), cy: Math.round(atkCy - 46 * u), r: s1R, label: en ? 'S1' : s1.short, bg: 'rgba(16, 12, 10, 0.50)', border: 'rgba(218, 178, 98, 0.78)', cd: p1.cd.s1, maxCd: s1.cd, kind: 'action' },
      { id: 's2', cx: Math.round(atkCx - 6 * u), cy: Math.round(atkCy - 84 * u), r: s2R, label: en ? 'S2' : s2.short, bg: 'rgba(16, 12, 10, 0.50)', border: 'rgba(218, 178, 98, 0.78)', cd: p1.cd.s2, maxCd: s2.cd, kind: 'action' },
      { id: 'ult', cx: Math.round(centerX), cy: Math.round(atkCy - 80 * u), r: ultR, label: en ? 'ULT' : ult.short, bg: rageReady ? 'rgba(186, 42, 24, 0.72)' : 'rgba(10, 8, 8, 0.66)', border: rageReady ? '#FFE88E' : 'rgba(196, 164, 104, 0.56)', pulse: rageReady, fillProgress: rageReady ? null : rageRatio, dimText: !rageReady, kind: 'action' },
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
        ctx.strokeStyle = 'rgba(255, 224, 130, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r, fillTop);
        ctx.lineTo(r, fillTop);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = '#E8AE4C';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * p);
        ctx.stroke();
        ctx.restore();
      }
    }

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
      const isAscii = /^[\x00-\x7F]+$/.test(label);
      const scaleF = isAscii ? (label.length >= 5 ? 0.29 : label.length >= 3 ? 0.34 : 0.42) : (label.length > 1 ? 0.42 : 0.52);
      ctx.font = `bold ${Math.round(r * scaleF)}px ${isAscii ? FONT_SANS : FONT_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1, r * 1.72);
    }
    ctx.restore();
  }

  _drawMuteButton(ctx, game, x, y) {
    const mode = game.sfx.getAudioMode();
    const label = isEn()
      ? (mode === 'muted' ? 'Mute' : mode === 'sfxOnly' ? 'SFX' : 'All')
      : (mode === 'muted' ? '静音' : mode === 'sfxOnly' ? '仅效' : '全音');
    ctx.save();
    ctx.fillStyle = 'rgba(28, 20, 15, 0.72)';
    ctx.strokeStyle = mode === 'muted' ? 'rgba(180, 160, 130, 0.45)' : 'rgba(212, 165, 68, 0.65)';
    ctx.lineWidth = 1.8;
    this._drawRoundRect(ctx, x, y, 56, 38, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = mode === 'muted' ? '#B8A890' : '#F2E5C9';
    ctx.font = `600 15px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 28, y + 20);
    ctx.restore();
    this._addBtn('mute_toggle', x, y, 56, 38, () => game.sfx.cycleAudioMode());
  }

  // 竖屏专属 93% 大占比古风战绩结算页（通关时把 98px 巨型 3D「下一关 · 继续挑战 ▶」提拔至屏幕正中绝对 C 位！）
  _renderResultPortrait(ctx, game, W = 420, H = 760) {
    const en = isEn();
    const w = game.matchWinner || game.fighters[0];
    const [p1, p2] = game.fighters;
    const p1Name = generalDisplayName(p1.data);
    const p2Name = generalDisplayName(p2.data);
    const wName = generalDisplayName(w.data);
    const isOnline = game.mode === 'online';
    const isGuestOnline = isOnline && game.room && game.room.role === 'guest';
    const isP1Win = isGuestOnline ? (w.slot === 1) : (w.slot === 0);
    const isViral = game.mode === 'viral';
    const isRogue = game.mode === 'roguelike';
    const isTower = game.mode === 'tower';
    const isGauntlet = game.mode === 'gauntlet';
    const isTowerCleared = (isTower && isP1Win && !!game.towerCleared) || (isGauntlet && isP1Win && !!game.gauntletCleared) || (isViral && isP1Win && game.viralFloor >= 3);
    const canAdRevive = isGauntlet && !isP1Win && !game.gauntletReviveUsed;

    const hasNextStage =
      (isViral && isP1Win && (game.viralFloor === 1 || game.viralFloor === 2)) ||
      (isTower && isP1Win && !isTowerCleared) ||
      (isGauntlet && isP1Win && !isTowerCleared);

    const board = game.getViralBoard();
    const myProv = board.myProv;
    const provName = en ? (myProv.en || myProv.name) : myProv.name;
    const heroRank = game.getHeroRank(game.p1Id);
    const rankShort = heroRank ? (en ? (heroRank.titleEn || heroRank.title) : heroRank.title) : (en ? 'Captain' : '校尉');
    const rankFull = heroRank ? (en ? (heroRank.fullTitleEn || heroRank.fullTitle) : heroRank.fullTitle) : rankShort;
    const rogueMods = isRogue ? game.getRogueMods() : null;
    const vt = game.victoryTier || { id: 'win', label: en ? 'VICTORY' : '凯旋大胜', seal: en ? 'W' : '胜', color: '#FFE178', hpPct: p1.hp / Math.max(1, p1.maxHp) };
    const vtLabelEn = vt.id === 'crush' ? 'DOMINANT WIN' : vt.id === 'narrow' ? 'CLUTCH WIN' : 'VICTORY';
    const report = game.matchReport || {
      maxCombo: 0,
      blocks: 0,
      parries: 0,
      guardBreaks: 0,
      synergyHits: 0,
      perfectFlashes: 0,
      hpPct: Math.max(0, Math.round((p1.hp / Math.max(1, p1.maxHp)) * 100)),
      enemyRemainHpPct: (!isP1Win && p2 && p2.maxHp > 0) ? Math.max(1, Math.round((p2.hp / p2.maxHp) * 100)) : 0,
      isNearMiss: false,
      elapsed: Math.max(1, game.matchElapsed || 1),
      score: isP1Win ? 680 : 320,
      beatPct: isP1Win ? 76.5 : 32.8,
      rank: isP1Win
        ? { title: en ? 'Valiant' : '骁勇', seal: en ? 'A' : '骁', color: '#7CE8D8', desc: en ? 'Balanced Mastery' : '攻守兼备 · 名将风采' }
        : { title: en ? 'Veteran' : '历战', seal: en ? 'B' : '勇', color: '#D4BEA0', desc: en ? 'Rise Again' : '百战磨砺 · 再接再厉' },
    };
    const now = game.globalTime;
    const unlockSkinLabel = (sk) => {
      if (!sk) return '';
      if (!en) return sk.name;
      return sk.kind === 'weapon' ? weaponSkinDisplayName(sk, sk.idx || 1) : skinDisplayName(sk, sk.idx || 1);
    };

    // 1. 满屏胜负氛围底幕 + 放射战气光束
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    if (isOnline) {
      bg.addColorStop(0, isP1Win ? '#132D22' : '#241518');
      bg.addColorStop(0.55, '#13100D');
      bg.addColorStop(1, '#0A0807');
    } else if (isTowerCleared) {
      bg.addColorStop(0, '#2C140A');
      bg.addColorStop(0.5, '#190E0B');
      bg.addColorStop(1, '#0E0806');
    } else if (isRogue) {
      bg.addColorStop(0, '#22102C');
      bg.addColorStop(0.52, '#140C18');
      bg.addColorStop(1, '#0B070E');
    } else if (isP1Win) {
      bg.addColorStop(0, '#2B150D');
      bg.addColorStop(0.55, '#17100C');
      bg.addColorStop(1, '#0D0907');
    } else {
      bg.addColorStop(0, '#1D1416');
      bg.addColorStop(0.55, '#140F10');
      bg.addColorStop(1, '#0C0909');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W * 0.5, 128);
    ctx.rotate(now * 0.16);
    const rays = 14;
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rays) * 0.56;
      ctx.fillStyle = isOnline
        ? 'rgba(104, 240, 168, 0.08)'
        : isTowerCleared
          ? (isGauntlet ? 'rgba(224, 132, 255, 0.11)' : 'rgba(255, 210, 84, 0.11)')
          : isRogue
            ? 'rgba(186, 108, 255, 0.09)'
            : isP1Win
              ? 'rgba(232, 180, 74, 0.08)'
              : 'rgba(180, 72, 64, 0.06)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 460, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 2. 占满 ~93% 屏幕的外卷大战报框（pad=12, y=10..750）
    const pad = 12;
    const cardX = pad, cardY = 10, cardW = W - pad * 2, cardH = H - 20;
    const statX = cardX + 10, statW = cardW - 20;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 14, 10, 0.94)';
    ctx.strokeStyle = isOnline
      ? '#7CE8A8'
      : isTowerCleared
        ? (isGauntlet ? '#E890FF' : '#FFE68A')
        : isRogue
          ? '#D694FF'
          : isP1Win
            ? '#E8BE68'
            : '#B85A52';
    ctx.lineWidth = 2.4;
    this._drawRoundRect(ctx, cardX, cardY, cardW, cardH, 16);
    ctx.fill();
    ctx.stroke();

    // 上区：古风立绘胜利画报
    const heroH = hasNextStage ? 188 : 226;
    const heroX = cardX + 6, heroY = cardY + 6, heroW = cardW - 12;
    ctx.save();
    this._drawRoundRect(ctx, heroX, heroY, heroW, heroH, 12);
    ctx.clip();

    const hBg = ctx.createLinearGradient(heroX, heroY, heroX + heroW, heroY + heroH);
    hBg.addColorStop(0, isOnline ? '#163C2B' : isRogue ? '#301442' : isP1Win ? '#441B12' : '#24181A');
    hBg.addColorStop(0.55, '#1D120D');
    hBg.addColorStop(1, '#100A08');
    ctx.fillStyle = hBg;
    ctx.fillRect(heroX, heroY, heroW, heroH);

    ctx.fillStyle = isOnline
      ? 'rgba(34, 148, 92, 0.28)'
      : isTowerCleared
        ? (isGauntlet ? 'rgba(130, 42, 186, 0.34)' : 'rgba(196, 122, 22, 0.30)')
        : isRogue
          ? 'rgba(136, 48, 198, 0.30)'
          : isP1Win
            ? 'rgba(176, 42, 28, 0.28)'
            : 'rgba(84, 52, 56, 0.26)';
    ctx.beginPath();
    ctx.moveTo(heroX, heroY);
    ctx.lineTo(heroX + heroW * 0.56, heroY);
    ctx.lineTo(heroX + heroW * 0.36, heroY + heroH);
    ctx.lineTo(heroX, heroY + heroH);
    ctx.closePath();
    ctx.fill();

    const showcaseData = game.lastUnlockedSkin
      ? game.getGeneralWithSkin(game.p1Id, game.lastUnlockedSkin.idx)
      : (isRogue ? p1.data : w.data);
    drawHeroShowcaseBust(ctx, showcaseData, heroX + heroW * 0.74, heroY + heroH * 0.68, hasNextStage ? 1.18 : 1.30, now, -1, false);

    const lShade = ctx.createLinearGradient(heroX, 0, heroX + heroW * 0.72, 0);
    lShade.addColorStop(0, 'rgba(14, 9, 7, 0.92)');
    lShade.addColorStop(0.65, 'rgba(14, 9, 7, 0.50)');
    lShade.addColorStop(1, 'rgba(14, 9, 7, 0)');
    ctx.fillStyle = lShade;
    ctx.fillRect(heroX, heroY, heroW * 0.72, heroH);

    const stageClearedNum = isViral ? game.viralFloor : isGauntlet ? game.gauntletFloor : game.towerFloor;
    const titleMain = en
      ? (isOnline
          ? (isP1Win ? 'DUEL VICTORY' : 'CLOSE DEFEAT')
          : isRogue
            ? (game.rogueFloor >= 6 ? 'WAR GOD RUN' : game.rogueFloor >= 3 ? 'GREAT RUN' : 'RUN ENDED')
            : isTowerCleared
              ? (isGauntlet ? 'TOWER CONQUERED' : 'ALL STAGES CLEARED')
              : isP1Win
                ? (hasNextStage ? `STAGE ${stageClearedNum} CLEAR!` : vtLabelEn)
                : report.isNearMiss
                  ? 'SO CLOSE!'
                  : 'DEFEATED')
      : (isOnline
          ? (isP1Win ? '约战大胜' : '惜败好友')
          : isRogue
            ? (game.rogueFloor >= 6 ? '演武封神' : game.rogueFloor >= 3 ? '百将凯旋' : '初试锋芒')
            : isTowerCleared
              ? (isGauntlet ? '独步天下' : isViral ? '无双封神' : '威震九州')
              : isP1Win
                ? (hasNextStage ? `第 ${stageClearedNum} 关过关!` : (vt.label || '凯旋大胜'))
                : report.isNearMiss
                  ? '功亏一篑'
                  : '惜败沙场');
    const sealChar = isOnline ? (en ? 'VS' : '战') : isRogue ? (en ? '★' : '韬') : isTowerCleared ? (en ? 'S+' : '尊') : isP1Win ? (en ? 'W' : (vt.seal || '胜')) : (en ? '—' : '惜');
    const sealCol = isOnline
      ? (isP1Win ? '#188854' : '#6A3832')
      : isRogue
        ? '#7C2CB8'
        : isTowerCleared
          ? (isGauntlet ? '#9E32C8' : '#D48C1C')
          : isP1Win
            ? (vt.id === 'crush' ? '#D48A18' : vt.id === 'narrow' ? '#1E7A6E' : '#C42822')
            : '#5A4A44';

    this._drawSeal(ctx, heroX + 28, heroY + 30, 38, sealChar, sealCol);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `900 ${en ? (hasNextStage ? 22 : 24) : (hasNextStage ? 28 : 31)}px ${FONT_SERIF}`;
    ctx.strokeStyle = '#140805';
    ctx.lineWidth = 5.5;
    ctx.strokeText(titleMain, heroX + 54, heroY + 14, heroW - 68);
    ctx.fillStyle = isOnline
      ? (isP1Win ? '#98FFC8' : '#F0C2B8')
      : isRogue
        ? '#F2C0FF'
        : isTowerCleared
          ? (isGauntlet ? '#F4B8FF' : '#FFE888')
          : isP1Win
            ? (vt.color || '#FFE68A')
            : '#E2C8BC';
    ctx.fillText(titleMain, heroX + 54, heroY + 14, heroW - 68);

    const vp = game.getViralProfile(game.viralFloor);
    const subLine = en
      ? (isOnline
          ? `Friend Duel · Best of 3  ${p1.wins} : ${p2.wins}`
          : isRogue
            ? `Endless Roguelite · Floor ${game.rogueFloor} (Best: ${game.rogueBestFloor})`
            : isViral
              ? `Daily ${vp.tagEn || vp.tag} (${vp.clearRateEn || vp.clearRate}) · ${isP1Win ? '★Cleared Today' : 'Try Again'}`
              : isGauntlet
                ? (isTowerCleared ? `${p1Name} · 6-Win Tower Champion` : `Tower Floor ${game.gauntletFloor}/6 · ${isP1Win ? 'Cleared' : 'Fallen'}`)
                : isTower
                  ? (isTowerCleared ? `${p1Name} · Daily Boss Cleared` : `Daily Boss ${game.towerFloor}/2 · ${p1.wins}:${p2.wins}`)
                  : `${wName} Wins · Score ${p1.wins} : ${p2.wins}`)
      : (isOnline
          ? `好友约战 · 3局2胜最终比分  ${p1.wins} : ${p2.wins}`
          : isRogue
            ? `无尽肉鸽 · 闯至第 ${game.rogueFloor} 层（历史最高 ${game.rogueBestFloor} 层）`
            : isViral
              ? `每日破阵 ${vp.tag}（${vp.clearRate}）· ${isP1Win ? '★今日破阵达成' : '再接再厉'}`
              : isGauntlet
                ? (isTowerCleared ? `${p1Name} 连胜六关 · 登顶绝塔` : `绝境爬塔 第 ${game.gauntletFloor}/6 关 · ${isP1Win ? '破关晋级' : '止步此关'}`)
                : isTower
                  ? (isTowerCleared ? `${p1Name} 连破二关 · 今日圆满` : `每日名将 第 ${game.towerFloor}/2 关 · 比分 ${p1.wins}:${p2.wins}`)
                  : `${wName} 胜出 · 比分 ${p1.wins} : ${p2.wins}`);
    ctx.fillStyle = '#F2DCB0';
    ctx.font = `700 ${en ? 11 : 12}px ${FONT_SANS}`;
    ctx.fillText(subLine, heroX + 14, heroY + 54, heroW - 24);

    ctx.fillStyle = '#D8C29C';
    ctx.font = `600 11px ${FONT_SANS}`;
    const expProgStr = heroRank && heroRank.next ? ` ${heroRank.exp}/${heroRank.next.minExp}` : '';
    const rankLabel = heroRank ? (en ? ` [${rankFull}${expProgStr}]` : `【${rankFull}${expProgStr}】`) : '';
    ctx.fillText(
      en
        ? (isOnline ? `${p1Name} (Host) VS ${p2Name}` : `${p1Name}${rankLabel}  VS  ${p2Name}`)
        : (isOnline ? `${p1Name}（房主） VS ${p2Name}（好友）` : `我方：${p1Name}${rankLabel}  VS  ${p2Name}`),
      heroX + 14,
      heroY + 74,
      heroW * 0.72
    );

    // 胜利宣言名言条
    const quoteText = en
      ? (isOnline
          ? (isP1Win ? '"A thrilling Best-of-3 victory! Care for a rematch?"' : '"Well played! Let us clash again!"')
          : isRogue
            ? `"Reached Floor ${game.rogueFloor} with ${rogueMods ? rogueMods.totalCount : 0} Tactics stacked!"`
            : isP1Win
              ? `"${wName} stands victorious on the ancient battlefield!"`
              : '"Defeat sharpens the blade. Rise and strike back!"')
      : (isOnline
          ? (isP1Win ? '「三局两胜切磋尽兴！不服再战一轮！」' : '「好友武艺高强，且待我重整旗鼓再战三局！」')
          : isRogue
            ? `「孤军演武至第 ${game.rogueFloor} 层，身负 ${rogueMods ? rogueMods.totalCount : 0} 道兵法奇谋，来日再破新高！」`
            : (vt && vt.respectQuote)
              ? `「${vt.respectQuote}」`
              : (isP1Win ? `「${wName}枪刀所指，何人敢挡！」` : '「胜败乃兵家常事，整军再战！」'));
    const qBoxY = heroY + heroH - (game.lastUnlockedSkin ? 74 : 46);
    const qBoxH = 40;
    ctx.fillStyle = 'rgba(12, 8, 6, 0.85)';
    ctx.strokeStyle = isOnline ? 'rgba(124, 232, 168, 0.65)' : isRogue ? 'rgba(216, 152, 255, 0.68)' : isP1Win ? 'rgba(238, 196, 102, 0.72)' : 'rgba(180, 128, 118, 0.55)';
    ctx.lineWidth = 1.3;
    this._drawRoundRect(ctx, heroX + 10, qBoxY, heroW - 20, qBoxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFF5DD';
    ctx.font = `700 ${en ? 11 : 11.5}px ${en ? FONT_SANS : FONT_SERIF}`;
    const qLines = this._wrapTextLines(ctx, quoteText, heroW - 34, 2);
    qLines.forEach((ln, idx) => {
      ctx.fillText(ln, heroX + 18, qBoxY + (qLines.length === 1 ? 13 : 5 + idx * 15));
    });

    if (game.lastUnlockedSkin) {
      const uY = heroY + heroH - 28;
      const isUltSkin = !!game.lastUnlockedSkin.ultimate;
      const isMilestone = !!(game.viralMilestoneSkin && game.viralMilestoneSkin.name === game.lastUnlockedSkin.name);
      ctx.fillStyle = isUltSkin ? 'rgba(148, 48, 206, 0.94)' : isMilestone ? 'rgba(182, 52, 128, 0.94)' : 'rgba(196, 122, 22, 0.94)';
      ctx.fillRect(heroX, uY, heroW, 28);
      ctx.fillStyle = '#FFFDF0';
      ctx.font = `800 11.5px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const skLabel = unlockSkinLabel(game.lastUnlockedSkin);
      const kindLbl = en
        ? (isUltSkin ? '★ Mythic Skin' : isMilestone ? '🎁 3-Day Skin' : (game.lastUnlockedSkin.kind === 'weapon' ? '✦ Weapon Skin' : '✦ Armor Skin'))
        : (isUltSkin ? '★ 终极皮肤' : isMilestone ? '🎁 累计全通3天赠' : (game.lastUnlockedSkin.kind === 'weapon' ? '✦ 新神兵皮肤' : '✦ 新战甲皮肤'));
      ctx.fillText(en ? `Unlocked ${kindLbl}: ${skLabel}` : `恭喜解锁${kindLbl}：【${skLabel}】`, heroX + heroW * 0.5, uY + 14, heroW - 14);
    }
    ctx.restore(); // end hero clip

    // 战区/官爵/首通/累计全通激励横条
    const hookY = heroY + heroH + 8;
    const hookH = 34;
    const gainPts = isRogue
      ? Math.max(0, game.viralLastGain || game.rogueTotalPts || 0)
      : (game.viralLastGain || vp.rewardPts);
    const fullDays = game.viralFullClearDays || 0;
    const fullCycle = fullDays % 3;
    ctx.save();
    let hookBg0 = 'rgba(168, 46, 24, 0.92)';
    let hookBg1 = 'rgba(104, 24, 16, 0.94)';
    let hookStroke = '#FFE484';
    let hookText = '';
    if (isOnline) {
      hookBg0 = 'rgba(20, 96, 62, 0.94)';
      hookBg1 = 'rgba(14, 58, 40, 0.96)';
      hookStroke = '#88FFC0';
      hookText = en
        ? `⚔ Best-of-3 Complete · Room ${game.room.roomCode || '----'} · Rematch anytime!`
        : `⚔ 好友约战 · 3局2胜完赛！房号 ${game.room.roomCode || '----'} · 可原房直接再战！`;
    } else if (game.viralMilestoneSkin && isViral && isP1Win) {
      hookBg0 = 'rgba(168, 38, 124, 0.96)';
      hookBg1 = 'rgba(96, 22, 134, 0.96)';
      hookStroke = '#FFF09E';
      hookText = en
        ? `🎁 ${fullDays} Full Clears! Unlocked [${unlockSkinLabel(game.viralMilestoneSkin)}] · +${gainPts} Pts!`
        : `🎁 累计全通 ${fullDays} 天！永久送外观【${game.viralMilestoneSkin.name}】· +${gainPts} 分！`;
    } else if (game.viralRankUp) {
      hookBg0 = 'rgba(168, 92, 16, 0.96)';
      hookBg1 = 'rgba(116, 36, 128, 0.96)';
      hookStroke = '#FFF09E';
      const upTitle = en ? (game.viralRankUp.fullTitleEn || game.viralRankUp.fullTitle) : game.viralRankUp.fullTitle;
      hookText = en
        ? `★ RANK UP! ${p1Name} promoted to [${upTitle}] · +${gainPts} Pts`
        : `★ 官爵晋升！【${p1Name}】荣升【${upTitle}】· 战区 +${gainPts} 分`;
    } else if (game.viralNewSpeedRecord && isViral && isP1Win) {
      hookBg0 = 'rgba(182, 98, 16, 0.96)';
      hookBg1 = 'rgba(116, 46, 14, 0.96)';
      hookStroke = '#FFE684';
      hookText = en
        ? `⚡ New Speed Record ${Math.round(report.elapsed)}s! +${gainPts} Pts · +${game.viralLastExpGain || 0} XP`
        : `⚡ 今日破阵新纪录 ${Math.round(report.elapsed)}秒！战区 +${gainPts} 分 · 历练 +${game.viralLastExpGain || 0}`;
    } else if (isRogue) {
      hookBg0 = 'rgba(112, 34, 168, 0.95)';
      hookBg1 = 'rgba(62, 18, 102, 0.96)';
      hookStroke = '#F0BEFF';
      hookText = en
        ? `◆ Floor ${game.rogueFloor} · ${rogueMods ? rogueMods.totalCount : 0} Tactics · +${gainPts} Pts for ${provName}`
        : `◆ 百将演武第 ${game.rogueFloor} 层 · 已叠 ${rogueMods ? rogueMods.totalCount : 0} 张兵法 · 为【${provName}】+${gainPts} 分`;
    } else if (isViral && isP1Win) {
      const fullHint = en
        ? (fullDays > 0 && fullCycle === 0 ? `${fullDays}d Full Clear` : `Skin ${fullCycle}/3d`)
        : (fullDays > 0 && fullCycle === 0 ? `累计全通${fullDays}天` : `全通${fullCycle}/3天送皮`);
      hookText = en
        ? `⚑ [Daily Clear] +${gainPts} Pts · +${game.viralLastExpGain || 0} XP · ${fullHint}`
        : `⚑ 【今日破阵】战区+${gainPts}分 · 历练+${game.viralLastExpGain || 0} · ${fullHint}`;
    } else if (!isP1Win && report.isNearMiss) {
      hookBg0 = 'rgba(196, 36, 26, 0.96)';
      hookBg1 = 'rgba(122, 18, 18, 0.96)';
      hookStroke = '#FF9C78';
      hookText = en
        ? `⚔ Boss had only ${report.enemyRemainHpPct}% HP left! One more combo to win!`
        : `⚔ 仅差对手 ${report.enemyRemainHpPct}% 体力！差一招就能为【${provName}】拿分！`;
    } else if (!isP1Win) {
      hookBg0 = 'rgba(66, 34, 24, 0.92)';
      hookBg1 = 'rgba(34, 18, 14, 0.94)';
      hookStroke = '#E8AE68';
      hookText = en
        ? '◆ Tip: Use Crouch+ATK Backstab, Guard Escape, or 5s Invincible to turn the tide!'
        : '◆ 破关秘诀：连挨两刀可震气脱身，善用下蹲绕背与【5秒战神金身】破局！';
    } else {
      hookText = en
        ? `⚑ ${provName} Rank #${myProv.rank} · Streak ${Math.max(1, game.getEffectiveLoginStreak())}d`
        : `⚑ 【${provName}】演武榜第 ${myProv.rank} 名 · 已连签 ${Math.max(1, game.getEffectiveLoginStreak())} 天`;
    }
    const hg = ctx.createLinearGradient(statX, hookY, statX + statW, hookY);
    hg.addColorStop(0, hookBg0);
    hg.addColorStop(1, hookBg1);
    ctx.fillStyle = hg;
    ctx.strokeStyle = hookStroke;
    ctx.lineWidth = 1.5;
    this._drawRoundRect(ctx, statX, hookY, statW, hookH, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFDF0';
    ctx.font = `800 11.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hookText, statX + statW * 0.5, hookY + hookH * 0.5 + 0.5, statW - 14);
    ctx.restore();

    // 统一定义主按钮配置（非激励续战动作均走 game.runWithMidgameAd，看激励视频后自动跳过防串播！）
    const primaryBtn = isOnline
      ? {
          id: 'online_rematch',
          guide: en ? '▼ Instant rematch in the same room ▼' : '▼ 原房直接续战，无需重发链接 ▼',
          title: en ? 'REMATCH · BEST OF 3 ▶' : '再来一局 · 3局2胜 ▶',
          sub: en ? `Room ${game.room.roomCode || '----'} · Start next Best-of-3 duel` : `房号 ${game.room.roomCode || '----'} · 与好友立即开启下一轮 3 局 2 胜`,
          c0: '#14B864', c1: '#0A6838', base3d: '#053A1E', glow: 'rgba(56, 232, 138, 0.72)', border: '#D4FFE8',
          fn: () => game.rematchOnline(),
        }
      : isRogue
        ? {
            id: 'rogue_again',
            guide: '',
            title: en ? 'NEW ROGUELITE RUN ▶' : '再开无尽肉鸽 · 冲更高层 ▶',
            sub: en ? `Floor ${game.rogueFloor} (Best: ${game.rogueBestFloor}) · Build new tactics` : `本局第 ${game.rogueFloor} 层（最高 ${game.rogueBestFloor} 层）· 重新构筑神兵法`,
            c0: '#A832EC', c1: '#561088', base3d: '#2E084C', glow: 'rgba(214, 118, 255, 0.65)', border: '#F6CCFF',
            fn: () => game.runWithMidgameAd(() => game.startRoguelike()),
          }
        : isViral
          ? (isP1Win
              ? (game.viralFloor === 1
                  ? {
                      id: 'viral_next_2',
                      guide: en ? '▼ Stage 1 Clear! Tap below for Stage 2 ▼' : '▼ 第 1 关已通关！点这里继续打下一关 ▼',
                      title: en ? 'NEXT STAGE · STAGE 2 ▶' : '下一关 · 第 2 关 ▶',
                      sub: en ? 'Challenge the Grandmaster Boss · +15 Pts & Skin' : '点此继续挑战「宗师名将」· 赢 +15 积分 & 新皮肤',
                      c0: '#FF6B1A', c1: '#D62418', base3d: '#760E0A', glow: 'rgba(255, 138, 42, 0.85)', border: '#FFF8B8',
                      fn: () => game.runWithMidgameAd(() => game.nextViralFloor()),
                    }
                  : game.viralFloor === 2
                    ? {
                        id: 'viral_next_3',
                        guide: en ? '▼ Stage 2 Clear! Final Boss awaits below ▼' : '▼ 第 2 关已通关！点这里挑战最终决胜关 ▼',
                        title: en ? 'FINAL STAGE · STAGE 3 ▶' : '下一关 · 第 3 关 ▶',
                        sub: en ? 'Face the Peerless Final Boss · +50 Pts!' : '点此继续挑战「无双封神」· 单局决胜赢 +50 积分',
                        c0: '#DA3AF4', c1: '#7E14AA', base3d: '#42085C', glow: 'rgba(232, 116, 255, 0.85)', border: '#FCD8FF',
                        fn: () => game.runWithMidgameAd(() => game.nextViralFloor()),
                      }
                    : {
                        id: 'viral_to_freeduel',
                        guide: en ? '▼ Daily 3-Stage Complete! Unlimited duels below ▼' : '▼ 今日三关已圆满封榜！可前往自由单挑畅战 ▼',
                        title: en ? '⚔ PLAY FREE DUEL · BEST OF 3 ▶' : '⚔ 畅玩自由单挑 · 3局2胜 ▶',
                        sub: en ? `Daily Gauntlet Done (Once Daily) · Enjoy Free Duels` : `每日破阵限通一次已达成 · 自由单挑随时无限开打`,
                        c0: '#1EA868', c1: '#126444', base3d: '#093824', glow: 'rgba(84, 240, 162, 0.72)', border: '#AEFFD4',
                        fn: () => game.runWithMidgameAd(() => game.openFreeDuel()),
                      })
              : {
                  id: 'viral_revenge',
                  guide: '',
                  title: en ? `RETRY · STAGE ${game.viralFloor} ▶` : `立即重战 · 第 ${game.viralFloor} 关 ▶`,
                  sub: en ? `Strike back and win points for ${provName}` : `重整旗鼓 · 再次挑战为【${provName}】冲榜`,
                  c0: '#E6321E', c1: '#7E120C', base3d: '#4A0A06', glow: 'rgba(255, 96, 56, 0.68)', border: '#FFE898',
                  fn: () => game.runWithMidgameAd(() => game.startViralRush(game.viralFloor)),
                })
          : isGauntlet
            ? (isTowerCleared
                ? {
                    id: 'gauntlet_armory',
                    guide: '',
                    title: en ? 'OPEN ARMORY · MYTHIC SKIN ▶' : '前往宝阁 · 试穿终极神装 ▶',
                    sub: en ? '6-Win Tower Cleared! Mythic Armor unlocked!' : '六连胜通关！绝境爬塔专属 3 阶终极皮肤已永久解锁',
                    c0: '#A62ED6', c1: '#54127A', base3d: '#2E0844', glow: 'rgba(224, 128, 255, 0.68)', border: '#F4C4FF',
                    fn: () => game.openSkins(game.p1Id),
                  }
                : isP1Win
                  ? {
                      id: 'gauntlet_next',
                      guide: en ? `▼ Floor ${game.gauntletFloor}/6 Clear! Next floor below ▼` : `▼ 第 ${game.gauntletFloor}/6 关已破！点这里打下一关 ▼`,
                      title: en ? `NEXT FLOOR · ${game.gauntletFloor + 1}/6 ▶` : `下一关 · 爬塔第 ${game.gauntletFloor + 1} 关 ▶`,
                      sub: en ? 'Push for 6-Win Mythic Armor Skin!' : '点此继续挑战 · 冲刺 6 连胜独享 3 阶终极皮肤',
                      c0: '#FF6B1A', c1: '#D42418', base3d: '#760E0A', glow: 'rgba(255, 132, 42, 0.85)', border: '#FFF8B8',
                      fn: () => game.runWithMidgameAd(() => game.nextGauntletFloor()),
                    }
                  : canAdRevive
                    ? {
                        id: 'gauntlet_ad_revive',
                        guide: '',
                        title: en
                          ? ((game.isItchFreeMode && game.isItchFreeMode()) ? `✦ FREE CONTINUE · F${game.gauntletFloor}` : `▶ WATCH AD · CONTINUE F${game.gauntletFloor}`)
                          : (game.isWxFreeAdMode() ? `✦ 首版限免续战 · 第 ${game.gauntletFloor} 关 ▶` : `看广告续战 · 第 ${game.gauntletFloor} 关 ▶`),
                        sub: en
                          ? ((game.isItchFreeMode && game.isItchFreeMode()) ? 'Free Continue (1x) · Keep your Tower streak' : 'Rewarded Continue (1x) · Keep your Tower streak')
                          : (game.isWxFreeAdMode() ? '首版限免（限 1 次）· 保留爬塔连胜进度不重置' : '激励广告（限 1 次）· 保留爬塔连胜进度不重置'),
                        c0: '#DC8618', c1: '#7A420C', base3d: '#462406', glow: 'rgba(255, 198, 72, 0.68)', border: '#FFF4A8',
                        fn: () => game.reviveGauntletWithAd(),
                      }
                    : {
                        id: 'gauntlet_retry',
                        guide: '',
                        title: en ? 'RETRY 6-FLOOR TOWER ▶' : '重开绝境爬塔 · 冲六连胜 ▶',
                        sub: en ? 'Beat all 6 floors to unlock Mythic Armor Skin' : '通关 6 连胜即可永久解锁当前名将 3 阶终极皮肤',
                        c0: '#DC321C', c1: '#78120C', base3d: '#460A06', glow: 'rgba(255, 104, 58, 0.65)', border: '#FFE898',
                        fn: () => game.runWithMidgameAd(() => game.startGauntlet()),
                      })
            : isTower
              ? (isTowerCleared
                  ? {
                      id: 'tower_armory',
                      guide: '',
                      title: en ? 'OPEN ARMORY · NEW SKIN ▶' : '前往宝阁 · 查看新皮肤 ▶',
                      sub: en ? 'Daily Boss Cleared! New Skin unlocked' : '今日名将挑战双关圆满！已解锁新战甲/神兵',
                      c0: '#D6821E', c1: '#743E0C', base3d: '#402206', glow: 'rgba(255, 194, 72, 0.65)', border: '#FFF0A0',
                      fn: () => game.openSkins(game.p1Id),
                    }
                  : isP1Win
                    ? {
                        id: 'tower_next',
                        guide: en ? '▼ Stage 1 Clear! Face Final Boss below ▼' : '▼ 第 1 关已过！点这里继续打最终守将 ▼',
                        title: en ? 'NEXT STAGE · STAGE 2 ▶' : '下一关 · 第 2 关 ▶',
                        sub: en ? 'Defeat the Daily Boss to unlock a new skin' : '点此继续挑战今日名将最终关 · 赢取新外观',
                        c0: '#FF6B1A', c1: '#D42418', base3d: '#760E0A', glow: 'rgba(255, 132, 42, 0.85)', border: '#FFF8B8',
                        fn: () => game.runWithMidgameAd(() => game.nextTowerFloor()),
                      }
                    : {
                        id: 'tower_retry',
                        guide: '',
                        title: en ? 'RETRY DAILY BOSS ▶' : '立即重战 · 每日名将 ▶',
                        sub: en ? 'Challenge today\'s featured warrior again' : '整顿阵势 · 再次迎战今日守擂名将',
                        c0: '#DC321C', c1: '#78120C', base3d: '#460A06', glow: 'rgba(255, 104, 58, 0.65)', border: '#FFE898',
                        fn: () => game.runWithMidgameAd(() => game.startTower()),
                      })
              : {
                  id: 'rematch',
                  guide: '',
                  title: (game.mode === 'ai' && (game.freeDuelRoundsToWin || 2) < 2)
                    ? (en ? '⚡ REMATCH · 1 ROUND ▶' : '⚡ 继续开战 · 再战一局 ▶')
                    : (en ? '⚔ REMATCH · BEST OF 3 ▶' : '⚔ 再来一局 · 3局2胜 ▶'),
                  sub: (game.mode === 'ai' && (game.p1Random || game.p2Random))
                    ? (en ? 'Auto-rolls new random warriors & arena!' : '保持随机开关 · 自动抽取新名将与战场开打')
                    : (en ? 'Jump right back into another duel' : '趁热打铁 · 再与名将切磋一番'),
                  c0: '#E2341E', c1: '#7C120E', base3d: '#480A08', glow: 'rgba(255, 108, 56, 0.65)', border: '#FFE898',
                  fn: () => game.runWithMidgameAd(() => game.startMatch()),
                };

    // 通用工具：绘制巨型 3D 立体脉冲主按钮
    const drawMega3DPrimaryBtn = (yTop, btnH, isMega) => {
      const pulse = 0.5 + 0.5 * Math.sin(now * 5.6);
      const arrowBounce = Math.sin(now * 7.8) * 4.5;
      const depth3d = isMega ? 8 : 6;

      ctx.save();
      ctx.fillStyle = primaryBtn.base3d || '#640E0A';
      this._drawRoundRect(ctx, statX, yTop + depth3d, statW, btnH, 16);
      ctx.fill();

      ctx.shadowColor = primaryBtn.glow;
      ctx.shadowBlur = (isMega ? 18 : 12) + pulse * (isMega ? 18 : 12);
      const ag = ctx.createLinearGradient(statX, yTop, statX, yTop + btnH);
      ag.addColorStop(0, primaryBtn.c0);
      ag.addColorStop(1, primaryBtn.c1);
      ctx.fillStyle = ag;
      ctx.strokeStyle = primaryBtn.border;
      ctx.lineWidth = isMega ? 3.4 : 2.6;
      this._drawRoundRect(ctx, statX, yTop, statW, btnH, 16);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.save();
      this._drawRoundRect(ctx, statX + 2, yTop + 2, statW - 4, btnH - 4, 14);
      ctx.clip();
      const sheenCycle = (now * 0.85) % 1.5;
      if (sheenCycle < 1.0) {
        const sx0 = statX - 60 + sheenCycle * (statW + 150);
        const sheenG = ctx.createLinearGradient(sx0 - 42, yTop, sx0 + 42, yTop + btnH);
        sheenG.addColorStop(0, 'rgba(255, 252, 230, 0)');
        sheenG.addColorStop(0.5, 'rgba(255, 252, 230, 0.38)');
        sheenG.addColorStop(1, 'rgba(255, 252, 230, 0)');
        ctx.fillStyle = sheenG;
        ctx.beginPath();
        ctx.moveTo(sx0 - 16, yTop);
        ctx.lineTo(sx0 + 38, yTop);
        ctx.lineTo(sx0 - 2, yTop + btnH);
        ctx.lineTo(sx0 - 56, yTop + btnH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 250, 234, 0.18)';
      ctx.fillRect(statX, yTop, statW, btnH * 0.44);
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${isMega ? (en ? 24 : 30) : (en ? 20 : 23)}px ${FONT_SERIF}`;
      ctx.strokeStyle = 'rgba(28, 4, 2, 0.92)';
      ctx.lineWidth = isMega ? 5.2 : 4.2;
      const titleY = yTop + (isMega ? 36 : 29);
      const subY = yTop + (isMega ? 72 : 56);
      ctx.strokeText(primaryBtn.title, statX + statW * 0.5 - (isMega ? 10 : 0), titleY, statW - (isMega ? 74 : 46));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(primaryBtn.title, statX + statW * 0.5 - (isMega ? 10 : 0), titleY, statW - (isMega ? 74 : 46));

      ctx.fillStyle = '#FFF3B2';
      ctx.font = `800 ${isMega ? 12 : 11}px ${FONT_SANS}`;
      ctx.fillText(primaryBtn.sub, statX + statW * 0.5 - (isMega ? 8 : 0), subY, statW - (isMega ? 68 : 36));

      if (isMega) {
        const ripCx = statX + statW - 34;
        const ripCy = yTop + btnH * 0.5;
        const rPhase = (now * 1.45) % 1.0;
        ctx.strokeStyle = `rgba(255, 248, 196, ${(1 - rPhase) * 0.85})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(ripCx, ripCy, 12 + rPhase * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FFF6B0';
        ctx.font = `900 30px ${FONT_SANS}`;
        ctx.fillText('»', ripCx + arrowBounce * 0.6, ripCy);
      }
      ctx.restore();

      this._addBtn(`res_${primaryBtn.id}`, statX, yTop, statW, btnH + depth3d, primaryBtn.fn);
    };

    const mm = Math.floor(report.elapsed / 60);
    const ss = Math.floor(report.elapsed % 60);
    const durStr = en
      ? (mm > 0 ? `${mm}m${String(ss).padStart(2, '0')}s` : `${ss}s`)
      : (mm > 0 ? `${mm}分${String(ss).padStart(2, '0')}秒` : `${ss}秒`);
    const canTriple = (isViral && isP1Win) || (isRogue && (game.rogueTotalPts || game.viralLastGain || 0) > 0);
    let afterActY = 0;

    if (hasNextStage) {
      const stageBoxY = hookY + hookH + 12;
      const stageBoxH = 166;
      const bounceY = Math.sin(now * 6.4) * 3.5;

      ctx.save();
      const sbG = ctx.createLinearGradient(statX, stageBoxY, statX, stageBoxY + stageBoxH);
      sbG.addColorStop(0, 'rgba(68, 26, 14, 0.92)');
      sbG.addColorStop(1, 'rgba(30, 14, 10, 0.96)');
      ctx.fillStyle = sbG;
      ctx.strokeStyle = 'rgba(255, 228, 124, 0.72)';
      ctx.lineWidth = 1.8;
      this._drawRoundRect(ctx, statX, stageBoxY, statW, stageBoxH, 16);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFE878';
      ctx.font = `900 ${en ? 12.5 : 13.5}px ${FONT_SANS}`;
      ctx.fillText(primaryBtn.guide || (en ? '▼ Tap below for the Next Stage ▼' : '▼ 点击下方巨型按钮，立刻继续挑战下一关 ▼'), statX + statW * 0.5, stageBoxY + 21 + bounceY, statW - 18);
      ctx.restore();

      const megaY = stageBoxY + 42;
      const megaH = 98;
      drawMega3DPrimaryBtn(megaY, megaH, true);

      const subActY = stageBoxY + stageBoxH + 14;
      const subActH = 44;
      if (canTriple) {
        const basePts = game.viralLastGain || vp.rewardPts;
        const extraPts = basePts * 2;
        ctx.save();
        if (game.viralTripleClaimed) {
          ctx.fillStyle = 'rgba(22, 62, 42, 0.86)';
          ctx.strokeStyle = 'rgba(136, 232, 168, 0.65)';
          ctx.lineWidth = 1.4;
          this._drawRoundRect(ctx, statX, subActY, statW, subActH, 11);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#B8FFD0';
          ctx.font = `800 12.5px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            en
              ? `✓ 3x Points Claimed (+${game.viralLastGain} Pts for ${provName})`
              : `✓ 本局战区积分已 ×3 倍（共为【${provName}】+${game.viralLastGain} 分）`,
            statX + statW * 0.5,
            subActY + subActH * 0.5,
            statW - 18
          );
        } else {
          const tg = ctx.createLinearGradient(statX, subActY, statX + statW, subActY);
          tg.addColorStop(0, '#146E44');
          tg.addColorStop(0.5, '#1D945B');
          tg.addColorStop(1, '#125E3A');
          ctx.fillStyle = tg;
          ctx.strokeStyle = '#FFE484';
          ctx.lineWidth = 1.7;
          this._drawRoundRect(ctx, statX, subActY, statW, subActH, 11);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFFDF2';
          ctx.font = `800 13px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            en
              ? ((game.isItchFreeMode && game.isItchFreeMode())
                ? `✦ Free Bonus · 3x Score (+${extraPts} Pts)`
                : `▶ Watch Ad · 3x Score Bonus (+${extraPts} Pts)`)
              : (game.isWxFreeAdMode()
                ? `✦ 首版限免 · 本局战区积分 ×3（额外 +${extraPts} 分）`
                : `▶ 看广告 · 本局战区积分 ×3（额外 +${extraPts} 分）`),
            statX + statW * 0.5,
            subActY + subActH * 0.5,
            statW - 18
          );
          this._addBtn('res_triple_score', statX, subActY, statW, subActH, () => game.claimViralTripleScore());
        }
        ctx.restore();
      }

      const sumY = canTriple ? (subActY + subActH + 12) : subActY;
      const sumH = 112;
      ctx.save();
      ctx.fillStyle = 'rgba(26, 19, 14, 0.90)';
      ctx.strokeStyle = 'rgba(218, 178, 96, 0.36)';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, statX, sumY, statW, sumH, 12);
      ctx.fill();
      ctx.stroke();

      const rSeal = en ? (report.rank.sealEn || report.rank.seal) : report.rank.seal;
      const rTitle = en ? (report.rank.titleEn || report.rank.title) : report.rank.title;
      this._drawSeal(ctx, statX + 30, sumY + 30, 38, rSeal, '#B82820');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = report.rank.color;
      ctx.font = `900 15.5px ${FONT_SERIF}`;
      ctx.fillText(en ? `Rating · ${rTitle}` : `本关评定 · ${rTitle}`, statX + 58, sumY + 21);
      ctx.fillStyle = '#E8D8B8';
      ctx.font = `700 11px ${FONT_SANS}`;
      ctx.fillText(
        en ? `Battle Score: ${report.beatPct.toFixed(1)} / 100` : `演武基准评分：${report.beatPct.toFixed(1)} 分（单机估算）`,
        statX + 58,
        sumY + 41
      );

      const miniItems = en
        ? [
            { k: 'Max Combo', v: `${report.maxCombo}x`, c: '#FFE478' },
            { k: 'Blk/Pry', v: `${report.blocks}/${report.parries}`, c: '#8CE2FF' },
            { k: 'Time', v: durStr, c: '#98F5AC' },
            { k: 'Rank', v: rankShort, c: '#FFAE78' },
          ]
        : [
            { k: '最高连击', v: `${report.maxCombo} 连`, c: '#FFE478' },
            { k: '格挡弹反', v: `${report.blocks}/${report.parries}`, c: '#8CE2FF' },
            { k: '破阵用时', v: durStr, c: '#98F5AC' },
            { k: '当前官爵', v: rankShort, c: '#FFAE78' },
          ];
      const mGap = 6, mW = (statW - 20 - mGap * 3) / 4, mY = sumY + 60, mH = 42;
      miniItems.forEach((mi, idx) => {
        const mx = statX + 10 + idx * (mW + mGap);
        ctx.fillStyle = 'rgba(16, 12, 9, 0.86)';
        this._drawRoundRect(ctx, mx, mY, mW, mH, 7);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#B8A890';
        ctx.font = `600 9.5px ${FONT_SANS}`;
        ctx.fillText(mi.k, mx + mW * 0.5, mY + 13);
        ctx.fillStyle = mi.c;
        ctx.font = `900 ${en ? 12 : 13.5}px ${FONT_SERIF}`;
        ctx.fillText(mi.v, mx + mW * 0.5, mY + 30, mW - 6);
      });
      ctx.restore();
      afterActY = sumY + sumH;
    } else {
      const statY = hookY + hookH + 8;
      const rankBoxH = 72;
      const rbg = ctx.createLinearGradient(statX, statY, statX + statW, statY + rankBoxH);
      rbg.addColorStop(0, 'rgba(54, 34, 18, 0.96)');
      rbg.addColorStop(1, 'rgba(26, 17, 12, 0.96)');
      ctx.fillStyle = rbg;
      ctx.strokeStyle = report.rank.color;
      ctx.lineWidth = 1.8;
      this._drawRoundRect(ctx, statX, statY, statW, rankBoxH, 12);
      ctx.fill();
      ctx.stroke();

      const rSeal = en ? (report.rank.sealEn || report.rank.seal) : report.rank.seal;
      const rTitle = en ? (report.rank.titleEn || report.rank.title) : report.rank.title;
      const rDesc = en ? (report.rank.descEn || report.rank.desc) : report.rank.desc;
      this._drawSeal(ctx, statX + 36, statY + 36, 46, rSeal, isP1Win ? '#B82820' : '#4E3F39');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = report.rank.color;
      ctx.font = `900 ${en ? 15.5 : 17}px ${FONT_SERIF}`;
      ctx.fillText(
        en
          ? (isOnline ? `Best-of-3 Score · ${p1.wins} : ${p2.wins}` : `Rating · ${rTitle}`)
          : (isOnline ? `3局2胜最终比分 · ${p1.wins} : ${p2.wins}` : `战绩评定 · ${rTitle}`),
        statX + 70,
        statY + 8
      );
      ctx.textAlign = 'right';
      ctx.fillStyle = '#E8D8B8';
      ctx.font = `600 10px ${FONT_SANS}`;
      ctx.fillText(rDesc, statX + statW - 12, statY + 11, 140);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#FFF5D0';
      ctx.font = `800 12px ${FONT_SANS}`;
      const preLbl = en ? 'Combat Score: ' : '演武战力基准：';
      ctx.fillText(preLbl, statX + 70, statY + 32);
      const preW = ctx.measureText(preLbl).width;
      ctx.fillStyle = '#FFE46B';
      ctx.font = `900 16px ${FONT_SANS}`;
      const pctStr = en ? `${report.beatPct.toFixed(1)}` : `${report.beatPct.toFixed(1)} 分`;
      ctx.fillText(pctStr, statX + 70 + preW, statY + 29);
      const pctW = ctx.measureText(pctStr).width;
      ctx.fillStyle = '#C8B898';
      ctx.font = `600 10px ${FONT_SANS}`;
      ctx.fillText(en ? ' / 100' : '（单机演武估算）', statX + 70 + preW + pctW + 2, statY + 33);

      const pbX = statX + 70, pbY = statY + 53, pbW = statW - 84, pbH = 10;
      ctx.fillStyle = 'rgba(10, 7, 5, 0.90)';
      this._drawRoundRect(ctx, pbX, pbY, pbW, pbH, 5);
      ctx.fill();
      const pFillW = Math.max(12, pbW * (report.beatPct / 100));
      const pGrad = ctx.createLinearGradient(pbX, pbY, pbX + pbW, pbY);
      pGrad.addColorStop(0, '#C86420');
      pGrad.addColorStop(0.55, '#F4C648');
      pGrad.addColorStop(1, '#FFF4A8');
      ctx.fillStyle = pGrad;
      this._drawRoundRect(ctx, pbX, pbY, pFillW, pbH, 5);
      ctx.fill();

      const fourthCard = en
        ? (isOnline
            ? { label: 'Duel Format', val: 'Best of 3', sub: `Room ${game.room.roomCode || '----'} · ${isP1Win ? 'Victory' : 'Rematch'}`, col: '#88FFC0' }
            : isRogue
              ? { label: 'Roguelite Build', val: `${rogueMods ? rogueMods.totalCount : 0} Tactics`, sub: `Floor ${game.rogueFloor} · Best: ${game.rogueBestFloor}`, col: '#E8A8FF' }
              : isViral
                ? { label: 'Hero Rank · Break', val: rankFull, sub: `Flash ${report.perfectFlashes || 0} · Break ${report.guardBreaks}`, col: '#FFAE78' }
                : { label: 'Flash · Break', val: `${report.perfectFlashes || 0} Flashes`, sub: `Break ${report.guardBreaks} · Synergy ${report.synergyHits}`, col: '#FFAE78' })
        : (isOnline
            ? { label: '好友约战赛制', val: '3 局 2 胜', sub: `房号 ${game.room.roomCode || '----'} · ${isP1Win ? '技高一筹' : '再战一轮'}`, col: '#88FFC0' }
            : isRogue
              ? { label: '肉鸽兵法构筑', val: `已叠 ${rogueMods ? rogueMods.totalCount : 0} 张`, sub: `闯至第 ${game.rogueFloor} 层 · 历史最高 ${game.rogueBestFloor} 层`, col: '#E8A8FF' }
              : isViral
                ? { label: '武将官爵 · 破防', val: rankFull, sub: `一闪 ${report.perfectFlashes || 0} 次 · 破防 ${report.guardBreaks} 次`, col: '#FFAE78' }
                : { label: '完美一闪 · 破防', val: `一闪 ${report.perfectFlashes || 0} 次`, sub: `破防 ${report.guardBreaks} 次 · 连携 ${report.synergyHits} 次`, col: '#FFAE78' });

      const statCards = en
        ? [
            {
              label: 'Max Combo',
              val: `${report.maxCombo} Hits`,
              sub: report.maxCombo >= 8 ? 'Unstoppable Flow!' : report.maxCombo >= 3 ? 'Solid Rhythm' : 'Tap ATK to chain combos',
              col: '#FFE478',
            },
            {
              label: 'Blocks & Parries',
              val: `${report.blocks} Blocks`,
              sub: `${report.parries} Perfect Parries`,
              col: '#8CE2FF',
            },
            {
              label: 'Time & HP Left',
              val: durStr,
              sub: isP1Win
                ? (game.viralBestClearSec ? `HP ${report.hpPct}% · Best ${game.viralBestClearSec}s` : `HP Left ${report.hpPct}%`)
                : `Boss HP ${Math.max(1, Math.round((p2.hp / Math.max(1, p2.maxHp)) * 100))}%`,
              col: '#98F5AC',
            },
            fourthCard,
          ]
        : [
            {
              label: '最高连击',
              val: `${report.maxCombo} 连击`,
              sub: report.maxCombo >= 8 ? '行云流水 · 燃屏压制' : report.maxCombo >= 3 ? '编钟递升 · 气势如虹' : '单点连斩可自动贴身',
              col: '#FFE478',
            },
            {
              label: '格挡与弹反',
              val: `${report.blocks} 次格挡`,
              sub: `含 ${report.parries} 次完美弹反`,
              col: '#8CE2FF',
            },
            {
              label: '耗时与余力',
              val: durStr,
              sub: isP1Win
                ? (game.viralBestClearSec ? `凯旋余力 ${report.hpPct}% · 纪录 ${game.viralBestClearSec}秒` : `凯旋余力 ${report.hpPct}%`)
                : `对手余力 ${Math.max(1, Math.round((p2.hp / Math.max(1, p2.maxHp)) * 100))}%`,
              col: '#98F5AC',
            },
            fourthCard,
          ];
      const gTop = statY + rankBoxH + 8;
      const gGap = 8;
      const cellW = (statW - gGap) * 0.5;
      const cellH = 56;
      statCards.forEach((sc, idx) => {
        const colIdx = idx % 2;
        const rowIdx = Math.floor(idx / 2);
        const sx = statX + colIdx * (cellW + gGap);
        const sy = gTop + rowIdx * (cellH + gGap);
        ctx.fillStyle = 'rgba(28, 20, 15, 0.94)';
        ctx.strokeStyle = 'rgba(218, 178, 96, 0.40)';
        ctx.lineWidth = 1.2;
        this._drawRoundRect(ctx, sx, sy, cellW, cellH, 10);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#C8B89A';
        ctx.font = `700 10.5px ${FONT_SANS}`;
        ctx.fillText(sc.label, sx + 10, sy + 6);
        ctx.fillStyle = sc.col;
        ctx.font = `900 ${en ? 15.5 : 17.5}px ${FONT_SERIF}`;
        ctx.fillText(sc.val, sx + 10, sy + 20, cellW - 18);
        ctx.fillStyle = '#DFD0B4';
        ctx.font = `600 9.5px ${FONT_SANS}`;
        ctx.fillText(sc.sub, sx + 10, sy + 41, cellW - 18);
      });

      const actY = gTop + cellH * 2 + gGap + 12;
      const actH = 74;
      drawMega3DPrimaryBtn(actY, actH, false);

      const subActY = actY + actH + 14;
      const subActH = 42;
      if (canTriple) {
        const basePts = isRogue
          ? Math.max(4, game.rogueTotalPts || game.viralLastGain || 4)
          : (game.viralLastGain || vp.rewardPts);
        const extraPts = basePts * 2;
        ctx.save();
        if (game.viralTripleClaimed) {
          ctx.fillStyle = 'rgba(22, 62, 42, 0.86)';
          ctx.strokeStyle = 'rgba(136, 232, 168, 0.65)';
          ctx.lineWidth = 1.5;
          this._drawRoundRect(ctx, statX, subActY, statW, subActH, 11);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#B8FFD0';
          ctx.font = `800 12.5px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            en
              ? `✓ 3x Points Claimed (+${game.viralLastGain} Pts for ${provName})`
              : `✓ 本局战区积分已 ×3 倍（共为【${provName}】+${game.viralLastGain} 分）`,
            statX + statW * 0.5,
            subActY + subActH * 0.5,
            statW - 18
          );
        } else {
          const tg = ctx.createLinearGradient(statX, subActY, statX + statW, subActY);
          tg.addColorStop(0, '#146E44');
          tg.addColorStop(0.5, '#1D945B');
          tg.addColorStop(1, '#125E3A');
          ctx.fillStyle = tg;
          ctx.strokeStyle = '#FFE484';
          ctx.lineWidth = 1.8;
          this._drawRoundRect(ctx, statX, subActY, statW, subActH, 11);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFFDF2';
          ctx.font = `900 ${en ? 13 : 14}px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            en
              ? ((game.isItchFreeMode && game.isItchFreeMode())
                ? `✦ Free Bonus · 3x Score (+${extraPts} Pts!)`
                : `▶ Watch Ad · 3x Score Bonus (+${extraPts} Pts!)`)
              : (game.isWxFreeAdMode()
                ? `✦ 首版限免 · 本局战区积分 ×3（额外 +${extraPts} 分！）`
                : `▶ 看广告 · 本局战区积分 ×3（额外 +${extraPts} 分！）`),
            statX + statW * 0.5,
            subActY + subActH * 0.5,
            statW - 20
          );
          this._addBtn('res_triple_score', statX, subActY, statW, subActH, () => game.claimViralTripleScore());
        }
        ctx.restore();
      } else {
        ctx.save();
        const sg = ctx.createLinearGradient(statX, subActY, statX + statW, subActY);
        sg.addColorStop(0, 'rgba(92, 58, 22, 0.92)');
        sg.addColorStop(0.5, 'rgba(132, 86, 28, 0.94)');
        sg.addColorStop(1, 'rgba(84, 52, 20, 0.92)');
        ctx.fillStyle = sg;
        ctx.strokeStyle = 'rgba(240, 204, 116, 0.78)';
        ctx.lineWidth = 1.5;
        this._drawRoundRect(ctx, statX, subActY, statW, subActH, 11);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF2CC';
        ctx.font = `800 13px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          en
            ? '★ Copy Battle Report & Share Score'
            : (isOnline ? '★ 复制本局 3局2胜 切磋战报分享好友' : '★ 一键复制古风战报 · 分享切磋战绩'),
          statX + statW * 0.5,
          subActY + subActH * 0.5,
          statW - 18
        );
        ctx.restore();
        this._addBtn('res_copy_share', statX, subActY, statW, subActH, () => game.copyShareBoast());
      }
      afterActY = subActY + subActH;
    }

    // 最底排降噪收束：3 枚低对比度清爽小键
    const retY = Math.max(afterActY + 10, cardY + cardH - 68);
    const retH = 38;
    const retGap = 8;
    const retW = (statW - retGap * 2) / 3;
    const smallBtns = isOnline
      ? [
          { id: 'res_lobby', label: en ? '⚔ Lobby' : '⚔ 约战大厅', fn: () => game.openLobby(false) },
          { id: 'res_select', label: en ? '◀ Roster' : '◀ 换将', fn: () => game.openSelect() },
          { id: 'res_home', label: en ? '⌂ Home' : '⌂ 首页', fn: () => { game.room.close(); game.mode = 'viral'; game.returnToTitle(); } },
        ]
      : canTriple
        ? [
            { id: 'res_copy_share', label: en ? '★ Share' : '★ 发战报', fn: () => game.copyShareBoast() },
            { id: 'res_select', label: en ? '◀ Roster' : '◀ 换将', fn: () => game.openSelect() },
            { id: 'res_home', label: en ? '⌂ Home' : '⌂ 首页', fn: () => game.returnToTitle() },
          ]
        : [
            { id: 'res_rogue_go', label: en ? '◆ Roguelite' : '◆ 无尽肉鸽', fn: () => game.runWithMidgameAd(() => game.startRoguelike()) },
            { id: 'res_select', label: en ? '◀ Roster' : '◀ 换将', fn: () => game.openSelect() },
            { id: 'res_home', label: en ? '⌂ Home' : '⌂ 首页', fn: () => game.returnToTitle() },
          ];

    smallBtns.forEach((sb, idx) => {
      const bx = statX + idx * (retW + retGap);
      ctx.save();
      ctx.fillStyle = 'rgba(30, 22, 18, 0.92)';
      ctx.strokeStyle = 'rgba(196, 162, 108, 0.44)';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, bx, retY, retW, retH, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#DFCEAF';
      ctx.font = `700 ${en ? 12 : 13}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sb.label, bx + retW * 0.5, retY + retH * 0.5 + 0.5, retW - 8);
      ctx.restore();
      this._addBtn(sb.id, bx, retY, retW, retH, sb.fn);
    });

    // 卡片最底一行：个人成长铭牌
    const footY = retY + retH + 15;
    if (footY < cardY + cardH - 4) {
      ctx.fillStyle = 'rgba(214, 194, 158, 0.78)';
      ctx.font = `600 10.5px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const bestRecStr = en
        ? (game.viralBestClearSec ? `Best ${game.viralBestClearSec}s` : `Rogue Best F${game.rogueBestFloor}`)
        : (game.viralBestClearSec ? `速通纪录 ${game.viralBestClearSec}秒` : `肉鸽最高 ${game.rogueBestFloor}层`);
      ctx.fillText(
        en
          ? `Streak ${game.viralStreakDays || 1}d  ·  ${p1Name} [${rankFull}]  ·  ${bestRecStr}`
          : `连签 ${game.viralStreakDays || 1} 天  ·  ${p1Name}【${rankFull}】  ·  ${bestRecStr}`,
        statX + statW * 0.5,
        Math.min(cardY + cardH - 11, footY),
        statW - 12
      );
    }

    ctx.restore();
  }

  // 横屏大占比「拳皇98 构图 × 古中国风」战绩数据结算页（940×616 占屏高 85%+）
  _renderResult(ctx, game) {
    const w = game.matchWinner || game.fighters[0];
    const [p1, p2] = game.fighters;
    const isP1Win = w.slot === 0;
    const isTower = game.mode === 'tower';
    const isGauntlet = game.mode === 'gauntlet';
    const isTowerCleared = (isTower && isP1Win && !!game.towerCleared) || (isGauntlet && isP1Win && !!game.gauntletCleared);
    const canAdRevive = isGauntlet && !isP1Win && !game.gauntletReviveUsed;
    const vt = game.victoryTier || { id: 'win', label: '凯旋大胜', seal: '胜', color: '#FFE178', hpPct: p1.hp / Math.max(1, p1.maxHp) };
    const report = game.matchReport || {
      maxCombo: 0,
      blocks: 0,
      parries: 0,
      guardBreaks: 0,
      synergyHits: 0,
      hpPct: Math.max(0, Math.round((p1.hp / Math.max(1, p1.maxHp)) * 100)),
      elapsed: Math.max(1, game.matchElapsed || 1),
      score: isP1Win ? 680 : 320,
      beatPct: isP1Win ? 76.5 : 32.8,
      rank: isP1Win
        ? { title: '骁勇', seal: '骁', color: '#7CE8D8', desc: '攻守兼备 · 名将风采' }
        : { title: '历战', seal: '勇', color: '#D4BEA0', desc: '百战磨砺 · 再接再厉' },
    };
    const now = game.globalTime;

    ctx.fillStyle = isTowerCleared ? 'rgba(18, 10, 6, 0.86)' : 'rgba(14, 10, 8, 0.80)';
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    const cx = 640, cy = 360;
    // 拳皇98 风格放射战气光束
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(now * 0.22);
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2;
      const a1 = a0 + (Math.PI / 16) * 0.72;
      ctx.fillStyle = isTowerCleared
        ? (isGauntlet ? 'rgba(232, 144, 255, 0.14)' : 'rgba(255, 210, 84, 0.14)')
        : isP1Win
          ? 'rgba(232, 180, 74, 0.08)'
          : 'rgba(180, 72, 64, 0.06)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 760, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 大占比居中战报大卷（940 × 612，横屏占比超过 85%！）
    const cw = 940, ch = 612, rx = cx - cw * 0.5, ry = cy - ch * 0.5;
    ctx.save();
    ctx.fillStyle = 'rgba(22, 15, 11, 0.96)';
    ctx.strokeStyle = isTowerCleared ? (isGauntlet ? '#E890FF' : '#FFE68A') : isP1Win ? '#E8BE68' : '#C9443C';
    ctx.lineWidth = 3.6;
    this._drawRoundRect(ctx, rx, ry, cw, ch, 20);
    ctx.fill();
    ctx.stroke();

    // 左侧大立绘区（宽 350px，拳皇98 经典胜利画报）
    const lx = rx + 18, ly = ry + 18, lw = 344, lh = ch - 36;
    ctx.save();
    this._drawRoundRect(ctx, lx, ly, lw, lh, 14);
    ctx.clip();
    const lbg = ctx.createLinearGradient(lx, ly, lx + lw, ly + lh);
    lbg.addColorStop(0, isP1Win ? '#461C12' : '#261A1C');
    lbg.addColorStop(1, '#100A08');
    ctx.fillStyle = lbg;
    ctx.fillRect(lx, ly, lw, lh);
    const showcaseData = isTowerCleared && game.lastUnlockedSkin
      ? game.getGeneralWithSkin(game.p1Id, game.lastUnlockedSkin.idx)
      : w.data;
    drawHeroShowcaseBust(ctx, showcaseData, lx + lw * 0.5, ly + lh * 0.54, 1.98, now, 1, false);
    // 底部宣言条
    const quoteText = (vt && vt.respectQuote) ? `「${vt.respectQuote}」` : `「${w.data.name}凯旋破阵！」`;
    ctx.fillStyle = 'rgba(12, 8, 6, 0.86)';
    ctx.fillRect(lx, ly + lh - 90, lw, 90);
    ctx.fillStyle = '#FFE89E';
    ctx.font = `700 16px ${FONT_SERIF}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const qLines = this._wrapTextLines(ctx, quoteText, lw - 28, 3);
    qLines.forEach((ln, idx) => ctx.fillText(ln, lx + 14, ly + lh - 78 + idx * 24));
    ctx.restore();

    // 右侧战绩数据与操作区（宽 542px）
    const dx = lx + lw + 22, dw = rx + cw - dx - 22;
    const titleMain = isTowerCleared
      ? (isGauntlet ? '独步天下' : '威震九州')
      : isP1Win
        ? (vt.label || '凯旋大胜')
        : '饮恨沙场';
    const sealChar = isTowerCleared ? '尊' : isP1Win ? (vt.seal || '胜') : '惜';
    const sealCol = isTowerCleared ? (isGauntlet ? '#9E32C8' : '#D48C1C') : isP1Win ? '#C42822' : '#5A4A44';

    this._drawSeal(ctx, dx + 32, ry + 54, 54, sealChar, sealCol);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isTowerCleared ? (isGauntlet ? '#F4B8FF' : '#FFE888') : isP1Win ? (vt.color || '#FFE68A') : '#E2C8BC';
    ctx.font = `900 46px ${FONT_SERIF}`;
    ctx.fillText(titleMain, dx + 74, ry + 26);

    ctx.fillStyle = '#E8D8B8';
    ctx.font = `700 17px ${FONT_SANS}`;
    ctx.fillText(`${p1.data.name}  VS  ${p2.data.name}   ·   比分 ${p1.wins} : ${p2.wins}`, dx + 74, ry + 82);

    // 战绩评定 + 超越 XX.X% 玩家横条
    const rkY = ry + 124, rkH = 104;
    ctx.fillStyle = 'rgba(42, 27, 16, 0.94)';
    ctx.strokeStyle = report.rank.color;
    ctx.lineWidth = 2.2;
    this._drawRoundRect(ctx, dx, rkY, dw, rkH, 12);
    ctx.fill();
    ctx.stroke();

    this._drawSeal(ctx, dx + 48, rkY + 52, 64, report.rank.seal, isP1Win ? '#B82820' : '#4E3F39');
    ctx.fillStyle = report.rank.color;
    ctx.font = `900 26px ${FONT_SERIF}`;
    ctx.fillText(`战绩评定 · ${report.rank.title}`, dx + 96, rkY + 14);
    ctx.fillStyle = '#FFF5D0';
    ctx.font = `800 18px ${FONT_SANS}`;
    ctx.fillText(`本次表现超越了 ${report.beatPct.toFixed(1)}% 的玩家！`, dx + 96, rkY + 48);

    const pbX = dx + 96, pbY = rkY + 78, pbW = dw - 114, pbH = 14;
    ctx.fillStyle = 'rgba(10, 7, 5, 0.90)';
    this._drawRoundRect(ctx, pbX, pbY, pbW, pbH, 7);
    ctx.fill();
    const pGrad = ctx.createLinearGradient(pbX, pbY, pbX + pbW, pbY);
    pGrad.addColorStop(0, '#C86420');
    pGrad.addColorStop(0.55, '#F4C648');
    pGrad.addColorStop(1, '#FFF4A8');
    ctx.fillStyle = pGrad;
    this._drawRoundRect(ctx, pbX, pbY, Math.max(14, pbW * (report.beatPct / 100)), pbH, 7);
    ctx.fill();

    // 2×2 核心战绩卡
    const mm = Math.floor(report.elapsed / 60);
    const ss = Math.floor(report.elapsed % 60);
    const durStr = mm > 0 ? `${mm}分${String(ss).padStart(2, '0')}秒` : `${ss}秒`;
    const cards = [
      { label: '最高连击', val: `${report.maxCombo} 连击`, sub: '本场最大连招段数', col: '#FFE478' },
      { label: '格挡与弹反', val: `${report.blocks} 次格挡`, sub: `含 ${report.parries} 次完美弹反`, col: '#8CE2FF' },
      { label: '战斗用时与余力', val: durStr, sub: `余力 ${report.hpPct}%`, col: '#98F5AC' },
      { label: '破防与技能连携', val: `破防 ${report.guardBreaks} 次`, sub: `连携触发 ${report.synergyHits} 次`, col: '#FFAE78' },
    ];
    const cTop = rkY + rkH + 14, cGap = 12, cW = (dw - cGap) * 0.5, cH = 88;
    cards.forEach((sc, idx) => {
      const sx = dx + (idx % 2) * (cW + cGap);
      const sy = cTop + Math.floor(idx / 2) * (cH + cGap);
      ctx.fillStyle = 'rgba(30, 22, 16, 0.94)';
      ctx.strokeStyle = 'rgba(218, 178, 96, 0.45)';
      ctx.lineWidth = 1.6;
      this._drawRoundRect(ctx, sx, sy, cW, cH, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#C8B89A';
      ctx.font = `700 13px ${FONT_SANS}`;
      ctx.fillText(sc.label, sx + 14, sy + 10);
      ctx.fillStyle = sc.col;
      ctx.font = `900 24px ${FONT_SERIF}`;
      ctx.fillText(sc.val, sx + 14, sy + 30);
      ctx.fillStyle = '#DFD0B4';
      ctx.font = `600 12px ${FONT_SANS}`;
      ctx.fillText(sc.sub, sx + 14, sy + 62);
    });

    if (game.lastUnlockedSkin) {
      const uY = cTop + cH * 2 + cGap + 12;
      ctx.fillStyle = game.lastUnlockedSkin.ultimate ? 'rgba(148, 48, 206, 0.36)' : 'rgba(220, 152, 36, 0.28)';
      ctx.strokeStyle = game.lastUnlockedSkin.ultimate ? '#E890FF' : '#FFE68A';
      ctx.lineWidth = 2;
      this._drawRoundRect(ctx, dx, uY, dw, 38, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF8D4';
      ctx.font = `800 16px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`🎉 恭喜解锁：【${game.lastUnlockedSkin.name}】`, dx + dw * 0.5, uY + 19);
    }

    // 底部 3 按钮：主按钮 + 「◀ 返回点将」 + 「⌂ 返回首页」
    const btnY = ry + ch - 78;
    const btnH = 56;
    const isViralRes = game.mode === 'viral';
    const isRogueRes = game.mode === 'roguelike';
    const isOnlineRes = game.mode === 'online';
    const primaryBtn = isOnlineRes
      ? { id: 'online_rematch', label: '⚔ 再来一局 · 3局2胜 ▶', bg: '#167C52', fn: () => game.rematchOnline() }
      : isViralRes
        ? (isP1Win && game.viralFloor < 3
            ? { id: `viral_next_${game.viralFloor + 1}`, label: isEn() ? `Next · Stage ${game.viralFloor + 1} ▶` : `下一关 · 第 ${game.viralFloor + 1} 关 ▶`, bg: '#D62818', fn: () => game.nextViralFloor() }
            : isP1Win
              ? { id: 'viral_to_freeduel', label: isEn() ? '⚔ Play Free Duel ▶' : '⚔ 畅玩自由单挑 ▶', bg: '#167C52', fn: () => game.openFreeDuel() }
              : { id: 'viral_retry_stage', label: isEn() ? `⚔ Retry Stage ${game.viralFloor}` : `⚔ 再战第 ${game.viralFloor} 关`, bg: '#D62818', fn: () => game.startViralRush(game.viralFloor) })
        : isRogueRes
          ? { id: 'rogue_retry', label: '⚔ 再闯无尽演武', bg: '#7A28A8', fn: () => game.startRoguelike() }
          : isGauntlet
            ? (isTowerCleared
                ? { id: 'gauntlet_armory', label: '前往宝阁试穿', bg: '#8C28B0', fn: () => game.openSkins(game.p1Id) }
                : isP1Win
                  ? { id: 'gauntlet_next', label: `下一关 · 第 ${game.gauntletFloor + 1} 关 ▶`, bg: '#D62818', fn: () => game.nextGauntletFloor() }
                  : canAdRevive
                    ? { id: 'gauntlet_ad_revive', label: game.isWxFreeAdMode() ? '✦ 首版限免重振(限1次)' : '📺 看广告重振(限1次)', bg: '#C87818', fn: () => game.reviveGauntletWithAd() }
                    : { id: 'gauntlet_retry', label: '重新爬塔', bg: '#C42E24', fn: () => game.startGauntlet() })
            : isTower
              ? (isTowerCleared
                  ? { id: 'tower_armory', label: '前往宝阁查看', bg: '#C47624', fn: () => game.openSkins(game.p1Id) }
                  : isP1Win
                    ? { id: 'tower_next', label: '下一关 · 第 2 关 ▶', bg: '#D62818', fn: () => game.nextTowerFloor() }
                    : { id: 'tower_retry', label: '再战今日挑战', bg: '#C42E24', fn: () => game.startTower() })
              : { id: 'rematch', label: '⚔ 再战一局', bg: '#C42E24', fn: () => game.startMatch() };

    const mainW = 216, retW = 152, gap = 11;
    ctx.fillStyle = primaryBtn.bg;
    ctx.strokeStyle = '#FFE88E';
    ctx.lineWidth = 2.4;
    this._drawRoundRect(ctx, dx, btnY, mainW, btnH, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF9E8';
    ctx.font = `900 20px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(primaryBtn.label, dx + mainW * 0.5, btnY + btnH * 0.5 + 1);
    this._addBtn(`res_${primaryBtn.id}`, dx, btnY, mainW, btnH, primaryBtn.fn);

    this._drawBackButton(ctx, 'res_select', dx + mainW + gap, btnY, retW, btnH, '◀ 返回点将', () => game.openSelect(), 17);
    this._drawBackButton(ctx, 'res_home', dx + mainW + gap * 2 + retW, btnY, retW, btnH, '⌂ 返回首页', () => {
      game.screen = 'title';
      game.sfx.click();
    }, 17);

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

    // Back button (醒目暖铜鎏金大号返回键)
    this._drawBackButton(ctx, 'skins_back', 12, 8, 92, 38, `◀ ${t('back')}`, () => game.closeSkins(), 15);

    // Imperial Title
    ctx.fillStyle = '#FFE69A';
    ctx.font = `900 22px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('skinWardrobe'), W * 0.5 + 4, 28);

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
    const en = isEn();
    const activeUnlocked = isArmorTab ? unlockedArmors.includes(activeIdx) : unlockedWeapons.includes(activeIdx);
    const isBustView = isArmorTab && game.skinPreviewView !== 'full';
    if (!activeUnlocked) {
      this._drawSealedVault(
        ctx,
        stX + 2,
        stY + 2,
        stW - 4,
        stH - 4,
        en ? (isArmorTab ? 'ARMOR SEALED' : 'WEAPON SEALED') : (isArmorTab ? '战甲未启 · 封存密匣' : '神兵未启 · 封存密匣'),
        en
          ? (isArmorTab && activeIdx === 3 ? 'Clear 6-Floor Tower to Unseal' : 'Clear Daily Trial to Unseal')
          : (isArmorTab && activeIdx === 3 ? '通关绝境爬塔6连胜后解封真容' : '通关每日名将挑战后解封真容'),
        false
      );
    } else {
      ctx.save();
      if (isArmorTab) {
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
        if (isBustView) {
          drawHeroShowcaseBust(ctx, previewGen, stCx - 28, stY + Math.round(stH * 0.66), 1.98 * scaleComp, now, game.skinPreviewFacing || 1, !!game.skinPreviewBack);
          const miniW = 114, miniH = 132;
          const miniX = stX + stW - miniW - 10;
          const miniY = stY + stH - miniH - 46;
          ctx.save();
          const mBg = ctx.createLinearGradient(miniX, miniY, miniX, miniY + miniH);
          mBg.addColorStop(0, 'rgba(22, 16, 12, 0.90)');
          mBg.addColorStop(1, 'rgba(10, 7, 5, 0.94)');
          ctx.fillStyle = mBg;
          ctx.strokeStyle = activeTier.color;
          ctx.lineWidth = 1.6;
          this._drawRoundRect(ctx, miniX, miniY, miniW, miniH, 10);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          this._drawRoundRect(ctx, miniX + 1.5, miniY + 1.5, miniW - 3, miniH - 3, 9);
          ctx.clip();
          ctx.fillStyle = 'rgba(224, 178, 86, 0.14)';
          ctx.beginPath();
          ctx.ellipse(miniX + miniW * 0.50, miniY + miniH - 25, 34, 6.5, 0, 0, Math.PI * 2);
          ctx.fill();
          const demoCycle = now % 3.6;
          const demoState = demoCycle > 2.35 ? 'entrancePose' : 'idle';
          const demoTime = demoCycle > 2.35 ? (demoCycle - 2.35) : now;
          ctx.save();
          ctx.translate(miniX + miniW * 0.54, miniY + miniH - 25);
          ctx.scale(0.45, 0.45);
          drawFighter(ctx, { ...previewFighter, facing: -1, backView: false, state: demoState, stateTime: demoTime }, now);
          ctx.restore();
          ctx.fillStyle = 'rgba(16, 11, 8, 0.88)';
          ctx.fillRect(miniX, miniY + miniH - 20, miniW, 20);
          ctx.fillStyle = '#FFE89E';
          ctx.font = `700 10.5px ${FONT_SANS}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(en ? 'Live Action ↗' : '实战实穿 ↗', miniX + miniW * 0.5, miniY + miniH - 10);
          ctx.restore();
          this._addBtn('skin_mini_full_preview', miniX, miniY, miniW, miniH, () => game.setSkinPreviewView('full'));
        } else {
          ctx.save();
          ctx.translate(stCx, pedY - 8);
          ctx.scale(1.26, 1.26);
          drawFighter(ctx, previewFighter, now);
          ctx.restore();
        }
      } else {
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
    ctx.font = `900 ${en ? 21 : 24}px ${FONT_SERIF}`;
    ctx.fillText(generalDisplayName(previewGen), stX + 16, stY + 12, stW - 120);

    ctx.fillStyle = activeTier.color;
    ctx.font = `800 12px ${FONT_SANS}`;
    const tierTxt = `${stars} ${en ? activeTier.en : activeTier.name}`;
    ctx.fillText(tierTxt, stX + 16, stY + 42);
    if (arch) {
      ctx.fillStyle = arch.color;
      const tierW = ctx.measureText(tierTxt).width;
      ctx.fillText(`· ${archetypeDisplayName(arch.id, arch.name)}`, stX + 22 + tierW, stY + 42);
    }

    const activeSkinDisp = isArmorTab ? skinDisplayName(armorInfo, sIdx) : weaponSkinDisplayName(weaponInfo, wIdx);
    ctx.fillStyle = '#F5DFAD';
    ctx.font = `700 14px ${FONT_SANS}`;
    ctx.fillText(activeSkinDisp, stX + 16, stY + 60, stW - 120);

    const badgeTxt = isEquipped ? `✓ ${t('skinEquipped')}` : isUnlocked ? (en ? 'Owned' : '已拥有') : `🔒 ${t('skinLocked')}`;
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

    if (!activeUnlocked) {
      ctx.fillStyle = 'rgba(18, 15, 16, 0.90)';
      ctx.strokeStyle = 'rgba(196, 162, 102, 0.38)';
      ctx.lineWidth = 1.2;
      this._drawRoundRect(ctx, stX + 16, stY + stH - 42, stW - 32, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#C8BA9E';
      ctx.font = `600 11px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        en
          ? (isArmorTab ? 'Sealed Armor · Unlock via Daily Trial or 6-Floor Tower' : 'Sealed Weapon · Unlock via Daily Trial to reveal')
          : (isArmorTab
            ? '「宝匣封缄中 · 获取该战甲后方可揭封瞻仰真容与全套演武动作」'
            : '「神兵封缄中 · 获取该神兵后方可出鞘赏析锋芒与铭文」'),
        stCx,
        stY + stH - 27,
        stW - 44
      );
    } else if (isArmorTab) {
      if (isBustView) {
        ctx.fillStyle = 'rgba(24, 16, 11, 0.86)';
        ctx.strokeStyle = activeIdx >= 1 ? `${activeTier.color}99` : 'rgba(224, 178, 86, 0.35)';
        ctx.lineWidth = 1.2;
        this._drawRoundRect(ctx, stX + 14, stY + stH - 42, stW - 96, 30, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = activeIdx >= 1 ? '#FFE8A0' : '#F0D9A8';
        ctx.font = `700 11px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const enProf = en ? generalProfileEn(previewGen) : null;
        const q = en
          ? (activeIdx >= 1 ? `✦ ${activeSkinDisp} · Enhanced Visual Aura & FX` : `${enProf.title} · ${enProf.weapon}`)
          : (activeIdx >= 1 && previewGen.skinFxDesc
            ? `✦ ${previewGen.skinFxDesc}`
            : (previewGen.skills && previewGen.skills.ult && previewGen.skills.ult.quote
              ? `「${previewGen.skills.ult.quote}」`
              : `「${previewGen.courtesy} · ${previewGen.weaponName}」`));
        ctx.fillText(q, stX + 14 + (stW - 96) * 0.5, stY + stH - 27, stW - 108);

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
      ctx.font = `600 11.5px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        en ? `${activeSkinDisp} · Signature Relic of ${generalDisplayName(previewGen)}` : `「${weaponInfo.desc}」`,
        stCx,
        stY + stH - 27,
        stW - 44
      );
    }
    ctx.restore();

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

      ctx.fillStyle = u ? tier.color : 'rgba(116, 112, 108, 0.45)';
      this._drawRoundRect(ctx, cx + 8, cardY + 5, cardW - 16, 3.5, 2);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = u ? tier.color : '#86827E';
      ctx.font = `700 ${isArmorTab ? 9.5 : 10.5}px ${FONT_SANS}`;
      ctx.fillText(`${'★'.repeat(tier.stars)} ${en ? tier.en : tier.name}`, cx + cardW * 0.5, cardY + Math.round(cardH * 0.17), cardW - 8);

      const swY = cardY + Math.round(cardH * 0.48);
      const swCx = cx + cardW * 0.5;
      const swR = Math.round(20 * scaleComp);
      ctx.save();
      if (!u) {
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
        ctx.strokeStyle = 'rgba(128, 118, 108, 0.42)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(swCx - swR * 0.62, swY - swR * 0.62);
        ctx.lineTo(swCx + swR * 0.62, swY + swR * 0.62);
        ctx.moveTo(swCx + swR * 0.62, swY - swR * 0.62);
        ctx.lineTo(swCx - swR * 0.62, swY + swR * 0.62);
        ctx.stroke();
        ctx.fillStyle = '#D8B66E';
        ctx.font = `900 ${Math.round(swR * 0.78)}px ${en ? FONT_SANS : FONT_SERIF}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(en ? '🔒' : '封', swCx, swY + 1);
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

      ctx.fillStyle = sel ? '#FFF8DF' : u ? '#EFE2C6' : '#9C9080';
      ctx.font = `bold ${en ? 9.5 : (isArmorTab ? 11 : 12)}px ${en ? FONT_SANS : FONT_SERIF}`;
      const dispName = isArmorTab ? skinDisplayName(info, idx) : weaponSkinDisplayName(info, idx);
      const shortName = en ? dispName : dispName.replace(/\s*·\s*原铸$/, '');
      const maxLen = isArmorTab ? 6 : 7;
      ctx.fillText(en ? shortName : (shortName.length > maxLen ? shortName.slice(0, maxLen) : shortName), cx + cardW * 0.5, cardY + Math.round(cardH * 0.78), cardW - 8);

      ctx.fillStyle = eq ? '#8FF0A4' : u ? '#FFE084' : idx === 3 ? '#D89CFF' : '#E08876';
      ctx.font = `700 10px ${FONT_SANS}`;
      ctx.fillText(eq ? `✓ ${t('skinEquipped')}` : u ? (en ? 'Owned' : '可装备') : (idx === 3 && !en ? '🏔 爬塔解锁' : `🔒 ${t('skinLocked')}`), cx + cardW * 0.5, cardY + Math.round(cardH * 0.92), cardW - 8);
      ctx.restore();

      this._addBtn(`skin_card_${tab}_${idx}`, cx, cardY, cardW, cardH, () => {
        if (isArmorTab) game.setSkinPreviewSkin(idx);
        else game.setWeaponPreviewSkin(idx);
      });
    });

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
          ? (en ? 'Gauntlet 6-Win Unlock' : '挑战绝境爬塔 (6连胜解锁)')
          : dailyCleared
            ? t('clearedToday')
            : t('skinGoDaily');
    ctx.fillText(ctaMain, W * 0.5, ctaY + Math.round(ctaH * 0.38));

    ctx.fillStyle = 'rgba(248, 232, 198, 0.84)';
    ctx.font = `500 10.5px ${FONT_SANS}`;
    const ctaSub = isEquipped
      ? `${generalDisplayName(previewGen)} · ${activeSkinDisp}`
      : isUnlocked
        ? (en ? 'Tap to apply immediately in battle' : '点击立即装备，战斗与刀光同步生效')
        : isUltimateLocked
          ? (en ? 'Clear 6 Gauntlet floors with this hero' : `使用${generalDisplayName(previewGen)}打通绝境爬塔第6关即可解锁`)
          : dailyCleared
            ? t('comeTomorrow')
            : t('skinUnlockHint');
    ctx.fillText(ctaSub, W * 0.5, ctaY + Math.round(ctaH * 0.76), W - 40);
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
      ctx.font = `bold ${en ? 9 : 10}px ${en ? FONT_SANS : FONT_SERIF}`;
      const nm = generalDisplayName(g);
      ctx.fillText(en ? nm : (nm.length > 4 ? nm.slice(0, 4) : nm), x + gw * 0.5, y + Math.round(gh * 0.68), gw - 6);

      ctx.fillStyle = isMax ? '#98F5AC' : gOwned > 2 ? '#FFE68A' : '#9E907C';
      ctx.font = `700 8.5px ${FONT_SANS}`;
      ctx.fillText(`${gOwned}/7`, x + gw * 0.5, y + Math.round(gh * 0.87));
      ctx.restore();

      this._addBtn(`skin_gen_${g.id}`, x, y, gw, gh, () => game.setSkinPreviewGeneral(g.id));
    });
  }

  _drawHexRadar(ctx, cx, cy, r, radarObj, color = '#E5BE6E') {
    const keys = ['武力', '攻速', '守御', '身法', '破阵', '气势'];
    const labels = isEn() ? ['PWR', 'SPD', 'DEF', 'AGI', 'BRK', 'FURY'] : keys;
    const safeCol = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#E5BE6E';
    ctx.save();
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
    ctx.font = `600 ${isEn() ? 7.5 : 8.5}px ${FONT_SANS}`;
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
      ctx.fillText(labels[i], lx, ly);
    }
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

module.exports = { GameRenderer };
