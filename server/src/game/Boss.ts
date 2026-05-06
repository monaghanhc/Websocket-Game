import type { GameRoom } from "./GameRoom.js";
import { AreaEffect } from "./AreaEffect.js";
import { Enemy } from "./Enemy.js";
import { Projectile } from "./Projectile.js";
import { id, normalize } from "./utils.js";

export class Boss extends Enemy {
  specialCooldown = 3;
  pattern = 0;

  constructor(wave: number, playerCount: number, x: number, y: number) {
    super("boss", wave, playerCount, x, y);
    this.id = id("boss");
  }

  override update(room: GameRoom, dt: number): void {
    super.update(room, dt);
    this.specialCooldown -= dt;
    if (this.specialCooldown > 0) return;

    this.pattern = (this.pattern + 1) % 2;
    this.specialCooldown = this.pattern === 0 ? 4.2 : 5.4;

    if (this.pattern === 0) {
      for (let i = 0; i < 14; i += 1) {
        const angle = (Math.PI * 2 * i) / 14;
        const direction = { x: Math.cos(angle), y: Math.sin(angle) };
        const projectile = new Projectile({
          id: id("projectile"),
          type: "bossOrb",
          ownerId: this.id,
          ownerTeam: "enemy",
          x: this.x + direction.x * 58,
          y: this.y + direction.y * 58,
          vx: direction.x * 260,
          vy: direction.y * 260,
          radius: 12,
          damage: this.damage * 0.72,
          lifetime: 4.2
        });
        room.projectiles.set(projectile.id, projectile);
      }
      room.addEvent({ type: "boss", x: this.x, y: this.y, text: "Boss barrage" });
      return;
    }

    const target = room.findNearestAlivePlayer(this.x, this.y);
    const direction = target ? normalize(target.x - this.x, target.y - this.y) : { x: 1, y: 0 };
    const effect = new AreaEffect({
      id: id("effect"),
      type: "bossSlam",
      ownerId: this.id,
      ownerTeam: "enemy",
      x: this.x + direction.x * 150,
      y: this.y + direction.y * 150,
      radius: 175,
      lifetime: 0.65,
      damage: this.damage * 1.8,
      tickInterval: 0.45,
      singleHit: true
    });
    room.effects.set(effect.id, effect);
    room.addEvent({ type: "boss", x: effect.x, y: effect.y, text: "Ground slam" });
  }
}
