import {
    HalfFloatType,
    InstancedMesh,
    LinearFilter,
    LinearMipmapLinearFilter,
    Matrix4,
    Mesh,
    type Object3D,
    PerspectiveCamera,
    Plane,
    RenderTarget,
    type Scene,
    Sphere,
    Vector3,
    Vector4,
    WebGLCoordinateSystem,
} from 'three';
import { MeshStandardNodeMaterial, type WebGPURenderer } from 'three/webgpu';
import { worldConfig } from '../design/worldConfig';
import type { SharedUniforms } from '../materials/sharedUniforms';

import type { Haze } from './HazeGrid';
import type { ScenePass } from './ShaderWarmer';
import { SmallerCopies } from './SmallerCopies';
import { withoutSunShadows } from './sunShadows';

const textureBias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const clipBias = 0.003;

/**
 * What the floor's mirror leaves out, so it costs a fraction of the view. It drops whatever lies past the
 * next room or two (`reachMeters` to its nearest point, along the ground), and lit things too small for their distance to show
 * in a floor that blurs them (a radius under `smallestShare` of it). The hazed sky shows in their place,
 * much as they would have, and lamps keep their reflections however small.
 */
const reflectionCut = { reachMeters: 32, smallestShare: 0.025 } as const;

/** How far still water mirrors, which blurs nothing: from one end of a flooded tunnel to the station past the other, in metres. */
const waterReachMeters = 112;

/** How far a mirror of full strength would reach: a faint one, as in a yard's puddles, shows only what is near. */
const reachAtFullStrength = 36;

/** How far a chunk's corners lie from its middle, in metres: no batch of it stands out farther. */
const chunkReach = worldConfig.chunkSize * Math.SQRT1_2;

/** Whether a mesh too small for its distance may go: an opaque lit surface, rather than a lamp or glass. */
const mayGoWhenSmall = ({ material }: Mesh): boolean =>
    material instanceof MeshStandardNodeMaterial && !material.transparent;

/**
 * One mirror image of the scene across the horizontal plane at `height`, shared by every floor and
 * pool: all of them lie on (or within centimetres of) that plane. Mipmapped, so rough floors blur it.
 * Reflective meshes live on their own layer, which the mirror camera does not render.
 */
export class PlanarReflection {
    private readonly target = new RenderTarget(1, 1, {
        type: HalfFloatType,
        generateMipmaps: true,
        minFilter: LinearMipmapLinearFilter,
        magFilter: LinearFilter,
    });
    private readonly copies: SmallerCopies;
    private readonly mirrorCamera = new PerspectiveCamera();
    private readonly cameraPosition = new Vector3();
    private readonly lookTarget = new Vector3();
    private readonly clipPlane = new Plane();
    private readonly clipVector = new Vector4();
    private readonly corner = new Vector4();
    private readonly bounds = new Sphere();
    /** Whether the plane is that of still water standing in a room, rather than a floor's. */
    isWater = false;
    /** What the mirror's pass leaves out (see {@link reflectionCut}), to show again once it is drawn. */
    private readonly leftOut: Object3D[] = [];

    constructor(
        private readonly renderer: WebGPURenderer,
        private readonly shared: SharedUniforms,
        private readonly haze: Haze,
        private scale: number,
        private readonly sky: Object3D,
        /** World height of the mirror plane; it follows the floor the player stands on. */
        public height = 0,
        /** Layers the mirror shows besides the default, such as the sky and glowing air. */
        extraLayers: readonly number[] = [],
    ) {
        this.target.texture.name = 'mirror';
        this.copies = new SmallerCopies(renderer, this.target.texture);
        shared.u_reflectionMap.value = this.target.texture;
        this.mirrorCamera.coordinateSystem = renderer.coordinateSystem;
        for (const layer of extraLayers) this.mirrorCamera.layers.enable(layer);
    }

    /** The mirror's pass, for compiling shaders ahead of the frame (see `ShaderWarmer`). */
    get pass(): ScenePass {
        return { target: this.target, camera: this.mirrorCamera };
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

    /**
     * Clips everything below the mirror plane through the near plane (Lengyel's oblique frustum). WebGPU's depth
     * runs from 0 at the near plane to 1 at the far one, WebGL's from -1.
     */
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
        const fromMinusOne = this.renderer.coordinateSystem === WebGLCoordinateSystem;
        this.clipVector.multiplyScalar((fromMinusOne ? 2 : 1) / this.clipVector.dot(this.corner));
        e[2] = this.clipVector.x;
        e[6] = this.clipVector.y;
        e[10] = this.clipVector.z + (fromMinusOne ? 1 : 0) - clipBias;
        e[14] = this.clipVector.w;
    }

    private render(scene: Scene): void {
        const { renderer } = this;
        const previousTarget = renderer.getRenderTarget();
        renderer.setRenderTarget(this.target);
        this.leaveOutDistant(scene);
        const { mirrorCamera } = this;
        const draw = () => this.haze.during(mirrorCamera, () => renderer.render(scene, mirrorCamera));
        const { u_mirrorEyeDepth: eyeDepth } = this.shared;
        eyeDepth.value = this.height - mirrorCamera.position.y;
        withoutSunShadows(scene, () => this.copies.after(draw));
        eyeDepth.value = 0;
        for (const object of this.leftOut) object.visible = true;
        this.leftOut.length = 0;
        renderer.setRenderTarget(previousTarget);
    }

    /**
     * Hides what {@link reflectionCut} leaves out of the mirror. The sky, which is never culled, and instanced
     * meshes, whose bounds cover one instance only, always stay.
     */
    private leaveOutDistant(scene: Scene): void {
        const eye = this.mirrorCamera.position;
        const { reachMeters, smallestShare } = reflectionCut;
        const farthest = this.isWater
            ? waterReachMeters
            : Math.min(reachMeters, reachAtFullStrength * this.shared.u_reflectionIntensity.value);
        // Dark water lies under a roof, and the sky would only show through the floors a mirror cannot draw.
        if (this.isWater) this.leaveOut(this.sky);
        scene.traverseVisible((object) => {
            if (!(object instanceof Mesh) || !object.frustumCulled || object instanceof InstancedMesh) return;

            const sphere = object.geometry.boundingSphere;
            if (!sphere) return;

            this.bounds.copy(sphere).applyMatrix4(object.matrixWorld);
            const { center, radius } = this.bounds;
            // Along the ground: the sphere round a batch as tall as a chimney reaches far past the chunk it stands on.
            const reach = Math.min(radius, chunkReach);
            const distance = Math.max(0, Math.hypot(center.x - eye.x, center.z - eye.z) - reach);
            const tooSmall = radius < distance * smallestShare && mayGoWhenSmall(object);
            if (distance <= farthest && !tooSmall) return;

            this.leaveOut(object);
        });
    }

    private leaveOut(object: Object3D): void {
        object.visible = false;
        this.leftOut.push(object);
    }
}
