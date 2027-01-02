import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import {
    convertToTexture,
    ivec2,
    pass,
    renderOutput,
    screenCoordinate,
    texture,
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
    type WebGPURenderer,
} from 'three/webgpu';
import { nodeOf } from '../materials/nodes/nodeOf';
import { watchWaterFrom } from '../materials/nodes/viewUnderWater';
import type { SharedUniforms } from '../materials/sharedUniforms';
import type { Vec3 } from '../types/geometry';
import { ambientOcclusion, finite, kept } from './AmbientOcclusion';
import { Arrivals } from './Arrivals';
import { BeneathWave, eyesight } from './BeneathWave';
import { glareRound } from './bloom';
import type { CloudNoise } from './CloudNoise';
import { CloudSea } from './CloudSea';
import { EyeAdaptation } from './EyeAdaptation';
import { createGradeUniforms, filmGrade } from './filmGrade';
import type { Haze } from './HazeGrid';
import { lensBlur, sharpLens } from './LensBlur';
import type { PictureSettings } from './picture';
import { type QualityPreset, samplesFor } from './quality';
import type { ScenePass } from './ShaderWarmer';
import { SunShafts } from './SunShafts';
import { openWaterIn } from './sea/openWater';

/** The passes that can be left out while the game goes on. */
type ChosenPasses = Pick<QualityPreset, 'ambientOcclusion'> & Pick<PictureSettings, 'blur' | 'edges'>;

/** `heat`, from 0 to 1, is how strongly the air shimmers over hot ground far off. */
/** `dread`, from 0 to 1, closes the dark in from the edges of the view and drains its colour. */
/** `blackout`, from 0 to 1, is how far everything has gone black. */
/** `shade` is the colour of the shadows in the places in view (`Atmosphere.grade.shade`). */
export type GradeSettings = {
    seconds: number;
    tint: Vec3;
    shade: Vec3;
    /** How much richer the colours are than the film has them, from 0 (`HourLight.vivid`). */
    vivid: number;
    underwaterIntensity: number;
    heat: number;
    /** How far the dreamer's eye bends the view (`DreamLens.ts`), 0 for not at all. */
    bend: number;
    dread?: number;
    blackout?: number;
    /** Set for someone the great wave has taken, or is about to: how long ago, less than 0 until it does (`BeneathWave.ts`). */
    under?: { seconds: number; pulse: number; isGentle: boolean };
    /** Counts all that came or went at a stroke since the walk began, and how many metres off the nearest of the last was. */
    changes: number;
    nearestChange: number;
    /** Whether it shows at once all the same, for something vast is on the move out there. */
    isAtOnce: boolean;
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
 * HDR scene → ambient occlusion → the sea of cloud (`CloudSea`) → shafts of sun (`SunShafts`) → the eye stopping down against glare → bloom → tone mapping →
 * smoother edges, where the scene is drawn in one sample a pixel → the lens blurring what is out of focus → film grade (soft focus, fringes, glow, fade, grain, dither).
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
    private readonly arrivals: Arrivals;
    private readonly under = new BeneathWave();
    private readonly scenePass: ReturnType<typeof pass>;
    /** The samples the scene is drawn in, which stay as they were when the dream opened. */
    private readonly samples: number;
    private readonly seenDepth: TextureNode;
    private passes: ChosenPasses;
    private readonly clouds: CloudSea;
    private readonly shafts: SunShafts;
    private lastSeconds: number | null = null;

    constructor(
        private readonly renderer: WebGPURenderer,
        scene: Scene,
        private readonly camera: PerspectiveCamera,
        quality: QualityPreset,
        { blur, edges }: Pick<PictureSettings, 'blur' | 'edges'>,
        private readonly shared: SharedUniforms,
        noise: CloudNoise,
        private readonly haze: Haze,
    ) {
        watchWaterFrom(camera);
        this.samples = samplesFor(quality, edges);
        this.scenePass = pass(scene, camera, { samples: this.samples, type: HalfFloatType });
        const depth = this.scenePass.getTextureNode('depth');
        // WebGL hands the depth over with one sample a pixel already.
        const isSampledOften = this.samples > 1 && 'isWebGPUBackend' in renderer.backend;
        this.seenDepth = isSampledOften ? firstSampleOf(depth) : depth;
        this.passes = { ambientOcclusion: quality.ambientOcclusion, blur, edges };
        this.arrivals = new Arrivals(renderer, camera);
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
        const shaded = this.passes.ambientOcclusion
            ? vec4(colour.rgb.mul(ambientOcclusion(depth, drawn, this.camera, this.shared)), colour.a)
            : colour;
        const clouded = this.clouds.over(drawn, shaded, depth, this.camera);
        const lit = this.shafts.over(clouded, depth, this.camera);
        const adapted = vec4(
            lit.rgb.mul(this.eye.stop(nodeOf<'float'>(toneMappingExposure, 'the exposure'), this.shared.u_summer)),
            1,
        );
        const toned = convertToTexture(
            renderOutput(
                vec4(adapted.rgb.add(glareRound(adapted, this.renderer).rgb), 1),
                this.renderer.toneMapping,
                SRGBColorSpace,
            ),
        );
        const isStepped = this.samples < 2 && this.passes.edges !== 'off';
        const display = isStepped ? convertToTexture(fxaa(toned)) : toned;
        const { arrivals, grade } = this;
        const waterIn = openWaterIn(this.shared, this.camera);
        const focus = this.passes.blur ? this.eye.nearness : undefined;
        const blurred = focus
            ? lensBlur(this.renderer, display, depth, this.camera, focus, waterIn, arrivals)
            : sharpLens(this.renderer, display, depth, arrivals);
        return filmGrade(
            display,
            depth,
            blurred,
            focus,
            this.camera,
            waterIn,
            arrivals,
            grade,
            texture(this.under.picture),
        );
    }

    /** The scene's own pass, for compiling shaders ahead of the frame (see `ShaderWarmer`). */
    get scene(): ScenePass {
        return { target: this.scenePass.renderTarget, camera: this.camera };
    }

    /** The depth of the frame last drawn, for whatever reads it after the frame (see `ContactShadows`). */
    get depth(): Texture {
        return this.seenDepth.value;
    }

    /** Draws with these passes from the next frame on. */
    choose(passes: ChosenPasses): void {
        const { ambientOcclusion, blur, edges } = this.passes;
        if (passes.ambientOcclusion === ambientOcclusion && passes.blur === blur && passes.edges === edges) return;

        this.passes = passes;
        this.pipeline.outputNode = this.chain();
        this.pipeline.needsUpdate = true;
    }

    render(settings: GradeSettings): void {
        const deltaTime = this.lastSeconds === null ? 0 : settings.seconds - this.lastSeconds;
        this.lastSeconds = settings.seconds;
        this.arrivals.update(settings.changes, settings.nearestChange, deltaTime, settings.isAtOnce);
        this.eye.update(this.renderer, this.scenePass.getTexture('output'), this.depth, this.camera, deltaTime);
        this.clouds.update();
        this.shafts.update();
        const { grade } = this;
        grade.seconds.value = settings.seconds;
        grade.tint.value.set(...settings.tint);
        grade.shade.value.set(...settings.shade);
        grade.vivid.value = settings.vivid;
        grade.underwater.value = settings.underwaterIntensity;
        grade.heat.value = settings.heat;
        grade.bend.value = settings.bend;
        grade.dread.value = settings.dread ?? 0;
        grade.blackout.value = settings.blackout ?? 0;
        this.goUnder(settings, deltaTime);
        this.haze.during(this.camera, () => this.pipeline.render());
    }

    /** Draws what someone under the great wave sees, for the grade to show instead of the place. */
    private goUnder({ under }: GradeSettings, deltaTime: number): void {
        const { grade, renderer, under: water } = this;
        grade.under.value = Math.max(0, under?.seconds ?? 0);
        if (!under) return;

        water.prepare(renderer);
        if (under.seconds <= 0) return;

        const { rim, left } = eyesight(under.seconds);
        grade.rim.value = rim;
        grade.left.value = left;
        grade.pulse.value = under.pulse;
        water.update(deltaTime, under.seconds, under.isGentle);
        water.draw(renderer, renderer.domElement.width, renderer.domElement.height);
    }
}
