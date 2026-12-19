import { archetypes } from '../design/archetypes';
import { curatedWorld } from '../design/curated';
import { fixedChunks, worldConfig } from '../design/worldConfig';
import type { ChunkCoordinates, EdgeShape, WorldPlan } from '../types/world';
import { chunkKey, chunkOfKey, edgeKey } from './chunkKeys';
import { chunksOf, curatedLayout, reachedOnFoot, ruledParts } from './curatedPlan';
import type { WorldLayout } from './WorldLayout';

/** The inside of a chunk on the map, in characters: a line for its zone, its room, and its level and marks. */
const cell = { width: 13, height: 3 };

/** What the map shows of a hand-made world: its layout, its chunks, which are reached and what is left open. */
type Survey = {
    plan: WorldPlan;
    layout: WorldLayout;
    chunks: ChunkCoordinates[];
    reached: Set<string>;
    ruled: ReturnType<typeof ruledParts>;
};

/** A grid of characters, row by row. */
type Canvas = string[][];

const put = (canvas: Canvas, row: number, col: number, text: string) => {
    for (let i = 0; i < text.length; i++) canvas[row][col + i] = text[i];
};

/** Which of `slots` stretches of an edge lie open: none for a wall, all for open ground, those an opening spans. */
const openSlots = (shape: EdgeShape, slots: number): boolean[] => {
    const length = worldConfig.chunkSize / slots;
    return Array.from({ length: slots }, (_, index) => {
        if (shape.kind === 'wall' || shape.kind === 'open') return shape.kind === 'open';
        return shape.start < (index + 1) * length && shape.end > index * length;
    });
};

const levelText = (elevation: number): string => (elevation > 0 ? `+${elevation}` : String(elevation));

/** A chunk's level, then `EXIT` for the exit, `*` where the rules decide part of it, `!` where it is not reached. */
const marksOf = ({ layout, reached, ruled }: Survey, chunk: ChunkCoordinates): string => {
    const key = chunkKey(chunk);
    return [
        levelText(layout.chunk(chunk).elevation ?? 0),
        layout.isExit(chunk) ? 'EXIT' : '',
        key in ruled.rooms ? '*' : '',
        reached.has(key) ? '' : '!',
    ]
        .filter(Boolean)
        .join(' ');
};

/** Draws a chunk as a box with its top left corner at `top`, `left`: its edges, its zone, room and marks. */
const drawChunk = (canvas: Canvas, [top, left]: [number, number], survey: Survey, chunk: ChunkCoordinates) => {
    const { layout } = survey;
    const [bottom, right] = [top + cell.height + 1, left + cell.width + 1];
    for (const [row, col] of [
        [top, left],
        [top, right],
        [bottom, left],
        [bottom, right],
    ])
        put(canvas, row, col, '+');
    const across = (row: number, shape: EdgeShape) =>
        openSlots(shape, cell.width).forEach((open, index) => put(canvas, row, left + 1 + index, open ? ' ' : '-'));
    const down = (col: number, shape: EdgeShape) =>
        openSlots(shape, cell.height).forEach((open, index) => put(canvas, top + 1 + index, col, open ? ' ' : '|'));
    across(top, layout.edge(edgeKey(chunk, 'n')));
    across(bottom, layout.edge(edgeKey(chunk, 's')));
    down(left, layout.edge(edgeKey(chunk, 'w')));
    down(right, layout.edge(edgeKey(chunk, 'e')));

    const { zone, archetype } = layout.chunk(chunk);
    [zone, archetype, marksOf(survey, chunk)].forEach((line, index) =>
        put(canvas, top + 1 + index, left + 1, line.slice(0, cell.width)),
    );
};

/** The world drawn north up, a box to each chunk. */
const drawing = (survey: Survey): string[] => {
    const { chunks } = survey;
    const [west, north] = [Math.min(...chunks.map(({ x }) => x)), Math.min(...chunks.map(({ z }) => z))];
    const [east, south] = [Math.max(...chunks.map(({ x }) => x)), Math.max(...chunks.map(({ z }) => z))];
    const canvas = Array.from({ length: (south - north + 1) * (cell.height + 1) + 1 }, () =>
        Array.from({ length: (east - west + 1) * (cell.width + 1) + 1 }, () => ' '),
    );
    for (const chunk of chunks)
        drawChunk(canvas, [(chunk.z - north) * (cell.height + 1), (chunk.x - west) * (cell.width + 1)], survey, chunk);
    return canvas.map((row) => row.join('').trimEnd());
};

/**
 * A line to each chunk, the bedroom first, then act after act under the act's name and note: its key, zone,
 * room and the room's name, level, mood, and what the rules decide of it.
 */
const listing = ({ plan, layout, ruled }: Survey): string[] => {
    const line = (chunk: ChunkCoordinates) => {
        const record = layout.chunk(chunk);
        const ruledFields = ruled.rooms[chunkKey(chunk)];
        return [
            chunkKey(chunk).padEnd(8),
            record.zone.padEnd(15),
            record.archetype.padEnd(22),
            archetypes[record.archetype].label.padEnd(26),
            `level ${levelText(record.elevation ?? 0)}`.padEnd(12),
            (record.mood ? `mood ${record.mood}` : '').padEnd(16),
            ruledFields ? `rules: ${ruledFields.join(', ')}` : '',
        ]
            .join(' ')
            .trimEnd();
    };
    return [
        ...Object.keys(fixedChunks).map(chunkOfKey).map(line),
        ...Object.values(plan.acts).flatMap((act) => [
            '',
            `${act.name}: ${act.note}`,
            ...Object.keys(act.chunks).map(chunkOfKey).map(line),
        ]),
    ];
};

/** Whether the exit is reached on foot, which rooms are not, and what is left to the rules. */
const summary = ({ plan, chunks, reached, ruled }: Survey): string[] => {
    const exit = chunkKey(plan.exit);
    const unreached = chunks.map(chunkKey).filter((key) => !reached.has(key));
    const [rooms, edges] = [Object.keys(ruled.rooms).length, ruled.edges.length];
    return [
        `${plan.name}: ${Object.keys(plan.acts).length} acts, ${chunks.length} chunks. The exit, at ${exit}, is ${reached.has(exit) ? '' : 'not '}reached on foot.`,
        unreached.length ? `Not reached on foot: ${unreached.join(' ')}.` : 'Every room is reached on foot.',
        rooms + edges
            ? `Left to the rules: ${rooms} rooms and ${edges} edges. \`pnpm curated:freeze\` pins them.`
            : 'Everything is pinned.',
    ];
};

/**
 * A hand-made world as a map, north up, then a list of its rooms. Walls are lines and openings gaps, to scale
 * along each edge. A room marked `*` leaves something to the rules; one marked `!` is not reached on foot
 * from the bedroom.
 */
export const curatedMap = (plan: WorldPlan = curatedWorld): string => {
    const layout = curatedLayout(plan);
    const survey: Survey = {
        plan,
        layout,
        chunks: [...chunksOf(plan)].map(chunkOfKey),
        reached: reachedOnFoot(layout, plan),
        ruled: ruledParts(plan),
    };
    return [...drawing(survey), '', ...listing(survey), '', ...summary(survey)].join('\n');
};
