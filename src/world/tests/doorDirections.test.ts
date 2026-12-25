import { doorConfig, planDoor } from '../../design/doors';
import { zones } from '../../design/zones';
import { type ChunkCoordinates, type Side, zoneIds } from '../../types/world';
import { chunkKey, chunksOfEdge, neighborOf } from '../chunkKeys';
import { WorldLayout } from '../WorldLayout';
import { emptySave, parseSave } from '../worldSave';

const seed = 32;

/** How many rooms are walked from the bedroom by the way on, each built as it is come to. */
const rooms = 26;

/** A world walked once, for every test here: laying one out is most of their work. */
const save = emptySave();
const layout = new WorldLayout(seed, save);
const walked: { chunk: ChunkCoordinates; onward: Side }[] = [];
for (let chunk: ChunkCoordinates = { x: 0, z: 0 }; walked.length < rooms; ) {
    const { onward } = layout.commitInfo(chunk);
    if (!onward) break;

    walked.push({ chunk, onward });
    chunk = neighborOf(chunk, onward);
}

describe('which way doors open', () => {
    test('a door on the way on to the exit opens ahead of the player, unless only what is behind is indoors', () => {
        let doors = 0;
        for (const { chunk, onward } of walked) {
            const { key, shape, opensInto } = layout.edgesOf(chunk)[onward];
            if (shape.kind !== 'door') continue;

            const [first, second] = chunksOfEdge(key);
            const ahead = chunkKey(first) === chunkKey(chunk) ? 1 : 0;
            expect(opensInto).toBe(ahead);
            const [a, b] = [first, second].map((each) => layout.chunk(each).zone);
            const plan = planDoor(seed, key, a, b, opensInto);
            // The doors of home always swing into the home.
            if (!plan || [a, b].some((zone) => zone === 'bedroom' || zone === 'realBedroom')) continue;

            doors++;
            const [isOutA, isOutB] = [a, b].map((zone) => zones[zone].enclosure === 'outdoor');
            expect(plan.owner).toBe(isOutA === isOutB ? ahead : isOutA ? 1 : 0);
        }
        expect(doors).toBeGreaterThan(2);
    });

    test('a door between indoors and the open opens indoors, whichever way the walk goes', () => {
        const [indoor, outdoor] = (['indoor', 'outdoor'] as const).map((enclosure) => {
            const zone = zoneIds.find((id) => zones[id].enclosure === enclosure);
            if (!zone) throw new Error(`no zone is ${enclosure}`);
            return zone;
        });
        let planned = 0;
        for (let index = 0; index < 60; index++) {
            for (const onward of [undefined, 0, 1] as const) {
                const plan = planDoor(seed, `v:${index + 900}:4`, indoor, outdoor, onward);
                if (!plan) continue;
                planned++;
                expect(plan.owner).toBe(0);
            }
        }
        expect(planned).toBeGreaterThan(0);
    });

    test('only which side a door hangs from follows the walk: its being there, and all else about it, does not', () => {
        for (let index = 0; index < 60; index++) {
            const plans = ([undefined, 0, 1] as const).map((onward) =>
                planDoor(seed, `h:${index + 900}:3`, 'office', 'office', onward),
            );
            expect(new Set(plans.map((plan) => plan === undefined)).size).toBe(1);
            expect(new Set(plans.map((plan) => plan?.initial)).size).toBe(1);
            if (plans[1]) expect([plans[1].owner, plans[2]?.owner]).toEqual([0, 1]);
        }
        expect(doorConfig.leafOdds.office).toBeGreaterThan(0);
    });

    test('a door stays as it was settled, and one of a world begun before that hangs as it did', () => {
        const settled = JSON.stringify(save.opensInto);
        for (const { chunk } of walked) layout.commitInfo(chunk);
        expect(JSON.stringify(save.opensInto)).toBe(settled);
        const kept = parseSave(JSON.parse(JSON.stringify(save)));
        expect(kept.opensInto).toEqual(save.opensInto);

        delete kept.opensInto;
        const reopened = new WorldLayout(seed, kept);
        for (const { chunk, onward } of walked.slice(0, -1))
            expect(reopened.commitInfo(chunk).edges[onward].opensInto).toBeUndefined();
    });

    test('a save keeps only sensible directions', () => {
        const parsed = parseSave({ chunks: {}, edges: {}, opensInto: { 'h:1:2': 1, 'h:1:3': 2, 'v:1:2': 'in' } });
        expect(parsed.opensInto).toEqual({ 'h:1:2': 1 });
        expect(parseSave({ chunks: {}, edges: {} }).opensInto).toBeUndefined();
    });
});
