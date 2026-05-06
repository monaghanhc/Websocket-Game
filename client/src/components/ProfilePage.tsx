import { useEffect, useState } from "react";
import type { PlayerClass } from "@dungeon-party/shared";
import { ArrowLeft, Award, Backpack, BarChart3, Crown, Swords, Trophy, UserRound } from "lucide-react";
import type { NetworkClient } from "../network/NetworkClient";

type Tab = "stats" | "classes" | "inventory" | "achievements" | "matches" | "leaderboards";

export function ProfilePage({ network, onBack }: { network: NetworkClient; onBack: () => void }) {
  const profile = network.profile!;
  const [tab, setTab] = useState<Tab>("stats");

  useEffect(() => {
    if (tab === "leaderboards") void network.loadLeaderboards();
  }, [network, tab]);

  return (
    <section className="profile-screen">
      <div className="profile-shell">
        <div className="profile-header">
          <button className="icon-button" onClick={onBack} title="Back">
            <ArrowLeft size={18} />
          </button>
          <div>
            <p className="eyebrow">Player profile</p>
            <h1>{profile.displayName}</h1>
            <span>{profile.selectedTitleName ?? "No title selected"}</span>
          </div>
          <div className="profile-level">
            <strong>{profile.profileLevel}</strong>
            Level
          </div>
        </div>

        <div className="profile-tabs">
          <TabButton id="stats" tab={tab} setTab={setTab} icon={<UserRound size={17} />} label="Stats" />
          <TabButton id="classes" tab={tab} setTab={setTab} icon={<Swords size={17} />} label="Classes" />
          <TabButton id="inventory" tab={tab} setTab={setTab} icon={<Backpack size={17} />} label="Inventory" />
          <TabButton id="achievements" tab={tab} setTab={setTab} icon={<Award size={17} />} label="Achievements" />
          <TabButton id="matches" tab={tab} setTab={setTab} icon={<BarChart3 size={17} />} label="Matches" />
          <TabButton id="leaderboards" tab={tab} setTab={setTab} icon={<Trophy size={17} />} label="Leaders" />
        </div>

        {tab === "stats" && (
          <div className="profile-grid">
            <Stat label="Total XP" value={profile.totalXp} />
            <Stat label="Total Gold" value={profile.totalGold} />
            <Stat label="Best Score" value={profile.bestScore} />
            <Stat label="Highest Wave" value={profile.highestWave} />
            <Stat label="Games Played" value={profile.gamesPlayed} />
            <Stat label="Enemies Defeated" value={profile.enemiesDefeated} />
            <Stat label="Bosses Defeated" value={profile.bossesDefeated} />
            <Stat label="Playtime" value={`${Math.round(profile.totalPlaytimeSeconds / 60)}m`} />
            <CosmeticsPanel network={network} />
          </div>
        )}

        {tab === "classes" && (
          <div className="profile-list">
            {profile.classProgress.map((entry) => (
              <div key={entry.classType} className="profile-row">
                <span className={`class-dot class-${entry.classType}`} />
                <div>
                  <strong>{className(entry.classType)}</strong>
                  <span>Level {entry.level}</span>
                </div>
                <small>{entry.xp} XP</small>
              </div>
            ))}
          </div>
        )}

        {tab === "inventory" && (
          <div className="profile-list">
            {profile.inventory.length === 0 ? (
              <p className="empty-copy">No items found yet. Bosses have the best drop chances.</p>
            ) : (
              profile.inventory.map((item) => (
                <div key={item.id} className={`profile-row rarity-${item.rarity.toLowerCase()}`}>
                  <Backpack size={18} />
                  <div>
                    <strong>{item.name}</strong>
                    <span>
                      {item.rarity} {item.slot} · {formatStats(item.stats)}
                    </span>
                  </div>
                  <small>{item.equipped ? "Equipped" : "Stored"}</small>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "achievements" && (
          <div className="profile-list two-column">
            {profile.achievements.map((achievement) => (
              <div key={achievement.id} className={`achievement-card ${achievement.unlocked ? "unlocked" : ""}`}>
                <strong>{achievement.name}</strong>
                <span>{achievement.description}</span>
                <small>
                  {achievement.progress}/{achievement.target} · +{achievement.rewardGold}g +{achievement.rewardXp}xp
                </small>
              </div>
            ))}
          </div>
        )}

        {tab === "matches" && (
          <div className="profile-list">
            {profile.recentMatches.length === 0 ? (
              <p className="empty-copy">No completed logged-in matches yet.</p>
            ) : (
              profile.recentMatches.map((match) => (
                <div key={match.id} className="profile-row">
                  <Crown size={18} />
                  <div>
                    <strong>
                      Wave {match.waveReached} · {match.score} score
                    </strong>
                    <span>
                      {className(match.classType)} · +{match.xpEarned}xp · +{match.goldEarned}g
                    </span>
                  </div>
                  <small>{new Date(match.endedAt).toLocaleDateString()}</small>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "leaderboards" && <Leaderboards network={network} />}
      </div>
    </section>
  );
}

function TabButton({
  id,
  tab,
  setTab,
  icon,
  label
}: {
  id: Tab;
  tab: Tab;
  setTab: (tab: Tab) => void;
  icon: JSX.Element;
  label: string;
}) {
  return (
    <button className={tab === id ? "selected" : ""} onClick={() => setTab(id)}>
      {icon}
      {label}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="profile-stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function CosmeticsPanel({ network }: { network: NetworkClient }) {
  const profile = network.profile!;
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [preferredClass, setPreferredClass] = useState<PlayerClass>(profile.preferredClass);
  const [selectedSkinId, setSelectedSkinId] = useState(profile.selectedSkinId ?? "");
  const [selectedTitleId, setSelectedTitleId] = useState(profile.selectedTitleId ?? "");

  return (
    <div className="cosmetics-panel">
      <h2>Profile Setup</h2>
      <label>
        Display name
        <input value={displayName} maxLength={18} onChange={(event) => setDisplayName(event.target.value)} />
      </label>
      <label>
        Preferred class
        <select value={preferredClass} onChange={(event) => setPreferredClass(event.target.value as PlayerClass)}>
          <option value="knight">Knight</option>
          <option value="archer">Archer</option>
          <option value="mage">Mage</option>
          <option value="healer">Healer</option>
        </select>
      </label>
      <label>
        Skin
        <select value={selectedSkinId} onChange={(event) => setSelectedSkinId(event.target.value)}>
          {profile.unlockedSkins.map((skin) => (
            <option key={skin.id} value={skin.id}>
              {skin.name} ({className(skin.classType)})
            </option>
          ))}
        </select>
      </label>
      <label>
        Title
        <select value={selectedTitleId} onChange={(event) => setSelectedTitleId(event.target.value)}>
          {profile.unlockedTitles.map((title) => (
            <option key={title.id} value={title.id}>
              {title.name}
            </option>
          ))}
        </select>
      </label>
      <button
        className="primary-button"
        onClick={() => network.updatePreferences({ displayName, preferredClass, selectedSkinId, selectedTitleId })}
      >
        Save Profile
      </button>
    </div>
  );
}

function Leaderboards({ network }: { network: NetworkClient }) {
  const boards = network.leaderboards;
  if (!boards) return <p className="empty-copy">Loading leaderboards...</p>;

  return (
    <div className="leaderboard-grid">
      <Leaderboard title="Best Score" entries={boards.bestScore} />
      <Leaderboard title="Highest Wave" entries={boards.highestWave} />
      <Leaderboard title="Boss Kills" entries={boards.bossKills} />
    </div>
  );
}

function Leaderboard({
  title,
  entries
}: {
  title: string;
  entries: { rank: number; displayName: string; title?: string; value: number; secondaryValue?: number }[];
}) {
  return (
    <div className="leaderboard-card">
      <h2>{title}</h2>
      {entries.length === 0 ? (
        <p className="empty-copy">No scores yet.</p>
      ) : (
        entries.map((entry) => (
          <div key={`${title}-${entry.rank}-${entry.displayName}`} className="leaderboard-row">
            <strong>#{entry.rank}</strong>
            <span>
              {entry.displayName}
              {entry.title ? ` · ${entry.title}` : ""}
            </span>
            <b>{entry.value}</b>
          </div>
        ))
      )}
    </div>
  );
}

function className(classType: PlayerClass): string {
  return classType[0].toUpperCase() + classType.slice(1);
}

function formatStats(stats: Record<string, number>): string {
  return Object.entries(stats)
    .map(([key, value]) => `${key} +${value}`)
    .join(", ");
}
