import type { ChunkInfo } from '../types/chunk';
import { sides } from '../types/world';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { tallnessOf } from './moodBends';

/**
 * How high the walls round a court stand, in metres, by the kind of building it lies in the middle of; the rest stand as high
 * as their zone's. A chunk far off is drawn with the same ones as when it is built, or its walls would jump as they come near.
 */
const courtWalls: RoomOdds = {
    openDeck: 16.1,
    clubYard: 12,
    gardenDepartment: 9,
    stormChannel: 12,
    paperDrift: 14.4,
    lakeCourt: 14.6,
    skyCourt: 13.2,
    cloisterGarth: 15.5,
    poolCourt: 10.4,
    parterre: 10.8,
    courtPiece: 7.6,
    deskCourt: 14.4,
    springCourt: 9.6,
};

/**
 * How high a room whose recipe raises its ceiling stands, in metres, or halfway between the heights it may stand at. It is drawn
 * so high from afar: the built room raises its own.
 */
const raisedRooms: RoomOdds = {
    // spa
    tiledWave: 8,
    balconyBaths: 13.5,
    undercroftBaths: 5.8,
    // service
    laundry: 4.8,
    changingHall: 8.6,
    airPlant: 7,
    boilerRoom: 8,
    towelStore: 7.4,
    pumpHall: 5.4,
    lockRoom: 7.8,
    metroFloodRoom: 7.8,
    // metro
    metroDepot: 6.1,
    // nightPools
    aquarium: 11,
    drownedStair: 10.5,
    // sauna
    lakeSauna: 4.4,
    birchBath: 5.6,
    roundSauna: 6.4,
    smokeSauna: 4.2,
    emberMound: 8.2,
    // office
    cabinetSteps: 8.1,
    watchedOffice: 10.4,
    recordsHall: 9,
    typingPool: 5.5,
    atrium: 11,
    moveOut: 9.4,
    mailroom: 4.6,
    // hotel
    conventHall: 7.8,
    friarsCorridor: 4.1,
    penthouse: 6.2,
    wellOfDoors: 25,
    diningRoom: 4.8,
    barLounge: 5.6,
    conservatory: 6.8,
    linenStore: 6.6,
    lobby: 6,
    hotelLiftLobby: 4.8,
    receptionEchoes: 7.4,
    hotelFloors: 14,
    endlessLobby: 4.4,
    grandReception: 7.4,
    floorOverhead: 4.6,
    doorRoom: 4.8,
    dormitory: 8.4,
    // palace
    mirrorGallery: 10.8,
    crownOfLight: 13,
    lionHall: 14,
    // brutalist
    abyss: 12,
    tribune: 11.1,
    hangingZiggurat: 15.5,
    bridgeShaft: 30,
    // parking
    parkingTunnel: 4.3,
    carTower: 21.1,
    rooftopDeck: 5.6,
    // arcade
    pinballTable: 7.2,
    clawPit: 7.2,
    // sewer
    flightSewer: 9.1,
    chandelierHall: 7.7,
    outfallGrille: 7,
    sewerChannel: 7,
    thousandMouths: 13,
    stormCistern: 16,
    weirGallery: 7,
    underTheBath: 9.6,
    siphonChamber: 6.5,
    eggJunction: 6.4,
    sewerJunction: 10.5,
    // metro
    metroPlatform: 6.7,
    metroStairLobby: 9.3,
    // amberHalls
    steppedAtrium: 22,
    // poolrooms
    competitionHall: 7,
    divingWell: 27,
    dreamSteps: 7.2,
    cubicleBath: 6.5,
    diveHall: 9,
    slideHall: 8,
    // cave
    fallenRoof: 12.7,
    sinkhole: 11.1,
    greatPillar: 10.6,
    cavern: 11.4,
    batDome: 12.3,
    piercedRoof: 10.8,
    riverFall: 13.6,
    // megastructure
    frontDoorWell: 44,
    roofedStreet: 44,
    steppedStreet: 34.5,
    canyonOfLights: 56,
    deckOverTheDrop: 44,
    stairLattice: 37,
    pillarHomes: 44,
    roomInTheWall: 35,
    shaftPlatform: 50,
    voidCrossing: 41,
    slabSquare: 44,
    archChasm: 46,
    spireWell: 65,
    rooftopSea: 42,
    slabStair: 34,
    coolingTower: 43,
    lightWell: 59,
    monolithStreet: 46,
    slabGallery: 32,
    flatOverTheDrop: 44,
    greatPendulum: 44,
    // mainframe
    rackTower: 44,
    rackChasm: 42,
    longAisles: 8.6,
    memoryRoom: 7.6,
    // furnitureStore
    childrensDepartment: 7.6,
    lampForest: 7.4,
    warehouse: 9.6,
    stackedShowrooms: 13.1,
    mattressHall: 8,
    textileHall: 6.6,
    // cathedral
    bellTower: 26.5,
    crossing: 26.2,
    labyrinthFloor: 26,
    stoneCrown: 27,
    basilicaNave: 16.4,
    domedCrossing: 13,
    frescoGallery: 9.8,
    rooflessChoir: 11.4,
    fallenCrypt: 6.7,
    // celestial
    spireStair: 34.5,
    // catacombs
    ossuaryChapel: 5.7,
    bellWell: 5.6,
    waxHill: 6.6,
    effigyHall: 5.3,
    boneTree: 7.4,
    standingDead: 5.6,
    columbarium: 25,
    lateSupper: 5.6,
    // hell
    infernoHall: 15.3,
    // club
    clubArena: 11.5,
    clubCages: 7.5,
    clubWarehouse: 10,
    clubLaserHall: 10,
    clubPowerStation: 13.5,
    clubFusedHall: 9,
    clubPodiums: 10,
    fallenMirrorBall: 10,
    clubMainRoom: 10,
    // school
    campusQuad: 6.5,
    examHall: 7,
    lockerCorridor: 5.2,
    infantsClassroom: 5,
    dinnerHall: 7,
    chairWhirl: 12,
    assemblyHall: 8.2,
    lectureTheatre: 6.8,
    sportsHall: 9.5,
    lectureAmphitheatre: 6.6,
    greatHall: 11.2,
    artRoom: 4.8,
    // gallery
    greatCanvas: 9.5,
    rotunda: 10,
    pyramidHall: 8,
    museumLibrary: 9.4,
    concreteTank: 7.5,
    museumAtrium: 10.5,
    turbineHall: 18,
    gildedGallery: 11.1,
    installationHall: 9,
    stoneHall: 9.6,
    brickGallery: 8,
    sculptureSteps: 8,
    castCourt: 9,
    longGallery: 11.1,
    sculptureHall: 11.4,
    sculptureCourt: 13,
    peaMonument: 9.2,
    endlessPiano: 10,
    roomToScale: 13,
    politeColumns: 6.5,
    columnsOfLight: 6.4,
    // works
    machineShaft: 28,
    smelter: 16,
    // flats
    closeStair: 8.1,
    // houses
    houseStairs: 8.1,
    openToSky: 5.5,
    everyStair: 5.3,
    sharedLoft: 6.4,
};

/** How high `room` raises its ceiling, in metres, or undefined where it leaves that as its zone has it. */
export const raisedHeightOf = (room: ArchetypeId): number | undefined => raisedRooms[room];

/** The least a room rises over the highest floor there is a way out to. */
const leastStorey = 3.2;

/** The rooms that rise less over the highest way out than their zone's ceiling, by how much they do. */
const lowOverWays: RoomOdds = { rockfall: 4, slagFall: 4 };

/**
 * How high a room stands over its floor before its recipe raises it: its zone's ceiling, or under the sky the fronts round it,
 * and more where its mood has hold of it (`moodBends.ts`). Openings go by the zone's own, as both rooms beside one know that.
 */
export const standingHeight = ({ record, zone }: Pick<ChunkInfo, 'record' | 'zone'>): number =>
    (courtWalls[record.archetype] ?? zone.ceilingHeight) * tallnessOf(record, zone.enclosure === 'outdoor');

/**
 * How high a room stands as seen from afar: as its recipe raises it, and a storey over the highest floor it climbs to. What the
 * plan alone tells of it, so a tower does not shoot up out of a low roof when it is built.
 */
export const heightFromAfar = (info: ChunkInfo): number => {
    const own = standingHeight(info);
    if (info.zone.enclosure === 'outdoor') return own;

    const climbs = sides.map((side) => (info.edges[side].shape.kind === 'wall' ? 0 : info.edges[side].level));
    const highest = Math.max(...climbs);
    const over = lowOverWays[info.record.archetype] ?? Math.max(info.zone.ceilingHeight, leastStorey);
    const climbed = highest > 0.05 ? highest + over : 0;
    return Math.max(own, raisedRooms[info.record.archetype] ?? 0, climbed);
};
