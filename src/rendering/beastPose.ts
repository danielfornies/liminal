import { lerp, smoothFraction } from '../shared/math';

/**
 * How a beast that hunts holds itself now: metres `walked`, where it looks, how open its jaws are, how far into its
 * leap it is and how far it is gathered for one, how far it has reared up on its hind legs, or a wolf thrown its front up as it
 * springs, and how far it is down on its belly under a low roof, if its kind does either. Down there it folds round corners: its hindquarters lie `bend` radians from the way it faces.
 */
export type BeastPose = {
    walked: number;
    headYaw: number;
    headPitch: number;
    gape: number;
    leap: number;
    coil: number;
    rear: number;
    low: number;
    bend: number;
};

/** How far a beast stands on its hind legs, which it cannot down on its belly. */
export const rearedUp = ({ rear, low }: BeastPose): number => rear * (1 - low);

/** A gait: metres from one fall of a foot to its next, the share of that it stays down, and how it is lifted and folded. */
export type Gait = { stride: number; planted: number; lift: number; fold: number };

/** How far through its stride a foot is that sets down at `start`, both as shares of one. */
export const shareOf = (walked: number, stride: number, start: number): number => {
    const share = (walked / stride - start) % 1;
    return share < 0 ? share + 1 : share;
};

/** Where a foot is `share` of the way through its stride: how far ahead of where it hangs, how high, and how folded. */
export const footAt = (
    share: number,
    { stride, planted, lift, fold }: Gait,
): { ahead: number; up: number; fold: number } => {
    const reach = (stride * planted) / 2;
    if (share < planted) return { ahead: lerp(reach, -reach, share / planted), up: 0, fold: 0 };

    const through = (share - planted) / (1 - planted);
    const arc = Math.sin(through * Math.PI);
    return { ahead: lerp(-reach, reach, smoothFraction(through)), up: lift * arc, fold: fold * arc };
};
