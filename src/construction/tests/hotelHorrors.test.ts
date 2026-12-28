import type { ArchetypeId } from '../../design/archetypes';
import { archetypes } from '../../design/archetypes';
import { type HotelHorror, hotelHorrorOf, hotelHorrors } from '../../design/hotelHorrors';
import { qualityPresets } from '../../rendering/quality';
import type { ChunkInfo } from '../../types/chunk';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { buildShell } from '../shell';
import { build, checkRooms } from './archetypeChecks';

const staged = [
    'longCorridor',
    'hotelCorridor',
    'guestRooms',
    'hotelWing',
    'apartmentFloor',
    'hotelFloors',
    'endlessLobby',
    'grandReception',
] as const satisfies readonly ArchetypeId[];

/** Rooms of `archetype` in hotels of one star, two for each thing that can be wrong with a wing. */
const roomsOf = (archetype: ArchetypeId): ChunkInfo[] => {
    const found = new Map<HotelHorror, ChunkInfo[]>(hotelHorrors.map((horror) => [horror, []]));
    for (let seed = 1; seed < 400 && [...found.values()].some((infos) => infos.length < 2); seed++) {
        const layout = new WorldLayout(seed, emptySave(), { zone: 'hotel', archetype, stars: 1 });
        const info = layout.commitInfo({ x: 3, z: 4 });
        const horror = hotelHorrorOf(info);
        const infos = horror && found.get(horror);
        if (infos && infos.length < 2) infos.push(info);
    }
    return [...found.values()].flat();
};

describe.each(staged)('%s of one star', (archetype) => {
    const infos = roomsOf(archetype);

    it('is met with everything that can be wrong with it', () => {
        expect(new Set(infos.map(hotelHorrorOf)).size).toBe(hotelHorrors.length);
    });

    checkRooms(archetype, () => infos.map((info) => ({ info, context: build(info) })));

    it('stays within the budget of a chunk', () => {
        for (const info of infos) {
            const context = new ChunkContext(info, qualityPresets.high.geometryDetail);
            archetypes[archetype].build(context);
            buildShell(context);
            const triangles = context.mesh.entries().reduce((sum, entry) => sum + entry.positions.length / 9, 0);
            const where = `${hotelHorrorOf(info)} seed ${info.worldSeed}`;
            expect(triangles, where).toBeLessThan(150_000);
            expect(context.contents().fixtures.length, where).toBeLessThanOrEqual(32);
        }
    });
});
