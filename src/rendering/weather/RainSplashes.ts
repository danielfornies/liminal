import { AdditiveBlending, Color, Mesh, type Scene, Vector2, Vector3 } from 'three';
import {
    abs,
    attribute,
    cameraPosition,
    cameraProjectionMatrix,
    cameraViewMatrix,
    dot,
    exp,
    Fn,
    float,
    floor,
    fract,
    length,
    max,
    mod,
    positionGeometry,
    pow,
    select,
    smoothstep,
    step,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { rainAt } from '../../materials/nodes/air';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { SeededRandom } from '../../shared/random';
import { coverAt, coverTexelMeters } from './CoverMap';
import { particleLight } from './particleLight';
import { createParticleGeometry } from './particleMaterial';

/** How the drops burst where they land. */
export const splashConfig = {
    /** Bursts at once in a downpour, at full quality. */
    count: 900,
    /** Metres across the square of ground round the eye they land in. */
    span: 18,
    /** Seconds a burst lasts, about. */
    lifeSeconds: 0.24,
    /** Metres across a crown, and a droplet's radius in it. */
    size: 0.11,
    dropletRadius: 0.006,
    color: '#cdd9e6',
    /** How much of the light falling on a droplet it sends to the eye. */
    opacity: 1.4,
    /** Distance from the eye, in metres, within which they fade away. */
    near: [0.6, 1.4],
} as const;

/** Droplets thrown up by each burst. */
const splashDroplets = 6;

const splashHash = Fn(
    ([point]: [Node<'vec2'>]) => {
        const q = fract(vec3(point.x, point.y, point.x).mul(vec3(0.1031, 0.103, 0.0973))).toVar();
        q.addAssign(dot(q, q.yzx.add(33.33)));
        return fract(q.xx.add(q.yz).mul(q.zy));
    },
    { point: 'vec2', return: 'vec2' },
);

/**
 * The crown of a raindrop's burst, `age` from 0 to 1 through it: a few droplets thrown out and up from where it
 * landed, arcing back down, over a sheet of spray that flashes at the first moment. `corner` runs from -1 to 1
 * across the quad, centred on the landing spot; `droplet` is a droplet's radius as a share of its half width,
 * and `upright` how much of world up shows on screen.
 */
const crown = (
    corner: Node<'vec2'>,
    age: Node<'float'>,
    seed: Node<'float'>,
    droplet: Node<'float'>,
    upright: Node<'float'>,
): Node<'float'> => {
    const radius = droplet.mul(age.mul(-0.4).add(1)).toVar();
    let glints: Node<'float'> = float(0);
    for (let index = 0; index < splashDroplets; index++) {
        const h = fract(seed.mul(7.13 + index * 3.71).add(index * 0.618)).toVar();
        // Thrown out to either side, the steepest straight up; each its own speed.
        const outward = h
            .mul(0.45)
            .add(0.55)
            .mul((index / (splashDroplets - 1)) * 2 - 1)
            .toVar();
        const rise = abs(outward)
            .mul(-0.6)
            .add(1)
            .mul(fract(h.mul(5.3)).mul(0.8).add(1.5));
        const at = vec2(outward.mul(0.9).mul(age), rise.mul(age).sub(age.mul(age).mul(2.4)).mul(upright)).toVar();
        const offset = corner.sub(at);
        const glint = exp(dot(offset, offset).negate().div(radius.mul(radius)));
        glints = glints.add(select(at.y.lessThan(0), float(0), glint));
    }
    // The sheet of spray, low and wide, gone almost as soon as it shows.
    const sheet = exp(
        pow(corner.x.div(age.mul(0.6).add(0.15)), 2)
            .add(pow(corner.y.sub(upright.mul(0.05)).div(droplet.mul(1.2)), 2))
            .negate(),
    );
    return glints.add(sheet.mul(0.5).mul(smoothstep(0, 0.25, age).oneMinus()));
};

/**
 * Raindrops bursting where they land: on the ground, on the tops of cars, benches and walls, and on the water,
 * wherever the map of what stands overhead (`CoverMap`) says the rain reaches. One draw of a few hundred tiny
 * quads, lit by the lamps as the falling rain is, and skipped while no rain falls near. The spots are fixed in
 * the world, in a square kept round the eye, so walking never drags them along.
 */
export class RainSplashes {
    private readonly mesh: Mesh;
    /** The eye, round which the square of landing spots is kept. */
    private readonly center = uniform(new Vector3());
    /** Radians of view one pixel spans: no droplet is drawn smaller than that, or it would shimmer. */
    private readonly pixelAngle = uniform(0.001);

    /** `share` of the bursts are drawn, as the quality allows; on `layer`. */
    constructor(scene: Scene, shared: SharedUniforms, layer: number, share: number) {
        const count = Math.max(1, Math.round(splashConfig.count * share));
        const geometry = createParticleGeometry(count);
        const random = new SeededRandom(0x5b1a5);
        const seeds = geometry.getAttribute('a_seed');
        const randoms = geometry.getAttribute('a_random');
        for (let burst = 0; burst < count; burst++) {
            seeds.setXYZ(burst, random.next(), random.next(), random.next());
            randoms.setXYZW(burst, random.next(), random.next(), random.next(), random.next());
        }
        const material = new MeshBasicNodeMaterial({
            name: 'rain splashes',
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            fog: false,
        });
        this.applyTo(material, shared);
        this.mesh = new Mesh(geometry, material);
        this.mesh.frustumCulled = false;
        this.mesh.layers.set(layer);
        // After the water and the glass, as the rain falling above them is.
        this.mesh.renderOrder = 10;
        this.mesh.visible = false;
        this.mesh.name = 'rain splashes';
        scene.add(this.mesh);
    }

    /** Keeps the bursts round `eye` while rain falls near (`falling`); `pixelAngle` in radians. */
    update(eye: Vector3, falling: boolean, pixelAngle: number): void {
        this.mesh.visible = falling;
        if (!this.mesh.visible) return;

        this.center.value.copy(eye);
        this.pixelAngle.value = pixelAngle;
    }

    /**
     * Where a burst lands this round, and how much of it shows: as many land as it rains there, and none beyond
     * the square or outside the map of what stands overhead. It lands on the highest thing there; near an edge the
     * map cannot say which side it fell, so none lands.
     */
    private landingOf(shared: SharedUniforms, seed: Node<'vec3'>, random: Node<'vec4'>) {
        const { u_time, u_weather, u_rainSoak } = shared;
        const { span, lifeSeconds, opacity } = splashConfig;
        const center = this.center;
        const cycles = u_time.div(random.y.mul(0.5).add(0.75).mul(lifeSeconds)).add(random.z).toVar();
        const round = floor(cycles).toVar();
        // Each round lands somewhere new.
        const spot = splashHash(seed.xy.mul(977).add(vec2(1.618, 2.414).mul(round))).mul(span);
        const low = center.xz.sub(span / 2).toVar();
        const xz = low.add(mod(spot.sub(low), span)).toVar();
        const falling = rainAt(shared, xz).div(3).mul(u_weather.z).mul(step(0.0001, u_rainSoak));
        const landing = smoothstep(random.x.mul(0.92), random.x.mul(0.92).add(0.08), falling)
            .mul(opacity)
            .mul(smoothstep(0.75, 1, length(xz.sub(center.xz)).div(span / 2)).oneMinus())
            .toVar();
        const texel = coverTexelMeters;
        const top = coverAt(shared, xz).toVar();
        const step4 = (offset: [number, number]) => abs(coverAt(shared, xz.add(vec2(...offset))).sub(top));
        const spread = max(max(step4([texel, 0]), step4([0, texel])), max(step4([-texel, 0]), step4([0, -texel])));
        return {
            at: vec3(xz.x, top, xz.y).toVar(),
            landing,
            lands: landing.greaterThanEqual(0.002).and(top.greaterThanEqual(-1e4)).and(spread.lessThanEqual(0.05)),
            age: fract(cycles),
            crownSeed: fract(random.w.add(round.mul(0.618034))),
        };
    }

    /** Each burst a quad round where its drop lands, a crown of droplets thrown up and falling back. */
    private applyTo(material: MeshBasicNodeMaterial, shared: SharedUniforms): void {
        const { size, dropletRadius, near } = splashConfig;
        const color = uniform(new Color(splashConfig.color));
        const nearFade = uniform(new Vector2(...near));
        // Where its landing spots start, as fractions of the square.
        const seed = attribute<'vec3'>('a_seed', 'vec3');
        // Its threshold of rain to show, its size, its phase, and a spare draw for the shape of its crown.
        const random = attribute<'vec4'>('a_random', 'vec4');
        const { at, landing, lands, age, crownSeed } = this.landingOf(shared, seed, random);

        const distance = length(cameraPosition.sub(at)).toVar();
        const optical = shared.u_fogDensity.mul(distance);
        const fog = exp(optical.mul(optical).negate());
        const tint = particleLight(shared, at.add(vec3(0, 0.05, 0)))
            .mul(color)
            .mul(fog);

        const crownSize = random.y.mul(0.6).add(0.7).mul(size).toVar();
        const radius = crownSize.mul(dropletRadius / size).toVar();
        const drawnRadius = max(radius, distance.mul(this.pixelAngle).mul(0.7)).toVar();
        // A droplet smaller than a pixel is drawn a pixel wide, the light it catches spread over that.
        const alpha = landing
            .mul(smoothstep(nearFade.x, nearFade.y, distance))
            .mul(radius.mul(radius).div(drawnRadius.mul(drawnRadius)));
        const quad = max(crownSize, drawnRadius.mul(8)).toVar();
        const droplet = drawnRadius.div(quad.mul(0.5));
        const view = cameraViewMatrix.mul(vec4(at, 1)).toVar();
        // Seen from above, the crown rises towards the eye, so less of its height shows.
        const upright = length(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xy);
        const clip = cameraProjectionMatrix.mul(vec4(view.xy.add(positionGeometry.xy.mul(quad)), view.zw));
        material.vertexNode = select(lands, clip, vec4(0, 0, 2, 1));

        const crowned = crown(
            varying(positionGeometry.xy.mul(2)),
            varying(age),
            varying(crownSeed),
            varying(droplet),
            varying(upright),
        );
        const fragmentAge = varying(age);
        const shown = varying(alpha).mul(crowned).mul(fragmentAge.oneMinus()).mul(fragmentAge.oneMinus());
        material.colorNode = vec4(varying(tint), shown);
    }
}
