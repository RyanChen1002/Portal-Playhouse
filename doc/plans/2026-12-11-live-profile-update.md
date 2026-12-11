# Live Profile Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 12/11/2026 | Initial plan to fix tester feedback: a saved avatar change was not visible to other players online. After review: removed the pull-request task (commit, but push only after the fix is built and tested) and added the check that a changed avatar never double-counts the player. |

**Goal:** When a player changes their avatar or display name while online, other players see the change.

**Problem:** Saving a profile updates only Supabase. The World keeps the player's card from their first admission. A takeover or a return within the grace reuses that old card, even though the runtime reads the fresh profile on every connection. The lobby view also builds each other player's model once and never rebuilds it.

**Architecture:** `World.admit` stores the fresh card when the player is already present and announces a change with existing messages (`player.joined` to the location, `room.updated` to everyone when the player is in a game room). The frontend reconnects after saving a profile while online, and redraws a lobby peer whose avatar changed. No new message types, database changes or runtime changes are needed; the mock picks up the fix through the shared World.

**Tech Stack:** TypeScript (shared World engine, Vitest), static ES modules with Three.js (frontend).

**Spec:** [Component contract](../component-contract.md) v0.16, §5 message table and client note "Profile changes"; [runtime design](../specs/2026-11-17-runtime-transport-design.md) §5.2 step 4 ("Profile changes take effect on the next connection").

## Global Constraints

- No new message types or wire fields. `player.joined {player, revision}` and `room.updated {room}` keep their shapes.
- Nothing extra is sent when the card is unchanged (the existing `takeover` and `takeover inside a room keeps the room` tests assert that the roommate receives nothing).
- The new connection's first message is still `world.snapshot`; `connectWorld()` resolves on it.
- Ownership: Task 1 is backend (Adam). Task 2 is frontend (Ryan's area), so it must be reviewed by Ryan in the PR.

## Review Focus

0. **A changed avatar must not double-count the player.** Two players online, one changes avatar: still two players in the world, the lobby and any room. The server re-sends `player.joined` for a player already present, so every count must treat it as a replacement: the World's slot count (`slotsUsed()`), its room membership, the shared client's `room.players` (it already replaces by `id`, [shared/client/world.ts:676-682](../../shared/client/world.ts#L676-L682)), the board's `players`, and the frontend's lobby occupancy label and peer models. Covered by count assertions in the Task 1 tests and by the manual check in Task 2.
1. **Saving with no change while online** reconnects but sends peers nothing. Covered by the existing takeover tests (Task 1).
2. **Saving while in a game room, including mid-round**: the takeover keeps the room, position and running round, as it does today. The game stage already rebuilds when `avatarId` or `name` changes ([frontend/live.js:761](../../frontend/live.js#L761)). Covered by the manual check in Task 2.
3. **A rejected save** (for example, a taken display name) must not reconnect. Covered by the manual check in Task 2.
4. **Saving while the connection is closed or reconnecting** must not open a second connection. Task 2 reconnects only when `connection?.state === 'connected'`.
5. **The old connection closing as `replaced`** must not show the "Connection ended" message. `connect()` unsubscribes the old handlers first, as the existing Enter flow does. Covered by the manual check in Task 2.

---

### Task 1: World stores and announces a changed profile on re-admission

**Files:**
- Modify: `shared/world/world.ts:161-185` (`admit`, the branch for a player already present)
- Test: `shared/world/world.test.ts` (three tests added after `takeover inside a room keeps the room`)
- Test: `shared/test/world-contract-suite.ts` (`a saved avatar change reaches other players after reconnecting`; runs against the mock in `npm test` and the real runtime in `npm run test:integration`)

**Interfaces:**
- Produces: no API change. `World.admit(conn, player)` now replaces `existing.card` with `player` when the display name or avatar differs, and announces it.

The tests are already written on this branch and fail on `dev`:

- `takeover with a changed avatar updates the player for the location`: the roommate receives exactly one message, `player.joined` with `avatarId: 'avatar-07'`. The new connection receives only `world.snapshot`, whose room shows the new avatar at the same revision as that `player.joined`. Still 2 slots used and 2 players in the lobby, with `p1` once.
- `takeover in a game room with a changed name updates the board after the snapshot`: the new connection receives `['world.snapshot', 'room.updated']` in that order. Lobby players receive no `player.joined` and one `room.updated` whose players are `[{...card(1), displayName: 'Renamed'}]`.
- `return within the grace with a changed avatar updates the player for the location`: after `connectionLost` and a 1 s wait, the roommate receives `player.connection {connected: true}` and one `player.joined` with `avatar-07`.
- Contract suite: after `updateMe({avatarId})` and a second `connectWorld()` on the same client, the new connection's snapshot and the other player's snapshot show the new avatar, the other player's room still has the same number of players with the changer listed once, and the old connection closes with `closeReason: 'replaced'`.

- [ ] **Step 1: Confirm the tests fail**

Run: `npx vitest run --project unit shared/world/world.test.ts shared/test/mock.world.contract.test.ts`
Expected: 4 failed (the 3 World tests and the mock contract test), 25 passed.

- [ ] **Step 2: Implement in `World.admit`'s existing-player branch**

Order matters, because a client drops events that arrive before its first snapshot:
1. After taking over the connection, compare `existing.card.displayName` and `existing.card.avatarId` with `player`. If either differs, set `existing.card = { ...player }`, increment the room's `revision`, and send `player.joined { player: presence(existing), revision }` to the room, excluding the player (`this.toRoom(room, ..., existing.card.id)`).
2. Keep the existing `announceConnection` / `world.snapshot` / `notifyConnection` / `maybeStartRound` sequence.
3. After the snapshot is sent, if the card changed and `room.config` is set (a game room), call `this.broadcastBoard(room)`.

- [ ] **Step 3: Run the tests**

Run: `npm test && npm run typecheck`
Expected: all unit tests pass, including the 4 new ones and the existing takeover tests; the typecheck is clean.

- [ ] **Step 4: Run the real contract suite**

Run: `npm run db:start` (if not running), then `npm run test:integration`
Expected: all pass, including `world contract: real > a saved avatar change reaches other players after reconnecting`.

- [ ] **Step 5: Commit**

```bash
git add shared/world/world.ts shared/world/world.test.ts shared/test/world-contract-suite.ts
git commit -m "fix: apply profile changes when a player reconnects to the world"
```

### Task 2: Frontend reconnects after saving and redraws changed peers

**Files:**
- Modify: `frontend/live.js:380-396` (the online `#profile-form` submit handler)
- Modify: `frontend/world.js:73` (lobby peer models)

**Interfaces:**
- Consumes: Task 1's behavior; existing `connect()` in `frontend/live.js:232` and `character(index)` in `frontend/world.js`.

- [ ] **Step 1: Reconnect after a successful save**

In the online `#profile-form` handler, after `updateProfile(...)` succeeds and before "Profile saved." is shown: if `connection?.state === "connected"`, `await connect()`. A rejected save throws before this, so it never reconnects.

- [ ] **Step 2: Redraw a lobby peer whose avatar changed**

In `frontend/world.js:73`, store `avatarId` on each peer entry. When a peer's `p.avatarId` differs from the stored one, remove and dispose of its mesh as line 72 does, build `character(Number(p.avatarId.slice(-2)) - 1)` at the mesh's current position and rotation, and store the new `avatarId`. The lobby shows no names on characters, so only the avatar needs this.

- [ ] **Step 3: Run the automated checks**

Run: `npm run test:frontend && npm run build:frontend`
Expected: all pass; the build succeeds.

- [ ] **Step 4: Check by hand with two browsers**

Use the local stack (`npm run db:start`, `npm run runtime:dev`, `node tools/preview-server.cjs`, with the browser client set to local URLs per the README), or hosted dev. Use two separate browser profiles (not two tabs), each signed in to a different dev account.
- Both in the lobby: A changes avatar on "My character" and saves. B sees A's character change in place, with no second copy of A left behind; A keeps their position; neither sees "Connection ended"; the occupancy label still reads 2 players for both.
- A saves without changing anything: B sees no change and no flicker.
- A tries a display name taken by B: the error shows and A stays connected without reconnecting.
- Both in the Portal Partners room, mid-round: A changes avatar. The round continues, and B's game stage shows A's new character.
- A third player in the lobby sees the board's player list update after a game-room player renames.

- [ ] **Step 5: Commit**

```bash
git add frontend/live.js frontend/world.js
git commit -m "fix: show other players' avatar changes in the online world"
```

## After the tasks

Commit on `fix/live-profile-update`, but do not push until the fix is built and tested (Task 1 Steps 3–4 and Task 2 Steps 3–4 done). Opening the PR is a separate step after that.
