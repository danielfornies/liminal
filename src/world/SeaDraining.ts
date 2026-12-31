import {
    cameBack,
    drainConfig,
    drainedFurther,
    drainedMost,
    drying,
    floodingConfig,
    rockedBy,
    runsBack,
    sinking,
} from '../design/draining';
import { clamp } from '../shared/math';
import type { Current } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { WorldSave } from './worldSave';

/** The sea come back into the rooms for a while: by which opening, how far it rises, and how long ago it set out. */
type Flooding = { from: Vec2; by: number; seconds: number };

/** Seconds after which nobody could tell that the water still rocks. */
const rockedLong = 24;

/**
 * The sea standing in a dream's rooms, going out by the doors that are answered, and now and then coming back
 * (`design/draining.ts`).
 */
export class SeaDraining {
    /** The door it goes out by, while it does, and for how long it has. */
    by?: Vec2;
    private goingFor = 0;
    /** How far it has sunk for good, by now. */
    private letGo: number;
    private flooding?: Flooding;
    /** Seconds since something last set it rocking. */
    private rockedFor = Number.POSITIVE_INFINITY;
    /** As {@link sunk}, for the highest it has stood that has not dried yet. */
    private wetTo: number;

    /** `save` keeps how far it has been let out: a dream come back to is found that far drained. */
    constructor(private readonly save: Pick<WorldSave, 'drained'>) {
        this.letGo = save.drained ?? 0;
        this.wetTo = this.letGo;
    }

    /** How far it stands under where it was as the rooms were built, in metres: below 0 while it has risen over that. */
    get sunk(): number {
        const { flooding } = this;
        const risen = flooding ? flooding.by * cameBack(flooding.seconds) : 0;
        return this.letGo - risen + (Number.isFinite(this.rockedFor) ? rockedBy(this.rockedFor) : 0);
    }

    /** Whether there is any left to let out. */
    get isLeft(): boolean {
        return drainedMost - (this.save.drained ?? 0) > 1e-6;
    }

    /** How much of what the last door let out is still to go, from 1 down to 0. */
    get toGo(): number {
        return ((this.save.drained ?? 0) - this.letGo) / drainConfig.byKnock;
    }

    /** Whether it has come back, and is not all gone again. */
    get isBack(): boolean {
        return this.flooding !== undefined;
    }

    /** How many metres from the opening it comes in by the first of its waves has got, while it runs in; 0 otherwise. */
    get front(): number {
        const { flooding } = this;
        const isComing = flooding && flooding.seconds < floodingConfig.comes * 1.15;
        return isComing ? flooding.seconds * floodingConfig.waves : 0;
    }

    /** How far over its level it has stood of late, in metres: that much of the walls still runs with it. */
    get wet(): number {
        return clamp(this.sunk - this.wetTo, 0, drying.most);
    }

    /** The opening it runs to, and how fast, in metres a second, below 0 where it comes in by it; none while it only stands. */
    get draws(): Current | undefined {
        const { by, flooding } = this;
        if (by) {
            const gathers = clamp(this.goingFor / drainConfig.gathers, 0, 1) * clamp(this.toGo * 6, 0, 1);
            return { to: by, pace: drainConfig.pace * gathers };
        }
        return flooding && { to: flooding.from, pace: runsBack(flooding.seconds) };
    }

    /** Somebody has opened a door that knocked, `at` where it stands. Returns whether that let any of it out. */
    letOut(at: Vec2): boolean {
        if (!this.isLeft) return false;

        this.save.drained = drainedFurther(this.save.drained ?? 0);
        this.by = at;
        this.goingFor = 0;
        this.rockedFor = 0;
        return true;
    }

    /**
     * Has it come back by the opening at `from`. `deepest` is how high it would stand over the floor, undrained, in the deepest
     * room near. Returns whether there is room for it to.
     */
    comeBack(from: Vec2, deepest: number): boolean {
        const { by, over, least } = floodingConfig;
        const rise = Math.min(by, over - (deepest - this.letGo));
        if (this.by || this.isBack || rise < least) return false;

        this.flooding = { from, by: rise, seconds: 0 };
        this.rockedFor = 0;
        return true;
    }

    update(deltaSeconds: number): void {
        const { drained = 0 } = this.save;
        this.letGo = sinking(this.letGo, drained, deltaSeconds);
        this.goingFor += deltaSeconds;
        this.rockedFor += deltaSeconds;
        if (this.letGo >= drained) this.by = undefined;
        // Settled, so that nothing has to follow it any longer.
        if (this.rockedFor > rockedLong) this.rockedFor = Number.POSITIVE_INFINITY;
        const { flooding } = this;
        if (flooding) {
            flooding.seconds += deltaSeconds;
            const { comes, stands, goes } = floodingConfig;
            if (flooding.seconds >= comes + stands + goes) this.flooding = undefined;
        }
        this.wetTo = Math.min(this.wetTo + drying.pace * deltaSeconds, this.sunk);
    }
}
