import {
    DepthTexture,
    HalfFloatType,
    NearestFilter,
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
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import type { Vec3 } from '../types/geometry';
import { DistanceBlurPass, distanceBlurConfig } from './DistanceBlur';
import { EyeAdaptationPass, GlareBloomPass } from './EyeAdaptation';
import fullscreenVertex from './glsl/fullscreen.vert.glsl?raw';
import gradeFragment from './glsl/grade.frag.glsl?raw';
import type { QualityPreset } from './quality';

/** `heat`, from 0 to 1, is how strongly the air shimmers over hot ground far off. */
/** `dread`, from 0 to 1, closes the dark in from the edges of the view and drains its colour. */
/** `shade` is the colour of the shadows in the places in view (`Atmosphere.grade.shade`). */
export type GradeSettings = {
    seconds: number;
    tint: Vec3;
    shade: Vec3;
    underwaterIntensity: number;
    heat: number;
    dread?: number;
};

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
 * the full-screen passes after it work on plain targets and skip a multisample resolve each. Its depth is
 * kept, for ambient occlusion to follow the edges of what is in front.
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
        this.target = new WebGLRenderTarget(size.x, size.y, {
            type: HalfFloatType,
            samples,
            depthTexture: new DepthTexture(size.x, size.y),
        });
        (this.copy.material as ShaderMaterial).uniforms.tDiffuse.value = this.target.texture;
    }

    /** The scene's depth, at full resolution. */
    get depth(): DepthTexture {
        return this.target.depthTexture as DepthTexture;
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
 * Brings half-resolution occlusion up to full resolution, following edges: each pixel blends the four
 * nearest occlusion samples by how close they sit, as plain bilinear filtering would, but only as far as
 * each was worked out at the pixel's own depth: the depth the occlusion read, at the middle of its texel. Occlusion of a wall behind a column so never darkens the
 * column's edge. Where no sample is at the pixel's depth, as along a thin rail, the nearest in depth
 * stands in. Occlusion that is not a number leaves the pixel alone.
 */
const upsampleFragment = `
#include <packing>
uniform float intensity;
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 occlusionSize;
uniform float cameraNear;
uniform float cameraFar;
varying vec2 vUv;
${finiteGlsl}

float viewDistance(float depth) {
    return -perspectiveDepthToViewZ(depth, cameraNear, cameraFar);
}

void main() {
    float here = viewDistance(texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r);
    vec2 position = vUv * occlusionSize - 0.5;
    vec2 base = floor(position);
    vec2 fraction = position - base;
    ivec2 last = ivec2(occlusionSize) - 1;
    vec4 sum = vec4(0.0);
    float total = 0.0;
    vec4 nearest = vec4(1.0);
    float nearestGap = 1e9;
    for (int j = 0; j < 2; j++) {
        for (int i = 0; i < 2; i++) {
            ivec2 texel = clamp(ivec2(base) + ivec2(i, j), ivec2(0), last);
            vec4 occlusion = texelFetch(tDiffuse, texel, 0);
            // How far apart in depth, as a share of the distance: 2% already counts as another surface.
            float sampled = textureLod(tDepth, (vec2(texel) + 0.5) / occlusionSize, 0.0).r;
            float gap = abs(viewDistance(sampled) - here) / max(here, 1e-3);
            float bilinear = (i == 0 ? 1.0 - fraction.x : fraction.x) * (j == 0 ? 1.0 - fraction.y : fraction.y);
            float weight = bilinear * exp(-gap * gap * 2500.0);
            sum += occlusion * weight;
            total += weight;
            if (gap < nearestGap) {
                nearestGap = gap;
                nearest = occlusion;
            }
        }
    }
    vec4 texel = total > 1e-4 ? sum / total : nearest;
    if (!isFinite(texel)) texel = vec4(1.0);
    gl_FragColor = vec4(mix(vec3(1.0), texel.rgb, intensity), texel.a);
}`;

/**
 * A view-space normal for each occlusion texel, found from the scene's full-resolution depth as three.js's
 * occlusion shader finds it, taking along each axis the neighbour that lies on the same surface. Worked out
 * once here, it is read back with a single fetch by the occlusion and by every tap of its denoise, which
 * would otherwise each work it out again.
 */
const normalFragment = `
#include <packing>
uniform sampler2D tDepth;
uniform mat4 cameraProjectionMatrixInverse;
varying vec2 vUv;

vec3 viewPosition(vec2 uv, float depth) {
    vec4 view = cameraProjectionMatrixInverse * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
    return view.xyz / view.w;
}

float depthAt(ivec2 texel, ivec2 last) {
    return texelFetch(tDepth, clamp(texel, ivec2(0), last), 0).r;
}

void main() {
    vec2 size = vec2(textureSize(tDepth, 0));
    ivec2 last = ivec2(size) - 1;
    ivec2 p = ivec2(vUv * size);
    float c0 = depthAt(p, last);
    float l2 = depthAt(p - ivec2(2, 0), last);
    float l1 = depthAt(p - ivec2(1, 0), last);
    float r1 = depthAt(p + ivec2(1, 0), last);
    float r2 = depthAt(p + ivec2(2, 0), last);
    float b2 = depthAt(p - ivec2(0, 2), last);
    float b1 = depthAt(p - ivec2(0, 1), last);
    float t1 = depthAt(p + ivec2(0, 1), last);
    float t2 = depthAt(p + ivec2(0, 2), last);
    vec2 step = 1.0 / size;
    vec3 centre = viewPosition(vUv, c0);
    vec3 dx = abs(2.0 * l1 - l2 - c0) < abs(2.0 * r1 - r2 - c0)
        ? centre - viewPosition(vUv - vec2(step.x, 0.0), l1)
        : viewPosition(vUv + vec2(step.x, 0.0), r1) - centre;
    vec3 dy = abs(2.0 * b1 - b2 - c0) < abs(2.0 * t1 - t2 - c0)
        ? centre - viewPosition(vUv - vec2(0.0, step.y), b1)
        : viewPosition(vUv + vec2(0.0, step.y), t1) - centre;
    vec3 normal = normalize(cross(dx, dy));
    gl_FragColor = vec4(packNormalToRGB(all(equal(normal, normal)) ? normal : vec3(0.0, 0.0, 1.0)), 1.0);
}`;

/**
 * Ground-truth ambient occlusion at half resolution, darkening the image in place through an edge-aware
 * upsample (see {@link upsampleFragment}). three.js's pass copies the whole image to the other buffer
 * before darkening that copy; multiplying the occlusion straight into the image gives the same picture
 * without the copy. It reads the scene's own depth, finding normals from it, rather than drawing the whole
 * scene over again for depth and normals of its own (see {@link normalFragment}). Glowing air and water write no depth, so it sees
 * through them as it should.
 */
class AmbientOcclusionPass extends GTAOPass {
    private readonly blend = new FullScreenQuad(this.blendMaterial);
    private readonly normals = new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        depthBuffer: false,
    });
    private readonly findNormals: FullScreenQuad;

    /** @param sceneDepth The full-resolution depth of the image being darkened. */
    constructor(
        scene: Scene,
        private readonly view: PerspectiveCamera,
        width: number,
        height: number,
        sceneDepth: DepthTexture,
    ) {
        super(scene, view, occlusionSize(width), occlusionSize(height), { depthTexture: sceneDepth });
        this.output = GTAOPass.OUTPUT.Off;
        this.needsSwap = false;
        this.normals.setSize(occlusionSize(width), occlusionSize(height));
        this.setGBuffer(sceneDepth, this.normals.texture);
        this.findNormals = new FullScreenQuad(
            new ShaderMaterial({
                uniforms: {
                    tDepth: { value: sceneDepth },
                    cameraProjectionMatrixInverse: { value: view.projectionMatrixInverse },
                },
                vertexShader: CopyShader.vertexShader,
                fragmentShader: normalFragment,
                blending: NoBlending,
                depthTest: false,
                depthWrite: false,
            }),
        );
        Object.assign(this.blendMaterial.uniforms, {
            tDepth: { value: sceneDepth },
            occlusionSize: { value: new Vector2() },
            cameraNear: { value: view.near },
            cameraFar: { value: view.far },
        });
        this.blendMaterial.fragmentShader = upsampleFragment;
        this.blendMaterial.needsUpdate = true;
    }

    override setSize(width: number, height: number): void {
        super.setSize(occlusionSize(width), occlusionSize(height));
        this.normals.setSize(occlusionSize(width), occlusionSize(height));
    }

    override render(
        renderer: WebGLRenderer,
        writeBuffer: WebGLRenderTarget,
        readBuffer: WebGLRenderTarget,
        deltaTime: number,
        maskActive: boolean,
    ): void {
        renderer.setRenderTarget(this.normals);
        this.findNormals.render(renderer);
        super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
        const { uniforms } = this.blendMaterial;
        uniforms.intensity.value = this.blendIntensity;
        uniforms.tDiffuse.value = this.pdRenderTarget.texture;
        uniforms.occlusionSize.value.set(this.pdRenderTarget.width, this.pdRenderTarget.height);
        uniforms.cameraNear.value = this.view.near;
        uniforms.cameraFar.value = this.view.far;
        const autoClear = renderer.autoClear;
        renderer.autoClear = false;
        renderer.setRenderTarget(readBuffer);
        this.blend.render(renderer);
        renderer.autoClear = autoClear;
    }
}

/**
 * The look laid over every frame: a soft lens with faint colour fringes, warm halation round bright
 * things, a faded print with lifted blacks, light film grain, colour a little softer than brightness as
 * on tape, and colour posterised to 15 bits through an ordered dither, so the world reads as a
 * half-remembered photograph rather than a clean render.
 */
const dream = {
    u_softness: { value: 0.4 },
    u_glow: { value: 0.18 },
    u_fade: { value: 0.55 },
    u_levels: { value: 32 },
    u_chromaBleed: { value: 0.6 },
};

/**
 * HDR scene → ambient occlusion → the eye stopping down against glare → bloom → tone mapping → the
 * distance blurred → film grade (soft focus, fringes, distance haze, glow, fade, grain, dither).
 */
export class PostProcessing {
    private readonly composer: EffectComposer;
    private readonly ambientOcclusion: AmbientOcclusionPass;
    private readonly grade: ShaderPass;

    constructor(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, quality: QualityPreset) {
        const size = renderer.getDrawingBufferSize(new Vector2());
        this.composer = new EffectComposer(renderer, new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType }));
        const scenePass = new ScenePass(scene, camera, size, quality.msaaSamples);
        this.composer.addPass(scenePass);
        this.ambientOcclusion = new AmbientOcclusionPass(scene, camera, size.x, size.y, scenePass.depth);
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
        this.composer.addPass(this.ambientOcclusion);
        this.composer.addPass(new EyeAdaptationPass());
        this.composer.addPass(new GlareBloomPass(new Vector2(size.x / 2, size.y / 2), 0.6, 0.6, 1.4, 0.6));
        this.composer.addPass(new OutputPass());
        const distanceBlur = new DistanceBlurPass(camera, scenePass.depth);
        this.composer.addPass(distanceBlur);
        this.grade = new ShaderPass({
            uniforms: {
                tDiffuse: { value: null },
                u_time: { value: 0 },
                u_resolution: { value: new Vector2(size.x, size.y) },
                u_tint: { value: new Vector3(1, 1, 1) },
                u_shade: { value: new Vector3(1, 1, 1) },
                u_grainIntensity: { value: 0.02 },
                u_vignetteIntensity: { value: 0.55 },
                u_aberrationIntensity: { value: 0.01 },
                u_underwaterIntensity: { value: 0 },
                u_heat: { value: 0 },
                u_dread: { value: 0 },
                tDepth: { value: null },
                u_cameraNear: { value: camera.near },
                u_cameraFar: { value: camera.far },
                tDistance: { value: null },
                u_distanceStart: { value: distanceBlurConfig.start },
                u_distanceEnd: { value: distanceBlurConfig.end },
                u_distanceStrength: { value: distanceBlurConfig.strength },
                ...dream,
            },
            vertexShader: fullscreenVertex,
            fragmentShader: gradeFragment,
        });
        // Set after the pass clones its uniforms: a render target's texture cannot be cloned.
        this.grade.uniforms.tDepth.value = scenePass.depth;
        this.grade.uniforms.tDistance.value = distanceBlur.texture;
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
        uniforms.u_shade.value.set(...settings.shade);
        uniforms.u_underwaterIntensity.value = settings.underwaterIntensity;
        uniforms.u_heat.value = settings.heat;
        uniforms.u_dread.value = settings.dread ?? 0;
        this.composer.render();
    }
}
