import { RotateCcw } from "lucide-react";
import type { NetworkClient } from "../network/NetworkClient";

export function GameOverScreen({ network }: { network: NetworkClient }) {
  const snapshot = network.snapshot;
  if (!snapshot) return null;

  const score = snapshot.players.reduce((sum, player) => sum + player.score, 0);
  const kills = snapshot.players.reduce((sum, player) => sum + player.kills, 0);
  const gold = snapshot.players.reduce((sum, player) => sum + player.gold, 0);
  const result = network.matchResults.find((entry) => entry.playerId === network.playerId);

  return (
    <div className="overlay-panel gameover-panel">
      <p className="eyebrow">Party defeated</p>
      <h2>Game Over</h2>
      <div className="result-grid">
        <span>
          <strong>{snapshot.wave.wave}</strong>
          Wave
        </span>
        <span>
          <strong>{score}</strong>
          Score
        </span>
        <span>
          <strong>{kills}</strong>
          Kills
        </span>
        <span>
          <strong>{gold}</strong>
          Gold
        </span>
      </div>
      <p>Local best party score: {network.localBestScore}</p>
      {result && (
        <div className="postmatch-panel">
          <strong>Saved Match Results</strong>
          <span>
            +{result.xpEarned} XP · +{result.goldEarned} gold · {result.enemiesDefeated} enemies · {result.bossesDefeated} bosses
          </span>
          {(result.profileLevelAfter > result.profileLevelBefore || result.classLevelAfter > result.classLevelBefore) && (
            <span>
              Level up: profile {result.profileLevelBefore}-&gt;{result.profileLevelAfter}, class {result.classLevelBefore}-&gt;
              {result.classLevelAfter}
            </span>
          )}
          {result.itemsFound.length > 0 && <span>Loot: {result.itemsFound.map((item) => item.name).join(", ")}</span>}
          {result.achievementsUnlocked.length > 0 && (
            <span>Achievements: {result.achievementsUnlocked.map((achievement) => achievement.name).join(", ")}</span>
          )}
        </div>
      )}
      <button className="primary-button" onClick={() => network.requestRematch()}>
        <RotateCcw size={18} />
        Rematch
      </button>
    </div>
  );
}
