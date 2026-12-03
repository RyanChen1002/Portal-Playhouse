import { describe, expect, it } from 'vitest';
import type { GameType, TinyTrainTeamTarget, Vec3 } from '../../contracts';
import { TINY_TRAIN_TEAM_TARGETS } from '../../contracts';
import {
  FIRST_ARRIVAL_MS,
  RAIL_POINTS,
  SEGMENT_MS,
  SUPPLY_POINT,
  TINY_TRAIN_TEAM as M,
  TRAIN_FURNITURE,
  type TrainState,
} from './tiny-train-team';
import type { Effect, InteractOutcome, RoundView } from './types';

const v = (x: number, z: number, y = 0): Vec3 => ({ x, y, z });
const IDLE = v(0, 6); // clear of every target

type Id = 'a' | 'b';

function viewAt(pos: { a?: Vec3; b?: Vec3 } = {}, now = 0, connected: { a?: boolean; b?: boolean } = {}): RoundView {
  const players = [
    { id: 'a', position: pos.a ?? IDLE, rotation: 0, connected: connected.a ?? true },
    { id: 'b', position: pos.b ?? IDLE, rotation: 0, connected: connected.b ?? true },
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

const fresh = (): TrainState => M.start(viewAt(), 0);
const pointOf = (t: TinyTrainTeamTarget): { x: number; z: number } =>
  t === 'supply' ? SUPPLY_POINT : RAIL_POINTS[Number(t.split('-')[1])]!;
/** Standing `gap` in front of a point (z + gap); 1.8 is in range. */
const near = (t: TinyTrainTeamTarget, gap = 1.8): Vec3 => v(pointOf(t).x, pointOf(t).z + gap);
const press = (s: TrainState, id: Id, target: TinyTrainTeamTarget, at?: Vec3): InteractOutcome =>
  M.interact(s, viewAt({ [id]: at ?? (target === 'rotate-track' ? IDLE : near(target)) }), id, target);
const ok = (o: InteractOutcome) => {
  expect(o).toEqual({ ok: true, effect: { stateChanged: true } });
};
const msg = (o: InteractOutcome): string => {
  if (o.ok) throw new Error('expected rejection');
  return o.message;
};
function rejects(s: TrainState, id: Id, target: TinyTrainTeamTarget, message: string, at?: Vec3): void {
  const before = structuredClone(s);
  expect(msg(press(s, id, target, at))).toBe(message);
  expect(s).toEqual(before);
}
const viewOf = (s: TrainState) => M.view(s, viewAt());
const handOf = (s: TrainState, id: Id) => s.players.find((p) => p.id === id)!.rail;
const tickAt = (s: TrainState, now: number): Effect => M.tick!(s, viewAt({}, now));

/** Places rail `i` with player `a` (supply, then the rail). */
function place(s: TrainState, i: number, id: Id = 'a'): void {
  ok(press(s, id, 'supply'));
  ok(press(s, id, `rail-${i}` as TinyTrainTeamTarget));
}
const deadline = (n: number) => FIRST_ARRIVAL_MS + SEGMENT_MS * n;

describe('Tiny Train Team module', () => {
  it('has the configured static values', () => {
    expect(M.gameType).toBe('tiny-train-team' as GameType);
    expect(M.name).toBe('Tiny Train Team');
    expect(M.roundMs).toBe(120_000);
    expect(M.arena).toEqual({ halfX: 9.6, halfZ: 7.7, speed: 4 });
    expect(M.spawns).toEqual([v(-3, 6), v(0, 6)]);
    expect(M.scoreMax).toBe(6);
    expect(M.correctionReasons).toEqual([]);
    expect(M.disconnect).toEqual({ duringGrace: 'keepRunning', onExpiry: 'cancel' });
    expect(M.targets).toEqual(TINY_TRAIN_TEAM_TARGETS);
    expect(TINY_TRAIN_TEAM_TARGETS).toEqual([
      'rail-0', 'rail-1', 'rail-2', 'rail-3', 'rail-4', 'rail-5', 'supply', 'rotate-track',
    ]);
    expect(RAIL_POINTS).toEqual([-6, -3, 0, 3, 6, 9].map((x) => ({ x, z: 0 })));
    expect(SUPPLY_POINT).toEqual({ x: -7, z: 6 });
    expect(FIRST_ARRIVAL_MS).toBe(35_000);
    expect(SEGMENT_MS).toBe(10_000);
  });

  it('start gives six unplaced rails, empty hands, train step 0 (Train §8 check 1)', () => {
    const s = fresh();
    expect(viewOf(s)).toEqual({
      railsPlaced: [false, false, false, false, false, false],
      players: [
        { id: 'a', rail: null },
        { id: 'b', rail: null },
      ],
      trainStep: 0,
      mistakes: 0,
      feedback: '',
    });
    expect(M.score(s)).toBe(0);
    expect(M.checkMove(s, viewAt(), 'a', v(0, 0), v(1, 1))).toBe('allow');
  });

  it('checkMove rejects a path through the station cabinet and allows one along its edge', () => {
    expect(TRAIN_FURNITURE).toEqual([{ x: 8.2, z: 5.3, halfX: 1.4, halfZ: 0.75 }]);
    const s = fresh();
    expect(M.checkMove(s, viewAt(), 'a', v(6.5, 5.3), v(7.5, 5.3))).toBe('reject');
    expect(M.checkMove(s, viewAt(), 'a', v(6.7, 4), v(6.7, 7))).toBe('allow');
  });

  it('the view is a copy, not the live state', () => {
    const s = fresh();
    const out = viewOf(s);
    out.railsPlaced[0] = true;
    out.players[0]!.rail = 'vertical';
    expect(s.railsPlaced[0]).toBe(false);
    expect(handOf(s, 'a')).toBeNull();
  });

  describe('interact', () => {
    it('supply and rails need range 1.9; rail-5 at (9, 0) is reachable', () => {
      const s = fresh();
      rejects(s, 'a', 'supply', 'Move closer to interact.', v(-7, 6 - 1.91));
      ok(press(s, 'a', 'supply', v(-7, 6 - 1.89)));
      rejects(s, 'a', 'rail-0', 'Move closer to interact.', v(-6, 1.91));
      ok(press(s, 'a', 'rail-5', v(9, 1.9)));
      expect(s.railsPlaced[5]).toBe(true);
    });

    it('rotate-track works from anywhere, for the holder only', () => {
      const s = fresh();
      ok(press(s, 'a', 'supply'));
      ok(press(s, 'a', 'rotate-track', v(9.5, -7)));
      expect(handOf(s, 'a')).toBe('vertical');
    });

    it('takes a rail, with feedback', () => {
      const s = fresh();
      ok(press(s, 'a', 'supply'));
      expect(handOf(s, 'a')).toBe('horizontal');
      expect(viewOf(s).feedback).toBe('Match the rail to a numbered route marker.');
    });

    it('rejects the supply while holding a rail', () => {
      const s = fresh();
      ok(press(s, 'a', 'supply'));
      rejects(s, 'a', 'supply', 'Place your rail first.');
    });

    it('rejects rotating with empty hands', () => {
      rejects(fresh(), 'a', 'rotate-track', 'Pick up a rail first.');
    });

    it('rotates back and forth with feedback', () => {
      const s = fresh();
      ok(press(s, 'a', 'supply'));
      ok(press(s, 'a', 'rotate-track'));
      expect(viewOf(s).feedback).toBe('Rail turned: vertical.');
      ok(press(s, 'a', 'rotate-track'));
      expect(handOf(s, 'a')).toBe('horizontal');
      expect(viewOf(s).feedback).toBe('Rail turned: horizontal.');
    });

    it('rejects a rail with empty hands', () => {
      rejects(fresh(), 'a', 'rail-0', 'Fetch a rail from the supply rack.');
    });

    it('rejects a placed rail, before the empty-hands check', () => {
      const s = fresh();
      place(s, 2);
      rejects(s, 'a', 'rail-2', 'That rail is already placed.');
      ok(press(s, 'a', 'supply'));
      rejects(s, 'a', 'rail-2', 'That rail is already placed.');
    });

    it('range is checked before everything on a rail', () => {
      const s = fresh();
      place(s, 2);
      rejects(s, 'a', 'rail-2', 'Move closer to interact.', IDLE);
    });

    it('places a horizontal rail: hands empty, score up, feedback', () => {
      const s = fresh();
      place(s, 0);
      expect(s.railsPlaced).toEqual([true, false, false, false, false, false]);
      expect(handOf(s, 'a')).toBeNull();
      expect(M.score(s)).toBe(1);
      expect(viewOf(s).feedback).toBe('Rail placed. Keep building ahead of the train.');
      ok(press(s, 'a', 'supply')); // fetch another after placing
    });

    it('a wrong orientation is accepted: mistake counted, rail still held, nothing else changes', () => {
      const s = fresh();
      ok(press(s, 'a', 'supply'));
      ok(press(s, 'a', 'rotate-track'));
      ok(press(s, 'a', 'rail-1'));
      expect(s.mistakes).toBe(1);
      expect(handOf(s, 'a')).toBe('vertical');
      expect(s.railsPlaced).toEqual([false, false, false, false, false, false]);
      expect(M.score(s)).toBe(0);
      expect(viewOf(s).feedback).toBe('Turn the rail to match the horizontal route.');
    });

    it('each player’s orientation is independent (Train §8 check 4)', () => {
      const s = fresh();
      ok(press(s, 'a', 'supply'));
      ok(press(s, 'b', 'supply'));
      ok(press(s, 'a', 'rotate-track'));
      expect(handOf(s, 'a')).toBe('vertical');
      expect(handOf(s, 'b')).toBe('horizontal');
    });

    it('interact never wins, even with the sixth rail', () => {
      const s = fresh();
      for (let i = 0; i < 6; i++) place(s, i);
      expect(M.score(s)).toBe(6);
      ok(press(s, 'a', 'supply')); // no end effect anywhere
    });
  });

  describe('tick', () => {
    it('does nothing before the first arrival', () => {
      const s = fresh();
      expect(tickAt(s, 0)).toEqual({});
      expect(tickAt(s, 34_999)).toEqual({});
      expect(s.trainStep).toBe(0);
    });

    it('a missing segment 0 is a loss at 35 000', () => {
      const s = fresh();
      expect(tickAt(s, 35_000)).toEqual({ end: 'loss' });
    });

    it('a placed segment advances the train', () => {
      const s = fresh();
      place(s, 0);
      expect(tickAt(s, 35_000)).toEqual({ stateChanged: true });
      expect(s.trainStep).toBe(1);
      expect(tickAt(s, 44_999)).toEqual({});
    });

    it('checks every due arrival in order (Review Focus 3)', () => {
      const s = fresh();
      place(s, 0);
      place(s, 2);
      expect(tickAt(s, 60_000)).toEqual({ end: 'loss' });
      expect(s.trainStep).toBe(1);
    });

    it('a delayed tick passes several placed segments at once', () => {
      const s = fresh();
      for (let i = 0; i < 3; i++) place(s, i);
      expect(tickAt(s, deadline(2))).toEqual({ stateChanged: true });
      expect(s.trainStep).toBe(3);
    });

    it('all six placed by 30 000: no win until 85 000', () => {
      const s = fresh();
      for (let i = 0; i < 6; i++) place(s, i);
      expect(tickAt(s, 30_000)).toEqual({});
      expect(tickAt(s, 84_999)).toEqual({ stateChanged: true });
      expect(s.trainStep).toBe(5);
      expect(tickAt(s, 85_000)).toEqual({ end: 'win' });
      expect(s.trainStep).toBe(6);
      expect(M.score(s)).toBe(6);
    });

    it('one late tick at 85 000 wins with all rails placed', () => {
      const s = fresh();
      for (let i = 0; i < 6; i++) place(s, i);
      expect(tickAt(s, 85_000)).toEqual({ end: 'win' });
      expect(s.trainStep).toBe(6);
    });
  });

  describe('onConnection', () => {
    it('returns a held rail to the supply when its holder disconnects', () => {
      const s = fresh();
      ok(press(s, 'a', 'supply'));
      expect(M.onConnection!(s, viewAt({}, 0, { a: false }), 'a', false)).toEqual({ stateChanged: true });
      expect(handOf(s, 'a')).toBeNull();
      expect(viewOf(s).feedback).toBe('A rail went back to the supply.');
    });

    it('does nothing for empty hands, or on return', () => {
      const s = fresh();
      expect(M.onConnection!(s, viewAt({}, 0, { a: false }), 'a', false)).toEqual({});
      ok(press(s, 'a', 'supply'));
      const before = structuredClone(s);
      expect(M.onConnection!(s, viewAt(), 'a', true)).toEqual({});
      expect(s).toEqual(before);
    });
  });
});
