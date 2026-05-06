import type {
  ChatMessage,
  GameSnapshot,
  AuthResponse,
  LeaderboardResponse,
  JoinRoomResult,
  LobbyState,
  MatchResultSummary,
  PlayerClass,
  PlayerInput,
  ProfileSummary
} from "@dungeon-party/shared";
import { io, type Socket } from "socket.io-client";

type Listener = () => void;

const TOKEN_KEY = "dpa-player-token";
const AUTH_TOKEN_KEY = "dpa-auth-token";
const BEST_KEY = "dpa-best-score";

export class NetworkClient {
  readonly socket: Socket;
  readonly baseUrl: string;
  roomState?: LobbyState;
  snapshot?: GameSnapshot;
  playerId?: string;
  playerToken?: string;
  authToken?: string;
  profile?: ProfileSummary;
  authStatus: "checking" | "authenticated" | "guest" | "anonymous" = "checking";
  connectionStatus = "connecting";
  ping = 0;
  lastError = "";
  chatMessages: ChatMessage[] = [];
  matchResults: MatchResultSummary[] = [];
  leaderboards?: LeaderboardResponse;
  localBestScore = Number(localStorage.getItem(BEST_KEY) ?? "0");
  private readonly listeners = new Set<Listener>();
  private pingTimer?: number;

  constructor() {
    this.baseUrl =
      import.meta.env.VITE_SERVER_URL ||
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
        ? `${window.location.protocol}//${window.location.hostname}:3001`
        : window.location.origin);
    const serverUrl = this.baseUrl;
    this.playerToken = localStorage.getItem(TOKEN_KEY) ?? undefined;
    this.authToken = localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined;
    this.socket = io(serverUrl, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity
    });

    this.socket.on("connect", () => {
      this.connectionStatus = "connected";
      this.emitChange();
    });
    this.socket.on("disconnect", () => {
      this.connectionStatus = "disconnected";
      this.emitChange();
    });
    this.socket.on("connect_error", () => {
      this.connectionStatus = "retrying";
      this.emitChange();
    });
    this.socket.on("roomState", (state: LobbyState) => {
      this.roomState = state;
      this.emitChange();
    });
    this.socket.on("snapshot", (snapshot: GameSnapshot) => {
      this.snapshot = snapshot;
      const partyScore = snapshot.players.reduce((sum, player) => sum + player.score, 0);
      if (partyScore > this.localBestScore) {
        this.localBestScore = partyScore;
        localStorage.setItem(BEST_KEY, String(partyScore));
      }
      this.emitChange();
    });
    this.socket.on("chatMessage", (message: ChatMessage) => {
      this.chatMessages = [...this.chatMessages.slice(-49), message];
      this.emitChange();
    });
    this.socket.on("matchResults", (results: MatchResultSummary[]) => {
      this.matchResults = results;
      void this.loadProfile();
      this.emitChange();
    });
    this.socket.on("pongCheck", (sentAt: number) => {
      this.ping = Math.max(0, Math.round(performance.now() - sentAt));
      this.emitChange();
    });

    this.pingTimer = window.setInterval(() => {
      if (this.socket.connected) this.socket.emit("pingCheck", performance.now());
    }, 2000);

    void this.restoreSession();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispose(): void {
    if (this.pingTimer) window.clearInterval(this.pingTimer);
    this.socket.disconnect();
  }

  get localPlayer() {
    return this.snapshot?.players.find((player) => player.id === this.playerId);
  }

  async createRoom(playerName: string, classType: PlayerClass): Promise<boolean> {
    return this.joinOrCreate("createRoom", playerName, classType);
  }

  async joinRoom(roomCode: string, playerName: string, classType: PlayerClass): Promise<boolean> {
    return this.joinOrCreate("joinRoom", playerName, classType, roomCode);
  }

  setReady(ready: boolean): void {
    this.socket.emit("setReady", ready);
  }

  sendInput(input: PlayerInput): void {
    if (this.socket.connected) this.socket.emit("playerInput", input);
  }

  selectUpgrade(upgradeId: string): void {
    this.socket.emit("selectUpgrade", upgradeId);
  }

  sendChat(message: string): void {
    this.socket.emit("chatMessage", message);
  }

  requestRematch(): void {
    this.matchResults = [];
    this.socket.emit("requestRematch");
  }

  leaveRoom(): void {
    this.socket.emit("leaveRoom");
    this.roomState = undefined;
    this.snapshot = undefined;
    this.chatMessages = [];
    this.matchResults = [];
    this.emitChange();
  }

  continueAsGuest(): void {
    this.authStatus = "guest";
    this.emitChange();
  }

  async register(payload: {
    username: string;
    email: string;
    password: string;
    displayName?: string;
    preferredClass?: PlayerClass;
  }): Promise<boolean> {
    return this.authRequest("/api/auth/register", payload);
  }

  async login(identifier: string, password: string): Promise<boolean> {
    return this.authRequest("/api/auth/login", { identifier, password });
  }

  logout(): void {
    this.authToken = undefined;
    this.profile = undefined;
    this.authStatus = "anonymous";
    localStorage.removeItem(AUTH_TOKEN_KEY);
    this.emitChange();
  }

  async loadProfile(): Promise<void> {
    if (!this.authToken) return;
    const result = await this.fetchJson<AuthResponse>("/api/auth/me");
    if (result.ok && result.profile) {
      this.profile = result.profile;
      this.authStatus = "authenticated";
      this.emitChange();
    }
  }

  async updatePreferences(payload: {
    displayName?: string;
    preferredClass?: PlayerClass;
    selectedSkinId?: string;
    selectedTitleId?: string;
  }): Promise<boolean> {
    const result = await this.fetchJson<AuthResponse>("/api/profile/preferences", {
      method: "PUT",
      body: JSON.stringify(payload)
    });
    if (result.ok && result.profile) {
      this.profile = result.profile;
      this.emitChange();
      return true;
    }
    this.lastError = result.message ?? "Unable to update profile.";
    this.emitChange();
    return false;
  }

  async loadLeaderboards(): Promise<void> {
    this.leaderboards = await this.fetchJson<LeaderboardResponse>("/api/leaderboards");
    this.emitChange();
  }

  private async joinOrCreate(
    event: "createRoom" | "joinRoom",
    playerName: string,
    classType: PlayerClass,
    roomCode?: string
  ): Promise<boolean> {
    this.lastError = "";
    const payload = {
      playerName,
      classType,
      roomCode,
      playerToken: this.playerToken,
      authToken: this.authToken
    };

    const result = await new Promise<JoinRoomResult>((resolve) => {
      this.socket.emit(event, payload, (response: JoinRoomResult) => resolve(response));
    });

    if (!result.ok) {
      this.lastError = result.message ?? "Unable to join room.";
      this.emitChange();
      return false;
    }

    this.roomState = result.room;
    this.snapshot = result.snapshot;
    this.playerId = result.playerId;
    this.playerToken = result.playerToken;
    if (this.playerToken) localStorage.setItem(TOKEN_KEY, this.playerToken);
    this.emitChange();
    return true;
  }

  private async restoreSession(): Promise<void> {
    if (!this.authToken) {
      this.authStatus = "anonymous";
      this.emitChange();
      return;
    }

    const result = await this.fetchJson<AuthResponse>("/api/auth/me");
    if (result.ok && result.profile) {
      this.profile = result.profile;
      this.authStatus = "authenticated";
    } else {
      this.authToken = undefined;
      localStorage.removeItem(AUTH_TOKEN_KEY);
      this.authStatus = "anonymous";
    }
    this.emitChange();
  }

  private async authRequest(path: string, payload: unknown): Promise<boolean> {
    this.lastError = "";
    const result = await this.fetchJson<AuthResponse>(path, {
      method: "POST",
      body: JSON.stringify(payload)
    });

    if (!result.ok || !result.token || !result.profile) {
      this.lastError = result.message ?? "Authentication failed.";
      this.emitChange();
      return false;
    }

    this.authToken = result.token;
    this.profile = result.profile;
    this.authStatus = "authenticated";
    localStorage.setItem(AUTH_TOKEN_KEY, result.token);
    this.emitChange();
    return true;
  }

  private async fetchJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(this.authToken ? { Authorization: `Bearer ${this.authToken}` } : {}),
        ...(init.headers ?? {})
      }
    });
    return (await response.json()) as T;
  }

  private emitChange(): void {
    for (const listener of this.listeners) listener();
  }
}
