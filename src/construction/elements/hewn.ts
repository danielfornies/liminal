import { distanceToSegment, pointInPolygon } from '../../shared/geometry';
import { clamp, lerp } from '../../shared/math';
import type { Rect, Vec2 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { Bounds, Field, Solid } from '../sculpt/sdf';

/**
 * Rock left standing where a cave is cut: a stair hewn out of the wall, a lip of rock at the brink of a lava
 * channel, a bridge of it over one. Each piece says how it would be built, and a cave carved in the room melds
 * it into its own rock instead, lumpy and seamless with the walls (`carveCave` in `caveHollow.ts`). Where no
 * cave is carved, it is built after all. Heights are from the floor plane, in chunk coordinates.
 */
export type HewnRock = {
    /** Rock the cave melds into its own. */
    rock: Solid[];
    /** Air where bodies walk, over steps and landings and onto them, which no rock closes. */
    air: Solid[];
    /** Floor whose rock stops bodies by colliders of its own, so the cave adds none there. */
    ground: Rect[];
    /** The stairwells hewn rather than built, which the cave leaves standing in its rock. */
    stairwells: Rect[];
    /** Rock at the foot of hewn stairs that stops bodies on the floor once melded, the cave's colliders being off there. */
    stops: RockStop[];
    /** Builds each piece as it would be built, where no cave melds it. */
    built: (() => void)[];
    melded: boolean;
};

/** Rock standing on `rect` that stops bodies from the floor up to `top`. */
export type RockStop = { rect: Rect; top: number };

export const noHewnRock = (): HewnRock => ({
    rock: [],
    air: [],
    ground: [],
    stairwells: [],
    stops: [],
    built: [],
    melded: false,
});

/**
 * Rock the cave melds into its own, given in chunk coordinates, and where it `stops` bodies on the floor;
 * or where none is carved, what `build` builds in its place. Rock hewn once the cave is carved comes too
 * late to meld, and rock hewn in a frame is laid as the frame places it, so both are built at once.
 */
export const hewRock = (
    context: ChunkContext,
    rock: readonly Solid[],
    build: () => void,
    stops: readonly RockStop[] = [],
): void => {
    if (context.hewn.melded || context.mesh.framed) {
        build();
        return;
    }
    context.hewn.rock.push(...rock);
    context.hewn.stops.push(...stops);
    context.hewn.built.push(build);
};

/** Builds the hewn rock that no cave melded, as it would be built. Called once the room is built. */
export const buildUnmelded = (context: ChunkContext): void => {
    const { hewn } = context;
    if (hewn.melded) return;

    for (const build of hewn.built) build();
    hewn.built.length = 0;
};

/** The signed distance from `[x, z]` to the edge of `outline`, negative inside. */
const polygonDistance = (outline: readonly Vec2[], x: number, z: number): number => {
    let nearest = Number.POSITIVE_INFINITY;
    for (let i = 0; i < outline.length; i++)
        nearest = Math.min(nearest, distanceToSegment([x, z], outline[i], outline[(i + 1) % outline.length]));
    return pointInPolygon([x, z], outline) ? -nearest : nearest;
};

const boundsOfPoints = (points: readonly Vec2[], [bottom, top]: Vec2): Bounds => [
    [Math.min(...points.map(([x]) => x)), bottom, Math.min(...points.map(([, z]) => z))],
    [Math.max(...points.map(([x]) => x)), top, Math.max(...points.map(([, z]) => z))],
];

/** Rock standing on `outline` from `bottom` to `top`: a landing, a block. */
export const prismOfRock = (outline: readonly Vec2[], [bottom, top]: Vec2): Solid => ({
    field: (x, y, z) => Math.max(polygonDistance(outline, x, z), bottom - y, y - top),
    bounds: boundsOfPoints(outline, [bottom, top]),
});

/** Room standing on `rect` from `bottom` to `top`, as rock or as air. */
export const boxOfRock = ({ x0, z0, x1, z1 }: Rect, [bottom, top]: Vec2): Solid => ({
    field: (x, y, z) => Math.max(x0 - x, x - x1, z0 - z, z - z1, bottom - y, y - top),
    bounds: [
        [x0, bottom, z0],
        [x1, top, z1],
    ],
});

/**
 * Rock `half` either side of the line from `from` to `to`, its foot and its top each sloping evenly along
 * it, from `bottom[0]` and `top[0]` at `from` to `bottom[1]` and `top[1]` at `to`: a stair's cheek, a lip of
 * rock, the roof over a stair, or the air over one.
 */
export const slabOfRock = (from: Vec2, to: Vec2, half: number, bottom: Vec2, top: Vec2): Solid => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz) || 1e-6;
    const [ux, uz] = [dx / length, dz / length];
    const field: Field = (x, y, z) => {
        const [px, pz] = [x - from[0], z - from[1]];
        const along = px * ux + pz * uz;
        const across = Math.abs(px * uz - pz * ux);
        const t = clamp(along / length, 0, 1);
        const foot = lerp(bottom[0], bottom[1], t);
        const head = lerp(top[0], top[1], t);
        return Math.max(across - half, -along, along - length, foot - y, y - head);
    };
    const [nx, nz] = [-uz * half, ux * half];
    const corners: Vec2[] = [
        [from[0] + nx, from[1] + nz],
        [from[0] - nx, from[1] - nz],
        [to[0] + nx, to[1] + nz],
        [to[0] - nx, to[1] - nz],
    ];
    return { field, bounds: boundsOfPoints(corners, [Math.min(...bottom), Math.max(...top)]) };
};

/**
 * The air over a flight `width` across from `start` to `end`, climbing `heights` in steps of `rise`: from
 * under its treads to a body's headroom over its nosings.
 */
export const airOverFlight = (start: Vec2, end: Vec2, width: number, [from, to]: Vec2, rise: number): Solid => {
    const headroom = rise + 2.3;
    return slabOfRock(start, end, width / 2, [from - 0.05, to - 0.05], [from + headroom, to + headroom]);
};

/** The air over a floor on `outline` at `height`, to a body's headroom. */
export const airOverFloor = (outline: readonly Vec2[], height: number): Solid =>
    prismOfRock(outline, [height - 0.03, height + 2.4]);
