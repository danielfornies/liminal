import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { type CourseOptions, coursesFrom, easyPitch } from '../elements/carvedCourse';
import type { RaisedOpening } from '../elements/levels';

/** A room walled all round but for a doorway at the floor in its south wall. */
const roomWithSouthDoor = () => {
    const info = new WorldLayout(5, emptySave(), { archetype: 'pillarHall' }).commitInfo({ x: 2, z: 3 });
    const wall = { ...info.edges.n, level: 0, shape: { kind: 'wall' } as const };
    const door = { ...wall, shape: { kind: 'door', start: 10, end: 11.2 } as const };
    return new ChunkContext({ ...info, edges: { n: wall, e: wall, w: wall, s: door } });
};

const raised = (side: RaisedOpening['side'], level: number): RaisedOpening => ({ side, level, span: [7, 9] });

const optionsFor = (openings: readonly RaisedOpening[], portals = true): CourseOptions => ({
    pitch: easyPitch,
    heads: [6.7, 9.3],
    depth: 1.9,
    portals,
    openings,
});

describe('a stair cut round the walls', () => {
    const context = roomWithSouthDoor();

    test.each([4.5, 9, 13.5])('comes down from %d m to the floor with no step missed', (level) => {
        const opening = raised('n', level);
        const courses = coursesFrom(context, opening, optionsFor([opening]));
        expect(courses.length).toBeGreaterThan(0);
        for (const { pieces } of courses) {
            let height = level;
            for (const piece of pieces) {
                if (piece.kind !== 'flight') {
                    expect(piece.height).toBeCloseTo(height);
                    continue;
                }
                const [low, high] = piece.heights;
                expect(high).toBeCloseTo(height);
                expect((high - low) / piece.steps).toBeLessThanOrEqual(easyPitch.rise + 1e-6);
                height = low;
            }
            expect(height).toBeCloseTo(0);
        }
    });

    test('passes over a doorway in its way only where it may cut a portal', () => {
        const opening = raised('n', 13.5);
        const over = coursesFrom(context, opening, optionsFor([opening]));
        const without = coursesFrom(context, opening, optionsFor([opening], false));
        expect(over.some(({ portals }) => portals.some(({ side }) => side === 's'))).toBe(true);
        expect(without.every(({ portals }) => portals.length === 0)).toBe(true);
    });

    test('lands before another raised opening it meets on the way', () => {
        const upper = raised('n', 9);
        const lower = raised('e', 4.5);
        const edges = { ...context.info.edges };
        edges.e = { ...edges.n, level: 4.5, shape: { kind: 'door', start: 7, end: 9 } };
        const room = new ChunkContext({ ...context.info, edges });
        const courses = coursesFrom(room, upper, optionsFor([upper, lower]));
        expect(courses.some(({ serves }) => serves.includes(lower))).toBe(true);
    });
});
