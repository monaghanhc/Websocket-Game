https://crew-safe-businesses-miniature.trycloudflare.com



# Dungeon Party Arena

A browser-based multiplayer co-op dungeon arena prototype built with React, Vite, Phaser 3, Express, TypeScript, and Socket.IO.

Players create or join a room, pick a class, ready up, fight authoritative server-driven enemy waves, collect XP and gold, choose upgrades between waves, and survive boss rounds.

## Requirements

- Node.js 20+
- npm 10+

## Setup

```bash
npm install
npm run db:generate
npm run db:push
npm run db:seed
```

Copy `server/.env.example` to `server/.env` for a fresh checkout and change `JWT_SECRET` before sharing a deployed build. Local development uses SQLite through Prisma:

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="replace-this-with-a-long-random-secret"
CLIENT_URL="http://localhost:5173"
PORT="3001"
```

Seeded login:

- Username: `demo`
- Password: `Password123!`

## Run Locally

```bash
npm run dev
```

- Client: http://localhost:5173
- Server: http://localhost:3001

Open the client in multiple browser tabs or devices on the same network, create a room in one tab, then join with the room code from another tab.

## Build

```bash
npm run build
```

## Production Start

After building, the Express server serves the Vite client build:

```bash
npm run start
```

Then open http://localhost:3001.

## Controls

Desktop:

- Move: WASD or arrow keys
- Aim: mouse
- Basic attack: left click or J
- Abilities: Q, E, R
- Chat: Enter

Mobile:

- Move: left virtual joystick
- Attack and abilities: right-side touch buttons

## Networking Model

The server is authoritative. Clients only send input intents: movement direction, aim direction, attack, and ability buttons. The server owns movement speed, collision, enemy AI, cooldowns, damage, health, wave spawning, XP, gold, upgrades, and game-over state. Snapshots are broadcast at a fixed tick rate and the Phaser client interpolates rendered entities toward server positions.

## Post-MVP Systems

Implemented foundation:

- Account registration, login, logout, JWT session restore, and guest play.
- Prisma SQLite persistence for users, profiles, class progress, skins, titles, achievements, items, class upgrades, daily scores, guilds, and match history.
- Server-authoritative match result persistence for logged-in users.
- Persistent total XP, gold, best score, highest wave, games played, kills, boss kills, playtime, class XP, item drops, achievements, recent match history, and leaderboards.
- Profile dashboard with stats, class progress, cosmetics/title selection, inventory, achievements, match history, and global leaderboards.

Seeded but not fully surfaced yet:

- Permanent class upgrade definitions.
- Guild schema.
- Daily challenge score schema.
- Additional cosmetic unlock paths.

Next phases should wire those seeded systems into gameplay/UI: purchaseable class upgrades, equipped item stat application, public room browser, daily deterministic rooms, difficulty settings, guild management, admin debug routes, and stronger abuse logging.

## Deployment Notes

- Frontend can be deployed separately to Vercel/Netlify with `VITE_SERVER_URL` pointing at the backend Socket.IO URL.
- Backend can run on Render/Railway/Fly.io with `npm run build && npm run start -w server`.
- Use PostgreSQL for production by switching Prisma datasource provider and `DATABASE_URL`; SQLite is intended for local development.
- Required backend environment variables: `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL`, `PORT`, `NODE_ENV`.
- Health check: `/health`.

## Project Structure

```text
client/   React + Vite + Phaser 3 browser game
server/   Express + Socket.IO authoritative simulation
shared/   Shared TypeScript network and snapshot types
```
