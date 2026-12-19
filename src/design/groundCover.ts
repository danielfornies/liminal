import type { ChunkContext } from '../construction/ChunkContext';
import { addFern, addTree, type TreeKind } from '../construction/props/forestProps';
import { addGrassTuft, addMossCushion } from '../construction/props/groundCover';
import { soilAt } from '../construction/terrain';
import type { MaterialKey } from '../materials/materialCatalog';
import { smoothstep } from '../shared/math';
import { hash, SeededRandom, valueNoise } from '../shared/random';
import { rectAround } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import type { Side } from '../types/world';
import { askew, standsBare } from './archetypes/recipes';

/**
 * What grows out of one kind of open ground, as odds per spot (spots stand about `coverConfig.spacing`
 * apart): tufts of grass, more of them where this ground meets another (`edgeGrass`, where the light gets
 * in at the edge of a wood), and cushions of moss. `stray` is what it carries with it where it reaches
 * into a place of another kind: ferns and young trees run out from the wood into the sand.
 */
type Growth = {
    grass: number;
    edgeGrass: number;
    tuft: Extract<MaterialKey, 'grassTuft' | 'dryTuft'>;
    height: Vec2;
    moss: number;
    stray?: { fern: number; tree: number; kinds: Partial<Record<TreeKind, number>> };
};

const growths: Partial<Record<MaterialKey, Growth>> = {
    forestFloor: {
        grass: 0.1,
        edgeGrass: 0.5,
        tuft: 'grassTuft',
        height: [0.25, 0.55],
        moss: 0.14,
        stray: { fern: 0.12, tree: 0.04, kinds: { birch: 3, conifer: 2, aspen: 1, dead: 1 } },
    },
    grass: { grass: 0.35, edgeGrass: 0.45, tuft: 'grassTuft', height: [0.2, 0.45], moss: 0 },
    fairGround: { grass: 0.04, edgeGrass: 0.2, tuft: 'grassTuft', height: [0.2, 0.4], moss: 0 },
    sand: { grass: 0.008, edgeGrass: 0.1, tuft: 'dryTuft', height: [0.2, 0.45], moss: 0 },
    canyonSand: { grass: 0.006, edgeGrass: 0.05, tuft: 'dryTuft', height: [0.2, 0.4], moss: 0 },
};

const coverConfig = {
    /** Metres between the spots where something may grow, before each is nudged at random. */
    spacing: 0.8,
    /** How far round a spot other ground counts towards its edge, in metres. */
    edgeReach: 3,
    /** Keeps cover off a walled side, so no tuft pokes through the wall. */
    wallMargin: 0.45,
    /** Metres across a drift of grass and the bare patch beside it. */
    driftMeters: 7,
} as const;

/**
 * How thick grass grows round `point`, from 0 in a bare patch to 1 in a drift. Grass grows in drifts
 * laid out over the whole world, so they run on across the edges of chunks.
 */
const driftAt = (context: ChunkContext, point: Vec2): number => {
    const { coordinates, worldSeed } = context.info;
    const [x, z] = [coordinates.x * context.size + point[0], coordinates.z * context.size + point[1]];
    const { driftMeters } = coverConfig;
    return smoothstep(-0.35, 0.45, valueNoise(x / driftMeters, z / driftMeters, hash(worldSeed, 'drifts')));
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

/** Whether something may grow at `point`: on the ground, off the trails, clear of every solid thing. */
const isOpenGround = (context: ChunkContext, point: Vec2, radius: number): boolean => {
    const rect = rectAround(point, radius);
    const { size, placement } = context;
    const margin = (side: Side) => (context.info.edges[side].shape.kind === 'open' ? 0 : coverConfig.wallMargin);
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
 * Lets the open ground grow what it grows, once the room on it is built and dressed: grass in tufts, moss
 * in cushions, and where one ground runs into a place of another kind, the young trees and ferns it
 * carries with it. Draws from its own random stream, so the room itself is untouched.
 */
export const coverGround = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    if (!context.info.ground) return;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'cover'));
    const own = context.info.zone.materials.floor;
    const { spacing } = coverConfig;
    const steps = Math.round(context.size / spacing);
    for (let row = 0; row < steps; row++) {
        for (let column = 0; column < steps; column++) {
            const point: Vec2 = [(column + random.next()) * spacing, (row + random.next()) * spacing];
            const roll = random.next();
            const soil = soilAt(context.terrain, point) ?? own;
            const growth = growths[soil];
            if (!growth || !isOpenGround(context, point, 0.15)) continue;

            const edge = edgeAt(context, point, soil);
            const moss = growth.moss * (1 - edge);
            const grass =
                (growth.grass + (growth.edgeGrass - growth.grass) * edge) * (0.2 + 1.8 * driftAt(context, point));
            if (roll < moss) addMossCushion(context, random, point, random.range(0.45, 1.1));
            else if (roll < moss + grass)
                addGrassTuft(context, random, point, random.range(growth.height[0], growth.height[1]), growth.tuft);
            else if (soil !== own) addStray(context, random, point, growth.stray);
        }
    }
};
