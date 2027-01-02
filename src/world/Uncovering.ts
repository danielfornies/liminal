import { dampFactor, smoothstep } from '../shared/math';
import type { Vec2 } from '../types/geometry';

/**
 * How the vastness of the megastructure is uncovered: from a murk as close as a room, where the player comes in, to all of it once they
 * are `rooms` from its border or `meters` from where they came in, whichever comes first. What they see follows at `rate`, a second.
 */
const uncoveringConfig = { rooms: [1, 4], meters: [20, 130], rate: 0.25 } as const;

/** How many rooms from the border all of it is uncovered. */
export const wholeFrom = uncoveringConfig.rooms[1];

/** Follows the player into the megastructure, for the haze to draw back from it the deeper they go. */
export class Uncovering {
    private cameIn: Vec2 | undefined;
    private shown = 0;
    private isSettled = false;

    /**
     * How much of it can be made out, from 0 to 1, with the player at `position`, `depth` rooms from the border of the place, or undefined
     * where they are anywhere else. It covers itself up again behind them only once they are out.
     */
    update(deltaSeconds: number, [x, z]: Vec2, depth: number | undefined): number {
        if (depth === undefined) this.cameIn = undefined;
        else this.cameIn ??= [x, z];
        const walked = this.cameIn ? Math.hypot(x - this.cameIn[0], z - this.cameIn[1]) : 0;
        const wanted =
            depth === undefined
                ? 0
                : Math.max(
                      smoothstep(...uncoveringConfig.rooms, depth),
                      smoothstep(...uncoveringConfig.meters, walked),
                  );
        this.shown += (wanted - this.shown) * (this.isSettled ? dampFactor(uncoveringConfig.rate, deltaSeconds) : 1);
        this.isSettled = true;
        return this.shown;
    }
}
