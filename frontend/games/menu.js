// Presentation state only. Never changes a game session or network state.
export function bindDialogEscape(dialog, onEscape) {
  dialog.ownerDocument.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !dialog.open) return;
      event.preventDefault();
      event.stopPropagation();
      onEscape();
    },
    true,
  );
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
}

export function menuTransition(current, action, activeRound) {
  if (action === "escape" || action === "resume")
    return current === "playing" ? "menu" : "playing";
  if (action === "leave") return activeRound ? "confirm" : "closed";
  if (action === "confirm-leave")
    return current === "confirm" ? "closed" : current;
  if (action === "help") return "help";
  if (action === "menu") return "menu";
  return current;
}

// Tags a game cover so result styling (entrance, gold win pulse) can target it.
// outcome: "win" | "loss" | "cancelled" for result cards; null for any other cover.
export function markResultCover(cover, outcome) {
  cover.classList.toggle("is-result", outcome != null);
  cover.classList.toggle("is-win", outcome === "win");
}
