import { clamp, smoothstep } from '../shared/math';
import type { Vec2 } from '../types/geometry';
import { curveThrough } from './motion';

/**
 * How sleep comes over someone home from the dream, in seconds since they came in. For a while they are only up late;
 * then the lids sink and shut now and then, sooner and for longer each time, until there is no keeping them open.
 */
export const drowsyConfig = {
    comesOver: 18,
    asleepBy: 125,
    /** How far open the eyes still go at the very end, and how quiet the house has become by then. */
    heaviest: 0.42,
    quietest: 0.25,
    /** Seconds from one blink to the next, and how long one keeps the eyes shut, as it begins and at the end. */
    between: [9, 3.2],
    shut: [0.05, 0.75],
} as const;

const { comesOver, asleepBy, heaviest, quietest, between, shut } = drowsyConfig;

const mixed = ([from, to]: readonly [number, number], t: number): number => from + (to - from) * t;

/** How far gone someone is, from 0 (awake) to 1 (asleep). */
const depthAt = (seconds: number): number => smoothstep(comesOver, asleepBy, seconds);

/** How far open the lids are between blinks. */
const hangAt = (seconds: number): number => mixed([1, heaviest], depthAt(seconds));

/** How far open the eyes are all the way to sleep, `[seconds, openness]`: the lids sinking, and every blink. */
const lids: readonly Vec2[] = (() => {
    const curve: Vec2[] = [
        [0, 1],
        [comesOver, 1],
    ];
    for (let at = comesOver + 2; at < asleepBy - 2; ) {
        const depth = depthAt(at);
        const falls = mixed([0.16, 0.6], depth);
        const rises = mixed([0.35, 1.1], depth);
        const reopens = at + falls + mixed(shut, depth);
        curve.push([at, hangAt(at)], [at + falls, 0], [reopens, 0], [reopens + rises, hangAt(reopens + rises)]);
        at = reopens + rises + mixed(between, depth);
    }
    return curve;
})();

/** Someone up late in their own house, ever nearer to sleep. */
export class Drowsiness {
    private seconds = 0;

    update(deltaSeconds: number): void {
        this.seconds += deltaSeconds;
    }

    /** Rested: as wide awake as anyone. */
    reset(): void {
        this.seconds = 0;
    }

    /** How far open the eyes are, from 0 to 1. */
    get eyesOpen(): number {
        return clamp(curveThrough(lids, this.seconds), 0, 1);
    }

    /** How far open they are between one blink and the next. */
    get lidsHang(): number {
        return hangAt(this.seconds);
    }

    /** How much is still heard of the house, from 1. */
    get heard(): number {
        return mixed([1, quietest], depthAt(this.seconds));
    }

    /** Whether there is no staying up any longer, in bed or out of it. */
    get isAsleep(): boolean {
        return this.seconds >= asleepBy;
    }
}
