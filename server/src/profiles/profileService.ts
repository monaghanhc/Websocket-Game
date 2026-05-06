import type {
  AchievementSummary,
  ClassProgressSummary,
  InventoryItemSummary,
  MatchHistorySummary,
  MatchResultSummary,
  PlayerClass,
  ProfileSummary
} from "@dungeon-party/shared";
import { PLAYER_CLASSES } from "@dungeon-party/shared";
import { Prisma, type ItemDefinition } from "@prisma/client";
import { prisma } from "../db/client.js";
import { starterSkinFor } from "./definitions.js";

type Tx = Prisma.TransactionClient;

export interface PlayerMatchInput {
  userId?: string;
  playerId: string;
  playerName: string;
  classType: PlayerClass;
  score: number;
  waveReached: number;
  xpEarned: number;
  goldEarned: number;
  enemiesDefeated: number;
  bossesDefeated: number;
}

export interface RoomMatchInput {
  roomCode: string;
  gameMode: string;
  difficulty: string;
  startedAt: Date;
  endedAt: Date;
  players: PlayerMatchInput[];
}

export function levelForXp(totalXp: number, base = 100, growth = 75): number {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  while (remaining >= xpNeededForLevel(level, base, growth)) {
    remaining -= xpNeededForLevel(level, base, growth);
    level += 1;
  }
  return level;
}

export function xpNeededForLevel(level: number, base = 100, growth = 75): number {
  return base + level * growth;
}

export async function createDefaultProgression(userId: string): Promise<void> {
  for (const classType of PLAYER_CLASSES) {
    await prisma.classProgress.upsert({
      where: { userId_classType: { userId, classType } },
      update: {},
      create: { userId, classType }
    });

    await prisma.userSkin.upsert({
      where: { userId_skinId: { userId, skinId: starterSkinFor(classType) } },
      update: {},
      create: { userId, skinId: starterSkinFor(classType) }
    });
  }

  await prisma.userTitle.upsert({
    where: { userId_titleId: { userId, titleId: "title_brave" } },
    update: {},
    create: { userId, titleId: "title_brave" }
  });
}

export async function serializeProfile(userId: string): Promise<ProfileSummary> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      profile: { include: { selectedSkin: true, selectedTitle: true } },
      classProgress: true,
      skins: { include: { skin: true } },
      titles: { include: { title: true } },
      achievements: { include: { achievement: true } },
      inventory: { include: { item: true }, orderBy: { foundAt: "desc" } },
      matches: { orderBy: { endedAt: "desc" }, take: 10 },
      guildMembers: { include: { guild: true }, take: 1 }
    }
  });
  if (!user || !user.profile) throw new Error("Profile not found.");

  const profileLevel = levelForXp(user.profile.totalXp);
  const achievements = await serializeAchievements(userId);

  return {
    userId: user.id,
    username: user.username,
    email: user.email,
    displayName: user.profile.displayName,
    preferredClass: user.profile.preferredClass as PlayerClass,
    selectedSkinId: user.profile.selectedSkinId ?? undefined,
    selectedSkinName: user.profile.selectedSkin?.name,
    selectedSkinPalette: user.profile.selectedSkin?.palette,
    selectedTitleId: user.profile.selectedTitleId ?? undefined,
    selectedTitleName: user.profile.selectedTitle?.name,
    profileLevel,
    totalXp: user.profile.totalXp,
    xpToNext: xpNeededForLevel(profileLevel),
    totalGold: user.profile.totalGold,
    highestWave: user.profile.highestWave,
    bestScore: user.profile.bestScore,
    gamesPlayed: user.profile.gamesPlayed,
    enemiesDefeated: user.profile.enemiesDefeated,
    bossesDefeated: user.profile.bossesDefeated,
    totalPlaytimeSeconds: user.profile.totalPlaytimeSeconds,
    classProgress: PLAYER_CLASSES.map((classType) => {
      const progress = user.classProgress.find((entry) => entry.classType === classType);
      const xp = progress?.xp ?? 0;
      const level = levelForXp(xp, 80, 60);
      return {
        classType,
        level,
        xp,
        xpToNext: xpNeededForLevel(level, 80, 60)
      };
    }),
    unlockedSkins: user.skins.map((entry) => ({
      id: entry.skin.id,
      name: entry.skin.name,
      classType: entry.skin.classType as PlayerClass,
      palette: entry.skin.palette,
      unlockType: entry.skin.unlockType,
      costGold: entry.skin.costGold
    })),
    unlockedTitles: user.titles.map((entry) => ({ id: entry.title.id, name: entry.title.name })),
    achievements,
    inventory: user.inventory.map(serializeInventoryItem),
    recentMatches: user.matches.map(serializeMatch),
    guild: user.guildMembers[0]
      ? {
          id: user.guildMembers[0].guild.id,
          name: user.guildMembers[0].guild.name,
          tag: user.guildMembers[0].guild.tag,
          role: user.guildMembers[0].role as "OWNER" | "OFFICER" | "MEMBER"
        }
      : undefined
  };
}

export async function updateProfilePreferences(
  userId: string,
  raw: { displayName?: unknown; preferredClass?: unknown; selectedSkinId?: unknown; selectedTitleId?: unknown }
): Promise<ProfileSummary> {
  const data: Prisma.ProfileUpdateInput = {};
  if (typeof raw.displayName === "string" && raw.displayName.trim().length >= 2 && raw.displayName.trim().length <= 18) {
    data.displayName = raw.displayName.trim();
  }
  if (typeof raw.preferredClass === "string" && PLAYER_CLASSES.includes(raw.preferredClass as PlayerClass)) {
    data.preferredClass = raw.preferredClass;
  }
  if (typeof raw.selectedSkinId === "string") {
    const owns = await prisma.userSkin.findUnique({ where: { userId_skinId: { userId, skinId: raw.selectedSkinId } } });
    if (owns) data.selectedSkin = { connect: { id: raw.selectedSkinId } };
  }
  if (typeof raw.selectedTitleId === "string") {
    const owns = await prisma.userTitle.findUnique({ where: { userId_titleId: { userId, titleId: raw.selectedTitleId } } });
    if (owns) data.selectedTitle = { connect: { id: raw.selectedTitleId } };
  }

  await prisma.profile.update({ where: { userId }, data });
  return serializeProfile(userId);
}

export async function recordMatchResults(input: RoomMatchInput): Promise<MatchResultSummary[]> {
  const endedAt = input.endedAt;
  const playtimeSeconds = Math.max(1, Math.round((input.endedAt.getTime() - input.startedAt.getTime()) / 1000));
  const results: MatchResultSummary[] = [];

  for (const player of input.players) {
    if (!player.userId) continue;
    const result = await prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUniqueOrThrow({ where: { userId: player.userId } });
      const classProgress = await tx.classProgress.upsert({
        where: { userId_classType: { userId: player.userId!, classType: player.classType } },
        update: {},
        create: { userId: player.userId!, classType: player.classType }
      });

      const profileLevelBefore = levelForXp(profile.totalXp);
      const classLevelBefore = levelForXp(classProgress.xp, 80, 60);
      const classXpAfter = classProgress.xp + player.xpEarned;
      const totalXpAfter = profile.totalXp + player.xpEarned;
      const totalGoldAfter = profile.totalGold + player.goldEarned;
      const classLevelAfter = levelForXp(classXpAfter, 80, 60);
      const profileLevelAfter = levelForXp(totalXpAfter);

      const match = await tx.matchHistory.create({
        data: {
          userId: player.userId!,
          roomCode: input.roomCode,
          gameMode: input.gameMode,
          difficulty: input.difficulty,
          classType: player.classType,
          score: player.score,
          waveReached: player.waveReached,
          xpEarned: player.xpEarned,
          goldEarned: player.goldEarned,
          enemiesDefeated: player.enemiesDefeated,
          bossesDefeated: player.bossesDefeated,
          itemsFoundJson: "[]",
          startedAt: input.startedAt,
          endedAt,
          playtimeSeconds
        }
      });

      await tx.profile.update({
        where: { userId: player.userId! },
        data: {
          totalXp: totalXpAfter,
          totalGold: totalGoldAfter,
          highestWave: Math.max(profile.highestWave, player.waveReached),
          bestScore: Math.max(profile.bestScore, player.score),
          gamesPlayed: { increment: 1 },
          enemiesDefeated: { increment: player.enemiesDefeated },
          bossesDefeated: { increment: player.bossesDefeated },
          totalPlaytimeSeconds: { increment: playtimeSeconds }
        }
      });

      await tx.classProgress.update({
        where: { userId_classType: { userId: player.userId!, classType: player.classType } },
        data: {
          xp: classXpAfter,
          level: classLevelAfter
        }
      });

      const itemsFound = await rollAndGrantItems(tx, player.userId!, player.bossesDefeated, player.enemiesDefeated);
      if (itemsFound.length > 0) {
        await tx.matchHistory.update({
          where: { id: match.id },
          data: { itemsFoundJson: JSON.stringify(itemsFound) }
        });
      }
      const achievementsUnlocked = await updateAchievements(tx, player.userId!, classLevelAfter);

      return {
        userId: player.userId!,
        playerId: player.playerId,
        playerName: player.playerName,
        classType: player.classType,
        profileLevelBefore,
        profileLevelAfter,
        classLevelBefore,
        classLevelAfter,
        xpEarned: player.xpEarned,
        goldEarned: player.goldEarned,
        score: player.score,
        waveReached: player.waveReached,
        enemiesDefeated: player.enemiesDefeated,
        bossesDefeated: player.bossesDefeated,
        playtimeSeconds,
        itemsFound,
        achievementsUnlocked
      };
    });
    results.push(result);
  }

  return results;
}

async function serializeAchievements(userId: string): Promise<AchievementSummary[]> {
  const [definitions, userAchievements] = await Promise.all([
    prisma.achievementDefinition.findMany({ orderBy: { id: "asc" } }),
    prisma.userAchievement.findMany({ where: { userId } })
  ]);
  return definitions.map((definition) => {
    const progress = userAchievements.find((entry) => entry.achievementId === definition.id);
    return {
      id: definition.id,
      name: definition.name,
      description: definition.description,
      progress: Math.min(definition.target, progress?.progress ?? 0),
      target: definition.target,
      unlocked: Boolean(progress?.unlockedAt),
      rewardGold: definition.rewardGold,
      rewardXp: definition.rewardXp
    };
  });
}

async function updateAchievements(tx: Tx, userId: string, newestClassLevel: number): Promise<AchievementSummary[]> {
  const [profile, definitions, existing, inventoryCount] = await Promise.all([
    tx.profile.findUniqueOrThrow({ where: { userId } }),
    tx.achievementDefinition.findMany(),
    tx.userAchievement.findMany({ where: { userId } }),
    tx.inventoryItem.count({ where: { userId } })
  ]);

  const unlocked: AchievementSummary[] = [];
  for (const definition of definitions) {
    const current = existing.find((entry) => entry.achievementId === definition.id);
    const progress = metricValue(definition.metric, profile, inventoryCount, newestClassLevel);
    const alreadyUnlocked = Boolean(current?.unlockedAt);
    const shouldUnlock = progress >= definition.target && !alreadyUnlocked;
    await tx.userAchievement.upsert({
      where: { userId_achievementId: { userId, achievementId: definition.id } },
      update: {
        progress: Math.max(current?.progress ?? 0, progress),
        ...(shouldUnlock ? { unlockedAt: new Date(), rewardedAt: new Date() } : {})
      },
      create: {
        userId,
        achievementId: definition.id,
        progress,
        unlockedAt: shouldUnlock ? new Date() : null,
        rewardedAt: shouldUnlock ? new Date() : null
      }
    });

    if (!shouldUnlock) continue;

    const rewardData: Prisma.ProfileUpdateInput = {};
    if (definition.rewardGold > 0) rewardData.totalGold = { increment: definition.rewardGold };
    if (definition.rewardXp > 0) rewardData.totalXp = { increment: definition.rewardXp };
    if (Object.keys(rewardData).length > 0) {
      await tx.profile.update({ where: { userId }, data: rewardData });
    }
    if (definition.rewardSkinId) {
      await tx.userSkin.upsert({
        where: { userId_skinId: { userId, skinId: definition.rewardSkinId } },
        update: {},
        create: { userId, skinId: definition.rewardSkinId }
      });
    }
    if (definition.rewardTitleId) {
      await tx.userTitle.upsert({
        where: { userId_titleId: { userId, titleId: definition.rewardTitleId } },
        update: {},
        create: { userId, titleId: definition.rewardTitleId }
      });
    }

    unlocked.push({
      id: definition.id,
      name: definition.name,
      description: definition.description,
      progress: definition.target,
      target: definition.target,
      unlocked: true,
      rewardGold: definition.rewardGold,
      rewardXp: definition.rewardXp
    });
  }
  return unlocked;
}

function metricValue(metric: string, profile: { enemiesDefeated: number; bossesDefeated: number; highestWave: number }, inventoryCount: number, classLevel: number): number {
  if (metric === "enemiesDefeated") return profile.enemiesDefeated;
  if (metric === "bossesDefeated") return profile.bossesDefeated;
  if (metric === "highestWave") return profile.highestWave;
  if (metric === "itemsCollected") return inventoryCount;
  if (metric === "classLevel") return classLevel;
  return 0;
}

async function rollAndGrantItems(tx: Tx, userId: string, bossesDefeated: number, enemiesDefeated: number): Promise<InventoryItemSummary[]> {
  const chance = Math.min(0.85, bossesDefeated * 0.45 + enemiesDefeated * 0.004);
  if (Math.random() > chance) return [];
  const item = await chooseItem(tx, bossesDefeated > 0);
  if (!item) return [];
  const inventory = await tx.inventoryItem.create({
    data: {
      userId,
      itemId: item.id,
      source: bossesDefeated > 0 ? "boss" : "enemy"
    },
    include: { item: true }
  });
  return [serializeInventoryItem(inventory)];
}

async function chooseItem(tx: Tx, boss: boolean): Promise<ItemDefinition | null> {
  const items = await tx.itemDefinition.findMany();
  if (items.length === 0) return null;
  const weighted = items.flatMap((item) => {
    const weight =
      item.rarity === "Legendary"
        ? boss
          ? 5
          : 1
        : item.rarity === "Epic"
          ? boss
            ? 10
            : 3
          : item.rarity === "Rare"
            ? 18
            : item.rarity === "Uncommon"
              ? 28
              : 42;
    return Array.from({ length: weight }, () => item);
  });
  return weighted[Math.floor(Math.random() * weighted.length)] ?? items[0];
}

function serializeInventoryItem(entry: { id: string; itemId: string; equipped: boolean; item: ItemDefinition }): InventoryItemSummary {
  return {
    id: entry.id,
    itemId: entry.itemId,
    name: entry.item.name,
    rarity: entry.item.rarity as InventoryItemSummary["rarity"],
    slot: entry.item.slot as InventoryItemSummary["slot"],
    stats: JSON.parse(entry.item.statsJson) as Record<string, number>,
    description: entry.item.description,
    equipped: entry.equipped
  };
}

function serializeMatch(match: {
  id: string;
  roomCode: string;
  gameMode: string;
  difficulty: string;
  classType: string;
  score: number;
  waveReached: number;
  xpEarned: number;
  goldEarned: number;
  enemiesDefeated: number;
  bossesDefeated: number;
  itemsFoundJson: string;
  startedAt: Date;
  endedAt: Date;
  playtimeSeconds: number;
}): MatchHistorySummary {
  return {
    id: match.id,
    roomCode: match.roomCode,
    gameMode: match.gameMode,
    difficulty: match.difficulty,
    classType: match.classType as PlayerClass,
    score: match.score,
    waveReached: match.waveReached,
    xpEarned: match.xpEarned,
    goldEarned: match.goldEarned,
    enemiesDefeated: match.enemiesDefeated,
    bossesDefeated: match.bossesDefeated,
    itemsFound: JSON.parse(match.itemsFoundJson) as InventoryItemSummary[],
    startedAt: match.startedAt.toISOString(),
    endedAt: match.endedAt.toISOString(),
    playtimeSeconds: match.playtimeSeconds
  };
}
