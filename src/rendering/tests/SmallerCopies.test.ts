import { Texture } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { SmallerCopies } from '../SmallerCopies';

/** A texture on a GPU that counts what is asked of it: `calls` are the workgroups of each step, call by call. */
const onGpu = (size: { width: number; height: number; mipLevelCount: number; depthOrArrayLayers: number }) => {
    const calls: number[][][] = [];
    const made = { bindings: 0 };
    const device = {
        createShaderModule: () => ({}),
        createComputePipeline: () => ({ getBindGroupLayout: () => ({}) }),
        createSampler: () => ({}),
        createBindGroup: () => ++made.bindings,
        createCommandEncoder: () => ({
            beginComputePass: () => {
                const steps: number[][] = [];
                calls.push(steps);
                return {
                    setPipeline: () => undefined,
                    setBindGroup: () => undefined,
                    dispatchWorkgroups: (...groups: number[]) => steps.push(groups),
                    end: () => undefined,
                };
            },
            finish: () => ({}),
        }),
        queue: { submit: () => undefined },
    };
    const held = { texture: { ...size, createView: () => ({}) } };
    const renderer = { backend: { isWebGPUBackend: true, device, get: () => held } } as unknown as WebGPURenderer;
    const texture = new Texture();
    return { calls, made, held, texture, copies: new SmallerCopies(renderer, texture) };
};

describe('SmallerCopies', () => {
    test('works out every smaller level in one call, over every side, once the texture is whole', () => {
        const { calls, copies, texture } = onGpu({ width: 40, height: 20, mipLevelCount: 6, depthOrArrayLayers: 6 });
        copies.after(() => undefined, false);
        expect(calls).toHaveLength(0);

        copies.after(() => undefined);
        expect(calls).toEqual([
            [
                [3, 2, 6],
                [2, 1, 6],
                [1, 1, 6],
                [1, 1, 6],
                [1, 1, 6],
            ],
        ]);
        expect(texture.mipmapsAutoUpdate).toBe(false);
    });

    test('binds the texture anew only when it was made anew', () => {
        const { copies, held, made } = onGpu({ width: 8, height: 8, mipLevelCount: 4, depthOrArrayLayers: 1 });
        copies.after(() => undefined);
        copies.after(() => undefined);
        expect(made.bindings).toBe(3);

        held.texture = { ...held.texture, width: 4, height: 4, mipLevelCount: 3 };
        copies.after(() => undefined);
        expect(made.bindings).toBe(5);
    });

    test('leaves them to three.js on WebGL, and only once the texture is whole', () => {
        const texture = new Texture();
        const copies = new SmallerCopies({ backend: {} } as unknown as WebGPURenderer, texture);
        const asked: boolean[] = [];
        const draw = () => asked.push(texture.mipmapsAutoUpdate);
        copies.after(draw, false);
        copies.after(draw);
        expect(asked).toEqual([false, true]);
    });
});
