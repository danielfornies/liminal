import type { BeastPose } from '../beastPose';

/** A beast standing still, but for `changes`. */
export const pose = (changes: Partial<BeastPose> = {}): BeastPose => ({
    walked: 0,
    headYaw: 0,
    headPitch: 0,
    gape: 0.1,
    leap: 0,
    coil: 0,
    rear: 0,
    low: 0,
    bend: 0,
    ...changes,
});
