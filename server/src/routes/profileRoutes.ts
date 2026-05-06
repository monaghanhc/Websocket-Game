import { Router } from "express";
import { requireAuth } from "../auth/authMiddleware.js";
import { serializeProfile, updateProfilePreferences } from "../profiles/profileService.js";

export function profileRoutes(): Router {
  const router = Router();

  router.get("/", requireAuth, async (req, res) => {
    res.json({ ok: true, profile: await serializeProfile(req.auth!.userId) });
  });

  router.put("/preferences", requireAuth, async (req, res) => {
    res.json({ ok: true, profile: await updateProfilePreferences(req.auth!.userId, req.body) });
  });

  return router;
}
