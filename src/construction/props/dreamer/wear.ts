import type { Vec3 } from '../../../types/geometry';
import { displace, roundCone, type Solid, subtract, valueNoise } from '../../sculpt/sdf';
import { softened, wornBack } from '../../sculpt/weathering';
import { cross, lerp3, minus, plus, times, unit } from '../figures';
import { brokenOff, roundedMax } from './cloth';
import type { Bones, DreamerBody, DreamerPose } from './poses';

/**
 * How the statue wears away under someone who keeps running from it: its folds and fingers run together, its hair
 * and hood lose their edges, and pieces of it are gone, as from stone left out in the rain for centuries.
 */

/** How far one step of wear has gone, in metres where it is a length. */
type Wear = {
    /** The finest detail left in the cloth, in what lies round the neck, in the head and in the hands. */
    cloth: number;
    neck: number;
    head: number;
    hand: number;
    /** How deep the worst hollows of its face are. */
    depth: number;
    /** How much of its hands is left, from the wrist to the fingertips. */
    fingers: number;
    /** How big the pieces gone from its coat are. */
    bite: number;
    /** Whether the arm at its left has broken off below the elbow. */
    armless: boolean;
};

const steps: readonly Wear[] = [
    { cloth: 0.009, neck: 0.007, head: 0.0045, hand: 0.0045, depth: 0.009, fingers: 0.97, bite: 0.06, armless: false },
    { cloth: 0.014, neck: 0.011, head: 0.0065, hand: 0.0075, depth: 0.016, fingers: 0.88, bite: 0.09, armless: false },
    { cloth: 0.02, neck: 0.016, head: 0.009, hand: 0.0105, depth: 0.024, fingers: 0.8, bite: 0.13, armless: true },
];

/** Which step of wear a `wear` from 0 to 1 comes nearest: 0 for none, up to 3. */
export const wearStep = (wear: number): number => Math.round(Math.min(Math.max(wear, 0), 1) * steps.length);

export const wearAt = (step: number): Wear => steps[step - 1];

/** The poses that say what they say with their hands, and so never lose one. */
const keepingHands: ReadonlySet<DreamerPose> = new Set(['pointing', 'stopping']);

/** The share of its fingers left in `pose`: a hand the whole pose hangs on keeps nearly all of them. */
export const fingersLeft = (pose: DreamerPose, { fingers }: Wear): number =>
    keepingHands.has(pose) ? Math.max(fingers, 0.93) : fingers;

/** The body as `wear` leaves it: with one forearm broken off short, where the pose can spare it. */
export const wornBody = (body: DreamerBody, pose: DreamerPose, { armless }: Wear): DreamerBody =>
    armless && !keepingHands.has(pose)
        ? { ...body, arms: body.arms.map((arm) => (arm.side === 1 ? { ...arm, broken: 0.42 } : arm)) }
        : body;

/**
 * A solid's face worn back `depth` deep, its detail finer than `spread` gone, meshed with cubes of `cell`. Thin parts would
 * wear through first, so it is given a little of `spread` back all over.
 */
export const weathered = (solid: Solid, cell: number, spread: number, depth: number): Solid =>
    displace(
        softened(solid, cell, spread),
        (x, y, z) => spread * 0.45 - wornBack([x, y, z], depth, Math.max(cell * 2.2, 0.022)),
        0.012,
    );

/** The cloth of an arm broken off, down to the rough face of the break, and everything near it left alone. */
const snapped = (cloth: Solid, { joint, end }: Bones, share: number): Solid => {
    const at = lerp3(joint, end, share);
    const along = minus(end, joint);
    const lost = brokenOff(roundCone(at, end, 0.08, 0.08), at, times(along, -1));
    return subtract(cloth, lost);
};

/** The sleeves of the coat or of the sweatshirt, broken off short where an arm is. */
export const armsSnapped = (cloth: Solid, { arms }: DreamerBody): Solid =>
    arms.reduce((left, { bones, broken }) => (broken ? snapped(left, bones, broken) : left), cloth);

/** The coat with pieces broken from the corners of its hem and later from one shoulder, `bite` metres across. */
export const bitten = (coat: Solid, { hips, arms, coat: { hem } }: DreamerBody, bite: number): Solid => {
    const shoulder = arms[0].bones.root;
    const pieces: readonly (readonly [Vec3, number])[] = [
        [[hips[0] + 0.17, hem - 0.01, hips[2] + 0.13], bite],
        [[hips[0] - 0.2, hem - 0.02, hips[2] - 0.06], bite * 0.75],
        [plus(shoulder, [-0.085, 0.075, -0.05]), bite * 0.6],
    ];
    return {
        field: (x, y, z) => {
            let distance = coat.field(x, y, z);
            for (const [at, size] of pieces) {
                const away = Math.hypot(x - at[0], (y - at[1]) * 0.8, z - at[2]);
                if (away > size * 1.6) continue;

                distance = roundedMax(0.012, distance, size * (1 + 0.32 * valueNoise(x * 12, y * 12, z * 12)) - away);
            }
            return distance;
        },
        bounds: coat.bounds,
    };
};

/** A hand with only the share `fingers` of its length left from the `wrist` along its fingers, broken off uneven. */
export const fingersLost = (hand: Solid, wrist: Vec3, along: Vec3, palm: Vec3, fingers: number): Solid => {
    const reach = unit(along);
    // It slants towards the little finger, as the weakest go first.
    const slant = plus(reach, times(unit(cross(reach, palm)), 0.3));
    return brokenOff(hand, plus(wrist, times(reach, 0.215 * fingers)), slant);
};
