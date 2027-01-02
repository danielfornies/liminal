import type { MaterialKey } from '../materials/materialCatalog';
import { clamp, lerp, smoothstep } from '../shared/math';
import { hashUnit, valueNoise } from '../shared/random';
import type { CoastGround } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import { type Clifftop, clifftops, gardenWall, isBanked, spurRock } from './clifftops';
import { roadCut } from './coastRoads';
import { bedLift, type ShoreShares, sharesOf } from './seaFloors';
import type { ShoreStyle } from './shores';
import {
    type CliffWay,
    cliffWays,
    faceOf,
    gardensAcross,
    isMasonry,
    isOnWay,
    swayAt,
    type WoundEnd,
    windingDown,
} from './windingWay';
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
    /**
     * Where a cliff stands over the beach instead: how high its top lies over the sea beside buildings, and at the `least`
     * wherever the land is lower; how far past `bends` its brink is, how much further in or out that wanders and over what
     * length, and how far the face runs from there to its foot.
     */
    cliff: { top: 17, least: 12, brink: 2.4, wanders: 1.1, wavelength: 9, face: 4.2 },

    /**
     * Where the sea is only glimpsed: a bank between the land and its cliff, how `high` it stands over the land and how
     * `wide` it is at its foot, and how far that sets the brink back. The `gaps` in it come this far `apart` along the
     * shore, each up to `strays` of that out of its place; one is open for `open` metres, and `whole` again so far past.
     */
    bank: { high: 2.9, wide: 7.5, back: 11, gaps: { apart: 21, strays: 0.5, open: [0.6, 1.6], whole: 2.8 } },
    /**
     * A spur of rock across a beach that is cut off: how `high` over the sea it stands, and at the least over the land it
     * comes out of; how far out from the waterline its tip lies, in metres, in walks where the tide has no say in it
     * (`until`), and how deep `under` the sea its tip stands in the others, however far the tide draws out; half its
     * width along the top, how far its sides run out from there, and how far it `wanders` over what length. A walk through every
     * place there is has more bays, and its wave comes nearer by smaller steps: there a tip lies so much `further` out, past where the
     * bed may be shallower than most.
     */
    spur: {
        high: 5.6,
        overLand: 3.2,
        until: 30,
        under: 3.2,
        further: 6,
        half: 1.5,
        side: 1.7,
        wanders: 3,
        wavelength: 13,
    },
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

/** Metres out from the waterline where the bed of the shallows lies `deep` under the sea at rest, alike in every sea. */
export const outWhereDeep = (deep: number): number => {
    const step = 0.25;
    let out = 0;
    while (bedDepth(out + step, 'deep') < deep) out += step;
    const [from, to] = [bedDepth(out, 'deep'), bedDepth(out + step, 'deep')];
    return out + step * clamp((deep - from) / (to - from), 0, 1);
};

/** A spur of rock across a shore: where along it, as `alongShore` has it, and how many metres out from the waterline its tip lies. */
export type Spur = { along: number; until: number };

/**
 * How the land meets the sea: it runs down to the `beach`, or breaks off in a `cliff` that nobody gets down, or does so
 * behind a `bank` that hides all but a strip of the water, or in a cliff with a way down it (`windingWay.ts`): a path
 * that is `winding` down, stairs `carved` in it, or the gardens of a great house `hanging` over them.
 */
export type LandsEnd = 'beach' | 'cliff' | 'bank' | WoundEnd;

/** Whether the land ends in a cliff with a way down it. */
export const isWound = (end: LandsEnd): end is WoundEnd => Object.hasOwn(cliffWays, end);

/** The coast at a point of the world: how far offshore it lies, how wild its land is, the sea, its level, and its shores. */
export type CoastPoint = {
    offshore: number;
    wild: number;
    level: number;
    shores: ShoreShares;
    profile: SeaProfile;
    end: LandsEnd;
    /** The way out to the open sea, a unit vector. */
    outward: Vec2;
    /** Whether the great shapes of the bed are laid on it (`seaForms.ts`). */
    formed?: true;
    /** The spur of rock that cuts the shore off; none on most. */
    spur?: Spur;
};

/** How far a bank sets a cliff's brink back from where it stands without one. */
const setBack = (end: LandsEnd): number => (end === 'bank' ? coastConfig.bank.back : 0);

/** How high the coast's own ground lies over the sea beside buildings, where nothing wild holds the land higher. */
export const backshoreOf = (end: LandsEnd): number => {
    if (isWound(end)) return cliffWays[end].top;

    return end === 'beach' ? coastConfig.backshore : coastConfig.cliff.top;
};

/** Where the water begins, in metres offshore, below land standing at `land` over a sea at `level`. */
export const waterlineOf = (land: number, level: number, end: LandsEnd = 'beach'): number => {
    const { bends, crest, beach, descent, cliff } = coastConfig;
    if (isWound(end)) return bends + cliff.brink + faceOf(cliffWays[end]) + cliffWays[end].beach;
    if (end !== 'beach') return bends + setBack(end) + cliff.brink + cliff.face + beach;

    const over = Math.max(0, land - level - crest);
    return bends + clamp(descent.least + over * descent.perMeter, descent.least, descent.most) + beach;
};

/** How far `out` from the waterline nobody gets past: a stride back from the furthest in a brink wanders, or the foot of a bank. */
export const guardOut = (end: Exclude<LandsEnd, 'beach' | WoundEnd>): number =>
    -coastConfig.beach - coastConfig.cliff.face - coastConfig.cliff.wanders - 0.9 - setBack(end);

/** How far along a shore whose sea lies `outward` a world point is, in metres. */
export const alongShore = ([x, z]: Vec2, [outX, outZ]: Vec2): number => z * outX - x * outZ;

/** The world point on the line of a spur that lies `toSea` metres out along the way to the open sea. */
export const onSpur = ({ along: middle }: Spur, [outX, outZ]: Vec2, toSea: number): Vec2 => {
    const { wanders, wavelength } = coastConfig.spur;
    const along = middle + valueNoise(toSea / wavelength, middle / wavelength, 4181) * wanders;
    return [outX * toSea - outZ * along, outZ * toSea + outX * along];
};

/** How far a world point lies from the middle line of a spur, in metres. */
const offSpur = (spur: Spur, outward: Vec2, [x, z]: Vec2): number =>
    Math.abs(alongShore([x, z], outward) - alongShore(onSpur(spur, outward, x * outward[0] + z * outward[1]), outward));

/** What the ground is of under a spur of rock and at its foot, at a world point `out` from the waterline; undefined off it. */
export const spurSoil = (
    style: ShoreStyle,
    { spur, outward }: Pick<CoastGround, 'spur' | 'outward'>,
    [x, z]: Vec2,
    out: number,
): MaterialKey | undefined => {
    const { half, side } = coastConfig.spur;
    if (!spur || out >= spur.until) return undefined;

    const foot = half + side + 0.5 + 0.5 * valueNoise(x / 1.7, z / 1.7, 4183);
    return offSpur(spur, outward, [x, z]) < foot ? spurRock(style) : undefined;
};

/** The ground at a world point `out` from the waterline with a spur of rock over it, where one crosses the shore there. */
const underSpur = (
    ground: number,
    { offshore, level, outward, spur }: CoastPoint,
    [x, z]: Vec2,
    out: number,
): number => {
    const { high, overLand, half, side } = coastConfig.spur;
    if (!spur || offshore <= 0 || out >= spur.until) return ground;

    const { until } = spur;
    const off = offSpur(spur, outward, [x, z]);
    if (off >= half + side) return ground;

    const rough = valueNoise(x / 3.3, z / 3.3, 4182) * 0.9;
    const top = Math.max(level + high * (1 - 0.75 * smoothstep(-4, until, out)), out < 0 ? ground + overLand : ground);
    const share = smoothstep(half + side, half, off) * smoothstep(0, 3, offshore) * smoothstep(until, until - 4, out);
    return lerp(ground, top + rough, share);
};

/** How whole the bank is at a world point along it, from 0 in a gap to 1, on a shore whose sea lies `outward`. */
export const bankWhole = (point: Vec2, outward: Vec2): number => {
    const { apart, strays, open, whole } = coastConfig.bank.gaps;
    const along = alongShore(point, outward);
    const nearest = Math.round(along / apart);
    const past = [nearest - 1, nearest, nearest + 1].map((gap) => {
        const middle = (gap + (hashUnit(gap, 'gap') - 0.5) * strays) * apart;
        return Math.abs(along - middle) - lerp(...open, hashUnit(gap, 'open')) / 2;
    });
    return smoothstep(0, whole, Math.min(...past));
};

/** How high a bank stands over the land at a world point `out` from the waterline. */
const bankOver = (point: Vec2, out: number, { shores, outward }: Pick<CoastPoint, 'shores' | 'outward'>): number => {
    const { high, wide } = coastConfig.bank;
    const across = (out - guardOut('bank')) / wide;
    if (across <= 0 || across >= 1) return 0;

    const banked = shores.reduce((sum, [style, share]) => sum + (isBanked(style) ? share : 0), 0);

    const rough = 1 + 0.18 * valueNoise(point[0] / 3.1, point[1] / 3.1, 4179);
    return (
        high *
        rough *
        smoothstep(0.3, 0.7, banked) *
        bankWhole(point, outward) *
        smoothstep(0, 0.52, across) *
        smoothstep(1, 0.48, across)
    );
};

/** How far a point `along` the shore and `out` from the waterline lies past the brink of a cliff with a way down it. */
export const pastBrink = (end: WoundEnd, along: number, out: number): number =>
    out + cliffWays[end].beach + faceOf(cliffWays[end]) - swayAt(cliffWays[end], along);

/** The world height of a cliff with a way down it, at a point `along` the shore and so far `out`, under land at `land`. */
const windingLand = (
    end: WoundEnd,
    { land, level, along, out }: { land: number; level: number; along: number; out: number },
): number => {
    const way = cliffWays[end];
    const { down, toFoot } = windingDown(way, along, pastBrink(end, along, out));
    const ground = lerp(land, level + way.lowest, down);
    return lerp(ground, level + coastConfig.crest * smoothstep(0, way.beach, -out), toFoot);
};

/** How far out from the waterline a cliff's foot is at a world point. */
export const cliffFoot = ([x, z]: Vec2): number => {
    const { beach, cliff } = coastConfig;
    return valueNoise(x / cliff.wavelength, z / cliff.wavelength, 4177) * cliff.wanders - beach;
};

/**
 * The world height of the land behind the shore at a point of the coast, before it comes down to the water: `natural` land
 * where it is wild, or as high as its end stands where buildings are beside it.
 */
export const landBehind = (natural: number, { offshore, wild, level, end }: CoastPoint): number => {
    const { bends, cliff } = coastConfig;
    const lies = lerp(level + backshoreOf(end), natural, wild);
    if (end === 'beach') return lies;
    // Ledges of garden are level whatever the hill behind them does.
    if (end === 'hanging') return lerp(lies, level + backshoreOf(end), smoothstep(0, bends / 2, offshore));

    const { least } = isWound(end) ? cliffWays[end] : cliff;
    // Low land comes up to a cliff's brink before the band's edge is far behind, or it would be no cliff.
    return Math.max(lies, lerp(lies, level + least, smoothstep(0, bends, offshore)));
};

/**
 * The world height of the ground on the coast at a world point: `natural` land where it is `wild`, from 0 to 1, or
 * the back of a beach where buildings stand by it, coming down into the sea at `level` the further `offshore` it lies,
 * over a bed shaped as the shores that have a share in it are (`seaFloors.ts`).
 */
export const coastLand = (natural: number, coast: CoastPoint, [x, z]: Vec2): number => {
    const { offshore, level, shores, profile, end, outward } = coast;
    const { bends, crest, beach, ripple, cliff } = coastConfig;
    const land = landBehind(natural, coast);
    const waterline = waterlineOf(land, level, end);
    const out = offshore - waterline;
    if (offshore <= bends) return underSpur(land, coast, [x, z], out);

    if (isWound(end) && out < 0) return windingLand(end, { land, level, along: alongShore([x, z], outward), out });

    const deep = bedDepth(out, profile);
    const rolling =
        valueNoise(x / ripple.wavelength, z / ripple.wavelength, 7) * Math.min(ripple.amplitude, deep * 0.12);
    const shore =
        out < 0
            ? level + crest * smoothstep(0, beach, -out)
            : level -
              deep +
              rolling +
              bedLift(
                  shores,
                  { x, z, out, deep, along: alongShore([x, z], outward) },
                  seaProfiles[profile].lip,
                  coast.formed === true,
              );
    const foot = cliffFoot([x, z]);
    const down =
        end !== 'beach' ? smoothstep(foot - cliff.face, foot, out) : smoothstep(bends, waterline - beach, offshore);
    const ground = lerp(land, shore, down);
    if (end === 'bank') return ground + bankOver([x, z], out, { shores, outward });
    if (end === 'cliff') return ground;

    return underSpur(out < 0 ? roadCut(ground, level, shores, { x, z, out }) : ground, coast, [x, z], out);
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
        end: coast.end,
        outward: coast.outward,
        ...(coast.formed ? { formed: true } : {}),
        ...(coast.spur === undefined ? {} : { spur: coast.spur }),
    };
};

/** How far out from the waterline a world point lies, and how deep the even bed is there, over `natural` land. */
export const outAt = (
    natural: number,
    { offshore, wild, level, profile, end }: CoastPoint,
): { out: number; deep: number } => {
    const out = offshore - waterlineOf(lerp(level + backshoreOf(end), natural, wild), level, end);
    return { out, deep: bedDepth(out, profile) };
};

/**
 * What a cliff is of at a point `out` from the waterline and `along` the shore; undefined at its foot, where the beach begins.
 */
export const cliffSoil = (
    style: ShoreStyle,
    { out, along, end }: { out: number; along: number; end: Exclude<LandsEnd, 'beach'> },
): MaterialKey | undefined => {
    const { top, rock, way = 'conventPaving' }: Clifftop = clifftops[style];
    if (isWound(end)) {
        const across = pastBrink(end, along, out);
        if (across > faceOf(cliffWays[end])) return undefined;
        const { gardens }: CliffWay = cliffWays[end];
        if (across <= gardensAcross(cliffWays[end]))
            return gardens && across > 0 && isMasonry(gardens, along, across) ? gardenWall : top;
        return isOnWay(cliffWays[end], along, across) ? way : rock;
    }
    if (out > -coastConfig.beach - 0.4) return undefined;
    // The turf runs out just past a railing, and over the whole of a bank.
    return out > guardOut('cliff') + (end === 'bank' ? 0.9 : 0.7) ? rock : top;
};
