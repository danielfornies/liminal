import type { ChunkContext } from '../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { addFan, type FanOptions } from '../construction/elements/fans';
import { addRug } from '../construction/props/homeFurniture';
import { addPoolToy, type PoolToy, poolToyReach } from '../construction/props/spaProps';
import { distanceBetween } from '../shared/geometry';
import { lerp } from '../shared/math';
import { hash, SeededRandom } from '../shared/random';
import { rectAround, rectOf, rectsOverlap } from '../shared/rect';
import type { ChunkInfo } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { type FloorRegion, sides, type ZoneId } from '../types/world';
import { regionContains } from '../world/WorldPhysics';
import { claimFreeSpot, isSolidAt, randomTurns } from './archetypes/recipes';
import {
    type ArtScale,
    addArtwork,
    addTableau,
    type PieceKind,
    pieceOf,
    placePiece,
    tuckedBeast,
    wildBeast,
} from './artworks';
import { keepsToPlace } from './belongings';
import { hangCeilingPlant } from './ceilingPlant';
import { fullnessTraitsOf } from './fullness';
import { type FurnishingPool, furnishFreely, furnishingFrom } from './furnishings';
import { hangings, hangOnWalls, type WallDressing } from './hangings';
import { wingRandom, wingStrangeness } from './moods';
import { worldConfig } from './worldConfig';

/**
 * The last touches to a finished room, after its archetype and before anything strange: a statue in the
 * baths, a sofa put out on the street, a piano left in a field, a giant's head half sunk in the sand. A wing is
 * dressed with one thing only, the same in all its rooms, and many wings with nothing (see `fullness.ts`).
 * Zones that dress their own rooms (the hotel, the palace, the concrete halls, the offices) take nothing here
 * but, now and then, a ventilation fan with a lamp behind it.
 */

type Dressing = {
    /** Odds of a piece of art, and how big. */
    art?: { chance: number; scales: Partial<Record<ArtScale, number>> };
    /** Odds of a statue standing in the room's pool, up to its knees in the water. */
    inWater?: { chance: number; kinds: Partial<Record<PieceKind, number>> };
    /** Odds of a frozen moment: people cast at dinner, asleep, waiting. */
    tableau?: number;
    /** Odds of toys left floating in the pool, and how many at most. */
    toys?: { chance: number; most: number; kinds: Partial<Record<PoolToy, number>> };
    /** Odds of things hung on the room's solid walls (see `hangings.ts`). */
    wall?: WallDressing;
    /** Odds of furniture from each pool, and how many pieces at most. The first pool also furnishes the zone's daises. */
    pools?: { chance: number; pool: FurnishingPool; most: number; neglected?: boolean }[];
    /** Odds of a rug laid on the floor. */
    rug?: number;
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
        toys: { chance: 0.16, most: 2, kinds: { kickboard: 3, noodle: 2, ring: 1, ball: 0.5 } },
        wall: { chance: 0.3, most: 2, set: hangings.bath },
        pools: [
            { chance: 0.15, pool: 'baths', most: 1 },
            { chance: 0.22, pool: 'greenery', most: 2 },
            { chance: 0.08, pool: 'dreamlike', most: 1 },
        ],
    },
    nightPools: {
        inWater: { chance: 0.25, kinds: { statue: 3, veiled: 1.4, heroicStatue: 1 } },
        toys: { chance: 0.3, most: 2, kinds: { ring: 2, lilo: 1.5, ball: 1.5, noodle: 1, duck: 0.4 } },
        pools: [{ chance: 0.15, pool: 'poolside', most: 2 }],
    },
    // Nothing but tile and water, and what somebody left floating in it, or who.
    poolrooms: {
        inWater: { chance: 0.2, kinds: { statue: 1, veiled: 1.5, castPerson: 1 } },
        tableau: 0.05,
        toys: { chance: 0.35, most: 3, kinds: { ring: 2, ball: 2, lilo: 1, noodle: 1.5, kickboard: 1, duck: 0.8 } },
    },
    sauna: {
        art: { chance: 0.06, scales: { small: 1 } },
        wall: { chance: 0.35, most: 2, set: hangings.sauna },
        rug: 0.1,
        pools: [{ chance: 0.12, pool: 'greenery', most: 1 }],
    },
    service: {
        wall: { chance: 0.55, most: 3, set: hangings.works },
        pools: [
            { chance: 0.14, pool: 'baths', most: 2, neglected: true },
            { chance: 0.5, pool: 'workshop', most: 3 },
            { chance: 0.06, pool: 'dreamlike', most: 1 },
        ],
    },
    arcade: {
        art: { chance: 0.08, scales: { small: 1 } },
        wall: { chance: 0.3, most: 2, set: hangings.hall },
        pools: [
            { chance: 0.08, pool: 'dumped', most: 1 },
            { chance: 0.25, pool: 'hallway', most: 2 },
        ],
    },
    club: {
        art: { chance: 0.03, scales: { small: 1 } },
        wall: { chance: 0.2, most: 2, set: hangings.hall },
        pools: [
            { chance: 0.07, pool: 'dumped', most: 1 },
            { chance: 0.15, pool: 'hallway', most: 1 },
        ],
    },
    school: {
        art: { chance: 0.05, scales: { small: 2, large: 1 } },
        tableau: 0.02,
        wall: { chance: 0.65, most: 3, set: hangings.school },
        pools: [
            { chance: 0.25, pool: 'study', most: 1 },
            { chance: 0.2, pool: 'cloakroom', most: 1 },
            { chance: 0.15, pool: 'stacked', most: 1 },
            { chance: 0.12, pool: 'greenery', most: 1 },
            { chance: 0.05, pool: 'dreamlike', most: 1 },
        ],
    },
    // A gallery's art is hung and stood by its rooms; dressing adds one more piece now and then.
    gallery: {
        art: { chance: 0.3, scales: { small: 1, large: 2, colossal: 0.5 } },
        tableau: 0.03,
        wall: { chance: 0.3, most: 1, set: hangings.gallery },
        pools: [{ chance: 0.06, pool: 'dreamlike', most: 1 }],
    },
    parking: {
        art: { chance: 0.07, scales: { small: 1, large: 1 } },
        wall: { chance: 0.35, most: 2, set: hangings.works },
        pools: [
            { chance: 0.1, pool: 'dumped', most: 2, neglected: true },
            { chance: 0.2, pool: 'hallway', most: 2 },
            { chance: 0.1, pool: 'workshop', most: 1 },
        ],
    },
    street: {
        art: { chance: 0.22, scales: { small: 2, large: 2.5, colossal: 0.5 } },
        pools: [
            { chance: 0.14, pool: 'dumped', most: 2, neglected: true },
            { chance: 0.06, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    alley: {
        art: { chance: 0.07, scales: { small: 2, large: 1 } },
        pools: [
            { chance: 0.32, pool: 'dumped', most: 3, neglected: true },
            { chance: 0.07, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    // Open land and a long view: the art is as big as a house, or bigger.
    field: {
        art: { chance: 0.08, scales: { colossal: 1, monumental: 2 } },
        tableau: 0.07,
        pools: [
            { chance: 0.12, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.09, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    cornfield: {
        pools: [
            { chance: 0.08, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.09, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    backyards: {
        tableau: 0.04,
        pools: [
            { chance: 0.06, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.09, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    // Bare sand and a long view: at most one thing as big as a dune.
    desert: { art: { chance: 0.02, scales: { colossal: 1 } } },
    forest: {
        art: { chance: 0.16, scales: { large: 2, colossal: 1.5 } },
        tableau: 0.05,
        pools: [
            { chance: 0.1, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.06, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    winter: {
        art: { chance: 0.14, scales: { large: 2, colossal: 1.5 } },
        tableau: 0.05,
        pools: [
            { chance: 0.1, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.06, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    megastructure: {
        art: { chance: 0.12, scales: { large: 1, colossal: 3 } },
        wall: { chance: 0.5, most: 3, set: hangings.works },
        pools: [
            { chance: 0.4, pool: 'workshop', most: 3 },
            { chance: 0.2, pool: 'hallway', most: 2 },
            { chance: 0.07, pool: 'dreamlike', most: 1 },
        ],
    },
    mainframe: {
        wall: { chance: 0.35, most: 2, set: hangings.works },
        pools: [
            { chance: 0.3, pool: 'study', most: 2 },
            { chance: 0.15, pool: 'workshop', most: 1 },
            { chance: 0.07, pool: 'dreamlike', most: 1 },
        ],
    },
    works: {
        wall: { chance: 0.5, most: 3, set: hangings.works },
        pools: [
            { chance: 0.08, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.35, pool: 'workshop', most: 2 },
            { chance: 0.06, pool: 'dreamlike', most: 1 },
        ],
    },
    gasworks: {
        art: { chance: 0.08, scales: { large: 1, colossal: 2 } },
        tableau: 0.03,
        pools: [
            { chance: 0.1, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.06, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    // White statues standing among the flowers, now and then as big as the hill.
    meadow: { art: { chance: 0.14, scales: { large: 2, colossal: 1 } }, tableau: 0.03 },
    megablock: {
        art: { chance: 0.1, scales: { large: 1, colossal: 1 } },
        pools: [
            { chance: 0.18, pool: 'dumped', most: 2, neglected: true },
            { chance: 0.1, pool: 'hallway', most: 1, neglected: true },
            { chance: 0.05, pool: 'dreamlike', most: 1 },
        ],
    },
    sewer: {
        art: { chance: 0.05, scales: { small: 1 } },
        wall: { chance: 0.4, most: 2, set: hangings.deep },
        pools: [
            { chance: 0.08, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.15, pool: 'workshop', most: 1, neglected: true },
            { chance: 0.08, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    metro: {
        art: { chance: 0.05, scales: { small: 1 } },
        wall: { chance: 0.3, most: 1, set: hangings.deep },
        pools: [
            { chance: 0.12, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.05, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    // One piece in a hall built round it, as a collector shows the one thing worth owning.
    amberHalls: {
        art: { chance: 0.4, scales: { large: 2, colossal: 1.5 } },
        inWater: { chance: 0.3, kinds: { statue: 2, veiled: 1, heroicStatue: 1 } },
        wall: { chance: 0.3, most: 2, set: hangings.amber },
        rug: 0.3,
        pools: [
            { chance: 0.2, pool: 'parlour', most: 1 },
            { chance: 0.1, pool: 'dreamlike', most: 1 },
        ],
    },
    canyon: {
        art: { chance: 0.12, scales: { large: 1, colossal: 1.5 } },
        pools: [
            { chance: 0.06, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.05, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    cave: {
        art: { chance: 0.08, scales: { small: 1, large: 1 } },
        inWater: { chance: 0.15, kinds: { veiled: 1, statue: 1 } },
        pools: [
            { chance: 0.06, pool: 'dreamlike', most: 1, neglected: true },
            { chance: 0.05, pool: 'workshop', most: 1, neglected: true },
        ],
    },
    furnitureStore: {
        tableau: 0.07,
        art: { chance: 0.2, scales: { small: 3, large: 1 } },
        wall: { chance: 0.55, most: 3, set: hangings.store },
        rug: 0.5,
        pools: [
            { chance: 0.5, pool: 'showroom', most: 2 },
            { chance: 0.25, pool: 'parlour', most: 2 },
            { chance: 0.2, pool: 'bedchamber', most: 2 },
            { chance: 0.15, pool: 'study', most: 1 },
            { chance: 0.1, pool: 'dreamlike', most: 1 },
        ],
    },
    fair: {
        art: { chance: 0.1, scales: { large: 2, colossal: 1 } },
        tableau: 0.04,
        pools: [{ chance: 0.15, pool: 'dumped', most: 2, neglected: true }],
    },
    ghostPark: {
        art: { chance: 0.08, scales: { large: 2, colossal: 1 } },
        tableau: 0.03,
        pools: [{ chance: 0.12, pool: 'dumped', most: 2, neglected: true }],
    },
    nightFair: {
        art: { chance: 0.08, scales: { large: 2, colossal: 1 } },
        tableau: 0.05,
        pools: [{ chance: 0.1, pool: 'dumped', most: 1 }],
    },
    fairHall: {
        art: { chance: 0.1, scales: { large: 1, colossal: 2 } },
        tableau: 0.05,
        pools: [{ chance: 0.1, pool: 'dumped', most: 1 }],
    },
    winterGarden: {
        art: { chance: 0.1, scales: { large: 2, colossal: 1 } },
        tableau: 0.03,
    },
    // The gardens are their own art: nothing is set down in them but a frozen moment, very rarely.
    japaneseGarden: { tableau: 0.02 },
    office: {
        art: { chance: 0.12, scales: { small: 3, large: 1 } },
        wall: { chance: 0.5, most: 3, set: hangings.office },
        rug: 0.15,
        pools: [
            { chance: 0.3, pool: 'office', most: 2 },
            { chance: 0.25, pool: 'greenery', most: 2 },
            { chance: 0.12, pool: 'cloakroom', most: 1 },
            { chance: 0.1, pool: 'stacked', most: 1 },
            { chance: 0.05, pool: 'dreamlike', most: 1 },
        ],
    },
    hotel: {
        art: { chance: 0.3, scales: { small: 3, large: 1 } },
        wall: { chance: 0.5, most: 3, set: hangings.home },
        rug: 0.4,
        pools: [
            { chance: 0.3, pool: 'parlour', most: 2 },
            { chance: 0.15, pool: 'bedchamber', most: 1 },
            { chance: 0.15, pool: 'cloakroom', most: 1 },
            { chance: 0.2, pool: 'greenery', most: 2 },
            { chance: 0.08, pool: 'dreamlike', most: 1 },
        ],
    },
    palace: {
        art: { chance: 0.35, scales: { large: 2, small: 1, colossal: 0.4 } },
        wall: { chance: 0.5, most: 3, set: hangings.grand },
        rug: 0.5,
        pools: [
            { chance: 0.4, pool: 'parlour', most: 2 },
            { chance: 0.2, pool: 'study', most: 1 },
            { chance: 0.15, pool: 'greenery', most: 2 },
            { chance: 0.12, pool: 'dreamlike', most: 1 },
        ],
    },
    brutalist: {
        art: { chance: 0.15, scales: { small: 2, large: 1, colossal: 0.3 } },
        wall: { chance: 0.4, most: 2, set: hangings.concrete },
        pools: [
            { chance: 0.35, pool: 'hallway', most: 2 },
            { chance: 0.15, pool: 'study', most: 1 },
            { chance: 0.1, pool: 'dreamlike', most: 1 },
        ],
    },
};

/** What the places people pass through are dressed with in worlds where things keep to their places (`belongings.ts`). */
const suitedDressings: Partial<Record<ZoneId, Dressing>> = {
    mall: {
        tableau: 0.05,
        pools: [{ chance: 0.16, pool: 'waiting', most: 1, neglected: true }],
    },
    airport: {
        tableau: 0.05,
        pools: [{ chance: 0.3, pool: 'waiting', most: 2 }],
    },
    metro: {
        tableau: 0.03,
        wall: { chance: 0.3, most: 1, set: hangings.deep },
        pools: [{ chance: 0.18, pool: 'waiting', most: 1, neglected: true }],
    },
    viaduct: { pools: [{ chance: 0.05, pool: 'waiting', most: 1, neglected: true }] },
    parking: {
        wall: { chance: 0.35, most: 2, set: hangings.works },
        pools: [
            { chance: 0.1, pool: 'dumped', most: 1, neglected: true },
            { chance: 0.14, pool: 'waiting', most: 1, neglected: true },
            { chance: 0.1, pool: 'workshop', most: 1 },
        ],
    },
};

/** What a room may be dressed with, by where it is. */
const dressingOf = (info: ChunkInfo): Dressing | undefined =>
    (keepsToPlace(info) ? suitedDressings[info.record.zone] : undefined) ?? dressings[info.record.zone];

/** Odds of a ventilation fan on a wall with a lamp shining through it, the lamp's colour and strength. */
type FanDressing = { chance: number; tone: FanOptions['tone']; candela: number };

const fanDressings: Partial<Record<ZoneId, FanDressing>> = {
    service: { chance: 0.4, tone: 'warm', candela: 64 },
    parking: { chance: 0.3, tone: 'cold', candela: 72 },
    megastructure: { chance: 0.4, tone: 'warm', candela: 88 },
    mainframe: { chance: 0.3, tone: 'cold', candela: 56 },
    works: { chance: 0.4, tone: 'warm', candela: 88 },
    sewer: { chance: 0.25, tone: 'warm', candela: 56 },
    metro: { chance: 0.3, tone: 'cold', candela: 64 },
    brutalist: { chance: 0.22, tone: 'cold', candela: 80 },
    alley: { chance: 0.3, tone: 'warm', candela: 56 },
    sauna: { chance: 0.12, tone: 'warm', candela: 40 },
    office: { chance: 0.06, tone: 'cold', candela: 48 },
    school: { chance: 0.05, tone: 'cold', candela: 48 },
    arcade: { chance: 0.1, tone: 'cold', candela: 48 },
    fairHall: { chance: 0.25, tone: 'warm', candela: 80 },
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
        if (context.edgeKind(side) !== 'wall' && !isSolidAt(context, side, along, radius + 0.8)) continue;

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
    context.addSight(position, Math.max(...piece.half), piece.tone, piece.motif);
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
        if (context.sights.some((sight) => distanceBetween(position, sight.position) < sight.radius + reach + 0.2))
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
        context.addLesserSight(position, reach, 'nostalgic');
    }
};

/** A rug on the floor somewhere clear, turned to the room. */
const layRug = (context: ChunkContext, random: SeededRandom): void => {
    if (context.isOutdoor || context.waterFloors.length) return;
    const size: Vec2 = [random.range(1.5, 3.2), random.range(1, 2.2)];
    const turns = randomTurns(random);
    const half: Vec2 = turns % 2 ? [size[1] / 2, size[0] / 2] : [size[0] / 2, size[1] / 2];
    const position = claimFreeSpot(context, random, half, { clearance: 0.1, margin: 0.8 });
    if (!position) return;
    addRug(context, { position, turns, elevation: 0 }, size);
};

/** One way of dressing a room, and how often the zone would have it. A `dreamt` one belongs to the further reaches. */
type Theme = {
    name: string;
    chance: number;
    dreamt: boolean;
    dress: (context: ChunkContext, random: SeededRandom) => void;
};

type Dress = Theme['dress'];

/** The theme of `name`, if the zone has any odds of it. */
const theme = (name: string, chance: number | undefined, dress: Dress, dreamt = false): Theme[] =>
    chance ? [{ name, chance, dreamt, dress }] : [];

/** Everything a zone may be dressed with. */
const themesOf = ({ art, inWater, toys, tableau, wall, pools = [], rug }: Dressing): Theme[] => [
    ...theme('art', art?.chance, standArt(art?.scales ?? {})),
    ...theme(
        'inWater',
        inWater?.chance,
        (context, random) => placeInWater(context, random, inWater?.kinds ?? {}),
        true,
    ),
    ...theme('toys', toys?.chance, (context, random) => toys && placeToys(context, random, toys)),
    ...theme('tableau', tableau, setTableau, true),
    ...theme('wall', wall?.chance, (context, random) => wall && hangOnWalls(context, random, wall)),
    ...pools.flatMap((entry) => theme(entry.pool, entry.chance, furnishAlike(entry), entry.pool === 'dreamlike')),
    ...theme('rug', rug, layRug),
];

/** The same work of art as in every other room of the wing, turned its own way; a smaller one where it has no room. */
const standArt =
    (scales: Partial<Record<ArtScale, number>>): Dress =>
    (context, random) => {
        let scale: ArtScale | undefined = wingRandom(context.info, 'artScale').weighted(scales);
        const options = { averted: random.chance(0.3), alike: () => wingRandom(context.info, 'art') };
        while (scale && !addArtwork(context, random, scale, { ...options, clearance: scale === 'small' ? 0.8 : 1.1 }))
            scale = smaller[scale];
    };

const setTableau: Dress = (context, random) => {
    const claimed = context.placement.taken;
    if (addTableau(context, random)) context.addLesserSightOverClaims(claimed, 'sombre');
};

/** The same piece of furniture as in every other room of the wing, or a row of it. */
const furnishAlike =
    ({ pool, most, neglected }: NonNullable<Dressing['pools']>[number]): Dress =>
    (context, random) => {
        const only = furnishingFrom(wingRandom(context.info, 'furnishing'), pool);
        furnishFreely(context, random, pool, random.integer(1, most), { neglected, clearance: 0.7, only });
    };

/** How much likelier a wing is to be given to a dreamt theme, where nothing has come loose and where all has. */
const dreamtLean: Vec2 = [0.4, 3];

/**
 * The one thing a wing is dressed with, carried through all its rooms, and the odds that a room has it: all its
 * zone's odds together, so a place that is dressed often still is, but never with two things at once.
 */
export const wingTheme = (info: ChunkInfo): Theme | undefined => {
    const dressing = dressingOf(info);
    if (!dressing) return undefined;

    const themes = themesOf(dressing);
    const lean = lerp(...dreamtLean, wingStrangeness(info));
    const odds = Object.fromEntries(themes.map(({ name, chance, dreamt }) => [name, chance * (dreamt ? lean : 1)]));
    const name = wingRandom(info, 'theme').weighted(odds);
    const chosen = themes.find((each) => each.name === name);
    return chosen && { ...chosen, chance: themes.reduce((sum, { chance }) => sum + chance, 0) };
};

/** Under a roof, a room that already draws this many triangles is dressed no further. */
const heavyRoom = 26_000;

/** The most rooms of a wing its theme ever turns up in, so there is always one without. */
const mostDressed = 0.8;

/** Odds that a room in each kind of open country, or under the ground, has an animal in stone or bronze standing about in it. */
const beastOdds: Partial<Record<ZoneId, number>> = {
    forest: 0.3,
    meadow: 0.2,
    cliffTerraces: 0.16,
    field: 0.1,
    cornfield: 0.06,
    backyards: 0.04,
    canyon: 0.24,
    winter: 0.2,
    gasworks: 0.06,
    cave: 0.3,
    cemetery: 0.22,
    ghostPark: 0.25,
};

/** Whether an animal would be one too many: the room is spoken for, or has one already. */
const takesNoBeast = ({ isSpokenFor, sights }: ChunkContext): boolean =>
    isSpokenFor || sights.some(({ motif }) => motif?.kind === 'animal');

/** What a room may already draw, in triangles, and still take an animal: well short of what a chunk may cost. */
const roomForBeast = 62_000;

/**
 * Lets an animal of the open country into a room that has none, now and then, on a stream of its own. It goes down
 * after the dressing and before the ground cover, so grass grows round its feet.
 */
export const letBeastIn = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'beast'));
    const odds = (beastOdds[record.zone] ?? 0) * fullnessTraitsOf(context.info).dressing;
    if (!random.chance(odds) || context.mesh.layoutTriangles > roomForBeast) return;
    if (takesNoBeast(context)) return;

    for (let attempt = 0; attempt < 2; attempt++) {
        const piece = wildBeast(context, random);
        if (piece && placePiece(context, random, piece, { clearance: 0.8, margin: 0.4 })) return;
    }
    // Where trees or rock stand too close for that, a smaller one stands among them, off the ways kept clear.
    for (let attempt = 0; attempt < 4; attempt++) {
        const piece = tuckedBeast(context, random);
        if (piece && placePiece(context, random, piece, { clearance: 0.3, margin: 0.3, attempts: 120 })) return;
    }
};

/** The furniture a room's daises may hold, if its zone has any and its wing is not bare. */
export const furniturePoolOf = (info: ChunkInfo): FurnishingPool | undefined =>
    fullnessTraitsOf(info).dressing > 0 ? dressingOf(info)?.pools?.[0]?.pool : undefined;

/**
 * Dresses a finished room with what its wing is dressed with, as often as its wing is full (`fullness.ts`). Draws
 * from its own random stream, so the room itself is untouched.
 */
export const dressRoom = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    if (coordinates.x === 0 && coordinates.z === 0) return;
    if (context.isSpokenFor) return;

    const stream = (name: string) =>
        new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, name));
    hangCeilingPlant(context);
    const fans = fanDressings[record.zone];
    const fanRandom = stream('fans');
    if (fans && fanRandom.chance(fans.chance)) placeFan(context, fanRandom, fans);

    const chosen = wingTheme(context.info);
    if (!chosen || (!context.isOutdoor && context.mesh.layoutTriangles > heavyRoom)) return;
    const random = stream('dressing');
    const odds = chosen.chance * fullnessTraitsOf(context.info).dressing;
    if (random.chance(Math.min(mostDressed, odds))) chosen.dress(context, random);
};
