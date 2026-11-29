# Frontend Multiplayer Integration Plan

**Version:** 0.4

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.4 | 11/29/2026 | Linked production reconnect and cancellation results. Earlier that day (0.1–0.3): documented the final three online rooms, local setup, and passing two-account walkthroughs. |

**Goal for 11/28/2026:** Connect Cafe, Room Rescue, and Tiny Train Team to the existing shared client and Cloudflare runtime. Follow the [five-game design](../specs/five-game-design.md) and [component contract](../component-contract.md).

## Implementation

- [x] Use the server's room board to decide which rooms offer online play. Open available rooms through the shared client and keep offline practice available.
- [x] Render the state received from Cloudflare. Show orders and prep progress in Cafe, item placement and sofa leadership in Rescue, and rail placement and train progress in Train. Send interactions through the shared client so the server decides whether they succeed.
- [x] Apply incoming teammate positions in the game render loop. Smooth small movements visually while keeping the server's positions authoritative and preserving the sofa carry behavior.
- [x] Show the round result and load saved history using the game type returned by the server.

## Running and tracing the frontend

From the repository root, use Node 22 and run `npm ci`, then `node tools/preview-server.cjs`. Open [the local preview](http://127.0.0.1:4173/). Offline practice works without an account. To check online play, sign in with two dev accounts in separate browser profiles. The preview uses hosted development services, so this walkthrough requires no local Docker stack. See the [frontend README](../../frontend/README.md) for the full setup.

- Start in [live.js](../../frontend/live.js) for room entry, readiness, and actions sent through the shared client.
- Use [live-state.js](../../frontend/live-state.js) to see how server state becomes instructions and results, and [scene.js](../../frontend/games/scene.js) to see how players and objects are drawn. For a UI-only fix, keep the shared game rules in [the server game modules](../../shared/world/games) intact.
- Run `npm run test:frontend` after a change, then check the affected game in the browser.

## Verification

- [x] Complete a two-player round in each of the five rooms using the local UI and development services. Verify the result appears in both accounts' saved history.
- [x] Compare teammate movement before and after the change. In Cafe, Rescue, and Train, the median time from receiving a movement update to the render using it dropped from 28–31 ms to 6–10 ms.
- [x] Repeat the winning path in production. Both accounts had a saved result for all five games. See the [production plan](2026-11-29-production-ui-handoff.md).
- [x] Verify same-round reconnects and rejected invalid actions in all five production rooms. See the [production plan](2026-11-29-production-ui-handoff.md) for the cancellation cases and remaining checks.
