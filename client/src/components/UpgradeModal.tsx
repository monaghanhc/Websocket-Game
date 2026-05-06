import { Gauge, Heart, Shield, Sparkles, Swords, Zap } from "lucide-react";
import type { UpgradeOption } from "@dungeon-party/shared";
import type { NetworkClient } from "../network/NetworkClient";

function iconFor(option: UpgradeOption) {
  if (option.icon === "speed") return <Gauge size={22} />;
  if (option.icon === "health") return <Heart size={22} />;
  if (option.icon === "shield") return <Shield size={22} />;
  if (option.icon === "cooldown") return <Zap size={22} />;
  if (option.icon === "heal") return <Sparkles size={22} />;
  return <Swords size={22} />;
}

export function UpgradeModal({ network }: { network: NetworkClient }) {
  const choices = network.localPlayer?.upgradeChoices ?? [];
  const nextWaveIn = network.snapshot?.wave.nextWaveIn ?? 0;

  if (choices.length === 0) {
    return (
      <div className="overlay-panel upgrade-modal">
        <p className="eyebrow">Upgrade selected</p>
        <h2>Waiting for the party</h2>
        <p>Next wave begins in {nextWaveIn}s.</p>
      </div>
    );
  }

  return (
    <div className="overlay-panel upgrade-modal">
      <p className="eyebrow">Wave cleared</p>
      <h2>Choose one upgrade</h2>
      <div className="upgrade-grid">
        {choices.map((choice) => (
          <button key={choice.id} className="upgrade-card" onClick={() => network.selectUpgrade(choice.id)}>
            <span>{iconFor(choice)}</span>
            <strong>{choice.title}</strong>
            <small>{choice.description}</small>
          </button>
        ))}
      </div>
      <p className="modal-timer">Next wave in {nextWaveIn}s</p>
    </div>
  );
}
