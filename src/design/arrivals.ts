import { hash } from '../shared/random';

/**
 * What anyone comes through on the way out to the convent's cliff, shut in all the way, so that the sea is only there once they
 * are out of it: a wood of pines, what stands of a cathedral, or the lanes of a town. Each runs from the rooms of the walk right up to the
 * walk along the brink.
 */
export const arrivals = ['wood', 'nave', 'town'] as const;

export type Arrival = (typeof arrivals)[number];

/** The rooms of the walk each is laid in. */
export const arrivalRooms = { wood: 'stonePineWood', nave: 'fallenNave', town: 'whiteTown' } as const satisfies Record<
    Arrival,
    string
>;

/** How long each is along the cliff at about, in chunks. */
const arrivalLength = 5.5;

/** Which of `kinds` lies at a place `along` a bay, from its one end to its other: each in turn, beginning with any. */
export const arrivalIn = (
    seed: number,
    kinds: readonly Arrival[],
    { from, to }: { from: number; to: number },
    along: number,
): Arrival => {
    const count = Math.max(kinds.length, Math.round((to - from) / arrivalLength));
    const index = Math.min(count - 1, Math.max(0, Math.floor(((along - from) / (to - from)) * count)));
    return kinds[(index + (hash(seed, 'arrival', Math.round(from)) % kinds.length)) % kinds.length];
};

/** A room of the sea keeps which of them lies in it as its variant, and none as 0. */
export const variantOfArrival = (arrival: Arrival | undefined): number =>
    arrival === undefined ? 0 : arrivals.indexOf(arrival) + 1;

export const arrivalOfVariant = (variant: number): Arrival | undefined => arrivals[variant - 1];
