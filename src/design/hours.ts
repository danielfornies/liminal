import { lerp, smoothFraction, smoothstep } from '../shared/math';
import { hashUnit } from '../shared/random';
import { lerp3 } from '../shared/vectors';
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
    /** The light left in the sky on the side the sun sets, added to it: the fire along the horizon, and the red and pink over it. */
    glow: Vec3;
    blush: Vec3;
    /** The rays that fan out from a low sun over the sky, and hang in the open air under it. */
    rays: Vec3;
    /** How much thin high cloud comes out to catch the light from beneath, from 0 to 1. */
    wisps: number;
    /** Stars, over what the place has, and how far the cloud parts, from 0 to 1. */
    stars: number;
    clears: number;
    /** How much wider the eye opens. */
    exposure: number;
    /** How much richer the colours of everything are, from 0: the film would have every evening peach and beige. */
    vivid: number;
    /** What is left of the heat that shakes the air over hot ground. */
    heat: number;
};

const day: HourLight = {
    sun: [1, 1, 1],
    fill: [1, 1, 1],
    haze: [1, 1, 1],
    zenith: [1, 1, 1],
    glow: [0, 0, 0],
    blush: [0, 0, 0],
    rays: [0, 0, 0],
    wisps: 0,
    stars: 0,
    clears: 0,
    exposure: 1,
    vivid: 0,
    heat: 1,
};

const night: HourLight = {
    sun: [0.06, 0.086, 0.146],
    fill: [0.05, 0.07, 0.13],
    haze: [0.035, 0.05, 0.09],
    zenith: [0.025, 0.035, 0.08],
    glow: [0, 0, 0],
    blush: [0, 0, 0],
    rays: [0, 0, 0],
    wisps: 0,
    stars: 1.3,
    clears: 0.55,
    exposure: 1.75,
    vivid: 0,
    heat: 0,
};

/** The sun low and gold. */
const gold: HourLight = {
    sun: [1.4, 0.84, 0.4],
    fill: [0.82, 0.7, 0.76],
    haze: [0.82, 0.57, 0.38],
    zenith: [0.6, 0.64, 0.95],
    glow: [1, 0.37, 0.025],
    blush: [0.2, 0.075, 0.03],
    rays: [0.36, 0.17, 0.03],
    wisps: 0.65,
    stars: 0,
    clears: 0.45,
    exposure: 1.05,
    vivid: 0.55,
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
            sun: [1.25, 0.4, 0.1],
            fill: [0.52, 0.38, 0.52],
            haze: [0.4, 0.22, 0.28],
            zenith: [0.26, 0.31, 0.72],
            glow: [1.3, 0.32, 0.006],
            blush: [0.36, 0.045, 0.075],
            rays: [0.44, 0.12, 0.018],
            wisps: 0.9,
            stars: 0.05,
            clears: 0.6,
            exposure: 1.15,
            vivid: 0.62,
            heat: 0.25,
        },
        holds: 50,
        turns: 45,
    },
    // Gone, and the whole sky lit from under the horizon, red and pink.
    {
        light: {
            sun: [0, 0, 0],
            fill: [0.3, 0.19, 0.33],
            haze: [0.17, 0.1, 0.18],
            zenith: [0.13, 0.145, 0.33],
            glow: [1, 0.17, 0.006],
            blush: [0.34, 0.04, 0.08],
            rays: [0.32, 0.055, 0.05],
            wisps: 1,
            stars: 0.25,
            clears: 0.6,
            exposure: 1.3,
            vivid: 0.46,
            heat: 0.05,
        },
        holds: 45,
        turns: 60,
    },
    // An ember on the horizon, violet over it, and the first stars.
    {
        light: {
            sun: [0, 0, 0],
            fill: [0.13, 0.11, 0.25],
            haze: [0.055, 0.045, 0.115],
            zenith: [0.045, 0.07, 0.21],
            glow: [0.27, 0.05, 0.003],
            blush: [0.045, 0.009, 0.045],
            rays: [0, 0, 0],
            wisps: 0.35,
            stars: 0.7,
            clears: 0.6,
            exposure: 1.35,
            vivid: 0.42,
            heat: 0,
        },
        holds: 25,
        turns: 65,
    },
    { light: night, holds: 190, turns: 90 },
    // The sky pales on the other side.
    {
        light: {
            sun: [0, 0, 0],
            fill: [0.24, 0.23, 0.36],
            haze: [0.2, 0.2, 0.32],
            zenith: [0.12, 0.17, 0.38],
            glow: [0.5, 0.17, 0.06],
            blush: [0.24, 0.07, 0.16],
            rays: [0, 0, 0],
            wisps: 0.7,
            stars: 0.4,
            clears: 0.3,
            exposure: 1.4,
            vivid: 0.35,
            heat: 0,
        },
        holds: 20,
        turns: 55,
        other: true,
    },
    {
        light: {
            sun: [1.0, 0.56, 0.34],
            fill: [0.54, 0.5, 0.64],
            haze: [0.62, 0.52, 0.58],
            zenith: [0.46, 0.55, 0.85],
            glow: [0.95, 0.36, 0.1],
            blush: [0.34, 0.1, 0.14],
            rays: [0.42, 0.2, 0.09],
            wisps: 0.8,
            stars: 0,
            clears: 0.3,
            exposure: 1.1,
            vivid: 0.35,
            heat: 0.1,
        },
        holds: 35,
        turns: 150,
        other: true,
    },
];

/** Seconds from one noon to the next. */
export const dayLength = hours.reduce((sum, { holds, turns }) => sum + holds + turns, 0);

/** Where each hour begins, in seconds from the start of the day, for a preview held at one. */
export const hourNames = {
    day: 0,
    gold: 470,
    sunset: 640,
    dusk: 735,
    twilight: 840,
    night: 930,
    dawn: 1210,
    morning: 1285,
} as const;

export type HourName = keyof typeof hourNames;

/** One light turned `t` of the way into another. */
export const mixedHours = (from: HourLight, to: HourLight, t: number): HourLight => ({
    sun: lerp3(from.sun, to.sun, t),
    fill: lerp3(from.fill, to.fill, t),
    haze: lerp3(from.haze, to.haze, t),
    zenith: lerp3(from.zenith, to.zenith, t),
    glow: lerp3(from.glow, to.glow, t),
    blush: lerp3(from.blush, to.blush, t),
    rays: lerp3(from.rays, to.rays, t),
    wisps: lerp(from.wisps, to.wisps, t),
    stars: lerp(from.stars, to.stars, t),
    clears: lerp(from.clears, to.clears, t),
    exposure: lerp(from.exposure, to.exposure, t),
    vivid: lerp(from.vivid, to.vivid, t),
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
    [690, 1.5],
    [735, -2],
    [840, -5],
    [1230, -5],
    [1285, 3.5],
    [1315, 7],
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
export const moonWay = { rises: 850, sets: 1222, from: 28, to: 76, height: 32 } as const;

/** What lights the sky: the sun so high, in degrees, or the moon so far `along` its arc. */
export type SkyBody = { body: 'sun'; elevation: number } | { body: 'moon'; along: number };

/** Where the sun or the moon is, `seconds` into a day. */
export const skyBodyAt = (seconds: number): SkyBody => {
    const second = ((seconds % dayLength) + dayLength) % dayLength;
    const { rises, sets, from, to } = moonWay;
    if (second < rises || second >= sets) return { body: 'sun', elevation: sunElevation(second) };

    return { body: 'moon', along: lerp(from, to, (second - rises) / (sets - rises)) };
};

/**
 * The light in a place sunk so deep that it falls straight in or not at all (`Atmosphere.hours`, `overhead`): the sun is gone
 * behind the walls from `gone` degrees up, and all there from `whole` on, and the moon, in a slot of dark rock, shows by
 * `moon` times as much of each colour as it does over open ground. An evening makes its colours richer by only `vivid` as much,
 * since rock that is red already would burn.
 */
const overhead: { gone: number; whole: number; moon: Vec3; vivid: number } = {
    gone: 12,
    whole: 34,
    moon: [1.15, 2.1, 4.4],
    vivid: 0.3,
};

/** `light`, the light `seconds` into a day, as it is down in such a place. */
export const overheadLight = (light: HourLight, seconds: number): HourLight => {
    const up = skyBodyAt(seconds);
    const { gone, whole, moon, vivid } = overhead;
    const reaching = up.body === 'sun' ? smoothstep(gone, whole, up.elevation) : 1;
    const [r, g, b] = up.body === 'sun' ? ([1, 1, 1] as const) : moon;
    const [red, green, blue] = light.sun;
    const sun: Vec3 = [red * r * reaching, green * g * reaching, blue * b * reaching];
    return { ...light, sun, rays: [0, 0, 0], vivid: light.vivid * vivid };
};

/** The second of the day the sun stands as low as in the evening that stays, on its way down: where the clock goes on from it. */
export const heldGoldSecond = (() => {
    let second: number = hourNames.gold;
    while (sunElevation(second) < heldGold.elevation) second--;
    return second;
})();

/** An hour as far as a place keeps hours: `amount` 0 leaves its own light. */
export const hourKept = (light: HourLight, amount: number): HourLight => mixedHours(day, light, amount);

/**
 * The second of the day it always is on the streets of home on the way out: the middle of the afternoon, its light still white,
 * the sun far enough down that every tree, pole and wall lays its shade across the road.
 */
export const homeSecond = 322;

/** The second of the day a walk begins at: some way into the day, so the first evening comes within minutes. */
export const firstSecond = (seed: number): number => lerp(20, 260, hashUnit(seed, 'hours', 'first'));
