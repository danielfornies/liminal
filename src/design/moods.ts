import { clamp, lerp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import { hash, hashUnit, SeededRandom } from '../shared/random';
import type { ChunkInfo } from '../types/chunk';
import { type Mood, type MoodOdds, type MoodTint, moods } from '../types/moods';
import { type MusicMood, moodAxes } from '../types/music';
import type { WeatherState } from '../types/weather';
import type { ChunkCoordinates, ChunkRecord, ZoneId } from '../types/world';
import { voronoiCell } from '../world/zoneMap';
import type { ArchetypeId, RoomOdds } from './archetypes';
import { churchMoods } from './churchWings';
import { dreamerConfig, favour, type Leaning, leanedOdds } from './dreamer';
import { elevationConfig } from './elevation';
import { waveMannerOf } from './greatWave';
import { hillEstateConfig } from './hillEstate';
import { starredMoods } from './hotelStars';
import { homeStreetsAt } from './journey';
import { metroMoods } from './metroLines';
import { strangenessAt } from './strangeness';
import { worldConfig } from './worldConfig';
import { homeZones } from './zones/home';

/**
 * What a mood does to a place.
 *
 * - `unease`: how hard the place presses towards an uneasy moment, against its zone's pressure. At 0 no
 *   moment ever comes there.
 * - `strangeness`: how much likelier oddities and props coming apart are.
 * - `lamps`: how bright the lamps burn. `warmth` leans their colour warm (up to 1) or cold (down to -1).
 * - `music`: scales the chance a moment brings a piece, from 0 (never, and a piece playing fades) to 1.
 *   `sound` shifts what music suits the place, axis by axis (see `MusicMood`).
 * - `weather`: how much likelier each weather is over the open air (see `weather.ts`). `weatherPace`: how
 *   quickly it turns, 1 as usual.
 * - `blight`: the share of trees that stand bare, dead or dying back, from 0 to 1, and how much likelier a
 *   wood is to have dead trunks among it.
 * - `winding`: how much likelier the rooms whose ways curve and slant are (`winds`, see `winding.ts`): a
 *   dreamy or eerie wing loses its right angles, a hopeful one keeps more of them.
 */
export type MoodTraits = {
    unease: number;
    strangeness: number;
    lamps: number;
    warmth: number;
    music: number;
    sound: Partial<MusicMood>;
    weather: Partial<Record<WeatherState, number>>;
    weatherPace: number;
    blight: number;
    winding: number;
};

/**
 * Each place has a mood, and the mood and the place shape each other. A whole wing shares one mood, drawn
 * from odds its zone sets, which lean dreamy and eerie where the world frays and darker at a dead end. The
 * mood then favours the rooms that suit it, and some rooms bring a mood of their own whatever the wing's.
 */
export const moodConfig = {
    /** How much likelier a room that suits the wing's mood is to be chosen. */
    favour: 3,
    /** The odds of each mood in a wing of each zone. */
    zones: {
        spa: { serene: 4, dreamy: 2, curious: 1, melancholy: 1, eerie: 0.6 },
        service: { lonely: 2, melancholy: 1.5, eerie: 2, creepy: 1.5, curious: 1 },
        nightPools: { dreamy: 3, eerie: 2.5, serene: 1, lonely: 1, creepy: 0.8 },
        sauna: { serene: 3, solitary: 2, melancholy: 1, eerie: 0.6 },
        poolrooms: { dreamy: 4, eerie: 3, serene: 1.5, lonely: 1 },
        office: { lonely: 3, eerie: 2.5, melancholy: 1.5, curious: 1, creepy: 0.8, serene: 0.5 },
        hotel: { melancholy: 2.5, lonely: 2, eerie: 2, curious: 1, creepy: 1, serene: 0.6, hopeful: 0.5 },
        palace: { curious: 3, serene: 1.5, melancholy: 1.5, dreamy: 1.5, eerie: 1 },
        cathedral: { solitary: 2.5, melancholy: 2.5, eerie: 2, serene: 1.5, curious: 1.5, menacing: 0.8 },
        celestial: { serene: 3, hopeful: 3, dreamy: 2.5, curious: 1.5, eerie: 0.5 },
        meadow: { hopeful: 3, serene: 3, dreamy: 3, curious: 1, solitary: 1, eerie: 0.3 },
        skyway: { dreamy: 3.5, serene: 3, hopeful: 2, solitary: 1, eerie: 0.3, menacing: 0.7 },
        fallenSky: { menacing: 1 },
        brutalist: { eerie: 2.5, solitary: 2, menacing: 1.5, lonely: 1.5, curious: 1 },
        parking: { lonely: 2.5, eerie: 2, creepy: 2, menacing: 1.5, solitary: 0.6 },
        arcade: { curious: 2.5, melancholy: 2, dreamy: 1.5, lonely: 1, eerie: 1 },
        club: { eerie: 2.5, dreamy: 2, lonely: 2, creepy: 1.5, menacing: 1, curious: 1 },
        school: { lonely: 2.5, melancholy: 2.5, eerie: 2, curious: 1.5, hopeful: 1, creepy: 0.8 },
        gallery: { serene: 3, curious: 2.5, solitary: 2, dreamy: 1.5, eerie: 1.2 },
        street: { lonely: 2.5, melancholy: 2, solitary: 1.5, curious: 1.5, hopeful: 1, eerie: 1 },
        alley: { creepy: 2.5, menacing: 2, lonely: 1.5, eerie: 1.5, curious: 1 },
        oldTown: {
            serene: 2,
            curious: 2,
            dreamy: 1.5,
            hopeful: 1,
            solitary: 1.5,
            melancholy: 1,
            eerie: 2.2,
            creepy: 2,
            menacing: 0.8,
        },
        flats: { lonely: 3, melancholy: 3, eerie: 1.5, creepy: 1.2, curious: 1 },
        houses: { melancholy: 3.5, lonely: 2.5, eerie: 1.5, curious: 1, serene: 0.8, creepy: 0.6 },
        megablock: { curious: 2, lonely: 2, menacing: 1.5, dreamy: 1, melancholy: 1, eerie: 1 },
        sewer: { creepy: 3, menacing: 2.5, eerie: 2, lonely: 1 },
        metro: { lonely: 3, melancholy: 2, solitary: 2, eerie: 2, creepy: 1.2, curious: 1 },
        amberHalls: { dreamy: 3, serene: 2.5, curious: 2, solitary: 1.5, eerie: 0.8 },
        field: { hopeful: 3, solitary: 2.5, serene: 2, melancholy: 1.5, lonely: 1, eerie: 0.5 },
        downs: { hopeful: 3, serene: 3, dreamy: 2, solitary: 2, curious: 1, eerie: 0.4 },
        cornfield: { eerie: 2.5, curious: 2, solitary: 2, creepy: 1.5, melancholy: 1, hopeful: 1 },
        courtyard: { serene: 2.5, solitary: 2, dreamy: 1.5, melancholy: 1.5, eerie: 1, hopeful: 1 },
        cliffTerraces: { serene: 3.5, dreamy: 2.5, solitary: 2, hopeful: 1.5, curious: 1.2, melancholy: 1, eerie: 0.5 },
        backyards: { melancholy: 3, lonely: 2.5, serene: 1, hopeful: 1, eerie: 1.5, creepy: 0.6 },
        desert: { solitary: 3.5, lonely: 2, hopeful: 1.5, melancholy: 1.5, dreamy: 1, eerie: 0.6 },
        canyon: { solitary: 3, curious: 2.5, hopeful: 1.5, serene: 1.5, menacing: 0.8 },
        forest: { solitary: 2, eerie: 2, creepy: 2, serene: 1.5, curious: 1.5, menacing: 1 },
        sea: { melancholy: 3, solitary: 2.5, dreamy: 2, eerie: 2, lonely: 1.5, serene: 1.5, menacing: 1 },
        winter: { solitary: 3, melancholy: 2, eerie: 1.8, lonely: 1.5, menacing: 1.5, serene: 1.2, dreamy: 0.8 },
        swamp: { melancholy: 4, eerie: 2.5, lonely: 2.5, solitary: 2, creepy: 1.5, menacing: 1 },
        works: { menacing: 4, eerie: 2, creepy: 1.5, curious: 1.5, solitary: 0.8 },
        gasworks: { menacing: 3.5, solitary: 2, eerie: 2, melancholy: 1.5, lonely: 1 },
        cemetery: { melancholy: 3, eerie: 2.5, solitary: 2, creepy: 2, serene: 1, menacing: 0.8 },
        cave: { curious: 2.5, eerie: 2.5, menacing: 2, creepy: 1.5, solitary: 1, dreamy: 0.8 },
        catacombs: { creepy: 3, eerie: 2.5, menacing: 2, solitary: 1.5, curious: 1 },
        hell: { menacing: 4, creepy: 2.5, eerie: 2, solitary: 0.6 },
        megastructure: { menacing: 2.5, eerie: 2.5, solitary: 2, curious: 1.5, lonely: 1, dreamy: 0.8 },
        airport: { lonely: 3.5, solitary: 3, melancholy: 2, eerie: 1.4, dreamy: 1.2, serene: 0.8 },
        mall: {
            melancholy: 3,
            lonely: 2.6,
            solitary: 2,
            dreamy: 1.6,
            eerie: 1.8,
            serene: 1,
            creepy: 1.2,
            hopeful: 0.4,
        },
        viaduct: { lonely: 3, solitary: 3, melancholy: 2, eerie: 2, dreamy: 1, curious: 0.8 },
        mainframe: {
            eerie: 3,
            curious: 2.5,
            lonely: 2,
            solitary: 1.5,
            menacing: 1.5,
            dreamy: 1,
            melancholy: 0.8,
            creepy: 0.6,
        },
        furnitureStore: { curious: 2, melancholy: 2, lonely: 1.5, eerie: 1.5, dreamy: 1, hopeful: 0.8 },
        fair: { melancholy: 2.5, curious: 2, eerie: 2, creepy: 1.5, dreamy: 1, hopeful: 0.8 },
        ghostPark: { melancholy: 3, solitary: 2.5, lonely: 2, eerie: 1.5, serene: 1, hopeful: 0.6 },
        nightFair: { creepy: 2.5, curious: 2, dreamy: 2, eerie: 1.8, lonely: 1.5, menacing: 1, hopeful: 0.6 },
        fairHall: { dreamy: 2.5, curious: 2, creepy: 2, eerie: 2, lonely: 1.5, menacing: 1.2 },
        japaneseGarden: { serene: 3.5, dreamy: 2, solitary: 1.5, hopeful: 1, melancholy: 1, eerie: 0.8 },
        winterGarden: { serene: 2.5, dreamy: 2.5, curious: 2, melancholy: 1, lonely: 1.5, eerie: 1.2, creepy: 0.5 },
        bedroom: { serene: 1 },
        realBedroom: { serene: 1 },
        house: { hopeful: 1 },
    } satisfies Record<ZoneId, MoodOdds> as Record<ZoneId, MoodOdds>,
    /** Added to a mood's odds where the world frays fully; never at home. */
    fraying: { dreamy: 2, eerie: 1.5, curious: 0.8 } satisfies MoodOdds as Partial<Record<Mood, number>>,
    /** What a mood's odds are multiplied by on the shore of a walk's last bay, where the great wave is nearest. */
    lastBay: { eerie: 1.5, menacing: 4 } satisfies MoodOdds as MoodOdds,
    /** The streets of home, all of them: nothing is the matter there on the way out but that nobody is about. */
    homeStreets: { leaving: 'serene', returning: 'eerie' } satisfies Record<'leaving' | 'returning', Mood>,
    /** What a mood's odds are multiplied by in the last room of a dead end. */
    deadEnd: { eerie: 2, creepy: 2.5, lonely: 1.5, menacing: 1.5 } satisfies MoodOdds as Partial<Record<Mood, number>>,
    /** Rooms that bring their own mood, whatever the wing's: crawls and secret ways, rooms gone wrong. */
    rooms: {
        lionHall: 'solitary',
        wolfTunnel: 'menacing',
        crawlDucts: 'creepy',
        crawlway: 'creepy',
        caveCrawlway: 'creepy',
        cableDucts: 'creepy',
        officeCableCrawl: 'creepy',
        underFloor: 'creepy',
        ductWarren: 'creepy',
        drainRuns: 'creepy',
        stormPipes: 'creepy',
        culverts: 'creepy',
        servantsPassages: 'creepy',
        wallPassages: 'creepy',
        priestHoles: 'creepy',
        trunkPassages: 'creepy',
        stockTunnels: 'creepy',
        ratRuns: 'creepy',
        ginnels: 'creepy',
        hauntedHouse: 'creepy',
        ghostTrain: 'creepy',
        nightHauntedHouse: 'creepy',
        nightGhostTrain: 'creepy',
        hallGhostTrain: 'creepy',
        funHouse: 'creepy',
        hallFunHouse: 'creepy',
        caveSqueeze: 'menacing',
        scorchedSqueeze: 'menacing',
        boneCrawl: 'creepy',
        hotSqueeze: 'menacing',
        floodedCulverts: 'eerie',
        cisternCulverts: 'eerie',
        drownedPassage: 'eerie',
        voidOffice: 'eerie',
        listingOffice: 'eerie',
        fusedRoom: 'eerie',
        chandelierHall: 'dreamy',
        changingHall: 'melancholy',
        receptionEchoes: 'eerie',
        doorRoom: 'eerie',
        narrowing: 'eerie',
        floorOverhead: 'eerie',
        roomInTheWall: 'eerie',
        roomInRoom: 'eerie',
        doubledSalon: 'eerie',
        stairsToNowhere: 'eerie',
        listeningRoom: 'eerie',
        longQueue: 'eerie',
        picturesLeave: 'eerie',
        roomOnItsSide: 'dreamy',
        undoneWall: 'dreamy',
        otherShadows: 'eerie',
        colony: 'eerie',
        chimeraHall: 'eerie',
        tunnelCrossing: 'dreamy',
        endlessLine: 'dreamy',
        flatFromHere: 'dreamy',
        mercuryGarden: 'dreamy',
        lampThatShinesDark: 'eerie',
        emptyMirror: 'eerie',
        litReflection: 'dreamy',
        heldBreak: 'dreamy',
        scarecrowField: 'eerie',
        veiledProcession: 'eerie',
        whiteStones: 'eerie',
        oneLight: 'eerie',
        tombCircle: 'eerie',
        dreamOffice: 'dreamy',
        invertedOffice: 'dreamy',
        dreamShowroom: 'dreamy',
        fairyRing: 'dreamy',
        stoppedSun: 'dreamy',
        furnitureGraveyard: 'melancholy',
        moveOut: 'melancholy',
        drainedPool: 'melancholy',
        buriedCar: 'melancholy',
        clubStrobeRun: 'creepy',
        clubMirrorMaze: 'eerie',
        clubPackedFloor: 'eerie',
        clubCrush: 'menacing',
        clubCircle: 'creepy',
        clubQueue: 'creepy',
        clubCages: 'menacing',
    } satisfies Partial<Record<ArchetypeId, Mood>> as Partial<Record<ArchetypeId, Mood>>,
    /** Rooms that suit a mood, chosen `favour` times as often in a wing of it. A room's own mood suits it too. */
    suits: {
        serene: [
            'basilicaNave',
            'domedCrossing',
            'goldenAltar',
            'dewPond',
            'greenBowl',
            'lightSeam',
            'labyrinthFloor',
            'emberMound',
            'greatHarp',
            'birchBath',
            'greatScales',
            'divingWell',
            'grandPool',
            'rotunda',
            'domedRotunda',
            'crownOfLight',
            'restGallery',
            'lakeSauna',
            'coolingTerrace',
            'orangery',
            'palmHouse',
            'fernHouse',
            'conservatory',
            'waterHall',
            'basinTerrace',
            'clearing',
            'birchGrove',
            'hangingGarden',
            'picnicSite',
            'gardenFloor',
            'atrium',
            'marbleSteps',
            'goldenSteps',
            'glassChapel',
            'stoneCrown',
        ],
        dreamy: [
            'frescoGallery',
            'skyAnchor',
            'kiteMeadow',
            'nestedHouses',
            'cactusHouse',
            'figHouse',
            'sleepingGiant',
            'greatHarp',
            'openCage',
            'nearMoon',
            'giantFlowers',
            'skySwings',
            'lilyHouse',
            'orrery',
            'cloudLighthouse',
            'fallenMirrorBall',
            'tiledWave',
            'colossusFeet',
            'aquarium',
            'chessHall',
            'frameTunnel',
            'indoorBeach',
            'hangingColonnade',
            'skyBasin',
            'skyTunnel',
            'terracedBasins',
            'tiledRings',
            'nightLagoon',
            'moonCistern',
            'lanternBath',
            'mirrorGallery',
            'crystalFalls',
            'laceRoom',
            'candlelitGallery',
            'mirrorHall',
            'nightMirrors',
            'waltzer',
            'hallWaltzer',
            'nightCarousel',
            'hallCarousel',
            'rooftopSea',
            'crystalGrotto',
            'glowWormGrotto',
            'sunChapel',
            'piercedRoof',
            'clubLaserHall',
            'clubChillOut',
            'clubIsland',
            'clubMirrorRoom',
            'dreamSteps',
            'lightsOutBaths',
            'endlessPiano',
            'politeColumns',
            'upholsteredRoom',
            'kaleidoscopeRoom',
            'lanternTide',
            'lightGullet',
            'mirrorThroat',
            'lightWhirl',
            'piercedLantern',
            'endlessWell',
            'columnsOfLight',
            'rackTower',
        ],
        curious: [
            'frescoGallery',
            'domedCrossing',
            'goldenAltar',
            'turfMaze',
            'earthRing',
            'flatOverTheDrop',
            'pillarHomes',
            'sameHouse',
            'throughFlat',
            'cornerShop',
            'drownedVillage',
            'nestedHouses',
            'doorRing',
            'poisedStones',
            'organWalk',
            'hologramCarp',
            'stairInTheWoods',
            'foldedStreet',
            'umbrellaRoof',
            'wedgedCarriage',
            'planetarium',
            'pinballTable',
            'stackedShowrooms',
            'nativityHall',
            'stoneForest',
            'scienceLab',
            'schoolLibrary',
            'library',
            'portraitGallery',
            'archive',
            'scriptorium',
            'recordsHall',
            'archiveBasement',
            'pictographWall',
            'sideshowAlley',
            'nightSideshow',
            'hallSideshow',
            'lampForest',
            'marketHall',
            'mailroom',
            'mineGallery',
            'pipeGallery',
            'exhibitionHall',
            'lightWell',
            'brutalistLightWell',
            'exhibitRoom',
            'uselessRoom',
            'roomToScale',
            'peaMonument',
            'leakingSea',
            'doorFromOnePlace',
            'shallowForever',
            'restlessEye',
            'tapeHall',
            'monitorWall',
        ],
        hopeful: [
            'skyAnchor',
            'modelVillage',
            'balloonField',
            'campusQuad',
            'orchard',
            'glasshouse',
            'allotments',
            'oasis',
            'busStop',
            'tramStop',
            'marketSquare',
            'breakfastRoom',
            'cafeCanteen',
            'carouselSquare',
            'nightMidway',
        ],
        solitary: [
            'basilicaNave',
            'rooflessChoir',
            'slagRidges',
            'ashField',
            'cutField',
            'barrow',
            'reedBed',
            'dryPlace',
            'flatOverTheDrop',
            'slabSquare',
            'columbarium',
            'labyrinthFloor',
            'kiteMeadow',
            'hangingZiggurat',
            'buriedChurch',
            'roundSauna',
            'dunes',
            'saltPan',
            'yardangs',
            'slot',
            'narrows',
            'cliffVillage',
            'wash',
            'pinewood',
            'forestPath',
            'ancientGrove',
            'loneLight',
            'tor',
            'monolithField',
            'monolithStreet',
            'monument',
            'pylonLine',
            'coolingTower',
            'lakeShore',
            'rooftopDeck',
            'clerestoryConcourse',
            'overpass',
            'playingField',
            'longAisles',
            'rackTower',
        ],
        lonely: [
            'whereARideStood',
            'mownLawn',
            'everyStair',
            'sunkHouse',
            'roofedStreet',
            'steppedStreet',
            'slabSquare',
            'blockCourt',
            'frontDoorWell',
            'longKitchen',
            'launderette',
            'landing',
            'cornerShop',
            'wellOfDoors',
            'strandedShip',
            'carTower',
            'lockerCorridor',
            'dinnerHall',
            'sportsHall',
            'hotelCorridor',
            'hotelWing',
            'guestRooms',
            'apartmentFloor',
            'telephoneHall',
            'dormitory',
            'staffQuarters',
            'cubicleMaze',
            'openPlan',
            'officeWing',
            'parkingDeck',
            'valetLane',
            'liftLobby',
            'busStation',
            'petrolStation',
            'laundromatLane',
            'lockerRoom',
            'tiledCorridors',
            'guardRow',
            'motel',
            'parkMidway',
            'parkDodgems',
            'hallDodgems',
            'tapeHall',
            'longAisles',
        ],
        melancholy: [
            'ruinedNave',
            'rooflessChoir',
            'fallowHouse',
            'whereTheyHung',
            'sharedLoft',
            'blockCourt',
            'openToSky',
            'sameHouse',
            'throughFlat',
            'lightCourt',
            'drownedNave',
            'openHouse',
            'swanLake',
            'toppledWheel',
            'cornPicture',
            'clawPit',
            'openCage',
            'fallenBell',
            'passionHall',
            'infantsClassroom',
            'assemblyHall',
            'dinnerHall',
            'barLounge',
            'diningRoom',
            'grandSuite',
            'penthouse',
            'dormitory',
            'stateBedroom',
            'panelRuins',
            'sandRuins',
            'emptyLot',
            'waterTowerYard',
            'bowlingAlley',
            'karaokeRow',
            'chairSwing',
            'teaCups',
            'horseRing',
            'tentCamp',
            'parkWheel',
            'parkSwings',
            'parkCarousel',
            'parkTeaCups',
            'returnsHall',
            'checkouts',
            'sacristy',
            'tapeHall',
            'memoryRoom',
        ],
        eerie: [
            'hallOfSaints',
            'confessionals',
            'rooflessChoir',
            'gardenInGarden',
            'deckOverTheDrop',
            'frontDoorWell',
            'pillarHomes',
            'frontRooms',
            'cellarSteps',
            'letterHall',
            'lightCourt',
            'columbarium',
            'breakRoom',
            'meetingPods',
            'conference',
            'cageStore',
            'cornAirliner',
            'chairWhirl',
            'kiteMeadow',
            'nestedHouses',
            'openCage',
            'sleepingGiant',
            'cornPicture',
            'clawPit',
            'leviathan',
            'underTheBath',
            'watchedOffice',
            'passionHall',
            'lockerCorridor',
            'assemblyHall',
            'sportsHall',
            'lectureAmphitheatre',
            'backrooms',
            'cellular',
            'serverRoom',
            'tiledQuarters',
            'wadingHall',
            'nightLanes',
            'vaultedBaths',
            'sunkenCabins',
            'pillarHall',
            'waffleHall',
            'lectureTheatre',
            'brutalistLectureTheatre',
            'councilChamber',
            'stairForest',
            'linenStore',
            'cloakroomHall',
            'mattressHall',
            'carWash',
            'floodedDeck',
            'lowPassage',
            'slabGallery',
            'chapel',
            'palaceKitchen',
            'warehouse',
            'lightsOutBaths',
            'lastCabinets',
            'tilesInLeaves',
            'scorchedHillside',
            'monitorWall',
            'rackMaze',
            'memoryRoom',
        ],
        creepy: [
            'fallenCrypt',
            'burntChapel',
            'cellarSteps',
            'storageCages',
            'cellarStair',
            'standingDead',
            'boneTree',
            'lateSupper',
            'greatFanShaft',
            'infantsClassroom',
            'artRoom',
            'scienceLab',
            'cageHall',
            'ironGate',
            'boilerRoom',
            'airPlant',
            'plantBasement',
            'pumpHall',
            'laundry',
            'towelStore',
            'serviceWarren',
            'serviceDeck',
            'motorcycleBays',
            'sewerChannel',
            'siphonChamber',
            'eggJunction',
            'backAlley',
            'loadingBay',
            'garageRow',
            'restaurantBack',
            'subwayStairs',
            'bog',
            'batDome',
            'carnivalGate',
            'hallGate',
            'freakShow',
            'hallFreakShow',
        ],
        menacing: [
            'fallenCrypt',
            'thousandMouths',
            'fallenWings',
            'brokenHalo',
            'waxHill',
            'greatPendulum',
            'boringMachine',
            'hellMouth',
            'moltenWay',
            'archChasm',
            'catwalkGrid',
            'shaftField',
            'cableForest',
            'conveyorHall',
            'stairLattice',
            'chasm',
            'fallenRoof',
            'sinkhole',
            'hellDescent',
            'hellCircles',
            'lavaAbyss',
            'lavaFall',
            'giantFall',
            'boulderField',
            'gorge',
            'ravine',
            'rockDen',
            'dryFall',
            'loneTower',
            'ropeGorge',
            'stormCistern',
            'weirGallery',
            'pumpingStation',
            'outfallGrille',
            'neonCanyon',
            'blockUnderpass',
            'escapeWell',
            'hallWheel',
            'hallHelterSkelter',
            'rackMaze',
            'rackChasm',
        ],
    } satisfies Record<Mood, readonly ArchetypeId[]> as Record<Mood, readonly ArchetypeId[]>,
    traits: {
        serene: {
            unease: 0,
            strangeness: 0.7,
            lamps: 1.05,
            warmth: 0.3,
            music: 1,
            sound: { motion: -0.1, intensity: -0.1 },
            weather: { clear: 2, overcast: 0.7, distantStorm: 0.5, thunderhead: 0.4, storm: 0.2 },
            weatherPace: 0.7,
            blight: 0.05,
            winding: 1.2,
        },
        dreamy: {
            unease: 0,
            strangeness: 1.6,
            lamps: 0.95,
            warmth: 0.1,
            music: 1,
            sound: { brightness: 0.1, motion: -0.1, texture: 0.1 },
            weather: { fog: 2.5, mist: 2.5, clear: 1.2, drizzle: 1.2, storm: 0.3 },
            weatherPace: 0.8,
            blight: 0.15,
            winding: 2,
        },
        curious: {
            unease: 0,
            strangeness: 1.3,
            lamps: 1,
            warmth: 0,
            music: 0.9,
            sound: { motion: 0.1 },
            weather: { gale: 1.3, distantStorm: 1.3, thunderhead: 1.2 },
            weatherPace: 1.1,
            blight: 0.12,
            winding: 1.3,
        },
        hopeful: {
            unease: 0,
            strangeness: 0.6,
            lamps: 1.15,
            warmth: 0.4,
            music: 1,
            sound: { brightness: 0.2, depth: -0.1 },
            weather: { clear: 2.5, overcast: 0.6, rain: 0.5, storm: 0.2 },
            weatherPace: 1,
            blight: 0.03,
            winding: 0.8,
        },
        solitary: {
            unease: 0,
            strangeness: 0.8,
            lamps: 0.95,
            warmth: 0,
            music: 0.8,
            sound: { intensity: -0.15 },
            weather: { gale: 2, clear: 1.3, fog: 1.2, mist: 1.2, dustStorm: 1.3 },
            weatherPace: 0.8,
            blight: 0.25,
            winding: 1,
        },
        lonely: {
            unease: 0,
            strangeness: 1,
            lamps: 0.85,
            warmth: -0.2,
            music: 0.75,
            sound: { brightness: -0.1, intensity: -0.1 },
            weather: { overcast: 2, drizzle: 2, rain: 1.4, fog: 1.3, mist: 1.3, clear: 0.6 },
            weatherPace: 0.9,
            blight: 0.35,
            winding: 1.4,
        },
        melancholy: {
            unease: 0,
            strangeness: 1,
            lamps: 0.85,
            warmth: 0.2,
            music: 1,
            sound: { brightness: -0.1, texture: 0.15 },
            weather: { drizzle: 2.5, rain: 2, overcast: 2, clear: 0.5 },
            weatherPace: 0.8,
            blight: 0.5,
            winding: 1.2,
        },
        eerie: {
            unease: 1,
            strangeness: 1.3,
            lamps: 0.8,
            warmth: -0.35,
            music: 0.7,
            sound: { brightness: -0.15, motion: -0.1, texture: 0.1 },
            weather: { fog: 3, mist: 3, distantStorm: 1.8, thunderhead: 1.8, overcast: 1.2, clear: 0.6 },
            weatherPace: 1,
            blight: 0.6,
            winding: 1.8,
        },
        creepy: {
            unease: 1.4,
            strangeness: 1.1,
            lamps: 0.65,
            warmth: -0.2,
            music: 0.4,
            sound: { brightness: -0.25, depth: 0.15 },
            weather: { fog: 2.5, mist: 2.5, drizzle: 1.5, distantStorm: 1.5, clear: 0.5 },
            weatherPace: 1.1,
            blight: 0.55,
            winding: 1.6,
        },
        menacing: {
            unease: 1.1,
            strangeness: 1,
            lamps: 0.75,
            warmth: -0.1,
            music: 0.5,
            sound: { brightness: -0.2, depth: 0.2, intensity: 0.15 },
            weather: { storm: 3, distantStorm: 2.5, thunderhead: 3, gale: 1.8, dustStorm: 2, clear: 0.4 },
            weatherPace: 1.5,
            blight: 0.75,
            winding: 1.2,
        },
    } satisfies Record<Mood, MoodTraits>,
} as const;

/**
 * The odds of each mood in a wing of `zone`, as strange as `strangeness`, at a dead end or not: the zone's `own`, or a
 * wing's. A zone of one mood, as home and hell on earth are, keeps it.
 */
const moodOdds = (
    zone: ZoneId,
    strangeness: number,
    deadEnd: boolean,
    own: MoodOdds = moodConfig.zones[zone],
): MoodOdds => {
    const odds = { ...own };
    if (zone in homeZones || Object.keys(odds).length === 1) return odds;

    for (const [mood, lean = 0] of typedEntries(moodConfig.fraying))
        odds[mood] = (odds[mood] ?? 0) + lean * strangeness;
    if (deadEnd)
        for (const [mood, factor = 1] of typedEntries(moodConfig.deadEnd)) odds[mood] = (odds[mood] ?? 0) * factor;
    return odds;
};

/**
 * The odds of each mood in the wing of `zone` a chunk lies in: a hotel's lean with its stars (`hotelStars.ts`), and a
 * church's are those of what has become of it (`churchWings.ts`), as the metro's are of its lines (`metroLines.ts`).
 */
const wingMoodOdds = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId, deadEnd: boolean) => {
    const own =
        zone === 'cathedral'
            ? churchMoods(seed, coordinates)
            : zone === 'metro'
              ? metroMoods(seed, coordinates)
              : undefined;
    const odds = moodOdds(zone, wingOf(seed, coordinates).strangeness, deadEnd, own);
    return zone === 'hotel' ? starredMoods(seed, coordinates, odds) : odds;
};

/**
 * The mood of the wing a new chunk of `zone` lies in. The wings are the ones that share a level and a finish
 * (see `elevation.ts`), so a whole stretch of rooms feels one way. The last room of a dead end draws again,
 * leaning darker.
 */
export const wingMood = (seed: number, coordinates: ChunkCoordinates, zone: ZoneId, deadEnd: boolean): Mood => {
    const streets = zone === hillEstateConfig.zone ? homeStreetsAt(seed, coordinates) : undefined;
    if (streets) return moodConfig.homeStreets[streets];

    const { cell } = wingCellOf(seed, coordinates);
    const random = new SeededRandom(hash(seed, 'mood', zone, cell.x, cell.z, deadEnd ? 'deadEnd' : ''));
    return random.weighted(wingMoodOdds(seed, coordinates, zone, deadEnd));
};

/** The wing a chunk lies in, by its cell, and the wing's heart, in chunks. */
export const wingCellOf = (seed: number, { x, z }: ChunkCoordinates) =>
    voronoiCell(x + 0.5, z + 0.5, elevationConfig.wingCellSize, hash(seed, 'wings'));

/** A stream of its own for one choice, named by `salt`, that every room of a wing makes alike. */
export const wingRandom = (
    { worldSeed, coordinates, sameInEveryWorld }: Pick<ChunkInfo, 'worldSeed' | 'coordinates' | 'sameInEveryWorld'>,
    salt: string,
): SeededRandom => {
    const seed = sameInEveryWorld ? 0 : worldSeed;
    const { cell } = wingCellOf(seed, coordinates);
    return new SeededRandom(hash(seed, cell.x, cell.z, salt));
};

/** The wing a chunk lies in, by its cell, and how strange the world is at the wing's heart. */
const wingOf = (seed: number, coordinates: ChunkCoordinates) => {
    const { cell, point } = wingCellOf(seed, coordinates);
    const size = worldConfig.chunkSize;
    return { cell, strangeness: strangenessAt(seed, [point.x * size, point.z * size]) };
};

/** How strange the world is at the heart of the wing a room lies in, from 0 to 1, for a choice the whole wing makes alike. */
export const wingStrangeness = ({ worldSeed, coordinates }: Pick<ChunkInfo, 'worldSeed' | 'coordinates'>): number =>
    wingOf(worldSeed, coordinates).strangeness;

/** Whether two chunks lie in the same wing. */
export const sameWing = (seed: number, a: ChunkCoordinates, b: ChunkCoordinates): boolean => {
    const [first, second] = [wingOf(seed, a).cell, wingOf(seed, b).cell];
    return first.x === second.x && first.z === second.z;
};

/**
 * The mood of the wing a new chunk lies in, turned by how the dream has been walked (see `design/dreamer.ts`):
 * with odds `leaning.strength`, a mood of the dreamer's that the zone can have, drawn for the whole wing;
 * otherwise, and at home, the wing's own.
 */
export const dreamtWingMood = (
    seed: number,
    coordinates: ChunkCoordinates,
    zone: ZoneId,
    deadEnd: boolean,
    leaning: Leaning,
): Mood => {
    const own = wingMood(seed, coordinates, zone, deadEnd);
    if (leaning.strength <= 0 || zone in homeZones || homeStreetsAt(seed, coordinates)) return own;

    const { cell } = wingCellOf(seed, coordinates);
    if (hashUnit(seed, 'dreamt', zone, cell.x, cell.z, deadEnd ? 'deadEnd' : '') >= leaning.strength) return own;

    const odds = leanedOdds(wingMoodOdds(seed, coordinates, zone, deadEnd), leaning);
    if (!Object.values(odds).some((weight) => (weight ?? 0) > 0)) return own;

    return new SeededRandom(hash(seed, 'dreamt mood', zone, cell.x, cell.z, deadEnd ? 'deadEnd' : '')).weighted(odds);
};

/**
 * The one mood of a whole bay of the sea, which its great wave takes after (`design/greatWave.ts`): drawn as a wing's is, and
 * turned like one by how the dream has been walked. It leans darker the further `on` the bay lies, from 0 for the first of a
 * walk to 1 for the last. No bay has a wave like those of the bays `beside` it.
 */
export const bayMood = (
    seed: number,
    { bay, on, strangeness }: { bay: number; on: number; strangeness: number },
    leaning: Leaning,
    beside: readonly Mood[],
): Mood => {
    const own = moodOdds('sea', strangeness, false);
    for (const [mood, factor = 1] of typedEntries(moodConfig.lastBay))
        own[mood] = (own[mood] ?? 0) * lerp(1, factor, on);
    const taken = beside.map((mood) => waveMannerOf[mood]);
    for (const mood of moods) if (taken.includes(waveMannerOf[mood])) own[mood] = 0;
    const isLeant = hashUnit(seed, 'dreamt', 'bay', bay) < leaning.strength;
    const leant = isLeant ? leanedOdds(own, leaning) : own;
    const odds = Object.values(leant).some((weight) => (weight ?? 0) > 0) ? leant : own;
    return new SeededRandom(hash(seed, 'mood', 'bay', bay)).weighted(odds);
};

/** The mood of a room of `archetype` in a wing of `mood`: its own, if it brings one. */
export const roomMood = (archetype: ArchetypeId, mood: Mood): Mood => moodConfig.rooms[archetype] ?? mood;

/** Whether a room suits `mood`, and so comes up more often in a wing of it. */
const suits = (archetype: ArchetypeId, mood: Mood): boolean =>
    moodConfig.rooms[archetype] === mood || moodConfig.suits[mood].includes(archetype);

/** The odds of each room, turned towards the rooms that suit `mood`. */
export const moodedOdds = (odds: RoomOdds, mood: Mood): RoomOdds =>
    Object.fromEntries(
        typedEntries(odds).map(([id, weight = 0]) => [id, weight * (suits(id, mood) ? moodConfig.favour : 1)]),
    );

/**
 * The odds of each room, turned towards the rooms that suit where the dream leans, by how strongly it leans to
 * each mood they suit, but kept between `dreamerConfig.choosing.rooms` times their own: a room that suits
 * none of them still comes up.
 */
export const leanedRoomOdds = (odds: RoomOdds, leaning: Leaning): RoomOdds => {
    const rooms = typedEntries(odds);
    const fits = rooms.map(([id]): [ArchetypeId, number] => [
        id,
        moods.reduce((sum, mood) => sum + (suits(id, mood) ? (leaning.moods[mood] ?? 0) : 0), 0),
    ]);
    const leaned = favour(fits, leaning, dreamerConfig.choosing.rooms);
    return Object.fromEntries(rooms.map(([id, weight = 0]) => [id, weight * (leaned[id] ?? 1)]));
};

/** The mood its zone most often has. */
const commonestMood = (zone: ZoneId): Mood =>
    typedEntries(moodConfig.zones[zone]).reduce((best, entry) => ((entry[1] ?? 0) > (best[1] ?? 0) ? entry : best))[0];

/**
 * The mood of a chunk: the one committed to its record, or, for a chunk whose record holds none (placed by
 * hand, or saved before there were moods), its zone's commonest.
 */
export const moodOf = (record: ChunkRecord): Mood => record.mood ?? commonestMood(record.zone);

/** Each of `keys` in `own` and `other`, `share` of the way from one to the other, `absent` where one has none. */
const blended = <K extends string>(
    own: Partial<Record<K, number>>,
    other: Partial<Record<K, number>>,
    share: number,
    absent: number,
): Partial<Record<K, number>> => {
    const mixed: Partial<Record<K, number>> = {};
    for (const [key] of [...typedEntries(own), ...typedEntries(other)])
        mixed[key] = lerp(own[key] ?? absent, other[key] ?? absent, share);
    return mixed;
};

/**
 * What a place of `mood`, coloured by the dream as `tint` says, does to its lamps, weather, music, unease and
 * trees: its own mood's traits, `tint.share` of the way to those of `tint.mood`. Its strangeness and winding
 * ways stay its own mood's, as the dream turns strangeness on its own (`strangeningOf`).
 */
export const tintedTraits = (mood: Mood, tint?: MoodTint): MoodTraits => {
    const own = moodConfig.traits[mood];
    if (!tint || tint.mood === mood) return own;

    const other = moodConfig.traits[tint.mood];
    const toward = (key: 'unease' | 'lamps' | 'warmth' | 'music' | 'weatherPace' | 'blight') =>
        lerp(own[key], other[key], tint.share);
    return {
        ...own,
        unease: toward('unease'),
        lamps: toward('lamps'),
        warmth: toward('warmth'),
        music: toward('music'),
        weatherPace: toward('weatherPace'),
        blight: toward('blight'),
        sound: blended<keyof MusicMood>(own.sound, other.sound, tint.share, 0),
        weather: blended<WeatherState>(own.weather, other.weather, tint.share, 1),
    };
};

/**
 * What music suits a place of `mood`, coloured as `tint` says: `music` shifted by the mood's `sound`, each
 * axis kept within 0 to 1.
 */
export const moodedMusic = (music: MusicMood, mood: Mood, tint?: MoodTint): MusicMood => {
    const sound: Partial<MusicMood> = tintedTraits(mood, tint).sound;
    const shifted = { ...music };
    for (const axis of moodAxes) shifted[axis] = clamp(music[axis] + (sound[axis] ?? 0), 0, 1);
    return shifted;
};
