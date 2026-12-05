# Portal Playhouse

[Play Portal Playhouse on the production site](https://portal-playhouse-prod.vercel.app/)

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.10 | 12/04/2026 | Local setup: offline practice now starts from **Use offline practice instead** on the welcome screen. |
| 0.9 | 12/02/2026 | Moved the official site link to the top and clarified local setup. Earlier that day (0.8): recorded the production launch, five online games, and offline practice. |
| 0.8 | 11/29/2026 | Added the official production website link. |
| 0.7 | 11/23/2026 | Selected services: the frontend uses static ES modules, with esbuild bundling the shared client; no frontend framework (confirmed by Ryan). |
| 0.6 | 11/22/2026 | First release now ships all five games playable in real time, instead of one. Updated Project status (lobby and Portal Partners work over the runtime; the other four games are offline practice; the hosted two-account test passed), Planned first release, and Selected services (Cloudflare runtime). Added the runtime design, game ideas, and Cloudflare checklist to the repository links. |
| 0.5 | 11/21/2026 | Added the load-check command (`scripts/load-check.ts`) and noted its manual hosted mode. |
| 0.4 | 11/18/2026 | Added local runtime commands (`npm run test:runtime`, `npm run runtime:dev` with `runtime/.dev.vars`) and the link to the Cloudflare hosted setup checklist; integration tests now start the local runtime themselves. |
| 0.3 | 11/17/2026 | Local setup now starts the stack with `npm run db:start`, which first generates the Git-ignored local signing keys. |
| 0.2 | 11/15/2026 | Added frontend preview instructions and folder overview; clarified sample UI status and separate backend setup; consolidated history into one table. |
| 0.1 | 11/14/2026 | Added the Local development section and hosted checklist link, and updated Project status to describe the added backend foundation and point to the hosted setup checklist. |

A browser-based multiplayer 3D world where players explore connected rooms and play cooperative mini-games.

## Team

- **Ryan Chen:** Frontend and user interface.
- **Adam S. Levonian:** Backend and data management.

## Project status

**Launched.** The first release went live in production on 12/02/2026.

Accounts, profiles, the shared 3D lobby, and all five games work in real time, with two players on separate computers: Portal Partners, Playhouse Cafe, Room Rescue, Tiny Train Team, and Power-Up Workshop. The frontend connects through the shared client to the Cloudflare runtime, which verifies Supabase sign-in, runs the world and the games, and saves results to Supabase. Offline practice versions, where one person controls both teammates and nothing is saved, remain available from the welcome screen.

Production and development use separate Vercel, Supabase, and Cloudflare environments. Setup follows the [hosted Supabase setup checklist](doc/checklists/supabase-hosted-setup.md) and the [Cloudflare hosted setup checklist](doc/checklists/cloudflare-hosted-setup.md).

## Backend development

These steps are for backend development and tests. They are not required to run the frontend preview below.

Prerequisites:

- Docker Desktop, running.
- Node 22 via [nvm](https://github.com/nvm-sh/nvm): run `nvm use` in the repository (it reads `.nvmrc`).
- At least about 10 GB of free disk space for the Supabase images. A full disk can corrupt an image pull.

Commands:

```sh
npm ci                     # install pinned dependencies
npm run db:start           # generate local signing keys if absent, then start the local stack (first run pulls images)
npm run typecheck          # type check
npm test                   # unit and contract tests
npm run test:runtime       # runtime tests in the Workers test runtime (no Supabase needed)
npm run test:db            # database tests (pgTAP)
npx supabase db reset      # optional: a clean local database before the integration tests
npm run test:integration   # integration tests: real client, local runtime and local stack
```

The integration tests start the local runtime (the Worker and its World Durable Object, from `runtime/wrangler.jsonc`) themselves, against the local stack, so nothing else needs to be running.

To run the Worker locally, copy `runtime/.dev.vars.example` to `runtime/.dev.vars`, fill in the local secret key from `npx supabase status`, and run `npm run runtime:dev`. The local WebSocket URL is `ws://127.0.0.1:8787/connect`, and the Worker accepts connections from `http://127.0.0.1:4173` and `http://localhost:4173`. The browser preview uses hosted development services by default. To test against the local stack, configure the browser client with the local Supabase URL and publishable key and this WebSocket URL.

To measure load (message rates, move delay, and the free-tier projection for 2 and 16 players), run `npx tsx scripts/load-check.ts` with the local stack running. It takes about 4 minutes; add `--duration 5` for a quick run. See the [load check](doc/checklists/cloudflare-hosted-setup.md#load-check) for options, hosted dev, and recording results.

Stop the stack with `npx supabase stop`. All tests and scripts target the local stack only, except the load check's manual `--hosted` mode. The manual steps for the hosted projects are in the [hosted Supabase setup checklist](doc/checklists/supabase-hosted-setup.md) and the [Cloudflare hosted setup checklist](doc/checklists/cloudflare-hosted-setup.md) (the dev runtime).

## Try the frontend preview

Use Node 22. From the repository root, run `npm ci` to install the browser client build dependencies, then run `node tools/preview-server.cjs`. Open [the local preview](http://127.0.0.1:4173/). Choose **Use offline practice instead** to play without an account, or sign in with a development account to play online.

See the [frontend guide](frontend/README.md) for controls.

- `frontend/`: screens, 3D world, styles, and bundled Three.js with its license.
- `tools/`: local preview server.
- `shared/` and `supabase/`: Adam's merged backend client, database, and tests.
- `doc/`: requirements, frontend roadmap, and game ideas.

## First release

- Accounts and persistent player profiles with 20 avatar choices.
- A shared 3D lobby and game rooms with an initial limit of 16 players across the whole world.
- A room board showing availability, participants, timing, and scores.
- Five cooperative mini-games, each played in real time by two players on separate computers, with participation locked during play: Portal Partners, Playhouse Cafe, Room Rescue, Tiny Train Team, and Power-Up Workshop.
- Saved game results and personal win totals across all five games.

See the [initial spec](doc/initial-spec.md) for requirements and acceptance criteria, and [future features](doc/future-features.md) for ideas beyond the first release.

## Selected services

- **Vercel:** Frontend hosting.
- **Supabase:** Authentication and persistent data.
- **Cloudflare Workers and Durable Objects:** The authoritative real-time runtime, over WebSocket ([runtime design](doc/specs/2026-11-17-runtime-transport-design.md)).
- **Environments:** Separate development and production configurations, Supabase environments, and runtime Workers.

The frontend uses static ES modules, with esbuild bundling the shared client; no frontend framework.

## Repository

- [Working agreement](doc/working-agreement.md)
- [Initial spec](doc/initial-spec.md)
- [Component contract](doc/component-contract.md)
- [Runtime design](doc/specs/2026-11-17-runtime-transport-design.md)
- [Mini-game ideas](doc/mini-game-ideas.md)
- [Future features](doc/future-features.md)
- [Hosted Supabase setup checklist](doc/checklists/supabase-hosted-setup.md)
- [Cloudflare hosted setup checklist](doc/checklists/cloudflare-hosted-setup.md)
- [Shared agent instructions](AGENTS.md)
- [Superpowers source and setup](.agents/SUPERPOWERS.md)
- [Ryan's AI agent logs](agent-logs/ryan/README.md)
- [Adam's AI agent log](agent-logs/adam/agentlog.md)

The personal agent-log folders contain logs only. Frontend and backend code live in their shared folders above.

## AI-assisted development

We use [Superpowers](https://github.com/obra/superpowers) skills for requirements discussions, design, planning, testing, and review. The upstream skills and supporting files are included under `.agents/skills/`, with the pinned source revision and license recorded in the setup document linked above.

Ask your coding agent to read `AGENTS.md` first and follow the relevant skills. Automatic discovery depends on the coding tool; including skill files does not install plugin hooks in every tool. Humans review changes before merging. Each developer writes their own agent-log reflections.

## Workflow

Use `dev` as the default integration branch and `main` for stable releases. Create task branches from the latest `dev`, then open pull requests into `dev` for partner review. Promote integrated work through a separate `dev` → `main` pull request with both partners' agreement. Do not push directly to either shared branch. Merging into `main` does not itself authorize deployment or production database updates.
