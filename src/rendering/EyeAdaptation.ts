import {
    cos,
    exp,
    Fn,
    float,
    int,
    ivec2,
    length,
    log,
    max,
    min,
    mix,
    pow,
    reference,
    select,
    sin,
    smoothstep,
    sqrt,
    texture,
    textureLoad,
    uniform,
    uv,
    vec2,
    vec4,
} from 'three/tsl';
import {
    HalfFloatType,
    MeshBasicNodeMaterial,
    NearestFilter,
    type Node,
    type PerspectiveCamera,
    QuadMesh,
    RenderTarget,
    type Texture,
    type WebGPURenderer,
} from 'three/webgpu';
import { namedLoop } from '../materials/nodes/namedLoop';
import { viewDistanceOf } from './LensBlur';

/**
 * How the eye copes with glare and with the dark. Each place sets its own exposure; where the view is
 * brighter than `comfort` even so, as in a white-tiled pool hall under a skylight, the eye stops down,
 * though only part of the way (`give`), so a bright room still reads as bright. Where the view is darker
 * than `dusk`, as between a cave's lamps, it opens a little (`adjust`, no wider than `widest`), so the rock
 * comes out of the black while the place still reads as dark. It closes quickly and opens slowly, as eyes do.
 */
const eyeConfig = {
    /** The brightness of the view, after the place's exposure, above which the eye begins to stop down. */
    comfort: 0.5,
    /** How many times as bright a view is comfortable in the summer of La Florida, whose white walls are meant to dazzle (`u_summer`). */
    summer: 1.65,
    /** The share of the glare above comfort that the eye takes back: 0 none, 1 all of it. */
    give: 0.85,
    /** The furthest the eye stops down, as a factor on the light. */
    deepest: 0.3,
    /** The brightness of the view, after the place's exposure, below which the eye begins to open up. */
    dusk: 0.05,
    /** The share of the dark below dusk that the eye makes up, as a power: 0 none, 1 all of it. */
    adjust: 0.5,
    /** The furthest the eye opens, as a factor on the light: just enough for shapes to come out of what was pitch black. */
    widest: 3,
    /** How fast the eye follows a brighter view, and a darker one, per second. */
    closing: 2.5,
    opening: 0.7,
} as const;

/**
 * How the eye focuses. It rests on the nearest thing in a small disc in the middle of the view, `radius` of the
 * picture's height across each way, and what lies well past that, or well before it, blurs (`LensBlur.ts`). It
 * looks past what fills little of the disc, such as a railing or a leaf, to the view behind.
 * It settles on something near less quickly than it lets go, so a pillar passed at a turn of the head hardly
 * stirs the view, and looking up from a thing clears the room at once.
 */
const focusConfig = {
    radius: 0.08,
    samples: 32,
    /** The share of the disc a thing fills when the eye begins to rest on it, and when it does so wholly. */
    filling: [0.25, 0.5],
    /** How fast the eye settles on something nearer, and on something further off, per second. */
    settling: 2.5,
    releasing: 5,
} as const;

/** The meter's grid: the view is metered in this many cells a side, each from a 4×4 grid of samples. */
const cells = 16;

const smallTarget = (size: number) =>
    new RenderTarget(size, size, {
        type: HalfFloatType,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        depthBuffer: false,
    });

const luminanceOf = (colour: Node<'vec4'>) => colour.r.mul(0.2126).add(colour.g.mul(0.7152)).add(colour.b.mul(0.0722));

/**
 * Meters the HDR view and stops it down where it is glaring (see {@link eyeConfig}), all on the GPU: the
 * view is metered into a small grid, the grid averaged into one texel that eases towards it frame by
 * frame, and that texel scales the view. The same texel holds how near the thing the eye rests on is (see
 * {@link focusConfig}). Both are read from the frame before, which the eye's easing hides.
 */
export class EyeAdaptation {
    private readonly meter = smallTarget(cells);
    private adapted = smallTarget(1);
    private previous = smallTarget(1);
    private readonly view = texture(this.meter.texture);
    private readonly previousTexel = texture(this.previous.texture);
    private readonly adaptedTexel = texture(this.adapted.texture);
    private readonly deltaTime = uniform(0);
    private readonly first = uniform(1);
    private readonly meterMaterial = new MeshBasicNodeMaterial();
    private readonly adaptMaterial = new MeshBasicNodeMaterial();
    private readonly quad = new QuadMesh(this.meterMaterial);

    /**
     * The factor the view is scaled by: below 1 where the eye has closed against glare, above 1 where it
     * has opened in the dark.
     * @param exposure The place's exposure, which the eye's comfort is reckoned after.
     * @param summer How far it is used to the sun (`u_summer`).
     */
    stop(exposure: Node<'float'>, summer: Node<'float'>): Node<'float'> {
        const seen = exp(textureLoad(this.adaptedTexel, ivec2(0, 0)).r).mul(exposure);
        const comfort = mix(1, eyeConfig.summer, summer).mul(eyeConfig.comfort);
        const closed = max(pow(comfort.div(seen), eyeConfig.give), eyeConfig.deepest);
        const opened = min(
            pow(float(eyeConfig.dusk).div(min(seen, eyeConfig.dusk)), eyeConfig.adjust),
            eyeConfig.widest,
        );
        return select(seen.greaterThan(comfort), closed, opened);
    }

    /** One over the metres to what the eye is focused on, near 0 for the sky. */
    get nearness(): Node<'float'> {
        return textureLoad(this.adaptedTexel, ivec2(0, 0)).g;
    }

    /**
     * Each cell's mean luminance, weighted towards the middle of the view as a camera's meter is, with the
     * weights' sum alongside so the cells can be averaged in turn. A plain mean, not a mean of logarithms:
     * it is the bright part of a view that dazzles, and a log mean would all but ignore a sunlit floor.
     */
    private meterOf(scene: Texture): Node<'vec4'> {
        const source = texture(scene);
        return Fn(() => {
            const cell = uv().mul(cells).floor();
            const total = float(0).toVar();
            const weights = float(0).toVar();
            namedLoop('row', { start: 0, end: 4 }, (j) => {
                namedLoop('column', { start: 0, end: 4 }, (i) => {
                    const at = cell.add(vec2(float(i), float(j)).add(0.5).div(4)).div(cells);
                    const luminance = luminanceOf(source.sample(at).level(float(0)));
                    const weight = float(1).sub(smoothstep(0.15, 0.55, length(at.sub(0.5))).mul(0.6));
                    total.addAssign(min(luminance, 16).mul(weight));
                    weights.addAssign(weight);
                });
            });
            return vec4(total.div(weights), weights, 0, 1);
        })();
    }

    /**
     * One over the metres to what the eye rests on: the nearest thing in the disc where it fills enough of it,
     * and whatever lies round that where it does not.
     */
    private nearnessOf(depth: Texture, camera: PerspectiveCamera): Node<'float'> {
        const source = texture(depth);
        const { radius, samples, filling } = focusConfig;
        const nearnessAt = (i: Node<'int'>) => {
            const angle = float(i).mul(2.3999);
            const distance = sqrt(float(i).add(0.5).div(samples)).mul(radius);
            const offset = vec2(cos(angle).div(reference('aspect', 'float', camera)), sin(angle)).mul(distance);
            const seen = source.sample(offset.add(0.5)).level(float(0)).r;
            // A depth no frame has been drawn into yet reads 0, which would be a thing against the eye.
            const drawn = seen.greaterThan(0).and(seen.lessThan(1));
            return select(drawn, float(1).div(viewDistanceOf(seen, camera)), float(0));
        };
        const nearest = float(1e-3).toVar();
        namedLoop('look', { start: 0, end: samples }, (i) => {
            nearest.assign(max(nearest, nearnessAt(i)));
        });
        // The sum of the nearnesses, and their count, for the nearest thing and for the rest.
        const thing = vec2(0).toVar();
        const rest = vec2(0).toVar();
        namedLoop('part', { start: 0, end: samples }, (i) => {
            const nearness = nearnessAt(i).toVar();
            const belongs = smoothstep(0.4, 0.7, nearness.div(nearest)).toVar();
            thing.addAssign(vec2(nearness, 1).mul(belongs));
            rest.addAssign(vec2(nearness, 1).mul(belongs.oneMinus()));
        });
        const share = smoothstep(filling[0], filling[1], thing.y.div(samples));
        return mix(rest.x.div(max(rest.y, 1e-3)), thing.x.div(max(thing.y, 1e-3)), share);
    }

    /** `measured` eased from what the last frame held, at `rising` or `falling` per second. */
    private eased(previous: Node<'float'>, measured: Node<'float'>, rising: number, falling: number): Node<'float'> {
        const rate = select(measured.greaterThan(previous), rising, falling);
        const blend = mix(float(1).sub(exp(rate.negate().mul(this.deltaTime))), float(1), this.first);
        return mix(previous, measured, blend);
    }

    /** The logarithm of the view's mean luminance, and the eye's nearness, eased from the last frame's at its pace. */
    private adapting(depth: Texture, camera: PerspectiveCamera): Node<'vec4'> {
        return Fn(() => {
            const total = float(0).toVar();
            const weights = float(0).toVar();
            namedLoop('row', { start: 0, end: cells }, (j) => {
                namedLoop('column', { start: 0, end: cells }, (i) => {
                    const cell = textureLoad(this.view, ivec2(i, j));
                    total.addAssign(cell.r.mul(cell.g));
                    weights.addAssign(cell.g);
                });
            });
            const measured = log(total.div(max(weights, 1e-3)).add(1e-4));
            const previous = textureLoad(this.previousTexel, ivec2(int(0), int(0)));
            const light = this.eased(previous.r, measured, eyeConfig.closing, eyeConfig.opening);
            const nearness = this.nearnessOf(depth, camera);
            return vec4(light, this.eased(previous.g, nearness, focusConfig.settling, focusConfig.releasing), 0, 1);
        })();
    }

    /** Eases the eye over `deltaTime` seconds towards how bright `scene` is and how far off `depth` shows it. */
    update(
        renderer: WebGPURenderer,
        scene: Texture,
        depth: Texture,
        camera: PerspectiveCamera,
        deltaTime: number,
    ): void {
        if (this.meterMaterial.fragmentNode === null) {
            this.meterMaterial.fragmentNode = this.meterOf(scene);
            this.adaptMaterial.fragmentNode = this.adapting(depth, camera);
        }

        const target = renderer.getRenderTarget();
        this.quad.material = this.meterMaterial;
        renderer.setRenderTarget(this.meter);
        this.quad.render(renderer);

        [this.adapted, this.previous] = [this.previous, this.adapted];
        this.previousTexel.value = this.previous.texture;
        this.adaptedTexel.value = this.adapted.texture;
        this.deltaTime.value = Math.min(deltaTime, 0.1);
        this.quad.material = this.adaptMaterial;
        renderer.setRenderTarget(this.adapted);
        this.quad.render(renderer);
        this.first.value = 0;
        renderer.setRenderTarget(target);
    }

    dispose(): void {
        for (const target of [this.meter, this.adapted, this.previous]) target.dispose();
        this.meterMaterial.dispose();
        this.adaptMaterial.dispose();
    }
}
