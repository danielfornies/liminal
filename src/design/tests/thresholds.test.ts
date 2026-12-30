import { describe, expect, test } from 'vitest';
import type { ZoneId } from '../../types/world';
import { chunkOfKey } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { journeyPlan } from '../journey';
import { deepestSeep, mannerOf, manners, thresholdOdds } from '../thresholds';
import { enclosureEdgeRules } from '../worldConfig';

const share = (from: ZoneId, into: ZoneId, kind: 'door' | 'wide'): number => {
    const odds = thresholdOdds(from, into, enclosureEdgeRules.indoor);
    return (odds[kind] ?? 0) / Object.values(odds).reduce((sum, weight) => sum + (weight ?? 0), 0);
};

describe('how each place comes into the next', () => {
    test('is not the same both ways', () => {
        expect(mannerOf('winter', 'hotel')).toBe(manners.drifts);
        expect(mannerOf('hotel', 'winter')).toBe(manners.heralds);
        expect(mannerOf('forest', 'street').rooms).toBeGreaterThan(mannerOf('courtyard', 'forest').rooms);
    });

    test('opens wide where places run together, and by doors where one is kept out', () => {
        expect(share('arcade', 'club', 'wide')).toBeGreaterThan(share('office', 'gallery', 'wide') * 2);
        expect(share('mainframe', 'gallery', 'door')).toBeGreaterThan(share('spa', 'nightPools', 'door'));
    });

    test('is felt rooms before its border, no deeper than its manner goes, and never from next door', () => {
        const steps = new Set<number>();
        for (const seed of [11, 4242]) {
            const layout = new WorldLayout(seed, emptySave());
            const rooms = [...journeyPlan(seed).places.keys()].map(chunkOfKey);
            for (const room of rooms.filter((_, index) => index % 3 === 0)) {
                const { record, edges } = layout.commitInfo(room);
                for (const seep of record.seeps ?? []) {
                    steps.add(seep.steps);
                    expect(seep.steps).toBeLessThan(mannerOf(seep.from, record.zone).rooms);
                    expect(edges[seep.side].shape.kind).not.toBe('wall');
                    expect(edges[seep.side].neighbor.zone).toBe(record.zone);
                }
            }
        }
        expect([...steps].sort()).toEqual(Array.from({ length: deepestSeep - 1 }, (_, index) => index + 1));
    });

    test('is kept with the room, so it is felt there as it was however the walk goes on', () => {
        const layout = new WorldLayout(11, emptySave());
        const [room] = [...journeyPlan(11).places.keys()].map(chunkOfKey).slice(40);
        const { record } = layout.commitInfo(room);
        expect(layout.commitInfo(room).record.seeps).toEqual(record.seeps);
        expect(new WorldLayout(11, structuredClone(layout.save)).commitInfo(room).record.seeps).toEqual(record.seeps);
    });
});
