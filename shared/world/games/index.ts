import type { GameType } from '../../contracts';
import { PLAYHOUSE_CAFE } from './playhouse-cafe';
import { PORTAL_PARTNERS } from './portal-partners';
import { POWER_UP_WORKSHOP } from './power-up-workshop';
import { ROOM_RESCUE } from './room-rescue';
import { TINY_TRAIN_TEAM } from './tiny-train-team';
import type { GameModule } from './types';

export * from './types';
export { PORTAL_PARTNERS } from './portal-partners';
export { POWER_UP_WORKSHOP } from './power-up-workshop';
export { PLAYHOUSE_CAFE } from './playhouse-cafe';
export { ROOM_RESCUE } from './room-rescue';
export { TINY_TRAIN_TEAM } from './tiny-train-team';

export const GAMES: readonly GameModule[] = [PORTAL_PARTNERS, POWER_UP_WORKSHOP, PLAYHOUSE_CAFE, ROOM_RESCUE, TINY_TRAIN_TEAM];

export function gameModule(gameType: GameType): GameModule {
  const found = GAMES.find((g) => g.gameType === gameType);
  if (!found) throw new Error(`Unknown game type: ${gameType}`);
  return found;
}
