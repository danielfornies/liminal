import { smoothstep } from '../shared/math';
import { hash, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import { valleyLine } from './elevation';

/**
 * The lie of the downs (`ZoneDefinition.terrain.wold`): long green waves with nothing on them, a brook winding along
 * the floor of each valley with a path beside it, and now and then another path going off over the hills. All of it is
 * worked out from a point of the world alone, so it runs on through as many chunks as there are downs. Metres.
 */
export const downlandConfig = {
    /** The waves: how high, how long from crest to crest, and how much longer they run along their crests. */
    waves: { height: 6.4, across: 54, along: 150, swell: 0.7, swellAcross: 21 },
    /** The brook: how far its bed lies under the valley's floor and its water does, and from where to where its banks go down. */
    brook: { depth: 1.05, surface: 0.5, banks: [1.2, 3.6], bed: 2.1, calm: [3, 26] },
    /** The paths: half their width, how far they are worn down, how far off the brook one keeps and by how much it strays. */
    path: { half: 0.62, worn: 0.14, beside: 6.2, strays: 2.2, straysOver: 37, wavelength: 230 },
} as const;

/** The least a line's noise changes over a metre, so that a brook which hardly bends spreads into a pool and no further. */
const leastSlope = 0.0016;

/** Beyond this many metres from a line nothing asks how far off it is. */
const farOff = 40;

/** The streams of the waves, the swell, the path over the hills and the straying of the one by the brook, by world. */
const streams = new Map<number, Record<'waves' | 'swell' | 'path' | 'towpath' | 'lie', number>>();

const streamsOf = (seed: number) => {
    let own = streams.get(seed);
    if (!own) {
        const stream = (name: string) => hash(seed, 'downs', name);
        own = {
            waves: stream('waves'),
            swell: stream('swell'),
            path: stream('path'),
            towpath: stream('towpath'),
            lie: ((stream('lie') % 360) * Math.PI) / 180,
        };
        streams.set(seed, own);
    }
    return own;
};

/**
 * How far a point lies from the line where `field` is 0, in metres, negative on one side of it. It is only right near
 * the line: where the field is over `near` it is taken to be far off.
 */
const offLine = (field: (point: Vec2) => number, [x, z]: Vec2, near: number): number => {
    const value = field([x, z]);
    if (Math.abs(value) > near) return Math.sign(value) * farOff;

    const [dx, dz] = [field([x + 1, z]) - field([x - 1, z]), field([x, z + 1]) - field([x, z - 1])];
    const off = value / Math.max(leastSlope, Math.hypot(dx, dz) / 2);
    return Math.max(-farOff, Math.min(farOff, off));
};

/** How far a point lies from the middle of the nearest brook, negative on its far side. */
const offBrook = (seed: number, point: Vec2): number => offLine(([x, z]) => valleyLine(seed, x, z), point, 0.8);

/** How far a point lies from the middle of the nearest path: the one along the brook, or one over the hills. */
const offPath = (seed: number, point: Vec2, brook: number): number => {
    const { beside, strays, straysOver, wavelength } = downlandConfig.path;
    const [x, z] = point;
    const { towpath, path } = streamsOf(seed);
    const kept = beside + strays * valueNoise(x / straysOver, z / straysOver, towpath);
    // Two lengths of noise, one turned against the other, so that the line never lies in a flat of both and spreads.
    const line = ([a, b]: Vec2): number =>
        valueNoise(a / wavelength, b / wavelength, path) +
        0.3 * valueNoise((a * 0.8 - b * 0.6) / (wavelength * 0.4), (a * 0.6 + b * 0.8) / (wavelength * 0.4), path + 1);
    const hill = offLine(line, point, 0.08);
    return Math.min(Math.abs(brook - kept), Math.abs(hill));
};

/** The waves at a point: long hills lying one behind another, with lower swells across them. */
const wavesAt = (seed: number, [x, z]: Vec2): number => {
    const { height, across, along, swell, swellAcross } = downlandConfig.waves;
    const { lie, waves, swell: low } = streamsOf(seed);
    const [u, v] = [x * Math.cos(lie) + z * Math.sin(lie), z * Math.cos(lie) - x * Math.sin(lie)];
    return (
        height * valueNoise(u / across, v / along, waves) + swell * valueNoise(x / swellAcross, z / swellAcross, low)
    );
};

/** How far the downs lift the land at a world point, or sink it where a brook or a path goes. */
export const downlandLift = (seed: number, point: Vec2): number => {
    const { brook, path } = downlandConfig;
    const off = offBrook(seed, point);
    const waves = wavesAt(seed, point) * smoothstep(brook.calm[0], brook.calm[1], Math.abs(off));
    const bed = brook.depth * (1 - smoothstep(brook.banks[0], brook.banks[1], Math.abs(off)));
    const worn = path.worn * (1 - smoothstep(path.half * 0.5, path.half * 1.7, offPath(seed, point, off)));
    return waves - bed - worn;
};

/** Whether a brook's water may lie over a world point: within its banks. */
export const inBrook = (seed: number, point: Vec2): boolean =>
    Math.abs(offBrook(seed, point)) < downlandConfig.brook.banks[1];

/** What the downs are of at a world point, where it is not the turf. */
export const downlandSoil = (seed: number, point: Vec2): 'brookBed' | 'downsPath' | undefined => {
    const off = offBrook(seed, point);
    if (Math.abs(off) < downlandConfig.brook.bed) return 'brookBed';

    return offPath(seed, point, off) < downlandConfig.path.half ? 'downsPath' : undefined;
};
