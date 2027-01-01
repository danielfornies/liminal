import { type MaterialKey, materialCatalog } from '../materials/materialCatalog';
import type { MaterialSpec } from '../materials/materialSpec';
import { areGiven } from '../shared/drives';
import { length3 } from '../shared/vectors';
import type { DrawnMesh } from './merge';
import { keptPoints, weldedPoints } from './weld';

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
 * always shown, but for what stands in far off for something finer. What a machine drives throws the shadow it does at rest, where its corners are told,
 * but for what gives way before the great wave.
 */
export const castsTogether = ({ corners: { hangs, drives }, parts: [{ slot }] }: DrawnMesh): boolean =>
    castsItsShape(slot.material) &&
    !hangs &&
    !(drives && areGiven(drives)) &&
    !slot.laid &&
    !slot.indoors &&
    slot.seen?.kind !== 'within';

/**
 * What of a shape the sun's shadows can show. Points closer together than `finest`, a little under the finest texel of the
 * shadow map (`shadowMapSize` in `rendering/quality.ts`), are told as one, and the faces that leaves with no breadth go.
 * The corners of faces longer than `longest` stay where they are, or walls would come apart where they meet.
 */
const shadowGrain = { finest: 0.02, longest: 0.5 } as const;

/** Cells of the grid across x and z, and up: more than any chunk reaches. */
const grid = { across: 2 ** 14, up: 2 ** 16 } as const;

const coarsened = ({ indices, positions }: Casters): Casters => {
    const { finest, longest } = shadowGrain;
    const count = positions.length / 3;
    const isFixed = new Uint8Array(count);
    const isLong = (a: number, b: number): boolean =>
        length3(
            positions[a * 3] - positions[b * 3],
            positions[a * 3 + 1] - positions[b * 3 + 1],
            positions[a * 3 + 2] - positions[b * 3 + 2],
        ) > longest;
    for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i];
        const b = indices[i + 1];
        const c = indices[i + 2];
        if (isLong(a, b) || isLong(b, c) || isLong(c, a)) isFixed[a] = isFixed[b] = isFixed[c] = 1;
    }
    const cellOf = (point: number): number => {
        const x = Math.round(positions[point * 3] / finest);
        const y = Math.round(positions[point * 3 + 1] / finest);
        const z = Math.round(positions[point * 3 + 2] / finest);
        return ((x + grid.across / 2) * grid.up + y + grid.up / 2) * grid.across + z + grid.across / 2;
    };
    const told = new Map<number, number>();
    for (let point = 0; point < count; point++) if (isFixed[point]) told.set(cellOf(point), point);
    const standsFor = new Uint32Array(count);
    for (let point = 0; point < count; point++) {
        standsFor[point] = point;
        if (isFixed[point]) continue;

        const cell = cellOf(point);
        const first = told.get(cell);
        if (first === undefined) told.set(cell, point);
        else standsFor[point] = first;
    }
    const faces = new Uint32Array(indices.length);
    let length = 0;
    for (let i = 0; i < indices.length; i += 3) {
        const a = standsFor[indices[i]];
        const b = standsFor[indices[i + 1]];
        const c = standsFor[indices[i + 2]];
        if (a === b || b === c || c === a) continue;

        faces[length++] = a;
        faces[length++] = b;
        faces[length++] = c;
    }
    return keptPoints(faces.subarray(0, length), positions);
};

/** What a chunk's draws throw together, if there is more than one of them to save or one shows only from far off. */
export const castersOf = (meshes: readonly DrawnMesh[]): Casters | undefined => {
    const casting = meshes.filter(castsTogether);
    const isAlwaysShown = casting.every(({ parts: [{ slot }] }) => !slot.seen);
    if (casting.length < 2 && isAlwaysShown) return undefined;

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
    const indices = new Uint32Array(count);
    let index = 0;
    casting.forEach((mesh, which) => {
        for (const corner of mesh.indices) indices[index++] = pointOf[corner + offsets[which]];
    });
    return coarsened({ indices, positions });
};
