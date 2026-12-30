import { describe, expect, test } from 'vitest';
import { type ArchetypeId, archetypes } from '../../design/archetypes';
import { roomShapes } from '../../design/roomShapes';
import { typedKeys } from '../../shared/objects';
import type { ChunkInfo } from '../../types/chunk';
import { type ZoneId, zoneIds } from '../../types/world';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { shapeRoom } from '../elements/roomShape';

/** Rooms of `archetype` with nothing built in them, as the layout hands them out. */
const bareRooms = (archetype: ArchetypeId): ChunkInfo[] => {
    const layout = new WorldLayout(19, emptySave(), { zone: archetypes[archetype].zone, archetype });
    return Array.from({ length: 48 }, (_, index) =>
        layout.commitInfo({ x: 3 + (index % 8), z: 4 + Math.floor(index / 8) }),
    );
};

const massesIn = (info: ChunkInfo) => {
    const context = new ChunkContext(info);
    shapeRoom(context);
    return context.contents().colliders.length;
};

const shapedZones = zoneIds.filter((zone) => roomShapes[zone]);
const roomOf = (zone: ZoneId): ArchetypeId =>
    typedKeys(archetypes).find((id) => archetypes[id].zone === zone) as ArchetypeId;

describe('the shape of a hall', () => {
    test.each(shapedZones)('is cut in halls of %s', (zone) => {
        const shaped = bareRooms(roomOf(zone)).filter((info) => massesIn(info) > 0);
        expect(shaped.length).toBeGreaterThan(0);
    });

    test('is left as it was where the room was built before halls had one', () => {
        for (const info of bareRooms('spaColonnade')) {
            const { shaped: _, ...record } = info.record;
            expect(massesIn({ ...info, record })).toBe(0);
        }
    });
});
