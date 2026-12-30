import type { MaterialKey } from '../materials/materialCatalog';
import { closestOnSegment, distanceBetween } from '../shared/geometry';
import { lerp, smoothstep } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import type { ChunkInfo } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { sides } from '../types/world';
import { openSpanOf, wallFacePoint } from './edgeFrame';
import { type Flood, reliefSteps } from './terrain';

/**
 * The bed under a flooded room (`design/floods.ts`). It lies level with the floors round it in every dry doorway, for a door to
 * swing over, goes down from there under the water, and runs on as deep into the next room where that is flooded too and nothing
 * hangs between them.
 */
const flooding = {
    /** How far in from a doorway the bed stays as it is there, and how far in it has come down all the way, in metres. */
    sill: 1.5,
    slope: 6,
    /** How far the shore wanders in from there, in metres, and how long each of its bays is. */
    shore: 1.8,
    bay: 1.7,
    /** How far under the floor the water stands: a finger, so that it meets the foot of the walls. */
    surface: -0.02,
    /** How far under the floor the bed of a dry doorway lies: nothing. */
    dry: 0,
} as const;

/** How deep the bed lies at each opening of a room, and where that opening is. */
const openingsOf = (info: ChunkInfo, flood: number): { from: Vec2; to: Vec2; depth: number }[] =>
    sides.flatMap((side) => {
        const { shape, neighbor, rise } = info.edges[side];
        const span = openSpanOf(shape);
        if (!span) return [];

        const [from, to] = span.map((along): Vec2 => {
            const [x, , z] = wallFacePoint(side, along, 0, 0);
            return [x, z];
        });
        const runsOn = shape.kind !== 'door' && Math.abs(rise) < 0.05 && neighbor.flood !== undefined;
        return [{ from, to, depth: runsOn ? Math.min(flood, neighbor.flood ?? 0) : flooding.dry }];
    });

/** The water of each place that floods: near black in tunnels and caves, worse in the sewers, and the sea's own where that has come in. */
const waterOf = ({ record }: ChunkInfo): MaterialKey => {
    if (record.zone === 'sewer') return 'floodedSewage';

    return record.drowned ? 'drownedSea' : 'blackFlood';
};

/** Whether a room stands in water: over a bed of its own, in a tunnel that dips, or where the sea has come in. */
export const isFlooded = ({ record, waterline }: ChunkInfo): boolean =>
    !!record.flood || !!record.drowned || waterline !== undefined;

/** The flood in a room whose record has one, or that dips under one, or undefined for a dry room. */
export const floodOf = (info: ChunkInfo, size: number): Flood | undefined => {
    if (info.waterline !== undefined) return { surface: info.waterline, water: waterOf(info) };

    const { flood, drowned } = info.record;
    if (drowned) return { surface: drowned, water: waterOf(info) };

    if (!flood) return undefined;

    const openings = openingsOf(info, flood);
    const seed = hash(info.worldSeed, 'shore');
    const depthAt = (point: Vec2): number => {
        const [x, z] = [info.coordinates.x * size + point[0], info.coordinates.z * size + point[1]];
        const wandering = (flooding.shore * (1 + valueNoise(x / flooding.bay, z / flooding.bay, seed))) / 2;
        return openings.reduce((least, { from, to, depth }) => {
            const away = distanceBetween(point, closestOnSegment(point, from, to)) - wandering;
            return Math.min(least, lerp(depth, flood, smoothstep(flooding.sill, flooding.slope, away)));
        }, flood);
    };
    const row = reliefSteps + 1;
    const step = size / reliefSteps;
    return {
        bed: Array.from(
            { length: row * row },
            (_, index) => -depthAt([(index % row) * step, Math.floor(index / row) * step]),
        ),
        surface: flooding.surface,
        water: waterOf(info),
    };
};
