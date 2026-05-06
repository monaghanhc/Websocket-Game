import { Router } from "express";
import { optionalAuth } from "../auth/authMiddleware.js";
import { getLeaderboards } from "../leaderboards/leaderboardService.js";

export function leaderboardRoutes(): Router {
  const router = Router();

  router.get("/", optionalAuth, async (req, res) => {
    res.json(await getLeaderboards(req.auth?.userId));
  });

  return router;
}
