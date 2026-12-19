import { BufferGeometry, Float32BufferAttribute, Mesh, type Scene, type ShaderMaterial } from 'three';
import { type BatchedGeometry, MeshBatcher } from '../construction/MeshBatcher';
import { drawStandIn } from '../construction/standIn';
import { worldConfig } from '../design/worldConfig';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { createStandInMaterial } from '../materials/standInMaterial';
import { ambientFactor, defaultDarkness } from '../rendering/lightField/bake';
import type { ChunkInfo } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { chunkAt, chunkKey } from './chunkKeys';

/**
 * How the ring of stand-ins behaves. A stand-in dissolves away over `dissolveSeconds` once its chunk is
 * built, and in over as long when it comes into the ring's far rim; nearer in, where a built chunk has just
 * been taken down, it is there at once. `lamplight` is how brightly a stand-in's rooms seem lit by their
 * lamps, as the light field's luminance, and `sink` how far it sits below its chunk's floor plane, both
 * matched by eye against the chunks they stand in for.
 */
export const standInRingConfig = { dissolveSeconds: 1.2, lamplight: 0.5, sink: 0.08 } as const;

type StandIn = {
    coordinates: ChunkCoordinates;
    mesh: Mesh<BufferGeometry, ShaderMaterial>;
    presence: number;
    leaving: boolean;
};

/** What the ring needs of the world: each chunk's plan, and whether it is built for real. */
export type StandInWorld = {
    plannedInfo: (coordinates: ChunkCoordinates) => ChunkInfo;
    isBuilt: (coordinates: ChunkCoordinates) => boolean;
};

/** A stand-in drawn and waiting on the textures it takes its colours from. */
type HeldStandIn = { info: ChunkInfo; batches: BatchedGeometry[] };

/**
 * Keeps a stand-in (`construction/standIn.ts`) for every chunk within `radius` chunks of the player that is
 * not built, so the world goes on past the built chunks into the haze. It reads the plan without
 * committing anything, so a place seen from afar is still decided only when it is built. A stand-in whose
 * materials' textures are still baking is held back until they are, since its colours come from them.
 */
export class StandInRing {
    private readonly standIns = new Map<string, StandIn>();
    /** Stand-ins drawn and waiting on their textures, by chunk key. */
    private readonly held = new Map<string, HeldStandIn>();
    private readonly material: ShaderMaterial;

    constructor(
        private readonly scene: Scene,
        private readonly world: StandInWorld,
        private readonly library: MaterialLibrary,
        shared: SharedUniforms,
        /** Chunks from the player the ring reaches, from the quality preset. */
        private readonly radius: number,
    ) {
        this.material = createStandInMaterial(shared);
    }

    /**
     * Gives way to built chunks, drops what fell out of reach, dissolves what is coming or going, and draws
     * new stand-ins, nearest first, until the budget runs out.
     */
    update(position: Vec2, deltaSeconds: number, budgetMilliseconds: number): void {
        const center = chunkAt(position[0], position[1], worldConfig.chunkSize);
        const { radius } = this;
        const missing: ChunkCoordinates[] = [];
        for (let dx = -radius; dx <= radius; dx++) {
            for (let dz = -radius; dz <= radius; dz++) {
                if (Math.hypot(dx, dz) > radius + 0.5) continue;

                const coordinates = { x: center.x + dx, z: center.z + dz };
                const standIn = this.standIns.get(chunkKey(coordinates));
                const built = this.world.isBuilt(coordinates);
                if (standIn) standIn.leaving = built;
                else if (!built) missing.push(coordinates);
            }
        }
        const distance = ({ x, z }: ChunkCoordinates) => Math.hypot(x - center.x, z - center.z);
        const step = deltaSeconds / standInRingConfig.dissolveSeconds;
        for (const [key, standIn] of this.standIns) {
            standIn.presence = Math.min(1, Math.max(0, standIn.presence + (standIn.leaving ? -step : step)));
            const gone = standIn.leaving && standIn.presence <= 0;
            if (gone || distance(standIn.coordinates) > radius + 1.5) this.remove(key);
        }
        missing.sort((a, b) => distance(a) - distance(b));
        const instant = !Number.isFinite(budgetMilliseconds);
        const deadline = performance.now() + budgetMilliseconds;
        for (const coordinates of missing) {
            if (performance.now() > deadline) break;

            const presence = instant || distance(coordinates) <= worldConfig.loadRadius + 2 ? 1 : 0;
            this.add(coordinates, presence);
        }
        this.release(missing);
    }

    /** Lets go of held stand-ins whose chunks are no longer missing. */
    private release(missing: readonly ChunkCoordinates[]): void {
        const wanted = new Set(missing.map(chunkKey));
        for (const key of this.held.keys()) if (!wanted.has(key)) this.held.delete(key);
    }

    private add(coordinates: ChunkCoordinates, presence: number): void {
        const key = chunkKey(coordinates);
        const size = worldConfig.chunkSize;
        const origin: Vec2 = [coordinates.x * size, coordinates.z * size];
        const { info, batches } = this.held.get(key) ?? this.draw(coordinates, origin);
        if (!this.library.prepare(batches.map((batch) => batch.slot.material))) {
            this.held.set(key, { info, batches });
            return;
        }
        this.held.delete(key);
        const mesh = new Mesh(standInGeometry(info, batches, this.library), this.material);
        mesh.position.set(origin[0], info.elevation - standInRingConfig.sink, origin[1]);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        const standIn: StandIn = { coordinates, mesh, presence, leaving: false };
        // One material serves every stand-in, so each sets its own presence before it is drawn.
        mesh.onBeforeRender = () => {
            const uniform = this.material.uniforms.u_presence;
            if (uniform.value === standIn.presence) return;

            uniform.value = standIn.presence;
            this.material.uniformsNeedUpdate = true;
        };
        this.scene.add(mesh);
        this.standIns.set(key, standIn);
    }

    private draw(coordinates: ChunkCoordinates, origin: Vec2): HeldStandIn {
        const info = this.world.plannedInfo(coordinates);
        const batcher = new MeshBatcher(origin);
        drawStandIn(info, batcher);
        return { info, batches: batcher.entries() };
    }

    private remove(key: string): void {
        const standIn = this.standIns.get(key);
        if (!standIn) return;

        this.scene.remove(standIn.mesh);
        standIn.mesh.geometry.dispose();
        this.standIns.delete(key);
    }
}

/**
 * The drawn stand-in as one geometry: each vertex carries its material's colour from far off, the share of
 * its place's fill that reaches it (dimmed by the zone's darkness, as the light field dims it between
 * lamps), and whether the sun reaches it: everywhere in the open air, only on the roof indoors.
 */
const standInGeometry = (info: ChunkInfo, batches: BatchedGeometry[], library: MaterialLibrary): BufferGeometry => {
    const { zone } = info;
    const outdoor = zone.enclosure === 'outdoor';
    const darkness = zone.atmosphere.darkness ?? defaultDarkness(outdoor);
    const fill = ambientFactor(outdoor, 0, standInRingConfig.lamplight, 1, darkness);
    const positions: number[] = [];
    const normals: number[] = [];
    const albedos: number[] = [];
    const lights: number[] = [];
    for (const entry of batches) {
        const color = library.distantColor(entry.slot.material);
        positions.push(...entry.positions);
        normals.push(...entry.normals);
        for (let index = 1; index < entry.positions.length; index += 3) {
            albedos.push(color.r, color.g, color.b);
            lights.push(fill, outdoor || entry.positions[index] >= zone.ceilingHeight - 0.01 ? 1 : 0);
        }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('a_albedo', new Float32BufferAttribute(albedos, 3));
    geometry.setAttribute('a_light', new Float32BufferAttribute(lights, 2));
    geometry.computeBoundingSphere();
    return geometry;
};
