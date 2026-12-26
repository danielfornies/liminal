import { clamp } from '../../../shared/math';
import { dot, minus, plus, times, unit } from '../../../shared/vectors';
import type { Vec3 } from '../../../types/geometry';
import { headFrame, type TrunkFrame, trunkFrame } from './frames';
import type { DreamerPiece } from './pieces';
import type { DreamerBody } from './poses';
import { type Plane, type Slip } from './stone';

/**
 * How the statue has come apart along clean cuts, its pieces slid out of line, as one person seen at several moments at
 * once. Where it breaks says how it was met: see {@link DreamerState}.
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
    /** How far a slab through its shins is drawn out the other way from the first. */
    shins: number;
    /** How far the crown of its head hangs over its brow, and how far a slice down the side of its face has slid out. */
    crown: number;
    slice: number;
    /** How much of its waist is missing, in metres of its height. */
    gap: number;
};

/** In line, every cut in it no more than a seam: how it stands once it has put its coat off. */
const whole: Drift = {
    ...{ head: 0, chest: 0, open: 0, drawer: 0, shoulders: 0 },
    ...{ forearm: 0, shins: 0, crown: 0, slice: 0, gap: 0 },
};

/** Drawn together by kindness: its cuts still show, and hardly more. */
const mending: Drift = { ...whole, head: 0.016, chest: 0.02 };

/** As it is first met, and after one, two and three flights from it. */
const steps: readonly Drift[] = [
    { ...whole, head: 0.05, chest: 0.07 },
    { ...whole, head: 0.068, chest: 0.11, open: 0.008, drawer: 0.07 },
    { ...whole, head: 0.084, chest: 0.14, open: 0.03, drawer: 0.12, shoulders: 0.06, forearm: 0.04 },
    { ...whole, head: 0.1, chest: 0.17, open: 0.075, drawer: 0.17, shoulders: 0.11, forearm: 0.09, shins: 0.1 },
];

/** What being stared at does to its head, and being passed by to its waist, a step for each time up to the last. */
const splits: readonly Partial<Drift>[] = [{}, { crown: 0.03 }, { crown: 0.06, slice: 0.055 }];
const gaps: readonly number[] = [0, 0.05, 0.11];

/** How many steps a head comes apart in, and a waist goes missing in. */
export const splitSteps = splits.length - 1;
export const goneSteps = gaps.length - 1;

/**
 * How the statue has changed since it was carved. `bare`: its coat put off. `mended`: drawn together by someone kind.
 * `wear`, from 0 to 1: how far its body has come apart, for being run from. `split`, in whole steps: how far its head has
 * opened, for being stared at. `gone`, in whole steps: how much of its waist is missing, for being passed by.
 * `piece` is that piece of it alone, lying on the floor, whatever else has become of it.
 */
export type DreamerState = {
    bare?: boolean;
    mended?: boolean;
    wear?: number;
    split?: number;
    gone?: number;
    piece?: DreamerPiece;
};

/** Which step of coming apart a `wear` from 0 to 1 is nearest: 0 for the least, up to 3. */
export const wearStep = (wear: number): number => Math.round(Math.min(Math.max(wear, 0), 1) * (steps.length - 1));

const stepOf = (step: number, steps: number): number => clamp(Math.round(step), 0, steps);

export const driftOf = ({ bare = false, mended = false, wear = 0, split = 0, gone = 0 }: DreamerState): Drift => {
    const step = wearStep(wear);
    const body = step ? steps[step] : bare ? whole : mended ? mending : steps[0];
    return { ...body, ...splits[stepOf(split, splitSteps)], gap: gaps[stepOf(gone, goneSteps)] };
};

/** A word for each way it has changed, telling every shape it can take from the others. */
export const stateName = ({ bare, mended, wear = 0, split = 0, gone = 0, piece }: DreamerState): string => {
    if (piece) return `:piece:${piece}`;

    const step = wearStep(wear);
    return [
        bare && 'bare',
        mended && !bare && !step && 'mended',
        step && `worn${step}`,
        split && `split${stepOf(split, splitSteps)}`,
        gone && `gone${stepOf(gone, goneSteps)}`,
    ]
        .filter((word) => !!word)
        .map((word) => `:${word}`)
        .join('');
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
export const slipsOf = (body: DreamerBody, drift: Drift): Slip[] => [
    ...bodySlips(body, drift),
    ...headSlips(body, drift),
];

const headSlips = (body: DreamerBody, { head, crown, slice }: Drift): Slip[] => {
    const skull = headFrame(body);
    const side = planeIn(skull, [0.004, 0, 0], [1, 0.22, 0.1]);
    const slips: Slip[] = [
        { parts: ['head'], from: side, by: alongPlane(side, wayIn(skull, [0, head * 0.8, head * 0.55])) },
    ];
    if (slice) {
        const cheek = planeIn(skull, [-0.05, 0, 0], [-1, 0.12, 0.12]);
        slips.push({ parts: ['head'], from: cheek, by: alongPlane(cheek, wayIn(skull, [0, -slice * 0.4, slice])) });
    }
    if (crown) {
        const brow = planeIn(skull, [0, 0.074, 0], [0.12, 1, -0.06]);
        const back = alongPlane(brow, wayIn(skull, [-crown * 0.45, 0, -crown * 0.2]));
        slips.push({ parts: ['head'], from: brow, by: plus(back, times(brow.facing, crown)) });
    }
    return slips;
};

const bodySlips = (body: DreamerBody, { chest, open, drawer, shoulders, shins, gap }: Drift): Slip[] => {
    // Straight across, whichever way the trunk is turned: the cuts run through all of it.
    const trunk = trunkFrame({ ...body, twist: 0, hunch: 0 });
    const level = (v: number, toward: Vec3): Plane => planeIn(trunk, [0, v, 0], toward);
    const slant: Vec3 = [-0.75, 1, 0.1];
    const across = level(0.26, slant);
    const slips: Slip[] = [
        {
            parts: ['trunk', 'skirts', 'arms'],
            from: across,
            by: plus(alongPlane(across, wayIn(trunk, [-chest, 0, 0])), times(across.facing, open)),
        },
    ];
    if (drawer)
        slips.push(
            drawnOut(
                [-0.3, -0.16].map((v) => level(v, [0.28, 1, -0.12])),
                wayIn(trunk, [drawer, 0, drawer * 0.3]),
            ),
        );
    // Someone sitting or crouching has too little leg for a second slab.
    if (shins && body.hips[1] > 0.7) {
        // Level with the floor, for legs stand on it however the rest of it leans.
        const facing = unit([-0.2, 1, 0.1]);
        slips.push(
            drawnOut(
                [0.29, 0.41].map((reach) => ({ facing, reach })),
                [-shins, 0, shins * 0.3],
            ),
        );
    }
    if (shoulders) {
        const collarbone = level(0.35, slant);
        slips.push({ parts: ['trunk'], from: collarbone, by: alongPlane(collarbone, wayIn(trunk, [shoulders, 0, 0])) });
    }
    if (gap) {
        const waist: Vec3 = [0.12, 1, 0];
        // Before anything slides, so that what is missing is missing all the way through.
        slips.unshift({
            parts: ['trunk', 'skirts'],
            from: level(0.02, waist),
            to: level(0.02 + gap, waist),
            by: 'gone',
        });
    }
    return slips;
};

/** A slab through its legs and coat between two planes, drawn out along `way`. */
const drawnOut = ([from, to]: readonly Plane[], way: Vec3): Slip => ({
    parts: ['skirts', 'legs'],
    from,
    to,
    by: alongPlane(from, way),
});
