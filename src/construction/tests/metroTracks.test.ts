import type { ArchetypeId } from '../../design/archetypes';
import { layLine, lineEndAt, lineOf, waysOut } from '../../design/archetypes/metroLineKit';
import { parseSteps } from '../../design/dreamSteps';
import type { Vec2 } from '../../types/geometry';
import { oppositeSide, sides } from '../../types/world';
import { chunkKey, chunkOfKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { ChunkContext } from '../ChunkContext';
import { flood, openingCells } from '../walkGraph';
import { build, walkGraph } from './archetypeChecks';

const tracked: readonly ArchetypeId[] = ['metroTunnel', 'metroPlatform'];

/** Every room with a track in the first part of a few dreams of the metro, built one after the other as they are walked. */
const rooms = [3, 7, 11].flatMap((seed) => {
    const steps = parseSteps('street,metro,metro,megablock').steps;
    const layout = new WorldLayout(seed, { ...emptySave(), steps });
    return [...(layout.journey?.places ?? [])]
        .filter(([, { deadEnd, along }]) => deadEnd === undefined && along >= 0)
        .sort(([, a], [, b]) => a.along - b.along)
        .map(([key]) => layout.commitInfo(chunkOfKey(key)))
        .filter(({ record }) => tracked.includes(record.archetype));
});

const byKey = new Map(rooms.map((info) => [`${info.worldSeed} ${chunkKey(info.coordinates)}`, info]));

/** What becomes of the line in a room, as the room itself lays it. */
const lineIn = (info: (typeof rooms)[number]) => {
    const context = new ChunkContext(info);
    const line = lineOf(context, info.record.archetype === 'metroPlatform');
    return { context, line, laid: layLine(context, line, waysOut(context, line)) };
};

describe('the track of the metro', () => {
    it('runs on into the track of the next room, or goes away behind a fence, and never stops', () => {
        expect(rooms.length).toBeGreaterThan(80);
        let bare = 0;
        for (const info of rooms) {
            const { context, line, laid } = lineIn(info);
            const ends = [line.frame.startSide, line.frame.endSide];
            const stopped = ends.filter((side) => lineEndAt(context, side) !== 'runs');
            // Only a lone room, with no line on either side of it, may have had its track taken up.
            if (!laid.hasTrack) {
                expect(stopped.length).toBe(2);
                bare++;
                continue;
            }
            expect(laid.tails.length, `${chunkKey(info.coordinates)} of seed ${info.worldSeed}`).toBe(stopped.length);
            for (const side of ends) {
                if (stopped.includes(side)) continue;

                const { x, z } = neighborOf(info.coordinates, side);
                const next = byKey.get(`${info.worldSeed} ${chunkKey({ x, z })}`);
                if (!next) continue;

                const there = new ChunkContext(next);
                expect(lineEndAt(there, oppositeSide[side]), `${x},${z} of seed ${info.worldSeed}`).toBe('runs');
            }
            for (const { spine } of laid.tails) {
                const [x, z] = spine[spine.length - 1];
                expect(Math.min(x, z, context.size - x, context.size - z)).toBeLessThan(0);
            }
        }
        expect(bare / rooms.length).toBeLessThan(0.05);
    });

    it('is fenced so that nobody gets past, and is walked right up to the wire', () => {
        const fenced = rooms
            .filter((info) => lineIn(info).laid.tails.length > 0)
            // A room walled in on every side is one nobody comes into.
            .filter(({ edges }) => sides.some((side) => edges[side].shape.kind !== 'wall'))
            .slice(0, 40);
        expect(fenced.length).toBeGreaterThan(10);
        for (const info of fenced) {
            const { laid } = lineIn(info);
            const context = build(info);
            const graph = walkGraph(context);
            const reached = flood(
                graph,
                openingCells(context, graph).flatMap(({ cells }) => cells),
            );
            const isReached = ([x, z]: Vec2) => {
                const [column, row] = [x, z].map((at) => Math.floor((at / context.size) * graph.count));
                return (graph.surfaces[row * graph.count + column] ?? []).some((surface) => reached.has(surface));
            };
            for (const { fence } of laid.tails) {
                const { at, heading } = fence;
                const off = (metres: number): Vec2 => [at[0] + heading[0] * metres, at[1] + heading[1] * metres];
                const where = `${chunkKey(info.coordinates)} of seed ${info.worldSeed}`;
                expect(isReached(off(-0.8)), `before the fence at ${where}`).toBe(true);
                for (const metres of [0.6, 1, 1.4]) expect(isReached(off(metres)), `past it at ${where}`).toBe(false);
            }
        }
    });
});
