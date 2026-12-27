import type { Texture } from 'three';
import type { WebGPURenderer } from 'three/webgpu';

/** How many texels across and down one workgroup fills. */
const groupSide = 8;

/** Lays a level of a texture into the next, half its size, on every side of a cube at once. */
const halving = /* wgsl */ `
@group(0) @binding(0) var larger: texture_2d_array<f32>;
@group(0) @binding(1) var blended: sampler;
@group(0) @binding(2) var smaller: texture_storage_2d_array<rgba16float, write>;

@compute @workgroup_size(${groupSide}, ${groupSide})
fn halve(@builtin(global_invocation_id) texel: vec3u) {
    let size = textureDimensions(smaller);
    if (any(texel.xy >= size)) { return; }

    let at = (vec2f(texel.xy) + 0.5) / vec2f(size);
    textureStore(smaller, texel.xy, texel.z, textureSampleLevel(larger, blended, at, texel.z, 0.0));
}`;

/** What of three.js's WebGPU backend is used here, which its types leave out. */
type DeviceBackend = { device: GPUDevice; get(texture: Texture): { texture: GPUTexture } };

const onDevice = ({ backend }: WebGPURenderer): DeviceBackend | undefined =>
    'isWebGPUBackend' in backend ? (backend as unknown as DeviceBackend) : undefined;

/** One level to work out: what it binds, and how many workgroups it takes across, down and over the sides. */
type Step = { bindings: GPUBindGroup; groups: readonly [number, number, number] };

/**
 * The ever smaller copies of a texture that is drawn into again and again, which rough floors read as a blur. three.js
 * draws each in a pass of its own, nine for the floor's mirror and dozens for a cube, and the GPU spends longer beginning
 * a small pass than drawing it. Here one compute call works them all out, to the same values. WebGL leaves them to three.js.
 */
export class SmallerCopies {
    private readonly backend?: DeviceBackend;
    private readonly pipeline?: GPUComputePipeline;
    /** What was last worked out for, as the texture is made anew with every size. */
    private made?: GPUTexture;
    private steps: Step[] = [];

    /** @param texture A half-float texture a render target draws into, not yet drawn. */
    constructor(
        renderer: WebGPURenderer,
        private readonly texture: Texture,
    ) {
        this.backend = onDevice(renderer);
        if (!this.backend) return;

        // three.js lets a compute call write into a texture marked so, and then no longer makes its copies.
        Object.assign(texture, { isStorageTexture: true, mipmapsAutoUpdate: false });
        const { device } = this.backend;
        const module = device.createShaderModule({ label: 'smaller copies', code: halving });
        this.pipeline = device.createComputePipeline({ layout: 'auto', compute: { module } });
    }

    /** Runs `draw`, which draws into the texture, and makes its copies anew if it is `whole` by then. */
    after(draw: () => void, whole = true): void {
        if (!this.backend) this.texture.mipmapsAutoUpdate = whole;
        draw();
        if (whole) this.make();
    }

    private make(): void {
        const { backend, pipeline } = this;
        if (!backend || !pipeline) return;

        const { device } = backend;
        const { texture } = backend.get(this.texture);
        if (texture !== this.made) {
            this.steps = this.stepsOver(texture, device, pipeline);
            this.made = texture;
        }
        const encoder = device.createCommandEncoder({ label: 'smaller copies' });
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        for (const { bindings, groups } of this.steps) {
            pass.setBindGroup(0, bindings);
            pass.dispatchWorkgroups(...groups);
        }
        pass.end();
        device.queue.submit([encoder.finish()]);
    }

    private stepsOver(texture: GPUTexture, device: GPUDevice, pipeline: GPUComputePipeline): Step[] {
        const blended = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
        const levelOf = (level: number) =>
            texture.createView({ dimension: '2d-array', baseMipLevel: level, mipLevelCount: 1 });
        const groupsOver = (texels: number, level: number) => Math.ceil(Math.max(1, texels >> level) / groupSide);
        return Array.from({ length: texture.mipLevelCount - 1 }, (_, larger) => ({
            bindings: device.createBindGroup({
                layout: pipeline.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: levelOf(larger) },
                    { binding: 1, resource: blended },
                    { binding: 2, resource: levelOf(larger + 1) },
                ],
            }),
            groups: [
                groupsOver(texture.width, larger + 1),
                groupsOver(texture.height, larger + 1),
                texture.depthOrArrayLayers,
            ],
        }));
    }
}
