import type { EnemyType, WaveSnapshot } from "@dungeon-party/shared";
import type { GameRoom } from "./GameRoom.js";
import { Boss } from "./Boss.js";
import { Enemy } from "./Enemy.js";
import { randomArenaEdgeSpawn } from "./utils.js";

export class WaveManager {
  wave = 0;
  spawnQueue: EnemyType[] = [];
  spawnTimer = 0;

  constructor(private readonly room: GameRoom) {}

  reset(): void {
    this.wave = 0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
  }

  startNextWave(): void {
    this.wave += 1;
    this.room.phase = "playing";
    this.room.upgradeDeadline = 0;
    for (const player of this.room.players.values()) {
      player.upgradeChoices = [];
    }
    this.spawnQueue = this.createSpawnQueue();
    this.spawnTimer = 0.4;

    if (this.isBossWave) {
      const boss = new Boss(this.wave, this.room.activePlayerCount, this.room.arena.width / 2, 170);
      this.room.enemies.set(boss.id, boss);
      this.room.addEvent({ type: "boss", x: boss.x, y: boss.y, text: `Boss wave ${this.wave}` });
    }

    this.room.emitRoomState();
  }

  update(dt: number): void {
    if (this.room.phase !== "playing") return;

    this.spawnTimer -= dt;
    if (this.spawnQueue.length > 0 && this.spawnTimer <= 0) {
      const type = this.spawnQueue.shift()!;
      const spawn = randomArenaEdgeSpawn(type === "tank" ? 34 : 24);
      const enemy = new Enemy(type, this.wave, this.room.activePlayerCount, spawn.x, spawn.y);
      this.room.enemies.set(enemy.id, enemy);
      this.spawnTimer = Math.max(0.22, 0.92 - this.wave * 0.025);
    }

    if (this.spawnQueue.length === 0 && this.room.enemies.size === 0) {
      this.room.beginUpgradePhase();
    }
  }

  get isBossWave(): boolean {
    return this.wave > 0 && this.wave % 5 === 0;
  }

  snapshot(): WaveSnapshot {
    return {
      wave: this.wave,
      enemiesRemaining: this.room.enemies.size,
      spawnRemaining: this.spawnQueue.length,
      nextWaveIn: this.room.phase === "upgrading" ? Math.max(0, Math.ceil(this.room.upgradeDeadline - this.room.time)) : 0,
      isBossWave: this.isBossWave
    };
  }

  private createSpawnQueue(): EnemyType[] {
    const playerScale = Math.max(1, this.room.activePlayerCount);
    const total = Math.floor(7 + this.wave * 2.1 + playerScale * 2.2);
    const queue: EnemyType[] = [];
    const supportReduction = this.isBossWave ? Math.floor(total * 0.42) : 0;

    for (let i = 0; i < total - supportReduction; i += 1) {
      const roll = Math.random();
      if (this.wave >= 4 && roll < 0.16) {
        queue.push("tank");
      } else if (this.wave >= 2 && roll < 0.36) {
        queue.push("spitter");
      } else if (this.wave >= 2 && roll < 0.58) {
        queue.push("runner");
      } else {
        queue.push("grunt");
      }
    }

    return queue.sort(() => Math.random() - 0.5);
  }
}
