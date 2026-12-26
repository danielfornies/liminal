import { openSpanOf } from '../construction/edgeFrame';
import { closestOnSegment, distanceBetween } from '../shared/geometry';
import { clamp, smoothstep } from '../shared/math';
import { hash, hashUnit, valueNoise } from '../shared/random';
import type { CornerEdge, SlagCrest } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { ChunkRecord } from '../types/world';
import { isOpenYard } from './openYards';
import { worldConfig } from './worldConfig';

/**
 * The banks of slag round the open yards of the works, and the clinker that shows through the ash. A bank is no thing set
 * down on the ground but the ground itself, heaped along the closed edges between two yards, so both chunks beside one,
 * their stand-ins and the feet on it all find the same slope.
 */

/** How a bank is heaped, in metres. */
const bank = {
    /** How high its crest stands, how far that rises and sinks along it, and over how many metres. */
    height: 1.5,
    uneven: { broad: 0.45, broadWavelength: 6.5, fine: 0.16, fineWavelength: 1.9 },
    /** How far it runs out to its foot, and how far that wanders. */
    run: { from: 2.2, wander: 0.45, wavelength: 3.1 },
    /** How far its crest strays from the straight line of the edge. */
    stray: { reach: 0.4, wavelength: 4.3 },
    /** How much of the way out the crest is rounded, and how the slope eases out at its foot. */
    crown: 0.2,
    toe: 1.25,
    /** How far short of a way through it the crest ends, for the end to slump into it. */
    short: 0.9,
} as const;

/**
 * Where the wind has left the clinker bare: how much of a bank's height it shows from on the side the wind comes from, where
 * ash has drifted up, and on the other; and in how much of the ash by a bank, up to `spill` metres from its crest.
 */
const bared = { windward: 0.72, lee: 0.2, open: 0.42, spill: [2, 7], wavelength: 11, raggedWavelength: 3.4 } as const;

/** Whether the closed edge between two chunks is a bank of slag: both are yards of the works and one lies open, so that it is seen into and out of. */
export const isSlagEdge = (a: Pick<ChunkRecord, 'zone' | 'archetype'>, b: Pick<ChunkRecord, 'zone' | 'archetype'>) =>
    a.zone === b.zone && [a.archetype, b.archetype].some(isOpenYard);

/** The stretches of an edge that stand closed, in metres along it. */
const closedAlong = ({ shape }: CornerEdge): Vec2[] => {
    const size = worldConfig.chunkSize;
    const span = openSpanOf(shape);
    if (!span) return [[0, size]];

    return [[0, span[0]] as Vec2, [span[1], size] as Vec2].filter(([from, to]) => to - from > 0.05);
};

/** The crests of the banks along `edges`: a chunk's own and those that end at its corners. */
export const slagCrests = (edges: readonly CornerEdge[]): SlagCrest[] => {
    if (!edges.some(({ between }) => isSlagEdge(...between))) return [];

    const size = worldConfig.chunkSize;
    const stretches = edges.flatMap((edge) =>
        closedAlong(edge).map(([start, end]) => {
            const at = (along: number): Vec2 => [
                edge.from[0] + ((edge.to[0] - edge.from[0]) * along) / size,
                edge.from[1] + ((edge.to[1] - edge.from[1]) * along) / size,
            ];
            return { edge, start, end, at, ends: [at(start), at(end)] };
        }),
    );
    return stretches.flatMap(({ edge, start, end, at }) => {
        if (!isSlagEdge(...edge.between)) return [];

        // An end that meets another bank or a wall runs on into it.
        const isMet = (point: Vec2) =>
            stretches.some(
                (other) => other.edge !== edge && other.ends.some((met) => distanceBetween(met, point) < 0.05),
            );
        const short = Math.min(bank.short, (end - start) / 2);
        return [
            {
                from: isMet(at(start)) ? at(start) : at(start + short),
                to: isMet(at(end)) ? at(end) : at(end - short),
            },
        ];
    });
};

/** How far up a bank a world point lies, from 0 at its foot to 1 at its crest, and which way and how far `off` the crest is. */
const upBank = (
    seed: number,
    crests: readonly SlagCrest[],
    [x, z]: Vec2,
): { share: number; toCrest: Vec2; off: number } => {
    const { run, stray, crown, toe } = bank;
    const strayed: Vec2 = [
        x + stray.reach * valueNoise(x / stray.wavelength, z / stray.wavelength, seed + 1),
        z + stray.reach * valueNoise(x / stray.wavelength, z / stray.wavelength, seed + 2),
    ];
    let off = Number.POSITIVE_INFINITY;
    let toCrest: Vec2 = [0, 0];
    for (const { from, to } of crests) {
        const nearest = closestOnSegment(strayed, from, to);
        const distance = distanceBetween(nearest, strayed);
        if (distance >= off) continue;

        off = distance;
        toCrest = [nearest[0] - strayed[0], nearest[1] - strayed[1]];
    }
    const reach = run.from + run.wander * valueNoise(x / run.wavelength, z / run.wavelength, seed + 3);
    if (off >= reach) return { share: 0, toCrest, off };

    const slope = 1 - (Math.hypot(off / reach, crown) - crown) / (Math.hypot(1, crown) - crown);
    return { share: clamp(slope, 0, 1) ** toe, toCrest, off };
};

/** How far the banks of slag lift the ground at a world point, in metres. */
export const slagLift = (worldSeed: number, crests: readonly SlagCrest[], point: Vec2): number => {
    if (!crests.length) return 0;

    const seed = hash(worldSeed, 'slag bank');
    const { share } = upBank(seed, crests, point);
    if (share <= 0) return 0;

    const { broad, broadWavelength, fine, fineWavelength } = bank.uneven;
    const [x, z] = point;
    const uneven =
        broad * valueNoise(x / broadWavelength, z / broadWavelength, seed + 4) +
        fine * valueNoise(x / fineWavelength, z / fineWavelength, seed + 5);
    return share * (bank.height + uneven);
};

/** Whether the ash at a world point has been blown off the clinker under it: up the banks, most on their lee, and in patches at their feet. */
export const isBlownBare = (worldSeed: number, crests: readonly SlagCrest[], point: Vec2): boolean => {
    if (!crests.length) return false;

    const seed = hash(worldSeed, 'slag bank');
    const { share, toCrest, off } = upBank(seed, crests, point);
    if (off > bared.spill[1]) return false;

    const [x, z] = point;
    const patchy =
        valueNoise(x / bared.wavelength, z / bared.wavelength, seed + 6) +
        0.25 * valueNoise(x / bared.raggedWavelength, z / bared.raggedWavelength, seed + 7);
    if (patchy > bared.open + smoothstep(...bared.spill, off)) return true;
    if (share <= 0) return false;

    const wind = hashUnit(worldSeed, 'ash wind') * Math.PI * 2;
    const intoWind = toCrest[0] * Math.cos(wind) + toCrest[1] * Math.sin(wind);
    const from = bared.lee + (bared.windward - bared.lee) * smoothstep(-0.6, 0.6, intoWind);
    return share > from + patchy * 0.16;
};
