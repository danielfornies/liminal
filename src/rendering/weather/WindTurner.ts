import type { Vec2 } from '../../types/geometry';
import { pivotedAt, type WindNow, windHeadingAt, windNowAt } from './wind';

/**
 * How the wind comes round to blow along the way someone is shown. It takes `seconds` to turn and settle, and turns no
 * faster than `fastest` radians a second, or the grass would seem to spin.
 */
export const windTurning = { seconds: 9, fastest: 0.3 } as const;

/** What the wind is asked to do this frame. */
export type WindWish = {
    seconds: number;
    deltaSeconds: number;
    /** How far the spell of weather turns the wind off its usual heading (`WeatherNow.veer`). */
    veer: number;
    /** Where the player is, which the wind turns about. */
    position: Vec2;
    /** The unit vector to come round to; without one, the wind goes back to its own heading. */
    toward?: Vec2;
};

const wholeTurn = Math.PI * 2;

/** The wind's heading as the player meets it: its own, or come round for a while to blow along the way on (`design/sensing.ts`). */
export class WindTurner {
    private wind?: WindNow;
    /** How far it is turned off its own heading, in radians, and how fast it is turning. */
    private off = 0;
    private rate = 0;

    update({ seconds, deltaSeconds, veer, position, toward }: WindWish): WindNow {
        const own = windHeadingAt(seconds, veer);
        const pivot = pivotedAt(this.wind ?? windNowAt(seconds, veer), position);
        this.turn(toward && Math.atan2(toward[1], toward[0]) - own, deltaSeconds);
        const heading = own + this.off;
        this.wind = { direction: [Math.cos(heading), Math.sin(heading)], pivot };
        return this.wind;
    }

    /** Eases the wind towards `wanted` radians off its own heading by the shorter way round, or back onto it. */
    private turn(wanted: number | undefined, deltaSeconds: number): void {
        const aim = wanted ?? 0;
        const nearest = aim + Math.round((this.off - aim) / wholeTurn) * wholeTurn;
        const { fastest } = windTurning;
        const stiffness = (wholeTurn / windTurning.seconds) ** 2;
        // Small steps, or a long frame would throw it past.
        const steps = Math.max(1, Math.ceil(deltaSeconds / 0.05));
        const step = deltaSeconds / steps;
        for (let taken = 0; taken < steps; taken++) {
            const pull = stiffness * (nearest - this.off) - 2 * Math.sqrt(stiffness) * this.rate;
            this.rate = Math.max(-fastest, Math.min(fastest, this.rate + pull * step));
            this.off += this.rate * step;
        }
        if (wanted === undefined && Math.abs(this.off - nearest) < 1e-3 && Math.abs(this.rate) < 1e-3) {
            this.off = 0;
            this.rate = 0;
        }
    }
}
