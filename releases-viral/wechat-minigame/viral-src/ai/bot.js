// Tactical AI opponent supporting 4 difficulty tiers:
// 0 = 初出茅庐 (Easy), 1 = 沙场老将 (Normal), 2 = 天下无双 (Hard), 3 = 宗师镇关 (Boss)

class BotAI {
  constructor(difficulty = 1) {
    this.difficulty = difficulty;
    this.thinkTimer = 0;
    this.intent = 'approach';
    this.intentTimer = 0.25;
    this.blockHoldTime = 0;
    this.blockCooldown = 0;
    this.chargeTimer = 0;
    this.attackCadence = 0;
    this.wasHurt = false;
    this.escapeCounterCd = 0;
    this.breatherTimer = 0;
  }

  reset() {
    this.thinkTimer = 0.28;
    this.intent = 'approach';
    this.intentTimer = 0.28;
    this.blockHoldTime = 0;
    this.blockCooldown = 0;
    this.chargeTimer = 0;
    this.attackCadence = 0;
    this.wasHurt = false;
    this.escapeCounterCd = 0;
    this.breatherTimer = 0;
  }

  update(bot, opp, dt, opts = {}) {
    const inp = bot.input;
    inp.left = false;
    inp.right = false;
    inp.jump = false;
    inp.crouch = false;
    inp.block = false;
    inp.attackHeld = false;

    const d = this.difficulty;
    const enraged = !!opts.enraged;
    const dist = Math.abs(opp.x - bot.x);
    const dir = opp.x >= bot.x ? 1 : -1;
    const oppAttacking = ['attack', 'heavy', 'charge', 'skill1', 'skill2', 'ult', 'plunge', 'backstab'].includes(opp.state);
    const oppBlocking = opp.state === 'block';

    this.thinkTimer -= dt;
    this.intentTimer -= dt;
    if (this.blockCooldown > 0) this.blockCooldown = Math.max(0, this.blockCooldown - dt);
    if (this.attackCadence > 0) this.attackCadence = Math.max(0, this.attackCadence - dt);
    if (this.escapeCounterCd > 0) this.escapeCounterCd = Math.max(0, this.escapeCounterCd - dt);
    if (this.breatherTimer > 0) this.breatherTimer = Math.max(0, this.breatherTimer - dt);

    // 防止 AI 无限连打玩家：对玩家连击达 3 段或玩家震气脱身时强制停手略撤留空档；玩家倒地时轻微拉开等待起身（玩家自带0.72s起身无敌）
    if (opp.slot === 0 && !(bot.data && bot.data.isSoldier)) {
      if ((bot.comboCounter >= 3 && opp.state === 'hit') || (opp.escapeBurstLock && opp.escapeBurstLock > 0)) {
        this.breatherTimer = Math.max(this.breatherTimer, d >= 3 ? 0.42 : 0.56);
        this.intent = 'retreat';
        this.intentTimer = 0.28;
        this.attackCadence = Math.max(this.attackCadence, d >= 3 ? 0.34 : 0.42);
      } else if (opp.state === 'knockdown') {
        this.breatherTimer = Math.max(this.breatherTimer, 0.16);
        this.intent = 'retreat';
        this.intentTimer = 0.18;
      }
      if (this.breatherTimer > 0) {
        if (dist < 145) {
          inp.left = dir > 0;
          inp.right = dir < 0;
        }
        return;
      }
    }

    // 刚从受击硬直/击倒起身恢复：严禁瞬间秒放大招炸死玩家，但若被贴脸狂压仍会用常规普攻/技能1温和反拍（绝不变木桩）
    const isHurtNow = bot.state === 'hit' || bot.state === 'knockdown';
    const justRecovered = this.wasHurt && !isHurtNow;
    this.wasHurt = isHurtNow;
    if (justRecovered && !(bot.data && bot.data.isSoldier)) {
      if (this.escapeCounterCd <= 0 && d >= 2 && dist < 205) {
        this.escapeCounterCd = d >= 3 ? 1.15 : 1.45;
        const roll = Math.random();
        if (roll < (d >= 3 ? 0.72 : 0.62)) {
          // 温和反拍：只用普攻或技能1抢一拍，绝不秒放大招
          if (bot.cd.s1 <= 0 && roll < (d >= 3 ? 0.48 : 0.28)) inp.s1Pressed = true;
          else inp.attackPressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.34;
          this.attackCadence = d >= 3 ? 0.28 : 0.34;
          this.thinkTimer = 0.22;
          return;
        }
        if (roll < 0.86 && this.blockCooldown <= 0) {
          this.intent = 'block';
          this.blockHoldTime = 0;
          this.intentTimer = 0.20;
          this.thinkTimer = 0.22;
          inp.block = true;
          return;
        }
        this.intent = 'retreat';
        this.intentTimer = 0.18;
        return;
      }
      this.attackCadence = Math.min(this.attackCadence, d >= 3 ? 0.10 : 0.14);
      this.thinkTimer = Math.min(this.thinkTimer, 0.12);
    }

    // 第1关先锋小兵：简单普攻、少量格挡与走位（不放技能/大招/冲刺）
    if (bot.data && bot.data.isSoldier) {
      if (this.intent === 'block') {
        this.blockHoldTime += dt;
        if (this.blockHoldTime >= 0.30 || this.intentTimer <= 0 || !oppAttacking) {
          this.blockHoldTime = 0;
          this.blockCooldown = 1.35;
          this.intent = 'strike';
          this.intentTimer = 0.42;
        } else {
          inp.block = true;
          return;
        }
      }
      if (oppAttacking && dist < 185 && this.thinkTimer <= 0 && this.blockCooldown <= 0) {
        if (Math.random() < 0.12) {
          this.intent = 'block';
          this.blockHoldTime = 0;
          this.intentTimer = 0.20 + Math.random() * 0.10;
        }
        this.thinkTimer = 0.58 + Math.random() * 0.24;
      }

      if (this.intentTimer <= 0) {
        const r = Math.random();
        if (dist > 140) {
          this.intent = r < 0.80 ? 'approach' : 'wait';
          this.intentTimer = 0.35 + Math.random() * 0.30;
        } else {
          if (r < 0.52) this.intent = 'strike';
          else if (r < 0.78) this.intent = 'retreat';
          else if (r < 0.85 && this.blockCooldown <= 0) { this.intent = 'block'; this.blockHoldTime = 0; }
          else this.intent = 'wait';
          this.intentTimer = 0.36 + Math.random() * 0.28;
        }
      }

      if (this.intent === 'block') {
        inp.block = true;
      } else if (this.intent === 'approach') {
        inp.left = dir < 0;
        inp.right = dir > 0;
        if (dist < 126 && this.attackCadence <= 0) {
          inp.attackPressed = true;
          this.attackCadence = 0.48;
        }
      } else if (this.intent === 'retreat') {
        inp.left = dir > 0;
        inp.right = dir < 0;
      } else if (this.intent === 'strike') {
        inp.left = dir < 0 && dist > 98;
        inp.right = dir > 0 && dist > 98;
        if (dist < 134 && this.attackCadence <= 0) {
          inp.attackPressed = true;
          this.attackCadence = 0.42;
        }
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 0. 正在执行蓄力破防重斩（防止玩家一直架防不动，蓄力前摇清晰方便玩家弹反或绕背！）
    // -------------------------------------------------------------------------
    if (this.intent === 'guardBreak') {
      this.chargeTimer += dt;
      if (this.chargeTimer < 0.48 && dist < 195) {
        inp.attackHeld = true;
        return;
      }
      this.chargeTimer = 0;
      inp.attackHeld = false;
      this.intent = 'approach';
      this.intentTimer = 0.42;
      this.attackCadence = 0.38;
      return;
    }

    // -------------------------------------------------------------------------
    // 1. 温和格反：格挡成功后以有节奏的普通反击为主（不再动辄秒放大招秒杀玩家）
    // -------------------------------------------------------------------------
    if (bot.counterReady > 0 && dist < 205) {
      const riposteChance = d === 0 ? 0.16 : d === 1 ? 0.30 : d === 2 ? 0.42 : 0.56;
      this.blockHoldTime = 0;
      this.blockCooldown = enraged ? 1.35 : (d >= 3 ? 1.05 : 1.25);
      if (Math.random() < riposteChance) {
        if (bot.cd.s2 <= 0 && d >= 3 && Math.random() < 0.20) {
          inp.s2Pressed = true;
        } else {
          inp.attackPressed = true;
        }
        this.intent = 'approach';
        this.intentTimer = 0.46;
        this.attackCadence = d >= 3 ? 0.34 : 0.42;
        this.thinkTimer = 0.36;
        return;
      }
      this.intent = 'approach';
      this.intentTimer = 0.34;
    }

    // -------------------------------------------------------------------------
    // 2. 连防时长硬上限：绝不龟缩架防，松防后保持柔和攻击间隔
    // -------------------------------------------------------------------------
    if (this.intent === 'block') {
      this.blockHoldTime += dt;
      const maxHold = enraged ? 0.24 : d >= 3 ? 0.34 : d === 2 ? 0.36 : 0.40;
      const shouldRelease =
        this.blockHoldTime >= maxHold ||
        this.intentTimer <= 0 ||
        dist > 205 ||
        (!oppAttacking && this.blockHoldTime >= 0.14);

      if (!shouldRelease) {
        inp.block = true;
        return;
      }
      this.blockHoldTime = 0;
      this.blockCooldown = enraged ? 1.35 : d >= 3 ? 1.05 : 1.20;
      if (dist < 168) {
        if (bot.rage >= bot.maxRage && Math.random() < (d >= 3 ? 0.45 : 0.25)) {
          inp.ultPressed = true;
          this.intent = 'approach';
          this.intentTimer = 0.48;
          this.attackCadence = 0.44;
          return;
        }
        if (bot.cd.s1 <= 0 && Math.random() < (d >= 3 ? 0.36 : 0.22)) {
          inp.s1Pressed = true;
          this.intent = 'approach';
          this.intentTimer = 0.45;
          this.attackCadence = 0.40;
          return;
        }
        this.intent = 'combo';
        this.intentTimer = 0.42;
        inp.attackPressed = true;
        this.attackCadence = d >= 3 ? 0.32 : 0.38;
        return;
      }
      this.intent = 'approach';
      this.intentTimer = 0.34;
    }

    // -------------------------------------------------------------------------
    // 3. 受压反应决策（显著降低无脑硬顶大招概率，给玩家爽快的连招压制体验）
    // -------------------------------------------------------------------------
    if (oppAttacking && dist < 205 && this.thinkTimer <= 0) {
      const canBlockNow = this.blockCooldown <= 0;
      const blockChance = !canBlockNow
        ? 0
        : enraged
          ? 0.16
          : (d === 0 ? 0.12 : d === 1 ? 0.20 : d === 2 ? 0.26 : 0.32);

      const roll = Math.random();
      if (roll < blockChance) {
        this.intent = 'block';
        this.blockHoldTime = 0;
        this.intentTimer = enraged ? 0.18 : (0.20 + Math.random() * 0.12);
        this.thinkTimer = d >= 3 ? 0.34 : 0.42;
        inp.block = true;
        return;
      }

      if (d >= 2 && bot.state !== 'hit') {
        if (bot.rage >= bot.maxRage && dist < 300 && Math.random() < (enraged ? 0.34 : 0.20)) {
          inp.ultPressed = true;
          this.intent = 'approach';
          this.intentTimer = 0.54;
          this.attackCadence = 0.46;
          this.thinkTimer = 0.48;
          return;
        }
        if (bot.cd.s2 <= 0 && dist < 175 && Math.random() < (enraged ? 0.28 : 0.18)) {
          inp.s2Pressed = true;
          this.intent = 'approach';
          this.intentTimer = 0.48;
          this.attackCadence = 0.42;
          this.thinkTimer = 0.42;
          return;
        }
        if (bot.cd.dash <= 0 && Math.random() < 0.22) {
          inp.dashPressed = true;
          inp.left = dir > 0;
          inp.right = dir < 0;
          this.intent = 'approach';
          this.intentTimer = 0.36;
          this.thinkTimer = 0.38;
          return;
        }
      }
      this.thinkTimer = d === 0 ? 0.44 : d === 1 ? 0.36 : d === 2 ? 0.34 : 0.30;
    }

    // -------------------------------------------------------------------------
    // 4. 对手持续架防时：有节奏用技能或带明显前摇的蓄力破防
    // -------------------------------------------------------------------------
    if (oppBlocking && dist < 165 && d >= 2 && this.thinkTimer <= 0) {
      if (bot.cd.s1 <= 0 && Math.random() < 0.32) {
        inp.s1Pressed = true;
        this.intent = 'approach';
        this.intentTimer = 0.48;
        this.attackCadence = 0.38;
      } else if (Math.random() < (d >= 3 ? 0.38 : 0.24)) {
        this.intent = 'guardBreak';
        this.chargeTimer = 0;
        inp.attackPressed = true;
        inp.attackHeld = true;
      }
      this.thinkTimer = 0.48;
      return;
    }

    // -------------------------------------------------------------------------
    // 5. 常规主动进攻战术轮转（保持精彩攻防交互，同时留出清晰的弹反与绕背窗口）
    // -------------------------------------------------------------------------
    if (this.intentTimer <= 0) {
      const r = Math.random();
      if (dist > 280) {
        this.intent = r < (d >= 3 ? 0.56 : 0.72) ? 'approach' : 'dashIn';
        this.intentTimer = d >= 3 ? 0.34 : 0.40 + Math.random() * 0.22;
      } else if (dist > 148) {
        if (r < 0.48) this.intent = 'approach';
        else if (r < (d >= 3 ? 0.78 : 0.68)) this.intent = 'skillPoke';
        else if (r < 0.88) this.intent = 'strafe';
        else this.intent = 'retreat';
        this.intentTimer = d >= 3 ? 0.32 + Math.random() * 0.16 : 0.38 + Math.random() * 0.22;
      } else {
        if (r < (enraged ? 0.54 : d >= 3 ? 0.48 : 0.42)) this.intent = 'combo';
        else if (r < (d >= 3 ? 0.74 : 0.64)) this.intent = 'skillClose';
        else if (r < 0.90) this.intent = 'retreat';
        else if (this.blockCooldown <= 0) { this.intent = 'block'; this.blockHoldTime = 0; }
        else this.intent = 'retreat';
        this.intentTimer = d >= 3 ? 0.36 + Math.random() * 0.18 : 0.38 + Math.random() * 0.22;
      }
    }

    // 执行当前进攻意图（整体放缓连招间隔约 30%，告别窒息连压）
    if (this.intent === 'approach') {
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (dist < 142 && this.attackCadence <= 0) {
        inp.attackPressed = true;
        this.attackCadence = d >= 3 ? 0.32 : d === 2 ? 0.38 : 0.44;
      }
    } else if (this.intent === 'dashIn') {
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (bot.cd.dash <= 0) inp.dashPressed = true;
      this.intent = dist < 180 ? 'combo' : 'approach';
      this.intentTimer = 0.34;
    } else if (this.intent === 'retreat') {
      inp.left = dir > 0;
      inp.right = dir < 0;
      if (dist > 170 && bot.cd.s1 <= 0 && d >= 3 && Math.random() < 0.35) {
        inp.s1Pressed = true;
        this.intent = 'approach';
        this.attackCadence = 0.42;
      }
    } else if (this.intent === 'strafe') {
      if (Math.random() < 0.04) inp.jump = true;
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (dist < 138 && this.attackCadence <= 0) {
        inp.attackPressed = true;
        this.attackCadence = 0.36;
      }
    } else if (this.intent === 'combo') {
      inp.left = dir < 0 && dist > 94;
      inp.right = dir > 0 && dist > 94;
      const cad = enraged ? 0.30 : d >= 3 ? 0.34 : d === 2 ? 0.40 : d === 1 ? 0.42 : 0.48;
      if (dist < 150 && this.attackCadence <= 0) {
        if (bot.rage >= bot.maxRage && d >= 2 && Math.random() < (enraged ? 0.36 : 0.22)) {
          inp.ultPressed = true;
        } else if (bot.cd.s2 <= 0 && d >= 2 && Math.random() < 0.16) {
          inp.s2Pressed = true;
        } else {
          inp.attackPressed = true;
        }
        this.attackCadence = cad;
      }
    } else if (this.intent === 'skillPoke') {
      if (bot.rage >= bot.maxRage && dist < 440 && Math.random() < (d === 0 ? 0.18 : d >= 3 ? 0.62 : 0.38)) {
        inp.ultPressed = true;
      } else if (bot.cd.s1 <= 0 && Math.random() < (d === 0 ? 0.20 : d >= 3 ? 0.64 : 0.42)) {
        inp.s1Pressed = true;
      } else if (bot.cd.s2 <= 0 && dist < 240 && Math.random() < (d >= 3 ? 0.52 : 0.30)) {
        inp.s2Pressed = true;
      } else {
        inp.left = dir < 0;
        inp.right = dir > 0;
        if (dist < 142 && this.attackCadence <= 0) {
          inp.attackPressed = true;
          this.attackCadence = 0.34;
        }
      }
      this.intent = 'approach';
      this.intentTimer = 0.42;
      this.attackCadence = Math.max(this.attackCadence, 0.36);
    } else if (this.intent === 'skillClose') {
      if (bot.rage >= bot.maxRage && Math.random() < (d === 0 ? 0.18 : d >= 3 ? 0.65 : 0.42)) {
        inp.ultPressed = true;
      } else if (bot.cd.s2 <= 0 && Math.random() < (d >= 3 ? 0.60 : 0.38)) {
        inp.s2Pressed = true;
      } else if (bot.cd.s1 <= 0 && Math.random() < (d >= 3 ? 0.55 : 0.34)) {
        inp.s1Pressed = true;
      } else {
        inp.attackPressed = true;
        this.attackCadence = 0.34;
      }
      this.intent = 'approach';
      this.intentTimer = 0.46;
      this.attackCadence = Math.max(this.attackCadence, 0.36);
    }
  }
}

module.exports = { BotAI };
