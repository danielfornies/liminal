import { worldConfig } from '../design/worldConfig';
import { lerp, smoothFraction } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Bed, Spawn } from '../types/world';

/** Where the eye is and where it looks: yaw 0 looks down -z, a pitch above 0 looks up. */
export type EyePose = { position: Vec3; yaw: number; pitch: number };

/** A pose the eye has reached `at` seconds in. Two keys sharing one pose hold the eye still, breathing. */
type Key = { at: number; pose: EyePose };

/** How far open the eyes are, from 0 to 1, `[seconds, openness]`, eased in between. */
type EyeCurve = Vec2[];

/** A sound a scene of the eye asks for along the way: someone knocking at the bedroom door. */
export type SceneSound = 'knock';

/** A sound heard `at` seconds into a scene. */
type Cue = { at: number; sound: SceneSound };

/** `from` turned towards `to` by `t`, the short way round. */
const turn = (from: number, to: number, t: number): number => {
    const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return from + difference * t;
};

/** Where along a list of `[seconds, …]` entries the time falls: the entry before it and the one after. */
const between = <T>(entries: readonly T[], at: (entry: T) => number, seconds: number): [T, T, number] => {
    const next = entries.findIndex((entry) => at(entry) > seconds);
    if (next === -1) return [entries[entries.length - 1], entries[entries.length - 1], 0];
    if (next === 0) return [entries[0], entries[0], 0];

    const [from, to] = [entries[next - 1], entries[next]];
    return [from, to, smoothFraction((seconds - at(from)) / (at(to) - at(from)))];
};

/**
 * A scripted move of the eye, from one pose to the next, with the eyes opening or closing along the way:
 * getting out of bed, or into it. Only the eye moves; the player is handed the last pose once it is done.
 */
export class EyeSequence {
    private seconds = 0;
    private readonly length: number;

    constructor(
        private readonly keys: readonly Key[],
        private readonly eyes: EyeCurve,
        private readonly cues: readonly Cue[] = [],
    ) {
        this.length = Math.max(keys[keys.length - 1].at, eyes[eyes.length - 1][0]);
    }

    /** Moves the scene on, and returns the sounds whose moment it passed. */
    advance(deltaSeconds: number): SceneSound[] {
        const before = this.seconds;
        this.seconds = Math.min(this.seconds + deltaSeconds, this.length);
        return this.cues.filter(({ at }) => at >= before && at < this.seconds).map(({ sound }) => sound);
    }

    get done(): boolean {
        return this.seconds >= this.length;
    }

    /** How far open the eyes are, from 0 (shut) to 1. */
    get eyesOpen(): number {
        const [[, from], [, to], t] = between(this.eyes, ([at]) => at, this.seconds);
        return lerp(from, to, t);
    }

    /** Where the eye is now, eased between the keys, breathing slowly while it lies still. */
    get pose(): EyePose {
        const [from, to, t] = between(this.keys, (key) => key.at, this.seconds);
        const position = from.pose.position.map((value, axis) => lerp(value, to.pose.position[axis], t)) as Vec3;
        if (from.pose === to.pose && !this.done) position[1] += Math.sin(this.seconds * 1.4) * 0.006;
        return {
            position,
            yaw: turn(from.pose.yaw, to.pose.yaw, t),
            pitch: lerp(from.pose.pitch, to.pose.pitch, t),
        };
    }

    /** Where the eye ends. */
    get last(): EyePose {
        return this.keys[this.keys.length - 1].pose;
    }
}

const yawAlong = ([dx, dz]: Vec2): number => Math.atan2(-dx, -dz);

/** The poses of getting out of bed: lying on the pillow, sitting up, on the edge, standing at `standing`. */
const bedside = ({ pillow, facing }: Bed, standing: Spawn) => {
    const forward: Vec2 = [-Math.sin(facing), -Math.cos(facing)];
    const lying: EyePose = { position: pillow, yaw: facing, pitch: 1.3 };
    const satAt: Vec3 = [pillow[0] + forward[0] * 0.45, pillow[1] + 0.45, pillow[2] + forward[1] * 0.45];
    const out: Vec2 = [standing.position[0] - satAt[0], standing.position[1] - satAt[2]];
    return {
        lying,
        sat: { position: satAt, yaw: facing, pitch: -0.12 },
        edge: { position: [satAt[0] + out[0] * 0.6, 1.12, satAt[2] + out[1] * 0.6], yaw: yawAlong(out), pitch: -0.35 },
        stood: {
            position: [standing.position[0], worldConfig.eyeHeight, standing.position[1]],
            yaw: standing.yaw,
            pitch: -0.05,
        },
    } satisfies Record<string, EyePose>;
};

/** When someone knocks at the door of a sleeper `knocked` awake, and how long the eyes then stay shut. */
const knocking = { at: 0.8, shutSeconds: 2.4 };

/**
 * Waking in bed: the eyes open and blink, and the sleeper sits up, swings round onto the edge of the bed
 * and stands at `standing`, facing its way. One `knocked` awake first hears a knock at the door in the dark.
 */
export const wakingUp = (bed: Bed, standing: Spawn, knocked = false): EyeSequence => {
    const { lying, sat, edge, stood } = bedside(bed, standing);
    const lead = knocked ? knocking.shutSeconds : 0;
    return new EyeSequence(
        [
            { at: 0, pose: lying },
            { at: lead + 3.3, pose: lying },
            { at: lead + 4.8, pose: sat },
            { at: lead + 6, pose: edge },
            { at: lead + 7.2, pose: stood },
        ],
        // A heavy first parting, then two blinks as quick as waking ones are: a tenth of a second shut,
        // a quarter of one to open again.
        [
            [0, 0],
            [lead + 0.7, 0],
            [lead + 1.15, 0.3],
            [lead + 1.4, 0.36],
            [lead + 1.5, 0],
            [lead + 1.56, 0],
            [lead + 1.82, 0.72],
            [lead + 2.3, 0.78],
            [lead + 2.4, 0],
            [lead + 2.45, 0],
            [lead + 2.75, 1],
        ],
        knocked ? [{ at: knocking.at, sound: 'knock' }] : [],
    );
};

/**
 * Going back to bed from wherever the eye is now: over to the bedside, down onto the edge, lying back, and
 * the eyes growing heavy until they close. It ends asleep, in the dark for a while.
 */
export const fallingAsleep = (bed: Bed, standing: Spawn, from: EyePose): EyeSequence => {
    const { lying, sat, edge, stood } = bedside(bed, standing);
    // Over to the bedside at an unhurried walk and turn, however far away the eye starts.
    const away = Math.hypot(...from.position.map((value, axis) => value - stood.position[axis]));
    const turning = Math.abs(turn(0, stood.yaw - from.yaw, 1));
    const t = Math.max(1.3, away / 1.2, turning / 1.6);
    return new EyeSequence(
        [
            { at: 0, pose: from },
            { at: t, pose: stood },
            { at: t + 1.2, pose: edge },
            { at: t + 2.5, pose: sat },
            { at: t + 3.9, pose: lying },
            { at: t + 6.7, pose: lying },
        ],
        // A quick blink while sitting down, then, lying back, the lids drooping, blinking shut and fluttering
        // open, each time a little less, until they close for good.
        [
            [0, 1],
            [t + 1.5, 1],
            [t + 1.6, 0],
            [t + 1.65, 0],
            [t + 1.9, 1],
            [t + 3.4, 1],
            [t + 4.2, 0.4],
            [t + 4.3, 0],
            [t + 4.36, 0],
            [t + 4.6, 0.45],
            [t + 4.9, 0.4],
            [t + 5, 0],
            [t + 5.06, 0],
            [t + 5.3, 0.22],
            [t + 5.6, 0.2],
            [t + 6.3, 0],
        ],
    );
};
