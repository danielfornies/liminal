import {
    cameBack,
    drainConfig,
    drainedFurther,
    drainedMost,
    drying,
    floodingConfig,
    runsBack,
    sinking,
} from '../design/draining';
import { drawConfig, roomsOfDoor } from '../design/seaCurrents';
import { clamp } from '../shared/math';
import type { Current, SeaDraw } from '../types/chunk';
import type { Vec2 } from '../types/geometry';
import type { WorldSave } from './worldSave';

/** The sea come back into the rooms for a while: by which opening, how far it rises, and how long ago it set out. */
type Flooding = { from: Vec2; by: number; seconds: number };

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
    /** Where it runs to or from, and how fast by now, while it does: it follows what {@link wanted} asks, never at once. */
    private draw?: SeaDraw;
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
        return this.letGo - risen;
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
    get draws(): SeaDraw | undefined {
        return this.draw;
    }

    /** Where it would run by now, and how fast, if water could start and stop at once. */
    private get wanted(): Current | undefined {
        const { by, flooding } = this;
        if (by) return { to: by, pace: this.toGo > drainConfig.slackens ? drainConfig.pace : 0 };

        return flooding && { to: flooding.from, pace: runsBack(flooding.seconds) };
    }

    /** Has the current gather, spread from its door and slacken; it dies away at one door before it sets in at another. */
    private run(deltaSeconds: number): void {
        const { wanted } = this;
        if (wanted && !this.draw) this.draw = { to: wanted.to, pace: 0, felt: 0, within: roomsOfDoor(wanted.to) };
        const { draw } = this;
        if (!draw) return;

        const isWanted = wanted?.to === draw.to;
        const aim = isWanted ? wanted.pace : 0;
        const step = drainConfig.gathers * deltaSeconds;
        const pace = draw.pace + clamp(aim - draw.pace, -step, step);
        const felt = Math.min(drawConfig.reach, draw.felt + drawConfig.spreads * deltaSeconds);
        this.draw = isWanted || pace !== 0 ? { ...draw, pace, felt } : undefined;
    }

    /** Somebody has opened a door that knocked, `at` where it stands. Returns whether that let any of it out. */
    letOut(at: Vec2): boolean {
        if (!this.isLeft) return false;

        this.save.drained = drainedFurther(this.save.drained ?? 0);
        this.by = at;
        this.goingFor = 0;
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
        return true;
    }

    update(deltaSeconds: number): void {
        const { drained = 0 } = this.save;
        this.letGo = sinking(this.letGo, drained, this.goingFor + deltaSeconds, deltaSeconds);
        this.goingFor += deltaSeconds;
        if (this.letGo >= drained) this.by = undefined;
        const { flooding } = this;
        if (flooding) {
            flooding.seconds += deltaSeconds;
            const { comes, stands, goes } = floodingConfig;
            if (flooding.seconds >= comes + stands + goes) this.flooding = undefined;
        }
        this.run(deltaSeconds);
        this.wetTo = Math.min(this.wetTo + drying.pace * deltaSeconds, this.sunk);
    }
}
