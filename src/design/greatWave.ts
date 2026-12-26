import { clamp, lerp, smoothstep } from '../shared/math';
import { hashUnit } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { Mood } from '../types/moods';
import type { WeatherTraits } from '../types/weather';
import type { Bays } from './coastBays';

/**
 * How the great wave stands when it has come so near. Lengths are in metres.
 *
 * - It is `height` high and `away` off, straight out to sea.
 * - `apron` is how far its foot runs out before it, as a share of how far a wave far off does: the nearer, the steeper.
 * - `leans` is how far its crest hangs out over its face, to its height.
 * - `veiled` is how much of its crest and of its foot the haze has, on a fair day.
 */
export type WaveStance = {
    height: number;
    away: number;
    apron: number;
    leans: number;
    veiled: { crest: number; foot: number };
};

/**
 * The great wave comes nearer the further the dream has been walked, and never goes back. How near it has come runs
 * from 0, where there is only the sea, to 1, where it hangs over the shore. It never arrives.
 *
 * - `stances` are how it stands at some points on the way (`at`), and between two of them it stands between the two.
 *   Before the first there is none.
 * - Each time it goes unseen on a shore it comes `comes` nearer, and while it is watched it `creeps` by so much a second.
 * - `ebbs` is how far the tide has drawn out before it, in metres, with no wave yet and with the wave at its nearest.
 * - `wonderFrom` is how near it must be for anything impossible to be seen of it.
 * - `omen` is over which stretch of its coming the shore feels it (see `WaveManner`).
 */
export const greatWaveConfig = {
    stances: [
        { at: 0.16, height: 120, away: 5000, apron: 1, leans: 0.04, veiled: { crest: 0.66, foot: 0.86 } },
        { at: 0.38, height: 300, away: 3000, apron: 1, leans: 0.04, veiled: { crest: 0.42, foot: 0.74 } },
        { at: 0.6, height: 520, away: 1800, apron: 1, leans: 0.05, veiled: { crest: 0.26, foot: 0.62 } },
        { at: 0.8, height: 560, away: 1200, apron: 0.9, leans: 0.09, veiled: { crest: 0.16, foot: 0.5 } },
        { at: 1, height: 600, away: 1000, apron: 0.75, leans: 0.17, veiled: { crest: 0.1, foot: 0.4 } },
    ],
    comes: 0.045,
    creeps: 0.0003,
    ebbs: [0.7, 5.6],
    wonderFrom: 0.5,
    omen: { from: 0.55, to: 0.95 },
} as const;

/**
 * What the wave is like off one bay, which the bay's mood decides. How near it is, and whether it is there at all, is never
 * the mood's to say.
 *
 * - `look`: how fast its water climbs (`pace`), how bright its water is (`shade`), how much light comes through under the crest
 *   (`glow`), how much foam lies on it (`foam`), how `rough` its water is and how `ragged` its crest, how plainly it stands out
 *   of the haze (`clear`) and how far its crest hangs out (`leans`), each to the usual; and how far it is drained of colour
 *   (`grey`), from 0 to 1.
 * - `sound`: how loud its weight in the air is and its falling crest, to the usual, the low `note` it hums, from 0 to 1, and
 *   what it leaves of the `surf` on the beach.
 * - `shore`: what is left of the birds' song and of the light as it comes near, and how hard the wind then blows.
 */
export type WaveManner = {
    look: Record<'pace' | 'shade' | 'glow' | 'foam' | 'rough' | 'ragged' | 'grey' | 'clear' | 'leans', number>;
    sound: Record<'weight' | 'crest' | 'note' | 'surf', number>;
    shore: Record<'birds' | 'light' | 'wind', number>;
};

export const waveManners = {
    /** Slow and smooth, the light coming through it, and almost no sound. */
    glassy: {
        look: { pace: 0.55, shade: 1.1, glow: 2.4, foam: 0.3, rough: 0.5, ragged: 0.35, grey: 0, clear: 1, leans: 0.9 },
        sound: { weight: 0.35, crest: 0.1, note: 0, surf: 1 },
        shore: { birds: 1, light: 0.92, wind: 0.8 },
    },
    /** Pale and grey, half of it lost in the haze, humming one low note. */
    faded: {
        look: { pace: 0.8, shade: 1, glow: 0.5, foam: 0.7, rough: 0.8, ragged: 0.7, grey: 0.8, clear: 0.45, leans: 1 },
        sound: { weight: 0.6, crest: 0.2, note: 1, surf: 0.8 },
        shore: { birds: 0, light: 0.8, wind: 1.3 },
    },
    /** No foam, no spray and no sound at all, and the wind drops. */
    silent: {
        look: { pace: 0.7, shade: 0.7, glow: 0.8, foam: 0, rough: 0.4, ragged: 0.1, grey: 0.3, clear: 1.7, leans: 1 },
        sound: { weight: 0, crest: 0, note: 0, surf: 0.1 },
        shore: { birds: 0, light: 0.75, wind: 0.15 },
    },
    /** Nearly black, its crest in rags, and a roar that is felt. */
    black: {
        look: {
            pace: 1.5,
            shade: 0.24,
            glow: 0.05,
            foam: 1.1,
            rough: 1.25,
            ragged: 1.35,
            grey: 0.4,
            clear: 2.2,
            leans: 1.35,
        },
        sound: { weight: 1.25, crest: 1.6, note: 0, surf: 1 },
        shore: { birds: 0, light: 0.6, wind: 2.2 },
    },
} as const satisfies Record<string, WaveManner>;

/** Which wave stands off a bay of each mood. */
export const waveMannerOf = {
    serene: 'glassy',
    dreamy: 'glassy',
    curious: 'glassy',
    hopeful: 'glassy',
    solitary: 'glassy',
    lonely: 'faded',
    melancholy: 'faded',
    eerie: 'silent',
    creepy: 'black',
    menacing: 'black',
} as const satisfies Record<Mood, keyof typeof waveManners>;

/**
 * What is impossible about the wave off the last bays of a walk, one thing to a bay: `stops` is water that stands still while
 * it is stared at, and `swims` something vast that crosses inside its face.
 */
export const waveWonders = ['stops', 'swims'] as const;
export type WaveWonder = (typeof waveWonders)[number];

/** The wonder off one bay of a walk. Each comes once, the seed says in which order, and never off the first shore of several. */
export const waveWonder = (seed: number, { bays }: Pick<Bays, 'bays'>, bay: number): WaveWonder | undefined => {
    const late = bay - (bays.length - waveWonders.length);
    if (late < 0 || (bay === 0 && bays.length > 1)) return undefined;

    const turned = hashUnit(seed, 'wave wonder') < 0.5 ? 1 : 0;
    return waveWonders[(late + turned) % waveWonders.length];
};

/** How near the wave may come off one bay of a walk: from the least, on the way there, to the most, however long one stays. */
export const waveSpan = ({ bays }: Pick<Bays, 'bays'>, bay: number): Vec2 => [
    bay / bays.length,
    (bay + 1) / bays.length,
];

/** The wave as one bay has it: how near it may come (`waveSpan`), the mood it takes after, and its wonder where it has one. */
export type WaveAshore = { span: Vec2; mood: Mood; wonder?: WaveWonder };

/** How the wave stands once it has come so `near`; none where there is only the sea. */
export const waveStance = (near: number): WaveStance | undefined => {
    const { stances } = greatWaveConfig;
    if (near < stances[0].at) return undefined;

    const next = Math.max(
        1,
        stances.findIndex(({ at }) => at >= near),
    );
    const [from, to] = [stances[next - 1], stances[next]];
    const t = clamp((near - from.at) / (to.at - from.at), 0, 1);
    return {
        height: lerp(from.height, to.height, t),
        // As it is seen: twice as near is as big a step from far off as from close by.
        away: from.away * (to.away / from.away) ** t,
        apron: lerp(from.apron, to.apron, t),
        leans: lerp(from.leans, to.leans, t),
        veiled: {
            crest: lerp(from.veiled.crest, to.veiled.crest, t),
            foot: lerp(from.veiled.foot, to.veiled.foot, t),
        },
    };
};

/** How far the tide draws out before a wave that has come so `near`, in metres. */
export const waveEbb = (near: number): number => lerp(...greatWaveConfig.ebbs, near);

/** How much a shore feels of a wave that has come so `near`, from 0 to 1. */
export const waveOmen = (near: number): number => {
    const { from, to } = greatWaveConfig.omen;
    return smoothstep(from, to, near);
};

/** What is left of the weather on the `shore` of the wave, as far as its `omen` is felt. */
export const underWave = (
    traits: WeatherTraits,
    omen: number,
    { wind, light }: WaveManner['shore'],
): WeatherTraits => ({
    ...traits,
    wind: lerp(traits.wind, wind, omen),
    fill: traits.fill * lerp(1, light, omen),
    sun: traits.sun * lerp(1, light, omen),
});
