import { type MaterialKey, materialCatalog } from '../materials/materialCatalog';
import type { MaterialSpec } from '../materials/materialSpec';
import type { DrawnMesh } from './merge';
import { weldedPoints } from './weld';

/** The faces of a chunk that throw its shadows, as one shape: three `indices` a triangle into points in space. */
export type Casters = { indices: Uint16Array | Uint32Array; positions: Float32Array };

/** Whether a material throws the shadow of its bare shape: one with no holes and no back of its own, and nothing the wind stirs. */
const castsItsShape = (key: MaterialKey): boolean => {
    const spec: MaterialSpec = materialCatalog[key];
    if (spec.kind !== 'standard') return false;

    return (
        spec.castShadow !== false &&
        spec.castShadow !== 'near' &&
        !spec.cutout &&
        !spec.thin &&
        !spec.sway &&
        !spec.wave &&
        !spec.afloat
    );
};

/**
 * Whether a draw throws its shadow as part of its chunk's {@link Casters}. What swings throws its own, as does what is not
 * always shown. What a machine drives throws the shadow it does at rest, where its corners are told.
 */
export const castsTogether = ({ corners: { hangs }, parts: [{ slot }] }: DrawnMesh): boolean =>
    castsItsShape(slot.material) && !hangs && !slot.laid && !slot.indoors && !slot.within;

/** What a chunk's draws throw together, if there is more than one of them to save. */
export const castersOf = (meshes: readonly DrawnMesh[]): Casters | undefined => {
    const casting = meshes.filter(castsTogether);
    if (casting.length < 2) return undefined;

    const points = new Float32Array(casting.reduce((sum, { corners }) => sum + corners.positions.length, 0));
    const offsets: number[] = [];
    let at = 0;
    for (const { corners } of casting) {
        offsets.push(at / 3);
        points.set(corners.positions, at);
        at += corners.positions.length;
    }
    const { indices: pointOf, positions } = weldedPoints(points);
    const count = casting.reduce((sum, { indices }) => sum + indices.length, 0);
    const indices = positions.length / 3 > 0xffff ? new Uint32Array(count) : new Uint16Array(count);
    let index = 0;
    casting.forEach((mesh, which) => {
        for (const corner of mesh.indices) indices[index++] = pointOf[corner + offsets[which]];
    });
    return { indices, positions };
};
