import { Box3, type PerspectiveCamera, type Scene, Vector3 } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { BuiltChunk } from '../construction/buildChunk';
import { worldConfig } from '../design/worldConfig';
import type { MaterialKey } from '../materials/materialCatalog';
import type { SharedUniforms } from '../materials/sharedUniforms';

import type { Haze } from './HazeGrid';
import { chunkBeyond, RoomCapture, roomBoxFrom } from './RoomCapture';
import type { ScenePass } from './ShaderWarmer';

/**
 * How the mirrors' room is seen. Only within `reachMeters` of a mirror is it seen at all, from `standOffMeters`
 * out from the nearest glass facing the eye, one of its six views every `framesPerView` frames. It is seen from a new place only once the nearest mirror wants it `moveMeters` from the old one.
 * It sees `farMeters`, to the far wall of the next room: any less, and an archway in a dark room mirrors as bright sky.
 * Glass facing down is a mirrored ceiling from `overheadFrom` metres up, and the underside of something lower.
 */
const mirrorProbeConfig = {
    reachMeters: 12,
    standOffMeters: 1.5,
    moveMeters: 1,
    overheadFrom: 2,
    framesPerView: 2,
    farMeters: 32,
} as const;

/** One triangle of a looking-glass, in world coordinates. */
type Facet = { centre: Vector3; normal: Vector3; floor: number };

/** A chunk's looking-glasses, and whether any of them hangs overhead, facing down off the ceiling. */
type Glasses = { facets: Facet[]; overhead: boolean };

/** Glass too small to stand a probe in front of, in square metres: the rims and edges of a mirror's slab. */
const smallestFacet = 0.01;

/**
 * The room round the nearest mirror, as six low views from a point in front of it, which every looking-glass
 * in that room shows through its box (`withMirror` in `materials/surfaceMaterial.ts`). One view is drawn every
 * other frame, and only near a mirror, so a dream's mirrors cost under a millisecond: soft, a beat late, and
 * empty of the one looking into them. Seen from somewhere new, the room comes in over the next twelve frames.
 */
export class MirrorProbe {
    private readonly capture: RoomCapture;
    /** Where the room is seen from, and the box it is taken as: empty until it is first seen. */
    private readonly probe = new Vector3();
    private readonly box = new Box3();
    private face = 0;
    private frame = 0;
    private readonly facets = new WeakMap<BuiltChunk, Glasses>();
    private readonly eye = new Vector3();

    constructor(
        renderer: WebGPURenderer,
        private readonly shared: SharedUniforms,
        haze: Haze,
        texels: number,
        /** Layers the capture shows besides the default: floors, water, the sky and glowing air. */
        layers: readonly number[],
        private readonly isMirror: (key: MaterialKey) => boolean,
    ) {
        this.capture = new RoomCapture(renderer, shared, haze, texels, layers, mirrorProbeConfig.farMeters);
        // The shaders bind the capture as they compile, so it is set once, before any of them is.
        shared.u_mirrorMap.value = this.capture.target.texture;
    }

    /** The capture's pass, for compiling shaders ahead of the frame (see `ShaderWarmer`). */
    get pass(): ScenePass {
        return this.capture.pass;
    }

    /** See `RoomCapture.relink`. */
    relink(): void {
        this.capture.relink();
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
        this.capture.drawFace(scene, chunks, this.face);
        this.face = (this.face + 1) % 6;
    }

    private nearestFacet<Chunk extends BuiltChunk>(
        chunks: readonly Chunk[],
    ): { facet: Facet; chunk: Chunk } | undefined {
        let nearest: { facet: Facet; chunk: Chunk } | undefined;
        let nearestDistance: number = mirrorProbeConfig.reachMeters;
        const toEye = new Vector3();
        for (const chunk of chunks) {
            if (chunkBeyond(chunk, this.eye, 1)) continue;

            for (const facet of this.glassesOf(chunk).facets) {
                toEye.subVectors(this.eye, facet.centre);
                const distance = toEye.length();
                if (distance >= nearestDistance || toEye.dot(facet.normal) <= 0) continue;

                nearestDistance = distance;
                nearest = { facet, chunk };
            }
        }
        return nearest;
    }

    /** The triangles of a chunk's looking-glasses, upright or overhead, found once. */
    private glassesOf(chunk: BuiltChunk): Glasses {
        const known = this.facets.get(chunk);
        if (known) return known;

        const origin = new Vector3().setFromMatrixPosition(chunk.group.matrixWorld);
        const found: Glasses = { facets: [], overhead: false };
        const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
        for (const { slot, indices, corners } of chunk.batches) {
            if (!this.isMirror(slot.material)) continue;

            for (let i = 0; i < indices.length; i += 3) {
                a.fromArray(corners.positions, indices[i] * 3);
                b.fromArray(corners.positions, indices[i + 1] * 3);
                c.fromArray(corners.positions, indices[i + 2] * 3);
                const normal = b.clone().sub(a).cross(c.clone().sub(a));
                const area = normal.length() / 2;
                normal.normalize();
                const centre = a.clone().add(b).add(c).divideScalar(3).add(origin);
                const overhead = normal.y < -0.5 && centre.y > chunk.elevation + mirrorProbeConfig.overheadFrom;
                if (area < smallestFacet || (Math.abs(normal.y) > 0.5 && !overhead)) continue;

                found.facets.push({ centre, normal, floor: chunk.elevation });
                found.overhead ||= overhead;
            }
        }
        this.facets.set(chunk, found);
        return found;
    }

    /**
     * Takes the room as far as the walls of `chunk` along each axis from just before `facet`, up to `ceiling`,
     * and stands the probe out in front of the glass within it, unless the last capture was seen from near
     * enough there. Under a mirrored ceiling, all the room's glass shows it as seen from its middle, so walking
     * from pane to pane never has it drawn anew.
     */
    private placeProbe(facet: Facet, chunk: BuiltChunk, ceiling: number): void {
        const floor = facet.centre.y - facet.floor > ceiling ? facet.centre.y - 1.5 : facet.floor;
        const middle = new Vector3()
            .setFromMatrixPosition(chunk.group.matrixWorld)
            .addScalar(worldConfig.chunkSize / 2);
        const { overhead } = this.glassesOf(chunk);
        const start = overhead ? middle : facet.centre.clone().addScaledVector(facet.normal, 0.3);
        const box = roomBoxFrom(start, floor, ceiling, chunk);
        const wanted = overhead
            ? middle.setY(floor + mirrorProbeConfig.overheadFrom)
            : facet.centre.clone().addScaledVector(facet.normal, mirrorProbeConfig.standOffMeters);
        if (!overhead) wanted.y = Math.max(facet.centre.y, floor + 1.2);
        wanted.clamp(box.min.clone().addScalar(0.25), box.max.clone().subScalar(0.25));
        if (!this.box.isEmpty() && this.probe.distanceTo(wanted) < mirrorProbeConfig.moveMeters) return;

        this.probe.copy(wanted);
        this.box.copy(box);
        const { shared } = this;
        shared.u_mirrorProbe.value.copy(wanted);
        shared.u_mirrorBoxMin.value.copy(box.min);
        shared.u_mirrorBoxMax.value.copy(box.max);
        this.capture.standAt(wanted);
    }
}
