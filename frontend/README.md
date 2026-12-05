# Frontend

**Version:** 0.27

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.27 | 12/05/2026 | After signing out or leaving the playhouse, offline practice starts again as Explorer with the first avatar, instead of keeping the account's (or the last practice) name and avatar. The welcome picker's character name now matches the highlighted tile after sign-in. |
| 0.26 | 12/04/2026 | **Use offline practice instead** now goes straight to the character picker, with a **Back to sign in** link. Removed the leftover sample login (fake practice credentials) from the welcome form. The My character note in offline practice now says changes aren't saved and how to play online, and offline labels are the same on first entry as after leaving. Removed the prototype's fake taken names (Milo, Nova, Pip, Remy, Sol) from offline name checks and reworded the offline character-saved notice. **Back to sign in** also appears after an online sign-in and works like **Leave playhouse**, signing the account out. |
| 0.25 | 12/02/2026 | Added the hosted dev link and updated local setup, controls, deployment, and verification notes for the five-game release. |
| 0.24 | 11/29/2026 | Integrated separate production service settings and updated online labels. |
| 0.23 | 11/28/2026 | Smoothed teammate movement in online games and applied incoming positions in the game render loop. Earlier that day (0.22): reduced lobby updates while players walk and reused the latest game snapshot between frames. Earlier that day (0.21): connected Cafe, Rescue and Train to their server rooms and added shared round feedback and held-win timing. |
| 0.20 | 11/26/2026 | Draw static lobby sign textures at scene setup. Live occupancy still updates in room details. Earlier that day (0.19): fixed Escape dismissal and keyboard focus for the lobby room details dialog. |
| 0.18 | 11/25/2026 | Shared online room availability between the lobby and room entry, and updated welcome text. Earlier that day (0.17): Aligned Workshop lobby signs and controls with the server room list. Earlier that day (0.16): added Workshop routing, state rendering and controls when the runtime advertises the room. Earlier that day (0.15): added inline retry for online history, preserving loaded rows on a failed request. Earlier that day (0.14): shortened the UI history entry and clarified the one-level online release target. |
| 0.13 | 11/23/2026 | Made online sign-in the default and fixed the sign-in transition. Added Enter/K room entry, H/click room details, and improved Escape handling. Connected lobby paths and glass walkways, simplified the fountain, enlarged room signs and the 3D view, narrowed the sidebar, and removed the sample lock toggle. Earlier that day (0.12): improved Portal Partners instructions, Ready, bridge and result feedback; added paginated history, live occupancy and themed furniture. |
| 0.11 | 11/22/2026 | Added Create account to the welcome screen using the existing shared signUp method, with clear errors and sign-in/offline switching. Verified 84 frontend/build tests and a mock-client browser signup flow. Earlier today (0.10): added the static Vercel build, shared browser client, public asset list, CI build checks, and built-site preview. |
| 0.9 | 11/21/2026 | Added local development login, live lobby and Portal Partners frontend integration through the shared client, and separate practice mode for the other games. Recorded simulated-client verification and outstanding hosted checks. Earlier today (0.8): updated scene-first controls and five-level practice progression while preserving original Portal Partners rules. |
| 0.7 | 11/16/2026 | Added five practice games (0.5), direct-entry rooms (0.6), then a circular furnished courtyard, dismissible rules, and Escape/close controls. Consolidated local plans. Online integration remains pending. |
| 0.4 | 11/15/2026 | Recorded the merged backend client, Node 22 requirement, and remaining frontend integration work; demo behavior unchanged. Clarified review instructions; screenshots belong in the PR only. |
| 0.3 | 11/13/2026 | Recorded Ryan's selection of the current original character designs and linked their roster. |
| 0.2 | 11/12/2026 | Created the illustrated draft (0.1), then added welcome/demo login, a Three.js world, 20 procedural characters, walking and collisions, and room information inside the world. Added furnishings and sample nameplates, a following perspective camera and zoom, furnished room interiors, and physical room admission/return. Verified movement and room entry/exit in the browser. Refined character faces, clothing, blinking, tail motion, walk blending, and model-rendered selection portraits. Modernized furniture with padded sofas, slim workstations, swivel chairs, desk accessories, coffee tables, ceramic planters, and a lighter interior palette. Added local oak/fabric textures, material-specific finishes, filmic tone mapping, acoustic slats, linear lights, lounge ottomans, and a planted centerpiece after reviewing interior and Three.js guidance. |

## Development

[Open the hosted development site](https://portal-playhouse-frontend.vercel.app/)

### Run locally

Use Node 22. From the repository root:

```sh
npm ci
node tools/preview-server.cjs
```

Open [the local preview](http://127.0.0.1:4173/). Sign in or create a development account for online play. Choose **Use offline practice instead** to play without an account; it goes straight to the character picker. On the character picker, **Back to sign in** returns to the form; after an online sign-in it also signs you out. Local online play uses the hosted development Supabase and Cloudflare services.

## Play

- Walk with **WASD** or the arrow keys. Press **Enter** or **K** at a room entrance to enter. Press **H** near a room for details, and **Esc** to close them.
- In a game, use **E** to interact and **R** to rotate when available. **Esc** opens the game menu. Leaving an active online round asks for confirmation.
- Online games require two players to ready up. The round continues while the menu is open. Saved results appear in your account history.
- Offline, use **Q** to switch teammates. You can retry and, where available, advance to the next level. Practice history clears on reload.

All five games offer online play and offline practice. See the [five-game design](../doc/specs/five-game-design.md) for objectives and rules. The original procedural characters and rooms use the bundled Three.js library under its [MIT license](vendor/THREE-LICENSE.txt).

## Build and deploy

```sh
npm run test:frontend
npm run build:frontend
node tools/preview-server.cjs --built
```

The build generates the shared browser client and writes the site to `frontend/dist`. The built preview uses port 4173, so stop the source preview first.

Vercel uses Node 22.x and [frontend/vercel.json](vercel.json). Set the Root Directory to `frontend` and include source files outside it so the build can access the shared client and tools. The production Vercel project tracks `main` and serves `dist`.

The release on `main` selects production Supabase and Cloudflare on the official hostname. The dev site and local preview use development services. For online play on a Vercel preview, the development Worker must allow the preview origin.

## Release and verification

The 11/29/2026 production walkthrough covered a two-player win, saved history for both accounts, and a reconnect in all five games. See the [production plan](../doc/plans/2026-11-29-production-ui-handoff.md) for the cases tested. The next release added clearer game feedback, win animations, better text contrast, furniture collision fixes, and corrected Tiny Train Team wheel animation. [Release PR #52](https://github.com/RyanChen1002/Portal-Playhouse/pull/52)
