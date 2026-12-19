import {
    HalfFloatType,
    NearestFilter,
    NoBlending,
    ShaderMaterial,
    type Vector2,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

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

const vertexShader = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * Each cell's mean luminance, weighted towards the middle of the view as a camera's meter is, with the
 * weights' sum alongside so the cells can be averaged in turn. A plain mean, not a mean of logarithms: it
 * is the bright part of a view that dazzles, and a log mean would all but ignore a sunlit floor.
 */
const meterFragment = `
uniform sampler2D tDiffuse;
void main() {
    vec2 cell = floor(gl_FragCoord.xy);
    float total = 0.0;
    float weights = 0.0;
    for (int j = 0; j < 4; j++) {
        for (int i = 0; i < 4; i++) {
            vec2 uv = (cell + (vec2(float(i), float(j)) + 0.5) / 4.0) / ${cells}.0;
            float luminance = dot(texture2D(tDiffuse, uv).rgb, vec3(0.2126, 0.7152, 0.0722));
            float weight = 1.0 - 0.6 * smoothstep(0.15, 0.55, length(uv - 0.5));
            total += min(luminance, 16.0) * weight;
            weights += weight;
        }
    }
    gl_FragColor = vec4(total / weights, weights, 0.0, 1.0);
}`;

/** The logarithm of the view's mean luminance, eased from the last frame's at the eye's pace. */
const adaptFragment = `
uniform sampler2D tMeter;
uniform sampler2D tPrevious;
uniform float u_deltaTime;
uniform float u_closing;
uniform float u_opening;
uniform bool u_first;
void main() {
    float total = 0.0;
    float weights = 0.0;
    for (int j = 0; j < ${cells}; j++) {
        for (int i = 0; i < ${cells}; i++) {
            vec2 cell = texelFetch(tMeter, ivec2(i, j), 0).rg;
            total += cell.x * cell.y;
            weights += cell.y;
        }
    }
    float measured = log(total / max(weights, 1e-3) + 1e-4);
    float previous = texelFetch(tPrevious, ivec2(0), 0).r;
    float rate = measured > previous ? u_closing : u_opening;
    float blend = u_first ? 1.0 : 1.0 - exp(-rate * u_deltaTime);
    gl_FragColor = vec4(mix(previous, measured, blend), 0.0, 0.0, 1.0);
}`;

/** The view, stopped down by as much as the eye has closed, or opened up by as much as it has opened. */
const applyFragment = `
uniform sampler2D tDiffuse;
uniform sampler2D tAdapted;
uniform float u_exposure;
uniform float u_comfort;
uniform float u_give;
uniform float u_deepest;
uniform float u_dusk;
uniform float u_adjust;
uniform float u_widest;
varying vec2 vUv;
void main() {
    float seen = exp(texelFetch(tAdapted, ivec2(0), 0).r) * u_exposure;
    float stop = seen > u_comfort
        ? max(pow(u_comfort / seen, u_give), u_deepest)
        : min(pow(u_dusk / min(seen, u_dusk), u_adjust), u_widest);
    vec4 texel = texture2D(tDiffuse, vUv);
    gl_FragColor = vec4(texel.rgb * stop, texel.a);
}`;

const quadMaterial = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
    new ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
    });

const smallTarget = (size: number) =>
    new WebGLRenderTarget(size, size, {
        type: HalfFloatType,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
        depthBuffer: false,
    });

/**
 * Meters the HDR view and stops it down where it is glaring (see {@link eyeConfig}), all on the GPU: the
 * view is metered into a small grid, the grid averaged into one texel that eases towards it frame by
 * frame, and that texel scales the view. Bloom and tone mapping after it see the stopped-down light.
 */
export class EyeAdaptationPass extends Pass {
    private readonly meter = smallTarget(cells);
    private adapted = smallTarget(1);
    private previous = smallTarget(1);
    private first = true;
    private readonly meterQuad = new FullScreenQuad(quadMaterial(meterFragment, { tDiffuse: { value: null } }));
    private readonly adaptQuad = new FullScreenQuad(
        quadMaterial(adaptFragment, {
            tMeter: { value: this.meter.texture },
            tPrevious: { value: null },
            u_deltaTime: { value: 0 },
            u_closing: { value: eyeConfig.closing },
            u_opening: { value: eyeConfig.opening },
            u_first: { value: true },
        }),
    );
    private readonly applyQuad = new FullScreenQuad(
        quadMaterial(applyFragment, {
            tDiffuse: { value: null },
            tAdapted: { value: null },
            u_exposure: { value: 1 },
            u_comfort: { value: eyeConfig.comfort },
            u_give: { value: eyeConfig.give },
            u_deepest: { value: eyeConfig.deepest },
            u_dusk: { value: eyeConfig.dusk },
            u_adjust: { value: eyeConfig.adjust },
            u_widest: { value: eyeConfig.widest },
        }),
    );

    override render(
        renderer: WebGLRenderer,
        writeBuffer: WebGLRenderTarget,
        readBuffer: WebGLRenderTarget,
        deltaTime: number,
    ): void {
        (this.meterQuad.material as ShaderMaterial).uniforms.tDiffuse.value = readBuffer.texture;
        renderer.setRenderTarget(this.meter);
        this.meterQuad.render(renderer);

        [this.adapted, this.previous] = [this.previous, this.adapted];
        const adapt = (this.adaptQuad.material as ShaderMaterial).uniforms;
        adapt.tPrevious.value = this.previous.texture;
        adapt.u_deltaTime.value = Math.min(deltaTime, 0.1);
        adapt.u_first.value = this.first;
        this.first = false;
        renderer.setRenderTarget(this.adapted);
        this.adaptQuad.render(renderer);

        const apply = (this.applyQuad.material as ShaderMaterial).uniforms;
        apply.tDiffuse.value = readBuffer.texture;
        apply.tAdapted.value = this.adapted.texture;
        apply.u_exposure.value = renderer.toneMappingExposure;
        renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
        this.applyQuad.render(renderer);
    }

    override dispose(): void {
        for (const target of [this.meter, this.adapted, this.previous]) target.dispose();
        for (const quad of [this.meterQuad, this.adaptQuad, this.applyQuad]) {
            quad.material.dispose();
            quad.dispose();
        }
    }
}

/**
 * Bloom from what outshines `threshold`, by how far it does, eased in over a soft knee `knee` wide.
 * three.js's bloom spreads the whole of every pixel past its threshold, so a broad floor just over it
 * veils the view as brightly as a lamp would; here only the excess glows, so a lamp or a glint halos
 * and a bright floor barely does.
 */
export class GlareBloomPass extends UnrealBloomPass {
    constructor(resolution: Vector2, strength: number, radius: number, threshold: number, knee: number) {
        super(resolution, strength, radius, threshold);
        this.materialHighPassFilter.uniforms.smoothWidth.value = knee;
        this.materialHighPassFilter.fragmentShader = `
uniform sampler2D tDiffuse;
uniform float luminosityThreshold;
uniform float smoothWidth;
varying vec2 vUv;
void main() {
    vec3 color = texture2D(tDiffuse, vUv).rgb;
    float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float over = luminance - luminosityThreshold;
    float eased = clamp(over + smoothWidth, 0.0, 2.0 * smoothWidth);
    float excess = max(over, eased * eased / (4.0 * smoothWidth));
    gl_FragColor = vec4(color * (excess / max(luminance, 1e-4)), 1.0);
}`;
        this.materialHighPassFilter.needsUpdate = true;
    }
}
