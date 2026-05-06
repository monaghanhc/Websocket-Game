import { useEffect, useState } from "react";
import type { PlayerClass } from "@dungeon-party/shared";
import { DoorOpen, LogOut, Plus, Unplug, UserRound } from "lucide-react";
import { ClassSelect } from "./ClassSelect";
import type { NetworkClient } from "../network/NetworkClient";

const NAME_KEY = "dpa-player-name";
const CLASS_KEY = "dpa-player-class";

export function MainMenu({ network, onProfile }: { network: NetworkClient; onProfile: () => void }) {
  const [playerName, setPlayerName] = useState(network.profile?.displayName ?? localStorage.getItem(NAME_KEY) ?? "Hero");
  const [classType, setClassType] = useState<PlayerClass>(
    network.profile?.preferredClass ?? ((localStorage.getItem(CLASS_KEY) as PlayerClass) || "knight")
  );
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    localStorage.setItem(NAME_KEY, playerName);
  }, [playerName]);

  useEffect(() => {
    if (!network.profile) return;
    setPlayerName(network.profile.displayName);
    setClassType(network.profile.preferredClass);
  }, [network.profile]);

  useEffect(() => {
    localStorage.setItem(CLASS_KEY, classType);
  }, [classType]);

  async function createRoom() {
    setBusy(true);
    await network.createRoom(playerName, classType);
    setBusy(false);
  }

  async function joinRoom() {
    setBusy(true);
    await network.joinRoom(roomCode, playerName, classType);
    setBusy(false);
  }

  return (
    <section className="menu-screen">
      <div className="menu-panel">
        <div className="brand-row">
          <div>
            <p className="eyebrow">Real-time co-op arena</p>
            <h1>Dungeon Party Arena</h1>
          </div>
          <span className={`connection-pill ${network.connectionStatus}`}>
            <Unplug size={16} />
            {network.connectionStatus}
          </span>
        </div>
        <div className="profile-strip">
          {network.profile ? (
            <>
              <div>
                <strong>{network.profile.displayName}</strong>
                <span>
                  Level {network.profile.profileLevel}
                  {network.profile.selectedTitleName ? ` · ${network.profile.selectedTitleName}` : ""}
                </span>
              </div>
              <button onClick={onProfile}>
                <UserRound size={18} />
                Profile
              </button>
              <button onClick={() => network.logout()}>
                <LogOut size={18} />
                Logout
              </button>
            </>
          ) : (
            <span>Guest progress is local only. Login to save XP, gold, loot, and leaderboards.</span>
          )}
        </div>

        <div className="menu-form">
          <label>
            Player name
            <input value={playerName} maxLength={18} onChange={(event) => setPlayerName(event.target.value)} />
          </label>
          <ClassSelect selected={classType} onSelect={setClassType} />
          {network.lastError && <p className="form-error">{network.lastError}</p>}
          <div className="menu-actions">
            <button className="primary-button" disabled={busy || !playerName.trim()} onClick={createRoom}>
              <Plus size={18} />
              Create Room
            </button>
            <div className="join-row">
              <input
                value={roomCode}
                maxLength={5}
                placeholder="CODE"
                onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
              />
              <button disabled={busy || roomCode.trim().length < 5 || !playerName.trim()} onClick={joinRoom}>
                <DoorOpen size={18} />
                Join
              </button>
            </div>
          </div>
        </div>
      </div>
      <aside className="menu-side">
        <div className="stone-window">
          <span className="torch torch-left" />
          <span className="torch torch-right" />
          <div className="gate-bars" />
        </div>
      </aside>
    </section>
  );
}
