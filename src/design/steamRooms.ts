import { Color } from 'three';
import { lerp } from '../shared/math';
import type { ZoneDefinition } from '../types/zones';
import type { ArchetypeId } from './archetypes';

/** Steam in a room: how thick it stands, from 0 to 1, and the colour it takes from the lamps and the walls it hangs between. */
type Steam = { thick: number; color: string };

/** Off marble under amber lamps, and off boards by a fire. */
const bathSteam = '#e6c096';
const fireSteam = '#a8664a';

/**
 * The rooms of the baths and the saunas that are kept hot and wet. The dry ones are left out: the salt, the smoke sauna and
 * wherever one goes to cool down.
 */
const steamRooms: Partial<Record<ArchetypeId, Steam>> = {
    hammam: { thick: 1, color: bathSteam },
    caldarium: { thick: 0.7, color: bathSteam },
    undercroftBaths: { thick: 0.6, color: bathSteam },
    birchBath: { thick: 1, color: fireSteam },
    banya: { thick: 0.9, color: fireSteam },
    roundSauna: { thick: 0.7, color: fireSteam },
    saunaCabins: { thick: 0.6, color: fireSteam },
    steamHall: { thick: 0.5, color: fireSteam },
};

/** The air of a room as full of steam as one gets. */
const steamAir = {
    /** The haze, which the lamps light. Any thicker and a hammam loses the stars in its dome. */
    densityPerMeter: 0.046,
    /** How much thicker it stands than the haze of a place already as thick. */
    thicker: 1.15,
    /** Banks drifting through the room, and drops falling from its roof. */
    particles: { steam: 0.35, vapour: 0.45, drips: 0.5 },
} as const;

/** The steam in a room of `archetype`; none where the air is dry. */
export const steamIn = (archetype: ArchetypeId): Steam | undefined => steamRooms[archetype];

const steamed = new WeakMap<ZoneDefinition, Map<Steam, ZoneDefinition>>();

/** `zone` as it is in a room with the steam of `room` in it. The same zone and steam always give the same object. */
export const inSteam = (zone: ZoneDefinition, room: Steam): ZoneDefinition => {
    const known = steamed.get(zone) ?? new Map<Steam, ZoneDefinition>();
    steamed.set(zone, known);
    const before = known.get(room);
    if (before) return before;

    const { thick, color } = room;
    const { atmosphere } = zone;
    const { fog, particles } = atmosphere;
    const { steam = 0, vapour = 0, drips = 0, dust = 0 } = particles;
    const pale = new Color(fog.color).lerp(new Color(color), thick);
    const wet: ZoneDefinition = {
        ...zone,
        atmosphere: {
            ...atmosphere,
            fog: {
                color: `#${pale.getHexString()}`,
                densityPerMeter: Math.max(
                    fog.densityPerMeter * steamAir.thicker,
                    lerp(fog.densityPerMeter, steamAir.densityPerMeter, thick),
                ),
            },
            particles: {
                ...particles,
                steam: Math.max(steam, steamAir.particles.steam * thick),
                vapour: Math.max(vapour, steamAir.particles.vapour * thick),
                drips: Math.max(drips, steamAir.particles.drips * thick),
                // Dust does not hang in wet air.
                dust: dust * (1 - thick),
            },
        },
    };
    known.set(room, wet);
    return wet;
};
