import type { Hunt, Spring } from '../design/huntingBeasts';
import type { BeastStanding } from '../rendering/BeastFigure';
import type { BeastPose } from '../rendering/beastPose';
import { huntingWolfHead } from '../rendering/wolfGait';
import { clamp, dampFactor, lerp, smoothstep, turnTo } from '../shared/math';
import type { WolfBreed } from '../types/chunk';
import type { Vec3 } from '../types/geometry';

/**
 * How a wolf springs: how much faster than evenly it lets go, and how soon it is stretched out. Its jaws, in radians, as it
 * snarls, as it gapes, and as they close round a face, and the seconds before the end at which it begins to bite.
 */
const springConfig = {
    bursts: 1.8,
    uncoils: 3.5,
    jaws: { snarls: 0.35, gapes: 0.8, closes: 0.6, bites: 0.17 },
    /**
     * Its head, `looms` as it stands over them and `bites` as it has them between its jaws: how far over their eyes it is and
     * how much further off than it landed, told from its own size, and how far it is thrown back, as a share of its gape.
     */
    head: {
        looms: { over: 0.1, off: 0.05, thrownBack: 0 },
        bites: { over: 0.07, off: -0.1, thrownBack: 0.6 },
    },
    /** How fast it follows someone it stands over, a second. */
    follows: 20,
} as const;

/** Someone it springs at: where they stand, and how high over that their eyes are. */
export type Sprung = { feet: Vec3; eyeHeight: number; deltaSeconds: number };

/** A wolf about to spring: one that only looks where its `breed` is not said. */
export type Springer = Pick<BeastStanding, 'feet' | 'turn' | 'size'> & {
    breed?: WolfBreed;
    hunt: Hunt;
    pose: BeastPose;
};

/**
 * How far a wolf is into its spring, `seconds` after it caught the player: how far it is crouched for it, how far it has
 * sprung, fastest as it lets go, how far its jaws are open, and how far it has them between those, from 0 to 1.
 */
export const springAt = (
    seconds: number,
    { gathers, flies, over }: Spring,
): Pick<BeastPose, 'coil' | 'leap' | 'gape'> & { bitten: number } => {
    const { bursts, uncoils, jaws } = springConfig;
    const lands = gathers + flies;
    const ends = lands + over;
    const sprung = clamp((seconds - gathers) / flies, 0, 1);
    const bitten = smoothstep(ends - jaws.bites, ends, seconds);
    const opened = lerp(
        jaws.snarls * smoothstep(0, gathers * 0.6, seconds),
        jaws.gapes,
        smoothstep(gathers, lands, seconds),
    );
    return {
        coil: sprung ? Math.max(0, 1 - sprung * uncoils) : 1 - (1 - clamp(seconds / gathers, 0, 1)) ** 2,
        leap: 1 - (1 - sprung) ** bursts,
        gape: lerp(opened, jaws.closes, bitten),
        bitten,
    };
};

/** Where the head of a wolf is, in the world. */
export const headOf = ({ feet: [x, y, z], turn, size = 1, pose, breed = 'watchful' }: Omit<Springer, 'hunt'>): Vec3 => {
    const [, up, ahead] = huntingWolfHead(pose, breed);
    return [x + Math.sin(turn) * ahead * size, y + up * size, z + Math.cos(turn) * ahead * size];
};

/**
 * How a wolf that has sprung holds its body for its head to be `up` over its feet, told from its own size: down on its belly,
 * on its legs or its front thrown up, and how far short of that it stays.
 */
const holdingHeadAt = (
    { pose, breed = 'watchful' }: Pick<Springer, 'pose' | 'breed'>,
    up: number,
): Pick<BeastPose, 'low' | 'rear'> & { short: number } => {
    const at = (low: number, rear: number) => huntingWolfHead({ ...pose, coil: 0, leap: 1, low, rear }, breed)[1];
    const level = at(0, 0);
    if (up < level) return { low: clamp((level - up) / (level - at(1, 0)), 0, 1), rear: 0, short: 0 };

    const highest = at(0, 1);
    return { low: 0, rear: clamp((up - level) / (highest - level), 0, 1), short: Math.max(0, up - highest) };
};

/**
 * Has a wolf that caught someone `hunt.seconds` ago spring at them, wherever they are now. It stays where it is until it lets
 * go, and its jaws are before their eyes as its leap ends. Then it stands over them, and goes down with them.
 */
export const springAtFace = (
    wolf: Springer,
    { feet, eyeHeight, deltaSeconds }: Sprung,
    { stops, springs }: { stops: number; springs: Spring },
): void => {
    const { head, follows } = springConfig;
    const { size = 1, pose: before } = wolf;
    const { bitten, ...sprung } = springAt(wolf.hunt.seconds, springs);
    const { looms, bites } = head;
    const [over, off, thrownBack] = (['over', 'off', 'thrownBack'] as const).map((of) =>
        lerp(looms[of], bites[of], bitten),
    );
    // The share of what is left of its way that it makes now.
    const share = before.leap < 1 ? (sprung.leap - before.leap) / (1 - before.leap) : dampFactor(follows, deltaSeconds);
    const [dx, dz] = [feet[0] - wolf.feet[0], feet[2] - wolf.feet[2]];
    const length = Math.max(Math.hypot(dx, dz), 1e-6);
    const step = (length - (stops + off) * size) * share;
    const held = holdingHeadAt(wolf, eyeHeight / size + over);
    wolf.feet = [
        wolf.feet[0] + (dx / length) * step,
        wolf.feet[1] + (feet[1] + held.short * size - wolf.feet[1]) * share,
        wolf.feet[2] + (dz / length) * step,
    ];
    wolf.turn += turnTo(wolf.turn, Math.atan2(dx, dz)) * dampFactor(24, deltaSeconds);
    wolf.pose = {
        ...before,
        ...sprung,
        low: lerp(before.low, held.low, share),
        rear: lerp(before.rear, held.rear, share),
        headYaw: lerp(before.headYaw, 0, dampFactor(12, deltaSeconds)),
    };
    const [x, y, z] = headOf(wolf);
    const down = Math.atan2(y - feet[1] - eyeHeight, Math.max(Math.hypot(feet[0] - x, feet[2] - z), 0.3 * size));
    wolf.pose.headPitch = lerp(
        before.headPitch,
        clamp(down - sprung.gape * thrownBack, -0.9, 0.7),
        dampFactor(18, deltaSeconds),
    );
};
