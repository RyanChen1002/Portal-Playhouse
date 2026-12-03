# Local Playhouse: games and courtyard

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.4 | 12/02/2026 | Consolidated the completed prototype checklist and linked current controls, game rules, and production verification. |
| 0.3 | 11/16/2026 | Completed local games and checks (0.2); added five direct-entry rooms, then redesigned them around a furnished courtyard. Fixed dismiss/escape controls and consolidated the two local plans here. |
| 0.1 | 11/15/2026 | Defined local-only playable versions of the five proposed games, controls, backend boundaries, and verification tasks. |

## Completed practice prototype

This plan records the November 15–16, 2026 build of the five offline practice games and courtyard. For current controls and setup, see the [frontend guide](../../../frontend/README.md). For online rules and production test results, see the [five-game design](../../specs/five-game-design.md) and [production deployment plan](../2026-11-29-production-ui-handoff.md).

- [x] Build offline practice for Portal Partners, Playhouse Cafe, Room Rescue, Tiny Train Team, and Power-Up Workshop.
- [x] Arrange the five game rooms around a furnished courtyard with direct entry, readable rules, and a return path to the lobby.
- [x] Reuse the original 3D characters and separate practice game rules from scene rendering.
- [x] Add keyboard controls, help, pause, retry, and in-memory practice results. One player controls both teammates, and practice history clears on reload.
- [x] Verify game rules and doorway behavior in tests and in the browser.

## Original verification

On 11/16/2026, 13 game and doorway tests, 99 backend unit tests, and TypeScript checks passed. Local browser checks covered wins in all five practice games, a missing-track loss in Tiny Train Team, movement, door entry, rules dismissal, pause, restart, and return to the lobby.

All five games later gained online two-player play. Online results are saved to players’ accounts, and offline practice retains its own temporary history.
