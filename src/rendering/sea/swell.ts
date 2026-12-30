import { cos, dot, exp, float, fract, mix, sin, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { clamp, smoothstep as ease, lerp } from '../../shared/math';
import type { Vec2 } from '../../types/geometry';

/**
 * How the sea moves, worked out alike on the GPU, which draws it, and on the CPU, which asks whether it has closed
 * over the eye. Lengths are in metres.
 *
 * - `swell` is long waves that cross: the way each runs, its length and its height. They flatten in the shallows, to
 *   `ashore` of their height, and are whole where the water is `whole` deep.
 * - `breakers` rise out of the swell `from` metres out, highest at `peak`, and run up the beach every `seconds`,
 *   `length` apart, `wash` high at the water's edge and gone `beyond` it.
 */
export const seaMotion = {
    swell: [
        { heading: [0.86, 0.5], length: 34, height: 0.34 },
        { heading: [0.42, 0.91], length: 21, height: 0.21 },
        { heading: [0.99, -0.12], length: 12.5, height: 0.1 },
        { heading: [-0.35, 0.94], length: 7.4, height: 0.05 },
    ],
    ashore: 0.12,
    whole: 9,
    breakers: { from: 40, peak: 17, height: 0.62, wash: 0.16, beyond: 5, length: 14, seconds: 7.5 },
} as const;

const waves = seaMotion.swell.map(({ heading, length, height }) => {
    const number = (2 * Math.PI) / length;
    const size = Math.hypot(...heading);
    return {
        along: [(heading[0] / size) * number, (heading[1] / size) * number] as const,
        // Waves of deep water run at the root of g times their number.
        speed: Math.sqrt(9.81 * number),
        height,
    };
});

/**
 * What the chart says of a point of the sea: how deep it is, how far `out` from the waterline, how far out from where that lies
 * `atRest`, which the tide never moves, and which way out is. The breakers are counted from the line at rest: counted from one
 * that draws out, they would all be thrown back as it goes.
 */
export type SeaPoint = { depth: Node<'float'>; out: Node<'float'>; atRest: Node<'float'>; outward: Node<'vec2'> };

const { breakers } = seaMotion;

/** How the lines of breakers bend and straggle along the shore: a phase, in waves. */
const straggle = (x: number, z: number) =>
    0.32 * Math.sin(x * 0.047 + z * 0.031) + 0.2 * Math.sin(z * 0.083 - x * 0.061);

/**
 * How high the sea stands over its level at rest at a world point `out` metres from the waterline and `atRest` from where that
 * lies at rest, over `depth` of water. `strength` scales the swell with the wind.
 */
export const seaHeight = (
    [x, z]: Vec2,
    { depth, out, atRest }: Record<'depth' | 'out' | 'atRest', number>,
    seconds: number,
    strength: number,
): number => {
    const shoal = lerp(seaMotion.ashore, 1, ease(0, seaMotion.whole, depth));
    const swell = waves.reduce(
        (sum, { along, speed, height }) => sum + height * Math.sin(along[0] * x + along[1] * z - speed * seconds),
        0,
    );
    const phase = atRest / breakers.length + seconds / breakers.seconds + straggle(x, z);
    const behind = phase - Math.floor(phase);
    const crest = Math.exp(-behind * 5.5) * ease(1, 0.9, behind) + ease(0.9, 1, behind);
    const rise =
        lerp(breakers.wash, breakers.height, clamp(out / breakers.peak, 0, 1)) *
        ease(breakers.from, breakers.peak, out) *
        ease(-breakers.beyond, 0, out);
    return swell * shoal * strength + (crest - 0.25) * rise;
};

/** The sea's surface at a point, as the GPU has it. */
export type Surge = {
    /** Metres over the sea at rest. */
    height: Node<'float'>;
    /** Its slope along world `x` and `z`. */
    slope: Node<'vec2'>;
    /** How far behind a breaker's crest it is, from 0 at the crest to 1 at the next, and how high the breakers rise there. */
    behind: Node<'float'>;
    rise: Node<'float'>;
    /** The swell alone, from -1 in the troughs to 1 on the highest crests. */
    swell: Node<'float'>;
};

/** How far behind a breaker's crest a point is on the GPU, from 0 at the crest to 1 at the next one out, `atRest` as in `SeaPoint`. */
export const behindCrest = (at: Node<'vec2'>, atRest: Node<'float'>, seconds: Node<'float'>): Node<'float'> => {
    const wandering = sin(at.x.mul(0.047).add(at.y.mul(0.031)))
        .mul(0.32)
        .add(sin(at.y.mul(0.083).sub(at.x.mul(0.061))).mul(0.2));
    return fract(atRest.div(breakers.length).add(seconds.div(breakers.seconds)).add(wandering));
};

/** {@link seaHeight} on the GPU, with the slope of the surface as well. `strength` scales the swell with the wind. */
export const surgeAt = (
    at: Node<'vec2'>,
    { depth, out, atRest, outward }: SeaPoint,
    seconds: Node<'float'>,
    strength: Node<'float'>,
): Surge => {
    const shoal = mix(seaMotion.ashore, 1, smoothstep(0, seaMotion.whole, depth))
        .mul(strength)
        .toVar();
    const swell = float(0).toVar();
    const slope = vec2(0).toVar();
    for (const { along, speed, height } of waves) {
        const phase = dot(at, vec2(...along))
            .sub(seconds.mul(speed))
            .toVar();
        swell.addAssign(sin(phase).mul(height));
        slope.addAssign(vec2(...along).mul(cos(phase).mul(height)));
    }
    const behind = behindCrest(at, atRest, seconds).toVar();
    const front = smoothstep(0.9, 1, behind).toVar();
    const back = exp(behind.mul(-5.5)).toVar();
    const crest = back.mul(front.oneMinus()).add(front);
    const rise = mix(breakers.wash, breakers.height, out.div(breakers.peak).clamp(0, 1))
        .mul(smoothstep(breakers.peak, breakers.from, out).oneMinus())
        .mul(smoothstep(-breakers.beyond, 0, out))
        .toVar();
    // Steep towards the shore, drawn out behind.
    const steepness = back
        .mul(-5.5)
        .mul(front.oneMinus())
        .add(front.mul(front.oneMinus()).mul(40))
        .div(breakers.length);
    slope.assign(slope.mul(shoal).add(outward.mul(steepness.mul(rise))));
    const highest = seaMotion.swell.reduce((sum, { height }) => sum + height, 0);
    return {
        height: swell.mul(shoal).add(crest.sub(0.25).mul(rise)).toVar(),
        slope,
        behind,
        rise,
        swell: swell.div(highest).toVar(),
    };
};

/** The normal of a surface sloping by `slope`, scaled by `amount`. */
export const normalOf = (slope: Node<'vec2'>, amount: Node<'float'> | number = 1): Node<'vec3'> =>
    vec3(slope.x.mul(amount).negate(), 1, slope.y.mul(amount).negate()).normalize();
