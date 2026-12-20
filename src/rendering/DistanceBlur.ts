import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import {
    Fn,
    float,
    perspectiveDepthToViewZ,
    reference,
    rtt,
    screenSize,
    select,
    smoothstep,
    uv,
    vec2,
    vec4,
} from 'three/tsl';
import type { Node, PerspectiveCamera, TextureNode } from 'three/webgpu';
import { worldConfig } from '../design/worldConfig';
import { namedLoop } from '../materials/nodes/namedLoop';

/**
 * How the distance softens. Nearer than `start` metres the view stays sharp. From there it blurs more and
 * more until `end`, where it shows `strength` of the blurred view. The sky stays sharp, so the stars keep
 * their points. `spreadTexels` is how far apart the blur's taps sit, in texels of the quarter-size copy.
 *
 * `end` lies just past the rim of the built chunks, so a room built there, and the stand-in giving way to
 * it, come in already soft rather than all at once.
 */
export const distanceBlurConfig = {
    start: 10,
    end: (worldConfig.loadRadius + 0.75) * worldConfig.chunkSize,
    strength: 0.92,
    spreadTexels: 2.1,
} as const;

/** The blurred copy is drawn at this fraction of the screen's width and height. */
const reduction = 4;

/** Metres from the eye to what a depth of the view at `depth` shows. */
export const viewDistanceOf = (depth: Node<'float'>, camera: PerspectiveCamera): Node<'float'> =>
    perspectiveDepthToViewZ(depth, reference('near', 'float', camera), reference('far', 'float', camera)).negate();

/**
 * Blurs what is far from the eye into a soft, dreamlike haze, cheaply: a quarter-size copy of the far
 * part of the view, each pixel weighted by how far off it is and the weights in alpha, so near things
 * never smear into the far ones round them, then blurred. The film grade mixes it in by each pixel's
 * distance (see {@link distanceBlurConfig}).
 */
export const distanceBlur = (view: TextureNode, depth: TextureNode, camera: PerspectiveCamera): TextureNode => {
    const farness = (at: Node<'vec2'>) => {
        const sampled = depth.sample(at).level(float(0)).r;
        const metres = viewDistanceOf(sampled, camera);
        return select(
            sampled.greaterThanEqual(1),
            float(1),
            smoothstep(distanceBlurConfig.start, distanceBlurConfig.end, metres),
        );
    };
    const reduced = Fn(() => {
        const sum = vec4(0).toVar();
        // The source's texel: this copy is drawn at a quarter of its size.
        const texel = vec2(1 / reduction).div(screenSize);
        namedLoop('row', { start: 0, end: 2 }, (j) => {
            namedLoop('column', { start: 0, end: 2 }, (i) => {
                // Each bilinear tap averages a 2×2 block of the source, so four cover the 4×4 this texel stands for.
                const at = uv().add(vec2(float(i), float(j)).sub(0.5).mul(2).mul(texel));
                const weight = farness(at);
                sum.addAssign(vec4(view.sample(at).level(float(0)).rgb.mul(weight), weight));
            });
        });
        return sum.mul(0.25);
    })();
    return gaussianBlur(
        rtt(reduced, null, null, { resolutionScale: 1 / reduction }),
        distanceBlurConfig.spreadTexels,
        4,
    ).getTextureNode();
};
