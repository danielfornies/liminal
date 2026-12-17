import type { Rect, Vec3 } from '../types/geometry';

export type Quad = [Vec3, Vec3, Vec3, Vec3];

const axisIndices = { x: 0, y: 1, z: 2 } as const;

export type SpaceAxis = keyof typeof axisIndices;

/** The rectangle lying at `at` on `axis`, spanning `min`..`max` on the other two axes. */
export const axisQuad = (axis: SpaceAxis, at: number, min: Vec3, max: Vec3): Quad => {
    const index = axisIndices[axis];
    const [u, v] = [0, 1, 2].filter((other) => other !== index);
    const corner = (uValue: number, vValue: number): Vec3 => {
        const point: Vec3 = [0, 0, 0];
        point[index] = at;
        point[u] = uValue;
        point[v] = vValue;
        return point;
    };
    return [corner(min[u], min[v]), corner(max[u], min[v]), corner(max[u], max[v]), corner(min[u], max[v])];
};

/** A floor-plane rectangle raised to `height`. */
export const levelQuad = ({ x0, z0, x1, z1 }: Rect, height: number): Quad =>
    axisQuad('y', height, [x0, height, z0], [x1, height, z1]);
