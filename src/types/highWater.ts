/**
 * How the sea left its line on the walls of a room (`design/highWater.ts`): `low`, with small things growing along it, `over`
 * the head of anyone, or near the ceiling and still `wet`.
 */
export const highWaters = ['low', 'over', 'wet'] as const;
export type HighWater = (typeof highWaters)[number];
