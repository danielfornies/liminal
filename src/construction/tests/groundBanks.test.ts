import { describe, expect, it } from 'vitest';
import { bankBetween, bankLift, isBlownBare } from '../../design/groundBanks';
import { worldConfig } from '../../design/worldConfig';
import type { BankKind } from '../../types/chunk';
import type { Vec2 } from '../../types/geometry';
import { type ChunkCoordinates, sides, type ZoneId } from '../../types/world';
import { chunkKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { wallFacePoint } from '../edgeFrame';
import { worldGroundHeight } from '../terrain';

const seed = 11;
const size = worldConfig.chunkSize;

/** The chunks up to `reach` away from the start of a world of one zone, and every edge between two of them. */
const landOf = (zone: ZoneId, reach: number) => {
    const layout = new WorldLayout(seed, emptySave(), { zone });
    const along = Array.from({ length: reach * 2 + 1 }, (_, index) => index - reach);
    const chunks = along.flatMap((x) => along.map((z): ChunkCoordinates => ({ x, z })));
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
    const edges = chunks.flatMap((chunk) =>
        sides.map((side) => ({
            side,
            info: infoOf(chunk),
            near: terrainOf(chunk),
            far: terrainOf(neighborOf(chunk, side)),
            /** Where the edge runs in the world, half a metre apart. */
            points: Array.from({ length: size * 2 + 1 }, (_, step): Vec2 => {
                const [x, , z] = wallFacePoint(side, step / 2, 0, -worldConfig.wallHalfThickness);
                return [chunk.x * size + x, chunk.z * size + z];
            }),
        })),
    );
    return edges;
};

// The swamps close few of their edges, so it takes more of them to meet some.
const lands: readonly [BankKind, ZoneId, number][] = [
    ['slag', 'gasworks', 3],
    ['mire', 'swamp', 6],
];

describe.each(lands)('the banks of %s', (kind, zone, reach) => {
    const edges = landOf(zone, reach);

    it('are one heap, whichever of the chunks beside them is asked', () => {
        for (const { near, far, points } of edges) {
            for (const [x, z] of points)
                for (const aside of [-0.25, 0, 0.25]) {
                    const point: Vec2 = [x + aside, z + aside];
                    const [here, there] = [near.ground.banks, far.ground.banks];
                    expect(bankLift(seed, here, point)).toBeCloseTo(bankLift(seed, there, point), 6);
                    expect(isBlownBare(seed, here, point)).toBe(isBlownBare(seed, there, point));
                }
            for (const point of points)
                expect(worldGroundHeight(near, point)).toBeCloseTo(worldGroundHeight(far, point), 6);
        }
    });

    it('stand along every closed edge between two such places and leave the ways through free', () => {
        let banks = 0;
        for (const { side, info, points } of edges) {
            const { shape, neighbor } = info.edges[side];
            if (bankBetween(info.record, neighbor) !== kind) continue;

            const lifts = points.map((point) => bankLift(seed, info.ground.banks, point));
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
