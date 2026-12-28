import { worldConfig } from '../../design/worldConfig';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { chooseFloorRegion } from '../../world/WorldPhysics';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import { wallFacePoint } from '../edgeFrame';

const level = 4.5;

/** Terraces in a cornfield, chunk by chunk, their higher ground beyond an open `side`. */
const terracesUnder = (side: Side, index: number) => {
    const layout = new WorldLayout(3333, emptySave(), { zone: 'cornfield', archetype: 'scarecrowField' });
    const info = layout.commitInfo({ x: 3 + index * 2, z: -5 });
    const flat = { shape: { kind: 'open' }, level: 0, rise: 0 } as const;
    const edges = {
        n: { ...info.edges.n, ...flat },
        e: { ...info.edges.e, ...flat },
        s: { ...info.edges.s, ...flat },
        w: { ...info.edges.w, ...flat },
    };
    return assembleChunk({
        ...info,
        record: { ...info.record, archetype: 'terraces' },
        edges: { ...edges, [side]: { ...edges[side], level, rise: level } },
    });
};

test.each(sides)('terraces in the open leave no crack to the higher ground %s of them', (side) => {
    for (let index = 0; index < 3; index++) {
        const context = terracesUnder(side, index);
        const { floorRegions } = context.contents();
        const [x, z] = [context.info.coordinates.x, context.info.coordinates.z].map((at) => at * worldConfig.chunkSize);
        for (let depth = 0.01; depth < 1; depth += 0.03) {
            const [px, , pz] = wallFacePoint(side, worldConfig.chunkSize / 2, 0, depth - worldConfig.wallHalfThickness);
            const point: Vec2 = [x + px, z + pz];
            const region = chooseFloorRegion(floorRegions, point, (context.info.record.elevation ?? 0) + level);
            expect({ index, depth, height: region?.height }).toMatchObject({
                height: (context.info.record.elevation ?? 0) + level,
            });
        }
    }
});
