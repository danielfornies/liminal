import { clamp, lerp, smoothstep } from '../shared/math';
import { valueNoise } from '../shared/random';
import type { CoastGround } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { roadCut } from './coastRoads';
import { bedLift, type ShoreShares, sharesOf } from './seaFloors';
import { worldConfig } from './worldConfig';

/**
 * How the land goes down into the sea. A place on it is known by how far `offshore` it lies, in metres out from
 * the band's edge: the band's own ground is never touched, and past `bends` the land comes down to a beach, runs
 * under at the waterline, and falls away to the lip of the abyss.
 */
export const coastConfig = {
    /** Offshore, where the land may first bend: past any corner of a room of the band. */
    bends: 16,
    /** The back of the beach over the sea, where nothing wild holds the land higher. */
    backshore: 2.4,
    /** The crest of the beach over the sea, and how wide the beach is from there to the water. */
    crest: 1.4,
    beach: 10,
    /** Over how many metres the land comes down to the beach, by how high it stands, and never more than `most`. */
    descent: { least: 8, perMeter: 1.3, most: 34 },
    /** Banks and troughs on the sea bed, as deep as they may be at most. */
    ripple: { amplitude: 0.5, wavelength: 13 },
    /** Metres between the points the coast is worked out at; between them it is even. */
    lattice: 4,
} as const;

/** The bed under the shallows of every sea: metres out from the waterline, and how deep it lies there. */
const shallows = [
    [0, 0],
    [6, 0.55],
    [14, 1.45],
    [30, 3.4],
    [50, 6.4],
    [74, 11],
] as const;

/**
 * The seas there are, by how their bed goes down: metres out from the waterline, and how deep it lies there. The abyss
 * begins `lip` metres out.
 *
 * - `shelf`, in walks laid before there was a deep, ends in the abyss 17 m down.
 * - `deep` goes on past the end of the daylight, down two long slopes with a terrace between them, to a floor 80 m down.
 */
export const seaProfiles = {
    shelf: {
        bed: [...shallows, [90, 14.6], [98, 17], [108, 30], [126, 68], [160, 80]],
        lip: 95,
    },
    deep: {
        bed: [
            ...shallows,
            [94, 17.5],
            [118, 29],
            [150, 45],
            [186, 50],
            [226, 71],
            [262, 78],
            [274, 80.5],
            [284, 112],
            [306, 210],
            [350, 400],
        ],
        lip: 271,
    },
} as const satisfies Record<string, { bed: readonly (readonly [number, number])[]; lip: number }>;

export type SeaProfile = keyof typeof seaProfiles;

/** How deep the bed of a sea lies `out` metres from the waterline, before its shapes. */
export const bedDepth = (out: number, profile: SeaProfile): number => {
    const { bed } = seaProfiles[profile];
    for (let index = 1; index < bed.length; index++) {
        const [to, deep] = bed[index];
        if (out > to) continue;

        const [from, shallow] = bed[index - 1];
        return lerp(shallow, deep, (out - from) / (to - from));
    }
    return bed[bed.length - 1][1];
};

/** The coast at a point of the world: how far offshore it lies, how wild its land is, the sea, its level, and its shores. */
export type CoastPoint = { offshore: number; wild: number; level: number; shores: ShoreShares; profile: SeaProfile };

/** Where the water begins, in metres offshore, below land standing at `land` over a sea at `level`. */
export const waterlineOf = (land: number, level: number): number => {
    const { bends, crest, beach, descent } = coastConfig;
    const over = Math.max(0, land - level - crest);
    return bends + clamp(descent.least + over * descent.perMeter, descent.least, descent.most) + beach;
};

/**
 * The world height of the ground on the coast at a world point: `natural` land where it is `wild`, from 0 to 1, or
 * the back of a beach where buildings stand by it, coming down into the sea at `level` the further `offshore` it lies,
 * over a bed shaped as the shores that have a share in it are (`seaFloors.ts`).
 */
export const coastLand = (
    natural: number,
    { offshore, wild, level, shores, profile }: CoastPoint,
    [x, z]: Vec2,
): number => {
    const { bends, backshore, crest, beach, ripple } = coastConfig;
    const land = lerp(level + backshore, natural, wild);
    if (offshore <= bends) return land;

    const waterline = waterlineOf(land, level);
    const out = offshore - waterline;
    const deep = bedDepth(out, profile);
    const rolling =
        valueNoise(x / ripple.wavelength, z / ripple.wavelength, 7) * Math.min(ripple.amplitude, deep * 0.12);
    const shore =
        out < 0
            ? level + crest * smoothstep(0, beach, -out)
            : level - deep + rolling + bedLift(shores, { x, z, out, deep }, seaProfiles[profile].lip);
    const ground = lerp(land, shore, smoothstep(bends, waterline - beach, offshore));
    return out < 0 ? roadCut(ground, level, shores, { x, z, out }) : ground;
};

/** Points of the lattice along each side of a chunk's {@link CoastGround}, which reaches a chunk past it all round. */
export const coastSpan = (worldConfig.chunkSize * 3) / coastConfig.lattice + 1;

const bilinear = (values: readonly number[], width: number, u: number, v: number): number => {
    const [i, j] = [clamp(Math.floor(u), 0, width - 2), clamp(Math.floor(v), 0, width - 2)];
    const [s, t] = [clamp(u - i, 0, 1), clamp(v - j, 0, 1)];
    const at = j * width + i;
    return lerp(lerp(values[at], values[at + 1], s), lerp(values[at + width], values[at + width + 1], s), t);
};

/** The coast at a world point, as the chunk whose corner is `origin` carries it. */
export const readCoast = (coast: CoastGround, origin: Vec2, [x, z]: Vec2): CoastPoint => {
    const size = worldConfig.chunkSize;
    const [u, v] = [x - origin[0] + size, z - origin[1] + size];
    const [column, row] = [clamp(Math.floor(u / size), 0, 2), clamp(Math.floor(v / size), 0, 2)];
    const corner = row * 4 + column;
    const corners = [corner, corner + 1, corner + 4, corner + 5].map((at) => coast.shores[at]);
    return {
        offshore: bilinear(coast.offshore, coastSpan, u / coastConfig.lattice, v / coastConfig.lattice),
        wild: bilinear(coast.wild, 4, u / size, v / size),
        level: coast.level,
        shores: sharesOf(corners, u / size - column, v / size - row),
        profile: coast.profile,
    };
};

/** How far out from the waterline a world point lies, and how deep the even bed is there, over `natural` land. */
export const outAt = (
    natural: number,
    { offshore, wild, level, profile }: CoastPoint,
): { out: number; deep: number } => {
    const out = offshore - waterlineOf(lerp(level + coastConfig.backshore, natural, wild), level);
    return { out, deep: bedDepth(out, profile) };
};
