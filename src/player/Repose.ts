import { worldConfig } from '../design/worldConfig';
import { clamp, lerp, smoothFraction } from '../shared/math';
import type { Vec3 } from '../types/geometry';
import type { Rest, RestKind } from '../world/restingPlaces';
import type { EyePose } from './sleep';

/** Seconds to settle into each kind of rest, and to get up out of it. */
const timing: Record<RestKind, { settle: number; rise: number }> = {
    sit: { settle: 1.1, rise: 0.95 },
    recline: { settle: 1.5, rise: 1.3 },
    lean: { settle: 0.8, rise: 0.6 },
};

/** How far the head dips forward on the way down or up, at the middle of the motion. */
const bow: Record<RestKind, number> = { sit: 0.14, recline: 0.1, lean: 0.06 };

/** The short way round from one angle to another. */
const angleBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The eye `t` of the way from `from` to `to`, dipping forward by `dip` along `yaw` in the middle. */
const between = (from: Vec3, to: Vec3, t: number, yaw: number, dip: number): Vec3 => {
    const arc = Math.sin(t * Math.PI) * dip;
    return [
        lerp(from[0], to[0], t) - Math.sin(yaw) * arc,
        lerp(from[1], to[1], t) - arc * 0.5,
        lerp(from[2], to[2], t) - Math.cos(yaw) * arc,
    ];
};

/**
 * Sitting down, lying back or leaning on a rail, and getting up again: the eye eases from where the player
 * stood into the rest, stays there breathing slowly while they look about as far as the body lets them,
 * and on {@link rise} eases back up onto their feet. Only the eye moves; the player is handed the standing
 * pose once it is done.
 */
export class Repose {
    private seconds = 0;
    /** Where the head is turned, from the way the body faces. */
    private turned = 0;
    private gazePitch: number;
    private risingFrom?: { at: number; pose: EyePose };

    constructor(
        private readonly start: EyePose,
        readonly rest: Rest,
    ) {
        this.gazePitch = rest.pitch;
    }

    /** Whether the body has settled into the rest, so that moving would mean getting up. */
    get settled(): boolean {
        return !this.risingFrom && this.seconds >= timing[this.rest.kind].settle;
    }

    get rising(): boolean {
        return !!this.risingFrom;
    }

    /** Whether the player is back on their feet. */
    get done(): boolean {
        return !!this.risingFrom && this.seconds - this.risingFrom.at >= timing[this.rest.kind].rise;
    }

    /** Seconds spent settled in the rest so far. */
    get restedSeconds(): number {
        return this.risingFrom ? 0 : Math.max(0, this.seconds - timing[this.rest.kind].settle);
    }

    /** Turns the head by `yaw` and tilts it by `pitch` radians, as far as the body lets it. */
    look(yaw: number, pitch: number): void {
        if (this.risingFrom) return;

        this.turned = clamp(this.turned + yaw, -this.rest.turn, this.rest.turn);
        this.gazePitch = clamp(this.gazePitch + pitch, ...this.rest.pitchRange);
    }

    advance(deltaSeconds: number): void {
        this.seconds += deltaSeconds;
    }

    /** Starts getting up, from wherever the eye is now. */
    rise(): void {
        if (this.risingFrom) return;

        this.risingFrom = { at: this.seconds, pose: this.pose };
    }

    /** Where the eye is now. */
    get pose(): EyePose {
        const { rest, start } = this;
        if (this.risingFrom) {
            const { at, pose } = this.risingFrom;
            const t = smoothFraction(Math.min(1, (this.seconds - at) / timing[rest.kind].rise));
            const standing = this.standing;
            return {
                position: between(pose.position, standing.position, t, pose.yaw, bow[rest.kind]),
                yaw: pose.yaw,
                pitch: lerp(pose.pitch, standing.pitch, t),
            };
        }
        const t = smoothFraction(Math.min(1, this.seconds / timing[rest.kind].settle));
        const yaw = rest.yaw + this.turned;
        const position = between(start.position, rest.eye, t, rest.yaw, bow[rest.kind]);
        position[1] += this.breath * t;
        return {
            position,
            yaw: start.yaw + angleBetween(start.yaw, yaw) * t,
            pitch: lerp(start.pitch, this.gazePitch, t),
        };
    }

    /** Where the player stands, and looks, once up: the way the head was last turned, the gaze levelled a little. */
    get standing(): EyePose {
        const [x, feet, z] = this.rest.standing;
        const from = this.risingFrom?.pose ?? { yaw: this.rest.yaw + this.turned, pitch: this.gazePitch };
        return {
            position: [x, feet + worldConfig.eyeHeight, z],
            yaw: from.yaw,
            pitch: clamp(from.pitch, -0.6, 0.6),
        };
    }

    /** A slow rise and fall of the chest, deeper lying back. */
    private get breath(): number {
        const depth = this.rest.kind === 'recline' ? 0.007 : 0.005;
        return Math.sin(this.seconds * 1.3) * depth;
    }
}
