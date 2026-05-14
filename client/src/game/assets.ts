import Phaser from "phaser";
import type { EnemyType, PickupType, PlayerClass, ProjectileType } from "@dungeon-party/shared";

export type FacingDirection = "down" | "left" | "right" | "up";

export const GAME_ASSETS = {
  floor: {
    key: "dpa-dungeon-floor-painted",
    path: "/assets/game/dungeon-floor-painted.png"
  },
  atlas: {
    key: "dpa-sprite-atlas-painted",
    path: "/assets/game/sprite-atlas-painted.png",
    frameSize: 362
  },
  directionalPlayers: {
    key: "dpa-directional-players",
    path: "/assets/game/directional-players.png",
    frameWidth: 314,
    frameHeight: 314
  },
  directionalEnemies: {
    key: "dpa-directional-enemies",
    path: "/assets/game/directional-enemies.png",
    frameWidth: 314,
    frameHeight: 251
  }
} as const;

const atlasFrames = [
  ["knight", 0, 0],
  ["archer", 1, 0],
  ["mage", 2, 0],
  ["healer", 3, 0],
  ["grunt", 0, 1],
  ["spitter", 1, 1],
  ["tank", 2, 1],
  ["runner", 3, 1],
  ["boss", 0, 2],
  ["gold", 1, 2],
  ["xp", 2, 2],
  ["chest", 3, 2]
] as const;

const directions: FacingDirection[] = ["down", "left", "right", "up"];
const playerRows: PlayerClass[] = ["knight", "archer", "mage", "healer"];
const enemyRows: EnemyType[] = ["grunt", "spitter", "tank", "runner", "boss"];

export function preloadGameAssets(scene: Phaser.Scene): void {
  scene.load.image(GAME_ASSETS.floor.key, GAME_ASSETS.floor.path);
  scene.load.image(GAME_ASSETS.atlas.key, GAME_ASSETS.atlas.path);
  scene.load.image(GAME_ASSETS.directionalPlayers.key, GAME_ASSETS.directionalPlayers.path);
  scene.load.image(GAME_ASSETS.directionalEnemies.key, GAME_ASSETS.directionalEnemies.path);
}

export function registerSpriteAtlasFrames(scene: Phaser.Scene): void {
  const texture = scene.textures.get(GAME_ASSETS.atlas.key);
  if (texture && !texture.has("knight")) {
    for (const [name, column, row] of atlasFrames) {
      texture.add(name, 0, column * GAME_ASSETS.atlas.frameSize, row * GAME_ASSETS.atlas.frameSize, GAME_ASSETS.atlas.frameSize, GAME_ASSETS.atlas.frameSize);
    }
  }

  const playerTexture = scene.textures.get(GAME_ASSETS.directionalPlayers.key);
  if (playerTexture && !playerTexture.has(frameForClassDirection("knight", "down"))) {
    for (const [row, classType] of playerRows.entries()) {
      for (const [column, direction] of directions.entries()) {
        playerTexture.add(
          frameForClassDirection(classType, direction),
          0,
          column * GAME_ASSETS.directionalPlayers.frameWidth,
          row * GAME_ASSETS.directionalPlayers.frameHeight,
          GAME_ASSETS.directionalPlayers.frameWidth,
          GAME_ASSETS.directionalPlayers.frameHeight
        );
      }
    }
  }

  const enemyTexture = scene.textures.get(GAME_ASSETS.directionalEnemies.key);
  if (enemyTexture && !enemyTexture.has(frameForEnemyDirection("grunt", "down"))) {
    for (const [row, enemyType] of enemyRows.entries()) {
      for (const [column, direction] of directions.entries()) {
        enemyTexture.add(
          frameForEnemyDirection(enemyType, direction),
          0,
          column * GAME_ASSETS.directionalEnemies.frameWidth,
          row * GAME_ASSETS.directionalEnemies.frameHeight,
          GAME_ASSETS.directionalEnemies.frameWidth,
          GAME_ASSETS.directionalEnemies.frameHeight
        );
      }
    }
  }
}

export function frameForClass(classType: PlayerClass): string {
  return classType;
}

export function frameForEnemy(type: EnemyType): string {
  return type;
}

export function frameForClassDirection(classType: PlayerClass, direction: FacingDirection): string {
  return `${classType}-${direction}`;
}

export function frameForEnemyDirection(type: EnemyType, direction: FacingDirection): string {
  return `${type}-${direction}`;
}

export function frameForPickup(type: PickupType): string {
  return type === "gold" ? "gold" : "xp";
}

export function projectileColor(type: ProjectileType, ownerTeam: "player" | "enemy"): number {
  if (type === "fireball") return 0xff6b38;
  if (type === "ice") return 0x8be9ff;
  if (type === "bossOrb") return 0xff365f;
  return ownerTeam === "enemy" ? 0xd9ef72 : 0xf6e7bf;
}
