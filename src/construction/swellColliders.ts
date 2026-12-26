import { colliderBounds, distanceBetween } from '../shared/geometry';
import { rectCenter, rectSize } from '../shared/rect';
import { swellAt } from '../shared/swell';
import type { Rect, Vec2 } from '../types/geometry';
import type { Collider, Swell } from '../types/world';

/** The squares of `cell` metres a rect lies in, each cut to the rect. */
const squaresOf = (rect: Rect, cell: number): Rect[] => {
    const cuts = (from: number, to: number): Vec2[] => {
        const first = Math.floor(from / cell);
        return Array.from({ length: Math.ceil(to / cell) - first }, (_, index) => [
            Math.max(from, (first + index) * cell),
            Math.min(to, (first + index + 1) * cell),
        ]);
    };
    return cuts(rect.x0, rect.x1).flatMap(([x0, x1]) => cuts(rect.z0, rect.z1).map(([z0, z1]) => ({ x0, z0, x1, z1 })));
};

/**
 * The parts of an outline on one side of the line where `axis` is `at`, each an outline of its own, so no edge of a bent
 * one runs along the line through the open air between two of its arms.
 */
const partsBeside = (outline: readonly Vec2[], axis: 0 | 1, at: number, sense: 1 | -1): Vec2[][] => {
    const inside = outline.map((point) => (point[axis] - at) * sense >= 0);
    const first = inside.findIndex((isInside, index) => isInside && !inside.at(index - 1));
    if (first < 0) return inside[0] ? [[...outline]] : [];

    const across = (from: Vec2, to: Vec2): Vec2 => {
        const other = axis === 0 ? 1 : 0;
        const along = from[other] + ((to[other] - from[other]) * (at - from[axis])) / (to[axis] - from[axis]);
        return axis === 0 ? [at, along] : [along, at];
    };
    const runs: Vec2[][] = [];
    for (let step = 0; step < outline.length; step++) {
        const index = (first + step) % outline.length;
        if (!inside[index]) continue;

        const [previous, next] = [(index || outline.length) - 1, (index + 1) % outline.length];
        if (!inside[previous]) runs.push([across(outline[previous], outline[index])]);
        runs[runs.length - 1].push(outline[index]);
        if (!inside[next]) runs[runs.length - 1].push(across(outline[index], outline[next]));
    }
    // Where the outline crosses the line, floor and air take turns along it: each crossing out joins the one beside it.
    const crossings = runs
        .flatMap((run, index) => [
            { run: index, isStart: true, along: run[0][axis === 0 ? 1 : 0] },
            { run: index, isStart: false, along: run[run.length - 1][axis === 0 ? 1 : 0] },
        ])
        .sort((a, b) => a.along - b.along);
    const joined = new Map<number, number>();
    for (let index = 0; index + 1 < crossings.length; index += 2) {
        const [a, b] = [crossings[index], crossings[index + 1]];
        if (a.isStart === b.isStart) return runs;

        const [out, back] = a.isStart ? [b, a] : [a, b];
        joined.set(out.run, back.run);
    }
    const parts: Vec2[][] = [];
    while (joined.size) {
        const part: Vec2[] = [];
        let [run] = joined.keys();
        while (joined.has(run)) {
            part.push(...runs[run]);
            const next = joined.get(run) as number;
            joined.delete(run);
            run = next;
        }
        parts.push(part);
    }
    return parts;
};

/** A collider cut into pieces no longer than about `cell` metres, so each can stand at a height of its own. */
const piecesOf = (collider: Collider, cell: number): Collider[] => {
    if (Math.max(...rectSize(colliderBounds(collider))) <= cell) return [collider];

    switch (collider.shape) {
        case 'circle':
            return [collider];
        case 'segment': {
            const { from, to } = collider;
            const count = Math.ceil(distanceBetween(from, to) / cell);
            const at = (index: number): Vec2 => [
                from[0] + ((to[0] - from[0]) * index) / count,
                from[1] + ((to[1] - from[1]) * index) / count,
            ];
            return Array.from({ length: count }, (_, index) => ({ ...collider, from: at(index), to: at(index + 1) }));
        }
        case 'box':
            return squaresOf(collider, cell).map((square) => ({ ...collider, ...square }));
        case 'polygon':
            return squaresOf(colliderBounds(collider), cell).flatMap((square) => {
                const lines = [
                    [0, square.x0, 1],
                    [0, square.x1, -1],
                    [1, square.z0, 1],
                    [1, square.z1, -1],
                ] as const;
                return lines
                    .reduce<Vec2[][]>(
                        (parts, [axis, at, sense]) => parts.flatMap((part) => partsBeside(part, axis, at, sense)),
                        [collider.points],
                    )
                    .map((points) => ({ ...collider, points }));
            });
    }
};

/** What a room's long slope makes of a collider: pieces, each with how far it is lifted. */
export const liftedPieces = (collider: Collider, swell: Swell): { piece: Collider; lift: number }[] =>
    piecesOf(collider, swell.cell).map((piece) => ({
        piece,
        lift: swellAt(swell, rectCenter(colliderBounds(piece))),
    }));
