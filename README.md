# Night Shift at Floor 13

Real-time 6-to-12 player 2D top-down multiplayer social deduction game built as a strictly typed TypeScript `pnpm` monorepo (`shared/`, `server/`, `client/`) with zero external image or audio assets.

## Highlights

- **18 Night-Shift Workers** — A nurse, a plumber, a cook, a bellhop and more. Each has their own outline, clothes and tools, and is drawn in code (`client/src/engine/art/people/`).
- **4 Hand-Shaped Maps (No Dead Ends)** — Irregular rooms joined by real corridors, each with its own floors, walls, furniture and exterior. A validator checks that every map is sealed, connected and walkable for bots.
  - **Basement B2 — Archive Vault** *(Small, 10 rooms, 4 CCTV)*: a ring corridor around the Dispatch Hub, record stacks, boilers and a glass holding cell. Best with 6–8.
  - **Skybridge 13 — Observation Deck** *(Small, 10 rooms, 4 CCTV)*: two towers joined by glass bridges, with an observatory off the north bridge. Best with 6–8.
  - **Floor 13 — Corporate Wing** *(Large, 14 rooms, 5 CCTV)*: a Boardroom core, a cubicle maze and a glass-walled executive corner. Best with 9–12.
  - **Penthouse 14 — Rooftop Lab** *(Large, 14 rooms, 5 CCTV)*: a fountain atrium, labs, a greenhouse and open-air decks. Best with 9–12.
- **3 Factions & 11 Roles** — Vanilla Mode or partial-power Power Mode (`employee`, `detective`, `medic`, `security_lead`, `night_guard`, `saboteur`, `mimic`, `cleaner`, `scapegoat`, `whistleblower`, hidden `rogue_agent`).
- **The Offer (prototype mode)** — Nobody starts as the killer. Phones ring, and whoever answers is offered a reserved elevator seat in exchange for a favor. At 6 AM there are fewer seats than people. Meetings happen crammed inside the elevator. Rules in [docs/THE_OFFER.md](docs/THE_OFFER.md).
- **Shift Clock & The 13th Hour** — A 12 AM → 6 AM night (30s of play per hour by default). Lights fail room by room from 2 AM and flashlight batteries start to drain; at 3 AM the clock stops for a 60s blackout with no meetings, cameras or sabotages; at 6 AM the crew needs 75% of tasks done to win.
- **4-Layer Raycast Vision & Anti-Camp CCTV** — Hybrid Flashlight (`130px` ring + `420px` 70° cone) or Classic 360°, `GLASS` light passthrough, and server-enforced CCTV timers (`10s`/`25s` desk, `6s`/`35s` portable).
- **18 Tasks, 3 Sabotages & Full Meeting Loop** — Mini-games made for this building, such as correcting the night log by a clock that runs wrong, easing a rattling valve shut without a bang, and developing a photo with someone in it, Power Outage / Server Meltdown / 10s Magnetic Lockdown, 12-seat `MeetingModal` with Quick-Callouts & Elevator Ejection cutscene, no-clip Ghost Mode + Ghost Chat, waypoint Bot AI, and procedural Web Audio SFX.
- **The Night Manager** — Something roams the floor and hunts by noise and light. Sneak, stand still in the dark, or switch your flashlight off to stay safe. Killers can lure it to a victim, so a body does not always mean a murderer. The host picks Calm, Normal or Relentless.
- **Moving Doors** — After each meeting the elevator arrives and some doorways change. Every map has 8 arrangements, all checked by the map validator.
- **Physical Evidence** — Collect badge logs, CCTV stills and footprint casts, then present them in meetings. Antagonists can forge one and destroy two.
- **Secret Goals** — Everyone gets a private side objective, such as being alone with someone for 10 seconds. Goals never decide who wins; they make innocent players look guilty, and are revealed in the recap.
- **Two-Person Jobs** — One task on each list takes 5 seconds with a helper and 20 alone. Anyone nearby can help, killers included.
- **Walkie-Talkies** — Short set messages to everyone or one person during the shift. Killers can jam all radios or listen in, and the Night Manager hears you talk.
- **Guided First Shift** — A practice match from the title screen that teaches walking, tasks, helping, reporting and voting one step at a time.
- **Three Punishments** — A vote can eject a player, suspend their abilities, or handcuff two players together until the next meeting.
- **Life After Death** — Ghosts can spectate the living and finish tasks to earn energy, then spend it to flicker lights, knock on doors or write one word on a whiteboard. Nobody can tell which ghost did it.
- **Match Recap** — A timeline, per-player stats and awards, all kept secret until the match ends.
- **Lobbies** — Public room browser, kick and make-host controls, three bot difficulties, and an emote wheel.
- **Profile & Settings** — Local match history and achievements, rebindable keys, reduced motion, UI scale and a color-blind aid.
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
pnpm test
```

These also run in GitHub Actions on pull requests and on pushes to `main`. Two scripts need Google Chrome installed:

```bash
node scripts/e2e-smoke.mjs <outDir>     # plays the real game in a browser on every map
node scripts/map-preview.mjs <outDir>   # draws each map's layout and lists validator problems
```

To see a map with its real art while editing it, run the client and open `/map-preview.html?map=floor13`.

See [docs/PROGRESS.md](docs/PROGRESS.md) for the complete build log.
