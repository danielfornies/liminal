import { BufferAttribute, BufferGeometry, CustomBlending, OneFactor, type Scene, Vector2, ZeroFactor } from 'three';
import {
    attribute,
    cameraPosition,
    cross,
    exp,
    Fn,
    float,
    floor,
    fract,
    instanceIndex,
    length,
    max,
    mix,
    normalize,
    pow,
    sin,
    smoothstep,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { InstancedMesh, MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { worldConfig } from '../design/worldConfig';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { clamp, dampFactor } from '../shared/math';
import type { Vec2 } from '../types/geometry';
import type { ChunkCoordinates } from '../types/world';
import { farPlane } from './farPlane';
import { skyAir } from './skyAir';

/** How the fire comes down out of the blood-red aurora. Metres are those of the sky, far past anything drawn. */
export const fireballConfig = {
    count: 150,
    /** How long one takes from the aurora to the horizon, at the least and the most. */
    seconds: [75, 130],
    /** Where one starts and ends along the way to the exit, from behind the eye to beyond the clouds. */
    ahead: [4200, 13000],
    /** How far to either side of that way they pass. */
    aside: 7000,
    /** How high the aurora lets them go, and how far under the eye they end. */
    heights: [2300, 4200],
    sinks: 500,
    /** How wide the fire round one is, and how much of its flight its tail is long. */
    size: [34, 105],
    tail: 0.13,
    /** Pieces each tail is drawn in, so that it bends along the way it came. */
    bends: 7,
    /** How quickly they come round when the exit turns out to be elsewhere, a second. */
    veer: 0.04,
    /**
     * How long someone walks under the aurora before the first is let go, how long after that until all of them fall,
     * and how many times sooner than they gathered they are gone once it is left behind, in seconds.
     */
    gathers: { after: 50, over: 170, leaves: 4 },
    /** Metres from the eye they are drawn at: inside the far plane, behind everything solid. */
    drawnAt: farPlane * 0.93,
} as const;

/**
 * A strip back along a fireball's way: `x` from -1 to 1 across it, `y` how much of the tail lies between it and the head,
 * and `z` how far past that end it reaches, in widths of the fire: -1 ahead of the head, 1 behind the end of the tail.
 */
const strip = (): BufferGeometry => {
    const { bends } = fireballConfig;
    const rows: Vec2[] = [[0, -1], ...Array.from({ length: bends + 1 }, (_, row): Vec2 => [row / bends, 0]), [1, 1]];
    const geometry = new BufferGeometry();
    const corners = rows.flatMap(([y, z]) => [-1, y, z, 1, y, z]);
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
    geometry.setIndex(rows.slice(1).flatMap((_, row) => [0, 1, 3, 0, 3, 2].map((corner) => row * 2 + corner)));
    return geometry;
};

/**
 * Balls of fire the blood-red aurora lets go of, a sky full of them: slow, trailing flame, all going one way, down past the
 * horizon to where the exit lies. They hang behind everything, so the clouds close over them as they fall. Where no such
 * aurora burns (`Atmosphere.aurora`) there are none, and they cost nothing.
 */
export class Fireballs {
    private readonly mesh: InstancedMesh;
    /** The way to the exit over the floor plane, a unit vector. */
    private readonly way = uniform(new Vector2(0, -1));
    private aimed = false;
    /** How long someone has walked under the aurora. */
    private under = 0;
    /** The share of them falling, from 0 to 1. */
    private readonly falling = uniform(0);

    constructor(
        scene: Scene,
        private readonly shared: SharedUniforms,
        layer: number,
    ) {
        const material = new MeshBasicNodeMaterial({ name: 'fireballs', fog: false, side: 2, depthWrite: false });
        material.transparent = true;
        // Light added to the sky's, leaving the opacity the sky wrote for the clouds to read (`skyOpacity`).
        material.blending = CustomBlending;
        material.blendSrc = OneFactor;
        material.blendDst = OneFactor;
        material.blendSrcAlpha = ZeroFactor;
        material.blendDstAlpha = OneFactor;
        const { position, light } = this.burning();
        material.positionNode = position;
        material.outputNode = vec4(light, 1);
        this.mesh = new InstancedMesh(strip(), material, fireballConfig.count);
        this.mesh.name = 'fireballs';
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 1001;
        this.mesh.layers.set(layer);
        scene.add(this.mesh);
    }

    /**
     * Lets more of them go the longer someone walks under such an aurora (`isUnder`), and aims them from the eye at world
     * point `[x, z]` to the exit's chunk, if there is one.
     */
    update(deltaSeconds: number, [x, z]: Vec2, isUnder: boolean, exit: ChunkCoordinates | undefined): void {
        const { after, over, leaves } = fireballConfig.gathers;
        this.under = clamp(this.under + deltaSeconds * (isUnder ? 1 : -leaves), 0, after + over);
        this.falling.value = Math.max(0, this.under - after) / over;
        // Such an aurora only ever burns over a sea of cloud.
        this.mesh.visible = this.falling.value > 0 && this.shared.u_cloudSeaNear.value > 0;
        if (!exit) return;

        const { chunkSize } = worldConfig;
        const [dx, dz] = [(exit.x + 0.5) * chunkSize - x, (exit.z + 0.5) * chunkSize - z];
        const distance = Math.hypot(dx, dz);
        if (distance < 1) return;

        const { value } = this.way;
        const share = this.aimed ? dampFactor(fireballConfig.veer, deltaSeconds) : 1;
        const turn = Math.atan2(dz, dx) - Math.atan2(value.y, value.x);
        const heading = Math.atan2(value.y, value.x) + Math.atan2(Math.sin(turn), Math.cos(turn)) * share;
        value.set(Math.cos(heading), Math.sin(heading));
        this.aimed = true;
    }

    /** Where a corner of a fireball's strip is, and the light of the strip there. */
    private burning(): { position: Node<'vec3'>; light: Node<'vec3'> } {
        const { shared, way } = this;
        const { count, seconds, ahead, aside, heights, sinks, size, tail, drawnAt } = fireballConfig;
        const time = shared.u_time;
        const index = float(instanceIndex);
        const own = (salt: number): Node<'float'> => fract(index.mul(0.61803).add(salt));
        const lap = time
            .div(mix(seconds[0], seconds[1], own(0.37)))
            .add(index.div(count))
            .add(own(0.71));
        // Each time round it is another one, with a path of its own.
        const drawn = (salt: number): Node<'float'> =>
            fract(sin(index.mul(12.9898).add(floor(lap).mul(78.233)).add(salt)).mul(43758.5453));
        const flown = fract(lap);
        const across = drawn(1.3).sub(0.5).mul(2);
        const top = mix(heights[0], heights[1], drawn(4.1));
        const pathAt = (share: Node<'float'>): Node<'vec3'> => {
            const along = mix(ahead[0], ahead[1], share);
            const off = across.mul(aside).mul(mix(0.8, 1, share));
            const high = mix(top, -sinks, pow(share, 1.7));
            return vec3(way.x.mul(along).sub(way.y.mul(off)), high, way.y.mul(along).add(way.x.mul(off)));
        };
        // They set out one after another, so the sky fills slowly.
        const order = index.add(0.5).div(count);
        const strength = skyAir(shared, cameraPosition.xz, 4).r.mul(
            smoothstep(order.mul(0.95), order.mul(0.95).add(0.05), this.falling),
        );
        const corner = attribute<'vec3'>('position', 'vec3');
        /** Of the whole fireball: how long its tail is in widths of its fire, how wide that is as drawn, and how far it has kindled. */
        const measures = Fn(() => {
            const head = pathAt(flown).toVar();
            const behind = pathAt(max(flown.sub(tail), 0)).toVar();
            const [near, far] = [normalize(head).mul(drawnAt).toVar(), normalize(behind).mul(drawnAt).toVar()];
            const half = mix(size[0], size[1], pow(drawn(7.7), 2))
                .div(length(head))
                .mul(drawnAt)
                .toVar();
            return vec3(near.sub(far).length().div(half), half, smoothstep(0, 0.03, flown));
        })();
        const position = Fn(() => {
            const at = (share: Node<'float'>): Node<'vec3'> =>
                normalize(pathAt(max(flown.sub(share.mul(tail)), 0))).mul(drawnAt);
            const middle = at(corner.y).toVar();
            // The way back up the tail here, looking a little to either side along it.
            const back = normalize(
                at(corner.y.add(0.03))
                    .sub(at(corner.y.sub(0.03)))
                    .add(vec3(0, 1e-4, 0)),
            ).toVar();
            const side = normalize(cross(normalize(middle), back));
            const place = middle.add(back.mul(corner.z).add(side.mul(corner.x)).mul(measures.y));
            // With no aurora over the eye every corner falls together, and nothing is drawn.
            return cameraPosition.add(place.mul(strength.greaterThan(0.01).select(1, 0)));
        })();
        const spot = varying(vec2(corner.x, corner.y.mul(measures.x).add(corner.z)));
        const long = varying(measures.x);
        const bright = varying(strength.mul(measures.z));
        const seed = varying(own(0.19).mul(40));
        const light = Fn(() => {
            const { x, y } = spot;
            const out = length(vec2(x, y)).toVar();
            const core = smoothstep(0.2, 0.08, out).mul(vec3(9, 4.6, 1.5));
            const halo = exp(out.mul(out).mul(-7)).mul(vec3(2.1, 0.34, 0.05));
            const gone = y.div(max(long, 0.01)).clamp(0, 1).toVar();
            const width = mix(0.19, 0.05, gone);
            // The flame tears as it streams back.
            const torn = sin(y.mul(1.3).sub(time.mul(1.1)).add(seed))
                .add(sin(y.mul(2.9).sub(time.mul(2.3)).add(x.mul(3)).add(seed.mul(1.7))))
                .add(sin(y.mul(6.7).sub(time.mul(3.7)).sub(x.mul(6)).add(seed.mul(2.9))))
                .mul(0.1)
                .add(0.75);
            const flame = exp(x.div(width).pow(2).negate())
                .mul(gone.oneMinus().pow(1.25))
                .mul(smoothstep(-0.1, 0.25, y))
                .mul(torn);
            const colour = mix(vec3(4.2, 1.5, 0.28), vec3(0.9, 0.05, 0.05), gone.pow(0.6));
            return core.add(halo).add(colour.mul(flame)).mul(bright);
        })();
        return { position, light };
    }
}
