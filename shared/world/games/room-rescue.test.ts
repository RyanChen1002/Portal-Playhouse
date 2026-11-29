import { describe, expect, it } from 'vitest';
import type { GameType, RoomRescueTarget, Vec3 } from '../../contracts';
import { ROOM_RESCUE_TARGETS } from '../../contracts';
import {
  blocked,
  FOLLOW_OFFSET,
  ITEM_POINTS,
  LEADER_SPEED,
  LIFT_RADIUS,
  PATH_STEP,
  ROOM_RESCUE as M,
  SOFA_POINT,
  SOFA_SPOT,
  SPOT_POINTS,
  type RescueState,
} from './room-rescue';
import type { Effect, InteractOutcome, RoundView } from './types';

const v = (x: number, z: number, y = 0): Vec3 => ({ x, y, z });
const IDLE = v(-3, 6); // clear of every target
const LEADER_ONLY = 'Only the sofa leader can do that.';
const WALL = 'Move away from the wall before turning the sofa.';
const LIFT_FAIL = 'Both teammates need empty hands and must stand near the sofa.';
const PLACE_SOFA = 'Place the sofa first.';

type Id = 'a' | 'b';

function viewAt(pos: { a?: Vec3; b?: Vec3 }, connected: { a?: boolean; b?: boolean } = {}): RoundView {
  const players = [
    { id: 'a', position: pos.a ?? IDLE, rotation: 0, connected: connected.a ?? true },
    { id: 'b', position: pos.b ?? IDLE, rotation: 0, connected: connected.b ?? true },
  ] as const;
  return {
    players,
    now: 0,
    startedAt: 0,
    player(id) {
      const p = players.find((x) => x.id === id);
      if (!p) throw new Error(`unknown player ${id}`);
      return p;
    },
  };
}

const fresh = (): RescueState => M.start(viewAt({ a: v(-3, 6), b: v(-5, 6) }), 0);
/** Standing `gap` to the inside (towards x = 0) of a point; 1.8 is in range. */
const near = (p: { x: number; z: number }, gap = 1.8): Vec3 => v(p.x < 0 ? p.x + gap : p.x - gap, p.z);
const targetPoint = (target: RoomRescueTarget): { x: number; z: number } => {
  const [kind, n] = target.split('-');
  if (kind === 'item') return ITEM_POINTS[Number(n)]!;
  if (kind === 'spot') return SPOT_POINTS[Number(n)]!;
  return target === 'sofa-spot' ? SOFA_SPOT : SOFA_POINT;
};
const press = (s: RescueState, id: Id, target: RoomRescueTarget, at?: Vec3): InteractOutcome =>
  M.interact(s, viewAt({ [id]: at ?? near(targetPoint(target)) }), id, target);
const ok = (o: InteractOutcome) => {
  expect(o).toEqual({ ok: true, effect: { stateChanged: true } });
};
const msg = (o: InteractOutcome): string => {
  if (o.ok) throw new Error('expected rejection');
  return o.message;
};
/** Expects a rejection with `message` that leaves the state exactly as it was. */
function rejects(s: RescueState, id: Id, target: RoomRescueTarget, message: string, at?: Vec3): void {
  const before = structuredClone(s);
  expect(msg(press(s, id, target, at))).toBe(message);
  expect(s).toEqual(before);
}
const viewOf = (s: RescueState) => M.view(s, viewAt({}));
const effectOf = (o: InteractOutcome): Effect => {
  if (!o.ok) throw new Error(`expected success, got "${o.message}"`);
  return o.effect ?? {};
};

/** Lifts the sofa with `leader` at `leaderAt` and the partner at the sofa. */
function lift(s: RescueState, leader: Id = 'a', leaderAt: Vec3 = v(-3, 0)): Effect {
  const other: Id = leader === 'a' ? 'b' : 'a';
  return effectOf(M.interact(s, viewAt({ [leader]: leaderAt, [other]: v(-5, 0) }), leader, 'sofa'));
}
function placeAllItems(s: RescueState): void {
  for (let i = 0; i < 4; i++) {
    ok(press(s, 'a', `item-${i}` as RoomRescueTarget));
    ok(press(s, 'a', `spot-${i}` as RoomRescueTarget));
  }
}

describe('Room Rescue module', () => {
  it('has the configured static values', () => {
    expect(M.gameType).toBe('room-rescue' as GameType);
    expect(M.name).toBe('Room Rescue');
    expect(M.roundMs).toBe(240_000);
    expect(M.arena).toEqual({ halfX: 9.6, halfZ: 7.7, speed: 4 });
    expect(M.spawns).toEqual([v(-3, 6), v(-5, 6)]);
    expect(M.scoreMax).toBe(5);
    expect(M.correctionReasons).toEqual(['sofaCarry']);
    expect(M.disconnect).toEqual({ duringGrace: 'keepRunning', onExpiry: 'cancel' });
    expect(M.targets).toEqual(ROOM_RESCUE_TARGETS);
    expect(ROOM_RESCUE_TARGETS).toEqual([
      'item-0', 'item-1', 'item-2', 'item-3',
      'spot-0', 'spot-1', 'spot-2', 'spot-3',
      'sofa', 'rotate-sofa', 'sofa-spot',
    ]);
    expect(M.tick).toBeUndefined();
    expect(ITEM_POINTS).toEqual([{ x: -7, z: -5 }, { x: -7, z: -2 }, { x: -7, z: 1 }, { x: -7, z: 4 }]);
    expect(SPOT_POINTS).toEqual([{ x: 7, z: -5 }, { x: 7, z: -2 }, { x: 7, z: 1 }, { x: 7, z: 4 }]);
    expect(SOFA_POINT).toEqual({ x: -5, z: 0 });
    expect(SOFA_SPOT).toEqual({ x: 5, z: 0 });
    expect(LIFT_RADIUS).toBe(2.7);
    expect(LEADER_SPEED).toBe(2.4);
    expect(FOLLOW_OFFSET).toBe(1.3);
    expect(PATH_STEP).toBe(0.12);
  });

  it('start gives four unplaced items, empty hands and the sofa at its source (Rescue §8 check 1)', () => {
    const s = fresh();
    expect(viewOf(s)).toEqual({
      itemsPlaced: [false, false, false, false],
      players: [
        { id: 'a', held: null },
        { id: 'b', held: null },
      ],
      sofa: { status: 'atSource' },
      feedback: '',
    });
    expect(M.score(s)).toBe(0);
  });

  it('the view is a copy, not the live state', () => {
    const s = fresh();
    const view = viewOf(s);
    ok(press(s, 'a', 'item-0'));
    expect(view.players[0]!.held).toBeNull();
    const t = fresh();
    lift(t);
    const sofa = viewOf(t).sofa;
    effectOf(M.interact(t, viewAt({ a: v(-3, 0) }), 'a', 'rotate-sofa'));
    expect(sofa).toEqual({ status: 'carried', leaderId: 'a', vertical: true });
  });

  describe('items and outlines', () => {
    it('item and outline targets need range 1.9', () => {
      const s = fresh();
      rejects(s, 'a', 'item-0', 'Move closer to interact.', near(ITEM_POINTS[0]!, 1.91));
      ok(press(s, 'a', 'item-0'));
      rejects(s, 'a', 'spot-0', 'Move closer to interact.', near(SPOT_POINTS[0]!, 1.91));
      // Exactly 1.9 is in range: item 2 and outline 2 are at z = 1.
      ok(press(s, 'b', 'item-2', v(-7, 2.9)));
      ok(press(s, 'b', 'spot-2', v(7, 2.9)));
    });

    it('picks up an item, then places it on its outline for a point', () => {
      const s = fresh();
      ok(press(s, 'a', 'item-2'));
      expect(viewOf(s)).toMatchObject({
        players: [{ id: 'a', held: 2 }, { id: 'b', held: null }],
        feedback: 'Carry it to the matching numbered outline.',
      });
      ok(press(s, 'a', 'spot-2'));
      expect(viewOf(s)).toMatchObject({
        itemsPlaced: [false, false, true, false],
        players: [{ held: null }, { held: null }],
        feedback: 'Item placed.',
      });
      expect(M.score(s)).toBe(1);
    });

    it('returns a held item to its source', () => {
      const s = fresh();
      ok(press(s, 'a', 'item-1'));
      ok(press(s, 'a', 'item-1'));
      expect(viewOf(s)).toMatchObject({
        itemsPlaced: [false, false, false, false],
        players: [{ held: null }, { held: null }],
        feedback: 'Item returned.',
      });
    });

    it('rejects a placed item', () => {
      const s = fresh();
      ok(press(s, 'a', 'item-0'));
      ok(press(s, 'a', 'spot-0'));
      rejects(s, 'a', 'item-0', 'That item is already placed.');
      rejects(s, 'b', 'item-0', 'That item is already placed.');
    });

    it('two players cannot hold the same item', () => {
      const s = fresh();
      ok(press(s, 'a', 'item-3'));
      rejects(s, 'b', 'item-3', 'Your teammate is already carrying this item.');
      ok(press(s, 'b', 'item-1'));
      expect(viewOf(s).players).toEqual([{ id: 'a', held: 3 }, { id: 'b', held: 1 }]);
    });

    it('rejects picking up an item while holding another', () => {
      const s = fresh();
      ok(press(s, 'a', 'item-0'));
      rejects(s, 'a', 'item-1', 'Place what you are carrying first.');
    });

    it('rejects an outline without its item, with a 1-based number', () => {
      const s = fresh();
      rejects(s, 'a', 'spot-0', 'This outline belongs to item 1.');
      ok(press(s, 'a', 'item-0'));
      rejects(s, 'a', 'spot-3', 'This outline belongs to item 4.');
      rejects(s, 'b', 'spot-0', 'This outline belongs to item 1.');
    });

    it('rejects item and outline targets while the sofa is carried, for both players', () => {
      const s = fresh();
      ok(press(s, 'a', 'item-0'));
      ok(press(s, 'a', 'spot-0'));
      lift(s);
      for (const id of ['a', 'b'] as const) {
        rejects(s, id, 'item-1', PLACE_SOFA);
        rejects(s, id, 'item-0', PLACE_SOFA);
        rejects(s, id, 'spot-1', PLACE_SOFA);
      }
      rejects(s, 'a', 'item-1', 'Move closer to interact.', near(ITEM_POINTS[1]!, 1.91));
    });
  });

  describe('lifting the sofa', () => {
    it('fails while either player holds an item', () => {
      for (const holder of ['a', 'b'] as const) {
        const s = fresh();
        ok(press(s, holder, 'item-0'));
        const before = structuredClone(s);
        expect(msg(M.interact(s, viewAt({ a: v(-3, 0), b: v(-5, 0) }), 'a', 'sofa'))).toBe(LIFT_FAIL);
        expect(s).toEqual(before);
      }
    });

    it('fails with the partner 2.8 from the sofa and succeeds at 2.7', () => {
      const s = fresh();
      const before = structuredClone(s);
      expect(msg(M.interact(s, viewAt({ a: v(-5, 2.7), b: v(-5, -2.8) }), 'a', 'sofa'))).toBe(LIFT_FAIL);
      expect(msg(M.interact(s, viewAt({ a: v(-5, 2.8), b: v(-5, -2.7) }), 'a', 'sofa'))).toBe(LIFT_FAIL);
      expect(s).toEqual(before);

      const leader = v(-5, 2.7);
      const o = M.interact(s, viewAt({ a: leader, b: v(-5, -2.7) }), 'a', 'sofa');
      expect(o).toEqual({
        ok: true,
        effect: {
          stateChanged: true,
          overrides: [{ playerId: 'b', position: v(leader.x, leader.z - FOLLOW_OFFSET), reason: 'sofaCarry' }],
        },
      });
      expect(viewOf(s)).toMatchObject({
        sofa: { status: 'carried', leaderId: 'a', vertical: true },
        feedback: 'Moving together. Turn the sofa to fit through the doorway.',
      });
    });

    it('the second player can lead', () => {
      const s = fresh();
      const e = lift(s, 'b', v(-6, 1));
      expect(e.overrides).toEqual([{ playerId: 'a', position: v(-6, 1 - FOLLOW_OFFSET), reason: 'sofaCarry' }]);
      expect(viewOf(s).sofa).toEqual({ status: 'carried', leaderId: 'b', vertical: true });
    });

    it('rejects sofa after the lift and after the placement', () => {
      const s = fresh();
      lift(s);
      rejects(s, 'a', 'sofa', 'The sofa has already been lifted.', v(-3, 0));
      rejects(s, 'b', 'sofa', 'The sofa has already been lifted.', v(-5, 0));
      s.sofa = { status: 'placed' };
      rejects(s, 'a', 'sofa', 'The sofa has already been lifted.', v(-5, 0));
    });
  });

  it('blocked: the partition outside the doorway and the arena edges', () => {
    // Sofa: (0.7, 2) vertical, (2, 0.7) horizontal; player (0.35, 0.35).
    expect(blocked(0, 0, 0.7, 2)).toBe(true);
    expect(blocked(0, 0, 2, 0.7)).toBe(false);
    expect(blocked(0, 0.8, 2, 0.7)).toBe(true);
    expect(blocked(0, 1.0, 0.35, 0.35)).toBe(false);
    expect(blocked(0, 1.2, 0.35, 0.35)).toBe(true);
    expect(blocked(0.6, 3, 0.35, 0.35)).toBe(false);
    expect(blocked(0.55, 3, 0.35, 0.35)).toBe(true);
    // Arena edges: |x| + hx > 10, |z| + hz > 8.
    expect(blocked(-8, 0, 2, 0.7)).toBe(false);
    expect(blocked(-8.1, 0, 2, 0.7)).toBe(true);
    expect(blocked(5, 6, 0.7, 2)).toBe(false);
    expect(blocked(5, -6.1, 0.7, 2)).toBe(true);
    expect(blocked(9.6, 7.6, 0.35, 0.35)).toBe(false);
    expect(blocked(9.6, 7.7, 0.35, 0.35)).toBe(true);
  });

  describe('checkMove', () => {
    it('a vertical carry across x = 0 is rejected; a horizontal one at z = 0 is allowed', () => {
      const s = fresh();
      lift(s);
      const view = viewAt({ a: v(-1.2, 0), b: v(-1.2, -1.3) });
      expect(M.checkMove(s, view, 'a', v(-1.2, 0), v(1.2, 0))).toBe('reject');
      s.sofa = { status: 'carried', leaderId: 'a', vertical: false };
      expect(M.checkMove(s, view, 'a', v(-2.5, 0), v(2.5, 0))).toBe('allow');
      // A horizontal sofa clips the partition off the doorway centre line.
      expect(M.checkMove(s, view, 'a', v(-2.5, 0.8), v(2.5, 0.8))).toBe('reject');
    });

    it('the follower’s moves are ignored during a carry', () => {
      const s = fresh();
      lift(s);
      expect(M.checkMove(s, viewAt({}), 'b', v(-3, -1.3), v(-3.3, -1.3))).toBe('ignore');
      // Even where a player would be blocked.
      expect(M.checkMove(s, viewAt({}), 'b', v(-1, 4), v(1, 4))).toBe('ignore');
    });

    it('checks a player’s whole path with the player footprint', () => {
      const s = fresh();
      expect(M.checkMove(s, viewAt({}), 'a', v(-1, 4), v(1, 4))).toBe('reject');
      expect(M.checkMove(s, viewAt({}), 'a', v(-1, 0), v(1, 0))).toBe('allow');
      expect(M.checkMove(s, viewAt({}), 'a', v(-3, 6), v(-3, 0))).toBe('allow');
      // A short step that stays clear on both ends but sweeps through the 0.5-wide wall.
      expect(M.checkMove(s, viewAt({}), 'a', v(-0.65, 3), v(0.65, 3))).toBe('reject');
    });

    it('after the sofa is placed, both players move with the player footprint', () => {
      const s = fresh();
      s.sofa = { status: 'placed' };
      expect(M.checkMove(s, viewAt({}), 'b', v(-1, 0), v(1, 0))).toBe('allow');
      expect(M.checkMove(s, viewAt({}), 'b', v(-1, 4), v(1, 4))).toBe('reject');
    });
  });

  describe('rotate-sofa', () => {
    it('is leader only, and needs a carried sofa', () => {
      const s = fresh();
      rejects(s, 'a', 'rotate-sofa', LEADER_ONLY, v(-3, 0));
      lift(s);
      rejects(s, 'b', 'rotate-sofa', LEADER_ONLY, v(-3, -1.3));
      s.sofa = { status: 'placed' };
      rejects(s, 'a', 'rotate-sofa', LEADER_ONLY, v(5, 0));
    });

    it('is rejected near the partition, near the end walls, and where the turned sofa does not fit', () => {
      const s = fresh();
      lift(s);
      rejects(s, 'a', 'rotate-sofa', WALL, v(2.2, 0));
      rejects(s, 'a', 'rotate-sofa', WALL, v(-2.2, 0));
      rejects(s, 'a', 'rotate-sofa', WALL, v(-5, 5.8));
      rejects(s, 'a', 'rotate-sofa', WALL, v(-5, -5.8));
      // Vertical at (-8.5, 0) fits; the horizontal sofa would reach x = -10.5.
      expect(blocked(-8.5, 0, 0.7, 2)).toBe(false);
      rejects(s, 'a', 'rotate-sofa', WALL, v(-8.5, 0));
    });

    it('toggles the orientation and moves the follower to the new place', () => {
      const s = fresh();
      lift(s);
      const leader = v(-3, 0);
      const o = M.interact(s, viewAt({ a: leader, b: v(-3, -1.3) }), 'a', 'rotate-sofa');
      expect(o).toEqual({
        ok: true,
        effect: {
          stateChanged: true,
          overrides: [{ playerId: 'b', position: v(leader.x - FOLLOW_OFFSET, leader.z), reason: 'sofaCarry' }],
        },
      });
      expect(viewOf(s)).toMatchObject({
        sofa: { status: 'carried', leaderId: 'a', vertical: false },
        feedback: 'Sofa turned.',
      });
      // At the safe-area limits: |x| = 2.3, |z| = 5.7.
      const back = M.interact(s, viewAt({ a: v(2.3, 5.7) }), 'a', 'rotate-sofa');
      expect(effectOf(back).overrides).toEqual([{ playerId: 'b', position: v(2.3, 5.7 - FOLLOW_OFFSET), reason: 'sofaCarry' }]);
      expect(viewOf(s).sofa).toEqual({ status: 'carried', leaderId: 'a', vertical: true });
    });
  });

  describe('sofa-spot', () => {
    it('rejects anyone but the leader before checking range', () => {
      const s = fresh();
      rejects(s, 'a', 'sofa-spot', LEADER_ONLY);
      lift(s);
      rejects(s, 'b', 'sofa-spot', LEADER_ONLY);
      rejects(s, 'b', 'sofa-spot', LEADER_ONLY, v(-3, 0));
      rejects(s, 'a', 'sofa-spot', 'Move closer to interact.', near(SOFA_SPOT, 1.91));
    });

    it('places the sofa for a point; with the four items placed it is a win with score 5', () => {
      const s = fresh();
      placeAllItems(s);
      expect(M.score(s)).toBe(4);
      lift(s);
      expect(press(s, 'a', 'sofa-spot')).toEqual({ ok: true, effect: { end: 'win' } });
      expect(viewOf(s)).toMatchObject({
        itemsPlaced: [true, true, true, true],
        sofa: { status: 'placed' },
        feedback: 'Sofa placed.',
      });
      expect(M.score(s)).toBe(5);
    });

    it('placing the sofa before the items scores without a win; the last item then wins', () => {
      const s = fresh();
      lift(s);
      ok(press(s, 'a', 'sofa-spot', v(5, 0)));
      expect(M.score(s)).toBe(1);
      rejects(s, 'a', 'sofa-spot', LEADER_ONLY, v(5, 0));
      for (let i = 0; i < 3; i++) {
        ok(press(s, 'b', `item-${i}` as RoomRescueTarget));
        ok(press(s, 'b', `spot-${i}` as RoomRescueTarget));
      }
      ok(press(s, 'a', 'item-3'));
      expect(press(s, 'a', 'spot-3')).toEqual({ ok: true, effect: { end: 'win' } });
      expect(M.score(s)).toBe(5);
      expect(viewOf(s).feedback).toBe('Item placed.');
    });
  });

  it('speed: 2.4 for the carried sofa’s leader, otherwise 4', () => {
    const s = fresh();
    expect(M.speed!(s, viewAt({}), 'a')).toBe(4);
    lift(s);
    expect(M.speed!(s, viewAt({}), 'a')).toBe(2.4);
    expect(M.speed!(s, viewAt({}), 'b')).toBe(4);
    s.sofa = { status: 'placed' };
    expect(M.speed!(s, viewAt({}), 'a')).toBe(4);
  });

  describe('afterMove', () => {
    it('during a carry, moves the follower to the leader’s offset without a state change', () => {
      const s = fresh();
      lift(s);
      const before = structuredClone(s);
      expect(M.afterMove!(s, viewAt({ a: v(-2, 1), b: v(-3, -1.3) }), 'a')).toEqual({
        overrides: [{ playerId: 'b', position: v(-2, 1 - FOLLOW_OFFSET), reason: 'sofaCarry' }],
      });
      s.sofa = { status: 'carried', leaderId: 'a', vertical: false };
      expect(M.afterMove!(s, viewAt({ a: v(2, 0) }), 'a')).toEqual({
        overrides: [{ playerId: 'b', position: v(2 - FOLLOW_OFFSET, 0), reason: 'sofaCarry' }],
      });
      s.sofa = before.sofa;
      expect(s).toEqual(before);
    });

    it('does nothing when not carrying or for the follower', () => {
      const s = fresh();
      expect(M.afterMove!(s, viewAt({}), 'a')).toEqual({});
      lift(s);
      expect(M.afterMove!(s, viewAt({}), 'b')).toEqual({});
    });
  });

  describe('onConnection (Review Focus 4)', () => {
    const LEADER_AT = v(-2, 1);
    const FOLLOWER_AT = v(-2, 1 - FOLLOW_OFFSET);

    it('the leader drops with the partner connected: the partner leads and the two swap places', () => {
      const s = fresh();
      lift(s);
      const e = M.onConnection!(s, viewAt({ a: LEADER_AT, b: FOLLOWER_AT }, { a: false }), 'a', false);
      expect(e).toEqual({
        stateChanged: true,
        overrides: [
          { playerId: 'b', position: LEADER_AT, reason: 'sofaCarry' },
          { playerId: 'a', position: v(LEADER_AT.x, LEADER_AT.z - FOLLOW_OFFSET), reason: 'sofaCarry' },
        ],
      });
      expect(viewOf(s)).toMatchObject({
        sofa: { status: 'carried', leaderId: 'b', vertical: true },
        feedback: 'Your teammate now leads the sofa.',
      });
      // The old leader returns: no second swap.
      const before = structuredClone(s);
      expect(M.onConnection!(s, viewAt({ a: FOLLOWER_AT, b: LEADER_AT }), 'a', true)).toEqual({});
      expect(s).toEqual(before);
    });

    it('the handover uses the horizontal follower place', () => {
      const s = fresh();
      lift(s);
      s.sofa = { status: 'carried', leaderId: 'a', vertical: false };
      const e = M.onConnection!(s, viewAt({ a: v(3, 0), b: v(1.7, 0) }, { a: false }), 'a', false);
      expect(e.overrides).toEqual([
        { playerId: 'b', position: v(3, 0), reason: 'sofaCarry' },
        { playerId: 'a', position: v(3 - FOLLOW_OFFSET, 0), reason: 'sofaCarry' },
      ]);
    });

    it('the follower drops: nothing changes and the leader keeps leading', () => {
      const s = fresh();
      lift(s);
      const before = structuredClone(s);
      expect(M.onConnection!(s, viewAt({ a: LEADER_AT, b: FOLLOWER_AT }, { b: false }), 'b', false)).toEqual({});
      expect(s).toEqual(before);
    });

    it('both drop, then the follower returns first: the follower takes the lead', () => {
      const s = fresh();
      lift(s);
      const pos = { a: LEADER_AT, b: FOLLOWER_AT };
      expect(M.onConnection!(s, viewAt(pos, { b: false }), 'b', false)).toEqual({});
      expect(M.onConnection!(s, viewAt(pos, { a: false, b: false }), 'a', false)).toEqual({});
      const e = M.onConnection!(s, viewAt(pos, { a: false }), 'b', true);
      expect(e).toEqual({
        stateChanged: true,
        overrides: [
          { playerId: 'b', position: LEADER_AT, reason: 'sofaCarry' },
          { playerId: 'a', position: v(LEADER_AT.x, LEADER_AT.z - FOLLOW_OFFSET), reason: 'sofaCarry' },
        ],
      });
      expect(viewOf(s).sofa).toEqual({ status: 'carried', leaderId: 'b', vertical: true });
    });

    it('both drop, then the leader returns first: no change', () => {
      const s = fresh();
      lift(s);
      const pos = { a: LEADER_AT, b: FOLLOWER_AT };
      expect(M.onConnection!(s, viewAt(pos, { b: false }), 'b', false)).toEqual({});
      expect(M.onConnection!(s, viewAt(pos, { a: false, b: false }), 'a', false)).toEqual({});
      const before = structuredClone(s);
      expect(M.onConnection!(s, viewAt(pos, { b: false }), 'a', true)).toEqual({});
      expect(M.onConnection!(s, viewAt(pos), 'b', true)).toEqual({});
      expect(s).toEqual(before);
    });

    it('a disconnect or return without a carried sofa returns {} and keeps the held item', () => {
      const s = fresh();
      ok(press(s, 'a', 'item-0'));
      const before = structuredClone(s);
      expect(M.onConnection!(s, viewAt({}, { a: false }), 'a', false)).toEqual({});
      expect(M.onConnection!(s, viewAt({}), 'a', true)).toEqual({});
      expect(s).toEqual(before);
      expect(viewOf(s).players[0]).toEqual({ id: 'a', held: 0 });
    });
  });
});
