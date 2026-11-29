# Three-Games Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Version:** 0.1

**Date:** 11/28/2026

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 11/28/2026 | Initial plan for the server side of Playhouse Cafe, Room Rescue and Tiny Train Team from the five-game design v0.3: one migration, three game modules with their rooms and world tests, integration tests, and the contract, spec and design updates. |

**Goal:** Two players can play Playhouse Cafe, Room Rescue and Tiny Train Team in real time. The server decides every step, and results are saved under `playhouse-cafe`, `room-rescue` and `tiny-train-team`.

**Architecture:** Each game is one module in `shared/world/games/`, built on the existing `GameModule` hooks with no engine change. The held win, hook-exception containment and round numbers are already merged. One migration adds the three game types. Each game task adds its contract types, registers the module, adds its room and covers it with world tests (engine plus module) in its own file. The frontend is untouched: `supportsOnlineRoom` keeps the new rooms in practice mode until Ryan wires them.

**Tech Stack:** TypeScript, Vitest (unit and Cloudflare Workers pools), Supabase Postgres (pgTAP), npm workspaces, Node 22. No new dependencies.

**Spec:** [Five-game design v0.3](../specs/five-game-design.md): shared rules, then §4–§7 of [Playhouse Cafe](../specs/five-game-design.md#playhouse-cafe), [Room Rescue](../specs/five-game-design.md#room-rescue) and [Tiny Train Team](../specs/five-game-design.md#tiny-train-team). It builds on the [game framework design](../specs/2026-11-23-game-framework-design.md) and the [held-win foundation](2026-11-27-held-win-foundation.md).

## Global Constraints

- **Branch** `feature/three-games` from the latest `dev`. **Local only:** no `wrangler deploy`, no `--remote`, no hosted Supabase.
- **No engine change.** `shared/world/world.ts`, `movement.ts` and `games/types.ts` are not modified. If a game seems to need an engine change, stop and ask.
- **Lobby unchanged.** `shared/world/__snapshots__/` is never modified or regenerated (`vitest -u` is forbidden). `lobby-transcript.test.ts` already builds with `rooms: [PORTAL_ROOM]` and is not edited.
- **Existing tests:** only `world-workshop.test.ts`'s default-board assertion changes, as each room is added.
- **Frontend untouched:** `git diff dev -- frontend/` prints nothing.
- **Shared values for all three games:** exactly two players; arena `halfX` 9.6, `halfZ` 7.7; interaction radius 1.9; disconnect `{ duringGrace: 'keepRunning', onExpiry: 'cancel' }`; join radius 3.2; out-of-range message "Move closer to interact." (`rotate-sofa` and `rotate-track` have no range check).
- **Per game** (verbatim from the design):

  | | Cafe | Rescue | Train |
  | --- | --- | --- | --- |
  | `gameType` / room ID | `playhouse-cafe` / `cafe` | `room-rescue` / `rescue` | `tiny-train-team` / `train` |
  | `roundMs` | 180 000 | 240 000 | 120 000 |
  | Speed | 4 | 4; sofa leader 2.4 | 4 |
  | Spawns | (-3,0,6), (0,0,6) | (-3,0,6), (-5,0,6) | (-3,0,6), (0,0,6) |
  | `scoreMax` | 4 | 5 | 6 |
  | Entrance | (-3.24, 0, 9.99) | (8.49, 0, 6.17) | (8.49, 0, -6.17) |
  | `correctionReasons` | `[]` | `['sofaCarry']` | `[]` |

- **Messages are copied verbatim** from each game's §5 Messages table. Numbers in messages are 1-based ("item 1" is `item-0`), as in practice and Workshop.
- **Feedback** is shared text set by every accepted action, `''` at round start. Mistakes are accepted (`{ok: true, effect: {stateChanged: true}}`).
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No pushes; Adam opens the pull request.
- **Docs** edited get a Change History row (Version | Date | Change, MM/DD/YYYY, one row per date, newest first) and a matching version header.

## Decisions This Plan Makes (flag for Ryan in the pull request)

The design leaves these open; the plan fixes them so that the tests are deterministic. Task 6 records them in the design.

1. **Check order** for each target is the order of the bullets in each game task. Range always comes first. The one exception is `sofa-spot`, where the leader check comes before range.
2. **Rescue handover on return:** the handover happens whenever the leader is disconnected and the other player is connected. That covers the design's case (the leader drops while the partner is connected) and one more: both drop, and the follower returns first. Without it, the returning player could not move.
3. **Cafe** furniture uses the practice check: a point strictly inside a box blocks. The path is sampled in steps of at most 0.1.
4. **Integration:** one full real-runtime win (Cafe) and a saved time-out loss for each of the three games. Rescue and Train wins are covered with the test clock (a Train win takes 85 real seconds).

## Review Focus

1. **The Rescue follower keeps pressing keys during a carry:** the moves are ignored, with no `player.corrected` flood, and the follower ends exactly at the leader's offset after each leader move. Test in Task 3.
2. **The Cafe player who is preparing steps just past 2.4 units, and a late tick then arrives:** the preparation is cancelled at the move and does not complete on the tick. At exactly 2.4 it continues. Test in Task 2.
3. **A delayed Train tick jumps several deadlines** (segment 0 placed, 1 missing, 2 placed): the round is lost at segment 1. Test in Task 4.
4. **The Rescue leader drops and comes back:** exactly one swap, and no second swap on return. If both drop and the follower returns first, the follower takes the lead. Test in Task 3.
5. **The final Cafe order is reserved while the other player is preparing:** that preparation is cancelled at the transition, and the other player keeps the raw item and can clear it at `bin`. Test in Task 2.

---

### Task 1: Database: three game types

**Files:**
- Create: `supabase/migrations/<timestamp>_three_games.sql` (via `npx supabase migration new three_games`)
- Modify: `supabase/tests/database/05_results.test.sql`

**Interfaces:**
- Produces: `private.game_types` rows `('playhouse-cafe', 4)`, `('room-rescue', 5)`, `('tiny-train-team', 6)`. The migration is these inserts only; `record_game_result` is unchanged.

- [ ] **Step 1: Write the failing pgTAP tests** (update `plan(...)`): for each new type, a win at `scoreMax` saves and `scoreMax + 1` is `VALIDATION_ERROR`. The game_types check at line 244 becomes exactly `{"portal-partners": 2, "power-up-workshop": 6, "playhouse-cafe": 4, "room-rescue": 5, "tiny-train-team": 6}`.
- [ ] **Step 2: Run** `npm run db:reset && npm run test:db`. Expected: FAIL.
- [ ] **Step 3: Write the migration** with a header comment in the style of `20261125031140_power_up_workshop.sql`.
- [ ] **Step 4: Run** `npm run db:reset && npm run test:db && npx supabase db advisors --type security --fail-on warn`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(db): add the cafe, rescue and train game types`.

### Task 2: Playhouse Cafe

**Files:**
- Create: `shared/world/games/playhouse-cafe.ts`, `shared/world/games/playhouse-cafe.test.ts`, `shared/world/world-cafe.test.ts`
- Modify: `shared/contracts/realtime.ts`, `shared/contracts/realtime.test.ts`, `shared/world/games/index.ts`, `shared/world/games/index.test.ts`, `shared/world/config.ts`, `shared/world/index.ts`, `shared/client/world.ts` (`sessionOf`), `shared/world/test-helpers.ts`, `shared/world/world-workshop.test.ts` (board line only)

**Interfaces:**
- Contracts. `GAME_TYPES` gains `'playhouse-cafe'`. Replace the hand-written unions with a map, which Tasks 3 and 4 extend:
  ```ts
  export interface GameStateByType { 'portal-partners': PortalPartnersState; 'power-up-workshop': PowerUpWorkshopState; 'playhouse-cafe': PlayhouseCafeState }
  export type GameStatePayload = { [G in GameType]: { sessionId: string; revision: number; gameType: G; state: GameStateByType[G] } }[GameType];
  export type SessionSnapshot = { [G in GameType]: { sessionId: string; gameType: G } & GameStateByType[G] }[GameType];
  ```
  Add `PlayhouseCafeState`, `Dish` and `CafeItem` exactly as in Cafe §6, plus `PlayhouseCafeTarget` and `PLAYHOUSE_CAFE_TARGETS = ['salad','soup','board','stove','serve','bin']`. `sessionOf` in `shared/client/world.ts` becomes one expression with an `as SessionSnapshot` cast and a one-line comment.
- Module: `export const PLAYHOUSE_CAFE: GameModule<CafeState, CafeView>` and the point constants `CAFE_POINTS` (`salad` (-7,-5), `soup` (-3,-5), `board` (2,-5), `stove` (7,-5), `serve` (6,4), `bin` (-7,4)), `CAFE_FURNITURE` (Cafe §4 table), `PREP_MS = 2500`, `PREP_RADIUS = 2.4`, `CAFE_ORDERS = ['salad','soup','salad','soup']`. Internal state keeps `ids` (join order), `held`, `served`, `completed`, `prep: {dish, playerId, doneAt} | null`, `mistakes` and `feedback`. `requiredOrderPlayerId` is derived: when `completed === 3` and exactly one player has `served === 0`, it is that player's id; otherwise `null`.
- Config: `CAFE_ROOM: GameRoomConfig`, appended to `DEFAULT_WORLD_CONFIG.rooms`.
- Test helper (used by Tasks 3 and 4 too): `startGame(room: GameRoomConfig, count = 2): { tw: TestWorld; sid: string; state: object }` in `test-helpers.ts`. It admits players 1..count, walks 1 and 2 to `room.entrance`, joins, readies, returns the first `game.state` and clears.

Rules (`interact`, in check order):
- `salad` / `soup`: reserved for the teammate → "Your teammate must complete the last order."; hands full → "Your hands are full. Serve or use the clear station."; otherwise hold `raw-salad` / `raw-soup`, feedback "Carry ingredients to the board." / "Carry ingredients to the stove."
- `board` / `stove`: reserved → teammate message; not holding the matching raw item → "This station needs raw salad ingredients." / "…raw soup ingredients."; any preparation running → "Finish the current preparation first."; otherwise start, with `doneAt = now + 2500`. Feedback: "Preparing salad. Stay near the station." (or soup).
- `serve`: reserved → teammate message; not holding a prepared dish → "Bring a prepared dish to serve."; wrong dish → `mistakes` + 1, the dish stays held, feedback "Order needs prepared soup. Nothing served." (naming the current order's dish); right dish → `completed` + 1, `served` + 1, hands empty, "Order served!". At 4 → `end: 'win'`. When this serve makes the order reserved and the other player owns the running preparation, cancel it; their raw item stays held.
- `bin`: empty → "Your hands are already empty."; otherwise empty the hands, cancel only this player's preparation, "Hands empty."
- `afterMove(mover)`: when the mover owns the preparation and is more than 2.4 from its station → cancel, "Preparation cancelled. Stay by the station.", `stateChanged`.
- `tick`: when `now >= doneAt` → the owner holds the dish, `prep = null`, "Dish ready. Take it to the serving counter.", `stateChanged`.
- `checkMove`: `'reject'` if any sample on the path (steps of 0.1 or less) is strictly inside a furniture box; otherwise `'allow'`. There is no `onConnection` and no `speed` hook.
- `view`: Cafe §6; `preparation.remainingMs = max(0, doneAt - now)`. `score` = `completed`.

- [ ] **Step 1: Write the failing module tests** (`playhouse-cafe.test.ts`, with a hand-built `RoundView` helper as in `power-up-workshop.test.ts`):
  - the static config equals Global Constraints; `start` gives Cafe §8 check 1 (orders, `completedOrders` 0, empty hands, `served` 0, no preparation, `requiredOrderPlayerId` null, `mistakes` 0, `feedback` '').
  - each of the six targets at 2.0 is out of range; exactly 1.9 is in range.
  - every rejection message above, each leaving the state deep-equal to before.
  - the full loop: take → prepare → `tick` at `doneAt - 1` does nothing → `tick` at `doneAt` gives `held: 'salad'` → serve: `completedOrders` 1, `score` 1, every feedback text in order.
  - wrong dish: `ok: true`, `mistakes` 1, dish still held, order and score unchanged.
  - Review Focus 2: `afterMove` at 2.4 from the station keeps the preparation; at 2.41 it cancels with the cancel feedback and the raw item held; a later `tick` past `doneAt` changes nothing.
  - `bin` cancels only the caller's preparation: a player holding an item who is not preparing clears it, and the other player's preparation keeps running.
  - Review Focus 5: player A serves 3 orders while B prepares soup. The third serve sets `requiredOrderPlayerId` to B's id, so B's preparation survives (B is the reserved player). Mirror case: B served 0 and A is preparing at the transition → A's preparation is cancelled and A keeps `raw-*`. A then gets the teammate message on `salad`, `board` and `serve`; `bin` still works for A.
  - both players have served → `requiredOrderPlayerId` null, either may serve the 4th; the 4th serve returns `end: 'win'` and `score` 4.
  - `checkMove`: a path through the board's box is rejected; a path along the box edge (|dz| = 1.1) is allowed; a path from spawn to the serve front is allowed.
- [ ] **Step 2: Write the failing world tests** (`world-cafe.test.ts`, using `startGame(CAFE_ROOM)` and the default config):
  - `game.state` has `gameType: 'playhouse-cafe'` and `durationSeconds` 180; the board's cafe summary is named "Playhouse Cafe" and its score follows serves.
  - a scripted win (both players serve at least once) records `outcome: 'win'`, `score: 4`, `gameType: 'playhouse-cafe'`.
  - a wrong dish: the actor gets `request.accepted`, and both players get one `game.state` with `mistakes: 1` and the feedback in the same pass.
  - a disconnected player's preparation completes on `tick` (Cafe §7).
  - held win: three orders served, the 4th dish ready; the partner disconnects at 175 s and the 4th serve holds (`winHeldAt` set, no `game.finished`); at 185 s (past the time-out, within grace) still no `game.finished`; the partner returns → win, score 4.
  - time-out: a loss with the current score.
  - `world-workshop.test.ts`: the default board is now `['portal', 'workshop', 'cafe']`.
- [ ] **Step 3: Run** `npx vitest run shared/world/games/playhouse-cafe.test.ts shared/world/world-cafe.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** the contract types, module, registration and room.
- [ ] **Step 5: Run** `npm run typecheck && npm test && npm run test:runtime`. Expected: PASS, including `lobby-transcript.test.ts`.
- [ ] **Step 6: Commit** `feat(world): Playhouse Cafe module and room`.

### Task 3: Room Rescue

**Files:**
- Create: `shared/world/games/room-rescue.ts`, `shared/world/games/room-rescue.test.ts`, `shared/world/world-rescue.test.ts`
- Modify: the same registration files as Task 2

**Interfaces:**
- Contracts: `GAME_TYPES` and `GameStateByType` gain `room-rescue`; `CorrectionReason` gains `'sofaCarry'`; add `RescueSofa` and `RoomRescueState` exactly as in Rescue §6, `RoomRescueTarget`, and `ROOM_RESCUE_TARGETS` (`item-0`…`item-3`, `spot-0`…`spot-3`, `sofa`, `rotate-sofa`, `sofa-spot`).
- Module: `export const ROOM_RESCUE: GameModule<RescueState, RescueView>` and the constants `ITEM_POINTS[i] = (-7, 3i-5)`, `SPOT_POINTS[i] = (7, 3i-5)`, `SOFA_POINT = (-5, 0)`, `SOFA_SPOT = (5, 0)`, `LIFT_RADIUS = 2.7`, `LEADER_SPEED = 2.4`, `FOLLOW_OFFSET = 1.3`, `PATH_STEP = 0.12`. Export `blocked(x: number, z: number, hx: number, hz: number): boolean`, true where `|x| < hx + 0.25 && |z| + hz > 1.45`, or `|x| + hx > 10`, or `|z| + hz > 8`. Footprints: player (0.35, 0.35); sofa (2, 0.7) when horizontal, (0.7, 2) when vertical. The follower's place is leader + (-1.3, 0) when horizontal and leader + (0, -1.3) when vertical. The sofa is centred on the leader.

Rules (`interact`, in check order):
- `item-i`: range; sofa carried → "Place the sofa first."; placed → "That item is already placed."; the caller holds `i` → return it: hands empty, "Item returned."; the teammate holds `i` → "Your teammate is already carrying this item."; the caller holds another → "Place what you are carrying first."; otherwise pick up, "Carry it to the matching numbered outline."
- `spot-i`: range; carried → "Place the sofa first."; the caller does not hold `i` → "This outline belongs to item {i+1}."; otherwise place it, hands empty, "Item placed." Win when all four items and the sofa are placed.
- `sofa` (no 1.9 check): not at its source → "The sofa has already been lifted."; either player holds an item, or either is more than 2.7 from `SOFA_POINT` → "Both teammates need empty hands and must stand near the sofa."; otherwise carried, `leaderId` = caller, `vertical: true`, a `sofaCarry` override for the partner to the follower place, "Moving together. Turn the sofa to fit through the doorway." (Every lift position passes `blocked` for the vertical sofa, since both players are within 2.7 of (-5, 0).)
- `rotate-sofa` (no range): not the carried sofa's leader → "Only the sofa leader can do that."; `|x| < 2.3`, `|z| > 5.7`, or the turned footprint is `blocked` at the leader → "Move away from the wall before turning the sofa."; otherwise toggle `vertical`, override the follower to the new place, "Sofa turned."
- `sofa-spot`: not the leader → "Only the sofa leader can do that."; range; otherwise placed, "Sofa placed." Win check as for `spot-i`.
- `speed`: 2.4 for the leader of a carried sofa, otherwise 4.
- `checkMove`: the follower during a carry → `'ignore'`. Otherwise sample the path every 0.12 or less with the mover's footprint; `'reject'` if any sample is `blocked`.
- `afterMove(leader)` during a carry: one `sofaCarry` override for the follower. No `stateChanged`.
- `onConnection`: after any change, if carried and the leader is disconnected while the other player is connected → hand over. The new leader takes the old leader's position and the old leader takes the follower place (two `sofaCarry` overrides), with "Your teammate now leads the sofa." and `stateChanged`. Held items are kept.
- `score`: items placed + (sofa placed ? 1 : 0). `view`: Rescue §6.

- [ ] **Step 1: Write the failing module tests:**
  - static config (with `correctionReasons: ['sofaCarry']`); `start` gives Rescue §8 check 1.
  - each item and outline rejection, each leaving the state unchanged; return; the two players can't hold the same item; placing scores.
  - lift: fails with an item held, and with the partner at 2.8; succeeds at 2.7 with the partner override at leader + (0, -1.3). `sofa` again → "The sofa has already been lifted."
  - `blocked`: the vertical sofa is blocked at (0, 0); the horizontal sofa is free at (0, 0) and blocked at (0, 0.8); a player is free at (0, 1.0) and blocked at (0, 1.2); the arena edges.
  - `checkMove`: a vertical carry across x = 0 is rejected and the horizontal one at z = 0 is allowed; a follower move returns `'ignore'`; a player path from (-1, 4) to (1, 4) is rejected.
  - `rotate-sofa`: by the follower → the leader message; at x = 2.2 and at z = 5.8 → the wall message; where the turned footprint is `blocked` (leader at (-8.5, 0), vertical, turning horizontal) → the wall message; success toggles and moves the follower to leader + (-1.3, 0).
  - `sofa-spot`: follower and out-of-range rejections; success with four items placed → `end: 'win'`, `score` 5.
  - `speed`: 2.4 for the leader, 4 for the follower and when not carried.
  - Review Focus 4 (module half): the leader drops while the partner is connected → swap overrides and feedback; the old leader returns → `{}`; both drop, then the follower returns → handover; the leader returns first → `{}`.
- [ ] **Step 2: Write the failing world tests** (`world-rescue.test.ts`, `startGame(RESCUE_ROOM)`):
  - a scripted win: four items via the doorway (waypoints at z = 0), lift, rotate, carry through (0, 0) to (5, 0), place. The result is `win`, score 5, `room-rescue`, and the `onModuleError` list stays empty (every override inside the arena).
  - Review Focus 1: during the carry the follower sends 10 small moves (0.3 units, within budget) in all directions. No `player.corrected` reaches the follower, their position is unchanged, and after the next leader move the follower's `player.updated`/`player.corrected` (`sofaCarry`) puts them at the leader's offset.
  - the leader moving faster than 2.4 units/s is corrected with `rejected`.
  - Review Focus 4 (world half): the leader's connection drops mid-carry; the partner gets `player.corrected` `sofaCarry` to the old leader's position and `game.state` with the new `leaderId`. The new leader then moves the pair; the old leader returns; no further swap.
  - held win: the final placement while the partner is disconnected is held; on return → win.
  - `world-workshop.test.ts` board: `['portal', 'workshop', 'cafe', 'rescue']`.
- [ ] **Step 3: Run** the two new test files. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** `npm run typecheck && npm test && npm run test:runtime`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(world): Room Rescue module and room`.

### Task 4: Tiny Train Team

**Files:**
- Create: `shared/world/games/tiny-train-team.ts`, `shared/world/games/tiny-train-team.test.ts`, `shared/world/world-train.test.ts`
- Modify: the same registration files as Task 2

**Interfaces:**
- Contracts: `GAME_TYPES` and `GameStateByType` gain `tiny-train-team`; add `TinyTrainTeamState` exactly as in Train §6, `TinyTrainTeamTarget`, and `TINY_TRAIN_TEAM_TARGETS` (`rail-0`…`rail-5`, `supply`, `rotate-track`).
- Module: `export const TINY_TRAIN_TEAM: GameModule<TrainState, TrainView>` and the constants `RAIL_POINTS[n] = (3n - 6, 0)`, `SUPPLY_POINT = (-7, 6)`, `FIRST_ARRIVAL_MS = 35_000`, `SEGMENT_MS = 10_000`. Segment `n` is checked at `startedAt + 35 000 + 10 000·n`.

Rules (`interact`, in check order):
- `supply`: range; holding → "Place your rail first."; otherwise hold `'horizontal'`, "Match the rail to a numbered route marker."
- `rotate-track` (no range): empty → "Pick up a rail first."; otherwise toggle, "Rail turned: vertical." / "Rail turned: horizontal."
- `rail-n`: range; placed → "That rail is already placed."; empty → "Fetch a rail from the supply rack."; vertical → `mistakes` + 1, the rail stays held, "Turn the rail to match the horizontal route."; otherwise placed, hands empty, "Rail placed. Keep building ahead of the train."
- `tick`: while `trainStep < 6` and `now >= startedAt + 35 000 + 10 000·trainStep`: a missing segment → `end: 'loss'`; otherwise `trainStep` + 1. Reaching 6 → `end: 'win'`; any other advance → `stateChanged`. `interact` never wins.
- `onConnection(_, false)` while holding a rail → hands empty, "A rail went back to the supply.", `stateChanged`; otherwise `{}`.
- `checkMove` → `'allow'`. `score`: rails placed. `view`: Train §6.

- [ ] **Step 1: Write the failing module tests:**
  - static config; `start` gives Train §8 check 1.
  - range for `supply` and each `rail-n` (`rail-5` at (9, 0) is reachable inside halfX 9.6); `rotate-track` works from anywhere.
  - every rejection, each leaving the state unchanged; each player's orientation is independent (Train §8 check 4).
  - wrong orientation: `ok: true`, `mistakes` 1, rail still held, route and score unchanged.
  - `tick`: nothing before 35 000; at 34 999 with nothing placed, no loss; at 35 000 with segment 0 missing → `loss`; placed → `trainStep` 1 and `stateChanged`.
  - Review Focus 3: segments 0 and 2 placed, 1 missing, one `tick` at 60 000 → `loss`.
  - all six placed by 30 000 → no win until 85 000; one `tick` at 85 000 → `win`, `trainStep` 6, `score` 6.
  - disconnect with a rail → returned with the feedback; empty-handed or on return → `{}`.
- [ ] **Step 2: Write the failing world tests** (`world-train.test.ts`, `startGame(TRAIN_ROOM)`):
  - `durationSeconds` 120; a scripted build of all six rails, then `advanceBy` to 85 s → `win`, score 6, `tiny-train-team`.
  - a missing segment loses at its deadline with the current score.
  - a wrong orientation reaches both players in the same `game.state`, as in Task 2.
  - held win: player 2 disconnects at 80 s; at 85 s the round is held, not won; at 95 s (still within the 20 s grace) still no `game.finished`; player 2 returns → win, score 6.
  - a disconnected player's rail returns, and the partner's next `game.state` shows `rail: null` for them.
  - `world-workshop.test.ts` board: `['portal', 'workshop', 'cafe', 'rescue', 'train']`.
- [ ] **Step 3: Run** the two new test files. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** `npm run typecheck && npm test && npm run test:runtime`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(world): Tiny Train Team module and room`.

### Task 5: Integration: real runtime with two accounts

**Files:**
- Modify: `shared/test/world-contract-suite.ts` (export `playCafeToWin(a, b)` beside `playWorkshopToWin`), `shared/test/real.world.integration.test.ts`

**Interfaces:**
- Consumes: `CAFE_ROOM`, `RESCUE_ROOM`, `TRAIN_ROOM`, `CAFE_POINTS`, `walkTo`, `waitFor`, `record`. `playCafeToWin` alternates orders between the two players, so that both have served one before the last order.

- [ ] **Step 1: Write the tests** in `describe('real runtime: Cafe, Rescue and Train')`:
  - a Cafe win: in both histories as `playhouse-cafe`, `win`, score 4; `winsTotal` + 1 for both.
  - for each of `cafe`, `rescue` and `train`: `runtime.restart({ ROUND_MS: '3000' })`, join, ready, wait for the time-out → saved as `loss` with that `gameType` and score 0; restore the runtime in `finally`, as the Workshop loss test does.
- [ ] **Step 2: Run** `npm run db:reset && npm run test:integration`. Expected: PASS, including every existing scenario.
- [ ] **Step 3: Commit** `test: real-runtime results for Cafe, Rescue and Train`.

### Task 6: Contract, spec and design documents

**Files:**
- Modify: `doc/component-contract.md` (v0.15), `doc/initial-spec.md` (v0.11), `doc/specs/five-game-design.md` (v0.4)

- [ ] **Step 1: Component contract.** Intro and §9: no game interface is still open. §3: the game types list has all five. §5: a `game.interact` line for each new game's targets, its state type and the `sofaCarry` correction reason, pointing to each game's §4 and §6; the room IDs `cafe`, `rescue` and `train`. §6: all five games require exactly two players (drop "proposed"), and all keep running and cancel on expiry. Change History row for 11/28/2026, marked as needing Ryan's approval in the pull request.
- [ ] **Step 2: Initial spec.** §8: the server-design blocker is resolved for all five games (link the design); FR-08 now covers five approved designs. Change History row.
- [ ] **Step 3: Five-game design.** The status table shows "Server built" for the three games. Add the four plan decisions above to each game's §10 (check order, the handover on return, the Cafe furniture check, the integration scope). Change History row.
- [ ] **Step 4: Commit** `docs: contract v0.15 and spec for Cafe, Rescue and Train`.

### Task 7: Full verification and handover

- [ ] **Step 1: Full local suite**, as CI runs it: `npm run db:reset && npm run typecheck && npm run test:frontend && npm test && npm run test:runtime && npm run test:db && npm run test:integration && npx supabase db advisors --type security --fail-on warn`. Expected: all PASS.
- [ ] **Step 2: Guards:** `git diff dev -- shared/world/__snapshots__/ shared/world/lobby-transcript.test.ts shared/world/world.ts shared/world/movement.ts shared/world/games/types.ts frontend/` prints nothing. `grep -rn "cloudflare\|supabase\|document\.\|window\.\|from 'node:" shared/world/` prints nothing. `npm run build:frontend` succeeds.
- [ ] **Step 3: Hand over** for Adam to push and open the pull request. The description lists the checks run, the four plan decisions for Ryan to confirm, and asks Ryan to:
  - approve contract v0.15 and design v0.4;
  - add live views for `cafe`, `rescue` and `train` (`supportsOnlineRoom` and scenes), including Rescue's follower interpolation without prediction (Rescue §5) and the Train interpolated from `startedAt` (Train §10).
- [ ] **Step 4: Adam's hosted checklist** (manual, after approval; not done by agents): apply the migration to hosted dev, deploy the dev Worker straight after, check that the board lists five rooms, and play one Portal Partners round to a saved win.
