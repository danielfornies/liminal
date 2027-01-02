import { causewayRoom } from '../design/causeways';
import { isDarkHall } from '../design/darkHalls';
import { isLand } from '../design/elevation';
import { finishedZone } from '../design/finishes';
import { frontOf } from '../design/fronts';
import { windowsThrough } from '../design/homeWindows';
import { openingConfig, worldConfig } from '../design/worldConfig';
import { zones } from '../design/zones';
import { type MaterialKey, materialCatalog, repeatMetersOf } from '../materials/materialCatalog';
import { onAxis } from '../shared/geometry';
import { clamp, middleOfSpan } from '../shared/math';
import type { Axis, Vec2, Vec3 } from '../types/geometry';
import type { Side, ZoneId } from '../types/world';
import type { LandWall } from '../types/zones';
import { standsOverLand } from './borderOf';
import type { ChunkContext } from './ChunkContext';
import { openSpanOf, wallFaceNormal, wallFacePoint } from './edgeFrame';
import { addDoorCasing, type CasedDoorway } from './elements/casings';
import { addThreshold } from './elements/doors';
import { mouldWallRun } from './elements/mouldings';
import { landCrest, landWallOn } from './landCrest';
import type { BoxFace } from './MeshBatcher';
import type { Quad } from './quads';

/**
 * A gap in a wall, `start` to `end` metres along it, open from `bottom` (the floor, by default) up to
 * `height`. Below a raised opening the wall stands as a sill. With an `arch`, `height` is where the arch
 * springs from the jambs and its head curves up to `crown`. Heights are from the floor plane.
 */
export type WallOpening = { start: number; end: number; height: number; bottom?: number; arch?: { crown: number } };

export type WallFinish = { lower: MaterialKey; upper: MaterialKey; wainscotHeight: number };

/**
 * How a run's bare jambs round off: the arris where each of its `faces` (0 for `across[0]`, 1 for
 * `across[1]`) turns into an opening's reveal rounds over `radius`, from the sill up to the head.
 */
export type JambRounding = { radius: number; faces: readonly (0 | 1)[] };

export type WallRun = {
    axis: Axis;
    /** Extent along the axis. */
    along: Vec2;
    /** Extent across the axis: the wall's thickness. */
    across: Vec2;
    openings: WallOpening[];
    height: number;
    /** Where the wall's foot is, below the floor plane where open ground falls away; 0 by default. */
    bottom?: number;
    finish: WallFinish;
    /** Square jambs when left out. */
    jambs?: JambRounding;
};

/**
 * A solid piece of a wall run, from `bottom` up to `top` (the wall's height when left out). Headers are
 * the pieces above openings, arched ones above their crown; sills, the pieces below raised ones.
 */
export type WallSegment = {
    start: number;
    end: number;
    bottom: number;
    top?: number;
    isHeader: boolean;
    isSill?: boolean;
    arch?: ArchHead;
};

/** The arched head of an opening, spanning the whole opening from `start` to `end`. */
export type ArchHead = { start: number; end: number; springing: number; crown: number };

/**
 * What the rules for a chunk's edge walls read: the chunk's plan, its ceiling and ground. A chunk being
 * built is one, and so is the stand-in drawn for a chunk too far off to build.
 */
export type EdgeOwner = Pick<ChunkContext, 'info' | 'isOutdoor' | 'ceilingHeight' | 'size' | 'groundHeight'>;

/** How far under a chunk in the air the floor beyond a closed side lies before no wall stands between them, in metres. */
const hangsOver = 12;

/**
 * Whether this chunk raises no wall on `side`: it hangs in the air (`ZoneDefinition.aloft`), and so does the next, or
 * the next is the sea, whose shore has rock of its own along there, or a closed side of the player's home, which has an
 * outside of its own there (`elements/skyGallery.ts`), or lies closed so far below that the wall would hang in the sky.
 */
export const isAloftEdge = (owner: EdgeOwner, side: Side): boolean => {
    const { neighbor, shape } = owner.info.edges[side];
    // From one room of a long crossing into the next there is only the walk.
    const isOnward = shape.kind === 'open' && neighbor.archetype === causewayRoom;
    if (isOnward && owner.info.record.archetype === causewayRoom) return true;
    if (!owner.info.zone.aloft) return false;

    return (
        neighbor.zone === 'sea' ||
        !!zones[neighbor.zone].aloft ||
        (shape.kind === 'wall' && (neighbor.zone === 'bedroom' || owner.info.edges[side].rise < -hangsOver))
    );
};

/**
 * Whether `side` is the front a room has on the sea, seen from the room or from the shore: indoors and the sea meet over
 * an open edge nowhere else. The room raises the front itself, and the shore builds only its footing and what stands over it.
 */
export const isSeafrontEdge = ({ info }: Pick<EdgeOwner, 'info'>, side: Side): boolean => {
    const { shape, neighbor } = info.edges[side];
    if (shape.kind !== 'open') return false;

    const [own, beyond] = [info.record.zone, neighbor.zone];
    return (
        (own === 'sea' && zones[beyond].enclosure === 'indoor') ||
        (beyond === 'sea' && zones[own].enclosure === 'indoor')
    );
};

/** The zones whose room with its front on the sea stands taller than their others, and how high its ceiling is. */
const frontCeilings: Partial<Record<ZoneId, number>> = { hotel: 6.4 };

/**
 * How high the ceiling of a room of `zone` with its front on the sea stands (`Archetype.seafront`). The room and the shore
 * both go by it: the front ends there, and over it the shore builds the rest of the building.
 */
export const frontCeilingOf = (zone: ZoneId): number => frontCeilings[zone] ?? zones[zone].ceilingHeight;

/** Splits a wall into full-height pieces between openings, header pieces above them and sills below. */
export const wallSegments = (
    [from, to]: Vec2,
    openings: readonly WallOpening[],
    height: number,
    foot = 0,
): WallSegment[] => {
    const segments: WallSegment[] = [];
    let cursor = from;
    for (const opening of [...openings].sort((a, b) => a.start - b.start)) {
        if (opening.start > cursor) segments.push({ start: cursor, end: opening.start, bottom: foot, isHeader: false });
        const sill = opening.bottom ?? 0;
        if (sill > foot + 0.005)
            segments.push({
                start: Math.max(cursor, opening.start),
                end: opening.end,
                bottom: foot,
                top: sill,
                isHeader: false,
                isSill: true,
            });
        if (opening.height < height - 0.01) {
            const crown = Math.min(opening.arch?.crown ?? opening.height, height);
            segments.push({
                start: Math.max(cursor, opening.start),
                end: opening.end,
                bottom: crown,
                isHeader: true,
                ...(opening.arch
                    ? { arch: { start: opening.start, end: opening.end, springing: opening.height, crown } }
                    : {}),
            });
        }
        cursor = Math.max(cursor, opening.end);
    }
    if (cursor < to) segments.push({ start: cursor, end: to, bottom: foot, isHeader: false });
    return segments.filter((segment) => segment.end - segment.start > 0.005);
};

/** Points along an arch's curve: a segment of a circle through both springings and the crown. */
export const archCurve = ({ start, end, springing, crown }: ArchHead, segments: number): Vec2[] => {
    const halfChord = (end - start) / 2;
    const rise = crown - springing;
    const radius = (halfChord * halfChord + rise * rise) / (2 * rise);
    const middle = (start + end) / 2;
    const centerHeight = crown - radius;
    return Array.from({ length: segments + 1 }, (_, index) => {
        const along = start + ((end - start) * index) / segments;
        const offset = Math.min(radius, Math.abs(along - middle));
        return [along, centerHeight + Math.sqrt(radius * radius - offset * offset)];
    });
};

/**
 * The arched part of a header: both faces between the curve and the crown, and the curved soffit under it.
 */
const buildArch = (context: ChunkContext, run: WallRun, arch: ArchHead, material: MaterialKey) => {
    const [t0, t1] = run.across;
    const toChunk = (along: number, height: number, across: number): Vec3 =>
        run.axis === 'x' ? [along, height, across] : [across, height, along];
    const acrossNormal = (sign: number): Vec3 => (run.axis === 'x' ? [0, 0, sign] : [sign, 0, 0]);
    const curve = archCurve(arch, context.mesh.segments(14, 6));
    const halfChord = (arch.end - arch.start) / 2;
    const rise = arch.crown - arch.springing;
    const radius = (halfChord * halfChord + rise * rise) / (2 * rise);
    const center: Vec2 = [(arch.start + arch.end) / 2, arch.crown - radius];
    // Towards the circle's centre: down and in, under the curve.
    const soffitNormal = ([along, height]: Vec2): Vec3 => {
        const [nAlong, nHeight] = [(center[0] - along) / radius, (center[1] - height) / radius];
        return run.axis === 'x' ? [nAlong, nHeight, 0] : [0, nHeight, nAlong];
    };
    for (let i = 0; i < curve.length - 1; i++) {
        const [a, b] = [curve[i], curve[i + 1]];
        for (const [index, across] of [t0, t1].entries()) {
            context.mesh.quad(
                material,
                [
                    toChunk(a[0], a[1], across),
                    toChunk(b[0], b[1], across),
                    toChunk(b[0], arch.crown, across),
                    toChunk(a[0], arch.crown, across),
                ],
                acrossNormal(index === 0 ? -1 : 1),
            );
        }
        context.mesh.smoothQuad(
            material,
            [toChunk(a[0], a[1], t0), toChunk(b[0], b[1], t0), toChunk(b[0], b[1], t1), toChunk(a[0], a[1], t1)],
            [soffitNormal(a), soffitNormal(b), soffitNormal(b), soffitNormal(a)],
        );
    }
};

/** Whether the ground anywhere along `segment` of `run` lies level with its top. */
const meetsGround = (context: ChunkContext, run: WallRun, segment: WallSegment): boolean => {
    const top = segment.top ?? run.height;
    const across = middleOfSpan(run.across);
    const steps = Math.max(1, Math.ceil((segment.end - segment.start) / 0.25));
    for (let step = 0; step <= steps; step++) {
        const along = segment.start + ((segment.end - segment.start) * step) / steps;
        const ground = context.groundHeight(onAxis(run.axis, along, across));
        if (Math.abs(ground - top) < 2e-3) return true;
    }
    return false;
};

/**
 * A full-height piece's end beside an opening: where it stands along the run, whether the opening lies
 * towards growing (1) or shrinking (-1) distance along it, and the heights its jamb rounds over.
 */
type JambEnd = { edge: number; toward: 1 | -1; heights: Vec2 };

/** The ends of `segment` that stand beside one of the run's openings, with the opening's sill and head. */
const jambEndsOf = (run: WallRun, segment: WallSegment, top: number): JambEnd[] => {
    if (!run.jambs || segment.isHeader || segment.isSill) return [];

    return run.openings.flatMap((opening): JambEnd[] => {
        const toward =
            Math.abs(opening.start - segment.end) < 1e-3 ? 1 : Math.abs(opening.end - segment.start) < 1e-3 ? -1 : 0;
        if (toward === 0) return [];

        const sill = opening.bottom ?? 0;
        const heights: Vec2 = [sill > segment.bottom + 0.005 ? sill : segment.bottom, Math.min(opening.height, top)];
        if (heights[1] - heights[0] < 0.05) return [];
        return [{ edge: toward === 1 ? segment.end : segment.start, toward, heights }];
    });
};

/** The faces of a wall box along a run, at the start and the end of its length. */
const endFaces: Record<Axis, Record<'start' | 'end', BoxFace>> = {
    x: { start: 'w', end: 'e' },
    z: { start: 'n', end: 's' },
};

/** A point of a run's wall, `along` and `across` it at `height`, in chunk coordinates. */
const runPoint = (run: WallRun, along: number, across: number, height: number): Vec3 =>
    run.axis === 'x' ? [along, height, across] : [across, height, along];

/** A level direction, `along` and `across` a run, in chunk coordinates. */
const runDirection = (run: WallRun, along: number, across: number): Vec3 =>
    run.axis === 'x' ? [along, 0, across] : [across, 0, along];

/**
 * The quarter round where the run's face `face` turns into the reveal at a jamb, from `bottom` to `top`.
 * Its texture runs on round from the wall face.
 */
const buildQuarterRound = (
    context: ChunkContext,
    run: WallRun,
    { edge, toward }: JambEnd,
    radius: number,
    face: 0 | 1,
    material: MaterialKey,
    [bottom, top]: Vec2,
) => {
    const { mesh } = context;
    const outward = face === 0 ? -1 : 1;
    const inner = edge - toward * radius;
    const center = run.across[face] - outward * radius;
    const [repeatU, repeatV] = repeatMetersOf(material);
    const [u0] = mesh.planarUvOf(material, runPoint(run, inner, run.across[face], 0), runDirection(run, 0, outward));
    const at = (angle: number) => ({
        along: inner + toward * radius * Math.sin(angle),
        across: center + outward * radius * Math.cos(angle),
        normal: runDirection(run, toward * Math.sin(angle), outward * Math.cos(angle)),
        u: u0 + (toward * radius * angle) / repeatU,
    });
    const count = mesh.segments(4, 2);
    for (let k = 0; k < count; k++) {
        const [a, b] = [at((Math.PI / 2) * (k / count)), at((Math.PI / 2) * ((k + 1) / count))];
        mesh.smoothQuad(
            material,
            [
                runPoint(run, a.along, a.across, bottom),
                runPoint(run, b.along, b.across, bottom),
                runPoint(run, b.along, b.across, top),
                runPoint(run, a.along, a.across, top),
            ],
            [a.normal, b.normal, b.normal, a.normal],
            [
                [a.u, bottom / repeatV],
                [b.u, bottom / repeatV],
                [b.u, top / repeatV],
                [a.u, top / repeatV],
            ],
        );
    }
};

/**
 * The rounded part of a jamb from `bottom` to `top`: a quarter round on each rounded face, the reveal
 * flat between them, and the face flat where it stays square.
 */
const buildRoundedJamb = (
    context: ChunkContext,
    run: WallRun,
    jamb: JambEnd,
    { radius, faces }: JambRounding,
    material: MaterialKey,
    [bottom, top]: Vec2,
) => {
    const { edge, toward } = jamb;
    const inner = edge - toward * radius;
    const reveal: [number, number] = [run.across[0], run.across[1]];
    for (const face of [0, 1] as const) {
        const across = run.across[face];
        const outward = face === 0 ? -1 : 1;
        if (faces.includes(face)) {
            buildQuarterRound(context, run, jamb, radius, face, material, [bottom, top]);
            reveal[face] = across - outward * radius;
            continue;
        }
        const corners: Quad = [
            runPoint(run, inner, across, bottom),
            runPoint(run, edge, across, bottom),
            runPoint(run, edge, across, top),
            runPoint(run, inner, across, top),
        ];
        context.mesh.quad(material, corners, runDirection(run, 0, outward));
    }
    if (reveal[1] - reveal[0] < 1e-4) return;

    const corners: Quad = [
        runPoint(run, edge, reveal[0], bottom),
        runPoint(run, edge, reveal[1], bottom),
        runPoint(run, edge, reveal[1], top),
        runPoint(run, edge, reveal[0], top),
    ];
    context.mesh.quad(material, corners, runDirection(run, toward, 0));
};

/** Draws a solid stretch `along` a run, in its lower finish below the wainscot and its upper above. */
type FinishedSolid = (along: Vec2, bottom: number, top: number, hidden: BoxFace[]) => void;

const finishedSolid = (context: ChunkContext, run: WallRun): FinishedSolid => {
    const [t0, t1] = run.across;
    const { lower, upper, wainscotHeight } = run.finish;
    const box = (material: MaterialKey, [start, end]: Vec2, bottom: number, top: number, hidden: BoxFace[]) => {
        if (top - bottom < 0.005) return;

        context.mesh.box(material, runPoint(run, start, t0, bottom), runPoint(run, end, t1, top), hidden);
    };
    return (along, bottom, top, hidden) => {
        if (bottom < wainscotHeight) {
            box(lower, along, bottom, Math.min(wainscotHeight, top), [
                ...hidden,
                ...(top > wainscotHeight ? ['top' as const] : []),
            ]);
            box(upper, along, wainscotHeight, top, [...hidden, 'bottom']);
        } else {
            box(upper, along, bottom, top, hidden);
        }
    };
};

/**
 * A full-height or sill piece of a run up to `top`. Where it stands beside an opening and the run rounds
 * its jambs, it stops short by the radius, and the jamb rounds between the opening's sill and head.
 */
const buildSolidSegment = (
    context: ChunkContext,
    run: WallRun,
    segment: WallSegment,
    top: number,
    hidden: BoxFace[],
    finished: FinishedSolid,
) => {
    const jambs = jambEndsOf(run, segment, top);
    const rounding = run.jambs;
    const radius = rounding
        ? Math.min(
              rounding.radius,
              (run.across[1] - run.across[0]) / rounding.faces.length - 0.005,
              (segment.end - segment.start) / Math.max(1, jambs.length),
          )
        : 0;
    if (!rounding || radius < 0.01 || !jambs.length) {
        finished([segment.start, segment.end], segment.bottom, top, hidden);
        return;
    }
    const has = (toward: 1 | -1) => jambs.some((jamb) => jamb.toward === toward);
    const faces = endFaces[run.axis];
    finished([segment.start + (has(-1) ? radius : 0), segment.end - (has(1) ? radius : 0)], segment.bottom, top, [
        ...hidden,
        ...(has(-1) ? [faces.start] : []),
        ...(has(1) ? [faces.end] : []),
    ]);
    const { lower, upper, wainscotHeight } = run.finish;
    const shape = { radius, faces: rounding.faces };
    for (const jamb of jambs) {
        const strip: Vec2 = jamb.toward === 1 ? [jamb.edge - radius, jamb.edge] : [jamb.edge, jamb.edge + radius];
        const towardCore = jamb.toward === 1 ? faces.start : faces.end;
        const [low, high] = jamb.heights;
        finished(strip, segment.bottom, low, [...hidden.filter((face) => face !== 'top'), towardCore]);
        finished(strip, high, top, [...hidden.filter((face) => face !== 'bottom'), towardCore]);
        if (low < wainscotHeight)
            buildRoundedJamb(context, run, jamb, shape, lower, [low, Math.min(high, wainscotHeight)]);
        if (high > wainscotHeight)
            buildRoundedJamb(context, run, jamb, shape, upper, [Math.max(low, wainscotHeight), high]);
    }
};

/** Whether someone past the wall is seen through it, or over it. */
const showsBeyond = ({ finish, height }: WallRun): boolean =>
    height < worldConfig.bodyHeight + 0.4 ||
    [finish.lower, finish.upper].some((material) => materialCatalog[material].kind === 'glass');

export const buildWallRun = (context: ChunkContext, run: WallRun): void => {
    const [t0, t1] = run.across;
    const { lower, upper, wainscotHeight } = run.finish;
    const finished = finishedSolid(context, run);
    for (const segment of wallSegments(run.along, run.openings, run.height, run.bottom)) {
        // A sill shows its top, unless that lies in the floor's plane, as under an opening at floor level; where
        // the ground meets it, it stands a hair proud of the ground so that the two never flicker.
        const sillShows = segment.isSill && Math.abs(segment.top ?? run.height) > 1e-4;
        const lift = sillShows && meetsGround(context, run, segment) ? 0.003 : 0;
        const top = (segment.top ?? run.height) + lift;
        const hidden: BoxFace[] = [
            ...(sillShows ? [] : ['top' as const]),
            ...(segment.isHeader ? [] : ['bottom' as const]),
        ];
        buildSolidSegment(context, run, segment, top, hidden, finished);
        if (segment.arch) buildArch(context, run, segment.arch, segment.arch.crown > wainscotHeight ? upper : lower);
        if (segment.isHeader) continue;

        const rect =
            run.axis === 'x'
                ? { x0: segment.start, z0: t0, x1: segment.end, z1: t1 }
                : { x0: t0, z0: segment.start, x1: t1, z1: segment.end };
        if (segment.isSill) context.addBoxCollider(rect, { top: top - 0.02 });
        else context.addWallCollider(rect, showsBeyond(run));
    }
};

const zoneFinish = (context: ChunkContext): WallFinish => ({
    lower: context.info.zone.materials.wallLower,
    upper: context.info.zone.materials.wallUpper,
    wainscotHeight: context.info.zone.wainscotHeight,
});

/** What the building past `side` raises its own wall of there; undefined where the wall is the place's (`Front.wall`). */
export const ownStoneOn = ({ info }: Pick<EdgeOwner, 'info'>, side: Side): MaterialKey | undefined => {
    const { zone, finish } = info.edges[side].neighbor;
    const { wall, facing } = frontOf(info, side) ?? {};
    return wall === 'ownStone' ? finishedZone(zones[zone], finish).materials.wallUpper : wall && facing;
};

/** What the edge wall on `side` is finished with. */
const edgeFinish = (context: ChunkContext, side: Side): WallFinish => {
    const stone = ownStoneOn(context, side);
    return stone ? { lower: stone, upper: stone, wainscotHeight: 0 } : zoneFinish(context);
};

/** A free-standing wall inside the chunk, finished like the zone's walls unless told otherwise. */
export const buildInteriorWall = (
    context: ChunkContext,
    from: Vec2,
    to: Vec2,
    options: {
        openings?: WallOpening[];
        thickness?: number;
        height?: number;
        finish?: WallFinish;
        bottom?: number;
    } = {},
): void => {
    const half = (options.thickness ?? 0.14) / 2;
    // Only the zone's own walls take its rounding: glass and panelled partitions keep a crisp edge.
    const radius = options.finish ? 0 : context.edgeRadius;
    const axis: Axis = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]) ? 'x' : 'z';
    const [alongIndex, acrossIndex] = onAxis(axis, 0, 1);
    const run: WallRun = {
        axis,
        along: [Math.min(from[alongIndex], to[alongIndex]), Math.max(from[alongIndex], to[alongIndex])],
        across: [from[acrossIndex] - half, from[acrossIndex] + half],
        openings: options.openings ?? [],
        height: options.height ?? context.ceilingHeight,
        finish: options.finish ?? zoneFinish(context),
        ...(options.bottom !== undefined ? { bottom: options.bottom } : {}),
        ...(radius > 0 ? { jambs: { radius, faces: [0, 1] } } : {}),
    };
    buildWallRun(context, run);
    if (!options.finish && run.height >= context.ceilingHeight - 0.01) mouldWallRun(context, run, 0.08);
};

/**
 * Each chunk builds its half of an edge wall, the back face included: where the two rooms stand at
 * different levels, the neighbour's half covers only its own storeys, and the back shows from outdoors.
 */
const edgeRunGeometry: Record<Side, Pick<WallRun, 'axis' | 'across'>> = {
    n: { axis: 'x', across: [0, worldConfig.wallHalfThickness] },
    s: { axis: 'x', across: [worldConfig.chunkSize - worldConfig.wallHalfThickness, worldConfig.chunkSize] },
    w: { axis: 'z', across: [0, worldConfig.wallHalfThickness] },
    e: { axis: 'z', across: [worldConfig.chunkSize - worldConfig.wallHalfThickness, worldConfig.chunkSize] },
};

/** Which face of this chunk's half of the wall on `side` faces into the room: see {@link JambRounding}. */
const edgeRoomFace: Record<Side, 0 | 1> = { n: 1, s: 0, w: 1, e: 0 };

/**
 * How far the jambs of the opening at `side` round over, on this chunk's half of the wall. Only a wide
 * opening shows its bare jambs: a door's casing covers them.
 */
export const edgeJambRadius = (context: ChunkContext, side: Side): number =>
    context.edgeKind(side) === 'wide' ? Math.min(context.edgeRadius, worldConfig.wallHalfThickness - 0.01) : 0;

/** The floor of the opening at `side`, above this chunk's floor plane: 0 unless it climbs to a higher one. */
export const edgeOpeningLevel = (context: EdgeOwner, side: Side): number =>
    context.info.edges[side].shape.kind === 'wall' ? 0 : context.info.edges[side].level;

/**
 * Whether the opening at `side` joins two floors at one level, as both chunks see it: no sill, no
 * landing, nothing for either room to climb.
 */
const isLevelEdge = (context: ChunkContext, side: Side): boolean => {
    const { level, rise } = context.info.edges[side];
    return Math.abs(level) < 0.05 && Math.abs(level - rise) < 0.05;
};

/**
 * How high the opening at `side` reaches above its floor: never above the lower of the two ceilings it
 * joins. A room that climbs to a raised opening lifts its own ceiling to clear it, so only the other
 * room's ceiling counts there. Where all of an edge lies open between two chunks under the sky, it clears
 * both façades, so no strip of either is left hanging over a drop.
 */
export const edgeOpeningHeight = (context: EdgeOwner, side: Side): number => {
    const { shape, neighbor, level, rise } = context.info.edges[side];
    const neighborZone = zones[neighbor.zone];
    const neighborLevel = level - rise;
    const neighborCeiling =
        neighborZone.enclosure === 'outdoor' || neighborLevel > 0.05
            ? Number.POSITIVE_INFINITY
            : neighborZone.ceilingHeight - neighborLevel;
    const ownCeiling = context.isOutdoor || level > 0.05 ? Number.POSITIVE_INFINITY : context.ceilingHeight - level;
    const lowerCeiling = Math.min(ownCeiling, neighborCeiling, openingConfig.outdoorOpenHeight);
    switch (shape.kind) {
        case 'wall':
            return 0;
        case 'open':
            if (context.isOutdoor && isSeafrontEdge(context, side)) return frontCeilingOf(neighbor.zone);

            // Nothing hangs from the roof between two rooms of one dark hall, which both raise it as high.
            if (isDarkHall(context.info.record.archetype) && neighbor.archetype === context.info.record.archetype)
                return context.ceilingHeight - level;

            return context.isOutdoor && neighborZone.enclosure === 'outdoor'
                ? Math.max(lowerCeiling, context.ceilingHeight - level, neighborZone.ceilingHeight - neighborLevel)
                : lowerCeiling;
        default:
            return Math.min(openingConfig[shape.kind].height, lowerCeiling - 0.3);
    }
};

/** How far a façade rises over the ceiling of the building behind it, in metres. */
export const facadeOver = 0.8;

/** How tall the wall between two walled gardens stands. */
const gardenWallHeight = 2.4;

/**
 * How tall the wall on `side` stands at least, from this chunk's floor plane. Outdoors it rises as a
 * façade at least a little above the neighbour's ceiling, or above the top of a neighbouring façade that
 * stands higher, so no roof or hidden wall back ever shows over it. It always clears its opening. An edge
 * open from end to end has no façade to match, however far the ground drops across it.
 */
const leastWallHeight = (context: EdgeOwner, side: Side): number => {
    const { neighbor, rise, level, shape } = context.info.edges[side];
    const openingTop =
        shape.kind === 'wall' || shape.kind === 'open' ? 0 : level + edgeOpeningHeight(context, side) + 0.3;
    if (!context.isOutdoor) return Math.max(context.ceilingHeight, openingTop);

    const beyond = zones[neighbor.zone];
    const standing = frontOf(context.info, side)?.height;
    if (standing) return Math.max(rise + standing, openingTop + 0.6);

    // Between two gardens the wall is a garden wall, with the trees of the next one standing over it.
    if (context.info.zone.form?.facade === 'garden' && beyond.form?.facade === 'garden')
        return Math.max(gardenWallHeight, rise + gardenWallHeight, openingTop);

    const neighborTop =
        beyond.enclosure === 'outdoor'
            ? rise > 0.05 && shape.kind !== 'open'
                ? rise + beyond.ceilingHeight
                : 0
            : rise +
              (isSeafrontEdge(context, side) ? frontCeilingOf(neighbor.zone) : beyond.ceilingHeight) +
              facadeOver;
    return Math.max(context.ceilingHeight, neighborTop, openingTop);
};

/** The land the wall on `side` is of, its crest along it, and how high it stands all along; undefined for a wall that was built. */
export const edgeCrest = (
    context: EdgeOwner,
    side: Side,
): { land: LandWall; crest: (along: number) => number; lowest: number } | undefined => {
    const land = landWallOn(context, side);
    if (!land) return undefined;

    const crest = landCrest(context, side, land, [context.info.edges[side].rise + 1.7, leastWallHeight(context, side)]);
    let lowest = Number.POSITIVE_INFINITY;
    for (let along = 0; along <= context.size; along++) lowest = Math.min(lowest, crest(along));
    return { land, crest, lowest };
};

/**
 * How tall this chunk's half of the wall on `side` stands from end to end, from its floor plane. A wall of the land itself
 * stands higher than that in places (`edgeCrest`).
 */
export const edgeWallHeight = (context: EdgeOwner, side: Side): number =>
    edgeCrest(context, side)?.lowest ?? leastWallHeight(context, side);

/** How far under the floor plane of lower land a wall that stands over it goes, in metres: further than that land rolls there. */
const intoLand = 2.5;

/**
 * Where this chunk's half of the wall on `side` stands from: below the lowest open ground along it, so
 * none of the ground's slope shows under the wall, or the floor plane. Over lower land that raises no wall of its own it
 * goes down to that, or the building hangs in the air.
 */
const edgeWallFoot = (context: EdgeOwner, side: Side): number => {
    const { rise } = context.info.edges[side];
    const land = rise < 0 && !context.info.zone.aloft && standsOverLand(context, side) ? rise - intoLand : 0;
    if (!context.info.ground) return land;

    let lowest = land;
    for (let along = 0; along <= context.size + 1e-6; along += 0.5) {
        const [x, , z] = wallFacePoint(side, along, 0, -worldConfig.wallHalfThickness);
        lowest = Math.min(lowest, context.groundHeight([clamp(x, 0, context.size), clamp(z, 0, context.size)]));
    }
    return lowest < -0.01 ? lowest - 0.6 : 0;
};

/** Where the edge wall on `side` stands from: its foot, or lower under an opening sunk below the floor. */
export const edgeWallBottom = (context: EdgeOwner, side: Side): number => {
    const level = edgeOpeningLevel(context, side);
    return Math.min(edgeWallFoot(context, side), level - 0.3 < 0 ? level - 0.3 : 0);
};

/**
 * Where the neighbour's half of the wall on `side` stops, from this chunk's floor plane: at its ceiling for
 * an indoor room, unbounded for open air, whose façade always rises past this chunk's.
 */
const neighborWallTop = (context: ChunkContext, side: Side): number => {
    const { neighbor, rise } = context.info.edges[side];
    const beyond = zones[neighbor.zone];
    return beyond.enclosure === 'outdoor' ? Number.POSITIVE_INFINITY : rise + beyond.ceilingHeight;
};

/**
 * The back of the wall on `side`, from its foot down to the ceiling of an indoor neighbour storeys below,
 * so that from outdoors the gap between that room's roof and this one's floor reads as solid, never as the
 * underside of this room's floor. Only its back: in front of it lies this room's underground.
 */
const buildWallBelowFloor = (context: ChunkContext, side: Side, foot: number): void => {
    const bottom = neighborWallTop(context, side);
    if (bottom > foot - 0.005) return;

    const point = (along: number, height: number) => wallFacePoint(side, along, height, -worldConfig.wallHalfThickness);
    const outward = wallFaceNormal(side).map((value) => -value) as Vec3;
    const { size } = context;
    context.mesh.quad(
        zoneFinish(context).lower,
        [point(0, bottom), point(size, bottom), point(size, foot), point(0, foot)],
        outward,
    );
};

const archConfig = {
    /** Arches spring no lower than this, so nobody walking through meets the curve. */
    lowestSpringing: 2.2,
    smallestRise: 0.3,
} as const;

/**
 * The arched head of the wide opening at `side`, if this zone or the one beyond builds arches. Both
 * chunks work it out alike from their zones, so the two halves of the wall meet. The head rises into the
 * wall above where the ceilings allow, and springs lower where they do not, never below head height.
 */
export const edgeArch = (context: ChunkContext, side: Side): ArchHead | undefined => {
    const { shape, neighbor } = context.info.edges[side];
    if (shape.kind !== 'wide' || !isLevelEdge(context, side)) return undefined;

    const own = context.info.zone;
    const beyond = zones[neighbor.zone];
    if (!own.form?.arches && !beyond.form?.arches) return undefined;

    const height = edgeOpeningHeight(context, side);
    const limit = Math.min(own.ceilingHeight, beyond.ceilingHeight, openingConfig.outdoorOpenHeight);
    const wanted = clamp((shape.end - shape.start) * 0.3, 0.4, 2.6);
    const up = clamp(limit - height - 0.25, 0, wanted);
    const down = clamp(Math.min(wanted - up, height - archConfig.lowestSpringing), 0, wanted);
    if (up + down < archConfig.smallestRise) return undefined;

    return { start: shape.start, end: shape.end, springing: height - down, crown: height + up };
};

/**
 * `point` moved in, where it lies past one, to just inside the face of the chunk's edge wall, so that a haze or a
 * glow spreading towards it stops at the wall rather than showing through it in the room beyond.
 */
export const insideEdgeWalls = (context: ChunkContext, [x, y, z]: Vec3): Vec3 => {
    const inner = worldConfig.wallHalfThickness + 0.02;
    const walled = (side: Side) => context.edgeKind(side) !== 'open';
    const keep = (value: number, low: Side, high: Side) =>
        Math.min(
            walled(high) ? context.size - inner : Number.POSITIVE_INFINITY,
            Math.max(walled(low) ? inner : Number.NEGATIVE_INFINITY, value),
        );
    return [keep(x, 'w', 'e'), y, keep(z, 'n', 's')];
};

/** How high the opening at `side` reaches at its highest, from the floor plane, its arch's crown included; 0 for a wall. */
export const edgeOpeningTop = (context: ChunkContext, side: Side): number =>
    context.edgeKind(side) === 'wall'
        ? 0
        : (edgeArch(context, side)?.crown ?? edgeOpeningLevel(context, side) + edgeOpeningHeight(context, side));

/** The doorway in the edge wall at `side`, if a door hangs in it, as its casing frames it. */
export const edgeDoorway = (context: ChunkContext, side: Side): CasedDoorway | undefined => {
    const span = openSpanOf(context.info.edges[side].shape);
    if (!span || context.edgeKind(side) !== 'door') return undefined;

    const level = edgeOpeningLevel(context, side);
    const height = edgeArch(context, side)?.springing ?? level + edgeOpeningHeight(context, side);
    return { side, span, level, height, top: edgeWallHeight(context, side) };
};

/** Keeps whoever climbs onto the sill of a window out of it, and lets them see through. */
const closePane = (context: ChunkContext, side: Side, [start, end]: Vec2): void => {
    const { axis, across } = edgeRunGeometry[side];
    const [x0, z0] = onAxis(axis, start, across[0]);
    const [x1, z1] = onAxis(axis, end, across[1]);
    context.addWallCollider({ x0, z0, x1, z1 }, true);
};

/** This chunk's half of the wall on `side`, with its opening, its windows and, for doors, a frame. */
export const buildEdgeWall = (context: ChunkContext, side: Side): void => {
    if (isAloftEdge(context, side) || (isSeafrontEdge(context, side) && !context.isOutdoor)) return;

    const span = openSpanOf(context.info.edges[side].shape);
    const arch = edgeArch(context, side);
    const level = edgeOpeningLevel(context, side);
    const height = arch?.springing ?? level + edgeOpeningHeight(context, side);
    const foot = edgeWallBottom(context, side);
    const jambRadius = edgeJambRadius(context, side);
    // Between two stretches of open ground the opening sits below the ground, which runs on through it.
    const groundThrough = !!context.info.ground && isLand(context.info.edges[side].neighbor.zone);
    const isOpenLand = groundThrough && context.edgeKind(side) === 'open';
    const windows = windowsThrough(context.info, side);
    buildWallRun(context, {
        ...edgeRunGeometry[side],
        along: [0, worldConfig.chunkSize],
        openings: [
            ...(span
                ? [
                      {
                          start: span[0],
                          end: span[1],
                          height,
                          // Where the ground dips lower still, no sill stands up out of it.
                          bottom: isOpenLand ? Math.min(level, foot) : level,
                          ...(arch ? { arch: { crown: arch.crown } } : {}),
                      },
                  ]
                : []),
            ...windows.map(({ span: [start, end], heights: [bottom, head] }) => ({ start, end, bottom, height: head })),
        ],
        height: edgeWallHeight(context, side),
        bottom: foot,
        finish: edgeFinish(context, side),
        ...(jambRadius > 0 ? { jambs: { radius: jambRadius, faces: [edgeRoomFace[side]] } } : {}),
    });
    for (const { span: across } of windows) closePane(context, side, across);
    buildWallBelowFloor(context, side, foot);
    if (span && Math.abs(level) > 0.05 && !groundThrough) {
        // The floor through the depth of a raised or sunk opening, between the neighbour's floor and the stair.
        const [a, b] = [
            wallFacePoint(side, span[0], 0, -worldConfig.wallHalfThickness),
            wallFacePoint(side, span[1], 0, 0),
        ];
        context.addFloorRegion(
            { x0: Math.min(a[0], b[0]), z0: Math.min(a[2], b[2]), x1: Math.max(a[0], b[0]), z1: Math.max(a[2], b[2]) },
            level,
        );
    }
    const doorway = edgeDoorway(context, side);
    if (doorway) addDoorCasing(context, doorway);
    addThreshold(context, side);
};
