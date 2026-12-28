import type { ChunkContext } from '../../construction/ChunkContext';
import { openSpanOf } from '../../construction/edgeFrame';
import { addCliffVillage, villageSize } from '../../construction/elements/cliffVillage';
import {
    addRockMass,
    addRockPool,
    discKeepout,
    type RockFoot,
    type RockTier,
    trailKeepouts,
} from '../../construction/elements/rock';
import { addBoulder } from '../../construction/props/rockProps';
import { rectAround } from '../../shared/rect';
import type { Vec2 } from '../../types/geometry';
import type { Side } from '../../types/world';
import { strataOf } from '../canyonBeds';
import type { Archetype } from './archetype';
import { courtPoints, cutSlot, frontCourt, openCourt, sunInto } from './canyon';
import { layTrails, pointsOf, type Trail } from './recipes';

/**
 * The places where the canyon is something other than a crack: a river that fills it from wall to wall, a tower of rock the way
 * parts round, and a village under an overhang.
 */

/**
 * How far the river keeps off the chunk's edges, in metres: `least` where the way on is `level` to within so much, and from
 * `sloping` on where it is not, further for each metre it climbs or falls.
 */
const riverBank = { least: 0.6, level: 0.3, sloping: 3.4, perMeter: 0.6, most: 6.5 } as const;

/** How far the river keeps off its `side`: enough for the sand to slope to the way on, where that lies higher or lower. */
const bankAt = (context: ChunkContext, side: Side): number => {
    const span = openSpanOf(context.info.edges[side].shape);
    if (!span) return riverBank.least;

    const steps = [span[0], (span[0] + span[1]) / 2, span[1]].map((along) =>
        Math.abs(context.groundHeight(edgePoint(side, along, context.size))),
    );
    const step = Math.max(...steps);
    const { least, level, sloping, perMeter, most } = riverBank;
    return step < level ? least : Math.min(sloping + step * perMeter, most);
};

/** A point on the chunk's own edge at `side`, `along` metres from its lower end. */
const edgePoint = (side: Side, along: number, size: number): Vec2 =>
    ({ n: [along, 0], s: [along, size], w: [0, along], e: [size, along] })[side] as Vec2;

/** The river's edge: a square of water a stride short of the chunk's edges where the way on is level, its banks wavering. */
const riverOutline = (context: ChunkContext): Vec2[] => {
    const { random, size } = context;
    const steps = 14;
    const [n, e, s, w] = (['n', 'e', 's', 'w'] as const).map((side) => bankAt(context, side));
    const run = (from: number, to: number) =>
        Array.from({ length: steps }, (_, step) => from + ((to - from) * step) / steps);
    const waver = () => random.range(0, 0.35);
    return [
        ...run(w, size - e).map((along): Vec2 => [along, n + waver()]),
        ...run(n, size - s).map((along): Vec2 => [size - e - waver(), along]),
        ...run(size - e, w).map((along): Vec2 => [along, size - s - waver()]),
        ...run(size - s, n).map((along): Vec2 => [w + waver(), along]),
    ];
};

/**
 * The narrows: the river has the whole floor of the canyon, shin deep from wall to wall, and the only way on is to wade it
 * between cliffs that go straight down into the water.
 */
const narrows: Archetype = {
    zone: 'canyon',
    label: 'The narrows',
    weight: 2.4,
    takesStairs: false,
    build: (context) => {
        const { random, size } = context;
        const half = random.range(1.5, 2.1);
        const hub: Vec2 = [size / 2 + random.range(-1.5, 1.5), size / 2 + random.range(-1.5, 1.5)];
        const trails = layTrails(context, hub, half, 0.4, true);
        addRockPool(context, riverOutline(context), {
            depth: 0.34,
            rim: 'canyonSand',
            water: 'canyonWater',
            bed: 'canyonSand',
        });
        const feet = cutSlot(context, [...trailKeepouts(trails, half + 0.4), discKeepout(hub, half + 1.2)], {
            minimum: 20,
        });
        sunInto(context, feet, pointsOf(trails), 3);
    },
};

/** The tower's shape from the sand up: how high each stage ends, and how wide it is for its foot. */
const towerStages: readonly Vec2[] = [
    [3.2, 1],
    [6.8, 0.84],
    [11.2, 0.62],
    [14.2, 0.5],
    [16.4, 0.86],
    [19.6, 1.16],
    [21.8, 0.9],
];

/** The tower itself, on `hub`: worn to a neck two thirds of the way up, with a head on it wider than its foot. */
const addTower = (context: ChunkContext, hub: Vec2): RockFoot => {
    const { random } = context;
    const strata = strataOf(context);
    const lean: Vec2 = [random.range(-0.5, 0.5), random.range(-0.5, 0.5)];
    const tiers = towerStages.map(([top, scale], index): RockTier => {
        const along = index / (towerStages.length - 1);
        return {
            top,
            scale,
            shift: [lean[0] * along, lean[1] * along],
            back: 0,
            sheer: true,
            material: strata[(index < 5 ? 0 : 1) % strata.length],
        };
    });
    return addRockMass(context, {
        center: hub,
        radius: 2.4,
        base: context.groundHeight(hub) - 1.5,
        tiers,
        keepouts: [],
        materials: strata,
        roughness: 0.12,
        undercut: 0.4,
        sides: 20,
    });
};

/**
 * A lone tower: the canyon opens into a round of sand with one stone standing in the middle of it, as high as the walls and worn
 * almost through at the neck. The way goes round it on either side.
 */
const loneTower: Archetype = {
    zone: 'canyon',
    label: 'Lone tower',
    weight: 1.8,
    takesStairs: false,
    build: (context) => {
        const radius = context.random.range(5.6, 6.2);
        const { hub, trails } = openCourt(context, radius, 0.4);
        const outside = (trail: Trail): Vec2[] =>
            trail.points.filter(([x, z]) => Math.hypot(x - hub[0], z - hub[1]) > radius - 1);
        const ways = trails.map((trail) => ({ points: outside(trail) }));
        const walls = cutSlot(context, [...trailKeepouts(ways, 1.2), discKeepout(hub, radius)], { minimum: 20 });
        const feet = [...walls, addTower(context, hub)];
        const ring = courtPoints(hub, radius).filter(([x, z]) => Math.hypot(x - hub[0], z - hub[1]) > 3);
        sunInto(context, feet, [...ring, ...ways.flatMap(({ points }) => points)], 3);
    },
};

/**
 * A cliff village: a court of sand before a hollow in the rock, and in the hollow small mud houses stacked on one another's roofs
 * under the weight of the overhang, their ladders still up. Nobody is in, but one window is lit.
 */
const cliffVillage: Archetype = {
    zone: 'canyon',
    label: 'Cliff village',
    weight: 1.4,
    takesStairs: false,
    build: (context) => {
        const { random, placement } = context;
        const { hub, radius, trails, frame, front, across, feet } = frontCourt(context, villageSize);
        addCliffVillage(
            context,
            { position: frame.point(front, across), turns: frame.facingAlong(-1), elevation: 0 },
            { wall: 'adobe', floor: context.info.zone.materials.floor },
        );
        addRockMass(context, {
            center: frame.point(front + villageSize.depth / 2, across),
            radius: 4.8,
            base: villageSize.height + 1.1,
            tiers: [{ top: 11.2 }, { top: 15.4, scale: 1.06 }, { top: 20.4, scale: 0.92 }, { top: 24.2, scale: 0.8 }],
            keepouts: [],
            materials: strataOf(context),
            showBottom: true,
            solid: false,
            reserve: false,
            sides: 20,
        });
        const stone = hub.map((value) => value + random.range(-1.6, 1.6)) as Vec2;
        if (placement.claim(rectAround(stone, 0.7))) addBoulder(context, stone, 0.5, strataOf(context)[0]);
        sunInto(context, feet, [...courtPoints(hub, radius), ...pointsOf(trails)], 3);
    },
};

export const canyonWayArchetypes = { narrows, loneTower, cliffVillage } satisfies Record<string, Archetype>;
