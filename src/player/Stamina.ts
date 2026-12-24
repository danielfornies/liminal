import { clamp, dampFactor, lerp } from '../shared/math';

/** What the body does with its legs: a crouched walk is a walk, and sitting is standing still. */
export type Effort = 'running' | 'walking' | 'still';

/** How long the body can run, and how it gets its strength back. */
export const staminaConfig = {
    /** Seconds of running from fresh until the body can go no further. */
    runSeconds: 22,
    /** With less than this share of its strength left the body tires, and runs slower and slower. */
    tiresBelow: 0.5,
    /** Spent, it stands for this many seconds before it can take another step. */
    spentSeconds: 4,
    /** Seconds from spent to fresh, walking or standing still. */
    recoverSeconds: { walking: 60, still: 25 },
    /** Nothing comes back in the first seconds after a run, so running in bursts is no rest. */
    settleSeconds: 1.5,
} as const;

/**
 * How the breath follows: out of a run it eases to this share of what the strength lacks, and how quickly, a
 * second, since the breath settles sooner than the legs.
 */
const breathing = { atRest: 0.75, easing: 0.35 } as const;

/**
 * Hurt, the body spends its strength so many times as fast, gets it back at only a share of its pace, and never
 * breathes quite calmly. It heals over its last seconds.
 */
export const hurtConfig = { spending: 5, recovering: 0.5, breath: 0.35, healsOver: 15 } as const;

/**
 * The strength to run. Running spends it, whether in one go or in bursts, and only walking and, sooner, standing
 * still bring it back. Tired, the body runs slower; spent, it stops where it is until it has caught its breath.
 */
export class Stamina {
    /** The strength left, from 1 (fresh) to 0. */
    private strength = 1;
    private stoppedFor = 0;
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

    /** How fast the body can still run, from 1 (as fast as it ever does) down to 0 (hardly faster than it walks). */
    get vigour(): number {
        return clamp(this.strength / staminaConfig.tiresBelow, 0, 1);
    }

    /** How out of breath the body is, from 0 to 1: it builds over a run and eases after, sooner than the strength returns. */
    get breathlessness(): number {
        return this.breath;
    }

    /** Spends or restores strength over `deltaSeconds` of `effort`; a spent body stands still whatever it is asked. */
    update(effort: Effort, deltaSeconds: number): void {
        const { runSeconds, spentSeconds, recoverSeconds, settleSeconds } = staminaConfig;
        const { hurting } = this;
        this.hurtFor = Math.max(0, this.hurtFor - deltaSeconds);
        const lacking = () => 1 - this.strength;
        if (effort === 'running' && !this.spent) {
            this.sinceRun = 0;
            const spending = lerp(1, hurtConfig.spending, hurting);
            this.strength = Math.max(0, this.strength - (spending * deltaSeconds) / runSeconds);
            this.breath = Math.max(this.breath, lacking());
            if (this.strength === 0) this.stoppedFor = spentSeconds;
            return;
        }
        this.sinceRun += deltaSeconds;
        const resting = this.spent || effort === 'still' ? 'still' : 'walking';
        const recovering = lerp(1, hurtConfig.recovering, hurting);
        if (this.spent || this.sinceRun > settleSeconds)
            this.strength = Math.min(1, this.strength + (recovering * deltaSeconds) / recoverSeconds[resting]);
        this.stoppedFor = Math.max(0, this.stoppedFor - deltaSeconds);
        const calm = Math.max(breathing.atRest * lacking(), hurtConfig.breath * hurting);
        this.breath = lerp(this.breath, calm, dampFactor(breathing.easing, deltaSeconds));
    }
}
