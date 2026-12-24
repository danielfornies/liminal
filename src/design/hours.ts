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
    /** How high the sun stands, in degrees. */
    elevation: number;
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
};

/** The sun of a place that keeps no hours, and of the middle of the day: as high as `worldConfig.sunDirection`. */
const noonElevation = 62;

const day: HourLight = {
    elevation: noonElevation,
    sun: [1, 1, 1],
    fill: [1, 1, 1],
    haze: [1, 1, 1],
    zenith: [1, 1, 1],
    glow: [0, 0, 0],
    stars: 0,
    clears: 0,
    exposure: 1,
};

const night: HourLight = {
    elevation: noonElevation,
    sun: [0.035, 0.05, 0.085],
    fill: [0.05, 0.07, 0.13],
    haze: [0.035, 0.05, 0.09],
    zenith: [0.025, 0.035, 0.08],
    glow: [0, 0, 0],
    stars: 1.3,
    clears: 0.55,
    exposure: 1.75,
};

/**
 * The hours in order, each held for `holds` seconds and `turns` seconds in turning into the next. The sun goes
 * down on one side of the world and comes up on the `other`: it is out of sight while it crosses under.
 */
const hours: readonly { light: HourLight; holds: number; turns: number; other?: true }[] = [
    { light: day, holds: 300, turns: 170 },
    // The sun low and gold.
    {
        light: {
            elevation: 15,
            sun: [1.25, 0.86, 0.5],
            fill: [0.84, 0.74, 0.76],
            haze: [1.12, 0.88, 0.68],
            zenith: [0.8, 0.76, 0.92],
            glow: [0.34, 0.16, 0.05],
            stars: 0,
            clears: 0.45,
            exposure: 1.05,
        },
        holds: 60,
        turns: 110,
    },
    // On the horizon, red.
    {
        light: {
            elevation: 2.6,
            sun: [1.1, 0.42, 0.14],
            fill: [0.5, 0.4, 0.5],
            haze: [0.86, 0.5, 0.4],
            zenith: [0.4, 0.36, 0.62],
            glow: [0.95, 0.3, 0.07],
            stars: 0.05,
            clears: 0.6,
            exposure: 1.15,
        },
        holds: 45,
        turns: 40,
    },
    // Gone, and its light still in the sky.
    {
        light: {
            elevation: -3,
            sun: [0, 0, 0],
            fill: [0.22, 0.2, 0.34],
            haze: [0.32, 0.22, 0.32],
            zenith: [0.13, 0.13, 0.3],
            glow: [0.42, 0.1, 0.09],
            stars: 0.45,
            clears: 0.6,
            exposure: 1.4,
        },
        holds: 20,
        turns: 80,
    },
    { light: night, holds: 190, turns: 90 },
    // The sky pales on the other side.
    {
        light: {
            elevation: -3,
            sun: [0, 0, 0],
            fill: [0.2, 0.23, 0.34],
            haze: [0.26, 0.28, 0.4],
            zenith: [0.13, 0.17, 0.34],
            glow: [0.14, 0.09, 0.12],
            stars: 0.4,
            clears: 0.3,
            exposure: 1.4,
        },
        holds: 15,
        turns: 50,
        other: true,
    },
    {
        light: {
            elevation: 5,
            sun: [0.85, 0.56, 0.42],
            fill: [0.52, 0.52, 0.66],
            haze: [0.8, 0.7, 0.72],
            zenith: [0.5, 0.56, 0.8],
            glow: [0.4, 0.2, 0.15],
            stars: 0,
            clears: 0.3,
            exposure: 1.1,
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

const mixed = (from: HourLight, to: HourLight, t: number): HourLight => ({
    elevation: lerp(from.elevation, to.elevation, t),
    sun: between(from.sun, to.sun, t),
    fill: between(from.fill, to.fill, t),
    haze: between(from.haze, to.haze, t),
    zenith: between(from.zenith, to.zenith, t),
    glow: between(from.glow, to.glow, t),
    stars: lerp(from.stars, to.stars, t),
    clears: lerp(from.clears, to.clears, t),
    exposure: lerp(from.exposure, to.exposure, t),
});

/** The light `seconds` into a day, and whether it comes from the side the sun rises on. */
export const hourAt = (seconds: number): { light: HourLight; rising: boolean } => {
    let left = ((seconds % dayLength) + dayLength) % dayLength;
    for (const [index, { light, holds, turns, other }] of hours.entries()) {
        if (left < holds) return { light, rising: other ?? false };

        if (left < holds + turns) {
            const t = smoothFraction((left - holds) / turns);
            const next = hours[(index + 1) % hours.length];
            return { light: mixed(light, next.light, t), rising: other ?? false };
        }
        left -= holds + turns;
    }
    return { light: day, rising: false };
};

/** An hour as far as a place keeps hours: `amount` 0 leaves its own light. */
export const hourKept = (light: HourLight, amount: number): HourLight => mixed(day, light, amount);

/** The second of the day a walk begins at: some way into the day, so the first evening comes within minutes. */
export const firstSecond = (seed: number): number => lerp(20, 260, hashUnit(seed, 'hours', 'first'));
