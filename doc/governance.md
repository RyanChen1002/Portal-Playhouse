# Portal Playhouse — Governance

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.3 | 12/05/2026 | Marked R1 and R2 implemented and R3 deferred (accepted). Linked R1's mitigation to the environment separation and access controls in the backend spec and the hosted setup checklist, and added R2's dependency-license check and third-party notices list. The frontend build now ships bundled package licenses. Recorded why R3 is deferred and when to revisit it. Clarified the Purpose and Risk Summary wording about statuses. |
| 0.2 | 11/13/2026 | Documented the original character direction selected by Ryan and license checks for future artwork. |
| 0.1 | 11/11/2026 | Created the initial risk register and added the project MIT license. Added change history, a shorter risk table, and mitigation details while preserving ratings, owners, and statuses. Standardized dates to MM/DD/YYYY, combined same-day changes, aligned history columns, and removed the redundant last-updated header. |

## Purpose

Track the project's identified risks, ownership, and how we plan to manage them. Read this alongside the [working agreement](working-agreement.md) and [development rules](development-rules.md).

## Risk Summary

Likelihood and impact use **Low**, **Medium**, and **High**. Statuses document but do not verify a deployed control.

| ID | Risk | Likelihood | Impact | Owner | Status |
| --- | --- | --- | --- | --- | --- |
| R1 | Personal data exposed to unauthorized users | Low | High | Adam (lead), Ryan | Implemented |
| R2 | Unlicensed code included in the project | High | Low | Adam and Ryan | Implemented |
| R3 | Account-creation spam disrupts access | Medium | Medium | Adam and Ryan | Deferred (accepted) |
| R4 | Agents incur costs without permission | Low | High | Adam and Ryan | Implemented |
| R5 | Supabase inactivity pause makes the database unavailable | High | Low | Adam (lead), Ryan | Implemented |

## Mitigation Details

### R1 — Protect personal data

Personal data is protected by database access controls, as designed in the [backend spec](specs/2026-11-11-backend-foundation-auth-profiles-design.md) and applied to the hosted projects through the [hosted setup checklist](checklists/supabase-hosted-setup.md).

- **Development and production are separate.** Each environment has its own Supabase project, so development and testing never touch real players' data. Automated tests run only against the local stack, and the test scripts refuse non-local URLs. Production changes go only through an explicitly authorized launch process, and agents never run hosted commands ([spec §3 and §5.1](specs/2026-11-11-backend-foundation-auth-profiles-design.md#51-environments-and-configuration); [checklist](checklists/supabase-hosted-setup.md#production-project-at-first-launch)).
- **Tables are not reachable by clients.** Tables live in a `private` schema that the Data API does not expose, row-level security is enabled on each one, and `anon` and `authenticated` have no table privileges ([spec §5.2](specs/2026-11-11-backend-foundation-auth-profiles-design.md#52-data); Data API schema check in checklist dev step 4).
- **Clients use a small function API.** `get_me`, `update_me`, and `check_display_name` act only on the caller's own profile, with execute revoked from `PUBLIC` and granted explicitly ([spec §5.4](specs/2026-11-11-backend-foundation-auth-profiles-design.md#54-functions-the-backend-api)).
- **Hosted projects were checked.** The Supabase advisors on dev and production show only the accepted `SECURITY DEFINER` findings listed in the checklist (dev step 6; production step 3).
- **Secrets stay out of clients and Git.** Supabase Auth manages password hashing; application code does not store passwords. Only the project URL and publishable key reach the frontend. Never put a service-role key in frontend code or Git ([checklist: keys and secrets](checklists/supabase-hosted-setup.md#keys-and-secrets)).

Adam leads permission setup.

### R2 — Track code licensing

The project uses the [MIT license](../LICENSE). Retain required licenses and notices for third-party code; the project license does not replace those obligations.

Character artwork uses the original procedural 3D roster selected by Ryan on 11/13/2026, documented in the [frontend roadmap](plans/2026-11-12-local-3d-preview.md#character-roster). Use original designs rather than recognizable franchise characters. Check licenses and retain required notices if third-party artwork is introduced.

**Dependency-license check (12/05/2026):** `license-checker` over the installed npm tree found only permissive licenses (MIT, Apache-2.0, ISC, BSD-3-Clause, 0BSD, CC0-1.0) in the code we ship. Two other licenses appear only in development tooling that is never shipped: LGPL-3.0 (`sharp`'s native libraries, used by the test runner) and MPL-2.0 (`lightningcss`, used by Vitest through Vite). The tool also reports `UNLICENSED` for our own private workspace packages, which is expected. Re-run the check when dependencies change.

**Third-party notices:**

- **Three.js** (MIT): vendored in `frontend/vendor/` with its [license text](../frontend/vendor/THREE-LICENSE.txt).
- **Supabase client libraries** (`@supabase/supabase-js` and its sub-packages, MIT; `tslib`, 0BSD): bundled into the frontend client by esbuild. The build writes their license texts to `vendor/THIRD-PARTY-LICENSES.txt` in the deployed site, and a test checks that file.
- **jose** (MIT): used only by the server-side runtime Worker, so it is not distributed to users.
- **Superpowers skills** (MIT): included under `.agents/skills/` with their [license](../.agents/skills/SUPERPOWERS-LICENSE).
- **Other npm packages** (build and test tooling only): not shipped.
- **Artwork:** original and procedural; no third-party artwork, fonts, or audio.

### R3 — Limit account-creation abuse

We are deferring a project-specific response and accepting the risk. If Portal Playhouse moves off the free Supabase plan in the future, this risk should be reevaluated. Supabase Auth applies its own rate limits on hosted projects, and the shared client reports them as `RATE_LIMITED`. Sign-up is open without email confirmation by design ([backend spec §3 and §5.1](specs/2026-11-11-backend-foundation-auth-profiles-design.md#51-environments-and-configuration)). The likely worst case is a nuisance, such as filled-up accounts or a rate limit that locks out real players. It does not expose data.

In the event of real abuse, mitigation strategies should be reconsidered. Future implementations could include detection for repeated account-creation attempts and patterns from the same IP address.

### R4 — Prevent unauthorized spending

The [agent instructions](../AGENTS.md) require team agreement before incurring costs. Use free resources by default and keep production credentials out of agent sessions.

### R5 — Prepare for database pauses

The initial risk assessment assumes the free Supabase project may pause after about a week of inactivity. Adam monitors availability and any provider alerts; the team manually resumes a paused project when needed. Check availability before class access and presentations.
