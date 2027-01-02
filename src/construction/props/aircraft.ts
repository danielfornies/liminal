import type { MaterialKey } from '../../materials/materialCatalog';
import { evenly } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Sheet, Skin } from '../Skin';

/** What any aeroplane is made of, whatever its size: a body that swells and draws in, wings with the section of a wing, and round engines. */

/** A body cut through: how far back, its top and its foot from its axis, and half its width. */
export type BodySection = readonly [number, number, number, number];

/** A body through `sections` from its nose to its tail, its axis so high over the ground: its top, its foot and half its width at any place along it. */
export const bodyFrom = (sections: readonly BodySection[], axis: number) => {
    // The slope of each measure at each section, so that the curve through them never overshoots one.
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
    return (along: number): { top: number; foot: number; half: number } => {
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
        return { top: axis + top, foot: axis + foot, half };
    };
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

/** Something flat that flies: its stations out from the body, each a section of it `chord` long, its `front` edge bare metal where that is kept warm in the cold. */
export const drawBlade = (
    skin: Skin,
    stations: readonly { chord: number; thick: number; place: (along: number, over: number) => Vec3 }[],
    {
        points,
        paint,
        front = paint,
        towards,
    }: { points: number; paint: MaterialKey; front?: MaterialKey; towards: Vec3 },
): void => {
    const sheets = (side: 'over' | 'under'): Vec3[][] =>
        stations.map(({ chord, thick, place }) =>
            wingSection(thick, points)[side].map(([along, high]) => place(along * chord, high * chord)),
        );
    const [above, below] = [sheets('over'), sheets('under')];
    const edged = (_: number, place: number): MaterialKey => (place < Math.ceil(points * 0.2) ? front : paint);
    skin.sheet(edged, above, { towards });
    skin.sheet(edged, below, { towards: [-towards[0], -towards[1], -towards[2]] });
    const last = stations.length - 1;
    const tip: Sheet = [above[last], below[last]];
    const out = above[last][0].map((part, axis) => part - above[0][0][axis]) as Vec3;
    skin.sheet(paint, tip, { towards: out });
};

/** A shape turned on the long axis of an engine, its mouth at `at`: each step so far back from there, and so wide. It is seen from inside where it `isHollow`. */
export const turned = (
    skin: Skin,
    material: MaterialKey | ((row: number) => MaterialKey),
    at: Vec3,
    steps: readonly Vec2[],
    around: number,
    isHollow = false,
): void => {
    const rows = steps.map(([back, radius]) =>
        evenly(0, Math.PI * 2, around)
            .slice(0, -1)
            .map((turn): Vec3 => [at[0] + Math.cos(turn) * radius, at[1] + Math.sin(turn) * radius, at[2] + back]),
    );
    skin.sheet(material, rows, { isRound: true, away: 'axis', isHollow });
};
