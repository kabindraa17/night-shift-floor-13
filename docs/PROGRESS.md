# Night Shift at Floor 13 — Phased Build Progress

## Phase 1 — Monorepo, Authoritative 20Hz Loop & Elevator Lobby ✅
- [x] `pnpm` workspace monorepo (`shared/`, `server/`, `client/`) with strict TypeScript (`strict: true`, zero `any`, zero `// TODO`).
- [x] `shared/`: Socket.IO event contracts, 12 Shift-Bot profiles, 11 role specs, map catalog + dynamic recommendation/crowded-mode helper, circle-vs-segment (`SOLID` + `GLASS`) movement & raycast math, and `ELEVATOR_LOBBY_ARENA`.
- [x] `server/`: Fastify + Socket.IO authoritative 20Hz (`50ms`) game loop, `RoomManager` with `FL13-XX` room codes, 6–12 participants, manual `+ Add Bot` / `- Remove Bot`, auto-fill minimum to 6, unified bot wandering physics, and 30-second reconnection grace period with `sessionStorage` token restoration.
- [x] `client/`: React 19 + Vite + Tailwind v4 landing screen (`?room=` invite link support), interactive Elevator Lobby with full Host Settings panel (`★ Recommended` & `⚠ Crowded / Chaos Mode` badges), live 60fps Canvas, client-side prediction + 100ms remote interpolation.
- [x] Verified `pnpm typecheck`, `pnpm build`, and automated Phase 1 collision + RoomManager tests.

## Phase 2 — Small Maps, Modular Shift-Bots, 4-Layer Raycast Lighting & CCTV ✅
- [x] `basement_b2` (8 rooms, `1800×1200`, `SOLID` walls, 3 CCTV, zero dead-end loops) + `skybridge_13` (8 rooms, `1900×1150`, true 3-lane loop, `SOLID` + `GLASS` walls, 3 CCTV).
- [x] Modular 12-mascot `drawShiftBot.ts` (all 12 visors + 12 silhouette accessories + Ghost, Downed, Medic Shield, Badge Mimic, and glowing CCTV tablet states).
- [x] 4-layer Canvas renderer (`Renderer.ts` + `Lighting.ts` offscreen `destination-out` raycast darkness mask ignoring `GLASS`, Y-sorted entities/props, Hybrid Flashlight & Classic 360° vision).
- [x] Collapsible `M`-toggle Minimap + server-enforced Anti-Camp CCTV (`10s` view / `25s` desk cooldown, `6s` / `35s` portable cooldown, movement freeze, blackout auto-close, and live blinking camera LEDs).
- [x] Verified `pnpm build`, `pnpm typecheck`, zero `any`/`TODO`, and automated Phase 2 map, `GLASS` raycast, waypoint connectivity, and CCTV lifecycle tests.

## Phase 3 — Roles, Powers, Sabotages, 14 Tasks & Bot AI ⏳
- [ ] `RoleAssigner` (Vanilla + partial-power Power Mode, max 2 Antagonists, 7+ hidden `rogue_agent`).
- [ ] `PowerEngine`, 3 Sabotages, 14 tiered tasks, and `BotController` waypoint AI.

## Phase 4 — Meetings, Ghost Mode, 5-Tier Win Priority & Web Audio ⏳
- [ ] 12-seat `MeetingModal`, quick-callout chips, anonymous voting, Elevator Ejection cutscene.
- [ ] Ghost Mode, 5-tier ordered win checks, `EndScreen`, and procedural Web Audio SFX.

## Phase 5 — Large Maps, Mobile Touch & Production Deploy ⏳
- [ ] `floor13` (12 rooms) + `penthouse14` (11 rooms) large maps.
- [ ] Mobile virtual joystick + touch aim/action HUD and production CORS/WSS deploy config.
