import { Euler, Matrix4, Vector3 } from 'three';
import { cross, minus, plus, times, unit } from '../../../shared/vectors';
import type { Vec3 } from '../../../types/geometry';
import { ellipsoid, placed, roundBox, roundCone, type Solid, smoothUnion } from '../../sculpt/sdf';

/** What a hand says: hanging at rest, pointing, held up to stop someone, asking them nearer, and so on. */
const gestures = [
    'resting',
    'pointing',
    'stopping',
    'beckoning',
    'offering',
    'laid',
    'cupped',
    'grasping',
    'clenched',
] as const;
type Gesture = (typeof gestures)[number];

/** How a hand is held: the way its fingers run on from the wrist, and the way its palm faces. */
export type Hand = { gesture: Gesture; fingers: Vec3; palm: Vec3 };

/**
 * How far each finger curls into the palm, first finger to little finger, in radians a joint; how far they
 * fan apart; and the way the thumb's two bones run, away from the hand along x, up the fingers and into the palm.
 */
type Shape = {
    curls: readonly [number, number, number, number];
    fan: number;
    thumb: readonly [Vec3, Vec3];
    size: number;
};

const shapes: Record<Gesture, Shape> = {
    resting: {
        curls: [0.24, 0.3, 0.36, 0.42],
        fan: 0.02,
        thumb: [
            [0.35, 0.9, 0.35],
            [0.05, 1, 0.3],
        ],
        size: 1.08,
    },
    pointing: {
        curls: [0.03, 1.45, 1.5, 1.52],
        fan: 0,
        thumb: [
            [0.25, 0.75, 0.75],
            [-0.75, 0.45, 0.4],
        ],
        size: 1.2,
    },
    stopping: {
        curls: [0, 0, 0, 0.03],
        fan: 0.12,
        thumb: [
            [0.95, 0.55, 0.15],
            [0.7, 0.8, 0],
        ],
        size: 1.2,
    },
    beckoning: {
        curls: [0.3, 0.52, 0.66, 0.78],
        fan: 0.05,
        thumb: [
            [0.8, 0.7, 0.2],
            [0.4, 1, 0.1],
        ],
        size: 1.14,
    },
    offering: {
        curls: [0.08, 0.13, 0.18, 0.24],
        fan: 0.07,
        thumb: [
            [0.95, 0.6, 0.2],
            [0.6, 0.9, 0.1],
        ],
        size: 1.14,
    },
    laid: {
        curls: [0.08, 0.08, 0.1, 0.12],
        fan: 0.05,
        thumb: [
            [0.7, 0.85, 0.1],
            [0.3, 1, 0.1],
        ],
        size: 1.08,
    },
    cupped: {
        curls: [0.26, 0.26, 0.28, 0.32],
        fan: 0,
        thumb: [
            [0.6, 0.85, 0.3],
            [0.1, 1, 0.25],
        ],
        size: 1.12,
    },
    grasping: {
        curls: [0.42, 0.46, 0.5, 0.52],
        fan: 0.15,
        thumb: [
            [0.9, 0.5, 0.5],
            [0.3, 0.8, 0.7],
        ],
        size: 1.18,
    },
    clenched: {
        curls: [1.4, 1.45, 1.5, 1.52],
        fan: 0,
        thumb: [
            [0.25, 0.8, 0.75],
            [-0.75, 0.4, 0.45],
        ],
        size: 1.14,
    },
};

/** Each finger's place across the palm and along it, and its length, in metres, first finger to little finger. */
const fingers = [
    { across: 0.031, along: 0.09, length: 0.08 },
    { across: 0.0105, along: 0.095, length: 0.088 },
    { across: -0.0105, along: 0.092, length: 0.082 },
    { across: -0.031, along: 0.083, length: 0.065 },
] as const;

/** The three bones of a finger, as shares of its length. */
const bones = [0.44, 0.31, 0.25];

const fingerSolid = (index: number, curl: number, fan: number, side: number): Solid => {
    const { across, along, length } = fingers[index];
    const lean = side * fan * (1.5 - index);
    const parts: Solid[] = [];
    let from: Vec3 = [side * across, along - 0.008, 0];
    let bend = curl * 0.75;
    for (const [bone, share] of bones.entries()) {
        const direction: Vec3 = [Math.sin(lean) * Math.cos(bend), Math.cos(lean) * Math.cos(bend), Math.sin(bend)];
        const to = plus(from, times(direction, length * share));
        parts.push(roundCone(from, to, 0.0098 - bone * 0.0009, 0.0089 - bone * 0.0009));
        // The knuckle it bends at, standing out on the back of the hand.
        const knuckle = bone ? 0.0098 - bone * 0.0008 : 0.0104;
        parts.push(ellipsoid(plus(from, [0, bone ? 0 : 0.006, bone ? -0.0012 : -0.0055]), [knuckle, knuckle, knuckle]));
        from = to;
        bend += curl * (bone ? 0.8 : 1.1);
    }
    return smoothUnion(0.004, ...parts);
};

/** A hand with its wrist at the origin, fingers along +y and palm towards +z; `side` is where its thumb lies along x. */
const restingHand = ({ curls, fan, thumb }: Shape, side: -1 | 1): Solid => {
    const [knuckle, tip] = thumb.map(([x, y, z]) => unit([side * x, y, z]));
    const root: Vec3 = [side * 0.03, 0.026, 0.006];
    const joint = plus(root, times(knuckle, 0.047));
    const palm = smoothUnion(
        0.016,
        roundCone([0, -0.004, 0], [0, 0.02, 0], 0.026, 0.027),
        roundBox([0, 0.05, 0], [0.042, 0.049, 0.0145], 0.013),
        ellipsoid([side * 0.026, 0.034, 0.01], [0.018, 0.032, 0.015]),
        ellipsoid([side * -0.028, 0.034, 0.008], [0.014, 0.034, 0.013]),
    );
    // The tendons that run from the wrist to each knuckle, under the skin of its back.
    const tendons = fingers.map(({ across, along }) =>
        roundCone([side * across * 0.35, 0.016, -0.0145], [side * across, along, -0.0125], 0.0035, 0.0045),
    );
    const thumbSolid = smoothUnion(
        0.004,
        roundCone(root, joint, 0.0145, 0.0112),
        roundCone(joint, plus(joint, times(tip, 0.034)), 0.0112, 0.0092),
    );
    return smoothUnion(
        0.006,
        smoothUnion(0.005, palm, ...tendons),
        thumbSolid,
        smoothUnion(0.0015, ...curls.map((curl, index) => fingerSolid(index, curl, fan, side))),
    );
};

/** A hand at the end of the arm from `elbow` to `wrist`, with as much of that arm as its sleeve hides, on the `side` of the body it hangs from: -1 for the arm at -x, 1 for the one at +x. */
export const handSolid = (elbow: Vec3, wrist: Vec3, { gesture, fingers: along, palm }: Hand, side: -1 | 1): Solid => {
    const up = unit(along);
    const facing = unit(minus(palm, times(up, up[0] * palm[0] + up[1] * palm[1] + up[2] * palm[2])));
    const basis = new Matrix4().makeBasis(
        new Vector3(...cross(up, facing)),
        new Vector3(...up),
        new Vector3(...facing),
    );
    const { x, y, z } = new Euler().setFromRotationMatrix(basis, 'YXZ');
    const shape = shapes[gesture];
    const forearm = roundCone(plus(wrist, times(unit(minus(elbow, wrist)), 0.09)), wrist, 0.031, 0.0275);
    const hand = placed(restingHand(shape, side === -1 ? 1 : -1), { at: wrist, turn: [x, y, z], scale: shape.size });
    return smoothUnion(0.014, hand, forearm);
};
