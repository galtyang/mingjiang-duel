// Layered Xuan-paper ink-wash battlefield renderer
import { WORLD } from '../engine/fighter.js';
import { createOffscreenCanvas } from '../platform/adapter.js';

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
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(110, 88, 60, 0.045)' : 'rgba(255, 250, 236, 0.045)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = 'rgba(72, 54, 34, 0.035)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  paperPatternCanvas = c;
  return c;
}

export function drawStageBackground(ctx, stage, time, ambient = [], sceneCtx = null) {
  const W = WORLD.width;
  const H = WORLD.height;
  const gY = WORLD.groundY;
  const weather = (sceneCtx && sceneCtx.weather)
    || (stage.particleType === 'rain' ? 'rainstorm' : stage.particleType === 'snow' ? 'snowstorm' : 'sunny');

  // Sky gradient wash (向上延展至 -420 以无缝适配竖屏宽视野)
  const sky = ctx.createLinearGradient(0, -320, 0, gY);
  sky.addColorStop(0, stage.skyTop);
  sky.addColorStop(0.28, stage.skyTop);
  sky.addColorStop(0.68, stage.skyMid);
  sky.addColorStop(1, stage.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, -420, W, gY + 440);

  // Weather sky atmosphere tint & signature sky elements
  if (weather === 'rainstorm') {
    ctx.save();
    ctx.fillStyle = 'rgba(14, 24, 34, 0.44)';
    ctx.fillRect(0, -420, W, gY + 440);
    ctx.restore();
  } else if (weather === 'cloudy') {
    ctx.save();
    ctx.fillStyle = 'rgba(30, 38, 46, 0.34)';
    ctx.fillRect(0, -420, W, gY + 440);
    ctx.restore();
  } else if (weather === 'snowstorm') {
    ctx.save();
    ctx.fillStyle = 'rgba(176, 208, 232, 0.22)';
    ctx.fillRect(0, -420, W, gY + 440);
    ctx.restore();
  }

  // Sun / Moon ink halo
  const sx = stage.id === 'chibi' ? 980 : 640;
  const sy = stage.id === 'gaixia' ? 235 : 178;
  const sr = stage.id === 'chibi' ? 68 : (weather === 'sunny' ? 104 : 84);

  if (weather === 'sunny') {
    // Blazing sun glow & dramatic God Rays!
    const sunBurst = ctx.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 4.5);
    sunBurst.addColorStop(0, 'rgba(255, 244, 186, 0.72)');
    sunBurst.addColorStop(0.35, 'rgba(255, 198, 92, 0.32)');
    sunBurst.addColorStop(1, 'rgba(255, 180, 60, 0)');
    ctx.fillStyle = sunBurst;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Diagonal sunbeams (Tyndall light shafts)
    ctx.save();
    ctx.globalAlpha = 0.14 + Math.sin(time * 1.4) * 0.03;
    ctx.fillStyle = '#FFE496';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 28, sy);
      ctx.lineTo(sx + i * 190 - 220, gY + 20);
      ctx.lineTo(sx + i * 190 - 110, gY + 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (weather === 'sunny' || weather === 'snowstorm') {
    const glow = ctx.createRadialGradient(sx, sy, sr * 0.4, sx, sy, sr * 3.1);
    glow.addColorStop(0, stage.sunGlow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 3.1, 0, Math.PI * 2);
    ctx.fill();
  }

  if (weather === 'sunny' || weather === 'snowstorm') {
    ctx.save();
    ctx.fillStyle = weather === 'sunny' ? '#FFF1B2' : stage.sunColor;
    ctx.globalAlpha = weather === 'sunny' ? 0.92 : 0.45;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Heavy rolling storm/overcast clouds for cloudy & rainstorm
  if (weather === 'cloudy' || weather === 'rainstorm') {
    ctx.save();
    const isStorm = weather === 'rainstorm';
    for (let c = 0; c < 9; c++) {
      const cx = ((c * 190 + time * (isStorm ? 28 : 14)) % (W + 300)) - 150;
      const cy = 58 + (c % 3) * 34;
      const cw = 150 + (c % 4) * 36;
      const ch = 46 + (c % 3) * 14;
      ctx.fillStyle = isStorm ? 'rgba(18, 28, 38, 0.72)' : 'rgba(58, 66, 76, 0.56)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Jagged lightning bolt during rainstorm flash!
    const lAlpha = sceneCtx && sceneCtx.lightningAlpha ? sceneCtx.lightningAlpha : 0;
    if (isStorm && lAlpha > 0.12) {
      ctx.strokeStyle = `rgba(220, 246, 255, ${Math.min(1, lAlpha * 1.4)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      const lx = 340 + ((Math.floor(time * 7) * 211) % 600);
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx - 26, 110);
      ctx.lineTo(lx + 18, 200);
      ctx.lineTo(lx - 32, 340);
      ctx.stroke();
    }
    ctx.restore();
  }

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

  // Battleground stone/earth deck with soft continuous depth gradient (向下无缝延展至 H+420)
  const ground = ctx.createLinearGradient(0, gY - 8, 0, H + 320);
  ground.addColorStop(0, stage.groundTop);
  ground.addColorStop(0.45, stage.groundBottom);
  ground.addColorStop(1, '#261E19');
  ctx.fillStyle = ground;
  ctx.fillRect(0, gY, W, H - gY + 420);

  // Soft horizon atmospheric blend (replaces hard 4px line so landmarks & ground fuse naturally)
  const hBlend = ctx.createLinearGradient(0, gY - 22, 0, gY + 28);
  hBlend.addColorStop(0, 'rgba(20, 14, 10, 0)');
  hBlend.addColorStop(0.45, 'rgba(20, 14, 10, 0.22)');
  hBlend.addColorStop(0.60, 'rgba(255, 240, 210, 0.08)');
  hBlend.addColorStop(1, 'rgba(20, 14, 10, 0)');
  ctx.fillStyle = hBlend;
  ctx.fillRect(0, gY - 22, W, 50);

  // Subtle perspective flagstone / earth cracks
  ctx.save();
  ctx.strokeStyle = 'rgba(30, 22, 16, 0.14)';
  ctx.lineWidth = 1.6;
  for (let i = -3; i <= 15; i++) {
    const topX = i * 96 + 20;
    const botX = 640 + (topX - 640) * 1.95;
    ctx.beginPath();
    ctx.moveTo(topX, gY + 4);
    ctx.lineTo(botX, H + 420);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 248, 228, 0.07)';
  ctx.lineWidth = 1.4;
  for (let y = gY + 38; y < H + 420; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();

  // Center ink seal floor marker (duel line)
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = stage.accentInk;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(640, gY + 24, 155, 20, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(640, gY + 4);
  ctx.lineTo(640, gY + 44);
  ctx.stroke();
  ctx.restore();

  // Rain puddles ripple & splash on ground for rainy weather
  if (weather === 'rainstorm') {
    ctx.save();
    ctx.strokeStyle = 'rgba(210, 240, 255, 0.45)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 12; i++) {
      const rp = (time * 2.4 + i * 0.27) % 1;
      const rx = 100 + i * 98;
      const ry = gY + 12 + (i % 4) * 16;
      ctx.globalAlpha = (1 - rp) * 0.75;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 10 + rp * 38, 2.5 + rp * 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (weather === 'snowstorm') {
    // Frost ground sheen (向下延展至 H + 420，消除宽视野底部横线)
    ctx.save();
    ctx.fillStyle = 'rgba(225, 242, 255, 0.16)';
    ctx.fillRect(0, gY, W, H - gY + 420);
    ctx.restore();
  }

  // Seasonal & Weather ambient particles
  for (const a of ambient) {
    ctx.save();
    ctx.globalAlpha = a.alpha;
    if (weather === 'rainstorm') {
      ctx.strokeStyle = a.size > 3.2 ? 'rgba(220, 245, 255, 0.88)' : 'rgba(176, 224, 248, 0.65)';
      ctx.lineWidth = a.size > 3.2 ? 2.4 : 1.5;
      const len = 24 + a.size * 5.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x - len * 0.42, a.y + len);
      ctx.stroke();
    } else if (weather === 'snowstorm') {
      const r = a.size * 1.45;
      ctx.fillStyle = '#F2FAFF';
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (r > 3.5) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.arc(a.x, a.y, r * 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (stage.particleType === 'leaf' || stage.particleType === 'petal') {
      ctx.translate(a.x, a.y);
      ctx.rotate(time * 2.4 + a.phase);
      ctx.fillStyle = stage.particleType === 'leaf'
        ? (a.phase > 3.1 ? '#D85A2A' : '#E5A838')
        : stage.particleColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, a.size * 2.1, a.size * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (stage.particleType === 'lantern') {
      const lg = ctx.createRadialGradient(a.x, a.y, 1, a.x, a.y, a.size * 4.5);
      lg.addColorStop(0, 'rgba(255, 232, 146, 0.92)');
      lg.addColorStop(1, 'rgba(255, 146, 48, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size * 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFE89E';
      ctx.fillRect(a.x - a.size * 0.7, a.y - a.size, a.size * 1.4, a.size * 1.8);
    } else {
      ctx.fillStyle = weather === 'sunny' ? 'rgba(255, 232, 152, 0.78)' : stage.particleColor;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Lightning flash overlay for rainstorm
  if (weather === 'rainstorm' && sceneCtx && sceneCtx.lightningAlpha > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(220, 244, 255, ${sceneCtx.lightningAlpha * 0.45})`;
    ctx.fillRect(0, -420, W, H + 840);
    ctx.restore();
  }

  // Subtle Xuan paper overlay
  const pat = ctx.createPattern(ensurePaperTexture(), 'repeat');
  if (pat) {
    ctx.save();
    ctx.fillStyle = pat;
    ctx.fillRect(0, -420, W, H + 840);
    ctx.restore();
  }

  // Atmospheric vignette
  const vig = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.28, W * 0.5, H * 0.5, W * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(18, 13, 10, 0.36)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, -420, W, H + 840);
}

function drawMountainRange(ctx, W, gY, color, alpha, baseH, amp, seed) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(0, gY);
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * W;
    const t = i * 0.35 + seed;
    const h = baseH + Math.sin(t) * amp * 0.62 + Math.sin(t * 2.1 + seed) * amp * 0.32 + Math.cos(t * 0.5) * amp * 0.2;
    ctx.lineTo(x, gY - Math.max(24, h));
  }
  ctx.lineTo(W, gY);
  ctx.closePath();
  ctx.fill();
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
    const ex = isEntrance ? 1.0 : (excite[sideIdx] || 0.2);
    const dir = isLeft ? 1 : -1;
    const baseX = isLeft ? 95 : 1185;
    const accent = isLeft ? '#D4A544' : '#C9443C';
    const bounceSpd = 5 + ex * 9;

    ctx.save();
    // Helper: 真实古风兵士 / 百姓群像（头颈肩、交领长衫/束腰铠甲、分立双腿、曲肘动态）
    const drawAncientCrowdPerson = (px, py, facingDir, isSoldier, robeCol, hop, wave, idx) => {
      ctx.save();
      ctx.translate(px, py - hop);
      // Ground shadow
      ctx.fillStyle = 'rgba(12, 8, 6, 0.36)';
      ctx.beginPath();
      ctx.ellipse(0, hop + 1, 10, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs & boots (natural stance, not a rectangle)
      ctx.strokeStyle = '#1E1612';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-3.5, -16); ctx.lineTo(-5.5, -2);
      ctx.moveTo(3.5, -16); ctx.lineTo(5.2, -2);
      ctx.stroke();

      // Tunic / Robe / Armor torso with real shoulder slope & waist taper
      const inkC = '#16100C';
      ctx.fillStyle = robeCol;
      ctx.strokeStyle = inkC;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-9.5, -12);
      ctx.quadraticCurveTo(-7.5, -24, -8.5, -37);
      ctx.quadraticCurveTo(0, -41, 8.5, -37);
      ctx.quadraticCurveTo(7.5, -24, 9.5, -12);
      ctx.quadraticCurveTo(0, -10, -9.5, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Waist sash & lapel detail
      ctx.fillStyle = isSoldier ? '#9E7B3C' : '#3C2E24';
      ctx.fillRect(-7.5, -23, 15, 3.2);
      ctx.strokeStyle = isSoldier ? 'rgba(229, 190, 110, 0.55)' : 'rgba(240, 224, 192, 0.38)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-4, -38); ctx.lineTo(3, -24);
      ctx.stroke();

      // Neck & Head with hair bun / iron helmet
      ctx.fillStyle = '#D9AE87';
      ctx.fillRect(-2.4, -43, 4.8, 4.5);
      ctx.beginPath();
      ctx.ellipse(0, -48.5, 5.6, 6.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = inkC;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Subtle brow & eye facing arena
      ctx.fillStyle = '#241812';
      ctx.fillRect(facingDir * 1.4, -49.6, 2.2, 1.3);

      if (isSoldier) {
        // Ancient iron helmet with side cheek-flaps & red tuft
        ctx.fillStyle = '#4B555E';
        ctx.beginPath();
        ctx.arc(0, -50.5, 6.4, Math.PI * 0.95, Math.PI * 0.05);
        ctx.lineTo(6.5, -46);
        ctx.lineTo(4.2, -46);
        ctx.lineTo(4.0, -50);
        ctx.lineTo(-4.0, -50);
        ctx.lineTo(-4.2, -46);
        ctx.lineTo(-6.5, -46);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#C9382C';
        ctx.beginPath();
        ctx.arc(0, -57.5, 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Bent armored arm raising tasseled spear
        const spTopX = facingDir * (10 + wave * 0.28);
        const spTopY = -78 - ex * 8;
        ctx.strokeStyle = '#4A321E';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(facingDir * 5, -10);
        ctx.lineTo(spTopX, spTopY);
        ctx.stroke();
        // Spearhead & red tassel
        ctx.fillStyle = '#DCE6EE';
        ctx.beginPath();
        ctx.moveTo(spTopX, spTopY - 8);
        ctx.lineTo(spTopX - 2.6, spTopY + 1);
        ctx.lineTo(spTopX + 2.6, spTopY + 1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#D93B2B';
        ctx.beginPath();
        ctx.ellipse(spTopX - facingDir * 1.5, spTopY + 3, 2.4, 4.2, 0.3, 0, Math.PI * 2);
        ctx.fill();

        // Curved forearm holding shaft
        ctx.strokeStyle = robeCol;
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(facingDir * 7, -35);
        ctx.quadraticCurveTo(facingDir * 11, -30, facingDir * 7.5, -36 - ex * 4);
        ctx.stroke();
      } else {
        // Citizen topknot / cloth headband + wide sleeve cheering
        ctx.fillStyle = '#1E1612';
        ctx.beginPath();
        ctx.arc(0, -51.5, 5.8, Math.PI * 1.05, Math.PI * -0.05);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-facingDir * 1.2, -57.5, 2.6, 0, Math.PI * 2);
        ctx.fill();
        if (idx % 2 === 1) {
          ctx.strokeStyle = '#C8B48E';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(-5.5, -52); ctx.lineTo(5.5, -52);
          ctx.stroke();
        }
        // Flowing cheering sleeve & raised fist
        const handX = facingDir * (13 + wave * 0.25);
        const handY = -52 + wave * 0.32;
        ctx.strokeStyle = robeCol;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(facingDir * 6.5, -35);
        ctx.quadraticCurveTo(facingDir * 12, -37, handX, handY);
        ctx.stroke();
        ctx.fillStyle = '#D9AE87';
        ctx.beginPath();
        ctx.arc(handX, handY, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    // 1. Lord's Imperial Canopy & Dignified Commander (主公华盖仪仗)
    const lordX = baseX - dir * 48;
    ctx.strokeStyle = '#3A281A';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(lordX, gY - 4);
    ctx.lineTo(lordX, gY - 124);
    ctx.stroke();
    // Ornate layered canopy dome with golden tassels
    ctx.fillStyle = isLeft ? '#9E2622' : '#264468';
    ctx.strokeStyle = '#E5BE6E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lordX, gY - 114, 36, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#E5BE6E';
    ctx.lineWidth = 1.4;
    for (let ti = -28; ti <= 28; ti += 14) {
      ctx.beginPath();
      ctx.moveTo(lordX + ti, gY - 114);
      ctx.lineTo(lordX + ti + Math.sin(time * 3 + ti) * 2, gY - 105);
      ctx.stroke();
    }

    // Dignified Lord in flowing imperial robe & crown
    const lBob = Math.abs(Math.sin(time * bounceSpd * 0.55)) * (1.5 + ex * 3);
    ctx.save();
    ctx.translate(lordX, gY - lBob);
    ctx.fillStyle = 'rgba(12, 8, 6, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, lBob + 1, 13, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wide imperial robe
    ctx.fillStyle = isLeft ? '#241812' : '#182230';
    ctx.strokeStyle = '#E5BE6E';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-13, -4);
    ctx.quadraticCurveTo(-11, -28, -9, -48);
    ctx.quadraticCurveTo(0, -53, 9, -48);
    ctx.quadraticCurveTo(11, -28, 13, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold jade belt & lapel
    ctx.strokeStyle = '#E5BE6E';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-6, -49); ctx.lineTo(4, -30);
    ctx.moveTo(-10, -28); ctx.lineTo(10, -28);
    ctx.stroke();
    // Head & imperial crown
    ctx.fillStyle = '#E0B892';
    ctx.beginPath();
    ctx.ellipse(0, -59, 6.4, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E5BE6E';
    ctx.beginPath();
    ctx.moveTo(-8, -66); ctx.lineTo(8, -66); ctx.lineTo(5, -73); ctx.lineTo(-5, -73);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 2. Cheering Soldiers & Citizens (兵士与百姓助威列阵)
    const crowdOffsets = [-22, 8, 36, 66, 94];
    crowdOffsets.forEach((off, ci) => {
      const cx = baseX + dir * off;
      const isSoldier = ci % 2 === 0;
      const hop = Math.abs(Math.sin(time * bounceSpd + ci * 1.15)) * (1.8 + ex * 7.5);
      const armWave = Math.sin(time * (bounceSpd + 3) + ci * 0.9) * (6 + ex * 10);
      const robeCol = isSoldier ? (isLeft ? '#384A42' : '#4C302D') : (ci === 1 ? '#6E5A44' : '#4A5766');
      drawAncientCrowdPerson(cx, gY, dir, isSoldier, robeCol, hop, armWave, ci);
    });

    // 3. Guest Historical General Spectating (精致古风客串观战历史名将 + 同朝援阵高亮!)
    const guest = guests[sideIdx];
    const assist = sceneCtx.spectatorAssists && sceneCtx.spectatorAssists[sideIdx];
    if (guest) {
      const gx = baseX + dir * 130;
      const gHop = Math.abs(Math.sin(time * (3.6 + ex * 5.2) + sideIdx)) * (1.6 + ex * 5);
      const gPal = guest.palette;
      const inkG = gPal.ink || '#16100C';
      const capeWave = Math.sin(time * 3.8 + sideIdx) * 6;
      const armCheer = Math.sin(time * (5 + ex * 6) + sideIdx) * (0.18 + ex * 0.22);

      // Same-dynasty assist aura ring!
      if (assist) {
        const pulse = 0.72 + Math.sin(time * 5 + sideIdx) * 0.22;
        const auraGrad = ctx.createRadialGradient(gx, gY - 24, 4, gx, gY - 24, 48);
        auraGrad.addColorStop(0, isLeft ? `rgba(255, 224, 108, ${0.42 * pulse})` : `rgba(255, 130, 96, ${0.42 * pulse})`);
        auraGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.ellipse(gx, gY - 2, 34, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(gx, gY - gHop);
      // Ground shadow
      ctx.fillStyle = 'rgba(10, 7, 5, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, gHop + 1, 16, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Flowing heroic cape behind back
      ctx.fillStyle = gPal.secondary || gPal.primary;
      ctx.strokeStyle = inkG;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-dir * 8, -48);
      ctx.quadraticCurveTo(-dir * (22 + capeWave * 0.5), -26, -dir * (18 + capeWave), -6);
      ctx.quadraticCurveTo(-dir * 4, -9, dir * 8, -8);
      ctx.lineTo(dir * 8, -48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Armored legs & war boots
      ctx.strokeStyle = '#1E1612';
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-5, -20); ctx.lineTo(-7.5, -2);
      ctx.moveTo(5, -20); ctx.lineTo(7.5, -2);
      ctx.stroke();

      // Sculpted armor torso & layered war skirt (tassets)
      const armorG = ctx.createLinearGradient(-12, -50, 12, -14);
      armorG.addColorStop(0, gPal.primary);
      armorG.addColorStop(1, '#1B130E');
      ctx.fillStyle = armorG;
      ctx.strokeStyle = assist ? (isLeft ? '#FFE47A' : '#FF9A7E') : (gPal.accent || '#E5BE6E');
      ctx.lineWidth = assist ? 1.8 : 1.3;
      ctx.beginPath();
      ctx.moveTo(-12.5, -14);
      ctx.quadraticCurveTo(-10, -30, -12, -48);
      ctx.quadraticCurveTo(0, -53, 12, -48);
      ctx.quadraticCurveTo(10, -30, 12.5, -14);
      ctx.quadraticCurveTo(0, -11, -12.5, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Shoulder pauldrons & waist belt
      ctx.fillStyle = gPal.accent || '#E5BE6E';
      ctx.beginPath();
      ctx.ellipse(-11.5, -45, 5.2, 4.0, -0.35, 0, Math.PI * 2);
      ctx.ellipse(11.5, -45, 5.2, 4.0, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#241812';
      ctx.fillRect(-10.5, -29, 21, 4.2);
      ctx.fillStyle = gPal.accent || '#FFE084';
      ctx.fillRect(-3, -30, 6, 6);

      // Iconic weapon held in rear/front hand (polearm / blade silhouette)
      ctx.save();
      ctx.translate(dir * 11, -36);
      ctx.rotate(dir * (-0.28 + armCheer * 0.5));
      ctx.strokeStyle = '#523620';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 26);
      ctx.lineTo(0, -36);
      ctx.stroke();
      ctx.fillStyle = gPal.glow || '#E8F2F8';
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(dir * 5.5, -34);
      ctx.lineTo(0, -30);
      ctx.lineTo(-dir * 3.5, -36);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Natural bent arms cheering / holding weapon
      ctx.strokeStyle = gPal.primary;
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(dir * 10, -44);
      ctx.quadraticCurveTo(dir * 16, -38, dir * 12, -34 + Math.sin(time * 6) * 2);
      ctx.moveTo(-dir * 10, -44);
      ctx.quadraticCurveTo(-dir * 15, -34, -dir * 9, -28);
      ctx.stroke();
      ctx.fillStyle = gPal.skin || '#DFB792';
      ctx.beginPath();
      ctx.arc(dir * 12, -34 + Math.sin(time * 6) * 2, 2.8, 0, Math.PI * 2);
      ctx.arc(-dir * 9, -28, 2.6, 0, Math.PI * 2);
      ctx.fill();

      // Sculpted Head, Helmet/Plume & Distinctive Facial Features
      ctx.fillStyle = gPal.skin || '#DFB792';
      ctx.strokeStyle = inkG;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, -58, 7.2, 8.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eyes & brow
      ctx.fillStyle = '#1E1410';
      ctx.fillRect(dir * 1.5, -59.5, 2.8, 1.5);
      // Long beard for Guan Yu / Qin Qiong
      if (guest.id === 'guanyu' || guest.id === 'qinqiong') {
        ctx.fillStyle = '#1A1412';
        ctx.beginPath();
        ctx.moveTo(-3.5, -52);
        ctx.quadraticCurveTo(dir * 2, -38, dir * 1, guest.id === 'guanyu' ? -34 : -44);
        ctx.quadraticCurveTo(-3, -42, -4.5, -52);
        ctx.closePath();
        ctx.fill();
      }
      // Helmet crest + flowing plume
      ctx.fillStyle = gPal.primary;
      ctx.strokeStyle = gPal.accent || '#E5BE6E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -61, 8.2, Math.PI * 0.96, Math.PI * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = gPal.plume || gPal.glow || '#FF6644';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -69);
      ctx.quadraticCurveTo(-dir * 10, -76 + capeWave * 0.3, -dir * 16, -65 + capeWave * 0.5);
      ctx.stroke();
      ctx.restore();

      // Name plaque above guest general
      ctx.fillStyle = assist ? 'rgba(42, 24, 10, 0.90)' : 'rgba(20, 14, 10, 0.78)';
      ctx.strokeStyle = assist ? '#FFE47A' : (gPal.accent || '#E5BE6E');
      ctx.lineWidth = assist ? 1.8 : 1.2;
      const pw = assist ? 88 : 64;
      ctx.beginPath();
      ctx.roundRect(gx - pw * 0.5, gY - 96 - gHop, pw, 18, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = assist ? '#FFE88A' : '#FFF2C8';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(assist ? `★同朝援·${guest.name}` : `观战·${guest.name}`, gx, gY - 87 - gHop);

      // Cheer speech bubble during entrance or high excitement!
      if (isEntrance || ex > 0.68 || assist) {
        const cheers = assist
          ? ['同朝援阵！', '攻+8% 血+6%', '与君共破敌！']
          : (isLeft ? ['将军威武！', '破阵杀敌！', '好一招！'] : ['稳住阵脚！', '必胜！', '绝世神威！']);
        const cheerTxt = cheers[Math.floor(time * 0.9 + sideIdx) % cheers.length];
        ctx.fillStyle = assist ? 'rgba(255, 244, 198, 0.96)' : 'rgba(255, 246, 218, 0.92)';
        ctx.strokeStyle = assist ? '#E5A824' : accent;
        ctx.lineWidth = 1.4;
        const bw = assist ? 86 : 76;
        ctx.beginPath();
        ctx.roundRect(gx - bw * 0.5, gY - 124 - gHop, bw, 22, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2B1810';
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        ctx.fillText(cheerTxt, gx, gY - 113 - gHop);
      }
    }
    ctx.restore();
  };

  drawSide(0);
  drawSide(1);
}

// Cinematic Act 1 Stage Establishing Close-Up Shot (历史厚重感场景特写镜头)
export function drawStageEstablishingShot(ctx, stage, time, progress, matchSub = '') {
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
    ctx.font = '900 30px "STKaiti", "KaiTi", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('虎 牢 关', cx, 305);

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
    ctx.font = '900 72px "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center';
    ctx.fillText('楚', fx + 78, 232);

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
  ctx.fillText(stage.eraTitle || stage.subtitle, w * 0.5, 460);

  // Monumental gold calligraphy stage name
  const spacedName = stage.name.split('').join(' ');
  ctx.font = '900 72px "STKaiti", "KaiTi", "Songti SC", serif';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#FFF0C2';
  ctx.fillText(spacedName, w * 0.5, 522);
  ctx.shadowBlur = 0;

  // Crimson ancient stamp seal beside the stage name
  const sealX = w * 0.5 + 210;
  const sealY = 492;
  ctx.fillStyle = '#B5261E';
  ctx.strokeStyle = '#FFD88A';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(sealX, sealY, 44, 44, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFF4DA';
  ctx.font = '900 26px "STKaiti", "KaiTi", serif';
  ctx.fillText(stage.sealChar || '战', sealX + 22, sealY + 23);

  // Historical epic inscription line
  ctx.fillStyle = '#F2E5C9';
  ctx.font = '600 24px "STKaiti", "KaiTi", "Songti SC", serif';
  ctx.fillText(`—— ${stage.epicInscription || stage.subtitle} ——`, w * 0.5, 582);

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
    ctx.font = '900 24px "STKaiti", serif';
    ctx.textAlign = 'center';
    ctx.fillText('岳', cx + 34, gY - 194);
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
    ctx.font = '900 42px "STKaiti", serif';
    ctx.textAlign = 'center';
    ctx.fillText('封', cx, 238);
    ctx.fillText('狼', cx, 292);
    ctx.fillText('居', cx, 346);
    ctx.fillText('胥', cx, 400);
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
    ctx.font = '900 72px "STKaiti", serif';
    ctx.textAlign = 'center';
    ctx.fillText('岳', cx + 86, 208);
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
    ctx.font = '900 30px "STKaiti", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('玄 武 门', cx, 293);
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




