import test from "node:test";
import assert from "node:assert/strict";
import * as menu from "./menu.js";
import { menuTransition } from "./menu.js";

test("Escape opens the menu, then resumes without cancelling a round", () => {
  assert.equal(menuTransition("playing", "escape", true), "menu");
  assert.equal(menuTransition("menu", "escape", true), "playing");
});
test("leaving an active game needs an explicit second confirmation", () => {
  assert.equal(menuTransition("playing", "leave", true), "confirm");
  assert.equal(menuTransition("confirm", "escape", true), "playing");
  assert.equal(menuTransition("confirm", "confirm-leave", true), "closed");
  assert.equal(menuTransition("playing", "confirm-leave", true), "playing");
});
test("help closes with Escape and a finished round can leave directly", () => {
  assert.equal(menuTransition("menu", "help", true), "help");
  assert.equal(menuTransition("help", "escape", true), "playing");
  assert.equal(menuTransition("result", "leave", false), "closed");
});
test("Escape is handled while the game dialog is open and native cancel is suppressed", () => {
  const ownerDocument = new EventTarget();
  const dialog = new EventTarget();
  dialog.ownerDocument = ownerDocument;
  dialog.open = true;
  let requests = 0;
  menu.bindDialogEscape?.(dialog, () => requests++);
  const escape = new Event("keydown", { cancelable: true });
  Object.defineProperty(escape, "key", { value: "Escape" });
  ownerDocument.dispatchEvent(escape);
  assert.equal(escape.defaultPrevented, true);
  assert.equal(requests, 1);
  const cancel = new Event("cancel", { cancelable: true });
  dialog.dispatchEvent(cancel);
  assert.equal(cancel.defaultPrevented, true);
  assert.equal(requests, 1);
});

function fakeCover() {
  const classes = new Set();
  return {
    classes,
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) },
  };
}
test("markResultCover marks a win", () => {
  const cover = fakeCover();
  menu.markResultCover(cover, "win");
  assert.deepEqual([...cover.classes].sort(), ["is-result", "is-win"]);
});
test("markResultCover marks a loss without gold", () => {
  const cover = fakeCover();
  menu.markResultCover(cover, "loss");
  assert.deepEqual([...cover.classes], ["is-result"]);
});
test("markResultCover marks a cancelled round without gold", () => {
  const cover = fakeCover();
  menu.markResultCover(cover, "cancelled");
  assert.deepEqual([...cover.classes], ["is-result"]);
});
test("markResultCover replaces a win with a loss", () => {
  const cover = fakeCover();
  menu.markResultCover(cover, "win");
  menu.markResultCover(cover, "loss");
  assert.deepEqual([...cover.classes], ["is-result"]);
});
test("markResultCover clears for non-result covers", () => {
  const cover = fakeCover();
  menu.markResultCover(cover, "win");
  menu.markResultCover(cover, null);
  assert.deepEqual([...cover.classes], []);
});
