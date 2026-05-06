import type {
  GameEvent,
  GameSnapshot,
  JoinRoomPayload,
  LobbyState,
  PlayerInput,
  MatchResultSummary,
  Vec2
} from "@dungeon-party/shared";
import type { Server } from "socket.io";
import { AbilitySystem } from "./AbilitySystem.js";
import { AreaEffect } from "./AreaEffect.js";
import { CollisionSystem } from "./CollisionSystem.js";
import { Enemy } from "./Enemy.js";
import { ENEMY_REWARDS, ARENA_HEIGHT, ARENA_WIDTH, DISCONNECT_GRACE_MS, MAX_PLAYERS, MIN_PLAYERS, TICK_RATE } from "./constants.js";
import { Pickup } from "./Pickup.js";
import { Player } from "./Player.js";
import { Projectile } from "./Projectile.js";
import { UpgradeSystem } from "./UpgradeSystem.js";
import { WaveManager } from "./WaveManager.js";
import { ChatManager } from "./ChatManager.js";
import { distance, id, nowMs, randomBetween } from "./utils.js";
import { recordMatchResults } from "../profiles/profileService.js";

export interface PlayerProfileMeta {
  userId?: string;
  profileLevel?: number;
  classLevel?: number;
  title?: string;
  skinId?: string;
  skinPalette?: string;
}

type ResolvedJoinPayload = JoinRoomPayload & PlayerProfileMeta;

export class GameRoom {
  readonly arena = { width: ARENA_WIDTH, height: ARENA_HEIGHT };
  phase: GameSnapshot["phase"] = "lobby";
  players = new Map<string, Player>();
  enemies = new Map<string, Enemy>();
  projectiles = new Map<string, Projectile>();
  effects = new Map<string, AreaEffect>();
  pickups = new Map<string, Pickup>();
  readonly waveManager: WaveManager;
  readonly upgradeSystem = new UpgradeSystem();
  readonly chatManager: ChatManager;
  time = 0;
  upgradeDeadline = 0;
  lastActivity = nowMs();
  bestScore = 0;
  matchResults?: MatchResultSummary[];
  private runStartedAt = new Date();
  private matchPersisted = false;
  private readonly abilitySystem: AbilitySystem;
  private readonly collisionSystem: CollisionSystem;
  private readonly interval: NodeJS.Timeout;
  private readonly events: GameEvent[] = [];

  constructor(
    readonly code: string,
    private readonly io: Server
  ) {
    this.waveManager = new WaveManager(this);
    this.abilitySystem = new AbilitySystem(this);
    this.collisionSystem = new CollisionSystem(this);
    this.chatManager = new ChatManager(io, code);
    this.interval = setInterval(() => this.tick(1 / TICK_RATE), 1000 / TICK_RATE);
  }

  get activePlayerCount(): number {
    return [...this.players.values()].filter((player) => player.connected || player.alive).length || 1;
  }

  get connectedPlayerCount(): number {
    return [...this.players.values()].filter((player) => player.connected).length;
  }

  connectPlayer(socketId: string, payload: ResolvedJoinPayload): { ok: true; player: Player } | { ok: false; message: string } {
    this.lastActivity = nowMs();
    const existing = payload.playerToken
      ? [...this.players.values()].find((player) => player.token === payload.playerToken)
      : undefined;

    if (existing) {
      existing.socketId = socketId;
      existing.connected = true;
      existing.disconnectedAt = 0;
      existing.name = payload.playerName || existing.name;
      if (this.phase === "lobby") existing.classType = payload.classType;
      existing.applyProfileMeta({
        userId: payload.userId,
        name: payload.playerName,
        profileLevel: payload.profileLevel,
        classLevel: payload.classLevel,
        title: payload.title,
        skinId: payload.skinId,
        skinPalette: payload.skinPalette
      });
      this.emitRoomState();
      return { ok: true, player: existing };
    }

    if (this.players.size >= MAX_PLAYERS) {
      return { ok: false, message: "Room is full." };
    }

    if (this.phase !== "lobby") {
      return { ok: false, message: "That room is already in a run. Rejoin with the same browser to reconnect." };
    }

    const spawn = this.lobbySpawn(this.players.size);
    const player = new Player({
      socketId,
      token: payload.playerToken,
      name: payload.playerName,
      classType: payload.classType,
      userId: payload.userId,
      profileLevel: payload.profileLevel,
      classLevel: payload.classLevel,
      title: payload.title,
      skinId: payload.skinId,
      skinPalette: payload.skinPalette,
      x: spawn.x,
      y: spawn.y
    });
    player.isHost = this.players.size === 0;
    player.dashCharges = player.maxDashCharges;
    this.players.set(player.id, player);
    this.emitRoomState();
    return { ok: true, player };
  }

  handleDisconnect(socketId: string): void {
    const player = [...this.players.values()].find((candidate) => candidate.socketId === socketId);
    if (!player) return;
    player.connected = false;
    player.ready = false;
    player.disconnectedAt = nowMs();
    this.lastActivity = nowMs();
    this.emitRoomState();
  }

  setReady(playerId: string, ready: boolean): void {
    const player = this.players.get(playerId);
    if (!player || this.phase !== "lobby") return;
    player.ready = ready;
    this.lastActivity = nowMs();
    this.emitRoomState();

    const connected = [...this.players.values()].filter((candidate) => candidate.connected);
    if (connected.length >= 1 && connected.every((candidate) => candidate.ready)) {
      this.startRun();
    }
  }

  handleInput(playerId: string, input: PlayerInput): void {
    const player = this.players.get(playerId);
    if (!player) return;
    player.updateInput(input);
    this.lastActivity = nowMs();
  }

  selectUpgrade(playerId: string, upgradeId: string): void {
    if (this.phase !== "upgrading") return;
    const player = this.players.get(playerId);
    if (!player || !player.alive) return;
    if (this.upgradeSystem.applyUpgrade(player, upgradeId)) {
      this.addEvent({ type: "ability", playerId, x: player.x, y: player.y, text: "upgrade" });
    }
    if (this.allAlivePlayersChoseUpgrade()) {
      this.waveManager.startNextWave();
    }
  }

  beginUpgradePhase(): void {
    if (this.allPlayersDead()) {
      this.finishGame();
      return;
    }
    this.phase = "upgrading";
    this.upgradeDeadline = this.time + 16;
    for (const player of this.players.values()) {
      player.upgradeChoices = player.alive ? this.upgradeSystem.rollOptions(player) : [];
      player.heal(16);
    }
    this.emitRoomState();
  }

  requestRematch(): void {
    if (this.phase !== "gameover") return;
    this.phase = "lobby";
    this.enemies.clear();
    this.projectiles.clear();
    this.effects.clear();
    this.pickups.clear();
    this.waveManager.reset();
    let index = 0;
    for (const player of this.players.values()) {
      player.resetForGame(this.lobbySpawn(index));
      player.ready = false;
      player.upgradeChoices = [];
      index += 1;
    }
    this.emitRoomState();
  }

  postChat(playerId: string, message: unknown): void {
    const player = this.players.get(playerId);
    if (!player) return;
    this.chatManager.post(player, message);
  }

  findNearestAlivePlayer(x: number, y: number): Player | undefined {
    let nearest: Player | undefined;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const player of this.players.values()) {
      if (!player.alive) continue;
      const d = Math.hypot(player.x - x, player.y - y);
      if (d < nearestDistance) {
        nearest = player;
        nearestDistance = d;
      }
    }
    return nearest;
  }

  damageEnemy(enemy: Enemy, amount: number, source?: Player): void {
    if (!this.enemies.has(enemy.id)) return;
    enemy.hp -= amount;
    this.addEvent({ type: "damage", playerId: source?.id, x: enemy.x, y: enemy.y, value: Math.round(amount) });
    if (enemy.hp > 0) return;

    this.enemies.delete(enemy.id);
    const reward = ENEMY_REWARDS[enemy.type];
    if (source) {
      source.score += reward.score;
      source.kills += 1;
      if (enemy.type === "boss") source.bossKills += 1;
    }
    this.spawnRewards(enemy.x, enemy.y, reward.xp, reward.gold);
    if (enemy.type === "boss") {
      this.addEvent({ type: "boss", x: enemy.x, y: enemy.y, text: "Boss defeated" });
    }
  }

  damagePlayer(player: Player, amount: number, x: number, y: number): void {
    const wasAlive = player.alive;
    const dealt = player.takeDamage(amount, this.time);
    if (dealt > 0) {
      this.addEvent({ type: "damage", playerId: player.id, x, y, value: dealt });
    }
    if (wasAlive && !player.alive) {
      this.addEvent({ type: "death", playerId: player.id, x: player.x, y: player.y, text: `${player.name} fell` });
      if (this.allPlayersDead()) this.finishGame();
    }
  }

  addEvent(event: Omit<GameEvent, "id">): void {
    this.events.push({ id: id("event"), ...event });
  }

  emitRoomState(): void {
    this.io.to(this.code).emit("roomState", this.lobbyState());
  }

  lobbyState(): LobbyState {
    return {
      roomCode: this.code,
      phase: this.phase,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      players: [...this.players.values()].map((player) => ({
        id: player.id,
        name: player.name,
        classType: player.classType,
        profileLevel: player.profileLevel,
        classLevel: player.classLevel,
        title: player.title,
        skinId: player.skinId,
        skinPalette: player.skinPalette,
        ready: player.ready,
        connected: player.connected,
        alive: player.alive,
        isHost: player.isHost
      }))
    };
  }

  snapshot(): GameSnapshot {
    const totalScore = [...this.players.values()].reduce((sum, player) => sum + player.score, 0);
    this.bestScore = Math.max(this.bestScore, totalScore);
    return {
      roomCode: this.code,
      phase: this.phase,
      serverTime: Math.round(this.time * 1000),
      arena: this.arena,
      wave: this.waveManager.snapshot(),
      players: [...this.players.values()].map((player) => player.snapshot()),
      enemies: [...this.enemies.values()].map((enemy) => enemy.snapshot()),
      projectiles: [...this.projectiles.values()].map((projectile) => projectile.snapshot()),
      effects: [...this.effects.values()].map((effect) => effect.snapshot()),
      pickups: [...this.pickups.values()].map((pickup) => pickup.snapshot()),
      events: [...this.events],
      bestScore: this.bestScore,
      matchResults: this.matchResults
    };
  }

  stop(): void {
    clearInterval(this.interval);
  }

  isDisposable(): boolean {
    return this.connectedPlayerCount === 0 && nowMs() - this.lastActivity > 60_000;
  }

  private tick(dt: number): void {
    this.time += dt;
    this.removeExpiredDisconnects();
    this.expirePlayerShields();

    const canMove = this.phase === "playing" || this.phase === "upgrading";
    for (const player of this.players.values()) {
      player.update(dt, canMove);
    }

    if (this.phase === "playing") {
      for (const player of this.players.values()) this.abilitySystem.updatePlayer(player);
      for (const enemy of this.enemies.values()) enemy.update(this, dt);
    }

    if (this.phase === "playing" || this.phase === "upgrading") {
      for (const projectile of this.projectiles.values()) projectile.update(dt);
      for (const effect of this.effects.values()) effect.update(dt);
      this.collisionSystem.update(dt);
      this.cleanupExpiredEntities();
    }

    if (this.phase === "playing") {
      this.waveManager.update(dt);
    } else if (this.phase === "upgrading") {
      if (this.time >= this.upgradeDeadline || this.allAlivePlayersChoseUpgrade()) {
        this.waveManager.startNextWave();
      }
    }

    this.io.to(this.code).emit("snapshot", this.snapshot());
    this.events.length = 0;
  }

  private startRun(): void {
    this.time = 0;
    this.enemies.clear();
    this.projectiles.clear();
    this.effects.clear();
    this.pickups.clear();
    this.waveManager.reset();
    this.matchResults = undefined;
    this.matchPersisted = false;
    this.runStartedAt = new Date();
    let index = 0;
    for (const player of this.players.values()) {
      player.resetForGame(this.runSpawn(index));
      index += 1;
    }
    this.waveManager.startNextWave();
  }

  private finishGame(): void {
    if (this.phase === "gameover") return;
    this.phase = "gameover";
    const score = [...this.players.values()].reduce((sum, player) => sum + player.score, 0);
    this.bestScore = Math.max(this.bestScore, score);
    this.addEvent({ type: "gameover", x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2, text: "Party defeated" });
    void this.persistMatchResults();
    this.emitRoomState();
  }

  private async persistMatchResults(): Promise<void> {
    if (this.matchPersisted) return;
    this.matchPersisted = true;
    try {
      this.matchResults = await recordMatchResults({
        roomCode: this.code,
        gameMode: "normal",
        difficulty: "normal",
        startedAt: this.runStartedAt,
        endedAt: new Date(),
        players: [...this.players.values()].map((player) => ({
          userId: player.userId,
          playerId: player.id,
          playerName: player.name,
          classType: player.classType,
          score: player.score,
          waveReached: this.waveManager.wave,
          xpEarned: player.matchXpEarned,
          goldEarned: player.matchGoldEarned,
          enemiesDefeated: player.kills,
          bossesDefeated: player.bossKills
        }))
      });
      this.io.to(this.code).emit("matchResults", this.matchResults);
    } catch (error) {
      console.error("Failed to persist match results", error);
    }
  }

  private allPlayersDead(): boolean {
    const players = [...this.players.values()];
    return players.length > 0 && players.every((player) => !player.alive);
  }

  private allAlivePlayersChoseUpgrade(): boolean {
    return [...this.players.values()].filter((player) => player.alive).every((player) => player.upgradeChoices.length === 0);
  }

  private cleanupExpiredEntities(): void {
    for (const projectile of [...this.projectiles.values()]) {
      if (projectile.expired) this.projectiles.delete(projectile.id);
    }
    for (const effect of [...this.effects.values()]) {
      if (effect.expired) this.effects.delete(effect.id);
    }
  }

  private expirePlayerShields(): void {
    for (const player of this.players.values()) {
      if (player.shieldUntil > 0 && player.shieldUntil <= this.time) {
        player.shieldUntil = 0;
        player.shield = 0;
      }
    }
  }

  private removeExpiredDisconnects(): void {
    if (this.phase === "playing" || this.phase === "upgrading") return;
    for (const player of [...this.players.values()]) {
      if (player.connected || player.disconnectedAt <= 0) continue;
      if (nowMs() - player.disconnectedAt < DISCONNECT_GRACE_MS) continue;
      this.players.delete(player.id);
    }
  }

  private spawnRewards(x: number, y: number, xp: number, gold: number): void {
    const drops = [
      { type: "xp" as const, value: xp },
      { type: "gold" as const, value: gold }
    ];
    for (const drop of drops) {
      const count = drop.type === "gold" && gold > 30 ? 3 : 1;
      for (let i = 0; i < count; i += 1) {
        const pickup = new Pickup({
          id: id("pickup"),
          type: drop.type,
          value: Math.ceil(drop.value / count),
          x: x + randomBetween(-28, 28),
          y: y + randomBetween(-28, 28)
        });
        this.pickups.set(pickup.id, pickup);
      }
    }
  }

  private lobbySpawn(index: number): Vec2 {
    return {
      x: ARENA_WIDTH / 2 + Math.cos(index * 1.2) * 90,
      y: ARENA_HEIGHT / 2 + Math.sin(index * 1.2) * 90
    };
  }

  private runSpawn(index: number): Vec2 {
    return {
      x: ARENA_WIDTH / 2 + Math.cos(index * 1.05) * 70,
      y: ARENA_HEIGHT / 2 + Math.sin(index * 1.05) * 70
    };
  }
}
