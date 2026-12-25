import { lerp, smoothstep } from '../shared/math';
import { hash, hashUnit, SeededRandom, valueNoise } from '../shared/random';
import type { Vec2 } from '../types/geometry';

/**
 * How the bays of a walk lie: where the first may begin, past the bedroom, how long they are and how far apart, how
 * close to the far end none reaches, and `over` what length at a bay's ends the shore runs out to its headlands. Where
 * a bay has a `shoulder`, it cuts into the band until no more than that lies between the band's middle and the shore.
 */
type BayLie = { from: Vec2; length: Vec2; gap: Vec2; before: number; over: number; shoulder?: number };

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
    } satisfies Record<string, BayLie>,
    /** How far a headland holds the sea off the band. */
    reach: 8,
    /** Within a bay the beach deepens here and there by up to this, in coves this long. */
    coves: { depth: 0.9, wavelength: 5.5 },
    /** The share of bays a great wave stands off, across the whole horizon, never coming (`rendering/sea/Tsunami.ts`). */
    waves: 0.3,
} as const;

/** A stretch of the band, in chunks along it, that the sea lies beside. */
export type Bay = { from: number; to: number };

/** Which of the ways bays can lie a walk has. */
export type BayLieId = keyof typeof bayConfig.lies;

/**
 * Which side of the band the sea lies on, as the sign of the way there across its line, and its bays in order. Beside
 * the stretches `aloft`, over the clouds, no way leads down to a beach, so there no bay cuts into the band.
 */
export type Bays = { side: 1 | -1; bays: readonly Bay[]; lie: BayLieId; aloft: readonly Bay[] };

/** The bays of a walk `length` long. */
export const layBays = (seed: number, length: number, lie: BayLieId, aloft: readonly Bay[] = []): Bays => {
    const random = new SeededRandom(hash(seed, 'coast', 'bays'));
    const { from: first, length: span, gap, before } = bayConfig.lies[lie];
    const bays: Bay[] = [];
    const end = length - before;
    for (let from = random.range(...first); from < end - span[0] / 2; ) {
        const to = Math.min(end, from + random.range(...span));
        bays.push({ from, to });
        from = to + random.range(...gap);
    }
    return { side: hashUnit(seed, 'coast', 'side') < 0.5 ? 1 : -1, bays, lie, aloft };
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
    const cove = Math.max(0, valueNoise(along / wavelength, 0.5, hash(seed, 'coast', 'coves'))) * depth;
    return bayConfig.reach * (1 - open) + cove * open;
};

/** How wide the band is at `along` from its middle to its seaward side, in chunks, where it is `half` wide elsewhere. */
export const seawardWidthAt = (bays: Bays, along: number, half: number): number => {
    const { shoulder, over }: BayLie = bayConfig.lies[bays.lie];
    if (shoulder === undefined) return half;

    const fromSky = Math.min(over, ...bays.aloft.map(({ from, to }) => Math.max(from - along, along - to, 0)));
    return lerp(half, Math.min(half, shoulder), opennessAt(bays, along) * smoothstep(0, over, fromSky));
};

/** Whether a great wave stands off a bay, by its place in the list: one has it in every walk, and perhaps another. */
export const hasWave = (seed: number, { bays }: Bays, bay: number): boolean =>
    bay === hash(seed, 'coast', 'the wave') % bays.length ||
    hashUnit(seed, 'coast', 'waves', bay) < bayConfig.waves / 2;

/** The bay nearest a point `along` the band, by its place in the list; none where the walk has no bay. */
export const bayNear = ({ bays }: Bays, along: number): number | undefined => {
    const off = ({ from, to }: Bay) => Math.max(from - along, along - to, 0);
    let best: number | undefined;
    for (const [index, bay] of bays.entries()) if (best === undefined || off(bay) < off(bays[best])) best = index;
    return best;
};
