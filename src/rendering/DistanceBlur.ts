import {
    type DepthTexture,
    HalfFloatType,
    LinearFilter,
    NoBlending,
    type PerspectiveCamera,
    ShaderMaterial,
    type Texture,
    Vector2,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { worldConfig } from '../design/worldConfig';
import fullscreenVertex from './glsl/fullscreen.vert.glsl?raw';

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
    spreadTexels: 2.5,
} as const;

/** The blurred copy is drawn at this fraction of the screen's width and height. */
const reduction = 4;

/** Rounds of the separable blur, each one across and then down. */
const rounds = 3;

/**
 * A quarter-size copy of the view, each pixel weighted by how far off it is, and the weights in alpha.
 * Near things so never smear into the far ones round them.
 */
const reduceFragment = `
#include <packing>
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 u_sourceTexel;
uniform float u_cameraNear;
uniform float u_cameraFar;
uniform float u_start;
uniform float u_end;
varying vec2 v_uv;

float farness(vec2 uv) {
    float depth = texture2D(tDepth, uv).r;
    if (depth >= 1.0) return 1.0;
    return smoothstep(u_start, u_end, -perspectiveDepthToViewZ(depth, u_cameraNear, u_cameraFar));
}

void main() {
    vec4 sum = vec4(0.0);
    for (int j = 0; j < 2; j++) {
        for (int i = 0; i < 2; i++) {
            // Each bilinear tap averages a 2×2 block of the source, so four cover the 4×4 this texel stands for.
            vec2 uv = v_uv + (vec2(float(i), float(j)) - 0.5) * 2.0 * u_sourceTexel;
            float weight = farness(uv);
            sum += vec4(texture2D(tDiffuse, uv).rgb * weight, weight);
        }
    }
    gl_FragColor = sum * 0.25;
}`;

/** A nine-tap Gaussian along `u_step`, weights and colour alike. */
const blurFragment = `
uniform sampler2D tSource;
uniform vec2 u_step;
varying vec2 v_uv;
const float weights[5] = float[](0.2270270270, 0.1945945946, 0.1216216216, 0.0540540541, 0.0162162162);

void main() {
    vec4 sum = texture2D(tSource, v_uv) * weights[0];
    for (int i = 1; i < 5; i++) {
        vec2 offset = u_step * float(i);
        sum += (texture2D(tSource, v_uv + offset) + texture2D(tSource, v_uv - offset)) * weights[i];
    }
    gl_FragColor = sum;
}`;

const quadMaterial = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
    new ShaderMaterial({
        uniforms,
        vertexShader: fullscreenVertex,
        fragmentShader,
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
    });

const reducedTarget = () =>
    new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
    });

const reducedSize = (pixels: number) => Math.max(1, Math.ceil(pixels / reduction));

/**
 * Blurs what is far from the eye into a soft, dreamlike haze, cheaply: a quarter-size copy of the far
 * part of the view, blurred, which the film grade mixes in by each pixel's distance (see
 * {@link distanceBlurConfig}). It leaves the view itself untouched.
 */
export class DistanceBlurPass extends Pass {
    private readonly targets = [reducedTarget(), reducedTarget()] as const;
    private readonly reduceMaterial: ShaderMaterial;
    private readonly blurMaterial = quadMaterial(blurFragment, {
        tSource: { value: null },
        u_step: { value: new Vector2() },
    });
    private readonly reduce: FullScreenQuad;
    private readonly blur = new FullScreenQuad(this.blurMaterial);

    constructor(
        private readonly camera: PerspectiveCamera,
        sceneDepth: DepthTexture,
    ) {
        super();
        this.needsSwap = false;
        this.reduceMaterial = quadMaterial(reduceFragment, {
            tDiffuse: { value: null },
            tDepth: { value: sceneDepth },
            u_sourceTexel: { value: new Vector2() },
            u_cameraNear: { value: camera.near },
            u_cameraFar: { value: camera.far },
            u_start: { value: distanceBlurConfig.start },
            u_end: { value: distanceBlurConfig.end },
        });
        this.reduce = new FullScreenQuad(this.reduceMaterial);
    }

    /** The blurred far view: colour weighted by farness in rgb, the weight in alpha. */
    get texture(): Texture {
        return this.targets[0].texture;
    }

    override setSize(width: number, height: number): void {
        for (const target of this.targets) target.setSize(reducedSize(width), reducedSize(height));
        this.reduceMaterial.uniforms.u_sourceTexel.value.set(1 / width, 1 / height);
    }

    override render(renderer: WebGLRenderer, _writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void {
        const reduce = this.reduceMaterial.uniforms;
        reduce.tDiffuse.value = readBuffer.texture;
        reduce.u_cameraNear.value = this.camera.near;
        reduce.u_cameraFar.value = this.camera.far;
        const [first, second] = this.targets;
        renderer.setRenderTarget(first);
        this.reduce.render(renderer);
        const blur = this.blurMaterial.uniforms;
        const spread = distanceBlurConfig.spreadTexels;
        for (let round = 0; round < rounds; round++) {
            for (const [source, target, x, y] of [
                [first, second, 1, 0],
                [second, first, 0, 1],
            ] as const) {
                blur.tSource.value = source.texture;
                blur.u_step.value.set((x * spread) / source.width, (y * spread) / source.height);
                renderer.setRenderTarget(target);
                this.blur.render(renderer);
            }
        }
    }

    override dispose(): void {
        for (const target of this.targets) target.dispose();
        this.reduce.dispose();
        this.blur.dispose();
        this.reduceMaterial.dispose();
        this.blurMaterial.dispose();
    }
}
