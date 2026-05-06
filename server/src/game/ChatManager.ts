import type { ChatMessage } from "@dungeon-party/shared";
import type { Server } from "socket.io";
import type { Player } from "./Player.js";
import { id, sanitizeText } from "./utils.js";

export class ChatManager {
  readonly messages: ChatMessage[] = [];

  constructor(
    private readonly io: Server,
    private readonly roomCode: string
  ) {}

  post(player: Player, rawMessage: unknown): ChatMessage | null {
    const message = sanitizeText(rawMessage, 180);
    if (!message) return null;

    const chat: ChatMessage = {
      id: id("chat"),
      roomCode: this.roomCode,
      playerId: player.id,
      playerName: player.name,
      message,
      createdAt: Date.now()
    };
    this.messages.push(chat);
    while (this.messages.length > 50) this.messages.shift();
    this.io.to(this.roomCode).emit("chatMessage", chat);
    return chat;
  }
}
