import { lerp } from '../shared/math';
import { typedEntries } from '../shared/objects';
import type { Vec3 } from '../types/geometry';
import type { Mood } from '../types/moods';
import type { ParticleKind } from '../types/zones';

/**
 * What a mood does to the air of a place it has all the way (`moodHold.ts`), whatever the place: factors on the zone's own
 * look, where 1 leaves it as it is, so that a cave goes on being a cave.
 *
 * - `fill` scales the light no lamp gives, `sun` the sun or the moon, and `zenith` colours the sky straight up.
 * - `haze` scales how thick the haze lies, and `hazeTint` colours it. A fog in the weather thickens it again, so keep it low.
 * - `tint` colours the final picture and `shade` its shadows and middle tones.
 * - `darkness` goes that share of the way to a place only its lamps light.
 * - `wind` scales the wind that reaches it, and `motes` what drifts in it. No mood thickens the motes, as each costs a frame.
 * - `clouds` and `stars` are added to its sky's.
 * - `lamps` is the colour its lamps lean to.
 */
export type MoodAir = {
    fill: number;
    sun: number;
    zenith: Vec3;
    haze: number;
    hazeTint: Vec3;
    tint: Vec3;
    shade: Vec3;
    darkness: number;
    wind: number;
    motes: Partial<Record<ParticleKind, number>>;
    clouds: number;
    stars: number;
    lamps: string;
};

const untouched: MoodAir = {
    fill: 1,
    sun: 1,
    zenith: [1, 1, 1],
    haze: 1,
    hazeTint: [1, 1, 1],
    tint: [1, 1, 1],
    shade: [1, 1, 1],
    darkness: 0,
    wind: 1,
    motes: {},
    clouds: 0,
    stars: 0,
    lamps: '#ffffff',
};

/** What lives and flies, which goes away before anybody notices that it has. */
const nothingStirs: MoodAir['motes'] = { fireflies: 0.1, seeds: 0, leaves: 0.15, mapleLeaves: 0.2 };

export const moodAirs: Record<Mood, MoodAir> = {
    serene: untouched,
    hopeful: untouched,
    solitary: { ...untouched, fill: 0.92, haze: 1.15, shade: [0.96, 1, 1.05], lamps: '#f4f1e6' },
    curious: { ...untouched, haze: 1.1, tint: [1.02, 1, 0.97], shade: [0.95, 1.04, 1.06], lamps: '#e6ffe0' },
    lonely: {
        ...untouched,
        fill: 0.85,
        sun: 0.8,
        haze: 1.25,
        hazeTint: [0.9, 0.98, 1.08],
        tint: [0.96, 1, 1.04],
        shade: [0.85, 0.98, 1.16],
        clouds: 0.2,
        lamps: '#cfe2ff',
    },
    melancholy: {
        ...untouched,
        fill: 0.85,
        sun: 0.75,
        haze: 1.35,
        hazeTint: [1, 0.96, 1.05],
        tint: [1, 0.98, 0.98],
        shade: [0.96, 0.92, 1.14],
        clouds: 0.25,
        lamps: '#ffd9a0',
    },
    // Milky and rose-violet, the stars out by day, and everything that drifts drifting slowly.
    dreamy: {
        ...untouched,
        fill: 1.12,
        sun: 0.95,
        zenith: [1.2, 0.82, 1.25],
        haze: 1.4,
        hazeTint: [1.2, 0.93, 1.22],
        tint: [1.05, 0.97, 1.06],
        shade: [1.1, 0.86, 1.32],
        wind: 0.45,
        stars: 0.5,
        lamps: '#ffb3e6',
    },
    // The colour gone out of it but for a green like old glass, and the air quite still.
    eerie: {
        ...untouched,
        fill: 0.78,
        sun: 0.62,
        zenith: [0.78, 0.92, 0.88],
        haze: 1.6,
        hazeTint: [0.87, 1, 0.94],
        tint: [0.96, 1.01, 0.98],
        shade: [0.84, 1.03, 0.98],
        darkness: 0.25,
        wind: 0.12,
        motes: nothingStirs,
        clouds: 0.3,
        lamps: '#d2f2e0',
    },
    // Dark between the lamps, and the lamps the yellow of a bad tooth.
    creepy: {
        ...untouched,
        fill: 0.6,
        sun: 0.5,
        zenith: [0.7, 0.68, 0.72],
        haze: 1.5,
        hazeTint: [0.86, 0.8, 0.66],
        tint: [1, 0.97, 0.86],
        shade: [0.92, 0.88, 0.68],
        darkness: 0.45,
        wind: 0.4,
        motes: nothingStirs,
        clouds: 0.35,
        lamps: '#ffd15c',
    },
    // Red in every shadow, and a wind getting up.
    menacing: {
        ...untouched,
        fill: 0.7,
        sun: 0.72,
        zenith: [1.05, 0.62, 0.6],
        haze: 1.4,
        hazeTint: [1.12, 0.8, 0.73],
        tint: [1.03, 0.96, 0.93],
        shade: [1.2, 0.84, 0.8],
        darkness: 0.3,
        wind: 1.6,
        motes: { ...nothingStirs, leaves: 1 },
        clouds: 0.4,
        lamps: '#ff7a5c',
    },
};

const lerped = (from: Vec3, to: Vec3, share: number): Vec3 => [
    lerp(from[0], to[0], share),
    lerp(from[1], to[1], share),
    lerp(from[2], to[2], share),
];

/** What `mood` does to the air of a place it has a `hold` of, from 0 (nothing) to 1. */
export const moodAirAt = (mood: Mood, hold: number): MoodAir => {
    const full = moodAirs[mood];
    return {
        fill: lerp(1, full.fill, hold),
        sun: lerp(1, full.sun, hold),
        zenith: lerped(untouched.zenith, full.zenith, hold),
        haze: lerp(1, full.haze, hold),
        hazeTint: lerped(untouched.hazeTint, full.hazeTint, hold),
        tint: lerped(untouched.tint, full.tint, hold),
        shade: lerped(untouched.shade, full.shade, hold),
        darkness: full.darkness * hold,
        wind: lerp(1, full.wind, hold),
        motes: Object.fromEntries(typedEntries(full.motes).map(([kind, most = 1]) => [kind, lerp(1, most, hold)])),
        clouds: full.clouds * hold,
        stars: full.stars * hold,
        lamps: full.lamps,
    };
};
