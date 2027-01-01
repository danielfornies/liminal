import { InstancedBufferAttribute, type InstancedBufferGeometry, Mesh, type Scene } from 'three';
import type { MeshBasicNodeMaterial } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { SeededRandom } from '../../shared/random';
import type { HotStones } from '../../types/chunk';
import type { Vec3 } from '../../types/geometry';
import { createParticleGeometry } from './particleMaterial';
import { createPoolMistMaterial, type WispKind } from './poolMistMaterial';

/**
 * What steam may rise off near the player: its outline and its height `top` in the world, how hard it steams, from 0 to 1,
 * and whether it is the water of a warm pool or hot stones.
 */
export type SteamSource = { kind: 'pool' | 'stones' } & HotStones;

export const poolMistConfig = {
    /** Wisps at once over the pools near the player, at most. */
    capacity: 256,
    /** Most wisps over any one pool or heap of stones. */
    perSource: 80,
    /** Wisps over each square metre of water where a place steams fully, and the share that curl up; the rest lie low. */
    pool: { perSquareMetre: 1.1, plumes: 0.3 },
    /** Off stones all of it goes up, and a stove's few make as much as a pool. */
    stones: { perSquareMetre: 26, plumes: 1 },
    /** How far in from the edge of a pool each kind rises: the wide, low bank keeps further in. Off stones it may rise anywhere. */
    inset: { plume: 0.35, blanket: 0.7 } satisfies Record<WispKind, number>,
} as const;

/** A wisp: where it rises from, `[x, top, z]`, its kind, and its strength, lifetime, phase and noise seed. */
export type Wisp = { from: Vec3; kind: WispKind; random: [number, number, number, number] };

/**
 * The wisps over `sources`, nearest first, as many as their area and steam ask, up to the capacity. Each
 * one's are drawn from its own seed, so the same pool always steams the same way.
 */
export const wispsOver = (sources: readonly SteamSource[]): Wisp[] => {
    const { capacity, perSource, inset } = poolMistConfig;
    const wisps: Wisp[] = [];
    for (const { kind: source, rect, top, steam } of sources) {
        const { perSquareMetre, plumes } = poolMistConfig[source];
        const edge = (kind: WispKind) => (source === 'pool' ? inset[kind] : 0);
        const width = rect.x1 - rect.x0;
        const depth = rect.z1 - rect.z0;
        if (width <= edge('plume') * 2 || depth <= edge('plume') * 2 || steam <= 0) continue;

        const random = new SeededRandom(Math.round(rect.x0 * 31 + rect.z0 * 977 + top * 13));
        const count = Math.min(perSource, capacity - wisps.length, Math.ceil(width * depth * perSquareMetre * steam));
        for (let index = 0; index < count; index++) {
            const kind = random.next() < plumes ? 'plume' : 'blanket';
            // A pool too narrow for the bank's inset has it down its middle.
            const insetX = Math.min(edge(kind), width / 2);
            const insetZ = Math.min(edge(kind), depth / 2);
            const x = rect.x0 + insetX + random.next() * (width - insetX * 2);
            const z = rect.z0 + insetZ + random.next() * (depth - insetZ * 2);
            wisps.push({
                from: [x, top, z],
                kind,
                random: [0.55 + 0.45 * steam, random.next(), random.next(), random.next()],
            });
        }
    }
    return wisps;
};

/**
 * Steam rising off warm pools near the player, as their places ask (`Weather.mist`), and off hot stones: a low bank lying
 * along the water and wisps curling up, lit by the hall around them. See `createPoolMistMaterial`. One draw for all of it.
 */
export class PoolMist {
    readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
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

    /** Lays wisps over `sources`, nearest first, the same ones each time the same sources are near. */
    show(sources: readonly SteamSource[]): void {
        const key = sources
            .map(({ rect, top, steam }) => `${rect.x0},${rect.z0},${rect.x1},${rect.z1},${top},${steam}`)
            .join(';');
        if (key === this.placed) return;

        this.placed = key;
        const geometry = this.mesh.geometry;
        const seeds = geometry.getAttribute('a_seed');
        const randoms = geometry.getAttribute('a_random');
        const kinds = geometry.getAttribute('a_kind');
        const wisps = wispsOver(sources);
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
