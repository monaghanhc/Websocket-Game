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
import {
  GAME_ASSETS,
  type FacingDirection,
  frameForClassDirection,
  frameForEnemyDirection,
  frameForPickup,
  projectileColor
} from "./assets";

interface EntityView {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  sprite?: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Graphics;
  label?: Phaser.GameObjects.Text;
  bar?: Phaser.GameObjects.Graphics;
  frame?: string;
  textureKey?: string;
  animationSeed: number;
  facing: 1 | -1;
  direction: FacingDirection;
  flashUntil: number;
  pulseUntil: number;
  lastDustAt: number;
  spawnedAt: number;
  directionX: number;
  directionY: number;
  visualAngle: number;
  attackUntil: number;
  lastHp?: number;
}

interface MoveResult {
  x: number;
  y: number;
  distance: number;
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
        view = this.createView(
          player.x,
          player.y,
          20,
          frameForClassDirection(player.classType, "down"),
          GAME_ASSETS.directionalPlayers.key
        );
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

      if (view.lastHp !== undefined && player.hp < view.lastHp) view.flashUntil = this.scene.time.now + 150;
      view.lastHp = player.hp;
      const movement = this.moveToward(view.container, player.x, player.y, 0.38);
      this.updateDirection(view, movement, player.aim, player.alive);
      this.setSpriteFrame(view, frameForClassDirection(player.classType, view.direction), GAME_ASSETS.directionalPlayers.key);
      this.scaleSprite(view, player.radius * 5.2, player.alive ? 1 : 0.35, parseColor(player.skinPalette));
      this.animateActor(view, {
        size: player.radius * 5.2,
        shadowRadius: player.radius * 2.25,
        shadowAlpha: player.alive ? 0.36 : 0.14,
        moving: movement.distance > 0.45 && player.alive,
        alive: player.alive,
        alpha: player.alive ? 1 : 0.35,
        lean: movement.x,
        tint: parseColor(player.skinPalette),
        stepRate: 88,
        actorType: "player"
      });
      this.maybeDust(view, movement.distance > 0.65 && player.alive, view.container.x, view.container.y + player.radius * 0.9, 0xbfa276);
      if (view.label) view.label.y = -Math.max(54, player.radius * 2.9);
      view.label?.setText(player.connected ? player.name : `${player.name} ?`);
      this.drawPlayerOverlay(view.body, player, player.id === localPlayerId, view);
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
        view = this.createView(
          enemy.x,
          enemy.y,
          18,
          frameForEnemyDirection(enemy.type, "down"),
          GAME_ASSETS.directionalEnemies.key
        );
        view.bar = this.scene.add.graphics();
        view.container.add(view.bar);
        this.enemies.set(enemy.id, view);
      }
      if (view.lastHp !== undefined && enemy.hp < view.lastHp) view.flashUntil = this.scene.time.now + 140;
      view.lastHp = enemy.hp;
      const movement = this.moveToward(view.container, enemy.x, enemy.y, 0.32);
      this.updateDirection(view, movement, undefined, true);
      this.setSpriteFrame(view, frameForEnemyDirection(enemy.type, view.direction), GAME_ASSETS.directionalEnemies.key);
      this.scaleSprite(view, enemy.isBoss ? enemy.radius * 4.45 : enemy.radius * 5.15, 1, enemy.slowed ? 0x9fefff : undefined);
      this.animateActor(view, {
        size: enemy.isBoss ? enemy.radius * 4.45 : enemy.radius * 5.15,
        shadowRadius: enemy.isBoss ? enemy.radius * 2.8 : enemy.radius * 2.1,
        shadowAlpha: enemy.isBoss ? 0.42 : 0.32,
        moving: movement.distance > 0.35,
        alive: true,
        alpha: 1,
        lean: movement.x,
        tint: enemy.slowed ? 0x9fefff : undefined,
        stepRate: enemy.isBoss ? 150 : enemy.type === "runner" ? 62 : 96,
        boss: enemy.isBoss,
        slowed: enemy.slowed,
        actorType: "enemy"
      });
      this.maybeDust(view, movement.distance > 0.8 && !enemy.isBoss, view.container.x, view.container.y + enemy.radius * 0.75, enemy.slowed ? 0x8be9ff : 0x8e6d4f);
      this.drawEnemyOverlay(view.body, enemy, view);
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
      this.animatePickup(view, pickup.type === "gold" ? 54 : 62, pickup.type === "gold");
      this.drawShadow(view.shadow, pickup.type === "gold" ? 24 : 20, 0.24, 0.12);
      view.container.setPosition(pickup.x, pickup.y + Math.sin(this.scene.time.now / 180 + pickup.x) * 2.5);
      this.drawPickupOverlay(view.body, pickup);
    }
  }

  private createView(x: number, y: number, depth: number, frame?: string, textureKey: string = GAME_ASSETS.atlas.key): EntityView {
    const children: Phaser.GameObjects.GameObject[] = [];
    let shadow: Phaser.GameObjects.Graphics | undefined;
    let sprite: Phaser.GameObjects.Image | undefined;
    if (frame && this.scene.textures.exists(textureKey)) {
      shadow = this.scene.add.graphics();
      sprite = this.scene.add.image(0, 0, textureKey, frame).setOrigin(0.5);
      children.push(shadow, sprite);
    }
    const body = this.scene.add.graphics();
    children.push(body);
    const container = this.scene.add.container(x, y, children);
    container.setDepth(depth);
    return {
      container,
      body,
      sprite,
      shadow,
      frame,
      textureKey,
      animationSeed: Phaser.Math.FloatBetween(0, Math.PI * 2),
      facing: 1,
      direction: "down",
      flashUntil: 0,
      pulseUntil: this.scene.time.now + 220,
      lastDustAt: 0,
      spawnedAt: this.scene.time.now,
      directionX: 1,
      directionY: 0,
      visualAngle: 0,
      attackUntil: 0
    };
  }

  private moveToward(container: Phaser.GameObjects.Container, x: number, y: number, amount: number): MoveResult {
    const startX = container.x;
    const startY = container.y;
    container.x = Phaser.Math.Linear(container.x, x, amount);
    container.y = Phaser.Math.Linear(container.y, y, amount);
    const movedX = container.x - startX;
    const movedY = container.y - startY;
    return {
      x: movedX,
      y: movedY,
      distance: Math.hypot(movedX, movedY)
    };
  }

  private updateDirection(
    view: EntityView,
    movement: MoveResult,
    fallback?: { x: number; y: number },
    alive = true
  ): void {
    if (!alive) return;
    const moving = movement.distance > 0.22;
    let dx = moving ? movement.x : fallback?.x ?? view.directionX;
    let dy = moving ? movement.y : fallback?.y ?? view.directionY;
    const length = Math.hypot(dx, dy);
    if (length < 0.08) return;

    dx /= length;
    dy /= length;
    view.directionX = Phaser.Math.Linear(view.directionX, dx, moving ? 0.34 : 0.16);
    view.directionY = Phaser.Math.Linear(view.directionY, dy, moving ? 0.34 : 0.16);
    if (Math.abs(view.directionX) > 0.18) view.facing = view.directionX > 0 ? 1 : -1;
    view.direction = this.directionFromVector(view.directionX, view.directionY);

    const targetAngle = Math.atan2(view.directionY, view.directionX);
    view.visualAngle = Phaser.Math.Angle.RotateTo(view.visualAngle, targetAngle, moving ? 0.16 : 0.07);
  }

  private directionFromVector(x: number, y: number): FacingDirection {
    if (Math.abs(y) > Math.abs(x) * 0.9) return y > 0 ? "down" : "up";
    return x < 0 ? "left" : "right";
  }

  private setSpriteFrame(view: EntityView, frame: string, textureKey: string = view.textureKey ?? GAME_ASSETS.atlas.key): void {
    if (!view.sprite) return;
    if (view.textureKey !== textureKey) {
      view.sprite.setTexture(textureKey, frame);
      view.textureKey = textureKey;
      view.frame = frame;
      return;
    }
    if (view.frame === frame) return;
    view.sprite.setFrame(frame);
    view.frame = frame;
  }

  private scaleSprite(view: EntityView, displaySize: number, alpha = 1, tint?: number): void {
    if (!view.sprite) return;
    view.sprite.setDisplaySize(displaySize, displaySize);
    view.sprite.setAlpha(alpha);
    if (this.scene.time.now < view.flashUntil) view.sprite.setTint(0xffffff);
    else if (tint) view.sprite.setTint(tint);
    else view.sprite.clearTint();
  }

  private animateActor(
    view: EntityView,
    options: {
      size: number;
      shadowRadius: number;
      shadowAlpha: number;
      moving: boolean;
      alive: boolean;
      alpha: number;
      lean: number;
      tint?: number;
      stepRate: number;
      boss?: boolean;
      slowed?: boolean;
      actorType: "player" | "enemy";
    }
  ): void {
    if (!view.sprite) return;

    const now = this.scene.time.now;
    const spawn = Phaser.Math.Clamp((now - view.spawnedAt) / 220, 0, 1);
    const pulseRemaining = Math.max(0, view.pulseUntil - now);
    const pulseProgress = Phaser.Math.Clamp(pulseRemaining / 220, 0, 1);
    const pulse = Math.sin(pulseProgress * Math.PI) * (options.boss ? 0.1 : 0.15);
    const step = now / options.stepRate + view.animationSeed;
    const stride = Math.sin(step);
    const footLift = options.moving ? Math.abs(stride) * (options.boss ? 2.2 : 4.6) : Math.sin(now / 520 + view.animationSeed) * 1.1;
    const squash = options.alive
      ? options.moving
        ? stride * (options.boss ? 0.035 : 0.06)
        : Math.sin(now / 680 + view.animationSeed) * 0.025
      : 0;
    const baseScale = (options.size / this.sourceFrameSize(view)) * Phaser.Math.Easing.Back.Out(spawn);
    const lean = Phaser.Math.Clamp(options.lean / 8, -1, 1);
    const flash = now < view.flashUntil;
    const slowedWobble = options.slowed ? Math.sin(now / 85 + view.animationSeed) * 0.02 : 0;
    const directionX = Phaser.Math.Clamp(view.directionX, -1, 1);
    const directionY = Phaser.Math.Clamp(view.directionY, -1, 1);
    const side = Math.abs(directionX);
    const towardCamera = Math.max(0, directionY);
    const awayCamera = Math.max(0, -directionY);
    const attackProgress = Phaser.Math.Clamp((view.attackUntil - now) / 240, 0, 1);
    const attackKick = Math.sin(attackProgress * Math.PI);
    const hurtProgress = Phaser.Math.Clamp((view.flashUntil - now) / 150, 0, 1);
    const turnRotation = Phaser.Math.Angle.Wrap(view.visualAngle) * (options.boss ? 0.035 : 0.065);
    const directionLean = directionX * (options.moving ? 0.07 : 0.025) - awayCamera * 0.018 + towardCamera * 0.018;
    const attackRotation = attackKick * 0.12 * view.facing;
    const scaleXDirection = 1 + side * 0.035 - awayCamera * 0.03 + towardCamera * 0.025;
    const scaleYDirection = 1 - side * 0.035 - awayCamera * 0.07 + towardCamera * 0.045;
    const runPushX = attackKick * directionX * (options.boss ? 7 : 11) - hurtProgress * directionX * 5;
    const runPushY = attackKick * directionY * (options.boss ? 4 : 7) - hurtProgress * directionY * 3;
    const actorLift = options.actorType === "player" ? 1 : 0;

    if (!options.alive) {
      view.sprite.setScale(baseScale * 1.08, baseScale * 0.72);
      view.sprite.setRotation(-0.52 * view.facing);
      view.sprite.setX(0);
      view.sprite.setY(9);
    } else {
      view.sprite.setScale(
        baseScale * scaleXDirection * (1 + Math.abs(squash) * 0.55 + pulse + attackKick * 0.07),
        baseScale * scaleYDirection * (1 - squash * 0.45 + pulse * 0.45 - attackKick * 0.04)
      );
      view.sprite.setRotation(
        turnRotation +
          directionLean +
          lean * 0.035 +
          attackRotation +
          slowedWobble +
          (options.boss ? Math.sin(now / 740) * 0.025 : 0)
      );
      view.sprite.setX(runPushX);
      view.sprite.setY(-7 - actorLift - footLift - pulse * 8 + awayCamera * 4 - towardCamera * 3 + runPushY);
    }

    view.sprite.setAlpha(options.alpha);
    if (flash) view.sprite.setTint(0xffffff);
    else if (options.tint) view.sprite.setTint(options.tint);
    else view.sprite.clearTint();

    this.drawShadow(
      view.shadow,
      options.shadowRadius,
      options.shadowAlpha,
      options.moving ? Math.abs(stride) * 0.22 + pulse : pulse
    );
  }

  private animatePickup(view: EntityView, size: number, coin: boolean): void {
    if (!view.sprite) return;
    const now = this.scene.time.now;
    const baseScale = size / GAME_ASSETS.atlas.frameSize;
    const shimmer = Math.sin(now / (coin ? 150 : 210) + view.animationSeed);
    view.sprite.setScale(baseScale * (1 + shimmer * 0.05), baseScale * (1 - shimmer * 0.035));
    view.sprite.setRotation((coin ? 0.08 : 0.045) * Math.sin(now / 260 + view.animationSeed));
    view.sprite.setY(-5 + Math.sin(now / 210 + view.animationSeed) * 2);
  }

  private sourceFrameSize(view: EntityView): number {
    if (view.textureKey === GAME_ASSETS.directionalPlayers.key) {
      return Math.max(GAME_ASSETS.directionalPlayers.frameWidth, GAME_ASSETS.directionalPlayers.frameHeight);
    }
    if (view.textureKey === GAME_ASSETS.directionalEnemies.key) {
      return Math.max(GAME_ASSETS.directionalEnemies.frameWidth, GAME_ASSETS.directionalEnemies.frameHeight);
    }
    return GAME_ASSETS.atlas.frameSize;
  }

  private drawShadow(graphics: Phaser.GameObjects.Graphics | undefined, radius: number, alpha: number, compression = 0): void {
    if (!graphics) return;
    graphics.clear();
    graphics.fillStyle(0x000000, alpha);
    graphics.fillEllipse(0, radius * 0.35, radius * (1.35 + compression), radius * Math.max(0.28, 0.46 - compression * 0.35));
  }

  private maybeDust(view: EntityView, moving: boolean, x: number, y: number, color: number): void {
    if (!moving) return;
    const now = this.scene.time.now;
    if (now - view.lastDustAt < 190) return;
    if (this.enemies.size > 34 && Phaser.Math.Between(0, 100) > 30) return;
    view.lastDustAt = now;

    const dust = this.scene.add.circle(
      x + Phaser.Math.Between(-8, 8),
      y + Phaser.Math.Between(-3, 5),
      Phaser.Math.Between(2, 4),
      color,
      0.32
    );
    dust.setDepth(y - 8);
    this.scene.tweens.add({
      targets: dust,
      x: dust.x - view.facing * Phaser.Math.Between(8, 16),
      y: dust.y + Phaser.Math.Between(2, 8),
      scale: 1.8,
      alpha: 0,
      duration: 360,
      ease: "Cubic.easeOut",
      onComplete: () => dust.destroy()
    });
  }

  private drawPlayerOverlay(graphics: Phaser.GameObjects.Graphics, player: PlayerSnapshot, local: boolean, view: EntityView): void {
    const color = parseColor(player.skinPalette) ?? classColors[player.classType];
    const alpha = player.alive ? 1 : 0.36;
    graphics.clear();
    graphics.lineStyle(local ? 4 : 2, local ? 0xfff0a6 : color, local ? 0.95 : 0.52 * alpha);
    graphics.strokeCircle(0, 8, player.radius * 1.55);
    this.drawFootwork(graphics, view, player.radius, color, player.alive ? 0.34 : 0.08);
    graphics.lineStyle(3, 0xf6e7bf, player.alive ? 0.85 : 0.25);
    graphics.lineBetween(0, -4, player.aim.x * (player.radius + 24), player.aim.y * (player.radius + 24) - 4);
  }

  private drawEnemyOverlay(graphics: Phaser.GameObjects.Graphics, enemy: EnemySnapshot, view: EntityView): void {
    graphics.clear();
    const color = enemy.isBoss ? 0xff4d4d : enemy.slowed ? 0x8be9ff : 0xc84f45;
    this.drawFootwork(graphics, view, enemy.radius, enemy.isBoss ? 0xffc16b : color, enemy.isBoss ? 0.28 : 0.2);
    graphics.lineStyle(enemy.isBoss ? 4 : 2, color, enemy.slowed || enemy.isBoss ? 0.78 : 0.35);
    graphics.strokeCircle(0, 10, enemy.radius * (enemy.isBoss ? 1.42 : 1.32));
    if (enemy.isBoss) {
      graphics.lineStyle(2, 0xffc16b, 0.75);
      graphics.strokeCircle(0, 10, enemy.radius * 1.68);
    }
  }

  private drawFootwork(
    graphics: Phaser.GameObjects.Graphics,
    view: EntityView,
    radius: number,
    color: number,
    alpha: number
  ): void {
    const now = this.scene.time.now;
    const stride = Math.sin(now / 90 + view.animationSeed);
    const perpX = -view.directionY;
    const perpY = view.directionX;
    const forwardX = view.directionX;
    const forwardY = view.directionY;
    const baseY = radius * 1.05;
    const step = radius * 0.22 * stride;
    const side = radius * 0.34;

    graphics.fillStyle(0x000000, alpha * 0.4);
    graphics.fillEllipse(perpX * side + forwardX * step, baseY + perpY * side + forwardY * step, radius * 0.38, radius * 0.14);
    graphics.fillEllipse(-perpX * side - forwardX * step, baseY - perpY * side - forwardY * step, radius * 0.38, radius * 0.14);

    graphics.fillStyle(color, alpha * (0.65 + Math.abs(stride) * 0.25));
    graphics.fillCircle(forwardX * radius * 0.62, 8 + forwardY * radius * 0.42, Math.max(2, radius * 0.11));
  }

  private drawProjectile(graphics: Phaser.GameObjects.Graphics, projectile: ProjectileSnapshot): void {
    graphics.clear();
    const color = projectileColor(projectile.type, projectile.ownerTeam);
    const trailLength = projectile.type === "arrow" ? 30 : projectile.type === "bossOrb" ? 44 : 34;
    graphics.lineStyle(Math.max(2, projectile.radius * 0.65), color, 0.24);
    graphics.lineBetween(-trailLength, 0, -projectile.radius * 0.4, 0);
    graphics.fillStyle(color, 0.1);
    graphics.fillCircle(-trailLength * 0.55, 0, projectile.radius * 1.9);
    graphics.fillStyle(color, 0.22);
    graphics.fillCircle(0, 0, projectile.radius * 2.35);
    graphics.fillStyle(color, 1);
    graphics.lineStyle(1, 0x241910, 0.8);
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
        const target = this.flashNearestEntity(event.x, event.y);
        if (target === "enemy") {
          this.pulsePlayer(event.playerId, 170);
        } else if (target === "player") {
          this.pulseNearestEnemy(event.x, event.y);
        }
        soundEngine.play("hit");
        if (event.playerId === localPlayerId) this.scene.cameras.main.shake(90, 0.006);
      } else if (event.type === "heal") {
        this.floatText(event.x, event.y, event.text ?? `+${event.value ?? ""}`, 0x9ff5b5);
        this.pulsePlayer(event.playerId, 260);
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
        this.pulsePlayer(event.playerId, event.text === "dash" ? 320 : 220);
        soundEngine.play(event.text === "basic" || event.text === "slash" ? "attack" : "ability");
      } else if (event.type === "death") {
        this.flashNearestEntity(event.x, event.y);
        this.floatText(event.x, event.y, event.text ?? "Down", 0xff8d8d, 17);
      } else if (event.type === "level") {
        this.floatText(event.x, event.y, event.text ?? "Level up", 0xffef9a, 18);
        soundEngine.play("ability");
      }
    }
  }

  private pulsePlayer(playerId: string | undefined, duration: number): void {
    if (!playerId) return;
    const view = this.players.get(playerId);
    if (view) {
      view.pulseUntil = this.scene.time.now + duration;
      view.attackUntil = this.scene.time.now + Math.min(280, duration + 40);
    }
  }

  private flashNearestEntity(x: number, y: number): "player" | "enemy" | undefined {
    const now = this.scene.time.now;
    let nearest: EntityView | undefined;
    let nearestType: "player" | "enemy" | undefined;
    let nearestDistance = 70;
    for (const [type, views] of [
      ["player", this.players.values()],
      ["enemy", this.enemies.values()]
    ] as const) {
      for (const view of views) {
        const distance = Math.hypot(view.container.x - x, view.container.y - y);
        if (distance < nearestDistance) {
          nearest = view;
          nearestType = type;
          nearestDistance = distance;
        }
      }
    }
    if (!nearest) return undefined;
    nearest.flashUntil = now + 150;
    nearest.pulseUntil = Math.max(nearest.pulseUntil, now + 140);
    return nearestType;
  }

  private pulseNearestEnemy(x: number, y: number): void {
    let nearest: EntityView | undefined;
    let nearestDistance = 105;
    for (const view of this.enemies.values()) {
      const distance = Math.hypot(view.container.x - x, view.container.y - y);
      if (distance < nearestDistance) {
        nearest = view;
        nearestDistance = distance;
      }
    }
    if (!nearest) return;
    nearest.attackUntil = this.scene.time.now + 210;
    nearest.pulseUntil = Math.max(nearest.pulseUntil, this.scene.time.now + 160);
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
