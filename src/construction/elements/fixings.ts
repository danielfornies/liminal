import type { MaterialKey } from '../../materials/materialCatalog';
import { polarOffset } from '../../shared/geometry';
import { clamp } from '../../shared/math';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { MeshBatcher } from '../MeshBatcher';

// The small fixings props are finished with, each far cheaper than the sphere or torus it stands for.

/** A bolt or rivet head: a cube `size` metres across, a dozen triangles where a sphere costs a hundred. */
export const stud = (mesh: MeshBatcher, material: MaterialKey, [x, y, z]: Vec3, size = 0.02): void => {
    const half = size / 2;
    mesh.box(material, [x - half, y - half, z - half], [x + half, y + half, z + half]);
};

/**
 * A thin ring of `radius` metres about `axis` at `center`, drawn as straight tube pieces, since a torus costs
 * hundreds of triangles. Its wire is a twentieth of the radius, between 6 and 20 mm.
 */
export const thinRing = (
    mesh: MeshBatcher,
    material: MaterialKey,
    [cx, cy, cz]: Vec3,
    radius: number,
    axis: 'x' | 'y' | 'z' = 'y',
): void => {
    const pieces = mesh.segments(clamp(Math.round(radius * 24), 8, 24), 6);
    const point = (index: number): Vec3 => {
        const angle = (index / pieces) * Math.PI * 2;
        const [a, b] = polarOffset(angle, radius);
        return axis === 'y' ? [cx + a, cy, cz + b] : axis === 'z' ? [cx + a, cy + b, cz] : [cx, cy + a, cz + b];
    };
    const wire = clamp(radius * 0.05, 0.006, 0.02);
    for (let index = 0; index < pieces; index++) mesh.tube(material, point(index), point(index + 1), wire, 3);
};

/** A round-headed stud of `material` at `[x, y, z]`, drawn as a short five-sided post: a screw, a nailhead, a bolt. */
export const rivet = (mesh: MeshBatcher, material: MaterialKey, [x, y, z]: Vec3, radius: number): void =>
    mesh.cylinder(material, [x, z], radius, [y - radius, y + radius], { segments: 5 });

/** A thin band of `material` round a vertical axis at `[x, y, z]`: a hoop, bead or collar, drawn as an open ring to cost few triangles. */
export const band = (mesh: MeshBatcher, material: MaterialKey, [x, y, z]: Vec3, radius: number, height: number): void =>
    mesh.cylinder(material, [x, z], radius, [y - height / 2, y + height / 2], { segments: 12, capped: false });

/**
 * A raised frame of `material` on a face looking to +z at `depth`: two stiles and two rails round
 * `[x0, y0]` to `[x1, y1]`, each `width` broad and standing `proud` of the face. What makes a bare box of a
 * cabinet, a pew end or a tomb read as joined or carved. For another face, draw it in a frame turned that way.
 */
export const raisedFrame = (
    mesh: MeshBatcher,
    material: MaterialKey,
    [x0, y0]: Vec2,
    [x1, y1]: Vec2,
    depth: number,
    { width = 0.05, proud = 0.012 }: { width?: number; proud?: number } = {},
): void => {
    const front = depth + proud;
    for (const [left, right] of [
        [x0, x0 + width],
        [x1 - width, x1],
    ])
        mesh.box(material, [left, y0, depth], [right, y1, front], ['n']);
    for (const [low, high] of [
        [y0, y0 + width],
        [y1 - width, y1],
    ])
        mesh.box(material, [x0 + width, low, depth], [x1 - width, high, front], ['n', 'w', 'e']);
};
