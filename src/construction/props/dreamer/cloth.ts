import { clamp, lerp, smoothstep } from '../../../shared/math';
import type { Vec3 } from '../../../types/geometry';
import { type Bounds, roundCone, type Solid, subtract, valueNoise } from '../../sculpt/sdf';
import { cross, minus, plus, times, unit } from '../figures';
import type { Bones, DreamerBody } from './poses';

/** How cloth is cut, creased and hung round the statue's body: what its coat and the clothes under it share. */

/** The greater of several distances, the edges where they meet rounded about `k` wide: a cut in cloth. */
export const roundedMax = (k: number, first: number, ...rest: readonly number[]): number =>
    rest.reduce((a, b) => Math.max(a, b) + (Math.max(k - Math.abs(a - b), 0) ** 2 / k) * 0.25, first);

/** Roughly how far a point lies outside an ellipse. */
export const outsideEllipse = (u: number, w: number, a: number, b: number): number => {
    const k0 = Math.sqrt((u / a) ** 2 + (w / b) ** 2);
    const k1 = Math.sqrt((u / (a * a)) ** 2 + (w / (b * b)) ** 2);
    return k1 < 1e-6 ? -Math.min(a, b) : (k0 * (k0 - 1)) / k1;
};

/** Where a point lies from the hips: `u` across the body towards +x, `v` up the spine, `w` out in front. */
type TrunkPoint = (x: number, y: number, z: number) => Vec3;

/** The length of the spine all clothes are cut for: a bent back is measured as if it were this long. */
export const spineLength = 0.5;

export const alongTrunk = ({ hips, neck, up, twist, hunch }: DreamerBody): TrunkPoint => {
    const length = Math.hypot(...minus(neck, hips));
    const ahead = unit(cross([1, 0, 0], up));
    return (x, y, z) => {
        const [dx, dy, dz] = [x - hips[0], y - hips[1], z - hips[2]];
        const v = dx * up[0] + dy * up[1] + dz * up[2];
        const flat = dx * ahead[0] + dy * ahead[1] + dz * ahead[2];
        const across = dx - v * up[0];
        const share = clamp(v / length, 0, 1);
        const turn = twist * share;
        const w = flat + hunch * 4 * share * (1 - share);
        return [
            across * Math.cos(turn) - w * Math.sin(turn),
            (v * spineLength) / length,
            w * Math.cos(turn) + across * Math.sin(turn),
        ];
    };
};

/** Half the width and half the depth of a garment by how far up the spine it is: `[v, width, depth]` rows, lowest first. */
export type Profile = readonly (readonly [number, number, number])[];

export const profileAt = (profile: Profile, v: number): readonly [number, number] => {
    const above = profile.findIndex(([height]) => height > v);
    if (above === 0) return [profile[0][1], profile[0][2]];
    if (above < 0) return [profile[profile.length - 1][1], profile[profile.length - 1][2]];

    const [from, to] = [profile[above - 1], profile[above]];
    const share = smoothstep(from[0], to[0], v);
    return [from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share];
};

export const boundsAround = (points: readonly Vec3[], by: number): Bounds => [
    [0, 1, 2].map((axis) => Math.min(...points.map((point) => point[axis])) - by) as Vec3,
    [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis])) + by) as Vec3,
];

/** Folds round a sleeve or a trouser leg, gathered at its joint and towards its ends, and lying flat at the hem. */
export const creased = (solid: Solid, { root, joint, end }: Bones, depth: number): Solid => {
    const [upper, lower] = [minus(root, joint), minus(end, joint)];
    const [upward, downward] = [unit(upper), unit(lower)];
    const length = Math.min(Math.hypot(...upper), Math.hypot(...lower));
    return {
        field: (x, y, z) => {
            const distance = solid.field(x, y, z);
            if (distance > 0.05) return distance - depth;

            const [dx, dy, dz] = minus([x, y, z], joint);
            // How far from the joint, along whichever of the two bones it lies nearer.
            const along = Math.max(
                dx * upward[0] + dy * upward[1] + dz * upward[2],
                dx * downward[0] + dy * downward[1] + dz * downward[2],
                0,
            );
            const gathered =
                0.25 + 0.75 * smoothstep(0.12, 0.02, along) + 0.65 * smoothstep(length * 0.55, length, along);
            const settled = lerp(1, 0.12, smoothstep(length - 0.04, length, along));
            const wander = valueNoise(x * 9, y * 9, z * 9);
            const fold =
                Math.sin(along * 78 + (x + z) * 34 + wander * 5) * 0.55 + valueNoise(x * 19, y * 19, z * 19) * 0.8;
            return distance - depth * fold * gathered * settled;
        },
        bounds: [plus(solid.bounds[0], [-depth, -depth, -depth]), plus(solid.bounds[1], [depth, depth, depth])],
    };
};

/** A tube cut off square where it ends, `lip`, on its way `along`, with a hollow for what comes out of it. */
export const mouthed = (tube: Solid, lip: Vec3, along: Vec3, hollow: number): Solid => {
    const limit = lip[0] * along[0] + lip[1] * along[1] + lip[2] * along[2];
    const cut: Solid = {
        field: (x, y, z) => roundedMax(0.012, tube.field(x, y, z), x * along[0] + y * along[1] + z * along[2] - limit),
        bounds: tube.bounds,
    };
    const within = roundCone(plus(lip, times(along, 0.024)), plus(lip, times(along, 0.06)), hollow, hollow);
    return subtract(cut, within, 0.006);
};

/** What is left of a solid that has broken off at `at`, square to `facing`, the face of the break rough. */
export const brokenOff = (solid: Solid, at: Vec3, facing: Vec3): Solid => {
    const [fx, fy, fz] = unit(facing);
    return {
        field: (x, y, z) => {
            const past = (x - at[0]) * fx + (y - at[1]) * fy + (z - at[2]) * fz;
            const rough = 0.009 * valueNoise(x * 24, y * 24, z * 24) + 0.005 * valueNoise(x * 60, y * 60, z * 60);
            return Math.max(solid.field(x, y, z), past + rough);
        },
        bounds: solid.bounds,
    };
};
