import { worldConfig } from '../design/worldConfig';
import { rectSpan } from '../shared/rect';
import type { Axis, Rect, Vec2, Vec3 } from '../types/geometry';
import type { EdgeShape, Side } from '../types/world';

const { chunkSize, wallHalfThickness } = worldConfig;

/** The axis an edge wall runs along. */
export const edgeAxis = (side: Side): Axis => (side === 'n' || side === 's' ? 'x' : 'z');

/** The axis across `axis` on the floor plane. */
export const otherAxis = (axis: Axis): Axis => (axis === 'x' ? 'z' : 'x');

/** The span of `rect` along its `side`: its x extent on the north and south sides, its z extent on the others. */
export const edgeSpan = (rect: Rect, side: Side): Vec2 => rectSpan(rect, edgeAxis(side));

/** How long the side of `rect` at `side` is. */
export const edgeLength = (rect: Rect, side: Side): number => {
    const [from, to] = edgeSpan(rect, side);
    return to - from;
};

/** The point `along` the border of a chunk `size` across, at `side`. */
export const borderPoint = (size: number, side: Side, along: number): Vec2 => {
    switch (side) {
        case 'n':
            return [along, 0];
        case 's':
            return [along, size];
        case 'w':
            return [0, along];
        case 'e':
            return [size, along];
    }
};

/**
 * A chunk point relative to the inner face of the wall at `side`.
 * @param along Metres along the edge, from its lower coordinate.
 * @param depth Metres from the wall face into the room.
 */
export const wallFacePoint = (side: Side, along: number, height: number, depth = 0): Vec3 => {
    const near = wallHalfThickness + depth;
    const far = chunkSize - wallHalfThickness - depth;
    switch (side) {
        case 'n':
            return [along, height, near];
        case 's':
            return [along, height, far];
        case 'w':
            return [near, height, along];
        case 'e':
            return [far, height, along];
    }
};

/** The sides that meet the wall at each side, the one at its lower end first. */
export const endSides = { n: ['w', 'e'], s: ['w', 'e'], w: ['n', 's'], e: ['n', 's'] } as const satisfies Record<
    Side,
    readonly [Side, Side]
>;

/** Points from the wall into the room. */
export const wallFaceNormal = (side: Side): Vec3 => {
    switch (side) {
        case 'n':
            return [0, 0, 1];
        case 's':
            return [0, 0, -1];
        case 'w':
            return [1, 0, 0];
        case 'e':
            return [-1, 0, 0];
    }
};

/** The span an edge leaves open, or `null` for a solid wall. */
export const openSpanOf = (shape: EdgeShape): Vec2 | null => {
    switch (shape.kind) {
        case 'wall':
            return null;
        case 'open':
            return [0, chunkSize];
        default:
            return [shape.start, shape.end];
    }
};
