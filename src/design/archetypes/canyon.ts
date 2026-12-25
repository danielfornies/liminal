import type { ChunkContext } from '../../construction/ChunkContext';
import { addShadowedSunShaft } from '../../construction/elements/lightVolumes';
import { arcPath, polar } from '../../construction/elements/organic';
import {
    addFissure,
    addRockPool,
    discKeepout,
    fillWithRock,
    type Keepout,
    pickWallSpots,
    type RockFoot,
    type RockTier,
    ragged,
    rectKeepout,
    trailKeepouts,
} from '../../construction/elements/rock';
import { addRockCutTomb, tombSize } from '../../construction/elements/rockCutTomb';
import { addFern } from '../../construction/props/forestProps';
import {
    addAnimalSkull,
    addBalancedRock,
    addBoulder,
    addDeadBranch,
    addDriftwoodJam,
    addHoodoo,
    addLadder,
    addPictographPanel,
    addPitons,
    addPlankBridge,
    addRockArch,
    addRockBlob,
    addSandDrift,
    addSeepGarden,
} from '../../construction/props/rockProps';
import { addCairn } from '../../construction/props/sculptureProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf, distanceBetween, pointInPolygon } from '../../shared/geometry';
import { clamp } from '../../shared/math';
import { hash, valueNoise } from '../../shared/random';
import { expandRect, rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { sides } from '../../types/world';
import { wingRandom } from '../moods';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { beastAmong, chasmLips, crackInset, crackOutline, crackPlace, waysToBridge } from './cave';
import {
    type AxisFrame,
    askew,
    axisFrameTowards,
    layTrails,
    pointsOf,
    randomTurns,
    spotsApart,
    type Trail,
} from './recipes';

/** The rock that pairs with each canyon wall finish in the tiers above it. */
const companion: Partial<Record<MaterialKey, MaterialKey>> = {
    canyonRock: 'canyonRockPale',
    canyonRockViolet: 'canyonRockBuff',
    canyonRockBuff: 'canyonRockViolet',
};

/**
 * The finishes of a canyon wall's tiers, one above the other: the zone's wall and the rock that goes with
 * it, so a wing done out in another finish is cut from another stone.
 */
export const strataOf = (context: ChunkContext): MaterialKey[] => {
    const { wallLower, wallUpper } = context.info.zone.materials;
    const pair = [wallLower, companion[wallLower] ?? wallUpper];
    return pair.filter((material, index) => pair.indexOf(material) === index);
};

/** The unit from `from` to `to`, or along the x axis where they coincide. */
const unitBetween = (from: Vec2, to: Vec2): Vec2 => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return length < 1e-6 ? [1, 0] : [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
};

/** The most the canyon's walls rise above its floor, in metres. */
const highestRim = 28;

/** How high over the floor each bed of the canyon's rock ends, in metres. They dip and rise together over a long way. */
const bedTops = [6.8, 11.2, 15.4, 20.4, 24.2, highestRim] as const;
const bedDip = { by: 1.1, over: 34 } as const;

/**
 * The tiers of one mass of canyon wall round `center`: a straight foot that stops the player, then stages that overhang the
 * slot and stand back from it in turn, up to the top of the cliff. Each stage is one bed of the rock, which lies at the same
 * height all through the canyon, so that ledges and changes of colour run on along the walls from mass to mass.
 */
const wallTiers = (context: ChunkContext, center: Vec2, minimum: number): RockTier[] => {
    const { random, origin, info } = context;
    const dip =
        bedDip.by *
        valueNoise(
            (origin[0] + center[0]) / bedDip.over,
            (origin[1] + center[1]) / bedDip.over,
            hash(info.worldSeed, 'canyon beds'),
        );
    const strata = strataOf(context);
    const lowest = bedTops.findIndex((top) => top >= Math.max(minimum, 15));
    const beds = bedTops.slice(0, random.integer(lowest, bedTops.length - 1) + 1);
    let overhangs = random.chance(0.65);
    return beds.map((bed, index): RockTier => {
        const top = bed + dip + random.range(-0.2, 0.2);
        const material = strata[index % strata.length];
        if (!index) return { top, material };

        const shift: Vec2 = [random.range(-0.35, 0.35), random.range(-0.35, 0.35)];
        const over = overhangs;
        overhangs = !overhangs || random.chance(0.3);
        return over
            ? {
                  top,
                  material,
                  give: random.range(0.3, 0.65),
                  scale: random.range(1, 1.08),
                  shift,
                  sheer: random.chance(0.3),
              }
            : {
                  top,
                  material,
                  give: random.range(1.05, 1.5),
                  scale: random.range(0.8, 0.95),
                  shift,
                  back: random.range(0.2, 0.7),
                  sheer: random.chance(0.2),
              };
    });
};

/** The way the sun climbs over the floor, and how many metres it rises for every metre it goes that way. */
const sunClimb = (): { heading: Vec2; rise: number } => {
    const [sx, sy, sz] = worldConfig.sunDirection;
    const across = Math.hypot(sx, sz);
    return { heading: [sx / across, sz / across], rise: sy / across };
};

/**
 * Notches cut down through a slot's wall towards the sun, so it reaches in under the overhangs. From
 * `floor` metres over the slot each climbs with the sun through the masses centred up to `width` off its
 * line, a mass reaching about `girth` towards it. At most `count`, `apart` metres apart, each over a part
 * of the slot with `reach` metres of the chunk towards the sun, so the notch is not stopped at the edge.
 */
const sunGap = { floor: 6, width: 2.8, girth: 2.2, count: 2, apart: 6, reach: 10 };

/** Where along the trails the slot's wall is notched for the sun: see {@link sunGap}. */
const gapsAlong = (context: ChunkContext, trails: readonly Trail[]): Vec2[] => {
    const { size } = context;
    const { heading } = sunClimb();
    const toEdge = (value: number, step: number): number => {
        if (step === 0) return Number.POSITIVE_INFINITY;

        return (step > 0 ? size - value : -value) / step;
    };
    const room = ([x, z]: Vec2): number => Math.min(toEdge(x, heading[0]), toEdge(z, heading[1]));
    const candidates = pointsOf(trails)
        .filter((point) => Math.min(...point, size - point[0], size - point[1]) > 2 && room(point) >= sunGap.reach)
        .sort((a, b) => room(b) - room(a));
    const gaps: Vec2[] = [];
    for (const point of candidates) {
        if (gaps.length >= sunGap.count) break;
        if (gaps.some((other) => distanceBetween(other, point) < sunGap.apart)) continue;

        gaps.push(point);
    }
    return gaps;
};

/**
 * The tiers of the wall mass centred at `center`, cut down where a notch passes, low enough for the sun to
 * clear, and standing back from the slot there rather than overhanging it.
 */
const notched = (tiers: RockTier[], center: Vec2, gaps: readonly Vec2[]): RockTier[] => {
    const { heading, rise } = sunClimb();
    const caps = gaps.map((gap) => {
        const [dx, dz] = [center[0] - gap[0], center[1] - gap[1]];
        const along = dx * heading[0] + dz * heading[1];
        const off = Math.abs(dx * heading[1] - dz * heading[0]);
        if (along < 0 || off > sunGap.width) return Number.POSITIVE_INFINITY;

        return sunGap.floor + rise * Math.max(0, along - sunGap.girth);
    });
    const cap = Math.min(...caps);
    const [foot, ...stages] = tiers;
    if (cap >= tiers[tiers.length - 1].top) return tiers;

    const below = stages.filter((tier) => tier.top < cap);
    const last = below.at(-1)?.top ?? foot.top;
    const lowered = cap - last > 1.5 ? [...below, { ...stages[below.length], top: cap }] : below;
    return [foot, ...lowered.map((tier) => ({ ...tier, give: Math.max(tier.give ?? 1, 1.05) }))];
};

/** How a slot is cut: its walls `minimum` high at least, their feet undercut by `undercut`, notched at `gaps`. */
type SlotCut = { minimum?: number; undercut?: number; gaps?: readonly Vec2[] };

/**
 * Cliff over the whole chunk but for what the keepouts leave clear: the slot's walls. The sky's fill falls
 * off down them, from their tops to the sand.
 */
export const cutSlot = (
    context: ChunkContext,
    keepouts: readonly Keepout[],
    { minimum = 16, undercut = 0.5, gaps = [] }: SlotCut = {},
): RockFoot[] => {
    const feet = fillWithRock(context, {
        keepouts,
        cell: 2.1,
        plan: (center) => notched(wallTiers(context, center, minimum), center, gaps),
        materials: strataOf(context),
        undercut: undercut || undefined,
        sides: 20,
    });
    if (feet.length) context.openToSkyAt(meanTop(feet));
    return feet;
};

/** How high the walls stand on average. */
const meanTop = (feet: readonly RockFoot[]): number =>
    feet.length ? feet.reduce((sum, foot) => sum + foot.top, 0) / feet.length : highestRim;

/** The grid the rock is judged on for the sun: cells across the chunk and layers up it, in metres. */
const rockGrid = { cell: 0.5, layer: 2 };

/**
 * Where the rock stands in the chunk, roughly: a grid of `rockGrid.cell` cells, each with a flag for every
 * `rockGrid.layer` metres up to the highest rim, set where some mass fills it at that height. Each mass
 * fills a layer with the outline it rises through nearest that height, so overhangs stand where they are.
 */
const rockSpace = (context: ChunkContext, feet: readonly RockFoot[]): { cells: number; filled: Uint8Array } => {
    const { cell, layer } = rockGrid;
    const cells = Math.round(context.size / cell);
    const layers = Math.ceil(highestRim / layer);
    const filled = new Uint8Array(cells * cells * layers);
    const span = (low: number, high: number): Vec2 => [
        Math.max(0, Math.floor(low / cell)),
        Math.min(cells, Math.ceil(high / cell)),
    ];
    for (const { rings, top } of feet) {
        for (let level = 0; level < layers && (level + 0.5) * layer < top; level++) {
            const height = (level + 0.5) * layer;
            const { outline } = rings.reduce((best, ring) =>
                Math.abs(ring.y - height) < Math.abs(best.y - height) ? ring : best,
            );
            const { x0, z0, x1, z1 } = boundsOf(outline);
            const [[i0, i1], [j0, j1]] = [span(x0, x1), span(z0, z1)];
            for (let i = i0; i < i1; i++)
                for (let j = j0; j < j1; j++)
                    if (pointInPolygon([(i + 0.5) * cell, (j + 0.5) * cell], outline))
                        filled[i + cells * (j + cells * level)] = 1;
        }
    }
    return { cells, filled };
};

/**
 * The way the sun comes down to `point`, judged roughly by the rock: the lowest height over it, by the
 * metre, that the sun reaches with no rock in its way, and the height it comes into the canyon at, where
 * the last rock it passes stops. Past the chunk's edges the canyon is taken to run on as it meets them.
 * The sun's own shadows settle what this misses.
 */
const sunPath = (space: { cells: number; filled: Uint8Array }, point: Vec2): { lowest: number; lip: number } => {
    const { cell, layer } = rockGrid;
    const { cells, filled } = space;
    const layers = filled.length / (cells * cells);
    const [sx, sy, sz] = worldConfig.sunDirection;
    const index = (value: number) => clamp(value, 0, cells - 1);
    // The height a ray rising from `start` comes clear of the last rock beside it, or none if rock stops it.
    const climb = (start: number): number | undefined => {
        let clear = start;
        for (let rise = 0; start + rise < layers * layer; rise += cell / 2) {
            const level = Math.floor((start + rise) / layer);
            const i = Math.floor((point[0] + (sx / sy) * rise) / cell);
            const j = Math.floor((point[1] + (sz / sy) * rise) / cell);
            const rock = (di: number, dj: number) => filled[index(i + di) + cells * (index(j + dj) + cells * level)];
            if (rock(0, 0)) return undefined;

            if (rock(-1, 0) || rock(1, 0) || rock(0, -1) || rock(0, 1)) clear = start + rise;
        }
        return clear;
    };
    for (let start = 0; start < highestRim - 4; start += 1) {
        const lip = climb(start);
        if (lip !== undefined) return { lowest: start, lip: Math.max(lip + 1, start + 4) };
    }
    return { lowest: highestRim, lip: highestRim };
};

/** The trail with the most points, if any trail was laid. */
const longest = (trails: readonly Trail[]): Trail | undefined =>
    trails.reduce<Trail | undefined>(
        (best, trail) => (!best || trail.points.length > best.points.length ? trail : best),
        undefined,
    );

/** How far `point` stands from the nearest point of any trail other than `own`, and from `hub`. */
const farFromOthers = (point: Vec2, own: Trail, trails: readonly Trail[], hub: Vec2): number =>
    Math.min(
        Math.hypot(point[0] - hub[0], point[1] - hub[1]),
        ...trails
            .filter((trail) => trail !== own)
            .flatMap((trail) => trail.points.map((other) => Math.hypot(point[0] - other[0], point[1] - other[1]))),
    );

/** Sand blown into drifts against the foot of the walls, along the trails. */
const driftSand = (context: ChunkContext, trails: readonly Trail[], reach: number, count: number): void => {
    const { random } = context;
    for (let drift = 0; drift < count && trails.length; drift++) {
        const trail = random.pick(trails);
        if (trail.points.length < 6) continue;

        const index = random.integer(2, trail.points.length - 3);
        const [a, b] = [trail.points[index - 1], trail.points[index + 1]];
        const [ux, uz] = unitBetween(a, b);
        const side = random.chance(0.5) ? 1 : -1;
        const out = side * (reach - random.range(0.1, 0.4));
        const [x, z] = trail.points[index];
        addSandDrift(context, [x - uz * out, z + ux * out], random.range(0.9, 1.9), Math.atan2(-uz, ux));
    }
};

/** A bleached branch leant against a wall of the slot, its foot in the sand. */
const leanBranch = (context: ChunkContext, trails: readonly Trail[], reach: number): void => {
    const { random } = context;
    const trail = longest(trails);
    if (!trail || trail.points.length < 12) return;

    const index = random.integer(5, trail.points.length - 6);
    const [ux, uz] = unitBetween(trail.points[index - 1], trail.points[index + 1]);
    const side = random.chance(0.5) ? 1 : -1;
    const [nx, nz] = [-uz * side, ux * side];
    const [x, z] = trail.points[index];
    const foot: Vec3 = [x + nx * (reach - 0.5), context.groundHeight([x, z]) - 0.1, z + nz * (reach - 0.5)];
    addDeadBranch(context, foot, [x + nx * (reach + 0.1), foot[1] + random.range(1.8, 2.8), z + nz * (reach + 0.1)]);
};

/**
 * A boulder wedged between the walls of the slot well over head height, held there by nothing but the
 * walls' squeeze: set where the trail runs on its own, and wider than the slot is at that height.
 */
const wedgeChockstone = (context: ChunkContext, trails: readonly Trail[], hub: Vec2, reach: number): void => {
    const { random, size } = context;
    for (let attempt = 0; attempt < 6; attempt++) {
        const trail = longest(trails);
        if (!trail || trail.points.length < 24) return;

        const point = trail.points[random.integer(8, trail.points.length - 9)];
        const clear = point[0] > 3 && point[0] < size - 3 && point[1] > 3 && point[1] < size - 3;
        if (!clear || farFromOthers(point, trail, trails, hub) < reach + 3) continue;

        const radius = reach + random.range(0.25, 0.45);
        addRockBlob(
            context,
            [point[0], 2.7 + radius * 0.8, point[1]],
            [radius, radius * 0.8, radius * 0.95],
            strataOf(context)[0],
            0.14,
        );
        return;
    }
};

/** Points over a court of sand `radius` across round `hub`, a metre and a half apart. */
export const courtPoints = (hub: Vec2, radius: number): Vec2[] => {
    const points: Vec2[] = [];
    for (let dx = -radius; dx <= radius; dx += 1.5)
        for (let dz = -radius; dz <= radius; dz += 1.5)
            if (Math.hypot(dx, dz) < radius - 0.8) points.push([hub[0] + dx, hub[1] + dz]);
    return points;
};

/**
 * Sunlight falling into the canyon in up to `count` beams, over those of `points` it reaches deepest,
 * five metres apart at least. Each comes over the lip of the walls along the sun and slants down until
 * the rock stops it, or the sand does where the canyon runs open along the sun.
 */
export const sunInto = (
    context: ChunkContext,
    feet: readonly RockFoot[],
    points: readonly Vec2[],
    count: number,
): void => {
    const space = rockSpace(context, feet);
    const rim = meanTop(feet);
    const paths = points
        .map((point) => ({ point, ...sunPath(space, point) }))
        .filter(({ lowest, lip }) => lip - lowest > 4)
        .sort((a, b) => a.lowest - b.lowest);
    const chosen: Vec2[] = [];
    for (const { point, lowest, lip } of paths) {
        if (chosen.length >= count) break;
        if (chosen.some((other) => Math.hypot(other[0] - point[0], other[1] - point[1]) < 5)) continue;

        chosen.push(point);
        // From no lower than the walls' rim, and a little past where the sun seems to stop, for what the
        // rough grid misses.
        const span = { top: Math.max(lip, rim), bottom: Math.max(0, lowest - 2) };
        addShadowedSunShaft(context, [point[0], lowest, point[1]], span, 1.3, 'canyonSunShaft');
    }
};

/** Half the width of the way through a slot, in metres, by how broad its stretch of the canyon is. */
const slotBreadths = {
    squeeze: [0.45, 0.6],
    corridor: [0.8, 1.1],
    broad: [1.9, 2.6],
} satisfies Record<string, Vec2>;

/**
 * A slot canyon: a crack in the sandstone no wider than a corridor and fifty times as deep, the sand
 * underfoot winding between walls that lean together overhead until the sky is a seam of light. A
 * boulder is wedged high between the walls, sand has drifted against their feet, a branch bleached white
 * leans where some flood left it, and where the wall is notched the sun slants down through it to the sand.
 */
const slot: Archetype = {
    zone: 'canyon',
    label: 'Slot canyon',
    weight: 4,
    build: (context) => {
        const { random, size } = context;
        // Over a stretch the canyon is a squeeze, a corridor, or broad enough for the sun to lie on the sand.
        const breadth = wingRandom(context.info, 'canyon breadth').weighted({ squeeze: 2, corridor: 2, broad: 2 });
        const [least, most] = slotBreadths[breadth];
        const half = random.range(least, most);
        const reach = half + 0.45;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, half);
        const feet = cutSlot(context, [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)], {
            gaps: gapsAlong(context, trails),
        });
        if (breadth !== 'broad' && random.chance(0.65)) wedgeChockstone(context, trails, hub, reach);
        driftSand(context, trails, reach, random.integer(3, 6));
        if (random.chance(0.5)) leanBranch(context, trails, reach);
        sunInto(context, feet, pointsOf(trails), 3);
    },
};

/** The angle round `hub`, of sixteen, furthest from every trail leaving it. */
export const clearestAngle = (
    context: ChunkContext,
    hub: Vec2,
    trails: readonly Trail[],
    taken: readonly number[] = [],
): number => {
    const headings = [
        ...trails.map((trail) => {
            const point = trail.points[Math.max(0, trail.points.length - 9)];
            return Math.atan2(point[1] - hub[1], point[0] - hub[0]);
        }),
        ...taken,
    ];
    const start = context.random.range(0, Math.PI * 2);
    let best = start;
    let bestGap = -1;
    for (let step = 0; step < 16; step++) {
        const angle = start + (step / 16) * Math.PI * 2;
        const gap = Math.min(
            Math.PI,
            ...headings.map((heading) => Math.abs(Math.atan2(Math.sin(angle - heading), Math.cos(angle - heading)))),
        );
        if (gap > bestGap) [best, bestGap] = [angle, gap];
    }
    return best;
};

/**
 * The dry fall: a chute worn smooth and pale down the wall, widening as it drops, where the flood
 * poured over the cliff; it ends at the pool.
 */
const wornChute = (context: ChunkContext, hub: Vec2, radius: number, angle: number, scale = 1): void => {
    const bands: { to: number; width: number; lip: number }[] = [
        { to: 2.6, width: 1.7, lip: 0.4 },
        { to: 5.4, width: 1.35, lip: 0.3 },
        { to: 8.4, width: 1.1, lip: 0.2 },
        { to: 11.6, width: 0.9, lip: 0.12 },
        { to: 15, width: 0.75, lip: 0.05 },
    ];
    let bottom = -0.5;
    for (const { to, width, lip } of bands) {
        const swing = (width * scale) / radius;
        const outline: Vec2[] = [
            ...arcPath(hub, radius - lip, angle - swing, angle + swing, 5),
            ...arcPath(hub, radius + 1.5, angle + swing, angle - swing, 3),
        ];
        context.mesh.prism(strataOf(context).at(-1) ?? 'canyonRockPale', outline, [bottom, to], {
            smooth: true,
            hidden: ['bottom'],
        });
        bottom = to;
    }
};

/**
 * A wash: where the slot opens into a small sandy room open to the sky, boulders left where the flood
 * dropped them, and down one wall a chute of rock worn smooth by water, ending in a pool of old rain
 * that has not yet dried.
 */
const wash: Archetype = {
    zone: 'canyon',
    label: 'Wash',
    weight: 1.6,
    build: (context) => {
        const { random, size, placement } = context;
        const half = 0.65;
        const radius = random.range(3.5, 4.3);
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        context.flatten(rectAround(hub, radius + 0.6));
        const trails = layTrails(context, hub, half);
        const angle = clearestAngle(context, hub, trails);
        const poolCenter = polar(hub, angle, radius - 1.6);
        addRockPool(
            context,
            ragged(context, poolCenter, [random.range(1.35, 1.6), random.range(1.05, 1.3)], { turn: angle }),
            { depth: 0.4, rim: strataOf(context).at(-1) ?? 'canyonRockPale', water: 'canyonWater', bed: 'canyonSand' },
        );
        const feet = cutSlot(context, [...trailKeepouts(trails, half + 0.45), discKeepout(hub, radius)], {
            minimum: 15,
        });
        wornChute(context, hub, radius, angle);
        placement.reserve(rectAround(hub, 1.7));
        for (let boulder = random.integer(2, 4); boulder > 0; boulder--) {
            const [reach, around] = [random.range(radius * 0.55, radius - 0.9), random.range(0, Math.PI * 2)];
            const [at, girth] = [polar(hub, around, reach), random.range(0.35, 0.9)];
            if (placement.claim(rectAround(at, girth + 0.4)))
                addBoulder(context, at, girth, random.pick(strataOf(context)));
        }
        driftSand(context, trails, half + 0.45, random.integer(1, 3));
        sunInto(context, feet, [...courtPoints(hub, radius), ...pointsOf(trails)], 3);
    },
};

/**
 * A natural arch: far over the slot, a bridge of rock from wall to wall, left when the water that cut
 * the canyon wore through a fin of sandstone instead of round it. Sun comes in under it.
 */
const arch: Archetype = {
    zone: 'canyon',
    label: 'Natural arch',
    weight: 1.4,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(0.6, 0.95);
        const reach = half + 0.45;
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const trails = layTrails(context, hub, half);
        const height = random.range(9.5, 14);
        const rise = random.range(1.6, 3);
        const feet = cutSlot(context, [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)], {
            minimum: height + rise + 4,
            gaps: gapsAlong(context, trails),
        });
        const trail = longest(trails);
        const middle = trail && Math.floor(trail.points.length / 2);
        if (
            trail &&
            middle !== undefined &&
            middle > 6 &&
            farFromOthers(trail.points[middle], trail, trails, hub) > 5
        ) {
            const point = trail.points[middle];
            const [ux, uz] = unitBetween(trail.points[middle - 5], trail.points[middle + 5]);
            const span = reach + 1.5;
            addRockArch(
                context,
                [point[0] - uz * span, point[1] + ux * span],
                [point[0] + uz * span, point[1] - ux * span],
                { height, rise, thick: random.range(0.85, 1.15), depth: random.range(3, 4.5) },
                random.pick(strataOf(context)),
            );
        }
        driftSand(context, trails, reach, random.integer(2, 5));
        if (random.chance(0.35)) leanBranch(context, trails, reach);
        sunInto(context, feet, pointsOf(trails), 3);
    },
};

/** A court of sand `radius` across round a hub up to `stray` off the middle, with the trails that reach it kept clear of rock. */
export const openCourt = (context: ChunkContext, radius: number, stray = 1.5): { hub: Vec2; trails: Trail[] } => {
    const { random, size } = context;
    const hub: Vec2 = [size / 2 + random.range(-stray, stray), size / 2 + random.range(-stray, stray)];
    context.flatten(rectAround(hub, radius + 0.6));
    return { hub, trails: layTrails(context, hub, 0.65) };
};

/**
 * A ladder slot: a crack with ladders of old wood and rope left leaning on its walls, some to ledges that
 * are no longer there, pitons rusted into the rock beside them, a rope hanging from the highest.
 */
const ladderSlot: Archetype = {
    zone: 'canyon',
    label: 'Ladder slot',
    weight: 1.8,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(0.55, 0.95);
        const reach = half + 0.45;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, half);
        const feet = cutSlot(context, [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)], {
            gaps: gapsAlong(context, trails),
        });
        const dreamy = random.chance(0.25);
        const stands = spotsApart();
        for (let ladder = random.integer(2, 4); ladder > 0 && trails.length; ladder--) {
            const trail = random.pick(trails);
            if (trail.points.length < 10) continue;

            const index = random.integer(4, trail.points.length - 5);
            const [ux, uz] = unitBetween(trail.points[index - 1], trail.points[index + 1]);
            const side = random.chance(0.5) ? 1 : -1;
            const [nx, nz] = [-uz * side, ux * side];
            const [x, z] = trail.points[index];
            const foot: Vec2 = [x + nx * (reach - 0.4), z + nz * (reach - 0.4)];
            if (foot[0] < 1.2 || foot[1] < 1.2 || foot[0] > size - 1.2 || foot[1] > size - 1.2) continue;
            if (!stands(rectAround(foot, 0.4))) continue;

            const height = random.range(3, 7.5);
            addLadder(
                context,
                {
                    position: foot,
                    turns: 0,
                    pose: { yaw: Math.atan2(-nx, -nz) },
                    decay: dreamy ? randomPropDecay(random, 18) : undefined,
                },
                height,
                random.chance(0.35) ? 'rope' : 'wood',
            );
            addPitons(
                context,
                [x + nx * (reach + 0.1), 1.4, z + nz * (reach + 0.1)],
                [-nx, 0, -nz],
                random.integer(3, 6),
            );
        }
        driftSand(context, trails, reach, random.integer(2, 4));
        if (random.chance(0.4)) leanBranch(context, trails, reach);
        sunInto(context, feet, pointsOf(trails), 3);
    },
};

/**
 * A hanging garden: a small court where water seeps out of the foot of the rock into a pool, and on the
 * wet walls over it moss, ferns and trailing roots have taken hold, the only green in the canyon.
 */
const hangingGarden: Archetype = {
    zone: 'canyon',
    label: 'Hanging garden',
    weight: 1.2,
    build: (context) => {
        const { random, placement } = context;
        const radius = random.range(3.3, 4.1);
        const { hub, trails } = openCourt(context, radius);
        const angle = clearestAngle(context, hub, trails);
        const poolCenter = polar(hub, angle, radius - 1.5);
        addRockPool(
            context,
            ragged(context, poolCenter, [random.range(1.2, 1.5), random.range(0.9, 1.2)], { turn: angle }),
            { depth: 0.35, rim: strataOf(context).at(-1) ?? 'canyonRockPale', water: 'canyonWater', bed: 'canyonSand' },
        );
        const feet = cutSlot(context, [...trailKeepouts(trails, 1.1), discKeepout(hub, radius)], {
            minimum: 15,
        });
        placement.reserve(rectAround(hub, 1.7));
        for (const { point, normal } of pickWallSpots(context, feet, random.integer(6, 10), 0.8))
            addSeepGarden(
                context,
                [point[0] + normal[0] * 0.05, random.range(0.6, 3.2), point[1] + normal[1] * 0.05],
                [normal[0], 0, normal[1]],
                random.range(0.8, 1.6),
            );
        for (let fern = random.integer(8, 14); fern > 0; fern--) {
            const at = polar(hub, random.range(0, Math.PI * 2), random.range(1.6, radius - 0.6));
            if (placement.isFree(rectAround(at, 0.3)))
                addFern(context, { position: at, turns: 0, pose: askew(random, Math.PI, 0.1) }, random.range(0.5, 1.1));
        }
        sunInto(context, feet, [...courtPoints(hub, radius), ...pointsOf(trails)], 3);
    },
};

/** Scrawls of the opening of a wall's pictographs: how many panels, and how high up a slab's foot is set. */
const panelHeights: Vec2 = [1.0, 1.9];

/**
 * A pictograph wall: a slot whose straight walls are painted with ochre and chalk marks, dots in rows,
 * hands, wavering lines, rings, put there by no one anyone knows of; a cairn stands where the marks begin.
 */
const pictographWall: Archetype = {
    zone: 'canyon',
    label: 'Pictograph wall',
    weight: 1.2,
    build: (context) => {
        const { random, size, placement } = context;
        const half = random.range(0.6, 0.95);
        const reach = half + 0.45;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, half);
        const feet = cutSlot(context, [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)], {
            undercut: 0,
            gaps: gapsAlong(context, trails),
        });
        const taken: Vec2[] = [];
        for (const { point, normal } of pickWallSpots(context, feet, random.integer(10, 16), 1.2)) {
            if (taken.some(([x, z]) => Math.hypot(x - point[0], z - point[1]) < 1.8)) continue;

            taken.push(point);
            addPictographPanel(
                context,
                [point[0] + normal[0] * 0.03, random.range(...panelHeights), point[1] + normal[1] * 0.03],
                [normal[0], 0, normal[1]],
                [random.range(1.1, 2.1), random.range(0.7, 1.3)],
            );
        }
        const trail = longest(trails);
        if (trail && trail.points.length > 14 && random.chance(0.7)) {
            const point = trail.points[random.integer(6, trail.points.length - 7)];
            const [ux, uz] = unitBetween(trail.points[0], trail.points[trail.points.length - 1]);
            const at: Vec2 = [point[0] - uz * (half + 0.15), point[1] + ux * (half + 0.15)];
            if (placement.claim(rectAround(at, 0.4), { ignoreWays: true }))
                addCairn(
                    context,
                    { position: at, turns: 0, pose: askew(random, Math.PI) },
                    random.range(0.6, 1.1),
                    strataOf(context)[0],
                );
        }
        for (let skull = random.integer(0, 2); skull > 0 && trail; skull--) {
            const point = random.pick(trail.points);
            if (placement.isFree(rectAround(point, 0.3)))
                addAnimalSkull(context, { position: point, turns: randomTurns(random), pose: askew(random, 0.6) });
        }
        driftSand(context, trails, reach, random.integer(2, 4));
        sunInto(context, feet, pointsOf(trails), 3);
    },
};

/** How far a block built into the cliff reaches across its front and back into the rock, in metres. */
type BlockSize = { width: number; depth: number };

/** Where a block built into the cliff faces its court: from `front` along `frame`, its middle at `across`. */
export type CourtFront = { frame: AxisFrame; front: number; across: number };

/**
 * Where a block `width` across and `depth` deep, built into the cliff, fits between `trails`: against whichever side and however far along it the ways keep
 * furthest off, as near the middle of that side as leaves them a body's width.
 */
const blockPlace = (context: ChunkContext, trails: readonly Trail[], { width, depth }: BlockSize): CourtFront => {
    const { size } = context;
    const points = pointsOf(trails);
    const half = width / 2;
    const places = sides.flatMap((side) => {
        const frame = axisFrameTowards(side);
        return [10.8, 11.5, 12.2].flatMap((front) =>
            Array.from({ length: 23 }, (_, step) => {
                const across = 3.6 + step * 0.4;
                const { x0, z0, x1, z1 } = frame.rect([front, front + depth], [across - half, across + half]);
                const clear = Math.min(
                    1.3,
                    ...points.map(([x, z]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))),
                );
                return { frame, front, across, clear, off: Math.abs(across - size / 2) };
            }),
        );
    });
    return places.sort((a, b) => b.clear - a.clear || a.off - b.off)[0];
};

/**
 * A court of sand with a block of the cliff kept free for something built into it, facing the court from `front`, and whatever
 * else `clear` keeps the rock off before it.
 */
export const frontCourt = (
    context: ChunkContext,
    block: BlockSize,
    clear: (place: CourtFront) => readonly Keepout[] = () => [],
) => {
    const { random, size, placement } = context;
    const radius = random.range(3, 3.4);
    const hub: Vec2 = [size / 2, size / 2];
    const trails = layTrails(context, hub, 0.75);
    const { frame, front, across } = blockPlace(context, trails, block);
    const half = block.width / 2;
    const taken = frame.rect([front, front + block.depth], [across - half, across + half]);
    const forecourt = frame.rect([front - 1.5, front], [across - half + 0.4, across + half - 0.4]);
    context.flatten(expandRect(taken, 0.8));
    context.flatten(expandRect(forecourt, 0.5));
    context.flatten(rectAround(hub, radius));
    placement.reserve(expandRect(taken, 0.1));
    placement.reserve(forecourt);
    const feet = cutSlot(
        context,
        [
            ...trailKeepouts(trails, 1.2),
            discKeepout(hub, radius, true),
            rectKeepout(forecourt, 0.1),
            rectKeepout(taken, -0.05),
            ...clear({ frame, front, across }),
        ],
        { minimum: 13 },
    );
    return { hub, radius, trails, frame, front, across, feet };
};

/**
 * A tomb front cut in the cliff over a court of sand, columns below and a broken pediment above, its door
 * open on a bare chamber. Whoever carved it carved the canyon's own stone and left the rest of the wall wild.
 */
const tombFront: Archetype = {
    zone: 'canyon',
    label: 'Rock-cut tomb',
    weight: 1.3,
    build: (context) => {
        const { hub, radius, trails, frame, front, across, feet } = frontCourt(context, tombSize);
        addRockCutTomb(
            context,
            { position: frame.point(front, across), turns: frame.facingAlong(-1), elevation: 0 },
            { stone: strataOf(context)[0], floor: context.info.zone.materials.floor },
        );
        sunInto(context, feet, [...courtPoints(hub, radius), ...pointsOf(trails)], 3);
        beastAmong(context, 0.2);
    },
};

/**
 * A dry fall: a chute worn pale down the cliff in two or three runs where a river once poured over the lip,
 * the court below it bare but for a jam of driftwood where the last pool dried.
 */
const dryFall: Archetype = {
    zone: 'canyon',
    label: 'Dry fall',
    weight: 1,
    build: (context) => {
        const { random, placement } = context;
        const radius = random.range(3.9, 4.8);
        const { hub, trails } = openCourt(context, radius);
        const angle = clearestAngle(context, hub, trails);
        const second = clearestAngle(context, hub, trails, [angle]);
        const jam = polar(hub, second, radius - 1.5);
        if (placement.claim(rectAround(jam, 0.9)))
            addDriftwoodJam(context, { position: jam, turns: randomTurns(random) });
        const feet = cutSlot(context, [...trailKeepouts(trails, 1.1), discKeepout(hub, radius)], {
            minimum: 17,
        });
        wornChute(context, hub, radius, angle, 1.2);
        wornChute(context, hub, radius, second, 0.6);
        placement.reserve(rectAround(hub, 1.7));
        const basin = polar(hub, angle, radius - 1.4);
        context.mesh.disc(strataOf(context).at(-1) ?? 'canyonRockPale', basin, [1.6, 1.3], 0.025);
        placement.reserve(rectAround(basin, 1.4));
        driftSand(context, trails, 1.1, random.integer(1, 3));
        sunInto(context, feet, [...courtPoints(hub, radius), ...pointsOf(trails)], 3);
        beastAmong(context, 0.25);
    },
};

/**
 * A gorge crossed by a rope bridge: a drop the whole width of the room, its bottom out of sight, slats
 * tied between two ropes and a post at each end, the rock leaning out over the void.
 */
const ropeGorge: Archetype = {
    zone: 'canyon',
    label: 'Rope bridge',
    weight: 1.2,
    build: (context) => {
        const { random, size } = context;
        const width = random.range(3, 4);
        const { frame, across, short } = crackPlace(context, width);
        const bridgeAt = random.range(5, size - 5);
        const hub = frame.point(bridgeAt, across + width / 2);
        const trails = layTrails(context, hub, 0.8);
        const strata = strataOf(context);
        const outline = crackOutline(context, frame.point, across, width, crackInset(short));
        addFissure(context, outline, {
            depth: random.range(9, 13),
            wall: strata[0],
            bed: 'canyonSand',
            water: 'canyonWater',
        });
        const [from, to] = [frame.point(bridgeAt, across - 1.2), frame.point(bridgeAt, across + width + 1.2)];
        addPlankBridge(context, from, to, 1.2, 'rope');
        const ways = waysToBridge(context, frame, { across, width, bridgeAt }, trails);
        const feet = cutSlot(context, [
            ...trailKeepouts(trails, 1.25),
            ...chasmLips(frame, size, across, width, short),
            discKeepout(from, 1.7),
            discKeepout(to, 1.7),
            ...ways.map((way) => rectKeepout(way, 0.1)),
            rectKeepout(boundsOf(outline), 0.3, true),
        ]);
        sunInto(context, feet, pointsOf(trails), 3);
    },
};

/**
 * A garden of hoodoos: a court of sand where the soft rock has been eaten away from under its caps, tall
 * spires pinched at the waist, in the dream some of them melted, stretched or balanced on nothing.
 */
const hoodooGarden: Archetype = {
    zone: 'canyon',
    label: 'Hoodoo garden',
    weight: 1.4,
    build: (context) => {
        const { random, placement } = context;
        const radius = random.range(5.2, 6.2);
        const { hub, trails } = openCourt(context, radius);
        const strata = strataOf(context);
        const feet = cutSlot(context, [...trailKeepouts(trails, 1.1), discKeepout(hub, radius)], {
            minimum: 15,
        });
        placement.reserve(rectAround(hub, 1.5));
        const dreamy = random.chance(0.3);
        for (let attempt = 0, placed = 0, wanted = random.integer(5, 9); attempt < 40 && placed < wanted; attempt++) {
            const girth = random.range(0.35, 0.75);
            const at = polar(hub, random.range(0, Math.PI * 2), random.range(1.5, radius - 1));
            if (!placement.claim(rectAround(at, girth * 1.5 + 0.5))) continue;

            const pose: PropPlacement = {
                position: at,
                turns: 0,
                pose: askew(random, Math.PI, 0.03),
                decay: dreamy && random.chance(0.5) ? randomPropDecay(random, 18) : undefined,
            };
            if (dreamy && random.chance(0.3)) addBalancedRock(context, pose, random.range(2, 3.4), random.pick(strata));
            else addHoodoo(context, pose, random.range(2.2, 5.5), girth, random.pick(strata));
            placed++;
        }
        for (let drift = random.integer(2, 4); drift > 0; drift--) {
            const at = polar(hub, random.range(0, Math.PI * 2), radius - 0.8);
            addSandDrift(context, at, random.range(0.9, 1.7), random.range(0, Math.PI));
        }
        if (random.chance(0.5)) {
            const at = polar(hub, random.range(0, Math.PI * 2), random.range(2, radius - 1));
            if (placement.isFree(rectAround(at, 0.4)))
                addAnimalSkull(context, { position: at, turns: randomTurns(random), pose: askew(random, 0.6) });
        }
        sunInto(context, feet, [...courtPoints(hub, radius), ...pointsOf(trails)], 3);
        beastAmong(context, 0.45);
    },
};

export const canyonArchetypes = {
    slot,
    wash,
    arch,
    ladderSlot,
    hangingGarden,
    pictographWall,
    tombFront,
    dryFall,
    ropeGorge,
    hoodooGarden,
} satisfies Record<string, Archetype>;
