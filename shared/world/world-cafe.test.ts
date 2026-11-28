import { describe, expect, it } from 'vitest';
import type { GameStatePayload, PlayhouseCafeState, PlayhouseCafeTarget, ServerMessage, Vec3 } from '../contracts';
import { CAFE_ROOM } from './config';
import { CAFE_POINTS, PREP_MS } from './games/playhouse-cafe';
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

const SPAWNS: [Vec3, Vec3] = [
  { x: -3, y: 0, z: 6 },
  { x: 0, y: 0, z: 6 },
];

/** Where a player stands to use a target: 1.8 in front of it, clear of the furniture. */
function spot(target: PlayhouseCafeTarget): Vec3 {
  const p = CAFE_POINTS[target];
  return { x: p.x, y: 0, z: p.z < 0 ? p.z + 1.8 : p.z - 1.8 };
}

function cafeStates(msgs: ServerMessage[]): PlayhouseCafeState[] {
  return only(msgs, 'game.state')
    .map((m) => m.payload)
    .filter((p): p is Extract<GameStatePayload, { gameType: 'playhouse-cafe' }> => p.gameType === 'playhouse-cafe')
    .map((p) => p.state);
}

interface Round {
  tw: TestWorld;
  sid: string;
  state: PlayhouseCafeState;
  /** Clock time the round started. */
  start: number;
  pos: [Vec3, Vec3];
  nextAction: number;
}

function startCafe(count = 2): Round {
  const { tw, sid, state } = startGame(CAFE_ROOM, count);
  if (!('orders' in state)) throw new Error('not a cafe round');
  const cafe = state as PlayhouseCafeState;
  return { tw, sid, state: cafe, start: Date.parse(cafe.startedAt), pos: [{ ...SPAWNS[0] }, { ...SPAWNS[1] }], nextAction: 0 };
}

/** Walks through the open lane at z = 0, so no path crosses a counter. */
function goTo(r: Round, n: 1 | 2, to: Vec3): void {
  const from = r.pos[n - 1]!;
  const a = { x: from.x, y: 0, z: 0 };
  const b = { x: to.x, y: 0, z: 0 };
  walk(r.tw, n, from, a);
  walk(r.tw, n, a, b);
  walk(r.tw, n, b, to);
  r.pos[n - 1] = { ...to };
}

function use(r: Round, n: 1 | 2, target: PlayhouseCafeTarget): ServerMessage[] {
  goTo(r, n, spot(target));
  interact(r.tw, n, r.sid, target, `act-${++r.nextAction}`);
  return r.tw.messagesFor(conn(n));
}

const accepted = (msgs: ServerMessage[]) => {
  expect(lastReply(msgs)?.type).toBe('request.accepted');
};

/** Takes ingredients and starts the preparation; the player then waits at the station. */
function startPrep(r: Round, n: 1 | 2, dish: 'salad' | 'soup'): void {
  accepted(use(r, n, dish));
  accepted(use(r, n, dish === 'salad' ? 'board' : 'stove'));
}

function cook(r: Round, n: 1 | 2, dish: 'salad' | 'soup'): void {
  startPrep(r, n, dish);
  r.tw.advanceBy(PREP_MS);
  r.tw.world.advance();
}

function serveOrder(r: Round, n: 1 | 2, dish: 'salad' | 'soup'): ServerMessage[] {
  cook(r, n, dish);
  return use(r, n, 'serve');
}

describe('Playhouse Cafe in the world', () => {
  it('the default board lists the cafe after the workshop', () => {
    const tw = makeWorld();
    admit(tw, 1);
    const snap = only(tw.messagesFor(conn(1)), 'world.snapshot')[0]!.payload;
    expect(snap.board[2]).toMatchObject({
      id: 'cafe',
      name: 'Playhouse Cafe',
      gameType: 'playhouse-cafe',
      status: 'waiting',
      durationSeconds: 180,
    });
  });

  it('two players start a 180-second cafe round on the first salad order', () => {
    const r = startCafe();
    expect(r.state).toMatchObject({
      durationSeconds: 180,
      winHeldAt: null,
      orders: ['salad', 'soup', 'salad', 'soup'],
      completedOrders: 0,
      players: [
        { id: 'p1', held: null, served: 0 },
        { id: 'p2', held: null, served: 0 },
      ],
      preparation: null,
      requiredOrderPlayerId: null,
      mistakes: 0,
      feedback: '',
    });
    const msgs = use(r, 1, 'salad');
    accepted(msgs);
    const payload = only(msgs, 'game.state').at(-1)!.payload;
    expect(payload.gameType).toBe('playhouse-cafe');
    expect(payload.sessionId).toBe(r.sid);
  });

  it('the cafe board score follows serves', () => {
    const r = startCafe(3);
    accepted(serveOrder(r, 1, 'salad'));
    const cafe = boards(r.tw.messagesFor(conn(3))).filter((b) => b.id === 'cafe');
    expect(cafe.at(-1)).toMatchObject({ name: 'Playhouse Cafe', score: 1, status: 'playing' });
  });

  it('a scripted round where both players serve is a win with score 4', () => {
    const r = startCafe();
    accepted(serveOrder(r, 1, 'salad'));
    accepted(serveOrder(r, 2, 'soup'));
    accepted(serveOrder(r, 1, 'salad'));
    cook(r, 2, 'soup');
    goTo(r, 2, spot('serve'));
    for (const n of [1, 2]) expect(only(r.tw.messagesFor(conn(n)), 'player.corrected')).toEqual([]);
    interact(r.tw, 2, r.sid, 'serve', 'last');
    accepted(r.tw.messagesFor(conn(2)));
    const rounds = r.tw.world.takeFinishedRounds();
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ outcome: 'win', score: 4, gameType: 'playhouse-cafe', sessionId: r.sid });
  });

  it('a wrong dish is accepted and reaches both players in one state', () => {
    const r = startCafe();
    cook(r, 1, 'soup');
    goTo(r, 1, spot('serve'));
    r.tw.clear();
    // No clock advance: the state must come with the action, not the once-a-second refresh.
    interact(r.tw, 1, r.sid, 'serve', 'wrong');
    const msgs1 = r.tw.messagesFor(conn(1));
    accepted(msgs1);
    for (const msgs of [msgs1, r.tw.messagesFor(conn(2))]) {
      const states = cafeStates(msgs);
      expect(states).toHaveLength(1);
      expect(states[0]).toMatchObject({
        mistakes: 1,
        feedback: 'Order needs prepared salad. Nothing served.',
        completedOrders: 0,
        players: [{ held: 'soup' }, { held: null }],
      });
    }
  });

  it('a disconnected player’s preparation completes on tick (Cafe §7)', () => {
    const r = startCafe();
    startPrep(r, 1, 'salad');
    r.tw.world.connectionLost(conn(1));
    r.tw.clear();
    r.tw.advanceBy(PREP_MS);
    r.tw.world.advance();
    expect(cafeStates(r.tw.messagesFor(conn(2))).at(-1)).toMatchObject({
      players: [{ id: 'p1', held: 'salad' }, { id: 'p2', held: null }],
      preparation: null,
      feedback: 'Dish ready. Take it to the serving counter.',
    });
  });

  it('the fourth serve with the partner disconnected holds the win until they return', () => {
    const r = startCafe();
    accepted(serveOrder(r, 1, 'salad'));
    accepted(serveOrder(r, 2, 'soup'));
    accepted(serveOrder(r, 1, 'salad'));
    cook(r, 1, 'soup');
    goTo(r, 1, spot('serve'));
    expect(r.tw.now()).toBeLessThan(r.start + 175_000);
    r.tw.advanceBy(r.start + 175_000 - r.tw.now());
    r.tw.world.advance();
    r.tw.world.connectionLost(conn(2));
    r.tw.clear();

    interact(r.tw, 1, r.sid, 'serve', 'fourth');
    const msgs = r.tw.messagesFor(conn(1));
    accepted(msgs);
    expect(cafeStates(msgs).at(-1)).toMatchObject({
      winHeldAt: new Date(r.start + 175_000).toISOString(),
      completedOrders: 4,
    });
    expect(only(msgs, 'game.finished')).toEqual([]);
    expect(r.tw.world.takeFinishedRounds()).toEqual([]);

    // Past the 180 s time-out, within the 20 s grace: still held.
    r.tw.advanceBy(10_000);
    r.tw.world.advance();
    expect(only(r.tw.messagesFor(conn(1)), 'game.finished')).toEqual([]);
    expect(r.tw.world.takeFinishedRounds()).toEqual([]);

    expect(admit(r.tw, 2).error).toBeNull();
    for (const n of [1, 2]) {
      const fin = only(r.tw.messagesFor(conn(n)), 'game.finished');
      expect(fin).toHaveLength(1);
      expect(fin[0]!.payload).toMatchObject({ outcome: 'win', score: 4 });
    }
    const rounds = r.tw.world.takeFinishedRounds();
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ outcome: 'win', score: 4, gameType: 'playhouse-cafe', sessionId: r.sid });
  });

  it('a time-out at 180 s is a loss carrying the current score', () => {
    const r = startCafe();
    accepted(serveOrder(r, 1, 'salad'));
    r.tw.clear();
    r.tw.advanceBy(r.start + 180_000 - r.tw.now());
    r.tw.world.advance();
    const fin = only(r.tw.messagesFor(conn(1)), 'game.finished');
    expect(fin).toHaveLength(1);
    expect(fin[0]!.payload).toMatchObject({ outcome: 'loss', score: 1 });
    const rounds = r.tw.world.takeFinishedRounds();
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ outcome: 'loss', score: 1, gameType: 'playhouse-cafe', sessionId: r.sid });
  });
});
