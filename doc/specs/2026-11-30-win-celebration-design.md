# Win Celebration Design: Softer Result Entrance and Gold Win Pulse

**Version:** 0.3

**Date:** 11/30/2026

**Author:** Adam (acting frontend lead during the agreed role switch), drafted with Claude Code using Superpowers brainstorming

**Status:** Approved by Adam on 11/30/2026. Ryan (frontend lead) reviews it in the pull request.

**Plan:** [Win celebration plan](../plans/2026-11-30-win-celebration.md).

**Applies to:** the result card shown at the end of a round in all five games, in both practice (`frontend/games/ui.js`) and online (`frontend/live.js`) play. **Style references:** [game ideas](../mini-game-ideas.md) §"results" guidance (no invented rewards or fanfare) and the [local playhouse notes](../plans/local-playhouse/README.md) (reduced motion limits decorative effects).

## Change History

| Version | Date | Change |
| --- | --- | --- |
| 0.3 | 11/30/2026 | After reviewing the result, Adam asked for a larger, slower win pulse: a single pulse of about 3.3 s reaching 40–50 px, coloured from `--win-gold`. Earlier the same day (0.2): Adam approved the design; linked the plan. (0.1): initial short design: a quick, subtle entrance for result cards, and a gold pulse that settles into a gold border on wins only. |

## Intent

When a round is won, the result card replaces the game view in a single frame. That feels abrupt, and players don't always see right away that they won. The goal is to make a win obvious and make the card's appearance less sudden, without changing the result UI's layout, timing, or flow.

## Goals, non-goals, anti-goals

- **Goals:** a win is recognizable at a glance; result cards no longer appear abruptly; one shared CSS change covers all five games in both modes.
- **Non-goals:** animating the 3D scene, changing per-game visuals, changing result text or buttons, or restyling the intro and pause menus.
- **Anti-goals:** a dramatic "pause" before the card is usable; confetti or anything that reads as an invented reward; motion that ignores the reduced-motion setting.

## Approaches considered

1. **Gold pulse ring** around the result card (picked, for wins).
2. **Subtle entrance**: a quick fade with a slight lift (picked, for all result cards).
3. **Badge with a drawn checkmark** above the title. Not picked; it adds a new visual element.
4. **✦ sparkles** at the card corners, reusing the welcome-screen animation. Not picked; it is busier than needed.
5. **Confetti**. Rejected; it clashes with the calm palette and reads as an invented reward.

Adam picked 1 + 2, with the entrance kept subtle and fast.

## Design

- **Entrance (all result cards, win, loss, and cancelled):** the backdrop and card fade in over about 150 ms with `ease-out`, and the card rises a few pixels. There is no scale overshoot or bounce. Buttons and focus work immediately; the animation never delays them.
- **Win pulse (wins only):** a soft gold glow spreads once from the card's edge over roughly 3.3 s, reaching well beyond the card's edge (about 40–50 px), then settles into a thin, steady gold border that stays while the card is open. Gold is used because it contrasts with all five game accent colours; green would clash with the teal game.
- **Reduced motion:** with `prefers-reduced-motion: reduce`, there is no entrance or pulse. Win cards show only the static gold border.
- **Scope:** result cards only. The practice `#game-cover` is reused for the intro and pause menus, so the classes must be removed whenever it shows something other than a result.
- **Hooks:** add an `is-result` class, plus `is-win` on wins, to the practice result cover (`ui.js`) and the online `.live-result` cover (`live.js`). All styling goes in one block in `frontend/games/games.css`.

## Left to the builder

The exact gold value, pulse count, and offsets, within the limits above. Verify by playing a practice win and loss, an online win if a dev runtime is available, and a reduced-motion check.
