import Phaser from "phaser";
import type {
  EffectSnapshot,
  EnemySnapshot,
  GameEvent,
  GameSnapshot,
  PickupSnapshot,
  PlayerClass,
  PlayerSnapshot,
  ProjectileSnapshot
} from "@dungeon-party/shared";
import { soundEngine } from "./audio";
import { GAME_ASSETS, frameForClass, frameForEnemy, frameForPickup, projectileColor } from "./assets";

interface EntityView {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  sprite?: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Graphics;
  label?: Phaser.GameObjects.Text;
  bar?: Phaser.GameObjects.Graphics;
  frame?: string;
}

const classColors: Record<PlayerClass, number> = {
  knight: 0x8fb3ff,
  archer: 0x7ee081,
  mage: 0xb985ff,
  healer: 0xffdf82
};

export class EntityRenderer {
  private players = new Map<string, EntityView>();
  private enemies = new Map<string, EntityView>();
  private projectiles = new Map<string, EntityView>();
  private effects = new Map<string, EntityView>();
  private pickups = new Map<string, EntityView>();
  private seenEvents = new Set<string>();

  constructor(private readonly scene: Phaser.Scene) {}

  render(snapshot: GameSnapshot, localPlayerId?: string): void {
    this.renderEffects(snapshot.effects);
    this.renderPickups(snapshot.pickups);
    this.renderProjectiles(snapshot.projectiles);
    this.renderEnemies(snapshot.enemies);
    this.renderPlayers(snapshot.players, localPlayerId);
    this.processEvents(snapshot.events, localPlayerId);
  }

  getPlayerPosition(playerId?: string): { x: number; y: number } | undefined {
    if (!playerId) return undefined;
    const view = this.players.get(playerId);
    return view ? { x: view.container.x, y: view.container.y } : undefined;
  }

  private renderPlayers(players: PlayerSnapshot[], localPlayerId?: string): void {
    const ids = new Set(players.map((player) => player.id));
    for (const [id, view] of this.players) {
      if (!ids.has(id)) {
        view.container.destroy(true);
        this.players.delete(id);
      }
    }

    for (const player of players) {
      let view = this.players.get(player.id);
      if (!view) {
        view = this.createView(player.x, player.y, 20, frameForClass(player.classType));
        view.label = this.scene.add.text(0, -44, player.name, {
          fontFamily: "Arial",
          fontSize: "13px",
          color: "#f7ead2",
          stroke: "#15100b",
          strokeThickness: 4
        }).setOrigin(0.5);
        view.bar = this.scene.add.graphics();
        view.container.add([view.label, view.bar]);
        this.players.set(player.id, view);
      }

      this.moveToward(view.container, player.x, player.y, 0.38);
      this.setSpriteFrame(view, frameForClass(player.classType));
      this.scaleSprite(view, player.radius * 5.2, player.alive ? 1 : 0.35, parseColor(player.skinPalette));
      this.drawShadow(view.shadow, player.radius * 2.25, player.alive ? 0.36 : 0.14);
      if (view.label) view.label.y = -Math.max(54, player.radius * 2.9);
      view.label?.setText(player.connected ? player.name : `${player.name} ?`);
      this.drawPlayerOverlay(view.body, player, player.id === localPlayerId);
      this.drawHealthBar(view.bar!, player.hp, player.maxHp, player.shield, -32, Math.max(34, player.radius * 1.75), 0x52d273);
      view.container.setDepth(player.y + 10);
    }
  }

  private renderEnemies(enemies: EnemySnapshot[]): void {
    const ids = new Set(enemies.map((enemy) => enemy.id));
    for (const [id, view] of this.enemies) {
      if (!ids.has(id)) {
        view.container.destroy(true);
        this.enemies.delete(id);
      }
    }

    for (const enemy of enemies) {
      let view = this.enemies.get(enemy.id);
      if (!view) {
        view = this.createView(enemy.x, enemy.y, 18, frameForEnemy(enemy.type));
        view.bar = this.scene.add.graphics();
        view.container.add(view.bar);
        this.enemies.set(enemy.id, view);
      }
      this.moveToward(view.container, enemy.x, enemy.y, 0.32);
      this.setSpriteFrame(view, frameForEnemy(enemy.type));
      this.scaleSprite(view, enemy.isBoss ? enemy.radius * 4.45 : enemy.radius * 5.15, 1, enemy.slowed ? 0x9fefff : undefined);
      this.drawShadow(view.shadow, enemy.isBoss ? enemy.radius * 2.8 : enemy.radius * 2.1, enemy.isBoss ? 0.42 : 0.32);
      this.drawEnemyOverlay(view.body, enemy);
      this.drawHealthBar(view.bar!, enemy.hp, enemy.maxHp, 0, -enemy.radius, Math.max(30, enemy.radius * 1.55), enemy.isBoss ? 0xdd4141 : 0xf06f5a);
      view.container.setDepth(enemy.y);
    }
  }

  private renderProjectiles(projectiles: ProjectileSnapshot[]): void {
    const ids = new Set(projectiles.map((projectile) => projectile.id));
    for (const [id, view] of this.projectiles) {
      if (!ids.has(id)) {
        view.container.destroy(true);
        this.projectiles.delete(id);
      }
    }

    for (const projectile of projectiles) {
      let view = this.projectiles.get(projectile.id);
      if (!view) {
        view = this.createView(projectile.x, projectile.y, 35);
        this.projectiles.set(projectile.id, view);
      }
      view.container.setPosition(projectile.x, projectile.y);
      view.container.setRotation(projectile.angle);
      this.drawProjectile(view.body, projectile);
    }
  }

  private renderEffects(effects: EffectSnapshot[]): void {
    const ids = new Set(effects.map((effect) => effect.id));
    for (const [id, view] of this.effects) {
      if (!ids.has(id)) {
        view.container.destroy(true);
        this.effects.delete(id);
      }
    }

    for (const effect of effects) {
      let view = this.effects.get(effect.id);
      if (!view) {
        view = this.createView(effect.x, effect.y, -2);
        this.effects.set(effect.id, view);
      }
      view.container.setPosition(effect.x, effect.y);
      this.drawEffect(view.body, effect);
    }
  }

  private renderPickups(pickups: PickupSnapshot[]): void {
    const ids = new Set(pickups.map((pickup) => pickup.id));
    for (const [id, view] of this.pickups) {
      if (!ids.has(id)) {
        view.container.destroy(true);
        this.pickups.delete(id);
      }
    }

    for (const pickup of pickups) {
      let view = this.pickups.get(pickup.id);
      if (!view) {
        view = this.createView(pickup.x, pickup.y, 5, frameForPickup(pickup.type));
        this.pickups.set(pickup.id, view);
      }
      this.setSpriteFrame(view, frameForPickup(pickup.type));
      this.scaleSprite(view, pickup.type === "gold" ? 54 : 62, 1);
      this.drawShadow(view.shadow, pickup.type === "gold" ? 24 : 20, 0.24);
      view.container.setPosition(pickup.x, pickup.y + Math.sin(this.scene.time.now / 180 + pickup.x) * 3);
      this.drawPickupOverlay(view.body, pickup);
    }
  }

  private createView(x: number, y: number, depth: number, frame?: string): EntityView {
    const children: Phaser.GameObjects.GameObject[] = [];
    let shadow: Phaser.GameObjects.Graphics | undefined;
    let sprite: Phaser.GameObjects.Image | undefined;
    if (frame && this.scene.textures.exists(GAME_ASSETS.atlas.key)) {
      shadow = this.scene.add.graphics();
      sprite = this.scene.add.image(0, 0, GAME_ASSETS.atlas.key, frame).setOrigin(0.5);
      children.push(shadow, sprite);
    }
    const body = this.scene.add.graphics();
    children.push(body);
    const container = this.scene.add.container(x, y, children);
    container.setDepth(depth);
    return { container, body, sprite, shadow, frame };
  }

  private moveToward(container: Phaser.GameObjects.Container, x: number, y: number, amount: number): void {
    container.x = Phaser.Math.Linear(container.x, x, amount);
    container.y = Phaser.Math.Linear(container.y, y, amount);
  }

  private setSpriteFrame(view: EntityView, frame: string): void {
    if (!view.sprite || view.frame === frame) return;
    view.sprite.setFrame(frame);
    view.frame = frame;
  }

  private scaleSprite(view: EntityView, displaySize: number, alpha = 1, tint?: number): void {
    if (!view.sprite) return;
    view.sprite.setDisplaySize(displaySize, displaySize);
    view.sprite.setAlpha(alpha);
    if (tint) view.sprite.setTint(tint);
    else view.sprite.clearTint();
  }

  private drawShadow(graphics: Phaser.GameObjects.Graphics | undefined, radius: number, alpha: number): void {
    if (!graphics) return;
    graphics.clear();
    graphics.fillStyle(0x000000, alpha);
    graphics.fillEllipse(0, radius * 0.35, radius * 1.35, radius * 0.46);
  }

  private drawPlayerOverlay(graphics: Phaser.GameObjects.Graphics, player: PlayerSnapshot, local: boolean): void {
    const color = parseColor(player.skinPalette) ?? classColors[player.classType];
    const alpha = player.alive ? 1 : 0.36;
    graphics.clear();
    graphics.lineStyle(local ? 4 : 2, local ? 0xfff0a6 : color, local ? 0.95 : 0.52 * alpha);
    graphics.strokeCircle(0, 8, player.radius * 1.55);
    graphics.lineStyle(3, 0xf6e7bf, player.alive ? 0.85 : 0.25);
    graphics.lineBetween(0, -4, player.aim.x * (player.radius + 24), player.aim.y * (player.radius + 24) - 4);
  }

  private drawEnemyOverlay(graphics: Phaser.GameObjects.Graphics, enemy: EnemySnapshot): void {
    graphics.clear();
    const color = enemy.isBoss ? 0xff4d4d : enemy.slowed ? 0x8be9ff : 0xc84f45;
    graphics.lineStyle(enemy.isBoss ? 4 : 2, color, enemy.slowed || enemy.isBoss ? 0.78 : 0.35);
    graphics.strokeCircle(0, 10, enemy.radius * (enemy.isBoss ? 1.42 : 1.32));
    if (enemy.isBoss) {
      graphics.lineStyle(2, 0xffc16b, 0.75);
      graphics.strokeCircle(0, 10, enemy.radius * 1.68);
    }
  }

  private drawProjectile(graphics: Phaser.GameObjects.Graphics, projectile: ProjectileSnapshot): void {
    graphics.clear();
    const color = projectileColor(projectile.type, projectile.ownerTeam);
    graphics.fillStyle(color, 1);
    graphics.lineStyle(1, 0x241910, 0.8);
    graphics.fillStyle(color, 0.18);
    graphics.fillCircle(0, 0, projectile.radius * 2.2);
    graphics.fillStyle(color, 1);
    if (projectile.type === "arrow") {
      graphics.fillTriangle(12, 0, -8, -5, -8, 5);
      graphics.lineBetween(-11, 0, 10, 0);
    } else {
      graphics.fillCircle(0, 0, projectile.radius);
      graphics.strokeCircle(0, 0, projectile.radius);
    }
  }

  private drawEffect(graphics: Phaser.GameObjects.Graphics, effect: EffectSnapshot): void {
    graphics.clear();
    const progress = effect.maxLifetime > 0 ? effect.lifetime / effect.maxLifetime : 0;
    const alpha = Math.max(0.08, Math.min(0.42, progress * 0.42));
    const color =
      effect.type === "healing"
        ? 0x69e69a
        : effect.type === "trap" || effect.type === "bossSlam"
          ? 0x8be9ff
          : effect.type === "shield" || effect.type === "taunt"
            ? 0xf8d77a
            : effect.ownerTeam === "enemy"
              ? 0xff3f5f
              : 0xff8f3d;
    graphics.fillStyle(color, alpha);
    graphics.lineStyle(2, color, Math.min(0.9, alpha + 0.25));
    graphics.fillCircle(0, 0, effect.radius);
    graphics.strokeCircle(0, 0, effect.radius);
  }

  private drawPickupOverlay(graphics: Phaser.GameObjects.Graphics, pickup: PickupSnapshot): void {
    graphics.clear();
    const color = pickup.type === "gold" ? 0xffc94a : 0x7bdcff;
    graphics.lineStyle(2, color, 0.42 + Math.sin(this.scene.time.now / 160) * 0.18);
    graphics.strokeCircle(0, 4, pickup.type === "gold" ? 18 : 20);
  }

  private drawHealthBar(
    graphics: Phaser.GameObjects.Graphics,
    value: number,
    max: number,
    shield: number,
    x: number,
    y: number,
    color: number
  ): void {
    const width = Math.max(42, Math.abs(x) * 2);
    const percent = Math.max(0, Math.min(1, value / max));
    graphics.clear();
    graphics.fillStyle(0x170f0b, 0.82);
    graphics.fillRoundedRect(-width / 2, y, width, 6, 3);
    graphics.fillStyle(color, 1);
    graphics.fillRoundedRect(-width / 2, y, width * percent, 6, 3);
    if (shield > 0) {
      graphics.fillStyle(0x8fd3ff, 0.85);
      graphics.fillRoundedRect(-width / 2, y - 4, width * Math.min(1, shield / max), 3, 2);
    }
  }

  private processEvents(events: GameEvent[], localPlayerId?: string): void {
    for (const event of events) {
      if (this.seenEvents.has(event.id)) continue;
      this.seenEvents.add(event.id);
      if (this.seenEvents.size > 300) this.seenEvents.clear();

      if (event.type === "damage") {
        this.floatText(event.x, event.y, String(event.value ?? ""), 0xffd2bd);
        soundEngine.play("hit");
        if (event.playerId === localPlayerId) this.scene.cameras.main.shake(90, 0.006);
      } else if (event.type === "heal") {
        this.floatText(event.x, event.y, event.text ?? `+${event.value ?? ""}`, 0x9ff5b5);
        soundEngine.play("heal");
      } else if (event.type === "coin" || event.type === "xp") {
        this.floatText(event.x, event.y, event.type === "coin" ? `+${event.value}g` : `+${event.value}xp`, event.type === "coin" ? 0xffd36b : 0x8be9ff);
        soundEngine.play("coin");
        this.spark(event.x, event.y, event.type === "coin" ? 0xffd36b : 0x8be9ff);
      } else if (event.type === "boss") {
        this.floatText(event.x, event.y, event.text ?? "Boss", 0xff6b6b, 20);
        soundEngine.play("boss");
        this.scene.cameras.main.shake(220, 0.008);
      } else if (event.type === "gameover") {
        soundEngine.play("gameover");
      } else if (event.type === "ability") {
        soundEngine.play(event.text === "basic" || event.text === "slash" ? "attack" : "ability");
      } else if (event.type === "level") {
        this.floatText(event.x, event.y, event.text ?? "Level up", 0xffef9a, 18);
        soundEngine.play("ability");
      }
    }
  }

  private floatText(x: number, y: number, text: string, color: number, size = 15): void {
    if (!text) return;
    const label = this.scene.add
      .text(x, y - 20, text, {
        fontFamily: "Arial",
        fontSize: `${size}px`,
        fontStyle: "700",
        color: `#${color.toString(16).padStart(6, "0")}`,
        stroke: "#140d08",
        strokeThickness: 4
      })
      .setOrigin(0.5)
      .setDepth(500);
    this.scene.tweens.add({
      targets: label,
      y: y - 60,
      alpha: 0,
      duration: 760,
      ease: "Cubic.easeOut",
      onComplete: () => label.destroy()
    });
  }

  private spark(x: number, y: number, color: number): void {
    for (let i = 0; i < 5; i += 1) {
      const particle = this.scene.add.circle(x, y, 3, color, 0.9).setDepth(450);
      this.scene.tweens.add({
        targets: particle,
        x: x + Phaser.Math.Between(-28, 28),
        y: y + Phaser.Math.Between(-30, 18),
        alpha: 0,
        duration: 360,
        onComplete: () => particle.destroy()
      });
    }
  }
}

function parseColor(value?: string): number | undefined {
  if (!value || !/^#[0-9a-fA-F]{6}$/.test(value)) return undefined;
  return Number.parseInt(value.slice(1), 16);
}
