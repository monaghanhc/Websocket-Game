import jwt from "jsonwebtoken";

export interface AuthTokenPayload {
  userId: string;
  username: string;
  role: string;
}

const TOKEN_TTL = "7d";

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, jwtSecret(), { expiresIn: TOKEN_TTL });
}

export function verifyAuthToken(token: string | undefined): AuthTokenPayload | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, jwtSecret());
    if (!payload || typeof payload !== "object") return null;
    const maybe = payload as Partial<AuthTokenPayload>;
    if (!maybe.userId || !maybe.username || !maybe.role) return null;
    return {
      userId: maybe.userId,
      username: maybe.username,
      role: maybe.role
    };
  } catch {
    return null;
  }
}

function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET is required in production.");
    }
    return "local-dev-secret-change-me";
  }
  return secret;
}
