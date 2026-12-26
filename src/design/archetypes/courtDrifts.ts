import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addLooseSheet } from '../../construction/elements/looseSheets';
import { addSheet } from '../../construction/elements/snowpack';
import { addFallenExamChair, addPupilDesk } from '../../construction/props/classroomProps';
import { smoothstep } from '../../shared/math';
import { valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { QuarterTurns, Vec2, Vec3 } from '../../types/geometry';
import { sides } from '../../types/world';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { mowLawn } from './courtGrounds';
import { type Court, courtOf } from './courtKit';
import { forwardOf } from './recipes';

/**
 * Second courts of the school and the office, each with one thing in it that belongs indoors, and far too much of it.
 */

/**
 * The ranks, in metres: the walk left clear round them all, and from the middle of the court how far out the first file
 * and the first row stand and how far each is from the next. The middle aisle runs between the two first files.
 */
const ranks = { walk: 4.4, aisle: 1.5, across: 1.55, firstRow: 0.875, along: 1.75 } as const;

/** Where a file or row stands, in metres from the low side of the court, mirrored about its middle. */
const rankLines = (first: number, pitch: number, size: number): number[] => {
    const lines: number[] = [];
    for (let out = first; out <= size - ranks.walk; out += pitch) lines.push(size - out, size + out);
    return lines;
};

/** The one place in the ranks whose chair lies on its back: by the middle aisle, a few rows from the middle. */
const abandoned = { file: ranks.aisle, row: ranks.firstRow + 2 * ranks.along } as const;

/** Sets out the desks of one quarter, all facing `turns`, on lines that run unbroken through all four. */
const setOutDesks = (context: ChunkContext, court: Court, turns: QuarterTurns): void => {
    const { size } = context;
    const [ox, oz] = [court.middle[0] - size, court.middle[1] - size];
    const isAlongX = turns % 2 === 1;
    for (const across of rankLines(ranks.aisle, ranks.across, size))
        for (const along of rankLines(ranks.firstRow, ranks.along, size)) {
            const [x, z]: Vec2 = isAlongX ? [along + ox, across + oz] : [across + ox, along + oz];
            const spot = rectAround([x, z], 0.34);
            if (x < 0 || x >= size || z < 0 || z >= size || !context.isClear(spot)) continue;

            const isAbandoned = court.first && across === size - abandoned.file && along === size - abandoned.row;
            context.placement.reserve(spot);
            addPupilDesk(context, { position: [x, z], turns }, 'exam', isAbandoned ? 0 : 1);
            if (!isAbandoned) continue;

            const back = forwardOf(turns);
            addFallenExamChair(context, { position: [x - back[0] * 0.95, z - back[1] * 0.95], turns });
            context.addSight([x, z], 1.5, 'tender');
        }
};

/**
 * The exam, held out on the playing field: file on file of the same desk and the same chair on the mown grass, a paper
 * square on every one, and nobody come to sit it. One chair has gone over backwards.
 */
export const examField: Archetype = {
    zone: 'courtyard',
    label: 'Exam field',
    weight: 1,
    courtOf: ['school'],
    courtSince: 21,
    build: (context) => {
        context.finishIn({ floor: 'showLawn' });
        context.standAlone();
        const court = courtOf(context);
        const turns = court.shared.pick([0, 1, 2, 3] as const);
        mowLawn(context, turns % 2 === 1);
        setOutDesks(context, court, turns);
    },
};

/**
 * The drift of paper: how deep it lies against a wall, how far out from one it thins to nothing, how far it stands back
 * from a doorway, the cells its heap is shaped in, and how many loose sheets lie on each square metre of it and of the
 * bare middle.
 */
const drift = { deep: 1.05, reach: 7, doorway: 1.5, cells: 16, heaped: 15, strewn: 1.3 } as const;

/** How high the heap stands at each point of its grid over one quarter, `cells + 1` to a row. */
type Heap = { points: Vec3[]; heights: number[] };

/** What is left of the drift at a point: nothing before a doorway or round a stair, so every way in stays a way. */
const leftAt = ({ info, size, floorHoles, raisedFloors }: ChunkContext, [x, z]: Vec2): number => {
    let left = 1;
    for (const side of sides) {
        const { shape } = info.edges[side];
        const span = shape.kind === 'open' ? null : openSpanOf(shape);
        if (!span) continue;

        const along = side === 'n' || side === 's' ? x : z;
        const depth = { n: z, s: size - z, w: x, e: size - x }[side];
        // No wider than the wall left beside the opening, so the next quarter's heap still meets this one.
        const [off, beside] = along < span[0] ? [span[0] - along, span[0]] : [along - span[1], size - span[1]];
        const way = smoothstep(0, Math.min(drift.doorway, beside), off);
        left *= 1 - (1 - way) * (1 - smoothstep(6, 9, depth));
    }
    for (const rect of [...floorHoles, ...raisedFloors])
        left *= smoothstep(
            0.2,
            1.4,
            Math.hypot(Math.max(rect.x0 - x, 0, x - rect.x1), Math.max(rect.z0 - z, 0, z - rect.z1)),
        );
    return left;
};

/**
 * The lie of a quarter of the drift: deep against its two outer walls and deepest in the corner, gone by the middle of
 * the court, swelling and creased by noise that runs on unbroken from quarter to quarter.
 */
const heapOf = (context: ChunkContext, court: Court): Heap => {
    const { size, info } = context;
    const { cells, deep, reach } = drift;
    const seed = court.shared.integer(1, 1_000_000);
    const isFarX = court.middle[0] === 0;
    const isFarZ = court.middle[1] === 0;
    const face = worldConfig.wallHalfThickness;
    const fall = (from: number) => (1 - smoothstep(0, reach, from)) ** 1.3;
    const heap: Heap = { points: [], heights: [] };
    for (let row = 0; row <= cells; row++)
        for (let column = 0; column <= cells; column++) {
            const [gx, gz] = [(column * size) / cells, (row * size) / cells];
            const x = isFarX ? Math.min(gx, size - face) : Math.max(gx, face);
            const z = isFarZ ? Math.min(gz, size - face) : Math.max(gz, face);
            const [u, v] = [fall((isFarX ? size - x : x) - face), fall((isFarZ ? size - z : z) - face)];
            const [wx, wz] = [info.coordinates.x * size + gx, info.coordinates.z * size + gz];
            const swell = 1 + 0.42 * valueNoise(wx * 0.27, wz * 0.27, seed);
            const lie = deep * (Math.max(u, v) + Math.min(u, v) * 0.45) * swell;
            const crease = 0.09 * valueNoise(wx * 1.3, wz * 1.3, seed + 1) * Math.min(1, lie * 3);
            const height = Math.max(0, lie + crease) * leftAt(context, [x, z]);
            heap.heights.push(height);
            heap.points.push([x, height > 0.02 ? height : -0.03, z]);
        }
    return heap;
};

/** The two triangles of one cell of the heap, as the points they are drawn and stood on by. */
const trianglesOf = (column: number, row: number): [number, number, number][] => {
    const a = row * (drift.cells + 1) + column;
    const [b, c, d] = [a + 1, a + drift.cells + 1, a + drift.cells + 2];
    return [
        [a, c, b],
        [b, c, d],
    ];
};

/** One loose sheet somewhere over a cell of the heap, lying to its slope; now and then one stands up on end. */
const dropSheet = (context: ChunkContext, { points, heights }: Heap, column: number, row: number): void => {
    const { random, size } = context;
    const [s, t] = [random.next(), random.next()];
    const [a, b, c] = trianglesOf(column, row)[s + t < 1 ? 0 : 1].map(
        (index): Vec3 => [points[index][0], heights[index], points[index][2]],
    );
    // The two triangles of a cell are each other turned half round.
    const [p, q] = s + t < 1 ? [t, s] : [1 - s, 1 - t];
    const at = (axis: 0 | 1 | 2) => a[axis] + (b[axis] - a[axis]) * p + (c[axis] - a[axis]) * q;
    const [x, y, z] = [at(0), at(1), at(2)];
    const spot = { x0: x - 0.2, z0: z - 0.2, x1: x + 0.2, z1: z + 0.2 };
    if (x < 0.3 || z < 0.3 || x > size - 0.3 || z > size - 0.3 || !context.clearOfStairs(spot)) return;

    const [e, f] = [0, 1].map((edge) => [b, c][edge].map((value, axis) => value - a[axis]));
    let normal: Vec3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    if (normal[1] < 0) normal = [-normal[0], -normal[1], -normal[2]];
    const length = Math.hypot(...normal);
    const stands = y > 0.1 && random.chance(0.12);
    const tilt = stands ? 1.2 : y > 0.05 ? 0.7 : 0.06;
    const lift = y > 0.05 ? random.range(0.02, stands ? 0.11 : 0.06) : random.range(0.006, 0.02);
    addLooseSheet(
        context,
        [x, y + lift, z],
        [
            normal[0] / length + random.range(-tilt, tilt),
            normal[1] / length,
            normal[2] / length + random.range(-tilt, tilt),
        ],
        random.range(0, Math.PI * 2),
    );
};

/** Heaps a quarter of the drift: the mound, the floor of it to walk up, and the loose sheets over all. */
const heapPaper = (context: ChunkContext, court: Court): void => {
    const heap = heapOf(context, court);
    const { cells } = drift;
    const area = (context.size / cells) ** 2;
    for (let row = 0; row < cells; row++)
        for (let column = 0; column < cells; column++) {
            let highest = 0;
            for (const corners of trianglesOf(column, row)) {
                const top = Math.max(...corners.map((index) => heap.heights[index]));
                highest = Math.max(highest, top);
                if (top <= 0.02) continue;

                context.addFloorPolygon(
                    corners.map((index): Vec3 => [heap.points[index][0], heap.heights[index], heap.points[index][2]]),
                );
            }
            const count = (highest > 0.05 ? drift.heaped : drift.strewn) * area;
            for (let index = 0; index < count; index++) dropSheet(context, heap, column, row);
        }
    addSheet(context, 'heapedPaper', heap.points, cells);
};

/**
 * Every sheet of paper in the building, come down into the court and drifted like snow: over the sills against the walls,
 * parted before each door, thin in the middle. Far up, one window stands open and lit (`elements/courtFacades.ts`).
 */
export const paperDrift: Archetype = {
    zone: 'courtyard',
    label: 'Paper drift',
    weight: 1,
    courtOf: ['office'],
    courtSince: 21,
    build: (context) => {
        context.finishIn({ floor: 'strewnPaving' });
        context.standFronts(14.4);
        context.standAlone();
        const court = courtOf(context);
        heapPaper(context, court);
        if (court.first) context.addSight(court.middle, 4, 'tender');
    },
};
