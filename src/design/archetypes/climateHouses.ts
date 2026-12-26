import type { ChunkContext } from '../../construction/ChunkContext';
import { addLeafClump, addLimb, addLump, wanderingPath } from '../../construction/elements/nature';
import { polar } from '../../construction/elements/organic';
import { addPuddle } from '../../construction/elements/puddles';
import {
    addAgave,
    addBarrelCactus,
    addColumnCactus,
    addFernClump,
    addOrchidPot,
    addStalkedClump,
} from '../../construction/props/gardenProps';
import { rectAround } from '../../shared/rect';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { layGardenPaths, plantFerns, plantThickly } from './gardenKit';
import { alongHeading, axisFrame, preferredAxis } from './recipes';

/** Mossy rocks piled up either side of a path, so it runs between them as along the bed of a gully. */
const rockwork = (context: ChunkContext): void => {
    const { random } = context;
    plantThickly(context, [
        {
            attempts: 45,
            radius: 0.72,
            grow: ({ position: [x, z] }) => {
                const tall = random.range(0.5, 1.5);
                addLump(context, 'mossStone', [x, tall * 0.35, z], {
                    radii: [random.range(0.75, 1), tall * 0.7, random.range(0.75, 1)],
                    facets: 5,
                    sag: 0.4,
                });
                addLump(context, 'moss', [x, tall * 0.72, z], { radii: [0.62, tall * 0.36, 0.6], roughness: 0.3 });
                context.addCircleCollider([x, z], 0.72, { top: tall });
                addFernClump(context, { position: [x, z], turns: 0, elevation: tall * 0.98 }, random.range(0.5, 0.9));
            },
        },
    ]);
};

/**
 * The fern house: a path along the bottom of a gully of mossy rock, tree ferns closing over it and water coming down
 * somewhere among them. What light there is has come through leaves first.
 */
export const fernHouse: Archetype = {
    zone: 'winterGarden',
    label: 'Fern house',
    weight: 2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random } = context;
        context.finishIn({ floor: 'moss' });
        const hub: Vec2 = [size / 2 + random.range(-2, 2), size / 2 + random.range(-2, 2)];
        const trails = layGardenPaths(context, hub, { half: 0.65, clearing: 1.2, paving: 'cryptFlags' });
        for (const { points } of trails) {
            const point = points[random.integer(4, points.length - 1)];
            addPuddle(context, point, [random.range(0.3, 0.5), random.range(0.5, 0.9)], { height: 0.018 });
        }
        rockwork(context);
        plantFerns(context);
        context.addEmitter('spout', [hub[0] + 3, 1, hub[1] + 2]);
        context.addSight(hub, 2, 'tender');
    },
};

/**
 * The cactus house: raked gravel from wall to wall and nothing on it but one straight row of cacti, each a head taller than the
 * last, from one no higher than a hand to one that touches the roof, as if all of them were the same one.
 */
export const cactusHouse: Archetype = {
    zone: 'winterGarden',
    label: 'Cactus house',
    weight: 1.7,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random, ceilingHeight, placement } = context;
        context.finishIn({ floor: 'rakedGravel' });
        const frame = axisFrame(preferredAxis(context));
        const turned = random.chance(0.5);
        const [count, shortest, tallest] = [8, 0.35, ceilingHeight - 1.2];
        for (let cactus = 0; cactus < count; cactus++) {
            const share = cactus / (count - 1);
            const reach = 2.7 + 10.6 * share ** 1.12;
            const at = frame.point(turned ? 16 - reach : reach, 8);
            const height = shortest + (tallest - shortest) * share ** 1.35;
            placement.reserve(rectAround(at, 0.5));
            if (height < 0.6) addBarrelCactus(context, { position: at, turns: 0, decay: 'whole' }, height / 2);
            else
                addColumnCactus(
                    context,
                    { position: at, turns: 0, decay: 'whole' },
                    { height, arms: Math.max(0, Math.round(share * 6) - 2) },
                );
        }
        // An agave in two of the corners, where the rake does not go.
        for (const [along, across] of random.pick([
            [
                [2, 2.2],
                [14, 13.8],
            ],
            [
                [14, 2.2],
                [2, 13.8],
            ],
        ])) {
            const at = frame.point(along, across);
            if (placement.claim(rectAround(at, 0.8))) addAgave(context, { position: at, turns: 0 }, 1.1);
        }
        context.addSight(frame.point(8, 8), 4, 'wondrous');
    },
};

/** A slatted iron bench for pots, from `from` to `to` along the frame, its middle line at `across`. */
const pottingBench = (
    context: ChunkContext,
    frame: ReturnType<typeof axisFrame>,
    [from, to]: Vec2,
    across: number,
): void => {
    const { mesh } = context;
    const lift = ([x, z]: Vec2, y: number): Vec3 => [x, y, z];
    for (let slat = -3; slat <= 3; slat++) {
        const [a, b] = [frame.point(from, across + slat * 0.15), frame.point(to, across + slat * 0.15)];
        mesh.tube('clownWhite', lift(a, bench.height - 0.02), lift(b, bench.height - 0.02), 0.018, 4);
    }
    for (let leg = 0; leg <= 4; leg++) {
        const along = from + 0.15 + ((to - from - 0.3) * leg) / 4;
        for (const side of [-0.42, 0.42]) {
            const foot = frame.point(along, across + side);
            mesh.tube('gardenIron', lift(foot, 0), lift(foot, bench.height - 0.04), 0.025, 5);
        }
        const [a, b] = [frame.point(along, across - 0.45), frame.point(along, across + 0.45)];
        mesh.tube('gardenIron', lift(a, bench.height - 0.05), lift(b, bench.height - 0.05), 0.02, 4);
    }
    const rect = frame.rect([from, to], [across - 0.5, across + 0.5]);
    context.placement.reserve(rect);
    context.addBoxCollider(rect, { top: bench.height });
};

/** The orchid house's benches: how high, how long, and how far apart their pots stand. */
const bench = { height: 0.84, along: [2.6, 13.4], pots: 0.47 } as const;

/**
 * The orchid house: five long benches of the same orchid in the same pot with the same label, in rows as straight as a
 * ledger. One pot is empty, and every flower in the house is turned to look at it.
 */
export const orchidHouse: Archetype = {
    zone: 'winterGarden',
    label: 'Orchid house',
    weight: 1.8,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { random } = context;
        const frame = axisFrame(preferredAxis(context));
        const [first, last] = bench.along;
        const lines = [2.9, 5.45, 8, 10.55, 13.1];
        for (const across of lines) pottingBench(context, frame, [first, last], across);
        const perRow = Math.floor((last - first - 0.3) / bench.pots);
        const spots = lines.flatMap((across) =>
            [-0.22, 0.22].flatMap((row) =>
                Array.from({ length: perRow }, (_, pot) =>
                    frame.point(first + 0.15 + (pot + 0.5) * bench.pots, across + row),
                ),
            ),
        );
        const empty = perRow * 4 + random.integer(Math.floor(perRow * 0.3), Math.floor(perRow * 0.7));
        const [ex, ez] = spots[empty];
        spots.forEach((position, pot) => {
            const [dx, dz] = [ex - position[0], ez - position[1]];
            const pose = pot === empty ? undefined : { yaw: Math.atan2(dx, dz) };
            addOrchidPot(
                context,
                { position, turns: 0, elevation: bench.height, decay: 'whole', ...(pose ? { pose } : {}) },
                pot !== empty,
            );
        });
        context.addSight(spots[empty], 1.4, 'dreadful');
    },
};

/** Where a fig's trunk ends and its boughs begin, and how far its hanging roots come down round it. */
const fig = { fork: 6.2, trunk: 0.72, roots: [1.9, 4.6] } as const;

/** Roots running out over the floor from a trunk at `foot`, half sunk in it, thinning as they go. */
const floorRoots = (context: ChunkContext, foot: Vec2): void => {
    const { random } = context;
    const count = 9;
    for (let root = 0; root < count; root++) {
        const angle = (root / count) * Math.PI * 2 + random.range(-0.25, 0.25);
        const reach = random.range(3.4, 6.4);
        const points = Array.from({ length: 6 }, (_, step): Vec3 => {
            const share = step / 5;
            const [x, z] = polar(foot, angle + Math.sin(share * 4 + root) * 0.22, 0.4 + reach * share);
            return [Math.min(15.6, Math.max(0.4, x)), 0.16 - share * 0.17, Math.min(15.6, Math.max(0.4, z))];
        });
        addLimb(context, 'bark', points, { radii: [0.24, 0.05], gnarl: 0.12, sides: 6, rings: 10 });
    }
};

/** Roots let down out of the boughs, grown as thick as posts where they reached the floor. */
const hangingRoots = (context: ChunkContext, foot: Vec2): void => {
    const { random, placement } = context;
    for (let root = 0, tries = 0; root < 11 && tries < 50; tries++) {
        const at = polar(foot, random.range(0, Math.PI * 2), random.range(...fig.roots));
        if (!placement.claim(rectAround(at, 0.35))) continue;

        root++;
        const from = polar(foot, Math.atan2(at[1] - foot[1], at[0] - foot[0]), random.range(1, 2.4));
        const path = wanderingPath(
            context,
            [at[0], -0.05, at[1]],
            [from[0] + (at[0] - from[0]) * 0.6, fig.fork + random.range(0.6, 1.8), from[1] + (at[1] - from[1]) * 0.6],
            { steps: 4, wander: 0.05 },
        );
        addLimb(context, 'bark', path, { radii: [random.range(0.07, 0.15), 0.05], flare: 0.7, gnarl: 0.1, sides: 6 });
        context.addCircleCollider(at, 0.14);
    }
};

/** The fig itself: a trunk of trunks grown together, and boughs that go up to the roof and lie along it. */
const strangler = (context: ChunkContext, foot: Vec2): void => {
    const { random, ceilingHeight } = context;
    const [x, z] = foot;
    for (let stem = 0; stem < 6; stem++) {
        const angle = (stem / 6) * Math.PI * 2 + random.range(-0.2, 0.2);
        const twist = angle + random.range(0.7, 1.5);
        const points = [0, 0.3, 0.65, 1].map((share): Vec3 => {
            const [px, pz] = polar(foot, angle + (twist - angle) * share, fig.trunk * (1 - share * 0.55));
            return [px, fig.fork * share - 0.05, pz];
        });
        addLimb(context, 'bark', points, { radii: [0.42, 0.26], flare: 0.8, gnarl: 0.14, sides: 8, rings: 9 });
        const [bx, bz] = polar(foot, twist, 5.4);
        const tip: Vec3 = [Math.min(14.8, Math.max(1.2, bx)), ceilingHeight + 0.5, Math.min(14.8, Math.max(1.2, bz))];
        const bough = wanderingPath(context, points[3], tip, { steps: 4, wander: 0.09 });
        addLimb(context, 'bark', bough, { radii: [0.25, 0.08], gnarl: 0.1, sides: 7 });
        for (const share of [0.45, 0.7, 0.95]) {
            const at: Vec3 = [
                points[3][0] + (tip[0] - points[3][0]) * share + random.range(-0.5, 0.5),
                points[3][1] + (tip[1] - points[3][1]) * share + random.range(0.1, 0.6),
                points[3][2] + (tip[2] - points[3][2]) * share + random.range(-0.5, 0.5),
            ];
            const wide = random.range(1.1, 1.7);
            addLeafClump(context, 'foliageDark', at, { radii: [wide, wide * 0.6, wide] });
        }
    }
    context.addCircleCollider([x, z], fig.trunk + 0.35);
};

/**
 * The house the plants took: a fig grown from one pot has filled it, its boughs lying along the glass, its roots let down
 * all round like the bars of a second house, the paving heaved up under them and nothing else left of the garden.
 */
export const figHouse: Archetype = {
    zone: 'winterGarden',
    label: 'The fig that filled its house',
    weight: 1.6,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random } = context;
        const heading = alongHeading(axisFrame(preferredAxis(context)));
        const foot = polar([size / 2, size / 2], heading + random.range(-0.5, 0.5), random.range(-1, 1));
        const beside = polar(foot, heading + Math.PI / 2, 2.4);
        context.finishIn({ floor: 'moss' });
        context.placement.reserve(rectAround(foot, fig.trunk + 0.5));
        layGardenPaths(context, beside, { half: 0.6, clearing: 1.1 });
        strangler(context, foot);
        hangingRoots(context, foot);
        floorRoots(context, foot);
        plantThickly(context, [
            {
                attempts: 90,
                radius: 0.38,
                soft: true,
                grow: (at) => addStalkedClump(context, at, 'splitLeaf', random.range(0.7, 1.3)),
            },
            {
                attempts: 500,
                radius: 0.19,
                soft: true,
                grow: (at) => addFernClump(context, at, random.range(0.45, 0.95)),
            },
        ]);
        context.addSight(foot, 3, 'wondrous');
    },
};
