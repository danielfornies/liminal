import type { WeldedGeometry } from '../construction/weld';
import { footstepOf } from '../materials/footstepSurfaces';
import type { Vec2 } from '../types/geometry';
import type { FootstepSurface } from '../types/world';

/** How far above the feet a surface may lie and still be what they stand on: a rug, a mesh ground's facets. */
const reachAbove = 0.2;
/**
 * How far below the feet a surface may lie and still be what they stand on, so a floor without a sound of
 * its own is not heard as the storey under it.
 */
const reachBelow = 0.6;
/** Faces tilted less than this from level (as the y of their normal) can be stood on. */
const minimumUpward = 0.5;
/** How far over what it is level with a ground laid over another counts as lying, in metres. */
const laidOver = 0.01;
const cellMeters = 1;

/** An upward face in chunk-local metres: its corners' x, y, z in turn, and how a step on it sounds. */
type Footing = { surface: FootstepSurface; corners: Float32Array };

/** Height of the triangle at `(x, z)`, or `undefined` when the point lies outside it seen from above. */
const heightOn = ({ corners: c }: Footing, x: number, z: number): number | undefined => {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = c;
    const determinant = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(determinant) < 1e-9) return undefined;

    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / determinant;
    const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / determinant;
    const w = 1 - u - v;
    const epsilon = -1e-4;
    if (u < epsilon || v < epsilon || w < epsilon) return undefined;
    return u * ay + v * by + w * cy;
};

/**
 * What the ground of a chunk is made of underfoot, read from its built geometry: every face that can be
 * stood on, sorted into a grid of cells so a step looks only at the faces around it. Built on first use,
 * so only chunks someone walks through pay for it.
 */
export class FootingIndex {
    private cells?: Footing[][];

    constructor(
        private readonly batches: readonly WeldedGeometry[],
        /** Chunk size in metres; local coordinates run from 0 to it. */
        private readonly size: number,
    ) {}

    /** The surface under a chunk-local point for feet at `feet`: the highest within reach, if any. */
    surfaceAt([x, z]: Vec2, feet: number): FootstepSurface | undefined {
        const cells = this.build();
        const cell = cells[this.cellIndex(this.cellOf(x), this.cellOf(z))];
        let best: FootstepSurface | undefined;
        let bestHeight = Number.NEGATIVE_INFINITY;
        for (const footing of cell) {
            const height = heightOn(footing, x, z);
            if (
                height === undefined ||
                height > feet + reachAbove ||
                height < feet - reachBelow ||
                height <= bestHeight
            )
                continue;

            best = footing.surface;
            bestHeight = height;
        }
        return best;
    }

    private get perSide(): number {
        return Math.ceil(this.size / cellMeters);
    }

    private cellOf(coordinate: number): number {
        return Math.min(this.perSide - 1, Math.max(0, Math.floor(coordinate / cellMeters)));
    }

    private cellIndex(cx: number, cz: number): number {
        return cx + cz * this.perSide;
    }

    private build(): Footing[][] {
        if (this.cells) return this.cells;

        const cells: Footing[][] = Array.from({ length: this.perSide ** 2 }, () => []);
        for (const {
            slot,
            indices,
            corners: { positions, normals, covers },
        } of this.batches) {
            const surface = footstepOf(slot.material);
            if (!surface) continue;

            for (let i = 0; i < indices.length; i += 3) {
                const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
                if (normals[a + 1] + normals[b + 1] + normals[c + 1] < minimumUpward * 3) continue;

                // Ground laid over another is what one steps on where it hides most of it.
                if (covers && covers[indices[i]] + covers[indices[i + 1]] + covers[indices[i + 2]] < 1.5) continue;

                const corners = new Float32Array(9);
                corners.set(positions.subarray(a, a + 3));
                corners.set(positions.subarray(b, b + 3), 3);
                corners.set(positions.subarray(c, c + 3), 6);
                if (covers) for (const y of [1, 4, 7]) corners[y] += laidOver;
                const footing = { surface, corners };
                const xs = [corners[0], corners[3], corners[6]];
                const zs = [corners[2], corners[5], corners[8]];
                const [cx0, cx1] = [this.cellOf(Math.min(...xs)), this.cellOf(Math.max(...xs))];
                const [cz0, cz1] = [this.cellOf(Math.min(...zs)), this.cellOf(Math.max(...zs))];
                for (let cz = cz0; cz <= cz1; cz++) {
                    for (let cx = cx0; cx <= cx1; cx++) cells[this.cellIndex(cx, cz)].push(footing);
                }
            }
        }
        this.cells = cells;
        return cells;
    }
}
