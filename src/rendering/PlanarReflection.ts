import {
    HalfFloatType,
    LinearFilter,
    LinearMipmapLinearFilter,
    Matrix4,
    PerspectiveCamera,
    Plane,
    type Scene,
    Vector3,
    Vector4,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import type { SharedUniforms } from '../materials/sharedUniforms';

const textureBias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const clipBias = 0.003;

/**
 * One mirror image of the scene across the horizontal plane at `height`, shared by every floor and
 * pool: all of them lie on (or within centimetres of) that plane. Mipmapped, so rough floors blur it.
 * Reflective meshes live on their own layer, which the mirror camera does not render.
 */
export class PlanarReflection {
    private readonly target = new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        generateMipmaps: true,
        minFilter: LinearMipmapLinearFilter,
        magFilter: LinearFilter,
    });
    private readonly mirrorCamera = new PerspectiveCamera();
    private readonly cameraPosition = new Vector3();
    private readonly lookTarget = new Vector3();
    private readonly clipPlane = new Plane();
    private readonly clipVector = new Vector4();
    private readonly corner = new Vector4();

    constructor(
        private readonly renderer: WebGLRenderer,
        private readonly shared: SharedUniforms,
        private scale: number,
        /** World height of the mirror plane; it follows the floor the player stands on. */
        public height = 0,
        /** A layer the mirror shows besides the default, such as the sky and glowing air. */
        extraLayer?: number,
    ) {
        shared.u_reflectionMap.value = this.target.texture;
        if (extraLayer !== undefined) this.mirrorCamera.layers.enable(extraLayer);
    }

    setSize(width: number, height: number, scale = this.scale): void {
        this.scale = scale;
        this.target.setSize(Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale)));
    }

    /** Renders the mirror image, or switches reflections off for this frame when `intensity` is 0. */
    update(scene: Scene, camera: PerspectiveCamera, intensity: number): void {
        camera.getWorldPosition(this.cameraPosition);
        const visible = intensity > 0.001 && this.cameraPosition.y > this.height + 0.05;
        this.shared.u_reflectionIntensity.value = visible ? intensity : 0;
        this.shared.u_reflectionHeight.value = this.height;
        if (!visible) return;

        this.placeMirrorCamera(camera);
        this.shared.u_reflectionMatrix.value
            .copy(textureBias)
            .multiply(this.mirrorCamera.projectionMatrix)
            .multiply(this.mirrorCamera.matrixWorldInverse);
        this.applyObliqueClip();
        this.render(scene);
    }

    private placeMirrorCamera(camera: PerspectiveCamera): void {
        const mirror = this.mirrorCamera;
        const { height } = this;
        mirror.position.set(this.cameraPosition.x, 2 * height - this.cameraPosition.y, this.cameraPosition.z);
        camera.getWorldDirection(this.lookTarget).add(this.cameraPosition);
        this.lookTarget.y = 2 * height - this.lookTarget.y;
        mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
        mirror.up.y = -mirror.up.y;
        mirror.lookAt(this.lookTarget);
        mirror.far = camera.far;
        mirror.updateMatrixWorld();
        mirror.projectionMatrix.copy(camera.projectionMatrix);
        mirror.projectionMatrix.elements[8] *= -1;
        mirror.projectionMatrix.elements[12] *= -1;
    }

    /** Clips everything below the mirror plane through the near plane (Lengyel's oblique frustum). */
    private applyObliqueClip(): void {
        const projection = this.mirrorCamera.projectionMatrix;
        this.clipPlane.set(new Vector3(0, 1, 0), -this.height).applyMatrix4(this.mirrorCamera.matrixWorldInverse);
        this.clipVector.set(
            this.clipPlane.normal.x,
            this.clipPlane.normal.y,
            this.clipPlane.normal.z,
            this.clipPlane.constant,
        );
        const e = projection.elements;
        this.corner.set(
            (Math.sign(this.clipVector.x) + e[8]) / e[0],
            (Math.sign(this.clipVector.y) + e[9]) / e[5],
            -1,
            (1 + e[10]) / e[14],
        );
        this.clipVector.multiplyScalar(2 / this.clipVector.dot(this.corner));
        e[2] = this.clipVector.x;
        e[6] = this.clipVector.y;
        e[10] = this.clipVector.z + 1 - clipBias;
        e[14] = this.clipVector.w;
    }

    private render(scene: Scene): void {
        const { renderer } = this;
        const previousTarget = renderer.getRenderTarget();
        const previousShadowUpdate = renderer.shadowMap.autoUpdate;
        renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(this.target);
        renderer.clear();
        renderer.render(scene, this.mirrorCamera);
        renderer.setRenderTarget(previousTarget);
        renderer.shadowMap.autoUpdate = previousShadowUpdate;
    }
}
