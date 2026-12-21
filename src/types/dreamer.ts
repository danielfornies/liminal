import type { Vec2 } from './geometry';

export const knockAnswers = ['opened', 'passed'] as const;
/** How the dreamer met a door that knocked: opened it, or walked on and left it knocking. */
export type KnockAnswer = (typeof knockAnswers)[number];

/** A door that knocked, by its edge key, and how the dreamer answered it. */
export type Knock = { door: string; answer: KnockAnswer };

/**
 * What a thing worth looking at stirs: a childhood or a home long gone, warmth, wonder, sorrow, or dread.
 * See `design/dreamer.ts` for what looking at each does to the dream.
 */
export const tones = ['nostalgic', 'tender', 'wondrous', 'sombre', 'dreadful'] as const;
export type Tone = (typeof tones)[number];

/**
 * Something in a room worth looking at, such as a statue or a painting, `radius` across at `position` on the
 * floor plane: a seat may face it, and, where it has a `tone`, holding it in view stirs the dream.
 */
export type Sight = { position: Vec2; radius: number; tone?: Tone };

/**
 * What the dream remembers of how it has been walked, kept in the save. `knocks` are the doors that knocked,
 * in the order they were answered (see `design/knocking.ts`). `looked` is how long the dreamer has held
 * things of each tone in view, and `rushing` and `lingering` how long they have run, and stood or sat still,
 * all in seconds that fade as the walk goes on (see `design/dreamer.ts`).
 */
export type Dreamer = {
    knocks: Knock[];
    looked: Partial<Record<Tone, number>>;
    rushing: number;
    lingering: number;
};
