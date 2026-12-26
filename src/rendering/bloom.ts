import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { clamp, float, max, rtt, vec2, vec3, vec4 } from 'three/tsl';
import { HalfFloatType, type Node, type TextureNode, type WebGPURenderer } from 'three/webgpu';
import { SmallPasses, type Texel } from './SmallPasses';

/**
 * How bright things halo. Light above `threshold` spreads, eased in over `softness` either side as a soft knee, so
 * they glow without a hard edge where the glow begins. `strength` is how brightly, and `radius` how far the widest
 * halos count against the tightest, from 0 to 1. three.js's `BloomNode` leaves out the factor of 3 `UnrealBloomPass`
 * mixes its blurs by, so the strength is that pass's 0.6 tripled.
 */
const bloomConfig = { strength: 1.8, radius: 0.6, threshold: 1.4, softness: 0.6 } as const;

/** Each blur is half the size of the one before, `reach` texels wide and counted by its `share`, as `BloomNode` has them. */
const blurs = [
    { reach: 6, share: 1 },
    { reach: 10, share: 0.8 },
    { reach: 14, share: 0.6 },
    { reach: 18, share: 0.4 },
    { reach: 22, share: 0.2 },
] as const;

/** The light of `input` that spreads into glare. */
const glareOf = (input: Node<'vec4'>): Node<'vec4'> => {
    const { threshold, softness } = bloomConfig;
    const luminance = input.r.mul(0.2126).add(input.g.mul(0.7152)).add(input.b.mul(0.0722));
    const over = luminance.sub(threshold);
    const eased = clamp(over.add(softness), 0, softness * 2);
    const excess = max(over, eased.mul(eased).div(softness * 4));
    return vec4(input.rgb.mul(excess.div(max(luminance, 1e-4))), 1);
};

/** The weight of the middle texel of a bell curve `reach` texels wide, then of each two beside it, read as one between them. */
const bellCurve = (reach: number) => {
    const sigma = reach / 3;
    const weightAt = (texel: number) =>
        texel < reach ? (0.39894 * Math.exp((-0.5 * texel * texel) / (sigma * sigma))) / sigma : 0;
    const pairs = Array.from({ length: Math.floor(reach / 2) }, (_, pair) => {
        const near = pair * 2 + 1;
        const weight = weightAt(near) + weightAt(near + 1);
        return { offset: (near * weightAt(near) + (near + 1) * weightAt(near + 1)) / weight, weight };
    });
    return { middle: weightAt(0), pairs };
};

/** `source` blurred `reach` texels wide along `way`. */
const blurredAlong = (source: TextureNode, way: Node<'vec2'>, reach: number, { at, size }: Texel): Node<'vec4'> => {
    const { middle, pairs } = bellCurve(reach);
    const seen = (place: Node<'vec2'>) => source.sample(place).level(float(0)).rgb;
    const sum = vec3(seen(at).mul(middle)).toVar();
    for (const { offset, weight } of pairs) {
        const aside = way.div(size).mul(offset).toVar();
        sum.addAssign(
            seen(at.add(aside))
                .add(seen(at.sub(aside)))
                .mul(weight),
        );
    }
    return vec4(sum, 1);
};

/** The glare of `input` spread as three.js's `BloomNode` spreads it, to the last bit, with all its blurs in one pass. */
const spreadGlare = (input: Node<'vec4'>, renderer: WebGPURenderer): Node<'vec4'> => {
    const { strength, radius } = bloomConfig;
    const passes = new SmallPasses(renderer);
    let source: TextureNode = rtt(glareOf(input), null, null, {
        resolutionScale: 0.5,
        type: HalfFloatType,
        depthBuffer: false,
    });
    const levels = blurs.map(({ reach, share }, level) => {
        const [from, scale] = [source, 0.5 ** (level + 1)];
        const across = passes.add(scale, (texel) => blurredAlong(from, vec2(1, 0), reach, texel));
        source = passes.add(scale, (texel) => blurredAlong(across, vec2(0, 1), reach, texel));
        return { blurred: source, share: share + (1.2 - 2 * share) * radius };
    });
    return passes.end(0.5, ({ at }) =>
        levels
            .map(({ blurred, share }) => blurred.sample(at).level(float(0)).mul(share))
            .reduce<Node<'vec4'>>((sum, each) => sum.add(each), vec4(0))
            .mul(strength),
    );
};

/** The halos round what is bright in `input`, to be added to it. */
export const glareRound = (input: Node<'vec4'>, renderer: WebGPURenderer): Node<'vec4'> => {
    if ('isWebGPUBackend' in renderer.backend) return spreadGlare(input, renderer);

    const { strength, radius, threshold } = bloomConfig;
    const glare = bloom(input, strength, radius, threshold);
    glare.highPassFn = () => glareOf(input);
    return glare;
};
