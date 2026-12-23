import type { MaterialKey } from '../../../materials/materialCatalog';
import { lerp, smoothstep } from '../../../shared/math';
import type { Vec3 } from '../../../types/geometry';
import { displace, type Field, roundCone, type Solid, valueNoise } from '../../sculpt/sdf';
import { softened, wornBack } from '../../sculpt/weathering';
import { cross, plus, times, unit } from '../figures';
import { brokenOff, roundedMax } from './cloth';
import type { DreamerBody, DreamerPose } from './poses';

/**
 * How the statue wears away under someone who keeps running from it: its folds and fingers run together, its hair
 * and hood lose their edges, and pieces of it are gone, as from stone left out in the rain for centuries.
 */

/** A piece broken away: the middle of what is gone and how far round it, in metres. */
type Piece = readonly [at: Vec3, size: number];

/** How far one step of wear has gone, in metres where it is a length. */
export type Wear = {
    /** What rain and years have made of the stone. */
    stone: MaterialKey;
    /** The finest detail left in the cloth, in what lies round the neck, in the head and in the hands. */
    cloth: number;
    neck: number;
    head: number;
    hand: number;
    /** How deep the worst hollows of its face are. */
    depth: number;
    /** How much of its hands is left, from the wrist to the fingertips. */
    fingers: number;
    /** The pieces gone from the coat, from the hips across, up from its hem and forward. */
    chips: readonly Piece[];
    /** How much of the coat below the waist has broken off, on the side of its right hand and of its left. */
    hem: readonly [number, number];
    /** The pieces gone from its hood, in the trunk's own `u`, `v` and `w`. */
    hood: readonly Piece[];
    /** Whether the arm at its left has broken off below the elbow, and the side of its head sheared away. */
    maimed: boolean;
};

const steps: readonly Wear[] = [
    {
        stone: 'wornStoneStained',
        cloth: 0.009,
        neck: 0.007,
        head: 0.0045,
        hand: 0.0045,
        depth: 0.011,
        fingers: 0.95,
        chips: [
            [[0.16, 0.01, 0.12], 0.185],
            [[-0.21, 0, -0.05], 0.07],
            [[-0.075, 0.3, 0.17], 0.035],
            [[0.08, 0.47, 0.16], 0.03],
        ],
        hem: [0, 0],
        hood: [],
        maimed: false,
    },
    {
        stone: 'wornStoneWeathered',
        cloth: 0.013,
        neck: 0.01,
        head: 0.0065,
        hand: 0.0075,
        depth: 0.018,
        fingers: 0.86,
        chips: [
            [[-0.2, 0, 0.1], 0.09],
            [[-0.075, 0.3, 0.17], 0.05],
            [[-0.25, 0.72, -0.04], 0.07],
        ],
        hem: [0, 0.8],
        hood: [
            [[0.085, 0.51, 0.06], 0.062],
            [[0.1, 0.45, -0.17], 0.07],
        ],
        maimed: false,
    },
    {
        stone: 'wornStoneBlackened',
        cloth: 0.019,
        neck: 0.014,
        head: 0.009,
        hand: 0.0105,
        depth: 0.026,
        fingers: 0.78,
        chips: [
            [[-0.075, 0.42, 0.17], 0.06],
            [[-0.25, 0.73, -0.04], 0.09],
        ],
        hem: [0.62, 0.92],
        hood: [
            [[0.085, 0.51, 0.06], 0.075],
            [[0.1, 0.45, -0.17], 0.1],
        ],
        maimed: true,
    },
];

/** Which step of wear a `wear` from 0 to 1 comes nearest: 0 for none, up to 3. */
export const wearStep = (wear: number): number => Math.round(Math.min(Math.max(wear, 0), 1) * steps.length);

/** What `wear` from 0 to 1 has done to the statue, or nothing yet. */
export const wearAt = (wear: number): Wear | undefined => steps[wearStep(wear) - 1];

/** The poses that say what they say with their hands, and so never lose one. */
const keepingHands: ReadonlySet<DreamerPose> = new Set([
    'pointing',
    'stopping',
    'offering',
    'atDoorRight',
    'atDoorLeft',
]);

/** The share of its fingers left in `pose`: a hand the whole pose hangs on keeps nearly all of them. */
export const fingersLeft = (pose: DreamerPose, { fingers }: Wear): number =>
    keepingHands.has(pose) ? Math.max(fingers, 0.93) : fingers;

/** The body as `wear` leaves it: with one forearm broken off short, where the pose can spare it. */
export const wornBody = (body: DreamerBody, pose: DreamerPose, { maimed }: Wear): DreamerBody =>
    maimed && !keepingHands.has(pose)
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

/** A solid with `pieces` broken out of it, their edges hardly rounded. */
export const chipped = (solid: Solid, pieces: readonly Piece[]): Solid => ({
    field: (x, y, z) => {
        let distance = solid.field(x, y, z);
        for (const [at, size] of pieces) {
            const away = Math.hypot(x - at[0], y - at[1], z - at[2]);
            if (away > size * 1.6) continue;

            distance = roundedMax(0.008, distance, size * (1 + 0.35 * valueNoise(x * 14, y * 14, z * 14)) - away);
        }
        return distance;
    },
    bounds: solid.bounds,
});

/**
 * The coat with its lower part broken off in rough stone faces, as far up on each side as `wear` says, and chipped.
 * Its sleeves stay whole down to the hands, for a hand may hang lower than the break.
 */
export const brokenCoat = (coat: Solid, { arms, hips, up, coat: { hem } }: DreamerBody, wear: Wear): Solid => {
    const drop = hips[1] + up[1] * 0.12 - hem;
    const [right, left] = wear.hem.map((share) => share * drop);
    const below: Solid = {
        field: (x, y, z) => {
            const distance = coat.field(x, y, z);
            if (!left || y > hem + drop * 1.3) return distance;

            const across = x - hips[0];
            const height = lerp(right, left, smoothstep(-0.07, 0.05, across + 0.3 * (z - hips[2])));
            const rough = 0.03 * valueNoise(x * 9, y * 9, z * 9) + 0.012 * valueNoise(x * 27, y * 27, z * 27);
            return roundedMax(0.006, distance, (hem + height + (height ? rough : -1) - y) * 0.7);
        },
        bounds: coat.bounds,
    };
    const broken = chipped(
        below,
        wear.chips.map(([[x, y, z], size]) => [[hips[0] + x, hem + y, hips[2] + z], size]),
    );
    const sleeves = arms
        .filter((arm) => !arm.broken)
        .map(({ bones: { joint, end } }) => roundCone(joint, end, 0.074, 0.069));
    const kept: Field = (x, y, z) => Math.min(...sleeves.map((sleeve) => sleeve.field(x, y, z)));
    return {
        field: (x, y, z) => {
            const distance = broken.field(x, y, z);
            const whole = coat.field(x, y, z);
            if (whole === distance) return distance;

            return Math.min(distance, Math.max(whole, kept(x, y, z)));
        },
        bounds: coat.bounds,
    };
};

/** The head with one side of it sheared away, above and behind the cheek, as a slab splits off stone. */
export const sheared = (head: Solid): Solid => brokenOff(head, [0.05, 0.03, -0.01], [0.88, 0.42, -0.22]);

/** A hand with only the share `fingers` of its length left from the `wrist` along its fingers, broken off uneven. */
export const fingersLost = (hand: Solid, wrist: Vec3, along: Vec3, palm: Vec3, fingers: number): Solid => {
    const reach = unit(along);
    // It slants towards the little finger, as the weakest go first.
    const slant = plus(reach, times(unit(cross(reach, palm)), 0.3));
    return brokenOff(hand, plus(wrist, times(reach, 0.215 * fingers)), slant);
};
