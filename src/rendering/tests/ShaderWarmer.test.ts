import {
    BoxGeometry,
    Group,
    Mesh,
    MeshBasicNodeMaterial,
    Object3D,
    PerspectiveCamera,
    RenderTarget,
    Scene,
    type WebGPURenderer,
} from 'three/webgpu';
import { ShaderWarmer } from '../ShaderWarmer';

/** A warmer whose renderer notes the names of what it compiles, and fails on whatever is called `broken`. */
const warmerNoting = (compiled: string[]): ShaderWarmer => {
    const renderer = {
        getRenderTarget: () => null,
        setRenderTarget: () => undefined,
        compileAsync: async (root: Object3D) => {
            compiled.push(root.name);
            if (root.name === 'broken') throw new Error('No such shader');
        },
    } as unknown as WebGPURenderer;
    return new ShaderWarmer(renderer, new Scene(), () => [
        { target: new RenderTarget(), camera: new PerspectiveCamera() },
    ]);
};

const named = (name: string): Object3D => Object.assign(new Object3D(), { name });

describe('warming shaders', () => {
    test('the room the player is nearest to by then goes first', async () => {
        const compiled: string[] = [];
        const warmer = warmerNoting(compiled);
        let left = 2;
        await Promise.all([
            warmer.warm(named('left behind'), undefined, () => left),
            warmer.warm(named('far'), undefined, () => 40),
            warmer.warm(named('ahead'), undefined, () => 8),
            Promise.resolve().then(() => {
                left = 60;
            }),
        ]);
        expect(compiled.indexOf('ahead')).toBeLessThan(compiled.indexOf('far'));
        expect(compiled).toHaveLength(3);
    });

    test('what is no longer wanted when its turn comes is left out', async () => {
        const compiled: string[] = [];
        const warmer = warmerNoting(compiled);
        await Promise.all([warmer.warm(named('kept')), warmer.warm(named('gone'), () => false)]);
        expect(compiled).toEqual(['kept']);
    });

    test('one that fails to compile holds up none after it', async () => {
        const compiled: string[] = [];
        const warmer = warmerNoting(compiled);
        const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        await Promise.all([warmer.warm(named('broken')), warmer.warm(named('next'))]);
        logged.mockRestore();
        expect(compiled).toEqual(['broken', 'next']);
    });
});

describe('trying surfaces out', () => {
    /** A warmer whose renderer notes the surfaces shown in each picture it draws. */
    const warmerDrawing = (scene: Scene, pictures: string[][], done = async () => undefined): ShaderWarmer => {
        const renderer = {
            backend: { device: { queue: { onSubmittedWorkDone: done } } },
            getRenderTarget: () => null,
            setRenderTarget: () => undefined,
            compileAsync: async () => undefined,
            render: (drawn: Scene) => {
                const shown: string[] = [];
                drawn.traverseVisible((object) => {
                    if (object instanceof Mesh && object.layers.mask !== 0) shown.push(object.name);
                });
                pictures.push(shown);
            },
        } as unknown as WebGPURenderer;
        const pass = { target: new RenderTarget(4, 4), camera: new PerspectiveCamera() };
        return new ShaderWarmer(renderer, scene, () => [pass]);
    };
    const surface = (name: string, material = new MeshBasicNodeMaterial()): Mesh =>
        Object.assign(new Mesh(new BoxGeometry(), material), { name });

    test('each is drawn once, a few at a time, with nothing else of the scene', async () => {
        const scene = new Scene().add(surface('already there'));
        const pictures: string[][] = [];
        const room = new Group().add(...['a', 'b', 'c', 'd'].map((name) => surface(name)));
        await warmerDrawing(scene, pictures).warm(room);
        expect(pictures).toEqual([
            ['a', 'b'],
            ['c', 'd'],
        ]);
    });

    test('a material met before is not drawn again', async () => {
        const pictures: string[][] = [];
        const warmer = warmerDrawing(new Scene(), pictures);
        const stone = new MeshBasicNodeMaterial();
        await warmer.warm(new Group().add(surface('first', stone), surface('second', stone)));
        await warmer.warm(new Group().add(surface('third', stone)));
        expect(pictures).toEqual([['first']]);
    });

    test('the whole scene can be warmed at once', async () => {
        const complained = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const pictures: string[][] = [];
        const scene = new Scene().add(surface('a'), surface('b'));
        await warmerDrawing(scene, pictures).warm(scene);
        expect(complained).not.toHaveBeenCalled();
        complained.mockRestore();
        expect(pictures).toEqual([['a', 'b']]);
        expect(scene.parent).toBeNull();
    });

    test('loading waits for a card that is slow over them', async () => {
        vi.useFakeTimers();
        const slowly = () => new Promise<undefined>((resolve) => setTimeout(resolve, 9000));
        const pictures: string[][] = [];
        const scene = new Scene().add(...['a', 'b', 'c', 'd'].map((name) => surface(name)));
        const warmer = warmerDrawing(scene, pictures, slowly);
        const waited = warmer.settledOrStalled(warmer.warm(scene)).then(() => pictures.flat().length);
        await vi.advanceTimersByTimeAsync(40_000);
        vi.useRealTimers();
        expect(await waited).toBe(4);
    });

    test('the scene is left as it was', async () => {
        const there = surface('already there');
        const scene = new Scene().add(there);
        const hidden = surface('hidden');
        hidden.visible = false;
        await warmerDrawing(scene, []).warm(hidden);
        expect(scene.children).toEqual([there]);
        expect(there.layers.mask).toBe(1);
        expect(hidden.visible).toBe(false);
        expect(hidden.frustumCulled).toBe(true);
    });
});
