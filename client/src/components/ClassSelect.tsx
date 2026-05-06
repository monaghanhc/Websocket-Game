import type { PlayerClass } from "@dungeon-party/shared";
import { HeartPulse, Shield, Sparkles, Target } from "lucide-react";

const CLASS_DETAILS: Record<
  PlayerClass,
  {
    title: string;
    role: string;
    abilities: string;
    icon: JSX.Element;
  }
> = {
  knight: {
    title: "Knight",
    role: "Frontline control",
    abilities: "Melee, block, taunt",
    icon: <Shield size={22} />
  },
  archer: {
    title: "Archer",
    role: "Mobile ranged DPS",
    abilities: "Arrows, dash, trap",
    icon: <Target size={22} />
  },
  mage: {
    title: "Mage",
    role: "Area burst damage",
    abilities: "Fireball, ice, storm",
    icon: <Sparkles size={22} />
  },
  healer: {
    title: "Healer",
    role: "Support and recovery",
    abilities: "Heal, shield, revive",
    icon: <HeartPulse size={22} />
  }
};

const order: PlayerClass[] = ["knight", "archer", "mage", "healer"];

export function ClassSelect({
  selected,
  onSelect
}: {
  selected: PlayerClass;
  onSelect: (classType: PlayerClass) => void;
}) {
  return (
    <div className="class-grid" role="radiogroup" aria-label="Class selection">
      {order.map((classType) => {
        const details = CLASS_DETAILS[classType];
        return (
          <button
            key={classType}
            className={`class-option class-${classType}${selected === classType ? " selected" : ""}`}
            onClick={() => onSelect(classType)}
            role="radio"
            aria-checked={selected === classType}
          >
            <span className="class-icon">{details.icon}</span>
            <span className="class-copy">
              <strong>{details.title}</strong>
              <span>{details.role}</span>
              <small>{details.abilities}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}
