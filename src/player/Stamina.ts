/** How long the body can run without stopping, and how long it then needs, walking, to get its breath back. */
export const staminaLimits = { runSeconds: 10, recoverSeconds: 5 } as const;

/**
 * Breath for running: after running too long without a break the body is winded, and walks however the
 * player asks to run until it has caught its breath.
 */
export class Stamina {
    /** Called the moment the body runs out of breath, with how many seconds it will take to recover. */
    onWinded?: (recoverSeconds: number) => void;
    private runningFor = 0;
    private recovering = 0;

    /** Whether the body is out of breath and cannot run. */
    get winded(): boolean {
        return this.recovering > 0;
    }

    /** Seconds of running so far without a break. */
    get runningSeconds(): number {
        return this.runningFor;
    }

    /** Counts `deltaSeconds` of running, or of not running, which breaks the run. */
    update(running: boolean, deltaSeconds: number): void {
        if (this.recovering > 0) {
            this.recovering = Math.max(0, this.recovering - deltaSeconds);
            return;
        }
        this.runningFor = running ? this.runningFor + deltaSeconds : 0;
        if (this.runningFor > staminaLimits.runSeconds) {
            this.runningFor = 0;
            this.recovering = staminaLimits.recoverSeconds;
            this.onWinded?.(staminaLimits.recoverSeconds);
        }
    }
}
