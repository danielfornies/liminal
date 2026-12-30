import type { MaterialKey } from '../../materials/materialCatalog';
import { lerp } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import type { ChunkContext } from '../ChunkContext';
import { valueNoise } from '../sculpt/sdf';
import type { SculptedMesh } from '../sculpt/surfaceNets';

/** What grows on the ledges and the crown of each rock. */
const growthOn: Partial<Record<MaterialKey, MaterialKey>> = {
    cragRock: 'cragMoss',
    cragPale: 'cragTurf',
    cragDark: 'cragFern',
};

/** How far each corner's normal keeps to its own facet instead of the curve of the rock: split stone, not dough. */
const facet = 0.75;

/**
 * Lays sculpted rock into the chunk, split along its facets, with whatever grows on such rock wherever it lies level enough
 * for it. `isHidden` says of a corner that nobody can see it, under the ground: a triangle all of whose corners are is left out.
 * Rock that `isBare` has nothing on it but what is planted there, and up to a height or so it may be `wet`.
 */
export const layRock = (
    { mesh, origin: [ox, oz] }: ChunkContext,
    { positions, normals }: SculptedMesh,
    rock: MaterialKey,
    isHidden: (corner: Vec3) => boolean,
    { isBare = false, wet }: { isBare?: boolean; wet?: { rock: MaterialKey; upTo: number } } = {},
): void => {
    const growth = (isBare ? undefined : growthOn[rock]) ?? rock;
    for (let v = 0; v < positions.length; v += 9) {
        const corner = (from: Float32Array, at: number): Vec3 => [from[v + at], from[v + at + 1], from[v + at + 2]];
        const [a, b, c] = [corner(positions, 0), corner(positions, 3), corner(positions, 6)];
        if ([a, b, c].every(isHidden)) continue;

        const [e, f] = [
            [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
            [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        ];
        const cross: Vec3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        const length = Math.hypot(...cross);
        if (length < 1e-6) continue;

        const flat: Vec3 = [cross[0] / length, cross[1] / length, cross[2] / length];
        const shaded = [0, 3, 6].map((at): Vec3 => {
            const own = corner(normals, at);
            const mixed: Vec3 = [
                lerp(own[0], flat[0], facet),
                lerp(own[1], flat[1], facet),
                lerp(own[2], flat[2], facet),
            ];
            const long = Math.hypot(...mixed);
            return long < 0.2 ? flat : [mixed[0] / long, mixed[1] / long, mixed[2] / long];
        });
        const patch = valueNoise((a[0] + ox) * 0.7, a[1] * 0.7, (a[2] + oz) * 0.7) * 0.18;
        const grown = flat[1] > 0.68 + patch;
        const isWet = wet && a[1] < wet.upTo + patch * 9;
        mesh.smoothTriangle(
            isWet ? wet.rock : grown ? growth : rock,
            [a, b, c],
            [shaded[0], shaded[1], shaded[2]],
            flat,
        );
    }
};
