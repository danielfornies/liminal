import type { WorldPlan } from '../../types/world';
import { arrival } from './arrival';
import { gildedRooms } from './gildedRooms';
import { lastWashroom } from './lastWashroom';

/**
 * The curated world: one long walk from the bedroom to the exit, made by hand, act after act, each act in a
 * file of its own (`design/AGENTS.md` § The curated world). Add an act in walk order.
 */
export const curatedWorld: WorldPlan = {
    name: 'First Draft',
    seed: 20261219,
    exit: { x: 1, z: -9 },
    acts: { arrival, gildedRooms, lastWashroom },
};
