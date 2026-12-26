import {
    ankleHeight,
    betweenHolds,
    type MachineHold,
    type MachinePiece,
    machineStance,
    machineWrecks,
} from '../construction/props/brokenMachine';
import type { PieceStance } from '../construction/props/jointed';
import { clamp, smoothFraction, smoothstep } from '../shared/math';
import { lerp3 } from '../shared/vectors';
import { type BeastPose, footAt, type Gait, shareOf } from './beastPose';

/**
 * How a broken machine comes on: it falls forward onto the pillar of its good leg, catches itself, and drags the splint
 * of the other after it, its crane's arm swinging low. Its head hangs and jerks up. Near the player it never reaches for
 * them: it clutches at its own head, as at something that will not stop. It goes by the metres it has walked and not by
 * the clock, so it stops in the middle of whatever it was doing.
 */
export const machineGait = {
    stride: 1.02,
    /** The good leg is flung ahead, and the splint never leaves the ground: it only scrapes along it. */
    legs: [
        { start: 0, planted: 0.72, lift: 0.12, fold: 0 },
        { start: 0.55, planted: 0.5, lift: 0.005, fold: 0 },
    ],
} as const satisfies { stride: number; legs: readonly (Omit<Gait, 'stride'> & { start: number })[] };

const { stride, legs } = machineGait;
/** How open the jaws of a beast are when the player is right before it: how near one is to them. */
const widest = 0.45;

const footOf = (walked: number, leg: 0 | 1) =>
    footAt(shareOf(walked, stride, legs[leg].start), { ...legs[leg], stride });

/** A jerk, as of something that catches and gives: 0 most of the while, and up to 1 round `at`, a share of a stride. */
const jerk = (share: number, at: number): number =>
    smoothstep(at - 0.03, at, share) * (1 - smoothstep(at + 0.05, at + 0.22, share));

const lurching = ({ walked, headYaw, headPitch, gape }: BeastPose): MachineHold => {
    const share = shareOf(walked, stride, 0);
    const turn = share * Math.PI * 2;
    const [good, splint] = [footOf(walked, 0), footOf(walked, 1)];
    const nearing = smoothFraction(clamp(gape / widest, 0, 1));
    // It drops onto each foot as it comes down, the harder onto the good one.
    const drop = 0.055 * jerk(share, 0.03) + 0.03 * jerk(share, 0.58);
    const caught = jerk(share, 0.1);
    const twitch = jerk(shareOf(walked, stride * 2.7, 0.3), 0.4) - 0.6 * jerk(shareOf(walked, stride * 1.9, 0), 0.7);
    return {
        hips: [-0.07 * Math.cos(turn), 0.86 - drop, 0.05 * Math.sin(turn)],
        trunk: {
            lean: 0.46 + 0.1 * Math.sin(turn + 0.5) - 0.07 * caught - 0.1 * nearing,
            roll: 0.1 + 0.15 * Math.cos(turn),
        },
        head: { pitch: headPitch + 0.18 - 0.35 * twitch, yaw: headYaw + 0.3 * twitch, roll: 0.34 - 0.55 * twitch },
        wrists: [
            lerp3([-0.5, 0.8, 0.4 - 0.1 * Math.sin(turn)], [-0.16, 1.42, 0.28], nearing),
            lerp3([0.44, 0.46, 0.42 + 0.2 * Math.sin(turn)], [0.2, 1.38, 0.3], nearing),
        ],
        elbows: [
            [-1, 0.25, -0.55],
            [0.9, 0.15, -0.7],
        ],
        ankles: [
            [-0.17, ankleHeight + good.up, good.ahead + 0.02],
            [0.24, ankleHeight + splint.up, splint.ahead * 0.8 - 0.14],
        ],
        knees: [
            [-0.12, 0, 1],
            [0.6, 0, 0.8],
        ],
    };
};

/** On its knees, on the way up from where it lay, propped on its crane's arm. */
const kneeling = ({ headYaw, headPitch }: BeastPose): MachineHold => ({
    hips: [-0.04, 0.52, -0.26],
    trunk: { lean: 0.95, roll: -0.12 },
    head: { pitch: headPitch - 0.1, yaw: headYaw, roll: 0.5 },
    wrists: [
        [-0.42, 0.42, 0.42],
        [0.46, 0.33, 0.56],
    ],
    elbows: [
        [-1, 0.4, -0.4],
        [1, 0.5, -0.4],
    ],
    ankles: [
        [-0.2, ankleHeight, 0.08],
        [0.34, 0.12, -0.72],
    ],
    knees: [
        [-0.2, 0.3, 1],
        [0.3, -0.4, 1],
    ],
});

/** Giving way, and coming down on the player with all its weight, its arms trailing useless behind it. */
const toppling = ({ headPitch, headYaw }: BeastPose): MachineHold => ({
    hips: [0, 0.9, 0.05],
    trunk: { lean: 0.72, roll: -0.16 },
    head: { pitch: headPitch, yaw: headYaw, roll: -0.3 },
    wrists: [
        [-0.6, 0.5, -0.1],
        [0.6, 0.45, -0.05],
    ],
    elbows: [
        [-1, 0.2, 0],
        [1, 0.4, 0],
    ],
    ankles: [
        [-0.18, ankleHeight, 0.05],
        [0.26, 0.16, -0.46],
    ],
    knees: [
        [-0.12, 0, 1],
        [0.5, 0, 0.9],
    ],
});

/** How every piece of it stands in `pose`, from the ground under it, facing +z: `low` is how far it lies as it fell. */
export const machineStanceIn = (pose: BeastPose): Map<MachinePiece, PieceStance> => {
    const low = clamp(pose.low, 0, 1);
    const kneels = kneeling(pose);
    const upright = betweenHolds(lurching(pose), kneels, smoothFraction(clamp(low * 2, 0, 1)));
    const lying = betweenHolds(upright, machineWrecks.fallen, smoothFraction(clamp(low * 2 - 1, 0, 1)));
    return machineStance(betweenHolds(lying, toppling(pose), pose.leap));
};

/** What of its feet came down, or began to scrape, as it walked from `before` to `after`. */
export const feetFallen = (before: BeastPose, after: BeastPose): { stamps: boolean; scrapes: boolean } => {
    const falls = (start: number) =>
        Math.floor(after.walked / stride - start) > Math.floor(before.walked / stride - start);
    return { stamps: falls(legs[0].start), scrapes: falls(legs[1].start + legs[1].planted) };
};
