import type { NextFunction, Request, Response } from "express";
import { verifyAuthToken, type AuthTokenPayload } from "./jwt.js";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthTokenPayload;
    }
  }
}

export function readBearerToken(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return undefined;
  return token;
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  req.auth = verifyAuthToken(readBearerToken(req.header("authorization"))) ?? undefined;
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const auth = verifyAuthToken(readBearerToken(req.header("authorization")));
  if (!auth) {
    res.status(401).json({ ok: false, message: "Authentication required." });
    return;
  }
  req.auth = auth;
  next();
}
