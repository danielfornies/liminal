import { type MaterialKey, repeatMetersOf } from '../../materials/materialCatalog';
import { directionTo, groundDistance, polar } from '../../shared/geometry';
import { lerp, smoothstep } from '../../shared/math';
import { latticeUnit, type SeededRandom, valueNoise } from '../../shared/random';
import { rectAround } from '../../shared/rect';
import { cross, lerp3, minus, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Side } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';
import { addDescendingShaft, passageMargin, shaftDescent } from './descent';
import { addEdgeGuard, addSlab, arcPath, doorwayCut } from './organic';
import { addHelixRamp, facing, normalOf, raggedInside } from './ramps';
import type { RockGrain } from './rockRelief';

/** The way each side lies from a chunk's middle, as an angle on the floor plane. */
export const sideAngle: Record<Side, number> = { e: 0, s: Math.PI / 2, w: Math.PI, n: -Math.PI / 2 };

export type WindingShaftOptions = {
    /** How far the hole reaches from its middle, and how far in from that the ledge down it comes. */
    reach: number;
    ledge: number;
    /** How many corners the hole has, and how far in from its reach they fall, at most: few and deep make it jagged. */
    corners: number;
    broken: number;
    /** How high the rock left standing round its mouth is, from its lowest to its highest. */
    lip: Vec2;
    /** How deep it falls where there is no doorway under it to reach. */
    fallback: number;
    wall: MaterialKey;
    floor: MaterialKey;
    /** What shaped its rock. */
    grain: RockGrain;
};

export type WindingShaft = {
    depth: number;
    center: Vec2;
    /** A point of the ledge a `share` of the way down it, at its own height, `out` from the shaft's middle. */
    along: (share: number, out: number) => Vec3;
};

/** How far a ledge falls in one turn: gently where the shaft is shallow, steeper where it would go round for ever. */
const fallPerTurn = (depth: number): number => Math.min(9.5, 4.6 + depth * 0.2);

/** The gap the ledge leaves before the doorway at its foot, and the level ground it starts from, as angles. */
const [footGap, headAngle] = [0.5, 0.42];

/** The outline of the hole: broken all round but where the doorway at its foot needs it whole. */
const brokenOutline = (
    random: SeededRandom,
    center: Vec2,
    { reach, corners, broken }: WindingShaftOptions,
    whole: number | undefined,
): Vec2[] => {
    const start = random.range(0, Math.PI * 2);
    const turn = Math.PI * 2;
    const past = (angle: number) => (((angle - (whole ?? 0)) % turn) + turn) % turn;
    const fallen = Array.from({ length: corners }, (_, corner) => ({
        angle: start + ((corner + random.range(-0.3, 0.3)) / corners) * turn,
        out: reach - random.range(0, broken),
    }));
    if (whole === undefined) return fallen.map(({ angle, out }) => polar(center, angle, out));

    const kept = fallen.filter(({ angle }) => past(angle) > 0.7 && past(angle) < turn - 0.7);
    const round = [-0.56, -0.28, 0, 0.28, 0.56].map((off) => ({ angle: whole + off, out: reach }));
    return [...round, ...kept]
        .sort((a, b) => past(a.angle) - past(b.angle))
        .map(({ angle, out }) => polar(center, angle, out));
};

/** How far the outline of a hole round `center` lies from it at `angle`. */
const outAt = (outline: readonly Vec2[], center: Vec2, angle: number): number => {
    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
    for (let index = 0; index < outline.length; index++) {
        const [a, b] = [outline[index], outline[(index + 1) % outline.length]];
        const [ax, az, ex, ez] = [a[0] - center[0], a[1] - center[1], b[0] - a[0], b[1] - a[1]];
        const across = dx * ez - dz * ex;
        if (Math.abs(across) < 1e-9) continue;

        const [out, share] = [(ax * ez - az * ex) / across, (ax * dz - az * dx) / across];
        if (out > 0 && share >= 0 && share <= 1) return out;
    }
    return 0;
};

/** The rock of the shaft's walls, coming and going between the outline of the hole and a little beyond its reach. */
const addBrokenWalls = (
    context: ChunkContext,
    center: Vec2,
    outline: readonly Vec2[],
    {
        depth,
        reach,
        wall,
        isCut,
    }: { depth: number; reach: number; wall: MaterialKey; isCut: (index: number) => boolean },
): void => {
    const count = outline.length;
    const seed = context.info.worldSeed;
    const rows = Math.max(3, Math.round(depth / 0.9));
    const isStraight = outline.map((_, index) => isCut(index) || isCut((index + count - 1) % count));
    const at = (index: number, row: number): Vec3 => {
        const [x, z] = outline[index % count];
        const y = -(row / rows) * depth;
        if (row === 0 || isStraight[index % count]) return [x, y, z];

        const out = Math.hypot(x - center[0], z - center[1]);
        const bulge = 0.5 + 0.5 * valueNoise((index % count) * 0.71 + 3, row * 0.62, seed);
        const [bx, bz] = polar(center, Math.atan2(z - center[1], x - center[0]), lerp(out, reach + 0.3, bulge));
        return [bx, y, bz];
    };
    for (let index = 0; index < count; index++) {
        if (isCut(index)) continue;

        for (let row = 0; row < rows; row++) {
            const quad: Quad = [at(index, row + 1), at(index + 1, row + 1), at(index + 1, row), at(index, row)];
            const [a, b] = [outline[index], outline[(index + 1) % count]];
            const inward: Vec3 = [center[0] - (a[0] + b[0]) / 2, 0, center[1] - (a[1] + b[1]) / 2];
            const long = Math.hypot(inward[0], inward[2]);
            context.mesh.quad(wall, quad, [inward[0] / long, 0, inward[2] / long]);
        }
    }
};

/** A hole broken through the floor: its outline, how deep it falls, and the way the doorway at its foot lies, as an angle. */
type BrokenHole = { outline: Vec2[]; depth: number; below: number | undefined };

/** Opens the hole itself, its walls of broken rock falling to the doorway below, or to a floor of its own. */
const openHole = (context: ChunkContext, center: Vec2, options: WindingShaftOptions): BrokenHole => {
    const { reach, wall, floor } = options;
    const descent = shaftDescent(context);
    const below = descent && sideAngle[descent.side];
    const outline = brokenOutline(context.random, center, options, below);
    const { depth } = addDescendingShaft(context, rectAround(center, reach), {
        fallback: options.fallback,
        wall,
        floor,
        round: outline,
        unwalled: true,
    });
    const doorway = descent && {
        side: descent.side,
        span: [descent.span[0] - passageMargin, descent.span[1] + passageMargin] satisfies Vec2,
    };
    addBrokenWalls(context, center, outline, {
        depth,
        reach,
        wall,
        isCut: (index) => !!doorway && !!doorwayCut(outline, index, doorway),
    });
    return { outline, depth, below };
};

/** A point of `ledge` a share of the way down it, at its own height, `out` from the shaft's middle. */
const alongLedge =
    ({ center, startAngle, sweep, to }: Ledge) =>
    (share: number, out: number): Vec3 => {
        const [x, z] = polar(center, startAngle + sweep * share, out);
        return [x, to * share, z];
    };

/**
 * A hole broken through the floor of a cave, open down its middle, a ledge of its own rock winding down against its
 * wall to the doorway below, or to a floor of its own where there is none behind a broken lip. Build it before
 * the cave round it is carved, so the cave leaves the hole open.
 */
export const addWindingShaft = (context: ChunkContext, center: Vec2, options: WindingShaftOptions): WindingShaft => {
    const { random } = context;
    const { reach, wall, floor } = options;
    const { outline, depth, below } = openHole(context, center, options);
    const direction = random.pick([1, -1]);
    const sweep = direction * (depth / fallPerTurn(depth)) * Math.PI * 2;
    const foot = below === undefined ? random.range(0, Math.PI * 2) : below - direction * footGap;
    const ledge = {
        center,
        radii: [reach - options.ledge, reach + 0.32] satisfies Vec2,
        startAngle: foot - sweep,
        sweep,
        from: 0,
        to: -depth,
        thickness: 0.4,
        haunch: 0.7,
        ragged: 0.3,
        footing: (angle: number) => outAt(outline, center, angle) - 0.02,
        grain: options.grain,
        material: floor,
        sideMaterial: wall,
    };
    addHelixRamp(context, ledge);
    const lip = { heights: options.lip, wall, grain: options.grain };
    layHead(context, ledge, direction, { reach, lip, floor });
    guardBrink(context, ledge, lowered(lip), (turned) => raggedInside(ledge, turned) + 0.1, 1);
    guardMouth(context, outline, { center, from: ledge.startAngle - direction * headAngle, to: ledge.startAngle }, lip);
    return { depth, center, along: alongLedge(ledge) };
};

/** How far the ledge round a pillar falls in one turn, and the wedge of rock left bridging to it, as an angle. */
const pillarFall = (depth: number): number => Math.min(6.5, 4.2 + depth * 0.1);
const bridgeAngle = 0.72;

/**
 * The same hole with rock left standing in the middle of it, `pillar` in radius: the ledge winds down round that, the
 * open drop on its outside, and a wedge of the floor still bridges to it. The caller draws the pillar.
 */
export const addPillarShaft = (
    context: ChunkContext,
    center: Vec2,
    { pillar, ...options }: WindingShaftOptions & { pillar: number },
): WindingShaft => {
    const { random } = context;
    const { reach, wall, floor } = options;
    const { outline, depth, below } = openHole(context, center, options);
    const direction = random.pick([1, -1]);
    const sweep = direction * (depth / pillarFall(depth)) * Math.PI * 2;
    const brink = pillar + options.ledge;
    const ledge = {
        center,
        radii: [pillar - 0.5, brink] satisfies Vec2,
        startAngle: (below ?? random.range(0, Math.PI * 2)) - sweep,
        sweep,
        from: 0,
        to: -depth,
        thickness: 1,
        haunch: -0.65,
        grain: options.grain,
        material: floor,
        sideMaterial: wall,
    };
    addHelixRamp(context, ledge);
    const lip = { heights: options.lip, wall, grain: options.grain };
    const back = ledge.startAngle - direction * bridgeAngle;
    addSlab(
        context,
        [
            ...arcPath(center, reach + 0.1, back, ledge.startAngle, 6),
            ...arcPath(center, pillar - 0.3, ledge.startAngle, back, 3),
        ],
        0,
        { thickness: 0.6, material: floor, sideMaterial: wall, guard: false },
    );
    guardSpoke(context, center, back, [pillar, reach], -direction, lip);
    guardSpoke(context, center, ledge.startAngle, [brink, reach], direction, lip);
    guardBrink(context, ledge, lowered(lip), () => brink - 0.1, -1);
    guardMouth(context, outline, { center, from: back, to: ledge.startAngle }, lip);
    return { depth, center, along: alongLedge(ledge) };
};

type Ledge = Parameters<typeof addHelixRamp>[1];

/** How high the lip of rock along a brink stands, from its lowest to its highest, and what shaped it: the wider apart, the more jagged where it broke. */
type Lip = { heights: Vec2; wall: MaterialKey; grain: RockGrain };

/** The same lip, a little lower, as it stands along a ledge. */
const lowered = ({ heights: [low, high], ...lip }: Lip): Lip => ({ ...lip, heights: [low * 0.7, high * 0.7] });

/** Across a lip of set lava from over the drop to its foot behind: how far back each row of it lies, and what share of its height it has. */
const moltenSection = [
    [-0.08, -0.35],
    [-0.02, 0.5],
    [0.1, 0.9],
    [0.26, 1],
    [0.44, 0.78],
    [0.62, 0.36],
    [0.84, -0.05],
] as const satisfies readonly Vec2[];

/** About how far it is over the rock from one row of the section to the next, in metres, for its texture to lie evenly. */
const moltenRow = 0.3;

/** How long the pieces of a lip of set lava are, and over how many metres it rises from either end, in metres. */
const [moltenPiece, moltenRise] = [0.36, 0.8];

/** Lava that welled over the brink `path` and set there, swelling and sinking as it goes, leaning as {@link addBrokenLip} says. */
const drawMoltenLip = (
    context: ChunkContext,
    center: Vec2,
    path: readonly Vec3[],
    away: 1 | -1,
    { heights: [low, high], wall }: Lip,
): void => {
    const seed = context.info.worldSeed;
    const points = pointsAlong(path, moltenPiece);
    const reached = points.reduce<number[]>(
        (sums, point, index) => [...sums, index ? sums[index - 1] + groundDistance(points[index - 1], point) : 0],
        [],
    );
    const whole = reached[reached.length - 1];
    const isClosed = groundDistance(points[0], points[points.length - 1]) < 0.01;
    // Back from the drop on one side of the path the whole way, however it turns: the side that mostly leans as asked.
    const beside = points.map((_, index): Vec2 => {
        const [from, to] = [points[Math.max(0, index - 1)], points[Math.min(points.length - 1, index + 1)]];
        const [ahead, aside] = directionTo([from[0], from[2]], [to[0], to[2]]);
        return [-aside, ahead];
    });
    const leaning = points.reduce(
        (sum, [x, , z], index) => sum + (x - center[0]) * beside[index][0] + (z - center[1]) * beside[index][1],
        0,
    );
    const side = leaning * away < 0 ? -1 : 1;
    const rows = points.map(([x, y, z], index) => {
        const [backX, backZ] = [beside[index][0] * side, beside[index][1] * side];
        const swell = 0.5 + 0.5 * valueNoise(x * 1.1, z * 1.1 + y * 0.8, seed);
        const ends = isClosed ? 1 : smoothstep(0, moltenRise, Math.min(reached[index], whole - reached[index]));
        const top = lerp(0.06, lerp(low, high, swell), ends);
        return moltenSection.map(([back, share], row): Vec3 => {
            const lump = 0.07 * valueNoise(x * 2.3 + row * 1.7, z * 2.3 + y, seed + 1);
            return [x + backX * (back + lump), y + (share > 0 ? top * share : share), z + backZ * (back + lump)];
        });
    });
    const normals = rows.map((row, index) =>
        row.map((_, across): Vec3 => {
            const along = minus(
                rows[Math.min(rows.length - 1, index + 1)][across],
                rows[Math.max(0, index - 1)][across],
            );
            const over = minus(row[Math.min(row.length - 1, across + 1)], row[Math.max(0, across - 1)]);
            const [backX, backZ] = [beside[index][0] * side, beside[index][1] * side];
            return facing(unit(cross(along, over)), across === 0 ? [-backX, 0, -backZ] : [0, 1, 0]);
        }),
    );
    const [repeatU, repeatV] = repeatMetersOf(wall);
    const uv = (index: number, across: number): Vec2 => [reached[index] / repeatU, (across * moltenRow) / repeatV];
    for (let index = 0; index + 1 < rows.length; index++)
        for (let across = 0; across + 1 < moltenSection.length; across++)
            context.mesh.smoothQuad(
                wall,
                [rows[index][across], rows[index + 1][across], rows[index + 1][across + 1], rows[index][across + 1]],
                [
                    normals[index][across],
                    normals[index + 1][across],
                    normals[index + 1][across + 1],
                    normals[index][across + 1],
                ],
                [uv(index, across), uv(index + 1, across), uv(index + 1, across + 1), uv(index, across + 1)],
            );
};

/**
 * Rock left standing along the brink `path`, `away` 1 where it leans out from `center` and -1 where it leans in: sheer
 * over the drop and falling off behind, never the same height twice. It stops whoever walks up to it.
 */
const addBrokenLip = (context: ChunkContext, center: Vec2, path: readonly Vec3[], away: 1 | -1, lip: Lip): void => {
    for (const [index, to] of path.slice(1).entries()) {
        const from = path[index];
        addEdgeGuard(context, [from[0], from[2]], [to[0], to[2]], [from[1], to[1]], { style: 'none' });
    }
    if (lip.grain === 'molten') {
        drawMoltenLip(context, center, path, away, lip);
        return;
    }
    const {
        heights: [low, high],
        wall,
    } = lip;
    const seed = context.info.worldSeed;
    const profile = ([x, y, z]: Vec3, isEnd: boolean): Vec3[] => {
        const angle = Math.atan2(z - center[1], x - center[0]);
        const out = Math.hypot(x - center[0], z - center[1]);
        const roll = latticeUnit(seed, Math.round(angle * 40), Math.round(y * 8));
        const top = isEnd ? 0.04 : lerp(low, high, roll);
        const lean = 0.05 + 0.16 * latticeUnit(seed, Math.round(angle * 40) + 911, Math.round(y * 8));
        const at = (off: number, height: number): Vec3 => {
            const [px, pz] = polar(center, angle, out + away * off);
            return [px, y + height, pz];
        };
        return [at(-0.06, -0.3), at(lean, top), at(lean + 0.2, top * 0.72), at(0.62, -0.04)];
    };
    const rows = path.map((point, index) => profile(point, index === 0 || index === path.length - 1));
    for (let index = 0; index < path.length - 1; index++) {
        const [a, b] = [rows[index], rows[index + 1]];
        const [x, , z] = path[index];
        const toCenter: Vec3 = [center[0] - x, 0, center[1] - z];
        for (let face = 0; face < 3; face++) {
            const quad: Quad = [a[face], b[face], b[face + 1], a[face + 1]];
            const towards: Vec3 = face === 0 ? [toCenter[0] * away, 0.2, toCenter[2] * away] : [0, 1, 0];
            context.mesh.quad(wall, quad, facing(normalOf(quad), towards));
        }
    }
};

/** Points along `path`, about `step` metres apart. */
const pointsAlong = (path: readonly Vec3[], step: number): Vec3[] =>
    path.flatMap((point, index) => {
        const next = path[index + 1];
        if (!next) return [point];

        const count = Math.max(1, Math.round(groundDistance(point, next) / step));
        return Array.from({ length: count }, (_, each): Vec3 => {
            const share = each / count;
            return lerp3(point, next, share);
        });
    });

/** A low ring of broken rock `radius` round `center` at `height`, as stands round a pool at the foot of a shaft. */
export const addBrokenRing = (context: ChunkContext, center: Vec2, radius: number, height: number, lip: Lip): void => {
    const ring = arcPath(center, radius, 0, Math.PI * 2, 24).map(([x, z]): Vec3 => [x, height, z]);
    addBrokenLip(context, center, ring, 1, lip);
};

/** The level rock the ledge sets out from, closed at its back where the hole goes on. */
const layHead = (
    context: ChunkContext,
    ledge: Ledge,
    direction: number,
    { reach, lip, floor }: { reach: number; lip: Lip; floor: MaterialKey },
): void => {
    const { center, startAngle } = ledge;
    const back = startAngle - direction * headAngle;
    const inside = raggedInside(ledge, 0);
    addSlab(
        context,
        [...arcPath(center, reach + 0.1, back, startAngle, 5), ...arcPath(center, inside, startAngle, back, 3)],
        0,
        { thickness: 0.6, material: floor, sideMaterial: lip.wall, guard: false },
    );
    const brink = [polar(center, back, reach), ...arcPath(center, inside + 0.1, back, startAngle, 3)];
    const level = brink.map(([x, z]): Vec3 => [x, 0, z]);
    addBrokenLip(context, center, pointsAlong(level, 0.45), 1, lip);
};

/**
 * Rock standing along the ledge's open side the whole way down, but for the last step of it: as far out as `outAlong`
 * gives, leaning `away` from the middle or in to it.
 */
const guardBrink = (
    context: ChunkContext,
    { center, startAngle, sweep, from, to }: Ledge,
    lip: Lip,
    outAlong: (turned: number) => number,
    away: 1 | -1,
): void => {
    const pieces = Math.ceil(Math.abs(sweep) / 0.16);
    const path = Array.from({ length: pieces - 1 }, (_, piece): Vec3 => {
        const turned = (sweep * piece) / pieces;
        const [x, z] = polar(center, startAngle + turned, outAlong(turned));
        return [x, from + ((to - from) * piece) / pieces, z];
    });
    addBrokenLip(context, center, path, away, lip);
};

/** How far off the drop beside a spoke is looked at from, so that the rock along it leans squarely away. */
const spokeLean = 14;

/** Rock standing along a spoke of level ground over the drop, between two radii; the drop lies to the side `turn` goes. */
const guardSpoke = (
    context: ChunkContext,
    center: Vec2,
    angle: number,
    [inner, outer]: Vec2,
    turn: number,
    lip: Lip,
): void => {
    const [from, to] = [polar(center, angle, inner), polar(center, angle, outer)];
    const over = polar(polar(center, angle, (inner + outer) / 2), angle + (Math.sign(turn) * Math.PI) / 2, spokeLean);
    const path = [from, to].map(([x, z]): Vec3 => [x, 0, z]);
    addBrokenLip(context, over, pointsAlong(path, 0.45), 1, lip);
};

/** Rock standing round the mouth of the hole, all but where the way in goes over it, between two angles. */
const guardMouth = (
    context: ChunkContext,
    outline: readonly Vec2[],
    { center, from, to }: { center: Vec2; from: number; to: number },
    lip: Lip,
): void => {
    const [middle, half] = [(from + to) / 2, Math.abs(to - from) / 2];
    const closed = [...outline, outline[0]].map(([x, z]): Vec3 => [x, 0, z]);
    // The angle past the way in, once round: the brink is walked from one side of it to the other.
    const past = ([x, , z]: Vec3) => {
        const angle = Math.atan2(z - center[1], x - center[0]) - middle;
        return ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    };
    const brink = pointsAlong(closed, 0.45)
        .slice(0, -1)
        .filter((point) => past(point) > half && past(point) < Math.PI * 2 - half)
        .sort((a, b) => past(a) - past(b));
    addBrokenLip(context, center, brink, 1, lip);
};
