// Layered Xuan-paper dark-gold ink-wash battlefield renderer
const { WORLD } = require('../engine/fighter.js');
const { createOffscreenCanvas } = require('../platform/adapter.js');
const { drawGeneralPortrait } = require('./character.js');
const { isEn, generalDisplayName, stageDisplayName, stageDisplaySub, stageDisplaySeal } = require('../i18n/lang.js');

let paperPatternCanvas = null;

function ensurePaperTexture() {
  if (paperPatternCanvas) return paperPatternCanvas;
  const c = createOffscreenCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  // Subtle Xuan-paper fibers & aged speckles
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 4 + Math.random() * 14;
    const ang = Math.random() * Math.PI * 2;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(218, 184, 118, 0.032)' : 'rgba(10, 7, 5, 0.05)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = 'rgba(72, 54, 34, 0.045)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  paperPatternCanvas = c;
  return c;
}

function drawStageBackground(ctx, stage, time, ambient = [], sceneCtx = null) {
  const W = WORLD.width;
  const H = WORLD.height;
  const gY = WORLD.groundY;
  const weather = (sceneCtx && sceneCtx.weather)
    || (stage.particleType === 'rain' ? 'rainstorm' : stage.particleType === 'snow' ? 'snowstorm' : 'sunny');

  // 1. 32-bit CPS2 / NeoGeo Arcade Sky (深靛蓝紫冷顶 + 各战场鲜明街机重彩天际线 + 炽亮烽霞层次)
  const sky = ctx.createLinearGradient(0, -340, 0, gY);
  sky.addColorStop(0, '#0C0F22');
  sky.addColorStop(0.28, stage.skyTop || '#1A203A');
  sky.addColorStop(0.66, stage.skyMid);
  sky.addColorStop(1, stage.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, -420, W, gY + 440);

  // 轻薄街机景深对比衬幕（告别厚重黑灰水墨压暗，保留战场鲜亮色彩同时托出前景像素名将）
  const arcadeDepthVeil = ctx.createLinearGradient(0, -320, 0, gY);
  arcadeDepthVeil.addColorStop(0, 'rgba(8, 10, 24, 0.34)');
  arcadeDepthVeil.addColorStop(0.50, 'rgba(12, 10, 20, 0.14)');
  arcadeDepthVeil.addColorStop(0.84, 'rgba(28, 16, 12, 0.08)');
  arcadeDepthVeil.addColorStop(1, 'rgba(14, 10, 16, 0.22)');
  ctx.fillStyle = arcadeDepthVeil;
  ctx.fillRect(0, -420, W, gY + 440);

  // 地平线高饱和街机烽火暖霞 / 寒霜辉光
  const horizonGlow = ctx.createRadialGradient(W * 0.5, gY - 20, 36, W * 0.5, gY - 20, W * 0.58);
  horizonGlow.addColorStop(0, weather === 'snowstorm' ? 'rgba(170, 224, 255, 0.28)' : weather === 'rainstorm' ? 'rgba(92, 176, 220, 0.24)' : 'rgba(255, 176, 64, 0.34)');
  horizonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, -120, W, gY + 140);

  // Weather sky atmosphere tint & signature sky elements
  if (weather === 'rainstorm') {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 16, 24, 0.46)';
    ctx.fillRect(0, -420, W, gY + 440);
    ctx.restore();
  } else if (weather === 'cloudy') {
    ctx.save();
    ctx.fillStyle = 'rgba(18, 22, 28, 0.36)';
    ctx.fillRect(0, -420, W, gY + 440);
    ctx.restore();
  } else if (weather === 'snowstorm') {
    ctx.save();
    ctx.fillStyle = 'rgba(16, 26, 38, 0.34)';
    ctx.fillRect(0, -420, W, gY + 440);
    ctx.restore();
  }

  // Sun / Moon ink halo (云雾半遮的朦胧暗金残阳/寒月，彻底告别扁平大红圆饼！)
  const sx = stage.id === 'chibi' ? 920 : 640;
  const sy = stage.id === 'gaixia' ? 235 : 185;
  const sr = stage.id === 'chibi' ? 62 : (weather === 'sunny' ? 88 : 74);

  if (weather === 'sunny') {
    const sunBurst = ctx.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr * 4.4);
    sunBurst.addColorStop(0, 'rgba(255, 226, 148, 0.46)');
    sunBurst.addColorStop(0.32, 'rgba(218, 152, 68, 0.20)');
    sunBurst.addColorStop(1, 'rgba(180, 110, 40, 0)');
    ctx.fillStyle = sunBurst;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 4.4, 0, Math.PI * 2);
    ctx.fill();

    // Soft golden Tyndall light shafts
    ctx.save();
    ctx.globalAlpha = 0.09 + Math.sin(time * 1.4) * 0.02;
    ctx.fillStyle = '#F2CE7E';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 28, sy);
      ctx.lineTo(sx + i * 190 - 220, gY + 20);
      ctx.lineTo(sx + i * 190 - 110, gY + 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (weather === 'snowstorm') {
    const glow = ctx.createRadialGradient(sx, sy, sr * 0.25, sx, sy, sr * 3.2);
    glow.addColorStop(0, 'rgba(220, 232, 244, 0.24)');
    glow.addColorStop(0.5, 'rgba(176, 152, 128, 0.10)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (weather === 'sunny' || weather === 'snowstorm') {
    // 柔边晕染残阳/寒月，外沿渐融于烟云
    ctx.save();
    const orbG = ctx.createRadialGradient(sx, sy, sr * 0.1, sx, sy, sr);
    if (weather === 'sunny') {
      orbG.addColorStop(0, 'rgba(255, 240, 192, 0.72)');
      orbG.addColorStop(0.55, 'rgba(228, 166, 78, 0.42)');
      orbG.addColorStop(1, 'rgba(188, 92, 42, 0)');
    } else {
      orbG.addColorStop(0, 'rgba(232, 238, 245, 0.36)');
      orbG.addColorStop(0.65, 'rgba(178, 196, 214, 0.16)');
      orbG.addColorStop(1, 'rgba(120, 140, 165, 0)');
    }
    ctx.fillStyle = orbG;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Rolling ink-wash storm/evening clouds across upper sky
  ctx.save();
  const isStorm = weather === 'rainstorm';
  const cloudCount = (weather === 'cloudy' || isStorm) ? 10 : 6;
  for (let c = 0; c < cloudCount; c++) {
    const cx = ((c * 210 + time * (isStorm ? 24 : 10)) % (W + 360)) - 180;
    const cy = 62 + (c % 3) * 42;
    const cw = 180 + (c % 4) * 42;
    const ch = 44 + (c % 3) * 14;
    const cg = ctx.createRadialGradient(cx, cy, 10, cx, cy, cw);
    cg.addColorStop(0, isStorm ? 'rgba(14, 22, 30, 0.65)' : 'rgba(28, 22, 18, 0.45)');
    cg.addColorStop(1, 'rgba(14, 12, 12, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const lAlpha = sceneCtx && sceneCtx.lightningAlpha ? sceneCtx.lightningAlpha : 0;
  if (isStorm && lAlpha > 0.12) {
    ctx.strokeStyle = `rgba(226, 246, 255, ${Math.min(1, lAlpha * 1.4)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    const lx = 340 + ((Math.floor(time * 7) * 211) % 600);
    ctx.moveTo(lx, -80);
    ctx.lineTo(lx - 26, 110);
    ctx.lineTo(lx + 18, 200);
    ctx.lineTo(lx - 32, 340);
    ctx.stroke();
  }
  ctx.restore();

  // Far ink-wash mountains
  drawMountainRange(ctx, W, gY, stage.mountainFar, 0.46, 290, 95, 1.2);
  // Drifting mist band 1
  drawMistBand(ctx, W, gY - 175, 110, stage.mistColor, time * 12);

  // Mid mountains
  drawMountainRange(ctx, W, gY, stage.mountainMid, 0.74, 210, 72, 2.7);

  // Historical landmark silhouettes (13 iconic ancient battlefields)
  if (stage.landmark === 'gate') {
    drawHulaoGate(ctx, stage, time);
  } else if (stage.landmark === 'ships') {
    drawChibiShips(ctx, stage, time);
  } else if (stage.landmark === 'wall') {
    drawGreatWall(ctx, stage, time);
  } else if (stage.landmark === 'flags') {
    drawGaixiaBanners(ctx, stage, time);
  } else {
    drawExtraLandmark(ctx, stage, time);
  }

  // Drifting mist band 2
  drawMistBand(ctx, W, gY - 72, 76, stage.mistColor, -time * 18);

  // Near rocky ridges
  drawMountainRange(ctx, W, gY + 6, stage.mountainNear, 0.88, 108, 42, 4.1);

  // Swaying distant army banners
  drawWarBanner(ctx, 130, gY - 12, 110, stage.bannerColor, time, 0);
  drawWarBanner(ctx, 1150, gY - 12, 116, stage.bannerColor, time, 1.7);
  drawWarBanner(ctx, 250, gY - 8, 76, stage.bannerColor, time, 0.9);
  drawWarBanner(ctx, 1030, gY - 8, 82, stage.bannerColor, time, 2.4);

  // Stage-specific seasonal trees & flora swaying in the wind
  drawStageFlora(ctx, stage, time);

  // Interactive Stage Signature Architecture (reacts to heavy hits, dashes & ultimates!)
  drawInteractiveStageProps(ctx, stage, time, sceneCtx);

  // Cheering Sideline Crowds + Stage-specific Historical Civilian/Troop Life Vignettes
  if (sceneCtx && sceneCtx.showCrowd) {
    drawSpectatorCrowds(ctx, stage, time, sceneCtx);
    drawStageCrowdVignette(ctx, stage, time);
  }

  // Battleground dark-gold stone/earth deck (彻底告别惨白灰水泥格子地！深玄石古道+暗金战痕+前景沉墨)
  const ground = ctx.createLinearGradient(0, gY - 4, 0, H + 340);
  ground.addColorStop(0, weather === 'snowstorm' ? '#242B34' : weather === 'rainstorm' ? '#1E272B' : '#2E231A');
  ground.addColorStop(0.18, weather === 'snowstorm' ? '#1A1F26' : '#1E1712');
  ground.addColorStop(0.55, '#110D0B');
  ground.addColorStop(1, '#070606');
  ctx.fillStyle = ground;
  ctx.fillRect(0, gY, W, H - gY + 420);

  // 揉入一丝当前战场主题色反光（保留19大战场独有色温，同时维持高级暗金低明度基底）
  ctx.save();
  ctx.globalAlpha = 0.22;
  const stageTint = ctx.createLinearGradient(0, gY, 0, gY + 120);
  stageTint.addColorStop(0, stage.groundTop || '#5C4834');
  stageTint.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = stageTint;
  ctx.fillRect(0, gY, W, 120);
  ctx.restore();

  // 地平线暗金残光与柔和雾气融合（消融远景与地面边界）
  const hBlend = ctx.createLinearGradient(0, gY - 24, 0, gY + 34);
  hBlend.addColorStop(0, 'rgba(10, 8, 7, 0)');
  hBlend.addColorStop(0.45, 'rgba(8, 6, 5, 0.56)');
  hBlend.addColorStop(0.54, weather === 'snowstorm' ? 'rgba(180, 212, 236, 0.22)' : 'rgba(226, 178, 92, 0.24)');
  hBlend.addColorStop(1, 'rgba(10, 8, 7, 0)');
  ctx.fillStyle = hBlend;
  ctx.fillRect(0, gY - 24, W, 58);

  // 透视玄石古道暗纹与刀劈裂隙（极细腻不抢眼，绝非廉价水泥格子）
  ctx.save();
  ctx.strokeStyle = 'rgba(218, 178, 98, 0.08)';
  ctx.lineWidth = 1.2;
  for (let i = -3; i <= 15; i++) {
    const topX = i * 96 + 20;
    const botX = 640 + (topX - 640) * 1.95;
    ctx.beginPath();
    ctx.moveTo(topX, gY + 4);
    ctx.lineTo(botX, H + 420);
    ctx.stroke();
  }
  // 非等距透视横向石阶缝（越近越宽，营造真实景深）
  let rowY = gY + 18;
  let rowStep = 18;
  while (rowY < H + 400) {
    ctx.strokeStyle = rowY < gY + 130 ? 'rgba(235, 198, 122, 0.09)' : 'rgba(235, 198, 122, 0.04)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, rowY);
    ctx.lineTo(W, rowY);
    ctx.stroke();
    rowY += rowStep;
    rowStep *= 1.24;
  }
  // 战场古道暗金石裂纹细节
  ctx.strokeStyle = weather === 'snowstorm' ? 'rgba(182, 214, 240, 0.14)' : 'rgba(226, 168, 76, 0.12)';
  ctx.lineWidth = 1.3;
  for (let k = 0; k < 6; k++) {
    const cx0 = 220 + k * 168;
    const cy0 = gY + 18 + (k % 3) * 20;
    ctx.beginPath();
    ctx.moveTo(cx0, cy0);
    ctx.lineTo(cx0 + 26, cy0 + 8);
    ctx.lineTo(cx0 + 48, cy0 + 4);
    ctx.lineTo(cx0 + 66, cy0 + 16);
    ctx.stroke();
  }
  ctx.restore();

  // Center gilded ink seal arena marker (中央暗金古阵演武圈)
  ctx.save();
  ctx.strokeStyle = 'rgba(224, 178, 86, 0.24)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(640, gY + 26, 168, 22, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(224, 178, 86, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(640, gY + 26, 134, 16, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Weather ground reflections & effects (雨涟漪 / 暗雪寒雾，绝不再整片刷惨白！)
  if (weather === 'rainstorm') {
    ctx.save();
    ctx.strokeStyle = 'rgba(182, 224, 248, 0.42)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      const rp = (time * 2.5 + i * 0.23) % 1;
      const rx = 100 + i * 84;
      const ry = gY + 10 + (i % 4) * 18;
      ctx.globalAlpha = (1 - rp) * 0.65;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 8 + rp * 34, 2 + rp * 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (weather === 'snowstorm') {
    // 贴地掠过的幽蓝冷雾 + 碎雪薄霜反光（保留暗玄石层次，不再变白水泥）
    ctx.save();
    const frostBand = ctx.createLinearGradient(0, gY - 12, 0, gY + 75);
    frostBand.addColorStop(0, 'rgba(188, 220, 244, 0)');
    frostBand.addColorStop(0.28, 'rgba(188, 220, 244, 0.14)');
    frostBand.addColorStop(1, 'rgba(188, 220, 244, 0)');
    ctx.fillStyle = frostBand;
    ctx.fillRect(0, gY - 12, W, 88);
    // 飘动掠地寒气丝带
    ctx.globalAlpha = 0.14;
    for (let s = 0; s < 5; s++) {
      const fx = ((s * 310 - time * 85) % (W + 320) + (W + 320)) % (W + 320) - 160;
      const fy = gY + 8 + s * 11;
      const fg = ctx.createLinearGradient(fx, fy, fx + 220, fy);
      fg.addColorStop(0, 'rgba(210, 236, 255, 0)');
      fg.addColorStop(0.5, 'rgba(210, 236, 255, 0.85)');
      fg.addColorStop(1, 'rgba(210, 236, 255, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(fx, fy, 220, 4);
    }
    ctx.restore();
  }

  // Seasonal & Weather ambient particles (写实高速斜掠风雪针 / 锐利雨丝 / 暗金余烬，彻底废除大白泡沫圆点！)
  for (const a of ambient) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.88, a.alpha);
    if (weather === 'rainstorm') {
      ctx.strokeStyle = a.size > 3.0 ? 'rgba(206, 236, 252, 0.82)' : 'rgba(154, 206, 234, 0.52)';
      ctx.lineWidth = a.size > 3.0 ? 1.8 : 1.1;
      const len = 26 + a.size * 6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x - len * 0.44, a.y + len);
      ctx.stroke();
    } else if (weather === 'snowstorm') {
      // 写实风雪：细小斜掠雪针 + 轻柔风痕拖尾，无任何大白气泡感
      const r = Math.max(0.9, Math.min(2.3, a.size * 0.62));
      ctx.strokeStyle = 'rgba(224, 240, 252, 0.42)';
      ctx.lineWidth = r * 0.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x + r * 4.2, a.y - r * 2.2);
      ctx.lineTo(a.x, a.y);
      ctx.stroke();
      ctx.fillStyle = '#EBF6FF';
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (stage.particleType === 'leaf' || stage.particleType === 'petal') {
      ctx.translate(a.x, a.y);
      ctx.rotate(time * 2.4 + a.phase);
      ctx.fillStyle = stage.particleType === 'leaf'
        ? (a.phase > 3.1 ? '#B84822' : '#D89E38')
        : stage.particleColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, a.size * 1.9, a.size * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (stage.particleType === 'lantern') {
      const lg = ctx.createRadialGradient(a.x, a.y, 1, a.x, a.y, a.size * 4.2);
      lg.addColorStop(0, 'rgba(255, 224, 132, 0.85)');
      lg.addColorStop(1, 'rgba(232, 130, 38, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size * 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFE496';
      ctx.fillRect(a.x - a.size * 0.65, a.y - a.size * 0.9, a.size * 1.3, a.size * 1.6);
    } else {
      // 暗金战场余烬微粒（自带柔和暖光晕）
      const er = Math.max(1.0, Math.min(2.6, a.size * 0.78));
      ctx.fillStyle = weather === 'sunny' ? 'rgba(246, 208, 122, 0.78)' : 'rgba(242, 146, 64, 0.82)';
      ctx.beginPath();
      ctx.arc(a.x, a.y, er, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Lightning flash overlay for rainstorm
  if (weather === 'rainstorm' && sceneCtx && sceneCtx.lightningAlpha > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(216, 240, 255, ${sceneCtx.lightningAlpha * 0.36})`;
    ctx.fillRect(0, -420, W, H + 840);
    ctx.restore();
  }

  // Subtle Xuan paper overlay (微信基础库安全容错，防离屏 Pattern 异常中断整帧绘制)
  try {
    const pat = ctx.createPattern(ensurePaperTexture(), 'repeat');
    if (pat) {
      ctx.save();
      ctx.fillStyle = pat;
      ctx.fillRect(0, -420, W, H + 840);
      ctx.restore();
    }
  } catch (_) {}

  // Cinematic dark-gold atmospheric vignette (电影级四周暗墨压角)
  const vig = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.24, W * 0.5, H * 0.5, W * 0.76);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(8, 6, 5, 0.56)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, -420, W, H + 840);
}

function drawMountainRange(ctx, W, gY, color, alpha, baseH, amp, seed) {
  ctx.save();
  const topY = gY - baseH - amp;
  // 泼墨重彩渐变山体：峰顶略受残阳/暗金冷光，山脚渐入玄墨烟霭
  const mg = ctx.createLinearGradient(0, topY, 0, gY);
  mg.addColorStop(0, color);
  mg.addColorStop(0.55, '#1B1614');
  mg.addColorStop(1, '#0C0A0A');
  ctx.fillStyle = mg;
  ctx.globalAlpha = Math.min(0.95, alpha + 0.22);
  ctx.beginPath();
  ctx.moveTo(0, gY);
  const steps = 48;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * W;
    const t = i * 0.34 + seed;
    const sharp = Math.abs(Math.sin(t * 1.15 + seed * 0.7)) * amp * 0.42;
    const h = baseH + Math.sin(t) * amp * 0.52 + Math.cos(t * 2.3 + seed) * amp * 0.22 + sharp;
    const y = gY - Math.max(24, h);
    pts.push([x, y]);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, gY);
  ctx.closePath();
  ctx.fill();

  // 峰脊一线暗金逆光描边（《千里江山图》暗金国潮勾勒感）
  ctx.strokeStyle = 'rgba(224, 186, 114, 0.22)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  pts.forEach(([x, y], idx) => {
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawMistBand(ctx, W, y, height, color, offset) {
  ctx.save();
  ctx.globalAlpha = 0.34;
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 250 + offset * 0.8) % (W + 320)) - 160;
    const cy = y + height * 0.45 + Math.sin(i * 1.9 + offset * 0.01) * (height * 0.18);
    const rx = 180 + (i % 3) * 45;
    const ry = height * 0.55;
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHulaoGate(ctx, stage) {
  ctx.save();
  ctx.fillStyle = stage.mountainNear;
  ctx.globalAlpha = 0.72;
  const gY = WORLD.groundY;
  // Pass wall
  ctx.fillRect(460, gY - 125, 360, 125);
  // Gate arch cutout
  ctx.fillStyle = stage.skyBottom;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(640, gY - 35, 36, Math.PI, 0);
  ctx.lineTo(676, gY);
  ctx.lineTo(604, gY);
  ctx.closePath();
  ctx.fill();
  // Watchtower roof
  ctx.fillStyle = stage.mountainNear;
  ctx.globalAlpha = 0.78;
  ctx.fillRect(545, gY - 185, 190, 62);
  ctx.beginPath();
  ctx.moveTo(505, gY - 182);
  ctx.quadraticCurveTo(640, gY - 235, 775, gY - 182);
  ctx.lineTo(745, gY - 170);
  ctx.lineTo(535, gY - 170);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawChibiShips(ctx, stage, time) {
  ctx.save();
  const gY = WORLD.groundY;
  // Water band sheen
  ctx.fillStyle = 'rgba(220, 232, 232, 0.2)';
  ctx.fillRect(0, gY - 68, WORLD.width, 68);
  // Distant warship silhouettes
  ctx.fillStyle = '#1E2C33';
  ctx.globalAlpha = 0.65;
  [280, 480, 790, 960].forEach((sx, idx) => {
    const bob = Math.sin(time * 1.3 + idx) * 3;
    ctx.beginPath();
    ctx.moveTo(sx - 56, gY - 40 + bob);
    ctx.lineTo(sx + 56, gY - 40 + bob);
    ctx.lineTo(sx + 40, gY - 22 + bob);
    ctx.lineTo(sx - 40, gY - 22 + bob);
    ctx.closePath();
    ctx.fill();
    // Sail mast
    ctx.fillRect(sx - 3, gY - 110 + bob, 6, 72);
    ctx.fillRect(sx - 24, gY - 98 + bob, 48, 42);
  });
  ctx.restore();
}

function drawGreatWall(ctx, stage) {
  ctx.save();
  const gY = WORLD.groundY;
  ctx.strokeStyle = stage.mountainNear;
  ctx.fillStyle = stage.mountainNear;
  ctx.globalAlpha = 0.56;
  ctx.beginPath();
  ctx.moveTo(0, gY - 155);
  ctx.quadraticCurveTo(320, gY - 120, 640, gY - 178);
  ctx.quadraticCurveTo(960, gY - 235, 1280, gY - 160);
  ctx.lineTo(1280, gY - 130);
  ctx.quadraticCurveTo(960, gY - 205, 640, gY - 148);
  ctx.quadraticCurveTo(320, gY - 90, 0, gY - 125);
  ctx.closePath();
  ctx.fill();
  // Watchtowers
  [300, 640, 1020].forEach((tx, i) => {
    const ty = i === 0 ? gY - 175 : i === 1 ? gY - 210 : gY - 228;
    ctx.fillRect(tx - 24, ty, 48, 56);
    ctx.fillRect(tx - 28, ty - 6, 56, 8);
  });
  ctx.restore();
}

function drawGaixiaBanners(ctx, stage, time) {
  ctx.save();
  ctx.globalAlpha = 0.42;
  [370, 440, 820, 900].forEach((bx, i) => {
    drawWarBanner(ctx, bx, WORLD.groundY - 40, 92 + (i % 2) * 20, stage.bannerColor, time, i * 1.1);
  });
  ctx.restore();
}

function drawWarBanner(ctx, x, baseY, h, color, time, phase) {
  ctx.save();
  // Pole
  ctx.strokeStyle = '#2B221C';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.lineTo(x, baseY - h);
  ctx.stroke();

  // Fluttering silk banner
  const w = Math.sin(time * 3.1 + phase) * 14;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + 2, baseY - h + 6);
  ctx.quadraticCurveTo(x + 22, baseY - h + 10 + w * 0.4, x + 44 + w, baseY - h + 14);
  ctx.lineTo(x + 36 + w * 1.15, baseY - h + 58);
  ctx.quadraticCurveTo(x + 18, baseY - h + 50 + w * 0.3, x + 2, baseY - h + 46);
  ctx.closePath();
  ctx.fill();

  // Gold edge
  ctx.strokeStyle = 'rgba(218, 174, 78, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// 4 Signature Stage Interactive Props (react to fighters' strikes & movement!)
// ============================================================================
function drawInteractiveStageProps(ctx, stage, time, sceneCtx) {
  const gY = WORLD.groundY;
  const imp = sceneCtx ? (sceneCtx.stageImpact || 0) : 0;
  const f0 = sceneCtx && sceneCtx.fighters ? sceneCtx.fighters[0] : null;
  const f1 = sceneCtx && sceneCtx.fighters ? sceneCtx.fighters[1] : null;
  const windPush = f0 && f1 ? Math.max(-1, Math.min(1, ((f0.vx || 0) + (f1.vx || 0)) / 500)) : 0;

  ctx.save();
  if (stage.id === 'hulao') {
    // 虎牢关：双侧朱红巨型擂鼓台 + 城关悬挂红灯笼（重击震屏时灯笼剧烈摇摆、鼓台震出音波）
    [320, 960].forEach((bx, idx) => {
      const sway = Math.sin(time * (3.2 + imp * 9) + idx * 1.4) * (4 + imp * 16);
      // Tall wooden lantern post
      ctx.strokeStyle = '#382418';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(bx, gY);
      ctx.lineTo(bx, gY - 146);
      ctx.lineTo(bx + (idx === 0 ? 28 : -28), gY - 140);
      ctx.stroke();
      // Swinging red palace lantern
      const lx = bx + (idx === 0 ? 28 : -28) + sway;
      const ly = gY - 118;
      ctx.fillStyle = '#D43628';
      ctx.strokeStyle = '#F2C452';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 12, 16, sway * 0.02, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Lantern glow
      const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 32 + imp * 14);
      lg.addColorStop(0, 'rgba(255, 190, 90, 0.45)');
      lg.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, 32 + imp * 14, 0, Math.PI * 2);
      ctx.fill();
    });
    // Center War Drum Altar under Hulao Gate
    const drumPulse = Math.sin(time * 18) * imp * 3;
    ctx.fillStyle = '#521A14';
    ctx.strokeStyle = '#E0B556';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(640, gY - 26, 36 + drumPulse, 22 + drumPulse * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E8D5A8';
    ctx.beginPath();
    ctx.ellipse(640, gY - 26, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    if (imp > 0.12) {
      ctx.strokeStyle = `rgba(255, 224, 120, ${imp * 0.7})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(640, gY - 26, 42 + (1 - imp) * 58, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (stage.id === 'gaixia') {
    // 垓下古原：青铜烽火鼎（人物掠过或重击时烈焰被劲风吹偏、火星喷涌）+ 裂地古战碑
    [340, 940].forEach((bx, idx) => {
      // Bronze tripod brazier
      ctx.fillStyle = '#2B211C';
      ctx.strokeStyle = '#9C7842';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx - 18, gY - 38);
      ctx.lineTo(bx + 18, gY - 38);
      ctx.lineTo(bx + 12, gY - 14);
      ctx.lineTo(bx - 12, gY - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(bx - 14, gY - 14, 5, 14);
      ctx.fillRect(bx + 9, gY - 14, 5, 14);

      // Flame reacting to fighter wind & impacts!
      const near = (f0 && Math.abs(f0.x - bx) < 130) || (f1 && Math.abs(f1.x - bx) < 130);
      const flare = 1 + imp * 0.85 + (near ? 0.45 : 0);
      const lean = windPush * 24 + Math.sin(time * 8 + idx) * 6;
      const fg = ctx.createRadialGradient(bx + lean * 0.3, gY - 48, 3, bx + lean * 0.5, gY - 60, 34 * flare);
      fg.addColorStop(0, '#FFF6B0');
      fg.addColorStop(0.45, '#FF7828');
      fg.addColorStop(1, 'rgba(200, 40, 16, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(bx - 14, gY - 38);
      ctx.quadraticCurveTo(bx - 8 + lean, gY - 68 * flare, bx + lean * 1.2, gY - 82 * flare);
      ctx.quadraticCurveTo(bx + 14 + lean, gY - 62 * flare, bx + 14, gY - 38);
      ctx.closePath();
      ctx.fill();
    });
  } else if (stage.id === 'chibi') {
    // 赤壁江畔：江畔木桩灯笼 + 拍岸怒涛（重击时水浪飞溅、火船余烬升腾）
    ctx.strokeStyle = 'rgba(180, 214, 224, 0.38)';
    ctx.lineWidth = 2.6;
    for (let w = 0; w < 5; w++) {
      const wx = 260 + w * 190 + Math.sin(time * 2.2 + w) * 24;
      const wh = 8 + imp * 16;
      ctx.beginPath();
      ctx.moveTo(wx - 48, gY - 6);
      ctx.quadraticCurveTo(wx, gY - 6 - wh, wx + 48, gY - 6);
      ctx.stroke();
    }
    if (imp > 0.15) {
      // Water splash spray reacting to heavy blows
      ctx.fillStyle = `rgba(224, 242, 248, ${imp * 0.65})`;
      for (let i = 0; i < 8; i++) {
        const sx = 300 + i * 95 + Math.sin(time * 12 + i) * 14;
        const sy = gY - 12 - imp * (28 + (i % 3) * 16);
        ctx.beginPath();
        ctx.arc(sx, sy, 4 + imp * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (stage.id === 'yanyun') {
    // 燕云长城：城垛石狮剪影 + 震落积雪（重击时城垛积雪簌簌下落）
    [350, 930].forEach((sx) => {
      ctx.fillStyle = '#4B525A';
      ctx.fillRect(sx - 20, gY - 26, 40, 26);
      // Snow cap on battlements
      ctx.fillStyle = '#F2F5F8';
      ctx.fillRect(sx - 22, gY - 30, 44, 6);
    });
    if (imp > 0.12) {
      ctx.fillStyle = `rgba(255, 255, 255, ${imp * 0.8})`;
      for (let i = 0; i < 14; i++) {
        const sx = 240 + ((i * 73 + time * 140) % 800);
        const sy = gY - 110 + ((time * 210 + i * 31) % 110);
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5 + (i % 2) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// ============================================================================
// Cheering Sideline Crowds (Lords, Soldiers, Drummers, Citizens & Guest Heroes!)
// ============================================================================
function drawSpectatorCrowds(ctx, stage, time, sceneCtx) {
  const gY = WORLD.groundY;
  const excite = sceneCtx.crowdExcite || [0.2, 0.2];
  const guests = sceneCtx.spectators || [];
  const isEntrance = sceneCtx.phase === 'entrance';

  const drawSide = (sideIdx) => {
    const isLeft = sideIdx === 0;
    const ex = isEntrance ? 0.9 : (excite[sideIdx] || 0.2);
    const dir = isLeft ? 1 : -1;
    const baseX = isLeft ? 105 : 1175;
    const accent = isLeft ? '#D8AE58' : '#C85242';
    const bounceSpd = 4.2 + ex * 6.5;

    ctx.save();
    // 中景景深暗金战阵：柔和退入战场地平线，绝不抢夺主角视觉焦点
    const drawInkArmoredSoldier = (px, py, facingDir, idx) => {
      const swayS = Math.sin(time * (2.6 + idx * 0.3) + idx) * (1.5 + ex * 2.5);
      const bob = Math.abs(Math.sin(time * bounceSpd + idx * 1.1)) * (0.8 + ex * 2.4);
      ctx.save();
      ctx.translate(px, py - bob);
      ctx.scale(0.84, 0.88);
      // 柔和接地阴影
      ctx.fillStyle = 'rgba(6, 4, 3, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, bob + 1, 9, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 深玄墨修长甲士剪影（肩宽腰收、立式甲裙、分立铁靴）
      const armG = ctx.createLinearGradient(-8, -56, 8, 0);
      armG.addColorStop(0, '#2C2420');
      armG.addColorStop(0.5, '#191412');
      armG.addColorStop(1, '#0C0908');
      ctx.fillStyle = armG;
      ctx.beginPath();
      ctx.moveTo(-7, -2);
      ctx.lineTo(-5, -18);
      ctx.lineTo(-9, -20);
      ctx.quadraticCurveTo(-8, -36, -9, -46);
      ctx.quadraticCurveTo(0, -50, 9, -46);
      ctx.quadraticCurveTo(8, -36, 9, -20);
      ctx.lineTo(5, -18);
      ctx.lineTo(7, -2);
      ctx.lineTo(2.5, -2);
      ctx.lineTo(1.5, -17);
      ctx.lineTo(-1.5, -17);
      ctx.lineTo(-2.5, -2);
      ctx.closePath();
      ctx.fill();

      // 暗金边光（仅面向战场侧微亮，融入大气透视）
      ctx.strokeStyle = 'rgba(224, 184, 108, 0.28)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(facingDir * 8, -45);
      ctx.lineTo(facingDir * 8.5, -22);
      ctx.stroke();

      // 玄铁尖顶兜鍪剪影
      ctx.fillStyle = '#1D1816';
      ctx.beginPath();
      ctx.ellipse(0, -55, 5.2, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-6.2, -56);
      ctx.quadraticCurveTo(0, -67, 6.2, -56);
      ctx.closePath();
      ctx.fill();

      // 竖举长戈/铁枪与暗红细枪缨
      const spTopX = facingDir * (8 + swayS * 0.45);
      const spTopY = -98 - ex * 5;
      ctx.strokeStyle = '#382B20';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(facingDir * 5, -6);
      ctx.lineTo(spTopX, spTopY);
      ctx.stroke();
      ctx.fillStyle = '#B8C4CE';
      ctx.beginPath();
      ctx.moveTo(spTopX, spTopY - 10);
      ctx.lineTo(spTopX - 2.2, spTopY + 1);
      ctx.lineTo(spTopX + 2.2, spTopY + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = isLeft ? '#9C2620' : '#782226';
      ctx.beginPath();
      ctx.ellipse(spTopX - facingDir * 1.4, spTopY + 3.5, 2.0, 4.5, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // 1. 远侧中军火把与暗金军旗（增强战阵厚重氛围）
    const torchX = baseX - dir * 32;
    const flick = 0.85 + Math.sin(time * 13 + sideIdx * 2.1) * 0.15;
    ctx.strokeStyle = '#2B1F16';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(torchX, gY - 2);
    ctx.lineTo(torchX, gY - 76);
    ctx.stroke();
    const tg = ctx.createRadialGradient(torchX, gY - 82, 2, torchX, gY - 82, 34 * flick);
    tg.addColorStop(0, 'rgba(255, 214, 118, 0.72)');
    tg.addColorStop(0.42, 'rgba(218, 102, 34, 0.28)');
    tg.addColorStop(1, 'rgba(218, 102, 34, 0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(torchX, gY - 82, 34 * flick, 0, Math.PI * 2);
    ctx.fill();

    // 2. 铁甲枪林阵剪影（5名错落列阵，融于暗金景深）
    const crowdOffsets = [-46, -20, 6, 32, 58];
    crowdOffsets.forEach((off, ci) => {
      drawInkArmoredSoldier(baseX + dir * off, gY - 4, dir, ci);
    });

    // 3. 客串观战历史名将（修长暗金武侠披风伫立剪影 + 精致写实圆镜头像铭签，绝无发光贴纸感！）
    const guest = guests[sideIdx];
    const assist = sceneCtx.spectatorAssists && sceneCtx.spectatorAssists[sideIdx];
    if (guest) {
      const gx = baseX + dir * 104;
      const gPal = guest.palette || {};
      const capeWave = Math.sin(time * 3.2 + sideIdx) * 6;
      const breath = Math.sin(time * 2.5 + sideIdx) * 1.4;

      ctx.save();
      ctx.translate(gx, gY - 3);
      ctx.scale(0.86, 0.90);

      // 若触发同朝援阵，脚下呈现典雅暗金古篆光阵（柔和不刺眼）
      if (assist) {
        const pulse = 0.72 + Math.sin(time * 4.2 + sideIdx) * 0.22;
        ctx.strokeStyle = isLeft ? `rgba(232, 194, 102, ${0.58 * pulse})` : `rgba(226, 118, 88, ${0.58 * pulse})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 26, 7.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 落地墨影
      ctx.fillStyle = 'rgba(6, 4, 3, 0.52)';
      ctx.beginPath();
      ctx.ellipse(0, 1, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // 猎猎暗金大氅（写实修长披风轮廓）
      const capeG = ctx.createLinearGradient(-dir * 26, -68, dir * 10, -4);
      capeG.addColorStop(0, '#0D0908');
      capeG.addColorStop(0.65, '#251B16');
      capeG.addColorStop(1, '#120D0B');
      ctx.fillStyle = capeG;
      ctx.beginPath();
      ctx.moveTo(-dir * 6, -66 + breath);
      ctx.quadraticCurveTo(-dir * (28 + capeWave * 0.6), -36, -dir * (24 + capeWave), -4);
      ctx.lineTo(dir * 6, -7);
      ctx.lineTo(dir * 8, -64 + breath);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(218, 178, 98, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 修长玄铁战甲伫立身姿（肩宽腰收长腿）
      const torsoG = ctx.createLinearGradient(-12, -70, 12, -16);
      torsoG.addColorStop(0, '#14100E');
      torsoG.addColorStop(0.55, '#2A211B');
      torsoG.addColorStop(1, '#3D2E20');
      ctx.fillStyle = torsoG;
      ctx.beginPath();
      ctx.moveTo(-8, -2);
      ctx.lineTo(-5.5, -28);
      ctx.lineTo(-11, -30);
      ctx.quadraticCurveTo(-11, -50, -13, -64 + breath);
      ctx.quadraticCurveTo(0, -70 + breath, 13, -64 + breath);
      ctx.quadraticCurveTo(11, -50, 11, -30);
      ctx.lineTo(5.5, -28);
      ctx.lineTo(8, -2);
      ctx.lineTo(3, -2);
      ctx.lineTo(1.8, -26);
      ctx.lineTo(-1.8, -26);
      ctx.lineTo(-3, -2);
      ctx.closePath();
      ctx.fill();
      // 鎏金腰带与肩缘高光
      ctx.strokeStyle = assist ? '#F4CF74' : 'rgba(218, 178, 98, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-10, -40 + breath); ctx.lineTo(10, -40 + breath);
      ctx.moveTo(dir * 12, -62 + breath); ctx.lineTo(dir * 10, -34 + breath);
      ctx.stroke();

      // 竖立斜倚的修长冷兵器剪影
      ctx.strokeStyle = '#3A281A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(dir * 13, -2);
      ctx.lineTo(dir * 16, -96 + breath);
      ctx.stroke();
      const bG = ctx.createLinearGradient(dir * 14, -112, dir * 20, -90);
      bG.addColorStop(0, '#D8E2EA');
      bG.addColorStop(1, '#586470');
      ctx.fillStyle = bG;
      ctx.beginPath();
      ctx.moveTo(dir * 16, -114 + breath);
      ctx.lineTo(dir * 21, -96 + breath);
      ctx.lineTo(dir * 15, -92 + breath);
      ctx.closePath();
      ctx.fill();

      // 戴盔头冠暗影剪影（不再是亮白圆球脸！）
      ctx.fillStyle = '#1E1714';
      ctx.beginPath();
      ctx.ellipse(0, -77 + breath, 6.5, 7.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2C221B';
      ctx.strokeStyle = 'rgba(218, 178, 98, 0.52)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, -80 + breath, 7.8, Math.PI * 0.95, Math.PI * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = gPal.plume || '#A83228';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, -87 + breath);
      ctx.quadraticCurveTo(-dir * 10, -92 + capeWave * 0.25, -dir * 16, -80 + capeWave * 0.45);
      ctx.stroke();
      ctx.restore();

      // 精致暗金微缩圆镜肖像 + 典雅云纹名签（小巧高级，不遮场景！）
      const badgeY = gY - 102;
      const badgeW = assist ? 104 : 80;
      const badgeH = 22;
      ctx.save();
      ctx.fillStyle = 'rgba(14, 10, 8, 0.84)';
      ctx.strokeStyle = assist ? '#F4CE72' : 'rgba(212, 172, 92, 0.58)';
      ctx.lineWidth = assist ? 1.5 : 1.1;
      ctx.beginPath();
      ctx.roundRect(gx - badgeW * 0.5, badgeY - badgeH * 0.5, badgeW, badgeH, 11);
      ctx.fill();
      ctx.stroke();

      // 左侧微型写实圆镜头像（复用升级后的高清/暗金肖像）
      const avX = gx - badgeW * 0.5 + 11;
      drawGeneralPortrait(ctx, guest, avX, badgeY, 9.5, dir, false);
      ctx.strokeStyle = assist ? '#FFE48A' : '#C89E4C';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(avX, badgeY, 9.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = assist ? '#FFE48A' : '#EADAC0';
      ctx.font = '700 10.5px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const gLabel = generalDisplayName(guest);
      ctx.fillText(
        isEn() ? (assist ? `★${gLabel}` : gLabel) : (assist ? `★援·${guest.name}` : `观·${guest.name}`),
        avX + 13,
        badgeY + 0.5
      );

      // 仅在开场或同朝援阵时弹出轻盈古风短笺，实战不喧宾夺主
      if (isEntrance || assist) {
        const cheers = isEn()
          ? (assist ? ['Dynasty Boost +8%!', 'Strike Together!'] : ['Well Fought!', 'Great Strike!'])
          : (assist ? ['同朝援阵 · 攻+8%', '与君共破阵！'] : ['将军威武！', '好一招！']);
        const cheerTxt = cheers[Math.floor(time * 0.75 + sideIdx) % cheers.length];
        const bw = isEn() ? (assist ? 108 : 74) : (assist ? 96 : 64);
        ctx.fillStyle = 'rgba(20, 15, 11, 0.88)';
        ctx.strokeStyle = assist ? 'rgba(244, 206, 114, 0.75)' : 'rgba(204, 166, 92, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(gx - bw * 0.5, badgeY - 34, bw, 19, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = assist ? '#FFE89A' : '#E6D6B8';
        ctx.font = '600 10px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(cheerTxt, gx, badgeY - 24.5);
      }
      ctx.restore();
    }
    ctx.restore();
  };

  drawSide(0);
  drawSide(1);
}

// Cinematic Act 1 Stage Establishing Close-Up Shot (历史厚重感场景特写镜头)
function drawStageEstablishingShot(ctx, stage, time, progress, matchSub = '') {
  const w = WORLD.width;
  const h = WORLD.height;
  const p = Math.max(0, Math.min(1, progress));
  const zoom = 1.0 + p * 0.13;
  const panX = (p - 0.5) * 44;
  const panY = (p - 0.5) * -14;

  ctx.save();
  // Camera slow push-in + pan
  ctx.translate(w * 0.5 + panX, h * 0.5 + panY);
  ctx.scale(zoom, zoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  // 1. Rich historical sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, stage.skyTop);
  sky.addColorStop(0.55, stage.skyMid);
  sky.addColorStop(1, stage.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(-100, -100, w + 200, h + 200);

  // Atmospheric sun / moon disc
  const sunX = stage.id === 'chibi' ? 920 : (stage.id === 'gaixia' ? 360 : 640);
  const sunY = stage.id === 'chibi' ? 190 : 240;
  const sunR = stage.id === 'hulao' ? 115 : (stage.id === 'gaixia' ? 98 : 84);
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR * 3.1);
  glow.addColorStop(0, stage.sunGlow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 3.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = stage.sunColor;
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Distant ink mountain silhouettes
  ctx.fillStyle = stage.mountainFar;
  ctx.globalAlpha = 0.62;
  ctx.beginPath();
  ctx.moveTo(-120, h);
  for (let x = -120; x <= w + 160; x += 90) {
    const my = 415 - Math.sin(x * 0.0055 + 0.8) * 95 - Math.cos(x * 0.011) * 42;
    ctx.lineTo(x, my);
  }
  ctx.lineTo(w + 160, h);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // 2. Stage-specific monumental close-up architecture!
  if (stage.id === 'hulao') {
    // 虎牢关：雄伟城关与重檐箭楼特写 + 巨匾「虎牢」+ 宫灯摇曳 + 战旗猎猎
    const cx = 640;
    // Massive fortified stone wall & battlements
    ctx.fillStyle = '#3B2F27';
    ctx.fillRect(140, 355, 1000, 320);
    ctx.fillStyle = '#4E3E33';
    for (let bx = 155; bx < 1125; bx += 54) {
      ctx.fillRect(bx, 330, 36, 30);
    }
    // Masonry stone lines
    ctx.strokeStyle = 'rgba(20, 14, 10, 0.45)';
    ctx.lineWidth = 2;
    for (let sy = 385; sy < 650; sy += 34) {
      ctx.beginPath();
      ctx.moveTo(140, sy);
      ctx.lineTo(1140, sy);
      ctx.stroke();
    }
    // Arched central gate tunnel
    ctx.fillStyle = '#18110D';
    ctx.beginPath();
    ctx.arc(cx, 545, 92, Math.PI, 0);
    ctx.lineTo(cx + 92, 675);
    ctx.lineTo(cx - 92, 675);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7A624C';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, 545, 95, Math.PI, 0);
    ctx.stroke();

    // Double-eave grand watchtower above the gate
    ctx.fillStyle = '#2A1D18';
    ctx.fillRect(cx - 210, 215, 420, 128);
    // Pillars
    ctx.fillStyle = '#7E241C';
    for (let px = cx - 180; px <= cx + 180; px += 60) {
      ctx.fillRect(px - 6, 225, 12, 114);
    }
    // Lower sweeping roof
    ctx.fillStyle = '#221814';
    ctx.beginPath();
    ctx.moveTo(cx - 295, 255);
    ctx.quadraticCurveTo(cx, 205, cx + 295, 255);
    ctx.lineTo(cx + 250, 275);
    ctx.lineTo(cx - 250, 275);
    ctx.closePath();
    ctx.fill();
    // Upper sweeping roof
    ctx.beginPath();
    ctx.moveTo(cx - 235, 175);
    ctx.quadraticCurveTo(cx, 110, cx + 235, 175);
    ctx.lineTo(cx + 195, 198);
    ctx.lineTo(cx - 195, 198);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#D9A74A';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Imperial plaque 「虎 牢 关」
    ctx.fillStyle = '#1D120E';
    ctx.strokeStyle = '#E5B95C';
    ctx.lineWidth = 3;
    ctx.fillRect(cx - 88, 278, 176, 52);
    ctx.strokeRect(cx - 88, 278, 176, 52);
    ctx.fillStyle = '#FFE394';
    ctx.font = isEn() ? '900 22px Georgia, serif' : '900 30px "STKaiti", "KaiTi", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isEn() ? 'HULAO PASS' : '虎 牢 关', cx, 305);

    // Swaying crimson war lanterns & banners
    for (const side of [-1, 1]) {
      const lx = cx + side * 165;
      const sway = Math.sin(time * 3.2 + side) * 7;
      ctx.strokeStyle = '#D4A544';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, 274);
      ctx.lineTo(lx + sway, 322);
      ctx.stroke();
      const lg = ctx.createRadialGradient(lx + sway, 344, 4, lx + sway, 344, 52);
      lg.addColorStop(0, 'rgba(255, 190, 80, 0.85)');
      lg.addColorStop(1, 'rgba(255, 90, 30, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx + sway, 344, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#C92B22';
      ctx.beginPath();
      ctx.ellipse(lx + sway, 344, 16, 23, 0, 0, Math.PI * 2);
      ctx.fill();

      // Fluttering tall war flags on flanks
      const fx = cx + side * 340;
      ctx.strokeStyle = '#2B1F18';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(fx, 335);
      ctx.lineTo(fx, 130);
      ctx.stroke();
      const wave = Math.sin(time * 5.2 + side) * 14;
      ctx.fillStyle = '#9E241E';
      ctx.beginPath();
      ctx.moveTo(fx, 138);
      ctx.quadraticCurveTo(fx + side * 52, 148 + wave, fx + side * 108, 162 - wave * 0.5);
      ctx.lineTo(fx + side * 92, 224 + wave * 0.4);
      ctx.quadraticCurveTo(fx + side * 44, 214, fx, 212);
      ctx.closePath();
      ctx.fill();
    }
  } else if (stage.id === 'gaixia') {
    // 垓下古原：青铜烽火巨鼎冲天烈焰 + 残破楚字帅旗 + 戈戟林立剪影
    ctx.fillStyle = '#231A16';
    ctx.fillRect(-100, 505, w + 200, 280);
    // Forest of distant spears & halberds
    ctx.strokeStyle = 'rgba(30, 20, 16, 0.78)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 28; i++) {
      const sx = 60 + i * 44;
      const sh = 120 + (i % 4) * 28;
      ctx.beginPath();
      ctx.moveTo(sx, 515);
      ctx.lineTo(sx + Math.sin(i) * 10, 515 - sh);
      ctx.stroke();
    }
    // Giant torn command banner
    const fx = 420;
    ctx.strokeStyle = '#1E1512';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(fx, 540);
    ctx.lineTo(fx - 18, 120);
    ctx.stroke();
    const wv = Math.sin(time * 4.8) * 18;
    ctx.fillStyle = '#7E1A18';
    ctx.beginPath();
    ctx.moveTo(fx - 18, 132);
    ctx.quadraticCurveTo(fx + 100, 145 + wv, fx + 210, 175 - wv * 0.6);
    ctx.lineTo(fx + 185, 295 + wv * 0.5);
    ctx.lineTo(fx + 145, 270);
    ctx.lineTo(fx + 115, 310);
    ctx.lineTo(fx - 12, 275);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E8C068';
    ctx.font = isEn() ? '900 44px Georgia, serif' : '900 72px "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center';
    ctx.fillText(isEn() ? 'CHU' : '楚', fx + 78, 232);

    // Monumental bronze war cauldron with roaring fire
    const bx = 810, by = 520;
    const fg = ctx.createRadialGradient(bx, by - 120, 12, bx, by - 110, 240);
    fg.addColorStop(0, 'rgba(255, 220, 110, 0.85)');
    fg.addColorStop(0.45, 'rgba(235, 96, 36, 0.48)');
    fg.addColorStop(1, 'rgba(180, 40, 15, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(bx, by - 110, 240, 0, Math.PI * 2);
    ctx.fill();
    // Roaring flames
    for (let f = 0; f < 5; f++) {
      const ox = (f - 2) * 28;
      const fh = 135 + Math.sin(time * 9 + f * 1.4) * 32;
      ctx.fillStyle = f % 2 === 0 ? '#FF8A2B' : '#FFD454';
      ctx.beginPath();
      ctx.moveTo(bx + ox - 34, by - 75);
      ctx.quadraticCurveTo(bx + ox + Math.sin(time * 7 + f) * 18, by - 75 - fh, bx + ox + 34, by - 75);
      ctx.closePath();
      ctx.fill();
    }
    // Bronze cauldron body
    ctx.fillStyle = '#2B2018';
    ctx.strokeStyle = '#9C7A46';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(bx - 112, by - 88, 224, 108, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(bx - 82, by + 18, 26, 65);
    ctx.fillRect(bx + 56, by + 18, 26, 65);
  } else if (stage.id === 'chibi') {
    // 赤壁江畔：寒月大江 + 巨型连环楼船焚火 + 红涛映江
    // River water
    const water = ctx.createLinearGradient(0, 455, 0, h + 60);
    water.addColorStop(0, '#1A2B36');
    water.addColorStop(0.5, '#2E2326');
    water.addColorStop(1, '#121C24');
    ctx.fillStyle = water;
    ctx.fillRect(-100, 455, w + 200, 320);

    // Towering red cliff silhouette on left
    ctx.fillStyle = '#1E1A1E';
    ctx.beginPath();
    ctx.moveTo(-100, 470);
    ctx.lineTo(140, 140);
    ctx.lineTo(310, 210);
    ctx.lineTo(420, 470);
    ctx.closePath();
    ctx.fill();

    // Monumental ancient warship (楼船) close-up
    const sx = 720, sy = 468 + Math.sin(time * 2.2) * 5;
    // Fire glow behind warship
    const fireGlow = ctx.createRadialGradient(sx - 40, sy - 110, 15, sx - 40, sy - 110, 290);
    fireGlow.addColorStop(0, 'rgba(255, 178, 72, 0.72)');
    fireGlow.addColorStop(0.5, 'rgba(220, 68, 28, 0.35)');
    fireGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fireGlow;
    ctx.beginPath();
    ctx.arc(sx - 40, sy - 110, 290, 0, Math.PI * 2);
    ctx.fill();

    // Ship hull
    ctx.fillStyle = '#1D181A';
    ctx.beginPath();
    ctx.moveTo(sx - 270, sy - 20);
    ctx.lineTo(sx + 260, sy - 26);
    ctx.lineTo(sx + 200, sy + 56);
    ctx.lineTo(sx - 220, sy + 56);
    ctx.closePath();
    ctx.fill();
    // Multi-story tower deck
    ctx.fillStyle = '#2B2222';
    ctx.fillRect(sx - 135, sy - 118, 240, 98);
    ctx.fillRect(sx - 92, sy - 182, 156, 66);
    // Tall mast & billowing sail
    ctx.strokeStyle = '#382B24';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(sx - 14, sy - 182);
    ctx.lineTo(sx - 14, sy - 335);
    ctx.stroke();
    ctx.fillStyle = 'rgba(218, 198, 168, 0.85)';
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy - 320);
    ctx.quadraticCurveTo(sx + 108, sy - 255 + Math.sin(time * 4) * 10, sx + 78, sy - 165);
    ctx.lineTo(sx - 12, sy - 185);
    ctx.closePath();
    ctx.fill();
    // Blazing fire tongues on deck
    for (let i = 0; i < 6; i++) {
      const fx = sx - 170 + i * 58;
      const fh = 68 + Math.sin(time * 8 + i * 1.7) * 24;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 118, 36, 0.9)' : 'rgba(255, 206, 78, 0.85)';
      ctx.beginPath();
      ctx.moveTo(fx - 26, sy - 24);
      ctx.quadraticCurveTo(fx + 16, sy - 24 - fh, fx + 26, sy - 24);
      ctx.closePath();
      ctx.fill();
    }
    // Shimmering crimson reflections on river waves
    ctx.strokeStyle = 'rgba(255, 146, 64, 0.55)';
    ctx.lineWidth = 3;
    for (let r = 0; r < 10; r++) {
      const ry = 492 + r * 22;
      const rw = 160 + (r % 3) * 85;
      const rx = 560 + Math.sin(time * 2.5 + r) * 35;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + rw, ry);
      ctx.stroke();
    }
  } else if (stage.id === 'yanyun') {
    // 燕云长城：巍峨边塞敌楼 + 蜿蜒雪墙 + 烽火狼烟 + 漫天飞雪
    ctx.fillStyle = '#3A454E';
    ctx.beginPath();
    ctx.moveTo(-100, 560);
    ctx.quadraticCurveTo(320, 340, 640, 380);
    ctx.quadraticCurveTo(960, 420, w + 120, 260);
    ctx.lineTo(w + 120, h + 100);
    ctx.lineTo(-100, h + 100);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ECEFF2';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-100, 556);
    ctx.quadraticCurveTo(320, 336, 640, 376);
    ctx.quadraticCurveTo(960, 416, w + 120, 256);
    ctx.stroke();

    const tx = 650, ty = 205;
    for (let s = 0; s < 6; s++) {
      const sy = ty - 30 - s * 38;
      const sx = tx + 18 + s * 22 + Math.sin(time * 2 + s) * 12;
      ctx.fillStyle = `rgba(60, 68, 76, ${0.42 - s * 0.055})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 28 + s * 14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2F3840';
    ctx.fillRect(tx - 160, ty, 320, 240);
    ctx.fillStyle = '#1E252B';
    for (let wx = tx - 115; wx <= tx + 75; wx += 95) {
      ctx.beginPath();
      ctx.arc(wx + 20, ty + 90, 22, Math.PI, 0);
      ctx.lineTo(wx + 42, ty + 145);
      ctx.lineTo(wx - 2, ty + 145);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#4A555E';
    for (let bx = tx - 165; bx <= tx + 135; bx += 42) {
      ctx.fillRect(bx, ty - 26, 28, 28);
    }
    const bg = ctx.createRadialGradient(tx + 95, ty - 28, 4, tx + 95, ty - 28, 86);
    bg.addColorStop(0, 'rgba(255, 200, 96, 0.92)');
    bg.addColorStop(1, 'rgba(255, 96, 36, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(tx + 95, ty - 28, 86, 0, Math.PI * 2);
    ctx.fill();
  } else {
    drawExtraEstablishingShot(ctx, stage, time, w, h);
  }

  // 3. Swirling atmospheric particles (dust / embers / snow / rain / petal / lantern / spray)
  if (stage.particleType === 'rain') {
    ctx.strokeStyle = stage.particleColor;
    ctx.lineWidth = 2;
    for (let i = 0; i < 48; i++) {
      const px = ((i * 73 + time * -140) % (w + 160) + (w + 160)) % (w + 160) - 80;
      const py = ((i * 53 + time * 420) % h + h) % h;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - 10, py + 28);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = stage.particleColor;
    for (let i = 0; i < 36; i++) {
      const px = ((i * 97 + time * (stage.particleType === 'snow' || stage.particleType === 'petal' ? -90 : 120)) % (w + 160) + (w + 160)) % (w + 160) - 80;
      const py = ((i * 61 + time * (stage.particleType === 'ember' || stage.particleType === 'lantern' ? -85 : 65)) % h + h) % h;
      const r = stage.particleType === 'lantern' ? (4.5 + (i % 3) * 1.5) : (stage.particleType === 'snow' ? (2.2 + (i % 3) * 1.4) : (2 + (i % 4)));
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 4. Dramatic soft ink vignette (no hard black bars so portrait stays seamless)
  ctx.save();
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, 240, w * 0.5, h * 0.5, 780);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(10, 6, 4, 0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // 5. Epic historical title card + crimson seal + inscription
  const enCard = isEn();
  const titleAlpha = p < 0.14 ? (p / 0.14) : (p > 0.86 ? (1 - p) / 0.14 : 1);
  ctx.globalAlpha = Math.max(0, Math.min(1, titleAlpha));

  // Translucent dark ink backing strip behind title
  const strip = ctx.createLinearGradient(0, 420, 0, 628);
  strip.addColorStop(0, 'rgba(12, 8, 6, 0)');
  strip.addColorStop(0.25, 'rgba(12, 8, 6, 0.74)');
  strip.addColorStop(0.8, 'rgba(12, 8, 6, 0.82)');
  strip.addColorStop(1, 'rgba(12, 8, 6, 0)');
  ctx.fillStyle = strip;
  ctx.fillRect(0, 420, w, 208);

  // Era subtitle
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#E6C278';
  ctx.font = '700 20px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(enCard ? stageDisplaySub(stage) : (stage.eraTitle || stage.subtitle), w * 0.5, 460);

  // Monumental gold calligraphy stage name
  const spacedName = enCard ? stageDisplayName(stage).toUpperCase() : stage.name.split('').join(' ');
  ctx.font = enCard ? '900 54px Georgia, serif' : '900 72px "STKaiti", "KaiTi", "Songti SC", serif';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#FFF0C2';
  ctx.fillText(spacedName, w * 0.5, 522);
  ctx.shadowBlur = 0;

  // Crimson ancient stamp seal beside the stage name
  const sealX = w * 0.5 + (enCard ? 260 : 210);
  const sealY = 492;
  ctx.fillStyle = '#B5261E';
  ctx.strokeStyle = '#FFD88A';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(sealX, sealY, 44, 44, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFF4DA';
  ctx.font = enCard ? '900 13px sans-serif' : '900 26px "STKaiti", "KaiTi", serif';
  ctx.fillText(stageDisplaySeal(stage), sealX + 22, sealY + 23);

  // Historical epic inscription line
  ctx.fillStyle = '#F2E5C9';
  ctx.font = enCard ? '600 20px Georgia, serif' : '600 24px "STKaiti", "KaiTi", "Songti SC", serif';
  ctx.fillText(enCard ? `— ${stageDisplaySub(stage)} —` : `—— ${stage.epicInscription || stage.subtitle} ——`, w * 0.5, 582);

  if (matchSub) {
    ctx.fillStyle = 'rgba(242, 224, 180, 0.86)';
    ctx.font = '700 17px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(matchSub, w * 0.5, 624);
  }
  ctx.restore();
}

function drawExtraLandmark(ctx, stage, time) {
  const gY = WORLD.groundY;
  const cx = 640;
  ctx.save();
  if (stage.landmark === 'watercity') {
    ctx.fillStyle = '#223640';
    ctx.fillRect(cx - 210, gY - 120, 420, 120);
    for (let x = cx - 205; x < cx + 200; x += 28) ctx.fillRect(x, gY - 134, 18, 16);
    ctx.fillStyle = '#182A34';
    ctx.beginPath();
    ctx.moveTo(cx - 130, gY - 134);
    ctx.quadraticCurveTo(cx, gY - 186, cx + 130, gY - 134);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(182, 224, 232, 0.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const wx = 180 + i * 175 + Math.sin(time * 3 + i) * 18;
      ctx.beginPath();
      ctx.arc(wx, gY - 8, 28, Math.PI, 0);
      ctx.stroke();
    }
  } else if (stage.landmark === 'cauldron') {
    for (const bx of [cx - 210, cx, cx + 210]) {
      const fh = 55 + Math.sin(time * 7 + bx) * 14;
      const g = ctx.createRadialGradient(bx, gY - 68, 4, bx, gY - 68, 86);
      g.addColorStop(0, 'rgba(255, 190, 72, 0.72)');
      g.addColorStop(1, 'rgba(255, 70, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, gY - 68, 86, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FF7E2B';
      ctx.beginPath();
      ctx.moveTo(bx - 22, gY - 46);
      ctx.quadraticCurveTo(bx, gY - 46 - fh, bx + 22, gY - 46);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2B1610';
      ctx.fillRect(bx - 30, gY - 48, 60, 48);
    }
  } else if (stage.landmark === 'desert') {
    ctx.fillStyle = '#8F6A40';
    ctx.beginPath();
    ctx.moveTo(0, gY);
    ctx.quadraticCurveTo(320, gY - 96, 640, gY - 44);
    ctx.quadraticCurveTo(960, gY - 112, 1280, gY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4B3620';
    ctx.fillRect(cx - 32, gY - 156, 64, 156);
    ctx.fillStyle = '#6A4E2E';
    ctx.beginPath();
    ctx.arc(cx, gY - 156, 34, Math.PI, 0);
    ctx.fill();
  } else if (stage.landmark === 'camp') {
    for (const tx of [cx - 220, cx, cx + 220]) {
      ctx.fillStyle = '#3D3022';
      ctx.beginPath();
      ctx.moveTo(tx - 82, gY);
      ctx.lineTo(tx, gY - (tx === cx ? 128 : 88));
      ctx.lineTo(tx + 82, gY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#281E14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, gY - 128);
    ctx.lineTo(cx, gY - 228);
    ctx.stroke();
    ctx.fillStyle = '#244A82';
    ctx.fillRect(cx, gY - 224, 68, 44);
    ctx.fillStyle = '#FFE494';
    ctx.font = isEn() ? '900 15px Georgia, serif' : '900 24px "STKaiti", serif';
    ctx.textAlign = 'center';
    ctx.fillText(isEn() ? 'SONG' : '岳', cx + 34, gY - 194);
  } else if (stage.landmark === 'valley') {
    ctx.fillStyle = '#1D1419';
    ctx.beginPath();
    ctx.moveTo(0, gY);
    ctx.lineTo(0, 140);
    ctx.lineTo(290, 210);
    ctx.lineTo(395, gY);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1280, gY);
    ctx.lineTo(1280, 120);
    ctx.lineTo(975, 195);
    ctx.lineTo(885, gY);
    ctx.closePath();
    ctx.fill();
  } else if (stage.landmark === 'array') {
    ctx.save();
    ctx.translate(cx, gY - 128);
    ctx.rotate(time * 0.25);
    ctx.strokeStyle = 'rgba(248, 206, 138, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 62);
      ctx.lineTo(Math.cos(a) * 102, Math.sin(a) * 102);
      ctx.stroke();
    }
    ctx.restore();
  } else if (stage.landmark === 'palace') {
    ctx.fillStyle = '#4A2B24';
    ctx.fillRect(cx - 240, gY - 115, 480, 115);
    ctx.fillStyle = '#2A1D1B';
    ctx.beginPath();
    ctx.moveTo(cx - 280, gY - 115);
    ctx.quadraticCurveTo(cx, gY - 165, cx + 280, gY - 115);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3B231E';
    ctx.fillRect(cx - 150, gY - 185, 300, 72);
    ctx.fillStyle = '#C9983A';
    ctx.beginPath();
    ctx.moveTo(cx - 195, gY - 182);
    ctx.quadraticCurveTo(cx, gY - 236, cx + 195, gY - 182);
    ctx.closePath();
    ctx.fill();
  } else if (stage.landmark === 'pavilion') {
    ctx.fillStyle = '#182632';
    ctx.beginPath();
    ctx.moveTo(cx - 190, gY);
    ctx.lineTo(cx - 120, gY - 118);
    ctx.lineTo(cx + 120, gY - 118);
    ctx.lineTo(cx + 190, gY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#243442';
    ctx.fillRect(cx - 64, gY - 178, 128, 60);
    ctx.beginPath();
    ctx.moveTo(cx - 104, gY - 176);
    ctx.quadraticCurveTo(cx, gY - 232, cx + 104, gY - 176);
    ctx.closePath();
    ctx.fill();
    const lg = ctx.createRadialGradient(cx, gY - 150, 4, cx, gY - 150, 48);
    lg.addColorStop(0, 'rgba(255, 220, 124, 0.85)');
    lg.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(cx, gY - 150, 48, 0, Math.PI * 2);
    ctx.fill();
  } else if (stage.landmark === 'harbor') {
    for (const sx of [cx - 210, cx + 195]) {
      const bob = Math.sin(time * 2.4 + sx) * 4;
      ctx.fillStyle = '#1B2D3A';
      ctx.beginPath();
      ctx.moveTo(sx - 96, gY - 16 + bob);
      ctx.lineTo(sx + 96, gY - 20 + bob);
      ctx.lineTo(sx + 72, gY + 6 + bob);
      ctx.lineTo(sx - 76, gY + 6 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(214, 198, 168, 0.72)';
      ctx.fillRect(sx - 6, gY - 126 + bob, 46, 94);
    }
  }
  ctx.restore();
}

function drawExtraEstablishingShot(ctx, stage, time, w, h) {
  const cx = w * 0.5;
  const en = isEn();
  if (stage.id === 'xiangfan') {
    ctx.fillStyle = '#182832';
    ctx.fillRect(-100, 470, w + 200, 290);
    ctx.fillStyle = '#253844';
    ctx.fillRect(190, 260, 900, 230);
    for (let bx = 205; bx < 1070; bx += 48) ctx.fillRect(bx, 236, 30, 28);
    ctx.fillStyle = '#16242E';
    ctx.beginPath();
    ctx.moveTo(cx - 250, 236);
    ctx.quadraticCurveTo(cx, 132, cx + 250, 236);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(202, 238, 248, 0.65)';
    ctx.lineWidth = 4;
    for (let r = 0; r < 10; r++) {
      const wx = 120 + r * 118 + Math.sin(time * 4 + r) * 24;
      const wy = 480 + (r % 3) * 26;
      ctx.beginPath();
      ctx.arc(wx, wy, 36, Math.PI, 0);
      ctx.stroke();
    }
  } else if (stage.id === 'julu') {
    ctx.fillStyle = '#24120C';
    ctx.fillRect(-100, 495, w + 200, 260);
    for (const fx of [360, 640, 920]) {
      const fh = 220 + Math.sin(time * 8 + fx) * 44;
      const g = ctx.createRadialGradient(fx, 430, 12, fx, 400, 220);
      g.addColorStop(0, 'rgba(255, 222, 108, 0.88)');
      g.addColorStop(0.5, 'rgba(236, 86, 28, 0.44)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, 400, 220, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FF8228';
      ctx.beginPath();
      ctx.moveTo(fx - 52, 495);
      ctx.quadraticCurveTo(fx + Math.sin(time * 6 + fx) * 22, 495 - fh, fx + 52, 495);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#1E100B';
    ctx.strokeStyle = '#C48A42';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(cx - 120, 425, 240, 110, 24);
    ctx.fill();
    ctx.stroke();
  } else if (stage.id === 'qilian') {
    ctx.fillStyle = '#9A7240';
    ctx.beginPath();
    ctx.moveTo(-100, 540);
    ctx.quadraticCurveTo(320, 385, 680, 455);
    ctx.quadraticCurveTo(1000, 370, w + 120, 520);
    ctx.lineTo(w + 120, h + 100);
    ctx.lineTo(-100, h + 100);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4B341E';
    ctx.fillRect(cx - 72, 175, 144, 340);
    ctx.beginPath();
    ctx.arc(cx, 175, 74, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#FFE494';
    ctx.font = en ? '900 34px Georgia, serif' : '900 42px "STKaiti", serif';
    ctx.textAlign = 'center';
    const stele = en ? ['P', 'E', 'A', 'K'] : ['封', '狼', '居', '胥'];
    ctx.fillText(stele[0], cx, 238);
    ctx.fillText(stele[1], cx, 292);
    ctx.fillText(stele[2], cx, 346);
    ctx.fillText(stele[3], cx, 400);
  } else if (stage.id === 'zhuxian') {
    ctx.fillStyle = '#3B2D1F';
    ctx.fillRect(-100, 500, w + 200, 260);
    for (const tx of [330, 640, 950]) {
      ctx.fillStyle = tx === 640 ? '#4B3624' : '#35271A';
      ctx.beginPath();
      ctx.moveTo(tx - 150, 515);
      ctx.lineTo(tx, tx === 640 ? 255 : 325);
      ctx.lineTo(tx + 150, 515);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#20160E';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx, 515);
    ctx.lineTo(cx, 110);
    ctx.stroke();
    const wv = Math.sin(time * 4.5) * 14;
    ctx.fillStyle = '#1E4682';
    ctx.beginPath();
    ctx.moveTo(cx, 120);
    ctx.quadraticCurveTo(cx + 95, 132 + wv, cx + 190, 152 - wv * 0.5);
    ctx.lineTo(cx + 172, 260 + wv * 0.4);
    ctx.lineTo(cx, 245);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFE694';
    ctx.font = en ? '900 42px Georgia, serif' : '900 72px "STKaiti", serif';
    ctx.textAlign = 'center';
    ctx.fillText(en ? 'SONG' : '岳', cx + 86, 208);
  } else if (stage.id === 'changping') {
    ctx.fillStyle = '#160F14';
    ctx.beginPath();
    ctx.moveTo(-120, h + 60);
    ctx.lineTo(-120, 90);
    ctx.lineTo(360, 180);
    ctx.lineTo(500, h + 60);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w + 120, h + 60);
    ctx.lineTo(w + 120, 80);
    ctx.lineTo(910, 175);
    ctx.lineTo(780, h + 60);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5C3840';
    ctx.lineWidth = 4;
    for (let i = 0; i < 10; i++) {
      const sx = 240 + i * 86;
      ctx.beginPath();
      ctx.moveTo(sx, 560);
      ctx.lineTo(sx + (i % 2 ? 22 : -22), 380);
      ctx.stroke();
    }
  } else if (stage.id === 'tianmen') {
    ctx.save();
    ctx.translate(cx, 330);
    ctx.rotate(time * 0.35);
    ctx.strokeStyle = 'rgba(255, 224, 146, 0.72)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 185, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 128, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 128, Math.sin(a) * 128);
      ctx.lineTo(Math.cos(a) * 212, Math.sin(a) * 212);
      ctx.stroke();
    }
    ctx.restore();
    for (const side of [-1, 1]) {
      const fx = cx + side * 340;
      ctx.fillStyle = '#8C2C6E';
      ctx.fillRect(fx - 26, 210, 52, 165);
      ctx.strokeStyle = '#FFE296';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(fx - 26, 210, 52, 165);
    }
  } else if (stage.id === 'xuanwu') {
    ctx.fillStyle = '#4E261E';
    ctx.fillRect(190, 320, 900, 260);
    ctx.fillStyle = '#2B1816';
    ctx.fillRect(cx - 240, 200, 480, 122);
    ctx.fillStyle = '#D4A036';
    ctx.beginPath();
    ctx.moveTo(cx - 320, 232);
    ctx.quadraticCurveTo(cx, 128, cx + 320, 232);
    ctx.lineTo(cx + 270, 256);
    ctx.lineTo(cx - 270, 256);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1B100C';
    ctx.strokeStyle = '#FFE084';
    ctx.lineWidth = 3;
    ctx.fillRect(cx - 96, 266, 192, 52);
    ctx.strokeRect(cx - 96, 266, 192, 52);
    ctx.fillStyle = '#FFE694';
    ctx.font = en ? '900 21px Georgia, serif' : '900 30px "STKaiti", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(en ? 'XUANWU GATE' : '玄 武 门', cx, 293);
  } else if (stage.id === 'beigu') {
    ctx.fillStyle = '#101D28';
    ctx.fillRect(-100, 470, w + 200, 280);
    ctx.fillStyle = '#1B2A38';
    ctx.beginPath();
    ctx.moveTo(cx - 260, 500);
    ctx.lineTo(cx - 150, 340);
    ctx.lineTo(cx + 150, 340);
    ctx.lineTo(cx + 260, 500);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#263848';
    ctx.fillRect(cx - 120, 225, 240, 118);
    ctx.beginPath();
    ctx.moveTo(cx - 195, 235);
    ctx.quadraticCurveTo(cx, 128, cx + 195, 235);
    ctx.closePath();
    ctx.fill();
    const lg = ctx.createRadialGradient(cx, 282, 8, cx, 282, 130);
    lg.addColorStop(0, 'rgba(255, 226, 132, 0.92)');
    lg.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(cx, 282, 130, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#17344A';
    ctx.fillRect(-100, 455, w + 200, 300);
    const sx = cx + 40, sy = 455 + Math.sin(time * 2.5) * 6;
    ctx.fillStyle = '#1C262E';
    ctx.beginPath();
    ctx.moveTo(sx - 250, sy - 20);
    ctx.lineTo(sx + 250, sy - 28);
    ctx.lineTo(sx + 190, sy + 52);
    ctx.lineTo(sx - 200, sy + 52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#D8C8A8';
    ctx.fillRect(sx - 95, sy - 240, 92, 195);
    ctx.fillRect(sx + 25, sy - 210, 82, 165);
    ctx.strokeStyle = 'rgba(230, 248, 255, 0.72)';
    ctx.lineWidth = 4;
    for (let r = 0; r < 9; r++) {
      const wx = 110 + r * 126 + Math.sin(time * 3.5 + r) * 20;
      ctx.beginPath();
      ctx.arc(wx, 495 + (r % 3) * 28, 34, Math.PI, 0);
      ctx.stroke();
    }
  }
}

// 13 Stage-Specific Seasonal Trees & Flora (swaying naturally in wind inside the live battlefield)
function drawStageFlora(ctx, stage, time) {
  const gY = WORLD.groundY;
  const flora = stage.flora || 'locust_autumn';
  const spots = [
    { x: 148, s: 1.15, dir: 1 },
    { x: 325, s: 0.92, dir: 1 },
    { x: 955, s: 0.92, dir: -1 },
    { x: 1132, s: 1.15, dir: -1 },
  ];

  ctx.save();
  for (const sp of spots) {
    const sway = Math.sin(time * 2.1 + sp.x * 0.02) * 8 * sp.s;
    ctx.save();
    ctx.translate(sp.x, gY);
    ctx.scale(sp.s, sp.s);

    if (flora === 'snow_pine' || flora === 'cliff_pine') {
      // 凛冬积雪苍松 / 绝谷黑松
      const isSnow = flora === 'snow_pine';
      ctx.fillStyle = isSnow ? '#2D2622' : '#1A1418';
      ctx.fillRect(-7, -96, 14, 96);
      for (let tier = 0; tier < 3; tier++) {
        const ty = -62 - tier * 36;
        const tw = 56 - tier * 12;
        ctx.fillStyle = isSnow ? '#243832' : '#1C2422';
        ctx.beginPath();
        ctx.moveTo(sway * (0.25 + tier * 0.18), ty - 38);
        ctx.lineTo(-tw, ty + 10);
        ctx.lineTo(tw, ty + 10);
        ctx.closePath();
        ctx.fill();
        if (isSnow) {
          ctx.fillStyle = '#F2F6F8';
          ctx.beginPath();
          ctx.moveTo(sway * (0.25 + tier * 0.18), ty - 38);
          ctx.lineTo(-tw * 0.62, ty - 14);
          ctx.lineTo(tw * 0.62, ty - 14);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else if (flora === 'willow_storm' || flora === 'palace_willow') {
      // 狂风垂柳 / 盛唐宫柳
      const storm = flora === 'willow_storm';
      const wind = storm ? (22 + Math.sin(time * 5.2 + sp.x) * 14) : (sway * 0.9);
      ctx.strokeStyle = '#382B22';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sp.dir * 12, -55, sp.dir * 18, -112);
      ctx.stroke();
      ctx.strokeStyle = storm ? '#3E6856' : '#589C56';
      ctx.lineWidth = 2.6;
      for (let i = -3; i <= 3; i++) {
        const bx = sp.dir * 18 + i * 11;
        ctx.beginPath();
        ctx.moveTo(bx, -110);
        ctx.quadraticCurveTo(bx + wind * 0.6, -68, bx + wind, -26 + Math.abs(i) * 5);
        ctx.stroke();
      }
      if (!storm) {
        // Pink begonia blossoms on palace willow
        ctx.fillStyle = 'rgba(255, 190, 204, 0.8)';
        for (let b = -2; b <= 2; b++) {
          ctx.beginPath();
          ctx.arc(sp.dir * 18 + b * 14, -108 - Math.abs(b) * 4, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (flora === 'bare_winter_tree' || flora === 'charred_tree') {
      // 垓下寒冬枯枝老树 / 巨鹿焦黑冒烟枯木
      const charred = flora === 'charred_tree';
      ctx.strokeStyle = charred ? '#160D0A' : '#2E241E';
      ctx.lineCap = 'round';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-6, -48, 4, -98);
      ctx.stroke();
      ctx.lineWidth = 4.5;
      const branches = [[-36, -128], [42, -132], [-22, -148], [26, -152]];
      for (const [bx, by] of branches) {
        ctx.beginPath();
        ctx.moveTo(2, -82);
        ctx.lineTo(bx + sway * 0.35, by);
        ctx.stroke();
      }
      if (charred) {
        // Glowing embers on charred branches
        ctx.fillStyle = 'rgba(255, 118, 40, 0.85)';
        ctx.beginPath();
        ctx.arc(-18, -118, 4 + Math.sin(time * 9 + sp.x) * 1.5, 0, Math.PI * 2);
        ctx.arc(22, -124, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (flora === 'bamboo_night') {
      // 京口北固：夜风青竹
      for (let b = -2; b <= 2; b++) {
        const bx = b * 12;
        ctx.strokeStyle = '#2B564C';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.quadraticCurveTo(bx + sway * 0.4, -70, bx + sway, -148 + Math.abs(b) * 14);
        ctx.stroke();
        ctx.fillStyle = '#3E7A6A';
        for (let lf = 0; lf < 3; lf++) {
          ctx.beginPath();
          ctx.ellipse(bx + sway * 0.7 + lf * 9, -108 - lf * 14, 11, 3, -0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (flora === 'river_reeds') {
      // 赤壁江畔：随东风剧烈倒伏的芦苇荡
      const wind = 28 + Math.sin(time * 4.5 + sp.x) * 12;
      for (let r = -5; r <= 5; r++) {
        const rx = r * 8;
        ctx.strokeStyle = '#6C6450';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.quadraticCurveTo(rx + wind * 0.4, -36, rx + wind, -68 + Math.abs(r) * 4);
        ctx.stroke();
        ctx.fillStyle = '#D8CCB0';
        ctx.beginPath();
        ctx.ellipse(rx + wind, -68 + Math.abs(r) * 4, 7, 3, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 虎牢古槐 / 朱仙红枫银杏 / 祁连胡杨 / 天门古桃 / 台州老榕
      const canopyColors = {
        locust_autumn: ['#9A6C2E', '#C48A34', '#7C4E22'],
        maple_ginkgo:  ['#C83A26', '#E8A830', '#D95E2A'],
        populus_desert:['#C89234', '#E6B84C', '#9E6A24'],
        peach_blossom: ['#D878A4', '#F4A6C8', '#B85888'],
        coastal_banyan:['#265848', '#34745E', '#1E463A'],
      }[flora] || ['#9A6C2E', '#C48A34', '#7C4E22'];

      ctx.strokeStyle = '#38271C';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sp.dir * 8, -50, sp.dir * 6, -102);
      ctx.stroke();

      const puffs = [
        { ox: -28, oy: -108, r: 30, c: canopyColors[0] },
        { ox: 26,  oy: -104, r: 28, c: canopyColors[2] },
        { ox: 0,   oy: -124, r: 36, c: canopyColors[1] },
      ];
      for (const pf of puffs) {
        ctx.fillStyle = pf.c;
        ctx.beginPath();
        ctx.arc(pf.ox + sway * 0.45, pf.oy, pf.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

// Stage-specific Historical Civilian & Troop Life Vignettes fused directly into the arena sidelines!
function drawStageCrowdVignette(ctx, stage, time) {
  const gY = WORLD.groundY;
  const theme = stage.crowdTheme || 'refugee_war';
  ctx.save();
  // 沉入暗金中景景深，自然融于战场氛围而不抢主战场角色焦点
  ctx.globalAlpha = 0.58;

  if (theme === 'freezing') {
    // 垓下古原 / 燕云长城：饥寒交迫的百姓与戍卒围着微弱火堆蜷缩烤火、瑟瑟发抖、哈出白气
    for (const fx of [215, 1065]) {
      // Weak flickering campfire
      const flk = 1 + Math.sin(time * 14 + fx) * 0.2;
      const fg = ctx.createRadialGradient(fx, gY - 12, 2, fx, gY - 12, 42 * flk);
      fg.addColorStop(0, 'rgba(255, 198, 92, 0.85)');
      fg.addColorStop(1, 'rgba(255, 92, 28, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, gY - 12, 42 * flk, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FF8A2B';
      ctx.beginPath();
      ctx.moveTo(fx - 9, gY - 2);
      ctx.quadraticCurveTo(fx + Math.sin(time * 12) * 3, gY - 24 * flk, fx + 9, gY - 2);
      ctx.closePath();
      ctx.fill();

      // 2 shivering hunched civilians/soldiers warming hands by the fire
      for (const side of [-1, 1]) {
        const px = fx + side * 26;
        const shiver = Math.sin(time * 24 + side * 2) * 1.4;
        ctx.fillStyle = '#4A433D';
        ctx.beginPath();
        ctx.ellipse(px + shiver, gY - 14, 10, 13, side * 0.22, 0, Math.PI * 2);
        ctx.fill();
        // Hunched head
        ctx.fillStyle = '#D8B89A';
        ctx.beginPath();
        ctx.arc(px + shiver - side * 3, gY - 28, 6.5, 0, Math.PI * 2);
        ctx.fill();
        // Cold white breath puff rising periodically
        const breathP = (time * 0.9 + (side > 0 ? 0.5 : 0)) % 1;
        ctx.fillStyle = `rgba(240, 248, 255, ${(1 - breathP) * 0.55})`;
        ctx.beginPath();
        ctx.arc(px - side * (9 + breathP * 12), gY - 29 - breathP * 10, 3 + breathP * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (theme === 'rain_fisher') {
    // 襄樊水城：披蓑戴笠的荆州渔民冒雨观战
    for (const fx of [215, 1065]) {
      for (const ox of [-18, 18]) {
        const px = fx + ox;
        const bob = Math.sin(time * 4 + px) * 1.5;
        // Straw raincoat (蓑衣)
        ctx.fillStyle = '#6E5C3E';
        ctx.beginPath();
        ctx.moveTo(px, gY - 38 + bob);
        ctx.lineTo(px - 12, gY - 6 + bob);
        ctx.lineTo(px + 12, gY - 6 + bob);
        ctx.closePath();
        ctx.fill();
        // Bamboo conical hat (斗笠)
        ctx.fillStyle = '#9E8454';
        ctx.beginPath();
        ctx.moveTo(px - 15, gY - 36 + bob);
        ctx.lineTo(px, gY - 48 + bob);
        ctx.lineTo(px + 15, gY - 36 + bob);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (theme === 'torch_army') {
    // 巨鹿焦土 / 赤壁江畔：高举火把呐喊的决死将士
    for (const fx of [215, 1065]) {
      const wave = Math.sin(time * 7 + fx) * 4;
      ctx.strokeStyle = '#3B2418';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(fx, gY - 10);
      ctx.lineTo(fx + wave, gY - 58);
      ctx.stroke();
      const fg = ctx.createRadialGradient(fx + wave, gY - 62, 2, fx + wave, gY - 62, 28);
      fg.addColorStop(0, 'rgba(255, 222, 110, 0.92)');
      fg.addColorStop(1, 'rgba(255, 84, 24, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx + wave, gY - 62, 28, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme === 'joyful_folk') {
    // 朱仙镇 / 玄武雄门：箪食壶浆、敲锣打鼓欢呼的百姓
    for (const fx of [215, 1065]) {
      const hop = Math.abs(Math.sin(time * 8 + fx)) * 7;
      // Shining brass gong held high
      ctx.fillStyle = '#F2C852';
      ctx.strokeStyle = '#8C5818';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fx, gY - 44 - hop, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Sound ring
      ctx.strokeStyle = `rgba(255, 232, 140, ${0.65 - (hop / 12)})`;
      ctx.beginPath();
      ctx.arc(fx, gY - 44 - hop, 14 + hop * 1.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (theme === 'starved_valley') {
    // 长平绝谷：断粮疲惫、倚枪单膝跪地喘息的古风士卒
    for (const fx of [215, 1065]) {
      const heave = Math.sin(time * 3 + fx) * 1.4;
      ctx.save();
      ctx.translate(fx, gY);
      ctx.fillStyle = 'rgba(10, 6, 8, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, 1, 14, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Crouched armored torso & tattered cloak
      ctx.fillStyle = '#33282C';
      ctx.strokeStyle = '#181014';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-11, -2);
      ctx.quadraticCurveTo(-12, -18, -6, -28 + heave);
      ctx.quadraticCurveTo(4, -31 + heave, 10, -22 + heave);
      ctx.quadraticCurveTo(11, -10, 8, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Drooping head & bronze helmet
      ctx.fillStyle = '#B89B8C';
      ctx.beginPath();
      ctx.ellipse(2, -33 + heave, 5.5, 6.0, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4B4046';
      ctx.beginPath();
      ctx.arc(2, -35 + heave, 6.0, Math.PI, 0);
      ctx.fill();
      // Leaning spear gripped by hunched arm
      ctx.strokeStyle = '#524448';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-11, -1);
      ctx.lineTo(11, -50);
      ctx.stroke();
      ctx.fillStyle = '#9EA8B2';
      ctx.beginPath();
      ctx.moveTo(13, -57); ctx.lineTo(8, -48); ctx.lineTo(13.5, -47);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (theme === 'scholar_night') {
    // 京口北固：宽袖长衫、提着暖黄纸灯笼观剑的江南书生
    for (const fx of [215, 1065]) {
      const sway = Math.sin(time * 2.5 + fx) * 3;
      ctx.save();
      ctx.translate(fx, gY);
      // Scholar robe
      ctx.fillStyle = '#364454';
      ctx.strokeStyle = '#181E26';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-9, -2);
      ctx.quadraticCurveTo(-8, -24, -7, -38);
      ctx.quadraticCurveTo(0, -42, 7, -38);
      ctx.quadraticCurveTo(8, -24, 9, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Head & scholar cap
      ctx.fillStyle = '#DFBC98';
      ctx.beginPath();
      ctx.ellipse(0, -46, 5.4, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1C222C';
      ctx.beginPath();
      ctx.moveTo(-6, -49); ctx.lineTo(6, -49); ctx.lineTo(4, -56); ctx.lineTo(-4, -56);
      ctx.closePath();
      ctx.fill();
      // Raised sleeve holding paper lantern
      ctx.strokeStyle = '#364454';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(5, -34); ctx.quadraticCurveTo(11, -36, 14 + sway * 0.5, -42);
      ctx.stroke();
      const lg = ctx.createRadialGradient(14 + sway, -32, 2, 14 + sway, -32, 26);
      lg.addColorStop(0, 'rgba(255, 224, 128, 0.88)');
      lg.addColorStop(1, 'rgba(255, 160, 60, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(14 + sway, -32, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFE488';
      ctx.strokeStyle = '#B87424';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(10 + sway, -39, 8, 12, 3);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}





module.exports = { drawStageBackground, drawStageEstablishingShot };
