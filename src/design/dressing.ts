import type { ChunkContext } from '../construction/ChunkContext';
import { wallFaceNormal, wallFacePoint } from '../construction/edgeFrame';
import { addFan, type FanOptions } from '../construction/elements/fans';
import { addWallDecor, type WallDecor } from '../construction/elements/wallDecor';
import { addRug } from '../construction/props/homeFurniture';
import { addPoolToy, type PoolToy, poolToyReach } from '../construction/props/spaProps';
import { hash, SeededRandom } from '../shared/random';
import { rectAround, rectOf, rectsOverlap } from '../shared/rect';
import type { Vec2 } from '../types/geometry';
import { type FloorRegion, sides, type ZoneId } from '../types/world';
import { regionContains } from '../world/WorldPhysics';
import { claimFreeSpot, isSolidAt, randomTurns } from './archetypes/recipes';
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
    /** Odds of things hung on the room's solid walls, how many at most, and which. */
    wall?: { chance: number; most: number; kinds: Partial<Record<WallDecor, number>> };
    /** More furniture, each from a pool of its own, drawn from a stream of its own. */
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
    club: { art: { chance: 0.03, scales: { small: 1 } }, furniture: { chance: 0.07, pool: 'dumped', most: 1 } },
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

/** Hangings for the walls of kinds of place. */
const hangings = {
    bath: {
        mirror: 1,
        wallClock: 1,
        shelf: 1.5,
        poster: 0.8,
        plateRack: 0.3,
        coatHooks: 1.5,
        certificate: 0.4,
        blackboard: 0.3,
        sconce: 1,
        mountedFish: 0.2,
        shadowBox: 0.3,
        map: 0.2,
        antlers: 0.03,
    },
    sauna: {
        wallClock: 1,
        shelf: 1,
        coatHooks: 2,
        mountedFish: 0.3,
        antlers: 0.3,
        calendar: 0.5,
        sconce: 1,
        blackboard: 0.2,
        plateRack: 0.3,
    },
    office: {
        noticeBoard: 3,
        wallClock: 2,
        certificate: 2,
        extinguisher: 1.5,
        fuseBox: 0.6,
        calendar: 1,
        poster: 1,
        clockWall: 0.3,
        map: 0.5,
        mirror: 0.3,
        shelf: 0.5,
        coatHooks: 1,
        pegboard: 0.1,
        wallPhone: 0.4,
        antlers: 0.05,
    },
    works: {
        extinguisher: 3,
        fuseBox: 2,
        pegboard: 1.5,
        noticeBoard: 2,
        wallClock: 1,
        calendar: 1,
        poster: 1,
        map: 0.3,
        coatHooks: 1,
        shelf: 1,
        blackboard: 0.6,
        wallPhone: 1,
        sconce: 0.2,
    },
    hall: {
        poster: 3,
        wallClock: 1,
        extinguisher: 1.5,
        noticeBoard: 1.5,
        calendar: 0.5,
        wallPhone: 1,
        bunting: 1.2,
        blackboard: 0.4,
        fuseBox: 0.8,
        map: 0.4,
        mountedFish: 0.1,
    },
    grand: {
        mirror: 3,
        salonHang: 3,
        sconce: 3,
        antlers: 1,
        mountedFish: 0.4,
        map: 1,
        clockWall: 0.8,
        plateRack: 1,
        wallClock: 0.6,
        shadowBox: 0.8,
        certificate: 0.6,
        shelf: 0.8,
    },
    home: {
        mirror: 2,
        salonHang: 2,
        wallClock: 1.2,
        sconce: 2,
        map: 0.4,
        shelf: 0.9,
        certificate: 0.5,
        antlers: 0.3,
        mountedFish: 0.2,
        plateRack: 0.5,
        clockWall: 0.3,
        poster: 0.5,
        coatHooks: 0.8,
        wallPhone: 0.3,
        calendar: 0.4,
        shadowBox: 0.4,
    },
    store: {
        poster: 2,
        mirror: 2,
        wallClock: 1.5,
        salonHang: 2,
        shelf: 2,
        plateRack: 1,
        certificate: 0.5,
        calendar: 0.5,
        map: 0.6,
        clockWall: 1,
        antlers: 0.4,
        mountedFish: 0.3,
        shadowBox: 1,
        sconce: 1.5,
        noticeBoard: 0.3,
        blackboard: 1,
    },
    deep: {
        pegboard: 0.6,
        extinguisher: 1,
        fuseBox: 1.5,
        noticeBoard: 0.5,
        wallPhone: 0.5,
        poster: 0.3,
        wallClock: 0.4,
        sconce: 0.6,
        mountedFish: 0.2,
    },
} satisfies Record<string, Partial<Record<WallDecor, number>>>;

/**
 * What more each zone gets: art where it had none, things hung on the walls, furniture of kinds the rooms did
 * not choose, a rug, and now and then something the dream has got at. Folded into {@link dressings}.
 */
const additions: Partial<Record<ZoneId, Dressing>> = {
    spa: {
        wall: { chance: 0.3, most: 2, kinds: hangings.bath },
        pools: [
            { chance: 0.22, pool: 'greenery', most: 2 },
            { chance: 0.08, pool: 'dreamlike', most: 1 },
        ],
    },
    nightPools: {
        wall: { chance: 0.2, most: 2, kinds: hangings.bath },
        pools: [{ chance: 0.08, pool: 'dreamlike', most: 1 }],
    },
    poolrooms: {
        wall: { chance: 0.28, most: 2, kinds: hangings.bath },
        pools: [
            { chance: 0.2, pool: 'greenery', most: 2 },
            { chance: 0.1, pool: 'dreamlike', most: 1 },
        ],
    },
    sauna: {
        wall: { chance: 0.35, most: 2, kinds: hangings.sauna },
        pools: [{ chance: 0.12, pool: 'greenery', most: 1 }],
        rug: 0.1,
    },
    service: {
        wall: { chance: 0.55, most: 3, kinds: hangings.works },
        pools: [
            { chance: 0.5, pool: 'workshop', most: 3 },
            { chance: 0.06, pool: 'dreamlike', most: 1 },
        ],
    },
    arcade: {
        wall: { chance: 0.3, most: 2, kinds: hangings.hall },
        pools: [{ chance: 0.25, pool: 'hallway', most: 2 }],
    },
    club: {
        wall: { chance: 0.2, most: 2, kinds: hangings.hall },
        pools: [{ chance: 0.15, pool: 'hallway', most: 1 }],
    },
    parking: {
        wall: { chance: 0.35, most: 2, kinds: hangings.works },
        pools: [
            { chance: 0.2, pool: 'hallway', most: 2 },
            { chance: 0.1, pool: 'workshop', most: 1 },
        ],
    },
    street: { pools: [{ chance: 0.06, pool: 'dreamlike', most: 1, neglected: true }] },
    alley: { pools: [{ chance: 0.07, pool: 'dreamlike', most: 1, neglected: true }] },
    field: { pools: [{ chance: 0.09, pool: 'dreamlike', most: 1, neglected: true }] },
    desert: { pools: [{ chance: 0.07, pool: 'dreamlike', most: 1, neglected: true }] },
    forest: { pools: [{ chance: 0.06, pool: 'dreamlike', most: 1, neglected: true }] },
    canyon: { pools: [{ chance: 0.05, pool: 'dreamlike', most: 1, neglected: true }] },
    megablock: {
        pools: [
            { chance: 0.1, pool: 'hallway', most: 1, neglected: true },
            { chance: 0.05, pool: 'dreamlike', most: 1 },
        ],
    },
    sewer: {
        art: { chance: 0.05, scales: { small: 1 } },
        wall: { chance: 0.4, most: 2, kinds: hangings.deep },
        pools: [
            { chance: 0.15, pool: 'workshop', most: 1, neglected: true },
            { chance: 0.08, pool: 'dreamlike', most: 1, neglected: true },
        ],
    },
    cave: {
        pools: [
            { chance: 0.06, pool: 'dreamlike', most: 1, neglected: true },
            { chance: 0.05, pool: 'workshop', most: 1, neglected: true },
        ],
    },
    megastructure: {
        wall: { chance: 0.5, most: 3, kinds: hangings.works },
        pools: [
            { chance: 0.4, pool: 'workshop', most: 3 },
            { chance: 0.2, pool: 'hallway', most: 2 },
            { chance: 0.07, pool: 'dreamlike', most: 1 },
        ],
    },
    furnitureStore: {
        art: { chance: 0.2, scales: { small: 3, large: 1 } },
        wall: { chance: 0.55, most: 3, kinds: hangings.store },
        pools: [
            { chance: 0.5, pool: 'showroom', most: 2 },
            { chance: 0.25, pool: 'parlour', most: 2 },
            { chance: 0.2, pool: 'bedchamber', most: 2 },
            { chance: 0.15, pool: 'study', most: 1 },
            { chance: 0.1, pool: 'dreamlike', most: 1 },
        ],
        rug: 0.5,
    },
    office: {
        art: { chance: 0.12, scales: { small: 3, large: 1 } },
        wall: { chance: 0.5, most: 3, kinds: hangings.office },
        pools: [
            { chance: 0.3, pool: 'office', most: 2 },
            { chance: 0.25, pool: 'greenery', most: 2 },
            { chance: 0.12, pool: 'cloakroom', most: 1 },
            { chance: 0.1, pool: 'stacked', most: 1 },
            { chance: 0.05, pool: 'dreamlike', most: 1 },
        ],
        rug: 0.15,
    },
    hotel: {
        art: { chance: 0.3, scales: { small: 3, large: 1 } },
        wall: { chance: 0.5, most: 3, kinds: hangings.home },
        pools: [
            { chance: 0.3, pool: 'parlour', most: 2 },
            { chance: 0.15, pool: 'bedchamber', most: 1 },
            { chance: 0.15, pool: 'cloakroom', most: 1 },
            { chance: 0.2, pool: 'greenery', most: 2 },
            { chance: 0.08, pool: 'dreamlike', most: 1 },
        ],
        rug: 0.4,
    },
    palace: {
        art: { chance: 0.35, scales: { large: 2, small: 1, colossal: 0.4 } },
        wall: { chance: 0.5, most: 3, kinds: hangings.grand },
        pools: [
            { chance: 0.4, pool: 'parlour', most: 2 },
            { chance: 0.2, pool: 'study', most: 1 },
            { chance: 0.15, pool: 'greenery', most: 2 },
            { chance: 0.12, pool: 'dreamlike', most: 1 },
        ],
        rug: 0.5,
    },
    amberHalls: {
        wall: {
            chance: 0.3,
            most: 2,
            kinds: { sconce: 3, mirror: 2, map: 1, antlers: 0.6, salonHang: 1, wallClock: 0.5 },
        },
        pools: [
            { chance: 0.2, pool: 'parlour', most: 1 },
            { chance: 0.1, pool: 'dreamlike', most: 1 },
        ],
        rug: 0.3,
    },
    brutalist: {
        art: { chance: 0.15, scales: { small: 2, large: 1, colossal: 0.3 } },
        wall: {
            chance: 0.4,
            most: 2,
            kinds: {
                poster: 2,
                noticeBoard: 1.5,
                extinguisher: 1.5,
                wallClock: 1,
                fuseBox: 1,
                map: 0.5,
                blackboard: 0.6,
                shadowBox: 0.3,
                mountedFish: 0.1,
            },
        },
        pools: [
            { chance: 0.35, pool: 'hallway', most: 2 },
            { chance: 0.15, pool: 'study', most: 1 },
            { chance: 0.1, pool: 'dreamlike', most: 1 },
        ],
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

/** The wall of `context` the next hanging goes on: a solid stretch of an edge wall, or none. */
const hangOnWalls = (context: ChunkContext, random: SeededRandom, wall: NonNullable<Dressing['wall']>): void => {
    if (context.isOutdoor) return;
    const count = random.integer(1, wall.most);
    for (let hung = 0; hung < count; hung++) {
        const kind = random.weighted(wall.kinds);
        for (let attempt = 0; attempt < 6; attempt++) {
            const side = random.pick(sides);
            const along = random.range(1.4, context.size - 1.4);
            if (context.info.edges[side].shape.kind !== 'wall' && !isSolidAt(context, side, along, 1.1)) continue;
            if (addWallDecor(context, random, side, along, kind)) break;
        }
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

/**
 * What a zone gets beyond its older dressing (see {@link additions}). Every kind draws from a stream named for
 * it, so nothing here shifts the dressing above, nor the room itself.
 */
const [busyRoom, heavyRoom] = [16_000, 26_000];

const dressFurther = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    const more = additions[record.zone];
    if (!more) return;

    // A room already near its triangle budget takes less, or nothing.
    const triangles = context.mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);
    if (triangles > heavyRoom) return;
    const crowded = triangles > busyRoom;

    const stream = (name: string) =>
        new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, name));
    const artRandom = stream('art+');
    if (!crowded && more.art && artRandom.chance(more.art.chance)) {
        let scale: ArtScale | undefined = artRandom.weighted(more.art.scales);
        const options = { averted: artRandom.chance(0.3), clearance: scale === 'small' ? 0.8 : 1.1 };
        while (scale && !addArtwork(context, artRandom, scale, options)) scale = smaller[scale];
    }
    const wallRandom = stream('walls+');
    if (more.wall && wallRandom.chance(more.wall.chance)) hangOnWalls(context, wallRandom, more.wall);
    if (crowded) return;
    more.pools?.forEach((entry, index) => {
        const random = stream(`pool+${index}+${entry.pool}`);
        if (random.chance(entry.chance))
            furnishFreely(context, random, entry.pool, random.integer(1, entry.most), {
                neglected: entry.neglected,
                clearance: 0.7,
            });
    });
    const rugRandom = stream('rug+');
    if (more.rug && rugRandom.chance(more.rug)) layRug(context, rugRandom);
};

/** The furniture a zone is dressed with, if any. */
export const furniturePoolOf = (zone: ZoneId): FurnishingPool | undefined =>
    dressings[zone]?.furniture?.pool ?? additions[zone]?.pools?.[0]?.pool;

/** Dresses a finished room as its zone asks. Draws from its own random stream, so the room itself is untouched. */
export const dressRoom = (context: ChunkContext): void => {
    const { coordinates, worldSeed, record } = context.info;
    if (coordinates.x === 0 && coordinates.z === 0) return;

    const fans = fanDressings[record.zone];
    const fanRandom = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, record.variant, 'fans'));
    if (fans && fanRandom.chance(fans.chance)) placeFan(context, fanRandom, fans);
    const dressing = dressings[record.zone];
    if (!dressing) {
        dressFurther(context);
        return;
    }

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
    dressFurther(context);
};
