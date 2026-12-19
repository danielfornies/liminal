import { curatedWorld } from '../../design/curated';
import { type Act, sides, type WorldPlan } from '../../types/world';
import { chunkOfKey, edgeKey } from '../chunkKeys';
import { actSource, chunksOf, curatedLayout, frozenPlan, ruledParts } from '../curatedPlan';

/** The door between the hotel and the palace, where one act gives way to the next. */
const betweenActs = edgeKey({ x: 0, z: -3 }, 'n');

/**
 * The curated world pinning only each room's zone and level, and only the kind of each edge between them,
 * leaving out the door between its acts.
 */
const sketch: WorldPlan = {
    ...curatedWorld,
    acts: Object.fromEntries(
        Object.entries(curatedWorld.acts).map(([id, act]): [string, Act] => [
            id,
            {
                ...act,
                chunks: Object.fromEntries(
                    Object.entries(act.chunks).map(([key, { zone, elevation }]) => [key, { zone, elevation }]),
                ),
                edges: Object.fromEntries(
                    Object.entries(act.edges)
                        .filter(([key]) => key !== betweenActs)
                        .map(([key, shape]) => [key, typeof shape === 'string' ? shape : shape.kind]),
                ),
            },
        ]),
    ),
};

/** Everything the layout of a plan answers about its world: each chunk, and each of its edges. */
const answers = (plan: WorldPlan) => {
    const layout = curatedLayout(plan);
    return [...chunksOf(plan)].map((key) => {
        const chunk = chunkOfKey(key);
        return { chunk: layout.chunk(chunk), edges: sides.map((side) => layout.edge(edgeKey(chunk, side))) };
    });
};

/** An act as written by `actSource`, read back. */
const readBack = (source: string): unknown => {
    const body = source.slice(source.indexOf('= {') + 2).replace(/;\s*$/, '');
    return new Function(`return ${body}`)();
};

describe('freezing a plan', () => {
    test('names what the plan leaves to the rules', () => {
        const { rooms, edges } = ruledParts(sketch);
        expect(rooms['0,-1']).toEqual(expect.arrayContaining(['archetype', 'variant']));
        expect(rooms['1,-6']).toBeUndefined();
        expect(edges).toContain(betweenActs);
        expect(edges).toHaveLength(Object.values(curatedWorld.acts).flatMap(({ edges }) => Object.keys(edges)).length);
    });

    test('pins all of it, and lays the same world', () => {
        const frozen = frozenPlan(sketch);
        expect(ruledParts(frozen)).toEqual({ rooms: {}, edges: [] });
        expect(answers(frozen)).toEqual(answers(sketch));
    });

    test('keeps each room and edge in its act, and gives an edge pinned anew to the later act', () => {
        const frozen = frozenPlan(sketch);
        for (const [id, act] of Object.entries(sketch.acts)) {
            expect(Object.keys(frozen.acts[id].chunks)).toEqual(Object.keys(act.chunks));
            for (const key of Object.keys(act.edges)) expect(frozen.acts[id].edges[key]).toBeDefined();
        }
        expect(frozen.acts.gildedRooms.edges[betweenActs]).toBeDefined();
        expect(frozen.acts.arrival.edges[betweenActs]).toBeUndefined();
    });

    test('changes nothing in a plan already frozen', () => {
        const frozen = frozenPlan(sketch);
        expect(frozenPlan(frozen)).toEqual(frozen);
    });

    test('writes each act as source that reads back the same', () => {
        const acts = [...Object.values(sketch.acts), ...Object.values(frozenPlan(sketch).acts)];
        for (const act of [...acts, { ...acts[0], note: "The dreamer's walk, back\\slashed" }])
            expect(readBack(actSource('act', act))).toEqual(act);
    });
});
