import type { EnemySnapshot, EnemyType } from "@dungeon-party/shared";
import type { GameRoom } from "./GameRoom.js";
import { ARENA_HEIGHT, ARENA_WIDTH } from "./constants.js";
import { Projectile } from "./Projectile.js";
import { clamp, distance, id, normalize } from "./utils.js";

interface EnemyStats {
  hp: number;
  speed: number;
  radius: number;
  damage: number;
  attackInterval: number;
}

function statsFor(type: EnemyType, wave: number, playerCount: number): EnemyStats {
  const waveScale = 1 + wave * 0.1 + Math.max(0, playerCount - 1) * 0.16;
  if (type === "runner") {
    return { hp: 30 * waveScale, speed: 205 + wave * 2, radius: 15, damage: 9 + wave, attackInterval: 0.7 };
  }
  if (type === "spitter") {
    return { hp: 42 * waveScale, speed: 102, radius: 18, damage: 9 + wave * 0.9, attackInterval: 1.5 };
  }
  if (type === "tank") {
    return { hp: 115 * waveScale, speed: 72, radius: 31, damage: 18 + wave * 1.5, attackInterval: 1.05 };
  }
  if (type === "boss") {
    return { hp: 900 * waveScale, speed: 80, radius: 56, damage: 26 + wave * 2, attackInterval: 1.15 };
  }
  return { hp: 48 * waveScale, speed: 126 + wave, radius: 20, damage: 12 + wave, attackInterval: 0.85 };
}

export class Enemy {
  id: string;
  type: EnemyType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  damage: number;
  attackInterval: number;
  attackCooldown = 0;
  rangedCooldown = 0;
  slowUntil = 0;
  slowMultiplier = 1;
  tauntTargetId?: string;
  tauntUntil = 0;

  constructor(type: EnemyType, wave: number, playerCount: number, x: number, y: number) {
    const stats = statsFor(type, wave, playerCount);
    this.id = id("enemy");
    this.type = type;
    this.x = x;
    this.y = y;
    this.hp = stats.hp;
    this.maxHp = stats.hp;
    this.speed = stats.speed;
    this.radius = stats.radius;
    this.damage = stats.damage;
    this.attackInterval = stats.attackInterval;
    this.rangedCooldown = Math.random() * 0.8;
  }

  update(room: GameRoom, dt: number): void {
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.rangedCooldown = Math.max(0, this.rangedCooldown - dt);
    if (this.slowUntil > 0 && this.slowUntil <= room.time) {
      this.slowUntil = 0;
      this.slowMultiplier = 1;
    }

    const target =
      this.tauntTargetId && this.tauntUntil > room.time
        ? room.players.get(this.tauntTargetId)
        : room.findNearestAlivePlayer(this.x, this.y);
    if (!target || !target.alive) return;

    const toTarget = normalize(target.x - this.x, target.y - this.y);
    const targetDistance = distance(this, target);
    const slow = this.slowUntil > room.time ? this.slowMultiplier : 1;
    const speed = this.speed * slow;

    if (this.type === "spitter") {
      if (targetDistance < 510 && this.rangedCooldown <= 0) {
        const direction = normalize(target.x - this.x, target.y - this.y);
        const projectile = new Projectile({
          id: id("projectile"),
          type: "spit",
          ownerId: this.id,
          ownerTeam: "enemy",
          x: this.x + direction.x * (this.radius + 8),
          y: this.y + direction.y * (this.radius + 8),
          vx: direction.x * 330,
          vy: direction.y * 330,
          radius: 8,
          damage: this.damage,
          lifetime: 2.7
        });
        room.projectiles.set(projectile.id, projectile);
        this.rangedCooldown = this.attackInterval;
      }

      const desired = targetDistance < 260 ? -1 : targetDistance > 380 ? 1 : 0;
      this.move(toTarget.x * desired, toTarget.y * desired, speed, dt);
      return;
    }

    const stopDistance = this.radius + target.radius + 8;
    if (targetDistance > stopDistance) {
      this.move(toTarget.x, toTarget.y, speed, dt);
    }
  }

  move(dx: number, dy: number, speed: number, dt: number): void {
    if (dx === 0 && dy === 0) return;
    const direction = normalize(dx, dy);
    this.x = clamp(this.x + direction.x * speed * dt, this.radius, ARENA_WIDTH - this.radius);
    this.y = clamp(this.y + direction.y * speed * dt, this.radius, ARENA_HEIGHT - this.radius);
  }

  applySlow(multiplier: number, duration: number, time: number): void {
    if (multiplier >= this.slowMultiplier && this.slowUntil > time) return;
    this.slowMultiplier = multiplier;
    this.slowUntil = time + duration;
  }

  snapshot(): EnemySnapshot {
    return {
      id: this.id,
      type: this.type,
      x: Math.round(this.x),
      y: Math.round(this.y),
      radius: this.radius,
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: Math.round(this.maxHp),
      slowed: this.slowUntil > 0,
      isBoss: this.type === "boss"
    };
  }
}
