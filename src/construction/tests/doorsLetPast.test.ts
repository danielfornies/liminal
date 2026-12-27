import type { ArchetypeId } from '../../design/archetypes';
import { archetypes } from '../../design/archetypes';
import { leafPose } from '../../shared/doorMath';
import type { Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { assembleChunk } from '../buildChunk';
import type { ChunkContext } from '../ChunkContext';
import { buildWalkGraph, flood, isEntered, openingCells } from '../walkGraph';

/** Rooms whose doorways open onto stairs and landings, where a leaf standing open has shut people in. */
const climbing: ArchetypeId[] = ['stairHall', 'exhibitionHall', 'schoolStairwell', 'sittingSteps', 'plantBasement'];

/** Which of the two chunks of an edge a chunk is, in the edge's order, by the side of it the edge lies on. */
const ownIndex: Record<Side, 0 | 1> = { n: 1, w: 1, s: 0, e: 0 };

/** Rooms of one archetype, one doorway of each standing a storey up its wall, as next to higher ground. */
const rooms = (id: ArchetypeId): ChunkContext[] =>
    [3, 41, 977, 202].flatMap((seed) => {
        const layout = new WorldLayout(seed, emptySave(), { zone: archetypes[id].zone, archetype: id });
        return Array.from({ length: 10 }, (_, index) => {
            const info = layout.commitInfo({ x: 3 + (index % 5) * 2, z: -5 + Math.floor(index / 5) * 3 });
            const raised = sides[index % sides.length];
            const shape = { kind: 'door', start: 7, end: 9 } as const;
            const edge = { ...info.edges[raised], shape, level: 4.5, rise: 4.5, opensInto: ownIndex[raised] };
            return assembleChunk({ ...info, edges: { ...info.edges, [raised]: edge } });
        });
    });

/** How many other openings can be walked to from each, with every door that swings standing `open` or not there. */
const waysBetween = (context: ChunkContext, open: boolean): number[] => {
    const graph = buildWalkGraph(context);
    const [ox, oz] = context.origin;
    for (const door of open ? context.hungDoors.filter(({ motion, painted }) => motion === 'swing' && !painted) : [])
        for (const leaf of door.leaves) {
            const { segment, bottom } = leafPose(door, leaf, 1);
            const [from, to] = segment.map(([x, z]): Vec2 => [x + ox, z + oz]);
            const foot = bottom + context.info.elevation;
            const radius = door.thickness / 2 + 0.005;
            graph.block({ shape: 'segment', from, to, radius, bottom: foot, top: foot + door.height });
        }
    const openings = openingCells(context, graph);
    return openings.map(({ side, cells }) => {
        const reached = flood(graph, cells);
        return openings.filter((other) => other.side !== side && isEntered(graph, reached, other.cells)).length;
    });
};

describe('doors standing open', () => {
    test.each(climbing)('leave the way through %s open', (id) => {
        let swinging = 0;
        for (const context of rooms(id)) {
            const hung = context.hungDoors.filter(({ motion, painted }) => motion === 'swing' && !painted);
            if (!hung.length) continue;

            swinging += hung.length;
            expect(waysBetween(context, true)).toEqual(waysBetween(context, false));
        }
        expect(swinging).toBeGreaterThan(0);
    });
});
