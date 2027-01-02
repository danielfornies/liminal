import {
    AgXToneMapping,
    type Mesh,
    PCFShadowMap,
    PerspectiveCamera,
    Scene,
    SRGBColorSpace,
    Texture,
    Vector3,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PMREMGenerator, WebGPURenderer } from 'three/webgpu';
import { AudioEngine } from './audio/AudioEngine';
import type { LockHeard } from './audio/lockSound';
import type { HeardEmitter } from './audio/RecordedSounds';
import { acousticsOf, overTheDrop } from './audio/roomAcoustics';
import type { Heard } from './audio/soundEvents';
import type { TitleMusic } from './audio/TitleMusic';
import {
    airLayer,
    inGlassLayer,
    mirrorLayer,
    reflectiveLayer,
    standInLayer,
    weatherLayer,
} from './construction/buildChunk';
import { hireDrawers } from './construction/drawers';
import { openSpanOf, wallFacePoint } from './construction/edgeFrame';
import { shadowsBegin } from './construction/lampSight';
import { vigilChairSize } from './construction/props/vigilChair';
import { fetchScans } from './construction/sculpt/scans';
import { type FarDrawing, farDrawings } from './construction/standIn';
import { abyssConfig } from './design/abyss';
import { alarmClock } from './design/archetypes/bedroom';
import { houseWindows } from './design/archetypes/house';
import { type CausewayLine, causewayLineOf, causewayRoom } from './design/causeways';
import { deepLiftConfig } from './design/deepLift';
import { drainConfig } from './design/draining';
import {
    type DreamerPresetId,
    dreamerConfig,
    dreamerPresets,
    fade,
    fleeingOf,
    freshDreamer,
    hasteOf,
} from './design/dreamer';
import { freshStatue, isPartingDue, type OccasionKind, stateFound, statueConfig } from './design/dreamerStatue';
import { isEndlessRoom } from './design/endlessRooms';
import { lampBefore } from './design/followingDark';
import { nearnessAt, underWave, type WaveWonder, waveStance } from './design/greatWave';
import { isEstateRoom } from './design/hillEstate';
import { type HourName, homeSecond, hourNames } from './design/hours';
import {
    type BeastCry,
    beasts,
    caughtTimes,
    dragConfig,
    type Hunt,
    huntConfig,
    isFromAfar,
    packSize,
    springOf,
    struckAfter,
} from './design/huntingBeasts';
import { hasHomeStreets, homeStreetsAt, placeOf } from './design/journey';
import { knockConfig } from './design/knocking';
import { leadingLightConfig } from './design/leadingLight';
import { rememberStared } from './design/lookedAt';
import { lurkingConfig } from './design/lurkingWolf';
import { moodOf } from './design/moods';
import { musicMoments } from './design/music';
import { beatPlaceOf } from './design/nightlifeBeat';
import type { OddityId } from './design/oddities';
import { type Dream, defaultDream } from './design/presets';
import type { Quake } from './design/quake';
import type { LearntReactions, Variation } from './design/reactions';
import { stare } from './design/returning';
import { roofChimneyConfig } from './design/roofChimneys';
import { type Programme, programmeOf, sampleConfig } from './design/samples';
import { seaLockConfig } from './design/seaLock';
import { type Call, type SignKind, sensingConfig } from './design/sensing';
import { boatDrawn, longSince, strikesAt, windBefore } from './design/shoreGives';
import { isShoreStyle, previewedShoreAt, type ShoreStyle } from './design/shores';
import { isSkyway } from './design/skyLines';
import { calls, dreadedMood, type SleepTrial, sleepingConfig } from './design/sleeping';
import { strangenessAt } from './design/strangeness';
import { mayBeTaken, takenConfig } from './design/takenByDark';
import { isHaunted, pressureOf, type UneaseKind, uneaseConfig } from './design/unease';
import { answerWays } from './design/wandering';
import {
    isGentle,
    looksOut,
    undertowAt,
    type WalkedSoFar,
    type WashedUp,
    washedUpAt,
    washedUpConfig,
} from './design/washedUp';
import { waveFallConfig } from './design/waveFall';
import type { WeatherPlace } from './design/weather';
import { bedroomConfig, worldConfig } from './design/worldConfig';
import { zones } from './design/zones';
import { homeZones } from './design/zones/home';
import { createLockSigns } from './materials/lockSignsMaterial';
import { MaterialLibrary, textureKeeping } from './materials/MaterialLibrary';
import { createSharedUniforms } from './materials/sharedUniforms';
import { createStandInMaterial } from './materials/standInMaterial';
import { blockFamilyOf } from './materials/textures/gpuTextures';
import { Drowsiness } from './player/Drowsiness';
import { lookRadiansPerPixel, PlayerController } from './player/PlayerController';
import { type MovementIntent, PlayerInput } from './player/PlayerInput';
import { isPadded } from './player/pad';
import { Repose } from './player/Repose';
import {
    allDark,
    asleep,
    comingIn,
    comingRound,
    draggedSeconds,
    type EyePose,
    type EyeSequence,
    fallingAsleep,
    goingOut,
    lidsMoving,
    noddingOff,
    wakingUp,
} from './player/sleep';
import { isHandheld, isTouched } from './player/touch';
import { tremorAt } from './player/tremor';
import { AtmosphereRig } from './rendering/AtmosphereRig';
import { BeastFigure } from './rendering/BeastFigure';
import { CausewaySides } from './rendering/CausewaySides';
import { ChimneyCathedrals } from './rendering/ChimneyCathedrals';
import { CloudNoise } from './rendering/CloudNoise';
import { ContactShadows } from './rendering/ContactShadows';
import { DayClock } from './rendering/DayClock';
import { type Doorway, doorwayLight, lampFill, pointBeyond } from './rendering/DoorwayLight';
import { DreamLens } from './rendering/DreamLens';
import { drawOrder } from './rendering/drawOrder';
import { Fireballs } from './rendering/Fireballs';
import { FixtureLights, type SeededFixture } from './rendering/FixtureLights';
import { FramePace, screenPeriod } from './rendering/FramePace';
import { summerRate } from './rendering/farHills';
import { farPlane } from './rendering/farPlane';
import { farWayLook } from './rendering/farWayLook';
import { Glimpse } from './rendering/Glimpse';
import { hazeGridLimits, hazeOf } from './rendering/HazeGrid';
import { LampShadows } from './rendering/LampShadows';
import { LightField } from './rendering/lightField/LightField';
import { MirrorProbe } from './rendering/MirrorProbe';
import type { Drawing } from './rendering/OpeningWatch';
import { PlanarReflection } from './rendering/PlanarReflection';
import { PointReach } from './rendering/PointReach';
import { type GradeSettings, PostProcessing } from './rendering/PostProcessing';
import type { PictureSettings } from './rendering/picture';
import {
    fieldOfViewAt,
    inHand,
    lampShadowsFor,
    type QualityPreset,
    qualityPresets,
    renderPixelRatio,
} from './rendering/quality';
import { RoomSheens } from './rendering/RoomSheens';
import { ShaderWarmer } from './rendering/ShaderWarmer';
import { Skyline } from './rendering/Skyline';
import { type SeededSpot, SpotLights } from './rendering/SpotLights';
import { ambientOf, lampLight, lampsOn, StatueEyes } from './rendering/StatueEyes';
import { StatueFigure, statueReach } from './rendering/StatueFigure';
import { Strokes } from './rendering/Strokes';
import { LockSigns } from './rendering/sea/LockSigns';
import { LockWater } from './rendering/sea/LockWater';
import { Ocean } from './rendering/sea/Ocean';
import { SeaRooms } from './rendering/sea/SeaRooms';
import { SeaSpills } from './rendering/sea/SeaSpills';
import { Unveiler } from './rendering/skylinePlant';
import { hourWeights } from './rendering/structureBeyond';
import { strikeAmongTowers } from './rendering/structureStrikes';
import { lampOver, TiredLamp } from './rendering/TiredLamp';
import { VigilChairs } from './rendering/VigilChairs';
import { WaterRipples } from './rendering/WaterRipples';
import { WaterSpray } from './rendering/WaterSpray';
import { WaterSurface, waterSurfaceConfig } from './rendering/WaterSurface';
import type { Strike } from './rendering/weather/Lightning';
import type { SteamSource } from './rendering/weather/PoolMist';
import { swingTilt } from './rendering/weather/swing';
import { WeatherRig } from './rendering/weather/WeatherRig';
import { WindTurner, windTurning } from './rendering/weather/WindTurner';
import { windNowAt } from './rendering/weather/wind';
import { distanceBetween, headingOf, lerp2, yawAlong } from './shared/geometry';
import { clamp, dampFactor, lerp, middleOfSpan, smoothstep, turnTo } from './shared/math';
import { recordOf, typedKeys } from './shared/objects';
import { hash, randomSeed, SeededRandom } from './shared/random';
import { expandRect, rectContains } from './shared/rect';
import { swellAt } from './shared/swell';
import { minus, plus, toPlan } from './shared/vectors';
import { WorldClock } from './shared/WorldClock';
import type { Beast, BeastCut, ChunkContents, Lair } from './types/chunk';
import type { Door } from './types/doors';
import type { Dreamer } from './types/dreamer';
import type { Vec2, Vec3 } from './types/geometry';
import type { Hang } from './types/lights';
import type { Mood } from './types/moods';
import type { EmitterKind, SoundEmitter } from './types/samples';
import type { GlassPlace, Standing, StatueMemory } from './types/statue';
import { type StoodPlace } from './types/statue';
import type { WeatherState } from './types/weather';
import {
    type Bed,
    type ChunkCoordinates,
    type ChunkRecord,
    type Collider,
    type FootstepSurface,
    type LightFixture,
    outwardOf,
    type PlacedSpawn,
    type Seat,
    type SeatPosture,
    type Side,
    sides,
    type ZoneId,
} from './types/world';
import { ArchitectTools } from './ui/ArchitectTools';
import { EndScreen } from './ui/EndScreen';
import { Eyes } from './ui/Eyes';
import { Hud } from './ui/Hud';
import { Minimap } from './ui/Minimap';
import type { PadHands } from './ui/PadControls';
import { Prompt } from './ui/Prompt';
import { photographOf } from './ui/photograph';
import type { TitleScreen } from './ui/TitleScreen';
import { Toast } from './ui/Toast';
import { TouchControls } from './ui/TouchControls';
import { Abyss } from './world/Abyss';
import { Autopilot, type WalkGoal, type WalkStep } from './world/Autopilot';
import { airPlanOf } from './world/airPlan';
import { BeastHunt, type HeldDoor } from './world/BeastHunt';
import { BeastPack, type PackPlace } from './world/BeastPack';
import { ChunkStreamer } from './world/ChunkStreamer';
import { Company } from './world/Company';
import {
    chunkAt,
    chunkKey,
    chunksBetween,
    edgeKey,
    metersToChunk,
    neighborOf,
    offsetsWithin,
    sideFacing,
} from './world/chunkKeys';
import { type DoorEvent, DoorSystem, doorMotion, shuttingSeconds } from './world/DoorSystem';
import { DreamerStatue, type Occasion, type StatueTrial } from './world/DreamerStatue';
import { placeAtDoor } from './world/doorPlaces';
import { FallenIn } from './world/FallenIn';
import { hasRoomRound, hiddenByWalls, roughGround, walkOut } from './world/footholds';
import { Gaze } from './world/Gaze';
import { HandInHand } from './world/HandInHand';
import { HeldFast } from './world/HeldFast';
import { type HallWorld, hallAhead } from './world/hallAhead';
import { InTheGlass } from './world/InTheGlass';
import { KnockingDoors } from './world/Knocking';
import { LampWatch } from './world/LampWatch';
import { LeadingLight } from './world/LeadingLight';
import { LockPassage } from './world/LockPassage';
import { LookedAt } from './world/LookedAt';
import { LostPiece } from './world/LostPiece';
import { LurkingWolf } from './world/LurkingWolf';
import { leafShadowReach, shadeNearby, showNearby } from './world/nearby';
import { Obstacles } from './world/Obstacles';
import { PlanAhead } from './world/PlanAhead';
import { Playthrough, playthroughPace, type WalkPlace } from './world/Playthrough';
import {
    bedToComeRoundOn,
    bedToWakeIn,
    chairsRound,
    floorToWakeOn,
    type PlaceToWake,
    roomsAhead,
} from './world/placesToWake';
import {
    type AimedSeat,
    aimedSeat,
    approachTo,
    holdingHandOf,
    isHandAimed,
    leaningOn,
    type RailAhead,
    type Rest,
    railAhead,
    sittingOn,
} from './world/restingPlaces';
import { SeaDraining } from './world/SeaDraining';
import { Sensing } from './world/Sensing';
import { Shelter, showIndoors } from './world/Shelter';
import { keyOfSeat, type Rested, Sleeping } from './world/Sleeping';
import { StairPassage } from './world/StairPassage';
import { Stalker } from './world/Stalker';
import { StandInRing, type StandInWorld, standInRingConfig } from './world/StandInRing';
import { StandingBeasts } from './world/StandingBeasts';
import { StoodPlaces } from './world/StoodPlaces';
import { doorAlong, doorsBehind, lampOverWay, signsRound } from './world/signsRound';
import {
    isBeside,
    mayStand,
    middleOfOpening,
    placeForStatue,
    placeWhereStood,
    type StatueWorld,
    seatsLeft,
    turnedToWayOn,
    type WayOn,
} from './world/statuePlaces';
import { TakenByDark } from './world/TakenByDark';
import { Uncovering, wholeFrom } from './world/Uncovering';
import { type ShutDoor, Unease, type UneaseCounts, type UneaseEffects } from './world/Unease';
import { WaveFalling } from './world/WaveFalling';
import { WayAhead } from './world/WayAhead';
import { WayCome } from './world/WayCome';
import { isWellClear, type WayBody, WayFinder, type WayWish, wayPitch } from './world/WayFinder';
import { type FoundWay, WayThrough } from './world/WayThrough';
import { type WeatherNow, WeatherSpells } from './world/WeatherSpells';
import { type DreamDoor, type LayoutOverrides, WorldLayout } from './world/WorldLayout';
import { WorldPhysics } from './world/WorldPhysics';
import {
    emptySave,
    type HomeMoment,
    homeSave,
    loadSave,
    newSave,
    parseExport,
    storeSave,
    type WorldExport,
    type WorldSave,
} from './world/worldSave';

/** How thick the air is to what glows and drifts, per metre, for an eye under the sea. */
const underSeaHaze = 0.05;

/** The rooms round the player whose sky a doorway or a window may show, nearest first. */
const weatherSeenFrom = offsetsWithin(0, 4);

/** What the light of a room is multiplied by once it has warmed round someone beside the statue. */
const companyTint = [1.12, 1.01, 0.83] as const;

/** A fixed camera for screenshots and tests, skipping the title screen. Angles in radians. */
/** A pinned camera: where the player stands, on a floor `height` above the ground there, and where they look. */
export type DebugView = { position: Vec2; height: number; yaw: number; pitch: number };

/**
 * `overrides` previews one zone, archetype or mood everywhere, statues turned, or nature turned as far: such a
 * world is never saved. `oddity` lets that oddity into every room, to look at it.
 */
export type AppOptions = {
    seed: number;
    /** The kind of dream the world is, when it is made; a world already played keeps its own. */
    dream: Dream;
    picture: PictureSettings;
    drawing: Drawing;
    /** The share of the preset's resolution the picture is first drawn at (see `FramePace`). */
    sharpness: number;
    debugView?: DebugView;
    overrides?: LayoutOverrides;
    oddity?: OddityId;
    /** Leaves the light field unbaked, for comparing with flat ambient light. */
    flatLight?: boolean;
    /** Keeps every texture as it was painted rather than packed, for comparison. */
    plainTextures?: boolean;
    /** Plays this uneasy moment soon after entering and every half minute after, to try it. */
    unease?: UneaseKind;
    /** Has every sleep in the dream come to this, and come soon, to try it. */
    sleep?: SleepTrial;
    /** Has someone keeping still shown the way by this sign alone, to try it. */
    sign?: SignKind;
    /** Has the statue of the dreamer come soon and often, where and how this says, to try it. */
    statue?: StatueTrial;
    /** Opens the world at its end, awake at home, the statue taken this way: a preview, never saved. */
    home?: HomeMoment;
    /** Holds the dream's clock at this hour, to look at it. */
    hour?: HourName;
    /** Holds this weather over the open air always, to look at it. */
    weather?: WeatherState;
    /** Holds the great wave this near, from 0 to 1, to look at it. */
    wave?: number;
    /** Holds the great wave so far along its coming in, from 0 where it hangs to 1 over the beach. */
    falls?: number;
    /** Has the sea standing in the rooms let out by this many metres already, to look at it. */
    drained?: number;
    /** Starts by the lip of the sea's abyss, under `?zone=sea`, to look into it. */
    abyss?: boolean;
    /**
     * Has the great wave leave the player there as the walk begins, or in what that shore has on its bed, or on its beach with all
     * it has left there, to look at it (`design/washedUp.ts`).
     */
    washed?: WashedUp | ShoreStyle | 'beach';
    /** Has the great wave do this impossible thing off every shore, to look at it. */
    wonder?: WaveWonder;
    /** Starts the walk as this dreamer, in place of what the save remembers, to try how the dream answers them. */
    dreamer?: DreamerPresetId;
    /** Has the dream walk itself to its end, photographing one room in so many (`world/Playthrough.ts`). */
    playthrough?: number;
};

/**
 * What a world needs of the page around it: the title card and its music, which outlast every world, and
 * the way to another world, which leaves this one behind.
 */
export type AppHost = {
    title: TitleScreen;
    /** The music under the title card and the credits, begun again if it has ended; none for a pinned camera. */
    titleMusic: () => TitleMusic | undefined;
    openWorld: (seed: number, dream: Dream) => void;
    /** Opens a world read from a file, in place of any kept of the same seed and dream. */
    openCopy: (world: WorldExport) => void;
    /** Hears how far the dream has come, for the next to know where it was lost if it is. */
    reached: (stage: string) => void;
    /** Hears that the graphics card, or the browser's hold on it, is gone for good, and why. */
    lostPicture: (reason: string) => void;
    /** Hears that the player left off, paused or closing the game, and that the world is saved as they left it. */
    leftOff: () => void;
    /** Hears how sharp a picture this machine keeps up with: only just, or with time to spare. */
    keepsUp: (sharpness: number, hasTimeToSpare: boolean) => void;
};

/** Where the sea has left the player, and which way they look there if it is in no bed. */
type LeftBySea = { place: PlaceToWake; yaw: number };

/** Milliseconds of a frame laid out for each kind of work that can wait, on a machine that has them to spare. */
const waitingWork = { rooms: 6, standIns: 1.5, farWays: 1, skyline: 1, light: 2.5, air: 3 } as const;

/** What the prompt calls taking each kind of seat. */
const restLabels = { upright: 'sit', reclined: 'lie back', lying: 'lie down' } as const satisfies Record<
    SeatPosture,
    string
>;

/** The bedroom's door, onto the rest of the house. */
const bedroomDoorKey = edgeKey(bedroomConfig.chunk, bedroomConfig.door.side);
/** The front door of the house at night, onto the dream. */
const frontDoorKey = edgeKey(bedroomConfig.house, bedroomConfig.frontDoor.side);
/** A point `[x, z]` of a chunk of the home, in the world. */
const inChunk = (chunk: ChunkCoordinates, [x, z]: Vec2): Vec2 => [
    chunk.x * worldConfig.chunkSize + x,
    chunk.z * worldConfig.chunkSize + z,
];
/** The middle of an opening in the wall of a chunk of the home, in the world. */
const middleOf = (chunk: ChunkCoordinates, { side, span }: { side: Side; span: readonly [number, number] }): Vec2 => {
    const [x, , z] = wallFacePoint(side, middleOfSpan(span), 0);
    return inChunk(chunk, [x, z]);
};
/** The middle of the bedroom window: where the birds sing in the real bedroom. */
const bedroomWindow = middleOf(bedroomConfig.chunk, bedroomConfig.window);
/** The middle of the bedroom door, and of the front door: where the knock may come from that wakes the sleeper. */
const bedroomDoor = middleOf(bedroomConfig.chunk, bedroomConfig.door);
const frontDoor = middleOf(bedroomConfig.house, bedroomConfig.frontDoor);
/** The alarm clock on the nightstand, ticking in the real bedroom. */
const bedroomClock = inChunk(bedroomConfig.chunk, alarmClock);
/** The house's windows, in the world: the birds sing outside the nearest. */
const houseWindowsInWorld: Vec2[] = houseWindows.map((window) => inChunk(bedroomConfig.house, window));
/** Seconds the lamps round a wreck sag and stutter at each of its cries. */
const powerDrawn: Record<BeastCry, number> = { rouses: 4.2, stands: 1.2, catches: 1, stumbles: 0.4, falls: 0.9 };
/** How near its open front door someone awake at home goes out through it, in metres. */
const goesOutWithin = 0.8;
/** How loud the goat's hooves and screams are `metres` of way off, and how far off they sound, from 0 to 1. */
const levelOff = (metres: number): number => 1 / (1 + 0.05 * metres);
const farness = (metres: number): number => smoothstep(8, 44, metres);
/** The player's radius, as doors see it when they swing towards them. */
const playerRadius = 0.3;
/** Seconds settled in a rest before the hint to get up fades, leaving the view to itself. */
const restHintSeconds = 3;
const musicStorageKey = 'liminal.music';
const saveIntervalSeconds = 5;
/** How many metres round the eye the haze keeps clear of with the player well inside a cabin: about to its walls. */
const shelteredReach = 5;
/** How long the floor's mirror takes to fade out of one floor's height, and again into the next's. */
const mirrorFadeSeconds = 0.6;
/** How far the plane it mirrors in may move from one step to the next and take the mirror along, in metres. */
const mirrorFollows = 0.01;

/** What pressing E would do: lie down in the bed, work a door, sit down, lean on a rail, take a hand, or get up. */
type Action =
    | { kind: 'bed'; home: PlacedSpawn & { bed: Bed } }
    | { kind: 'door'; door: Door }
    | { kind: 'seat'; aimed: AimedSeat }
    | { kind: 'rail'; ahead: RailAhead }
    | { kind: 'hand'; statue: Standing }
    | { kind: 'rise' };

/**
 * One world: builds every system, wires them together and runs the frame loop, until `dispose` leaves the
 * world behind for another.
 */
export class App {
    private readonly scene = new Scene();
    private readonly camera = new PerspectiveCamera(fieldOfViewAt(1), 1, 0.05, farPlane);
    private readonly shared = createSharedUniforms();
    private readonly ripples = new WaterRipples(this.shared);
    private readonly lookDirection = new Vector3();
    /** The deepest the player has waded since stepping in, for how much water runs off them coming out. */
    private deepestWade = 0;
    private readonly layout: WorldLayout;
    private readonly library: MaterialLibrary;
    private readonly streamer: ChunkStreamer;
    /** The plan ahead, worked out off the page. */
    private readonly plans: PlanAhead;
    private readonly strokes = new Strokes();
    private readonly standIns: StandInRing;
    /** The ways over the clouds, running on past the last of the other stand-ins. */
    private readonly farWays: StandInRing;
    /** Shows what stands on the skyline once its shaders are compiled. */
    private readonly unveiler = new Unveiler((mesh) => this.shaders.warm(mesh));
    private readonly skyline: Skyline;
    private readonly cathedrals: ChimneyCathedrals;
    private readonly input: PlayerInput;
    /** The floors and colliders of the loaded chunks, and the doors as they stand. */
    private readonly physics = new WorldPhysics({
        around: (position, radius) => this.streamer.around(position, radius),
        chunkAt: (position) => this.streamer.chunkAt(position),
        moving: (position) => [
            ...this.doors.colliders(this.streamer.around(position).flatMap((chunk) => chunk.doors)),
            ...this.statueColliders(),
            ...this.pieceColliders(),
            ...this.vigilColliders(),
            ...(this.beastHunt?.colliders() ?? []),
            ...(this.lurkingWolf?.colliders() ?? []),
        ],
    });
    /** Brings the player away from anywhere no way leads out of, every door of the world taken as open. */
    private readonly heldFast = new HeldFast(
        new WorldPhysics({
            around: (position, radius) => this.streamer.around(position, radius),
            chunkAt: (position) => this.streamer.chunkAt(position),
        }),
    );
    /** Brings the player back from the foot of a crack in the ground. */
    private readonly fallenIn = new FallenIn(this.physics);
    private readonly player: PlayerController;
    private readonly atmosphere: AtmosphereRig;
    private readonly fireballs: Fireballs;
    /** The way through the locks between the bottom of the sea and the dry, and the water in the one the player is in. */
    private readonly locks: LockPassage;
    private readonly stairs: StairPassage;
    private readonly lockWater: LockWater;
    private readonly lockSigns: LockSigns;
    /** The sea, seen and walked down into. */
    private readonly ocean: Ocean;
    /** The great wave, where it comes in over the last shore. */
    private readonly waveFalling: WaveFalling;
    /** How a beast that has sprung at the player throws them down, while it does. */
    private struck?: Quake;
    /** Whether the great wave has gone over a shore that still stands as it tore it, for the player to see. */
    private isShoreTorn = false;
    private readonly seaDraining: SeaDraining;
    private readonly seaRooms: SeaRooms;
    /** Seconds since it last broke into a wave at the door it goes out or comes in by. */
    private sinceStirred = 0;
    private readonly seaSpills: SeaSpills;
    /** What waits past the lip of the sea's abyss. */
    private readonly abyss = new Abyss({
        call: (far) => this.audio.fromTheAbyss?.call(this.abyssBearing, far),
        click: () => this.audio.fromTheAbyss?.click(this.abyssBearing),
        strike: (seconds) => this.audio.fromTheAbyss?.strike(this.abyssBearing, seconds),
        take: () => this.takenByTheGreatThing(),
    });
    /** The beach nearest the lip the player is at, for them to be washed up on, and which chunk it was looked for from. */
    private beachAbove?: { from: string; beach: ReturnType<WorldLayout['beachNear']> };
    private readonly fixtureLights: FixtureLights;
    private readonly spotLights: SpotLights;
    /** The wind, the showers, and what hangs in the air around the player. */
    /** What every cloud marched through is made of. */
    private readonly cloudNoise = new CloudNoise();
    private readonly weather: WeatherRig;
    /** Which weather is over the open air, and how it turns as the player walks. */
    private readonly weatherSpells: WeatherSpells;
    private weatherState: WeatherState = 'clear';
    /** What falls through the open doors between the hallways of home and the dream. */
    private doorwaySpots: SeededSpot[] = [];
    private readonly lightField: LightField;
    private readonly pointReach: PointReach;
    private readonly waterSurface: WaterSurface;
    private readonly spray: WaterSpray;
    private readonly contactShadows: ContactShadows;
    private readonly reflection: PlanarReflection;
    private readonly mirrors: MirrorProbe | undefined;
    private readonly sheens: RoomSheens | undefined;
    /** Lights the spots nearest the player, as they were last lit. */
    private lightSpots: () => void = () => undefined;
    private readonly post: PostProcessing;
    private readonly shaders: ShaderWarmer;
    private readonly audio = new AudioEngine();
    /** What each emitter of the loaded chunks plays, settled the first time it is within earshot; `null` if silent. */
    private readonly programmes = new WeakMap<SoundEmitter, Programme | null>();
    private readonly eyes: Eyes;
    private readonly toast: Toast;
    private readonly hud: Hud;
    private readonly minimap: Minimap;
    private readonly title: TitleScreen;
    /** Every listener on the window and the document, taken away with the world. */
    private readonly listening = new AbortController();
    private disposed = false;
    private readonly ending: EndScreen;
    /** Architect mode, behind a key no list of controls mentions. */
    private readonly architect: ArchitectTools;
    private readonly doors: DoorSystem;
    private readonly touchControls: TouchControls;
    private readonly prompt: Prompt;
    /** The uneasy moments, and what the one playing does to the light and the picture. */
    private readonly unease: Unease;
    /** What the dream has learnt of how the player meets each kind of uneasy moment. */
    private readonly reactions: LearntReactions;
    private uneaseEffects: UneaseEffects = { power: 1, dread: 0 };
    private readonly dreamLens = new DreamLens();
    /** How far the dreamer's eye bends the view by now. */
    private bend = 0;
    /** The lamps the dark that follows has taken, when one was last heard to die, and where the player last stood. */
    private readonly deadLamps = new Set<LightFixture>();
    private lastLampHeard = Number.NEGATIVE_INFINITY;
    private lastFooting?: Vec2;
    /** A figure seen at the edge of sight in one of them. */
    private readonly glimpse: Glimpse;
    /** The stone wolves and the wrecks that may wake, those that hunt, and how each of these is drawn. */
    private readonly standingBeasts: StandingBeasts;
    private readonly beastFigures: readonly BeastFigure[];
    private readonly beastHunt: BeastPack;
    /** The wolf that waits in the tunnel out of the swamp. */
    private readonly lurkingWolf: LurkingWolf;
    /** The wreck that last drew on the lamps round it: where, when and for how many seconds. */
    private draws: { at: Vec2; since: number; seconds: number } = { at: [0, 0], since: 0, seconds: 0 };
    /** The goat of hell, coming from far off, and the rooms a beast may drag the player back to. */
    private readonly stalker: Stalker;
    private readonly wayCome = new WayCome((feet) =>
        hasRoomRound(this.physics, feet, worldConfig.bodyHeight, roughGround),
    );
    /** The statue of the dreamer: what it remembers, its comings and goings, and how it is drawn. */
    private readonly statueMemory: StatueMemory;
    private readonly statue: DreamerStatue;
    private readonly statueFigure: StatueFigure;
    private readonly statueEyes: StatueEyes;
    private readonly glassEyes: StatueEyes;
    /** The dark taking the statue before the player's eyes, once in a world. */
    private readonly taken: TakenByDark;
    private readonly takenFigure: StatueFigure;
    private readonly takenEyes: StatueEyes;
    /** The lamps that shine on the statue where it stands, among the chunks built then. */
    private litBy?: { standing: Standing; version: number; lamps: ReturnType<typeof lampsOn> };
    /** The one who stands in a looking-glass and nowhere else. */
    private readonly inTheGlass: InTheGlass;
    private readonly glassFigure: StatueFigure;
    /** A piece the statue lost, lying where the player is to come upon it. */
    private readonly lostPiece: LostPiece;
    private readonly pieceFigure: StatueFigure;
    /** How the room answers someone sitting beside it, the lamp dim until then, and how much sound is left. */
    private readonly company = new Company();
    /** The hand of the statue in the player's, and the places they lingered in. */
    private readonly handInHand = new HandInHand();
    private readonly stoodPlaces = new StoodPlaces();
    private readonly tiredLamp: TiredLamp;
    /** The bench whose lamp was last chosen. */
    private dimmedFor?: Standing;
    private soundLeft = 1;
    private readonly shelter = new Shelter();
    /** The lamp over the way on, for someone who is getting nowhere. */
    private readonly leadingLight = new LeadingLight();
    /** The way on foot out of the room the player is in. */
    private readonly wayThrough = new WayThrough((room) => this.beginWayThrough(room));
    /** What shows the way on to someone keeping still, and the wind that may come round to it. */
    private readonly sensing: Sensing;
    private readonly windTurner = new WindTurner();
    private wind = windNowAt(0);
    /** How far the wind has risen to be followed, from 0 to 1, and whether the weather stands upwind and would swing round with it. */
    private windRises = 0;
    private skyComesFromWind = false;
    private wasStill = false;
    /** The doors that knock as the player walks by. */
    private readonly knocking: KnockingDoors;
    /** Sleep in the dream, the knock that wakes them from it, and the chairs that have come round the bed by then. */
    private readonly sleeping: Sleeping;
    private readonly vigil: VigilChairs;
    /** The bed they lie in or last lay in, and when they last looked about. */
    private bedSeat?: Seat;
    private looksAbout = false;
    /** Whether the chairs are to be gone as soon as nobody sees them. */
    private vigilOver = false;
    /** How much light sleep leaves the lamps and how far it has closed the dark in, easing from one to the next. */
    private sleepLamps = 1;
    private sleepDread = 0;
    /** What the dream remembers of how it is walked, which leans the places not yet built. */
    private readonly dreamer: Dreamer;
    /** What holds the player's eye, and for how long. */
    private readonly gaze = new Gaze((from, to) => this.inSight(from, to));
    private picture: PictureSettings;
    private framesDrawn = 0;
    /** How much of what can wait each frame has time for, unless nobody is walking it. */
    private readonly pace: FramePace;
    /** Milliseconds this frame has spent on what can wait. */
    private waitingWork = 0;
    private sharpness: number;
    /** Whether the picture is to be another size from the next frame on. Made so once one is drawn, that one would be shown blank. */
    private isResharpened = false;
    private seconds = 0;
    private readonly wantsStillness = matchMedia('(prefers-reduced-motion: reduce)');
    private lastFrameMilliseconds = performance.now();
    private readonly clock = new WorldClock();
    private stepsInFrame = 1;
    private lastSaveSeconds = 0;
    private lastOverlaySeconds = 0;
    private lastTidySeconds = 0;
    /** How far along the band the player last stood, in chunks, for the dead ends they walk past. */
    private alongBand?: number;
    /** The chunk the player stood in last frame: the dreamer chooses the way ahead on stepping into another. */
    private lastChunk?: ChunkCoordinates;
    /** The chunk whose echo is heard, by its key. */
    private heardRoom?: string;
    /** The haze that draws back from the megastructure, and how deep in it the room last asked about lies (`depthHere`). */
    private readonly uncovering = new Uncovering();
    /** The long crossing nearest to the room it was last sought from. */
    private causeway?: CausewayLine;
    private soughtFrom?: string;
    private readonly lampWatch = new LampWatch();
    private readonly causewaySides: CausewaySides;
    private plumbed?: { key: string; depth: number };
    /** Whether the exit is a few rooms off on foot, worked out only for someone due a last meeting with the statue. */
    private nearExit = false;
    /** Whether the walk is still on the streets of home, on the way out, where nobody and nothing is met. */
    private isSettingOff = false;
    private zone: ZoneId = 'spa';
    /** How often what stands in a cabin has come into sight or gone out of it. */
    private indoorsShown = 0;
    /** Counts the times leaves began or stopped throwing their shadows (`world/nearby.ts`). */
    private leavesShaded = 0;
    /** How often something on the shore has given way before the great wave, whose shadow goes with it. */
    private piecesGiven = 0;
    /** Whether the graphics card is gone, and the view with it. */
    private hasLostPicture = false;
    /** The versions of the streamer and the statue when the sun's shadows last heard of them. */
    private castersVersion = '';
    /** Whether anything that throws a shadow came, went or moved since the lamps' shadows last heard. */
    private haveCastersMoved = false;
    /** Off while the player stands in the exit's light, so stepping back out and in again is needed. */
    private exitArmed = false;
    /** Whether the haze has found the player's level once; until then it jumps there. */
    private hazeSettled = false;
    /** How far the floor's mirror has faded in at its height, from 0 to 1. */
    private mirrorPresence = 1;
    /**
     * Getting into or out of bed: while it plays, the eye moves on its own and the controls are set aside.
     * `then` runs once it is done, with the pose it ended in.
     */
    private bedScene?: { eye: EyeSequence; then: (last: EyePose) => void };
    /** Sitting, lying back or leaning on a rail, until the player is back on their feet. */
    private repose?: Repose;
    /** Whether the movement keys have been let go since sitting down, so that pressing one again gets up. */
    private movementReleased = false;
    private readonly drowsiness = new Drowsiness();
    /** The dream walking itself, and the record of it. */
    private readonly selfWalk?: { pilot: Autopilot; record: Playthrough } & Pick<WalkStep, 'forward' | 'crouching'>;

    private constructor(
        private readonly root: HTMLElement,
        private readonly options: AppOptions,
        private readonly renderer: WebGPURenderer,
        private readonly host: AppHost,
        period: number,
    ) {
        this.picture = options.picture;
        this.sharpness = options.sharpness;
        this.pace = new FramePace(period, options.sharpness, {
            resharpen: (sharpness) => {
                this.sharpness = sharpness;
                this.isResharpened = true;
                host.keepsUp(sharpness, false);
            },
            trusted: (sharpness) => host.keepsUp(sharpness, true),
        });
        this.audio.musicEnabled = storedMusicOn();
        const { preset } = this;
        this.configureRenderer();
        for (const layer of [reflectiveLayer, airLayer, weatherLayer, standInLayer, mirrorLayer])
            this.camera.layers.enable(layer);
        this.layout = new WorldLayout(
            options.seed,
            options.home
                ? homeSave(options.home)
                : options.washed && !options.overrides?.zone
                  ? newSave(options.dream)
                  : this.previewing
                    ? this.previewedSave()
                    : options.playthrough
                      ? (parseExport(globalThis.walkedSoFar ?? '') ?? newSave(options.dream))
                      : loadSave(options.seed, options.dream),
            options.overrides,
        );
        const { workers } = preset;
        const drawers = hireDrawers(workers.chunks, workers.tenure?.chunks);
        this.plans = new PlanAhead(this.layout, options.overrides, workers.plansApart ? hireDrawers(1) : drawers);
        this.layout.save.doors ??= {};
        this.dreamer = this.startingDreamer(options.dreamer);
        // Sleep tried out leaves what the world remembers alone.
        if (!options.sleep) this.layout.save.dreamer = this.dreamer;
        this.doors = new DoorSystem(this.layout.save.doors, (this.layout.save.locked ??= []));
        this.doors.onEvent = (event) => this.hearDoor(event);
        this.library = new MaterialLibrary(
            this.shared,
            this.renderer.getMaxAnisotropy(),
            preset.textureDetail,
            preset.workers,
            // Only a room about to be stepped into is shown before its textures are there.
            () => this.strokes.note(0),
            options.plainTextures ? undefined : blockFamilyOf(this.renderer),
        );
        this.streamer = new ChunkStreamer(
            this.scene,
            this.layout,
            this.library,
            preset.geometryDetail,
            drawers,
            options.oddity,
            (group, wanted, away) => this.shaders.warm(group, wanted, away),
            (metres) => this.strokes.note(metres),
            this.plans,
            // Mirrors and the lamps' shadows look for them.
            preset.mirrorTexels > 0 || lampShadowsFor(preset, options.picture.lampShadows) > 0,
        );
        this.causewaySides = new CausewaySides(this.scene, this.library.get('endlessView'));
        this.standIns = this.createStandIns(preset.standInRadius);
        this.farWays = this.createFarWays(preset.farWayRadius);
        this.skyline = this.createSkyline(preset.standInRadius);
        this.cathedrals = new ChimneyCathedrals(
            this.scene,
            (coordinates) => {
                const zone = this.layout.zoneOf(coordinates);
                return !this.layout.isGone(coordinates) && (zones[zone].partOf ?? zone) === roofChimneyConfig.zone;
            },
            this.library,
            this.shared,
            this.layout.seed,
            standInLayer,
            this.unveiler,
        );
        this.selfWalk = this.createSelfWalk();
        this.input = new PlayerInput(this.renderer.domElement, this.selfWalk && (() => this.selfWalkIntent()));
        this.player = this.createPlayer();
        this.listenToFeet();
        this.atmosphere = this.createAtmosphere(preset.shadowMapSize);
        this.fireballs = new Fireballs(this.scene, this.shared, airLayer);
        this.ocean = this.createOcean();
        this.locks = new LockPassage({
            chunkAt: (position) => this.streamer.chunkAt(position),
            ensure: (coordinates) => this.streamer.ensure(coordinates),
            isBuilt: (coordinates) => this.streamer.isBuiltRound(coordinates),
            doors: this.doors,
            layout: this.layout,
            arrive: (position, turned) => this.comeThroughLock(position, turned),
        });
        this.stairs = new StairPassage({
            chunkAt: (position) => this.streamer.chunkAt(position),
            ensure: (coordinates) => this.streamer.ensure(coordinates),
            isBuilt: (coordinates) => this.streamer.isBuiltRound(coordinates),
            doors: this.doors,
            layout: this.layout,
            carry: (position, turned) => this.comeUpStair(position, turned),
            draw: Math.random,
        });
        const lockSigns = createLockSigns();
        this.lockSigns = new LockSigns(this.scene, this.shared, lockSigns, airLayer);
        this.lockWater = new LockWater(
            this.scene,
            this.shared,
            this.locks.lock.basin,
            airLayer,
            lockSigns,
            (at, level) => this.spray.burst(at, level, this.seconds, 0.4),
        );
        this.fixtureLights = new FixtureLights(preset.pointLights);
        this.spotLights = new SpotLights(this.shared);
        this.weather = new WeatherRig(
            this.scene,
            this.shared,
            weatherLayer,
            preset.particles,
            [0, reflectiveLayer],
            this.renderer,
            this.cloudNoise,
        );
        this.waveFalling = this.createWaveFalling();
        if (options.drained !== undefined) this.layout.save.drained = options.drained;
        this.seaDraining = new SeaDraining(this.layout.save);
        this.seaRooms = new SeaRooms(this.shared);
        this.weatherSpells = new WeatherSpells(new SeededRandom(hash(options.seed, 'weather')), options.weather);
        this.lightField = new LightField(this.renderer, this.shared, options.seed, {
            chunks: () => this.streamer.chunks,
            chunk: (coordinates) => this.streamer.chunk(coordinates),
            isOutdoor: (coordinates) => zones[this.layout.chunk(coordinates).zone].enclosure === 'outdoor',
            plan: airPlanOf(this.layout),
            albedo: (key) => this.library.albedo(key),
            onStroke: ({ coordinates }) =>
                this.strokes.note(metersToChunk([this.player.position.x, this.player.position.z], coordinates)),
        });
        this.pointReach = new PointReach(this.renderer, this.shared, this.fixtureLights.lamps);
        this.contactShadows = new ContactShadows(
            this.renderer,
            this.shared,
            this.fixtureLights.lamps,
            this.castLampShadows(lampShadowsFor(preset, options.picture.lampShadows)),
        );
        this.contactShadows.enabled = preset.contactShadows || this.contactShadows.reachesFar;
        const haze = hazeOf(this.renderer, this.shared);
        this.reflection = new PlanarReflection(
            this.renderer,
            this.shared,
            haze,
            preset.reflectionScale,
            this.atmosphere.sky,
            0,
            [airLayer, mirrorLayer],
        );
        this.mirrors = preset.mirrorTexels
            ? new MirrorProbe(
                  this.renderer,
                  this.shared,
                  haze,
                  preset.mirrorTexels,
                  [reflectiveLayer, airLayer, inGlassLayer],
                  (key) => this.library.roleOf(key).mirror,
              )
            : undefined;
        this.sheens = preset.sheenTexels
            ? new RoomSheens(this.renderer, this.shared, haze, preset.sheenTexels, [reflectiveLayer, airLayer], {
                  chunks: () => this.streamer.chunks,
                  isLit: (chunk) => this.lightField.isSettled(chunk),
                  ceilingOf: (chunk) => zones[this.layout.chunk(chunk.coordinates).zone].ceilingHeight,
                  lampsFrom: (position, draw) => this.lampsFrom(position, draw),
              })
            : undefined;
        this.waterSurface = new WaterSurface(this.renderer, this.shared, preset.waterTexels);
        this.spray = new WaterSpray(this.scene, this.shared, weatherLayer, preset.particles);
        this.seaSpills = this.createSeaSpills();
        this.post = new PostProcessing(
            this.renderer,
            this.scene,
            this.camera,
            preset,
            // A phone drawn to as lightly as it goes has closed a dream already, and four samples a pixel take the most.
            options.drawing === 'plain' && options.picture.edges === 'fine'
                ? { ...options.picture, edges: 'light' }
                : options.picture,
            this.shared,
            this.cloudNoise,
            haze,
        );
        this.shaders = new ShaderWarmer(this.renderer, this.scene, () => [
            this.post.scene,
            this.reflection.pass,
            ...(this.mirrors ? [this.mirrors.pass] : []),
        ]);
        this.eyes = new Eyes(root);
        this.toast = new Toast(root);
        this.touchControls = this.createTouchControls(root);
        this.prompt = new Prompt(root, () => this.doAsPrompted());
        this.hud = new Hud(root);
        this.minimap = new Minimap(root, this.layout);
        this.title = host.title;
        this.ending = new EndScreen(root, {
            newWorld: () => {
                const { dream } = this.layout;
                host.openWorld(randomSeed(), dream.kind === 'curated' ? defaultDream : dream);
            },
        });
        this.architect = this.createArchitect(root);
        this.glimpse = new Glimpse(this.scene);
        this.beastFigures = Array.from(
            // One more than hunt together, for the wolf in the tunnel.
            { length: packSize + 1 },
            () =>
                new BeastFigure(
                    this.scene,
                    this.library,
                    this.shared,
                    (cut) => this.streamer.carveBeast(cut),
                    (mesh) => this.shaders.warm(mesh),
                ),
        );
        // Moments tried out, or played in a preview, leave what the world remembers alone.
        const { save } = this.layout;
        const passing = this.previewing || options.unease !== undefined;
        this.standingBeasts = new StandingBeasts(
            {
                around: (position) => this.streamer.around(position, 2),
                couldBeSeen: (standing) => this.couldBeSeen(standing),
                sees: (standing, within) => this.offCentre(standing, 0.6, within) !== undefined,
            },
            passing ? [] : (save.wolvesGone ??= []),
        );
        this.beastHunt = new BeastPack(
            packSize,
            (index, place) => this.createBeastHunt(this.beastFigures[index], place),
            () => this.standingBeasts.behind,
        );
        this.lurkingWolf = this.createLurkingWolf(this.beastFigures[packSize], passing ? {} : save);
        this.stalker = this.createStalker(options.unease === 'goat');
        this.reactions = passing ? {} : (save.reactions ??= {});
        this.unease = this.createUnease(passing ? {} : (save.unease ??= {}), options.unease);
        this.knocking = this.createKnocking();
        this.sensing = this.createSensing(options.sign);
        this.sleeping = this.createSleeping(options.sleep);
        this.vigil = new VigilChairs(this.scene, this.library, (mesh) => this.shaders.warm(mesh));
        this.statueEyes = new StatueEyes(this.shared, 0);
        this.glassEyes = new StatueEyes(this.shared, inGlassLayer);
        this.statueFigure = this.createStatueFigure(this.statueEyes);
        this.glassFigure = this.createStatueFigure(this.glassEyes, inGlassLayer);
        this.tiredLamp = new TiredLamp(this.shared);
        this.statueMemory = this.previewing || options.statue ? freshStatue() : (save.statue ??= freshStatue());
        this.statue = this.createStatue(options.statue);
        this.takenEyes = new StatueEyes(this.shared, 0, takenConfig.eyes);
        this.takenFigure = this.createStatueFigure(this.takenEyes);
        this.taken = this.createTaken(options.statue);
        this.pieceFigure = this.createStatueFigure();
        this.lostPiece = this.createLostPiece(options.statue);
        this.inTheGlass = new InTheGlass(
            this.statueMemory,
            {
                prepare: (poses, stateOf) => this.glassFigure.prepare(poses, stateOf),
                isReady: (pose, state) => this.glassFigure.isReady(pose, state),
                couldBeSeen: (place) => this.isGlassNearView(place),
                arrive: (pose, standing, state) => this.glassFigure.show(pose, standing, state),
                leave: () => this.glassFigure.hide(),
            },
            this.previewing,
        );
        this.bindEvents();
    }

    private createTouchControls(root: HTMLElement): TouchControls {
        const putAway = () => {
            if (this.input.heldByTouch) this.input.releaseLock();
            this.audio.suspend();
        };
        return new TouchControls(
            root,
            this.input,
            { use: () => this.doAsPrompted(), toggleMap: () => this.toggleMap(), putAway },
            this.listening.signal,
        );
    }

    /** What the stand-ins of every kind ask of the world. */
    /** The world as a ring of stand-ins that shows `drawing` of it asks about it. */
    private standInWorld(drawing: FarDrawing): StandInWorld {
        return {
            plannedInfo: (coordinates) => this.layout.plannedInfo(coordinates),
            planAfar: this.plans.isThere ? (wanted) => this.plans.glimpse(wanted, drawing) : undefined,
            isBuilt: (coordinates) => !!this.streamer.chunk(coordinates),
            isGone: (coordinates) => this.layout.isGone(coordinates),
            builds: () => this.streamer.version,
        };
    }

    /** Rough stand-ins carrying the world on, `radius` chunks out, past the chunks built round the player. */
    private createStandIns(radius: number): StandInRing {
        const material = createStandInMaterial(this.shared, { reachMeters: radius * worldConfig.chunkSize });
        return new StandInRing(this.scene, this.standInWorld('likeness'), this.library, {
            radius,
            sectorChunks: 6,
            coarseFrom: standInRingConfig.coarseFrom,
            draw: farDrawings.likeness,
            material,
        });
    }

    /** The ways over the clouds, `radius` chunks out, thinning away into the air at the last. */
    private createFarWays(radius: number): StandInRing {
        return new StandInRing(this.scene, this.standInWorld('ways'), this.library, {
            radius,
            sectorChunks: 8,
            draw: farDrawings.ways,
            includes: (coordinates) => this.layout.carriesWay(coordinates),
            material: createStandInMaterial(this.shared, farWayLook(this.shared, radius * worldConfig.chunkSize)),
            isPastFarPlane: true,
            // Over the sky, and under whatever else is seen through, as the glass of the ways underfoot.
            renderOrder: -5,
            // After every room on the way: the far ways can come late, and the next room cannot.
            warm: (mesh) => this.shaders.warm(mesh, undefined, () => Number.MAX_VALUE),
        });
    }

    /** What stands on the roofs of the works, as far out as the stand-ins of those roofs reach. */
    private createSkyline(radius: number): Skyline {
        return new Skyline(
            this.scene,
            {
                plannedRoof: (coordinates) => {
                    if (this.layout.isGone(coordinates) || this.layout.zoneOf(coordinates) !== roofChimneyConfig.zone)
                        return undefined;

                    const { elevation, zone } = this.layout.plannedInfo(coordinates);
                    return elevation + zone.ceilingHeight;
                },
                builtRoof: (coordinates) => this.streamer.chunk(coordinates)?.walls.roof?.height,
            },
            this.library,
            this.shared,
            this.layout.seed,
            radius,
            standInLayer,
            this.unveiler,
        );
    }

    /** Has the cathedrals of chimneys stand past the works as far as the works lie round the player. */
    private raiseCathedrals(deltaSeconds: number, instant: boolean): void {
        const { x, z } = this.player.position;
        const land = this.shared.u_smog.value.y;
        this.cathedrals.update([x, z], land, this.seconds, deltaSeconds, instant);
    }

    /** The architect's tools, editing this world's plan and saving every change. */
    private createArchitect(root: HTMLElement): ArchitectTools {
        return new ArchitectTools(root, {
            layout: this.layout,
            streamer: this.streamer,
            toast: this.toast,
            focus: () => ({ position: [this.player.position.x, this.player.position.z], yaw: this.player.yaw }),
            save: () => {
                this.atmosphere.invalidate();
                this.ocean.invalidate();
                this.save();
            },
            openWorld: (world) => this.host.openCopy(world),
            signal: this.listening.signal,
        });
    }

    /** The director of uneasy moments, acting through the sound, the doors and the figure at the edge of sight. */
    private createUnease(counts: UneaseCounts, only?: UneaseKind): Unease {
        return new Unease(
            {
                sound: (sound) => this.audio.uneasy(sound),
                hush: (level, seconds) => this.audio.hush(level, seconds),
                step: (surface, intensity, echo) =>
                    this.audio.footstep(surface, intensity, { echo, wetness: this.player.feetWetness }),
                shutDoorBehind: (lock, variation) => this.shutDoorBehind(lock, variation),
                glimpse: (variation) => this.placeGlimpse(variation),
                glimpseLookedAt: () => this.glimpse.wasLookedAt,
                hunt: (variation, key) => this.beastHunt.begin(variation, key, this.feet),
                hunting: () => this.beastOut(),
                callOff: () => this.beastHunt.abandon(),
                flood: () => this.floodRooms(),
            },
            { counts, reactions: this.reactions, only },
        );
    }

    /** A beast that hunts the player over the floors of the built chunks, where its kind does and never up to a cabin. */
    private createBeastHunt(figure: BeastFigure, { hasRoom, isHeard }: PackPlace): BeastHunt {
        const sound = ([x, , z]: Vec3) => this.placeSound([x, z]);
        return new BeastHunt({
            physics: this.physics,
            mayGo: (at, kind) => this.huntsAt([at[0], at[2]], kind) && !this.isNearRefuge(at) && hasRoom(at),
            mayRear: (at) => this.mayRear([at[0], at[2]]),
            couldBeSeen: (standing) => this.couldBeSeen(standing),
            offCentre: (standing) => this.offCentre(standing, 0.6, huntConfig.lost),
            figure: {
                prepare: (cut) => figure.prepare(cut),
                show: (cut) => figure.show(cut),
                hide: () => figure.hide(),
                pose: (standing, pose, burning, isSeen) =>
                    figure.pose(standing, pose, { burning, isSeen, eye: this.camera.position }),
            },
            statues: this.standingBeasts,
            growl: (from) => {
                if (!isHeard()) return;
                if (!from || !this.hears(from.kind)) {
                    this.audio.growl(undefined);
                    return;
                }
                const { feet } = from;
                const metres = this.metresTo([feet[0], feet[2]]);
                const carried = { at: this.heardOff([feet[0], feet[2]], metres), metres, far: farness(metres) };
                this.audio.growl({ ...from, at: sound(feet), carried });
            },
            tread: (kind, [x, , z], weight) => this.hearTread(kind, [x, z], this.metresTo([x, z]), weight),
            scrape: (kind, [x, , z]) => {
                const distance = this.metresTo([x, z]);
                this.audio.scrape(kind, this.heardOff([x, z], distance), farness(distance));
            },
            cry: (kind, [x, , z], cry) => {
                const distance = this.metresTo([x, z]);
                this.audio.cry(kind, cry, this.heardOff([x, z], distance), farness(distance));
                this.draws = { at: [x, z], since: this.seconds, seconds: powerDrawn[cry] };
            },
            maul: (kind, at, seconds) => this.audio.maul(kind, sound(at), seconds),
            findWay: (kind, from, to) =>
                this.findWay(
                    kind,
                    from,
                    to,
                    ([x, y, z]) => Math.hypot(x - to[0], z - to[2]) < 0.5 && Math.abs(y - to[1]) < 1,
                ),
            doorBefore: (kind, at, towards) => this.doorBefore(kind, at, towards),
            dragOff: (kind) => this.dragOff(kind),
            over: (how, at) => this.stalker.over(how, at),
        });
    }

    /** The wolf in the tunnel out of the swamp, that comes for whoever looks in. */
    private createLurkingWolf(figure: BeastFigure, memory: { wolfSlain?: true }): LurkingWolf {
        const { stone, breed, eyes: burnIn } = lurkingConfig;
        const cut: BeastCut = { stone, breed };
        return new LurkingWolf(
            {
                physics: this.physics,
                figure: {
                    prepare: () => figure.prepare(cut),
                    show: () => figure.show(cut),
                    hide: () => figure.hide(),
                    pose: ({ standing, pose, ...eyes }) =>
                        figure.pose(standing, pose, {
                            ...eyes,
                            colors: burnIn.colors,
                            isSeen: true,
                            eye: this.camera.position,
                        }),
                },
                couldBeSeen: (standing) => this.couldBeSeen(standing),
                readyVoice: () => this.audio.readyBeast('wolf'),
                growl: (from) => {
                    if (!from) {
                        this.audio.growl(undefined);
                        return;
                    }
                    const at: Vec2 = [from.feet[0], from.feet[2]];
                    const metres = this.metresTo(at);
                    const carried = { at: this.heardOff(at, metres), metres, far: farness(metres) };
                    this.audio.growl({ ...from, kind: 'wolf', slowing: 0, at: this.placeSound(at), carried });
                },
                maul: ([x, , z], seconds) => this.audio.maul('wolf', this.placeSound([x, z]), seconds),
                slain: (lair) => this.comeRoundBeside(lair),
            },
            memory,
        );
    }

    /** In the dark the wolf dies on a broken bough, and the player comes round on the ground beside it, looking at it. */
    private comeRoundBeside({ wakes, dead }: Lair): void {
        const { dark, hurts } = lurkingConfig.after;
        const { feet } = dead;
        const yaw = yawAlong([feet[0] - wakes[0], feet[2] - wakes[2]]);
        this.repose = undefined;
        this.lastFooting = undefined;
        this.player.teleport(wakes, yaw);
        this.player.stamina.hurt(hurts);
        this.audio.cry('wolf', 'falls', { ...this.placeSound([feet[0], feet[2]]), level: 1 }, 0);
        this.playScene(comingRound(wakes, yaw, dark), ({ yaw: looks, pitch }) => {
            this.player.teleport(wakes, looks, pitch);
            this.eyes.opennessAfterBlow = 1;
            this.save();
        });
    }

    /** The goat that sets out from far off in hell, over the plan of the world until it is near. */
    private createStalker(isTrial: boolean): Stalker {
        const cut: BeastCut = { stone: 'hellStatue' };
        return new Stalker(
            {
                sidesOf: (chunk) =>
                    this.layout
                        .openSides(chunk)
                        .filter((side) => beasts.goat.zones.includes(this.layout.zoneOf(neighborOf(chunk, side)))),
                wayOn: (from) => this.wayOnFrom(from)?.side,
                isBuilt: (chunk) => !!this.streamer.chunk(chunk),
                prepare: () => this.beastFigures[0].prepare(cut),
                findUnseen: (from, chunk) => {
                    const { chunkSize } = worldConfig;
                    const { elevation = from[1] } = this.streamer.chunk(chunk) ?? {};
                    const aim: Vec3 = [(chunk.x + 0.5) * chunkSize, elevation, (chunk.z + 0.5) * chunkSize];
                    const key = chunkKey(chunk);
                    return this.findWay(
                        'goat',
                        from,
                        aim,
                        (at) =>
                            chunkKey(chunkAt(at[0], at[2], chunkSize)) === key &&
                            !this.couldBeSeen({ feet: at, turn: 0 }),
                    );
                },
                comeAlong: (way) => this.beastHunt.comeAlong(cut, way),
                out: () => this.beastHunt.nowOf('goat'),
                tread: (at, distance, weight) => this.hearTread('goat', at, distance, weight),
                scream: (at, distance) => this.audio.scream(this.heardOff(at, distance), farness(distance)),
                hush: () => this.audio.hushScream(),
            },
            isTrial,
        );
    }

    /** A way for a beast of `kind` over the floors of the built chunks, through every door that is one. */
    private findWay(kind: Beast, from: Vec3, aim: Vec3, isThere: (at: Vec3) => boolean): WayFinder {
        const body = { ...beasts[kind].body, climbs: beasts[kind].climbs };
        return this.wayFinder(body, { from, aim, isThere }, ([x, , z]) => this.huntsAt([x, z], kind));
    }

    /**
     * A way for `body` over the floors of the built chunks, through every door that is one. One `asPlayer` goes through
     * water, and round the leaves of doors that stand open, as a beast need not.
     */
    private wayFinder(
        body: WayBody,
        wish: WayWish,
        mayGo: (at: Vec3) => boolean,
        asPlayer = false,
        most?: number,
        pitch?: number,
    ): WayFinder {
        const obstacles = new Obstacles((coordinates) => {
            const chunk = this.streamer.chunk(coordinates);
            const stands = (door: Door) => door.sealed || (asPlayer && this.doors.openness(door) > 0.5);
            return chunk && [...chunk.colliders, ...this.doors.colliders(chunk.doors.filter(stands))];
        });
        const floorAt = (position: Vec2, feet: number) => {
            const floor = this.physics.floorAt(position, feet);
            return asPlayer ? { ...floor, water: false } : floor;
        };
        return new WayFinder({ floorAt, obstacles, mayGo }, body, wish, most, pitch);
    }

    private metresTo([x, z]: Vec2): number {
        return Math.hypot(x - this.player.position.x, z - this.player.position.z);
    }

    /** What sounds at `at`, `distance` metres off by the way it comes. */
    private heardOff(at: Vec2, distance: number): Heard {
        const { bearing, pan } = this.placeSound(at);
        return { bearing, pan, level: levelOff(distance) };
    }

    /** A foot of a beast of `kind` coming down at `at`, `distance` metres off by the way it comes. */
    private hearTread(kind: Beast, at: Vec2, distance: number, weight: number): void {
        if (this.hears(kind)) this.audio.tread(kind, this.heardOff(at, distance), weight, farness(distance));
    }

    /**
     * Whether a beast of `kind` can be heard from where the player is: the goat only in hell, the others from outside
     * their places too.
     */
    private hears(kind: Beast): boolean {
        const { x, z } = this.player.position;
        return !isFromAfar(kind) || this.huntsAt([x, z], kind);
    }

    /** The shut door right before a beast of `kind` at `at` going `towards` somewhere, for it to break down. */
    private doorBefore(kind: Beast, [x, , z]: Vec3, towards: Vec3): HeldDoor | undefined {
        // Nor does the goat beat on the door out of hell once they have shut it behind them.
        if (!this.hears(kind)) return undefined;

        const [dx, dz] = [towards[0] - x, towards[2] - z];
        const door = this.streamer
            .around([x, z])
            .flatMap(({ doors }) => doors)
            .find((each) => {
                const [ox, oz] = [each.center[0] - x, each.center[1] - z];
                const isNear = Math.hypot(ox, oz) < each.halfWidth + 0.9;
                return isNear && ox * dx + oz * dz > 0 && !each.sealed && !this.doors.isOpening(each);
            });
        return (
            door && {
                key: door.key,
                strike: () => {
                    this.doors.knockOn(door);
                    this.hearDoor({ door, kind: 'rattle' });
                    this.hearTread(kind, door.center, this.metresTo(door.center), 1.4);
                },
                breakOpen: () => this.doors.breakOpen(door),
            }
        );
    }

    /** In the dark, drags the player back to a room they had come through, hurt, to come round on its floor. */
    private dragOff(kind: Beast): boolean {
        const { rooms, hurts } = dragConfig[kind];
        const { x, z } = this.player.position;
        const here = chunkKey(chunkAt(x, z, worldConfig.chunkSize));
        const feet = this.wayCome.back(rooms, here, beasts[kind].zones);
        if (!feet) return false;

        // Facing into the room rather than its wall.
        const { chunkSize } = worldConfig;
        const middle = (at: number) => (Math.floor(at / chunkSize) + 0.5) * chunkSize;
        const yaw = Math.atan2(feet[0] - middle(feet[0]), feet[2] - middle(feet[2]));
        this.repose = undefined;
        this.lastFooting = undefined;
        this.player.teleport(feet, yaw);
        this.player.stamina.hurt(hurts);
        this.audio.drag(kind, draggedSeconds);
        this.playScene(comingRound(feet, yaw), ({ yaw: looks, pitch }) => {
            this.player.teleport(feet, looks, pitch);
            this.eyes.opennessAfterBlow = 1;
            this.save();
        });
        return true;
    }

    /** How far round the head from ahead the open sea lies. */
    private get abyssBearing(): number {
        const { x, z } = this.player.position;
        const [outX, outZ] = this.ocean.outward;
        return this.placeSound([x + outX * 10, z + outZ * 10]).bearing;
    }

    /** Has what waits past the lip of the abyss watch the player, down there. */
    private lookIntoTheAbyss(deltaSeconds: number): void {
        const { abyss, ocean, physics, player, streamer } = this;
        const isAbout = this.input.locked && !this.architecting && !this.bedScene && !this.homecoming;
        if (ocean.out !== undefined) this.audio.fromTheAbyss?.prepare();
        const { save } = this.layout;
        // Out of the water they have got away from where the wave left them.
        if (isAbout && save.washedUp && ocean.out === undefined) save.washedUp = undefined;
        const isNear = ocean.out !== undefined && ocean.out > ocean.lip - abyssConfig.lip.until;
        if (isNear) {
            const here = chunkAt(player.position.x, player.position.z, worldConfig.chunkSize);
            const from = chunkKey(here);
            if (this.beachAbove?.from !== from && !(abyss.hasLetGo && this.beachAbove?.beach))
                this.beachAbove = { from, beach: this.layout.beachNear(here) };
        }
        // Nothing takes someone it could wash up nowhere.
        const isDue = !isNear || this.beachAbove?.beach !== undefined;
        abyss.update(isAbout ? deltaSeconds : 0, {
            out: isDue ? ocean.out : undefined,
            lip: ocean.lip,
            under: player.waterDepth - physics.brink,
            pushes: player.pushesAtLip,
            follows: this.isDragged,
        });
        player.drawnOut = abyss.hasLetGo ? ocean.outward : undefined;
        ocean.abyss = abyss.now;
        const beach = abyss.mayTake ? this.beachAbove?.beach : undefined;
        streamer.ahead ??= beach && chunkAt(...beach.position, worldConfig.chunkSize);
    }

    /** The great wave as this dream has it: gone over already, in one that began after it. */
    private createWaveFalling(): WaveFalling {
        const { save } = this.layout;
        return new WaveFalling(!!(save.waveOver || save.sunken || this.options.washed), {
            // The dream is kept with the last that was seen of it.
            breaks: () => {
                this.leaveOff();
                this.audio.waveBreaks();
            },
            strikes: () => {
                this.audio.waveStrikes();
                this.audio.fromTheAbyss?.carry(waveFallConfig.under);
            },
            take: (met) => {
                save.waveOver = true;
                save.waveTook = true;
                this.washUp(washedUpAt(met, this.walkedSoFar));
            },
            pass: (seconds) => {
                this.audio.waveLands();
                this.audio.fromTheAbyss?.carry(seconds);
                save.waveOver = true;
                const seen = this.streamer.inSight(this.camera.position.toArray());
                this.strewTheBeach((coordinates) => !seen.has(chunkKey(coordinates)));
                this.isShoreTorn = true;
            },
            gone: () => this.save(),
        });
    }

    /** Has the great wave come in over whoever stands on the last shore, or go over whoever has got away from it. */
    private standUnderTheWave(deltaSeconds: number): void {
        const { ocean, waveFalling } = this;
        const { tsunami } = ocean;
        const { x, z } = this.player.position;
        const isAbout = this.input.locked && !this.architecting && !this.bedScene && !this.homecoming;
        const { near, gaze } = waveFallConfig;
        const hangs = tsunami.near >= near && ocean.surfOff !== undefined && !tsunami.isLostInFog;
        const isDue = hangs && !!this.layout.waveBy(chunkAt(x, z, worldConfig.chunkSize)).comesIn;
        if (isDue || waveFalling.isComing) this.audio.fromTheAbyss?.prepare();
        waveFalling.update({
            deltaSeconds: isAbout ? deltaSeconds : 0,
            isDue,
            isExposed: ocean.isExposed && !this.locks.isWorking,
            isFaced: tsunami.facing > Math.cos(gaze),
            isSeated: this.repose !== undefined,
            inland: isDue || waveFalling.isComing ? this.inlandOfWater : 0,
        });
        // It comes from wherever it hung.
        if (waveFalling.come === 0) waveFalling.hungAway = waveStance(tsunami.near)?.away ?? waveFalling.hungAway;
        else if (waveFalling.isComing) tsunami.near = Math.max(tsunami.near, nearnessAt(waveFalling.away));
        tsunami.comes = this.options.falls ?? (waveFalling.isComing ? waveFalling.come : 0);
        tsunami.fall = this.options.falls ?? waveFalling.overShore;
        tsunami.isOver = waveFalling.isOver;
        tsunami.closes = waveFalling.closes;
        const { broken, thrown, lands, isPassing, floods, deep } = waveFalling;
        tsunami.breaking = { broken, thrown, lands, isPassing };
        ocean.surge = { come: floods, feet: this.player.position.y, deep };
        ocean.breaker.update(waveFalling.whiteWater, [x, this.player.position.y, z], isPassing);
        ocean.deluge.update(waveFalling.pours, [x, this.player.position.y, z]);
        this.drawShoreOut();
        if (waveFalling.underFor === undefined)
            this.audio.waveUpon(waveFalling.roar, isPassing ? { closes: 0, pours: 0, isQuiet: false } : waveFalling);
    }

    /** Has what stands on the shore give way before the wave, and keeps the last of it so until it has been built again as it was left. */
    private drawShoreOut(): void {
        const { ocean, waveFalling, shared } = this;
        const { foot } = ocean.breaker;
        const { since, isOver } = waveFalling;
        if (isOver && this.isShoreTorn && ocean.surfOff === undefined) this.strewTheBeach(() => true);
        const given = isOver ? (this.isShoreTorn ? longSince : 0) : since;
        const [outX, outZ] = this.layout.outToSea;
        shared.u_shoreGives.value.set(outX, outZ, given, waveFalling.shaking);
        shared.u_shoreDrawn.value.set(boatDrawn(Math.min(given, strikesAt)), foot.out, foot.high);
        if (given > 0 && this.streamer.giveWay(given)) this.piecesGiven++;
    }

    /** What someone it has struck sees, and less thrown about for someone who asked for less motion. It is made ready as it comes. */
    private get underTheWave(): GradeSettings['under'] {
        const { underFor, pulse, closes } = this.waveFalling;
        if (closes === 0) return undefined;

        return {
            seconds: underFor === undefined ? -1 : Math.max(underFor, 1e-3),
            pulse,
            isGentle: this.wantsStillness.matches,
        };
    }

    /** Whether the player climbs out of the sea off a menacing shore, after the great wave left them on its bed. */
    private get isDragged(): boolean {
        if (!this.layout.save.washedUp || this.ocean.out === undefined) return false;

        const { x, z } = this.player.position;
        return this.layout.climbBy(chunkAt(x, z, worldConfig.chunkSize)) === 'undertow';
    }

    /** Has the undertow draw at whoever climbs out of the sea there, in water dark with what the wave tore up. */
    private dragBack(): void {
        const { ocean, physics, player } = this;
        const { isDragged } = this;
        ocean.clouded = isDragged ? washedUpConfig.undertow.murk : 1;
        if (!isDragged) {
            physics.undertow = undefined;
            return;
        }
        const pace = undertowAt(this.seconds, player.waterDepth);
        physics.undertow = [ocean.outward[0] * pace, ocean.outward[1] * pace];
    }

    /** How far inland of the waterline the player stands, in metres. */
    private get inlandOfWater(): number {
        const { x, z } = this.player.position;
        const level = this.layout.seaLevelNear(chunkAt(x, z, worldConfig.chunkSize));
        return level === undefined ? 0 : -this.layout.seaAt([x, z], level).out;
    }

    /**
     * The wave has the player: they are carried in the dark, and come round where it leaves them (`design/washedUp.ts`), or
     * on the beach where it can leave them nowhere.
     */
    private washUp(place: WashedUp): void {
        this.repose = undefined;
        this.playScene(allDark(this.eyePose, waveFallConfig.carries), () => {
            const { x, z } = this.player.position;
            const here = chunkAt(x, z, worldConfig.chunkSize);
            this.strewTheBeach(() => true);
            if (place === 'bed') this.audio.knockOnce(this.placeSound([x + 1.5, z + 1]));
            const inland = place === 'inland' ? this.throwInland(here) : undefined;
            const onBed = inland ? undefined : this.leaveOnBed(here, place === 'inland' ? 'shore' : place);
            const left = inland ?? onBed ?? this.leaveOnBeach(here);

            const position = left.place.kind === 'bed' ? left.place.standing : left.place.feet;
            this.layout.save.washedUp = onBed && { position, yaw: left.yaw };
            const { ashore, hurts } = washedUpConfig;
            this.comeRoundFromSea(left, { ashore, hurts: isGentle(place) ? 0 : hurts });
        });
    }

    /** How the dream has been walked until now, as far as that says where the wave leaves someone. */
    private get walkedSoFar(): WalkedSoFar {
        const { slept, ways } = this.dreamer;
        const strayed = ways.filter(({ answer }) => answer === 'strayed').length;
        const fled = this.layout.save.waveAnswer === 'fled';
        const { x, z } = this.player.position;
        const awaited = this.layout.awaitsLion(chunkAt(x, z, worldConfig.chunkSize));
        return { fled, beds: slept?.beds.length ?? 0, strayed, kept: ways.length - strayed, awaited };
    }

    /** The beach it came in over lies strewn with what it had with it from now on: what is built of that and `mayChange` is built again. */
    private strewTheBeach(mayChange: (coordinates: ChunkCoordinates) => boolean): void {
        this.layout.save.struck = true;
        this.isShoreTorn = false;
        this.streamer.takeDown(
            (coordinates) => mayChange(coordinates) && this.layout.isStruck(coordinates, washedUpConfig.torn),
        );
    }

    /** Open floor in a room past the shore for someone it threw so far, looking the way on. */
    private throwInland(here: ChunkCoordinates): LeftBySea | undefined {
        for (const room of this.layout.roomsThrownInto(here)) {
            if (this.layout.isNearExit(room, 3)) continue;

            const { elevation } = this.streamer.ensure(room);
            const side = this.layout.wayOn(room);
            if (!side) continue;

            this.streamer.ensure(neighborOf(room, side));
            const leadsOut = (feet: Vec3) => this.leadsOutAt(room, side, feet);
            const place = floorToWakeOn(room, elevation, this.physics, leadsOut, true);
            if (place) return { place, yaw: yawAlong(outwardOf[side]) };
        }
        return undefined;
    }

    /** Where on the bed of the sea it leaves them, and which way they look: in a bed, where one stands there. */
    private leaveOnBed(here: ChunkCoordinates, where: Exclude<WashedUp, 'inland'>): LeftBySea | undefined {
        const left = this.layout.leftOnBed(here, where);
        if (!left) return undefined;

        const { position, outward, room } = left;
        const inward: Vec2 = [-outward[0], -outward[1]];
        const chunk = chunkAt(...position, worldConfig.chunkSize);
        const { ground, seats } = this.streamer.ensure(chunk);
        const upwards = sideFacing(inward);
        this.streamer.ensure(neighborOf(chunk, upwards));
        const leadsOut = (feet: Vec3) => this.leadsOutAt(chunk, upwards, feet);
        const place =
            bedToWakeIn(seats, this.physics, leadsOut, true) ??
            bedToComeRoundOn(position, ground, this.physics, leadsOut);
        return place && { place, yaw: yawAlong(looksOut(where, room) ? outward : inward) };
    }

    /** The beach nearest `here`, facing the sea, or where they are, where there is none in reach. */
    private leaveOnBeach(here: ChunkCoordinates): LeftBySea {
        const beach = this.layout.beachNear(here);
        if (!beach) return { place: { kind: 'floor', feet: this.feet }, yaw: this.player.yaw };

        const [x, z] = beach.position;
        this.streamer.ensure(chunkAt(x, z, worldConfig.chunkSize));
        const feet: Vec3 = [x, this.physics.floorAt(beach.position).height, z];
        return { place: { kind: 'floor', feet }, yaw: yawAlong(beach.outward) };
    }

    /** Has the player come round where the sea, or what lives in it, has left them: after so many seconds in the dark, and hurt. */
    private comeRoundFromSea({ place, yaw }: LeftBySea, { ashore, hurts }: { ashore: number; hurts: number }): void {
        this.beachAbove = undefined;
        this.abyss.letGo();
        this.player.stamina.hurt(hurts);
        this.wakeFarOff(place, { yaw, ashore });
        this.rollSea(0, this.shared.u_weather.value.w, true);
    }

    /**
     * The jaws shut on the player: they are carried off through the water, and come round on the beach, facing the sea, or,
     * until they have climbed ashore, where the great wave left them.
     */
    private takenByTheGreatThing(): void {
        const { x, z } = this.player.position;
        const { carried } = abyssConfig;
        this.audio.fromTheAbyss?.carry(carried);
        this.playScene(allDark(this.eyePose, carried), () => {
            const { washedUp } = this.layout.save;
            const left: LeftBySea = washedUp
                ? { place: { kind: 'floor', feet: washedUp.position }, yaw: washedUp.yaw }
                : this.leaveOnBeach(chunkAt(x, z, worldConfig.chunkSize));
            this.comeRoundFromSea(left, abyssConfig);
        });
    }

    /**
     * Where the player pushes on and no way leads out, their eyes fall shut and open on the last place they came by
     * that has one.
     */
    private comeLoose(deltaSeconds: number): void {
        // Shut in a lock, there is no way out until it opens.
        if (!this.outInTheDream || this.locks.isWorking || this.player.inWater) return;

        const { forward, strafe } = this.input.movement();
        const place = this.heldFast.update(deltaSeconds, this.feet, forward !== 0 || strafe !== 0);
        if (place) this.bringAway(place, this.player.pitch);
    }

    /** Where the player has fallen into a crack in the ground, their eyes fall shut under the water and open back from its edge. */
    private climbFromCrack(deltaSeconds: number): void {
        if (!this.input.locked || this.architecting || this.bedScene || this.homecoming) return;

        const place = this.fallenIn.update(deltaSeconds, this.feet);
        if (place) this.bringAway(place, 0);
    }

    /** Has their eyes fall shut where they are and open at `place`, looking the same way but for the `looks` they open with. */
    private bringAway(place: Vec3, looks: number): void {
        const { yaw, pitch } = this.player;
        const { x, y, z } = this.camera.position;
        this.playScene(lidsMoving({ position: [x, y, z], yaw, pitch }, false), () => {
            this.lastFooting = undefined;
            this.player.teleport(place, yaw, looks);
            const eye: Vec3 = [place[0], place[1] + worldConfig.eyeHeight, place[2]];
            this.playScene(lidsMoving({ position: eye, yaw, pitch: looks }, true), () => this.save());
        });
    }

    /** Whether a beast of `kind` hunts at `position`, in a chunk that stands built. */
    private huntsAt(position: Vec2, kind: Beast): boolean {
        const chunk = this.streamer.chunkAt(position);
        return !!chunk && beasts[kind].zones.includes(this.layout.chunk(chunk.coordinates).zone);
    }

    /** Whether the roof at `position` leaves a goat room to rear up. */
    private mayRear(position: Vec2): boolean {
        const chunk = this.streamer.chunkAt(position);
        const { archetype } = chunk ? this.layout.chunk(chunk.coordinates) : {};
        return !!archetype && !beasts.goat.rears?.under.includes(archetype);
    }

    /** Whether `at` is in a cabin, or as near to one as no beast goes. */
    private isNearRefuge([x, y, z]: Vec3): boolean {
        const { fromRefuge } = huntConfig;
        return this.streamer
            .around([x, z])
            .some(({ refuges }) =>
                refuges.some(
                    ({ rect, heights }) =>
                        y >= heights[0] - 1 && y < heights[1] && rectContains(expandRect(rect, fromRefuge), [x, z]),
                ),
            );
    }

    /** The statue as it is drawn, on a mesh layer of its own if `layer` says so. */
    private createStatueFigure(eyes?: StatueEyes, layer?: number): StatueFigure {
        return new StatueFigure(
            this.scene,
            this.library,
            (pose, state) => this.streamer.carveStatue(pose, state),
            (mesh) => this.shaders.warm(mesh),
            layer,
            eyes,
        );
    }

    /** The built chunks, as choosing where the statue stands asks about them. */
    private statueWorld(): StatueWorld {
        return {
            couldBeSeen: (standing) => this.couldBeSeen(standing),
            physics: this.physics,
            around: (position: Vec2) => this.streamer.around(position),
            builtZone: (coordinates: ChunkCoordinates) =>
                this.streamer.chunk(coordinates) && this.layout.chunk(coordinates).zone,
            wayOn: (coordinates: ChunkCoordinates) => this.wayOnFrom(coordinates),
            inSight: (from: Vec2, to: Vec2, feet: number) => this.inSight(from, to, feet, 0.12),
        };
    }

    /** The pieces the statue loses, laid down where nobody looks, in the light on the way on. */
    private createLostPiece(trial?: StatueTrial): LostPiece {
        const world = this.statueWorld();
        const pose = 'waiting';
        const trying = trial?.where === 'piece';
        return new LostPiece(
            this.statueMemory,
            {
                prepare: (piece) => this.pieceFigure.prepare(piece ? [pose] : [], () => ({ piece })),
                isReady: (piece) => this.pieceFigure.isReady(pose, { piece }),
                find: () => {
                    const standing =
                        placeForStatue(world, { where: 'ahead' }, this.feet, this.player.yaw) ??
                        // A preview of one zone has no way on.
                        (trying
                            ? placeForStatue(
                                  world,
                                  { where: 'behind', between: [3, 8], seated: false },
                                  this.feet,
                                  this.player.yaw,
                              )
                            : undefined);
                    if (!standing) return undefined;

                    const [x, y, z] = standing.feet;
                    const lit = this.lightAt([x, y + 0.2, z], this.lampsShiningOn([x, y + 0.2, z], y));
                    // Whatever is left of its front is towards whoever comes.
                    const turn = Math.atan2(this.feet[0] - x, this.feet[2] - z);
                    return lit >= statueConfig.pieces.lit ? { ...standing, turn } : undefined;
                },
                couldBeSeen: (standing) => this.couldBeSeen(standing),
                isSeen: (standing) => this.offCentre(standing, 0.2) !== undefined,
                arrive: (piece, standing) => this.pieceFigure.show(pose, standing, { piece }),
                leave: () => this.pieceFigure.hide(),
            },
            trying ? (trial.state ?? { wear: 1 }) : undefined,
        );
    }

    /** The comings and goings of the statue, stood where nobody looks on the floors of the built chunks. */
    private createStatue(trial?: StatueTrial): DreamerStatue {
        const world = this.statueWorld();
        const lookedAt = new LookedAt(
            {
                ...world,
                room: (coordinates) => this.streamer.chunk(coordinates),
                isDiscovered: (coordinates) => this.layout.isDiscovered(coordinates),
            },
            this.statueMemory,
            trial?.where === 'looking',
        );
        return new DreamerStatue(
            this.statueMemory,
            {
                prepare: (poses, stateOf) => this.statueFigure.prepare(poses, stateOf),
                isReady: (pose, state) => this.statueFigure.isReady(pose, state),
                searchAhead: (soonest, where, standing) =>
                    this.searchAhead(world, soonest, standing, where === 'parting'),
                lookedAt: (deltaSeconds, position) => lookedAt.advance(deltaSeconds, position),
                find: (wish) => placeForStatue(world, wish, this.feet, this.player.yaw),
                occasion: (kinds) => this.occasionFor(world, kinds),
                couldBeSeen: (standing) => this.couldBeSeen(standing),
                offCentre: (standing) => this.offCentre(standing),
                towardsWayOn: (standing) =>
                    this.statueEyes.areOpen ? turnedToWayOn(world, standing, this.feet) : undefined,
                arrive: (pose, standing, state) => this.statueFigure.show(pose, standing, state),
                sigh: ({ feet: [x, , z] }) => this.audio.sigh(this.placeSound([x, z])),
                leave: ({ door }, found) => {
                    this.statueFigure.hide();
                    if (door && found) this.goThrough(door);
                },
            },
            this.layout.save.playSeconds ?? 0,
            trial,
        );
    }

    /** The dark taking the statue, down a hall the player looks along. */
    private createTaken(trial?: StatueTrial): TakenByDark {
        const world: HallWorld = {
            ...this.statueWorld(),
            isLit: (feet, least) => this.isLit(feet, least),
        };
        return new TakenByDark(
            this.statueMemory,
            {
                prepare: (poses, stateOf) => this.takenFigure.prepare(poses, stateOf),
                isReady: (pose, state) => this.takenFigure.isReady(pose, state),
                findHall: (aside) => hallAhead(world, this.feet, this.player.yaw + aside),
                floorNear: (at) => this.floorInSight(at),
                isSeen: (standing) => this.seesTaken(standing),
                couldBeSeen: (standing) => this.couldBeSeen(standing),
                isNearView: (standing) =>
                    this.takenFigure.nearView(this.camera, standing) && !this.isHiddenByWalls(standing.feet),
                arrive: (pose, standing, state) => this.takenFigure.show(pose, standing, state),
                leave: () => {
                    this.takenFigure.hide();
                    if (this.statueMemory.taken) this.statue.rest();
                },
                clunk: ({ feet: [x, , z] }) => this.hearLampDie([x, z]),
                sigh: ({ feet: [x, , z] }) => this.audio.sigh(this.placeSound([x, z])),
                hush: (level, seconds) => this.audio.hush(level, seconds),
                follow: (dark) => this.unease.follow(dark),
            },
            this.layout.save.playSeconds ?? 0,
            trial?.where === 'taken',
        );
    }

    /** Whether the player sees the statue the dark is after, however far down the hall. */
    private seesTaken(standing: Standing): boolean {
        const { x, z } = this.camera.position;
        const [sx, sy, sz] = standing.feet;
        return (
            this.takenFigure.offCentre(this.camera, standing) !== undefined && this.inSight([x, z], [sx, sz], sy, 0.12)
        );
    }

    /** The floor at a point on the player's level, where a body fits and nothing hides it from them. */
    private floorInSight(at: Vec2): Vec3 | undefined {
        const [x, y, z] = this.feet;
        const { height, water } = this.physics.floorAt(at, y);
        if (water || Math.abs(height - y) > 0.5 || this.physics.isAnyBlocked([at], height, undefined, 0.35))
            return undefined;

        return this.inSight([x, z], at, y, 0.12) ? [at[0], height, at[1]] : undefined;
    }

    /** Somewhere out of view for the statue to stand that means something to the player, if there is any now. */
    private occasionFor(world: StatueWorld, kinds: readonly OccasionKind[]): Occasion | undefined {
        for (const where of kinds) {
            const found =
                where === 'door'
                    ? placeAtDoor(
                          world,
                          this.knocking.left.filter((door) => this.doors.openness(door) === 0),
                          this.feet,
                      )
                    : placeWhereStood(world, this.stoodPlaces.places, this.feet);
            if (found) return { where, ...found };
        }
        return undefined;
    }

    /** Leaves the door the statue had its hand on standing open, and quiet, unless the player opened it first. */
    private goThrough(door: Door): void {
        if (!this.knocking.quieten(door) || this.doors.openness(door) > 0) return;

        this.doors.stand(door.key, 1);
    }

    /** The dreamer the walk goes on as: the one `preset` asks for, else the one the save remembers, if any. */
    private startingDreamer(preset: DreamerPresetId | undefined): Dreamer {
        if (preset) return dreamerPresets[preset]();
        return (this.options.sleep ? undefined : this.layout.save.dreamer) ?? freshDreamer();
    }

    /** The knocking at doors, heard and seen where each door stands. */
    private createKnocking(): KnockingDoors {
        return new KnockingDoors(this.layout.seed, this.dreamer, {
            knock: (door, level) => {
                const heard = this.placeSound(door.center);
                const loudest = door.key === frontDoorKey ? knockConfig.home.most : Number.POSITIVE_INFINITY;
                this.audio.knockAtDoor({ ...heard, level: Math.min(heard.level * level, loudest) });
                this.doors.knockOn(door);
            },
            behind: (door) => {
                if (door.ofProp || door.key === bedroomDoorKey || this.doors.isLocked(door)) return undefined;
                // Once answered, nobody knocks there again.
                if (door.key === frontDoorKey && this.layout.startsInHouse)
                    return this.doors.wasUsed(door) ? undefined : 'home';

                const deadEnd = this.layout.isDeadEndDoor(door.key);
                // To try the statue at a door that knocks, every one that may does.
                if (this.layout.isFearDoor(door.key) || (deadEnd && this.options.statue?.where === 'door'))
                    return 'fear';
                if (deadEnd) return 'deadEnd';
                // Nobody knocks from a floor above or below.
                return Math.abs(door.bottom - this.player.position.y) < 2 ? 'way' : undefined;
            },
            openness: (door) => this.doors.openness(door),
            answered: (door) => {
                if (this.isInDrownedRoom && this.seaDraining.letOut(door.center)) this.save();
            },
        });
    }

    /** Whether the player is in a room the sea has come into, however little of it is left there. */
    private get isInDrownedRoom(): boolean {
        const { x, z } = this.player.position;
        return this.streamer.chunkAt([x, z])?.holdsSea === true;
    }

    /** The sea falling out of rooms by their doorways, as far as their doors stand open. */
    private createSeaSpills(): SeaSpills {
        const opennessAt = (at: Vec2): number => {
            const door = this.streamer
                .around(at)
                .flatMap(({ doors }) => doors)
                .find(({ center, halfWidth }) => distanceBetween(center, at) < halfWidth);
            return door ? this.doors.openness(door) : 1;
        };
        return new SeaSpills(this.scene, this.shared, airLayer, opennessAt, ({ at, level, strength, hasDrops }) => {
            this.ripples.pour(at, this.seconds, 0.13, 0.03 * strength);
            if (hasDrops) this.spray.burst(at, level, this.seconds, 0.22 * strength);
        });
    }

    /** Has the sea come back into the rooms by whatever opening lies most behind the player, from as wet a room if there is one. */
    private floodRooms(): boolean {
        if (!this.isInDrownedRoom) return false;

        const { x, z } = this.player.position;
        const here = chunkAt(x, z, worldConfig.chunkSize);
        const { yaw } = this.player;
        const drowned = (chunk: ChunkCoordinates) => this.layout.chunk(chunk).drowned ?? 0;
        const [behind] = sides
            .filter((side) => openSpanOf(this.layout.edge(edgeKey(here, side))))
            .map((side) => {
                const at = this.openingOf(here, side);
                const ahead = (x - at[0]) * Math.sin(yaw) + (z - at[1]) * Math.cos(yaw);
                return { at, ahead: ahead + (drowned(neighborOf(here, side)) ? 0 : 100) };
            })
            .sort((a, b) => a.ahead - b.ahead);
        const deepest = Math.max(...this.streamer.around([x, z]).map(({ coordinates }) => drowned(coordinates)));
        return !!behind && this.seaDraining.comeBack(behind.at, deepest);
    }

    /** The sea running in by an opening breaks into waves there, and is pulled down where it goes out. */
    private stirAtDoor(deltaSeconds: number): void {
        const { draws } = this.seaDraining;
        this.sinceStirred += deltaSeconds;
        if (!draws || Math.abs(draws.pace) < 0.03 || this.sinceStirred < 0.11) return;

        this.sinceStirred = 0;
        const { x, z } = this.player.position;
        const [dx, dz] = [x - draws.to[0], z - draws.to[1]];
        const away = Math.max(0.1, Math.hypot(dx, dz));
        if (away > 9) return;

        const isComing = draws.pace < 0;
        const out = isComing ? 0.5 + Math.random() * 0.5 : 0.35;
        const aside = (Math.random() - 0.5) * 1.1;
        const at: Vec2 = [draws.to[0] + (dx * out - dz * aside) / away, draws.to[1] + (dz * out + dx * aside) / away];
        const hard = Math.min(1, Math.abs(draws.pace) / 0.4);
        this.ripples.pour(at, this.seconds, isComing ? 0.32 : 0.2, (isComing ? -0.035 : 0.028) * hard);
    }

    /** The sea in the rooms goes on sinking to where the doors answered have let it out to. */
    private drainSea(deltaSeconds: number): void {
        const { seaDraining, physics, shared } = this;
        seaDraining.update(deltaSeconds);
        const { sunk, draws } = seaDraining;
        physics.drained = sunk;
        physics.seaDraws = draws;
        shared.u_drained.value = sunk;
        this.seaRooms.update(this.streamer.chunks, this.streamer.version, seaDraining);
        this.ocean.isPatternWanted = this.seaRooms.isNear;
        const { x, z } = this.player.position;
        this.seaSpills.update(deltaSeconds, [x, z], this.seaRooms.sills, sunk);
        this.stirAtDoor(deltaSeconds);
    }

    /** Whether this world previews one zone, archetype, mood or overgrowth everywhere, where the great wave leaves someone, or has every door knock: such a world is never saved. */
    private get previewing(): boolean {
        const { overrides, home, statue, drained, washed } = this.options;
        return !!(
            home ||
            washed ||
            drained !== undefined ||
            statue?.where === 'door' ||
            overrides?.zone ||
            overrides?.archetype ||
            overrides?.mood ||
            overrides?.turned ||
            overrides?.overgrowth !== undefined ||
            overrides?.hold !== undefined ||
            overrides?.highWater ||
            overrides?.drowned ||
            overrides?.stars
        );
    }

    /** The save a preview begins with: none of any dream's, but where the URL names the steps of one and no place to see in its stead. */
    private previewedSave(): WorldSave {
        const { dream, overrides } = this.options;
        const isOwnDream = dream?.kind === 'custom' && !overrides?.zone && !overrides?.archetype;
        return isOwnDream ? newSave(dream) : emptySave();
    }

    /** The player, walking the floors and colliders of the loaded chunks. */
    private createPlayer(): PlayerController {
        return new PlayerController(this.camera, this.input, this.physics, (position, feet) =>
            this.surfaceUnderfoot(position, feet),
        );
    }

    /** The light and air of the world, read from the plan; the sky and glowing air share a layer. */
    private createAtmosphere(shadowMapSize: number): AtmosphereRig {
        return new AtmosphereRig(
            this.scene,
            this.renderer,
            this.shared,
            shadowMapSize,
            airPlanOf(this.layout),
            airLayer,
            (point) => this.layout.landAt(point),
            new DayClock(
                this.shared,
                this.layout.seed,
                this.layout.sunsetWay,
                this.options.hour && hourNames[this.options.hour],
                hasHomeStreets(this.layout.seed) ? homeSecond : undefined,
            ),
            this.plans.isThere ? (center) => this.plans.air(center) : undefined,
        );
    }

    /** The sea, wherever the walk comes by it. */
    private createOcean(): Ocean {
        return new Ocean(
            this.scene,
            this.shared,
            {
                levelAt: ([x, z]) => this.layout.seaLevelNear(chunkAt(x, z, worldConfig.chunkSize)),
                seaAt: (point, level) => this.layout.seaAt(point, level),
                shoresAt: (point) => this.layout.shoresAt(point),
                profile: this.layout.seaProfile,
                outToSea: this.layout.outToSea,
                waveAt: ([x, z]) => {
                    const wave = this.layout.waveBy(chunkAt(x, z, worldConfig.chunkSize));
                    const { wave: held, wonder = wave.wonder } = this.options;
                    return { ...wave, wonder, span: held === undefined ? wave.span : [held, held] };
                },
                waveNear: this.options.wave ?? this.layout.save.wave ?? 0,
            },
            airLayer,
            this.preset.particles,
        );
    }

    /** Rolls the sea on, and once it has closed over the eye, keeps the weather out of the water. */
    private rollSea(deltaSeconds: number, wind: number, whole = false): void {
        this.ocean.rock(this.camera, this.seconds);
        this.camera.updateMatrixWorld();
        this.ocean.update(deltaSeconds, this.seconds, this.camera, { ...this.atmosphere.seaAir, wind }, whole);
        this.physics.tide = this.ocean.low;
        this.physics.brink = this.ocean.brink - this.ocean.tide.low;
        this.dragBack();
        if (this.ocean.isOverhead) {
            // Nothing past the built chunks can be made out through the water.
            this.camera.layers.disable(weatherLayer);
            this.camera.layers.disable(standInLayer);
            this.shared.u_fogDensity.value = underSeaHaze;
        } else {
            this.camera.layers.enable(weatherLayer);
            this.camera.layers.enable(standInLayer);
        }
        const { near, manner } = this.ocean.tsunami;
        this.audio.farWave(Math.max(this.ocean.dread, this.waveFalling.roar), manner.sound);
        // No sea is heard at home, nor from over the clouds.
        const hasSurf = !(this.zone in homeZones) && !isSkyway(this.zone);
        const [outX, outZ] = this.ocean.outward;
        this.audio.hearSurf(hasSurf ? this.ocean.surfOff : undefined, this.player.yaw - Math.atan2(-outX, -outZ));
        if (near > 0 && this.options.wave === undefined) this.layout.save.wave = near;
        const { x, z } = this.camera.position;
        this.streamer.showWithin([x, z], this.ocean.sight);
    }

    /** Builds the world in `root`, which it fills and takes away again when disposed of. */
    static async create(root: HTMLElement, options: AppOptions, host: AppHost): Promise<App> {
        // WebGPU where the browser has it, WebGL 2 where it does not; either way the same node materials.
        const powerPreference = 'high-performance';
        const forceWebGL = options.drawing !== 'webgpu';
        const requiredLimits = forceWebGL ? {} : await hazeGridLimits(powerPreference);
        const renderer = new WebGPURenderer({ antialias: false, powerPreference, requiredLimits, forceWebGL });
        // The scanned sculptures load meanwhile: no chunk is built without them.
        const [period] = await Promise.all([screenPeriod(), renderer.init(), fetchScans()]);
        const app = new App(root, options, renderer, host, period);
        app.watchPicture();
        await app.load();
        return app;
    }

    /** Saves the world and leaves it behind: its loop, listeners, workers, sound, GPU and elements. */
    dispose(): void {
        if (this.disposed) return;

        this.save();
        this.disposed = true;
        this.listening.abort();
        this.input.dispose();
        this.audio.dispose();
        this.streamer.dispose();
        this.plans.dispose();
        this.library.dispose();
        void this.renderer.dispose();
        this.root.remove();
    }

    /**
     * Tells the page once the graphics card is gone. three.js takes one Safari closed for want of memory for one it closed
     * itself, and says nothing, so that is listened for apart.
     */
    private watchPicture(): void {
        const { renderer, host } = this;
        const note = (reason: string) => {
            if (this.disposed || this.hasLostPicture) return;

            this.hasLostPicture = true;
            host.lostPicture(reason);
        };
        const { onDeviceLost } = renderer;
        renderer.onDeviceLost = (info) => {
            onDeviceLost.call(renderer, info);
            note(info.message);
        };
        const { backend } = renderer;
        const device = 'device' in backend ? (backend.device as GPUDevice | null) : null;
        void device?.lost.then(({ reason, message }) => note(message || reason));
    }

    /** Notes how far the dream has come, and how many megabytes the graphics card holds for it. */
    private reached(stage: string): void {
        this.host.reached(`${stage}, ${Math.round(this.renderer.info.memory.total / 1e6)} MB`);
    }

    private configureRenderer(): void {
        const { renderer } = this;
        renderer.toneMapping = AgXToneMapping;
        renderer.outputColorSpace = SRGBColorSpace;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = PCFShadowMap;
        renderer.setOpaqueSort(drawOrder);
        this.root.append(renderer.domElement);
        const environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04);
        this.scene.environment = environment.texture;
    }

    private async load(): Promise<void> {
        this.playTitleMusic();
        this.resize();
        this.reached('laying out');
        this.title.showProgress(0.05, 'Laying out the halls…');
        void this.layout.exit;
        this.settleHome();
        this.placePlayer();
        const here: Vec2 = [this.player.position.x, this.player.position.z];
        // Asleep, the eye lies on the pillow, but it wakes, and stands up, before anything more is built.
        const eyes: Vec3[] = [
            this.camera.position.toArray(),
            [here[0], this.player.position.y + worldConfig.eyeHeight, here[1]],
        ];
        // The first pass draws the chunks in reach and asks for their textures; the second builds them, baked.
        this.streamer.surround(here, eyes);
        this.reached('surfaces');
        await this.library.settle((fraction) => this.title.showProgress(0.1 + fraction * 0.8, 'Generating surfaces…'));
        this.streamer.surround(here, eyes);
        // What lies past them is drawn in its colours alone. Its textures bake on from here, behind the title and after it.
        for (const ring of [this.standIns, this.farWays]) ring.surround(here);
        this.skyline.update(here, 0, 0, Number.POSITIVE_INFINITY);
        this.raiseCathedrals(0, true);
        this.reached('light');
        this.title.showProgress(0.95, 'Spreading the light…');
        if (!this.options.flatLight)
            this.lightField.update([this.player.position.x, this.player.position.z], 0, Number.POSITIVE_INFINITY);
        this.atmosphere.update(0, this.camera, Number.POSITIVE_INFINITY);
        this.rollSea(0, 1, true);
        this.reached('shaders');
        this.title.showProgress(0.97, 'Bringing the rooms into focus…');
        await this.shaders.settledOrStalled(this.shaders.warm(this.scene));
        // A walk that starts far from any sea has its shaders ready by the time it comes to one, after every room on the way.
        if (this.layout.hasSea)
            for (const mesh of [...this.ocean.meshes, ...this.lockWater.meshes, ...this.lockSigns.meshes])
                if (!mesh.visible) void this.shaders.warm(mesh, undefined, () => Number.MAX_VALUE);
        // Nor does the first rain, or the first of anything else in the air, freeze the frame it comes in.
        for (const mesh of this.weather.meshes) if (!mesh.visible) void this.shaders.warm(mesh);
        // One frame behind the title compiles what draws the picture besides the scene: shadows, the mirror, the grade.
        this.reached('first picture');
        this.simulate(0);
        this.draw();
        await this.shaders.caughtUp();
        this.reached('ready');
        this.title.showReady(this.homecoming);
        if (this.options.debugView || this.selfWalk) this.title.visible = false;
        if (this.layout.save.wentOut) this.showLastCard(false);
        requestAnimationFrame(this.frame);
    }

    /** Puts the player where they left off, at the debug view, or asleep in bed at the start of a game. */
    private placePlayer(): void {
        const { debugView } = this.options;
        const saved = this.layout.save.player;
        const isBack = this.homecoming === 'home' && this.layout.hasHome && !saved;
        if (isBack) this.returnHome();
        if (this.options.washed === 'beach') this.layout.save.struck = true;
        if (debugView) {
            const [x, z] = debugView.position;
            const ground = this.streamer.ensure(chunkAt(x, z, worldConfig.chunkSize)).ground([x, z]);
            this.player.teleport([x, ground + debugView.height, z], debugView.yaw, debugView.pitch);
            return;
        }
        if (this.options.abyss) {
            this.standAtTheLip();
            return;
        }
        if (saved) {
            this.player.teleport(saved.position, saved.yaw);
            return;
        }
        if (this.options.washed) {
            this.startWashedUp(this.options.washed);
            return;
        }
        if (isBack) {
            this.comeIn();
            return;
        }
        const origin = this.streamer.ensure({ x: 0, z: 0 });
        const spawn = origin.spawn ?? { position: [8, 8], yaw: 0, height: origin.elevation };
        this.player.teleport([spawn.position[0], spawn.height, spawn.position[1]], spawn.yaw);
        // Asleep in bed with the eyes shut, to wake at a knock once they enter. They already stand where they
        // will get up, so the world loads and lights around the bedroom.
        if (!spawn.bed) return;

        this.playScene(wakingUp(spawn.bed, spawn, !this.homecoming), (stood) => {
            this.standUp(stood);
            // Nobody who has met the wave needs telling.
            if (!this.homecoming && !this.layout.save.sunken) this.sayHowToWalk();
        });
    }

    /**
     * Puts the player on a beach, for the wave to leave them at `place` from there: the last of a whole dream, or off a shore
     * of a preview of the sea, for that shore's own. By 'beach' they begin there, once it has gone.
     */
    private startWashedUp(place: WashedUp | ShoreStyle | 'beach'): void {
        const { layout } = this;
        const isShore = isShoreStyle(place);
        const beach = layout.beachNear(layout.comeToLastShore() ?? { x: isShore ? previewedShoreAt(place) : 0, z: 0 });
        if (beach) this.player.teleport([beach.position[0], 0, beach.position[1]], 0);
        Object.assign(layout.save, { waveOver: true, waveTook: true });
        if (place === 'beach') return;

        this.washUp(isShore ? 'shore' : place);
    }

    /** Puts the player on the bed of the sea a little short of its abyss, straight out from where the world begins. */
    private standAtTheLip(): void {
        const { layout } = this;
        const [outX, outZ] = layout.outToSea;
        const { chunkSize } = worldConfig;
        const wanted = this.ocean.lip - abyssConfig.lip.from - 12;
        const steps = Array.from({ length: 200 }, (_, step): Vec2 => [8 + outX * step * 2, 8 + outZ * step * 2]);
        const at = steps.find((point) => {
            const level = layout.seaLevelNear(chunkAt(...point, chunkSize));
            return level !== undefined && layout.seaAt(point, level).out > wanted;
        });
        const [x, z] = at ?? steps[0];
        const ground = this.streamer.ensure(chunkAt(x, z, chunkSize)).ground([x, z]);
        this.player.teleport([x, ground, z], yawAlong([outX, outZ]));
    }

    /** Plays a scene of the eye, then `then`. */
    private playScene(eye: EyeSequence, then: (last: EyePose) => void): void {
        this.bedScene = { eye, then };
        this.eyes.openness = eye.eyesOpen * this.drowsiness.lidsHang;
        this.showEye(eye.pose);
    }

    private advanceScene(deltaSeconds: number): void {
        const scene = this.bedScene;
        if (!scene) return;

        this.input.consumeLook();
        for (const sound of scene.eye.advance(deltaSeconds)) {
            if (sound === 'knock') this.hearFirstKnock();
            else if (this.houseFrontDoor)
                this.audio.door(this.houseFrontDoor, { kind: 'shut' }, this.placeSound(frontDoor));
        }
        // The lids of someone half asleep start no higher than they already hang.
        this.eyes.openness = scene.eye.eyesOpen * this.drowsiness.lidsHang;
        this.showEye(scene.eye.pose);
        if (!scene.eye.done) return;

        this.bedScene = undefined;
        scene.then(scene.eye.last);
    }

    /** The knock that wakes the sleeper: at the front door, or the bedroom's in a world begun before there was a house. */
    private hearFirstKnock(): void {
        const atHouse = this.layout.startsInHouse;
        const heard = this.placeSound(atHouse ? frontDoor : bedroomDoor);
        this.audio.knockAtDoor(atHouse ? { ...heard, level: heard.level * knockConfig.home.level } : heard);
    }

    /** Tells someone on their feet for the first time how to walk, and where to find the rest. Thumbs have hints of their own. */
    private sayHowToWalk(): void {
        if (isPadded()) this.toast.show('Left stick to walk. Menu to pause, and for the other buttons.', 7);
        else if (!isTouched()) this.toast.show('WASD to walk. Esc to pause, and for the other keys.', 7);
    }

    /** Hands the player the eye's pose, standing on the floor beneath it. */
    private standUp({ position, yaw, pitch }: EyePose): void {
        this.player.teleport([position[0], this.layout.homeFloor, position[2]], yaw, pitch);
    }

    private showEye({ position, yaw, pitch, roll = 0 }: EyePose): void {
        this.camera.position.set(...position);
        this.camera.rotation.set(pitch, yaw, roll, 'YXZ');
    }

    private bindEvents(): void {
        const { signal } = this.listening;
        window.addEventListener('resize', () => this.resize(), { signal });
        this.renderer.domElement.addEventListener('click', () => this.enter());
        this.input.onLockChange = () => {
            this.touchControls.held = this.input.heldByTouch;
            if (this.options.debugView) return;

            if (!this.input.locked) this.leaveOff();
            this.title.visible = !this.input.locked && !this.ending.visible;
        };
        window.addEventListener(
            'keydown',
            (event) => {
                // Letters typed into the title card's seed or places are words, not keys.
                if (event.target instanceof HTMLInputElement) return;

                if (event.code === 'KeyM') this.toggleMap();
                if (event.code === 'KeyG' && !event.repeat) this.openGraphics();
                if (event.code === 'KeyE' && !event.repeat) this.use();
                if (event.code === 'KeyN') this.toggleMusic();
            },
            { signal },
        );
        const hasView = () => this.input.locked && !this.hasLostPicture;
        window.addEventListener('beforeunload', () => (hasView() ? this.leaveOff() : this.save()), { signal });
    }

    /** Steps into the world from the title card, or back in from a pause. */
    enter(): void {
        if (this.layout.save.wentOut) return;
        this.audio.start();
        this.input.requestLock();
    }

    /** What the picture is drawn with, at the quality chosen, on this kind of screen. */
    private get preset(): QualityPreset {
        const { quality, resolution } = this.picture;
        if (!isHandheld) return qualityPresets[quality];

        // Where a browser names WebGPU and then has no card for it, three.js draws with WebGL.
        const { drawing } = this.options;
        const isWebGpu = 'isWebGPUBackend' in this.renderer.backend;
        return inHand(quality, drawing === 'webgpu' && !isWebGpu ? 'webgl' : drawing, resolution);
    }

    private resize(): void {
        this.isResharpened = false;
        const [width, height] = [window.innerWidth, window.innerHeight];
        const { preset } = this;
        const { resolution, fieldOfView } = this.picture;
        const pixelRatio = renderPixelRatio(preset, resolution, devicePixelRatio, width, height, this.sharpness);
        this.renderer.setPixelRatio(pixelRatio);
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.fov = isHandheld ? fieldOfViewAt(this.camera.aspect, fieldOfView) : fieldOfView;
        this.camera.updateProjectionMatrix();
        this.reflection.setSize(width * pixelRatio, height * pixelRatio, preset.reflectionScale);
        this.contactShadows.setSize(width * pixelRatio, height * pixelRatio);
        // Both make their textures anew, and the captures, which never change size, would go on reading the old.
        this.mirrors?.relink();
        this.sheens?.relink();
    }

    private toggleMap(): void {
        this.minimap.visible = !this.minimap.visible;
    }

    toggleMusic(): void {
        this.audio.musicEnabled = !this.audio.musicEnabled;
        localStorage.setItem(musicStorageKey, this.audio.musicEnabled ? 'on' : 'off');
        this.toast.show(`Music ${this.audio.musicEnabled ? 'on' : 'off'}.`);
    }

    /** Pauses the walk for the graphics menu, or shuts it. */
    private openGraphics(): void {
        if (this.options.debugView || this.selfWalk || this.ending.visible) return;

        const isWalking = this.input.locked;
        if (isWalking) this.input.releaseLock();
        this.title.toggleGraphics(isWalking);
    }

    /** Draws the picture as `picture` says from now on, but for what a preset sets only as a dream opens. */
    drawAs(picture: PictureSettings): void {
        this.picture = picture;
        const { ambientOcclusion, contactShadows } = this.preset;
        this.post.choose({ ambientOcclusion, blur: picture.blur, edges: picture.edges });
        this.contactShadows.enabled = contactShadows || this.contactShadows.reachesFar;
        this.resize();
    }

    private readonly frame = (milliseconds: number): void => {
        if (this.disposed) return;

        const began = performance.now();
        const gap = milliseconds - this.lastFrameMilliseconds;
        this.waitingWork = 0;
        this.lastFrameMilliseconds = milliseconds;
        if (this.isResharpened) this.resize();
        if (this.selfWalk) this.walkItself(this.selfWalk.record);
        else this.keepTime(gap / 1000);
        if (!this.selfWalk || this.selfWalk.record.drawsNext()) {
            this.updatePrompt();
            this.draw();
            this.updateOverlays();
            const { render, memory } = this.renderer.info;
            this.selfWalk?.record.drawn({
                triangles: render.triangles,
                drawCalls: render.drawCalls,
                memory: memory.total,
            });
        }
        this.noteFrame();
        if (this.input.locked && !this.selfWalk) this.pace.note(gap, performance.now() - began, this.waitingWork);
        requestAnimationFrame(this.frame);
    };

    /** Notes each of the first frames, where most is asked of the machine at once, and one every few seconds after. */
    private noteFrame(): void {
        this.framesDrawn++;
        if (this.framesDrawn <= 10 || this.framesDrawn % 300 === 0)
            this.reached(`${this.title.isShown ? 'card' : 'walking'}, frame ${this.framesDrawn}`);
    }

    /** Takes a frame that comes `gap` seconds after the last in as many steps as keep the world to its time. */
    private keepTime(gap: number): void {
        const steps = this.clock.stepsOver(gap);
        // Behind the title card nobody can tell how fast the world goes by.
        this.stepsInFrame = this.input.locked ? steps.length : 1;
        for (const step of steps.slice(0, this.stepsInFrame)) this.advance(step);
    }

    /** Takes the world and the player `deltaSeconds` on. */
    private advance(deltaSeconds: number): void {
        this.seconds += deltaSeconds;
        this.shared.u_time.value = this.seconds;
        if (this.input.locked) {
            if (this.bedScene) this.advanceScene(deltaSeconds);
            else if (this.repose) this.rest(deltaSeconds);
            else if (this.waveFalling.underFor === undefined) {
                this.steerItself(deltaSeconds);
                this.struck = this.sprungAt(deltaSeconds);
                this.player.tremor.set(...this.groundShake());
                this.player.update(deltaSeconds);
                this.comeLoose(deltaSeconds);
                this.climbFromCrack(deltaSeconds);
            }
            this.layout.save.playSeconds = (this.layout.save.playSeconds ?? 0) + deltaSeconds;
        }
        this.simulate(deltaSeconds);
        this.growDrowsy(deltaSeconds);
        this.goOut();
    }

    private createSelfWalk(): typeof this.selfWalk {
        const { playthrough } = this.options;
        if (!playthrough) return undefined;

        const { chunkSize } = worldConfig;
        const radius = playerRadius + 0.02;
        const { bodyHeight, crouch, maximumStep: climbs } = worldConfig;
        const feet = (): Vec3 => [this.player.position.x, this.player.position.y, this.player.position.z];
        const around = () => this.streamer.around([this.player.position.x, this.player.position.z]);
        const record = new Playthrough(playthrough, () => {
            const player = { position: feet(), yaw: this.player.yaw };
            return JSON.stringify({ seed: this.layout.seed, ...this.layout.save, player });
        });
        const pilot = new Autopilot({
            feet,
            yaw: () => this.player.yaw,
            chunk: () => chunkAt(this.player.position.x, this.player.position.z, chunkSize),
            isInWater: () => this.player.inWater,
            goalFrom: (chunk) => this.goalFrom(chunk),
            findWay: (from, goal, crouched, closely) =>
                this.streamer.isBuiltRound(chunkAt(goal.aim[0], goal.aim[2], chunkSize))
                    ? this.wayFinder(
                          { radius, height: crouched ? crouch.bodyHeight : bodyHeight, climbs },
                          { from, ...goal },
                          (at) => closely || isWellClear((point, height) => this.physics.floorAt(point, height), at),
                          true,
                          playthroughPace.placesTried,
                          closely ? wayPitch.close : wayPitch.usual,
                      )
                    : undefined,
            openDoors: (way) => {
                const near = around()
                    .flatMap(({ doors }) => doors)
                    .filter(({ sealed, center, halfWidth }) => {
                        // The way out of the house ends just short of its front door.
                        const reaches = this.homecoming === 'awake' ? goesOutWithin : halfWidth;
                        const isAcross = way.some(([x, , z]) => Math.hypot(x - center[0], z - center[1]) < reaches);
                        // One they already stand in the way of is behind them.
                        const metres = this.metresTo(center);
                        return !sealed && isAcross && metres > halfWidth && metres < doorMotion.reach;
                    });
                for (const door of near) if (!this.doors.isOpening(door)) this.doors.toggle(door);
                if (!near.length) return undefined;

                return near.every((door) => this.doors.openness(door) >= 0.9) ? 'open' : 'opening';
            },
            carryTo: ({ aim: [x, , z] }) => {
                const ground = this.streamer.ensure(chunkAt(x, z, chunkSize)).ground([x, z]);
                this.player.teleport([x, ground, z], this.player.yaw);
            },
            onTrouble: (trouble) => record.trouble(this.walkPlace(), trouble),
        });
        globalThis.playthrough = record;
        return { pilot, record, forward: 0, crouching: false };
    }

    private selfWalkIntent(): MovementIntent {
        const { forward = 0, crouching = false } = this.selfWalk ?? {};
        return { forward, strafe: 0, gait: 'walking', crouching };
    }

    /** Takes a dream that walks itself a few steps on, or holds it still for its photograph. */
    private walkItself(record: Playthrough): void {
        for (let i = 0; i < playthroughPace.steps && !record.isHeld && !record.hasEnded; i++) {
            // Time all but stops while the rooms ahead are built, or a slow machine would dream for minutes on the spot.
            const { stepSeconds, waitsSeconds } = playthroughPace;
            this.advance(this.selfWalk?.pilot.awaitsRooms ? waitsSeconds : stepSeconds);
            const { behind, ahead } = this.statueMemory;
            record.watch({
                place: this.walkPlace(),
                unease: this.unease.playing,
                hasView: this.hasView(),
                statue: { behind, ahead },
                ending: this.layout.save.wentOut ? 'end' : this.homecoming === 'awake' ? 'morning' : this.homecoming,
            });
        }
        if (!record.isHeld) return;

        this.seconds += playthroughPace.settleSeconds;
        this.simulate(0);
    }

    /** Whether the player's eyes are open on something a few metres off at least, and not on a wall. */
    private hasView(): boolean {
        const { x, z } = this.player.position;
        const { yaw } = this.player;
        const looksAlong = (turn: number): Vec2 => [x - Math.sin(yaw + turn) * 5, z - Math.cos(yaw + turn) * 5];
        return !this.bedScene && [-0.35, 0, 0.35].every((turn) => this.inSight([x, z], looksAlong(turn)));
    }

    private steerItself(deltaSeconds: number): void {
        const { selfWalk } = this;
        if (!selfWalk) return;

        const { forward, yaw, crouching } = selfWalk.pilot.update(deltaSeconds);
        selfWalk.forward = forward;
        selfWalk.crouching = crouching;
        this.player.yaw = yaw;
    }

    private walkPlace(): WalkPlace {
        const { x, y, z } = this.player.position;
        const chunk = chunkAt(x, z, worldConfig.chunkSize);
        const record = this.layout.chunk(chunk);
        return {
            seconds: this.layout.save.playSeconds ?? 0,
            feet: [x, y, z],
            height: y - (this.streamer.chunk(chunk)?.ground([x, z]) ?? y),
            yaw: this.player.yaw,
            chunk,
            zone: record.zone,
            color: zones[record.zone].mapColor,
            archetype: record.archetype,
            mood: moodOf(record),
            weather: this.weatherState,
        };
    }

    /**
     * Where a dream that walks itself goes from `chunk`: through the opening the way on leaves it by, into the exit,
     * and out of the house in the morning. Home at night it stays up until it drops off.
     */
    private goalFrom(chunk: ChunkCoordinates): WalkGoal | undefined {
        const height = this.player.position.y;
        const to = ([x, z]: Vec2, within: number): WalkGoal => ({
            aim: [x, height, z],
            isThere: (at) => Math.hypot(at[0] - x, at[2] - z) < within,
        });
        if (this.homecoming === 'home') return undefined;
        if (this.homecoming === 'awake' && chunkKey(chunk) === chunkKey(bedroomConfig.house))
            return to(frontDoor, goesOutWithin * 0.8);
        const exit = this.streamer.chunk(chunk)?.exit;
        if (exit && !this.homecoming) return to(exit.position, exit.radius * 0.5);

        const side = this.homecoming ? bedroomConfig.door.side : this.layout.wayOn(chunk);
        return side && this.goalThrough(chunk, side);
    }

    /** The middle of the opening on `side` of `chunk`, in the world. */
    private openingOf(chunk: ChunkCoordinates, side: Side): Vec2 {
        const { chunkSize } = worldConfig;
        const span = openSpanOf(this.layout.edge(edgeKey(chunk, side))) ?? [0, chunkSize];
        return middleOf(chunk, { side, span });
    }

    /** A little way through the opening on `side` of `chunk`. */
    private goalThrough(chunk: ChunkCoordinates, side: Side): WalkGoal {
        const { chunkSize } = worldConfig;
        const next = neighborOf(chunk, side);
        const beyond = 1;
        const opening = this.openingOf(chunk, side);
        const isAlongX = side === 'n' || side === 's';
        const x = opening[0] + (next.x - chunk.x) * beyond;
        const z = opening[1] + (next.z - chunk.z) * beyond;
        return {
            aim: [x, this.player.position.y, z],
            isThere: (at) =>
                chunkKey(chunkAt(at[0], at[2], chunkSize)) === chunkKey(next) &&
                Math.abs(isAlongX ? at[2] - z : at[0] - x) < beyond * 0.7,
        };
    }

    /**
     * Marks the chunk the player stands in as found and, stepping into another, lets the dreamer choose the
     * way ahead, and remembers the dead ends they strayed down or kept past.
     */
    private enterChunk(here: ChunkCoordinates): void {
        this.layout.discover(here);
        if (here.x === this.lastChunk?.x && here.z === this.lastChunk.z) return;

        this.lastChunk = here;
        void this.plans.chooseAhead(here);
        this.foreseeWeather(here);
        this.isSettingOff = homeStreetsAt(this.layout.seed, here) === 'leaving';
        this.atmosphere.hourStands = this.isSettingOff;
        // Finding the way there on foot takes a few milliseconds, so only for those it matters to.
        this.nearExit =
            isPartingDue(this.statueMemory, true) && this.layout.isNearExit(here, statueConfig.parting.rooms);
        const plan = this.layout.journey;
        if (plan && this.outInTheDream)
            this.alongBand = answerWays(
                plan,
                this.dreamer,
                here,
                this.alongBand,
                (entrance) => this.layout.edge(entrance).kind !== 'wall',
            );
    }

    /** A chunk as the weather reads it. */
    private weatherPlaceAt(chunk: ChunkCoordinates): WeatherPlace {
        const record = this.layout.chunk(chunk);
        const { chunkSize } = worldConfig;
        const middle: Vec2 = [(chunk.x + 0.5) * chunkSize, (chunk.z + 0.5) * chunkSize];
        return {
            ...record,
            mood: moodOf(record),
            strangeness: strangenessAt(this.layout.seed, middle),
            isStill: homeStreetsAt(this.layout.seed, chunk) === 'leaving',
        };
    }

    /** Settles the first weather of the walk over the nearest open place, while only a doorway or a window shows it. */
    private foreseeWeather({ x, z }: ChunkCoordinates): void {
        for (const [dx, dz] of weatherSeenFrom) {
            if (!this.weatherSpells.isUndecided) return;

            this.weatherSpells.foresee(this.weatherPlaceAt({ x: x + dx, z: z + dz }));
        }
    }

    /**
     * Milliseconds each kind of work that can wait may take of this step, an even share of what the frame has time for: all
     * it takes, where nobody waits for the next.
     */
    private timeForWaiting(): Record<keyof typeof waitingWork, number> {
        const planned = Object.values(waitingWork).reduce((sum, each) => sum + each, 0);
        const share = this.options.debugView
            ? Number.POSITIVE_INFINITY
            : this.input.locked && !this.selfWalk
              ? this.pace.share(planned) / this.stepsInFrame
              : 1;
        return recordOf(typedKeys(waitingWork), (kind) => waitingWork[kind] * share);
    }

    /** Lets the great lamps in the lid of the megastructure be heard as they are switched, out where there is nothing between them and the player. */
    private hearLamps(deltaSeconds: number, isOut: boolean): void {
        if (!isOut) {
            this.lampWatch.rest();
            return;
        }
        const sun = this.shared.u_hourSun.value;
        const level = sun.x * hourWeights[0] + sun.y * hourWeights[1] + sun.z * hourWeights[2];
        const eye = this.camera.position.toArray();
        const bank = this.lampWatch.update(deltaSeconds, level, eye, this.causeway);
        if (!bank) return;

        const [x, y, z] = bank.at;
        this.audio.switchLamps({
            meters: Math.hypot(x - eye[0], y - eye[1], z - eye[2]),
            pan: this.placeSound([x, z]).pan,
        });
    }

    /** Has the structure leave a lane for the long crossing nearest to the player's room, and show it there. */
    private showCauseway(here: ChunkCoordinates): void {
        const key = chunkKey(here);
        if (this.soughtFrom === key) return;

        this.soughtFrom = key;
        const near = this.zone === 'megastructure' ? this.layout.causewayNear(here) : undefined;
        this.causeway = near && causewayLineOf(near);
        const { u_causeway, u_causewayAxis } = this.shared;
        u_causewayAxis.value = this.causeway ? (this.causeway.axis === 'x' ? 1 : 2) : 0;
        if (this.causeway) u_causeway.value.set(this.causeway.across, ...this.causeway.along, this.causeway.height);
    }

    /** How many rooms from the border of its zone, or out on a long crossing from the nearer end of that, the player's room lies, up to where nothing more of the megastructure is uncovered. */
    private depthHere(here: ChunkCoordinates): number {
        const key = chunkKey(here);
        if (this.plumbed?.key !== key)
            this.plumbed = { key, depth: this.layout.causewayIndex(here) ?? this.layout.depthInZone(here, wholeFrom) };
        return this.plumbed.depth;
    }

    /** Has the room the player steps into answer what is heard there from now on. */
    private hearRoom(here: ChunkCoordinates): void {
        const key = chunkKey(here);
        const room = key === this.heardRoom ? undefined : this.streamer.chunk(here);
        if (!room) return;

        this.heardRoom = key;
        const isOut = isEndlessRoom(this.layout.chunk(here).archetype);
        this.audio.enterRoom(isOut ? overTheDrop : acousticsOf(room.surfaces));
    }

    private simulate(deltaSeconds: number): void {
        const focus: Vec2 = [this.player.position.x, this.player.position.z];
        const here = chunkAt(focus[0], focus[1], worldConfig.chunkSize);
        this.enterChunk(here);
        const waits = performance.now();
        const { rooms, standIns, farWays, skyline, light, air } = this.timeForWaiting();
        this.streamer.update(focus, rooms);
        this.standIns.update(focus, deltaSeconds, standIns);
        this.farWays.update(focus, deltaSeconds, farWays);
        this.skyline.update(focus, this.seconds, deltaSeconds, skyline);
        this.raiseCathedrals(deltaSeconds, !!this.options.debugView);
        this.streamer.animate(this.seconds);
        if (!this.options.flatLight) this.lightField.update(focus, this.seconds, light);
        this.waitingWork += performance.now() - waits;
        const zone = this.zoneAt(focus);
        if (zone !== this.zone) {
            this.zone = zone;
            this.audio.setZone(zone, this.layout.chunk(here).finish);
        }
        this.hearRoom(here);
        if (zone === 'realBedroom') {
            this.audio.hearFrom('outdoors', this.placeSound(bedroomWindow));
            this.audio.hearFrom('clock', this.placeSound(bedroomClock));
        }
        if (zone === 'house') {
            const distance = ([x, z]: Vec2) => Math.hypot(x - focus[0], z - focus[1]);
            const window = houseWindowsInWorld.reduce((best, each) => (distance(each) < distance(best) ? each : best));
            // An open front door lets in more of the morning than any window.
            const door = this.houseFrontDoor;
            const isOpen = !!door && this.doors.openness(door) > 0.2;
            this.audio.hearFrom('outdoors', this.placeSound(isOpen ? frontDoor : window));
        }
        const strangeness = strangenessAt(this.layout.seed, focus);
        const record = this.layout.chunk(here);
        const mood = this.moodHere(record);
        const standingStill = this.input.locked && this.player.speed < musicMoments.resting.stillSpeed;
        this.audio.update(
            zone,
            strangeness,
            mood,
            this.repose !== undefined || standingStill,
            record.tint,
            record.finish,
        );
        this.audio.face(this.player.yaw);
        this.audio.hearBeat(beatPlaceOf(zone, record.archetype));
        const sky = this.skyWithSign(
            this.skyByTheWave(this.weatherSpells.update(deltaSeconds, this.weatherPlaceAt(here))),
        );
        this.weatherState = sky.state;
        this.turnWind(deltaSeconds, sky, focus);
        this.audio.emitters(this.heardEmitters(focus), this.seconds);
        this.takeShelter(deltaSeconds, focus);
        this.feelUneasy(deltaSeconds, here, record, strangeness);
        const nearbyDoors = this.streamer.around(focus).flatMap((chunk) => chunk.doors);
        this.audio.readyDoors(nearbyDoors, focus);
        const haste = this.isInDrownedRoom && this.seaDraining.isLeft ? drainConfig.sooner : 1;
        this.knocking.update(deltaSeconds, focus, nearbyDoors, this.outInTheDream && !this.holdsUnease, haste);
        this.drainSea(deltaSeconds);
        this.moveStatue(deltaSeconds, focus);
        this.watchDreamer(deltaSeconds, focus, mood);
        this.sleepOn(deltaSeconds);
        this.senseWay(deltaSeconds, here, mood);
        this.leadOn(deltaSeconds, here);
        this.wade(deltaSeconds);
        // Paused, nothing is breathed; with the head under water the breath is held.
        const breathing = this.input.locked && !this.player.isUnderwater;
        const { blackout = 0, eyesOpen = 1, dark } = this.uneaseEffects;
        const isCaught = (dark?.state === 'caught' && blackout > 0.5) || eyesOpen < 0.5;
        const caught = isCaught ? uneaseConfig.dark.breathlessness : 0;
        this.audio.breathe(breathing ? Math.max(this.player.stamina.breathlessness, caught) : 0);
        this.audio.coverFarOff(this.input.locked ? this.player.effort : 'still');
        const doorsTurned = this.doors.update(deltaSeconds, this.streamer.hungDoors(), {
            position: focus,
            radius: playerRadius,
            feet: this.player.position.y,
            yields: (step) => this.input.locked && !this.bedScene && !this.repose && this.player.giveWay(step),
        });
        const castersMoved = this.haveCastersChanged() || doorsTurned;
        this.haveCastersMoved ||= castersMoved;
        const airs = performance.now();
        this.atmosphere.update(deltaSeconds, this.camera, air, castersMoved, sky.traits);
        this.waitingWork += performance.now() - airs;
        const { u_summer, u_looksOut, u_vastness } = this.shared;
        u_looksOut.value = record.archetype === causewayRoom ? 2 : Number(isEndlessRoom(record.archetype));
        this.showCauseway(here);
        this.hearLamps(deltaSeconds, u_looksOut.value > 0);
        this.atmosphere.fromLamps = u_looksOut.value > 0;
        const isBeside = this.causeway && this.layout.causewayIndex(here) !== undefined;
        this.causewaySides.update(isBeside ? this.causeway : undefined, this.camera.position);
        const depth = this.zone === 'megastructure' ? this.depthHere(here) : undefined;
        u_vastness.value = this.uncovering.update(deltaSeconds, focus, depth);
        const inSummer = Number(this.isSettingOff || isEstateRoom(record.archetype));
        u_summer.value += (inSummer - u_summer.value) * (this.hazeSettled ? dampFactor(summerRate, deltaSeconds) : 1);
        this.fireballs.update(deltaSeconds, focus, !!zones[this.zone].atmosphere.aurora, this.layout.exit);
        this.rollSea(deltaSeconds, sky.traits.wind);
        this.lightDoorways(focus, sky);
        this.lightLamps(focus, sky);
        this.stirWeather(deltaSeconds, sky, focus);
        this.checkExit(focus);
        this.checkWayToShore(focus);
        this.passLocks(deltaSeconds, focus);
        this.lookIntoTheAbyss(deltaSeconds);
        this.standUnderTheWave(deltaSeconds);
        this.followLevel(deltaSeconds);
        if (this.seconds - this.lastSaveSeconds > saveIntervalSeconds) this.save();
        this.tidyTextures();
    }

    /** Has the library put away the textures of places left behind, going by all that stands in the scene. */
    private tidyTextures(): void {
        if (this.seconds - this.lastTidySeconds < textureKeeping.tidiesEvery) return;

        this.lastTidySeconds = this.seconds;
        const inScene = new Set<Texture>();
        this.scene.traverse((object) => {
            const { material } = object as Partial<Mesh>;
            for (const each of Array.isArray(material) ? material : material ? [material] : [])
                if ('map' in each && each.map instanceof Texture) inScene.add(each.map);
        });
        this.library.tidy(inScene, this.seconds);
    }

    /** The soft shadows of the `count` strongest lamps, which begin past whatever each hangs in. */
    private castLampShadows(count: QualityPreset['lampShadows']): LampShadows | undefined {
        if (count === 0) return undefined;

        return new LampShadows(this.renderer, count, (lamp) => {
            const chunk = this.streamer.chunkAt([lamp.x, lamp.z]);
            return chunk ? shadowsBegin(lamp.clone().sub(chunk.group.position), chunk.batches) : 0.25;
        });
    }

    /** Whether anything that throws a shadow was built, taken down, or came or went since this was last asked. */
    private haveCastersChanged(): boolean {
        const version = `${this.streamer.version}:${this.statueFigure.version}:${this.pieceFigure.version}:${this.takenFigure.version}:${this.vigil.version}:${this.beastFigures.map(({ version }) => version)}:${this.indoorsShown}:${this.leavesShaded}:${this.piecesGiven}`;
        const changed = version !== this.castersVersion;
        this.castersVersion = version;
        return changed;
    }

    /** Keeps the weather out of a cabin the player has stepped into, as far as its door is shut. */
    private takeShelter(deltaSeconds: number, position: Vec2): void {
        const chunks = [...this.streamer.chunks].filter(({ refuges }) => refuges.length);
        const openness = (key: string) => {
            const door = chunks.flatMap(({ doors }) => doors).find((each) => each.key === key);
            return door ? this.doors.openness(door) : 1;
        };
        this.shelter.update(
            deltaSeconds,
            { position, feet: this.player.position.y },
            chunks.flatMap(({ refuges }) => refuges),
            openness,
        );
        if (showIndoors(chunks, position, openness)) this.indoorsShown++;
        showNearby(this.streamer.chunks, position);
        if (shadeNearby(this.streamer.chunks, position)) {
            this.leavesShaded++;
            this.strokes.note(leafShadowReach.from);
        }
        this.shared.u_shelteredReach.value = this.shelter.amount * shelteredReach;
    }

    /** The weather as the great wave leaves it on the shores it stands over: its wind, its light and what the birds sing. */
    private skyByTheWave(sky: WeatherNow): WeatherNow {
        const { omen, tsunami } = this.ocean;
        if (omen <= 0) return sky;

        const { shore } = tsunami.manner;
        const light = shore.light * lerp(1, waveFallConfig.light, tsunami.fall);
        const blown = underWave(sky.traits, omen, { ...shore, light });
        const traits = { ...blown, wind: windBefore(blown.wind, this.waveFalling.isOver ? 0 : this.waveFalling.since) };
        return {
            ...sky,
            traits: { ...traits, rain: Math.max(traits.rain, smoothstep(...waveFallConfig.rains, tsunami.fall)) },
            birdsong: sky.birdsong * lerp(1, shore.birds, omen),
        };
    }

    /** The wind, rain and lightning over the player under `sky`, seen and heard. */
    private stirWeather(deltaSeconds: number, sky: WeatherNow, focus: Vec2): void {
        const heard = this.weather.update({
            seconds: this.seconds,
            deltaSeconds,
            camera: this.camera,
            pixelHeight: this.renderer.domElement.height,
            windHere: this.atmosphere.wind,
            open: this.atmosphere.open,
            sunBreaks: this.atmosphere.sunBreaks,
            snowNear: this.atmosphere.snow,
            sky,
            wind: this.wind,
            densityNear: (kind) => this.atmosphere.densityNear(kind),
            ...(this.shared.u_looksOut.value && {
                struckTowers: () => strikeAmongTowers(this.camera.position.toArray(), this.causeway),
            }),
            steaming: () => this.steamSources(focus),
            renderer: this.renderer,
            covers: () => Array.from(this.streamer.chunks, (chunk) => chunk.group),
            coversVersion: this.streamer.version,
            crowSigns: () => Array.from(this.streamer.chunks, ({ crowSigns }) => crowSigns).flat(),
        });
        this.audio.weather({
            ...heard,
            birdsong: sky.birdsong,
            sheltered: this.shelter.amount,
            leaves: this.atmosphere.densityNear('leaves'),
        });
        if (heard.strike) this.hearThunder(heard.strike);
    }

    /**
     * The thunder of `strike`, from the side it fell on as the player faces, muffled under a roof; from below,
     * over a sea of cloud.
     */
    private hearThunder({ meters, toward }: Strike): void {
        // Nothing of the dream is heard at home until a door onto it stands open.
        if (this.zone === 'bedroom' && !this.doorwaySpots.length) return;

        const { x, z } = this.player.position;
        const { pan } = this.placeSound([x + toward[0] * meters, z + toward[1] * meters]);
        const below = zones[this.zone].atmosphere.cloudSea ? { below: true as const } : {};
        this.audio.peal({ meters, pan, open: this.atmosphere.open, ...below });
    }

    /** Lets the light of the dream fall into the hallways of home near `focus`, as far as their doors stand open. */
    private lightDoorways(focus: Vec2, sky: WeatherNow): void {
        this.doorwaySpots = [];
        if (this.homecoming) return;

        const here = chunkAt(focus[0], focus[1], worldConfig.chunkSize);
        for (const door of this.layout.dreamDoors) {
            if (chunksBetween(door.room, here) > worldConfig.loadRadius) continue;

            const openness = this.opennessOf(door);
            if (openness <= 0) continue;

            const doorway = this.doorwayOf(door);
            const [x, y, z] = pointBeyond(doorway);
            const daylight = this.atmosphere.daylightAt([x, z], sky.traits);
            const { fixtures } = this.lampsAround([x, z]);
            const lamplight = lampFill([x, y, z], fixtures, this.seconds, (at) => this.powerAt(at));
            const light = daylight.map((value, index) => value + lamplight[index]) as Vec3;
            const spot = doorwayLight(doorway, light, openness, focus);
            if (spot) this.doorwaySpots.push({ spot, seed: 0 });
        }
    }

    /**
     * How far the door between a hallway of home and the dream stands open, from 0 to 1: all the way where none
     * hangs, and shut until the rooms either side are built.
     */
    private opennessOf({ key, room, beyond }: DreamDoor): number {
        for (const { door } of this.streamer.hungDoors()) if (door.key === key) return this.doors.openness(door);

        const { chunkSize } = worldConfig;
        const isBuilt = ({ x, z }: ChunkCoordinates) =>
            this.streamer.chunkAt([(x + 0.5) * chunkSize, (z + 0.5) * chunkSize]) !== undefined;
        return isBuilt(room) && isBuilt(beyond) ? 1 : 0;
    }

    /** The middle of the sill of the door between a hallway of home and the dream, and the way in through it. */
    private doorwayOf({ key, room, beyond }: DreamDoor): Doorway {
        const { chunkSize } = worldConfig;
        const shape = this.layout.edge(key);
        const along = ('start' in shape ? (shape.start + shape.end) / 2 : chunkSize / 2) - chunkSize / 2;
        const inwards: Vec2 = [room.x - beyond.x, room.z - beyond.z];
        const middle = (axis: 'x' | 'z') => ((room[axis] + beyond[axis] + 1) / 2) * chunkSize;
        const [alongX, alongZ] = inwards[0] === 0 ? [along, 0] : [0, along];
        const floor = this.layout.elevation(room) + this.layout.standsOnHill(room);
        return {
            sill: [middle('x') + alongX, floor, middle('z') + alongZ],
            inwards,
        };
    }

    /**
     * Lights the lamps and the shapes they throw near `focus`, swinging those that hang in the wind under `sky`,
     * dimmed where an uneasy moment cuts the power.
     */
    private lightLamps(focus: Vec2, sky: WeatherNow): void {
        const { fixtures, spots } = this.lampsShining(focus);
        const weather = {
            seconds: this.seconds,
            wind: this.wind,
            gustiness: sky.traits.gustiness,
            strength: sky.traits.wind,
        };
        const swing = (hang: Hang) => swingTilt(hang, weather, this.atmosphere.windAt([hang.pivot[0], hang.pivot[2]]));
        this.fixtureLights.update(this.camera.position, fixtures, this.seconds, swing, {
            power: (position) => this.powerAt(position) * this.liftAt(position),
            warmth: (position) => this.warmthAt(position),
        });
        this.lightSpots = () =>
            this.spotLights.update(
                this.camera.position,
                spots,
                this.seconds,
                swing,
                (position) => this.uneaseEffects.power * this.suppliedAt(position) * this.liftAt(position),
            );
        this.lightSpots();
    }

    /** The lamps the player may see by: shut in a lock its own alone, which spares every surface in it all the others. */
    private lampsShining(focus: Vec2): { fixtures: SeededFixture[]; spots: SeededSpot[] } {
        const around = this.lampsAround(focus);
        const { lock, place } = this.locks;
        if (!place || !lock.isSealed) return around;

        const [x, floor, z] = place.middle;
        const { half, height } = place.end === 'lift' ? deepLiftConfig : seaLockConfig;
        const isWithin = ([lampX, lampY, lampZ]: Vec3) =>
            Math.hypot(lampX - x, lampZ - z) < Math.hypot(...half) && lampY > floor && lampY < floor + height;
        return {
            fixtures: around.fixtures.filter(({ fixture }) => isWithin(fixture.position)),
            spots: [...this.lockSigns.spots],
        };
    }

    private lampsAround(focus: Vec2): { fixtures: SeededFixture[]; spots: SeededSpot[] } {
        const around = this.streamer.around(focus);
        return {
            fixtures: around.flatMap((chunk) =>
                chunk.fixtures.map((fixture) => ({ fixture, seed: chunk.flickerSeed })),
            ),
            spots: [
                ...this.lockSigns.spots,
                ...this.doorwaySpots,
                ...around.flatMap((chunk) => chunk.spots.map((spot) => ({ spot, seed: chunk.flickerSeed }))),
            ],
        };
    }

    /** Calls `draw` with the lamps lit as someone standing at `position` would have them, whoever is elsewhere. */
    private lampsFrom(position: Vector3, draw: () => void): void {
        const { fixtures, spots } = this.lampsAround([position.x, position.z]);
        const contact = this.shared.u_contactStrength.value;
        // Those shadows are found in the player's own view, and the dark that follows passes.
        const dark = this.shared.u_followingDark.value.w;
        this.shared.u_contactStrength.value = 0;
        this.shared.u_followingDark.value.w = 0;
        this.spotLights.update(position, spots, this.seconds, () => [0, 0]);
        this.fixtureLights.shineFrom(position, fixtures, () => {
            this.pointReach.update(this.lightField.wallChanges);
            // A room's sheen is kept, and the statue, its pieces and the beasts are not.
            const others = this.beastFigures.reduce(
                (rest, figure) => () => figure.without(rest),
                () => this.tiredLamp.without(draw),
            );
            const drawn = () => this.pieceFigure.without(() => this.vigil.without(others));
            this.statueFigure.without(() => this.takenFigure.without(drawn));
        });
        this.lightSpots();
        this.shared.u_contactStrength.value = contact;
        this.shared.u_followingDark.value.w = dark;
    }

    /** The pools near `focus` whose places steam, and the hot stones, nearest first. */
    private steamSources(focus: Vec2): SteamSource[] {
        const gap = ({ rect }: SteamSource) =>
            Math.hypot(
                Math.max(rect.x0 - focus[0], 0, focus[0] - rect.x1),
                Math.max(rect.z0 - focus[1], 0, focus[1] - rect.z1),
            );
        return this.streamer
            .around(focus)
            .flatMap((chunk) => {
                const mist = zones[this.layout.chunk(chunk.coordinates).zone].atmosphere.weather?.mist ?? 0;
                const pools = chunk.spots.flatMap((spot): SteamSource[] =>
                    spot.kind === 'pool' && mist > 0
                        ? [{ kind: 'pool', rect: spot.rect, top: spot.water, steam: mist }]
                        : [],
                );
                return [
                    ...pools,
                    ...(chunk.steaming ?? []).map((stones): SteamSource => ({ kind: 'stones', ...stones })),
                ];
            })
            .sort((a, b) => gap(a) - gap(b));
    }

    /**
     * Puts the mirror on the floor plane of the chunk the player is in, even from a landing or a stair high over
     * it, or in a pit the nearest beneath their feet among the chunks around. It fades out of one plane before it
     * fades into the next, so no floor loses its reflections at a stroke. Lets the haze settle, slowly, to thin
     * above the player's feet, so deep places are no foggier than high ones.
     */
    private followLevel(deltaSeconds: number): void {
        const feet = this.player.position.y;
        const plane = this.floorPlane(feet);
        // Dark water that sinks or rises takes its mirror with it.
        if (plane !== undefined && Math.abs(plane - this.reflection.height) < mirrorFollows)
            this.reflection.height = plane;
        const settled = plane === undefined || plane === this.reflection.height;
        this.mirrorPresence = this.hazeSettled
            ? clamp(this.mirrorPresence + ((settled ? 1 : -1) * deltaSeconds) / mirrorFadeSeconds, 0, 1)
            : 0;
        if (plane !== undefined && this.mirrorPresence === 0) this.reflection.height = plane;
        if (!this.hazeSettled) this.mirrorPresence = 1;
        const { x, z } = this.player.position;
        this.reflection.isWater = this.mirrorOnWater(this.streamer.chunkAt([x, z])) !== undefined;
        const haze = this.shared.u_hazeBase;
        haze.value += (feet - haze.value) * (this.hazeSettled ? dampFactor(0.4, deltaSeconds) : 1);
        this.hazeSettled = true;
    }

    /** The height of the dark water a chunk mirrors itself in, as far down as it has sunk; none once it is under the floor. */
    private mirrorOnWater(chunk?: ChunkContents): number | undefined {
        if (chunk?.mirrorLevel === undefined || !chunk.holdsSea) return chunk?.mirrorLevel;

        const level = chunk.mirrorLevel - this.seaDraining.sunk;
        return level > chunk.elevation ? level : undefined;
    }

    /** The height of the floor to mirror for a player whose feet are at `feet`: see {@link followLevel}. */
    private floorPlane(feet: number): number | undefined {
        const here: Vec2 = [this.player.position.x, this.player.position.z];
        const chunk = this.streamer.chunkAt(here);
        const water = this.mirrorOnWater(chunk);
        if (water !== undefined) return water;

        const own = chunk?.elevation;
        if (own !== undefined && own <= feet + 0.3) return own;

        const planes = this.streamer.around(here).map((chunk) => chunk.elevation);
        const below = planes.filter((plane) => plane <= feet + 0.3);
        return (below.length ? below : planes).reduce<number | undefined>(
            (best, plane) => (best === undefined || Math.abs(plane - feet) < Math.abs(best - feet) ? plane : best),
            undefined,
        );
    }

    private draw(): void {
        // A shader warming between its steps leaves its own target bound (see `ShaderWarmer`).
        this.renderer.setRenderTarget(null);
        // Whoever the great wave has sees nothing of the place, so none of it is drawn (`rendering/BeneathWave.ts`).
        this.scene.visible = this.waveFalling.underFor === undefined;
        // Under the sea no floor shines, so no room is captured for its sheen.
        if (!this.ocean.isOverhead) this.sheens?.update(this.scene, this.player.position, this.seconds);
        this.pointReach.update(this.lightField.wallChanges);
        this.mirrors?.update(
            this.scene,
            this.camera,
            Array.from(this.streamer.chunks),
            (chunk) => zones[this.layout.chunk(chunk.coordinates).zone].ceilingHeight,
        );
        this.reflection.update(this.scene, this.camera, this.atmosphere.reflectionIntensity * this.mirrorPresence);
        // When the lamps fail, the light they spread in the room goes with them.
        // Under the wave there is little enough to see by.
        const { closes, light } = this.waveFalling;
        const dimmed = closes > 0 ? light : (0.45 + 0.55 * this.uneaseEffects.power) * light;
        const warmed = this.company.warmth;
        const [r, g, b] = this.atmosphere.tint.map((level, channel) => level * lerp(1, companyTint[channel], warmed));
        const nearestChange = this.strokes.takeNearest();
        const drawView = () =>
            this.post.render({
                seconds: this.seconds,
                tint: [r * dimmed, g * dimmed, b * dimmed],
                shade: this.atmosphere.shade,
                vivid: this.atmosphere.vivid,
                underwaterIntensity: this.ocean.isOverhead ? 0.3 : this.player.isUnderwater ? 1 : 0,
                heat: this.atmosphere.heat,
                bend: this.picture.lens ? this.bend : 0,
                dread: this.uneaseEffects.dread,
                blackout: Math.max(this.uneaseEffects.blackout ?? 0, this.locks.lock.dark, this.stairs.dark),
                under: this.underTheWave,
                changes: this.strokes.count + this.standIns.version + this.farWays.version,
                nearestChange,
                isAtOnce: closes > 0,
            });
        // The sun's shadows are drawn along with the view when they are due.
        const seen = this.streamer.inSight(this.camera.position.toArray());
        this.streamer.drawOnly(seen, this.atmosphere.areShadowsDue, drawView);
        this.contactShadows.update(this.post.depth, {
            camera: this.camera,
            scene: this.scene,
            chunks: Array.from(this.streamer.chunks),
            haveCastersMoved: this.haveCastersMoved,
            seconds: this.seconds,
        });
        this.haveCastersMoved = false;
        document.body.dataset.frames = String(Number(document.body.dataset.frames ?? 0) + 1);
    }

    private updateOverlays(): void {
        if (this.seconds - this.lastOverlaySeconds < 0.2) return;

        this.lastOverlaySeconds = this.seconds;
        const position: Vec2 = [this.player.position.x, this.player.position.z];
        const coordinates = chunkAt(position[0], position[1], worldConfig.chunkSize);
        const record = this.layout.chunk(coordinates);
        this.hud.update({
            zone: zones[record.zone],
            coordinates,
            record,
            seed: this.layout.seed,
            dream: this.layout.dream,
            weather: this.weatherState,
            architect: this.architecting,
            dreamer: this.dreamer,
            reactions: this.reactions,
            statue: {
                ...this.statueMemory,
                standing: this.statue.standing !== undefined,
                found: stateFound(this.statueMemory),
            },
        });
        this.minimap.draw({
            position,
            yaw: this.player.yaw,
            targetEdge: this.architect.targetEdge(),
            revealAll: this.architecting,
        });
    }

    /** What a gamepad can do here (`ui/PadControls.ts`). */
    get hands(): PadHands | undefined {
        if (this.options.debugView || this.selfWalk || this.architecting) return undefined;

        return { input: this.input, use: () => this.doAsPrompted(), toggleMap: () => this.toggleMap() };
    }

    /** Whether the world is being edited in architect mode. */
    private get architecting(): boolean {
        return this.architect.isActive;
    }

    /** Whether the player can act on what they look at: not in a scene, nor editing the world. */
    private get canUse(): boolean {
        return this.input.locked && !this.architecting && !this.bedScene;
    }

    /** The door the player looks at within reach, when they can use one. */
    private aimedDoor() {
        if (!this.canUse) return undefined;

        const eye = this.camera.position;
        const direction = this.camera.getWorldDirection(this.lookDirection);
        const nearby = this.streamer.around([eye.x, eye.z]).flatMap((chunk) => chunk.doors);
        return this.doors.aimed([eye.x, eye.y, eye.z], [direction.x, direction.y, direction.z], nearby);
    }

    /** The bed the player looks at within reach, home through the exit and yet to sleep: where to lie down. */
    private aimedBed(): (PlacedSpawn & { bed: Bed }) | undefined {
        if (!this.canUse || this.homecoming !== 'home') return undefined;

        const eye = this.camera.position;
        const spawn = this.streamer.chunkAt([eye.x, eye.z])?.spawn;
        if (!spawn?.bed) return undefined;

        const { pillow, facing } = spawn.bed;
        const middle: Vec3 = [
            pillow[0] - Math.sin(facing) * 0.8,
            spawn.height + 0.5,
            pillow[2] - Math.cos(facing) * 0.8,
        ];
        const to: Vec3 = [middle[0] - eye.x, middle[1] - eye.y, middle[2] - eye.z];
        const distance = Math.hypot(...to);
        const direction = this.camera.getWorldDirection(this.lookDirection);
        const facingIt = (to[0] * direction.x + to[1] * direction.y + to[2] * direction.z) / distance;
        return distance < 2.6 && facingIt > 0.85 ? { ...spawn, bed: spawn.bed } : undefined;
    }

    /**
     * What E would do now: get up, when resting; otherwise lie down in the bed, take the hand held out to them, work
     * the door looked at, sit on the seat looked at, or lean on the rail stood at, in that order. Nothing in architect mode, where E
     * edits edges.
     */
    private action(): Action | undefined {
        if (!this.canUse) return undefined;
        if (this.repose) return this.repose.rising ? undefined : { kind: 'rise' };

        const home = this.aimedBed();
        if (home) return { kind: 'bed', home };
        const statue = this.aimedHand();
        if (statue) return { kind: 'hand', statue };
        const door = this.aimedDoor();
        if (door) return { kind: 'door', door };
        return this.player.inWater ? undefined : this.aimedRest();
    }

    /** The statue, while the player looks at the hand it holds out, within reach. */
    private aimedHand(): Standing | undefined {
        const { offers } = this.statue;
        const { x, y, z } = this.camera.position;
        const look = this.camera.getWorldDirection(this.lookDirection);
        return offers && isHandAimed([x, y, z], [look.x, look.y, look.z], offers) ? offers : undefined;
    }

    /** The seat looked at that the player can walk up to, or else the rail in front of them with room to lean. */
    private aimedRest(): Action | undefined {
        const camera = this.camera.position;
        const eye: Vec3 = [camera.x, camera.y, camera.z];
        const look = this.camera.getWorldDirection(this.lookDirection);
        const body: Vec2 = [this.player.position.x, this.player.position.z];
        const feet = this.player.position.y;
        const nearby = this.streamer.around(body);
        const aimed = aimedSeat(
            eye,
            [look.x, look.y, look.z],
            feet,
            seatsLeft(
                nearby.flatMap((chunk) => chunk.seats).filter((seat) => this.maySleepIn(seat)),
                this.statue.standing?.seat,
            ),
        );
        if (aimed && !this.physics.isAnyBlocked(approachTo(aimed.seat, body), feet)) return { kind: 'seat', aimed };

        const ahead = railAhead(
            body,
            feet,
            this.player.yaw,
            nearby.flatMap((chunk) => chunk.rails),
        );
        if (ahead && this.hasRoomToLean(leaningOn(ahead, body, this.player.yaw), ahead)) return { kind: 'rail', ahead };
        return undefined;
    }

    /** Does what E would do: lies down in the bed, opens or closes a door, sits, leans, or gets up. */
    private use(): void {
        const action = this.action();
        if (!action) return;

        const body: Vec2 = [this.player.position.x, this.player.position.z];
        switch (action.kind) {
            case 'bed':
                this.goToSleep(action.home);
                return;
            case 'door':
                this.doors.toggle(action.door);
                return;
            case 'seat': {
                const rest = sittingOn(action.aimed, body);
                this.bedSeat = action.aimed.seat;
                this.settle({ ...rest, standing: this.standable(rest.standing) });
                return;
            }
            case 'rail':
                this.settle(leaningOn(action.ahead, body, this.player.yaw));
                return;
            case 'hand': {
                const rest = holdingHandOf(action.statue);
                this.settle({ ...rest, standing: this.standable(rest.standing) });
                return;
            }
            case 'rise':
                this.getUp();
                return;
        }
    }

    /** Does what the prompt says, for a finger or a pad, which have no key for each. */
    private doAsPrompted(): void {
        if (this.offersCrouch(this.action())) this.input.toggleCrouch();
        else this.use();
    }

    /** Whether the prompt says to crouch: a low ceiling ahead, no other `action` to take, and nothing looking out from under it. */
    private offersCrouch(action: Action | undefined): boolean {
        return !action && this.player.facesLowCeiling && this.canUse && !this.repose && !this.lurkingWolf.isAwake;
    }

    /** Shows what E would do; once settled in a rest for a while, nothing, to leave the view alone. */
    private updatePrompt(): void {
        const action = this.action();
        const labels = {
            bed: () => 'sleep',
            door: () => {
                if (action?.kind !== 'door') return undefined;
                if (this.doors.isKnownLocked(action.door)) return 'locked';
                return this.doors.isOpening(action.door) ? 'close' : 'open';
            },
            seat: () => (action?.kind === 'seat' ? restLabels[action.aimed.seat.posture] : undefined),
            rail: () => 'lean',
            hand: () => 'take hand',
            rise: () => {
                if ((this.repose?.restedSeconds ?? 0) > restHintSeconds) return undefined;
                return this.repose?.rest.kind === 'hold' ? 'let go' : 'get up';
            },
        };
        const label = action && labels[action.kind]();
        if (this.input.heldByTouch)
            this.touchControls.show({ free: !this.bedScene, crouching: this.player.crouching > 0.5 });
        if (this.offersCrouch(action)) this.prompt.show('crouch', 'crouch');
        else this.prompt.show(label);
    }

    /** Begins easing into `rest` from where the eye is now. */
    private settle(rest: Rest): void {
        const { position } = this.camera;
        this.repose = new Repose(
            {
                position: [position.x, position.y, position.z],
                yaw: this.player.yaw,
                pitch: this.player.pitch,
                roll: this.camera.rotation.z,
            },
            rest,
        );
        this.movementReleased = false;
        this.player.teleport(
            [this.player.position.x, this.player.position.y, this.player.position.z],
            this.player.yaw,
            this.player.pitch,
        );
        this.hearBody(0.35);
    }

    /** Looks about from the rest, and gets up when the player moves or asks to; then hands them their feet. */
    private rest(deltaSeconds: number): void {
        const { repose } = this;
        if (!repose) return;

        const [dx, dy] = this.input.consumeLook();
        this.looksAbout ||= dx !== 0 || dy !== 0;
        repose.look(-dx * lookRadiansPerPixel, -dy * lookRadiansPerPixel);
        const { forward, strafe } = this.input.movement();
        const moving = forward !== 0 || strafe !== 0;
        if (!moving) this.movementReleased = true;
        else if (this.movementReleased && repose.settled) this.getUp();
        repose.advance(deltaSeconds);
        // Sitting or lying back, the body gets its breath back.
        this.player.stamina.update('still', deltaSeconds);
        if (!repose.done) {
            this.showEye(repose.pose);
            return;
        }
        const { yaw, pitch } = repose.standing;
        this.player.teleport(repose.rest.standing, yaw, pitch);
        this.repose = undefined;
    }

    private getUp(): void {
        if (!this.repose || this.repose.rising) return;

        this.repose.rise();
        this.hearBody(0.45);
    }

    /** The soft sound of the body shifting its weight, sitting or standing: a quiet step on the floor beneath. */
    private hearBody(intensity: number): void {
        const { x, y, z } = this.player.position;
        this.audio.footstep(this.surfaceUnderfoot([x, z], y), intensity, { wetness: this.player.feetWetness });
    }

    /**
     * Whether leaning as `rest` asks leaves the head room: nothing at its height just beyond the rail, such
     * as a wall the railing runs along.
     */
    private hasRoomToLean(rest: Rest, { outward }: RailAhead): boolean {
        const [x, y, z] = rest.eye;
        const probe: Vec2 = [x + outward[0] * 0.15, z + outward[1] * 0.15];
        const [px, pz] = this.physics.resolveCircle(probe, 0.15, y - 0.6);
        return Math.hypot(px - probe[0], pz - probe[1]) < 0.01;
    }

    /**
     * Feet at `spot`, if a body can stand there, on a floor at its height out of the water; otherwise where
     * the player stands now, which they reached on foot.
     */
    private standable(spot: Vec3): Vec3 {
        const here: Vec3 = [this.player.position.x, this.player.position.y, this.player.position.z];
        const [x, feet, z] = spot;
        const [rx, rz] = this.physics.resolveCircle([x, z], playerRadius, feet);
        if (Math.hypot(rx - x, rz - z) > 0.02) return here;

        const floor = this.physics.floorAt([x, z], feet);
        if (floor.water || Math.abs(floor.height - feet) > 0.1) return here;
        return [x, floor.height, z];
    }

    /**
     * Where the player stands in the ending: `home` once through the exit, back in their house in the night, its front
     * door locked behind them; `awake` once they have slept there and woken, with the house by day around them.
     */
    private get homecoming(): 'home' | 'awake' | undefined {
        const { escaped, awake } = this.layout.save;
        if (!escaped) return undefined;
        return awake === false ? 'home' : 'awake';
    }

    /** Lays the night house the player comes home to, its bedroom door standing open on the lamp by the bed. */
    private returnHome(): void {
        if (this.layout.returnHome()) this.streamer.rebuild(bedroomConfig.house);
        this.streamer.ensure(bedroomConfig.house);
        this.streamer.ensure(bedroomConfig.chunk);
        this.doors.stand(bedroomDoorKey, 1);
    }

    /** Stands the player just inside the front door, which shuts behind them in the dark. */
    private comeIn(): void {
        const { position, yaw } = bedroomConfig.comesIn;
        const floor = this.layout.homeFloor;
        this.player.teleport([position[0], floor, position[1]], yaw, 0);
        this.drowsiness.reset();
        this.atmosphere.invalidate();
        this.ocean.invalidate();
        this.playScene(comingIn({ position: [...position], yaw }, floor), (stood) => this.standUp(stood));
        this.save();
    }

    /**
     * Sleep comes over a player home from the dream: their eyes grow heavy and the house falls quiet, so there is one
     * thing left to do. If they will not go to bed, they drop off where they are, and wake in it all the same.
     */
    private growDrowsy(deltaSeconds: number): void {
        if (this.homecoming !== 'home' || !this.input.locked || this.bedScene) return;

        this.drowsiness.update(deltaSeconds);
        this.eyes.openness = this.drowsiness.eyesOpen;
        this.audio.hush(this.drowsiness.heard, 2);
        const { bed } = this.streamer.ensure(bedroomConfig.chunk).spawn ?? {};
        if (!this.drowsiness.isAsleep || !bed) return;

        this.repose = undefined;
        this.playScene(noddingOff(this.eyePose, this.layout.homeFloor), () => this.sleepUntilMorning(bed));
    }

    private get eyePose(): EyePose {
        const { x, y, z } = this.camera.position;
        const { yaw, pitch } = this.player;
        return { position: [x, y, z], yaw, pitch, roll: this.camera.rotation.z };
    }

    /** Back to bed: the player lies down and sleeps. */
    private goToSleep(home: PlacedSpawn & { bed: Bed }): void {
        this.playScene(fallingAsleep(home.bed, home, this.eyePose), () => this.sleepUntilMorning(home.bed));
    }

    /** The night passes in the dark, and the house is laid by day before the eyes open on it, for real this time. */
    private sleepUntilMorning(bed: Bed): void {
        this.audio.hush(0, 0.5);
        this.drowsiness.reset();
        this.layout.wakeHome();
        this.streamer.rebuild(bedroomConfig.house);
        const morning = this.streamer.ensure(bedroomConfig.chunk).spawn;
        if (!morning) return;

        this.player.teleport([morning.position[0], morning.height, morning.position[1]], morning.yaw);
        this.atmosphere.invalidate();
        this.save();
        this.playScene(asleep(bed), () => {
            this.audio.hush(1, 5);
            this.playScene(wakingUp(bed, morning), (stood) => {
                this.standUp(stood);
                this.save();
            });
        });
    }

    /**
     * Brings a home the player came back to before up to what it is now: the house in the night, or by day.
     * A player who had wandered back out into the dream, now gone, wakes in bed.
     */
    private settleHome(): void {
        const { save } = this.layout;
        if (this.homecoming === 'home') this.layout.returnHome();
        if (this.homecoming === 'awake') this.layout.wakeHome();
        const position = save.player?.position;
        if (position && this.layout.isGone(chunkAt(position[0], position[2], worldConfig.chunkSize)))
            delete save.player;
    }

    /** The house's front door once the player is home: locked behind them at night, the morning's light behind it by day. */
    private get houseFrontDoor(): Door | undefined {
        const [x, z] = frontDoor;
        const { doors } = this.streamer.ensure(bedroomConfig.house);
        return doors.find(({ center }) => Math.hypot(center[0] - x, center[1] - z) < 0.5);
    }

    /**
     * Out through the front door in the morning: a player who steps up to it once it stands open goes on into the light,
     * which rises until it fills the view, and then comes the last card. What is out there is never shown.
     */
    private goOut(): void {
        if (this.homecoming !== 'awake' || !this.canUse || this.layout.save.wentOut) return;

        const { x, z } = this.player.position;
        if (Math.hypot(x - frontDoor[0], z - frontDoor[1]) > goesOutWithin) return;
        const door = this.houseFrontDoor;
        if (!door || this.doors.openness(door) < 0.75) return;

        this.repose = undefined;
        const out: Vec2 = [-door.normal[0], -door.normal[1]];
        const scene = goingOut(this.eyePose, { position: frontDoor, yaw: yawAlong(out) }, this.layout.homeFloor);
        this.eyes.fillWithDay(scene.length);
        this.audio.hush(0, scene.length + 1);
        this.playScene(scene, () => this.endGame());
    }

    /** The end of it all: the credits over their music, and the last card, there again whenever the world is opened. */
    private endGame(): void {
        this.layout.save.wentOut = true;
        this.save();
        this.playTitleMusic();
        this.showLastCard(true);
        this.input.releaseLock();
    }

    private playTitleMusic(): void {
        const music = this.host.titleMusic();
        if (music) this.audio.playTitleMusic(music);
    }

    /** The last card, after the credits where the dream has only now ended (`isNew`): only a new world follows. */
    private showLastCard(isNew: boolean): void {
        const { save } = this.layout;
        this.title.visible = false;
        this.ending.show(
            save.escaped ?? { seconds: save.playSeconds ?? 0, places: this.layout.discoveredCount },
            save.echo,
            isNew,
        );
    }

    /** Plays a door's sound from where it stands relative to the player. */
    private hearDoor({ door, ...deed }: DoorEvent): void {
        this.audio.door(door, deed, this.placeSound(door.center));
        if (deed.kind !== 'open') return;

        const answers = this.sleeping.opened(door);
        if (this.knocking.opened(door) || answers) this.doors.unlockAll();
    }

    /** Turns the player to face a beast that springs at them, and says how it throws them down, unless they have asked for less motion. */
    private sprungAt(deltaSeconds: number): Quake | undefined {
        const beast = this.beastOut();
        const spring = beast && springOf(beast.kind);
        if (!beast?.head || !spring || beast.hunt.state !== 'caught' || this.wantsStillness.matches) return undefined;

        const { seconds } = beast.hunt;
        if (seconds >= caughtTimes(beast.kind).gone) return undefined;

        const { player, camera } = this;
        const [x, y, z] = minus(beast.head, [camera.position.x, camera.position.y, camera.position.z]);
        const ease = dampFactor(huntConfig.struck.turns, deltaSeconds);
        player.yaw += turnTo(player.yaw, yawAlong([x, z])) * ease;
        player.pitch = lerp(player.pitch, Math.atan2(y, Math.max(Math.hypot(x, z), 0.5)), ease);
        return struckAfter(spring, seconds, player.eyeHeight);
    }

    /** The beast that is after the player, or has them. */
    private beastOut(): { kind: Beast; hunt: Hunt; distance: number; head?: Vec3 } | undefined {
        const lurking = this.lurkingWolf.now;
        return lurking ? { ...lurking, kind: 'wolf' } : this.beastHunt.now;
    }

    /** How the machines landing round the player shake the ground, unless they have asked their system for less motion. */
    private groundShake(): Vec3 {
        if (this.wantsStillness.matches) return [0, 0, 0];

        const { x, y, z } = this.player.position;
        const jolts = this.streamer.around([x, z]).flatMap((chunk) => chunk.jolts);
        const [across, up, along] = tremorAt(jolts, [x, y, z], this.seconds);
        const quake = this.struck ?? this.waveFalling.shakes(this.seconds);
        this.player.quake = quake;
        const shaken = plus(this.abyss.shakes(this.seconds), quake.moves);
        const lift = this.locks.lock.shudder * (Math.sin(this.seconds * 61) + Math.sin(this.seconds * 23.7)) * 0.0016;
        return [across + shaken[0] + lift * 0.6, up + shaken[1] + lift, along + shaken[2]];
    }

    /**
     * The nearest of the things sounding within earshot, each playing what its room's mood has it play, and
     * no more of a kind than `sampleConfig` lets be heard: the nearest frogs of a pond, not all of them.
     */
    private heardEmitters(focus: Vec2): HeardEmitter[] {
        const heard: HeardEmitter[] = [];
        const eye = this.camera.position;
        for (const chunk of this.streamer.around(focus)) {
            for (const emitter of chunk.emitters) {
                const [x, y, z] = emitter.position;
                const distance = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
                if (distance > sampleConfig.emitters[emitter.kind].reach) continue;

                let programme = this.programmes.get(emitter);
                if (programme === undefined) {
                    const mood = moodOf(this.layout.chunk(chunk.coordinates));
                    programme = programmeOf(this.layout.seed, emitter, mood) ?? null;
                    this.programmes.set(emitter, programme);
                }
                if (!programme) continue;

                const key = `${emitter.kind} ${x} ${y} ${z}`;
                const { kind, blows } = emitter;
                heard.push({ key, kind, programme, at: this.placeSound([x, z]), distance, ...(blows && { blows }) });
            }
        }
        const counted = new Map<EmitterKind, number>();
        const nearest = heard
            .sort((a, b) => a.distance - b.distance)
            .filter((each) => {
                const count = (counted.get(each.kind) ?? 0) + 1;
                counted.set(each.kind, count);
                return count <= (each.blows ? sampleConfig.strikingOfAKind : sampleConfig.ofAKind);
            });
        return nearest.slice(0, sampleConfig.voices);
    }

    /** How a sound at `at` reaches the player: from the side it is on, in front or behind, quieter the further it is. */
    private placeSound(at: Vec2): Heard {
        const [dx, dz] = [at[0] - this.player.position.x, at[1] - this.player.position.z];
        const distance = Math.hypot(dx, dz);
        const right = [Math.cos(this.player.yaw), -Math.sin(this.player.yaw)];
        const pan = distance > 0.01 ? ((dx * right[0] + dz * right[1]) / distance) * 0.8 : 0;
        const forward = [-Math.sin(this.player.yaw), -Math.cos(this.player.yaw)];
        const bearing = Math.atan2(dx * right[0] + dz * right[1], dx * forward[0] + dz * forward[1]);
        return { pan, bearing, level: 1 / (1 + distance * 0.3) };
    }

    /**
     * Takes the player home when they walk through the exit. In a world begun before there was a bedroom, the game simply
     * ends there.
     */
    private checkExit(focus: Vec2): void {
        const exit = this.streamer.chunkAt(focus)?.exit;
        if (exit && this.homecoming === undefined) this.audio.approachExit();
        const inside = !!exit && distanceBetween(exit.position, focus) < exit.radius;
        if (!inside) {
            this.exitArmed = true;
            return;
        }
        if (!this.exitArmed || this.options.debugView || !this.input.locked || this.bedScene) return;

        this.exitArmed = false;
        const { save } = this.layout;
        save.escaped ??= { seconds: save.playSeconds ?? 0, places: this.layout.discoveredCount };
        this.audio.exitReached();
        this.statue.conclude();
        if (!this.layout.hasHome) {
            this.endGame();
            return;
        }
        this.returnHome();
        if (exit.from === 'light') this.eyes.dazzle();
        this.comeIn();
    }

    /** Through a doorway that stands in the deep: out of the light on the bed off another shore, with the slope up to it before them. */
    private checkWayToShore(focus: Vec2): void {
        const way = this.streamer.chunkAt(focus)?.toShore;
        const isIn = !!way && distanceBetween(way.position, focus) < way.radius;
        if (!isIn || this.options.debugView || this.bedScene) return;

        const { chunkSize } = worldConfig;
        const shore = this.layout.otherShore(chunkAt(...focus, chunkSize));
        if (!shore) return;

        const [x, z] = shore.position;
        this.streamer.ensure(chunkAt(x, z, chunkSize));
        const { height } = this.physics.floorAt(shore.position);
        this.lastFooting = undefined;
        this.player.teleport([x, height, z], yawAlong([-shore.outward[0], -shore.outward[1]]), 0);
        this.eyes.dazzle();
        this.atmosphere.invalidate();
        this.ocean.invalidate();
        this.save();
    }

    /**
     * Takes the lock the player stands in on through its work, and has the far end of it built meanwhile, so that nobody
     * waits for it in the dark.
     */
    private passLocks(deltaSeconds: number, focus: Vec2): void {
        const { locks, player } = this;
        if ((!this.input.locked && !this.options.debugView) || this.bedScene) return;

        const [x, z] = player.planarVelocity;
        locks.update(deltaSeconds, { position: focus, velocity: [x, z] });
        const { x: east, y: feet, z: south } = player.position;
        this.stairs.update(deltaSeconds, {
            position: [east, south],
            feet,
            yaw: player.yaw,
            pitch: player.pitch,
            strangeness: strangenessAt(this.layout.seed, focus),
        });
        this.streamer.ahead = locks.ahead ?? this.stairs.ahead;
        this.ocean.lock = locks.held;
        const { lock, place } = locks;
        const depth = lock.depthAt(place?.end ?? 'land');
        if (place && depth !== undefined)
            this.lockWater.update(deltaSeconds, { place, basin: lock.basin, flow: lock.flow });
        else this.lockWater.hide();
        const isLift = place?.end === 'lift';
        this.lockSigns.update(deltaSeconds, lock, isLift ? undefined : place);
        const running = this.seaRunning();
        if (place) this.audio.lock({ flow: lock.flow, depth: depth ?? 0, phase: lock.phase, isLift });
        else if (running) this.audio.lock({ ...running, phase: 'open', isUnpumped: true });
        else this.audio.lock();
    }

    /** How the sea sounds going out of the rooms or coming back into them, or falling through a doorway near by, if any of it can be heard. */
    private seaRunning(): Omit<LockHeard, 'phase'> | undefined {
        const { by, toGo, draws } = this.seaDraining;
        if (by) return { flow: 'draining', depth: toGo * drainConfig.sounds };
        if (draws && draws.pace < -0.05)
            return { flow: 'filling', depth: 0.6, far: 1 - Math.min(1, -draws.pace * 2.4) };
        if (draws && draws.pace > 0.05) return { flow: 'draining', depth: 0.9, far: 0.5 };

        const { level } = this.seaSpills.heard;
        return level > 0.02 ? { flow: 'filling', depth: 1.4, far: 1 - level * 0.8 } : undefined;
    }

    /** From one end of the emergency stair to the other, or round it again, in mid-stride. */
    private comeUpStair(position: Vec3, turned: number): void {
        this.player.carry(position, turned);
        this.lastFooting = undefined;
        this.atmosphere.invalidate();
        this.ocean.invalidate();
        this.save();
    }

    /** From one end of a lock to the other, in the dark, still on the same step. */
    private comeThroughLock(position: Vec3, turned: number): void {
        const { player } = this;
        this.lastFooting = undefined;
        player.teleport(position, player.yaw + turned, player.pitch);
        this.atmosphere.invalidate();
        this.ocean.invalidate();
        this.ocean.lock = this.locks.held;
        this.rollSea(0, this.shared.u_weather.value.w, true);
        this.save();
    }

    /** Footfalls and splashes: heard, and rippling the water where the feet break it. */
    private listenToFeet(): void {
        this.player.onFootstep = ({ surface, intensity, position, waterDepth, wetness }) => {
            this.audio.footstep(surface, intensity, { waterDepth, wetness });
            this.unease.heardStep(surface, intensity);
            if (waterDepth <= 0) return;

            this.ripples.add(position, this.seconds, 0.5 + 0.6 * intensity, waterDepth);
            // A foot kicked through shallow water throws a little of it up ahead.
            const kick = intensity * (1 - waterDepth / 0.5);
            if (kick > 0.2) this.spray.burst(position, this.player.position.y + waterDepth, this.seconds, 0.2 * kick);
        };
        this.player.onWaterCrossing = ({ entering, strength, position, surface }) => {
            this.audio.waterCrossing(entering, strength, this.deepestWade);
            if (entering) {
                this.ripples.splash(position, this.seconds, strength);
                this.spray.burst(position, surface, this.seconds, strength);
            } else this.ripples.drip(position, this.seconds, this.deepestWade);
            this.deepestWade = 0;
        };
    }

    /**
     * Lets the place press towards an uneasy moment, more where it is close and dark, far from home, or
     * strange, as far as its mood lets it, and plays it out: only out in the dream, with the player free to
     * move.
     */
    private feelUneasy(deltaSeconds: number, here: ChunkCoordinates, record: ChunkRecord, strangeness: number): void {
        const mood = this.moodHere(record);
        const position: Vec2 = [this.player.position.x, this.player.position.z];
        const pressure = pressureOf(
            record.zone,
            record.archetype,
            record.deadEnd === true || record.fear !== undefined,
            strangeness,
            mood,
            record.tint,
        );
        const isAbout = this.outInTheDream && !this.holdsUnease;
        if (isAbout) this.wayCome.update(deltaSeconds, chunkKey(here), record.zone, this.feet);
        this.stalker.update({
            deltaSeconds: isAbout ? deltaSeconds : 0,
            feet: this.feet,
            isHunting: beasts.goat.zones.includes(record.zone),
        });
        this.standingBeasts.update(this.feet);
        this.beastHunt.prepare();
        const velocity = this.velocityTo(position, deltaSeconds);
        this.beastHunt.update({
            deltaSeconds: this.outInTheDream ? deltaSeconds : 0,
            feet: this.feet,
            eyeHeight: this.camera.position.y - this.player.position.y,
            speed: Math.hypot(...velocity),
        });
        this.watchTunnel(deltaSeconds, position);
        const { eyesOpen: eyesBefore } = this.uneaseEffects;
        const roofed = zones[record.zone].enclosure === 'indoor' && this.atmosphere.open < 0.3;
        this.uneaseEffects = this.unease.update({
            deltaSeconds,
            place: chunkKey(here),
            mood,
            pressure,
            haunted: isHaunted(this.layout.seed, here, pressure),
            active: this.outInTheDream,
            held: this.holdsUnease,
            moving: this.player.speed > 0.4,
            running: this.isRunning,
            resting: this.repose !== undefined,
            yaw: this.player.yaw,
            position,
            velocity,
            roofed,
            darkWaits: mayBeTaken(this.statueMemory),
            beastsBehind: this.standingBeasts.behind,
            stalked: this.stalkedNow(),
            fleeing: fleeingOf(this.dreamer),
            warned: this.statue.warns,
        });
        const { eyesOpen } = this.uneaseEffects;
        if (eyesOpen !== eyesBefore && !this.bedScene) this.eyes.opennessAfterBlow = eyesOpen ?? 1;
        this.takeStatue(deltaSeconds, position, roofed);
        this.uneaseEffects = {
            ...this.uneaseEffects,
            power: Math.min(this.uneaseEffects.power, this.abyss.power, this.waveFalling.power, this.sleepLamps),
            dread: Math.max(this.uneaseEffects.dread, this.abyss.dread, this.waveFalling.dread, this.sleepDread),
        };
        // Nothing in the view moves of itself for someone who has asked for less motion.
        this.bend = this.wantsStillness.matches
            ? this.dreamLens.update(deltaSeconds, 'serene', 0)
            : this.dreamLens.update(deltaSeconds, mood, this.uneaseEffects.dread);
        this.spreadDark(position);
        this.glimpse.update(deltaSeconds, this.camera);
    }

    /** The beast that has come of itself and is near enough to be all that is going on, or has them. */
    private stalkedNow(): { by: Beast; how: 'near' | 'caught' } | undefined {
        const now = this.beastOut();
        if (!now || (!this.lurkingWolf.now && !isFromAfar(now.kind))) return undefined;
        if (now.hunt.state === 'caught') return { by: now.kind, how: 'caught' };
        return now.distance <= huntConfig.heard ? { by: now.kind, how: 'near' } : undefined;
    }

    /** Has the wolf in the nearest tunnel see who looks in, and that tunnel keep its dark. */
    private watchTunnel(deltaSeconds: number, position: Vec2): void {
        const found = this.streamer
            .around(position, 2)
            .flatMap(({ lair, coordinates }) => (lair ? [{ key: chunkKey(coordinates), lair }] : []))
            .sort((one, other) => this.metresTo(toPlan(one.lair.mouth)) - this.metresTo(toPlan(other.lair.mouth)))[0];
        const { x, y, z } = this.camera.position;
        const [ahead, up] = [Math.cos(this.camera.rotation.x), Math.sin(this.camera.rotation.x)];
        const { y: yaw } = this.camera.rotation;
        this.lurkingWolf.update(found, {
            deltaSeconds: this.outInTheDream ? deltaSeconds : 0,
            feet: this.feet,
            eyeHeight: y - this.player.position.y,
            look: { eye: [x, y, z], along: [-Math.sin(yaw) * ahead, up, -Math.cos(yaw) * ahead] },
        });
        const { u_lairDark: dark, u_lairReach: reach } = this.shared;
        reach.value.w = found ? 1 : 0;
        if (!found) return;

        const { middle, outward, across, along, top, rise } = found.lair.dark;
        dark.value.set(...middle, ...outward);
        reach.value.set(across, along, top + rise * along, 1);
        this.shared.u_lairRise.value = rise;
    }

    /** Lets the dark take the statue down a hall, and shows what that does to the picture. */
    private takeStatue(deltaSeconds: number, position: Vec2, roofed: boolean): void {
        const { statue, unease } = this.options;
        const { dark, front, blackout = 0 } = this.uneaseEffects;
        const elsewhere = this.statue.standing !== undefined || this.inTheGlass.standsIn !== undefined;
        const trying = unease !== undefined || (statue && statue.where !== 'taken');
        const effects = this.taken.update({
            deltaSeconds,
            active: this.outInTheDream,
            busy:
                !roofed ||
                !!trying ||
                elsewhere ||
                this.nearExit ||
                this.unease.playing !== undefined ||
                this.repose !== undefined ||
                this.holdsUnease,
            position,
            running: this.isRunning,
            dark,
            front,
        });
        this.uneaseEffects = {
            ...this.uneaseEffects,
            front: effects.front ?? front,
            blackout: Math.max(blackout, effects.blackout),
        };
        const { stands, opensEyes } = this.taken;
        if (stands) this.takenEyes.update(deltaSeconds, 0, this.camera.position, !opensEyes);
    }

    /** Whether the player jogs or sprints, rather than walks. */
    private get isRunning(): boolean {
        const { effort } = this.player;
        return effort === 'jogging' || effort === 'sprinting';
    }

    /** How the player has moved over the ground since the last frame, however hard they push at a wall. */
    private velocityTo([x, z]: Vec2, deltaSeconds: number): Vec2 {
        const [fromX, fromZ] = this.lastFooting ?? [x, z];
        this.lastFooting = [x, z];
        return deltaSeconds > 0 ? [(x - fromX) / deltaSeconds, (z - fromZ) / deltaSeconds] : [0, 0];
    }

    /** Stands the dark that follows where it is now, and lets each lamp it takes be heard as it dies. */
    private spreadDark(focus: Vec2): void {
        const { front } = this.uneaseEffects;
        const { value } = this.shared.u_followingDark;
        if (!front) {
            value.w = 0;
            this.deadLamps.clear();
            return;
        }
        value.set(...front.heading, front.edge, front.strength);
        for (const { fixture } of this.lampsAround(focus).fixtures) {
            if (fixture.fill) continue;

            const [x, , z] = fixture.position;
            const lit = lampBefore(front, [x, z]);
            if (lit > 0.9) this.deadLamps.delete(fixture);
            if (lit > 0.5 || this.deadLamps.has(fixture)) continue;

            this.deadLamps.add(fixture);
            this.hearLampDie([x, z]);
        }
    }

    /** The clunk of a lamp dying at `at`; of a row dying together, the first is heard for all. */
    private hearLampDie(at: Vec2): void {
        if (this.seconds - this.lastLampHeard < 0.22) return;

        this.lastLampHeard = this.seconds;
        const { x, z } = this.player.position;
        const { yaw } = this.player;
        const behind = (at[0] - x) * -Math.sin(yaw) + (at[1] - z) * -Math.cos(yaw) < 0;
        this.audio.lampDies({ ...this.placeSound(at), behind });
    }

    /** Whether the player is out in the dream and free to move: not paused, in bed, at home or under water. */
    private get outInTheDream(): boolean {
        return (
            this.input.locked && !this.architecting && !this.bedScene && !this.homecoming && !this.player.isUnderwater
        );
    }

    /**
     * Remembers how the dream is walked, out in it: running, standing or sitting still, and what holds the
     * eye among the sights of the chunks around, and what it is.
     */
    private watchDreamer(deltaSeconds: number, focus: Vec2, mood: Mood): void {
        if (!this.outInTheDream) return;

        fade(this.dreamer, deltaSeconds);
        const { speed } = this.player;
        if (this.repose || speed < dreamerConfig.lingeringSpeed) this.dreamer.lingering += deltaSeconds;
        else this.dreamer.rushing += deltaSeconds * hasteOf(this.player.effort, mood);
        const { position, rotation } = this.camera;
        const sights = this.streamer.around(focus).flatMap((chunk) => chunk.sights);
        const look = { eye: [position.x, position.z] satisfies Vec2, yaw: rotation.y, pitch: rotation.x };
        const held = this.gaze.update(deltaSeconds, look, sights);
        if (!held) return;

        const { tone, motif, seconds } = held;
        this.dreamer.looked[tone] = (this.dreamer.looked[tone] ?? 0) + deltaSeconds;
        this.dreamer.beheld[tone] = (this.dreamer.beheld[tone] ?? 0) + deltaSeconds;
        if (!motif) return;

        stare(this.dreamer, motif, deltaSeconds, seconds);
        rememberStared(this.statueMemory, motif, seconds);
    }

    /**
     * Whether nothing solid stands, at the eye height of someone with their feet at `feet`, between two points on the
     * floor plane, short of the second, for a gaze as wide as `width` metres either side.
     */
    private inSight(from: Vec2, to: Vec2, feet = this.player.position.y, width?: number): boolean {
        const length = distanceBetween(from, to);
        const stride = width ? width * 2 : 0.5;
        const steps = Math.floor((length - 1) / stride);
        const points = Array.from({ length: Math.max(0, steps) }, (_, index): Vec2 => {
            const along = ((index + 1) * stride) / length;
            return lerp2(from, to, along);
        });
        return !this.physics.isAnyBlocked(points, feet + 1.2, 0.5, width);
    }

    /** Where the player's feet are, in the world. */
    private get feet(): Vec3 {
        const { x, y, z } = this.player.position;
        return [x, y, z];
    }

    /** Lets the statue come, watch or go, as the player walks. */
    private moveStatue(deltaSeconds: number, position: Vec2): void {
        const beside = this.sitsBeside;
        if (this.outInTheDream) {
            const quiet = this.repose?.settled === true && this.unease.playing === undefined;
            this.company.update({ deltaSeconds, position, beside, quiet });
            this.handInHand.update(deltaSeconds, this.holdsHand && quiet);
            this.stoodPlaces.update(deltaSeconds, this.staying);
            this.tireLamp(deltaSeconds);
            this.quietenPlace();
            this.shared.u_lightFieldStrength.value = 1 + statueConfig.beside.fuller * this.company.warmth;
        }
        const inGlass = this.lookInGlass(deltaSeconds, position);
        this.statue.update({
            deltaSeconds,
            active: this.outInTheDream,
            busy:
                this.isSettingOff ||
                this.unease.playing !== undefined ||
                inGlass ||
                this.shelter.within ||
                this.taken.plays,
            // The dark that has it already is none it could warn of.
            dark: this.taken.plays ? undefined : this.uneaseEffects.dark,
            darkMayCome: this.unease.darkMayCome,
            nearExit: this.nearExit,
            position,
            moving: this.player.speed > 0.4,
            running: this.isRunning,
            speed: this.player.speed,
            resting: this.repose !== undefined,
            beside,
            warmed: this.company.isWarmed,
            holding: this.holdsHand,
            held: this.handInHand.isTaken,
            yaw: this.player.yaw,
        });
        const { standing } = this.statue;
        this.lostPiece.update({
            deltaSeconds,
            active: this.outInTheDream,
            busy:
                this.isSettingOff ||
                standing !== undefined ||
                this.unease.playing !== undefined ||
                inGlass ||
                this.taken.plays,
            feet: this.feet,
            moving: this.player.speed > 0.4,
        });
        if (standing) this.statueEyes.update(deltaSeconds, this.lightOnStatue(standing), this.camera.position);
        const { standsIn } = this.inTheGlass;
        if (standsIn) this.glassEyes.update(deltaSeconds, this.lightOnStatue(standsIn.stands), this.camera.position);
    }

    /** How brightly the statue is lit where it stands: by the place, and by the lamps that still burn there. */
    private lightOnStatue(standing: Standing): number {
        const [x, y, z] = standing.feet;
        const face: Vec3 = [x, y + 1.6, z];
        const { version } = this.streamer;
        if (this.litBy?.standing !== standing || this.litBy.version !== version)
            this.litBy = { standing, version, lamps: this.lampsShiningOn(face, y) };
        return this.lightAt(face, this.litBy.lamps);
    }

    /**
     * Whether lamps, and not the day, light the face of someone standing at `feet` at least so brightly. It asks of the strongest lamps first
     * whether anything stands before them, and of no more than it must.
     */
    private isLit([x, y, z]: Vec3, least: number): boolean {
        const face: Vec3 = [x, y + 1.6, z];
        const { exposure } = zones[this.zoneAt([x, z])].atmosphere;
        const burning = this.lampsAround([x, z]).fixtures.filter(({ fixture }) => !fixture.fill);
        const lamps = lampsOn(face, burning, () => true)
            .map((lamp) => ({ lamp, light: lampLight([lamp], this.seconds, (at) => this.powerAt(at)) * exposure }))
            .sort((a, b) => b.light - a.light);
        let light = 0;
        let left = lamps.reduce((sum, each) => sum + each.light, 0);
        for (const each of lamps) {
            if (light >= least || light + left < least) break;

            left -= each.light;
            const [lampX, , lampZ] = each.lamp.fixture.position;
            if (this.inSight([x, z], [lampX, lampZ], y)) light += each.light;
        }
        return light >= least;
    }

    /** The lamps whose light falls on a point over a floor at `floor`. */
    private lampsShiningOn(point: Vec3, floor: number): ReturnType<typeof lampsOn> {
        const at: Vec2 = [point[0], point[2]];
        return lampsOn(point, this.lampsAround(at).fixtures, (lamp) => this.inSight(at, lamp, floor));
    }

    /** How brightly a point is lit now, by the place and by `lamps`. */
    private lightAt(point: Vec3, lamps: ReturnType<typeof lampsOn>): number {
        const { enclosure, atmosphere } = zones[this.zoneAt([point[0], point[2]])];
        // The dark that follows takes the light of the place with its lamps.
        const ambient = ambientOf(atmosphere, enclosure === 'outdoor') * this.suppliedAt(point);
        const light = lampLight(lamps, this.seconds, (at) => this.powerAt(at) * this.tiredLamp.levelAt(at));
        return ambient + light * atmosphere.exposure;
    }

    /**
     * Lets someone stand in a looking-glass near the player, if mirrors are drawn. Whether the player is in the room
     * with it while they do, so that the statue does not come then as well.
     */
    private lookInGlass(deltaSeconds: number, position: Vec2): boolean {
        if (!this.mirrors) return false;

        const here = this.streamer.chunkAt(position)?.inGlass;
        const { x, y, z } = this.camera.position;
        this.inTheGlass.update({
            deltaSeconds,
            active: this.outInTheDream,
            place: here ?? this.streamer.around(position).find((chunk) => chunk.inGlass)?.inGlass,
            elsewhere: this.statue.standing !== undefined,
            eye: [x, y, z],
            yaw: this.player.yaw,
        });
        const { standsIn } = this.inTheGlass;
        return standsIn !== undefined && here === standsIn;
    }

    /** Whether any of a looking-glass is in view or nearly, with no wall or shut door before it. */
    private isGlassNearView({ middle: [x, y, z], facing, halfWidth }: GlassPlace): boolean {
        const { position } = this.camera;
        const toGlass = new Vector3(x, y, z).sub(position);
        const wide = Math.atan2(halfWidth, toGlass.length());
        const half = Math.atan(Math.tan((this.camera.fov * Math.PI) / 360) * Math.hypot(1, this.camera.aspect));
        if (toGlass.angleTo(this.camera.getWorldDirection(this.lookDirection)) > half + wide + 0.2) return false;

        const colliders = this.streamer
            .around([position.x, position.z], 2)
            .flatMap((chunk) => [...chunk.colliders, ...this.shutPanels(chunk.doors)]);
        // Just out from the wall it hangs on, which would hide it.
        const before: Vec3 = [x + facing[0] * 0.15, this.player.position.y, z + facing[1] * 0.15];
        return !hiddenByWalls(colliders, [position.x, position.y, position.z], before, halfWidth);
    }

    /** The panelled doors among `doors` that stand shut, as the walls they are to the eye. */
    private shutPanels(doors: readonly Door[]): Collider[] {
        return doors
            .filter((door) => door.style === 'panel' && this.doors.openness(door) === 0)
            .map(({ center: [x, z], normal, halfWidth, bottom, height, thickness }) => {
                const [alongX, alongZ] = normal[0] === 0 ? [halfWidth, thickness] : [thickness, halfWidth];
                const rect = { x0: x - alongX, z0: z - alongZ, x1: x + alongX, z1: z + alongZ };
                return { shape: 'box', ...rect, bottom, top: bottom + height, wall: true };
            });
    }

    /** Whether the player sits, or is sitting down, in the place the statue left free beside it. */
    private get sitsBeside(): boolean {
        const { repose } = this;
        const { standing } = this.statue;
        if (!repose || repose.rising || !standing) return false;

        const [x, , z] = repose.rest.eye;
        return isBeside(standing, [x, z]);
    }

    /** Whether the player has the statue's hand in theirs, or is taking it. */
    private get holdsHand(): boolean {
        return this.repose?.rest.kind === 'hold' && !this.repose.rising;
    }

    /** The mood of a place to the player: darker than its own to someone who slept through every knock. */
    private moodHere(record: ChunkRecord): Mood {
        const mood = moodOf(record);
        return this.dreamer.dreads && !(record.zone in homeZones) ? dreadedMood(mood) : mood;
    }

    /** Whether a seat may be taken: any but a strewn bed, and no bed at home but their own. */
    private maySleepIn({ posture, strewn, hips: [x, , z] }: Seat): boolean {
        return posture !== 'lying' || (!strewn && !this.homecoming && !(this.zoneAt([x, z]) in homeZones));
    }

    /** Where the player rests, settled, if one could fall asleep there: not beside the statue, nor leaning, nor holding its hand. */
    private get rested(): Rested | undefined {
        const { repose, bedSeat } = this;
        if (!repose?.settled || repose.rising || !bedSeat || this.sitsBeside) return undefined;

        const { kind } = repose.rest;
        if (kind === 'lean' || kind === 'hold') return undefined;
        const [x, , z] = bedSeat.hips;
        return { key: keyOfSeat(bedSeat), at: [x, z], lies: kind !== 'sit' };
    }

    /** What the knocking that wakes them acts through. */
    private createSleeping(only?: SleepTrial): Sleeping {
        return new Sleeping(
            this.dreamer,
            {
                knock: (door, step) => {
                    const { level, muffled, by } = calls[step - 1];
                    const at = this.placeSound(door.center);
                    this.audio.knockOnSleeper({ ...at, level: at.level * level }, muffled, by === 'fist');
                    if (step > 1) this.doors.knockOn(door, by);
                },
                stand: (chairs, at) => this.standVigil(chairs, at),
                bang: (door) => {
                    this.audio.bang({ ...this.placeSound(door.center), level: 1 });
                    this.doors.breakOpen(door);
                },
            },
            only,
        );
    }

    /** Follows the player towards sleep where they rest, and through what comes of it. */
    private sleepOn(deltaSeconds: number): void {
        if (!this.outInTheDream) return;

        const { sleeping } = this;
        const wereOpen = sleeping.eyesOpen;
        const asleep = sleeping.update({
            deltaSeconds,
            rest: this.rested,
            position: [this.player.position.x, this.player.position.z],
            looks: this.looksAbout,
            disturbed: this.isDisturbed && !sleeping.isCalled,
        });
        this.looksAbout = false;
        if (sleeping.eyesOpen < 1 || wereOpen < 1) this.eyes.openness = sleeping.eyesOpen;
        const lamps = Math.max(sleeping.lamps, this.sleepLamps - deltaSeconds * 2);
        this.sleepLamps = Math.min(lamps, this.sleepLamps + deltaSeconds * 0.5);
        this.sleepDread += (sleeping.dread - this.sleepDread) * Math.min(1, deltaSeconds * 1.2);
        this.leaveVigil();
        if (asleep) this.fallAsleep(asleep);
    }

    /** Asleep: in the dark it is settled where and to what they wake. */
    private fallAsleep(rest: Rested): void {
        const { x, z } = this.player.position;
        const here = chunkAt(x, z, worldConfig.chunkSize);
        this.audio.hush(0, 1);
        this.playScene(allDark(this.eyePose, sleepingConfig.dark), () => {
            const sleep = this.sleeping.sleep(rest, {
                far: () => this.findPlaceToWake(here, rest.key),
                door: () => this.doorToSleeper(here, rest.at),
            });
            if (sleep.kind === 'carried') {
                this.wakeFarOff(sleep.to);
                return;
            }
            // Their eyes open on the room as they left it, but for what has come into it.
            const { door } = this.sleeping;
            if (door) this.doors.stand(door.key, 0);
            if (sleep.kind === 'called') {
                this.sleepLamps = this.sleeping.lamps;
                this.sleepDread = this.sleeping.dread;
            }
            this.sleeping.wake(sleep.kind);
            this.soundLeft = 0;
            this.save();
        });
    }

    /** A bed much further along the walk to wake in, or some open floor, found among rooms nobody has come to yet. */
    private findPlaceToWake(here: ChunkCoordinates, key: string): { place: PlaceToWake; key: string } | undefined {
        const { journey, seed } = this.layout;
        if (!journey) return undefined;

        let floor: PlaceToWake | undefined;
        for (const room of roomsAhead(journey, here, hash(seed, key, 'sleep'))) {
            if (this.layout.isNearExit(room, 3)) continue;

            const { seats, elevation } = this.streamer.ensure(room);
            const side = this.layout.wayOn(room);
            if (!side) continue;

            this.streamer.ensure(neighborOf(room, side));
            const leadsOut = (feet: Vec3) => this.leadsOutAt(room, side, feet);
            const bed = bedToWakeIn(seats, this.physics, leadsOut);
            if (bed?.kind === 'bed') return { place: bed, key: keyOfSeat(bed.seat) };
            floor ??= floorToWakeOn(room, elevation, this.physics, leadsOut);
        }
        return floor && { place: floor, key: 'floor' };
    }

    /** Whether someone at `feet` in `room` could walk out by `side` of it, looked for there and then: for in the dark only. */
    private leadsOutAt(room: ChunkCoordinates, side: Side, feet: Vec3): boolean {
        const goal = this.goalThrough(room, side);
        const wish = { from: feet, aim: [goal.aim[0], feet[1], goal.aim[2]] satisfies Vec3, isThere: goal.isThere };
        const finder = this.wayFinder(this.wayBody, wish, () => true, true);
        for (let spell = 0; spell < 10; spell++) {
            const way = finder.advance(40);
            if (way !== 'looking') return way.arrives;
        }
        return false;
    }

    /** The door somebody would knock at for someone asleep at `at`: the first on their way out, or else the nearest that opens. */
    private doorToSleeper(here: ChunkCoordinates, at: Vec2): Door | undefined {
        const { within } = sleepingConfig.door;
        const doors = this.streamer
            .around(at)
            .flatMap((chunk) => chunk.doors)
            .filter(({ key, center, bottom, ofProp, painted }) => {
                const isOnFloor = Math.abs(bottom - this.player.position.y) < 1;
                return (
                    !ofProp && !painted && key !== bedroomDoorKey && isOnFloor && distanceBetween(center, at) < within
                );
            })
            .filter((door) => !this.doors.isLocked(door));
        const way = this.wayNow(here);
        const [nearest] = doors.sort((a, b) => distanceBetween(a.center, at) - distanceBetween(b.center, at));
        const door = (way && doorAlong(way, doors)) ?? nearest;
        if (door) this.knocking.quieten(door);
        return door;
    }

    /** The way on foot out of the room, looked for there and then: for in the dark only. */
    private wayNow(here: ChunkCoordinates): FoundWay | undefined {
        this.wayThrough.forget();
        for (let spell = 0; spell < 10; spell++) {
            const way = this.wayThrough.from(here, 40);
            if (way !== 'looking') return way;
        }
        return undefined;
    }

    /**
     * Opens their eyes at `place`, once what lies round it is built: in the bed there, or coming round on the floor. Whoever
     * comes `fromSea` rather than out of a sleep faces the way it left them, after so many seconds more in the dark.
     */
    private wakeFarOff(place: PlaceToWake, fromSea?: { yaw: number; ashore: number }): void {
        const feet = place.kind === 'bed' ? place.standing : place.feet;
        const rest = place.kind === 'bed' ? sittingOn({ seat: place.seat, along: 0 }, [feet[0], feet[2]]) : undefined;
        const yaw = rest?.yaw ?? fromSea?.yaw ?? this.player.yaw;
        const eye: EyePose = rest
            ? { position: rest.eye, yaw, pitch: rest.pitch }
            : { position: [feet[0], feet[1] + 0.2, feet[2]], yaw, pitch: 0 };
        this.repose = undefined;
        this.bedSeat = undefined;
        this.lastFooting = undefined;
        this.vigil.set([]);
        this.player.teleport(feet, yaw);
        this.atmosphere.invalidate();
        this.ocean.invalidate();
        this.onceBuiltRound(feet, () => {
            this.soundLeft = 0;
            // Sleep opens their eyes again itself, but not under water.
            if (!fromSea) this.sleeping.wake('carried');
            if (rest && place.kind === 'bed') {
                const lie = () => {
                    this.bedSeat = place.seat;
                    this.repose = new Repose(eye, { ...rest, standing: feet });
                    this.repose.advance(60);
                    this.movementReleased = false;
                    this.save();
                };
                if (fromSea)
                    this.playScene(allDark(eye, fromSea.ashore), () => this.playScene(lidsMoving(eye, true), lie));
                else lie();
                return;
            }
            this.playScene(comingRound(feet, yaw, fromSea?.ashore ?? 0.4), ({ yaw: looks, pitch }) => {
                this.player.teleport(feet, looks, pitch);
                this.eyes.opennessAfterBlow = 1;
                this.save();
            });
        });
    }

    /** Keeps the dark over the player's eyes until what lies round `feet` is built, then goes on with `then`. */
    private onceBuiltRound(feet: Vec3, then: () => void, spells = 20): void {
        const [x, y, z] = feet;
        if (spells === 0 || this.streamer.isBuiltRound(chunkAt(x, z, worldConfig.chunkSize))) {
            then();
            return;
        }
        const eye: EyePose = { position: [x, y + 0.2, z], yaw: this.player.yaw, pitch: 0 };
        this.playScene(allDark(eye, 0.7), () => this.onceBuiltRound(feet, then, spells - 1));
    }

    /** Has chairs stand round the bed, turned to it, or, with none, has them gone once nobody looks. */
    private standVigil(chairs: number, at: Vec2): void {
        this.vigilOver = chairs === 0;
        if (this.vigilOver) return;

        const seat = this.bedSeat;
        const here = chunkAt(at[0], at[1], worldConfig.chunkSize);
        const way = chairs ? this.wayNow(here) : undefined;
        this.vigil.set(seat && way ? chairsRound(seat, chairs, way.places, this.physics) : []);
    }

    /** Takes the chairs away once it is over, while nobody sees them. */
    private leaveVigil(): void {
        const { stand } = this.vigil;
        if (!stand.length || !this.vigilOver) return;
        if (stand.every(({ feet: [x, y, z] }) => this.isOutOfSight([x, y + 0.5, z]))) this.vigil.set([]);
    }

    /** The chairs stop a body, as any chair does. */
    private vigilColliders(): Collider[] {
        const { radius, height } = vigilChairSize;
        return (this.vigil?.stand ?? []).map(({ feet: [x, bottom, z] }) => ({
            shape: 'circle',
            center: [x, z],
            radius,
            bottom,
            top: bottom + height,
        }));
    }

    /** Whether nothing uneasy may begin: the statue is with the player, or was until just now, the dark is taking it, or they are in a cabin. */
    private get holdsUnease(): boolean {
        const isKept = this.company.holds || this.handInHand.holds || this.taken.plays;
        return isKept || this.shelter.within || this.locks.isWorking || this.sleeping.isCalled;
    }

    /** How the player stays where they are, standing still or sitting, or not at all while they walk or hold a hand. */
    private get staying(): StoodPlace | undefined {
        const { repose, feet } = this;
        if (!repose)
            return this.player.speed < dreamerConfig.lingeringSpeed ? { feet, yaw: this.player.yaw } : undefined;
        if (!repose.settled || repose.rest.kind !== 'sit') return undefined;

        const { eye, yaw, standing } = repose.rest;
        return { feet: standing, yaw, hips: [eye[0], eye[2]] };
    }

    /** Turns a lamp near an empty place down out of sight, and lets it come on as the room warms. */
    private tireLamp(deltaSeconds: number): void {
        const { standing } = this.statue;
        const free = standing?.seat?.free;
        if (free && standing !== this.dimmedFor) {
            this.dimmedFor = standing;
            // From before the bench, whose own box would stand in the way.
            const at: Vec2 = [free.hips[0] + Math.sin(standing.turn), free.hips[2] + Math.cos(standing.turn)];
            const fixtures = this.lampsAround(at).fixtures.map(({ fixture }) => fixture);
            const seat = { hips: free.hips, yaw: standing.turn + Math.PI };
            this.tiredLamp.choose(lampOver(fixtures, seat, (lamp) => this.inSight(at, lamp, free.floor)));
        }
        this.tiredLamp.update({
            deltaSeconds,
            tired: !!free && !this.company.isWarmed,
            unseen: (lamp) => this.isOutOfSight(lamp),
            warmth: this.company.warmth,
        });
    }

    /** Whether a point is well out of the player's view, or behind walls. */
    private isOutOfSight([x, y, z]: Vec3): boolean {
        const { position } = this.camera;
        const away = new Vector3(x, y, z).sub(position);
        if (away.angleTo(this.camera.getWorldDirection(this.lookDirection)) > 1.35) return true;

        return this.isHiddenByWalls([x, this.player.position.y, z]);
    }

    /** Draws the place's sound back as far as the room has warmed, or the hand in theirs has quietened it. */
    private quietenPlace(): void {
        const { warmth } = this.company;
        const { quiet } = this.handInHand;
        const { beside, hand } = statueConfig;
        const sensedLeft = Math.min(this.sensing.soundLeft, this.sleeping.heard);
        const isQuieter = warmth > 0 || quiet > 0 || sensedLeft < 1;
        this.audio.spared = isQuieter;
        const soundLeft = Math.min(lerp(1, beside.quiet, warmth), lerp(1, hand.quiet, quiet), sensedLeft);
        if (Math.abs(soundLeft - this.soundLeft) < 0.02 && (isQuieter || this.soundLeft === 1)) return;

        this.soundLeft = soundLeft;
        this.audio.hush(soundLeft, 1);
    }

    /** How far a lamp at `position` has turned warm, from 0 to 1, for someone sitting beside the statue. */
    private warmthAt([x, , z]: Vec3): number {
        const { place, warmth } = this.company;
        if (!place || warmth === 0) return 0;

        const { lampsWithin } = statueConfig.beside;
        return warmth * smoothstep(lampsWithin, lampsWithin / 2, distanceBetween(place, [x, z]));
    }

    /** How much more light a lamp at `position` gives as the room warms, or less, if it is the one gone dim. */
    private liftAt(position: Vec3): number {
        const warmed = 1 + statueConfig.beside.brighter * this.warmthAt(position);
        const led = this.leadingLight.liftAt(position) * this.sensing.lightLeftAt(position);
        return this.tiredLamp.levelAt(position) * warmed * led;
    }

    /** Has the lamp over the way on burn brighter for someone who has walked a while and got no further. */
    private leadOn(deltaSeconds: number, here: ChunkCoordinates): void {
        const { journey } = this.layout;
        if (!journey) return;

        const place = placeOf(journey, here);
        this.leadingLight.update({
            deltaSeconds,
            walking: this.outInTheDream && !this.repose && this.player.speed > 0.3 && this.zone !== 'bedroom',
            asked: this.sensing.asksForLamp,
            room: chunkKey(here),
            along: place && place.deadEnd === undefined ? place.along : undefined,
            lamp: () => this.lampOverWayOn(here),
        });
    }

    /** The lamp of a room that hangs nearest where the way on foot from the player leaves it, if one is near. */
    private lampOverWayOn(room: ChunkCoordinates): Vec2 | 'looking' | undefined {
        const way = this.wayThrough.from(room, leadingLightConfig.looksFor);
        if (!way || way === 'looking') return way;

        return lampOverWay(way, this.streamer.chunk(room)?.fixtures ?? []);
    }

    /** Starts looking for the way on foot from the player out of `room`, once what lies past its opening is built. */
    private beginWayThrough(room: ChunkCoordinates): WayFinder | 'waiting' | undefined {
        const goal = this.goalFrom(room);
        if (!goal || !this.streamer.chunk(room)) return undefined;
        if (!this.streamer.isBuiltRound(chunkAt(goal.aim[0], goal.aim[2], worldConfig.chunkSize))) return 'waiting';

        return this.wayFinder(this.wayBody, { from: this.feet, ...goal }, () => true, true);
    }

    /** The player's own body, as a way on foot is looked for it. */
    private get wayBody(): WayBody {
        return { radius: playerRadius + 0.02, height: worldConfig.bodyHeight, climbs: worldConfig.maximumStep };
    }

    /** What shows the way on, acting on the doors, the lamps and the sound round the player. */
    private createSensing(only?: SignKind): Sensing {
        const { reaches } = sensingConfig.wind;
        const signs = signsRound({
            around: (position) => this.streamer.around(position),
            doors: this.doors,
            hasWind: () => this.atmosphere.open > 0.5 && this.atmosphere.wind > reaches && !this.skyComesFromWind,
            isRefuge: () => this.shelter.within,
            hearKnock: (door) => this.audio.knockOnce(this.placeSound(door.center)),
        });
        const call = (heard: Call, from: Vec2) => this.audio.call(heard, this.placeSound(from).bearing);
        return new Sensing({ ...signs, call }, only);
    }

    /** Whether they keep still to find their bearings: sitting, lying, leaning, or crouched without a step, and nothing else going on. */
    private get keepsStill(): boolean {
        if (!this.outInTheDream || this.zone === 'bedroom' || this.sitsBeside || this.holdsHand) return false;
        if (this.isDisturbed || this.sleeping.isCalled) return false;

        const { repose, player } = this;
        if (repose) return repose.settled && !repose.rising;
        return player.crouching > 0.9 && player.speed < dreamerConfig.lingeringSpeed && !player.inWater;
    }

    /** Whether something is going on that nobody would sit still through, let alone sleep. */
    private get isDisturbed(): boolean {
        const isStalked = this.stalkedNow() !== undefined || this.taken.plays;
        return this.unease.playing !== undefined || isStalked || this.locks.isWorking;
    }

    private senseWay(deltaSeconds: number, here: ChunkCoordinates, mood: Mood): void {
        const still = this.keepsStill;
        // The way is looked for from where they settle, not from where they came into the room.
        if (still && !this.wasStill) this.wayThrough.forget();
        this.wasStill = still;
        this.sensing.update({
            deltaSeconds,
            still,
            position: [this.player.position.x, this.player.position.z],
            mood,
            dreamer: this.dreamer,
            way: () => this.wayThrough.from(here, sensingConfig.looksFor),
        });
    }

    /** Has the wind blow as the weather has it, or come round to the way on for someone keeping still. */
    private turnWind(deltaSeconds: number, sky: WeatherNow, position: Vec2): void {
        this.skyComesFromWind = sky.front !== undefined || sky.traits.thunderheads > 0;
        // All the air goes out to the great wave, whoever keeps still.
        const drawn = this.waveFalling.isComing ? this.layout.outToSea : undefined;
        const sign = drawn || this.skyComesFromWind ? undefined : this.sensing.wind;
        const toward = drawn ?? sign;
        this.wind = this.windTurner.update({ seconds: this.seconds, deltaSeconds, veer: sky.veer, position, toward });
        this.windRises = clamp(this.windRises + (sign ? deltaSeconds : -deltaSeconds) / windTurning.seconds, 0, 1);
    }

    /** The weather with wind enough in it to be followed, while the wind shows the way on. */
    private skyWithSign(sky: WeatherNow): WeatherNow {
        if (this.windRises === 0) return sky;

        const { wind } = sky.traits;
        const blows = lerp(wind, Math.max(wind, sensingConfig.wind.blows), this.windRises);
        return { ...sky, traits: { ...sky.traits, wind: blows } };
    }

    /**
     * The statue is stone: it stops a body, but never where one could not walk round it. On a seat, the seat does,
     * and, where the player may come to sit beside it, its knees.
     */
    private statueColliders(): Collider[] {
        const standing = this.statue?.standing ?? this.taken?.stands;
        if (!standing || (standing.seat && !standing.seat.free)) return [];

        const [x, bottom, z] = standing.feet;
        if (standing.seat) {
            const knees: Vec2 = [x + Math.sin(standing.turn) * 0.45, z + Math.cos(standing.turn) * 0.45];
            return [{ shape: 'circle', center: knees, radius: 0.25, bottom, top: bottom + 0.6 }];
        }
        return [{ shape: 'circle', center: [x, z], radius: 0.3, bottom, top: bottom + 1.9 }];
    }

    /** A piece of the statue is stone too, up to a knee. */
    private pieceColliders(): Collider[] {
        const lies = this.lostPiece?.lies;
        if (!lies) return [];

        const [x, bottom, z] = lies.feet;
        return [{ shape: 'circle', center: [x, z], radius: 0.16, bottom, top: bottom + 0.5 }];
    }

    /** Whether the statue, standing there, might be seen: in view or nearly, with no wall before it, or in a looking-glass. */
    private couldBeSeen(standing: Standing): boolean {
        const { position } = this.camera;
        const [x, , z] = standing.feet;
        const mirrored = [this.streamer.chunkAt([position.x, position.z]), this.streamer.chunkAt([x, z])].some(
            (chunk) => chunk?.batches.some(({ slot }) => this.library.roleOf(slot.material).mirror),
        );
        if (mirrored) return true;
        if (!this.statueFigure.nearView(this.camera, standing)) return false;

        return !this.isHiddenByWalls(standing.feet);
    }

    /** Whether walls hide the whole of the statue from the player, standing at `feet`. */
    private isHiddenByWalls(feet: Vec3): boolean {
        const { x, y, z } = this.camera.position;
        const colliders = this.streamer.around([x, z], 2).flatMap((chunk) => chunk.colliders);
        return hiddenByWalls(colliders, [x, y, z], feet, statueReach);
    }

    /**
     * How far from the middle of the view the statue is, at its chest or `height` over its feet, in radians, while the
     * player sees it and is no further off than `within`.
     */
    private offCentre(
        standing: Standing,
        height?: number,
        within: number = statueConfig.answers.sight,
    ): number | undefined {
        const { x, z } = this.camera.position;
        const [sx, sy, sz] = standing.feet;
        if (Math.hypot(sx - x, sz - z) > within) return undefined;

        const angle = this.statueFigure.offCentre(this.camera, standing, height);
        return angle !== undefined && this.inSight([x, z], [sx, sz], sy, 0.12) ? angle : undefined;
    }

    /**
     * Starts looking for where the player, going on, would come upon the statue, `soonest` metres on at least. For
     * the `parting` that is on the way to the exit alone, and in the open too where they look elsewhere.
     */
    private searchAhead(world: StatueWorld, soonest: number, standing?: Standing, parting = false): WayAhead {
        const { feet } = this;
        const here = chunkAt(feet[0], feet[2], worldConfig.chunkSize);
        const onTheWay = new Set<string>();
        for (let on = here, length = 0; length < 4; length++) {
            onTheWay.add(chunkKey(on));
            const way = this.wayOnFrom(on);
            if (!way) break;

            on = neighborOf(on, way.side);
        }
        const isOnTheWay = (coordinates: ChunkCoordinates) => onTheWay.has(chunkKey(coordinates));
        return new WayAhead(
            {
                floorAt: (position, height) => this.physics.floorAt(position, height),
                colliders: (coordinates) => {
                    const chunk = this.streamer.chunk(coordinates);
                    const shut = chunk?.doors.filter((door) => this.doors.isLocked(door)) ?? [];
                    return chunk && [...chunk.colliders, ...this.doors.colliders(shut)];
                },
                mayStand: (at) =>
                    (!parting || isOnTheWay(chunkAt(at[0], at[2], worldConfig.chunkSize))) && mayStand(world, at),
                hidden: (at) => (parting ? !this.couldBeSeen({ feet: at, turn: 0 }) : this.isHiddenByWalls(at)),
                isInDaylight: parting ? (at) => this.isInDaylight(at) : undefined,
                lamps: (at) => this.lampsAround([at[0], at[2]]).fixtures.map(({ fixture }) => fixture),
                isOnTheWay,
            },
            {
                from: feet,
                heading: (parting && this.headingOnward(here)) || headingOf(this.player.yaw),
                soonest,
                standing,
                openly: parting,
            },
        );
    }

    /** Which way the way on to the exit lies from the player, in the chunk they are in, where the layout knows it. */
    private headingOnward(here: ChunkCoordinates): Vec2 | undefined {
        const way = this.wayOnFrom(here);
        const opening = way && middleOfOpening(here, way.side, way.shape);
        if (!opening) return undefined;

        const { x, z } = this.player.position;
        const [dx, dz] = [opening[0] - x, opening[1] - z];
        const distance = Math.max(Math.hypot(dx, dz), 1e-6);
        return [dx / distance, dz / distance];
    }

    /** Whether the sun or a bright moon lights whatever stands at `at`: out of doors, where no lamp need reach. */
    private isInDaylight([x, , z]: Vec3): boolean {
        const { enclosure, atmosphere } = zones[this.zoneAt([x, z])];
        return enclosure === 'outdoor' && atmosphere.sun.intensity >= statueConfig.parting.daylight;
    }

    /** The opening the way on to the exit leaves a built chunk by, where the layout knows one. */
    private wayOnFrom(coordinates: ChunkCoordinates): WayOn | undefined {
        if (!this.streamer.chunk(coordinates)) return undefined;

        const { onward, edges, elevation, swell } = this.layout.commitInfo(coordinates);
        if (!onward) return undefined;

        const { shape, level } = edges[onward];
        const opening = middleOfOpening({ x: 0, z: 0 }, onward, shape);
        return { side: onward, shape, height: elevation + level + (opening ? swellAt(swell, opening) : 0) };
    }

    /**
     * How much light the dark that follows leaves a lamp at `position`, and a wreck that draws on the lamps round it, from
     * 0 to 1.
     */
    private suppliedAt([x, , z]: Vec3): number {
        const { front } = this.uneaseEffects;
        const left = front ? lampBefore(front, [x, z]) : 1;
        const { at, since, seconds } = this.draws;
        const passed = this.seconds - since;
        if (passed >= seconds) return left;

        const reach = 1 - smoothstep(9, 17, Math.hypot(x - at[0], z - at[1]));
        const stutter = 0.62 + 0.38 * Math.sin(passed * 31 + Math.sin(passed * 13) * 3);
        return left * (1 - reach * stutter * (1 - smoothstep(seconds * 0.7, seconds, passed)));
    }

    /** How much light a lamp at `position` gives in an uneasy moment: those near the player fail first. */
    private powerAt([x, y, z]: Vec3): number {
        const { power } = this.uneaseEffects;
        if (power >= 1) return this.suppliedAt([x, y, z]);

        const { position } = this.camera;
        const distance = Math.hypot(x - position.x, y - position.y, z - position.z);
        const reach = clamp((22 - distance) / 12, 0, 1);
        return 1 - (1 - power) * reach;
    }

    /**
     * Swings shut an open door behind the player and out of sight, as if someone had closed it. `lock`ing,
     * it stays shut, if it stands between two chunks that still meet another way and is no dead end's door.
     * It is the nearest such door, or, for a moment come from `far` off, the next.
     */
    private shutDoorBehind(lock: boolean, { far }: Variation): ShutDoor | undefined {
        const { position, yaw } = this.player;
        const at: Vec2 = [position.x, position.z];
        const open = this.streamer
            .around(at)
            .flatMap((chunk) => chunk.doors)
            .filter((door) => door.key !== bedroomDoorKey && this.doors.isOpening(door));
        const behind = doorsBehind(at, [-Math.sin(yaw), -Math.cos(yaw)], open);
        if (!behind.length) return undefined;

        const { door, distance } = behind[far > 0.5 && behind.length > 1 ? 1 : 0];
        this.doors.toggle(door);
        const betweenChunks = /^[hv]:/.test(door.key);
        const locked = this.layout.save.locked ?? [];
        if (lock && betweenChunks && !this.layout.isDeadEndDoor(door.key) && this.layout.meetsWithout(door.key, locked))
            this.doors.lock(door.key);
        return { distance, seconds: shuttingSeconds(door) };
    }

    /**
     * Stands a figure at the edge of sight, a little off to one side, at the far end of the floor the
     * player can see there; false when no floor reaches far enough. It tries the `side` asked for first.
     */
    private placeGlimpse({ side, far }: Variation): boolean {
        const { x, y, z } = this.player.position;
        // From 7 to 14 metres off: anywhere between for the usual moment, and closer to `far` for a changed one.
        const spread = Math.min(far, 1 - far);
        for (let attempt = 0; attempt < 6; attempt++) {
            const heading = this.player.yaw - side * (attempt % 2 ? -1 : 1) * (0.5 + Math.random() * 0.3);
            const direction = headingOf(heading);
            const furthest = walkOut(this.physics, [x, y, z], direction, 18).at(-1);
            const reach = furthest ? Math.hypot(furthest[0] - x, furthest[2] - z) : 0;
            if (!furthest || reach < 7) continue;
            const distance = Math.min(reach - 0.6, 7 * (1 + far + spread * (2 * Math.random() - 1)));
            const at: Vec2 = [x + direction[0] * distance, z + direction[1] * distance];
            const feet: Vec3 = [at[0], this.physics.drawnFloorAt(at, y), at[1]];
            const shape = this.atmosphere.snow > 0.5 && Math.random() < 0.7 ? 'wolf' : 'person';
            this.glimpse.show(feet, [x, y, z], shape);
            return true;
        }
        return false;
    }

    /** Lets the water and the sound follow the player through pools. */
    private wade(deltaSeconds: number): void {
        const depth = this.player.waterDepth;
        this.deepestWade = Math.max(this.deepestWade, depth);
        const position: Vec2 = [this.player.position.x, this.player.position.z];
        const body = this.ripples.update(
            { position, velocity: this.player.planarVelocity, depth },
            this.seconds,
            deltaSeconds,
        );
        this.waterSurface.update(
            position,
            deltaSeconds,
            this.seconds,
            this.ripples.due(this.seconds, waterSurfaceConfig.impulses),
            body,
            () => this.streamer.chunks,
            this.streamer.version,
        );
        const pixelHeight = Math.max(1, this.renderer.domElement.height);
        this.spray.update((2 * Math.tan((this.camera.fov * Math.PI) / 360)) / pixelHeight);
        this.audio.wade({
            depth,
            speed: this.player.speed,
            stride: this.player.stride,
            underwater: this.player.isUnderwater,
        });
    }

    /** What the player steps on: the material of the ground there, or the zone's usual floor. */
    private surfaceUnderfoot(position: Vec2, feet: number): FootstepSurface {
        const chunk = this.streamer.chunkAt(position);
        const { chunkSize } = worldConfig;
        const local: Vec2 | undefined = chunk && [
            position[0] - chunk.coordinates.x * chunkSize,
            position[1] - chunk.coordinates.z * chunkSize,
        ];
        return (
            (local && chunk?.footing.surfaceAt(local, feet - chunk.elevation)) ?? zones[this.zoneAt(position)].footsteps
        );
    }

    private zoneAt(position: Vec2): ZoneId {
        const chunk = this.streamer.chunkAt(position);
        return chunk ? this.layout.chunk(chunk.coordinates).zone : this.zone;
    }

    private save(): void {
        this.lastSaveSeconds = this.seconds;
        if (this.options.debugView || this.previewing || this.selfWalk) return;

        // Until it is walked, a world left on the title card is still new, and wakes in bed when opened again.
        if (this.layout.save.playSeconds) {
            const { x, y, z } = this.player.position;
            this.layout.save.player = { position: [x, y, z], yaw: this.player.yaw };
        }
        storeSave(this.layout.seed, this.layout.save);
        this.layout.dirty = false;
    }

    /** Saves the world as the player steps out of it, with the view they had, for its print among the dreams kept. */
    private leaveOff(): void {
        this.layout.save.left = { at: Date.now(), picture: this.photograph() };
        this.save();
        this.host.leftOff();
    }

    /** The view as it stands, drawn again, since the canvas keeps nothing once a frame is shown. */
    private photograph(): string | undefined {
        try {
            this.draw();
            return photographOf(this.renderer.domElement);
        } catch (error) {
            console.warn('The view could not be photographed', error);
            return undefined;
        }
    }
}

/** Whether the music is on, as the player last left it with N. */
export const storedMusicOn = (): boolean => localStorage.getItem(musicStorageKey) !== 'off';
