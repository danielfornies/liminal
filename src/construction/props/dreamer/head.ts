import { lerp, smoothstep } from '../../../shared/math';
import { ellipsoid, padded, type Solid, smoothUnion, valueNoise } from '../../sculpt/sdf';

/**
 * The statue's head: short hair over a face that was never given features. Only the turn of a brow, the
 * cheeks and a chin show in its one smooth surface, enough to tell which way it looks.
 */

const sides = [-1, 1] as const;

const bareHead = (): Solid => {
    const skull = smoothUnion(
        0.045,
        ellipsoid([0, 0.026, -0.01], [0.075, 0.095, 0.092]),
        ellipsoid([0, -0.03, 0.018], [0.06, 0.074, 0.07]),
        ellipsoid([0, -0.087, 0.055], [0.022, 0.019, 0.022]),
        ...sides.map((side) => ellipsoid([side * 0.04, -0.02, 0.053], [0.022, 0.022, 0.023])),
    );
    return {
        field: (x, y, z) => {
            const front = smoothstep(0.02, 0.075, z);
            // The brow stands a little forward of one shallow dip that runs from temple to temple.
            const brow =
                0.0038 * Math.exp(-(((y - 0.038) / 0.02) ** 2)) - 0.0036 * Math.exp(-(((y - 0.004) / 0.026) ** 2));
            const wear = 0.0011 * valueNoise(x * 31, y * 31, z * 31);
            return skull.field(x, y, z) - front * brow - wear;
        },
        bounds: padded(skull, 0.006),
    };
};

/** Where the hair ends by the angle round the head from the face, in radians: brow, temple, over the ear, nape. */
const hairline: readonly (readonly [number, number])[] = [
    [0, 0.064],
    [0.6, 0.058],
    [1.05, 0.026],
    [1.35, -0.018],
    [1.75, -0.012],
    [2.2, -0.055],
    [Math.PI, -0.088],
];

const hairlineAt = (angle: number): number => {
    const after = Math.max(
        1,
        hairline.findIndex(([at]) => at >= angle),
    );
    const [from, to] = [hairline[after - 1], hairline[after]];
    return lerp(from[1], to[1], smoothstep(from[0], to[0], angle));
};

/** How far the hair stands off the head: locks that turn out from the crown, thinning to nothing where they end. */
const hairAt = (x: number, y: number, z: number): number => {
    const [dx, dz] = [x - 0.01, z + 0.035];
    const out = Math.sqrt(dx * dx + dz * dz);
    const wander = valueNoise(x * 17, y * 17, z * 17);
    const turn = Math.atan2(dx, dz) + out * 5 + (0.12 - y) * 2.4 + wander * 0.16;
    const lock = Math.sin(turn * 9 + 1.3 * Math.sin(turn * 4 + 1));
    const strand = Math.sin(turn * 34 + wander * 2);
    const reach = y - hairlineAt(Math.abs(Math.atan2(x, z))) + 0.0085 * lock + 0.0025 * strand;
    const settled = smoothstep(0.004, 0.05, out);
    const body = lerp(0.0065, 0.021, smoothstep(0, 0.075, reach));
    return smoothstep(-0.003, 0.007, reach) * (body + settled * (0.0034 * lock + 0.0013 * strand));
};

/** The statue's head at the origin, facing +z. */
export const headSolid = (): Solid => {
    const bare = bareHead();
    const haired: Solid = {
        field: (x, y, z) => {
            const distance = bare.field(x, y, z);
            return distance > 0.06 ? distance - 0.025 : distance - hairAt(x, y, z);
        },
        bounds: padded(bare, 0.03),
    };
    return smoothUnion(
        0.008,
        haired,
        ...sides.map((side) =>
            ellipsoid([side * 0.077, -0.012, -0.004], [0.009, 0.026, 0.016], [side * 0.15, 1, -0.2]),
        ),
    );
};
