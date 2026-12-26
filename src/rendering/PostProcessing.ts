import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import {
    all,
    clamp,
    convertToTexture,
    ivec2,
    max,
    pass,
    renderOutput,
    screenCoordinate,
    select,
    textureLoad,
    toneMappingExposure,
    vec4,
} from 'three/tsl';
import {
    FloatType,
    HalfFloatType,
    type Node,
    type PerspectiveCamera,
    RedFormat,
    RenderPipeline,
    type Scene,
    SRGBColorSpace,
    type Texture,
    type TextureNode,
    type UniformNode,
    type WebGPURenderer,
} from 'three/webgpu';
import { nodeOf } from '../materials/nodes/nodeOf';
import type { SharedUniforms } from '../materials/sharedUniforms';
import type { Vec3 } from '../types/geometry';
import { ambientOcclusion, kept } from './AmbientOcclusion';
import type { CloudNoise } from './CloudNoise';
import { CloudSea } from './CloudSea';
import { EyeAdaptation } from './EyeAdaptation';
import { createGradeUniforms, filmGrade } from './filmGrade';
import { lensBlur } from './LensBlur';
import type { QualityPreset } from './quality';
import type { ScenePass } from './ShaderWarmer';
import { SunShafts } from './SunShafts';
import { openWaterIn } from './sea/openWater';

/** `heat`, from 0 to 1, is how strongly the air shimmers over hot ground far off. */
/** `dread`, from 0 to 1, closes the dark in from the edges of the view and drains its colour. */
/** `blackout`, from 0 to 1, is how far everything has gone black. */
/** `shade` is the colour of the shadows in the places in view (`Atmosphere.grade.shade`). */
export type GradeSettings = {
    seconds: number;
    tint: Vec3;
    shade: Vec3;
    underwaterIntensity: number;
    heat: number;
    dread?: number;
    blackout?: number;
};

/**
 * The colour, or black where any channel is not a number. One NaN pixel left in the image would spread
 * through the blur of bloom, and of ambient occlusion, into black blocks. A comparison fails for NaN as
 * well as for infinity, and half floats top out at 65504.
 */
const finite = (colour: Node<'vec4'>) => select(all(colour.abs().lessThan(vec4(65504))), colour, vec4(0, 0, 0, 1));

/**
 * How strongly bloom adds its glare. BloomNode leaves out the factor of 3 UnrealBloomPass mixes its blurs by, so
 * this is that pass's 0.6 tripled.
 */
const bloomStrength = 1.8;

/**
 * The glare that bloom spreads: the light above `threshold`, eased in over `smoothWidth` either side as a
 * soft knee, so bright things glow without a hard edge where the glow begins.
 */
const glareOf = ({
    input,
    threshold,
    smoothWidth,
}: {
    input: Node<'vec4'>;
    threshold: UniformNode<'float'>;
    smoothWidth: UniformNode<'float'>;
}) => {
    const luminance = input.r.mul(0.2126).add(input.g.mul(0.7152)).add(input.b.mul(0.0722));
    const over = luminance.sub(threshold);
    const eased = clamp(over.add(smoothWidth), 0, smoothWidth.mul(2));
    const excess = max(over, eased.mul(eased).div(smoothWidth.mul(4)));
    return vec4(input.rgb.mul(excess.div(max(luminance, 1e-4))), 1);
};

/**
 * The first of the samples `depth` holds for each pixel, in a texture of its own. Every pass after the scene reads the
 * depth, some of them dozens of times a pixel, and among a pixel's four samples the numbers they want lie far apart.
 */
const firstSampleOf = (depth: TextureNode): TextureNode =>
    kept(vec4(textureLoad(depth, ivec2(screenCoordinate.xy)).r, 0, 0, 1), {
        type: FloatType,
        format: RedFormat,
        resolutionScale: 1,
    });

/**
 * HDR scene → ambient occlusion → the sea of cloud (`CloudSea`) → shafts of sun (`SunShafts`) → the eye stopping down against glare → bloom → tone mapping → the
 * lens blurring what is out of focus → film grade (soft focus, fringes, glow, fade, grain, dither).
 *
 * The scene is drawn once, multisampled as the quality asks, and every pass after it reads its colour
 * and depth. Ambient occlusion is ground-truth occlusion at half resolution, from normals found from that
 * depth rather than from a second drawing of the scene; glowing air and water write no depth, so it sees
 * through them as it should.
 */
export class PostProcessing {
    private readonly pipeline: RenderPipeline;
    private readonly eye = new EyeAdaptation();
    private readonly grade = createGradeUniforms();
    private readonly scenePass: ReturnType<typeof pass>;
    private readonly seenDepth: TextureNode;
    private occlusion: boolean;
    private readonly clouds: CloudSea;
    private readonly shafts: SunShafts;
    private lastSeconds: number | null = null;

    constructor(
        private readonly renderer: WebGPURenderer,
        scene: Scene,
        private readonly camera: PerspectiveCamera,
        quality: QualityPreset,
        private readonly shared: SharedUniforms,
        noise: CloudNoise,
    ) {
        this.scenePass = pass(scene, camera, { samples: quality.msaaSamples, type: HalfFloatType });
        const depth = this.scenePass.getTextureNode('depth');
        // WebGL hands the depth over with one sample a pixel already.
        const isSampledOften = quality.msaaSamples > 1 && 'isWebGPUBackend' in renderer.backend;
        this.seenDepth = isSampledOften ? firstSampleOf(depth) : depth;
        this.occlusion = quality.ambientOcclusion;
        this.clouds = new CloudSea(shared, quality.cloudSteps, noise);
        this.shafts = new SunShafts(shared, quality.shaftSteps);
        this.pipeline = new RenderPipeline(renderer);
        this.pipeline.outputColorTransform = false;
        this.pipeline.outputNode = this.chain();
    }

    private chain(): Node<'vec4'> {
        const drawn = this.scenePass.getTextureNode('output');
        const colour = finite(drawn);
        const depth = this.seenDepth;
        const shaded = this.occlusion
            ? vec4(colour.rgb.mul(ambientOcclusion(depth, this.camera, this.shared)), colour.a)
            : colour;
        const clouded = this.clouds.over(drawn, shaded, depth, this.camera);
        const lit = this.shafts.over(clouded, depth, this.camera);
        const adapted = vec4(lit.rgb.mul(this.eye.stop(nodeOf<'float'>(toneMappingExposure, 'the exposure'))), 1);
        const glare = bloom(adapted, bloomStrength, 0.6, 1.4);
        glare.smoothWidth.value = 0.6;
        glare.highPassFn = glareOf;
        const display = convertToTexture(
            renderOutput(vec4(adapted.rgb.add(glare.rgb), 1), this.renderer.toneMapping, SRGBColorSpace),
        );
        const waterIn = openWaterIn(this.shared, this.camera);
        const blurred = lensBlur(display, depth, this.camera, this.eye.nearness, waterIn);
        return filmGrade(display, depth, blurred, this.eye.nearness, this.camera, waterIn, this.grade);
    }

    /** The scene's own pass, for compiling shaders ahead of the frame (see `ShaderWarmer`). */
    get scene(): ScenePass {
        return { target: this.scenePass.renderTarget, camera: this.camera };
    }

    /** The depth of the frame last drawn, for whatever reads it after the frame (see `ContactShadows`). */
    get depth(): Texture {
        return this.seenDepth.value;
    }

    set ambientOcclusionVisible(visible: boolean) {
        if (visible === this.occlusion) return;

        this.occlusion = visible;
        this.pipeline.outputNode = this.chain();
        this.pipeline.needsUpdate = true;
    }

    render(settings: GradeSettings): void {
        const deltaTime = this.lastSeconds === null ? 0 : settings.seconds - this.lastSeconds;
        this.lastSeconds = settings.seconds;
        this.eye.update(this.renderer, this.scenePass.getTexture('output'), this.depth, this.camera, deltaTime);
        this.clouds.update();
        this.shafts.update();
        const { grade } = this;
        grade.seconds.value = settings.seconds;
        grade.tint.value.set(...settings.tint);
        grade.shade.value.set(...settings.shade);
        grade.underwater.value = settings.underwaterIntensity;
        grade.heat.value = settings.heat;
        grade.dread.value = settings.dread ?? 0;
        grade.blackout.value = settings.blackout ?? 0;
        this.pipeline.render();
    }
}
