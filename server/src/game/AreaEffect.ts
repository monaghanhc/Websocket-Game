import type { EffectSnapshot, EffectType } from "@dungeon-party/shared";

export class AreaEffect {
  id: string;
  type: EffectType;
  ownerId: string;
  ownerTeam: "player" | "enemy";
  x: number;
  y: number;
  radius: number;
  lifetime: number;
  maxLifetime: number;
  damage: number;
  heal: number;
  slowMultiplier: number;
  slowDuration: number;
  tickInterval: number;
  tickTimer = 0;
  singleHit: boolean;
  hitIds = new Set<string>();

  constructor(params: {
    id: string;
    type: EffectType;
    ownerId: string;
    ownerTeam: "player" | "enemy";
    x: number;
    y: number;
    radius: number;
    lifetime: number;
    damage?: number;
    heal?: number;
    slowMultiplier?: number;
    slowDuration?: number;
    tickInterval?: number;
    singleHit?: boolean;
  }) {
    this.id = params.id;
    this.type = params.type;
    this.ownerId = params.ownerId;
    this.ownerTeam = params.ownerTeam;
    this.x = params.x;
    this.y = params.y;
    this.radius = params.radius;
    this.lifetime = params.lifetime;
    this.maxLifetime = params.lifetime;
    this.damage = params.damage ?? 0;
    this.heal = params.heal ?? 0;
    this.slowMultiplier = params.slowMultiplier ?? 1;
    this.slowDuration = params.slowDuration ?? 0;
    this.tickInterval = params.tickInterval ?? 0.5;
    this.singleHit = params.singleHit ?? false;
  }

  update(dt: number): void {
    this.lifetime -= dt;
    this.tickTimer -= dt;
  }

  consumeTick(): boolean {
    if (this.tickTimer > 0) return false;
    this.tickTimer = this.tickInterval;
    return true;
  }

  get expired(): boolean {
    return this.lifetime <= 0;
  }

  snapshot(): EffectSnapshot {
    return {
      id: this.id,
      type: this.type,
      ownerTeam: this.ownerTeam,
      x: Math.round(this.x),
      y: Math.round(this.y),
      radius: this.radius,
      lifetime: Math.max(0, Number(this.lifetime.toFixed(2))),
      maxLifetime: this.maxLifetime
    };
  }
}
