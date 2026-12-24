/** How long the body can run without stopping, and how long it then needs, walking, to get its breath back. */
export const staminaLimits = { runSeconds: 10, recoverSeconds: 5 } as const;

/**
 * How out of breath the body feels: as winded as it gets when it has caught its breath, and the seconds it
 * then takes to settle from fully winded to calm.
 */
const breathing = { caught: 0.6, settleSeconds: 8 } as const;

/** Hurt, the body runs for a shorter while, takes longer to get its breath back, and never breathes quite calmly. */
export const hurtLimits = { runSeconds: 3, recoverSeconds: 8, breath: 0.35, healsOver: 15 } as const;

/**
 * Breath for running: after running too long without a break the body is winded, and walks however the
 * player asks to run until it has caught its breath.
 */
export class Stamina {
    private runningFor = 0;
    private recovering = 0;
    private breath = 0;
    /** Seconds until the body is whole again. */
    private hurtFor = 0;

    /** Hurts the body for `seconds`. */
    hurt(seconds: number): void {
        this.hurtFor = Math.max(this.hurtFor, seconds);
    }

    /** How hurt the body is, from 0 to 1: it heals at the last. */
    get hurting(): number {
        return Math.min(1, this.hurtFor / hurtLimits.healsOver);
    }

    /** Whether the body is out of breath and cannot run. */
    get winded(): boolean {
        return this.recovering > 0;
    }

    /** Seconds of running so far without a break. */
    get runningSeconds(): number {
        return this.runningFor;
    }

    /**
     * How out of breath the body is, from 0 to 1: it builds over a run, is 1 the moment the body is winded,
     * eases while it catches its breath and settles after.
     */
    get breathlessness(): number {
        return this.breath;
    }

    /** Counts `deltaSeconds` of running, or of not running, which breaks the run. */
    update(running: boolean, deltaSeconds: number): void {
        const { runSeconds, recoverSeconds } = this.hurtFor > 0 ? hurtLimits : staminaLimits;
        this.hurtFor = Math.max(0, this.hurtFor - deltaSeconds);
        const calm = hurtLimits.breath * this.hurting;
        if (this.recovering > 0) {
            this.recovering = Math.max(0, this.recovering - deltaSeconds);
            this.breath = breathing.caught + (1 - breathing.caught) * (this.recovering / recoverSeconds);
            return;
        }
        this.runningFor = running ? this.runningFor + deltaSeconds : 0;
        this.breath = running
            ? Math.max(this.breath, this.runningFor / runSeconds)
            : Math.max(calm, this.breath - deltaSeconds / breathing.settleSeconds);
        if (this.runningFor > runSeconds) {
            this.runningFor = 0;
            this.recovering = recoverSeconds;
            this.breath = 1;
        }
    }
}
