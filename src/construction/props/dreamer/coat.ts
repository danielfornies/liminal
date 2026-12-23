import { clamp, lerp, smoothstep } from '../../../shared/math';
import { cylinder, type Field, roundCone, type Solid, smoothUnion, valueNoise } from '../../sculpt/sdf';
import { lerp3, minus, plus, times, unit } from '../figures';
import {
    alongTrunk,
    boundsAround,
    creased,
    mouthed,
    outsideEllipse,
    type Profile,
    profileAt,
    roundedMax,
} from './cloth';
import type { Bones, DreamerBody } from './poses';

/**
 * The statue's coat: plain and straight, a size too big, its shoulders dropped down the arms. It hangs open and
 * ends halfway down the thigh, lying along each thigh of a body that sits or crouches.
 */

const cut: Profile = [
    [0, 0.205, 0.152],
    [0.3, 0.2, 0.15],
    [0.43, 0.152, 0.124],
    [0.52, 0.09, 0.09],
];

/** How far down the thigh the coat reaches from the hip. */
const thighLength = 0.27;

/** How far to each side of the middle the coat stands open, up the spine. */
const openingAt = (v: number): number => lerp(0.078, 0.056, smoothstep(-0.25, 0.35, v));

/** How far inside the open front a point is: above 0 in the gap, below it by how far the cloth's edge lies away. */
const gapAt = (u: number, v: number, w: number): number => Math.min(openingAt(v) - Math.abs(u), w);

/** Where up the spine the cloth over the trunk takes over from the cloth hanging below. */
const waist = { from: 0.17, to: 0.05, end: 0.02 } as const;

/** Broad shallow folds hanging side by side, from -1 to 1. */
const foldsAt = (angle: number, t: number): number =>
    Math.sin(angle * 5 + 0.8 + 0.5 * Math.sin(angle * 2 + t)) * 0.6 + Math.sin(angle * 9 + 2.2 - t * 0.7) * 0.4;

/** How far a point lies outside the cloth below the waist, and outside that cloth without its folds. */
type Hanging = (x: number, y: number, z: number) => readonly [folded: number, smooth: number];

const hangingBelow = ({ hips, up, legs, coat }: DreamerBody): Hanging => {
    const { hem, sweep = [0, 0] } = coat;
    const top = plus(hips, times(up, 0.12));
    const drop = top[1] - hem;
    const thighs = legs.map(({ bones: { root, joint } }) => {
        const along = unit(minus(joint, root));
        const cone = roundCone(root, lerp3(root, joint, 0.75), 0.122, 0.112);
        const end = root[0] * along[0] + root[1] * along[1] + root[2] * along[2] + thighLength;
        return {
            field: (x: number, y: number, z: number) =>
                roundedMax(0.012, cone.field(x, y, z), x * along[0] + y * along[1] + z * along[2] - end),
            bounds: cone.bounds,
        } satisfies Solid;
    });
    const overThighs = smoothUnion(0.05, ...thighs);
    return (x, y, z) => {
        const t = clamp((top[1] - y) / drop, 0, 1);
        const settle = smoothstep(0, 0.35, t);
        const u = x - lerp(top[0], hips[0] + sweep[0] * t, settle);
        const w = z - lerp(top[2], hips[2] + sweep[1] * t, settle);
        const angle = Math.atan2(u, w);
        const vent = Math.max(0, 1 - Math.abs(Math.abs(angle) - Math.PI) / 0.07) * smoothstep(0.45, 0.7, t) * 0.016;
        const lifted = overThighs.field(x, y, z);
        const hung = (fold: number): number => {
            const fall = Math.max(outsideEllipse(u, w, 0.208 + fold, lerp(0.154, 0.166, t) + fold), y - top[1] - 0.08);
            const over = lifted - fold * 0.5;
            const h = Math.max(0.06 - Math.abs(fall - over), 0) / 0.06;
            return Math.min(fall, over) - h * h * 0.015;
        };
        const smooth = hung(0);
        return [smooth > 0.1 ? smooth : hung(0.011 * smoothstep(0.05, 0.9, t) * foldsAt(angle, t) - vent), smooth];
    };
};

/**
 * The cloth of the coat's body, its edges set back or its surface standing proud by so much, in metres, and `thick`
 * below the waist.
 */
const sheetOf = (body: DreamerBody, setBack: number, proud: number, thick = 0.04): Solid & { within: Field } => {
    const { hips, neck, legs, coat } = body;
    const local = alongTrunk(body);
    const hanging = hangingBelow(body);
    const hemAt = (x: number, z: number): number =>
        coat.hem + 0.005 * Math.sin(Math.atan2(x - hips[0], z - hips[2]) * 3 + 1);
    const field: Field = (x, y, z) => {
        const [u, v, w] = local(x, y, z);
        const gap = gapAt(u, v, w) + setBack;
        const [a, b] = profileAt(cut, v);
        const trunk = outsideEllipse(u, w, a, b);
        const [folded, smooth] = v < 0.22 || trunk > 0.03 ? hanging(x, y, z) : [1, 1];
        const crease =
            0.006 * valueNoise(u * 13 + v * 9, v * 6, w * 13) + 0.004 * valueNoise(u * 30, v * 13 + u * 18, w * 30);
        const smoothed = trunk - crease * smoothstep(0.5, 0.35, v);
        const chest = v < waist.from ? lerp(folded, smoothed, smoothstep(waist.to, waist.from, v)) : smoothed;
        const upper = Math.max(roundedMax(0.014, chest - proud, gap), waist.end - v, v - 0.475, -0.045 - chest);
        // Below the waist the cloth is a sheet with a smooth lining, so no fold is so deep it breaks through.
        const skin = roundedMax(0.014, folded - proud, -thick - smooth);
        // It gives way to the cloth over the trunk, but not where a thigh lifts it up in front of the body.
        const covered = Math.min(v - waist.to - 0.01, 0.05 - trunk);
        const lower = Math.max(roundedMax(0.014, skin, gap, hemAt(x, z) + setBack - y), covered);
        return Math.min(upper, lower) * 0.9;
    };
    const thighs = legs.map(({ bones: { root, joint } }) => lerp3(root, joint, 0.6));
    return {
        field,
        bounds: boundsAround([neck, hips, [hips[0], coat.hem, hips[2]], ...thighs], 0.24),
        within: (x, y, z) => Math.max(gapAt(...local(x, y, z)), hemAt(x, z) - y),
    };
};

/** A wide sleeve down over the wrist, its seam dropped a hand below the shoulder. */
const sleeve = (bones: Bones, broken?: number): Solid => {
    const { root, joint, end } = bones;
    const [down, along] = [unit(minus(joint, root)), unit(minus(end, joint))];
    const forearm = broken
        ? roundCone(joint, lerp3(joint, end, broken + 0.2), 0.068, 0.064)
        : mouthed(
              roundCone(joint, plus(end, times(along, 0.03)), 0.068, 0.06),
              plus(end, times(along, 0.008)),
              along,
              0.034,
          );
    const tube = creased(smoothUnion(0.04, roundCone(root, joint, 0.066, 0.067), forearm), bones, 0.0095);
    return {
        field: (x, y, z) => {
            const [dx, dy, dz] = minus([x, y, z], root);
            const seam = Math.abs(dx * down[0] + dy * down[1] + dz * down[2] - 0.07);
            return tube.field(x, y, z) + 0.0035 * smoothstep(0.012, 0, seam);
        },
        bounds: tube.bounds,
    };
};

/** The coat but for its collar and the bands down its edges, as `thick` below the waist as asked. */
export const coatSolid = (body: DreamerBody, thick?: number): Solid => {
    const local = alongTrunk(body);
    const { arms, hips, neck, up } = body;
    const yoke = lerp3(hips, neck, 0.92);
    const shoulders = arms.map(({ bones: { root } }) => roundCone(yoke, plus(root, times(up, -0.004)), 0.064, 0.064));
    const draped = smoothUnion(
        0.045,
        sheetOf(body, 0.012, 0, thick),
        ...arms.map(({ bones, broken }) => sleeve(bones, broken)),
        ...shoulders,
    );
    return {
        field: (x, y, z) => {
            const distance = draped.field(x, y, z);
            if (distance > 0.04) return distance;

            // The shoulders run under the open front, so they are cut back there; an arm across it is not.
            const [u, v, w] = local(x, y, z);
            const [a, b] = profileAt(cut, v);
            const atFront = v > 0 && w > 0 && Math.abs(u) < openingAt(v) + 0.012 && outsideEllipse(u, w, a, b) < 0.012;
            return atFront ? Math.max(distance, gapAt(u, v, w) + 0.012) : distance;
        },
        bounds: draped.bounds,
    };
};

/** The band stitched round the end of a sleeve. */
const cuff = ({ joint, end }: Bones): Solid => {
    const along = unit(minus(end, joint));
    const [from, lip] = [plus(end, times(along, -0.016)), plus(end, times(along, 0.022))];
    return mouthed(cylinder(from, plus(lip, times(along, 0.01)), 0.062), lip, along, 0.036);
};

/** How wide the bands stitched down the coat's front and round its hem are. */
const bandWidth = 0.036;

/** The bands down the coat's open front and round its hem and its cuffs, a stitch's height proud: its edges, carved finer than its cloth. */
export const bandsSolid = (body: DreamerBody): Solid => {
    const edged = sheetOf(body, 0, 0.0022);
    const edges: Solid = {
        field: (x, y, z) => {
            const distance = edged.field(x, y, z);
            return distance > 0.05 ? distance : roundedMax(0.004, distance, -bandWidth - edged.within(x, y, z));
        },
        bounds: edged.bounds,
    };
    return smoothUnion(0, edges, ...body.arms.map(({ bones }) => cuff(bones)));
};
