import {
    Box3,
    CubeCamera,
    HalfFloatType,
    LinearFilter,
    LinearMipmapLinearFilter,
    NearestFilter,
    type PerspectiveCamera,
    RenderTarget,
    type Scene,
    Texture,
    Vector3,
} from 'three';
import { texture } from 'three/tsl';
import { CubeRenderTarget, MeshBasicNodeMaterial, QuadMesh, type WebGPURenderer } from 'three/webgpu';
import type { BuiltChunk } from '../construction/buildChunk';
import { worldConfig } from '../design/worldConfig';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { colliderBounds } from '../shared/geometry';

import type { Haze } from './HazeGrid';
import type { ScenePass } from './ShaderWarmer';
import { SmallerCopies } from './SmallerCopies';
import { withoutSunShadows } from './sunShadows';

/** How far a capture sees, in metres, unless it is told otherwise. */
const farMeters = 16;

/** Whether `chunk` lies more than `chunks` chunks from `point` along either axis, by its middle. */
export const chunkBeyond = (chunk: BuiltChunk, point: Vector3, chunks: number): boolean => {
    const size = worldConfig.chunkSize;
    const { elements } = chunk.group.matrixWorld;
    const reach = (chunks + 0.5) * size;
    return Math.abs(elements[12] + size / 2 - point.x) > reach || Math.abs(elements[14] + size / 2 - point.z) > reach;
};

/** The room round `start` as a box: as far as the walls of `chunk` along each axis, from `floor` up `ceiling` metres. */
export const roomBoxFrom = (start: Vector3, floor: number, ceiling: number, chunk: BuiltChunk): Box3 => {
    const span = worldConfig.chunkSize;
    const box = new Box3(
        new Vector3(start.x - span, floor, start.z - span),
        new Vector3(start.x + span, floor + ceiling, start.z + span),
    );
    for (const collider of chunk.colliders) {
        if (!collider.wall) continue;

        const { x0, z0, x1, z1 } = colliderBounds(collider);
        if (start.z > z0 && start.z < z1) {
            if (x0 >= start.x) box.max.x = Math.min(box.max.x, x0);
            if (x1 <= start.x) box.min.x = Math.max(box.min.x, x1);
        }
        if (start.x > x0 && start.x < x1) {
            if (z0 >= start.z) box.max.z = Math.min(box.max.z, z0);
            if (z1 <= start.z) box.min.z = Math.max(box.min.z, z1);
        }
    }
    return box;
};

/** The world round a point as six low views from it, drawn one at a time. */
export class RoomCapture {
    readonly target: CubeRenderTarget;
    private readonly copies: SmallerCopies;
    private readonly cubeCamera: CubeCamera;
    /** One view as it is drawn, before it is copied into its face of the cube (see {@link relink}). */
    private view: RenderTarget;
    private readonly viewed = texture(new Texture());
    private readonly quad: QuadMesh;

    constructor(
        private readonly renderer: WebGPURenderer,
        private readonly shared: SharedUniforms,
        private readonly haze: Haze,
        private readonly texels: number,
        /** Layers the capture shows besides the default: floors, water, the sky and glowing air. */
        layers: readonly number[],
        far = farMeters,
    ) {
        this.target = new CubeRenderTarget(texels, {
            type: HalfFloatType,
            generateMipmaps: true,
            minFilter: LinearMipmapLinearFilter,
            magFilter: LinearFilter,
            depthBuffer: false,
        });
        this.copies = new SmallerCopies(renderer, this.target.texture);
        // Drawn into before any shader binds it, it is made a target from the start: three.js remakes a sampled
        // texture drawn into later, under the shaders still bound to the old one.
        for (let face = 0; face < 6; face++) {
            renderer.setRenderTarget(this.target, face);
            renderer.clear();
        }
        renderer.setRenderTarget(null);
        this.cubeCamera = new CubeCamera(0.05, far, this.target);
        for (const layer of layers) this.cubeCamera.layers.enable(layer);
        this.view = this.emptyView();
        this.viewed.value = this.view.texture;
        const material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false });
        material.colorNode = this.viewed;
        this.quad = new QuadMesh(material);
    }

    private emptyView(): RenderTarget {
        return new RenderTarget(this.texels, this.texels, {
            type: HalfFloatType,
            minFilter: NearestFilter,
            magFilter: NearestFilter,
        });
    }

    /**
     * Has the next view look up every texture anew, for when one the surfaces read was made again, as the floor's
     * mirror and the lamps' small shadows are when the window changes size. Until a still surface is drawn into
     * a new target, or one of a new size, three.js draws it with the textures it first met there, gone or not.
     */
    relink(): void {
        this.view.dispose();
        this.view = this.emptyView();
        this.viewed.value = this.view.texture;
    }

    /** The capture's pass, for compiling shaders ahead of the frame (see `ShaderWarmer`). */
    get pass(): ScenePass {
        return { target: this.view, camera: this.faceCamera(0) };
    }

    standAt(position: Vector3): void {
        this.cubeCamera.position.copy(position);
        this.cubeCamera.updateMatrixWorld();
    }

    /**
     * Draws view `face`, without the floor's mirror, which is drawn for the eye alone. Only the chunks round
     * the capture are drawn: three.js walks every object it is not told to skip, and that walk is most of a
     * view's cost.
     */
    drawFace(scene: Scene, chunks: readonly BuiltChunk[], face: number): void {
        const { renderer, shared, target } = this;
        const hidden = chunks.filter((chunk) => chunk.group.visible && chunkBeyond(chunk, this.cubeCamera.position, 1));
        for (const chunk of hidden) chunk.group.visible = false;
        const reflection = shared.u_reflectionIntensity.value;
        shared.u_reflectionIntensity.value = 0;
        const previous = renderer.getRenderTarget();
        renderer.setRenderTarget(this.view);
        const camera = this.faceCamera(face);
        withoutSunShadows(scene, () => this.haze.during(camera, () => renderer.render(scene, camera)));
        renderer.setRenderTarget(target, face);
        this.copies.after(() => this.quad.render(renderer), face === 5);
        renderer.setRenderTarget(previous);
        shared.u_reflectionIntensity.value = reflection;
        for (const chunk of hidden) chunk.group.visible = true;
    }

    private faceCamera(face: number): PerspectiveCamera {
        if (this.cubeCamera.coordinateSystem !== this.renderer.coordinateSystem) {
            this.cubeCamera.coordinateSystem = this.renderer.coordinateSystem;
            this.cubeCamera.updateCoordinateSystem();
        }
        return this.cubeCamera.children[face] as PerspectiveCamera;
    }
}
