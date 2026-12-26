import type { ChunkContext } from '../construction/ChunkContext';
import { addFern, addTree, type TreeKind } from '../construction/props/forestProps';
import { addBladeTuft, addGrassTuft, addMossCushion } from '../construction/props/groundCover';
import { soilAt } from '../construction/terrain';
import type { MaterialKey } from '../materials/materialCatalog';
import { smoothstep } from '../shared/math';
import { hash, SeededRandom, valueNoise } from '../shared/random';
import { rectAround } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import type { Side } from '../types/world';
import { askew, standsBare } from './archetypes/recipes';
import { flowerAt } from './flowerFields';
import { wingRandom } from './moods';

/**
 * What grows out of one kind of open ground, as odds per spot (spots stand about `coverConfig.spacing`
 * apart): tufts of grass, more of them where this ground meets another (`edgeGrass`, where the light gets
 * in at the edge of a wood), and cushions of moss. `sward` is how many short tufts crowd each spot in the
 * thick of a drift. `stray` is what it carries with it where it reaches into a place of another kind:
 * ferns and young trees run out from the wood into the sand. `flowers` are the odds per spot of a tuft of
 * flowering stems, thicker in a drift, and how tall they stand.
 */
type Growth = {
    grass: number;
    edgeGrass: number;
    tuft: Extract<MaterialKey, 'grassTuft' | 'dryTuft' | 'frostTuft' | 'windGrass'>;
    height: Vec2;
    sward: number;
    moss: number;
    stray?: { fern: number; tree: number; kinds: Partial<Record<TreeKind, number>> };
    flowers?: { odds: number; height: Vec2 };
};

const growths: Partial<Record<MaterialKey, Growth>> = {
    forestFloor: {
        grass: 0.25,
        edgeGrass: 0.5,
        tuft: 'grassTuft',
        height: [0.25, 0.55],
        sward: 11,
        moss: 0.14,
        stray: { fern: 0.12, tree: 0.04, kinds: { birch: 3, conifer: 2, aspen: 1, dead: 1 } },
    },
    grass: { grass: 0.28, edgeGrass: 0.4, tuft: 'grassTuft', height: [0.2, 0.45], sward: 11, moss: 0 },
    // The downs: long bright grass, thick enough to run in waves, and nothing in it.
    downsTurf: {
        grass: 0.22,
        edgeGrass: 0.3,
        tuft: 'windGrass',
        height: [0.28, 0.5],
        sward: 4,
        moss: 0,
    },
    fairGround: { grass: 0.04, edgeGrass: 0.2, tuft: 'grassTuft', height: [0.2, 0.4], sward: 3, moss: 0 },
    // Grass up through the cracks of the park's tarmac, and the birches seeding themselves into it.
    parkGround: {
        grass: 0.22,
        edgeGrass: 0.45,
        tuft: 'grassTuft',
        height: [0.25, 0.6],
        sward: 8,
        moss: 0.06,
        stray: { fern: 0.04, tree: 0.05, kinds: { birch: 4, aspen: 1.5, dead: 0.6 } },
    },
    // Nothing grows on a dune: only where the sand gives way to other ground.
    sand: { grass: 0, edgeGrass: 0.15, tuft: 'dryTuft', height: [0.2, 0.45], sward: 0, moss: 0 },
    canyonSand: { grass: 0.006, edgeGrass: 0.05, tuft: 'dryTuft', height: [0.2, 0.4], sward: 0, moss: 0 },
    // Straw-dry stalks standing up out of the snow, and now and then a young birch or a dead one.
    winterSnow: {
        grass: 0.045,
        edgeGrass: 0.12,
        tuft: 'frostTuft',
        height: [0.22, 0.6],
        sward: 0,
        moss: 0,
        stray: { fern: 0, tree: 0.05, kinds: { birch: 2, dead: 2, conifer: 1 } },
    },
    // Heaven's hills: a deep sward, and the flower of its field all through it.
    heavenLawn: {
        grass: 0.3,
        edgeGrass: 0.4,
        tuft: 'windGrass',
        height: [0.25, 0.5],
        sward: 14,
        moss: 0,
        flowers: { odds: 0.5, height: [0.3, 0.6] },
    },
};

const coverConfig = {
    /** Metres between the spots where something may grow, before each is nudged at random. */
    spacing: 0.8,
    /** How far round a spot other ground counts towards its edge, in metres. */
    edgeReach: 3,
    /** Keeps cover off a walled side, beyond its own reach, so no blade pokes through the wall. */
    wallMargin: 0.3,
    /** How far over the sea, in metres, the first thing grows. */
    tideMargin: 1.5,
    /** Metres across a drift of grass and the bare patch beside it. */
    driftMeters: 7,
    /** How tall a sward grows, as a share of the tufts of its ground. */
    swardHeight: 0.7,
    /** How wide a wisp of sward spreads at its top, as a multiple of its height. */
    swardBreadth: [1, 1.5],
    /** The share of a drift's sward that stands as stubble between drifts. */
    stubble: 0.25,
} as const;

/**
 * How thick grass grows round `point`, from 0 in a bare patch to 1 in a drift. Grass grows in drifts
 * laid out over the whole world, so they run on across the edges of chunks.
 */
const driftAt = (context: ChunkContext, point: Vec2): number => {
    const { coordinates, worldSeed } = context.info;
    const [x, z] = [coordinates.x * context.size + point[0], coordinates.z * context.size + point[1]];
    const { driftMeters } = coverConfig;
    return smoothstep(-0.5, 0.35, valueNoise(x / driftMeters, z / driftMeters, hash(worldSeed, 'drifts')));
};

/** The eight ways round a spot that its edge is looked for in. */
const around: Vec2[] = Array.from({ length: 8 }, (_, index) => [
    Math.cos((index * Math.PI) / 4),
    Math.sin((index * Math.PI) / 4),
]);

/** How much of the ground round `point` is of another kind than `soil`, from 0 to 1. */
const edgeAt = (context: ChunkContext, point: Vec2, soil: MaterialKey): number => {
    const reach = coverConfig.edgeReach;
    const other = around.filter(
        ([dx, dz]) => soilAt(context.terrain, [point[0] + dx * reach, point[1] + dz * reach]) !== soil,
    );
    return other.length / around.length;
};

/**
 * Whether something reaching `radius` round `point` may grow there: on the ground, off the trails, clear
 * of every solid thing and every walled side. Across an open side it runs on into the next place.
 */
const isOpenGround = (context: ChunkContext, point: Vec2, radius: number): boolean => {
    const rect = rectAround(point, radius);
    const { size, placement } = context;
    const margin = (side: Side) =>
        context.info.edges[side].shape.kind === 'open' ? 0 : coverConfig.wallMargin + radius;
    if (
        point[0] < margin('w') ||
        point[1] < margin('n') ||
        point[0] > size - margin('e') ||
        point[1] > size - margin('s')
    )
        return false;

    return (
        placement.isFree(rect, { borderMargin: 0, ignoreOpenEdges: true }) &&
        context.isClear(rect) &&
        !context.isKeptClear(point, radius)
    );
};

/** Whether the sea comes over the ground at a point, or near enough for its salt to keep it bare. */
const isWashed = (context: ChunkContext, point: Vec2): boolean => {
    const { seaLevel, record } = context.info;
    return (
        seaLevel !== undefined &&
        (record.elevation ?? 0) + context.groundHeight(point) < seaLevel + coverConfig.tideMargin
    );
};

/**
 * A tussock at `point`: a tuft of grass, and as often as the drift is thick, a few shorter tufts crowding
 * round it where the ground is open.
 */
const addTussock = (context: ChunkContext, random: SeededRandom, point: Vec2, growth: Growth, drift: number): void => {
    const height = random.range(growth.height[0], growth.height[1]);
    addGrassTuft(context, random, point, height, growth.tuft);
    const crowd = random.chance(drift) ? random.integer(2, 4) : 0;
    for (let tuft = 0; tuft < crowd; tuft++) {
        const angle = random.range(0, Math.PI * 2);
        const reach = random.range(0.12, 0.3);
        const at: Vec2 = [point[0] + Math.cos(angle) * reach, point[1] + Math.sin(angle) * reach];
        if (isOpenGround(context, at, 0.1))
            addGrassTuft(context, random, at, height * random.range(0.55, 0.85), growth.tuft);
    }
};

/**
 * Sward round `point`, as thick as the drift and a stubble between drifts: short wisps of two cards each,
 * scattered over the spot wherever the ground is open.
 */
const addSward = (context: ChunkContext, random: SeededRandom, point: Vec2, growth: Growth, drift: number): void => {
    const { spacing, swardHeight, swardBreadth, stubble } = coverConfig;
    const thickness = stubble + (1 - stubble) * drift;
    for (let tuft = Math.round(growth.sward * thickness * random.range(0.6, 1.4)); tuft > 0; tuft--) {
        const at: Vec2 = [point[0] + random.range(-0.5, 0.5) * spacing, point[1] + random.range(-0.5, 0.5) * spacing];
        const height = random.range(growth.height[0], growth.height[1]) * swardHeight;
        const width = height * random.range(swardBreadth[0], swardBreadth[1]);
        if (isOpenGround(context, at, width / 2))
            addGrassTuft(context, random, at, height, growth.tuft, { cards: 2, width });
    }
};

/** A young tree or a fern, carried out of its own place by the ground it grows in. */
const addStray = (context: ChunkContext, random: SeededRandom, point: Vec2, stray: Growth['stray']): void => {
    if (!stray) return;

    if (random.chance(stray.tree)) {
        const girth = random.range(0.07, 0.16);
        if (context.placement.claim(rectAround(point, girth + 0.6), { borderMargin: 0.3, ignoreOpenEdges: true }))
            addTree(
                context,
                { position: point, turns: 0, pose: askew(random, Math.PI, 0.07) },
                {
                    kind: random.weighted(stray.kinds),
                    girth,
                    height: random.range(4, 8.5),
                    bare: standsBare(context, point),
                },
            );
    } else if (random.chance(stray.fern))
        addFern(context, { position: point, turns: 0, pose: askew(random, Math.PI, 0.1) }, random.range(0.35, 0.9));
};

/**
 * A garden nobody came back to: the share of the wings of back gardens let go so, and their lawns, grown to the waist and gone
 * to seed. A tuft stands about every `spacing` metres within `shelter` of anything solid, and `trodden` of them at most
 * out on the lawn. The straw among them is the tallest.
 */
const letGo = {
    share: 0.7,
    spacing: 0.36,
    shelter: 0.75,
    trodden: 0.3,
    height: [0.6, 1.05],
    straw: 0.25,
    strawHeight: 1.25,
} as const;

/** What a blade must find free over the ground. It grows up through the swings and under the table. */
const bladeSpan = { bottom: 0.05, top: 0.6 };

/** Long grass in every garden of a wing let go, off the ways still walked. */
const growLong = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    if (record.zone !== 'backyards' || !wingRandom(context.info, 'let go').chance(letGo.share)) return;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'long grass'));
    const { spacing, height, straw, strawHeight } = letGo;
    const steps = Math.floor(context.size / spacing);
    for (let row = 0; row < steps; row++)
        for (let column = 0; column < steps; column++) {
            const point: Vec2 = [(column + random.next()) * spacing, (row + random.next()) * spacing];
            // Nobody treads close to a fence, a wall or a shed, so there it is thick and at its tallest.
            const isSheltered = !context.isFloorClear(point, letGo.shelter, bladeSpan);
            const thickness = isSheltered ? 1 : letGo.trodden * driftAt(context, point);
            const isStraw = random.chance(straw);
            const tall = random.range(...height) * (0.5 + 0.5 * thickness) * (isStraw ? strawHeight : 1);
            if (!random.chance(thickness) || !context.isFloorClear(point, 0.08, bladeSpan)) continue;

            addBladeTuft(context, random, point, tall, isStraw);
        }
};

/**
 * Lets the open ground grow what it grows, once the room on it is built and dressed: grass in tussocks
 * over a low sward where it drifts, moss in cushions, and where one ground runs into a place of another
 * kind, the young trees and ferns it carries with it. Draws from its own random stream, so the room itself
 * is untouched.
 */
export const coverGround = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    if (!context.info.ground) {
        growLong(context);
        return;
    }

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'cover'));
    const own = context.info.zone.materials.floor;
    const { spacing } = coverConfig;
    const steps = Math.round(context.size / spacing);
    for (let row = 0; row < steps; row++) {
        for (let column = 0; column < steps; column++) {
            const point: Vec2 = [(column + random.next()) * spacing, (row + random.next()) * spacing];
            const roll = random.next();
            if (isWashed(context, point)) continue;

            const soil = soilAt(context.terrain, point) ?? own;
            const growth = growths[soil];
            if (!growth || !isOpenGround(context, point, 0.15)) continue;

            const edge = edgeAt(context, point, soil);
            const drift = driftAt(context, point);
            const moss = growth.moss * (1 - edge);
            const grass = (growth.grass + (growth.edgeGrass - growth.grass) * edge) * (0.2 + 1.8 * drift);
            // Ground that a room has sown itself bears nothing wild among it.
            const flowers = context.standsAlone ? 0 : (growth.flowers?.odds ?? 0) * (0.4 + 0.9 * drift);
            if (roll < moss) addMossCushion(context, random, point, random.range(0.45, 1.1));
            else if (growth.flowers && roll < moss + flowers)
                addGrassTuft(context, random, point, random.range(...growth.flowers.height), flowerAt(context, point));
            else if (roll < moss + flowers + grass) addTussock(context, random, point, growth, drift);
            else if (soil !== own) addStray(context, random, point, growth.stray);
            addSward(context, random, point, growth, drift);
        }
    }
};
