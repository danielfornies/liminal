import type { Reaction } from '../design/reactions';
import { uneaseConfig } from '../design/unease';
import { dampFactor } from '../shared/math';

/** Something the player's body did against how it had been moving, and for how long it already has. */
export type Sign = { kind: Exclude<Reaction, 'ignored'>; heldSeconds: number };

/** How the player's body is moving this frame. */
export type Motion = { deltaSeconds: number; moving: boolean; running: boolean; yaw: number };

const signsConfig = uneaseConfig.reactions.signs;

/** The short way round from one heading to another, in radians. */
const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The difference between two headings, in radians from 0 to pi. */
export const turnBetween = (a: number, b: number): number => Math.abs(turnTo(a, b));

/**
 * How the player has been carrying themselves over the last few seconds, and the moments they break from it:
 * looking back, stopping short or breaking into a run. Someone already still, or already running, gives no
 * sign by going on.
 */
export class Bearing {
    /** The way they have been facing, following the way they face. */
    private heading?: number;
    /** The share of the last few seconds spent moving, and running. */
    private moved = 0;
    private ran = 0;
    private stillFor = 0;
    private runningFor = 0;
    private sinceTurned = Number.POSITIVE_INFINITY;

    /** Whether they have mostly been moving lately. */
    get walking(): boolean {
        return this.moved >= signsConfig.froze.moving;
    }

    /** Whether they looked back lately, before anything came. */
    get lookingRound(): boolean {
        return this.sinceTurned < signsConfig.turned.calmSeconds;
    }

    /** Forgets how they moved, as after a pause. */
    restart(): void {
        this.heading = undefined;
        this.moved = 0;
        this.ran = 0;
        this.stillFor = 0;
        this.runningFor = 0;
        this.sinceTurned = Number.POSITIVE_INFINITY;
    }

    /** Follows the body for a frame, and returns the signs it gave in it. */
    update({ deltaSeconds, moving, running, yaw }: Motion): Sign[] {
        const { turned, froze, ran, baselineSeconds } = signsConfig;
        const signs: Sign[] = [];
        const heading = this.heading ?? yaw;
        this.heading = heading + turnTo(heading, yaw) * dampFactor(1 / turned.easeSeconds, deltaSeconds);
        this.sinceTurned += deltaSeconds;
        if (turnBetween(this.heading, yaw) > turned.angle) {
            if (this.sinceTurned > turned.restSeconds) signs.push({ kind: 'turned', heldSeconds: 0 });
            this.sinceTurned = 0;
        }

        const follow = dampFactor(1 / baselineSeconds, deltaSeconds);
        this.moved += (Number(moving) - this.moved) * follow;
        this.ran += (Number(running) - this.ran) * follow;
        const stillBefore = this.stillFor;
        this.stillFor = moving ? 0 : stillBefore + deltaSeconds;
        if (stillBefore < froze.seconds && this.stillFor >= froze.seconds && this.walking)
            signs.push({ kind: 'froze', heldSeconds: this.stillFor });
        const runningBefore = this.runningFor;
        this.runningFor = running ? runningBefore + deltaSeconds : 0;
        if (runningBefore < ran.seconds && this.runningFor >= ran.seconds && this.ran <= ran.running)
            signs.push({ kind: 'ran', heldSeconds: this.runningFor });
        return signs;
    }
}
