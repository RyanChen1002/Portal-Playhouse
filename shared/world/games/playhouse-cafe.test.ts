import { describe, expect, it } from 'vitest';
import type { GameType, PlayhouseCafeTarget, Vec3 } from '../../contracts';
import { PLAYHOUSE_CAFE_TARGETS } from '../../contracts';
import {
  CAFE_FURNITURE,
  CAFE_ORDERS,
  CAFE_POINTS,
  PLAYHOUSE_CAFE as M,
  PREP_MS,
  PREP_RADIUS,
  type CafeState,
} from './playhouse-cafe';
import type { InteractOutcome, RoundView } from './types';

const v = (x: number, z: number, y = 0): Vec3 => ({ x, y, z });
const IDLE = v(0, 0); // clear of every target and every furniture box
const TEAMMATE = 'Your teammate must complete the last order.';

/** Standing 1.9 in front of a target: z + 1.9 for the rear row, z - 1.9 for serve and bin (exact in floating point). */
function front(target: PlayhouseCafeTarget, gap = 1.9): Vec3 {
  const p = CAFE_POINTS[target];
  return v(p.x, p.z < 0 ? p.z + gap : p.z - gap);
}

function viewAt(pos: { a?: Vec3; b?: Vec3 }, now = 0, opts: { connectedB?: boolean } = {}): RoundView {
  const players = [
    { id: 'a', position: pos.a ?? IDLE, rotation: 0, connected: true },
    { id: 'b', position: pos.b ?? IDLE, rotation: 0, connected: opts.connectedB ?? true },
  ] as const;
  return {
    players,
    now,
    startedAt: 0,
    player(id) {
      const p = players.find((x) => x.id === id);
      if (!p) throw new Error(`unknown player ${id}`);
      return p;
    },
  };
}

type Id = 'a' | 'b';
const at = (id: Id, target: PlayhouseCafeTarget, now = 0): RoundView => viewAt({ [id]: front(target) }, now);
const fresh = (): CafeState => M.start(viewAt({ a: v(-3, 6), b: v(0, 6) }), 0);
const press = (s: CafeState, id: Id, target: PlayhouseCafeTarget, now = 0): InteractOutcome =>
  M.interact(s, at(id, target, now), id, target);
const ok = (o: InteractOutcome) => {
  expect(o).toEqual({ ok: true, effect: { stateChanged: true } });
};
const msg = (o: InteractOutcome): string => {
  if (o.ok) throw new Error('expected rejection');
  return o.message;
};
/** Expects a rejection with `message` that leaves the state exactly as it was. */
function rejects(s: CafeState, id: Id, target: PlayhouseCafeTarget, message: string, now = 0): void {
  const before = structuredClone(s);
  expect(msg(press(s, id, target, now))).toBe(message);
  expect(s).toEqual(before);
}
const viewOf = (s: CafeState, now = 0) => M.view(s, viewAt({}, now));

/** Takes ingredients for `dish` and starts its preparation at `now`; returns the completion time. */
function startPrep(s: CafeState, id: Id, dish: 'salad' | 'soup', now = 0): number {
  ok(press(s, id, dish, now));
  ok(press(s, id, dish === 'salad' ? 'board' : 'stove', now));
  return now + PREP_MS;
}
/** Prepares `dish` for `id` and completes it with a tick: `id` then holds the dish. */
function cook(s: CafeState, id: Id, dish: 'salad' | 'soup', now = 0): void {
  const done = startPrep(s, id, dish, now);
  expect(M.tick!(s, viewAt({ [id]: front(dish === 'salad' ? 'board' : 'stove') }, done))).toEqual({ stateChanged: true });
}
/** Cooks and serves the current order for `id`. */
function serveOrder(s: CafeState, id: Id): InteractOutcome {
  cook(s, id, CAFE_ORDERS[s.completed]!);
  return press(s, id, 'serve');
}

describe('Playhouse Cafe module', () => {
  it('has the configured static values', () => {
    expect(M.gameType).toBe('playhouse-cafe' as GameType);
    expect(M.name).toBe('Playhouse Cafe');
    expect(M.roundMs).toBe(180_000);
    expect(M.arena).toEqual({ halfX: 9.6, halfZ: 7.7, speed: 4 });
    expect(M.spawns).toEqual([v(-3, 6), v(0, 6)]);
    expect(M.scoreMax).toBe(4);
    expect(M.correctionReasons).toEqual([]);
    expect(M.disconnect).toEqual({ duringGrace: 'keepRunning', onExpiry: 'cancel' });
    expect(M.targets).toEqual(PLAYHOUSE_CAFE_TARGETS);
    expect(PLAYHOUSE_CAFE_TARGETS).toEqual(['salad', 'soup', 'board', 'stove', 'serve', 'bin']);
    expect(M.speed).toBeUndefined();
    expect(M.onConnection).toBeUndefined();
    expect(CAFE_POINTS).toEqual({
      salad: { x: -7, z: -5 },
      soup: { x: -3, z: -5 },
      board: { x: 2, z: -5 },
      stove: { x: 7, z: -5 },
      serve: { x: 6, z: 4 },
      bin: { x: -7, z: 4 },
    });
    expect(CAFE_FURNITURE).toEqual([
      { x: -7, z: -5, halfX: 1.7, halfZ: 1.1 },
      { x: -3, z: -5, halfX: 1.7, halfZ: 1.1 },
      { x: 2, z: -5, halfX: 1.7, halfZ: 1.1 },
      { x: 7, z: -5, halfX: 1.7, halfZ: 1.1 },
      { x: 6, z: 4, halfX: 1.8, halfZ: 0.9 },
      { x: -7, z: 4, halfX: 0.8, halfZ: 0.8 },
      { x: -9.2, z: 5.7, halfX: 0.9, halfZ: 1.7 },
    ]);
    expect(PREP_MS).toBe(2500);
    expect(PREP_RADIUS).toBe(2.4);
    expect(CAFE_ORDERS).toEqual(['salad', 'soup', 'salad', 'soup']);
  });

  it('start gives the first salad order, empty hands and no preparation (Cafe §8 check 1)', () => {
    const s = fresh();
    expect(viewOf(s)).toEqual({
      orders: ['salad', 'soup', 'salad', 'soup'],
      completedOrders: 0,
      players: [
        { id: 'a', held: null, served: 0 },
        { id: 'b', held: null, served: 0 },
      ],
      preparation: null,
      requiredOrderPlayerId: null,
      mistakes: 0,
      feedback: '',
    });
    expect(M.score(s)).toBe(0);
  });

  it.each(PLAYHOUSE_CAFE_TARGETS)('%s at 2.0 is out of range; exactly 1.9 is in range', (target) => {
    const s = fresh();
    const before = structuredClone(s);
    expect(msg(M.interact(s, viewAt({ a: front(target, 2.0) }), 'a', target))).toBe('Move closer to interact.');
    expect(s).toEqual(before);
    const r = M.interact(s, viewAt({ a: front(target) }), 'a', target);
    expect(!r.ok && r.message === 'Move closer to interact.').toBe(false);
  });

  it('rejects full hands, wrong stations, a second preparation and serving without a dish, changing nothing', () => {
    const s = fresh();
    rejects(s, 'a', 'board', 'This station needs raw salad ingredients.');
    rejects(s, 'a', 'stove', 'This station needs raw soup ingredients.');
    rejects(s, 'a', 'serve', 'Bring a prepared dish to serve.');
    rejects(s, 'a', 'bin', 'Your hands are already empty.');

    ok(press(s, 'a', 'salad'));
    rejects(s, 'a', 'salad', 'Your hands are full. Serve or use the clear station.');
    rejects(s, 'a', 'soup', 'Your hands are full. Serve or use the clear station.');
    rejects(s, 'a', 'stove', 'This station needs raw soup ingredients.');
    rejects(s, 'a', 'serve', 'Bring a prepared dish to serve.');

    ok(press(s, 'b', 'soup'));
    rejects(s, 'b', 'board', 'This station needs raw salad ingredients.');
    ok(press(s, 'b', 'stove'));
    // Only one preparation at a time, whoever asks.
    rejects(s, 'a', 'board', 'Finish the current preparation first.');
    rejects(s, 'b', 'stove', 'Finish the current preparation first.');
  });

  it('the full loop: take, prepare, a tick completes it at doneAt, serve', () => {
    const s = fresh();
    const feedback: string[] = [];
    ok(press(s, 'a', 'salad', 100));
    feedback.push(s.feedback);
    expect(viewOf(s).players[0]).toEqual({ id: 'a', held: 'raw-salad', served: 0 });
    ok(press(s, 'a', 'board', 1000));
    feedback.push(s.feedback);
    expect(s.prep).toEqual({ dish: 'salad', playerId: 'a', doneAt: 3500 });
    expect(viewOf(s, 2000).preparation).toEqual({ dish: 'salad', playerId: 'a', remainingMs: 1500 });
    expect(viewOf(s, 9000).preparation).toEqual({ dish: 'salad', playerId: 'a', remainingMs: 0 });

    const before = structuredClone(s);
    expect(M.tick!(s, viewAt({ a: front('board') }, 3499))).toEqual({});
    expect(s).toEqual(before);
    expect(M.tick!(s, viewAt({ a: front('board') }, 3500))).toEqual({ stateChanged: true });
    feedback.push(s.feedback);
    expect(s.prep).toBeNull();
    expect(viewOf(s).players[0]!.held).toBe('salad');

    ok(press(s, 'a', 'serve'));
    feedback.push(s.feedback);
    expect(viewOf(s)).toMatchObject({ completedOrders: 1, players: [{ id: 'a', held: null, served: 1 }, { served: 0 }] });
    expect(M.score(s)).toBe(1);
    expect(feedback).toEqual([
      'Carry ingredients to the board.',
      'Preparing salad. Stay near the station.',
      'Dish ready. Take it to the serving counter.',
      'Order served!',
    ]);

    // The soup texts, for the second order.
    ok(press(s, 'b', 'soup'));
    expect(s.feedback).toBe('Carry ingredients to the stove.');
    ok(press(s, 'b', 'stove'));
    expect(s.feedback).toBe('Preparing soup. Stay near the station.');
  });

  it('a wrong dish is an accepted mistake: the dish stays held, order and score unchanged', () => {
    const s = fresh();
    cook(s, 'a', 'soup');
    ok(press(s, 'a', 'serve'));
    expect(viewOf(s)).toMatchObject({
      completedOrders: 0,
      players: [{ id: 'a', held: 'soup', served: 0 }, { held: null }],
      mistakes: 1,
      feedback: 'Order needs prepared salad. Nothing served.',
    });
    expect(M.score(s)).toBe(0);

    // The message names the current order's dish.
    ok(press(s, 'a', 'bin'));
    expect(serveOrder(s, 'a')).toEqual({ ok: true, effect: { stateChanged: true } });
    cook(s, 'b', 'salad');
    ok(press(s, 'b', 'serve'));
    expect(s.feedback).toBe('Order needs prepared soup. Nothing served.');
    expect(s.mistakes).toBe(2);
    expect(M.score(s)).toBe(1);
  });

  it('stepping just past 2.4 cancels the preparation and a late tick does not complete it (Review Focus 2)', () => {
    const s = fresh();
    const done = startPrep(s, 'a', 'salad');
    // The board is at (2, -5).
    expect(M.afterMove!(s, viewAt({ a: v(2, -2.6) }, 1000), 'a')).toEqual({});
    expect(s.prep).toEqual({ dish: 'salad', playerId: 'a', doneAt: done });
    // The partner's moves never touch the preparation.
    expect(M.afterMove!(s, viewAt({ a: v(2, -2.6), b: v(-8, 6) }, 1000), 'b')).toEqual({});
    expect(s.prep).not.toBeNull();

    expect(M.afterMove!(s, viewAt({ a: v(2, -2.59) }, 1100), 'a')).toEqual({ stateChanged: true });
    expect(s.prep).toBeNull();
    expect(s.feedback).toBe('Preparation cancelled. Stay by the station.');
    expect(viewOf(s).players[0]!.held).toBe('raw-salad');

    const before = structuredClone(s);
    expect(M.tick!(s, viewAt({ a: v(2, -2.59) }, done + 1000))).toEqual({});
    expect(s).toEqual(before);
  });

  it('bin clears only the caller and cancels only the caller’s preparation', () => {
    const s = fresh();
    ok(press(s, 'a', 'soup'));
    startPrep(s, 'b', 'salad');
    ok(press(s, 'a', 'bin'));
    expect(s.feedback).toBe('Hands empty.');
    expect(viewOf(s).players).toEqual([
      { id: 'a', held: null, served: 0 },
      { id: 'b', held: 'raw-salad', served: 0 },
    ]);
    expect(s.prep).toEqual({ dish: 'salad', playerId: 'b', doneAt: PREP_MS });
    ok(press(s, 'b', 'bin'));
    expect(s.prep).toBeNull();
    expect(viewOf(s).players[1]!.held).toBeNull();
  });

  it('the third serve reserves the last order for the player without one; their preparation survives (Review Focus 5)', () => {
    const s = fresh();
    expect(serveOrder(s, 'a')).toEqual({ ok: true, effect: { stateChanged: true } });
    expect(serveOrder(s, 'a')).toEqual({ ok: true, effect: { stateChanged: true } });
    cook(s, 'a', 'salad');
    startPrep(s, 'b', 'soup', 10_000);
    expect(viewOf(s).requiredOrderPlayerId).toBeNull();

    ok(press(s, 'a', 'serve'));
    expect(viewOf(s, 11_000)).toMatchObject({
      completedOrders: 3,
      requiredOrderPlayerId: 'b',
      preparation: { dish: 'soup', playerId: 'b', remainingMs: 1500 },
    });
    // The reservation comes before every other check except range.
    rejects(s, 'a', 'salad', TEAMMATE);
    rejects(s, 'a', 'board', TEAMMATE);
    rejects(s, 'a', 'stove', TEAMMATE);
    rejects(s, 'a', 'serve', TEAMMATE);
    expect(msg(M.interact(s, viewAt({ a: front('salad', 2.0) }), 'a', 'salad'))).toBe('Move closer to interact.');
    rejects(s, 'a', 'bin', 'Your hands are already empty.');

    expect(M.tick!(s, viewAt({ b: front('stove') }, 12_500))).toEqual({ stateChanged: true });
    expect(press(s, 'b', 'serve')).toEqual({ ok: true, effect: { end: 'win' } });
    expect(M.score(s)).toBe(4);
    expect(viewOf(s)).toMatchObject({ completedOrders: 4, players: [{ served: 3 }, { served: 1 }] });
  });

  it('mirror: the other player’s preparation is cancelled at the transition and their raw item can be cleared (Review Focus 5)', () => {
    const s = fresh();
    serveOrder(s, 'a');
    serveOrder(s, 'a');
    cook(s, 'a', 'salad');
    // Not reachable with two players: the server's hands hold the dish, so the server cannot also
    // own a preparation. Built by hand so the rule's cancel branch runs.
    s.prep = { dish: 'soup', playerId: 'a', doneAt: 50_000 };
    ok(press(s, 'a', 'serve'));
    expect(viewOf(s)).toMatchObject({ completedOrders: 3, requiredOrderPlayerId: 'b', preparation: null });
    expect(s.feedback).toBe('Order served!');

    // A still holding raw ingredients is likewise built by hand; the reservation still wins.
    s.held.set('a', 'raw-soup');
    rejects(s, 'a', 'salad', TEAMMATE);
    rejects(s, 'a', 'board', TEAMMATE);
    rejects(s, 'a', 'serve', TEAMMATE);
    ok(press(s, 'a', 'bin'));
    expect(s.feedback).toBe('Hands empty.');
    expect(viewOf(s).players[0]!.held).toBeNull();
  });

  it('once both players have served, either may serve the fourth order, which wins', () => {
    const s = fresh();
    serveOrder(s, 'a');
    serveOrder(s, 'b');
    serveOrder(s, 'a');
    expect(viewOf(s).requiredOrderPlayerId).toBeNull();
    for (const id of ['a', 'b'] as const) {
      const copy = structuredClone(s);
      expect(serveOrder(copy, id)).toEqual({ ok: true, effect: { end: 'win' } });
      expect(M.score(copy)).toBe(4);
      expect(viewOf(copy).completedOrders).toBe(4);
    }
  });

  it('checkMove rejects a path through furniture and allows one along its edge', () => {
    const s = fresh();
    const view = viewAt({});
    // Into the plate cabinet by the left wall.
    expect(M.checkMove(s, view, 'a', v(-7.9, 5.7), v(-8.5, 5.7))).toBe('reject');
    // Through the board's box (centre (2, -5)).
    expect(M.checkMove(s, view, 'a', v(0, -3), v(4, -7))).toBe('reject');
    // Ending just inside the serving counter.
    expect(M.checkMove(s, view, 'a', v(6, 2), v(6, 3.2))).toBe('reject');
    // Along the board box's front edge: |dz| = 1.1 is not strictly inside.
    expect(M.checkMove(s, view, 'a', v(0, -3.9), v(4, -3.9))).toBe('allow');
    // From the first spawn to the front of the serving counter.
    expect(M.checkMove(s, view, 'a', v(-3, 6), front('serve'))).toBe('allow');
  });
});
