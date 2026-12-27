import type { Mesh, Texture } from 'three';
import { MaterialLibrary, textureKeeping } from '../MaterialLibrary';
import { createSharedUniforms } from '../sharedUniforms';

const { keepsFor } = textureKeeping;

/** A library whose textures are all baked in place, and the texture it draws a material with. */
const libraryWith = async (...keys: Parameters<MaterialLibrary['get']>[0][]) => {
    const library = new MaterialLibrary(createSharedUniforms(), 1, 0.25);
    library.prepare(keys);
    const maps = keys.map((key) => () => (library.get(key) as unknown as Mesh['material'] & { map: Texture }).map);
    await library.settle(() => undefined);
    return { library, maps };
};
const sideOf = (texture: Texture) => (texture.image as { width: number }).width;

describe('the textures of places left behind', () => {
    test('are put away once nothing has drawn them for a while, and those still drawn are kept', async () => {
        const { library, maps } = await libraryWith('bedroomWallpaper', 'bedroomRug');
        const [paper, rug] = maps.map((map) => map());
        const full = sideOf(paper);
        library.tidy(new Set([paper, rug]), 0);
        library.tidy(new Set([rug]), keepsFor - 1);
        expect(sideOf(paper)).toBe(full);
        library.tidy(new Set([rug]), keepsFor + 1);
        expect(sideOf(paper)).toBe(1);
        expect(sideOf(rug)).toBeGreaterThan(1);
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
