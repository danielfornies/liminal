import { lerp, smoothstep } from '../shared/math';
import { hash, hashUnit, SeededRandom, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';
import type { LandsEnd } from './coastLand';
import type { WoundEnd } from './windingWay';

/**
 * How the bays of a walk lie: where the first may begin, past the bedroom, how long they are and how far apart, how
 * close to the far end none reaches, and `over` what length at a bay's ends the shore runs out to its headlands. Where
 * a bay has a `shoulder`, it cuts into the band until no more than that lies between the band's middle and the shore.
 * The headlands hold the sea `bayConfig.reach` off the band, or `reach` where a lie has one of its own.
 * One that `unveils` the sea comes to it little by little (`BayKind`), and its first bays may have lengths and gaps of
 * their own (`firsts`). One that also `encloses` it shuts some of the shores that can be walked, by headlands and rock,
 * and one that `winds` has a path down some of its cliffs in place of a drop, or of an open beach.
 */
type BayLie = {
    from: Vec2;
    length: Vec2;
    gap: Vec2;
    before: number;
    over: number;
    shoulder?: number;
    reach?: number;
    unveils?: { firsts: readonly { length: Vec2; gap: Vec2 }[]; encloses?: true; winds?: WoundEnd };
};

/**
 * Where the sea runs along the walk. One side of the band, the same all its length, is the coast: in bays the
 * sea comes right up to the band's own rooms, and between them headlands hold it off. Lengths are in chunks.
 */
export const bayConfig = {
    lies: {
        /** Before edition 14, the sea lay past the whole width of the band, a long way out from the bedroom. */
        drift: { from: [12, 20], length: [15, 22], gap: [16, 28], before: 8, over: 3.2 },
        /** The same in a custom dream, where one of a single step was too short to hold a bay. */
        custom: { from: [5, 9], length: [15, 22], gap: [16, 28], before: 8, over: 3.2 },
        /** As the drift's, but the shore comes in to meet the walk. */
        driftInlets: { from: [12, 20], length: [15, 22], gap: [16, 28], before: 8, over: 3.2, shoulder: 2.6 },
        /** Such inlets in a custom dream, fit for even the shortest: a few rooms from the bedroom, and again soon after. */
        customInlets: { from: [2, 3.5], length: [9, 14], gap: [6, 10], before: 2, over: 1.8, shoulder: 2.6 },
        /**
         * As the drift's inlets, but the sea out of reach at the first two bays: they come sooner, and are shorter, so
         * that the first beach to be walked on lies no further into the dream. Seen from a clifftop its headlands have
         * tips, with open sea past them: any longer and they would end beyond the chart (`rendering/sea/SeaChart.ts`).
         */
        driftUnveiled: {
            from: [7, 11],
            length: [15, 22],
            gap: [16, 28],
            before: 8,
            over: 3.2,
            shoulder: 2.6,
            reach: 2.5,
            unveils: {
                firsts: [
                    { length: [10, 12], gap: [8, 11] },
                    { length: [13, 17], gap: [12, 17] },
                ],
            },
        },
        customUnveiled: {
            from: [2, 3.5],
            length: [9, 14],
            gap: [6, 10],
            before: 2,
            over: 1.8,
            shoulder: 2.6,
            reach: 2.5,
            unveils: { firsts: [] },
        },
        /** As the unveiled ones, and the first shore to be walked on a cove, before longer ones than there were. */
        driftEnclosed: {
            from: [7, 11],
            length: [17, 25],
            gap: [15, 25],
            before: 8,
            over: 3.2,
            shoulder: 2.6,
            reach: 2.5,
            unveils: {
                firsts: [
                    { length: [10, 12], gap: [8, 11] },
                    { length: [13, 17], gap: [10, 14] },
                    { length: [9, 11], gap: [13, 20] },
                ],
                encloses: true,
            },
        },
        customEnclosed: {
            from: [2, 3.5],
            length: [9, 14],
            gap: [6, 10],
            before: 2,
            over: 1.8,
            shoulder: 2.6,
            reach: 2.5,
            unveils: { firsts: [], encloses: true },
        },
        /** As the enclosed ones, with paths that wind down some of the cliffs. */
        driftWinding: {
            from: [7, 11],
            length: [17, 25],
            gap: [15, 25],
            before: 8,
            over: 3.2,
            shoulder: 2.6,
            reach: 2.5,
            unveils: {
                firsts: [
                    { length: [10, 12], gap: [8, 11] },
                    { length: [13, 17], gap: [10, 14] },
                    { length: [9, 11], gap: [13, 20] },
                ],
                encloses: true,
                winds: 'winding',
            },
        },
        customWinding: {
            from: [2, 3.5],
            length: [9, 14],
            gap: [6, 10],
            before: 2,
            over: 1.8,
            shoulder: 2.6,
            reach: 2.5,
            unveils: { firsts: [], encloses: true, winds: 'winding' },
        },
        /** The same, but higher, and with stairs carved in them. */
        driftCarved: {
            from: [7, 11],
            length: [17, 25],
            gap: [15, 25],
            before: 8,
            over: 3.2,
            shoulder: 2.6,
            reach: 2.5,
            unveils: {
                firsts: [
                    { length: [10, 12], gap: [8, 11] },
                    { length: [13, 17], gap: [10, 14] },
                    { length: [9, 11], gap: [13, 20] },
                ],
                encloses: true,
                winds: 'carved',
            },
        },
        customCarved: {
            from: [2, 3.5],
            length: [9, 14],
            gap: [6, 10],
            before: 2,
            over: 1.8,
            shoulder: 2.6,
            reach: 2.5,
            unveils: { firsts: [], encloses: true, winds: 'carved' },
        },
        /** The same, with the gardens of a great house over the stairs. */
        driftHanging: {
            from: [7, 11],
            length: [17, 25],
            gap: [15, 25],
            before: 8,
            over: 3.2,
            shoulder: 2.6,
            reach: 2.5,
            unveils: {
                firsts: [
                    { length: [10, 12], gap: [8, 11] },
                    { length: [13, 17], gap: [10, 14] },
                    { length: [9, 11], gap: [13, 20] },
                ],
                encloses: true,
                winds: 'hanging',
            },
        },
        customHanging: {
            from: [2, 3.5],
            length: [9, 14],
            gap: [6, 10],
            before: 2,
            over: 1.8,
            shoulder: 2.6,
            reach: 2.5,
            unveils: { firsts: [], encloses: true, winds: 'hanging' },
        },
    } satisfies Record<string, BayLie>,
    /** How many bays a walk that unveils the sea has at the least for the first, then the first two, to be out of reach. */
    withheld: [3, 4],
    /** Where along a cove the one way down to it would best be, as a share of its length, and how far either side it opens. */
    cove: { way: [0.4, 0.6], either: 1.6 },
    /** Where along a bay that is cut off the spur of rock lies across it, as a share of its length. */
    spur: [0.46, 0.64],
    /** How far a headland holds the sea off the band. */
    reach: 8,
    /** Within a bay the beach deepens here and there by up to this, in coves this long. */
    coves: { depth: 0.9, wavelength: 5.5 },
} as const;

/** A stretch of the band, in chunks along it, that the sea lies beside. */
export type Bay = { from: number; to: number };

/**
 * What a bay is to the walk beside it:
 *
 * - `glimpsed`, a strip of far water through the gaps in a bank or a wall, and the sound of it;
 * - a `clifftop`, the whole of it seen from above, the beach at its foot out of reach;
 * - a `cove`, a short beach shut in between headlands, with one way down to it, which is the way back up;
 * - `cutOff`, a beach with ways down to it all along, and a spur of rock across it, to be passed inland or along the bed;
 * - `open`, the same with nothing across it;
 * - `winding`, a high cliff right over the water, with a path that winds down its face and ends before it is down;
 * - `carved`, a higher one, nearly sheer, and the way down it a stair cut in the rock;
 * - `hanging`, the same with a great house built down it, its gardens on ledges one under another.
 */
export type BayKind = 'glimpsed' | 'clifftop' | 'winding' | 'carved' | 'hanging' | 'cove' | 'cutOff' | 'open';

/** How the land meets the sea in each kind of bay. */
export const landsEndOf = {
    glimpsed: 'bank',
    clifftop: 'cliff',
    winding: 'winding',
    carved: 'carved',
    hanging: 'hanging',
    cove: 'beach',
    cutOff: 'beach',
    open: 'beach',
} as const satisfies Record<BayKind, LandsEnd>;

/** Which of the ways bays can lie a walk has. */
export type BayLieId = keyof typeof bayConfig.lies;

/**
 * Which side of the band the sea lies on, as the sign of the way there across its line, and its bays in order. Beside
 * the stretches `aloft`, over the clouds, no way leads down to a beach, so there no bay cuts into the band. What each
 * bay is comes in the same order (`kinds`).
 */
export type Bays = {
    side: 1 | -1;
    bays: readonly Bay[];
    kinds: readonly BayKind[];
    lie: BayLieId;
    aloft: readonly Bay[];
};

/** What the first bays of a walk that unveils the sea are, as long as enough of them follow that can be come down to. */
const unveiled: readonly BayKind[] = ['glimpsed', 'clifftop'];

/** What the bays of a walk are, in order. The last can always be walked, for the great wave is there. */
const kindsOf = (seed: number, count: number, { unveils }: BayLie): BayKind[] => {
    const withheld = unveils
        ? unveiled.filter((_, bay) => count >= (bayConfig.withheld[bay] ?? Number.POSITIVE_INFINITY))
        : [];
    const walked = Array.from({ length: count - withheld.length }, (): BayKind => 'open');
    if (unveils?.encloses && walked.length > 1) {
        walked[0] = 'cove';
        const first = hashUnit(seed, 'coast', 'cut off') < 0.5 ? 1 : 2;
        for (let bay = first; bay < walked.length - 1; bay += 2) walked[bay] = 'cutOff';
    }
    const winds = unveils?.winds;
    if (!winds) return [...withheld, ...walked];

    // The second view of the sea is from the path, and there is one more such cliff among the open shores past the cove.
    const another = walked.findIndex((kind, bay) => kind === 'open' && bay > 1 && bay < walked.length - 1);
    return [
        ...withheld.map((kind) => (kind === 'clifftop' ? winds : kind)),
        ...walked.map((kind, bay) => (bay === another ? winds : kind)),
    ];
};

/** The bays of a walk `length` long, none within the chunks it is `inland` for as it sets off and as it comes home. */
export const layBays = (
    seed: number,
    length: number,
    lie: BayLieId,
    aloft: readonly Bay[] = [],
    inland: { leaving: number; returning: number } = { leaving: 0, returning: 0 },
): Bays => {
    const random = new SeededRandom(hash(seed, 'coast', 'bays'));
    const laid: BayLie = bayConfig.lies[lie];
    const { from: first, before } = laid;
    const bays: Bay[] = [];
    const end = length - Math.max(before, inland.returning);
    for (let from = Math.max(random.range(...first), inland.leaving); from < end - laid.length[0] / 2; ) {
        const { length: span, gap } = laid.unveils?.firsts[bays.length] ?? laid;
        const to = Math.min(end, from + random.range(...span));
        bays.push({ from, to });
        from = to + random.range(...gap);
    }
    return {
        side: hashUnit(seed, 'coast', 'side') < 0.5 ? 1 : -1,
        bays,
        kinds: kindsOf(seed, bays.length, laid),
        lie,
        aloft,
    };
};

/** How far a bay has opened at `along`, from 0 off any bay to 1 well within one. */
const opennessAt = ({ bays, lie }: Bays, along: number): number => {
    const { over } = bayConfig.lies[lie];
    return bays.reduce(
        (most, { from, to }) =>
            Math.max(most, Math.min(smoothstep(from, from + over, along), 1 - smoothstep(to - over, to, along))),
        0,
    );
};

/** How far the shore stands off the band at `along`, in chunks: none in a bay but for its coves, a headland's reach between. */
export const standoffAt = (seed: number, bays: Bays, along: number): number => {
    const open = opennessAt(bays, along);
    const { depth, wavelength } = bayConfig.coves;
    const { reach = bayConfig.reach }: BayLie = bayConfig.lies[bays.lie];
    const cove = Math.max(0, valueNoise(along / wavelength, 0.5, hash(seed, 'coast', 'coves'))) * depth;
    return reach * (1 - open) + cove * open;
};

/** How wide the band is at `along` from its middle to its seaward side, in chunks, where it is `half` wide elsewhere. */
export const seawardWidthAt = (bays: Bays, along: number, half: number): number => {
    const { shoulder, over }: BayLie = bayConfig.lies[bays.lie];
    if (shoulder === undefined) return half;

    const fromSky = Math.min(over, ...bays.aloft.map(({ from, to }) => Math.max(from - along, along - to, 0)));
    return lerp(half, Math.min(half, shoulder), opennessAt(bays, along) * smoothstep(0, over, fromSky));
};

/** How far along the band the one way down to a cove would best be, in chunks; none for a bay with ways down all along. */
export const wayDownBy = (seed: number, { bays, kinds }: Bays, bay: number): number | undefined => {
    if (kinds[bay] !== 'cove') return undefined;

    const { from, to } = bays[bay];
    return lerp(from, to, lerp(...bayConfig.cove.way, hashUnit(seed, 'coast', bay, 'way down')));
};

/** How far along the band the spur of rock lies that cuts a bay off, in chunks; none in any other. */
export const spurBy = (seed: number, { bays, kinds }: Bays, bay: number): number | undefined => {
    if (kinds[bay] !== 'cutOff') return undefined;

    const { from, to } = bays[bay];
    return lerp(from, to, lerp(...bayConfig.spur, hashUnit(seed, 'coast', bay, 'spur')));
};

/** The bay nearest a point `along` the band, by its place in the list; none where the walk has no bay. */
export const bayNear = ({ bays }: Bays, along: number): number | undefined => {
    const off = ({ from, to }: Bay) => Math.max(from - along, along - to, 0);
    let best: number | undefined;
    for (const [index, bay] of bays.entries()) if (best === undefined || off(bay) < off(bays[best])) best = index;
    return best;
};
