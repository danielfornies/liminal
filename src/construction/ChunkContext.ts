import { Color, Matrix4, Vector3 } from 'three';
import { hillEstateConfig, streetTwin } from '../design/hillEstate';
import { wakingCut } from '../design/huntingBeasts';
import { moodAirs } from '../design/moodAir';
import { posturesOf } from '../design/moodBends';
import { type MoodTraits, tintedTraits } from '../design/moods';
import { sampleConfig } from '../design/samples';
import { currentIn, sillsOf } from '../design/seaCurrents';
import { standingHeight } from '../design/standingHeights';
import { chunkStrangeness, frayingOf } from '../design/strangeness';
import { worldConfig } from '../design/worldConfig';
import { type MaterialKey, materialCatalog } from '../materials/materialCatalog';
import type { MaterialSpec } from '../materials/materialSpec';
import { slamBeat } from '../shared/drives';
import {
    boundsOf,
    colliderBounds,
    colliderWithin,
    distanceToSegment,
    groundDistance,
    pointInPolygon,
    polar,
} from '../shared/geometry';
import { clamp, lerp, smoothstep } from '../shared/math';
import { hash, hashUnit, SeededRandom, valueNoise } from '../shared/random';
import {
    distanceToRect,
    expandRect,
    offsetRect,
    rectArea,
    rectCenter,
    rectContains,
    rectCorners,
    rectsOverlap,
} from '../shared/rect';
import { offsetSwell, swellAt } from '../shared/swell';
import { minus, plus, unit } from '../shared/vectors';
import { type WindowDesign, type WindowLight, type WindowPalette, windowFill } from '../shared/windowDesign';
import type {
    Beam,
    ChunkContents,
    ChunkInfo,
    ExitPortal,
    HotStones,
    Lair,
    LockPlace,
    Refuge,
    SeaSill,
    StairPlace,
    StandingBeast,
} from '../types/chunk';
import type { Door } from '../types/doors';
import type { Motif, Sight, Tone } from '../types/dreamer';
import type { PropPlacement, Rect, Vec2, Vec3 } from '../types/geometry';
import { type Hang, type LightBehavior, type Spot, steadyLight } from '../types/lights';
import type { Jolt } from '../types/machinery';
import type { Blows, EmitterKind, SoundEmitter } from '../types/samples';
import type { GlassPlace } from '../types/statue';
import {
    type Bed,
    type Collider,
    type ColliderSpan,
    type EdgeShape,
    type FloorRegion,
    type LightFixture,
    type Rail,
    type Seat,
    type SeatPosture,
    type Side,
    type Spawn,
} from '../types/world';
import type { FacadeStyle } from '../types/zones';
import { pushOut, regionContains, regionHeight } from '../world/WorldPhysics';
import { stopAtWalls } from './beamWalls';
import { borderOf } from './borderOf';
import { chunkWallsOf } from './chunkWalls';
import { wallFacePoint } from './edgeFrame';
import { type HewnRock, noHewnRock } from './elements/hewn';
import type { PaintedLeaf } from './elements/paintedDoors';
import type { RockFloor } from './elements/rockFloor';
import { floodOf } from './flooding';
import { type DrawnPart, MeshBatcher } from './MeshBatcher';
import { Placement } from './Placement';
import type { WallBand } from './perimeter';
import { isPosture, type PropDecay, randomPropDecay } from './sculpt/propDecay';
import { cornerReservations } from './softening';
import { liftedPieces } from './swellColliders';
import {
    type BaredGround,
    drawnHeight,
    type FlatArea,
    groundHeight,
    isFlat,
    levelledAmong,
    type Pond,
    type Relief,
    standingWaterOf,
    type TerrainShape,
    worldGroundHeight,
} from './terrain';

/** A wolf drawn apart from the chunk, in its own frame; `aboutFeet` turns that to the chunk's axes, about its feet. */
type LiftedBeast = { parts: readonly DrawnPart[]; aboutFeet: Matrix4 };

const offsetPoint = ([x, z]: Vec2, [ox, oz]: Vec2): Vec2 => [x + ox, z + oz];

const sillInWorld = ({ ends: [from, to], ...sill }: SeaSill, origin: Vec2, elevation: number): SeaSill => ({
    ...sill,
    ends: [offsetPoint(from, origin), offsetPoint(to, origin)],
    level: sill.level + elevation,
    beyond: sill.beyond + elevation,
    floor: sill.floor + elevation,
});

/** What lamps drift towards: the amber of an old bulb, and the green-white of a tube near its end. */
const warmDrift = new Color(0xffc98f);
const coldDrift = new Color(0xd8ffe6);
/** How far a lamp leans to the colour of the mood that has all the hold it can on its room. */
const lampLean = 0.45;

/** A shaft's irradiance where it lands, per unit of its beam material's intensity. */
const shaftGain = 30;

/** The most of the margin round a flat area that is level on the rock floor of a cave, in metres. */
const rockMargin = 0.25;

/** The share of a floodlight's candela that the patch it lights sends back into the room. */
const floodSpill = 0.06;

/** The most great windows of one room that throw their shape across it, since each costs every pixel in view. */
const mostWindows = 4;

/** The most great windows of one room that glow into it, so a hall of them stays within its lights. */
const mostGlowingWindows = 10;

/** The irradiance a great window's light lands with, and the candela of its glow for each square metre of it. */
const windowLevel = 9;
const windowGlow = 0.5;
/** The most of a window, in square metres, that fills its room, so a wall of glass leaves the shadows dark. */
const mostGlowing = 34;

/** How far a sunbeam slides away from the sun for every metre it falls. */
const sunShear = (): Vec2 => {
    const [sx, sy, sz] = worldConfig.sunDirection;
    return [-sx / sy, -sz / sy];
};

/** A point moved to world coordinates and lifted to the chunk's elevation. */
const liftPoint = ([x, y, z]: Vec3, [ox, oz]: Vec2, elevation: number): Vec3 => [x + ox, y + elevation, z + oz];

/** A lamp's hook moved to world coordinates and lifted to the chunk's elevation, if it hangs. */
const liftHang = (hang: Hang | undefined, origin: Vec2, elevation: number): { hang?: Hang } =>
    hang ? { hang: { ...hang, pivot: liftPoint(hang.pivot, origin, elevation) } } : {};

/** A looking-glass, and whoever may stand in it, moved to world coordinates and lifted to the chunk's elevation. */
const liftGlass = (glass: GlassPlace, origin: Vec2, elevation: number): GlassPlace => ({
    ...glass,
    middle: liftPoint(glass.middle, origin, elevation),
    stands: { ...glass.stands, feet: liftPoint(glass.stands.feet, origin, elevation) },
});

/** The tunnel a wolf waits in, moved to world coordinates and lifted to the chunk's elevation. */
const liftLair = (lair: Lair, origin: Vec2, elevation: number): Lair => ({
    ...lair,
    lies: liftPoint(lair.lies, origin, elevation),
    mouth: liftPoint(lair.mouth, origin, elevation),
    dead: { ...lair.dead, feet: liftPoint(lair.dead.feet, origin, elevation) },
    wakes: liftPoint(lair.wakes, origin, elevation),
    dark: { ...lair.dark, middle: offsetPoint(lair.dark.middle, origin), top: lair.dark.top + elevation },
});

/** A spot moved to world coordinates and lifted to the chunk's elevation. */
const liftSpot = (spot: Spot, origin: Vec2, elevation: number): Spot => {
    switch (spot.kind) {
        case 'shaft':
            return {
                ...spot,
                rect: offsetRect(spot.rect, origin),
                top: spot.top + elevation,
                bottom: spot.bottom + elevation,
                barHeight: spot.barHeight + elevation,
            };
        case 'cone':
            return {
                ...spot,
                apex: liftPoint(spot.apex, origin, elevation),
                bottom: spot.bottom + elevation,
                ...liftHang(spot.hang, origin, elevation),
            };
        case 'fan':
            return {
                ...spot,
                center: [spot.center[0] + origin[0], spot.center[1] + elevation, spot.center[2] + origin[1]],
            };
        case 'flood':
            return {
                ...spot,
                apex: [spot.apex[0] + origin[0], spot.apex[1] + elevation, spot.apex[2] + origin[1]],
            };
        case 'lustre':
            return {
                ...spot,
                apex: liftPoint(spot.apex, origin, elevation),
                within: offsetRect(spot.within, origin),
            };
        case 'pool':
            return {
                ...spot,
                rect: offsetRect(spot.rect, origin),
                water: spot.water + elevation,
                lamps: spot.lamps + elevation,
            };
        case 'lava':
            return { ...spot, rect: offsetRect(spot.rect, origin), surface: spot.surface + elevation };
        case 'window':
            return { ...spot, window: { ...spot.window, base: liftPoint(spot.window.base, origin, elevation) } };
    }
};

/** The middle of a spot on the floor plane, in the coordinates it is given in. */
const middleOfSpot = (spot: Spot): Vec2 => {
    switch (spot.kind) {
        case 'shaft':
        case 'pool':
        case 'lava':
            return rectCenter(spot.rect);
        case 'fan':
            return [spot.center[0], spot.center[2]];
        case 'window':
            return [spot.window.base[0], spot.window.base[2]];
        default:
            return [spot.apex[0], spot.apex[2]];
    }
};

const offsetCollider = (collider: Collider, origin: Vec2): Collider => {
    switch (collider.shape) {
        case 'box':
            return { ...collider, ...offsetRect(collider, origin) };
        case 'circle':
            return { ...collider, center: offsetPoint(collider.center, origin) };
        case 'segment':
            return { ...collider, from: offsetPoint(collider.from, origin), to: offsetPoint(collider.to, origin) };
        case 'polygon':
            return { ...collider, points: collider.points.map((point) => offsetPoint(point, origin)) };
    }
};

/** Zones the dream never reaches into: the bedroom and the house you wake in. */
const homeZones: ReadonlySet<string> = new Set(['bedroom', 'realBedroom', 'house']);

export type SeatOptions = {
    /** How far along the seat, either side of its middle, one can sit: half a bench's length. */
    span?: number;
    posture?: SeatPosture;
    /** Sat on facing either way, as a bench without a back. */
    backless?: boolean;
};

/** How near a seat a figure sat on it must be for the seat to be taken. */
const takenReach = 0.35;

/** What a flat top is, for what is left on it: a seat, a table or desk, a counter, a shelf, a bed. */
export type SurfaceKind = 'seat' | 'table' | 'desk' | 'counter' | 'shelf' | 'bed';

/**
 * A level top that things could be left on, in chunk coordinates: `center` is the middle of its top
 * face, `half` its half extents along its own x and z, turned by `yaw` about +y as a frame's pose turns.
 */
export type Surface = { center: Vec3; half: Vec2; yaw: number; kind: SurfaceKind };

/** Whether a figure sat at `point` takes `seat`: it sits on the seat's length, at its height. */
const takes = (point: Vec3, seat: Seat): boolean => {
    if (Math.abs(point[1] - seat.hips[1]) > 0.5) return false;

    const across: Vec2 = [Math.cos(seat.yaw) * seat.span, -Math.sin(seat.yaw) * seat.span];
    const [x, , z] = seat.hips;
    return (
        distanceToSegment([point[0], point[2]], [x - across[0], z - across[1]], [x + across[0], z + across[1]]) <
        takenReach
    );
};

/** A seat moved to world coordinates and lifted to the chunk's elevation, with whatever of `strewn` lies on it. */
const liftSeat = (seat: Seat, strewn: readonly Vec3[], origin: Vec2, elevation: number): Seat => {
    const lying = strewn.filter((point) => takes(point, seat)).map(([x, , z]) => offsetPoint([x, z], origin));
    return {
        ...seat,
        hips: liftPoint(seat.hips, origin, elevation),
        floor: seat.floor + elevation,
        ...(lying.length ? { strewn: lying } : {}),
    };
};

const offsetDoor = (door: Door, origin: Vec2): Door => ({
    ...door,
    center: offsetPoint(door.center, origin),
    leaves: door.leaves.map((leaf) => ({ ...leaf, hinge: offsetPoint(leaf.hinge, origin) })),
});

const offsetPortal = (portal: ExitPortal, origin: Vec2): ExitPortal => ({
    ...portal,
    position: offsetPoint(portal.position, origin),
});

const offsetRegion = (region: FloorRegion, origin: Vec2): FloorRegion => {
    const [ox, oz] = origin;
    const moved: FloorRegion = { ...region, ...offsetRect(region, origin) };
    if (region.polygon) moved.polygon = region.polygon.map((point) => offsetPoint(point, origin));
    if (region.plane) {
        const [a, b, c] = region.plane;
        moved.plane = [a - b * ox - c * oz, b, c];
    }
    return moved;
};

/** A collider in world coordinates lifted to the chunk's elevation; an unbounded span stays unbounded. */
const liftCollider = (collider: Collider, elevation: number): Collider => {
    if (elevation === 0) return collider;
    const lifted = { ...collider };
    if (collider.bottom !== undefined) lifted.bottom = collider.bottom + elevation;
    if (collider.top !== undefined) lifted.top = collider.top + elevation;
    return lifted;
};

const liftRegion = (region: FloorRegion, elevation: number): FloorRegion => {
    if (elevation === 0) return region;
    const lifted: FloorRegion = { ...region, height: region.height + elevation };
    if (region.surface !== undefined) lifted.surface = region.surface + elevation;
    if (region.plane) lifted.plane = [region.plane[0] + elevation, region.plane[1], region.plane[2]];
    return lifted;
};

/** The plane `[a, b, c]` (height `a + b x + c z`) through the first, middle and last of `points`. */
const planeThrough = (points: readonly Vec3[]): Vec3 | undefined => {
    const [p, q, r] = [points[0], points[Math.floor(points.length / 2)], points[points.length - 1]];
    const [ux, uy, uz] = minus(q, p);
    const [vx, vy, vz] = minus(r, p);
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (Math.abs(ny) < 1e-9) return undefined;

    const b = -nx / ny;
    const c = -nz / ny;
    return [p[1] - b * p[0] - c * p[2], b, c];
};

/** A statue set down in the chunk: it sounds only among others. */
type LoneStatue = { kind: 'statue'; position: Vec3 };

/**
 * The emitters, with the statues that stand together turned into one murmuring group at their middle and
 * the rest left silent: at least `least` statues on one floor, each within `reach` of another.
 */
const groupStatues = (placed: readonly (SoundEmitter | LoneStatue)[]): SoundEmitter[] => {
    const emitters = placed.filter((each): each is SoundEmitter => each.kind !== 'statue');
    const statues = placed.filter((each): each is LoneStatue => each.kind === 'statue').map((each) => each.position);
    const { least, reach } = sampleConfig.statueGroup;
    const grouped = new Set<number>();
    for (let first = 0; first < statues.length; first++) {
        if (grouped.has(first)) continue;

        const group = [first];
        grouped.add(first);
        for (let k = 0; k < group.length; k++) {
            const [x, y, z] = statues[group[k]];
            statues.forEach(([ox, oy, oz], other) => {
                if (grouped.has(other) || Math.abs(oy - y) > 2 || Math.hypot(ox - x, oz - z) > reach) return;
                grouped.add(other);
                group.push(other);
            });
        }
        if (group.length < least) continue;

        const middle = (axis: number) => group.reduce((sum, index) => sum + statues[index][axis], 0) / group.length;
        emitters.push({ kind: 'statues', position: [middle(0), middle(1), middle(2)] });
    }
    return emitters;
};

/** How far the edges of furniture are eased in a zone that does not say: see `ZoneForm`. */
const defaultPropEdgeRadius = 0.01;

/**
 * What an archetype builds with: geometry ({@link mesh}), seeded randomness, free-floor bookkeeping
 * and the gameplay data the chunk reports. All coordinates are chunk-local metres in `[0, size]`.
 */
export class ChunkContext {
    readonly size = worldConfig.chunkSize;
    readonly mesh: MeshBatcher;
    private glowingWindows = 0;
    private drawingRandom: SeededRandom;
    private readonly drawingSeed: number;
    readonly placement: Placement;
    readonly floorHoles: Rect[] = [];
    readonly raisedWays: { from: Vec2; to: Vec2; height: number; passesOver: boolean }[] = [];
    /** The open sides a hollow in the floor runs on past into the next chunk, so nothing is founded under the floor there. */
    readonly hollowThrough = new Set<Side>();
    /**
     * Where a stair climbs to a raised opening, laid before the room: its structure (columns, partitions)
     * keeps out, as its furniture keeps out of what placement holds.
     */
    readonly stairwells: Rect[] = [];
    /** The stairwells whose stair is solid to the floor, walked onto only at its foot, never through. */
    readonly solidStairs: Rect[] = [];
    /** Rock left standing where a cave is cut, for the cave to meld into its own (see `elements/hewn.ts`). */
    readonly hewn: HewnRock = noHewnRock();
    /** Where each stair cut into the walls to a raised opening, by the opening's side, is stepped onto. */
    readonly stairFeet: Partial<Record<Side, Vec2>> = {};
    readonly ceilingHoles: Rect[] = [];
    /** Set where the floor under the ceiling's holes is as good as any: roofed with glass, or out on a deck in the open air. */
    glazed = false;
    /** The crown of the tunnel bored through the chunk, under which whatever goes into the room later must fit. */
    liningCrown?: number;
    /** Set by a room that runs pipes and cables along its own ceiling, so no straight runs are hung across it. */
    fitsItsCeiling = false;
    /**
     * Floor that must stay walkable whatever is placed later, even what is set down by checking the floor
     * rather than claiming it, such as furniture adrift in a pool: the way through a narrow passage.
     * Chunk coordinates.
     */
    readonly keptClear: Rect[] = [];
    terrain: TerrainShape;
    /** The sides whose edge wall is lost in a crag, so that none is built there (see `elements/crags.ts`). */
    readonly cragged = new Set<Side>();
    /** Sides whose outdoor wall stands behind blocks the room has built against it, so no fronts are drawn on it. */
    readonly builtOver = new Set<Side>();
    private readonly colliders: Collider[] = [];
    /** What is built {@link steadily}. */
    private readonly steady = new Set<object>();
    private readonly floorRegions: FloorRegion[] = [];
    private readonly fixtures: LightFixture[] = [];
    /** The hook of the lamp being drawn, in chunk coordinates, while {@link hanging} draws one. */
    private hang: Hang | undefined;
    private readonly doors: Door[] = [];
    private readonly seats: Seat[] = [];
    private readonly rails: Rail[] = [];
    /** What may sound, in chunk coordinates; statues one by one, until `contents` groups them. */
    private readonly emitters: (SoundEmitter | LoneStatue)[] = [];
    private readonly crowSigns: Vec3[] = [];
    private readonly steaming: HotStones[] = [];
    private readonly refuges: Refuge[] = [];
    /** The beasts that may wake, in chunk coordinates, and what draws each about its feet. */
    readonly beasts: { standing: StandingBeast; drawn: LiftedBeast }[] = [];
    /** Where figures sit, so the seats under them are not offered. */
    private readonly taken: Vec3[] = [];
    /** Where things were left lying on seats. */
    private readonly strewn: Vec3[] = [];
    private seatsWithheld = 0;
    /** Beams of light through the air, in chunk coordinates. */
    private readonly castBeams: Beam[] = [];
    /** Light thrown onto surfaces in shapes, in chunk coordinates. */
    private readonly spots: Spot[] = [];
    /** Level tops things could be left on, in chunk coordinates (see {@link addSurface}). */
    readonly surfaces: Surface[] = [];
    /** What the room holds worth looking at, for seats to face. */
    readonly sights: Sight[] = [];
    /**
     * Things worth a look that no seat turns to, in chunk coordinates: small things, what hangs on the walls,
     * what furnishes a room as dressing, and what is strange.
     */
    readonly lesserSights: Sight[] = [];

    private readonly flatAreas: FlatArea[] = [];
    /** Where props have been set down on the open ground so far. */
    private readonly stoodAt: Vec2[] = [];
    /**
     * Where daylight comes into the room so far, in chunk coordinates, and how far round it the room is lit
     * by it: skylights, sunbeams, glazing lit from behind (see {@link addNaturalLight}).
     */
    private readonly naturalLights: { rect: Rect; reach: number }[] = [];
    /** See {@link ChunkContents.skyRim}. */
    private skyRim?: number;
    /** What hangs on the edge walls so far: windows, panels, paintings, false doors. */
    private readonly wallMounts: { side: Side; along: Vec2; heights: Vec2 }[] = [];
    /** Bands to run round the room once its corners are up (see `elements/wallWorks.ts`). */
    readonly wallBands: WallBand[] = [];
    private spawn?: Spawn;
    private exit?: ChunkContents['exit'];
    private toShore?: ExitPortal;
    private lock?: LockPlace;
    private stair?: StairPlace;
    private inGlass?: GlassPlace;
    /** The tunnel a wolf lies in wait in, in chunk coordinates. */
    lair?: Lair;
    private raisedCeiling?: number;
    private soffitHeight?: number;
    private droppedCeiling?: number;

    /** @param detail Scales curved surfaces' segments, from the quality setting. */
    /** What the chunk is, done out as its room asks (see {@link finishIn}). */
    private room: ChunkInfo;

    constructor(
        info: ChunkInfo,
        detail = 1,
        /** How many times its stairs have been laid already and left a doorway cut off (see `joinedUp.ts`). */
        readonly climbsFailed = 0,
    ) {
        this.room = info;
        const { coordinates, record, worldSeed } = info;
        const propEdgeRadius = info.zone.form?.propEdgeRadius ?? defaultPropEdgeRadius;
        this.mesh = new MeshBatcher(this.origin, detail, propEdgeRadius, info.swell);
        const roomSeed = info.sameInEveryWorld ? 0 : worldSeed;
        const drawn = record.zone === hillEstateConfig.zone ? streetTwin(worldSeed, coordinates) : coordinates;
        this.drawingSeed = hash(roomSeed, drawn.x, drawn.z, record.archetype, record.variant);
        this.drawingRandom = new SeededRandom(this.drawingSeed);
        this.placement = new Placement(info.edges);
        for (const corner of cornerReservations(info)) this.placement.reserveCorner(corner);
        const flood = floodOf(info, this.size);
        this.terrain = {
            ...(info.ground ? { ground: info.ground } : {}),
            ...(info.soils ? { soils: info.soils } : {}),
            seed: worldSeed,
            origin: this.origin,
            elevation: info.elevation,
            ...(info.swell ? { swell: info.swell } : {}),
            flatAreas: this.flatAreas,
            ...(flood ? { flood } : {}),
        };
    }

    /** What the chunk is: its zone in its wing's finish, its record and its edges. */
    get info(): ChunkInfo {
        return this.room;
    }

    /** Does this one room's walls out in `material`, whatever its wing's finish. Call it before anything is built. */
    wallIn(material: MaterialKey): void {
        this.finishIn({ wallLower: material, wallUpper: material });
    }

    /** Does this one room out in `materials`, whatever its wing's finish. Call it before anything is built. */
    finishIn(materials: Partial<ChunkInfo['zone']['materials']>): void {
        const { zone } = this.room;
        this.room = { ...this.room, zone: { ...zone, materials: { ...zone.materials, ...materials } } };
    }

    /** The chunk's corner in world metres. */
    get origin(): Vec2 {
        return [this.info.coordinates.x * this.size, this.info.coordinates.z * this.size];
    }

    /** What closes the chunk at `side`, or leaves it open: a wall, a doorway, a wide opening or nothing at all. */
    edgeKind(side: Side): EdgeShape['kind'] {
        return this.info.edges[side].shape.kind;
    }

    /** Where the ceiling is: the zone's, unless raised. For outdoor zones, the height of the façades (`design/standingHeights.ts`). */
    get ceilingHeight(): number {
        return this.soffitHeight ?? this.raisedCeiling ?? standingHeight(this.info);
    }

    /** Runs `build` with the ceiling at `height`, so that fixtures made in it hang from a soffit lower than the room's ceiling. */
    underSoffit(height: number, build: () => void): void {
        const over = this.soffitHeight;
        this.soffitHeight = height;
        try {
            build();
        } finally {
            this.soffitHeight = over;
        }
    }

    /**
     * Runs `build` over a way that passes under the room, as from the foot of a shaft: whatever it raises stands on the
     * floor, and stops nobody below it.
     */
    overWayBelow<Built>(build: () => Built): Built {
        this.isOverWayBelow = true;
        try {
            return build();
        } finally {
            this.isOverWayBelow = false;
        }
    }

    /** Runs `build` under the lining of the tunnel bored through the chunk, if one is (see {@link liningCrown}). */
    underLining(build: () => void): void {
        if (this.liningCrown === undefined) build();
        else this.underSoffit(this.liningCrown, build);
    }

    /**
     * Lifts this chunk's ceiling, and its walls with it, to `height`: for halls taller than their zone.
     * Call it before anything reads {@link ceilingHeight}. Openings stay below the neighbours' ceilings.
     */
    raiseCeiling(height: number): void {
        if (!this.isOutdoor) this.raisedCeiling = Math.max(height, this.ceilingHeight);
    }

    /** What the fronts round this open ground are, where they are not its zone's own (`elements/facades.ts`). */
    frontStyle?: FacadeStyle;

    /**
     * The underside of the ceiling the room shows: a drop ceiling hung over the whole chunk, or the real one.
     * What stands in the room fits under it, and what hangs from the ceiling hangs from it.
     */
    get headroom(): number {
        return this.droppedCeiling ?? this.ceilingHeight;
    }

    /** Records a drop ceiling hung at `height` over the whole chunk, under the real one. */
    dropCeiling(height: number): void {
        this.droppedCeiling = Math.min(height, this.ceilingHeight);
    }

    get isOutdoor(): boolean {
        return this.info.zone.enclosure === 'outdoor';
    }

    /** How far the arrises of what the zone builds round off: its jambs, columns and piers (`ZoneForm`). */
    get edgeRadius(): number {
        return this.info.zone.form?.edgeRadius ?? 0;
    }

    /** Floors above or below the floor plane so far, such as basins, steps and galleries. Chunk coordinates. */
    get raisedFloors(): readonly FloorRegion[] {
        return this.floorRegions;
    }

    /** Floors under water so far, such as pool basins and their steps, with their heights. Chunk coordinates. */
    get waterFloors(): readonly FloorRegion[] {
        return this.floorRegions.filter((region) => region.water);
    }

    /** Whether `rect` keeps out of every stairwell. */
    clearOfStairs(rect: Rect): boolean {
        return !this.stairwells.some((stairwell) => rectsOverlap(stairwell, rect));
    }

    /**
     * Whether no structure built so far stands on `rect` or cuts into it: no collider, no floor above or
     * below the plane, no hole in floor or ceiling. Chunk coordinates.
     */
    isClear(rect: Rect): boolean {
        const open = !this.glazed && this.ceilingHoles.some((hole) => rectsOverlap(hole, rect));
        return !open && this.isUnoccupied(rect);
    }

    /** As {@link isClear}, for something that stands on the floor whatever is open above it. */
    isUnoccupied(rect: Rect): boolean {
        const overlaps = (other: Rect) => rectsOverlap(other, rect);
        if (this.floorHoles.some(overlaps)) return false;
        if (this.floorRegions.some(overlaps)) return false;
        return !this.colliders.some((collider) => overlaps(colliderBounds(collider)));
    }

    /**
     * Whether walls of the room's own divide it so far: rooms off a corridor, a burrow. The edge walls go
     * up last, so before the shell only such walls count.
     */
    get isDivided(): boolean {
        return this.colliders.some((collider) => collider.wall);
    }

    /** What stands square on the floor with no top to it: walls, marked `wall`, and blocks of building. */
    get solidWalls(): readonly (Rect & { wall?: true })[] {
        return this.colliders.flatMap((collider) =>
            collider.shape === 'box' && collider.top === undefined && (collider.bottom ?? 0) <= 0 ? [collider] : [],
        );
    }

    /**
     * Where structure built so far stands between `heights`, in chunk coordinates: whatever says how tall
     * it is, such as a column, a pier or a parapet, and floors off the floor plane with a person's headroom
     * over them, such as a stair or a gallery. Furniture, which says nothing of its height, and walls are
     * left out.
     */
    structureBetween([low, high]: Vec2): Rect[] {
        const headroom = 2.2;
        const solid = this.colliders.filter(
            (collider) =>
                !collider.wall && collider.top !== undefined && collider.top > low && (collider.bottom ?? 0) < high,
        );
        const floors = this.floorRegions.filter((region) => {
            const { plane } = region;
            const heights = plane
                ? [region.x0, region.x1].flatMap((x) =>
                      [region.z0, region.z1].map((z) => plane[0] + plane[1] * x + plane[2] * z),
                  )
                : [region.height];
            return Math.max(...heights) + headroom > low && Math.min(...heights) - 0.3 < high;
        });
        return [...solid.map(colliderBounds), ...floors];
    }

    /**
     * Whether anything solid built so far stands on `rect` somewhere between `heights` above the floor: a wall,
     * a cabinet, a column. Chunk coordinates. A low bench does not reach a picture hung above it.
     */
    isSolidWithin(rect: Rect, heights: Vec2): boolean {
        return this.colliders.some(
            (collider) =>
                (collider.bottom ?? Number.NEGATIVE_INFINITY) < heights[1] &&
                (collider.top ?? Number.POSITIVE_INFINITY) > heights[0] &&
                rectsOverlap(colliderBounds(collider), rect),
        );
    }

    /**
     * Whether `point`, in the current frame, lies within `radius` of anything solid built so far, or of an edge
     * wall: a wall, a column, a piece of furniture. Collision shapes stand in for the things themselves, so it is a fair guess
     * rather than exact.
     */
    isSolidNear(point: Vec3, radius = 0.05): boolean {
        const [x, y, z] = this.mesh.toChunk(point);
        // The edge walls go up after the room's contents, so they count before their colliders exist.
        const inner = worldConfig.wallHalfThickness + radius;
        const walled = (side: Side) => this.edgeKind(side) !== 'open';
        if (
            (walled('w') && x < inner) ||
            (walled('e') && x > this.size - inner) ||
            (walled('n') && z < inner) ||
            (walled('s') && z > this.size - inner)
        )
            return true;
        return this.colliders.some(
            (collider) =>
                (collider.bottom ?? Number.NEGATIVE_INFINITY) <= y &&
                (collider.top ?? Number.POSITIVE_INFINITY) >= y &&
                pushOut([x, z], radius, collider) !== null,
        );
    }

    /**
     * Whether a circle of `radius` at `point` stands on plain floor at height `floor`, clear of everything
     * built so far that reaches into the heights `span`: no collider, no floor within that reach, no pit
     * that a floor at that height does not cover, no rise in the ground, and inside the chunk. Doors check
     * their swing with it, a raised landing's door at the landing's height. Chunk coordinates.
     */
    isFloorClear(point: Vec2, radius: number, span: Required<ColliderSpan>, floor = 0): boolean {
        const [x, z] = point;
        if (x < radius || z < radius || x > this.size - radius || z > this.size - radius) return false;
        if (this.isKeptClear(point, radius)) return false;
        const heights = this.floorRegions
            .filter((region) => regionContains(region, point))
            .map((region) => regionHeight(region, point));
        const isLevel = (height: number) => Math.abs(height - floor) <= 0.04;
        if (!heights.some(isLevel) && Math.abs(this.groundHeight(point) - floor) > 0.04) return false;
        // A floor within the leaf's reach blocks it, and so does a pit, unless a floor at its own height spans
        // it: a basement under a slab, or a gallery overhead, leaves the swing free.
        if (heights.some((height) => height > floor + 0.04 && height < span.top)) return false;
        if (heights.some((height) => height < floor - 0.04) && !heights.some(isLevel)) return false;
        const reaches = (collider: Collider) =>
            (collider.bottom ?? Number.NEGATIVE_INFINITY) < span.top &&
            (collider.top ?? Number.POSITIVE_INFINITY) > span.bottom;
        return !this.colliders.some((collider) => reaches(collider) && pushOut(point, radius, collider) !== null);
    }

    /** Whether a circle of `radius` at `point` reaches into floor kept clear (see {@link keptClear}). */
    isKeptClear(point: Vec2, radius: number): boolean {
        return this.keptClear.some((rect) => distanceToRect(point, rect) < radius);
    }

    /** The room's own random stream, which everything its recipe builds draws from. */
    get random(): SeededRandom {
        return this.drawingRandom;
    }

    /**
     * Draws the finer parts of what stands in the current frame (seams, screws, labels, wear) from a stream of
     * their own, seeded by where the frame stands and by `part`. Anything drawn inside, even through builders
     * that use `context.random`, never shifts what the room builds after, so a prop gains detail without
     * moving anything in a room already visited. Nor do they weigh in `mesh.layoutTriangles`, so they never
     * thin out what a crowded room holds. With `fine`, they are drawn only at full geometry detail
     * (see `MeshBatcher.showsFineParts`), so slower machines skip the smallest of them.
     */
    withDetail(part: string, draw: () => void, fine = false): void {
        if (fine && !this.mesh.showsFineParts) return;

        const [x, y, z] = this.mesh.toChunk([0, 0, 0]);
        const seed = hash(this.drawingSeed, Math.round(x * 1000), Math.round(y * 1000), Math.round(z * 1000), part);
        this.mesh.withoutHolding(() => this.withRandom(new SeededRandom(seed), draw));
    }

    /**
     * Draws `draw` from `random` in place of the room's own stream, so whatever it adds, even through builders
     * that draw from `context.random`, never shifts what the room builds after it.
     */
    withRandom(random: SeededRandom, draw: () => void): void {
        const own = this.drawingRandom;
        this.drawingRandom = random;
        try {
            draw();
        } finally {
            this.drawingRandom = own;
        }
    }

    /**
     * Builds what `draw` draws only to be looked at, far out of anyone's reach: it stops nobody, and is neither
     * sat on, leant on, walked on nor set with things.
     */
    outOfReach(draw: () => void): void {
        const kept = [this.colliders, this.floorRegions, this.surfaces, this.seats, this.rails, this.emitters].map(
            (list) => ({ list, length: list.length }),
        );
        draw();
        for (const { list, length } of kept) list.length = length;
    }

    /**
     * Builds something that stands across the border of two rooms or more. Each of them calls this alike, with a stream
     * alike: the one that it is `isOwn` to draws the whole of it, and each stops bodies by as much of it as lies on its own floor.
     */
    acrossRooms({ isOwn, random }: { isOwn: boolean; random: SeededRandom }, draw: () => void): void {
        const first = this.colliders.length;
        const others = [
            this.floorRegions,
            this.fixtures,
            this.spots,
            this.doors,
            this.surfaces,
            this.seats,
            this.rails,
            this.emitters,
            this.sights,
            this.castBeams,
        ].map((list) => ({ list, length: list.length }));
        this.withRandom(random, () => (isOwn ? draw() : this.mesh.unseen(draw)));
        if (!isOwn) for (const { list, length } of others) list.length = length;
        const floor = { x0: 0, z0: 0, x1: this.size, z1: this.size };
        this.colliders.push(...this.colliders.splice(first).flatMap((collider) => colliderWithin(collider, floor)));
    }

    /**
     * Builds what `draw` draws where it says, whatever long slope lifts the rest of the room (`ChunkInfo.swell`): the land
     * far below, a slide that runs straight through several rooms, the walls it shares with others.
     */
    steadily(draw: () => void): void {
        const lists = [
            this.colliders,
            this.floorRegions,
            this.fixtures,
            this.spots,
            this.seats,
            this.rails,
            this.emitters,
            this.doors,
        ];
        const lengths = lists.map((list) => list.length);
        this.mesh.steadily(draw);
        lists.forEach((list, index) => {
            for (const built of list.slice(lengths[index])) this.steady.add(built);
        });
    }

    /** Builds what `draw` draws `height` metres higher, as it stands: a wall with its door, and all that is fixed to it. */
    raised(height: number, draw: () => void): void {
        if (!height) {
            draw();
            return;
        }
        const { colliders, floorRegions, doors, fixtures, spots, emitters } = this;
        const from = [colliders, floorRegions, doors, fixtures, spots, emitters].map((list) => list.length);
        this.mesh.raised(height, draw);
        for (const collider of colliders.slice(from[0])) Object.assign(collider, liftCollider(collider, height));
        for (const region of floorRegions.slice(from[1])) Object.assign(region, liftRegion(region, height));
        for (const door of doors.slice(from[2])) door.bottom += height;
        for (const fixture of fixtures.slice(from[3]))
            Object.assign(fixture, {
                position: liftPoint(fixture.position, [0, 0], height),
                ...liftHang(fixture.hang, [0, 0], height),
            });
        for (const spot of spots.slice(from[4])) Object.assign(spot, liftSpot(spot, [0, 0], height));
        for (const emitter of emitters.slice(from[5])) emitter.position = liftPoint(emitter.position, [0, 0], height);
    }

    /** How far the room's long slope lifts something built at a point of it. */
    private liftOf(built: object, point: Vec2): number {
        return this.steady.has(built) ? 0 : swellAt(this.info.swell, point);
    }

    /** A collider as the room's long slope leaves it: whole where it lies level, and in pieces up and down the slope. */
    private piecesOf(collider: Collider): { piece: Collider; lift: number }[] {
        const { swell } = this.info;
        return swell && !this.steady.has(collider) ? liftedPieces(collider, swell) : [{ piece: collider, lift: 0 }];
    }

    /** Has steam rise off the hot stones over `rect` at the height `top`, in the current frame, as hard as `steam` says. */
    addSteam(rect: Rect, top: number, steam: number): void {
        const [x, z] = rectCenter(rect);
        this.steaming.push({ rect: this.mesh.toChunkRect(rect), top: this.mesh.toChunk([x, top, z])[1], steam });
    }

    /** Has crows wheel high over `point`, in the current frame: over the dead, or over what kills. */
    callCrows(point: Vec3): void {
        this.crowSigns.push(this.mesh.toChunk(point));
    }

    /** The key of the door hung last. */
    get lastDoorKey(): string | undefined {
        return this.doors.at(-1)?.key;
    }

    /** Makes a shelter of `rect`, in the current frame, `height` to its roof, shut by the door with key `door`. */
    addRefuge(rect: Rect, height: number, door?: string): void {
        const floor = this.mesh.toChunk([0, 0, 0])[1];
        this.refuges.push({
            rect: this.mesh.toChunkRect(rect),
            heights: [floor - 0.5, floor + height],
            ...(door ? { door } : {}),
        });
    }

    /**
     * Stands a beast at the origin of the current frame, stopping the player by the collider added last. Where its kind
     * hunts it is drawn apart from the chunk, so that it can wake and go; one the dream has got at, or grown, never does.
     */
    standBeast(stone: MaterialKey, draw: () => void): void {
        const { mesh } = this;
        const { zone, mood } = this.info.record;
        const cut = wakingCut(stone, zone, mood);
        if (!cut || this.comingApart || Math.abs(mesh.frameScale - 1) > 0.1) {
            draw();
            return;
        }
        const feet = mesh.toChunk([0, 0, 0]);
        const along = (axis: Vec3) => new Vector3(...mesh.toChunk(axis)).sub(new Vector3(...feet));
        const ahead = along([0, 0, 1]);
        this.beasts.push({
            standing: {
                feet,
                turn: Math.atan2(ahead.x, ahead.z),
                cut,
                collider: this.colliders.length - 1,
            },
            drawn: {
                parts: mesh.lift(draw),
                aboutFeet: new Matrix4().makeBasis(along([1, 0, 0]), along([0, 1, 0]), ahead),
            },
        });
    }

    /** The doors hung so far, in chunk coordinates. */
    get hungDoors(): readonly Door[] {
        return this.doors;
    }

    /** The same doors as the room's long slope leaves them, in the same order. */
    get standingDoors(): readonly Door[] {
        return this.doors.map((door) => {
            const lift = this.liftOf(door, door.center);
            return lift ? { ...door, bottom: door.bottom + lift } : door;
        });
    }

    /** Hangs a door, in chunk coordinates. Its leaves are built apart from the chunk's mesh, so they can turn. */
    addDoor(door: Door): void {
        this.doors.push(door);
    }

    /** How the leaf of each door painted on a front is drawn, in its own frame, in place of its style's leaf. */
    readonly paintedLeaves = new Map<Door, PaintedLeaf>();

    /** Hangs a door painted on a front (see `addPaintedDoor` in `elements/paintedDoors.ts`). */
    addPaintedDoor(door: Door, leaf: PaintedLeaf): void {
        this.doors.push(door);
        this.paintedLeaves.set(door, leaf);
    }

    /** Height of the ground at a chunk-local point, from the floor plane; 0 on a floor that is not uneven. */
    groundHeight(point: Vec2): number {
        return groundHeight(this.terrain, point);
    }

    /** The rock floor a cave was given, drawn in place of its zone's (see `elements/rockFloor.ts`). */
    rockFloor?: RockFloor;

    /** Raises and sinks the ground by `relief`. Call it before anything is set down on it. */
    shapeGround(relief: Relief): void {
        this.terrain = { ...this.terrain, relief };
    }

    /** Takes the turf off part of the open ground, down to another soil. */
    bareGround(bared: BaredGround): void {
        this.terrain = { ...this.terrain, bared };
    }

    /** Fills a hollow of the open ground with still water, to wade through. */
    fillHollow(pond: Pond): void {
        this.terrain = { ...this.terrain, pond };
    }

    /** Whether the floor rises and falls: open land, the bed of a flood or the rock floor of a cave. */
    get isUneven(): boolean {
        return !isFlat(this.terrain);
    }

    /**
     * Keeps the ground level with the floor plane over `rect` and `margin` round it, so pools and ruins sit on it. Whatever
     * already stands beside it keeps the ground it stands on. Rock comes level far closer by than the land does.
     */
    flatten(rect: Rect, margin = 0): void {
        const level = expandRect(rect, this.info.ground ? margin : Math.min(margin, rockMargin));
        this.flatAreas.push(levelledAmong(level, this.stoodAt, this.info.record.shaped));
    }

    /**
     * How far the open ground at a point of the current frame lies above the frame's floor, or below it: 0 on a
     * built floor, and in a frame that does not stand on the ground.
     */
    groundInFrame([x, z]: Vec2): number {
        if (isFlat(this.terrain)) return 0;

        const [ox, oy, oz] = this.mesh.toChunk([0, 0, 0]);
        if (Math.abs(oy - this.standingHeight([ox, oz])) > 0.5) return 0;

        const [cx, , cz] = this.mesh.toChunk([x, 0, z]);
        return this.mesh.fromChunk([cx, this.standingHeight([cx, cz]), cz])[1];
    }

    /** The same as the ground is drawn, for what must stand on it to the centimetre, such as a paw. */
    drawnGroundInFrame([x, z]: Vec2): number {
        const height = this.groundInFrame([x, z]);
        if (!height) return 0;

        const [cx, cy, cz] = this.mesh.toChunk([x, height, z]);
        const ground = this.groundHeight([cx, cz]);
        // A platform is drawn as it is.
        if (cy > ground + 1e-3) return height;

        return this.mesh.fromChunk([cx, drawnHeight((point) => this.groundHeight(point), [cx, cz]), cz])[1];
    }

    /** The lowest the ground lies within `radius` of a point of the current frame, and never above its floor. */
    lowestGround(radius: number, [x, z]: Vec2 = [0, 0]): number {
        if (isFlat(this.terrain)) return 0;

        const around = Array.from({ length: 8 }, (_, index) => {
            const angle = (index / 8) * Math.PI * 2;
            return this.groundInFrame(polar([x, z], angle, radius));
        });
        return Math.min(0, ...around);
    }

    /** `placement` for a thing `length` long lying along its own x, tipped to lie along the slope of the ground. */
    lyingOnGround(placement: PropPlacement, length: number): PropPlacement {
        if (isFlat(this.terrain) || this.mesh.isInFrame || placement.elevation !== undefined) return placement;

        const [x, z] = placement.position;
        const yaw = (placement.turns * Math.PI) / 2 + (placement.pose?.yaw ?? 0);
        const [dx, dz] = [(Math.cos(yaw) * length) / 2, (-Math.sin(yaw) * length) / 2];
        const [start, end] = [this.standingHeight([x - dx, z - dz]), this.standingHeight([x + dx, z + dz])];
        return {
            ...placement,
            elevation: Math.min(this.standingHeight([x, z]), (start + end) / 2),
            pose: { ...placement.pose, roll: (placement.pose?.roll ?? 0) + Math.atan2(end - start, length) },
        };
    }

    /** Low platforms built so far, which whatever is set down on them stands on (see {@link standOn}). */
    private readonly stands: { outline: readonly Vec2[]; bounds: Rect; height: number }[] = [];

    /** Lets props set down inside `outline` from now on stand on a platform whose top is `height` up. */
    standOn(outline: readonly Vec2[], height: number): void {
        this.stands.push({ outline, bounds: boundsOf(outline), height });
    }

    /** Where a prop set down at a point stands: on the highest platform there, or else on the ground. */
    standingHeight(point: Vec2): number {
        const ground = this.groundHeight(point);
        return this.stands.reduce(
            (height, stand) =>
                rectContains(stand.bounds, point) && pointInPolygon(point, stand.outline)
                    ? Math.max(height, stand.height)
                    : height,
            ground,
        );
    }

    /** Set where a turned room has no floor for its crowd, for the room to be built unturned instead. */
    turnRefused = false;

    /**
     * Draws a figure standing at the current frame's origin, turned in a turned room (`design/turnedAway.ts`)
     * to put its back or its face to the way in, `askew` radians off it. Only the figure turns: what it stands
     * on stays square.
     */
    turnToWayIn(draw: () => void, askew = 0): void {
        const { turned, wayIn } = this.info.record;
        if (!turned || !wayIn) {
            draw();
            return;
        }
        const { shape } = this.info.edges[wayIn];
        const along = 'start' in shape ? (shape.start + shape.end) / 2 : this.size / 2;
        const [doorX, , doorZ] = wallFacePoint(wayIn, along, 0);
        const [x, y, z] = this.mesh.toChunk([0, 0, 0]);
        const sense = turned === 'towards' ? 1 : -1;
        const [aheadX, , aheadZ] = this.mesh.fromChunk([x + sense * (doorX - x), y, z + sense * (doorZ - z)]);
        this.mesh.withFrame({ position: [0, 0], turns: 0, pose: { yaw: Math.atan2(aheadX, aheadZ) + askew } }, draw);
    }

    /**
     * Builds a prop in its own frame; geometry, colliders and lights inside follow it. An outermost frame
     * stands on the ground beneath it, or on a platform there.
     */
    withFrame(placement: PropPlacement, draw: () => void): void {
        const elevation = placement.elevation ?? (this.mesh.isInFrame ? 0 : this.standingHeight(placement.position));
        if (!isFlat(this.terrain) && !this.mesh.isInFrame) this.stoodAt.push(placement.position);
        const decay = this.mesh.isInFrame ? undefined : this.decayOf(placement, elevation);
        if (!decay) {
            this.mesh.withFrame(placement, draw, elevation);
            return;
        }
        const before = {
            floors: this.floorRegions.length,
            doors: this.doors.length,
            surfaces: this.surfaces.length,
            seats: this.seats.length,
        };
        const forced = placement.decay !== undefined;
        this.comingApart = true;
        this.mesh.withFrame(
            placement,
            () => {
                const [inwardX, , inwardZ] = this.mesh.fromChunk([this.size / 2, 0, this.size / 2]);
                this.mesh.withDecay({ ...decay, inward: [inwardX, inwardZ] }, draw, ([width, height, depth]) => {
                    // Only a thing standing on its own: nothing walked on, no door, nothing the size of a room.
                    const prop =
                        this.floorRegions.length === before.floors &&
                        this.doors.length === before.doors &&
                        Math.max(width, depth) < (forced ? 9 : 5) &&
                        height < (forced ? 14 : 6) &&
                        // A column or a cupboard up to the ceiling holds the room up as far as anyone knows.
                        (!isPosture(decay.kind) || height < this.reachAbove(elevation) * 0.75) &&
                        Math.max(width, height, depth) > 0.2;
                    if (!prop) return false;
                    // What has come apart is no place to sit or to leave anything.
                    if (decay.kind !== 'doubled' && decay.kind !== 'growth') {
                        this.surfaces.length = before.surfaces;
                        if (decay.kind !== 'twisted') this.seats.length = before.seats;
                    }
                    return true;
                });
            },
            elevation,
        );
        this.comingApart = false;
    }

    /** Set by a room that fills all but its lanes with building, so that it is walked before it is let stand (`joinedUp.ts`). */
    isWarren = false;

    /** Whether what is drawn now belongs to a prop the dream has got at, none of whose doors work any more. */
    comingApart = false;

    /**
     * How the dream has got at a prop set down at `placement`: as the placement says, or, where the world
     * frays (see `design/strangeness.ts`), now and then any way it likes, more often at the end of a dead
     * end, or, where its mood has hold of the room, out of its place (`design/moodBends.ts`), if it stood on the
     * floor. Seeded by where the prop stands, so the room's own random stream is left alone. Never at home.
     */
    private decayOf(placement: PropPlacement, elevation: number): PropDecay | undefined {
        if (placement.decay === 'whole') return undefined;
        const ceiling = this.reachAbove(elevation);
        if (placement.decay) return { ...placement.decay, ceiling: placement.decay.ceiling ?? ceiling };
        if (this.isHome) return undefined;
        const odds = this.dreamOdds;
        const { odds: likelier, kinds } = posturesOf(this.info.record);
        const bends = placement.elevation ? 0 : likelier;
        if (odds + bends <= 0) return undefined;
        const { coordinates, worldSeed } = this.info;
        const [x, , z] = this.mesh.toChunk([placement.position[0], 0, placement.position[1]]);
        const roll = hashUnit(hash(worldSeed, coordinates.x, coordinates.z, 'decay'), x * 31, z * 17);
        if (roll >= odds + bends) return undefined;
        const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, x * 977, z * 131));
        if (roll >= odds)
            return {
                kind: random.weighted(kinds),
                seed: random.integer(0, 1_000_000),
                from: 0,
                to: 1,
                axis: 1,
                ceiling,
            };
        return randomPropDecay(random, ceiling);
    }

    /**
     * The highest, in the frame of a prop standing `elevation` up, that it may reach: just under the ceiling
     * indoors, well up in the air outdoors.
     */
    reachAbove(elevation: number): number {
        return this.isOutdoor ? 18 : this.ceilingHeight - elevation + this.lift - 0.08;
    }

    /** Home, which the dream never gets at: the bedroom, the house, and any room the same in every world. */
    get isHome(): boolean {
        return !!this.info.sameInEveryWorld || homeZones.has(this.info.record.zone);
    }

    /** How far the wing here has frayed, from 0 where the world is plausible to 1 (see `design/strangeness.ts`). */
    get fraying(): number {
        return frayingOf(chunkStrangeness(this.info.worldSeed, this.info.coordinates));
    }

    private isOverWayBelow = false;
    private dreamOddsMemo?: number;

    /**
     * The odds that any one prop here has come apart: none in a plausible wing, some where it frays, more or
     * fewer as the room's mood has it.
     */
    private get dreamOdds(): number {
        if (this.dreamOddsMemo === undefined) {
            const { fraying } = this;
            const odds = this.info.record.deadEnd ? 0.06 + fraying * 0.14 : fraying * fraying * 0.12;
            this.dreamOddsMemo = odds * (this.mood?.strangeness ?? 1);
        }
        return this.dreamOddsMemo;
    }

    /** Colliders may stop only bodies within a `span` of heights (see {@link ColliderSpan}). */
    addBoxCollider(rect: Rect, span: ColliderSpan = {}): void {
        const bounds = this.mesh.toChunkRect(rect);
        const area = (rect.x1 - rect.x0) * (rect.z1 - rect.z0) * this.mesh.frameScale ** 2;
        // A prop turned well off the grid stops bodies at its own outline, not at the square round it, which
        // would close a walk past a bench set on a diagonal.
        if ((bounds.x1 - bounds.x0) * (bounds.z1 - bounds.z0) > area * 1.2 + 1e-6) {
            const corners: Vec2[] = rectCorners(rect);
            this.addPolygonCollider(corners, span);
            return;
        }
        this.colliders.push({ shape: 'box', ...bounds, ...this.liftSpan(span) });
    }

    /**
     * A stretch of a room's wall, floor to ceiling: it stops the player and the light of lamps behind it, and hides
     * who is there unless it `showsBeyond` (see `Collider`).
     */
    addWallCollider(rect: Rect, showsBeyond = false): void {
        const bounds = this.mesh.toChunkRect(rect);
        const area = (rect.x1 - rect.x0) * (rect.z1 - rect.z0) * this.mesh.frameScale ** 2;
        // Turned off the grid, it stops bodies at its own outline, as a box does.
        const isTurned = (bounds.x1 - bounds.x0) * (bounds.z1 - bounds.z0) > area * 1.2 + 1e-6;
        this.colliders.push({
            ...(isTurned
                ? { shape: 'polygon', points: rectCorners(rect).map((corner) => this.toChunkPoint(corner)) }
                : { shape: 'box', ...bounds }),
            ...this.liftSpan({}),
            wall: true,
            ...(showsBeyond ? { showsBeyond } : {}),
        });
    }

    addCircleCollider(center: Vec2, radius: number, span: ColliderSpan = {}): void {
        const scaled = radius * this.mesh.frameScale;
        this.colliders.push({
            shape: 'circle',
            center: this.toChunkPoint(center),
            radius: scaled,
            ...this.liftSpan(span),
        });
    }

    /** A thick line, such as a thin wall, a railing or a piece of a curved wall. */
    addSegmentCollider(from: Vec2, to: Vec2, radius: number, span: ColliderSpan = {}): void {
        const [a, b] = [from, to].map((point) => this.toChunkPoint(point));
        const scaled = radius * this.mesh.frameScale;
        this.colliders.push({ shape: 'segment', from: a, to: b, radius: scaled, ...this.liftSpan(span) });
    }

    /** A solid outline, such as a turned stair or a slanted block. */
    addPolygonCollider(points: readonly Vec2[], span: ColliderSpan = {}): void {
        const chunkPoints = points.map((point) => this.toChunkPoint(point));
        this.colliders.push({ shape: 'polygon', points: chunkPoints, ...this.liftSpan(span) });
    }

    /**
     * A way on into the next room over the ground, such as a tunnel in the air, from `from` to `to` along the border between them, its
     * floor at `height`. The room must lead to it as it does to any of its openings, but where it `passesOver`: then it leads to the others
     * that do alone, as the aisle of a plane does where no door lets out of it.
     */
    addRaisedWay(from: Vec2, to: Vec2, height: number, { passesOver = false } = {}): void {
        const [a, b] = [from, to].map((point) => this.toChunkPoint(point));
        this.raisedWays.push({ from: a, to: b, height: height + this.lift, passesOver });
    }

    /** Later regions win where they overlap and are both in reach, so add a basin before its steps. */
    addFloorRegion(rect: Rect, height: number, water = false): void {
        this.floorRegions.push({ ...this.mesh.toChunkRect(rect), height: height + this.lift, water });
    }

    /**
     * A floor shaped by an outline whose corners carry their heights (`[x, height, z]`): flat when the
     * heights agree, otherwise a ramp through the plane of its first, middle and last corners.
     */
    addFloorPolygon(corners: readonly Vec3[], water = false): void {
        this.floorRegions.push(this.floorOf(corners, water));
    }

    /** Draws `draw`, and has whatever it gives someone to stand on or walk into hold for `seconds` once the great wave has set out. */
    holding(seconds: number, draw: () => void): void {
        const before = [this.colliders.length, this.floorRegions.length];
        draw();
        for (const each of [...this.colliders.slice(before[0]), ...this.floorRegions.slice(before[1])])
            each.holds = seconds;
    }

    /** The bed of a crack in the ground, along `corners`, whose water stands at `surface`, too far down to climb out of. */
    addSunkenBed(corners: readonly Vec3[], surface: number): void {
        const [[x, , z]] = corners;
        this.floorRegions.push({ ...this.floorOf(corners, true), surface: this.mesh.toChunk([x, surface, z])[1] });
    }

    /** A ramp too slick to stand on, whose corners carry their heights as {@link addFloorPolygon}'s do. */
    addSlideFloor(corners: readonly Vec3[]): void {
        this.floorRegions.push({ ...this.floorOf(corners, false), slide: true });
    }

    private floorOf(corners: readonly Vec3[], water: boolean): FloorRegion {
        const points = corners.map((corner) => this.mesh.toChunk(corner));
        const outline = points.map(([x, , z]): Vec2 => [x, z]);
        const heights = points.map(([, y]) => y);
        const bounds = boundsOf(outline);
        const height = Math.min(...heights);
        const flat = Math.max(...heights) - height < 1e-4;
        const plane = flat ? undefined : planeThrough(points);
        return { ...bounds, height, water, polygon: outline, ...(plane ? { plane } : {}) };
    }

    /**
     * Offers the seat whose middle is at `hips` in the current frame, facing the frame's front (+z). A seat
     * knocked over, hung upside down or grown to a giant's size is not offered, nor one inside
     * {@link withoutSeats}.
     */
    addSeat(hips: Vec3, options: SeatOptions = {}): void {
        if (this.seatsWithheld) return;
        const scale = this.mesh.frameScale;
        if (Math.abs(scale - 1) > 0.15) return;

        const center = this.mesh.toChunk(hips);
        const above = this.mesh.toChunk([hips[0], hips[1] + 1, hips[2]]);
        if ((above[1] - center[1]) / scale < 0.95) return;

        const ahead = this.mesh.toChunk([hips[0], hips[1], hips[2] + 1]);
        this.seats.push({
            hips: center,
            yaw: Math.atan2(center[0] - ahead[0], center[2] - ahead[2]),
            span: (options.span ?? 0) * scale,
            posture: options.posture ?? 'upright',
            backless: options.backless ?? false,
            floor: this.mesh.toChunk([hips[0], 0, hips[2]])[1],
        });
    }

    /**
     * Offers the top of a prop as somewhere to leave things: `rect` of the current frame, `height` above its
     * floor. A top tipped, upside down, scaled or inside {@link withoutSeats} (a seat) is not offered.
     */
    addSurface(rect: Rect, height: number, kind: SurfaceKind): void {
        if (kind === 'seat' && this.seatsWithheld) return;
        const scale = this.mesh.frameScale;
        if (Math.abs(scale - 1) > 0.05) return;
        const [cx, cz] = rectCenter(rect);
        const center = this.mesh.toChunk([cx, height, cz]);
        const above = this.mesh.toChunk([cx, height + 1, cz]);
        if (above[1] - center[1] < 0.995) return;
        const ahead = this.mesh.toChunk([cx + 1, height, cz]);
        this.surfaces.push({
            center,
            half: [Math.abs(rect.x1 - rect.x0) / 2, Math.abs(rect.z1 - rect.z0) / 2],
            yaw: Math.atan2(-(ahead[2] - center[2]), ahead[0] - center[0]),
            kind,
        });
    }

    /** Whether the sea stands over a bed or a lounger in the room, so that whoever lay down on it would lie under water. */
    private liesUnderWater({ posture, hips }: Seat): boolean {
        return posture !== 'upright' && hips[1] < (this.info.record.drowned ?? Number.NEGATIVE_INFINITY);
    }

    /** Whether a figure cast sitting takes the seat whose middle is near `point`, in chunk coordinates. */
    isSeatTaken(point: Vec3): boolean {
        return this.taken.some((sat) => Math.abs(sat[1] - point[1]) < 0.5 && groundDistance(point, sat) < 0.8);
    }

    /** Marks the seat under the current frame's origin as taken, by a figure cast sitting on it. */
    occupySeat(): void {
        this.taken.push(this.mesh.toChunk([0, 0.45, 0]));
    }

    /** Marks a thing left lying at `point` on a seat, in chunk coordinates. */
    strewSeat(point: Vec3): void {
        this.strewn.push(point);
    }

    /** Builds without offering any seat inside, as for chairs stacked into a tower. */
    withoutSeats(draw: () => void): void {
        this.seatsWithheld++;
        try {
            draw();
        } finally {
            this.seatsWithheld--;
        }
    }

    /** Offers a level guard along `from`–`to` in the current frame, `height` above the floor at `floor`, to lean on. */
    addRail(from: Vec2, to: Vec2, floor: number, height: number): void {
        const a = this.mesh.toChunk([from[0], floor, from[1]]);
        const b = this.mesh.toChunk([to[0], floor, to[1]]);
        if (Math.abs(a[1] - b[1]) > 0.02 || groundDistance(a, b) < 0.6) return;

        this.rails.push({
            from: [a[0], a[2]],
            to: [b[0], b[2]],
            floor: a[1],
            top: a[1] + height * this.mesh.frameScale,
        });
    }

    /**
     * Marks something at `position` in the current frame that may sound: a set that may be left playing, or
     * a statue, which murmurs only among others (see {@link groupStatues}).
     */
    addEmitter(kind: EmitterKind | 'statue', position: Vec3): void {
        const at = this.mesh.toChunk(position);
        this.emitters.push(kind === 'statue' ? { kind, position: at } : { kind, position: at });
    }

    /** Something at `position` that sounds only as it strikes: a press driven to `tempo`, each blow as its ram lands. */
    addStriker(kind: EmitterKind, position: Vec3, { rate, phase }: { rate: number; phase: number }): void {
        const blows = { rate, phase: phase - slamBeat.lands };
        this.emitters.push({ kind, position: this.mesh.toChunk(position), blows });
        this.jolts.push({ position: this.mesh.toChunk(position), weight: 1, ...blows });
    }

    /** Every blow the machines of the room land, for whatever is tied to them to jolt with. */
    private readonly jolts: Jolt[] = [];

    /** Something at `position` that lands as each turn of `beat` begins, as heavily as `weight` says, and is not heard for it alone. */
    addBeat(position: Vec3, beat: Blows, weight = 0.4): void {
        this.jolts.push({ position: this.mesh.toChunk(position), weight, ...beat });
    }

    /** The blows felt at either end of what is tied from `from` to `to`, in chunk coordinates: those of the nearest machine within 6 m. */
    beatFelt(from: Vec3, to: Vec3): Blows | undefined {
        const away = ({ position: [x, , z] }: Jolt) =>
            Math.min(Math.hypot(x - from[0], z - from[2]), Math.hypot(x - to[0], z - to[2]));
        const [nearest] = this.jolts.filter((jolt) => away(jolt) < 6).sort((a, b) => away(a) - away(b));
        return nearest && { rate: nearest.rate, phase: nearest.phase };
    }

    private isOneThing = false;
    private isLitAsMade = false;

    /**
     * For a hall made of one thing: nothing is dressed, raised, strayed or left lying in it beside that. A dead end still ends in
     * something strange.
     */
    standAlone(): void {
        this.isOneThing = true;
    }

    /** For a room whose light is part of the work in it: no lamp or window is put up there, however dark it is. */
    keepItsLight(): void {
        this.isLitAsMade = true;
    }

    /** Whether the room's light is to be left as it is (see {@link keepItsLight}). */
    get keepsItsLight(): boolean {
        return this.isLitAsMade;
    }

    /** Whether the room is a hall made of one thing (see {@link standAlone}). */
    get standsAlone(): boolean {
        return this.isOneThing;
    }

    /**
     * Whether the room already has something of its own to come upon, so nothing else goes in beside it: a sight under the
     * sky, or indoors one thing all through it (see {@link standAlone}).
     */
    get isSpokenFor(): boolean {
        return this.isOneThing || (this.isOutdoor && this.sights.length > 0);
    }

    /**
     * Marks something worth looking at, `radius` across, at `position` in the current frame, stirring `tone`,
     * and being `motif`, where the dream can bring it back.
     */
    addSight(position: Vec2, radius: number, tone?: Tone, motif?: Motif, raised?: boolean): void {
        this.sights.push({
            position: this.toChunkPoint(position),
            radius: radius * this.mesh.frameScale,
            ...(tone ? { tone } : {}),
            ...(motif ? { motif } : {}),
            ...(raised ? { raised } : {}),
        });
    }

    /**
     * Marks something at `position` in the current frame, `radius` across, that may hold the eye and stir
     * `tone`, though no seat turns to it (see {@link lesserSights}).
     */
    addLesserSight(position: Vec2, radius: number, tone: Tone, motif?: Motif): void {
        this.lesserSights.push({
            position: this.toChunkPoint(position),
            radius: radius * this.mesh.frameScale,
            tone,
            ...(motif ? { motif } : {}),
        });
    }

    /**
     * Marks the floor claimed since `since` claims were taken as one lesser sight stirring `tone`, and being
     * `motif` where it is given, round all of it. Returns whether anything was claimed.
     */
    addLesserSightOverClaims(since: number, tone: Tone, motif?: Motif): boolean {
        const taken = this.placement.takenSince(since);
        if (!taken.length) return false;

        const [x0, z0] = [Math.min(...taken.map((rect) => rect.x0)), Math.min(...taken.map((rect) => rect.z0))];
        const [x1, z1] = [Math.max(...taken.map((rect) => rect.x1)), Math.max(...taken.map((rect) => rect.z1))];
        this.lesserSights.push({
            position: [(x0 + x1) / 2, (z0 + z1) / 2],
            radius: Math.max(x1 - x0, z1 - z0) / 2,
            tone,
            ...(motif ? { motif } : {}),
        });
        return true;
    }

    /** The lights put up so far, in chunk coordinates. */
    get lights(): readonly LightFixture[] {
        return this.fixtures;
    }

    /** What hangs on the edge wall at `side` so far: the stretch along it and the heights each thing covers. */
    mountsOn(side: Side): readonly { along: Vec2; heights: Vec2 }[] {
        return this.wallMounts.filter((mount) => mount.side === side);
    }

    /**
     * Takes the stretch of the edge wall at `side` that something hung on it covers, `along` it and over
     * `heights`, unless something already hangs there. Returns whether it was free.
     */
    mountOnWall(side: Side, along: Vec2, heights: Vec2): boolean {
        if (this.bordered(side) || !this.isWallFree(side, along, heights)) return false;
        this.wallMounts.push({ side, along, heights });
        return true;
    }

    /** Whether a bank or a stand of corn stands on `side` in place of a wall (`ZoneForm.border`), with nothing to hang on. */
    bordered(side: Side): boolean {
        return !!borderOf(this, side);
    }

    /** Whether nothing hangs yet on the stretch of the edge wall at `side`, `along` it and over `heights`. */
    isWallFree(side: Side, along: Vec2, heights: Vec2): boolean {
        const overlap = (a: Vec2, b: Vec2) => a[0] < b[1] && b[0] < a[1];
        return !this.wallMounts.some(
            (mount) => mount.side === side && overlap(mount.along, along) && overlap(mount.heights, heights),
        );
    }

    /**
     * A light at `position`. No two lamps are quite alike: each drifts a little warmer or colder (aged tubes
     * go green), and a little brighter or dimmer, seeded by where it hangs so the room's own randomness is
     * left alone. The room's mood dims or brightens them all, and leans them warm or cold (see
     * `design/moods.ts`). Daylight fill does not drift.
     */
    addLight(position: Vec3, light: Omit<LightFixture, 'position'>): void {
        const chunkPosition = this.mesh.toChunk(position);
        this.fixtures.push({
            ...(light.fill ? light : this.drifted(light, chunkPosition)),
            position: chunkPosition,
            ...(this.hang ? { hang: this.hang } : {}),
        });
    }

    /**
     * Draws `draw` as a lamp hanging from `hang.pivot` (in the current frame), so that it swings with the wind,
     * and the lights and cones of light it adds with it (see `rendering/weather/swing.ts`).
     */
    hanging(hang: Hang, draw: () => void): void {
        const previous = this.hang;
        this.hang = { pivot: this.mesh.toChunk(hang.pivot), length: hang.length };
        try {
            this.mesh.hanging(hang, draw);
        } finally {
            this.hang = previous;
        }
    }

    private drifted(light: Omit<LightFixture, 'position'>, [x, y, z]: Vec3): Omit<LightFixture, 'position'> {
        const { coordinates, worldSeed } = this.info;
        const at = (salt: string) =>
            hashUnit(hash(worldSeed, coordinates.x, coordinates.z, salt), x * 31 + y * 7, z * 17);
        const temperature = clamp(at('temperature') * 2 - 1 + (this.mood?.warmth ?? 0), -1, 1);
        const color = new Color(light.color);
        if (temperature > 0) color.lerp(warmDrift, temperature * 0.3);
        else color.lerp(coldDrift, -temperature * 0.25);
        const { mood, hold } = this.info.record;
        if (mood && hold) color.lerp(new Color(moodAirs[mood].lamps), hold * lampLean);
        return {
            ...light,
            color: color.getHex(),
            candela: this.moodLit(light.candela) * (0.78 + 0.4 * at('strength')),
        };
    }

    /** What the room's mood, as the dream coloured it, does to it, if its record holds one. */
    private get mood(): MoodTraits | undefined {
        const { mood, tint } = this.info.record;
        return mood && tintedTraits(mood, tint);
    }

    /** A lamp's `candela` as the room's mood dims or brightens it. */
    private moodLit(candela: number): number {
        return candela * (this.mood?.lamps ?? 1);
    }

    /**
     * Marks `rect` (in the current frame) as a way daylight comes into the room, lighting the floor for
     * `reach` metres round it, so lamps near it can stay off (see {@link lampsOffAt}). Skylights, sunbeams
     * and backlit glazing mark themselves.
     */
    addNaturalLight(rect: Rect, reach: number): void {
        this.naturalLights.push({ rect: this.mesh.toChunkRect(rect), reach });
    }

    /**
     * How fully daylight lights the floor at `point` (in the current frame), from 0 (none reaches it) to 1
     * (it stands in the light): what the room's lamps are for there.
     */
    daylitAt(point: Vec2): number {
        const [x, , z] = this.mesh.toChunk([point[0], 0, point[1]]);
        let most = 0;
        for (const { rect, reach } of this.naturalLights) {
            const dx = Math.max(rect.x0 - x, 0, x - rect.x1);
            const dz = Math.max(rect.z0 - z, 0, z - rect.z1);
            most = Math.max(most, 1 - smoothstep(reach * 0.45, reach, Math.hypot(dx, dz)));
        }
        return most;
    }

    /**
     * Whether a lamp at `point` (in the current frame) is left off because the day lights the room well
     * enough there: most are, where the daylight is full, and some still burn, as somebody always leaves
     * one on. Seeded by where the lamp hangs, so the room's own random stream is left alone.
     */
    lampsOffAt(point: Vec2): boolean {
        const daylit = this.daylitAt(point);
        if (daylit <= 0) return false;
        const [x, , z] = this.mesh.toChunk([point[0], 0, point[1]]);
        const { coordinates, worldSeed } = this.info;
        const roll = hashUnit(hash(worldSeed, coordinates.x, coordinates.z, 'daylit'), x * 13, z * 29);
        return roll < daylit * 0.85;
    }

    /**
     * A beam of sunlight (or moonlight) falling from `rect` at height `top` to the floor of the current
     * frame, slanting along the sun's direction.
     */
    addBeam(rect: Rect, top: number, material: MaterialKey, glazing?: { spacing: number; barHeight: number }): void {
        const bottom = this.lift;
        const shear = sunShear();
        const chunkRect = this.mesh.toChunkRect(rect);
        const daylit: MaterialSpec = materialCatalog[material];
        if (daylit.kind === 'volume' && daylit.daylight)
            this.naturalLights.push({ rect: chunkRect, reach: 2.5 + Math.sqrt(rectArea(chunkRect)) });
        this.castBeams.push({
            kind: 'sun',
            rect: chunkRect,
            top: top + bottom,
            bottom,
            shear,
            within: this.betweenEdgeWalls(),
            material,
            shadowed: false,
        });
        // The patch where it lands, sharp-edged and barred by the glazing, brighter the brighter the beam.
        const spec: MaterialSpec = materialCatalog[material];
        if (spec.kind === 'volume') {
            const panes = (length: number) => (glazing ? Math.max(1, Math.round(length / glazing.spacing)) : 1);
            this.spots.push({
                kind: 'shaft',
                rect: chunkRect,
                top: top + bottom,
                bottom,
                shear,
                grid: [panes(chunkRect.x1 - chunkRect.x0), panes(chunkRect.z1 - chunkRect.z0)],
                barHeight: (glazing?.barHeight ?? top) + bottom,
                color: new Color(spec.color).getHex(),
                level: spec.intensity * shaftGain,
                daylight: !!spec.daylight,
            });
        }
        // Where the beam lands, the lit floor glows back into the room; kept inside the chunk.
        const area = rectArea(rect);
        const landing = this.toChunkPoint(rectCenter(rect));
        const inside = (value: number) => Math.min(this.size - 0.3, Math.max(0.3, value));
        this.fixtures.push({
            ...this.daylight,
            candela: area * 0.5 * this.daylightStrength,
            position: [inside(landing[0] + shear[0] * top), bottom + 0.5, inside(landing[1] + shear[1] * top)],
        });
    }

    /**
     * Sunlight slanting through the air from `rect` at height `top` down to `bottom`, showing only where the
     * sun's own shadows let it through. Whatever stands in its way cuts it, and the sun itself lights the
     * ground where it lands, so it throws no patch or fill of its own.
     */
    addShadowedBeam(rect: Rect, top: number, bottom: number, material: MaterialKey): void {
        const chunkRect = this.mesh.toChunkRect(rect);
        const [high, low] = [top + this.lift, bottom + this.lift];
        this.castBeams.push({
            kind: 'sun',
            rect: chunkRect,
            top: high,
            bottom: low,
            shear: sunShear(),
            within: this.betweenEdgeWalls(),
            material,
            shadowed: true,
        });
    }

    /**
     * Day through a great window of `design` in a wall, the middle of its sill at `sill` in the current frame,
     * whose z runs out of the wall's face: its lancets thrown across the room in their colours, a shaft through
     * the air from each, and the glow of it all in the room. The light leans back towards the room's middle, a
     * little differently for every window. Only the first {@link mostWindows} of a room throw their shapes; the
     * rest glow. The shafts stop `reach` metres out, short of a wall nearer than the chunk's. Returns whether this one threw its own.
     */
    addWindowLight(design: WindowDesign, sill: Vec3, palette: WindowPalette, reach = this.size - 0.7): boolean {
        const base = this.mesh.toChunk(sill);
        const ahead = this.mesh.toChunk([sill[0], sill[1], sill[2] + 1]);
        const facing: Vec2 = [ahead[0] - base[0], ahead[2] - base[2]];
        const { coordinates, worldSeed } = this.info;
        const roll = (salt: string) =>
            hashUnit(hash(worldSeed, coordinates.x, coordinates.z, salt), base[0] * 31 + base[1], base[2] * 17);
        const area = Math.min(mostGlowing, design.width * design.height);
        const [glowing, room] = [1.5, this.size / 2];
        if (this.glowingWindows++ < mostGlowingWindows)
            this.addLight([sill[0], sill[1] + design.height * 0.45, sill[2] + glowing], {
                color: windowFill[palette],
                candela: area * windowGlow,
                behavior: steadyLight,
                fill: true,
            });
        if (this.spots.filter((spot) => spot.kind === 'window').length >= mostWindows) return false;

        // How far along the wall, the way the window's own x runs, the middle of the room lies.
        const toMiddle = (room - base[0]) * facing[1] - (room - base[2]) * facing[0];
        const along = Math.sign(toMiddle || roll('hand') - 0.5) * (0.08 + roll('along') * 0.22);
        const window: WindowLight = {
            ...design,
            base,
            facing,
            slant: { along, down: 0.78 + roll('down') * 0.3 },
            palette,
            seed: Math.floor(roll('panes') * 64),
        };
        this.spots.push({ kind: 'window', window, level: windowLevel });
        this.castBeams.push({
            kind: 'window',
            window,
            bottom: 0.02,
            reach: [0.35, reach],
            material: 'windowShaft',
        });
        return true;
    }

    /** The beams falling here, each stopped at the walls raised so far. */
    get beams(): Beam[] {
        return this.castBeams.map((beam) => (beam.kind === 'sun' ? stopAtWalls(beam, this.colliders) : beam));
    }

    /** What the walls on the chunk's edges leave of its square, a chunk further out past each edge without one. */
    private betweenEdgeWalls(): Rect {
        const { size } = this;
        const inset = (side: Side) => (this.edgeKind(side) === 'open' ? -size : worldConfig.wallHalfThickness);
        return { x0: inset('w'), z0: inset('n'), x1: size - inset('e'), z1: size - inset('s') };
    }

    /** Sinks the room between walls that open to the sky `rim` metres above its floor: see {@link ChunkContents.skyRim}. */
    openToSkyAt(rim: number): void {
        this.skyRim = rim;
    }

    /** A hooded lamp at `apex` throwing a pool of light straight down, `radius` wide where it meets `bottom`. */
    addDownlight(
        apex: Vec3,
        radius: number,
        bottom: number,
        light: { color: number; candela: number; behavior: LightBehavior },
    ): void {
        const [x, y, z] = this.mesh.toChunk(apex);
        const floor = this.mesh.toChunk([apex[0], bottom, apex[2]])[1];
        this.spots.push({
            kind: 'cone',
            apex: [x, y, z],
            radius,
            bottom: floor,
            ...light,
            candela: this.moodLit(light.candela),
            ...(this.hang ? { hang: this.hang } : {}),
        });
    }

    /**
     * A work lamp at `apex` aimed at `target`, its beam widening by `spread` metres for every metre it
     * travels. It throws a soft-edged patch where it lands, and the lit patch glows back into the room. Where
     * several burn in one room, have them `hooded` (see {@link Spot}).
     */
    addFloodlight(
        apex: Vec3,
        target: Vec3,
        light: { spread: number; color: number; candela: number; behavior: LightBehavior; hooded?: boolean },
    ): void {
        const from = this.mesh.toChunk(apex);
        const to = this.mesh.toChunk(target);
        const offset = minus(to, from);
        const range = Math.max(Math.hypot(...offset), 0.5);
        const axis: Vec3 = [offset[0] / range, offset[1] / range, offset[2] / range];
        this.spots.push({
            kind: 'flood',
            apex: from,
            axis,
            reach: range * 2.5,
            ...light,
            candela: this.moodLit(light.candela),
        });
        const back = Math.min(1, range / 2);
        this.addLight([target[0] - axis[0] * back, target[1] - axis[1] * back, target[2] - axis[2] * back], {
            color: light.color,
            candela: light.candela * floodSpill,
            behavior: light.behavior,
        });
    }

    /**
     * A lamp `depth` behind a ventilation fan of `radius` at `center`, shining along the unit `axis` through
     * its blades (turned by `phase`) for `reach` metres. See {@link Spot}.
     */
    addFanLight(
        center: Vec3,
        axis: Vec3,
        options: { radius: number; depth: number; reach: number; phase: number; color: number; candela: number },
    ): void {
        const chunkCenter = this.mesh.toChunk(center);
        const ahead = this.mesh.toChunk(plus(center, axis));
        const offset = minus(ahead, chunkCenter);
        const chunkAxis = unit(offset);
        this.spots.push({
            kind: 'fan',
            center: chunkCenter,
            axis: chunkAxis,
            ...options,
            candela: this.moodLit(options.candela),
        });
    }

    /**
     * The figure a great candelabra throws over its room from the middle of its lamps at `apex`, between the walls on the
     * chunk's edges, or in the part of the room `within` them; see {@link Spot}. It throws no other light.
     */
    addLustre(
        apex: Vec3,
        light: Omit<Extract<Spot, { kind: 'lustre' }>, 'kind' | 'apex' | 'within'> & { within?: Rect },
    ): void {
        const room = this.betweenEdgeWalls();
        const part = light.within ? this.mesh.toChunkRect(light.within) : room;
        this.spots.push({
            ...light,
            kind: 'lustre',
            apex: this.mesh.toChunk(apex),
            within: {
                x0: Math.max(room.x0, part.x0),
                z0: Math.max(room.z0, part.z0),
                x1: Math.min(room.x1, part.x1),
                z1: Math.min(room.z1, part.z1),
            },
            candela: this.moodLit(light.candela),
        });
    }

    /** Lamps under the water round the walls of the pool `rect`, at height `lamps`; see {@link Spot}. */
    addPoolLamps(rect: Rect, lamps: number, light: { color: number; candela: number; behavior: LightBehavior }): void {
        const lift = this.lift;
        this.spots.push({
            kind: 'pool',
            rect: this.mesh.toChunkRect(rect),
            water: worldConfig.waterLevel + lift,
            lamps: lamps + lift,
            ...light,
            candela: this.moodLit(light.candela),
        });
    }

    /** The light a pool of lava filling `rect` up to `surface` throws on the rock round it; see {@link Spot}. */
    addLavaLight(rect: Rect, surface: number, light: { color: number; candela: number }): void {
        this.spots.push({
            kind: 'lava',
            rect: this.mesh.toChunkRect(rect),
            surface: surface + this.lift,
            color: light.color,
            candela: this.moodLit(light.candela),
        });
    }

    /**
     * Daylight pouring in through an opening in the ceiling over `rect` at `height`: soft fill around it,
     * stronger the brighter the zone's sun, with no point light of its own.
     */
    addDaylight(rect: Rect, height: number): void {
        this.addNaturalLight(rect, 3 + Math.sqrt(rectArea(rect)) * 1.2);
        const columns = Math.max(1, Math.round((rect.x1 - rect.x0) / 2.5));
        const rows = Math.max(1, Math.round((rect.z1 - rect.z0) / 2.5));
        const area = rectArea(rect);
        const candela = (area / (columns * rows)) * 0.7 * this.daylightStrength;
        for (let column = 0; column < columns; column++) {
            for (let row = 0; row < rows; row++) {
                const x = lerp(rect.x0, rect.x1, (column + 0.5) / columns);
                const z = lerp(rect.z0, rect.z1, (row + 0.5) / rows);
                this.addLight([x, height - 0.4, z], { ...this.daylight, candela });
            }
        }
    }

    /**
     * How badly the power is failing at a point, from 0 (fine) to 1 (nearly every light dead). Slow noise
     * over the world, so whole wings go dark together, across chunk borders.
     */
    blackoutAt(point: Vec2): number {
        const [x, , z] = this.mesh.toChunk([point[0], 0, point[1]]);
        const [wx, wz] = [x + this.origin[0], z + this.origin[1]];
        const seed = this.info.worldSeed;
        const noise =
            0.7 * valueNoise(wx / 42, wz / 42, hash(seed, 'blackout')) +
            0.3 * valueNoise(wx / 13, wz / 13, hash(seed, 'blackout', 'detail'));
        return smoothstep(0.12, 0.5, noise);
    }

    /** How strongly daylight fills this zone's rooms: faint at night, full under a bright sun. */
    private get daylightStrength(): number {
        return clamp(this.info.zone.atmosphere.sun.intensity / 6, 0.15, 1.4);
    }

    private get daylight(): Omit<LightFixture, 'position' | 'candela'> {
        return { color: new Color(this.info.zone.atmosphere.sun.color).getHex(), behavior: steadyLight, fill: true };
    }

    /** Where a game starts in this room, standing; first waking in `bed`, when given. See {@link Spawn}. */
    setSpawn(position: Vec2, yaw: number, bed?: Bed): void {
        this.spawn = { position, yaw, ...(bed ? { bed } : {}) };
    }

    /** Marks the way out of the dream, walked into `from` the dark or the light (see {@link ChunkContents}). */
    setExit(exit: NonNullable<ChunkContents['exit']>): void {
        this.exit = exit;
    }

    /** Marks a doorway at `position` in the current frame, facing its z, that comes out on the bed off another shore. */
    setWayToShore(position: Vec2, radius: number): void {
        const [at, ahead] = [this.toChunkPoint(position), this.toChunkPoint([position[0], position[1] + 1])];
        this.toShore = { position: at, radius, through: [ahead[0] - at[0], ahead[1] - at[1]] };
    }

    /** Marks the emergency stair whose foot has its middle at `middle` in the current frame. */
    setStair({ middle, ...stair }: StairPlace): void {
        this.stair = { ...stair, middle: this.mesh.toChunk(middle) };
    }

    /** Marks the lock whose floor has its middle at `middle` in the current frame. */
    setLock({ middle, ...lock }: LockPlace): void {
        this.lock = { ...lock, middle: this.mesh.toChunk(middle) };
    }

    /**
     * Marks the looking-glass at `glass` on a wall, its middle `height` up, as one where someone may be seen who
     * stands at `stands`, facing it, and is not in the room.
     */
    setInGlass(place: { stands: Vec2; glass: Vec2; height: number; halfWidth: number }): void {
        const { stands, glass, height, halfWidth } = place;
        const [x, z] = [stands[0] - glass[0], stands[1] - glass[1]];
        // The wall it hangs on runs along x or z, whichever they stand further off from it.
        const facing: Vec2 = Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)];
        this.inGlass = {
            middle: [glass[0], height, glass[1]],
            facing,
            halfWidth,
            stands: { feet: [stands[0], 0, stands[1]], turn: Math.atan2(-facing[0], -facing[1]) },
        };
    }

    /** How high the current frame stands above the chunk's floor plane. */
    private get lift(): number {
        return this.mesh.toChunk([0, 0, 0])[1];
    }

    /**
     * A collider's span lifted with its frame. Inside a lifted frame, as for a chair on a gallery, an open
     * span stands on the frame's floor and stops at a prop's height, so bodies pass beneath.
     */
    private liftSpan(span: ColliderSpan): ColliderSpan {
        const lift = this.lift;
        const onFloor = this.isOverWayBelow ? { bottom: -0.05, ...span } : span;
        const { bottom, top } = lift === 0 ? onFloor : { bottom: span.bottom ?? -0.05, top: span.top ?? 2.6 };
        return {
            ...(bottom === undefined ? {} : { bottom: bottom + lift }),
            ...(top === undefined ? {} : { top: top + lift }),
        };
    }

    private toChunkPoint([x, z]: Vec2): Vec2 {
        const [cx, , cz] = this.mesh.toChunk([x, 0, z]);
        return [cx, cz];
    }

    /** The chunk's gameplay data, moved to world coordinates and lifted to its elevation. */
    contents(): ChunkContents {
        const origin = this.origin;
        const [ox, oz] = origin;
        const { elevation } = this.info;
        const terrain = this.terrain;
        const standingWater = standingWaterOf(terrain);
        const current = currentIn(this.info);
        const sills = sillsOf(this.info);
        const swell = this.info.swell && offsetSwell(this.info.swell, origin);
        return {
            walls: chunkWallsOf(this),
            colliders: this.colliders.flatMap((collider) =>
                this.piecesOf(collider).map(({ piece, lift }) =>
                    liftCollider(offsetCollider(piece, origin), elevation + lift),
                ),
            ),
            floorRegions: this.floorRegions.map((region) => ({
                ...liftRegion(offsetRegion(region, origin), elevation),
                ...(swell && !this.steady.has(region) ? { swell } : {}),
            })),
            fixtures: this.fixtures.map((fixture) => {
                const { position } = fixture;
                const height = elevation + this.liftOf(fixture, [position[0], position[2]]);
                return {
                    ...fixture,
                    position: liftPoint(position, origin, height),
                    ...liftHang(fixture.hang, origin, height),
                };
            }),
            spots: this.spots.map((spot) => liftSpot(spot, origin, elevation + this.liftOf(spot, middleOfSpot(spot)))),
            elevation,
            ...(this.info.seaLevel === undefined ? {} : { seaLevel: this.info.seaLevel }),
            ground: (position) => worldGroundHeight(terrain, position),
            ...(this.info.record.drowned ? { holdsSea: true as const } : {}),
            ...(terrain.flood ? { mirrorLevel: elevation + terrain.flood.surface } : {}),
            ...(current ? { current: { ...current, to: offsetPoint(current.to, origin) } } : {}),
            ...(sills.length ? { seaSills: sills.map((sill) => sillInWorld(sill, origin, elevation)) } : {}),
            ...(standingWater ? { standingWater } : {}),
            spawn: this.spawn && {
                position: [this.spawn.position[0] + ox, this.spawn.position[1] + oz],
                yaw: this.spawn.yaw,
                height: elevation + this.groundHeight(this.spawn.position),
                bed: this.spawn.bed && {
                    pillow: [
                        this.spawn.bed.pillow[0] + ox,
                        this.spawn.bed.pillow[1] + elevation,
                        this.spawn.bed.pillow[2] + oz,
                    ],
                    facing: this.spawn.bed.facing,
                },
            },
            exit: this.exit && { ...offsetPortal(this.exit, origin), from: this.exit.from },
            ...(this.toShore ? { toShore: offsetPortal(this.toShore, origin) } : {}),
            ...(this.lock ? { lock: { ...this.lock, middle: liftPoint(this.lock.middle, origin, elevation) } } : {}),
            ...(this.stair
                ? { stair: { ...this.stair, middle: liftPoint(this.stair.middle, origin, elevation) } }
                : {}),
            ...(this.inGlass ? { inGlass: liftGlass(this.inGlass, origin, elevation) } : {}),
            ...(this.lair ? { lair: liftLair(this.lair, origin, elevation) } : {}),
            doors: this.standingDoors.map((door) => ({ ...offsetDoor(door, origin), bottom: door.bottom + elevation })),
            seats: this.seats
                .filter((seat) => !this.taken.some((point) => takes(point, seat)) && !this.liesUnderWater(seat))
                .map((seat) => {
                    const height = elevation + this.liftOf(seat, [seat.hips[0], seat.hips[2]]);
                    return liftSeat(seat, this.strewn, origin, height);
                }),
            rails: this.rails.map((rail) => {
                const height = elevation + this.liftOf(rail, rectCenter(boundsOf([rail.from, rail.to])));
                return {
                    ...rail,
                    from: offsetPoint(rail.from, origin),
                    to: offsetPoint(rail.to, origin),
                    floor: rail.floor + height,
                    top: rail.top + height,
                };
            }),
            sights: [...this.sights, ...this.lesserSights].map((sight) => ({
                ...sight,
                position: offsetPoint(sight.position, origin),
            })),
            emitters: groupStatues(this.emitters).map((emitter) => ({
                ...emitter,
                position: liftPoint(
                    emitter.position,
                    origin,
                    elevation + this.liftOf(emitter, [emitter.position[0], emitter.position[2]]),
                ),
            })),
            jolts: this.jolts.map((jolt) => ({ ...jolt, position: liftPoint(jolt.position, origin, elevation) })),
            ...(this.steaming.length
                ? {
                      steaming: this.steaming.map((stones) => ({
                          ...stones,
                          rect: offsetRect(stones.rect, origin),
                          top: stones.top + elevation + this.liftOf(stones, rectCenter(stones.rect)),
                      })),
                  }
                : {}),
            crowSigns: this.crowSigns.map(([x, y, z]) => [x + ox, y + elevation, z + oz]),
            refuges: this.refuges.map(({ rect, heights, ...refuge }) => ({
                ...refuge,
                rect: { x0: rect.x0 + ox, z0: rect.z0 + oz, x1: rect.x1 + ox, z1: rect.z1 + oz },
                heights: [heights[0] + elevation, heights[1] + elevation],
            })),
            beasts: this.beasts.map(({ standing }) => ({
                ...standing,
                feet: liftPoint(
                    standing.feet,
                    origin,
                    elevation + this.liftOf(standing, [standing.feet[0], standing.feet[2]]),
                ),
            })),
            skyRim: this.skyRim,
        };
    }
}
