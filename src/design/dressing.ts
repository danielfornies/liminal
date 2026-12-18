import type { ChunkContext } from '../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { addFan, type FanOptions } from '../construction/elements/fans';
import { addPoolToy, type PoolToy, poolToyReach } from '../construction/props/spaProps';
import { hash, SeededRandom } from '../shared/random';
import { rectAround, rectOf, rectsOverlap } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import { type FloorRegion, sides, type ZoneId } from '../types/world';
import { regionContains } from '../world/WorldPhysics';
import { isSolidAt, randomTurns } from './archetypes/recipes';
import { type ArtScale, addArtwork, addTableau, type PieceKind, pieceOf } from './artworks';
import { type FurnishingPool, furnishFreely } from './furnishings';
import { worldConfig } from './worldConfig';

/**
 * The last touches to a finished room, after its archetype and before anything strange: a statue in the
 * baths, a sofa put out on the street, a piano left in a field, a giant's head half sunk in the sand.
 * Zones that dress their own rooms (the hotel, the palace, the concrete halls, the offices) take nothing here
 * but, now and then, a ventilation fan with a lamp behind it.
 */

type Dressing = {
    /** Odds of a piece of art, and how big. */
    art?: { chance: number; scales: Partial<Record<ArtScale, number>> };
    /** Odds of a statue standing in the room's pool, up to its knees in the water. */
    inWater?: { chance: number; kinds: Partial<Record<PieceKind, number>> };
    /** Odds of furniture from a pool, and how many pieces at most. */
    furniture?: { chance: number; pool: FurnishingPool; most: number; neglected?: boolean };
    /** Odds of a frozen moment: people cast at dinner, asleep, waiting. */
    tableau?: number;
    /** Odds of toys left floating in the pool, and how many at most. */
    toys?: { chance: number; most: number; kinds: Partial<Record<PoolToy, number>> };
};

/** The size a piece of art falls back to when one of `scale` finds no room. */
const smaller: Record<ArtScale, ArtScale | undefined> = {
    monumental: 'colossal',
    colossal: 'small',
    large: 'small',
    small: undefined,
};

const dressings: Partial<Record<ZoneId, Dressing>> = {
    spa: {
        art: { chance: 0.35, scales: { small: 3, large: 1 } },
        inWater: { chance: 0.15, kinds: { statue: 2, veiled: 1 } },
        furniture: { chance: 0.15, pool: 'baths', most: 1 },
        toys: { chance: 0.16, most: 2, kinds: { kickboard: 3, noodle: 2, ring: 1, ball: 0.5 } },
    },
    nightPools: {
        art: { chance: 0.15, scales: { small: 2, large: 1 } },
        inWater: { chance: 0.35, kinds: { statue: 3, veiled: 1.4, heroicStatue: 1 } },
        furniture: { chance: 0.3, pool: 'poolside', most: 2 },
        toys: { chance: 0.3, most: 3, kinds: { ring: 2, lilo: 1.5, ball: 1.5, noodle: 1, duck: 0.4 } },
    },
    poolrooms: {
        art: { chance: 0.2, scales: { small: 3, large: 1 } },
        inWater: { chance: 0.2, kinds: { statue: 1, veiled: 1.5, castPerson: 1 } },
        furniture: { chance: 0.35, pool: 'poolside', most: 2 },
        tableau: 0.08,
        toys: {
            chance: 0.35,
            most: 4,
            kinds: { ring: 2, ball: 2, lilo: 1, noodle: 1.5, kickboard: 1, duck: 0.8 },
        },
    },
    sauna: { art: { chance: 0.06, scales: { small: 1 } } },
    service: { furniture: { chance: 0.14, pool: 'baths', most: 2, neglected: true } },
    arcade: { art: { chance: 0.08, scales: { small: 1 } }, furniture: { chance: 0.08, pool: 'dumped', most: 1 } },
    parking: {
        art: { chance: 0.07, scales: { small: 1, large: 1 } },
        furniture: { chance: 0.1, pool: 'dumped', most: 2, neglected: true },
    },
    street: {
        art: { chance: 0.22, scales: { small: 2, large: 2.5, colossal: 0.5 } },
        furniture: { chance: 0.14, pool: 'dumped', most: 2, neglected: true },
    },
    alley: {
        art: { chance: 0.07, scales: { small: 2, large: 1 } },
        furniture: { chance: 0.32, pool: 'dumped', most: 3, neglected: true },
    },
    field: {
        // Open land and a long view: the art is as big as a house, or bigger.
        art: { chance: 0.24, scales: { colossal: 1, monumental: 2 } },
        furniture: { chance: 0.35, pool: 'dumped', most: 2, neglected: true },
        tableau: 0.07,
    },
    desert: {
        art: { chance: 0.38, scales: { large: 1, colossal: 3 } },
        furniture: { chance: 0.15, pool: 'dumped', most: 1, neglected: true },
        tableau: 0.04,
    },
    forest: {
        art: { chance: 0.16, scales: { large: 2, colossal: 1.5 } },
        furniture: { chance: 0.1, pool: 'dumped', most: 1, neglected: true },
        tableau: 0.05,
    },
    megastructure: { art: { chance: 0.12, scales: { large: 1, colossal: 3 } } },
    megablock: {
        art: { chance: 0.1, scales: { large: 1, colossal: 1 } },
        furniture: { chance: 0.18, pool: 'dumped', most: 2, neglected: true },
    },
    sewer: { furniture: { chance: 0.08, pool: 'dumped', most: 1, neglected: true } },
    // One piece in a hall built round it, as a collector shows the one thing worth owning.
    amberHalls: {
        art: { chance: 0.4, scales: { large: 2, colossal: 1.5 } },
        inWater: { chance: 0.3, kinds: { statue: 2, veiled: 1, heroicStatue: 1 } },
    },
    canyon: {
        art: { chance: 0.12, scales: { large: 1, colossal: 1.5 } },
        furniture: { chance: 0.06, pool: 'dumped', most: 1, neglected: true },
    },
    cave: {
        art: { chance: 0.08, scales: { small: 1, large: 1 } },
        inWater: { chance: 0.15, kinds: { veiled: 1, statue: 1 } },
    },
    furnitureStore: { tableau: 0.07 },
    fair: {
        art: { chance: 0.1, scales: { large: 2, colossal: 1 } },
        furniture: { chance: 0.15, pool: 'dumped', most: 2, neglected: true },
        tableau: 0.04,
    },
};

/** Odds of a ventilation fan on a wall with a lamp shining through it, the lamp's colour and strength. */
type FanDressing = { chance: number; tone: FanOptions['tone']; candela: number };

const fanDressings: Partial<Record<ZoneId, FanDressing>> = {
    service: { chance: 0.4, tone: 'warm', candela: 64 },
    parking: { chance: 0.3, tone: 'cold', candela: 72 },
    megastructure: { chance: 0.4, tone: 'warm', candela: 88 },
    sewer: { chance: 0.25, tone: 'warm', candela: 56 },
    brutalist: { chance: 0.22, tone: 'cold', candela: 80 },
    alley: { chance: 0.3, tone: 'warm', candela: 56 },
    sauna: { chance: 0.12, tone: 'warm', candela: 40 },
    office: { chance: 0.06, tone: 'cold', candela: 48 },
    arcade: { chance: 0.1, tone: 'cold', candela: 48 },
};

/**
 * A fan high on one of the room's solid walls, clear of its openings and of anything built against it,
 * throwing its light and its blades' turning shadows into the room.
 */
const placeFan = (context: ChunkContext, random: SeededRandom, dressing: FanDressing): void => {
    const radius = random.range(0.45, 0.75);
    const height = Math.min(context.ceilingHeight - radius * 1.4 - 0.2, random.range(2.5, 3.8));
    if (height - radius < 1.6) return;

    for (const side of random.shuffle([...sides])) {
        const along = random.range(2.5, context.size - 2.5);
        if (context.info.edges[side].shape.kind !== 'wall' && !isSolidAt(context, side, along, radius + 0.8)) continue;

        const [x0, , z0] = wallFacePoint(side, along - radius - 0.3, 0, 0);
        const [x1, , z1] = wallFacePoint(side, along + radius + 0.3, 0, 0.5);
        if (!context.isClear(rectOf(x0, z0, x1, z1))) continue;
        const housing = radius * 1.2;
        if (!context.mountOnWall(side, [along - housing, along + housing], [height - housing, height + housing]))
            continue;

        const center = wallFacePoint(side, along, height, 0);
        addFan(context, center, wallFaceNormal(side), {
            radius,
            reach: random.range(7, 9.5),
            candela: dressing.candela,
            tone: dressing.tone,
            phase: random.range(0, Math.PI * 2),
        });
        return;
    }
};

/** A point inside the water floor `region` with `half` to spare all round and clear of the `raised` floors, or none. */
const pointInWater = (
    context: ChunkContext,
    region: FloorRegion,
    raised: readonly FloorRegion[],
    random: SeededRandom,
    half: number,
): Vec2 | undefined => {
    for (let attempt = 0; attempt < 12; attempt++) {
        const point: Vec2 = [
            random.range(region.x0 + half, region.x1 - half),
            random.range(region.z0 + half, region.z1 - half),
        ];
        const corners: Vec2[] = [
            [point[0] - half, point[1] - half],
            [point[0] + half, point[1] + half],
            [point[0] - half, point[1] + half],
            [point[0] + half, point[1] - half],
        ];
        const onSteps = raised.some((step) => rectsOverlap(step, rectAround(point, half)));
        if (onSteps || context.isKeptClear(point, half * Math.SQRT2)) continue;
        if (corners.every((corner) => regionContains(region, corner))) return point;
    }
    return undefined;
};

/** A piece of `kind` standing on the floor of the room's widest pool. */
const placeInWater = (
    context: ChunkContext,
    random: SeededRandom,
    kinds: Partial<Record<PieceKind, number>>,
): boolean => {
    const [water] = [...context.waterFloors].sort(
        (a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0),
    );
    if (!water || water.x1 - water.x0 < 2 || water.z1 - water.z0 < 2) return false;

    const room = context.ceilingHeight - water.height - 0.2;
    const piece = pieceOf(context, random, random.weighted(kinds), room, worldConfig.waterLevel - water.height);
    if (!piece) return false;
    const raised = context.waterFloors.filter((floor) => floor.height > water.height);
    const position = pointInWater(context, water, raised, random, Math.max(...piece.half) + 0.2);
    if (!position) return false;

    piece.draw({ position, turns: randomTurns(random), elevation: water.height });
    context.addSight(position, Math.max(...piece.half));
    return true;
};

/** How deep water must stand for a toy to float on it rather than lie in a puddle. */
const floatingDepth = 0.25;

/**
 * Up to `most` toys left afloat on the room's pools, any way round, rocked a little by the water, and
 * kept off whatever already stands in it.
 */
const placeToys = (context: ChunkContext, random: SeededRandom, toys: NonNullable<Dressing['toys']>): void => {
    const waters = context.waterFloors.filter(
        (floor) =>
            worldConfig.waterLevel - floor.height > floatingDepth &&
            floor.x1 - floor.x0 > 1.2 &&
            floor.z1 - floor.z0 > 1.2,
    );
    if (!waters.length) return;

    const raised = context.waterFloors.filter((floor) => worldConfig.waterLevel - floor.height <= floatingDepth);
    const count = random.integer(1, toys.most);
    for (let index = 0; index < count; index++) {
        const toy = random.weighted(toys.kinds);
        const reach = poolToyReach[toy];
        const position = pointInWater(context, random.pick(waters), raised, random, reach + 0.1);
        if (!position) continue;
        if (
            context.sights.some(
                (sight) =>
                    Math.hypot(sight.position[0] - position[0], sight.position[1] - position[1]) <
                    sight.radius + reach + 0.2,
            )
        )
            continue;

        addPoolToy(
            context,
            {
                position,
                turns: randomTurns(random),
                elevation: worldConfig.waterLevel,
                pose: {
                    yaw: random.range(-Math.PI / 4, Math.PI / 4),
                    pitch: random.range(-0.06, 0.06),
                    roll: random.range(-0.06, 0.06),
                },
            },
            toy,
        );
    }
};

/** Dresses a finished room as its zone asks. Draws from its own random stream, so the room itself is untouched. */
export const dressRoom = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    if (coordinates.x === 0 && coordinates.z === 0) return;

    const fans = fanDressings[record.zone];
    const fanRandom = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'fans'));
    if (fans && fanRandom.chance(fans.chance)) placeFan(context, fanRandom, fans);
    const dressing = dressings[record.zone];
    if (!dressing) return;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'dressing'));
    if (dressing.inWater && context.waterFloors.length && random.chance(dressing.inWater.chance))
        placeInWater(context, random, dressing.inWater.kinds);
    if (dressing.art && random.chance(dressing.art.chance)) {
        let scale: ArtScale | undefined = random.weighted(dressing.art.scales);
        const options = { averted: random.chance(0.3), clearance: scale === 'small' ? 0.8 : 1.1 };
        // A piece with no room to stand gives way to the next size down.
        while (scale && !addArtwork(context, random, scale, options)) scale = smaller[scale];
    }
    if (dressing.furniture && random.chance(dressing.furniture.chance))
        furnishFreely(context, random, dressing.furniture.pool, random.integer(1, dressing.furniture.most), {
            neglected: dressing.furniture.neglected,
            clearance: 0.7,
        });
    if (dressing.tableau && random.chance(dressing.tableau)) addTableau(context, random);
    // From a stream of their own, so the rest of the dressing stays as it was.
    const toyRandom = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'toys'));
    if (dressing.toys && toyRandom.chance(dressing.toys.chance)) placeToys(context, toyRandom, dressing.toys);
};
