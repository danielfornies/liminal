import {
    abs,
    float,
    If,
    interleavedGradientNoise,
    max,
    mix,
    screenCoordinate,
    screenSize,
    uv,
    vec2,
    vec4,
} from 'three/tsl';
import type { Node, TextureNode } from 'three/webgpu';

/**
 * What marches through the air in front of the view, such as a sea of cloud or shafts of sun, is drawn at this share of
 * the view's size, each texel starting its march elsewhere, and laid over the view by depth.
 */
export const halfView = 0.5;

/** The four texels of a two by two block, each from its corner. */
const block = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
] as const;

/**
 * How far into its steps a texel's march starts, from 0 to 1. The four texels of any two by two block share out the
 * step evenly between them, so that {@link veilAt}, which takes as much of each, smooths the difference away.
 */
export const startOfMarch = (): Node<'float'> => {
    const texel = screenCoordinate.xy.floor().toVar();
    const place = texel.mod(2).toVar();
    // 0 and 2 along one row, 3 and 1 along the next.
    const quarter = place.x.mul(2).add(place.y.mul(3)).sub(place.x.mul(place.y).mul(4));
    return quarter.add(interleavedGradientNoise(texel.mul(0.5).floor())).div(4);
};

/**
 * The half-size `veil` at this pixel, whose ray runs out to `reach`. In the open it is smoothed over the texels
 * around. Where the four nearest do not all reach as far, each counts for less the more its own reach differs, so
 * cloud or sunlight beyond a pillar never bleeds over the pillar's edge.
 */
export const veilAt = (
    veil: TextureNode,
    reach: Node<'float'>,
    reachAt: (at: Node<'vec2'>) => Node<'float'>,
): Node<'vec4'> => {
    const size = screenSize.mul(halfView).floor().toVar();
    const at = uv().mul(size).sub(0.5).toVar();
    const corner = at.floor().toVar();
    const blend = at.sub(corner).toVar();
    const sum = vec4(0).toVar();
    const total = float(0).toVar();
    const furthest = float(0).toVar();
    for (const [x, y] of block) {
        const texel = corner.add(vec2(x, y)).clamp(vec2(0), size.sub(1)).add(0.5).div(size).toVar();
        const share = mix(blend.x.oneMinus(), blend.x, x).mul(mix(blend.y.oneMinus(), blend.y, y));
        const apart = abs(reachAt(texel).sub(reach)).div(reach.mul(0.1).add(0.5)).toVar();
        const weight = share.add(1e-3).div(apart.mul(apart).add(1e-3)).toVar();
        sum.addAssign(veil.sample(texel).level(float(0)).mul(weight));
        total.addAssign(weight);
        furthest.assign(max(furthest, apart));
    }
    const result = sum.div(total).toVar();
    If(furthest.lessThan(0.5), () => {
        // Half a texel to each side, the filtered reads between them take as much of each texel of a block.
        const smooth = block.map(([x, y]) => veil.sample(uv().add(vec2(x - 0.5, y - 0.5).div(size))).level(float(0)));
        result.assign(smooth[0].add(smooth[1]).add(smooth[2]).add(smooth[3]).mul(0.25));
    });
    return result;
};
