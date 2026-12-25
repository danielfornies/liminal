import { drawChunk } from '../../construction/buildChunk';
import { archetypes } from '../../design/archetypes';
import { deepPlaces } from '../../design/seaLock';
import type { ChunkCoordinates } from '../../types/world';
import { neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

/** A dream walked by the middle of its band as far as its locks are settled, or `rooms` rooms of it. */
const walked = (seed: number, enough: (layout: WorldLayout) => boolean, rooms = 260) => {
    const layout = new WorldLayout(seed, emptySave());
    void layout.exit;
    const along = new Map<number, ChunkCoordinates>();
    for (const [key, place] of layout.journey?.places ?? []) {
        const [x, z] = key.split(',').map(Number);
        const at = Math.round(place.along);
        if (place.deadEnd === undefined && at >= 0 && !along.has(at)) along.set(at, { x, z });
    }
    const way = [...along].sort(([a], [b]) => a - b).map(([, room]) => room);
    for (const room of way.slice(0, rooms)) {
        layout.dreamAhead(room);
        layout.commitInfo(room);
        if (enough(layout)) break;
    }
    return layout;
};

const locksOf = ({ save }: WorldLayout) =>
    Object.entries(save.locks ?? {}).map(([key, lock]) => {
        const [x, z] = key.split(',').map(Number);
        return { sea: { x, z }, ...lock };
    });

describe('locks between the sea and the dry', () => {
    const dreams = [5, 11].map((seed) => walked(seed, (layout) => locksOf(layout).length > 0));

    it('stand beside deep places, and let out on the bed off the shore of somewhere else', () => {
        for (const layout of dreams) {
            const locks = locksOf(layout);
            expect(locks.length).toBeGreaterThan(0);
            for (const { sea, room, opens } of locks) {
                const beside = neighborOf(room, opens);
                expect(deepPlaces).toContain(layout.zoneOf(beside));
                expect(layout.chunk(room)).toMatchObject({ zone: 'service', archetype: 'lockRoom' });
                expect(layout.chunk(sea)).toMatchObject({ zone: 'sea', archetype: 'seaHatch' });
                expect(layout.lockRoomOf(sea)).toEqual(room);
                expect(layout.lockSeaOf(room)).toEqual(sea);
            }
        }
    });

    it('have one door, onto a room at their own level', () => {
        for (const layout of dreams)
            for (const { room, opens } of locksOf(layout)) {
                const info = layout.commitInfo(room);
                for (const [side, { shape }] of Object.entries(info.edges))
                    expect(shape.kind).toBe(side === opens ? 'door' : 'wall');
                expect(info.record.elevation).toBeCloseTo(layout.elevation(neighborOf(room, opens)));
            }
    });

    it('show at the bottom of the sea the colour of the place they let out into', () => {
        for (const layout of dreams)
            for (const { sea, room, opens } of locksOf(layout))
                expect(layout.commitInfo(sea).letsInto).toBe(layout.zoneOf(neighborOf(room, opens)));
    });

    it('stand with the door open towards whoever comes down from the shore', () => {
        for (const layout of dreams)
            for (const { sea } of locksOf(layout)) {
                const { lock } = drawChunk(layout.commitInfo(sea)).contents;
                expect(lock?.end).toBe('sea');
                if (!lock) return;

                const turn = (lock.turns * Math.PI) / 2;
                const [x, , z] = lock.middle;
                const outAt = (along: number) =>
                    layout.seaAt([x + Math.sin(turn) * along, z + Math.cos(turn) * along], 0).out;
                expect(outAt(8)).toBeLessThan(outAt(-8));
            }
    });

    it('stand on the bed only where they have somewhere to let out', () => {
        const layout = walked(21, () => false, 60);
        const near = [...(layout.journey?.places ?? [])].flatMap(([key, { along }]) => {
            const [x, z] = key.split(',').map(Number);
            return along > 50 && along < 60 ? [-12, -9, -6].map((d) => ({ x: x + d, z })) : [];
        });
        const foreseen = near.filter((bed) => layout.isSea(bed) && layout.chunk(bed).archetype === 'seaHatch');
        for (const bed of near) if (layout.isSea(bed)) layout.commitInfo(bed);
        expect(foreseen.some((bed) => layout.chunk(bed).archetype !== 'seaHatch')).toBe(true);
        for (const [key, { archetype }] of Object.entries(layout.save.chunks))
            if (archetype === 'seaHatch') expect(layout.save.locks).toHaveProperty([key]);
    });

    it('are settled for good once met from the sea, and read back from the save', () => {
        const layout = walked(7, () => false, 60);
        const { offshore } = archetypes.seaHatch;
        expect(offshore?.deep).toBeDefined();
        const rooms = [...(layout.journey?.places ?? [])].filter(([, { along }]) => along > 6 && along < 30);
        const near = rooms.flatMap(([key]) => {
            const [x, z] = key.split(',').map(Number);
            return [-9, -7, -5, 5, 7, 9].flatMap((d) => [
                { x: x + d, z },
                { x, z: z + d },
            ]);
        });
        const hatch = near.find((chunk) => layout.isSea(chunk) && layout.chunk(chunk).archetype === 'seaHatch');
        expect(hatch).toBeDefined();
        if (!hatch) return;

        layout.commitInfo(hatch);
        const room = layout.lockRoomOf(hatch);
        expect(room).toBeDefined();
        const saved = parseSave(JSON.parse(JSON.stringify(layout.save)));
        expect(saved.locks).toEqual(layout.save.locks);
        if (!room) return;

        const again = new WorldLayout(7, saved);
        expect(again.lockRoomOf(hatch)).toEqual(room);
        expect(again.commitInfo(room)).toEqual(layout.commitInfo(room));
    });
});
