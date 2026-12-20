import type { MaterialKey } from '../../materials/materialCatalog';
import type { Vec3 } from '../../types/geometry';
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
    const pieces = mesh.segments(Math.min(24, Math.max(8, Math.round(radius * 24))), 6);
    const point = (index: number): Vec3 => {
        const angle = (index / pieces) * Math.PI * 2;
        const [a, b] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
        return axis === 'y' ? [cx + a, cy, cz + b] : axis === 'z' ? [cx + a, cy + b, cz] : [cx, cy + a, cz + b];
    };
    const wire = Math.min(0.02, Math.max(0.006, radius * 0.05));
    for (let index = 0; index < pieces; index++) mesh.tube(material, point(index), point(index + 1), wire, 3);
};

/** A round-headed stud of `material` at `[x, y, z]`, drawn as a short five-sided post: a screw, a nailhead, a bolt. */
export const rivet = (mesh: MeshBatcher, material: MaterialKey, [x, y, z]: Vec3, radius: number): void =>
    mesh.cylinder(material, [x, z], radius, [y - radius, y + radius], { segments: 5 });

/** A thin band of `material` round a vertical axis at `[x, y, z]`: a hoop, bead or collar, drawn as an open ring to cost few triangles. */
export const band = (mesh: MeshBatcher, material: MaterialKey, [x, y, z]: Vec3, radius: number, height: number): void =>
    mesh.cylinder(material, [x, z], radius, [y - height / 2, y + height / 2], { segments: 12, capped: false });
