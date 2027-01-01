import { describe, expect, it } from 'vitest';
import { drawChunk } from '../../construction/buildChunk';
import { colliderBounds, distanceBetween } from '../../shared/geometry';
import { lerp } from '../../shared/math';
import { distanceToRect, rectContains } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { ChunkCoordinates, Collider } from '../../types/world';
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
    const { layout, bay } = walkedToCove(2);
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

                expect(drawChunk(info).contents.fixtures.length).toBeGreaterThanOrEqual(info.lampsOut.lamps.length);
                const level = layout.seaLevelNear({ x, z }) ?? 0;
                depths.push(
                    ...info.lampsOut.lamps.map(([u, v]) => layout.seaAt([x * 16 + u, z * 16 + v], level).depth),
                );
            }
        expect(depths.length).toBeGreaterThan(4);
        expect(Math.min(...depths)).toBeLessThan(0);
        expect(Math.max(...depths)).toBeGreaterThan(5);
    });

    it('can be walked along the lamps, with nothing standing across the way', () => {
        // The road along a cove may have a railing, and the row goes through that.
        for (const { layout, bay } of [walkedToCove(2), walkedToCove(9), walkedToCove(13)]) {
            const way = layout.save.waysOut?.[bay];
            expect(way).toBeTruthy();
            if (!way) continue;

            const [from, to] = [way.shore, way.bed];
            for (let x = Math.min(from.x, to.x) - 1; x <= Math.max(from.x, to.x) + 1; x++)
                for (let z = Math.min(from.z, to.z) - 1; z <= Math.max(from.z, to.z) + 1; z++) {
                    const info = layout.commitInfo({ x, z });
                    if (!info.lampsOut || chunkKey({ x, z }) === chunkKey(to)) continue;

                    // What a drawn chunk holds is in world coordinates, and the row in the chunk's own.
                    const inWorld = ([u, v]: Vec2): Vec2 => [x * 16 + u, z * 16 + v];
                    const [start, end] = [inWorld(info.lampsOut.from), inWorld(info.lampsOut.to)];
                    const lamps = info.lampsOut.lamps.map(inWorld);
                    const room = { x0: x * 16, z0: z * 16, x1: x * 16 + 16, z1: z * 16 + 16 };
                    const isLamp = (collider: Collider) =>
                        collider.shape === 'circle' && lamps.some((at) => distanceBetween(at, collider.center) < 0.1);
                    // A box with a top is the ground's own edge between two rooms, which is stepped over.
                    const standing = drawChunk(info).contents.colliders.filter(
                        (collider) => !isLamp(collider) && !(collider.shape === 'box' && collider.top !== undefined),
                    );
                    const steps = Math.ceil(distanceBetween(start, end) * 2);
                    const across = standing.filter((collider) =>
                        Array.from({ length: steps + 1 }, (_, step) => step / steps).some((part) => {
                            const at: Vec2 = [lerp(start[0], end[0], part), lerp(start[1], end[1], part)];
                            return rectContains(room, at) && distanceToRect(at, colliderBounds(collider)) < 0.35;
                        }),
                    );
                    expect(across).toEqual([]);
                }
        }
    });

    it('is kept by the save', () => {
        const saved = parseSave(JSON.parse(JSON.stringify(layout.save)));
        expect(saved.waysOut).toEqual(layout.save.waysOut);
    });
});
