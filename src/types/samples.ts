import type { Vec3 } from './geometry';

export const sampleKinds = ['whispers', 'crowd', 'song', 'birds'] as const;
/**
 * A kind of recorded sound, against the procedural ones: voices whispering close by, a crowd murmuring far
 * off, an old song on a worn record, birds singing in the distance.
 */
export type SampleKind = (typeof sampleKinds)[number];

export const emitterKinds = ['gramophone', 'radio', 'television', 'statues'] as const;
/**
 * Something in a room that may sound: a gramophone, a radio or a television left playing, or a group of
 * statues murmuring like a crowd far away.
 */
export type EmitterKind = (typeof emitterKinds)[number];

/** Where something may sound, in world metres. */
export type SoundEmitter = { kind: EmitterKind; position: Vec3 };
