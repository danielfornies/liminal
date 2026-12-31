import { AdditiveBlending, BufferAttribute, BufferGeometry, type Vector3 } from 'three';
import {
    abs,
    attribute,
    cameraPosition,
    cos,
    dot,
    exp,
    Fn,
    float,
    fract,
    instanceIndex,
    length,
    max,
    mix,
    normalGeometry,
    normalize,
    positionGeometry,
    pow,
    sin,
    smoothstep,
    step,
    uniform,
    varying,
    vec3,
    vec4,
} from 'three/tsl';
import { InstancedMesh, MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { bloomAt } from '../../design/seaWaters';
import { daylightLeft, surgeUnder } from '../../materials/nodes/sea';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { dampFactor, smoothstep as eased } from '../../shared/math';

/**
 * Jellyfish, in blooms: whole stretches of the sea are full of them, and the next has none. `count` drift in a box `reach`
 * metres either way about the eye and `tall` metres high, that comes round again on itself, `clear` of the surface by so many
 * metres. Each beats about `beats` times a second, and rises or sinks as it does.
 *
 * They are drawn as light alone: the day that comes through them, less of it the deeper they are, and past the end of it a
 * little of their own.
 */
const jellyLook = {
    count: 38,
    reach: 17,
    tall: 15,
    clear: [0.6, 1.4],
    size: [0.42, 1.5],
    beats: 0.32,
    rises: 0.05,
    light: 8,
    own: { color: [0.16, 0.34, 0.62], under: [14, 34] },
} as const;

/** The rings and sides of a bell, and the arms and threads that trail from it, each in so many joints. */
const shape = { rings: 6, sides: 14, arms: 4, threads: 9, joints: 6 } as const;

/**
 * A jellyfish with a bell 1 across, its crown up. `trail` is how far down a point of an arm hangs, and 0 on the bell; and
 * how far out from its middle a point of the bell lies.
 */
export const jellyGeometry = (): BufferGeometry => {
    const { rings, sides, arms, threads, joints } = shape;
    const [positions, normals, trails, indices]: [number[], number[], number[], number[]] = [[], [], [], []];
    const point = (at: readonly number[], normal: readonly number[], trail: readonly number[]): number => {
        positions.push(...at);
        normals.push(...normal);
        trails.push(...trail);
        return positions.length / 3 - 1;
    };
    for (let ring = 0; ring <= rings; ring++) {
        const lean = (ring / rings) * Math.PI * 0.56;
        for (let side = 0; side < sides; side++) {
            const turn = (side / sides) * Math.PI * 2;
            // Its rim is drawn in between eight lobes.
            const wide = Math.sin(lean) * 0.5 * (1 - 0.05 * (ring / rings) ** 4 * (1 + Math.cos(turn * 7)));
            const normal = [Math.cos(turn) * Math.sin(lean), Math.cos(lean), Math.sin(turn) * Math.sin(lean)];
            point([Math.cos(turn) * wide, Math.cos(lean) * 0.4, Math.sin(turn) * wide], normal, [0, ring / rings]);
        }
    }
    for (let ring = 0; ring < rings; ring++)
        for (let side = 0; side < sides; side++) {
            const [a, b] = [ring * sides + side, ring * sides + ((side + 1) % sides)];
            indices.push(a, b, a + sides, b, b + sides, a + sides);
        }
    for (let strand = 0; strand < arms + threads; strand++) {
        const isArm = strand < arms;
        const turn = isArm ? (strand / arms) * Math.PI * 2 : ((strand - arms) / threads) * Math.PI * 2 + 0.3;
        const [from, long, wide] = isArm ? [0.1, 1.5, 0.075] : [0.42, 2.6 + ((strand * 37) % 10) * 0.12, 0.008];
        const [x, z] = [Math.cos(turn), Math.sin(turn)];
        for (let joint = 0; joint <= joints; joint++) {
            const t = joint / joints;
            const half = wide * (isArm ? (1 - t) * (1 + 0.5 * Math.sin(joint * 2.4)) : 1 - t * 0.7);
            for (const side of [-1, 1])
                point([x * from - z * half * side, -t * long, z * from + x * half * side], [x, 0, z], [t * long, 0.6]);
            if (joint === joints) continue;

            const at = positions.length / 3 - 2;
            indices.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
        }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
    geometry.setAttribute('trail', new BufferAttribute(new Float32Array(trails), 2));
    geometry.setIndex(indices);
    return geometry;
};

const createJellyMaterial = (shared: SharedUniforms, bloom: Node<'float'>): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({
        name: 'jelly',
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        fog: false,
        side: 2,
    });
    const { count, reach, tall, clear, size, beats, rises, light, own } = jellyLook;
    const each = float(instanceIndex).add(1);
    const [a, b, c, d] = [0.819173, 0.671044, 0.5497, 0.45036].map((by) => fract(each.mul(by)));
    const trail = attribute<'vec2'>('trail', 'vec2');
    const seen = varying(vec3(0), 'v_jellySeen');
    const facing = varying(vec3(0), 'v_jellyFacing');
    const fade = varying(float(0), 'v_jellyFade');
    const deep = varying(float(0), 'v_jellyDeep');
    material.positionNode = Fn(() => {
        const time = shared.u_time;
        const box = reach * 2;
        const rate = b
            .mul(0.5)
            .add(0.75)
            .mul(beats * Math.PI * 2);
        const phase = time.mul(rate).add(c.mul(40)).toVar();
        // The bell shuts quickly and opens slowly, and each beat carries it up a little.
        const beat = pow(sin(phase).mul(0.5).add(0.5), 2).toVar();
        const wander = vec3(sin(time.mul(0.05).add(a.mul(30))), 0, cos(time.mul(0.043).add(d.mul(30)))).mul(2.2);
        const drifts = time.mul(rises).mul(b.mul(2).sub(0.7));
        const rest = vec3(a, d, c)
            .mul(vec3(box, tall, box))
            .add(wander)
            .add(vec3(0, drifts, 0))
            .toVar();
        const wraps = vec3(box, tall, box);
        const about = fract(rest.sub(cameraPosition).div(wraps)).sub(0.5).mul(wraps).toVar();
        const heart = cameraPosition
            .add(about)
            .sub(vec3(0, beat.mul(0.1), 0))
            .toVar();
        const depth = shared.u_sea.x.sub(heart.y).toVar();
        const pull = surgeUnder(shared, heart).mul(0.5);
        const scale = mix(size[0], size[1], pow(b, 2.2)).toVar();
        const isBell = step(trail.x, 0.0001);
        const drawnIn = mix(1, 0.62, beat.mul(pow(trail.y, 1.5)));
        const swims = positionGeometry.mul(vec3(drawnIn, mix(1, 1.18, beat.mul(isBell)), drawnIn)).toVar();
        // Its arms follow, each part a moment after the one over it.
        const lags = phase.sub(trail.x.mul(2.1));
        swims.addAssign(
            vec3(sin(lags.mul(0.5)), 0, cos(lags.mul(0.41).add(a.mul(9)))).mul(trail.x.mul(trail.x).mul(0.06)),
        );
        // Leaning the way it goes.
        const [leanX, leanZ] = [a.sub(0.5).mul(0.7), c.sub(0.5).mul(0.7)];
        const leant = vec3(swims.x.add(swims.y.mul(leanX)), swims.y, swims.z.add(swims.y.mul(leanZ)));
        const distance = length(heart.sub(cameraPosition)).toVar();
        const isOut = step(each.div(count), bloom);
        fade.assign(
            smoothstep(reach * 0.55, reach * 0.95, distance)
                .oneMinus()
                .mul(smoothstep(0.5, 1.6, distance))
                // Gone before it comes round again over or under the eye, and never quite at the surface.
                .mul(smoothstep(tall * 0.34, tall * 0.48, abs(about.y)).oneMinus())
                .mul(smoothstep(...clear, depth))
                .mul(isOut)
                .mul(exp(distance.mul(shared.u_seaSky.y).mul(-0.13))),
        );
        deep.assign(max(depth, 0));
        facing.assign(normalGeometry);
        const at = heart
            .add(vec3(pull.x, 0, pull.y))
            .add(leant.mul(scale))
            .toVar();
        seen.assign(at.sub(cameraPosition));
        // One that is not there covers nothing.
        return mix(cameraPosition, at, step(0.002, fade));
    })();
    material.colorNode = Fn(() => {
        // Seen edge on there is more of it to look through.
        const edge = abs(dot(normalize(facing), normalize(seen))).oneMinus();
        const isBell = step(trail.x, 0.0001);
        const body = mix(float(0.3), pow(edge, 2).mul(0.85).add(0.1), isBell).toVar();
        // Four rings show through the crown, and its rim is ribbed.
        const crown = smoothstep(0, 0.035, abs(length(abs(positionGeometry.xz).sub(0.1)).sub(0.07)))
            .oneMinus()
            .mul(isBell);
        body.addAssign(crown.mul(0.35));
        const day = shared.u_seaLight.mul(daylightLeft(shared, deep)).mul(light);
        const shines = vec3(...own.color)
            .mul(smoothstep(...own.under, deep))
            .mul(1.1)
            .mul(
                sin(shared.u_time.mul(0.6).add(a.mul(30)))
                    .mul(0.35)
                    .add(0.65),
            );
        return vec4(day.add(shines).mul(body).mul(max(fade, 0)), 1);
    })();
    return material;
};

export class Jellies {
    readonly mesh: InstancedMesh;
    /** How many of them are about, from 0 to 1. */
    private readonly bloom = uniform(0);
    /** Whether an eye under the sea has them before it. */
    private isWatched = false;

    constructor(shared: SharedUniforms, layer: number) {
        this.mesh = new InstancedMesh(jellyGeometry(), createJellyMaterial(shared, this.bloom), jellyLook.count);
        this.mesh.name = 'jellies';
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        this.mesh.renderOrder = 4;
        this.mesh.layers.set(layer);
    }

    hide(): void {
        this.isWatched = false;
        this.mesh.visible = false;
    }

    /** Has as many of them about as the water where the eye is holds: `share` is what its shore says of it. */
    update(deltaSeconds: number, { x, z }: Vector3, share: number): void {
        const wanted = eased(0, 1, bloomAt([x, z]) * share);
        // Whoever has only now gone under finds them there already.
        const comes = this.isWatched ? dampFactor(0.25, deltaSeconds) : 1;
        this.isWatched = true;
        this.bloom.value += (wanted - this.bloom.value) * comes;
        this.mesh.visible = this.bloom.value > 0.03;
    }
}
