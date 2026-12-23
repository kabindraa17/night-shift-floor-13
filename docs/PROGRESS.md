# Night Shift at Floor 13 — Phased Build Progress

## Phase 1 — Monorepo, Authoritative 20Hz Loop & Elevator Lobby ✅
- [x] `pnpm` workspace monorepo (`shared/`, `server/`, `client/`) with strict TypeScript (`strict: true`, zero `any`, zero `// TODO`).
- [x] `shared/`: Socket.IO event contracts, 12 Shift-Bot profiles, 11 role specs, map catalog + dynamic recommendation/crowded-mode helper, circle-vs-segment (`SOLID` + `GLASS`) movement & raycast math, and `ELEVATOR_LOBBY_ARENA`.
- [x] `server/`: Fastify + Socket.IO authoritative 20Hz (`50ms`) game loop, `RoomManager` with `FL13-XX` room codes, 6–12 participants, manual `+ Add Bot` / `- Remove Bot`, auto-fill minimum to 6, unified bot wandering physics, and 30-second reconnection grace period with `sessionStorage` token restoration.
- [x] `client/`: React 19 + Vite + Tailwind v4 landing screen (`?room=` invite link support), interactive Elevator Lobby with full Host Settings panel (`★ Recommended` & `⚠ Crowded / Chaos Mode` badges), live 60fps Canvas, client-side prediction + 100ms remote interpolation.
- [x] Verified `pnpm typecheck`, `pnpm build`, and automated Phase 1 collision + RoomManager tests.

## Phase 2 — Small Maps, Modular Shift-Bots, 4-Layer Raycast Lighting & CCTV ⏳
- [ ] `basement_b2` (8 rooms, solid walls) + `skybridge_13` (8 rooms, 3-lane loop, `SOLID` + `GLASS` walls).
- [ ] Modular 12-mascot `drawShiftBot.ts` (all 12 visors + silhouette accessories + Ghost/Downed/Shield/Mimic states).
- [ ] 4-layer Canvas renderer (`Lighting.ts` raycast offscreen mask, Y-sorted entities, Hybrid Flashlight & Classic 360°).
- [ ] Minimap + server-enforced Anti-Camp CCTV (`10s` view / `25s` cooldown + live camera LEDs).

## Phase 3 — Roles, Powers, Sabotages, 14 Tasks & Bot AI ⏳
- [ ] `RoleAssigner` (Vanilla + partial-power Power Mode, max 2 Antagonists, 7+ hidden `rogue_agent`).
- [ ] `PowerEngine`, 3 Sabotages, 14 tiered tasks, and `BotController` waypoint AI.

## Phase 4 — Meetings, Ghost Mode, 5-Tier Win Priority & Web Audio ⏳
- [ ] 12-seat `MeetingModal`, quick-callout chips, anonymous voting, Elevator Ejection cutscene.
- [ ] Ghost Mode, 5-tier ordered win checks, `EndScreen`, and procedural Web Audio SFX.

## Phase 5 — Large Maps, Mobile Touch & Production Deploy ⏳
- [ ] `floor13` (12 rooms) + `penthouse14` (11 rooms) large maps.
- [ ] Mobile virtual joystick + touch aim/action HUD and production CORS/WSS deploy config.
