import type { Vec3 } from '../../../types/geometry';
import { minus, plus, times, unit } from '../figures';
import { headFrame, type TrunkFrame, trunkFrame } from './frames';
import type { DreamerBody } from './poses';
import { dot, type Plane, type Slip } from './stone';

/**
 * How the statue has come apart along clean cuts, its pieces slid out of line, as one person seen at several moments at
 * once. The more someone runs from it the further its pieces drift, and they draw together again as it is met kindly.
 */
type Drift = {
    /** How far the side of its head has slid, up past the rest of its face. */
    head: number;
    /** How far its chest has slid along the cut across it, and how wide the cut stands open. */
    chest: number;
    open: number;
    /** How far a slab of it is drawn out sideways below the waist, like a drawer. */
    drawer: number;
    /** How far a second slab, through the shoulders, is drawn out the other way. */
    shoulders: number;
    /** How far a forearm that hangs at its side has come away from its elbow. */
    forearm: number;
};

/** In line, every cut in it no more than a seam: how it stands once it has put its coat off. */
const whole: Drift = { head: 0, chest: 0, open: 0, drawer: 0, shoulders: 0, forearm: 0 };

const steps: readonly Drift[] = [
    { ...whole, head: 0.05, chest: 0.07 },
    { ...whole, head: 0.068, chest: 0.105, open: 0.006, drawer: 0.06 },
    { head: 0.084, chest: 0.13, open: 0.02, drawer: 0.105, shoulders: 0.05, forearm: 0.035 },
    { head: 0.1, chest: 0.15, open: 0.045, drawer: 0.15, shoulders: 0.09, forearm: 0.075 },
];

/** Which step of coming apart a `wear` from 0 to 1 is nearest: 0 for the least, up to 3. */
export const wearStep = (wear: number): number => Math.round(Math.min(Math.max(wear, 0), 1) * (steps.length - 1));

export const driftOf = (bare: boolean, wear: number): Drift => {
    const step = wearStep(wear);
    return bare && !step ? whole : steps[step];
};

/** The body with a forearm that hangs at its side come away from its elbow. A hand that says something never moves. */
export const loosened = (body: DreamerBody, { forearm }: Drift): DreamerBody => ({
    ...body,
    arms: body.arms.map((arm) => {
        const { joint, end } = arm.bones;
        if (!forearm || arm.side !== 1 || arm.hand.gesture !== 'resting') return arm;

        const by = plus(times(unit(minus(end, joint)), forearm), [0, 0, forearm * 0.35]);
        return { ...arm, apart: by };
    }),
});

/** The plane through a point of a frame, facing `toward` in it. */
const planeIn = (frame: TrunkFrame, through: Vec3, toward: Vec3): Plane => {
    const at = frame(...through);
    const facing = unit(minus(frame(...plus(through, toward)), at));
    return { facing, reach: dot(at, facing) };
};

/** What lies along a plane of `by`. */
const alongPlane = ({ facing }: Plane, by: Vec3): Vec3 => minus(by, times(facing, dot(by, facing)));

const wayIn = (frame: TrunkFrame, way: Vec3): Vec3 => minus(frame(...way), frame(0, 0, 0));

/** The cuts through the statue and how far the pieces have slid along them. */
export const slipsOf = (body: DreamerBody, { head, chest, open, drawer, shoulders }: Drift): Slip[] => {
    // Straight across, whichever way the trunk is turned: the cuts run through all of it.
    const trunk = trunkFrame({ ...body, twist: 0, hunch: 0 });
    const skull = headFrame(body);
    const side = planeIn(skull, [0.004, 0, 0], [1, 0.22, 0.1]);
    const across = planeIn(trunk, [0, 0.26, 0], [-0.75, 1, 0.1]);
    const collarbone = planeIn(trunk, [0, 0.35, 0], [-0.75, 1, 0.1]);
    const [low, high] = [-0.3, -0.16].map((v) => planeIn(trunk, [0, v, 0], [0.28, 1, -0.12]));
    const slips: Slip[] = [
        { parts: ['head'], from: side, by: alongPlane(side, wayIn(skull, [0, head * 0.8, head * 0.55])) },
        {
            parts: ['trunk', 'skirts', 'arms'],
            from: across,
            by: plus(alongPlane(across, wayIn(trunk, [-chest, 0, 0])), times(across.facing, open)),
        },
    ];
    if (drawer)
        slips.push({
            parts: ['skirts', 'legs'],
            from: low,
            to: high,
            by: alongPlane(low, wayIn(trunk, [drawer, 0, drawer * 0.3])),
        });
    if (shoulders)
        slips.push({
            parts: ['trunk'],
            from: collarbone,
            by: alongPlane(collarbone, wayIn(trunk, [shoulders, 0, 0])),
        });
    return slips;
};
