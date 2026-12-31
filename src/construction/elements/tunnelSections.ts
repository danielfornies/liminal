import { lerp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';

/**
 * The cross-sections a tunnel is lined to. A section is half a tunnel, from the floor up one wall to the
 * crown, as `[inset, height]` points: `inset` is how far in from the tunnel's widest line a point lies, so a
 * wall that bulges out over its foot starts at the foot's inset and comes back to 0 at its waist.
 */
export type TunnelSection = {
    points: readonly Vec2[];
    crown: number;
};

export type SectionShape =
    /** A full circle, as a metro's, with a floor laid across it `floor` of its radius below its middle. */
    | { kind: 'metro'; floor: number }
    /** A round tube over a floor, widest at `waist` metres up, its walls drawn in a little under that to their feet. */
    | { kind: 'bored'; waist: number }
    /** Upright walls to `spring`, under half an ellipse `rise` high: round where it rises as far as half the width. */
    | { kind: 'vaulted'; spring: number; rise: number }
    /** Upright walls to `spring`, under two arcs meeting in a point `rise` above. */
    | { kind: 'pointed'; spring: number; rise: number };

/** Points round an arc from `from` to `to` radians, both ends among them. */
const arc = (from: number, to: number, steps: number, point: (angle: number) => Vec2): Vec2[] =>
    Array.from({ length: steps + 1 }, (_, step) => point(from + ((to - from) * step) / steps));

/** How far in the foot of a round tube's wall stands from its waist, as a share of half its width. */
const footShare = 0.13;

const pointsOf = (shape: SectionShape, half: number): Vec2[] => {
    switch (shape.kind) {
        case 'metro': {
            const middle = half * shape.floor;
            const round = (angle: number): Vec2 => [
                half * (1 - Math.cos(angle)),
                Math.max(0, middle + half * Math.sin(angle)),
            ];
            // The two arcs meet at the very widest line, which the way's own side is.
            return [...arc(-Math.asin(shape.floor), 0, 5, round), ...arc(0, Math.PI / 2, 11, round).slice(1)];
        }
        case 'bored': {
            const { waist } = shape;
            return [
                ...arc(1, 0, 4, (down) => [half * footShare * down ** 2, waist * (1 - down)]),
                ...arc(0, Math.PI / 2, 9, (angle) => [
                    half * (1 - Math.cos(angle)),
                    waist + half * Math.sin(angle),
                ]).slice(1),
            ];
        }
        case 'vaulted':
            return [
                [0, 0],
                ...arc(0, Math.PI / 2, 9, (angle) => [
                    half * (1 - Math.cos(angle)),
                    shape.spring + shape.rise * Math.sin(angle),
                ]),
            ];
        case 'pointed': {
            const radius = (shape.rise ** 2 + half ** 2) / (2 * half);
            const top = Math.asin(Math.min(1, shape.rise / radius));
            return [
                [0, 0],
                ...arc(0, top, 7, (angle) => [radius * (1 - Math.cos(angle)), shape.spring + radius * Math.sin(angle)]),
            ];
        }
    }
};

/** The section of a tunnel `half` metres either side of its middle, in `shape`. */
export const tunnelSection = (shape: SectionShape, half: number): TunnelSection => {
    const points = pointsOf(shape, half);
    return {
        points,
        crown: points[points.length - 1][1],
    };
};

/** How far a hall's dome has risen over the tunnel's crown, `beyond` metres further in than the tunnel is wide. */
const domeRise = (beyond: number): number => (0.6 * beyond ** 2) / (beyond + 0.9);

/** `section` carried on inwards to `reach`, for halls wider than the tunnel, no higher than `highest`. */
export const extendSection = ({ points, crown }: TunnelSection, reach: number, highest: number): Vec2[] => {
    const capped = points.map(([inset, height]): Vec2 => [inset, Math.min(height, highest)]);
    const inner = points[points.length - 1][0];
    if (reach <= inner) return capped;

    const steps = Math.max(1, Math.ceil((reach - inner) / 0.4));
    const further = Array.from({ length: steps }, (_, step): Vec2 => {
        const beyond = ((reach - inner) * (step + 1)) / steps;
        return [inner + beyond, Math.min(highest, crown + domeRise(beyond))];
    });
    return [...capped, ...further];
};

/** The underside of a section's roof `inset` metres in from its widest line. */
export const roofAt = (points: readonly Vec2[], inset: number): number => {
    for (let i = 0; i + 1 < points.length; i++) {
        const [[s0, h0], [s1, h1]] = [points[i], points[i + 1]];
        if (s1 > s0 + 1e-9 && inset >= s0 && inset <= s1) return h0 + ((h1 - h0) * (inset - s0)) / (s1 - s0);
    }
    return points[points.length - 1][1];
};

/** The top of the bulge at a section's foot `inset` metres in from its widest line: 0 where the floor is met. */
export const footAt = (points: readonly Vec2[], inset: number): number => {
    for (let i = 0; i + 1 < points.length; i++) {
        const [[s0, h0], [s1, h1]] = [points[i], points[i + 1]];
        if (s1 < s0 - 1e-9 && inset <= s0 && inset >= s1) return h0 + ((h1 - h0) * (inset - s0)) / (s1 - s0);
    }
    return 0;
};

/** The point of a section at `height` up its wall, below where it turns level, and the way it faces there. */
export const wallPointAt = (points: readonly Vec2[], height: number): { at: Vec2; normal: Vec2 } => {
    for (let i = 0; i + 1 < points.length; i++) {
        const [[s0, h0], [s1, h1]] = [points[i], points[i + 1]];
        if (h1 <= h0 + 1e-9 || height < h0 || height > h1) continue;

        const share = (height - h0) / (h1 - h0);
        const length = Math.hypot(s1 - s0, h1 - h0);
        return { at: [lerp(s0, s1, share), height], normal: [(h1 - h0) / length, -(s1 - s0) / length] };
    }
    const last = points[points.length - 1];
    return { at: [last[0], last[1]], normal: [0, -1] };
};

/** Where a section's roof clears a head, and how far a body's middle keeps from what stops it. */
const [headroom, bodyRadius] = [1.85, 0.3];

/** How far in from the widest line a body is stopped, so that neither its feet nor its head go through the lining. */
export const standInset = (points: readonly Vec2[]): number => {
    const deepest = points[points.length - 1][0];
    let clear = 0;
    while (clear < deepest && roofAt(points, clear + 1e-6) < headroom) clear += 0.02;
    return Math.max(points[0][0] * 0.8, clear - bodyRadius, 0);
};
