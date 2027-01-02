import type { Vec2, Vec3 } from '../../../types/geometry';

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

/** How the body swells from its nose and draws in to its tail: how far back, its top and its foot from the axis, and half its width. */
const sections: readonly (readonly [number, number, number, number])[] = [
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

/** The slope of each measure at each section, so that the curve through them never overshoots one. */
const slopes = sections.map((_, index) =>
    [1, 2, 3].map((measure) => {
        const rate = (from: number): number =>
            (sections[from + 1][measure] - sections[from][measure]) / (sections[from + 1][0] - sections[from][0]);
        if (index === 0) return rate(0);
        if (index === sections.length - 1) return rate(index - 1);
        const [before, after] = [rate(index - 1), rate(index)];
        return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
    }),
);

/** The body `along` from the nose: its top and its foot over the ground, and half its width. */
export const bodyAt = (along: number): { top: number; foot: number; half: number } => {
    const last = sections.length - 2;
    const found = sections.findIndex(([at], index) => index > 0 && along <= at) - 1;
    const index = found < 0 ? last : Math.min(last, found);
    const [from, to] = [sections[index], sections[index + 1]];
    const span = to[0] - from[0];
    const t = Math.max(0, Math.min(1, (along - from[0]) / span));
    const [top, foot, half] = [1, 2, 3].map(
        (measure) =>
            from[measure] * (1 + 2 * t) * (1 - t) ** 2 +
            slopes[index][measure - 1] * span * t * (1 - t) ** 2 +
            to[measure] * t * t * (3 - 2 * t) +
            slopes[index + 1][measure - 1] * span * t * t * (t - 1),
    );
    return { top: jetliner.axis + top, foot: jetliner.axis + foot, half };
};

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

/** The outline of a wing cut through, a metre long and as thick as `thick`: over it from the back edge to the front, and back under it. */
export const wingSection = (thick: number, points: number): { over: Vec2[]; under: Vec2[] } => {
    const at = (share: number): number =>
        5 *
        thick *
        (0.2969 * Math.sqrt(share) - 0.126 * share - 0.3516 * share ** 2 + 0.2843 * share ** 3 - 0.1036 * share ** 4);
    const camber = (share: number): number => 0.016 * Math.sin(Math.PI * Math.min(1, share * 0.82 + 0.18 * share ** 3));
    const shares = Array.from({ length: points }, (_, index) => (1 - Math.cos((index / (points - 1)) * Math.PI)) / 2);
    return {
        over: shares.map((share) => [share, camber(share) + at(share)]),
        under: shares.map((share) => [share, camber(share) - at(share) * 0.92]),
    };
};
