import { curatedWorld } from '../../design/curated';
import { sides, type WorldPlan } from '../../types/world';
import { chunkOfKey, edgeKey } from '../chunkKeys';
import { chunksOf, curatedLayout, frozenPlan, planSource, ruledParts } from '../curatedPlan';

/** The curated world pinning only each room's zone and level, and only the kind of each edge between them. */
const sketch: WorldPlan = {
    ...curatedWorld,
    chunks: Object.fromEntries(
        Object.entries(curatedWorld.chunks).map(([key, { zone, elevation }]) => [key, { zone, elevation }]),
    ),
    edges: Object.fromEntries(
        Object.entries(curatedWorld.edges).map(([key, shape]) => [key, typeof shape === 'string' ? shape : shape.kind]),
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

/** A plan as written by `planSource`, read back. */
const readBack = (source: string): unknown => {
    const body = source.slice(source.indexOf('= {') + 2).replace(/;\s*$/, '');
    return new Function(`return ${body}`)();
};

describe('freezing a plan', () => {
    test('names what the plan leaves to the rules', () => {
        const { rooms, edges } = ruledParts(sketch);
        expect(rooms['0,-1']).toEqual(expect.arrayContaining(['archetype', 'variant']));
        expect(rooms['1,-6']).toBeUndefined();
        expect(edges.length).toBe(Object.keys(sketch.edges).length);
    });

    test('pins all of it, and lays the same world', () => {
        const frozen = frozenPlan(sketch);
        expect(ruledParts(frozen)).toEqual({ rooms: {}, edges: [] });
        expect(answers(frozen)).toEqual(answers(sketch));
    });

    test('changes nothing in a plan already frozen', () => {
        const frozen = frozenPlan(sketch);
        expect(frozenPlan(frozen)).toEqual(frozen);
    });

    test('writes the plan as source that reads back the same', () => {
        for (const plan of [sketch, frozenPlan(sketch), { ...sketch, name: "The Dreamer's Walk" }])
            expect(readBack(planSource(plan))).toEqual(plan);
    });
});
