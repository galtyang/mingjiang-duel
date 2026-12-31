// High-detail 2D arcade fighter anatomy, dynamic facial acting, 2nd-order spring cloth/hair physics,
// world-space two-anchor blade ribbon trails, and grounded foot-plant dust VFX.
// Crafted from open-source 2D animation & VFX skills:
// - illodev/drawn-by-code (gravity-aligned hanging cloth, neck/collar patch, 4x detail bar)
// - riponcm/CharAI (parallel face/mood/gaze acting channels, far-side darker depth twin)
// - wheresryan22/anatomy (4-tone volumetric cel shading, multi-part articulated armor assemblies)
// - francosae/maneki-vfx (two-point base-to-tip weapon ribbon trail, hot core -> cool edge + sparks)
// - gamedev-skills/game-feel (visual-only landing/push-off damping, tiered hit recoil & foot dust puffs)

function _clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function _parseRGB(hex) {
  if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return null;
  const h = hex.length === 4
    ? `${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
    : hex.slice(1, 7);
  if (h.length !== 6) return null;
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixColorHex(hexA, hexB, t) {
  const a = _parseRGB(hexA);
  const b = _parseRGB(hexB);
  if (!a || !b) return hexA || hexB || '#261C15';
  const k = _clamp(t, 0, 1);
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

// Per-general weapon blade anchor span in local drawWeapon space (after gripOffset translate)
const WEAPON_BLADE_SPANS = {
  xiangyu:     { base: 64, tip: 162, width: 1.15 },
  guanyu:      { base: 56, tip: 156, width: 1.18 },
  yuefei:      { base: 72, tip: 164, width: 0.95 },
  mulan:       { base: 8,  tip: 92,  width: 0.92 },
  lvbu:        { base: 66, tip: 166, width: 1.18 },
  huoqubing:   { base: 68, tip: 158, width: 0.96 },
  baiqi:       { base: 10, tip: 108, width: 1.05 },
  muguiying:   { base: 62, tip: 154, width: 0.96 },
  qinqiong:    { base: 8,  tip: 92,  width: 0.96 },
  xinqiji:     { base: 6,  tip: 104, width: 0.95 },
  hanxin:      { base: 6,  tip: 104, width: 0.92 },
  qijiguang:   { base: 10, tip: 108, width: 1.02 },
  licunxiao:   { base: 44, tip: 138, width: 1.08 },
  changyuchun: { base: 58, tip: 154, width: 1.12 },
  yangzaixing: { base: 70, tip: 162, width: 0.96 },
  liguang:     { base: 12, tip: 102, width: 0.90 },
  xuerengui:   { base: 64, tip: 158, width: 1.04 },
  zhaokuangyin:{ base: 36, tip: 138, width: 1.02 },
};

function getWeaponBladeSpan(id) {
  return WEAPON_BLADE_SPANS[id] || { base: 16, tip: 112, width: 1.0 };
}

// ============================================================================
// 1. 2nd-Order Damped Spring Secondary Physics & Ground Foot-Plant Dust System
// ============================================================================
function stepVisualSecondaryPhysics(f, time, poseInfo) {
  const safeT = Number.isFinite(time) ? time : 0;
  const facing = f.facing || 1;
  const vxLocal = (f.vx || 0) * facing; // >0 moving forward, <0 retreating/knocked back
  const vy = f.vy || 0;
  const torsoLean = poseInfo.torsoLean || 0;
  const strideSpan = Math.abs((poseInfo.frontFootX || 14) - (poseInfo.backFootX || -14));

  // Analytical instantaneous impulse so even single-frame stills show authentic aerodynamic flow!
  let actionRush = 0;
  let actionLift = 0;
  const st = f.state || 'idle';
  const dur = Math.max(0.18, f.stateDur || (f.currentMove ? (f.currentMove.startup + f.currentMove.active + (f.currentMove.recovery || 0.1)) : 0.3));
  const p = _clamp((f.stateTime || 0) / dur, 0, 1);

  if (st === 'dash') {
    actionRush = f.isBackstep ? -22 : 28;
    actionLift = -7;
  } else if (st === 'attack' || st === 'heavy' || st === 'counter' || st === 'backstab') {
    if (p < 0.25) {
      actionRush = -10 * (p / 0.25); // windup pulls back -> cape/plume trails slightly forward
    } else if (p < 0.58) {
      const sp = (p - 0.25) / 0.33;
      actionRush = 26 * Math.sin(sp * Math.PI * 0.75); // explosive strike -> cape/plume streams backward!
      actionLift = -10 * Math.sin(sp * Math.PI);
    } else {
      const fp = (p - 0.58) / 0.42;
      actionRush = -12 * Math.sin(fp * Math.PI); // sudden stop -> follow-through whip forward!
      actionLift = 4 * Math.sin(fp * Math.PI);
    }
  } else if (st === 'skill1' || st === 'skill2' || st === 'ult') {
    actionRush = 22 * Math.sin(p * Math.PI * 1.4);
    actionLift = -9 * Math.abs(Math.sin(p * Math.PI));
  } else if (st === 'hit' || st === 'knockdown') {
    actionRush = -20;
    actionLift = -8;
  } else if (st === 'walk') {
    actionRush = vxLocal >= 0 ? 12 : -10;
    actionLift = -3 * Math.abs(Math.sin(f.animPhase * 1.08));
  }

  const targetLag = _clamp(-vxLocal * 0.085 - actionRush + Math.sin(safeT * 3.4 + (f.slot || 0)) * 3.2, -38, 34);
  const targetLift = _clamp(-vy * 0.045 + actionLift + Math.cos(safeT * 4.2) * 2.2, -24, 18);

  if (!f._clothPhys) {
    f._clothPhys = {
      ready: false,
      lastTime: safeT,
      lastOnGround: true,
      lastState: st,
      cape1: targetLag, vCape1: 0,
      cape2: targetLag * 1.25, vCape2: 0,
      lift: targetLift, vLift: 0,
      plume: targetLag * 0.9, vPlume: 0,
      beard: targetLag * 0.45, vBeard: 0,
      landingSink: 0, vSink: 0,
    };
  }
  const cp = f._clothPhys;
  const dt = cp.ready ? (safeT - cp.lastTime) : 0;
  const onGround = (f.y || 0) >= (poseInfo.groundY || 500) - 2;

  if (!f._dustPuffs) f._dustPuffs = [];

  const spawnDust = (wx, dirX, scale, count = 3) => {
    if (f._dustPuffs.length > 26) return;
    for (let i = 0; i < count; i++) {
      const sp = (0.55 + i * 0.34) * scale;
      f._dustPuffs.push({
        x: wx + (i - 1) * 4 * dirX,
        y: 0,
        vx: dirX * (26 + i * 22) * scale,
        vy: -(8 + i * 6) * scale,
        r: (5.5 + i * 2.8) * sp,
        life: 0.28 + i * 0.05,
        maxLife: 0.28 + i * 0.05,
      });
    }
  };

  if (!cp.ready || dt <= 0 || dt > 0.14) {
    cp.ready = true;
    cp.lastTime = safeT;
    cp.lastOnGround = onGround;
    cp.lastState = st;
    cp.cape1 = targetLag;
    cp.cape2 = targetLag * 1.28;
    cp.lift = targetLift;
    cp.plume = targetLag * 0.95;
    cp.beard = targetLag * 0.42;
    cp.vCape1 = 0; cp.vCape2 = 0; cp.vLift = 0; cp.vPlume = 0; cp.vBeard = 0;
    cp.landingSink = 0; cp.vSink = 0;
  } else {
    cp.lastTime = safeT;
    const sdt = Math.min(0.05, dt);

    // Damped landing compression & dust puff when touching down from air
    if (onGround && !cp.lastOnGround) {
      cp.vSink += 58;
      spawnDust(f.x - facing * 10, -1, 1.0, 3);
      spawnDust(f.x + facing * 10, 1, 1.0, 3);
    }
    // Explosive rear-foot push-off dust on heavy/punch/thrust/dash launch
    if (st !== cp.lastState) {
      if (st === 'dash' || st === 'heavy' || st === 'backstab' || st === 'ult') {
        spawnDust(f.x - facing * 18, -facing, 1.18, 4);
      } else if (st === 'attack') {
        const arc = (f.currentMove && f.currentMove.arc) || 'mid';
        if (arc === 'fist' || arc === 'uppercut' || arc === 'thrust' || arc === 'slam' || arc === 'frontKick') {
          spawnDust(f.x - facing * 16, -facing, 0.95, 3);
        }
      } else if (st === 'hit') {
        spawnDust(f.x + facing * 14, facing, 0.9, 3);
      }
      cp.lastState = st;
    }
    // Continuous boot-plowing dust when skidding backward during heavy hitstun
    if (st === 'hit' && onGround && Math.abs(f.vx || 0) > 75 && Math.random() < sdt * 24) {
      spawnDust(f.x + facing * 14, Math.sign(f.vx || facing), 0.72, 2);
    }
    cp.lastOnGround = onGround;

    // 2nd-order Hooke spring + velocity damping chain (cape root -> cape tail whip!)
    const stepSpring = (pos, vel, target, k, damp) => {
      const acc = (target - pos) * k - vel * damp;
      const nv = vel + acc * sdt;
      const np = pos + nv * sdt;
      return [np, nv];
    };

    [cp.cape1, cp.vCape1] = stepSpring(cp.cape1, cp.vCape1, targetLag, 145, 13.5);
    // Tail node follows node 1 with whip amplification & slight phase lag
    [cp.cape2, cp.vCape2] = stepSpring(cp.cape2, cp.vCape2, cp.cape1 * 1.32 + Math.sin(safeT * 6.5) * 3.5, 110, 10.5);
    [cp.lift, cp.vLift]   = stepSpring(cp.lift, cp.vLift, targetLift, 120, 12.0);
    [cp.plume, cp.vPlume] = stepSpring(cp.plume, cp.vPlume, targetLag * 1.05, 175, 11.5);
    [cp.beard, cp.vBeard] = stepSpring(cp.beard, cp.vBeard, targetLag * 0.45 - torsoLean * 12, 160, 14.0);
    [cp.landingSink, cp.vSink] = stepSpring(cp.landingSink, cp.vSink, 0, 220, 18.0);
    cp.landingSink = _clamp(cp.landingSink, -3, 11);

    for (let i = f._dustPuffs.length - 1; i >= 0; i--) {
      const d = f._dustPuffs[i];
      d.life -= sdt;
      if (d.life <= 0) {
        f._dustPuffs.splice(i, 1);
      } else {
        d.x += d.vx * sdt;
        d.y += d.vy * sdt;
        d.vx *= Math.pow(0.12, sdt);
        d.r += 14 * sdt;
      }
    }
  }

  // Tiered hit recoil classification: 'gut' (body/heavy fold) vs 'high' (chin snap back)
  let hitRecoilMode = 'none';
  if (st === 'hit') {
    const heavyHit = Math.abs(f.vx || 0) > 130 || (f.stateDur || 0) >= 0.28 || ((f.slot + Math.round((f.hp || 0))) % 2 === 0);
    hitRecoilMode = heavyHit ? 'gut' : 'high';
  }

  return {
    capeLag1: cp.cape1,
    capeLag2: cp.cape2,
    capeLift: cp.lift,
    plumeLag: cp.plume,
    beardLag: cp.beard,
    // Gravity counter-rotation so battle skirts & beards hang vertically toward ground instead of sticking out rigidly!
    skirtCompRot: -torsoLean * 0.76,
    skirtSpread: _clamp((strideSpan - 26) * 0.34, 0, 12),
    landingSink: cp.landingSink,
    hitRecoilMode,
    instantBurst: (st === 'attack' || st === 'heavy' || st === 'dash') && p >= 0.22 && p <= 0.62 ? Math.sin(((p - 0.22) / 0.40) * Math.PI) : 0,
  };
}

function drawGroundFootDust(ctx, f, groundY, time, phys) {
  const facing = f.facing || 1;
  ctx.save();
  // 1. Live simulated dust puffs
  if (f._dustPuffs && f._dustPuffs.length > 0) {
    for (const d of f._dustPuffs) {
      const a = _clamp(d.life / d.maxLife, 0, 1);
      const dg = ctx.createRadialGradient(d.x, groundY + d.y - 2, 1, d.x, groundY + d.y - 2, d.r);
      dg.addColorStop(0, `rgba(242, 224, 188, ${(a * 0.52).toFixed(3)})`);
      dg.addColorStop(0.55, `rgba(168, 142, 108, ${(a * 0.30).toFixed(3)})`);
      dg.addColorStop(1, 'rgba(90, 72, 54, 0)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.ellipse(d.x, groundY + d.y - 1, d.r * 1.35, d.r * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Deterministic crisp ground shock-dust wave on explosive push-off or hit skid (also visible in frame-exact contact sheets!)
  const onGround = (f.y || groundY) >= groundY - 3;
  if (onGround && phys && (phys.instantBurst > 0.25 || f.state === 'hit')) {
    const isHit = f.state === 'hit';
    const pwr = isHit ? 0.75 : phys.instantBurst;
    const footX = isHit ? (f.x + facing * 16) : (f.x - facing * 18);
    const dir = isHit ? facing : -facing;
    ctx.globalAlpha = pwr * 0.58;
    const wg = ctx.createLinearGradient(footX, groundY, footX + dir * 34, groundY - 14);
    wg.addColorStop(0, 'rgba(255, 240, 204, 0.85)');
    wg.addColorStop(0.6, 'rgba(196, 168, 124, 0.45)');
    wg.addColorStop(1, 'rgba(120, 98, 72, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(footX - dir * 4, groundY + 1);
    ctx.quadraticCurveTo(footX + dir * 18, groundY - 2, footX + dir * 32, groundY - 13);
    ctx.quadraticCurveTo(footX + dir * 16, groundY - 9, footX + dir * 8, groundY - 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ============================================================================
// 2. Multi-Node Spring Flowing Battle Capes, Silk Scarves & Twin Streamers
// ============================================================================
function drawDynamicBackCapeAndStreamers(ctx, id, pal, crouch, bobY, phys, time) {
  const safeT = Number.isFinite(time) ? time : 0;
  const lag1 = phys ? phys.capeLag1 : 0;
  const lag2 = phys ? phys.capeLag2 : 0;
  const lift = phys ? phys.capeLift : 0;
  const flutter1 = Math.sin(safeT * 5.6) * 4.5;
  const flutter2 = Math.cos(safeT * 6.4 - 0.9) * 6.5;

  const shY = -89 + crouch + bobY;
  ctx.save();

  // Twin silk ribbon / streamer heroes (Mulan, Mu Guiying, Yue Fei)
  if (id === 'mulan' || id === 'muguiying' || id === 'yuefei') {
    const mainCol = pal.trim || '#D6382E';
    const accCol = pal.accent || '#F0C45A';
    const midX = -38 + lag1 * 0.85;
    const midY = shY + 16 + lift * 0.55 + flutter1 * 0.5;
    const tipX = -74 + lag2 * 1.15 + flutter2;
    const tipY = shY + 36 + lift * 1.05 + flutter2 * 0.7;

    if (id === 'yuefei') {
      const sg = ctx.createLinearGradient(-4, shY, tipX, tipY);
      sg.addColorStop(0, mixColorHex(mainCol, '#140808', 0.35));
      sg.addColorStop(0.55, mainCol);
      sg.addColorStop(1, mixColorHex(mainCol, '#FFE6A8', 0.24));
      ctx.fillStyle = sg;
      ctx.strokeStyle = 'rgba(14, 8, 6, 0.82)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4, shY - 2);
      ctx.bezierCurveTo(-24 + lag1 * 0.4, shY + 2, midX, midY - 6, tipX, tipY);
      ctx.lineTo(tipX + 9, tipY + 11);
      ctx.bezierCurveTo(midX + 6, midY + 7, -20 + lag1 * 0.3, shY + 14, 1, shY + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Twin tapered martial silk streamers with gold border sheen
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(14, 8, 6, 0.75)';
      ctx.lineWidth = 6.8;
      ctx.beginPath();
      ctx.moveTo(-8, shY);
      ctx.bezierCurveTo(-26 + lag1 * 0.5, shY + 6, midX, midY, tipX, tipY);
      ctx.stroke();

      ctx.strokeStyle = mainCol;
      ctx.lineWidth = 4.8;
      ctx.stroke();

      ctx.strokeStyle = accCol;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-7, shY + 12);
      ctx.bezierCurveTo(-24 + lag1 * 0.45, shY + 22, midX + 10, midY + 18, tipX + 16, tipY + 20);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Generals without heavy full cloak (Zhao Kuangyin, Chang Yuchun, Yang Zaixing, Li Guang, Xue Rengui)
  // get a crisp imperial waist-sash / back-pennant ribbon so every hero shows living secondary motion!
  const fullCloakHeroes = ['xiangyu', 'licunxiao', 'guanyu', 'lvbu', 'huoqubing', 'baiqi', 'qinqiong', 'xinqiji', 'hanxin', 'qijiguang'];
  if (!fullCloakHeroes.includes(id)) {
    const sashCol = id === 'xuerengui' ? '#ECEFF6' : (pal.secondary || pal.trim || '#9E2A22');
    const midX = -26 + lag1 * 0.65;
    const tipX = -48 + lag2 * 0.95 + flutter2 * 0.6;
    const baseSashY = -55 + crouch + bobY * 0.5;
    ctx.fillStyle = sashCol;
    ctx.strokeStyle = 'rgba(14, 10, 8, 0.80)';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-10, baseSashY);
    ctx.quadraticCurveTo(midX, baseSashY + 10 + lift * 0.4, tipX, baseSashY + 26 + lift * 0.8);
    ctx.lineTo(tipX + 7, baseSashY + 33 + lift * 0.8);
    ctx.quadraticCurveTo(midX + 4, baseSashY + 18 + lift * 0.4, -8, baseSashY + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 3-Node Volumetric Billowing War Cloak (inner dark lining + lit outer drape + fold ridge + gold hem)
  const baseCol = (id === 'guanyu' || id === 'hanxin') ? pal.primary : (id === 'licunxiao' ? '#7D8998' : pal.secondary);
  const borderCol = (id === 'xiangyu' || id === 'guanyu' || id === 'baiqi') ? 'rgba(14, 10, 8, 0.88)' : (pal.accent || '#E2B85C');
  const span = (id === 'lvbu' || id === 'xiangyu' || id === 'qinqiong') ? 1.08 : 0.96;

  const c1x = (-34 + lag1 * 0.72) * span;
  const c1y = shY + 30 + lift * 0.45 + flutter1 * 0.4;
  const outerTipX = (-64 + lag2 * 1.12 + flutter2) * span;
  const outerTipY = -10 + lift * 1.05 + flutter2 * 0.45;
  const innerTipX = (-21 + lag2 * 0.52 + flutter1 * 0.5) * span;
  const innerTipY = -17 + lift * 0.65;

  // Inner dark shadow lining for 3D cloth thickness
  ctx.fillStyle = mixColorHex(baseCol, '#070508', 0.62);
  ctx.beginPath();
  ctx.moveTo(-12, shY + 2);
  ctx.bezierCurveTo(c1x + 8, c1y + 6, innerTipX - 12, innerTipY + 6, innerTipX + 4, innerTipY - 2);
  ctx.quadraticCurveTo(-14, shY + 36, 4, shY + 4);
  ctx.closePath();
  ctx.fill();

  // Main outer billowing fabric with 4-tone gradient
  const cg = ctx.createLinearGradient(-10, shY, outerTipX, outerTipY);
  cg.addColorStop(0, mixColorHex(baseCol, '#090608', 0.46));
  cg.addColorStop(0.45, baseCol);
  cg.addColorStop(0.85, mixColorHex(baseCol, '#FFF0D0', 0.14));
  cg.addColorStop(1, mixColorHex(baseCol, '#0B080A', 0.30));
  ctx.fillStyle = cg;
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.moveTo(-13, shY);
  ctx.bezierCurveTo((-28 + lag1 * 0.45) * span, shY + 14, c1x - 10, c1y, outerTipX, outerTipY);
  if (id === 'baiqi') {
    // Battle-tattered Qin war cloak hem
    ctx.lineTo((outerTipX + innerTipX) * 0.62, outerTipY - 11);
    ctx.lineTo((outerTipX + innerTipX) * 0.46, outerTipY + 1);
  }
  ctx.quadraticCurveTo((outerTipX + innerTipX) * 0.5, (outerTipY + innerTipY) * 0.5 - 5, innerTipX, innerTipY);
  ctx.quadraticCurveTo(-20 + lag1 * 0.25, shY + 36, 4, shY + 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dynamic cloth fold highlight & shadow crease curves
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-10, shY + 8);
  ctx.quadraticCurveTo(c1x * 0.72, c1y + 2, (outerTipX * 0.68 + innerTipX * 0.32), outerTipY - 3);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(8, 5, 6, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-6, shY + 12);
  ctx.quadraticCurveTo(c1x * 0.52, c1y + 8, (outerTipX * 0.36 + innerTipX * 0.64), innerTipY + 1);
  ctx.stroke();

  if (id === 'licunxiao') {
    // Tiger-stripe ink markings flowing with cloak curvature
    ctx.strokeStyle = '#18202B';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(c1x * 0.85, c1y - 2); ctx.lineTo(c1x * 0.52, c1y + 4);
    ctx.moveTo(outerTipX * 0.74, outerTipY - 16); ctx.lineTo(outerTipX * 0.50, outerTipY - 10);
    ctx.stroke();
  }
  ctx.restore();
}

// ============================================================================
// 3. Volumetric 3-Part Anatomical Torso (Gravity Tassets + Waist Core + Chest Cuirass)
// ============================================================================
function drawVolumetricThreePartTorso(ctx, f, pal, ink, poseInfo, phys, time, isGhost) {
  const id = f.id;
  const isHeavy = poseInfo.isHeavy;
  const isScholar = poseInfo.isScholar;
  const isAgile = poseInfo.isAgile;
  const sway = poseInfo.sway || 0;
  const skirtRot = phys ? phys.skirtCompRot : 0;
  const spread = phys ? phys.skirtSpread : 0;

  const chestW = isHeavy ? 25.0 : isAgile ? 17.8 : isScholar ? 19.6 : 20.8;
  const waistW = isHeavy ? 17.2 : isAgile ? 12.4 : 14.2;
  const skirtW = isScholar ? 21.5 : isHeavy ? 22.8 : 18.4;
  const skirtH = isScholar ? 34.5 : 27.0;
  const skirtBase = id === 'guanyu' ? pal.primary : pal.secondary;

  // --- PART A: Gravity-Aligned Articulated Pelvis Tassets & Center Apron (顺应世界重力自然下垂分叉！) ---
  ctx.save();
  ctx.translate(0, -4);
  ctx.rotate(skirtRot);

  if (isGhost) {
    ctx.fillStyle = skirtBase;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-skirtW, 0, skirtW * 2, skirtH, 4);
    ctx.fill();
    ctx.stroke();
  } else {
    // 1) Far-side rear tasset panel (darker depth twin)
    const farSkirtCol = mixColorHex(skirtBase, '#0A0810', 0.42);
    ctx.fillStyle = farSkirtCol;
    ctx.strokeStyle = 'rgba(12, 8, 6, 0.88)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-waistW * 0.92, -1);
    ctx.lineTo(2, -1);
    ctx.quadraticCurveTo(-2 - spread * 0.3, skirtH * 0.55, -4 - spread * 0.7 + sway * 0.14, skirtH - 1);
    ctx.quadraticCurveTo(-skirtW * 0.65, skirtH + 2, -skirtW - 4 - spread * 0.65 + sway * 0.24, skirtH - 2);
    ctx.quadraticCurveTo(-skirtW - 2 - spread * 0.3, skirtH * 0.45, -waistW * 0.92, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2) Near-side front tasset / battle-robe panel (4-tone cel-shaded)
    const nearG = ctx.createLinearGradient(-4, 0, skirtW + 6, skirtH);
    nearG.addColorStop(0, mixColorHex(skirtBase, '#120C0A', 0.28));
    nearG.addColorStop(0.48, skirtBase);
    nearG.addColorStop(0.86, mixColorHex(skirtBase, '#FFE6B0', 0.18));
    nearG.addColorStop(1, mixColorHex(skirtBase, '#0E0A08', 0.32));
    ctx.fillStyle = nearG;
    ctx.beginPath();
    ctx.moveTo(-2, -1);
    ctx.lineTo(waistW * 0.95, -1);
    ctx.quadraticCurveTo(skirtW + 3 + spread * 0.45, skirtH * 0.46, skirtW + 5 + spread * 0.8 + sway * 0.18, skirtH - 2);
    ctx.quadraticCurveTo(skirtW * 0.42, skirtH + 2.5, 3 + spread * 0.45 + sway * 0.14, skirtH - 1);
    ctx.quadraticCurveTo(1 + spread * 0.2, skirtH * 0.52, -2, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lamellar armor horizontal scales / silk robe pleats + gold brocade hem
    ctx.strokeStyle = 'rgba(255, 224, 146, 0.22)';
    ctx.lineWidth = 1.0;
    if (!isScholar) {
      for (let sy = 8; sy < skirtH - 7; sy += 6.5) {
        ctx.beginPath();
        ctx.moveTo(2, sy);
        ctx.quadraticCurveTo(skirtW * 0.55, sy + 1.8, skirtW + 1 + spread * 0.4, sy - 0.5);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = pal.accent || '#E2B85C';
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-skirtW - 2 - spread * 0.55 + sway * 0.2, skirtH - 5.5);
    ctx.quadraticCurveTo(-skirtW * 0.5, skirtH - 3.5, -5 - spread * 0.5, skirtH - 4.5);
    ctx.moveTo(4 + spread * 0.4, skirtH - 4.5);
    ctx.quadraticCurveTo(skirtW * 0.55, skirtH - 2.5, skirtW + 3 + spread * 0.7 + sway * 0.16, skirtH - 5.5);
    ctx.stroke();

    // 3) Center hanging armored apron / brocade frontlet (杏叶蔽膝悬绶)
    const apW = isHeavy ? 6.8 : 5.6;
    const apH = skirtH * 0.88;
    const apG = ctx.createLinearGradient(-apW, 0, apW, apH);
    apG.addColorStop(0, mixColorHex(pal.primary, '#0B0808', 0.35));
    apG.addColorStop(0.6, pal.primary);
    apG.addColorStop(1, pal.accent || '#D8AE58');
    ctx.fillStyle = apG;
    ctx.strokeStyle = 'rgba(14, 10, 8, 0.88)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-apW * 0.82 + 1.5, -1);
    ctx.lineTo(apW * 0.88 + 1.5, -1);
    ctx.lineTo(apW + 1.8 + sway * 0.14, apH - 6);
    ctx.lineTo(1.8 + sway * 0.16, apH + 1.5);
    ctx.lineTo(-apW + 1.6 + sway * 0.14, apH - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold medallion stud on center apron
    ctx.fillStyle = pal.accent || '#FFD86B';
    ctx.beginPath();
    ctx.arc(1.7 + sway * 0.1, apH * 0.56, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // --- PART B: Tapered Abdominal Core & Upper Ribcage Pectoral Cuirass (四阶赛璐璐胸腹体块) ---
  const torsoG = ctx.createLinearGradient(-chestW, -52, chestW, 0);
  torsoG.addColorStop(0, mixColorHex(pal.primary, '#09070B', 0.56));      // Tone 1: Core shadow far side
  torsoG.addColorStop(0.36, mixColorHex(pal.primary, '#120E18', 0.24));   // Tone 2: Mid-dark turn
  torsoG.addColorStop(0.42, pal.primary);                                 // Hard cel terminator -> Lit primary!
  torsoG.addColorStop(0.84, mixColorHex(pal.primary, '#FFF0CA', 0.18));   // Tone 3: Key-lit pectoral face
  torsoG.addColorStop(1, mixColorHex(pal.primary, pal.accent || '#FFD86B', 0.30)); // Tone 4: Warm rim light

  ctx.fillStyle = isGhost ? pal.primary : torsoG;
  ctx.strokeStyle = isGhost ? ink : 'rgba(12, 8, 6, 0.90)';
  ctx.lineWidth = 1.55;
  ctx.beginPath();
  // Distinct athletic V-taper: broad deltoid/pectoral shelf -> ribcage taper -> tight oblique waist
  ctx.moveTo(-9.0, -55.5);
  ctx.quadraticCurveTo(-chestW * 0.72, -54.5, -chestW, -44.5);
  ctx.bezierCurveTo(-chestW + 0.5, -31, -waistW - 2.2, -19, -waistW, -3);
  ctx.quadraticCurveTo(0, 1.5, waistW, -3);
  ctx.bezierCurveTo(waistW + 2.5, -19, chestW + 0.5, -31, chestW, -44.5);
  ctx.quadraticCurveTo(chestW * 0.70, -54.5, 9.0, -55.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isGhost) {
    ctx.save();
    ctx.clip();

    // Hard cel-shaded far-side shadow mass (gives true 3D cylinder/ribcage volume!)
    ctx.fillStyle = 'rgba(10, 8, 16, 0.30)';
    ctx.beginPath();
    ctx.moveTo(-chestW - 2, -56);
    ctx.lineTo(-4.5, -56);
    ctx.quadraticCurveTo(-7.5, -30, -5.5, 2);
    ctx.lineTo(-chestW - 2, 2);
    ctx.closePath();
    ctx.fill();

    // Cool steel-blue arcade back-rim bounce light on far edge
    ctx.strokeStyle = 'rgba(130, 160, 235, 0.24)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-chestW + 1.5, -45);
    ctx.quadraticCurveTo(-waistW - 1, -24, -waistW + 1, -4);
    ctx.stroke();

    if (isScholar && id !== 'guanyu') {
      // Layered silk cross-collar (交领右衽) + subtle fabric folds
      ctx.strokeStyle = 'rgba(14, 10, 8, 0.38)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-9, -54); ctx.quadraticCurveTo(1, -32, 12, -10);
      ctx.moveTo(9, -54);  ctx.quadraticCurveTo(3, -42, -2, -33);
      ctx.stroke();
    } else {
      // Sculpted pectoral armor plate division + abdominal lamellar scales
      ctx.strokeStyle = 'rgba(10, 7, 5, 0.42)';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      // Pectoral lower bevel curve (胸甲下缘立体折线)
      ctx.moveTo(-chestW + 3, -31);
      ctx.quadraticCurveTo(-5, -26.5, 1.5, -29.5);
      ctx.quadraticCurveTo(10, -26.0, chestW - 2, -30.5);
      // Sternum center ridge
      ctx.moveTo(1.5, -51);
      ctx.lineTo(1.5, -11);
      ctx.stroke();

      // Specular top bevel along pectoral ridge
      ctx.strokeStyle = 'rgba(255, 234, 172, 0.34)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(2.5, -28.5);
      ctx.quadraticCurveTo(10.5, -25.0, chestW - 3, -29.5);
      ctx.stroke();

      // Abdominal waist-plate scales (鱼鳞收腹甲)
      ctx.strokeStyle = 'rgba(238, 200, 118, 0.20)';
      ctx.lineWidth = 1.0;
      for (let ay = -23; ay <= -13; ay += 5) {
        ctx.beginPath();
        ctx.moveTo(-waistW - 1, ay);
        ctx.quadraticCurveTo(1.5, ay + 2.8, waistW + 1, ay);
        ctx.stroke();
      }
    }

    // Crisp warm golden key-rim highlight down front chest edge
    ctx.strokeStyle = 'rgba(255, 232, 166, 0.52)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(6, -53.5);
    ctx.quadraticCurveTo(chestW - 3.5, -51, chestW - 1.5, -44);
    ctx.quadraticCurveTo(waistW + 2.5, -24, waistW - 1.0, -5);
    ctx.stroke();
    ctx.restore();

    // --- Neck Gorget / High Armored Collar (护颈顿项立领：严丝合缝承托颈柱，彻底消灭悬浮头！) ---
    const colG = ctx.createLinearGradient(-10, -58, 10, -49);
    colG.addColorStop(0, '#141010');
    colG.addColorStop(0.55, pal.secondary || '#2E221C');
    colG.addColorStop(1, pal.accent || '#D8AE58');
    ctx.fillStyle = colG;
    ctx.strokeStyle = 'rgba(12, 8, 6, 0.88)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-9.6, -55.8);
    ctx.quadraticCurveTo(0, -51.5, 9.6, -55.6);
    ctx.lineTo(8.2, -49.5);
    ctx.quadraticCurveTo(1.2, -46.5, -8.2, -49.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Distinctive Heroic Chest Ornaments (3D embossed medallions, crossed straps, tiger pauldrons)
  if (!isGhost) {
    if (id === 'yuefei' || id === 'guanyu' || id === 'qijiguang' || id === 'xuerengui' || id === 'yangzaixing') {
      // Embossed mirror breastplate (护心宝镜)
      const mx = 2.2, my = -34.5, mr = id === 'yuefei' ? 7.6 : 6.4;
      const mG = ctx.createRadialGradient(mx - 1.5, my - 2, 0.8, mx, my, mr);
      mG.addColorStop(0, '#FFF9DE');
      mG.addColorStop(0.5, pal.accent || '#E8BE5E');
      mG.addColorStop(1, '#5A3E14');
      ctx.fillStyle = mG;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(24, 14, 6, 0.82)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    if (id === 'xiangyu' || id === 'lvbu' || id === 'changyuchun') {
      // Crossed gilded chest harness straps
      ctx.strokeStyle = pal.accent || '#E5B958';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-chestW * 0.76, -47); ctx.lineTo(waistW * 0.82, -11);
      ctx.moveTo(chestW * 0.76, -47);  ctx.lineTo(-waistW * 0.82, -11);
      ctx.stroke();
      // Center beast medallion clasp
      ctx.fillStyle = '#FFF0B8';
      ctx.beginPath();
      ctx.arc(1.2, -30, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3A240C';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (id === 'licunxiao') {
      ctx.fillStyle = pal.accent || '#9AD4F5';
      ctx.beginPath();
      ctx.arc(2, -33, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#E8F6FF';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    } else if (isScholar && id !== 'guanyu') {
      // Rich brocade cross-collar lapel trim
      ctx.strokeStyle = pal.accent || '#E5BE68';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-8.8, -53);
      ctx.quadraticCurveTo(1.2, -33, 11.2, -11);
      ctx.stroke();
    } else if (isAgile) {
      ctx.strokeStyle = pal.accent || '#F0C45A';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.arc(1.5, -34.5, 5.6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // --- PART C: Sculpted Gilded War-Belt & Embossed Beast-Head Clasp (高浮雕兽吞玉带) ---
  const beltG = ctx.createLinearGradient(-waistW, -12, waistW, -2);
  beltG.addColorStop(0, '#140E0A');
  beltG.addColorStop(0.5, isScholar ? (pal.trim || '#4A321C') : '#3E2C1A');
  beltG.addColorStop(1, '#120C08');
  ctx.fillStyle = isGhost ? pal.secondary : beltG;
  ctx.strokeStyle = isGhost ? ink : (pal.accent || '#CFA24A');
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-waistW - 1.2, -11.2, (waistW + 1.2) * 2, 8.8, 3.2);
  ctx.fill();
  ctx.stroke();

  if (!isGhost) {
    // Side belt metal plaques
    ctx.fillStyle = 'rgba(232, 192, 108, 0.55)';
    ctx.fillRect(-waistW * 0.72, -9.2, 4.2, 4.8);
    ctx.fillRect(waistW * 0.52, -9.2, 4.2, 4.8);

    // Center 3D lion/taotie buckle
    const bx = 1.6, by = -6.8;
    const buckG = ctx.createRadialGradient(bx - 1.5, by - 2, 0.8, bx, by, 7.8);
    buckG.addColorStop(0, '#FFF8D6');
    buckG.addColorStop(0.52, pal.accent || '#E2B656');
    buckG.addColorStop(1, '#5E3E12');
    ctx.fillStyle = buckG;
    ctx.beginPath();
    ctx.roundRect(bx - 6.8, by - 5.2, 13.6, 10.2, 3.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 12, 6, 0.85)';
    ctx.lineWidth = 1.15;
    ctx.stroke();
    // Tiny gem/boss highlight in buckle center
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    ctx.arc(bx, by - 0.6, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ============================================================================
// 4. Anatomical Muscular Limbs (Deltoid -> Bicep -> Forearm Bracer / Quad -> Calf -> Layered War Boot)
// ============================================================================
function drawMuscularArm(ctx, opts) {
  const {
    sx, sy, upperAng, elbowBend, upperLen, foreLen, baseW,
    sleeveCol, cuffCol, ink, isFarSide, isGhost, drawHandFn,
  } = opts;

  const ex = sx + Math.cos(upperAng) * upperLen;
  const ey = sy + Math.sin(upperAng) * upperLen;
  const foreAng = upperAng + elbowBend;
  const wx = ex + Math.cos(foreAng) * foreLen;
  const wy = ey + Math.sin(foreAng) * foreLen;

  const ux = Math.cos(upperAng), uy = Math.sin(upperAng);
  const nx1 = -uy, ny1 = ux;
  const fx = Math.cos(foreAng), fy = Math.sin(foreAng);
  const nx2 = -fy, ny2 = fx;

  const rSh = baseW * 0.54;
  const rBic = baseW * 0.50; // bicep belly swell
  const rEl = baseW * 0.39;  // elbow taper
  const rBr = baseW * 0.44;  // forearm flexor / bracer swell
  const rWr = baseW * 0.29;  // slender anatomical wrist

  // Sleeve stops 1.7px before wrist center so true skin wrist emerges organically
  const slLen = foreLen - 1.7;
  const slEndX = ex + fx * slLen;
  const slEndY = ey + fy * slLen;

  // CharAI Far-Side Darker Twin: cool atmospheric depth separation for far arm!
  const effSleeve = isFarSide ? mixColorHex(sleeveCol, '#0E101C', 0.40) : sleeveCol;
  const effCuff = isFarSide ? mixColorHex(cuffCol, '#141622', 0.32) : cuffCol;

  ctx.save();
  if (drawHandFn) {
    drawHandFn(wx, wy, foreAng);
  }

  // Anatomical contoured upper arm + forearm silhouette
  const armGrad = ctx.createLinearGradient(sx - ny1 * rSh, sy + nx1 * rSh, slEndX + ny2 * rWr, slEndY - nx2 * rWr);
  armGrad.addColorStop(0, mixColorHex(effSleeve, '#08060A', 0.42));
  armGrad.addColorStop(0.50, effSleeve);
  armGrad.addColorStop(1, mixColorHex(effSleeve, '#FFF0CC', isFarSide ? 0.06 : 0.18));

  ctx.fillStyle = isGhost ? sleeveCol : armGrad;
  ctx.strokeStyle = isGhost ? ink : (isFarSide ? 'rgba(14, 12, 18, 0.80)' : 'rgba(14, 10, 8, 0.90)');
  ctx.lineWidth = isFarSide ? 1.35 : 1.6;
  ctx.lineJoin = 'round';

  const bMidX = sx + ux * (upperLen * 0.52), bMidY = sy + uy * (upperLen * 0.52);
  const fSwellX = ex + fx * (slLen * 0.34), fSwellY = ey + fy * (slLen * 0.34);

  ctx.beginPath();
  ctx.moveTo(sx + nx1 * rSh, sy + ny1 * rSh);
  // Outer triceps / deltoid curve -> elbow
  ctx.quadraticCurveTo(bMidX + nx1 * (rBic * 1.06), bMidY + ny1 * (rBic * 1.06), ex + nx1 * rEl, ey + ny1 * rEl);
  // Forearm extensor swell -> slender wrist cuff
  ctx.quadraticCurveTo(fSwellX + nx2 * rBr, fSwellY + ny2 * rBr, slEndX + nx2 * rWr, slEndY + ny2 * rWr);
  ctx.quadraticCurveTo(slEndX + fx * 1.6, slEndY + fy * 1.6, slEndX - nx2 * rWr, slEndY - ny2 * rWr);
  // Inner forearm -> elbow crease -> bicep peak -> armpit
  ctx.quadraticCurveTo(fSwellX - nx2 * (rBr * 0.94), fSwellY - ny2 * (rBr * 0.94), ex - nx2 * (rEl * 0.92), ey - ny2 * (rEl * 0.92));
  ctx.quadraticCurveTo(bMidX - nx1 * (rBic * 1.08), bMidY - ny1 * (rBic * 1.08), sx - nx1 * rSh, sy - ny1 * rSh);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isGhost) {
    // Cel-shaded longitudinal muscle volume highlight along lit edge
    if (!isFarSide) {
      ctx.strokeStyle = 'rgba(255, 236, 184, 0.26)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(sx - nx1 * (rSh * 0.58), sy - ny1 * (rSh * 0.58));
      ctx.quadraticCurveTo(bMidX - nx1 * (rBic * 0.65), bMidY - ny1 * (rBic * 0.65), ex - nx1 * (rEl * 0.52), ey - ny1 * (rEl * 0.52));
      ctx.stroke();
    }

    // Elbow articulation cloth folds
    ctx.strokeStyle = 'rgba(12, 8, 6, 0.34)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(ex - nx2 * (rEl * 0.65), ey - ny2 * (rEl * 0.65));
    ctx.quadraticCurveTo(ex, ey, ex + nx1 * (rEl * 0.28), ey + ny1 * (rEl * 0.28));
    ctx.stroke();

    // Sculpted Armored Vambrace / Forearm Bracer (立体束袖护腕甲：占前臂后 48%，消除空洞衣管感！)
    const brStart = slLen * 0.50;
    const brEnd = slLen * 0.96;
    const b0x = ex + fx * brStart, b0y = ey + fy * brStart;
    const b1x = ex + fx * brEnd,   b1y = ey + fy * brEnd;
    const w0 = rBr * 0.94, w1 = rWr * 1.04;

    const brG = ctx.createLinearGradient(b0x + nx2 * w0, b0y + ny2 * w0, b1x - nx2 * w1, b1y - ny2 * w1);
    brG.addColorStop(0, isFarSide ? '#14131A' : '#1E1712');
    brG.addColorStop(0.55, isFarSide ? '#24222E' : '#3A2C20');
    brG.addColorStop(1, isFarSide ? '#121118' : '#1A130E');
    ctx.fillStyle = brG;
    ctx.strokeStyle = effCuff;
    ctx.lineWidth = isFarSide ? 1.15 : 1.35;
    ctx.beginPath();
    ctx.moveTo(b0x + nx2 * w0, b0y + ny2 * w0);
    ctx.lineTo(b1x + nx2 * w1, b1y + ny2 * w1);
    ctx.quadraticCurveTo(b1x + fx * 1.4, b1y + fy * 1.4, b1x - nx2 * w1, b1y - ny2 * w1);
    ctx.lineTo(b0x - nx2 * w0, b0y - ny2 * w0);
    ctx.quadraticCurveTo(b0x - fx * 1.0, b0y - fy * 1.0, b0x + nx2 * w0, b0y + ny2 * w0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bracer strap & metallic rim band at wrist opening
    const midBx = (b0x + b1x) * 0.5, midBy = (b0y + b1y) * 0.5;
    const midBw = (w0 + w1) * 0.5;
    ctx.strokeStyle = effCuff;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(midBx + nx2 * midBw * 0.92, midBy + ny2 * midBw * 0.92);
    ctx.lineTo(midBx - nx2 * midBw * 0.92, midBy - ny2 * midBw * 0.92);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMuscularLeg(ctx, opts) {
  const {
    ox, oy, swing, color, accent, ink, w,
    kneeBend = 0, kickGlow = null, bootRot = null,
    smearPower = 0, smearType = null, isFarSide = false,
  } = opts;

  const effCol = isFarSide ? mixColorHex(color, '#0B0D18', 0.44) : color;
  const effAcc = isFarSide ? mixColorHex(accent || '#D8AE58', '#141624', 0.36) : (accent || '#D8AE58');

  // 1. Arcade crescent leg-wind trail on snapping whip kicks
  if (kickGlow && smearPower > 0.14 && smearType === 'kickArc' && kneeBend < 0.85) {
    ctx.save();
    ctx.translate(ox, oy);
    const tipAng = Math.PI * 0.5 + swing + kneeBend * 0.65;
    const span = 0.90 + smearPower * 0.36;
    const aStart = tipAng;
    const aEnd = tipAng + span;
    const aMid = (aStart + aEnd) * 0.5;
    const smCol = mixColorHex(kickGlow, '#FFF6D8', 0.38);
    const kg = ctx.createLinearGradient(
      Math.cos(aEnd) * 52, Math.sin(aEnd) * 52,
      Math.cos(aStart) * 57, Math.sin(aStart) * 57
    );
    kg.addColorStop(0, 'rgba(255, 248, 220, 0)');
    kg.addColorStop(0.55, `${smCol}8A`);
    kg.addColorStop(1, 'rgba(255, 255, 255, 0.92)');
    ctx.globalAlpha = Math.min(0.84, smearPower * 0.82);
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.arc(0, 0, 57, aStart, aEnd);
    ctx.quadraticCurveTo(Math.cos(aMid) * 40, Math.sin(aMid) * 40, Math.cos(aStart) * 38, Math.sin(aStart) * 38);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.arc(0, 0, 57, aStart, aStart + span * 0.72);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(ox, oy);
  ctx.rotate(swing);
  const thighLen = 27.5;
  const shinLen = 25.5;
  const thighW = w * 0.60;
  const kneeW = w * 0.42;
  const calfSwellW = w * 0.47; // gastrocnemius calf curve!
  const ankleW = w * 0.33;     // tapered Achilles ankle!

  // --- Sculpted Quadriceps & Hamstring Thigh ---
  const thG = ctx.createLinearGradient(-thighW, 0, thighW, 0);
  thG.addColorStop(0, mixColorHex(effCol, '#07060A', 0.56));
  thG.addColorStop(0.45, effCol);
  thG.addColorStop(0.88, mixColorHex(effCol, '#FFF0CA', isFarSide ? 0.05 : 0.18));
  thG.addColorStop(1, mixColorHex(effCol, effAcc, 0.22));
  ctx.fillStyle = thG;
  ctx.strokeStyle = isFarSide ? 'rgba(10, 10, 16, 0.82)' : 'rgba(12, 8, 6, 0.88)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(-thighW * 0.96, 0);
  // Front (+x) athletic quadriceps outward sweep -> knee taper
  ctx.lineTo(thighW * 0.92, 0);
  ctx.bezierCurveTo(thighW * 1.16, thighLen * 0.34, thighW * 1.04, thighLen * 0.72, kneeW, thighLen + 0.5);
  ctx.lineTo(-kneeW * 0.95, thighLen + 0.5);
  // Back (-x) hamstring curve
  ctx.bezierCurveTo(-thighW * 1.06, thighLen * 0.62, -thighW * 1.02, thighLen * 0.28, -thighW * 0.96, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isFarSide) {
    // Side thigh seam & specular highlight
    ctx.strokeStyle = 'rgba(255, 232, 170, 0.26)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(thighW * 0.45, 3);
    ctx.quadraticCurveTo(thighW * 0.64, thighLen * 0.45, kneeW * 0.45, thighLen - 2);
    ctx.stroke();
  }

  // --- Second-stage Knee Joint & Anatomical Calf Greave ---
  ctx.save();
  ctx.translate(0, thighLen);
  if (kneeBend) ctx.rotate(kneeBend);

  const shG = ctx.createLinearGradient(-calfSwellW, 0, calfSwellW, 0);
  shG.addColorStop(0, isFarSide ? '#0D0D14' : '#15110E');
  shG.addColorStop(0.55, isFarSide ? '#1E202C' : '#322820');
  shG.addColorStop(1, isFarSide ? '#2A2C3A' : '#54422C');
  ctx.fillStyle = shG;
  ctx.strokeStyle = isFarSide ? 'rgba(10, 10, 16, 0.82)' : 'rgba(12, 8, 6, 0.88)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(-kneeW * 0.92, 0);
  ctx.lineTo(kneeW * 0.95, 0);
  // Front shin ridge (straight/slight curve down to ankle)
  ctx.quadraticCurveTo(kneeW * 0.94, shinLen * 0.52, ankleW, shinLen);
  ctx.lineTo(-ankleW, shinLen);
  // Back gastrocnemius calf belly bulge -> narrow Achilles tendon!
  ctx.bezierCurveTo(- ankleW * 1.15, shinLen * 0.72, -calfSwellW * 1.16, shinLen * 0.34, -kneeW * 0.92, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Molded shin plate edge & crossed leather greave bindings
  ctx.strokeStyle = isFarSide ? 'rgba(180, 165, 130, 0.22)' : 'rgba(232, 192, 108, 0.44)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(kneeW * 0.52, 2.5); ctx.lineTo(ankleW * 0.55, shinLen - 2);
  ctx.moveTo(-calfSwellW * 0.86, 7.5);  ctx.lineTo(kneeW * 0.78, 10.5);
  ctx.moveTo(-calfSwellW * 0.76, 14.5); ctx.lineTo(kneeW * 0.72, 17.5);
  ctx.stroke();

  // --- Third-stage Ankle & Multi-Layered Upturned War Boot (分层翘头厚底古战靴) ---
  ctx.save();
  ctx.translate(0, shinLen);
  if (bootRot !== null) {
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

  // Push-kick linear shock streak
  if (kickGlow && smearPower > 0.14 && smearType === 'pushKick' && kneeBend < 0.85) {
    ctx.save();
    ctx.globalAlpha = smearPower * 0.66;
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

  // Boot body + upturned cloud-toe + distinct thick layered sole at exact y = +5.2!
  const btG = ctx.createLinearGradient(-ankleW, -3, ankleW + 13, 5);
  btG.addColorStop(0, isFarSide ? '#0B0B10' : '#120E0C');
  btG.addColorStop(0.6, isFarSide ? '#1A1C26' : '#2A221C');
  btG.addColorStop(1, isFarSide ? '#2C2A34' : '#4E3C28');
  ctx.fillStyle = btG;
  ctx.strokeStyle = (kickGlow && smearPower > 0.15) ? kickGlow : 'rgba(10, 8, 6, 0.90)';
  ctx.lineWidth = (kickGlow && smearPower > 0.15) ? 1.8 : 1.3;
  ctx.beginPath();
  ctx.moveTo(-ankleW * 1.15, -2.8);
  ctx.lineTo(ankleW * 1.10, -2.6);
  // Instep -> upturned cloud toe peak -> sole front
  ctx.quadraticCurveTo(ankleW + 7.5, -0.8, ankleW + 13.4, -0.2);
  ctx.quadraticCurveTo(ankleW + 14.8, 2.6, ankleW + 12.2, 4.8);
  ctx.lineTo(-ankleW * 1.16, 5.2);
  ctx.quadraticCurveTo(-ankleW * 1.28, 1.5, -ankleW * 1.15, -2.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden boot cuff trim, ankle rivet & thick sole welt line
  ctx.strokeStyle = effAcc;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(-ankleW * 1.08, -2.2);
  ctx.lineTo(ankleW * 1.05, -2.0);
  ctx.stroke();

  ctx.strokeStyle = isFarSide ? 'rgba(140, 130, 115, 0.35)' : 'rgba(214, 184, 126, 0.55)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-ankleW * 1.10, 3.8);
  ctx.lineTo(ankleW + 11.8, 3.7);
  ctx.stroke();

  // Crisp impact crescent on snapping kick hit frame
  if (kickGlow && smearPower > 0.16 && kneeBend < 0.70) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.92, smearPower * 0.95);
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    if (smearType === 'pushKick') {
      ctx.moveTo(-4, 7.2);
      ctx.quadraticCurveTo(6, 13.8, 16.5, 6.2);
      ctx.quadraticCurveTo(6, 9.8, -4, 7.2);
    } else {
      ctx.moveTo(ankleW + 9, -4.8);
      ctx.quadraticCurveTo(ankleW + 19.5, 1.8, ankleW + 10, 7.6);
      ctx.quadraticCurveTo(ankleW + 15, 1.6, ankleW + 9, -4.8);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore(); // ankle
  ctx.restore(); // shin

  // --- Embossed Diamond/Beast Gilded Knee Poleyn (高浮雕菱甲鎏金护膝) ---
  const kw = kneeW * 1.28;
  const knG = ctx.createRadialGradient(2.5, thighLen - 1.2, 0.8, 2, thighLen, kw * 1.2);
  knG.addColorStop(0, isFarSide ? '#B8A882' : '#FFF2BE');
  knG.addColorStop(0.55, effAcc);
  knG.addColorStop(1, isFarSide ? '#221C16' : '#4E3612');
  ctx.fillStyle = knG;
  const isFlyingKneeHit = kickGlow && smearType === 'pushKick' && kneeBend >= 1.25 && smearPower > 0.16;
  ctx.strokeStyle = isFlyingKneeHit ? '#FFFDF0' : 'rgba(16, 10, 6, 0.86)';
  ctx.lineWidth = isFlyingKneeHit ? 2.0 : 1.15;
  ctx.beginPath();
  ctx.moveTo(-kw * 0.72, thighLen);
  ctx.quadraticCurveTo(1.5, thighLen - 5.6, kw * 1.05, thighLen - 0.5);
  ctx.quadraticCurveTo(2.0, thighLen + 5.6, -kw * 0.72, thighLen);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (isFlyingKneeHit) {
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    ctx.moveTo(-3, thighLen + 5.8);
    ctx.quadraticCurveTo(5.5, thighLen + 13.0, 11.5, thighLen + 3.5);
    ctx.quadraticCurveTo(4.5, thighLen + 8.5, -3, thighLen + 5.8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ============================================================================
// 5. Dynamic 6-Mood Facial Acting, Opponent Gaze Lock & Spring Plume/Beard Overlay
// ============================================================================
function resolveCombatFacialState(f, time) {
  const st = f.state || 'idle';
  const dur = Math.max(0.18, f.stateDur || (f.currentMove ? (f.currentMove.startup + f.currentMove.active + (f.currentMove.recovery || 0.1)) : 0.3));
  const p = _clamp((f.stateTime || 0) / dur, 0, 1);
  const id = f.id || '';
  const boldRoarHero = ['xiangyu', 'lvbu', 'changyuchun', 'licunxiao', 'qinqiong', 'zhaokuangyin', 'yangzaixing', 'huoqubing'].includes(id);

  let mood = 'calm'; // 'calm' | 'focus' | 'roar' | 'brace' | 'pain' | 'triumph'
  if (st === 'hit' || st === 'knockdown' || st === 'defeat') {
    mood = 'pain';
  } else if (st === 'block') {
    mood = 'brace';
  } else if (st === 'charge') {
    mood = 'focus';
  } else if (st === 'ult') {
    mood = p < 0.18 ? 'focus' : 'roar';
  } else if (st === 'heavy' || st === 'counter' || st === 'backstab' || st === 'plunge') {
    mood = p < 0.24 ? 'focus' : (p < 0.78 ? 'roar' : 'focus');
  } else if (st === 'attack' || st === 'skill1' || st === 'skill2') {
    const arc = (f.currentMove && f.currentMove.arc) || 'mid';
    const isHeavyArc = arc === 'slam' || arc === 'uppercut' || arc === 'fist' || arc === 'frontKick' || arc === 'kick' || st !== 'attack';
    if (p < 0.23) mood = 'focus';
    else if (p <= 0.70) mood = isHeavyArc ? 'roar' : 'focus';
    else mood = 'calm';
  } else if (st === 'victory') {
    mood = boldRoarHero ? 'triumphBold' : 'triumph';
  }

  // Opponent relative gaze tracking (-1..+1 horizontal/vertical)
  let gazeX = 0.18;
  let gazeY = 0;
  if (Number.isFinite(f._oppX) && Number.isFinite(f.x)) {
    const dx = (f._oppX - f.x) * (f.facing || 1);
    const dy = (Number.isFinite(f._oppY) ? f._oppY : f.y) - (f.y || 0);
    gazeX = _clamp(dx / 260, -0.35, 0.55);
    gazeY = _clamp(dy / 180, -0.45, 0.45);
  }
  return { mood, gazeX, gazeY, time };
}

function drawSculptedNeckAndFacialActing(ctx, id, trait, skinCol, ink, facialState, phys, time) {
  const isFemale = id === 'mulan' || id === 'muguiying';
  const mood = facialState ? facialState.mood : 'calm';
  const gazeX = facialState ? facialState.gazeX : 0.16;
  const gazeY = facialState ? facialState.gazeY : 0;

  // 1. 3D Sculpted Sternocleidomastoid Neck Cylinder & Under-Jaw Cast Shadow (call BEFORE face contour!)
  if (trait._pass === 'neck') {
    const neckW = trait.jaw === 'ovalJade' ? 9.4 : (trait.jaw === 'squareTiger' || trait.jaw === 'imperial') ? 14.2 : 11.8;
    const ng = ctx.createLinearGradient(-neckW * 0.6, 10, neckW * 0.6, 22);
    ng.addColorStop(0, mixColorHex(skinCol, '#26120B', 0.56));
    ng.addColorStop(0.55, mixColorHex(skinCol, '#381C12', 0.24));
    ng.addColorStop(1, skinCol);
    ctx.fillStyle = ng;
    ctx.strokeStyle = 'rgba(22, 12, 8, 0.72)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-neckW * 0.52, 9.5);
    ctx.lineTo(neckW * 0.46, 9.5);
    ctx.lineTo(neckW * 0.54, 21.5);
    ctx.quadraticCurveTo(0, 23.2, -neckW * 0.56, 21.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Deep cast shadow directly under chin/jawline
    ctx.fillStyle = 'rgba(20, 10, 8, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 13.5, neckW * 0.50, 3.6, 0.06, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // 2. Volumetric Cheekbone, Brow-Socket Depth, Nose Cast Shadow & 6-Mood Expressive Features!
  ctx.save();
  // Far-side temple/jaw core shadow + warm cheekbone highlight
  ctx.fillStyle = trait.jaw === 'gauntElder' ? 'rgba(28, 14, 10, 0.28)' : 'rgba(38, 16, 10, 0.17)';
  ctx.beginPath();
  ctx.ellipse(-7.5, 3.8, 5.2, 9.6, 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 246, 228, 0.26)';
  ctx.beginPath();
  ctx.ellipse(4.8, -7.8, 4.8, 2.2, -0.1, 0, Math.PI * 2);
  ctx.ellipse(2.2, 2.4, 2.8, 1.5, 0.15, 0, Math.PI * 2); // cheekbone plane catchlight
  ctx.fill();

  // Unique facial marks
  if (isFemale) {
    ctx.fillStyle = 'rgba(232, 96, 106, 0.32)';
    ctx.beginPath();
    ctx.ellipse(-0.8, 4.4, 3.6, 2.0, 0, 0, Math.PI * 2);
    ctx.ellipse(9.0, 4.1, 2.2, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (trait.mark === 'scar') {
    ctx.strokeStyle = 'rgba(148, 30, 36, 0.90)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-4.8, -3.2); ctx.lineTo(3.4, 9.8);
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
  } else if (trait.mark === 'oldWrinkle' || trait.mark === 'wrinkle') {
    ctx.strokeStyle = 'rgba(72, 42, 28, 0.52)';
    ctx.lineWidth = 1.08;
    ctx.beginPath();
    ctx.moveTo(-3.2, -10.0); ctx.quadraticCurveTo(3.5, -11.2, 9.2, -9.8);
    if (trait.mark === 'oldWrinkle') {
      ctx.moveTo(-2.5, -7.8); ctx.quadraticCurveTo(3.5, -8.8, 8.6, -7.6);
      ctx.moveTo(-4.2, 4.8);  ctx.quadraticCurveTo(-2.0, 8.2, -0.5, 10.6);
    }
    ctx.stroke();
  }

  // Blinking & mood eye Aperture modulation
  const blinkSeed = (id ? id.charCodeAt(0) * 0.73 + id.length * 1.3 : 1.1);
  const isBlinking = mood === 'calm' && Math.sin(time * 1.25 + blinkSeed) > 0.968;
  const eyeScaleH = mood === 'roar' ? 1.24 : mood === 'focus' ? 0.76 : mood === 'brace' ? 0.80 : mood === 'triumphBold' ? 1.12 : 1.0;
  const pupilShrink = mood === 'roar' ? 0.84 : 1.0; // fierce adrenaline contracted pupil!

  const drawExpressiveEye = (ex, ey, ew, ehRaw, tilt, isNearEye) => {
    const eh = ehRaw * eyeScaleH;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(tilt);

    if (mood === 'pain') {
      // Wincing combat pain eye: sharp '>' / '<' squeezed shut crease!
      ctx.strokeStyle = '#140E0C';
      ctx.lineWidth = 1.95;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (isNearEye) {
        ctx.moveTo(-ew, -1.3);
        ctx.lineTo(ew * 0.7, 0.2);
        ctx.lineTo(-ew * 0.85, 1.8);
      } else {
        ctx.moveTo(ew, -1.1);
        ctx.lineTo(-ew * 0.65, 0.2);
        ctx.lineTo(ew * 0.8, 1.6);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (isBlinking) {
      ctx.strokeStyle = '#140E0C';
      ctx.lineWidth = 1.85;
      ctx.beginPath();
      ctx.moveTo(-ew, 0.2);
      ctx.quadraticCurveTo(0, 1.4, ew, 0.1);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Brow-socket subtle upper shadow
    ctx.fillStyle = 'rgba(32, 14, 10, 0.20)';
    ctx.beginPath();
    ctx.ellipse(0, -eh * 0.55, ew * 1.12, eh * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp sclera
    ctx.fillStyle = '#FCF9F2';
    ctx.beginPath();
    ctx.moveTo(-ew, 0.3);
    ctx.quadraticCurveTo(0, -eh * 1.16, ew, -0.2);
    ctx.quadraticCurveTo(0, eh * 0.96, -ew, 0.3);
    ctx.closePath();
    ctx.fill();

    // Opponent-tracking iris & pupil
    const irR = Math.min(ew * 0.56, ehRaw * 0.88) * pupilShrink;
    const gx = ew * (0.14 + gazeX * 0.38);
    const gy = eh * (gazeY * 0.28);
    ctx.fillStyle = trait.iris;
    ctx.beginPath();
    ctx.arc(gx, gy, irR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0D0908';
    ctx.beginPath();
    ctx.arc(gx + 0.1, gy, irR * 0.54, 0, Math.PI * 2);
    ctx.fill();

    if (trait.doublePupil) {
      ctx.strokeStyle = '#FFF090';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.arc(gx, gy, irR * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFE468';
      ctx.beginPath();
      ctx.arc(gx - 0.85, gy, irR * 0.28, 0, Math.PI * 2);
      ctx.arc(gx + 0.95, gy, irR * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }

    // Specular eye catchlight
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(gx + irR * 0.34, gy - irR * 0.36, Math.max(0.85, irR * 0.35), 0, Math.PI * 2);
    ctx.fill();
    if (isFemale) {
      ctx.beginPath();
      ctx.arc(gx - irR * 0.26, gy + irR * 0.30, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Upper & lower lash lines
    ctx.strokeStyle = '#140E0C';
    ctx.lineWidth = isFemale ? 1.95 : 1.72;
    ctx.beginPath();
    ctx.moveTo(-ew - 0.6, 0.4);
    ctx.quadraticCurveTo(0, -eh * 1.25, ew + (isFemale ? 1.6 : 0.6), isFemale ? -1.1 : -0.3);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(26, 16, 12, 0.50)';
    ctx.lineWidth = 0.88;
    ctx.beginPath();
    ctx.moveTo(-ew * 0.78, 0.5);
    ctx.quadraticCurveTo(0, eh * 0.95, ew * 0.86, 0.1);
    ctx.stroke();
    ctx.restore();
  };

  const eW = trait.eyeW || 3.6;
  drawExpressiveEye(trait.jaw === 'ovalJade' ? 1.0 : 1.5, -1.2, eW, trait.eyeH, trait.eyeTilt, true);
  drawExpressiveEye(trait.jaw === 'ovalJade' ? 8.6 : 9.6, -1.3, eW * 0.75, trait.eyeH * 0.94, trait.eyeTilt * 0.7, false);

  // Expressive Eyebrows driven by mood!
  ctx.strokeStyle = trait.brow === 'old' ? '#6E6A66' : '#18110E';
  ctx.lineCap = 'round';
  ctx.lineWidth = trait.browThick * (mood === 'roar' ? 1.12 : 1.0);
  const baseBrowLift = trait.brow === 'silkworm' ? -7.8 : trait.brow === 'fierce' ? -6.9 : trait.brow === 'willow' ? -7.6 : -6.4;
  const innerDrop = (mood === 'focus' || mood === 'roar' || mood === 'brace') ? 1.45 : (mood === 'pain' ? -1.5 : -0.35);
  const outerWing = mood === 'roar' ? -1.8 : mood === 'pain' ? 1.9 : (mood === 'triumph' || mood === 'triumphBold') ? -0.9 : 0;

  ctx.beginPath();
  ctx.moveTo(-2.8, (trait.brow === 'fierce' ? -4.4 : -5.3) + outerWing * 0.6);
  ctx.quadraticCurveTo(1.5, baseBrowLift + innerDrop * 0.35, 5.2, -5.2 + innerDrop);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(7.3, -5.0 + innerDrop);
  ctx.quadraticCurveTo(10.0, -6.9 + innerDrop * 0.3, 12.6, -5.6 + outerWing * 0.7);
  ctx.stroke();

  // Furrowed glabella frown crease between brows during roar/focus/pain!
  if (mood === 'roar' || mood === 'focus' || mood === 'pain' || mood === 'brace') {
    ctx.strokeStyle = 'rgba(58, 28, 18, 0.55)';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(5.8, -6.6); ctx.lineTo(6.1, -3.9);
    ctx.stroke();
  }

  // Volumetric 3D Nose Bridge + Triangular Side Cast Shadow + Tip Highlight!
  ctx.fillStyle = 'rgba(46, 22, 14, 0.24)';
  ctx.beginPath();
  ctx.moveTo(6.1, -2.4);
  ctx.lineTo(8.1, 3.3);
  ctx.lineTo(4.6, 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(56, 30, 18, 0.72)';
  ctx.lineWidth = trait.nose === 'broad' ? 1.45 : 1.22;
  ctx.beginPath();
  ctx.moveTo(6.2, -2.6);
  if (trait.nose === 'hook') {
    ctx.quadraticCurveTo(8.6, 1.4, 7.5, 3.7);
  } else if (trait.nose === 'delicate') {
    ctx.lineTo(7.0, 3.1);
  } else {
    ctx.lineTo(7.7, 3.5);
  }
  ctx.lineTo(5.2, 4.3);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 248, 234, 0.42)';
  ctx.beginPath();
  ctx.arc(6.5, 2.0, 1.05, 0, Math.PI * 2);
  ctx.fill();

  // Upper mustache BEFORE mouth so mouth acting (roar/teeth/smile) is never buried!
  if (trait.beard === 'long5' || trait.beard === 'goatee' || trait.beard === 'grayGoatee' || trait.beard === 'royal' || trait.beard === 'mustache') {
    const mCol = trait.beard === 'grayGoatee' ? '#6D6862' : '#1A1412';
    ctx.strokeStyle = mCol;
    ctx.lineWidth = trait.beard === 'long5' ? 1.8 : 1.45;
    ctx.beginPath();
    ctx.moveTo(1.2, 7.1);
    ctx.quadraticCurveTo(5.6, 5.8, 9.8, 7.3);
    ctx.stroke();
  }

  // Dynamic 6-Mood Expressive Mouth (Roar battle-cry, Gritted teeth, Pain wince, Heroic smirk/smile!)
  if (mood === 'roar' && id !== 'baiqi') {
    // Fierce open battle-cry mouth with upper white teeth bar, dark oral cavity & crimson tongue highlight!
    ctx.fillStyle = '#26090B';
    ctx.strokeStyle = isFemale ? '#A83238' : '#26110C';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(1.8, 8.0);
    ctx.quadraticCurveTo(5.8, 7.1, 9.6, 8.1);
    ctx.quadraticCurveTo(9.8, 12.8, 5.8, 13.1);
    ctx.quadraticCurveTo(1.7, 12.6, 1.8, 8.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Subtle crimson tongue curve at bottom of roar mouth
    ctx.fillStyle = '#9E2E34';
    ctx.beginPath();
    ctx.ellipse(5.7, 11.7, 2.4, 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    // Bright upper teeth gleam
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.rect(2.5, 7.9, 6.2, 1.75);
    ctx.fill();
  } else if (mood === 'brace' || mood === 'pain') {
    // Clenched gritted teeth / pain grimace
    ctx.fillStyle = '#FFFDF6';
    ctx.strokeStyle = '#2E1510';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(2.0, 8.3);
    ctx.quadraticCurveTo(5.6, mood === 'pain' ? 7.6 : 8.1, 9.1, 8.5);
    ctx.lineTo(8.8, 10.8);
    ctx.quadraticCurveTo(5.6, mood === 'pain' ? 9.8 : 10.5, 2.2, 10.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Vertical tooth grit dividers
    ctx.strokeStyle = 'rgba(60, 32, 22, 0.42)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(4.4, 8.3); ctx.lineTo(4.3, 10.5);
    ctx.moveTo(6.8, 8.3); ctx.lineTo(6.7, 10.5);
    ctx.stroke();

    // Crisp teardrops of sweat flying off behind temple when taking a hit!
    if (mood === 'pain') {
      ctx.fillStyle = '#D8F6FF';
      ctx.strokeStyle = 'rgba(30, 90, 140, 0.65)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-13.5, -8.0);
      ctx.quadraticCurveTo(-19.5, -13.0, -20.5, -10.2);
      ctx.quadraticCurveTo(-19.2, -7.8, -13.5, -8.0);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-15.5, -2.5);
      ctx.quadraticCurveTo(-21.2, -5.2, -21.8, -2.8);
      ctx.quadraticCurveTo(-20.2, -0.8, -15.5, -2.5);
      ctx.fill();
      ctx.stroke();
    }
  } else if (mood === 'triumph' || mood === 'triumphBold') {
    if (mood === 'triumphBold') {
      // Bold victorious grin showing bright teeth
      ctx.fillStyle = '#FFFDF6';
      ctx.strokeStyle = '#321812';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(2.0, 8.4);
      ctx.quadraticCurveTo(5.8, 8.8, 9.6, 7.6);
      ctx.quadraticCurveTo(8.2, 11.2, 2.6, 10.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = isFemale ? '#C84046' : '#3A1E16';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(2.2, 8.6);
      ctx.quadraticCurveTo(5.8, 10.3, 9.5, 7.5);
      ctx.stroke();
    }
  } else if (trait.mouth === 'crimson') {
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
    if ((trait.mouth === 'smirk' || trait.mouth === 'royal') && mood !== 'focus') {
      ctx.moveTo(2.2, 8.8);
      ctx.quadraticCurveTo(5.8, 9.7, 9.2, 7.8);
    } else if (trait.mouth === 'fierce' || trait.mouth === 'cold' || mood === 'focus') {
      ctx.moveTo(2.0, 9.2);
      ctx.quadraticCurveTo(5.8, 8.1, 9.0, 9.1);
    } else {
      ctx.moveTo(2.4, 8.9);
      ctx.lineTo(8.6, 8.7);
    }
    ctx.stroke();
  }

  // Chin beards & sideburns (starting below lower lip y=11.5 so expressive mouth stays 100% readable!)
  const bLag = phys ? phys.beardLag : 0;
  if (trait.beard === 'tiger') {
    ctx.fillStyle = '#1B1614';
    ctx.beginPath();
    ctx.moveTo(-6.5, 5.5);
    ctx.quadraticCurveTo(-5.5, 15.5, 3.2 + bLag * 0.15, 19.2);
    ctx.quadraticCurveTo(10.5, 17.8, 12.2, 8.5);
    ctx.lineTo(9.4, 11.2);
    ctx.quadraticCurveTo(5.6, 13.8, 0.5, 11.6);
    ctx.closePath();
    ctx.fill();
  } else if (trait.beard === 'goatee' || trait.beard === 'grayGoatee' || trait.beard === 'royal') {
    const col = trait.beard === 'grayGoatee' ? '#6D6862' : '#1E1816';
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(3.2, 11.6);
    ctx.quadraticCurveTo(5.4 + bLag * 0.22, 18.2, 7.0 + bLag * 0.3, 20.4);
    ctx.quadraticCurveTo(8.5, 15.6, 7.8, 11.6);
    ctx.closePath();
    ctx.fill();
  } else if (trait.beard === 'stubble') {
    ctx.fillStyle = 'rgba(26, 20, 18, 0.30)';
    ctx.beginPath();
    ctx.moveTo(-5, 8);
    ctx.quadraticCurveTo(2, 16.5, 10, 11);
    ctx.quadraticCurveTo(5, 14.5, -4, 10);
    ctx.fill();
  }
  ctx.restore();
}

// Gravity-aligned 5-strand flowing Guan Yu beard (starts below mouth at y=11.8 so Guan Yu's battle roar is visible!)
function drawGuanYuFlowingBeard(ctx, phys, headRotTotal, time) {
  const bLag = phys ? phys.beardLag : Math.sin(time * 2.2) * 3;
  ctx.save();
  ctx.translate(4.2, 11.8);
  // Counter-rotate head/torso tilt so the long beard hangs naturally under world gravity!
  ctx.rotate(-(headRotTotal || 0) * 0.78);

  const bg = ctx.createLinearGradient(0, 0, bLag * 0.6, 48);
  bg.addColorStop(0, '#1C1716');
  bg.addColorStop(0.65, '#110E0E');
  bg.addColorStop(1, '#2B2320');
  ctx.fillStyle = bg;
  ctx.strokeStyle = 'rgba(8, 6, 6, 0.85)';
  ctx.lineWidth = 1.05;

  // Main majestic beard body splitting into sculpted tapered strands at tips
  ctx.beginPath();
  ctx.moveTo(-5.8, 0);
  ctx.lineTo(5.6, 0);
  ctx.bezierCurveTo(7.4, 14, 5.8 + bLag * 0.55, 30, 3.8 + bLag * 0.95, 45);
  ctx.lineTo(1.2 + bLag * 0.82, 38);
  ctx.lineTo(-0.8 + bLag * 1.05, 49);
  ctx.lineTo(-3.2 + bLag * 0.85, 39);
  ctx.lineTo(-6.2 + bLag * 0.96, 45);
  ctx.bezierCurveTo(-6.8 + bLag * 0.48, 28, -7.2, 14, -5.8, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle silken strand sheen lines
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.16)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-1.5, 4); ctx.quadraticCurveTo(-1.0 + bLag * 0.45, 24, -0.8 + bLag * 0.9, 43);
  ctx.moveTo(2.2, 4);  ctx.quadraticCurveTo(2.8 + bLag * 0.45, 22, 3.2 + bLag * 0.85, 40);
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// 6. World-Space Two-Anchor Blade Ribbon Trail & Forged Steel Sparks (maneki-vfx)
// ============================================================================
function renderWorldBladeRibbonTrail(ctx, f, pal, time, trailCfg) {
  if (!trailCfg || trailCfg.isGhost) return;
  const {
    wristX = 0,
    wristY = 0,
    weaponFinalAng = 0,
    gripOffset = -26,
    gripSlide = 0,
    weaponExtend = 0,
    smearPower = 0,
    smearType = null,
    hasSpin = false,
    sweepDir = 1, // +1 downward/clockwise slash, -1 upward/counter-clockwise slash
  } = trailCfg;

  const active = hasSpin || (smearPower > 0.14 && (smearType === 'slashArc' || smearType === 'thrust'));
  if (!active) return;

  const span = getWeaponBladeSpan(f.id);
  const shiftNow = gripOffset + gripSlide + 20 + weaponExtend * 0.55;
  const rBaseNow = shiftNow + span.base * 0.96;
  const rTipNow = shiftNow + span.tip * 0.96;
  const tipYOff = (span.tipY || 0) * 1.04;

  const coreCol = '#FFFFFF';
  const midCol = mixColorHex(pal.glow || pal.accent || '#FFE27A', '#FFF7DC', 0.30);
  const edgeCol = pal.accent || pal.primary || '#E5A838';

  // Case A: High-velocity spear/sword linear thrust -> wide aerodynamic wind-cone + Mach shock rings + star glint!
  if (smearType === 'thrust' && !hasSpin) {
    const ux = Math.cos(weaponFinalAng), uy = Math.sin(weaponFinalAng);
    const nx = -uy, ny = ux;
    const tipX = wristX + ux * rTipNow - uy * tipYOff;
    const tipY = wristY + uy * rTipNow + ux * tipYOff;
    const trailBack = Math.max(68, (rTipNow - rBaseNow) * 1.25 + 42 * smearPower);
    const tailX = tipX - ux * trailBack;
    const tailY = tipY - uy * trailBack;
    const halfW = 15.5 + smearPower * 9.5;

    ctx.save();
    const tg = ctx.createLinearGradient(tailX, tailY, tipX + ux * 12, tipY + uy * 12);
    tg.addColorStop(0, `${edgeCol}00`);
    tg.addColorStop(0.45, `${midCol}88`);
    tg.addColorStop(0.82, `${midCol}E0`);
    tg.addColorStop(1, '#FFFFFF');
    ctx.globalAlpha = Math.min(0.90, smearPower * 0.90);
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(tailX + nx * 2.0, tailY + ny * 2.0);
    ctx.quadraticCurveTo(tipX - ux * (trailBack * 0.35) + nx * halfW, tipY - uy * (trailBack * 0.35) + ny * halfW, tipX + ux * 14, tipY + uy * 14);
    ctx.quadraticCurveTo(tipX - ux * (trailBack * 0.35) - nx * halfW, tipY - uy * (trailBack * 0.35) - ny * halfW, tailX - nx * 2.0, tailY - ny * 2.0);
    ctx.closePath();
    ctx.fill();

    // Crisp outer wind-shear edge lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(tipX + ux * 14, tipY + uy * 14);
    ctx.quadraticCurveTo(tipX - ux * (trailBack * 0.32) + nx * halfW, tipY - uy * (trailBack * 0.32) + ny * halfW, tailX + ux * 14 + nx * 4, tailY + uy * 14 + ny * 4);
    ctx.moveTo(tipX + ux * 14, tipY + uy * 14);
    ctx.quadraticCurveTo(tipX - ux * (trailBack * 0.32) - nx * halfW, tipY - uy * (trailBack * 0.32) - ny * halfW, tailX + ux * 14 - nx * 4, tailY + uy * 14 - ny * 4);
    ctx.stroke();

    // Twin Mach aerodynamic shockwave rings around shaft behind spearhead!
    const ring1X = tipX - ux * 34, ring1Y = tipY - uy * 34;
    const ring2X = tipX - ux * 58, ring2Y = tipY - uy * 58;
    ctx.strokeStyle = '#FFFDF0';
    ctx.lineWidth = 1.65;
    ctx.globalAlpha = Math.min(0.82, smearPower * 0.85);
    ctx.beginPath();
    ctx.ellipse(ring1X, ring1Y, 4.5, halfW * 0.82, weaponFinalAng, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = midCol;
    ctx.lineWidth = 1.25;
    ctx.globalAlpha = Math.min(0.58, smearPower * 0.62);
    ctx.beginPath();
    ctx.ellipse(ring2X, ring2Y, 3.6, halfW * 0.62, weaponFinalAng, 0, Math.PI * 2);
    ctx.stroke();

    if (smearPower > 0.28) {
      ctx.globalAlpha = Math.min(0.96, smearPower * 1.05);
      ctx.fillStyle = '#FFFFFF';
      ctx.save();
      ctx.translate(tipX + ux * 10, tipY + uy * 10);
      const gr = 7.4 * Math.min(1.12, smearPower);
      ctx.beginPath();
      ctx.moveTo(0, -gr); ctx.lineTo(gr * 0.22, -gr * 0.22);
      ctx.lineTo(gr * 1.35, 0); ctx.lineTo(gr * 0.22, gr * 0.22);
      ctx.lineTo(0, gr);  ctx.lineTo(-gr * 0.22, gr * 0.22);
      ctx.lineTo(-gr, 0); ctx.lineTo(-gr * 0.22, -gr * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Case B: 8-Micro-Step Two-Anchor Swept Blade Ribbon (tracks true blade base -> blade tip arc + wrist lunge!)
  const steps = 8;
  const arcSpan = hasSpin ? 1.68 : (0.86 + smearPower * 0.66);
  const lungeTravel = hasSpin ? 4 : (10 * smearPower);
  const samples = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 = older tail, 1 = current live blade edge
    const lag = 1 - u;
    const ang = weaponFinalAng - sweepDir * lag * arcSpan;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const wx = wristX - Math.cos(weaponFinalAng) * (lungeTravel * lag);
    const wy = wristY - sweepDir * (5.5 * lag);
    const rB = rBaseNow - lag * (weaponExtend * 0.24);
    const rT = rTipNow - lag * (weaponExtend * 0.24);
    samples.push({
      bx: wx + ca * rB,
      by: wy + sa * rB,
      tx: wx + ca * rT - sa * tipYOff,
      ty: wy + sa * rT + ca * tipYOff,
    });
  }

  const head = samples[steps];
  ctx.save();
  for (let i = 0; i < steps; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const u0 = i / steps;
    const u1 = (i + 1) / steps;
    // Taper inner base rail toward tip rail at the tail so ribbon ends in a razor-sharp crescent tail!
    const pinch0 = Math.pow(1 - u0, 1.55) * 0.68;
    const pinch1 = Math.pow(1 - u1, 1.55) * 0.68;

    const abx = a.bx + (a.tx - a.bx) * pinch0;
    const aby = a.by + (a.ty - a.by) * pinch0;
    const bbx = b.bx + (b.tx - b.bx) * pinch1;
    const bby = b.by + (b.ty - b.by) * pinch1;

    const segAlpha = Math.pow(u1, 1.62) * (hasSpin ? 0.56 : Math.min(0.86, smearPower * 0.84));
    if (segAlpha < 0.02) continue;

    const g = ctx.createLinearGradient(abx, aby, b.tx, b.ty);
    g.addColorStop(0, `${edgeCol}06`);
    g.addColorStop(0.54, `${midCol}B2`);
    g.addColorStop(1, coreCol);

    ctx.globalAlpha = segAlpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(abx, aby);
    ctx.lineTo(a.tx, a.ty);
    ctx.lineTo(b.tx, b.ty);
    ctx.lineTo(bbx, bby);
    ctx.closePath();
    ctx.fill();
  }

  // Razor-sharp white cutting-edge arc along blade tip trajectory
  ctx.globalAlpha = hasSpin ? 0.74 : Math.min(0.95, smearPower * 0.92);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 1; i <= steps; i++) {
    const s = samples[i];
    if (i === 1) ctx.moveTo(s.tx, s.ty);
    else ctx.lineTo(s.tx, s.ty);
  }
  ctx.stroke();

  // Warm inner glow filament inset 16% from blade tip
  ctx.globalAlpha = hasSpin ? 0.52 : Math.min(0.76, smearPower * 0.74);
  ctx.strokeStyle = midCol;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 2; i <= steps; i++) {
    const s = samples[i];
    const ix = s.bx + (s.tx - s.bx) * 0.84;
    const iy = s.by + (s.ty - s.by) * 0.84;
    if (i === 2) ctx.moveTo(ix, iy);
    else ctx.lineTo(ix, iy);
  }
  ctx.stroke();

  // Tangential forged-steel sparks shedding off the blade arc + 4-point tip glint star!
  if (smearPower > 0.30) {
    ctx.globalAlpha = Math.min(0.92, smearPower);
    for (let k = 1; k <= 4; k++) {
      const idx = Math.max(1, steps - k);
      const s = samples[idx];
      const prev = samples[idx - 1];
      const vx = s.tx - prev.tx;
      const vy = s.ty - prev.ty;
      const vLen = Math.max(1, Math.hypot(vx, vy));
      const nx = -vy / vLen, ny = vx / vLen;
      const spX = s.tx - (vx * 0.35) + nx * ((k % 2 === 0 ? 1 : -1) * (3 + k * 1.5));
      const spY = s.ty - (vy * 0.35) + ny * ((k % 2 === 0 ? 1 : -1) * (3 + k * 1.5));
      ctx.strokeStyle = k === 1 ? '#FFFFFF' : midCol;
      ctx.lineWidth = k === 1 ? 1.55 : 1.15;
      ctx.beginPath();
      ctx.moveTo(spX, spY);
      ctx.lineTo(spX - (vx / vLen) * (6.5 + k * 1.6), spY - (vy / vLen) * (6.5 + k * 1.6));
      ctx.stroke();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.save();
    ctx.translate(head.tx, head.ty);
    const gr = 5.8 * Math.min(1.12, smearPower);
    ctx.beginPath();
    ctx.moveTo(0, -gr); ctx.lineTo(gr * 0.22, -gr * 0.22);
    ctx.lineTo(gr, 0);  ctx.lineTo(gr * 0.22, gr * 0.22);
    ctx.lineTo(0, gr);  ctx.lineTo(-gr * 0.22, gr * 0.22);
    ctx.lineTo(-gr, 0); ctx.lineTo(-gr * 0.22, -gr * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}


module.exports = { mixColorHex, getWeaponBladeSpan, stepVisualSecondaryPhysics, drawGroundFootDust, drawDynamicBackCapeAndStreamers, drawVolumetricThreePartTorso, drawMuscularArm, drawMuscularLeg, resolveCombatFacialState, drawSculptedNeckAndFacialActing, drawGuanYuFlowingBeard, renderWorldBladeRibbonTrail };
