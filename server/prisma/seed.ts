import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const classes = ["knight", "archer", "mage", "healer"] as const;

async function main() {
  await seedDefinitions();
  await seedUser("demo", "demo@example.com", "DemoHero", "knight");
  await seedUser("raider", "raider@example.com", "RaidRunner", "archer");
}

async function seedDefinitions() {
  const skins = [
    ["skin_knight_iron", "Iron Vanguard", "knight", "#8fb3ff", "starter", 0, null],
    ["skin_knight_crimson", "Crimson Bulwark", "knight", "#d85a5a", "level", 1200, 5],
    ["skin_archer_green", "Forest Ranger", "archer", "#7ee081", "starter", 0, null],
    ["skin_archer_moon", "Moonshot", "archer", "#9fe7ff", "boss", 1800, 8],
    ["skin_mage_arcane", "Arcane Scholar", "mage", "#b985ff", "starter", 0, null],
    ["skin_mage_inferno", "Inferno Adept", "mage", "#ff8f3d", "level", 2000, 10],
    ["skin_healer_sun", "Sun Acolyte", "healer", "#ffdf82", "starter", 0, null],
    ["skin_healer_verdant", "Verdant Saint", "healer", "#91f0b4", "achievement", 1600, 7]
  ] as const;

  for (const [id, name, classType, palette, unlockType, costGold, milestoneLevel] of skins) {
    await prisma.skinDefinition.upsert({
      where: { id },
      update: { name, classType, palette, unlockType, costGold, milestoneLevel },
      create: { id, name, classType, palette, unlockType, costGold, milestoneLevel }
    });
  }

  const titles = [
    ["title_brave", "The Brave", "ach_first_blood"],
    ["title_boss_breaker", "Boss Breaker", "ach_boss_breaker"],
    ["title_veteran", "Dungeon Veteran", "ach_survivor"],
    ["title_legend", "Dungeon Legend", "ach_legend"],
    ["title_guardian", "Guardian Angel", "ach_team_player"]
  ] as const;

  for (const [id, name, achievementId] of titles) {
    await prisma.titleDefinition.upsert({
      where: { id },
      update: { name, achievementId },
      create: { id, name, achievementId }
    });
  }

  const achievements = [
    ["ach_first_blood", "First Blood", "Defeat your first enemy.", "enemiesDefeated", 1, 50, 25, null, "title_brave"],
    ["ach_boss_breaker", "Boss Breaker", "Defeat your first boss.", "bossesDefeated", 1, 200, 100, null, "title_boss_breaker"],
    ["ach_survivor", "Survivor", "Reach wave 10.", "highestWave", 10, 400, 250, null, "title_veteran"],
    ["ach_legend", "Dungeon Legend", "Reach wave 25.", "highestWave", 25, 1500, 1200, "skin_mage_inferno", "title_legend"],
    ["ach_collector", "Collector", "Find 10 items.", "itemsCollected", 10, 300, 100, null, null],
    ["ach_class_specialist", "Class Specialist", "Reach level 10 with one class.", "classLevel", 10, 500, 500, null, null],
    ["ach_guild_founder", "Guild Founder", "Create a guild.", "guildFounded", 1, 250, 100, null, null],
    ["ach_team_player", "Team Player", "Revive a teammate.", "revives", 1, 250, 100, "skin_healer_verdant", "title_guardian"]
  ] as const;

  for (const [id, name, description, metric, target, rewardGold, rewardXp, rewardSkinId, rewardTitleId] of achievements) {
    await prisma.achievementDefinition.upsert({
      where: { id },
      update: { name, description, metric, target, rewardGold, rewardXp, rewardSkinId, rewardTitleId },
      create: { id, name, description, metric, target, rewardGold, rewardXp, rewardSkinId, rewardTitleId }
    });
  }

  const items = [
    ["item_rusty_sword", "Rusty Sword", "Common", "Weapon", { attackDamage: 2 }, "A battered blade that still has a good edge."],
    ["item_apprentice_wand", "Apprentice Wand", "Common", "Weapon", { abilityDamage: 4 }, "A simple focus for early spellwork."],
    ["item_ranger_gloves", "Ranger's Gloves", "Uncommon", "Trinket", { attackSpeedPct: 5 }, "Light gloves that make bow work cleaner."],
    ["item_guardian_plate", "Guardian Plate", "Rare", "Armor", { maxHealth: 15 }, "Heavy plates made for standing your ground."],
    ["item_blessed_charm", "Blessed Charm", "Rare", "Trinket", { healingPct: 8 }, "A warm charm carried by old field medics."],
    ["item_storm_pendant", "Storm Pendant", "Epic", "Trinket", { cooldownReductionPct: 5 }, "A charged pendant that hums before battle."],
    ["item_dragon_fang", "Dragon Fang", "Legendary", "Weapon", { bossDamagePct: 10 }, "A trophy from a monster that did not yield easily."]
  ] as const;

  for (const [id, name, rarity, slot, stats, description] of items) {
    await prisma.itemDefinition.upsert({
      where: { id },
      update: { name, rarity, slot, statsJson: JSON.stringify(stats), description },
      create: { id, name, rarity, slot, statsJson: JSON.stringify(stats), description }
    });
  }

  const upgrades = [
    ["up_knight_armor", "knight", "Fortified Armor", "+5 max health per rank.", 5, 120, "maxHealth", 5],
    ["up_knight_strike", "knight", "Heavy Strike", "+3% basic attack damage per rank.", 5, 140, "basicDamagePct", 3],
    ["up_knight_guard", "knight", "Guard Training", "-3% shield cooldown per rank.", 4, 160, "shieldCooldownPct", 3],
    ["up_knight_shout", "knight", "Battle Shout", "+6% taunt radius per rank.", 4, 150, "tauntRadiusPct", 6],
    ["up_archer_draw", "archer", "Quick Draw", "+3% attack speed per rank.", 5, 130, "attackSpeedPct", 3],
    ["up_archer_arrows", "archer", "Sharpened Arrows", "+3% damage per rank.", 5, 140, "damagePct", 3],
    ["up_archer_feet", "archer", "Nimble Feet", "+2% move speed per rank.", 5, 120, "moveSpeedPct", 2],
    ["up_archer_trap", "archer", "Trap Expert", "+5% trap radius per rank.", 4, 150, "trapRadiusPct", 5],
    ["up_mage_power", "mage", "Arcane Power", "+4% ability damage per rank.", 5, 150, "abilityDamagePct", 4],
    ["up_mage_frost", "mage", "Frost Mastery", "+5% slow duration per rank.", 4, 130, "slowDurationPct", 5],
    ["up_mage_flow", "mage", "Mana Flow", "-3% cooldowns per rank.", 5, 160, "cooldownReductionPct", 3],
    ["up_mage_inferno", "mage", "Inferno", "+5% fireball radius per rank.", 4, 170, "fireballRadiusPct", 5],
    ["up_healer_touch", "healer", "Divine Touch", "+4% healing per rank.", 5, 130, "healingPct", 4],
    ["up_healer_aura", "healer", "Protective Aura", "+4% shields per rank.", 5, 140, "shieldPct", 4],
    ["up_healer_medic", "healer", "Field Medic", "+5% revive strength per rank.", 4, 150, "revivePct", 5],
    ["up_healer_radiance", "healer", "Radiance", "+5% healing zone radius per rank.", 4, 150, "healingRadiusPct", 5]
  ] as const;

  for (const [id, classType, name, description, maxRank, baseCost, statKey, statPerRank] of upgrades) {
    await prisma.classUpgradeDefinition.upsert({
      where: { id },
      update: { classType, name, description, maxRank, baseCost, statKey, statPerRank },
      create: { id, classType, name, description, maxRank, baseCost, statKey, statPerRank }
    });
  }
}

async function seedUser(username: string, email: string, displayName: string, preferredClass: string) {
  const passwordHash = await bcrypt.hash("Password123!", 12);
  const user = await prisma.user.upsert({
    where: { username },
    update: {},
    create: {
      username,
      email,
      passwordHash,
      profile: {
        create: {
          displayName,
          preferredClass,
          selectedSkinId: `skin_${preferredClass}_${preferredClass === "knight" ? "iron" : preferredClass === "archer" ? "green" : preferredClass === "mage" ? "arcane" : "sun"}`,
          selectedTitleId: "title_brave"
        }
      }
    }
  });

  for (const classType of classes) {
    await prisma.classProgress.upsert({
      where: { userId_classType: { userId: user.id, classType } },
      update: {},
      create: { userId: user.id, classType }
    });
  }

  for (const classType of classes) {
    const skinId = `skin_${classType}_${classType === "knight" ? "iron" : classType === "archer" ? "green" : classType === "mage" ? "arcane" : "sun"}`;
    await prisma.userSkin.upsert({
      where: { userId_skinId: { userId: user.id, skinId } },
      update: {},
      create: { userId: user.id, skinId }
    });
  }

  await prisma.userTitle.upsert({
    where: { userId_titleId: { userId: user.id, titleId: "title_brave" } },
    update: {},
    create: { userId: user.id, titleId: "title_brave" }
  });
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
