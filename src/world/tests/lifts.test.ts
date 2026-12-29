import { drawChunk } from '../../construction/buildChunk';
import { hasLiftHeads, liftHeads } from '../../design/deepLift';
import { parseSteps } from '../../design/dreamSteps';
import { placeOf } from '../../design/journey';
import type { ChunkCoordinates } from '../../types/world';
import { chunkKey, chunkOfKey, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

/** A dream of these places, walked from end to end by the middle of its band. */
const walked = (seed: number, words: string): WorldLayout => {
    const layout = new WorldLayout(seed, { ...emptySave(), steps: parseSteps(words).steps });
    void layout.exit;
    const along = new Map<number, ChunkCoordinates>();
    for (const [key, place] of layout.journey?.places ?? []) {
        const at = Math.round(place.along);
        if (place.deadEnd === undefined && at >= 0 && !along.has(at)) along.set(at, chunkOfKey(key));
    }
    for (const [, room] of [...along].sort(([a], [b]) => a - b)) {
        layout.dreamAhead(room);
        layout.commitInfo(room);
    }
    return layout;
};

const liftsOf = ({ save }: WorldLayout) =>
    Object.entries(save.lifts ?? {}).map(([key, below]) => ({ above: chunkOfKey(key), ...below }));

describe('lifts out of the metro', () => {
    const dreams = [
        walked(8, 'metro,winter,metro'),
        walked(9, 'cornfield,metro,field'),
        walked(2, 'metro,forest,metro'),
        walked(6, 'forest,metro,winter'),
    ];
    const lifts = dreams.flatMap((layout) => liftsOf(layout).map((lift) => ({ layout, ...lift })));

    it('lead from a lobby off a line up to a hut in open country, far along the walk', () => {
        expect(lifts.length).toBeGreaterThan(4);
        for (const { layout, above, room, opens } of lifts) {
            const { zone, archetype } = layout.chunk(above);
            expect(hasLiftHeads(zone) && archetype).toBe(liftHeads[zone as keyof typeof liftHeads]);
            expect(layout.chunk(room)).toMatchObject({ zone: 'metro', archetype: 'metroLiftLobby' });
            expect(layout.zoneOf(neighborOf(room, opens))).toBe('metro');
            const [from, to] = [neighborOf(room, opens), above].map(
                (chunk) => (layout.journey && placeOf(layout.journey, chunk)?.along) ?? Number.NaN,
            );
            expect(Math.abs(from - to)).toBeGreaterThanOrEqual(7);
        }
    });

    it('go to one another from either end', () => {
        for (const { layout, above, room } of lifts) {
            expect(layout.liftFarEnd(above)).toEqual(room);
            expect(layout.liftFarEnd(room)).toEqual(above);
        }
        expect(new Set(lifts.map(({ room }) => chunkKey(room))).size).toBe(lifts.length);
    });

    it('stand with a car at each end, and one door from the lobby onto the line on its own level', () => {
        for (const { layout, above, room, opens } of lifts) {
            for (const end of [above, room])
                expect(drawChunk(layout.commitInfo(end)).contents.lock).toMatchObject({ end: 'lift' });
            // Both cars look out of their doors by the turn they say they have, or whoever rode would come out facing its wall.
            for (const end of [above, room]) {
                const { lock, doors } = drawChunk(layout.commitInfo(end)).contents;
                const door = doors.find(({ key }) => lock?.end === 'lift' && key === lock.doors.lift);
                if (!lock || !door) throw new Error('The end has no lift');

                const turn = (lock.turns * Math.PI) / 2;
                const [x, z] = [door.center[0] - lock.middle[0], door.center[1] - lock.middle[2]];
                expect(x * Math.sin(turn) + z * Math.cos(turn)).toBeGreaterThan(1.3);
            }
            const { edges, record } = layout.commitInfo(room);
            for (const [side, { shape }] of Object.entries(edges))
                expect(shape.kind).toBe(side === opens ? 'door' : 'wall');
            expect(record.elevation).toBeCloseTo(layout.elevation(neighborOf(room, opens)));
        }
    });

    it('are read back from the save as they were', () => {
        for (const layout of dreams) {
            const saved = parseSave(JSON.parse(JSON.stringify(layout.save)));
            expect(saved.lifts).toEqual(layout.save.lifts);
            const again = new WorldLayout(layout.seed, saved);
            for (const { above, room } of liftsOf(layout)) expect(again.liftFarEnd(above)).toEqual(room);
        }
    });

    it('are in no world that has no metro', () => {
        const layout = walked(8, 'forest,street,winter');
        expect(layout.save.lifts).toBeUndefined();
    });
});
