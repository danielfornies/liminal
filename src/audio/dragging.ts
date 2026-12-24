import type { NoiseBank } from './soundBeds';
import { noiseBurst, type Output, thump } from './soundEvents';

/** Seconds from one heave to the next, and how long the body scrapes over the floor at each. */
const heave = { every: 0.92, scrapes: 0.8 };

/**
 * The player dragged over stone in the dark for `seconds`: a heave, a scrape of cloth and grit along the floor, and
 * now and then a knock against something. Dragged on `hooves`, one comes down before each heave.
 */
export const dragging = (
    context: AudioContext,
    output: Output,
    noise: NoiseBank,
    { seconds, hooves }: { seconds: number; hooves: boolean },
): void => {
    const heaves = Math.floor((seconds - heave.scrapes) / heave.every);
    for (let index = 0; index < heaves; index++) {
        const delay = index * heave.every + Math.random() * 0.12;
        // Further into the dark each time, as whoever is dragged goes under again.
        const level = 1 - 0.5 * (index / heaves);
        if (hooves) thump(context, output, { frequency: 41, seconds: 0.4, level: 0.7 * level, reverb: 0.4, delay });
        for (const [frequency, q, share] of [
            [260, 0.6, 0.42],
            [1500, 0.8, 0.12],
        ] as const)
            noiseBurst(context, output, noise, {
                frequency: frequency * (0.9 + Math.random() * 0.2),
                q,
                seconds: heave.scrapes,
                level: share * level,
                reverb: 0.35,
                delay: delay + 0.16,
                attack: 0.3,
            });
        if (Math.random() < 0.35)
            thump(context, output, {
                frequency: 85,
                seconds: 0.16,
                level: 0.4 * level,
                reverb: 0.4,
                delay: delay + 0.55,
            });
    }
};
