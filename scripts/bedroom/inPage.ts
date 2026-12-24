/** The half of `photograph.ts` that runs in the game's page, where the bedroom is built and lit. */
import { DataUtils, HalfFloatType, type Mesh, type Object3D, PerspectiveCamera, type Scene, Vector3 } from 'three';
import { positionView, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial, RenderTarget, type WebGPURenderer } from 'three/webgpu';
import { bedroomView } from '../../src/design/bedroomView';
import { bedroomConfig } from '../../src/design/worldConfig';
import type { SharedUniforms } from '../../src/materials/sharedUniforms';

/** What the script reaches of the running `App`, put on the page as it is served. */
type RunningApp = {
    scene: Scene;
    camera: PerspectiveCamera;
    renderer: WebGPURenderer;
    shared: SharedUniforms;
    lampsFrom: (position: Vector3, draw: () => void) => void;
};

const { standOff, eye, inset, spread, farthest, brightest, texels } = bedroomView;

/** Draws the scene from outside the bedroom door, and reads it back as linear light, its top row first. */
const drawn = async ({ renderer, scene, lampsFrom }: RunningApp, camera: PerspectiveCamera): Promise<Float32Array> => {
    const target = new RenderTarget(texels, texels, { type: HalfFloatType, samples: 4 });
    const previous = renderer.getRenderTarget();
    lampsFrom(new Vector3(camera.position.x, eye, 1), () => {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(previous);
    });
    const halves = await renderer.readRenderTargetPixelsAsync(target, 0, 0, texels, texels);
    target.dispose();
    return Float32Array.from(halves as Uint16Array, (half) => DataUtils.fromHalfFloat(half));
};

/** A lossless or lossy webp of `pixel`'s bytes, as base64. */
const encoded = async (quality: number, pixel: (index: number) => [number, number, number]): Promise<string> => {
    const image = new ImageData(texels, texels);
    for (let index = 0; index < texels * texels; index++) image.data.set([...pixel(index), 255], index * 4);
    const canvas = new OffscreenCanvas(texels, texels);
    canvas.getContext('2d')?.putImageData(image, 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.addEventListener('load', () => resolve(String(reader.result).split(',')[1]));
        reader.readAsDataURL(blob);
    });
};

const srgbByte = (linear: number): number => {
    const share = Math.min(1, Math.max(0, linear / brightest));
    return Math.round(255 * (share <= 0.0031308 ? share * 12.92 : 1.055 * share ** (1 / 2.4) - 0.055));
};

/** Photographs the bedroom of the game on this page, in colour and in depth. */
export const photographBedroom = async (app: RunningApp): Promise<{ colour: string; depth: string }> => {
    const running: RunningApp = Object.assign(Object.create(app), { lampsFrom: app.lampsFrom.bind(app) });
    const camera = new PerspectiveCamera((2 * Math.atan(spread) * 180) / Math.PI, 1, standOff, 40);
    const [from, to] = bedroomConfig.door.span;
    camera.position.set((from + to) / 2, eye, inset - standOff);
    camera.rotation.y = Math.PI;
    camera.layers.mask = app.camera.layers.mask;
    camera.updateMatrixWorld();

    const { u_reflectionIntensity } = app.shared;
    const reflection = u_reflectionIntensity.value;
    u_reflectionIntensity.value = 0;
    const colours = await drawn(running, camera);
    u_reflectionIntensity.value = reflection;

    // Depth: every solid thing drawn as how far ahead it lies, and what the light alone shows left out.
    const ahead = new MeshBasicNodeMaterial();
    ahead.colorNode = vec4(positionView.z.negate().sub(standOff).div(farthest).xxx, 1);
    const hidden: Object3D[] = [];
    app.scene.traverseVisible((object) => {
        const { material } = object as Mesh;
        if (material && [material].flat().some(({ transparent, depthWrite }) => transparent || !depthWrite))
            hidden.push(object);
    });
    for (const object of hidden) object.visible = false;
    app.scene.overrideMaterial = ahead;
    const depths = await drawn(running, camera);
    app.scene.overrideMaterial = null;
    for (const object of hidden) object.visible = true;

    return {
        colour: await encoded(0.9, (index) => [
            srgbByte(colours[index * 4]),
            srgbByte(colours[index * 4 + 1]),
            srgbByte(colours[index * 4 + 2]),
        ]),
        depth: await encoded(1, (index) => {
            const share = Math.round(255 * Math.min(1, Math.max(0, depths[index * 4])));
            return [share, share, share];
        }),
    };
};
