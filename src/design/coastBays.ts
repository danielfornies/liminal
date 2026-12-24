import { smoothstep } from '../shared/math';
import { hash, hashUnit, SeededRandom, valueNoise } from '../shared/random';

/**
 * Where the sea runs along the walk. One side of the band, the same all its length, is the coast: in bays the
 * sea comes right up to the band's own rooms, and between them headlands hold it off. Lengths are in chunks.
 */
export const bayConfig = {
    /** Where the first bay may begin, past the bedroom: a long way out in a drift, sooner in a short custom dream. */
    from: { drift: [12, 20], custom: [5, 9] },
    length: [15, 22],
    gap: [16, 28],
    /** No bay reaches this close to the far end. */
    before: 8,
    /** How far a headland holds the sea off the band, and over what length at a bay's ends the shore runs out to it. */
    headland: { reach: 8, over: 3.2 },
    /** Within a bay the beach deepens here and there by up to this, in coves this long. */
    coves: { depth: 0.9, wavelength: 5.5 },
    /** The share of bays a great wave stands off, across the whole horizon, never coming (`rendering/sea/Tsunami.ts`). */
    waves: 0.3,
} as const;

/** A stretch of the band, in chunks along it, that the sea lies beside. */
export type Bay = { from: number; to: number };

/** Which side of the band the sea lies on, as the sign of the way there across its line, and its bays in order. */
export type Bays = { side: 1 | -1; bays: readonly Bay[] };

/** The bays of a walk `length` long, custom or not. */
export const layBays = (seed: number, length: number, custom: boolean): Bays => {
    const random = new SeededRandom(hash(seed, 'coast', 'bays'));
    const [soonest, latest] = bayConfig.from[custom ? 'custom' : 'drift'];
    const bays: Bay[] = [];
    const end = length - bayConfig.before;
    for (let from = random.range(soonest, latest); from < end - bayConfig.length[0] / 2; ) {
        const to = Math.min(end, from + random.range(...bayConfig.length));
        bays.push({ from, to });
        from = to + random.range(...bayConfig.gap);
    }
    return { side: hashUnit(seed, 'coast', 'side') < 0.5 ? 1 : -1, bays };
};

/** How far the shore stands off the band at `along`, in chunks: none in a bay but for its coves, a headland's reach between. */
export const standoffAt = (seed: number, { bays }: Bays, along: number): number => {
    const { reach, over } = bayConfig.headland;
    const open = bays.reduce(
        (most, { from, to }) =>
            Math.max(most, Math.min(smoothstep(from, from + over, along), 1 - smoothstep(to - over, to, along))),
        0,
    );
    const { depth, wavelength } = bayConfig.coves;
    const cove = Math.max(0, valueNoise(along / wavelength, 0.5, hash(seed, 'coast', 'coves'))) * depth;
    return reach * (1 - open) + cove * open;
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
