import type { Camera, Object3D, RenderTarget, Scene, WebGPURenderer } from 'three/webgpu';

/** A target the frame draws the scene into, and the camera it draws it with. */
export type ScenePass = { target: RenderTarget; camera: Camera };

/** Part of the scene waiting to be warmed, and what to call once it is (see {@link ShaderWarmer.warm}). */
type Warming = { root: Object3D; wanted: () => boolean; away: () => number; resolve: () => void };

export const shaderWarmerConfig = {
    /**
     * How long, in seconds, loading waits for the next shader to finish compiling. Now and then three.js's
     * compile stalls with a few pipelines left, which settle only once frames are drawn, and a shader still
     * compiling only delays its own first frame, behind the title.
     */
    stallSeconds: 3,
    /** The longest one pass of a warming holds up the next, in seconds, should its compile never settle. */
    passTimeoutSeconds: 20,
} as const;

const wait = (seconds: number) => new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));

/**
 * Compiles the shaders part of the scene will be drawn with before it is shown, off the frame, so a room
 * coming into view never freezes the picture while its surfaces compile. Each material needs a shader for
 * every kind of target it is drawn into: the scene's own multisampled pass and the floor's mirror.
 */
export class ShaderWarmer {
    /** What waits for its turn: three.js keeps one compile's state at a time. */
    private readonly waiting: Warming[] = [];
    private isWorking = false;
    /** When a shader last finished compiling, in `performance.now()` milliseconds. */
    private progressed = performance.now();

    constructor(
        private readonly renderer: WebGPURenderer,
        private readonly scene: Scene,
        private readonly passes: () => ScenePass[],
    ) {}

    /**
     * Compiles everything under `root` for every pass, in view or not, uploading its textures as it goes, if it is still
     * `wanted` when its turn comes. What is fewest metres `away` by then goes first, or a room the player walks up to
     * would wait behind those they have left.
     */
    warm(root: Object3D, wanted: () => boolean = () => true, away: () => number = () => 0): Promise<void> {
        return new Promise((resolve) => {
            this.waiting.push({ root, wanted, away, resolve });
            void this.work();
        });
    }

    private async work(): Promise<void> {
        if (this.isWorking) return;

        this.isWorking = true;
        // Whatever asked is in the middle of its own frame.
        await Promise.resolve();
        for (let next = this.takeNearest(); next; next = this.takeNearest()) {
            try {
                await this.compileForAll(next);
            } catch (error) {
                console.error('Shaders failed to compile ahead', error);
            }
            next.resolve();
        }
        this.isWorking = false;
    }

    /** The nearest of those waiting, and of those as near the first to have asked. */
    private takeNearest(): Warming | undefined {
        const away = this.waiting.map((each) => each.away());
        return this.waiting.splice(away.indexOf(Math.min(...away)), 1)[0];
    }

    private async compileForAll({ root, wanted }: Warming): Promise<void> {
        for (const pass of this.passes()) {
            if (!wanted()) return;

            await Promise.race([this.compile(root, pass), wait(shaderWarmerConfig.passTimeoutSeconds)]);
        }
    }

    /** Waits until `warming` is done, or until no shader has finished compiling for `stallSeconds`. */
    async settledOrStalled(warming: Promise<void>): Promise<void> {
        let settled = false;
        void warming.then(() => {
            settled = true;
        });
        this.progressed = performance.now();
        while (!settled && performance.now() - this.progressed < shaderWarmerConfig.stallSeconds * 1000)
            await Promise.race([warming, wait(0.25)]);
    }

    /**
     * Waits until the GPU has done all it was asked for so far. A frame that compiles as it is drawn only hands its shaders
     * over: a busy machine is at them for seconds after, and shows nothing new meanwhile.
     */
    async caughtUp(): Promise<void> {
        const { backend } = this.renderer;
        if (!('device' in backend)) return;

        const device = backend.device as GPUDevice | null;
        await Promise.race([device?.queue.onSubmittedWorkDone(), wait(shaderWarmerConfig.passTimeoutSeconds)]);
    }

    private compile(root: Object3D, { target, camera }: ScenePass): Promise<void> {
        const { renderer, scene } = this;
        // three.js gathers what to compile as it is called, from what the camera sees, and compiles it later.
        const culled: Object3D[] = [];
        root.traverse((object) => {
            if (!object.frustumCulled) return;

            object.frustumCulled = false;
            culled.push(object);
        });
        const visible = root.visible;
        root.visible = true;
        const previous = renderer.getRenderTarget();
        renderer.setRenderTarget(target);
        const compiled = renderer.compileAsync(root, camera, scene, () => {
            this.progressed = performance.now();
        });
        renderer.setRenderTarget(previous);
        root.visible = visible;
        for (const object of culled) object.frustumCulled = true;
        return compiled;
    }
}
