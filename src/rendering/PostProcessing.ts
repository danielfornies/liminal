import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import {
    all,
    clamp,
    convertToTexture,
    getNormalFromDepth,
    max,
    pass,
    renderOutput,
    rtt,
    select,
    toneMappingExposure,
    uniform,
    uv,
    vec4,
} from 'three/tsl';
import {
    type DepthTexture,
    HalfFloatType,
    type Node,
    type PerspectiveCamera,
    RenderPipeline,
    type Scene,
    SRGBColorSpace,
    type UniformNode,
    type WebGPURenderer,
} from 'three/webgpu';
import { nodeOf } from '../materials/nodes/nodeOf';
import type { SharedUniforms } from '../materials/sharedUniforms';
import type { Vec3 } from '../types/geometry';
import { CloudSea } from './CloudSea';
import { distanceBlur } from './DistanceBlur';
import { EyeAdaptation } from './EyeAdaptation';
import { createGradeUniforms, filmGrade } from './filmGrade';
import type { QualityPreset } from './quality';
import type { ScenePass } from './ShaderWarmer';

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
 * HDR scene → ambient occlusion → the sea of cloud (`CloudSea`) → the eye stopping down against glare → bloom → tone mapping → the
 * distance blurred → film grade (soft focus, fringes, distance haze, glow, fade, grain, dither).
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
    private occlusion: boolean;
    private readonly clouds: CloudSea;
    private lastSeconds: number | null = null;

    constructor(
        private readonly renderer: WebGPURenderer,
        scene: Scene,
        private readonly camera: PerspectiveCamera,
        quality: QualityPreset,
        shared: SharedUniforms,
    ) {
        this.scenePass = pass(scene, camera, { samples: quality.msaaSamples, type: HalfFloatType });
        this.occlusion = quality.ambientOcclusion;
        this.clouds = new CloudSea(shared, quality.cloudSteps);
        this.pipeline = new RenderPipeline(renderer);
        this.pipeline.outputColorTransform = false;
        this.pipeline.outputNode = this.chain();
    }

    private chain(): Node<'vec4'> {
        const drawn = this.scenePass.getTextureNode('output');
        const colour = finite(drawn);
        const depth = this.scenePass.getTextureNode('depth');
        const lit = this.clouds.over(drawn, this.occlusion ? this.occluded(colour) : colour, depth, this.camera);
        const adapted = vec4(lit.rgb.mul(this.eye.stop(nodeOf<'float'>(toneMappingExposure, 'the exposure'))), 1);
        const glare = bloom(adapted, bloomStrength, 0.6, 1.4);
        glare.smoothWidth.value = 0.6;
        glare.highPassFn = glareOf;
        const display = convertToTexture(
            renderOutput(vec4(adapted.rgb.add(glare.rgb), 1), this.renderer.toneMapping, SRGBColorSpace),
        );
        const distant = distanceBlur(display, depth, this.camera);
        return filmGrade(display, depth, distant, this.camera, this.grade);
    }

    /** The view darkened by ambient occlusion, worked out at half resolution and denoised. */
    private occluded(colour: Node<'vec4'>): Node<'vec4'> {
        const depth = this.scenePass.getTextureNode('depth');
        const normals = rtt(getNormalFromDepth(uv(), depth, uniform(this.camera.projectionMatrixInverse)), null, null, {
            resolutionScale: 0.5,
            type: HalfFloatType,
        });
        const occlusion = ao(depth, normals, this.camera);
        occlusion.resolutionScale = 0.5;
        occlusion.radius.value = 0.7;
        occlusion.thickness.value = 1.2;
        occlusion.scale.value = 1.1;
        occlusion.samples.value = 12;
        const denoised = denoise(occlusion.getTextureNode(), depth, normals, this.camera);
        denoised.lumaPhi.value = 10;
        denoised.depthPhi.value = 2;
        denoised.normalPhi.value = 3;
        denoised.radius.value = 6;
        // Denoised at the occlusion's own half resolution, not once for every pixel of the picture.
        const halved = rtt(nodeOf<'vec4'>(denoised, 'the denoised occlusion'), null, null, {
            resolutionScale: 0.5,
            type: HalfFloatType,
        });
        return vec4(colour.rgb.mul(halved.r), colour.a);
    }

    /** The scene's own pass, for compiling shaders ahead of the frame (see `ShaderWarmer`). */
    get scene(): ScenePass {
        return { target: this.scenePass.renderTarget, camera: this.camera };
    }

    /** The depth of the frame last drawn, for whatever reads it after the frame (see `ContactShadows`). */
    get depth(): DepthTexture {
        const { depthTexture } = this.scenePass.renderTarget;
        if (!depthTexture) throw new Error('The scene pass draws no depth');
        return depthTexture;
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
        this.eye.update(this.renderer, this.scenePass.getTexture('output'), deltaTime);
        this.clouds.update();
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
