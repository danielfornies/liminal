import type { Vec3 } from '../../../types/geometry';
import { type BodySection, bodyFrom } from '../aircraft';

/**
 * The measurements of a single-aisle airliner, in metres, as the commonest one in the world has them: 37.6 m long, 34.1 m from wing tip to
 * wing tip and 11.8 m to the top of its fin. It lies along z with its nose at 0 and its tail towards +z, its left side towards −x, and
 * the ground at 0.
 */
export const jetliner = {
    length: 37.57,
    /** The middle of the body over the ground. */
    axis: 3.83,
    /** The floor of the cabin, and how high and how wide the way in by a door is. */
    floor: 3.41,
    door: { from: 4.62, wide: 0.86, high: 1.86 },
    /** The doors at the back. */
    backDoor: { from: 30.1, wide: 0.86, high: 1.84 },
    windows: { from: 6.55, to: 29.3, apart: 0.533, over: 0.52, size: [0.23, 0.34] },
    wing: {
        /** Where the wing meets the body, where its back edge turns, and its tip: how far out, where the front edge is, how long it is there, and how high. */
        stations: [
            { out: 1.6, lead: 12.3, chord: 6.4, high: 2.42, thick: 0.15 },
            { out: 6.4, lead: 14.9, chord: 3.8, high: 2.86, thick: 0.118 },
            { out: 16.9, lead: 20.35, chord: 1.55, high: 3.98, thick: 0.108 },
        ],
    },
    engine: { out: 5.75, high: 1.74, inlet: 11.15 },
    noseWheel: { at: 5.07, radius: 0.38, apart: 0.25 },
    mainWheel: { at: 17.71, out: 3.795, radius: 0.585, apart: 0.46 },
    fin: [
        { high: 5.72, lead: 29.6, chord: 6 },
        { high: 11.76, lead: 34.55, chord: 1.95 },
    ],
    tailPlane: [
        { out: 0.4, lead: 31.7, chord: 4.1, high: 4.95 },
        { out: 6.22, lead: 35.25, chord: 1.35, high: 5.56 },
    ],
} as const;

/** How the body swells from its nose and draws in to its tail. */
const sections: readonly BodySection[] = [
    [0, -0.62, -0.68, 0.03],
    [0.05, -0.4, -0.92, 0.28],
    [0.18, -0.22, -1.13, 0.53],
    [0.4, -0.05, -1.32, 0.78],
    [0.75, 0.12, -1.5, 1.04],
    [1.2, 0.29, -1.66, 1.28],
    [1.65, 0.45, -1.78, 1.46],
    [2.05, 0.77, -1.86, 1.58],
    [2.55, 1.17, -1.93, 1.7],
    [3.05, 1.5, -1.98, 1.79],
    [3.7, 1.79, -2.03, 1.87],
    [4.7, 2, -2.06, 1.945],
    [6, 2.07, -2.07, 1.975],
    [23.6, 2.07, -2.07, 1.975],
    [25.5, 2.07, -1.96, 1.965],
    [27.5, 2.05, -1.66, 1.9],
    [29.5, 1.99, -1.22, 1.74],
    [31.5, 1.87, -0.7, 1.47],
    [33.5, 1.68, -0.14, 1.11],
    [35.3, 1.42, 0.37, 0.73],
    [36.6, 1.18, 0.7, 0.42],
    [37.3, 1.04, 0.84, 0.24],
    [37.57, 0.98, 0.88, 0.14],
];

/** The body `along` from the nose: its top and its foot over the ground, and half its width. */
export const bodyAt = bodyFrom(sections, jetliner.axis);

/** A point of the body's skin, `turn` radians round it from straight up towards its right side, `proud` of it by so much. */
export const skinAt = (along: number, turn: number, proud = 0): Vec3 => {
    const { top, foot, half } = bodyAt(along);
    const middle = (top + foot) / 2;
    return [Math.sin(turn) * (half + proud), middle + Math.cos(turn) * ((top - foot) / 2 + proud), along];
};

/** How far round from straight up the skin is `high` over the ground, `along` from the nose. */
export const turnAtHeight = (along: number, high: number): number => {
    const { top, foot } = bodyAt(along);
    return Math.acos(Math.max(-1, Math.min(1, (high - (top + foot) / 2) / ((top - foot) / 2))));
};
