import type { GameStateBase, TinyTrainTeamState, Vec3 } from '../../contracts';
import { TINY_TRAIN_TEAM_TARGETS } from '../../contracts';
import type { MoveVerdict } from '../movement';
import { pathHitsFurniture, type FurnitureBox } from './furniture';
import type { Effect, GameModule, InteractOutcome, RoundView } from './types';

export const TRAIN_ROUND_MS = 120_000;
export const TRAIN_INTERACT_RADIUS = 1.9;
/** Rail n's marker (Train §4). */
export const RAIL_POINTS: readonly { x: number; z: number }[] = [0, 1, 2, 3, 4, 5].map((n) => ({ x: 3 * n - 6, z: 0 }));
export const TRAIN_SPAWNS: readonly [Vec3, Vec3] = [
  { x: -3, y: 0, z: 6 },
  { x: 0, y: 0, z: 6 },
];
export const SUPPLY_POINT = { x: -7, z: 6 } as const;
/** The station cabinet by the right spawn side (Train §4). */
export const TRAIN_FURNITURE: readonly FurnitureBox[] = [{ x: 8.2, z: 5.3, halfX: 1.4, halfZ: 0.75 }];
/** The train reaches segment n at startedAt + FIRST_ARRIVAL_MS + SEGMENT_MS * n. */
export const FIRST_ARRIVAL_MS = 35_000;
export const SEGMENT_MS = 10_000;

const RAIL_COUNT = 6;
const MOVE_RANGE = 'Move closer to interact.';

export interface TrainState {
  railsPlaced: boolean[];
  /** Join order; `rail` is the held rail's orientation, null for empty hands. */
  players: { id: string; rail: 'horizontal' | 'vertical' | null }[];
  trainStep: number;
  mistakes: number;
  /** Shared text about the latest accepted action; '' at start. */
  feedback: string;
}

type TrainView = Omit<TinyTrainTeamState, keyof GameStateBase>;

const dist2d = (p: { x: number; z: number }, o: { x: number; z: number }): number => Math.hypot(p.x - o.x, p.z - o.z);
const invalid = (message: string): InteractOutcome => ({ ok: false, message });
const changed: InteractOutcome = { ok: true, effect: { stateChanged: true } };
const entry = (s: TrainState, id: string) => s.players.find((p) => p.id === id)!;

function interactSupply(s: TrainState, playerId: string): InteractOutcome {
  const me = entry(s, playerId);
  if (me.rail !== null) return invalid('Place your rail first.');
  me.rail = 'horizontal';
  s.feedback = 'Match the rail to a numbered route marker.';
  return changed;
}

function rotate(s: TrainState, playerId: string): InteractOutcome {
  const me = entry(s, playerId);
  if (me.rail === null) return invalid('Pick up a rail first.');
  me.rail = me.rail === 'horizontal' ? 'vertical' : 'horizontal';
  s.feedback = `Rail turned: ${me.rail}.`;
  return changed;
}

function interactRail(s: TrainState, playerId: string, i: number): InteractOutcome {
  if (s.railsPlaced[i]) return invalid('That rail is already placed.');
  const me = entry(s, playerId);
  if (me.rail === null) return invalid('Fetch a rail from the supply rack.');
  if (me.rail === 'vertical') {
    s.mistakes += 1;
    s.feedback = 'Turn the rail to match the horizontal route.';
    return changed;
  }
  me.rail = null;
  s.railsPlaced[i] = true;
  s.feedback = 'Rail placed. Keep building ahead of the train.';
  return changed;
}

export const TINY_TRAIN_TEAM: GameModule<TrainState, TrainView> = {
  gameType: 'tiny-train-team',
  name: 'Tiny Train Team',
  roundMs: TRAIN_ROUND_MS,
  arena: { halfX: 9.6, halfZ: 7.7, speed: 4 },
  spawns: TRAIN_SPAWNS,
  scoreMax: 6,
  targets: TINY_TRAIN_TEAM_TARGETS,
  correctionReasons: [],
  disconnect: { duringGrace: 'keepRunning', onExpiry: 'cancel' },

  start(view) {
    return {
      railsPlaced: Array.from({ length: RAIL_COUNT }, () => false),
      players: view.players.map((p) => ({ id: p.id, rail: null })),
      trainStep: 0,
      mistakes: 0,
      feedback: '',
    };
  },

  checkMove(_s, _view, _playerId, from, to): MoveVerdict {
    return pathHitsFurniture(TRAIN_FURNITURE, from, to) ? 'reject' : 'allow';
  },

  interact(s, view, playerId, target): InteractOutcome {
    if (target === 'rotate-track') return rotate(s, playerId);
    const [kind, n] = target.split('-');
    const point = target === 'supply' ? SUPPLY_POINT : kind === 'rail' && /^[0-5]$/.test(n ?? '') ? RAIL_POINTS[Number(n)] : undefined;
    // Defensive: the engine rejects targets outside `targets` before calling the module.
    if (!point || dist2d(view.player(playerId).position, point) > TRAIN_INTERACT_RADIUS) return invalid(MOVE_RANGE);
    return target === 'supply' ? interactSupply(s, playerId) : interactRail(s, playerId, Number(n));
  },

  /** Checks every due arrival in order against absolute times, so a late tick cannot skip a gap. */
  tick(s, view): Effect {
    const before = s.trainStep;
    while (s.trainStep < RAIL_COUNT && view.now >= view.startedAt + FIRST_ARRIVAL_MS + SEGMENT_MS * s.trainStep) {
      if (!s.railsPlaced[s.trainStep]) return { end: 'loss' };
      s.trainStep += 1;
    }
    if (s.trainStep === RAIL_COUNT && before < RAIL_COUNT) return { end: 'win' };
    return s.trainStep > before ? { stateChanged: true } : {};
  },

  onConnection(s, _view, playerId, connected): Effect {
    const me = entry(s, playerId);
    if (connected || me.rail === null) return {};
    me.rail = null;
    s.feedback = 'A rail went back to the supply.';
    return { stateChanged: true };
  },

  view(s): TrainView {
    return {
      railsPlaced: [...s.railsPlaced],
      players: s.players.map((p) => ({ ...p })),
      trainStep: s.trainStep,
      mistakes: s.mistakes,
      feedback: s.feedback,
    };
  },

  score: (s) => s.railsPlaced.filter(Boolean).length,
};
