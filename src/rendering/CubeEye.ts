import { CubeCamera, type PerspectiveCamera, type Vector3 } from 'three';
import type { WebGPURenderer } from 'three/webgpu';

/** An eye that looks out from one point all round, in six views that together make a cube. */
export class CubeEye {
    private readonly camera: CubeCamera;

    /** @param layers The layers it sees besides the default. */
    constructor(
        private readonly renderer: WebGPURenderer,
        target: ConstructorParameters<typeof CubeCamera>[2],
        layers: readonly number[],
        near: number,
        far: number,
    ) {
        this.camera = new CubeCamera(near, far, target);
        for (const layer of layers) this.camera.layers.enable(layer);
    }

    get position(): Vector3 {
        return this.camera.position;
    }

    standAt(position: Vector3): void {
        this.camera.position.copy(position);
        this.camera.updateMatrixWorld();
    }

    /** Has every view begin `near` metres off and end at `far`. */
    reach(near: number, far: number): void {
        for (const view of this.camera.children as PerspectiveCamera[]) {
            view.near = near;
            view.far = far;
            view.updateProjectionMatrix();
        }
    }

    /** View `face` of the six, in the order of a cube's faces. */
    view(face: number): PerspectiveCamera {
        if (this.camera.coordinateSystem !== this.renderer.coordinateSystem) {
            this.camera.coordinateSystem = this.renderer.coordinateSystem;
            this.camera.updateCoordinateSystem();
        }
        return this.camera.children[face] as PerspectiveCamera;
    }
}
