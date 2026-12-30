import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { patchBesidePlazas } from './blockPlan';
import { buildingAt, cityGridConfig } from './cityGrid';
import {
    type JourneyEdition,
    laysCliffs,
    laysCourts,
    laysFactories,
    laysFairHalls,
    laysFarmhouses,
    laysHomes,
    laysLoneHalls,
    laysMachineHalls,
    laysMixedDistricts,
    laysOpenWorks,
    laysOutposts,
    laysTenementsInTheRain,
    laysWideYards,
    laysYards,
} from './journey';
import type { EdgeOdds } from './worldConfig';

/** How the blocks of one place are laid out within another. */
type BlockPlan =
    | {
          /**
           * Scattered: the district is cut into precincts, and most hold one block of two rooms or four, with a row and a
           * column of the place round it always left between that block and the next.
           */
          kind: 'scattered';
          /** Chunks along a precinct, and the share of precincts that hold a block. */
          precinct: number;
          share: number;
          /** The odds of each shape of block. */
          shapes: { square: number; wide: number; deep: number };
          /** The names its random streams go by. */
          streams: { row: string; block: string; shape: string };
          /** The share of precincts that are one thing from side to side, and whether that is the block or the place round it. */
          whole?: { share: number; of: 'block' | 'host' };
      }
    /** The blocks of the street grid, a street on all four sides of each, `share` of them built (`cityGrid.ts`). */
    | { kind: 'behindStreets'; share: number }
    /** Patches of the neon rain two chunks square, never on a plaza (`blockPlan.ts`). */
    | { kind: 'besidePlazas'; share: number };

/**
 * Places that stand in blocks within another place, so that a walk goes in under a roof and out again several times,
 * and the two are one place to whoever walks them.
 */
export type Precincts = {
    /** What a block may hold in each place, and the odds of each. */
    blocks: Partial<Record<ZoneId, Partial<Record<ZoneId, number>>>>;
    plan: BlockPlan;
    /** The name of the random stream that says what a block holds. */
    stream: string;
    /** The ways between a block and what stands round it, where they are not those the two places have anywhere. */
    ways?: EdgeOdds;
    /** The ways into a block of one place alone, where they are not the `ways` of the rest. */
    waysInto?: Partial<Record<ZoneId, EdgeOdds>>;
    /** Whether a block stands at the level of whatever is round it, rather than on the land. */
    onItsHost?: true;
    /** How many chunks from the bedroom the first may stand, where they may come closer to it than a pocket does. */
    from?: number;
    /** Whether worlds planned by an edition have them. */
    laidBy: (edition: JourneyEdition) => boolean;
};

/** How great buildings stand by themselves in the wild, whatever they are. */
const outposts = {
    plan: {
        kind: 'scattered',
        precinct: 5,
        share: 0.6,
        shapes: { square: 2, wide: 1, deep: 1 },
        streams: { row: 'outpostRow', block: 'outpostBlock', shape: 'outpostShape' },
    },
    stream: 'outpostKind',
    ways: { door: 0.62, wide: 0.1, wall: 0.28 },
} as const satisfies Partial<Precincts>;

/** What the blocks of the night city hold where there are no flats in them. */
const nightCity = {
    /** What stands behind the night streets: a building to a block, gone into from one street and out of on the next. */
    city: {
        blocks: { street: { parking: 1.4, arcade: 1, furnitureStore: 0.9, club: 0.8, hotel: 0.6 } },
        plan: { kind: 'behindStreets', share: cityGridConfig.buildingShare },
        stream: 'buildingKind',
        ways: { door: 0.55, wide: 0.27, wall: 0.18 },
        onItsHost: true,
        laidBy: laysMixedDistricts,
    },
    /** The backs of clubs, arcades and car parks, among the alleys. */
    alleys: {
        blocks: { alley: { parking: 1, arcade: 1, club: 1.2 } },
        plan: {
            kind: 'scattered',
            precinct: 3,
            share: 0.6,
            shapes: { square: 1, wide: 2, deep: 2 },
            streams: { row: 'alleyRow', block: 'alleyBlock', shape: 'alleyShape' },
        },
        stream: 'alleyKind',
        ways: { door: 0.65, wide: 0.15, wall: 0.2 },
        onItsHost: true,
        laidBy: laysMixedDistricts,
    },
    /** The inside of the blocks in the neon rain: car parks, arcades, clubs, and halls as big as the block. */
    rain: {
        blocks: { megablock: { megastructure: 2, parking: 0.8, club: 0.8, arcade: 0.8 } },
        plan: { kind: 'besidePlazas', share: 0.4 },
        stream: 'rainKind',
        ways: { door: 0.3, wide: 0.55, wall: 0.15 },
        onItsHost: true,
        laidBy: laysMixedDistricts,
    },
} as const satisfies Record<string, Precincts>;

/** Sets that a later one is made from. */
const earlier = {
    /** Factories standing in the burning yards, and yards open to the smoke in the middle of the works. */
    factories: {
        blocks: { gasworks: { works: 1 }, works: { gasworks: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 3,
            share: 0.92,
            shapes: { square: 3, wide: 1, deep: 1 },
            streams: { row: 'plantRow', block: 'plantBlock', shape: 'plantShape' },
        },
        stream: 'plantKind',
        laidBy: laysFactories,
    },
    /** A furniture store with nothing round it but corn, and a block of offices on a green hill. */
    strays: {
        blocks: { cornfield: { furnitureStore: 1 }, downs: { office: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 5,
            share: 0.5,
            shapes: { square: 2, wide: 1, deep: 1 },
            streams: { row: 'strayRow', block: 'strayBlock', shape: 'strayShape' },
        },
        stream: 'strayKind',
        ways: { door: 0.66, wide: 0.08, wall: 0.26 },
        laidBy: laysHomes,
    },
} as const satisfies Record<string, Precincts>;

/** Courts of the megastructure open to the rain, with streets of their own at the bottom. */
const rainCourts = {
    blocks: { megastructure: { megablock: 1 } },
    plan: {
        kind: 'scattered',
        precinct: 3,
        share: 0.5,
        shapes: { square: 2, wide: 1, deep: 1 },
        streams: { row: 'courtRow', block: 'courtBlock', shape: 'courtShape' },
    },
    stream: 'courtKind',
    ways: { door: 0.2, wide: 0.65, wall: 0.15 },
    onItsHost: true,
    laidBy: laysMixedDistricts,
} as const satisfies Precincts;

/** The way out of the dark, or the rain, in among the machines: a door, more often than not. */
const intoTheMachines = { mainframe: { door: 0.64, wide: 0.2, wall: 0.16 } } as const satisfies Precincts['waysInto'];

/** The share of the precincts of the works whose yard lies open (`openYards.ts`). */
export const openShare = 0.4;

/** The yards and the factories of the works from close by the bedroom on. */
const openWorks = {
    /** Yards open to the smoke in every part of the works, from close by the bedroom on; before that, see `factories`. */
    worksYards: {
        ...earlier.factories,
        blocks: { works: { gasworks: 1 } },
        plan: { ...earlier.factories.plan, share: 1, shapes: { square: 1, wide: 0, deep: 0 } },
        from: 3,
        laidBy: laysOpenWorks,
    },
    /** Factories in the burning yards, likewise from close by the bedroom on. */
    yardFactories: {
        ...earlier.factories,
        blocks: { gasworks: { works: 1 } },
        from: 3,
        laidBy: laysOpenWorks,
    },
} as const satisfies Record<string, Precincts>;

export const precincts = {
    /** The convent on the cliffs, in its terraces: a wing of the hotel, the baths under it or its church, gone into and out of again. */
    convent: {
        blocks: { cliffTerraces: { hotel: 1.3, spa: 1.1, cathedral: 0.9 } },
        plan: {
            kind: 'scattered',
            precinct: 4,
            share: 0.8,
            shapes: { square: 1.4, wide: 1, deep: 1 },
            streams: { row: 'conventRow', block: 'conventBlock', shape: 'conventShape' },
        },
        stream: 'conventKind',
        // It is gone in and out of all day, by a door or an arch with nothing in it. The church keeps its door shut to the sun.
        ways: { door: 0.42, wide: 0.42, wall: 0.16 },
        waysInto: { cathedral: { door: 0.62, wide: 0.2, wall: 0.18 } },
        from: 3,
        laidBy: laysCliffs,
    },
    /** The halls standing in the fairs: off the midway under a roof, and out on the far side. */
    fairs: {
        blocks: {
            ghostPark: { winterGarden: 1 },
            fair: { fairHall: 1 },
            nightFair: { fairHall: 1 },
        },
        plan: {
            kind: 'scattered',
            precinct: 3,
            share: 0.65,
            shapes: { square: 1, wide: 2, deep: 2 },
            streams: { row: 'fairRow', block: 'fairHall', shape: 'fairShape' },
        },
        stream: 'fairKind',
        laidBy: laysFairHalls,
    },
    /** Glasshouses standing in the Japanese gardens, a way in on every side. */
    gardens: {
        blocks: { japaneseGarden: { winterGarden: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 3,
            share: 0.5,
            shapes: { square: 1, wide: 1, deep: 1 },
            streams: { row: 'gardenRow', block: 'gardenHouse', shape: 'gardenShape' },
        },
        stream: 'gardenKind',
        laidBy: () => true,
    },
    /** As `worksYards`, some of them taking the whole of their precinct, so that there is a sky over them. */
    wideYards: {
        ...openWorks.worksYards,
        plan: { ...openWorks.worksYards.plan, whole: { share: openShare, of: 'block' } },
        laidBy: laysWideYards,
    },
    /** Factories in the burning yards, but for the precincts left open. */
    wideYardFactories: {
        ...openWorks.yardFactories,
        plan: { ...openWorks.yardFactories.plan, whole: { share: openShare, of: 'host' } },
        laidBy: laysWideYards,
    },
    ...openWorks,
    factories: earlier.factories,
    /** Flats behind the night streets, in most of the blocks; before there were any, see `city`. */
    streetHomes: {
        ...nightCity.city,
        blocks: { street: { ...nightCity.city.blocks.street, flats: 2 } },
        laidBy: laysHomes,
    },
    /** Flats among the alleys, their stairs in from the back; before there were any, see `alleys`. */
    alleyHomes: {
        ...nightCity.alleys,
        blocks: { alley: { ...nightCity.alleys.blocks.alley, flats: 2 } },
        laidBy: laysHomes,
    },
    /** Old flats nobody pulled down when the blocks of the neon rain went up round them; before and since, see `rain`. */
    rainHomes: {
        ...nightCity.rain,
        blocks: { megablock: { ...nightCity.rain.blocks.megablock, flats: 1 } },
        laidBy: laysTenementsInTheRain,
    },
    /** As `rain`, with the machines that run the city behind some of its fronts. */
    rainMachines: {
        ...nightCity.rain,
        blocks: { megablock: { ...nightCity.rain.blocks.megablock, mainframe: 1.3 } },
        waysInto: intoTheMachines,
        laidBy: laysMachineHalls,
    },
    ...nightCity,
    /** Blocks of flats standing by themselves in the waste ground, the rest of their estate never built. */
    panelBlocks: {
        blocks: { field: { flats: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 4,
            share: 0.5,
            shapes: { square: 1, wide: 1, deep: 1 },
            streams: { row: 'panelRow', block: 'panelBlock', shape: 'panelShape' },
        },
        stream: 'panelKind',
        ways: { door: 0.68, wide: 0.08, wall: 0.24 },
        laidBy: laysHomes,
    },
    /** Empty houses in rows between the back gardens: in at a kitchen door, through, and out into the next garden. */
    houseRows: {
        blocks: { backyards: { houses: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 3,
            share: 0.65,
            shapes: { square: 0, wide: 1, deep: 1 },
            streams: { row: 'terraceRow', block: 'terraceBlock', shape: 'terraceShape' },
        },
        stream: 'terraceKind',
        ways: { door: 0.68, wide: 0.12, wall: 0.2 },
        laidBy: laysHomes,
    },
    /** As `courts`, and blocks of the mainframe shut in the dark halls: low, bright and humming. */
    machineCourts: {
        ...rainCourts,
        blocks: { megastructure: { megablock: 1, mainframe: 1.3 } },
        waysInto: intoTheMachines,
        laidBy: laysMachineHalls,
    },
    courts: rainCourts,
    /** A cloister, or a graveyard, in the middle of the great church; before there were cloisters, see `churchyards`. */
    cloisters: {
        blocks: { cathedral: { courtyard: 1.4, cemetery: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 4,
            share: 0.7,
            shapes: { square: 1, wide: 0, deep: 0 },
            streams: { row: 'cloisterRow', block: 'cloisterBlock', shape: 'cloisterShape' },
        },
        stream: 'cloisterKind',
        ways: { door: 0.5, wide: 0.36, wall: 0.14 },
        onItsHost: true,
        laidBy: laysCourts,
    },
    /** Courts open to the sky in the middle of the great buildings, their own windows on all four sides. */
    innerCourts: {
        blocks: {
            school: { courtyard: 1 },
            hotel: { courtyard: 1 },
            palace: { courtyard: 1 },
            gallery: { courtyard: 1 },
            office: { courtyard: 1 },
        },
        plan: {
            kind: 'scattered',
            precinct: 4,
            share: 0.62,
            shapes: { square: 1, wide: 0, deep: 0 },
            streams: { row: 'innerRow', block: 'innerBlock', shape: 'innerShape' },
        },
        stream: 'innerKind',
        ways: { door: 0.5, wide: 0.36, wall: 0.14 },
        onItsHost: true,
        laidBy: laysCourts,
    },
    /** A lake held up between walls in the middle of the concrete halls, and the open sky in the middle of the white tiles. */
    lakes: {
        blocks: { brutalist: { courtyard: 1 }, poolrooms: { courtyard: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 4,
            share: 0.62,
            shapes: { square: 1, wide: 0, deep: 0 },
            streams: { row: 'lakeRow', block: 'lakeBlock', shape: 'lakeShape' },
        },
        stream: 'lakeKind',
        ways: { door: 0.3, wide: 0.6, wall: 0.1 },
        onItsHost: true,
        laidBy: laysHomes,
    },
    /** Where the long indoor runs come out under the sky: decks of car parks, yards behind clubs, gardens in stores, open channels. */
    yards: {
        blocks: {
            parking: { courtyard: 1 },
            club: { courtyard: 1 },
            arcade: { courtyard: 1 },
            furnitureStore: { courtyard: 1 },
            sewer: { courtyard: 1 },
        },
        plan: {
            kind: 'scattered',
            precinct: 4,
            share: 0.8,
            shapes: { square: 1, wide: 0, deep: 0 },
            streams: { row: 'yardRow', block: 'yardBlock', shape: 'yardShape' },
        },
        stream: 'yardKind',
        ways: { door: 0.4, wide: 0.5, wall: 0.1 },
        onItsHost: true,
        laidBy: laysYards,
    },
    /** A spring open to the sky in the middle of the baths. */
    springs: {
        blocks: { spa: { courtyard: 1 }, nightPools: { courtyard: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 5,
            share: 0.6,
            shapes: { square: 1, wide: 0, deep: 0 },
            streams: { row: 'springRow', block: 'springBlock', shape: 'springShape' },
        },
        stream: 'springKind',
        ways: { door: 0.4, wide: 0.46, wall: 0.14 },
        onItsHost: true,
        laidBy: laysOutposts,
    },
    /** Churches standing in their graveyards, and graveyards in the middle of the great church. */
    churchyards: {
        blocks: { cemetery: { cathedral: 1 }, cathedral: { cemetery: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 3,
            share: 0.55,
            shapes: { square: 1, wide: 1, deep: 1 },
            streams: { row: 'churchRow', block: 'churchBlock', shape: 'churchShape' },
        },
        stream: 'churchKind',
        laidBy: laysMixedDistricts,
    },
    /** Caves through the walls of the canyons, in at one and out at the next. */
    hollows: {
        blocks: { canyon: { cave: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 3,
            share: 0.6,
            shapes: { square: 1, wide: 2, deep: 2 },
            streams: { row: 'hollowRow', block: 'hollowBlock', shape: 'hollowShape' },
        },
        stream: 'hollowKind',
        laidBy: laysMixedDistricts,
    },
    /** Great buildings by themselves in the snow: a hotel snowed in, or a bath house. */
    outposts: { ...outposts, blocks: { winter: { hotel: 1, sauna: 0.7 } }, laidBy: laysOutposts },
    /** Halls of stone among the dunes. */
    halls: {
        ...outposts,
        blocks: { desert: { amberHalls: 1 } },
        laidBy: (edition) => laysOutposts(edition) && !laysLoneHalls(edition),
    },
    /** As `halls`, a long way apart: one is come upon in a desert, seldom two. */
    loneHalls: {
        ...outposts,
        blocks: { desert: { amberHalls: 1 } },
        plan: { ...outposts.plan, precinct: 9, share: 0.7 },
        laidBy: laysLoneHalls,
    },
    /** As `strays`, with a terrace of empty houses here and there in the corn: in at a door, through, and out into the rows again. */
    farmhouses: {
        ...earlier.strays,
        blocks: { ...earlier.strays.blocks, cornfield: { furnitureStore: 1, houses: 2.5 } },
        plan: { ...earlier.strays.plan, precinct: 4, share: 0.6 },
        laidBy: laysFarmhouses,
    },
    strays: earlier.strays,
    /** A glasshouse by itself in the dark of the woods, still lit and warm. */
    hothouses: {
        blocks: { forest: { winterGarden: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 5,
            share: 0.55,
            shapes: { square: 1, wide: 1.5, deep: 1.5 },
            streams: { row: 'hothouseRow', block: 'hothouseBlock', shape: 'hothouseShape' },
        },
        stream: 'hothouseKind',
        ways: { door: 0.66, wide: 0.08, wall: 0.26 },
        laidBy: laysHomes,
    },
    /** A bath house out in the snow, its stoves lit; since there are hotels out there too, see `outposts`. */
    bathHouses: {
        blocks: { winter: { sauna: 1 } },
        plan: {
            kind: 'scattered',
            precinct: 4,
            share: 0.35,
            shapes: { square: 0, wide: 1, deep: 1 },
            streams: { row: 'bathRow', block: 'bathBlock', shape: 'bathShape' },
        },
        stream: 'bathKind',
        laidBy: laysMixedDistricts,
    },
} as const satisfies Record<string, Precincts>;

const everyPrecinct = Object.values<Precincts>(precincts);

/** The precincts places of `zone` are cut into, in worlds planned by `edition`, if any. */
export const precinctsOf = (zone: ZoneId, edition: JourneyEdition): Precincts | undefined =>
    everyPrecinct.find(({ blocks, laidBy }) => blocks[zone] && laidBy(edition));

/** The precincts a block of `zone` may stand in, in worlds planned by `edition`. */
export const precinctsHolding = (zone: ZoneId, edition: JourneyEdition): Precincts[] =>
    everyPrecinct.filter(({ blocks, laidBy }) => laidBy(edition) && Object.values(blocks).some((odds) => odds[zone]));

/** The ways between a place and the blocks standing in it, where the two of them have ways of their own. */
export const waysBetween = (a: ZoneId, b: ZoneId, edition: JourneyEdition): EdgeOdds | undefined => {
    const set = everyPrecinct.find(({ blocks, laidBy }) => laidBy(edition) && (blocks[a]?.[b] || blocks[b]?.[a]));
    return set?.waysInto?.[set.blocks[a]?.[b] ? b : a] ?? set?.ways;
};

/** The precinct of a scattered `plan` a chunk lies in: its column and row, and where in it the chunk lies. */
const precinctAt = (
    seed: number,
    { x, z }: ChunkCoordinates,
    { precinct, streams }: Pick<Extract<BlockPlan, { kind: 'scattered' }>, 'precinct' | 'streams'>,
) => {
    const row = Math.floor(z / precinct);
    // Each row of precincts is slid along by its own amount, so the blocks never line up in a grid.
    const shift = hash(seed, streams.row, row) % precinct;
    const column = Math.floor((x + shift) / precinct);
    return { column, row, shift, local: [x + shift - column * precinct, z - row * precinct] as const };
};

/** Whether the precinct of a scattered `plan` a chunk lies in is among the `share` of them that are one thing from side to side. */
export const isWhole = (
    seed: number,
    coordinates: ChunkCoordinates,
    plan: Pick<Extract<BlockPlan, { kind: 'scattered' }>, 'precinct' | 'streams'>,
    share: number,
): boolean => {
    const { column, row } = precinctAt(seed, coordinates, plan);
    return hashUnit(seed, plan.streams.block, 'whole', column, row) < share;
};

/** The scattered block a chunk lies in: the first chunk of it, or undefined where its precinct leaves the chunk open. */
const scatteredAt = (
    seed: number,
    coordinates: ChunkCoordinates,
    plan: Extract<BlockPlan, { kind: 'scattered' }>,
): ChunkCoordinates | undefined => {
    const { precinct, share, shapes, streams, whole } = plan;
    const { column, row, shift, local } = precinctAt(seed, coordinates, plan);
    const first = { x: column * precinct - shift, z: row * precinct };
    if (whole && isWhole(seed, coordinates, plan, whole.share)) return whole.of === 'block' ? first : undefined;

    if (hashUnit(seed, streams.block, column, row) >= share) return undefined;

    const random = new SeededRandom(hash(seed, streams.shape, column, row));
    const shape = random.weighted(shapes);
    const narrow = random.integer(0, 1);
    const [localX, localZ] = local;
    const across = shape === 'deep' ? localX === narrow : localX < 2;
    const along = shape === 'wide' ? localZ === narrow : localZ < 2;
    return across && along ? first : undefined;
};

/** The block a chunk lies in, by a chunk of it that all its rooms agree on, or undefined where none stands there. */
export const blockAt = (
    seed: number,
    chunk: ChunkCoordinates,
    { plan }: Pick<Precincts, 'plan'>,
): ChunkCoordinates | undefined => {
    if (plan.kind === 'scattered') return scatteredAt(seed, chunk, plan);
    if (plan.kind === 'behindStreets') return buildingAt(seed, chunk, plan.share);

    return patchBesidePlazas(seed, chunk, plan.share);
};

/** What the block beginning at `block` holds, in a district of `zone`, or undefined in any other. */
export const heldIn = (
    seed: number,
    block: ChunkCoordinates,
    zone: ZoneId,
    { blocks, stream }: Precincts,
): ZoneId | undefined => {
    const odds = blocks[zone];
    return odds && new SeededRandom(hash(seed, stream, block.x, block.z)).weighted(odds);
};
