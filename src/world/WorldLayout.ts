import { edgeAxis } from '../construction/edgeFrame';
import { airportConfig, airportWay, bridgeDoorOf, isOnField, planeStandsAt } from '../design/airportHalls';
import {
    type ArchetypeId,
    archetypes,
    archetypeWeights,
    climbsIn,
    connectorWeights,
    descenderWeights,
    isArchetypeId,
    plausibleOdds,
    type RoomOdds,
    seafrontRooms,
    stairSeatOf,
    wondrousOdds,
} from '../design/archetypes';
import type { Archetype, Descender } from '../design/archetypes/archetype';
import { crossingAlong } from '../design/archetypes/recipes';
import { type Arrival, arrivalRooms, arrivals, variantOfArrival } from '../design/arrivals';
import { blockEdgeOdds, blockOdds } from '../design/blockPlan';
import {
    type Causeway,
    causewayCellOf,
    causewayConfig,
    causewayIn,
    causewayPassage,
    causewayRoom,
} from '../design/causeways';
import { churchFinishFor, churchRooms } from '../design/churchWings';
import { fittingMiddle, wayBetween, widthFor } from '../design/circulation';
import { cliffZone } from '../design/cliffs';
import { type Coast, layCoast, middleOf, previewCoast, previewSeafront } from '../design/coast';
import { bayConfig, landsEndOf, wayDownBy } from '../design/coastBays';
import {
    alongShore,
    backshoreOf,
    coastConfig,
    coastLand,
    coastSpan,
    guardOut,
    isWound,
    type LandsEnd,
    onSpur,
    type SeaProfile,
    type Spur,
    seaProfiles,
    waterlineOf,
} from '../design/coastLand';
import { courtOdds } from '../design/courts';
import { curatedWorld } from '../design/curated';
import { isDarkHall } from '../design/darkHalls';
import { hasLiftHeads, liftHeads, mayHoldLift } from '../design/deepLift';
import { desertlandConfig } from '../design/desertland';
import { dipConfig, layoutDips, metroDips, swellOfDip } from '../design/dips';
import { dreamerConfig, echoOf, freshDreamer, leaningOf, strangeningOf, tintOf } from '../design/dreamer';
import { isEstranged, stateFound } from '../design/dreamerStatue';
import { dreamtStretch } from '../design/dreamtJourney';
import { comesIn, seaStandsAt, soakedOdds, sunkenOdds, takesTheSea } from '../design/drowned';
import {
    elevationConfig,
    groundConfig,
    isLand,
    isOpenFloor,
    landHeight,
    proceduralElevation,
    roomsRoundCourtOf,
    standsInTheOpen,
    useLandForm,
} from '../design/elevation';
import {
    endlessCellOf,
    endlessDepth,
    endlessEdges,
    endlessGateWidth,
    endlessOdds,
    isEndlessRoom,
    otherThanEndless,
} from '../design/endlessRooms';
import { stairHeads } from '../design/escapeStair';
import { fearAt } from '../design/fear';
import { finishedZone, finishOf } from '../design/finishes';
import { firstRooms } from '../design/firstRooms';
import { floodAt } from '../design/floods';
import { isOpenCountry, isOutcrop } from '../design/fronts';
import { greatHallRooms, hallVariantOf } from '../design/greatHall';
import { type WaveAshore, waveMannerOf, waveSpan, waveWonder } from '../design/greatWave';
import { bankBetween, bankCrests } from '../design/groundBanks';
import {
    type Hallway,
    type HallwayMouth,
    type HallwayOut,
    hallwayBetween,
    hallwayHome,
    hallwayOut,
    landingZone,
    mouthsOf,
    ontoStreets,
    plannedHallways,
    thresholdOf,
} from '../design/hallways';
import { highWaterConfig, highWaterOf, keepsakeOf, sawTheWave, takesHighWater } from '../design/highWater';
import {
    climbsAsStreet,
    estateEdge,
    estateEdgeOdds,
    hillEstateConfig,
    isEstateRoom,
    isHousePlot,
    isStreetRoom,
    keepsItsGround,
    liesOnEstate,
    oddsOffStreet,
    streetArmsAt,
    streetAxisAt,
    streetTwin,
} from '../design/hillEstate';
import { buildingFloorOn, hillBetween, homeHillSwell, type LevelRooms } from '../design/hillGround';
import { climbsHome, homeFloorOf, homeHillConfig, isHomeRoom, isOnHomeHill } from '../design/homeHill';
import { railTunnelAt, railwayEdge, tunnelMouthHalf } from '../design/homeRailway';
import { streetHome } from '../design/homeWindows';
import { hotelRunConfig, hotelRunWay } from '../design/hotelRuns';
import { type HotelStars, hotelFinishOf } from '../design/hotelStars';
import {
    arrivalAt,
    bandHeading,
    climatesOf,
    climbsFromCliffs,
    comesToGround,
    curatedJourney,
    endsInWonder,
    familyOddsAt,
    forwardness,
    glimpseZone,
    hallwaysFrom,
    hasHomeStreets,
    hasOneSea,
    hasTurned,
    headingAt,
    homeStreetsAt,
    type JourneyEdition,
    type JourneyPlan,
    joinsStreets,
    journeyConfig,
    journeyEditionOf,
    journeyEditions,
    journeyPlan,
    keepsLevels,
    latestJourney,
    laysCauseways,
    laysCirculation,
    laysMetro,
    laysSeaForms,
    laysSkySwells,
    middleAt,
    nextStretch,
    placeOf,
    seaProfileOf,
    shutsGardens,
    skyLinesOf,
    useDreamtStretches,
    useHomeStreets,
    useJourneyEdition,
    wayFromHomeAt,
} from '../design/journey';
import { type LampRow, lampsOut, lampsOutConfig } from '../design/lampsOut';
import { type LandForm, seaLevelOf } from '../design/landForm';
import { isOneHall } from '../design/longAisles';
import { entranceAt, isConcourse, mallConfig, mallWay } from '../design/mallHalls';
import { metOdds } from '../design/meetings';
import { depotRooms } from '../design/metroDepots';
import { keepsToLine, metroLineConfig, metroPlaceAt, metroRoomOdds, metroWay } from '../design/metroLines';
import { moodHold } from '../design/moodHold';
import {
    bayMood,
    dreamtWingMood,
    leanedRoomOdds,
    moodConfig,
    moodedOdds,
    roomMood,
    sameWing,
    wingMood,
    wingStrangeness,
} from '../design/moods';
import { type OnceOnlyRoom, onceOnlyAhead, onceOnlyRooms, onlyWayConfig, wideHallConfig } from '../design/onceOnly';
import { zoneUnderSky } from '../design/openYards';
import { waysBetween } from '../design/precincts';
import { type Dream, defaultDream, useDream } from '../design/presets';
import {
    crowdsCabin,
    quarterConfig,
    quarterEdgeOdds,
    quarterOdds,
    type RoomNear,
    variedOdds,
} from '../design/quarters';
import { returnsAt } from '../design/returning';
import { type ShoreShares, sharesOf } from '../design/seaFloors';
import { deepPlaces } from '../design/seaLock';
import { finishOfShore, previewedShore, type ShoreStyle, shoreOf, shoreOfFinish, shoreStyles } from '../design/shores';
import { alongTheWay, climbedBy, laneChutes, laneLevel, laneStepAt, openSkies, skyCrossing } from '../design/skyLanes';
import {
    bridgesLines,
    isSkyway,
    landFall,
    plainWays,
    skyFeet,
    skyLineConfig,
    skyThresholds,
    skyWaysFrom,
} from '../design/skyLines';
import {
    planSkySlide,
    type SkySlideSite,
    type SkyWayPoint,
    skySlideConfig,
    slideCrosses,
    waysThrough,
} from '../design/skySlides';
import { layoutSwell, swellHeight, swellReach } from '../design/skySwells';
import { runsOver } from '../design/soils';
import { chunkStrangeness, strangenessAt } from '../design/strangeness';
import { backOntoBlock, streetEdgeOdds, streetOdds } from '../design/streetGrid';
import { sunkenConfig } from '../design/sunkenDream';
import { deepestSeep, mannerOf, thresholdOdds } from '../design/thresholds';
import { enclosuresOf, kinship, transitionConfig } from '../design/transitions';
import { canTurn, turningAt } from '../design/turnedAway';
import { viaductWay } from '../design/viaductLines';
import { underVillaRoof, villaBuildingAt } from '../design/villaBuildings';
import { climbOf, roomOff, roomsLeftIn, standsBack, type WashedUp, washedUpConfig } from '../design/washedUp';
import { answeringMood, type WaveAnswer, walkedAs, waveAnswerConfig } from '../design/waveAnswer';
import { waveFallConfig } from '../design/waveFall';
import { windingOdds } from '../design/winding';
import {
    bedroomConfig,
    type EdgeOdds,
    edgeOverrides,
    enclosureEdgeRules,
    fixedChunks,
    openingConfig,
    regionConfig,
    worldConfig,
    zonePairKey,
} from '../design/worldConfig';
import { zones } from '../design/zones';
import { homeZones } from '../design/zones/home';
import { distanceBetween, lerp2, midpoint } from '../shared/geometry';
import { clamp, lerp, middleOfSpan, smoothstep, toCentimetres } from '../shared/math';
import { recordOf, typedEntries } from '../shared/objects';
import { plannedEdgesOf, roomsOf } from '../shared/plans';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import { distanceToRect } from '../shared/rect';
import type {
    ChunkEdge,
    ChunkInfo,
    CoastGround,
    CornerAmplitudes,
    CornerEdge,
    GroundAnchor,
    GroundInfo,
    SkyCrossing,
    SkySlide,
    Soils,
} from '../types/chunk';
import type { DreamEcho } from '../types/dreamer';
import type { Vec2 } from '../types/geometry';
import type { HighWater } from '../types/highWater';
import type { Mood } from '../types/moods';
import type { StatueMemory } from '../types/statue';
import {
    type ChunkCoordinates,
    type ChunkRecord,
    type Dip,
    type EdgeKind,
    type EdgeShape,
    edgeKinds,
    oppositeSide,
    type PlannedChunk,
    type Seep,
    type Side,
    sides,
    type Turning,
    type WorldPlan,
    type ZoneId,
    zoneIds,
} from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import {
    chunkAt,
    chunkKey,
    chunkOfKey,
    chunksBetween,
    chunksOfEdge,
    edgeKey,
    neighborOf,
    offsetsWithin,
    sideToward,
} from './chunkKeys';
import { onlyWayBetween } from './onlyWay';
import { roomsAhead } from './placesToWake';
import type { SaveChange } from './planMirror';
import { pocketsOf } from './pockets';
import { blockOnGrid, blocksRound, pairsRound, type RoomBlock, squaresRound } from './roomBlocks';
import { layoutSkyWalk, type SkyWalk } from './skyWalk';
import { tunnelRunAt } from './tunnelRuns';
import { type LockRoom, planVersion, type Rise, savedDream, type WayOut, type WorldSave } from './worldSave';
import { askedArchetype, proceduralZone } from './zoneMap';

/** What the house keeps of a statue that stays outside it: how it had come apart. */
const estrangedEcho = (statue: StatueMemory): Partial<DreamEcho> => {
    const { wear, split, gone } = stateFound(statue);
    return { estranged: true, worn: wear, ...(split ? { split } : {}), ...(gone ? { gone } : {}) };
};

/** The edge between two neighbouring chunks as a line in world metres, from its lower end. */
const edgeSegment = (a: ChunkCoordinates, b: ChunkCoordinates): [Vec2, Vec2] => {
    const size = worldConfig.chunkSize;
    if (a.x === b.x) {
        const z = Math.max(a.z, b.z) * size;
        return [
            [a.x * size, z],
            [(a.x + 1) * size, z],
        ];
    }
    const x = Math.max(a.x, b.x) * size;
    return [
        [x, a.z * size],
        [x, (a.z + 1) * size],
    ];
};

/** The doorway at the foot of a shaft: a door in the middle of the edge, where every shaft meets it. */
export const sunkDoor = (): EdgeShape => {
    const width = middleOfSpan(openingConfig.door.widthRange);
    const start = toCentimetres((worldConfig.chunkSize - width) / 2);
    return { kind: 'door', start, end: toCentimetres(start + width) };
};

const cycle = <T>(items: readonly T[], current: T, step: number): T =>
    items[(items.indexOf(current) + step + items.length) % items.length];

/**
 * How an edge can be walked across: `level` is the world height of the floor in its opening. Between
 * two built floors it is the higher; the lower room climbs to it, and `raised` says it must. Between open
 * ground and a floor, the floor's level, the ground settling to it; between two stretches of open
 * ground, just below the lowest ground along the edge. Where the higher room descends to the lower
 * through a shaft instead, it is the lower, and `sunk`: it opens at the foot of the shaft.
 */
export type Crossing = { level: number; raised: boolean; sunk?: boolean };

/**
 * Previews: every chunk built from rules that know only this zone, this archetype or this mood, or with
 * nature turned this far, from 0 to 1, or the sea's line left so on its walls, or its hotels of so many stars.
 */
export type LayoutOverrides = {
    zone?: ZoneId;
    archetype?: ArchetypeId;
    mood?: Mood;
    overgrowth?: number;
    /** How firmly every chunk's mood has hold of it, from 0 to 1. */
    hold?: number;
    turned?: Turning;
    highWater?: HighWater;
    /** How high the sea stands over the floor of every room that would hold it, in metres. */
    drowned?: number;
    /** Every hotel done out as one of so many stars. */
    stars?: HotelStars;
};

/** The odds of a room, turned about: the rarer a room is among its zone's, the likelier it comes up. */
/** The odds of the rooms that leave floor for something strange, or all of them where none does. */
const roomForOddities = (odds: RoomOdds): RoomOdds => {
    const roomy = typedEntries(odds).filter(([id, weight]) => weight && archetypes[id].holdsOddities !== false);
    return roomy.length ? Object.fromEntries(roomy) : odds;
};

const rarestFirst = <K extends string>(odds: Partial<Record<K, number>>): Partial<Record<K, number>> =>
    Object.fromEntries(typedEntries(odds).map(([id, weight]) => [id, weight ? 1 / weight : 0])) as Partial<
        Record<K, number>
    >;

/**
 * Where the band meets the sea. A floor opens onto the shore from `driest` metres over the water to `highest`, best
 * of all at `drop`. `edges` is how a built place does, under a roof or a sky; open land always runs on down to it.
 * Rooms made for one shore are `ownRooms` times as likely there.
 */
const shoreConfig = {
    driest: 0.6,
    highest: 7,
    drop: 2.4,
    edges: {
        indoor: { wide: 0.55, door: 0.35, wall: 0.1 },
        outdoor: { open: 0.77, wide: 0.15, wall: 0.08 },
    },
    ownRooms: 3,
    /** The most the two ends of a doorway in the deep differ in how deep they lie, in metres. */
    asDeep: 5,
    /** How far out from the waterline the middle of a room lies at the most that has any of a cliff's foot in it, in metres. */
    foot: 8.5,
    /** No room of the band leads down to the shore this close to a spur of rock across it, in metres along it. */
    offSpur: 17,
    /** Within so many chunks of a headland, no room that may lead down to the shore is walled off from it by chance. */
    byHeadland: 5,
    /** Two rooms with their front on the sea never lie this many chunks apart or fewer. */
    frontsApart: 3,
    /** How much of its light a place under the open sky lends its shore at `most`, and between which metres offshore it ends. */
    lent: { most: 0.85, from: 10, to: 96 },
} as const;

/** The chunks near enough to a room with its front on the sea that none of them has one too. */
const frontsBeside = offsetsWithin(1, shoreConfig.frontsApart);

/** The chunks a built chunk decides with it: itself, then every chunk within two rooms of it. */
const decidedAround = offsetsWithin(0, 2);

/**
 * How a room at the foot of the sky stands: its `level`, how deep the `crater` it lies at the bottom of is (0 on the
 * ground itself), the heights of the ground along the sides it stands on it by, and whether the way `leadsOff` out of the
 * sky there to a place other than open ground it merely lies beside.
 */
type SkyFoot = { level: number; crater: number; grounds: number[]; leadsOff: boolean };

/** A stretch of rooms over the clouds: how far along the band it begins, and the one level its lanes keep, once asked for. */
type SkyStretch = { rooms: readonly ChunkCoordinates[]; from: number; level?: number };

/** A way into a block of rooms: by the `side` of one of them, and whether the way on comes by it. */
type WayIntoBlock = { room: ChunkCoordinates; side: Side; edge: string; isOnTheWay: boolean };

/** The door of a way into a block of rooms: as near the middle of the block's wall as the one room it opens into lets it be. */
const doorByMiddle = ({ rooms }: RoomBlock, { room, side }: WayIntoBlock): EdgeShape => {
    const { sideMargin, width } = wideHallConfig.door;
    const { chunkSize } = worldConfig;
    const axis = edgeAxis(side);
    const along = rooms.map((each) => each[axis]);
    const middle = ((Math.min(...along) + Math.max(...along) + 1) / 2 - room[axis]) * chunkSize;
    const start = toCentimetres(clamp(middle - width / 2, sideMargin, chunkSize - sideMargin - width));
    return { kind: 'door', start, end: toCentimetres(start + width) };
};

/** Whether a way comes into a block of rooms by the middle one of a wall of it. */
const isByMiddle = ({ rooms }: RoomBlock, { room, side }: WayIntoBlock): boolean => {
    const axis = edgeAxis(side);
    return room[axis] * 2 === rooms[0][axis] + rooms[rooms.length - 1][axis];
};

/** What a hall over several rooms lays down in the save: its rooms, and the edges settled with them. */
type LaidHall = { first: ChunkCoordinates; chunks: WorldSave['chunks']; edges: Record<string, EdgeShape> };

/** The chunks round one whose floors may hold the slopes of its ways down (`design/skySwells.ts`). */
const swellOffsets = offsetsWithin(0, 2 * swellReach);

/** A foot of the sky and the chunks round it: all that the slide down to it may cross. */
const slideOffsets = offsetsWithin(0, skySlideConfig.rooms + 1);

/** The chunks round one that lies near enough to the ways over the clouds to be seen from them. */
const underSkyOffsets = offsetsWithin(1, 8);

/** The chunks round one out over the abyss, nearest first, where the beach it lies off may be. */
const beachOffsets = offsetsWithin(0, 30);

/** How far off another shore lies at the least, in chunks: too far to be seen from the door that leads there. */
const otherShoreFrom = 11;

/** A place on the shore or the bed of the sea, and the way out to sea there. */
type Beach = { position: Vec2; outward: Vec2 };

/** Where on the bed the great wave leaves someone, and the room they come round in; none by the lip. */
export type LeftOnBed = Beach & { room?: ArchetypeId };

/** The chunks another shore is looked for in, nearest first. */
const otherShoreOffsets = offsetsWithin(otherShoreFrom, 44);

/**
 * Where the lock on the bed of the sea lets out (see `WorldSave.locks`): into a room this many chunks along the walk from
 * the shore above it, on ahead where there is one and else behind, and no nearer than `apart` to another lock's.
 */
const lockConfig = {
    least: 7,
    most: 34,
    apart: 3,
    doorWidth: 1.3,
    /**
     * What it asks of the room it lets out into, so that whoever comes out is about as deep as they went in and stays indoors:
     * the most its two ends lie over or under one another, how far under the ground the room lies at the least, in metres, and
     * how much of the walk within `roofedWithin` chunks of it is under a roof. The second is for a bed where nothing meets the first.
     */
    fits: [
        { level: 9, under: 4.5, roofed: 0.8 },
        { level: 13.5, under: 0, roofed: 0.6 },
    ],
    roofedWithin: 3,
    /** The places it never lets out into, though they have a roof: homes, and houses of glass with the sky all round. */
    never: ['winterGarden', 'houses', 'flats'] as readonly ZoneId[],
    /**
     * The odds that a room of a deep place (`deepPlaces`) has the door of one beside it, and how far it keeps from any other.
     * Its far end lies `out` chunks out from a room of the walk, looked for in so many `tries`.
     */
    below: { odds: 0.12, apart: 9, out: [3, 17], tries: 160 },
} as const;

/**
 * Where the lock that is the way out of a cove may stand: how many chunks straight out from the foot of the way down, how many
 * aside of that, each tried in turn, and how far out from the waterline in metres.
 */
const wayOutConfig = {
    far: [4, 5, 6, 7, 8, 9, 10],
    aside: [0, 1, -1, 2, -2],
    out: [54, 112],
} as const;

/** The rooms of the sea with nothing of their own standing in the way of a row of lamps. */
const plainSea: readonly ArchetypeId[] = [
    'seaBeach',
    'seaShallows',
    'seaBed',
    'seaDim',
    'seaSlope',
    'seaDeep',
    'seaLip',
    'seaAbyss',
];

/** The chunks round the room a lock lets out into that are to be mostly under a roof. */
const lockRoofOffsets = offsetsWithin(0, lockConfig.roofedWithin);

/**
 * Which rooms have a way up between the metro and the open country (`design/escapeStair.ts`): the odds that one off a line of the metro
 * goes up, or that one stands in a room of the country that goes down, met first; how far they keep from any other; and how
 * many chunks along the walk its two ends lie apart, looked for among so many rooms.
 */
const liftConfig = {
    odds: { below: 0.3, above: 0.06 },
    apart: 6,
    least: 7,
    most: 70,
    tries: 60,
} as const;

/** How well the room a lock lets out into suits the bed it is reached from (`lockConfig.fits`). */
type LockFit = (typeof lockConfig.fits)[number];

/**
 * How far ahead of what is being built the locks of deep places are settled: past everything already decided round it, and
 * before anything there is.
 */
const lockAhead = offsetsWithin(5, 6);

/** The chunks past its neighbours whose open ground a built floor on the band steps towards. */
const landRampOffsets = offsetsWithin(2, elevationConfig.landRamp);

/** How far off, in chunks, a built floor on the band begins to step down to a room kept under the ground: as far as places drift apart. */
const deepRamp = 8;

/** The chunks past itself whose open ground lies over a room of a deep place. */
const groundOverOffsets = offsetsWithin(0, groundConfig.over);

/** The levels a built floor may have to meet `ground` in one climb, with `slack` more either way. */
const reachOf = (ground: number, slack: number): [number, number] => {
    const { maximumRise, groundReach } = elevationConfig;
    return [ground - maximumRise + 1 - slack, ground + groundReach - 0.5 + slack];
};

/**
 * The stretch of the band planning reaches through: from the room `from`, among the places between `least`
 * and `most` chunks along it.
 */
type Span = { from: ChunkCoordinates; least: number; most: number };

const wholeBand: Span = {
    from: bedroomConfig.chunk,
    least: Number.NEGATIVE_INFINITY,
    most: Number.POSITIVE_INFINITY,
};

/**
 * The odds of the rooms among `odds` that climb and descend in `zone` as `room` does, so any of them meets
 * its neighbours as `room` would.
 */
const alikeOdds = (zone: ZoneId, odds: RoomOdds, room: ArchetypeId): RoomOdds => {
    const reach = (id: ArchetypeId) => `${climbsIn(id, zone)} ${archetypes[id].descender?.drops.join(' ') ?? ''}`;
    return Object.fromEntries(typedEntries(odds).filter(([id]) => reach(id) === reach(room)));
};

/** How many chunks off the floors around a room may still change what the rules make of it. */
const planReach = 4;

/** How many rooms a chunk lies from the bedroom, walking square to the grid. */
const stepsFromBedroom = ({ x, z }: ChunkCoordinates): number => Math.abs(x) + Math.abs(z);

/** The hallways of a world: the rooms they run through and where they cross each edge, by key. */
type LaidHallways = {
    rooms: Map<string, { hallway: Hallway; step: number }>;
    mouths: Map<string, HallwayMouth>;
    dreamDoors: DreamDoor[];
};

/** The door between the home and the dream: the last room of a hallway, or the one its front door is in, and the place `beyond` it. */
export type DreamDoor = Pick<Hallway, 'beyond'> & { key: string; room: ChunkCoordinates };

/** What the rules answered while the save stood still: rooms and floors by chunk key, and what lies between them by edge key. */
type Memo = { chunks: Map<string, ChunkRecord>; elevations: Map<string, number>; edges: Map<string, EdgeShape> };

/**
 * Chunks round a room just built that the rules may answer otherwise for than before. A check of the answers kept, over
 * worlds of every kind, found some changed where only those within two were forgotten, and none past three.
 */
const keptBeyond = 5;

const blankMemo = (): Memo => ({ chunks: new Map(), elevations: new Map(), edges: new Map() });

/**
 * The world's plan: which zone and archetype each chunk has and what each edge between chunks is,
 * without building anything. Every answer comes from, in order: the save, the fixed chunks, the curated
 * world's plan (in that world alone), the seeded rules. Building a chunk commits its answers to the save, so
 * later rule changes never alter visited places.
 *
 * The rules shape the world as a journey (see `design/journey.ts`): a band of places from the bedroom to a
 * far end, with dead ends off its sides behind a single door, and walls wherever it meets the world
 * beyond. Worlds first played before there were journeys have no such bounds. The curated world has no
 * journey: its plan's chunks are the world, walled off from all beyond them, and the plan names its exit.
 */
export class WorldLayout {
    private isDirty = false;
    private changes = 0;
    private readonly discovered: Set<string>;
    /** Set while the journey is planned: the exit is not chosen yet, and rules worked out once are kept. */
    private planning = false;
    private memo?: Memo;
    /** The answers kept from one room built to the next, and what else was settled of the world when they were (see {@link keptRound}). */
    private kept?: Memo & { settled: readonly unknown[] };
    /** How far along the band anything within `planReach` of each chunk lies, by key: the journey never moves. */
    private readonly furthestBy = new Map<string, number>();
    /**
     * Whether each chunk asked about is open ground on the band, by key: built floors near it step towards
     * it. Only an edit of a chunk's zone changes it, which forgets it all.
     */
    /** The stretch of rooms over the clouds each of them belongs to, by key. */
    private readonly skyStretches = new Map<string, SkyStretch>();
    /** Where the walk runs over the clouds, once asked for, in the worlds where none of it ends in the air. */
    private skyWalk?: SkyWalk;
    private readonly landOnBand = new Map<string, boolean>();
    /** How each room over the clouds asked about stands on the ground, by key; null where it hangs in the air. */
    private readonly feet = new Map<string, SkyFoot | null>();
    /** The slide down to each foot of the sky as the rules lay it, by key; null where none fits. */
    private readonly slides = new Map<string, SkySlide | null>();
    /** The long crossing of each square of the world, once asked for, by the key of the square; null where it has none. */
    private readonly causeways = new Map<string, Causeway | null>();
    /** Whether each chunk is seen from the ways over the clouds, once asked for, by key. */
    private readonly underSky = new Map<string, boolean>();
    /** The rooms on the band kept under the ground below the ways over the clouds, once asked for. */
    private underLand?: (ChunkCoordinates & { most: number })[];
    /** The level of each built place open to the sky on the band, once asked for, by key. */
    private readonly openFloors = new Map<string, number>();
    /** The level of each room a lock might let out into, once asked for, by key. */
    private readonly levelsAhead = new Map<string, number>();
    /** The most each room asked about may rise to beside the rooms kept under the ground, by key. */
    private readonly besideDeep = new Map<string, number>();
    /** What the ground further off leaves each built room asked about, by key. */
    private readonly groundPulls = new Map<string, [number, number][]>();
    private isLayingSlide = false;
    /** Where the sea lies, once asked for; null where the world has none. */
    private laidCoast?: Coast | null;
    /** The sea's level in each bay as the rules have it, and how wild the land is at each corner of a chunk by it. */
    /** What the land of this world is laid down to its one sea by; undefined where it has none, or one in each bay. */
    private readonly landForm?: LandForm;
    private readonly seaLevels = new Map<number, number>();
    private readonly waysDown = new Map<number, number>();
    private readonly wildness = new Map<string, number>();
    private readonly shoresBy = new Map<string, ShoreStyle>();
    /** Whether the room of the band inland of each chunk off the coast lies over the clouds, by key. */
    private readonly aloftInland = new Map<string, boolean>();
    /**
     * The edition of the journey rules this world is laid by: the one its save names; the first for worlds
     * from before there were journeys, whose themes it has laid ever since; the latest for a new world.
     */
    private readonly journeyEdition: JourneyEdition;
    /** The curated world's plan, its acts' rooms and edges taken together, when this is that world and not a preview. */
    private readonly plan?: Pick<WorldPlan, 'exit'> & {
        chunks: Record<string, PlannedChunk>;
        edges: Record<string, EdgeKind | EdgeShape>;
        hallways: Hallway[];
    };
    /** The hallway out of the home, worked out once: null where the world has none. */
    private wayOut?: HallwayOut | null;
    /** The hallways as last laid, and the exit and the room its hallway opened from then. */
    private laid?: Pick<WorldSave, 'exit' | 'exitFrom'> & { hallways: LaidHallways };

    /** @param plan The plan the curated world is laid by: the game's own, or another in tests. */
    constructor(
        readonly seed: number,
        readonly save: WorldSave,
        private readonly overrides: LayoutOverrides = {},
        plan: WorldPlan = curatedWorld,
    ) {
        const { dream } = this;
        const isHandMade = dream.kind === 'curated' && !overrides.zone && !overrides.archetype;
        this.journeyEdition = save.journey ?? (save.exit ? 1 : isHandMade ? curatedJourney : latestJourney);
        useJourneyEdition(seed, this.journeyEdition);
        useDreamtStretches(seed, save.stretches ?? []);
        // Beyond the curated world's walls, the rules lay the world as they lay any other.
        useDream(seed, dream.kind === 'curated' ? defaultDream : dream);
        useHomeStreets(seed, dream.kind !== 'curated' && !overrides.zone && !overrides.archetype);
        if (isHandMade) {
            const [chunks, edges] = [roomsOf(plan), plannedEdgesOf(plan)];
            this.plan = { exit: plan.exit, chunks, edges, hallways: plannedHallways(plan.exit, chunks, edges) };
            this.adoptPlan(planVersion(plan));
        }
        const bays = hasOneSea(this.journeyEdition) ? this.journey?.bays : undefined;
        this.landForm = bays?.bays.length
            ? { bays, ...(climbsFromCliffs(this.journeyEdition) ? { climbs: true } : {}), ...this.levelStreets }
            : undefined;
        useLandForm(seed, this.landForm);
        this.discovered = new Set(save.discovered);
    }

    /** The middles of the streets of home on the way out and on the way back, where the land round them is laid level with them. */
    private get levelStreets(): Pick<LandForm, 'streets'> {
        const { journey } = this;
        if (!journey?.homeStreets || !joinsStreets(journey.edition)) return {};

        const { leavesAt, returnsFrom } = journey.homeStreets;
        const { chunkSize } = worldConfig;
        const middles = [leavesAt / 2, (returnsFrom + journey.length) / 2].map((along) => middleAt(this.seed, along));
        return { streets: middles.map(({ x, z }): Vec2 => [x * chunkSize, z * chunkSize]) };
    }

    /** True when the save changed since it was last stored. */
    get dirty(): boolean {
        return this.isDirty;
    }

    set dirty(isDirty: boolean) {
        this.isDirty = isDirty;
        if (isDirty) this.changes++;
    }

    /** Counts every change to the plan made here, but not those {@link adopt}ed: a mirror of it is out of step after one. */
    get revision(): number {
        return this.changes;
    }

    /** Takes over what a mirror of this world settled (`planMirror.ts`), as if it had been settled here. */
    adopt({ chunks, edges, others }: SaveChange): void {
        const put = <T>(known: Record<string, T>, changed: [string, T | undefined][]) => {
            for (const [key, value] of changed)
                if (value === undefined) delete known[key];
                else known[key] = value;
        };
        put(this.save.chunks, chunks);
        put(this.save.edges, edges);
        for (const key of others.gone) delete this.save[key];
        Object.assign(this.save, others.changed);
        // A stretch newly chosen lays the ground ahead anew; a room merely built changes only what was kept between rooms.
        if (others.changed.stretches) {
            useDreamtStretches(this.seed, others.changed.stretches);
            this.forgetGround();
        }
        this.kept = undefined;
        this.isDirty = true;
    }

    /** The kind of dream this world is, as its save names it. */
    get dream(): Dream {
        return savedDream(this.save);
    }

    /**
     * The chunk holding this world's way out: chosen the first time it is asked for, on ground not yet
     * visited and within reach of the bedroom, most often at the far end of the journey, then kept in the
     * save. Worlds previewing a zone or archetype have none.
     */
    get exit(): ChunkCoordinates | undefined {
        if (this.overrides.zone || this.overrides.archetype || this.planning) return undefined;
        if (this.plan) return this.plan.exit;
        if (!this.save.exit) {
            this.planning = true;
            this.memo = blankMemo();
            // Before planning, which tries exits out in the save: an exit saved alone means a world without a journey.
            this.save.journey = this.journeyEdition;
            try {
                this.save.exit = this.planJourney(journeyPlan(this.seed));
            } finally {
                this.planning = false;
                this.memo = undefined;
            }
            this.dirty = true;
        }
        return this.save.exit;
    }

    /**
     * The shape of this world's journey, or undefined where the world has none: previews, the curated world,
     * and worlds whose exit was chosen before there were journeys.
     */
    get journey(): JourneyPlan | undefined {
        if (this.overrides.zone || this.overrides.archetype || this.plan) return undefined;
        if (this.save.exit && !this.save.journey) return undefined;
        return journeyPlan(this.seed);
    }

    /** The hallway from the home to the first room of the dream, where the world has one: none where it starts in no bedroom. */
    private get hallwayOut(): HallwayOut | undefined {
        if (this.plan) return this.plan.hallways.find((hallway) => hallway.leads === 'out');
        if (this.wayOut === undefined) {
            const plan = this.journey;
            const { archetype } = this.save.chunks[chunkKey(bedroomConfig.chunk)] ?? { archetype: 'bedroom' };
            const from = plan && hallwaysFrom(plan.edition);
            this.wayOut = (from && archetype === 'bedroom' && hallwayOut(this.seed, plan, from)) || null;
        }
        return this.wayOut ?? undefined;
    }

    /** Whether the player sets off through their house at night, out of its front door, rather than from the bedroom's. */
    get startsInHouse(): boolean {
        return !this.overrides.zone && !this.overrides.archetype && this.hallwayOut?.from === 'house';
    }

    /** Whether the home stands on a street of its own, its front door opening straight onto it by day. */
    private get isHomeOnStreet(): boolean {
        return this.hallwayOut?.rooms.length === 0;
    }

    /** Whether a chunk is where the house stands at night, before the dream. */
    private isHouseAtNight({ x, z }: ChunkCoordinates): boolean {
        return x === bedroomConfig.house.x && z === bedroomConfig.house.z && this.startsInHouse;
    }

    /** The hallways of the world as they stand: the one to the exit only once the exit is chosen. */
    private get hallways(): LaidHallways {
        const { exit, exitFrom } = this.save;
        if (this.laid && this.laid.exit === exit && this.laid.exitFrom === exitFrom) return this.laid.hallways;

        const home = exit && exitFrom && !this.plan ? hallwayBetween(exitFrom, exit) : undefined;
        const out = this.hallwayOut;
        const standing = this.plan ? this.plan.hallways : [out, home].filter((hallway) => hallway !== undefined);
        const hallways: LaidHallways = {
            rooms: new Map(
                standing.flatMap((hallway) =>
                    hallway.rooms.map((room, step) => [chunkKey(room), { hallway, step }] as const),
                ),
            ),
            mouths: new Map(
                standing.flatMap((hallway) => mouthsOf(this.seed, hallway).map((mouth) => [mouth.key, mouth] as const)),
            ),
            dreamDoors: standing.map((hallway) => {
                const { beyond } = hallway;
                const room = thresholdOf(hallway);
                return { room, beyond, key: edgeKey(room, sideToward(room, beyond)) };
            }),
        };
        this.laid = { exit, exitFrom, hallways };
        return hallways;
    }

    /** The doors between the hallways of home and the dream, as far as the hallways are laid. */
    get dreamDoors(): readonly DreamDoor[] {
        return this.overrides.zone || this.overrides.archetype ? [] : this.hallways.dreamDoors;
    }

    /** The hallway a chunk is a room of, and how many rooms from its end at home it lies. */
    private hallwayAt(coordinates: ChunkCoordinates): { hallway: Hallway; step: number } | undefined {
        if (this.overrides.zone || this.overrides.archetype) return undefined;

        return this.hallways.rooms.get(chunkKey(coordinates));
    }

    /**
     * An edge of a hallway, or of the house it sets off from: where the hallway crosses it, or else a wall.
     * Undefined for any other edge, and for one whose whole shape the curated world's plan gives.
     */
    private hallwayEdge(key: string): EdgeShape | undefined {
        if (this.overrides.zone || this.overrides.archetype || typeof this.plan?.edges[key] === 'object')
            return undefined;

        const { rooms, mouths } = this.hallways;
        const mouth = mouths.get(key);
        if (!mouth) {
            const isHome = (chunk: ChunkCoordinates) => rooms.has(chunkKey(chunk)) || this.isHouseAtNight(chunk);
            return chunksOfEdge(key).some(isHome) ? { kind: 'wall' } : undefined;
        }
        if (mouth.kind === 'open') return { kind: 'open' };

        const half = mouth.width / 2;
        return {
            kind: 'door',
            start: toCentimetres(mouth.along - half),
            end: toCentimetres(mouth.along + half),
        };
    }

    /** The room of a lock that a chunk is, or the one a lift goes down to, as the way out of it; undefined where it is neither. */
    private lockRoomAt({ x, z }: ChunkCoordinates): LockRoom | undefined {
        const isHere = ({ room }: LockRoom) => room.x === x && room.z === z;
        const { locks, lifts } = this.save;
        return (locks && Object.values(locks).find(isHere)) ?? (lifts && Object.values(lifts).find(isHere));
    }

    /** What a room of a lock or a lift is of: the metro, off one of its lines, and else the back of whatever place it is. */
    private lockZoneOf({ room, opens }: LockRoom): 'metro' | 'service' {
        return this.zoneOf(neighborOf(room, opens)) === 'metro' ? 'metro' : 'service';
    }

    /** The lobby of a room outside the band that a way up out of the metro goes down to; undefined where it is a lock's. */
    private lobbyOf(lock: LockRoom): 'metroStairLobby' | 'metroLiftLobby' | undefined {
        const wayUp = Object.values(this.save.lifts ?? {}).find((each) => each === lock);
        return wayUp && (wayUp.by === 'stair' ? 'metroStairLobby' : 'metroLiftLobby');
    }

    /** The chunk the lift or the emergency stair in a chunk goes to: from the hut out in the open to the room under the ground, or back. */
    liftFarEnd(coordinates: ChunkCoordinates): ChunkCoordinates | undefined {
        const { lifts = {} } = this.save;
        const below = lifts[chunkKey(coordinates)];
        if (below) return below.room;

        const above = Object.entries(lifts).find(
            ([, { room }]) => room.x === coordinates.x && room.z === coordinates.z,
        );
        return above && chunkOfKey(above[0]);
    }

    /**
     * Settles which rooms the walk is nearing at `here` have an emergency stair, and where each goes, before anything round either of its ends
     * is decided: off a line of the metro, up to the open country, or out there, and down to the metro.
     */
    private settleLifts(here: ChunkCoordinates): void {
        const plan = this.journey;
        if (!plan || !laysMetro(plan.edition)) return;

        for (const [dx, dz] of lockAhead) {
            const room = { x: here.x + dx, z: here.z + dz };
            const zone = this.zoneOf(room);
            const isBelow = zone === 'metro';
            if (!isBelow && !mayHoldLift(this.seed, room, zone)) continue;

            const random = new SeededRandom(hash(this.seed, room.x, room.z, 'lift'));
            if (random.next() >= liftConfig.odds[isBelow ? 'below' : 'above']) continue;

            const ends = this.liftBetween(plan, room, random);
            if (!ends) continue;

            this.save.lifts = { ...this.save.lifts, [chunkKey(ends.above)]: { ...ends.below, by: 'stair' } };
            this.dirty = true;
        }
    }

    /** The two ends of a lift from `room`, whichever of them it is to be, to one as far off along the walk as a lift goes, on ahead where it can. */
    private liftBetween(
        plan: JourneyPlan,
        room: ChunkCoordinates,
        random: SeededRandom,
    ): { below: LockRoom; above: ChunkCoordinates } | undefined {
        const from = placeOf(plan, room)?.along;
        if (from === undefined) return undefined;

        const { least, most, tries, apart } = liftConfig;
        const besideLine = (chunk: ChunkCoordinates) => this.lockBeside(chunk, lockConfig.fits[1], apart);
        const isBelow = this.zoneOf(room) === 'metro';
        const lobby = isBelow ? besideLine(room) : undefined;
        if (isBelow ? !lobby : !this.mayHoldLiftHead(plan, room)) return undefined;

        const far = [...plan.places].flatMap(([key, { along, deadEnd }]) => {
            const away = along - from;
            if (deadEnd !== undefined || Math.abs(away) < least || Math.abs(away) > most) return [];

            const chunk = chunkOfKey(key);
            const zone = this.zoneOf(chunk);
            return (isBelow ? mayHoldLift(this.seed, chunk, zone) : zone === 'metro')
                ? [{ chunk, isAhead: away > 0 }]
                : [];
        });
        const inTurn = random.shuffle(far).sort((a, b) => Number(b.isAhead) - Number(a.isAhead));
        for (const { chunk } of inTurn.slice(0, tries)) {
            const below = lobby ?? besideLine(chunk);
            const above = isBelow ? chunk : room;
            if (below && this.mayHoldLiftHead(plan, above)) return { below, above };
        }
        return undefined;
    }

    /** Whether the hut of a lift may stand in a chunk of open country: nobody has been near it, and nothing else is to be there. */
    private mayHoldLiftHead(plan: JourneyPlan, chunk: ChunkCoordinates): boolean {
        const zone = this.zoneOf(chunk);
        return (
            mayHoldLift(this.seed, chunk, zone) &&
            placeOf(plan, chunk)?.deadEnd === undefined &&
            !this.save.lifts?.[chunkKey(chunk)] &&
            this.mayHoldOnceOnly(plan, chunk, zone) &&
            (zone !== 'backyards' || this.isWalkedToCrossing(chunk))
        );
    }

    /**
     * Whether a room of the railway is open to a crossing beside it, and that to a street, so that nobody is shut in on the line,
     * and no other lift comes up beside that crossing.
     */
    private isWalkedToCrossing(chunk: ChunkCoordinates): boolean {
        return this.memoised(() =>
            sides.some((side) => {
                const beside = neighborOf(chunk, side);
                return (
                    this.chunk(beside).archetype === 'levelCrossing' &&
                    this.edge(edgeKey(chunk, side)).kind === 'open' &&
                    !this.save.lifts?.[chunkKey(neighborOf(beside, side))] &&
                    sides.some(
                        (way) =>
                            this.edge(edgeKey(beside, way)).kind !== 'wall' &&
                            isStreetRoom(this.chunk(neighborOf(beside, way)).archetype),
                    )
                );
            }),
        );
    }

    /** An edge of the room of a lock or of a lift: its door onto the walk, or else a wall. Undefined for any other edge. */
    private lockEdge(key: string): EdgeShape | undefined {
        if (!this.save.locks && !this.save.lifts) return undefined;

        const lock = chunksOfEdge(key)
            .map((chunk) => this.lockRoomAt(chunk))
            .find((each) => each !== undefined);
        if (!lock) return undefined;
        if (edgeKey(lock.room, lock.opens) !== key) return { kind: 'wall' };

        return this.shapeEdge(
            'door',
            new SeededRandom(hash(this.seed, key, 'lock')),
            lockConfig.doorWidth,
            worldConfig.chunkSize / 2,
        );
    }

    /** Where the lock on the bed in a chunk of the sea lets out: into the room of another chunk. None where it goes nowhere. */
    lockRoomOf(sea: ChunkCoordinates): ChunkCoordinates | undefined {
        return this.save.locks?.[chunkKey(sea)]?.room;
    }

    /** The chunk of the sea a lock's room is the other end of. */
    lockSeaOf({ x, z }: ChunkCoordinates): ChunkCoordinates | undefined {
        const found = Object.entries(this.save.locks ?? {}).find(([, { room }]) => room.x === x && room.z === z);
        if (!found) return undefined;

        const [seaX, seaZ] = found[0].split(',').map(Number);
        return { x: seaX, z: seaZ };
    }

    /**
     * Settles where the lock in a chunk of the sea lets out, as the chunk is saved, and keeps it: beside a room of
     * the walk nobody has come to yet, as deep under the ground as the bed is, among others under a roof, on the outside of
     * the band, where there is nothing else.
     */
    private settleLock(sea: ChunkCoordinates): void {
        const plan = this.journey;
        const inland = this.coast?.inlandOf(sea);
        const from = plan && inland && placeOf(plan, inland)?.along;
        if (!plan || from === undefined || this.lockRoomOf(sea) || !this.leadsAshore(sea)) return;

        const lock = this.lockOut(sea, from);
        if (!lock) return;

        this.save.locks = { ...this.save.locks, [chunkKey(sea)]: lock };
        this.dirty = true;
    }

    /** Where a lock in a chunk of the sea could let out, from a shore `from` along the walk: best on ahead, or there alone. */
    private lockOut(
        sea: ChunkCoordinates,
        from: number,
        aheadOnly = false,
        beside = this.lockBeside.bind(this),
    ): LockRoom | undefined {
        const plan = this.journey;
        if (!plan) return undefined;

        const inland = this.coast?.inlandOf(sea);
        const ashore = this.zoneOf(inland ?? sea);
        const waysThatFit = (fit: LockFit) => {
            const ways = [...plan.places].flatMap(([key, { along, deadEnd }]) => {
                const ahead = along - from;
                const isFar = Math.abs(ahead) >= lockConfig.least && Math.abs(ahead) <= lockConfig.most;
                if (deadEnd !== undefined || !isFar || (aheadOnly && ahead < 0)) return [];

                const [x, z] = key.split(',').map(Number);
                // Few rooms have space beside them, and how deep each lies is dear to work out.
                const way = beside({ x, z }, fit);
                if (!way || !this.isAsDeep({ x, z }, sea, fit)) return [];
                // Best on ahead, and best of all into another kind of place.
                const isElsewhere = this.zoneOf({ x, z }) !== ashore;
                return [{ way, rank: (ahead > 0 ? 2 : 0) + (isElsewhere ? 1 : 0) }];
            });
            const best = Math.max(...ways.map(({ rank }) => rank));
            return ways.filter(({ rank }) => rank === best).map(({ way }) => way);
        };
        const found = this.memoised(() => {
            const [closest, looser] = lockConfig.fits;
            const ways = waysThatFit(closest);
            return ways.length ? ways : waysThatFit(looser);
        });
        return found.length ? new SeededRandom(hash(this.seed, sea.x, sea.z, 'lock')).pick(found) : undefined;
    }

    /**
     * Settles which of the deep places the walk is nearing at `here` have a lock beside them, and whose shore each lets out
     * off: the same lock as {@link settleLock}'s, met from its other end.
     */
    private settleDeepLocks(here: ChunkCoordinates): void {
        if (!this.journey?.bays) return;

        for (const [dx, dz] of lockAhead) {
            const room = { x: here.x + dx, z: here.z + dz };
            const random = new SeededRandom(hash(this.seed, room.x, room.z, 'lock below'));
            if (random.next() >= lockConfig.below.odds || !deepPlaces.includes(this.zoneOf(room))) continue;

            for (const fit of lockConfig.fits) {
                const beside = this.lockBeside(room, fit, lockConfig.below.apart);
                const bed = beside && this.bedFor(room, fit, random);
                if (!bed) continue;

                this.save.locks = { ...this.save.locks, [chunkKey(bed)]: beside };
                this.dirty = true;
                break;
            }
        }
    }

    /** A chunk of the sea nobody has been near, as deep as a lock stands, for one beside `room` to let out in. */
    private bedFor(room: ChunkCoordinates, fit: LockFit, random: SeededRandom): ChunkCoordinates | undefined {
        const plan = this.journey;
        const from = plan && placeOf(plan, room)?.along;
        const within = archetypes.seaHatch.offshore?.[this.seaProfile];
        if (!plan || from === undefined || !within) return undefined;

        const { least, most, below } = lockConfig;
        const shores = [...plan.places].filter(([, { along, deadEnd }]) => {
            const away = Math.abs(along - from);
            return deadEnd === undefined && away >= least && away <= most && !this.mayBeReshaped(plan, along);
        });
        if (!shores.length) return undefined;

        const [outX, outZ] = this.outToSea;
        for (let left = below.tries; left > 0; left--) {
            const [x, z] = random.pick(shores)[0].split(',').map(Number);
            const out = random.range(...below.out);
            const bed = { x: Math.round(x + outX * out), z: Math.round(z + outZ * out) };
            if (!this.isSea(bed) || this.isCommitted(bed) || this.lockRoomOf(bed)) continue;

            const inland = this.coast?.inlandOf(bed);
            const deep = this.offshoreIn(bed);
            // Whoever came out under a cliff, or past a headland, would find no way up.
            if (
                !inland ||
                !this.leadsAshore(bed) ||
                deepPlaces.includes(this.zoneOf(inland)) ||
                deep < within[0] ||
                deep >= within[1]
            )
                continue;
            if (this.isAsDeep(room, bed, fit)) return bed;
        }
        return undefined;
    }

    /** Whether a room of the walk under a roof lies about as deep as the bed of the sea in `bed`, and under the ground. */
    private isAsDeep(room: ChunkCoordinates, bed: ChunkCoordinates, { level: apart, under }: LockFit): boolean {
        const zone = this.zoneOf(room);
        if (zones[zone].enclosure !== 'indoor' || lockConfig.never.includes(zone)) return false;

        const level = this.levelAhead(room);
        return Math.abs(level - this.elevation(bed)) <= apart && landHeight(this.seed, middleOf(room)) - level >= under;
    }

    /** The level of a room of the walk nobody has been near, kept once worked out: every lock asks it of the same hundreds of them. */
    private levelAhead(room: ChunkCoordinates): number {
        const key = chunkKey(room);
        const level = this.save.chunks[key]?.elevation ?? this.levelsAhead.get(key) ?? this.elevation(room);
        this.levelsAhead.set(key, level);
        return level;
    }

    /** Whether the rooms beside a room are all under a roof, and the walk round it mostly, so that nobody is out in the open again a door on from it. */
    private isRoofedRound(room: ChunkCoordinates, { roofed: share }: LockFit): boolean {
        const isOpen = (chunk: ChunkCoordinates) =>
            this.onBand(chunk) && zones[this.zoneOf(chunk)].enclosure !== 'indoor';
        if (sides.some((side) => isOpen(neighborOf(room, side)))) return false;

        const round = lockRoofOffsets
            .map(([dx, dz]) => ({ x: room.x + dx, z: room.z + dz }))
            .filter((chunk) => this.onBand(chunk));
        return round.filter((chunk) => !isOpen(chunk)).length >= round.length * share;
    }

    /** The bay of the coast a room of the walk lies by, where that is a cove. */
    private coveBy(room: ChunkCoordinates): number | undefined {
        const bays = this.journey?.bays;
        const bay = bays && this.coast?.bayOf(room);
        return bay !== undefined && bays?.kinds[bay] === 'cove' ? bay : undefined;
    }

    /**
     * Settles the way out of a cove along the bed, once as much of the dream is chosen as it may lead to: a lock as near the
     * foot of the way down as there is one that lets out on ahead, further than the way back up would take anyone.
     */
    private settleWayOut(bay: number): void {
        const { save, journey } = this;
        if (!journey || save.waysOut?.[bay] !== undefined) return;

        const found = this.memoised(() => this.wayOutOf(bay));
        if (found) save.locks = { ...save.locks, [chunkKey(found.way.bed)]: found.lock };
        save.waysOut = { ...save.waysOut, [bay]: found?.way ?? null };
        this.dirty = true;
    }

    private wayOutOf(bay: number): { way: WayOut; lock: LockRoom } | undefined {
        const { coast, journey } = this;
        if (!coast || !journey) return undefined;

        const shores = [...journey.places].flatMap(([key, { along, deadEnd }]) => {
            const [x, z] = key.split(',').map(Number);
            if (deadEnd !== undefined || coast.bayOf({ x, z }) !== bay) return [];

            const down = sides.find(
                (side) => this.isSea(neighborOf({ x, z }, side)) && this.edge(edgeKey({ x, z }, side)).kind !== 'wall',
            );
            return down ? [{ shore: neighborOf({ x, z }, down), along }] : [];
        });
        const [outX, outZ] = this.outToSea;
        const { far, aside } = wayOutConfig;
        // Which rooms have space beside them is the same for every bed, and there are dozens of beds to try.
        const known = new Map<string, LockRoom | undefined>();
        const beside = (room: ChunkCoordinates, fit: LockFit): LockRoom | undefined => {
            const key = `${chunkKey(room)} ${lockConfig.fits.indexOf(fit)}`;
            if (!known.has(key)) known.set(key, this.lockBeside(room, fit));
            return known.get(key);
        };
        for (const { shore, along } of shores) {
            const beds = far.flatMap((out) =>
                aside.map((by) => ({
                    x: Math.round(shore.x + outX * out - outZ * by),
                    z: Math.round(shore.z + outZ * out + outX * by),
                })),
            );
            for (const bed of beds) {
                const isOff = this.isSea(bed) && coast.bayOf(bed) === bay && this.leadsAshore(bed);
                const deep = isOff ? this.offshoreIn(bed) : 0;
                if (deep < wayOutConfig.out[0] || deep > wayOutConfig.out[1] || this.isCommitted(bed)) continue;

                const lock = this.lockOut(bed, along, true, beside);
                // Asked last, since laying out the edges along the row is the dearest of these.
                if (lock && this.isStraightWay(shore, bed)) return { way: { shore, bed }, lock };
            }
        }
        return undefined;
    }

    /** Whether the row of lamps between two chunks of the sea would keep clear of every wall that closes its rooms. */
    private isStraightWay(shore: ChunkCoordinates, bed: ChunkCoordinates): boolean {
        const { chunkSize } = worldConfig;
        const [from, to] = [middleOf(shore), middleOf(bed)];
        const steps = Math.ceil(distanceBetween(from, to));
        return Array.from({ length: steps + 1 }, (_, step) => step / steps).every((part) => {
            const [x, z] = [lerp(from[0], to[0], part), lerp(from[1], to[1], part)];
            const chunk = chunkAt(x, z, chunkSize);
            const [u, v] = [x - chunk.x * chunkSize, z - chunk.z * chunkSize];
            const off = { n: v, s: chunkSize - v, w: u, e: chunkSize - u } satisfies Record<Side, number>;
            return sides.every(
                (side) => off[side] >= lampsOutConfig.clear || this.edge(edgeKey(chunk, side)).kind !== 'wall',
            );
        });
    }

    /** The row of lamps to the way out of a cove, where it goes through a chunk of its sea or close beside it. */
    private lampsIn(chunk: ChunkCoordinates): LampRow | undefined {
        const bay = this.coveBy(chunk);
        const way = bay === undefined ? this.save.lampsHome : this.save.waysOut?.[bay];
        if (!way || !this.isSea(chunk)) return undefined;

        const { chunkSize } = worldConfig;
        const { border, clear } = lampsOutConfig;
        const [from, to] = [middleOf(way.shore), middleOf(way.bed)];
        const within = ([x, z]: Vec2): Vec2 => [x - chunk.x * chunkSize, z - chunk.z * chunkSize];
        const room = { x0: 0, z0: 0, x1: chunkSize, z1: chunkSize };
        const row = [within(from), within(to)] as const;
        const steps = Math.ceil(distanceBetween(...row));
        const passes = Array.from({ length: steps + 1 }, (_, step) => step / steps).some(
            (part) =>
                distanceToRect([lerp(row[0][0], row[1][0], part), lerp(row[0][1], row[1][1], part)], room) < clear,
        );
        if (!passes) return undefined;

        const lamps = lampsOut(this.seed, from, to).flatMap((at): Vec2[] => {
            const { x, z } = chunkAt(at[0], at[1], chunkSize);
            if (x !== chunk.x || z !== chunk.z) return [];

            const [u, v] = within(at);
            return [[clamp(u, border, chunkSize - border), clamp(v, border, chunkSize - border)]];
        });
        return { from: row[0], to: row[1], lamps };
    }

    /** Whether what lies `along` the band may yet be laid otherwise, by the next choice of the dream. */
    private mayBeReshaped(plan: JourneyPlan, along: number): boolean {
        const next = this.save.journey ? nextStretch(this.seed) : undefined;
        return next !== undefined && along >= this.reshapedFrom(plan, next.border);
    }

    /**
     * Where the room of a lock could stand outside the band against `room`, a built one nobody has been near, and `apart`
     * chunks from any other lock's, if anywhere.
     */
    private lockBeside(room: ChunkCoordinates, fit: LockFit, apart: number = lockConfig.apart): LockRoom | undefined {
        const { journey } = this;
        const zone = this.zoneOf(room);
        if (!journey || zones[zone].enclosure !== 'indoor' || isLand(zone) || isSkyway(zone)) return undefined;
        if (this.isBuilt(room) || this.isHome(room) || this.isExit(room) || this.isLanding(room)) return undefined;
        const place = placeOf(journey, room);
        if (!place || place.deadEnd !== undefined || this.mayBeReshaped(journey, place.along)) return undefined;

        for (const side of sides) {
            const beside = neighborOf(room, side);
            const isEmpty =
                !placeOf(journey, beside) &&
                !this.isSea(beside) &&
                !this.isHome(beside) &&
                !this.planned(beside) &&
                !this.isCommitted(beside) &&
                !(edgeKey(room, side) in this.save.edges);
            const isApart = [...Object.values(this.save.locks ?? {}), ...Object.values(this.save.lifts ?? {})].every(
                (lock) => Math.max(Math.abs(lock.room.x - beside.x), Math.abs(lock.room.z - beside.z)) >= apart,
            );
            if (isEmpty && isApart)
                return this.isRoofedRound(room, fit) ? { room: beside, opens: oppositeSide[side] } : undefined;
        }
        return undefined;
    }

    /** The room a world holds but once that stands in a chunk of `zone`, if one does. */
    private onceOnlyAt({ x, z }: ChunkCoordinates, zone: ZoneId): OnceOnlyRoom | undefined {
        const { once } = this.save;
        return onceOnlyRooms.find((room) => {
            const at = once?.[room];
            return at && at.x === x && at.z === z && archetypes[room].zone === zone;
        });
    }

    /**
     * Settles where each room of which a world holds one (`design/onceOnly.ts`) stands, before the first room of its place is
     * saved: on the way on from `here`, so whoever walks through that place comes on it.
     */
    private settleOnceOnly(here: ChunkCoordinates): void {
        const plan = this.journey;
        if (!plan) return;

        for (const room of onceOnlyRooms) {
            const { zone } = archetypes[room];
            const at = this.save.once?.[room];
            // A place chosen before the walk turned another way may be one no longer.
            if (at && (this.zoneOf(at) === zone || this.isLionsBed(at))) continue;

            const isNear = decidedAround.some(([dx, dz]) => {
                const chunk = { x: here.x + dx, z: here.z + dz };
                return !this.isCommitted(chunk) && this.zoneOf(chunk) === zone;
            });
            if (!isNear) continue;

            const tunnel = room === 'wolfTunnel' ? this.tunnelOut(plan, here) : undefined;
            const hall = room === 'lionHall' ? this.hallOnTheWay(plan, here) : undefined;
            const place = room === 'wolfTunnel' ? tunnel?.room : (hall?.first ?? this.placeOnTheWay(plan, here, zone));
            if (!place) continue;

            Object.assign(this.save.edges, tunnel?.edges, hall?.edges);
            Object.assign(this.save.chunks, hall?.chunks);
            this.save.once = { ...this.save.once, [room]: place };
            this.dirty = true;
        }
    }

    /**
     * The room of `zone` that something met but once stands best in: on the way on from `here`, a room in from the first of
     * its place where the way has another, or else the nearest on foot.
     */
    private placeOnTheWay(plan: JourneyPlan, here: ChunkCoordinates, zone: ZoneId): ChunkCoordinates | undefined {
        return this.memoised(() => {
            const mayHold = (chunk: ChunkCoordinates) => this.mayShutOnceOnly(plan, chunk, zone);
            const [first, second] = this.wayAhead(here).filter(mayHold);
            return second ?? first ?? this.roomsWithin(here, (chunk) => this.onBand(chunk)).find(mayHold);
        });
    }

    /** Whether a room met but once may stand in a chunk of `zone` that no more than doors lead into already. */
    private mayShutOnceOnly(plan: JourneyPlan, chunk: ChunkCoordinates, zone: ZoneId): boolean {
        return this.zoneOf(chunk) === zone && this.mayHoldOnceOnly(plan, chunk, zone) && this.isShut(chunk);
    }

    /** Whether no more than doors lead into a room, as far as its edges are settled. */
    private isShut(chunk: ChunkCoordinates): boolean {
        return sides.every((side) => {
            const saved = this.save.edges[edgeKey(chunk, side)];
            return !saved || saved.kind === 'wall' || saved.kind === 'door';
        });
    }

    /**
     * The hall of the lion over several rooms with nothing between them, on the way on from `here`: the greatest there is room for,
     * in from the first room of its place where it can be. `first` is its north-west room. All its rooms are settled at once, the lion
     * turned to the way in. None where not even two rooms will do.
     */
    private hallOnTheWay(plan: JourneyPlan, here: ChunkCoordinates): LaidHall | undefined {
        const { zone } = archetypes.lionHall;
        const way = this.memoised(() => this.wayAhead(here));
        const inTurn = (mayHold: (chunk: ChunkCoordinates) => boolean) => {
            const [first, ...others] = this.memoised(() => way.filter(mayHold));
            return first ? [...others, first] : others;
        };
        return (
            this.greatHall(
                here,
                way,
                inTurn((chunk) => this.mayGiveWay(plan, chunk, zone)),
                (chunk) => this.mayGiveWay(plan, chunk, zone),
            ) ??
            this.levelHall(
                way,
                inTurn((chunk) => this.mayShutOnceOnly(plan, chunk, zone)),
                (chunk) => this.mayShutOnceOnly(plan, chunk, zone),
            )
        );
    }

    /** Whether a room nobody has been near may give way to a hall of `zone` on a floor of its own, no more than doors leading into it already. */
    private mayGiveWay(plan: JourneyPlan, chunk: ChunkCoordinates, zone: ZoneId): boolean {
        return this.zoneOf(chunk) === zone && this.isUntouched(plan, chunk, zone) && this.isShut(chunk);
    }

    /**
     * The hall of the lion as large as it comes (`greatHallRooms`), over one of the rooms `inTurn`. Nine rooms of a palace hardly
     * ever lie on one floor, so it lies on one that many of theirs and of the rooms round them share, and only where the way on still
     * comes into it on the level, and everyone still comes to every room they could.
     */
    private greatHall(
        here: ChunkCoordinates,
        way: readonly ChunkCoordinates[],
        inTurn: readonly ChunkCoordinates[],
        mayHold: (chunk: ChunkCoordinates) => boolean,
    ): LaidHall | undefined {
        let tries = wideHallConfig.tries;
        for (const block of this.memoised(() => this.blocksFor(way, inTurn, mayHold))) {
            const [reached, floors] = this.memoised(() => [this.reachedRound(here, block), this.floorsRound(block)]);
            for (const level of floors.slice(0, wideHallConfig.floors)) {
                if (tries-- === 0) return undefined;

                const wayIn = this.supposing(block, level, () => {
                    const into = this.wayInto(block, way);
                    if (!into?.isOnTheWay || this.edge(into.edge).kind === 'wall') return undefined;

                    const now = this.reachedRound(here, block);
                    if (![...reached].every((key) => now.has(key))) return undefined;

                    // The way on may change its mind with the floors, so this asks for it anew.
                    const intoNow = this.wayInto(block, this.wayAhead(here));
                    return intoNow?.isOnTheWay ? intoNow : undefined;
                });
                if (wayIn) return this.laidHall(block, wayIn, level);
            }
        }
        return undefined;
    }

    /** The blocks the greatest hall may lie over, part of each one of the rooms `inTurn`: first those the way comes into by the middle of a wall. */
    private blocksFor(
        way: readonly ChunkCoordinates[],
        inTurn: readonly ChunkCoordinates[],
        mayHold: (chunk: ChunkCoordinates) => boolean,
    ): RoomBlock[] {
        const byFirst = new Map(
            inTurn
                .flatMap((room) => blocksRound(room, greatHallRooms))
                .map((block) => [chunkKey(block.rooms[0]), block]),
        );
        const isFree = ({ rooms, within }: RoomBlock) =>
            rooms.every((room) => mayHold(room) && !this.isBySea(room) && chunkKey(room) !== chunkKey(way[0])) &&
            within.every((edge) => !(edge in this.save.edges) && !this.sealed(edge));
        const turnOf = (block: RoomBlock) => {
            const wayIn = this.wayInto(block, way);
            return wayIn && isByMiddle(block, wayIn) ? 0 : 1;
        };
        return [...byFirst.values()]
            .filter(isFree)
            .map((block) => ({ block, turn: turnOf(block) }))
            .sort((a, b) => a.turn - b.turn)
            .map(({ block }) => block);
    }

    /** The floors of a block's rooms and of the rooms round it, those more of them lie on first. */
    private floorsRound({ rooms }: RoomBlock): number[] {
        const near = new Map(
            rooms
                .flatMap((room) => [room, ...sides.map((side) => neighborOf(room, side))])
                .map((room) => [chunkKey(room), room]),
        );
        const counts = new Map<number, number>();
        for (const room of near.values()) {
            if (isLand(this.zoneOf(room)) || !this.onBand(room)) continue;

            const level = this.elevation(room);
            counts.set(level, (counts.get(level) ?? 0) + 1);
        }
        return [...counts].sort(([, a], [, b]) => b - a).map(([level]) => level);
    }

    /** The rooms of the band someone at `here` comes to on foot without going far round a block, but for the block's own. */
    private reachedRound(here: ChunkCoordinates, { rooms }: RoomBlock): Set<string> {
        const within = wideHallConfig.reach;
        const [first, last] = [rooms[0], rooms[rooms.length - 1]];
        const [x0, x1] = [Math.min(first.x, here.x) - within, Math.max(last.x, here.x) + within];
        const [z0, z1] = [Math.min(first.z, here.z) - within, Math.max(last.z, here.z) + within];
        const own = new Set(rooms.map(chunkKey));
        const reached = this.roomsWithin(
            here,
            (chunk) => chunk.x >= x0 && chunk.x <= x1 && chunk.z >= z0 && chunk.z <= z1 && this.onBand(chunk),
        );
        return new Set(reached.map(chunkKey).filter((key) => !own.has(key)));
    }

    /** What `read` makes of the world with a block laid as one hall on the floor `level`, and nothing of it kept. */
    private supposing<T>(block: RoomBlock, level: number, read: () => T): T {
        const { chunks, edges } = this.laidHall(block, undefined, level);
        Object.assign(this.save.chunks, chunks);
        Object.assign(this.save.edges, edges);
        this.forgetGround();
        try {
            return this.memoised(read);
        } finally {
            for (const key of Object.keys(chunks)) delete this.save.chunks[key];
            for (const key of Object.keys(edges)) delete this.save.edges[key];
            this.forgetGround();
        }
    }

    /** The hall over two rooms, or four in a square, that lie on one floor as they are: part of it one of the rooms `inTurn`. */
    private levelHall(
        way: readonly ChunkCoordinates[],
        inTurn: readonly ChunkCoordinates[],
        mayHold: (chunk: ChunkCoordinates) => boolean,
    ): LaidHall | undefined {
        return this.memoised(() => {
            const isOneFloor = ({ rooms, within }: RoomBlock) =>
                rooms.every((each) => mayHold(each) && this.elevation(each) === this.elevation(rooms[0])) &&
                within.every((edge) => !(edge in this.save.edges) && !this.sealed(edge));
            const block = [squaresRound, pairsRound]
                .flatMap((halvesRound) => inTurn.flatMap(halvesRound))
                .find(isOneFloor);
            return block && this.laidHall(block, this.wayInto(block, way), this.elevation(block.rooms[0]));
        });
    }

    /** The hall over a block of rooms on the floor `level`, the lion looking at `wayIn`, whose door goes by the middle of its wall. */
    private laidHall(block: RoomBlock, wayIn: WayIntoBlock | undefined, level: number): LaidHall {
        const { rooms, within } = block;
        const [first] = rooms;
        const isGreat = rooms.length === greatHallRooms ** 2;
        const edges: Record<string, EdgeShape> = Object.fromEntries(within.map((edge) => [edge, { kind: 'open' }]));
        if (wayIn?.isOnTheWay && !(wayIn.edge in this.save.edges)) edges[wayIn.edge] = doorByMiddle(block, wayIn);
        const record = ({ x, z }: ChunkCoordinates): ChunkRecord => ({
            zone: archetypes.lionHall.zone,
            archetype: 'lionHall',
            variant: hallVariantOf({
                looks: wayIn?.side ?? 's',
                ...(isGreat ? { cell: [x - first.x, z - first.z] } : {}),
            }),
            elevation: level,
            mood: this.overrides.mood ?? roomMood('lionHall', 'solitary'),
        });
        return { first, edges, chunks: Object.fromEntries(rooms.map((room) => [chunkKey(room), record(room)])) };
    }

    /** The way into a block of rooms: where the `way` on comes into them on the level, or else any there is. */
    private wayInto({ rooms }: RoomBlock, way: readonly ChunkCoordinates[]): WayIntoBlock | undefined {
        const isWithin = ({ x, z }: ChunkCoordinates) => rooms.some((room) => room.x === x && room.z === z);
        const entered = way.findIndex(isWithin);
        const from = way[entered - 1];
        if (from && this.crossing(from, way[entered])?.raised === false) {
            const [room, side] = [way[entered], sideToward(way[entered], from)];
            return { room, side, edge: edgeKey(room, side), isOnTheWay: true };
        }
        return rooms
            .flatMap((room) => sides.map((side) => ({ room, side, edge: edgeKey(room, side), isOnTheWay: false })))
            .find(({ room, side, edge }) => !isWithin(neighborOf(room, side)) && this.edge(edge).kind !== 'wall');
    }

    /** The rooms of the way on from `here`, itself the first, as far as they are foreseen. */
    private wayAhead(here: ChunkCoordinates): ChunkCoordinates[] {
        const way = [here];
        while (way.length < onceOnlyAhead) {
            const last = way[way.length - 1];
            const onward = this.onwardFrom(last, false);
            if (!onward) break;

            way.push(neighborOf(last, onward));
        }
        return way;
    }

    /**
     * The room of the way on from `here` that the wolf's tunnel stands in (`design/archetypes/wolfTunnel.ts`), and the edges
     * to settle for it to be the only way on: the last room of the swamp where that can be, or else one as near to it as can.
     */
    private tunnelOut(
        plan: JourneyPlan,
        here: ChunkCoordinates,
    ): { room: ChunkCoordinates; edges: Record<string, EdgeShape> } | undefined {
        const { zone } = archetypes.wolfTunnel;
        return this.memoised(() => {
            const way = this.wayAhead(here);
            const isSwamp = (chunk: ChunkCoordinates | undefined) => !!chunk && this.zoneOf(chunk) === zone;
            const first = way.findIndex(isSwamp);
            const past = way.findIndex((chunk, index) => index > first && !isSwamp(chunk));
            // Where the shore runs beside it all, whoever will may wade round it.
            let besideSea: ReturnType<WorldLayout['tunnelOut']>;
            for (let index = (past < 0 ? way.length : past) - 1; first >= 0 && index >= first; index--) {
                const [room, next] = [way[index], way[index + 1]];
                if (index === 0 || !next || !this.leadsOut(plan, room, next)) continue;

                const only = this.onlyWay(plan, here, room, next);
                if (only && !only.byShore) return { room, edges: only.edges };
                if (only) besideSea ??= { room, edges: only.edges };
            }
            return besideSea;
        });
    }

    /** Whether the wolf's tunnel may stand in `room` and come out in `next`: on open land that nobody has been near. */
    private leadsOut(plan: JourneyPlan, room: ChunkCoordinates, next: ChunkCoordinates): boolean {
        if (!this.mayHoldOnceOnly(plan, room, archetypes.wolfTunnel.zone)) return false;
        if (!isLand(this.zoneOf(next)) || this.isCommitted(next) || this.isExit(next)) return false;

        return !this.isBySea(room) && !this.isBySea(next) && this.crossing(room, next)?.raised === false;
    }

    /**
     * The edges round the way from `room` to `next` as they must be for nobody on their way from `here` to get past but by
     * it: that way itself, and walls right across the walk. None where a room already built stands in the way of one.
     * `byShore`, both sides of it still open onto the beach.
     */
    private onlyWay(
        plan: JourneyPlan,
        here: ChunkCoordinates,
        room: ChunkCoordinates,
        next: ChunkCoordinates,
    ): { edges: Record<string, EdgeShape>; byShore: boolean } | undefined {
        const alongOf = (chunk: ChunkCoordinates) => placeOf(plan, chunk)?.along ?? 0;
        const line = (alongOf(room) + alongOf(next)) / 2;
        const { past, wide, opening, ways } = onlyWayConfig;
        const rooms = new Map<string, ChunkCoordinates>();
        const back = Math.min(line - past, alongOf(here) - 2);
        const reach = Math.ceil(line - back) + wide;
        for (let x = room.x - reach; x <= room.x + reach; x++)
            for (let z = room.z - reach; z <= room.z + reach; z++) {
                const chunk = { x, z };
                const along = alongOf(chunk);
                if (along >= back && along <= line + past && this.onBand(chunk)) rooms.set(chunkKey(chunk), chunk);
            }
        const crossed = {
            rooms,
            isBefore: (chunk: ChunkCoordinates) => alongOf(chunk) < line,
            isOpen: (edge: string) => this.edge(edge).kind !== 'wall',
        };
        const { before, after, walls } = onlyWayBetween(room, next, crossed);
        const leadsOn = [...after].some((key) => alongOf(chunkOfKey(key)) > line + past - 2);
        if (!before.has(chunkKey(here)) || !leadsOn) return undefined;
        if (walls.some((edge) => chunksOfEdge(edge).some((chunk) => this.isCommitted(chunk)))) return undefined;

        const meetsSea = (keys: ReadonlySet<string>) =>
            [...keys].some((key) => {
                const chunk = chunkOfKey(key);
                return sides.some(
                    (each) => this.isSea(neighborOf(chunk, each)) && crossed.isOpen(edgeKey(chunk, each)),
                );
            });
        const side = sideToward(room, next);
        const middle = ways[hash(this.seed, room.x, room.z, 'tunnel') % ways.length];
        const edges: Record<string, EdgeShape> = Object.fromEntries(walls.map((edge) => [edge, { kind: 'wall' }]));
        edges[edgeKey(room, side)] = { kind: 'wide', start: middle - opening / 2, end: middle + opening / 2 };
        return { edges, byShore: meetsSea(before) && meetsSea(after) };
    }

    /** Whether a room met but once may stand in a chunk of `zone`: one left `isUntouched`, that neither climbs nor falls to a neighbour. */
    private mayHoldOnceOnly(plan: JourneyPlan, chunk: ChunkCoordinates, zone: ZoneId): boolean {
        if (!this.isUntouched(plan, chunk, zone)) return false;
        return !this.liesBelowNeighbor(chunk, this.elevation(chunk)) && !this.descentSide(chunk);
    }

    /** Whether a chunk of `zone` on the band is still the rules' own: nobody has been near it, and no dreamer asked another room for it. */
    private isUntouched(plan: JourneyPlan, chunk: ChunkCoordinates, zone: ZoneId): boolean {
        if (this.isCommitted(chunk) || this.isExit(chunk) || this.isLanding(chunk) || !this.onBand(chunk)) return false;
        if (this.planned(chunk) || askedArchetype(this.seed, chunk, zone)) return false;
        return !this.mayBeReshaped(plan, placeOf(plan, chunk)?.along ?? 0);
    }

    /** Whether a chunk is the first room of the dream, where the hallway out of the home ends. */
    private isLanding(coordinates: ChunkCoordinates): boolean {
        const beyond = this.plan ? undefined : this.hallwayOut?.beyond;
        return !!beyond && beyond.x === coordinates.x && beyond.z === coordinates.z;
    }

    /**
     * Whether the two rooms either side of edge `key` still meet another way, within `reach` chunks, with
     * it and the edges `closed` shut: then shutting it for good keeps every room, and the exit, within reach.
     * Every room joins each of its openings to every other, so the way between their edges is all there is to find.
     */
    meetsWithout(key: string, closed: readonly string[], reach = 5): boolean {
        const [from, to] = chunksOfEdge(key);
        const shut = new Set([key, ...closed]);
        const seen = new Set([chunkKey(from)]);
        const queue = [from];
        return this.memoised(() => {
            for (const chunk of queue) {
                if (chunk.x === to.x && chunk.z === to.z) return true;

                for (const side of sides) {
                    const neighbor = neighborOf(chunk, side);
                    const edge = edgeKey(chunk, side);
                    const far = Math.max(Math.abs(neighbor.x - from.x), Math.abs(neighbor.z - from.z)) > reach;
                    if (far || seen.has(chunkKey(neighbor)) || shut.has(edge) || this.isSea(neighbor)) continue;
                    if (this.edge(edge).kind === 'wall') continue;

                    seen.add(chunkKey(neighbor));
                    queue.push(neighbor);
                }
            }
            return false;
        });
    }

    /**
     * Whether the bank of mud along edge `key` stands too steep to climb, as it is all that keeps its two rooms apart: they
     * meet no other way close by, or none but the wolf's tunnel. Anyone may walk over the others.
     */
    private isSheer(key: string): boolean {
        const rooms = chunksOfEdge(key);
        const [here, beyond] = rooms.map((room) => this.chunk(room));
        const { kind } = this.edge(key);
        if (kind === 'open' || bankBetween(here, beyond) !== 'mire') return false;
        if ([here, beyond].some(({ archetype }) => archetype === 'wolfTunnel')) return true;
        if (kind === 'wide') return false;

        const tunnel = this.save.once?.wolfTunnel;
        return !this.meetsWithout(key, tunnel ? sides.map((side) => edgeKey(tunnel, side)) : []);
    }

    /** Whether the edge is the door of one of the journey's dead ends. */
    isDeadEndDoor(key: string): boolean {
        return this.journey?.entrances.has(key) ?? false;
    }

    /** Whether the door on edge `key` leads into a room a fear the dreamer avoided returned into. */
    isFearDoor(key: string): boolean {
        return chunksOfEdge(key).some((chunk) => this.isCommitted(chunk) && this.chunk(chunk).fear !== undefined);
    }

    /**
     * Lets the dreamer choose the next stretch of the band, once they come within `dreamerConfig.choosing.ahead`
     * chunks of it standing at `here`: its family and themes by how the dream has been walked
     * (`dreamtJourney.ts`), saved. Where that differs from what the rules laid, the way from `here` to the
     * exit is found again through it (`layAhead`). Returns whether the plan ahead changed.
     */
    dreamAhead(here: ChunkCoordinates): boolean {
        const plan = this.journey;
        const next = plan && this.save.journey ? nextStretch(this.seed) : undefined;
        // Out on the coast, the walk goes by the room of the band inland.
        if (plan && next && this.isSea(here)) {
            const inland = this.coast?.inlandOf(here);
            return !!inland && this.dreamAhead(inland);
        }
        const place = plan && placeOf(plan, here);
        const { ahead, byCove, from } = dreamerConfig.choosing;
        const cove = this.coveBy(here);
        const isSettled = !next || !place || place.along < next.border - (cove === undefined ? ahead : byCove);
        if (cove !== undefined && isSettled) this.settleWayOut(cove);
        if (!plan || !place || isSettled) return false;

        const isSoaked = this.isPastTheWave(next.border);
        // The first stretch is chosen while they are still on the streets of home; by the second they have left them by one way.
        const cameBy = next.index === 2 ? wayFromHomeAt(this.seed, { x: here.x + 0.5, z: here.z + 0.5 }) : undefined;
        const odds = familyOddsAt(this.seed, next.index, cameBy);
        const kept = isSoaked ? soakedOdds(odds, journeyEditionOf(this.seed)) : odds;
        const own = plan.stretches[next.index].family;
        const stream = new SeededRandom(hash(this.seed, 'soaked family', next.index));
        const isDrawn = (isSoaked || !!cameBy) && Object.values(kept).some((weight) => weight > 0);
        const ruled = isDrawn ? stream.weighted(kept) : own;
        const choice =
            next.border - ahead < from
                ? { family: ruled }
                : dreamtStretch(this.seed, next.index, kept, ruled, leaningOf(this.save.dreamer ?? freshDreamer()));
        // Once the walk has turned, no more of it is laid than as far as was looked ahead then.
        const isLaidOn = joinsStreets(this.journeyEdition) && hasTurned(this.seed);
        this.save.stretches = [...(this.save.stretches ?? []), choice];
        useDreamtStretches(this.seed, this.save.stretches);
        this.dirty = true;
        if (choice.family === own && !choice.themes && !isLaidOn) return false;

        this.layAhead(here, next.border);
        return true;
    }

    /**
     * Finds the way on from `here` again, after the stretch beginning `border` chunks along the band changed,
     * as far as `dreamerConfig.choosing.reach` chunks past it: each stretch chosen later finds it on from
     * there. What planning laid for the places the change may reach is forgotten first: rises and opened walls
     * from where its districts begin on, wherever nothing is built.
     */
    private layAhead(here: ChunkCoordinates, border: number): void {
        const plan = journeyPlan(this.seed);
        const reshaped = this.reshapedFrom(plan, border);
        const ahead = (chunk: ChunkCoordinates) => (placeOf(plan, chunk)?.along ?? 0) >= reshaped;
        const rises = this.save.rises?.filter(({ along }) => along < reshaped);
        if (rises?.length) this.save.rises = rises;
        else delete this.save.rises;
        for (const key of Object.keys(this.save.edges)) {
            const chunks = chunksOfEdge(key);
            if (chunks.every((chunk) => ahead(chunk) && !this.isCommitted(chunk))) delete this.save.edges[key];
        }
        this.forgetGround();
        this.planning = true;
        this.memo = blankMemo();
        try {
            const least = (placeOf(plan, here)?.along ?? 0) - journeyConfig.exit.tipDepth;
            const span = { from: here, least, most: border + dreamerConfig.choosing.reach };
            this.save.exit = this.planJourney(plan, span, this.save.exit);
        } finally {
            this.planning = false;
            this.memo = undefined;
        }
        this.forgetGround();
    }

    /** How far along the band the districts of the stretch beginning at `border` begin, which its choice may lay otherwise. */
    private reshapedFrom({ edition }: JourneyPlan, border: number): number {
        return (
            border -
            journeyConfig.borderWander.amount -
            journeyEditions[edition].blend -
            regionConfig.districts.cellSize
        );
    }

    /** Whether an edge is closed by nothing but the garden walls of two rooms of the estate, which anyone can look over. */
    private isFenced(key: string): boolean {
        return (
            this.estateEdge(key) === 'shut' &&
            chunksOfEdge(key).every((chunk) => isEstateRoom(this.chunk(chunk).archetype))
        );
    }

    private isInDeadEnd(chunk: ChunkCoordinates): boolean {
        return !!this.journey && placeOf(this.journey, chunk)?.deadEnd !== undefined;
    }

    /** Whether an edge lies across a street of the estate, which may end but is never walled off halfway. */
    private isStreetEnd(key: string): boolean {
        return chunksOfEdge(key).every((chunk) => keepsItsGround(this.seed, chunk, this.zoneOf(chunk)));
    }

    /** Whether a street that goes on over the edge between two chunks is one that never just ends, and there is ground beyond it. */
    private streetLeadsOn(a: ChunkCoordinates, b: ChunkCoordinates): boolean {
        return joinsStreets(this.journeyEdition) && this.mayOpen(a, b);
    }

    /**
     * The way out of the estate at the end of one of its streets: as wide as the road, and in line with it, or nothing at all across
     * it where a street that never just ends comes out into the country.
     */
    private roadOut(key: string, random: SeededRandom): EdgeShape {
        const isOpen =
            joinsStreets(this.journeyEdition) && chunksOfEdge(key).every((chunk) => isOpenCountry(this.zoneOf(chunk)));
        if (isOpen) return { kind: 'open' };
        return this.shapeEdge('wide', random, hillEstateConfig.roadWidth, worldConfig.chunkSize / 2);
    }

    /** The way into the tunnel the railway of the streets of home goes on into: as wide as its mouth, in line with the track. */
    private tunnelMouth(): EdgeShape {
        const middle = worldConfig.chunkSize / 2;
        return { kind: 'wide', start: middle - tunnelMouthHalf, end: middle + tunnelMouthHalf };
    }

    /**
     * What the estate on the hill has to say of an edge (`estateEdge` in `design/hillEstate.ts`), in the worlds that shut its
     * gardens. A dead end, the exit and the player's home are never shut in by one, and a door in a garden wall is one to a building.
     */
    private estateEdge(key: string): 'shut' | 'road' | 'door' | 'rails' | undefined {
        if (!shutsGardens(this.journeyEdition) || this.plan || this.overrides.archetype) return undefined;

        const chunks = chunksOfEdge(key);
        const zone = hillEstateConfig.zone;
        const [isOn, isBesideOn] = chunks.map((chunk) => this.zoneOf(chunk) === zone && liesOnEstate(this.seed, chunk));
        if (!isOn && !isBesideOn) return undefined;
        if (chunks.some((chunk) => this.isExit(chunk) || this.isInDeadEnd(chunk) || this.isHome(chunk)))
            return undefined;

        const [chunk, beside] = chunks;
        const edge = estateEdge(this.seed, chunk, beside.x > chunk.x ? 'e' : 's', [isOn, isBesideOn]);
        if (edge !== 'door') return edge;
        return chunks.every((each) => zones[this.zoneOf(each)].enclosure === 'outdoor') ? 'shut' : edge;
    }

    /**
     * Whether the journey, or the curated world's plan, walls an edge off: between the world and what lies
     * beyond it, between a dead end and anything but the room its door opens from, and between two dead ends.
     */
    private sealed(key: string): boolean {
        if (this.isBesideCauseway(key)) return true;
        if (this.plan) {
            const [a, b] = chunksOfEdge(key).map((chunk) => this.planned(chunk) !== undefined);
            return a !== b;
        }
        if (this.estateEdge(key) === 'shut') return true;
        const plan = this.journey;
        if (!plan) return false;
        const hallway = this.hallwayEdge(key);
        if (hallway) return hallway.kind === 'wall';
        const [a, b] = chunksOfEdge(key).map((chunk) => placeOf(plan, chunk));
        if (!a && !b) return false;
        if (!a || !b) return true;
        return a.deadEnd !== b.deadEnd && !plan.entrances.has(key);
    }

    /** The long crossing of the megastructure a chunk is a room of, and which of its rooms, in worlds that have any. */
    private causewayAt(
        coordinates: ChunkCoordinates,
    ): { causeway: Causeway; index: number; isOut: boolean } | undefined {
        if (this.zoneOf(coordinates) !== 'megastructure') return undefined;

        const causeway = this.causewayOf(causewayCellOf(coordinates));
        const index = causeway?.rooms.findIndex(({ x, z }) => x === coordinates.x && z === coordinates.z) ?? -1;
        if (!causeway || index < 0) return undefined;
        return { causeway, index, isOut: index > 0 && index < causeway.rooms.length - 1 };
    }

    private causewayOf(cell: ChunkCoordinates): Causeway | undefined {
        if (!this.journey || !laysCauseways(this.journeyEdition)) return undefined;

        const key = chunkKey(cell);
        const known = this.causeways.get(key);
        if (known !== undefined) return known ?? undefined;
        const mayStand = (chunk: ChunkCoordinates) =>
            this.zoneOf(chunk) === 'megastructure' && this.onBand(chunk) && !this.isLanding(chunk);
        const causeway = causewayIn(this.seed, cell, mayStand, (chunk) => this.depthInZone(chunk, 3));
        this.causeways.set(key, causeway ?? null);
        return causeway;
    }

    /** The long crossing nearest to a chunk, as near as its lamps are seen from, with the height of its floor. */
    causewayNear(from: ChunkCoordinates): (Causeway & { elevation: number }) | undefined {
        if (this.overrides.archetype === causewayRoom) {
            const { seenFrom } = causewayConfig;
            const rooms = Array.from({ length: 2 * seenFrom }, (_, index) => ({ x: from.x, z: index - seenFrom }));
            return { axis: 'z', rooms, elevation: 0 };
        }
        const own = causewayCellOf(from);
        const around = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((z) => ({ x: own.x + x, z: own.z + z })));
        const near = around.flatMap((cell) => {
            const causeway = this.causewayOf(cell);
            if (!causeway) return [];

            const off = Math.min(...causeway.rooms.map(({ x, z }) => Math.hypot(x - from.x, z - from.z)));
            return off <= causewayConfig.seenFrom ? [{ causeway, off }] : [];
        });
        if (!near.length) return undefined;

        const { causeway } = near.reduce((a, b) => (b.off < a.off ? b : a));
        return { ...causeway, elevation: this.elevation(causeway.rooms[1]) };
    }

    /** How many rooms in from the nearer end of a long crossing a chunk lies, 0 in the passage before it, or undefined where it lies on none. */
    causewayIndex(coordinates: ChunkCoordinates): number | undefined {
        if (this.overrides.archetype === causewayRoom) return causewayConfig.rooms[1];

        const at = this.causewayAt(coordinates);
        return at && Math.min(at.index, at.causeway.rooms.length - 1 - at.index);
    }

    /** Whether an edge lies along the side of a long crossing, where there is only the drop. */
    private isBesideCauseway(key: string): boolean {
        const [a, b] = chunksOfEdge(key);
        const [one, other] = [this.causewayAt(a), this.causewayAt(b)];
        if (!one?.isOut && !other?.isOut) return false;
        return one?.causeway !== other?.causeway || Math.abs((one?.index ?? 0) - (other?.index ?? 0)) !== 1;
    }

    isExit(coordinates: ChunkCoordinates): boolean {
        const { exit } = this;
        return !!exit && exit.x === coordinates.x && exit.z === coordinates.z;
    }

    /** Whether the exit lies within `rooms` rooms of a chunk on foot: never where no exit is known. */
    isNearExit(from: ChunkCoordinates, rooms: number): boolean {
        const { exit } = this;
        if (!exit || Math.abs(exit.x - from.x) + Math.abs(exit.z - from.z) > rooms) return false;

        return this.memoised(() => {
            const seen = new Set([chunkKey(from)]);
            let reached = [from];
            for (let walked = 0; walked <= rooms; walked++) {
                if (reached.some((chunk) => this.isExit(chunk))) return true;

                reached = reached.flatMap((chunk) =>
                    sides.flatMap((side) => {
                        const neighbor = neighborOf(chunk, side);
                        const key = chunkKey(neighbor);
                        if (seen.has(key) || this.isSea(neighbor)) return [];
                        if (this.edge(edgeKey(chunk, side)).kind === 'wall') return [];

                        seen.add(key);
                        return [neighbor];
                    }),
                );
            }
            return false;
        });
    }

    chunk(coordinates: ChunkCoordinates): ChunkRecord {
        return this.save.chunks[chunkKey(coordinates)] ?? this.proceduralChunk(coordinates);
    }

    isCommitted(coordinates: ChunkCoordinates): boolean {
        return chunkKey(coordinates) in this.save.chunks;
    }

    /** Whether the player has stood in this chunk. */
    isDiscovered(coordinates: ChunkCoordinates): boolean {
        return this.discovered.has(chunkKey(coordinates));
    }

    /** How many chunks the player has stood in. */
    get discoveredCount(): number {
        return this.discovered.size;
    }

    /** Remembers that the player has stood in this chunk, so the map shows it from now on. */
    discover(coordinates: ChunkCoordinates): void {
        const key = chunkKey(coordinates);
        if (this.discovered.has(key)) return;

        this.discovered.add(key);
        (this.save.discovered ??= []).push(key);
        // Only the map reads it: the plan is as it was.
        this.isDirty = true;
    }

    /**
     * What the edge is: as saved or by the rules, but walled wherever the floors on its two sides cannot
     * meet, and never open across a change of level indoors.
     */
    edge(key: string): EdgeShape {
        // Planning moves floors and tries exits out as it goes, so what lies between two rooms may still change.
        if (this.planning) return this.settledEdge(key);

        return this.memoised(() => {
            const known = this.memo?.edges.get(key);
            if (known) return known;

            const edge = this.settledEdge(key);
            this.memo?.edges.set(key, edge);
            return edge;
        });
    }

    private settledEdge(key: string): EdgeShape {
        const shape = this.save.edges[key] ?? this.proceduralEdge(key);
        if (shape.kind === 'wall') return shape;

        const [a, b] = chunksOfEdge(key);
        const crossing = this.crossing(a, b);
        if (!crossing) return { kind: 'wall' };
        if (crossing.sunk) return sunkDoor();
        if (crossing.raised && shape.kind === 'open' && enclosuresOf(this.zoneOf(a), this.zoneOf(b)) !== 'outdoor')
            return this.shapeEdge('wide', new SeededRandom(hash(this.seed, key, 'raised')));
        return shape;
    }

    edgesOf(coordinates: ChunkCoordinates): Record<Side, ChunkEdge> {
        const elevation = this.elevation(coordinates);
        return recordOf(sides, (side) => {
            const key = edgeKey(coordinates, side);
            const neighbor = neighborOf(coordinates, side);
            const crossing = this.crossing(coordinates, neighbor);
            const isAloft = [coordinates, neighbor].some((chunk) => isSkyway(this.zoneOf(chunk)));
            const lane = this.laned && isAloft ? this.laneCrossing(coordinates, neighbor) : undefined;
            const opensInto = this.save.opensInto?.[key];
            const rise = this.elevation(neighbor) - elevation;
            const shape = this.edge(key);
            const isFenced = shape.kind === 'wall' && Math.abs(rise) < 0.05 && this.isFenced(key);
            return {
                key,
                shape: isFenced ? { kind: 'open' } : shape,
                ...(isFenced ? { isFenced } : {}),
                ...(this.isSheer(key) ? { isSheer: true as const } : {}),
                neighbor: this.chunk(neighbor),
                rise,
                level: crossing ? crossing.level - elevation : 0,
                ...(lane ? { crossing: lane } : {}),
                ...(opensInto === undefined ? {} : { opensInto }),
            };
        });
    }

    /** What a builder needs for this chunk. Commits the chunk, so it stays as built. */
    commitInfo(coordinates: ChunkCoordinates): ChunkInfo {
        const isNew = !this.isBuilt(coordinates);
        if (isNew) this.settleOnceOnly(coordinates);
        this.commit(coordinates);
        if (isNew && this.save.chunks[chunkKey(coordinates)].archetype === 'seaHatch') this.settleLock(coordinates);
        if (isNew) {
            this.settleDips(coordinates);
            this.settleDeepLocks(coordinates);
            this.settleLifts(coordinates);
        }
        this.keepWayIn(coordinates);
        if (isNew) this.settleSeeps(coordinates);
        const onward = this.memoised(() => this.onwardFrom(coordinates), this.keptRound(coordinates));
        if (isNew) this.settleDoors(coordinates, onward);
        return { ...this.plannedInfo(coordinates), ...(onward ? { onward } : {}) };
    }

    /**
     * Settles which places further off than next door are felt in a room as it is built, and keeps them in its record: each
     * once, from the nearest of its rooms that can be walked to on the level through this room's own place.
     */
    private settleSeeps(coordinates: ChunkCoordinates): void {
        const record = this.save.chunks[chunkKey(coordinates)];
        if (!record.mingles) return;

        record.seeps = this.memoised(() => this.seepsInto(coordinates));
        this.dirty = true;
    }

    private seepsInto(coordinates: ChunkCoordinates): Seep[] {
        const { zone, elevation = 0 } = this.chunk(coordinates);
        const isWay = (from: ChunkCoordinates, side: Side): boolean => {
            if (this.edge(edgeKey(from, side)).kind === 'wall') return false;
            return isLand(zone) || Math.abs(this.elevation(neighborOf(from, side)) - elevation) < 0.05;
        };
        const seen = new Set([chunkKey(coordinates)]);
        const nextDoor = new Set(sides.map((side) => this.zoneOf(neighborOf(coordinates, side))));
        const seeps = new Map<ZoneId, Seep>();
        let reached: { room: ChunkCoordinates; by?: Side }[] = [{ room: coordinates }];
        for (let steps = 1; steps < deepestSeep; steps++) {
            const further: typeof reached = [];
            for (const { room, by } of reached)
                for (const side of sides) {
                    const next = neighborOf(room, side);
                    if (seen.has(chunkKey(next)) || this.zoneOf(next) !== zone || !isWay(room, side)) continue;

                    seen.add(chunkKey(next));
                    further.push({ room: next, by: by ?? side });
                }
            for (const { room, by } of further)
                for (const side of sides) {
                    const next = neighborOf(room, side);
                    const from = this.zoneOf(next);
                    if (!by || from === zone || nextDoor.has(from) || seeps.has(from)) continue;
                    if (mannerOf(from, zone).rooms <= steps || !isWay(room, side)) continue;

                    const { finish } = this.chunk(next);
                    seeps.set(from, { side: by, from, ...(finish ? { finish } : {}), steps });
                }
            reached = further;
        }
        return [...seeps.values()];
    }

    /**
     * What was worked out of the world so far on, for the next search to go over: every room built looks for its way
     * through a couple of hundred others, nearly all of which the last one went through too, and working those out again
     * holds up a frame for as long as several take.
     *
     * It holds true while the save does. A room just built changes what the rules say of the few round it, so those are
     * forgotten, and anything else settled since may bear on rooms anywhere, so then it all is.
     */
    private keptRound(built: ChunkCoordinates): Memo {
        const { locks, lifts, seas, waysDown, bayMoods, slides, rises, stretches, exit, exitFrom, awake, echo, once } =
            this.save;
        const settled = [
            locks,
            lifts,
            seas,
            waysDown,
            bayMoods,
            slides,
            rises,
            stretches,
            exit,
            exitFrom,
            awake,
            echo,
            once,
        ];
        const { kept } = this;
        if (!kept || settled.some((each, index) => each !== kept.settled[index])) {
            this.kept = { ...blankMemo(), settled };
            return this.kept;
        }
        const isNear = (chunk: ChunkCoordinates) => chunksBetween(built, chunk) <= keptBeyond;
        const forget = (known: Map<string, unknown>, chunksOf: (key: string) => ChunkCoordinates[]) => {
            for (const key of known.keys()) if (chunksOf(key).some(isNear)) known.delete(key);
        };
        // A floor's key has its zone after its chunk.
        const chunkOf = (key: string): ChunkCoordinates[] => {
            const [x, z] = key.split(',').map(Number);
            return [{ x, z }];
        };
        forget(kept.chunks, chunkOf);
        forget(kept.elevations, chunkOf);
        forget(kept.edges, chunksOfEdge);
        return kept;
    }

    /** How far along the walk a chunk lies, a dead end's rooms each further than the last from its door; undefined off it. */
    private walkedTo(coordinates: ChunkCoordinates): number | undefined {
        const plan = this.journey;
        const place = plan && placeOf(plan, coordinates);
        if (!place) return undefined;
        // A dead end lies all at one point along the walk, its rooms listed from its door inwards.
        if (place.deadEnd === undefined) return place.along;

        const inwards = plan.deadEnds[place.deadEnd].chunks.findIndex(
            (chunk) => chunkKey(chunk) === chunkKey(coordinates),
        );
        return place.along + (inwards + 1) / 1000;
    }

    /**
     * Settles which way each door of a room built for the first time opens: with the walk, by the way on to the
     * exit if it leaves through it, or else into the room further along. A door someone may have seen from a room
     * already built beyond it stays as it hangs.
     */
    private settleDoors(coordinates: ChunkCoordinates, onward: Side | undefined): void {
        const settled = (this.save.opensInto ??= {});
        for (const side of sides) {
            const key = edgeKey(coordinates, side);
            const neighbor = neighborOf(coordinates, side);
            if (key in settled || this.edge(key).kind !== 'door' || this.isBuilt(neighbor)) continue;

            const [here, beyond] = [this.walkedTo(coordinates), this.walkedTo(neighbor)];
            const isFurther =
                here === undefined || beyond === undefined
                    ? stepsFromBedroom(neighbor) > stepsFromBedroom(coordinates)
                    : beyond > here;
            const [first] = chunksOfEdge(key);
            const isFirst = chunkKey(first) === chunkKey(coordinates);
            settled[key] = (side === onward || isFurther) === isFirst ? 1 : 0;
            this.dirty = true;
        }
    }

    /**
     * Keeps in a turned room's record the side it is walked in by: the opening onto the room least far along
     * the walk, or nearest the bedroom where there is no walk.
     */
    private keepWayIn(coordinates: ChunkCoordinates): void {
        const record = this.save.chunks[chunkKey(coordinates)];
        if (!record?.turned || record.wayIn) return;

        const walked = (side: Side): number => {
            const neighbor = neighborOf(coordinates, side);
            return this.walkedTo(neighbor) ?? stepsFromBedroom(neighbor);
        };
        const [wayIn] = sides
            .filter((side) => this.edge(edgeKey(coordinates, side)).kind !== 'wall')
            .sort((one, other) => walked(one) - walked(other));
        if (!wayIn) return;

        record.wayIn = wayIn;
        this.dirty = true;
    }

    /** The side to leave a chunk by to get on towards the exit, or, down a dead end, back to where that can be told. */
    wayOn(coordinates: ChunkCoordinates): Side | undefined {
        return this.onwardFrom(coordinates) ?? this.wayTo(coordinates, (chunk) => this.isExit(chunk));
    }

    /**
     * The side the way on to the exit leaves a chunk by. On a journey it is worked out as the chunk is first
     * built and kept in its record, so a room built again points the way it always did. The curated world's
     * edges are pinned, so its answer never changes and is not kept. Nor is it where it is only foreseen, and not `isKept`.
     */
    private onwardFrom(coordinates: ChunkCoordinates, isKept = true): Side | undefined {
        const { exit, journey } = this;
        if (!exit || this.isExit(coordinates)) return undefined;
        if (this.plan) return this.wayTo(coordinates, (chunk) => this.isExit(chunk));

        const record = this.save.chunks[chunkKey(coordinates)];
        const place = journey && placeOf(journey, coordinates);
        const kept = record?.onward;
        if (kept && this.edge(edgeKey(coordinates, kept)).kind !== 'wall') return kept;
        if (this.hallwayAt(coordinates)?.hallway.leads === 'home')
            return this.wayTo(coordinates, (chunk) => this.isExit(chunk));

        if (!place || place.deadEnd !== undefined) return undefined;

        // Rooms along the same stretch make for the same line across the band, so no two point at each other.
        const { every, least } = journeyConfig.onward;
        const line = Math.ceil((place.along + least) / every) * every;
        const alongOf = (chunk: ChunkCoordinates): number => {
            const reached = placeOf(journey, chunk);
            return reached && reached.deadEnd === undefined ? reached.along : Number.NEGATIVE_INFINITY;
        };
        const isPast = (chunk: ChunkCoordinates) => alongOf(chunk) >= line;
        // The way to the exit leaves the band by the room its hallway opens from.
        const last = this.save.exitFrom ?? exit;
        const isNear = !isPast(last);
        // A pocket past the line whose only way on runs back over it leads nowhere: two rooms would point at
        // each other across it.
        const pocketed = new Set<string>();
        const leadsOn = (chunk: ChunkCoordinates): boolean => {
            if (pocketed.has(chunkKey(chunk))) return false;

            const beyond = this.roomsWithin(chunk, (each) => alongOf(each) >= line - least);
            if (beyond.some((each) => chunkKey(each) === chunkKey(last) || alongOf(each) >= line + every)) return true;

            for (const each of beyond) pocketed.add(chunkKey(each));
            return false;
        };
        const onward =
            this.wayTo(
                coordinates,
                (chunk) => (isNear ? this.isExit(chunk) : isPast(chunk) && leadsOn(chunk)),
                (chunk, next) => !this.pointsBack(chunk, next),
            ) ?? this.wayTo(coordinates, (chunk) => (isNear ? this.isExit(chunk) : isPast(chunk)));
        if (onward && record && isKept) {
            record.onward = onward;
            this.dirty = true;
        }
        return onward;
    }

    /** Whether the way on kept by the room `next` leads straight back into `chunk`. */
    private pointsBack(chunk: ChunkCoordinates, next: ChunkCoordinates): boolean {
        const onward = this.save.chunks[chunkKey(next)]?.onward;
        return onward !== undefined && chunkKey(neighborOf(next, onward)) === chunkKey(chunk);
    }

    /** The rooms on foot from `from` without leaving those that are `within`, looking through a few at most. */
    private roomsWithin(from: ChunkCoordinates, within: (chunk: ChunkCoordinates) => boolean): ChunkCoordinates[] {
        const seen = new Set([chunkKey(from)]);
        const rooms = [from];
        return this.memoised(() => {
            for (const chunk of rooms)
                for (const side of sides) {
                    const neighbor = neighborOf(chunk, side);
                    const key = chunkKey(neighbor);
                    if (seen.size > journeyConfig.onward.mostRooms || seen.has(key) || !within(neighbor)) continue;
                    if (this.edge(edgeKey(chunk, side)).kind === 'wall') continue;

                    seen.add(key);
                    rooms.push(neighbor);
                }
            return rooms;
        });
    }

    /** The sides a room can be left by on foot. */
    openSides(coordinates: ChunkCoordinates): Side[] {
        return this.memoised(() => sides.filter((side) => this.edge(edgeKey(coordinates, side)).kind !== 'wall'));
    }

    /** The side the shortest way on foot leaves `from` by to a chunk that is a goal, if one lies within reach through rooms it `mayGo` between. */
    private wayTo(
        from: ChunkCoordinates,
        isGoal: (chunk: ChunkCoordinates) => boolean,
        mayGo: (chunk: ChunkCoordinates, next: ChunkCoordinates) => boolean = () => true,
    ): Side | undefined {
        const seen = new Set([chunkKey(from)]);
        const queue: { chunk: ChunkCoordinates; first?: Side }[] = [{ chunk: from }];
        return this.memoised(() => {
            for (const { chunk, first } of queue) {
                if (isGoal(chunk)) return first;
                if (seen.size > journeyConfig.onward.mostRooms) return undefined;

                for (const side of sides) {
                    const neighbor = neighborOf(chunk, side);
                    const key = chunkKey(neighbor);
                    if (seen.has(key) || this.isSea(neighbor)) continue;
                    if (this.edge(edgeKey(chunk, side)).kind === 'wall' || !mayGo(chunk, neighbor)) continue;

                    seen.add(key);
                    queue.push({ chunk: neighbor, first: first ?? side });
                }
            }
            return undefined;
        });
    }

    /**
     * What a builder would get for this chunk as the plan stands, without committing it, for a glimpse of a
     * place not yet built. Until it is committed, the rules may still answer otherwise.
     */
    plannedInfo(coordinates: ChunkCoordinates): ChunkInfo {
        return this.memoised(() => this.infoOf(coordinates));
    }

    /**
     * Runs `read` with the rules' answers remembered, as reading one chunk's plan asks the same of its
     * neighbours many times over. `read` must not change the save, or what is remembered would go stale. It goes on from
     * `known`, what still holds of the answers of an earlier reading.
     */
    private memoised<T>(read: () => T, known = blankMemo()): T {
        if (this.memo) return read();

        this.memo = known;
        try {
            return read();
        } finally {
            this.memo = undefined;
        }
    }

    private infoOf(coordinates: ChunkCoordinates): ChunkInfo {
        const record = this.chunk(coordinates);
        const archetype: Archetype = archetypes[record.archetype];
        // What the sea has been through everywhere has had longest to turn.
        const overgrowth =
            this.overrides.overgrowth ??
            (this.save.sunken && record.drowned ? sunkenConfig.overgrowth : undefined) ??
            (record.steeped ? washedUpConfig.overgrowth : undefined);
        return {
            coordinates,
            record,
            zone: zoneUnderSky(finishedZone(zones[record.zone], record.finish), record.archetype),
            edges: this.edgesOf(coordinates),
            ...(isStreetRoom(record.archetype) ? { streetAxis: streetAxisAt(this.seed, coordinates) } : {}),
            ...(shutsGardens(this.journeyEdition) && !this.plan && !this.overrides.archetype
                ? { shutsGardens: true as const }
                : {}),
            ...this.streetsInfo(coordinates, record),
            elevation: this.elevation(coordinates) + this.standsOnHill(coordinates),
            ...(isLand(record.zone) ? { ground: this.groundInfo(coordinates) } : {}),
            ...(zones[record.zone].enclosure === 'outdoor' ? { soils: this.soilsAround(coordinates) } : {}),
            ...(record.zone === 'sea' ? { seaLevel: this.seaLevelBy(coordinates) } : {}),
            ...this.lockInfo(coordinates),
            ...this.slideInfo(coordinates),
            ...this.swellInfo(coordinates),
            ...this.hillInfo(coordinates, record),
            ...this.dipInfo(coordinates),
            ...this.landOver(coordinates, record.zone),
            ...(this.isBySea(coordinates) ? { bySea: true as const } : {}),
            worldSeed: this.seed,
            ...(this.landForm ? { landForm: this.landForm } : {}),
            stairSeat: stairSeatOf(record.archetype),
            sameInEveryWorld: archetype.sameInEveryWorld,
            ...((record.zone === 'house' || record.zone === 'realBedroom') && this.save.echo
                ? { echo: this.save.echo }
                : {}),
            ...(record.archetype === 'house' && this.isBackAtNight ? { returned: true as const } : {}),
            ...this.hallwayInfo(coordinates),
            ...(overgrowth === undefined ? {} : { overgrowth }),
        };
    }

    /**
     * What kind of place the lock on the bed in a chunk lets out into, where it goes anywhere, the lamps that lead to one, and
     * whether the great wave has come in over it.
     */
    private lockInfo(
        coordinates: ChunkCoordinates,
    ): Pick<ChunkInfo, 'letsInto' | 'lampsOut' | 'isStruck' | 'isTornDown'> {
        const lock = this.save.locks?.[chunkKey(coordinates)];
        const lamps = this.lampsIn(coordinates);
        return {
            ...(lock ? { letsInto: this.zoneOf(neighborOf(lock.room, lock.opens)) } : {}),
            ...(lamps ? { lampsOut: lamps } : {}),
            ...(this.isStruck(coordinates) ? { isStruck: true as const } : {}),
            ...(this.isStruck(coordinates, washedUpConfig.torn) ? { isTornDown: true as const } : {}),
        };
    }

    /** Whether a chunk is of the beach of the last bay, or lies within so many metres `out` of it, once the great wave has come down on it. */
    isStruck(coordinates: ChunkCoordinates, out: number = washedUpConfig.strewn): boolean {
        if (!this.save.struck || !this.isSea(coordinates) || this.landsEndBy(coordinates) !== 'beach') return false;

        const last = this.journey?.bays?.bays.length;
        const isLast = last === undefined || this.coast?.bayOf(coordinates) === last - 1;
        return isLast && this.offshoreIn(coordinates) < out;
    }

    /** The slides out of the sky across a room over the clouds, and how deep a crater it lies in, where the ways come to the ground. */
    private slideInfo(coordinates: ChunkCoordinates): Pick<ChunkInfo, 'skySlides' | 'crater'> {
        if (!this.comesToGround || !isSkyway(this.zoneOf(coordinates))) return {};

        const crater = this.footAt(coordinates)?.crater;
        return { skySlides: this.slidesAt(coordinates), ...(crater ? { crater } : {}) };
    }

    /** Whether a chunk lies near enough to the ways over the clouds to be seen from them, where they come to the ground. */
    private landOver(coordinates: ChunkCoordinates, zone: ZoneId): Pick<ChunkInfo, 'landOver'> {
        if (deepPlaces.includes(zone) && this.isUnderSky(coordinates)) return { landOver: 'meadow' };

        return isOutcrop(zone) ? { landOver: 'rock' } : {};
    }

    private isUnderSky(coordinates: ChunkCoordinates): boolean {
        if (!this.comesToGround) return false;

        const key = chunkKey(coordinates);
        const known = this.underSky.get(key);
        if (known !== undefined) return known;

        const isUnder = underSkyOffsets.some(([dx, dz]) =>
            isSkyway(this.zoneOf({ x: coordinates.x + dx, z: coordinates.z + dz })),
        );
        this.underSky.set(key, isUnder);
        return isUnder;
    }

    /**
     * What a builder is told of the streets of its world's estates, where those all join up: that they do, by which sides the
     * ones here go on, and which buildings stand beside them.
     */
    private streetsInfo(
        coordinates: ChunkCoordinates,
        { archetype }: ChunkRecord,
    ): Pick<ChunkInfo, 'joinsStreets' | 'streetArms' | 'villaBuildings'> {
        if (!joinsStreets(this.journeyEdition) || this.plan || this.overrides.archetype) return {};

        const streetArms = isStreetRoom(archetype) ? streetArmsAt(this.seed, coordinates) : undefined;
        return {
            joinsStreets: true,
            ...(streetArms?.length ? { streetArms } : {}),
            ...(isEstateRoom(archetype) ? { villaBuildings: this.villaBuildingsBeside(coordinates) } : {}),
        };
    }

    /** The buildings among the villas that stand beside a room of the estate, by the side each lies on. */
    private villaBuildingsBeside(coordinates: ChunkCoordinates): NonNullable<ChunkInfo['villaBuildings']> {
        return Object.fromEntries(
            sides.flatMap((side) => {
                const plot = neighborOf(coordinates, side);
                const building = villaBuildingAt(this.seed, plot);
                if (!building || this.zoneOf(plot) !== building.zone) return [];

                const runsOn = sides.filter((way) => villaBuildingAt(this.seed, neighborOf(plot, way)) === building);
                return [[side, { runsOn }]];
            }),
        );
    }

    /** What the builder of a room of a hallway needs besides: which hallway it is, and where it crosses its edges. */
    private hallwayInfo(coordinates: ChunkCoordinates): Pick<ChunkInfo, 'hallway'> {
        const at = this.hallwayAt(coordinates);
        if (!at) return {};

        const crossed = (side: Side): number | undefined => {
            const key = edgeKey(coordinates, side);
            const shape = this.edge(key);
            if (shape.kind === 'door' || shape.kind === 'wide') return (shape.start + shape.end) / 2;
            return shape.kind === 'open' ? this.hallways.mouths.get(key)?.along : undefined;
        };
        const mouths = sides.flatMap((side) => {
            const along = crossed(side);
            return along === undefined ? [] : [{ side, along }];
        });
        return { hallway: { leads: at.hallway.leads, step: at.step, mouths } };
    }

    /** World height of a chunk's floor plane: as saved (0 for chunks saved before levels), or by the rules. */
    elevation(coordinates: ChunkCoordinates): number {
        const saved = this.save.chunks[chunkKey(coordinates)];
        if (saved) return saved.elevation ?? 0;

        return this.proceduralElevation(coordinates, this.zoneOf(coordinates));
    }

    /** The zone of a chunk, without choosing its archetype. */
    zoneOf(coordinates: ChunkCoordinates): ZoneId {
        const saved = this.save.chunks[chunkKey(coordinates)];
        if (saved) return saved.zone;
        if ((this.previewsSeafront || this.previewsCliff) && this.isSea(coordinates)) return 'sea';
        if (this.overrides.archetype) return archetypes[this.overrides.archetype].zone;
        if (this.overrides.zone) return this.overrides.zone;

        const planned = this.planned(coordinates)?.zone;
        if (planned) return planned;
        if (this.isHome(coordinates)) return 'bedroom';
        const lock = this.lockRoomAt(coordinates);
        if (lock) return this.lockZoneOf(lock);
        return this.ruledZone(coordinates);
    }

    /** What the fixed chunks, or the curated world's plan, pin of a chunk, if either holds it. */
    private planned(coordinates: ChunkCoordinates): PlannedChunk | undefined {
        const key = chunkKey(coordinates);
        return fixedChunks[key] ?? this.plan?.chunks[key];
    }

    /**
     * The zone the rules give a chunk: its district's. A dead end is one wing of the theme of the room
     * behind its door, so it is walked on one floor, or on the open ground, to its end; and its last room
     * may be a glimpse of a theme ahead.
     */
    private ruledZone(coordinates: ChunkCoordinates): ZoneId {
        if (this.isSea(coordinates)) return 'sea';
        const plan = this.journey;
        const index = plan && placeOf(plan, coordinates)?.deadEnd;
        if (!plan || index === undefined) {
            return plan && this.isLanding(coordinates)
                ? landingZone(this.seed, plan, coordinates)
                : proceduralZone(this.seed, coordinates);
        }
        const zone = proceduralZone(this.seed, plan.deadEnds[index].chunks[0]);
        return glimpseZone(this.seed, coordinates, zone);
    }

    /**
     * How the edge between two neighbouring chunks can be walked across, or `undefined` where their
     * floors cannot meet: different levels, unless the lower room climbs and the rise is not too great.
     */
    crossing(a: ChunkCoordinates, b: ChunkCoordinates): Crossing | undefined {
        if (this.isOpenAir(a, b)) return undefined;

        const [landA, landB] = [isLand(this.zoneOf(a)), isLand(this.zoneOf(b))];
        const [from, to] = edgeSegment(a, b);
        if (landA && landB) {
            const lowest = Math.min(
                ...Array.from({ length: 9 }, (_, index) =>
                    this.landAt([from[0] + ((to[0] - from[0]) * index) / 8, from[1] + ((to[1] - from[1]) * index) / 8]),
                ),
            );
            return { level: Math.floor((lowest - 0.4) * 100) / 100, raised: false };
        }
        const { maximumRise, groundReach } = elevationConfig;
        if (landA || landB) {
            const built = landA ? b : a;
            const floor = this.elevation(built);
            const ground = this.landAt(midpoint(from, to));
            const rise = ground - floor;
            const shore = landA ? a : b;
            // No floor opens onto the shore that a high sea would come in over, and none climbs to it.
            if (this.isSea(shore) && (rise > groundReach || floor < this.seaLevelBy(shore) + shoreConfig.driest))
                return undefined;
            if (Math.abs(rise) <= groundReach) return { level: floor, raised: false };
            if (rise > 0 && rise <= maximumRise && this.climbs(built))
                return { level: floor + Math.round(rise * 2) / 2, raised: true };
            return undefined;
        }
        const [levelA, levelB] = [this.elevation(a), this.elevation(b)];
        if (Math.abs(levelA - levelB) < 0.05) return { level: Math.max(levelA, levelB), raised: false };
        const [low, high] = levelA < levelB ? [a, b] : [b, a];
        const feet = [a, b].filter((chunk) => this.isFoot(chunk));
        // Rooms at the foot of the sky at two heights do not meet: each has its own great climb to make.
        if (feet.length === 2 && !this.laned) return undefined;
        const [foot] = feet;
        const beyond = foot === a ? b : a;
        const ascends = feet.length === 1 && isSkyway(this.zoneOf(beyond));
        if (foot && ascends && !this.isAscent(foot, beyond)) return undefined;
        const climbed = Math.abs(levelA - levelB) <= (ascends ? this.mostAscent : maximumRise) && this.climbs(low);
        // A room already built to climb keeps its stair; otherwise a shaft above that descends to it wins.
        if (!(climbed && this.isCommitted(low)) && this.descendsTo(high, low))
            return { level: Math.min(levelA, levelB), raised: false, sunk: true };
        return climbed ? { level: Math.max(levelA, levelB), raised: true } : undefined;
    }

    /** The side a chunk's room descends by through its shaft, if it is built to and a neighbour lies at a drop it takes. */
    descentSide(coordinates: ChunkCoordinates): Side | undefined {
        const { descender } = archetypes[this.chunk(coordinates).archetype];
        return descender && this.sideDropping(coordinates, this.elevation(coordinates), descender);
    }

    /** Whether the room of `high` descends to its neighbour `low`. */
    private descendsTo(high: ChunkCoordinates, low: ChunkCoordinates): boolean {
        const side = this.descentSide(high);
        if (!side) return false;
        const neighbor = neighborOf(high, side);
        return neighbor.x === low.x && neighbor.z === low.z;
    }

    /**
     * The first side of a chunk at `elevation` whose built neighbour lies between `drops` below it, of a zone
     * the room descends `into` where it names some.
     */
    private sideDropping(coordinates: ChunkCoordinates, elevation: number, { drops, into }: Descender) {
        const [least, most] = drops;
        return sides.find((side) => {
            const neighbor = neighborOf(coordinates, side);
            const zone = this.zoneOf(neighbor);
            if (this.sealed(edgeKey(coordinates, side)) || isLand(zone) || (into && !into.includes(zone))) return false;
            if (isSkyway(zone) || this.isOpenAir(coordinates, neighbor)) return false;

            const drop = elevation - this.elevation(neighbor);
            return drop > least - 0.05 && drop < most + 0.05;
        });
    }

    /** Whether a chunk's room climbs to openings above its floor. */
    climbs(coordinates: ChunkCoordinates): boolean {
        const { archetype, zone } = this.chunk(coordinates);
        return climbsIn(archetype, zone);
    }

    /** What each corner of a chunk is given of `amount`: the least of the four chunks meeting there, so flat zones stay flat. */
    private leastAtCorners(
        { x, z }: ChunkCoordinates,
        amount: (terrain: NonNullable<ZoneDefinition['terrain']>, chunk: ChunkCoordinates) => number,
    ): CornerAmplitudes {
        const amplitudeOf = (coordinates: ChunkCoordinates) => {
            const { terrain }: ZoneDefinition = zones[this.zoneOf(coordinates)];
            return terrain ? amount(terrain, coordinates) : 0;
        };
        const corner = (cornerX: number, cornerZ: number) =>
            Math.min(
                amplitudeOf({ x: cornerX - 1, z: cornerZ - 1 }),
                amplitudeOf({ x: cornerX, z: cornerZ - 1 }),
                amplitudeOf({ x: cornerX - 1, z: cornerZ }),
                amplitudeOf({ x: cornerX, z: cornerZ }),
            );
        return [corner(x, z), corner(x + 1, z), corner(x, z + 1), corner(x + 1, z + 1)];
    }

    /** How high the dunes roll at each corner of a chunk. */
    terrainCorners(coordinates: ChunkCoordinates): CornerAmplitudes {
        return this.leastAtCorners(coordinates, ({ amplitude }) => amplitude);
    }

    /**
     * What shapes the open ground of a chunk: its dunes, and every opening between open ground and a
     * built floor near enough to bend it, so neighbouring chunks of ground work out the same slopes.
     */
    groundInfo(coordinates: ChunkCoordinates): GroundInfo {
        const anchors: GroundAnchor[] = [];
        const seen = new Set<string>();
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                const chunk = { x: coordinates.x + dx, z: coordinates.z + dz };
                for (const side of sides) {
                    const key = edgeKey(chunk, side);
                    if (seen.has(key)) continue;
                    seen.add(key);
                    const [a, b] = chunksOfEdge(key);
                    if (isLand(this.zoneOf(a)) === isLand(this.zoneOf(b))) continue;
                    const shape = this.edge(key);
                    const crossing = shape.kind !== 'wall' && this.crossing(a, b);
                    if (!crossing) continue;

                    const [from, to] = edgeSegment(a, b);
                    const length = worldConfig.chunkSize;
                    const [start, end] =
                        shape.kind === 'open'
                            ? [0, length]
                            : [Math.max(0, shape.start - 1.5), Math.min(length, shape.end + 1.5)];
                    const at = (along: number): Vec2 => [
                        from[0] + ((to[0] - from[0]) * along) / length,
                        from[1] + ((to[1] - from[1]) * along) / length,
                    ];
                    anchors.push({ from: at(start), to: at(end), height: crossing.level });
                }
            }
        }
        const corners = this.cornerEdges(coordinates);
        return {
            dunes: this.terrainCorners(coordinates),
            wold: this.leastAtCorners(coordinates, ({ wold }) => (wold ? 1 : 0)),
            erg: this.leastAtCorners(coordinates, ({ erg }, chunk) =>
                erg && this.chunk(chunk).archetype === desertlandConfig.ground ? 1 : 0,
            ),
            mire: this.leastAtCorners(coordinates, ({ mire }) => (mire ? 1 : 0)),
            anchors,
            corners,
            banks: bankCrests([...sides.map((side) => this.edgeAt(coordinates, side)), ...corners]),
            ...this.coastGround(coordinates),
        };
    }

    /** The edges that end at a chunk's corners from outside it: two at each corner. */
    private cornerEdges({ x, z }: ChunkCoordinates): CornerEdge[] {
        const besides: [ChunkCoordinates, Side][] = ([-1, 1] as const).flatMap((step): [ChunkCoordinates, Side][] => [
            [{ x: x + step, z }, 'n'],
            [{ x: x + step, z }, 's'],
            [{ x, z: z + step }, 'w'],
            [{ x, z: z + step }, 'e'],
        ]);
        return besides.map(([chunk, side]) => this.edgeAt(chunk, side));
    }

    private edgeAt(chunk: ChunkCoordinates, side: Side): CornerEdge {
        const beyond = neighborOf(chunk, side);
        const [from, to] = edgeSegment(chunk, beyond);
        const key = edgeKey(chunk, side);
        return {
            key,
            from,
            to,
            shape: this.edge(key),
            between: [this.chunk(chunk), this.chunk(beyond)],
            ...(this.isSheer(key) ? { isSheer: true as const } : {}),
        };
    }

    /**
     * The grounds of a chunk in the open and its eight neighbours, wherever they are loose or run over its own, whatever
     * stands between them: every chunk then finds the same ground at a point of the world, so no line shows where two meet.
     */
    private soilsAround({ x, z }: ChunkCoordinates): Soils {
        const own = this.placeAt({ x, z }).materials.floor;
        return [-1, 0, 1].flatMap((dz) =>
            [-1, 0, 1].map((dx) => {
                const { enclosure, materials } = this.placeAt({ x: x + dx, z: z + dz });
                return enclosure === 'outdoor' && runsOver(materials.floor, own) ? materials.floor : undefined;
            }),
        );
    }

    // ── architect edits ───────────────────────────────────────────────────────

    cycleZone(coordinates: ChunkCoordinates, step: 1 | -1): void {
        const zone = cycle(zoneIds, this.chunk(coordinates).zone, step);
        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, zone, 'rezone'));
        const wing = wingMood(this.seed, coordinates, zone, false);
        const archetype = random.weighted(moodedOdds(archetypeWeights(zone), wing));
        this.update(coordinates, { zone, archetype, variant: 0, mood: roomMood(archetype, wing) });
        this.edited('chunks', chunkKey(coordinates));
    }

    /** Steps through the zone's own archetypes first, then every other one: any archetype runs in any zone. */
    cycleArchetype(coordinates: ChunkCoordinates, step: 1 | -1): void {
        const record = this.chunk(coordinates);
        const own = typedEntries(archetypeWeights(record.zone)).map(([id]) => id);
        const all = Object.keys(archetypes).filter(isArchetypeId);
        const ordered = [...all.filter((id) => own.includes(id)), ...all.filter((id) => !own.includes(id))];
        this.update(coordinates, { archetype: cycle(ordered, record.archetype, step) });
        this.edited('chunks', chunkKey(coordinates));
    }

    reroll(coordinates: ChunkCoordinates): void {
        this.update(coordinates, { variant: this.chunk(coordinates).variant + 1 });
        this.edited('chunks', chunkKey(coordinates));
    }

    cycleEdge(key: string, step: 1 | -1): void {
        const kind = cycle(edgeKinds, this.edge(key).kind, step);
        this.save.edges[key] = this.shapeEdge(kind, new SeededRandom(hash(this.seed, key, kind, 'edit')));
        this.kept = undefined;
        this.edited('edges', key);
        this.dirty = true;
    }

    /** Marks a chunk or edge, by key, as reshaped by the architect. */
    private edited(part: 'chunks' | 'edges', key: string): void {
        const edits = (this.save.edits ??= { chunks: [], edges: [] });
        if (!edits[part].includes(key)) edits[part].push(key);
    }

    /** Whether the bedroom the dream began in stands at the origin, and not what an old world held there before there was one. */
    get hasHome(): boolean {
        return this.chunk(bedroomConfig.chunk).archetype === 'bedroom';
    }

    /** Whether the player is home from the dream and has yet to sleep. */
    private get isBackAtNight(): boolean {
        return !!this.save.escaped && this.save.awake === false;
    }

    /**
     * Whether nothing stands at a chunk any more, not even far off: once the player is home, the dream is gone, and
     * only the home is left.
     */
    isGone(coordinates: ChunkCoordinates): boolean {
        if (!this.save.escaped || !this.hasHome) return false;

        const isAt = ({ x, z }: ChunkCoordinates) => coordinates.x === x && coordinates.z === z;
        return ![bedroomConfig.chunk, bedroomConfig.house].some(isAt);
    }

    /**
     * Lays the home as the player comes back to it through the exit: the house still in the night they left it in,
     * walled off from the dream on every side. Returns whether anything changed: not where it already is so, nor in a
     * world without a home.
     */
    returnHome(): boolean {
        if (!this.hasHome) return false;

        const { chunk, house } = bedroomConfig;
        const isLaid = this.save.awake === false && this.save.chunks[chunkKey(house)]?.archetype === 'house';
        if (isLaid && this.chunk(house).zone === 'bedroom' && this.chunk(chunk).zone === 'bedroom') return false;

        this.save.awake = false;
        this.update(chunk, { zone: 'bedroom', finish: undefined });
        this.layHouse({ zone: 'bedroom', archetype: 'house', variant: this.chunk(chunk).variant, elevation: 0 });
        return true;
    }

    /**
     * Makes the home real, as the player wakes in it: the bedroom by day, beyond its door the house, with what the dream
     * left in it (`echoOf`). Returns whether anything changed: not where it already is so, nor in a world without a home.
     */
    wakeHome(): boolean {
        if (!this.hasHome) return false;

        const { chunk, house } = bedroomConfig;
        const isAwake = this.save.awake !== false && this.chunk(chunk).zone === 'realBedroom';
        if (isAwake && this.chunk(house).zone === 'house') return false;

        this.save.awake = true;
        this.update(chunk, { zone: 'realBedroom', finish: undefined });
        if (this.chunk(house).zone !== 'house') {
            this.layHouse({ zone: 'house', archetype: 'house', variant: this.chunk(chunk).variant, elevation: 0 });
            const { dreamer = freshDreamer(), statue, wave, waveAnswer } = this.save;
            this.save.echo = {
                ...echoOf(dreamer),
                ...(sawTheWave(wave) ? { sea: keepsakeOf(waveAnswer) } : {}),
                ...(statue && isEstranged(statue) ? estrangedEcho(statue) : {}),
            };
        }
        this.dirty = true;
        return true;
    }

    /** Lays the house as `record`, open to nothing but the bedroom. */
    private layHouse(record: ChunkRecord): void {
        const { chunk, door, house } = bedroomConfig;
        const bedroomDoor = edgeKey(chunk, door.side);
        this.save.edges[bedroomDoor] = this.bedroomEdge(bedroomDoor) ?? { kind: 'wall' };
        this.save.chunks[chunkKey(house)] = record;
        this.forgetGround();
        for (const side of sides) {
            const key = edgeKey(house, side);
            if (key !== bedroomDoor) this.save.edges[key] = { kind: 'wall' };
        }
        this.dirty = true;
    }

    /**
     * Brings a save of the curated world up to the plan, where the plan changed since the save was laid:
     * everything the layout decided comes from the plan and the rules again, and the player keeps their
     * progress. One standing where the plan changed what they stand in, or its edges, wakes in the bedroom.
     */
    private adoptPlan(version: number): void {
        const { save } = this;
        if (save.curated === version) return;

        const position = save.player?.position;
        const standing = position && chunkAt(position[0], position[2], worldConfig.chunkSize);
        const surroundings = () =>
            standing && JSON.stringify([this.chunk(standing), sides.map((side) => this.edge(edgeKey(standing, side)))]);
        const before = surroundings();
        save.chunks = {};
        save.edges = {};
        delete save.opensInto;
        delete save.edits;
        this.forgetGround();
        if (surroundings() !== before) delete save.player;
        save.curated = version;
        this.dirty = true;
    }

    /** Forgets a chunk and its edges, and any edit of them: they come from the plan and the rules again. */
    reset(coordinates: ChunkCoordinates): void {
        this.forgetGround();
        const chunk = chunkKey(coordinates);
        const edges = sides.map((side) => edgeKey(coordinates, side));
        delete this.save.chunks[chunk];
        for (const key of edges) {
            delete this.save.edges[key];
            delete this.save.opensInto?.[key];
        }
        const { edits } = this.save;
        if (edits) {
            edits.chunks = edits.chunks.filter((key) => key !== chunk);
            edits.edges = edits.edges.filter((key) => !edges.includes(key));
        }
        this.dirty = true;
    }

    // ── the sea ───────────────────────────────────────────────────────────────

    /** Where the sea lies: along the bays of the journey, over a preview of it, or nowhere. */
    private get coast(): Coast | undefined {
        if (this.laidCoast === undefined) {
            const { archetype, zone } = this.overrides;
            const { journey } = this;
            if (archetype && archetypes[archetype].zone === 'sea') {
                const [from, to] = archetypes[archetype].offshore?.[this.seaProfile] ?? [0, 0];
                const end = this.previewedEnd;
                if (end === 'beach') this.laidCoast = previewCoast((from + to) / 2);
                else this.laidCoast = previewCoast(isWound(end) ? undefined : guardOut(end), end);
            } else if (this.previewsSeafront || this.previewsCliff) this.laidCoast = previewSeafront();
            else if (!archetype && zone === 'sea') this.laidCoast = previewCoast();
            else this.laidCoast = journey?.bays ? layCoast(this.seed, journey, journey.bays) : null;
        }
        return this.laidCoast ?? undefined;
    }

    /** Whether this world previews a room with its front on the sea: the rooms run up to a coast to the south. */
    private get previewsSeafront(): boolean {
        const { archetype } = this.overrides;
        return archetype !== undefined && archetypes[archetype].seafront === true;
    }

    /** Whether this world previews the convent's terraces, or a room of them, which stand at the top of its cliff. */
    private get previewsCliff(): boolean {
        const { archetype, zone } = this.overrides;
        return (archetype ? archetypes[archetype].zone : zone) === cliffZone;
    }

    /**
     * The side a room could front the sea by: the furthest out of those it meets the beach by on the level, where its
     * zone has such rooms and it lies on the band. The plan alone decides it, never the room that comes to stand there.
     */
    private seafrontSide(chunk: ChunkCoordinates): Side | undefined {
        const { coast } = this;
        if (!coast || this.isSea(chunk)) return undefined;
        // A wall of glass would give away what the bank out there hides.
        if (this.landsEndBy(chunk) === 'bank' || !this.isWayDown(chunk)) return undefined;

        const facing = sides.filter((side) => this.isSea(neighborOf(chunk, side)));
        if (!facing.length || !seafrontRooms(this.zoneOf(chunk)).length) return undefined;
        if (!this.previewsSeafront && (!this.onBand(chunk) || this.isLanding(chunk))) return undefined;
        // A stair up to a raised doorway would stand between the room and its view.
        if (this.liesBelowNeighbor(chunk, this.elevation(chunk))) return undefined;

        const outTo = (side: Side) => coast.offshoreAt(middleOf(neighborOf(chunk, side)));
        return facing
            .filter((side) => this.crossing(chunk, neighborOf(chunk, side)))
            .sort((one, other) => outTo(other) - outTo(one))[0];
    }

    /**
     * The room with its front on the sea that stands here in place of `ruled`: one to a stretch of the shore, and only
     * one that climbs and descends as `ruled` does, so every way through stays as the journey planned it.
     */
    private seafrontRoom(chunk: ChunkCoordinates, zone: ZoneId, ruled: ArchetypeId): ArchetypeId | undefined {
        const side = this.seafrontSide(chunk);
        if (!side) return undefined;
        // A walk begun before there were such rooms may already hold the edge, as something else.
        const kept = this.save.edges[edgeKey(chunk, side)];
        if (kept && kept.kind !== 'open') return undefined;

        const rank = ({ x, z }: ChunkCoordinates) => hashUnit(this.seed, x, z, 'seafront');
        const own = rank(chunk);
        const outranked = frontsBeside.some(([dx, dz]) => {
            const other = { x: chunk.x + dx, z: chunk.z + dz };
            return rank(other) > own && this.seafrontSide(other) !== undefined;
        });
        if (outranked) return undefined;

        const alike = alikeOdds(zone, Object.fromEntries(seafrontRooms(zone).map((id) => [id, 1])), ruled);
        const random = new SeededRandom(hash(this.seed, chunk.x, chunk.z, 'seafront room'));
        return Object.keys(alike).length ? random.weighted(alike) : undefined;
    }

    /** Which sea this world has, by how its bed goes down. */
    get seaProfile(): SeaProfile {
        return seaProfileOf(this.journeyEdition);
    }

    /** The great shapes on the bed of the sea (`seaForms.ts`), in worlds planned since there were any. */
    private get formedBed(): { formed?: true } {
        return laysSeaForms(this.journeyEdition) ? { formed: true } : {};
    }

    /**
     * Whether a chunk is the sea's: its water, its bed, or the shore between it and the band. No sea lies beside the
     * ways over the clouds, but where it was built already: nothing leads down to it, and it would hang there cut off.
     */
    isSea(chunk: ChunkCoordinates): boolean {
        const { coast } = this;
        if (!coast?.isSea(chunk)) return false;
        if (this.save.chunks[chunkKey(chunk)]?.zone === 'sea') return true;

        const key = chunkKey(chunk);
        let isAloft = this.aloftInland.get(key);
        if (isAloft === undefined) {
            const inland = coast.inlandOf(chunk);
            isAloft = !!inland && isSkyway(this.zoneOf(inland));
            this.aloftInland.set(key, isAloft);
        }
        return !isAloft;
    }

    /**
     * The great wave off the bay a chunk is nearest: how near it may come (`waveSpan`), all the way in a preview of the sea,
     * what it is like, which is settled from now on, what is impossible about it, and where the ship before it is bound.
     */
    waveBy(chunk: ChunkCoordinates): WaveAshore {
        const { coast, journey } = this;
        this.settleBayMood(chunk);
        const answer = this.waveAnswerBy(chunk);
        const manner = answer ? waveAnswerConfig.manners[answer] : waveMannerOf[this.bayMoodBy(chunk)];
        const ship = answer ? waveAnswerConfig.ships[answer] : 'out';
        // A preview of the sea alone is its own last shore.
        if (!coast || !journey?.bays)
            return {
                span: [0, 1],
                manner,
                ship,
                ...(comesIn(this.bayMoodBy(chunk)) ? { comesIn: true as const } : {}),
            };

        const bay = coast.bayOf(chunk);
        const isLast = bay === journey.bays.bays.length - 1;
        const span = waveSpan(journey.bays, bay, (isLast ? answer : this.walkedAs()) === 'fled');
        const isComing = isLast && comesIn(this.bayMoodBy(chunk)) && !this.save.sunken && !this.plan;
        if (!isComing) return { span, manner, ship, wonder: waveWonder(this.seed, journey.bays, bay) };

        // It hangs back there, and stands still for whoever stares at it, until it sets out.
        const { hangs } = waveFallConfig;
        return { span: [Math.min(span[0], hangs), hangs], manner, ship, wonder: 'stops', comesIn: true };
    }

    /** Whether the walk comes by the sea anywhere. */
    get hasSea(): boolean {
        return this.coast !== undefined;
    }

    /** The way out to the open sea, as a unit vector: every bay of a walk lies on the one side of its band. */
    get outToSea(): Vec2 {
        const bays = this.journey?.bays;
        if (!bays) return [0, 1];

        const [x, z] = bandHeading(this.seed);
        return [-z * bays.side, x * bays.side];
    }

    /** The way the sun goes down, as a unit vector: over the sea, a little to one side, where the world has one. */
    get sunsetWay(): Vec2 {
        const lean = hashUnit(this.seed, 'hours', 'sunset') - 0.5;
        const bays = this.journey?.bays;
        const turn = bays ? lean * 0.8 : this.coast ? 0.25 : lean * 2 * Math.PI;
        const out = this.outToSea;
        return [out[0] * Math.cos(turn) - out[1] * Math.sin(turn), out[0] * Math.sin(turn) + out[1] * Math.cos(turn)];
    }

    /** The world height of the sea nearest a chunk; none where the world has none. */
    seaLevelNear(chunk: ChunkCoordinates): number | undefined {
        return this.coast && this.seaLevelBy(chunk);
    }

    /**
     * Where a doorway in the deep at `from` comes out: on the bed off the nearest shore of another kind of place, or failing
     * that off any shore well along the coast, as far out and about as deep as it stands itself. The way out to sea goes with it.
     */
    otherShore(from: ChunkCoordinates): Beach | undefined {
        if (!this.coast) return undefined;

        const deep = this.seaAt(middleOf(from), this.seaLevelBy(from));

        const here = this.shoreBy(from);
        let another: Beach | undefined;
        for (const [dx, dz] of otherShoreOffsets) {
            const chunk = { x: from.x + dx, z: from.z + dz };
            if (!this.isSea(chunk) || (another && this.shoreBy(chunk) === here)) continue;

            const beach = this.beachIn(chunk);
            const bed = beach && this.bedOff(beach, deep);
            const middle = middleOf(from);
            const away = bed ? distanceBetween(middle, bed.position) : 0;
            if (!bed || away < otherShoreFrom * worldConfig.chunkSize) continue;
            if (this.shoreBy(chunk) !== here) return bed;

            another = bed;
        }
        return another;
    }

    /**
     * Where the great wave leaves someone it took off the shore nearest `from` (`design/washedUp.ts`): a room of the bed that
     * holds what they come round in, laid in a chunk nobody has built, the nearest there is to straight out from the beach, or
     * a point just short of the abyss. The way out to sea goes with it. None where there is no beach, or no bed left for it.
     */
    leftOnBed(from: ChunkCoordinates, place: Exclude<WashedUp, 'inland'>): LeftOnBed | undefined {
        const beach = this.beachNear(from);
        if (!beach) return undefined;

        const { outward } = beach;
        if (place === 'lip') {
            const position = this.bedStraightOut(beach, seaProfiles[this.seaProfile].lip - washedUpConfig.shortOfLip);
            if (position) this.lightTheWay(position, outward);
            return position && { position, outward };
        }
        if (place === 'slope') {
            const position = this.bedStraightOut(beach, washedUpConfig.halfway);
            if (position) this.layOnBed(chunkAt(...position, worldConfig.chunkSize));
            return position && { position, outward };
        }
        const own = this.roomOff(chunkAt(...beach.position, worldConfig.chunkSize));
        const wanted = place === 'shore' ? own : roomsLeftIn[place];
        // A sea with no deep to it has no room for what lies there.
        const room = archetypes[wanted].offshore?.[this.seaProfile] ? wanted : own;
        const chunk = this.bedToLay(beach, room);
        if (!chunk) return undefined;

        this.layOnBed(chunk, { archetype: room, variant: room === own || place === 'bed' ? 0 : 1 });
        if (room === 'seaLion') this.save.once = { ...this.save.once, lionHall: chunk };
        this.lightTheWay(middleOf(chunk), outward);
        const [x, z] = middleOf(chunk);
        const further = standsBack[room] ?? 0;
        return { position: [x + outward[0] * further, z + outward[1] * further], outward, room };
    }

    /** Whether the lion a world holds but once lies in a chunk of the bed of the sea, and so has no hall. */
    private isLionsBed(chunk: ChunkCoordinates): boolean {
        return this.save.chunks[chunkKey(chunk)]?.archetype === 'seaLion';
    }

    /**
     * Whether the lion waits on the bed of the sea for someone the great wave takes at `here`: in some dreams, where they never came to its
     * hall and it does not stand further along their walk.
     */
    awaitsLion(here: ChunkCoordinates): boolean {
        const { journey, save } = this;
        // The curated world has its hall where its plan puts it.
        if (save.curated !== undefined || hashUnit(this.seed, 'lion under the sea') >= washedUpConfig.lion)
            return false;
        if (save.discovered?.some((key) => save.chunks[key]?.archetype === 'lionHall')) return false;

        const hall = save.once?.lionHall;
        const at = journey && hall && placeOf(journey, hall)?.along;
        const inland = this.coast?.inlandOf(here) ?? here;
        const along = journey && placeOf(journey, inland)?.along;
        return at === undefined || (along !== undefined && at < along);
    }

    /** Settles a chunk of the bed for someone to come round in, as `laid`, with what held their eye longest in the dream lying there. */
    private layOnBed(chunk: ChunkCoordinates, laid?: Pick<ChunkRecord, 'archetype' | 'variant'>): void {
        if (!laid && this.isBuilt(chunk)) return;

        this.settleSea(chunk);
        this.settleBayMood(chunk);
        const [longest] = this.save.dreamer?.stared ?? [];
        const returns = longest?.seconds >= washedUpConfig.remembered ? longest.motif : undefined;
        const key = chunkKey(chunk);
        const isLaid = this.isBuilt(chunk);
        this.save.chunks[key] = {
            ...(this.save.chunks[key] ?? this.proceduralChunk(chunk)),
            ...laid,
            ...(returns && !isLaid ? { returns } : {}),
        };
        this.dirty = true;
    }

    /** What stands off the beach in a chunk for someone to come round in (`roomOff` in `design/washedUp.ts`). */
    private roomOff(shore: ChunkCoordinates): ArchetypeId {
        const { journey, save } = this;
        const inland = this.coast?.inlandOf(shore);
        const knowsTheStreets =
            !!journey?.homeStreets ||
            save.steps?.[0].zone === hillEstateConfig.zone ||
            (!!inland && this.zoneOf(inland) === hillEstateConfig.zone);
        return roomOff(this.shoreBy(shore), knowsTheStreets);
    }

    /**
     * The room of the walk in the middle of its last bay, as someone comes to it whom a creepy wave has followed there, to look at what comes
     * of it; none where the world has no bays.
     */
    comeToLastShore(): ChunkCoordinates | undefined {
        const { journey, save } = this;
        const bays = journey?.bays?.bays ?? [];
        const last = bays.at(-1);
        if (!journey || !last) return undefined;

        const middle = (last.from + last.to) / 2;
        const rooms = [...journey.places].filter(([, { deadEnd }]) => deadEnd === undefined);
        const [key] = rooms.reduce((a, b) => (Math.abs(b[1].along - middle) < Math.abs(a[1].along - middle) ? b : a));
        save.wave = 1;
        save.bayMoods = { ...save.bayMoods, [bays.length - 1]: this.overrides.mood ?? 'creepy' };
        return chunkOfKey(key);
    }

    /**
     * The rooms further along the walk the great wave may throw someone into from the shore `here`, those the sea stands in
     * first (`design/washedUp.ts`), each time in the same order.
     */
    roomsThrownInto(here: ChunkCoordinates): ChunkCoordinates[] {
        const { journey } = this;
        const from = this.isSea(here) ? this.coast?.inlandOf(here) : here;
        if (!journey || !from) return [];

        const rooms = roomsAhead(journey, from, hash(this.seed, 'washed up'), washedUpConfig.inland);
        const isFlooded = (room: ChunkCoordinates) => {
            const record = this.chunk(room);
            return record.drowned !== undefined || (this.seaStandsIn(room) !== undefined && takesTheSea(record));
        };
        return this.memoised(() => {
            const [flooded, dry] = [rooms.filter(isFlooded), rooms.filter((room) => !isFlooded(room))];
            return [...flooded, ...dry].slice(0, washedUpConfig.inland.looked);
        });
    }

    /** What waits on the climb up the bay a chunk lies in, for someone the great wave left there. */
    climbBy(chunk: ChunkCoordinates): ReturnType<typeof climbOf> {
        return climbOf(this.bayMoodBy(chunk));
    }

    /** Has lamps stand up the slope from where the wave left someone, as far as nothing is built yet, where the shore has them lead home. */
    private lightTheWay(from: Vec2, outward: Vec2): void {
        const { chunkSize } = worldConfig;
        const bed = chunkAt(...from, chunkSize);
        if (this.save.lampsHome || this.climbBy(bed) !== 'lamps') return;

        const { clear } = lampsOutConfig;
        let shore = bed;
        for (let along = 0; along < washedUpConfig.lampsReach; along += clear) {
            const [x, z]: Vec2 = [from[0] - outward[0] * along, from[1] - outward[1] * along];
            const round = [-chunkSize / 2, 0, chunkSize / 2].flatMap((dx) =>
                [-chunkSize / 2, 0, chunkSize / 2].map((dz) => chunkAt(x + dx, z + dz, chunkSize)),
            );
            const passes = round.filter((chunk) => chunkKey(chunk) !== chunkKey(bed));
            if (passes.some((chunk) => this.isBuilt(chunk) || !this.isSea(chunk))) break;

            shore = chunkAt(x, z, chunkSize);
        }
        if (chunkKey(shore) === chunkKey(bed)) return;

        this.save.lampsHome = { shore, bed };
        this.dirty = true;
    }

    /** The point of the bed `out` metres from the waterline, straight out from a beach; none where the sea does not reach so far. */
    private bedStraightOut({ position, outward }: Beach, out: number): Vec2 | undefined {
        for (let along = 0; along < out * 2; along++) {
            const point: Vec2 = [position[0] + outward[0] * along, position[1] + outward[1] * along];
            const chunk = chunkAt(...point, worldConfig.chunkSize);
            if (this.isSea(chunk) && this.seaAt(point, this.seaLevelBy(chunk)).out >= out) return point;
        }
        return undefined;
    }

    /** The chunk of the bed nearest to straight out from a beach that lies as far out as `room` does and may still be laid as one, or is one already. */
    private bedToLay(beach: Beach, room: ArchetypeId): ChunkCoordinates | undefined {
        const { coast } = this;
        const within = archetypes[room].offshore?.[this.seaProfile];
        const shore = chunkAt(...beach.position, worldConfig.chunkSize);
        const heart = within && this.bedStraightOut(beach, (within[0] + within[1]) / 2);
        if (!coast || !heart) return undefined;

        const { x, z } = chunkAt(...heart, worldConfig.chunkSize);
        return offsetsWithin(0, washedUpConfig.aside)
            .map(([dx, dz]) => ({ x: x + dx, z: z + dz }))
            .find((chunk) => {
                const isLaid = this.save.chunks[chunkKey(chunk)]?.archetype === room;
                if (!this.isSea(chunk) || coast.bayOf(chunk) !== coast.bayOf(shore)) return false;
                if (!this.leadsAshore(chunk) || (this.isBuilt(chunk) && !isLaid)) return false;
                if (this.lockRoomOf(chunk) || this.holdsSpur(chunk)) return false;

                const out = this.offshoreIn(chunk);
                return out >= within[0] && out < within[1];
            });
    }

    /** The point of the bed straight out from a beach that lies as far `out` as another does, where it is about as deep there. */
    private bedOff({ position, outward }: Beach, { depth, out }: { depth: number; out: number }): Beach | undefined {
        const further = out + coastConfig.beach / 2;
        const bed: Vec2 = [position[0] + outward[0] * further, position[1] + outward[1] * further];
        const chunk = chunkAt(bed[0], bed[1], worldConfig.chunkSize);
        if (!this.isSea(chunk)) return undefined;

        return Math.abs(this.seaAt(bed, this.seaLevelBy(chunk)).depth - depth) < shoreConfig.asDeep
            ? { position: bed, outward }
            : undefined;
    }

    /** The beach nearest a chunk of the sea, and the way out to sea there; none where it lies off no beach. */
    beachNear({ x, z }: ChunkCoordinates): Beach | undefined {
        for (const [dx, dz] of beachOffsets) {
            const beach = this.beachIn({ x: x + dx, z: z + dz });
            if (beach) return beach;
        }
        return undefined;
    }

    /** The dry middle of the beach nearest the middle of a chunk, and the way out to sea there; none without a beach. */
    private beachIn(chunk: ChunkCoordinates): Beach | undefined {
        const { coast } = this;
        const [x, z] = middleOf(chunk);
        const wanted = -coastConfig.beach / 2;
        const { bends, descent, beach } = coastConfig;
        const offshore = coast?.offshoreAt([x, z]) ?? 0;
        // No one is ever put down on a beach with no way off it.
        if (!coast || !this.isSea(chunk) || !this.leadsAshore(chunk)) return undefined;
        if (offshore < bends || offshore > bends + descent.most + beach * 2) return undefined;

        const level = this.seaLevelBy(chunk);
        const slope = (dx: number, dz: number) =>
            coast.offshoreAt([x + dx, z + dz]) - coast.offshoreAt([x - dx, z - dz]);
        const [wayX, wayZ] = [slope(2, 0), slope(0, 2)];
        const length = Math.hypot(wayX, wayZ);
        const along = wanted - this.seaAt([x, z], level).out;
        if (length < 1 || Math.abs(along) > worldConfig.chunkSize * 0.7) return undefined;

        const outward: Vec2 = [wayX / length, wayZ / length];
        const position: Vec2 = [x + outward[0] * along, z + outward[1] * along];
        return Math.abs(this.seaAt(position, level).out - wanted) < 2.5 ? { position, outward } : undefined;
    }

    /** The world height of the open ground at a world point, going down into the sea on the coast. */
    landAt(point: Vec2): number {
        const natural = landHeight(this.seed, point);
        const { coast } = this;
        if (!coast) return natural;

        const wild = this.wildnessAt(point);
        const offshore = coast.offshoreAt(point);
        if (wild === 1 && offshore <= 0) return natural;

        const chunk = chunkAt(point[0], point[1], worldConfig.chunkSize);
        return coastLand(
            natural,
            {
                offshore,
                wild,
                level: this.seaLevelBy(chunk),
                shores: this.shoresAt(point),
                profile: this.seaProfile,
                end: this.landsEndBy(chunk),
                outward: this.outToSea,
                ...this.formedBed,
                ...this.spurAcross(chunk),
            },
            point,
        );
    }

    /**
     * How deep the sea is at a world point under a surface at `level`, in metres, below 0 on dry land and wherever the
     * sea has no business to be, and how far `out` from the waterline the point lies.
     */
    seaAt(point: Vec2, level: number): { depth: number; out: number } {
        const { coast } = this;
        const offshore = coast?.offshoreAt(point) ?? Number.NEGATIVE_INFINITY;
        const chunk = chunkAt(point[0], point[1], worldConfig.chunkSize);
        // The coast runs on beside the ways over the clouds, but no sea lies there.
        const wet = offshore > coastConfig.bends && (this.isSea(chunk) || !coast?.isSea(chunk));
        const end = this.landsEndBy(chunk);
        const land = lerp(level + backshoreOf(end), landHeight(this.seed, point), this.wildnessAt(point));
        return { depth: wet ? level - this.landAt(point) : -2, out: offshore - waterlineOf(land, level, end) };
    }

    /** How wild the land is at a world point, from 0 to 1: see {@link wildAt}. */
    private wildnessAt([x, z]: Vec2): number {
        const [u, v] = [x / worldConfig.chunkSize, z / worldConfig.chunkSize];
        const chunk = { x: Math.floor(u), z: Math.floor(v) };
        const [s, t] = [u - chunk.x, v - chunk.z];
        const corner = (dx: number, dz: number) => this.wildAt(chunk.x + dx, chunk.z + dz);
        return (corner(0, 0) * (1 - s) + corner(1, 0) * s) * (1 - t) + (corner(0, 1) * (1 - s) + corner(1, 1) * s) * t;
    }

    /** The shores that have a share in the bed of the sea at a world point. */
    shoresAt([x, z]: Vec2): ShoreShares {
        const [u, v] = [x / worldConfig.chunkSize, z / worldConfig.chunkSize];
        const chunk = { x: Math.floor(u), z: Math.floor(v) };
        const corners = [0, 1].flatMap((dz) => [0, 1].map((dx) => this.shoreBy({ x: chunk.x + dx, z: chunk.z + dz })));
        return sharesOf(corners, u - chunk.x, v - chunk.z);
    }

    /** The shore a chunk is on, or would be were it the sea's: as built, or as the place inland of it has it. */
    private shoreBy(chunk: ChunkCoordinates): ShoreStyle {
        const key = chunkKey(chunk);
        let shore = this.shoresBy.get(key);
        if (shore === undefined) {
            const saved = this.save.chunks[key];
            shore = shoreOfFinish(saved?.zone === 'sea' ? saved.finish : this.shoreFinish(chunk));
            this.shoresBy.set(key, shore);
        }
        return shore;
    }

    /**
     * The place inland that lights a chunk of the sea, and how far: wholly at the top of the beach, and less the further
     * out, until the sea has a light of its own. Only a place that lets the sky in has any to lend.
     */
    lightAshore(chunk: ChunkCoordinates): { zone: ZoneId; share: number } | undefined {
        const { coast } = this;
        if (!coast?.isSea(chunk)) return undefined;

        const inland = coast.inlandOf(chunk);
        if (!inland) return undefined;

        const zone = this.zoneOf(inland);
        const { enclosure, atmosphere } = zones[zone];
        if (enclosure !== 'outdoor' && !atmosphere.hours) return undefined;

        const { most, from, to } = shoreConfig.lent;
        const share = most * smoothstep(to, from, coast.offshoreAt(middleOf(chunk)));
        return share > 0 ? { zone, share } : undefined;
    }

    /** How wild the land is where four chunks meet: wholly where any of them is open land of the band or beyond it. */
    private wildAt(x: number, z: number): number {
        const key = `${x},${z}`;
        let wild = this.wildness.get(key);
        if (wild === undefined) {
            const around = [-1, 0].flatMap((dx) => [-1, 0].map((dz) => ({ x: x + dx, z: z + dz })));
            wild = around.some((chunk) => !this.isSea(chunk) && isLand(this.zoneOf(chunk))) ? 1 : 0;
            this.wildness.set(key, wild);
        }
        return wild;
    }

    /** Whether any of the sea is in a chunk or beside it, corners and all. */
    private isBySea({ x, z }: ChunkCoordinates): boolean {
        return decidedAround.some(([dx, dz]) => this.isSea({ x: x + dx, z: z + dz }));
    }

    /** The coast round a chunk of open ground, for whoever builds it, where any of the sea is beside it. */
    private coastGround(coordinates: ChunkCoordinates): { coast?: CoastGround } {
        const { coast } = this;
        if (!coast || !this.isBySea(coordinates)) return {};

        const { x, z } = coordinates;
        const size = worldConfig.chunkSize;
        const grid = (count: number) =>
            Array.from({ length: count * count }, (_, index): Vec2 => [index % count, Math.floor(index / count)]);
        return {
            coast: {
                profile: this.seaProfile,
                end: this.landsEndBy(coordinates),
                outward: this.outToSea,
                ...this.formedBed,
                ...this.spurAcross(coordinates),
                level: this.seaLevelBy({ x, z }),
                offshore: grid(coastSpan).map(([i, j]) =>
                    coast.offshoreAt([
                        (x - 1) * size + i * coastConfig.lattice,
                        (z - 1) * size + j * coastConfig.lattice,
                    ]),
                ),
                wild: grid(4).map(([i, j]) => this.wildAt(x - 1 + i, z - 1 + j)),
                shores: grid(4).map(([i, j]) => this.shoreBy({ x: x - 1 + i, z: z - 1 + j })),
            },
        };
    }

    /**
     * The level of the sea in the bay a chunk lies by: as saved, or where it meets the most of the floors along the
     * band there, a little below them. A preview's lies at 0, or under the floors of a room with its front on the sea.
     */
    private seaLevelBy(chunk: ChunkCoordinates): number {
        const { coast, journey } = this;
        if (this.previewsSeafront) return -coastConfig.backshore;
        if (this.previewsCliff) return -backshoreOf(this.previewedEnd);
        if (!coast || !journey?.bays) return 0;
        if (this.landForm) return seaLevelOf(this.landForm.bays);

        const bay = coast.bayOf(chunk);
        const saved = this.save.seas?.[bay];
        if (saved !== undefined) return saved;

        let level = this.seaLevels.get(bay);
        if (level === undefined) {
            level = this.ruledSeaLevel(coast, journey, bay);
            this.seaLevels.set(bay, level);
        }
        return level;
    }

    private ruledSeaLevel(coast: Coast, plan: JourneyPlan, bay: number): number {
        const { driest, highest, drop } = shoreConfig;
        const floors: number[] = [];
        const stretch = plan.bays?.bays[bay];
        for (const [key, place] of plan.places) {
            if (!stretch || place.deadEnd !== undefined || place.along < stretch.from || place.along > stretch.to)
                continue;

            const [x, z] = key.split(',').map(Number);
            const zone = this.zoneOf({ x, z });
            if (isSkyway(zone)) continue;

            for (const side of sides) {
                const beyond = neighborOf({ x, z }, side);
                if (!this.isSea(beyond)) continue;

                const [from, to] = edgeSegment({ x, z }, beyond);
                floors.push(isLand(zone) ? landHeight(this.seed, midpoint(from, to)) : this.elevation({ x, z }));
            }
        }
        const met = (level: number) =>
            floors.reduce((sum, floor) => {
                const over = floor - level;
                return over < driest || over > highest ? sum : sum + 1 - Math.abs(over - drop) * 0.05;
            }, 0);
        const best = floors
            .map((floor) => Math.round((floor - drop) * 10) / 10)
            .reduce<number | undefined>(
                (least, level) => (least === undefined || met(level) > met(least) ? level : least),
                undefined,
            );
        // Under a cliff the beach lies as much further down as its top stands over any other.
        return (best ?? 0) - backshoreOf(this.landsEndAt(bay)) + coastConfig.backshore;
    }

    /** How the land meets the sea in a bay of the walk, and by a chunk. */
    private landsEndAt(bay: number): LandsEnd {
        return landsEndOf[this.journey?.bays?.kinds[bay] ?? 'open'];
    }

    landsEndBy(chunk: ChunkCoordinates): LandsEnd {
        const { coast, journey } = this;
        return coast && journey?.bays ? this.landsEndAt(coast.bayOf(chunk)) : this.previewedEnd;
    }

    /** How the land meets the sea in a preview of one room: as that room asks. */
    private get previewedEnd(): LandsEnd {
        const { archetype } = this.overrides;
        if (this.previewsCliff) return 'hanging';

        return (archetype && archetypes[archetype].landsEnd) ?? 'beach';
    }

    /** Saves the level of the sea by a chunk, and the way down to it if it lies in a cove, as the first of it is built. */
    private settleSea(chunk: ChunkCoordinates): void {
        const { coast } = this;
        if (!coast || !this.journey?.bays) return;

        const bay = coast.bayOf(chunk);
        if (this.save.seas?.[bay] !== undefined) return;

        this.save.seas = { ...this.save.seas, [bay]: this.seaLevelBy(chunk) };
        const way = this.wayDownTo(bay);
        if (way !== undefined) this.save.waysDown = { ...this.save.waysDown, [bay]: way };
        this.dirty = true;
    }

    /** Whether the dreamer has faced or fled what the dream put before them, so far. */
    private walkedAs(): WaveAnswer | undefined {
        return walkedAs(this.save.dreamer ?? freshDreamer(), this.save.statue ?? {});
    }

    /**
     * How the bay a chunk is nearest answers the way the dream was walked: only the last of a walk does, or the one shore of a
     * preview, and only as it was settled.
     */
    private waveAnswerBy(chunk: ChunkCoordinates): WaveAnswer | undefined {
        if (this.overrides.mood) return undefined;

        const { bays } = this.journey?.bays ?? {};
        if (!this.coast || !bays) return this.walkedAs();

        const bay = this.coast.bayOf(chunk);
        if (bay !== bays.length - 1) return undefined;

        return this.save.bayMoods?.[bay] ? this.save.waveAnswer : this.walkedAs();
    }

    /** The one mood of the bay a chunk is nearest: what the save keeps of it, or what it would be if settled now. */
    private bayMoodBy(chunk: ChunkCoordinates): Mood {
        if (this.overrides.mood) return this.overrides.mood;

        const { bays } = this.journey?.bays ?? {};
        const bay = this.coast?.bayOf(chunk) ?? 0;
        const settled = this.save.bayMoods ?? {};
        if (settled[bay]) return settled[bay];

        const answer = this.waveAnswerBy(chunk);
        if (answer) return answeringMood(this.seed, answer);

        const { from, to } = bays?.[bay] ?? { from: 0, to: 0 };
        const heart = this.journey?.spine.find(({ along }) => along >= (from + to) / 2) ?? { x: 0, z: 0 };
        const strangeness = strangenessAt(this.seed, [
            heart.x * worldConfig.chunkSize,
            heart.z * worldConfig.chunkSize,
        ]);
        const on = bays && bays.length > 1 ? bay / (bays.length - 1) : 0;
        return bayMood(
            this.seed,
            { bay, on, strangeness },
            leaningOf(this.save.dreamer ?? freshDreamer()),
            [settled[bay - 1], settled[bay + 1]].filter((mood) => mood !== undefined),
        );
    }

    /** Saves the mood of the bay a chunk is nearest, as anyone first comes near it, and how it answers them. */
    private settleBayMood(chunk: ChunkCoordinates): void {
        const { coast } = this;
        if (!coast || !this.journey?.bays || this.overrides.mood) return;

        const bay = coast.bayOf(chunk);
        if (this.save.bayMoods?.[bay]) return;

        const [mood, answer] = [this.bayMoodBy(chunk), this.waveAnswerBy(chunk)];
        this.save.bayMoods = { ...this.save.bayMoods, [bay]: mood };
        if (answer) this.save.waveAnswer = answer;
        this.dirty = true;
    }

    /**
     * `record` with the line the sea has left on its walls, in the first rooms under a roof past the last shore of a walk whose
     * great wave the dreamer has seen from there. The first of them to be built settles where along the walk it begins.
     */
    private reachedBySea(chunk: ChunkCoordinates, record: ChunkRecord): ChunkRecord {
        const { journey, save, overrides } = this;
        if (!takesHighWater(record.zone)) return record;
        if (overrides.highWater) return { ...record, highWater: overrides.highWater };

        const { bays = [] } = journey?.bays ?? {};
        const place = journey && placeOf(journey, chunk);
        const last = bays.length - 1;
        if (!place || place.deadEnd !== undefined || last < 0 || place.along <= bays[last].to) return record;
        if (!save.bayMoods?.[last] || !sawTheWave(save.wave) || this.isExit(chunk)) return record;

        save.highWaterFrom ??= place.along;
        if (place.along > save.highWaterFrom + highWaterConfig.rooms) return record;

        return { ...record, highWater: highWaterOf(save.waveAnswer) };
    }

    /**
     * `record` with the sea standing in it, past the last shore of a walk whose great wave came in there: as high as that stretch
     * of the walk has it, and still wet up the walls. A tunnel that goes down under dark water keeps its own.
     */
    private drownedRoom(chunk: ChunkCoordinates, record: ChunkRecord): ChunkRecord {
        const drowned = this.overrides.drowned ?? this.seaStandsIn(chunk);
        if (!drowned || !takesTheSea(record) || this.isExit(chunk)) return record;
        if (record.archetype === dipConfig.room && metroDips(this.seed, chunk)) return record;

        const { flood, highWater, ...dry } = record;
        return { ...dry, drowned, ...(this.save.waveTook ? { steeped: true as const } : {}) };
    }

    /** Whether the walk is past the last shore from `along` on, as good as, and the great wave comes in there. */
    private isPastTheWave(along: number): boolean {
        const { bays = [] } = this.journey?.bays ?? {};
        const last = bays.length - 1;
        const mood = this.save.bayMoods?.[last];
        return last >= 0 && along >= bays[last].from && !!mood && comesIn(mood) && !this.save.sunken;
    }

    /** How high the sea stands over the floors where a chunk lies along the walk, where it has come in at all. */
    private seaStandsIn(chunk: ChunkCoordinates): number | undefined {
        const { journey, save } = this;
        const { bays = [] } = journey?.bays ?? {};
        const along = journey && placeOf(journey, chunk)?.along;
        if (!journey || along === undefined) return undefined;

        if (save.sunken) return seaStandsAt(Math.max(0, along), journey.length);

        const last = bays.length - 1;
        const mood = save.bayMoods?.[last];
        if (!mood || along <= bays[last].to || !sawTheWave(save.wave) || !comesIn(mood)) return undefined;

        const slowly = save.waveTook ? washedUpConfig.drains : 1;
        return seaStandsAt(along - bays[last].to, journey.length - bays[last].to, slowly);
    }

    /** Where a spur of rock cuts off the shore a chunk lies by. */
    private spurAcross(chunk: ChunkCoordinates): { spur?: Spur } {
        const spur = this.coast?.spurAt?.(chunk);
        return spur ? { spur } : {};
    }

    /** Whether a spur of rock comes out over the shore in a chunk, or close beside it. */
    private isBySpur(chunk: ChunkCoordinates): boolean {
        const { spur } = this.spurAcross(chunk);
        return !!spur && Math.abs(alongShore(middleOf(chunk), this.outToSea) - spur.along) < shoreConfig.offSpur;
    }

    /** Whether a room of the band may lead down to the shore beside it: any may, but by a cove, which has one way down. */
    private isWayDown(room: ChunkCoordinates): boolean {
        const { coast, journey } = this;
        if (this.isBySpur(room)) return false;

        const along = journey && placeOf(journey, room)?.along;
        const way = coast && journey?.bays && this.wayDownTo(coast.bayOf(room));
        return along === undefined || way === undefined || Math.abs(along - way) < bayConfig.cove.either;
    }

    /**
     * How far along the walk the one way down to a cove is: as saved, or by the room nearest where it would best be that
     * meets the beach. None for a bay with ways down all along.
     */
    private wayDownTo(bay: number): number | undefined {
        const { coast, journey } = this;
        const best = journey?.bays && wayDownBy(this.seed, journey.bays, bay);
        if (!coast || !journey || best === undefined) return undefined;

        const known = this.save.waysDown?.[bay] ?? this.waysDown.get(bay);
        if (known !== undefined) return known;

        const off = (along: number) => Math.abs(along - best);
        let way: number | undefined;
        for (const [key, { along, deadEnd }] of journey.places) {
            if (deadEnd !== undefined || (way !== undefined && off(along) >= off(way))) continue;

            const [x, z] = key.split(',').map(Number);
            const room = { x, z };
            if (coast.bayOf(room) !== bay || isSkyway(this.zoneOf(room))) continue;
            if (sides.some((side) => this.isSea(neighborOf(room, side)) && this.crossing(room, neighborOf(room, side))))
                way = along;
        }
        this.waysDown.set(bay, way ?? best);
        return way ?? best;
    }

    /**
     * Whether two neighbouring chunks of the sea lie off the same shore. The sea of each bay is shut off from the next, and from
     * what lies past the headlands its beach ends at.
     */
    private isOneShore(a: ChunkCoordinates, b: ChunkCoordinates): boolean {
        const { coast } = this;
        return coast?.bayOf(a) === coast?.bayOf(b) && coast?.isPastHeadland?.(a) === coast?.isPastHeadland?.(b);
    }

    /** Whether the bed in a chunk of the sea goes up to a beach with a way inland: off no cliff, nor past a headland. */
    leadsAshore(chunk: ChunkCoordinates): boolean {
        return this.landsEndBy(chunk) === 'beach' && !this.coast?.isPastHeadland?.(chunk);
    }

    /** Whether a room of the band lies near a headland that the beach beside it ends at. */
    private isByHeadland(room: ChunkCoordinates): boolean {
        const along = this.journey && placeOf(this.journey, room)?.along;
        const headlands = this.coast?.headlandsOf?.(room) ?? [];
        return along !== undefined && headlands.some((each) => Math.abs(each - along) < shoreConfig.byHeadland);
    }

    /** What the edge between the sea and a neighbour is; undefined where neither side of it is the sea's. */
    private shoreEdge(key: string): EdgeShape | undefined {
        const [a, b] = chunksOfEdge(key);
        const [seaA, seaB] = [this.isSea(a), this.isSea(b)];
        if (!seaA && !seaB) return undefined;
        if (seaA && seaB) return { kind: this.isOneShore(a, b) ? 'open' : 'wall' };

        const ashore = seaA ? b : a;
        const zone = this.zoneOf(ashore);
        const onBand = this.previewsSeafront || this.previewsCliff || this.onBand(ashore);
        if (!onBand || isSkyway(zone) || !this.isWayDown(ashore) || !this.crossing(a, b)) return { kind: 'wall' };
        if (isLand(zone)) return { kind: 'open' };
        // The room raises its own front there, all glass, with a door in it.
        const front = archetypes[this.chunk(ashore).archetype].seafront && this.seafrontSide(ashore);
        if (front && edgeKey(ashore, front) === key) return { kind: 'open' };

        const random = new SeededRandom(hash(this.seed, key, 'shore'));
        const odds = shoreConfig.edges[zones[zone].enclosure];
        // Neither the one way down to a cove nor the last by a headland is ever shut by chance.
        const isCove = this.coast && this.wayDownTo(this.coast.bayOf(ashore)) !== undefined;
        const isKept = isCove || this.isByHeadland(ashore);
        return this.shapeEdge(random.weighted(isKept ? { ...odds, wall: 0 } : odds), random);
    }

    /** The finish of a chunk of the sea: the shore of the place inland of it, or in a preview each in turn. */
    private shoreFinish(coordinates: ChunkCoordinates): number {
        // The gardens on the cliff are the convent's, whatever lies behind it.
        if (this.landsEndBy(coordinates) === 'hanging' && this.isSea(coordinates)) return finishOfShore('riviera');

        const inland = this.coast?.inlandOf(coordinates);
        if (inland) {
            const shore = shoreOf[this.zoneOf(inland)];
            // What stands at the top of the stairs is out in the sun, whatever it is elsewhere.
            return finishOfShore(shore === 'resort' && this.landsEndBy(coordinates) === 'carved' ? 'riviera' : shore);
        }

        const previewed = this.overrides.archetype && archetypes[this.overrides.archetype];
        const asked = previewed && (previewed.seafront ? shoreOf[previewed.zone] : previewed.shores?.[0]);
        if (asked) return finishOfShore(asked);
        if (!this.overrides.zone && isWound(this.previewedEnd)) return finishOfShore('riviera');
        return this.overrides.zone ? previewedShore(coordinates.x) : 0;
    }

    /**
     * A chunk of the sea by the rules: a room that lies as far out as it does, of its shore's own where there is one, and
     * never a lock under a cliff, nor where one would have nowhere to let out (`isLandlocked`).
     */
    private seaChunk(coordinates: ChunkCoordinates, elevation: number, isLandlocked = false): ChunkRecord {
        const finish = this.shoreFinish(coordinates);
        const style = shoreStyles[finish];
        const { x, z } = coordinates;
        const out = this.offshoreIn(coordinates);
        const end = this.landsEndBy(coordinates);
        const hasLamps = this.lampsIn(coordinates) !== undefined;
        const odds = Object.fromEntries(
            typedEntries(archetypeWeights('sea')).flatMap(([id, weight]) => {
                const { offshore, shores, landsEnd = end }: Archetype = archetypes[id];
                const within = offshore?.[this.seaProfile];
                if (!within || out < within[0] || out >= within[1] || landsEnd !== end) return [];
                // The rock that a path winds down stands in the water, and no other room draws its foot.
                if (isWound(end) && out < shoreConfig.foot && !archetypes[id].landsEnd) return [];
                if ((isLandlocked || !this.leadsAshore(coordinates)) && id === 'seaHatch') return [];
                if (hasLamps && !plainSea.includes(id)) return [];
                if (!shores) return [[id, weight ?? 0]];
                return shores.includes(style) ? [[id, (weight ?? 0) * shoreConfig.ownRooms]] : [];
            }),
        );
        const random = new SeededRandom(hash(this.seed, x, z, 'archetype'));
        const ruled = random.weighted(odds) as ArchetypeId;
        const archetype = this.lockRoomOf(coordinates) ? 'seaHatch' : this.holdsSpur(coordinates) ? 'seaSpur' : ruled;
        const mood = this.overrides.mood ?? roomMood(archetype, this.bayMoodBy(coordinates));
        const variant = end === 'hanging' ? variantOfArrival(this.arrivalBy(coordinates)) : 0;
        return { zone: 'sea', archetype, variant, elevation, finish, mood };
    }

    /** What lies between the walk and the convent's cliff by a chunk: in a preview, the room it shows, or each in turn. */
    private arrivalBy(chunk: ChunkCoordinates): Arrival | undefined {
        const { archetype, zone } = this.overrides;
        if (!archetype && !zone) return this.journey && !this.plan ? arrivalAt(this.seed, chunk) : undefined;

        const shown = arrivals.find((arrival) => arrivalRooms[arrival] === archetype);
        const { length } = arrivals;
        const turn = Math.floor(chunk.x / 4);
        return shown ?? (archetype === 'hangingGardens' ? arrivals[((turn % length) + length) % length] : undefined);
    }

    /** The way out to the convent's cliff that a room of the walk is part of, by the plan alone. No dead end is, which has things of its own. */
    private wayOutIn(chunk: ChunkCoordinates): Arrival | undefined {
        if (this.overrides.zone || this.zoneOf(chunk) !== cliffZone) return undefined;

        const place = this.journey && placeOf(this.journey, chunk);
        return place?.deadEnd !== undefined || place?.terminus ? undefined : this.arrivalBy(chunk);
    }

    /** Whether any of a spur of rock stands in a chunk of the sea. */
    private holdsSpur(chunk: ChunkCoordinates): boolean {
        const { spur } = this.spurAcross(chunk);
        if (!spur || !this.isBySpur(chunk)) return false;

        const outward = this.outToSea;
        const level = this.seaLevelBy(chunk);
        const [x, z] = middleOf(chunk);
        const middle = x * outward[0] + z * outward[1];
        return Array.from({ length: worldConfig.chunkSize * 2 }, (_, index) =>
            onSpur(spur, outward, middle + index - worldConfig.chunkSize),
        ).some((at) => {
            const { x: column, z: row } = chunkAt(at[0], at[1], worldConfig.chunkSize);
            return column === chunk.x && row === chunk.z && this.seaAt(at, level).out < spur.until;
        });
    }

    /** How far out from the waterline the middle of a chunk of the sea lies, in metres. */
    private offshoreIn(coordinates: ChunkCoordinates): number {
        const middle = middleOf(coordinates);
        const level = this.seaLevelBy(coordinates);
        const { x, z } = coordinates;
        const wild =
            (this.wildAt(x, z) + this.wildAt(x + 1, z) + this.wildAt(x, z + 1) + this.wildAt(x + 1, z + 1)) / 4;
        const end = this.landsEndBy(coordinates);
        const land = lerp(level + backshoreOf(end), landHeight(this.seed, middle), wild);
        return (this.coast?.offshoreAt(middle) ?? 0) - waterlineOf(land, level, end);
    }

    /** What a chunk's place is like, in the finish of its wing, or of its shore if it is the sea's. */
    private placeAt(chunk: ChunkCoordinates): ZoneDefinition {
        const zone = this.zoneOf(chunk);
        const planned = () => (zone === 'sea' ? this.shoreFinish(chunk) : this.ruledFinish(chunk, zone));
        return finishedZone(zones[zone], this.save.chunks[chunkKey(chunk)]?.finish ?? planned());
    }

    // ── rules ─────────────────────────────────────────────────────────────────

    /**
     * Saves a chunk as built, and everything its building reads, so it is built the same whenever it is
     * built again: its edges, and the records of every chunk within two of it, nearest first. A room meets
     * its neighbours by their levels and rooms, and whether a neighbour's shaft descends to it by the levels
     * of that neighbour's own neighbours; left to the rules, those would be worked out again later, once
     * more of the world round them is decided, and could come out otherwise.
     */
    private commit(coordinates: ChunkCoordinates): void {
        for (const [dx, dz] of decidedAround) {
            const chunk = { x: coordinates.x + dx, z: coordinates.z + dz };
            const key = chunkKey(chunk);
            if (this.save.chunks[key]) continue;

            if (this.isSea(chunk)) {
                this.settleSea(chunk);
                this.settleBayMood(chunk);
            }
            this.settleSlides(chunk);
            const ruled = this.drownedRoom(chunk, this.reachedBySea(chunk, this.proceduralChunk(chunk)));
            this.save.chunks[key] = ruled;
            if (ruled.archetype === 'seaHatch' && !this.overrides.archetype) {
                this.settleLock(chunk);
                if (!this.lockRoomOf(chunk)) this.save.chunks[key] = this.seaChunk(chunk, this.elevation(chunk), true);
            }
            this.dirty = true;
        }
        for (const side of sides) {
            const edge = edgeKey(coordinates, side);
            if (this.save.edges[edge]) continue;

            this.save.edges[edge] = this.proceduralEdge(edge);
            this.dirty = true;
        }
    }

    private update(coordinates: ChunkCoordinates, patch: Partial<ChunkRecord>): void {
        this.commit(coordinates);
        const key = chunkKey(coordinates);
        this.save.chunks[key] = { ...this.save.chunks[key], ...patch };
        this.forgetGround();
        this.dirty = true;
    }

    /**
     * Plans the journey for a new world and returns its exit. Reaches the band's far end from the bedroom
     * (`reachFarEnd`), then picks the exit among the rooms in reach: most often at the far end, otherwise
     * anywhere in the later part of the band, never where anything is already decided, and level with its
     * neighbours where it can be. Planning again, it reaches only through `span`, and keeps the exit it had,
     * `kept`, if that still opens onto the rooms reached, or lies beyond the span: the last stretch chosen
     * reaches to the far end, and finds it again. Last, the rooms reached that lead nowhere are given a second
     * way out (`openPockets`).
     */
    private planJourney(plan: JourneyPlan, span: Span = wholeBand, kept?: ChunkCoordinates): ChunkCoordinates {
        const onBand = (chunk: ChunkCoordinates) => {
            const place = placeOf(plan, chunk);
            return place && place.deadEnd === undefined ? place : undefined;
        };
        const reached = this.reachFarEnd(plan, onBand, span);
        const exit = this.chooseExit(plan, reached, onBand, span, kept);
        this.openPockets(plan, reached, onBand, span, exit);
        return exit;
    }

    /** The exit among the rooms `reached`, as {@link planJourney} says. */
    private chooseExit(
        plan: JourneyPlan,
        reached: Map<string, ChunkCoordinates>,
        onBand: (chunk: ChunkCoordinates) => { along: number } | undefined,
        span: Span,
        kept?: ChunkCoordinates,
    ): ChunkCoordinates {
        const { exitFrom } = this.save;
        if (kept && exitFrom && (reached.has(chunkKey(exitFrom)) || span.most < plan.length)) return kept;
        if (hallwaysFrom(plan.edition) && (!kept || exitFrom)) {
            const home = this.chooseHallwayHome(plan, reached, onBand);
            this.save.exitFrom = home?.beyond;
            if (home) return home.rooms[0];
        }
        const { tipDepth, farEndOdds, elsewhereFrom } = journeyConfig.exit;
        const opensOnto = (candidate: ChunkCoordinates) =>
            sides.some(
                (side) =>
                    reached.has(chunkKey(neighborOf(candidate, side))) &&
                    this.edge(edgeKey(candidate, side)).kind !== 'wall',
            );
        if (kept && (opensOnto(kept) || span.most < plan.length)) return kept;
        const random = new SeededRandom(hash(this.seed, 'exit'));
        const origin = bedroomConfig.chunk;
        const decided = (chunk: ChunkCoordinates) =>
            this.isCommitted(chunk) ||
            chunkKey(chunk) in fixedChunks ||
            sides.some((side) => edgeKey(chunk, side) in this.save.edges);
        const band = [...reached.values()].filter(
            (chunk) =>
                onBand(chunk) &&
                !decided(chunk) &&
                !this.causewayAt(chunk) &&
                (chunk.x !== origin.x || chunk.z !== origin.z),
        );
        const along = (chunk: ChunkCoordinates) => onBand(chunk)?.along ?? 0;
        const tip = Math.max(...band.map(along));
        const farEnd = band.filter((chunk) => along(chunk) >= tip - tipDepth);
        const elsewhere = band.filter(
            (chunk) => along(chunk) >= elsewhereFrom * plan.length && along(chunk) < tip - tipDepth,
        );
        const pool = random.chance(farEndOdds) || !elsewhere.length ? farEnd : elsewhere;
        const levelness = new Map(pool.map((chunk) => [chunkKey(chunk), this.levelNeighbors(chunk)]));
        const candidates = random
            .shuffle([...pool])
            .sort((a, b) => (levelness.get(chunkKey(b)) ?? 0) - (levelness.get(chunkKey(a)) ?? 0));
        // Once a room is the exit, it must still open onto a room in reach.
        for (const candidate of candidates) {
            this.save.exit = candidate;
            this.memo = blankMemo();
            if (opensOnto(candidate)) return candidate;
        }
        delete this.save.exit;
        return candidates[0] ?? neighborOf(origin, bedroomConfig.door.side);
    }

    /**
     * The hallway to the exit, straight out of the band from one of the rooms `reached`: most often at the far
     * end, otherwise anywhere in the later part of the band. It crosses nothing of the world, nor the sea, nor
     * anything decided, and leaves the open sky over the clouds alone where it can. Where no room has space beside
     * it out there, it runs through the open air between the lanes. Undefined where there is none of that either.
     */
    private chooseHallwayHome(
        plan: JourneyPlan,
        reached: Map<string, ChunkCoordinates>,
        onBand: (chunk: ChunkCoordinates) => { along: number } | undefined,
    ): Hallway | undefined {
        const { tipDepth, farEndOdds, elsewhereFrom } = journeyConfig.exit;
        const random = new SeededRandom(hash(this.seed, 'exit'));
        const along = (chunk: ChunkCoordinates) => onBand(chunk)?.along ?? 0;
        const free = (chunk: ChunkCoordinates) =>
            !placeOf(plan, chunk) && !this.isSea(chunk) && !this.isCommitted(chunk);
        const isAir = (chunk: ChunkCoordinates) =>
            this.laned &&
            !!onBand(chunk) &&
            !reached.has(chunkKey(chunk)) &&
            !this.isCommitted(chunk) &&
            !this.hallwayAt(chunk) &&
            isSkyway(this.zoneOf(chunk)) &&
            !this.laneSidesOf(chunk).length;
        const everyWay = [...reached.values()]
            .filter((chunk) => onBand(chunk) && !this.isCommitted(chunk) && !this.hallwayAt(chunk))
            .flatMap((chunk) =>
                sides
                    .filter((side) => !(edgeKey(chunk, side) in this.save.edges))
                    .map((side) => hallwayHome(chunk, side)),
            )
            .filter(({ beyond }) => along(beyond) >= elsewhereFrom * plan.length);
        // Where the home stands by a street there has to be room for it there, and failing that it may stand by a park.
        const roomy = joinsStreets(plan.edition) ? everyWay.filter(({ rooms }) => rooms.every(free)) : [];
        const straight = ontoStreets(this.seed, roomy.length ? roomy : everyWay);
        const outside = straight.filter(({ rooms }) => rooms.every(free));
        const hallways = outside.length
            ? outside
            : straight.filter(({ rooms }) => rooms.every((room) => free(room) || isAir(room)));
        // The streets of home are come to only at the end, and the way in is off the furthest of them that has one.
        const comesHome = hasHomeStreets(this.seed);
        const tip = Math.max(...(comesHome ? hallways.map(({ beyond }) => beyond) : [...reached.values()]).map(along));
        const isTip = ({ beyond }: Hallway) => along(beyond) >= tip - tipDepth;
        const farEnd = hallways.filter(isTip);
        const elsewhere = hallways.filter((hallway) => !isTip(hallway));
        const pool =
            (random.chance(comesHome ? 1 : farEndOdds) && farEnd.length) || !elsewhere.length ? farEnd : elsewhere;
        const grounded = pool.filter(({ beyond }) => !isSkyway(this.zoneOf(beyond)));
        const fit = grounded.length ? grounded : pool;
        if (!fit.length) return undefined;
        if (!climbsHome(this.seed)) return random.pick(fit);

        // It is off one of the highest of the streets.
        const heights = fit.map((hallway) => hillBetween(this.seed, hallway.beyond, thresholdOf(hallway)));
        const least = Math.max(...heights) - homeHillConfig.nearTop;
        return random.pick(fit.filter((_, index) => heights[index] >= least));
    }

    /**
     * Finds every room of the band within reach of `span.from` by the rules, among the places the span holds,
     * and returns them. Where they leave its furthest out of reach, opens, one at a time, the
     * wall nearest it that two rooms on the band could cross, never one already built. Where none can be
     * crossed, it moves the built floors ahead to meet the way in (`raiseAhead`), and failing that levels
     * the next room (`bridgeCliff`). All it changes is saved.
     */
    private reachFarEnd(
        plan: JourneyPlan,
        onBand: (chunk: ChunkCoordinates) => { along: number } | undefined,
        { from: start, least, most }: Span,
    ): Map<string, ChunkCoordinates> {
        const reached = new Map<string, ChunkCoordinates>();
        const walls = new Map<string, boolean>();
        const isWall = (key: string) => {
            const known = walls.get(key) ?? this.edge(key).kind === 'wall';
            walls.set(key, known);
            return known;
        };
        const flood = (from: ChunkCoordinates) => {
            const queue = [from];
            reached.set(chunkKey(from), from);
            for (let chunk = queue.pop(); chunk; chunk = queue.pop()) {
                for (const side of sides) {
                    const neighbor = neighborOf(chunk, side);
                    const key = chunkKey(neighbor);
                    const place = placeOf(plan, neighbor);
                    if (reached.has(key) || !place || place.along < least || place.along > most) continue;
                    if (isWall(edgeKey(chunk, side))) continue;
                    reached.set(key, neighbor);
                    queue.push(neighbor);
                }
            }
        };
        flood(start);

        const furthest = Math.min(
            most,
            Math.max(
                ...[...plan.places.values()].filter((place) => place.deadEnd === undefined).map(({ along }) => along),
            ),
        );
        const reachedFurthest = () => Math.max(0, ...[...reached.values()].map((chunk) => onBand(chunk)?.along ?? 0));
        const raised = new Set<string>();
        for (let guard = 0; guard < 400 && reachedFurthest() < furthest - journeyConfig.exit.tipDepth; guard++) {
            let best: { key: string; to: ChunkCoordinates; along: number } | undefined;
            for (const chunk of reached.values()) {
                for (const side of sides) {
                    const to = neighborOf(chunk, side);
                    const place = onBand(to);
                    if (!place || reached.has(chunkKey(to)) || (best && place.along <= best.along)) continue;
                    const key = edgeKey(chunk, side);
                    if (this.bedroomEdge(key)) continue;
                    if (this.sealed(key) || key in this.save.edges || !this.crossing(chunk, to)) continue;
                    best = { key, to, along: place.along };
                }
            }
            const raisedFrom = best ? undefined : this.raiseAhead(reached, onBand, raised);
            if (raisedFrom !== undefined) {
                for (const key of walls.keys())
                    if (chunksOfEdge(key).some((chunk) => this.furthestAround(chunk) >= raisedFrom)) walls.delete(key);
                reached.clear();
                flood(start);
                continue;
            }
            if (!best) best = this.bridgeCliff(reached, onBand);
            if (!best) break;
            this.save.edges[best.key] = this.openedEdge(best.key);
            walls.delete(best.key);
            flood(best.to);
        }
        return reached;
    }

    /**
     * Sees that no room of the band is a dead end by accident. A pocket is a few rooms behind a single way in
     * (`pocketsOf`). Each gets a second way out, on the level, as far along the band as one can be opened, so
     * whoever walks in walks on; and one that can have none is walled off, so nobody walks in at all. The only
     * dead ends left are those the journey means (`BlindWays`). The bedroom, the exit, the ways over the clouds
     * and whatever is built stay as they are. Rooms the sky comes down to are never walled off from it, and may be left
     * by a climb where no way out lies level, or the slide would end nowhere.
     */
    private openPockets(
        plan: JourneyPlan,
        reached: Map<string, ChunkCoordinates>,
        onBand: (chunk: ChunkCoordinates) => { along: number } | undefined,
        { least, most }: Span,
        exit: ChunkCoordinates,
    ): void {
        const rooms = new Map([...reached].filter(([, chunk]) => onBand(chunk)));
        const along = (key: string) => onBand(rooms.get(key) as ChunkCoordinates)?.along ?? 0;
        const doorsFrom = new Set(plan.deadEnds.map(({ from }) => chunkKey(from)));
        const ends = new Set([exit, this.save.exitFrom ?? exit, bedroomConfig.chunk].map(chunkKey));
        const isFixed = (key: string) =>
            ends.has(key) ||
            isSkyway(this.zoneOf(rooms.get(key) as ChunkCoordinates)) ||
            along(key) < least + 1 ||
            (most < plan.length && along(key) > most - 1);
        const ways = new Map<string, boolean>();
        const isOpen = (key: string) => {
            const known = ways.get(key) ?? this.edge(key).kind !== 'wall';
            ways.set(key, known);
            return known;
        };
        const settle = (key: string, shape: EdgeShape) => {
            this.save.edges[key] = shape;
            ways.set(key, shape.kind !== 'wall');
        };
        const { passes, mostWalled } = journeyConfig.pockets;
        const given = new Set<string>();
        for (let pass = 0; pass < passes; pass++) {
            const pockets = pocketsOf(rooms, isOpen).filter(
                ({ inside, way }) => !given.has(way) && ![...inside].some(isFixed),
            );
            if (!pockets.length) return;

            for (const { inside, way } of pockets) {
                given.add(way);
                const isUnderFoot =
                    this.comesToGround && chunksOfEdge(way).some((chunk) => this.footAt(chunk)?.leadsOff);
                const climbs = (edge: string) => (this.crossing(...chunksOfEdge(edge))?.raised ? 1 : 0);
                const out = [...inside]
                    .flatMap((key) => sides.map((side) => ({ key, side })))
                    .map(({ key, side }) => {
                        const chunk = rooms.get(key) as ChunkCoordinates;
                        const to = chunkKey(neighborOf(chunk, side));
                        return { chunk, edge: edgeKey(chunk, side), to };
                    })
                    .filter(({ to }) => rooms.has(to) && !inside.has(to) && !isFixed(to))
                    .filter(({ chunk, edge, to }) => {
                        if (isOpen(edge) || edge in this.save.edges || this.sealed(edge)) return false;

                        const beyond = rooms.get(to) as ChunkCoordinates;
                        const crossing = this.crossing(chunk, beyond);
                        if (!crossing || crossing.sunk || (crossing.raised && !isUnderFoot)) return false;

                        return this.mayOpen(chunk, beyond);
                    })
                    .sort((a, b) => climbs(a.edge) - climbs(b.edge) || along(b.to) - along(a.to))[0];
                if (out) {
                    settle(out.edge, this.openedEdge(out.edge));
                    continue;
                }
                if (this.isStreetEnd(way) || this.isWayOutOfStreets(way)) continue;

                const built = [...inside].some((key) => this.isBuilt(rooms.get(key) as ChunkCoordinates));
                const holdsDoor = [...inside].some((key) => doorsFrom.has(key));
                if (inside.size > mostWalled || built || holdsDoor || isUnderFoot) continue;
                if (chunksOfEdge(way).some((chunk) => ends.has(chunkKey(chunk)) || this.isBuilt(chunk))) continue;

                settle(way, { kind: 'wall' });
                for (const key of inside) rooms.delete(key);
            }
        }
    }

    /** Whether a street that never just ends, or the railway, leaves the estate over an edge, if only for one room. */
    private isWayOutOfStreets(key: string): boolean {
        const estate = joinsStreets(this.journeyEdition) ? this.estateEdge(key) : undefined;
        return estate === 'road' || estate === 'rails';
    }

    /** Whether the rules let the places of two neighbouring chunks open onto each other at all. */
    private mayOpen(a: ChunkCoordinates, b: ChunkCoordinates): boolean {
        const odds = this.edgeOdds(this.zoneOf(a), this.zoneOf(b), [a, b]);
        return typedEntries(odds).some(([kind, weight]) => kind !== 'wall' && (weight ?? 0) > 0);
    }

    /** Whether a chunk has been built, so all its edges are decided. */
    private isBuilt(coordinates: ChunkCoordinates): boolean {
        return this.isCommitted(coordinates) && sides.every((side) => edgeKey(coordinates, side) in this.save.edges);
    }

    /**
     * The built room of the band furthest along beside the rooms reached and out of their reach, never one
     * already decided, with the reached room beside it and the edge between them; `allows` narrows the choice.
     */
    private furthestOutOfReach(
        reached: Map<string, ChunkCoordinates>,
        onBand: (chunk: ChunkCoordinates) => { along: number } | undefined,
        allows: (from: ChunkCoordinates, to: ChunkCoordinates, along: number) => boolean = () => true,
    ): { key: string; from: ChunkCoordinates; to: ChunkCoordinates; along: number } | undefined {
        let best: { key: string; from: ChunkCoordinates; to: ChunkCoordinates; along: number } | undefined;
        for (const chunk of reached.values()) {
            for (const side of sides) {
                const to = neighborOf(chunk, side);
                const place = onBand(to);
                if (!place || reached.has(chunkKey(to)) || (best && place.along <= best.along)) continue;
                const key = edgeKey(chunk, side);
                if (this.bedroomEdge(key)) continue;
                if (this.sealed(key) || this.isCommitted(to) || isLand(this.zoneOf(to))) continue;
                if (this.isOpenAir(chunk, to)) continue;
                if (!allows(chunk, to, place.along)) continue;

                best = { key, from: chunk, to, along: place.along };
            }
        }
        return best;
    }

    /** The level a room must take to meet a neighbour through the edge between them: its floor, or the storey nearest the ground there. */
    private levelMeeting(from: ChunkCoordinates, to: ChunkCoordinates): number {
        if (!isLand(this.zoneOf(from))) return this.elevation(from);

        const { storey } = elevationConfig;
        const [start, end] = edgeSegment(from, to);
        return Math.round(landHeight(this.seed, midpoint(start, end)) / storey) * storey;
    }

    /**
     * Where no wall on the way on can be opened, the floors meeting at none of them, moves every built floor
     * of the band from the furthest room out of reach on by as much as it lies off the reached room before
     * it, and saves the move: the place ahead starts at the height of the way in, its own rises and falls
     * kept, and open ground stays where it is. Each room is the start of one such move at most. Returns how
     * far along the band the move starts, if it moved anything.
     */
    private raiseAhead(
        reached: Map<string, ChunkCoordinates>,
        onBand: (chunk: ChunkCoordinates) => { along: number } | undefined,
        raised: Set<string>,
    ): number | undefined {
        const cliff = this.furthestOutOfReach(
            reached,
            onBand,
            (from, to, along) =>
                !raised.has(chunkKey(to)) &&
                (onBand(from)?.along ?? along) < along &&
                !(this.keepsLevels && isOpenFloor(this.zoneOf(to))),
        );
        if (!cliff) return undefined;

        raised.add(chunkKey(cliff.to));
        const by = this.levelMeeting(cliff.from, cliff.to) - this.elevation(cliff.to);
        if (Math.abs(by) < 0.05) return undefined;

        if (this.isLaneStep(cliff.from, cliff.to)) {
            const eased = by - Math.sign(by) * elevationConfig.maximumRise;
            const step = laneStepAt(cliff.along);
            this.save.rises = [...(this.save.rises ?? []), { along: step, by: eased, step: true }];
            this.forgetGround();
            this.forgetFrom(step);
            return step;
        }
        const aloft = this.laned && isSkyway(this.zoneOf(cliff.to)) ? this.skyFrom(cliff.to) : undefined;
        this.save.rises = [
            ...(this.save.rises ?? []),
            { along: cliff.along, by, ...(aloft === undefined ? {} : { aloft }) },
        ];
        this.forgetGround();
        const from = Math.min(cliff.along, aloft ?? cliff.along);
        this.forgetFrom(from);
        return from;
    }

    /** Whether the lanes over the clouds step up or down between two rooms by more than a room climbs. */
    private isLaneStep(from: ChunkCoordinates, to: ChunkCoordinates): boolean {
        const { journey: plan } = this;
        if (!plan || !this.laned) return false;
        if ([from, to].some((chunk) => !isSkyway(this.zoneOf(chunk)) || this.isFoot(chunk))) return false;

        const [before, after] = [from, to].map((chunk) => laneStepAt(placeOf(plan, chunk)?.along ?? 0));
        return before < after && Math.abs(this.elevation(from) - this.elevation(to)) > elevationConfig.maximumRise;
    }

    /**
     * Forgets what is remembered of the rooms a move of every floor from `along` on may change, and no others: a world
     * with a cliff on its way moves its floors hundreds of times, and planning it whole each time takes minutes.
     */
    private forgetFrom(along: number): void {
        if (!this.memo) return;

        for (const known of [this.memo.chunks, this.memo.elevations])
            for (const key of known.keys()) {
                const [x, z] = key.split(',').map(Number);
                if (this.furthestAround({ x, z }) >= along) known.delete(key);
            }
    }

    /** How far along the band the furthest place within `planReach` chunks of one lies. */
    private furthestAround({ x, z }: ChunkCoordinates): number {
        const key = chunkKey({ x, z });
        const known = this.furthestBy.get(key);
        if (known !== undefined) return known;

        let furthest = Number.NEGATIVE_INFINITY;
        const plan = this.journey;
        for (let dx = -planReach; plan && dx <= planReach; dx++)
            for (let dz = -planReach; dz <= planReach; dz++)
                furthest = Math.max(furthest, placeOf(plan, { x: x + dx, z: z + dz })?.along ?? furthest);
        this.furthestBy.set(key, furthest);
        return furthest;
    }

    /**
     * Where nothing ahead can be moved to meet the way in, the built room in reach of the band's furthest
     * reached rooms is set at a level that meets them, and saved so: the same floor as its neighbour, or the
     * storey nearest the ground beside it. Returns the edge to open to it.
     */
    private bridgeCliff(
        reached: Map<string, ChunkCoordinates>,
        onBand: (chunk: ChunkCoordinates) => { along: number } | undefined,
    ): { key: string; to: ChunkCoordinates; along: number } | undefined {
        const best = this.furthestOutOfReach(reached, onBand);
        if (!best) return undefined;

        const { to } = best;
        const level = this.levelMeeting(best.from, to);
        const zone = this.zoneOf(to);
        const random = new SeededRandom(hash(this.seed, to.x, to.z, 'archetype'));
        const wing = wingMood(this.seed, to, zone, false);
        const archetype = random.weighted(moodedOdds(this.archetypeOdds(to, zone, level, { mood: wing }), wing));
        this.save.chunks[chunkKey(to)] = {
            zone,
            archetype,
            variant: 0,
            elevation: level,
            mood: roomMood(archetype, wing),
        };
        this.memo = blankMemo();
        return best;
    }

    /** An opening for an edge the rules would wall: any kind they allow but a wall, or else a door. */
    private openedEdge(key: string): EdgeShape {
        const [a, b] = chunksOfEdge(key);
        const odds: EdgeOdds = { ...this.edgeOdds(this.zoneOf(a), this.zoneOf(b), [a, b]), wall: 0 };
        const random = new SeededRandom(hash(this.seed, key, 'opened'));
        if (this.estateEdge(key) === 'road') return this.roadOut(key, random);
        if (this.isByEndlessRoom(a, b)) return this.shapeEdge('wide', random, endlessGateWidth);

        const opens = typedEntries(odds).some(([, weight]) => (weight ?? 0) > 0);
        return this.shapeEdge(opens ? random.weighted(odds) : 'door', random);
    }

    /** How many of a chunk's neighbours stand at its own level, or are ground that meets it, or lie beyond a wall the journey keeps. */
    private levelNeighbors(coordinates: ChunkCoordinates): number {
        const zone = this.zoneOf(coordinates);
        const elevation = this.proceduralElevation(coordinates, zone);
        return sides.filter((side) => {
            const neighbor = neighborOf(coordinates, side);
            if (this.sealed(edgeKey(coordinates, side))) return true;
            if (isLand(zone) && isLand(this.zoneOf(neighbor))) return true;
            if (isLand(this.zoneOf(neighbor)) || isLand(zone)) {
                const [from, to] = edgeSegment(coordinates, neighbor);
                const ground = landHeight(this.seed, midpoint(from, to));
                const floor = isLand(zone) ? this.elevation(neighbor) : elevation;
                return Math.abs(ground - floor) <= elevationConfig.groundReach;
            }
            return Math.abs(this.elevation(neighbor) - elevation) < 0.05;
        }).length;
    }

    private proceduralChunk(coordinates: ChunkCoordinates): ChunkRecord {
        const known = this.memo?.chunks.get(chunkKey(coordinates));
        if (known) return known;
        const record = this.heldChunk(coordinates);
        this.memo?.chunks.set(chunkKey(coordinates), record);
        return record;
    }

    /** A chunk by the rules, how firmly its mood has hold of it, that nature ripens there and that its hall has its place's shape. A world made by hand is as it was made. */
    private heldChunk(coordinates: ChunkCoordinates): ChunkRecord {
        const ruled = this.ruledChunk(coordinates);
        if (this.plan || ruled.zone in homeZones) return ruled;

        const record: ChunkRecord = { ...ruled, ripens: true, shaped: true };
        const hold = this.overrides.hold ?? moodHold(record, wingStrangeness({ worldSeed: this.seed, coordinates }));
        return hold && record.mood ? { ...record, hold } : record;
    }

    /**
     * A chunk by the rules. The last room of a dead end leans to its zone's rarest rooms, and is marked as
     * one, so it is built stranger than any other. The wing's mood leans to the rooms that suit it, and the
     * room chosen may bring a mood of its own.
     */
    private ruledChunk(coordinates: ChunkCoordinates): ChunkRecord {
        const { overrides } = this;
        if (overrides.archetype) {
            const zone = this.zoneOf(coordinates);
            const elevation = this.proceduralElevation(coordinates, zone);
            if (zone === 'sea' && (this.previewsSeafront || this.previewsCliff))
                return this.seaChunk(coordinates, elevation);
            const mood = overrides.mood ?? moodConfig.rooms[overrides.archetype];
            const finish =
                zone === 'sea'
                    ? this.shoreFinish(coordinates)
                    : this.finishFor(coordinates, zone, overrides.archetype, this.wingFinish(coordinates, zone));
            return this.turnedRoom(coordinates, false, {
                zone,
                archetype: overrides.archetype,
                variant: overrides.archetype === 'lionHall' ? this.previewedHall(coordinates) : 0,
                elevation,
                ...(finish ? { finish } : {}),
                ...(mood ? { mood } : {}),
            });
        }
        const fixed = overrides.zone ? undefined : fixedChunks[chunkKey(coordinates)];
        if (fixed)
            return {
                ...fixed,
                ...(this.isHomeOnStreet ? { variant: streetHome.variant, finish: streetHome.daylight } : {}),
                elevation: fixed.elevation ?? this.proceduralElevation(coordinates, fixed.zone),
            };

        const planned = overrides.zone ? undefined : this.plan?.chunks[chunkKey(coordinates)];
        const homeRoom = planned ? undefined : (this.homeRoom(coordinates) ?? this.lockRoom(coordinates));
        if (homeRoom) return homeRoom;

        const zone = overrides.zone ?? planned?.zone ?? this.ruledZone(coordinates);
        const elevation = this.proceduralElevation(coordinates, zone);
        if (zone === 'sea') return this.seaChunk(coordinates, elevation);
        const once = this.onceOnlyAt(coordinates, zone);
        if (once)
            return { zone, archetype: once, variant: 0, elevation, mood: overrides.mood ?? roomMood(once, 'solitary') };
        const wayUp = this.save.lifts?.[chunkKey(coordinates)];
        if (wayUp && hasLiftHeads(zone))
            return {
                zone,
                archetype: (wayUp.by === 'stair' ? stairHeads : liftHeads)[zone],
                variant: 0,
                elevation,
                mood: overrides.mood ?? 'curious',
            };

        const finish = planned?.finish ?? this.ruledFinish(coordinates, zone);
        if (this.isExit(coordinates))
            return { zone, archetype: 'exitDoor', variant: 0, elevation, ...(planned && finish ? { finish } : {}) };

        const street = overrides.zone || planned ? undefined : this.homeStreet(coordinates, zone, elevation);
        if (street) return street;

        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, 'archetype'));
        const plan = this.journey;
        const deadEnd = planned?.deadEnd ?? (!!plan && placeOf(plan, coordinates)?.terminus === true);
        const ruledWing = overrides.mood ?? wingMood(this.seed, coordinates, zone, deadEnd);
        const ruledOdds = this.archetypeOdds(coordinates, zone, elevation, { mood: ruledWing, deadEnd });
        const ownOdds = underVillaRoof(this.seed, coordinates, zone, ruledOdds);
        const odds = this.save.sunken ? sunkenOdds(zone, ownOdds) : ownOdds;
        const rarest = deadEnd ? rarestFirst(roomForOddities(odds)) : odds;
        const wondrous = deadEnd && !!plan && endsInWonder(plan.edition);
        const roomOdds = wondrous ? wondrousOdds(zone, rarest) : rarest;
        const ruled = planned?.archetype ?? random.weighted(moodedOdds(roomOdds, ruledWing));
        // Nothing the dream has come to gets into the streets of home on the way out, nor into what is built on them.
        const isHomely =
            homeStreetsAt(this.seed, coordinates) === 'leaving' &&
            (!!villaBuildingAt(this.seed, coordinates) || !!railTunnelAt(this.seed, coordinates));
        const dreamt = !(overrides.zone || overrides.mood || planned || isHomely);
        const front = dreamt && !deadEnd ? this.seafrontRoom(coordinates, zone, ruled) : undefined;
        const wing = dreamt ? this.dreamtWing(coordinates, zone, deadEnd) : ruledWing;
        const suitedOdds = dreamt && !deadEnd ? this.bordersOdds(coordinates, zone, roomOdds) : roomOdds;
        const met = suitedOdds === roomOdds ? ruled : this.metRoom(coordinates, zone, suitedOdds, ruled, ruledWing);
        const arrival = planned ? undefined : this.wayOutIn(coordinates);
        const archetype =
            front ||
            (arrival && arrivalRooms[arrival]) ||
            (dreamt && this.firstRoom(coordinates, zone, elevation)) ||
            (dreamt
                ? this.variedRoom(
                      coordinates,
                      zone,
                      suitedOdds,
                      this.dreamtRoom(coordinates, zone, suitedOdds, met, wing),
                      wing,
                  )
                : ruled);
        const ownFinish = planned ? finish : this.finishFor(coordinates, zone, archetype, finish);
        const record: ChunkRecord = {
            zone,
            archetype,
            variant: planned?.variant ?? this.partOf(coordinates, archetype),
            elevation,
            ...(deadEnd ? { deadEnd: true as const } : {}),
            ...(ownFinish ? { finish: ownFinish } : {}),
            mood:
                overrides.mood ??
                planned?.mood ??
                (archetype === 'airportPlane' ? this.planeMoodAt(coordinates) : undefined) ??
                roomMood(archetype, wing),
            ...(dreamt && !this.plan ? { mingles: true as const } : {}),
            ...this.dreamtTurns(coordinates, dreamt),
        };
        // Nothing is made of one room of a plane or a train that is not made of all of it.
        if (front || record.variant) return record;

        const feared = arrival ? record : this.fearReturned(coordinates, dreamt, record, roomOdds);
        const room = this.turnedRoom(coordinates, dreamt, feared);
        return dreamt ? this.floodedRoom(coordinates, room) : room;
    }

    /**
     * A room of the streets of home: the same on the way back as on the way out, whatever the dream has come to by then.
     * Undefined for any other.
     */
    private homeStreet(coordinates: ChunkCoordinates, zone: ZoneId, elevation: number): ChunkRecord | undefined {
        const streets = homeStreetsAt(this.seed, coordinates);
        if (!streets || zone !== hillEstateConfig.zone || this.isInDeadEnd(coordinates)) return undefined;

        const twin = streetTwin(this.seed, coordinates);
        const random = new SeededRandom(hash(this.seed, twin.x, twin.z, 'archetype'));
        const mood = this.overrides.mood ?? wingMood(this.seed, coordinates, zone, false);
        const isReturning = streets === 'returning';
        return {
            zone,
            archetype: random.weighted(this.archetypeOdds(coordinates, zone, elevation, { mood })),
            variant: 0,
            elevation,
            mood,
            ...(isReturning ? { mingles: true as const } : {}),
            ...this.dreamtTurns(coordinates, isReturning),
        };
    }

    /** `record`, under dark water where that has come up (`design/floods.ts`) and no stair in it climbs to a neighbour. */
    private floodedRoom(coordinates: ChunkCoordinates, record: ChunkRecord): ChunkRecord {
        const flood = record.deadEnd ? undefined : floodAt(this.seed, coordinates, record);
        if (flood === undefined || this.liesBelowNeighbor(coordinates, record.elevation ?? 0)) return record;
        return { ...record, flood };
    }

    /** The `variant` of a room of the hall of the lion in a preview, which is one such hall after another. */
    private previewedHall(room: ChunkCoordinates): number {
        const [first] = blockOnGrid(room, greatHallRooms).rooms;
        return hallVariantOf({ looks: 'n', cell: [room.x - first.x, room.z - first.z] });
    }

    /** Whether a chunk is of the home as the rules lay it: a room of its hallways, or the house at night. */
    private isHome(coordinates: ChunkCoordinates): boolean {
        return !!this.hallwayAt(coordinates) || this.isHouseAtNight(coordinates);
    }

    /** The house at night, or a room of the hallways the rules lay, the exit's own among them. Undefined for any other. */
    private homeRoom(coordinates: ChunkCoordinates): ChunkRecord | undefined {
        if (!this.isHome(coordinates)) return undefined;

        const zone = 'bedroom';
        const finish = this.ruledFinish(coordinates, zone);
        const hallwayRoom = this.isExit(coordinates) ? 'exitDoor' : 'homeHallway';
        return {
            zone,
            archetype: this.isHouseAtNight(coordinates) ? 'house' : hallwayRoom,
            variant: this.isHomeOnStreet ? streetHome.variant : 0,
            elevation: this.proceduralElevation(coordinates, zone),
            ...(finish ? { finish } : {}),
            mood: this.overrides.mood ?? 'serene',
        };
    }

    /**
     * The room a lock on the bed of the sea lets out into, or a lift goes down to, on the floor of the room of the walk beside it,
     * a lift's done out as that is. Undefined for any other.
     */
    private lockRoom(coordinates: ChunkCoordinates): ChunkRecord | undefined {
        const lock = this.lockRoomAt(coordinates);
        if (!lock) return undefined;

        const zone = this.lockZoneOf(lock);
        const elevation = this.proceduralElevation(coordinates, zone);
        if (zone === 'metro') {
            const finish = this.wingFinish(neighborOf(lock.room, lock.opens), zone);
            const lobby = this.lobbyOf(lock);
            const [archetype, mood] = lobby
                ? ([lobby, 'curious'] as const)
                : (['metroFloodRoom', 'melancholy'] as const);
            return {
                zone,
                archetype,
                variant: 0,
                elevation,
                ...(finish ? { finish } : {}),
                mood: this.overrides.mood ?? mood,
            };
        }
        return { zone, archetype: 'lockRoom', variant: 0, elevation, mood: this.overrides.mood ?? 'melancholy' };
    }

    /** The finish the rules give a chunk: its wing's, but the hallway home is always worn, and the house and the way out never. */
    private ruledFinish(coordinates: ChunkCoordinates, zone: ZoneId): number {
        if (this.isHome(coordinates)) {
            if (this.hallwayAt(coordinates)?.hallway.leads === 'home') return 1;
            return this.isHomeOnStreet ? streetHome.daylight : 0;
        }
        return this.wingFinish(coordinates, zone);
    }

    /** The finish of the wing a chunk lies in, or, in a preview of a hotel's stars, one of theirs. */
    private wingFinish(coordinates: ChunkCoordinates, zone: ZoneId): number {
        const { stars } = this.overrides;
        return stars && zone === 'hotel'
            ? hotelFinishOf(this.seed, coordinates, stars)
            : finishOf(this.seed, coordinates, zone);
    }

    /** The finish of a room in a wing done out in `finish`: the wing's, but for a room of the church in a wing it has no place in. */
    private finishFor(coordinates: ChunkCoordinates, zone: ZoneId, room: ArchetypeId, finish: number): number {
        return zone === 'cathedral' ? churchFinishFor(this.seed, coordinates, room, finish) : finish;
    }

    /**
     * The room the hallway out of the home ends in: one of the large ones of its place (`firstRooms`), where
     * those are named and a custom dream asks for no other. Undefined for any other room.
     */
    private firstRoom(coordinates: ChunkCoordinates, zone: ZoneId, elevation: number): ArchetypeId | undefined {
        if (!this.isLanding(coordinates) || askedArchetype(this.seed, coordinates, zone)) return undefined;

        const climbs = this.liesBelowNeighbor(coordinates, elevation);
        const rooms = (firstRooms[zone] ?? []).filter((id) => !climbs || climbsIn(id, zone));
        return rooms.length ? new SeededRandom(hash(this.seed, 'first room')).pick(rooms) : undefined;
    }

    /**
     * `record`, its statues turned where they come to be (`turningAt`), as only a `dreamt` room's do, or as a
     * preview asks.
     */
    private turnedRoom(coordinates: ChunkCoordinates, dreamt: boolean, record: ChunkRecord): ChunkRecord {
        const { turned: asked } = this.overrides;
        if (asked) return canTurn(record.archetype) ? { ...record, turned: asked } : record;
        if (!dreamt) return record;

        const dreamer = this.save.dreamer ?? freshDreamer();
        const turned = turningAt(this.seed, coordinates, record.archetype, dreamer);
        return turned ? { ...record, turned } : record;
    }

    /**
     * `record`, or, where a fear the dreamer avoided returns into this room of the way (`fearAt`), the room
     * that fear lies in: built as a dead end's last room would be in its zone, darker, as the very room behind
     * the knocking door walked past where it can stand here, else a room with space for oddities. Only a
     * `dreamt` room of the way ahead.
     */
    private fearReturned(
        coordinates: ChunkCoordinates,
        dreamt: boolean,
        record: ChunkRecord,
        odds: RoomOdds,
    ): ChunkRecord {
        const plan = this.journey;
        const place = plan && placeOf(plan, coordinates);
        if (!dreamt || !place || place.deadEnd !== undefined) return record;

        const fear = fearAt(this.seed, coordinates, place.along, this.save.dreamer ?? freshDreamer());
        if (!fear) return record;

        const avoided = plan.deadEnds.find(({ entrance }) => entrance === fear);
        const behind = avoided && this.chunk(avoided.terminus);
        const alike = alikeOdds(record.zone, odds, record.archetype);
        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, 'fear'));
        const archetype =
            behind?.zone === record.zone && alike[behind.archetype]
                ? behind.archetype
                : archetypes[record.archetype].holdsOddities === false
                  ? random.weighted(rarestFirst(roomForOddities(alike)))
                  : record.archetype;
        const mood = roomMood(archetype, wingMood(this.seed, coordinates, record.zone, true));
        return { ...record, archetype, mood, fear };
    }

    /**
     * The mood of a new chunk's wing, turned by how the dream has been walked (`dreamtWingMood`). A wing
     * keeps one mood: where a room of the same wing and zone is already built beside it, its mood, unless
     * that room brought a mood of its own or is a fear returned.
     */
    private dreamtWing(coordinates: ChunkCoordinates, zone: ZoneId, deadEnd: boolean): Mood {
        for (const side of sides) {
            const neighbor = neighborOf(coordinates, side);
            const built = this.save.chunks[chunkKey(neighbor)];
            if (
                built?.mood &&
                !built.fear &&
                built.zone === zone &&
                built.deadEnd === (deadEnd || undefined) &&
                !moodConfig.rooms[built.archetype] &&
                sameWing(this.seed, coordinates, neighbor)
            )
                return built.mood;
        }
        return dreamtWingMood(this.seed, coordinates, zone, deadEnd, leaningOf(this.save.dreamer ?? freshDreamer()));
    }

    /**
     * How the dream so far turns the strangeness of a new chunk, how it colours it and what it brings back
     * into it, as its record keeps them: nothing where it does not, or where the chunk is not `dreamt` but pinned by a plan or a preview.
     */
    private dreamtTurns(
        coordinates: ChunkCoordinates,
        dreamt: boolean,
    ): Pick<ChunkRecord, 'stranger' | 'held' | 'tint' | 'returns'> {
        if (!dreamt) return {};

        const dreamer = this.save.dreamer ?? freshDreamer();
        const { odds, held } = strangeningOf(dreamer);
        const tint = tintOf(leaningOf(dreamer));
        const returns = returnsAt(this.seed, coordinates, dreamer);
        return {
            ...(odds === 1 ? {} : { stranger: odds }),
            ...(held ? { held } : {}),
            ...(tint ? { tint } : {}),
            ...(returns ? { returns } : {}),
        };
    }

    /**
     * `odds` turned towards the rooms that suit the places this chunk borders and can be walked to from
     * (`design/meetings.ts`). They read the neighbours' zones alone, as the edges between follow from the rooms.
     */
    private bordersOdds(coordinates: ChunkCoordinates, zone: ZoneId, odds: RoomOdds): RoomOdds {
        const beside = sides
            .filter((side) => !this.sealed(edgeKey(coordinates, side)))
            .map((side) => this.zoneOf(neighborOf(coordinates, side)))
            .filter((other) => other !== zone);
        return beside.length ? metOdds(odds, beside, chunkStrangeness(this.seed, coordinates)) : odds;
    }

    /**
     * The room of a new chunk on a border, drawn again by `odds` among the rooms that climb and descend as `ruled`
     * does, so every edge, and every way through, stays as the journey planned it.
     */
    private metRoom(
        coordinates: ChunkCoordinates,
        zone: ZoneId,
        odds: RoomOdds,
        ruled: ArchetypeId,
        mood: Mood,
    ): ArchetypeId {
        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, 'met archetype'));
        return random.weighted(moodedOdds(alikeOdds(zone, odds, ruled), mood));
    }

    /**
     * The room of a new chunk the dream may turn: drawn again for the wing's `mood` and towards the rooms that
     * suit where the dream leans (`leanedRoomOdds`), but only among the rooms the rules could have built there
     * that climb and descend as `ruled` does, so every edge, and so every way through, stays as the journey
     * planned it. A dream that leans nowhere keeps `ruled`.
     */
    private dreamtRoom(
        coordinates: ChunkCoordinates,
        zone: ZoneId,
        odds: RoomOdds,
        ruled: ArchetypeId,
        mood: Mood,
    ): ArchetypeId {
        const leaning = leaningOf(this.save.dreamer ?? freshDreamer());
        if (leaning.strength <= 0) return ruled;

        const alike = alikeOdds(zone, odds, ruled);
        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, 'dreamt archetype'));
        return random.weighted(leanedRoomOdds(moodedOdds(alike, mood), leaning));
    }

    /**
     * `room`, or where the same stands beside the chunk already, a room drawn again with that one less likely
     * (`variedOdds`), among those that climb and descend as it does, so every way through stays as the journey planned it.
     * One that would crowd a cabin in the snow (`crowdsCabin`) is drawn again too, among those that would not.
     */
    private variedRoom(
        coordinates: ChunkCoordinates,
        zone: ZoneId,
        odds: RoomOdds,
        room: ArchetypeId,
        mood: Mood,
    ): ArchetypeId {
        const beside = new Set(
            sides.flatMap((side) => {
                const built = this.save.chunks[chunkKey(neighborOf(coordinates, side))];
                return built?.zone === zone ? [built.archetype] : [];
            }),
        );
        const near = this.roomsNear(coordinates, quarterConfig.lone.apart - 1);
        if (!beside.has(room) && !crowdsCabin(room, near)) return room;

        const alike = moodedOdds(alikeOdds(zone, odds, room), mood);
        if (!((alike[room] ?? 0) > 0)) return room;

        const fitting: RoomOdds = Object.fromEntries(typedEntries(alike).filter(([id]) => !crowdsCabin(id, near)));
        if (!Object.values(fitting).some((weight) => weight > 0)) return room;

        const random = new SeededRandom(hash(this.seed, coordinates.x, coordinates.z, 'varied archetype'));
        return random.weighted(variedOdds(fitting, room, beside));
    }

    /** The rooms that stand already within `reach` chunks of one, corner to corner counting as one. */
    private roomsNear(coordinates: ChunkCoordinates, reach: number): RoomNear[] {
        const near: RoomNear[] = [];
        for (let dx = -reach; dx <= reach; dx++)
            for (let dz = -reach; dz <= reach; dz++) {
                const built = this.save.chunks[chunkKey({ x: coordinates.x + dx, z: coordinates.z + dz })];
                if (built && (dx || dz))
                    near.push({ room: built.archetype, chunks: Math.max(Math.abs(dx), Math.abs(dz)) });
            }
        return near;
    }

    /**
     * The one room over the clouds that a chunk must hold, whatever the odds: the foot of the sky, the tower outside a home
     * among the clouds, open air where no lane
     * runs, the plain way where a slide out of the sky crosses it, or the tower a lane ends in. Undefined for any other.
     */
    private settledSkyRoom(
        coordinates: ChunkCoordinates,
        zone: ZoneId,
        { elevation, below, lanes }: { elevation: number; below: boolean; lanes: readonly Side[] | undefined },
    ): ArchetypeId | undefined {
        const sky = zone === 'fallenSky' ? 'fallenSky' : 'skyway';
        if (this.isFoot(coordinates)) return (this.isLanding(coordinates) ? skyThresholds : skyFeet)[sky];
        if (!lanes) return undefined;
        if (!lanes.length) return openSkies[sky];
        if (below) return undefined;
        if (this.slidesAt(coordinates).length) return plainWays[sky];
        const { descender: chute } = archetypes[laneChutes[sky]];
        return chute && this.sideDropping(coordinates, elevation, chute) ? laneChutes[sky] : undefined;
    }

    /**
     * The odds of each room for a new chunk. Where a custom dream asks for one archetype, that one, unless
     * it cannot climb to a higher neighbour. Below a higher neighbour, only rooms that climb to it: now and
     * then one built for it, otherwise any of the zone's rooms with space for a stair, or where there are
     * none, one built for it after all. A wing keeps to one quarter of its zone (`design/quarters.ts`). Rooms built to be strange come up only as the world frays, and the
     * wing's `mood` and the strangeness lean them to the rooms that wind.
     */
    private archetypeOdds(
        coordinates: ChunkCoordinates,
        zone: ZoneId,
        elevation: number,
        { mood, deadEnd = false }: { mood: Mood; deadEnd?: boolean },
    ) {
        const crossing = deadEnd ? undefined : this.causewayAt(coordinates);
        if (crossing?.isOut) return { [causewayRoom]: 1 };
        if (crossing && !this.liesBelowNeighbor(coordinates, elevation)) return { [causewayPassage]: 1 };
        const strangeness = chunkStrangeness(this.seed, coordinates);
        const all = plausibleOdds(archetypeWeights(zone), strangeness);
        const hasEndless = endlessOdds(all) !== undefined;
        if (hasEndless && !deadEnd && this.isEndlessPlace(coordinates)) {
            const endless = endlessOdds(all, this.depthInZone(coordinates, endlessDepth.endlessCrossing));
            if (endless) return endless;
        }

        const odds = hasEndless ? otherThanEndless(all) : all;
        // The track of the railway runs on through every room of its tunnel, whatever lies higher beside one.
        const onRailway = railTunnelAt(this.seed, coordinates)?.isBehind === false;
        if (onRailway) return metroRoomOdds(this.seed, coordinates, odds) ?? odds;

        if (zone === 'airport' && !deadEnd && this.planeRoomAt(coordinates)) return { airportPlane: 1 };

        const plausible = zone === 'cathedral' ? churchRooms(this.seed, coordinates, odds) : odds;
        // The last room of a dead end is the rarest of the whole zone, whatever its wing keeps to.
        const isOffStreet = deadEnd || (this.isInDeadEnd(coordinates) && keepsItsGround(this.seed, coordinates, zone));
        const kept = isOffStreet
            ? oddsOffStreet(this.seed, plausible)
            : quarterOdds(this.seed, coordinates, zone, plausible, mood);
        const below = this.liesBelowNeighbor(coordinates, elevation);
        // What carries the walk over the clouds goes before what a custom dream asks for, or it would end there.
        const lanes = this.laned && isSkyway(zone) && !deadEnd ? this.laneSidesOf(coordinates) : undefined;
        const inTheSky = this.settledSkyRoom(coordinates, zone, { elevation, below, lanes });
        if (inTheSky) return { [inTheSky]: 1 };
        const asked = askedArchetype(this.seed, coordinates, zone);
        if (asked && (!below || climbsIn(asked, zone))) return { [asked]: 1 };
        if (zone === 'courtyard')
            return courtOdds(this.seed, coordinates, plausible, (id, edition) => {
                const { courtOf, courtSince = 0 } = archetypes[id];
                return edition >= courtSince ? courtOf : undefined;
            });

        // A lane is plain nearly everywhere, whichever quarter its wing keeps to.
        const rooms = lanes && lanes.length <= 2 ? alongTheWay(plausible) : kept;
        if (!below) {
            const descending = isLand(zone)
                ? []
                : descenderWeights(zone).filter((descender) => this.sideDropping(coordinates, elevation, descender));
            const descends =
                hashUnit(this.seed, coordinates.x, coordinates.z, 'descent') < elevationConfig.descentChance;
            if (descending.length && descends)
                return Object.fromEntries(descending.map(({ id, weight }) => [id, weight]));
            return windingOdds(
                this.seed,
                coordinates,
                blockOdds(
                    this.seed,
                    coordinates,
                    zone,
                    streetOdds(this.seed, coordinates, zone, rooms),
                    (id) => archetypes[id].blockPlace,
                ),
                { strangeness, mood },
            );
        }
        if (climbsAsStreet(this.seed, coordinates, zone, this.higherNeighbors(coordinates, elevation)))
            return { [hillEstateConfig.climb.room]: 1 };
        if (lanes || hashUnit(this.seed, coordinates.x, coordinates.z, 'connector') < elevationConfig.connectorChance)
            return connectorWeights(zone);

        const climbing = typedEntries(rooms).filter(([id, weight]) => (weight ?? 0) > 0 && climbsIn(id, zone));
        const inPlace = Object.fromEntries(climbing);
        // Where only one room has space for a stair, those built to climb join it, or it would be nearly every climb.
        return climbing.length < elevationConfig.fewClimbingRooms ? { ...connectorWeights(zone), ...inPlace } : inPlace;
    }

    /** What part a room has in something that stands across several, as its `variant` keeps it: an airliner, or a shed of trains. */
    private partOf(coordinates: ChunkCoordinates, archetype: ArchetypeId): number {
        if (archetype === 'airportPlane') return this.planeRoomAt(coordinates);
        return archetype === 'metroDepot' ? this.depotRoomAt(coordinates) : 0;
    }

    /** Whether a room of a depot may hold trains: not where its shed ends, so that whoever comes in there is not met by one across the way. */
    private depotRoomAt(coordinates: ChunkCoordinates): number {
        const { axis } = metroPlaceAt(this.seed, coordinates);
        const ends = axis === 'x' ? (['w', 'e'] as const) : (['n', 's'] as const);
        const runsOn = ends.every((side) => {
            const next = neighborOf(coordinates, side);
            const key = edgeKey(coordinates, side);
            const known = this.save.edges[key];
            const isShut = known ? known.kind !== 'open' : this.sealed(key);
            if (this.isExit(next) || this.isExit(coordinates)) return false;
            if (isShut || this.zoneOf(next) !== 'metro') return false;
            return (
                this.elevation(next) === this.elevation(coordinates) &&
                metroWay(this.seed, [coordinates, next]) === 'through'
            );
        });
        return runsOn ? depotRooms.holding : depotRooms.clear;
    }

    /**
     * The nine rooms of the airliner a chunk is one of, if it is of any. It stands in the first place on the apron where there is room for the
     * whole of it, or not at all.
     */
    private planeStandAt(coordinates: ChunkCoordinates): ChunkCoordinates[] | undefined {
        const isFree = (room: ChunkCoordinates, index: number): boolean => {
            const built = this.save.chunks[chunkKey(room)];
            if (built) return built.archetype === 'airportPlane' && built.variant === index + 1;
            const isInBand = !this.journey || placeOf(this.journey, room) !== undefined;
            return isInBand && this.zoneOf(room) === 'airport' && !this.isExit(room) && !this.isInDeadEnd(room);
        };
        const stand = planeStandsAt(this.seed, coordinates).find((rooms) => rooms.every(isFree));
        return stand?.some(({ x, z }) => x === coordinates.x && z === coordinates.z) ? stand : undefined;
    }

    /** Which of the nine rooms of an airliner a chunk is, counting from 1, or 0 where it is none of them. */
    private planeRoomAt(coordinates: ChunkCoordinates): number {
        const stand = this.planeStandAt(coordinates);
        return (stand?.findIndex(({ x, z }) => x === coordinates.x && z === coordinates.z) ?? -1) + 1;
    }

    /** The one mood of a whole airliner, which says how far gone it is: that of the first of its rooms to be built, or of the wing its middle lies in. */
    private planeMoodAt(coordinates: ChunkCoordinates): Mood | undefined {
        const stand = this.planeStandAt(coordinates);
        if (!stand) return undefined;

        const built = stand.map((room) => this.save.chunks[chunkKey(room)]?.mood).find((mood) => mood !== undefined);
        return built ?? this.dreamtWing(stand[4], 'airport', false);
    }

    /**
     * Whether a chunk is where its cell has its room without walls (`design/endlessRooms.ts`). It goes by the lie of the
     * place alone and never by the dreamer, since the edges round such a room are its own.
     */
    private isEndlessPlace(coordinates: ChunkCoordinates): boolean {
        const zone = this.zoneOf(coordinates);
        const mayStand = (chunk: ChunkCoordinates) =>
            this.zoneOf(chunk) === zone &&
            !this.isExit(chunk) &&
            !this.isInDeadEnd(chunk) &&
            !this.causewayAt(chunk) &&
            this.depthInZone(chunk, endlessDepth.brink) >= endlessDepth.brink &&
            !this.liesBelowNeighbor(chunk, this.elevation(chunk));
        if (!mayStand(coordinates)) return false;

        const cell = endlessCellOf(this.seed, coordinates);
        const own = cell.findIndex(({ x, z }) => x === coordinates.x && z === coordinates.z);
        return !cell.slice(0, own).some(mayStand);
    }

    /** How many rooms a chunk lies from the nearest of another zone: 1 right beside one, and `most` for all so far in or further. */
    depthInZone({ x, z }: ChunkCoordinates, most: number): number {
        const zone = this.zoneOf({ x, z });
        for (let off = 1; off < most; off++)
            for (const [alongX, alongZ] of [
                [1, 0],
                [0, 1],
                [1, 1],
                [1, -1],
            ])
                for (const way of [off, -off])
                    if (this.zoneOf({ x: x + alongX * way, z: z + alongZ * way }) !== zone) return off;
        return most;
    }

    /** Whether either of two chunks holds a room without walls, which is come into only by gates. */
    private isByEndlessRoom(...chunks: readonly ChunkCoordinates[]): boolean {
        return chunks.some((chunk) => isEndlessRoom(this.chunk(chunk).archetype));
    }

    /** The sides of a chunk whose neighbours lie higher, where a way may lead up, and by how much. */
    private higherNeighbors(coordinates: ChunkCoordinates, elevation: number): { side: Side; rise: number }[] {
        return sides.flatMap((side) => {
            const rise = this.elevation(neighborOf(coordinates, side)) - elevation;
            return rise > 0.05 && !this.sealed(edgeKey(coordinates, side)) ? [{ side, rise }] : [];
        });
    }

    /** A chunk's level by the rules; previews of one archetype stay on one floor, or on the lie of the land. */
    private proceduralElevation(coordinates: ChunkCoordinates, zone: ZoneId): number {
        const key = `${chunkKey(coordinates)},${zone}`;
        const known = this.memo?.elevations.get(key);
        if (known !== undefined) return known;
        // Plus zero turns a level of -0 into 0, as the save, stored as JSON, gives it back.
        const level = this.ruledElevation(coordinates, zone) + 0;
        this.memo?.elevations.set(key, level);
        return level;
    }

    private ruledElevation(coordinates: ChunkCoordinates, zone: ZoneId): number {
        if (this.overrides.archetype && !isLand(zone)) return 0;
        const pinned = this.planned(coordinates)?.elevation;
        if (pinned !== undefined) return pinned;
        if (zone === 'sea') return Math.round(this.landAt(middleOf(coordinates)) * 100) / 100;
        if (this.isHouseAtNight(coordinates)) return 0;
        const hallway = this.hallwayAt(coordinates)?.hallway;
        if (hallway)
            return hallway.leads === 'out'
                ? 0
                : this.levelMeeting(hallway.beyond, hallway.rooms[hallway.rooms.length - 1]);
        const lock = this.lockRoomAt(coordinates);
        if (lock) return this.elevation(neighborOf(lock.room, lock.opens));
        if (isLand(zone)) return proceduralElevation(this.seed, coordinates, zone);
        if (railTunnelAt(this.seed, coordinates)) return proceduralElevation(this.seed, coordinates, zone);
        // The first room of the dream is walked into on the level.
        if (this.isLanding(coordinates)) return 0;
        // A long crossing is level from end to end, with the passage it is come out of.
        const first = this.causewayAt(coordinates)?.causeway.rooms[0];
        if (first && (first.x !== coordinates.x || first.z !== coordinates.z))
            return this.proceduralElevation(first, zone);
        const level =
            this.deadEndLevel(coordinates) ??
            this.courtLevel(coordinates, zone) ??
            this.withinReachOfLand(
                coordinates,
                zone,
                proceduralElevation(this.seed, coordinates, zone) + this.riseAt(coordinates),
            );
        return this.committedLevel(coordinates, level) ?? level;
    }

    /**
     * On the band, a built room beside open ground keeps its floor where it meets that ground: no more than
     * a step above it, nor further below than a room can climb, at the storey nearest its own level. Rooms
     * further in from open ground on the band step towards it too, each allowed one climb further off it, less
     * a storey so that rounding to storeys and the lie of the land never leave two rooms more than a climb
     * apart. So the journey never runs into a cliff where buildings give way to the land: halls high above it
     * come down to it, a climb at a time, over the last rooms before it. Where open ground at different
     * heights pulls a room more ways than it can meet, it meets the ground beside it alone.
     */
    private withinReachOfLand(coordinates: ChunkCoordinates, zone: ZoneId, level: number): number {
        const plan = this.journey;
        const place = plan && placeOf(plan, coordinates);
        if (!place) return this.sunkUnderLand(coordinates, zone, level);
        if (place.deadEnd !== undefined) return level;

        if (isSkyway(zone) && skyLinesOf(this.journeyEdition)) return this.skyLevel(plan, coordinates, zone, level);

        const underSky = this.levelUnderSky(coordinates, zone);
        if (underSky !== undefined) return underSky;

        const { storey } = elevationConfig;
        const beside = this.meet(
            sides.flatMap((side) => {
                const neighbor = neighborOf(coordinates, side);
                const shore = this.shorePull(neighbor, 1, coordinates, zone);
                if (shore) return [shore];
                if (this.sealed(edgeKey(coordinates, side))) return [];
                const floor = this.openFloorPull(neighbor, 1, zone);
                if (floor) return [floor];
                if (!isLand(this.zoneOf(neighbor))) return [];
                const [from, to] = edgeSegment(coordinates, neighbor);
                return [reachOf(landHeight(this.seed, midpoint(from, to)), 0)];
            }),
        );
        const further = this.pullsOfGround(plan, coordinates, zone);
        const [lowest, highest] = this.meet([beside, ...further]) ??
            beside ?? [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
        if (level < lowest) return Math.ceil(lowest / storey) * storey;
        const reached = level > highest ? Math.floor(highest / storey) * storey : level;
        if (this.keepsLevels && isOpenFloor(zone)) return reached;

        const sunk = Math.floor(this.mostBesideDeep(coordinates) / storey) * storey;
        return Math.min(reached, Math.max(sunk, Math.ceil(lowest / storey) * storey));
    }

    /** The levels the open ground and the feet of the sky further off leave a built room on the band, for each of them. */
    private pullsOfGround(plan: JourneyPlan, coordinates: ChunkCoordinates, zone: ZoneId): [number, number][] {
        const key = `${chunkKey(coordinates)},${zone}`;
        const known = this.groundPulls.get(key);
        if (known) return known;

        const { maximumRise, storey } = elevationConfig;
        const pulls = landRampOffsets.flatMap(([dx, dz]): [number, number][] => {
            const chunk = { x: coordinates.x + dx, z: coordinates.z + dz };
            const rooms = Math.abs(dx) + Math.abs(dz);
            const foot = this.comesToGround && isSkyway(this.zoneOf(chunk)) ? this.footAt(chunk) : undefined;
            if (foot?.leadsOff) {
                const [lowest, highest] = reachOf(foot.level, (rooms - 1) * (maximumRise - storey));
                // What lies under the ground stays there.
                return [[lowest, foot.crater ? foot.level : highest]];
            }
            const floor = this.openFloorPull(chunk, rooms, zone);
            if (floor) return [floor];
            const shore = this.shorePull(chunk, rooms, coordinates, zone);
            if (shore) return [shore];
            if (!this.isLandOnBand(plan, chunk)) return [];
            const center: Vec2 = [(chunk.x + 0.5) * worldConfig.chunkSize, (chunk.z + 0.5) * worldConfig.chunkSize];
            return [reachOf(landHeight(this.seed, center), (rooms - 1) * (maximumRise - storey))];
        });
        this.groundPulls.set(key, pulls);
        return pulls;
    }

    /**
     * The levels a built room `rooms` rooms from `chunk` may have to meet it where that is a built place open to the sky, in a
     * world that keeps to the ground: a climb under it for each room, and hardly over it. The rooms round a court only never
     * lie under it: a court may lie as high as the building round it. The first room of the dream holds the floors
     * round it in the same way, whatever it is. Undefined for any other chunk.
     */
    private openFloorPull(chunk: ChunkCoordinates, rooms: number, zone: ZoneId): [number, number] | undefined {
        if (!this.keepsLevels || !this.onBand(chunk)) return undefined;

        const { maximumRise, storey } = elevationConfig;
        const further = (rooms - 1) * (maximumRise - storey);
        if (this.isLanding(chunk)) return [-maximumRise - further, maximumRise + further];
        const theirs = this.zoneOf(chunk);
        // Places open to the sky lie by the land alone, each on its own shelf.
        if (!isOpenFloor(theirs) || isOpenFloor(zone)) return undefined;

        if (theirs !== 'courtyard') {
            const level = this.openFloorLevel(chunk, theirs);
            return [level - maximumRise - further, level + storey + further];
        }
        const court = proceduralElevation(this.seed, chunk, theirs);
        const isStormDrain = this.isDeep(chunk);
        return [court - (isStormDrain ? maximumRise : 0) - further, Number.POSITIVE_INFINITY];
    }

    /**
     * The levels a built `room` lying `rooms` rooms from `chunk` may have to meet the shore there, where every bay has the one sea:
     * beside it at the back of the beach or a storey over it, never under the water, and a climb off that for each room
     * further in. A deep place comes up to a beach too, the one mouth it has at the foot of the land, but to no cliff,
     * nor where the ways over the clouds look down on it. Only the metro does there as well: a district of it may be all that a
     * bay has behind it, and would leave nobody a way down to the sand.
     * Undefined where no shore is to be met.
     */
    private shorePull(
        chunk: ChunkCoordinates,
        rooms: number,
        room: ChunkCoordinates,
        zone: ZoneId,
    ): [number, number] | undefined {
        if (!this.landForm || !this.isSea(chunk)) return undefined;

        const end = this.landsEndBy(chunk);
        if (deepPlaces.includes(zone) && (end !== 'beach' || (zone !== 'metro' && this.isUnderSky(room))))
            return undefined;

        const { maximumRise, storey } = elevationConfig;
        const shore = Math.round((this.seaLevelBy(chunk) + backshoreOf(end)) / storey) * storey;
        const further = (rooms - 1) * (maximumRise - storey);
        return [shore - further, shore + storey + further];
    }

    /** The level of a built place open to the sky on the band, by the land alone. */
    private openFloorLevel(chunk: ChunkCoordinates, zone: ZoneId): number {
        const key = chunkKey(chunk);
        let level = this.openFloors.get(key);
        if (level === undefined) {
            level = this.save.chunks[key]?.elevation ?? this.proceduralElevation(chunk, zone);
            this.openFloors.set(key, level);
        }
        return level;
    }

    /**
     * The level of a court in a world that keeps to the ground: the ground's, or that of the highest room round it where the
     * building stands higher. The storm drains of the sewers lie as deep as those do. Undefined for any other chunk.
     */
    private courtLevel(coordinates: ChunkCoordinates, zone: ZoneId): number | undefined {
        if (!this.keepsLevels || zone !== 'courtyard') return undefined;

        const round = roomsRoundCourtOf(this.seed, coordinates)
            .filter((room) => this.onBand(room) && zones[this.zoneOf(room)].enclosure === 'indoor')
            .map((room) => this.elevation(room));
        const ground = proceduralElevation(this.seed, coordinates, zone);
        if (!round.length) return ground;

        return this.isDeep(coordinates) ? Math.max(...round) : Math.max(ground, ...round);
    }

    /** The level of a room of a deep place: under the ground wherever the ways over the clouds look down on it. */
    private sunkUnderLand(coordinates: ChunkCoordinates, zone: ZoneId, level: number): number {
        const { storey } = elevationConfig;
        return Math.min(level, Math.floor(this.mostUnderLand(coordinates, zone) / storey) * storey);
    }

    /**
     * The most a room of a deep place may rise to under the ways over the clouds, and under any ground in a world that keeps
     * to it, no bound for any other room. A court open to the sky in the middle of such a place goes down with the highest of
     * the rooms round it.
     */
    private mostUnderLand(coordinates: ChunkCoordinates, zone: ZoneId): number {
        if (!this.comesToGround || (zone !== 'courtyard' && !deepPlaces.includes(zone)))
            return Number.POSITIVE_INFINITY;

        const rooms = zone === 'courtyard' ? roomsRoundCourtOf(this.seed, coordinates) : [coordinates];
        const deepest = rooms
            .filter((room) => deepPlaces.includes(this.zoneOf(room)))
            .flatMap((room) => [
                ...(this.isUnderSky(room) ? [landHeight(this.seed, middleOf(room)) - skyLineConfig.crater] : []),
                ...(this.keepsLevels ? this.underGround(room) : []),
            ]);
        return deepest.length ? Math.max(...deepest) : Number.POSITIVE_INFINITY;
    }

    /**
     * How high a room of a deep place may lie at the most to be under the ground, and under whatever is open to the sky near by.
     * A block of one through a wall of rock, as the caves of a canyon are, lies on the ground round it.
     */
    private underGround(room: ChunkCoordinates): number[] {
        const zone = this.zoneOf(room);
        const plan = this.journey;
        const depth = groundConfig.under[zone];
        if (!plan || depth === undefined || standsInTheOpen(this.seed, room, zone)) return [];

        const grounds = groundOverOffsets.flatMap(([dx, dz]) => {
            const chunk = { x: room.x + dx, z: room.z + dz };
            const theirs = this.zoneOf(chunk);
            if (isOpenFloor(theirs) && theirs !== 'courtyard' && this.onBand(chunk))
                return [this.openFloorLevel(chunk, theirs)];
            return (!dx && !dz) || this.isLandOnBand(plan, chunk) ? [landHeight(this.seed, middleOf(chunk))] : [];
        });
        return [Math.min(...grounds) - depth];
    }

    /**
     * The most a built room on the band may rise to beside the rooms kept under the ground (`mostUnderLand`): a climb
     * more for each room further off, less a storey, so the walk comes down to them and never meets a cliff that no move
     * of the floors ahead could mend.
     */
    private mostBesideDeep(coordinates: ChunkCoordinates): number {
        if (!this.comesToGround) return Number.POSITIVE_INFINITY;

        const key = chunkKey(coordinates);
        const known = this.besideDeep.get(key);
        if (known !== undefined) return known;

        const { maximumRise, storey } = elevationConfig;
        let least = this.mostUnderLand(coordinates, this.zoneOf(coordinates));
        for (const { x, z, most } of this.roomsUnderLand()) {
            const [dx, dz] = [Math.abs(x - coordinates.x), Math.abs(z - coordinates.z)];
            if (Math.hypot(dx, dz) <= deepRamp) least = Math.min(least, most + (dx + dz) * (maximumRise - storey));
        }
        this.besideDeep.set(key, least);
        return least;
    }

    /** Every room on the band that is kept under the ground, and the most it may rise to. */
    private roomsUnderLand(): (ChunkCoordinates & { most: number })[] {
        this.underLand ??= [...(this.journey?.places ?? [])]
            .filter(([, { deadEnd }]) => deadEnd === undefined)
            .map(([key]) => chunkOfKey(key))
            .map((room) => ({ ...room, most: this.mostUnderLand(room, this.zoneOf(room)) }))
            .filter(({ most }) => Number.isFinite(most));
        return this.underLand;
    }

    /**
     * The level of a room over the clouds on the band. Beside open ground it stands on that ground, at the foot of
     * the sky; the rooms past it hang well over the land, so the ways are climbed to from the ground
     * (`skyLineConfig.lift`), and further in they come back to their own level a climb at a time.
     */
    private skyLevel(plan: JourneyPlan, coordinates: ChunkCoordinates, zone: ZoneId, level: number): number {
        const { storey } = elevationConfig;
        const own = level + skyLineConfig.altitude;
        const foot = this.footAt(coordinates);
        if (foot) return foot.level;
        if (this.swells) return this.levelOverClouds(coordinates);
        if (this.laned) return this.laneLevelOf(plan, coordinates);

        const { least, most, lower, higher } = skyLineConfig.lift;
        let [lowest, highest] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
        for (const [dx, dz] of landRampOffsets) {
            const chunk = { x: coordinates.x + dx, z: coordinates.z + dz };
            if (!this.isLandOnBand(plan, chunk)) continue;

            const further = Math.abs(dx) + Math.abs(dz) - 2;
            const { chunkSize } = worldConfig;
            const ground = landHeight(this.seed, [(chunk.x + 0.5) * chunkSize, (chunk.z + 0.5) * chunkSize]);
            lowest = Math.max(lowest, ground + least - further * lower);
            highest = Math.min(highest, ground + most + further * higher);
        }
        // Where the land rises too steeply for both, a climb short enough to be made goes before a high one.
        const raised = own < lowest ? Math.ceil(lowest / storey) * storey : own;
        return raised > highest ? Math.floor(highest / storey) * storey : raised;
    }

    /**
     * The one level every room over the clouds of a stretch keeps, but for its long slopes (`design/skySwells.ts`): well
     * over the highest land under the lanes, and within a climb of every foot of it. Once a room of it is built, that room's.
     */
    private levelOverClouds(coordinates: ChunkCoordinates): number {
        const stretch = this.skyStretchOf(coordinates);
        if (stretch.level !== undefined) return stretch.level;

        const { altitude, ascent, lift } = skyLineConfig;
        const { storey } = elevationConfig;
        const feet = stretch.rooms.flatMap((room) => this.footAt(room) ?? []);
        const aloft = stretch.rooms.filter((room) => !this.isFoot(room) && this.laneSidesOf(room).length);
        const built = aloft.map((room) => this.save.chunks[chunkKey(room)]?.elevation);
        const under = aloft.map((room) => landHeight(this.seed, middleOf(room)));
        const own = Math.max(...(under.length ? under : [0])) + altitude + this.riseAt(coordinates);
        const least = Math.max(...feet.map(({ level, crater }) => level + crater + lift.least));
        const most = Math.min(...feet.map(({ level }) => level + ascent));
        stretch.level =
            built.find((level) => level !== undefined) ??
            Math.floor(Math.min(most, Math.max(least, own)) / storey) * storey;
        return stretch.level;
    }

    /** The level of a room on a lane: the lanes' own, brought within one climb of the ground at the foot of the sky beside it. */
    private laneLevelOf(plan: JourneyPlan, coordinates: ChunkCoordinates): number {
        const { storey } = elevationConfig;
        const along = placeOf(plan, coordinates)?.along ?? 0;
        const own = Math.min(
            laneLevel(this.seed, along) + this.riseAt(coordinates),
            this.mostFromHome(plan, coordinates, along),
        );
        const feet = sides.flatMap((side) => this.footAt(neighborOf(coordinates, side)) ?? []);
        if (!feet.length) return own;

        const { ascent } = skyLineConfig;
        const { least } = skyLineConfig.lift;
        const lowest = Math.max(...feet.flatMap(({ grounds }) => grounds)) + least;
        const highest =
            Math.min(...feet.flatMap(({ grounds, crater }) => grounds.map((ground) => ground - crater))) + ascent;
        const raised = own < lowest ? Math.ceil(lowest / storey) * storey : own;
        return raised > highest ? Math.floor(highest / storey) * storey : raised;
    }

    /** The highest a room on a lane may lie where the walk begins over the clouds: the lanes climb there from the home's own floor. */
    private mostFromHome(plan: JourneyPlan, coordinates: ChunkCoordinates, along: number): number {
        const first = this.hallwayOut?.beyond;
        const isFromHome =
            this.comesToGround &&
            first &&
            isSkyway(this.zoneOf(first)) &&
            this.skyFrom(first) === this.skyFrom(coordinates);
        return isFromHome ? climbedBy(along - (placeOf(plan, first)?.along ?? 0)) : Number.POSITIVE_INFINITY;
    }

    /**
     * The height of the ground along each side of a room over the clouds that stands on it, on the band: each side it
     * could open onto open ground, and, where the ways always come to the ground, each side a lane leaves the sky by.
     */
    private landAtFoot(coordinates: ChunkCoordinates, off: readonly Side[]): number[] {
        const plan = this.journey;
        if (!plan) return [];

        return sides.flatMap((side) => {
            const neighbor = neighborOf(coordinates, side);
            if (this.sealed(edgeKey(coordinates, side))) return [];
            if (!off.includes(side) && !this.isLandOnBand(plan, neighbor)) return [];

            const [from, to] = edgeSegment(coordinates, neighbor);
            return [landHeight(this.seed, midpoint(from, to))];
        });
    }

    /** The sides a lane leaves the sky by, from a room over the clouds: none where the ways need not come to the ground. */
    private sidesOffSky(coordinates: ChunkCoordinates): Side[] {
        if (!this.comesToGround) return [];

        return this.sidesCrossed(coordinates, (neighbor) => skyCrossing(this.seed, coordinates, neighbor)).filter(
            (side) => {
                const neighbor = neighborOf(coordinates, side);
                const zone = this.zoneOf(neighbor);
                // The home hangs in the air beside the ways, so nothing comes down to it.
                return !isSkyway(zone) && zone !== 'bedroom' && this.mayOpen(coordinates, neighbor);
            },
        );
    }

    /** How a room over the clouds stands on the ground, at the foot of the sky; undefined for any other room. */
    private footAt(coordinates: ChunkCoordinates): SkyFoot | undefined {
        const foot = this.ruledFoot(coordinates);
        return foot && !this.isCut(coordinates) ? foot : undefined;
    }

    /** As {@link footAt}, whether or not any way over the clouds is laid to it. */
    private ruledFoot(coordinates: ChunkCoordinates): SkyFoot | undefined {
        const key = chunkKey(coordinates);
        const known = this.feet.get(key);
        if (known !== undefined) return known ?? undefined;

        const foot = this.layFoot(coordinates);
        this.feet.set(key, foot ?? null);
        return foot;
    }

    private layFoot(coordinates: ChunkCoordinates): SkyFoot | undefined {
        if (!skyLinesOf(this.journeyEdition) || !this.onBand(coordinates)) return undefined;
        if (!isSkyway(this.zoneOf(coordinates))) return undefined;

        // The walk out of the home climbs to the ways in one go, from the home's own floor.
        if (this.swells && this.isLanding(coordinates)) return { level: 0, crater: 0, grounds: [0], leadsOff: false };

        const off = this.sidesOffSky(coordinates);
        const grounds = this.landAtFoot(coordinates, off);
        if (!grounds.length) return undefined;

        const { storey } = elevationConfig;
        const isDeep = off.length > 0 && off.every((side) => this.isDeep(neighborOf(coordinates, side)));
        const crater = isDeep ? skyLineConfig.crater : 0;
        const ground = Math.round(grounds.reduce((sum, height) => sum + height, 0) / grounds.length / storey) * storey;
        return { level: ground - crater, crater, grounds, leadsOff: off.length > 0 };
    }

    /** The slides out of the sky that a room over the clouds holds a stretch of. */
    private slidesAt(coordinates: ChunkCoordinates): SkySlide[] {
        return this.feetNear(coordinates)
            .flatMap((foot) => this.slideTo(foot) ?? [])
            .filter((slide) => slideCrosses(slide, coordinates));
    }

    /** The rooms at the foot of the sky near enough for the slide down to one to cross a room over the clouds. */
    private feetNear(coordinates: ChunkCoordinates): ChunkCoordinates[] {
        if (!this.comesToGround || !this.onBand(coordinates) || !isSkyway(this.zoneOf(coordinates))) return [];

        return slideOffsets
            .map(([dx, dz]) => ({ x: coordinates.x + dx, z: coordinates.z + dz }))
            .filter((chunk) => this.footAt(chunk)?.leadsOff);
    }

    /** Keeps every slide that may cross a room about to be decided as the rules lay it now. */
    private settleSlides(coordinates: ChunkCoordinates): void {
        if (this.planning) return;

        for (const foot of this.feetNear(coordinates)) {
            const key = chunkKey(foot);
            if (this.save.slides?.[key] !== undefined) continue;

            this.save.slides = { ...this.save.slides, [key]: this.slideTo(foot) ?? null };
        }
    }

    /** The slide down to a foot of the sky: as saved, or as the rules lay it. None while the journey is planned. */
    private slideTo(foot: ChunkCoordinates): SkySlide | undefined {
        const key = chunkKey(foot);
        const known = this.save.slides?.[key] ?? this.slides.get(key);
        if (known !== undefined || this.save.slides?.[key] === null) return known ?? undefined;
        // The ways in to the foot are read from its edges, which must not ask for its slide in their turn.
        if (this.planning || this.isLayingSlide) return undefined;

        this.isLayingSlide = true;
        try {
            const site = this.slideSite(foot);
            const slide = site && planSkySlide(site);
            this.slides.set(key, slide ?? null);
            return slide;
        } finally {
            this.isLayingSlide = false;
        }
    }

    /** What the slide down to a foot of the sky is planned round; undefined where the walk goes up there, not down. */
    private slideSite(foot: ChunkCoordinates): SkySlideSite | undefined {
        const lies = this.footAt(foot);
        const climbed = sides.find((side) => this.isAscent(foot, neighborOf(foot, side)));
        if (!lies || !climbed || (this.swells && this.isLanding(foot))) return undefined;

        const above = neighborOf(foot, climbed);
        if ((this.walkedTo(above) ?? 0) >= (this.walkedTo(foot) ?? 0)) return undefined;

        const around = slideOffsets.map(([dx, dz]) => ({ x: foot.x + dx, z: foot.z + dz }));
        const isOpen = (chunk: ChunkCoordinates) =>
            this.onBand(chunk) && isSkyway(this.zoneOf(chunk)) && !this.isFoot(chunk) && !this.hallwayAt(chunk);
        return {
            foot,
            zone: this.zoneOf(foot) === 'fallenSky' ? 'fallenSky' : 'skyway',
            floor: lies.level,
            crater: lies.crater,
            mouths: sides.flatMap((side): Vec2[] => {
                const mouth = side === climbed ? undefined : this.mouthAtFoot(foot, side);
                return mouth ? [mouth] : [];
            }),
            ...this.wayBack(foot, above),
            ways: around
                .filter(isOpen)
                .flatMap((chunk) => waysThrough(this.waysOutOf(chunk), chunk, this.elevation(chunk)))
                .map((way) => ({
                    ...way,
                    level: way.level + Math.min(...way.line.map((point) => this.swellOver(point))),
                })),
            swellAt: (point) => this.swellOver(point),
            isOpen,
            groundAt: (point) => this.groundUnderSky(point),
        };
    }

    /** Where the ways of a room over the clouds cross its borders, each heading out. */
    private waysOutOf(coordinates: ChunkCoordinates): SkyWayPoint[] {
        return this.laneSidesOf(coordinates).map((side) => this.wayOutBy(coordinates, side));
    }

    /** Where the lane across `side` of a room over the clouds crosses it, heading out. */
    private wayOutBy(coordinates: ChunkCoordinates, side: Side): SkyWayPoint {
        const beyond = neighborOf(coordinates, side);
        const [from, to] = edgeSegment(coordinates, beyond);
        const { along = 0, heading = [0, 0] } = skyCrossing(this.seed, coordinates, beyond) ?? {};
        const share = along / worldConfig.chunkSize;
        const [dx, dz] = [beyond.x - coordinates.x, beyond.z - coordinates.z];
        const sense = heading[0] * dx + heading[1] * dz >= 0 ? 1 : -1;
        return {
            point: lerp2(from, to, share),
            heading: Math.atan2(heading[1] * sense, heading[0] * sense),
        };
    }

    /** The lane back up over the clouds from the foot of the sky by the room `above` it, as {@link SkySlideSite} has it. */
    private wayBack(foot: ChunkCoordinates, above: ChunkCoordinates): Pick<SkySlideSite, 'way' | 'levels'> {
        const way = [this.wayOutBy(foot, sideToward(foot, above))];
        const levels: (number | undefined)[] = [];
        let before: number | undefined;
        for (let room = above; levels.length < skySlideConfig.rooms; ) {
            const last = way[way.length - 1];
            const onwards = this.laneSidesOf(room)
                .map((side) => ({ beyond: neighborOf(room, side), out: this.wayOutBy(room, side) }))
                .filter(({ out }) => distanceBetween(out.point, last.point) > 0.01)
                .sort((a, b) => Math.cos(b.out.heading - last.heading) - Math.cos(a.out.heading - last.heading));
            const [next] = onwards;
            if (!next) break;

            const level = this.elevation(room);
            // The stair up to a higher room stands in the lower of the two.
            const holdsStair = Math.max(before ?? level, this.elevation(next.beyond)) > level + 0.05;
            before = level;
            way.push(next.out);
            // Where ways meet there is a terrace.
            levels.push(onwards.length === 1 && !holdsStair ? level : undefined);
            if (!isSkyway(this.zoneOf(next.beyond)) || !this.onBand(next.beyond) || this.isFoot(next.beyond)) break;
            room = next.beyond;
        }
        return { way, levels };
    }

    /** Where a way in at the floor crosses `side` of a foot of the sky, in world metres; undefined where none does. */
    private mouthAtFoot(foot: ChunkCoordinates, side: Side): Vec2 | undefined {
        const beyond = neighborOf(foot, side);
        if (isSkyway(this.zoneOf(beyond)))
            return this.laneSidesOf(foot).includes(side) ? this.wayOutBy(foot, side).point : undefined;

        const key = edgeKey(foot, side);
        const shape = this.edge(key);
        if (shape.kind === 'wall') return undefined;

        const along = shape.kind === 'open' ? crossingAlong(this.seed, key) : (shape.start + shape.end) / 2;
        const [from, to] = edgeSegment(foot, beyond);
        const share = along / worldConfig.chunkSize;
        return lerp2(from, to, share);
    }

    /** The height of the land under the ways at a point, falling away from the rooms that stand on it. */
    private groundUnderSky(point: Vec2): number {
        const { chunkSize } = worldConfig;
        const chunk = chunkAt(point[0], point[1], chunkSize);
        const zone = zones[this.zoneOf(chunk)];
        const within: Vec2 = [point[0] - chunk.x * chunkSize, point[1] - chunk.z * chunkSize];
        const standing = sides.filter((side) => {
            const beside = neighborOf(chunk, side);
            return !isSkyway(this.zoneOf(beside)) || (this.isFoot(beside) && !this.isLanding(beside));
        });
        return landHeight(this.seed, point) - landFall(zone.aloft?.depth ?? 0, within, standing);
    }

    /** Whether a chunk belongs to a deep place, as a court open to the sky in the middle of one does. */
    private isDeep(coordinates: ChunkCoordinates): boolean {
        const zone = this.zoneOf(coordinates);
        if (zone !== 'courtyard') return deepPlaces.includes(zone);

        return roomsRoundCourtOf(this.seed, coordinates).some((room) => deepPlaces.includes(this.zoneOf(room)));
    }

    /**
     * The level of a built room a lane comes down out of the sky to: that of the foot of the sky it opens from. A deep
     * place beside a foot on the ground itself goes down inside, by a stair from its door. Undefined for any other room.
     */
    private levelUnderSky(coordinates: ChunkCoordinates, zone: ZoneId): number | undefined {
        if (!this.comesToGround) return undefined;

        const levels = sides.flatMap((side) => {
            const beside = neighborOf(coordinates, side);
            const foot = isSkyway(this.zoneOf(beside)) ? this.footAt(beside) : undefined;
            if (!foot?.leadsOff || this.isOpenAir(coordinates, beside) || this.sealed(edgeKey(coordinates, side)))
                return [];

            const goesDown = deepPlaces.includes(zone) && !foot.crater;
            return [this.elevation(beside) - (goesDown ? skyLineConfig.crater : 0)];
        });
        return levels.length ? Math.min(...levels) : undefined;
    }

    /**
     * Whether the room at the `foot` of the sky climbs to `beyond`. It holds one great climb and no more, to the
     * room over the clouds beside it with the fewest ways out, so none is left a dead end. Between rooms with ways
     * enough, it climbs to the one that leads furthest on or back along the way.
     */
    private isAscent(foot: ChunkCoordinates, beyond: ChunkCoordinates): boolean {
        if (this.swells) return this.laidSkyWalk.ascents.get(chunkKey(foot)) === chunkKey(beyond);

        const along = (room: ChunkCoordinates) => this.onwardFromFoot(foot, room);
        const waysOut = (chunk: ChunkCoordinates) => Math.min(this.skyRoomsBeside(chunk).length, 3);
        const [best] = this.skyRoomsBeside(foot)
            .filter((neighbor) => !this.isFoot(neighbor) && (!this.laned || skyCrossing(this.seed, foot, neighbor)))
            .sort((p, q) => waysOut(p) - waysOut(q) || along(q) - along(p));
        return !!best && best.x === beyond.x && best.z === beyond.z;
    }

    /** How far the way from a room at the foot of the sky to one beside it runs along the walk, from 0 (across it) to 1. */
    private onwardFromFoot(foot: ChunkCoordinates, { x, z }: ChunkCoordinates): number {
        const [hx, hz] = headingAt(this.seed, { x: foot.x + 0.5, z: foot.z + 0.5 });
        return Math.abs((x - foot.x) * hx + (z - foot.z) * hz);
    }

    /** Whether the ways over the clouds are lanes with open air between them (`design/skyLanes.ts`). */
    private get laned(): boolean {
        return skyLinesOf(this.journeyEdition) === 'lanes' && this.journey !== undefined;
    }

    /** Whether the ways over the clouds always end on the ground, or under it. */
    private get comesToGround(): boolean {
        return this.laned && comesToGround(this.journeyEdition);
    }

    /** Whether the lanes keep one level the whole way in long gentle slopes, and none of them ends in the air. */
    private get swells(): boolean {
        return this.laned && laysSkySwells(this.journeyEdition);
    }

    /** The most a room at the foot of the sky climbs. */
    private get mostAscent(): number {
        return this.swells ? skyLineConfig.ascentToSwells : skyLineConfig.ascent;
    }

    /** Where the walk runs over the clouds, in the worlds where no lane ends in the air. */
    private get laidSkyWalk(): SkyWalk {
        if (this.skyWalk) return this.skyWalk;

        const rooms = new Map(
            [...(this.journey?.places ?? [])]
                .filter(([, { deadEnd }]) => deadEnd === undefined)
                .map(([key]) => [key, chunkOfKey(key)] as const)
                .filter(([, room]) => isSkyway(this.zoneOf(room))),
        );
        const { maximumRise } = elevationConfig;
        this.skyWalk = layoutSkyWalk({
            rooms,
            lanesFrom: (room) =>
                this.skyRoomsBeside(room).filter((beside) => skyCrossing(this.seed, room, beside) !== undefined),
            isFoot: (room) => this.ruledFoot(room) !== undefined,
            leadsOut: (room) => this.isLanding(room) || this.ruledFoot(room)?.leadsOff === true,
            meet: (a, b) => Math.abs((this.ruledFoot(a)?.level ?? 0) - (this.ruledFoot(b)?.level ?? 0)) <= maximumRise,
            onward: (foot, beyond) => this.onwardFromFoot(foot, beyond),
        });
        return this.skyWalk;
    }

    /** Whether a room over the clouds is left to the open air, since the lane through it would end there. */
    private isCut(coordinates: ChunkCoordinates): boolean {
        return this.swells && this.laidSkyWalk.cut.has(chunkKey(coordinates));
    }

    /** Where a lane or a bridge crosses between two rooms, if one is laid there. */
    private laneCrossing(a: ChunkCoordinates, b: ChunkCoordinates): SkyCrossing | undefined {
        const crossing = skyCrossing(this.seed, a, b);
        return crossing && ![a, b].some((room) => this.isCut(room)) ? crossing : undefined;
    }

    /** The slopes of the ways across a room over the clouds, where they are laid in any. */
    private swellInfo(coordinates: ChunkCoordinates): Pick<ChunkInfo, 'swell'> {
        if (!this.swells || !isSkyway(this.zoneOf(coordinates)) || !this.onBand(coordinates)) return {};
        if (this.isFoot(coordinates) || !this.laneSidesOf(coordinates).length) return {};

        return { swell: layoutSwell(this.seed, coordinates, this.levelRoomsRound(coordinates)) };
    }

    /** How high the floor of the player's home stands, near the top of its hill (`design/homeHill.ts`); 0 in worlds with none. */
    get homeFloor(): number {
        return this.journey && !this.plan ? homeFloorOf(this.seed) : 0;
    }

    /** How far over its plan the floor of a room stands that lies level on the hill of home: of the house, or of a building among the others. */
    standsOnHill(coordinates: ChunkCoordinates): number {
        if (!this.homeFloor) return 0;
        if (isHomeRoom(coordinates)) return this.homeFloor;

        const end = this.homeAtEnd;
        if (end?.rooms.some((room) => room.x === coordinates.x && room.z === coordinates.z)) return end.height;
        return this.isHillBuilding(coordinates) ? buildingFloorOn(this.seed, coordinates) : 0;
    }

    /** The rooms at the end of the dream, from the gate of the patio to the front door, and how high on the hill they stand. */
    private get homeAtEnd(): LevelRooms | undefined {
        const { exit, exitFrom } = this.save;
        const home = this.homeFloor && exit && exitFrom && hallwayBetween(exitFrom, exit);
        if (!home) return undefined;
        return { rooms: home.rooms, height: hillBetween(this.seed, home.beyond, thresholdOf(home)) };
    }

    /** Whether a room is of a building among the villas, and no house or street. */
    private isHillBuilding(coordinates: ChunkCoordinates): boolean {
        return villaBuildingAt(this.seed, coordinates)?.zone === this.zoneOf(coordinates);
    }

    /** The slope of the hill of home across one of its streets, or a plot between them. */
    private hillInfo(coordinates: ChunkCoordinates, { archetype }: ChunkRecord): Pick<ChunkInfo, 'swell'> {
        if (!this.homeFloor || !isOnHomeHill(this.seed, coordinates) || this.isHome(coordinates)) return {};
        if (isHomeRoom(coordinates) || this.isHillBuilding(coordinates)) return {};

        const swell = homeHillSwell(this.seed, coordinates, {
            edition: this.journeyEdition,
            isTerraced: isHousePlot(archetype),
            home: this.homeAtEnd,
        });
        return swell ? { swell } : {};
    }

    /** How far the ways are lifted at a point over the clouds, in world metres. */
    private swellOver(point: Vec2): number {
        if (!this.swells) return 0;

        return swellHeight(this.seed, point, this.levelRoomsRound(chunkAt(...point, worldConfig.chunkSize)));
    }

    /** The rooms round a chunk whose floors keep the ways level: those at the foot of the sky, and by a hallway of home. */
    private levelRoomsRound({ x, z }: ChunkCoordinates): ChunkCoordinates[] {
        const byHallway = new Set(this.dreamDoors.map(({ beyond }) => chunkKey(beyond)));
        return swellOffsets
            .map(([dx, dz]) => ({ x: x + dx, z: z + dz }))
            .filter((room) => isSkyway(this.zoneOf(room)))
            .filter((room) => this.isFoot(room) || byHallway.has(chunkKey(room)));
    }

    /** The slope a tunnel goes down under dark water by, and how high that stands (`design/dips.ts`), where one does. */
    private dipInfo(coordinates: ChunkCoordinates): Pick<ChunkInfo, 'swell' | 'waterline'> {
        const dip = this.dipAt(coordinates);
        if (!dip) return {};

        const shapes = recordOf(sides, (side) => this.edge(edgeKey(coordinates, side)));
        return { swell: swellOfDip(dip, shapes), waterline: dip.waterline };
    }

    /** Whether dark water stands in a room, over a bed of its own (`design/floods.ts`) or in a tunnel that dips. */
    isFlooded(coordinates: ChunkCoordinates): boolean {
        const { flood, drowned } = this.chunk(coordinates);
        return flood !== undefined || drowned !== undefined || this.dipAt(coordinates) !== undefined;
    }

    /** How a room lies in a tunnel that dips: as its run was settled, or for one nobody has been near, as it would be. */
    dipAt(coordinates: ChunkCoordinates): Dip | undefined {
        const key = chunkKey(coordinates);
        const settled = this.save.dips?.[key];
        if (settled || this.isBuilt(coordinates)) return settled;

        return this.memoised(() => this.ruledDips(coordinates)?.get(key));
    }

    /** Settles the whole run of tunnels a room just built is the first of, its ways too, so that every room of it meets the next. */
    private settleDips(coordinates: ChunkCoordinates): void {
        const key = chunkKey(coordinates);
        if (this.save.dips?.[key]) return;

        const dips = this.memoised(() => this.ruledDips(coordinates, coordinates));
        if (!dips) return;

        const edges = [...dips.keys()].flatMap((room) => sides.map((side) => edgeKey(chunkOfKey(room), side)));
        for (const edge of edges) this.save.edges[edge] ??= this.edge(edge);
        this.save.dips = { ...this.save.dips, ...Object.fromEntries(dips) };
        this.dirty = true;
    }

    /** The dips of the run of tunnels a room is part of, by room, where it goes down under water; none of it built but `first`. */
    private ruledDips(coordinates: ChunkCoordinates, first?: ChunkCoordinates): ReadonlyMap<string, Dip> | undefined {
        if (this.plan || this.overrides.zone || this.chunk(coordinates).archetype !== dipConfig.room) return undefined;

        const isFirst = (room: ChunkCoordinates) => first !== undefined && chunkKey(room) === chunkKey(first);
        const run = tunnelRunAt(
            {
                throughOf: (room) => (this.isBuilt(room) && !isFirst(room) ? undefined : this.throughOf(room)),
                runsOn: (room, side) => this.edge(edgeKey(room, side)).kind !== 'door',
            },
            coordinates,
        );
        if (!run) return undefined;

        const [{ room }] = run;
        if (!run.every(({ room: each }) => metroDips(this.seed, each))) return undefined;

        const dips = layoutDips(
            run.map(({ ways }) => ways),
            hashUnit(this.seed, 'dip depth', room.x, room.z),
        );
        return new Map(run.map(({ room: each }, index) => [chunkKey(each), dips[index]]));
    }

    /** The two sides a level tunnel opens by, if it has one way through it and may go down under water. */
    private throughOf(coordinates: ChunkCoordinates): [Side, Side] | undefined {
        const { archetype, deadEnd, flood, drowned } = this.chunk(coordinates);
        if (archetype !== dipConfig.room || deadEnd || flood || drowned || this.save.dips?.[chunkKey(coordinates)])
            return undefined;

        const ways = sides.filter((side) => this.edge(edgeKey(coordinates, side)).kind !== 'wall');
        const [into, out] = ways;
        const isLevel = ways.every(
            (side) => this.elevation(neighborOf(coordinates, side)) === this.elevation(coordinates),
        );
        return ways.length === 2 && isLevel ? [into, out] : undefined;
    }

    /** Whether whatever is open to the sky lies on the ground, and the deep places under it. */
    private get keepsLevels(): boolean {
        return this.journey !== undefined && keepsLevels(this.journeyEdition);
    }

    /** Whether a hallway of the home crosses between two neighbouring chunks. */
    private isHallwayMouth(a: ChunkCoordinates, b: ChunkCoordinates): boolean {
        return this.hallways.mouths.has(edgeKey(a, sideToward(a, b)));
    }

    /** Whether only air lies between two rooms of the band, one of them over the clouds, as no lane crosses there. */
    private isOpenAir(a: ChunkCoordinates, b: ChunkCoordinates): boolean {
        if (!this.laned || ![a, b].some((chunk) => isSkyway(this.zoneOf(chunk)))) return false;
        if (![a, b].every((chunk) => this.onBand(chunk)) || [a, b].some((chunk) => this.isExit(chunk))) return false;
        if (this.isHallwayMouth(a, b)) return false;

        return this.laneCrossing(a, b) === undefined;
    }

    /** Whether a way over the clouds, or the slide down from one, may be seen in a chunk from far off. */
    carriesWay(coordinates: ChunkCoordinates): boolean {
        if (!isSkyway(this.zoneOf(coordinates)) || !this.onBand(coordinates)) return false;

        return (
            !this.laned ||
            this.isFoot(coordinates) ||
            this.laneSidesOf(coordinates).length > 0 ||
            this.slidesAt(coordinates).length > 0
        );
    }

    /** The sides a lane or a bridge between the lanes crosses a room over the clouds by. */
    private laneSidesOf(coordinates: ChunkCoordinates): Side[] {
        return this.sidesCrossed(coordinates, (neighbor) => this.laneCrossing(coordinates, neighbor));
    }

    /** The sides of a room towards a neighbour on the band that `crossingTo` finds a crossing to. */
    private sidesCrossed(
        coordinates: ChunkCoordinates,
        crossingTo: (neighbor: ChunkCoordinates) => SkyCrossing | undefined,
    ): Side[] {
        return sides.filter((side) => {
            const neighbor = neighborOf(coordinates, side);
            return this.onBand(neighbor) && crossingTo(neighbor) !== undefined;
        });
    }

    /** Whether a room over the clouds stands on the land, at the foot of the sky. */
    private isFoot(coordinates: ChunkCoordinates): boolean {
        return this.footAt(coordinates) !== undefined;
    }

    /** The rooms over the clouds, or at the foot of the sky, beside a chunk on the band. */
    private skyRoomsBeside(coordinates: ChunkCoordinates): ChunkCoordinates[] {
        return sides
            .filter((side) => !this.sealed(edgeKey(coordinates, side)))
            .map((side) => neighborOf(coordinates, side))
            .filter((neighbor) => isSkyway(this.zoneOf(neighbor)) && this.onBand(neighbor));
    }

    /** How far planning the journey moved the built floors of the band at a chunk (`WorldSave.rises`). */
    private riseAt(coordinates: ChunkCoordinates): number {
        const { rises } = this.save;
        const plan = this.journey;
        if (!rises || !plan) return 0;

        const place = placeOf(plan, coordinates);
        if (!place || place.deadEnd !== undefined) return 0;
        if (this.keepsLevels && isOpenFloor(this.zoneOf(coordinates))) return 0;

        if (this.laned && isSkyway(this.zoneOf(coordinates))) {
            const from = this.skyFrom(coordinates);
            const step = laneStepAt(place.along);
            // The ways set off from the ground, however far under or over it the walk had come before them.
            const isTheirs = (rise: Rise) => !this.comesToGround || rise.step || rise.aloft !== undefined;
            const lifts = (rise: Rise) => isTheirs(rise) && (rise.step ? step : from) >= (rise.aloft ?? rise.along);
            return rises.reduce((sum, rise) => (lifts(rise) ? sum + rise.by : sum), 0);
        }
        return rises.reduce((sum, rise) => (place.along >= rise.along ? sum + rise.by : sum), 0);
    }

    /**
     * How far along the band the stretch of rooms over the clouds that holds a room begins. Lanes keep one height the
     * whole of it, so a move of the floors lifts all of it or none.
     */
    private skyFrom(coordinates: ChunkCoordinates): number {
        return this.skyStretchOf(coordinates).from;
    }

    /** The stretch of rooms over the clouds that holds a room. */
    private skyStretchOf(coordinates: ChunkCoordinates): SkyStretch {
        const known = this.skyStretches.get(chunkKey(coordinates));
        if (known) return known;

        const rooms = [coordinates];
        const seen = new Set([chunkKey(coordinates)]);
        for (const room of rooms)
            for (const beside of this.skyRoomsBeside(room)) {
                if (seen.has(chunkKey(beside))) continue;
                seen.add(chunkKey(beside));
                rooms.push(beside);
            }
        const plan = this.journey;
        const stretch: SkyStretch = {
            rooms,
            from: Math.min(...rooms.map((room) => (plan && placeOf(plan, room)?.along) ?? 0)),
        };
        for (const key of seen) this.skyStretches.set(key, stretch);
        return stretch;
    }

    /** Forgets what was worked out about the lie of the land, once zones or floors changed. */
    private forgetGround(): void {
        this.kept = undefined;
        this.landOnBand.clear();
        this.feet.clear();
        this.slides.clear();
        this.underSky.clear();
        this.underLand = undefined;
        this.openFloors.clear();
        this.besideDeep.clear();
        this.levelsAhead.clear();
        this.groundPulls.clear();
        this.skyStretches.clear();
        this.skyWalk = undefined;
        this.seaLevels.clear();
        this.waysDown.clear();
        this.wildness.clear();
        this.shoresBy.clear();
        this.aloftInland.clear();
        this.causeways.clear();
    }

    private isLandOnBand(plan: JourneyPlan, chunk: ChunkCoordinates): boolean {
        const key = chunkKey(chunk);
        let land = this.landOnBand.get(key);
        if (land === undefined) {
            const place = placeOf(plan, chunk);
            land = !!place && place.deadEnd === undefined && isLand(this.zoneOf(chunk));
            this.landOnBand.set(key, land);
        }
        return land;
    }

    /** The span of levels inside every one of `windows`, or undefined where they share none. */
    private meet(windows: ([number, number] | undefined)[]): [number, number] | undefined {
        let [lowest, highest] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
        for (const window of windows) {
            if (!window) continue;
            lowest = Math.max(lowest, window[0]);
            highest = Math.min(highest, window[1]);
        }
        return lowest <= highest ? [lowest, highest] : undefined;
    }

    /**
     * The level of a built room in a dead end: all on one floor with the room its door opens from, or the
     * storey nearest the ground at its door, so nothing in it climbs or falls and it is walked to its end.
     */
    private deadEndLevel(coordinates: ChunkCoordinates): number | undefined {
        const plan = this.journey;
        const index = plan && placeOf(plan, coordinates)?.deadEnd;
        if (!plan || index === undefined) return undefined;

        const { from, entrance } = plan.deadEnds[index];
        if (!isLand(this.zoneOf(from))) return this.elevation(from);
        const [start, end] = edgeSegment(...chunksOfEdge(entrance));
        const ground = landHeight(this.seed, midpoint(start, end));
        return Math.round(ground / elevationConfig.storey) * elevationConfig.storey;
    }

    /**
     * The level a chunk must take to keep a visited neighbour's plan, as when the rules change after a
     * visit: where a committed neighbour opens onto it through a saved edge and `level` would not meet it.
     * Beside open ground, the storey nearest the ground at the edge; beside a built floor, that floor,
     * unless the neighbour climbs to `level` or descends to it.
     */
    private committedLevel(coordinates: ChunkCoordinates, level: number): number | undefined {
        const { maximumRise, groundReach, storey } = elevationConfig;
        for (const side of sides) {
            const neighbor = neighborOf(coordinates, side);
            const record = this.save.chunks[chunkKey(neighbor)];
            const saved = this.save.edges[edgeKey(coordinates, side)];
            if (!record || !saved || saved.kind === 'wall') continue;

            if (isLand(record.zone)) {
                const [from, to] = edgeSegment(coordinates, neighbor);
                const ground = this.landAt(midpoint(from, to));
                if (Math.abs(ground - level) > groundReach) return Math.round(ground / storey) * storey;
                continue;
            }
            const theirs = record.elevation ?? 0;
            const rise = level - theirs;
            const drops = archetypes[record.archetype].descender?.drops;
            const met =
                Math.abs(rise) < 0.05 ||
                (rise > 0 && rise <= maximumRise && climbsIn(record.archetype, record.zone)) ||
                (drops !== undefined && -rise > drops[0] - 0.05 && -rise < drops[1] + 0.05);
            if (!met) return theirs;
        }
        return undefined;
    }

    /**
     * Whether a built chunk at `elevation` stands below a neighbour's floor, or the ground beside it, by
     * more than it can meet on the level and no more than a room can climb.
     */
    private liesBelowNeighbor(coordinates: ChunkCoordinates, elevation: number): boolean {
        const zone = this.zoneOf(coordinates);
        if (isLand(zone)) return false;
        const { maximumRise, groundReach } = elevationConfig;
        return sides.some((side) => {
            const neighbor = neighborOf(coordinates, side);
            if (this.sealed(edgeKey(coordinates, side))) return false;
            if (this.laned && isSkyway(zone) && !this.laneCrossing(coordinates, neighbor)) return false;
            if (backOntoBlock(this.seed, [zone, this.zoneOf(neighbor)], [coordinates, neighbor])) return false;
            if (zone === 'metro' && this.zoneOf(neighbor) === zone && keepsToLine(this.seed, coordinates)) return false;
            if (zone === 'airport' && this.zoneOf(neighbor) === zone && isOnField(this.seed, coordinates)) return false;
            if (isLand(this.zoneOf(neighbor))) {
                const [from, to] = edgeSegment(coordinates, neighbor);
                const rise = landHeight(this.seed, midpoint(from, to)) - elevation;
                return rise > groundReach && rise <= maximumRise;
            }
            const rise = this.elevation(neighbor) - elevation;
            return rise > 0.05 && rise <= maximumRise;
        });
    }

    private proceduralEdge(key: string): EdgeShape {
        const home = this.bedroomEdge(key) ?? this.hallwayEdge(key) ?? this.lockEdge(key);
        if (home) return home;

        const estate = this.estateEdge(key);
        if (estate === 'shut') return { kind: 'wall' };
        if (estate === 'rails') return this.tunnelMouth();
        const shore = this.shoreEdge(key);
        if (shore)
            return estate && shore.kind !== 'wall' ? this.roadOut(key, new SeededRandom(hash(this.seed, key))) : shore;
        if (this.sealed(key)) return { kind: 'wall' };
        const [a, b] = chunksOfEdge(key);
        const crossing = this.crossing(a, b);
        if (!crossing) return { kind: 'wall' };

        if (crossing.sunk) return sunkDoor();
        const random = new SeededRandom(hash(this.seed, key, 'edge'));
        const [one, other] = [this.causewayAt(a), this.causewayAt(b)];
        if (one?.isOut && other?.isOut) return { kind: 'open' };
        if (one?.isOut || other?.isOut)
            return this.shapeEdge('wide', random, causewayConfig.gateWidth, worldConfig.chunkSize / 2);
        const pinned = this.plan?.edges[key];
        if (pinned) return typeof pinned === 'string' ? this.shapeEdge(pinned, random) : pinned;
        const plan = this.journey;
        const line = this.skyLine(key, crossing);
        if (line === false) return { kind: 'wall' };
        // A dead end's door is as narrow as doors come: easy to pass by.
        if (plan?.entrances.has(key)) return this.shapeEdge('door', random, openingConfig.door.widthRange[0]);

        const isEndless = this.isByEndlessRoom(a, b);
        const odds = isEndless ? endlessEdges : this.edgeOdds(this.chunk(a).zone, this.chunk(b).zone, [a, b]);
        const [placeA, placeB] = plan ? [placeOf(plan, a), placeOf(plan, b)] : [];
        if (line) return this.shapeEdge(random.weighted({ ...odds, wall: 0 }), random);

        const inDeadEnd = placeA?.deadEnd !== undefined && placeA.deadEnd === placeB?.deadEnd;
        const onTheWay =
            !!placeA &&
            !!placeB &&
            placeA.deadEnd === undefined &&
            placeB.deadEnd === undefined &&
            forwardness(this.seed, a, b) > 0.7;
        // A room that climbs to its neighbour never turns its back on it, where the zones meet at all: its
        // stair leads somewhere. Nor does a dead end wall itself off halfway; and on the band, walls across
        // the way on are rarer, so there are many ways forward.
        const run = this.runEdge([a, b], random);
        if (run && !(run.kind === 'wall' && (crossing.raised || inDeadEnd))) return run;

        const [zoneA, zoneB] = [this.chunk(a).zone, this.chunk(b).zone];
        // A stair needs its doorway where it can come up to it, so a plan holds only on the level.
        const isLevel = !crossing.raised && !inDeadEnd;
        const way = zoneA === zoneB && isLevel ? wayBetween(this.seed, zoneA, [a, b]) : undefined;
        const asPlanned: EdgeOdds = way?.odds ?? odds;
        const rules =
            (crossing.raised || inDeadEnd || railwayEdge(this.seed, [a, b])) && this.mayOpen(a, b)
                ? { ...odds, wall: 0 }
                : onTheWay
                  ? { ...asPlanned, wall: (asPlanned.wall ?? 0) * journeyConfig.forwardWalls }
                  : asPlanned;
        const drawn = random.weighted(rules);
        // The light next door never comes into a dark hall by an open side.
        const isKeptDark = [a, b].some((chunk) => isDarkHall(this.chunk(chunk).archetype));
        const kind = isKeptDark && drawn !== 'wall' ? 'door' : drawn;
        if (estate === 'door') return this.shapeEdge('door', random);
        // A street that joins up with the others leads on wherever the walk may.
        if (estate && (kind !== 'wall' || this.streetLeadsOn(a, b))) return this.roadOut(key, random);
        const neverWalled = [a, b].some((chunk) => (chunk.x === 0 && chunk.z === 0) || this.isExit(chunk));
        const centred = zoneA === zoneB ? zones[zoneA].centredDoorWidth : undefined;
        if (kind === 'door' && centred !== undefined)
            return this.shapeEdge(kind, random, centred, worldConfig.chunkSize / 2);

        const opened = neverWalled && kind === 'wall' ? 'wide' : kind;
        if (isEndless) return this.shapeEdge(opened, random, endlessGateWidth);

        return this.shapeEdge(opened, random, way && widthFor(way, opened), way?.middle);
    }

    /**
     * An edge within a run of a hotel's corridors or lobbies (`design/hotelRuns.ts`), or within a hall of the mainframe
     * (`design/longAisles.ts`), along a line of the metro, or in a preview of the hall of the lion, or undefined for any other.
     */
    private runEdge(chunks: [ChunkCoordinates, ChunkCoordinates], random: SeededRandom): EdgeShape | undefined {
        if (chunks.some((chunk) => this.isExit(chunk))) return undefined;
        const [one, other] = chunks.map((chunk) => this.wayOutIn(chunk));
        // A wood, a town or a nave that leads out to the cliff is one place, however many rooms of it there are.
        if (one && one === other) return { kind: 'open' };
        if (this.overrides.archetype === causewayRoom) return { kind: chunks[0].x === chunks[1].x ? 'open' : 'wall' };
        if (this.overrides.archetype === 'lionHall') {
            const [from, to] = chunks;
            const isWithin = blockOnGrid(from, greatHallRooms).within.includes(edgeKey(from, sideToward(from, to)));
            return isWithin ? { kind: 'open' } : undefined;
        }
        if (chunks.every((chunk) => this.chunk(chunk).zone === 'mainframe'))
            return isOneHall(this.seed, chunks) ? { kind: 'open' } : undefined;
        if (chunks.every((chunk) => this.chunk(chunk).zone === 'metro')) return this.metroEdge(chunks, random);
        if (chunks.every((chunk) => this.chunk(chunk).zone === 'viaduct')) {
            const level = this.elevation(chunks[0]) === this.elevation(chunks[1]);
            const way = level ? viaductWay(this.seed, chunks) : undefined;
            return way && { kind: way === 'through' ? 'open' : 'wall' };
        }
        if (chunks.every((chunk) => this.chunk(chunk).zone === 'airport')) {
            const isLevel = this.elevation(chunks[0]) === this.elevation(chunks[1]);
            const way = isLevel ? airportWay(this.seed, chunks) : undefined;
            const [door] = chunks.flatMap(
                (coordinates) =>
                    bridgeDoorOf({ worldSeed: this.seed, coordinates, record: this.chunk(coordinates) }) ?? [],
            );
            if (way === 'glass' && door !== undefined) return this.shapeEdge('door', random, 1.5, door);
            return way && this.shapeEdge(random.weighted(airportConfig.ways[way]), random);
        }
        if (chunks.every((chunk) => this.chunk(chunk).zone === 'mall')) {
            const isLevel = this.elevation(chunks[0]) === this.elevation(chunks[1]);
            const way = isLevel ? mallWay(this.seed, chunks) : undefined;
            if (!way) return undefined;

            // A stair on the line of the concourse stands behind a wall of its own, since the galleries stop short of it.
            if (way === 'along' && !chunks.every((chunk) => isConcourse(this.chunk(chunk).archetype)))
                return this.shapeEdge('wide', random, 6, worldConfig.chunkSize / 2);

            const kind = random.weighted(mallConfig.ways[way]);
            return way === 'front' || way === 'store'
                ? this.shapeEdge(
                      kind,
                      random,
                      mallConfig.entrance.width,
                      entranceAt(this.seed, edgeKey(chunks[0], sideToward(...chunks))),
                  )
                : this.shapeEdge(kind, random);
        }
        if (chunks.some((chunk) => this.chunk(chunk).zone !== 'hotel')) return undefined;

        const way = hotelRunWay(this.seed, chunks);
        if (!way) return undefined;
        if (way === 'open') return { kind: 'open' };
        if (way === 'through')
            return this.shapeEdge('wide', random, hotelRunConfig.wayWidth, worldConfig.chunkSize / 2);

        return this.shapeEdge(random.weighted(hotelRunConfig.beside), random);
    }

    /**
     * An edge between two rooms of one floor of the metro (`design/metroLines.ts`): nothing where a line runs on through it, a door
     * out of the side of a tunnel or a wall. Undefined where the floors differ, or the two lie apart.
     */
    private metroEdge([a, b]: [ChunkCoordinates, ChunkCoordinates], random: SeededRandom): EdgeShape | undefined {
        const way = this.elevation(a) === this.elevation(b) ? metroWay(this.seed, [a, b]) : undefined;
        if (!way) return undefined;
        if (way === 'through') return { kind: 'open' };
        // Nobody cut a door into a tunnel under water.
        if ((way === 'tunnel' || way === 'walk') && metroDips(this.seed, a)) return { kind: 'wall' };

        return this.shapeEdge(random.weighted(metroLineConfig.beside[way]), random);
    }

    /**
     * Whether an edge of a room over the clouds is open, as the ways there run on in lines (`skyLines.ts`):
     * where either room chose it, a bridge joins two lines, or the exit stands beyond it. Undefined for any other edge.
     */
    private skyLine(key: string, crossing: Crossing): boolean | undefined {
        if (!skyLinesOf(this.journeyEdition)) return undefined;

        const chunks = chunksOfEdge(key);
        const aloft = chunks.filter((chunk) => isSkyway(this.zoneOf(chunk)));
        // No blind way leads off the ways over the clouds: the sky holds no wall to hide its door in.
        if (this.journey?.entrances.has(key) && aloft.some((chunk) => this.onBand(chunk))) return false;
        if (!aloft.length || chunks.some((chunk) => this.journey && !this.onBand(chunk))) return undefined;
        if (chunks.some((chunk) => this.isExit(chunk))) return true;
        if (this.laned) return this.mayOpen(...chunks) && this.laneCrossing(...chunks) !== undefined;
        if (aloft.length === 2 && !crossing.raised && bridgesLines(this.seed, key)) return true;

        return aloft.some((chunk) => this.skyWaysOf(chunk).some((side) => edgeKey(chunk, side) === key));
    }

    /** The sides a room over the clouds opens on: the best way on, and the best way back. */
    private skyWaysOf(coordinates: ChunkCoordinates): Side[] {
        const choices = sides.flatMap((side) => {
            const neighbor = neighborOf(coordinates, side);
            if (this.journey && !this.onBand(neighbor)) return [];
            if (this.sealed(edgeKey(coordinates, side))) return [];

            const crossing = this.crossing(coordinates, neighbor);
            if (!crossing || !this.mayOpen(coordinates, neighbor)) return [];

            return [{ side, rise: this.elevation(neighbor) - this.elevation(coordinates) }];
        });
        const { x, z } = coordinates;
        return skyWaysFrom(
            choices,
            this.journey ? headingAt(this.seed, { x: x + 0.5, z: z + 0.5 }) : skyLineConfig.aimless,
        );
    }

    /** Whether a chunk lies on the journey's band, rather than beyond it or down one of its dead ends. */
    private onBand(coordinates: ChunkCoordinates): boolean {
        const place = this.journey && placeOf(this.journey, coordinates);
        return !!place && place.deadEnd === undefined;
    }

    /**
     * An edge of the bedroom, where it stands at its place: its door on the side the world lies, walls on
     * every other. Undefined for any other edge, and where the origin holds something else, as in a world
     * first played before there was a bedroom.
     */
    private bedroomEdge(key: string): EdgeShape | undefined {
        const { chunk, door } = bedroomConfig;
        const touches = chunksOfEdge(key).some((each) => each.x === chunk.x && each.z === chunk.z);
        if (!touches || this.chunk(chunk).archetype !== 'bedroom') return undefined;
        if (key !== edgeKey(chunk, door.side)) return { kind: 'wall' };

        const [start, end] = door.span;
        return { kind: 'door', start, end };
    }

    /**
     * Same-zone edges follow the zone and its quarters, or its street grid, hand-designed pairs their design. Related zones meet as their
     * enclosures allow; unrelated ones through a door or not at all, unless the world frays there.
     */
    private edgeOdds(a: ZoneId, b: ZoneId, chunks: [ChunkCoordinates, ChunkCoordinates]): EdgeOdds {
        if (a === b)
            return (
                streetEdgeOdds(this.seed, a, chunks) ??
                blockEdgeOdds(this.seed, a, chunks) ??
                estateEdgeOdds(this.seed, a, chunks) ??
                quarterEdgeOdds(a, zones[a].edges, sameWing(this.seed, ...chunks))
            );

        const designed = waysBetween(a, b, this.journeyEdition) ?? edgeOverrides[zonePairKey(a, b)];
        if (designed) return designed;

        const enclosures = enclosuresOf(a, b);
        if (kinship(a, b) !== 'foreign') {
            const kin = enclosureEdgeRules[enclosures];
            return laysCirculation(this.journeyEdition) ? thresholdOdds(a, b, kin) : kin;
        }

        const strangeness = Math.max(...chunks.map((chunk) => chunkStrangeness(this.seed, chunk)));
        const surreal = strangeness >= transitionConfig.surrealFrom;
        const { walled } = transitionConfig;
        const isWalledIn =
            climatesOf(this.journeyEdition) === 'passages' && [a, b].some((zone) => walled.zones.includes(zone));
        if (!surreal && isWalledIn && enclosures === 'outdoor') return walled.edges;

        return (surreal ? transitionConfig.surrealEdges : transitionConfig.foreignEdges)[enclosures];
    }

    private shapeEdge(kind: EdgeKind, random: SeededRandom, fixedWidth?: number, middleAt?: number): EdgeShape {
        if (kind === 'wall' || kind === 'open') return { kind };

        const size = worldConfig.chunkSize;
        const { widthRange, sideMargin } = openingConfig[kind];
        const width = fixedWidth ?? random.range(widthRange[0], widthRange[1]);
        if (middleAt !== undefined) {
            const start = toCentimetres(fittingMiddle(middleAt, width, sideMargin) - width / 2);
            return { kind, start, end: toCentimetres(start + width) };
        }

        const thirds = [size * 0.25, size * 0.5, size * 0.75];
        const middle =
            kind === 'wide' || !random.chance(0.6)
                ? random.range(sideMargin + width / 2, size - sideMargin - width / 2)
                : random.pick(thirds);
        const start = toCentimetres(clamp(middle - width / 2, sideMargin, size - sideMargin - width));
        return { kind, start, end: toCentimetres(start + width) };
    }
}
