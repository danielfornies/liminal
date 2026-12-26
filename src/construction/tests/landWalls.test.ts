import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import { type Side, sides, type ZoneId } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { openSpanOf } from '../edgeFrame';
import { drawLandWall } from '../elements/landFace';
import { drawOuterWalls } from '../elements/outerWalls';
import { MeshBatcher } from '../MeshBatcher';
import { type EdgeOwner, edgeCrest, edgeOpeningHeight, edgeOpeningLevel } from '../walls';

const size = worldConfig.chunkSize;
const chunks = Array.from({ length: 60 }, (_, index) => ({ x: (index % 10) - 5, z: Math.floor(index / 10) * 3 - 8 }));

/** The chunks of a dream of `zone` alone, each as the owner of its walls. */
const ownersIn = (zone: ZoneId): EdgeOwner[] => {
    const layout = new WorldLayout(5, emptySave(), { zone });
    return chunks.map((coordinates) => {
        const info = layout.plannedInfo(coordinates);
        const { enclosure, ceilingHeight } = info.zone;
        return { info, isOutdoor: enclosure === 'outdoor', ceilingHeight, size, groundHeight: () => 0 };
    });
};

const trianglesOf = (draw: (mesh: MeshBatcher) => void): number[][][] => {
    const mesh = new MeshBatcher([0, 0]);
    draw(mesh);
    return mesh.entries().flatMap(({ positions }) =>
        Array.from({ length: positions.length / 9 }, (_, index) => {
            const at = index * 9;
            return [0, 3, 6].map((corner) => Array.from(positions.slice(at + corner, at + corner + 3)));
        }),
    );
};

const alongOf = (side: Side, [x, , z]: number[]): number => (side === 'n' || side === 's' ? x : z);

describe('walls that are the land itself', () => {
    test.each(['swamp', 'cemetery', 'winter'] as const)('no way out of %s is covered by the land over it', (zone) => {
        let ways = 0;
        for (const owner of ownersIn(zone))
            for (const side of sides) {
                const span = openSpanOf(owner.info.edges[side].shape);
                if (!span || !edgeCrest(owner, side)) continue;

                ways++;
                const head = edgeOpeningLevel(owner, side) + edgeOpeningHeight(owner, side);
                const isOver = (corners: number[][]) =>
                    Math.max(...corners.map((corner) => alongOf(side, corner))) > span[0] + 0.05 &&
                    Math.min(...corners.map((corner) => alongOf(side, corner))) < span[1] - 0.05;
                for (const column of [0.8, 2]) {
                    const over = trianglesOf((mesh) =>
                        drawLandWall(owner, mesh, side, { column, row: 1, proud: 0.03 }),
                    ).filter(isOver);
                    for (const corners of over)
                        expect(Math.min(...corners.map(([, up]) => up))).toBeGreaterThanOrEqual(head);
                }
            }
        expect(ways).toBeGreaterThan(0);
    });

    test('no crest sinks under the wall it stands on', () => {
        const crests = ownersIn('swamp').flatMap((owner) => sides.flatMap((side) => edgeCrest(owner, side) ?? []));
        expect(crests.length).toBeGreaterThan(0);
        for (const { crest, lowest } of crests)
            for (let along = 0; along <= size; along += 0.5) expect(crest(along)).toBeGreaterThanOrEqual(lowest - 1e-6);
    });
});

test('a building shows its outside only over the rooms beside it', () => {
    for (const owner of ownersIn('school')) {
        const rises = sides.map(
            (side) => owner.info.edges[side].rise + zones[owner.info.edges[side].neighbor.zone].ceilingHeight,
        );
        const least = Math.min(...rises, owner.info.zone.ceilingHeight);
        const taller = { ...owner, ceilingHeight: owner.ceilingHeight + 6 };
        for (const corners of trianglesOf((mesh) => drawOuterWalls(taller, mesh)))
            expect(Math.min(...corners.map(([, up]) => up))).toBeGreaterThan(least - 0.1);
    }
});
