import { worldConfig } from '../../design/worldConfig';
import type { MaterialKey } from '../../materials/materialCatalog';
import type { Rect, Vec2 } from '../../types/geometry';
import { type Side, sides } from '../../types/world';
import type { ChunkContext } from '../ChunkContext';
import { openSpanOf } from '../edgeFrame';
import { signedArea } from '../MeshBatcher';
import { addShaft } from './organic';
import { type WellStairOptions, wellStairStartFor } from './stairs';

/**
 * Shafts that lead somewhere. Where the layout puts a room that descends above a neighbour storeys below,
 * it opens the edge between them at the neighbour's floor, far below this room's: the shaft falls to that
 * floor, and a short passage runs from the foot of its wall to the doorway.
 */

/** The doorway below the floor that a shaft descends to: on `side`, `span` along it, `depth` down. */
export type Descent = { side: Side; depth: number; span: Vec2 };

/** The opening of a chunk below its floor, if the layout gave it one. */
export const shaftDescent = (context: ChunkContext): Descent | undefined => {
    for (const side of sides) {
        const edge = context.info.edges[side];
        const span = openSpanOf(edge.shape);
        if (span && edge.level < -0.05) return { side, depth: -edge.level, span };
    }
    return undefined;
};

/** Which wall of a rect, from its north one round clockwise from above, faces each side. */
const wallIndex: Record<Side, number> = { n: 0, e: 1, s: 2, w: 3 };

export type DescendingShaft = {
    depth: number;
    /** The wall the shaft's well stair starts along, so it ends beside the passage. */
    firstWall: number;
    descent?: Descent;
};

export type DescendingShaftOptions = {
    fallback: number;
    wall: MaterialKey;
    floor: MaterialKey;
    /** The well stair down the shaft, if it has one. */
    stair?: Omit<WellStairOptions, 'from' | 'to'>;
    /** The shaft's outline, where it is not the rect itself but the circle inscribed in it. */
    round?: readonly Vec2[];
    /** Whether the caller builds the shaft's walls itself, all but those the passage is cut in. */
    unwalled?: true;
    /** How tall the passage and the gap in the shaft's wall are, at most. */
    height?: number;
};

/** How far the passage runs either side of the doorway it leads to. */
export const passageMargin = 0.35;

/**
 * A shaft that falls to the doorway below the floor if the chunk has one, through a passage from the foot
 * of its wall to the doorway, or else `fallback` metres to a floor of its own. Returns how deep it falls,
 * and the wall its well stair (as `stair` describes it) starts along so its last flight ends just before
 * the passage, leaving the foot of that wall clear.
 */
export const addDescendingShaft = (
    context: ChunkContext,
    pit: Rect,
    options: DescendingShaftOptions,
): DescendingShaft => {
    const descent = shaftDescent(context);
    const depth = descent?.depth ?? options.fallback;
    const { round: outline, wall, floor, unwalled } = options;
    if (!descent) {
        addShaft(context, pit, { depth, wall, floor, unwalled }, outline);
        return { depth, firstWall: 0 };
    }
    const height = Math.min(options.height ?? 2.7, depth - 0.6);
    const span: Vec2 = [descent.span[0] - passageMargin, descent.span[1] + passageMargin];
    const doorway = { side: descent.side, span, height };
    addShaft(context, pit, { depth, wall, floor, unwalled, doorway }, outline);
    const passage = passageRect(pit, descent.side, span, outline ? roundInset(pit, descent.side, span) : 0);
    addPassage(context, passage, { side: descent.side, depth, height, wall, floor });
    const firstWall = options.stair
        ? wellStairStartFor(pit, { ...options.stair, from: 0, to: -depth }, wallIndex[descent.side])
        : 0;
    return { depth, firstWall, descent };
};

/** How far inside `pit` the wall of the circle inscribed in it stands at the edges of `span` facing `side`. */
const roundInset = (pit: Rect, side: Side, span: Vec2): number => {
    const radius = (pit.x1 - pit.x0) / 2;
    const middle = side === 'n' || side === 's' ? (pit.x0 + pit.x1) / 2 : (pit.z0 + pit.z1) / 2;
    const half = Math.max(...span.map((at) => Math.abs(at - middle)));
    return radius - Math.sqrt(Math.max(0, radius * radius - half * half));
};

/**
 * The passage from the wall of `pit`, `inset` inside it, facing `side` to the chunk's wall on that side,
 * `span` along it.
 */
const passageRect = (pit: Rect, side: Side, [start, end]: Vec2, inset: number): Rect => {
    const [near, far] = [worldConfig.wallHalfThickness, worldConfig.chunkSize - worldConfig.wallHalfThickness];
    switch (side) {
        case 'n':
            return { x0: start, z0: near, x1: end, z1: pit.z0 + inset };
        case 's':
            return { x0: start, z0: pit.z1 - inset, x1: end, z1: far };
        case 'w':
            return { x0: near, z0: start, x1: pit.x0 + inset, z1: end };
        case 'e':
            return { x0: pit.x1 - inset, z0: start, x1: far, z1: end };
    }
};

/** A low passage over `rect`, its floor `depth` down, walled along its length and roofed `height` up. */
const addPassage = (
    context: ChunkContext,
    rect: Rect,
    options: { side: Side; depth: number; height: number; wall: MaterialKey; floor: MaterialKey },
): void => {
    const { depth, height } = options;
    const [bottom, top] = [-depth, -depth + height];
    context.mesh.level(options.floor, rect, bottom);
    context.mesh.level(options.wall, rect, top, 'down');
    context.addFloorRegion(rect, bottom);
    const corners: Vec2[] = [
        [rect.x0, rect.z0],
        [rect.x1, rect.z0],
        [rect.x1, rect.z1],
        [rect.x0, rect.z1],
    ];
    const inward = signedArea(corners) > 0 ? 1 : -1;
    // The walls along the passage's length: east and west for one running north–south, else north and south.
    const lengthwise = options.side === 'n' || options.side === 's' ? [1, 3] : [0, 2];
    for (const index of lengthwise) {
        const [a, b] = [corners[index], corners[(index + 1) % 4]];
        context.mesh.wall(options.wall, [a, b], [bottom, top], inward);
        const outward: Vec2 = index === 1 ? [0.06, 0] : index === 3 ? [-0.06, 0] : index === 0 ? [0, -0.06] : [0, 0.06];
        context.addSegmentCollider(
            [a[0] + outward[0], a[1] + outward[1]],
            [b[0] + outward[0], b[1] + outward[1]],
            0.06,
            { bottom: bottom - 1, top: -0.02 },
        );
    }
};
