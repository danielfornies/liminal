import type { ChunkContext } from '../../construction/ChunkContext';
import { addSunShaft } from '../../construction/elements/lightVolumes';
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
    addTumbleweed,
} from '../../construction/props/rockProps';
import { addCairn } from '../../construction/props/sculptureProps';
import { randomPropDecay } from '../../construction/sculpt/propDecay';
import type { MaterialKey } from '../../materials/materialCatalog';
import { boundsOf } from '../../shared/geometry';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import { worldConfig } from '../worldConfig';
import type { Archetype } from './archetype';
import { beastAmong, chasmLips, crackOutline, crackPlace } from './cave';
import { askew, axisFrame, layTrails, preferredAxis, randomTurns, type Trail } from './recipes';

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
const strataOf = (context: ChunkContext): MaterialKey[] => {
    const { wallLower, wallUpper } = context.info.zone.materials;
    const pair = [wallLower, companion[wallLower] ?? wallUpper];
    return pair.filter((material, index) => pair.indexOf(material) === index);
};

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
const cutSlot = (context: ChunkContext, keepouts: readonly Keepout[], minimum = 16, undercut = 0.5): RockFoot[] =>
    fillWithRock(context, {
        keepouts,
        cell: 2.1,
        plan: () => wallTiers(context, minimum),
        materials: strataOf(context),
        undercut: undercut || undefined,
        sides: 20,
    });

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
const clearestAngle = (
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
        cutSlot(context, [...trailKeepouts(trails, half + 0.45), discKeepout(hub, radius)], 15);
        wornChute(context, hub, radius, angle);
        placement.reserve(rectAround(hub, 1.7));
        for (let boulder = random.integer(4, 9); boulder > 0; boulder--) {
            const [reach, around] = [random.range(radius * 0.55, radius - 0.9), random.range(0, Math.PI * 2)];
            const [at, girth] = [polar(hub, around, reach), random.range(0.35, 0.9)];
            if (placement.claim(rectAround(at, girth + 0.4)))
                addBoulder(context, at, girth, random.pick(strataOf(context)));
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
                random.pick(strataOf(context)),
            );
        }
        driftSand(context, trails, reach, random.integer(2, 5));
        if (random.chance(0.35)) leanBranch(context, trails, reach);
        sunBars(context, trails, random.integer(1, 2));
    },
};

/** A court of sand `radius` across round a hub, with the trails that reach it kept clear of rock. */
const openCourt = (context: ChunkContext, radius: number): { hub: Vec2; trails: Trail[] } => {
    const { random, size } = context;
    const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
    context.flatten(rectAround(hub, radius + 0.6));
    return { hub, trails: layTrails(context, hub, 0.65) };
};

/** A bar of sun slanting down to land at `landing`, if the slant from some height still falls inside the chunk. */
const sunOn = (context: ChunkContext, landing: Vec2, radius: number): void => {
    const [sx, sy, sz] = worldConfig.sunDirection;
    const top = [12, 10, 8].find((height) => {
        const [x, z] = [landing[0] + (sx / sy) * height, landing[1] + (sz / sy) * height];
        return x > 1 && x < context.size - 1 && z > 1 && z < context.size - 1;
    });
    if (top !== undefined)
        addSunShaft(context, rectAround([landing[0] + (sx / sy) * top, landing[1] + (sz / sy) * top], radius), top);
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
        cutSlot(context, [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)]);
        const dreamy = random.chance(0.25);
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
            if (!context.placement.claim(rectAround(foot, 0.4))) continue;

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
        sunBars(context, trails, random.integer(1, 2));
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
        const feet = cutSlot(context, [...trailKeepouts(trails, 1.1), discKeepout(hub, radius)], 15);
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
        for (let boulder = random.integer(1, 3); boulder > 0; boulder--) {
            const at = polar(hub, random.range(0, Math.PI * 2), random.range(radius * 0.5, radius - 0.9));
            const girth = random.range(0.35, 0.7);
            if (placement.claim(rectAround(at, girth + 0.4)))
                addBoulder(context, at, girth, random.pick(strataOf(context)));
        }
        sunOn(context, poolCenter, 1.2);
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
        const feet = cutSlot(context, [...trailKeepouts(trails, reach), discKeepout(hub, reach, true)], 16, 0);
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
            if (placement.claim(rectAround(at, 0.4)))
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
        sunBars(context, trails, random.integer(1, 2));
    },
};

/**
 * A dry fall: a chute worn pale down the cliff in two or three runs where a river once poured over the lip,
 * the court below it bare, a jam of driftwood and a skull left where the last pool dried.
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
        cutSlot(context, [...trailKeepouts(trails, 1.1), discKeepout(hub, radius)], 17);
        wornChute(context, hub, radius, angle, 1.2);
        wornChute(context, hub, radius, second, 0.6);
        placement.reserve(rectAround(hub, 1.7));
        const basin = polar(hub, angle, radius - 1.4);
        context.mesh.disc(strataOf(context).at(-1) ?? 'canyonRockPale', basin, [1.6, 1.3], 0.025);
        placement.reserve(rectAround(basin, 1.4));
        for (const heap of [angle, second]) {
            const at = polar(hub, heap + random.range(-0.3, 0.3), radius - 0.9);
            if (placement.claim(rectAround(at, 0.9)))
                addDriftwoodJam(context, { position: at, turns: randomTurns(random) });
        }
        for (let thing = random.integer(2, 5); thing > 0; thing--) {
            const at = polar(hub, random.range(0, Math.PI * 2), random.range(2, radius - 0.8));
            if (!placement.isFree(rectAround(at, 0.5))) continue;

            const pose = askew(random, Math.PI, 0.05);
            if (random.chance(0.4)) addAnimalSkull(context, { position: at, turns: 0, pose });
            else if (random.chance(0.5))
                addTumbleweed(context, { position: at, turns: 0, pose }, random.range(0.25, 0.45));
            else addBoulder(context, at, random.range(0.3, 0.7), random.pick(strataOf(context)));
        }
        driftSand(context, trails, 1.1, random.integer(1, 3));
        sunOn(context, basin, 1.3);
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
        const place = crackPlace(context, width);
        const frame = place?.frame ?? axisFrame(preferredAxis(context));
        const across = place?.across ?? random.range(4, size - 4 - width);
        const bridgeAt = random.range(5, size - 5);
        const hub = frame.point(bridgeAt, across + width / 2);
        const trails = layTrails(context, hub, 0.8);
        const strata = strataOf(context);
        const outline = crackOutline(context, frame.point, across, width, place ? worldConfig.wallHalfThickness : 2.4);
        addFissure(context, outline, {
            depth: random.range(9, 13),
            wall: strata[0],
            bed: 'canyonSand',
            water: 'canyonWater',
        });
        const [from, to] = [frame.point(bridgeAt, across - 1.2), frame.point(bridgeAt, across + width + 1.2)];
        addPlankBridge(context, from, to, 1.2, 'rope');
        cutSlot(
            context,
            [
                ...trailKeepouts(trails, 1.25),
                ...chasmLips(frame, size, across, width, !place),
                discKeepout(from, 1.7),
                discKeepout(to, 1.7),
                rectKeepout(boundsOf(outline), 0.3, true),
            ],
            16,
        );
        sunBars(context, trails, random.integer(1, 2));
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
        cutSlot(context, [...trailKeepouts(trails, 1.1), discKeepout(hub, radius)], 15);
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
        sunOn(context, hub, 1.2);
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
    dryFall,
    ropeGorge,
    hoodooGarden,
} satisfies Record<string, Archetype>;
