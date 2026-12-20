import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import type { Quad } from '../quads';
import { insideEdgeWalls } from '../walls';
import { glowColorOf } from './lighting';

export type FanOptions = {
    radius: number;
    /** How far the light carries into the room. */
    reach: number;
    candela: number;
    /** The colour of the lamp behind it. */
    tone: 'warm' | 'cold';
    /** How far round its blades stand, in radians. */
    phase: number;
};

const add = (a: Vec3, b: Vec3, scale = 1): Vec3 => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];

const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

const normalize = (a: Vec3): Vec3 => {
    const length = Math.hypot(...a);
    return [a[0] / length, a[1] / length, a[2] / length];
};

/**
 * A fan's frame: its `axis`, and the `tangent` and `bitangent` across its face, as the spots shader works
 * them out from the axis. `at` is the point `u` along the tangent, `v` along the bitangent and `out` metres
 * along the axis from the fan's middle.
 */
type FanFrame = { axis: Vec3; tangent: Vec3; bitangent: Vec3; at: (u: number, v: number, out: number) => Vec3 };

const fanFrame = (center: Vec3, axis: Vec3): FanFrame => {
    const tangent = normalize(Math.abs(axis[1]) > 0.9 ? cross(axis, [1, 0, 0]) : cross(axis, [0, 1, 0]));
    const bitangent = cross(axis, tangent);
    return {
        axis,
        tangent,
        bitangent,
        at: (u, v, out) => add(add(add(center, tangent, u), bitangent, v), axis, out),
    };
};

/** A square steel housing standing proud of the wall round the face; returns the face's half width. */
const addHousing = (context: ChunkContext, { axis, tangent, bitangent, at }: FanFrame, radius: number): number => {
    const outer = radius * 1.18;
    const frame = radius * 0.16;
    const fronts: [number, number, number, number][] = [
        [-outer, -outer, outer, -outer + frame],
        [-outer, outer - frame, outer, outer],
        [-outer, -outer + frame, -outer + frame, outer - frame],
        [outer - frame, -outer + frame, outer, outer - frame],
    ];
    for (const [u0, v0, u1, v1] of fronts) {
        const front: Quad = [at(u0, v0, 0.12), at(u1, v0, 0.12), at(u1, v1, 0.12), at(u0, v1, 0.12)];
        context.mesh.quad('metalDark', front, axis);
    }
    const rims: [number, number, number, number, Vec3][] = [
        [-outer, -outer, outer, -outer, add([0, 0, 0], bitangent, -1)],
        [outer, outer, -outer, outer, bitangent],
        [-outer, outer, -outer, -outer, add([0, 0, 0], tangent, -1)],
        [outer, -outer, outer, outer, tangent],
    ];
    for (const [u0, v0, u1, v1, normal] of rims) {
        const rim: Quad = [at(u0, v0, 0.01), at(u1, v1, 0.01), at(u1, v1, 0.12), at(u0, v0, 0.12)];
        context.mesh.quad('metalDark', rim, normal);
    }
    return outer - frame;
};

/**
 * The guard in front of the blades: three rings and eight spokes of wire, a hub cap where they meet, and a
 * bolt at each corner of the housing.
 */
const addGuard = (context: ChunkContext, { at }: FanFrame, radius: number, half: number): void => {
    const { mesh } = context;
    const out = 0.108;
    const wire = radius * 0.012;
    const sides = mesh.segments(16, 8);
    for (const ring of [0.38, 0.68, 0.98]) {
        for (let step = 0; step < sides; step++) {
            const [a0, a1] = [step, step + 1].map((index) => (index / sides) * Math.PI * 2);
            const reach = radius * ring;
            mesh.tube(
                'metalDark',
                at(Math.cos(a0) * reach, Math.sin(a0) * reach, out),
                at(Math.cos(a1) * reach, Math.sin(a1) * reach, out),
                wire,
                4,
            );
        }
    }
    for (let spoke = 0; spoke < 8; spoke++) {
        const angle = (spoke / 8) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        mesh.tube(
            'metalDark',
            at(cos * radius * 0.1, sin * radius * 0.1, out),
            at(cos * radius * 0.98, sin * radius * 0.98, out),
            wire,
            4,
        );
    }
    mesh.tube('metalDark', at(0, 0, out - 0.04), at(0, 0, out + 0.025), radius * 0.1, mesh.segments(10, 6), true);
    mesh.tube('chrome', at(0, 0, out + 0.025), at(0, 0, out + 0.032), radius * 0.045, mesh.segments(8, 5), true);
    const corner = half + radius * 0.08;
    for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ])
        mesh.tube(
            'chrome',
            at(u * corner, v * corner, 0.12),
            at(u * corner, v * corner, 0.132),
            radius * 0.025,
            6,
            true,
        );
};

/** The glowing face, its texture coordinates turned by `phase` so its blades and their shadows agree. */
const addFace = (
    context: ChunkContext,
    { axis, at }: FanFrame,
    material: MaterialKey,
    { half, radius, phase }: { half: number; radius: number; phase: number },
): void => {
    const [cos, sin] = [Math.cos(phase), Math.sin(phase)];
    const uvOf = (u: number, v: number): Vec2 => {
        const [s, t] = [u / radius, v / radius];
        return [0.5 + 0.5 * (s * cos - t * sin), 0.5 + 0.5 * (s * sin + t * cos)];
    };
    const corners: Vec2[] = [
        [-half, -half],
        [half, -half],
        [half, half],
        [-half, half],
    ];
    const quad = corners.map(([u, v]) => at(u, v, 0.06)) as Quad;
    const uvs = corners.map(([u, v]) => uvOf(u, v)) as [Vec2, Vec2, Vec2, Vec2];
    context.mesh.quad(material, quad, axis, uvs);
};

/** The haze lit in front of the fan: a cone `length` long, widening from `radius` to `far` as the light does. */
const addHaze = (
    context: ChunkContext,
    { tangent, bitangent, at }: FanFrame,
    material: MaterialKey,
    [radius, far, length]: Vec3,
): void => {
    const segments = 20;
    // The haze spreads no further than the chunk's walls, flattening against them where it would pass through.
    const ring = (r: number, out: number, angle: number) =>
        insideEdgeWalls(context, at(Math.cos(angle) * r, Math.sin(angle) * r, out));
    const outward = (angle: number): Vec3 => add(add([0, 0, 0], tangent, Math.cos(angle)), bitangent, Math.sin(angle));
    for (let step = 0; step < segments; step++) {
        const [a0, a1] = [step, step + 1].map((index) => (index / segments) * Math.PI * 2);
        context.mesh.smoothQuad(
            material,
            [ring(far, length, a0), ring(far, length, a1), ring(radius, 0.08, a1), ring(radius, 0.08, a0)],
            [outward(a0), outward(a1), outward(a1), outward(a0)],
            [
                [0.5, 0],
                [0.5, 0],
                [0.5, 1],
                [0.5, 1],
            ],
        );
    }
};

/**
 * A ventilation fan set in a wall or ceiling at `center`, facing along the unit `axis`, with a lamp shining
 * through it from behind: its face glows between the turning blades, a hazy cone of light spreads from it,
 * and the blades' shadows sweep slowly round the floor and walls in front.
 */
export const addFan = (context: ChunkContext, center: Vec3, axis: Vec3, options: FanOptions): void => {
    const { radius, reach, candela, tone, phase } = options;
    const frame = fanFrame(center, axis);
    const half = addHousing(context, frame, radius);
    const face = tone === 'warm' ? 'fanFaceWarm' : 'fanFaceCold';
    addFace(context, frame, face, { half, radius, phase });
    addGuard(context, frame, radius, half);

    // The lamp stands this far behind the fan, which sets how wide its light spreads.
    const depth = radius * 1.05;
    const length = reach * 0.55;
    const haze = tone === 'warm' ? 'fanBeamWarm' : 'fanBeamCold';
    addHaze(context, frame, haze, [radius * 0.9, radius * (1 + length / depth) * 0.85, length]);

    // The light itself: thrown through the blades, and a soft glow over the room in front.
    const color = glowColorOf(face);
    context.addFanLight(center, axis, { radius, depth, reach, phase, color, candela });
    context.addLight(add(center, axis, 1.2), {
        color,
        candela: candela * 0.18,
        behavior: { kind: 'steady' },
        fill: true,
    });
};
