import type { ChunkContext } from '../../construction/ChunkContext';
import { polar } from '../../construction/elements/organic';
import { addRockPool } from '../../construction/elements/rock';
import { addFernClump } from '../../construction/props/gardenProps';
import {
    addCherry,
    addClippedBush,
    addGardenPavilion,
    addHumpBridge,
    addPaperLantern,
    addSetStone,
} from '../../construction/props/japaneseProps';
import { addStoneLantern } from '../../construction/props/spaProps';
import { smoothstep } from '../../shared/math';
import { rectAround } from '../../shared/rect';
import type { PropPlacement, Vec2, Vec3 } from '../../types/geometry';
import type { Archetype } from './archetype';
import { layGardenPaths, paveTrails, plantThickly } from './gardenKit';
import { afloat, fallenLeaves, maple, pondDepth, undergrowth } from './japaneseKit';
import { layTrails, type Trail } from './recipes';

/** The Japanese garden's lie of the land: a stream under cherries, and a hill of clipped bushes to look out from. */

/** The stream under the cherries: how far it runs either side of the bridge, how wide it is, how far it winds. */
const stream = { reach: 5.3, half: 1.45, winds: 0.75, foot: 3.1 } as const;

/** The two banks of the stream from end to end, running along `along` with `across` to its left, as one closed outline. */
const streamOutline = (centre: Vec2, along: Vec2, across: Vec2, phase: number): Vec2[] => {
    const steps = 18;
    const bank = (side: number): Vec2[] =>
        Array.from({ length: steps + 1 }, (_, step) => {
            const t = (step / steps) * 2 - 1;
            // It runs straight under the bridge, winds to either side of it, and closes to a point among the rocks.
            const drift = stream.winds * Math.sin(t * Math.PI * 1.2) * Math.abs(t) * phase;
            const wide = stream.half * Math.sqrt(Math.max(0, 1 - t ** 4)) * (1 + 0.12 * Math.sin(t * 9 + side));
            const off = drift + side * Math.max(0.1, wide);
            return [
                centre[0] + along[0] * t * stream.reach + across[0] * off,
                centre[1] + along[1] * t * stream.reach + across[1] * off,
            ];
        });
    return [...bank(1), ...bank(-1).reverse()];
};

/** Rocks, reeds of blossom and pale azaleas down both banks, leaving the bridge's feet clear. */
const streamBanks = (context: ChunkContext, outline: readonly Vec2[], centre: Vec2): void => {
    const { random } = context;
    outline.forEach((at, index) => {
        if (Math.hypot(at[0] - centre[0], at[1] - centre[1]) < 2.1) return;

        const next = outline[(index + 1) % outline.length];
        for (const share of [0, 0.5]) {
            const here: Vec2 = [
                at[0] + (next[0] - at[0]) * share + random.range(-0.1, 0.1),
                at[1] + (next[1] - at[1]) * share + random.range(-0.1, 0.1),
            ];
            if (random.chance(0.2)) addClippedBush(context, here, random.range(0.35, 0.55), 'azaleaPale');
            else
                addSetStone(context, here, [
                    random.range(0.22, 0.42),
                    random.range(0.22, 0.45),
                    random.range(0.2, 0.36),
                ]);
        }
    });
};

/** A tea house where one of `spots` leaves it the floor, its open front to the bridge at `centre`, a lantern under its eaves. */
const teaHouse = (context: ChunkContext, spots: readonly Vec2[], centre: Vec2): void => {
    const spot = spots.find((at) =>
        context.placement.claim(rectAround(at, 1.3), { borderMargin: 0.1, ignoreOpenEdges: true }),
    );
    if (!spot) return;

    const yaw = Math.atan2(centre[0] - spot[0], centre[1] - spot[1]);
    context.withFrame({ position: spot, turns: 0, pose: { yaw }, decay: 'whole' }, () => {
        addGardenPavilion(context, { position: [0, 0], turns: 0 }, { half: [1.1, 0.95], eaves: 2.35, wood: 'cedar' });
        for (const x of [-0.85, 0.85]) addPaperLantern(context, [x, 2.42, 1.4]);
    });
};

/** Cherries down both banks, leaning in over the water, their petals under them and on it. `at` is a point of the stream. */
const cherriesOver = (context: ChunkContext, at: (run: number, off: number) => Vec2): void => {
    const { random } = context;
    for (const [run, off] of [
        [-3.7, 2.7],
        [3.6, 2.7],
        [3.7, -2.7],
        [-3.6, -2.7],
        [6.9, 1.4],
        [-6.9, -1.4],
        [-6.4, 2.6],
        [6.4, -2.6],
    ]) {
        const root = at(run + random.range(-0.4, 0.4), off);
        if (!context.placement.claim(rectAround(root, 0.4), { borderMargin: 0.3, ignoreOpenEdges: true })) continue;

        addCherry(context, root, random.range(4.4, 5.8));
        fallenLeaves(context, root, { reach: 2.2, colour: 'cherry', drifts: 3 });
    }
    for (const run of [-3.4, -1.6, 1.8, 3.6])
        fallenLeaves(context, at(run, 0), { reach: 0.9, colour: 'cherry', height: afloat, drifts: 2 });
};

/**
 * The stream under the cherries: water winding from corner to corner between rocks, a cedar bridge humped over the middle
 * of it, and cherries in full flower leaning in from both banks until their boughs meet over it, their petals going by below.
 */
export const cherryStream: Archetype = {
    zone: 'japaneseGarden',
    label: 'Stream under the cherries',
    weight: 2.4,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const lean = random.pick([-1, 1]);
        const along: Vec2 = [Math.SQRT1_2, Math.SQRT1_2 * lean];
        const across: Vec2 = [-along[1], along[0]];
        /** The point `run` down the stream and `off` to the side of it. */
        const at = (run: number, off: number): Vec2 => [
            centre[0] + along[0] * run + across[0] * off,
            centre[1] + along[1] * run + across[1] * off,
        ];
        const bankOf = ([x, z]: Vec2): number =>
            Math.sign((x - centre[0]) * across[0] + (z - centre[1]) * across[1]) || 1;
        const feet = [1, -1].map((side) => at(0, side * stream.foot));
        const trails = layTrails(context, (entry) => at(0, bankOf(entry) * stream.foot), 0.9, 0.4, true);
        paveTrails(context, trails, {
            paving: 'gardenSand',
            isCleared: ([x, z]) => feet.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 1),
        });
        for (const foot of feet) {
            context.mesh.disc('gardenSand', foot, [0, 1], 0.013);
            context.placement.reserveWay(rectAround(foot, 0.9));
        }
        const outline = streamOutline(centre, along, across, random.pick([-1, 1]));
        addRockPool(context, outline, {
            depth: pondDepth,
            rim: 'cragRock',
            water: 'mirrorPond',
            bed: 'peat',
            keeps: Array.from({ length: 13 }, (_, step) => rectAround(at(((step - 6) / 6) * stream.reach, 0), 1.3)),
        });
        context.withFrame(
            { position: centre, turns: 0, pose: { yaw: Math.atan2(-across[1], across[0]) }, decay: 'whole' },
            () =>
                addHumpBridge(
                    context,
                    { position: [0, 0], turns: 0 },
                    { length: stream.foot * 2 - 0.9, rise: 0.75, wood: 'cedar' },
                ),
        );
        streamBanks(context, outline, centre);
        const first = random.pick([-1, 1]);
        teaHouse(
            context,
            [first, -first].flatMap((side) =>
                [0, 1.2, -1.2, 2.4, -2.4, 3.4, -3.4].map((run) => at(run, side * (6.6 - Math.abs(run) * 0.35))),
            ),
            centre,
        );
        cherriesOver(context, at);
        undergrowth(context, 14);
        context.addSight(centre, 3, 'wondrous');
    },
};

/** The hill: how high it is, how wide its flat top, and how far out its foot lies. */
const hill = { height: 1.4, top: 2.75, foot: 7.1 } as const;

const hillRise = (out: number): number => hill.height * (1 - smoothstep(hill.top, hill.foot, out));

/** The hill itself, moss from foot to top, walked on all over. */
const raiseHill = (context: ChunkContext, centre: Vec2): void => {
    const [rings, around] = [9, 40];
    const radii = Array.from({ length: rings + 1 }, (_, ring) => hill.foot + ((hill.top - hill.foot) * ring) / rings);
    context.mesh.lathe(
        'gardenMoss',
        [centre[0], 0.005, centre[1]],
        [...radii.map((out): Vec2 => [out, hillRise(out)]), [0, hill.height]],
        around,
    );
    const sectors = around / 2;
    const corner = (out: number, sector: number): Vec3 => {
        const [x, z] = polar(centre, (sector / sectors) * Math.PI * 2, out);
        return [x, hillRise(out), z];
    };
    for (let ring = 0; ring < rings; ring++)
        for (let sector = 0; sector < sectors; sector++)
            context.addFloorPolygon([
                corner(radii[ring], sector),
                corner(radii[ring], sector + 1),
                corner(radii[ring + 1], sector + 1),
                corner(radii[ring + 1], sector),
            ]);
    context.addFloorPolygon(Array.from({ length: sectors }, (_, sector) => corner(hill.top, sector)));
};

/** Stands a thing on the hill, at the height of the slope where it is. */
type Standing = (at: PropPlacement) => PropPlacement;

/** Flat stones sunk in the sand every other step of the way up. */
const stepStones = (context: ChunkContext, trails: readonly Trail[], standing: Standing): void => {
    const { random } = context;
    for (const { points } of trails)
        points.forEach((point, index) => {
            if (index % 2 || standing({ position: point, turns: 0 }).elevation === hill.height) return;

            context.withFrame(standing({ position: point, turns: 0 }), () =>
                context.mesh.ellipsoid(
                    'stonePath',
                    [random.range(-0.15, 0.15), 0.03, 0],
                    [random.range(0.28, 0.4), 0.035, random.range(0.24, 0.34)],
                    [0, 1, 0],
                    random.range(0, Math.PI),
                    8,
                ),
            );
        });
};

/** Domes of box and azalea clipped round, the biggest first, with stones and ferns in what they leave. */
const plantHill = (context: ChunkContext, standing: Standing): void => {
    const { random } = context;
    const bush = (attempts: number, [least, most]: Vec2) => ({
        attempts,
        raised: true as const,
        radius: least * 0.95,
        grow: (at: PropPlacement) =>
            context.withFrame(standing(at), () =>
                addClippedBush(
                    context,
                    [0, 0],
                    random.range(least, most),
                    random.weighted({ leaf: 5, foliageOlive: 3, azalea: 1.4, azaleaPale: 1 }),
                ),
            ),
    });
    plantThickly(context, [
        bush(60, [0.75, 1]),
        bush(110, [0.45, 0.65]),
        {
            attempts: 14,
            raised: true,
            radius: 0.45,
            grow: (at) =>
                context.withFrame(standing(at), () =>
                    addSetStone(context, [0, 0], [random.range(0.3, 0.6), random.range(0.3, 0.6), 0.4]),
                ),
        },
        {
            attempts: 60,
            raised: true,
            radius: 0.2,
            soft: true,
            grow: (at) => addFernClump(context, standing(at), random.range(0.3, 0.5)),
        },
    ]);
};

/**
 * The hill of clipped bushes: a path of sand and flat stones up between domes of box and azalea to a cedar pavilion at the
 * top, from where you see over the garden's walls to the next one, and the sun going down behind it.
 */
export const hillPavilion: Archetype = {
    zone: 'japaneseGarden',
    label: 'Pavilion on the hill',
    weight: 2,
    takesStairs: false,
    holdsOddities: false,
    build: (context) => {
        const { size, random, placement } = context;
        const centre: Vec2 = [size / 2, size / 2];
        const ground = ([x, z]: Vec2): number => hillRise(Math.hypot(x - centre[0], z - centre[1]));
        const standing: Standing = (at) => ({ ...at, elevation: ground(at.position) });
        raiseHill(context, centre);
        const trails = layGardenPaths(context, centre, { half: 0.75, clearing: 2.6, paving: 'gardenSand', ground });
        stepStones(context, trails, standing);
        addGardenPavilion(
            context,
            { position: centre, turns: random.pick([0, 1]), elevation: hill.height, decay: 'whole' },
            { half: [1.6, 1.5], eaves: 2.5, wood: 'cedar' },
        );
        for (const angle of [0.6, 3.6].map((turn) => turn + random.range(-0.3, 0.3))) {
            const at = polar(centre, angle, 5.6);
            if (placement.claim(rectAround(at, 0.3))) addStoneLantern(context, standing({ position: at, turns: 0 }));
        }
        const corner = random.integer(0, 3) * (Math.PI / 2) + Math.PI / 4;
        maple(context, polar(centre, corner, 8.4), 6, 'mapleRed');
        maple(context, polar(centre, corner + Math.PI, 8.4), 5.2, 'mapleGold');
        plantHill(context, standing);
        context.addSight([centre[0], centre[1]], 3, 'wondrous');
    },
};
