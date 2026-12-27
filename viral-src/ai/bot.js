// Tactical AI opponent supporting 3 difficulty tiers:
// 0 = 初出茅庐 (Easy), 1 = 沙场老将 (Normal), 2 = 天下无双 (Hard)

export class BotAI {
  constructor(difficulty = 1) {
    this.difficulty = difficulty;
    this.thinkTimer = 0;
    this.intent = 'approach';
    this.intentTimer = 0.25;
  }

  reset() {
    this.thinkTimer = 0.25;
    this.intent = 'approach';
    this.intentTimer = 0.25;
  }

  update(bot, opp, dt) {
    const inp = bot.input;
    inp.left = false;
    inp.right = false;
    inp.jump = false;
    inp.block = false;

    const d = this.difficulty;
    const dist = Math.abs(opp.x - bot.x);
    const dir = opp.x >= bot.x ? 1 : -1;
    const oppAttacking = ['attack', 'skill1', 'skill2', 'ult'].includes(opp.state);

    this.thinkTimer -= dt;
    this.intentTimer -= dt;

    // Stage 1 infantry soldier: simple normal attack, block, and footwork only (no skills/ult/dash/jump)
    if (bot.data && bot.data.isSoldier) {
      if (oppAttacking && dist < 190 && this.thinkTimer <= 0) {
        if (Math.random() < 0.14) {
          this.intent = 'block';
          this.intentTimer = 0.22 + Math.random() * 0.16;
        }
        this.thinkTimer = 0.55 + Math.random() * 0.22;
      }

      if (this.intentTimer <= 0) {
        const r = Math.random();
        if (dist > 140) {
          this.intent = r < 0.80 ? 'approach' : 'wait';
          this.intentTimer = 0.35 + Math.random() * 0.30;
        } else {
          if (r < 0.48) this.intent = 'strike';
          else if (r < 0.72) this.intent = 'retreat';
          else if (r < 0.82) this.intent = 'block';
          else this.intent = 'wait';
          this.intentTimer = 0.34 + Math.random() * 0.28;
        }
      }

      if (this.intent === 'block') {
        inp.block = true;
      } else if (this.intent === 'approach') {
        inp.left = dir < 0;
        inp.right = dir > 0;
        if (dist < 126 && Math.random() < 0.06) inp.attackPressed = true;
      } else if (this.intent === 'retreat') {
        inp.left = dir > 0;
        inp.right = dir < 0;
      } else if (this.intent === 'strike') {
        inp.left = dir < 0 && dist > 98;
        inp.right = dir > 0 && dist > 98;
        if (dist < 134 && Math.random() < 0.09) inp.attackPressed = true;
      }
      return;
    }

    // Reactive blocking / parrying (d=3 is Boss tier for Tower Floor 3!)
    const blockChance = d === 0 ? 0.22 : d === 1 ? 0.42 : d === 2 ? 0.64 : 0.78;
    if (oppAttacking && dist < 210 && (this.thinkTimer <= 0 || bot.state === 'idle')) {
      if (Math.random() < blockChance) {
        this.intent = 'block';
        this.intentTimer = 0.26 + Math.random() * 0.16;
      } else if (bot.cd.dash <= 0 && Math.random() < (d >= 2 ? 0.36 : 0.26)) {
        inp.dashPressed = true;
        inp.left = dir > 0;
        inp.right = dir < 0;
      }
      this.thinkTimer = d === 0 ? 0.32 : d === 1 ? 0.20 : d === 2 ? 0.12 : 0.08;
    }

    if (this.intentTimer <= 0) {
      const r = Math.random();
      if (dist > 290) {
        this.intent = r < (d >= 3 ? 0.52 : 0.72) ? 'approach' : 'dashIn';
        this.intentTimer = d >= 3 ? 0.24 : 0.35 + Math.random() * 0.25;
      } else if (dist > 145) {
        if (r < (d >= 3 ? 0.38 : 0.44)) this.intent = 'approach';
        else if (r < (d >= 3 ? 0.50 : 0.64)) this.intent = 'strafe';
        else if (r < (d >= 3 ? 0.88 : 0.80)) this.intent = 'skillPoke';
        else this.intent = 'retreat';
        this.intentTimer = d >= 3 ? 0.20 + Math.random() * 0.14 : 0.28 + Math.random() * 0.24;
      } else {
        if (r < (d >= 3 ? 0.58 : 0.46)) this.intent = 'combo';
        else if (r < (d >= 3 ? 0.84 : 0.64)) this.intent = 'skillClose';
        else if (r < (d >= 3 ? 0.92 : 0.86)) this.intent = 'retreat';
        else this.intent = 'block';
        this.intentTimer = d >= 3 ? 0.16 + Math.random() * 0.14 : 0.25 + Math.random() * 0.25;
      }
    }

    if (this.intent === 'block') {
      inp.block = true;
      return;
    }

    if (this.intent === 'approach') {
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (dist < 135 && Math.random() < (d === 0 ? 0.06 : d === 1 ? 0.12 : d === 2 ? 0.22 : 0.38)) {
        inp.attackPressed = true;
      }
    } else if (this.intent === 'dashIn') {
      inp.left = dir < 0;
      inp.right = dir > 0;
      if (bot.cd.dash <= 0) inp.dashPressed = true;
      this.intent = 'approach';
    } else if (this.intent === 'retreat') {
      inp.left = dir > 0;
      inp.right = dir < 0;
      if (oppAttacking && Math.random() < (d >= 3 ? 0.55 : 0.25)) inp.block = true;
    } else if (this.intent === 'strafe') {
      if (Math.random() < 0.04) inp.jump = true;
      inp.left = dir < 0;
      inp.right = dir > 0;
    } else if (this.intent === 'combo') {
      inp.left = dir < 0 && dist > 90;
      inp.right = dir > 0 && dist > 90;
      const aggr = d === 0 ? 0.12 : d === 1 ? 0.22 : d === 2 ? 0.40 : 0.62;
      if (Math.random() < aggr) {
        inp.attackPressed = true;
      }
    } else if (this.intent === 'skillPoke') {
      if (bot.rage >= bot.maxRage && dist < 480 && Math.random() < (d === 0 ? 0.2 : d >= 3 ? 0.90 : 0.55)) {
        inp.ultPressed = true;
      } else if (bot.cd.s1 <= 0 && Math.random() < (d === 0 ? 0.2 : d >= 3 ? 0.78 : 0.48)) {
        inp.s1Pressed = true;
      } else if (bot.cd.s2 <= 0 && dist < 260 && Math.random() < (d >= 3 ? 0.65 : 0.35)) {
        inp.s2Pressed = true;
      } else {
        inp.left = dir < 0;
        inp.right = dir > 0;
      }
      this.intent = 'approach';
    } else if (this.intent === 'skillClose') {
      if (bot.rage >= bot.maxRage && Math.random() < (d === 0 ? 0.22 : d >= 3 ? 0.92 : 0.65)) {
        inp.ultPressed = true;
      } else if (bot.cd.s2 <= 0 && Math.random() < (d >= 3 ? 0.78 : 0.5)) {
        inp.s2Pressed = true;
      } else if (bot.cd.s1 <= 0 && Math.random() < (d >= 3 ? 0.72 : 0.45)) {
        inp.s1Pressed = true;
      } else {
        inp.attackPressed = true;
      }
      this.intent = 'combo';
    }
  }
}
