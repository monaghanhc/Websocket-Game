import { randomUUID } from "node:crypto";
import { ARENA_HEIGHT, ARENA_WIDTH } from "./constants.js";

export function id(prefix: string): string {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function normalize(x: number, y: number): { x: number; y: number } {
  const length = Math.hypot(x, y);
  if (length < 0.0001) return { x: 1, y: 0 };
  return { x: x / length, y: y / length };
}

export function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function randomInt(min: number, max: number): number {
  return Math.floor(randomBetween(min, max + 1));
}

export function randomRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export function randomArenaEdgeSpawn(radius = 30): { x: number; y: number } {
  const edge = Math.floor(Math.random() * 4);
  if (edge === 0) return { x: randomBetween(radius, ARENA_WIDTH - radius), y: radius };
  if (edge === 1) return { x: ARENA_WIDTH - radius, y: randomBetween(radius, ARENA_HEIGHT - radius) };
  if (edge === 2) return { x: randomBetween(radius, ARENA_WIDTH - radius), y: ARENA_HEIGHT - radius };
  return { x: radius, y: randomBetween(radius, ARENA_HEIGHT - radius) };
}

export function sanitizeText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > maxLength) return null;
  return text;
}

export function nowMs(): number {
  return Date.now();
}
