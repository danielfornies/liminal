import { describe, expect, it } from 'vitest';
import { isBlownBare, isSlagEdge, slagLift } from '../../design/slagBanks';
import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { wallFacePoint } from '../edgeFrame';
import { worldGroundHeight } from '../terrain';

const seed = 11;
const size = worldConfig.chunkSize;
const layout = new WorldLayout(seed, emptySave(), { zone: 'gasworks' });
const reach = [-3, -2, -1, 0, 1, 2, 3];
const chunks = reach.flatMap((x) => reach.map((z): ChunkCoordinates => ({ x, z })));
const infos = new Map(
    [...chunks, ...chunks.flatMap((chunk) => sides.map((side) => neighborOf(chunk, side)))].map((chunk) => [
        chunkKey(chunk),
        layout.commitInfo(chunk),
    ]),
);

const infoOf = (chunk: ChunkCoordinates) => {
    const info = infos.get(chunkKey(chunk));
    if (!info?.ground) throw new Error(`No open ground at ${chunkKey(chunk)}`);

    return { ...info, ground: info.ground };
};

const terrainOf = (chunk: ChunkCoordinates) => {
    const { ground, elevation } = infoOf(chunk);
    return { ground, seed, origin: [chunk.x * size, chunk.z * size] satisfies Vec2, elevation, flatAreas: [] };
};

/** Every edge between two of the chunks, and where the points of it lie in the world, half a metre apart. */
const edges = chunks.flatMap((chunk) =>
    sides.map((side) => ({
        chunk,
        side,
        beyond: neighborOf(chunk, side),
        points: Array.from({ length: size * 2 + 1 }, (_, step): Vec2 => {
            const [x, , z] = wallFacePoint(side, step / 2, 0, -worldConfig.wallHalfThickness);
            return [chunk.x * size + x, chunk.z * size + z];
        }),
    })),
);

describe('the banks of slag', () => {
    it('are one heap, whichever of the chunks beside them is asked', () => {
        for (const { chunk, beyond, points } of edges) {
            const [near, far] = [terrainOf(chunk), terrainOf(beyond)];
            for (const [x, z] of points)
                for (const aside of [-0.25, 0, 0.25]) {
                    const point: Vec2 = [x + aside, z + aside];
                    expect(slagLift(seed, near.ground.slag, point)).toBeCloseTo(
                        slagLift(seed, far.ground.slag, point),
                        6,
                    );
                    expect(isBlownBare(seed, near.ground.slag, point)).toBe(isBlownBare(seed, far.ground.slag, point));
                }
            for (const point of points)
                expect(worldGroundHeight(near, point)).toBeCloseTo(worldGroundHeight(far, point), 6);
        }
    });

    it('stand along every closed edge of an open yard and leave the ways through free', () => {
        let banks = 0;
        for (const { chunk, side, points } of edges) {
            const { record, edges: around, ground } = infoOf(chunk);
            const { shape, neighbor } = around[side];
            if (!isSlagEdge(record, neighbor)) continue;

            const lifts = points.map((point) => slagLift(seed, ground.slag, point));
            if (shape.kind === 'wall') {
                banks++;
                expect(Math.min(...lifts.slice(6, -6))).toBeGreaterThan(0.5);
            } else if (shape.kind !== 'open') {
                const middle = Math.round(shape.start + shape.end);
                expect(lifts[middle]).toBeLessThan(0.1);
            }
        }
        expect(banks).toBeGreaterThan(5);
    });
});
