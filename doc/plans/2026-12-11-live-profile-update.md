# Live Profile Update Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 12/11/2026 | Initial plan to fix tester feedback: a saved avatar change was not visible to other players online. After review: removed the pull-request task (commit, but push only after the fix is built and tested) and added the check that a changed avatar never double-counts the player. During Task 1: `connectWorld()` returns the open connection, so calling it again cannot reconnect; Adam chose to have the shared client reconnect an open connection after a successful `updateMe` (new Task 2), and the frontend task now only redraws changed avatars (Task 3). After the final review: a profile save during a rejoin triggers one more rejoin, so quick successive saves all reach other players; recorded Adam's decisions on review items left as they are (see Decisions). |

**Goal:** When a player changes their avatar or display name while online, other players see the change.

**Problem:** Saving a profile updates only Supabase. The World keeps the player's card from their first admission. A takeover or a return within the grace reuses that old card, even though the runtime reads the fresh profile on every connection. The lobby view also builds each other player's model once and never rebuilds it.

**Architecture:** `World.admit` stores the fresh card when the player is already present and announces a change with existing messages (`player.joined` to the location, `room.updated` to everyone when the player is in a game room). After a successful `updateMe`, the shared client reconnects an open world connection on a new socket, so the server re-reads the profile through the takeover path; the connection object and its subscriptions stay the same. The frontend redraws a lobby peer whose avatar changed. No new message types, public API, database changes or runtime changes are needed; the mock picks up both fixes through the shared World and shared connection code.

**Tech Stack:** TypeScript (shared World engine, Vitest), static ES modules with Three.js (frontend).

**Spec:** [Component contract](../component-contract.md) v0.16, §5 message table and client note "Profile changes" (revised 12/11/2026 for the client-side reconnect); [runtime design](../specs/2026-11-17-runtime-transport-design.md) §5.2 step 4 ("Profile changes take effect on the next connection").

## Global Constraints

- No new message types or wire fields. `player.joined {player, revision}` and `room.updated {room}` keep their shapes.
- Nothing extra is sent when the card is unchanged (the existing `takeover` and `takeover inside a room keeps the room` tests assert that the roommate receives nothing).
- The new connection's first message is still `world.snapshot`; `connectWorld()` resolves on it.
- The reconnect after `updateMe` is internal to the shared client: no new method on the public `WorldConnection` interface.
- Other players see no disconnect: the new socket is admitted (server takeover path) before the old socket is closed.
- Ownership: Tasks 1–2 are backend/shared (Adam). Task 3 is frontend (Ryan's area), so it must be reviewed by Ryan in the PR.

## Review Focus

0. **A changed avatar must not double-count the player.** Two players online, one changes avatar: still two players in the world, the lobby and any room. The server re-sends `player.joined` for a player already present, so every count must treat it as a replacement: the World's slot count (`slotsUsed()`), its room membership, the shared client's `room.players` (it already replaces by `id`, [shared/client/world.ts:676-682](../../shared/client/world.ts#L676-L682)), the board's `players`, and the frontend's lobby occupancy label and peer models. Covered by count assertions in the Task 1 tests and the Task 2 contract test, and by the manual check in Task 3.
1. **Saving with no change while online** reconnects but sends peers nothing. Covered by the existing takeover tests (Task 1).
2. **Saving while in a game room, including mid-round**: the takeover keeps the room, position and running round, as it does today. The game stage already rebuilds when `avatarId` or `name` changes ([frontend/live.js:761](../../frontend/live.js#L761)). Covered by the manual check in Task 3.
3. **A rejected save** (for example, a taken display name) must not reconnect. Covered by the contract test `a rejected profile update does not reconnect` (Task 2).
4. **Saving while the connection is `reconnecting` or `closed`** must not open a second socket. The rejoin runs only when the state is `connected`; otherwise the next automatic reconnect picks up the new profile. Covered by a client unit test (Task 2).
5. **The rejoin's new socket failing** (for example, 4503) must fall back to the normal retry schedule and must not leave the old socket open. Covered by a client unit test (Task 2).

---

### Task 1: World stores and announces a changed profile on re-admission

**Files:**
- Modify: `shared/world/world.ts:161-185` (`admit`, the branch for a player already present)
- Test: `shared/world/world.test.ts` (three tests added after `takeover inside a room keeps the room`)

**Interfaces:**
- Produces: no API change. `World.admit(conn, player)` now replaces `existing.card` with `player` when the display name or avatar differs, and announces it. Task 2 relies on this through the takeover path.

The tests are already written on this branch and fail on `dev`:

- `takeover with a changed avatar updates the player for the location`: the roommate receives exactly one message, `player.joined` with `avatarId: 'avatar-07'`. The new connection receives only `world.snapshot`, whose room shows the new avatar at the same revision as that `player.joined`. Still 2 slots used and 2 players in the lobby, with `p1` once.
- `takeover in a game room with a changed name updates the board after the snapshot`: the new connection receives `['world.snapshot', 'room.updated']` in that order. Lobby players receive no `player.joined` and one `room.updated` whose players are `[{...card(1), displayName: 'Renamed'}]`.
- `return within the grace with a changed avatar updates the player for the location`: after `connectionLost` and a 1 s wait, the roommate receives `player.connection {connected: true}` and one `player.joined` with `avatar-07`.

- [x] **Step 1: Confirm the tests fail** (3 failed on `dev`)

- [x] **Step 2: Implement in `World.admit`'s existing-player branch**

Order matters, because a client drops events that arrive before its first snapshot:
1. After taking over the connection, compare `existing.card.displayName` and `existing.card.avatarId` with `player`. If either differs, set `existing.card = { ...player }`, increment the room's `revision`, and send `player.joined { player: presence(existing), revision }` to the room, excluding the player (`this.toRoom(room, ..., existing.card.id)`).
2. Keep the existing `announceConnection` / `world.snapshot` / `notifyConnection` / `maybeStartRound` sequence.
3. After the snapshot is sent, if the card changed and `room.config` is set (a game room), call `this.broadcastBoard(room)`.

- [ ] **Step 3: Run the tests**

Run: `npx vitest run --project unit shared/world && npm run typecheck`
Expected: all World tests pass, including the 3 new ones and the existing takeover tests; the typecheck is clean. (The full `npm test` still has Task 2's contract test failing until Task 2.)

- [ ] **Step 4: Commit**

```bash
git add shared/world/world.ts shared/world/world.test.ts
git commit -m "fix: apply profile changes when a player reconnects to the world"
```

### Task 2: The shared client reconnects an open world connection after a successful profile update

**Files:**
- Modify: `shared/client/world.ts` (the `Connection` class and `openWorldConnection`'s return type)
- Modify: `shared/client/index.ts` (`updateMe`, about line 285)
- Modify: `shared/mocks/index.ts` (the mock's `updateMe`, about line 219)
- Test: `shared/client/world.test.ts` (unit tests for the rejoin)
- Test: `shared/test/world-contract-suite.ts` (already written, uncommitted: `a saved avatar change reaches other players without a visible disconnect` fails; `a rejected profile update does not reconnect` passes and guards against reconnecting on failure)

**Interfaces:**
- Consumes: Task 1 (a takeover with a changed card sends `player.joined` and the fresh snapshot).
- Produces: an internal `rejoin(): void` on the connection that `openWorldConnection` returns. Export `interface ClientWorldConnection extends WorldConnection { rejoin(): void }` from `shared/client/world.ts`, make `openWorldConnection` return `Promise<Result<ClientWorldConnection>>`, and type the `world` variables in `shared/client/index.ts` and `shared/mocks/index.ts` with it. Do not add `rejoin` to the public `WorldConnection` interface in `shared/contracts/`.

- [ ] **Step 1: Write the failing unit tests in `shared/client/world.test.ts`** (follow that file's fake-socket helpers)

- `rejoin opens a new socket, authenticates, and closes the old one only after the new snapshot`: while `connected`, `rejoin()` opens a second socket that sends `auth`; the first socket is not closed until the second receives `world.snapshot`; states go `reconnecting` then `connected`; `closeReason` stays `null`; a `session.replaced` close of the old socket afterwards changes nothing.
- `rejoin does nothing unless connected`: during `reconnecting` (after an abnormal close) and after `closed`, `rejoin()` opens no socket.
- `a failed rejoin falls back to the retry schedule`: if the new socket closes with 4503 before its snapshot, the old socket is closed, and the connection retries on the existing schedule (state `reconnecting`, next attempt after 500 ms).

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run --project unit shared/client/world.test.ts shared/test/mock.world.contract.test.ts`
Expected: the 3 new unit tests and `a saved avatar change reaches other players without a visible disconnect` fail.

- [ ] **Step 3: Implement `rejoin()` in `Connection`**

Only when the state is `connected`: keep the current socket but detach its handlers without closing it (hold it as the socket being replaced), clear the per-socket state the way `dropped` does (timers, held move, pending requests failed), set `reconnecting`, and start a new `attempt()`. When the new socket's `world.snapshot` arrives, close the replaced socket with the normal code. Close it too in `finish()` and when the new attempt drops before admission (the existing `dropped` path then retries). The server's takeover closes the old socket with `session.replaced`; because it is detached, that close is ignored.

- [ ] **Step 4: Call it from `updateMe`**

In `shared/client/index.ts` and `shared/mocks/index.ts`, after `updateMe` has a successful profile and before returning it: `if (world?.state === 'connected') world.rejoin();` (not awaited). Failed updates return before this.

- [ ] **Step 5: Run the tests**

Run: `npm test && npm run typecheck`
Expected: all unit tests pass, including the 3 new client tests and both new contract tests against the mock; the typecheck is clean.

- [ ] **Step 6: Run the real contract suite**

Run: `npm run db:start` (if not running), then `npm run test:integration`
Expected: all pass, including `world contract: real > a saved avatar change reaches other players without a visible disconnect` and `world contract: real > a rejected profile update does not reconnect`.

- [ ] **Step 7: Commit**

```bash
git add shared/client/world.ts shared/client/index.ts shared/mocks/index.ts shared/client/world.test.ts shared/test/world-contract-suite.ts
git commit -m "fix: reconnect the world connection after a profile update"
```

### Task 3: Frontend redraws other players whose avatar changed

**Files:**
- Modify: `frontend/world.js:73` (lobby peer models)

**Interfaces:**
- Consumes: Task 2. After a save, the player's own connection reconnects by itself and emits a fresh snapshot through the existing `onConnectionState` / `world.snapshot` handlers in `frontend/live.js`, so `frontend/live.js` needs no change. Other players' clients receive `player.joined`, which the shared client applies to `room.players` by `id`.

- [ ] **Step 1: Redraw a lobby peer whose avatar changed**

In `frontend/world.js:73`, store `avatarId` on each peer entry. When a peer's `p.avatarId` differs from the stored one, remove and dispose of its mesh as line 72 does, build `character(Number(p.avatarId.slice(-2)) - 1)` at the mesh's current position and rotation, and store the new `avatarId`. The lobby shows no names on characters, so only the avatar needs this. The game stage already rebuilds on `avatarId` or `name` changes ([frontend/live.js:761](../../frontend/live.js#L761)).

- [ ] **Step 2: Run the automated checks**

Run: `npm run test:frontend && npm run build:frontend`
Expected: all pass; the build succeeds.

- [ ] **Step 3: Check by hand with two browsers**

Use the local stack (`npm run db:start`, `npm run runtime:dev`, `node tools/preview-server.cjs`, with the browser client set to local URLs per the README), or hosted dev. Use two separate browser profiles (not two tabs), each signed in to a different dev account.
- Both in the lobby: A changes avatar on "My character" and saves. B sees A's character change in place, with no second copy of A left behind; A keeps their position; neither sees "Connection ended"; the occupancy label still reads 2 players for both.
- A saves without changing anything: B sees no change and no flicker.
- A tries a display name taken by B: the error shows and A stays connected without reconnecting.
- Both in the Portal Partners room, mid-round: A changes avatar. The round continues, and B's game stage shows A's new character.
- A third player in the lobby sees the board's player list update after a game-room player renames.

- [ ] **Step 4: Commit**

```bash
git add frontend/world.js
git commit -m "fix: show other players' avatar changes in the online world"
```

## After the tasks

Commit on `fix/live-profile-update`, but do not push until the fix is built and tested (Task 1 Step 3, Task 2 Steps 5–6, Task 3 Steps 2–3). Opening the PR is a separate step after that.

## Decisions

Items raised in review and deliberately left as they are, decided by Adam on 12/11/2026:

- **Repeated character-building code in `frontend/world.js:73`.** The avatar-change branch and the new-player branch each build the character with the same expression, and the remove-and-dispose step also appears on lines 66 and 72. Kept as is: the change stays to one line of the frontend file, in its existing style, and a helper would add no behaviour.
- **Leaving within the moment after a save.** While a rejoin is swapping sockets (a few hundred milliseconds), `leaveWorld()` closes both sockets without sending `world.leave`, so the server applies the 20-second grace: other players see a disconnect, the slot stays held, and a running round is cancelled at grace expiry instead of immediately. Kept as is: leaving during any ordinary reconnect already behaves this way, the window is tiny, and nothing is lost or double-counted.
- **Every successful save reconnects, including a save with no change.** Other players see nothing; the saver sees `reconnecting` briefly.
- **A save that completes while the first world connection is still opening** does not trigger a rejoin. The current frontend saves before it connects, so this cannot happen today.

