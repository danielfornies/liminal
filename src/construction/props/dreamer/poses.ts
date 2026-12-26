import { cross, lerp3, minus, plus, times, unit } from '../../../shared/vectors';
import type { Vec3 } from '../../../types/geometry';
import type { Hand } from './hand';

/**
 * How the statue of the dreamer can be found, each pose telling something at a glance. It faces +z with the
 * floor at 0, and its arms and legs are given -x first.
 */
export const dreamerPoses = [
    'waiting',
    'sitting',
    'grieving',
    'pointing',
    'accusing',
    'stopping',
    'beckoning',
    'offering',
    'hushing',
    'listening',
    'coveringFace',
    'bowed',
    'holdingItself',
    'embracing',
    'crouching',
    'striding',
    'lookingBack',
    'looming',
    'facingWall',
    'unburdened',
    'atDoorRight',
    'atDoorLeft',
    'fleeing',
    'stumbling',
    'reaching',
] as const;
export type DreamerPose = (typeof dreamerPoses)[number];

/** An arm by where its wrist is, the way its elbow points, and its hand. */
type ArmPose = { wrist: Vec3; elbow: Vec3; hand: Hand };
/** A leg by where its ankle is, the way its knee points, and the way its toes do. */
type LegPose = { ankle: Vec3; knee: Vec3; toes: Vec3 };

type Pose = {
    hips: Vec3;
    /** The top of the spine. */
    neck: Vec3;
    /** How far the shoulders turn from the hips, in radians, towards +x. */
    twist?: number;
    /** How far the back rounds out behind the line from the hips to the neck, in metres. */
    hunch?: number;
    /** How the head tips forward, turns towards +x and leans to -x, in radians. */
    head?: Vec3;
    arms: readonly [ArmPose, ArmPose];
    legs: readonly [LegPose, LegPose];
    /** How low the coat hangs behind and beside the legs, and how far its foot is drawn aside. */
    coat: { hem: number; sweep?: readonly [number, number] };
};

const down: Vec3 = [0, -1, 0];
const forward: Vec3 = [0, 0, 1];

const atRest = (side: -1 | 1, wrist: Vec3 = [side * 0.262, 0.925, 0.05]): ArmPose => ({
    wrist,
    elbow: [side * 0.35, 0, -1],
    hand: { gesture: 'resting', fingers: [side * -0.06, -1, 0.12], palm: [-side, 0, -0.15] },
});

const standing = [
    { ankle: [-0.115, 0.085, 0], knee: forward, toes: [-0.25, 0, 1] },
    { ankle: [0.115, 0.085, 0.02], knee: forward, toes: [0.25, 0, 1] },
] as const satisfies readonly [LegPose, LegPose];

const upright = { hips: [0, 1.015, 0], neck: [0, 1.515, 0.005], legs: standing } satisfies Partial<Pose>;
const straightCoat = { hem: 0.42 } as const;

const seated = {
    hips: [0, 0.53, -0.02],
    legs: [
        { ankle: [-0.13, 0.085, 0.44], knee: [-0.12, 1, 0.6], toes: [-0.2, 0, 1] },
        { ankle: [0.13, 0.085, 0.4], knee: [0.12, 1, 0.6], toes: [0.2, 0, 1] },
    ],
    coat: { hem: 0.435 },
} satisfies Partial<Pose>;

/** `pose` as a looking-glass shows it: its left hand doing what its right one did. */
const mirrored = ({ hips, neck, twist = 0, hunch, head = [0, 0, 0], arms, legs, coat }: Pose): Pose => {
    const across = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
    const arm = ({ wrist, elbow, hand }: ArmPose): ArmPose => ({
        wrist: across(wrist),
        elbow: across(elbow),
        hand: { ...hand, fingers: across(hand.fingers), palm: across(hand.palm) },
    });
    const leg = ({ ankle, knee, toes }: LegPose): LegPose => ({
        ankle: across(ankle),
        knee: across(knee),
        toes: across(toes),
    });
    return {
        hips: across(hips),
        neck: across(neck),
        twist: -twist,
        hunch,
        head: [head[0], -head[1], -head[2]],
        arms: [arm(arms[1]), arm(arms[0])],
        legs: [leg(legs[1]), leg(legs[0])],
        coat: { hem: coat.hem, sweep: coat.sweep && [-coat.sweep[0], coat.sweep[1]] },
    };
};

/** Its right hand on the handle of a door beside it, its head bent to it. */
const atDoor: Pose = {
    ...upright,
    neck: [-0.02, 1.5, 0.045],
    hunch: 0.01,
    head: [0.3, -0.5, 0],
    arms: [
        {
            wrist: [-0.42, 1.1, 0.35],
            elbow: [-0.6, -1, -0.3],
            hand: { gesture: 'grasping', fingers: [-0.3, -0.12, 1], palm: [0.05, -1, -0.12] },
        },
        atRest(1),
    ],
    coat: straightCoat,
};

const poses: Record<DreamerPose, Pose> = {
    atDoorRight: atDoor,
    atDoorLeft: mirrored(atDoor),
    waiting: { ...upright, arms: [atRest(-1), atRest(1)], coat: straightCoat },
    sitting: {
        ...seated,
        neck: [0, 1, 0.08],
        hunch: 0.035,
        head: [0.36, 0.1, 0.14],
        arms: [
            {
                wrist: [-0.13, 0.665, 0.33],
                elbow: [-1, -0.3, -0.5],
                hand: { gesture: 'laid', fingers: [0.2, -0.14, 1], palm: down },
            },
            {
                wrist: [0.13, 0.665, 0.29],
                elbow: [1, -0.3, -0.5],
                hand: { gesture: 'laid', fingers: [-0.2, -0.12, 1], palm: down },
            },
        ],
    },
    grieving: {
        ...seated,
        neck: [0, 0.91, 0.28],
        hunch: 0.07,
        head: [1.05, 0, 0],
        arms: [
            {
                wrist: [-0.066, 0.838, 0.405],
                elbow: [-0.7, -1, 0],
                hand: { gesture: 'cupped', fingers: [0.14, 0.62, 0.8], palm: [0.25, 0.87, -0.5] },
            },
            {
                wrist: [0.066, 0.838, 0.405],
                elbow: [0.7, -1, 0],
                hand: { gesture: 'cupped', fingers: [-0.14, 0.62, 0.8], palm: [-0.25, 0.87, -0.5] },
            },
        ],
    },
    pointing: {
        ...upright,
        twist: -0.12,
        head: [0.02, 0.12, 0],
        arms: [
            {
                wrist: [-0.735, 1.465, 0.1],
                elbow: [0, -1, -0.3],
                hand: { gesture: 'pointing', fingers: [-1, 0.03, 0.12], palm: [0, -0.35, 1] },
            },
            atRest(1),
        ],
        coat: straightCoat,
    },
    accusing: {
        hips: [0, 0.995, 0.02],
        neck: [0, 1.455, 0.15],
        twist: 0.4,
        head: [0.2, 0, 0],
        arms: [
            {
                wrist: [-0.1, 1.465, 0.69],
                elbow: [-0.6, -1, 0],
                hand: { gesture: 'pointing', fingers: [0.03, 0, 1], palm: [0.55, -1, 0] },
            },
            {
                wrist: [0.31, 0.945, -0.13],
                elbow: [0.8, 0, -1],
                hand: { gesture: 'clenched', fingers: [0, -1, 0.15], palm: [-1, 0, -0.2] },
            },
        ],
        legs: [
            { ankle: [-0.11, 0.085, 0.24], knee: forward, toes: [-0.1, 0, 1] },
            { ankle: [0.13, 0.1, -0.24], knee: forward, toes: [0.35, -0.12, 1] },
        ],
        coat: { hem: 0.4, sweep: [0, -0.01] },
    },
    stopping: {
        ...upright,
        head: [0.03, 0, 0],
        arms: [
            {
                wrist: [-0.37, 1.495, 0.37],
                elbow: [-0.5, -1, 0],
                hand: { gesture: 'stopping', fingers: [-0.04, 1, -0.06], palm: forward },
            },
            atRest(1),
        ],
        coat: straightCoat,
    },
    beckoning: {
        ...upright,
        neck: [0, 1.515, -0.015],
        head: [0, -0.1, -0.13],
        arms: [
            {
                wrist: [-0.27, 1.255, 0.42],
                elbow: [-0.7, -1, 0],
                hand: { gesture: 'beckoning', fingers: [0.1, 0.75, 0.7], palm: [0.15, 0.8, -0.8] },
            },
            atRest(1),
        ],
        coat: straightCoat,
    },
    offering: {
        ...upright,
        neck: [0, 1.495, 0.07],
        hunch: 0.01,
        head: [0.12, 0, 0.12],
        arms: [
            {
                wrist: [-0.17, 1.115, 0.5],
                elbow: [-0.5, -1, -0.2],
                hand: { gesture: 'offering', fingers: [0.05, -0.08, 1], palm: [0.25, 1, 0.1] },
            },
            atRest(1),
        ],
        coat: straightCoat,
    },
    hushing: {
        ...upright,
        head: [0.08, 0, 0],
        arms: [
            {
                wrist: [-0.04, 1.43, 0.168],
                elbow: [-0.8, -1, 0.3],
                hand: { gesture: 'pointing', fingers: [0.16, 1, -0.05], palm: [1, -0.1, -0.5] },
            },
            atRest(1),
        ],
        coat: straightCoat,
    },
    listening: {
        ...upright,
        neck: [-0.03, 1.51, 0.02],
        head: [0.05, 0.35, 0.28],
        arms: [
            {
                wrist: [-0.24, 1.555, 0.09],
                elbow: [-1, -0.6, 0.2],
                hand: { gesture: 'cupped', fingers: [0.2, 1, -0.25], palm: [0.55, 0, 1] },
            },
            atRest(1),
        ],
        coat: straightCoat,
    },
    coveringFace: {
        ...upright,
        neck: [0, 1.5, 0.03],
        hunch: 0.02,
        head: [0.3, 0, 0],
        arms: [
            {
                wrist: [-0.068, 1.505, 0.205],
                elbow: [-0.7, -1, 0.35],
                hand: { gesture: 'cupped', fingers: [0.16, 1, 0.02], palm: [0.3, 0.05, -1] },
            },
            {
                wrist: [0.068, 1.505, 0.205],
                elbow: [0.7, -1, 0.35],
                hand: { gesture: 'cupped', fingers: [-0.16, 1, 0.02], palm: [-0.3, 0.05, -1] },
            },
        ],
        coat: straightCoat,
    },
    bowed: {
        ...upright,
        neck: [0, 1.435, 0.15],
        hunch: 0.065,
        head: [1.15, 0, 0.08],
        arms: [atRest(-1, [-0.2, 0.885, 0.2]), atRest(1, [0.2, 0.885, 0.2])],
        coat: straightCoat,
    },
    holdingItself: {
        ...upright,
        neck: [0, 1.49, 0.05],
        hunch: 0.025,
        head: [0.4, -0.15, 0.08],
        arms: [
            {
                wrist: [0.08, 1.255, 0.24],
                elbow: [-0.5, -1, 0.35],
                hand: { gesture: 'cupped', fingers: [1, 0.3, -0.18], palm: [-0.5, 0, -1] },
            },
            {
                wrist: [-0.07, 1.165, 0.275],
                elbow: [0.5, -1, 0.35],
                hand: { gesture: 'cupped', fingers: [-1, 0.25, -0.3], palm: [0.5, 0, -1] },
            },
        ],
        coat: straightCoat,
    },
    embracing: {
        ...upright,
        head: [0.03, 0, 0.1],
        arms: [
            {
                wrist: [-0.6, 1.275, 0.3],
                elbow: [-0.3, -1, -0.4],
                hand: { gesture: 'offering', fingers: [-0.75, 0.05, 0.7], palm: [0.6, 0.45, 0.7] },
            },
            {
                wrist: [0.6, 1.275, 0.3],
                elbow: [0.3, -1, -0.4],
                hand: { gesture: 'offering', fingers: [0.75, 0.05, 0.7], palm: [-0.6, 0.45, 0.7] },
            },
        ],
        coat: straightCoat,
    },
    crouching: {
        hips: [0, 0.3, -0.13],
        neck: [0, 0.72, 0.1],
        hunch: 0.06,
        head: [0.35, 0, 0],
        arms: [
            {
                wrist: [0.06, 0.5, 0.44],
                elbow: [-1, -0.2, 0],
                hand: { gesture: 'cupped', fingers: [1, -0.1, -0.05], palm: [0, 0, -1] },
            },
            {
                wrist: [-0.05, 0.42, 0.45],
                elbow: [1, -0.2, 0],
                hand: { gesture: 'cupped', fingers: [-1, -0.1, -0.05], palm: [0, 0, -1] },
            },
        ],
        legs: [
            { ankle: [-0.12, 0.085, 0.12], knee: [-0.1, 0.6, 1], toes: [-0.2, 0, 1] },
            { ankle: [0.12, 0.085, 0.12], knee: [0.1, 0.6, 1], toes: [0.2, 0, 1] },
        ],
        coat: { hem: 0.12, sweep: [0, -0.02] },
    },
    striding: {
        hips: [0, 0.975, 0],
        neck: [0, 1.465, 0.06],
        twist: 0.18,
        arms: [atRest(-1, [-0.25, 0.915, 0.24]), atRest(1, [0.27, 0.915, -0.2])],
        legs: [
            { ankle: [-0.1, 0.16, -0.37], knee: forward, toes: [-0.05, -0.55, 1] },
            { ankle: [0.1, 0.095, 0.36], knee: forward, toes: [0.05, 0.15, 1] },
        ],
        coat: { hem: 0.4, sweep: [0, -0.035] },
    },
    lookingBack: {
        ...upright,
        twist: 0.75,
        head: [0.1, 2.05, 0],
        arms: [atRest(-1, [-0.2, 0.935, 0.23]), atRest(1, [0.25, 0.925, -0.2])],
        legs: [
            { ankle: [-0.11, 0.11, -0.16], knee: forward, toes: [-0.15, -0.2, 1] },
            { ankle: [0.11, 0.085, 0.14], knee: forward, toes: [0.15, 0, 1] },
        ],
        coat: { hem: 0.42, sweep: [0, -0.015] },
    },
    looming: {
        hips: [0, 0.995, -0.06],
        neck: [0, 1.375, 0.27],
        hunch: 0.055,
        head: [0.3, 0, 0.34],
        arms: [
            {
                wrist: [-0.31, 0.985, 0.42],
                elbow: [-1, 0, -0.7],
                hand: { gesture: 'grasping', fingers: [0.1, -0.35, 1], palm: [0.5, -1, -0.2] },
            },
            {
                wrist: [0.31, 0.985, 0.42],
                elbow: [1, 0, -0.7],
                hand: { gesture: 'grasping', fingers: [-0.1, -0.35, 1], palm: [-0.5, -1, -0.2] },
            },
        ],
        legs: standing,
        coat: { hem: 0.42, sweep: [0, -0.015] },
    },
    facingWall: {
        hips: [0, 1.005, -0.02],
        neck: [0, 1.485, 0.11],
        hunch: 0.01,
        head: [0.45, 0, 0],
        arms: [
            {
                wrist: [-0.2, 1.475, 0.335],
                elbow: [-1, -1, 0],
                hand: { gesture: 'laid', fingers: [0.1, 1, 0.05], palm: forward },
            },
            {
                wrist: [0.2, 1.555, 0.335],
                elbow: [1, -1, 0],
                hand: { gesture: 'laid', fingers: [-0.1, 1, 0.05], palm: forward },
            },
        ],
        legs: standing,
        coat: straightCoat,
    },
    unburdened: {
        ...upright,
        neck: [0, 1.52, -0.005],
        head: [0.1, 0, 0.09],
        arms: [
            {
                wrist: [-0.3, 0.955, 0.12],
                elbow: [-0.5, 0, -1],
                hand: { gesture: 'offering', fingers: [-0.22, -1, 0.3], palm: [0.35, 0.25, 1] },
            },
            {
                wrist: [0.3, 0.955, 0.12],
                elbow: [0.5, 0, -1],
                hand: { gesture: 'offering', fingers: [0.22, -1, 0.3], palm: [-0.35, 0.25, 1] },
            },
        ],
        coat: straightCoat,
    },
    fleeing: {
        hips: [0, 0.955, 0.04],
        neck: [0, 1.415, 0.24],
        twist: 0.4,
        head: [0.05, 1.55, 0],
        arms: [
            {
                wrist: [-0.16, 1.2, 0.46],
                elbow: [-0.4, -1, -0.3],
                hand: { gesture: 'grasping', fingers: [0.2, 0.5, 1], palm: [1, 0, -0.2] },
            },
            {
                wrist: [0.34, 1.02, -0.3],
                elbow: [0.6, 0.2, -1],
                hand: { gesture: 'grasping', fingers: [0.1, -0.8, 0.4], palm: [-1, 0, -0.2] },
            },
        ],
        legs: [
            { ankle: [-0.1, 0.32, -0.56], knee: forward, toes: [-0.05, -0.9, 0.6] },
            { ankle: [0.09, 0.1, 0.44], knee: forward, toes: [0.05, 0.12, 1] },
        ],
        coat: { hem: 0.42, sweep: [0, -0.07] },
    },
    stumbling: {
        hips: [0, 0.78, -0.05],
        neck: [0, 1.1, 0.33],
        hunch: 0.04,
        head: [-0.25, 0, 0.1],
        arms: [
            {
                wrist: [-0.24, 0.57, 0.52],
                elbow: [-1, 0.2, -0.4],
                hand: { gesture: 'laid', fingers: [-0.1, -0.35, 1], palm: down },
            },
            {
                wrist: [0.44, 1.18, 0.58],
                elbow: [0.6, -1, 0],
                hand: { gesture: 'stopping', fingers: [0.2, 0.8, 0.5], palm: [0, -0.5, 1] },
            },
        ],
        legs: [
            { ankle: [-0.11, 0.17, -0.6], knee: [0, -0.4, 1], toes: [-0.05, -0.7, 1] },
            { ankle: [0.11, 0.085, 0.3], knee: [0.1, 0.4, 1], toes: [0.1, 0, 1] },
        ],
        coat: { hem: 0.3, sweep: [0, -0.05] },
    },
    reaching: {
        hips: [0, 0.6, -0.12],
        neck: [0, 1.05, 0.14],
        hunch: 0.03,
        twist: -0.25,
        head: [-0.18, 0, 0.08],
        arms: [
            {
                wrist: [-0.36, 1.36, 0.5],
                elbow: [-0.7, -1, 0],
                hand: { gesture: 'stopping', fingers: [-0.1, 0.75, 0.65], palm: [0, -0.65, 0.75] },
            },
            {
                wrist: [0.26, 0.62, 0.32],
                elbow: [1, 0, -0.5],
                hand: { gesture: 'laid', fingers: [-0.2, -0.2, 1], palm: down },
            },
        ],
        legs: [
            { ankle: [-0.12, 0.13, -0.58], knee: [-0.1, -1, 0.5], toes: [0, -0.8, 0.5] },
            { ankle: [0.13, 0.085, 0.26], knee: [0.12, 1, 0.6], toes: [0.15, 0, 1] },
        ],
        coat: { hem: 0.12, sweep: [0, -0.04] },
    },
};

/** The two bones of a limb, their joint bent the way asked. */
export type Bones = { root: Vec3; joint: Vec3; end: Vec3 };

/** A pose worked out to the bone: where every joint of the body stands. */
export type DreamerBody = {
    hips: Vec3;
    neck: Vec3;
    /** Along the spine, from the hips to the neck. */
    up: Vec3;
    twist: number;
    hunch: number;
    head: { at: Vec3; turn: Vec3 };
    /** The forearm and hand of an arm may have come away from its elbow, `apart` by so much. */
    arms: readonly { side: -1 | 1; bones: Bones; hand: Hand; apart?: Vec3 }[];
    legs: readonly { bones: Bones; toes: Vec3 }[];
    coat: Pose['coat'];
};

const lengths = { upperArm: 0.29, forearm: 0.27, thigh: 0.4775, shin: 0.4775 };

/** Bends a limb of two bones, `upper` and `lower` long, from `root` to `end`, its joint out towards `out`. */
const bent = (root: Vec3, end: Vec3, out: Vec3, upper: number, lower: number): Bones => {
    const reach = minus(end, root);
    const span = Math.min(Math.hypot(...reach), (upper + lower) * 0.999);
    const along = unit(reach);
    const share = (upper * upper - lower * lower + span * span) / (2 * span);
    const lift = Math.sqrt(Math.max(0, upper * upper - share * share));
    const aside = unit(minus(out, times(along, along[0] * out[0] + along[1] * out[1] + along[2] * out[2])));
    return {
        root,
        joint: plus(root, plus(times(along, share), times(aside, lift))),
        end: plus(root, times(along, span)),
    };
};

/** Where every joint stands in `pose`. */
export const dreamerBody = (pose: DreamerPose): DreamerBody => {
    const { hips, neck, twist = 0, hunch = 0, head = [0, 0, 0], arms, legs, coat } = poses[pose];
    const up = unit(minus(neck, hips));
    const ahead = unit(cross([1, 0, 0], up));
    const across = plus(times([1, 0, 0], Math.cos(twist)), times(ahead, -Math.sin(twist)));
    const shoulders = plus(lerp3(hips, neck, 0.82), times(ahead, -hunch * 0.4));
    const [nod, turn, lean] = head;
    const crown: Vec3 = [-Math.sin(lean) * Math.cos(nod), Math.cos(lean) * Math.cos(nod), 0];
    const tipped: Vec3 = [crown[0] + Math.sin(turn) * Math.sin(nod), crown[1], Math.cos(turn) * Math.sin(nod)];
    return {
        hips,
        neck,
        up,
        twist,
        hunch,
        head: {
            at: plus(neck, plus(times(unit(plus(up, tipped)), 0.065), times(tipped, 0.105))),
            turn: [nod, turn, lean],
        },
        arms: ([-1, 1] as const).map((side, index) => {
            const { wrist, elbow, hand } = arms[index];
            const root = plus(shoulders, times(across, side * 0.157));
            return { side, bones: bent(root, wrist, elbow, lengths.upperArm, lengths.forearm), hand };
        }),
        legs: ([-1, 1] as const).map((side, index) => {
            const { ankle, knee, toes } = legs[index];
            const root = plus(hips, [side * 0.09, -0.02, 0]);
            return { bones: bent(root, ankle, knee, lengths.thigh, lengths.shin), toes: unit(toes) };
        }),
        coat,
    };
};
