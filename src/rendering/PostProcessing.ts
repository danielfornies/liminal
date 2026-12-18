import {
    HalfFloatType,
    type PerspectiveCamera,
    type Scene,
    Vector2,
    Vector3,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Vec3 } from '../types/geometry';
import fullscreenVertex from './glsl/fullscreen.vert.glsl?raw';
import gradeFragment from './glsl/grade.frag.glsl?raw';
import type { QualityPreset } from './quality';

export type GradeSettings = { seconds: number; tint: Vec3; underwaterIntensity: number };

/** Shows or hides one camera layer between passes, rendering nothing itself. */
class LayerPass extends Pass {
    constructor(
        private readonly camera: PerspectiveCamera,
        private readonly layer: number,
        private readonly visible: boolean,
    ) {
        super();
        this.needsSwap = false;
    }

    override render(): void {
        if (this.visible) this.camera.layers.enable(this.layer);
        else this.camera.layers.disable(this.layer);
    }
}

/** HDR scene → ambient occlusion → bloom → tone mapping → film grade (aberration, vignette, grain). */
export class PostProcessing {
    private readonly composer: EffectComposer;
    private readonly ambientOcclusion: GTAOPass;
    private readonly grade: ShaderPass;

    /** `airLayer` holds glowing air, which ambient occlusion leaves out. */
    constructor(
        renderer: WebGLRenderer,
        scene: Scene,
        camera: PerspectiveCamera,
        quality: QualityPreset,
        airLayer: number,
    ) {
        const size = renderer.getDrawingBufferSize(new Vector2());
        const target = new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, samples: quality.msaaSamples });
        this.composer = new EffectComposer(renderer, target);
        this.composer.addPass(new RenderPass(scene, camera));
        this.ambientOcclusion = new GTAOPass(scene, camera, size.x, size.y);
        this.ambientOcclusion.updateGtaoMaterial({
            radius: 0.7,
            distanceExponent: 1.6,
            thickness: 1.2,
            scale: 1.1,
            samples: 16,
        });
        this.ambientOcclusion.updatePdMaterial({
            lumaPhi: 10,
            depthPhi: 2,
            normalPhi: 3,
            radius: 6,
            rings: 2,
            samples: 16,
        });
        this.ambientOcclusion.enabled = quality.ambientOcclusion;
        this.composer.addPass(new LayerPass(camera, airLayer, false));
        this.composer.addPass(this.ambientOcclusion);
        this.composer.addPass(new LayerPass(camera, airLayer, true));
        this.composer.addPass(new UnrealBloomPass(new Vector2(size.x / 2, size.y / 2), 0.55, 0.7, 1.05));
        this.composer.addPass(new OutputPass());
        this.grade = new ShaderPass({
            uniforms: {
                tDiffuse: { value: null },
                u_time: { value: 0 },
                u_resolution: { value: new Vector2(size.x, size.y) },
                u_tint: { value: new Vector3(1, 1, 1) },
                u_grainIntensity: { value: 0.035 },
                u_vignetteIntensity: { value: 0.55 },
                u_aberrationIntensity: { value: 0.012 },
                u_underwaterIntensity: { value: 0 },
            },
            vertexShader: fullscreenVertex,
            fragmentShader: gradeFragment,
        });
        this.composer.addPass(this.grade);
    }

    set ambientOcclusionVisible(visible: boolean) {
        this.ambientOcclusion.enabled = visible;
    }

    setSize(width: number, height: number, pixelRatio: number): void {
        this.composer.setPixelRatio(pixelRatio);
        this.composer.setSize(width, height);
        this.grade.uniforms.u_resolution.value.set(width * pixelRatio, height * pixelRatio);
    }

    render(settings: GradeSettings): void {
        const { uniforms } = this.grade;
        uniforms.u_time.value = settings.seconds;
        uniforms.u_tint.value.set(...settings.tint);
        uniforms.u_underwaterIntensity.value = settings.underwaterIntensity;
        this.composer.render();
    }
}
