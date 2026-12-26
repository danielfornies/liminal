import { clamp, lerp, smoothstep } from '../../shared/math';
import { anyWithin } from '../../shared/random';

/**
 * Something that lives in the face of the great wave, far longer than the ship on it. It crosses inside the water from one
 * side to the other, level, as if the water were not climbing, and is gone for a while.
 *
 * - `reach` is how far to either side of the eye it comes up out of the depth of the wave, and goes back into it, in metres.
 * - `rides` is how far up the face it swims as it sets out and halfway across, as shares of the way to the crest.
 * - The first `comes` so many seconds after someone has the wave in view, and the next `waits` after that.
 */
export const waveSwimmerConfig = {
    speed: 23,
    reach: 1500,
    rides: [0.5, 0.76],
    comes: [7, 14],
    waits: [45, 110],
} as const;

export class WaveSwimmer {
    /** Where along the wave its middle is, in metres, and how much of the way up the face. */
    along = 0;
    up: number = waveSwimmerConfig.rides[0];
    /** The way it swims along the wave. */
    heading: 1 | -1 = 1;
    /** How plainly it shows through the water, from 0 to 1. */
    shows = 0;
    private isAbroad = false;
    private left = anyWithin(waveSwimmerConfig.comes);

    /** Swims on, past someone who has walked `walked` metres along the wave. */
    update(deltaSeconds: number, walked: number): void {
        const { speed, reach, rides, waits } = waveSwimmerConfig;
        if (!this.isAbroad) {
            this.left -= deltaSeconds;
            if (this.left > 0) return;

            this.isAbroad = true;
            this.heading = Math.random() < 0.5 ? 1 : -1;
            this.along = walked - this.heading * reach;
        }
        this.along += this.heading * speed * deltaSeconds;
        const aside = Math.abs(this.along - walked) / reach;
        const inward = 1 - clamp(aside, 0, 1);
        this.up = lerp(...rides, smoothstep(0, 1, inward));
        this.shows = smoothstep(0, 0.45, inward);
        if ((this.along - walked) * this.heading > reach) {
            this.isAbroad = false;
            this.left = anyWithin(waits);
        }
    }

    /** Goes back into the depth of the wave, unseen, for as long as at first. */
    leave(): void {
        this.isAbroad = false;
        this.shows = 0;
        this.left = anyWithin(waveSwimmerConfig.comes);
    }
}
