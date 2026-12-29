import type { ZoneDefinition } from '../types/zones';
import type { ArchetypeId } from './archetypes';

/**
 * Halls kept in the dark: nothing glows back from their walls, so all there is to see is what a lamp falls on. They meet
 * the rooms beside them by doors alone, never by an open side, or the light next door would fill them.
 */
const darkHalls: readonly ArchetypeId[] = ['lionHall'];

export const isDarkHall = (archetype: ArchetypeId): boolean => darkHalls.includes(archetype);

const darkened = new WeakMap<ZoneDefinition, ZoneDefinition>();

/** `zone` as it is in a dark hall: its air black, and hardly any light in it but the lamps'. The same zone always gives the same object. */
export const inTheDark = (zone: ZoneDefinition): ZoneDefinition => {
    const known = darkened.get(zone);
    if (known) return known;

    const { atmosphere } = zone;
    const { fog, sky, hemisphere, sun, grade, particles } = atmosphere;
    const dark: ZoneDefinition = {
        ...zone,
        atmosphere: {
            ...atmosphere,
            fog: { ...fog, color: '#050506' },
            sky: { ...sky, zenithColor: '#020203' },
            hemisphere: { ...hemisphere, skyColor: '#8d93a0', groundColor: '#17161a', intensity: 0.06 },
            sun: { ...sun, intensity: 0 },
            environment: { ...atmosphere.environment, intensity: 0.03 },
            darkness: 1,
            grade: { ...grade, tint: [1, 0.99, 0.97], shade: [0.8, 0.82, 0.9], saturation: 0.85, vignette: 0.75 },
            particles: { ...particles, dust: 0.25 },
        },
    };
    darkened.set(zone, dark);
    return dark;
};
