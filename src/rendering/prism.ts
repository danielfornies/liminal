import {
    acos,
    clamp,
    cos,
    cross,
    dot,
    Fn,
    float,
    If,
    luminance,
    max,
    mix,
    normalize,
    smoothstep,
    vec2,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { throughWeather } from './eveningSky';
import { skyNoise } from './skyNoise';

/**
 * How a prism nobody can see, as big as the sky and high up in it, spreads the light of the sun. `span` is how far round
 * from the sun, in radians, the colours take to run through once: far enough that no edge between two of them shows.
 * `leans` is how much further on they are to one side of the sun than to the other, so that they lie across the sky
 * rather than ringing the sun. `bends` is how far they swell out of line, and `drifts` how fast that wanders. `tints` is how far
 * they pull the sky from its own colour, and `least` the share of that left where the light is thinnest.
 */
const prismLook = { span: 1.75, leans: 0.3, bends: 0.5, drifts: 0.0035, tints: 0.55, least: 0.35 } as const;

/** The colours of the spectrum as they run round once with `phase`, each as far over grey as another is under it. */
const spectrum = (phase: Node<'float'>): Node<'vec3'> =>
    cos(
        vec3(phase)
            .sub(vec3(0, 1 / 3, 2 / 3))
            .mul(Math.PI * 2),
    );

/**
 * TSL: `sky` along `direction` with the light of the sun faintly parted into its colours all over it, as bright as it was.
 * `sun` is how strongly the sun shines there, nothing where what shines is the moon. A lid of cloud, `cover`, or a mist lets
 * little of it through, and it gives out towards the horizon, where the land pales into a haze that has none of it.
 */
export const partedLight = (
    shared: SharedUniforms,
    { direction, sun, cover }: { direction: Node<'vec3'>; sun: Node<'float'>; cover: Node<'float'> },
    sky: Node<'vec3'>,
): Node<'vec3'> =>
    Fn(() => {
        const seen = vec3(sky).toVar();
        const { span, leans, bends, drifts, tints, least } = prismLook;
        const amount = sun
            .mul(clamp(cover, 0, 1).mul(-0.45).add(1))
            .mul(throughWeather(shared))
            .mul(smoothstep(0.02, 0.35, direction.y))
            .toVar();
        If(amount.greaterThan(0.004), () => {
            const towards = normalize(shared.u_sunDirection).toVar();
            const right = normalize(vec3(towards.z.negate(), 0, towards.x)).toVar();
            const across = vec2(dot(direction, right), dot(direction, cross(right, towards))).toVar();
            const time = shared.u_time.mul(drifts).toVar();
            const swell = skyNoise(across.mul(1.1).add(vec2(time, 23.7))).toVar();
            const thins = skyNoise(across.mul(1.6).add(vec2(61.2, time.mul(-1.3))));
            const off = acos(clamp(dot(direction, towards), -1, 1)).toVar();
            const phase = off.div(span).add(across.x.mul(leans)).add(swell.sub(0.5).mul(bends));
            const strength = amount
                .mul(tints)
                .mul(mix(float(least), 1, smoothstep(0.25, 0.75, thins)))
                // Round the sun itself its own glare drowns them.
                .mul(smoothstep(0.08, 0.6, off));
            seen.assign(max(seen.add(spectrum(phase).mul(luminance(seen)).mul(strength)), 0));
        });
        return seen;
    })();
