import { distanceToSegment, pointInPolygon } from '../../shared/geometry';
import { clamp, lerp } from '../../shared/math';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { type Bounds, type Field, type Solid, valueNoise } from '../sculpt/sdf';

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

/** How far a lip of rock leans out at its foot for every metre it stands, how its height varies, and how its flanks do. */
const lipLie = { spread: 0.5, uneven: 0.42, wander: 0.26 } as const;

/**
 * Rock the lava or the water left along a brink, `path` being the floor at its foot: a low levee, about `height` high and
 * never the same height for long, broad at its foot and blunt at its crown. `origin` is the chunk's corner.
 */
export const leveeOfRock = (path: readonly Vec3[], height: number, [ox, oz]: Vec2): Solid => {
    const crown = 0.2;
    const tallest = height * (1 + lipLie.uneven);
    const reach = crown + (tallest + 0.6) * lipLie.spread + lipLie.wander;
    const legs = path.slice(1).map((to, index) => {
        const from = path[index];
        const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
        return { x: from[0], z: from[2], dx, dz, y: from[1], dy: to[1] - from[1], square: dx * dx + dz * dz || 1e-6 };
    });
    const field: Field = (x, y, z) => {
        let nearest = Number.POSITIVE_INFINITY;
        let foot = 0;
        for (let index = 0; index < legs.length; index++) {
            const leg = legs[index];
            const t = clamp(((x - leg.x) * leg.dx + (z - leg.z) * leg.dz) / leg.square, 0, 1);
            const offX = x - leg.x - leg.dx * t;
            const offZ = z - leg.z - leg.dz * t;
            const square = offX * offX + offZ * offZ;
            if (square >= nearest) continue;

            nearest = square;
            foot = leg.y + leg.dy * t;
        }
        const away = Math.sqrt(nearest);
        // Too far off for how it wanders to matter.
        if (away > reach + 0.8) return away - reach;

        const wx = x + ox;
        const wz = z + oz;
        const under = foot + height * (1 + lipLie.uneven * valueNoise(wx * 0.9, 3.7, wz * 0.9)) - y;
        const half = crown + Math.max(0, under) * lipLie.spread + lipLie.wander * valueNoise(wx * 1.5, y, wz * 1.5);
        return Math.max(away - half, -under, foot - 0.6 - y) * 0.9;
    };
    const [[x0, y0, z0], [x1, y1, z1]] = boundsOfPoints(
        path.map(([x, , z]): Vec2 => [x, z]),
        [Math.min(...path.map(([, y]) => y)) - 0.6, Math.max(...path.map(([, y]) => y)) + tallest],
    );
    return {
        field,
        bounds: [
            [x0 - reach, y0, z0 - reach],
            [x1 + reach, y1, z1 + reach],
        ],
    };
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
