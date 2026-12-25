import type { Vec2, Vec3 } from './geometry';

/**
 * What the sky is doing over the open air. It holds for a spell, then turns slowly into another.
 *
 * - `clear`: a still, clean sky. `overcast`: a lid of grey cloud, the light flat. `mist`: the
 *   distance gone pale, only in heaven. `fog`: the near world only, low banks rolling over the ground.
 * - `gale`: the wind tearing across. `drizzle`: a fine rain. `rain`: rain in earnest.
 * - `dustStorm`: a brown wall of blown sand, only over the desert.
 * - `snowfall`: snow coming down thick and slow. `blizzard`: a white wall of it driven sideways, nothing to be
 *   seen past a few steps. `northernLights`: a night hard and clear with an aurora over it.
 * - `distantStorm`: thunder rolling round the horizon, flickers in far cloud. `thunderhead`: a storm cloud towering
 *   over the land in clear air, lightning going through it, and hardly a breath of wind. `storm`: the storm overhead.
 */
export const weatherStates = [
    'clear',
    'overcast',
    'mist',
    'fog',
    'gale',
    'drizzle',
    'rain',
    'dustStorm',
    'distantStorm',
    'thunderhead',
    'storm',
    'snowfall',
    'blizzard',
    'northernLights',
] as const;
export type WeatherState = (typeof weatherStates)[number];

export const isWeatherState = (value: unknown): value is WeatherState => weatherStates.some((state) => state === value);

/**
 * What a weather does to a place open to the sky, each a factor on the place's own look where 1 leaves it
 * as it is.
 *
 * - `fill` scales the sky's fill light and `sun` the sun or moon.
 * - `haze` scales the haze's density, which thickens to at least `hazeFloor` per metre, and `hazeTint`
 *   multiplies its colour. `hazeGlow`, from 0 to 1, lifts its colour towards the sky's fill, as mist
 *   catches the light rather than darkening it. `clouds` is added to the sky's cover, from -1 to 1.
 * - `groundMist`, from 0 to 1, is how much mist lies over the ground: a low layer rolling on the wind, paler than
 *   the haze's own colour, with the lamps glowing into it.
 * - `wind` scales how hard the wind blows, and `gustiness` how widely it swings between lull and gust.
 * - `banks`, from 0 to 1, is how patchily the haze lies, in banks drifting on the wind, and `walls`, from 0 to 1, how
 *   far it gathers into walls a hundred metres across with clearer air between them, which come over one by one.
 * - `dust` scales how thick the blown sand and dust hang.
 * - `rain` is how hard it rains, as a share of a downpour.
 * - `snow` is how hard it snows, as a share of a blizzard, and `aurora` how brightly a polar aurora shows, from 0
 *   to 1, in a place whose sky holds one.
 * - `thunderheads`, from 0 to 1, is how far storm clouds tower over the horizon.
 * - Lightning strikes `strikesPerMinute` times a minute, between `strikeMeters` away.
 */
export type WeatherTraits = {
    fill: number;
    sun: number;
    haze: number;
    hazeFloor: number;
    hazeTint: Vec3;
    hazeGlow: number;
    groundMist: number;
    clouds: number;
    wind: number;
    gustiness: number;
    banks: number;
    walls: number;
    dust: number;
    rain: number;
    snow: number;
    aurora: number;
    thunderheads: number;
    strikesPerMinute: number;
    strikeMeters: Vec2;
};
