import type { ChunkContext } from '../../construction/ChunkContext';
import {
    type Crags,
    type CrownPlanting,
    plantCrags,
    raiseCrags,
    standsInCrags,
} from '../../construction/elements/crags';
import { buildUnmelded } from '../../construction/elements/hewn';
import { rollGround } from '../../construction/elements/relief';
import { shapeRoom } from '../../construction/elements/roomShape';
import { raiseWallOrder } from '../../construction/elements/wallOrders';
import { typedEntries, typedKeys } from '../../shared/objects';
import type { ZoneId } from '../../types/world';
import { letRuinIn } from '../churchRuin';
import { raiseDais } from '../daises';
import { dressRoom, letBeastIn } from '../dressing';
import { coverGround } from '../groundCover';
import { leaveThingsBehind } from '../leftBehind';
import { overgrowRoom } from '../overgrowth';
import { surrealRoomOdds } from '../strangeness';
import { standTurnedCrowd } from '../turnedCrowd';
import { zones } from '../zones';
import { airportArchetypes } from './airport';
import { airportDepartureArchetypes } from './airportDepartures';
import { alleyArchetypes } from './alley';
import { amberHallArchetypes } from './amberHalls';
import { aquariumArchetypes } from './aquarium';
import { arcadeArchetypes } from './arcade';
import type { Archetype, Descender } from './archetype';
import { backyardArchetypes } from './backyards';
import { balloonFieldArchetypes } from './balloonField';
import { bareHouseArchetypes } from './bareHouses';
import { basilicaArchetypes } from './basilica';
import { bedroomArchetypes } from './bedroom';
import { bellWellArchetypes } from './bellWell';
import { betweenLandArchetypes } from './betweenLands';
import { betweenRoomArchetypes } from './betweenRooms';
import { birchBathArchetypes } from './birchBath';
import { boneTreeArchetypes } from './boneTree';
import { boringMachineArchetypes } from './boringMachine';
import { brokenHaloArchetypes } from './brokenHalo';
import { brutalistArchetypes } from './brutalist';
import { buriedChurchArchetypes } from './buriedChurch';
import { burrowArchetypes, mainframeBurrows } from './burrows';
import { canyonArchetypes } from './canyon';
import { canyonFallArchetypes } from './canyonFalls';
import { canyonWayArchetypes } from './canyonWays';
import { carTowerArchetypes } from './carTower';
import { catacombsArchetypes } from './catacombs';
import { cathedralArchetypes } from './cathedral';
import { cathedralFallenArchetypes } from './cathedralFallen';
import { caveArchetypes } from './cave';
import { caveFallArchetypes } from './caveFalls';
import { celestialArchetypes } from './celestial';
import { cemeteryArchetypes } from './cemetery';
import { chairWhirlArchetypes } from './chairWhirl';
import { chessHallArchetypes } from './chessHall';
import { clawPitArchetypes } from './clawPit';
import { cliffArrivalArchetypes } from './cliffArrivals';
import { cliffTerraceArchetypes } from './cliffTerraces';
import { cloudLighthouseArchetypes } from './cloudLighthouse';
import { clubArchetypes } from './club';
import { colossusFeetArchetypes } from './colossusFeet';
import { concreteAndNeon } from './concreteAndNeon';
import { conventCourtArchetypes, conventRoomArchetypes } from './conventRooms';
import { cornAirlinerArchetypes } from './cornAirliner';
import { cornfieldArchetypes } from './cornfield';
import { courtArchetypes } from './courts';
import { cutGroundArchetypes } from './cutGrounds';
import { desertArchetypes } from './desert';
import { divingWellArchetypes } from './divingTower';
import { downsArchetypes } from './downs';
import { downsLandformArchetypes } from './downsLandforms';
import { drownedVillageArchetypes } from './drownedVillage';
import { emberMoundArchetypes } from './emberMound';
import { emptyHouseArchetypes } from './emptyHouses';
import { estateAvenueArchetypes } from './estateAvenue';
import { estateHouseArchetypes } from './estateHouses';
import { estateRailwayArchetypes } from './estateRailway';
import { exitArchetypes } from './exit';
import { fairArchetypes } from './fair';
import { addCoasterLine, fairWonderArchetypes } from './fairWonders';
import { fallenBellArchetypes } from './fallenBell';
import { fallenMirrorBallArchetypes } from './fallenMirrorBall';
import { fallenWingsArchetypes } from './fallenWings';
import { fanShaftArchetypes } from './fanShaft';
import { fieldArchetypes } from './field';
import { flatShopArchetypes } from './flatShops';
import { flatArchetypes } from './flats';
import { foldedStreetArchetypes } from './foldedStreet';
import { forestArchetypes } from './forest';
import { forestWildArchetypes } from './forestWilds';
import { furnitureStoreArchetypes } from './furnitureStore';
import { galleryArchetypes } from './gallery';
import { galleryAbsurdArchetypes } from './galleryAbsurd';
import { galleryCourtArchetypes } from './galleryCourts';
import { galleryExtraArchetypes } from './galleryExtra';
import { galleryFrameArchetypes } from './galleryFrames';
import { galleryHallArchetypes } from './galleryHalls';
import { galleryIndustrialArchetypes } from './galleryIndustrial';
import { galleryLightArchetypes } from './galleryLights';
import { galleryMirrorArchetypes } from './galleryMirrors';
import { galleryModernArchetypes } from './galleryModern';
import { galleryPatternArchetypes } from './galleryPatterns';
import { galleryTunnelArchetypes } from './galleryTunnels';
import { galleryTurbineArchetypes } from './galleryTurbine';
import { galleryUpendedArchetypes } from './galleryUpended';
import { galleryVaultArchetypes } from './galleryVaults';
import { gasworksArchetypes } from './gasworks';
import { ghostParkArchetypes } from './ghostPark';
import { giantFlowersArchetypes } from './giantFlowers';
import { grandStepArchetypes } from './grandSteps';
import { greatHarpArchetypes } from './greatHarp';
import { greatPendulumArchetypes } from './greatPendulum';
import { greatScalesArchetypes } from './greatScales';
import { hallRideArchetypes } from './hallRides';
import { hangingZigguratArchetypes } from './hangingZiggurat';
import { heavenFieldArchetypes } from './heavenFields';
import { heavenLandformArchetypes } from './heavenLandforms';
import { hellArchetypes } from './hell';
import { hellCirclesArchetypes } from './hellCircles';
import { hellMouthArchetypes } from './hellMouth';
import { hillEstateArchetypes } from './hillEstate';
import { hologramCarpArchetypes } from './hologramCarp';
import { homeHallwayArchetypes } from './homeHallway';
import { hotelArchetypes } from './hotel';
import { hotelFloorArchetypes } from './hotelFloors';
import { hotelWashroomArchetypes } from './hotelWashroom';
import { hotelWayArchetypes } from './hotelWays';
import { hotelWellArchetypes } from './hotelWell';
import { houseArchetypes } from './house';
import { japaneseGardenArchetypes } from './japaneseGarden';
import { kiteMeadowArchetypes } from './kiteMeadow';
import { lateSupperArchetypes } from './lateSupper';
import { leftGroundArchetypes } from './leftGrounds';
import { climbToRaisedOpenings, levelArchetypes } from './levels';
import { leviathanArchetypes } from './leviathan';
import { liftArchetypes } from './liftRooms';
import { lightSeamArchetypes } from './lightSeam';
import { lionHallArchetypes } from './lionHall';
import { mainframeArchetypes } from './mainframe';
import { mainframeDepths } from './mainframeDepths';
import { mallArchetypes } from './mall';
import { mallShopArchetypes } from './mallShops';
import { megablockArchetypes } from './megablock';
import { megablockCourt } from './megablockCourt';
import { megablockHeights } from './megablockHeights';
import { megablockLanes } from './megablockLanes';
import { megablockPlaza } from './megablockPlaza';
import { megablockSquares } from './megablockSquares';
import { megablockStacks } from './megablockStacks';
import { megastructureArchetypes } from './megastructure';
import { megastructureEndlessArchetypes } from './megastructureEndless';
import { megastructureHomes } from './megastructureHomes';
import { megastructureStreets } from './megastructureStreets';
import { metroArchetypes } from './metro';
import { metroDepotArchetypes } from './metroDepot';
import { metroRoomArchetypes } from './metroRooms';
import { metroWalkArchetypes } from './metroWalks';
import { modelVillageArchetypes } from './modelVillage';
import { moltenWayArchetypes } from './moltenWay';
import { nearMoonArchetypes } from './nearMoon';
import { fairHallArchetypes, nightFairArchetypes } from './nightFair';
import { nightPoolArchetypes } from './nightPools';
import { officeArchetypes } from './office';
import { officeRingArchetypes } from './officeRings';
import { officeStepArchetypes } from './officeSteps';
import { oldTownArchetypes } from './oldTown';
import { openCabinArchetypes } from './openCabins';
import { openHouseArchetypes } from './openHouse';
import { openYardArchetypes } from './openYards';
import { organWalkArchetypes } from './organWalk';
import { orreryArchetypes } from './orrery';
import { palaceArchetypes } from './palace';
import { palaceCandelabraArchetypes } from './palaceCandelabras';
import { parkingArchetypes } from './parking';
import { parkingLevelArchetypes } from './parkingLevels';
import { parkingRampArchetypes } from './parkingRamp';
import { parkingSetArchetypes } from './parkingSets';
import { pinballArchetypes } from './pinballTable';
import { plugholeArchetypes } from './plughole';
import { poisedStonesArchetypes } from './poisedStones';
import { poolroomArchetypes } from './poolrooms';
import { sandHouseArchetypes } from './sandHouse';
import { saunaArchetypes } from './sauna';
import { saunaRoundArchetypes } from './saunaRound';
import { schoolArchetypes } from './school';
import { schoolHallArchetypes } from './schoolHalls';
import { schoolLectureArchetypes } from './schoolLectures';
import { schoolPlanetariumArchetypes } from './schoolPlanetarium';
import { schoolSetArchetypes } from './schoolSets';
import { schoolStairArchetypes } from './schoolStairs';
import { schoolStudyArchetypes } from './schoolStudies';
import { seaBedArchetypes } from './seaBed';
import { cliffColonnadeArchetypes, seaCliffArchetypes } from './seaCliff';
import { seaDeepArchetypes } from './seaDeep';
import { seafrontArchetypes } from './seafrontRooms';
import { seaLockArchetypes } from './seaLocks';
import { seaRoomArchetypes } from './seaRooms';
import { seaSpurArchetypes } from './seaSpur';
import { seaStreetArchetypes } from './seaStreet';
import { seaWindingArchetypes } from './seaWinding';
import { serviceArchetypes } from './service';
import { serviceStepArchetypes } from './serviceSteps';
import { sewerArchetypes } from './sewer';
import { skyAnchorArchetypes } from './skyAnchor';
import { skySwingsArchetypes } from './skySwings';
import { skywayArchetypes } from './skyway';
import { sleepingGiantArchetypes } from './sleepingGiant';
import { spaArchetypes } from './spa';
import { spaBathArchetypes } from './spaBaths';
import { spaFallArchetypes } from './spaFalls';
import { spaSuiteArchetypes } from './spaSuites';
import { stackedShowroomArchetypes } from './stackedShowrooms';
import { stairInTheWoodsArchetypes } from './stairInTheWoods';
import { steepAlleyArchetypes } from './steepAlleys';
import { stepLaneArchetypes } from './stepLane';
import { strandedShipArchetypes } from './strandedShip';
import { streetArchetypes } from './street';
import { streetFrayingArchetypes } from './streetFraying';
import { streetLotArchetypes } from './streetLots';
import { surrealArchetypes } from './surreal';
import { swampArchetypes } from './swamp';
import { swampWildArchetypes } from './swampWilds';
import { sweepArchetypes } from './sweeps';
import { thousandMouthsArchetypes } from './thousandMouths';
import { tiledWaveArchetypes } from './tiledWave';
import { tunnelArchetypes } from './tunnels';
import { umbrellaRoofArchetypes } from './umbrellaRoof';
import { veiledProcessionArchetypes } from './veiledProcession';
import { viaductArchetypes } from './viaduct';
import { waxHillArchetypes } from './waxHill';
import { wedgedCarriageArchetypes } from './wedgedCarriage';
import { winterArchetypes } from './winter';
import { winterGardenArchetypes } from './winterGarden';
import { winterWildArchetypes } from './winterWilds';
import { wolfTunnelArchetypes } from './wolfTunnel';
import { worksDepthArchetypes } from './worksDepths';
import { worksHallArchetypes } from './worksHalls';
import { worksRoomArchetypes } from './worksRooms';

/** The trees on the crags along a wood's closed edges: a handful, since most of them stand over the trees below. */
const crownWood = { trees: 5, height: [3.5, 7] } satisfies CrownPlanting;

/** Rolls the ground of a wood among crags and raises the crags along its closed edges, unless its room does. */
const raiseWoods = (context: ChunkContext, { relief = 1 }: Archetype): Crags | undefined => {
    if (relief === 'own' || !context.info.ground || !standsInCrags(context.info.record)) return undefined;

    rollGround(context, relief);
    return raiseCrags(context);
};

/**
 * An archetype that, among crags, first gets the ground and the rock of its wood (see {@link raiseWoods}); that climbs to any raised opening it is not built to reach itself (see
 * {@link climbToRaisedOpenings}), and once its room is built, builds whatever rock it hewed that no cave
 * melded (see {@link buildUnmelded}), takes a hall out of its square (see {@link shapeRoom}), raises its zone's order along a hall's walls
 * (see {@link raiseWallOrder}) unless it works them itself, raises a dais where one belongs (see {@link raiseDais}), lets ruin into
 * a church that has fallen (see {@link letRuinIn}), lets its
 * zone dress it (see {@link dressRoom}), lets an animal of the open country in (see {@link letBeastIn}),
 * leaves things on its furniture's tops (see {@link leaveThingsBehind}),
 * on open land lets the ground grow grass and moss (see {@link coverGround}), and where the world frays lets
 * nature grow into it (see {@link overgrowRoom}). A turned hall gets its crowd in place of everything from the
 * dais on (see {@link standTurnedCrowd}). A room with its front on the sea gets only what was left on its furniture, so
 * nothing stands between it and the view.
 */
const dressed = <T extends Record<string, Archetype>>(recipes: T): T =>
    Object.fromEntries(
        Object.entries(recipes).map(([id, archetype]) => [
            id,
            {
                ...archetype,
                build: (context: ChunkContext) => {
                    if (archetype.connector === undefined && archetype.takesStairs !== false)
                        climbToRaisedOpenings(context, archetype.windingStairs);
                    const crags = raiseWoods(context, archetype);
                    archetype.build(context);
                    if (!archetype.standsTall) addCoasterLine(context);
                    if (crags) plantCrags(context, crags, crownWood);
                    buildUnmelded(context);
                    if (!archetype.worksWalls) {
                        if (!archetype.seafront && !archetype.keepsSquare) shapeRoom(context);
                        raiseWallOrder(context);
                    }
                    // A turned hall holds its figures and nothing the dream adds to a room besides.
                    if (context.info.record.turned) {
                        standTurnedCrowd(context);
                        return;
                    }
                    if (archetype.seafront) {
                        context.underLining(() => leaveThingsBehind(context));
                        return;
                    }
                    context.underLining(() => {
                        raiseDais(context);
                        letRuinIn(context);
                        dressRoom(context);
                        letBeastIn(context);
                        leaveThingsBehind(context);
                        coverGround(context);
                        overgrowRoom(context);
                    });
                },
            },
        ]),
    ) as T;

/**
 * Every room recipe, by id. Each names its zone and its odds there; the exit weighs 0, placed only by the
 * layout, and the bedroom grows only where the world holds it.
 */
export const archetypes = dressed({
    ...spaArchetypes,
    ...spaBathArchetypes,
    ...spaFallArchetypes,
    ...steepAlleyArchetypes,
    ...stepLaneArchetypes,
    ...spaSuiteArchetypes,
    ...serviceArchetypes,
    ...fanShaftArchetypes,
    ...nightPoolArchetypes,
    ...aquariumArchetypes,
    ...lateSupperArchetypes,
    ...leviathanArchetypes,
    ...hologramCarpArchetypes,
    ...foldedStreetArchetypes,
    ...stairInTheWoodsArchetypes,
    ...tiledWaveArchetypes,
    ...umbrellaRoofArchetypes,
    ...fallenMirrorBallArchetypes,
    ...hangingZigguratArchetypes,
    ...greatPendulumArchetypes,
    ...boringMachineArchetypes,
    ...organWalkArchetypes,
    ...hellMouthArchetypes,
    ...fallenWingsArchetypes,
    ...waxHillArchetypes,
    ...nearMoonArchetypes,
    ...brokenHaloArchetypes,
    ...modelVillageArchetypes,
    ...birchBathArchetypes,
    ...greatHarpArchetypes,
    ...sleepingGiantArchetypes,
    ...clawPitArchetypes,
    ...emberMoundArchetypes,
    ...cornAirlinerArchetypes,
    ...boneTreeArchetypes,
    ...thousandMouthsArchetypes,
    ...openHouseArchetypes,
    ...drownedVillageArchetypes,
    ...chairWhirlArchetypes,
    ...skyAnchorArchetypes,
    ...kiteMeadowArchetypes,
    ...veiledProcessionArchetypes,
    ...poisedStonesArchetypes,
    ...greatScalesArchetypes,
    ...skySwingsArchetypes,
    ...giantFlowersArchetypes,
    ...moltenWayArchetypes,
    ...hellCirclesArchetypes,
    ...buriedChurchArchetypes,
    ...orreryArchetypes,
    ...cloudLighthouseArchetypes,
    ...balloonFieldArchetypes,
    ...wedgedCarriageArchetypes,
    ...fallenBellArchetypes,
    ...strandedShipArchetypes,
    ...colossusFeetArchetypes,
    ...plugholeArchetypes,
    ...saunaArchetypes,
    ...saunaRoundArchetypes,
    ...officeArchetypes,
    ...officeRingArchetypes,
    ...hotelArchetypes,
    ...hotelWashroomArchetypes,
    ...hotelWellArchetypes,
    ...palaceArchetypes,
    ...chessHallArchetypes,
    ...brutalistArchetypes,
    ...megastructureArchetypes,
    ...mainframeArchetypes,
    ...parkingArchetypes,
    ...carTowerArchetypes,
    ...parkingLevelArchetypes,
    ...parkingSetArchetypes,
    ...arcadeArchetypes,
    ...pinballArchetypes,
    ...streetArchetypes,
    ...streetFrayingArchetypes,
    ...alleyArchetypes,
    ...oldTownArchetypes,
    ...megablockArchetypes,
    ...megablockLanes,
    ...megablockPlaza,
    ...megablockStacks,
    ...megablockHeights,
    ...sewerArchetypes,
    ...amberHallArchetypes,
    ...fieldArchetypes,
    ...downsArchetypes,
    ...cornfieldArchetypes,
    ...backyardArchetypes,
    ...desertArchetypes,
    ...forestArchetypes,
    ...forestWildArchetypes,
    ...openCabinArchetypes,
    ...winterArchetypes,
    ...swampArchetypes,
    ...winterWildArchetypes,
    ...worksHallArchetypes,
    ...worksDepthArchetypes,
    ...worksRoomArchetypes,
    ...gasworksArchetypes,
    ...canyonArchetypes,
    ...canyonFallArchetypes,
    ...sandHouseArchetypes,
    ...caveFallArchetypes,
    ...canyonWayArchetypes,
    ...caveArchetypes,
    ...bellWellArchetypes,
    ...furnitureStoreArchetypes,
    ...stackedShowroomArchetypes,
    ...fairArchetypes,
    ...ghostParkArchetypes,
    ...nightFairArchetypes,
    ...fairHallArchetypes,
    ...fairWonderArchetypes,
    ...hallRideArchetypes,
    ...winterGardenArchetypes,
    ...japaneseGardenArchetypes,
    ...poolroomArchetypes,
    ...divingWellArchetypes,
    ...surrealArchetypes,
    ...burrowArchetypes,
    ...sweepArchetypes,
    ...tunnelArchetypes,
    ...levelArchetypes,
    ...grandStepArchetypes,
    ...exitArchetypes,
    ...bedroomArchetypes,
    ...homeHallwayArchetypes,
    ...houseArchetypes,
    ...cathedralArchetypes,
    ...celestialArchetypes,
    ...heavenFieldArchetypes,
    ...skywayArchetypes,
    ...catacombsArchetypes,
    ...cemeteryArchetypes,
    ...hellArchetypes,
    ...clubArchetypes,
    ...schoolArchetypes,
    ...schoolHallArchetypes,
    ...schoolLectureArchetypes,
    ...schoolPlanetariumArchetypes,
    ...schoolStairArchetypes,
    ...schoolSetArchetypes,
    ...schoolStudyArchetypes,
    ...galleryArchetypes,
    ...galleryFrameArchetypes,
    ...galleryCourtArchetypes,
    ...galleryHallArchetypes,
    ...galleryIndustrialArchetypes,
    ...galleryVaultArchetypes,
    ...galleryExtraArchetypes,
    ...galleryTurbineArchetypes,
    ...galleryModernArchetypes,
    ...betweenRoomArchetypes,
    ...betweenLandArchetypes,
    ...seaBedArchetypes,
    ...seaCliffArchetypes,
    ...seaSpurArchetypes,
    ...seaDeepArchetypes,
    ...seaRoomArchetypes,
    ...seaStreetArchetypes,
    ...seafrontArchetypes,
    ...seaLockArchetypes,
    // A new room of an old zone goes last, so that the rooms before it keep the stairs they have (`stairSeatOf`).
    ...officeStepArchetypes,
    ...parkingRampArchetypes,
    ...serviceStepArchetypes,
    ...heavenLandformArchetypes,
    ...courtArchetypes,
    ...streetLotArchetypes,
    ...megablockSquares,
    ...megastructureStreets,
    ...megastructureHomes,
    ...megablockCourt,
    ...flatArchetypes,
    ...flatShopArchetypes,
    ...emptyHouseArchetypes,
    ...downsLandformArchetypes,
    ...bareHouseArchetypes,
    ...swampWildArchetypes,
    ...wolfTunnelArchetypes,
    ...cutGroundArchetypes,
    ...lightSeamArchetypes,
    ...leftGroundArchetypes,
    ...openYardArchetypes,
    ...hillEstateArchetypes,
    ...estateRailwayArchetypes,
    ...estateAvenueArchetypes,
    ...estateHouseArchetypes,
    ...hotelFloorArchetypes,
    ...hotelWayArchetypes,
    ...cathedralFallenArchetypes,
    ...basilicaArchetypes,
    ...mainframeDepths,
    ...mainframeBurrows,
    ...lionHallArchetypes,
    ...palaceCandelabraArchetypes,
    ...metroArchetypes,
    ...metroRoomArchetypes,
    ...liftArchetypes,
    ...cliffTerraceArchetypes,
    ...cliffArrivalArchetypes,
    ...conventCourtArchetypes,
    ...conventRoomArchetypes,
    ...cliffColonnadeArchetypes,
    ...seaWindingArchetypes,
    ...galleryAbsurdArchetypes,
    ...galleryUpendedArchetypes,
    ...galleryLightArchetypes,
    ...galleryMirrorArchetypes,
    ...galleryPatternArchetypes,
    ...galleryTunnelArchetypes,
    ...metroDepotArchetypes,
    ...metroWalkArchetypes,
    ...viaductArchetypes,
    ...airportArchetypes,
    ...airportDepartureArchetypes,
    ...mallArchetypes,
    ...mallShopArchetypes,
    ...megastructureEndlessArchetypes,
    ...concreteAndNeon,
} satisfies Record<string, Archetype>);

export type ArchetypeId = keyof typeof archetypes;

/** How much likelier some rooms are than others. */
export type RoomOdds = Partial<Record<ArchetypeId, number>>;

export const isArchetypeId = (value: string): value is ArchetypeId => value in archetypes;

/** Zones that grow another zone's rooms: the real bedroom is the dream's own room. */
const grownAs: Partial<Record<ZoneId, ZoneId>> = { realBedroom: 'bedroom' };

/** The archetypes of each zone, by zone: the rules ask for them for every room they lay. */
const archetypesOf = new Map<ZoneId, ArchetypeId[]>();

const ownArchetypes = (zone: ZoneId): ArchetypeId[] => {
    let own = archetypesOf.get(zone);
    if (!own) {
        own = typedKeys(archetypes).filter((id) => archetypes[id].zone === zone);
        archetypesOf.set(zone, own);
    }
    return own;
};

/** The place of an archetype among those of its zone, by which it takes stairs of its own (`design/stairLooks.ts`). */
export const stairSeatOf = (id: ArchetypeId): number => ownArchetypes(archetypes[id].zone).indexOf(id);

/** Relative odds of each archetype that grows in `zone`. */
export const archetypeWeights = (zone: ZoneId): RoomOdds =>
    Object.fromEntries(ownArchetypes(grownAs[zone] ?? zone).map((id) => [id, archetypes[id].weight]));

/** The gallery's rooms that could not be art, since no gallery could have made them. */
const impossibleGalleries = [
    'picturesLeave',
    'roomOnItsSide',
    'politeColumns',
    'undoneWall',
    'litReflection',
    'heldBreak',
    'columnsOfLight',
    'lampThatShinesDark',
    'otherShadows',
    'mercuryGarden',
    'colony',
    'tunnelCrossing',
    'chimeraHall',
] as const satisfies readonly ArchetypeId[];

/** Rooms built to be strange, which come up only as the world frays. */
const surrealRooms: ReadonlySet<string> = new Set([...Object.keys(surrealArchetypes), ...impossibleGalleries]);

/**
 * The odds of each room for a chunk whose strangeness is `strangeness`, those built to be strange held
 * back where the world is plausible (`surrealRoomOdds`). Where they are all there is, as when a custom
 * dream asks for one, the odds are left as they are.
 */
export const plausibleOdds = (odds: RoomOdds, strangeness: number): RoomOdds => {
    const scale = surrealRoomOdds(strangeness);
    const held = typedEntries(odds).map(
        ([id, weight = 0]) => [id, surrealRooms.has(id) ? weight * scale : weight] as const,
    );
    return held.some(([, weight]) => weight > 0) ? Object.fromEntries(held) : odds;
};

/**
 * The odds of the last room of a dead end that ends in wonder: `odds`, but, at `share` of the draws, one of
 * the rooms `zone` has that are built to be strange, however plausible the world is there.
 */
export const wondrousOdds = (zone: ZoneId, odds: RoomOdds, share = 0.65): RoomOdds => {
    const strange = ownArchetypes(zone).filter(
        (id) => surrealRooms.has(id) && archetypes[id].weight > 0 && archetypes[id].holdsOddities !== false,
    );
    const ordinary = typedEntries(odds).filter(([id]) => !surrealRooms.has(id));
    const total = ordinary.reduce((sum, [, weight]) => sum + (weight ?? 0), 0);
    if (!strange.length || total <= 0) return odds;

    const each = (total * share) / (1 - share) / strange.length;
    return Object.fromEntries([...ordinary, ...strange.map((id) => [id, each] as const)]);
};

/** Whether an archetype's room is built to climb to openings above its floor. */
export const isConnector = (id: ArchetypeId): boolean => archetypes[id].connector !== undefined;

/**
 * Whether an archetype's room, in `zone`, reaches openings above its floor: rooms built to climb
 * anywhere, and indoors, every room with space for a stair.
 */
export const climbsIn = (id: ArchetypeId, zone: ZoneId): boolean =>
    isConnector(id) || (zones[zone].enclosure === 'indoor' && archetypes[id].takesStairs !== false);

/** Relative odds of each room that descends to a lower neighbour in `zone`, each with the drops it takes. */
export const descenderWeights = (zone: ZoneId): ({ id: ArchetypeId } & Descender)[] =>
    ownArchetypes(zone).flatMap((id) => {
        const { descender } = archetypes[id];
        return descender?.weight ? [{ id, ...descender }] : [];
    });

/** The rooms of `zone` with their front on the sea, for where it meets a beach. */
export const seafrontRooms = (zone: ZoneId): ArchetypeId[] =>
    ownArchetypes(zone).filter((id) => archetypes[id].seafront === true);

/** The odds of a hall climbed by one wide flight, in the places built on a grand scale. */
const grandFlight = { grandFlight: 1.6 };

/**
 * Climbing rooms a zone builds in its own materials besides its own, or besides the stair hall and the spiral
 * hall where it has none: their odds against the others'.
 */
const sharedConnectors: Partial<Record<ZoneId, RoomOdds>> = {
    spa: { stairHall: 1.5, spiralHall: 1, ...grandFlight },
    brutalist: { stairHall: 1.5, spiralHall: 1, ...grandFlight },
    megastructure: { stairHall: 1.5, spiralHall: 1, ...grandFlight },
    palace: grandFlight,
    cathedral: grandFlight,
    amberHalls: grandFlight,
    celestial: grandFlight,
    gallery: grandFlight,
    poolrooms: { stairHall: 0.8, ...grandFlight },
    nightPools: grandFlight,
    sewer: { stairHall: 0.8, spiralHall: 0.8 },
    metro: { stairHall: 0.6 },
    alley: { terraces: 1 },
    // A street of the estate that climbs is laid by name (`hillEstate.ts`).
    backyards: { terraces: 1 },
    street: { stepLane: 1.6 },
    megablock: { stepLane: 1.8 },
    sauna: { stairHall: 1, spiralHall: 0.8 },
    furnitureStore: { stairHall: 1, spiralHall: 0.8 },
    arcade: { stairHall: 1, spiralHall: 0.8 },
    club: { stairHall: 1, spiralHall: 0.8 },
    office: { stairHall: 1, spiralHall: 0.8 },
    parking: { stairHall: 1, spiralHall: 0.8 },
    service: { stairHall: 1, spiralHall: 0.8 },
    fairHall: { stairHall: 1, spiralHall: 0.8 },
};

/**
 * Relative odds of each room that climbs to a higher neighbour in `zone`: the zone's own, with any it
 * shares, or else the stair hall and the spiral hall indoors and the terraces under the sky, built in the
 * zone's materials.
 */
export const connectorWeights = (zone: ZoneId): RoomOdds => {
    const own = typedKeys(archetypes).filter((id) => archetypes[id].zone === zone && isConnector(id));
    if (own.length)
        return {
            ...Object.fromEntries(own.map((id) => [id, archetypes[id].connector ?? 0])),
            ...sharedConnectors[zone],
        };

    return zones[zone].enclosure === 'outdoor'
        ? { terraces: 1, ...sharedConnectors[zone] }
        : { stairHall: 1, spiralHall: 0.8, ...sharedConnectors[zone] };
};
