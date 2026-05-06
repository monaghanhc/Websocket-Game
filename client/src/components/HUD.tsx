import { useEffect, useState } from "react";
import { Coins, Crown, Heart, Signal, Skull, Star, Volume2, VolumeX, Zap } from "lucide-react";
import type { AbilitySlot } from "@dungeon-party/shared";
import type { NetworkClient } from "../network/NetworkClient";
import { soundEngine } from "../game/audio";

const abilityLabels: Record<AbilitySlot, string> = {
  basic: "Atk",
  q: "Q",
  e: "E",
  r: "R"
};

export function HUD({ network }: { network: NetworkClient }) {
  const player = network.localPlayer;
  const snapshot = network.snapshot;
  const [muted, setMuted] = useState(soundEngine.muted);
  const boss = snapshot?.enemies.find((enemy) => enemy.isBoss);

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  if (!snapshot || !player) return null;

  const hpPercent = Math.max(0, Math.min(1, player.hp / player.maxHp));
  const xpPercent = Math.max(0, Math.min(1, player.xp / player.xpToNext));

  return (
    <div className="hud">
      {boss && (
        <div className="boss-bar">
          <div className="boss-title">
            <Crown size={16} />
            Boss
          </div>
          <div className="bar boss">
            <span style={{ width: `${(boss.hp / boss.maxHp) * 100}%` }} />
          </div>
        </div>
      )}

      <div className="hud-top">
        <div className="stat-block wide">
          <div className="stat-label">
            <Heart size={16} />
            {player.name}
          </div>
          <div className="bar health">
            <span style={{ width: `${hpPercent * 100}%` }} />
          </div>
          <small>
            {player.hp}/{player.maxHp} HP {player.shield > 0 ? `+${player.shield} shield` : ""}
          </small>
        </div>
        <div className="stat-block">
          <Star size={16} />
          <strong>Wave {snapshot.wave.wave}</strong>
          <small>{snapshot.wave.enemiesRemaining + snapshot.wave.spawnRemaining} foes</small>
        </div>
        <div className="stat-block">
          <Coins size={16} />
          <strong>{player.gold}</strong>
          <small>Gold</small>
        </div>
        <div className="stat-block">
          <Skull size={16} />
          <strong>{player.score}</strong>
          <small>Score</small>
        </div>
        <div className="stat-block">
          <Signal size={16} />
          <strong>{network.ping} ms</strong>
          <small>{network.connectionStatus}</small>
        </div>
        <button className="icon-button hud-mute" onClick={() => setMuted((value) => !value)} title={muted ? "Unmute" : "Mute"}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      </div>

      <div className="hud-bottom">
        <div className="xp-strip">
          <div className="stat-label">
            <Zap size={15} />
            Level {player.level}
          </div>
          <div className="bar xp">
            <span style={{ width: `${xpPercent * 100}%` }} />
          </div>
        </div>
        <div className="ability-row">
          {(Object.keys(player.cooldowns) as AbilitySlot[]).map((slot) => {
            const cooldown = player.cooldowns[slot];
            const cooling = cooldown.remaining > 0;
            return (
              <div key={slot} className={`ability-chip ${cooling ? "cooling" : ""}`}>
                <strong>{abilityLabels[slot]}</strong>
                <span>{cooling ? cooldown.remaining.toFixed(1) : slot === "q" && player.maxDashCharges > 0 ? `${player.dashCharges}/${player.maxDashCharges}` : "Ready"}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
