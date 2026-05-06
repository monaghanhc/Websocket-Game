import type { ProjectileSnapshot, ProjectileType } from "@dungeon-party/shared";

export class Projectile {
  id: string;
  type: ProjectileType;
  ownerId: string;
  ownerTeam: "player" | "enemy";
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  lifetime: number;
  pierce: number;
  aoeRadius: number;
  slowMultiplier: number;
  slowDuration: number;

  constructor(params: {
    id: string;
    type: ProjectileType;
    ownerId: string;
    ownerTeam: "player" | "enemy";
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    damage: number;
    lifetime: number;
    pierce?: number;
    aoeRadius?: number;
    slowMultiplier?: number;
    slowDuration?: number;
  }) {
    this.id = params.id;
    this.type = params.type;
    this.ownerId = params.ownerId;
    this.ownerTeam = params.ownerTeam;
    this.x = params.x;
    this.y = params.y;
    this.vx = params.vx;
    this.vy = params.vy;
    this.radius = params.radius;
    this.damage = params.damage;
    this.lifetime = params.lifetime;
    this.pierce = params.pierce ?? 0;
    this.aoeRadius = params.aoeRadius ?? 0;
    this.slowMultiplier = params.slowMultiplier ?? 1;
    this.slowDuration = params.slowDuration ?? 0;
  }

  update(dt: number): void {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.lifetime -= dt;
  }

  get expired(): boolean {
    return this.lifetime <= 0;
  }

  snapshot(): ProjectileSnapshot {
    return {
      id: this.id,
      type: this.type,
      ownerTeam: this.ownerTeam,
      x: Math.round(this.x),
      y: Math.round(this.y),
      radius: this.radius,
      angle: Math.atan2(this.vy, this.vx)
    };
  }
}
