// Articulated ancient Chinese historical general renderer + portraits + calligraphic slash arcs
// Distinct silhouettes, armor, headgear, beards/ribbons, and authentic iconic weapons.
const { WORLD } = require('../engine/fighter.js');
const { createOffscreenCanvas } = require('../platform/adapter.js');
const { getHeroArtImage, HERO_FACE_FOCUS } = require('../data/artAssets.js');
const { isEn, generalDisplayName, generalProfileEn, EN_ULT_THEMES, generalSealEn, flagTextEn } = require('../i18n/lang.js');

let _portraitPixelCanvas = null;
let _portraitPixelCtx = null;

// 暗金国潮矿物质重彩材质转换：将高饱和卡通色压沉为深玄墨+古铜鎏金质感，保留人物色彩辨识度
function _parseHexRGB(hex) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return null;
  const h = hex.length === 4
    ? `${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex.slice(1, 7);
  if (h.length !== 6) return null;
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function _mixHex(hexA, hexB, t) {
  const a = _parseHexRGB(hexA);
  const b = _parseHexRGB(hexB);
  if (!a || !b) return hexA || hexB || '#261C15';
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

function _boostArcadeHex(hex, liftHex = '#FFF4D8', liftAmt = 0.14, minSteelyLift = true) {
  const rgb = _parseHexRGB(hex);
  if (!rgb) return hex;
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  // 玄铁深甲注入 CPS2 经典冷钢蓝紫阶梯反光，告别死黑成团；亮色战袍提亮高饱和街机色泽
  if (minSteelyLift && lum < 0.18) {
    return _mixHex(hex, '#384062', 0.28);
  }
  return _mixHex(hex, liftHex, liftAmt);
}

function _toDarkGoldPalette(pal) {
  if (!pal) return pal;
  if (pal._darkGoldStyled) return pal;
  const skinIdx = pal._skinIdx || 0;
  // 32-bit CPS2 / NeoGeo 街机鲜亮高对比重彩调色盘 + 硬朗深色 1px 像素描边
  const primary = _boostArcadeHex(pal.primary || '#2A3048', '#FFF6E0', skinIdx >= 1 ? 0.10 : 0.14, true);
  const secondary = _boostArcadeHex(pal.secondary || '#8A2420', '#FFECC8', skinIdx >= 1 ? 0.08 : 0.12, true);
  const accent = _mixHex(pal.accent || '#E8B844', '#FFD65A', 0.28);
  const trim = _mixHex(pal.trim || accent, '#FF5A3C', 0.14);
  const glow = _mixHex(pal.glow || '#FFD25A', '#FFF29C', 0.22);
  const ink = '#090710';
  return {
    ...pal,
    primary,
    secondary,
    accent,
    trim,
    glow,
    ink,
    _darkGoldStyled: true,
  };
}

// 带面部肤色保护的离屏皮肤重彩渲染缓存：将街机像素原画的铠甲/战袍按单皮肤主题做 Palette-Swap，完整保留五官与像素锐度
const _skinnedArtCache = new Map();
function _getSkinnedHeroArt(id, pal, skinIdx = 0) {
  const baseImg = getHeroArtImage(id);
  if (!baseImg) return null;
  const rawW = baseImg.naturalWidth || baseImg.width || 0;
  const rawH = baseImg.naturalHeight || baseImg.height || 0;
  if (baseImg.complete === false || rawW <= 0 || rawH <= 0) return null;
  if (!skinIdx || skinIdx <= 0 || !pal) return baseImg;
  const theme = pal._skinTheme || (pal._ornament && pal._ornament.back) || 'default';
  const key = `${id}|${skinIdx}|${theme}|${pal.primary || ''}|${pal.secondary || ''}|${pal.accent || ''}|${pal.glow || ''}`;
  const cached = _skinnedArtCache.get(key);
  if (cached) return cached;

  const iw = rawW;
  const ih = rawH;
  const oc = createOffscreenCanvas(iw, ih);
  if (!oc) return baseImg;
  const octx = oc.getContext('2d');
  if (!octx) return baseImg;
  octx.imageSmoothingEnabled = false;
  octx.drawImage(baseImg, 0, 0, iw, ih);

  const pRgb = _parseHexRGB(pal.primary || '#382B22') || [56, 43, 34];
  const sRgb = _parseHexRGB(pal.secondary || '#2A1F18') || [42, 31, 24];
  const aRgb = _parseHexRGB(pal.accent || '#E8C563') || [232, 197, 99];
  const gRgb = _parseHexRGB(pal.glow || '#FFE084') || [255, 224, 132];
  const focus = HERO_FACE_FOCUS[id] || { cx: 0.5, cy: 0.34, span: 0.42 };
  const fcx = focus.cx * iw;
  const fcy = focus.cy * ih;
  const frx = iw * Math.max(0.16, focus.span * 0.43);
  const fry = ih * Math.max(0.15, focus.span * 0.41);
  const strength = skinIdx >= 3 ? 0.90 : skinIdx === 2 ? 0.84 : 0.78;
  const isFireTheme = theme === 'flameWings' || theme === 'bloodAsura';
  const isFrostTheme = theme === 'frostSnow' || theme === 'moonSword';
  const isThunderTheme = theme === 'thunderWing' || theme === 'baguaStar';
  const isDragonTheme = theme === 'jadeDragon' || theme === 'goldDragon';

  try {
    const imgData = octx.getImageData(0, 0, iw, ih);
    const d = imgData.data;
    for (let y = 0; y < ih; y++) {
      const dy = (y - fcy) / fry;
      const dy2 = dy * dy;
      for (let x = 0; x < iw; x++) {
        const idx = (y * iw + x) * 4;
        const r = d[idx], g = d[idx + 1], b = d[idx + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        if (lum < 0.04) continue; // 保留最深墨色背景与浓重轮廓

        // 判断是否在面部椭圆保护区内
        const dx = (x - fcx) / frx;
        const faceDist2 = dx * dx + dy2;
        const isWarmSkin = r > 76 && r > g * 1.04 && g > b * 0.95 && (r - b) > 14 && (r - g) < 92;
        const isBeardOrHair = faceDist2 < 1.16 && lum < 0.22;
        if (faceDist2 < 1.04 && (isWarmSkin || isBeardOrHair || (lum > 0.72 && Math.abs(r - g) < 18))) {
          // 保护人物真实面部五官、肤色与眼白，仅叠细腻冷暖主题侧光
          const envTint = isFrostTheme ? 0.08 : 0.06;
          d[idx] = Math.min(255, Math.round(r * (1 - envTint) + gRgb[0] * envTint * 0.9));
          d[idx + 1] = Math.min(255, Math.round(g * (1 - envTint) + gRgb[1] * envTint * 0.9));
          d[idx + 2] = Math.min(255, Math.round(b * (1 - envTint) + gRgb[2] * envTint * 0.9));
          continue;
        }
        // 脸外露出手部肤色保护
        const handProtect = (isWarmSkin && y > fcy + fry * 0.65 && lum > 0.30 && lum < 0.74) ? 0.25 : 1.0;

        // 分区材质重塑：区分高光金属刃缘 / 浮雕铠甲 / 主副织物战袍，并叠加微细主题肌理
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
        const isGoldHighlight = lum > 0.50 && (r >= g * 0.90 && r > b * 1.12);
        const isBrightEdge = lum > 0.74;

        // 依据主题注入细微矿物质/熔岩/冰晶/星辰纹理脉络（打破平涂换色感！）
        let texBoost = 0;
        if (y > fcy + fry * 0.35 && lum > 0.16 && lum < 0.78) {
          if (isFireTheme) {
            const vein = Math.sin(x * 0.14 + Math.sin(y * 0.09) * 2.4) * Math.cos(y * 0.11 - x * 0.05);
            if (vein > 0.72) texBoost = (vein - 0.72) * 1.5; // 熔岩暗红裂纹微芒
          } else if (isFrostTheme) {
            const crystal = Math.sin((x + y) * 0.19) * Math.sin((x - y) * 0.19);
            if (crystal > 0.68) texBoost = (crystal - 0.68) * 1.35; // 霜晶折光
          } else if (isThunderTheme) {
            const arc = Math.abs(Math.sin(x * 0.11 + y * 0.07 + Math.sin(y * 0.17) * 2.1));
            if (arc > 0.92) texBoost = (arc - 0.92) * 3.2; // 雷纹星轨丝光
          } else if (isDragonTheme) {
            const scale = Math.sin(x * 0.26) * Math.sin(y * 0.26);
            if (scale > 0.62) texBoost = (scale - 0.62) * 0.85; // 龙鳞浮雕高光
          }
        }

        let tr, tg, tb;
        if (isBrightEdge) {
          const k = 0.58 + (lum - 0.74) * 1.9;
          tr = Math.min(255, aRgb[0] * 0.58 + gRgb[0] * 0.42 + (k - 0.58) * 105);
          tg = Math.min(255, aRgb[1] * 0.58 + gRgb[1] * 0.42 + (k - 0.58) * 105);
          tb = Math.min(255, aRgb[2] * 0.58 + gRgb[2] * 0.42 + (k - 0.58) * 105);
        } else if (isGoldHighlight) {
          const k = 0.48 + lum * 0.98;
          tr = Math.min(255, aRgb[0] * k + gRgb[0] * 0.16);
          tg = Math.min(255, aRgb[1] * k + gRgb[1] * 0.16);
          tb = Math.min(255, aRgb[2] * k + gRgb[2] * 0.16);
        } else {
          const useSec = (sat > 0.22 && (y > ih * 0.54 || b > r * 0.94 || g > r * 1.04)) ? 0.64 : 0.18;
          const br = pRgb[0] * (1 - useSec) + sRgb[0] * useSec;
          const bg = pRgb[1] * (1 - useSec) + sRgb[1] * useSec;
          const bb = pRgb[2] * (1 - useSec) + sRgb[2] * useSec;
          const shade = Math.pow(lum, 0.85) * 1.62;
          tr = Math.min(255, br * shade + aRgb[0] * Math.max(0, lum - 0.46) * 0.56 + gRgb[0] * texBoost);
          tg = Math.min(255, bg * shade + aRgb[1] * Math.max(0, lum - 0.46) * 0.56 + gRgb[1] * texBoost);
          tb = Math.min(255, bb * shade + aRgb[2] * Math.max(0, lum - 0.46) * 0.56 + gRgb[2] * texBoost);
        }

        const edgeFade = lum < 0.13 ? (lum - 0.04) / 0.09 : 1.0;
        const alpha = Math.min(1, strength * handProtect * edgeFade);
        d[idx] = Math.round(r * (1 - alpha) + tr * alpha);
        d[idx + 1] = Math.round(g * (1 - alpha) + tg * alpha);
        d[idx + 2] = Math.round(b * (1 - alpha) + tb * alpha);
      }
    }
    octx.putImageData(imgData, 0, 0);
  } catch (_) {
    // 安全兜底（极老环境受限时使用混合模式调色）
    octx.save();
    octx.globalCompositeOperation = 'color';
    octx.globalAlpha = 0.58;
    octx.fillStyle = pal.primary || '#D4A544';
    octx.fillRect(0, 0, iw, ih);
    octx.restore();
  }

  if (_skinnedArtCache.size > 48) _skinnedArtCache.clear();
  _skinnedArtCache.set(key, oc);
  return oc;
}

function drawFighter(ctx, f, time) {
  const pal = _toDarkGoldPalette(f.data.palette);

  // Draw afterimages behind fighter
  for (const img of f.afterimages) {
    const a = (img.life / img.maxLife) * 0.30;
    ctx.save();
    ctx.globalAlpha = a;
    _drawBody(ctx, f, img.x, img.y, img.facing, time, true);
    ctx.restore();
  }

  // Ground contact ink shadow + subtle dark-gold floor aura (让角色稳稳扎根在地面，告别漂浮贴纸感)
  const elev = Math.max(0, WORLD.groundY - f.y);
  const shScale = Math.max(0.42, 1 - elev / 420);
  const shW = (f.id === 'xiangyu' ? 62 : 52) * shScale;
  ctx.save();
  const shG = ctx.createRadialGradient(f.x, WORLD.groundY + 3, 4, f.x, WORLD.groundY + 3, shW);
  shG.addColorStop(0, 'rgba(6, 4, 3, 0.72)');
  shG.addColorStop(0.55, 'rgba(12, 8, 5, 0.42)');
  shG.addColorStop(1, 'rgba(12, 8, 5, 0)');
  ctx.fillStyle = shG;
  ctx.beginPath();
  ctx.ellipse(f.x, WORLD.groundY + 3, shW, 15 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Ultimate rage ready aura on ground
  if (f.rage >= f.maxRage) {
    ctx.save();
    const pulse = 0.5 + Math.sin(time * 7) * 0.25;
    ctx.strokeStyle = pal.glow;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(f.x, WORLD.groundY + 2, 58 + Math.sin(time * 9) * 6, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Guard golden shield shimmer
  if (f.state === 'block') {
    ctx.save();
    ctx.strokeStyle = f.parryWindow > 0 ? '#FFE68A' : 'rgba(218, 178, 92, 0.78)';
    ctx.lineWidth = f.parryWindow > 0 ? 5 : 3;
    ctx.beginPath();
    ctx.arc(f.x + f.facing * 26, f.y - 78, 56, -1.15, 1.15, f.facing < 0);
    ctx.stroke();
    ctx.restore();
  }

  // 5秒战神金身护体神光 + 旋转鎏金光轮 + 头顶倒计时条（极具反杀爽感！）
  if (f.godModeTimer > 0) {
    ctx.save();
    const gp = 0.72 + Math.sin(time * 18) * 0.24;
    const radX = 58 + Math.sin(time * 14) * 5;
    const radY = 82 + Math.cos(time * 14) * 4;
    const gGlow = ctx.createRadialGradient(f.x, f.y - 78, 12, f.x, f.y - 78, radY + 18);
    gGlow.addColorStop(0, 'rgba(255, 244, 170, 0.28)');
    gGlow.addColorStop(0.65, 'rgba(255, 200, 62, 0.20)');
    gGlow.addColorStop(1, 'rgba(255, 168, 28, 0)');
    ctx.fillStyle = gGlow;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 78, radX + 18, radY + 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // 双层脉冲鎏金光环
    ctx.strokeStyle = '#FFF2A0';
    ctx.globalAlpha = gp;
    ctx.lineWidth = 4.5;
    ctx.shadowColor = '#FFD448';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 78, radX, radY, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FFAE28';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -time * 75;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 78, radX + 8, radY + 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;

    // 脚底旋转护体金阵
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#FFE478';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 2, 62 + Math.sin(time * 12) * 4, 15, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 头顶清晰 5 秒无敌倒计时条
    const bw = 92, bh = 8, bx = f.x - bw * 0.5, by = f.y - 178;
    const ratio = Math.max(0, Math.min(1, f.godModeTimer / 5.0));
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = 'rgba(20, 12, 4, 0.88)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    const barG = ctx.createLinearGradient(bx, by, bx + bw, by);
    barG.addColorStop(0, '#FFAE24');
    barG.addColorStop(0.55, '#FFE878');
    barG.addColorStop(1, '#FFFDF0');
    ctx.fillStyle = barG;
    ctx.fillRect(bx, by, bw * ratio, bh);
    ctx.fillStyle = '#FFF5B8';
    ctx.font = 'bold 15px "Songti SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isEn() ? `✦ INVINCIBLE ${f.godModeTimer.toFixed(1)}s` : `✦ 金身无敌 ${f.godModeTimer.toFixed(1)}s`, f.x, by - 7);
    ctx.restore();
  } else if (f.superArmor) {
    // Super armor crimson outline halo
    ctx.save();
    ctx.strokeStyle = 'rgba(235, 92, 48, 0.72)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 78, 52, 74, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Golden Counter-Riposte Ready aura after blocking or parrying!
  if (f.counterReady > 0) {
    ctx.save();
    const p = 0.65 + Math.sin(time * 24) * 0.3;
    ctx.strokeStyle = '#FFE484';
    ctx.globalAlpha = p;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 78, 58 + Math.sin(time * 22) * 5, 80, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#FFE484';
    ctx.font = 'bold 20px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText(isEn() ? 'DEFLECT NOW!' : '速按架开!', f.x, f.y - 168);
    ctx.restore();
  }

  // Subtle icy-white silhouette shimmer during 0.1s backstep invulnerability!
  if (f.state === 'dash' && f.isBackstep && f.invuln > 0) {
    ctx.save();
    ctx.strokeStyle = '#DCEEFF';
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 78, 46, 70, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Rising golden-crimson aura while long-pressing normal attack to charge heavy slash
  if (f.state === 'charge') {
    const pct = Math.min(1, f.chargeTime / f.chargeMax);
    const ready = f.chargeTime >= 0.22;
    ctx.save();
    ctx.strokeStyle = ready ? '#FFE484' : '#FF9052';
    ctx.lineWidth = ready ? 6 : 3.5;
    ctx.globalAlpha = 0.55 + pct * 0.45;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 78, 42 + pct * 28, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
    ctx.stroke();
    if (ready) {
      ctx.fillStyle = '#FFE484';
      ctx.font = 'bold 18px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(isEn() ? 'FLASH READY!' : '重击蓄势', f.x, f.y - 168);
    }
    ctx.restore();
  }

  // Main articulated body
  ctx.save();
  if (f.invuln > 0 && f.state !== 'dash' && f.state !== 'ult' && Math.floor(time * 24) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }
  _drawBody(ctx, f, f.x, f.y, f.facing, time, false);
  ctx.restore();

  // 侍魂2 风格入场亮兵「拔刃十字寒芒（Blade Glint）」+ 凛冽战气波
  if (f.state === 'entrancePose' && !(f.data && f.data.isSoldier)) {
    const et = f.stateTime || 0;
    if (et >= 0.28 && et <= 0.96) {
      const gp = (et - 0.28) / 0.68;
      const gAlpha = Math.sin(gp * Math.PI);
      const gx = f.x + f.facing * 42;
      const gy = f.y - 104 - Math.sin(gp * Math.PI) * 8;
      const rLen = (26 + gAlpha * 32);
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(f.facing * (0.28 + gp * 0.4));
      ctx.globalAlpha = gAlpha * 0.96;
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, rLen * 0.65);
      halo.addColorStop(0, '#FFFFFF');
      halo.addColorStop(0.45, pal.glow || '#FFE89A');
      halo.addColorStop(1, 'rgba(255, 232, 154, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, rLen * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, -rLen); ctx.lineTo(3.2, -3.2); ctx.lineTo(rLen * 1.15, 0);
      ctx.lineTo(3.2, 3.2); ctx.lineTo(0, rLen); ctx.lineTo(-3.2, 3.2);
      ctx.lineTo(-rLen * 1.15, 0); ctx.lineTo(-3.2, -3.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Signature 12-General Victory Aura & Particle Flourish!
  if (f.state === 'victory' && !(f.data && f.data.isSoldier)) {
    ctx.save();
    const id = f.id;
    const pulse = 0.72 + Math.sin(time * 5) * 0.22;
    if (id === 'mulan' || id === 'muguiying') {
      // Swirling crimson & golden petals
      for (let i = 0; i < 10; i++) {
        const ang = time * 2.2 + i * 0.62;
        const px = f.x + Math.cos(ang) * (54 + (i % 3) * 14);
        const py = f.y - 72 + Math.sin(ang * 1.4) * 48;
        ctx.fillStyle = i % 2 === 0 ? pal.glow : '#FFF0C2';
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(px, py, 6, 3, ang, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'hanxin' || id === 'qinqiong' || id === 'yuefei') {
      // Sacred golden tactical / guardian halo ring behind winner
      ctx.strokeStyle = pal.accent || '#FFE68A';
      ctx.globalAlpha = pulse * 0.75;
      ctx.lineWidth = 3.2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(f.x, f.y - 84, 68, time * 0.8, time * 0.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Rising heroic pillar glow (Xiang Yu / Guan Yu / Lu Bu / Bai Qi / Huo Qubing / Xin Qiji / Qi Jiguang)
      const g = ctx.createLinearGradient(f.x, f.y, f.x, f.y - 210);
      g.addColorStop(0, pal.glow || '#FFE484');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.28 * pulse;
      ctx.fillStyle = g;
      ctx.fillRect(f.x - 42, f.y - 210, 84, 210);
    }
    ctx.restore();
  }

  // Hit white flash overlay
  if (f.flashTimer > 0) {
    ctx.save();
    ctx.globalAlpha = 0.45 * (f.flashTimer / 0.12);
    ctx.fillStyle = '#FFF7E0';
    ctx.beginPath();
    ctx.ellipse(f.x, f.y - 78, 42, 68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Calligraphic slash arcs
  for (const arc of f.slashArcs) {
    drawSlashArc(ctx, arc);
  }
}

function _drawSoldierBody(ctx, f, x, y, facing, time, isGhost) {
  const pal = f.data.palette;
  const ink = pal.ink || '#1B1714';
  const armor = pal.armor || '#59626B';
  const trim = pal.trim || '#B8A88A';
  const scale = 0.90;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);

  const t = f.stateTime;
  const breath = Math.sin(f.animPhase) * 2.0;
  let torsoLean = 0;
  let bobY = breath;
  let legSwing = 0;
  let crouch = 0;
  let shieldForward = 0;
  let spearThrust = 0;
  let spearAngle = -0.18;

  if (f.state === 'walk') {
    legSwing = Math.sin(f.animPhase * 1.15) * 0.44;
    bobY = Math.abs(Math.cos(f.animPhase * 1.15)) * -3.5;
    torsoLean = 0.12;
  } else if (f.state === 'block') {
    crouch = 8;
    torsoLean = -0.06;
    shieldForward = 16;
    spearAngle = -0.55;
  } else if (f.state === 'hit') {
    torsoLean = -0.26;
    spearAngle = -0.75;
  } else if (f.state === 'knockdown') {
    ctx.translate(0, -16);
    ctx.rotate(-1.35);
  } else if (f.state === 'attack') {
    const p = Math.min(1, t / 0.24);
    const jab = p < 0.35 ? p / 0.35 : Math.max(0, 1 - (p - 0.35) / 0.65);
    torsoLean = 0.18 * jab;
    spearThrust = 58 * jab;
    spearAngle = -0.02;
    shieldForward = -4 * jab;
  } else if (f.state === 'victory') {
    bobY = Math.sin(time * 4) * 3;
    spearAngle = -1.25;
  } else if (f.state === 'defeat') {
    crouch = 18;
    torsoLean = 0.22;
    spearAngle = 0.85;
  }

  // Legs & cloth puttees (simple infantry boots)
  const drawLeg = (ox, swing, shade) => {
    ctx.save();
    ctx.translate(ox, -48 + crouch);
    ctx.rotate(swing);
    ctx.fillStyle = shade;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-8, 0, 16, 30, 5);
    ctx.fill();
    ctx.stroke();
    // Bound shin wrap
    ctx.fillStyle = '#4A3F35';
    ctx.fillRect(-7, 26, 14, 18);
    ctx.strokeRect(-7, 26, 14, 18);
    // Boot
    ctx.fillStyle = '#2A231E';
    ctx.beginPath();
    ctx.roundRect(-8, 42, 21, 9, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  drawLeg(-9, -legSwing, '#3B4249');
  drawLeg(9, legSwing, '#4D555E');

  // Torso group
  ctx.save();
  ctx.translate(0, -48 + crouch + bobY);
  ctx.rotate(torsoLean);

  // Infantry waist skirt / tassets in leader's army color
  ctx.fillStyle = pal.primary;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-22, -4);
  ctx.lineTo(22, -4);
  ctx.lineTo(26, 20);
  ctx.lineTo(-26, 20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = trim;
  ctx.fillRect(-21, -5, 42, 6);
  ctx.strokeRect(-21, -5, 42, 6);

  // Back arm & standard infantry spear (长矛/铁枪)
  ctx.save();
  ctx.translate(10 + spearThrust * 0.5, -28);
  ctx.rotate(spearAngle);
  // Shaft
  ctx.fillStyle = '#6D4F34';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.1;
  ctx.fillRect(-38 + spearThrust * 0.35, -3, 128, 6);
  ctx.strokeRect(-38 + spearThrust * 0.35, -3, 128, 6);
  // Small army-colored tassel under spearhead
  if (!isGhost) {
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(82 + spearThrust * 0.35, 2);
    ctx.lineTo(74 + spearThrust * 0.35, 16 + Math.sin(time * 9) * 2);
    ctx.lineTo(86 + spearThrust * 0.35, 12);
    ctx.closePath();
    ctx.fill();
  }
  // Iron spearhead
  ctx.fillStyle = '#DCE4EA';
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(88 + spearThrust * 0.35, -6);
  ctx.lineTo(116 + spearThrust * 0.35, 0);
  ctx.lineTo(88 + spearThrust * 0.35, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Iron lamellar breastplate
  ctx.fillStyle = armor;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-21, -50, 42, 46, 8);
  ctx.fill();
  ctx.stroke();

  // Simple lamellar plate lines
  ctx.strokeStyle = 'rgba(20, 22, 26, 0.55)';
  ctx.lineWidth = 1.6;
  for (let row = -38; row <= -14; row += 10) {
    ctx.beginPath();
    ctx.moveTo(-18, row);
    ctx.lineTo(18, row);
    ctx.stroke();
  }

  // Army-colored shoulder cloth & sash strap
  ctx.fillStyle = pal.primary;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.roundRect(-24, -50, 14, 16, 4);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-14, -48);
  ctx.lineTo(16, -6);
  ctx.lineTo(8, -2);
  ctx.lineTo(-20, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Soldier head (conical iron helm + chinstrap)
  drawHead(ctx, 'soldier', pal, ink, 0, time, isGhost);

  // Left-hand round infantry buckler shield (圆盾)
  ctx.save();
  ctx.translate(-2 + shieldForward, -26);
  ctx.fillStyle = pal.primary;
  ctx.strokeStyle = '#9BA4AC';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 0, f.state === 'block' ? 18 : 13, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, f.state === 'block' ? 19.5 : 14.5, 25.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Iron center boss
  ctx.fillStyle = '#CFD6DC';
  ctx.beginPath();
  ctx.arc(2, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
  ctx.restore();
}

function drawUltimateAura(ctx, pal, time, scale = 1, cx = 0, cy = -44) {
  const rawGlow = pal && pal.glow ? pal.glow : '#E890FF';
  const rawAcc = pal && pal.accent ? pal.accent : '#FFE88A';
  const glow = /^#[0-9a-fA-F]{6}$/.test(rawGlow) ? rawGlow : '#E890FF';
  const accent = /^#[0-9a-fA-F]{6}$/.test(rawAcc) ? rawAcc : '#FFE88A';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // 1. Radiant Imperial Halo Ring (双层反向旋转帝王神环)
  const auraG = ctx.createRadialGradient(0, 0, 8, 0, 0, 72);
  auraG.addColorStop(0, `${glow}44`);
  auraG.addColorStop(0.55, 'rgba(180, 92, 255, 0.18)');
  auraG.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = auraG;
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(time * 0.55);
  ctx.strokeStyle = glow;
  ctx.lineWidth = 2.2;
  ctx.shadowColor = glow;
  ctx.shadowBlur = 12;
  ctx.setLineDash([14, 7, 4, 7]);
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.fillStyle = i % 2 === 0 ? accent : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 52, Math.sin(a) * 52, i % 2 === 0 ? 3.2 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.rotate(-time * 0.85);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.75;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, 39, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 2. Ethereal Imperial Energy Wings (战甲紫金光翼)
  const wingFlap = Math.sin(time * 3.4) * 4;
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.scale(dir, 1);
    const wg = ctx.createLinearGradient(12, -8, 62, -32);
    wg.addColorStop(0, `${glow}AA`);
    wg.addColorStop(0.6, `${accent}55`);
    wg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = wg;
    for (let f = 0; f < 3; f++) {
      ctx.beginPath();
      ctx.moveTo(14, -4 + f * 7);
      ctx.quadraticCurveTo(38, -28 + f * 11 + wingFlap, 62 - f * 8, -32 + f * 16 + wingFlap * 1.2);
      ctx.quadraticCurveTo(40, -10 + f * 10, 14, 3 + f * 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Orbiting Starlight Embers & Lightning Sparks (周身升腾星芒粒子)
  for (let i = 0; i < 10; i++) {
    const phase = time * 1.7 + i * 0.63;
    const ox = Math.sin(phase * 1.3 + i) * 44;
    const oy = 38 - ((phase * 28) % 96);
    const r = 1.6 + (i % 3) * 0.9;
    ctx.globalAlpha = 0.45 + 0.45 * Math.sin(phase * 3);
    ctx.fillStyle = i % 2 === 0 ? accent : glow;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 12 套国漫主题后景动态大意象（1阶精雅 / 2阶豪烈 / 3阶终极史诗，54款皮肤各展真容！）
function drawSkinBackOrnament(ctx, id, pal, time, scale = 1, cx = 0, cy = -52) {
  const skinIdx = pal && pal._skinIdx ? pal._skinIdx : 0;
  if (skinIdx <= 0) return;
  const orn = pal._ornament || { back: 'gateCloud', flag: '武' };
  const theme = pal._skinTheme || orn.back || 'gateCloud';
  const accent = pal.accent || '#FFE084';
  const glow = pal.glow || accent;
  const isUlt = skinIdx >= 3;
  const intensity = isUlt ? 1.0 : skinIdx === 2 ? 0.78 : 0.56;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (theme === 'jadeDragon' || theme === 'goldDragon') {
    // 1. 苍龙武圣 / 帝王真龙：帝王圣轮 + 龙头龙须鳞脊游龙盘绕肩背！
    const isJade = theme === 'jadeDragon';
    const mainC = isJade ? (pal.glow || '#32F2B4') : (pal.glow || '#FFD454');
    const coreC = isJade ? '#D6FFF0' : '#FFFBE0';
    // 背后帝王八卦日轮缓转
    ctx.save();
    ctx.translate(0, -10);
    ctx.rotate(time * (isUlt ? 0.42 : 0.28));
    ctx.strokeStyle = mainC;
    ctx.globalAlpha = 0.42 * intensity;
    ctx.lineWidth = isUlt ? 2.4 : 1.6;
    ctx.setLineDash([12, 6, 3, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, isUlt ? 56 : 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 游动国漫神龙躯干 + 龙鳞高光 + 威严龙头龙角双须
    ctx.save();
    ctx.globalAlpha = 0.92 * intensity;
    ctx.lineCap = 'round';
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const a = -2.65 + t * 4.35 + Math.sin(time * 2.0) * 0.14;
      const r = 38 + Math.sin(t * Math.PI * 3.2 - time * 4.6) * 7.5;
      pts.push({ x: Math.cos(a) * r, y: -12 + Math.sin(a) * (r * 0.86) });
    }
    ctx.shadowColor = mainC;
    ctx.shadowBlur = isUlt ? 14 : 8;
    ctx.strokeStyle = mainC;
    ctx.lineWidth = isUlt ? 10.5 : 7.5;
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.strokeStyle = coreC;
    ctx.lineWidth = isUlt ? 3.2 : 2.2;
    ctx.stroke();
    // 龙脊锯齿背鳍
    ctx.fillStyle = coreC;
    for (let i = 3; i < pts.length - 2; i += 2) {
      const p = pts[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y - 3, isUlt ? 2.4 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    // 昂首龙头 + 龙角 + 飘逸龙须 + 炯炯金眸
    const head = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    const hang = Math.atan2(head.y - prev.y, head.x - prev.x);
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(hang);
    ctx.fillStyle = mainC;
    ctx.beginPath();
    ctx.moveTo(12, 0); ctx.lineTo(-4, -7.5); ctx.lineTo(-8, 0); ctx.lineTo(-4, 7.5);
    ctx.closePath();
    ctx.fill();
    // 双鹿角
    ctx.strokeStyle = coreC;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-3, -5); ctx.lineTo(-11, -13);
    ctx.moveTo(-3, 5); ctx.lineTo(-11, 13);
    ctx.stroke();
    // 飘逸双龙须
    const wh = Math.sin(time * 6.5) * 4;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(6, -3); ctx.quadraticCurveTo(16, -9 + wh, 22, -6 - wh);
    ctx.moveTo(6, 3);  ctx.quadraticCurveTo(16, 9 - wh, 22, 6 + wh);
    ctx.stroke();
    // 龙眸
    ctx.fillStyle = '#FFFCE0';
    ctx.beginPath();
    ctx.arc(3.5, -2.2, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  } else if (theme === 'flameWings') {
    // 2. 熔岩焚天 / 赤焰破阵：冲天火焰光轮 + 熊熊跃动烈焰魔翼！
    ctx.save();
    const bgF = ctx.createRadialGradient(0, -14, 8, 0, -14, 68);
    bgF.addColorStop(0, 'rgba(255, 168, 52, 0.42)');
    bgF.addColorStop(0.55, 'rgba(220, 48, 18, 0.22)');
    bgF.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bgF;
    ctx.beginPath();
    ctx.arc(0, -14, 68, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.92 * intensity;
    ctx.shadowColor = '#FF6220';
    ctx.shadowBlur = isUlt ? 16 : 9;
    for (const side of [-1, 1]) {
      for (let f = 0; f < (isUlt ? 4 : 3); f++) {
        const flicker = Math.sin(time * 7.2 + f * 1.4 + side) * 6.5;
        const reach = 58 - f * 7;
        const fg = ctx.createLinearGradient(side * 10, -8, side * reach, -36 + f * 14);
        fg.addColorStop(0, '#FFF098');
        fg.addColorStop(0.45, '#FF6822');
        fg.addColorStop(1, 'rgba(184, 22, 12, 0.15)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(side * 10, -14 + f * 9);
        ctx.quadraticCurveTo(side * (reach * 0.68), -38 + f * 12 + flicker, side * reach, -26 + f * 15 + flicker * 1.25);
        ctx.quadraticCurveTo(side * (reach * 0.56), -10 + f * 10, side * 10, -4 + f * 9);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (theme === 'frostSnow') {
    // 3. 朔风飞雪 / 寒霜冰魄：旋转六棱玄冰霜阵 + 极地寒雾
    ctx.save();
    ctx.translate(0, -14);
    const hg = ctx.createRadialGradient(0, 0, 8, 0, 0, 62);
    hg.addColorStop(0, 'rgba(208, 244, 255, 0.34)');
    hg.addColorStop(0.6, 'rgba(92, 188, 255, 0.16)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(time * 0.36);
    ctx.globalAlpha = 0.85 * intensity;
    ctx.strokeStyle = '#C8F2FF';
    ctx.shadowColor = '#70D8FF';
    ctx.shadowBlur = 10;
    ctx.lineWidth = isUlt ? 2.2 : 1.6;
    const rad = isUlt ? 52 : 43;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const ca = Math.cos(a), sa = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(ca * 14, sa * 14);
      ctx.lineTo(ca * rad, sa * rad);
      // 冰晶分枝
      const bx = ca * (rad * 0.68), by = sa * (rad * 0.68);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + 0.55) * 11, by + Math.sin(a + 0.55) * 11);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a - 0.55) * 11, by + Math.sin(a - 0.55) * 11);
      ctx.stroke();
    }
    ctx.restore();
  } else if (theme === 'thunderWing') {
    // 4. 九幽魔雷 / 紫电鬼神：幽冥魔雾 + 锯齿裂空高频跳动紫电弧！
    ctx.save();
    const mg = ctx.createRadialGradient(0, -14, 10, 0, -14, 66);
    mg.addColorStop(0, `${glow}44`);
    mg.addColorStop(0.6, 'rgba(92, 24, 152, 0.24)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, -14, 66, 0, Math.PI * 2);
    ctx.fill();

    // 暗紫光翼底影
    ctx.globalAlpha = 0.78 * intensity;
    for (const side of [-1, 1]) {
      const fl = Math.sin(time * 4.5 + side) * 5;
      ctx.fillStyle = 'rgba(138, 52, 232, 0.52)';
      ctx.beginPath();
      ctx.moveTo(side * 12, -16);
      ctx.quadraticCurveTo(side * 44, -40 + fl, side * 58, -18 + fl);
      ctx.quadraticCurveTo(side * 36, -6, side * 12, 2);
      ctx.closePath();
      ctx.fill();
    }
    // 动态高频锯齿雷电弧
    const seed = Math.floor(time * 12);
    ctx.shadowColor = glow;
    ctx.shadowBlur = 12;
    const boltCount = isUlt ? 6 : 4;
    for (let b = 0; b < boltCount; b++) {
      const side = b % 2 === 0 ? -1 : 1;
      const baseY = -36 + (b * 13);
      ctx.strokeStyle = b % 2 === 0 ? '#FFF0FF' : glow;
      ctx.lineWidth = b % 2 === 0 ? 1.8 : 2.4;
      ctx.beginPath();
      let px = side * 14, py = baseY;
      ctx.moveTo(px, py);
      for (let s = 1; s <= 4; s++) {
        const jx = Math.sin(seed * 3.7 + b * 7.1 + s * 5.3) * 8;
        const jy = Math.cos(seed * 2.9 + b * 4.3 + s * 6.1) * 9;
        px = side * (14 + s * 11) + jx;
        py = baseY - s * 3 + jy;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  } else if (theme === 'phoenixSilk') {
    // 5. 霓裳金凰 / 朱雀玄凰：华丽凤凰羽翼扇动 + 敦煌飞天飘带
    ctx.save();
    const sw = Math.sin(time * 3.2) * 8;
    ctx.globalAlpha = 0.90 * intensity;
    // 凤凰/朱雀层叠尾羽翼
    for (const side of [-1, 1]) {
      for (let f = 0; f < (isUlt ? 4 : 3); f++) {
        const wingAngle = Math.sin(time * 3.4 - f * 0.4) * 5;
        const fg = ctx.createLinearGradient(side * 8, -12, side * 58, -32 + f * 14);
        fg.addColorStop(0, accent);
        fg.addColorStop(0.55, glow);
        fg.addColorStop(1, 'rgba(255, 210, 150, 0.12)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(side * 8, -10 + f * 7);
        ctx.quadraticCurveTo(side * (38 + f * 4), -40 + f * 12 + wingAngle, side * (60 - f * 6), -24 + f * 16 + wingAngle);
        ctx.quadraticCurveTo(side * 34, -8 + f * 9, side * 8, -2 + f * 7);
        ctx.closePath();
        ctx.fill();
      }
    }
    // 敦煌飞天霓裳彩帛（拱起环绕肩头）
    ctx.strokeStyle = glow;
    ctx.lineWidth = isUlt ? 4.4 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-36, 12 + sw * 0.5);
    ctx.bezierCurveTo(-56, -46 + sw, 56, -54 - sw, 36, 12 - sw * 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#FFF7DE';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  } else if (theme === 'baguaStar') {
    // 6. 星辰八卦 / 太初星相：多层透视旋转星盘 + 二十八宿连星阵纹
    ctx.save();
    ctx.translate(0, -14);
    ctx.globalAlpha = 0.88 * intensity;
    const rOut = isUlt ? 56 : 46;
    const rIn = rOut * 0.66;
    // 外圈星轨正转
    ctx.save();
    ctx.rotate(time * 0.35);
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, rOut, 0, Math.PI * 2);
    ctx.stroke();
    // 八卦卦象短横
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.save();
      ctx.rotate(a);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-7, -rOut + 5); ctx.lineTo(7, -rOut + 5);
      ctx.moveTo(-6, -rOut + 10); ctx.lineTo(i % 2 === 0 ? 6 : -1.5, -rOut + 10);
      if (i % 2 !== 0) { ctx.moveTo(1.5, -rOut + 10); ctx.lineTo(6, -rOut + 10); }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    // 内圈星宿反转连线
    ctx.save();
    ctx.rotate(-time * 0.52);
    ctx.strokeStyle = 'rgba(255, 240, 175, 0.58)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      const sx = Math.cos(a) * rIn, sy = Math.sin(a) * rIn;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      ctx.fillStyle = i % 2 === 0 ? '#FFFCE0' : glow;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rIn, Math.sin(a) * rIn, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();
  } else if (theme === 'moonSword') {
    // 7. 醉月青莲 / 御剑剑仙：清冷满月高悬 + 悬浮光影飞剑绕身游飞！
    ctx.save();
    ctx.translate(0, -16);
    const moonG = ctx.createRadialGradient(0, -6, 6, 0, -6, 52);
    moonG.addColorStop(0, 'rgba(235, 250, 255, 0.52)');
    moonG.addColorStop(0.55, `${glow}36`);
    moonG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = moonG;
    ctx.beginPath();
    ctx.arc(0, -6, 52, 0, Math.PI * 2);
    ctx.fill();

    const count = isUlt ? 8 : 5;
    ctx.globalAlpha = 0.90 * intensity;
    for (let i = 0; i < count; i++) {
      const a = time * 0.95 + i * (Math.PI * 2 / count);
      const sx = Math.cos(a) * 50;
      const sy = Math.sin(a) * 38;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a + Math.PI * 0.5);
      ctx.shadowColor = glow;
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#EAFBFF';
      ctx.strokeStyle = glow;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -16); ctx.lineTo(3.4, 6); ctx.lineTo(0, 12); ctx.lineTo(-3.4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (theme === 'warBanner') {
    // 8. 丹心忠魂 / 满江红大纛：猎猎双展大帅战旗 + 残阳烽火光晕
    const wave = Math.sin(time * 5.6) * 8;
    const wave2 = Math.cos(time * 4.4) * 5;
    ctx.save();
    ctx.globalAlpha = 0.95 * Math.min(1, intensity + 0.16);
    // 背后残阳战光
    const sg = ctx.createRadialGradient(0, -18, 6, 0, -18, 56);
    sg.addColorStop(0, `${glow}40`);
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, -18, 56, 0, Math.PI * 2);
    ctx.fill();
    // 旗杆 + 缨枪顶
    ctx.strokeStyle = '#7A4F26';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-14, 24); ctx.lineTo(-32, -74);
    ctx.stroke();
    ctx.fillStyle = '#FFE488';
    ctx.beginPath();
    ctx.moveTo(-32, -82); ctx.lineTo(-28, -72); ctx.lineTo(-36, -72);
    ctx.closePath();
    ctx.fill();
    // 猎猎翻卷大帅旗
    ctx.fillStyle = pal.secondary || pal.primary || '#9E221E';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-31, -70);
    ctx.quadraticCurveTo(-52, -74 + wave * 0.5, -70, -58 + wave);
    ctx.quadraticCurveTo(-64 + wave2 * 0.4, -40 + wave * 0.85, -62, -24 + wave * 0.75);
    ctx.quadraticCurveTo(-44, -34 + wave * 0.4, -23, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE892';
    ctx.font = isEn() ? '900 11px sans-serif' : '900 17px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(flagTextEn(orn.flag || '忠'), -46, -48 + wave * 0.5);
    ctx.restore();
  } else if (theme === 'bloodAsura') {
    // 9. 血玉杀神 / 焚天修罗：猩红血月当空 + 暗红杀气剑意裂空脉冲！
    ctx.save();
    ctx.translate(0, -16);
    const pulse = 1 + Math.sin(time * 4.2) * 0.08;
    const bm = ctx.createRadialGradient(0, -8, 6, 0, -8, 56 * pulse);
    bm.addColorStop(0, 'rgba(255, 68, 86, 0.78)');
    bm.addColorStop(0.48, 'rgba(176, 18, 36, 0.46)');
    bm.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bm;
    ctx.beginPath();
    ctx.arc(0, -8, 56 * pulse, 0, Math.PI * 2);
    ctx.fill();
    // 修罗裂空杀气环
    ctx.globalAlpha = 0.86 * intensity;
    ctx.strokeStyle = '#FF4258';
    ctx.lineWidth = isUlt ? 2.6 : 1.8;
    for (let k = 0; k < (isUlt ? 8 : 5); k++) {
      const a = time * 0.8 + (k * Math.PI * 2) / (isUlt ? 8 : 5);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 32, Math.sin(a) * 32 - 6);
      ctx.lineTo(Math.cos(a + 0.16) * 58, Math.sin(a + 0.16) * 58 - 6);
      ctx.stroke();
    }
    ctx.restore();
  } else if (theme === 'desertWolf') {
    // 10. 瀚海天狼 / 烈日封禅：万丈金轮日耀 + 啸月狼影/大漠疾风环
    ctx.save();
    ctx.translate(0, -14);
    const sunG = ctx.createRadialGradient(0, 0, 8, 0, 0, 62);
    sunG.addColorStop(0, `${accent}72`);
    sunG.addColorStop(0.55, `${glow}32`);
    sunG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sunG;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(time * 0.42);
    ctx.globalAlpha = 0.85 * intensity;
    const rays = isUlt ? 12 : 8;
    for (let i = 0; i < rays; i++) {
      const a = (i * Math.PI * 2) / rays;
      ctx.fillStyle = i % 2 === 0 ? accent : glow;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.08) * 30, Math.sin(a - 0.08) * 30);
      ctx.lineTo(Math.cos(a) * (isUlt ? 58 : 48), Math.sin(a) * (isUlt ? 58 : 48));
      ctx.lineTo(Math.cos(a + 0.08) * 30, Math.sin(a + 0.08) * 30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (theme === 'inkWave') {
    // 11. 水墨江涛 / 靖海玄浪：国画泼墨惊涛翻卷 + 鎏金波峰
    ctx.save();
    ctx.globalAlpha = 0.88 * intensity;
    for (let w = 0; w < 3; w++) {
      const ph = time * (2.6 + w * 0.7) + w * 2.1;
      ctx.strokeStyle = w === 0 ? glow : (w === 1 ? accent : 'rgba(220, 245, 255, 0.72)');
      ctx.lineWidth = (isUlt ? 5.2 : 3.8) - w * 0.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = -58; x <= 58; x += 10) {
        const wy = 4 - w * 14 + Math.sin(x * 0.09 + ph) * 10;
        if (x === -58) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    // 背后水墨大圆晕
    ctx.strokeStyle = `${glow}88`;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, -14, 46, -Math.PI * 0.82 + Math.sin(time) * 0.15, Math.PI * 0.65);
    ctx.stroke();
    ctx.restore();
  } else {
    // 12. 门神祥云 / 护国宝光（gateCloud）：祥云瑞环 + 金色灵纹护盾光晕
    ctx.save();
    ctx.translate(0, -14);
    ctx.globalAlpha = 0.86 * intensity;
    const cg = ctx.createRadialGradient(0, 0, 8, 0, 0, 58);
    cg.addColorStop(0, `${accent}52`);
    cg.addColorStop(0.65, `${glow}24`);
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(time * 0.30);
    ctx.strokeStyle = accent;
    ctx.lineWidth = isUlt ? 2.6 : 1.9;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
    // 6 朵传统鎏金祥云环绕旋转
    for (let c = 0; c < 6; c++) {
      const a = (c * Math.PI) / 3;
      const ux = Math.cos(a) * 44, uy = Math.sin(a) * 44;
      ctx.fillStyle = c % 2 === 0 ? accent : glow;
      ctx.beginPath();
      ctx.arc(ux, uy, 6.2, 0, Math.PI * 2);
      ctx.arc(ux + 5, uy + 2, 4.4, 0, Math.PI * 2);
      ctx.arc(ux - 5, uy + 2, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

// 12 套国漫皮肤「前景立体穿梭动态特效」：在立绘与实战人物身前掠过（龙尾光弧 / 火星 / 飘雪 / 紫电 / 飞花金羽 / 御剑 / 星芒 / 墨箔），真正形成 3D 环绕感！
function drawSkinForegroundFx(ctx, id, pal, time, scale = 1, cx = 0, cy = -44) {
  const skinIdx = pal && pal._skinIdx ? pal._skinIdx : 0;
  if (skinIdx <= 0) return;
  const orn = pal._ornament || { back: 'gateCloud' };
  const theme = pal._skinTheme || orn.back || 'gateCloud';
  const accent = pal.accent || '#FFE084';
  const glow = pal.glow || accent;
  const isUlt = skinIdx >= 3;
  const count = isUlt ? 9 : skinIdx === 2 ? 6 : 4;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (theme === 'jadeDragon' || theme === 'goldDragon') {
    // 游龙灵光弧从身前斜向绕出 + 升腾龙灵珠点
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sw = Math.sin(time * 2.8) * 10;
    const lg = ctx.createLinearGradient(-48, 22, 48, -14);
    lg.addColorStop(0, 'rgba(0,0,0,0)');
    lg.addColorStop(0.5, `${glow}CC`);
    lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = lg;
    ctx.lineWidth = isUlt ? 4.2 : 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-46, 26 + sw * 0.4);
    ctx.quadraticCurveTo(0, 6 - sw, 48, -12 + sw * 0.5);
    ctx.stroke();
    for (let i = 0; i < count; i++) {
      const p = ((time * 0.72 + i / count) % 1);
      const px = -42 + p * 84;
      const py = 30 - p * 62 + Math.sin(time * 4 + i) * 7;
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
      ctx.fillStyle = i % 2 === 0 ? '#FFFBE0' : glow;
      ctx.beginPath();
      ctx.arc(px, py, isUlt ? 2.4 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (theme === 'flameWings' || theme === 'bloodAsura' || theme === 'warBanner') {
    // 逆风飞溅的炽热熔岩火星 / 猩红血焰余烬
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < count + 2; i++) {
      const ph = ((time * (0.85 + (i % 3) * 0.25) + i * 0.23) % 1);
      const px = -44 + ((i * 29 + ph * 56) % 88);
      const py = 44 - ph * 96;
      const al = Math.sin(ph * Math.PI);
      ctx.globalAlpha = al * 0.92;
      ctx.fillStyle = i % 2 === 0 ? '#FFE888' : (theme === 'bloodAsura' ? '#FF3858' : '#FF6828');
      ctx.beginPath();
      ctx.ellipse(px, py, isUlt ? 3.2 : 2.3, 1.3, -0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (theme === 'frostSnow') {
    // 凛冽斜飞的晶莹六角雪花与冰屑
    ctx.save();
    for (let i = 0; i < count + 3; i++) {
      const ph = ((time * (0.55 + (i % 3) * 0.18) + i * 0.19) % 1);
      const px = 48 - ph * 96 + Math.sin(time * 2.5 + i) * 6;
      const py = -44 + ph * 88;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.90;
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#A8E8FF';
      ctx.beginPath();
      ctx.arc(px, py, 1.4 + (i % 3) * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (theme === 'thunderWing') {
    // 身前瞬间跳动的细锐裂空紫电弧
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const seed = Math.floor(time * 14);
    ctx.strokeStyle = '#F6D0FF';
    ctx.shadowColor = glow;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 1.6;
    for (let b = 0; b < (isUlt ? 3 : 2); b++) {
      const sx = -32 + ((seed * 17 + b * 37) % 64);
      const sy = -28 + ((seed * 13 + b * 29) % 52);
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.sin(seed + b) * 14, sy + 9);
      ctx.lineTo(sx - Math.cos(seed + b * 2) * 10, sy + 18);
      ctx.stroke();
    }
    ctx.restore();
  } else if (theme === 'phoenixSilk') {
    // 漫天旋舞的飞花花瓣与鎏金凤羽
    ctx.save();
    for (let i = 0; i < count + 2; i++) {
      const ph = ((time * 0.48 + i * 0.17) % 1);
      const px = -46 + ph * 92;
      const py = -34 + Math.sin(ph * Math.PI * 2 + i) * 26 + ph * 34;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(time * 2.6 + i);
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.90;
      ctx.fillStyle = i % 2 === 0 ? '#FFB8DA' : accent;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if (theme === 'moonSword') {
    // 身前斜掠的一道青莲寒芒剑气 + 飘零青莲瓣
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const cyc = (time * 0.62) % 1;
    if (cyc < 0.45) {
      const sp = cyc / 0.45;
      ctx.globalAlpha = Math.sin(sp * Math.PI) * 0.82;
      ctx.strokeStyle = glow;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-44 + sp * 30, 26 - sp * 46);
      ctx.lineTo(14 + sp * 34, -14 - sp * 28);
      ctx.stroke();
    }
    for (let i = 0; i < count; i++) {
      const a = time * 1.1 + i * (Math.PI * 2 / count);
      const z = Math.sin(a);
      if (z <= 0) continue; // 仅绘制环绕到身前的一半轨道，营造真 3D 穿梭感！
      const sx = Math.cos(a) * 44;
      const sy = 4 + Math.sin(a * 2) * 14;
      ctx.globalAlpha = z * 0.88;
      ctx.fillStyle = '#E8FFFF';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6, 1.7, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    // 八卦星盘 / 烈日天狼 / 泼墨惊涛 / 门神祥云：前景飘浮鎏金星尘与灵光斜掠
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < count; i++) {
      const ph = ((time * 0.52 + i * (1 / count)) % 1);
      const px = -42 + ((i * 31 + ph * 44) % 84);
      const py = 36 - ph * 82 + Math.sin(time * 3 + i) * 5;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.85;
      ctx.fillStyle = i % 2 === 0 ? accent : glow;
      ctx.beginPath();
      ctx.arc(px, py, isUlt ? 2.4 : 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

// 专属历史皮肤高阶冠冕系统（2阶/3阶皮肤真正换戴历史冠冕，绝非原头盔换色！）
function drawSkinCrownOverlay(ctx, id, pal, time) {
  const skinIdx = pal && pal._skinIdx ? pal._skinIdx : 0;
  if (skinIdx < 2) return;
  const orn = pal._ornament || { crown: 'marshalGold' };
  const gold = '#FFE27A';
  const glow = pal.glow || gold;
  const isUlt = skinIdx >= 3;
  const sway = Math.sin(time * 3.6) * 2.5;

  ctx.save();
  if (orn.crown === 'emperorMian' && isUlt) {
    // 关羽武圣帝君：帝王十二旒鎏金平天冕冠 + 垂落玉珠旒！
    ctx.fillStyle = '#1E1410';
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-22, -22); ctx.lineTo(22, -22); ctx.lineTo(18, -17); ctx.lineTo(-18, -17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 垂落白玉珠旒
    ctx.strokeStyle = 'rgba(255, 240, 180, 0.85)';
    ctx.lineWidth = 1.2;
    for (let i = -14; i <= 14; i += 7) {
      ctx.beginPath();
      ctx.moveTo(i, -17);
      ctx.lineTo(i + sway * 0.35, -7);
      ctx.stroke();
      ctx.fillStyle = '#7CFFD2';
      ctx.beginPath();
      ctx.arc(i + sway * 0.35, -6, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (orn.crown === 'phoenixCrown') {
    // 花木兰 / 穆桂英：鎏金点翠凤冠 + 摇曳珠翠步摇
    ctx.fillStyle = gold;
    ctx.strokeStyle = '#3A2208';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-13, -16); ctx.lineTo(-9, -27); ctx.lineTo(-3, -21);
    ctx.lineTo(0, -30); ctx.lineTo(3, -21); ctx.lineTo(9, -27); ctx.lineTo(13, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#52E8D4';
    ctx.beginPath();
    ctx.arc(0, -24, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (orn.crown === 'overlordHorn' || orn.crown === 'demonPlume') {
    // 项羽 / 吕布 / 白起 / 李存孝 / 常遇春：霸王/修罗鎏金双角神冠
    ctx.strokeStyle = isUlt ? gold : glow;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -17); ctx.quadraticCurveTo(-22, -28, -16, -37);
    ctx.moveTo(10, -17);  ctx.quadraticCurveTo(22, -28, 16, -37);
    ctx.stroke();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -21, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (orn.crown === 'songImperial') {
    // 赵匡胤：大宋通天帝冠额饰金龙珠
    ctx.fillStyle = gold;
    ctx.strokeStyle = '#5A3408';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-11, -18); ctx.lineTo(0, -30); ctx.lineTo(11, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // 大唐明光凤翅 / 元帅金冠额饰
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-12, -16); ctx.quadraticCurveTo(-18, -25, -10, -28);
    ctx.moveTo(12, -16);  ctx.quadraticCurveTo(18, -25, 10, -28);
    ctx.stroke();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -20, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function _drawBody(ctx, f, x, y, facing, time, isGhost) {
  if (f.data && f.data.isSoldier) {
    _drawSoldierBody(ctx, f, x, y, facing, time, isGhost);
    return;
  }
  const id = f.id;
  const pal = isGhost ? f.data.palette : _toDarkGoldPalette(f.data.palette);
  const isUltimate = !!(f.data && (f.data.isUltimate || f.data.skinIdx === 3));
  const isHeavy = id === 'xiangyu' || id === 'lvbu' || id === 'changyuchun';
  const isScholar = id === 'hanxin' || id === 'xinqiji' || id === 'zhaokuangyin' || id === 'guanyu';
  const isAgile = id === 'mulan' || id === 'muguiying' || id === 'huoqubing' || id === 'liguang' || id === 'baiqi';
  const scale = id === 'xiangyu' ? 1.12 : id === 'licunxiao' ? 1.04 : isHeavy ? 1.07 : isAgile ? 0.96 : 1.02;
  const uniScale = scale * 1.04;

  ctx.save();
  ctx.translate(x, y);
  // 严格等比缩放（彻底根除非等比 0.92x1.16 导致旋转中的手掌、拳头、圆环与头颅被斜向拉扁畸变）
  ctx.scale(facing * uniScale, uniScale);

  if (isUltimate && !isGhost) {
    drawUltimateAura(ctx, pal, time, 1.08, -2, -56);
  }
  if (!isGhost && pal && pal._skinIdx >= 1) {
    drawSkinBackOrnament(ctx, id, pal, time, 1.0, -2, -54);
  }

  // 5 拍不对称格斗节奏器（借鉴 roblox-animation & CharAI：蓄力反拉 -> Ease-In加速砸入命中 -> 过冲随动 -> 弹性回架 + 末端鞭打滞后）
  const combatBeats = (p, windEnd = 0.24, hitAt = 0.52, followEnd = 0.70) => {
    const cp = Math.max(0, Math.min(1, p));
    const wind = cp < windEnd ? Math.sin((cp / Math.max(0.04, windEnd)) * Math.PI * 0.5) : 1;
    let strike = 0;
    if (cp >= windEnd && cp <= hitAt) {
      const u = (cp - windEnd) / Math.max(0.04, hitAt - windEnd);
      strike = Math.pow(u, 2.05); // Ease-In 加速猛砸入接触帧，绝不提前减速变绵软
    } else if (cp > hitAt && cp <= followEnd) {
      const u = (cp - hitAt) / Math.max(0.04, followEnd - hitAt);
      strike = 1 + 0.085 * Math.sin(u * Math.PI); // 命中惯性微过冲
    } else if (cp > followEnd) {
      strike = 1;
    }
    // 末端（小腿/前臂/手腕/刃尖）滞后 0.065 相位形成鞭打传递（Overlapping Action）
    const lp = Math.max(0, Math.min(1, cp - 0.065));
    let whip = 0;
    if (lp >= windEnd && lp <= hitAt) {
      const u = (lp - windEnd) / Math.max(0.04, hitAt - windEnd);
      whip = Math.pow(u, 1.85);
    } else if (lp > hitAt) {
      whip = strike;
    }
    const rec = cp <= followEnd ? 0 : 1 - Math.pow(1 - (cp - followEnd) / Math.max(0.04, 1 - followEnd), 2.2);
    // Sakuga 高速爆发帧涂抹脉冲
    const smStart = windEnd + (hitAt - windEnd) * 0.28;
    const smEnd = hitAt + 0.07;
    const smear = (cp >= smStart && cp <= smEnd)
      ? Math.sin(((cp - smStart) / Math.max(0.03, smEnd - smStart)) * Math.PI)
      : 0;
    return { wind, strike, whip, rec, smear };
  };

  // Compute dynamic pose angles
  const t = f.stateTime;
  const breath = Math.sin(f.animPhase) * 2.0;
  let torsoLean = 0.03; // 自然微倾战斗预备姿，告别笔直站桩木偶
  let torsoTwistX = 1;
  let pelvisShiftX = 0;
  let frontShShiftX = 0;
  let frontShShiftY = 0;
  let bobY = breath;
  let legSwing = 0;
  let frontLegSwing = null;
  let backLegSwing = null;
  let frontLegKnee = 0;
  let backLegKnee = 0;
  let frontLegInFront = false;
  let kickGlowColor = null;
  let smearType = null;   // null | 'punch' | 'uppercut' | 'kickArc' | 'pushKick' | 'slashArc' | 'thrust'
  let smearPower = 0;
  let useGroundIK = true; // 默认启用双脚地面锁定 2-Bone IK（告别悬空滑步与双脚并拢纸娃娃）
  let frontFootIK = true;
  let backFootIK = true;
  const baseStride = isHeavy ? 17.5 : isAgile ? 15.5 : 14.5;
  let frontFootX = baseStride;
  let backFootX = -baseStride * 0.96;
  let frontFootLiftY = 0;
  let backFootLiftY = 0;
  let heelLiftFront = 0;
  let heelLiftBack = 0;
  let kickBootPitch = 0;
  let weaponMode = 'hand'; // 'hand' | 'back' | 'thrown' | 'bow' | 'cannon'
  let holdProp = null;     // null | 'gourd' | 'flag'
  let punchHand = null;    // null | 'left' | 'right' | 'both' | 'uppercut'
  let punchExtend = 0;
  let headTilt = 0;
  let weaponAngle = -0.35;
  let weaponExtend = 0;
  let weaponSpin = 0;
  let gripSlide = 0;
  let crouch = 0;
  let offArmAngle = null;
  let offArmShiftX = 0;
  let offArmShiftY = 0;

  if (f.state === 'walk') {
    // Grounded Bipedal Locomotion（真落地支撑脚推进 + 摆动腿抬膝抛物弧 + 双倍频骨盆起伏）
    const cyc = f.animPhase * 1.08;
    const s = Math.sin(cyc);
    const c = Math.cos(cyc);
    const stride = isHeavy ? 21 : 19;
    frontFootX = 2 + s * stride;
    backFootX = -2 - s * stride;
    frontFootLiftY = c > 0 ? -c * 10.5 : 0;
    backFootLiftY = c < 0 ? c * 10.5 : 0;
    heelLiftFront = (s < -0.25 && frontFootLiftY === 0) ? Math.min(0.34, (-s - 0.25) * 0.45) : 0;
    heelLiftBack = (s > 0.25 && backFootLiftY === 0) ? Math.min(0.34, (s - 0.25) * 0.45) : 0;
    bobY = -Math.abs(c) * 3.2 + 1.2;
    torsoLean = 0.12;
    torsoTwistX = 0.96 + Math.sin(cyc) * 0.04;
    headTilt = -0.05;
    weaponAngle = -0.26 + Math.sin(cyc - 0.35) * 0.10;
    offArmAngle = 2.25 - Math.sin(cyc - 0.25) * 0.38;
  } else if (f.state === 'jump') {
    useGroundIK = false;
    frontLegSwing = -0.68;
    frontLegKnee = 0.86;
    backLegSwing = 0.26;
    backLegKnee = 0.72;
    torsoLean = 0.14;
    headTilt = -0.08;
    weaponAngle = -0.72;
    offArmAngle = 1.75;
  } else if (f.state === 'dash') {
    if (f.isBackstep) {
      useGroundIK = false;
      torsoLean = -0.22;
      crouch = 8;
      frontLegSwing = -0.35;
      frontLegKnee = 0.65;
      backLegSwing = -0.58;
      backLegKnee = 0.82;
      weaponAngle = -0.85;
      offArmAngle = 0.65;
    } else {
      torsoLean = 0.40;
      crouch = 11;
      pelvisShiftX = 7;
      frontFootX = baseStride + 13;
      backFootX = -baseStride - 12;
      heelLiftBack = 0.46;
      headTilt = -0.16;
      weaponAngle = 0.58;
      offArmAngle = 2.82;
    }
  } else if (f.state === 'block') {
    crouch = 9;
    pelvisShiftX = -3;
    frontFootX = baseStride + 5;
    backFootX = -baseStride - 4;
    torsoLean = -0.09;
    torsoTwistX = 0.92;
    headTilt = 0.06;
    weaponAngle = -1.22;
    offArmAngle = -0.72;
    offArmShiftX = 9;
  } else if (f.state === 'crouch') {
    crouch = 21;
    frontFootX = baseStride + 7;
    backFootX = -baseStride - 6;
    heelLiftBack = 0.26;
    torsoLean = 0.24;
    weaponAngle = 0.45;
    offArmAngle = 2.05;
  } else if (f.state === 'backstab') {
    const p = Math.min(1, t / Math.max(0.2, f.stateDur));
    const b = combatBeats(p, 0.34, 0.62, 0.80);
    crouch = 13;
    pelvisShiftX = 8 * b.strike;
    frontFootX = baseStride + 14 * b.strike;
    backFootX = -baseStride - 10 * b.strike;
    heelLiftBack = 0.42 * b.strike;
    torsoLean = 0.42;
    torsoTwistX = p < 0.36 ? 0.86 : 1.02;
    headTilt = -0.18;
    weaponAngle = -0.95 * b.wind + (-0.55 + b.strike * 2.15);
    weaponExtend = 38 * b.strike * (1 - 0.35 * b.rec);
    offArmAngle = 1.35 + 1.55 * b.strike;
    smearType = 'slashArc';
    smearPower = b.smear;
  } else if (f.state === 'plunge') {
    if (!f.plungeLanded) {
      useGroundIK = false;
      torsoLean = 0.26;
      frontLegSwing = -0.58;
      frontLegKnee = 0.88;
      backLegSwing = 0.28;
      backLegKnee = 0.66;
      weaponAngle = -2.08;
      offArmAngle = -1.72;
    } else {
      crouch = 20;
      pelvisShiftX = 7;
      frontFootX = baseStride + 13;
      backFootX = -baseStride - 10;
      heelLiftBack = 0.36;
      torsoLean = 0.36;
      weaponAngle = 0.68;
      offArmAngle = 2.85;
    }
  } else if (f.state === 'hit') {
    crouch = 5;
    pelvisShiftX = -6;
    frontFootX = baseStride + 2;
    backFootX = -baseStride - 6;
    heelLiftFront = 0.22;
    torsoLean = -0.28;
    headTilt = -0.22;
    weaponAngle = -0.98;
    offArmAngle = 1.45;
  } else if (f.state === 'knockdown') {
    useGroundIK = false;
    frontLegSwing = -0.18;
    frontLegKnee = 0.32;
    backLegSwing = 0.12;
    backLegKnee = 0.24;
    ctx.translate(0, -18);
    ctx.rotate(-1.38);
  } else if (f.state === 'charge') {
    const pct = Math.min(1, f.chargeTime / f.chargeMax);
    crouch = 11 + pct * 8;
    pelvisShiftX = -5 - pct * 4;
    frontShShiftX = -5 * pct;
    frontFootX = baseStride + 6;
    backFootX = -baseStride - 6;
    torsoLean = -0.20 - pct * 0.14;
    torsoTwistX = 0.90;
    headTilt = -0.10;
    weaponAngle = -1.42 - pct * 0.16;
    offArmAngle = 1.28 - pct * 0.42;
  } else if (f.state === 'heavy' || f.state === 'counter') {
    const p = Math.min(1, t / Math.max(0.2, f.stateDur));
    const b = combatBeats(p, 0.26, 0.54, 0.74);
    crouch = -2 * b.wind * (1 - b.strike) + 14 * b.strike - 5 * b.rec;
    pelvisShiftX = -5 * b.wind * (1 - b.strike) + 11 * b.strike - 4 * b.rec;
    frontShShiftX = -4 * b.wind * (1 - b.strike) + 10 * b.strike;
    frontFootX = baseStride + 15 * b.strike - 5 * b.rec;
    backFootX = -baseStride - 9 * b.strike;
    heelLiftBack = 0.44 * b.strike * (1 - 0.5 * b.rec);
    torsoLean = -0.16 * b.wind * (1 - b.strike) + 0.40 * b.strike - 0.12 * b.rec;
    torsoTwistX = 0.88 + 0.14 * b.strike;
    headTilt = -0.08 * b.wind * (1 - b.strike) + 0.16 * b.strike - 0.06 * b.rec;
    weaponAngle = -1.24 * b.wind + 1.66 * b.whip - 0.20 * b.rec;
    weaponExtend = 38 * b.whip * (1 - 0.42 * b.rec);
    offArmAngle = 0.85 + 1.75 * b.strike;
    offArmShiftX = -6 * b.strike;
    smearType = 'slashArc';
    smearPower = b.smear * 1.10;
  } else if (f.state === 'attack') {
    const m = f.currentMove;
    const totalDur = m ? Math.max(0.18, m.startup + m.active + (m.recovery || 0.08)) : 0.28;
    const p = Math.min(1, t / totalDur);
    const b = combatBeats(p, 0.24, 0.52, 0.70);
    const wind = b.wind;
    const strike = b.strike;
    const whip = b.whip;
    const rec = b.rec;
    const step = (f.comboStep || 0) % 6;
    const arc = (m && m.arc) || 'mid';

    if (arc === 'kick') {
      // High Whip Kick（高鞭腿：后脚扎根微屈支撑，躯干后仰平衡，前腿先高提深折膝 Chamber，在命中帧 p=50% 猛然如钢鞭 100% 弹直踢向头颈高度！）
      const kSnap = p < 0.25 ? 0 : (p <= 0.50 ? Math.pow((p - 0.25) / 0.25, 1.45) : 1);
      frontFootIK = false;
      backFootIK = true;
      backFootX = -4;
      heelLiftBack = 0.22 * strike;
      crouch = 5 * wind * (1 - strike) + 2 * strike;
      pelvisShiftX = 8 * strike - 3 * rec;
      torsoLean = 0.06 * wind * (1 - strike) - 0.42 * strike + 0.16 * rec;
      torsoTwistX = 0.88 + 0.12 * strike;
      headTilt = 0.22 * strike - 0.08 * rec;
      frontLegSwing = -1.28 * wind * (1 - strike) - 2.38 * strike + 0.72 * rec;
      frontLegKnee = 1.54 * wind * (1 - kSnap) + 0.04 * kSnap + 0.55 * rec;
      kickBootPitch = -0.28 * kSnap * (1 - 0.5 * rec); // 绷脚背凌厉鞭击
      frontLegInFront = true;
      kickGlowColor = pal.glow || '#FFE484';
      // 同侧主手向身体左后方潇洒展刃平衡，绝不与前踢长腿交叉重叠！
      weaponAngle = 2.38 + 0.22 * strike;
      weaponExtend = -8;
      offArmAngle = -1.82;
      offArmShiftX = -4 * strike;
      smearType = 'kickArc';
      smearPower = b.smear;
    } else if (arc === 'frontKick') {
      // Heavy Front Push-Kick（铁靴正蹬：高提深折膝蓄劲 Chamber -> 命中帧笔直蹬踹亮出厚靴底 -> 折膝回收！）
      const kSnap = p < 0.25 ? 0 : (p <= 0.50 ? Math.pow((p - 0.25) / 0.25, 1.45) : 1);
      frontFootIK = false;
      backFootIK = true;
      backFootX = -6;
      heelLiftBack = 0.18 * strike;
      crouch = 7 * wind * (1 - strike) + 2 * strike;
      pelvisShiftX = -3 * wind * (1 - strike) + 10 * strike - 4 * rec;
      torsoLean = 0.06 * wind * (1 - strike) - 0.34 * strike + 0.15 * rec;
      torsoTwistX = 0.93;
      headTilt = 0.16 * strike;
      frontLegSwing = -1.38 * wind * (1 - strike) - 1.84 * strike + 0.60 * rec;
      frontLegKnee = 1.58 * wind * (1 - kSnap) + 0.04 * kSnap + 0.58 * rec;
      kickBootPitch = 0.54 * kSnap * (1 - 0.4 * rec); // 勾脚尖立起战靴厚底正踹胸膛
      frontLegInFront = true;
      kickGlowColor = pal.glow || '#FFE484';
      weaponAngle = 2.34 + 0.18 * strike;
      weaponExtend = -8;
      offArmAngle = 0.68;
      smearType = 'pushKick';
      smearPower = b.smear;
    } else if (arc === 'spinKick') {
      // Aerial Spinning Roundhouse Kick（腾空旋风扫腿：凌空跃起，支撑腿自然屈膝收腹，踢击腿满弓鞭扫）
      const kSnap = p < 0.24 ? 0 : (p <= 0.50 ? Math.pow((p - 0.24) / 0.26, 1.45) : 1);
      useGroundIK = false;
      bobY = -Math.sin(p * Math.PI) * 30;
      crouch = 0;
      pelvisShiftX = 6 * strike;
      torsoLean = -0.38 * strike + 0.14 * rec;
      torsoTwistX = 0.76 + 0.24 * Math.cos(p * Math.PI * 2);
      headTilt = 0.18 * strike;
      frontLegSwing = -1.15 * wind * (1 - strike) - 2.26 * strike + 0.55 * rec;
      frontLegKnee = 1.32 * (1 - kSnap) + 0.05 * kSnap;
      backLegSwing = 0.48 * strike;
      backLegKnee = 1.05 * strike + 0.35 * (1 - strike);
      kickBootPitch = -0.24 * kSnap;
      frontLegInFront = true;
      kickGlowColor = pal.glow || '#FFE484';
      weaponMode = (id === 'zhaokuangyin' || id === 'mulan') ? 'back' : 'hand';
      weaponAngle = 2.38;
      weaponExtend = -10;
      offArmAngle = -1.75;
      smearType = 'kickArc';
      smearPower = b.smear;
    } else if (arc === 'knee') {
      // Flying Knee Strike（腾空贴身飞膝：深蹲蹬跃，膝盖极度锐角折叠前顶！）
      useGroundIK = false;
      bobY = -Math.sin(p * Math.PI) * 23;
      crouch = 10 * wind * (1 - strike);
      pelvisShiftX = 8 * strike;
      torsoLean = -0.10 * wind + 0.26 * strike - 0.08 * rec;
      torsoTwistX = 0.92;
      headTilt = -0.10 * strike;
      frontLegSwing = -0.65 * wind * (1 - strike) - 1.68 * strike + 0.40 * rec;
      frontLegKnee = 0.95 * wind * (1 - strike) + 1.68 * strike;
      backLegSwing = 0.56 * strike;
      backLegKnee = 0.86 * strike;
      frontLegInFront = true;
      kickGlowColor = pal.glow || '#FFE484';
      weaponAngle = 2.36;
      weaponExtend = -10;
      offArmAngle = 0.55 + 1.65 * strike;
      offArmShiftX = 5 * (1 - strike) - 5 * strike;
      smearType = 'pushKick';
      smearPower = b.smear * 0.85;
    } else if (arc === 'fist') {
      // Straight Power Punch（古拳法崩拳/冲拳：后脚蹬地抬跟 -> 转胯拧腰 -> 主肩前送+副手回拉护颌 -> 铁拳水平正前加速轰出！）
      crouch = 9 * wind * (1 - 0.4 * strike) + 2 * rec;
      pelvisShiftX = -4 * wind * (1 - strike) + 10 * strike - 4 * rec;
      frontShShiftX = -6 * wind * (1 - strike) + 13 * whip - 5 * rec;
      frontShShiftY = 2 * wind * (1 - strike) - 2.0 * strike;
      frontFootX = baseStride + 14 * strike - 4 * rec;
      backFootX = -baseStride - 9 * strike;
      heelLiftBack = 0.45 * strike * (1 - 0.4 * rec);
      torsoLean = -0.14 * wind * (1 - strike) + 0.28 * strike - 0.10 * rec;
      torsoTwistX = 0.84 + 0.18 * strike;
      headTilt = -0.06 * strike;
      weaponMode = 'back';
      punchHand = 'right';
      punchExtend = whip * (1 - 0.35 * rec);
      weaponAngle = 0.24 * wind * (1 - whip) - 0.26 * whip;
      weaponExtend = 28 * whip;
      // 副手紧收护住下颌/胸肋（真实拳法一手出击一手护颌）
      offArmAngle = 0.85 * (1 - strike) + 0.65 * strike;
      offArmShiftX = -4 * strike;
      smearType = 'punch';
      smearPower = b.smear;
    } else if (arc === 'uppercut') {
      // Skyward Cannon Uppercut（太祖冲天炮拳：深蹲蓄劲 -> 蹬腿挺身送肩 -> 弧线冲天勾拳！）
      bobY = -Math.sin(Math.min(1, strike) * Math.PI) * 14;
      crouch = 17 * wind * (1 - strike) + 3 * rec;
      pelvisShiftX = -3 * wind * (1 - strike) + 8 * strike - 3 * rec;
      frontShShiftX = -4 * wind * (1 - strike) + 9 * whip;
      frontShShiftY = 4 * wind * (1 - strike) - 6 * whip;
      frontFootX = baseStride + 10 * strike;
      backFootX = -baseStride - 7 * strike;
      heelLiftBack = 0.42 * strike;
      heelLiftFront = 0.18 * strike * (1 - rec);
      torsoLean = 0.20 * wind * (1 - strike) - 0.22 * strike + 0.10 * rec;
      torsoTwistX = 0.86 + 0.16 * strike;
      headTilt = -0.18 * strike + 0.06 * rec;
      weaponMode = 'back';
      punchHand = 'uppercut';
      punchExtend = whip * (1 - 0.3 * rec);
      weaponAngle = 0.68 * (1 - whip) - 1.18 * whip;
      weaponExtend = 24 * whip;
      offArmAngle = 0.78; // 副手护胸颌
      offArmShiftX = -5 * strike;
      smearType = 'uppercut';
      smearPower = b.smear;
    } else if (arc === 'thrust') {
      // Lunge Thrust（弓步崩刺：沉腰蓄枪于肋侧 -> 后脚蹬地大弓步前冲直刺）
      crouch = 11 * wind * (1 - 0.25 * strike) + 4 * rec;
      pelvisShiftX = -5 * wind * (1 - strike) + 12 * strike - 5 * rec;
      frontShShiftX = -5 * wind * (1 - strike) + 11 * whip - 4 * rec;
      frontFootX = baseStride + 17 * strike - 6 * rec;
      backFootX = -baseStride - 10 * strike;
      heelLiftBack = 0.46 * strike * (1 - 0.4 * rec);
      torsoLean = -0.10 * wind * (1 - strike) + 0.36 * strike - 0.12 * rec;
      torsoTwistX = 0.90 - 0.06 * strike;
      headTilt = -0.04 * wind + 0.08 * strike;
      weaponAngle = 0.06 * wind * (1 - whip) - 0.10 * whip;
      weaponExtend = -12 * wind * (1 - whip) + 56 * whip - 20 * rec;
      offArmAngle = 1.35 * wind + 1.45 * strike;
      offArmShiftX = 4 * wind - 9 * strike;
      smearType = 'thrust';
      smearPower = b.smear;
    } else if (arc === 'low') {
      // Rising Diagonal Slash（撩云挑斩：压身低蓄 -> 展腰由下向上圆弧斜挑）
      crouch = 12 * wind * (1 - 0.55 * strike) + 3 * rec;
      pelvisShiftX = 6 * strike - 2 * rec;
      frontShShiftX = 7 * whip;
      frontFootX = baseStride + 10 * strike;
      backFootX = -baseStride - 6 * strike;
      heelLiftBack = 0.28 * strike;
      torsoLean = 0.20 * wind * (1 - strike) - 0.26 * strike + 0.12 * rec;
      torsoTwistX = 0.86 + 0.14 * strike;
      headTilt = 0.08 * wind - 0.16 * strike + 0.06 * rec;
      weaponAngle = 0.88 * wind * (1 - whip) - 1.32 * whip + 0.24 * rec;
      weaponExtend = 28 * whip * (1 - 0.4 * rec);
      offArmAngle = 1.65 + 1.05 * strike;
      smearType = 'slashArc';
      smearPower = b.smear;
    } else if (arc === 'sweep') {
      // Wide Horse-Stance Sweep（阔马步拧腰横扫千军）
      crouch = 10 + 4 * strike - 3 * rec;
      pelvisShiftX = 8 * strike - 3 * rec;
      frontShShiftX = -4 * wind * (1 - strike) + 9 * whip;
      frontFootX = baseStride + 13 * strike;
      backFootX = -baseStride - 9 * strike;
      heelLiftBack = 0.32 * strike;
      torsoLean = -0.10 * wind * (1 - strike) + 0.30 * strike - 0.10 * rec;
      torsoTwistX = 0.82 + 0.20 * strike;
      headTilt = -0.06 * wind + 0.12 * strike;
      weaponAngle = -1.42 * wind + 1.86 * whip - 0.20 * rec;
      weaponExtend = 34 * whip * (1 - 0.35 * rec);
      offArmAngle = 0.80 + 1.75 * strike;
      smearType = 'slashArc';
      smearPower = b.smear;
    } else if (arc === 'cross') {
      // Light Leap Diagonal Cross-Slash（轻跃剪影十字斩）
      useGroundIK = false;
      bobY = -Math.sin(p * Math.PI) * 15;
      torsoLean = -0.12 * wind * (1 - strike) + 0.32 * strike - 0.10 * rec;
      torsoTwistX = 0.88 + 0.12 * strike;
      headTilt = -0.08 * wind + 0.14 * strike;
      frontLegSwing = -0.52 * strike;
      frontLegKnee = 0.68;
      backLegSwing = 0.34 * strike;
      backLegKnee = 0.58;
      weaponAngle = -1.46 * wind + 1.90 * whip;
      weaponExtend = 32 * whip * (1 - 0.35 * rec);
      offArmAngle = -1.05 * (1 - strike) + 2.15 * strike;
      smearType = 'slashArc';
      smearPower = b.smear;
    } else if (arc === 'slam' || step === 5) {
      // Finisher Heavy Slam（终结泰山压顶重劈：昂首额前上方高擎蓄势 -> 弓步沉身加速劈斩！）
      crouch = -2 * wind * (1 - strike) + 17 * strike - 5 * rec;
      pelvisShiftX = -4 * wind * (1 - strike) + 11 * strike - 4 * rec;
      frontShShiftX = -4 * wind * (1 - strike) + 11 * whip;
      frontFootX = baseStride + 16 * strike - 4 * rec;
      backFootX = -baseStride - 10 * strike;
      heelLiftBack = 0.45 * strike;
      torsoLean = -0.16 * wind * (1 - strike) + 0.42 * strike - 0.14 * rec;
      torsoTwistX = 0.94 + 0.08 * strike;
      headTilt = -0.10 * wind * (1 - strike) + 0.18 * strike - 0.08 * rec;
      weaponAngle = -1.28 * wind + 1.72 * whip - 0.20 * rec;
      weaponExtend = 38 * whip * (1 - 0.35 * rec);
      offArmAngle = -1.05 * (1 - strike) + 2.25 * strike;
      smearType = 'slashArc';
      smearPower = b.smear * 1.10;
    } else {
      // Crisp Opening Slash（起手利落斜劈：踏步送肩、手腕鞭甩走刃）
      crouch = 3 * wind * (1 - strike) + 7 * strike - 2 * rec;
      pelvisShiftX = 6 * strike - 2 * rec;
      frontShShiftX = -3 * wind * (1 - strike) + 8 * whip - 3 * rec;
      frontFootX = baseStride + 9 * strike - 3 * rec;
      backFootX = -baseStride - 5 * strike;
      heelLiftBack = 0.26 * strike * (1 - 0.5 * rec);
      torsoLean = -0.08 * wind * (1 - strike) + 0.26 * strike - 0.08 * rec;
      torsoTwistX = 0.92 + 0.08 * strike;
      headTilt = 0.08 * strike;
      weaponAngle = -1.30 * wind + 1.68 * whip - 0.18 * rec;
      weaponExtend = 26 * whip * (1 - 0.4 * rec);
      offArmAngle = 1.15 + 1.05 * strike;
      smearType = 'slashArc';
      smearPower = b.smear * 0.9;
    }
  } else if (f.state === 'skill1' || f.state === 'skill2' || f.state === 'ult') {
    const p = Math.min(1, t / Math.max(0.2, f.stateDur));
    if (id === 'xiangyu' && f.state === 'ult') {
      // 项羽 · 霸王举鼎：双臂托天 -> 弓步沉腰裂地重砸
      const lift = p < 0.42 ? Math.min(1, p / 0.32) : 1;
      const slam = p < 0.42 ? 0 : Math.pow(Math.min(1, (p - 0.42) / 0.22), 2.0);
      crouch = 10 * (1 - lift) + 20 * slam;
      frontFootX = baseStride + 10 + 6 * slam;
      backFootX = -baseStride - 10;
      heelLiftBack = 0.34 * slam;
      torsoLean = -0.22 * lift * (1 - slam) + 0.58 * slam;
      headTilt = -0.24 * lift * (1 - slam) + 0.30 * slam;
      weaponAngle = -1.62 * lift + 2.42 * slam;
      offArmAngle = -1.52 * lift + 2.38 * slam;
      bobY = p < 0.42 ? -lift * 8 : 0;
    } else if (id === 'xiangyu' && f.state === 'skill2') {
      if (p < 0.28) {
        const b = combatBeats(p / 0.28, 0.25, 0.58, 0.80);
        weaponMode = 'back';
        punchHand = 'right';
        punchExtend = b.whip;
        crouch = 12;
        pelvisShiftX = 10 * b.strike;
        frontShShiftX = 13 * b.whip;
        frontFootX = baseStride + 14 * b.strike;
        heelLiftBack = 0.42 * b.strike;
        torsoLean = 0.40 * b.strike;
        weaponAngle = -0.05;
        weaponExtend = 30 * b.whip;
        offArmAngle = 0.78;
        smearType = 'punch';
        smearPower = b.smear;
      } else {
        const sp = (p - 0.28) / 0.72;
        const b = combatBeats(sp, 0.34, 0.62, 0.82);
        crouch = 15 * b.strike;
        pelvisShiftX = 10 * b.strike;
        frontFootX = baseStride + 14 * b.strike;
        heelLiftBack = 0.40 * b.strike;
        torsoLean = -0.22 * b.wind * (1 - b.strike) + 0.56 * b.strike;
        weaponAngle = -2.22 * b.wind + 3.12 * b.whip;
        weaponExtend = 28 * b.whip;
        smearType = 'slashArc';
        smearPower = b.smear;
      }
    } else if (id === 'zhaokuangyin' && f.state === 'skill1') {
      if (p < 0.54) {
        const sp = p / 0.54;
        crouch = 9;
        frontFootX = baseStride + 10;
        torsoLean = 0.28;
        torsoTwistX = 0.82 + Math.sin(sp * Math.PI * 2) * 0.18;
        weaponAngle = -2.1 + sp * 3.4;
        weaponExtend = 34;
      } else {
        const kp = Math.min(1, (p - 0.54) / 0.46);
        const b = combatBeats(kp, 0.22, 0.54, 0.76);
        frontFootIK = false;
        backFootX = -6;
        pelvisShiftX = 9 * b.strike;
        torsoLean = -0.34 * b.strike;
        headTilt = 0.14 * b.strike;
        frontLegSwing = -1.20 * b.wind * (1 - b.strike) - 1.62 * b.strike + 0.45 * b.rec;
        frontLegKnee = 1.48 * b.wind * (1 - b.whip) + 0.05 * b.whip;
        kickBootPitch = 0.36 * b.whip;
        frontLegInFront = true;
        kickGlowColor = '#FFE26A';
        weaponAngle = -2.30;
        weaponExtend = -16;
        offArmAngle = 1.45;
        smearType = 'pushKick';
        smearPower = b.smear;
      }
    } else if (id === 'zhaokuangyin' && f.state === 'skill2') {
      // 赵匡胤 · 太祖长拳：左冲拳 -> 右冲天炮拳 -> 腾空二起脚飞踢
      weaponMode = 'back';
      if (p < 0.34) {
        const b = combatBeats(p / 0.34, 0.24, 0.56, 0.78);
        punchHand = 'left';
        punchExtend = b.whip;
        crouch = 11;
        pelvisShiftX = 9 * b.strike;
        frontFootX = baseStride + 13 * b.strike;
        heelLiftBack = 0.42 * b.strike;
        torsoLean = 0.38 * b.strike;
        torsoTwistX = 0.84 + 0.18 * b.strike;
        offArmAngle = -0.06;
        offArmShiftX = 18 * b.whip;
        weaponAngle = 1.35;
        smearType = 'punch';
        smearPower = b.smear;
      } else if (p < 0.60) {
        const b = combatBeats((p - 0.34) / 0.26, 0.22, 0.56, 0.78);
        punchHand = 'uppercut';
        punchExtend = b.whip;
        bobY = -Math.sin(Math.min(1, b.strike) * Math.PI) * 14;
        crouch = 16 * (1 - b.strike);
        frontShShiftX = 9 * b.whip;
        frontShShiftY = -6 * b.whip;
        heelLiftBack = 0.44 * b.strike;
        torsoLean = 0.20 * (1 - b.strike) - 0.28 * b.strike;
        headTilt = -0.22 * b.strike;
        weaponAngle = 0.68 * (1 - b.whip) - 1.26 * b.whip;
        weaponExtend = 24 * b.whip;
        offArmAngle = 0.82;
        smearType = 'uppercut';
        smearPower = b.smear;
      } else {
        const b = combatBeats((p - 0.60) / 0.40, 0.20, 0.54, 0.78);
        useGroundIK = false;
        bobY = -Math.sin(((p - 0.60) / 0.40) * Math.PI) * 32;
        torsoLean = -0.40 * b.strike;
        headTilt = 0.16 * b.strike;
        frontLegSwing = -0.75 * (1 - b.strike) - 1.92 * b.strike;
        frontLegKnee = 1.30 * (1 - b.whip) + 0.05 * b.whip;
        backLegSwing = 0.48 * b.strike;
        backLegKnee = 1.02 * b.strike;
        kickBootPitch = -0.24 * b.whip;
        frontLegInFront = true;
        kickGlowColor = '#FFE87A';
        weaponAngle = 1.35;
        offArmAngle = 2.15;
        smearType = 'kickArc';
        smearPower = b.smear;
      }
    } else if (id === 'zhaokuangyin' && f.state === 'ult') {
      if (p < 0.58) {
        weaponMode = 'back';
        const beat = Math.sin(p * Math.PI * 6);
        const mag = Math.pow(Math.abs(beat), 0.75);
        punchHand = beat >= 0 ? 'right' : 'left';
        punchExtend = mag;
        crouch = 10;
        pelvisShiftX = 8 * mag;
        frontShShiftX = beat >= 0 ? 11 * mag : -4;
        frontFootX = baseStride + 12;
        heelLiftBack = 0.38;
        torsoLean = 0.32 + beat * 0.12;
        torsoTwistX = 0.84 + mag * 0.18;
        weaponAngle = beat >= 0 ? -0.08 : 1.25;
        weaponExtend = beat >= 0 ? 26 * mag : 0;
        offArmAngle = beat < 0 ? -0.08 : 0.82;
        offArmShiftX = beat < 0 ? 18 * mag : -4;
        smearType = 'punch';
        smearPower = mag > 0.72 ? (mag - 0.72) * 3.2 : 0;
      } else {
        const sp = (p - 0.58) / 0.42;
        const b = combatBeats(sp, 0.34, 0.64, 0.82);
        bobY = -Math.sin(sp * Math.PI) * 22;
        crouch = 14 * b.strike;
        frontFootX = baseStride + 14 * b.strike;
        heelLiftBack = 0.42 * b.strike;
        torsoLean = -0.24 * b.wind * (1 - b.strike) + 0.56 * b.strike;
        weaponAngle = -2.30 * b.wind + 3.22 * b.whip;
        weaponExtend = 34 * b.whip;
        smearType = 'slashArc';
        smearPower = b.smear;
      }
    } else if (id === 'xinqiji' && f.state === 'skill1') {
      if (p < 0.36) {
        const dp = Math.min(1, p / 0.24);
        holdProp = 'gourd';
        crouch = 4 * dp;
        torsoLean = -0.18 * dp;
        headTilt = -0.34 * dp;
        weaponAngle = 0.92;
        weaponExtend = -4;
        offArmAngle = -0.92 * dp;
        offArmShiftX = 12 * dp;
        offArmShiftY = -7 * dp;
      } else {
        const b = combatBeats((p - 0.36) / 0.64, 0.18, 0.50, 0.74);
        crouch = 8 * (1 - 0.5 * b.strike);
        pelvisShiftX = 10 * b.strike;
        frontShShiftX = 10 * b.whip;
        frontFootX = baseStride + 15 * b.strike;
        heelLiftBack = 0.40 * b.strike;
        torsoLean = -0.12 + 0.46 * b.strike;
        headTilt = 0.08 * b.strike;
        weaponAngle = 0.92 * (1 - b.whip) - 1.28 * b.whip;
        weaponExtend = 46 * b.whip * (1 - 0.35 * b.rec);
        offArmAngle = 2.20;
        offArmShiftX = -8 * b.strike;
        smearType = 'slashArc';
        smearPower = b.smear;
      }
    } else if (id === 'guanyu' && f.state === 'skill1') {
      if (p < 0.34) {
        const rp = Math.min(1, p / 0.25);
        crouch = 8 * rp;
        pelvisShiftX = -6 * rp;
        frontFootX = baseStride - 4 * rp;
        backFootX = -baseStride - 8 * rp;
        torsoLean = -0.16 * rp;
        headTilt = 0.10 * rp;
        weaponAngle = 2.32;
        weaponExtend = -12;
        offArmAngle = -0.35;
      } else {
        const b = combatBeats((p - 0.34) / 0.66, 0.20, 0.52, 0.74);
        crouch = 13 * b.strike;
        pelvisShiftX = 11 * b.strike;
        frontShShiftX = 10 * b.whip;
        frontFootX = baseStride + 16 * b.strike;
        heelLiftBack = 0.44 * b.strike;
        torsoLean = -0.16 * (1 - b.strike) + 0.48 * b.strike;
        weaponAngle = -2.22 + 3.12 * b.whip;
        weaponExtend = 44 * b.whip * (1 - 0.35 * b.rec);
        smearType = 'slashArc';
        smearPower = b.smear * 1.15;
      }
    } else if (id === 'hanxin' && f.state === 'skill1') {
      holdProp = 'flag';
      const fp = Math.min(1, p / 0.38);
      const wave = fp < 0.55 ? -1.35 : (-1.35 + ((fp - 0.55) / 0.45) * 1.05);
      torsoLean = fp < 0.55 ? -0.08 : 0.14;
      headTilt = -0.08;
      frontFootX = baseStride + 5;
      weaponAngle = 0.80;
      weaponExtend = -6;
      offArmAngle = wave;
      offArmShiftX = 11;
      offArmShiftY = -5;
    } else if (id === 'liguang' || (id === 'xuerengui' && (f.state === 'skill1' || f.state === 'ult'))) {
      weaponMode = 'bow';
      const drawPulse = Math.sin(p * Math.PI * (f.state === 'ult' ? 3 : 2));
      const isBackflip = id === 'liguang' && f.state === 'skill2';
      if (isBackflip) {
        useGroundIK = false;
        bobY = -Math.sin(p * Math.PI) * 26;
        frontLegSwing = -0.52;
        frontLegKnee = 0.72;
        backLegSwing = 0.38;
        backLegKnee = 0.62;
      } else {
        crouch = 7;
        frontFootX = baseStride + 8;
        backFootX = -baseStride - 8;
      }
      torsoLean = isBackflip ? -0.20 : -0.06;
      torsoTwistX = 0.88;
      headTilt = 0.04;
      weaponAngle = -0.08;
      weaponExtend = 12 + Math.max(0, drawPulse) * 10;
      offArmAngle = -0.05;
    } else if (id === 'qijiguang' && f.state === 'skill1') {
      weaponMode = 'cannon';
      crouch = 10;
      frontFootX = baseStride + 9;
      backFootX = -baseStride - 8;
      torsoLean = -0.10;
      weaponAngle = 0.84;
      weaponExtend = -6;
      offArmAngle = -0.08;
      offArmShiftX = 10;
    } else if (id === 'qijiguang' && f.state === 'skill2') {
      if (p < 0.28) {
        const b = combatBeats(p / 0.28, 0.24, 0.56, 0.80);
        weaponMode = 'back';
        punchHand = 'right';
        punchExtend = b.whip;
        crouch = 11;
        pelvisShiftX = 9 * b.strike;
        frontShShiftX = 12 * b.whip;
        frontFootX = baseStride + 13 * b.strike;
        heelLiftBack = 0.40 * b.strike;
        torsoLean = 0.38 * b.strike;
        weaponAngle = -0.05;
        weaponExtend = 26 * b.whip;
        offArmAngle = 0.78;
        smearType = 'punch';
        smearPower = b.smear;
      } else if (p < 0.54) {
        const b = combatBeats((p - 0.28) / 0.26, 0.22, 0.54, 0.78);
        weaponMode = 'back';
        frontFootIK = false;
        backFootX = -6;
        pelvisShiftX = 8 * b.strike;
        torsoLean = -0.32 * b.strike;
        frontLegSwing = -1.22 * b.wind * (1 - b.strike) - 1.60 * b.strike;
        frontLegKnee = 1.48 * b.wind * (1 - b.whip) + 0.05 * b.whip;
        kickBootPitch = 0.36 * b.whip;
        frontLegInFront = true;
        kickGlowColor = '#4A89C4';
        weaponAngle = 1.35;
        offArmAngle = 1.45;
        smearType = 'pushKick';
        smearPower = b.smear;
      } else {
        const b = combatBeats((p - 0.54) / 0.46, 0.22, 0.54, 0.78);
        crouch = 10 * b.strike;
        pelvisShiftX = 10 * b.strike;
        frontShShiftX = 10 * b.whip;
        frontFootX = baseStride + 15 * b.strike;
        heelLiftBack = 0.42 * b.strike;
        torsoLean = 0.40 * b.strike;
        weaponAngle = -1.92 * b.wind + 3.05 * b.whip;
        weaponExtend = 38 * b.whip * (1 - 0.35 * b.rec);
        smearType = 'slashArc';
        smearPower = b.smear;
      }
    } else if (id === 'mulan' && f.state === 'skill1') {
      if (p < 0.52) {
        crouch = 13;
        pelvisShiftX = 9;
        frontFootX = baseStride + 14;
        backFootX = -baseStride - 11;
        heelLiftBack = 0.44;
        torsoLean = 0.48;
        weaponAngle = 2.40;
        offArmAngle = 2.45;
      } else {
        const b = combatBeats((p - 0.52) / 0.48, 0.22, 0.54, 0.78);
        weaponMode = 'back';
        frontFootIK = false;
        backFootX = -4;
        pelvisShiftX = 7 * b.strike;
        torsoLean = -0.44 * b.strike;
        headTilt = 0.18 * b.strike;
        frontLegSwing = -0.65 * b.wind * (1 - b.strike) - 1.94 * b.strike;
        frontLegKnee = 1.38 * b.wind * (1 - b.whip) + 0.05 * b.whip;
        kickBootPitch = -0.24 * b.whip;
        frontLegInFront = true;
        kickGlowColor = '#E34E45';
        weaponAngle = 1.35;
        offArmAngle = 2.05;
        smearType = 'kickArc';
        smearPower = b.smear;
      }
    } else if (id === 'mulan' && f.state === 'skill2') {
      if (p < 0.52) {
        weaponMode = 'back';
        useGroundIK = false;
        const kp = p / 0.52;
        bobY = -Math.sin(kp * Math.PI) * 24;
        torsoLean = -0.36;
        torsoTwistX = 0.74 + 0.26 * Math.cos(kp * Math.PI * 4);
        frontLegSwing = -1.86;
        frontLegKnee = 0.18 + 0.36 * Math.abs(Math.sin(kp * Math.PI * 4));
        backLegSwing = 0.52;
        backLegKnee = 0.96;
        frontLegInFront = true;
        kickGlowColor = '#E34E45';
        weaponAngle = 1.35;
        offArmAngle = 2.15;
      } else {
        const b = combatBeats((p - 0.52) / 0.48, 0.20, 0.54, 0.78);
        crouch = 14 * b.strike;
        frontFootX = baseStride + 14 * b.strike;
        heelLiftBack = 0.38 * b.strike;
        torsoLean = 0.48 * b.strike;
        weaponAngle = -1.62 + 2.75 * b.whip;
        weaponExtend = 34 * b.whip;
        smearType = 'slashArc';
        smearPower = b.smear;
      }
    } else if (id === 'yuefei' && f.state === 'skill1') {
      if (p < 0.36) {
        crouch = 12;
        pelvisShiftX = -5;
        frontFootX = baseStride + 8;
        backFootX = -baseStride - 10;
        torsoLean = 0.42;
        weaponAngle = 2.62;
        weaponExtend = -10;
      } else {
        const b = combatBeats((p - 0.36) / 0.64, 0.18, 0.50, 0.74);
        crouch = 9;
        pelvisShiftX = 12 * b.strike;
        frontShShiftX = 11 * b.whip;
        frontFootX = baseStride + 18 * b.strike;
        heelLiftBack = 0.46 * b.strike;
        torsoLean = 0.42 * b.strike;
        weaponAngle = -0.02;
        weaponExtend = 62 * b.whip * (1 - 0.35 * b.rec);
        smearType = 'thrust';
        smearPower = b.smear;
      }
    } else if (id === 'yuefei' && f.state === 'skill2') {
      if (p < 0.24) {
        const b = combatBeats(p / 0.24, 0.24, 0.56, 0.80);
        weaponMode = 'back';
        punchHand = 'right';
        punchExtend = b.whip;
        crouch = 11;
        pelvisShiftX = 9 * b.strike;
        frontShShiftX = 12 * b.whip;
        frontFootX = baseStride + 13 * b.strike;
        heelLiftBack = 0.40 * b.strike;
        torsoLean = 0.40 * b.strike;
        weaponAngle = -0.04;
        weaponExtend = 26 * b.whip;
        offArmAngle = 0.78;
        smearType = 'punch';
        smearPower = b.smear;
      } else if (p < 0.44) {
        const b = combatBeats((p - 0.24) / 0.20, 0.20, 0.56, 0.82);
        weaponMode = 'back';
        useGroundIK = false;
        bobY = -Math.sin(((p - 0.24) / 0.20) * Math.PI) * 22;
        torsoLean = 0.26 * b.strike;
        frontLegSwing = -1.56 * b.strike;
        frontLegKnee = 1.64 * b.strike;
        backLegSwing = 0.54 * b.strike;
        backLegKnee = 0.86 * b.strike;
        frontLegInFront = true;
        kickGlowColor = '#D93B33';
        weaponAngle = 1.35;
      } else {
        const sp = (p - 0.44) / 0.56;
        crouch = 9;
        pelvisShiftX = 10;
        frontFootX = baseStride + 15;
        heelLiftBack = 0.42;
        torsoLean = 0.36;
        weaponAngle = -0.08 + Math.sin(sp * Math.PI * 6) * 0.20;
        weaponExtend = 28 + Math.abs(Math.sin(sp * Math.PI * 6)) * 34;
        smearType = 'thrust';
        smearPower = Math.abs(Math.cos(sp * Math.PI * 6)) * 0.75;
      }
    } else if (id === 'qinqiong' && f.state === 'skill1') {
      if (p < 0.24) {
        const wp = p / 0.24;
        crouch = 6 * wp;
        pelvisShiftX = -4 * wp;
        torsoLean = -0.22 * wp;
        weaponAngle = -2.22;
        weaponExtend = -8;
      } else {
        if (p < 0.86) weaponMode = 'thrown';
        crouch = 9;
        pelvisShiftX = 10;
        frontShShiftX = 10;
        frontFootX = baseStride + 14;
        heelLiftBack = 0.38;
        torsoLean = 0.36;
        weaponAngle = -0.06;
        weaponExtend = 24;
      }
    } else if (id === 'baiqi' && f.state === 'skill2') {
      const slam = p < 0.30 ? 0 : Math.pow(Math.min(1, (p - 0.30) / 0.16), 2.0);
      crouch = 20 * slam;
      frontFootX = baseStride + 12 * slam;
      heelLiftBack = 0.36 * slam;
      torsoLean = -0.22 * (1 - slam) + 0.52 * slam;
      weaponAngle = -1.57 * (1 - slam) + 1.57 * slam;
      weaponExtend = 10;
    } else if ((id === 'lvbu' || id === 'changyuchun' || id === 'muguiying') && f.state === 'skill2' && p >= 0.34 && p < 0.58) {
      const b = combatBeats((p - 0.34) / 0.24, 0.20, 0.54, 0.80);
      frontFootIK = false;
      backFootX = -5;
      pelvisShiftX = 8 * b.strike;
      torsoLean = -0.38 * b.strike;
      frontLegSwing = (id === 'changyuchun' ? -1.60 : -1.88) * b.strike;
      frontLegKnee = 1.38 * (1 - b.whip) + 0.05 * b.whip;
      kickBootPitch = id === 'changyuchun' ? 0.34 * b.whip : -0.22 * b.whip;
      frontLegInFront = true;
      kickGlowColor = pal.glow || '#FFE484';
      weaponAngle = -2.32;
      weaponExtend = -16;
      offArmAngle = 1.65;
      smearType = id === 'changyuchun' ? 'pushKick' : 'kickArc';
      smearPower = b.smear;
    } else if (id === 'licunxiao' && f.state === 'skill2' && p < 0.40) {
      const b = combatBeats(p / 0.40, 0.20, 0.56, 0.82);
      useGroundIK = false;
      bobY = -Math.sin((p / 0.40) * Math.PI) * 22;
      torsoLean = 0.28 * b.strike;
      frontLegSwing = -1.54 * b.strike;
      frontLegKnee = 1.64 * b.strike;
      backLegSwing = 0.54 * b.strike;
      backLegKnee = 0.84 * b.strike;
      frontLegInFront = true;
      kickGlowColor = '#7CE8FF';
      weaponAngle = -2.28;
      weaponExtend = -14;
    } else if (id === 'yangzaixing' && f.state === 'skill2' && p >= 0.22 && p < 0.44) {
      const b = combatBeats((p - 0.22) / 0.22, 0.20, 0.56, 0.82);
      useGroundIK = false;
      bobY = -Math.sin(((p - 0.22) / 0.22) * Math.PI) * 21;
      torsoLean = 0.28 * b.strike;
      frontLegSwing = -1.52 * b.strike;
      frontLegKnee = 1.62 * b.strike;
      backLegSwing = 0.52 * b.strike;
      backLegKnee = 0.82 * b.strike;
      frontLegInFront = true;
      kickGlowColor = '#FF5238';
      weaponAngle = -2.28;
      weaponExtend = -14;
    } else if ((id === 'huoqubing' || id === 'lvbu' || id === 'yangzaixing') && f.state === 'skill1') {
      crouch = 11;
      pelvisShiftX = 10;
      frontShShiftX = 9;
      frontFootX = baseStride + 16;
      backFootX = -baseStride - 11;
      heelLiftBack = 0.45;
      torsoLean = 0.44;
      weaponAngle = -0.04;
      weaponExtend = 42 + Math.sin(p * Math.PI * 3) * 18;
      offArmAngle = 1.85;
      smearType = 'thrust';
      smearPower = 0.72;
    } else {
      crouch = 9;
      pelvisShiftX = 7;
      frontFootX = baseStride + 12;
      backFootX = -baseStride - 8;
      heelLiftBack = 0.34;
      torsoLean = 0.30;
      torsoTwistX = 0.88 + Math.sin(p * Math.PI * 3) * 0.14;
      headTilt = -0.10 + Math.sin(p * Math.PI * 2) * 0.12;
      weaponAngle = -1.85 + Math.sin(p * Math.PI * 3.5) * 1.55;
      weaponExtend = f.id === 'yuefei' ? 52 : 34;
      offArmAngle = 2.15 + Math.cos(p * Math.PI * 3.5) * 0.95;
      if (f.state === 'ult') bobY = -Math.sin(p * Math.PI) * 8;
    }
  } else if (f.state === 'entrancePose') {
    const ep = Math.min(1, (f.stateTime || 0) / 0.85);
    const snap = 1 - Math.pow(1 - ep, 3);
    frontFootX = baseStride + 4 * snap;
    backFootX = -baseStride - 3 * snap;
    if (id === 'xinqiji') {
      if (ep < 0.56) {
        const dp = ep / 0.56;
        holdProp = 'gourd';
        torsoLean = -0.14 * Math.sin(dp * Math.PI);
        headTilt = -0.26 * Math.sin(dp * Math.PI);
        offArmAngle = -1.45 - 0.16 * Math.sin(dp * Math.PI);
        weaponAngle = 0.58;
        weaponExtend = 6;
      } else {
        const sp = (ep - 0.56) / 0.44;
        torsoLean = 0.08 * sp;
        weaponAngle = 0.58 - 1.52 * sp;
        weaponExtend = 22 * sp;
        offArmAngle = -1.0 + 2.2 * sp;
      }
    } else if (id === 'zhaokuangyin') {
      weaponMode = 'back';
      crouch = 9 * snap;
      torsoLean = 0.08 * snap;
      punchHand = 'right';
      weaponExtend = 20 * snap;
      offArmAngle = -0.42 - 0.32 * snap;
      frontFootX = baseStride + 8 * snap;
    } else if (id === 'guanyu') {
      torsoLean = -0.04 * snap;
      weaponAngle = 0.45 - 1.44 * snap;
      weaponExtend = 18 * snap;
      offArmAngle = 0.82 + 0.08 * Math.sin(time * 3);
    } else if (id === 'qinqiong') {
      crouch = 7 * Math.sin(ep * Math.PI);
      torsoLean = 0.08 * snap;
      weaponAngle = -1.32 + 0.90 * snap;
      offArmAngle = 1.45 - 0.95 * snap;
      weaponExtend = 20 * snap;
    } else if (id === 'liguang' || id === 'xuerengui') {
      weaponMode = 'bow';
      torsoLean = -0.06 * snap;
      torsoTwistX = 0.88;
      weaponAngle = -0.12;
      weaponExtend = 22 * snap;
      offArmAngle = -0.10;
      frontFootX = baseStride + 9 * snap;
    } else if (id === 'hanxin') {
      holdProp = 'flag';
      torsoLean = -0.05 * snap;
      offArmAngle = -1.28 + 0.16 * snap;
      weaponAngle = -0.78 * snap;
      weaponExtend = 16 * snap;
    } else if (id === 'mulan' || id === 'muguiying') {
      torsoLean = 0.08 * snap;
      crouch = 10 * Math.sin(ep * Math.PI);
      weaponAngle = -1.75 + 1.18 * snap;
      weaponSpin = (1 - snap) * Math.PI * 2;
      weaponExtend = 18 * snap;
      offArmAngle = 1.95 - 0.75 * snap;
    } else if (id === 'xiangyu' || id === 'lvbu' || id === 'licunxiao') {
      crouch = 10 * Math.sin(ep * Math.PI);
      torsoLean = -0.08 * snap;
      weaponAngle = -1.68 + 0.52 * snap;
      weaponExtend = 22 * snap;
      offArmAngle = 2.15 - 0.45 * snap;
    } else if (id === 'baiqi' || id === 'qijiguang') {
      crouch = 12 * snap;
      torsoLean = 0.14 * snap;
      weaponAngle = 0.76 - 0.22 * snap;
      weaponExtend = 10 * snap;
      offArmAngle = 0.92;
    } else {
      crouch = 9 * snap;
      torsoLean = 0.10 * snap;
      weaponAngle = -1.12 + 0.82 * snap;
      weaponExtend = 26 * snap;
      offArmAngle = 1.35 - 0.45 * snap;
      frontFootX = baseStride + 8 * snap;
    }
  } else if (f.state === 'victory') {
    // 18 名将沉稳威武胜利姿态（稳健开步接地，副手向头肩后上方开阔空域豪迈舒展成 V 字剪影，零遮脸零挡手、拇指恒朝头顶内侧！）
    const vRise = Math.min(1, (f.stateTime || 0) / 0.55);
    const vEase = 1 - Math.pow(1 - vRise, 2.6);
    frontFootX = baseStride + 4;
    backFootX = -baseStride - 3;
    if (id === 'xiangyu' || id === 'lvbu') {
      torsoLean = -0.08 * vEase;
      crouch = 3;
      bobY = Math.sin(time * 3.2) * 2.2;
      weaponAngle = -1.26 + Math.sin(time * 3.6) * 0.05;
      weaponExtend = 18;
      // 猛将振臂握拳高呼：左臂沿左外侧圆弧自然高扬至头肩后上方开阔区，与右手战戟呈对称 V 字英雄剪影
      offArmAngle = 2.08 + (2.06 + Math.sin(time * 3.5) * 0.05) * vEase;
    } else if (id === 'guanyu') {
      torsoLean = -0.03 * vEase;
      bobY = Math.sin(time * 2.4) * 1.8;
      weaponAngle = -1.08 + Math.sin(time * 2.2) * 0.03;
      weaponExtend = 8;
      // 关公胜阵：右手横提青龙刀，左手从容轻抚美髯
      offArmAngle = 0.84 + Math.sin(time * 2.2) * 0.05;
    } else if (id === 'xinqiji' || id === 'hanxin') {
      torsoLean = -0.04 * vEase;
      bobY = Math.sin(time * 2.4) * 1.8;
      weaponAngle = -1.10 + Math.sin(time * 2.2) * 0.03;
      weaponExtend = 10;
      // 儒帅指点江山：左臂沿外弧优雅上扬亮掌，完整避开帽冠遮挡，大拇指恒朝头顶内侧、四指依次向外舒展
      offArmAngle = 2.12 + (2.02 + Math.sin(time * 2.5) * 0.05) * vEase;
    } else if (id === 'mulan' || id === 'muguiying') {
      torsoLean = 0.04 * vEase;
      crouch = 4;
      frontFootX = baseStride + 7;
      heelLiftBack = 0.18;
      bobY = Math.sin(time * 4.4) * 2.4;
      weaponAngle = -0.82 + Math.sin(time * 4.8) * 0.08;
      weaponExtend = 14;
      offArmAngle = 2.08 + (2.04 + Math.sin(time * 4.4) * 0.06) * vEase;
    } else if (id === 'baiqi' || id === 'qijiguang') {
      torsoLean = 0.02;
      crouch = 3;
      weaponAngle = 0.72;
      weaponExtend = 4;
      offArmAngle = 0.92; // 冷峻按腰/抱拳收势
    } else {
      torsoLean = -0.06 * vEase;
      crouch = 3;
      bobY = Math.sin(time * 3.6) * 2.2;
      weaponAngle = -1.20 + Math.sin(time * 3.4) * 0.05;
      weaponExtend = 16;
      offArmAngle = 2.08 + (2.06 + Math.sin(time * 3.4) * 0.05) * vEase;
    }
  } else if (f.state === 'defeat') {
    if (id === 'xiangyu' || id === 'guanyu' || id === 'yuefei' || id === 'qinqiong') {
      crouch = 24;
      frontFootX = baseStride + 8;
      backFootX = -baseStride - 7;
      heelLiftBack = 0.36;
      torsoLean = 0.24;
      weaponAngle = 1.15;
    } else if (id === 'mulan' || id === 'muguiying' || id === 'huoqubing' || id === 'xinqiji') {
      crouch = 16;
      frontFootX = baseStride + 5;
      torsoLean = 0.28;
      weaponAngle = 0.78;
    } else {
      crouch = 26;
      frontFootX = baseStride + 7;
      backFootX = -baseStride - 6;
      heelLiftBack = 0.32;
      torsoLean = 0.38;
      weaponAngle = 1.28;
    }
  }

  // 跨状态连续姿态阻尼平滑器（Continuous Pose Blending：消除状态瞬切木偶跳帧，同时保证爆发打击零迟滞）
  if (!isGhost && f && typeof time === 'number' && Number.isFinite(time)) {
    const pc = f._poseCache || (f._poseCache = { ready: false });
    const dtRender = pc.ready ? (time - pc.lastTime) : 0;
    const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    if (!pc.ready || pc.heroId !== id || dtRender <= 0 || dtRender > 0.14 || f.state === 'knockdown' || pc.lastState === 'knockdown') {
      pc.ready = true;
      pc.heroId = id;
      pc.lastTime = time;
      pc.lastState = f.state;
      pc.blendTimer = 0;
      pc.crouch = crouch;
      pc.bobY = bobY;
      pc.torsoLean = torsoLean;
      pc.pelvisShiftX = pelvisShiftX;
      pc.headTilt = headTilt;
      pc.weaponAngle = weaponAngle;
      pc.frontFootX = frontFootX;
      pc.backFootX = backFootX;
    } else {
      if (pc.lastState !== f.state) {
        pc.blendTimer = 0.085;
        pc.lastState = f.state;
      }
      if (pc.blendTimer > 0) {
        pc.blendTimer = Math.max(0, pc.blendTimer - dtRender);
        const isFastCombat = f.state === 'attack' || f.state === 'heavy' || f.state === 'counter' || f.state === 'dash';
        const rate = isFastCombat ? 44 : 22;
        const k = Math.min(1, 1 - Math.exp(-dtRender * rate));
        crouch = pc.crouch + (crouch - pc.crouch) * k;
        bobY = pc.bobY + (bobY - pc.bobY) * k;
        torsoLean = lerpA(pc.torsoLean, torsoLean, k);
        pelvisShiftX = pc.pelvisShiftX + (pelvisShiftX - pc.pelvisShiftX) * k;
        headTilt = lerpA(pc.headTilt, headTilt, k);
        weaponAngle = lerpA(pc.weaponAngle, weaponAngle, k);
        frontFootX = pc.frontFootX + (frontFootX - pc.frontFootX) * k;
        backFootX = pc.backFootX + (backFootX - pc.backFootX) * k;
      }
      pc.lastTime = time;
      pc.crouch = crouch;
      pc.bobY = bobY;
      pc.torsoLean = torsoLean;
      pc.pelvisShiftX = pelvisShiftX;
      pc.headTilt = headTilt;
      pc.weaponAngle = weaponAngle;
      pc.frontFootX = frontFootX;
      pc.backFootX = backFootX;
    }
  }

  const ink = isGhost ? pal.glow : pal.ink;
  const rawSway = Number.isFinite(f.sway) ? f.sway : (Number.isFinite(f.capeSway) ? f.capeSway : 0);
  const sway = rawSway * 18;

  // 骨骼骨盆基准点（等比缩放下 baseHipY = -53 匹配 6.5 头身修长比例）
  const hipX = pelvisShiftX;
  const hipY = -53 + crouch + bobY * 0.35;
  const L_THIGH = 27.5;
  const L_SHIN = 25.5;
  const BOOT_SOLE_H = 5.2;

  // 2-Bone 解析腿部接地 IK 求解器（膝盖恒朝 +x 自然屈伸，锁死地面 y=0 零滑步零悬空）
  const solveLegGroundIK = (hx, hy, footX, footLiftY) => {
    const targetAnkleY = -BOOT_SOLE_H + footLiftY;
    const dx = footX - hx;
    const dy = targetAnkleY - hy;
    const dist = Math.max(8, Math.min(L_THIGH + L_SHIN - 0.25, Math.hypot(dx, dy)));
    const baseA = Math.atan2(dy, dx);
    const cosA = Math.max(-1, Math.min(1, (L_THIGH * L_THIGH + dist * dist - L_SHIN * L_SHIN) / (2 * L_THIGH * dist)));
    const cosC = Math.max(-1, Math.min(1, (L_THIGH * L_THIGH + L_SHIN * L_SHIN - dist * dist) / (2 * L_THIGH * L_SHIN)));
    const thighPolar = baseA - Math.acos(cosA);
    const swing = thighPolar - Math.PI * 0.5;
    const knee = Math.PI - Math.acos(cosC);
    return { swing, knee };
  };

  let bLeg = backLegSwing !== null ? backLegSwing : -legSwing;
  let bKnee = backLegKnee;
  let bBootRot = null;
  if (useGroundIK && backFootIK) {
    const ikB = solveLegGroundIK(hipX - 6, hipY, backFootX, backFootLiftY);
    bLeg = ikB.swing;
    bKnee = ikB.knee;
    bBootRot = -(bLeg + bKnee) + heelLiftBack;
  }

  let fLeg = frontLegSwing !== null ? frontLegSwing : legSwing;
  let fKnee = frontLegKnee;
  let fBootRot = kickBootPitch || null;
  if (useGroundIK && frontFootIK) {
    const ikF = solveLegGroundIK(hipX + 6, hipY, frontFootX, frontFootLiftY);
    fLeg = ikF.swing;
    fKnee = ikF.knee;
    fBootRot = -(fLeg + fKnee) + heelLiftFront;
  }

  // 1. Flowing back cape / cloak / sash behind character
  if (!isGhost) {
    drawBackCape(ctx, id, pal, crouch, bobY, sway, time);
    // 当出拳/空手飞踢/薛仁贵拉弓时，将主兵器真实斜背于身后（不再绘制悬浮假副刀/假副锏，双持副武器已真实绑定至副手腕！）
    if (weaponMode === 'back' || (id === 'xuerengui' && weaponMode === 'bow')) {
      ctx.save();
      ctx.translate(hipX - 2, hipY - 26);
      ctx.rotate(-2.18 + torsoLean * 0.55);
      ctx.scale(0.64, 0.64);
      ctx.translate(-32, 0);
      drawWeapon(ctx, id, pal, 0, time, sway * 0.3, f.data.weaponSkin);
      ctx.restore();
    }
  }

  // 2. Back leg & front leg (踢腿/正蹬/飞膝时，前腿推迟至躯干与战裙最前层绘制，绝不被裙摆遮挡！)
  const legW = isHeavy ? 14.2 : 11.6;
  drawLeg(ctx, hipX - 6, hipY, bLeg, pal.secondary, ink, legW, bKnee, null, bBootRot, 0, null);
  if (!frontLegInFront) {
    drawLeg(ctx, hipX + 6, hipY, fLeg, pal.primary, ink, legW, fKnee, null, fBootRot, 0, null);
  }

  // 3. Torso group (with dynamic pelvic shift, torso lean & waist twist)
  ctx.save();
  ctx.translate(hipX, hipY);
  ctx.rotate(torsoLean);
  if (torsoTwistX !== 1) ctx.scale(torsoTwistX, 1);

  // 解剖级真人手部与三明治握持系统（借鉴 MengTo/Skills：窄手腕无缝入掌 + 联合指群带 + 原生无断根拇指 + 显式左右手极性与 Thumb-Proof 校验）
  const skinBase = pal.skin || '#DDA982';
  const skinShade = _mixHex(skinBase, '#5A301C', 0.36);
  const skinLight = _mixHex(skinBase, '#FFF2E2', 0.38);
  const skinOutline = 'rgba(68, 38, 22, 0.80)';
  const handProof = !!globalThis.__HAND_PROOF__;

  // 全圆周人体解剖拇指极性求解：确保手臂在待机下垂、前伸出拳、上挑、高举过顶欢呼(victory)等任意象限绝不反手！
  const getAnatomicalThumbSide = (ang) => {
    const a = Math.atan2(Math.sin(ang), Math.cos(ang));
    // 当手臂向头顶后上方高举（a < -1.58 或 a > 2.86）时，解剖桡侧（大拇指与食指）朝向头顶/面朝内侧（局部 +y，即 +1）
    return (a < -1.58 || a > 2.86) ? 1 : -1;
  };

  const makeSkinGrad = (x0 = 3, y0 = -2, r1 = 13) => {
    if (isGhost) return skinBase;
    const hg = ctx.createRadialGradient(x0, y0, 1, x0 + 1, y0 + 2, r1);
    hg.addColorStop(0, skinLight);
    hg.addColorStop(0.58, skinBase);
    hg.addColorStop(1, skinShade);
    return hg;
  };

  const drawAnatomicalHand = (hx, hy, wristAng, pose, opts = {}) => {
    const armRole = opts.armRole || 'near';
    const thumbSide = opts.thumbSide || getAnatomicalThumbSide(wristAng);
    const view = opts.view || (armRole === 'far' ? 'palm' : 'back');
    const withThrowKnife = !!opts.withThrowKnife;

    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(wristAng);
    // 标准局部空间：+x 为指尖延伸方向，-y 为大拇指（桡侧），+y 为小指（尺侧）；通过 scale(1, -thumbSide) 精确实现左右手任意角度解剖翻转
    if (thumbSide === 1) ctx.scale(1, -1);

    ctx.fillStyle = makeSkinGrad(4, -1.8, 14);
    ctx.strokeStyle = isGhost ? ink : skinOutline;
    ctx.lineWidth = 1.05;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (pose === 'fist') {
      // 实战紧握重拳：窄手腕自然入掌 -> 棱角分明的四指梯形拳峰面 -> 阶梯指节短刻痕 -> 桡侧横压大拇指（无断根线）
      ctx.beginPath();
      ctx.moveTo(-4.2, -2.3);
      ctx.quadraticCurveTo(-1.0, -3.4, 2.4, -4.5);
      ctx.lineTo(7.8, -4.2);
      // 食指与中指主发力拳峰微凸，向小指斜收
      ctx.quadraticCurveTo(10.2, -3.2, 10.0, -0.8);
      ctx.quadraticCurveTo(9.8, 1.8, 8.6, 3.8);
      ctx.quadraticCurveTo(5.2, 4.7, 1.2, 4.0);
      ctx.quadraticCurveTo(-1.6, 3.0, -4.2, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 拳面立体受光与卷曲指节刻痕
      if (!isGhost) {
        ctx.fillStyle = 'rgba(255, 245, 230, 0.30)';
        ctx.beginPath();
        ctx.ellipse(4.2, -1.6, 3.2, 1.5, -0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(76, 42, 24, 0.52)';
      ctx.lineWidth = 0.88;
      ctx.beginPath();
      if (view === 'palm') {
        // 勾拳/内扣拳视角：可见四指紧卷入掌的阶梯指缝
        ctx.moveTo(4.2, -3.5); ctx.lineTo(8.8, -3.2);
        ctx.moveTo(4.4, -1.2); ctx.lineTo(9.4, -0.9);
        ctx.moveTo(4.2, 1.2);  ctx.lineTo(9.0, 1.4);
      } else {
        // 拳背视角：拳峰指节短促折痕
        ctx.moveTo(6.4, -2.2); ctx.lineTo(9.2, -1.9);
        ctx.moveTo(6.2, 0.2);  ctx.lineTo(9.0, 0.5);
        ctx.moveTo(5.8, 2.3);  ctx.lineTo(8.2, 2.5);
      }
      ctx.stroke();

      // 原生生长斜扣大拇指（先填色覆盖掌根，再仅描外缘与指尖，根部绝不封死横线！）
      ctx.fillStyle = makeSkinGrad(3, -3, 9);
      ctx.beginPath();
      ctx.moveTo(-1.0, -2.8);
      ctx.quadraticCurveTo(2.4, -5.6, 6.4, -4.4);
      ctx.quadraticCurveTo(7.8, -3.2, 6.6, -1.6);
      ctx.quadraticCurveTo(4.0, -1.2, 1.4, -1.8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isGhost ? ink : skinOutline;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(0.2, -3.4);
      ctx.quadraticCurveTo(2.8, -5.5, 6.4, -4.4);
      ctx.quadraticCurveTo(7.8, -3.2, 6.4, -1.6);
      ctx.quadraticCurveTo(4.2, -1.3, 1.8, -1.8);
      ctx.stroke();

      if (handProof) {
        ctx.fillStyle = '#FF1E38';
        ctx.beginPath(); ctx.arc(4.8, -3.4, 1.9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1E78FF';
        ctx.beginPath(); ctx.arc(8.6, -2.8, 1.7, 0, Math.PI * 2); ctx.fill();
      }
    } else if (pose === 'blade') {
      // 武术剑指诀：窄腕入掌 -> 食中二指并拢修长挺出 -> 无名指小指自然屈收 -> 拇指斜压锁指节
      ctx.beginPath();
      ctx.moveTo(-4.2, -2.3);
      ctx.quadraticCurveTo(-0.8, -3.4, 2.8, -4.0);
      ctx.lineTo(13.8, -3.1);
      ctx.quadraticCurveTo(15.4, -2.2, 14.8, -0.7);
      ctx.lineTo(14.2, 0.7);
      ctx.lineTo(7.8, 1.2);
      ctx.quadraticCurveTo(8.4, 3.8, 5.2, 4.3);
      ctx.quadraticCurveTo(1.6, 4.3, -1.4, 3.0);
      ctx.lineTo(-4.2, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 食中二指修长内收分界细线 + 屈扣无名指折线
      ctx.strokeStyle = 'rgba(76, 42, 24, 0.48)';
      ctx.lineWidth = 0.82;
      ctx.beginPath();
      ctx.moveTo(6.2, -1.1); ctx.lineTo(13.8, -1.0);
      ctx.moveTo(4.0, 2.2);  ctx.quadraticCurveTo(6.2, 2.6, 7.4, 1.8);
      ctx.stroke();

      // 拇指轻扣无名指节
      ctx.fillStyle = makeSkinGrad(3, -1, 8);
      ctx.beginPath();
      ctx.moveTo(-0.6, -2.2);
      ctx.quadraticCurveTo(2.8, -3.4, 6.2, -1.2);
      ctx.quadraticCurveTo(6.8, 0.4, 5.0, 1.0);
      ctx.quadraticCurveTo(2.4, 0.6, 0.2, -0.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isGhost ? ink : skinOutline;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0.4, -2.5);
      ctx.quadraticCurveTo(3.2, -3.2, 6.2, -1.2);
      ctx.quadraticCurveTo(6.8, 0.4, 4.8, 0.9);
      ctx.stroke();

      if (withThrowKnife) {
        ctx.fillStyle = '#E8F6FF';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(9.5, -1.6);
        ctx.lineTo(25.5, -4.2);
        ctx.lineTo(14.5, 1.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      if (handProof) {
        ctx.fillStyle = '#FF1E38';
        ctx.beginPath(); ctx.arc(4.6, -0.4, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1E78FF';
        ctx.beginPath(); ctx.arc(12.2, -2.2, 1.7, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // 自然舒展掌 ('open') 与 武术蓄劲微曲掌 ('relaxed')：
      // 严禁 4 个独立黑框香肠椭圆！采用「窄腕 -> 掌丘 -> 错落四指群联合单轮廓 + 3 道锥形内收指缝线 + 原生无断根拇指」
      const curl = pose === 'relaxed' ? 1.15 : 0;
      ctx.beginPath();
      ctx.moveTo(-4.4, -2.3);
      // 大鱼际与虎口基线
      ctx.quadraticCurveTo(-1.2, -3.2, 2.2, -3.8);
      // 食指外缘至食指尖
      ctx.lineTo(7.4, -3.9);
      ctx.quadraticCurveTo(10.8, -4.1 + curl * 0.3, 12.8 - curl * 0.6, -3.1 + curl * 0.7);
      ctx.quadraticCurveTo(13.4 - curl * 0.6, -2.2 + curl * 0.7, 11.4 - curl * 0.4, -1.7 + curl * 0.5);
      // 中指尖（四指最高峰）
      ctx.lineTo(13.6 - curl * 0.7, -1.2 + curl * 0.8);
      ctx.quadraticCurveTo(14.5 - curl * 0.7, -0.2 + curl * 0.8, 13.4 - curl * 0.6, 0.5 + curl * 0.7);
      ctx.lineTo(11.4 - curl * 0.4, 0.7 + curl * 0.5);
      // 无名指尖
      ctx.lineTo(12.6 - curl * 0.6, 1.3 + curl * 0.8);
      ctx.quadraticCurveTo(13.3 - curl * 0.6, 2.2 + curl * 0.8, 12.0 - curl * 0.5, 2.8 + curl * 0.7);
      ctx.lineTo(10.2 - curl * 0.3, 2.8 + curl * 0.5);
      // 小指尖与小鱼际外弧平滑收归手腕
      ctx.lineTo(10.8 - curl * 0.5, 3.4 + curl * 0.8);
      ctx.quadraticCurveTo(11.2 - curl * 0.5, 4.3 + curl * 0.7, 9.6 - curl * 0.4, 4.6 + curl * 0.5);
      ctx.quadraticCurveTo(5.6, 4.8, 1.4, 4.1);
      ctx.quadraticCurveTo(-1.6, 3.1, -4.4, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 原生生长大拇指（填充融入大鱼际，仅描拇指两侧与指端，掌根零接缝！）
      ctx.fillStyle = makeSkinGrad(3.5, -4.2, 9);
      ctx.beginPath();
      ctx.moveTo(-0.4, -2.5);
      ctx.quadraticCurveTo(1.8, -5.6, 5.4, -7.2);
      ctx.quadraticCurveTo(7.2, -7.4, 7.2, -5.8);
      ctx.quadraticCurveTo(6.4, -4.2, 4.4, -3.3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isGhost ? ink : skinOutline;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(0.2, -3.3);
      ctx.quadraticCurveTo(2.2, -5.8, 5.4, -7.2);
      ctx.quadraticCurveTo(7.2, -7.4, 7.2, -5.8);
      ctx.quadraticCurveTo(6.4, -4.2, 4.6, -3.5);
      ctx.stroke();

      // 3 道内收渐细指缝线（从指谷向掌指关节延伸即止，绝不贯通切割手掌）
      ctx.strokeStyle = 'rgba(76, 42, 24, 0.48)';
      ctx.lineWidth = 0.82;
      ctx.beginPath();
      ctx.moveTo(11.2 - curl * 0.4, -1.7 + curl * 0.5); ctx.lineTo(7.2, -1.6 + curl * 0.2);
      ctx.moveTo(11.2 - curl * 0.4, 0.7 + curl * 0.5);  ctx.lineTo(7.1, 0.5 + curl * 0.2);
      ctx.moveTo(10.0 - curl * 0.3, 2.8 + curl * 0.5);  ctx.lineTo(6.7, 2.4 + curl * 0.2);
      ctx.stroke();

      // 区分掌心（鱼际生命线微弧）与手背（掌骨暖高光）
      if (!isGhost) {
        if (view === 'palm') {
          ctx.strokeStyle = 'rgba(92, 50, 28, 0.34)';
          ctx.lineWidth = 0.78;
          ctx.beginPath();
          ctx.moveTo(4.2, -3.0);
          ctx.quadraticCurveTo(2.4, -0.8, 1.2, 1.6);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255, 244, 228, 0.28)';
          ctx.beginPath();
          ctx.ellipse(3.6, -0.6, 3.2, 1.8, -0.08, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (handProof) {
        ctx.fillStyle = '#FF1E38';
        ctx.beginPath(); ctx.arc(5.8, -6.0, 1.9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1E78FF';
        ctx.beginPath(); ctx.arc(11.6 - curl * 0.5, -2.9 + curl * 0.6, 1.7, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  };

  // 三明治双层真握柄 · 第 1 层（底层）：顺沿前臂 foreAng 从袖口自然伸出的真实肤色手腕与掌托（0° 断腕、0 接缝！）
  const drawWeaponGripBehind = (wx, wy, foreAng) => {
    if (isGhost) return;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(foreAng);
    ctx.fillStyle = makeSkinGrad(1, 0, 10);
    ctx.strokeStyle = skinOutline;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(-4.6, -2.4);
    ctx.quadraticCurveTo(0.5, -3.8, 4.4, -3.0);
    ctx.quadraticCurveTo(6.2, 0, 4.4, 3.0);
    ctx.quadraticCurveTo(0.5, 3.8, -4.6, 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  // 三明治双层真握柄 · 第 3 层（顶层）：横跨包覆在兵器握柄正上方的四指卷曲指群带 + 虎口斜扣大拇指！
  // 正握 (reverseGrip=false) 时虎口大拇指+食指紧抵刃端 (+x)；反握 (reverseGrip=true) 时小指抵护手 (+x)、大拇指扣柄尾 (-x)
  const drawWeaponGripFront = (wx, wy, foreAng, weaponAng, armRole = 'near', reverseGrip = false) => {
    if (isGhost) return;
    // 计算前臂轴线与兵器轴线叉积，决定手指是从握柄哪一侧卷曲环抱过来，确保与底层手腕在同一侧闭合
    const cross = Math.cos(foreAng) * Math.sin(weaponAng) - Math.sin(foreAng) * Math.cos(weaponAng);
    const wrapY = cross >= 0 ? 1 : -1;
    const dirX = reverseGrip ? -1 : 1;

    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(weaponAng);
    if (dirX === -1) ctx.scale(-1, 1);
    if (wrapY === -1) ctx.scale(1, -1);

    // 此时局部 +x 恒朝虎口侧（正握为护手刃端），-x 恒朝小指侧（柄尾），手指从 -y 侧环抱横跨握柄至 +y 侧
    ctx.fillStyle = makeSkinGrad(0, 0, 11);
    ctx.strokeStyle = skinOutline;
    ctx.lineWidth = 1.0;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 横跨握柄的四指联合卷曲指群带（食指 -> 中指 -> 无名指 -> 小指 阶梯弧度，严实包住刀柄/枪杆！）
    ctx.beginPath();
    ctx.moveTo(4.4, -3.8);
    ctx.quadraticCurveTo(5.0, 0.2, 4.0, 4.2);
    ctx.quadraticCurveTo(2.0, 4.8, -1.6, 4.5);
    ctx.quadraticCurveTo(-4.8, 4.1, -5.6, 3.2);
    ctx.quadraticCurveTo(-6.2, -0.2, -5.2, -3.6);
    ctx.quadraticCurveTo(-0.5, -4.4, 4.4, -3.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 掌背/指背柔和受光高光
    ctx.fillStyle = 'rgba(255, 244, 228, 0.30)';
    ctx.beginPath();
    ctx.ellipse(-0.4, -1.0, 3.6, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3 道精致指缝刻痕（清晰划分食、中、无名、小四指横握在柄上，彻底告别一坨肉丸！）
    ctx.strokeStyle = 'rgba(76, 42, 24, 0.50)';
    ctx.lineWidth = 0.82;
    ctx.beginPath();
    ctx.moveTo(1.8, -2.6);  ctx.lineTo(1.5, 3.8);
    ctx.moveTo(-0.8, -2.6); ctx.lineTo(-1.1, 3.7);
    ctx.moveTo(-3.3, -2.4); ctx.lineTo(-3.5, 3.4);
    ctx.stroke();

    // 虎口侧斜跨锁扣在食中二指上的饱满大拇指
    ctx.fillStyle = makeSkinGrad(3.2, -1.5, 7);
    ctx.strokeStyle = skinOutline;
    ctx.lineWidth = 0.92;
    ctx.beginPath();
    ctx.moveTo(1.4, -3.8);
    ctx.quadraticCurveTo(5.6, -4.2, 6.2, -1.2);
    ctx.quadraticCurveTo(5.8, 1.2, 3.2, 1.4);
    ctx.quadraticCurveTo(1.6, 0.6, 1.8, -1.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (handProof) {
      ctx.fillStyle = '#FF1E38';
      ctx.beginPath(); ctx.arc(4.6, -1.0, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1E78FF';
      ctx.beginPath(); ctx.arc(3.0, 2.2, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };

  // 真人比例流畅单轮廓手臂（肩 -> 肘 -> 护腕袖口 -> 窄肤色手腕无缝衔接）
  const drawContinuousArm = (sx, sy, upperAng, elbowBend, upperLen, foreLen, baseW, sleeveCol, cuffCol, handPose, handOpts = {}, isFarSide = false) => {
    const ex = sx + Math.cos(upperAng) * upperLen;
    const ey = sy + Math.sin(upperAng) * upperLen;
    const foreAng = upperAng + elbowBend;
    const wx = ex + Math.cos(foreAng) * foreLen;
    const wy = ey + Math.sin(foreAng) * foreLen;

    const nx1 = -Math.sin(upperAng), ny1 = Math.cos(upperAng);
    const nx2 = -Math.sin(foreAng), ny2 = Math.cos(foreAng);
    const midAng = upperAng + elbowBend * 0.5;
    const nmx = -Math.sin(midAng), nmy = Math.cos(midAng);

    const rSh = baseW * 0.52;
    const rEl = baseW * 0.42;
    const rWr = baseW * 0.30;

    // 衣袖止于手腕前 1.6px，留出真实肤色手腕从袖口内自然伸出
    const slEndX = ex + Math.cos(foreAng) * (foreLen - 1.6);
    const slEndY = ey + Math.sin(foreAng) * (foreLen - 1.6);

    ctx.save();
    if (handPose !== 'none') {
      drawAnatomicalHand(wx, wy, foreAng, handPose, {
        armRole: isFarSide ? 'far' : 'near',
        ...handOpts,
      });
    }

    const armGrad = ctx.createLinearGradient(sx, sy, slEndX, slEndY);
    armGrad.addColorStop(0, sleeveCol);
    armGrad.addColorStop(0.68, sleeveCol);
    armGrad.addColorStop(1, isFarSide ? 'rgba(18, 12, 10, 0.56)' : _mixHex(sleeveCol, '#140E0A', 0.32));
    ctx.fillStyle = isGhost ? sleeveCol : armGrad;
    ctx.strokeStyle = isFarSide ? 'rgba(20, 14, 12, 0.74)' : ink;
    ctx.lineWidth = isFarSide ? 1.4 : 1.65;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + nx1 * rSh, sy + ny1 * rSh);
    ctx.quadraticCurveTo(ex + nmx * rEl * 1.10, ey + nmy * rEl * 1.10, slEndX + nx2 * rWr, slEndY + ny2 * rWr);
    ctx.quadraticCurveTo(slEndX + Math.cos(foreAng) * 1.6, slEndY + Math.sin(foreAng) * 1.6, slEndX - nx2 * rWr, slEndY - ny2 * rWr);
    ctx.quadraticCurveTo(ex - nmx * rEl * 0.92, ey - nmy * rEl * 0.92, sx - nx1 * rSh, sy - ny1 * rSh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 柔和肘弯立体衣褶细纹（Tapered fold sliver）
    if (!isGhost) {
      ctx.strokeStyle = 'rgba(18, 12, 8, 0.28)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(ex - nmx * (rEl * 0.56), ey - nmy * (rEl * 0.56));
      ctx.quadraticCurveTo(ex, ey, ex + nmx * (rEl * 0.20), ey + nmy * (rEl * 0.20));
      ctx.stroke();
    }

    // 立体束腕护手/织锦金边袖口
    const cx = ex + Math.cos(foreAng) * (foreLen * 0.80);
    const cy = ey + Math.sin(foreAng) * (foreLen * 0.80);
    ctx.strokeStyle = cuffCol;
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + nx2 * (rWr * 0.98), cy + ny2 * (rWr * 0.98));
    ctx.quadraticCurveTo(cx + Math.cos(foreAng) * 1.5, cy + Math.sin(foreAng) * 1.5, cx - nx2 * (rWr * 0.98), cy - ny2 * (rWr * 0.98));
    ctx.stroke();
    ctx.restore();
  };

  // 动态随动护肩甲 / 云肩衣袖（遮住肩臂旋转接缝，使手臂与胸甲真正浑然一体！）
  const drawShoulderPauldron = (sx, sy, upperAng) => {
    if (isGhost) return;
    ctx.save();
    ctx.translate(sx, sy);
    // 随上臂抬举角度自然联动微旋（真实肩胛/护肩随动规律）
    const pRot = Math.max(-0.75, Math.min(0.65, (upperAng - 0.5) * 0.42));
    ctx.rotate(pRot);
    const pCol = isHeavy ? (pal.secondary || pal.primary) : pal.primary;
    const pg = ctx.createLinearGradient(-8, -7, 8, 8);
    pg.addColorStop(0, _mixHex(pCol, '#FFF0C8', 0.16));
    pg.addColorStop(0.55, pCol);
    pg.addColorStop(1, _mixHex(pCol, '#0B0806', 0.48));
    ctx.fillStyle = pg;
    ctx.strokeStyle = 'rgba(14, 10, 8, 0.85)';
    ctx.lineWidth = 1.4;
    if (isScholar && id !== 'guanyu') {
      // 儒将宽袍云肩垂袖覆片
      ctx.beginPath();
      ctx.moveTo(-7.5, -5.2);
      ctx.quadraticCurveTo(1.5, -8.2, 8.2, -2.5);
      ctx.quadraticCurveTo(6.8, 5.2, -2.2, 6.4);
      ctx.quadraticCurveTo(-8.2, 3.2, -7.5, -5.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // 武将立体弧形叠片护肩甲（带鎏金包边与铆钉）
      const rw = isHeavy ? 9.6 : 8.2;
      const rh = isHeavy ? 7.4 : 6.4;
      ctx.beginPath();
      ctx.moveTo(-rw, -2.4);
      ctx.quadraticCurveTo(0, -rh - 2.2, rw, -1.8);
      ctx.quadraticCurveTo(rw * 0.82, rh * 0.85, 0, rh);
      ctx.quadraticCurveTo(-rw * 0.85, rh * 0.78, -rw, -2.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = pal.accent || '#E5BE6E';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(-rw * 0.82, rh * 0.45);
      ctx.quadraticCurveTo(0, rh * 0.88, rw * 0.80, rh * 0.42);
      ctx.stroke();
    }
    ctx.restore();
  };

  // 双节解析逆向运动学（2-Bone Analytical IK，确保肘弯恒向下沉不反折）
  const solveArmIK = (sx, sy, tx, ty, L1, L2, bendSign = 1) => {
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.max(4, Math.min(L1 + L2 - 0.5, Math.hypot(dx, dy)));
    const baseA = Math.atan2(dy, dx);
    const cosA = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
    const cosC = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2)));
    const upperA = baseA + bendSign * Math.acos(cosA);
    const elbowB = bendSign * (Math.acos(cosC) - Math.PI);
    return { upperA, elbowB };
  };

  // 先解算近侧持兵主手与兵器最终位置
  const idleArmSway = f.state === 'idle' ? Math.sin(time * 2.8) * 0.06 : 0;
  const frontAng = weaponAngle + idleArmSway;
  const shortSwordHeroes = ['hanxin', 'baiqi', 'xinqiji', 'mulan', 'qijiguang'];
  const throwSkillHeroes = ['mulan', 'muguiying', 'liguang', 'baiqi', 'hanxin', 'xinqiji', 'xuerengui', 'qijiguang'];
  const dualWieldHeroes = ['mulan', 'qinqiong', 'licunxiao'];
  const isShortSword = shortSwordHeroes.includes(id);
  const isDualWieldHero = dualWieldHeroes.includes(id);

  const stepIdx = (f.comboStep || 0) % 6;
  const curArc = (f.currentMove && f.currentMove.arc) || 'mid';
  const isFistMove = !!punchHand || (f.state === 'attack' && (curArc === 'fist' || curArc === 'uppercut'));
  const isKickMove = frontLegInFront || (f.state === 'attack' && (curArc === 'kick' || curArc === 'frontKick' || curArc === 'spinKick' || curArc === 'knee'));
  const isDingLift = id === 'xiangyu' && f.state === 'ult';
  const isThrowPose = !isGhost && !f.backView && weaponMode === 'hand' && !holdProp && !isFistMove && !isKickMove && (
    (f.state === 'skill1' || f.state === 'skill2') && throwSkillHeroes.includes(id)
    && id !== 'xinqiji' && id !== 'hanxin' && id !== 'liguang' && id !== 'xuerengui' && id !== 'qijiguang' && id !== 'mulan' && id !== 'baiqi'
  );

  // 主手肩-肘-腕三段发力计算（短兵采用 -0.58 rad ≈ 33° 真人提腕虎口斜握角，彻底告别顺着剑柄尾端撸串！）
  const idleWristWave = f.state === 'idle' ? Math.sin(time * 2.8 - 0.7) * 0.10 : 0;
  const swordNaturalTilt = isShortSword ? -0.58 : -0.26;
  let frontUpperAng = frontAng - (isShortSword ? 0.14 : 0.28);
  let frontElbow = isShortSword ? 0.68 : 0.48;
  let wristTwist = idleWristWave + swordNaturalTilt;

  if (f.state === 'idle' || f.state === 'walk') {
    const walkWave = f.state === 'walk' ? Math.sin(f.animPhase * 1.08) * 0.10 : 0;
    if (id === 'xiangyu' || id === 'lvbu' || id === 'changyuchun') {
      frontUpperAng = -0.16 + walkWave;
      frontElbow = -0.74;
      wristTwist = -0.44 + idleWristWave * 0.5;
    } else if (id === 'guanyu') {
      frontUpperAng = 0.42 + walkWave;
      frontElbow = -0.66;
      wristTwist = -0.46 + idleWristWave * 0.45;
    } else if (id === 'zhaokuangyin') {
      frontUpperAng = 0.44 + walkWave;
      frontElbow = 0.26;
      wristTwist = 0.24 + idleWristWave * 0.5;
    } else if (f.state === 'walk') {
      frontUpperAng = frontAng - 0.26 + walkWave;
      frontElbow = (isShortSword ? 0.70 : 0.56) - walkWave * 1.05;
      wristTwist = Math.sin(f.animPhase * 1.08 - 0.6) * 0.15 + swordNaturalTilt;
    }
  } else if (f.state === 'attack' || f.state === 'heavy' || f.state === 'counter') {
    const m = f.currentMove;
    const durA = m ? Math.max(0.18, m.startup + m.active + (m.recovery || 0.08)) : Math.max(0.22, f.stateDur || 0.32);
    const pa = Math.min(1, t / durA);
    const arcA = (m && m.arc) || 'mid';
    if (arcA === 'sweep') {
      frontUpperAng = frontAng - 0.22;
      frontElbow = 0.28 + Math.sin(pa * Math.PI) * -0.20;
      weaponSpin = pa * Math.PI * 2.0;
      wristTwist = Math.sin(pa * Math.PI) * 0.38 + swordNaturalTilt * 0.45;
    } else if (arcA === 'thrust') {
      const ext = Math.sin(pa * Math.PI);
      frontUpperAng = frontAng + 0.34 * (1 - ext);
      frontElbow = -0.58 * (1 - ext) + 0.04 * ext;
      gripSlide = ext * 14;
      wristTwist = (pa < 0.24 ? -0.10 : 0.06 * ext) + swordNaturalTilt * 0.35 * (1 - ext);
    } else if (arcA === 'low' || arcA === 'cross') {
      frontUpperAng = frontAng - 0.22;
      frontElbow = 0.34 - Math.sin(pa * Math.PI) * 0.20;
      wristTwist = (pa < 0.24 ? -0.38 : (-0.38 + Math.min(1, (pa - 0.24) / 0.42) * 0.92)) + swordNaturalTilt * 0.40;
      if (arcA === 'cross' && pa > 0.25 && pa < 0.78) weaponSpin = ((pa - 0.25) / 0.53) * Math.PI * 1.15;
    } else if (arcA === 'fist' || arcA === 'uppercut') {
      frontUpperAng = frontAng - (arcA === 'uppercut' ? 0.18 * (1 - punchExtend) : 0.32 * (1 - punchExtend));
      frontElbow = arcA === 'uppercut' ? (-0.75 * (1 - punchExtend) - 0.28 * punchExtend) : (1.15 * (1 - punchExtend) + 0.05 * punchExtend);
      wristTwist = 0;
    } else if (arcA === 'kick' || arcA === 'frontKick' || arcA === 'spinKick' || arcA === 'knee') {
      frontUpperAng = frontAng;
      frontElbow = 0.24;
      wristTwist = 0.16;
    } else {
      const snap = pa < 0.24 ? -0.34 * (pa / 0.24) : (pa < 0.56 ? -0.34 + Math.pow((pa - 0.24) / 0.32, 1.8) * 0.62 : 0.28 - ((pa - 0.56) / 0.44) * 0.24);
      frontUpperAng = frontAng - 0.24 + (pa > 0.24 ? 0.16 * Math.sin(Math.min(1, (pa - 0.24) / 0.45) * Math.PI) : 0);
      frontElbow = pa < 0.24 ? 0.52 : (0.16 + Math.max(0, (pa - 0.60) / 0.40) * 0.34);
      wristTwist = snap + swordNaturalTilt * 0.35;
    }
  } else if (f.state === 'skill1' || f.state === 'skill2' || f.state === 'ult') {
    const ps = Math.min(1, t / Math.max(0.2, f.stateDur));
    if (weaponMode === 'bow') {
      frontUpperAng = -0.26;
      frontElbow = 2.15;
      wristTwist = 0;
    } else if (punchHand === 'right' || punchHand === 'uppercut') {
      frontUpperAng = frontAng - 0.28 * (1 - punchExtend);
      frontElbow = punchHand === 'uppercut' ? -0.26 : (1.05 * (1 - punchExtend) + 0.05 * punchExtend);
      wristTwist = 0;
    } else if (punchHand === 'left') {
      // 左拳轰出时，右拳紧收护住下颌肋侧！
      frontUpperAng = 0.92;
      frontElbow = -1.68;
      wristTwist = 0;
    } else if (id === 'xiangyu' && f.state === 'ult') {
      frontUpperAng = frontAng - 0.18;
      frontElbow = 0.22;
      wristTwist = 0.15;
    } else if (holdProp === 'gourd' || holdProp === 'flag' || weaponMode === 'cannon') {
      frontUpperAng = frontAng;
      frontElbow = 0.30;
      wristTwist = swordNaturalTilt * 0.65;
    } else if (frontLegInFront || weaponMode === 'back' || weaponMode === 'thrown') {
      frontUpperAng = frontAng;
      frontElbow = weaponMode === 'thrown' ? 0.10 : 0.58;
      wristTwist = 0;
    } else {
      frontUpperAng = frontAng - 0.22;
      frontElbow = 0.24 + Math.cos(ps * Math.PI * 3) * 0.14;
      wristTwist = Math.sin(ps * Math.PI * 3) * 0.30 + swordNaturalTilt * 0.45;
      const isWhirlSkill = (
        (id === 'guanyu' && f.state === 'skill2') ||
        (id === 'lvbu' && f.state === 'skill2') ||
        (id === 'muguiying' && f.state === 'skill2') ||
        (id === 'huoqubing' && f.state === 'skill2') ||
        (id === 'zhaokuangyin' && f.state === 'skill1' && ps < 0.54)
      );
      if (isWhirlSkill) {
        weaponSpin = ps * Math.PI * 3.5;
      }
    }
  } else if (f.state === 'charge') {
    frontUpperAng = frontAng - 0.36;
    frontElbow = 0.66;
    wristTwist = -0.32 + swordNaturalTilt * 0.45;
  } else if (f.state === 'block') {
    frontUpperAng = frontAng - 0.48;
    frontElbow = 0.86;
    wristTwist = 0.26 + swordNaturalTilt * 0.5;
  } else if (f.state === 'victory') {
    frontUpperAng = frontAng - 0.16;
    frontElbow = 0.28;
    wristTwist = Math.sin(time * 3.0) * 0.08 + swordNaturalTilt * 0.75;
  }

  // 真实人体肩肱节律（Scapulo-humeral Rhythm）：高举手臂时锁骨带肩支点外移微升，绝不横切遮脸！
  const highRaise = frontUpperAng < -0.70 ? Math.min(1, (-0.70 - frontUpperAng) / 1.1) : 0;
  const fShX = 7.5 + frontShShiftX + highRaise * 4.5 + (punchHand === 'right' || punchHand === 'uppercut' ? punchExtend * 6 : weaponExtend * 0.10);
  const fShY = -41 + frontShShiftY - highRaise * 3.2;
  const fUpperLen = punchHand === 'right' || punchHand === 'uppercut' ? 22.5 : 21;
  const fForeLen = punchHand === 'right' || punchHand === 'uppercut' ? 23.5 : 21;
  const fElX = fShX + Math.cos(frontUpperAng) * fUpperLen;
  const fElY = fShY + Math.sin(frontUpperAng) * fUpperLen;
  const fForeAng = frontUpperAng + frontElbow;
  const fWrX = fElX + Math.cos(fForeAng) * fForeLen;
  const fWrY = fElY + Math.sin(fForeAng) * fForeLen;
  const weaponFinalAng = fForeAng + wristTwist + weaponSpin;

  // 5 大历史握兵流派分化 + 双持真绑手腕（秦琼双锏、花木兰双刃、李存孝毕燕挝）
  const spearTwoHandHeroes = ['yuefei', 'yangzaixing', 'xuerengui', 'muguiying'];
  const oneHandPowerHeroes = ['xiangyu', 'lvbu', 'changyuchun'];
  const isSpearTwoHand = spearTwoHandHeroes.includes(id);
  const isOneHandPower = oneHandPowerHeroes.includes(id);
  const isGuanYuCalm = id === 'guanyu' && (f.state === 'idle' || f.state === 'walk' || f.state === 'victory');
  const isZhaoFistStance = id === 'zhaokuangyin' && (f.state === 'idle' || f.state === 'walk');

  const canTwoHand = !isGhost && !f.backView && weaponMode === 'hand' && !holdProp && !isFistMove && !isKickMove && !isDingLift && !isThrowPose;
  const isTwoHandPolearm = canTwoHand && isSpearTwoHand && Math.abs(weaponSpin) < 0.15 && (
    f.state === 'idle' || f.state === 'walk' || f.state === 'charge' || f.state === 'heavy' || f.state === 'attack' || f.state === 'block'
  );
  const isTwoHandGrip = isTwoHandPolearm || (canTwoHand && !isShortSword && !isDualWieldHero && (
    f.state === 'charge' || f.state === 'heavy' || (f.state === 'attack' && (stepIdx === 5 || curArc === 'slam'))
    || (id === 'baiqi' && f.state === 'skill2')
  ));

  // 花木兰、秦琼、李存孝副手是否真持副兵器
  const hasOffhandWeapon = !isGhost && !f.backView && isDualWieldHero && !isTwoHandGrip && !holdProp && !isFistMove && (
    weaponMode === 'hand' || (id === 'qinqiong' && weaponMode === 'thrown')
  );

  let offHandPose = 'relaxed';
  if (hasOffhandWeapon || isTwoHandGrip) offHandPose = 'none'; // 均采用三明治双层真握柄渲染！
  else if (isFistMove || isDingLift || isZhaoFistStance || weaponMode === 'back') offHandPose = 'fist';
  else if (holdProp === 'gourd' || holdProp === 'flag' || weaponMode === 'bow' || weaponMode === 'cannon') offHandPose = 'fist';
  else if (isThrowPose) offHandPose = 'blade';
  else if (f.state === 'victory') {
    if (id === 'xiangyu' || id === 'lvbu' || id === 'yuefei' || id === 'huoqubing' || id === 'changyuchun' || id === 'yangzaixing' || id === 'zhaokuangyin') {
      offHandPose = 'fist';
    } else if (id === 'guanyu') {
      offHandPose = 'relaxed';
    } else {
      offHandPose = 'open';
    }
  } else if (isOneHandPower && (f.state === 'idle' || f.state === 'walk')) offHandPose = 'fist';
  else if (f.state === 'charge' || f.state === 'heavy' || f.state === 'counter' || (f.state === 'attack' && (stepIdx === 2 || stepIdx === 3))) offHandPose = 'fist';
  else if (f.state === 'attack' && stepIdx === 4) offHandPose = 'blade';
  else if (isShortSword && (f.state === 'idle' || f.state === 'walk')) offHandPose = 'blade';

  let offSx = -10.5 + offArmShiftX;
  let offSy = -41 + offArmShiftY;
  let offUpperAng = offArmAngle !== null ? offArmAngle : (2.02 + Math.sin(time * 2.6 + 1.1) * 0.08);
  let offElbow = -0.78;
  const rearGripDist = 20;
  const rearGripX = fWrX - Math.cos(weaponFinalAng) * rearGripDist;
  const rearGripY = fWrY - Math.sin(weaponFinalAng) * rearGripDist;

  if (isTwoHandGrip) {
    // 选择使手肘自然朝下沉的 IK 分支（防止肘关节朝上反折）
    const ikPos = solveArmIK(offSx, offSy, rearGripX, rearGripY, 21, 20, 1);
    const ikNeg = solveArmIK(offSx, offSy, rearGripX, rearGripY, -1 ? 21 : 21, 20, -1);
    const elYPos = offSy + Math.sin(ikPos.upperA) * 21;
    const elYNeg = offSy + Math.sin(ikNeg.upperA) * 21;
    const chosen = elYPos >= elYNeg ? ikPos : ikNeg;
    offUpperAng = chosen.upperA;
    offElbow = chosen.elbowB;
  } else if (weaponMode === 'bow') {
    offSx = -4;
    offSy = -41;
    offUpperAng = -0.06;
    offElbow = 0.04;
  } else if (weaponMode === 'cannon') {
    offSx = -4;
    offSy = -39;
    offUpperAng = -0.05;
    offElbow = 0.08;
  } else if (holdProp === 'gourd') {
    offSx = -6;
    offSy = -41;
    offUpperAng = -0.78;
    offElbow = -0.56;
  } else if (holdProp === 'flag') {
    offSx = -6;
    offSy = -41;
    offUpperAng = offArmAngle !== null ? offArmAngle : -1.12;
    offElbow = -0.32;
  } else if (punchHand === 'left') {
    offSx = -2 + punchExtend * 12;
    offSy = -41;
    offUpperAng = 0.35 * (1 - punchExtend) - 0.05 * punchExtend;
    offElbow = -1.20 * (1 - punchExtend) + 0.04 * punchExtend;
  } else if (isFistMove && (punchHand === 'right' || punchHand === 'uppercut')) {
    // 右拳出击时，左手真实回拉屈肘护住下颌与胸肋！
    offSx = -8;
    offSy = -41;
    offUpperAng = 0.76;
    offElbow = -1.72;
  } else if (hasOffhandWeapon && (f.state === 'idle' || f.state === 'walk' || f.state === 'victory' || isKickMove)) {
    const wSway = f.state === 'walk' ? Math.sin(f.animPhase * 1.08) * 0.14 : Math.sin(time * 2.5) * 0.06;
    if (isKickMove) {
      // 双持名将踢腿时：副手如燕翼向后腰外侧潇洒斜展，与前踢长腿及头颈彻底分离互不遮挡
      offSx = -10;
      offUpperAng = 2.26;
      offElbow = -0.32;
    } else if (id === 'qinqiong') {
      // 秦琼门神双锏：待机稳提副锏护于胸肩前侧；胜阵左臂向后上方豪迈扬锏成双锏 V 字高擎！
      offSx = -9;
      offUpperAng = (f.state === 'victory' ? -2.02 : 0.48) + wSway;
      offElbow = f.state === 'victory' ? 0.36 : -1.26;
    } else if (id === 'mulan') {
      // 花木兰花弧双刃：左手灵动反握副刃护于腰肘后外侧；胜阵潇洒展刃
      offUpperAng = (f.state === 'victory' ? -2.04 : 1.98) - wSway;
      offElbow = f.state === 'victory' ? 0.36 : -0.64;
    } else {
      // 李存孝副手毕燕挝
      offUpperAng = (f.state === 'victory' ? -2.02 : 0.62) + wSway;
      offElbow = f.state === 'victory' ? 0.36 : -1.12;
    }
  } else if (isGuanYuCalm) {
    offUpperAng = 0.86 + Math.sin(time * 2.2) * 0.05;
    offElbow = -1.76 + Math.sin(time * 2.2) * 0.06;
    offSx = -9.5;
  } else if (isZhaoFistStance) {
    offUpperAng = 0.56 + Math.sin(time * 2.8) * 0.06;
    offElbow = -1.28;
    offSx = -9.5;
  } else if (isOneHandPower && (f.state === 'idle' || f.state === 'walk')) {
    offUpperAng = 2.12 + Math.sin(time * 2.4) * 0.07;
    offElbow = -0.54;
  } else if (isShortSword && (f.state === 'idle' || f.state === 'walk')) {
    offUpperAng = 2.22 + Math.sin(time * 2.6) * 0.07;
    offElbow = -0.78;
  } else if (isThrowPose) {
    const pThrow = Math.min(1, t / Math.max(0.2, f.stateDur));
    offUpperAng = pThrow < 0.35 ? -1.45 : (-0.30 + (pThrow - 0.35) * 0.85);
    offElbow = pThrow < 0.35 ? -0.65 : -0.20;
  } else if (f.state === 'block') {
    offElbow = -1.22;
    if (offArmAngle === null) { offUpperAng = -0.32; offSx = -8; }
  } else if (f.state === 'attack' || f.state === 'heavy' || f.state === 'counter') {
    if (hasOffhandWeapon && (curArc === 'sweep' || curArc === 'cross' || curArc === 'slam')) {
      // 双持武将重斩/横扫/十字斩：副手协同挥出双刃/双锏合击！
      offUpperAng = frontUpperAng + 0.36;
      offElbow = 0.28;
    } else {
      offElbow = -0.68 + Math.sin(f.stateTime * 16) * 0.20;
    }
  } else if (f.state === 'walk') {
    offElbow = -0.68 - Math.sin(f.animPhase * 1.08) * 0.18;
  } else if (f.state === 'victory') {
    // 胜利抬手：随上臂外弧扬起，肘关节顺滑过渡至向头顶内侧微屈 (+0.34)，完全避开头盔与主武器杆遮挡！
    const vRiseEl = Math.min(1, (f.stateTime || 0) / 0.55);
    const vEaseEl = 1 - Math.pow(1 - vRiseEl, 2.6);
    offElbow = (id === 'baiqi' || id === 'qijiguang') ? -1.25 : (-0.54 * (1 - vEaseEl) + 0.34 * vEaseEl);
    if (offArmAngle === null) { offUpperAng = -2.12 + Math.sin(time * 2.6) * 0.05; }
  } else if (f.state === 'jump' || f.state === 'dash') {
    offElbow = -0.52;
  }

  const offArmInFront = isTwoHandGrip || isFistMove || isThrowPose || isGuanYuCalm || isZhaoFistStance || f.state === 'block'
    || !!holdProp || weaponMode === 'bow' || weaponMode === 'cannon' || weaponMode === 'back'
    || (hasOffhandWeapon && !isKickMove && ((id === 'qinqiong' && f.state !== 'victory') || curArc === 'cross' || curArc === 'slam'));

  const offUpperLen = punchHand === 'left' ? 22.5 : 21;
  const offForeLen = punchHand === 'left' ? 23.5 : 20;
  const offElX = offSx + Math.cos(offUpperAng) * offUpperLen;
  const offElY = offSy + Math.sin(offUpperAng) * offUpperLen;
  const offForeAng = offUpperAng + offElbow;
  const offWrX = offElX + Math.cos(offForeAng) * offForeLen;
  const offWrY = offElY + Math.sin(offForeAng) * offForeLen;

  // 辅助：在真实副手腕处以三明治双层握柄绘制双持副武器（花木兰副刀 / 秦琼副锏 / 李存孝毕燕挝）
  const renderOffhandDualWeapon = () => {
    if (!hasOffhandWeapon) return;
    const isMulanReverse = id === 'mulan' && !(
      (f.state === 'attack' || f.state === 'heavy') && (curArc === 'sweep' || curArc === 'cross' || curArc === 'slam')
    );
    const offWepAng = isMulanReverse
      ? (offForeAng + Math.PI - 0.22)
      : (offForeAng - (id === 'qinqiong' ? 0.46 : 0.34));
    drawWeaponGripBehind(offWrX, offWrY, offForeAng);
    ctx.save();
    ctx.translate(offWrX, offWrY);
    ctx.rotate(offWepAng);
    drawOffhandWeaponAtWrist(ctx, id, pal, weaponExtend, sway, time, f.data.weaponSkin);
    ctx.restore();
    drawWeaponGripFront(offWrX, offWrY, offForeAng, offWepAng, 'far', isMulanReverse);
  };

  // 若副手处于身体远后侧，优先画在躯干后层，呈现真实三维前后景深遮挡
  if (!offArmInFront) {
    drawContinuousArm(
      offSx, offSy, offUpperAng, offElbow,
      offUpperLen, offForeLen, isHeavy ? 12.6 : 10.8,
      pal.secondary || pal.primary, pal.accent || '#E5BE6E',
      offHandPose,
      {
        view: 'palm',
        thumbSide: f.state === 'victory' ? 1 : getAnatomicalThumbSide(offForeAng),
      },
      true
    );
    renderOffhandDualWeapon();
  }

  // Layered flowing battle skirt / scholarly robe / agile tassets（适配等比缩放精炼宽度）
  const skirtW = isScholar ? 22 : isHeavy ? 23 : 18.5;
  const skirtH = isScholar ? 35 : 27;
  const skirtBase = id === 'guanyu' ? pal.primary : pal.secondary;
  const skirtG = ctx.createLinearGradient(-skirtW, -4, skirtW, skirtH);
  skirtG.addColorStop(0, _mixHex(skirtBase, '#090706', 0.48));
  skirtG.addColorStop(0.52, skirtBase);
  skirtG.addColorStop(1, _mixHex(skirtBase, '#D4A544', 0.16));
  ctx.fillStyle = isGhost ? skirtBase : skirtG;
  ctx.strokeStyle = isGhost ? ink : 'rgba(14, 10, 8, 0.85)';
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(-skirtW * 0.85, -5);
  ctx.quadraticCurveTo(0, -1, skirtW * 0.85, -5);
  ctx.quadraticCurveTo(skirtW + 6, 13, skirtW + 7 + sway * 0.22, skirtH - 2);
  ctx.quadraticCurveTo(skirtW * 0.3, skirtH - 6, 0 + sway * 0.18, skirtH + 1);
  ctx.quadraticCurveTo(-skirtW * 0.35, skirtH - 5, -skirtW - 7 + sway * 0.28, skirtH);
  ctx.quadraticCurveTo(-skirtW - 5, 13, -skirtW * 0.85, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isGhost) {
    ctx.strokeStyle = 'rgba(8, 6, 5, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-skirtW * 0.36, -1); ctx.quadraticCurveTo(-skirtW * 0.42, 14, -skirtW * 0.48 + sway * 0.14, skirtH - 4);
    ctx.moveTo(skirtW * 0.28, -1); ctx.quadraticCurveTo(skirtW * 0.35, 14, skirtW * 0.40 + sway * 0.14, skirtH - 5);
    ctx.stroke();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-skirtW - 2 + sway * 0.16, skirtH - 7);
    ctx.quadraticCurveTo(0, skirtH - 10, skirtW + 2 + sway * 0.16, skirtH - 7);
    ctx.stroke();
  }

  // Unified Anatomical Torso（适配等比缩放的倒三角阔肩收腰武侠体魄）
  const chestW = isHeavy ? 24.8 : isAgile ? 17.6 : isScholar ? 19.4 : 20.4;
  const waistW = isHeavy ? 17.4 : isAgile ? 12.6 : 14.4;
  const torsoG = ctx.createLinearGradient(-chestW, -50, chestW, 2);
  torsoG.addColorStop(0, _mixHex(pal.primary, '#0A0807', 0.52));
  torsoG.addColorStop(0.45, pal.primary);
  torsoG.addColorStop(0.82, _mixHex(pal.primary, pal.accent || '#D8AE58', 0.22));
  torsoG.addColorStop(1, _mixHex(pal.primary, '#090706', 0.38));
  ctx.fillStyle = isGhost ? pal.primary : torsoG;
  ctx.strokeStyle = isGhost ? ink : 'rgba(14, 10, 8, 0.88)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-8.5, -55);
  ctx.quadraticCurveTo(-chestW * 0.65, -54, -chestW, -45);
  ctx.quadraticCurveTo(-chestW + 1, -23, -waistW, -2);
  ctx.quadraticCurveTo(0, 2, waistW, -2);
  ctx.quadraticCurveTo(chestW - 1, -23, chestW, -45);
  ctx.quadraticCurveTo(chestW * 0.65, -54, 8.5, -55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isGhost) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(232, 194, 114, 0.16)';
    ctx.lineWidth = 1.05;
    for (let ay = -43; ay <= -10; ay += 7) {
      ctx.beginPath();
      ctx.moveTo(-chestW, ay);
      ctx.quadraticCurveTo(0, ay + 4, chestW, ay);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(8, 5, 4, 0.30)';
    ctx.lineWidth = 1.0;
    for (let ax = -16; ax <= 16; ax += 8) {
      ctx.beginPath();
      ctx.moveTo(ax, -45);
      ctx.lineTo(ax * 0.78, -6);
      ctx.stroke();
    }
    const rimChest = ctx.createLinearGradient(0, -50, chestW, -22);
    rimChest.addColorStop(0, 'rgba(255, 224, 148, 0)');
    rimChest.addColorStop(1, 'rgba(255, 218, 128, 0.24)');
    ctx.fillStyle = rimChest;
    ctx.fillRect(-chestW, -56, chestW * 2, 58);
    ctx.restore();

    ctx.strokeStyle = 'rgba(248, 220, 152, 0.44)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-chestW + 5, -46);
    ctx.quadraticCurveTo(0, -53, chestW - 4, -45);
    ctx.quadraticCurveTo(chestW - 2, -25, waistW - 1, -4);
    ctx.stroke();
  }

  // Distinctive chest details per general & archetype
  if (id === 'yuefei') {
    const mG = ctx.createRadialGradient(2, -30, 1, 4, -28, 8.5);
    mG.addColorStop(0, '#FFF5D0');
    mG.addColorStop(0.55, pal.accent);
    mG.addColorStop(1, '#6E5220');
    ctx.fillStyle = mG;
    ctx.beginPath();
    ctx.arc(4, -28, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 236, 178, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = pal.secondary;
    ctx.beginPath();
    ctx.roundRect(-waistW, -10, waistW * 2, 9, 4);
    ctx.fill();
  } else if (id === 'xiangyu') {
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-20, -45); ctx.lineTo(16, -8);
    ctx.moveTo(20, -45); ctx.lineTo(-16, -8);
    ctx.stroke();
    const shP = ctx.createLinearGradient(-24, -55, 24, -35);
    shP.addColorStop(0, '#2A1812');
    shP.addColorStop(0.5, pal.secondary);
    shP.addColorStop(1, '#583A20');
    ctx.fillStyle = shP;
    ctx.beginPath();
    ctx.ellipse(-20, -46, 14, 9.5, -0.32, 0, Math.PI * 2);
    ctx.ellipse(20, -46, 14, 9.5, 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (id === 'licunxiao') {
    ctx.fillStyle = '#C8CFD8';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-17, -47, 12, 8.5, -0.25, 0, Math.PI * 2);
    ctx.ellipse(17, -47, 12, 8.5, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#1E2836';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-20, -50); ctx.lineTo(-15, -44);
    ctx.moveTo(20, -50); ctx.lineTo(15, -44);
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(2, -29, 7.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#DDEBF4';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  } else if (isScholar) {
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, -49);
    ctx.quadraticCurveTo(0, -29, 11, -8);
    ctx.stroke();
    ctx.fillStyle = pal.trim || pal.accent;
    ctx.beginPath();
    ctx.roundRect(-waistW, -10, waistW * 2, 8, 3);
    ctx.fill();
  } else if (isAgile) {
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.roundRect(-waistW, -10, waistW * 2, 7.5, 3);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -32, 6.0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sculpted gilded war-belt & lion buckle
  const beltG = ctx.createLinearGradient(-waistW, -12, waistW, -2);
  beltG.addColorStop(0, '#1A130D');
  beltG.addColorStop(0.5, '#3E2D1A');
  beltG.addColorStop(1, '#1A130D');
  ctx.fillStyle = beltG;
  ctx.beginPath();
  ctx.roundRect(-waistW - 1, -11, (waistW + 1) * 2, 9, 3);
  ctx.fill();
  const buckG = ctx.createLinearGradient(-7, -11, 7, -1);
  buckG.addColorStop(0, '#FFF0BA');
  buckG.addColorStop(0.5, pal.accent || '#D8AE58');
  buckG.addColorStop(1, '#6C4B1B');
  ctx.fillStyle = buckG;
  ctx.beginPath();
  ctx.roundRect(-7, -11.5, 14, 10, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 12, 6, 0.75)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 4a. 若远侧副手处于前伸出拳/格挡/飞刀/双手共握兵器/双持横斩/持酒葫芦/令旗/拉弓/火龙筒，绘于胸甲前层、头颅后层（真实 3/4 景深：高举双手握刀时绝不遮挡面庞五官！）
  if (offArmInFront) {
    drawContinuousArm(
      offSx, offSy, offUpperAng, offElbow,
      offUpperLen, offForeLen, isHeavy ? 12.6 : 10.8,
      pal.secondary || pal.primary, pal.accent || '#E5BE6E',
      offHandPose,
      {
        view: 'back',
        thumbSide: -1,
        withThrowKnife: isThrowPose && t < 0.38,
      },
      true
    );
    renderOffhandDualWeapon();
  }

  // 4b. Head, headgear, face & hair/beard（等比 0.74x0.74 端正英武头颅，彻底告别扁头与手臂遮脸）
  ctx.save();
  ctx.translate(0, -52);
  if (headTilt !== 0) {
    ctx.rotate(headTilt);
  }
  ctx.scale(0.74, 0.74);
  ctx.translate(0, 49);
  drawHead(ctx, id, pal, ink, sway, time, isGhost, !!f.backView);
  ctx.restore();

  // 4c. 历史典故专属手持道具（酒葫芦、令旗、火龙筒、满弓搭箭 + 顶层真握指扣合）
  if (!isGhost && !f.backView) {
    if (holdProp === 'gourd') {
      ctx.save();
      ctx.translate(offWrX + 3, offWrY - 3);
      ctx.rotate(-2.15);
      const gg = ctx.createRadialGradient(-2, 6, 1, 0, 8, 12);
      gg.addColorStop(0, '#F5C468');
      gg.addColorStop(0.55, '#B86E22');
      gg.addColorStop(1, '#4C280C');
      ctx.fillStyle = gg;
      ctx.strokeStyle = '#1E1108';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 8, 8.2, 9.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -4, 5.4, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#D93B2B';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-5.5, 1.2); ctx.lineTo(5.5, 1.2);
      ctx.stroke();
      ctx.fillStyle = '#FFE488';
      ctx.fillRect(-2.2, -12, 4.4, 3.5);
      ctx.strokeStyle = 'rgba(255, 224, 118, 0.92)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.quadraticCurveTo(3, -18, 1, -24);
      ctx.stroke();
      ctx.fillStyle = '#FFF6C8';
      ctx.beginPath();
      ctx.arc(3, -21, 2.2, 0, Math.PI * 2);
      ctx.arc(-2, -19, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (holdProp === 'flag') {
      const flagAng = offForeAng - 0.22;
      ctx.save();
      ctx.translate(offWrX, offWrY);
      ctx.rotate(flagAng + 1.57);
      ctx.strokeStyle = '#E8C268';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 18); ctx.lineTo(0, -56);
      ctx.stroke();
      const waveF = Math.sin(time * 18) * 5;
      ctx.fillStyle = '#1E5E7A';
      ctx.strokeStyle = '#FFE278';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, -54);
      ctx.lineTo(38, -42 + waveF);
      ctx.lineTo(0, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFE888';
      ctx.font = isEn() ? '900 9.5px sans-serif' : '900 13px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isEn() ? 'HAN' : '汉', 13, -39 + waveF * 0.4);
      ctx.restore();
      drawWeaponGripFront(offWrX, offWrY, offForeAng, flagAng, 'far', false);
    } else if (weaponMode === 'cannon') {
      ctx.save();
      ctx.translate(offWrX + 6, offWrY);
      ctx.rotate(-0.04);
      ctx.fillStyle = '#2B3646';
      ctx.strokeStyle = '#E6B856';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-18, -7, 46, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#C93A2B';
      ctx.beginPath();
      ctx.moveTo(26, -9); ctx.lineTo(36, -6); ctx.lineTo(32, 0); ctx.lineTo(36, 6); ctx.lineTo(26, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const fl = 1 + Math.sin(time * 36) * 0.25;
      ctx.fillStyle = 'rgba(255, 166, 48, 0.88)';
      ctx.beginPath();
      ctx.moveTo(34, -5); ctx.lineTo(54 * fl, 0); ctx.lineTo(34, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (weaponMode === 'bow') {
      const isIce = id === 'xuerengui';
      const bowX = offWrX + 4;
      const bowY = offWrY;
      ctx.save();
      ctx.strokeStyle = isIce ? '#D8F2FF' : '#E8B84E';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bowX - 16, bowY - 40);
      ctx.quadraticCurveTo(bowX + 16, bowY, bowX - 16, bowY + 40);
      ctx.stroke();
      ctx.strokeStyle = isIce ? '#4298C8' : '#7A3E14';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.strokeStyle = isIce ? '#A8ECFF' : '#FFF4C8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bowX - 16, bowY - 40);
      ctx.lineTo(fWrX, fWrY);
      ctx.lineTo(bowX - 16, bowY + 40);
      ctx.stroke();
      ctx.strokeStyle = isIce ? '#FFFFFF' : '#FFE488';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(fWrX, fWrY);
      ctx.lineTo(bowX + 28, bowY);
      ctx.stroke();
      ctx.fillStyle = isIce ? '#7CE0FF' : '#FF7836';
      ctx.beginPath();
      ctx.moveTo(bowX + 36, bowY);
      ctx.lineTo(bowX + 24, bowY - 5);
      ctx.lineTo(bowX + 24, bowY + 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      drawWeaponGripFront(offWrX + 2, offWrY, offForeAng, -Math.PI * 0.5, 'far', false);
    }
  }

  // 4d. 左拳重轰破空气浪弧与 Sakuga 直线破空劲风束（仅在高速轰拳爆发窗口触发，保留铁拳硬朗轮廓！）
  if (!isGhost && !f.backView && punchHand === 'left') {
    ctx.save();
    ctx.translate(offWrX + 2, offWrY);
    ctx.rotate(offForeAng);
    if (smearPower > 0.10) {
      ctx.globalAlpha = smearPower * 0.72;
      const sg = ctx.createLinearGradient(-32, 0, 16, 0);
      sg.addColorStop(0, 'rgba(255, 224, 120, 0)');
      sg.addColorStop(0.65, pal.glow || '#FFE484');
      sg.addColorStop(1, '#FFFFFF');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(-32, -2.5); ctx.lineTo(10, -7.2); ctx.lineTo(18, 0); ctx.lineTo(10, 7.2); ctx.lineTo(-32, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.scale(1.16, 1.16);
    drawAnatomicalHand(0, 0, 0, 'fist', { armRole: 'far', view: 'back', thumbSide: -1 });
    ctx.restore();
    if (punchExtend > 0.42) {
      const impA = Math.min(1, (punchExtend - 0.42) / 0.45);
      ctx.globalAlpha = impA * 0.88;
      ctx.fillStyle = '#FFFDF0';
      ctx.beginPath();
      ctx.moveTo(10, -9.5);
      ctx.quadraticCurveTo(18.5, 0, 10, 9.5);
      ctx.quadraticCurveTo(14.5, 0, 10, -9.5);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // 5a. 绘制连续近侧主臂 + 动态随动护肩甲（无缝遮盖肩缝，融为有机整体！）
  drawContinuousArm(
    fShX, fShY, frontUpperAng, frontElbow,
    fUpperLen, fForeLen, isHeavy ? 13.0 : 11.2,
    pal.primary, pal.accent || '#E5BE6E',
    'none', {}, false
  );
  drawShoulderPauldron(fShX, fShY, frontUpperAng);

  if (weaponMode === 'hand') {
    // 5b. 三明治握持第 1 层：顺沿前臂伸出的真实手腕与掌托
    drawWeaponGripBehind(fWrX, fWrY, fForeAng);
    if (isTwoHandGrip) {
      drawWeaponGripBehind(rearGripX, rearGripY, offForeAng);
    }

    // 5c. 三明治握持第 2 层：兵器握柄真实穿过掌心虎口 + 街机级新月渐变破空刀光轨迹
    ctx.save();
    ctx.translate(fWrX, fWrY);
    if (!isGhost && (Math.abs(weaponSpin) > 0.2 || (smearPower > 0.16 && (smearType === 'slashArc' || smearType === 'thrust')))) {
      ctx.save();
      const smCol = _mixHex(pal.glow || pal.accent || '#FFE484', '#FFF6D6', 0.35);
      if (smearType === 'thrust' && smearPower > 0.16) {
        ctx.rotate(weaponFinalAng);
        ctx.globalAlpha = smearPower * 0.62;
        const tg = ctx.createLinearGradient(-16, 0, 118, 0);
        tg.addColorStop(0, 'rgba(255,255,255,0)');
        tg.addColorStop(0.62, smCol);
        tg.addColorStop(1, '#FFFFFF');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.moveTo(-16, -2.5); ctx.lineTo(94, -8.5); ctx.lineTo(124, 0); ctx.lineTo(94, 8.5); ctx.lineTo(-16, 2.5);
        ctx.closePath();
        ctx.fill();
      } else {
        // 新月尖尾渐变破空刀光（前端亮白锋刃 -> 中段流光 -> 尖尾渐隐为 0，彻底告别生硬纯色扇形块！）
        const arcR = isShortSword ? 66 : 86;
        const span = Math.abs(weaponSpin) > 0.2 ? 1.55 : (0.78 + smearPower * 0.55);
        const aEnd = weaponFinalAng + 0.04;
        const aStart = aEnd - span;
        const aMid = (aStart + aEnd) * 0.5;
        const x0 = Math.cos(aStart) * (arcR * 0.86), y0 = Math.sin(aStart) * (arcR * 0.86);
        const x1 = Math.cos(aEnd) * arcR, y1 = Math.sin(aEnd) * arcR;
        const ag = ctx.createLinearGradient(x0, y0, x1, y1);
        ag.addColorStop(0, 'rgba(255, 248, 220, 0)');
        ag.addColorStop(0.58, `${smCol}88`);
        ag.addColorStop(1, 'rgba(255, 255, 255, 0.92)');
        ctx.globalAlpha = Math.abs(weaponSpin) > 0.2 ? 0.55 : Math.min(0.82, smearPower * 0.78);
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.arc(0, 0, arcR, aStart, aEnd);
        ctx.lineTo(Math.cos(aEnd) * (arcR * 0.68), Math.sin(aEnd) * (arcR * 0.68));
        ctx.quadraticCurveTo(
          Math.cos(aMid) * (arcR * 0.76),
          Math.sin(aMid) * (arcR * 0.76),
          Math.cos(aStart) * (arcR * 0.98),
          Math.sin(aStart) * (arcR * 0.98)
        );
        ctx.closePath();
        ctx.fill();
        // 外沿亮白锐利刃风丝线
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, arcR, aStart + span * 0.25, aEnd);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.rotate(weaponFinalAng);
    if (!isGhost) {
      const gripOffset = isShortSword ? -23 : -26;
      ctx.translate(gripOffset + gripSlide, 0);
      drawWeapon(ctx, id, pal, weaponExtend, time, sway, f.data.weaponSkin);
    }
    ctx.restore();

    // 5d. 三明治握持第 3 层：顶层四指卷曲指群带横跨包住握柄 + 虎口大拇指斜扣锁死！
    drawWeaponGripFront(fWrX, fWrY, fForeAng, weaponFinalAng, 'near', false);
    if (isTwoHandGrip) {
      drawWeaponGripFront(rearGripX, rearGripY, offForeAng, weaponFinalAng, 'far', false);
    }
  } else if (weaponMode === 'cannon') {
    drawWeaponGripBehind(fWrX, fWrY, fForeAng);
    ctx.save();
    ctx.translate(fWrX, fWrY);
    ctx.rotate(weaponFinalAng);
    if (!isGhost) {
      ctx.translate(-23, 0);
      drawWeapon(ctx, id, pal, 0, time, sway, f.data.weaponSkin);
    }
    ctx.restore();
    drawWeaponGripFront(fWrX, fWrY, fForeAng, weaponFinalAng, 'near', false);
  } else if (!isGhost) {
    // 兵器收背(back) / 撒手锏脱手(thrown) / 拉弓(bow)：绘制解剖级硬朗铁拳 + 爆发瞬间拳峰新月破空气浪
    const isRightPowerPunch = punchHand === 'right' || punchHand === 'uppercut';
    if (isRightPowerPunch) {
      const isUpper = punchHand === 'uppercut';
      ctx.save();
      ctx.translate(fWrX + 2, fWrY);
      ctx.rotate(fForeAng);
      if (smearPower > 0.12) {
        ctx.save();
        ctx.globalAlpha = smearPower * 0.74;
        const smCol = pal.glow || '#FFE484';
        if (isUpper) {
          // 冲天炮拳渐变新月升龙拳风弧
          ctx.rotate(-fForeAng);
          const ug = ctx.createLinearGradient(-16, 26, 4, -14);
          ug.addColorStop(0, 'rgba(255, 224, 120, 0)');
          ug.addColorStop(0.58, smCol);
          ug.addColorStop(1, '#FFFFFF');
          ctx.fillStyle = ug;
          ctx.beginPath();
          ctx.arc(-12, 12, 30, -1.45, 0.45);
          ctx.quadraticCurveTo(8, 2, -12 + Math.cos(-1.45) * 21, 12 + Math.sin(-1.45) * 21);
          ctx.closePath();
          ctx.fill();
        } else {
          // 直拳直线拉伸破空劲风束
          const sg = ctx.createLinearGradient(-34, 0, 16, 0);
          sg.addColorStop(0, 'rgba(255, 224, 120, 0)');
          sg.addColorStop(0.62, smCol);
          sg.addColorStop(1, '#FFFFFF');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.moveTo(-34, -2.5); ctx.lineTo(10, -7.5); ctx.lineTo(18, 0); ctx.lineTo(10, 7.5); ctx.lineTo(-34, 2.5);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.save();
      ctx.scale(1.18, 1.18);
      drawAnatomicalHand(0, 0, 0, 'fist', {
        armRole: 'near',
        view: isUpper ? 'palm' : 'back',
        thumbSide: isUpper ? 1 : getAnatomicalThumbSide(fForeAng),
      });
      ctx.restore();
      if (punchExtend > 0.42) {
        const impA = Math.min(1, (punchExtend - 0.42) / 0.45);
        ctx.globalAlpha = impA * 0.90;
        ctx.fillStyle = '#FFFDF0';
        ctx.beginPath();
        ctx.moveTo(10.5, -10.5);
        ctx.quadraticCurveTo(19.5, 0, 10.5, 10.5);
        ctx.quadraticCurveTo(15.0, 0, 10.5, -10.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = pal.glow || '#FFD85A';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    } else {
      const freePose = weaponMode === 'thrown' ? 'open' : 'fist';
      drawAnatomicalHand(fWrX, fWrY, fForeAng, freePose, { armRole: 'near', view: 'back' });
    }
  }

  // Back-view dorsal cloak & embroidered emblem when rotated behind in Royal Armory
  if (f.backView && !isGhost) {
    const waveB = Math.sin(time * 3.8) * 5;
    ctx.save();
    const bCloak = ctx.createLinearGradient(0, -52, 0, 22);
    bCloak.addColorStop(0, pal.secondary || pal.primary);
    bCloak.addColorStop(1, pal.primary);
    ctx.fillStyle = bCloak;
    ctx.strokeStyle = pal.accent || '#E5BE6E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-21, -48);
    ctx.lineTo(21, -48);
    ctx.quadraticCurveTo(30 + waveB * 0.5, -14, 28 + waveB, 22);
    ctx.quadraticCurveTo(0, 15, -28 + waveB, 22);
    ctx.quadraticCurveTo(-30 + waveB * 0.5, -14, -21, -48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 228, 132, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(waveB * 0.3, -18, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 232, 148, 0.72)';
    ctx.font = isEn() ? 'bold 9.5px sans-serif' : 'bold 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(generalSealEn(f.data, f.data.titleSeal || '武'), waveB * 0.3, -18);
    ctx.restore();
  }

  ctx.restore(); // torso

  // 6. 踢腿/正蹬/旋风腿/飞膝时，将踢击前腿与 Sakuga 腿风残影绘于战裙与躯干最前层，彻底不被裙摆遮挡！
  if (frontLegInFront) {
    drawLeg(ctx, hipX + 6, hipY, fLeg, pal.primary, ink, legW, fKnee, kickGlowColor, fBootRot, smearPower, smearType);
  }

  // 7. 高阶皮肤专属前景立体穿梭特效
  if (!isGhost && pal && pal._skinIdx >= 1) {
    drawSkinForegroundFx(ctx, id, pal, time, 0.96, 0, -52);
  }

  ctx.restore(); // fighter root
}

function drawLeg(ctx, ox, oy, swing, color, ink, w, kneeBend = 0, kickGlow = null, bootRot = null, smearPower = 0, smearType = null) {
  // 踢腿爆发帧街机新月渐变腿风轨迹（仅在弹腿鞭扫段 kneeBend < 0.75 绘制，绝不画生硬扇形色块！）
  if (kickGlow && smearPower > 0.14 && smearType === 'kickArc' && kneeBend < 0.85) {
    ctx.save();
    ctx.translate(ox, oy);
    const tipAng = Math.PI * 0.5 + swing + kneeBend * 0.65;
    const span = 0.88 + smearPower * 0.35;
    const aStart = tipAng;
    const aEnd = tipAng + span;
    const aMid = (aStart + aEnd) * 0.5;
    const smCol = _mixHex(kickGlow, '#FFF6D8', 0.38);
    const kg = ctx.createLinearGradient(
      Math.cos(aEnd) * 52, Math.sin(aEnd) * 52,
      Math.cos(aStart) * 56, Math.sin(aStart) * 56
    );
    kg.addColorStop(0, 'rgba(255, 248, 220, 0)');
    kg.addColorStop(0.55, `${smCol}88`);
    kg.addColorStop(1, 'rgba(255, 255, 255, 0.90)');
    ctx.globalAlpha = Math.min(0.82, smearPower * 0.80);
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.arc(0, 0, 56, aStart, aEnd);
    ctx.quadraticCurveTo(
      Math.cos(aMid) * 40,
      Math.sin(aMid) * 40,
      Math.cos(aStart) * 38,
      Math.sin(aStart) * 38
    );
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 56, aStart, aStart + span * 0.7);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(swing);
  const thighLen = 27.5;
  const shinLen = 25.5;
  const thighW = w * 0.58;
  const calfW = w * 0.41;

  // Contoured dark-gold armored thigh (真实长度等比大腿，零橡皮拉伸畸变)
  const thG = ctx.createLinearGradient(-thighW, 0, thighW, thighLen);
  thG.addColorStop(0, _mixHex(color, '#080605', 0.55));
  thG.addColorStop(0.55, color);
  thG.addColorStop(1, _mixHex(color, '#D8AE58', 0.16));
  ctx.fillStyle = thG;
  ctx.strokeStyle = 'rgba(12, 8, 6, 0.85)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-thighW, 0);
  ctx.quadraticCurveTo(thighW * 1.08, 3, thighW, thighLen - 6);
  ctx.lineTo(calfW, thighLen + 1);
  ctx.lineTo(-calfW, thighLen + 1);
  ctx.quadraticCurveTo(-thighW * 1.04, 11, -thighW, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 二段解剖膝关节：以 (0, thighLen) 为轴自然屈折小腿
  ctx.save();
  ctx.translate(0, thighLen);
  if (kneeBend) ctx.rotate(kneeBend);

  // Tapered armored shin greave with leather cross-straps (玄铁护胫绑腿)
  const shG = ctx.createLinearGradient(-calfW, 0, calfW, shinLen);
  shG.addColorStop(0, '#161210');
  shG.addColorStop(0.65, '#2E2620');
  shG.addColorStop(1, '#4A3B28');
  ctx.fillStyle = shG;
  ctx.strokeStyle = 'rgba(12, 8, 6, 0.85)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-calfW, 0);
  ctx.lineTo(calfW, 0);
  ctx.lineTo(calfW * 0.82, shinLen);
  ctx.lineTo(-calfW * 0.82, shinLen);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(218, 178, 96, 0.34)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-calfW * 0.85, 8);  ctx.lineTo(calfW * 0.85, 11);
  ctx.moveTo(-calfW * 0.85, 15); ctx.lineTo(calfW * 0.85, 18);
  ctx.stroke();

  // 三段解剖踝关节：支持接地反角锁平（靴底稳稳贴地）与后脚蹬地抬跟（以靴前掌为支点昂跟发力！）
  ctx.save();
  ctx.translate(0, shinLen);
  if (bootRot !== null) {
    // 若有正值抬跟 (bootRot + swing + kneeBend > 0.05)，绕前脚掌球部旋转使脚尖钉住地面不陷地
    const worldBootPitch = swing + kneeBend + bootRot;
    if (!kickGlow && worldBootPitch > 0.04) {
      ctx.rotate(bootRot - worldBootPitch);
      ctx.translate(9, 5.2);
      ctx.rotate(worldBootPitch);
      ctx.translate(-9, -5.2);
    } else {
      ctx.rotate(bootRot);
    }
  }

  // 正蹬爆发帧直线破空冲击束（Sakuga Push-Kick Streak）
  if (kickGlow && smearPower > 0.14 && smearType === 'pushKick' && kneeBend < 0.85) {
    ctx.save();
    ctx.globalAlpha = smearPower * 0.65;
    const pg = ctx.createLinearGradient(0, -18, 0, 14);
    pg.addColorStop(0, 'rgba(255, 224, 120, 0)');
    pg.addColorStop(0.6, kickGlow);
    pg.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(-5, -24); ctx.lineTo(13, -24); ctx.lineTo(15, 7); ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Upturned Chinese armored war boot (玄铁战靴：踝心在 (0,0)，靴底严丝合缝位于 y = +5.2)
  const btG = ctx.createLinearGradient(-calfW, -3, calfW + 12, 6);
  btG.addColorStop(0, '#100D0B');
  btG.addColorStop(0.65, '#241E1A');
  btG.addColorStop(1, '#4A3A28');
  ctx.fillStyle = btG;
  ctx.strokeStyle = (kickGlow && smearPower > 0.15) ? kickGlow : 'rgba(12, 8, 6, 0.85)';
  ctx.lineWidth = (kickGlow && smearPower > 0.15) ? 1.8 : 1.3;
  ctx.beginPath();
  ctx.moveTo(-calfW * 0.96, -2.5);
  ctx.lineTo(calfW * 0.92, -2.5);
  ctx.quadraticCurveTo(calfW + 9.5, -1.2, calfW + 12.5, 3.0);
  ctx.quadraticCurveTo(calfW + 9.0, 5.4, -calfW * 0.96, 5.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 仅在弹腿爆发命中瞬间在靴底/靴尖前端绘锋利新月罡风弧（彻底告别提膝蓄力时挂圆灯泡！）
  if (kickGlow && smearPower > 0.16 && kneeBend < 0.70) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.92, smearPower * 0.95);
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    if (smearType === 'pushKick') {
      ctx.moveTo(-4, 7.2);
      ctx.quadraticCurveTo(6, 13.5, 16, 6.2);
      ctx.quadraticCurveTo(6, 9.8, -4, 7.2);
    } else {
      ctx.moveTo(calfW + 8, -4.5);
      ctx.quadraticCurveTo(calfW + 18, 2.0, calfW + 9, 7.5);
      ctx.quadraticCurveTo(calfW + 14, 1.8, calfW + 8, -4.5);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore(); // ankle + boot
  ctx.restore(); // shin

  // Sculpted gilded knee guard (鎏金护膝 + 飞膝爆发瞬间膝峰锐光弧)
  const knG = ctx.createRadialGradient(2.5, thighLen - 1, 1, 2, thighLen, calfW * 1.32);
  knG.addColorStop(0, '#FFEAB0');
  knG.addColorStop(0.55, '#B8924A');
  knG.addColorStop(1, '#4C3614');
  ctx.fillStyle = knG;
  ctx.beginPath();
  ctx.ellipse(2, thighLen, calfW * 1.20, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  const isFlyingKneeHit = kickGlow && smearType === 'pushKick' && kneeBend >= 1.25 && smearPower > 0.16;
  ctx.strokeStyle = isFlyingKneeHit ? '#FFFDF0' : 'rgba(18, 12, 6, 0.8)';
  ctx.lineWidth = isFlyingKneeHit ? 2.0 : 1.1;
  ctx.stroke();
  if (isFlyingKneeHit) {
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    ctx.moveTo(-3, thighLen + 5.5);
    ctx.quadraticCurveTo(5, thighLen + 12.5, 11, thighLen + 3.5);
    ctx.quadraticCurveTo(4, thighLen + 8.5, -3, thighLen + 5.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawBackCape(ctx, id, pal, crouch, bobY, sway, time) {
  const safeT = Number.isFinite(time) ? time : 0;
  const safeSway = Number.isFinite(sway) ? sway : 0;
  const safeCrouch = Number.isFinite(crouch) ? crouch : 0;
  const safeBob = Number.isFinite(bobY) ? bobY : 0;
  crouch = safeCrouch;
  bobY = safeBob;
  const wave = Math.sin(safeT * 5.2) * 8 + safeSway * 1.4;
  ctx.save();
  if (id === 'xiangyu') {
    // Huge sweeping crimson霸王 cloak
    ctx.fillStyle = pal.secondary;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-14, -92 + crouch + bobY);
    ctx.quadraticCurveTo(-56 + wave * 0.6, -54 + crouch, -64 + wave, -8);
    ctx.lineTo(-22 + wave * 0.5, -14);
    ctx.quadraticCurveTo(-24, -52, 6, -88 + crouch + bobY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'licunxiao') {
    // Silver-frost tiger-striped flying-tiger cloak (冷银暗墨虎纹披风，融入暗金画风)
    const ltG = ctx.createLinearGradient(-56, -90, 4, -8);
    ltG.addColorStop(0, '#4E5A68');
    ltG.addColorStop(0.55, '#8A96A4');
    ltG.addColorStop(1, '#262E38');
    ctx.fillStyle = ltG;
    ctx.strokeStyle = 'rgba(14, 10, 8, 0.82)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, -90 + crouch + bobY);
    ctx.quadraticCurveTo(-52 + wave * 0.7, -50 + crouch, -58 + wave, -10);
    ctx.lineTo(-20 + wave * 0.4, -18);
    ctx.quadraticCurveTo(-22, -52, 4, -88 + crouch + bobY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Tiger-stripe ink marks on silver cloak
    ctx.strokeStyle = '#18202B';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-36 + wave * 0.5, -46 + crouch); ctx.lineTo(-24 + wave * 0.4, -40 + crouch);
    ctx.moveTo(-44 + wave * 0.7, -30 + crouch); ctx.lineTo(-30 + wave * 0.5, -24 + crouch);
    ctx.stroke();
  } else if (id === 'guanyu') {
    // Jade-green battle robe tail
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -88 + crouch + bobY);
    ctx.quadraticCurveTo(-48 + wave * 0.7, -50, -52 + wave, -12);
    ctx.lineTo(-16, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'yuefei') {
    // Dramatic crimson silk scarf
    ctx.fillStyle = pal.trim;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4, -92 + crouch + bobY);
    ctx.quadraticCurveTo(-46 + wave * 0.8, -82, -74 + wave * 1.25, -56 + Math.sin(time * 7) * 6);
    ctx.lineTo(-64 + wave * 1.1, -44);
    ctx.quadraticCurveTo(-34 + wave * 0.5, -66, 0, -82 + crouch + bobY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'mulan') {
    // Flowing twin scarlet ribbons
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -90 + crouch + bobY);
    ctx.quadraticCurveTo(-42 + wave * 0.9, -76, -68 + wave * 1.35, -54 + Math.sin(time * 8) * 8);
    ctx.stroke();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8, -74 + crouch + bobY);
    ctx.quadraticCurveTo(-36 + wave * 0.6, -54, -52 + wave, -32);
    ctx.stroke();
  } else if (id === 'lvbu') {
    // Imperial crimson-violet sweeping battle cape
    ctx.fillStyle = pal.secondary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-14, -92 + crouch + bobY);
    ctx.quadraticCurveTo(-60 + wave * 0.65, -52 + crouch, -72 + wave * 1.1, -6);
    ctx.lineTo(-24 + wave * 0.4, -12);
    ctx.quadraticCurveTo(-22, -52, 4, -86 + crouch + bobY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'huoqubing') {
    // Sweeping Western Han scarlet cavalry cloak with gold trim
    ctx.fillStyle = pal.secondary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-10, -90 + crouch + bobY);
    ctx.quadraticCurveTo(-56 + wave * 0.85, -66, -74 + wave * 1.3, -20);
    ctx.lineTo(-22 + wave * 0.5, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'baiqi') {
    // Tattered obsidian-crimson Qin war cloak
    ctx.fillStyle = pal.secondary;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-14, -92 + crouch + bobY);
    ctx.quadraticCurveTo(-54 + wave * 0.55, -50, -64 + wave, -10);
    ctx.lineTo(-42 + wave * 0.7, -20);
    ctx.lineTo(-28 + wave * 0.5, -8);
    ctx.lineTo(-14, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'muguiying') {
    // Twin golden-trimmed pink silk battle streamers
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -90 + crouch + bobY);
    ctx.quadraticCurveTo(-44 + wave * 0.9, -78, -74 + wave * 1.35, -48 + Math.sin(time * 8) * 7);
    ctx.stroke();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-6, -74 + crouch + bobY);
    ctx.quadraticCurveTo(-38 + wave * 0.7, -56, -58 + wave * 1.1, -28);
    ctx.stroke();
  } else if (id === 'qinqiong') {
    // Imperial Tang door-god crimson-gold mantle
    ctx.fillStyle = pal.secondary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-14, -92 + crouch + bobY);
    ctx.quadraticCurveTo(-56 + wave * 0.65, -52 + crouch, -68 + wave * 1.0, -8);
    ctx.lineTo(-20 + wave * 0.4, -14);
    ctx.quadraticCurveTo(-22, -52, 4, -88 + crouch + bobY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'xinqiji') {
    // Graceful Southern Song teal-ivory warrior-poet cloak
    ctx.fillStyle = pal.secondary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-10, -90 + crouch + bobY);
    ctx.quadraticCurveTo(-56 + wave * 0.85, -56, -74 + wave * 1.25, -14);
    ctx.lineTo(-22 + wave * 0.5, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'hanxin') {
    // Flowing jade-cyan strategist cloak with Han gold border
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-10, -90 + crouch + bobY);
    ctx.quadraticCurveTo(-54 + wave * 0.85, -62, -72 + wave * 1.25, -16);
    ctx.lineTo(-18 + wave * 0.5, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'qijiguang') {
    // Ming vermilion commander cloak fluttering sharply
    ctx.fillStyle = pal.secondary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-12, -90 + crouch + bobY);
    ctx.quadraticCurveTo(-52 + wave * 0.75, -56, -64 + wave * 1.15, -12);
    ctx.lineTo(-20 + wave * 0.45, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

const HERO_FACE_TRAITS = {
  // 1. 宽额方颌霸王/虎将相
  xiangyu:      { jaw: 'squareTiger', skinTint: '#C99068', eyeW: 3.9, eyeH: 2.9, eyeTilt: -0.14, iris: '#E5A824', doublePupil: true,  brow: 'fierce',   browThick: 3.0, nose: 'hook',     mouth: 'fierce',  beard: 'stubble',    mark: 'heavyBrow' },
  qinqiong:     { jaw: 'squareTiger', skinTint: '#E5C682', eyeW: 3.8, eyeH: 3.2, eyeTilt: -0.04, iris: '#261810', doublePupil: false, brow: 'tiger',    browThick: 2.8, nose: 'broad',    mouth: 'stoic',   beard: 'tiger',      mark: 'none' },
  licunxiao:    { jaw: 'squareTiger', skinTint: '#D29B74', eyeW: 3.7, eyeH: 2.8, eyeTilt: -0.18, iris: '#B84A20', doublePupil: false, brow: 'tiger',    browThick: 2.8, nose: 'hook',     mouth: 'fierce',  beard: 'stubble',    mark: 'warPaint' },
  changyuchun:  { jaw: 'squareTiger', skinTint: '#C88464', eyeW: 3.9, eyeH: 3.3, eyeTilt: -0.06, iris: '#2E140E', doublePupil: false, brow: 'tiger',    browThick: 3.0, nose: 'broad',    mouth: 'fierce',  beard: 'tiger',      mark: 'heavyBrow' },
  // 2. 修长威严国字长脸（关羽史载深枣红重脸+丹凤长目）
  guanyu:       { jaw: 'longNoble',   skinTint: '#B84C38', eyeW: 4.3, eyeH: 1.7, eyeTilt: -0.28, iris: '#22140E', doublePupil: false, brow: 'silkworm', browThick: 2.8, nose: 'noble',    mouth: 'stoic',   beard: 'long5',      mark: 'crimsonFace' },
  yuefei:       { jaw: 'longNoble',   skinTint: '#DFB692', eyeW: 3.6, eyeH: 2.6, eyeTilt: -0.06, iris: '#221A14', doublePupil: false, brow: 'sword',    browThick: 2.4, nose: 'noble',    mouth: 'stoic',   beard: 'none',       mark: 'wrinkle' },
  qijiguang:    { jaw: 'longNoble',   skinTint: '#D6A680', eyeW: 3.6, eyeH: 2.5, eyeTilt: -0.08, iris: '#221A14', doublePupil: false, brow: 'sword',    browThick: 2.3, nose: 'noble',    mouth: 'stoic',   beard: 'mustache',   mark: 'wrinkle' },
  // 3. 纤细瓜子/鹅蛋巾帼脸
  mulan:        { jaw: 'ovalJade',    skinTint: '#F2D2BC', eyeW: 3.8, eyeH: 3.6, eyeTilt: -0.10, iris: '#3A2418', doublePupil: false, brow: 'willow',   browThick: 1.4, nose: 'delicate', mouth: 'crimson', beard: 'none',       mark: 'blush' },
  muguiying:    { jaw: 'ovalJade',    skinTint: '#F4D6C2', eyeW: 3.9, eyeH: 3.5, eyeTilt: -0.14, iris: '#362018', doublePupil: false, brow: 'willow',   browThick: 1.4, nose: 'delicate', mouth: 'crimson', beard: 'none',       mark: 'jadeEarring' },
  // 4. 清瘦俊朗棱角少年/儒将脸
  lvbu:         { jaw: 'sharpHero',   skinTint: '#E6C2A2', eyeW: 4.0, eyeH: 2.3, eyeTilt: -0.24, iris: '#C82B2B', doublePupil: false, brow: 'fierce',   browThick: 2.3, nose: 'sharp',    mouth: 'smirk',   beard: 'none',       mark: 'none' },
  huoqubing:    { jaw: 'sharpHero',   skinTint: '#EBC8A8', eyeW: 3.8, eyeH: 3.1, eyeTilt: -0.12, iris: '#241C16', doublePupil: false, brow: 'sword',    browThick: 2.0, nose: 'noble',    mouth: 'smirk',   beard: 'none',       mark: 'none' },
  xuerengui:    { jaw: 'sharpHero',   skinTint: '#F0D0B4', eyeW: 3.8, eyeH: 3.0, eyeTilt: -0.08, iris: '#242A34', doublePupil: false, brow: 'sword',    browThick: 2.0, nose: 'noble',    mouth: 'stoic',   beard: 'none',       mark: 'none' },
  yangzaixing:  { jaw: 'sharpHero',   skinTint: '#DDA986', eyeW: 3.7, eyeH: 3.0, eyeTilt: -0.12, iris: '#2A1812', doublePupil: false, brow: 'fierce',   browThick: 2.3, nose: 'noble',    mouth: 'fierce',  beard: 'none',       mark: 'bloodMark' },
  hanxin:       { jaw: 'leanScholar', skinTint: '#E8C8AC', eyeW: 3.7, eyeH: 2.3, eyeTilt: -0.14, iris: '#1F2A36', doublePupil: false, brow: 'calm',     browThick: 1.7, nose: 'sharp',    mouth: 'smirk',   beard: 'goatee',     mark: 'none' },
  xinqiji:      { jaw: 'leanScholar', skinTint: '#E2BC9A', eyeW: 3.7, eyeH: 2.6, eyeTilt: -0.09, iris: '#1F2A36', doublePupil: false, brow: 'sword',    browThick: 2.0, nose: 'noble',    mouth: 'smirk',   beard: 'mustache',   mark: 'none' },
  // 5. 高颧凹颊沧桑老将 / 寒面杀神脸
  baiqi:        { jaw: 'gauntElder',  skinTint: '#D8CEC8', eyeW: 3.7, eyeH: 2.1, eyeTilt: -0.18, iris: '#4692C8', doublePupil: false, brow: 'sharp',    browThick: 2.0, nose: 'sharp',    mouth: 'cold',    beard: 'none',       mark: 'scar' },
  liguang:      { jaw: 'gauntElder',  skinTint: '#C4926B', eyeW: 3.5, eyeH: 2.2, eyeTilt: -0.12, iris: '#282018', doublePupil: false, brow: 'old',      browThick: 2.4, nose: 'hook',     mouth: 'stoic',   beard: 'grayGoatee', mark: 'oldWrinkle' },
  // 6. 天庭饱满方额阔颐帝王相
  zhaokuangyin: { jaw: 'imperial',    skinTint: '#E5BA90', eyeW: 3.7, eyeH: 2.8, eyeTilt: -0.04, iris: '#241810', doublePupil: false, brow: 'calm',     browThick: 2.5, nose: 'broad',    mouth: 'royal',   beard: 'royal',      mark: 'none' },
};

function drawHead(ctx, id, pal, ink, sway, time, isGhost, isBack = false) {
  ctx.save();
  ctx.translate(2, -66);

  const trait = HERO_FACE_TRAITS[id] || { jaw: 'sharpHero', skinTint: pal.skin, eyeW: 3.6, eyeH: 2.6, eyeTilt: -0.06, iris: '#241812', brow: 'sword', browThick: 2.0, nose: 'noble', mouth: 'stoic', beard: 'none', mark: 'none' };
  const isFemale = id === 'mulan' || id === 'muguiying';
  const skinCol = isGhost ? pal.skin : (trait.skinTint || pal.skin || '#E0B490');

  // Neck shadow base (proportional to jaw width)
  if (!isGhost) {
    const neckW = trait.jaw === 'ovalJade' ? 9 : trait.jaw === 'squareTiger' || trait.jaw === 'imperial' ? 14 : 11.5;
    ctx.fillStyle = 'rgba(26, 16, 12, 0.36)';
    ctx.beginPath();
    ctx.roundRect(-neckW * 0.5, 11, neckW, 10, 3);
    ctx.fill();
  }

  // Left ear (back side of 3/4 profile) + optional jade earring for Mu Guiying
  const earX = trait.jaw === 'ovalJade' ? -10.8 : trait.jaw === 'squareTiger' || trait.jaw === 'imperial' ? -14.8 : -12.8;
  if (!isGhost && id !== 'soldier') {
    ctx.fillStyle = skinCol;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(earX, 1.5, trait.jaw === 'imperial' ? 3.8 : 3.0, trait.jaw === 'imperial' ? 6.2 : 5.0, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (trait.mark === 'jadeEarring') {
      ctx.fillStyle = '#58E4C8';
      ctx.beginPath();
      ctx.arc(earX - 0.4, 7.6, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sculpted 3/4 Heroic Face Contour (6 截然不同的真实历史骨相轮廓 + 暗金油画厚涂立体明暗!)
  const faceG = ctx.createRadialGradient(6, -5, 1.5, -2, 3, 22);
  faceG.addColorStop(0, _mixHex(skinCol, '#FFF0D6', 0.14));
  faceG.addColorStop(0.58, skinCol);
  faceG.addColorStop(0.86, trait.mark === 'crimsonFace' ? '#7E2B1C' : _mixHex(skinCol, '#482818', 0.42));
  faceG.addColorStop(1, trait.mark === 'crimsonFace' ? '#4C180E' : '#3A2014');
  ctx.fillStyle = isBack ? '#1A1310' : isGhost ? pal.skin : faceG;
  ctx.strokeStyle = isGhost ? ink : 'rgba(22, 12, 8, 0.72)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  if (trait.jaw === 'ovalJade') {
    // 巾帼纤细鹅蛋/瓜子美人脸：窄额柔颊收尖下巴
    ctx.moveTo(-10.8, -6);
    ctx.quadraticCurveTo(-11.0, 5.0, -3.5, 13.6);
    ctx.quadraticCurveTo(2.4, 16.4, 7.6, 12.6);
    ctx.quadraticCurveTo(11.6, 5.2, 11.2, -5.5);
    ctx.quadraticCurveTo(9.6, -15.4, 0, -15.8);
    ctx.quadraticCurveTo(-9.6, -15.4, -10.8, -6);
  } else if (trait.jaw === 'squareTiger') {
    // 霸王/虎将宽额方颌国字脸：高宽棱角分明、下颌刚毅方折
    ctx.moveTo(-15.4, -7);
    ctx.lineTo(-14.6, 8.8);
    ctx.lineTo(-8.8, 15.6);
    ctx.lineTo(8.5, 15.8);
    ctx.lineTo(14.8, 8.8);
    ctx.lineTo(15.4, -6.5);
    ctx.quadraticCurveTo(13.2, -17.0, 0, -17.4);
    ctx.quadraticCurveTo(-13.2, -17.0, -15.4, -7);
  } else if (trait.jaw === 'longNoble') {
    // 关羽/岳飞修长威严长国字脸：脸型拉长，端正厚重
    ctx.moveTo(-13.2, -7.5);
    ctx.lineTo(-12.4, 8.8);
    ctx.quadraticCurveTo(-7.5, 18.2, 1.8, 18.8);
    ctx.quadraticCurveTo(10.6, 18.0, 13.2, 8.5);
    ctx.lineTo(13.6, -7.0);
    ctx.quadraticCurveTo(11.4, -18.0, 0, -18.5);
    ctx.quadraticCurveTo(-11.4, -18.0, -13.2, -7.5);
  } else if (trait.jaw === 'imperial') {
    // 赵匡胤天庭饱满、阔颐圆润帝王相
    ctx.moveTo(-14.8, -6.5);
    ctx.quadraticCurveTo(-15.6, 8.8, -6.0, 16.8);
    ctx.quadraticCurveTo(2.5, 19.0, 11.4, 15.4);
    ctx.quadraticCurveTo(15.6, 7.6, 14.8, -6.0);
    ctx.quadraticCurveTo(12.8, -17.8, 0, -18.2);
    ctx.quadraticCurveTo(-12.8, -17.8, -14.8, -6.5);
  } else if (trait.jaw === 'gauntElder') {
    // 白起/李广高颧凹颊消瘦沧桑骨相
    ctx.moveTo(-13.4, -6.5);
    ctx.lineTo(-13.8, 1.5);  // 突出高颧骨
    ctx.lineTo(-9.6, 8.4);   // 凹陷面颊
    ctx.lineTo(-3.2, 16.4);  // 尖瘦下颌
    ctx.quadraticCurveTo(2.6, 18.0, 8.2, 14.8);
    ctx.lineTo(11.4, 7.6);
    ctx.lineTo(13.6, 1.0);   // 右高颧骨
    ctx.lineTo(12.8, -6.2);
    ctx.quadraticCurveTo(10.8, -16.8, 0, -17.2);
    ctx.quadraticCurveTo(-10.8, -16.8, -13.4, -6.5);
  } else if (trait.jaw === 'leanScholar') {
    // 韩信/辛弃疾清瘦修长儒将脸
    ctx.moveTo(-11.8, -7);
    ctx.quadraticCurveTo(-11.8, 6.2, -4.6, 15.2);
    ctx.quadraticCurveTo(2.0, 17.8, 8.6, 14.0);
    ctx.quadraticCurveTo(12.4, 6.2, 12.2, -6.5);
    ctx.quadraticCurveTo(10.2, -17.2, 0, -17.6);
    ctx.quadraticCurveTo(-10.2, -17.2, -11.8, -7);
  } else {
    // 吕布/霍去病/薛仁贵/杨再兴英武棱角俊朗脸
    ctx.moveTo(-12.8, -6.5);
    ctx.lineTo(-12.0, 5.2);
    ctx.lineTo(-4.8, 14.8);
    ctx.quadraticCurveTo(2.4, 17.2, 9.6, 13.6);
    ctx.lineTo(13.0, 5.0);
    ctx.lineTo(13.0, -6.0);
    ctx.quadraticCurveTo(11.0, -16.6, 0, -17.0);
    ctx.quadraticCurveTo(-11.0, -16.6, -12.8, -6.5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (isBack && !isGhost) {
    // Back of head: flowing hair / neck armor guard
    ctx.fillStyle = '#181210';
    ctx.beginPath();
    ctx.ellipse(0, 2, 13.5, 14.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.accent || '#D4A544';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-8, 11);
    ctx.quadraticCurveTo(0, 15, 8, 11);
    ctx.stroke();
  }

  if (!isGhost && !isBack) {
    ctx.save();
    ctx.fillStyle = trait.jaw === 'gauntElder' ? 'rgba(32, 16, 12, 0.24)' : 'rgba(42, 18, 10, 0.14)';
    ctx.beginPath();
    ctx.ellipse(-7, 4, 5, 9, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 245, 228, 0.22)';
    ctx.beginPath();
    ctx.ellipse(5, -7.5, 4.5, 2.2, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Unique Facial Marks (粉嫩颊彩、杀神刀疤、飞虎战纹、血战眉痕、老将沧桑法令纹)
    if (isFemale) {
      ctx.fillStyle = 'rgba(232, 96, 106, 0.30)';
      ctx.beginPath();
      ctx.ellipse(-1, 4.5, 3.6, 2.0, 0, 0, Math.PI * 2);
      ctx.ellipse(8.8, 4.2, 2.3, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (trait.mark === 'scar') {
      ctx.strokeStyle = 'rgba(148, 30, 36, 0.90)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-4.8, -3.2);
      ctx.lineTo(3.4, 9.8);
      ctx.stroke();
    } else if (trait.mark === 'warPaint') {
      ctx.strokeStyle = 'rgba(196, 46, 36, 0.78)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-9.5, 2.2); ctx.lineTo(-2.5, 4.2);
      ctx.moveTo(-8.8, 5.6); ctx.lineTo(-2.5, 7.0);
      ctx.stroke();
    } else if (trait.mark === 'bloodMark') {
      ctx.strokeStyle = 'rgba(186, 134, 62, 0.86)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(3.8, -11.5); ctx.lineTo(6.8, -6.2);
      ctx.stroke();
    } else if (trait.mark === 'oldWrinkle') {
      // 李广老将抬头纹 + 眼角鱼尾纹 + 法令纹
      ctx.strokeStyle = 'rgba(72, 42, 28, 0.56)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-3.5, -10.0); ctx.quadraticCurveTo(3.5, -11.2, 9.2, -9.8);
      ctx.moveTo(-2.5, -7.8);  ctx.quadraticCurveTo(3.5, -8.8, 8.6, -7.6);
      ctx.moveTo(-4.2, 4.8);   ctx.quadraticCurveTo(-2.0, 8.2, -0.5, 10.6);
      ctx.stroke();
    } else if (trait.mark === 'wrinkle') {
      ctx.strokeStyle = 'rgba(72, 42, 28, 0.44)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(-1.5, -9.2); ctx.quadraticCurveTo(4.5, -10.2, 9.5, -9.0);
      ctx.stroke();
    }

    // Natural Blinking Animation!
    const blinkSeed = (id ? id.charCodeAt(0) * 0.73 + id.length * 1.3 : 1.1);
    const blinkWave = Math.sin(time * 1.25 + blinkSeed);
    const isBlinking = blinkWave > 0.965;

    // Expressive Piercing Eyes (眼型宽窄与倾斜度按人物强区分)
    const drawEye = (ex, ey, ew, eh, tilt) => {
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(tilt);

      if (isBlinking) {
        ctx.strokeStyle = '#140E0C';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(-ew, 0.2);
        ctx.quadraticCurveTo(0, 1.4, ew, 0.1);
        ctx.stroke();
        ctx.restore();
        return;
      }

      ctx.fillStyle = '#FCF9F2';
      ctx.beginPath();
      ctx.moveTo(-ew, 0.3);
      ctx.quadraticCurveTo(0, -eh * 1.15, ew, -0.2);
      ctx.quadraticCurveTo(0, eh * 0.95, -ew, 0.3);
      ctx.closePath();
      ctx.fill();

      const irR = Math.min(ew * 0.56, eh * 0.88);
      ctx.fillStyle = trait.iris;
      ctx.beginPath();
      ctx.arc(ew * 0.12, 0, irR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0D0908';
      ctx.beginPath();
      ctx.arc(ew * 0.14, 0, irR * 0.54, 0, Math.PI * 2);
      ctx.fill();
      if (trait.doublePupil) {
        // 项羽史载重瞳：清晰双环金瞳！
        ctx.strokeStyle = '#FFF090';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.arc(ew * 0.14, 0, irR * 0.92, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FFE468';
        ctx.beginPath();
        ctx.arc(ew * 0.14 - 0.9, 0, irR * 0.28, 0, Math.PI * 2);
        ctx.arc(ew * 0.14 + 1.0, 0, irR * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ew * 0.32, -irR * 0.36, Math.max(0.85, irR * 0.34), 0, Math.PI * 2);
      ctx.fill();
      if (isFemale) {
        ctx.beginPath();
        ctx.arc(-ew * 0.08, irR * 0.30, 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#140E0C';
      ctx.lineWidth = isFemale ? 1.95 : 1.7;
      ctx.beginPath();
      ctx.moveTo(-ew - 0.6, 0.4);
      ctx.quadraticCurveTo(0, -eh * 1.25, ew + (isFemale ? 1.6 : 0.6), isFemale ? -1.1 : -0.3);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(26, 16, 12, 0.48)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-ew * 0.75, 0.5);
      ctx.quadraticCurveTo(0, eh * 0.95, ew * 0.85, 0.1);
      ctx.stroke();
      ctx.restore();
    };

    const eW = trait.eyeW || 3.6;
    drawEye(trait.jaw === 'ovalJade' ? 1.0 : 1.5, -1.2, eW, trait.eyeH, trait.eyeTilt);
    drawEye(trait.jaw === 'ovalJade' ? 8.6 : 9.6, -1.3, eW * 0.75, trait.eyeH * 0.94, trait.eyeTilt * 0.7);

    // Distinct Heroic Eyebrows
    ctx.strokeStyle = trait.brow === 'old' ? '#6E6A66' : '#18110E';
    ctx.lineCap = 'round';
    ctx.lineWidth = trait.browThick;
    const browLift = trait.brow === 'silkworm' ? -7.8 : trait.brow === 'fierce' ? -6.9 : trait.brow === 'willow' ? -7.6 : -6.4;
    ctx.beginPath();
    ctx.moveTo(-2.8, trait.brow === 'fierce' ? -4.2 : -5.2);
    ctx.quadraticCurveTo(1.5, browLift, 5.2, trait.brow === 'silkworm' || trait.brow === 'fierce' ? -7.6 : -5.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(7.4, -5.2);
    ctx.quadraticCurveTo(10.0, -6.9, 12.6, trait.brow === 'silkworm' || trait.brow === 'fierce' ? -7.4 : -5.6);
    ctx.stroke();

    // Sculpted Nose Bridge
    ctx.strokeStyle = 'rgba(62, 34, 22, 0.58)';
    ctx.lineWidth = trait.nose === 'broad' ? 1.5 : 1.25;
    ctx.beginPath();
    ctx.moveTo(6.2, -2.5);
    if (trait.nose === 'hook') {
      ctx.quadraticCurveTo(8.3, 1.4, 7.2, 3.6);
    } else if (trait.nose === 'delicate') {
      ctx.lineTo(6.8, 3.1);
    } else {
      ctx.lineTo(7.4, 3.4);
    }
    ctx.lineTo(5.4, 4.2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 245, 230, 0.35)';
    ctx.beginPath();
    ctx.arc(6.6, 2.2, 1.0, 0, Math.PI * 2);
    ctx.fill();

    // Expressive Mouth / Lips
    if (trait.mouth === 'crimson') {
      ctx.fillStyle = '#C84448';
      ctx.beginPath();
      ctx.moveTo(2.4, 8.6);
      ctx.quadraticCurveTo(5.6, 7.5, 8.4, 8.5);
      ctx.quadraticCurveTo(5.6, 10.6, 2.4, 8.6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = '#3A1E16';
      ctx.lineWidth = 1.55;
      ctx.beginPath();
      if (trait.mouth === 'smirk' || trait.mouth === 'royal') {
        ctx.moveTo(2.2, 8.8);
        ctx.quadraticCurveTo(5.8, 9.7, 9.2, 7.8);
      } else if (trait.mouth === 'fierce' || trait.mouth === 'cold') {
        ctx.moveTo(2.0, 9.2);
        ctx.quadraticCurveTo(5.8, 8.1, 9.0, 9.1);
      } else {
        ctx.moveTo(2.4, 8.9);
        ctx.lineTo(8.6, 8.7);
      }
      ctx.stroke();
    }

    // Distinct Facial Hair / Beards / Mustaches / Sideburns!
    if (trait.beard === 'long5') {
      // 关羽五绺长须美髯
      const bSway = Math.sin(time * 2.2) * 1.8;
      ctx.fillStyle = '#181414';
      ctx.strokeStyle = '#0D0A0A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(1.5, 10.2);
      ctx.quadraticCurveTo(0 + bSway * 0.4, 21, 1.5 + bSway, 30);
      ctx.quadraticCurveTo(5.8 + bSway * 0.6, 32, 8.5 + bSway, 28);
      ctx.quadraticCurveTo(9.5, 18, 9.5, 10.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (trait.beard === 'tiger') {
      // 秦琼 / 常遇春 威猛钢髯虬须
      ctx.fillStyle = '#1B1614';
      ctx.beginPath();
      ctx.moveTo(-6, 6);
      ctx.quadraticCurveTo(-5, 15, 3, 18.5);
      ctx.quadraticCurveTo(10, 17, 12, 8);
      ctx.lineTo(9, 10);
      ctx.quadraticCurveTo(5, 13, 0, 11);
      ctx.closePath();
      ctx.fill();
    } else if (trait.beard === 'goatee' || trait.beard === 'grayGoatee' || trait.beard === 'royal') {
      const col = trait.beard === 'grayGoatee' ? '#6D6862' : '#1E1816';
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(3.2, 10.6);
      ctx.quadraticCurveTo(5.6, 17.5, 7.2, 19.5);
      ctx.quadraticCurveTo(8.5, 15.0, 7.8, 10.6);
      ctx.closePath();
      ctx.fill();
      // Refined mustache
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(2.2, 7.2); ctx.quadraticCurveTo(5.8, 6.2, 9.2, 7.4);
      ctx.stroke();
    } else if (trait.beard === 'mustache') {
      ctx.strokeStyle = '#1E1816';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(2.0, 7.2); ctx.quadraticCurveTo(5.6, 6.2, 9.2, 7.3);
      ctx.stroke();
    } else if (trait.beard === 'stubble') {
      ctx.fillStyle = 'rgba(26, 20, 18, 0.28)';
      ctx.beginPath();
      ctx.moveTo(-5, 7);
      ctx.quadraticCurveTo(2, 16, 10, 10);
      ctx.quadraticCurveTo(5, 14, -4, 9);
      ctx.fill();
    }
    ctx.restore();
  }

  // Unique historical headgear & hair/beard
  if (id === 'soldier') {
    // Plain conical iron infantry helm (铁兜鍪) with short army-colored tassel & leather chinstrap
    ctx.fillStyle = pal.armor || '#59626B';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.quadraticCurveTo(-15, -26, 0, -32);
    ctx.quadraticCurveTo(15, -26, 18, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Helm rim & iron brow band
    ctx.fillStyle = '#3C434A';
    ctx.fillRect(-19, -8, 38, 6);
    ctx.strokeRect(-19, -8, 38, 6);
    // Short army-tinted top tuft
    ctx.fillStyle = pal.primary;
    ctx.beginPath();
    ctx.moveTo(-3, -31);
    ctx.lineTo(0, -40);
    ctx.lineTo(4, -31);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Neck guard flap behind ear
    ctx.fillStyle = '#4B525A';
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(-9, -2);
    ctx.lineTo(-10, 14);
    ctx.lineTo(-20, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Leather chinstrap
    if (!isGhost) {
      ctx.strokeStyle = '#3B2D22';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.quadraticCurveTo(-5, 13, 3, 14);
      ctx.stroke();
    }
  } else if (id === 'xiangyu') {
    // Crowned bronze helmet + twin sweeping red pheasant plumes
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -5, 16, Math.PI, 0);
    ctx.lineTo(15, -4);
    ctx.lineTo(-15, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold crown finial
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-5, -24, 10, 10);
    // Twin sweeping pheasant plumes (雉尾翎)
    if (!isGhost) {
      ctx.strokeStyle = pal.plume;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-2, -22);
      ctx.quadraticCurveTo(-28 + sway * 0.5, -56, -64 + sway, -38 + Math.sin(time * 6) * 4);
      ctx.moveTo(0, -22);
      ctx.quadraticCurveTo(-18 + sway * 0.5, -62, -52 + sway * 0.9, -48 + Math.sin(time * 6.5) * 4);
      ctx.stroke();
    }
    // Fierce beard stubble
    ctx.fillStyle = '#1E1A18';
    ctx.beginPath();
    ctx.moveTo(-2, 10);
    ctx.quadraticCurveTo(8, 19, 14, 7);
    ctx.lineTo(8, 12);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'guanyu') {
    // Iconic green turban headband (青巾) + flowing tail
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -6, 15.5, Math.PI, 0);
    ctx.lineTo(15, -4);
    ctx.lineTo(-15, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-14, -10, 28, 4.5);
    // Long flowing black beard (美髯公)!
    ctx.fillStyle = '#151210';
    ctx.beginPath();
    ctx.moveTo(1, 8);
    ctx.quadraticCurveTo(13, 14, 10 + sway * 0.35, 42);
    ctx.quadraticCurveTo(2 + sway * 0.45, 58, -4 + sway * 0.55, 62);
    ctx.quadraticCurveTo(-3 + sway * 0.3, 36, -6, 10);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'yuefei') {
    // Silver Song helmet + white horsehair plume
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -6, 15.5, Math.PI * 0.95, 0.05);
    ctx.lineTo(16, -2);
    ctx.lineTo(-16, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold forehead emblem
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(6, -12, 4, 0, Math.PI * 2);
    ctx.fill();
    // White plume crest
    ctx.fillStyle = pal.plume;
    ctx.beginPath();
    ctx.moveTo(-1, -22);
    ctx.quadraticCurveTo(-22 + sway * 0.4, -44, -42 + sway * 0.8, -28);
    ctx.quadraticCurveTo(-18, -32, -2, -16);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'mulan') {
    // Sleek dark hair + bronze circlet + high sweeping ponytail
    ctx.fillStyle = '#1A1314';
    ctx.beginPath();
    ctx.arc(-1, -5, 15, Math.PI * 0.85, 0.12);
    ctx.lineTo(13, -4);
    ctx.lineTo(-15, 2);
    ctx.closePath();
    ctx.fill();
    // Bronze brow circlet
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, -11);
    ctx.lineTo(12, -10);
    ctx.stroke();
    // High ponytail + red hair tie
    ctx.fillStyle = '#1A1314';
    ctx.beginPath();
    ctx.moveTo(-10, -14);
    ctx.quadraticCurveTo(-34 + sway * 0.5, -26, -46 + sway, 4 + Math.sin(time * 7) * 4);
    ctx.quadraticCurveTo(-24 + sway * 0.4, -6, -12, -4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.trim;
    ctx.beginPath();
    ctx.arc(-11, -12, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'lvbu') {
    // Purple-gold crown + extraordinarily long twin crimson pheasant plumes (三叉束发紫金冠)
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -6, 15.5, Math.PI, 0);
    ctx.lineTo(14, -4);
    ctx.lineTo(-14, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-6, -24, 12, 11);
    if (!isGhost) {
      ctx.strokeStyle = pal.plume;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(-2, -22);
      ctx.quadraticCurveTo(-34 + sway * 0.6, -70, -82 + sway * 1.2, -46 + Math.sin(time * 6.2) * 5);
      ctx.moveTo(2, -22);
      ctx.quadraticCurveTo(-22 + sway * 0.6, -76, -68 + sway * 1.1, -58 + Math.sin(time * 6.8) * 5);
      ctx.stroke();
    }
  } else if (id === 'huoqubing') {
    // Western Han black-iron cavalry helmet + golden brow emblem + bold crimson crest
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, -6, 15.5, Math.PI * 0.92, 0.08);
    ctx.lineTo(16, -2);
    ctx.lineTo(-16, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-5, -22, 10, 8);
    ctx.beginPath();
    ctx.arc(6, -11, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.plume;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.quadraticCurveTo(-28 + sway * 0.55, -52, -56 + sway * 1.05, -28);
    ctx.quadraticCurveTo(-22, -30, -2, -16);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'baiqi') {
    // Obsidian Qin warrior helmet + bronze nose-guard mask & crimson tuft
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -6, 16, Math.PI * 0.9, 0.1);
    ctx.lineTo(16, -2);
    ctx.lineTo(-16, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Dark lower face war-guard
    ctx.fillStyle = '#252224';
    ctx.beginPath();
    ctx.roundRect(-4, 4, 17, 10, 3);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Crimson tuft
    ctx.fillStyle = pal.plume;
    ctx.beginPath();
    ctx.moveTo(-2, -22);
    ctx.lineTo(-12 + sway * 0.3, -36);
    ctx.lineTo(4, -22);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'muguiying') {
    // Dark hair + golden phoenix crown with twin pink-gold feathers
    ctx.fillStyle = '#1E1418';
    ctx.beginPath();
    ctx.arc(-1, -5, 15, Math.PI * 0.85, 0.12);
    ctx.lineTo(13, -4);
    ctx.lineTo(-15, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(-12, -11);
    ctx.lineTo(0, -24);
    ctx.lineTo(12, -11);
    ctx.closePath();
    ctx.fill();
    if (!isGhost) {
      ctx.strokeStyle = pal.plume;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-2, -22);
      ctx.quadraticCurveTo(-28 + sway * 0.5, -52, -58 + sway * 1.1, -30 + Math.sin(time * 7) * 5);
      ctx.moveTo(2, -22);
      ctx.quadraticCurveTo(-18 + sway * 0.5, -56, -48 + sway, -38 + Math.sin(time * 7.5) * 5);
      ctx.stroke();
    }
  } else if (id === 'qinqiong') {
    // Tang door-god golden winged helmet + thick stern beard + red crest
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -6, 16, Math.PI, 0);
    ctx.lineTo(15, -3);
    ctx.lineTo(-15, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.secondary;
    ctx.fillRect(-5, -24, 10, 10);
    if (!isGhost) {
      ctx.strokeStyle = pal.plume;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.quadraticCurveTo(-24 + sway * 0.5, -48, -48 + sway, -28);
      ctx.stroke();
    }
    // Stern black door-god beard
    ctx.fillStyle = '#181412';
    ctx.beginPath();
    ctx.moveTo(-4, 9);
    ctx.lineTo(13, 8);
    ctx.lineTo(9 + sway * 0.2, 26);
    ctx.lineTo(-2, 24);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'xinqiji') {
    // Southern Song warrior-poet crown: sleek dark hair, jade-gold topknot pin, flowing teal silk ribbon & trimmed goatee
    ctx.fillStyle = '#182026';
    ctx.beginPath();
    ctx.arc(0, -6, 15, Math.PI * 0.88, 0.12);
    ctx.lineTo(14, -3);
    ctx.lineTo(-14, -3);
    ctx.closePath();
    ctx.fill();
    // Gold-jade hairpin crown (青玉发簪)
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-5, -24, 10, 9);
    ctx.strokeStyle = pal.plume;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-14, -20);
    ctx.lineTo(14, -20);
    ctx.stroke();
    // Flowing emerald-teal silk tail
    if (!isGhost) {
      ctx.strokeStyle = pal.plume;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-6, -18);
      ctx.quadraticCurveTo(-30 + sway * 0.55, -26, -54 + sway * 1.1, -6);
      ctx.stroke();
    }
    // Refined short goatee
    ctx.fillStyle = '#1E2226';
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(10, 9);
    ctx.lineTo(6 + sway * 0.15, 20);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'hanxin') {
    // Han strategist jade-gold scholar-commander crown + flowing cyan ribbon
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -6, 15, Math.PI, 0);
    ctx.lineTo(14, -3);
    ctx.lineTo(-14, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Flat Han official crown top (冕冠)
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-10, -23, 20, 6);
    if (!isGhost) {
      ctx.strokeStyle = pal.plume;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-8, -20);
      ctx.quadraticCurveTo(-32 + sway * 0.6, -24, -52 + sway * 1.1, -6);
      ctx.stroke();
    }
  } else if (id === 'qijiguang') {
    // 明代玄铁凤翅笠盔：弧面锻铁金属渐变 + 鎏金眉庇与顿项护颈 + 飘逸赤缨
    const qhG = ctx.createLinearGradient(-18, -22, 18, -4);
    qhG.addColorStop(0, '#181E28');
    qhG.addColorStop(0.55, '#3E4858');
    qhG.addColorStop(1, '#1A202A');
    ctx.fillStyle = qhG;
    ctx.strokeStyle = pal.accent || '#CFA24E';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-21, -5);
    ctx.quadraticCurveTo(-11, -18, 0, -23);
    ctx.quadraticCurveTo(11, -18, 21, -5);
    ctx.quadraticCurveTo(0, -1, -21, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 盔脊金属高光与护颈垂甲
    ctx.strokeStyle = 'rgba(236, 210, 148, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -22); ctx.lineTo(3, -6);
    ctx.stroke();
    ctx.fillStyle = '#252B36';
    ctx.beginPath();
    ctx.moveTo(-15, -4); ctx.lineTo(-17, 10); ctx.lineTo(-9, 10); ctx.lineTo(-9, -4);
    ctx.closePath();
    ctx.fill();
    // 盔顶鎏金尖柱与飘逸红缨
    ctx.fillStyle = '#D8AE58';
    ctx.fillRect(-1.8, -28, 3.6, 6);
    ctx.strokeStyle = pal.plume || '#B8342A';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.quadraticCurveTo(-14 + sway * 0.35, -24, -22 + sway * 0.65, -13);
    ctx.stroke();
  } else if (id === 'licunxiao') {
    // 飞虎玄金盔 + 烈焰赤翎
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -6, 16.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-5, -24, 10, 8);
    ctx.fillStyle = pal.plume;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.quadraticCurveTo(-18 + sway * 0.4, -34, -30 + sway * 0.6, -16);
    ctx.lineTo(-8, -18);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'xuerengui') {
    // 白袍银龙束发冠 + 飘逸雪白双翎
    ctx.fillStyle = '#F2F8FC';
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -7, 15.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.quadraticCurveTo(-20 + sway * 0.5, -36, -42 + sway * 0.8, -14);
    ctx.stroke();
  } else if (id === 'yangzaixing') {
    // 血战红缨铁兜鍪 + 烈红长缨
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -6, 16, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.plume;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(-22 + sway * 0.5, -26);
    ctx.lineTo(-16 + sway * 0.4, -14);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'changyuchun') {
    // 大明鎏金凤翅盔 + 金焰顶缨
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-19, -5);
    ctx.lineTo(0, -25);
    ctx.lineTo(19, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-16, -9, 32, 4);
    ctx.fillStyle = pal.plume;
    ctx.beginPath();
    ctx.arc(0, -26, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'liguang') {
    // 西汉黑铁武弁 + 朱红侧缨
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.roundRect(-15, -20, 30, 15, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.plume;
    ctx.fillRect(-20, -17, 7, 11);
  } else if (id === 'zhaokuangyin') {
    // 北宋太祖明黄展脚帝冠（标志性长翅幞头）
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-14, -22, 28, 17, 6);
    ctx.fill();
    ctx.stroke();
    // Iconic Song dynasty horizontal winged hat pins (展脚)
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-34, -15, 68, 4);
  }

  // 高阶历史皮肤专属冠冕叠加（如关羽武圣帝王十二旒冕冠、凤冠、霸王双角冠等）
  if (!isGhost && pal && pal._skinIdx >= 2) {
    drawSkinCrownOverlay(ctx, id, pal, time);
  }

  ctx.restore();
}

function drawOffhandWeaponAtWrist(ctx, id, pal, extend, sway, time, weaponSkin = null) {
  const hasWSkin = !!(weaponSkin && weaponSkin.idx > 0);
  const accent = (hasWSkin && weaponSkin.blade) ? weaponSkin.blade : (pal.accent || '#E5BE6E');
  ctx.save();
  if (hasWSkin) {
    ctx.shadowColor = weaponSkin.edge || weaponSkin.aura || '#FFE28A';
    ctx.shadowBlur = weaponSkin.idx >= 2 ? 12 : 8;
  }
  if (id === 'mulan') {
    // 花弧双刃 · 副手柳叶弯刀（以手腕握心 (0,0) 为原点，彻底去除假悬浮袖口）
    ctx.fillStyle = '#3B2828';
    ctx.strokeStyle = '#181010';
    ctx.lineWidth = 1.3;
    ctx.fillRect(-11, -3.2, 13, 6.4);
    ctx.strokeRect(-11, -3.2, 13, 6.4);
    // 刀首青铜环 + 飘逸红绸刀穗
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-13.5, 0, 4.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = pal.trim || '#D93B33';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-17, 0);
    ctx.quadraticCurveTo(-28, Math.sin(time * 9) * 8, -38 + sway * 0.35, 9);
    ctx.stroke();
    // 鎏金曲护手
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(1, -9.5, 6.5, 19, 2.5);
    ctx.fill();
    ctx.strokeStyle = '#1E120C';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 弧形雪亮柳叶刀身
    const len = 78 + extend * 0.18;
    const bg = ctx.createLinearGradient(6, -14, len, 6);
    bg.addColorStop(0, '#CFC8C0');
    bg.addColorStop(0.55, '#FAF7F2');
    bg.addColorStop(1, hasWSkin && weaponSkin.edge ? weaponSkin.edge : '#FFD8D2');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#241416';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(6, -4.5);
    ctx.quadraticCurveTo(len * 0.56, -19, len, -3.5);
    ctx.quadraticCurveTo(len * 0.70, 7.5, 6, 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'qinqiong') {
    // 虎头鎏金双锏 · 副手重装四棱金锏（以手腕握心 (0,0) 为原点）
    ctx.fillStyle = '#2C1D14';
    ctx.strokeStyle = '#140D08';
    ctx.lineWidth = 1.3;
    ctx.fillRect(-12, -3.6, 13, 7.2);
    ctx.strokeRect(-12, -3.6, 13, 7.2);
    // 棱锥金锏首
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-12, -4.8);
    ctx.lineTo(-18, 0);
    ctx.lineTo(-12, 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 朱红鎏金虎头锏格
    ctx.fillStyle = '#B83428';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(0.5, -8.8, 8.5, 17.6, 2.5);
    ctx.fill();
    ctx.stroke();
    // 四棱凹槽鎏金重锏身
    const mLen = 74 + extend * 0.18;
    const mg = ctx.createLinearGradient(8, -7, 8 + mLen, 7);
    mg.addColorStop(0, '#B58428');
    mg.addColorStop(0.5, '#FFE07A');
    mg.addColorStop(1, '#FFF6D0');
    ctx.fillStyle = mg;
    ctx.strokeStyle = '#1E150A';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(8.5, -5.8);
    ctx.lineTo(8 + mLen - 5, -4.2);
    ctx.lineTo(8 + mLen, 0);
    ctx.lineTo(8 + mLen - 5, 4.2);
    ctx.lineTo(8.5, 5.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#8A5E18';
    ctx.lineWidth = 1.4;
    for (let rx = 22; rx <= mLen - 6; rx += 15) {
      ctx.beginPath();
      ctx.moveTo(rx, -5.2);
      ctx.lineTo(rx, 5.2);
      ctx.stroke();
    }
  } else if (id === 'licunxiao') {
    // 毕燕挝 · 副手寒铁飞燕利爪槊
    ctx.fillStyle = '#344658';
    ctx.strokeStyle = '#121820';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-13, -2.4, 34, 4.8);
    ctx.strokeRect(-13, -2.4, 34, 4.8);
    ctx.fillStyle = '#D8F2FF';
    ctx.beginPath();
    ctx.moveTo(20, -3.0);
    ctx.quadraticCurveTo(35, -11.5, 42, -2.6);
    ctx.lineTo(32, -0.8);
    ctx.lineTo(37, 6.8);
    ctx.quadraticCurveTo(26, 8.8, 20, 3.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawWeapon(ctx, id, pal, extend, time, sway, weaponSkin = null) {
  const hasWSkin = !!(weaponSkin && weaponSkin.idx > 0);
  pal = _toDarkGoldPalette(pal);
  if (hasWSkin) {
    pal = { ...pal, accent: weaponSkin.blade || pal.accent, glow: weaponSkin.edge || pal.glow };
  }
  ctx.save();
  ctx.translate(20 + extend * 0.55, 0);
  // 恢复厚重威严的古代冷兵器真实比例（彻底告别纵向压扁成细筷子的观感！）
  ctx.scale(0.96, 1.04);
  if (hasWSkin) {
    ctx.shadowColor = weaponSkin.edge || weaponSkin.aura || '#FFE28A';
    ctx.shadowBlur = weaponSkin.idx >= 2 ? 15 : 10;
  }

  if (id === 'xiangyu') {
    // 天龙破城戟: Heavy iron shaft, spiked butt-cap, dragon-maw collar, huge single axe-crescent blade + back spur
    // Heavy spiked butt-cap (霸王铁鐏)
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = '#14100E';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-54, -7);
    ctx.lineTo(-70, 0);
    ctx.lineTo(-54, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Thick dark-iron shaft with bronze reinforcement bands
    ctx.fillStyle = '#241C18';
    ctx.fillRect(-54, -5.0, 150, 10);
    ctx.strokeRect(-54, -5.0, 150, 10);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-20, -6.0, 8, 12);
    ctx.fillRect(36, -6.0, 8, 12);

    // Ornate gilded dragon-maw collar
    ctx.fillStyle = '#C89B42';
    ctx.beginPath();
    ctx.moveTo(80, -10);
    ctx.lineTo(106, -8.5);
    ctx.lineTo(110, 0);
    ctx.lineTo(106, 8.5);
    ctx.lineTo(80, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Huge asymmetric single axe-crescent blade (重斧月牙刃) with forged steel sheen
    const ag = ctx.createLinearGradient(76, -50, 112, -6);
    ag.addColorStop(0, '#36302C');
    ag.addColorStop(0.55, '#9A938A');
    ag.addColorStop(1, '#EAD6B8');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(98, -7);
    ctx.quadraticCurveTo(116, -32, 92, -52);
    ctx.quadraticCurveTo(74, -44, 68, -26);
    ctx.quadraticCurveTo(80, -22, 84, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Back armor-breaker spur
    ctx.fillStyle = '#847C74';
    ctx.beginPath();
    ctx.moveTo(88, 6.5);
    ctx.lineTo(74, 22);
    ctx.lineTo(96, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Broad heavy armor-piercing main spike
    const sg = ctx.createLinearGradient(104, -10, 162, 10);
    sg.addColorStop(0, '#5A534D');
    sg.addColorStop(0.6, '#C8C2BA');
    sg.addColorStop(1, '#FFF3DF');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(104, -9.5);
    ctx.lineTo(132, -6.5);
    ctx.lineTo(162, 0);
    ctx.lineTo(132, 6.5);
    ctx.lineTo(104, 9.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing center ridge
    ctx.strokeStyle = 'rgba(224, 112, 58, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(106, 0);
    ctx.lineTo(150, 0);
    ctx.stroke();

    // Tattered crimson war-pennant tassel
    ctx.fillStyle = '#9C2620';
    ctx.beginPath();
    ctx.moveTo(84, 8);
    ctx.quadraticCurveTo(74 + sway * 0.4, 22, 62 + sway * 0.7, 34);
    ctx.lineTo(76 + sway * 0.5, 27);
    ctx.lineTo(84 + sway * 0.3, 36);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'guanyu') {
    // 青龙偃月刀: 浑厚玄铁青龙重刀，鎏金缠丝握柄 + 古铜龙首吞口 + 霸气寒锋偃月弧刃
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = '#111C16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(-52, 0, 8, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 厚实玄青铁杆 + 鎏金缠丝握柄环
    const shG = ctx.createLinearGradient(-46, -5, -46, 5);
    shG.addColorStop(0, '#121E18');
    shG.addColorStop(0.5, '#345244');
    shG.addColorStop(1, '#0D1611');
    ctx.fillStyle = shG;
    ctx.fillRect(-46, -4.6, 128, 9.2);
    ctx.strokeRect(-46, -4.6, 128, 9.2);
    ctx.fillStyle = '#E0B45A';
    ctx.fillRect(-20, -5.5, 6.5, 11);
    ctx.fillRect(14, -5.5, 6.5, 11);
    ctx.fillRect(54, -5.5, 6.5, 11);

    // 精雕鎏金青龙吞口
    const drG = ctx.createLinearGradient(68, -12, 98, 12);
    drG.addColorStop(0, '#8A6420');
    drG.addColorStop(0.5, '#F0CA72');
    drG.addColorStop(1, '#684A16');
    ctx.fillStyle = drG;
    ctx.beginPath();
    ctx.moveTo(68, -10);
    ctx.lineTo(90, -13);
    ctx.lineTo(100, -2);
    ctx.lineTo(92, 10.5);
    ctx.lineTo(68, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#44FFB8';
    ctx.beginPath();
    ctx.arc(82, -4.5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // 霸气宽厚青龙偃月弧刃 + 龙爪倒钩 + 寒锋血槽
    const bg = ctx.createLinearGradient(88, -28, 166, 22);
    bg.addColorStop(0, '#223830');
    bg.addColorStop(0.42, '#6A9284');
    bg.addColorStop(0.76, '#D8EEE6');
    bg.addColorStop(1, '#F8FFFD');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(88, -9.5);
    ctx.quadraticCurveTo(118, -30, 144, -22);
    ctx.lineTo(136, -12.5);
    ctx.quadraticCurveTo(156, -8, 168, 7);
    ctx.quadraticCurveTo(130, 23, 88, 9.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#111C16';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Blood groove & luminous cold-steel edge gleam (血槽暗纹 + 寒锋线)
    ctx.strokeStyle = 'rgba(20, 42, 34, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(112, -2);
    ctx.quadraticCurveTo(142, -5, 166, 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(130, 245, 200, 0.78)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(108, 6);
    ctx.quadraticCurveTo(144, 15, 178, 5);
    ctx.stroke();

    // Flowing dark-crimson silk tassel
    ctx.fillStyle = '#9C2622';
    ctx.beginPath();
    ctx.moveTo(86, 8);
    ctx.quadraticCurveTo(72 + sway * 0.4, 24, 68 + sway * 0.8, 38);
    ctx.lineTo(80 + sway * 0.5, 29);
    ctx.lineTo(88 + sway * 0.3, 35);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'yuefei') {
    // 沥泉神枪: Silver-ash shaft, indigo wraps, silver lotus collar, slender diamond-ribbed silver blade + azure glow
    // Silver butt cap
    ctx.fillStyle = '#CBD3DB';
    ctx.strokeStyle = '#172330';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-66, -4.5, 10, 9);
    ctx.strokeRect(-66, -4.5, 10, 9);

    // Light ash wood shaft with indigo grip wrap
    ctx.fillStyle = '#6A5B4B';
    ctx.fillRect(-56, -3.5, 152, 7);
    ctx.strokeRect(-56, -3.5, 152, 7);
    ctx.fillStyle = '#1F3A56';
    for (let i = -30; i <= 18; i += 14) {
      ctx.fillRect(i, -4, 7, 8);
    }

    // Lotus silver collar (银莲吞口)
    ctx.fillStyle = '#E4ECF2';
    ctx.beginPath();
    ctx.moveTo(86, -8);
    ctx.lineTo(102, -5);
    ctx.lineTo(106, 0);
    ctx.lineTo(102, 5);
    ctx.lineTo(86, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Neat layered scarlet horsehair tassel (红缨)
    ctx.fillStyle = '#C9322C';
    ctx.beginPath();
    ctx.moveTo(92, -3);
    ctx.lineTo(74 + sway * 0.3, -17);
    ctx.lineTo(68 + sway * 0.35, 17);
    ctx.lineTo(92, 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#801D1A';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Slender diamond-ribbed Liquan silver spearhead
    const sg = ctx.createLinearGradient(102, -8, 168, 8);
    sg.addColorStop(0, '#A8C4DC');
    sg.addColorStop(0.55, '#F2F8FC');
    sg.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = sg;
    ctx.strokeStyle = '#1C3550';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(100, -9);
    ctx.lineTo(166, 0);
    ctx.lineTo(100, 9);
    ctx.lineTo(108, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crisp azure center rib
    ctx.strokeStyle = '#4A9EE6';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(108, 0);
    ctx.lineTo(160, 0);
    ctx.stroke();
  } else if (id === 'mulan') {
    // 花弧双刃 (Main-hand curved willow-leaf saber, paired with drawMulanOffhandBlade)
    ctx.fillStyle = '#3B2828';
    ctx.fillRect(-16, -4, 16, 8);
    // Bronze ring guard
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-18, 0, 5, 0, Math.PI * 2);
    ctx.stroke();
    // Curved guard crosspiece
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.roundRect(-3, -11, 8, 22, 3);
    ctx.fill();
    // Gleaming curved willow-leaf blade
    const bg = ctx.createLinearGradient(2, -16, 102, 8);
    bg.addColorStop(0, '#CFC8C0');
    bg.addColorStop(0.55, '#FAF7F2');
    bg.addColorStop(1, '#FFD9D4');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#26181A';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.quadraticCurveTo(56, -24, 102, -6);
    ctx.quadraticCurveTo(72, 9, 4, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Twin silk pommel ribbons
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.quadraticCurveTo(-36, Math.sin(time * 9) * 12, -48 + sway * 0.45, 14);
    ctx.stroke();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-22, 2);
    ctx.quadraticCurveTo(-32, Math.cos(time * 8) * 9, -44 + sway * 0.35, -10);
    ctx.stroke();
  } else if (id === 'lvbu') {
    // 方天画戟: Dark-violet painted shaft with gold spirals, ornate winged collar, oversized symmetric twin crescent blades + crimson streamers
    // Sharp spiked violet-gold butt cap
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = '#160F1A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-58, -5.5);
    ctx.lineTo(-74, 0);
    ctx.lineTo(-58, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dark violet painted shaft (画戟彩绘杆)
    ctx.fillStyle = '#2C1A33';
    ctx.fillRect(-58, -4.5, 162, 9);
    ctx.strokeRect(-58, -4.5, 162, 9);
    // Gold spiral bands
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.4;
    for (let sx = -38; sx <= 68; sx += 26) {
      ctx.beginPath();
      ctx.moveTo(sx, -4.5);
      ctx.lineTo(sx + 10, 4.5);
      ctx.stroke();
    }

    // Ornate winged gold beast collar
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = '#160F1A';
    ctx.lineWidth = 2;
    ctx.fillRect(88, -11, 20, 22);
    ctx.strokeRect(88, -11, 20, 22);

    // Oversized SYMMETRIC twin upturned crescent blades (双月牙戟耳)
    const cg = ctx.createLinearGradient(76, -54, 114, 54);
    cg.addColorStop(0, '#FF7690');
    cg.addColorStop(0.35, '#EFE6F5');
    cg.addColorStop(0.65, '#EFE6F5');
    cg.addColorStop(1, '#FF7690');
    ctx.fillStyle = cg;
    // Upper crescent
    ctx.beginPath();
    ctx.moveTo(100, -8);
    ctx.quadraticCurveTo(118, -46, 76, -54);
    ctx.quadraticCurveTo(96, -28, 86, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Lower crescent
    ctx.beginPath();
    ctx.moveTo(100, 8);
    ctx.quadraticCurveTo(118, 46, 76, 54);
    ctx.quadraticCurveTo(96, 28, 86, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Long slender needle-sharp central spearhead
    ctx.fillStyle = '#FFF5FA';
    ctx.beginPath();
    ctx.moveTo(106, -9);
    ctx.lineTo(172, 0);
    ctx.lineTo(106, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FF385C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(108, 0);
    ctx.lineTo(164, 0);
    ctx.stroke();

    // Twin sweeping crimson-purple streamers
    ctx.strokeStyle = '#E03B5A';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(90, -8);
    ctx.quadraticCurveTo(60 + sway * 0.5, -24 + Math.sin(time * 9) * 6, 40 + sway * 0.9, -14);
    ctx.moveTo(90, 8);
    ctx.quadraticCurveTo(60 + sway * 0.5, 24 - Math.sin(time * 9) * 6, 40 + sway * 0.9, 18);
    ctx.stroke();
  } else if (id === 'huoqubing') {
    // 汉环首长矛: Extra-long black-lacquer Han lance, prominent large golden ring pommel, golden tiger crossbar, fluttering swallowtail cavalry pennant!
    // Prominent large golden ring-pommel (汉环首) + red silk lanyard
    ctx.strokeStyle = '#D93B2B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-74, 0);
    ctx.quadraticCurveTo(-86, Math.sin(time * 10) * 9, -98 + sway * 0.4, 8);
    ctx.stroke();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(-67, 0, 8.5, 0, Math.PI * 2);
    ctx.stroke();

    // Extra-long black-lacquer Han cavalry shaft
    ctx.fillStyle = '#241B18';
    ctx.strokeStyle = '#120E0C';
    ctx.lineWidth = 1.8;
    ctx.fillRect(-58, -3.5, 162, 7);
    ctx.strokeRect(-58, -3.5, 162, 7);
    // Gold Han trim bands
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-10, -4.2, 6, 8.4);
    ctx.fillRect(46, -4.2, 6, 8.4);

    // Golden winged tiger-guard crossbar (汉虎符格)
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = '#15100E';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(94, -15);
    ctx.lineTo(106, -6);
    ctx.lineTo(106, 6);
    ctx.lineTo(94, 15);
    ctx.lineTo(98, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fluttering Western Han crimson-gold cavalry swallowtail pennant (汉骑燕尾小旗)!
    const pf = Math.sin(time * 11) * 5;
    ctx.fillStyle = '#B82A24';
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(94, 4);
    ctx.lineTo(54 + sway * 0.65, 22 + pf);
    ctx.lineTo(66 + sway * 0.5, 14 + pf * 0.6);
    ctx.lineTo(52 + sway * 0.6, 36 + pf);
    ctx.lineTo(92, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Long slender hexagonal Han cavalry lance blade
    const hg = ctx.createLinearGradient(102, -9, 174, 9);
    hg.addColorStop(0, '#C7A266');
    hg.addColorStop(0.55, '#FBF3E4');
    hg.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = hg;
    ctx.strokeStyle = '#7A201A';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(102, -9);
    ctx.lineTo(138, -7);
    ctx.lineTo(174, 0);
    ctx.lineTo(138, 7);
    ctx.lineTo(102, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Blazing gold center edge
    ctx.strokeStyle = '#FF9E36';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(106, 0);
    ctx.lineTo(166, 0);
    ctx.stroke();
  } else if (id === 'baiqi') {
    // 玄铁重剑: Colossal broad slab greatsword, horned Qin bronze T-guard, notched dark-obsidian edges, glowing crimson rune fuller
    // Two-handed wrapped hilt + heavy pommel
    ctx.fillStyle = '#381B1B';
    ctx.strokeStyle = '#121012';
    ctx.lineWidth = 2;
    ctx.fillRect(-34, -5.5, 28, 11);
    ctx.strokeRect(-34, -5.5, 28, 11);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(-38, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Heavy horned Qin bronze T-guard
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(-8, -22);
    ctx.lineTo(6, -15);
    ctx.lineTo(6, 15);
    ctx.lineTo(-8, 22);
    ctx.lineTo(-2, 11);
    ctx.lineTo(-2, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Colossal stepped obsidian heavy blade
    const sg = ctx.createLinearGradient(4, -16, 146, 16);
    sg.addColorStop(0, '#1B191E');
    sg.addColorStop(0.55, '#343038');
    sg.addColorStop(1, '#582024');
    ctx.fillStyle = sg;
    ctx.strokeStyle = '#E03434';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(4, -15);
    ctx.lineTo(44, -13);
    ctx.lineTo(50, -16); // menacing Qin blade notch
    ctx.lineTo(118, -12);
    ctx.lineTo(144, 0);
    ctx.lineTo(118, 12);
    ctx.lineTo(50, 16);
    ctx.lineTo(44, 13);
    ctx.lineTo(4, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing crimson blood-groove runes (血槽秦篆)
    const pulse = 0.65 + Math.sin(time * 9) * 0.35;
    ctx.strokeStyle = `rgba(255, 64, 64, ${pulse})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(122, 0);
    ctx.stroke();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.6;
    for (let rx = 24; rx <= 96; rx += 24) {
      ctx.beginPath();
      ctx.moveTo(rx, -6);
      ctx.lineTo(rx + 6, 0);
      ctx.lineTo(rx, 6);
      ctx.stroke();
    }
  } else if (id === 'muguiying') {
    // 梨花红缨枪: Ivory-crimson banded shaft, ornate golden phoenix-wing guard, flared petal-shaped blade, lush blooming pink tassel + orbiting petals
    // Gold rounded butt cap
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = '#241418';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-62, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ivory-and-crimson banded shaft
    ctx.fillStyle = '#EFE3D0';
    ctx.fillRect(-58, -3.5, 150, 7);
    ctx.strokeRect(-58, -3.5, 150, 7);
    ctx.fillStyle = '#9E2A32';
    for (let bx = -42; bx <= 54; bx += 24) {
      ctx.fillRect(bx, -3.8, 10, 7.6);
    }

    // Ornate golden phoenix-wing guard (金凤翅护格)
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(86, -4);
    ctx.quadraticCurveTo(96, -20, 78, -22);
    ctx.quadraticCurveTo(92, -10, 96, -4);
    ctx.lineTo(96, 4);
    ctx.quadraticCurveTo(92, 10, 78, 22);
    ctx.quadraticCurveTo(96, 20, 86, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lush blooming double-layer pink-crimson tassel (盛放桃红双层缨)
    ctx.fillStyle = '#D93B62';
    ctx.beginPath();
    ctx.moveTo(92, -3);
    ctx.quadraticCurveTo(72 + sway * 0.3, -24, 62 + sway * 0.5, -14);
    ctx.lineTo(58 + sway * 0.5, 14);
    ctx.quadraticCurveTo(72 + sway * 0.3, 24, 92, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FF8DA8';
    ctx.beginPath();
    ctx.moveTo(90, -2);
    ctx.lineTo(68 + sway * 0.35, -14);
    ctx.lineTo(66 + sway * 0.35, 12);
    ctx.lineTo(90, 2);
    ctx.closePath();
    ctx.fill();

    // Distinctive flared pear-blossom petal-shaped spearhead (梨花瓣形枪锋)
    const pg = ctx.createLinearGradient(94, -10, 160, 10);
    pg.addColorStop(0, '#FFE0E8');
    pg.addColorStop(0.55, '#FFFFFF');
    pg.addColorStop(1, '#FFC4D4');
    ctx.fillStyle = pg;
    ctx.strokeStyle = '#9E2A32';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(94, -6);
    ctx.quadraticCurveTo(122, -15, 158, 0);
    ctx.quadraticCurveTo(122, 15, 94, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#F05E7C';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(98, 0);
    ctx.lineTo(152, 0);
    ctx.stroke();

    // Two delicate orbiting pear-blossom petals near the spearhead
    for (let k = 0; k < 2; k++) {
      const ang = time * 4 + k * Math.PI;
      const px = 128 + Math.cos(ang) * 18;
      const py = Math.sin(ang) * 12;
      ctx.fillStyle = 'rgba(255, 182, 200, 0.9)';
      ctx.beginPath();
      ctx.ellipse(px, py, 4.5, 2.5, ang, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'qinqiong') {
    // 虎头鎏金双锏 (Main-hand heavy fluted golden mace, paired with drawQinqiongOffhandMace)
    ctx.fillStyle = '#38261A';
    ctx.fillRect(-16, -4.5, 16, 9);
    // Red silk pommel tassel
    ctx.strokeStyle = '#D93B2B';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.quadraticCurveTo(-30, Math.sin(time * 9) * 10, -40 + sway * 0.4, 12);
    ctx.stroke();
    // Tiger-head bronze knuckle guard
    ctx.fillStyle = '#B83428';
    ctx.strokeStyle = '#1E150A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-2, -12, 12, 24, 3);
    ctx.fill();
    ctx.stroke();
    // Thick octagonal fluted gilded mace rod (鎏金虎头锏)
    const mg = ctx.createLinearGradient(10, -10, 118, 10);
    mg.addColorStop(0, '#B58428');
    mg.addColorStop(0.55, '#FFE07A');
    mg.addColorStop(1, '#FFF9DC');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.roundRect(10, -8, 102, 16, 3);
    ctx.fill();
    ctx.stroke();
    // Thunder-gold ribbed ridges
    ctx.strokeStyle = '#8A5E18';
    ctx.lineWidth = 2;
    for (let rx = 28; rx <= 96; rx += 18) {
      ctx.beginPath();
      ctx.moveTo(rx, -8);
      ctx.lineTo(rx, 8);
      ctx.stroke();
    }
    ctx.strokeStyle = '#FFF7CC';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, -3);
    ctx.lineTo(106, -3);
    ctx.stroke();
  } else if (id === 'xinqiji') {
    // 龙泉长剑: Sleek Southern Song double-edged straight sword with cloud-scroll guard, jade pommel & warm lantern-amber tassel
    ctx.fillStyle = '#1E404A';
    ctx.fillRect(-24, -4, 22, 8);
    // Amber lantern tassel fluttering from pommel (挑灯暖焰剑穗)
    ctx.strokeStyle = '#E88A38';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-28, 0);
    ctx.quadraticCurveTo(-40, Math.sin(time * 9) * 11, -54 + sway * 0.5, 14);
    ctx.stroke();
    // Jade ring pommel
    ctx.fillStyle = '#38B6A8';
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-26, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Cloud-scroll gilded guard (祥云鎏金护格)
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = '#122026';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -15);
    ctx.quadraticCurveTo(8, -11, 6, 0);
    ctx.quadraticCurveTo(8, 11, -4, 15);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Long gleaming cyan-silver double-edged Longquan blade
    const lg = ctx.createLinearGradient(4, -9, 156, 9);
    lg.addColorStop(0, '#8AD0C8');
    lg.addColorStop(0.55, '#F4FCFB');
    lg.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = lg;
    ctx.strokeStyle = '#163038';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(4, -7.5);
    ctx.lineTo(132, -5.5);
    ctx.lineTo(156, 0);
    ctx.lineTo(132, 5.5);
    ctx.lineTo(4, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Luminous jade-gold center spine
    ctx.strokeStyle = '#38B6A8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(146, 0);
    ctx.stroke();
  } else if (id === 'hanxin') {
    // 楚汉令旗剑: Sleek Han bronze-gold commander's Jian sword + fluttering jade-gold command pennant
    ctx.fillStyle = '#1E3B4A';
    ctx.fillRect(-20, -4, 18, 8);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(-23, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Fluttering Han command pennant behind the hilt
    const pf = Math.sin(time * 9) * 6;
    ctx.fillStyle = '#4EC4D8';
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2, 4);
    ctx.lineTo(-42 + sway * 0.6, 22 + pf);
    ctx.lineTo(-32 + sway * 0.5, 14 + pf * 0.6);
    ctx.lineTo(-48 + sway * 0.7, 34 + pf);
    ctx.lineTo(-2, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Han bronze winged crossguard
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = '#102028';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-4, -14, 10, 28, 3);
    ctx.fill();
    ctx.stroke();
    // Double-edged straight imperial Jian blade with glowing cyan center fuller
    const jg = ctx.createLinearGradient(6, -8, 126, 8);
    jg.addColorStop(0, '#9AD0DA');
    jg.addColorStop(0.55, '#F2FCFE');
    jg.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = jg;
    ctx.beginPath();
    ctx.moveTo(6, -7);
    ctx.lineTo(106, -5);
    ctx.lineTo(126, 0);
    ctx.lineTo(106, 5);
    ctx.lineTo(6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#4EC4D8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(116, 0);
    ctx.stroke();
  } else if (id === 'qijiguang') {
    // 戚家倭刀/苗刀: 修长冷冽玄钢长刀，鎏金雕纹圆锷 + 暗钢血槽脊 + 银白寒刃
    ctx.fillStyle = '#18202C';
    ctx.strokeStyle = '#0D1218';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-36, -3.4, 36, 6.8);
    ctx.strokeRect(-36, -3.4, 36, 6.8);
    ctx.fillStyle = '#CFA24E';
    for (let hx = -30; hx <= -8; hx += 9) {
      ctx.fillRect(hx, -3.4, 3.2, 6.8);
    }
    // 鎏金圆锷护手
    ctx.fillStyle = '#CFA24E';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.2, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // 修长玄钢苗刀弧刃（告别宽胖白片）
    const og = ctx.createLinearGradient(4, -12, 158, 6);
    og.addColorStop(0, '#3C4858');
    og.addColorStop(0.55, '#AEB8C6');
    og.addColorStop(1, '#F2F7FC');
    ctx.fillStyle = og;
    ctx.strokeStyle = '#121822';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4, -3.6);
    ctx.quadraticCurveTo(86, -11.5, 160, -13);
    ctx.lineTo(150, -4.5);
    ctx.quadraticCurveTo(86, -2.5, 4, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 刃口烧刃寒芒线
    ctx.strokeStyle = 'rgba(246, 224, 174, 0.82)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(14, 1.8);
    ctx.quadraticCurveTo(88, -3.2, 154, -9.5);
    ctx.stroke();
  } else if (id === 'licunxiao') {
    // 禹王槊：粗黑精铁重杆 + 霸道鎏金狼牙巨槊头
    ctx.fillStyle = '#2B201A';
    ctx.strokeStyle = '#120C08';
    ctx.lineWidth = 2.2;
    ctx.fillRect(-38, -4.5, 132, 9);
    ctx.strokeRect(-38, -4.5, 132, 9);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.ellipse(96, 0, 14, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Sharp spear spike & side fangs
    ctx.fillStyle = '#F2F6FA';
    ctx.beginPath();
    ctx.moveTo(106, -9); ctx.lineTo(156, 0); ctx.lineTo(106, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'xuerengui') {
    // 白银方天画戟：银杆双月寒锋 + 冰蓝流苏
    ctx.fillStyle = '#B8C8D8';
    ctx.strokeStyle = '#141C24';
    ctx.lineWidth = 2;
    ctx.fillRect(-36, -3.5, 142, 7);
    ctx.strokeRect(-36, -3.5, 142, 7);
    ctx.fillStyle = '#F6FBFF';
    ctx.beginPath();
    ctx.moveTo(102, -5); ctx.lineTo(162, 0); ctx.lineTo(102, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Twin silver crescent blades
    ctx.fillStyle = '#D8F2FF';
    ctx.beginPath();
    ctx.arc(104, -14, 15, 0.2, Math.PI * 0.9);
    ctx.arc(104, 14, 15, -Math.PI * 0.9, -0.2);
    ctx.fill();
    ctx.stroke();
  } else if (id === 'yangzaixing') {
    // 血战铁枪：玄铁长杆 + 猩红双缨 + 寒铁锐枪头
    ctx.fillStyle = '#38221E';
    ctx.strokeStyle = '#160C0A';
    ctx.lineWidth = 2;
    ctx.fillRect(-36, -3.5, 136, 7);
    ctx.strokeRect(-36, -3.5, 136, 7);
    // Fiery crimson tassel
    ctx.fillStyle = '#E02820';
    ctx.beginPath();
    ctx.moveTo(96, 0); ctx.lineTo(74, 16 + sway * 0.3); ctx.lineTo(88, 12); ctx.lineTo(76, -15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F0F4F8';
    ctx.beginPath();
    ctx.moveTo(98, -7); ctx.lineTo(160, 0); ctx.lineTo(98, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'changyuchun') {
    // 虎头湛金枪：鎏金长杆 + 虎首吞口 + 炽金宽枪锋
    ctx.fillStyle = '#B88424';
    ctx.strokeStyle = '#1C1208';
    ctx.lineWidth = 2.2;
    ctx.fillRect(-38, -4, 134, 8);
    ctx.strokeRect(-38, -4, 134, 8);
    // Golden tiger head collar
    ctx.fillStyle = '#FFE074';
    ctx.beginPath();
    ctx.roundRect(88, -10, 18, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF5CC';
    ctx.beginPath();
    ctx.moveTo(104, -8); ctx.lineTo(164, 0); ctx.lineTo(104, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'liguang') {
    // 射石神弓：大汉雕金反曲强弓 + 蓄满弦上的金羽破石箭
    ctx.strokeStyle = '#D49E36';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(26, -56);
    ctx.quadraticCurveTo(82, -26, 74, 0);
    ctx.quadraticCurveTo(82, 26, 26, 56);
    ctx.stroke();
    // Bowstring
    ctx.strokeStyle = '#F5ECD8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(26, -54);
    ctx.lineTo(14, 0);
    ctx.lineTo(26, 54);
    ctx.stroke();
    // Nocked golden arrow
    ctx.strokeStyle = '#FFE488';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(126, 0);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(118, -6); ctx.lineTo(140, 0); ctx.lineTo(118, 6);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'zhaokuangyin') {
    // 盘龙金棍：明黄鎏金齐眉长棍 + 两端金龙环箍
    const sg = ctx.createLinearGradient(-42, -5, 146, 5);
    sg.addColorStop(0, '#B87818');
    sg.addColorStop(0.5, '#FFF098');
    sg.addColorStop(1, '#D49222');
    ctx.fillStyle = sg;
    ctx.strokeStyle = '#1E1408';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-42, -5.5, 188, 11, 5);
    ctx.fill();
    ctx.stroke();
    // Coiled golden dragon bands along staff
    ctx.fillStyle = '#C82B22';
    for (const bx of [-24, 18, 62, 108, 134]) {
      ctx.fillRect(bx, -6.5, 7, 13);
    }
  }

  // Weapon Skin Enchantment Overlay (glint sweep + elemental aura particles!)
  if (hasWSkin) {
    ctx.save();
    ctx.shadowBlur = 0;
    const edgeCol = weaponSkin.edge || '#FFE68A';
    const bladeCol = weaponSkin.blade || '#FFFFFF';
    // Sweeping elemental glint along blade
    const sweepX = 24 + ((time * 130) % 130);
    const gg = ctx.createLinearGradient(sweepX - 28, -14, sweepX + 28, 14);
    gg.addColorStop(0, 'rgba(255,255,255,0)');
    gg.addColorStop(0.5, bladeCol);
    gg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = gg;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(Math.max(12, sweepX - 26), -4);
    ctx.lineTo(Math.min(156, sweepX + 26), -4);
    ctx.stroke();

    // Floating elemental motes around weapon blade
    const moteCount = weaponSkin.idx >= 2 ? 7 : 4;
    for (let i = 0; i < moteCount; i++) {
      const ph = time * (2.6 + (i % 3) * 0.7) + i * 1.45;
      const mx = 22 + ((i * 23 + time * 36) % 128);
      const my = Math.sin(ph) * (12 + (i % 3) * 5) - 4;
      const sz = 2.2 + (i % 2) * 1.4;
      ctx.globalAlpha = 0.45 + 0.45 * Math.abs(Math.sin(ph));
      ctx.fillStyle = i % 2 === 0 ? edgeCol : bladeCol;
      if (weaponSkin.spark === 'frost' || weaponSkin.spark === 'jade') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ph);
        ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(mx, my, sz, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  ctx.restore();
}

// Enlarged floating pedestal showcase for the Skin Gallery "Weapon" tab
function drawWeaponShowcase(ctx, id, pal, weaponSkin, cx, cy, scale, time) {
  ctx.save();
  const floatY = Math.sin(time * 2.6) * 8;
  const tilt = -0.34 + Math.sin(time * 1.4) * 0.045;
  ctx.translate(cx, cy + floatY);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  // Center weapon visually around x=48 along its axis
  ctx.translate(-52, 0);
  drawWeapon(ctx, id, pal, 0, time, Math.sin(time * 3) * 4, weaponSkin);
  ctx.restore();
}

function drawSlashArc(ctx, arc) {
  const ratio = Math.max(0, arc.life / arc.maxLife);
  ctx.save();
  ctx.translate(arc.x, arc.y);
  ctx.scale(arc.facing, 1);
  ctx.globalAlpha = ratio * 0.94;

  if (arc.kind === 'fistBurst') {
    // 专属拳法罡气冲击波（太祖长拳 / 戚家拳经 / 岳家崩拳 / 霸王重铁拳）：立体拳印轮廓 + 多重音爆环 + 破空拳风！
    const prog = 1 - ratio;
    const travel = arc.radius * (0.28 + prog * 0.78);
    const ang = arc.startAngle || 0;
    ctx.rotate(ang);
    // 1. 破空拳风锥状高速气流线
    ctx.strokeStyle = arc.color || '#FFE26A';
    ctx.lineWidth = Math.max(2, 4.5 * ratio);
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const ly = i * (arc.thickness * 0.28);
      ctx.beginPath();
      ctx.moveTo(travel * 0.12, ly * 0.55);
      ctx.lineTo(travel * 0.92, ly);
      ctx.stroke();
    }
    // 2. 音爆双层冲击圆环（垂直于出拳方向的椭圆波纹）
    ctx.strokeStyle = arc.accent || '#FFFDF0';
    ctx.lineWidth = Math.max(2.5, 6 * ratio);
    ctx.beginPath();
    ctx.ellipse(travel * 0.58, 0, 12 + prog * 14, arc.thickness * (0.62 + prog * 0.48), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = arc.color || '#FFE26A';
    ctx.lineWidth = Math.max(1.8, 3.5 * ratio);
    ctx.beginPath();
    ctx.ellipse(travel * 0.86, 0, 9 + prog * 10, arc.thickness * (0.42 + prog * 0.36), 0, 0, Math.PI * 2);
    ctx.stroke();
    // 3. 立体鎏金巨型拳印核心（带四指节沟槽与拇指扣压造型，一眼认出是拳！）
    const fw = Math.max(26, arc.thickness * 0.95) * (0.85 + prog * 0.42);
    const fh = fw * 0.78;
    ctx.save();
    ctx.translate(travel, 0);
    const fg = ctx.createRadialGradient(fw * 0.16, 0, 2, 0, 0, fw * 0.82);
    fg.addColorStop(0, '#FFFFFF');
    fg.addColorStop(0.45, arc.color || '#FFE26A');
    fg.addColorStop(1, 'rgba(232, 130, 32, 0.12)');
    ctx.fillStyle = fg;
    ctx.strokeStyle = '#FFF9DF';
    ctx.lineWidth = 2.6 * ratio + 0.8;
    ctx.beginPath();
    ctx.roundRect(-fw * 0.55, -fh * 0.5, fw, fh, fh * 0.34);
    ctx.fill();
    ctx.stroke();
    // 四指指节棱线与拇指横扣线，清晰构成铁拳轮廓
    ctx.strokeStyle = 'rgba(120, 62, 12, 0.65)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(fw * 0.14, -fh * 0.42); ctx.lineTo(fw * 0.14, fh * 0.38);
    ctx.moveTo(-fw * 0.08, -fh * 0.42); ctx.lineTo(-fw * 0.08, fh * 0.38);
    ctx.moveTo(-fw * 0.28, -fh * 0.42); ctx.lineTo(-fw * 0.28, fh * 0.38);
    ctx.moveTo(-fw * 0.38, fh * 0.12); ctx.quadraticCurveTo(fw * 0.02, fh * 0.26, fw * 0.28, fh * 0.06);
    ctx.stroke();
    ctx.restore();
  } else if (arc.kind === 'kickArc') {
    // 专属腿法月牙腿罡（旋风腿 / 高鞭腿 / 铁靴正蹬 / 腾空飞膝）：双层弧形气流腿风 + 战靴破风尾纹！
    const prog = 1 - ratio;
    const r = arc.radius * (0.90 + prog * 0.22);
    const isLinearPush = Math.abs(arc.endAngle - arc.startAngle) < 0.85;
    if (isLinearPush) {
      // 霸王/鸳鸯正蹬：向前迸发双层弧形冲击气盾 + 笔直破风尾流
      const pushX = r * (0.35 + prog * 0.65);
      ctx.strokeStyle = arc.color || '#FFE484';
      ctx.lineWidth = Math.max(4, arc.thickness * 0.52 * ratio);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(pushX - 28, 0, 44 + prog * 18, -0.92, 0.92);
      ctx.stroke();
      ctx.strokeStyle = arc.accent || '#FFFFFF';
      ctx.lineWidth = Math.max(2, arc.thickness * 0.22 * ratio);
      ctx.beginPath();
      ctx.arc(pushX - 18, 0, 36 + prog * 14, -0.78, 0.78);
      ctx.stroke();
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(10, k * 14);
        ctx.lineTo(pushX + 12, k * 10);
        ctx.stroke();
      }
    } else {
      // 高鞭腿 / 旋风腿 / 飞膝：凌厉宽幅双层月牙腿风扫影！
      const ccw = arc.startAngle > arc.endAngle;
      ctx.strokeStyle = arc.color || '#FFE484';
      ctx.lineWidth = Math.max(5, arc.thickness * 0.85 * ratio);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r, arc.startAngle, arc.endAngle, ccw);
      ctx.stroke();
      // 内层白金风涡细弧
      ctx.strokeStyle = arc.accent || '#FFFFFF';
      ctx.lineWidth = Math.max(2.5, arc.thickness * 0.34 * ratio);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, arc.startAngle, arc.endAngle, ccw);
      ctx.stroke();
      // 外缘破风气丝
      ctx.globalAlpha = ratio * 0.55;
      ctx.lineWidth = Math.max(1.5, 3 * ratio);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.09, arc.startAngle, arc.endAngle, ccw);
      ctx.stroke();
    }
  } else if (arc.kind === 'thrust') {
    const len = arc.radius * (1.25 - ratio * 0.25);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, arc.color);
    g.addColorStop(1, '#FFF9E6');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -arc.thickness * 0.4 * ratio);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, arc.thickness * 0.4 * ratio);
    ctx.closePath();
    ctx.fill();
  } else if (arc.kind === 'cross') {
    const r = arc.radius * (1.1 - ratio * 0.15);
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = arc.thickness * ratio * 0.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, -r * 0.6);
    ctx.lineTo(r * 0.75, r * 0.6);
    ctx.moveTo(-r * 0.75, r * 0.6);
    ctx.lineTo(r * 0.75, -r * 0.6);
    ctx.stroke();
    ctx.strokeStyle = '#FFF6DE';
    ctx.lineWidth = arc.thickness * ratio * 0.22;
    ctx.stroke();
  } else if (arc.kind === 'halberdWhirl') {
    // 项羽: double concentric heavy tyrant axe-crescent cyclone
    const r = arc.radius * (1.12 - ratio * 0.18);
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = arc.thickness * ratio;
    ctx.beginPath();
    ctx.arc(0, 0, r, -2.0, 1.35);
    ctx.stroke();
    ctx.strokeStyle = arc.accent || '#F7D060';
    ctx.lineWidth = Math.max(3, arc.thickness * ratio * 0.42);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0.8, -2.4, true);
    ctx.stroke();
    // Heavy crescent axe-head flare at arc tip
    ctx.fillStyle = '#FFF0C2';
    ctx.beginPath();
    ctx.ellipse(r * Math.cos(1.35), r * Math.sin(1.35), 22 * ratio, 12 * ratio, 1.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (arc.kind === 'moonCross') {
    // 花木兰: razor silver-crimson eclipse ring + twin-blade star cross
    const r = arc.radius * (1.12 - ratio * 0.16);
    ctx.strokeStyle = 'rgba(255, 244, 232, 0.72)';
    ctx.lineWidth = Math.max(2, 6 * ratio);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = arc.thickness * ratio * 0.65;
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, -r * 0.56);
    ctx.lineTo(r * 0.92, r * 0.56);
    ctx.moveTo(-r * 0.92, r * 0.56);
    ctx.lineTo(r * 0.92, -r * 0.56);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(2, arc.thickness * ratio * 0.22);
    ctx.stroke();
  } else if (arc.kind === 'lightningHalberd') {
    // 吕布: twin-crescent magenta-violet slash with crackling jagged thunderbolts
    const r = arc.radius * (1.08 - ratio * 0.12);
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = arc.thickness * ratio;
    ctx.beginPath();
    ctx.arc(0, 0, r, arc.startAngle, arc.endAngle, arc.startAngle > arc.endAngle);
    ctx.stroke();
    // Crackling lightning bolts radiating from the arc
    ctx.strokeStyle = '#FFE88A';
    ctx.lineWidth = Math.max(2, 5 * ratio);
    for (let i = 0; i < 4; i++) {
      const a = arc.startAngle + (arc.endAngle - arc.startAngle) * (i / 3);
      const bx = Math.cos(a) * r;
      const by = Math.sin(a) * r;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + (i % 2 === 0 ? 18 : -18), by - 26);
      ctx.lineTo(bx + (i % 2 === 0 ? -10 : 12), by - 48);
      ctx.lineTo(bx + (i % 2 === 0 ? 22 : -22), by - 76);
      ctx.stroke();
    }
  } else if (arc.kind === 'bloodPillar') {
    // 白起: towering vertical obsidian-crimson Qin greatsword pillar erupting from ground!
    const h = arc.radius * (1.15 - ratio * 0.12);
    const w = arc.thickness * ratio * 1.1;
    const pg = ctx.createLinearGradient(0, -h, 0, 20);
    pg.addColorStop(0, 'rgba(230, 46, 46, 0)');
    pg.addColorStop(0.28, '#FF3B3B');
    pg.addColorStop(0.65, '#3A1216');
    pg.addColorStop(1, '#FF6848');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(-w * 0.55, 20);
    ctx.lineTo(-w * 0.42, -h * 0.82);
    ctx.lineTo(0, -h);
    ctx.lineTo(w * 0.42, -h * 0.82);
    ctx.lineTo(w * 0.55, 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#E8B84A';
    ctx.lineWidth = 3 * ratio;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, -h * 0.9);
    ctx.stroke();
  } else if (arc.kind === 'thunderRing') {
    // 秦琼: golden door-god ward seal + radial thunderbolts
    const r = arc.radius * (1.15 - ratio * 0.25);
    ctx.strokeStyle = '#FFD04A';
    ctx.lineWidth = Math.max(3, 10 * ratio);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(2, 4 * ratio);
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r * 0.55, Math.sin(ang) * r * 0.55);
      ctx.lineTo(Math.cos(ang + 0.12) * r * 0.82, Math.sin(ang + 0.12) * r * 0.82);
      ctx.lineTo(Math.cos(ang) * r * 1.15, Math.sin(ang) * r * 1.15);
      ctx.stroke();
    }
  } else if (arc.kind === 'tacticalArray') {
    // 韩信: rotating jade-gold strategist array pillar & geometric diamond sigil
    const r = arc.radius * (1.1 - ratio * 0.15);
    const w = arc.thickness * ratio * 0.9;
    const g = ctx.createLinearGradient(0, -r, 0, 20);
    g.addColorStop(0, 'rgba(78, 196, 216, 0)');
    g.addColorStop(0.5, '#4EC4D8');
    g.addColorStop(1, '#FFF4C8');
    ctx.fillStyle = g;
    ctx.fillRect(-w * 0.5, -r, w, r + 20);
    ctx.strokeStyle = '#E0B24C';
    ctx.lineWidth = 3.5 * ratio;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.6);
    ctx.lineTo(w * 1.2, -r * 0.42);
    ctx.lineTo(0, -r * 0.24);
    ctx.lineTo(-w * 1.2, -r * 0.42);
    ctx.closePath();
    ctx.stroke();
  } else {
    // Tapered ink brush slash arc
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = arc.thickness * ratio;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, arc.radius, arc.startAngle, arc.endAngle, arc.startAngle > arc.endAngle);
    ctx.stroke();

    ctx.strokeStyle = arc.accent || '#FFF6DE';
    ctx.lineWidth = Math.max(2, arc.thickness * ratio * 0.3);
    ctx.beginPath();
    ctx.arc(0, 0, arc.radius + 3, arc.startAngle, arc.endAngle, arc.startAngle > arc.endAngle);
    ctx.stroke();
  }

  ctx.restore();
}

function drawProjectile(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const facing = p.vx >= 0 ? 1 : -1;
  ctx.scale(facing, 1);

  if (p.kind === 'dragonWave') {
    // 青龙啸天: undulating serpentine jade dragon head + flowing energy spine + golden crest
    const wave = Math.sin(time * 20) * 14;
    const g = ctx.createLinearGradient(-p.w * 0.65, 0, p.w * 0.55, 0);
    g.addColorStop(0, 'rgba(34, 199, 142, 0)');
    g.addColorStop(0.4, p.color);
    g.addColorStop(0.85, '#9AFCD6');
    g.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.65, -p.h * 0.50);
    ctx.quadraticCurveTo(p.w * 0.72, wave, -p.w * 0.65, p.h * 0.50);
    ctx.quadraticCurveTo(p.w * 0.08, wave * 0.4, -p.w * 0.65, -p.h * 0.50);
    ctx.closePath();
    ctx.fill();

    // Flowing jade dragon spine ribbons
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 4.5;
    for (let s = -1; s <= 1; s++) {
      ctx.beginPath();
      ctx.moveTo(-p.w * 0.72, s * 28);
      ctx.bezierCurveTo(-p.w * 0.25, s * 44 + wave, p.w * 0.12, s * 14 - wave, p.w * 0.48, wave * 0.25);
      ctx.stroke();
    }
    // Dragon eye glint
    ctx.fillStyle = '#FFE98A';
    ctx.beginPath();
    ctx.arc(p.w * 0.22, -16 + wave * 0.2, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'spearBeam') {
    // 怒发冲冠: blazing crimson-azure piercing storm lance with shock cones
    const pulse = 1 + Math.sin(time * 32) * 0.12;
    const g = ctx.createLinearGradient(-p.w * 0.7, 0, p.w * 0.6, 0);
    g.addColorStop(0, 'rgba(59, 126, 192, 0)');
    g.addColorStop(0.45, p.color);
    g.addColorStop(0.8, '#E85348');
    g.addColorStop(1, '#FFFDF0');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.7, -38 * pulse);
    ctx.lineTo(p.w * 0.58, 0);
    ctx.lineTo(-p.w * 0.7, 38 * pulse);
    ctx.closePath();
    ctx.fill();

    // Trailing shock cone rings
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 3.5;
    [-p.w * 0.18, -p.w * 0.44].forEach((rx, idx) => {
      ctx.beginPath();
      ctx.ellipse(rx, 0, 12, (34 + idx * 14) * pulse, 0, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
    });
  } else if (p.kind === 'wolfLance') {
    // 封狼居胥 (霍去病): Golden-crimson Han cavalry lance with fluttering red banner tail
    const pf = Math.sin(time * 24) * 8;
    ctx.fillStyle = '#B82A24';
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.1, 0);
    ctx.lineTo(-p.w * 0.65, -18 + pf);
    ctx.lineTo(-p.w * 0.48, pf * 0.4);
    ctx.lineTo(-p.w * 0.68, 22 + pf);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FF9E36';
    ctx.fillRect(-p.w * 0.55, -3.5, p.w * 0.72, 7);
    ctx.fillStyle = '#FFF5D8';
    ctx.strokeStyle = '#9E2420';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.w * 0.12, -13);
    ctx.lineTo(p.w * 0.58, 0);
    ctx.lineTo(p.w * 0.12, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.kind === 'blossomSpear') {
    // 大破天门 (穆桂英): Spinning 5-petal pear-blossom dart aura
    ctx.save();
    ctx.rotate(time * 16);
    for (let i = 0; i < 5; i++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.fillStyle = i % 2 === 0 ? '#FF5E82' : '#FFD4E0';
      ctx.beginPath();
      ctx.ellipse(p.h * 0.26, 0, p.h * 0.28, p.h * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#FFE68A';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (p.kind === 'goldMace') {
    // 撒手锏/双锏荡魔 (秦琼): Spinning gilded tiger-head mace crackling with thunder
    ctx.save();
    ctx.rotate(time * 18);
    ctx.fillStyle = '#FFD04A';
    ctx.strokeStyle = '#1E150A';
    ctx.lineWidth = 2;
    ctx.fillRect(-p.w * 0.42, -7, p.w * 0.84, 14);
    ctx.strokeRect(-p.w * 0.42, -7, p.w * 0.84, 14);
    ctx.fillStyle = '#B83428';
    ctx.fillRect(-8, -12, 16, 24);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, p.h * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (p.kind === 'lanternSword') {
    // 醉里挑灯/沙场秋点兵 (辛弃疾): Flying Longquan sword glowing jade-cyan with amber lantern flame
    const fl = Math.sin(time * 30) * 6;
    ctx.fillStyle = '#E88A38';
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.18, 0);
    ctx.lineTo(-p.w * 0.62, -16 + fl);
    ctx.lineTo(-p.w * 0.46, 0);
    ctx.lineTo(-p.w * 0.62, 16 - fl);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E0B24C';
    ctx.fillRect(-p.w * 0.22, -14, 7, 28);
    ctx.fillStyle = '#EFFFFC';
    ctx.strokeStyle = '#38B6A8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.15, -8);
    ctx.lineTo(p.w * 0.44, -6);
    ctx.lineTo(p.w * 0.62, 0);
    ctx.lineTo(p.w * 0.44, 6);
    ctx.lineTo(-p.w * 0.15, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.kind === 'fireDragon') {
    // 火龙出水 (戚继光): Ming bronze dragon-headed fire-rocket blasting thick orange exhaust!
    const flicker = 1 + Math.sin(time * 36) * 0.2;
    const fg = ctx.createLinearGradient(-p.w * 0.78, 0, 0, 0);
    fg.addColorStop(0, 'rgba(255, 80, 20, 0)');
    fg.addColorStop(0.55, '#FF7836');
    fg.addColorStop(1, '#FFF4A8');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.78 * flicker, 0);
    ctx.lineTo(-p.w * 0.12, -20 * flicker);
    ctx.lineTo(-p.w * 0.12, 20 * flicker);
    ctx.closePath();
    ctx.fill();
    // Rocket barrel body
    ctx.fillStyle = '#2A3648';
    ctx.strokeStyle = '#DFB054';
    ctx.lineWidth = 2;
    ctx.fillRect(-p.w * 0.18, -11, p.w * 0.56, 22);
    ctx.strokeRect(-p.w * 0.18, -11, p.w * 0.56, 22);
    // Fiery dragon nosecone
    ctx.fillStyle = '#D93B2B';
    ctx.beginPath();
    ctx.moveTo(p.w * 0.36, -13);
    ctx.lineTo(p.w * 0.62, 0);
    ctx.lineTo(p.w * 0.36, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.kind === 'goldArrow' || p.kind === 'frostArrow') {
    // 李广射石神箭 / 薛仁贵寒星破甲箭：高速破风羽箭 + 炽亮尾流 + 棱形锋利箭簇！
    const isFrost = p.kind === 'frostArrow';
    const tailG = ctx.createLinearGradient(-p.w * 0.75, 0, p.w * 0.45, 0);
    tailG.addColorStop(0, 'rgba(255,255,255,0)');
    tailG.addColorStop(0.55, isFrost ? 'rgba(124, 224, 255, 0.72)' : 'rgba(255, 206, 84, 0.72)');
    tailG.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = tailG;
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.75, 0);
    ctx.lineTo(p.w * 0.42, -p.h * 0.24);
    ctx.lineTo(p.w * 0.62, 0);
    ctx.lineTo(p.w * 0.42, p.h * 0.24);
    ctx.closePath();
    ctx.fill();
    // 羽箭箭杆
    ctx.strokeStyle = isFrost ? '#E8FAFF' : '#FFF4C8';
    ctx.lineWidth = Math.max(3, p.h * 0.12);
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.48, 0);
    ctx.lineTo(p.w * 0.48, 0);
    ctx.stroke();
    // 雕羽箭尾
    ctx.fillStyle = isFrost ? '#52C4F0' : '#D93B2B';
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.46, 0);
    ctx.lineTo(-p.w * 0.62, -p.h * 0.28);
    ctx.lineTo(-p.w * 0.34, -p.h * 0.12);
    ctx.lineTo(-p.w * 0.34, p.h * 0.12);
    ctx.lineTo(-p.w * 0.62, p.h * 0.28);
    ctx.closePath();
    ctx.fill();
    // 锋利箭簇
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = isFrost ? '#5CE0FF' : '#FF9E36';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.w * 0.36, -p.h * 0.22);
    ctx.lineTo(p.w * 0.68, 0);
    ctx.lineTo(p.w * 0.36, p.h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.kind === 'petalBolt') {
    const pulse = 1 + Math.sin(time * 28) * 0.14;
    const g = ctx.createLinearGradient(-p.w * 0.5, 0, p.w * 0.5, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, p.color);
    g.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-p.w * 0.55, -p.h * 0.28 * pulse);
    ctx.lineTo(p.w * 0.52, 0);
    ctx.lineTo(-p.w * 0.55, p.h * 0.28 * pulse);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.restore();
}

// Helper: draw an enlarged spectral phantom avatar of any general swinging a colossal weapon!
function _drawSpectralPhantom(ctx, f, x, y, facing, scaleFactor, alpha, tintColor, weaponAngle, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scaleFactor, scaleFactor);
  ctx.globalAlpha = alpha;
  const pal = f.data.palette;
  // Soft glowing aura backdrop behind phantom
  const ag = ctx.createRadialGradient(0, -80, 12, 0, -80, 115);
  ag.addColorStop(0, tintColor);
  ag.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ag;
  ctx.beginPath();
  ctx.arc(0, -80, 115, 0, Math.PI * 2);
  ctx.fill();

  drawBackCape(ctx, f.id, pal, 0, 0, Math.sin(time * 8) * 10, time);
  // Stylized upper torso & armor silhouette
  ctx.fillStyle = tintColor;
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-26, -96);
  ctx.lineTo(26, -96);
  ctx.lineTo(20, -48);
  ctx.lineTo(-20, -48);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head with authentic headgear/beard
  ctx.save();
  ctx.translate(0, -48);
  drawHead(ctx, f.id, pal, pal.accent, Math.sin(time * 6) * 8, time, false);
  ctx.restore();

  // Colossal weapon swing arm
  ctx.save();
  ctx.translate(12, -84);
  ctx.rotate(weaponAngle);
  drawWeapon(ctx, f.id, pal, 28, time, Math.sin(time * 10) * 8);
  ctx.restore();

  ctx.restore();
}

// 12 Completely Unique Full-Screen Cinematic Ultimate Set-Pieces (not just projectile spam!)
function drawUltimateSetpiece(ctx, f, opp, time) {
  const dur = Math.max(0.5, f.stateDur || 1.54);
  const p = Math.max(0, Math.min(1, f.stateTime / dur));
  const fade = Math.min(1, p * 5.0, (1 - p) * 3.2);
  const dir = f.facing;
  const id = f.id;
  const gx = WORLD.groundY;

  ctx.save();

  // Signature Full-Screen Atmospheric Domain & Giant Calligraphy Emblem (instant 0.1s recognition for all 12 ultimates!)
  const ULT_THEMES = {
    xiangyu:   { bg: 'rgba(68, 12, 10, 0.54)',  ring: '#FF5430', text: '霸',     sub: '力拔山兮' },
    guanyu:    { bg: 'rgba(8, 44, 34, 0.56)',   ring: '#38F2B0', text: '武圣',   sub: '青龙啸天' },
    yuefei:    { bg: 'rgba(26, 36, 52, 0.56)',  ring: '#98D8FF', text: '还我河山', sub: '满江红' },
    mulan:     { bg: 'rgba(38, 16, 46, 0.54)',  ring: '#FF86A8', text: '朔月',   sub: '木兰花斩' },
    lvbu:      { bg: 'rgba(28, 10, 48, 0.60)',  ring: '#B874FF', text: '无双',   sub: '虎牢无双' },
    huoqubing: { bg: 'rgba(54, 34, 12, 0.54)',  ring: '#FFD466', text: '冠军',   sub: '封狼居胥' },
    baiqi:     { bg: 'rgba(42, 6, 12, 0.62)',   ring: '#FF3848', text: '武安',   sub: '长平兵阵' },
    muguiying: { bg: 'rgba(34, 18, 54, 0.54)',  ring: '#D8A6FF', text: '天门',   sub: '破阵飞花' },
    qinqiong:  { bg: 'rgba(54, 38, 10, 0.56)',  ring: '#FFE878', text: '门神',   sub: '金锏镇岳' },
    xinqiji:   { bg: 'rgba(18, 22, 40, 0.58)',  ring: '#FFAA48', text: '破阵',   sub: '醉里挑灯' },
    hanxin:       { bg: 'rgba(10, 28, 44, 0.58)',  ring: '#56E2FF', text: '兵仙',   sub: '十面埋伏' },
    qijiguang:    { bg: 'rgba(8, 34, 48, 0.58)',   ring: '#48F0D8', text: '定海',   sub: '沧溟一闪' },
    licunxiao:    { bg: 'rgba(64, 18, 10, 0.58)',  ring: '#FF7A36', text: '飞虎',   sub: '将不过李' },
    xuerengui:    { bg: 'rgba(14, 34, 56, 0.56)',  ring: '#84E2FF', text: '定天山', sub: '白袍神射' },
    yangzaixing:  { bg: 'rgba(68, 10, 14, 0.60)',  ring: '#FF5444', text: '赤胆',   sub: '小商忠魂' },
    changyuchun:  { bg: 'rgba(62, 26, 8, 0.56)',   ring: '#FFC442', text: '十万',   sub: '采石破阵' },
    liguang:      { bg: 'rgba(46, 26, 12, 0.56)',  ring: '#FFD468', text: '飞将',   sub: '没羽射石' },
    zhaokuangyin: { bg: 'rgba(54, 38, 8, 0.58)',   ring: '#FFE878', text: '盘龙',   sub: '定四百州' },
  };
  const th = ULT_THEMES[id];
  if (th) {
    const en = isEn();
    const enTh = en ? (EN_ULT_THEMES[id] || { text: 'ULT', sub: 'ULTIMATE' }) : null;
    const bgWord = en ? enTh.text : th.text;
    ctx.save();
    ctx.globalAlpha = fade;
    // 暗金玄墨电影压暗天幕（延伸覆盖竖屏上下视域）
    ctx.fillStyle = 'rgba(8, 6, 5, 0.56)';
    ctx.fillRect(0, -420, WORLD.width, WORLD.height + 840);
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, -420, WORLD.width, WORLD.height + 840);

    // 锚定双方中心确保竖屏与横屏都能完整看到绝技大字与图腾
    const focusX = Math.max(240, Math.min(WORLD.width - 240, (f.x + (opp ? opp.x : f.x)) * 0.5));
    const tx = focusX, ty = gx - 245;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.strokeStyle = th.ring;
    ctx.globalAlpha = fade * 0.36;
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 128 + p * 32, time * 0.9, time * 0.9 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = fade * 0.20;
    ctx.fillStyle = th.ring;
    const bgFontSz = en
      ? (bgWord.length >= 7 ? 50 : bgWord.length >= 5 ? 64 : 82)
      : (th.text.length >= 4 ? 68 : th.text.length === 2 ? 98 : 132);
    ctx.font = `900 ${bgFontSz}px "Songti SC", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bgWord, 0, 4);
    ctx.restore();

    // 电影级纯水墨鎏金斜切奥义书带 (0 ~ 0.42 阶段：彻底不渲染人物头像，专注居中烫金书法与名将大招实战异象！)
    if (p < 0.44) {
      const cutIn = Math.min(1, p / 0.10);
      const cutOut = p < 0.30 ? 1 : Math.max(0, 1 - (p - 0.30) / 0.14);
      const cutA = cutIn * cutOut;
      const bandY = gx - 270;
      const bandH = 82;
      ctx.save();
      ctx.globalAlpha = cutA * 0.92;

      // 凌厉斜切水墨玄黑光带
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, bandY - bandH * 0.5 + 10);
      ctx.lineTo(WORLD.width, bandY - bandH * 0.5 - 10);
      ctx.lineTo(WORLD.width, bandY + bandH * 0.5 - 10);
      ctx.lineTo(0, bandY + bandH * 0.5 + 10);
      ctx.closePath();
      ctx.clip();

      const bgStrip = ctx.createLinearGradient(0, bandY - bandH * 0.5, 0, bandY + bandH * 0.5);
      bgStrip.addColorStop(0, 'rgba(12, 9, 7, 0.88)');
      bgStrip.addColorStop(0.5, 'rgba(28, 20, 14, 0.92)');
      bgStrip.addColorStop(1, 'rgba(9, 7, 6, 0.88)');
      ctx.fillStyle = bgStrip;
      ctx.fillRect(0, bandY - bandH * 0.7, WORLD.width, bandH * 1.4);

      // 速度剑气线
      ctx.strokeStyle = `${th.ring}44`;
      ctx.lineWidth = 2;
      for (let li = -2; li <= 2; li++) {
        const ly = bandY + li * 16;
        ctx.beginPath();
        ctx.moveTo(focusX - 300, ly + 7);
        ctx.lineTo(focusX + 300, ly - 7);
        ctx.stroke();
      }

      // 居中烫金书法招式意象名 + 名将大招名（零人物头像）
      const slideOff = (1 - cutIn) * -42 * dir;
      const txtCx = focusX + slideOff;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.94)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#FFEAB0';
      ctx.font = en ? '900 25px Georgia, serif' : '900 32px "Songti SC", "STSong", serif';
      ctx.fillText(en ? enTh.sub : th.sub, txtCx, bandY - 11);
      ctx.shadowBlur = 0;
      ctx.fillStyle = th.ring;
      ctx.font = en ? '700 13.5px sans-serif' : '700 15px "PingFang SC", sans-serif';
      if (en) {
        const enProf = generalProfileEn(f.data);
        ctx.fillText(`[${generalDisplayName(f.data)} · ${enProf.title}]`, txtCx, bandY + 20);
      } else {
        const ultName = (f.data.skills && f.data.skills.ult && f.data.skills.ult.name) || th.text;
        ctx.fillText(`【${f.data.name} · ${ultName}】`, txtCx, bandY + 20);
      }
      ctx.restore();

      // 斜切光带上下鎏金锋利边框
      ctx.strokeStyle = '#E8C268';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, bandY - bandH * 0.5 + 10); ctx.lineTo(WORLD.width, bandY - bandH * 0.5 - 10);
      ctx.moveTo(0, bandY + bandH * 0.5 + 10); ctx.lineTo(WORLD.width, bandY + bandH * 0.5 - 10);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  if (id === 'guanyu') {
    // 关羽 · 青龙啸天：翠玉青龙真身从偃月刀腾跃咆哮而出，人刀龙合一劈出百丈水墨青龙月牙斩！
    if (p > 0.24 && p < 0.94) {
      const dp = (p - 0.24) / 0.70;
      const dFade = Math.min(1, dp * 4, (1 - dp) * 2.8);
      ctx.save();
      ctx.globalAlpha = dFade;
      // 盘旋青龙真身（18节游动龙躯 + 翡翠龙鳞脊背 + 火焰光尾）
      const headX = f.x + dir * (40 + dp * 440);
      const headY = gx - 165 - Math.sin(dp * Math.PI) * 110;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // 龙气外焰光晕
      ctx.strokeStyle = 'rgba(40, 242, 176, 0.34)';
      ctx.lineWidth = 44;
      ctx.beginPath();
      for (let s = 0; s <= 18; s++) {
        const tSeg = s / 18;
        const sx = headX - dir * (tSeg * 360);
        const sy = headY + Math.sin(tSeg * Math.PI * 2.4 - time * 14) * (46 * (0.4 + tSeg * 0.6)) + tSeg * 95;
        if (s === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      // 青龙翠玉主躯干 + 金色背脊
      ctx.strokeStyle = '#18A874';
      ctx.lineWidth = 22;
      ctx.stroke();
      ctx.strokeStyle = '#92FFE0';
      ctx.lineWidth = 7;
      ctx.stroke();

      // 威严青龙首（龙角、龙吻、翡翠竖瞳、飘逸双龙须）
      ctx.save();
      ctx.translate(headX, headY);
      ctx.scale(dir, 1);
      ctx.rotate(Math.cos(dp * Math.PI) * -0.28);
      // 龙首轮廓
      ctx.fillStyle = '#127A56';
      ctx.strokeStyle = '#92FFE0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-24, -18);
      ctx.quadraticCurveTo(6, -28, 42, -10);
      ctx.lineTo(48, 2);
      ctx.lineTo(22, 16);
      ctx.quadraticCurveTo(-4, 22, -26, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 鹿角状鎏金龙角
      ctx.strokeStyle = '#FFE488';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-8, -18); ctx.quadraticCurveTo(-24, -44, -44, -48);
      ctx.moveTo(-20, -34); ctx.lineTo(-14, -48);
      ctx.stroke();
      // 炽亮龙目
      ctx.fillStyle = '#FFF6B8';
      ctx.beginPath();
      ctx.ellipse(12, -6, 6.5, 3.6, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // 飘逸双龙须
      ctx.strokeStyle = '#84FFD8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(36, -4); ctx.bezierCurveTo(64, -22, 82, 8, 108, -10 + Math.sin(time * 20) * 10);
      ctx.moveTo(32, 8);  ctx.bezierCurveTo(58, 26, 76, 6, 102, 22 - Math.sin(time * 20) * 10);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }

    // 人刀龙合一：百丈水墨青龙月牙巨斩 + 翠焰地裂冲击波！
    if (p > 0.36 && p < 0.90) {
      const sp = (p - 0.36) / 0.54;
      ctx.save();
      ctx.globalAlpha = (1 - sp) * 0.96;
      ctx.translate(f.x + dir * 48, gx - 115);
      ctx.scale(dir, 1);
      // 浓墨外缘刀气
      ctx.strokeStyle = 'rgba(10, 26, 20, 0.85)';
      ctx.lineWidth = 66 * (1 - sp * 0.45);
      ctx.beginPath();
      ctx.arc(0, 0, 275 + sp * 135, -2.1, 0.85);
      ctx.stroke();
      // 翡翠青龙主刃芒
      ctx.strokeStyle = '#2CF2AE';
      ctx.lineWidth = 38 * (1 - sp * 0.5);
      ctx.stroke();
      // 炽白刀锋核心
      ctx.strokeStyle = '#FFFCE6';
      ctx.lineWidth = 12 * (1 - sp * 0.55);
      ctx.stroke();
      ctx.restore();

      // 地面劈裂青炎冲天波
      ctx.save();
      ctx.globalAlpha = (1 - sp) * 0.88;
      for (let k = 0; k < 4; k++) {
        const rx = f.x + dir * (95 + k * 95 + sp * 110);
        const rh = (90 + (k % 2) * 55) * (1 - sp * 0.4);
        ctx.fillStyle = k % 2 === 0 ? '#2CE8A6' : '#FFF4C8';
        ctx.beginPath();
        ctx.moveTo(rx - 18, gx);
        ctx.lineTo(rx + dir * 14, gx - rh);
        ctx.lineTo(rx + 22, gx);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  } else if (id === 'xiangyu') {
    // 项羽 · 霸王举鼎：双臂高举千钧青铜饕餮巨鼎，蓄势托天后轰然砸裂大地迸发冲天熔岩！
    const liftP = Math.min(1, p / 0.42);
    const slamP = p < 0.42 ? 0 : Math.min(1, (p - 0.42) / 0.20);
    const liftEase = 1 - Math.pow(1 - liftP, 3);
    const slamEase = slamP * slamP;
    const dingX = f.x + dir * (16 + slamEase * 124);
    const dingY = p < 0.42
      ? (gx - 125 - liftEase * 145)
      : (gx - 270 + slamEase * 218);
    const dingRot = p < 0.42 ? -dir * 0.08 * liftEase : dir * (0.28 * slamEase);
    const dingScale = 1.0 + liftEase * 0.25 + (p > 0.62 ? Math.sin((p - 0.62) * 38) * 0.03 * (1 - p) : 0);

    // 霸王赤金冲天气柱（替代旧大头虚像，纯粹聚焦千钧巨鼎压迫感）
    ctx.save();
    ctx.globalAlpha = fade * 0.52;
    const pillarG = ctx.createLinearGradient(dingX - 110, gx, dingX + 110, gx);
    pillarG.addColorStop(0, 'rgba(217, 59, 43, 0)');
    pillarG.addColorStop(0.5, 'rgba(255, 118, 48, 0.72)');
    pillarG.addColorStop(1, 'rgba(217, 59, 43, 0)');
    ctx.fillStyle = pillarG;
    ctx.fillRect(dingX - 110, 0, 220, gx);
    ctx.restore();

    // 绘制千钧青铜方鼎（三足/双耳/饕餮金纹/鼎口赤焰）
    ctx.save();
    ctx.globalAlpha = fade * 0.96;
    ctx.translate(dingX, dingY);
    ctx.rotate(dingRot);
    ctx.scale(dingScale, dingScale);

    // 鼎身灼热霸气光晕
    const dGlow = ctx.createRadialGradient(0, -10, 12, 0, -10, 125);
    dGlow.addColorStop(0, 'rgba(255, 196, 84, 0.55)');
    dGlow.addColorStop(0.55, 'rgba(224, 60, 40, 0.35)');
    dGlow.addColorStop(1, 'rgba(224, 60, 40, 0)');
    ctx.fillStyle = dGlow;
    ctx.beginPath();
    ctx.arc(0, -10, 125, 0, Math.PI * 2);
    ctx.fill();

    // 鼎口烈焰翻涌
    for (let k = -2; k <= 2; k++) {
      const fh = 26 + Math.sin(time * 18 + k * 1.4) * 10;
      ctx.fillStyle = k % 2 === 0 ? '#FFE278' : '#FF5A2E';
      ctx.beginPath();
      ctx.moveTo(k * 16 - 14, -46);
      ctx.quadraticCurveTo(k * 16, -46 - fh, k * 16 + 14, -46);
      ctx.closePath();
      ctx.fill();
    }

    // 双鼎耳
    ctx.strokeStyle = '#D4A544';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(-44, -52, 13, Math.PI * 0.85, Math.PI * 2.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(44, -52, 13, Math.PI * 0.85, Math.PI * 2.15);
    ctx.stroke();

    // 三鼎足
    ctx.fillStyle = '#332720';
    ctx.strokeStyle = '#140D0A';
    ctx.lineWidth = 3;
    for (const lx of [-42, 0, 42]) {
      ctx.beginPath();
      ctx.roundRect(lx - 9, 20, 18, 34, 5);
      ctx.fill();
      ctx.stroke();
    }

    // 青铜鼎腹主体
    const bodyG = ctx.createLinearGradient(-56, -46, 56, 28);
    bodyG.addColorStop(0, '#5A4A38');
    bodyG.addColorStop(0.45, '#3E3328');
    bodyG.addColorStop(1, '#221A14');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(-58, -46);
    ctx.lineTo(58, -46);
    ctx.quadraticCurveTo(64, 4, 48, 28);
    ctx.lineTo(-48, 28);
    ctx.quadraticCurveTo(-64, 4, -58, -46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 鼎沿鎏金边框与饕餮「霸」字铭文
    ctx.fillStyle = '#D4A544';
    ctx.fillRect(-62, -52, 124, 10);
    ctx.strokeRect(-62, -52, 124, 10);
    ctx.strokeStyle = '#E8BE64';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-42, -32, 84, 44);
    ctx.fillStyle = '#FFE488';
    ctx.font = isEn() ? '900 22px Georgia, serif' : '900 32px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isEn() ? 'CHU' : '霸', 0, -9);
    ctx.restore();

    // 砸落瞬间冲天熔岩光柱与碎石震波
    if (p > 0.56) {
      const sp = (p - 0.56) / 0.44;
      const sx = f.x + dir * 140;
      const pg = ctx.createLinearGradient(sx, gx, sx, gx - 440);
      pg.addColorStop(0, 'rgba(255, 96, 36, 0.92)');
      pg.addColorStop(0.5, 'rgba(255, 204, 88, 0.58)');
      pg.addColorStop(1, 'rgba(224, 60, 40, 0)');
      ctx.save();
      ctx.globalAlpha = (1 - sp) * 0.95;
      ctx.fillStyle = pg;
      ctx.fillRect(sx - 108 * (1 - sp * 0.35), gx - 440, 216 * (1 - sp * 0.35), 440);
      ctx.restore();
    }
  } else if (id === 'yuefei') {
    // 岳飞 · 怒发冲冠: 9 giant shimmering silver-azure 沥泉神枪 rain diagonally from the sky around the enemy!
    for (let i = 0; i < 9; i++) {
      const delay = i * 0.06;
      const lp = Math.max(0, Math.min(1, (p - delay) / 0.28));
      if (lp <= 0) continue;
      const tx = opp.x + (i - 4) * 58;
      const startX = tx - dir * 240;
      const startY = -60;
      const curX = startX + (tx - startX) * lp;
      const curY = startY + (gx - startY) * lp;
      ctx.save();
      ctx.globalAlpha = fade * (lp >= 1 ? 0.85 : 0.98);
      ctx.translate(curX, curY);
      ctx.rotate(Math.atan2(gx - startY, tx - startX));
      ctx.fillStyle = '#4A89C4';
      ctx.fillRect(-150, -4, 150, 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(44, 0);
      ctx.lineTo(0, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#D93B33';
      ctx.fillRect(-28, -9, 14, 18);
      ctx.restore();
    }
  } else if (id === 'mulan') {
    // 花木兰 · 铁衣寒光: Huge pale-silver full moon eclipse + 6 razor-sharp screen-spanning cross cuts!
    ctx.save();
    ctx.globalAlpha = fade * 0.85;
    const mg = ctx.createRadialGradient(640, 210, 24, 640, 210, 155);
    mg.addColorStop(0, '#FFF8EE');
    mg.addColorStop(0.72, '#F2D2C8');
    mg.addColorStop(1, 'rgba(224, 82, 72, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(640, 210, 155, 0, Math.PI * 2);
    ctx.fill();
    // Crisp dark eclipse crescent ring
    ctx.strokeStyle = '#FF5C52';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(640, 210, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    const angles = [-0.45, 0.52, -1.05, 0.12, 1.15, -0.18];
    angles.forEach((ang, idx) => {
      const start = 0.14 + idx * 0.09;
      if (p > start && p < start + 0.34) {
        const sp = (p - start) / 0.34;
        ctx.save();
        ctx.translate(opp.x, opp.y - 80);
        ctx.rotate(ang);
        ctx.globalAlpha = (1 - sp) * 0.96;
        ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#FF5C52';
        ctx.fillRect(-460, -7 * (1 - sp * 0.7), 920, 14 * (1 - sp * 0.7));
        ctx.restore();
      }
    });
  } else if (id === 'lvbu') {
    // 吕布 · 鬼神降临：血月鬼神雷域 + 巨型魔焰方天画戟从天贯地 + 十字裂空紫雷风暴！
    ctx.save();
    // 猩红魔月悬空
    const moonX = opp.x;
    const moonY = gx - 295;
    const mGlow = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 130);
    mGlow.addColorStop(0, 'rgba(255, 62, 108, 0.72)');
    mGlow.addColorStop(0.5, 'rgba(138, 22, 92, 0.36)');
    mGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = fade;
    ctx.fillStyle = mGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 130, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D91E4A';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 44, 0, Math.PI * 2);
    ctx.fill();

    // 巨型魔焰方天画戟从天贯地
    const dropP = Math.min(1, p / 0.45);
    const dropEase = dropP * dropP * dropP;
    const hx = opp.x;
    const hy = -160 + dropEase * (gx + 150);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(dir * 0.08);
    // 戟杆
    ctx.strokeStyle = '#1E0E1C';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(0, -340); ctx.lineTo(0, 18);
    ctx.stroke();
    ctx.strokeStyle = '#E064FF';
    ctx.lineWidth = 4;
    ctx.stroke();
    // 双侧月牙魔焰戟刃
    ctx.fillStyle = '#FF3864';
    ctx.strokeStyle = '#FFF0C2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 42);
    ctx.lineTo(-16, -24);
    ctx.lineTo(16, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 10, -24);
      ctx.quadraticCurveTo(side * 78, -56, side * 52, -118);
      ctx.quadraticCurveTo(side * 34, -76, side * 10, -68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 十字裂空魔焰斩 + 多道紫红天雷贯地
    if (p > 0.40) {
      const sp = Math.min(1, (p - 0.40) / 0.48);
      ctx.save();
      ctx.globalAlpha = (1 - sp) * 0.96;
      ctx.translate(opp.x, gx - 110);
      for (const ang of [-0.62, 0.62]) {
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = '#B832FF';
        ctx.fillRect(-320, -16 * (1 - sp * 0.5), 640, 32 * (1 - sp * 0.5));
        ctx.fillStyle = '#FFF5D8';
        ctx.fillRect(-300, -5 * (1 - sp * 0.5), 600, 10 * (1 - sp * 0.5));
        ctx.restore();
      }
      ctx.restore();
    }
    for (let i = 0; i < 4; i++) {
      const st = 0.18 + i * 0.18;
      if (p > st && p < st + 0.24) {
        const bx = opp.x + (i - 1.5) * 95;
        ctx.save();
        ctx.globalAlpha = (1 - (p - st) / 0.24) * 0.98;
        ctx.strokeStyle = i % 2 === 0 ? '#FF385C' : '#C878FF';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 28, 130);
        ctx.lineTo(bx - 22, 260);
        ctx.lineTo(bx + 34, 390);
        ctx.lineTo(bx, gx);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  } else if (id === 'huoqubing') {
    // 霍去病 · 封狼居胥: Thundering spectral line of golden-red Han cavalry charging across the whole arena!
    const startX = dir > 0 ? -180 : 1460;
    const endX = dir > 0 ? 1480 : -200;
    const chargeX = startX + (endX - startX) * Math.min(1, p * 1.15);
    // Sweeping golden desert sandstorm wave
    ctx.save();
    ctx.globalAlpha = fade * 0.42;
    ctx.fillStyle = '#E8922E';
    ctx.fillRect(0, gx - 120, WORLD.width, 128);
    ctx.restore();
    for (let i = 0; i < 5; i++) {
      const hx = chargeX - dir * i * 115;
      const hy = gx - 6 - Math.abs(Math.sin(time * 18 + i)) * 18;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.scale(dir, 1);
      ctx.globalAlpha = fade * (0.85 - i * 0.1);
      // Stylized spectral Han warhorse + rider silhouette
      ctx.fillStyle = i % 2 === 0 ? '#FFD05E' : '#E8532E';
      ctx.beginPath();
      ctx.roundRect(-42, -52, 74, 30, 10);
      ctx.fill();
      ctx.fillRect(22, -74, 22, 26); // horse head
      ctx.fillRect(-36, -24, 10, 24);
      ctx.fillRect(14, -24, 10, 24);
      // Rider + lowered cavalry lance + red banner
      ctx.fillStyle = '#FFF5D0';
      ctx.fillRect(-14, -92, 20, 42);
      ctx.fillRect(-4, -78, 128, 6);
      ctx.fillStyle = '#C9322C';
      ctx.beginPath();
      ctx.moveTo(64, -78);
      ctx.lineTo(14, -108);
      ctx.lineTo(24, -78);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (id === 'baiqi') {
    // 白起 · 坑杀千军: 5 gigantic obsidian Qin greatswords erupt straight upward out of the earth!
    const offsets = [-220, -110, 0, 110, 220];
    offsets.forEach((ox, idx) => {
      const delay = 0.12 + idx * 0.12;
      const rp = Math.max(0, Math.min(1, (p - delay) / 0.22));
      if (rp <= 0) return;
      const sx = Math.max(110, Math.min(1170, opp.x + ox));
      const h = (idx === 2 ? 320 : 250) * rp;
      const w = idx === 2 ? 46 : 34;
      ctx.save();
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = '#252126';
      ctx.strokeStyle = '#FF3838';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx - w * 0.5, gx + 10);
      ctx.lineTo(sx - w * 0.42, gx - h * 0.8);
      ctx.lineTo(sx, gx - h);
      ctx.lineTo(sx + w * 0.42, gx - h * 0.8);
      ctx.lineTo(sx + w * 0.5, gx + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#E8B84A';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, gx);
      ctx.lineTo(sx, gx - h * 0.88);
      ctx.stroke();
      ctx.restore();
    });
  } else if (id === 'muguiying') {
    // 穆桂英 · 大破天门: Huge rotating golden heaven-gate mandala beneath the opponent + ascending blooming petals!
    ctx.save();
    ctx.translate(opp.x, gx - 6);
    ctx.scale(1, 0.36);
    ctx.rotate(time * 2.4);
    ctx.globalAlpha = fade * 0.92;
    const r = 180 + Math.sin(p * Math.PI) * 50;
    ctx.strokeStyle = '#FFE68A';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#FF5E82';
    ctx.lineWidth = 5;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();
    // Giant blooming pear-blossom rising from the mandala center
    if (p > 0.35) {
      const sp = (p - 0.35) / 0.65;
      ctx.save();
      ctx.translate(opp.x, gx - 110 - sp * 120);
      ctx.rotate(time * 3);
      ctx.globalAlpha = (1 - sp * 0.7) * 0.92;
      for (let i = 0; i < 5; i++) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.fillStyle = i % 2 === 0 ? '#FF5E82' : '#FFE4EC';
        ctx.beginPath();
        ctx.ellipse(65, 0, 70, 26, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else if (id === 'qinqiong') {
    // 秦琼 · 双锏荡魔：盛唐门神八卦金光法阵 + 巨型交错双金锏十字镇岳天降 + 金钟护体波纹！
    ctx.save();
    ctx.globalAlpha = fade;
    const tx = opp.x;
    const ty = gx - 110;
    // 门神金光万丈放射线
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(time * 0.4);
    for (let r = 0; r < 12; r++) {
      ctx.rotate(Math.PI / 6);
      const rg = ctx.createLinearGradient(0, 0, 260, 0);
      rg.addColorStop(0, 'rgba(255, 224, 112, 0.42)');
      rg.addColorStop(1, 'rgba(255, 224, 112, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(0, -5); ctx.lineTo(260, -18); ctx.lineTo(260, 18); ctx.lineTo(0, 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 巨型交错双金锏十字镇岳砸落
    const slamP = Math.min(1, p / 0.46);
    const slamEase = slamP * slamP * slamP;
    for (const side of [-1, 1]) {
      ctx.save();
      const mx = tx + side * (160 * (1 - slamEase));
      const my = -120 + slamEase * (gx - 20);
      ctx.translate(mx, my);
      ctx.rotate(side * (-0.52 + slamEase * 0.14));
      // 四棱鎏金锏身（竹节棱纹）
      const mg = ctx.createLinearGradient(-12, -210, 12, 0);
      mg.addColorStop(0, '#FFF8D0');
      mg.addColorStop(0.5, '#F0B832');
      mg.addColorStop(1, '#8C5810');
      ctx.fillStyle = mg;
      ctx.strokeStyle = '#3A2208';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-10, -210); ctx.lineTo(10, -210); ctx.lineTo(14, 0); ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FFF2B2';
      ctx.lineWidth = 2;
      for (let j = -180; j <= -30; j += 30) {
        ctx.beginPath();
        ctx.moveTo(-12, j); ctx.lineTo(12, j);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 落地金钟琉璃荡魔波纹
    if (p > 0.44 && p < 0.92) {
      const sp = (p - 0.44) / 0.48;
      ctx.save();
      ctx.globalAlpha = (1 - sp) * 0.94;
      ctx.strokeStyle = '#FFE478';
      ctx.lineWidth = 14 * (1 - sp * 0.6);
      ctx.beginPath();
      ctx.arc(tx, gx - 90, 55 + sp * 280, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#FFFDF0';
      ctx.lineWidth = 5 * (1 - sp * 0.6);
      ctx.beginPath();
      ctx.arc(tx, gx - 90, 32 + sp * 210, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (id === 'xinqiji') {
    // 辛弃疾 · 沙场秋点兵: Floating warm autumn camp lanterns + giant falling cyan-gold 龙泉长剑!
    for (let i = 0; i < 8; i++) {
      const lx = 140 + i * 145 + Math.sin(time * 2 + i) * 18;
      const ly = gx - 60 - ((p * 280 + i * 52) % 360);
      ctx.save();
      ctx.globalAlpha = fade * 0.88;
      ctx.fillStyle = '#E88A38';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 10, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF6C0';
      ctx.beginPath();
      ctx.arc(lx, ly, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Giant translucent Longquan sword descending diagonally onto opponent
    const sp = Math.max(0, Math.min(1, (p - 0.12) / 0.52));
    const sx = opp.x - dir * 180 * (1 - sp);
    const sy = -140 + (gx - 60 + 140) * sp;
    ctx.save();
    ctx.globalAlpha = fade * 0.94;
    ctx.translate(sx, sy);
    ctx.rotate(dir > 0 ? 1.15 : Math.PI - 1.15);
    ctx.fillStyle = '#E0B24C';
    ctx.fillRect(-130, -34, 16, 68);
    ctx.fillStyle = '#EFFFFC';
    ctx.strokeStyle = '#38B6A8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-114, -18);
    ctx.lineTo(130, -14);
    ctx.lineTo(175, 0);
    ctx.lineTo(130, 14);
    ctx.lineTo(-114, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (id === 'hanxin') {
    // 韩信 · 多多益善: 4 towering Han war-banners surrounding the enemy + glowing cyan ambush formation grid!
    const en = isEn();
    const chars = en ? ['HAN', 'TAC', 'NET', 'WIN'] : ['汉', '谋', '围', '破'];
    const pos = [-170, -75, 75, 170];
    ctx.save();
    ctx.globalAlpha = fade * 0.85;
    ctx.strokeStyle = '#4EC4D8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(opp.x - 170, gx - 10);
    ctx.lineTo(opp.x + 170, gx - 10);
    ctx.moveTo(opp.x - 170, gx - 210);
    ctx.lineTo(opp.x + 170, gx - 210);
    ctx.stroke();
    pos.forEach((ox, idx) => {
      const bx = Math.max(110, Math.min(1170, opp.x + ox));
      const drop = Math.min(1, (p - idx * 0.06) / 0.2);
      if (drop <= 0) return;
      const topY = -80 + (gx - 240 + 80) * drop;
      ctx.fillStyle = '#E0B24C';
      ctx.fillRect(bx - 3, topY, 6, gx - topY);
      ctx.fillStyle = '#1E3B4A';
      ctx.strokeStyle = '#E0B24C';
      ctx.lineWidth = 2.5;
      ctx.fillRect(bx - 22, topY, 44, 72);
      ctx.strokeRect(bx - 22, topY, 44, 72);
      ctx.fillStyle = '#FFF6D0';
      ctx.font = en ? '900 13.5px sans-serif' : 'bold 28px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(chars[idx], bx, topY + 36);
    });
    ctx.restore();
  } else if (id === 'qijiguang') {
    // 戚继光 · 荡平海疆: Roaring indigo-white sea wave sweeping across the arena + grand horizontal odachi flash!
    const wx = (dir > 0 ? -300 : 1580) + (dir > 0 ? 1800 : -1800) * p;
    ctx.save();
    ctx.globalAlpha = fade * 0.78;
    const wg = ctx.createLinearGradient(0, gx - 190, 0, gx + 10);
    wg.addColorStop(0, 'rgba(230, 248, 255, 0.92)');
    wg.addColorStop(0.45, '#2A6294');
    wg.addColorStop(1, '#142B48');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(wx - dir * 380, gx + 10);
    ctx.quadraticCurveTo(wx - dir * 120, gx - 210, wx + dir * 180, gx - 40);
    ctx.lineTo(wx + dir * 240, gx + 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Final blazing horizontal Ming iaijutsu slash through the ocean wave
    if (p > 0.56 && p < 0.92) {
      const sp = (p - 0.56) / 0.36;
      ctx.save();
      ctx.globalAlpha = (1 - sp) * 0.96;
      ctx.fillStyle = '#FF7836';
      ctx.fillRect(0, gx - 110, WORLD.width, 34 * (1 - sp * 0.7));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, gx - 98, WORLD.width, 10 * (1 - sp * 0.7));
      ctx.restore();
    }
  } else if (id === 'zhaokuangyin') {
    // 赵匡胤 · 太祖长拳·盘龙：三记帝王金色太祖巨拳虚影轰击 + 盘龙罡气震波！
    for (let i = 0; i < 3; i++) {
      const sp = Math.max(0, Math.min(1, (p - i * 0.22) / 0.36));
      if (sp <= 0 || sp >= 1) continue;
      const fx = f.x + dir * (60 + sp * 340);
      const fy = gx - 92 - (i === 1 ? 36 : 0);
      ctx.save();
      ctx.globalAlpha = Math.sin(sp * Math.PI) * 0.92;
      ctx.translate(fx, fy);
      ctx.scale(dir * (0.9 + sp * 0.55), 0.9 + sp * 0.55);
      // 金龙拳风外环
      ctx.strokeStyle = '#FFE878';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(-10, 0, 56, -1.2, 1.2);
      ctx.stroke();
      // 帝王金色巨拳轮廓
      const fg = ctx.createRadialGradient(8, 0, 6, 0, 0, 56);
      fg.addColorStop(0, '#FFFDF0');
      fg.addColorStop(0.55, '#FFD24A');
      fg.addColorStop(1, 'rgba(216, 124, 24, 0.2)');
      ctx.fillStyle = fg;
      ctx.strokeStyle = '#FFF6C8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-42, -30, 78, 60, 18);
      ctx.fill();
      ctx.stroke();
      // 指节纹路
      ctx.beginPath();
      ctx.moveTo(10, -28); ctx.lineTo(10, 28);
      ctx.moveTo(-8, -28); ctx.lineTo(-8, 28);
      ctx.stroke();
      ctx.restore();
    }
  } else if (id === 'licunxiao') {
    // 李存孝 · 飞虎裂天：银蓝白虎煞光凌空扑杀 + 冰霜裂空爪痕！
    const lp = Math.min(1, p * 1.4);
    const tx = f.x + dir * (40 + lp * 280);
    ctx.save();
    ctx.globalAlpha = fade * 0.88;
    ctx.translate(tx, gx - 115);
    ctx.scale(dir, 1);
    for (let c = -1; c <= 1; c++) {
      ctx.strokeStyle = c === 0 ? '#FFFFFF' : '#5CE0FF';
      ctx.lineWidth = c === 0 ? 16 : 10;
      ctx.beginPath();
      ctx.moveTo(-140, -65 + c * 36);
      ctx.quadraticCurveTo(0, -10 + c * 24, 150, 58 + c * 28);
      ctx.stroke();
    }
    ctx.restore();
  } else if (id === 'xuerengui') {
    // 薛仁贵 · 三箭定天山：天山雪峰虚景 + 三道冰蓝破穹寒星神箭接雪崩冰棱定鼎！
    ctx.save();
    ctx.globalAlpha = fade * 0.65;
    // 天山雪峰剪影
    ctx.fillStyle = '#18324C';
    ctx.beginPath();
    ctx.moveTo(0, gx); ctx.lineTo(240, gx - 210); ctx.lineTo(480, gx - 110);
    ctx.lineTo(740, gx - 250); ctx.lineTo(1040, gx - 130); ctx.lineTo(1280, gx);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(210, 242, 255, 0.42)';
    ctx.beginPath();
    ctx.moveTo(740, gx - 250); ctx.lineTo(680, gx - 175); ctx.lineTo(745, gx - 190); ctx.lineTo(800, gx - 170);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 三箭连珠穿云（含音爆冰环与箭羽流光）
    for (let i = 0; i < 3; i++) {
      const sp = Math.max(0, Math.min(1, (p - i * 0.17) / 0.36));
      if (sp <= 0) continue;
      const ax = f.x + dir * (40 + sp * 700);
      const ay = gx - 96 - (i - 1) * 38;
      ctx.save();
      ctx.globalAlpha = (1 - sp * 0.42) * fade;
      const ag = ctx.createLinearGradient(f.x, ay, ax, ay);
      ag.addColorStop(0, 'rgba(124, 232, 255, 0)');
      ag.addColorStop(0.7, '#7CE8FF');
      ag.addColorStop(1, '#FFFFFF');
      ctx.strokeStyle = ag;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(f.x + dir * 20, ay); ctx.lineTo(ax, ay);
      ctx.stroke();
      // 寒星箭簇
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(ax + dir * 24, ay);
      ctx.lineTo(ax - dir * 10, ay - 9);
      ctx.lineTo(ax - dir * 10, ay + 9);
      ctx.closePath();
      ctx.fill();
      // 破空冰环
      ctx.strokeStyle = '#B8F4FF';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(ax - dir * 32, ay, 8, 24 + sp * 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else if (id === 'liguang') {
    // 李广 · 没羽射石：大漠落日孤月 + 青石虚影被贯日金箭一箭没羽崩裂火星！
    ctx.save();
    ctx.globalAlpha = fade;
    // 大漠落日金轮
    const sunX = opp.x;
    const sunY = gx - 240;
    const sg = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, 130);
    sg.addColorStop(0, 'rgba(255, 224, 128, 0.78)');
    sg.addColorStop(0.55, 'rgba(224, 122, 36, 0.35)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
    ctx.fill();

    // 巨石虚影在对手身后显现并在命中瞬间炸裂
    const hitP = Math.max(0, (p - 0.38) / 0.45);
    const rockX = opp.x + dir * 32;
    ctx.save();
    ctx.translate(rockX, gx - 58);
    const split = Math.min(1, hitP) * 34;
    ctx.fillStyle = 'rgba(72, 56, 46, 0.84)';
    ctx.strokeStyle = '#FFD264';
    ctx.lineWidth = 2.2;
    // 左半青石
    ctx.beginPath();
    ctx.moveTo(-48 - split, 56); ctx.lineTo(-36 - split, -34); ctx.lineTo(-2 - split, -54); ctx.lineTo(-4 - split, 56);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // 右半青石
    ctx.beginPath();
    ctx.moveTo(4 + split, 56); ctx.lineTo(2 + split, -54); ctx.lineTo(42 + split, -28); ctx.lineTo(52 + split, 56);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // 猿臂贯日没羽巨箭
    if (p > 0.24) {
      const sp = Math.min(1, (p - 0.24) / 0.32);
      const ax = f.x + dir * (40 + sp * 680);
      const ay = gx - 88;
      ctx.strokeStyle = '#FFB836';
      ctx.lineWidth = 18 * (1 - sp * 0.35);
      ctx.beginPath();
      ctx.moveTo(f.x, ay); ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.strokeStyle = '#FFFCE0';
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    ctx.restore();
  } else if (id === 'yangzaixing') {
    // 杨再兴 · 银枪忠魂裂：小商河风雪万箭雨中单骑银枪逆冲，百道猩红忠魂枪芒贯阵！
    ctx.save();
    ctx.globalAlpha = fade;
    // 斜飞风雪万箭雨背景（悲壮氛围）
    ctx.strokeStyle = 'rgba(220, 210, 200, 0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const rx = ((i * 97 + time * 420) % WORLD.width);
      const ry = ((i * 63 + time * 520) % gx);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - dir * 32, ry - 42);
      ctx.stroke();
    }
    // 百道猩红炽烈枪芒从杨再兴身前密集突刺撕裂敌阵
    const rushX = f.x + dir * (p * 420);
    for (let k = 0; k < 7; k++) {
      const kp = Math.max(0, Math.min(1, (p - k * 0.06) / 0.45));
      if (kp <= 0) continue;
      const ly = gx - 42 - k * 24 + Math.sin(k * 2.1) * 14;
      const len = 180 + kp * 260;
      const lg = ctx.createLinearGradient(rushX - dir * 80, ly, rushX + dir * len, ly);
      lg.addColorStop(0, 'rgba(255, 64, 48, 0)');
      lg.addColorStop(0.6, '#FF3B2E');
      lg.addColorStop(1, '#FFF4D0');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 8 - (k % 3);
      ctx.beginPath();
      ctx.moveTo(rushX - dir * 80, ly);
      ctx.lineTo(rushX + dir * len, ly);
      ctx.stroke();
    }
    ctx.restore();
  } else if (id === 'changyuchun') {
    // 常遇春 · 虎贲破江山：采石矶江浪滔天 + 烈焰虎头战舰破浪冲阵 + 十万金戈火光横扫！
    ctx.save();
    ctx.globalAlpha = fade;
    const shipX = f.x + dir * (-80 + p * 560);
    // 滔天金色江浪翻涌
    ctx.fillStyle = 'rgba(232, 146, 38, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, gx);
    for (let wx = 0; wx <= WORLD.width; wx += 80) {
      ctx.lineTo(wx, gx - 34 - Math.abs(Math.sin(wx * 0.015 + time * 10)) * 42);
    }
    ctx.lineTo(WORLD.width, gx);
    ctx.closePath();
    ctx.fill();

    // 烈焰虎头战舰虚影冲锋破阵
    ctx.save();
    ctx.translate(shipX, gx - 48);
    ctx.scale(dir, 1);
    const hullG = ctx.createLinearGradient(-120, 0, 110, 0);
    hullG.addColorStop(0, 'rgba(180, 42, 24, 0)');
    hullG.addColorStop(0.55, 'rgba(224, 96, 28, 0.85)');
    hullG.addColorStop(1, '#FFE478');
    ctx.fillStyle = hullG;
    ctx.beginPath();
    ctx.moveTo(-130, 46);
    ctx.lineTo(-95, -24);
    ctx.lineTo(95, -42);
    ctx.lineTo(135, -72);
    ctx.lineTo(118, 46);
    ctx.closePath();
    ctx.fill();
    // 烈焰风帆
    ctx.fillStyle = 'rgba(255, 198, 72, 0.72)';
    ctx.beginPath();
    ctx.moveTo(-24, -26);
    ctx.quadraticCurveTo(54, -95, 18, -175);
    ctx.lineTo(-42, -145);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  ctx.restore();
}

function getSkinnedHeroArt(general) {
  if (!general || general.isSoldier) return null;
  const skinIdx = general.skinIdx || (general.palette && general.palette._skinIdx) || 0;
  return _getSkinnedHeroArt(general.id, general.palette, skinIdx);
}

// Shared ink-wash / retro 16-bit pixel portrait used on Select screen, HUD avatars, and Ultimate cut-ins
function drawGeneralPortrait(ctx, general, cx, cy, radius, facing = 1, pixelMode = false) {
  const pal = general.palette || {};
  const skinIdx = general.skinIdx || (pal && pal._skinIdx) || 0;
  const artImg = general && !general.isSoldier ? _getSkinnedHeroArt(general.id, pal, skinIdx) : null;
  if (artImg) {
    const focus = HERO_FACE_FOCUS[general.id] || { cx: 0.5, cy: 0.34, span: 0.42 };
    const iw = artImg.naturalWidth || artImg.width || 336;
    const ih = artImg.naturalHeight || artImg.height || 448;
    const cropSz = Math.min(iw, ih) * focus.span;
    const sx = Math.max(0, Math.min(iw - cropSz, iw * focus.cx - cropSz * 0.5));
    const sy = Math.max(0, Math.min(ih - cropSz, ih * focus.cy - cropSz * 0.5));
    ctx.save();
    ctx.beginPath();
    if (pixelMode === 'octagon') {
      const cut = radius * 0.28;
      ctx.moveTo(cx - radius + cut, cy - radius);
      ctx.lineTo(cx + radius - cut, cy - radius);
      ctx.lineTo(cx + radius, cy - radius + cut);
      ctx.lineTo(cx + radius, cy + radius - cut);
      ctx.lineTo(cx + radius - cut, cy + radius);
      ctx.lineTo(cx - radius + cut, cy + radius);
      ctx.lineTo(cx - radius, cy + radius - cut);
      ctx.lineTo(cx - radius, cy - radius + cut);
      ctx.closePath();
    } else if (pixelMode === 'square') {
      ctx.rect(cx - radius, cy - radius, radius * 2, radius * 2);
    } else {
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    }
    ctx.clip();
    ctx.translate(cx, cy);
    if (facing < 0) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(artImg, sx, sy, cropSz, cropSz, -radius, -radius, radius * 2, radius * 2);
    // 高阶已解锁皮肤叠加细腻金属边缘辉光与主题色光环
    if (skinIdx >= 1) {
      const glowHex = pal.glow || (skinIdx >= 3 ? '#E084FF' : '#E8BE60');
      const rim = ctx.createRadialGradient(0, 0, radius * 0.52, 0, 0, radius);
      rim.addColorStop(0, 'rgba(0,0,0,0)');
      rim.addColorStop(1, skinIdx >= 3 ? 'rgba(224, 132, 255, 0.48)' : `${glowHex}55`);
      ctx.fillStyle = rim;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }
    ctx.restore();
    return;
  }

  // 无原画兜底（小兵等）：暗金玄墨烟云厚涂写实肖像
  const dp = _toDarkGoldPalette(pal);
  ctx.save();
  ctx.beginPath();
  if (pixelMode === 'octagon') {
    const cut = radius * 0.28;
    ctx.moveTo(cx - radius + cut, cy - radius);
    ctx.lineTo(cx + radius - cut, cy - radius);
    ctx.lineTo(cx + radius, cy - radius + cut);
    ctx.lineTo(cx + radius, cy + radius - cut);
    ctx.lineTo(cx + radius - cut, cy + radius);
    ctx.lineTo(cx - radius + cut, cy + radius);
    ctx.lineTo(cx - radius, cy + radius - cut);
    ctx.lineTo(cx - radius, cy - radius + cut);
    ctx.closePath();
  } else if (pixelMode === 'square') {
    ctx.rect(cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  }
  ctx.clip();

  // 深玄墨 + 暗古铜暖烟云背景
  const bg = ctx.createRadialGradient(cx + radius * 0.18 * facing, cy - radius * 0.28, radius * 0.06, cx, cy, radius * 1.15);
  bg.addColorStop(0, _mixHex(dp.primary || '#3A281A', '#563B20', 0.48));
  bg.addColorStop(0.52, '#1E1510');
  bg.addColorStop(1, '#090706');
  ctx.fillStyle = bg;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  // 柔和斜向暗金烽烟光束
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = '#E8BE68';
  ctx.lineWidth = Math.max(1.2, radius * 0.08);
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy + radius * 0.5);
  ctx.lineTo(cx + radius * 0.8, cy - radius);
  ctx.stroke();
  ctx.restore();

  // 放大肖像占比，呈厚重肩甲 + 聚焦面部写实构图
  ctx.save();
  ctx.translate(cx, cy + radius * 0.56);
  ctx.scale(facing * (radius / 26), radius / 26);

  // 暗金重甲宽肩披风
  const cloakG = ctx.createLinearGradient(-28, -10, 28, 24);
  cloakG.addColorStop(0, '#0E0A08');
  cloakG.addColorStop(0.55, dp.secondary || '#241914');
  cloakG.addColorStop(1, '#120D0A');
  ctx.fillStyle = cloakG;
  ctx.beginPath();
  ctx.ellipse(-3, 14, 34, 24, 0, Math.PI, 0, true);
  ctx.fill();

  const shG = ctx.createLinearGradient(-28, -8, 28, 22);
  shG.addColorStop(0, _mixHex(dp.primary, '#0A0807', 0.55));
  shG.addColorStop(0.55, dp.primary);
  shG.addColorStop(1, _mixHex(dp.accent || '#D8AE58', '#4A3418', 0.35));
  ctx.fillStyle = shG;
  ctx.strokeStyle = 'rgba(14, 9, 6, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 12, 29, 20, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 暗金护领与肩甲高光
  ctx.strokeStyle = dp.accent || '#D8AE58';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 2, 12, 0.25, Math.PI - 0.25);
  ctx.stroke();

  // 聚焦立体头部（含暗金材质盘头盔冠饰）
  ctx.save();
  ctx.translate(-1, 50);
  drawHead(ctx, general.id, dp, '#120C08', 0, 0, false);
  ctx.restore();
  ctx.restore();

  // 顶部与边缘油画级暗角压边 + 暖金轮廓辉光
  const vig = ctx.createRadialGradient(cx + radius * 0.1 * facing, cy - radius * 0.1, radius * 0.42, cx, cy, radius * 1.04);
  vig.addColorStop(0, 'rgba(255, 228, 168, 0.06)');
  vig.addColorStop(0.62, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(6, 4, 3, 0.78)');
  ctx.fillStyle = vig;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  if (skinIdx >= 1) {
    const rim = ctx.createRadialGradient(cx, cy, radius * 0.58, cx, cy, radius);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(1, skinIdx >= 3 ? 'rgba(224, 132, 255, 0.42)' : 'rgba(232, 190, 96, 0.34)');
    ctx.fillStyle = rim;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }
  ctx.restore();
}

// High-Detail Dynamic Ancient Chinese Scroll Portrait for Select & Royal Armory
function drawHeroShowcaseBust(ctx, general, cx, cy, scale, time, facing = 1, backView = false) {
  const id = general.id;
  const rawPal = general.palette || {};
  const skinIdx = general.skinIdx || rawPal._skinIdx || 0;
  const isUltimate = !!(general.isUltimate || skinIdx === 3);

  // 优先渲染带护脸主题重塑的国漫动态立绘（4层 Live2D 呼吸微动 + 扫刃流光 + 点睛眸光 + 12套前后双景深皮肤动画！）
  const artImg = !backView ? _getSkinnedHeroArt(id, rawPal, skinIdx) : null;
  if (artImg) {
    const iw = artImg.naturalWidth || artImg.width || 336;
    const ih = artImg.naturalHeight || artImg.height || 448;
    const safeT = Number.isFinite(time) ? time : 0;
    const breathPhase = safeT * 2.15;
    const breathY = Math.sin(breathPhase) * 2.2;
    const drawW = 152 * scale;
    const drawH = 202 * scale;
    const topY = -drawH * 0.52;
    const glow = rawPal.glow || rawPal.accent || '#FFE084';
    const eyeCol = rawPal._eyeGlow || glow;

    ctx.save();
    ctx.translate(cx, cy - 26 * scale + breathY);
    ctx.scale(facing, 1);

    // Layer 1: 后景神环与 12 套单皮肤专属主题大意象（与实战 100% 同步！）
    if (isUltimate) {
      drawUltimateAura(ctx, rawPal, safeT, scale * 1.18, 0, -6 * scale);
    }
    if (skinIdx >= 1) {
      drawSkinBackOrnament(ctx, id, rawPal, safeT, scale * 1.28, 0, -10 * scale);
    }

    // Layer 2: 32-bit 街机动态立绘分层弹性呼吸微动（关闭插值保持像素边缘锐利清脆！）
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const strips = 14;
    const srcStripH = ih / strips;
    const dstStripH = drawH / strips;
    const swayAmp = (skinIdx >= 1 ? 2.4 : 1.5) * scale;
    for (let s = 0; s < strips; s++) {
      const frac = s / (strips - 1); // 0=头顶, 0.35=脸/肩, 0.65=胸甲, 1.0=战袍下摆
      // 头部保持稳重微昂、胸腔呼吸外扩、下摆随风摇曳
      const chestFactor = Math.exp(-Math.pow((frac - 0.58) / 0.24, 2));
      const hemFactor = Math.max(0, (frac - 0.45) / 0.55);
      const sxScale = 1 + Math.sin(breathPhase) * 0.015 * chestFactor + Math.sin(safeT * 1.6 + frac * 2.2) * 0.008 * hemFactor;
      const dxShift = Math.sin(safeT * 2.4 - frac * 2.6) * swayAmp * hemFactor * hemFactor
        + Math.sin(safeT * 1.35) * (0.8 * scale) * (1 - frac);
      const dyLift = Math.sin(breathPhase - frac * 0.65) * (1.4 * scale) * (1 - frac * 0.5);
      const sy = Math.min(ih - 1, Math.floor(s * srcStripH));
      const sh = Math.max(1, Math.min(ih - sy, Math.ceil(srcStripH + 1)));
      const sw = drawW * sxScale;
      ctx.drawImage(
        artImg,
        0, sy, iw, sh,
        -sw * 0.5 + dxShift, topY + s * dstStripH + dyLift, sw, dstStripH + 1.2
      );
    }

    // 底部柔和渐隐融合进展示台暗影，避免生硬矩形下边缘
    const fadeBot = ctx.createLinearGradient(0, drawH * 0.16, 0, drawH * 0.48);
    fadeBot.addColorStop(0, 'rgba(14, 10, 8, 0)');
    fadeBot.addColorStop(1, 'rgba(14, 10, 8, 0.90)');
    ctx.fillStyle = fadeBot;
    ctx.fillRect(-drawW * 0.54, drawH * 0.14, drawW * 1.08, drawH * 0.36);

    // Layer 3: 周期性斜向扫刃金属流光（原皮淡金、高阶皮肤按主题寒霜/熔岩/紫电/青龙流光掠过战甲与神兵！）
    const sheenPeriod = skinIdx >= 2 ? 2.8 : 3.6;
    const sheenP = (safeT % sheenPeriod) / sheenPeriod;
    if (sheenP < 0.42) {
      const sp = sheenP / 0.42;
      const sweepX = -drawW * 0.72 + sp * (drawW * 1.44);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-drawW * 0.48, topY + 2, drawW * 0.96, drawH * 0.92);
      ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.sin(sp * Math.PI) * (skinIdx >= 3 ? 0.52 : skinIdx >= 1 ? 0.38 : 0.20);
      ctx.translate(sweepX, -drawH * 0.04);
      ctx.rotate(-0.42);
      const shG = ctx.createLinearGradient(-drawW * 0.18, 0, drawW * 0.18, 0);
      shG.addColorStop(0, 'rgba(255,255,255,0)');
      shG.addColorStop(0.5, skinIdx >= 1 ? glow : '#FFE8A4');
      shG.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = shG;
      ctx.fillRect(-drawW * 0.18, -drawH * 0.75, drawW * 0.36, drawH * 1.5);
      ctx.restore();
    }

    // 高阶皮肤专属边缘主题光晕 + 精准双眸点睛燃芒（绝不糊脸，只点神采！）
    if (skinIdx >= 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const sg = ctx.createRadialGradient(0, -drawH * 0.1, drawW * 0.16, 0, 0, drawW * 0.62);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.72, `${glow}22`);
      sg.addColorStop(1, `${glow}54`);
      ctx.fillStyle = sg;
      ctx.fillRect(-drawW * 0.5, topY, drawW, drawH);

      // 2/3阶皮肤：基于 HERO_FACE_FOCUS 的极克制双眸国漫微芒脉冲
      if (skinIdx >= 2) {
        const focus = HERO_FACE_FOCUS[id] || { cx: 0.5, cy: 0.32, span: 0.42 };
        const exCenter = (focus.cx - 0.5) * drawW;
        const eyCenter = topY + (focus.cy - 0.015) * drawH + Math.sin(breathPhase) * (0.9 * scale);
        const eyeHalfGap = drawW * focus.span * 0.135;
        const glint = 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(safeT * 3.1), 2);
        ctx.globalAlpha = glint * (isUltimate ? 0.85 : 0.62);
        for (const dir of [-1, 1]) {
          const ex = exCenter + dir * eyeHalfGap;
          const eg = ctx.createRadialGradient(ex, eyCenter, 0.4, ex, eyCenter, (isUltimate ? 7.2 : 5.2) * scale);
          eg.addColorStop(0, '#FFFFFF');
          eg.addColorStop(0.35, eyeCol);
          eg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = eg;
          ctx.beginPath();
          ctx.arc(ex, eyCenter, (isUltimate ? 7.2 : 5.2) * scale, 0, Math.PI * 2);
          ctx.fill();
          // 细锐横向星芒眼风
          if (isUltimate) {
            ctx.strokeStyle = eyeCol;
            ctx.lineWidth = 1.1 * scale;
            ctx.beginPath();
            ctx.moveTo(ex - 9 * scale, eyCenter);
            ctx.lineTo(ex + 9 * scale, eyCenter);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
    ctx.restore(); // end art layers

    // Layer 4: 12 套皮肤专属前景立体穿梭特效（游龙灵弧/火星/飞雪/紫电/飞花金羽/御剑寒芒从人物胸前掠过！）
    if (skinIdx >= 1) {
      drawSkinForegroundFx(ctx, id, rawPal, safeT, scale * 1.32, 0, -4 * scale);
    }

    ctx.restore();
    return;
  }

  const pal = _toDarkGoldPalette(rawPal);
  const ink = '#100B08';
  const glow = pal.glow || pal.accent || '#D8AE58';
  const sway = Math.sin(time * 2.5) * 7.5;
  const sway2 = Math.cos(time * 3.1) * 5.5;
  const breath = Math.sin(time * 2.4) * 2.8;
  const poseTilt = -0.045 + Math.sin(time * 1.7) * 0.022;

  const isFemale = id === 'mulan' || id === 'muguiying';
  const isHeavyTiger = ['xiangyu', 'lvbu', 'licunxiao', 'changyuchun', 'qinqiong'].includes(id);
  const isSwiftArcher = ['huoqubing', 'liguang', 'xuerengui', 'guanyu'].includes(id);

  ctx.save();
  ctx.translate(cx, cy + breath);
  ctx.scale(facing * scale, scale);

  if (isUltimate) {
    drawUltimateAura(ctx, pal, time, 1.15, -2, -14);
  }
  if (pal && pal._skinIdx >= 1) {
    drawSkinBackOrnament(ctx, id, pal, time, 1.05, -2, -6);
  }

  // 0. Ancient Ink-Wash Moon Disc & Rotating Seal Ring behind character
  ctx.save();
  const moonG = ctx.createRadialGradient(-4, -18, 6, -4, -18, 72);
  moonG.addColorStop(0, isUltimate ? 'rgba(255, 224, 255, 0.34)' : 'rgba(255, 244, 212, 0.20)');
  moonG.addColorStop(0.55, glow.startsWith('#') ? `${glow}24` : 'rgba(212, 165, 68, 0.14)');
  moonG.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = moonG;
  ctx.beginPath();
  ctx.arc(-4, -18, 72, 0, Math.PI * 2);
  ctx.fill();

  // Rotating subtle ancient ring
  ctx.translate(-4, -18);
  ctx.rotate(time * 0.28);
  ctx.strokeStyle = isUltimate ? 'rgba(232, 144, 255, 0.65)' : 'rgba(232, 194, 112, 0.32)';
  ctx.lineWidth = isUltimate ? 1.8 : 1.2;
  ctx.setLineDash([10, 7, 3, 7]);
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 0b. Dynamic Flowing Silk Ribbons (飘逸古风丝带)
  ctx.save();
  ctx.strokeStyle = pal.trim || glow;
  ctx.lineWidth = isFemale ? 3.2 : 2.6;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.moveTo(-20, -6);
  ctx.bezierCurveTo(-52, -16 + sway * 1.1, -68 + sway2, 18, -56 + sway * 1.4, 54);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(18, -8);
  ctx.bezierCurveTo(46, -24 - sway * 0.9, 64 - sway2, 12, 52 - sway * 1.2, 48);
  ctx.stroke();
  ctx.restore();

  // Apply dynamic heroic stance tilt
  ctx.rotate(poseTilt);

  // 1. Billowing Wind-Swept Heroic Cape (猎猎大氅)
  ctx.save();
  const capeG = ctx.createLinearGradient(-50, -22, 44, 72);
  capeG.addColorStop(0, pal.secondary || pal.primary);
  capeG.addColorStop(0.58, pal.primary);
  capeG.addColorStop(1, '#120C09');
  ctx.fillStyle = capeG;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-26, -12);
  ctx.quadraticCurveTo(-58 + sway * 0.85, 22, -52 + sway * 1.25, 68);
  ctx.quadraticCurveTo(-24 + sway * 0.6, 60 + sway2 * 0.4, 0 + sway * 0.4, 68);
  ctx.quadraticCurveTo(24 + sway * 0.3, 62 - sway2 * 0.3, 46 + sway * 0.55, 68);
  ctx.quadraticCurveTo(48, 22, 26, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 1b. Quiver of feathered arrows behind shoulder for Li Guang / Huo Qubing
  if (id === 'liguang' || id === 'huoqubing') {
    ctx.save();
    ctx.translate(-22, -2);
    ctx.rotate(-0.45);
    ctx.fillStyle = '#5A3A22';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-6, -18, 12, 34, 3);
    ctx.fill();
    ctx.stroke();
    for (let ai = -1; ai <= 1; ai++) {
      ctx.strokeStyle = '#EADDC0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ai * 3, -18);
      ctx.lineTo(ai * 3.5, -28);
      ctx.stroke();
      ctx.fillStyle = ai === 0 ? '#D93B2B' : '#FFF8E8';
      ctx.beginPath();
      ctx.ellipse(ai * 3.5, -30, 2.2, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Four Distinct Ancient Garment & Armor Silhouettes!
  ctx.save();
  const bodyG = ctx.createLinearGradient(-32, -16, 32, 68);
  bodyG.addColorStop(0, pal.primary);
  bodyG.addColorStop(0.55, pal.secondary || pal.primary);
  bodyG.addColorStop(1, '#1A130E');

  if (isFemale) {
    // 巾帼女将: 凤翎云肩 + 收腰锦绣战袍 + 交叉红/金丝绦
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-29, 68);
    ctx.quadraticCurveTo(-22, 26, -19, 8);
    ctx.quadraticCurveTo(-28, -2, -22, -12);
    ctx.lineTo(22, -12);
    ctx.quadraticCurveTo(28, -2, 19, 8);
    ctx.quadraticCurveTo(22, 26, 29, 68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ornate scalloped phoenix cloud-collar (凤翎云肩)
    ctx.fillStyle = pal.accent || '#E5BE6E';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-24, -8);
    ctx.quadraticCurveTo(-16, 6, -6, 2);
    ctx.quadraticCurveTo(0, 12, 6, 2);
    ctx.quadraticCurveTo(16, 6, 24, -8);
    ctx.lineTo(16, -14);
    ctx.quadraticCurveTo(0, -4, -16, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Waist sash
    ctx.fillStyle = pal.trim || '#D93B2B';
    ctx.fillRect(-19, 28, 38, 7);
    ctx.strokeRect(-19, 28, 38, 7);
  } else if (isHeavyTiger) {
    // 重甲猛将: 兽首吞肩尖角甲 + 山文/鱼鳞胸甲 + 错金斜带
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-36, 68);
    ctx.quadraticCurveTo(-40, 12, -26, -12);
    ctx.lineTo(26, -12);
    ctx.quadraticCurveTo(40, 12, 36, 68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Scale armor pattern lines across chest
    ctx.strokeStyle = 'rgba(229, 190, 110, 0.35)';
    ctx.lineWidth = 1.2;
    for (let r = 0; r < 3; r++) {
      const ry = 8 + r * 12;
      ctx.beginPath();
      ctx.moveTo(-22 + r * 2, ry);
      ctx.quadraticCurveTo(0, ry + 7, 22 - r * 2, ry);
      ctx.stroke();
    }

    // Spiked Tiger-Head Shoulder Guards (兽吞尖甲)
    const drawBeastShoulder = (px, dir) => {
      ctx.save();
      ctx.translate(px, -2);
      ctx.fillStyle = pal.primary;
      ctx.strokeStyle = pal.accent || '#E5BE6E';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(dir * 22, -16);
      ctx.quadraticCurveTo(dir * 24, 2, dir * 14, 14);
      ctx.lineTo(-dir * 8, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gold beast eye/crest
      ctx.fillStyle = pal.accent || '#FFE084';
      ctx.beginPath();
      ctx.arc(dir * 7, -2, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawBeastShoulder(-25, -1);
    drawBeastShoulder(25, 1);
  } else if (isSwiftArcher) {
    // 轻骑/神射/白袍/武圣: 斜襟战袍 + 轻甲护肩 + 腰带玉扣
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-32, 68);
    ctx.quadraticCurveTo(-34, 14, -22, -11);
    ctx.lineTo(22, -11);
    ctx.quadraticCurveTo(34, 14, 32, 68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Diagonal Han/Tang robe lapel (右衽斜襟)
    ctx.strokeStyle = pal.accent || '#E5BE6E';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-14, -10);
    ctx.lineTo(18, 34);
    ctx.lineTo(24, 66);
    ctx.stroke();

    // Asymmetric single/light shoulder guard
    ctx.fillStyle = pal.secondary || pal.primary;
    ctx.strokeStyle = pal.accent || '#E5BE6E';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-22, -10);
    ctx.quadraticCurveTo(-38, -4, -36, 14);
    ctx.lineTo(-18, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // 儒将/统帅: 大襟交领锦绣战袍 + 龙纹/云纹刺绣 + 玉带
    ctx.fillStyle = bodyG;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-34, 68);
    ctx.quadraticCurveTo(-36, 14, -24, -11);
    ctx.lineTo(24, -11);
    ctx.quadraticCurveTo(36, 14, 34, 68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crossed Scholar-General Robe Lapels (古风交领)
    ctx.fillStyle = pal.trim || pal.accent || '#CFA042';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-16, -12);
    ctx.lineTo(10, 26);
    ctx.lineTo(4, 30);
    ctx.lineTo(-20, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(16, -12);
    ctx.lineTo(-4, 16);
    ctx.lineTo(0, 20);
    ctx.lineTo(20, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Imperial Jade Belt & Gold Emblem (玉带金章)
    ctx.fillStyle = '#241812';
    ctx.fillRect(-28, 34, 56, 8);
    ctx.strokeStyle = pal.accent || '#FFE084';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-28, 34, 56, 8);
    ctx.fillStyle = pal.accent || '#FFE084';
    ctx.beginPath();
    ctx.roundRect(-8, 32, 16, 12, 3);
    ctx.fill();
    ctx.stroke();
  }

  // High-collar trim around neck
  ctx.fillStyle = pal.trim || pal.accent || '#C99B3B';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-14, -12);
  ctx.quadraticCurveTo(0, -1, 14, -12);
  ctx.lineTo(11, -4);
  ctx.quadraticCurveTo(0, 5, -11, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Helper: 流畅两段曲肘解剖手臂 + 贴合弧形袖口 + 国漫水墨一体手型（彻底淘汰长方形直棍！）
  const drawBustHand = (hx, hy, ang, pose) => {
    const skin = pal.skin || '#DDA982';
    const skinOut = '#6A3F28';
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang);
    ctx.fillStyle = skin;
    ctx.strokeStyle = skinOut;
    ctx.lineWidth = 1.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (pose === 'grip') {
      ctx.beginPath();
      ctx.moveTo(-4.5, -3.2);
      ctx.quadraticCurveTo(2.0, -5.8, 6.8, -4.0);
      ctx.quadraticCurveTo(9.0, -1.5, 8.2, 2.2);
      ctx.quadraticCurveTo(6.4, 5.2, 1.8, 5.2);
      ctx.quadraticCurveTo(-2.4, 4.4, -4.5, 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(84, 48, 30, 0.42)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(2.6, -1.6); ctx.quadraticCurveTo(6.0, -1.2, 7.6, -0.4);
      ctx.moveTo(2.2, 1.4);  ctx.quadraticCurveTo(5.2, 1.8, 6.8, 2.4);
      ctx.stroke();
      // 虎口斜扣拇指
      ctx.strokeStyle = skinOut;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(-3.0, -2.2);
      ctx.quadraticCurveTo(1.2, -6.5, 5.8, -4.2);
      ctx.quadraticCurveTo(6.5, -2.6, 4.0, -1.8);
      ctx.quadraticCurveTo(0.8, -2.2, -2.4, -0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pose === 'fist') {
      ctx.beginPath();
      ctx.moveTo(-4.0, -3.2);
      ctx.quadraticCurveTo(2.2, -5.6, 6.4, -3.6);
      ctx.quadraticCurveTo(8.2, -0.6, 7.2, 3.0);
      ctx.quadraticCurveTo(5.0, 5.2, 1.0, 5.0);
      ctx.quadraticCurveTo(-2.4, 4.2, -4.0, 2.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(84, 48, 30, 0.44)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(2.0, -2.4); ctx.quadraticCurveTo(5.4, -1.8, 6.4, 0.4);
      ctx.moveTo(1.6, 0.8);  ctx.quadraticCurveTo(4.6, 1.4, 5.8, 2.6);
      ctx.stroke();
    } else if (pose === 'blade') {
      // 剑指 / 扶须优雅手势
      ctx.beginPath();
      ctx.moveTo(-4.0, -3.2);
      ctx.quadraticCurveTo(2.4, -5.0, 7.2, -3.4);
      ctx.quadraticCurveTo(12.2, -3.2, 15.2, -1.8);
      ctx.quadraticCurveTo(15.6, -0.2, 14.2, 0.8);
      ctx.lineTo(7.4, 1.6);
      ctx.quadraticCurveTo(7.8, 4.6, 3.6, 5.0);
      ctx.quadraticCurveTo(0.4, 4.6, -4.0, 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(84, 48, 30, 0.46)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(7.8, -1.3); ctx.lineTo(14.0, -0.9);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-4.0, -3.0);
      ctx.quadraticCurveTo(2.4, -4.8, 6.2, -3.4);
      ctx.quadraticCurveTo(9.0, -2.2, 8.8, 1.0);
      ctx.quadraticCurveTo(7.2, 4.6, 2.8, 4.8);
      ctx.quadraticCurveTo(-1.0, 4.4, -4.0, 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawSculptedBustArm = (sx, sy, upperAng, elbowBend, uLen, fLen, handStyle = 'open') => {
    const ex = sx + Math.cos(upperAng) * uLen;
    const ey = sy + Math.sin(upperAng) * uLen;
    const foreAng = upperAng + elbowBend;
    const wx = ex + Math.cos(foreAng) * fLen;
    const wy = ey + Math.sin(foreAng) * fLen;
    const nx1 = -Math.sin(upperAng), ny1 = Math.cos(upperAng);
    const nx2 = -Math.sin(foreAng), ny2 = Math.cos(foreAng);
    const midA = upperAng + elbowBend * 0.5;
    const nmx = -Math.sin(midA), nmy = Math.cos(midA);
    const rSh = isFemale ? 6.4 : (isHeavyTiger ? 8.8 : 7.6);
    const rEl = rSh * 0.82;
    const rWr = rSh * 0.58;

    ctx.save();
    // 手部先画在袖口下方，自然从衣袖伸出
    if (handStyle !== 'none') {
      drawBustHand(wx, wy, foreAng, handStyle);
    }
    // 流畅肩->肘->腕连续袖管轮廓
    const armG = ctx.createLinearGradient(sx, sy, wx, wy);
    armG.addColorStop(0, pal.primary);
    armG.addColorStop(0.7, pal.secondary || pal.primary);
    armG.addColorStop(1, '#1A120E');
    ctx.fillStyle = armG;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + nx1 * rSh, sy + ny1 * rSh);
    ctx.quadraticCurveTo(ex + nmx * rEl * 1.12, ey + nmy * rEl * 1.12, wx + nx2 * rWr, wy + ny2 * rWr);
    ctx.quadraticCurveTo(wx + Math.cos(foreAng) * 2.0, wy + Math.sin(foreAng) * 2.0, wx - nx2 * rWr, wy - ny2 * rWr);
    ctx.quadraticCurveTo(ex - nmx * rEl * 0.90, ey - nmy * rEl * 0.90, sx - nx1 * rSh, sy - ny1 * rSh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 贴合袖口弧形金线织锦镶边（无长方形块）
    const cxC = ex + Math.cos(foreAng) * (fLen * 0.84);
    const cyC = ey + Math.sin(foreAng) * (fLen * 0.84);
    ctx.strokeStyle = pal.accent || '#E5BE6E';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cxC + nx2 * (rWr * 0.96), cyC + ny2 * (rWr * 0.96));
    ctx.quadraticCurveTo(cxC + Math.cos(foreAng) * 1.8, cyC + Math.sin(foreAng) * 1.8, cxC - nx2 * (rWr * 0.96), cyC - ny2 * (rWr * 0.96));
    ctx.stroke();
    ctx.restore();
    return { wx, wy, foreAng };
  };

  if (backView) {
    // 3. Back View: Weapon slung diagonally behind back, then ornate back cloak + embroidery + head back!
    ctx.save();
    ctx.translate(4, 24);
    ctx.rotate(-1.12 + Math.sin(time * 1.6) * 0.025);
    ctx.scale(0.62, 0.62);
    drawWeapon(ctx, id, pal, 0, time, sway, general.weaponSkin || null);
    ctx.restore();

    // Back-side curved arms resting naturally at waist
    drawSculptedBustArm(-23, 2, 1.92 + Math.sin(time * 2.2) * 0.04, -0.45, 20, 18, 'open');
    drawSculptedBustArm(23, 2, 1.22 - Math.sin(time * 2.2) * 0.04, 0.45, 20, 18, 'open');

    // Full Back Cloak draping over torso with embroidered ancient crest
    ctx.save();
    const bCape = ctx.createLinearGradient(-34, -14, 34, 68);
    bCape.addColorStop(0, pal.secondary || pal.primary);
    bCape.addColorStop(0.55, pal.primary);
    bCape.addColorStop(1, '#140D09');
    ctx.fillStyle = bCape;
    ctx.strokeStyle = pal.accent || '#E5BE6E';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-26, -12);
    ctx.lineTo(26, -12);
    ctx.quadraticCurveTo(40 + sway * 0.5, 24, 38 + sway * 0.8, 68);
    ctx.quadraticCurveTo(0, 58 + sway2 * 0.3, -38 + sway * 0.9, 68);
    ctx.quadraticCurveTo(-40 + sway * 0.5, 24, -26, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold embroidered dorsal crest + title seal
    ctx.strokeStyle = 'rgba(255, 228, 136, 0.62)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(sway * 0.25, 24, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 232, 152, 0.80)';
    ctx.font = isEn() ? 'bold 11px sans-serif' : 'bold 16px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(generalSealEn(general, general.titleSeal || '武'), sway * 0.25, 24);
    ctx.restore();

    // Back of head & hair/helmet guard
    ctx.save();
    ctx.translate(0, 62);
    ctx.scale(1.38, 1.38);
    drawHead(ctx, id, pal, ink, sway, time, false, true);
    ctx.restore();
  } else {
    // 3. Front / 3-Quarter View: 按人物流派完整展示武器（立框内清晰可见刀锋/枪尖/戟月）+ 自然曲肘手臂！
    const armWave = Math.sin(time * 2.1) * 0.04;
    const isPolearmBust = ['xiangyu', 'guanyu', 'lvbu', 'yuefei', 'yangzaixing', 'xuerengui', 'changyuchun', 'muguiying', 'zhaokuangyin', 'licunxiao'].includes(id);
    const isBowBust = id === 'liguang';

    // 先画左（副）臂：按流派分化姿态（关羽扶须、赵匡胤起手拳、剑客剑指、猛将垂侧握拳）
    if (id === 'guanyu') {
      drawSculptedBustArm(-23, 2, 1.48 + armWave, -1.25, 19, 17, 'blade');
    } else if (id === 'zhaokuangyin') {
      drawSculptedBustArm(-24, 2, 1.38 + armWave, -1.08, 19, 18, 'fist');
    } else if (isHeavyTiger) {
      drawSculptedBustArm(-26, 2, 1.98 + armWave, -0.42, 21, 18, 'fist');
    } else {
      drawSculptedBustArm(-23, 2, 1.86 + armWave, -0.78, 19, 17, 'blade');
    }

    // 右（主）臂自然曲肘抬至胸侧握兵，先算出腕点使武器精准穿过手心且刀刃/枪尖完整留在立绘框内！
    const rShX = isHeavyTiger ? 24 : 21;
    const rShY = 2;
    const rUpperA = 1.24 + armWave * 0.6;
    const rElbowB = -0.82;
    const rULen = 19, rFLen = 17;
    const rElX = rShX + Math.cos(rUpperA) * rULen;
    const rElY = rShY + Math.sin(rUpperA) * rULen;
    const rForeA = rUpperA + rElbowB;
    const gripX = rElX + Math.cos(rForeA) * rFLen;
    const gripY = rElY + Math.sin(rForeA) * rFLen;

    // 完整武器绘制：竖斜高立于武将右前侧（枪尖/刀锋/戟月完整显露在框内右上黄金区，绝不被裁切！）
    ctx.save();
    ctx.translate(gripX - 4, gripY + 4);
    const wAng = isBowBust ? -1.42 : isPolearmBust ? -1.46 : -1.28;
    const wScale = isPolearmBust ? 0.56 : isBowBust ? 0.64 : 0.66;
    ctx.rotate(wAng + armWave * 0.5);
    ctx.scale(wScale, wScale);
    drawWeapon(ctx, id, pal, 0, time, sway, general.weaponSkin || null);
    ctx.restore();

    // 绘制右（主）曲肘手臂与握柄写意手（扣在兵柄之上，自然真实！）
    drawSculptedBustArm(rShX, rShY, rUpperA, rElbowB, rULen, rFLen, 'grip');

    // 4. Enlarged High-Detail Head with 千人千面 & Natural Blinking
    ctx.save();
    ctx.translate(0, 62);
    ctx.scale(1.38, 1.38);
    drawHead(ctx, id, pal, ink, sway, time, false, false);
    ctx.restore();
  }

  ctx.restore();
}

// Cinematic Entrance Hero Face Close-Up (电影级精致面部特写，融合在真实战场画面中)
function drawHeroFaceCloseUp(ctx, general, cx, cy, scale, time, facing = 1) {
  if (!general) return;
  const pal = general.palette || {};
  const ink = pal.ink || '#140E0B';
  const glow = pal.glow || '#FFE084';
  const sway = Math.sin(time * 3.8) * 4.5;
  const r = 92 * scale;

  ctx.save();
  ctx.translate(cx, cy);

  // Soft atmospheric aura blending into live stage behind
  const aura = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r * 1.42);
  aura.addColorStop(0, `${glow}55`);
  aura.addColorStop(0.65, `${glow}1E`);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.42, 0, Math.PI * 2);
  ctx.fill();

  // Circular cinematic close-up medallion clipped with dramatic ink-gold depth
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  // Translucent tinted backdrop so live battlefield lighting bleeds through
  const bg = ctx.createRadialGradient(0, -r * 0.25, r * 0.1, 0, 0, r * 1.05);
  bg.addColorStop(0, 'rgba(42, 30, 22, 0.84)');
  bg.addColorStop(0.65, `${pal.primary || '#1E1612'}CC`);
  bg.addColorStop(1, 'rgba(12, 8, 6, 0.94)');
  ctx.fillStyle = bg;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Diagonal dramatic rim light streaks behind head
  ctx.strokeStyle = `${glow}44`;
  ctx.lineWidth = 3 * scale;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-r, i * 26 * scale);
    ctx.lineTo(r, i * 26 * scale - 44 * scale);
    ctx.stroke();
  }

  // Ultra-detailed enlarged head + shoulders close-up (同步展示真实穿戴的皮肤换装原画!)
  const closeSkinIdx = general.skinIdx || (pal && pal._skinIdx) || 0;
  const closeArt = !general.isSoldier ? _getSkinnedHeroArt(general.id, pal, closeSkinIdx) : null;
  if (closeArt) {
    const focus = HERO_FACE_FOCUS[general.id] || { cx: 0.5, cy: 0.34, span: 0.42 };
    const iw = closeArt.naturalWidth || closeArt.width || 336;
    const ih = closeArt.naturalHeight || closeArt.height || 448;
    const cropSz = Math.min(iw, ih) * Math.min(0.68, focus.span * 1.45);
    const sx = Math.max(0, Math.min(iw - cropSz, iw * focus.cx - cropSz * 0.5));
    const sy = Math.max(0, Math.min(ih - cropSz, ih * (focus.cy + 0.04) - cropSz * 0.5));
    ctx.save();
    if (facing < 0) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(closeArt, sx, sy, cropSz, cropSz, -r, -r, r * 2, r * 2);
    ctx.restore();
    ctx.save();
    ctx.scale(facing * scale * 2.25, scale * 2.25);
    ctx.translate(-2, 70);
  } else {
    const dp = _toDarkGoldPalette(pal);
    ctx.save();
    ctx.scale(facing * scale * 2.25, scale * 2.25);
    ctx.fillStyle = dp.primary || '#221812';
    ctx.beginPath();
    ctx.ellipse(0, 34, 34, 20, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = dp.accent || '#D8AE58';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.translate(-2, 70);
    drawHead(ctx, general.id, dp, '#120C08', sway, time, false);
  }

  // Subtle fierce eye-glint star flash sweeping across eye line (local y ≈ -68 -> screen y ≈ +2)
  const glint = Math.pow(Math.max(0, Math.sin(time * 4.5)), 6);
  if (glint > 0.1) {
    ctx.save();
    ctx.translate(8, -68);
    ctx.globalAlpha = glint * 0.92;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(0, -5.5); ctx.lineTo(1.3, -1.3);
    ctx.lineTo(7, 0); ctx.lineTo(1.3, 1.3);
    ctx.lineTo(0, 5.5); ctx.lineTo(-1.3, 1.3);
    ctx.lineTo(-7, 0); ctx.lineTo(-1.3, -1.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Warm key-light + cinematic vignette inside close-up lens
  const lensVig = ctx.createRadialGradient(-r * 0.2 * facing, -r * 0.2, r * 0.25, 0, 0, r);
  lensVig.addColorStop(0, 'rgba(255, 244, 210, 0.14)');
  lensVig.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
  lensVig.addColorStop(1, 'rgba(10, 6, 4, 0.62)');
  ctx.fillStyle = lensVig;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  // Ornate double-ring golden-ink medallion rim
  ctx.strokeStyle = '#140C08';
  ctx.lineWidth = 6 * scale;
  ctx.beginPath();
  ctx.arc(0, 0, r + 2 * scale, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = glow;
  ctx.lineWidth = 3.2 * scale;
  ctx.shadowColor = glow;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = 'rgba(255, 245, 212, 0.65)';
  ctx.lineWidth = 1.2 * scale;
  ctx.beginPath();
  ctx.arc(0, 0, r - 6 * scale, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}



module.exports = { drawFighter, drawWeaponShowcase, drawSlashArc, drawProjectile, drawUltimateSetpiece, getSkinnedHeroArt, drawGeneralPortrait, drawHeroShowcaseBust, drawHeroFaceCloseUp };
