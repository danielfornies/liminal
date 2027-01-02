import type { ChunkCoordinates } from '../types/world';
import type { ZoneDefinition } from '../types/zones';
import type { ArchetypeId } from './archetypes';
import { inTheDark, isDarkHall } from './darkHalls';
import { inTheOpen, isEndlessRoom } from './endlessRooms';
import { inSummer, isEstateRoom } from './hillEstate';
import { isWhole, openShare, precincts } from './precincts';
import { inSteam, steamIn } from './steamRooms';
import { zones } from './zones';

/**
 * The yards of the works that lie open: bare ash with a sky over it, and all round it the chimneys on the roofs
 * (`roofChimneys.ts`). Nothing crosses overhead, only a low bank of slag parts one from the yards beside it, and the
 * smog has thinned, so the chimneys show to their lips.
 */

/** The one room an open yard is made of. */
export const openYardRoom = 'ashField' satisfies ArchetypeId;

export const isOpenYard = (archetype: ArchetypeId): boolean => archetype === openYardRoom;

/**
 * Whether the yard a chunk is part of lies open. A yard is all the ground of one precinct, so it is open or crowded as a
 * whole, and from the twenty-sixth edition an open one is the whole precinct (`wideYards` in `precincts.ts`).
 */
export const liesOpen = (seed: number, coordinates: ChunkCoordinates): boolean =>
    isWhole(seed, coordinates, precincts.factories.plan, openShare);

/** The air over an open yard: how much of the smog is left, how far the haze and the clouds have thinned, and the light. */
const openAir = { smog: 0.015, haze: 0.5, clouds: 0.62, darkness: 0.12, sun: 1.5 } as const;

const opened = new WeakMap<ZoneDefinition, ZoneDefinition>();

/** The yard of what is only ever open at night, with every bulb over it lit. */
const nightYard = 'clubYard' satisfies ArchetypeId;

const benighted = new WeakMap<ZoneDefinition, ZoneDefinition>();

/** `zone` under the sky of the night streets, its air a little clearer between its own walls. The same zone always gives the same object. */
const inTheNight = (zone: ZoneDefinition): ZoneDefinition => {
    const known = benighted.get(zone);
    if (known) return known;

    const { atmosphere } = zones.street;
    const fog = { ...atmosphere.fog, densityPerMeter: zone.atmosphere.fog.densityPerMeter };
    const night: ZoneDefinition = { ...zone, atmosphere: { ...atmosphere, fog } };
    benighted.set(zone, night);
    return night;
};

/**
 * `zone` as it is over a room of `archetype`: the works' yards under a clearer sky where they lie open, an estate in
 * its summer (`hillEstate.ts`), the yard behind a club in the night, a hall kept in the dark (`darkHalls.ts`), a room of the
 * megastructure that looks out on it (`endlessRooms.ts`), and a room full of steam (`steamRooms.ts`). The same zone always gives the same object.
 */
export const zoneUnderSky = (zone: ZoneDefinition, archetype: ArchetypeId): ZoneDefinition => {
    if (isEstateRoom(archetype)) return inSummer(zone);
    if (archetype === nightYard) return inTheNight(zone);
    if (isDarkHall(archetype)) return inTheDark(zone);
    if (isEndlessRoom(archetype)) return inTheOpen(zone);
    const steam = steamIn(archetype);
    if (steam) return inSteam(zone, steam);
    if (!isOpenYard(archetype)) return zone;

    const known = opened.get(zone);
    if (known) return known;

    const { atmosphere } = zone;
    const { fog, sky, sun } = atmosphere;
    const cleared: ZoneDefinition = {
        ...zone,
        atmosphere: {
            ...atmosphere,
            fog: { ...fog, densityPerMeter: fog.densityPerMeter * openAir.haze },
            // Air shaking with heat would bend the far chimneys.
            weather: { ...atmosphere.weather, heat: 0 },
            sky: { ...sky, clouds: openAir.clouds },
            sun: { ...sun, intensity: sun.intensity * openAir.sun },
            smog: openAir.smog,
            darkness: openAir.darkness,
        },
    };
    opened.set(zone, cleared);
    return cleared;
};
