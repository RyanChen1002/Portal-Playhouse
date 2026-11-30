# Portal Playhouse — Frontend Design and Build Roadmap

**Version:** 0.9

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.9 | 11/29/2026 | Clarified which notes describe the original preview. Earlier that day (0.5–0.8): updated the midpoint notes, recorded production verification, and replaced the draft checklist with verified work. |
| 0.4 | 11/15/2026 | Recorded merged PR #18 and remaining frontend integration; flagged research-only Cloudflare proposal and grid versus smooth movement assumptions. Updated authorization to publish the preview for review. |
| 0.3 | 11/13/2026 | Recorded Ryan's selection of the existing 20 original characters and their avatar IDs; clarified artwork and licensing direction. |
| 0.2 | 11/12/2026 | Expanded the original local 3D preview plan (0.1) into a frontend roadmap with current draft progress, remaining work, decisions, acceptance checks, and a reusable task template. |

## 1. Purpose and how to use this plan

Build a welcoming, modern, walkable 3D playhouse where players sign in, choose a character, meet in a lobby, enter rooms, and play together. Gather is a reference for connected spaces and readable room information. Ryan selected 3D, a welcome/login-first flow, original storybook characters, and more modern furniture for the local draft.

This is a planning checklist, not a claim that the product is finished or that every visual choice is approved. The [initial spec](../initial-spec.md) owns requirements; the [component contract](../component-contract.md) owns shared interfaces. Read those plus [governance](../governance.md), [development rules](../development-rules.md), and [AGENTS.md](../../AGENTS.md) before implementing a task. The [frontend README](../../frontend/README.md) explains how to run the current draft.

- Checked items have implementation or verification evidence in the linked pull requests and test runs.
- The production plan tracks remaining release checks. The initial spec retains the full acceptance criteria.
- Record evidence before marking verification complete. Visual approval and technical verification are separate.
- Add new ideas to section 7. Changes to scope or shared interfaces need Ryan and Adam's agreement and updates to the source documents.
- Turn any remaining approved work into small tasks before coding.

**Status on 11/29/2026:** All five online rooms are live in production. Each game completed a two-player round and saved the result for both accounts. See the [multiplayer plan](2026-11-28-frontend-multiplayer-handoff.md) for dev testing and the [production plan](2026-11-29-production-ui-handoff.md) for release verification.


### Character roster

Ryan selected these existing local-preview characters on 11/13/2026. They are original procedural 3D models built in [world.js](../../frontend/world.js), with portraits rendered from the same models. Keep their existing avatar IDs when connecting profiles to the backend. Final production polish and verification remain separate tasks.

| Avatar ID | Character |
| --- | --- |
| avatar-01 | Ember Fox |
| avatar-02 | Cloud Scout |
| avatar-03 | Violet Mage |
| avatar-04 | Fern Keeper |
| avatar-05 | Rose Ranger |
| avatar-06 | River Sprite |
| avatar-07 | Acorn Knight |
| avatar-08 | Moon Explorer |
| avatar-09 | Sunbeam Cub |
| avatar-10 | Berry Bard |
| avatar-11 | Copper Fox |
| avatar-12 | Frost Scout |
| avatar-13 | Twilight Mage |
| avatar-14 | Moss Keeper |
| avatar-15 | Peach Ranger |
| avatar-16 | Lagoon Sprite |
| avatar-17 | Oak Knight |
| avatar-18 | Star Explorer |
| avatar-19 | Honey Cub |
| avatar-20 | Plum Bard |

Use original character designs, names, clothing, and accessories. Any future third-party assets must have documented permission and required notices. Keep the bundled Three.js license.

## 2. Original preview baseline (11/12/2026)

| Area | What the original preview had | What was missing at the time |
| --- | --- | --- |
| Welcome | Welcome page, fake login, demo entry | Real registration, authentication, session recovery |
| Characters | 20 procedural 3D choices, matching portraits, walking and idle animation | Final artwork review, persistent selection, complete identity/nameplate synchronization |
| World | Furnished 3D map, perspective follow camera, zoom, keyboard movement | Final map, exhaustive collision/camera testing, performance targets |
| Rooms | Sample room boards in the scene, detail panel, entry/return, ready toggle | Real membership, synchronized readiness, live board updates |
| Results | Empty history view | Played games, saved results, real win totals |
| Services | Local HTTP preview and vendored Three.js | Shared-client integration, multiplayer transport, Vercel configuration |

Browser checks already performed during development: welcome-to-world flow; 20 unique loaded character portraits; selection reflected in profile portrait; keyboard movement changes position; sample room admission/return changes location; locked/full requests retain prior membership; local asset requests succeed. JavaScript syntax and editor diagnostics were checked. These are ad hoc local checks, not a maintained regression suite or proof of AC-01 through AC-08.

The original preview checks covered sample data and basic controls. Sections 4–6 record the later verification and link to the detailed results.

## 3. Design decisions and handoff

| Decision | Current direction | Who decides / what to record |
| --- | --- | --- |
| Visual direction | Modern, warm 3D spaces; original characters; Gather-inspired layout | Ryan: approved screenshots and remaining changes |
| Camera and movement | Follow camera, zoom, WASD/arrows, and Enter or K at room entrances | See the frontend README for controls and the component contract for movement messages |
| Room layout | Five two-player rooms around a shared courtyard | Both: actual room count, names, capacity configuration, entry behavior |
| First mini-game | All five cooperative games are defined in the [five-game design](../specs/five-game-design.md) | Both: rules, controls, scoring, win/loss, replay |
| Production frontend structure | Static ES modules and Three.js, with esbuild bundling the shared client | Both: framework/build setup and shared TypeScript-client integration |
| Authentication | Email/password sign-up and sign-in are implemented through the shared client | Merged through PR #18; connect frontend screens through the shared client |
| Disconnects | The [component contract](../component-contract.md) defines the grace period and cancellation behavior | Both: grace period, slot retention, reconnect and retry behavior |
| Device/performance targets | Desktop keyboard first | Both: supported browsers, minimum test hardware, measurable performance goals |
| Timeline and handoff | Dates and midpoint swap features TBD | Both: milestone dates, swap tasks, class-access deadline |

## 4. Completed frontend work

- [x] Build the welcome screen and original 20-character picker. The original preview check confirmed all 20 portraits loaded and the selected avatar appeared in the profile.
- [x] Build the furnished 3D lobby, five room entrances, and keyboard controls. Browser checks covered walking, game entry, and returning to the lobby.
- [x] Add real registration and sign-in through the shared client. Two production accounts were created through the UI and entered the online lobby.
- [x] Keep separate development and production services. The official Vercel hostname uses production Supabase and Cloudflare. The local preview uses the development services.
- [x] Connect all five games to the shared runtime and display the server's room, readiness, and round state. Two accounts finished a winning round in every production room.
- [x] Show saved game results. Both production accounts had a saved win for each game in their history.
- [x] Check keyboard movement, Help dismissal with Escape, exit confirmation, and return to the lobby in all five production practice rooms.
- [x] Reduce repeated room-sign drawing and smooth teammate movement. See the [frontend UI handoff](2026-11-26-frontend-ui-handoff.md) and [multiplayer plan](2026-11-28-frontend-multiplayer-handoff.md) for measurements.
- [x] Test production reconnects and invalid actions in all five games. The [production plan](2026-11-29-production-ui-handoff.md) records the cancellation cases and remaining checks.

## 5. Current handoff

- [PR #34](https://github.com/RyanChen1002/Portal-Playhouse/pull/34) completed peer review for the lobby and game UI.
- [PR #41](https://github.com/RyanChen1002/Portal-Playhouse/pull/41) merged the last three online game rooms and movement improvements into dev.
- [PR #42](https://github.com/RyanChen1002/Portal-Playhouse/pull/42) merged into main. Production signup, online wins, and saved win results passed for two accounts across all five games. The [production plan](2026-11-29-production-ui-handoff.md) records reconnects, rejected invalid actions, and cancellation checks.

### Midpoint component swap

- **Adam taking over frontend work:** Read the [frontend multiplayer plan](2026-11-28-frontend-multiplayer-handoff.md) and [local preview instructions](../../frontend/README.md). Start in [live.js](../../frontend/live.js) for online room flow, [live-state.js](../../frontend/live-state.js) for translating server state into the UI, and [scene.js](../../frontend/games/scene.js) for 3D rendering. Run `npm run test:frontend` for frontend and build checks.
- **Ryan taking over backend work:** Start with the [three-game backend plan](2026-11-28-three-games-backend.md), [game modules](../../shared/world/games), and [component contract](../component-contract.md). Run `npm test` for game and shared-code tests and `npm run typecheck` for the shared and runtime TypeScript checks.
- [ ] Each partner makes one small change in the other's component and records how long it took to understand the code and where the spec or contract was unclear. Update the contract change history if the swap requires a contract change.
- [ ] Prepare one team submission with links to the swap PRs or release, a passing CI run on `main`, and a 300–500 word write-up. Use the actual swap results for the report.

## 6. Verification record

Use actual observations; leave unknowns blank. A screenshot verifies appearance, not multiplayer correctness.

| Date | Task / scenario | Environment | Result and evidence | Remaining issue |
| --- | --- | --- | --- | --- |
| 11/12/2026 | Local preview smoke checks | Local browser, sample data | Welcome flow, 20 portraits, selection, movement, room entry/exit, rejection, and asset loading checked during development; see section 2 for limits | Full regression, accessibility, performance, and backend integration not yet verified |

## 7. Ideas and changes for later

| Idea | Why it helps the player | Required now or later? | Decision / next step |
| --- | --- | --- | --- |
| Add your next UI idea here | Describe the player benefit | Undecided | Discuss before implementation |

Voice/video, extra games, public matchmaking, complex avatar customization, world editing, and in-room spectators remain outside the current first-release scope. Use the [future-features list](../future-features.md) for deferred product features; this roadmap does not bring them into scope.
