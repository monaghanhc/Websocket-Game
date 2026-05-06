import { useState } from "react";
import type { PlayerClass } from "@dungeon-party/shared";
import { LogIn, UserPlus, UserRound } from "lucide-react";
import { ClassSelect } from "./ClassSelect";
import type { NetworkClient } from "../network/NetworkClient";

export function AuthScreen({ network }: { network: NetworkClient }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("demo");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("Password123!");
  const [preferredClass, setPreferredClass] = useState<PlayerClass>("knight");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    if (mode === "login") {
      await network.login(identifier, password);
    } else {
      await network.register({ username, email, password, displayName, preferredClass });
    }
    setBusy(false);
  }

  return (
    <section className="auth-screen">
      <div className="menu-panel auth-panel">
        <div className="brand-row">
          <div>
            <p className="eyebrow">Persistent dungeon profile</p>
            <h1>Dungeon Party Arena</h1>
          </div>
          <span className={`connection-pill ${network.connectionStatus}`}>{network.connectionStatus}</span>
        </div>

        <div className="auth-tabs">
          <button className={mode === "login" ? "selected" : ""} onClick={() => setMode("login")}>
            <LogIn size={18} />
            Login
          </button>
          <button className={mode === "register" ? "selected" : ""} onClick={() => setMode("register")}>
            <UserPlus size={18} />
            Register
          </button>
        </div>

        <div className="menu-form">
          {mode === "login" ? (
            <>
              <label>
                Username or email
                <input value={identifier} onChange={(event) => setIdentifier(event.target.value)} />
              </label>
              <label>
                Password
                <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
            </>
          ) : (
            <>
              <label>
                Username
                <input value={username} maxLength={18} onChange={(event) => setUsername(event.target.value)} />
              </label>
              <label>
                Email
                <input value={email} type="email" onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label>
                Display name
                <input value={displayName} maxLength={18} onChange={(event) => setDisplayName(event.target.value)} />
              </label>
              <label>
                Password
                <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
              <ClassSelect selected={preferredClass} onSelect={setPreferredClass} />
            </>
          )}

          {network.lastError && <p className="form-error">{network.lastError}</p>}
          <div className="menu-actions">
            <button className="primary-button" disabled={busy} onClick={submit}>
              {mode === "login" ? <LogIn size={18} /> : <UserPlus size={18} />}
              {mode === "login" ? "Login" : "Create Account"}
            </button>
            <button disabled={busy} onClick={() => network.continueAsGuest()}>
              <UserRound size={18} />
              Continue as Guest
            </button>
          </div>
          <p className="auth-hint">Seed login: demo / Password123!</p>
        </div>
      </div>
    </section>
  );
}
