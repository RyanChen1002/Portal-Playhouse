# Win Celebration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.2 | 11/30/2026 | Pulse made larger and slower (one 3300 ms pulse, 48 px spread with a 12 px blur), with keyframe colours taken from `--win-gold`, at Adam's request after review. Earlier the same day (0.1): initial plan for the approved win celebration design. |

**Goal:** Result cards in all five games, in both practice and online play, enter with a quick, subtle fade. Wins also get a gold pulse that settles into a steady gold border.

**Architecture:** A presentation helper in `frontend/games/menu.js` sets `is-result` and `is-win` on a cover element. Practice play (`frontend/games/ui.js`) and online play (`frontend/live.js`) call it wherever they show or reuse a cover. One CSS block in `frontend/games/games.css` animates covers carrying those classes. `.game-cover[hidden]` is `display: none`, so the animation replays every time a cover is shown.

**Tech Stack:** Static ES modules bundled by esbuild, plain CSS, and `node --test` for frontend unit tests.

**Spec:** [Win celebration design](../specs/2026-11-30-win-celebration-design.md), approved by Adam on 11/30/2026.

**Branch:** `feature/win-celebration`, created from `origin/dev` at `31c4a60`. The spec and this plan are committed on the same branch as the code.

## Global Constraints

- Entrance: about 150 ms, `ease-out`, opacity plus a rise of a few pixels. No scale, overshoot, or bounce. It must never delay focus or button use.
- Win pulse: on wins only. Gold, not green. One pulse over about 3.3 s, reaching about 40–50 px beyond the card, then a steady thin gold border while the card is open.
- `prefers-reduced-motion: reduce`: no entrance or pulse. Win cards show only the static gold border.
- Result cards only. The intro, help, pause, leave-confirmation, and 3D-error covers must look and behave exactly as they do today.
- Do not change result text, buttons, layout, or the 3D scene.

## Review Focus

1. **Practice cover reuse.** After a win, pressing Restart, then Escape, opens the pause menu in the same `#game-cover`. The pause menu must show no gold border or entrance. (Task 1, step 4, and manual check B.)
2. **Online win then loss.** In the same dialog, a loss after a win must not keep the gold border. (Task 1 test `markResultCover replaces a win with a loss`, and manual check D.)
3. **Keyboard focus during the entrance.** `cover.querySelector("button").focus()` runs straight after the cover is shown. Enter must work immediately, with no waiting for the fade. (Manual check A.)
4. **Reduced motion.** With the system setting on, there must be no movement at all, but the gold border still marks a win. (Manual check C.)
5. **Cancelled online rounds.** These get the entrance but no gold. (Task 1 test.)

---

### Task 1: Result-cover classes in both play modes

**Files:**
- Modify: `frontend/games/menu.js` (add an export)
- Modify: `frontend/games/ui.js:1-12` (import), `:125-128` (error cover), `:145-146` (menu covers), `:229-231` (result cover)
- Modify: `frontend/live.js:1-12` (import), `:881-882` (result cover)
- Test: `frontend/games/menu.test.mjs`

**Interfaces:**
- Produces: `markResultCover(cover: Element, outcome: "win" | "loss" | "cancelled" | null): void`. It toggles `is-result` on when `outcome` is non-null, and `is-win` on only when `outcome === "win"`. `null` removes both. It touches only `cover.classList`.

- [ ] **Step 1: Write the failing tests** in `frontend/games/menu.test.mjs`. Use a fake cover backed by a real `Set`, for example `{ classList: { toggle(name, on) { on ? s.add(name) : s.delete(name); } } }`.
  - `markResultCover marks a win`: after `"win"`, the set contains `is-result` and `is-win`.
  - `markResultCover marks a loss without gold`: after `"loss"`, the set contains `is-result` only.
  - `markResultCover marks a cancelled round without gold`: after `"cancelled"`, the set contains `is-result` only.
  - `markResultCover replaces a win with a loss`: `"win"`, then `"loss"`, leaves `is-result` only.
  - `markResultCover clears for non-result covers`: `"win"`, then `null`, leaves the set empty.

- [ ] **Step 2: Run the tests to verify they fail.**
  Run: `node --test frontend/games/menu.test.mjs`
  Expected: FAIL, because `markResultCover` is not exported.

- [ ] **Step 3: Implement `markResultCover`** in `frontend/games/menu.js` using `classList.toggle(name, force)`.

- [ ] **Step 4: Wire practice play** in `frontend/games/ui.js`:
  - Import `markResultCover` from `./menu.js`.
  - Error cover (around line 126): call `markResultCover(cover, null)`.
  - Menu, help, and confirm covers (around line 145, where `cover` is fetched in the view renderer): call `markResultCover(cover, null)`.
  - Result cover (around line 229): call `markResultCover(cover, s.status === "won" ? "win" : "loss")` before setting `cover.hidden = false`.

- [ ] **Step 5: Wire online play** in `frontend/live.js`:
  - Import `markResultCover` from `./games/menu.js`.
  - Before `dialog.querySelector(".live-result").hidden = false`, call `markResultCover(dialog.querySelector(".live-result"), result.outcome)`. `live-result` is only ever a result cover, so it needs no clearing elsewhere.

- [ ] **Step 6: Run the frontend tests and build.**
  Run: `npm run test:frontend && npm run build:frontend`
  Expected: all tests pass, including the five new ones, and the build exits 0.

- [ ] **Step 7: Commit.**

```bash
git add frontend/games/menu.js frontend/games/menu.test.mjs frontend/games/ui.js frontend/live.js
git commit -m "Mark result covers so win and result styling can target them"
```

### Task 2: Entrance and gold pulse styles, verified in the browser

**Files:**
- Modify: `frontend/games/games.css` (one new block after the `.game-cover[hidden]` rule near line 312, and additions to the `prefers-reduced-motion` block near line 476)

**Interfaces:**
- Consumes: the `is-result` and `is-win` classes on `.game-cover` from Task 1.

- [ ] **Step 1: Add the styles** to `frontend/games/games.css`. Use these values:
  - Define `--win-gold: #e0a83a` on `.game-cover.is-win`.
  - `.game-cover.is-result` gets `animation: result-fade 150ms ease-out` (opacity 0 to 1).
  - `.game-cover.is-result .game-menu` gets `animation: result-rise 150ms ease-out` (from `opacity: 0; transform: translateY(6px)`).
  - `.game-cover.is-win .game-menu` gets `border: 2px solid var(--win-gold)`. Add `win-pulse 3300ms ease-out 150ms 1` to its animation list, after `result-rise`.
  - The `win-pulse` keyframes animate `box-shadow` from `0 25px 80px #1b143640, 0 0 0 0 color-mix(in srgb, var(--win-gold) 70%, transparent)` to `0 25px 80px #1b143640, 0 0 12px 48px color-mix(in srgb, var(--win-gold) 0%, transparent)`. The first shadow is the existing card shadow, kept so the card doesn't lose it.
  - In the existing `@media (prefers-reduced-motion: reduce)` block, add `.game-cover.is-result, .game-cover.is-result .game-menu { animation: none; }`. The gold border is a plain property, so it stays.

- [ ] **Step 2: Build and run the frontend tests.**
  Run: `npm run build:frontend && npm run test:frontend`
  Expected: exit 0, all tests pass.

- [ ] **Step 3: Check practice play in the browser**, with the frontend served locally:
  - **A:** Win a practice round. The card fades in quickly, one long gold ring spreads out and fades, and the gold border stays. Pressing Enter immediately triggers the focused button.
  - **B:** Choose Retry, then press Escape. The pause menu has no gold border and no entrance animation. Open "How to play"; it is also unchanged.
  - Lose a round by letting the timer run out. The card fades in, with no gold.
  - **C:** Turn on reduced motion (in the browser's rendering emulation or the OS setting) and win again. Nothing moves, and the gold border is present.

- [ ] **Step 4: Check online play**, if a dev runtime is available:
  - **D:** Win an online round, then lose one in the same dialog. The win shows the gold pulse and border; the loss shows only the entrance.
  - If no dev runtime is available, record that this step was not run, and why, in the PR description.

- [ ] **Step 5: Commit** the styles together with the spec and this plan.

```bash
git add frontend/games/games.css doc/specs/2026-11-30-win-celebration-design.md doc/plans/2026-11-30-win-celebration.md
git commit -m "Soften result card entrance and add a gold pulse on wins"
```

## Notes for the PR

- Ryan (frontend lead) reviews it; Adam is acting frontend lead for this change.
- `fix/game-feedback-toast` (not yet in `dev`) also edits the `live.js` result block, adding `gameNotice.clear()`. Expect a small, one-line merge overlap there, whichever branch merges second.
