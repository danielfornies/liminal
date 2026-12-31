import type { Camera, Object3D } from 'three';
import { nodeObject } from 'three/tsl';
import { type NodeFrame, ViewportTextureNode } from 'three/webgpu';

/**
 * While no water shows, the view is still copied once in this many frames, so what lies under water that has just come
 * into sight is never older than that until the graphics card has counted it.
 */
export const hiddenWaterFrames = 8;

/** What a camera has drawn of water in its latest frame, and how long ago the view was copied for it. */
type WaterDrawn = { now: Set<Object3D>; renderId: number; framesSince: number; size: string };

/** Whether the view needs copying for the water drawn `before`: some of it showed, or it is time. */
export const needsCopy = (
    before: ReadonlySet<Object3D>,
    isHidden: (water: Object3D) => boolean,
    framesSince: number,
): boolean => framesSince >= hiddenWaterFrames || ![...before].every(isHidden) || before.size === 0;

const drawnBy = new WeakMap<Camera, WaterDrawn>();

/**
 * Lets the view from `camera` go without its copy while no water shows in it. Only for a camera that moves on a little
 * from each frame to the next, as the player's does, since it goes by what showed in the last ones.
 */
export const watchWaterFrom = (camera: Camera): void => {
    drawnBy.set(camera, { now: new Set(), renderId: -1, framesSince: 0, size: '' });
};

/**
 * The view so far, copied once a pass for all water, and left as it was while hills, walls or trees hide all the
 * water in the frame. The copy stops the drawing of the view and starts it again, half a millisecond at 1080p
 * whatever the water covers. The graphics card counts what shows of each water, which is known a few frames later.
 */
class ViewUnderWater extends ViewportTextureNode {
    updateBefore(frame: NodeFrame): boolean | undefined {
        const { renderer, camera, object } = frame;
        const drawn = camera && drawnBy.get(camera);
        if (!renderer || !object || !drawn || !('isWebGPUBackend' in renderer.backend))
            return super.updateBefore(frame);

        // What shows of it is counted from the next frame on: how many counts this one needs is settled already.
        if (!object.occlusionTest) queueMicrotask(() => Object.assign(object, { occlusionTest: true }));
        const target = renderer.getRenderTarget();
        const size = `${target?.width} ${target?.height}`;
        if (drawn.renderId !== frame.renderId) {
            const framesSince = drawn.framesSince + 1;
            // Only ahead of the first water: the pass cannot be stopped while the card is counting.
            const isDue =
                drawn.size !== size ||
                needsCopy(drawn.now, (water) => renderer.isOccluded(water) === true, framesSince);
            // three.js answers false while it only compiles the water's shaders: nothing is drawn, nor copied.
            if (isDue && super.updateBefore(frame) === false) return false;

            Object.assign(drawn, {
                now: new Set(),
                renderId: frame.renderId,
                framesSince: isDue ? 0 : framesSince,
                size,
            });
        }
        drawn.now.add(object);
        // Has three.js ask again for the next water, so all that is drawn is known.
        return false;
    }
}

/** See {@link ViewUnderWater}. Each target it is drawn into has a copy of its own. */
export const viewUnderWater = nodeObject(new ViewUnderWater());
