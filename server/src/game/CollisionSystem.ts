import type { GameRoom } from "./GameRoom.js";
import { AreaEffect } from "./AreaEffect.js";
import { ARENA_HEIGHT, ARENA_WIDTH } from "./constants.js";
import { distance, id } from "./utils.js";

export class CollisionSystem {
  constructor(private readonly room: GameRoom) {}

  update(dt: number): void {
    this.updateProjectiles();
    this.updateEffects();
    this.updateEnemyMelee();
    this.updatePickups(dt);
  }

  private updateProjectiles(): void {
    for (const projectile of [...this.room.projectiles.values()]) {
      if (
        projectile.expired ||
        projectile.x < -40 ||
        projectile.y < -40 ||
        projectile.x > ARENA_WIDTH + 40 ||
        projectile.y > ARENA_HEIGHT + 40
      ) {
        this.room.projectiles.delete(projectile.id);
        continue;
      }

      if (projectile.ownerTeam === "player") {
        for (const enemy of [...this.room.enemies.values()]) {
          if (distance(projectile, enemy) > projectile.radius + enemy.radius) continue;
          const owner = this.room.players.get(projectile.ownerId);
          if (projectile.aoeRadius > 0) {
            const effect = new AreaEffect({
              id: id("effect"),
              type: projectile.type === "ice" ? "trap" : "meteor",
              ownerId: projectile.ownerId,
              ownerTeam: "player",
              x: projectile.x,
              y: projectile.y,
              radius: projectile.aoeRadius,
              lifetime: 0.45,
              damage: projectile.damage,
              slowMultiplier: projectile.slowMultiplier,
              slowDuration: projectile.slowDuration,
              tickInterval: 1,
              singleHit: true
            });
            this.room.effects.set(effect.id, effect);
            this.room.projectiles.delete(projectile.id);
            break;
          }

          this.room.damageEnemy(enemy, projectile.damage, owner);
          if (projectile.slowDuration > 0) {
            enemy.applySlow(projectile.slowMultiplier, projectile.slowDuration, this.room.time);
          }
          if (projectile.pierce > 0) {
            projectile.pierce -= 1;
          } else {
            this.room.projectiles.delete(projectile.id);
            break;
          }
        }
        continue;
      }

      for (const player of this.room.players.values()) {
        if (!player.alive) continue;
        if (distance(projectile, player) > projectile.radius + player.radius) continue;
        this.room.damagePlayer(player, projectile.damage, projectile.x, projectile.y);
        this.room.projectiles.delete(projectile.id);
        break;
      }
    }
  }

  private updateEffects(): void {
    for (const effect of [...this.room.effects.values()]) {
      if (!effect.consumeTick()) continue;

      if (effect.ownerTeam === "player") {
        if (effect.damage > 0) {
          const owner = this.room.players.get(effect.ownerId);
          for (const enemy of [...this.room.enemies.values()]) {
            if (effect.singleHit && effect.hitIds.has(enemy.id)) continue;
            if (distance(effect, enemy) > effect.radius + enemy.radius) continue;
            effect.hitIds.add(enemy.id);
            this.room.damageEnemy(enemy, effect.damage, owner);
            if (effect.slowDuration > 0) {
              enemy.applySlow(effect.slowMultiplier, effect.slowDuration, this.room.time);
            }
          }
        }

        if (effect.heal > 0) {
          for (const player of this.room.players.values()) {
            if (!player.alive || distance(effect, player) > effect.radius + player.radius) continue;
            const healed = player.heal(effect.heal);
            if (healed > 0) {
              this.room.addEvent({ type: "heal", playerId: player.id, x: player.x, y: player.y, value: healed });
            }
          }
        }
        continue;
      }

      for (const player of this.room.players.values()) {
        if (!player.alive) continue;
        if (effect.singleHit && effect.hitIds.has(player.id)) continue;
        if (distance(effect, player) > effect.radius + player.radius) continue;
        effect.hitIds.add(player.id);
        this.room.damagePlayer(player, effect.damage, effect.x, effect.y);
      }
    }
  }

  private updateEnemyMelee(): void {
    for (const enemy of this.room.enemies.values()) {
      if (enemy.type === "spitter") continue;
      if (enemy.attackCooldown > 0) continue;
      const target = this.room.findNearestAlivePlayer(enemy.x, enemy.y);
      if (!target) continue;
      if (distance(enemy, target) <= enemy.radius + target.radius + 10) {
        this.room.damagePlayer(target, enemy.damage, enemy.x, enemy.y);
        enemy.attackCooldown = enemy.attackInterval;
      }
    }
  }

  private updatePickups(dt: number): void {
    for (const pickup of [...this.room.pickups.values()]) {
      pickup.update(dt);
      if (pickup.expired) {
        this.room.pickups.delete(pickup.id);
        continue;
      }

      for (const player of this.room.players.values()) {
        if (!player.alive || distance(pickup, player) > pickup.radius + player.radius + 12) continue;
        if (pickup.type === "gold") {
          player.gold += pickup.value;
          player.matchGoldEarned += pickup.value;
          this.room.addEvent({ type: "coin", playerId: player.id, x: pickup.x, y: pickup.y, value: pickup.value });
        } else {
          player.matchXpEarned += pickup.value;
          const leveled = player.addXp(pickup.value);
          this.room.addEvent({ type: "xp", playerId: player.id, x: pickup.x, y: pickup.y, value: pickup.value });
          if (leveled) {
            this.room.addEvent({ type: "level", playerId: player.id, x: player.x, y: player.y, text: `Level ${player.level}` });
          }
        }
        this.room.pickups.delete(pickup.id);
        break;
      }
    }
  }
}
