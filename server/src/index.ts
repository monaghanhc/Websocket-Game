import "dotenv/config";
import cors from "cors";
import express from "express";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { RoomManager } from "./rooms/RoomManager.js";
import { registerSocketHandlers } from "./network/SocketHandlers.js";
import { authRoutes } from "./routes/authRoutes.js";
import { profileRoutes } from "./routes/profileRoutes.js";
import { leaderboardRoutes } from "./routes/leaderboardRoutes.js";
import { prisma } from "./db/client.js";

const app = express();
const httpServer = createServer(app);
const corsOrigin = process.env.NODE_ENV === "production" && process.env.CLIENT_URL ? process.env.CLIENT_URL : "*";
const io = new Server(httpServer, {
  cors: {
    origin: corsOrigin,
    methods: ["GET", "POST"]
  }
});

const port = Number(process.env.PORT ?? 3001);
const __dirname = dirname(fileURLToPath(import.meta.url));
const clientDist = join(__dirname, "../../client/dist");
const roomManager = new RoomManager(io);

app.use(cors({ origin: corsOrigin }));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, name: "Dungeon Party Arena", rooms: roomManager.roomCount });
});

app.use("/api/auth", authRoutes());
app.use("/api/profile", profileRoutes());
app.use("/api/leaderboards", leaderboardRoutes());

app.use(express.static(clientDist));
app.get("*", (_req, res, next) => {
  res.sendFile(join(clientDist, "index.html"), (error) => {
    if (error) next();
  });
});

registerSocketHandlers(io, roomManager);

httpServer.listen(port, () => {
  console.log(`Dungeon Party Arena server listening on http://localhost:${port}`);
});

async function shutdown() {
  roomManager.stop();
  await prisma.$disconnect();
  httpServer.close(() => process.exit(0));
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
