import { useEffect, useMemo, useState } from "react";
import { GameCanvas } from "./components/GameCanvas";
import { GameOverScreen } from "./components/GameOverScreen";
import { HUD } from "./components/HUD";
import { MainMenu } from "./components/MainMenu";
import { MobileControls } from "./components/MobileControls";
import { RoomLobby } from "./components/RoomLobby";
import { UpgradeModal } from "./components/UpgradeModal";
import { ChatBox } from "./components/ChatBox";
import { AuthScreen } from "./components/AuthScreen";
import { ProfilePage } from "./components/ProfilePage";
import { NetworkClient } from "./network/NetworkClient";

export function App() {
  const network = useMemo(() => new NetworkClient(), []);
  const [, setVersion] = useState(0);
  const [screen, setScreen] = useState<"menu" | "profile">("menu");

  useEffect(() => {
    const unsubscribe = network.subscribe(() => setVersion((version) => version + 1));
    return () => {
      unsubscribe();
      network.dispose();
    };
  }, [network]);

  const phase = network.snapshot?.phase ?? network.roomState?.phase ?? "lobby";
  const inRoom = Boolean(network.roomState);

  if (network.authStatus === "checking") {
    return (
      <main className="app-shell">
        <section className="auth-screen">
          <div className="menu-panel">
            <p className="eyebrow">Loading</p>
            <h1>Dungeon Party Arena</h1>
          </div>
        </section>
      </main>
    );
  }

  if (network.authStatus === "anonymous") {
    return (
      <main className="app-shell">
        <AuthScreen network={network} />
      </main>
    );
  }

  return (
    <main className="app-shell">
      {!inRoom ? (
        screen === "profile" && network.profile ? (
          <ProfilePage network={network} onBack={() => setScreen("menu")} />
        ) : (
          <MainMenu network={network} onProfile={() => setScreen("profile")} />
        )
      ) : phase === "lobby" ? (
        <RoomLobby network={network} />
      ) : (
        <section className="game-screen">
          <GameCanvas network={network} />
          <HUD network={network} />
          <ChatBox network={network} />
          <MobileControls />
          {phase === "upgrading" && <UpgradeModal network={network} />}
          {phase === "gameover" && <GameOverScreen network={network} />}
        </section>
      )}
    </main>
  );
}
