export const PLAYER_CLASSES = ["knight", "archer", "mage", "healer"] as const;
export type PlayerClass = (typeof PLAYER_CLASSES)[number];

export const ENEMY_TYPES = ["grunt", "spitter", "tank", "runner", "boss"] as const;
export type EnemyType = (typeof ENEMY_TYPES)[number];

export type RoomPhase = "lobby" | "playing" | "upgrading" | "gameover";
export type AbilitySlot = "basic" | "q" | "e" | "r";
export type PickupType = "gold" | "xp";
export type ProjectileType = "arrow" | "bolt" | "fireball" | "ice" | "spit" | "bossOrb";
export type EffectType =
  | "slash"
  | "shockwave"
  | "trap"
  | "meteor"
  | "healing"
  | "taunt"
  | "shield"
  | "bossSlam";

export interface Vec2 {
  x: number;
  y: number;
}

export interface ArenaSnapshot {
  width: number;
  height: number;
}

export interface PlayerInput {
  seq: number;
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  aim: Vec2;
  attack: boolean;
  abilities: {
    q: boolean;
    e: boolean;
    r: boolean;
  };
  sentAt?: number;
}

export interface JoinRoomPayload {
  roomCode?: string;
  playerName: string;
  classType: PlayerClass;
  playerToken?: string;
  authToken?: string;
}

export interface JoinRoomResult {
  ok: boolean;
  message?: string;
  roomCode?: string;
  playerId?: string;
  playerToken?: string;
  room?: LobbyState;
  snapshot?: GameSnapshot;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  classType: PlayerClass;
  profileLevel?: number;
  classLevel?: number;
  title?: string;
  skinId?: string;
  skinPalette?: string;
  ready: boolean;
  connected: boolean;
  alive: boolean;
  isHost: boolean;
}

export interface LobbyState {
  roomCode: string;
  phase: RoomPhase;
  players: LobbyPlayer[];
  minPlayers: number;
  maxPlayers: number;
}

export interface UpgradeOption {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export interface CooldownSnapshot {
  remaining: number;
  max: number;
}

export interface PlayerSnapshot {
  id: string;
  userId?: string;
  name: string;
  classType: PlayerClass;
  profileLevel?: number;
  classLevel?: number;
  title?: string;
  skinId?: string;
  skinPalette?: string;
  x: number;
  y: number;
  radius: number;
  aim: Vec2;
  hp: number;
  maxHp: number;
  shield: number;
  level: number;
  xp: number;
  xpToNext: number;
  gold: number;
  score: number;
  kills: number;
  alive: boolean;
  connected: boolean;
  ready: boolean;
  cooldowns: Record<AbilitySlot, CooldownSnapshot>;
  dashCharges: number;
  maxDashCharges: number;
  upgradeChoices?: UpgradeOption[];
}

export interface EnemySnapshot {
  id: string;
  type: EnemyType;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  slowed: boolean;
  isBoss: boolean;
}

export interface ProjectileSnapshot {
  id: string;
  type: ProjectileType;
  ownerTeam: "player" | "enemy";
  x: number;
  y: number;
  radius: number;
  angle: number;
}

export interface EffectSnapshot {
  id: string;
  type: EffectType;
  ownerTeam: "player" | "enemy";
  x: number;
  y: number;
  radius: number;
  lifetime: number;
  maxLifetime: number;
}

export interface PickupSnapshot {
  id: string;
  type: PickupType;
  x: number;
  y: number;
  value: number;
}

export type GameEventType =
  | "damage"
  | "heal"
  | "coin"
  | "xp"
  | "level"
  | "death"
  | "boss"
  | "gameover"
  | "ability";

export interface GameEvent {
  id: string;
  type: GameEventType;
  x: number;
  y: number;
  value?: number;
  text?: string;
  playerId?: string;
}

export interface WaveSnapshot {
  wave: number;
  enemiesRemaining: number;
  spawnRemaining: number;
  nextWaveIn: number;
  isBossWave: boolean;
}

export interface GameSnapshot {
  roomCode: string;
  phase: RoomPhase;
  serverTime: number;
  arena: ArenaSnapshot;
  wave: WaveSnapshot;
  players: PlayerSnapshot[];
  enemies: EnemySnapshot[];
  projectiles: ProjectileSnapshot[];
  effects: EffectSnapshot[];
  pickups: PickupSnapshot[];
  events: GameEvent[];
  bestScore: number;
  matchResults?: MatchResultSummary[];
}

export interface ChatMessage {
  id: string;
  roomCode: string;
  playerId: string;
  playerName: string;
  message: string;
  createdAt: number;
}

export interface GameOverStats {
  wave: number;
  score: number;
  gold: number;
  kills: number;
}

export interface ClassProgressSummary {
  classType: PlayerClass;
  level: number;
  xp: number;
  xpToNext: number;
}

export interface ProfileSummary {
  userId: string;
  username: string;
  email: string;
  displayName: string;
  preferredClass: PlayerClass;
  selectedSkinId?: string;
  selectedSkinName?: string;
  selectedSkinPalette?: string;
  selectedTitleId?: string;
  selectedTitleName?: string;
  profileLevel: number;
  totalXp: number;
  xpToNext: number;
  totalGold: number;
  highestWave: number;
  bestScore: number;
  gamesPlayed: number;
  enemiesDefeated: number;
  bossesDefeated: number;
  totalPlaytimeSeconds: number;
  classProgress: ClassProgressSummary[];
  unlockedSkins: CosmeticSummary[];
  unlockedTitles: TitleSummary[];
  achievements: AchievementSummary[];
  inventory: InventoryItemSummary[];
  recentMatches: MatchHistorySummary[];
  guild?: GuildSummary;
}

export interface CosmeticSummary {
  id: string;
  name: string;
  classType: PlayerClass;
  palette: string;
  unlockType: string;
  costGold: number;
}

export interface TitleSummary {
  id: string;
  name: string;
}

export interface AchievementSummary {
  id: string;
  name: string;
  description: string;
  progress: number;
  target: number;
  unlocked: boolean;
  rewardGold: number;
  rewardXp: number;
}

export interface InventoryItemSummary {
  id: string;
  itemId: string;
  name: string;
  rarity: "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary";
  slot: "Weapon" | "Armor" | "Trinket";
  stats: Record<string, number>;
  description: string;
  equipped: boolean;
}

export interface GuildSummary {
  id: string;
  name: string;
  tag: string;
  role: "OWNER" | "OFFICER" | "MEMBER";
}

export interface MatchHistorySummary {
  id: string;
  roomCode: string;
  gameMode: string;
  difficulty: string;
  classType: PlayerClass;
  score: number;
  waveReached: number;
  xpEarned: number;
  goldEarned: number;
  enemiesDefeated: number;
  bossesDefeated: number;
  itemsFound: InventoryItemSummary[];
  startedAt: string;
  endedAt: string;
  playtimeSeconds: number;
}

export interface MatchResultSummary {
  userId: string;
  playerId: string;
  playerName: string;
  classType: PlayerClass;
  profileLevelBefore: number;
  profileLevelAfter: number;
  classLevelBefore: number;
  classLevelAfter: number;
  xpEarned: number;
  goldEarned: number;
  score: number;
  waveReached: number;
  enemiesDefeated: number;
  bossesDefeated: number;
  playtimeSeconds: number;
  itemsFound: InventoryItemSummary[];
  achievementsUnlocked: AchievementSummary[];
}

export interface AuthResponse {
  ok: boolean;
  message?: string;
  token?: string;
  profile?: ProfileSummary;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  title?: string;
  value: number;
  secondaryValue?: number;
}

export interface LeaderboardResponse {
  bestScore: LeaderboardEntry[];
  highestWave: LeaderboardEntry[];
  bossKills: LeaderboardEntry[];
  currentUser?: {
    bestScoreRank?: number;
    highestWaveRank?: number;
    bossKillsRank?: number;
  };
}
