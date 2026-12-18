import {
    HalfFloatType,
    NoBlending,
    type PerspectiveCamera,
    type Scene,
    ShaderMaterial,
    UniformsUtils,
    Vector2,
    Vector3,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import type { Vec3 } from '../types/geometry';
import fullscreenVertex from './glsl/fullscreen.vert.glsl?raw';
import gradeFragment from './glsl/grade.frag.glsl?raw';
import type { QualityPreset } from './quality';

export type GradeSettings = { seconds: number; tint: Vec3; underwaterIntensity: number };

/** Runs a change of renderer or camera state between passes, rendering nothing itself. */
class StatePass extends Pass {
    constructor(private readonly apply: () => void) {
        super();
        this.needsSwap = false;
    }

    override render(): void {
        this.apply();
    }
}

/**
 * Whether every channel is a number, read from the bits so no compiler can assume it away. One NaN pixel
 * left in the image would spread through the blur of bloom, and of ambient occlusion, into black blocks.
 */
const finiteGlsl = `
bool isFinite(vec4 value) {
    return all(notEqual(floatBitsToUint(value) & 0x7f800000u, uvec4(0x7f800000u)));
}`;

/**
 * Renders the scene into a target of its own, multisampled as the quality asks, then copies it into the
 * composer's buffer, blacking out any pixel that is not a number. Only the scene has edges to smooth, so
 * the full-screen passes after it work on plain targets and skip a multisample resolve each.
 */
class ScenePass extends Pass {
    private readonly target: WebGLRenderTarget;
    private readonly copy = new FullScreenQuad(
        new ShaderMaterial({
            uniforms: UniformsUtils.clone(CopyShader.uniforms),
            vertexShader: CopyShader.vertexShader,
            fragmentShader: `
uniform sampler2D tDiffuse;
varying vec2 vUv;
${finiteGlsl}
void main() {
    vec4 texel = texture2D(tDiffuse, vUv);
    gl_FragColor = isFinite(texel) ? texel : vec4(0.0, 0.0, 0.0, 1.0);
}`,
            blending: NoBlending,
            depthTest: false,
            depthWrite: false,
        }),
    );

    constructor(
        private readonly scene: Scene,
        private readonly camera: PerspectiveCamera,
        size: Vector2,
        samples: number,
    ) {
        super();
        this.needsSwap = false;
        this.target = new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, samples });
        (this.copy.material as ShaderMaterial).uniforms.tDiffuse.value = this.target.texture;
    }

    override setSize(width: number, height: number): void {
        this.target.setSize(width, height);
    }

    override render(renderer: WebGLRenderer, _writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void {
        renderer.setRenderTarget(this.target);
        renderer.clear();
        renderer.render(this.scene, this.camera);
        renderer.setRenderTarget(readBuffer);
        this.copy.render(renderer);
    }
}

/** Ambient occlusion is worked out at half the screen's resolution and blended in at full. */
const occlusionSize = (pixels: number) => Math.max(1, Math.ceil(pixels / 2));

/**
 * Ground-truth ambient occlusion at half resolution, darkening the image in place. three.js's pass copies
 * the whole image to the other buffer before darkening that copy; multiplying the occlusion straight into
 * the image gives the same picture without the copy. Occlusion that is not a number leaves the pixel alone.
 */
class AmbientOcclusionPass extends GTAOPass {
    private readonly blend = new FullScreenQuad(this.blendMaterial);

    constructor(scene: Scene, camera: PerspectiveCamera, width: number, height: number) {
        super(scene, camera, occlusionSize(width), occlusionSize(height));
        this.output = GTAOPass.OUTPUT.Off;
        this.needsSwap = false;
        this.blendMaterial.fragmentShader = `
uniform float intensity;
uniform sampler2D tDiffuse;
varying vec2 vUv;
${finiteGlsl}
void main() {
    vec4 texel = texture2D(tDiffuse, vUv);
    if (!isFinite(texel)) texel = vec4(1.0);
    gl_FragColor = vec4(mix(vec3(1.0), texel.rgb, intensity), texel.a);
}`;
        this.blendMaterial.needsUpdate = true;
    }

    override setSize(width: number, height: number): void {
        super.setSize(occlusionSize(width), occlusionSize(height));
    }

    override render(
        renderer: WebGLRenderer,
        writeBuffer: WebGLRenderTarget,
        readBuffer: WebGLRenderTarget,
        deltaTime: number,
        maskActive: boolean,
    ): void {
        super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
        this.blendMaterial.uniforms.intensity.value = this.blendIntensity;
        this.blendMaterial.uniforms.tDiffuse.value = this.pdRenderTarget.texture;
        const autoClear = renderer.autoClear;
        renderer.autoClear = false;
        renderer.setRenderTarget(readBuffer);
        this.blend.render(renderer);
        renderer.autoClear = autoClear;
    }
}

/** HDR scene → ambient occlusion → bloom → tone mapping → film grade (aberration, vignette, grain). */
export class PostProcessing {
    private readonly composer: EffectComposer;
    private readonly ambientOcclusion: AmbientOcclusionPass;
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
        this.composer = new EffectComposer(renderer, new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType }));
        this.composer.addPass(new ScenePass(scene, camera, size, quality.msaaSamples));
        // Every render call redraws the shadow maps; the scene above has drawn this frame's, so the
        // ambient occlusion pass, which renders the scene again, reuses them.
        this.composer.addPass(new StatePass(() => (renderer.shadowMap.autoUpdate = false)));
        this.ambientOcclusion = new AmbientOcclusionPass(scene, camera, size.x, size.y);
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
        this.composer.addPass(new StatePass(() => camera.layers.disable(airLayer)));
        this.composer.addPass(this.ambientOcclusion);
        this.composer.addPass(new StatePass(() => camera.layers.enable(airLayer)));
        this.composer.addPass(new StatePass(() => (renderer.shadowMap.autoUpdate = true)));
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
