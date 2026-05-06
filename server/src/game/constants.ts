import type { PlayerClass } from "@dungeon-party/shared";

export const ARENA_WIDTH = 2400;
export const ARENA_HEIGHT = 1600;
export const TICK_RATE = 20;
export const SNAPSHOT_RATE = 20;
export const MAX_PLAYERS = 6;
export const MIN_PLAYERS = 2;
export const DISCONNECT_GRACE_MS = 45_000;
export const EMPTY_ROOM_TTL_MS = 60_000;

export interface ClassStats {
  maxHp: number;
  speed: number;
  radius: number;
  basicDamage: number;
  basicCooldown: number;
  cooldowns: {
    q: number;
    e: number;
    r: number;
  };
}

export const CLASS_STATS: Record<PlayerClass, ClassStats> = {
  knight: {
    maxHp: 145,
    speed: 185,
    radius: 23,
    basicDamage: 22,
    basicCooldown: 0.42,
    cooldowns: { q: 8, e: 11, r: 14 }
  },
  archer: {
    maxHp: 95,
    speed: 220,
    radius: 20,
    basicDamage: 15,
    basicCooldown: 0.34,
    cooldowns: { q: 5.5, e: 9, r: 12 }
  },
  mage: {
    maxHp: 90,
    speed: 190,
    radius: 20,
    basicDamage: 17,
    basicCooldown: 0.48,
    cooldowns: { q: 6, e: 8, r: 18 }
  },
  healer: {
    maxHp: 112,
    speed: 190,
    radius: 20,
    basicDamage: 12,
    basicCooldown: 0.44,
    cooldowns: { q: 9, e: 13, r: 28 }
  }
};

export const ENEMY_REWARDS = {
  grunt: { xp: 8, gold: 4, score: 25 },
  spitter: { xp: 12, gold: 7, score: 40 },
  tank: { xp: 18, gold: 12, score: 65 },
  runner: { xp: 10, gold: 5, score: 35 },
  boss: { xp: 90, gold: 80, score: 600 }
} as const;
