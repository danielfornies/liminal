import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { distanceToPath } from '../../construction/elements/caveHollow';
import { addCornFace, addCornTop, cornStream } from '../../construction/elements/corn';
import { cornLines, eased } from '../../construction/elements/cornOutline';
import { hash, hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ArchetypeId } from '.';
import type { AxisFrame } from './recipes';

/** What the rooms of the open country share: ways in from every opening, corn carved round them. */

/** Where the way through the opening at `side` comes in, a little inside the chunk, or nothing on a walled side. */
const gateOf = (context: ChunkContext, side: Side): Vec2 | undefined => {
    const { key, shape } = context.info.edges[side];
    if (shape.kind === 'wall') return undefined;

    // On an open side both chunks pick the same spot along it, so their ways meet.
    const span = shape.kind === 'open' ? undefined : openSpanOf(shape);
    const along = span ? (span[0] + span[1]) / 2 : 3.2 + (hash(context.info.worldSeed, key, 'gate') % 97) / 10;
    const [x, , z] = wallFacePoint(side, along, 0, -0.15);
    return [x, z];
};

/** The way in from each side. */
const inward: Record<Side, Vec2> = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };

/** The sides the room opens on, with where each comes in and the spot 2 m on, square to the edge. */
export const gatesOf = (context: ChunkContext): { side: Side; at: Vec2; inside: Vec2 }[] =>
    sides.flatMap((side) => {
        const at = gateOf(context, side);
        const [dx, dz] = inward[side];
        return at ? [{ side, at, inside: [at[0] + dx * 2, at[1] + dz * 2] }] : [];
    });

/** A wandering way from each opening to `hub`: in square to its edge, then bent once or twice. */
export const waysTo = (context: ChunkContext, hub: Vec2, wander = 2.6): Vec2[][] => {
    const { random, size } = context;
    return gatesOf(context).map(({ side, at, inside: first }) => {
        const [dx, dz] = inward[side];
        const bend = random.range(-wander, wander);
        const middle: Vec2 = [
            Math.min(size - 2, Math.max(2, (first[0] + hub[0]) / 2 + (dz ? bend : 0))),
            Math.min(size - 2, Math.max(2, (first[1] + hub[1]) / 2 + (dx ? bend : 0))),
        ];
        return [at, first, middle, hub];
    });
};

/** The stalks of stubble, in metres: from one row to the next, from one clump to the next along it, and between its stalks. */
const stubble = { row: 0.6, clump: 0.42, stalk: 0.14, thick: 0.013 } as const;

/** Stubble in rows where corn has been cut, over `along` and `across` of `frame`: thin stalks, each leaning its own way. */
export const layStubble = (
    { mesh, random }: ChunkContext,
    frame: AxisFrame,
    [from, to]: Vec2,
    [low, high]: Vec2,
): void => {
    for (let line = low; line <= high; line += stubble.row)
        for (let at = from; at < to; at += stubble.clump) {
            const [along, across] = [at + random.range(-0.1, 0.1), line + random.range(-0.08, 0.08)];
            const height = random.range(0.1, 0.24);
            for (const stalk of [-1, 0, 1]) {
                // Which way each leans follows from where it stands.
                const lean = 0.05 * Math.sin((along + stalk) * 17 + across * 31);
                const [x, z] = frame.point(along + stalk * stubble.stalk, across + lean * 0.6);
                const top = height * (1 + lean * 7);
                mesh.tube('hay', [x, -0.02, z], [x + lean, top, z - lean * 0.8], stubble.thick, 3);
            }
        }
};

/** How far apart the corn's grid of cells stands, in metres. */
const cell = 0.5;

/** Rectangles covering the cells of `filled`, runs along x joined with the like run below. */
const rectsOf = (count: number, filled: (i: number, j: number) => boolean): Rect[] => {
    const rects: Rect[] = [];
    let open: Rect[] = [];
    for (let j = 0; j <= count; j++) {
        const runs: Rect[] = [];
        for (let i = 0; i < count; i++) {
            if (j === count || !filled(i, j)) continue;

            const start = i;
            while (i + 1 < count && filled(i + 1, j)) i++;
            runs.push({ x0: start * cell, z0: j * cell, x1: (i + 1) * cell, z1: (j + 1) * cell });
        }
        const kept = runs.map((run) => {
            const above = open.find((rect) => rect.x0 === run.x0 && rect.x1 === run.x1);
            return above ? { ...above, z1: run.z1 } : run;
        });
        rects.push(...open.filter((rect) => !kept.some((run) => run.x0 === rect.x0 && run.x1 === rect.x1)));
        open = kept;
    }
    return rects;
};

/** The cells beside `each` in a grid `count` across, its cells told row by row. */
export const besideIn = (count: number, each: number): number[] => [
    ...(each % count ? [each - 1] : []),
    ...((each + 1) % count ? [each + 1] : []),
    ...(each >= count ? [each - count] : []),
    ...(each < count * (count - 1) ? [each + count] : []),
];

/** The fewest cells a stand keeps by itself. In a smaller one the painted rank would show as a slab between its few plants. */
const leastStand = 14;

/** Presses flat every stand of `planted` too small to stand by itself. One at the edge may run on into the next chunk, and stays. */
const pressScraps = (planted: boolean[], count: number): void => {
    const seen = new Set<number>();
    planted.forEach((stands, start) => {
        if (!stands || seen.has(start)) return;

        const stand = [start];
        seen.add(start);
        for (const each of stand)
            for (const next of besideIn(count, each)) {
                if (!planted[next] || seen.has(next)) continue;

                seen.add(next);
                stand.push(next);
            }
        const isByEdge = stand.some((each) =>
            [each % count, Math.floor(each / count)].some((at) => at <= 2 || at >= count - 3),
        );
        if (stand.length < leastStand && !isByEdge) for (const each of stand) planted[each] = false;
    });
};

/** Whether a point of a corn field is left open: a way, a clearing, a swath. */
export type Open = (point: Vec2) => boolean;

/** Open within `half` metres of any of `paths`, which are walked in curves: each bend is eased. */
export const along = (paths: readonly (readonly Vec2[])[], half: number): Open => {
    const curves = paths.map((path) => eased(eased(path)));
    return ([x, z]) => curves.some((path) => distanceToPath(path, x, z) < half);
};

/** Open within `rect`. */
export const within =
    (rect: Rect): Open =>
    ([x, z]) =>
        x > rect.x0 && x < rect.x1 && z > rect.z0 && z < rect.z1;

/** Open within `radius` of `centre`. */
export const around =
    (centre: Vec2, radius: number): Open =>
    ([x, z]) =>
        Math.hypot(x - centre[0], z - centre[1]) < radius;

/** How the great circles pressed into the corn lie: one in some squares of the world `metres` across. */
const circles = { metres: 48, odds: 0.55, rings: [4.5, 10, 16], half: 1.05 } as const;

/** The great crop circles: rings far wider than a chunk, pressed flat through many fields at once. */
const cropCircle = (context: ChunkContext): Open => {
    const { worldSeed } = context.info;
    const [ox, oz] = context.origin;
    const { metres, odds, rings, half } = circles;
    return ([x, z]) => {
        const [wx, wz] = [ox + x, oz + z];
        const [px, pz] = [Math.floor(wx / metres), Math.floor(wz / metres)];
        if (hashUnit(worldSeed, 'circle', px, pz) >= odds) return false;

        const [dx, dz] = [wx - (px + 0.5) * metres, wz - (pz + 0.5) * metres];
        const distance = Math.hypot(dx, dz);
        // A spoke through each ring to the next, so the rings can be walked between.
        const spoke = Math.abs(dx) < half && dz > 0 && distance < rings[rings.length - 1];
        return distance < 1.8 || spoke || rings.some((ring) => Math.abs(distance - ring) < half);
    };
};

/** Corn left standing where a crop circle would lie: its own lanes are the whole of it. */
const unpressed: readonly ArchetypeId[] = ['cornRows', 'cornMaze'];

/** Whether the corn of the chunk runs on over `side` into more corn. */
export const runsOn = ({ info }: ChunkContext, side: Side): boolean => {
    const { shape, neighbor } = info.edges[side];
    return shape.kind === 'open' && info.record.zone === 'cornfield' && neighbor.zone === 'cornfield';
};

/** How near an edge the corn is the edge's own, in metres. */
const margin = 1;

/** Whether `point` lies along the edge at `side`. */
export const isBeside = ({ size }: ChunkContext, side: Side, [x, z]: Vec2): boolean =>
    ({ w: x, n: z, e: size - x, s: size - z })[side] < margin;

/**
 * Whether a point of the field is left open. Where the corn runs on into the next chunk it stands right over the edge,
 * but for the crossings both chunks agree on: the way through, a crop circle that lies over both, and what `crossings`
 * adds. An edge left bare would be a straight lane, and cut the fields into squares.
 */
const openingsOf = (context: ChunkContext, opens: readonly Open[], crossings: Open | undefined): Open => {
    const { record, edges } = context.info;
    const gates = gatesOf(context).map(({ side, at }) => ({ side, open: around(at, 1.5) }));
    const circle = unpressed.includes(record.archetype) ? undefined : cropCircle(context);
    const all = [...opens, ...(circle ? [circle] : []), ...gates.map(({ open }) => open)];
    const seams = sides
        .filter((side) => runsOn(context, side))
        .map((side) => ({
            side,
            crossing: [
                ...gates.filter((gate) => gate.side === side).map(({ open }) => open),
                ...(circle && !unpressed.includes(edges[side].neighbor.archetype) ? [circle] : []),
                ...(crossings ? [crossings] : []),
            ],
        }));
    return (point) => {
        const near = seams.filter(({ side }) => isBeside(context, side, point));
        const ways = near.length ? near.flatMap(({ crossing }) => crossing) : all;
        return ways.some((open) => open(point));
    };
};

/**
 * Fills the chunk with corn over head height but for what `opens` leave open, the ways from every opening and
 * whatever the great crop circles press flat. The corn stops a body and hides what lies round the next bend. Where
 * `isArched` says so, it leans out from both sides to close over the way. `isSparse` thins it (`addCornFace`).
 * `crossings` leaves more open along the edges the corn runs on over.
 */
export const plantCorn = (
    context: ChunkContext,
    opens: readonly Open[],
    { isArched, crossings, isSparse }: { isArched?: Open; crossings?: Open; isSparse?: boolean } = {},
): void => {
    const { size } = context;
    const count = Math.round(size / cell);
    const isOpen = openingsOf(context, opens, crossings);
    // Along a bordered side the shell raises the stand's collider itself. What stands there is drawn with the rest.
    const spans = sides
        .filter((side) => context.bordered(side) && !runsOn(context, side))
        .map((side) => ({ side, span: openSpanOf(context.info.edges[side].shape) }));
    const borders = (point: Vec2) => spans.filter(({ side }) => isBeside(context, side, point));
    const isShut = (point: Vec2) =>
        borders(point).some(({ side, span }) => {
            const place = side === 'n' || side === 's' ? point[0] : point[1];
            return !span || place < span[0] || place > span[1];
        });
    const points = Array.from(
        { length: count ** 2 },
        (_, index): Vec2 => [((index % count) + 0.5) * cell, (Math.floor(index / count) + 0.5) * cell],
    );
    const planted = points.map(
        (point) => !borders(point).length && !isOpen(point) && context.isClear(rectAround(point, cell / 2)),
    );
    pressScraps(planted, count);
    const drawn = points.map((point, index) => planted[index] || isShut(point));
    for (const rect of rectsOf(count, (i, j) => planted[j * count + i])) {
        context.addBoxCollider(rect);
        context.placement.reserve(rect);
    }
    for (const { side } of spans) context.builtOver.add(side);
    const at = (i: number, j: number) => drawn[j * count + i];
    const isStood = ([x, z]: Vec2) => {
        const [i, j] = [x, z].map((value) => Math.min(count - 1, Math.max(0, Math.floor(value / cell))));
        return at(i, j);
    };
    const random = cornStream(context, 'field');
    for (const line of cornLines({ count, cell, origin: context.origin }, at))
        addCornFace(context, random, line, { isBroad: isStood, isArched, isSparse });
    // Round a clearing the tops deep in the stand are hidden behind its long face.
    if (isSparse) return;

    const spacing = 5;
    for (let x = 0.6; x < size - 0.4; x += spacing)
        for (let z = 0.6; z < size - 0.4; z += spacing) {
            const spot: Vec2 = [x + random.range(-0.3, 0.3), z + random.range(-0.3, 0.3)];
            const isDeep = [-1, 0, 1].every((dx) =>
                [-1, 0, 1].every((dz) => isStood([spot[0] + dx * 1.2, spot[1] + dz * 1.2])),
            );
            if (isDeep) addCornTop(context, random, spot);
        }
};
