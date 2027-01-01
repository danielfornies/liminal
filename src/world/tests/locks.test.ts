import { drawChunk } from '../../construction/buildChunk';
import { landHeight } from '../../design/elevation';
import { placeOf } from '../../design/journey';
import { deepPlaces } from '../../design/seaLock';
import { worldConfig } from '../../design/worldConfig';
import { zones } from '../../design/zones';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

const size = worldConfig.chunkSize;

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

/** The locks deep places have of their own, but for the way out of a cove, which may let out beside any room under a roof. */
const deepLocksOf = (layout: WorldLayout) => {
    const beds = Object.values(layout.save.waysOut ?? {}).flatMap((way) => (way ? [chunkKey(way.bed)] : []));
    return locksOf(layout).filter(({ sea }) => !beds.includes(chunkKey(sea)));
};

describe('locks between the sea and the dry', () => {
    const dreams = [5, 11].map((seed) => walked(seed, (layout) => deepLocksOf(layout).length > 0));

    it('stand beside deep places, and let out on the bed off the shore of somewhere else', () => {
        for (const layout of dreams) {
            const locks = deepLocksOf(layout);
            expect(locks.length).toBeGreaterThan(0);
            for (const { sea, room, opens } of locks) {
                const beside = neighborOf(room, opens);
                expect(deepPlaces).toContain(layout.zoneOf(beside));
                const lockRoom =
                    layout.zoneOf(beside) === 'metro'
                        ? { zone: 'metro', archetype: 'metroFloodRoom' }
                        : { zone: 'service', archetype: 'lockRoom' };
                expect(layout.chunk(room)).toMatchObject(lockRoom);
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

    it('are about as deep at the one end as at the other, never above the ground, with roofs next door and mostly round about', () => {
        for (const layout of dreams)
            for (const { sea, room, opens } of locksOf(layout)) {
                const { x, z } = neighborOf(room, opens);
                const level = layout.elevation({ x, z });
                expect(Math.abs(level - layout.elevation(sea))).toBeLessThanOrEqual(13.5);
                expect(level).toBeLessThanOrEqual(landHeight(layout.seed, [(x + 0.5) * size, (z + 0.5) * size]));
                const round = [-2, -1, 0, 1, 2].flatMap((dx) =>
                    [-2, -1, 0, 1, 2].map((dz) => ({ x: x + dx, z: z + dz })),
                );
                const walked = round.filter((chunk) => layout.journey && placeOf(layout.journey, chunk));
                const roofed = walked.filter((chunk) => zones[layout.zoneOf(chunk)].enclosure === 'indoor');
                expect(roofed.length / walked.length).toBeGreaterThan(0.5);
                for (const side of sides) {
                    const beside = neighborOf({ x, z }, side);
                    if (layout.journey && placeOf(layout.journey, beside)) expect(roofed).toContainEqual(beside);
                }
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

    it('are settled for good once met, and read back from the save', () => {
        for (const layout of dreams) {
            const [{ sea, room }] = locksOf(layout);
            layout.commitInfo(sea);
            const saved = parseSave(JSON.parse(JSON.stringify(layout.save)));
            expect(saved.locks).toEqual(layout.save.locks);

            const again = new WorldLayout(layout.seed, saved);
            expect(again.lockRoomOf(sea)).toEqual(room);
            expect(again.commitInfo(room)).toEqual(layout.commitInfo(room));
        }
    });

    it('are met from the sea too, by whoever walks down to one before they come to its other end', () => {
        const steps = (['brutalist', 'cave', 'sewer', 'catacombs'] as const).map((zone) => ({ zone }));
        const layout = new WorldLayout(5, { ...emptySave(), steps });
        const [outX, outZ] = layout.outToSea;
        const beds = [...(layout.journey?.places.keys() ?? [])].flatMap((key) => {
            const [x, z] = key.split(',').map(Number);
            return [6, 9, 12].map((out) => ({ x: Math.round(x + outX * out), z: Math.round(z + outZ * out) }));
        });
        const met = beds.find((bed) => {
            if (!layout.isSea(bed) || layout.chunk(bed).archetype !== 'seaHatch') return false;

            layout.commitInfo(bed);
            return layout.lockRoomOf(bed) !== undefined;
        });
        expect(met).toBeDefined();
    });
});
