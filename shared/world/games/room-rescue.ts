import type { GameStateBase, RescueSofa, RoomRescueState, Vec3 } from '../../contracts';
import { ROOM_RESCUE_TARGETS } from '../../contracts';
import type { MoveVerdict } from '../movement';
import type { Effect, GameModule, InteractOutcome, Override, RoundView } from './types';

export const RESCUE_ROUND_MS = 240_000;
export const RESCUE_SPAWNS: readonly [Vec3, Vec3] = [
  { x: -3, y: 0, z: 6 },
  { x: -5, y: 0, z: 6 },
];
export const RESCUE_INTERACT_RADIUS = 1.9;
/** Item i's source and outline (Rescue §4). */
export const ITEM_POINTS: readonly { x: number; z: number }[] = [0, 1, 2, 3].map((i) => ({ x: -7, z: 3 * i - 5 }));
export const SPOT_POINTS: readonly { x: number; z: number }[] = [0, 1, 2, 3].map((i) => ({ x: 7, z: 3 * i - 5 }));
export const SOFA_POINT = { x: -5, z: 0 } as const;
export const SOFA_SPOT = { x: 5, z: 0 } as const;
/** Both players must stand this close to the sofa to lift it. */
export const LIFT_RADIUS = 2.7;
export const LEADER_SPEED = 2.4;
export const FOLLOW_OFFSET = 1.3;
/** The longest step between path samples. */
export const PATH_STEP = 0.12;

const NORMAL_SPEED = 4;
const PLAYER_HALF = 0.35;
const SOFA_LONG = 2;
const SOFA_SHORT = 0.7;
const ITEM_COUNT = 4;
const LEADER_ONLY = 'Only the sofa leader can do that.';
const PLACE_SOFA = 'Place the sofa first.';

export interface RescueState {
  itemsPlaced: boolean[];
  /** Join order; `held` is an item number. */
  players: { id: string; held: number | null }[];
  sofa: RescueSofa;
  /** Shared text about the latest accepted action; '' at start. */
  feedback: string;
}

type RescueView = Omit<RoomRescueState, keyof GameStateBase>;
type Carried = Extract<RescueSofa, { status: 'carried' }>;

const dist2d = (p: Vec3, o: { x: number; z: number }): number => Math.hypot(p.x - o.x, p.z - o.z);
const invalid = (message: string): InteractOutcome => ({ ok: false, message });
const changed: InteractOutcome = { ok: true, effect: { stateChanged: true } };
const carried = (s: RescueState): Carried | null => (s.sofa.status === 'carried' ? s.sofa : null);
const entry = (s: RescueState, id: string) => s.players.find((p) => p.id === id)!;
const partnerOf = (s: RescueState, id: string): string => s.players.find((p) => p.id !== id)!.id;
/** Half-extents of the sofa footprint. */
const sofaHalf = (vertical: boolean): [number, number] => (vertical ? [SOFA_SHORT, SOFA_LONG] : [SOFA_LONG, SOFA_SHORT]);
/** Where the follower stands for a leader at `p`. */
const followerPlace = (p: Vec3, vertical: boolean): Vec3 =>
  vertical ? { x: p.x, y: p.y, z: p.z - FOLLOW_OFFSET } : { x: p.x - FOLLOW_OFFSET, y: p.y, z: p.z };
const carry = (playerId: string, position: Vec3): Override => ({ playerId, position, reason: 'sofaCarry' });

/**
 * The practice collision rule for a footprint with half-extents (hx, hz) centred at (x, z): the
 * partition outside the doorway, or the room's outer walls.
 */
export function blocked(x: number, z: number, hx: number, hz: number): boolean {
  return (Math.abs(x) < hx + 0.25 && Math.abs(z) + hz > 1.45) || Math.abs(x) + hx > 10 || Math.abs(z) + hz > 8;
}

/** The round is won once the four items and the sofa are placed. */
function placed(s: RescueState): InteractOutcome {
  if (s.sofa.status === 'placed' && s.itemsPlaced.every(Boolean)) return { ok: true, effect: { end: 'win' } };
  return changed;
}

function interactItem(s: RescueState, playerId: string, i: number): InteractOutcome {
  if (carried(s)) return invalid(PLACE_SOFA);
  if (s.itemsPlaced[i]) return invalid('That item is already placed.');
  const me = entry(s, playerId);
  if (me.held === i) {
    me.held = null;
    s.feedback = 'Item returned.';
    return changed;
  }
  if (entry(s, partnerOf(s, playerId)).held === i) return invalid('Your teammate is already carrying this item.');
  if (me.held !== null) return invalid('Place what you are carrying first.');
  me.held = i;
  s.feedback = 'Carry it to the matching numbered outline.';
  return changed;
}

function interactSpot(s: RescueState, playerId: string, i: number): InteractOutcome {
  if (carried(s)) return invalid(PLACE_SOFA);
  const me = entry(s, playerId);
  if (me.held !== i) return invalid(`This outline belongs to item ${i + 1}.`);
  me.held = null;
  s.itemsPlaced[i] = true;
  s.feedback = 'Item placed.';
  return placed(s);
}

function lift(s: RescueState, view: RoundView, playerId: string): InteractOutcome {
  if (s.sofa.status !== 'atSource') return invalid('The sofa has already been lifted.');
  const ready = s.players.every((p) => p.held === null && dist2d(view.player(p.id).position, SOFA_POINT) <= LIFT_RADIUS);
  if (!ready) return invalid('Both teammates need empty hands and must stand near the sofa.');
  s.sofa = { status: 'carried', leaderId: playerId, vertical: true };
  s.feedback = 'Moving together. Turn the sofa to fit through the doorway.';
  const follower = carry(partnerOf(s, playerId), followerPlace(view.player(playerId).position, true));
  return { ok: true, effect: { stateChanged: true, overrides: [follower] } };
}

function rotate(s: RescueState, view: RoundView, playerId: string): InteractOutcome {
  const sofa = carried(s);
  if (!sofa || sofa.leaderId !== playerId) return invalid(LEADER_ONLY);
  const p = view.player(playerId).position;
  const turned = !sofa.vertical;
  if (Math.abs(p.x) < 2.3 || Math.abs(p.z) > 5.7 || blocked(p.x, p.z, ...sofaHalf(turned))) {
    return invalid('Move away from the wall before turning the sofa.');
  }
  sofa.vertical = turned;
  s.feedback = 'Sofa turned.';
  const follower = carry(partnerOf(s, playerId), followerPlace(p, turned));
  return { ok: true, effect: { stateChanged: true, overrides: [follower] } };
}

function placeSofa(s: RescueState, view: RoundView, playerId: string): InteractOutcome {
  // The one target whose leader check comes before range (plan decision 1).
  if (carried(s)?.leaderId !== playerId) return invalid(LEADER_ONLY);
  if (dist2d(view.player(playerId).position, SOFA_SPOT) > RESCUE_INTERACT_RADIUS) return invalid('Move closer to interact.');
  s.sofa = { status: 'placed' };
  s.feedback = 'Sofa placed.';
  return placed(s);
}

export const ROOM_RESCUE: GameModule<RescueState, RescueView> = {
  gameType: 'room-rescue',
  name: 'Room Rescue',
  roundMs: RESCUE_ROUND_MS,
  arena: { halfX: 9.6, halfZ: 7.7, speed: NORMAL_SPEED },
  spawns: RESCUE_SPAWNS,
  scoreMax: 5,
  targets: ROOM_RESCUE_TARGETS,
  correctionReasons: ['sofaCarry'],
  disconnect: { duringGrace: 'keepRunning', onExpiry: 'cancel' },

  start(view) {
    return {
      itemsPlaced: Array.from({ length: ITEM_COUNT }, () => false),
      players: view.players.map((p) => ({ id: p.id, held: null })),
      sofa: { status: 'atSource' },
      feedback: '',
    };
  },

  speed(s, _view, playerId) {
    return carried(s)?.leaderId === playerId ? LEADER_SPEED : NORMAL_SPEED;
  },

  checkMove(s, _view, playerId, from, to): MoveVerdict {
    const sofa = carried(s);
    if (sofa && sofa.leaderId !== playerId) return 'ignore';
    const [hx, hz] = sofa ? sofaHalf(sofa.vertical) : [PLAYER_HALF, PLAYER_HALF];
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / PATH_STEP));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (blocked(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, hx, hz)) return 'reject';
    }
    return 'allow';
  },

  afterMove(s, view, playerId): Effect {
    const sofa = carried(s);
    if (sofa?.leaderId !== playerId) return {};
    return { overrides: [carry(partnerOf(s, playerId), followerPlace(view.player(playerId).position, sofa.vertical))] };
  },

  interact(s, view, playerId, target): InteractOutcome {
    const [kind, n] = target.split('-');
    if ((kind === 'item' || kind === 'spot') && /^[0-3]$/.test(n ?? '')) {
      const i = Number(n);
      const point = (kind === 'item' ? ITEM_POINTS : SPOT_POINTS)[i]!;
      if (dist2d(view.player(playerId).position, point) > RESCUE_INTERACT_RADIUS) return invalid('Move closer to interact.');
      return kind === 'item' ? interactItem(s, playerId, i) : interactSpot(s, playerId, i);
    }
    switch (target) {
      case 'sofa':
        return lift(s, view, playerId);
      case 'rotate-sofa':
        return rotate(s, view, playerId);
      case 'sofa-spot':
        return placeSofa(s, view, playerId);
      default:
        // Defensive: the engine rejects targets outside `targets` before calling the module.
        return invalid('Move closer to interact.');
    }
  },

  onConnection(s, view): Effect {
    const sofa = carried(s);
    if (!sofa) return {};
    const oldLeader = view.player(sofa.leaderId);
    const other = view.players.find((p) => p.id !== sofa.leaderId)!;
    if (oldLeader.connected || !other.connected) return {};
    // Hand over: the sofa stays where it is, so the two players swap places.
    sofa.leaderId = other.id;
    s.feedback = 'Your teammate now leads the sofa.';
    return {
      stateChanged: true,
      overrides: [carry(other.id, { ...oldLeader.position }), carry(oldLeader.id, followerPlace(oldLeader.position, sofa.vertical))],
    };
  },

  view(s): RescueView {
    return {
      itemsPlaced: [...s.itemsPlaced],
      players: s.players.map((p) => ({ ...p })),
      sofa: { ...s.sofa },
      feedback: s.feedback,
    };
  },

  score: (s) => s.itemsPlaced.filter(Boolean).length + (s.sofa.status === 'placed' ? 1 : 0),
};
