# Night Shift at Floor 13

Real-time 6-to-12 player 2D top-down multiplayer social deduction game built as a strictly typed TypeScript `pnpm` monorepo (`shared/`, `server/`, `client/`) with zero external image or audio assets.

## Highlights

- **12 Modular Shift-Bots** — High-readability rounded-cube office robot mascots with distinct chassis colors, glowing visor glyphs, and silhouette top accessories (`drawShiftBot.ts`).
- **4 Interconnected Maps (Zero Dead Ends)**
  - **Basement B2 — Archive Vault** *(Small, 8 rooms, `1800×1200`, Solid walls, 3 CCTV)* — ★ Recommended 6–8
  - **Skybridge 13 — Observation Deck** *(Small, 8 rooms, `1900×1150`, 3-lane loop, `SOLID` + `GLASS` walls, 3 CCTV)* — ★ Recommended 6–8
  - **Floor 13 — Corporate Wing** *(Large, 12 rooms, `2800×1800`, ≥160px doorways, Solid walls, 4 CCTV)* — ★ Recommended 9–12
  - **Penthouse 14 — Rooftop Lab** *(Large, 11 rooms, `2600×1700`, `SOLID` + `GLASS` Atrium Hub, 4 CCTV)* — ★ Recommended 9–12
- **3 Factions & 11 Roles** — Vanilla Mode or partial-power Power Mode (`employee`, `detective`, `medic`, `security_lead`, `night_guard`, `saboteur`, `mimic`, `cleaner`, `scapegoat`, `whistleblower`, hidden `rogue_agent`).
- **Shift Clock & The 13th Hour** — A 12 AM → 6 AM night (30s of play per hour by default). Lights fail room by room from 2 AM and flashlight batteries start to drain; at 3 AM the clock stops for a 60s blackout with no meetings, cameras or sabotages; at 6 AM the crew needs 75% of tasks done to win.
- **4-Layer Raycast Vision & Anti-Camp CCTV** — Hybrid Flashlight (`130px` ring + `420px` 70° cone) or Classic 360°, `GLASS` light passthrough, and server-enforced CCTV timers (`10s`/`25s` desk, `6s`/`35s` portable).
- **14+ Tiered Tasks, 3 Sabotages & Full Meeting Loop** — 3 reusable task primitives, Power Outage / Server Meltdown / 10s Magnetic Lockdown, 12-seat `MeetingModal` with Quick-Callouts & Elevator Ejection cutscene, no-clip Ghost Mode + Ghost Chat, waypoint Bot AI, and procedural Web Audio SFX.
- **Desktop & Mobile Controls** — `WASD`/Arrows + Mouse + `E`/`R`/`Q`/`F`/`G`/`V`/`Tab`/`M` on desktop, plus auto-detected (and toggleable) dual-stick Mobile Touch Controls & hold-to-interact HUD.

## Run Locally

```bash
pnpm install
pnpm dev
```

- Authoritative Server: `http://localhost:3001` (`/health`)
- Client SPA: `http://localhost:5173`

## Production Deployment (CORS + WSS)

1. **Server (`@ns13/server`)**: Deploy using the included [Dockerfile](Dockerfile) or [render.yaml](render.yaml). Set `CLIENT_ORIGIN` to a comma-separated allowlist of your client origin(s) (see [server/.env.example](server/.env.example)). Fastify enables `trustProxy: true` and Socket.IO runs with `transports: ['websocket', 'polling']` behind TLS for automatic `wss://` upgrade.
2. **Client (`@ns13/client`)**: Build static assets (`pnpm build`) with `VITE_SERVER_URL=https://<your-server-domain>` (see [client/.env.example](client/.env.example)) and deploy `client/dist` to Vercel, Netlify, Render Static Sites, or GitHub Pages.

## Verification

```bash
pnpm build
pnpm typecheck
```

See [docs/PROGRESS.md](docs/PROGRESS.md) for the complete 5-phase build log.
