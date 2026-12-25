import type { RecordedTakes } from './recordedTakes';

/**
 * The player's own recorded sounds: footsteps on each kind of floor, steps through shallow water and legs
 * pushing through deeper water, and breathing, slow and deep or quick. Each set is
 * a file in `public/sounds/player/` of takes laid `slotSeconds` apart, cut from free recordings by
 * `scripts/sounds/import.ts`.
 */
export const playerRecordings = {
    tile: { slotSeconds: 0.8 },
    concrete: { slotSeconds: 0.8 },
    wood: { slotSeconds: 0.8 },
    carpet: { slotSeconds: 0.8 },
    metal: { slotSeconds: 1.2 },
    sand: { slotSeconds: 0.8 },
    gravel: { slotSeconds: 0.8 },
    grass: { slotSeconds: 0.8 },
    snow: { slotSeconds: 0.8 },
    ice: { slotSeconds: 0.8 },
    mud: { slotSeconds: 1 },
    wading: { slotSeconds: 0.9 },
    wadingDeep: { slotSeconds: 1.4 },
    breathing: { slotSeconds: 3 },
    panting: { slotSeconds: 1 },
} as const;

export type PlayerRecording = keyof typeof playerRecordings;

/** The player's recorded takes; until a set has loaded, its steps or breaths are silent. */
export type PlayerSounds = RecordedTakes<PlayerRecording>;
