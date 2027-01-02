import { clamp, dampFactor, lerp } from '../shared/math';
import type { Effort, Gait } from '../types/gait';
import { restOn, spendingOn } from './slopes';

/** How long the body can run, and how it gets its strength back. */
export const staminaConfig = {
    /** Seconds on level ground in which each gait would spend the whole strength. A sprint does, and then the body can go no further. */
    spentIn: { sprinting: 10, jogging: 130 },
    /** With less than this share of its strength left the body tires, and sprints slower and slower. */
    tiresBelow: 0.35,
    /**
     * A jog is never run to the end. With less than `easesFrom` of its strength left the body eases out of it, and at
     * `until` it walks, with the rest left for a sprint. It can jog again once it has `again` back.
     */
    jog: { easesFrom: 0.5, until: 0.3, again: 0.6 },
    /** Spent, it stands for this many seconds before it can take another step. */
    spentSeconds: 4,
    /** Seconds from spent to fresh, walking or standing still. */
    recoverSeconds: { walking: 60, still: 25 },
    /** Nothing comes back in the first seconds after a run, so running in bursts is no rest. */
    settleSeconds: 1.5,
} as const;

/**
 * How the breath follows: out of a run it eases to this share of what the strength lacks, and how quickly, a
 * second, since the breath settles sooner than the legs. A jogging body finds its breath: it is out of it by a share
 * too, where a sprinting one is by all that it lacks.
 */
const breathing = { atRest: 0.75, easing: 0.35, jogging: 0.8 } as const;

/**
 * Hurt, the body spends its strength so many times as fast, gets it back at only a share of its pace, and never
 * breathes quite calmly. It heals over its last seconds.
 */
export const hurtConfig = { spending: 3, recovering: 0.5, breath: 0.35, healsOver: 15 } as const;

/**
 * The strength to run. A sprint spends it soon and a jog slowly, whether in one go or in bursts, and only walking and,
 * sooner, standing still bring it back. Out of a jog the body eases into a walk. Tired, it sprints slower; spent, it stops
 * where it is until it has caught its breath. Uphill all of it is harder (`slopes.ts`).
 */
export class Stamina {
    /** The strength left, from 1 (fresh) to 0. */
    private strength = 1;
    private stoppedFor = 0;
    /** Whether the body has jogged itself into a walk, until it has the strength to jog again. */
    private walksItOff = false;
    private sinceRun: number = staminaConfig.settleSeconds;
    private breath = 0;
    /** Seconds until the body is whole again. */
    private hurtFor = 0;

    /** Hurts the body for `seconds`. */
    hurt(seconds: number): void {
        this.hurtFor = Math.max(this.hurtFor, seconds);
    }

    /** How hurt the body is, from 0 to 1: it heals at the last. */
    get hurting(): number {
        return Math.min(1, this.hurtFor / hurtConfig.healsOver);
    }

    /** Whether the body has run itself out and can only stand and breathe. */
    get spent(): boolean {
        return this.stoppedFor > 0;
    }

    /** How the body goes, asked for `gait`: out of a jog it has no strength left for, it walks. */
    gaitFor(gait: Gait): Gait {
        return gait === 'jogging' && this.walksItOff ? 'walking' : gait;
    }

    /** How well the body still jogs, from 1 (as fast as it ever does) down to 0 (no faster than it walks). */
    get ease(): number {
        const { easesFrom, until } = staminaConfig.jog;
        return clamp((this.strength - until) / (easesFrom - until), 0, 1);
    }

    /** How fast the body can still sprint, from 1 (as fast as it ever does) down to 0 (hardly faster than a jog). */
    get vigour(): number {
        return clamp(this.strength / staminaConfig.tiresBelow, 0, 1);
    }

    /** How out of breath the body is, from 0 to 1: it builds over a run and eases after, sooner than the strength returns. */
    get breathlessness(): number {
        return this.breath;
    }

    /**
     * Spends or restores strength over `deltaSeconds` of `effort` on ground as steep as `slope`, the way the body goes; a
     * spent body stands still whatever it is asked.
     */
    update(effort: Effort, deltaSeconds: number, slope = 0): void {
        const { hurting } = this;
        this.hurtFor = Math.max(0, this.hurtFor - deltaSeconds);
        if ((effort === 'sprinting' || effort === 'jogging') && !this.spent)
            this.run(effort, deltaSeconds, slope, hurting);
        else this.rest(this.spent ? 'still' : effort, deltaSeconds, slope, hurting);
        const { until, again } = staminaConfig.jog;
        if (this.strength <= until) this.walksItOff = true;
        else if (this.strength >= again) this.walksItOff = false;
    }

    private run(effort: 'sprinting' | 'jogging', deltaSeconds: number, slope: number, hurting: number): void {
        const { spentIn, spentSeconds } = staminaConfig;
        this.sinceRun = 0;
        const spending = lerp(1, hurtConfig.spending, hurting) * spendingOn(slope);
        this.strength = Math.max(0, this.strength - (spending * deltaSeconds) / spentIn[effort]);
        const isSprint = effort === 'sprinting';
        this.breatheTowards(isSprint ? 1 : breathing.jogging, hurting, deltaSeconds);
        if (isSprint && this.strength === 0) this.stoppedFor = spentSeconds;
    }

    private rest(effort: Effort, deltaSeconds: number, slope: number, hurting: number): void {
        const { recoverSeconds, settleSeconds } = staminaConfig;
        this.sinceRun += deltaSeconds;
        const resting = effort === 'still' ? 'still' : 'walking';
        const recovering = lerp(1, hurtConfig.recovering, hurting) * (resting === 'walking' ? restOn(slope) : 1);
        if (this.spent || this.sinceRun > settleSeconds)
            this.strength = Math.min(1, this.strength + (recovering * deltaSeconds) / recoverSeconds[resting]);
        this.stoppedFor = Math.max(0, this.stoppedFor - deltaSeconds);
        this.breatheTowards(breathing.atRest, hurting, deltaSeconds);
    }

    /** Has the breath follow `share` of what the strength lacks: out of it at once, and back into it slowly. */
    private breatheTowards(share: number, hurting: number, deltaSeconds: number): void {
        const breath = Math.max(share * (1 - this.strength), hurtConfig.breath * hurting);
        this.breath =
            breath > this.breath ? breath : lerp(this.breath, breath, dampFactor(breathing.easing, deltaSeconds));
    }
}
