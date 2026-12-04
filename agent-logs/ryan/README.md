# Development Notes

## 1. Correcting the game plan

**Date: 11/18/2026**

**Where I got stuck with the agent.** The agent turned my request for five levels into a plan for five extra games and a daily attempt limit. Its checklist would have changed both what we were building and who could start another round.

**What I asked it to do.** I told it to keep the five existing games and treat levels as progression within a game. The revised checklist dropped the daily limit and kept Portal Partners available for my teammate's multiplayer tests.

[Frontend roadmap](../../doc/plans/2026-11-12-local-3d-preview.md) · [Practice level logic](../../frontend/games/practice.js)

## 2. A missing dependency blocked the check

**Date: 11/21/2026**

**Where I got stuck with the agent.** When I looked at the agent's verification, the game tests had passed, but the local TypeScript check still failed. The error pointed to `wrangler`, which was missing from the installed packages. The passing game tests didn't answer whether the whole project type-checked.

**How I followed up.** I kept TypeScript as a separate check. After the local dependencies were restored, `npm run typecheck` passed on 11/22/2026 without a backend code change.

[Runtime package and Wrangler dependency](../../runtime/package.json) · [TypeScript check command](../../package.json)

## 3. Missing account registration

**Date: 11/22/2026**

**Where I got stuck with the agent.** The agent's login screen let me sign in, but when I tried to create an account, there was no signup button. The backend was already ready for this through the shared client's `signUp` method.

**What I asked it to do.** I pointed out the missing signup option and asked the agent to hook up the form to the existing client. PR #28 added the form and error messages. The first browser test used a mock client. We verified real signup later in production.

[Signup PR #28](https://github.com/RyanChen1002/Portal-Playhouse/pull/28) · [Production signup verification](../../doc/plans/2026-11-29-production-ui-handoff.md#production-verification)

## 4. Signup failed to load locally

**Date: 11/22/2026**

**Where I got stuck with the agent.** The agent had added the signup form, but I still couldn't use it in the local preview. Clicking Create account failed to load `portal-client.js`. The preview server returned HTTP 503 because it couldn't run the bundler.

**How I followed up.** I reported the error from the browser. The agent restarted the preview server with the needed permissions and checked the same file request again. It returned HTTP 200, which confirmed the preview could serve the bundle.

[Local preview server](../../tools/preview-server.cjs) · [Frontend setup guide](../../frontend/README.md)

## 5. The PR was missing its screenshots

**Date: 11/24/2026**

**Where I got stuck with the agent.** I asked the agent to include screenshots in PR #20. When I opened the PR, it had a note saying the screenshots would be attached, but I couldn't see any images.

**What I asked it to do.** I pointed out the placeholder and asked the agent to attach the actual screenshots in a comment so my teammate could see the local preview.

[Frontend preview PR #20](https://github.com/RyanChen1002/Portal-Playhouse/pull/20)

## 6. Two-player movement still looked delayed

**Date: 11/28/2026**

**Where I got stuck with the agent.** The agent had reduced some work in the lobby, but I still saw a delay when another player moved in the games. The first browser check showed movement updates were arriving, but it was too slow to tell me whether the fix made walking smoother.

**What I asked it to do.** I asked the agent to use two accounts and time the network and rendering steps separately. It moved incoming position updates into the game render loop and smoothed small movements. On the retest, the median time from receiving an update to the render using it fell from 28–31 ms to 6–10 ms in Cafe, Rescue, and Train.

[Multiplayer fix PR #41](https://github.com/RyanChen1002/Portal-Playhouse/pull/41/files) · [Timing results](../../doc/plans/2026-11-28-frontend-multiplayer-handoff.md#verification)

## 7. GitHub approval comments failed on the first try

**Date: 12/01/2026**

**Where I got stuck with the agent.** I asked the agent to post approval comments on PRs #47 and #48. Its first GitHub API request returned `fetch failed` without an HTTP status. At that point, I had no comment links to confirm the job was done.

**How I followed up.** When the agent retried, it checked each PR for the exact comment from my account before sending another `POST`. It returned both comment links so I could verify them on GitHub.

[Approval comment on PR #47](https://github.com/RyanChen1002/Portal-Playhouse/pull/47#issuecomment-7331278637) · [Approval comment on PR #48](https://github.com/RyanChen1002/Portal-Playhouse/pull/48#issuecomment-7331278662)
