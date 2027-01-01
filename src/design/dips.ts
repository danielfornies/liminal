import { lerp } from '../shared/math';
import { hashUnit } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { type ChunkCoordinates, type Dip, type EdgeShape, type Side, type Swell } from '../types/world';
import type { ArchetypeId } from './archetypes';
import { railTunnelAt } from './homeRailway';
import { metroFinishAt, metroLineConfig, metroPlaceAt } from './metroLines';
import { worldConfig } from './worldConfig';

/**
 * Tunnels of the metro that go down under black water and come up out of it again: several rooms in a row, each with one way in and one way
 * out, laid whole on a long gentle slope to the middle of the run and back. The tube, its track and its lamps go down with
 * the floor, and the water stands level in the dip. Lengths are in metres.
 */
export const dipConfig = {
    /** The room a run is made of. */
    room: 'metroTunnel',
    /** How many rooms the shortest and the longest run has. */
    run: { least: 3, most: 6 },
    /** How far a run goes down for each metre of its length: at its steepest it falls about three times as fast. */
    fall: 0.027,
    /** How deep the water stands at the lowest point: as deep as it comes in a flooded room (`floods.ts`). */
    depth: [0.62, 0.92],
    /** How many of the stretches of a given-up line dip, where nothing else opens off them. */
    odds: 0.7,
    /** How many squares across a room its slope is laid out in. */
    cells: 8,
} as const satisfies { room: ArchetypeId; [key: string]: unknown };

/** Whether the tunnels of a given-up line of the metro go down under water on the stretch a chunk lies on. */
export const metroDips = (seed: number, coordinates: ChunkCoordinates): boolean =>
    !railTunnelAt(seed, coordinates) &&
    metroFinishAt(seed, coordinates) === metroLineConfig.finishes.dark &&
    hashUnit(seed, 'metro dip', metroPlaceAt(seed, coordinates).stretch) < dipConfig.odds;

/** The dip of each room of a run, from its first to its last, by the sides its way comes in and goes out by. */
export const layoutDips = (ways: readonly (readonly [Side, Side])[], drawn: number): Dip[] => {
    const deepest = ways.length * worldConfig.chunkSize * dipConfig.fall;
    const [least, most] = dipConfig.depth;
    const at = (room: number) => {
        const share = (Math.PI * room) / ways.length;
        return {
            height: 0 - deepest * Math.sin(share) ** 2,
            slope: 0 - (deepest * Math.sin(2 * share) * Math.PI) / ways.length,
        };
    };
    return ways.map((through, index) => {
        const [from, to] = [at(index), at(index + 1)];
        return {
            sides: [...through],
            heights: [from.height, to.height],
            slopes: [from.slope, to.slope],
            waterline: lerp(least, most, drawn) - deepest,
        };
    });
};

/** How far a point of a room lies from the opening in one of its sides, which counts as a square of the slope wider at either end. */
const distanceToOpening = ([x, z]: Vec2, side: Side, shape: EdgeShape): number => {
    const { chunkSize: size } = worldConfig;
    const beside = size / dipConfig.cells;
    const [start, end] = 'start' in shape ? [shape.start - beside, shape.end + beside] : [0, size];
    const { along, away } = {
        n: { along: x, away: z },
        s: { along: x, away: size - z },
        w: { along: z, away: x },
        e: { along: z, away: size - x },
    }[side];
    return Math.hypot(Math.max(0, start - along, along - end), away);
};

/** The slope a dip lays a room on, level across each of its two openings so that it meets the next room's there. */
export const swellOfDip = ({ sides: [into, out], heights, slopes }: Dip, shapes: Record<Side, EdgeShape>): Swell => {
    const { cells } = dipConfig;
    const cell = worldConfig.chunkSize / cells;
    return {
        corner: [0, 0],
        cell,
        cells,
        heights: Array.from({ length: (cells + 1) ** 2 }, (_, index) => {
            const point: Vec2 = [(index % (cells + 1)) * cell, Math.floor(index / (cells + 1)) * cell];
            const [before, after] = [into, out].map((side) => distanceToOpening(point, side, shapes[side]));
            const t = before + after > 0 ? before / (before + after) : 0.5;
            // A curve through both heights that leaves and arrives as steeply as the next rooms' do.
            const smooth = t * t * (3 - 2 * t);
            return lerp(heights[0], heights[1], smooth) + t * (1 - t) * ((1 - t) * slopes[0] - t * slopes[1]);
        }),
    };
};
