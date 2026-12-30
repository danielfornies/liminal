import { hashUnit } from '../shared/random';
import type { ZoneId } from '../types/world';
import { zones } from './zones';

/** The zone of the convent on the cliff (`zones/cliffs.ts`). */
export const cliffZone = 'cliffTerraces' satisfies ZoneId;

/** The share of the closed edges between two of its terraces where one ends in a railing; at the rest stands the cliff. */
const railedShare = 0.6;

/**
 * Whether a closed edge between places of zones `a` and `b` is a railing to look out over, rather than living rock: the
 * same from both sides. Toward open country that has no rock of its own it always is, so the view is never shut out there.
 */
export const endsInRail = (seed: number, key: string, [a, b]: readonly [ZoneId, ZoneId]): boolean => {
    if (a !== cliffZone && b !== cliffZone) return false;
    if (a === b) return hashUnit(seed, 'terrace edge', key) < railedShare;

    const { enclosure, form } = zones[a === cliffZone ? b : a];
    return enclosure === 'outdoor' && !form?.crags;
};
