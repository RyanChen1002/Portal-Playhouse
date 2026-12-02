import type { CafeItem, Dish, GameStateBase, PlayhouseCafeState, PlayhouseCafeTarget, Vec3 } from '../../contracts';
import { PLAYHOUSE_CAFE_TARGETS } from '../../contracts';
import type { MoveVerdict } from '../movement';
import type { Effect, GameModule, InteractOutcome, RoundView } from './types';

export const CAFE_ROUND_MS = 180_000;
export const CAFE_SPAWNS: readonly [Vec3, Vec3] = [
  { x: -3, y: 0, z: 6 },
  { x: 0, y: 0, z: 6 },
];
export const CAFE_INTERACT_RADIUS = 1.9;
export const CAFE_POINTS: Readonly<Record<PlayhouseCafeTarget, { x: number; z: number }>> = {
  salad: { x: -7, z: -5 },
  soup: { x: -3, z: -5 },
  board: { x: 2, z: -5 },
  stove: { x: 7, z: -5 },
  serve: { x: 6, z: 4 },
  bin: { x: -7, z: 4 },
};
/** Furniture boxes in the X/Z plane: centre and half-extents (Cafe §4). */
export const CAFE_FURNITURE: readonly { x: number; z: number; halfX: number; halfZ: number }[] = [
  { x: -7, z: -5, halfX: 1.7, halfZ: 1.1 },
  { x: -3, z: -5, halfX: 1.7, halfZ: 1.1 },
  { x: 2, z: -5, halfX: 1.7, halfZ: 1.1 },
  { x: 7, z: -5, halfX: 1.7, halfZ: 1.1 },
  { x: 6, z: 4, halfX: 1.8, halfZ: 0.9 },
  { x: -7, z: 4, halfX: 0.8, halfZ: 0.8 },
  { x: -9.2, z: 5.7, halfX: 0.9, halfZ: 1.7 },
];
export const PREP_MS = 2500;
export const PREP_RADIUS = 2.4;
export const CAFE_ORDERS: readonly Dish[] = ['salad', 'soup', 'salad', 'soup'];

const SAMPLE_STEP = 0.1;
const TEAMMATE = 'Your teammate must complete the last order.';

export interface CafeState {
  /** Player ids in join order. */
  ids: [string, string];
  /** Item held, by player id; absent when empty-handed. */
  held: Map<string, CafeItem>;
  /** Orders served, by player id. */
  served: Map<string, number>;
  completed: number;
  prep: { dish: Dish; playerId: string; doneAt: number } | null;
  mistakes: number;
  /** Shared text about the latest accepted action; '' at start. */
  feedback: string;
}

type CafeView = Omit<PlayhouseCafeState, keyof GameStateBase>;

const dist2d = (p: Vec3, o: { x: number; z: number }): number => Math.hypot(p.x - o.x, p.z - o.z);
const invalid = (message: string): InteractOutcome => ({ ok: false, message });
const changed: InteractOutcome = { ok: true, effect: { stateChanged: true } };
const stationOf = (dish: Dish) => CAFE_POINTS[dish === 'salad' ? 'board' : 'stove'];
const servedBy = (s: CafeState, id: string): number => s.served.get(id) ?? 0;

/** The player the final order is reserved for: the only one with no order, once three are served. */
function requiredOrderPlayerId(s: CafeState): string | null {
  if (s.completed !== CAFE_ORDERS.length - 1) return null;
  const none = s.ids.filter((id) => servedBy(s, id) === 0);
  return none.length === 1 ? none[0]! : null;
}

function insideFurniture(x: number, z: number): boolean {
  return CAFE_FURNITURE.some((b) => Math.abs(x - b.x) < b.halfX && Math.abs(z - b.z) < b.halfZ);
}

export const PLAYHOUSE_CAFE: GameModule<CafeState, CafeView> = {
  gameType: 'playhouse-cafe',
  name: 'Playhouse Cafe',
  roundMs: CAFE_ROUND_MS,
  arena: { halfX: 9.6, halfZ: 7.7, speed: 4 },
  spawns: CAFE_SPAWNS,
  scoreMax: 4,
  targets: PLAYHOUSE_CAFE_TARGETS,
  correctionReasons: [],
  disconnect: { duringGrace: 'keepRunning', onExpiry: 'cancel' },

  start(view) {
    return {
      ids: [view.players[0].id, view.players[1].id],
      held: new Map(),
      served: new Map(),
      completed: 0,
      prep: null,
      mistakes: 0,
      feedback: '',
    };
  },

  checkMove(_s, _view, _playerId, from, to): MoveVerdict {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.max(1, Math.ceil(length / SAMPLE_STEP));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (insideFurniture(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t)) return 'reject';
    }
    return 'allow';
  },

  afterMove(s, view, playerId): Effect {
    const prep = s.prep;
    if (!prep || prep.playerId !== playerId) return {};
    if (dist2d(view.player(playerId).position, stationOf(prep.dish)) <= PREP_RADIUS) return {};
    s.prep = null;
    s.feedback = 'Preparation cancelled. Stay by the station.';
    return { stateChanged: true };
  },

  interact(s, view, playerId, target): InteractOutcome {
    // Defensive: the engine rejects targets outside `targets` before calling the module.
    const known = (PLAYHOUSE_CAFE_TARGETS as readonly string[]).includes(target);
    const point = known ? CAFE_POINTS[target as PlayhouseCafeTarget] : null;
    if (!point || dist2d(view.player(playerId).position, point) > CAFE_INTERACT_RADIUS) {
      return invalid('Move closer to interact.');
    }
    const required = requiredOrderPlayerId(s);
    const reserved = required !== null && required !== playerId;
    const holding = s.held.get(playerId);

    switch (target as PlayhouseCafeTarget) {
      case 'salad':
      case 'soup': {
        if (reserved) return invalid(TEAMMATE);
        if (holding) return invalid('Your hands are full. Serve or use the clear station.');
        const dish = target as Dish;
        s.held.set(playerId, dish === 'salad' ? 'raw-salad' : 'raw-soup');
        s.feedback = dish === 'salad' ? 'Carry ingredients to the board.' : 'Carry ingredients to the stove.';
        return changed;
      }
      case 'board':
      case 'stove': {
        const dish: Dish = target === 'board' ? 'salad' : 'soup';
        if (reserved) return invalid(TEAMMATE);
        if (holding !== `raw-${dish}`) return invalid(`This station needs raw ${dish} ingredients.`);
        if (s.prep) return invalid('Finish the current preparation first.');
        s.prep = { dish, playerId, doneAt: view.now + PREP_MS };
        s.feedback = `Preparing ${dish}. Stay near the station.`;
        return changed;
      }
      case 'serve': {
        if (reserved) return invalid(TEAMMATE);
        if (holding !== 'salad' && holding !== 'soup') return invalid('Bring a prepared dish to serve.');
        const order = CAFE_ORDERS[s.completed]!;
        if (holding !== order) {
          // A mistake is an accepted action, so both players see it at once.
          s.mistakes += 1;
          s.feedback = `Order needs prepared ${order}. Nothing served.`;
          return changed;
        }
        s.held.delete(playerId);
        s.completed += 1;
        s.served.set(playerId, servedBy(s, playerId) + 1);
        s.feedback = 'Order served!';
        if (s.completed === CAFE_ORDERS.length) return { ok: true, effect: { end: 'win' } };
        // The final order is now reserved: only its player may keep a preparation running.
        const reservedFor = requiredOrderPlayerId(s);
        if (reservedFor !== null && s.prep && s.prep.playerId !== reservedFor) s.prep = null;
        return changed;
      }
      case 'bin': {
        if (!holding) return invalid('Your hands are already empty.');
        s.held.delete(playerId);
        if (s.prep?.playerId === playerId) s.prep = null;
        s.feedback = 'Hands empty.';
        return changed;
      }
    }
  },

  tick(s, view): Effect {
    const prep = s.prep;
    if (!prep || view.now < prep.doneAt) return {};
    s.held.set(prep.playerId, prep.dish);
    s.prep = null;
    s.feedback = 'Dish ready. Take it to the serving counter.';
    return { stateChanged: true };
  },

  view(s, view: RoundView): CafeView {
    return {
      orders: [...CAFE_ORDERS],
      completedOrders: s.completed,
      players: s.ids.map((id) => ({ id, held: s.held.get(id) ?? null, served: servedBy(s, id) })),
      preparation: s.prep
        ? { dish: s.prep.dish, playerId: s.prep.playerId, remainingMs: Math.max(0, s.prep.doneAt - view.now) }
        : null,
      requiredOrderPlayerId: requiredOrderPlayerId(s),
      mistakes: s.mistakes,
      feedback: s.feedback,
    };
  },

  score: (s) => s.completed,
};
