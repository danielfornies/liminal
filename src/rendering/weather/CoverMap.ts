import {
    DepthTexture,
    DoubleSide,
    MeshBasicMaterial,
    type Object3D,
    OrthographicCamera,
    type Scene,
    UnsignedIntType,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import type { SharedUniforms } from '../../materials/sharedUniforms';

/** How the map of what stands over the ground around the player is kept. */
export const coverConfig = {
    /** Metres across the square it covers, centred near the eye: past the furthest raindrop drawn. */
    size: 40,
    /** Texels across it: a quarter of a metre each. */
    texels: 160,
    /** Metres the eye moves from the map's centre before it is drawn again, round the eye. */
    recenter: 6,
    /** Metres above the eye it looks down from, and how far down it sees. */
    above: 60,
    depth: 140,
} as const;

/** The metres one texel of the map spans. */
export const coverTexelMeters = coverConfig.size / coverConfig.texels;

/**
 * GLSL: `coverAt(xz)`, the height of the highest thing standing over a point (a roof, an awning, a
 * ceiling, or else the ground itself), or far below everything where the map has nothing or does not reach.
 * Rain falls only above it. `openSkyAt(position)` is how much of the rain reaches a point, from 0 to 1,
 * blended over the four texels round it so the edge of what stays dry is soft rather than stepped.
 */
export const coverGlsl = `uniform highp sampler2D u_cover;
uniform vec4 u_coverWindow;
float coverAt(vec2 xz) {
    vec2 uv = (xz - u_coverWindow.xy) * u_coverWindow.z;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return -1e5;
    return u_coverWindow.w - texture2D(u_cover, vec2(uv.x, 1.0 - uv.y)).r * ${coverConfig.depth.toFixed(1)};
}
float openSkyAt(vec3 position) {
    const float texel = ${coverTexelMeters.toFixed(4)};
    vec2 grid = position.xz / texel - 0.5;
    vec2 corner = (floor(grid) + 0.5) * texel;
    vec2 blend = fract(grid);
    float open00 = step(coverAt(corner) - 0.15, position.y);
    float open10 = step(coverAt(corner + vec2(texel, 0.0)) - 0.15, position.y);
    float open01 = step(coverAt(corner + vec2(0.0, texel)) - 0.15, position.y);
    float open11 = step(coverAt(corner + vec2(texel)) - 0.15, position.y);
    return mix(mix(open00, open10, blend.x), mix(open01, open11, blend.x), blend.y);
}`;

/**
 * A map, looked at from straight above, of the highest thing over each patch of ground around the player,
 * so rain stops under roofs, awnings and ceilings. Drawn only when it rains nearby, and then only when the
 * player has moved some way or the chunks around have changed: a depth-only pass of the chunks.
 */
export class CoverMap {
    private readonly target = new WebGLRenderTarget(coverConfig.texels, coverConfig.texels, {
        depthTexture: new DepthTexture(coverConfig.texels, coverConfig.texels, UnsignedIntType),
    });
    private readonly camera = new OrthographicCamera(
        -coverConfig.size / 2,
        coverConfig.size / 2,
        coverConfig.size / 2,
        -coverConfig.size / 2,
        0,
        coverConfig.depth,
    );
    /** Seen from above, a ceiling shows its back: both sides stop the rain. */
    private readonly material = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false });
    private center?: [number, number];
    private drawnVersion = -1;

    constructor(
        private readonly shared: SharedUniforms,
        /** The layers of what stops rain: the chunks' solid surfaces and their floors. */
        layers: number[],
    ) {
        this.camera.up.set(0, 0, -1);
        this.camera.layers.disableAll();
        for (const layer of layers) this.camera.layers.enable(layer);
        shared.u_cover.value = this.target.depthTexture;
        this.forget();
    }

    /**
     * Draws the map round the eye when rain or sand is near and the map is out of date: `covers` are the chunks' groups, and
     * `version` changes whenever they do.
     */
    update(
        renderer: WebGLRenderer,
        scene: Scene,
        eye: { x: number; y: number; z: number },
        needed: boolean,
        covers: Iterable<Object3D>,
        version: number,
    ): void {
        if (!needed) return;
        const moved = !this.center || Math.hypot(eye.x - this.center[0], eye.z - this.center[1]) > coverConfig.recenter;
        if (!moved && version === this.drawnVersion) return;

        const center: [number, number] = moved ? [eye.x, eye.z] : (this.center ?? [eye.x, eye.z]);
        this.draw(renderer, scene, center, eye.y + coverConfig.above, new Set(covers));
        this.center = center;
        this.drawnVersion = version;
        const half = coverConfig.size / 2;
        this.shared.u_coverWindow.value.set(
            center[0] - half,
            center[1] - half,
            1 / coverConfig.size,
            eye.y + coverConfig.above,
        );
    }

    /** Until it is drawn the map reaches nowhere, so nothing counts as covered. */
    private forget(): void {
        this.shared.u_coverWindow.value.set(1e9, 1e9, 1, 0);
    }

    private draw(
        renderer: WebGLRenderer,
        scene: Scene,
        [x, z]: [number, number],
        top: number,
        covers: Set<Object3D>,
    ): void {
        this.camera.position.set(x, top, z);
        this.camera.lookAt(x, top - 1, z);
        this.camera.updateMatrixWorld();

        // Only the chunks: not the sky, nor what hangs in the air. Lights stay, so the scene's lighting is
        // the same next frame and no material has to be looked at again.
        const hidden = scene.children.filter((child) => child.visible && !covers.has(child) && !('isLight' in child));
        for (const child of hidden) child.visible = false;
        const { overrideMaterial, background } = scene;
        const { autoUpdate, needsUpdate } = renderer.shadowMap;
        const previous = renderer.getRenderTarget();
        scene.overrideMaterial = this.material;
        scene.background = null;
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = false;
        try {
            renderer.setRenderTarget(this.target);
            renderer.clear();
            renderer.render(scene, this.camera);
        } finally {
            renderer.setRenderTarget(previous);
            renderer.shadowMap.autoUpdate = autoUpdate;
            renderer.shadowMap.needsUpdate = needsUpdate;
            scene.overrideMaterial = overrideMaterial;
            scene.background = background;
            for (const child of hidden) child.visible = true;
        }
    }
}
