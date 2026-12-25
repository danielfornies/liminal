import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf, wallFacePoint } from '../../construction/edgeFrame';
import { distanceToPath } from '../../construction/elements/caveHollow';
import { addCornFace, addCornTop, cornStream } from '../../construction/elements/corn';
import { cornLines } from '../../construction/elements/cornOutline';
import { hash, hashUnit } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';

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

/** The sides the room opens on, with where each comes in. */
export const gatesOf = (context: ChunkContext): { side: Side; at: Vec2 }[] =>
    sides.flatMap((side) => {
        const at = gateOf(context, side);
        return at ? [{ side, at }] : [];
    });

/** A wandering way from each opening to `hub`: in square to its edge, then bent once or twice. */
export const waysTo = (context: ChunkContext, hub: Vec2, wander = 2.6): Vec2[][] => {
    const { random, size } = context;
    const inward: Record<Side, Vec2> = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };
    return gatesOf(context).map(({ side, at }) => {
        const [dx, dz] = inward[side];
        const first: Vec2 = [at[0] + dx * 2, at[1] + dz * 2];
        const bend = random.range(-wander, wander);
        const middle: Vec2 = [
            Math.min(size - 2, Math.max(2, (first[0] + hub[0]) / 2 + (dz ? bend : 0))),
            Math.min(size - 2, Math.max(2, (first[1] + hub[1]) / 2 + (dx ? bend : 0))),
        ];
        return [at, first, middle, hub];
    });
};

/** How far apart the corn's grid of cells stands, in metres. */
const cell = 0.8;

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

/** Whether a point of a corn field is left open: a way, a clearing, a swath. */
export type Open = (point: Vec2) => boolean;

/** Open within `half` metres of any of `paths`. */
export const along =
    (paths: readonly (readonly Vec2[])[], half: number): Open =>
    ([x, z]) =>
        paths.some((path) => distanceToPath(path, x, z) < half);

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

/**
 * Fills the chunk with corn over head height but for what `opens` leave open, the ways from every opening and
 * whatever the great crop circles press flat. The corn stops a body and hides what lies round the next bend. Where
 * `isArched` says so, it leans out from both sides to close over the way. `isSparse` thins it (`addCornFace`).
 */
export const plantCorn = (
    context: ChunkContext,
    opens: readonly Open[],
    { isArched, circles = true, isSparse }: { isArched?: Open; circles?: boolean; isSparse?: boolean } = {},
): void => {
    const { size } = context;
    const count = Math.round(size / cell);
    const gates = gatesOf(context);
    const all = [...opens, ...(circles ? [cropCircle(context)] : []), ...gates.map(({ at }) => around(at, 1.5))];
    // Along a bordered side the shell raises the stand's collider itself. What stands there is drawn with the rest.
    const margin = 1;
    const spans = sides.flatMap((side) => {
        const span = context.bordered(side) ? openSpanOf(context.info.edges[side].shape) : undefined;
        return context.bordered(side) ? [{ side, span }] : [];
    });
    const borders = ([x, z]: Vec2) =>
        spans.filter(({ side }) => ({ w: x, n: z, e: size - x, s: size - z })[side] < margin);
    const isShut = (point: Vec2) =>
        borders(point).some(({ side, span }) => {
            const place = side === 'n' || side === 's' ? point[0] : point[1];
            return !span || place < span[0] || place > span[1];
        });
    const planted: boolean[] = [];
    const drawn: boolean[] = [];
    for (let j = 0; j < count; j++)
        for (let i = 0; i < count; i++) {
            const point: Vec2 = [(i + 0.5) * cell, (j + 0.5) * cell];
            const isField = !borders(point).length;
            const stands = isField && !all.some((open) => open(point)) && context.isClear(rectAround(point, cell / 2));
            planted.push(stands);
            drawn.push(stands || isShut(point));
        }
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
    const spacing = 3.1;
    for (let x = 0.6; x < size - 0.4; x += spacing)
        for (let z = 0.6; z < size - 0.4; z += spacing) {
            const spot: Vec2 = [x + random.range(-0.3, 0.3), z + random.range(-0.3, 0.3)];
            const isDeep = [-1, 0, 1].every((dx) =>
                [-1, 0, 1].every((dz) => isStood([spot[0] + dx * 1.2, spot[1] + dz * 1.2])),
            );
            if (isDeep) addCornTop(context, random, spot);
        }
};
