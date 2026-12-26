import { Object3D, PerspectiveCamera, RenderTarget, Scene, type WebGPURenderer } from 'three/webgpu';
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
