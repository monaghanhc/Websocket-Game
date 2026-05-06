import { Check, Copy, LogOut, Users } from "lucide-react";
import type { NetworkClient } from "../network/NetworkClient";

export function RoomLobby({ network }: { network: NetworkClient }) {
  const room = network.roomState!;
  const local = room.players.find((player) => player.id === network.playerId);

  return (
    <section className="lobby-screen">
      <div className="lobby-header">
        <div>
          <p className="eyebrow">Room code</p>
          <h1>{room.roomCode}</h1>
        </div>
        <button className="icon-button" onClick={() => navigator.clipboard?.writeText(room.roomCode)} title="Copy room code">
          <Copy size={18} />
        </button>
      </div>

      <div className="lobby-body">
        <div className="party-list">
          <div className="section-title">
            <Users size={18} />
            Party {room.players.length}/{room.maxPlayers}
          </div>
          {room.players.map((player) => (
            <div key={player.id} className={`party-row ${player.connected ? "" : "disconnected"}`}>
              <span className={`class-dot class-${player.classType}`} />
              <div>
                <strong>{player.name}</strong>
                <span>
                  {player.classType}
                  {player.profileLevel ? ` · profile ${player.profileLevel}` : ""}
                  {player.classLevel ? ` · class ${player.classLevel}` : ""}
                  {player.title ? ` · ${player.title}` : ""}
                </span>
              </div>
              <small>{player.connected ? (player.ready ? "Ready" : "Not ready") : "Reconnecting"}</small>
            </div>
          ))}
        </div>

        <div className="lobby-controls">
          <p>
            Supports 2-6 players. A single player can ready up for local testing, and additional players can join before the run starts.
          </p>
          <button className="primary-button" onClick={() => network.setReady(!local?.ready)}>
            <Check size={18} />
            {local?.ready ? "Unready" : "Ready"}
          </button>
          <button onClick={() => network.leaveRoom()}>
            <LogOut size={18} />
            Leave Room
          </button>
        </div>
      </div>
    </section>
  );
}
