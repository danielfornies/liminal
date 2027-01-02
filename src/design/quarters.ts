import { lerp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, SeededRandom } from '../shared/random';
import type { Mood } from '../types/moods';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import { airportOdds } from './airportHalls';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { conventOdds } from './convent';
import { desertlandConfig, desertRoomAt } from './desertland';
import { estateOdds } from './hillEstate';
import { hotelRunOdds } from './hotelRuns';
import { starredRooms } from './hotelStars';
import { longAisleOdds } from './longAisles';
import { mallOdds } from './mallHalls';
import { metroRoomOdds } from './metroLines';
import { moodedOdds, wingCellOf } from './moods';
import { liesOpen, openYardRoom } from './openYards';
import { viaductOdds } from './viaductLines';
import type { EdgeOdds } from './worldConfig';
import { zones } from './zones';

/**
 * The quarters of a zone, and the one great sight of each wing. A wing, the few chunks that share a level, a mood
 * and a finish, keeps to one quarter: the allotments or the condemned estate, the painters' rooms or the sculptors',
 * so what stands side by side belongs together and another part of the place begins round a corner. A room of no
 * quarter comes up in any.
 */
export const quarterConfig = {
    /** How likely a room of another quarter is, against its usual odds. */
    beyond: 0.06,
    /**
     * The share of wings given a sight that have it standing at their heart, how likely a sight is anywhere else,
     * and the fewest wings in a row that no sight comes up twice in.
     */
    sights: { atHeart: 0.85, elsewhere: 0.06, apart: 5 },
    /**
     * What is left of a room's odds beside another of its kind, and how likely some other room must be, against its own
     * odds, for it to give way.
     */
    repeats: { leaves: 0.3, atHome: 0.2 },
    /**
     * A cabin in the snow is come upon alone. The nearest other of the `cabins` is at least `apart` chunks off, and nothing in
     * `company`, each a sign of somebody else, stands in any of the eight chunks round it.
     */
    lone: {
        room: 'trapperCabin',
        cabins: ['trapperCabin', 'woodCabin'],
        apart: 3,
        company: [
            'burntHomestead',
            'watchtower',
            'mineMouth',
            'loggingCamp',
            'snowCrowd',
            'planeWreck',
            'buriedChurch',
        ],
    },
    zones: {
        field: [
            ['demolishedHouse', 'panelRuins', 'busStop', 'sunkPlayground'],
            ['allotments', 'glasshouse', 'bothy'],
            ['playingField', 'picnicSite', 'lido'],
            ['pylonLine', 'emptyLot'],
        ],
        backyards: [
            ['gardens', 'washingLines', 'backLane', 'gardenInGarden'],
            ['gardens', 'greenPool', 'dryGardenPool'],
            ['orchard', 'treeHouse', 'playGarden'],
        ],
        cornfield: [
            ['cornRows'],
            ['cornMaze'],
            ['cornWays', 'scarecrowField'],
            ['cornWays', 'combineSwath', 'windPumpClearing', 'titheBarn', 'porchLight', 'cutField'],
        ],
        meadow: [['flowerHill', 'whiteArches'], ['bulbFields'], ['flowerHill', 'sunflowers', 'giantFlowers']],
        cemetery: [
            ['graveRows', 'familyPlots', 'openGrave', 'lychGate'],
            ['mausoleumRow', 'familyVault', 'gatehouse'],
            ['whiteStones'],
            ['ruinedAbbey', 'abbeyCloister', 'crumblingChapel'],
        ],
        forest: [
            ['pinewood', 'clearing', 'rangerStation', 'woodCabin', 'loneLight'],
            ['birchGrove', 'autumnWood', 'streamCrossing', 'forestPath'],
            ['boulderField', 'ravine', 'tor', 'rockDen', 'swallowHole', 'gorge', 'holloway'],
            ['bog', 'ancientGrove', 'fairyRing', 'giantFall', 'streamCrossing'],
        ],
        canyon: [
            ['slot', 'ladderSlot', 'ropeGorge'],
            ['narrows', 'wash', 'hangingGarden'],
            ['loneTower', 'arch', 'hoodooGarden', 'dryFall'],
            ['tombFront', 'cliffVillage', 'pictographWall'],
        ],
        winter: [
            ['deadWood', 'winterBirches', 'snowySpruces', 'trapperCabin', 'loggingCamp'],
            ['frozenLake', 'iceGarden', 'hotSpring', 'winterBirches'],
            ['burntHomestead', 'poleLine', 'mineMouth', 'watchtower', 'deadWood'],
            ['icefall', 'iceDen', 'crevasse', 'wolfRidge'],
        ],
        swamp: [
            ['openMire', 'sinkingCrowd', 'sinkingHerd'],
            ['drownedWood', 'openMire', 'reedBed'],
            ['openMire', 'sunkenCauseway', 'markedDead'],
        ],
        gasworks: [
            ['stackField', 'coolingShell', 'pipeRacks'],
            ['flareYard', 'tankFarm', 'pipeRacks', 'wellField', 'wastePools'],
            ['scrapyard', 'reactorRuin', 'substation'],
        ],
        works: [
            ['pressHall', 'engineHall', 'pistonForest', 'gearworks', 'machineShaft'],
            ['assemblyLines', 'robotLine', 'endlessWarehouse', 'controlRoom'],
            ['machineWarren', 'smelter', 'collapsedFloor', 'switchHall'],
        ],
        // Where people live, where the structure runs, and where it opens on its own depths.
        megastructure: [
            ['roofedStreet', 'slabSquare', 'deckOverTheDrop', 'flatOverTheDrop', 'pillarHomes', 'roomInTheWall'],
            ['conveyorHall', 'pipeGallery', 'cableForest', 'shaftField', 'coolingTower', 'catwalkGrid'],
            ['archChasm', 'lightWell', 'canyonOfLights', 'monolithStreet', 'colonnade', 'spireWell', 'slabGallery'],
        ],
        // Where the machines stand, where they were watched from, and what they remember.
        mainframe: [
            ['rackMaze', 'longAisles', 'underFloor'],
            ['monitorWall', 'rackMaze', 'memoryRoom'],
            ['tapeHall', 'memoryRoom', 'monitorWall'],
        ],
        sewer: [
            ['sewerTube', 'sewerTrunk', 'eggJunction', 'sewerChannel'],
            ['sewerChannel', 'outfallGrille', 'weirGallery', 'sewerTrunk'],
            ['sewerJunction', 'siphonChamber', 'pumpingStation', 'sewerTube'],
        ],
        gallery: [
            ['salonHang', 'longGallery', 'gildedGallery', 'cabinetEnfilade', 'panelRoom', 'printRoom', 'museumLibrary'],
            ['sculptureHall', 'castCourt', 'sculptureCourt', 'rotunda', 'stoneHall', 'sculptureSteps'],
            ['whiteCube', 'greatCanvas', 'smallMasterpiece', 'quietRoom', 'exhibitRoom'],
            ['concreteTank', 'brickGallery', 'turbineHall', 'installationHall', 'darkRoom', 'blackBox'],
            // The wing where nobody stopped anybody.
            [
                'peaMonument',
                'longQueue',
                'leakingSea',
                'uselessRoom',
                'endlessPiano',
                'listeningRoom',
                'picturesLeave',
                'roomOnItsSide',
                'roomToScale',
                'politeColumns',
                'upholsteredRoom',
                'undoneWall',
            ],
            // The wing of light and looking-glass.
            [
                'emptyMirror',
                'litReflection',
                'heldBreak',
                'endlessWell',
                'shallowForever',
                'columnsOfLight',
                'doorFromOnePlace',
                'lampThatShinesDark',
                'otherShadows',
                'kaleidoscopeRoom',
            ],
            // The wing of one thing over and over.
            [
                'flatFromHere',
                'mercuryGarden',
                'lightGullet',
                'lanternTide',
                'restlessEye',
                'piercedLantern',
                'endlessLine',
                'colony',
            ],
            // The wing of tunnels, and of what the light runs over in them.
            ['chimeraHall', 'mirrorThroat', 'lightWhirl', 'tunnelCrossing', 'otherShadows', 'lightGullet'],
        ],
        school: [
            ['lockerCorridor', 'scienceLab', 'infantsClassroom', 'artRoom'],
            ['sportsHall', 'dinnerHall', 'assemblyHall', 'schoolLibrary'],
            ['greatHall', 'refectory', 'examHall', 'lectureAmphitheatre', 'lectureTheatre', 'campusQuad'],
        ],
        office: [
            ['openPlan', 'openOffice', 'cubicleMaze', 'callCentre', 'typingPool'],
            ['cellular', 'boardroom', 'conference', 'meetingPods', 'receptionLobby', 'atrium', 'gardenFloor'],
            ['mailroom', 'serverRoom', 'recordsHall', 'cageStore', 'archiveBasement', 'officeCableCrawl'],
        ],
        hotel: [
            [
                'hotelWing',
                'hotelCorridor',
                'guestRooms',
                'apartmentFloor',
                'grandSuite',
                'penthouse',
                'longCorridor',
                'friarsCorridor',
                'hotelFloors',
            ],
            [
                'lobby',
                'diningRoom',
                'barLounge',
                'breakfastRoom',
                'conservatory',
                'cloakroomHall',
                'hotelLiftLobby',
                'grandReception',
                'endlessLobby',
            ],
            ['receptionEchoes', 'telephoneHall', 'hotelLiftLobby', 'barLounge'],
            ['linenStore', 'staffQuarters', 'dormitory', 'servantsPassages', 'trunkPassages'],
        ],
        flats: [
            ['landing', 'throughFlat', 'lightCourt', 'letterHall'],
            ['cornerShop', 'launderette', 'letterHall', 'lightCourt'],
            ['storageCages', 'launderette', 'landing', 'throughFlat'],
        ],
        palace: [
            [
                'enfilade',
                'stateApartments',
                'throneHall',
                'mirrorGallery',
                'stateBedroom',
                'grandStair',
                'crownOfLight',
                'candlelitGallery',
            ],
            ['salon', 'musicSalon', 'library', 'portraitGallery', 'orangery', 'crystalFalls', 'laceRoom'],
            ['palaceKitchen', 'wallPassages', 'priestHoles', 'chapel'],
        ],
        spa: [
            ['spaColonnade', 'plungeBaths', 'domedRotunda', 'caldarium', 'romanSuite', 'lionCourt', 'marbleSteps'],
            ['hammam', 'mosaicBath', 'cloisterBath', 'fountainHall', 'hangingColonnade'],
            ['grandPool', 'swimHall', 'poolHall', 'indoorBeach', 'tiledWave'],
            [
                'treatmentWing',
                'bathSuite',
                'footBathCorridor',
                'therapyChannels',
                'coldPlunge',
                'coldSuite',
                'reception',
            ],
        ],
        service: [
            ['changingHall', 'showers', 'lockerRoom', 'staffRoom'],
            ['laundry', 'towelStore', 'serviceCorridor', 'staffRoom'],
            ['plantBasement', 'boilerRoom', 'pumpHall', 'airPlant'],
        ],
        furnitureStore: [
            ['kitchenShowroom', 'childrensDepartment', 'bedDepartment', 'mattressHall', 'stackedShowrooms'],
            ['lampForest', 'textileHall', 'marketHall', 'cafeCanteen', 'exitBistro'],
            ['warehouse', 'returnsHall', 'checkouts', 'stockTunnels'],
        ],
        brutalist: [
            ['councilChamber', 'brutalistLectureTheatre', 'civicConcourse', 'concourse', 'exhibitionHall', 'tribune'],
            ['pillarHall', 'waffleHall', 'curvedGallery', 'brutalistLightWell', 'clerestoryConcourse'],
            ['terraceAtrium', 'sunkenForum', 'bridgeShaft', 'monolithField'],
            ['oneLight', 'piledBlocks', 'monolithField'],
        ],
        cathedral: [
            ['nave', 'crossing', 'choir', 'chapels', 'greatSteps', 'labyrinthFloor'],
            ['cloister', 'chapterHouse', 'sacristy', 'crypt', 'labyrinthFloor'],
            ['ruinedNave', 'burntChapel', 'rooflessChoir', 'fallenCrypt', 'drownedNave'],
            ['nativityHall', 'passionHall', 'glassChapel', 'stoneCrown', 'stoneForest'],
            ['basilicaNave', 'domedCrossing', 'frescoGallery', 'hallOfSaints', 'confessionals', 'goldenAltar'],
        ],
        hell: [
            ['moltenWay', 'lavaRiver', 'lavaLake', 'lavaFall', 'lavaAbyss'],
            ['cageHall', 'firePits', 'infernoHall', 'ironGate'],
            ['scorchedSqueeze', 'hotSqueeze', 'hellWarren', 'firePits'],
        ],
    },
    /**
     * How the edges of a zone change at the border between two wings: a zone under the sky that is walled in keeps its
     * walls for there, with gates in them, and indoors a door leads from one quarter to the next, where the rooms within
     * one run on into each other.
     */
    borders: {
        walled: {
            cemetery: { door: 0.3, wide: 0.3, wall: 0.4 },
            backyards: { door: 0.15, wide: 0.45, wall: 0.4 },
            gasworks: { open: 0.15, wide: 0.5, wall: 0.35 },
            ghostPark: { open: 0.3, wide: 0.45, wall: 0.25 },
            // It has no doors from one part to the next: it only goes on.
            megastructure: zones.megastructure.edges,
        },
        indoors: { open: 0.15, wide: 0.6, door: 2, wall: 1.2 },
    },
} as const satisfies {
    borders: { walled: Partial<Record<ZoneId, EdgeOdds>>; indoors: EdgeOdds };
    beyond: number;
    sights: { atHeart: number; elsewhere: number; apart: number };
    repeats: { leaves: number; atHome: number };
    lone: { room: ArchetypeId; cabins: readonly ArchetypeId[]; apart: number; company: readonly ArchetypeId[] };
    zones: Partial<Record<ZoneId, readonly (readonly ArchetypeId[])[]>>;
};

/** The great sights: rooms built round one thing seen from afar, which lose their wonder two in a row. */
export const greatSights = [
    'monument',
    'modelVillage',
    'openHouse',
    'cornAirliner',
    'cornPicture',
    'doorRing',
    'poppyWalls',
    'gardenTemple',
    'spiralHill',
    'veiledProcession',
    'fallenBell',
    'tombCircle',
    'stairInTheWoods',
    'oldTownBelfry',
    'poisedStones',
    'wedgedCarriage',
    'strandedShip',
    'buriedChurch',
    'planeWreck',
    'crowTree',
    'greatTree',
    'ancientOne',
    'lastHaul',
    'weldedTitan',
    'boringMachine',
    'frameTunnel',
    'pyramidHall',
    'planetarium',
    'chairWhirl',
    'wellOfDoors',
    'chessHall',
    'templeHall',
    'greatFanShaft',
    'hangingZiggurat',
    'greatPendulum',
    'organWalk',
    'hellMouth',
    'swanLake',
    'toppledWheel',
    'parkGreatWheel',
    'aquarium',
    'sleepingGiant',
    'leviathan',
    'drownedVillage',
    'lateSupper',
    'waxHill',
    'boneTree',
    'thousandMouths',
    'underTheBath',
    'birchBath',
    'emberMound',
    'greatHarp',
    'greatScales',
    'colossusFeet',
    'fallenMirrorBall',
    'clawPit',
    'cloudLighthouse',
    'carTower',
    'floodedDeck',
    'foldedStreet',
    'hologramCarp',
    'umbrellaRoof',
    'chandelierHall',
    'waterCurtain',
    'blueFall',
    'riverFall',
    'sandHouse',
    'rackTower',
    'rackChasm',
] as const satisfies readonly ArchetypeId[];

const sights: ReadonlySet<ArchetypeId> = new Set(greatSights);

/** The rooms of the quarter a wing keeps to, drawn by how often its rooms would come up under the wing's `mood`. */
const quarterOf = (
    seed: number,
    zone: ZoneId,
    cell: ChunkCoordinates,
    odds: RoomOdds,
): { own: ReadonlySet<ArchetypeId>; all: ReadonlySet<ArchetypeId> } | undefined => {
    const quarters: readonly (readonly ArchetypeId[])[] | undefined = (
        quarterConfig.zones as Partial<Record<ZoneId, readonly (readonly ArchetypeId[])[]>>
    )[zone];
    if (!quarters) return undefined;

    const weights = Object.fromEntries(
        quarters.map((rooms, index) => [index, rooms.reduce((sum, id) => sum + (odds[id] ?? 0), 0)]),
    );
    if (!Object.values(weights).some((weight) => weight > 0)) return undefined;

    const drawn = Number(new SeededRandom(hash(seed, 'quarter', zone, cell.x, cell.z)).weighted(weights));
    return { own: new Set(quarters[drawn]), all: new Set(quarters.flat()) };
};

/**
 * The sight a wing is laid round, if it has one. The zone's sights are dealt out in turn over the wings, with two
 * blanks among them, so no wing has the same one as any wing beside it.
 */
const sightOf = (seed: number, zone: ZoneId, cell: ChunkCoordinates, odds: RoomOdds): ArchetypeId | undefined => {
    const here = greatSights.filter((id) => (odds[id] ?? 0) > 0);
    const turns = Math.max(quarterConfig.sights.apart, here.length + 2);
    const turn = cell.x + 2 * cell.z + (hash(seed, 'sights', zone) % turns);
    return here[((turn % turns) + turns) % turns];
};

const total = (odds: RoomOdds, rooms: Iterable<ArchetypeId>): number =>
    [...rooms].reduce((sum, id) => sum + (odds[id] ?? 0), 0);

/**
 * `odds` for a new chunk, kept to the quarter of its wing, with a great sight at the wing's heart. The rooms of a
 * quarter share out what all the quarters had, so a room of none comes up as often as it would. The desert has no
 * quarters: it is bare dunes, with one landmark at a time a long way from the next (`desertland.ts`). A yard of the works
 * that lies open is bare from side to side, and the others never are (`openYards.ts`), and an estate among the back
 * gardens has each room where its plan of streets puts it (`hillEstate.ts`). Some wings of a hotel are one corridor or one
 * lobby from end to end (`hotelRuns.ts`), some of the mainframe one hall (`longAisles.ts`), the metro runs in lines (`metroLines.ts`), what stands in the convent on the cliff has its rooms (`convent.ts`), and the rest have the rooms their stars run to (`hotelStars.ts`).
 */
export const quarterOdds = (
    seed: number,
    coordinates: ChunkCoordinates,
    zone: ZoneId,
    all: RoomOdds,
    mood: Mood,
): RoomOdds => {
    const { [openYardRoom]: bare = 0, ...crowded } = all;
    if (bare > 0 && liesOpen(seed, coordinates)) return { [openYardRoom]: 1 };

    const convent = conventOdds(seed, coordinates, zone, crowded);
    if (convent) return convent;

    const starred = zone === 'hotel' ? starredRooms(seed, coordinates, crowded) : crowded;
    const { isEstate, odds } = estateOdds(seed, coordinates, zone, starred);
    if (isEstate) return odds;

    if (zone === desertlandConfig.zone) {
        const id = desertRoomAt(seed, coordinates, Object.keys(odds) as ArchetypeId[]);
        // One that is held back here, as a room built to be strange is where the world is plausible, leaves its cell bare.
        return { [(odds[id] ?? 0) > 0 ? id : desertlandConfig.ground]: 1 };
    }

    const run =
        zone === 'hotel'
            ? hotelRunOdds(seed, coordinates, odds)
            : zone === 'mainframe'
              ? longAisleOdds(seed, coordinates, odds)
              : zone === 'metro'
                ? metroRoomOdds(seed, coordinates, odds)
                : zone === 'viaduct'
                  ? viaductOdds(seed, coordinates, odds)
                  : zone === 'airport'
                    ? airportOdds(seed, coordinates, odds)
                    : zone === 'mall'
                      ? mallOdds(seed, coordinates, odds)
                      : undefined;
    if (run) return run;

    const { cell, point } = wingCellOf(seed, coordinates);
    const quarter = quarterOf(seed, zone, cell, moodedOdds(odds, mood));
    const { beyond, sights: share } = quarterConfig;
    const own = quarter ? total(odds, quarter.own) : 0;
    const every = quarter ? total(odds, quarter.all) : 0;
    const within = own > 0 ? every / lerp(own, every, beyond) : 1;
    const lean = (id: ArchetypeId): number => {
        if (sights.has(id)) return share.elsewhere;
        if (!quarter?.all.has(id)) return 1;
        return within * (quarter.own.has(id) ? 1 : beyond);
    };
    const kept: RoomOdds = Object.fromEntries(typedEntries(odds).map(([id, weight = 0]) => [id, weight * lean(id)]));

    const atHeart = Math.floor(point.x) === coordinates.x && Math.floor(point.z) === coordinates.z;
    const sight = atHeart ? sightOf(seed, zone, cell, odds) : undefined;
    if (!sight) return kept;

    const others =
        total(
            kept,
            typedEntries(kept).map(([id]) => id),
        ) - (kept[sight] ?? 0);
    return { ...kept, [sight]: others > 0 ? (others * share.atHeart) / (1 - share.atHeart) : 1 };
};

/**
 * `odds` for a new chunk that would hold `room` with these rooms already `beside` it: each of them less likely to stand there
 * twice, so that a door leads into another room more often than into the same one. Nothing changes in a wing that is meant
 * to be one room over and over, as rows of corn or bare hills are: where no other room is at home there.
 */
export const variedOdds = (odds: RoomOdds, room: ArchetypeId, beside: ReadonlySet<ArchetypeId>): RoomOdds => {
    const { leaves, atHome } = quarterConfig.repeats;
    const others = typedEntries(odds).map(([id, weight = 0]) => (beside.has(id) ? 0 : weight));
    if (Math.max(0, ...others) < (odds[room] ?? 0) * atHome) return odds;

    return Object.fromEntries(
        typedEntries(odds).map(([id, weight = 0]) => [id, beside.has(id) ? weight * leaves : weight]),
    );
};

const cabins: ReadonlySet<ArchetypeId> = new Set(quarterConfig.lone.cabins);
const company: ReadonlySet<ArchetypeId> = new Set(quarterConfig.lone.company);

/** A room that stands already, and how many chunks off it is, corner to corner counting as one. */
export type RoomNear = { room: ArchetypeId; chunks: number };

/**
 * Whether `room` would stand too close to what is `near` for a cabin in the snow to be alone (`quarterConfig.lone`): a cabin by
 * another or by company, or company by a cabin. A great sight never gives way, since its wing is laid round it.
 */
export const crowdsCabin = (room: ArchetypeId, near: readonly RoomNear[]): boolean => {
    const { lone } = quarterConfig;
    if (room === lone.room)
        return near.some(
            (other) =>
                (cabins.has(other.room) && other.chunks < lone.apart) || (company.has(other.room) && other.chunks < 2),
        );

    return company.has(room) && !sights.has(room) && near.some((other) => other.room === lone.room && other.chunks < 2);
};

/** The odds of an edge between two chunks of `zone`, by whether they lie in one wing: `odds`, its zone's own, elsewhere. */
export const quarterEdgeOdds = (zone: ZoneId, odds: EdgeOdds, isWithin: boolean): EdgeOdds => {
    const { walled, indoors } = quarterConfig.borders;
    const fence = (walled as Partial<Record<ZoneId, EdgeOdds>>)[zone];
    if (fence) return isWithin ? { open: odds.open, wide: odds.wide } : fence;
    if (isWithin || zones[zone].enclosure === 'outdoor' || !(zone in quarterConfig.zones)) return odds;

    return Object.fromEntries(typedEntries(odds).map(([kind, weight = 0]) => [kind, weight * indoors[kind]]));
};
