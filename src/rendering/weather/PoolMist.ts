import { type InstancedBufferGeometry, Mesh, type Scene } from 'three';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { SeededRandom } from '../../shared/random';
import type { Rect, Vec3 } from '../../types/geometry';
import type { ParticleLook } from './particleLooks';
import { createParticleGeometry, createParticleMaterial, type ParticleMaterial } from './particleMaterial';

/** A pool steam may rise off: its outline and water height in the world, and how thickly it steams, 0 to 1. */
export type SteamingPool = { rect: Rect; water: number; mist: number };

export const poolMistConfig = {
    /** Wisps at once over the pools near the player, at most. */
    capacity: 256,
    /** Wisps over each square metre of water where a place steams fully. */
    perSquareMetre: 1.1,
    /** Most wisps over any one pool. */
    perPool: 80,
    /** How far in from the pool's edge they rise. */
    inset: 0.35,
} as const;

/** A wisp of steam: wide, low and faint, lying along the warm water. */
const wisp: ParticleLook = {
    count: poolMistConfig.capacity,
    fullDensity: 1,
    radius: 1,
    below: 0,
    above: 1,
    size: [2.2, 0.75],
    velocity: [0, 0, 0],
    carried: 0,
    wander: 0,
    wanderHertz: 0,
    shape: 'puff',
    blending: 'over',
    color: '#eef0ef',
    opacity: 0.2,
    near: [0.6, 1.6],
};

/** A wisp: where it rises from, `[x, water, z]`, and its strength, lifetime, phase and a spare draw. */
export type Wisp = { from: Vec3; random: [number, number, number, number] };

/**
 * The wisps over `pools`, nearest first, as many as their area and steam ask, up to the capacity. Each
 * pool's are drawn from its own seed, so the same pool always steams the same way.
 */
export const wispsOver = (pools: SteamingPool[]): Wisp[] => {
    const { capacity, perSquareMetre, perPool, inset } = poolMistConfig;
    const wisps: Wisp[] = [];
    for (const { rect, water, mist } of pools) {
        const width = rect.x1 - rect.x0 - inset * 2;
        const depth = rect.z1 - rect.z0 - inset * 2;
        if (width <= 0 || depth <= 0 || mist <= 0) continue;

        const random = new SeededRandom(Math.round(rect.x0 * 31 + rect.z0 * 977 + water * 13));
        const count = Math.min(perPool, capacity - wisps.length, Math.ceil(width * depth * perSquareMetre * mist));
        for (let index = 0; index < count; index++) {
            const x = rect.x0 + inset + random.next() * width;
            const z = rect.z0 + inset + random.next() * depth;
            wisps.push({
                from: [x, water, z],
                random: [0.55 + 0.45 * mist, random.next(), random.next(), random.next()],
            });
        }
    }
    return wisps;
};

/**
 * Steam rising off warm pools near the player, as their places ask (`Weather.mist`): wisps lifting from
 * the water, drifting and thinning, lit by the hall around them. One draw for every pool near.
 */
export class PoolMist {
    private readonly mesh: Mesh<InstancedBufferGeometry, ParticleMaterial>;
    private placed = '';

    constructor(scene: Scene, shared: SharedUniforms, layer: number) {
        const geometry = createParticleGeometry(poolMistConfig.capacity);
        geometry.instanceCount = 0;
        this.mesh = new Mesh(geometry, createParticleMaterial(wisp, shared));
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
        const wisps = wispsOver(pools);
        wisps.forEach(({ from, random }, index) => {
            seeds.setXYZ(index, ...from);
            randoms.setXYZW(index, ...random);
        });
        seeds.needsUpdate = true;
        randoms.needsUpdate = true;
        geometry.instanceCount = wisps.length;
        this.mesh.visible = wisps.length > 0;
    }
}
