import { archetypes } from '../../design/archetypes';
import { wallWorkConfig, workWalls } from '../../design/wallWorks';
import { bandSheets, bandSpan, posterCells, postersOf } from '../../materials/wallSheets';
import { SeededRandom } from '../../shared/random';
import type { Side } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { type WallFace, wallFacesOf } from '../elements/wallFace';
import { buildInteriorWall } from '../walls';

/** An office chunk with nothing in it, walled in but for a wide opening to the west. */
const emptyRoom = (onward?: Side) => {
    const info = new WorldLayout(5, emptySave(), { zone: 'office', archetype: 'openOffice' }).commitInfo({
        x: 2,
        z: 3,
    });
    const wall = { kind: 'wall' } as const;
    const { n, e, s, w } = info.edges;
    return new ChunkContext({
        ...info,
        ...(onward ? { onward } : {}),
        edges: {
            n: { ...n, shape: wall },
            e: { ...e, shape: wall },
            s: { ...s, shape: wall },
            w: { ...w, shape: { kind: 'wide', start: 1, end: 4 } },
        },
    });
};

const facesOf = (context: ChunkContext) => wallFacesOf(context, new SeededRandom(1));

const faceOf = (faces: readonly WallFace[], suits: (face: WallFace) => boolean): WallFace => {
    const face = faces.find(suits);
    if (!face) throw new Error('No such wall');

    return face;
};

describe('the faces of a room’s walls', () => {
    test('an edge wall is free but for its opening and what stands before it', () => {
        const context = emptyRoom();
        context.mesh.box('metalPaint', [6, 0, 0.15], [7, 2, 0.6]);
        const { faces, isFree } = facesOf(context);
        const north = faceOf(faces, ({ side }) => side === 'n');
        expect(isFree(north, [3, 5], [1, 2])).toBe(true);
        expect(isFree(north, [5.5, 6.5], [1, 1.9])).toBe(false);
        expect(isFree(north, [5.5, 6.5], [2.05, 2.4])).toBe(true);
        // Met from the room, the west wall runs from its south end to its north.
        const west = faceOf(faces, ({ side }) => side === 'w');
        expect(isFree(west, [13, 14], [1, 2])).toBe(false);
        expect(isFree(west, [8, 10], [1, 2])).toBe(true);
    });

    test('a partition takes things on its solid wall, never on glass or across its doorway', () => {
        const context = emptyRoom();
        const doorway = { start: 7, end: 8.5, height: 2.2 };
        buildInteriorWall(context, [2, 8], [14, 8], { openings: [doorway] });
        const glass = { lower: 'glass', upper: 'glass', wainscotHeight: 0 } as const;
        buildInteriorWall(context, [2, 12], [14, 12], { finish: glass });
        const { faces, isFree } = facesOf(context);
        const inner = faces.filter(({ side }) => !side);
        for (const face of inner.filter(({ origin }) => Math.abs(origin[1] - 8) < 0.2))
            expect(isFree(face, [1, 3], [1, 2])).toBe(true);
        for (const face of inner.filter(({ origin }) => Math.abs(origin[1] - 12) < 0.2))
            expect(isFree(face, [1, 3], [1, 2])).toBe(false);
        expect(inner.every(({ width }) => width < 6)).toBe(false);
        expect(inner.some(({ width, origin }) => Math.abs(origin[1] - 8) < 0.2 && width > 6)).toBe(false);
    });

    test('nothing taken is free again', () => {
        const { faces, isFree, take } = facesOf(emptyRoom());
        const east = faceOf(faces, ({ side }) => side === 'e');
        take(east, [4, 6], [1, 2]);
        expect(isFree(east, [5, 7], [1.5, 1.8])).toBe(false);
        expect(isFree(east, [6, 7], [1.5, 1.8])).toBe(true);
    });
});

describe('the way on along a wall', () => {
    test('goes round the walls between, not straight at the opening', () => {
        const context = emptyRoom('w');
        // The opening is at the north of the west wall, and the only way to it round the east end of this wall.
        buildInteriorWall(context, [0, 8], [13, 8]);
        const { faces, wayOn } = facesOf(context);
        const south = faceOf(faces, ({ side }) => side === 's');
        // Met from the room, the south wall runs from east to west: left is east, away from the opening.
        expect(wayOn(south, 9)).toBe(-1);
        const north = faceOf(faces, ({ side }) => side === 'n');
        expect(wayOn(north, 9)).toBe(-1);
    });

    test('is not known where the room has none', () => {
        const { faces, wayOn } = facesOf(emptyRoom());
        for (const face of faces) expect(wayOn(face, 8)).toBeUndefined();
    });
});

describe('working a room’s walls', () => {
    const build = (worked: boolean) => {
        const layout = new WorldLayout(12, emptySave(), { zone: 'school', archetype: 'classroomWing' });
        return Array.from({ length: 4 }, (_, index) => {
            const context = new ChunkContext(layout.commitInfo({ x: 2 + index * 2, z: 3 }));
            archetypes.classroomWing.build(context);
            const before = context.mesh.triangleCount;
            if (worked) workWalls(context);
            return {
                added: context.mesh.triangleCount - before + context.wallBands.length,
                held: context.mesh.layoutTriangles,
                next: context.random.next(),
            };
        });
    };

    test('moves nothing else in the room, and does the same every time', () => {
        const worked = build(true);
        expect(worked.some(({ added }) => added > 0)).toBe(true);
        expect(build(true)).toEqual(worked);
        expect(build(false).map(({ held, next }) => [held, next])).toEqual(
            worked.map(({ held, next }) => [held, next]),
        );
        expect(Math.max(...worked.map(({ added }) => added))).toBeLessThan(3000);
    });

    test('an arrow stays a rare thing', () => {
        expect(wallWorkConfig.arrow).toBeLessThan(0.1);
        expect(wallWorkConfig.arrowAtFork).toBeLessThan(0.2);
    });
});

describe('the sheets walls are worked from', () => {
    test('every band has a row of its own, and every poster its cell', () => {
        for (const bands of Object.values(bandSheets)) {
            expect(new Set(bands).size).toBe(bands.length);
            expect(bandSpan(bands.length - 1)[1]).toBe(1);
        }
        expect(postersOf('town', ['spiral', 'butterfly'])).toEqual([posterCells[0], posterCells[7]]);
    });
});
