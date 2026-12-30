import { afterEach, describe, expect, test } from 'vitest';
import { typedKeys } from '../../shared/objects';
import { type EdgeKind, edgeKinds, sides, type ZoneId } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { circulationAxis, circulations, wayBetween } from '../circulation';
import { latestJourney, useJourneyEdition } from '../journey';

const planned: ZoneId[] = typedKeys(circulations);
const seed = 11;
const side = 24;

type Step = { along: boolean; kind: EdgeKind; share: number };

/** Every pair of rooms side by side in a stretch of `zone`, with how likely each kind of edge is between them. */
const stepsIn = (zone: ZoneId): Step[] =>
    Array.from({ length: side * side }, (_, index) => ({ x: index % side, z: Math.floor(index / side) })).flatMap(
        (chunk) =>
            [
                { x: chunk.x + 1, z: chunk.z },
                { x: chunk.x, z: chunk.z + 1 },
            ].flatMap((next): Step[] => {
                const way = wayBetween(seed, zone, [chunk, next]);
                if (!way) return [];

                const total = edgeKinds.reduce((sum, kind) => sum + (way.odds[kind] ?? 0), 0);
                const along = (next.z === chunk.z ? 'x' : 'z') === circulationAxis(seed, zone, chunk);
                return edgeKinds.map((kind) => ({ along, kind, share: (way.odds[kind] ?? 0) / total }));
            }),
    );

/** How common each kind of edge is in a place, along its lines and across them, and how much that varies from room to room. */
const signatureOf = (zone: ZoneId): number[] => {
    const steps = stepsIn(zone);
    return [true, false].flatMap((along) =>
        edgeKinds.flatMap((kind) => {
            const shares = steps.filter((step) => step.along === along && step.kind === kind).map(({ share }) => share);
            const mean = shares.reduce((sum, share) => sum + share, 0) / shares.length;
            const spread = Math.sqrt(shares.reduce((sum, share) => sum + (share - mean) ** 2, 0) / shares.length);
            return [mean, spread];
        }),
    );
};

describe('the ways through each built place', () => {
    afterEach(() => useJourneyEdition(seed, latestJourney));

    test('are laid in no world planned before them', () => {
        useJourneyEdition(seed, 39);
        for (const zone of planned) expect(stepsIn(zone), zone).toEqual([]);
    });

    test('wall no room in that lies within a plan', () => {
        for (const zone of planned)
            for (let x = -12; x < 12; x++)
                for (let z = -12; z < 12; z++) {
                    const ways = sides.map((side) => wayBetween(seed, zone, [{ x, z }, neighborOf({ x, z }, side)]));
                    if (ways.some((way) => !way)) continue;

                    const isSure = ways.some((way) => (way?.odds.wall ?? 0) === 0);
                    const allWalls = ways.reduce((odds, way) => odds * (way?.odds.wall ?? 0), 1);
                    expect(isSure || allWalls < 0.02, `${zone} ${x},${z}`).toBe(true);
                }
    });

    test('differ from place to place', () => {
        const signatures = planned.map((zone) => ({ zone, signature: signatureOf(zone) }));
        for (const [index, one] of signatures.entries())
            for (const other of signatures.slice(index + 1)) {
                const apart = Math.hypot(...one.signature.map((value, at) => value - other.signature[at]));
                expect(apart, `${one.zone} and ${other.zone}`).toBeGreaterThan(0.1);
            }
    });
});
