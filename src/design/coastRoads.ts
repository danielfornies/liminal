import type { MaterialKey } from '../materials/materialCatalog';
import { smoothstep } from '../shared/math';
import { valueNoise } from '../shared/random';
import type { ShoreShares } from './seaFloors';
import type { ShoreStyle } from './shores';

/**
 * The coast road: a ledge of asphalt along the top of the beach, all the way round the bay, that ends where the sea has
 * had it. Its middle keeps `out` metres back from the waterline, so it bends with the shore, and every chunk lays the
 * same road. Lengths are in metres.
 */
export const coastRoadConfig = {
    out: -15.2,
    /** Half its width, and how far its banks run down to the beach and up to the land. */
    half: 3.1,
    banks: { sea: 2.6, land: 4.6 },
    /** How high it stands over the sea, and how much that rises and dips along it. */
    over: 1.95,
    dips: 0.35,
    /** What it is of, by the shores that have one. */
    surfaces: { city: 'coastAsphalt', ice: 'coastAsphalt' },
} as const satisfies { surfaces: Partial<Record<ShoreStyle, MaterialKey>>; [key: string]: unknown };

const hasRoad = (style: ShoreStyle): style is keyof typeof coastRoadConfig.surfaces =>
    style in coastRoadConfig.surfaces;

/** A place ashore: its world point, and how far `out` from the waterline it lies, below 0 on the land. */
type Ashore = { x: number; z: number; out: number };

/** How whole the road is at a point, from 0 where it was never laid or the sea has taken it to 1. */
export const roadLeft = (shares: ShoreShares, { x, z }: Ashore): number => {
    const share = shares.reduce((sum, [style, own]) => sum + (hasRoad(style) ? own : 0), 0);
    if (share <= 0) return 0;

    const washed = smoothstep(0.74, 0.62, valueNoise(x / 37, z / 37, 5211));
    return smoothstep(0.35, 0.6, share) * washed;
};

/** How much of a point's height is the road's, from 0 clear of its banks to 1 on it. */
const onRoad = (out: number): number => {
    const { out: middle, half, banks } = coastRoadConfig;
    const seaward = out - middle;
    return seaward > 0
        ? smoothstep(half + banks.sea, half + 0.2, seaward)
        : smoothstep(half + banks.land, half + 0.2, -seaward);
};

/** The height of the ground ashore over a sea at `level`, cut and banked for the road where one runs. */
export const roadCut = (ground: number, level: number, shares: ShoreShares, at: Ashore): number => {
    const { over, dips } = coastRoadConfig;
    const on = onRoad(at.out);
    if (on <= 0) return ground;

    const height = level + over + valueNoise(at.x / 29, at.z / 29, 5212) * dips;
    return ground + (height - ground) * on * roadLeft(shares, at);
};

/** What the road is of at a point off a shore of `style`; undefined beside it, and where it has gone. */
export const roadSoil = (style: ShoreStyle, at: Ashore): MaterialKey | undefined => {
    const { out, half, surfaces } = coastRoadConfig;
    if (!hasRoad(style) || Math.abs(at.out - out) > half) return undefined;
    return roadLeft([[style, 1]], at) > 0.5 ? surfaces[style] : undefined;
};
