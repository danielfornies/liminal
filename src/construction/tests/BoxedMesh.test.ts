import { BoxGeometry, Frustum, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { SeededRandom } from '../../shared/random';
import { BoxedMesh } from '../BoxedMesh';

const viewOf = (from: Vector3, to: Vector3): Frustum => {
    const camera = new PerspectiveCamera(70, 16 / 9, 0.1, 100);
    camera.position.copy(from);
    camera.lookAt(to);
    camera.updateMatrixWorld();
    return new Frustum().setFromProjectionMatrix(
        new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
};

/** A floor of a chunk in a chunk 32 m along, with its box or without. */
const floorOf = (hasBox: boolean): BoxedMesh => {
    const geometry = new BoxGeometry(16, 0.1, 16);
    if (hasBox) geometry.computeBoundingBox();
    const mesh = new BoxedMesh(geometry);
    mesh.position.set(32, 0, 0);
    mesh.updateMatrixWorld();
    return mesh;
};

describe('BoxedMesh', () => {
    test('is left out of a view its sphere reaches into and its box does not', () => {
        const upwards = viewOf(new Vector3(32, 2, 0), new Vector3(40, 10, 0));
        expect(new Mesh().intersectsFrustum.call(floorOf(true), upwards)).toBe(true);
        expect(floorOf(true).intersectsFrustum(upwards)).toBe(false);
        // Without a box, as where a shader moves it, it goes by its sphere.
        expect(floorOf(false).intersectsFrustum(upwards)).toBe(true);
    });

    test('is never left out while any of it is in view', () => {
        const random = new SeededRandom(7);
        const within = (reach: number) => random.range(-reach, reach);
        let seen = 0;
        for (let look = 0; look < 400; look++) {
            const geometry = new BoxGeometry(random.range(0.1, 16), random.range(0.1, 6), random.range(0.1, 16));
            geometry.computeBoundingBox();
            const mesh = new BoxedMesh(geometry);
            mesh.position.set(within(30), within(5), within(30));
            mesh.rotation.y = within(Math.PI);
            mesh.updateMatrixWorld();
            const view = viewOf(new Vector3(0, 1.7, 0), new Vector3(within(5), 1.7 + within(3), within(5)));
            const corners = geometry.getAttribute('position');
            const isSeen = Array.from({ length: corners.count }, (_, corner) =>
                new Vector3().fromBufferAttribute(corners, corner).applyMatrix4(mesh.matrixWorld),
            ).some((corner) => view.containsPoint(corner));
            if (!isSeen) continue;

            seen++;
            expect(mesh.intersectsFrustum(view)).toBe(true);
        }
        expect(seen).toBeGreaterThan(50);
    });
});
