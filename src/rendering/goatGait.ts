import { Quaternion, Vector3 } from 'three';
import { type GoatHold, type GoatPiece, goatStance } from '../construction/props/cubistGoat';
import { fromPiece, type PieceStance } from '../construction/props/jointed';
import { clamp, lerp, smoothFraction } from '../shared/math';
import { lerp3, minus } from '../shared/vectors';
import type { Vec3 } from '../types/geometry';
import { type BeastPose, footAt, type Gait, rearedUp, shareOf } from './beastPose';

/**
 * How the goat of hell comes on: far off on all fours, lurching, its elbows over its back, each foreleg set down right
 * after the hind one of its side, so that its hooves fall two and two. Near the player it rears up and walks the last
 * metres on its hind legs, its claws rising towards them. Under a low roof it crawls on its belly. It goes by the metres it has walked and not by the clock, so
 * it slows and freezes in the middle of whatever it was doing.
 */
export const goatGait = {
    stride: 1.36,
    planted: 0.62,
    lift: 0.17,
    fold: 0.8,
    /** When each hind hoof is set down, as a share of a stride, and how long after it the claw of the same side is. */
    hooves: [0, 0.5],
    clawAfter: 0.14,
    /** Reared up by this much, it no longer puts its claws to the ground. */
    offGround: 0.35,
} as const satisfies Gait & { hooves: readonly number[]; clawAfter: number; offGround: number };

const { hooves, clawAfter, stride } = goatGait;
const fall = (start: number) => footAt(start, goatGait);
/** How far round its stride it is having `walked` so far, and where that has its hooves and its claws. */
const strideAt = (walked: number) => ({
    turn: (walked / stride) * Math.PI * 2,
    hind: hooves.map((start) => fall(shareOf(walked, stride, start))),
    fore: hooves.map((start) => fall(shareOf(walked, stride, start + clawAfter))),
});
/** How open its jaws are when the player is right before it. */
const widest = 0.45;

const crawl = ({ walked, headPitch, headYaw, gape }: BeastPose): GoatHold => {
    const { turn, hind, fore } = strideAt(walked);
    const claw = (side: 0 | 1): Vec3 => [side ? 0.34 : -0.37, fore[side].up, 0.2 + fore[side].ahead];
    const reaching = (side: 0 | 1): Vec3 => [
        side ? 0.8 : -0.85,
        0.5 - 0.75 * Math.abs(fore[side].ahead) + fore[side].up,
        fore[side].ahead * 0.9 - 0.05,
    ];
    const pointing = (side: 0 | 1): Vec3 => [0, -1, 0.1 - fore[side].fold];
    return {
        hips: [0.035 * Math.sin(turn), 0.9 + 0.018 * Math.sin(turn * 2), -0.5],
        lean: { hips: 1.5 + 0.04 * Math.sin(turn), chest: 1.72, neck: 1.45 - 0.06 * Math.sin(turn * 2) },
        roll: 0.06 + 0.1 * Math.sin(turn),
        head: { pitch: headPitch + 0.12, yaw: headYaw, roll: -0.18 + 0.07 * Math.sin(turn + 0.6) },
        gape,
        claws: [claw(0), claw(1)],
        upper: [reaching(0), reaching(1)],
        pointing: [pointing(0), pointing(1)],
        hooves: [
            [-0.18, hind[0].up, -0.48 + hind[0].ahead],
            [0.18, hind[1].up, -0.48 + hind[1].ahead],
        ],
        folded: [hind[0].fold, hind[1].fold],
        splay: 1,
    };
};

const upright = ({ walked, headPitch, headYaw, gape }: BeastPose): GoatHold => {
    const turn = (walked / stride) * Math.PI * 2;
    const hind = hooves.map((start) => fall(shareOf(walked, stride, start)));
    const nearing = smoothFraction(clamp(gape / widest, 0, 1));
    const sway = 0.07 * Math.sin(turn);
    return {
        hips: [0.05 * Math.sin(turn), 0.99 + 0.02 * Math.sin(turn * 2), -0.27],
        lean: { hips: 0.12, chest: 0.44 + 0.05 * Math.sin(turn * 2), neck: 0.66 },
        roll: 0.05 + 0.09 * Math.sin(turn),
        head: { pitch: headPitch + 0.2, yaw: headYaw, roll: -0.16 - 0.08 * Math.sin(turn) },
        gape,
        claws: [
            lerp3([-0.42, 0.54, 0.12 + sway], [-0.4, 1.52, 0.56 + sway], nearing),
            lerp3([0.36, 0.62, 0 - sway], [0.38, 1.12, 0.6 - sway], nearing),
        ],
        upper: [
            lerp3([-0.55, -0.8, -0.1], [-0.88, 0.05, 0.4], nearing),
            lerp3([0.5, -0.85, -0.2], [0.78, -0.45, 0.4], nearing),
        ],
        pointing: [
            lerp3([0.1, -1, 0.25], [0.35, 0.1, 0.9], nearing),
            lerp3([-0.1, -1, 0.12], [-0.3, -0.05, 0.9], nearing),
        ],
        hooves: [
            [-0.17, hind[0].up, -0.25 + hind[0].ahead],
            [0.17, hind[1].up, -0.25 + hind[1].ahead],
        ],
        folded: [hind[0].fold, hind[1].fold],
        splay: 1,
    };
};

/**
 * Down on its belly under a roof too low for it: its back flat, its elbows drawn in beside its spine and its head
 * pushed out along the ground, so that all of it passes the lowest tunnel of hell.
 */
const squeezing = ({ walked, headPitch, headYaw, gape }: BeastPose): GoatHold => {
    const { turn, hind, fore } = strideAt(walked);
    const claw = (side: 0 | 1): Vec3 => [side ? 0.24 : -0.24, fore[side].up * 0.5, 0.3 + fore[side].ahead];
    const reaching = (side: 0 | 1): Vec3 => [
        side ? 0.24 : -0.24,
        0.55 - 0.5 * Math.abs(fore[side].ahead),
        fore[side].ahead * 0.9 - 0.2,
    ];
    return {
        hips: [0.03 * Math.sin(turn), 0.55 + 0.012 * Math.sin(turn * 2), -0.5],
        lean: { hips: 1.55 + 0.03 * Math.sin(turn), chest: 1.6, neck: 1.5 - 0.05 * Math.sin(turn * 2) },
        roll: 0.09 * Math.sin(turn),
        head: { pitch: headPitch * 0.5 + 0.1, yaw: headYaw * 0.35, roll: 0.06 * Math.sin(turn + 0.6) },
        gape,
        claws: [claw(0), claw(1)],
        upper: [reaching(0), reaching(1)],
        pointing: [
            [0, -1, 0.35 - fore[0].fold * 0.6],
            [0, -1, 0.35 - fore[1].fold * 0.6],
        ],
        hooves: [
            [-0.2, hind[0].up * 0.5, -0.48 + hind[0].ahead],
            [0.2, hind[1].up * 0.5, -0.48 + hind[1].ahead],
        ],
        folded: [hind[0].fold * 0.6, hind[1].fold * 0.6],
        splay: 0.15,
    };
};

/** In the air, both claws out for the player's face and its hind legs trailing. */
const leaping = ({ headPitch, headYaw, gape }: BeastPose): GoatHold => ({
    hips: [0, 1.04, -0.34],
    lean: { hips: 0.75, chest: 1.02, neck: 1.22 },
    roll: -0.12,
    head: { pitch: headPitch, yaw: headYaw, roll: 0.14 },
    gape,
    claws: [
        [-0.46, 1.74, 0.98],
        [0.44, 1.46, 1.02],
    ],
    upper: [
        [-0.8, 0.35, 0.6],
        [0.8, 0.1, 0.65],
    ],
    pointing: [
        [0.35, 0.05, 1],
        [-0.35, 0.1, 1],
    ],
    hooves: [
        [-0.18, 0.12, -0.72],
        [0.18, 0.02, -0.5],
    ],
    folded: [0.7, 0.4],
    splay: 1,
});

/** Thrown forward along the ground, under a roof that leaves it no room to leap. */
const lunging = ({ headPitch, headYaw, gape }: BeastPose): GoatHold => ({
    hips: [0, 0.5, -0.3],
    lean: { hips: 1.45, chest: 1.38, neck: 1.42 },
    roll: -0.06,
    head: { pitch: headPitch * 0.5, yaw: headYaw * 0.35, roll: 0.08 },
    gape,
    claws: [
        [-0.24, 0.72, 1.1],
        [0.24, 0.5, 1.15],
    ],
    upper: [
        [-0.18, 0.2, 0.7],
        [0.18, 0.05, 0.7],
    ],
    pointing: [
        [0.05, 0.05, 1],
        [-0.05, 0.1, 1],
    ],
    hooves: [
        [-0.2, 0.05, -0.95],
        [0.2, 0.03, -0.75],
    ],
    folded: [0.6, 0.3],
    splay: 0,
});

const between = (from: GoatHold, to: GoatHold, share: number): GoatHold => {
    if (share <= 0) return from;
    if (share >= 1) return to;

    const mix = (a: number, b: number) => lerp(a, b, share);
    const both = (each: (hold: GoatHold) => readonly [Vec3, Vec3]): [Vec3, Vec3] => [
        lerp3(each(from)[0], each(to)[0], share),
        lerp3(each(from)[1], each(to)[1], share),
    ];
    return {
        hips: lerp3(from.hips, to.hips, share),
        lean: {
            hips: mix(from.lean.hips, to.lean.hips),
            chest: mix(from.lean.chest, to.lean.chest),
            neck: mix(from.lean.neck, to.lean.neck),
        },
        roll: mix(from.roll, to.roll),
        head: {
            pitch: mix(from.head.pitch, to.head.pitch),
            yaw: mix(from.head.yaw, to.head.yaw),
            roll: mix(from.head.roll, to.head.roll),
        },
        gape: mix(from.gape, to.gape),
        claws: both((hold) => hold.claws),
        upper: both((hold) => hold.upper),
        pointing: both((hold) => hold.pointing),
        hooves: both((hold) => hold.hooves),
        folded: [mix(from.folded[0], to.folded[0]), mix(from.folded[1], to.folded[1])],
        splay: mix(from.splay, to.splay),
    };
};

/** What of it lies behind its waist. */
const hindquarters = [
    'hips',
    ...([0, 1] as const).flatMap((side) => [`thigh:${side}`, `shin:${side}`, `cannon:${side}`] as const),
] as const;

/** Turns its hindquarters `bend` radians about its waist, which its chest hangs from. */
const folded = (stance: Map<GoatPiece, PieceStance>, bend: number): Map<GoatPiece, PieceStance> => {
    const waist = stance.get('chest')?.at;
    if (!waist || bend === 0) return stance;

    const fold: PieceStance = { at: waist, turn: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), bend) };
    for (const piece of hindquarters) {
        const straight = stance.get(piece);
        if (straight)
            stance.set(piece, {
                at: fromPiece(fold, minus(straight.at, waist)),
                turn: fold.turn.clone().multiply(straight.turn),
            });
    }
    return stance;
};

/** How every piece of the goat stands in `pose`, from the ground under it, facing +z. */
export const goatStanceIn = (pose: BeastPose): Map<GoatPiece, PieceStance> => {
    const standing = between(crawl(pose), upright(pose), smoothFraction(clamp(pose.rear, 0, 1)));
    const low = smoothFraction(clamp(pose.low, 0, 1));
    const walking = between(standing, squeezing(pose), low);
    return folded(goatStance(between(walking, between(leaping(pose), lunging(pose), low), pose.leap)), pose.bend);
};

/** How many of its hooves came down as it walked from `before` to `after`, a claw put to the ground counting as one. */
export const hoovesFallen = (before: BeastPose, after: BeastPose): number => {
    const starts =
        rearedUp(after) > goatGait.offGround ? hooves : hooves.flatMap((start) => [start, start + clawAfter]);
    const falls = ({ walked }: BeastPose, start: number) => Math.floor(walked / stride - start);
    return starts.filter((start) => falls(after, start) > falls(before, start)).length;
};
