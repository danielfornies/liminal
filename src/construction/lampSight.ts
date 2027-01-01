import { Ray, Vector3 } from 'three';
import { materialCatalog } from '../materials/materialCatalog';
import type { MaterialSpec } from '../materials/materialSpec';
import type { WeldedGeometry } from './weld';

/**
 * How a lamp is told from what it hangs in, which is never wider than `within` metres: a wall or a table is further off. Of the
 * `looks` it takes out into the room, at most `mostShut` may end at something between where its shadows begin and there. They
 * begin at the first of `begins` for which that is so, or at the last.
 */
export const lampSightConfig = { looks: 40, mostShut: 0.4, within: 0.8, begins: [0.25, 0.5, 0.8] } as const;

const goldenAngle = Math.PI * (3 - Math.sqrt(5));

/** Ways out from a lamp, evenly spread over all that do not go up to what it hangs from. */
const looks = Array.from({ length: lampSightConfig.looks }, (_, index) => {
    const y = 0.2 - (1.2 * (index + 0.5)) / lampSightConfig.looks;
    const across = Math.sqrt(1 - y * y);
    return new Vector3(Math.cos(index * goldenAngle) * across, y, Math.sin(index * goldenAngle) * across);
});

const castsShadow = ({ slot: { material, laid } }: WeldedGeometry): boolean => {
    const spec: MaterialSpec = materialCatalog[material];
    return spec.kind === 'standard' && spec.castShadow !== false && !laid;
};

const ray = new Ray();
const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
const hit = new Vector3();

/** Calls `each` with every triangle of `batches` that comes within `reach` of `lamp`, in `corners`. */
const trianglesNear = (lamp: Vector3, batches: readonly WeldedGeometry[], reach: number, each: () => void): void => {
    for (const batch of batches) {
        if (!castsShadow(batch)) continue;

        const { indices } = batch;
        const { positions } = batch.corners;
        for (let i = 0; i < indices.length; i += 3) {
            let isNear = true;
            for (let axis = 0; isNear && axis < 3; axis++) {
                const [a, b, c] = [0, 1, 2].map((corner) => positions[indices[i + corner] * 3 + axis]);
                const at = lamp.getComponent(axis);
                isNear = Math.min(a, b, c) < at + reach && Math.max(a, b, c) > at - reach;
            }
            if (!isNear) continue;

            for (const [corner, point] of corners.entries()) point.fromArray(positions, indices[i + corner] * 3);
            each();
        }
    }
};

/**
 * How many metres from a lamp at `lamp`, in the coordinates of its chunk, its shadows begin: past its own shade, which would
 * shut it in, and short of the furniture.
 */
export const shadowsBegin = (lamp: Vector3, batches: readonly WeldedGeometry[]): number => {
    const { within, begins, mostShut } = lampSightConfig;
    // For each beginning, which looks meet something past it.
    const shut = begins.map(() => new Uint8Array(looks.length));
    trianglesNear(lamp, batches, within, () => {
        for (const [index, look] of looks.entries()) {
            ray.set(lamp, look);
            if (!ray.intersectTriangle(...corners, false, hit)) continue;

            const distance = hit.distanceTo(lamp);
            if (distance > within) continue;

            for (const [place, begin] of begins.entries()) if (distance > begin) shut[place][index] = 1;
        }
    });
    const first = begins.find(
        (_, place) => shut[place].reduce((sum, each) => sum + each, 0) <= mostShut * looks.length,
    );
    return first ?? within;
};
