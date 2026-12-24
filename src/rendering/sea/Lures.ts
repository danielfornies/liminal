import { AdditiveBlending, SphereGeometry, Vector3 } from 'three';
import {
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
    normalize,
    normalWorld,
    positionLocal,
    positionWorld,
    pow,
    sin,
    vec3,
    vec4,
} from 'three/tsl';
import { InstancedMesh, MeshBasicNodeMaterial } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { dampFactor } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';

/**
 * The lights down in the abyss: `count` of them, each coming up out of the dark, drifting a little and going out again.
 * They show to an eye within `from` metres of the lip, and lie `past` metres out from it, spread `across` either side
 * and `down` metres below the eye. As the player walks along the lip they come after, `follows` of the way a second.
 */
export const luresConfig = {
    count: 9,
    from: 26,
    past: [8, 46],
    across: 38,
    down: [9, 52],
    follows: 0.09,
    /** Their size in metres, and over how many metres of water half of their light is lost. */
    radius: 0.3,
    fades: 17,
} as const;

const createLureMaterial = (shared: SharedUniforms): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial({
        name: 'lure',
        fog: false,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
    });
    const own = float(instanceIndex).add(1);
    const [a, b, c] = [0.61803, 0.75488, 0.56984].map((step) => fract(own.mul(step)));
    const { past, across, down, radius, fades } = luresConfig;
    material.positionNode = Fn(() => {
        const time = shared.u_time.mul(0.05).add(c.mul(20)).toVar();
        const place = vec3(
            a.mul(2).sub(1).mul(across).add(sin(time).mul(2.5)),
            mix(-down[0], -down[1], b).add(cos(time.mul(1.3)).mul(2)),
            mix(past[0], past[1], c).add(sin(time.mul(0.7)).mul(3)),
        );
        return place.add(positionLocal.mul(radius).mul(b.mul(1.4).add(0.6)));
    })();
    material.outputNode = Fn(() => {
        const ray = positionWorld.sub(cameraPosition).toVar();
        const away = length(ray).toVar();
        const heart = pow(max(dot(normalize(normalWorld), ray.div(away).negate()), 0), 2.5);
        const alight = pow(max(sin(shared.u_time.mul(c.mul(0.06).add(0.09)).add(a.mul(40))), 0), 2);
        const color = mix(vec3(0.12, 0.55, 1), vec3(0.2, 1, 0.62), b);
        const left = exp(away.mul(-Math.LN2 / fades));
        return vec4(color.mul(heart).mul(alight).mul(left).mul(3.2), 1);
    })();
    return material;
};

/** What shines far down in the abyss, for whoever stands at the lip and stares. */
export class Lures {
    readonly mesh: InstancedMesh;
    private readonly wanted = new Vector3();

    constructor(shared: SharedUniforms, layer: number) {
        this.mesh = new InstancedMesh(new SphereGeometry(1, 12, 8), createLureMaterial(shared), luresConfig.count);
        this.mesh.name = 'lures';
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        this.mesh.layers.set(layer);
    }

    hide(): void {
        this.mesh.visible = false;
    }

    /** Keeps them off the lip, `lip` metres out from the waterline, by an eye `out` metres from it that looks `outward`. */
    update(deltaSeconds: number, eye: Vector3, { out, outward }: { out: number; outward: Vec2 }, lip: number): void {
        const isNear = out > lip - luresConfig.from;
        const [x, z] = outward;
        const ahead = lip - out;
        this.wanted.set(eye.x + x * ahead, eye.y, eye.z + z * ahead);
        // Where they were when last seen is long forgotten.
        if (isNear && !this.mesh.visible) this.mesh.position.copy(this.wanted);
        this.mesh.visible = isNear;
        if (!isNear) return;

        this.mesh.position.lerp(this.wanted, dampFactor(luresConfig.follows, deltaSeconds));
        this.mesh.rotation.y = Math.atan2(x, z);
    }
}
