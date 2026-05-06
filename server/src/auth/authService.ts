import bcrypt from "bcryptjs";
import { z } from "zod";
import type { AuthResponse } from "@dungeon-party/shared";
import { PLAYER_CLASSES } from "@dungeon-party/shared";
import { prisma } from "../db/client.js";
import { signAuthToken } from "./jwt.js";
import { createDefaultProgression, serializeProfile } from "../profiles/profileService.js";
import { starterSkinFor } from "../profiles/definitions.js";

const classSet = new Set<string>(PLAYER_CLASSES);

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .max(18, "Username must be at most 18 characters.")
    .regex(/^[a-zA-Z0-9_]+$/, "Username can only contain letters, numbers, and underscores."),
  email: z.string().trim().email("Enter a valid email.").max(120),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  displayName: z.string().trim().min(2).max(18).optional(),
  preferredClass: z.string().refine((value) => classSet.has(value), "Invalid class.").optional()
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(128)
});

export async function registerUser(raw: unknown): Promise<AuthResponse> {
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid registration." };
  }

  const username = parsed.data.username.toLowerCase();
  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ username }, { email }]
    },
    select: { username: true, email: true }
  });
  if (existing?.username === username) return { ok: false, message: "Username is already taken." };
  if (existing?.email === email) return { ok: false, message: "Email is already registered." };

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const preferredClass = parsed.data.preferredClass ?? "knight";
  const displayName = parsed.data.displayName ?? parsed.data.username;

  const user = await prisma.user.create({
    data: {
      username,
      email,
      passwordHash,
      profile: {
        create: {
          displayName,
          preferredClass,
          selectedSkinId: starterSkinFor(preferredClass),
          selectedTitleId: "title_brave"
        }
      }
    }
  });

  await createDefaultProgression(user.id);
  const profile = await serializeProfile(user.id);
  return {
    ok: true,
    token: signAuthToken({ userId: user.id, username: user.username, role: user.role }),
    profile
  };
}

export async function loginUser(raw: unknown): Promise<AuthResponse> {
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid login." };
  }

  const identifier = parsed.data.identifier.toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: identifier }, { email: identifier }]
    }
  });
  if (!user) return { ok: false, message: "Invalid username/email or password." };

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) return { ok: false, message: "Invalid username/email or password." };

  const profile = await serializeProfile(user.id);
  return {
    ok: true,
    token: signAuthToken({ userId: user.id, username: user.username, role: user.role }),
    profile
  };
}
