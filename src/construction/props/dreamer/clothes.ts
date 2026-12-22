import { clamp, lerp, smoothstep } from '../../../shared/math';
import type { Vec3 } from '../../../types/geometry';
import {
    capsule,
    ellipsoid,
    type Field,
    roundCone,
    type Solid,
    smoothUnion,
    subtract,
    valueNoise,
} from '../../sculpt/sdf';
import { cross, minus, plus, skinAt, times, unit } from '../figures';
import {
    alongTrunk,
    boundsAround,
    creased,
    mouthed,
    outsideEllipse,
    type Profile,
    profileAt,
    roundedMax,
    spineLength,
} from './cloth';
import { coatSolid } from './coat';
import type { Bones, DreamerBody } from './poses';

/** What the statue wears with its coat: a hooded sweatshirt, straight trousers and trainers, all plain. */

const sweatshirtCut: Profile = [
    [-0.07, 0.17, 0.124],
    [0.1, 0.168, 0.122],
    [0.33, 0.165, 0.124],
    [0.43, 0.13, 0.1],
    [0.52, 0.07, 0.068],
];

/** The sweatshirt's body, loose over its ribbed hem, with the pocket across its front. */
const sweatshirt = (body: DreamerBody): Solid => {
    const local = alongTrunk(body);
    return {
        field: (x, y, z) => {
            const [u, v, w] = local(x, y, z);
            const [a, b] = profileAt(sweatshirtCut, v);
            const rib = smoothstep(-0.018, -0.026, v) * 0.008;
            const pocket =
                w > 0 ? 0.007 * smoothstep(0.012, 0.022, v) * smoothstep(0.17, 0.162, v + Math.abs(u) * 0.3) : 0;
            const slouch = 0.005 * valueNoise(u * 12, v * 16, w * 12) * smoothstep(-0.02, 0.04, v);
            return Math.max(outsideEllipse(u, w, a, b) + rib - pocket - slouch, -0.075 - v, v - 0.53);
        },
        bounds: boundsAround([body.hips, body.neck], 0.24),
    };
};

/** A solid modelled round the neck of an upright trunk, in its `u`, `v` and `w`, worn by a body however it bends. */
const worn = (body: DreamerBody, { field }: Solid, reach: number): Solid => {
    const local = alongTrunk(body);
    return {
        field: (x, y, z) => field(...local(x, y, z)) * 0.9,
        bounds: boundsAround([body.neck], reach),
    };
};

const collarField: Field = (u, v, w) => {
    const front = smoothstep(-0.05, 0.1, w);
    const fold = lerp(0.53, 0.485, front);
    const fall = 0.103 + 0.85 * (fold - v);
    const leaf = Math.abs(outsideEllipse(u, w, fall, fall * 0.94)) - 0.0185;
    const open = Math.min(0.05 + 0.42 * (fold - v) - Math.abs(u), w);
    return roundedMax(0.026, leaf, v - fold, lerp(0.45, 0.392, front) - v, open) * 0.76;
};

/** The coat's small turned-down collar, lying flat and open, round the neck of an upright trunk in its `u`, `v` and `w`. */
export const collarSolid: Solid = {
    field: collarField,
    bounds: [
        [-0.2, 0.4, -0.2],
        [0.2, 0.56, 0.2],
    ],
};

/** The sweatshirt's hood, lying down: thick rolls round the neck that meet at the throat, and the hood hanging behind. */
const hood = (): Solid => {
    const sides = [-1, 1] as const;
    const roll = sides.flatMap((side) => [
        roundCone([side * 0.012, 0.452, 0.112], [side * 0.07, 0.5, 0.07], 0.021, 0.027),
        roundCone([side * 0.07, 0.5, 0.07], [side * 0.096, 0.532, -0.012], 0.027, 0.031),
        roundCone([side * 0.096, 0.532, -0.012], [side * 0.066, 0.535, -0.1], 0.031, 0.033),
    ]);
    const bag = smoothUnion(
        0.05,
        ellipsoid([0, 0.5, -0.128], [0.122, 0.062, 0.058], [0, 1, 0.25]),
        ellipsoid([0, 0.425, -0.168], [0.106, 0.105, 0.042], [0, 1, 0.12]),
        ellipsoid([0, 0.355, -0.176], [0.05, 0.05, 0.026]),
    );
    const mouth = ellipsoid([0, 0.55, -0.12], [0.078, 0.075, 0.026], [0, 1, 0.3]);
    const shaped = subtract(smoothUnion(0.03, ...roll, bag), mouth, 0.02);
    return {
        field: (u, v, w) => {
            const sag = 0.0035 * Math.sin((v - 9 * u * u) * 74 + valueNoise(u * 8, v * 8, w * 8) * 3);
            const behind = smoothstep(0.02, -0.08, w);
            const seam = 0.003 * smoothstep(0.007, 0, Math.abs(u)) * behind;
            return shaped.field(u, v, w) - sag * lerp(0.45, 1, behind) + seam;
        },
        bounds: shaped.bounds,
    };
};

/** The two ends of the hood's cord, lying down the chest. */
const cords = (): Solid => {
    const hang = (side: -1 | 1, length: number): Solid[] => {
        const at = (v: number): Vec3 => {
            const [a, b] = profileAt(sweatshirtCut, v);
            const u = side * (0.026 + (spineLength - v) * 0.05);
            return [u, v, b * Math.sqrt(1 - (u / a) ** 2) + 0.004];
        };
        const [top, middle, tip] = [at(0.45), at(0.45 - length / 2), at(0.45 - length)];
        return [
            capsule(top, middle, 0.0062),
            capsule(middle, tip, 0.0062),
            capsule(tip, plus(tip, [0, -0.02, 0]), 0.0085),
        ];
    };
    return smoothUnion(0.003, ...hang(-1, 0.17), ...hang(1, 0.145));
};

/** What lies round the neck: the coat's collar, the hood over it, and the hood's cord. */
export const neckwearSolid = (body: DreamerBody): Solid => {
    const around = smoothUnion(0.004, collarSolid, hood(), cords());
    return worn(body, around, 0.32);
};

const trouserLeg = (bones: Bones): Solid => {
    const { root, joint, end } = bones;
    const along = unit(minus(end, joint));
    const lip = plus(end, times(along, 0.012));
    const lower = mouthed(roundCone(joint, plus(end, times(along, 0.03)), 0.073, 0.065), lip, along, 0.048);
    const straight = smoothUnion(0.03, roundCone(root, joint, 0.092, 0.074), lower);
    const legged = creased(straight, bones, 0.006);
    return {
        // The cloth is a little too long, so it breaks in one soft fold over the shoe.
        field: (x, y, z) => {
            const [dx, dy, dz] = minus([x, y, z], end);
            const rise = -(dx * along[0] + dy * along[1] + dz * along[2]);
            return legged.field(x, y, z) - 0.008 * smoothstep(0.035, 0, Math.abs(rise - 0.03));
        },
        bounds: boundsAround([root, joint, end], 0.11),
    };
};

/** A trainer on a thick sole, its foot running from under `end` towards `toes`: rounded toe, padded ankle, laces. */
const trainer = ({ end }: Bones, toes: Vec3): Solid => {
    const across = unit(cross([0, 1, 0], toes));
    const up = cross(toes, across);
    const base = plus(end, times(up, -0.085));
    const upper = smoothUnion(
        0.03,
        roundCone([0, 0.066, -0.04], [0, 0.058, 0.14], 0.042, 0.037),
        roundCone([0, 0.112, -0.012], [0, 0.074, 0.09], 0.045, 0.035),
        ellipsoid([0, 0.05, 0.15], [0.045, 0.034, 0.05]),
    );
    const laces = [0.07, 0.087, 0.104, 0.12].flatMap((along) => {
        const crest = skinAt(upper, [0, 0.25, along], [0, -1, 0]);
        return crest ? [capsule(plus(crest, [-0.023, -0.003, 0]), plus(crest, [0.023, -0.003, 0]), 0.0062)] : [];
    });
    const worked = smoothUnion(0.004, upper, ...laces);
    const field: Field = (x, y, z) => {
        const offset = minus([x, y, z], base);
        const s = offset[0] * across[0] + offset[1] * across[1] + offset[2] * across[2];
        const h = offset[0] * up[0] + offset[1] * up[1] + offset[2] * up[2];
        const f = offset[0] * toes[0] + offset[1] * toes[1] + offset[2] * toes[2];
        const share = clamp((f + 0.045) / 0.19, 0, 1);
        const edge = Math.hypot(s, f - lerp(-0.045, 0.145, share)) - lerp(0.047, 0.055, smoothstep(0.2, 0.75, share));
        const groove = 0.003 * smoothstep(0.004, 0, Math.abs(h - 0.02));
        const sole = roundedMax(0.012, edge + groove, h - 0.041, -h);
        return Math.min(sole, worked.field(s, h, f) + 0.003 * smoothstep(0.005, 0, Math.abs(f + s * s * 14 - 0.142)));
    };
    return {
        field: (x, y, z) => Math.max(field(x, y, z), -y),
        bounds: boundsAround([base, plus(base, times(toes, 0.13)), end], 0.1),
    };
};

/** Both trainers. */
export const shoesSolid = ({ legs }: DreamerBody): Solid =>
    smoothUnion(0, ...legs.map(({ bones, toes }) => trainer(bones, toes)));

/** The coat, the sweatshirt and the trousers, as one solid. */
export const clothedSolid = (body: DreamerBody): Solid => {
    const trousers = smoothUnion(
        0.04,
        ellipsoid(plus(body.hips, [0, -0.01, -0.005]), [0.162, 0.115, 0.116]),
        ...body.legs.map(({ bones }) => trouserLeg(bones)),
    );
    return smoothUnion(0.006, coatSolid(body), sweatshirt(body), trousers);
};
