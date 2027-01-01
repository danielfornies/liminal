import {
    AlwaysDepth,
    DepthTexture,
    DoubleSide,
    type Object3D,
    OrthographicCamera,
    RenderTarget,
    type Scene,
    UnsignedIntType,
} from 'three';
import {
    clamp,
    Fn,
    float,
    floor,
    fract,
    ivec2,
    max,
    min,
    mix,
    screenCoordinate,
    select,
    step,
    textureLoad,
    vec2,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node, QuadMesh, type WebGPURenderer } from 'three/webgpu';
import { namedLoop } from '../../materials/nodes/namedLoop';
import type { SharedUniforms } from '../../materials/sharedUniforms';

/** How the map of what stands over the ground around the player is kept. */
export const coverConfig = {
    /** Metres across the square it covers, centred near the eye: past the furthest raindrop drawn. */
    size: 40,
    /** Texels across it: a quarter of a metre each. */
    texels: 160,
    /**
     * How many texels either side of its middle a thing must cover to shelter anything. What is narrower, such as a branch, a
     * beam or a rope, is no roof, and would leave a bare square in the snow wherever a texel happened to catch it.
     */
    slender: 1,
    /** Metres the eye moves from the map's centre before it is drawn again, round the eye. */
    recenter: 6,
    /** Metres above the eye it looks down from, and how far down it sees. */
    above: 60,
    depth: 140,
} as const;

/** The metres one texel of the map spans. */
export const coverTexelMeters = coverConfig.size / coverConfig.texels;

/**
 * TSL: the height of the highest thing standing over a point `xz` (a roof, an awning, a ceiling, or else the
 * ground itself), or far below everything where the map has nothing or does not reach. Rain falls only above it.
 */
export const coverAt = (shared: SharedUniforms, xz: Node<'vec2'>): Node<'float'> => {
    const window = shared.u_coverWindow;
    const uv = xz.sub(window.xy).mul(window.z);
    const inside = uv.x.greaterThan(0).and(uv.y.greaterThan(0)).and(uv.x.lessThan(1)).and(uv.y.lessThan(1));
    const height = window.w.sub(shared.u_cover.sample(uv).level(float(0)).r.mul(coverConfig.depth));
    return select(inside, height, float(-1e5));
};

/**
 * TSL: how much of the rain reaches `position`, from 0 to 1, blended over the four texels of the cover map
 * round it, so the edge of what stays dry is soft rather than stepped.
 */
export const openSkyAt = (shared: SharedUniforms, position: Node<'vec3'>): Node<'float'> => {
    const grid = position.xz.div(coverTexelMeters).sub(0.5);
    const corner = floor(grid).add(0.5).mul(coverTexelMeters);
    const blend = fract(grid);
    const openAt = (offset: [number, number]) =>
        step(coverAt(shared, corner.add(vec2(...offset))).sub(0.15), position.y);
    return mix(
        mix(openAt([0, 0]), openAt([coverTexelMeters, 0]), blend.x),
        mix(openAt([0, coverTexelMeters]), openAt([coverTexelMeters, coverTexelMeters]), blend.x),
        blend.y,
    );
};

/**
 * TSL: the depth of the map `drawn` at a texel without whatever is too slender to be a roof: each patch of ground takes
 * the highest of the squares round it, each as high as the lowest thing in it. A roof keeps its very edges so.
 */
const withoutSlender = (drawn: DepthTexture): Node<'float'> =>
    Fn(() => {
        const reach = { start: -coverConfig.slender, end: coverConfig.slender, inclusive: true };
        const here = screenCoordinate.xy.floor().toVar();
        const highest = float(1).toVar();
        namedLoop('squareX', reach, (squareX) => {
            namedLoop('squareY', reach, (squareY) => {
                const lowest = float(0).toVar();
                namedLoop('texelX', reach, (texelX) => {
                    namedLoop('texelY', reach, (texelY) => {
                        const at = here.add(vec2(squareX.add(texelX), squareY.add(texelY)));
                        const inside = clamp(at, 0, coverConfig.texels - 1);
                        lowest.assign(max(lowest, textureLoad(drawn, ivec2(inside)).r));
                    });
                });
                highest.assign(min(highest, lowest));
            });
        });
        return highest;
    })();

/** A target that keeps nothing but depth, as many texels across as the map. */
const mapTarget = () => {
    const depthTexture = new DepthTexture(coverConfig.texels, coverConfig.texels, UnsignedIntType);
    return Object.assign(new RenderTarget(coverConfig.texels, coverConfig.texels, { depthTexture }), { depthTexture });
};

/** Where the middle of the map lies for an eye at `along`: on the grid its texels keep to, so none moves as it is drawn again. */
const onGrid = (along: number): number => Math.round(along / coverTexelMeters) * coverTexelMeters;

/**
 * A map, looked at from straight above, of the highest thing over each patch of ground around the player,
 * so rain stops under roofs, awnings and ceilings. Drawn only when it rains nearby, and then only when the
 * player has moved some way or the chunks around have changed: a depth-only pass of the chunks.
 */
export class CoverMap {
    /** The map as it is drawn, slender things and all, and as it is read. */
    private readonly drawn = mapTarget();
    private readonly roofs = mapTarget();
    private readonly sieve = new MeshBasicNodeMaterial({ colorWrite: false, depthFunc: AlwaysDepth });
    private readonly quad = new QuadMesh(this.sieve);
    private readonly camera = new OrthographicCamera(
        -coverConfig.size / 2,
        coverConfig.size / 2,
        coverConfig.size / 2,
        -coverConfig.size / 2,
        0,
        coverConfig.depth,
    );
    /** Seen from above, a ceiling shows its back: both sides stop the rain. */
    private readonly material = new MeshBasicNodeMaterial({ side: DoubleSide, colorWrite: false });
    private center?: [number, number];
    private drawnVersion = -1;

    constructor(
        private readonly shared: SharedUniforms,
        /** The layers of what stops rain: the chunks' solid surfaces and their floors. */
        layers: number[],
    ) {
        this.camera.up.set(0, 0, -1);
        // What is new to the map is drawn once its shader is compiled, rather than hold up the frame (`patches/`).
        this.camera.userData.whenCompiled = () => {
            this.drawnVersion = -1;
        };
        this.camera.layers.disableAll();
        for (const layer of layers) this.camera.layers.enable(layer);
        this.sieve.depthNode = withoutSlender(this.drawn.depthTexture);
        shared.u_cover.value = this.roofs.depthTexture;
        this.forget();
    }

    /**
     * Draws the map round the eye when rain or sand is near and the map is out of date: `covers` are the chunks' groups, and
     * `version` changes whenever they do. The first is drawn whatever the weather, behind the title, since its shaders
     * would otherwise freeze the frame the first drop falls in.
     */
    update(
        renderer: WebGPURenderer,
        scene: Scene,
        eye: { x: number; y: number; z: number },
        needed: boolean,
        covers: Iterable<Object3D>,
        version: number,
    ): void {
        if (!needed && this.center) return;

        const moved = !this.center || Math.hypot(eye.x - this.center[0], eye.z - this.center[1]) > coverConfig.recenter;
        if (!moved && version === this.drawnVersion) return;

        const center: [number, number] = (!moved && this.center) || [onGrid(eye.x), onGrid(eye.z)];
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
        renderer: WebGPURenderer,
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
        const previous = renderer.getRenderTarget();
        scene.overrideMaterial = this.material;
        scene.background = null;
        try {
            renderer.setRenderTarget(this.drawn);
            renderer.render(scene, this.camera);
            renderer.setRenderTarget(this.roofs);
            this.quad.render(renderer);
        } finally {
            renderer.setRenderTarget(previous);
            scene.overrideMaterial = overrideMaterial;
            scene.background = background;
            for (const child of hidden) child.visible = true;
        }
    }
}
