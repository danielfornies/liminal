import type { LandsEnd, SeaProfile, Spur } from '../design/coastLand';
import type { LampRow } from '../design/lampsOut';
import type { LandForm } from '../design/landForm';
import type { ShoreStyle } from '../design/shores';
import type { MaterialKey } from '../materials/materialCatalog';
import type { WindowLight } from '../shared/windowDesign';
import type { Door } from './doors';
import type { DreamEcho, Sight } from './dreamer';
import type { Axis, QuarterTurns, Rect, Vec2, Vec3 } from './geometry';
import type { Spot } from './lights';
import type { Jolt } from './machinery';
import type { SoundEmitter } from './samples';
import type { GlassPlace } from './statue';
import type {
    ChunkCoordinates,
    ChunkRecord,
    Collider,
    EdgeShape,
    FloorRegion,
    LightFixture,
    PlacedSpawn,
    Rail,
    Seat,
    Side,
    Swell,
    ZoneId,
} from './world';
import type { ZoneDefinition } from './zones';

/** Where a way over the clouds crosses the border between two rooms, in metres from its lower end, and the way it runs there. */
export type SkyCrossing = { along: number; heading: Vec2 };

/**
 * The one straight slide out of the sky (`design/skySlides.ts`), in world metres: the middle of its `top` edge and of the
 * edge at its `foot`, the point of the way over the clouds its landing is reached `from`, and the look it keeps from end to
 * end: that of the zone over the clouds it leads out of.
 */
export type SkySlide = { from: Vec2; top: Vec3; foot: Vec3; zone: 'skyway' | 'fallenSky' };

/**
 * One side of a chunk as its builder sees it: what the edge is and what lies beyond. Heights are in the
 * chunk's own frame, metres above its floor plane: `rise` is how far the neighbour's floor plane stands
 * above this one (negative below), and `level` is where you walk through the opening, if there is one.
 * Between two built floors the opening is at the higher of them; the lower chunk climbs to it.
 */
export type ChunkEdge = {
    key: string;
    shape: EdgeShape;
    neighbor: ChunkRecord;
    rise: number;
    level: number;
    /** Whether the edge lies open to the eye and is still no way through: a garden wall one of the two rooms builds closes it. */
    isFenced?: true;
    /** Whether the bank of mud heaped along it is too steep to climb, for nothing else keeps its two rooms apart. */
    isSheer?: true;
    /** Where the way over the clouds crosses it, in the worlds that lay those in lanes. */
    crossing?: SkyCrossing;
    /** Which of the two chunks the edge separates a door in it opens into, in the edge's order, where that is settled. */
    opensInto?: 0 | 1;
};

/**
 * Where open ground must meet a built floor: a stretch of chunk border, in world metres, along which the
 * ground settles to `height`, the world height of the floor beyond.
 */
export type GroundAnchor = { from: Vec2; to: Vec2; height: number };

/** What shapes open ground in world space, so that neighbouring chunks of it agree wherever they meet. */
export type GroundInfo = {
    /** Rolling dunes on top of the land's relief, as their amplitude at each corner of the chunk. */
    dunes: CornerAmplitudes;
    /** How far the ground lies as the downs do (`design/downland.ts`) at each corner of the chunk, from 0 to 1. */
    wold: CornerAmplitudes;
    /** How far the great dunes of the desert (`design/desertland.ts`) stand on the ground at each corner of the chunk, from 0 to 1. */
    erg: CornerAmplitudes;
    /** How far the ground is swamp (`design/mire.ts`) at each corner of the chunk, from 0 to 1. */
    mire: CornerAmplitudes;
    /** Floors nearby that the ground settles to, around their openings. */
    anchors: GroundAnchor[];
    /** The edges that end at the chunk's corners from outside it, for what is raised along them to run on past. */
    corners: readonly CornerEdge[];
    /** The banks heaped along the chunk's edges and past its corners (`design/groundBanks.ts`). */
    banks: readonly BankCrest[];
    /** How the ground goes down into the sea, near one. */
    coast?: CoastGround;
};

/**
 * The coast round a chunk (`design/coastLand.ts`): how far `offshore` the points of the coast's lattice lie, in
 * metres, from a chunk before it to a chunk past it, row by row from the north-west; how `wild` the land is at the
 * corners of those chunks, from 0 beside buildings to 1 beside open land, and which of the `shores` each corner is on,
 * that of the chunk south-east of it; the `level` of the sea, which sea it is by its bed (`profile`), how the land
 * meets it there, the way `outward` to the open of it,
 * where a `spur` of rock cuts the shore off, and whether great shapes are laid on its bed (`formed`, `design/seaForms.ts`).
 */
export type CoastGround = {
    profile: SeaProfile;
    end: LandsEnd;
    outward: Vec2;
    formed?: true;
    spur?: Spur;
    level: number;
    offshore: readonly number[];
    wild: readonly number[];
    shores: readonly ShoreStyle[];
};

/** What a bank that is part of the ground is heaped of (`design/groundBanks.ts`). */
export type BankKind = 'slag' | 'mire' | 'sheerMire';

/** The crest of such a bank, from one end to the other in world metres. */
export type BankCrest = { kind: BankKind; from: Vec2; to: Vec2 };

/** An edge of a chunk, or one beyond it that ends at a corner: its length in world metres and the chunks either side. */
export type CornerEdge = {
    key: string;
    from: Vec2;
    to: Vec2;
    shape: EdgeShape;
    between: readonly [ChunkRecord, ChunkRecord];
    /** As {@link ChunkEdge.isSheer}. */
    isSheer?: true;
};

/** Nine grounds round a chunk, its own in the middle: see {@link ChunkInfo.soils}. */
export type Soils = readonly (MaterialKey | undefined)[];

/** Height of rolling ground at the chunk's corners, in metres: `[x0z0, x1z0, x0z1, x1z1]`. */
export type CornerAmplitudes = [number, number, number, number];

/**
 * A room of a hallway of the player's home: whether the hallway `leads` out of the home or back to the exit,
 * how many rooms (`step`) it lies from its end at home, and where along each side it is walked into and out of.
 */
export type HallwayPart = { leads: 'out' | 'home'; step: number; mouths: { side: Side; along: number }[] };

/** Everything a builder needs to know about the chunk it builds. */
export type ChunkInfo = {
    coordinates: ChunkCoordinates;
    record: ChunkRecord;
    zone: ZoneDefinition;
    edges: Record<Side, ChunkEdge>;
    /** The axis the street runs along that a room of the estate on the hill holds a stretch of (`design/hillEstate.ts`). */
    streetAxis?: Axis;
    /** The sides its streets go on by, in worlds whose streets all join up (`design/streetNetwork.ts`); in any other, a crossing's do by every one. */
    streetArms?: readonly Side[];
    /** Whether nobody is let into the gardens of the estate on the hill, in the worlds that shut them (`design/hillEstate.ts`). */
    shutsGardens?: true;
    /** Whether the streets of its world's estates all join up, and lead on into whatever lies past them (`design/streetNetwork.ts`). */
    joinsStreets?: true;
    /** The sides beyond which a building stands among the villas (`design/villaBuildings.ts`), and those its front runs on by, past this chunk. */
    villaBuildings?: Partial<Record<Side, { runsOn: readonly Side[] }>>;
    /** World height of the chunk's floor plane: everything it builds stands this far up. */
    elevation: number;
    /** Open ground, for zones whose floor is the land itself; built floors have none. */
    ground?: GroundInfo;
    /**
     * For chunks in the open air, the ground of the chunk and its eight neighbours, row by row from the north-west: each
     * one's floor where it runs over the chunk's own, in the open too (`design/soils.ts`), or none.
     */
    soils?: Soils;
    /** The world height of the sea, for the sea's own chunks. */
    seaLevel?: number;
    /** The kind of place the lock on the bed here lets out into, where it stands in a world that has one for it. */
    letsInto?: ZoneId;
    /** Whether the great wave has gone through what stood out in its water, off the beach it came in over (`design/shoreGives.ts`). */
    isTornDown?: true;
    /** The row of lamps from a cove to the lock out of it (`design/lampsOut.ts`), where it goes through or beside the chunk. */
    lampsOut?: LampRow;
    /** Whether it is of the beach the great wave has come in over, and holds what that left (`construction/props/shoreWreck.ts`). */
    isStruck?: true;
    /** True where the sea can wet or cover what stands here, or be looked out of at it: its own chunks and all those round them. */
    bySea?: true;
    worldSeed: number;
    /** What the land of the world is laid down to its one sea by, for whoever draws it; undefined where it lies by itself. */
    landForm?: LandForm;
    /**
     * The side the way on to the exit leaves by, for whatever points somewhere. None in a dead end, in a
     * preview, in the exit's own room, or where no way on was found: there, nothing points.
     */
    onward?: Side;
    /** Its recipe's place among those of its zone, by which it takes stairs of its own (`design/stairLooks.ts`). */
    stairSeat: number;
    /** Built the same in every world: the room's random stream leaves out the world's seed. */
    sameInEveryWorld?: boolean;
    /**
     * What the dream left in the house and the bedroom woken to: only theirs, and only once the dream has left
     * something.
     */
    echo?: DreamEcho;
    /** The house someone has come back to in the night: its lamps out, and its front door locked behind them. */
    returned?: true;
    /** The slides out of the sky that cross the chunk; undefined in the worlds whose slides wind round a tower. */
    skySlides?: readonly SkySlide[];
    /** How far under the ground the floor lies, at the foot of the sky before a deep place: at the bottom of a crater. */
    crater?: number;
    /**
     * The long gentle slopes the ways over the clouds climb and fall by here (`design/skySwells.ts`), or a tunnel that goes down
     * under water (`design/dips.ts`), in the chunk's own coordinates.
     */
    swell?: Swell;
    /** How far over the floor plane the water stands in a tunnel that dips under it, in metres: below 0. */
    waterline?: number;
    /** What lies over the room in place of a roof, over a deep place: bare rock, or meadow where the sky is over it. */
    landOver?: 'rock' | 'meadow';
    /** Which part of which hallway it is, for a room of one (see `design/hallways.ts`). */
    hallway?: HallwayPart;
    /**
     * How far nature has turned here, from 0 to 1, in place of what the wing's strangeness and mood say (see
     * `design/overgrowth.ts`): a preview's.
     */
    overgrowth?: number;
};

/**
 * The water standing on a chunk's open ground, at the corners of a square grid over it, `cells` each way and row by row
 * from its corner: the world height of its `surface`, and how `deep` it is, negative on ground above it.
 */
export type StandingWater = { cells: number; surface: Float32Array; deep: Float32Array };

/** Water going out of a room by an opening, whose middle lies at `to`, at `pace` metres a second: below 0, it comes in by it. */
export type Current = { to: Vec2; pace: number };

/**
 * The sea drawn to a door it is let out by, or from one it comes in by: how many metres from that door it is `felt` by now, and the
 * least and the greatest corner of the rooms the door belongs to, which it never leaves.
 */
export type SeaDraw = Current & { felt: number; within: readonly [Vec2, Vec2] };

/**
 * An opening the sea standing in a room falls out by, into one where it stands lower or not at all: the two ends of it on the
 * floor plane, the way out of the room, and three heights: the sea's in the room, what it falls to beyond, and the floor there.
 * It falls `ontoSea`, which sinks as it does itself, or onto a dry floor.
 */
export type SeaSill = {
    ends: readonly [Vec2, Vec2];
    way: Vec2;
    level: number;
    beyond: number;
    floor: number;
    ontoSea: boolean;
};

/** Hot stones that water is thrown on: what they fill, how high they lie, and how hard they steam, from 0 to 1. */
export type HotStones = { rect: Rect; top: number; steam: number };

/** What a built chunk tells the simulation, in world coordinates. */
export type ChunkContents = {
    /** What the eye sees past on each side of the chunk. */
    walls: ChunkWalls;
    colliders: Collider[];
    floorRegions: FloorRegion[];
    fixtures: LightFixture[];
    /** Light thrown onto surfaces in shapes: patches under beams, pools under lamps, lit pools. */
    spots: Spot[];
    /** World height of the chunk's floor plane; its pools' surfaces stand at the water level above it. */
    elevation: number;
    /** World height of the open ground at a world point inside the chunk; the elevation on a flat floor. */
    ground: (position: Vec2) => number;
    /** World height of the water lying on the open ground at a world point, a brook's or a swamp's, where any may. */
    landWater?: (position: Vec2) => number | undefined;
    /** Set where the water standing in the room is the sea's, which can be let out again (`design/draining.ts`). */
    holdsSea?: true;
    /** World height the room's mirror lies at, where that is the dark water standing in it (`construction/flooding.ts`). */
    mirrorLevel?: number;
    /** How the sea that has come into the room drains out of it, for it to pull at whoever wades there (`design/seaCurrents.ts`). */
    current?: Current;
    /** Where that sea falls out of the room into lower ones (`rendering/sea/SeaSpills.ts`). */
    seaSills?: readonly SeaSill[];
    /** The standing water of a swamp or of a room the sea has come into, for it to be stirred by whoever wades it; none elsewhere. */
    standingWater?: StandingWater;
    /** The world height of the sea that lies over the chunk's ground, where it is lower. */
    seaLevel?: number;
    /** Where the player starts, at world height `height`. */
    spawn?: PlacedSpawn;
    /**
     * The way out of the dream, if this chunk holds it: reaching within `radius` of `position` takes the player home,
     * out of the dark behind their own front door or out of the `light` of a doorway standing by itself.
     */
    exit?: ExitPortal & { from: 'dark' | 'light' };
    /** A doorway of the deep that comes out on the bed off another shore, if this chunk holds one (see `WorldLayout.otherShore`). */
    toShore?: ExitPortal;
    /** The lock this chunk holds, at the bottom of the sea or at the end of the walk it lets out onto. */
    lock?: LockPlace;
    /** The emergency stair of the metro this chunk holds, at its foot or at its head. */
    stair?: StairPlace;
    /** The looking-glass someone may be seen in who is not in the room, if this chunk holds it. */
    inGlass?: GlassPlace;
    /** The tunnel a wolf lies in wait in, if this chunk holds it. */
    lair?: Lair;
    /** The hinged doors this chunk hangs: their leaves swing into it, and stop whoever they meet. */
    doors: Door[];
    /** Chairs, benches and loungers nobody sits on, where the player may. */
    seats: Seat[];
    /** Level guards along edges, such as a balcony's railing, that the player may lean on. */
    rails: Rail[];
    /** What is worth looking at in the chunk: paintings, statues, strange things. */
    sights: Sight[];
    /** What may sound in the chunk: sets left playing, statues standing together (`design/samples.ts`). */
    emitters: SoundEmitter[];
    /** What lands with a jolt in the chunk, for the ground to shake with. */
    jolts: Jolt[];
    /** What crows wheel over, high up: something dead, or something that kills (`rendering/weather/CrowFlight.ts`). */
    crowSigns: Vec3[];
    /** What is hot and wet enough to steam in the chunk, where anything is: stones on a stove, a marble slab. */
    steaming?: HotStones[];
    /** Small shelters to walk into in open country, where the weather stays outside. */
    refuges: Refuge[];
    /** The stone beasts that may wake and leave their places. */
    beasts: StandingBeast[];
    /**
     * For a place sunk between walls, such as a slot canyon, the height above its floor where the sky opens:
     * the sky's fill reaches the floor only faintly and grows towards it.
     */
    skyRim?: number;
};

/**
 * One side of a chunk to the eye: the world height its wall reaches, and the stretch of the edge that is seen through,
 * in metres from its lower coordinate. A solid wall has none, and where no wall is sure to stand all of it is.
 */
export type ChunkWall = { top: number; gap?: Vec2 };

/**
 * The four sides of a chunk to the eye, and indoors its `roof`: the world height it stands at, and whether it is `pierced`,
 * by a skylight or a dome that rises over it and is looked out of.
 */
export type ChunkWalls = Record<Side, ChunkWall> & { roof?: { height: number; pierced: boolean } };

/**
 * A cabin or a hut in the open: the ground its walls stand round, between its floor and its roof. Inside, the wind
 * drops, the haze stays out of doors and nothing uneasy begins. It is only half a shelter while its `door`, by its
 * key, stands open.
 */
export type Refuge = { rect: Rect; heights: Vec2; door?: string };

/** What may wake and come after the player: a wolf of stone in the wild, a goat in hell, a wrecked machine among the works. */
export type Beast = 'wolf' | 'goat' | 'wreck';

/** What a beast that may wake is cut from or plated with, which says which beast it is (`beastOf`). */
export type BeastStone = WolfStone | 'hellStatue' | WreckPlate;

/** What the wolves are cut from. */
export type WolfStone = 'honedSlate' | 'basalt' | 'mossStone';

/**
 * Which wolf it is: one that only looks, heavy and maned with its head under its shoulders, or all legs and ribs. Where
 * each is met is in `design/wolfBreeds.ts`, and how each is cut in `construction/props/wolfBuilds.ts`.
 */
export type WolfBreed = 'watchful' | 'old' | 'starved';

/** One beast that may wake, as it is carved: from what, and of a wolf, of which breed. */
export type BeastCut = { stone: WolfStone; breed: WolfBreed } | { stone: Exclude<BeastStone, WolfStone> };

/** The plates of the machines that mend themselves. */
export type WreckPlate = 'robotEnamel' | 'machineGreen' | 'rustDeep';

/**
 * A stone beast that may wake once the player has passed it (`design/huntingBeasts.ts`): where it stands, how far it is
 * turned from +z, how it is cut, and which of the chunk's colliders is its own.
 */
export type StandingBeast = { feet: Vec3; turn: number; cut: BeastCut; collider: number };

/**
 * A chamber between the sea and the dry (`construction/props/lockProps.ts`), alike at both its `end`s so that nobody can
 * tell one from the other from inside: the middle of its floor, the quarter turns its way out to sea is turned from +z,
 * and its two doors by their keys, the one to the sea and the one to the dry.
 */
type SeaLockPlace = { end: 'sea' | 'land'; doors: Record<'sea' | 'land', string> };

/** A lift of the metro (`construction/props/liftProps.ts`), at either of its ends, with the one door it has, along +z. */
type LiftPlace = { end: 'lift'; doors: { lift: string } };

/**
 * The emergency stair out of the metro (`construction/props/escapeStairProps.ts`), whole and alike at both its `end`s: the middle
 * of the floor at its foot, the quarter turns its doors are turned from +z, and the door at its foot and at its head by their
 * keys, of which only the one of the end it is at ever opens.
 */
export type StairPlace = {
    end: 'foot' | 'head';
    middle: Vec3;
    turns: QuarterTurns;
    doors: Record<'foot' | 'head', string>;
};

/** A chamber that takes whoever is in it somewhere else: the middle of its floor, and the quarter turns it is turned. */
export type LockPlace = { middle: Vec3; turns: QuarterTurns } & (SeaLockPlace | LiftPlace);

/**
 * The low tunnel a wolf waits in (`design/lurkingWolf.ts`): where it lies, and the `mouth` it looks out of, `outward` from
 * it, `half` metres either side of its middle and `roof` high. Before the mouth, where it is found dead, and where the
 * player comes round beside it. Its `dark` lies round a `middle`, `across` metres to either side and `along` the way
 * `outward`, under the height `top` at the mouth, and higher by `rise` for every metre further in.
 */
export type Lair = {
    lies: Vec3;
    mouth: Vec3;
    outward: Vec2;
    half: number;
    roof: number;
    dead: { feet: Vec3; turn: number };
    wakes: Vec3;
    dark: { middle: Vec2; outward: Vec2; across: number; along: number; top: number; rise: number };
};

/** A doorway out of where it stands. `through` is square to the doorway, one of the two ways one can walk into it. */
export type ExitPortal = { position: Vec2; radius: number; through: Vec2 };

/**
 * A beam of light slanting down through the air: the chunk-local `rect` at height `top`, sliding by
 * `shear` metres for every metre it falls, down to `bottom`. A `shadowed` beam shows only where the sun's
 * own shadows let it through, so the rock or the roof it falls past cuts its shape. None shows outside `within`,
 * the chunk-local rect the walls round its room leave it.
 */
export type SunBeam = {
    kind: 'sun';
    rect: Rect;
    top: number;
    bottom: number;
    shear: Vec2;
    within: Rect;
    material: MaterialKey;
    shadowed: boolean;
};

/**
 * The shafts a great window throws through dusty air, one from each lancet, in its colours: from just in front of
 * the wall to `reach` metres out of it, down to the floor at `bottom`.
 */
export type WindowBeam = { kind: 'window'; window: WindowLight; bottom: number; reach: Vec2; material: MaterialKey };

export type Beam = SunBeam | WindowBeam;
