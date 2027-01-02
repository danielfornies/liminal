import { hash, hashUnit } from '../shared/random';
import type { ChunkCoordinates, ZoneId } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import { voronoiCell } from '../world/zoneMap';
import { airportFinishAt } from './airportHalls';
import { churchFinishAt } from './churchWings';
import { elevationConfig } from './elevation';
import { hotelFinishOf } from './hotelStars';
import { mallFinishAt } from './mallHalls';
import { metroFinishAt } from './metroLines';
import { zones } from './zones';

/**
 * Which of its zone's finishes a new chunk is done out in: 0 for the zone's own materials, or one more than
 * the index of one of its `finishes`. A whole wing takes the same finish, the same wings that take one level
 * (see `elevation.ts`), so a change of carpet comes with a change of floor, as between two buildings. A hotel's
 * wing is done out by its stars (`hotelStars.ts`), a church's by what has become of it (`churchWings.ts`), and the metro one
 * way all along its lines (`metroLines.ts`), as an airport (`airportHalls.ts`) and a mall (`mallHalls.ts`) are from end to end.
 */
export const finishOf = (seed: number, { x, z }: ChunkCoordinates, zone: ZoneId): number => {
    const count = zones[zone].finishes?.length ?? 0;
    if (!count) return 0;
    if (zone === 'hotel') return hotelFinishOf(seed, { x, z });
    if (zone === 'cathedral') return churchFinishAt(seed, { x, z });
    if (zone === 'metro') return metroFinishAt(seed, { x, z });
    if (zone === 'airport') return airportFinishAt(seed, { x, z });
    if (zone === 'mall') return mallFinishAt(seed, { x, z });

    const { cell } = voronoiCell(x + 0.5, z + 0.5, elevationConfig.wingCellSize, hash(seed, 'wings'));
    return Math.min(count, Math.floor(hashUnit(seed, 'finish', zone, cell.x, cell.z) * (count + 1)));
};

const finished = new Map<ZoneDefinition, ZoneDefinition[]>();

/**
 * `zone` done out in its `finish` (see {@link finishOf}): the same place with other materials, and perhaps
 * under another light. Open land keeps its ground under every finish, unless each is a place of its own. Finishes out of range (a save from a
 * build with more of them) fall back to the zone's own. The same finish always gives the same object.
 */
export const finishedZone = (zone: ZoneDefinition, finish = 0): ZoneDefinition => {
    const alternatives = zone.finishes ?? [];
    if (finish <= 0 || finish > alternatives.length || !Number.isInteger(finish)) return zone;

    let made = finished.get(zone);
    if (!made) {
        made = [];
        finished.set(zone, made);
    }
    const known = made[finish];
    if (known) return known;
    const { grade, place, ...materials } = alternatives[finish - 1];
    const zoneOf: ZoneDefinition = {
        ...zone,
        ...place,
        materials: zone.terrain && !place ? { ...materials, floor: zone.materials.floor } : materials,
        atmosphere:
            place?.atmosphere ??
            (grade ? { ...zone.atmosphere, grade: { ...zone.atmosphere.grade, ...grade } } : zone.atmosphere),
    };
    made[finish] = zoneOf;
    return zoneOf;
};
