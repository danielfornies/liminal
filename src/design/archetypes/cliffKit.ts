import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { drawZigzagRail } from '../../construction/elements/landBorders';
import { addShadowedSunShaft } from '../../construction/elements/lightVolumes';
import { addLump, type Foliage } from '../../construction/elements/nature';
import type { Landform } from '../../construction/elements/relief';
import { addLeafMass, type CreeperId, layVineRoof, type RoofRib } from '../../construction/elements/vines';
import { addDragonTree, addWhiteColumn } from '../../construction/props/conventProps';
import { addCypress, addGardenTree, addLemonTree, addUmbrellaPine } from '../../construction/props/estateProps';
import { addAgave } from '../../construction/props/gardenProps';
import { reliefSteps } from '../../construction/terrain';
import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp, smoothstep } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import { rectAround, rectContains } from '../../shared/rect';
import type { Rect, Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { freeSpot } from './openLand';
import { anyWay, crossingOf, layEarth, layTrails, type Trail } from './recipes';

/** What the terraces of the convent on the cliff share: their paths, the colonnades under leaves and what grows between them. */

/** Half the width of a path between the terraces, in metres, and how far apart the brick edges of its steps lie where it climbs as `steep` as this. */
const path = { half: 0.9, tread: 1.25, steep: 0.11 } as const;

/** A row of bricks on edge across a path that lies `half` its width either side of a point, as the nose of one of its long shallow steps. */
export const layNose = (context: ChunkContext, [x, z]: Vec2, [dx, dz]: Vec2, half: number = path.half): void => {
    const { mesh } = context;
    const bricks = Math.round(half * 12);
    const long = (half * 2 - 0.06) / bricks;
    const point = (across: number, along: number, up: number): Vec3 => {
        const [px, pz] = [x - dz * across + dx * along, z + dx * across + dz * along];
        return [px, context.groundHeight([px, pz]) + up, pz];
    };
    for (let brick = 0; brick < bricks; brick++) {
        const from = -half + 0.03 + brick * long;
        const to = from + long - 0.012;
        const top = [
            point(from, -0.12, 0.085),
            point(to, -0.12, 0.085),
            point(to, 0.12, 0.085),
            point(from, 0.12, 0.085),
        ] as [Vec3, Vec3, Vec3, Vec3];
        mesh.quad('gardenBrick', top, [0, 1, 0]);
        for (const [a, b, way] of [
            [top[0], top[1], -1],
            [top[3], top[2], 1],
        ] as [Vec3, Vec3, number][])
            mesh.quad(
                'gardenBrick',
                [a, b, [b[0], b[1] - 0.06, b[2]], [a[0], a[1] - 0.06, a[2]]],
                [dx * way, 0, dz * way],
            );
    }
};

/** Stones set on edge in the ground down both sides of a path, some of them sunk or gone, and what has seeded itself between them. */
export const edgePath = (
    context: ChunkContext,
    points: readonly Vec2[],
    isPaved: (at: Vec2) => boolean,
    half: number = path.half,
): void => {
    const { random, size } = context;
    let walked = 0;
    for (let index = 1; index < points.length; index++) {
        const [from, to] = [points[index - 1], points[index]];
        const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const [dx, dz] = [(to[0] - from[0]) / (long || 1), (to[1] - from[1]) / (long || 1)];
        for (walked += long; walked > 0.36; walked -= 0.36)
            for (const side of [-1, 1]) {
                const out = half + random.range(0, 0.07);
                const at: Vec2 = [to[0] - dz * out * side, to[1] + dx * out * side];
                if (random.chance(0.14) || isPaved(at) || at.some((value) => value < 0.1 || value > size - 0.1))
                    continue;
                // Where another path joins, its own floor is left open.
                if (
                    points.some(
                        ([x, z], other) => Math.abs(other - index) > 6 && Math.hypot(x - at[0], z - at[1]) < path.half,
                    )
                )
                    continue;

                const wide = random.range(0.1, 0.17);
                if (random.chance(0.12))
                    addLeafMass(context, random.chance(0.3) ? 'flowering' : 'olive', upOn(context, at, 0.1), {
                        radii: [0.22, 0.17, 0.22],
                        sprays: 9,
                    });
                else
                    addLump(context, 'conventStone', upOn(context, at, 0.02), {
                        radii: [wide, random.range(0.07, 0.12), wide * random.range(0.6, 0.9)],
                        roughness: 0.3,
                        facets: 3,
                        detail: 0,
                    });
            }
    }
};

const upOn = (context: ChunkContext, at: Vec2, up: number): Vec3 => [at[0], context.groundHeight(at) + up, at[1]];

/** A path of the terraces along `points`: worn paving with moss at its edges, in long shallow steps with noses of brick where it climbs, but for the last `stepless` metres. Nothing edges it where the ground beside it `isPaved` too. */
export const layTerracePath = (
    context: ChunkContext,
    points: readonly Vec2[],
    stepless = 0,
    isPaved: (at: Vec2) => boolean = () => false,
): void => {
    edgePath(context, points, isPaved);
    layEarth(context, 'conventPaving', points, path.half);
    for (const point of points) context.keptClear.push(rectAround(point, path.half * 0.8));
    let gone = 0;
    const noses: { at: Vec2; toward: Vec2; gone: number }[] = [];
    const end = points[points.length - 1];
    for (let index = 1; index < points.length - 1; index++) {
        const [from, to] = [points[index - 1], points[index]];
        const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
        const long = Math.hypot(dx, dz);
        gone += long;
        const rise = Math.abs(context.groundHeight(to) - context.groundHeight(points[Math.max(0, index - 3)]));
        if (gone < (noses.at(-1)?.gone ?? -path.tread / 2) + path.tread || long < 1e-3 || rise < long * 3 * path.steep)
            continue;
        if (Math.hypot(to[0] - end[0], to[1] - end[1]) < stepless) continue;

        noses.push({ at: to, toward: [dx / long, dz / long], gone });
    }
    // One step alone on the way is no stair, only something to trip on.
    for (const [index, nose] of noses.entries())
        if (
            [noses[index - 1], noses[index + 1]].some(
                (other) => other && Math.abs(other.gone - nose.gone) < path.tread * 1.5,
            )
        )
            layNose(context, nose.at, nose.toward);
};

/**
 * Paths from every way in to `hub`, meeting the next terrace's at the border, and running into whatever is `paved` already.
 * They are stepped where they climb, unless they go through a wood.
 */
export const layTerraceWays = (
    context: ChunkContext,
    hub: Vec2,
    { paved, isStepped = true }: { paved?: Rect; isStepped?: boolean } = {},
): Trail[] => {
    const trails = layTrails(context, hub, path.half + 0.1, 0.4, true);
    // The paths meet on a round of paving, short of which the steps leave off.
    for (const { points } of trails)
        layTerracePath(
            context,
            points,
            isStepped ? 2.6 : Number.POSITIVE_INFINITY,
            (at) =>
                (paved && rectContains(paved, at)) ||
                trails.some(
                    (other) =>
                        other.points !== points &&
                        other.points.some(([x, z]) => Math.hypot(x - at[0], z - at[1]) < path.half),
                ),
        );
    context.mesh.disc('conventPaving', hub, [0, path.half + 0.35], context.groundHeight(hub) + 0.065);
    return trails;
};

/** Whether everything grows wild or in flower along a stretch of the terraces: one colour of it holds for tens of metres. */
export const flowersAt = ({ origin, info }: ChunkContext, [x, z]: Vec2): Foliage =>
    valueNoise((x + origin[0]) / 34, (z + origin[1]) / 34, hash(info.worldSeed, 'terrace flowers')) > -0.1
        ? 'bougainvillea'
        : 'blossom';

/** Low scrub of the coast set about wherever there is room: rosemary, lentisk, a tuft of something in flower. */
export const plantScrub = (context: ChunkContext, tries: number): void => {
    const { random, size } = context;
    for (let bush = 0; bush < tries; bush++) {
        const at: Vec2 = [random.range(0.9, size - 0.9), random.range(0.9, size - 0.9)];
        const wide = random.range(0.28, 0.62);
        if (!context.placement.claim(rectAround(at, wide), { borderMargin: 0.2 })) continue;

        const ground = context.groundHeight(at);
        const id = random.weighted({ olive: 5, vine: 2, cypress: 1, flowering: 1.4 });
        addLeafMass(context, id, [at[0], ground + wide * 0.45, at[1]], {
            radii: [wide, wide * 0.72, wide],
            sprays: Math.round(14 + wide * 26),
            heart: [at[0], ground, at[1]],
        });
    }
};

type Growth = Partial<Record<'lemon' | 'olive' | 'cypress' | 'agave' | 'dragon' | 'pine', number>>;

/** Trees of the terraces, `count` of them at the most, wherever they stand clear of every path. */
export const plantTerrace = (context: ChunkContext, count: number, growth: Growth): void => {
    const { random } = context;
    for (let tree = 0; tree < count; tree++) {
        const kind = random.weighted(growth as Record<keyof Growth, number>);
        const radius = { lemon: 1.1, olive: 1.2, cypress: 0.8, agave: 0.7, dragon: 1.5, pine: 1.4 }[kind];
        const at = freeSpot(context, radius, 1.4);
        if (!at) continue;

        const placement = anyWay(random, at);
        if (kind === 'lemon') addLemonTree(context, placement, random.range(2.3, 3));
        else if (kind === 'olive') addGardenTree(context, placement, random.range(3, 4.2), 'olive');
        else if (kind === 'cypress') addCypress(context, placement, random.range(6, 9.5));
        else if (kind === 'agave') addAgave(context, placement, random.range(0.6, 0.95));
        else if (kind === 'dragon') addDragonTree(context, placement, random.range(4.6, 6));
        else addUmbrellaPine(context, placement, random.range(7, 9.5));
    }
};

/**
 * Shapes the ground by `form`, which every room that `runsOn` past an edge gives alike, so that it settles back to the land
 * only toward the others.
 */
export const terraceGround = (
    context: ChunkContext,
    form: Landform,
    runsOn: (side: Side) => boolean,
    settle: Vec2 = [0.1, 3],
): void => {
    const { size } = context;
    const step = size / reliefSteps;
    const row = reliefSteps + 1;
    const settling = sides.filter((side) => !runsOn(side));
    context.shapeGround(
        Array.from({ length: row * row }, (_, index) => {
            const point: Vec2 = [(index % row) * step, Math.floor(index / row) * step];
            const insets = { n: point[1], s: size - point[1], w: point[0], e: size - point[0] };
            const inset = Math.min(size, ...settling.map((side) => insets[side]));
            return form(point) * smoothstep(...settle, inset);
        }),
    );
};

/** Where a way comes in at `side`: where the next room's crosses an open side, or the middle of a gap. Undefined at a closed one. */
export const wayInAt = (context: ChunkContext, side: Side): Vec2 | undefined => {
    const { size, info } = context;
    const { shape } = info.edges[side];
    const span = openSpanOf(shape);
    if (!span) return undefined;

    const along = shape.kind === 'open' ? crossingOf(context, side) : (span[0] + span[1]) / 2;
    return { n: [along, 0], s: [along, size], w: [0, along], e: [size, along] }[side] as Vec2;
};

/** The convent's railing between two points of the ground, stopping whoever leans on it. */
export const railBetween = (context: ChunkContext, from: Vec2, to: Vec2): void => {
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (long < 0.3) return;

    drawZigzagRail(
        context,
        (along, up) => {
            const at: Vec2 = [lerp(from[0], to[0], along / long), lerp(from[1], to[1], along / long)];
            return [at[0], context.groundHeight(at) + up, at[1]];
        },
        [0, long],
    );
    context.addSegmentCollider(from, to, 0.1);
};

/** The sun let down on to a point of the ground through whatever grows `high` over it, in a beam as narrow as the gap it found. */
export const letSunThrough = (context: ChunkContext, at: Vec2, high: number): void => {
    const ground = context.groundHeight(at);
    addShadowedSunShaft(
        context,
        [at[0], ground, at[1]],
        { top: ground + high + 1, bottom: ground - 0.2 },
        context.random.range(0.3, 0.6),
        'leafSunShaft',
    );
};

/** A pergola of chestnut poles over whatever is set out at `middle`, `half` its size along each axis, and a vine all over it. */
export const addPergola = (context: ChunkContext, [x, z]: Vec2, [halfX, halfZ]: Vec2, leaves: CreeperId): void => {
    const { mesh } = context;
    const high = 2.75;
    const over = (dx: number, dz: number, up: number): Vec3 => [x + dx, context.groundHeight([x, z]) + up, z + dz];
    for (const dx of [-halfX, halfX])
        for (const dz of [-halfZ, halfZ]) {
            mesh.taperedTube('chestnutPole', over(dx, dz, -0.3), over(dx, dz, high), [0.075, 0.06], 8);
            context.addCircleCollider([x + dx, z + dz], 0.08);
        }
    context.outOfReach(() => {
        for (const dx of [-halfX, halfX])
            mesh.taperedTube(
                'chestnutPole',
                over(dx, -halfZ - 0.35, high),
                over(dx, halfZ + 0.35, high),
                [0.06, 0.05],
                7,
            );
        const rafters = Math.round((halfZ * 2) / 0.7);
        const ribs = Array.from({ length: rafters + 1 }, (_, rafter): RoofRib => {
            const dz = -halfZ + (rafter / rafters) * halfZ * 2;
            return [over(-halfX - 0.3, dz, high + 0.09), over(halfX + 0.3, dz, high + 0.09)];
        });
        for (const [near, far] of ribs) mesh.taperedTube('chestnutPole', near, far, [0.042, 0.034], 6);
        layVineRoof(context, leaves, ribs, { hangs: 0.35, perMeter: 14 });
    });
    for (const [dx, dz] of [
        [-0.4, 0.35],
        [0.45, -0.3],
        [0.1, 0.05],
    ])
        letSunThrough(context, [x + dx * halfX, z + dz * halfZ], high);
};

/** How the colonnades are built: how high their columns stand, how thick the logs over them, and what is grown over those. */
export const colonnade = { height: 2.95, log: 0.085, leaves: 'vine' as CreeperId } as const;

/**
 * The roof of a colonnade over the columns of two rows, pair by pair: a log across each pair, logs along both rows and down
 * the middle, and a thatch of dark leaves lying on them that hangs down at its edges.
 */
export const roofColonnade = (
    context: ChunkContext,
    pairs: readonly (readonly [Vec2, Vec2])[],
    {
        leaves = colonnade.leaves,
        bare = 0.03,
        wood = 'chestnutPole',
    }: { leaves?: CreeperId; bare?: number; wood?: MaterialKey } = {},
): void => {
    const { mesh, random } = context;
    const { height, log } = colonnade;
    const over = ([x, z]: Vec2, up: number): Vec3 => [x, context.groundHeight([x, z]) + height + up, z];
    const between = (a: Vec2, b: Vec2, t: number): Vec2 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    context.outOfReach(() => {
        pairs.forEach(([near, far], index) => {
            mesh.taperedTube(
                wood,
                over(between(near, far, -0.16), 0.08),
                over(between(near, far, 1.16), 0.08),
                [log * 1.15, log],
                8,
            );
            const next = pairs[index + 1];
            if (!next) return;

            for (const share of [0, 0.34, 0.66, 1])
                mesh.taperedTube(
                    wood,
                    over(between(near, far, share), 0.22),
                    over(between(next[0], next[1], share), 0.22),
                    [log * 0.7, log * 0.6],
                    6,
                );
            // One bay in a while is let go bare, and the sun stands in it.
            if (random.chance(bare)) return;

            const rib = ([one, other]: readonly [Vec2, Vec2]): RoofRib => [
                over(between(one, other, -0.1), 0.26),
                over(between(one, other, 1.1), 0.26),
            ];
            layVineRoof(context, leaves, [rib([near, far]), rib(next)], { hangs: 0.9, perMeter: 24 });
            if (index % 2) return;

            const lit = between(between(near, far, random.range(0.25, 0.75)), between(next[0], next[1], 0.5), 0.5);
            letSunThrough(context, lit, height);
        });
    });
};

/** A pair of columns with their roof's logs to carry, unless a way goes through where one would stand. */
export const raisePair = (context: ChunkContext, [near, far]: readonly [Vec2, Vec2]): void => {
    for (const at of [near, far]) {
        addWhiteColumn(context, at, colonnade.height);
        context.placement.reserve(rectAround(at, 0.42));
    }
};
