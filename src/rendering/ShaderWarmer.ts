import type { Camera, Material, Mesh, Object3D, RenderTarget, Scene, WebGPURenderer } from 'three/webgpu';
import { withoutSunShadows } from './sunShadows';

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
    /**
     * How many surfaces are tried out at once, to begin with, and how long the graphics card may take over them, in
     * seconds, before fewer are, or up to `most` (see {@link ShaderWarmer.tryOut}).
     */
    tryOut: { atOnce: 2, most: 4, tooLong: 1.2, soon: 0.1 },
} as const;

/** The side of the picture surfaces are tried out in, in pixels: nobody sees it. */
const trialSide = 8;

const wait = (seconds: number) => new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));

const isSurface = (object: Object3D): object is Mesh => 'material' in object && 'geometry' in object;

/** What a surface's shader is made for besides its material: what its geometry holds, and how it is drawn. */
const kindOf = ({ geometry, type }: Mesh): string => [type, ...Object.keys(geometry.attributes)].join();

/**
 * Compiles the shaders part of the scene will be drawn with before it is shown, off the frame, so a room
 * coming into view never freezes the picture while its surfaces compile. Each material needs a shader for
 * every kind of target it is drawn into: the scene's own multisampled pass and the floor's mirror.
 *
 * Some graphics cards, those lent to virtual Macs among them, put off part of the work until a shader first draws, a
 * quarter of a second or more for each. A world's first frame then takes one job over ten seconds long, and macOS may
 * take the card away for it. So each new surface is also drawn once out of sight, a few at a time.
 */
export class ShaderWarmer {
    /** What waits for its turn: three.js keeps one compile's state at a time. */
    private readonly waiting: Warming[] = [];
    private isWorking = false;
    /** When a shader last finished compiling, in `performance.now()` milliseconds. */
    private progressed = performance.now();
    /** Whether the card is at surfaces drawn for the first time, which counts as getting on however long it takes. */
    private isTrying = false;
    private atOnce: number = shaderWarmerConfig.tryOut.atOnce;
    /** The kinds of surface tried out with each material, for each target they are drawn into. */
    private readonly tried = new WeakMap<RenderTarget, WeakMap<Material, Set<string>>>();
    private readonly trials = new WeakMap<RenderTarget, RenderTarget>();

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
            await this.tryOut(root, pass, wanted);
        }
    }

    /** Draws every kind of surface under `root` that was never drawn once, a few at a time, waiting for the card between. */
    private async tryOut(root: Object3D, pass: ScenePass, wanted: () => boolean): Promise<void> {
        if (!this.device) return;

        const { most, tooLong, soon } = shaderWarmerConfig.tryOut;
        const untried = this.untried(root, pass.target);
        while (untried.length > 0 && wanted()) {
            const started = performance.now();
            this.drawOnly(untried.splice(0, this.atOnce), root, pass);
            this.isTrying = true;
            await this.caughtUp();
            this.isTrying = false;
            this.progressed = performance.now();
            const seconds = (this.progressed - started) / 1000;
            if (seconds > tooLong) this.atOnce = Math.max(1, Math.floor(this.atOnce / 2));
            else if (seconds < soon) this.atOnce = Math.min(most, this.atOnce * 2);
        }
    }

    /** One surface of each kind under `root` not yet tried out for `target`, which counts them as tried from here on. */
    private untried(root: Object3D, target: RenderTarget): Mesh[] {
        const tried = this.tried.get(target) ?? new WeakMap<Material, Set<string>>();
        this.tried.set(target, tried);
        const found: Mesh[] = [];
        const look = (object: Object3D) => {
            if (object !== root && !object.visible) return;

            if (isSurface(object)) {
                const kind = kindOf(object);
                const fresh = [object.material].flat().filter((material) => !tried.get(material)?.has(kind));
                for (const material of fresh) tried.set(material, (tried.get(material) ?? new Set()).add(kind));
                if (fresh.length > 0) found.push(object);
            }
            object.children.forEach(look);
        };
        look(root);
        return found;
    }

    /** Draws `surfaces` of `root`, in view or not, and nothing else of the scene, in a small picture nobody sees. */
    private drawOnly(surfaces: Mesh[], root: Object3D, { target, camera }: ScenePass): void {
        const { renderer, scene } = this;
        const isApart = root !== scene && !root.parent;
        if (isApart) scene.add(root);
        const { visible } = root;
        root.visible = true;
        const kept = new Set<Object3D>(surfaces);
        const layers = new Map<Object3D, number>();
        scene.traverse((object) => {
            if (!isSurface(object) || kept.has(object)) return;

            layers.set(object, object.layers.mask);
            object.layers.mask = 0;
        });
        const culled = surfaces.filter((surface) => surface.frustumCulled);
        for (const surface of culled) surface.frustumCulled = false;
        const previous = renderer.getRenderTarget();
        renderer.setRenderTarget(this.trialOf(target));
        withoutSunShadows(scene, () => renderer.render(scene, camera));
        renderer.setRenderTarget(previous);
        for (const surface of culled) surface.frustumCulled = true;
        for (const [object, mask] of layers) object.layers.mask = mask;
        root.visible = visible;
        if (isApart) scene.remove(root);
    }

    /** A small target of the same make as `target`, which takes the same shaders. */
    private trialOf(target: RenderTarget): RenderTarget {
        const trial = this.trials.get(target) ?? target.clone();
        if (!this.trials.has(target)) trial.setSize(trialSide, trialSide);
        this.trials.set(target, trial);
        return trial;
    }

    private get device(): GPUDevice | undefined {
        const { backend } = this.renderer;
        return backend && 'device' in backend ? ((backend.device as GPUDevice | null) ?? undefined) : undefined;
    }

    /**
     * Waits until `warming` is done, or until no shader has finished compiling for `stallSeconds`. It never gives up on a
     * card still at the last surfaces it was handed: the whole view drawn on top of them is what loses the card.
     */
    async settledOrStalled(warming: Promise<void>): Promise<void> {
        let settled = false;
        void warming.then(() => {
            settled = true;
        });
        this.progressed = performance.now();
        const isStalled = () =>
            !this.isTrying && performance.now() - this.progressed >= shaderWarmerConfig.stallSeconds * 1000;
        while (!settled && !isStalled()) await Promise.race([warming, wait(0.25)]);
    }

    /**
     * Waits until the GPU has done all it was asked for so far. A frame that compiles as it is drawn only hands its shaders
     * over: a busy machine is at them for seconds after, and shows nothing new meanwhile.
     */
    async caughtUp(): Promise<void> {
        if (!this.device) return;

        await Promise.race([this.device.queue.onSubmittedWorkDone(), wait(shaderWarmerConfig.passTimeoutSeconds)]);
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
