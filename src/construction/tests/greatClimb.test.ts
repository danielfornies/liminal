import { sides } from '../../types/world';
import { sunkDoor, WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { flood, openingCells } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

/** The triangles and lights one chunk may cost, as `budget.test.ts` caps them. */
const most = { triangles: 150_000, lights: 32 };

type Room = { archetype: 'skyFoot' | 'fallenFoot' | 'hellChute'; zone: 'skyway' | 'fallenSky' };

/** A room with one opening `level` above its floor, or below it, on each side in turn, and the rest at the floor. */
const roomsAt = ({ archetype, zone }: Room, level: number) =>
    sides.map((side, index) => {
        const layout = new WorldLayout(41 + index, emptySave(), { zone, archetype });
        const info = layout.commitInfo({ x: 3, z: index - 5 });
        const edgeOf = (each: (typeof sides)[number]) => {
            const edge = info.edges[each];
            if (each !== side) return { ...edge, rise: 0, level: 0 };
            return { ...edge, shape: level < 0 ? sunkDoor() : ({ kind: 'open' } as const), rise: level, level };
        };
        return build({ ...info, edges: { n: edgeOf('n'), e: edgeOf('e'), s: edgeOf('s'), w: edgeOf('w') } });
    });

describe('the great climbs of the sky', () => {
    test.each([
        [{ archetype: 'skyFoot', zone: 'skyway' }, 36],
        [{ archetype: 'skyFoot', zone: 'skyway' }, 58.5],
        [{ archetype: 'fallenFoot', zone: 'fallenSky' }, 45],
        [{ archetype: 'hellChute', zone: 'fallenSky' }, -45],
        [{ archetype: 'hellChute', zone: 'fallenSky' }, -90],
    ] as [Room, number][])('%o is walked to an opening at %f m, and stays in budget', (room, level) => {
        for (const context of roomsAt(room, level)) {
            const graph = walkGraph(context);
            const [first, ...others] = openingCells(context, graph);
            const reached = flood(graph, first.cells);
            expect(others.length).toBeGreaterThan(0);
            for (const { side, cells } of others)
                expect(
                    cells.some(([cell, feet]) => reached.has(graph.landing(cell, feet))),
                    `${side} cut off from ${first.side}`,
                ).toBe(true);
            const triangles = context.mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);
            expect(triangles).toBeLessThanOrEqual(most.triangles);
            expect(context.contents().fixtures.length).toBeLessThanOrEqual(most.lights);
        }
    });

    test('a slide falls all the way back down from the head of the climb', () => {
        for (const context of roomsAt({ archetype: 'skyFoot', zone: 'skyway' }, 40.5)) {
            const slides = context.contents().floorRegions.filter((region) => region.slide);
            const heights = slides.map(({ height }) => height - context.info.elevation);
            expect(slides.length).toBeGreaterThan(2);
            expect(Math.min(...heights)).toBeLessThan(0.1);
        }
    });
});
