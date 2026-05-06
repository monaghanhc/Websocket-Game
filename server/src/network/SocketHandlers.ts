import { PLAYER_CLASSES, type JoinRoomPayload, type PlayerClass, type PlayerInput } from "@dungeon-party/shared";
import type { Server, Socket } from "socket.io";
import type { RoomManager } from "../rooms/RoomManager.js";
import { sanitizeText } from "../game/utils.js";
import { verifyAuthToken } from "../auth/jwt.js";
import { serializeProfile } from "../profiles/profileService.js";
import type { PlayerProfileMeta } from "../game/GameRoom.js";

const CLASS_SET = new Set<string>(PLAYER_CLASSES);

export function registerSocketHandlers(io: Server, roomManager: RoomManager): void {
  io.on("connection", (socket) => {
    socket.emit("serverMessage", "Connected to Dungeon Party Arena.");

    socket.on("createRoom", async (payload: unknown, ack?: (result: unknown) => void) => {
      const parsed = parseJoinPayload(payload, false);
      if (!parsed.ok) return ack?.({ ok: false, message: parsed.message });
      const resolvedPayload = await resolveAuthProfile(parsed.payload);
      const room = roomManager.createRoom();
      const result = roomManager.connect(socket.id, room, resolvedPayload);
      if (!result.ok) return ack?.({ ok: false, message: result.message });
      if (resolvedPayload.userId) socket.data.userId = resolvedPayload.userId;
      socket.join(room.code);
      ack?.({
        ok: true,
        roomCode: room.code,
        playerId: result.player.id,
        playerToken: result.player.token,
        room: room.lobbyState(),
        snapshot: room.snapshot()
      });
      room.emitRoomState();
    });

    socket.on("joinRoom", async (payload: unknown, ack?: (result: unknown) => void) => {
      const parsed = parseJoinPayload(payload, true);
      if (!parsed.ok) return ack?.({ ok: false, message: parsed.message });
      const resolvedPayload = await resolveAuthProfile(parsed.payload);
      const room = roomManager.getRoom(parsed.payload.roomCode!);
      if (!room) return ack?.({ ok: false, message: "Room not found." });
      const result = roomManager.connect(socket.id, room, resolvedPayload);
      if (!result.ok) return ack?.({ ok: false, message: result.message });
      if (resolvedPayload.userId) socket.data.userId = resolvedPayload.userId;
      socket.join(room.code);
      ack?.({
        ok: true,
        roomCode: room.code,
        playerId: result.player.id,
        playerToken: result.player.token,
        room: room.lobbyState(),
        snapshot: room.snapshot()
      });
      room.emitRoomState();
    });

    socket.on("playerInput", (input: unknown) => {
      const registration = roomManager.getBySocket(socket.id);
      if (!registration) return;
      const parsed = parseInput(input);
      if (!parsed) return;

      // Authoritative networking model: clients may only submit input intent.
      // Position, cooldowns, damage, rewards, AI, and wave state are simulated in GameRoom.
      const lastInputAt = Number(socket.data.lastInputAt ?? 0);
      const now = Date.now();
      if (now - lastInputAt < 8) return;
      socket.data.lastInputAt = now;

      registration.room.handleInput(registration.playerId, parsed);
    });

    socket.on("setReady", (ready: unknown) => {
      const registration = roomManager.getBySocket(socket.id);
      if (!registration) return;
      registration.room.setReady(registration.playerId, Boolean(ready));
    });

    socket.on("selectUpgrade", (upgradeId: unknown) => {
      const registration = roomManager.getBySocket(socket.id);
      if (!registration || typeof upgradeId !== "string") return;
      registration.room.selectUpgrade(registration.playerId, upgradeId);
    });

    socket.on("chatMessage", (message: unknown) => {
      const registration = roomManager.getBySocket(socket.id);
      if (!registration) return;
      registration.room.postChat(registration.playerId, message);
    });

    socket.on("requestRematch", () => {
      const registration = roomManager.getBySocket(socket.id);
      registration?.room.requestRematch();
    });

    socket.on("leaveRoom", () => {
      leaveCurrentRoom(socket, roomManager);
    });

    socket.on("pingCheck", (sentAt: unknown) => {
      socket.emit("pongCheck", typeof sentAt === "number" ? sentAt : Date.now());
    });

    socket.on("disconnect", () => {
      roomManager.disconnect(socket.id);
    });
  });
}

function leaveCurrentRoom(socket: Socket, roomManager: RoomManager): void {
  const registration = roomManager.getBySocket(socket.id);
  if (registration) socket.leave(registration.room.code);
  roomManager.leave(socket.id);
}

function parseJoinPayload(
  payload: unknown,
  requiresRoomCode: boolean
): { ok: true; payload: JoinRoomPayload } | { ok: false; message: string } {
  if (!payload || typeof payload !== "object") return { ok: false, message: "Invalid join payload." };
  const raw = payload as Record<string, unknown>;
  const playerName = sanitizeText(raw.playerName, 18);
  const roomCode = typeof raw.roomCode === "string" ? raw.roomCode.trim().toUpperCase() : undefined;
  const classType = raw.classType;
  const playerToken = typeof raw.playerToken === "string" && raw.playerToken.length <= 64 ? raw.playerToken : undefined;
  const authToken = typeof raw.authToken === "string" && raw.authToken.length <= 4096 ? raw.authToken : undefined;

  if (!playerName) return { ok: false, message: "Enter a player name." };
  if (!CLASS_SET.has(String(classType))) return { ok: false, message: "Select a valid class." };
  if (requiresRoomCode && (!roomCode || !/^[A-Z0-9]{5}$/.test(roomCode))) {
    return { ok: false, message: "Enter a valid room code." };
  }

  return {
    ok: true,
    payload: {
      playerName,
      roomCode,
      classType: classType as PlayerClass,
      playerToken,
      authToken
    }
  };
}

async function resolveAuthProfile(payload: JoinRoomPayload): Promise<JoinRoomPayload & PlayerProfileMeta> {
  const token = verifyAuthToken(payload.authToken);
  if (!token) return payload;
  try {
    const profile = await serializeProfile(token.userId);
    return {
      ...payload,
      playerName: profile.displayName,
      classType: payload.classType,
      userId: profile.userId,
      profileLevel: profile.profileLevel,
      classLevel: profile.classProgress.find((entry) => entry.classType === payload.classType)?.level ?? 1,
      title: profile.selectedTitleName,
      skinId: profile.selectedSkinId,
      skinPalette: profile.selectedSkinPalette
    };
  } catch {
    return payload;
  }
}

function parseInput(input: unknown): PlayerInput | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const abilities = raw.abilities && typeof raw.abilities === "object" ? (raw.abilities as Record<string, unknown>) : {};
  const aimRaw = raw.aim && typeof raw.aim === "object" ? (raw.aim as Record<string, unknown>) : {};
  const aimX = finiteNumber(aimRaw.x, 1);
  const aimY = finiteNumber(aimRaw.y, 0);

  return {
    seq: Math.max(0, Math.floor(finiteNumber(raw.seq, 0))),
    up: Boolean(raw.up),
    down: Boolean(raw.down),
    left: Boolean(raw.left),
    right: Boolean(raw.right),
    aim: { x: aimX, y: aimY },
    attack: Boolean(raw.attack),
    abilities: {
      q: Boolean(abilities.q),
      e: Boolean(abilities.e),
      r: Boolean(abilities.r)
    },
    sentAt: typeof raw.sentAt === "number" && Number.isFinite(raw.sentAt) ? raw.sentAt : undefined
  };
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
