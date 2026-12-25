import { curatedWorld } from '../../design/curated';
import { type Act, sides, type WorldPlan } from '../../types/world';
import { chunkKey, chunkOfKey, chunksOfEdge, edgeKey, neighborOf } from '../chunkKeys';
import {
    actSource,
    chunksOf,
    curatedLayout,
    frozenPlan,
    parsePlanPatch,
    patchedPlan,
    planPatch,
    ruledParts,
} from '../curatedPlan';
import { WorldLayout } from '../WorldLayout';

/** The door between the hotel and the palace, where one act gives way to the next. */
const betweenActs = edgeKey({ x: 0, z: -3 }, 'n');

/**
 * The curated world pinning only each room's zone and level, and only the kind of each edge between them,
 * leaving out the door between its acts. Where the house stands is said by its room alone, so that stays pinned.
 */
const sketch: WorldPlan = {
    ...curatedWorld,
    acts: Object.fromEntries(
        Object.entries(curatedWorld.acts).map(([id, act]): [string, Act] => [
            id,
            {
                ...act,
                chunks: Object.fromEntries(
                    Object.entries(act.chunks).map(([key, { zone, elevation, archetype }]) => [
                        key,
                        { zone, elevation, ...(archetype === 'house' ? { archetype } : {}) },
                    ]),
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

/**
 * Everything a layout answers about a plan's world: each chunk, and each edge to another chunk of it. Edges
 * reaching beyond it are walls, as the curated world's own tests check.
 */
const answers = (plan: WorldPlan, layout: WorldLayout = curatedLayout(plan)) => {
    const world = chunksOf(plan);
    return [...world].map((key) => {
        const chunk = chunkOfKey(key);
        const inside = sides.filter((side) => world.has(chunkKey(neighborOf(chunk, side))));
        return { chunk: layout.chunk(chunk), edges: inside.map((side) => layout.edge(edgeKey(chunk, side))) };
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
        expect(rooms['-1,-1']).toEqual(expect.arrayContaining(['archetype', 'variant']));
        expect(rooms[chunkKey(curatedWorld.exit)]).not.toContain('archetype');
        expect(edges).toContain(betweenActs);
        // A wall, or an edge wholly open, is all said by its kind.
        const spans = Object.values(curatedWorld.acts)
            .flatMap(({ edges }) => Object.values(edges))
            .filter((shape) => typeof shape !== 'string');
        expect(edges).toHaveLength(spans.length);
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

describe('a plan patch', () => {
    const lobby = { x: 0, z: -2 };
    /** A room beyond the curated world's walls, beside the bar lounge. */
    const beyond = { x: 2, z: -2 };
    const intoBeyond = edgeKey({ x: 1, z: -2 }, 'e');

    /** The curated world reshaped in architect mode: the lobby rolled again, and a room added beyond its walls. */
    const reshaped = () => {
        const layout = curatedLayout();
        layout.commitInfo({ x: 0, z: -1 });
        layout.reroll(lobby);
        layout.cycleZone(beyond, 1);
        layout.cycleEdge(intoBeyond, 1);
        return layout;
    };

    test('carries the rooms and edges the architect reshaped, and none the rules decided on the walk', () => {
        const layout = reshaped();
        const patch = planPatch(layout);
        expect(Object.keys(patch.chunks)).toEqual([chunkKey(lobby), chunkKey(beyond)]);
        expect(patch.chunks[chunkKey(lobby)]).toEqual(layout.chunk(lobby));
        expect(patch.edges[intoBeyond]).toEqual(layout.edge(intoBeyond));
        expect(patch.edges[intoBeyond].kind).not.toBe('wall');
        const world = new Set([...chunksOf(curatedWorld), chunkKey(beyond)]);
        for (const key of Object.keys(patch.edges))
            expect(chunksOfEdge(key).every((chunk) => world.has(chunkKey(chunk)))).toBe(true);
        expect(Object.keys(patch.edges)).toHaveLength(5);
    });

    test('lets go of a room put back to the rules', () => {
        const layout = reshaped();
        layout.reset(beyond);
        const patch = planPatch(layout);
        expect(Object.keys(patch.chunks)).toEqual([chunkKey(lobby)]);
        expect(patch.edges[intoBeyond]).toBeUndefined();
    });

    test('is forgotten when the plan changes', () => {
        const { save } = reshaped();
        const layout = new WorldLayout(curatedWorld.seed, { ...save, curated: 1 });
        expect(layout.save.edits).toBeUndefined();
    });

    test('reads back from its file, and a world exported whole is not one', () => {
        const patch = planPatch(reshaped());
        expect(parsePlanPatch(JSON.stringify(patch))).toEqual(patch);
        const { plan, ...world } = patch;
        expect(parsePlanPatch(JSON.stringify({ seed: curatedWorld.seed, ...world }))).toBeUndefined();
        expect(parsePlanPatch('not a patch')).toBeUndefined();
    });

    test('lays the world into the plan as the architect saw it', () => {
        const layout = reshaped();
        const patched = frozenPlan(patchedPlan(curatedWorld, planPatch(layout)));
        expect(answers(patched)).toEqual(answers(patched, layout));
        expect(ruledParts(patched)).toEqual({ rooms: {}, edges: [] });
    });

    test('keeps each room in its act, and gives a new one to the latest act beside it', () => {
        const patch = planPatch(reshaped());
        const patched = patchedPlan(curatedWorld, patch);
        expect(patched.acts.arrival.chunks[chunkKey(lobby)]).toEqual(patch.chunks[chunkKey(lobby)]);
        expect(patched.acts.arrival.chunks[chunkKey(beyond)]).toEqual(patch.chunks[chunkKey(beyond)]);
        expect(patched.acts.arrival.edges[intoBeyond]).toEqual(patch.edges[intoBeyond]);

        const room = patch.chunks[chunkKey(beyond)];
        const [betweenTheActs, alone] = ['-1,-4', '5,5'];
        const apart = patchedPlan(curatedWorld, {
            plan: 0,
            chunks: { [betweenTheActs]: room, [alone]: room },
            edges: {},
        });
        expect(apart.acts.gildedRooms.chunks[betweenTheActs]).toEqual(room);
        expect(Object.values(apart.acts).at(-1)?.chunks[alone]).toEqual(room);
    });
});
