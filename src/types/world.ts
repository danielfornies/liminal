import type { ArchetypeId } from '../design/archetypes';
import type { Motif, Tone } from './dreamer';
import type { QuarterTurns, Rect, Vec2, Vec3 } from './geometry';
import type { HighWater } from './highWater';
import type { Hang, LightBehavior } from './lights';
import type { Mood, MoodTint } from './moods';

export const sides = ['n', 'e', 's', 'w'] as const;
/** A chunk side: `n` faces -z, `s` faces +z, `w` faces -x, `e` faces +x. */
export type Side = (typeof sides)[number];

export const oppositeSide = { n: 's', s: 'n', e: 'w', w: 'e' } as const satisfies Record<Side, Side>;

/** Where each side comes in {@link sides}, as the corners and landings of a square are counted round it. */
export const sideIndex = { n: 0, e: 1, s: 2, w: 3 } as const satisfies Record<Side, number>;

/** A step on the floor plane out through each side of a chunk. */
export const outwardOf: Record<Side, Vec2> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/** A step on the floor plane away from the wall at each side, into the chunk. */
export const inwardOf: Record<Side, Vec2> = { n: [0, 1], e: [-1, 0], s: [0, -1], w: [1, 0] };

/** Quarter turns that face a prop away from the wall at each side. */
export const turnsFromWall = { n: 0, w: 1, s: 2, e: 3 } as const satisfies Record<Side, QuarterTurns>;

export const zoneIds = [
    'spa',
    'service',
    'nightPools',
    'sauna',
    'office',
    'hotel',
    'palace',
    'brutalist',
    'parking',
    'arcade',
    'street',
    'alley',
    'oldTown',
    'megablock',
    'sewer',
    'metro',
    'amberHalls',
    'field',
    'downs',
    'cornfield',
    'backyards',
    'cliffTerraces',
    'courtyard',
    'desert',
    'poolrooms',
    'forest',
    'canyon',
    'cave',
    'megastructure',
    'mainframe',
    'viaduct',
    'airport',
    'furnitureStore',
    'fair',
    'ghostPark',
    'nightFair',
    'fairHall',
    'winterGarden',
    'japaneseGarden',
    'bedroom',
    'realBedroom',
    'house',
    'cathedral',
    'celestial',
    'meadow',
    'skyway',
    'fallenSky',
    'catacombs',
    'cemetery',
    'hell',
    'club',
    'school',
    'gallery',
    'winter',
    'works',
    'gasworks',
    'sea',
    'swamp',
    'flats',
    'houses',
    'mall',
] as const;
export type ZoneId = (typeof zoneIds)[number];

export const edgeKinds = ['wall', 'door', 'wide', 'open'] as const;
export type EdgeKind = (typeof edgeKinds)[number];

/** What separates two neighbouring chunks. A span runs in metres along the edge, from its lower coordinate. */
export type EdgeShape = { kind: 'wall' } | { kind: 'open' } | { kind: 'door' | 'wide'; start: number; end: number };

/** Integer chunk coordinates; chunk `(x, z)` covers `[x, x + 1) × [z, z + 1)` chunk sizes. */
export type ChunkCoordinates = { x: number; z: number };

/** How a room's statues are found: every back to the way in, or every face (`design/turnedAway.ts`). */
export const turnings = ['away', 'towards'] as const;
export type Turning = (typeof turnings)[number];

/**
 * A place felt in a room though it lies further off than next door: `from` where, in which finish, how many rooms lie
 * between (`steps`), and by which side of the room the way to it leads.
 */
export type Seep = { side: Side; from: ZoneId; finish?: number; steps: number };

/**
 * Every decision that defines a chunk. Frozen into the save the first time the chunk is built.
 * `elevation` is the world height of its floor plane, in metres; chunks saved before levels existed
 * have none, and stand at 0.
 */
/**
 * What a chunk is: its zone, its room and that room's variant, and the height of its floor. `deadEnd`
 * marks the last room of a dead end, built stranger than any other. `finish` picks which of its zone's
 * finishes it is done out in (0, or left out, for the zone's own materials; see `design/finishes.ts`).
 * `mood` is what it feels like to walk through (see `design/moods.ts`); a chunk placed by hand, or saved
 * before there were moods, has none, and its lamps and oddities are as its zone's. `stranger` is how many
 * times its own odds of an oddity the dreamer's walk gave it, and `held` the tone whose oddities came up more
 * for what held their eye (see `strangeningOf` in `design/dreamer.ts`). `tint` is how far the dream coloured
 * it towards a mood of its own (`tintOf`). `returns` is a thing the dreamer stared at, come back into it
 * (`design/returning.ts`). `fear` is the edge key of a knocking door walked past whose fear returned into
 * it (`design/fear.ts`). A room the dream did not turn has none of them.
 *
 * `turned` is how its statues stand to `wayIn`, the side it is walked in by.
 *
 * `onward` is the side the way on to the exit leaves by, as the room was first built, where one was found.
 * `mingles` marks a room its neighbours leak into through its doorways (`design/minglings.ts`); a room built
 * before they did, or pinned by a plan, has none and stays as it was. `highWater` is the line the sea has left on its walls
 * (`design/highWater.ts`), `flood` how deep dark water stands in it, in metres (`design/floods.ts`), and `drowned` how high the sea has come to stand
 * over its floor, in metres (`design/drowned.ts`); in one `steeped` nature has turned as well, for someone the great wave took. `hold` is how
 * firmly its mood has hold of it, from 0 to 1 (`design/moodHold.ts`); a room built before moods took hold has none, and
 * stays as it was. `ripens` marks a room nature turns by stages, each adding to the last (`design/overgrowth.ts`); one
 * built before it did, or laid by hand, has none and keeps what grew there. `shaped` marks a hall cut to the shape of its
 * place (`design/roomShapes.ts`); one built before halls were, or laid by hand, has none and stays square. `seeps` are the
 * places further off than next door that are felt in it, and marks a room each neighbour comes into in a manner of its own
 * (`design/thresholds.ts`); one built before they did has none, and they come into it all alike.
 */
export type ChunkRecord = {
    zone: ZoneId;
    archetype: ArchetypeId;
    variant: number;
    elevation?: number;
    deadEnd?: true;
    finish?: number;
    mood?: Mood;
    stranger?: number;
    held?: Tone;
    tint?: MoodTint;
    returns?: Motif;
    fear?: string;
    onward?: Side;
    turned?: Turning;
    wayIn?: Side;
    mingles?: true;
    highWater?: HighWater;
    flood?: number;
    drowned?: number;
    steeped?: true;
    hold?: number;
    ripens?: true;
    shaped?: true;
    seeps?: readonly Seep[];
};

/** A chunk as a hand-made world pins it: always its zone, and as much else of its record as the plan says. */
export type PlannedChunk = Pick<ChunkRecord, 'zone'> & Partial<Omit<ChunkRecord, 'zone'>>;

/**
 * A stretch of a hand-made world's walk, named, with a `note` of what it is meant to be. Its `chunks`, by
 * `"x,z"`, are its rooms. Its `edges`, by edge key, pin what stands between two rooms of the world, as a kind
 * whose opening the rules place, or as a whole shape.
 */
export type Act = {
    name: string;
    note: string;
    chunks: Record<string, PlannedChunk>;
    edges: Record<string, EdgeKind | EdgeShape>;
};

/**
 * A world made by hand: its `acts`, by id, in the order they are walked. Their rooms are all the world there
 * is, together with the bedroom, and every edge from them to anything beyond is walled. The rules fill in
 * whatever the plan leaves out, from `seed`.
 */
export type WorldPlan = {
    name: string;
    seed: number;
    exit: ChunkCoordinates;
    acts: Record<string, Act>;
};

export const footstepSurfaces = [
    'tile',
    'carpet',
    'water',
    'wood',
    'concrete',
    'metal',
    'sand',
    'gravel',
    'grass',
    'snow',
    'ice',
    'mud',
] as const;
export type FootstepSurface = (typeof footstepSurfaces)[number];

/**
 * How far up a collider reaches, in metres: it stops only a body that overlaps the span, so a bridge's
 * railing does not block the floor beneath it. Unbounded where left out.
 */
export type ColliderSpan = { bottom?: number; top?: number };

/** How many seconds something holds once the great wave has set out (`design/shoreGives.ts`); what says nothing of it is never torn down. */
export type Holding = { holds?: number };

/**
 * Something the player cannot walk through: a box, a post, a thick line (a wall or railing) or an outline.
 * A `wall` is part of a room's walls, standing floor to ceiling: lamps do not shine through it. One that
 * `showsBeyond`, a glass partition or one no taller than a person, stops them all the same but hides nobody.
 */
export type Collider = (
    | ({ shape: 'box' } & Rect)
    | { shape: 'circle'; center: Vec2; radius: number }
    | { shape: 'segment'; from: Vec2; to: Vec2; radius: number }
    | { shape: 'polygon'; points: Vec2[] }
) &
    ColliderSpan &
    Holding &
    ({ wall?: undefined } | { wall: true; showsBeyond?: true });

/**
 * A patch of floor at a height other than 0, such as a pool basin, one of its steps or a bridge. The rect
 * bounds it; `polygon`, when given, is its exact outline. `plane` tilts it into a ramp: its height at
 * `(x, z)` is `plane[0] + plane[1] * x + plane[2] * z`, and `height` is then only its lowest point. A
 * `slide` is a ramp too slick to stand on: whoever steps onto it slides down it, and cannot walk back up.
 */
export type FloorRegion = Rect &
    Holding & {
        height: number;
        water: boolean;
        polygon?: Vec2[];
        plane?: Vec3;
        slide?: true;
        /** The height of the water over it, where that lies too far below its rim for anyone to climb out. */
        surface?: number;
        /** What lifts it from place to place, besides. */
        swell?: Swell;
    };

/**
 * A long gentle slope laid over everything a room holds: how far each corner of a square grid is lifted, in metres, `cells`
 * squares of `cell` metres each way from its `corner`, row by row. Neighbouring rooms agree wherever they meet.
 */
export type Swell = { corner: Vec2; cell: number; cells: number; heights: readonly number[] };

/**
 * A room of a tunnel that goes down under dark water and up again (`design/dips.ts`): the `sides` its way comes in and goes out
 * by, how far under its floor plane it lies at each, how steeply it runs there, in metres for a whole room, and how far over the
 * plane the water stands, all of them negative going down.
 */
export type Dip = { sides: [Side, Side]; heights: Vec2; slopes: Vec2; waterline: number };

/**
 * A point light source. `candela` is its three.js intensity; its reach grows with it. A `fill` light only
 * spreads soft light through the light field, as daylight pouring through an opening does; no point light
 * follows it. A light that `hang`s swings with its lamp in the wind.
 */
export type LightFixture = {
    position: Vec3;
    color: number;
    candela: number;
    behavior: LightBehavior;
    fill?: boolean;
    hang?: Hang;
};

/** Where the sleeper lies: their eye on the pillow, and the yaw their feet point along. */
export type Bed = { pillow: Vec3; facing: number };

/** Standing at `position`, facing `yaw`. */
export type Stance = { position: Vec2; yaw: number };

/**
 * Where a game starts: standing at `position`, facing `yaw`; first waking in `bed`, when there is one.
 */
export type Spawn = Stance & { bed?: Bed };

/** The same in the world, on a floor `height` metres high. */
export type PlacedSpawn = Spawn & { height: number };

/**
 * How a seat holds whoever takes it: sitting up, as on a chair or a bench, lying back, as on a lounger
 * with the eyes low and looking along the body, or lying down in a bed, the head on its pillow.
 */
export type SeatPosture = 'upright' | 'reclined' | 'lying';

/**
 * Somewhere to sit. `hips` is the middle of where one sits, on the seat; a bench or a sofa lets one sit
 * anywhere up to `span` metres either side of it, across the way it faces. `yaw` is the way the sitter
 * looks (0 looks down -z); a `backless` seat, such as a bench, may be sat on facing either way. `floor` is
 * the height of the floor it stands on, where one sits down from. Of a bed, `hips` is the middle of its top and `span` half its
 * width. `strewn` is where things were left lying on it.
 */
export type Seat = {
    hips: Vec3;
    yaw: number;
    span: number;
    posture: SeatPosture;
    backless: boolean;
    floor: number;
    strewn?: readonly Vec2[];
};

/** A guard to lean on: the line `from`–`to` along its top at `top`, over a floor at `floor`. */
export type Rail = { from: Vec2; to: Vec2; floor: number; top: number };
