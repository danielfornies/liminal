import type { Gait } from '../types/gait';

/** How the run key is read, in seconds. */
export const runKeyConfig = {
    /** Let go of sooner than this, a press was a tap. */
    tap: 0.25,
    /** Standing still for longer than this, the body has settled out of its jog. */
    rests: 0.6,
} as const;

/**
 * The one key for two gaits: tapped, the body settles into a jog, or out of it again; held, it sprints, and then goes on
 * as it went before. Times are in seconds, by any clock that goes on.
 */
export class RunKey {
    private heldSince?: number;
    private jogs = false;
    private lastMoved = Number.NEGATIVE_INFINITY;

    press(now: number): void {
        this.heldSince ??= now;
    }

    /** Lets go of the key. Returns whether that has just set the body jogging. */
    release(now: number): boolean {
        const wasTapped = this.heldSince !== undefined && now - this.heldSince < runKeyConfig.tap;
        this.heldSince = undefined;
        if (!wasTapped) return false;

        this.jogs = !this.jogs;
        this.lastMoved = now;
        return this.jogs;
    }

    /** Settles out of the jog, whatever the hand on the key does. */
    settle(): void {
        this.jogs = false;
    }

    /** Forgets the hand on the key and the jog, as when the window loses the keys. */
    forget(): void {
        this.heldSince = undefined;
        this.jogs = false;
    }

    /** What it asks of a body that is `moving`, or stands. */
    gaitAt(now: number, moving: boolean): Gait {
        if (moving) this.lastMoved = now;
        else if (now - this.lastMoved > runKeyConfig.rests) this.jogs = false;
        const isHeld = this.heldSince !== undefined;
        if (isHeld && now - (this.heldSince ?? now) >= runKeyConfig.tap) return 'sprinting';

        return isHeld || this.jogs ? 'jogging' : 'walking';
    }
}
