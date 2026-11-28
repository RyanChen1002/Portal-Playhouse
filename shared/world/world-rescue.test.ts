import { describe, expect, it } from 'vitest';
import type { GameStatePayload, RoomRescueState, RoomRescueTarget, ServerMessage, Vec3 } from '../contracts';
import { RESCUE_ROOM } from './config';
import { FOLLOW_OFFSET, ITEM_POINTS, SPOT_POINTS } from './games/room-rescue';
import { admit, conn, interact, lastReply, makeWorld, move, only, startGame, walk, type TestWorld } from './test-helpers';

const v = (x: number, z: number): Vec3 => ({ x, y: 0, z });
const SPAWNS: [Vec3, Vec3] = [v(-3, 6), v(-5, 6)];
const LIFT_AT = v(-3, 0); // 2 from the sofa; the horizontal sofa fits here

function rescueStates(msgs: ServerMessage[]): RoomRescueState[] {
  return only(msgs, 'game.state')
    .map((m) => m.payload)
    .filter((p): p is Extract<GameStatePayload, { gameType: 'room-rescue' }> => p.gameType === 'room-rescue')
    .map((p) => p.state);
}

interface Round {
  tw: TestWorld;
  sid: string;
  state: RoomRescueState;
  start: number;
  pos: [Vec3, Vec3];
  errors: string[];
  nextAction: number;
}

function startRescue(): Round {
  const errors: string[] = [];
  const { tw, sid, state } = startGame(RESCUE_ROOM, 2, (m) => errors.push(m));
  if (!('itemsPlaced' in state)) throw new Error('not a rescue round');
  const rescue = state as RoomRescueState;
  return {
    tw,
    sid,
    state: rescue,
    start: Date.parse(rescue.startedAt),
    pos: [{ ...SPAWNS[0] }, { ...SPAWNS[1] }],
    errors,
    nextAction: 0,
  };
}

/** Walks through the doorway line at z = 0, so no path crosses the partition. */
function goTo(r: Round, n: 1 | 2, to: Vec3): void {
  const from = r.pos[n - 1]!;
  const a = v(from.x, 0);
  const b = v(to.x, 0);
  walk(r.tw, n, from, a);
  walk(r.tw, n, a, b);
  walk(r.tw, n, b, to);
  r.pos[n - 1] = { ...to };
}

/** The leader moves the pair at 2 units/s (0.2 per 100 ms), inside the 2.4 sofa speed. */
function carry(r: Round, leader: 1 | 2, to: Vec3, vertical = false): void {
  const from = r.pos[leader - 1]!;
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.2);
  for (let i = 1; i <= steps; i++) {
    r.tw.advanceBy(100);
    const f = i / steps;
    move(r.tw, leader, v(from.x + (to.x - from.x) * f, from.z + (to.z - from.z) * f));
  }
  r.pos[leader - 1] = { ...to };
  r.pos[leader === 1 ? 1 : 0] = followerPlace(to, vertical);
}

const followerPlace = (leader: Vec3, vertical: boolean): Vec3 =>
  vertical ? v(leader.x, leader.z - FOLLOW_OFFSET) : v(leader.x - FOLLOW_OFFSET, leader.z);

function act(r: Round, n: 1 | 2, target: RoomRescueTarget): ServerMessage[] {
  interact(r.tw, n, r.sid, target, `act-${++r.nextAction}`);
  return r.tw.messagesFor(conn(n));
}

/** Everything but the once-a-second `game.state` refresh. */
const exceptStates = (msgs: ServerMessage[]) => msgs.filter((m) => m.type !== 'game.state');

const accepted = (msgs: ServerMessage[]) => {
  expect(lastReply(msgs)?.type).toBe('request.accepted');
};

/** Carries item `i` from its source to its outline, 1.8 from each. */
function deliver(r: Round, n: 1 | 2, i: number): void {
  goTo(r, n, v(ITEM_POINTS[i]!.x + 1.8, ITEM_POINTS[i]!.z));
  accepted(act(r, n, `item-${i}` as RoomRescueTarget));
  goTo(r, n, v(SPOT_POINTS[i]!.x - 1.8, SPOT_POINTS[i]!.z));
  accepted(act(r, n, `spot-${i}` as RoomRescueTarget));
}

/** Places the four items, lifts with player 1 at (-3, 0) and turns the sofa horizontal. */
function liftAndTurn(r: Round, withItems = true): void {
  if (withItems) {
    deliver(r, 1, 0);
    deliver(r, 2, 2);
    deliver(r, 1, 1);
    deliver(r, 2, 3);
  }
  goTo(r, 1, LIFT_AT);
  goTo(r, 2, v(-5, 1));
  accepted(act(r, 1, 'sofa'));
  r.pos[1] = followerPlace(LIFT_AT, true);
  accepted(act(r, 1, 'rotate-sofa'));
  r.pos[1] = followerPlace(LIFT_AT, false);
  r.tw.clear();
}

describe('Room Rescue in the world', () => {
  it('the default board lists the rescue room after the cafe', () => {
    const tw = makeWorld();
    admit(tw, 1);
    const snap = only(tw.messagesFor(conn(1)), 'world.snapshot')[0]!.payload;
    expect(snap.board[3]).toMatchObject({
      id: 'rescue',
      name: 'Room Rescue',
      gameType: 'room-rescue',
      status: 'waiting',
      durationSeconds: 240,
    });
  });

  it('two players start a 240-second round with the sofa at its source', () => {
    const r = startRescue();
    expect(r.state).toMatchObject({
      durationSeconds: 240,
      winHeldAt: null,
      itemsPlaced: [false, false, false, false],
      players: [
        { id: 'p1', held: null },
        { id: 'p2', held: null },
      ],
      sofa: { status: 'atSource' },
      feedback: '',
    });
  });

  it('a scripted round through the doorway is a win with score 5', () => {
    const r = startRescue();
    liftAndTurn(r);
    carry(r, 1, v(0, 0));
    carry(r, 1, v(5, 0));
    for (const n of [1, 2]) {
      const msgs = r.tw.messagesFor(conn(n));
      expect(only(msgs, 'player.corrected').filter((m) => m.payload.reason !== 'sofaCarry')).toEqual([]);
    }
    accepted(act(r, 1, 'sofa-spot'));
    const rounds = r.tw.world.takeFinishedRounds();
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ outcome: 'win', score: 5, gameType: 'room-rescue', sessionId: r.sid });
    expect(r.errors).toEqual([]);
  });

  it('lift and turn move the partner with sofaCarry corrections', () => {
    const r = startRescue();
    goTo(r, 1, LIFT_AT);
    goTo(r, 2, v(-5, 1));
    r.tw.clear();
    const lift = act(r, 1, 'sofa');
    accepted(lift);
    expect(rescueStates(lift).at(-1)).toMatchObject({
      sofa: { status: 'carried', leaderId: 'p1', vertical: true },
      feedback: 'Moving together. Turn the sofa to fit through the doorway.',
    });
    const corr = only(r.tw.messagesFor(conn(2)), 'player.corrected');
    expect(corr.map((m) => [m.payload.reason, m.payload.position])).toEqual([['sofaCarry', v(-3, -1.3)]]);
    accepted(act(r, 1, 'rotate-sofa'));
    const turned = only(r.tw.messagesFor(conn(2)), 'player.corrected');
    expect(turned.map((m) => [m.payload.reason, m.payload.position])).toEqual([['sofaCarry', v(-3 - FOLLOW_OFFSET, 0)]]);
    expect(r.errors).toEqual([]);
  });

  it('the follower’s own moves are ignored without corrections, and leader moves place them (Review Focus 1)', () => {
    const r = startRescue();
    liftAndTurn(r, false);
    carry(r, 1, v(-2.5, 0));
    r.tw.clear();
    const start = r.pos[1]!;
    let lastSeq = 0;
    for (let k = 0; k < 10; k++) {
      r.tw.advanceBy(100);
      const a = (k * Math.PI) / 5;
      lastSeq = move(r.tw, 2, v(start.x + 0.3 * Math.cos(a), start.z + 0.3 * Math.sin(a)));
    }
    expect(exceptStates(r.tw.messagesFor(conn(2)))).toEqual([]);
    expect(only(r.tw.messagesFor(conn(1)), 'player.updated')).toEqual([]);

    r.tw.advanceBy(100);
    const leader = v(-2.3, 0);
    move(r.tw, 1, leader);
    const expected = v(leader.x - FOLLOW_OFFSET, 0);
    const corr = only(r.tw.messagesFor(conn(2)), 'player.corrected');
    expect(corr.map((m) => m.payload)).toEqual([{ sequence: lastSeq, position: expected, rotation: 0, reason: 'sofaCarry' }]);
    const seen = only(r.tw.messagesFor(conn(1)), 'player.updated').filter((m) => m.payload.playerId === 'p2');
    expect(seen.map((m) => m.payload.position)).toEqual([expected]);
    expect(r.errors).toEqual([]);
  });

  it('the leader moving faster than 2.4 units/s is corrected with rejected', () => {
    const r = startRescue();
    liftAndTurn(r, false);
    r.tw.advanceBy(2000); // a full budget: 2.4 + 0.5
    move(r.tw, 1, v(0, 0)); // 3 units at once
    const corr = only(r.tw.messagesFor(conn(1)), 'player.corrected');
    expect(corr.map((m) => [m.payload.reason, m.payload.position])).toEqual([['rejected', LIFT_AT]]);
    expect(exceptStates(r.tw.messagesFor(conn(2)))).toEqual([]);
    // Within the budget the same direction is accepted and the follower comes along.
    move(r.tw, 1, v(-0.15, 0));
    expect(only(r.tw.messagesFor(conn(1)), 'player.corrected')).toEqual([]);
    const follow = only(r.tw.messagesFor(conn(2)), 'player.corrected');
    expect(follow.map((m) => [m.payload.reason, m.payload.position])).toEqual([['sofaCarry', v(-0.15 - FOLLOW_OFFSET, 0)]]);
  });

  it('the leader drops mid-carry: the partner leads, with one swap and none on return (Review Focus 4)', () => {
    const r = startRescue();
    liftAndTurn(r, false);
    carry(r, 1, v(-2.5, 0));
    r.tw.clear();
    const oldLeader = r.pos[0]!;

    r.tw.world.connectionLost(conn(1));
    const msgs = r.tw.messagesFor(conn(2));
    expect(only(msgs, 'player.corrected').map((m) => [m.payload.reason, m.payload.position])).toEqual([
      ['sofaCarry', oldLeader],
    ]);
    const swapped = only(msgs, 'player.updated').filter((m) => m.payload.playerId === 'p1');
    expect(swapped.map((m) => m.payload.position)).toEqual([followerPlace(oldLeader, false)]);
    expect(rescueStates(msgs).at(-1)).toMatchObject({
      sofa: { status: 'carried', leaderId: 'p2', vertical: false },
      feedback: 'Your teammate now leads the sofa.',
    });
    r.pos = [followerPlace(oldLeader, false), { ...oldLeader }];

    // The new leader moves the pair; the disconnected old leader follows.
    carry(r, 2, v(-2.3, 0));
    const follow = only(r.tw.messagesFor(conn(2)), 'player.updated').filter((m) => m.payload.playerId === 'p1');
    expect(follow.at(-1)!.payload.position).toEqual(followerPlace(v(-2.3, 0), false));
    expect(only(r.tw.messagesFor(conn(2)), 'player.corrected')).toEqual([]);

    // The old leader returns: no second swap.
    expect(admit(r.tw, 1).error).toBeNull();
    for (const n of [1, 2]) {
      const back = r.tw.messagesFor(conn(n));
      expect(only(back, 'player.corrected')).toEqual([]);
      for (const s of rescueStates(back)) expect(s.sofa).toEqual({ status: 'carried', leaderId: 'p2', vertical: false });
    }
    r.tw.advanceBy(100);
    move(r.tw, 1, v(r.pos[0]!.x + 0.3, 0)); // ignored: p1 is now the follower
    expect(exceptStates(r.tw.messagesFor(conn(1)))).toEqual([]);
    carry(r, 2, v(-2.1, 0));
    const corr = only(r.tw.messagesFor(conn(1)), 'player.corrected');
    expect(corr.at(-1)!.payload).toMatchObject({ reason: 'sofaCarry', position: followerPlace(v(-2.1, 0), false) });
    expect(r.errors).toEqual([]);
  });

  it('the final placement with the partner disconnected holds the win until they return', () => {
    const r = startRescue();
    liftAndTurn(r);
    carry(r, 1, v(5, 0));
    r.tw.world.connectionLost(conn(2)); // the follower: no handover
    r.tw.clear();

    const msgs = act(r, 1, 'sofa-spot');
    accepted(msgs);
    const state = rescueStates(msgs).at(-1)!;
    expect(state.winHeldAt).not.toBeNull();
    expect(state.sofa).toEqual({ status: 'placed' });
    expect(only(msgs, 'game.finished')).toEqual([]);
    expect(r.tw.world.takeFinishedRounds()).toEqual([]);

    expect(admit(r.tw, 2).error).toBeNull();
    for (const n of [1, 2]) {
      const fin = only(r.tw.messagesFor(conn(n)), 'game.finished');
      expect(fin).toHaveLength(1);
      expect(fin[0]!.payload).toMatchObject({ outcome: 'win', score: 5 });
    }
    const rounds = r.tw.world.takeFinishedRounds();
    expect(rounds).toHaveLength(1);
    expect(rounds[0]).toMatchObject({ outcome: 'win', score: 5, gameType: 'room-rescue', sessionId: r.sid });
    expect(r.errors).toEqual([]);
  });
});
