import { drainConfig, drainedFurther, drainedMost, sinking } from '../design/draining';
import type { Vec2 } from '../types/geometry';
import type { WorldSave } from './worldSave';

/** The sea standing in a dream's rooms, going out by the doors that are answered (`design/draining.ts`). */
export class SeaDraining {
    /** How far it has sunk by now, in metres. */
    sunk: number;
    /** The door it goes out by, while it does. */
    by?: Vec2;

    /** `save` keeps how far it has been let out: a dream come back to is found that far drained. */
    constructor(private readonly save: Pick<WorldSave, 'drained'>) {
        this.sunk = save.drained ?? 0;
    }

    /** Whether there is any left to let out. */
    get isLeft(): boolean {
        return drainedMost - (this.save.drained ?? 0) > 1e-6;
    }

    /** How much of what the last door let out is still to go, from 1 down to 0. */
    get toGo(): number {
        return ((this.save.drained ?? 0) - this.sunk) / drainConfig.byKnock;
    }

    /** Somebody has opened a door that knocked, `at` where it stands. Returns whether that let any of it out. */
    letOut(at: Vec2): boolean {
        if (!this.isLeft) return false;

        this.save.drained = drainedFurther(this.save.drained ?? 0);
        this.by = at;
        return true;
    }

    update(deltaSeconds: number): void {
        const { drained = 0 } = this.save;
        this.sunk = sinking(this.sunk, drained, deltaSeconds);
        if (this.sunk >= drained) this.by = undefined;
    }
}
