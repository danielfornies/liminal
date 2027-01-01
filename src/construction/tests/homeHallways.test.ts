import { parseSteps } from '../../design/dreamSteps';
import { bedroomConfig } from '../../design/worldConfig';
import { type ChunkCoordinates, sides } from '../../types/world';
import { chunkKey, edgeKey, neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import type { ChunkContext } from '../ChunkContext';
import { buildWalkGraph, cellMeters, flood } from '../walkGraph';
import { build, checkRooms } from './archetypeChecks';

/** The first room of the hallway out of the house's front door. */
const outside = neighborOf(bedroomConfig.house, bedroomConfig.frontDoor.side);

/** Every room of the hallway that begins at `first`, in the order walked. */
const roomsFrom = (layout: WorldLayout, first: ChunkCoordinates): ChunkCoordinates[] => {
    const rooms = [first];
    const walked = new Set([chunkKey(bedroomConfig.house), chunkKey(first)]);
    for (const room of rooms)
        for (const side of sides) {
            const next = neighborOf(room, side);
            if (walked.has(chunkKey(next)) || layout.edge(edgeKey(room, side)).kind === 'wall') continue;
            if (layout.chunk(next).zone !== 'bedroom') continue;

            walked.add(chunkKey(next));
            rooms.push(next);
        }
    return rooms;
};

/** The rooms of both hallways in a few worlds that have one out of the house: that, and the one home to the exit. */
const hallways = () =>
    [3, 41, 977].flatMap((seed) => {
        const layout = new WorldLayout(seed, { ...emptySave(), preset: 'longWinter' });
        const { exit = outside } = layout;
        return [outside, exit].flatMap((first) =>
            roomsFrom(layout, first).map((room) => {
                const info = layout.commitInfo(room);
                return { info, context: build(info) };
            }),
        );
    });

/** The rooms the hallways open onto: the first of the dream and its last. */
const roomsBeyond = (seeds: readonly number[], dream?: string) => () =>
    seeds.flatMap((seed) => {
        const steps = dream ? { steps: parseSteps(dream).steps } : {};
        const layout = new WorldLayout(seed, { ...emptySave(), ...steps });
        const { exit = outside } = layout;
        return [outside, exit].flatMap((first) => {
            const last = roomsFrom(layout, first).at(-1) ?? first;
            return sides
                .filter((side) => layout.edge(edgeKey(last, side)).kind === 'door')
                .map((side) => neighborOf(last, side))
                .filter((room) => layout.chunk(room).zone !== 'bedroom')
                .map((room) => {
                    const info = layout.commitInfo(room);
                    return { info, context: build(info) };
                });
        });
    });

/** The cell of the walk graph a point of the room lies in. */
const cellAt = ([x, z]: readonly [number, number], count: number): number =>
    Math.floor(z / cellMeters) * count + Math.floor(x / cellMeters);

/** The spots a step inside each of a room's ways on, in the middle of the hallway. */
const thresholds = ({ info, size }: ChunkContext): [number, number][] =>
    (info.hallway?.mouths ?? []).map(({ side, along }) => {
        const across = side === 'n' || side === 'w' ? 0.5 : size - 0.5;
        return side === 'n' || side === 's' ? [along, across] : [across, along];
    });

describe('the hallways of home', () => {
    checkRooms('homeHallway', hallways);

    test('lead from one end to the other, and to the exit', () => {
        const built = hallways();
        expect(built.length).toBe(18);
        for (const { info, context } of built) {
            const where = `${info.worldSeed} ${chunkKey(info.coordinates)}`;
            const graph = buildWalkGraph(context);
            const { exit } = context.contents();
            const [start, ...others] = thresholds(context);
            const goals = exit
                ? [[exit.position[0] - context.origin[0], exit.position[1] - context.origin[1]] as const]
                : others;
            expect(goals, where).toHaveLength(1);
            const reached = flood(graph, [[cellAt(start, graph.count), 0]]);
            const floor = graph.surfaces[cellAt(goals[0], graph.count)] ?? [];
            expect(
                floor.some((surface) => reached.has(surface)),
                where,
            ).toBe(true);
            // Nobody walks out from between its walls.
            expect(reached.size * cellMeters ** 2, where).toBeLessThan(60);
        }
    });
});

describe('the rooms the hallways of home open onto', () => {
    checkRooms('beyond a hallway', roomsBeyond([3, 41, 977]));
    checkRooms('over the clouds beyond a hallway', roomsBeyond([8, 9, 61], 'skyway'));
    checkRooms('over the burning clouds beyond a hallway', roomsBeyond([8, 9, 61], 'fallenSky'));
});
