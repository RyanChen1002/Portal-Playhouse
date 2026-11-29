import { describe, expect, it } from 'vitest';
import type { GameStatePayload, ServerMessage, TinyTrainTeamState, Vec3 } from '../contracts';
import { TRAIN_ROOM } from './config';
import { FIRST_ARRIVAL_MS, RAIL_POINTS, SEGMENT_MS, SUPPLY_POINT, TRAIN_SPAWNS } from './games/tiny-train-team';
import {
  admit,
  boards,
  conn,
  interact,
  lastReply,
  makeWorld,
  only,
  startGame,
  walk,
  type TestWorld,
} from './test-helpers';

const SUPPLY_SPOT: Vec3 = { x: SUPPLY_POINT.x, y: 0, z: SUPPLY_POINT.z - 1.5 };
const railSpot = (i: number): Vec3 => ({ x: RAIL_POINTS[i]!.x, y: 0, z: 1.5 });

function trainStates(msgs: ServerMessage[]): TinyTrainTeamState[] {
  return only(msgs, 'game.state')
    .map((m) => m.payload)
    .filter((p): p is Extract<GameStatePayload, { gameType: 'tiny-train-team' }> => p.gameType === 'tiny-train-team')
    .map((p) => p.state);
}

interface Round {
  tw: TestWorld;
  sid: string;
  state: TinyTrainTeamState;
  start: number;
  pos: [Vec3, Vec3];
  nextAction: number;
}

function startTrain(): Round {
  const { tw, sid, state } = startGame(TRAIN_ROOM);
  if (!('railsPlaced' in state)) throw new Error('not a train round');
  const train = state as TinyTrainTeamState;
  return { tw, sid, state: train, start: Date.parse(train.startedAt), pos: [{ ...TRAIN_SPAWNS[0] }, { ...TRAIN_SPAWNS[1] }], nextAction: 0 };
}

function goTo(r: Round, n: 1 | 2, to: Vec3): void {
  walk(r.tw, n, r.pos[n - 1]!, to);
  r.pos[n - 1] = { ...to };
}

function act(r: Round, n: 1 | 2, target: string, at?: Vec3): ServerMessage[] {
  if (at) goTo(r, n, at);
  interact(r.tw, n, r.sid, target, `act-${++r.nextAction}`);
  return r.tw.messagesFor(conn(n));
}
const accepted = (msgs: ServerMessage[]) => {
  expect(lastReply(msgs)?.type).toBe('request.accepted');
};

/** Fetches a rail and places it on segment i, standing in front of each. */
function build(r: Round, n: 1 | 2, i: number): ServerMessage[] {
  accepted(act(r, n, 'supply', SUPPLY_SPOT));
  const msgs = act(r, n, `rail-${i}`, railSpot(i));
  accepted(msgs);
  return msgs;
}

/** Moves the clock to `ms` after the round start and ticks once. */
function advanceTo(r: Round, ms: number): void {
  expect(r.tw.now()).toBeLessThanOrEqual(r.start + ms);
  r.tw.advanceBy(r.start + ms - r.tw.now());
  r.tw.world.advance();
}

describe('Tiny Train Team in the world', () => {
  it('the default board lists the train last', () => {
    const tw = makeWorld();
    admit(tw, 1);
    const snap = only(tw.messagesFor(conn(1)), 'world.snapshot')[0]!.payload;
    expect(snap.board[4]).toMatchObject({
      id: 'train',
      name: 'Tiny Train Team',
      gameType: 'tiny-train-team',
      status: 'waiting',
      durationSeconds: 120,
    });
  });

  it('starts a 120-second round with six unplaced rails', () => {
    const r = startTrain();
    expect(r.state).toMatchObject({
      durationSeconds: 120,
      winHeldAt: null,
      railsPlaced: [false, false, false, false, false, false],
      players: [
        { id: 'p1', rail: null },
        { id: 'p2', rail: null },
      ],
      trainStep: 0,
      mistakes: 0,
      feedback: '',
    });
  });

  it('a scripted build of all six rails wins at 85 s with score 6', () => {
    const r = startTrain();
    // Deadline order, both players: the walks consume the clock (100 ms per 0.4 units).
    for (let i = 0; i < 6; i++) build(r, i % 2 === 0 ? 1 : 2, i);
    expect(r.tw.now()).toBeLessThan(r.start + FIRST_ARRIVAL_MS);
    r.tw.clear();
    advanceTo(r, FIRST_ARRIVAL_MS + 5 * SEGMENT_MS - 1);
    expect(only(r.tw.messagesFor(conn(1)), 'game.finished')).toEqual([]);
    advanceTo(r, 85_000);
    for (const n of [1, 2]) {
      const fin = only(r.tw.messagesFor(conn(n)), 'game.finished');
      expect(fin).toHaveLength(1);
      expect(fin[0]!.payload).toMatchObject({ outcome: 'win', score: 6 });
    }
    const rounds = r.tw.world.takeFinishedRounds();
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ outcome: 'win', score: 6, gameType: 'tiny-train-team', sessionId: r.sid });
  });

  it('a missing segment loses at its deadline with the current score', () => {
    const r = startTrain();
    build(r, 1, 0);
    build(r, 2, 1);
    build(r, 1, 3); // segment 2 stays missing
    advanceTo(r, 54_999);
    expect(r.tw.world.takeFinishedRounds()).toEqual([]);
    r.tw.clear();
    advanceTo(r, 55_000);
    const fin = only(r.tw.messagesFor(conn(1)), 'game.finished');
    expect(fin).toHaveLength(1);
    expect(fin[0]!.payload).toMatchObject({ outcome: 'loss', score: 3 });
    expect(r.tw.world.takeFinishedRounds()[0]).toMatchObject({ outcome: 'loss', score: 3, gameType: 'tiny-train-team' });
  });

  it('a wrong orientation reaches both players in one state', () => {
    const r = startTrain();
    accepted(act(r, 1, 'supply', SUPPLY_SPOT));
    accepted(act(r, 1, 'rotate-track'));
    goTo(r, 1, railSpot(0));
    r.tw.clear();
    // No clock advance: the state must come with the action, not the once-a-second refresh.
    interact(r.tw, 1, r.sid, 'rail-0');
    const msgs1 = r.tw.messagesFor(conn(1));
    accepted(msgs1);
    for (const msgs of [msgs1, r.tw.messagesFor(conn(2))]) {
      const states = trainStates(msgs);
      expect(states).toHaveLength(1);
      expect(states[0]).toMatchObject({
        mistakes: 1,
        feedback: 'Turn the rail to match the horizontal route.',
        players: [{ rail: 'vertical' }, { rail: null }],
        railsPlaced: [false, false, false, false, false, false],
      });
    }
  });

  it('a held win at 85 s waits for the partner within the grace', () => {
    const r = startTrain();
    for (let i = 0; i < 6; i++) build(r, i % 2 === 0 ? 1 : 2, i);
    advanceTo(r, 80_000);
    r.tw.world.connectionLost(conn(2));
    r.tw.clear();

    advanceTo(r, 85_000);
    expect(trainStates(r.tw.messagesFor(conn(1))).at(-1)).toMatchObject({
      winHeldAt: new Date(r.start + 85_000).toISOString(),
      trainStep: 6,
    });
    expect(r.tw.world.takeFinishedRounds()).toEqual([]);

    advanceTo(r, 95_000); // still within the 20 s grace
    expect(only(r.tw.messagesFor(conn(1)), 'game.finished')).toEqual([]);
    expect(r.tw.world.takeFinishedRounds()).toEqual([]);

    expect(admit(r.tw, 2).error).toBeNull();
    for (const n of [1, 2]) {
      const fin = only(r.tw.messagesFor(conn(n)), 'game.finished');
      expect(fin).toHaveLength(1);
      expect(fin[0]!.payload).toMatchObject({ outcome: 'win', score: 6 });
    }
    expect(r.tw.world.takeFinishedRounds()[0]).toMatchObject({ outcome: 'win', score: 6, gameType: 'tiny-train-team' });
  });

  it('a disconnected player’s rail returns, and the partner sees it', () => {
    const r = startTrain();
    accepted(act(r, 2, 'supply', SUPPLY_SPOT));
    r.tw.clear();
    r.tw.world.connectionLost(conn(2));
    expect(trainStates(r.tw.messagesFor(conn(1))).at(-1)).toMatchObject({
      players: [{ id: 'p1', rail: null }, { id: 'p2', rail: null }],
      feedback: 'A rail went back to the supply.',
    });
  });

  it('the board score follows placements', () => {
    const r = startTrain();
    build(r, 1, 0);
    const train = boards(r.tw.messagesFor(conn(2))).filter((b) => b.id === 'train');
    expect(train.at(-1)).toMatchObject({ name: 'Tiny Train Team', score: 1, status: 'playing' });
  });
});
