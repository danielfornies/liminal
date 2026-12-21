export const knockAnswers = ['opened', 'passed'] as const;
/** How the dreamer met a door that knocked: opened it, or walked on and left it knocking. */
export type KnockAnswer = (typeof knockAnswers)[number];

/** A door that knocked, by its edge key, and how the dreamer answered it. */
export type Knock = { door: string; answer: KnockAnswer };

/**
 * What the dream remembers of how it has been walked, kept in the save. `knocks` are the doors that knocked,
 * in the order they were answered. See `design/knocking.ts`.
 */
export type Dreamer = { knocks: Knock[] };
