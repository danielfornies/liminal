import { roomShapes, type ShapeForm, type ZoneShape } from '../../design/roomShapes';
import { worldConfig } from '../../design/worldConfig';
import { boundsOf } from '../../shared/geometry';
import { hash, SeededRandom } from '../../shared/random';
import { expandRect, rectContains, rectsOverlap } from '../../shared/rect';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import { borderOf } from '../borderOf';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf } from '../edgeFrame';
import { signedArea } from '../MeshBatcher';
import { type Corner, cornerLayout, corners, wallAt } from '../perimeter';
import { isHall } from '../softening';

/**
 * Takes a hall out of its square: masses of its own walls stand in its corners and along its sides, floor to ceiling,
 * each cut as its place would cut it (`design/roomShapes.ts`). The halls of one place are round tanks, those of another
 * stepped or canted or rough hewn, so nobody can tell the squares they are laid on.
 *
 * A mass stands only on free floor, and leaves a walk of `walkMeters` clear in front of it, so it never closes a way.
 */

const { chunkSize: size, wallHalfThickness: half } = worldConfig;

/** The clear floor left between a mass and whatever stands before it. */
const walkMeters = 1.1;

/** Clear wall left between a mass and an opening: room for the casing, and for the leaf of a door to lie open. */
const openingClearance = 0.9;

/**
 * How much of its place's reach a mass in a corner is tried at, largest first: past it where the hall stands empty, so that
 * a bare hall is all shape, and less where something stands close.
 */
const cornerScales = [1.4, 1, 0.75, 0.55] as const;

/** The furthest a corner's mass reaches along a wall: short of the middle, which is where ways are cut. */
const furthestReach = 6.9;

/** Less than this out from the wall, or along it, a mass reads as a mistake rather than as a shape. */
const least = { reach: 0.9, length: 2.4 } as const;

/** An outline in a mass's own frame: `[along, out]` metres from its corner, or along its wall and out from it. */
type Outline = { points: Vec2[]; smooth: boolean };

/** The quarter circle from `(reach, 0)` to `(0, reach)`, hollow towards the room or swelling into it. */
const quarter = ([along, out]: Vec2, isHollow: boolean, segments: number): Vec2[] =>
    Array.from({ length: segments + 1 }, (_, index): Vec2 => {
        const angle = (Math.PI / 2) * (index / segments);
        return isHollow
            ? [along * (1 - Math.sin(angle)), out * (1 - Math.cos(angle))]
            : [along * Math.cos(angle), out * Math.sin(angle)];
    });

/** `points` pushed about by up to `by` metres, all but the two that meet the walls: rock, or old plaster. */
const roughened = (points: readonly Vec2[], by: number, random: SeededRandom): Vec2[] =>
    points.map(
        ([along, out], index): Vec2 =>
            index === 0 || index === points.length - 1
                ? [along, out]
                : [Math.max(0.1, along + random.range(-by, by)), Math.max(0.1, out + random.range(-by, by))],
    );

/** What a mass is cut from: how far it goes along the wall and out from it, a stream of its own, and how finely it curves. */
type Cut = { along: number; out: number; random: SeededRandom; segments: number };

const sharp = (...points: Vec2[]): Outline => ({ points, smooth: false });
const smooth = (points: Vec2[]): Outline => ({ points, smooth: true });

/** Setbacks going up from the wall over `steps`, each `run` along and `rise` out. */
const setbacks = (steps: number, run: number, rise: number): Vec2[] =>
    Array.from({ length: steps }, (_, step): Vec2[] => [
        [run * step, rise * (step + 1)],
        [run * (step + 1), rise * (step + 1)],
    ]).flat();

/** A swelling that turns over on itself halfway round, so the corner is never quite found. */
const wornCorner = ({ along, out, segments }: Cut): Outline =>
    smooth(
        quarter([along, out], true, segments).map(([x, z], index): Vec2 => {
            const t = index / segments;
            const swell = 0.16 * Math.sin(Math.PI * 2 * t) * Math.sin(Math.PI * t);
            return [x * (1 + swell), z * (1 - swell)];
        }),
    );

/** The outline of a mass in a corner, from one wall to the other, `along` the first and `out` along the second. */
const cornerCuts: Record<ShapeForm, (cut: Cut) => Outline> = {
    round: ({ along, out, segments }) => smooth(quarter([along, out], true, segments)),
    drum: ({ along, out, segments }) => smooth(quarter([along, out], false, segments)),
    canted: ({ along, out }) => sharp([along, 0], [0, out]),
    faceted: ({ along, out, random }) =>
        sharp([along, 0], [along * random.range(0.28, 0.42), out * random.range(0.28, 0.42)], [0, out]),
    stepped: ({ along, out }) =>
        sharp([along, 0], ...setbacks(4, along / 4, out / 4).map(([across, back]): Vec2 => [along - across, back])),
    block: ({ along, out }) => sharp([along, 0], [along, out], [0, out]),
    hewn: ({ along, out, random }) => sharp(...roughened(quarter([along, out], true, 7), 0.28, random)),
    wave: wornCorner,
    niches: wornCorner,
    saw: ({ along, out }) =>
        sharp([along, 0], [along * 0.72, out * 0.1], [along * 0.66, out * 0.52], [along * 0.2, out * 0.6], [0, out]),
};

/** Points along `along` metres of a wall, `count` lengths of it, each as far out as `outAt` says by its share of the way. */
const across = (along: number, count: number, outAt: (share: number) => number): Vec2[] =>
    Array.from({ length: count + 1 }, (_, index): Vec2 => [(along * index) / count, outAt(index / count)]);

/** The least of a wall's thickness left behind a niche, and the breadth of the piers between two, in metres. */
const nicheConfig = { behind: 0.12, pier: 0.45, width: 1.85 } as const;

/** A thickness of wall with round-headed recesses let into it, as many as there is room for. */
const nichedWall = ({ along, out, segments }: Cut): Outline => {
    const { behind, pier, width: usual } = nicheConfig;
    const count = Math.max(1, Math.round((along - pier) / (usual + pier)));
    const width = (along - pier * (count + 1)) / count;
    const deep = Math.min(out - behind, width / 2);
    const niches = Array.from({ length: count }, (_, niche) =>
        Array.from({ length: segments + 1 }, (_, step): Vec2 => {
            const angle = Math.PI * (step / segments);
            return [pier + niche * (width + pier) + (width / 2) * (1 - Math.cos(angle)), out - deep * Math.sin(angle)];
        }),
    );
    return sharp([0, 0], [0, out], ...niches.flat(), [along, out], [along, 0]);
};

/** A bay whose ends come back to the wall on the slant. */
const cantedBay = ({ along, out }: Cut): Outline => {
    const cant = Math.min(out, along * 0.3);
    return sharp([0, 0], [cant, out], [along - cant, out], [along, 0]);
};

/** Teeth that all lean one way, each a long slant and a short return. */
const sawTeeth = ({ along, out }: Cut): Outline => {
    const count = Math.max(1, Math.round(along / 2.1));
    const tooth = along / count;
    const teeth = Array.from({ length: count }, (_, index): Vec2[] => [
        [tooth * (index + 0.8), out],
        [tooth * (index + 1), index === count - 1 ? 0 : out * 0.12],
    ]);
    return sharp([0, 0], ...teeth.flat());
};

/** The outline of a mass along `along` metres of a wall, standing up to `out` from it. */
const wallCuts: Record<ShapeForm, (cut: Cut) => Outline> = {
    round: nichedWall,
    niches: nichedWall,
    drum: ({ along, out, segments }) =>
        smooth(across(along, segments * 2, (share) => out * Math.sqrt(Math.max(0, 1 - (2 * share - 1) ** 2)))),
    wave: ({ along, out, random, segments }) => {
        const lean = random.range(-0.35, 0.35);
        const swell = (share: number) => Math.sin(Math.PI * share) ** 2 * (1 + lean * Math.cos(Math.PI * share));
        return smooth(across(along, segments * 2, (share) => out * swell(share)));
    },
    canted: cantedBay,
    faceted: cantedBay,
    stepped: ({ along, out }) => {
        const up = setbacks(3, Math.min(0.55, along / 7), out / 3).slice(0, -1);
        const down = up.map(([x, z]): Vec2 => [along - x, z]).reverse();
        return sharp([0, 0], ...up, ...down, [along, 0]);
    },
    block: ({ along, out }) => sharp([0, 0], [0, out], [along, out], [along, 0]),
    hewn: ({ along, out, random }) => {
        const face = across(
            along,
            Math.max(5, Math.round(along / 0.7)),
            (share) => out * Math.sin(Math.PI * share) ** 0.6,
        );
        return sharp(...roughened(face, 0.22, random));
    },
    saw: sawTeeth,
};

/** From a wall's own `[along, out]` to the chunk's floor. */
const onWall = (side: Side, [along, out]: Vec2): Vec2 => {
    switch (side) {
        case 'n':
            return [along, half + out];
        case 's':
            return [along, size - half - out];
        case 'w':
            return [half + out, along];
        case 'e':
            return [size - half - out, along];
    }
};

/** From a corner's own frame, along its two walls, to the chunk's floor. */
const inCorner = (corner: Corner, [along, out]: Vec2): Vec2 => {
    const { point, diagonal } = cornerLayout[corner];
    return [point[0] + diagonal[0] * along, point[1] + diagonal[1] * out];
};

/** Whether a mass over `bounds` stands on free floor, hides no lamp and leaves a walk before it. */
const standsFree = (context: ChunkContext, bounds: Rect): boolean => {
    const inner: Rect = { x0: half, z0: half, x1: size - half, z1: size - half };
    const walk = expandRect(bounds, walkMeters);
    const seen: Rect = {
        x0: Math.max(inner.x0, walk.x0),
        z0: Math.max(inner.z0, walk.z0),
        x1: Math.min(inner.x1, walk.x1),
        z1: Math.min(inner.z1, walk.z1),
    };
    const free = { borderMargin: 0, ignoreCorners: true };
    if (!context.placement.isFree(bounds, free) || !context.isClear(seen) || !context.clearOfStairs(seen)) return false;
    if (context.keptClear.some((rect) => rectsOverlap(rect, bounds))) return false;

    const lit = expandRect(bounds, 0.45);
    return !context.lights.some(({ position: [x, , z] }) => rectContains(lit, [x, z]));
};

/** Builds a mass whose face runs along `path` from wall to wall, closed behind it by the walls' `backs`. */
const raiseMass = (context: ChunkContext, path: readonly Vec2[], backs: readonly Vec2[], isSmooth: boolean): void => {
    const solid = [...path, ...backs];
    const { wallLower, wallUpper } = context.info.zone.materials;
    const { wainscotHeight: wainscot } = context.info.zone;
    const top = context.ceilingHeight;
    const facing = signedArea(solid) > 0 ? -1 : 1;
    const courses: [typeof wallLower, Vec2][] =
        wainscot <= 0
            ? [[wallUpper, [0, top]]]
            : wainscot >= top
              ? [[wallLower, [0, top]]]
              : [
                    [wallLower, [0, wainscot]],
                    [wallUpper, [wainscot, top]],
                ];
    for (const [material, heights] of courses) context.mesh.wall(material, path, heights, facing, { smooth: isSmooth });
    context.placement.reserve(boundsOf(solid));
    context.addPolygonCollider(solid, { bottom: 0, top });
};

/** Whether nothing hangs on the wall at `side` between `from` and `to` metres along it. */
const isBare = (context: ChunkContext, side: Side, [from, to]: Vec2): boolean =>
    !context.mountsOn(side).some(({ along }) => along[0] < to && along[1] > from);

/** How far along the wall at `side` a mass may reach from its lower end, or its upper one, before the opening in it. */
const reachAlong = (context: ChunkContext, side: Side, fromStart: boolean): number => {
    const span = openSpanOf(context.info.edges[side].shape);
    if (!span) return size;
    return (fromStart ? span[0] : size - span[1]) - openingClearance - half;
};

/** Shapes the corner, over as much of its place's reach as there is room for. */
const shapeCorner = (context: ChunkContext, corner: Corner, shape: ZoneShape, random: SeededRandom): void => {
    const { sides: beside, atStart } = cornerLayout[corner];
    if (!shape.corners || !random.chance(shape.corners.odds)) return;

    const form = random.weighted(shape.corners.forms);
    const wanted: Vec2 = [random.range(...shape.corners.reach), random.range(...shape.corners.reach)];
    const isEven = form === 'round' || form === 'drum';
    const stream = random.integer(0, 1 << 30);
    if (!beside.every((side) => wallAt(context.info, side) && !borderOf(context, side))) return;

    // The first of a corner's walls runs along x at the north and south, and along z at the west and east.
    const [first, second] = beside.map((side, index) => ({ side, most: reachAlong(context, side, atStart[index]) }));
    const [alongX, alongZ] = first.side === 'n' || first.side === 's' ? [first, second] : [second, first];
    for (const scale of cornerScales) {
        const reach: Vec2 = [
            Math.min(wanted[0] * scale, alongX.most, furthestReach),
            Math.min(wanted[1] * scale, alongZ.most, furthestReach),
        ];
        if (isEven) reach.fill(Math.min(...reach));
        if (Math.min(...reach) < least.reach) return;

        const segments = context.mesh.segments(Math.max(6, Math.round(Math.max(...reach) * 4)), 4);
        const cut = new SeededRandom(hash(stream, 'corner'));
        const outline = cornerCuts[form]({ along: reach[0], out: reach[1], random: cut, segments });
        const path = outline.points.map((point) => inCorner(corner, point));
        const back = cornerLayout[corner].point;
        const wallOf = (side: Side, metres: number): Vec2 =>
            cornerLayout[corner].atStart[beside.indexOf(side)] ? [0, metres] : [size - metres, size];
        if (
            !isBare(context, alongX.side, wallOf(alongX.side, reach[0])) ||
            !isBare(context, alongZ.side, wallOf(alongZ.side, reach[1]))
        )
            continue;
        if (!standsFree(context, boundsOf([...path, back]))) continue;

        raiseMass(context, path, [back], outline.smooth);
        return;
    }
};

/** Shapes one stretch of the wall at `side`, wherever along it a mass as long as its place's stands free. */
const shapeWall = (context: ChunkContext, side: Side, shape: ZoneShape, random: SeededRandom): void => {
    if (!shape.walls || !random.chance(shape.walls.odds)) return;

    const form = random.weighted(shape.walls.forms);
    const [length, depth] = [random.range(...shape.walls.length), random.range(...shape.walls.depth)];
    const along = random.range(0, 1);
    const stream = random.integer(0, 1 << 30);
    if (!wallAt(context.info, side) || borderOf(context, side)) return;

    const span = openSpanOf(context.info.edges[side].shape);
    for (const scale of [1, 0.7, 0.5]) {
        const long = length * scale;
        if (long < least.length) return;

        for (let attempt = 0; attempt < 5; attempt++) {
            const start = half + ((along + attempt * 0.618) % 1) * (size - 2 * half - long);
            const end = start + long;
            if (span && start < span[1] + openingClearance && end > span[0] - openingClearance) continue;
            if (!isBare(context, side, [start, end])) continue;

            const segments = context.mesh.segments(Math.max(6, Math.round(long * 1.6)), 4);
            const outline = wallCuts[form]({
                along: long,
                out: depth,
                random: new SeededRandom(hash(stream, 'wall')),
                segments,
            });
            const path = outline.points.map(([x, out]) => onWall(side, [start + x, Math.max(0, out)]));
            if (!standsFree(context, boundsOf(path))) continue;

            raiseMass(context, path, [], outline.smooth);
            return;
        }
    }
};

/** Takes the room out of its square, where its place has a shape of its own and the room is one hall. */
export const shapeRoom = (context: ChunkContext): void => {
    const { record, coordinates, worldSeed } = context.info;
    const shape = roomShapes[record.zone];
    if (!record.shaped || !shape || record.flood || !isHall(context)) return;

    const random = new SeededRandom(hash(worldSeed, coordinates.x, coordinates.z, 'shape'));
    for (const corner of corners) shapeCorner(context, corner, shape, random);
    for (const side of sides) shapeWall(context, side, shape, random);
};
