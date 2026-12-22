import {
    Box3,
    CubeCamera,
    HalfFloatType,
    LinearFilter,
    LinearMipmapLinearFilter,
    type PerspectiveCamera,
    type Scene,
    Vector3,
} from 'three';
import { CubeRenderTarget, type WebGPURenderer } from 'three/webgpu';
import type { BuiltChunk } from '../construction/buildChunk';
import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { colliderBounds } from '../shared/geometry';
import type { ScenePass } from './ShaderWarmer';

/**
 * How the mirrors' room is seen. Only within `reachMeters` of a mirror is it seen at all, from `standOffMeters`
 * out from the nearest glass facing the eye, as far as `farMeters`, one of its six views every `framesPerView`
 * frames. It is seen from a new place only once the nearest mirror wants it `moveMeters` from the old one.
 */
const mirrorProbeConfig = {
    reachMeters: 12,
    standOffMeters: 1.5,
    farMeters: 16,
    moveMeters: 1,
    framesPerView: 2,
} as const;

/** One triangle of a looking-glass, in world coordinates. */
type Facet = { centre: Vector3; normal: Vector3; floor: number };

/** Glass too small to stand a probe in front of, in square metres: the rims and edges of a mirror's slab. */
const smallestFacet = 0.01;

/**
 * The room round the nearest mirror, as six low views from a point in front of it, which every looking-glass
 * in that room shows through its box (`withMirror` in `materials/surfaceMaterial.ts`). One view is drawn every
 * other frame, and only near a mirror, so a dream's mirrors cost under a millisecond: soft, a beat late, and
 * empty of the one looking into them. Seen from somewhere new, the room comes in over the next twelve frames.
 */
export class MirrorProbe {
    private readonly cubeCamera: CubeCamera;
    private readonly target: CubeRenderTarget;
    /** Where the room is seen from, and the box it is taken as: empty until it is first seen. */
    private readonly probe = new Vector3();
    private readonly box = new Box3();
    private face = 0;
    private frame = 0;
    private readonly facets = new WeakMap<BuiltChunk, Facet[]>();
    private readonly eye = new Vector3();

    constructor(
        private readonly renderer: WebGPURenderer,
        private readonly shared: SharedUniforms,
        texels: number,
        /** Layers the capture shows besides the default: floors, water, the sky and glowing air. */
        layers: readonly number[],
        private readonly isMirror: (key: MaterialKey) => boolean,
    ) {
        this.target = new CubeRenderTarget(texels, {
            type: HalfFloatType,
            generateMipmaps: true,
            minFilter: LinearMipmapLinearFilter,
            magFilter: LinearFilter,
        });
        // The shaders bind the capture as they compile, so it is set once, before any of them is. Drawn into
        // first, it is made a target from the start: three.js remakes a sampled texture drawn into later, under
        // the shaders still bound to the old one.
        shared.u_mirrorMap.value = this.target.texture;
        for (let face = 0; face < 6; face++) {
            renderer.setRenderTarget(this.target, face);
            renderer.clear();
        }
        renderer.setRenderTarget(null);
        this.cubeCamera = new CubeCamera(0.05, mirrorProbeConfig.farMeters, this.target);
        for (const layer of layers) this.cubeCamera.layers.enable(layer);
    }

    /** The capture's pass, for compiling shaders ahead of the frame (see `ShaderWarmer`). */
    get pass(): ScenePass {
        return { target: this.target, camera: this.faceCamera(0) };
    }

    /**
     * Draws the next view of the room round the mirror nearest the eye among the loaded `chunks`, if one is in
     * reach. `ceilingOf` is how high a chunk's rooms rise over its floor.
     */
    update<Chunk extends BuiltChunk>(
        scene: Scene,
        camera: PerspectiveCamera,
        chunks: readonly Chunk[],
        ceilingOf: (chunk: Chunk) => number,
    ): void {
        camera.getWorldPosition(this.eye);
        const nearest = this.nearestFacet(chunks);
        if (!nearest) return;

        this.frame = (this.frame + 1) % mirrorProbeConfig.framesPerView;
        if (this.frame !== 0) return;

        if (this.face === 0) this.placeProbe(nearest.facet, nearest.chunk, ceilingOf(nearest.chunk));
        this.drawFace(scene, chunks);
        this.face = (this.face + 1) % 6;
    }

    /** Whether `chunk` lies more than `chunks` chunks from `point` along either axis, by its middle. */
    private beyond(chunk: BuiltChunk, point: Vector3, chunks: number): boolean {
        const size = worldConfig.chunkSize;
        const { elements } = chunk.group.matrixWorld;
        const reach = (chunks + 0.5) * size;
        return (
            Math.abs(elements[12] + size / 2 - point.x) > reach || Math.abs(elements[14] + size / 2 - point.z) > reach
        );
    }

    private nearestFacet<Chunk extends BuiltChunk>(
        chunks: readonly Chunk[],
    ): { facet: Facet; chunk: Chunk } | undefined {
        let nearest: { facet: Facet; chunk: Chunk } | undefined;
        let nearestDistance: number = mirrorProbeConfig.reachMeters;
        const toEye = new Vector3();
        for (const chunk of chunks) {
            if (this.beyond(chunk, this.eye, 1)) continue;

            for (const facet of this.facetsOf(chunk)) {
                toEye.subVectors(this.eye, facet.centre);
                const distance = toEye.length();
                if (distance >= nearestDistance || toEye.dot(facet.normal) <= 0) continue;

                nearestDistance = distance;
                nearest = { facet, chunk };
            }
        }
        return nearest;
    }

    /** The upright triangles of a chunk's looking-glasses, found once. */
    private facetsOf(chunk: BuiltChunk): Facet[] {
        const known = this.facets.get(chunk);
        if (known) return known;

        const origin = new Vector3().setFromMatrixPosition(chunk.group.matrixWorld);
        const found: Facet[] = [];
        const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
        for (const { slot, positions } of chunk.batches) {
            if (!this.isMirror(slot.material)) continue;

            for (let i = 0; i < positions.length; i += 9) {
                a.fromArray(positions, i);
                b.fromArray(positions, i + 3);
                c.fromArray(positions, i + 6);
                const normal = b.clone().sub(a).cross(c.clone().sub(a));
                const area = normal.length() / 2;
                normal.normalize();
                if (area < smallestFacet || Math.abs(normal.y) > 0.5) continue;

                const centre = a.clone().add(b).add(c).divideScalar(3).add(origin);
                found.push({ centre, normal, floor: chunk.elevation });
            }
        }
        this.facets.set(chunk, found);
        return found;
    }

    /**
     * Takes the room as far as the walls of `chunk` along each axis from just before `facet`, up to `ceiling`,
     * and stands the probe out in front of the glass within it, unless the last capture was seen from near
     * enough there.
     */
    private placeProbe(facet: Facet, chunk: BuiltChunk, ceiling: number): void {
        const floor = facet.centre.y - facet.floor > ceiling ? facet.centre.y - 1.5 : facet.floor;
        const start = facet.centre.clone().addScaledVector(facet.normal, 0.3);
        const span = worldConfig.chunkSize;
        const box = new Box3();
        box.min.set(start.x - span, floor, start.z - span);
        box.max.set(start.x + span, floor + ceiling, start.z + span);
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
        const wanted = facet.centre.clone().addScaledVector(facet.normal, mirrorProbeConfig.standOffMeters);
        wanted.y = Math.max(facet.centre.y, floor + 1.2);
        wanted.clamp(box.min.clone().addScalar(0.25), box.max.clone().subScalar(0.25));
        if (!this.box.isEmpty() && this.probe.distanceTo(wanted) < mirrorProbeConfig.moveMeters) return;

        this.probe.copy(wanted);
        this.box.copy(box);
        const { shared } = this;
        shared.u_mirrorProbe.value.copy(wanted);
        shared.u_mirrorBoxMin.value.copy(box.min);
        shared.u_mirrorBoxMax.value.copy(box.max);
        this.cubeCamera.position.copy(wanted);
        this.cubeCamera.updateMatrixWorld();
    }

    private faceCamera(face: number): PerspectiveCamera {
        if (this.cubeCamera.coordinateSystem !== this.renderer.coordinateSystem) {
            this.cubeCamera.coordinateSystem = this.renderer.coordinateSystem;
            this.cubeCamera.updateCoordinateSystem();
        }
        return this.cubeCamera.children[face] as PerspectiveCamera;
    }

    /**
     * Draws the next view of the room, without the floor's mirror, which is drawn for the eye alone. Only the
     * chunks round the probe are drawn: three.js walks every object it is not told to skip, and that walk is
     * most of a view's cost.
     */
    private drawFace(scene: Scene, chunks: readonly BuiltChunk[]): void {
        const { renderer, shared } = this;
        const hidden = chunks.filter((chunk) => chunk.group.visible && this.beyond(chunk, this.probe, 1));
        for (const chunk of hidden) chunk.group.visible = false;
        const reflection = shared.u_reflectionIntensity.value;
        shared.u_reflectionIntensity.value = 0;
        // Mipmaps once the last view is in.
        this.target.texture.mipmapsAutoUpdate = this.face === 5;
        const previous = renderer.getRenderTarget();
        renderer.setRenderTarget(this.target, this.face);
        renderer.render(scene, this.faceCamera(this.face));
        renderer.setRenderTarget(previous);
        shared.u_reflectionIntensity.value = reflection;
        for (const chunk of hidden) chunk.group.visible = true;
    }
}
