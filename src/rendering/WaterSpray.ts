import { AdditiveBlending, Color, Mesh, type Scene, Vector4 } from 'three';
import {
    attribute,
    cameraPosition,
    cameraProjectionMatrix,
    cameraViewMatrix,
    cos,
    exp,
    float,
    int,
    length,
    max,
    normalize,
    positionGeometry,
    select,
    sin,
    smoothstep,
    sqrt,
    uniform,
    uniformArray,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { SeededRandom } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { particleLight } from './weather/particleLight';
import { createParticleGeometry } from './weather/particleMaterial';

/** How the water thrown up by something breaking into a pool flies and falls back. */
export const sprayConfig = {
    /** Droplets in all the bursts together, at full quality. */
    droplets: 1024,
    /** Bursts in flight at once; a new one takes the oldest's droplets. */
    bursts: 4,
    /** Seconds a burst lasts at the most. */
    lifeSeconds: 2.2,
    /** A droplet's radius in metres, the smallest and the largest. */
    radius: [0.003, 0.014],
    color: '#dde7ee',
    /** How much of the light falling on a droplet it sends to the eye. */
    opacity: 2.4,
    /** Seconds the eye's shutter stays open, about: a fast droplet shows as a short streak. */
    exposureSeconds: 0.02,
} as const;

const gravity = 9.81;

/** How each kind of droplet leaves the water: thrown out in the crown, up in the jet after it, or as fine mist. */
type DropletFlight = { elevation: Node<'float'>; speed: Node<'float'>; from: Node<'float'>; delay: Node<'float'> };

/**
 * Water thrown up where something breaks into a pool: a crown of drops flung out and up from the rim of the hole
 * it punches, a jet that rises from the middle as the hole closes, and fine mist. Every droplet flies on its own
 * path, slowed by the air and pulled down, and is gone when it falls back below the water. One draw of tiny
 * quads, lit by the lamps as rain is; the droplets' paths are worked out in the shader, so a burst costs the page
 * only the four numbers it starts from.
 */
export class WaterSpray {
    private readonly bursts = uniformArray<'vec4'>(
        Array.from({ length: sprayConfig.bursts * 2 }, () => new Vector4(0, 0, 0, -100)),
        'vec4',
    );
    /** Radians of view one pixel spans: no droplet is drawn smaller than that, or it would shimmer. */
    private readonly pixelAngle = uniform(0.001);
    private next = 0;

    /** `share` of the droplets are drawn, as the quality allows; on `layer`. */
    constructor(scene: Scene, shared: SharedUniforms, layer: number, share: number) {
        const count = Math.max(sprayConfig.bursts, Math.round(sprayConfig.droplets * share));
        const geometry = createParticleGeometry(count);
        const random = new SeededRandom(0x5b4a7);
        const seeds = geometry.getAttribute('a_seed');
        const randoms = geometry.getAttribute('a_random');
        for (let droplet = 0; droplet < count; droplet++) {
            seeds.setXYZ(droplet, random.next(), random.next(), droplet % sprayConfig.bursts);
            randoms.setXYZW(droplet, random.next(), random.next(), random.next(), random.next());
        }
        const material = new MeshBasicNodeMaterial({
            name: 'water spray',
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: false,
        });
        this.applyTo(material, shared);
        const mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.layers.set(layer);
        // After the water, which the droplets fly over and fall back into.
        mesh.renderOrder = 10;
        mesh.name = 'water spray';
        scene.add(mesh);
    }

    /**
     * Something breaking into the water at `position`, whose surface stands at `level`, at `seconds`, with
     * `strength` from about 0.1 (a foot kicked through) to 1.5 (a fall from high up).
     */
    burst([x, z]: Vec2, level: number, seconds: number, strength: number): void {
        const slots = this.bursts.array.filter((value): value is Vector4 => value instanceof Vector4);
        slots[this.next * 2].set(x, level, z, seconds);
        slots[this.next * 2 + 1].set(strength, 0.18 + 0.2 * Math.min(strength, 1.5), 0, 0);
        this.next = (this.next + 1) % sprayConfig.bursts;
    }

    /** `pixelAngle` in radians. */
    update(pixelAngle: number): void {
        this.pixelAngle.value = pixelAngle;
    }

    /** How a droplet of `kind` (0 to 1) leaves the water, from its own draws in `random`, for a burst of `strength`. */
    private flightOf(kind: Node<'float'>, random: Node<'vec4'>, strength: Node<'float'>): DropletFlight {
        const push = sqrt(strength).toVar();
        const crown = kind.lessThan(0.5);
        const jet = kind.lessThan(0.72);
        const pick = (inCrown: Node<'float'>, inJet: Node<'float'>, inMist: Node<'float'>) =>
            select(crown, inCrown, select(jet, inJet, inMist));
        const toRadians = Math.PI / 180;
        return {
            elevation: pick(
                random.z.mul(25 * toRadians).add(55 * toRadians),
                random.z.mul(8 * toRadians).add(82 * toRadians),
                random.z.mul(65 * toRadians).add(20 * toRadians),
            ),
            speed: pick(random.y.mul(1.8).add(1.4), random.y.mul(2.2).add(1.8), random.y.mul(3.5).add(0.6)).mul(push),
            // Where on the hole's radius it leaves from.
            from: pick(random.w.mul(0.35).add(0.8), random.w.mul(0.15), random.w),
            delay: pick(random.w.mul(0.06), random.w.mul(0.15).add(0.3).mul(push), random.w.mul(0.05)),
        };
    }

    /**
     * Where a droplet is and how it moves, `flying` seconds after it leaves the water. Small drops are slowed hard by
     * the air, larger ones hardly: x(t) = v (1 - e^-kt) / k, and falling it nears the speed at which the air holds
     * it back as hard as it is pulled down, g / k.
     */
    private flightPath(shared: SharedUniforms, seed: Node<'vec3'>, random: Node<'vec4'>) {
        const { radius: radii } = sprayConfig;
        const slot = int(seed.z).mul(2).toVar();
        const start = this.bursts.element(slot).toVar();
        const shape = this.bursts.element(slot.add(1)).toVar();
        const strength = shape.x;
        const { elevation, speed, from, delay } = this.flightOf(seed.y, random, strength);
        const flying = shared.u_time.sub(start.w).sub(delay).toVar();
        const bearing = seed.x.mul(Math.PI * 2);
        const outward = vec2(cos(bearing), sin(bearing)).toVar();
        const size = random.w
            .mul(radii[1] - radii[0])
            .add(radii[0])
            .toVar();
        const drag = float(0.004).div(size).toVar();
        const t = max(flying, 0).toVar();
        const slowed = exp(drag.mul(t).negate()).toVar();
        const terminal = float(gravity).div(drag).toVar();
        const upward = speed.mul(sin(elevation)).add(terminal).toVar();
        const outwardSpeed = speed.mul(cos(elevation)).toVar();
        const out = outwardSpeed.mul(slowed.oneMinus()).div(drag).add(from.mul(shape.y));
        const rise = upward.mul(slowed.oneMinus()).div(drag).sub(t.mul(terminal));
        const centre = vec3(
            start.x.add(outward.x.mul(out)),
            start.y.add(rise),
            start.z.add(outward.y.mul(out)),
        ).toVar();
        return {
            centre,
            velocity: vec3(outward.mul(outwardSpeed.mul(slowed)), upward.mul(slowed).sub(terminal)).xzy,
            size,
            flying,
            shown: flying
                .greaterThan(0)
                .and(flying.lessThan(sprayConfig.lifeSeconds))
                .and(centre.y.greaterThan(start.y.sub(0.01)))
                .and(random.x.mul(1.5).lessThan(strength)),
        };
    }

    private applyTo(material: MeshBasicNodeMaterial, shared: SharedUniforms): void {
        const { lifeSeconds, opacity, exposureSeconds } = sprayConfig;
        const color = uniform(new Color(sprayConfig.color));
        // Its bearing and kind, and which burst it belongs to.
        const seed = attribute<'vec3'>('a_seed', 'vec3');
        // Its threshold of strength to show, its speed, its elevation, and its size and start.
        const random = attribute<'vec4'>('a_random', 'vec4');
        const { centre, velocity, size, flying, shown } = this.flightPath(shared, seed, random);
        // Mist is a cloud of drops too fine to see one by one: drawn wide and faint.
        const mist = seed.y.greaterThanEqual(0.72);
        const puff = select(mist, size.mul(3.5), size).toVar();

        const distance = length(cameraPosition.sub(centre)).toVar();
        const optical = shared.u_fogDensity.mul(distance);
        const fog = exp(optical.mul(optical).negate());
        const tint = particleLight(shared, centre).mul(color).mul(fog);
        // A droplet smaller than a pixel is drawn a pixel wide, the light it catches spread over that.
        const drawn = max(puff, distance.mul(this.pixelAngle).mul(0.7)).toVar();
        const view = cameraViewMatrix.mul(vec4(centre, 1)).toVar();
        const moving = cameraViewMatrix.mul(vec4(velocity, 0)).xy.mul(exposureSeconds).toVar();
        const streak = length(moving).toVar();
        const along = select(streak.greaterThan(1e-4), normalize(moving), vec2(1, 0)).toVar();
        const sideways = vec2(along.y.negate(), along.x);
        const stretched = drawn.mul(2).add(streak);
        const corner = positionGeometry.xy;
        const offset = along.mul(corner.x.mul(stretched)).add(sideways.mul(corner.y.mul(drawn.mul(2))));
        const clip = cameraProjectionMatrix.mul(vec4(view.xy.add(offset), view.zw));
        material.vertexNode = select(shown, clip, vec4(0, 0, 2, 1));

        const fade = smoothstep(lifeSeconds * 0.6, lifeSeconds, flying)
            .oneMinus()
            .mul(smoothstep(0.3, 1.2, distance))
            .mul(select(mist, float(0.3), float(1)));
        const alpha = puff.mul(puff).div(drawn.mul(drawn)).mul(drawn.mul(2).div(stretched)).mul(fade).mul(opacity);
        // Round, or drawn out into a streak, across the quad: `corner` runs from -0.5 to 0.5 each way.
        const round = smoothstep(0.4, 1, length(varying(corner).mul(2))).oneMinus();
        material.colorNode = vec4(varying(tint), varying(alpha).mul(round));
    }
}
