import {
    abs,
    clamp,
    dot,
    Fn,
    float,
    If,
    int,
    max,
    min,
    perspectiveDepthToViewZ,
    reference,
    select,
    smoothstep,
    sqrt,
    step,
    vec2,
    vec4,
} from 'three/tsl';
import type { Node, PerspectiveCamera, TextureNode, WebGPURenderer } from 'three/webgpu';
import { worldConfig } from '../design/worldConfig';
import { namedLoop } from '../materials/nodes/namedLoop';
import type { Arrivals } from './Arrivals';
import { SmallPasses, type Texel } from './SmallPasses';
import type { openWaterIn } from './sea/openWater';

/**
 * How things out of focus blur. A point out of focus spreads into a disc, as through the pupil of an eye, and
 * the disc's size goes by how far apart one over the thing's distance and one over the focus's lie, both in
 * metres. Radii are shares of the picture's height.
 */
export const lensConfig = {
    /** The widest disc a point spreads into. */
    widest: 0.026,
    /**
     * Eyes at rest see far things a little soft, from `start` metres on and most at `end`, by up to `radius`. The
     * sky stays sharp, so the stars keep their points, and so does the sea, which has its own haze. `end` lies just past the rim of the built chunks, so a
     * room built there is already soft, and can come in slowly in the lens's picture (see `Arrivals`).
     */
    distance: { start: 20, end: (worldConfig.loadRadius + 0.75) * worldConfig.chunkSize, radius: 0.011 },
    /**
     * What lies past the focus. It stays sharp to twice as far off as the focus and a little more (`slack`), and
     * is at its widest `full` after that, both in one over metres. Eyes on anything more than 5 m off blur nothing.
     */
    behind: { slack: 0.1, full: 0.2 },
    /**
     * What lies before the focus: things nearer than half as far off as it, and never further than `nearest`
     * says, in one over metres. It is at its widest `full` after that.
     */
    before: { nearest: 1.1, full: 1.4 },
    /** How many points of the disc are looked up for each texel of its radius, and at least and at most. */
    taps: { perTexel: 3, fewest: 8, most: 36 },
} as const;

/** The cosine and sine of the golden angle. */
const turn = { x: Math.cos(2.39996), y: Math.sin(2.39996) } as const;

/** The blur is gathered at this fraction of the screen's width and height. */
const reduction = 3;

/** How many texels of the reduced view a tile is wide: no less than the widest disc's radius at 1080p. */
const tile = 10;

/** Metres from the eye to what a depth of the view at `depth` shows. */
export const viewDistanceOf = (depth: Node<'float'>, camera: PerspectiveCamera): Node<'float'> =>
    perspectiveDepthToViewZ(depth, reference('near', 'float', camera), reference('far', 'float', camera)).negate();

/**
 * The radius of the disc a point spreads into, as a share of the widest: above 0 for what lies past the focus,
 * below 0 for what lies before it.
 * @param depth The depth the view holds for the point.
 * @param focus One over the metres to what the eyes rest on (see `EyeAdaptation`).
 * @param waterBefore How much of the point is open sea, whose far reaches are as sharp as the sky (see `openWaterIn`).
 */
export const spreadOf = (
    depth: Node<'float'>,
    focus: Node<'float'>,
    camera: PerspectiveCamera,
    waterBefore: (metres: Node<'float'>) => Node<'float'>,
): Node<'float'> => {
    const { widest, distance, behind, before } = lensConfig;
    const metres = viewDistanceOf(depth, camera).toVar();
    const sky = depth.greaterThanEqual(1);
    const nearness = select(sky, float(0), float(1).div(metres));
    const past = clamp(focus.mul(0.5).sub(nearness).sub(behind.slack).div(behind.full), 0, 1);
    const resting = select(sky, float(0), smoothstep(distance.start, distance.end, metres))
        .mul(distance.radius / widest)
        .mul(waterBefore(metres).oneMinus());
    const ahead = clamp(nearness.sub(max(focus.mul(2), before.nearest)).div(before.full), 0, 1);
    return max(past, resting).sub(ahead);
};

/** How much of the blurred picture shows where a point spreads `pixels` wide: all of it from two pixels on. */
export const blurredShare = (pixels: Node<'float'>): Node<'float'> => smoothstep(0.5, 2, pixels);

/**
 * The light behind a colour on the screen, and back again. Averaged as light, a lamp out of focus spreads into a
 * bright disc, where its colour on the screen would only fade into the grey round it.
 */
const toLight = (colour: Node<'vec3'>): Node<'vec3'> => {
    const linear = colour.mul(colour);
    return linear.div(float(1.04).sub(min(max(linear.r, max(linear.g, linear.b)), 1)));
};
const toScreen = (light: Node<'vec3'>): Node<'vec3'> =>
    sqrt(light.mul(1.04).div(max(light.r, max(light.g, light.b)).add(1)));

/** Four bilinear taps read all of the 3×3 pixels a texel stands for, or the smallest lamps would flicker. */
const tapsOfTexel = [
    [-0.75, -0.75],
    [0.75, -0.75],
    [-0.75, 0.75],
    [0.75, 0.75],
] as const;

/** The view at a third of its size as light, and in alpha how wide each point spreads (see {@link spreadOf}). */
const reducedView = (
    view: TextureNode,
    spreadAt: (at: Node<'vec2'>) => Node<'float'>,
    { at: middle, size }: Texel,
): Node<'vec4'> =>
    Fn(() => {
        const texel = vec2(1 / reduction).div(size);
        const sum = vec4(0).toVar();
        const furthest = float(-1).toVar();
        const nearest = float(1).toVar();
        for (const corner of tapsOfTexel) {
            const at = middle.add(vec2(...corner).mul(texel)).toVar();
            const spread = spreadAt(at).toVar();
            // Sharp points hardly count beside blurred ones, so a sharp thing's edge never smears.
            const weight = abs(spread).add(1e-3).toVar();
            sum.addAssign(vec4(view.sample(at).level(float(0)).rgb.mul(weight), weight));
            furthest.assign(max(furthest, spread));
            nearest.assign(min(nearest, spread));
        }
        const spread = select(nearest.negate().greaterThan(furthest), nearest, furthest);
        return vec4(toLight(sum.rgb.div(sum.a)), spread);
    })();

/** The widest any near thing spreads in each tile and those round it, whose near things may spread into it. */
const nearRoundTile = (reduced: TextureNode, { at, size }: Texel): Node<'vec4'> =>
    Fn(() => {
        const texel = vec2(1 / tile).div(size);
        const widest = float(0).toVar();
        // A grid of 8×8 over three tiles by three, slanted so that no upright or level edge slips between its taps.
        const apart = (3 * tile) / 8;
        namedLoop('row', { start: 0, end: 8 }, (j) => {
            namedLoop('column', { start: 0, end: 8 }, (i) => {
                const slant = vec2(float(j), float(i).negate()).sub(vec2(3.5, -3.5)).div(8);
                const offset = vec2(float(i), float(j)).sub(3.5).add(slant).mul(apart);
                const seen = reduced.sample(at.add(offset.mul(texel))).level(float(0));
                widest.assign(max(widest, seen.a.negate()));
            });
        });
        return vec4(widest, 0, 0, 1);
    })();

/** What the lens's later passes read: the reduced view, and how wide the near things round each tile of it spread. */
type Lens = { reduced: TextureNode; near: TextureNode };

/** How many texels of a view `size` texels across and down a point spreads over. */
const texelsOf = (spread: Node<'float'>, size: Node<'vec2'>): Node<'float'> =>
    spread.mul(lensConfig.widest).mul(size.y);

/** How far round `at` to look, in texels, for what may spread into it. */
const reachAt = ({ near }: Lens, { at, size }: Texel, spread: Node<'float'>): Node<'float'> =>
    texelsOf(max(abs(spread), near.sample(at).level(float(0)).r), size);

/**
 * Each point gathered from the disc round it, in two layers: what lies past the focus takes in only what is as
 * blurred as itself, so a sharp thing never bleeds into the room behind it, and near things spread over
 * whatever is behind them. In alpha is how much of the point they cover.
 */
const gathered = (lens: Lens, texel: Texel): Node<'vec4'> =>
    Fn(() => {
        const { reduced } = lens;
        const { at, size } = texel;
        const { taps } = lensConfig;
        const own = reduced.sample(at).level(float(0)).toVar();
        const ownTexels = texelsOf(own.a, size).toVar();
        const reach = reachAt(lens, texel, own.a).toVar();
        const result = vec4(toScreen(own.rgb), 0).toVar();
        If(reach.greaterThan(0.5), () => {
            const count = clamp(reach.mul(taps.perTexel), taps.fewest, taps.most).floor().toVar();
            const past = vec4(own.rgb, 1).mul(0.01).toVar();
            const ahead = vec4(0).toVar();
            // A spiral that turns by the golden angle at each step, which spreads its points evenly.
            const way = vec2(1, 0).toVar();
            namedLoop('tap', { start: 0, end: int(count) }, (i) => {
                const distance = sqrt(float(i).add(0.5).div(count)).mul(reach).toVar();
                const seen = reduced
                    .sample(at.add(way.mul(distance).div(size)))
                    .level(float(0))
                    .toVar();
                way.assign(vec2(dot(way, vec2(turn.x, -turn.y)), dot(way, vec2(turn.y, turn.x))));
                const seenTexels = texelsOf(seen.a, size).toVar();
                // A point much sharper than this one, or on the edge of a sharp thing, does not blur into it.
                const alike = clamp(seenTexels.mul(2.5).div(max(ownTexels, 1e-3)).sub(1), 0, 1);
                const shared = clamp(min(ownTexels, seenTexels).sub(distance).add(0.5), 0, 1).mul(alike);
                const behind = select(ownTexels.lessThan(0), step(0, seenTexels), shared);
                past.addAssign(vec4(seen.rgb, 1).mul(behind));
                // A near point's light thins as its disc widens, so its layer covers by how much of it lands here.
                const wide = max(seenTexels.negate(), 0.5).toVar();
                const thinning = reach.div(wide);
                const lands = clamp(wide.sub(distance).add(0.5), 0, 1).mul(step(0.5, seenTexels.negate()));
                ahead.addAssign(vec4(seen.rgb, 1).mul(lands).mul(thinning).mul(thinning));
            });
            const cover = clamp(ahead.a.div(count), 0, 1).toVar();
            const under = max(blurredShare(abs(ownTexels).mul(reduction)).mul(cover.oneMinus()), 1e-3).toVar();
            // Laid over one another as colours on the screen, as the film grade lays them over the sharp view.
            const layers = toScreen(past.rgb.div(past.a))
                .mul(under)
                .add(toScreen(ahead.rgb.div(max(ahead.a, 1e-3))).mul(cover));
            result.assign(vec4(layers.div(under.add(cover)), cover));
        });
        return result;
    })();

/** The gaps between the points the gathering looked up, filled from the texels round each one. */
const filled = (lens: Lens, rough: TextureNode, texel: Texel): Node<'vec4'> =>
    Fn(() => {
        const { at: middle, size } = texel;
        const own = rough.sample(middle).level(float(0)).toVar();
        const reach = reachAt(lens, texel, lens.reduced.sample(middle).level(float(0)).a).toVar();
        If(reach.greaterThan(1), () => {
            const gap = max(reach.mul(0.12), 1).toVar();
            const sum = vec4(own.rgb, 1).mul(1e-3).toVar();
            const cover = float(0).toVar();
            namedLoop('row', { start: -1, end: 2 }, (j) => {
                namedLoop('column', { start: -1, end: 2 }, (i) => {
                    const at = middle.add(vec2(float(i), float(j)).mul(gap).div(size)).toVar();
                    const seen = rough.sample(at).level(float(0)).toVar();
                    const texels = texelsOf(abs(lens.reduced.sample(at).level(float(0)).a), size);
                    // A sharp point holds only its own colour, which must not smear into the blur beside it.
                    sum.addAssign(vec4(seen.rgb, 1).mul(max(min(texels, 1), seen.a)));
                    cover.addAssign(seen.a);
                });
            });
            own.assign(vec4(sum.rgb.div(sum.a), cover.div(9)));
        });
        return own;
    })();

/**
 * The view as a lens out of focus draws it, at a third of its size. In alpha is how much of each point is covered by near
 * things spreading over it, which the film grade lays over the sharp view as well (see `filmGrade.ts`).
 *
 * Small tiles tell each point how wide the disc must be, so the points looked up are never spent on more than
 * what blurs there, and a sharp view costs next to nothing.
 */
export const lensBlur = (
    renderer: WebGPURenderer,
    view: TextureNode,
    depth: TextureNode,
    camera: PerspectiveCamera,
    focus: Node<'float'>,
    waterIn: ReturnType<typeof openWaterIn>,
    arrivals: Arrivals,
): TextureNode => {
    const passes = new SmallPasses(renderer);
    const scale = 1 / reduction;
    const spreadAt = (point: Node<'vec2'>) =>
        spreadOf(depth.sample(point).level(float(0)).r, focus, camera, (metres) => waterIn(point, metres));
    const reduced = passes.add(scale, (texel) => reducedView(view, spreadAt, texel));
    const near = passes.add(scale / tile, (texel) => nearRoundTile(reduced, texel));
    const lens = { reduced, near };
    const rough = passes.add(scale, (texel) => gathered(lens, texel));
    return arrivals.ending(passes, scale, depth, (texel) => filled(lens, rough, texel));
};

/**
 * What stands in for {@link lensBlur} where the player wants nothing blurred: the view at a third of its size with nothing
 * out of focus, for the glow and for what comes in slowly far off (see `Arrivals`).
 */
export const sharpLens = (
    renderer: WebGPURenderer,
    view: TextureNode,
    depth: TextureNode,
    arrivals: Arrivals,
): TextureNode =>
    arrivals.ending(new SmallPasses(renderer), 1 / reduction, depth, ({ at, size }) => {
        const texel = vec2(1 / reduction).div(size);
        const seen = tapsOfTexel.map((corner) => view.sample(at.add(vec2(...corner).mul(texel))).level(float(0)).rgb);
        return vec4(seen.reduce((sum, each) => sum.add(each)).div(seen.length), 0);
    });
