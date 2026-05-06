import type { JoinRoomPayload } from "@dungeon-party/shared";
import type { Server } from "socket.io";
import { GameRoom } from "../game/GameRoom.js";
import { randomRoomCode } from "../game/utils.js";

interface SocketRegistration {
  roomCode: string;
  playerId: string;
}

export class RoomManager {
  private readonly rooms = new Map<string, GameRoom>();
  private readonly sockets = new Map<string, SocketRegistration>();
  private readonly cleanupInterval: NodeJS.Timeout;

  constructor(private readonly io: Server) {
    this.cleanupInterval = setInterval(() => this.cleanupRooms(), 30_000);
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  createRoom(): GameRoom {
    let code = randomRoomCode();
    while (this.rooms.has(code)) code = randomRoomCode();
    const room = new GameRoom(code, this.io);
    this.rooms.set(code, room);
    return room;
  }

  getRoom(roomCode: string): GameRoom | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  connect(socketId: string, room: GameRoom, payload: JoinRoomPayload) {
    const result = room.connectPlayer(socketId, payload);
    if (result.ok) {
      this.sockets.set(socketId, { roomCode: room.code, playerId: result.player.id });
    }
    return result;
  }

  getBySocket(socketId: string): { room: GameRoom; playerId: string } | undefined {
    const registration = this.sockets.get(socketId);
    if (!registration) return undefined;
    const room = this.rooms.get(registration.roomCode);
    if (!room) return undefined;
    return { room, playerId: registration.playerId };
  }

  disconnect(socketId: string): void {
    const registration = this.sockets.get(socketId);
    if (!registration) return;
    const room = this.rooms.get(registration.roomCode);
    room?.handleDisconnect(socketId);
    this.sockets.delete(socketId);
  }

  leave(socketId: string): void {
    this.disconnect(socketId);
  }

  stop(): void {
    clearInterval(this.cleanupInterval);
    for (const room of this.rooms.values()) room.stop();
    this.rooms.clear();
    this.sockets.clear();
  }

  private cleanupRooms(): void {
    for (const [code, room] of this.rooms.entries()) {
      if (!room.isDisposable()) continue;
      room.stop();
      this.rooms.delete(code);
    }
  }
}
