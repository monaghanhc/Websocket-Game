import type { AbilitySlot } from "@dungeon-party/shared";
import type { GameRoom } from "./GameRoom.js";
import type { Player } from "./Player.js";
import { ARENA_HEIGHT, ARENA_WIDTH } from "./constants.js";
import { AreaEffect } from "./AreaEffect.js";
import { Projectile } from "./Projectile.js";
import { clamp, id, normalize } from "./utils.js";

export class AbilitySystem {
  constructor(private readonly room: GameRoom) {}

  updatePlayer(player: Player): void {
    if (!player.alive || !player.connected || this.room.phase !== "playing") return;
    if (player.input.attack) this.useBasic(player);
    if (player.input.abilities.q) this.useAbility(player, "q");
    if (player.input.abilities.e) this.useAbility(player, "e");
    if (player.input.abilities.r) this.useAbility(player, "r");
  }

  private damage(player: Player, base: number): number {
    return Math.round(base * (1 + player.damageBonus));
  }

  private useBasic(player: Player): void {
    if (player.cooldowns.basic > 0) return;
    player.setCooldown("basic");
    const direction = normalize(player.aim.x, player.aim.y);

    if (player.classType === "knight") {
      const effect = new AreaEffect({
        id: id("effect"),
        type: "slash",
        ownerId: player.id,
        ownerTeam: "player",
        x: player.x + direction.x * 48,
        y: player.y + direction.y * 48,
        radius: 70,
        lifetime: 0.16,
        damage: this.damage(player, player.stats.basicDamage),
        tickInterval: 1,
        singleHit: true
      });
      this.room.effects.set(effect.id, effect);
      this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: "slash" });
      return;
    }

    const speed = player.classType === "archer" ? 610 : 470;
    const projectile = new Projectile({
      id: id("projectile"),
      type: player.classType === "archer" ? "arrow" : "bolt",
      ownerId: player.id,
      ownerTeam: "player",
      x: player.x + direction.x * (player.radius + 8),
      y: player.y + direction.y * (player.radius + 8),
      vx: direction.x * speed,
      vy: direction.y * speed,
      radius: player.classType === "archer" ? 6 : 8,
      damage: this.damage(player, player.stats.basicDamage),
      lifetime: 2,
      pierce: player.projectilePierce
    });
    this.room.projectiles.set(projectile.id, projectile);
    this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: "basic" });
  }

  private useAbility(player: Player, slot: Exclude<AbilitySlot, "basic">): void {
    if (player.classType === "archer" && slot === "q") {
      if (player.dashCharges <= 0) return;
      this.archerDash(player);
      player.dashCharges -= 1;
      if (player.dashCharges <= 0) {
        player.dashRecharge = player.cooldownFor("q");
        player.cooldowns.q = player.dashRecharge;
        player.cooldownMax.q = player.dashRecharge;
      }
      return;
    }

    if (player.cooldowns[slot] > 0) return;
    const used =
      player.classType === "knight"
        ? this.knightAbility(player, slot)
        : player.classType === "mage"
          ? this.mageAbility(player, slot)
          : player.classType === "healer"
            ? this.healerAbility(player, slot)
            : this.archerAbility(player, slot);
    if (used) player.setCooldown(slot);
  }

  private knightAbility(player: Player, slot: Exclude<AbilitySlot, "basic">): boolean {
    if (slot === "q") {
      player.blockUntil = this.room.time + 2.5;
      player.addShield(28 * (1 + player.shieldBonus), 2.5, this.room.time);
      const effect = new AreaEffect({
        id: id("effect"),
        type: "shield",
        ownerId: player.id,
        ownerTeam: "player",
        x: player.x,
        y: player.y,
        radius: 64,
        lifetime: 0.5
      });
      this.room.effects.set(effect.id, effect);
      this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: "block" });
      return true;
    }

    if (slot === "e") {
      for (const enemy of this.room.enemies.values()) {
        const dx = enemy.x - player.x;
        const dy = enemy.y - player.y;
        if (Math.hypot(dx, dy) <= 260) {
          enemy.tauntTargetId = player.id;
          enemy.tauntUntil = this.room.time + 4.2;
        }
      }
      const effect = new AreaEffect({
        id: id("effect"),
        type: "taunt",
        ownerId: player.id,
        ownerTeam: "player",
        x: player.x,
        y: player.y,
        radius: 260,
        lifetime: 0.5
      });
      this.room.effects.set(effect.id, effect);
      this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: "taunt" });
      return true;
    }

    const effect = new AreaEffect({
      id: id("effect"),
      type: "shockwave",
      ownerId: player.id,
      ownerTeam: "player",
      x: player.x,
      y: player.y,
      radius: 165,
      lifetime: 0.28,
      damage: this.damage(player, 42),
      tickInterval: 1,
      singleHit: true
    });
    this.room.effects.set(effect.id, effect);
    this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: "shockwave" });
    return true;
  }

  private archerAbility(player: Player, slot: Exclude<AbilitySlot, "basic">): boolean {
    const direction = normalize(player.aim.x, player.aim.y);
    if (slot === "e") {
      const effect = new AreaEffect({
        id: id("effect"),
        type: "trap",
        ownerId: player.id,
        ownerTeam: "player",
        x: player.x + direction.x * 96,
        y: player.y + direction.y * 96,
        radius: 92,
        lifetime: 8,
        damage: this.damage(player, 20),
        slowMultiplier: 0.48,
        slowDuration: 1.3,
        tickInterval: 0.65
      });
      this.room.effects.set(effect.id, effect);
      this.room.addEvent({ type: "ability", playerId: player.id, x: effect.x, y: effect.y, text: "trap" });
      return true;
    }

    if (slot === "r") {
      for (const offset of [-0.32, -0.16, 0, 0.16, 0.32]) {
        const angle = Math.atan2(direction.y, direction.x) + offset;
        const shot = { x: Math.cos(angle), y: Math.sin(angle) };
        const projectile = new Projectile({
          id: id("projectile"),
          type: "arrow",
          ownerId: player.id,
          ownerTeam: "player",
          x: player.x + shot.x * 26,
          y: player.y + shot.y * 26,
          vx: shot.x * 650,
          vy: shot.y * 650,
          radius: 6,
          damage: this.damage(player, 18),
          lifetime: 2.2,
          pierce: 1 + player.projectilePierce
        });
        this.room.projectiles.set(projectile.id, projectile);
      }
      this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: "volley" });
      return true;
    }
    return false;
  }

  private archerDash(player: Player): void {
    const direction = normalize(
      player.aim.x || (player.input.right ? 1 : player.input.left ? -1 : 0),
      player.aim.y || (player.input.down ? 1 : player.input.up ? -1 : 0)
    );
    player.x = clamp(player.x + direction.x * 160, player.radius, ARENA_WIDTH - player.radius);
    player.y = clamp(player.y + direction.y * 160, player.radius, ARENA_HEIGHT - player.radius);
    player.invulnerableUntil = this.room.time + 0.25;
    this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: "dash" });
  }

  private mageAbility(player: Player, slot: Exclude<AbilitySlot, "basic">): boolean {
    const direction = normalize(player.aim.x, player.aim.y);
    if (slot === "q" || slot === "e") {
      const projectile = new Projectile({
        id: id("projectile"),
        type: slot === "q" ? "fireball" : "ice",
        ownerId: player.id,
        ownerTeam: "player",
        x: player.x + direction.x * 26,
        y: player.y + direction.y * 26,
        vx: direction.x * (slot === "q" ? 430 : 390),
        vy: direction.y * (slot === "q" ? 430 : 390),
        radius: slot === "q" ? 12 : 10,
        damage: this.damage(player, slot === "q" ? 34 : 16),
        lifetime: 2.3,
        aoeRadius: slot === "q" ? 92 : 82,
        slowMultiplier: slot === "e" ? 0.42 : 1,
        slowDuration: slot === "e" ? 2.2 : 0
      });
      this.room.projectiles.set(projectile.id, projectile);
      this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: slot === "q" ? "fireball" : "ice" });
      return true;
    }

    const effect = new AreaEffect({
      id: id("effect"),
      type: "meteor",
      ownerId: player.id,
      ownerTeam: "player",
      x: player.x + direction.x * 150,
      y: player.y + direction.y * 150,
      radius: 155,
      lifetime: 3.1,
      damage: this.damage(player, 22),
      tickInterval: 0.45
    });
    this.room.effects.set(effect.id, effect);
    this.room.addEvent({ type: "ability", playerId: player.id, x: effect.x, y: effect.y, text: "storm" });
    return true;
  }

  private healerAbility(player: Player, slot: Exclude<AbilitySlot, "basic">): boolean {
    if (slot === "q") {
      const effect = new AreaEffect({
        id: id("effect"),
        type: "healing",
        ownerId: player.id,
        ownerTeam: "player",
        x: player.x,
        y: player.y,
        radius: 125 * (1 + player.healingZoneBonus),
        lifetime: 5.5,
        heal: 12,
        tickInterval: 0.55
      });
      this.room.effects.set(effect.id, effect);
      this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: "heal" });
      return true;
    }

    if (slot === "e") {
      for (const ally of this.room.players.values()) {
        if (!ally.alive) continue;
        if (Math.hypot(ally.x - player.x, ally.y - player.y) <= 190) {
          ally.addShield(42 * (1 + player.shieldBonus), 6, this.room.time);
        }
      }
      const effect = new AreaEffect({
        id: id("effect"),
        type: "shield",
        ownerId: player.id,
        ownerTeam: "player",
        x: player.x,
        y: player.y,
        radius: 190,
        lifetime: 0.7
      });
      this.room.effects.set(effect.id, effect);
      this.room.addEvent({ type: "ability", playerId: player.id, x: player.x, y: player.y, text: "shield" });
      return true;
    }

    let revived = 0;
    for (const ally of this.room.players.values()) {
      if (Math.hypot(ally.x - player.x, ally.y - player.y) > 240) continue;
      if (!ally.alive) {
        ally.revive(0.48);
        revived += 1;
      } else {
        ally.heal(45);
      }
    }
    this.room.addEvent({ type: "heal", playerId: player.id, x: player.x, y: player.y, value: revived, text: revived > 0 ? "revive" : "burst heal" });
    return true;
  }
}
