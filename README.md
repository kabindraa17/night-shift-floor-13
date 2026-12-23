# Night Shift at Floor 13

Real-time 6-to-12 player 2D top-down multiplayer social deduction game built as a strictly typed TypeScript `pnpm` monorepo (`shared/`, `server/`, `client/`).

## Stack

- **`shared/`** — Shared strict TypeScript contracts, 12 Shift-Bot definitions, 11 role specs, circle-vs-segment (`SOLID` + `GLASS`) collision & raycast math, and map schemas.
- **`server/`** — Node.js + Fastify + Socket.IO authoritative 20Hz (`50ms`) simulation loop.
- **`client/`** — React 19 + TypeScript + Vite + Tailwind CSS v4 + `lucide-react` + 60fps HTML5 Canvas with client-side prediction and 100ms snapshot interpolation.

## Run locally

```bash
pnpm install
pnpm dev
```

- Server: http://localhost:3001 (`/health`)
- Client: http://localhost:5173

## Verification

```bash
pnpm typecheck
pnpm build
```

See [docs/PROGRESS.md](docs/PROGRESS.md) for phased build status.
