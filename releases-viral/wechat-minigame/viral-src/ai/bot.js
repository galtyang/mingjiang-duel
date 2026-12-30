// Tactical AI opponent supporting 4 difficulty tiers:
// 0 = 初出茅庐 (Easy), 1 = 沙场老将 (Normal), 2 = 天下无双 (Master), 3 = 宗师镇关 (Boss)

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
    // 防无脑普攻复读识破系统（Anti-Mash Adaptation）
    this.mashHeat = 0;
    this.mashDecay = 0;
    this.prevOppState = 'idle';
    this.prevOppStep = 0;
    this.riposteCd = 0;
  }

  reset() {
    this.thinkTimer = 0.20;
    this.intent = 'approach';
    this.intentTimer = 0.24;
    this.blockHoldTime = 0;
    this.blockCooldown = 0;
    this.chargeTimer = 0;
    this.attackCadence = 0;
    this.wasHurt = false;
    this.escapeCounterCd = 0;
    this.breatherTimer = 0;
    this.mashHeat = 0;
    this.mashDecay = 0;
    this.prevOppState = 'idle';
    this.prevOppStep = 0;
    this.riposteCd = 0;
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
    if (this.riposteCd > 0) this.riposteCd = Math.max(0, this.riposteCd - dt);

    // -------------------------------------------------------------------------
    // 实时追踪玩家是否在「闭眼无脑一直按普攻」（Anti-Mash 识破）
    // 一旦玩家穿插格挡、闪避、蓄力一闪、绕背斩或技能，热度迅速下降奖励战术交互！
    // -------------------------------------------------------------------------
    const curOppStep = opp.comboStep || 0;
    if (opp.state !== this.prevOppState || curOppStep !== this.prevOppStep) {
      if (opp.state === 'attack') {
        this.mashHeat = Math.min(7, this.mashHeat + 1.0);
        this.mashDecay = 2.1;
      } else if (['block', 'dash', 'backstab', 'charge', 'heavy', 'counter', 'skill1', 'skill2', 'ult'].includes(opp.state)) {
        this.mashHeat = Math.max(0, this.mashHeat - 2.6);
      }
      this.prevOppState = opp.state;
      this.prevOppStep = curOppStep;
    }
    if (this.mashDecay > 0) {
      this.mashDecay = Math.max(0, this.mashDecay - dt);
    } else if (this.mashHeat > 0) {
      this.mashHeat = Math.max(0, this.mashHeat - dt * 1.6);
    }

    const isMashing = d >= 1 && this.mashHeat >= (d >= 2 ? 0.95 : 2.2);

    // -------------------------------------------------------------------------
    // 铁律红线：绝不把玩家无限连到死！
    // AI 对玩家连击达 3 段或玩家触发震气脱身时强制停手后撤留空档；玩家倒地时不压死起身
    // -------------------------------------------------------------------------
    if (opp.slot === 0 && !(bot.data && bot.data.isSoldier)) {
      if ((bot.comboCounter >= 3 && opp.state === 'hit') || (opp.escapeBurstLock && opp.escapeBurstLock > 0)) {
        this.breatherTimer = Math.max(this.breatherTimer, d >= 3 ? 0.42 : 0.52);
        this.intent = 'retreat';
        this.intentTimer = 0.26;
        this.attackCadence = Math.max(this.attackCadence, d >= 2 ? 0.30 : 0.40);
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

    const activateInstantGuard = (holdDur = 0.24) => {
      this.blockCooldown = 0;
      this.intent = 'block';
      this.blockHoldTime = 0;
      this.intentTimer = holdDur;
      inp.block = true;
      // 消除 p1 先于 p2 执行 updateFighter 导致的慢半帧无法举盾帧陷阱
      if (['idle', 'walk', 'crouch'].includes(bot.state)) {
        bot.state = 'block';
        bot.parryWindow = d >= 2 ? 0.24 : 0.18;
      }
    };

    // -------------------------------------------------------------------------
    // 受击硬直/击倒恢复第一帧（彻底消灭玩家无脑普攻无限帧陷阱！）
    // 老将(d=1)、无双(d=2)与Boss(d=3)出硬直遇贴脸挥刀优先架盾弹反、绕背穿身或无敌后闪脱离！
    // -------------------------------------------------------------------------
    const isHurtNow = bot.state === 'hit' || bot.state === 'knockdown';
    const justRecovered = this.wasHurt && !isHurtNow;
    this.wasHurt = isHurtNow;
    if (justRecovered && !(bot.data && bot.data.isSoldier) && d >= 1) {
      if (dist < 225 && (oppAttacking || isMashing)) {
        const guardEscapeChance = d >= 3 ? 0.94 : d === 2 ? (isMashing ? 0.94 : 0.84) : (isMashing ? 0.82 : 0.60);
        if (this.escapeCounterCd <= 0 && Math.random() < guardEscapeChance) {
          this.escapeCounterCd = d >= 2 ? 0.30 : 0.55;
          if (isMashing && dist < 195 && (!bot.cd || (bot.cd.backstab || 0) <= 0) && Math.random() < (d >= 2 ? 0.55 : 0.38)) {
            bot.counterReady = 0;
            inp.crouch = true;
            inp.attackPressed = true;
            this.intent = 'combo';
            this.intentTimer = 0.54;
            this.attackCadence = d >= 2 ? 0.10 : 0.15;
            this.thinkTimer = 0.18;
            return;
          }
          const useBackdash = bot.cd.dash <= 0 && Math.random() < (d >= 2 ? 0.20 : 0.16);
          if (useBackdash) {
            inp.dashPressed = true;
            inp.left = dir > 0;
            inp.right = dir < 0;
            this.intent = 'skillPoke';
            this.intentTimer = 0.24;
            this.thinkTimer = 0.14;
            return;
          }
          // 立即同帧举盾拦截玩家下一刀，触发完美弹反反打！
          activateInstantGuard(0.26);
          this.thinkTimer = 0.16;
          return;
        }
      } else if (dist < 205 && this.escapeCounterCd <= 0) {
        // 玩家收招空档期：果断抢拍反击（绝不刚起身秒放大招，用 s1/s2 或快速普攻拿回先手）
        const counterAttackChance = d >= 3 ? 0.76 : d === 2 ? 0.72 : 0.48;
        if (Math.random() < counterAttackChance) {
          this.escapeCounterCd = d >= 2 ? 0.50 : 0.82;
          if (bot.cd.s1 <= 0 && Math.random() < (d >= 2 ? 0.48 : 0.30)) inp.s1Pressed = true;
          else if (bot.cd.s2 <= 0 && d >= 2 && Math.random() < 0.34) inp.s2Pressed = true;
          else {
            bot.counterReady = 0;
            inp.attackPressed = true;
          }
          this.intent = 'combo';
          this.intentTimer = 0.38;
          this.attackCadence = d >= 2 ? 0.20 : 0.28;
          this.thinkTimer = 0.18;
          return;
        }
      }
      this.attackCadence = Math.min(this.attackCadence, d >= 2 ? 0.08 : 0.14);
      this.thinkTimer = Math.min(this.thinkTimer, 0.10);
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
    // 0. 正在执行蓄力破防重斩（惩罚一直架防不动的玩家，前摇清晰方便玩家弹反或绕背！）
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
      this.intentTimer = 0.36;
      this.attackCadence = 0.30;
      return;
    }

    const botActionableGround = (bot.y >= 504) && ['idle', 'walk', 'crouch', 'block'].includes(bot.state);
    const canBackstabCounter = d >= 1 && botActionableGround && (!bot.cd || (bot.cd.backstab || 0) <= 0) && dist < 195;
    const triggerBackstabCounter = () => {
      bot.counterReady = 0;
      if (bot.state === 'block') bot.state = 'idle';
      inp.block = false;
      inp.crouch = true;
      inp.attackPressed = true;
      this.blockHoldTime = 0;
      this.intent = 'combo';
      this.intentTimer = 0.56;
      this.attackCadence = d >= 2 ? 0.10 : 0.15;
      this.thinkTimer = d >= 2 ? 0.16 : 0.24;
    };

    // 判断对手是否正处于普攻/技能的前中段危险刀锋期（尚未进入收招后摇）
    const oppMoveDur = opp.stateDur || 0.34;
    const oppBladeActive = oppAttacking && opp.state !== 'charge' && (opp.stateTime || 0) < oppMoveDur * 0.72;

    // -------------------------------------------------------------------------
    // 1. 格挡/弹反成功后的实打实伤害反击（识破无脑连砍时可直接疾影绕背穿身反斩，绝不站桩吃磨血！）
    // -------------------------------------------------------------------------
    if (bot.counterReady > 0 && dist < 220) {
      // 玩家无脑狂按普攻被挡住：老将/无双无需继续硬吃磨血，直接无敌疾影绕背穿到玩家身后破招反打！
      if (canBackstabCounter && (isMashing || oppBladeActive) && Math.random() < (d >= 2 ? 0.85 : (isMashing ? 0.74 : 0.45))) {
        triggerBackstabCounter();
        return;
      }
      if (d >= 1 && oppBladeActive && this.blockHoldTime < 0.42 && !(d >= 1 && bot.rage >= bot.maxRage)) {
        this.intent = 'block';
        this.intentTimer = Math.max(this.intentTimer, 0.16);
        inp.block = true;
        return;
      }

      const baseRiposte = d === 0 ? 0.12 : d === 1 ? 0.84 : 0.96;
      const riposteChance = isMashing ? Math.min(0.99, baseRiposte + 0.15) : baseRiposte;
      this.blockHoldTime = 0;
      this.blockCooldown = d === 0 ? 1.45 : d === 1 ? (isMashing ? 0.26 : 0.58) : (isMashing ? 0.18 : 0.38);
      if (Math.random() < riposteChance) {
        bot.counterReady = 0; // 清零以打出实打实扣血的反击连段（而非 0 伤害推开）！
        if (bot.rage >= bot.maxRage && d >= 1 && Math.random() < (d >= 2 ? 0.65 : 0.42)) {
          inp.ultPressed = true;
        } else if (bot.cd.s2 <= 0 && d >= 1 && Math.random() < (d >= 2 ? 0.68 : 0.54)) {
          inp.s2Pressed = true;
        } else if (bot.cd.s1 <= 0 && d >= 1 && Math.random() < (d >= 2 ? 0.68 : 0.54)) {
          inp.s1Pressed = true;
        } else {
          inp.attackPressed = true;
        }
        this.intent = 'combo';
        this.intentTimer = 0.55;
        this.attackCadence = d >= 2 ? 0.11 : 0.14;
        this.thinkTimer = 0.16;
        return;
      }
      bot.counterReady = 0;
      this.intent = 'combo';
      this.intentTimer = 0.36;
    }

    // -------------------------------------------------------------------------
    // 2. 连防时长硬上限：绝不长时间硬吃 20% 磨血，识破连砍果断绕背或抓停刀瞬间反击！
    // -------------------------------------------------------------------------
    if (this.intent === 'block') {
      this.blockHoldTime += dt;
      if (canBackstabCounter && isMashing && this.blockHoldTime >= 0.08 && Math.random() < (d >= 2 ? 0.82 : 0.66)) {
        triggerBackstabCounter();
        return;
      }
      const maxHold = oppAttacking ? (d >= 1 ? 0.42 : 0.34) : 0.10;
      const shouldRelease =
        this.blockHoldTime >= maxHold ||
        dist > 225 ||
        (!oppAttacking && this.blockHoldTime >= 0.09);

      if (!shouldRelease) {
        inp.block = true;
        return;
      }
      this.blockHoldTime = 0;
      this.blockCooldown = d === 0 ? 1.40 : d === 1 ? (isMashing ? 0.28 : 0.60) : (isMashing ? 0.20 : 0.40);
      bot.counterReady = 0;
      if (dist < 195) {
        if (canBackstabCounter && (isMashing || oppBladeActive) && Math.random() < (d >= 2 ? 0.78 : (isMashing ? 0.65 : 0.42))) {
          triggerBackstabCounter();
          return;
        }
        if (bot.rage >= bot.maxRage && d >= 1 && Math.random() < (d >= 2 ? 0.58 : 0.38)) {
          inp.ultPressed = true;
          this.intent = 'approach';
          this.intentTimer = 0.46;
          this.attackCadence = 0.30;
          return;
        }
        if (bot.cd.s2 <= 0 && d >= 1 && Math.random() < (d >= 2 ? 0.60 : 0.46)) {
          inp.s2Pressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.46;
          this.attackCadence = 0.18;
          return;
        }
        if (bot.cd.s1 <= 0 && d >= 1 && Math.random() < (d >= 2 ? 0.60 : 0.46)) {
          inp.s1Pressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.46;
          this.attackCadence = 0.18;
          return;
        }
        this.intent = 'combo';
        this.intentTimer = 0.52;
        inp.attackPressed = true;
        this.attackCadence = d >= 2 ? 0.11 : 0.14;
        return;
      }
      this.intent = 'approach';
      this.intentTimer = 0.24;
    }

    // -------------------------------------------------------------------------
    // 3. 受压反应决策（识破无脑连点普攻时同帧架盾弹反、疾影绕背穿身或后闪差合！）
    // -------------------------------------------------------------------------
    const reactReady = this.thinkTimer <= 0 || (isMashing && bot.state !== 'block');
    if (oppAttacking && dist < 245 && reactReady) {
      // 玩家无脑复读普攻：老将/无双直接施展无敌疾影绕背斩穿到身后一刀破招，专治闭眼按普攻！
      if (canBackstabCounter && isMashing && Math.random() < (d >= 2 ? 0.72 : 0.58)) {
        triggerBackstabCounter();
        return;
      }

      // 面对玩家破防技（蓄力重斩/绕背）：无双与老将优先尝试闪避而非硬挡！
      const oppGuardBreaker = opp.state === 'charge' || opp.state === 'heavy' || opp.state === 'backstab';
      if (oppGuardBreaker && d >= 1 && bot.cd.dash <= 0 && Math.random() < (d >= 2 ? 0.42 : 0.22)) {
        inp.dashPressed = true;
        inp.left = dir > 0;
        inp.right = dir < 0;
        this.intent = 'skillPoke';
        this.intentTimer = 0.28;
        this.thinkTimer = 0.28;
        return;
      }

      const canBlockNow = (this.blockCooldown <= 0 || (isMashing && d >= 2)) && !oppGuardBreaker;
      let blockChance = 0;
      if (canBlockNow) {
        if (d === 0) blockChance = 0.10;
        else if (d === 1) blockChance = isMashing ? 0.86 : 0.40;
        else if (d === 2) blockChance = isMashing ? 0.99 : 0.58;
        else blockChance = isMashing ? 0.99 : (enraged ? 0.48 : 0.60);
      }

      const roll = Math.random();
      if (roll < blockChance) {
        activateInstantGuard(0.22 + Math.random() * 0.08);
        this.thinkTimer = d >= 2 ? 0.16 : 0.24;
        return;
      }

      if (d >= 1 && bot.state !== 'hit') {
        if (d >= 2 && bot.rage >= bot.maxRage && dist < 300 && Math.random() < (enraged ? 0.40 : 0.28)) {
          inp.ultPressed = true;
          this.intent = 'approach';
          this.intentTimer = 0.50;
          this.attackCadence = 0.38;
          this.thinkTimer = 0.36;
          return;
        }
        if (bot.cd.dash <= 0 && Math.random() < (d >= 2 ? 0.38 : 0.22)) {
          inp.dashPressed = true;
          inp.left = dir > 0;
          inp.right = dir < 0;
          this.intent = 'skillPoke';
          this.intentTimer = 0.28;
          this.thinkTimer = 0.26;
          return;
        }
        if (d >= 2 && bot.cd.s2 <= 0 && dist < 185 && Math.random() < 0.30) {
          inp.s2Pressed = true;
          this.intent = 'combo';
          this.intentTimer = 0.42;
          this.attackCadence = 0.30;
          this.thinkTimer = 0.30;
          return;
        }
      }
      this.thinkTimer = d === 0 ? 0.48 : d === 1 ? 0.26 : 0.18;
    }

    // -------------------------------------------------------------------------
    // 4. 对手持续架防时：老将/无双主动用技能或带明显前摇的蓄力重斩破防
    // -------------------------------------------------------------------------
    if (oppBlocking && dist < 170 && d >= 1 && this.thinkTimer <= 0) {
      if (bot.cd.s1 <= 0 && Math.random() < (d >= 2 ? 0.42 : 0.25)) {
        inp.s1Pressed = true;
        this.intent = 'combo';
        this.intentTimer = 0.42;
        this.attackCadence = 0.30;
      } else if (Math.random() < (d >= 2 ? 0.44 : 0.22)) {
        this.intent = 'guardBreak';
        this.chargeTimer = 0;
        inp.attackPressed = true;
        inp.attackHeld = true;
      }
      this.thinkTimer = d >= 2 ? 0.36 : 0.48;
      return;
    }

    // -------------------------------------------------------------------------
    // 5. 常规主动进攻战术轮转（初出悠闲给机会；老将稳健连段；无双高频突进+技能连携！）
    // -------------------------------------------------------------------------
    if (this.intentTimer <= 0) {
      const r = Math.random();
      if (dist > 265) {
        this.intent = (d >= 1 && r < (d >= 2 ? 0.52 : 0.28)) ? 'dashIn' : 'approach';
        this.intentTimer = d === 0 ? 0.46 : d === 1 ? 0.34 : 0.26;
      } else if (dist > 145) {
        if (d === 0) {
          this.intent = r < 0.62 ? 'approach' : (r < 0.80 ? 'strafe' : 'retreat');
        } else if (d === 1) {
          if (r < 0.48) this.intent = 'approach';
          else if (r < 0.78) this.intent = 'skillPoke';
          else if (r < 0.90) this.intent = 'strafe';
          else this.intent = 'retreat';
        } else {
          if (r < 0.38) this.intent = 'dashIn';
          else if (r < 0.82) this.intent = 'skillPoke';
          else if (r < 0.93) this.intent = 'approach';
          else this.intent = 'strafe';
        }
        this.intentTimer = d === 0 ? 0.46 : d === 1 ? 0.32 : 0.24;
      } else {
        if (d === 0) {
          this.intent = r < 0.38 ? 'combo' : (r < 0.72 ? 'retreat' : 'strafe');
        } else if (d === 1) {
          if (r < 0.52) this.intent = 'combo';
          else if (r < 0.78) this.intent = 'skillClose';
          else if (r < 0.90 && this.blockCooldown <= 0) { this.intent = 'block'; this.blockHoldTime = 0; }
          else this.intent = 'retreat';
        } else {
          if (r < (enraged ? 0.62 : 0.58)) this.intent = 'combo';
          else if (r < 0.88) this.intent = 'skillClose';
          else if (this.blockCooldown <= 0) { this.intent = 'block'; this.blockHoldTime = 0; }
          else this.intent = 'strafe';
        }
        this.intentTimer = d === 0 ? 0.48 : d === 1 ? 0.36 : 0.28;
      }
    }

    // 执行当前进攻意图（分档攻速：初出慢 0.50s，老将中快 0.26s，无双凌厉连段 0.18s，但打满3刀必触发顶部停手保护！）
    if (this.intent === 'approach') {
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (dist < 146 && this.attackCadence <= 0) {
        inp.attackPressed = true;
        this.attackCadence = d === 0 ? 0.50 : d === 1 ? 0.28 : 0.20;
        if (d >= 1) {
          this.intent = 'combo';
          this.intentTimer = 0.36;
        }
      }
    } else if (this.intent === 'dashIn') {
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (bot.cd.dash <= 0) inp.dashPressed = true;
      this.intent = dist < 190 ? 'combo' : 'approach';
      this.intentTimer = 0.28;
    } else if (this.intent === 'retreat') {
      inp.left = dir > 0;
      inp.right = dir < 0;
      if (dist > 165 && bot.cd.s1 <= 0 && d >= 2 && Math.random() < 0.45) {
        inp.s1Pressed = true;
        this.intent = 'approach';
        this.attackCadence = 0.28;
      }
    } else if (this.intent === 'strafe') {
      if (Math.random() < 0.04) inp.jump = true;
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (dist < 142 && this.attackCadence <= 0) {
        inp.attackPressed = true;
        this.attackCadence = d === 0 ? 0.48 : 0.26;
      }
    } else if (this.intent === 'combo') {
      inp.left = dir < 0 && dist > 68;
      inp.right = dir > 0 && dist > 68;
      const cad = d === 0 ? 0.52 : d === 1 ? 0.16 : 0.12;
      if (dist < 172 && this.attackCadence <= 0) {
        if (bot.rage >= bot.maxRage && d >= 1 && Math.random() < (d >= 2 ? 0.48 : 0.28)) {
          inp.ultPressed = true;
        } else if (bot.cd.s2 <= 0 && d >= 1 && Math.random() < (d >= 2 ? 0.34 : 0.22)) {
          inp.s2Pressed = true;
        } else if (bot.cd.s1 <= 0 && d >= 1 && bot.comboStep >= 1 && Math.random() < (d >= 2 ? 0.36 : 0.24)) {
          inp.s1Pressed = true;
        } else {
          bot.counterReady = 0;
          inp.attackPressed = true;
        }
        this.attackCadence = cad;
      }
    } else if (this.intent === 'skillPoke') {
      if (bot.rage >= bot.maxRage && dist < 440 && Math.random() < (d === 0 ? 0.12 : d === 1 ? 0.42 : 0.68)) {
        inp.ultPressed = true;
      } else if (bot.cd.s1 <= 0 && Math.random() < (d === 0 ? 0.16 : d === 1 ? 0.55 : 0.78)) {
        inp.s1Pressed = true;
      } else if (bot.cd.s2 <= 0 && dist < 245 && Math.random() < (d === 1 ? 0.42 : 0.65)) {
        inp.s2Pressed = true;
      } else {
        inp.left = dir < 0;
        inp.right = dir > 0;
        if (dist < 146 && this.attackCadence <= 0) {
          inp.attackPressed = true;
          this.attackCadence = d === 0 ? 0.48 : 0.24;
        }
      }
      this.intent = 'combo';
      this.intentTimer = 0.34;
      this.attackCadence = Math.max(this.attackCadence, d >= 2 ? 0.22 : 0.30);
    } else if (this.intent === 'skillClose') {
      if (bot.rage >= bot.maxRage && Math.random() < (d === 0 ? 0.14 : d === 1 ? 0.45 : 0.72)) {
        inp.ultPressed = true;
      } else if (bot.cd.s2 <= 0 && Math.random() < (d === 1 ? 0.52 : 0.72)) {
        inp.s2Pressed = true;
      } else if (bot.cd.s1 <= 0 && Math.random() < (d === 1 ? 0.48 : 0.68)) {
        inp.s1Pressed = true;
      } else {
        inp.attackPressed = true;
        this.attackCadence = d >= 2 ? 0.20 : 0.28;
      }
      this.intent = 'combo';
      this.intentTimer = 0.38;
      this.attackCadence = Math.max(this.attackCadence, d >= 2 ? 0.22 : 0.30);
    }
  }
}

module.exports = { BotAI };
