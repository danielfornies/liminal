import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';
import { polar } from './organic';

export type HelixOptions = {
    center: Vec2;
    /** The ramp's inside and outside radii. */
    radii: Vec2;
    /** Angle the ramp starts at, and how far it turns (its sign sets the direction). */
    startAngle: number;
    sweep: number;
    /** Floor height at the start and at the end. */
    from: number;
    to: number;
    thickness?: number;
    /** How much thicker it is at its outside, as a ledge of rock is where it leaves its wall. */
    haunch?: number;
    /** How far its inside edge wanders in towards the outside, at most, as a broken ledge's does. */
    ragged?: number;
    /**
     * How far out it can be walked on at an angle, where its outside is sunk in a wall. Ground over a floor that could be
     * walked on would drop whoever stepped on it through to that floor.
     */
    footing?: (angle: number) => number;
    material?: MaterialKey;
    sideMaterial?: MaterialKey;
};

/** The inside edge of a ragged helix `turned` radians along it. */
export const raggedInside = ({ radii, ragged = 0 }: Pick<HelixOptions, 'radii' | 'ragged'>, turned: number): number =>
    radii[0] + ragged * (0.5 + 0.28 * Math.sin(turned * 5.3) + 0.22 * Math.sin(turned * 11.7 + 1.3));

/** The unit normal of a face, by its first three corners. */
export const normalOf = ([a, b, c]: readonly Vec3[]): Vec3 => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n) || 1;
    return [n[0] / length, n[1] / length, n[2] / length];
};

/** Faces `normal` toward `toward`, flipping it if it points away. */
export const facing = (normal: Vec3, toward: Vec3): Vec3 =>
    normal[0] * toward[0] + normal[1] * toward[1] + normal[2] * toward[2] < 0
        ? [-normal[0], -normal[1], -normal[2]]
        : normal;

/** The stretches of a piece whose ground is laid apart, where a wall beside it comes and goes. */
const footedHalves: readonly Vec2[] = [
    [0, 0.5],
    [0.5, 1],
];

/**
 * A ramp winding round `center` as it climbs or falls, as in a car park's helix: a sloping band of
 * slab whose turns pass over one another. Each piece is walkable and stops whoever is below it once it
 * is too low to walk under.
 */
export const addHelixRamp = (context: ChunkContext, options: HelixOptions): void => {
    const { center, radii, startAngle, sweep, from, to } = options;
    const material = options.material ?? 'concrete';
    const sides = options.sideMaterial ?? material;
    const { thickness = 0.35, haunch = 0 } = options;
    const pieces = Math.max(4, Math.ceil(Math.abs(sweep) / (Math.PI / 14)));
    const inside = (piece: number) => raggedInside(options, (sweep * piece) / pieces);
    const at = (piece: number, radius: number, lift = 0): Vec3 => {
        const [x, z] = polar(center, startAngle + (sweep * piece) / pieces, radius);
        return [x, from + ((to - from) * piece) / pieces + lift, z];
    };
    /** The inside edge as it is drawn, straight from one end of a piece to the other. */
    const insideAt = (along: number) => {
        const piece = Math.min(pieces - 1, Math.floor(along));
        return inside(piece) + (inside(piece + 1) - inside(piece)) * (along - piece);
    };
    // The ground follows its wall as it slants. Cut off square, it would leave a gap wide enough to drop into.
    const { footing } = options;
    const footed = (start: number, end: number): Vec2 => {
        const [near, middle, far] = [start, (start + end) / 2, end].map((along) =>
            Math.min(radii[1], footing?.(startAngle + (sweep * along) / pieces) ?? radii[1]),
        );
        const over = Math.max(0, (near + far) / 2 - middle);
        return [near - over, far - over];
    };
    for (let piece = 0; piece < pieces; piece++) {
        const top: Quad = [
            at(piece, inside(piece)),
            at(piece, radii[1]),
            at(piece + 1, radii[1]),
            at(piece + 1, inside(piece + 1)),
        ];
        const bottom = top.map(
            ([x, y, z], corner): Vec3 => [x, y - thickness - (corner === 1 || corner === 2 ? haunch : 0), z],
        ) as Quad;
        const { mesh } = context;
        mesh.quad(material, top, facing(normalOf(top), [0, 1, 0]));
        mesh.quad(sides, bottom, facing(normalOf(bottom), [0, -1, 0]));
        for (const [a, b, radius] of [
            [0, 3, radii[0]],
            [1, 2, radii[1]],
        ] as const) {
            const edge: Quad = [top[a], top[b], bottom[b], bottom[a]];
            const [mx, , mz] = at(piece + 0.5, radius);
            const outward: Vec3 = [mx - center[0], 0, mz - center[1]];
            const sign = radius === radii[0] ? -1 : 1;
            mesh.quad(sides, edge, facing(normalOf(edge), [outward[0] * sign, 0, outward[2] * sign]));
        }
        for (const [start, end] of footing ? footedHalves : [[0, 1] satisfies Vec2]) {
            const [from, to] = [piece + start, piece + end];
            const [outFrom, outTo] = footing ? footed(from, to) : [radii[1], radii[1]];
            const floor: Quad = [at(from, insideAt(from)), at(from, outFrom), at(to, outTo), at(to, insideAt(to))];
            context.addFloorPolygon([...floor]);
            const low = Math.min(floor[0][1], floor[2][1]);
            const outline = floor.map(([x, , z]): Vec2 => [x, z]);
            context.addPolygonCollider(outline, { bottom: low - thickness - haunch, top: low - 0.02 });
        }
    }
};

export type FlightOptions = {
    /** The flight's middle line, from its high end to its low one, and half the width across it. */
    from: Vec2;
    to: Vec2;
    halfWidth: number;
    /** Floor height at each end; equal heights make a landing. */
    heights: Vec2;
    thickness?: number;
    material?: MaterialKey;
};

/**
 * A straight sloping band of slab, a ramp of a car park's switchback or square spiral. It is cut into pieces
 * a couple of metres long, each walkable and stopping whoever is below it once it is too low to walk under.
 */
export const addRampFlight = (context: ChunkContext, options: FlightOptions): void => {
    const { from, to, halfWidth, heights } = options;
    const material = options.material ?? 'concrete';
    const thickness = options.thickness ?? 0.35;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const pieces = Math.max(1, Math.ceil(length / 2));
    const at = (piece: number, side: number, lift = 0): Vec3 => {
        const t = piece / pieces;
        return [
            from[0] + (to[0] - from[0]) * t - uz * halfWidth * side,
            heights[0] + (heights[1] - heights[0]) * t + lift,
            from[1] + (to[1] - from[1]) * t + ux * halfWidth * side,
        ];
    };
    const { mesh } = context;
    for (let piece = 0; piece < pieces; piece++) {
        const top: Quad = [at(piece, -1), at(piece, 1), at(piece + 1, 1), at(piece + 1, -1)];
        const bottom = top.map(([x, y, z]): Vec3 => [x, y - thickness, z]) as Quad;
        mesh.quad(material, top, facing(normalOf(top), [0, 1, 0]));
        mesh.quad(material, bottom, facing(normalOf(bottom), [0, -1, 0]));
        for (const [a, b, side] of [
            [0, 3, -1],
            [1, 2, 1],
        ] as const) {
            const edge: Quad = [top[a], top[b], bottom[b], bottom[a]];
            mesh.quad(material, edge, facing(normalOf(edge), [-uz * side, 0, ux * side]));
        }
        mesh.quad(
            material,
            [top[0], top[1], bottom[1], bottom[0]],
            facing(normalOf([top[0], top[1], bottom[1]]), [-ux, 0, -uz]),
        );
        mesh.quad(
            material,
            [top[3], top[2], bottom[2], bottom[3]],
            facing(normalOf([top[3], top[2], bottom[2]]), [ux, 0, uz]),
        );
        context.addFloorPolygon(top);
        const low = Math.min(top[0][1], top[2][1]);
        context.addPolygonCollider(
            top.map(([x, , z]): Vec2 => [x, z]),
            { bottom: low - thickness, top: low - 0.02 },
        );
    }
};
