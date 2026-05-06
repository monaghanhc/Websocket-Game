import type { PickupSnapshot, PickupType } from "@dungeon-party/shared";

export class Pickup {
  id: string;
  type: PickupType;
  x: number;
  y: number;
  value: number;
  lifetime = 25;
  radius = 14;

  constructor(params: { id: string; type: PickupType; x: number; y: number; value: number }) {
    this.id = params.id;
    this.type = params.type;
    this.x = params.x;
    this.y = params.y;
    this.value = params.value;
  }

  update(dt: number): void {
    this.lifetime -= dt;
  }

  get expired(): boolean {
    return this.lifetime <= 0;
  }

  snapshot(): PickupSnapshot {
    return {
      id: this.id,
      type: this.type,
      x: Math.round(this.x),
      y: Math.round(this.y),
      value: this.value
    };
  }
}
