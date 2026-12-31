import type { MaterialKey } from '../../materials/materialCatalog';
import { polar } from '../../shared/geometry';
import { middleOfSpan, turnTo } from '../../shared/math';
import { unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf, wallFaceNormal } from '../edgeFrame';
import { edgeOpeningHeight } from '../walls';
import { addPathWall, arcPath, type PathWallOptions } from './organic';

/** Points round a whole circle, without repeating the first. */
export const circlePoints = (center: Vec2, radius: number, segments: number): Vec2[] =>
    arcPath(center, radius, 0, Math.PI * 2, segments).slice(0, -1);

export type RoundRoomOptions = {
    radius: number;
    /** A regular polygon of this many sides in place of a circle: `radius` to its corners, a face squarely to each edge. */
    sides?: number;
    /** Where the round wall stops: under a dome, or at the ceiling. */
    height: number;
    thickness?: number;
    material?: MaterialKey;
    /** The finish of the room's inside face, when it differs. */
    inner?: MaterialKey;
    wainscot?: PathWallOptions['wainscot'];
};

/** A gap in a round room's wall: the angles it spans and how high it reaches. */
export type RoundRoomGap = { side: Side; from: number; to: number; height: number };

/** Whether `angle` falls within `margin` radians of one of a round room's `gaps`, however the angles wrap. */
export const inGap = (gaps: readonly RoundRoomGap[], angle: number, margin: number): boolean =>
    gaps.some(({ from, to }) => Math.abs(turnTo(middleOfSpan([from, to]), angle)) <= (to - from) / 2 + margin);

/** How far outside the polygon of `sides` faces and `apothem`, set squarely to the axes about `centre`, `point` lies. */
const outsidePolygon = (point: Vec2, centre: Vec2, sides: number, apothem: number): number => {
    let farthest = Number.NEGATIVE_INFINITY;
    for (let face = 0; face < sides; face++) {
        const angle = (face / sides) * Math.PI * 2;
        const reach = (point[0] - centre[0]) * Math.cos(angle) + (point[1] - centre[1]) * Math.sin(angle);
        farthest = Math.max(farthest, reach);
    }
    return farthest - apothem;
};

/** The point of a round room's wall at `angle` about its middle: on the circle, or on the polygon in its place. */
const wallPoint = (centre: Vec2, options: RoundRoomOptions, angle: number): Vec2 => {
    let radius = options.radius;
    if (options.sides) {
        const step = (Math.PI * 2) / options.sides;
        const face = Math.round(angle / step) * step;
        radius = (options.radius * Math.cos(step / 2)) / Math.cos(angle - face);
    }
    return polar(centre, angle, radius);
};

/** The angle of the point on the wall reached by walking in from `side` at `along`. */
const angleAt = (context: ChunkContext, side: Side, along: number, options: RoundRoomOptions): number => {
    const middle = context.size / 2;
    const [nx, , nz] = wallFaceNormal(side);
    const offset = along - middle;
    const at = (depth: number): Vec2 =>
        nx ? [middle - nx * depth, middle + offset] : [middle + offset, middle - nz * depth];
    if (options.sides) {
        const apothem = options.radius * Math.cos(Math.PI / options.sides);
        let [near, far]: Vec2 = [0, context.size];
        for (let refine = 0; refine < 30; refine++) {
            const halfway = (near + far) / 2;
            if (outsidePolygon(at(halfway), [middle, middle], options.sides, apothem) < 0) near = halfway;
            else far = halfway;
        }
        const [x, z] = at(near);
        return Math.atan2(z - middle, x - middle);
    }
    const depth = Math.sqrt(Math.max(0, options.radius * options.radius - offset * offset));
    const [x, z] = at(depth);
    return Math.atan2(z - middle, x - middle);
};

/** How far in from its edge an opening may reach toward a corner: doors as far as they must, wider gaps to the diagonal. */
const reachOf = (context: ChunkContext, side: Side, radius: number): Vec2 => {
    const middle = context.size / 2;
    const shape = context.info.edges[side].shape;
    const margin = shape.kind === 'door' ? radius - 0.75 : radius * Math.SQRT1_2 - 0.4;
    return [middle - margin, middle + margin];
};

/** Gaps that overlap, merged into one that stays as low as the lower of them. */
const mergeGaps = (gaps: readonly RoundRoomGap[]): RoundRoomGap[] => {
    const merged: RoundRoomGap[] = [];
    for (const gap of [...gaps].sort((a, b) => a.from - b.from)) {
        const last = merged[merged.length - 1];
        if (last && gap.from <= last.to) {
            last.to = Math.max(last.to, gap.to);
            last.height = Math.min(last.height, gap.height);
        } else {
            merged.push({ ...gap });
        }
    }
    const [first, last] = [merged[0], merged[merged.length - 1]];
    if (merged.length > 1 && last.to - Math.PI * 2 >= first.from) {
        first.from = last.from - Math.PI * 2;
        first.height = Math.min(first.height, last.height);
        merged.pop();
    }
    return merged;
};

/**
 * A round room filling the chunk: a curved wall around its middle with a gap facing every opening of the
 * chunk, low enough to walk through. The corners behind the curve stay open nooks, reached through the
 * openings that lead into them. Returns the gaps, for whatever stands in them.
 */
export const addRoundRoom = (context: ChunkContext, options: RoundRoomOptions): RoundRoomGap[] => {
    const { radius } = options;
    const gaps: RoundRoomGap[] = [];
    for (const side of sides) {
        const span = openSpanOf(context.info.edges[side].shape);
        if (!span) continue;
        const reach = reachOf(context, side, radius);
        const clamped: Vec2 = [Math.max(span[0], reach[0]), Math.min(span[1], reach[1])];
        if (clamped[1] - clamped[0] < 1) continue;
        const height = Math.min(edgeOpeningHeight(context, side), options.height - 0.4);
        const [first, second] = clamped.map((along) => angleAt(context, side, along, options));
        const turn = Math.atan2(Math.sin(second - first), Math.cos(second - first));
        gaps.push({ side, from: Math.min(first, first + turn), to: Math.max(first, first + turn), height });
    }
    const merged = mergeGaps(gaps);
    addCurvedWall(context, merged, options);
    return merged;
};

/**
 * Takes away the chunk's flat ceiling over a round room, for a dome to close it, and ceils only the four
 * corners outside the circle of `radius`, at `height`, in `material`.
 */
export const openCeilingOverCircle = (
    context: ChunkContext,
    radius: number,
    height: number,
    material: MaterialKey = 'plaster',
): void => {
    const { size } = context;
    const middle = size / 2;
    context.ceilingHoles.push({ x0: 0, z0: 0, x1: size, z1: size });
    const center: Vec2 = [middle, middle];
    const toEdge = ([x, z]: Vec2): Vec2 => [
        middle + Math.sign(Math.round((x - middle) * 4) / 4) * middle,
        middle + Math.sign(Math.round((z - middle) * 4) / 4) * middle,
    ];
    for (let quarter = 0; quarter < 4; quarter++) {
        const from = (quarter * Math.PI) / 2;
        const arc = arcPath(center, radius, from, from + Math.PI / 2, 12);
        const diagonal = from + Math.PI / 4;
        const corner = toEdge([middle + Math.cos(diagonal), middle + Math.sin(diagonal)]);
        context.mesh.polygon(material, [...arc, toEdge(arc[arc.length - 1]), corner, toEdge(arc[0])], height, 'down');
    }
};

/** The round wall: full height between the gaps, and only above the opening over each gap. */
const addCurvedWall = (context: ChunkContext, gaps: readonly RoundRoomGap[], options: RoundRoomOptions): void => {
    const middle = context.size / 2;
    const center: Vec2 = [middle, middle];
    const material = options.material ?? context.info.zone.materials.wallUpper;
    const wall: PathWallOptions = {
        height: options.height,
        thickness: options.thickness ?? 0.4,
        material,
        leftMaterial: options.inner ?? material,
        wainscot: options.wainscot,
        smooth: true,
    };
    const arcOf = (from: number, to: number): Vec2[] => {
        if (!options.sides)
            return arcPath(center, options.radius, from, to, Math.max(2, Math.ceil((to - from) / (Math.PI / 24))));

        const step = (Math.PI * 2) / options.sides;
        const corners: number[] = [];
        for (let corner = Math.ceil((from - step / 2) / step); (corner + 0.5) * step < to; corner++)
            if ((corner + 0.5) * step > from + 1e-6) corners.push((corner + 0.5) * step);
        return [from, ...corners, to].map((angle) => wallPoint(center, options, angle));
    };
    const sorted = [...gaps].sort((a, b) => a.from - b.from);
    if (!sorted.length) {
        addPathWall(context, arcOf(0, Math.PI * 2), { ...wall, closed: false });
        return;
    }
    for (let i = 0; i < sorted.length; i++) {
        const gap = sorted[i];
        const next = sorted[(i + 1) % sorted.length];
        const nextFrom = i === sorted.length - 1 ? next.from + Math.PI * 2 : next.from;
        if (nextFrom - gap.to > 0.01) addPathWall(context, arcOf(gap.to, nextFrom), wall);
        addPathWall(context, arcOf(gap.from, gap.to), { ...wall, bottom: gap.height });
    }
};

export type DomeOptions = {
    oculus?: number;
    material?: MaterialKey;
    rings?: number;
    /** The material is one picture laid once over the whole dome, its middle at the crown. */
    isPicture?: boolean;
};

/**
 * A dome seen from inside: springing from a circle of `radius` at `spring`, rising `rise` to a round
 * oculus (or closing over the top), with a short collar above the oculus up to `collarTop`.
 */
export const addDome = (
    context: ChunkContext,
    center: Vec2,
    radius: number,
    [spring, rise]: Vec2,
    options: DomeOptions & { collarTop?: number } = {},
): void => {
    const material = options.material ?? 'plaster';
    const oculus = options.oculus ?? 0;
    const rings = options.rings ?? 9;
    const around = context.mesh.segments(40, 12);
    const top = Math.acos(Math.min(1, oculus / radius));
    const point = (ring: number, step: number): Vec3 => {
        const phi = (ring / rings) * top;
        const theta = (step / around) * Math.PI * 2;
        const r = radius * Math.cos(phi);
        return [center[0] + Math.cos(theta) * r, spring + rise * Math.sin(phi), center[1] + Math.sin(theta) * r];
    };
    const pictured = (ring: number, step: number): Vec2 => {
        const reach = 0.5 * (1 - ((ring / rings) * top) / (Math.PI / 2));
        const theta = (step / around) * Math.PI * 2;
        return polar([0.5, 0.5], theta, reach);
    };
    for (let ring = 0; ring < rings; ring++) {
        for (let step = 0; step < around; step++) {
            const corners: [Vec3, Vec3, Vec3, Vec3] = [
                point(ring, step),
                point(ring, step + 1),
                point(ring + 1, step + 1),
                point(ring + 1, step),
            ];
            const [mx, my, mz] = [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis], 0) / 4);
            const inward: Vec3 = [
                -(mx - center[0]) / radius ** 2,
                -(my - spring) / rise ** 2,
                -(mz - center[1]) / radius ** 2,
            ];
            context.mesh.quad(
                material,
                corners,
                unit(inward),
                options.isPicture
                    ? [
                          pictured(ring, step),
                          pictured(ring, step + 1),
                          pictured(ring + 1, step + 1),
                          pictured(ring + 1, step),
                      ]
                    : undefined,
            );
        }
    }
    if (oculus > 0 && options.collarTop !== undefined)
        context.mesh.ring(
            material,
            center,
            oculus,
            [spring + rise * Math.sin(top) - 0.02, options.collarTop],
            'inward',
        );
};

/**
 * Ribs rising up a dome seen from inside, `meridians` of them from its foot to the oculus, and `hoops` rings
 * round it between, standing a little proud of the surface. The dome is the one {@link addDome} draws.
 */
export const addDomeRibs = (
    context: ChunkContext,
    center: Vec2,
    radius: number,
    [spring, rise]: Vec2,
    options: { oculus: number; meridians: number; hoops: number; material: MaterialKey },
): void => {
    const top = Math.acos(Math.min(1, options.oculus / radius));
    const rings = 8;
    const onDome = (phi: number, theta: number): Vec3 => {
        const r = (radius - 0.04) * Math.cos(phi);
        return [
            center[0] + Math.cos(theta) * r,
            spring + (rise - 0.04) * Math.sin(phi),
            center[1] + Math.sin(theta) * r,
        ];
    };
    for (let meridian = 0; meridian < options.meridians; meridian++) {
        const theta = (meridian / options.meridians) * Math.PI * 2;
        for (let ring = 0; ring < rings; ring++)
            context.mesh.tube(
                options.material,
                onDome((ring / rings) * top, theta),
                onDome(((ring + 1) / rings) * top, theta),
                0.07,
                5,
            );
    }
    for (let hoop = 1; hoop <= options.hoops; hoop++) {
        const phi = (hoop / (options.hoops + 1)) * top;
        context.mesh.torus(
            options.material,
            [center[0], spring + (rise - 0.04) * Math.sin(phi), center[1]],
            (radius - 0.04) * Math.cos(phi),
            0.08,
            { axis: 'y' },
        );
    }
};

/**
 * One curved step of a round theatre: solid from the floor to `height` between the radii `[inner, outer]`, over
 * the quarter about `middle`, its ends square to the ways of half width `way` that run between the quarters.
 */
export const addRoundTier = (
    context: ChunkContext,
    center: Vec2,
    [inner, outer]: Vec2,
    middle: number,
    options: { way: number; height: number; material: MaterialKey; riser?: MaterialKey },
): void => {
    const arcAt = (radius: number): Vec2[] => {
        const half = Math.PI / 4 - Math.asin(options.way / radius);
        return arcPath(center, radius, middle - half, middle + half, 10);
    };
    const [near, far] = [arcAt(inner), arcAt(outer)];
    context.mesh.prism(options.material, [...near, ...far.reverse()], [0, options.height], {
        hidden: ['bottom'],
        sides: options.riser,
    });
    far.reverse();
    for (let step = 0; step < near.length - 1; step++)
        context.addFloorPolygon(
            [near[step], far[step], far[step + 1], near[step + 1]].map(([x, z]): Vec3 => [x, options.height, z]),
        );
};
