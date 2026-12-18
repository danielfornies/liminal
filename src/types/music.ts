export const moodAxes = ['brightness', 'depth', 'motion', 'intensity', 'texture'] as const;

/**
 * What a stretch of music feels like, each axis from 0 to 1. In the library each value is the passage's rank
 * among all passages, so 0.5 is the library's middle, not an absolute level.
 *
 * - `brightness`: dark and muffled (0) to bright and airy (1), from where the weight of the sound sits.
 * - `depth`: little low end (0) to heavy bass (1).
 * - `motion`: still and sustained (0) to pulsing, swelling and changing (1).
 * - `intensity`: quiet and sparse (0) to loud and full (1).
 * - `texture`: pure tones (0) to grain, hiss and noise (1).
 */
export type MusicMood = Record<(typeof moodAxes)[number], number>;

/** A stretch of a track with one character, in seconds into the track; `loudness` is its level in dBFS. */
export type MusicPassage = { start: number; end: number; loudness: number; mood: MusicMood };

/**
 * A clip cut from a recording, served as `music/<id>.m4a`. `recording` names the recording it was cut
 * from (its file name, lower-case and dashed): several clips can share one.
 */
export type MusicTrack = {
    id: string;
    recording: string;
    title: string;
    duration: number;
    passages: readonly MusicPassage[];
};
