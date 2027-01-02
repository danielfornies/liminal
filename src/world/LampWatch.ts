import type { CausewayLine } from '../design/causeways';
import { type LampBank, lampBanksRound } from '../rendering/structureStrikes';
import type { Vec3 } from '../types/geometry';

/**
 * The most the light of the hour changes in a second as a day goes by: anything quicker is the player coming out from under a roof, or a clock set
 * forward, and nobody at the switches.
 */
const fastestHour = 0.05;
/** The fewest seconds from one bank heard to the next. */
const between = 0.4;

/** Listens for the great lamps in the lid of the megastructure, which are switched bank by bank as the day comes and goes. */
export class LampWatch {
    private level?: number;
    private quietFor = 0;

    /** The bank switched in the last `deltaSeconds`, near enough to be heard from `eye`, as the light of the hour came to `level`. */
    update(deltaSeconds: number, level: number, eye: Vec3, lane?: CausewayLine): LampBank | undefined {
        const before = this.level;
        this.level = level;
        this.quietFor += deltaSeconds;
        if (before === undefined || level === before || this.quietFor < between) return undefined;
        if (Math.abs(level - before) > fastestHour * deltaSeconds) return undefined;

        const [low, high] = [Math.min(before, level), Math.max(before, level)];
        const switched = lampBanksRound(eye, lane).find(({ turnsAt }) => turnsAt > low && turnsAt <= high);
        if (switched) this.quietFor = 0;
        return switched;
    }

    /** Forgets the light it last saw, in a place the lamps are not heard from. */
    rest(): void {
        this.level = undefined;
    }
}
