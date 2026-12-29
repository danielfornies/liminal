import { type PaintKind, paintKindOf } from '../materials/paints';
import type { Motion } from '../types/machinery';
import type { BatchSlot } from './MeshBatcher';
import type { WeldedGeometry } from './weld';

/** One draw: the triangles of a slot, or of every slot of one `paint` in turn, `parts` saying which corners are whose. */
export type DrawnMesh = Pick<WeldedGeometry, 'indices' | 'corners'> & {
    paint?: PaintKind;
    parts: readonly { slot: BatchSlot; from: number; to: number }[];
};

const joined = (arrays: readonly Float32Array[]): Float32Array => {
    const out = new Float32Array(arrays.reduce((sum, array) => sum + array.length, 0));
    let at = 0;
    for (const array of arrays) {
        out.set(array, at);
        at += array.length;
    }
    return out;
};

/** What moves a draw's corners. */
export const motionOf = ({ hangs, drives }: WeldedGeometry['corners']): Motion => {
    if (hangs) return 'windborne';

    return drives ? 'driven' : 'still';
};

/** The batches in one draw, and each of them again as a stretch of that draw's own arrays. */
export const joinedMesh = (batches: readonly WeldedGeometry[], paint?: PaintKind): [DrawnMesh, WeldedGeometry[]] => {
    const corners = {
        positions: joined(batches.map((batch) => batch.corners.positions)),
        normals: joined(batches.map((batch) => batch.corners.normals)),
        uvs: joined(batches.map((batch) => batch.corners.uvs)),
        ...(batches[0].corners.hangs ? { hangs: joined(batches.flatMap(({ corners }) => corners.hangs ?? [])) } : {}),
        ...(batches[0].corners.drives
            ? { drives: joined(batches.flatMap(({ corners }) => corners.drives ?? [])) }
            : {}),
        ...(batches[0].corners.covers
            ? { covers: joined(batches.flatMap(({ corners }) => corners.covers ?? [])) }
            : {}),
    };
    const indices = new Uint32Array(batches.reduce((sum, batch) => sum + batch.indices.length, 0));
    let [index, corner] = [0, 0];
    const parts: DrawnMesh['parts'][number][] = [];
    const views = batches.map(({ slot, indices: own, corners: { positions } }) => {
        const [first, from] = [index, corner];
        for (const at of own) indices[index++] = at + from;
        corner += positions.length / 3;
        parts.push({ slot, from, to: corner });
        return { slot, indices: indices.subarray(first, index), corners };
    });
    return [{ paint, parts, indices, corners }, views];
};

/** Draws that are alike in what draws them as a single one, and which of its corners are each one's. */
export const joinedDraws = (draws: readonly DrawnMesh[]): [DrawnMesh, { from: number; to: number }[]] => {
    const [{ indices, corners, parts }] = joinedMesh(
        draws.map((draw) => ({ slot: draw.parts[0].slot, indices: draw.indices, corners: draw.corners })),
    );
    const stretches = parts.map(({ from, to }) => ({ from, to }));
    const slots = draws.flatMap((draw, index) =>
        draw.parts.map(({ slot, from, to }) => ({
            slot,
            from: from + stretches[index].from,
            to: to + stretches[index].from,
        })),
    );
    return [{ paint: draws[0].paint, indices, corners, parts: slots }, stretches];
};

/**
 * As few draws as the batches of one drawing can be made in: those of one paint together, what swings and what a
 * machine drives apart from what stands still what stands indoors from what does not, and what shows only from near by from the rest, and every other by
 * itself. The `batches` come back as views into the draws.
 */
export const merged = (batches: readonly WeldedGeometry[]): { meshes: DrawnMesh[]; batches: WeldedGeometry[] } => {
    const together = new Map<string, { paint: PaintKind; batches: WeldedGeometry[] }>();
    const meshes: DrawnMesh[] = [];
    const views: WeldedGeometry[] = [];
    for (const batch of batches) {
        const { slot, indices, corners } = batch;
        const paint = paintKindOf(slot.material);
        if (!paint) {
            meshes.push({ indices, corners, parts: [{ slot, from: 0, to: corners.positions.length / 3 }] });
            views.push(batch);
            continue;
        }
        const key = `${paint}:${motionOf(corners)}:${!!slot.indoors}:${JSON.stringify(slot.seen)}`;
        const group = together.get(key) ?? { paint, batches: [] };
        group.batches.push(batch);
        together.set(key, group);
    }
    for (const { paint, batches: alike } of together.values()) {
        const [mesh, parts] = joinedMesh(alike, paint);
        meshes.push(mesh);
        views.push(...parts);
    }
    return { meshes, batches: views };
};
