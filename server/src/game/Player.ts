import type {
  AbilitySlot,
  PlayerClass,
  PlayerInput,
  PlayerSnapshot,
  UpgradeOption,
  Vec2
} from "@dungeon-party/shared";
import { ARENA_HEIGHT, ARENA_WIDTH, CLASS_STATS } from "./constants.js";
import { clamp, id, normalize } from "./utils.js";

const EMPTY_INPUT: PlayerInput = {
  seq: 0,
  up: false,
  down: false,
  left: false,
  right: false,
  aim: { x: 1, y: 0 },
  attack: false,
  abilities: { q: false, e: false, r: false }
};

export class Player {
  readonly id: string;
  readonly token: string;
  userId?: string;
  name: string;
  classType: PlayerClass;
  profileLevel?: number;
  classLevel?: number;
  title?: string;
  skinId?: string;
  skinPalette?: string;
  socketId: string;
  connected = true;
  disconnectedAt = 0;
  ready = false;
  isHost = false;
  x: number;
  y: number;
  aim: Vec2 = { x: 1, y: 0 };
  hp: number;
  shield = 0;
  shieldUntil = 0;
  blockUntil = 0;
  invulnerableUntil = 0;
  alive = true;
  level = 1;
  xp = 0;
  matchXpEarned = 0;
  gold = 0;
  matchGoldEarned = 0;
  score = 0;
  kills = 0;
  bossKills = 0;
  cooldowns: Record<AbilitySlot, number> = { basic: 0, q: 0, e: 0, r: 0 };
  cooldownMax: Record<AbilitySlot, number>;
  input: PlayerInput = EMPTY_INPUT;
  lastInputSeq = 0;
  upgradeChoices: UpgradeOption[] = [];
  moveSpeedBonus = 0;
  damageBonus = 0;
  cooldownReduction = 0;
  maxHealthBonus = 0;
  projectilePierce = 0;
  healingZoneBonus = 0;
  shieldBonus = 0;
  bonusDashCharges = 0;
  dashCharges = 1;
  dashRecharge = 0;

  constructor(params: {
    socketId: string;
    name: string;
    classType: PlayerClass;
    token?: string;
    userId?: string;
    x: number;
    y: number;
    profileLevel?: number;
    classLevel?: number;
    title?: string;
    skinId?: string;
    skinPalette?: string;
  }) {
    this.id = id("player");
    this.token = params.token ?? id("token");
    this.socketId = params.socketId;
    this.name = params.name;
    this.classType = params.classType;
    this.userId = params.userId;
    this.profileLevel = params.profileLevel;
    this.classLevel = params.classLevel;
    this.title = params.title;
    this.skinId = params.skinId;
    this.skinPalette = params.skinPalette;
    this.x = params.x;
    this.y = params.y;
    this.hp = this.maxHp;
    this.cooldownMax = this.baseCooldowns();
  }

  applyProfileMeta(meta: {
    userId?: string;
    name?: string;
    profileLevel?: number;
    classLevel?: number;
    title?: string;
    skinId?: string;
    skinPalette?: string;
  }): void {
    this.userId = meta.userId ?? this.userId;
    this.name = meta.name ?? this.name;
    this.profileLevel = meta.profileLevel ?? this.profileLevel;
    this.classLevel = meta.classLevel ?? this.classLevel;
    this.title = meta.title ?? this.title;
    this.skinId = meta.skinId ?? this.skinId;
    this.skinPalette = meta.skinPalette ?? this.skinPalette;
  }

  get stats() {
    return CLASS_STATS[this.classType];
  }

  get radius(): number {
    return this.stats.radius;
  }

  get maxHp(): number {
    return this.stats.maxHp + this.maxHealthBonus;
  }

  get xpToNext(): number {
    return 55 + this.level * 35;
  }

  get speed(): number {
    return this.stats.speed * (1 + this.moveSpeedBonus);
  }

  get maxDashCharges(): number {
    return this.classType === "archer" ? 1 + this.bonusDashCharges : 0;
  }

  baseCooldowns(): Record<AbilitySlot, number> {
    const stats = CLASS_STATS[this.classType];
    return {
      basic: stats.basicCooldown,
      q: stats.cooldowns.q,
      e: stats.cooldowns.e,
      r: stats.cooldowns.r
    };
  }

  cooldownFor(slot: AbilitySlot): number {
    const base = this.baseCooldowns()[slot];
    if (slot === "basic") return base * Math.max(0.45, 1 - this.cooldownReduction);
    return base * Math.max(0.55, 1 - this.cooldownReduction);
  }

  setCooldown(slot: AbilitySlot): void {
    const cooldown = this.cooldownFor(slot);
    this.cooldowns[slot] = cooldown;
    this.cooldownMax[slot] = cooldown;
  }

  updateInput(input: PlayerInput): void {
    if (input.seq < this.lastInputSeq) return;
    this.lastInputSeq = input.seq;
    const aim = normalize(Number(input.aim?.x ?? 1), Number(input.aim?.y ?? 0));
    this.aim = aim;
    this.input = {
      seq: input.seq,
      up: Boolean(input.up),
      down: Boolean(input.down),
      left: Boolean(input.left),
      right: Boolean(input.right),
      aim,
      attack: Boolean(input.attack),
      abilities: {
        q: Boolean(input.abilities?.q),
        e: Boolean(input.abilities?.e),
        r: Boolean(input.abilities?.r)
      },
      sentAt: typeof input.sentAt === "number" ? input.sentAt : undefined
    };
  }

  update(dt: number, phaseAllowsMovement: boolean): void {
    for (const slot of Object.keys(this.cooldowns) as AbilitySlot[]) {
      this.cooldowns[slot] = Math.max(0, this.cooldowns[slot] - dt);
    }

    if (this.classType === "archer" && this.dashCharges < this.maxDashCharges) {
      this.dashRecharge -= dt;
      if (this.dashRecharge <= 0) {
        this.dashCharges += 1;
        this.dashRecharge = this.cooldownFor("q");
      }
      this.cooldowns.q = this.dashCharges > 0 ? 0 : this.dashRecharge;
    }

    if (!phaseAllowsMovement || !this.alive || !this.connected) return;

    let dx = 0;
    let dy = 0;
    if (this.input.up) dy -= 1;
    if (this.input.down) dy += 1;
    if (this.input.left) dx -= 1;
    if (this.input.right) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const direction = normalize(dx, dy);
      this.x = clamp(this.x + direction.x * this.speed * dt, this.radius, ARENA_WIDTH - this.radius);
      this.y = clamp(this.y + direction.y * this.speed * dt, this.radius, ARENA_HEIGHT - this.radius);
    }
  }

  resetForGame(spawn: Vec2): void {
    this.x = spawn.x;
    this.y = spawn.y;
    this.resetMatchBonuses();
    this.hp = this.maxHp;
    this.shield = 0;
    this.alive = true;
    this.ready = false;
    this.level = 1;
    this.xp = 0;
    this.matchXpEarned = 0;
    this.gold = 0;
    this.matchGoldEarned = 0;
    this.score = 0;
    this.kills = 0;
    this.bossKills = 0;
    this.cooldowns = { basic: 0, q: 0, e: 0, r: 0 };
    this.cooldownMax = this.baseCooldowns();
    this.upgradeChoices = [];
    this.dashCharges = this.maxDashCharges;
    this.dashRecharge = this.cooldownFor("q");
  }

  private resetMatchBonuses(): void {
    const passiveRanks = Math.max(0, (this.classLevel ?? 1) - 1);
    this.moveSpeedBonus = 0;
    this.damageBonus = 0;
    this.cooldownReduction = 0;
    this.maxHealthBonus = 0;
    this.projectilePierce = 0;
    this.healingZoneBonus = 0;
    this.shieldBonus = 0;
    this.bonusDashCharges = 0;

    if (this.classType === "knight") this.maxHealthBonus += passiveRanks * 3;
    if (this.classType === "archer") this.cooldownReduction += passiveRanks * 0.01;
    if (this.classType === "mage") this.damageBonus += passiveRanks * 0.015;
    if (this.classType === "healer") {
      this.healingZoneBonus += passiveRanks * 0.02;
      this.shieldBonus += passiveRanks * 0.01;
    }
  }

  revive(healthRatio = 0.45): void {
    this.alive = true;
    this.hp = Math.max(1, Math.floor(this.maxHp * healthRatio));
  }

  heal(amount: number): number {
    if (!this.alive) return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    return this.hp - before;
  }

  addShield(amount: number, durationSeconds: number, time: number): void {
    this.shield = Math.min(this.maxHp, this.shield + amount);
    this.shieldUntil = Math.max(this.shieldUntil, time + durationSeconds);
  }

  takeDamage(amount: number, time: number): number {
    if (!this.alive || time < this.invulnerableUntil) return 0;
    const reduced = time < this.blockUntil ? amount * 0.28 : amount;
    let remaining = reduced;
    if (this.shield > 0) {
      const blocked = Math.min(this.shield, remaining);
      this.shield -= blocked;
      remaining -= blocked;
    }
    if (remaining > 0) {
      this.hp -= remaining;
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
    }
    return Math.round(reduced);
  }

  addXp(value: number): boolean {
    this.xp += value;
    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.maxHealthBonus += 5;
      this.hp = Math.min(this.maxHp, this.hp + 18);
      leveled = true;
    }
    return leveled;
  }

  snapshot(): PlayerSnapshot {
    return {
      id: this.id,
      userId: this.userId,
      name: this.name,
      classType: this.classType,
      profileLevel: this.profileLevel,
      classLevel: this.classLevel,
      title: this.title,
      skinId: this.skinId,
      skinPalette: this.skinPalette,
      x: Math.round(this.x),
      y: Math.round(this.y),
      radius: this.radius,
      aim: this.aim,
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.maxHp,
      shield: Math.round(this.shield),
      level: this.level,
      xp: Math.round(this.xp),
      xpToNext: this.xpToNext,
      gold: this.gold,
      score: this.score,
      kills: this.kills,
      alive: this.alive,
      connected: this.connected,
      ready: this.ready,
      cooldowns: {
        basic: { remaining: Number(this.cooldowns.basic.toFixed(2)), max: this.cooldownMax.basic },
        q: { remaining: Number(this.cooldowns.q.toFixed(2)), max: this.cooldownMax.q },
        e: { remaining: Number(this.cooldowns.e.toFixed(2)), max: this.cooldownMax.e },
        r: { remaining: Number(this.cooldowns.r.toFixed(2)), max: this.cooldownMax.r }
      },
      dashCharges: this.dashCharges,
      maxDashCharges: this.maxDashCharges,
      upgradeChoices: this.upgradeChoices.length > 0 ? this.upgradeChoices : undefined
    };
  }
}
