import { curatedWorld } from '../design/curated';
import { bedroomConfig, fixedChunks } from '../design/worldConfig';
import { plannedEdgesOf, roomsOf } from '../shared/plans';
import {
    type Act,
    type ChunkCoordinates,
    type EdgeKind,
    type EdgeShape,
    type PlannedChunk,
    sides,
    type WorldPlan,
} from '../types/world';
import { chunkKey, chunkOfKey, chunksOfEdge, edgeKey, neighborOf } from './chunkKeys';
import { WorldLayout } from './WorldLayout';
import { emptySave, planVersion } from './worldSave';

/** The layout of a hand-made world as its plan lays it, untouched by any player's save. */
export const curatedLayout = (plan: WorldPlan = curatedWorld): WorldLayout =>
    new WorldLayout(plan.seed, { ...emptySave(), curated: planVersion(plan) }, {}, plan);

/** Every chunk of a hand-made world, by key: the fixed chunks, such as the bedroom, then the plan's rooms. */
export const chunksOf = (plan: WorldPlan): Set<string> =>
    new Set([...Object.keys(fixedChunks), ...Object.keys(roomsOf(plan))]);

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

/** Every edge between two rooms, by key, once each, in the order of the rooms. */
const edgesBetween = (rooms: Record<string, PlannedChunk>): string[] => {
    const keys = Object.keys(rooms).flatMap((key) =>
        sides
            .filter((side) => chunkKey(neighborOf(chunkOfKey(key), side)) in rooms)
            .map((side) => edgeKey(chunkOfKey(key), side)),
    );
    return [...new Set(keys)];
};

/** The act an edge between two rooms belongs to: the act that pins it, or else the later act of its two rooms. */
const actOfEdge = (plan: WorldPlan, key: string): string => {
    const ids = Object.keys(plan.acts);
    const pinning = ids.find((id) => key in plan.acts[id].edges);
    if (pinning) return pinning;

    const actOfRoom = (chunk: ChunkCoordinates) => ids.findIndex((id) => chunkKey(chunk) in plan.acts[id].chunks);
    return ids[Math.max(...chunksOfEdge(key).map(actOfRoom))];
};

/** An edge as a plan pins it: a wall or open ground by its kind alone, an opening by its whole shape. */
const pinnedEdge = (shape: EdgeShape): EdgeKind | EdgeShape =>
    shape.kind === 'wall' || shape.kind === 'open' ? shape.kind : shape;

/**
 * A hand-made world with everything its plan leaves to the rules pinned as the rules answer it, so later
 * changes to the rules never redesign it. Laid by it, the world is the same to the last room. Each room and
 * edge stays in its act, and an edge pinned anew goes to the later act of the two rooms it joins. The exit's
 * room keeps its zone and level alone, since the plan's `exit` says what it is.
 */
export const frozenPlan = (plan: WorldPlan): WorldPlan => {
    const layout = curatedLayout(plan);
    const room = (key: string): PlannedChunk => {
        const coordinates = chunkOfKey(key);
        const { archetype, variant, ...rest } = layout.chunk(coordinates);
        return layout.isExit(coordinates) ? rest : { ...rest, archetype, variant };
    };
    const edges = edgesBetween(roomsOf(plan));
    const acts = Object.fromEntries(
        Object.entries(plan.acts).map(([id, act]): [string, Act] => [
            id,
            {
                ...act,
                chunks: Object.fromEntries(Object.keys(act.chunks).map((key) => [key, room(key)])),
                edges: Object.fromEntries(
                    edges
                        .filter((key) => actOfEdge(plan, key) === id)
                        .map((key) => [key, pinnedEdge(layout.edge(key))]),
                ),
            },
        ]),
    );
    return { ...plan, acts };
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
    const [rooms, edges] = [roomsOf(plan), plannedEdgesOf(plan)];
    const ruledRooms = Object.fromEntries(
        Object.entries(roomsOf(frozen))
            .map(([key, room]): [string, string[]] => [
                key,
                inOrder(room)
                    .map(([field]) => field)
                    .filter((field) => !(field in rooms[key])),
            ])
            .filter(([, fields]) => fields.length),
    );
    const ruledEdges = Object.entries(plannedEdgesOf(frozen))
        .filter(([key, shape]) => edges[key] === undefined || typeof edges[key] !== typeof shape)
        .map(([key]) => key);
    return { rooms: ruledRooms, edges: ruledEdges };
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
 * The file of an act, `design/curated/<id>.ts`: its rooms one to a line, then its edges, ready for Biome to
 * format. The file is data alone, so writing it again loses nothing.
 */
export const actSource = (id: string, act: Act): string => {
    const rooms = Object.entries(act.chunks).map(
        ([key, room]) => `        ${literal(key)}: ${literal(Object.fromEntries(inOrder(room)))},`,
    );
    const edges = Object.entries(act.edges).map(([key, shape]) => `        ${literal(key)}: ${literal(shape)},`);
    return [
        "import type { Act } from '../../types/world';",
        '',
        '/**',
        ' * An act of the curated world (`design/AGENTS.md` § The curated world). `pnpm curated:freeze` writes this',
        ' * file again, so it holds data alone: what it is meant to be goes in its `note`.',
        ' */',
        `export const ${id}: Act = {`,
        `    name: ${literal(act.name)},`,
        `    note: ${literal(act.note)},`,
        '    chunks: {',
        ...rooms,
        '    },',
        '    edges: {',
        ...edges,
        '    },',
        '};',
        '',
    ].join('\n');
};
