import { clamp } from '../shared/math';
import { hash, hashUnit } from '../shared/random';
import type { ChunkCoordinates, ChunkRecord, ZoneId } from '../types/world';
import { voronoiCell } from '../world/zoneMap';
import type { ArchetypeId } from './archetypes';
import { metroDips } from './dips';
import { metroLineConfig, metroPlaceAt } from './metroLines';

/**
 * Where the dark water has come up: rooms under the ground, a few together, whose floor lies under black water to wade through.
 * It stands level with the floors round it, over a bed that goes down from every dry doorway, so nothing of the room itself
 * is raised. How deep a room is flooded is kept in its record (`ChunkRecord.flood`), so that no place anybody knows floods later.
 */
export const floodConfig = {
    /** How deep the water stands at the deepest, in metres: never so deep that whoever crouches in it goes under. */
    depth: [0.5, 0.92],
    /** How many chunks across a flooded stretch of sewers or caves may be, and how many of those are flooded. */
    cell: 3.6,
    odds: { sewer: 0.5, cave: 0.5 },
    /** A stretch of a given-up line floods this often, between the rooms so many past the beginning of its station. */
    metro: { odds: 0.75, past: [3, 5] },
    /** The rooms that flood, in each place: those with nothing on their floor that would drown, and no water of their own. */
    rooms: {
        metro: ['metroTunnel'],
        sewer: ['sewerTube', 'sewerTrunk'],
        cave: ['cavern', 'mineGallery', 'batDome'],
    },
} as const satisfies { rooms: Partial<Record<ZoneId, readonly ArchetypeId[]>>; [key: string]: unknown };

/** Every room that may flood. */
export const floodableRooms: readonly ArchetypeId[] = Object.values(floodConfig.rooms).flat();

const depthBy = (drawn: number): number => {
    const [least, most] = floodConfig.depth;
    return Math.round((least + (most - least) * clamp(drawn, 0, 1)) * 100) / 100;
};

/** How deep a room of this record would be flooded where it stands, or undefined where it is dry. */
export const floodAt = (
    seed: number,
    coordinates: ChunkCoordinates,
    { zone, archetype, finish }: Pick<ChunkRecord, 'zone' | 'archetype' | 'finish'>,
): number | undefined => {
    if (!floodableRooms.includes(archetype)) return undefined;

    if (zone === 'metro') {
        if (finish !== metroLineConfig.finishes.dark) return undefined;

        if (metroDips(seed, coordinates)) return undefined;

        const { stretch, past } = metroPlaceAt(seed, coordinates);
        const [from, to] = floodConfig.metro.past;
        const isLow = past >= from && past <= to;
        if (!isLow || hashUnit(seed, 'metro flood', stretch) >= floodConfig.metro.odds) return undefined;
        return depthBy(hashUnit(seed, 'metro flood depth', stretch));
    }
    if (zone !== 'sewer' && zone !== 'cave') return undefined;

    const { cell } = voronoiCell(
        coordinates.x + 0.5,
        coordinates.z + 0.5,
        floodConfig.cell,
        hash(seed, 'floods', zone),
    );
    if (hashUnit(seed, 'flood', zone, cell.x, cell.z) >= floodConfig.odds[zone]) return undefined;
    return depthBy(hashUnit(seed, 'flood depth', zone, cell.x, cell.z));
};
