import { Scene } from 'three';
import { worldConfig } from '../../design/worldConfig';
import { MaterialLibrary } from '../../materials/MaterialLibrary';
import { createSharedUniforms } from '../../materials/sharedUniforms';
import { TextureBaker } from '../../materials/textures/TextureBaker';
import type { Vec3 } from '../../types/geometry';
import { ChunkStreamer } from '../ChunkStreamer';
import { WorldLayout } from '../WorldLayout';
import { emptySave } from '../worldSave';

/** How many chunks loading asks textures of at once, and how many it leaves for later, where no texture is ever baked. */
const askedRound = (layout: WorldLayout) => {
    const never = vi.spyOn(TextureBaker.prototype, 'bake').mockReturnValue(new Promise(() => undefined));
    const library = new MaterialLibrary(createSharedUniforms(), 1, 0.25, 1);
    const [atOnce, later] = [vi.spyOn(library, 'prepare'), vi.spyOn(library, 'prepareAfar')];
    const streamer = new ChunkStreamer(new Scene(), layout, library, 0.5, 1);
    const eye: Vec3 = [8, layout.commitInfo({ x: 0, z: 0 }).elevation + worldConfig.eyeHeight, 8];
    streamer.surround([8, 8], [eye]);
    // Making a material asks for its texture too, one at a time.
    const ofRooms = atOnce.mock.calls.filter(([keys]) => [...keys].length > 1).length;
    never.mockRestore();
    return { atOnce: ofRooms, later: later.mock.calls.length, pending: streamer.pendingCount };
};

describe('the chunks loading waits for', () => {
    test('leave out, behind the walls of the bedroom, those further off', () => {
        const { atOnce, later, pending } = askedRound(new WorldLayout(7, emptySave()));
        expect(later).toBeGreaterThan(15);
        expect(atOnce).toBeLessThanOrEqual(12);
        expect(pending).toBeGreaterThanOrEqual(later);
    });

    test('are all that are in range where the land lies open to the eye', () => {
        const { later } = askedRound(new WorldLayout(5, emptySave(), { zone: 'downs' }));
        expect(later).toBe(0);
    });
});
