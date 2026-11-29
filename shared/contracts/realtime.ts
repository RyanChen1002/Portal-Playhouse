import type { AvatarId, ErrorCode, Result } from './types';

export type Vec3 = { x: number; y: number; z: number };
export type RoomId = string; // 'lobby' | 'portal' | 'workshop' | 'cafe' | 'rescue' | 'train' in this release
export const GAME_TYPES = ['portal-partners', 'power-up-workshop', 'playhouse-cafe', 'room-rescue', 'tiny-train-team'] as const;
export type GameType = (typeof GAME_TYPES)[number];
/** Interaction targets are opaque ids; each game module decides which ones it accepts. */
export const TARGET_PATTERN = /^[A-Za-z0-9-]{1,32}$/;
export type PortalPartnersTarget = 'lever' | 'crystal-a' | 'crystal-b' | 'exit';
export type Outcome = 'win' | 'loss' | 'cancelled';
export type CancelReason = 'left' | 'disconnected' | 'error';
export type PersistenceStatus = 'pending' | 'saved' | 'failed';
export type CorrectionReason = 'rejected' | 'bridgeClosed' | 'sofaCarry';

export interface PlayerCard {
  id: string;
  displayName: string;
  avatarId: AvatarId;
}
export interface Presence extends PlayerCard {
  position: Vec3 | null;
  rotation: number;
  connected: boolean;
  ready: boolean;
}
export interface RoomSummary {
  id: RoomId;
  name: string;
  gameType: GameType;
  minPlayers: number;
  maxPlayers: number;
  status: 'waiting' | 'playing';
  players: PlayerCard[];
  sessionId: string | null;
  startedAt: string | null;
  durationSeconds: number;
  score: number | null;
  revision: number;
}
export interface GameStateBase {
  startedAt: string;
  durationSeconds: number;
  serverTime: string;
  /** When the win was held because a player is disconnected; null otherwise. */
  winHeldAt: string | null;
}
export interface PortalPartnersState extends GameStateBase {
  bridgeOpen: boolean;
  latched: boolean;
  crystals: [boolean, boolean];
}
export type PowerUpWorkshopTarget =
  | 'gear-0' | 'gear-1' | 'gear-2' | 'cable-0' | 'cable-1' | 'cable-2'
  | 'socket-0' | 'socket-1' | 'socket-2' | 'power-right';
export const POWER_UP_WORKSHOP_TARGETS: readonly PowerUpWorkshopTarget[] = [
  'gear-0', 'gear-1', 'gear-2', 'cable-0', 'cable-1', 'cable-2',
  'socket-0', 'socket-1', 'socket-2', 'power-right',
];
export interface PowerUpWorkshopState extends GameStateBase {
  level: number; // 1..5
  gears: [number, number, number]; // 0..3
  gearTargets: [number, number, number]; // 1..3
  sockets: [boolean, boolean, boolean];
  socketCables: [number, number, number]; // 0 = A, 1 = B, 2 = C
  held: [number | null, number | null]; // join order
  mistakes: number;
  feedback: string; // shared text about the latest accepted action; '' at start
}
export type PlayhouseCafeTarget = 'salad' | 'soup' | 'board' | 'stove' | 'serve' | 'bin';
export const PLAYHOUSE_CAFE_TARGETS: readonly PlayhouseCafeTarget[] = ['salad', 'soup', 'board', 'stove', 'serve', 'bin'];
export type Dish = 'salad' | 'soup';
export type CafeItem = 'raw-salad' | 'raw-soup' | 'salad' | 'soup';
export interface PlayhouseCafeState extends GameStateBase {
  orders: Dish[]; // ['salad', 'soup', 'salad', 'soup']
  completedOrders: number; // 0..4; orders[completedOrders] is the current order
  players: { id: string; held: CafeItem | null; served: number }[]; // join order
  preparation: { dish: Dish; playerId: string; remainingMs: number } | null;
  requiredOrderPlayerId: string | null; // set only while the final order is reserved
  mistakes: number;
  feedback: string; // shared text about the latest accepted action; '' at start
}
export type RoomRescueTarget =
  | 'item-0' | 'item-1' | 'item-2' | 'item-3'
  | 'spot-0' | 'spot-1' | 'spot-2' | 'spot-3'
  | 'sofa' | 'rotate-sofa' | 'sofa-spot';
export const ROOM_RESCUE_TARGETS: readonly RoomRescueTarget[] = [
  'item-0', 'item-1', 'item-2', 'item-3',
  'spot-0', 'spot-1', 'spot-2', 'spot-3',
  'sofa', 'rotate-sofa', 'sofa-spot',
];
export type RescueSofa =
  | { status: 'atSource' }
  | { status: 'carried'; leaderId: string; vertical: boolean }
  | { status: 'placed' };
export interface RoomRescueState extends GameStateBase {
  itemsPlaced: boolean[]; // 4, by item number
  players: { id: string; held: number | null }[]; // join order; held is an item number
  sofa: RescueSofa;
  feedback: string; // shared text about the latest accepted action; '' at start
}
export type TinyTrainTeamTarget =
  | 'rail-0' | 'rail-1' | 'rail-2' | 'rail-3' | 'rail-4' | 'rail-5'
  | 'supply' | 'rotate-track';
export const TINY_TRAIN_TEAM_TARGETS: readonly TinyTrainTeamTarget[] = [
  'rail-0', 'rail-1', 'rail-2', 'rail-3', 'rail-4', 'rail-5',
  'supply', 'rotate-track',
];
export interface TinyTrainTeamState extends GameStateBase {
  railsPlaced: boolean[]; // 6, by route segment
  players: { id: string; rail: 'horizontal' | 'vertical' | null }[]; // join order; null = empty hands
  trainStep: number; // 0..6: the next segment the train must pass
  mistakes: number; // wrong-orientation attempts
  feedback: string; // shared text about the latest accepted action; '' at start
}
/** Each game's `game.state` fields; every `GAME_TYPES` entry must have one. */
export interface GameStateByType {
  'portal-partners': PortalPartnersState;
  'power-up-workshop': PowerUpWorkshopState;
  'playhouse-cafe': PlayhouseCafeState;
  'room-rescue': RoomRescueState;
  'tiny-train-team': TinyTrainTeamState;
}
export type GameStatePayload = {
  [G in GameType]: { sessionId: string; revision: number; gameType: G; state: GameStateByType[G] };
}[GameType];
export type SessionSnapshot = { [G in GameType]: { sessionId: string; gameType: G } & GameStateByType[G] }[GameType];
export interface GameFinished {
  sessionId: string;
  outcome: Outcome;
  score: number;
  persistenceStatus: PersistenceStatus;
  reason?: CancelReason;
}
export interface RoomSnapshot {
  roomId: RoomId;
  summary: RoomSummary | null; // null for the lobby
  players: Presence[];
  session: SessionSnapshot | null;
  revision: number;
}
export interface WorldSnapshot {
  self: { playerId: string; roomId: RoomId; position: Vec3 | null; rotation: number };
  room: RoomSnapshot;
  board: RoomSummary[];
  lastFinished: GameFinished | null;
}

export type ClientMessage =
  | { type: 'auth'; requestId: string; payload: { token: string } }
  | { type: 'auth.refresh'; requestId: string; payload: { token: string } }
  | { type: 'player.move'; requestId?: undefined; payload: { sequence: number; position: Vec3; rotation: number } }
  | { type: 'room.join'; requestId: string; payload: { roomId: RoomId } }
  | { type: 'room.leave'; requestId: string; payload: Record<string, never> }
  | { type: 'game.ready'; requestId: string; payload: { ready: boolean } }
  | { type: 'game.interact'; requestId: string; payload: { sessionId: string; actionId: string; target: string } }
  | { type: 'world.leave'; requestId: string; payload: Record<string, never> };

export type ServerMessage =
  | { type: 'request.accepted'; requestId: string; payload: unknown }
  | { type: 'request.error'; requestId: string | null; error: { code: ErrorCode; message: string } }
  | { type: 'world.snapshot'; payload: WorldSnapshot }
  | { type: 'room.snapshot'; payload: RoomSnapshot }
  | { type: 'player.joined'; payload: { player: Presence; revision: number } }
  | { type: 'player.left'; payload: { playerId: string; reason: 'moved' | 'left' | 'disconnected' | 'idle'; revision: number } }
  | { type: 'player.updated'; payload: { playerId: string; position: Vec3; rotation: number; sequence: number; revision: number } }
  | { type: 'player.connection'; payload: { playerId: string; connected: boolean; revision: number } }
  | { type: 'player.ready'; payload: { playerId: string; ready: boolean; revision: number } }
  | { type: 'player.corrected'; payload: { sequence: number; position: Vec3; rotation: number; reason: CorrectionReason } }
  | { type: 'room.updated'; payload: { room: RoomSummary } }
  | { type: 'game.state'; payload: GameStatePayload }
  | { type: 'game.finished'; payload: GameFinished }
  | { type: 'result.saved'; payload: { sessionId: string; resultId: string } }
  | { type: 'session.replaced'; payload: Record<string, never> };

export interface GameResult {
  id: string;
  sessionId: string;
  gameType: GameType;
  outcome: Outcome;
  cancelReason: CancelReason | null;
  score: number;
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
  players: PlayerCard[];
}

function invalid(message: string): Result<ClientMessage> {
  return { data: null, error: { code: 'VALIDATION_ERROR', message } };
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

function str(x: unknown, max: number): string | null {
  return typeof x === 'string' && x.length >= 1 && x.length <= max ? x : null;
}

function num(x: unknown): number | null {
  return typeof x === 'number' && Number.isFinite(x) ? x : null;
}

function vec3(x: unknown): Vec3 | null {
  if (!isRecord(x)) return null;
  const px = num(x.x);
  const py = num(x.y);
  const pz = num(x.z);
  return px === null || py === null || pz === null ? null : { x: px, y: py, z: pz };
}

/** Validates a raw text frame from a client. Never throws. */
export function parseClientMessage(raw: string): Result<ClientMessage> {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return invalid('Message is not valid JSON.');
  }
  if (!isRecord(value)) return invalid('Message must be a JSON object.');
  const { type } = value;
  if (typeof type !== 'string') return invalid('Message type is missing.');

  const payload = value.payload;
  if (!isRecord(payload)) return invalid('Message payload must be an object.');

  if (type === 'player.move') {
    const sequence = payload.sequence;
    const position = vec3(payload.position);
    const rotation = num(payload.rotation);
    if (typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 0) {
      return invalid('Move sequence is invalid.');
    }
    if (!position) return invalid('Move position is invalid.');
    if (rotation === null) return invalid('Move rotation is invalid.');
    return { data: { type, payload: { sequence, position, rotation } }, error: null };
  }

  const requestId = str(value.requestId, 64);
  if (requestId === null) return invalid('A request id of 1 to 64 characters is required.');

  switch (type) {
    case 'auth':
    case 'auth.refresh': {
      const token = str(payload.token, 4096);
      if (token === null) return invalid('Token is invalid.');
      return { data: { type, requestId, payload: { token } }, error: null };
    }
    case 'room.join': {
      const roomId = str(payload.roomId, 64);
      if (roomId === null) return invalid('Room id is invalid.');
      return { data: { type, requestId, payload: { roomId } }, error: null };
    }
    case 'room.leave':
    case 'world.leave':
      return { data: { type, requestId, payload: {} }, error: null };
    case 'game.ready': {
      if (typeof payload.ready !== 'boolean') return invalid('Ready must be true or false.');
      return { data: { type, requestId, payload: { ready: payload.ready } }, error: null };
    }
    case 'game.interact': {
      const sessionId = str(payload.sessionId, 64);
      const actionId = str(payload.actionId, 64);
      const target = payload.target;
      if (sessionId === null || actionId === null) return invalid('Session or action id is invalid.');
      if (typeof target !== 'string' || !TARGET_PATTERN.test(target)) return invalid('Interaction target is invalid.');
      return {
        data: { type, requestId, payload: { sessionId, actionId, target } },
        error: null,
      };
    }
    default:
      return invalid('Unknown message type.');
  }
}
