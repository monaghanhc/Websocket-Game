import Phaser from "phaser";
import type { GameSnapshot } from "@dungeon-party/shared";
import type { NetworkClient } from "../network/NetworkClient";
import { EntityRenderer } from "./EntityRenderer";
import { InputManager } from "./InputManager";
import { GAME_ASSETS, preloadGameAssets, registerSpriteAtlasFrames } from "./assets";

export class PhaserScene extends Phaser.Scene {
  private entityRenderer?: EntityRenderer;
  private inputManager?: InputManager;
  private floor?: Phaser.GameObjects.Graphics;
  private floorTiles: Phaser.GameObjects.Image[] = [];
  private drawnArena?: string;

  constructor(private readonly network: NetworkClient) {
    super("DungeonPartyArena");
  }

  preload(): void {
    preloadGameAssets(this);
  }

  create(): void {
    registerSpriteAtlasFrames(this);
    this.entityRenderer = new EntityRenderer(this);
    this.inputManager = new InputManager(this, this.network);
    this.input.mouse?.disableContextMenu();
    this.cameras.main.setBackgroundColor("#17140f");
  }

  update(time: number): void {
    const snapshot = this.network.snapshot;
    if (!snapshot || !this.entityRenderer || !this.inputManager) return;

    this.ensureDungeon(snapshot);
    this.entityRenderer.render(snapshot, this.network.playerId);
    this.followLocalPlayer(snapshot);
    this.inputManager.update(snapshot, time);
  }

  private ensureDungeon(snapshot: GameSnapshot): void {
    const key = `${snapshot.arena.width}x${snapshot.arena.height}`;
    if (this.drawnArena === key) return;
    this.drawnArena = key;
    this.floor?.destroy();
    for (const tile of this.floorTiles) tile.destroy();
    this.floorTiles = [];
    this.floor = this.add.graphics().setDepth(-100);
    const floorTexture = this.textures.exists(GAME_ASSETS.floor.key) ? GAME_ASSETS.floor.key : undefined;

    const tile = 64;
    if (floorTexture) {
      for (let y = 0; y < snapshot.arena.height; y += 512) {
        for (let x = 0; x < snapshot.arena.width; x += 512) {
          const image = this.add.image(x, y, floorTexture).setOrigin(0).setDisplaySize(512, 512).setDepth(-101).setAlpha(0.98);
          this.floorTiles.push(image);
        }
      }
      this.floor.fillStyle(0x080604, 0.22);
      this.floor.fillRect(0, 0, snapshot.arena.width, snapshot.arena.height);
    } else {
      for (let y = 0; y < snapshot.arena.height; y += tile) {
        for (let x = 0; x < snapshot.arena.width; x += tile) {
          const alternating = (x / tile + y / tile) % 2 === 0;
          this.floor.fillStyle(alternating ? 0x211a13 : 0x1a1510, 1);
          this.floor.fillRect(x, y, tile, tile);
        }
      }
    }

    this.floor.lineStyle(1, 0x0c0907, floorTexture ? 0.28 : 0.55);
    for (let x = 0; x <= snapshot.arena.width; x += tile) {
      this.floor.lineBetween(x, 0, x, snapshot.arena.height);
    }
    for (let y = 0; y <= snapshot.arena.height; y += tile) {
      this.floor.lineBetween(0, y, snapshot.arena.width, y);
    }

    this.floor.lineStyle(44, 0x0f0a07, 1);
    this.floor.strokeRect(0, 0, snapshot.arena.width, snapshot.arena.height);
    this.floor.lineStyle(6, 0x6a4d2d, 1);
    this.floor.strokeRect(25, 25, snapshot.arena.width - 50, snapshot.arena.height - 50);

    for (let i = 0; i < 18; i += 1) {
      const x = 160 + ((i * 313) % (snapshot.arena.width - 320));
      const y = 150 + ((i * 197) % (snapshot.arena.height - 300));
      this.floor.fillStyle(0x2b2117, 1);
      this.floor.fillRoundedRect(x, y, 54, 38, 6);
      this.floor.lineStyle(2, 0x4b3925, 0.8);
      this.floor.strokeRoundedRect(x, y, 54, 38, 6);
    }

    this.cameras.main.setBounds(0, 0, snapshot.arena.width, snapshot.arena.height);
  }

  private followLocalPlayer(snapshot: GameSnapshot): void {
    const local = this.entityRenderer?.getPlayerPosition(this.network.playerId);
    if (!local) return;
    const camera = this.cameras.main;
    const zoom = this.scale.width < 720 ? 0.72 : this.scale.width > 1500 ? 1.05 : 0.92;
    camera.setZoom(zoom);
    const targetScrollX = Phaser.Math.Clamp(local.x - camera.width / (2 * zoom), 0, snapshot.arena.width - camera.width / zoom);
    const targetScrollY = Phaser.Math.Clamp(local.y - camera.height / (2 * zoom), 0, snapshot.arena.height - camera.height / zoom);
    camera.scrollX = Phaser.Math.Linear(camera.scrollX, targetScrollX, 0.16);
    camera.scrollY = Phaser.Math.Linear(camera.scrollY, targetScrollY, 0.16);
  }
}
