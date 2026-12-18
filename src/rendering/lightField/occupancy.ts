import { colliderBounds, pointInPolygon } from '../../shared/geometry';
import type { Vec2 } from '../../types/geometry';
import type { Collider } from '../../types/world';

/**
 * A top-down grid of what stops light: walls, columns and anything else standing from the floor to above
 * head height. Cells are `cell` metres square; `origin` is the world corner of cell `(0, 0)`.
 */
export type Occupancy = { origin: Vec2; cell: number; columns: number; rows: number; blocked: Uint8Array };

/** How close to a cell's centre a solid must come to block the cell: just over half a cell, so no wall slips through. */
const blockRadius = 0.3;

/**
 * Whether a collider is tall and grounded enough to cast light's shadow: walls and columns, not railings.
 * Heights are from `floor`, the world height of the floor plane of the chunk being lit.
 */
export const castsLightShadow = (collider: Collider, floor = 0): boolean =>
    (collider.bottom ?? Number.NEGATIVE_INFINITY) <= floor + 0.6 &&
    (collider.top ?? Number.POSITIVE_INFINITY) >= floor + 2;

const segmentDistance = ([px, pz]: Vec2, [ax, az]: Vec2, [bx, bz]: Vec2): number => {
    const [dx, dz] = [bx - ax, bz - az];
    const lengthSquared = dx * dx + dz * dz;
    const t = lengthSquared > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lengthSquared)) : 0;
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
};

/** Distance from a point to a collider's outline, 0 inside it. */
export const colliderDistance = (collider: Collider, point: Vec2): number => {
    const [px, pz] = point;
    switch (collider.shape) {
        case 'box':
            return Math.hypot(
                Math.max(collider.x0 - px, 0, px - collider.x1),
                Math.max(collider.z0 - pz, 0, pz - collider.z1),
            );
        case 'circle':
            return Math.max(0, Math.hypot(px - collider.center[0], pz - collider.center[1]) - collider.radius);
        case 'segment':
            return Math.max(0, segmentDistance(point, collider.from, collider.to) - collider.radius);
        case 'polygon': {
            if (pointInPolygon(point, collider.points)) return 0;
            let nearest = Number.POSITIVE_INFINITY;
            collider.points.forEach((from, index) => {
                const to = collider.points[(index + 1) % collider.points.length];
                nearest = Math.min(nearest, segmentDistance(point, from, to));
            });
            return nearest;
        }
    }
};

/**
 * Whether a collider stops a lamp's light reaching the surfaces beyond it, for the spots and point lights
 * (see `occlusionConfig`): a room's walls, and solids known to stand from the floor to above head height.
 * Furniture, whose height is not known, lets it pass. Heights are from `floor`, as for {@link castsLightShadow}.
 */
export const stopsLampLight = (collider: Collider, floor = 0): boolean =>
    (collider.bottom ?? Number.NEGATIVE_INFINITY) <= floor + 0.6 &&
    (collider.wall === true || (collider.top !== undefined && collider.top >= floor + 2));

/**
 * Rasterises the light-blocking colliders over `size` metres from `origin`, those that `blocks`. A cell is
 * blocked where a solid comes within `radius` of its centre: just over half a cell, so no wall slips between cells.
 */
export const buildOccupancy = (
    colliders: Iterable<Collider>,
    origin: Vec2,
    size: Vec2,
    cell = 0.5,
    floor = 0,
    radius = blockRadius,
    blocks: (collider: Collider, floor: number) => boolean = castsLightShadow,
): Occupancy => {
    const columns = Math.ceil(size[0] / cell);
    const rows = Math.ceil(size[1] / cell);
    const blocked = new Uint8Array(columns * rows);
    for (const collider of colliders) {
        if (!blocks(collider, floor)) continue;

        const { x0, z0, x1, z1 } = colliderBounds(collider);
        const first = (value: number, start: number) => Math.max(0, Math.floor((value - radius - start) / cell));
        const last = (value: number, start: number, count: number) =>
            Math.min(count - 1, Math.floor((value + radius - start) / cell));
        for (let row = first(z0, origin[1]); row <= last(z1, origin[1], rows); row++) {
            for (let column = first(x0, origin[0]); column <= last(x1, origin[0], columns); column++) {
                const center: Vec2 = [origin[0] + (column + 0.5) * cell, origin[1] + (row + 0.5) * cell];
                if (colliderDistance(collider, center) < radius) blocked[row * columns + column] = 1;
            }
        }
    }
    return { origin, cell, columns, rows, blocked };
};

/** Whether a solid lies on the way from `from` to `to`, ignoring `margin` metres at both ends. */
export const isBlocked = (occupancy: Occupancy, from: Vec2, to: Vec2, margin: number): boolean => {
    const { origin, cell, columns, rows, blocked } = occupancy;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dz);
    if (length <= margin * 2) return false;

    const step = cell * 0.5;
    const count = Math.floor((length - margin * 2) / step);
    for (let index = 0; index <= count; index++) {
        const t = (margin + index * step) / length;
        const column = Math.floor((from[0] + dx * t - origin[0]) / cell);
        const row = Math.floor((from[1] + dz * t - origin[1]) / cell);
        if (column < 0 || row < 0 || column >= columns || row >= rows) continue;
        if (blocked[row * columns + column]) return true;
    }
    return false;
};

/** Whether a solid stands at `point`. Outside the grid nothing does. */
export const isOccupied = (occupancy: Occupancy, [x, z]: Vec2): boolean => {
    const { origin, cell, columns, rows, blocked } = occupancy;
    const column = Math.floor((x - origin[0]) / cell);
    const row = Math.floor((z - origin[1]) / cell);
    if (column < 0 || row < 0 || column >= columns || row >= rows) return false;
    return blocked[row * columns + column] === 1;
};
