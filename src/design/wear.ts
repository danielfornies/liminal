import type { ChunkInfo } from '../types/chunk';
import type { Mood } from '../types/moods';

/**
 * How far gone a place is that people used to keep up: a station, a train, an airport, a plane. Its mood says so. A hopeful one could open
 * tomorrow, a melancholy one was shut years ago, and in a menacing one the glass is on the floor.
 */
export const wearConfig = {
    /** How far each mood takes a place, from 0, as it was kept, to 1. */
    moods: {
        hopeful: 0,
        serene: 0.05,
        dreamy: 0.12,
        solitary: 0.2,
        curious: 0.25,
        lonely: 0.42,
        melancholy: 0.62,
        eerie: 0.66,
        creepy: 0.86,
        menacing: 1,
    } satisfies Record<Mood, number>,
    /** The share of that it has where the mood has hardly any hold on the room (`moodHold.ts`). */
    least: 0.7,
    /** From how far on a place is tired, was left, and is wrecked. */
    states: { tired: 0.2, left: 0.44, wrecked: 0.72 },
} as const;

export const wearStates = ['kept', 'tired', 'left', 'wrecked'] as const;
export type WearState = (typeof wearStates)[number];

/** How far gone a room is, from 0 to 1. */
export const wearOf = ({ record: { mood, hold = 0 } }: Pick<ChunkInfo, 'record'>): number =>
    mood ? wearConfig.moods[mood] * (wearConfig.least + (1 - wearConfig.least) * hold) : 0;

/** How far gone a room is, as what has become of it. */
export const wearStateOf = (wear: number): WearState => {
    const { tired, left, wrecked } = wearConfig.states;
    if (wear >= wrecked) return 'wrecked';
    if (wear >= left) return 'left';
    return wear >= tired ? 'tired' : 'kept';
};
