import { describe, expect, it } from 'vitest';
import { drawChunk } from '../../construction/buildChunk';
import type { ChunkCoordinates } from '../../types/world';
import { chunkKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

/** A dream walked by the middle of its band as far as its cove, and the bay that is. */
const walkedToCove = (seed: number) => {
    const layout = new WorldLayout(seed, emptySave());
    void layout.exit;
    const bays = layout.journey?.bays;
    const bay = bays?.kinds.indexOf('cove') ?? -1;
    const until = bays?.bays[bay]?.to ?? 0;
    for (let along = 0; along <= until; along++) {
        const [key] = [...(layout.journey?.places ?? [])].find(
            ([, place]) => place.deadEnd === undefined && Math.round(place.along) === along,
        ) ?? [undefined];
        if (!key) continue;

        const [x, z] = key.split(',').map(Number);
        layout.dreamAhead({ x, z });
    }
    return { layout, bay };
};

describe('the way out of a cove along the bed', () => {
    const { layout, bay } = walkedToCove(3);
    const way = layout.save.waysOut?.[bay];

    it('ends at a lock that lets out further along the walk than the way down', () => {
        expect(way).toBeTruthy();
        if (!way) return;

        const lock = layout.save.locks?.[chunkKey(way.bed)];
        expect(lock).toBeDefined();
        expect(layout.commitInfo(way.bed).record.archetype).toBe('seaHatch');
        const { places } = layout.journey ?? {};
        const alongOf = (chunk: ChunkCoordinates) => places?.get(chunkKey(chunk))?.along ?? Number.NaN;
        const [down] = Object.values(layout.save.waysDown ?? {}).filter((along) => Number.isFinite(along));
        expect(lock && alongOf(neighborOf(lock.room, lock.opens))).toBeGreaterThan(down + 5);
    });

    it('is lit by a row of lamps from the beach to well under the water, every one of them standing', () => {
        if (!way) return;

        const [from, to] = [way.shore, way.bed];
        const depths: number[] = [];
        for (let x = Math.min(from.x, to.x) - 1; x <= Math.max(from.x, to.x) + 1; x++)
            for (let z = Math.min(from.z, to.z) - 1; z <= Math.max(from.z, to.z) + 1; z++) {
                const info = layout.commitInfo({ x, z });
                if (!info.lampsOut) continue;

                expect(drawChunk(info).contents.fixtures.length).toBeGreaterThanOrEqual(info.lampsOut.length);
                const level = layout.seaLevelNear({ x, z }) ?? 0;
                depths.push(...info.lampsOut.map(([u, v]) => layout.seaAt([x * 16 + u, z * 16 + v], level).depth));
            }
        expect(depths.length).toBeGreaterThan(4);
        expect(Math.min(...depths)).toBeLessThan(0);
        expect(Math.max(...depths)).toBeGreaterThan(5);
    });

    it('is kept by the save', () => {
        const saved = parseSave(JSON.parse(JSON.stringify(layout.save)));
        expect(saved.waysOut).toEqual(layout.save.waysOut);
    });
});
