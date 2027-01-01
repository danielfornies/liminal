import { Color, type Mesh, type Texture } from 'three';
import { MaterialLibrary, textureKeeping } from '../MaterialLibrary';
import { meanColors } from '../meanColors';
import { createSharedUniforms } from '../sharedUniforms';
import { TextureBaker } from '../textures/TextureBaker';

const { keepsFor, keepsLeast } = textureKeeping;

/** A library whose textures are all baked in place, and the texture it draws a material with. */
const libraryWith = async (...keys: Parameters<MaterialLibrary['get']>[0][]) => {
    const library = new MaterialLibrary(createSharedUniforms(), 1, 0.25, { textures: 1 });
    library.prepare(keys);
    const maps = keys.map((key) => () => (library.get(key) as unknown as Mesh['material'] & { map: Texture }).map);
    await library.settle(() => undefined);
    return { library, maps };
};
const sideOf = (texture: Texture) => (texture.image as { width: number }).width;

describe('the textures of places left behind', () => {
    test('are put away once nothing has drawn them for a while, and those still drawn are kept', async () => {
        const { library, maps } = await libraryWith(
            'bedroomWallpaper',
            'bedroomRug',
            'slate',
            'galleryWhite',
            'saltBrick',
        );
        const [paper, ...rest] = maps.map((map) => map());
        const full = sideOf(paper);
        library.tidy(new Set([paper, ...rest]), 0);
        library.tidy(new Set(rest), keepsFor - 1);
        expect(sideOf(paper)).toBe(full);
        library.tidy(new Set(rest), keepsFor + 1);
        expect(sideOf(paper)).toBe(1);
        for (const texture of rest) expect(sideOf(texture)).toBeGreaterThan(1);
    });

    test('are put away sooner where they take much beside what is drawn, the longest unused first', async () => {
        const { library, maps } = await libraryWith(
            'bedroomWallpaper',
            'bedroomRug',
            'slate',
            'galleryWhite',
            'saltBrick',
        );
        const [paper, rug, ...rest] = maps.map((map) => map());
        library.tidy(new Set([paper, rug, ...rest]), 0);
        library.tidy(new Set([paper]), 10);
        library.tidy(new Set([paper]), keepsLeast - 1);
        for (const texture of [rug, ...rest]) expect(sideOf(texture)).toBeGreaterThan(1);
        library.tidy(new Set([paper]), keepsLeast + 1);
        for (const texture of [rug, ...rest]) expect(sideOf(texture)).toBe(1);
        expect(sideOf(paper)).toBeGreaterThan(1);
    });

    test('are read again before a room that needs them is ready, in the same texture', async () => {
        const { library, maps } = await libraryWith('bedroomWallpaper');
        const paper = maps[0]();
        const full = sideOf(paper);
        library.tidy(new Set(), 0);
        library.tidy(new Set(), keepsFor + 1);
        expect(library.prepare(['bedroomWallpaper'])).toBe(false);
        await library.settle(() => undefined);
        expect(library.prepare(['bedroomWallpaper'])).toBe(true);
        expect(maps[0]()).toBe(paper);
        expect(sideOf(paper)).toBe(full);
    });

    test('come back for another material than the one they were first baked for', async () => {
        const { library, maps } = await libraryWith('outerSlate', 'slate');
        const [slate] = maps.map((map) => map());
        const baked = vi.spyOn(TextureBaker.prototype, 'bake');
        library.tidy(new Set(), 0);
        library.tidy(new Set(), keepsFor + 1);
        expect(sideOf(slate)).toBe(1);
        library.prepare(['slate']);
        await library.settle(() => undefined);
        expect(sideOf(slate)).toBeGreaterThan(1);
        expect(baked.mock.calls.map(([key]) => key)).toEqual(['outerSlate']);
        baked.mockRestore();
    });

    test('are not asked for over and over where they cannot be read again', async () => {
        const { library } = await libraryWith('bedroomWallpaper');
        const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const baked = vi.spyOn(TextureBaker.prototype, 'bake').mockRejectedValue(new Error('no'));
        library.tidy(new Set(), 0);
        library.tidy(new Set(), keepsFor + 1);
        for (let i = 0; i < 3; i++) {
            library.prepare(['bedroomWallpaper']);
            await library.settle(() => undefined);
        }
        expect(library.prepare(['bedroomWallpaper'])).toBe(true);
        expect(baked).toHaveBeenCalledTimes(1);
        baked.mockRestore();
        said.mockRestore();
    });

    test('come back by themselves where something draws them after all', async () => {
        const { library, maps } = await libraryWith('bedroomWallpaper');
        const paper = maps[0]();
        library.tidy(new Set(), 0);
        library.tidy(new Set(), keepsFor + 1);
        library.tidy(new Set([paper]), keepsFor + 2);
        await library.settle(() => undefined);
        expect(sideOf(paper)).toBeGreaterThan(1);
    });
});

describe('what is only seen from far off', () => {
    test('is ready in its colours before its textures are, and loading does not wait on them', async () => {
        const library = new MaterialLibrary(createSharedUniforms(), 1, 0.25, { textures: 1 });
        await library.settle(() => undefined);
        const never = vi.spyOn(TextureBaker.prototype, 'bake').mockReturnValue(new Promise(() => undefined));
        expect(library.prepareAfar(['bedroomWallpaper'])).toBe(true);
        expect(never).toHaveBeenCalledTimes(1);
        await library.settle(() => undefined);

        const [, isAwaited] = never.mock.calls[0];
        expect(isAwaited()).toBe(false);
        expect(library.prepare(['bedroomWallpaper'])).toBe(false);
        expect(isAwaited()).toBe(true);
        expect(never).toHaveBeenCalledTimes(1);
        never.mockRestore();
    });

    test('has the colour it has once its textures are baked', async () => {
        const [before, after] = [0, 1].map(() => new MaterialLibrary(createSharedUniforms(), 1, 0.25, { textures: 1 }));
        after.prepare(['bedroomWallpaper']);
        await after.settle(() => undefined);
        const [foretold, baked] = [before, after].map((library) => library.distantColor('bedroomWallpaper'));
        expect(foretold.r).toBeCloseTo(baked.r, 2);
        expect(foretold.g).toBeCloseTo(baked.g, 2);
        expect(foretold.b).toBeCloseTo(baked.b, 2);
    });

    test('is darker by the share of it that stands under water', () => {
        const library = new MaterialLibrary(createSharedUniforms(), 1, 0.25, { textures: 1 });
        const dry = new Color(`#${meanColors.wetAsphalt}`);
        expect(library.distantColor('wetAsphalt').r).toBeLessThan(dry.r * 0.85);
        expect(library.distantColor('wetAsphalt').r).toBeGreaterThan(dry.r * 0.7);
    });
});

test('tells when a material that is already shown gets its textures', async () => {
    const heard = vi.fn();
    const library = new MaterialLibrary(createSharedUniforms(), 1, 0.25, { textures: 1 }, heard);
    library.prepare(['bedroomWallpaper']);
    await library.settle(() => undefined);
    library.get('bedroomWallpaper');
    expect(heard).not.toHaveBeenCalled();

    library.get('outerSlate');
    await library.settle(() => undefined);
    expect(heard).toHaveBeenCalledTimes(1);
});
