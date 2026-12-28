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
  }

  reset() {
    this.thinkTimer = 0.22;
    this.intent = 'approach';
    this.intentTimer = 0.25;
    this.blockHoldTime = 0;
    this.blockCooldown = 0;
    this.chargeTimer = 0;
    this.attackCadence = 0;
    this.wasHurt = false;
    this.escapeCounterCd = 0;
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
    const oppAttacking = ['attack', 'heavy', 'charge', 'skill1', 'skill2', 'ult', 'plunge', 'crouchAtk'].includes(opp.state);
    const oppBlocking = opp.state === 'block';

    this.thinkTimer -= dt;
    this.intentTimer -= dt;
    if (this.blockCooldown > 0) this.blockCooldown = Math.max(0, this.blockCooldown - dt);
    if (this.attackCadence > 0) this.attackCadence = Math.max(0, this.attackCadence - dt);
    if (this.escapeCounterCd > 0) this.escapeCounterCd = Math.max(0, this.escapeCounterCd - dt);

    // 刚从受击硬直/击倒起身脱身瞬间：带 2.2s 内置冷却的节奏反打（既防无脑按死，又给玩家留出拉扯与弹反窗口！）
    const isHurtNow = bot.state === 'hurt' || bot.state === 'knockdown';
    const justRecovered = this.wasHurt && !isHurtNow;
    this.wasHurt = isHurtNow;
    if (justRecovered && this.escapeCounterCd <= 0 && d >= 2 && !(bot.data && bot.data.isSoldier) && dist < 210) {
      const triggerRate = d >= 3 ? (enraged ? 0.45 : 0.38) : 0.26;
      if (Math.random() < triggerRate) {
        this.escapeCounterCd = d >= 3 ? 2.6 : 2.8;
        this.attackCadence = 0;
        this.thinkTimer = 0;
        if (bot.rage >= bot.maxRage && Math.random() < 0.50) {
          inp.ultPressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.42;
          return;
        }
        if (bot.cd.s2 <= 0 && Math.random() < (d >= 3 ? 0.46 : 0.28)) {
          inp.s2Pressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.42;
          return;
        }
        if (bot.cd.s1 <= 0 && Math.random() < (d >= 3 ? 0.42 : 0.26)) {
          inp.s1Pressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.40;
          return;
        }
        if (oppAttacking && this.blockCooldown <= 0 && Math.random() < (d >= 3 ? 0.38 : 0.26)) {
          this.intent = 'block';
          this.blockHoldTime = 0;
          this.intentTimer = 0.24;
          inp.block = true;
          return;
        }
        inp.attackPressed = true;
        this.intent = 'combo';
        this.intentTimer = 0.40;
        this.attackCadence = d >= 3 ? 0.21 : 0.28;
        return;
      }
    }

    // 第1关先锋小兵：简单普攻、少量格挡与走位（不放技能/大招/冲刺）
    if (bot.data && bot.data.isSoldier) {
      if (this.intent === 'block') {
        this.blockHoldTime += dt;
        if (this.blockHoldTime >= 0.32 || this.intentTimer <= 0 || !oppAttacking) {
          this.blockHoldTime = 0;
          this.blockCooldown = 1.25;
          this.intent = 'strike';
          this.intentTimer = 0.42;
        } else {
          inp.block = true;
          return;
        }
      }
      if (oppAttacking && dist < 185 && this.thinkTimer <= 0 && this.blockCooldown <= 0) {
        if (Math.random() < 0.14) {
          this.intent = 'block';
          this.blockHoldTime = 0;
          this.intentTimer = 0.22 + Math.random() * 0.12;
        }
        this.thinkTimer = 0.55 + Math.random() * 0.22;
      }

      if (this.intentTimer <= 0) {
        const r = Math.random();
        if (dist > 140) {
          this.intent = r < 0.80 ? 'approach' : 'wait';
          this.intentTimer = 0.35 + Math.random() * 0.30;
        } else {
          if (r < 0.54) this.intent = 'strike';
          else if (r < 0.78) this.intent = 'retreat';
          else if (r < 0.86 && this.blockCooldown <= 0) { this.intent = 'block'; this.blockHoldTime = 0; }
          else this.intent = 'wait';
          this.intentTimer = 0.34 + Math.random() * 0.28;
        }
      }

      if (this.intent === 'block') {
        inp.block = true;
      } else if (this.intent === 'approach') {
        inp.left = dir < 0;
        inp.right = dir > 0;
        if (dist < 126 && this.attackCadence <= 0) {
          inp.attackPressed = true;
          this.attackCadence = 0.46;
        }
      } else if (this.intent === 'retreat') {
        inp.left = dir > 0;
        inp.right = dir < 0;
      } else if (this.intent === 'strike') {
        inp.left = dir < 0 && dist > 98;
        inp.right = dir > 0 && dist > 98;
        if (dist < 134 && this.attackCadence <= 0) {
          inp.attackPressed = true;
          this.attackCadence = 0.38;
        }
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 0. 正在执行蓄力破防重斩（防止玩家一直架防当铁王八）
    // -------------------------------------------------------------------------
    if (this.intent === 'guardBreak') {
      this.chargeTimer += dt;
      if (this.chargeTimer < 0.42 && dist < 195) {
        inp.attackHeld = true;
        return;
      }
      // 松开蓄力释放重斩破防，随即接连招
      this.chargeTimer = 0;
      inp.attackHeld = false;
      this.intent = 'combo';
      this.intentTimer = 0.48;
      this.attackCadence = 0.16;
      return;
    }

    // -------------------------------------------------------------------------
    // 1. 宗师格反：只要格挡/弹反成功（counterReady > 0），立刻松防打反击或霸体技！
    // -------------------------------------------------------------------------
    if (bot.counterReady > 0 && dist < 215) {
      const riposteChance = d === 0 ? 0.22 : d === 1 ? 0.48 : d === 2 ? 0.74 : 0.90;
      this.blockHoldTime = 0;
      this.blockCooldown = enraged ? 1.15 : (d >= 3 ? 0.78 : 0.92);
      if (Math.random() < riposteChance) {
        if (bot.rage >= bot.maxRage && d >= 2 && Math.random() < 0.45) {
          inp.ultPressed = true;
        } else if (bot.cd.s2 <= 0 && d >= 3 && Math.random() < 0.35) {
          inp.s2Pressed = true;
        } else {
          inp.attackPressed = true; // 触发原生黄金格反！
        }
        this.intent = 'combo';
        this.intentTimer = 0.52;
        this.attackCadence = 0.18;
        this.thinkTimer = 0.24;
        return;
      }
      this.intent = 'skillClose';
      this.intentTimer = 0.32;
    }

    // -------------------------------------------------------------------------
    // 2. 连防时长硬上限：绝不允许一直架着防守！最多架 0.28~0.44 秒必须破壳反击！
    // -------------------------------------------------------------------------
    if (this.intent === 'block') {
      this.blockHoldTime += dt;
      const maxHold = enraged ? 0.26 : d >= 3 ? 0.40 : d === 2 ? 0.44 : 0.48;
      const shouldRelease =
        this.blockHoldTime >= maxHold ||
        this.intentTimer <= 0 ||
        dist > 205 ||
        (!oppAttacking && this.blockHoldTime >= 0.15);

      if (!shouldRelease) {
        inp.block = true;
        return;
      }
      // 强制松防进入冷却，并直接反打！
      this.blockHoldTime = 0;
      this.blockCooldown = enraged ? 1.20 : d >= 3 ? 0.78 : 0.95;
      if (dist < 175) {
        if (bot.rage >= bot.maxRage && Math.random() < (d >= 3 ? 0.85 : 0.55)) {
          inp.ultPressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.45;
          return;
        }
        if (bot.cd.s2 <= 0 && Math.random() < (d >= 3 ? 0.62 : 0.38)) {
          inp.s2Pressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.45;
          return;
        }
        if (bot.cd.s1 <= 0 && Math.random() < (d >= 3 ? 0.55 : 0.34)) {
          inp.s1Pressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.45;
          return;
        }
        // 直接转入连招反攻
        this.intent = 'combo';
        this.intentTimer = 0.46 + Math.random() * 0.22;
        inp.attackPressed = true;
        this.attackCadence = 0.16;
        return;
      }
      this.intent = 'approach';
      this.intentTimer = 0.30;
    }

    // -------------------------------------------------------------------------
    // 3. 受压反应决策（仅在不处于 block 且 blockCooldown === 0 时才会判定短暂格挡！）
    // -------------------------------------------------------------------------
    if (oppAttacking && dist < 210 && this.thinkTimer <= 0) {
      const canBlockNow = this.blockCooldown <= 0;
      const blockChance = !canBlockNow
        ? 0
        : enraged
          ? 0.22
          : (d === 0 ? 0.16 : d === 1 ? 0.28 : d === 2 ? 0.38 : 0.44);

      const roll = Math.random();
      if (roll < blockChance) {
        this.intent = 'block';
        this.blockHoldTime = 0;
        this.intentTimer = enraged ? 0.20 : (0.22 + Math.random() * 0.14);
        this.thinkTimer = d >= 3 ? 0.22 : 0.28;
        inp.block = true;
        return;
      }

      // 不架防时积极反制：霸体大招 / 技能硬顶 / 闪避反打！
      if (d >= 2) {
        if (bot.rage >= bot.maxRage && dist < 340 && Math.random() < (enraged ? 0.72 : 0.48)) {
          inp.ultPressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.50;
          this.thinkTimer = 0.34;
          return;
        }
        if (bot.cd.s2 <= 0 && dist < 190 && Math.random() < (enraged ? 0.58 : 0.38)) {
          inp.s2Pressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.48;
          this.thinkTimer = 0.28;
          return;
        }
        if (bot.cd.dash <= 0 && Math.random() < 0.32) {
          inp.dashPressed = true;
          inp.left = dir > 0;
          inp.right = dir < 0;
          this.intent = 'skillPoke';
          this.intentTimer = 0.28;
          this.thinkTimer = 0.24;
          return;
        }
      }
      this.thinkTimer = d === 0 ? 0.34 : d === 1 ? 0.26 : 0.20;
    }

    // -------------------------------------------------------------------------
    // 4. 对手持续架防时：宗师 AI 主动用蓄力重斩或破防技打开局面
    // -------------------------------------------------------------------------
    if (oppBlocking && dist < 165 && d >= 2 && this.thinkTimer <= 0) {
      if (bot.cd.s1 <= 0 && Math.random() < 0.45) {
        inp.s1Pressed = true;
        this.intent = 'combo';
        this.intentTimer = 0.42;
      } else if (Math.random() < (d >= 3 ? 0.55 : 0.35)) {
        this.intent = 'guardBreak';
        this.chargeTimer = 0;
        inp.attackPressed = true;
        inp.attackHeld = true;
      }
      this.thinkTimer = 0.36;
      return;
    }

    // -------------------------------------------------------------------------
    // 5. 常规主动进攻战术轮转（高难 Boss 极具进攻侵略性，绝不消极防守）
    // -------------------------------------------------------------------------
    if (this.intentTimer <= 0) {
      const r = Math.random();
      if (dist > 280) {
        this.intent = r < (d >= 3 ? 0.44 : 0.65) ? 'approach' : 'dashIn';
        this.intentTimer = d >= 3 ? 0.26 : 0.34 + Math.random() * 0.22;
      } else if (dist > 148) {
        if (r < (enraged ? 0.46 : 0.42)) this.intent = 'approach';
        else if (r < (d >= 3 ? 0.86 : 0.76)) this.intent = 'skillPoke';
        else if (r < 0.94) this.intent = 'strafe';
        else this.intent = 'retreat';
        this.intentTimer = d >= 3 ? 0.24 + Math.random() * 0.14 : 0.30 + Math.random() * 0.22;
      } else {
        if (r < (enraged ? 0.64 : d >= 3 ? 0.58 : 0.48)) this.intent = 'combo';
        else if (r < (d >= 3 ? 0.90 : 0.76)) this.intent = 'skillClose';
        else if (r < 0.96) this.intent = 'retreat';
        else if (this.blockCooldown <= 0) { this.intent = 'block'; this.blockHoldTime = 0; }
        else this.intent = 'combo';
        this.intentTimer = d >= 3 ? 0.32 + Math.random() * 0.18 : 0.30 + Math.random() * 0.22;
      }
    }

    // 执行当前进攻意图
    if (this.intent === 'approach') {
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (dist < 142 && this.attackCadence <= 0) {
        inp.attackPressed = true;
        this.attackCadence = d >= 3 ? 0.17 : d === 2 ? 0.22 : 0.32;
      }
    } else if (this.intent === 'dashIn') {
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (bot.cd.dash <= 0) inp.dashPressed = true;
      this.intent = dist < 180 ? 'combo' : 'approach';
      this.intentTimer = 0.28;
    } else if (this.intent === 'retreat') {
      inp.left = dir > 0;
      inp.right = dir < 0;
      // 稍微后撤后立刻寻找技能反打，不再原地架防卡死
      if (dist > 155 && bot.cd.s1 <= 0 && d >= 2) {
        inp.s1Pressed = true;
        this.intent = 'approach';
      }
    } else if (this.intent === 'strafe') {
      if (Math.random() < 0.05) inp.jump = true;
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (dist < 138 && this.attackCadence <= 0) {
        inp.attackPressed = true;
        this.attackCadence = 0.22;
      }
    } else if (this.intent === 'combo') {
      inp.left = dir < 0 && dist > 92;
      inp.right = dir > 0 && dist > 92;
      const cad = enraged ? 0.20 : d >= 3 ? 0.24 : d === 2 ? 0.28 : d === 1 ? 0.30 : 0.40;
      if (dist < 152 && this.attackCadence <= 0) {
        if (bot.rage >= bot.maxRage && d >= 2 && Math.random() < (enraged ? 0.52 : 0.32)) {
          inp.ultPressed = true;
        } else if (bot.cd.s2 <= 0 && d >= 2 && Math.random() < 0.20) {
          inp.s2Pressed = true;
        } else {
          inp.attackPressed = true;
        }
        this.attackCadence = cad;
      }
    } else if (this.intent === 'skillPoke') {
      if (bot.rage >= bot.maxRage && dist < 480 && Math.random() < (d === 0 ? 0.25 : d >= 3 ? 0.90 : 0.60)) {
        inp.ultPressed = true;
      } else if (bot.cd.s1 <= 0 && Math.random() < (d === 0 ? 0.25 : d >= 3 ? 0.82 : 0.55)) {
        inp.s1Pressed = true;
      } else if (bot.cd.s2 <= 0 && dist < 260 && Math.random() < (d >= 3 ? 0.72 : 0.42)) {
        inp.s2Pressed = true;
      } else {
        inp.left = dir < 0;
        inp.right = dir > 0;
        if (dist < 142 && this.attackCadence <= 0) {
          inp.attackPressed = true;
          this.attackCadence = 0.18;
        }
      }
      this.intent = 'combo';
      this.intentTimer = 0.34;
    } else if (this.intent === 'skillClose') {
      if (bot.rage >= bot.maxRage && Math.random() < (d === 0 ? 0.25 : d >= 3 ? 0.92 : 0.68)) {
        inp.ultPressed = true;
      } else if (bot.cd.s2 <= 0 && Math.random() < (d >= 3 ? 0.80 : 0.54)) {
        inp.s2Pressed = true;
      } else if (bot.cd.s1 <= 0 && Math.random() < (d >= 3 ? 0.74 : 0.48)) {
        inp.s1Pressed = true;
      } else {
        inp.attackPressed = true;
        this.attackCadence = 0.16;
      }
      this.intent = 'combo';
      this.intentTimer = 0.42;
    }
  }
}

module.exports = { BotAI };
