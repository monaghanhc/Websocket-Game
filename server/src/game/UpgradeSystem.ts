import type { UpgradeOption } from "@dungeon-party/shared";
import type { Player } from "./Player.js";

const UPGRADES: UpgradeOption[] = [
  {
    id: "move-speed",
    title: "Swift Boots",
    description: "+10% move speed",
    icon: "speed"
  },
  {
    id: "attack-damage",
    title: "Sharpened Strikes",
    description: "+15% attack and ability damage",
    icon: "damage"
  },
  {
    id: "cooldown",
    title: "Quick Casting",
    description: "-10% ability cooldowns",
    icon: "cooldown"
  },
  {
    id: "max-health",
    title: "Iron Constitution",
    description: "+25 max health and heal 25",
    icon: "health"
  },
  {
    id: "pierce",
    title: "Piercing Shots",
    description: "Projectiles pierce one extra target",
    icon: "pierce"
  },
  {
    id: "healing-zone",
    title: "Sanctuary",
    description: "+30% healing zone radius",
    icon: "heal"
  },
  {
    id: "shield",
    title: "Warding Light",
    description: "+25% shield strength",
    icon: "shield"
  },
  {
    id: "dash-charge",
    title: "Nimble Footwork",
    description: "Gain one extra dash charge",
    icon: "dash"
  }
];

export class UpgradeSystem {
  rollOptions(player: Player): UpgradeOption[] {
    const allowed = UPGRADES.filter((upgrade) => {
      if (upgrade.id === "healing-zone") return player.classType === "healer";
      if (upgrade.id === "dash-charge") return player.classType === "archer" && player.bonusDashCharges < 2;
      if (upgrade.id === "shield") return player.classType === "healer" || player.classType === "knight";
      if (upgrade.id === "pierce") return player.classType !== "knight";
      return true;
    });
    return allowed.sort(() => Math.random() - 0.5).slice(0, 3);
  }

  applyUpgrade(player: Player, upgradeId: string): boolean {
    if (!player.upgradeChoices.some((choice) => choice.id === upgradeId)) return false;

    switch (upgradeId) {
      case "move-speed":
        player.moveSpeedBonus += 0.1;
        break;
      case "attack-damage":
        player.damageBonus += 0.15;
        break;
      case "cooldown":
        player.cooldownReduction += 0.1;
        break;
      case "max-health":
        player.maxHealthBonus += 25;
        player.hp = Math.min(player.maxHp, player.hp + 25);
        break;
      case "pierce":
        player.projectilePierce += 1;
        break;
      case "healing-zone":
        player.healingZoneBonus += 0.3;
        break;
      case "shield":
        player.shieldBonus += 0.25;
        break;
      case "dash-charge":
        player.bonusDashCharges += 1;
        player.dashCharges = Math.min(player.maxDashCharges, player.dashCharges + 1);
        break;
      default:
        return false;
    }

    player.upgradeChoices = [];
    return true;
  }
}
