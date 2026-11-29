# Production Deployment Plan

**Version:** 0.5

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.5 | 11/29/2026 | Recorded production reconnect, invalid action, and cancellation checks. Earlier that day (0.1–0.4): documented setup, the merge to main, and successful offline and two-account online checks. |

**Goal for 11/29/2026:** Prepare the full five-game app for the official Vercel site, with separate production services as required by the [initial spec](../initial-spec.md).

## Implementation

- [x] Start with the complete dev tree, including shared game code, the Worker, and Supabase migrations. Resolve the entry-page conflict by keeping the full app's `frontend/index.html`.
- [x] Select the production Supabase URL and publishable key, Cloudflare WebSocket endpoint, and separate auth storage when the frontend runs on the official Vercel hostname. Keep the development settings for local and preview builds.
- [x] Include the environment configuration in the static asset build. Test hostname selection and confirm that the frontend and build suite and TypeScript pass.
- [x] Merge the approved release into `main` and confirm the official URL serves the full frontend. [PR #42](https://github.com/RyanChen1002/Portal-Playhouse/pull/42) merged as `0970e03`.

## Vercel setup

The production Vercel project tracks `main`, uses Node 22.x, and builds from the `frontend` root. Include source files outside that root so the build can read the shared client and tools. The repository's `frontend/vercel.json` installs from the root lockfile, runs the frontend build, and publishes `dist`. Run `npm run build:frontend` from the repo root to check the same build locally.

The production hostname selects production services in `frontend/online-config.js`. Preview URLs use dev settings. A preview can check the build and offline UI, while production sign-in and live play must be checked on the official hostname. The [Cloudflare checklist](../checklists/cloudflare-hosted-setup.md) and [Supabase checklist](../checklists/supabase-hosted-setup.md) cover backend setup.

## Production verification

- [x] Open the official URL and confirm it serves the full app. In Edge, load the browser client bundle and open all five games in offline practice. Keyboard movement, Help dismissal with Escape, exit confirmation, and return to lobby passed in each game. No browser JavaScript errors were reported.
- [x] Create two test accounts through the production signup form, enter the online lobby, and confirm all five rooms are available.
- [x] Sign in with both test accounts and complete a winning round in each game. Both histories showed the saved result for Portal Partners (2), Power-Up Workshop (6), Playhouse Cafe (4), Room Rescue (5), and Tiny Train Team (6). No browser JavaScript errors were reported.
- [x] Interrupt one player's connection in each game. Both players resumed the same round after reconnecting in about 0.7–0.9 seconds.
- [x] Submit an invalid interaction in each game and verify it is rejected without ending the round. Check the remaining player's cancellation screen when a teammate leaves in Workshop, Cafe, Rescue, and Train, and when the reconnect window expires in Portal Partners.
- [ ] Verify cancelled results are saved after the UI's pending state and test other failure cases, such as a failed result save.
