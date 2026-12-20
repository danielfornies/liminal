import { InstancedBufferAttribute, type InstancedBufferGeometry, Mesh, type Scene } from 'three';
import type { MeshBasicNodeMaterial } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { SeededRandom } from '../../shared/random';
import type { Rect, Vec3 } from '../../types/geometry';
import { createParticleGeometry } from './particleMaterial';
import { createPoolMistMaterial, type WispKind } from './poolMistMaterial';

/** A pool steam may rise off: its outline and water height in the world, and how thickly it steams, 0 to 1. */
export type SteamingPool = { rect: Rect; water: number; mist: number };

export const poolMistConfig = {
    /** Wisps at once over the pools near the player, at most. */
    capacity: 256,
    /** Wisps over each square metre of water where a place steams fully. */
    perSquareMetre: 1.1,
    /** Most wisps over any one pool. */
    perPool: 80,
    /** Share of the wisps that curl up off the water; the rest lie low along it. */
    plumes: 0.3,
    /** How far in from the pool's edge each kind rises: the wide, low bank keeps further in. */
    inset: { plume: 0.35, blanket: 0.7 } satisfies Record<WispKind, number>,
} as const;

/** A wisp: where it rises from, `[x, water, z]`, its kind, and its strength, lifetime, phase and noise seed. */
export type Wisp = { from: Vec3; kind: WispKind; random: [number, number, number, number] };

/**
 * The wisps over `pools`, nearest first, as many as their area and steam ask, up to the capacity. Each
 * pool's are drawn from its own seed, so the same pool always steams the same way.
 */
export const wispsOver = (pools: SteamingPool[]): Wisp[] => {
    const { capacity, perSquareMetre, perPool, plumes, inset } = poolMistConfig;
    const wisps: Wisp[] = [];
    for (const { rect, water, mist } of pools) {
        const width = rect.x1 - rect.x0;
        const depth = rect.z1 - rect.z0;
        if (width <= inset.plume * 2 || depth <= inset.plume * 2 || mist <= 0) continue;

        const random = new SeededRandom(Math.round(rect.x0 * 31 + rect.z0 * 977 + water * 13));
        const count = Math.min(perPool, capacity - wisps.length, Math.ceil(width * depth * perSquareMetre * mist));
        for (let index = 0; index < count; index++) {
            const kind = random.next() < plumes ? 'plume' : 'blanket';
            // A pool too narrow for the bank's inset has it down its middle.
            const insetX = Math.min(inset[kind], width / 2);
            const insetZ = Math.min(inset[kind], depth / 2);
            const x = rect.x0 + insetX + random.next() * (width - insetX * 2);
            const z = rect.z0 + insetZ + random.next() * (depth - insetZ * 2);
            wisps.push({
                from: [x, water, z],
                kind,
                random: [0.55 + 0.45 * mist, random.next(), random.next(), random.next()],
            });
        }
    }
    return wisps;
};

/**
 * Steam rising off warm pools near the player, as their places ask (`Weather.mist`): a low bank lying along
 * the water and wisps curling up out of it, lit by the hall around them. See `createPoolMistMaterial`. One
 * draw for every pool near.
 */
export class PoolMist {
    private readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
    private placed = '';

    constructor(scene: Scene, shared: SharedUniforms, layer: number) {
        const geometry = createParticleGeometry(poolMistConfig.capacity);
        geometry.setAttribute('a_kind', new InstancedBufferAttribute(new Float32Array(poolMistConfig.capacity), 1));
        geometry.instanceCount = 0;
        this.mesh = new Mesh(geometry, createPoolMistMaterial(shared));
        this.mesh.frustumCulled = false;
        this.mesh.layers.set(layer);
        this.mesh.renderOrder = 10;
        this.mesh.visible = false;
        this.mesh.name = 'air:mist';
        scene.add(this.mesh);
    }

    /** Lays wisps over `pools`, nearest first, the same ones each time the same pools are near. */
    show(pools: SteamingPool[]): void {
        const key = pools
            .map(({ rect, water, mist }) => `${rect.x0},${rect.z0},${rect.x1},${rect.z1},${water},${mist}`)
            .join(';');
        if (key === this.placed) return;

        this.placed = key;
        const geometry = this.mesh.geometry;
        const seeds = geometry.getAttribute('a_seed');
        const randoms = geometry.getAttribute('a_random');
        const kinds = geometry.getAttribute('a_kind');
        const wisps = wispsOver(pools);
        wisps.forEach(({ from, kind, random }, index) => {
            seeds.setXYZ(index, ...from);
            kinds.setX(index, kind === 'plume' ? 1 : 0);
            randoms.setXYZW(index, ...random);
        });
        seeds.needsUpdate = true;
        kinds.needsUpdate = true;
        randoms.needsUpdate = true;
        geometry.instanceCount = wisps.length;
        this.mesh.visible = wisps.length > 0;
    }
}
