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
import { cross, lerp3, minus, plus, skinAt, times, unit } from '../figures';
import {
    alongTrunk,
    boundsAround,
    brokenOff,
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
import { brokenCoat, chipped, type Wear } from './wear';

/** What the statue wears with its coat: a hooded sweatshirt, straight trousers and trainers, all plain. */

const sweatshirtCut: Profile = [
    [-0.07, 0.17, 0.124],
    [0.1, 0.168, 0.122],
    [0.33, 0.165, 0.124],
    [0.43, 0.13, 0.1],
    [0.52, 0.07, 0.068],
];

/** A coat thicker than any body, so that it is stone all through where it breaks. */
const solidThrough = 1;

/** A sleeve cut off to the rough face of a break, `share` of the way down the forearm. */
const snapped = (cloth: Solid, { joint, end }: Bones, share: number): Solid => {
    const at = lerp3(joint, end, share);
    return subtract(cloth, brokenOff(roundCone(at, end, 0.09, 0.09), at, minus(joint, end)));
};

/** The sweatshirt as it falls with no coat over it. */
const looseCut: Profile = [
    [-0.07, 0.192, 0.136],
    [0.02, 0.197, 0.144],
    [0.2, 0.182, 0.133],
    [0.33, 0.17, 0.126],
    [0.43, 0.135, 0.102],
    [0.52, 0.07, 0.068],
];

/** How deep the sweatshirt's folds are with no coat over it. */
const looseSlack = 0.012;

/** How far the sweatshirt's cloth stands out in soft folds up to `slack` deep. */
const slouchAt = (slack: number, u: number, v: number, w: number): number =>
    slack * valueNoise(u * 12, v * 16, w * 12) * smoothstep(-0.02, 0.04, v);

/**
 * The sweatshirt's body, loose over its ribbed hem, with the pocket across its front. `loose`, it is cut for wearing
 * without a coat, and its hem and pocket are left to {@link ribsSolid}.
 */
const sweatshirt = (body: DreamerBody, loose = false): Solid => {
    const [cut, slack] = loose ? [looseCut, looseSlack] : [sweatshirtCut, 0.005];
    const local = alongTrunk(body);
    return {
        field: (x, y, z) => {
            const [u, v, w] = local(x, y, z);
            const [a, b] = profileAt(cut, v);
            const rib = smoothstep(-0.018, -0.026, v) * 0.008;
            const pocket =
                w > 0 && !loose
                    ? 0.007 * smoothstep(0.012, 0.022, v) * smoothstep(0.17, 0.162, v + Math.abs(u) * 0.3)
                    : 0;
            const slouch = slouchAt(slack, u, v, w);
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

/** What lies round the neck: the hood and its cord, over the coat's collar if it wears one. */
export const neckwearSolid = (body: DreamerBody, bare: boolean): Solid =>
    worn(body, smoothUnion(0.004, ...(bare ? [] : [collarSolid]), hood(), cords()), 0.32);

/** What is left of it worn away: at first all but the cord, then only the hood, with pieces gone. */
export const wornNeckwear = (
    body: DreamerBody,
    bare: boolean,
    pieces: Wear['hood'],
    soften: (cloth: Solid) => Solid,
): Solid => {
    const whole = bare || pieces.length ? hood() : smoothUnion(0.004, collarSolid, hood());
    return worn(body, chipped(soften(whole), pieces), 0.34);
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

/** A sweatshirt's sleeve, soft and close, pushed into folds over the ribbed cuff that gathers it at the wrist. */
const softSleeve = (bones: Bones, broken?: number): Solid => {
    const { root, joint, end } = bones;
    const along = unit(minus(end, joint));
    const gathered = plus(end, times(along, -0.055));
    const reach = broken ? lerp3(joint, end, broken + 0.2) : gathered;
    const folded = creased(
        smoothUnion(0.03, roundCone(root, joint, 0.06, 0.051), roundCone(joint, reach, 0.05, 0.0465)),
        { root, joint, end: gathered },
        0.0075,
    );
    if (broken) return folded;

    return smoothUnion(0.008, folded, roundCone(gathered, plus(end, times(along, -0.02)), 0.033, 0.031));
};

/** The ribbed cuff that holds a sweatshirt's sleeve at the wrist. */
const ribbedCuff = ({ joint, end }: Bones): Solid => {
    const along = unit(minus(end, joint));
    const across = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const over = cross(along, across);
    const tube = mouthed(
        roundCone(plus(end, times(along, -0.056)), plus(end, times(along, 0.02)), 0.0385, 0.0365),
        plus(end, times(along, 0.002)),
        along,
        0.027,
    );
    return {
        field: (x, y, z) => {
            const [dx, dy, dz] = minus([x, y, z], end);
            const angle = Math.atan2(
                dx * across[0] + dy * across[1] + dz * across[2],
                dx * over[0] + dy * over[1] + dz * over[2],
            );
            return tube.field(x, y, z) - 0.0013 * Math.sin(angle * 11);
        },
        bounds: tube.bounds,
    };
};

/** The sweatshirt with its sleeves, worn with nothing over it: its shoulders its own, its body loose over the hem. */
const wholeSweatshirt = (body: DreamerBody): Solid => {
    const { arms, hips, neck, up } = body;
    const yoke = lerp3(hips, neck, 0.93);
    return smoothUnion(
        0.035,
        sweatshirt(body, true),
        ...arms.map(({ bones: { root } }) => roundCone(yoke, plus(root, times(up, -0.004)), 0.056, 0.058)),
        ...arms.map(({ bones, broken }) => softSleeve(bones, broken)),
    );
};

const trousersSolid = (body: DreamerBody): Solid =>
    smoothUnion(
        0.04,
        ellipsoid(plus(body.hips, [0, -0.01, -0.005]), [0.162, 0.115, 0.116]),
        ...body.legs.map(({ bones }) => trouserLeg(bones)),
    );

/** Everything it wears but what is round its neck, as one solid, `bare` without the coat. */
export const clothedSolid = (body: DreamerBody, bare: boolean): Solid =>
    bare
        ? smoothUnion(0.006, wholeSweatshirt(body), trousersSolid(body))
        : smoothUnion(0.006, coatSolid(body), sweatshirt(body), trousersSolid(body));

/**
 * What it wears worn away: its cloth as `soften` leaves it, and pieces broken out of that. An arm broken off is cut from
 * its sleeve alone, so what the arm hung against stays whole.
 */
export const wornClothes = (body: DreamerBody, bare: boolean, wear: Wear, soften: (cloth: Solid) => Solid): Solid => {
    const outer = (of: DreamerBody): Solid =>
        bare ? smoothUnion(0.006, wholeSweatshirt(of), trousersSolid(of)) : coatSolid(of, solidThrough);
    const lost = body.arms.find(({ broken }) => broken);
    const cut = (arm: DreamerBody['arms'][number]): Solid => {
        const { bones, broken = 1 } = arm;
        // Only its own sleeve is taken from the whole, so nothing beyond the arm need be softened twice.
        const bounds = boundsAround([bones.root, bones.joint, lerp3(bones.joint, bones.end, broken)], 0.1);
        return snapped(soften({ field: outer({ ...body, arms: [arm] }).field, bounds }), bones, broken);
    };
    const left = lost
        ? smoothUnion(0, cut(lost), soften(outer({ ...body, arms: body.arms.filter((arm) => arm !== lost) })))
        : soften(outer(body));
    if (bare) return left;

    const under = soften(smoothUnion(0.006, sweatshirt(body), trousersSolid(body)));
    return smoothUnion(0.004, brokenCoat(left, body, wear), under);
};

/** The sweatshirt's ribbed hem and cuffs and the pocket across its front, carved finer than its cloth. */
export const ribsSolid = (body: DreamerBody): Solid => {
    const local = alongTrunk(body);
    const field: Field = (x, y, z) => {
        const [u, v, w] = local(x, y, z);
        const [a, b] = profileAt(looseCut, v);
        const ribs = 0.0016 * Math.sin(Math.atan2(u, w) * 44);
        const hem = roundedMax(
            0.012,
            Math.abs(outsideEllipse(u, w, a - 0.006, b - 0.006) - ribs) - 0.011,
            -0.078 - v,
            v + 0.026,
        );
        const cloth = outsideEllipse(u, w, a, b) - slouchAt(looseSlack, u, v, w);
        const slant = Math.abs(u) - lerp(0.128, 0.078, smoothstep(0.03, 0.15, v));
        const pocket = roundedMax(0.007, Math.abs(cloth) - 0.0085, slant, v - 0.165, -0.03 - v, -w);
        return Math.min(hem, pocket) * 0.85;
    };
    const hemmed: Solid = { field, bounds: boundsAround([body.hips, plus(body.hips, times(body.up, 0.17))], 0.2) };
    return smoothUnion(0, hemmed, ...body.arms.filter(({ broken }) => !broken).map(({ bones }) => ribbedCuff(bones)));
};
