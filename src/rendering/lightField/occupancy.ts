import type { Vec2 } from '../../types/geometry';
import type { Collider } from '../../types/world';

/**
 * A top-down grid of what stops light: walls, columns and anything else standing from the floor to above
 * head height. Cells are `cell` metres square; `origin` is the world corner of cell `(0, 0)`.
 */
export type Occupancy = { origin: Vec2; cell: number; columns: number; rows: number; blocked: Uint8Array };

/** How close to a cell's centre a solid must come to block the cell: just over half a cell, so no wall slips through. */
const blockRadius = 0.3;

/** Whether a collider is tall and grounded enough to cast light's shadow: walls and columns, not railings. */
export const castsLightShadow = (collider: Collider): boolean =>
    (collider.bottom ?? Number.NEGATIVE_INFINITY) <= 0.6 && (collider.top ?? Number.POSITIVE_INFINITY) >= 2;

const segmentDistance = ([px, pz]: Vec2, [ax, az]: Vec2, [bx, bz]: Vec2): number => {
    const [dx, dz] = [bx - ax, bz - az];
    const lengthSquared = dx * dx + dz * dz;
    const t = lengthSquared > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lengthSquared)) : 0;
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
};

const insidePolygon = ([px, pz]: Vec2, points: Vec2[]): boolean => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, zi] = points[i];
        const [xj, zj] = points[j];
        if (zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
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
            if (insidePolygon(point, collider.points)) return 0;
            let nearest = Number.POSITIVE_INFINITY;
            collider.points.forEach((from, index) => {
                const to = collider.points[(index + 1) % collider.points.length];
                nearest = Math.min(nearest, segmentDistance(point, from, to));
            });
            return nearest;
        }
    }
};

const boundsOf = (collider: Collider): [number, number, number, number] => {
    switch (collider.shape) {
        case 'box':
            return [collider.x0, collider.z0, collider.x1, collider.z1];
        case 'circle': {
            const [x, z] = collider.center;
            return [x - collider.radius, z - collider.radius, x + collider.radius, z + collider.radius];
        }
        case 'segment': {
            const { from, to, radius } = collider;
            return [
                Math.min(from[0], to[0]) - radius,
                Math.min(from[1], to[1]) - radius,
                Math.max(from[0], to[0]) + radius,
                Math.max(from[1], to[1]) + radius,
            ];
        }
        case 'polygon': {
            const xs = collider.points.map(([x]) => x);
            const zs = collider.points.map(([, z]) => z);
            return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
        }
    }
};

/** Rasterises the light-blocking colliders over `size` metres from `origin`. */
export const buildOccupancy = (colliders: Iterable<Collider>, origin: Vec2, size: Vec2, cell = 0.5): Occupancy => {
    const columns = Math.ceil(size[0] / cell);
    const rows = Math.ceil(size[1] / cell);
    const blocked = new Uint8Array(columns * rows);
    for (const collider of colliders) {
        if (!castsLightShadow(collider)) continue;

        const [x0, z0, x1, z1] = boundsOf(collider);
        const first = (value: number, start: number) => Math.max(0, Math.floor((value - blockRadius - start) / cell));
        const last = (value: number, start: number, count: number) =>
            Math.min(count - 1, Math.floor((value + blockRadius - start) / cell));
        for (let row = first(z0, origin[1]); row <= last(z1, origin[1], rows); row++) {
            for (let column = first(x0, origin[0]); column <= last(x1, origin[0], columns); column++) {
                const center: Vec2 = [origin[0] + (column + 0.5) * cell, origin[1] + (row + 0.5) * cell];
                if (colliderDistance(collider, center) < blockRadius) blocked[row * columns + column] = 1;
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
