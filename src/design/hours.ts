import { lerp, smoothFraction } from '../shared/math';
import { hashUnit } from '../shared/random';
import type { Vec3 } from '../types/geometry';

/**
 * The hours of the dream. Open places that keep them (`Atmosphere.hours`) go from day through a long evening into night
 * and out again, on one slow clock the whole world shares; every other place stays for ever at its own time.
 */

/**
 * What an hour does to a place's own light, each a factor on it: `sun` on its sun, or by night its moon, `fill` on the
 * light of sky and ground, `haze` and `zenith` on the colours of its sky.
 */
export type HourLight = {
    sun: Vec3;
    fill: Vec3;
    haze: Vec3;
    zenith: Vec3;
    /** The light left in the sky low down on the side the sun sets, added to it. */
    glow: Vec3;
    /** Stars, over what the place has, and how far the cloud parts, from 0 to 1. */
    stars: number;
    clears: number;
    /** How much wider the eye opens. */
    exposure: number;
    /** What is left of the heat that shakes the air over hot ground. */
    heat: number;
};

const day: HourLight = {
    sun: [1, 1, 1],
    fill: [1, 1, 1],
    haze: [1, 1, 1],
    zenith: [1, 1, 1],
    glow: [0, 0, 0],
    stars: 0,
    clears: 0,
    exposure: 1,
    heat: 1,
};

const night: HourLight = {
    sun: [0.06, 0.086, 0.146],
    fill: [0.05, 0.07, 0.13],
    haze: [0.035, 0.05, 0.09],
    zenith: [0.025, 0.035, 0.08],
    glow: [0, 0, 0],
    stars: 1.3,
    clears: 0.55,
    exposure: 1.75,
    heat: 0,
};

/** The sun low and gold. */
const gold: HourLight = {
    sun: [1.25, 0.86, 0.5],
    fill: [0.84, 0.74, 0.76],
    haze: [1.12, 0.88, 0.68],
    zenith: [0.8, 0.76, 0.92],
    glow: [0.34, 0.16, 0.05],
    stars: 0,
    clears: 0.45,
    exposure: 1.05,
    heat: 0.6,
};

/**
 * The gold evening a place may stay in for ever (`Atmosphere.hours`), and how high its sun stands, in degrees: a little
 * higher than the passing one's, so it still comes in over the houses' eaves and reaches their floors.
 */
export const heldGold: { light: HourLight; elevation: number } = { light: { ...gold, clears: 0.6 }, elevation: 24 };

/**
 * The hours in order, the light of each held for `holds` seconds and `turns` seconds in turning into the next. The sun
 * goes down on one side of the world and comes up on the `other`: it is out of sight while it crosses under.
 */
const hours: readonly { light: HourLight; holds: number; turns: number; other?: true }[] = [
    { light: day, holds: 300, turns: 170 },
    { light: gold, holds: 60, turns: 110 },
    // On the horizon, red.
    {
        light: {
            sun: [1.1, 0.42, 0.14],
            fill: [0.5, 0.4, 0.5],
            haze: [0.86, 0.5, 0.4],
            zenith: [0.4, 0.36, 0.62],
            glow: [0.95, 0.3, 0.07],
            stars: 0.05,
            clears: 0.6,
            exposure: 1.15,
            heat: 0.25,
        },
        holds: 45,
        turns: 40,
    },
    // Gone, and its light still in the sky.
    {
        light: {
            sun: [0, 0, 0],
            fill: [0.22, 0.2, 0.34],
            haze: [0.32, 0.22, 0.32],
            zenith: [0.13, 0.13, 0.3],
            glow: [0.42, 0.1, 0.09],
            stars: 0.45,
            clears: 0.6,
            exposure: 1.4,
            heat: 0.05,
        },
        holds: 20,
        turns: 80,
    },
    { light: night, holds: 190, turns: 90 },
    // The sky pales on the other side.
    {
        light: {
            sun: [0, 0, 0],
            fill: [0.2, 0.23, 0.34],
            haze: [0.26, 0.28, 0.4],
            zenith: [0.13, 0.17, 0.34],
            glow: [0.14, 0.09, 0.12],
            stars: 0.4,
            clears: 0.3,
            exposure: 1.4,
            heat: 0,
        },
        holds: 15,
        turns: 50,
        other: true,
    },
    {
        light: {
            sun: [0.85, 0.56, 0.42],
            fill: [0.52, 0.52, 0.66],
            haze: [0.8, 0.7, 0.72],
            zenith: [0.5, 0.56, 0.8],
            glow: [0.4, 0.2, 0.15],
            stars: 0,
            clears: 0.3,
            exposure: 1.1,
            heat: 0.1,
        },
        holds: 30,
        turns: 150,
        other: true,
    },
];

/** Seconds from one noon to the next. */
export const dayLength = hours.reduce((sum, { holds, turns }) => sum + holds + turns, 0);

/** Where each hour begins, in seconds from the start of the day, for a preview held at one. */
export const hourNames = { day: 0, gold: 470, sunset: 640, dusk: 725, night: 825, dawn: 1105, morning: 1170 } as const;

export type HourName = keyof typeof hourNames;

const between = (from: Vec3, to: Vec3, t: number): Vec3 => [
    lerp(from[0], to[0], t),
    lerp(from[1], to[1], t),
    lerp(from[2], to[2], t),
];

/** One light turned `t` of the way into another. */
export const mixedHours = (from: HourLight, to: HourLight, t: number): HourLight => ({
    sun: between(from.sun, to.sun, t),
    fill: between(from.fill, to.fill, t),
    haze: between(from.haze, to.haze, t),
    zenith: between(from.zenith, to.zenith, t),
    glow: between(from.glow, to.glow, t),
    stars: lerp(from.stars, to.stars, t),
    clears: lerp(from.clears, to.clears, t),
    exposure: lerp(from.exposure, to.exposure, t),
    heat: lerp(from.heat, to.heat, t),
});

/** The light `seconds` into a day, and whether it comes from the side the sun rises on. */
export const hourAt = (seconds: number): { light: HourLight; rising: boolean } => {
    let left = ((seconds % dayLength) + dayLength) % dayLength;
    for (const [index, { light, holds, turns, other }] of hours.entries()) {
        if (left < holds) return { light, rising: other ?? false };

        if (left < holds + turns) {
            const t = smoothFraction((left - holds) / turns);
            const next = hours[(index + 1) % hours.length];
            return { light: mixedHours(light, next.light, t), rising: other ?? false };
        }
        left -= holds + turns;
    }
    return { light: day, rising: false };
};

/** The height of the sun at noon, in degrees, and of a place that keeps no hours: as high as `worldConfig.sunDirection`. */
export const noonElevation = 62;

/**
 * How high the sun stands, in degrees, at seconds of the day from one noon to the next. It never stops on its way: the
 * light of an hour holds while the sun goes on through it.
 */
const sunHeights: readonly (readonly [second: number, elevation: number])[] = [
    [170, noonElevation],
    [470, 18],
    [530, 12.5],
    [640, 4],
    [685, 1.2],
    [725, -2.5],
    [1120, -2.5],
    [1170, 3.5],
    [1200, 7],
    [170 + dayLength, noonElevation],
];

/** How fast the sun climbs at each of {@link sunHeights}, between its paces either side, so it never overshoots one. */
const sunSlopes = sunHeights.map((_, index) => {
    if (index === 0 || index === sunHeights.length - 1) return 0;

    const [before, after] = [index - 1, index].map((from) => {
        const [[start, low], [end, high]] = [sunHeights[from], sunHeights[from + 1]];
        return (high - low) / (end - start);
    });
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
});

const sunElevation = (second: number): number => {
    const at = second < sunHeights[0][0] ? second + dayLength : second;
    const index = sunHeights.findIndex(([until], next) => next > 0 && at <= until) - 1;
    const [[start, from], [end, to]] = [sunHeights[index], sunHeights[index + 1]];
    const span = end - start;
    const t = (at - start) / span;
    return (
        lerp(from, to, smoothFraction(t)) + t * (1 - t) * span * ((1 - t) * sunSlopes[index] - t * sunSlopes[index + 1])
    );
};

/**
 * The moon's way: up from `rises` to `sets`, in seconds of the day, both while no light shows, and how far round its
 * arc it goes in that time, in degrees from where the arc leaves the horizon. It hangs low enough to be met by an eye
 * looking ahead: at its highest the arc stands `height` degrees up.
 */
export const moonWay = { rises: 735, sets: 1112, from: 28, to: 76, height: 32 } as const;

/** What lights the sky: the sun so high, in degrees, or the moon so far `along` its arc. */
export type SkyBody = { body: 'sun'; elevation: number } | { body: 'moon'; along: number };

/** Where the sun or the moon is, `seconds` into a day. */
export const skyBodyAt = (seconds: number): SkyBody => {
    const second = ((seconds % dayLength) + dayLength) % dayLength;
    const { rises, sets, from, to } = moonWay;
    if (second < rises || second >= sets) return { body: 'sun', elevation: sunElevation(second) };

    return { body: 'moon', along: lerp(from, to, (second - rises) / (sets - rises)) };
};

/** The second of the day the sun stands as low as in the evening that stays, on its way down: where the clock goes on from it. */
export const heldGoldSecond = (() => {
    let second: number = hourNames.gold;
    while (sunElevation(second) < heldGold.elevation) second--;
    return second;
})();

/** An hour as far as a place keeps hours: `amount` 0 leaves its own light. */
export const hourKept = (light: HourLight, amount: number): HourLight => mixedHours(day, light, amount);

/** The second of the day a walk begins at: some way into the day, so the first evening comes within minutes. */
export const firstSecond = (seed: number): number => lerp(20, 260, hashUnit(seed, 'hours', 'first'));
