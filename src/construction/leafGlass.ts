import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Matrix4, Mesh, Vector3 } from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import { type MaterialKey, materialCatalog } from '../materials/materialCatalog';
import type { LeafParts } from '../world/DoorSystem';
import { type DrawnMesh, joinedMesh } from './merge';

/** The glass of one door leaf, drawn in the leaf's own frame, and the parts that carry the leaf. */
export type Pane = { drawn: DrawnMesh; parts: LeafParts };

/** Whether what is drawn on a leaf is plain glass, which {@link hungGlass} draws with the glass of other leaves. */
export const isPane = ({ parts: [{ slot }] }: DrawnMesh): boolean => {
    const spec = materialCatalog[slot.material];
    return spec.kind === 'glass' && !('reflection' in spec);
};

const standing = new Matrix4();
const sliding = new Matrix4();
const point = new Vector3();

/** One mesh of the panes, all of glass `material`, each carried along whenever its leaf moves. */
const glassOf = (material: MaterialKey, panes: readonly Pane[], library: MaterialLibrary): Mesh => {
    const [{ indices, corners, parts: stretches }] = joinedMesh(
        panes.map(({ drawn }) => ({ slot: { material }, indices: drawn.indices, corners: drawn.corners })),
    );
    const geometry = new BufferGeometry();
    const positions = new BufferAttribute(corners.positions, 3).setUsage(DynamicDrawUsage);
    const normals = new BufferAttribute(corners.normals, 3).setUsage(DynamicDrawUsage);
    geometry.setIndex(new BufferAttribute(indices, 1));
    geometry.setAttribute('position', positions);
    geometry.setAttribute('normal', normals);
    geometry.setAttribute('uv', new BufferAttribute(corners.uvs, 2));
    for (const [index, { drawn, parts }] of panes.entries()) {
        const { from, to } = stretches[index];
        const { positions: ownPositions, normals: ownNormals } = drawn.corners;
        const follow = () => {
            standing.makeRotationY(parts.turn.rotation.y).setPosition(parts.turn.position);
            standing.multiply(sliding.makeTranslation(parts.slide.position));
            for (let corner = 0; corner < to - from; corner++) {
                point.fromArray(ownPositions, corner * 3).applyMatrix4(standing);
                point.toArray(corners.positions, (from + corner) * 3);
                point.fromArray(ownNormals, corner * 3).transformDirection(standing);
                point.toArray(corners.normals, (from + corner) * 3);
            }
            positions.needsUpdate = true;
            normals.needsUpdate = true;
            geometry.computeBoundingSphere();
        };
        follow();
        const others = parts.follow;
        parts.follow = () => {
            others?.();
            follow();
        };
    }
    const mesh = new Mesh(geometry, library.get(material));
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
};

/**
 * The glass of a chunk's doors, in one mesh for each kind of glass, in chunk coordinates. A pane is a few dozen
 * corners, so a moving leaf carries them along (`LeafParts.follow`), where a mesh for each pane would cost two draws.
 */
export const hungGlass = (panes: readonly Pane[], library: MaterialLibrary): Mesh[] => {
    const materialOf = ({ drawn }: Pane) => drawn.parts[0].slot.material;
    return [...new Set(panes.map(materialOf))].map((material) =>
        glassOf(
            material,
            panes.filter((pane) => materialOf(pane) === material),
            library,
        ),
    );
};
