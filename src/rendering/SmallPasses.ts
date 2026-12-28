import {
    Fn,
    globalId,
    rtt,
    screenCoordinate,
    screenSize,
    texture,
    textureStore,
    uniform,
    uv,
    uvec2,
    vec2,
} from 'three/tsl';
import {
    HalfFloatType,
    LinearFilter,
    type MagnificationTextureFilter,
    type MinificationTextureFilter,
    type Node,
    type NodeFrame,
    NodeMaterial,
    NodeUpdateType,
    type PixelFormat,
    QuadMesh,
    RenderTarget,
    RGBAFormat,
    StorageTexture,
    type Texture,
    type TextureDataType,
    TextureNode,
    Vector2,
    type WebGPURenderer,
} from 'three/webgpu';

/** A texel being worked out: `at` is its middle as a share of its texture, `place` the same in texels of it. */
export type Texel = {
    at: Node<'vec2'>;
    place: Node<'vec2'>;
    /** How many texels across and down its texture is. */
    size: Node<'vec2'>;
};

type Kept = {
    type?: TextureDataType;
    format?: PixelFormat;
    minFilter?: MinificationTextureFilter;
    magFilter?: MagnificationTextureFilter;
};

/** How many texels across and down one workgroup fills. */
const groupSide = 8;

/** One pass of a chain worked out in compute, into a texture `scale` times the view's size. */
class Worked {
    readonly texture = new StorageTexture(1, 1);
    readonly step;
    private readonly size = uniform(new Vector2(1, 1));

    constructor(
        private readonly scale: number,
        valueAt: (texel: Texel) => Node<'vec4'>,
        { type = HalfFloatType, format = RGBAFormat, minFilter = LinearFilter, magFilter = LinearFilter }: Kept,
    ) {
        Object.assign(this.texture, { type, format, minFilter, magFilter, generateMipmaps: false });
        this.step = Fn(() => {
            const place = vec2(globalId.xy).add(0.5).toVar();
            const at = place.div(this.size).toVar();
            textureStore(this.texture, uvec2(globalId.xy), valueAt({ at, place, size: this.size }));
        })().computeKernel([groupSide, groupSide]);
    }

    fit(view: Vector2): void {
        const [width, height] = [view.x, view.y].map((length) => Math.max(1, Math.floor(length * this.scale)));
        const size = this.size.value;
        if (width === size.x && height === size.y) return;

        size.set(width, height);
        this.texture.setSize(width, height, 1);
        this.step.dispatchSize = [Math.ceil(width / groupSide), Math.ceil(height / groupSide), 1];
    }
}

/** A pass worked out only when it is asked for, and the texture that holds it until then. */
export type Aside = { texture: Texture; work: () => void };

/** An {@link Aside} drawn rather than worked out in compute, for WebGL. */
const drawnAside = (renderer: WebGPURenderer, scale: number, valueAt: (texel: Texel) => Node<'vec4'>): Aside => {
    const target = new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    const material = new NodeMaterial();
    material.fragmentNode = Fn(() => valueAt({ at: uv(), place: screenCoordinate.xy, size: screenSize }))();
    const quad = new QuadMesh(material);
    const view = new Vector2();
    return {
        texture: target.texture,
        work: () => {
            renderer.getDrawingBufferSize(view).multiplyScalar(scale).floor();
            target.setSize(Math.max(1, view.x), Math.max(1, view.y));
            const previous = renderer.getRenderTarget();
            renderer.setRenderTarget(target);
            quad.render(renderer);
            renderer.setRenderTarget(previous);
        },
    };
};

/** What `valueAt` gives for each texel of a texture `scale` times the view's size. */
export const asideOf = (renderer: WebGPURenderer, scale: number, valueAt: (texel: Texel) => Node<'vec4'>): Aside => {
    if (!('isWebGPUBackend' in renderer.backend)) return drawnAside(renderer, scale, valueAt);

    const worked = new Worked(scale, valueAt, {});
    const view = new Vector2();
    return {
        texture: worked.texture,
        work: () => {
            worked.fit(renderer.getDrawingBufferSize(view));
            renderer.compute(worked.step);
        },
    };
};

/** What the last of `chain` holds, which works them all out before the first thing in a frame that reads it. */
class LastWorked extends TextureNode {
    private readonly view = new Vector2();

    constructor(private readonly chain: readonly Worked[]) {
        super(chain[chain.length - 1].texture, uv());
        this.updateBeforeType = NodeUpdateType.FRAME;
    }

    updateBefore({ renderer }: NodeFrame): undefined {
        if (!renderer) return;

        renderer.getDrawingBufferSize(this.view);
        for (const each of this.chain) each.fit(this.view);
        renderer.compute(this.chain.map(({ step }) => step));
    }

    /** Read elsewhere, it is a plain texture that still waits for this one, as three.js's own `RTTNode` has it. */
    clone(): this {
        const copy = new TextureNode(this.value, this.uvNode, this.levelNode);
        copy.sampler = this.sampler;
        copy.referenceNode = this;
        return copy as this;
    }
}

/**
 * A chain of small passes over the view, each of which may read those before it. On WebGPU they are worked out in one
 * compute pass, since the GPU spends longer beginning a small pass than drawing it. WebGL draws each by itself.
 */
export class SmallPasses {
    private readonly chain: Worked[] = [];
    private readonly inCompute: boolean;

    constructor(renderer: WebGPURenderer) {
        this.inCompute = 'isWebGPUBackend' in renderer.backend;
    }

    /** What `valueAt` gives for each texel of a texture `scale` times the view's size, for later passes to read. */
    add(scale: number, valueAt: (texel: Texel) => Node<'vec4'>, kept: Kept = {}): TextureNode {
        if (!this.inCompute) {
            const drawn = valueAt({ at: uv(), place: screenCoordinate.xy, size: screenSize });
            return rtt(drawn, null, null, { resolutionScale: scale, ...kept });
        }

        const worked = new Worked(scale, valueAt, kept);
        this.chain.push(worked);
        return texture(worked.texture);
    }

    /** Adds the last pass, the one that what draws the view reads. */
    end(...last: Parameters<SmallPasses['add']>): TextureNode {
        const drawn = this.add(...last);
        return this.inCompute ? new LastWorked(this.chain) : drawn;
    }
}
