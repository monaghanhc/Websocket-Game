import { Router } from "express";
import { requireAuth } from "../auth/authMiddleware.js";
import { loginUser, registerUser } from "../auth/authService.js";
import { serializeProfile } from "../profiles/profileService.js";

export function authRoutes(): Router {
  const router = Router();

  router.post("/register", async (req, res) => {
    const result = await registerUser(req.body);
    res.status(result.ok ? 201 : 400).json(result);
  });

  router.post("/login", async (req, res) => {
    const result = await loginUser(req.body);
    res.status(result.ok ? 200 : 401).json(result);
  });

  router.post("/logout", (_req, res) => {
    res.json({ ok: true });
  });

  router.get("/me", requireAuth, async (req, res) => {
    res.json({ ok: true, profile: await serializeProfile(req.auth!.userId) });
  });

  return router;
}
