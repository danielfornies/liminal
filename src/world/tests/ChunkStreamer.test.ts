import { type Layers, Mesh, Scene } from 'three';
import { casterLayer } from '../../construction/buildChunk';
import { hireDrawers } from '../../construction/drawers';
import { worldConfig } from '../../design/worldConfig';
import { MaterialLibrary } from '../../materials/MaterialLibrary';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { TextureBaker } from '../../materials/textures/TextureBaker';
import type { Vec3 } from '../../types/geometry';
import { ChunkStreamer } from '../ChunkStreamer';
import { chunkKey } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

/** How many chunks loading asks textures of at once, and how many it leaves for later, where no texture is ever baked. */
const askedRound = (layout: WorldLayout) => {
    const never = vi.spyOn(TextureBaker.prototype, 'bake').mockReturnValue(new Promise(() => undefined));
    const library = new MaterialLibrary(createSharedUniforms(), 1, 0.25, { textures: 1 });
    const [atOnce, later] = [vi.spyOn(library, 'prepare'), vi.spyOn(library, 'prepareAfar')];
    const streamer = new ChunkStreamer(new Scene(), layout, library, 0.5, hireDrawers(1));
    const eye: Vec3 = [8, layout.commitInfo({ x: 0, z: 0 }).elevation + worldConfig.eyeHeight, 8];
    streamer.surround([8, 8], [eye]);
    // Making a material asks for its texture too, one at a time.
    const ofRooms = atOnce.mock.calls.filter(([keys]) => [...keys].length > 1).length;
    never.mockRestore();
    return { atOnce: ofRooms, later: later.mock.calls.length, pending: streamer.pendingCount };
};

describe('the chunks loading waits for', () => {
    test('leave out, behind the walls of the bedroom, those further off than its window shows', () => {
        const { atOnce, later, pending } = askedRound(new WorldLayout(7, emptySave()));
        expect(later).toBeGreaterThan(15);
        expect(atOnce).toBeLessThanOrEqual(14);
        expect(pending).toBeGreaterThanOrEqual(later);
    });

    test('are all that are in range where the land lies open to the eye', () => {
        const { later } = askedRound(new WorldLayout(5, emptySave(), { zone: 'downs' }));
        expect(later).toBe(0);
    });
});

describe('a view drawn with only the chunks in sight', () => {
    const scene = new Scene();
    const layout = new WorldLayout(5, emptySave(), { zone: 'courtyard' });
    const never = vi.spyOn(TextureBaker.prototype, 'bake').mockReturnValue(new Promise(() => undefined));
    const library = new MaterialLibrary(createSharedUniforms(), 1, 0.25, { textures: 1 });
    const streamer = new ChunkStreamer(scene, layout, library, 0.5, hireDrawers(1));
    for (const x of [0, 1, 2]) streamer.ensure({ x, z: 0 });
    never.mockRestore();
    const seen = new Set([chunkKey({ x: 0, z: 0 })]);
    const groups = [...streamer.chunks].map(({ group, coordinates }) => ({
        group,
        isSeen: seen.has(chunkKey(coordinates)),
    }));

    /** The layers of every mesh still in the scene, of the rooms in sight or of those out of it. */
    const layersOf = (isSeen: boolean) => {
        const found: { layers: Layers; castShadow: boolean }[] = [];
        for (const each of groups.filter((group) => group.isSeen === isSeen))
            each.group.traverseVisible((object) => {
                if (object instanceof Mesh) found.push(object);
            });
        return found;
    };

    test('leaves the others out altogether, and puts them back', () => {
        const before = layersOf(false).length;
        expect(before).toBeGreaterThan(0);
        streamer.drawOnly(seen, false, () => {
            expect(layersOf(false)).toHaveLength(0);
            expect(layersOf(true).length).toBeGreaterThan(0);
        });
        expect(layersOf(false)).toHaveLength(before);
    });

    test('leaves the others to the sun where its shadows are due, and puts them back', () => {
        const masks = () => layersOf(false).map(({ layers }) => layers.mask);
        const before = masks();
        streamer.drawOnly(seen, true, () => {
            const casting = layersOf(false).filter(({ castShadow }) => castShadow);
            expect(casting.length).toBeGreaterThan(0);
            for (const { layers } of casting) expect(layers.mask).toBe(1 << casterLayer);
            for (const { layers, castShadow } of layersOf(false)) if (!castShadow) expect(layers.mask).toBe(0);
        });
        expect(masks()).toEqual(before);
    });
});
