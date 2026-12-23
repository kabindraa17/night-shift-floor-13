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

## Phase 3 — Roles, Powers, Sabotages, 14 Tasks & Bot AI ✅
- [x] `shared/`: 14 core tiered tasks (`tasks.ts`), power/sabotage constants (`powers.ts`), `segmentClearance`/`hasLineOfSight` (`collision.ts`), magnetic doorway generator (`doors.ts`), and full 14-task node coverage + clean waypoint clearance on `basement_b2` and `skybridge_13`.
- [x] `server/`: `RoleAssigner` (Vanilla + partial-power Power Mode, max 2 Antagonists, 7+ hidden `rogue_agent`, shared Common + tiered Short/Long tasks), `PowerEngine` (all 11 role powers, takedowns, Medic clang bounce, Night Guard stun, Mimic disguise, Cleaner sweep, Detective footprints/forensics/audit, Scapegoat beep, Whistleblower leak tags + 5s glitch, Service Shafts), `TaskEngine` (min-duration anti-cheat, reboot PIN, visual proofs), `SabotageEngine` (Power Outage, dual-scanner Server Meltdown, 10s Magnetic Door Lockdown), `WinChecker` (ordered 5-tier evaluation), per-viewer fog-of-war snapshots, and Dijkstra waypoint `BotController`.
- [x] `client/`: `RoleRevealOverlay`, `TaskListPanel` + Staff Task bar, `AbilityHud` + shaft travel controls, `IntelFeed`, `SabotageBanner` + `Tab` `SabotageMenu`, 3-primitive `TaskModal` (`DragToTarget`, `TimingHoldBar`, `TwoStageProgress` with PIN keypad), `MatchOutcomeOverlay`, glitch FX overlay, and 4-layer renderer upgrades (footprints, visual proofs, lockdown doors, downed bodies, Q target ring, FX bursts).
- [x] Verified `pnpm build`, `pnpm typecheck`, zero `any`/`TODO`, Phase 2 regression tests, and 15-suite Phase 3 verification (2,000-run role fuzz, map geometry/doorways, task flow, all role powers, sabotages, win tiers, and 4,800-tick 12-participant bot smoke tests on both maps).
- _Note:_ Tier-1 Scapegoat ejection, body reporting, 12-seat Meetings, Ghost wall-pass, procedural Web Audio SFX, and the polished EndScreen land in Phase 4.

## Phase 4 — Meetings, Ghost Mode, 5-Tier Win Priority & Web Audio ✅
- [x] `shared/`: `meetings.ts` constants, `MeetingView`/`MeetingSeat`/`MeetingResult`/`MeetingVoteTally`, `ChatMessage` (`living` & `ghost` channels), `MatchStats` + per-player `alive` role reveal, and `meeting:*` / `chat:*` socket event contracts.
- [x] `server/`: `MeetingEngine` (body reporting, emergency bell with uses/cooldown/sabotage guards, Discussion → Voting → 6s Reveal lifecycle, early finish when all living vote, Confirm Ejects & Anonymous Voting, Tie/Skip handling, post-meeting cooldown/charge resets, rate-limited chat with living/ghost isolation), Ghost Mode (no-clip wall-pass, ghosts finish remaining real tasks, hidden from living players in playing & meeting), Tier-1 Scapegoat ejection win, and Bot meeting AI (body sight/reporting, discussion callouts, witness-memory voting, ghost tasking).
- [x] `client/`: 12-seat `MeetingModal` (`2×6` mobile / `4×3` desktop) with `BotAvatar`, live `ChatPanel` + Quick-Callout chips, `EjectionCutscene` (CSS sliding elevator doors + typed reveal + voter avatars/anonymous counts), collapsible `GhostChatPanel`, full-vision Ghost client prediction & no-clip, polished `EndScreen` (personal VICTORY/DEFEAT banner, stats row, faction-grouped role reveal), and zero-asset procedural Web Audio `SoundEngine` + `useGameAudio` + `VolumeControl` (17 synthesized SFX + `ac_hum` & `klaxon` loops).
- [x] Verified `pnpm build`, `pnpm typecheck`, zero `any`/`TODO`, Phase 2 & Phase 3 regression tests, and 10-suite Phase 4 verification (body reporting, meltdown block, voting/tie/skip/anonymous/confirm-ejects, Scapegoat Tier-1 win, emergency guards, chat routing/isolation/rate-limit, ghost wall-pass/tasks, and 4×12,000-tick bot meeting smoke runs across both maps).

## Phase 5 — Large Maps, Mobile Touch & Production Deploy ⏳
- [ ] `floor13` (12 rooms) + `penthouse14` (11 rooms) large maps.
- [ ] Mobile virtual joystick + touch aim/action HUD and production CORS/WSS deploy config.
