import type { LeaderboardEntry, LeaderboardResponse } from "@dungeon-party/shared";
import { prisma } from "../db/client.js";

type LeaderboardMetric = "bestScore" | "highestWave" | "bossesDefeated";

export async function getLeaderboards(userId?: string): Promise<LeaderboardResponse> {
  const [bestScore, highestWave, bossKills] = await Promise.all([
    leaderboardFor("bestScore"),
    leaderboardFor("highestWave"),
    leaderboardFor("bossesDefeated")
  ]);

  return {
    bestScore,
    highestWave,
    bossKills,
    currentUser: userId
      ? {
          bestScoreRank: await rankFor(userId, "bestScore"),
          highestWaveRank: await rankFor(userId, "highestWave"),
          bossKillsRank: await rankFor(userId, "bossesDefeated")
        }
      : undefined
  };
}

async function leaderboardFor(metric: LeaderboardMetric): Promise<LeaderboardEntry[]> {
  const rows = await prisma.profile.findMany({
    orderBy: [{ [metric]: "desc" }, { updatedAt: "asc" }],
    take: 50,
    include: {
      user: true,
      selectedTitle: true
    }
  });

  return rows.map((row, index) => ({
    rank: index + 1,
    userId: row.userId,
    username: row.user.username,
    displayName: row.displayName,
    title: row.selectedTitle?.name,
    value: row[metric],
    secondaryValue: metric === "bestScore" ? row.highestWave : row.bestScore
  }));
}

async function rankFor(userId: string, metric: LeaderboardMetric): Promise<number | undefined> {
  const profile = await prisma.profile.findUnique({ where: { userId } });
  if (!profile) return undefined;
  const better = await prisma.profile.count({
    where: {
      [metric]: {
        gt: profile[metric]
      }
    }
  });
  return better + 1;
}
