import {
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
    select,
    smoothstep,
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
    QuadMesh,
    RenderTarget,
    type Texture,
    type WebGPURenderer,
} from 'three/webgpu';
import { namedLoop } from '../materials/nodes/namedLoop';

/**
 * How the eye copes with glare and with the dark. Each place sets its own exposure; where the view is
 * brighter than `comfort` even so, as in a white-tiled pool hall under a skylight, the eye stops down,
 * though only part of the way (`give`), so a bright room still reads as bright. Where the view is darker
 * than `dusk`, as between a cave's lamps, it opens a little (`adjust`, no wider than `widest`), so the rock
 * comes out of the black while the place still reads as dark. It closes quickly and opens slowly, as eyes do.
 */
export const eyeConfig = {
    /** The brightness of the view, after the place's exposure, above which the eye begins to stop down. */
    comfort: 0.5,
    /** The share of the glare above comfort that the eye takes back: 0 none, 1 all of it. */
    give: 0.85,
    /** The furthest the eye stops down, as a factor on the light. */
    deepest: 0.3,
    /** The brightness of the view, after the place's exposure, below which the eye begins to open up. */
    dusk: 0.05,
    /** The share of the dark below dusk that the eye makes up, as a power: 0 none, 1 all of it. */
    adjust: 0.5,
    /** The furthest the eye opens, as a factor on the light. */
    widest: 1.8,
    /** How fast the eye follows a brighter view, and a darker one, per second. */
    closing: 2.5,
    opening: 0.7,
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
 * frame, and that texel scales the view. It meters the frame before, which the eye's easing hides.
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
     */
    stop(exposure: Node<'float'>): Node<'float'> {
        const seen = exp(textureLoad(this.adaptedTexel, ivec2(0, 0)).r).mul(exposure);
        const closed = max(pow(float(eyeConfig.comfort).div(seen), eyeConfig.give), eyeConfig.deepest);
        const opened = min(
            pow(float(eyeConfig.dusk).div(min(seen, eyeConfig.dusk)), eyeConfig.adjust),
            eyeConfig.widest,
        );
        return select(seen.greaterThan(eyeConfig.comfort), closed, opened);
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

    /** The logarithm of the view's mean luminance, eased from the last frame's at the eye's pace. */
    private adapting(): Node<'vec4'> {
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
            const previous = textureLoad(this.previousTexel, ivec2(int(0), int(0))).r;
            const rate = select(measured.greaterThan(previous), eyeConfig.closing, eyeConfig.opening);
            const blend = mix(float(1).sub(exp(rate.negate().mul(this.deltaTime))), float(1), this.first);
            return vec4(mix(previous, measured, blend), 0, 0, 1);
        })();
    }

    /** Meters `scene` and eases the eye towards it over `deltaTime` seconds. */
    update(renderer: WebGPURenderer, scene: Texture, deltaTime: number): void {
        if (this.meterMaterial.fragmentNode === null) {
            this.meterMaterial.fragmentNode = this.meterOf(scene);
            this.adaptMaterial.fragmentNode = this.adapting();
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
