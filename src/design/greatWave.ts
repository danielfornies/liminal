import { clamp, lerp, smoothstep } from '../shared/math';
import type { Vec2 } from '../types/geometry';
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
 * - `omen` is over which stretch of its coming the shore feels it: the birds stop, the wind gets up to `wind` times the
 *   usual and the light falls to `light` of itself.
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
    omen: { from: 0.55, to: 0.95, wind: 1.9, light: 0.72 },
} as const;

/** How near the wave may come off one bay of a walk: from the least, on the way there, to the most, however long one stays. */
export const waveSpan = ({ bays }: Pick<Bays, 'bays'>, bay: number): Vec2 => [
    bay / bays.length,
    (bay + 1) / bays.length,
];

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

/** What is left of the weather under the wave, as far as its `omen` is felt: a wind off it, and less light. */
export const underWave = (traits: WeatherTraits, omen: number): WeatherTraits => {
    if (omen <= 0) return traits;

    const { wind, light } = greatWaveConfig.omen;
    return {
        ...traits,
        wind: Math.max(traits.wind, lerp(traits.wind, wind, omen)),
        fill: traits.fill * lerp(1, light, omen),
        sun: traits.sun * lerp(1, light, omen),
    };
};
