import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import type { MaterialKey } from '../../materials/materialCatalog';
import { hash, SeededRandom } from '../../shared/random';
import { expandRect, rectOf } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides, type ZoneId } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFacePoint } from '../edgeFrame';
import { addNeonTube } from './fittings';
import { thinRing } from './fixings';
import { addLimb } from './nature';

/**
 * Lines that run on through the wall from one place into the next: a painted stripe, a carpet, a rill of water,
 * mine rails, pipes, a neon tube, a root. The two rooms either side of an edge each lay their own half. All
 * they share, such as where it crosses, how wide it is and what it is made of, they draw from the edge itself, so
 * the halves meet. How far each half runs in is its own room's affair, as is where it ends.
 */

const kinds = ['stripe', 'runner', 'rill', 'rails', 'pipes', 'neon', 'root'] as const;
type CrossingKind = (typeof kinds)[number];

/** The zones each line may run between: any two of its own. */
const carriedBy: Record<CrossingKind, readonly ZoneId[]> = {
    stripe: [
        'parking',
        'office',
        'school',
        'megastructure',
        'mainframe',
        'works',
        'service',
        'furnitureStore',
        'brutalist',
        'alley',
        'street',
        'megablock',
        'arcade',
        'fairHall',
        'gallery',
    ],
    runner: [
        'hotel',
        'palace',
        'amberHalls',
        'gallery',
        'cathedral',
        'arcade',
        'club',
        'celestial',
        'office',
        'spa',
        'furnitureStore',
        'school',
    ],
    rill: [
        'spa',
        'nightPools',
        'poolrooms',
        'cave',
        'amberHalls',
        'sewer',
        'palace',
        'sauna',
        'brutalist',
        'catacombs',
        'service',
    ],
    rails: [
        'cave',
        'catacombs',
        'service',
        'sewer',
        'megastructure',
        'brutalist',
        'hell',
        'parking',
        'fairHall',
        'works',
        'gasworks',
    ],
    pipes: [
        'service',
        'sewer',
        'metro',
        'megastructure',
        'mainframe',
        'works',
        'gasworks',
        'parking',
        'brutalist',
        'spa',
        'nightPools',
        'poolrooms',
        'catacombs',
        'furnitureStore',
        'arcade',
        'club',
        'school',
        'gallery',
        'palace',
        'hotel',
    ],
    neon: ['arcade', 'club', 'fairHall', 'parking', 'hotel', 'megastructure', 'nightPools', 'service'],
    root: [
        'forest',
        'field',
        'backyards',
        'cave',
        'cemetery',
        'catacombs',
        'ghostPark',
        'meadow',
        'fair',
        'canyon',
        'cathedral',
        'poolrooms',
        'spa',
        'office',
        'school',
        'hell',
        'sewer',
    ],
};

/** How readily each kind comes up, where two places could share more than one. */
const weights: Record<CrossingKind, number> = {
    stripe: 1.2,
    runner: 1.4,
    rill: 1.6,
    rails: 1.4,
    pipes: 1.1,
    neon: 1.2,
    root: 1,
};

/** Lines a door's leaf would sweep through, so they cross only where nothing hangs. */
const needsNoDoor: ReadonlySet<CrossingKind> = new Set(['rill', 'rails', 'root']);

/** Lines that come out of the wall over head height, so they need a wall to come out of. */
const overhead: ReadonlySet<CrossingKind> = new Set(['pipes', 'neon']);

/** The odds that a border that could carry a line does. */
const crossingOdds = 0.55;

/** How far the floors either side may differ, in metres, for a line to run on over them. */
const level = 0.02;

type Crossing = {
    side: Side;
    kind: CrossingKind;
    /** Metres along the edge, from its lower coordinate. */
    along: number;
    /** Everything the two halves share, drawn in the same order by both. */
    shared: SeededRandom;
};

const isGround = (zone: ZoneId): boolean => zones[zone].terrain !== undefined;

/** Where on an edge a line comes out of the wall: clear of its corners and `opening`. */
const besideOpening = (random: SeededRandom, [from, to]: Vec2): number | undefined => {
    const size = worldConfig.chunkSize;
    const stretches: Vec2[] = [
        [1.6, from - 0.7],
        [to + 0.7, size - 1.6],
    ];
    const long = stretches.filter(([low, high]) => high - low > 0.2);
    return long.length ? random.range(...random.pick(long)) : undefined;
};

/** The line that crosses the edge at `side`, the same asked from either side of it, if one does. */
const crossingAt = (context: ChunkContext, side: Side): Crossing | undefined => {
    const { edges, record, worldSeed } = context.info;
    const { key, shape, neighbor, rise, level: opening } = edges[side];
    const span = openSpanOf(shape);
    if (!span || !record.mingles || !neighbor.mingles || neighbor.zone === record.zone) return undefined;

    const between = [record.zone, neighbor.zone] as const;
    const onLand = between.some(isGround);
    if (!onLand && (Math.abs(rise) > level || Math.abs(opening) > level)) return undefined;

    const shared = new SeededRandom(hash(worldSeed, 'crossing line', key));
    if (!shared.chance(crossingOdds)) return undefined;

    const low = Math.min(...between.map((zone) => zones[zone].ceilingHeight));
    const allowed = kinds.filter((kind) => {
        if (!between.every((zone) => carriedBy[kind].includes(zone))) return false;
        if (onLand && kind !== 'root') return false;
        if (shape.kind === 'door' && needsNoDoor.has(kind)) return false;

        return !overhead.has(kind) || (shape.kind !== 'open' && low >= 3.1);
    });
    if (!allowed.length) return undefined;

    const kind = shared.weighted(Object.fromEntries(allowed.map((id) => [id, weights[id]])) as typeof weights);
    const inset = Math.min(0.9, (span[1] - span[0]) / 2);
    const along = overhead.has(kind)
        ? besideOpening(shared, span)
        : kind === 'runner' || shape.kind === 'door'
          ? (span[0] + span[1]) / 2
          : shared.range(span[0] + inset, span[1] - inset);
    return along === undefined ? undefined : { side, kind, along, shared };
};

/** A chunk point `depth` in from the border itself, half the wall's depth outside its face. */
const fromBorder = (side: Side, along: number, depth: number): Vec2 => {
    const [x, , z] = wallFacePoint(side, along, 0, depth - worldConfig.wallHalfThickness);
    return [x, z];
};

/** How far in from the border the floor is free for something `half` wide either side of `along`, up to `most`. */
const freeRun = (context: ChunkContext, { side, along }: Crossing, half: number, most: number): number => {
    const step = 0.25;
    let reached = 0;
    while (reached + step <= most) {
        const a = fromBorder(side, along - half, reached + 0.01);
        const b = fromBorder(side, along + half, reached + step);
        if (!context.isClear(rectOf(a[0], a[1], b[0], b[1]))) break;

        reached += step;
    }
    return reached;
};

/** A strip lying on the floor from depth `from` to `to`, `half` either side of `along`. */
const layStrip = (
    context: ChunkContext,
    side: Side,
    material: MaterialKey,
    [from, to]: Vec2,
    along: Vec2,
    height: number,
): void => {
    const [a, b] = [fromBorder(side, along[0], from), fromBorder(side, along[1], to)];
    context.mesh.level(material, rectOf(a[0], a[1], b[0], b[1]), height);
};

/** A block standing on the floor, by its range in from the border, along the edge and up. */
const layBlock = (
    context: ChunkContext,
    side: Side,
    material: MaterialKey,
    depths: Vec2,
    along: Vec2,
    [bottom, top]: Vec2,
): void => {
    const [a, b] = [fromBorder(side, along[0], depths[0]), fromBorder(side, along[1], depths[1])];
    context.mesh.box(material, [a[0], bottom, a[1]], [b[0], top, b[1]], ['bottom']);
};

const stripePaints = ['paintYellow', 'roadPaint', 'paintBlue', 'paintRed', 'paintTeal'] as const;

/** Lines painted on the floor, one or a few side by side, worn into dashes where they give out. */
const layStripe = (context: ChunkContext, crossing: Crossing, random: SeededRandom): number => {
    const { side, along, shared } = crossing;
    const lines = shared.shuffle([...stripePaints]).slice(0, shared.pick([1, 1, 1, 2, 2, 3]));
    const width = shared.range(0.07, 0.16);
    const pitch = width + 0.06;
    const half = (lines.length * pitch) / 2;
    const run = freeRun(context, crossing, half, random.range(4, 11));
    const solid = Math.max(0, run - random.range(1.2, 2.4));
    lines.forEach((paint, index) => {
        const at = along - half + index * pitch;
        const across: Vec2 = [at, at + width];
        if (solid > 0) layStrip(context, side, paint, [0, solid], across, 0.016);
        for (let depth = solid; depth < run - 0.1; ) {
            const worn = (depth - solid) / Math.max(0.1, run - solid);
            const dash = Math.min(random.range(0.12, 0.45) * (1.1 - worn), run - depth);
            layStrip(context, side, paint, [depth, depth + dash], across, 0.016);
            depth += dash + random.range(0.06, 0.3) * (0.4 + worn);
        }
    });
    return run;
};

const runners = [
    'hotelCarpet',
    'velvet',
    'persianRug',
    'kilim',
    'kilimTeal',
    'clubCarpet',
    'grandTapestryBlue',
    'greenRug',
] as const;

/** A carpet laid through the opening, bound at its edges, its end square, frayed, or turned back on itself. */
const layRunner = (context: ChunkContext, crossing: Crossing, random: SeededRandom): number => {
    const { side, along, shared } = crossing;
    const material = shared.pick(runners);
    const binding = shared.pick(['brass', 'grandFelt', 'grandLeather', 'inkBlack'] as const);
    const span = openSpanOf(context.info.edges[side].shape) ?? [0, 0];
    const half = Math.min((span[1] - span[0]) / 2 - 0.12, shared.range(0.5, 0.95));
    const run = freeRun(context, crossing, half, random.range(3, 9));
    if (run < 0.8) return 0;

    layStrip(context, side, material, [0, run], [along - half, along + half], 0.018);
    for (const edge of [-1, 1]) {
        const at = along + edge * (half - 0.05);
        layStrip(context, side, binding, [0, run], [at - 0.02, at + 0.02], 0.022);
    }
    const end = random.weighted({ square: 1, frayed: 1.4, turned: 1 });
    if (end === 'square')
        layStrip(context, side, binding, [run - 0.07, run - 0.03], [along - half, along + half], 0.022);
    if (end === 'frayed')
        for (let at = along - half; at < along + half; at += random.range(0.03, 0.09))
            layStrip(context, side, material, [run, run + random.range(0.03, 0.22)], [at, at + 0.02], 0.018);
    if (end === 'turned') {
        const [a, b] = [-half, half].map((offset) => fromBorder(side, along + offset, run));
        context.mesh.tube(material, [a[0], 0.045, a[1]], [b[0], 0.045, b[1]], 0.035, 8, true);
    }
    return run;
};

const kerbs = ['coping', 'cryptFlags', 'amberDarkStone', 'concrete', 'slateFloor', 'marbleBlack'] as const;

/** Water let run in a shallow kerbed channel, down to a grating in the floor. */
const layRill = (context: ChunkContext, crossing: Crossing, random: SeededRandom): number => {
    const { side, along, shared } = crossing;
    const half = shared.range(0.14, 0.26);
    const kerb = shared.range(0.05, 0.09);
    const stone = shared.pick(kerbs);
    const outer = half + kerb;
    const run = freeRun(context, crossing, outer + 0.06, random.range(3, 9));
    if (run < 1) return 0;

    const mouth = run - (outer * 2 + 0.05);
    layStrip(context, side, 'puddle', [0, mouth], [along - half, along + half], 0.016);
    for (const edge of [-1, 1]) {
        const range: Vec2 = edge < 0 ? [along - outer, along - half] : [along + half, along + outer];
        layBlock(context, side, stone, [0, mouth], range, [0, 0.035]);
    }
    const drain = fromBorder(side, along, mouth + outer);
    context.mesh.disc('puddle', drain, [0, outer - 0.02], 0.016);
    context.mesh.disc(stone, drain, [outer - 0.03, outer + 0.05], 0.036);
    context.withDetail('rillGrating', () => {
        for (let bar = -2; bar <= 2; bar++) {
            const reach = Math.sqrt(Math.max(0, outer ** 2 - (bar * outer * 0.36) ** 2));
            const a = fromBorder(side, along + bar * outer * 0.36, mouth + outer - reach);
            const b = fromBorder(side, along + bar * outer * 0.36, mouth + outer + reach);
            context.mesh.tube('metalDark', [a[0], 0.028, a[1]], [b[0], 0.028, b[1]], 0.008, 4);
        }
    });
    return run;
};

/** A narrow railway on rough sleepers, running out where they stop. */
const layRails = (context: ChunkContext, crossing: Crossing, random: SeededRandom): number => {
    const { side, along, shared } = crossing;
    const gauge = shared.range(0.26, 0.36);
    const timber = shared.pick(['minePlank', 'plankOld', 'oakBeam', 'concrete'] as const);
    const run = freeRun(context, crossing, gauge + 0.2, random.range(4, 12));
    if (run < 1) return 0;

    const railEnds = [run - random.range(0, 0.7), run - random.range(0, 0.7)];
    for (const [index, edge] of [-1, 1].entries()) {
        const at = along + edge * gauge;
        layBlock(context, side, 'railIron', [0, railEnds[index]], [at - 0.022, at + 0.022], [0.03, 0.065]);
    }
    for (let depth = 0.3; depth < run; depth += 0.62) {
        const slip = random.range(-0.05, 0.05);
        const reach = gauge + random.range(0.1, 0.18);
        layBlock(
            context,
            side,
            timber,
            [depth - 0.08, depth + 0.08],
            [along - reach + slip, along + reach + slip],
            [0, 0.032],
        );
    }
    return run;
};

/** Pipes out of the wall overhead, a collar round each, which turn up into the ceiling or stop at a capped end. */
const hangPipes = (context: ChunkContext, crossing: Crossing, random: SeededRandom): number => {
    const { side, along, shared } = crossing;
    const { mesh, headroom } = context;
    const count = shared.integer(1, 3);
    const height = shared.range(2.5, 2.75);
    const material = shared.pick([
        'grandCopper',
        'metalPaint',
        'metalRust',
        'paintRed',
        'paintBlue',
        'enamelGreen',
    ] as const);
    const radii = Array.from({ length: count }, () => shared.range(0.035, 0.085));
    if (headroom < height + 0.35) return 0;

    const reach = random.range(1, 3.4);
    const a = fromBorder(side, along - 0.15, 0);
    const b = fromBorder(side, along + count * 0.24, reach + 0.1);
    if (context.isSolidWithin(rectOf(a[0], a[1], b[0], b[1]), [height - 0.2, headroom])) return 0;

    radii.forEach((radius, index) => {
        const at = along + index * 0.24;
        const end = reach - index * 0.22;
        const point = (depth: number, up = height): Vec3 => {
            const [x, z] = fromBorder(side, at, depth);
            return [x, up, z];
        };
        const face = worldConfig.wallHalfThickness;
        mesh.tube(material, point(0), point(end), radius, 9);
        mesh.tube('metalDark', point(face), point(face + 0.03), radius * 1.7, 12, true);
        if (headroom < 7 && random.chance(0.75)) {
            mesh.sphere(material, point(end), radius * 1.15, 8);
            mesh.tube(material, point(end), point(end, headroom), radius, 9);
            mesh.tube('metalDark', point(end, headroom - 0.03), point(end, headroom), radius * 1.7, 12, true);
        } else {
            mesh.tube('metalDark', point(end), point(end + 0.05), radius * 1.3, 10, true);
        }
        mesh.tube('metalDark', point(end * 0.6), point(end * 0.6 + 0.04), radius * 1.35, 10, true);
    });
    context.withDetail(
        'pipeStraps',
        () => {
            const [x, z] = fromBorder(side, along, reach * 0.5);
            thinRing(mesh, 'metalDark', [x, height, z], radii[0] * 1.3);
        },
        true,
    );
    return reach;
};

const tubes = ['neonPink', 'neonCyan', 'neonViolet', 'neonAmber', 'neonGreen', 'neonRed'] as const;

/** A neon tube out of the wall overhead, running on into the room and bent up, down or round at its end. */
const hangNeon = (context: ChunkContext, crossing: Crossing, random: SeededRandom): number => {
    const { side, along, shared } = crossing;
    const height = shared.range(2.55, 2.75);
    const material = shared.pick(tubes);
    if (context.headroom < height + 0.3) return 0;

    const reach = random.range(1.6, 4.2);
    const bend = random.pick([-1, 1]) * random.range(0.4, 1.1);
    const [a, b] = [fromBorder(side, along - 1.2, 0), fromBorder(side, along + 1.2, reach + 0.2)];
    if (context.isSolidWithin(rectOf(a[0], a[1], b[0], b[1]), [height - 0.2, height + 0.3])) return 0;

    const point = (at: number, depth: number, up = height): Vec3 => {
        const [x, z] = fromBorder(side, at, depth);
        return [x, up, z];
    };
    const kinked = random.chance(0.4)
        ? [point(along, reach * 0.4), point(along + bend * 0.5, reach * 0.55), point(along + bend * 0.5, reach)]
        : [point(along, reach), point(along + bend, reach)];
    addNeonTube(
        context,
        [point(along, 0), ...kinked],
        { material, behavior: { kind: random.chance(0.8) ? 'buzz' : 'flicker' }, candela: 5, radius: 0.02 },
        [0, -0.3, 0],
    );
    return reach;
};

/** A root come up through the floor on one side and gone down again on the other, forking as it thins. */
const layRoot = (context: ChunkContext, crossing: Crossing, random: SeededRandom): number => {
    const { side, along, shared } = crossing;
    const girth = shared.range(0.05, 0.1);
    const run = freeRun(context, crossing, 0.35, random.range(2.5, 7));
    if (run < 1) return 0;

    const ground = (point: Vec2) => context.groundHeight(point);
    const points: Vec3[] = [];
    let sway = 0;
    for (let depth = 0; depth < run; depth += 0.4) {
        // Level and square on at the border, where the other half of it goes on.
        if (depth > 0.5) sway = Math.max(-0.3, Math.min(0.3, sway + random.range(-0.16, 0.16)));
        const at = fromBorder(side, along + sway, depth);
        points.push([at[0], ground(at) + girth * (depth > run - 0.5 ? -1.2 : 0.25), at[1]]);
    }
    if (points.length < 3) return 0;

    addLimb(context, 'bark', points, { radii: [girth, girth * 0.35], sides: 7, rings: points.length * 2, gnarl: 0.25 });
    for (let fork = random.integer(1, 3); fork > 0; fork--) {
        const from = random.pick(points.slice(1, -1));
        const heading = random.range(0, Math.PI * 2);
        const reach = random.range(0.5, 1.1);
        const tip: Vec2 = [from[0] + Math.cos(heading) * reach, from[2] + Math.sin(heading) * reach];
        if (!context.isClear(expandRect(rectOf(from[0], from[2], ...tip), 0.05))) continue;

        const middle: Vec3 = [(from[0] + tip[0]) / 2 + 0.05, from[1], (from[2] + tip[1]) / 2 - 0.05];
        addLimb(context, 'bark', [from, middle, [tip[0], ground(tip) - 0.06, tip[1]]], {
            radii: [girth * 0.5, 0.012],
            sides: 5,
            rings: 5,
        });
    }
    return run;
};

const lay: Record<CrossingKind, (context: ChunkContext, crossing: Crossing, random: SeededRandom) => number> = {
    stripe: layStripe,
    runner: layRunner,
    rill: layRill,
    rails: layRails,
    pipes: hangPipes,
    neon: hangNeon,
    root: layRoot,
};

/** A line laid through an edge: what it is, and how far it runs into this room. */
export type LaidCrossing = { side: Side; kind: CrossingKind; along: number; reach: number };

/**
 * Lays this room's half of every line that crosses its edges, over the finished room and round whatever stands in
 * it. `streamOf` gives each edge a random stream of its own for what its half need not share.
 */
export const layCrossings = (context: ChunkContext, streamOf: (side: Side) => SeededRandom): LaidCrossing[] =>
    sides.flatMap((side) => {
        const crossing = crossingAt(context, side);
        if (!crossing) return [];

        const random = streamOf(side);
        let reach = 0;
        context.withRandom(random, () => {
            reach = lay[crossing.kind](context, crossing, random);
        });
        return reach > 0 ? [{ side, kind: crossing.kind, along: crossing.along, reach }] : [];
    });
