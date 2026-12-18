import type { ChunkContext } from '../../construction/ChunkContext';
import { addSunShaft } from '../../construction/elements/lightVolumes';
import { arcPath, polar } from '../../construction/elements/organic';
import {
    addRockPool,
    discKeepout,
    fillWithRock,
    type Keepout,
    type RockTier,
    ragged,
    trailKeepouts,
} from '../../construction/elements/rock';
import { addBoulder, addDeadBranch, addRockArch, addRockBlob, addSandDrift } from '../../construction/props/rockProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { layTrails, type Trail } from './recipes';

/** The finishes of a canyon wall's tiers: dark sandstone and pale, one above the other. */
const strata = ['canyonRock', 'canyonRockPale'] as const;

/** The unit from `from` to `to`, or along the x axis where they coincide. */
const unitBetween = (from: Vec2, to: Vec2): Vec2 => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return length < 1e-6 ? [1, 0] : [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
};

/**
 * The tiers of one mass of canyon wall: a straight foot 5.5 to 8.5 m high that stops the player, then
 * stages that overhang the slot and stand back from it in turn, up to the top of the cliff.
 */
const wallTiers = (context: ChunkContext, minimum: number): RockTier[] => {
    const { random } = context;
    const goal = random.range(Math.max(minimum, 16), 28);
    const tiers: RockTier[] = [{ top: random.range(5.5, 8.5) }];
    let overhangs = random.chance(0.65);
    while (tiers[tiers.length - 1].top < goal - 1) {
        const top = Math.min(goal, tiers[tiers.length - 1].top + random.range(3.5, 7));
        const shift: Vec2 = [random.range(-0.35, 0.35), random.range(-0.35, 0.35)];
        tiers.push(
            overhangs
                ? { top, give: random.range(0.3, 0.65), scale: random.range(1, 1.08), shift, sheer: random.chance(0.3) }
                : {
                      top,
                      give: random.range(1.05, 1.5),
                      scale: random.range(0.8, 0.95),
                      shift,
                      back: random.range(0.2, 0.7),
                      sheer: random.chance(0.2),
                  },
        );
        overhangs = !overhangs || random.chance(0.3);
    }
    return tiers;
};

/** Cliff over the whole chunk but for what the keepouts leave clear: the slot's walls, `minimum` high at least. */
const cutSlot = (context: ChunkContext, keepouts: readonly Keepout[], minimum = 16): void => {
    fillWithRock(context, {
        keepouts,
        cell: 2.1,
        plan: () => wallTiers(context, minimum),
        materials: strata,
        undercut: 0.5,
        sides: 20,
    });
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
            'canyonRock',
            0.14,
        );
        return;
    }
};

/** Bars of sun slanting down through the seam of sky onto the trails, one of them at most each. */
const sunBars = (context: ChunkContext, trails: readonly Trail[], count: number): void => {
    const { random } = context;
    const [sx, sy, sz] = worldConfig.sunDirection;
    for (let bar = 0; bar < count && trails.length; bar++) {
        const trail = random.pick(trails);
        const landing = trail.points[random.integer(Math.min(8, trail.points.length - 1), trail.points.length - 1)];
        const top = [14, 11, 8].find((height) => {
            const x = landing[0] + (sx / sy) * height;
            const z = landing[1] + (sz / sy) * height;
            return x > 1 && x < context.size - 1 && z > 1 && z < context.size - 1;
        });
        if (top === undefined) continue;

        const center: Vec2 = [landing[0] + (sx / sy) * top, landing[1] + (sz / sy) * top];
        addSunShaft(context, rectAround(center, random.range(0.45, 0.7), random.range(0.7, 1.2)), top);
    }
};

/**
 * A slot canyon: a crack in the sandstone no wider than a corridor and fifty times as deep, the sand
 * underfoot winding between walls that lean together overhead until the sky is a seam of light. A
 * boulder is wedged high between the walls, sand has drifted against their feet, a branch bleached white
 * leans where some flood left it, and here and there a bar of sun reaches the floor.
 */
const slot: Archetype = {
    zone: 'canyon',
    label: 'Slot canyon',
    weight: 4,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(0.45, 0.95);
        const reach = half + 0.45;
        const hub: Vec2 = [size / 2 + random.range(-2.5, 2.5), size / 2 + random.range(-2.5, 2.5)];
        const trails = layTrails(context, hub, half);
        cutSlot(context, [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)]);
        if (random.chance(0.65)) wedgeChockstone(context, trails, hub, reach);
        driftSand(context, trails, reach, random.integer(3, 6));
        if (random.chance(0.5)) leanBranch(context, trails, reach);
        sunBars(context, trails, random.integer(1, 2));
    },
};

/** The angle round `hub`, of sixteen, furthest from every trail leaving it. */
const clearestAngle = (context: ChunkContext, hub: Vec2, trails: readonly Trail[]): number => {
    const headings = trails.map((trail) => {
        const point = trail.points[Math.max(0, trail.points.length - 9)];
        return Math.atan2(point[1] - hub[1], point[0] - hub[0]);
    });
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
const wornChute = (context: ChunkContext, hub: Vec2, radius: number, angle: number): void => {
    const bands: { to: number; width: number; lip: number }[] = [
        { to: 2.6, width: 1.7, lip: 0.4 },
        { to: 5.4, width: 1.35, lip: 0.3 },
        { to: 8.4, width: 1.1, lip: 0.2 },
        { to: 11.6, width: 0.9, lip: 0.12 },
        { to: 15, width: 0.75, lip: 0.05 },
    ];
    let bottom = -0.5;
    for (const { to, width, lip } of bands) {
        const swing = width / radius;
        const outline: Vec2[] = [
            ...arcPath(hub, radius - lip, angle - swing, angle + swing, 5),
            ...arcPath(hub, radius + 1.5, angle + swing, angle - swing, 3),
        ];
        context.mesh.prism('canyonRockPale', outline, [bottom, to], { smooth: true, hidden: ['bottom'] });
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
            { depth: 0.4, rim: 'canyonRockPale', water: 'canyonWater', bed: 'canyonSand' },
        );
        cutSlot(context, [...trailKeepouts(trails, half + 0.45), discKeepout(hub, radius)], 15);
        wornChute(context, hub, radius, angle);
        placement.reserve(rectAround(hub, 1.7));
        for (let boulder = random.integer(4, 9); boulder > 0; boulder--) {
            const [reach, around] = [random.range(radius * 0.55, radius - 0.9), random.range(0, Math.PI * 2)];
            const [at, girth] = [polar(hub, around, reach), random.range(0.35, 0.9)];
            if (placement.claim(rectAround(at, girth + 0.4))) addBoulder(context, at, girth, random.pick(strata));
        }
        driftSand(context, trails, half + 0.45, random.integer(1, 3));
        const [sx, sy, sz] = worldConfig.sunDirection;
        const top = [12, 10, 8].find((height) => {
            const [x, z] = [poolCenter[0] + (sx / sy) * height, poolCenter[1] + (sz / sy) * height];
            return x > 1 && x < context.size - 1 && z > 1 && z < context.size - 1;
        });
        if (top !== undefined)
            addSunShaft(
                context,
                rectAround([poolCenter[0] + (sx / sy) * top, poolCenter[1] + (sz / sy) * top], 1.1),
                top,
            );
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
        cutSlot(context, [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)], height + rise + 4);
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
                random.pick(strata),
            );
        }
        driftSand(context, trails, reach, random.integer(2, 5));
        if (random.chance(0.35)) leanBranch(context, trails, reach);
        sunBars(context, trails, random.integer(1, 2));
    },
};

export const canyonArchetypes = { slot, wash, arch } satisfies Record<string, Archetype>;
