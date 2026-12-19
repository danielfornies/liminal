import { curatedWorld } from '../design/curated';
import { bedroomConfig, fixedChunks } from '../design/worldConfig';
import { type EdgeKind, type EdgeShape, type PlannedChunk, sides, type WorldPlan } from '../types/world';
import { chunkKey, chunkOfKey, edgeKey, neighborOf } from './chunkKeys';
import { WorldLayout } from './WorldLayout';
import { emptySave, planVersion } from './worldSave';

/** The layout of a hand-made world as its plan lays it, untouched by any player's save. */
export const curatedLayout = (plan: WorldPlan = curatedWorld): WorldLayout =>
    new WorldLayout(plan.seed, { ...emptySave(), curated: planVersion(plan) }, {}, plan);

/** Every chunk of a hand-made world, by key: the fixed chunks, such as the bedroom, then the plan's rooms. */
export const chunksOf = (plan: WorldPlan): Set<string> =>
    new Set([...Object.keys(fixedChunks), ...Object.keys(plan.chunks)]);

/** The chunks of a hand-made world walked to from the bedroom through its openings, by key. */
export const reachedOnFoot = (layout: WorldLayout, plan: WorldPlan): Set<string> => {
    const world = chunksOf(plan);
    const reached = new Set([chunkKey(bedroomConfig.chunk)]);
    const queue = [bedroomConfig.chunk];
    for (let chunk = queue.pop(); chunk; chunk = queue.pop()) {
        for (const side of sides) {
            const neighbor = neighborOf(chunk, side);
            const key = chunkKey(neighbor);
            if (reached.has(key) || !world.has(key) || layout.edge(edgeKey(chunk, side)).kind === 'wall') continue;
            reached.add(key);
            queue.push(neighbor);
        }
    }
    return reached;
};

/** Every edge between two of the plan's rooms, by key, once each, in the order of the rooms. */
const edgesBetweenRooms = (plan: WorldPlan): string[] => {
    const keys = Object.keys(plan.chunks).flatMap((key) =>
        sides
            .filter((side) => chunkKey(neighborOf(chunkOfKey(key), side)) in plan.chunks)
            .map((side) => edgeKey(chunkOfKey(key), side)),
    );
    return [...new Set(keys)];
};

/** An edge as a plan pins it: a wall or open ground by its kind alone, an opening by its whole shape. */
const pinnedEdge = (shape: EdgeShape): EdgeKind | EdgeShape =>
    shape.kind === 'wall' || shape.kind === 'open' ? shape.kind : shape;

/**
 * A hand-made world with everything its plan leaves to the rules pinned as the rules answer it, so later
 * changes to the rules never redesign it. Laid by it, the world is the same to the last room. The exit's room
 * keeps its zone and level alone, since the plan's `exit` says what it is.
 */
export const frozenPlan = (plan: WorldPlan): WorldPlan => {
    const layout = curatedLayout(plan);
    const chunks = Object.fromEntries(
        Object.keys(plan.chunks).map((key): [string, PlannedChunk] => {
            const coordinates = chunkOfKey(key);
            const { archetype, variant, ...rest } = layout.chunk(coordinates);
            return [key, layout.isExit(coordinates) ? rest : { ...rest, archetype, variant }];
        }),
    );
    const edges = Object.fromEntries(edgesBetweenRooms(plan).map((key) => [key, pinnedEdge(layout.edge(key))]));
    return { ...plan, chunks, edges };
};

/** The order a room's fields are written in; any field not named here follows them. */
const roomFields: readonly string[] = ['zone', 'archetype', 'variant', 'elevation', 'finish', 'deadEnd', 'mood'];

const inOrder = (room: PlannedChunk): [string, unknown][] => {
    const entries = Object.entries(room);
    const rank = (field: string) => (roomFields.includes(field) ? roomFields.indexOf(field) : roomFields.length);
    return entries.sort(([a], [b]) => rank(a) - rank(b));
};

/** What a plan leaves to the rules: each room's fields, by key, and the edges between its rooms. */
export const ruledParts = (plan: WorldPlan): { rooms: Record<string, string[]>; edges: string[] } => {
    const frozen = frozenPlan(plan);
    const rooms = Object.fromEntries(
        Object.entries(frozen.chunks)
            .map(([key, room]): [string, string[]] => [
                key,
                inOrder(room)
                    .map(([field]) => field)
                    .filter((field) => !(field in plan.chunks[key])),
            ])
            .filter(([, fields]) => fields.length),
    );
    const edges = Object.entries(frozen.edges)
        .filter(([key, shape]) => plan.edges[key] === undefined || typeof plan.edges[key] !== typeof shape)
        .map(([key]) => key);
    return { rooms, edges };
};

const propertyName = (name: string): string => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : `'${name}'`);

/** A value as TypeScript source, on one line. */
const literal = (value: unknown): string => {
    if (typeof value === 'string') return `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    if (typeof value !== 'object' || value === null) throw new Error(`A plan holds no ${String(value)}`);

    const entries = Object.entries(value).map(([name, item]) => `${propertyName(name)}: ${literal(item)}`);
    return `{ ${entries.join(', ')} }`;
};

/**
 * `design/curated.ts` as it holds a plan: the plan's rooms one to a line, then its edges, ready for Biome to
 * format. The file is data alone, so writing it again loses nothing.
 */
export const planSource = (plan: WorldPlan): string => {
    const rooms = Object.entries(plan.chunks).map(
        ([key, room]) => `        ${literal(key)}: ${literal(Object.fromEntries(inOrder(room)))},`,
    );
    const edges = Object.entries(plan.edges).map(([key, shape]) => `        ${literal(key)}: ${literal(shape)},`);
    return [
        "import type { WorldPlan } from '../types/world';",
        '',
        '/**',
        ' * The curated world: one long walk from the bedroom to the exit, made by hand (`design/AGENTS.md` § The',
        ' * curated world). `pnpm curated:freeze` writes this file again, so it holds data alone: no comments.',
        ' */',
        'export const curatedWorld: WorldPlan = {',
        `    name: ${literal(plan.name)},`,
        `    seed: ${plan.seed},`,
        '    chunks: {',
        ...rooms,
        '    },',
        '    edges: {',
        ...edges,
        '    },',
        `    exit: ${literal(plan.exit)},`,
        '};',
        '',
    ].join('\n');
};
