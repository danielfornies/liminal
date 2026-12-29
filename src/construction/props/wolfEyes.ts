import type { MaterialKey } from '../../materials/materialCatalog';
import { cross, minus, plus, times, unit } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';
import type { BeastEye } from './beastPieces';

/**
 * The lit eyes of a wolf: not lamps but eyes, long and narrow under a scowl, their inner corners drawn down to the nose
 * and their outer ones up to the temples. They have no pupil and no iris, only the burning, hottest down the middle.
 */

/** An eye, and the way to the temple beside it as a unit vector. */
export type WolfEye = BeastEye & { toTemple: Vec3 };

/** How long an eye is from its middle to a corner, in metres. */
export const wolfEyeLong = 0.0205;

/** Its lids, in lengths of `wolfEyeLong`: how far towards the temple and how far up, from the inner corner over the top and back. */
const lids: readonly Vec2[] = [
    [-0.96, -0.52],
    [-0.62, -0.21],
    [-0.31, -0.01],
    [0, 0.14],
    [0.38, 0.28],
    [0.8, 0.43],
    [1.34, 0.6],
    [1, 0.27],
    [0.68, 0.05],
    [0.34, -0.13],
    [0, -0.28],
    [-0.28, -0.38],
    [-0.56, -0.46],
];
/** The middle of it, and how steeply it slants up to the temple. */
const [middle, slant] = [[0.12, -0.05] as Vec2, 0.44];
/** How much of its length and height its hot heart fills, and the embers round that. */
const fills = { heart: [0.7, 0.3], embers: [0.86, 0.64] } as const satisfies Record<string, Vec2>;
/** How far the ball of it stands out in its middle. */
const bulge = 0.2;

/** What an eye is drawn in: the hot heart of it, the embers round that, and the rim that has all but gone out. */
export const wolfEyeParts = ['heart', 'embers', 'rim'] as const;
export type WolfEyePart = (typeof wolfEyeParts)[number];

/** The triangles of each part of an eye, in metres: x to its temple, y up and z the way it looks. */
export const wolfEyeTriangles = (): Record<WolfEyePart, [Vec3, Vec3, Vec3][]> => {
    const point = ([x, y]: Vec2, out: number): Vec3 => times([x, y, out * bulge], wolfEyeLong);
    const lying = ([long, high]: Vec2, out: number): Vec3[] =>
        lids.map(([x, y]) => {
            const along = x - middle[0];
            const over = y - middle[1] - along * slant;
            return point([middle[0] + along * long, middle[1] + along * long * slant + over * high], out);
        });
    const [heart, embers, rim] = [lying(fills.heart, 0.85), lying(fills.embers, 0.5), lying([1, 1], 0)];
    const pairs = lids.map((_, index): Vec2 => [index, (index + 1) % lids.length]);
    const band = (inner: readonly Vec3[], outer: readonly Vec3[]) =>
        pairs.flatMap(([index, next]): [Vec3, Vec3, Vec3][] => [
            [inner[index], outer[next], inner[next]],
            [inner[index], outer[index], outer[next]],
        ]);
    return {
        heart: pairs.map(([index, next]) => [point(middle, 1), heart[index], heart[next]]),
        embers: band(heart, embers),
        rim: band(embers, rim),
    };
};

/** What each part is drawn in on a stone that never moves. */
const stoneParts = {
    heart: 'emberHeart',
    embers: 'emberEye',
    rim: 'emberRim',
} as const satisfies Record<WolfEyePart, MaterialKey>;

/** Draws `eye` as part of a stone that never moves. */
export const drawWolfEye = (mesh: MeshBatcher, { at, facing, toTemple }: WolfEye): void => {
    const up = unit(cross(facing, toTemple));
    const upright = up[1] < 0 ? times(up, -1) : up;
    const place = ([x, y, z]: Vec3): Vec3 =>
        plus(at, plus(plus(times(toTemple, x), times(upright, y)), times(facing, z)));
    const triangles = wolfEyeTriangles();
    for (const part of wolfEyeParts)
        for (const corners of triangles[part]) {
            const [a, b, c] = corners.map(place);
            mesh.triangle(stoneParts[part], [a, b, c], facing);
        }
};

/** `eye` seen from `from`, as the piece that carries it is. */
export const eyeFrom = (eye: WolfEye, from: Vec3): WolfEye => ({ ...eye, at: minus(eye.at, from) });
