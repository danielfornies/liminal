import type { Vec2, Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';

/** Single sheets of office paper: lying, leaning or caught in the air. */

/** Half the width and half the length of a sheet. */
const half: Vec2 = [0.115, 0.16];

/** How often each page of the atlas turns up (`paperDriftTextures.ts`): mostly typed white. */
const pages = [0, 0, 0, 0, 1, 1, 2, 2, 3] as const;

const normalised = ([x, y, z]: Vec3): Vec3 => {
    const length = Math.hypot(x, y, z) || 1;
    return [x / length, y / length, z / length];
};

const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

/**
 * One sheet with its middle at `at`, lying across `normal` and turned `yaw` about it, printed with a page of its own.
 * It shows from both sides.
 */
export const addLooseSheet = (
    { mesh, random }: Pick<ChunkContext, 'mesh' | 'random'>,
    at: Vec3,
    normal: Vec3,
    yaw: number,
): void => {
    const up = normalised(normal);
    const heading: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)];
    const across = normalised(cross(up, heading));
    const along = cross(across, up);
    const corner = (x: number, z: number): Vec3 => [
        at[0] + across[0] * x * half[0] + along[0] * z * half[1],
        at[1] + across[1] * x * half[0] + along[1] * z * half[1],
        at[2] + across[2] * x * half[0] + along[2] * z * half[1],
    ];
    const page = random.pick(pages);
    const [u, v] = [(page % 2) / 2, Math.floor(page / 2) / 2];
    mesh.quad('loosePaper', [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], up, [
        [u, v],
        [u + 0.5, v],
        [u + 0.5, v + 0.5],
        [u, v + 0.5],
    ]);
};
