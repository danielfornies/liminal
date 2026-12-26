import { Box3, type Frustum, type FrustumArray, Mesh } from 'three';

const standing = new Box3();

/**
 * A mesh left out of every view that its box lies outside of, where its geometry has one. three.js goes by the sphere
 * round a mesh alone, and the sphere round the floor or a wall of a chunk reaches far past it: a fifth of the triangles a
 * street sent to the GPU lay outside the view.
 */
export class BoxedMesh extends Mesh {
    override intersectsFrustum(frustum: Frustum | FrustumArray): boolean {
        if (!super.intersectsFrustum(frustum)) return false;

        const { boundingBox } = this.geometry;
        return !boundingBox || frustum.intersectsBox(standing.copy(boundingBox).applyMatrix4(this.matrixWorld));
    }
}
