import { worldConfig } from '../design/worldConfig';
import { lerp, smoothFraction } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Bed, Spawn } from '../types/world';

/** Where the eye is and where it looks: yaw 0 looks down -z, a pitch above 0 looks up. */
export type EyePose = { position: Vec3; yaw: number; pitch: number };

type Key = { at: number; pose: EyePose };

/** Seconds into waking at which each thing has happened. */
const timing = {
    /** How far open the eyes are, from 0 to 1: shut, half open, a blink, then open for good. */
    eyes: [
        [0, 0],
        [0.8, 0],
        [1.9, 0.55],
        [2.2, 0.08],
        [3.1, 1],
    ] as Vec2[],
    /** Still lying, looking at the ceiling. */
    lie: 3.3,
    /** Sitting up against the pillows. */
    sit: 4.8,
    /** Sitting on the edge of the bed, feet on the floor. */
    edge: 6,
    /** Standing beside the bed, facing the door. */
    stand: 7.2,
};

/** Unit vector along the floor that yaw looks along. */
const along = (yaw: number): Vec2 => [-Math.sin(yaw), -Math.cos(yaw)];

const yawAlong = ([dx, dz]: Vec2): number => Math.atan2(-dx, -dz);

/** `from` turned towards `to` by `t`, the short way round. */
const turn = (from: number, to: number, t: number): number => {
    const difference = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return from + difference * t;
};

/** Where the eye is at each beat of getting up, from the pillow to standing at the spawn. */
const keysOf = ({ pillow, facing }: Bed, standing: Spawn): Key[] => {
    const forward = along(facing);
    const lying: EyePose = { position: pillow, yaw: facing, pitch: 1.3 };
    const sat: Vec3 = [pillow[0] + forward[0] * 0.45, pillow[1] + 0.45, pillow[2] + forward[1] * 0.45];
    const out: Vec2 = [standing.position[0] - sat[0], standing.position[1] - sat[2]];
    const edge: Vec3 = [sat[0] + out[0] * 0.6, 1.12, sat[2] + out[1] * 0.6];
    return [
        { at: 0, pose: lying },
        { at: timing.lie, pose: lying },
        { at: timing.sit, pose: { position: sat, yaw: facing, pitch: -0.12 } },
        { at: timing.edge, pose: { position: edge, yaw: yawAlong(out), pitch: -0.35 } },
        {
            at: timing.stand,
            pose: {
                position: [standing.position[0], worldConfig.eyeHeight, standing.position[1]],
                yaw: standing.yaw,
                pitch: -0.05,
            },
        },
    ];
};

/**
 * Waking in bed at the start of a game: the eyes open, blink, and the sleeper sits up, swings round onto
 * the edge of the bed and stands, facing the door. Only the eye moves; the player is handed the last pose
 * once it is done.
 */
export class WakeUp {
    private seconds = 0;
    private readonly keys: Key[];

    constructor(bed: Bed, standing: Spawn) {
        this.keys = keysOf(bed, standing);
    }

    advance(deltaSeconds: number): void {
        this.seconds = Math.min(this.seconds + deltaSeconds, timing.stand);
    }

    get done(): boolean {
        return this.seconds >= timing.stand;
    }

    /** How far open the eyes are, from 0 (shut) to 1. */
    get eyesOpen(): number {
        const { eyes } = timing;
        const next = eyes.findIndex(([at]) => at > this.seconds);
        if (next === -1) return 1;
        if (next === 0) return eyes[0][1];

        const [[from, a], [to, b]] = [eyes[next - 1], eyes[next]];
        return lerp(a, b, smoothFraction((this.seconds - from) / (to - from)));
    }

    /** Where the eye is now, eased between the beats, breathing slowly while it lies still. */
    get pose(): EyePose {
        const { keys, seconds } = this;
        const next = keys.findIndex((key) => key.at > seconds);
        if (next === -1) return this.standing;

        const [from, to] = [keys[Math.max(0, next - 1)], keys[next]];
        const t = smoothFraction((seconds - from.at) / (to.at - from.at));
        const breath = seconds < timing.lie ? Math.sin(seconds * 1.4) * 0.006 : 0;
        const position = from.pose.position.map((value, axis) => lerp(value, to.pose.position[axis], t)) as Vec3;
        position[1] += breath;
        return {
            position,
            yaw: turn(from.pose.yaw, to.pose.yaw, t),
            pitch: lerp(from.pose.pitch, to.pose.pitch, t),
        };
    }

    /** Where the player stands, and looks, when waking is done. */
    get standing(): EyePose {
        return this.keys[this.keys.length - 1].pose;
    }
}
