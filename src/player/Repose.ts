import { worldConfig } from '../design/worldConfig';
import { clamp, dampFactor, lerp, smoothFraction, turnTo } from '../shared/math';
import type { Vec2 } from '../types/geometry';
import type { Rest, RestKind } from '../world/restingPlaces';
import { curveThrough, wander } from './motion';
import { bentTo } from './neck';
import type { EyePose } from './sleep';

/** Seconds to settle into each kind of rest, and to get up out of it. */
const timing: Record<RestKind, { settle: number; rise: number }> = {
    sit: { settle: 1.35, rise: 1.2 },
    recline: { settle: 1.8, rise: 1.5 },
    lie: { settle: 2.4, rise: 1.9 },
    lean: { settle: 0.95, rise: 0.75 },
    hold: { settle: 1.6, rise: 1 },
};

/**
 * How each kind of rest moves the body. `bow` is how far the head leans forward over the knees on the way
 * down and on the way up, in metres; `give`, how far past the seat it sinks as the cushion takes the weight,
 * as a share of the drop; `nod`, how far the gaze drops while bowing, in radians.
 */
const bodily: Record<RestKind, { bow: number; rising: number; give: number; nod: number }> = {
    sit: { bow: 0.16, rising: 0.22, give: 0.05, nod: 0.22 },
    recline: { bow: 0.1, rising: 0.16, give: 0.04, nod: 0.15 },
    lie: { bow: 0.12, rising: 0.16, give: 0.05, nod: 0.2 },
    lean: { bow: 0.06, rising: 0.04, give: 0.02, nod: 0.08 },
    hold: { bow: 0.02, rising: 0, give: 0, nod: 0.1 },
};

/**
 * The shape of each motion over its fraction from 0 to 1, as `[fraction, share]` keys. Settling, the body
 * turns and steps first, bows, then drops late and sinks a little into the seat; rising, it leans forward
 * and pushes down first, then rises, a little past upright before it finds its balance.
 */
const shapes = {
    settle: {
        across: [
            [0, 0],
            [0.55, 0.88],
            [0.85, 1],
        ],
        turn: [
            [0, 0],
            [0.45, 0.85],
            [0.75, 1],
        ],
        down: [
            [0, 0],
            [0.3, 0.1],
            [0.78, 1],
            [1, 1],
        ],
        bow: [
            [0, 0],
            [0.5, 1],
            [0.82, 0.25],
            [1, 0],
        ],
        give: [
            [0, 0],
            [0.65, 0],
            [0.8, 1],
            [1, 0],
        ],
        gaze: [
            [0, 0],
            [0.7, 0.6],
            [1, 1],
        ],
    },
    rise: {
        across: [
            [0, 0],
            [0.25, 0.1],
            [0.7, 0.85],
            [0.95, 1],
        ],
        up: [
            [0, 0],
            [0.22, -0.04],
            [0.8, 1.02],
            [1, 1],
        ],
        bow: [
            [0, 0],
            [0.35, 1],
            [0.75, 0.3],
            [1, 0],
        ],
        gaze: [
            [0, 0],
            [0.35, 0.1],
            [1, 1],
        ],
    },
} as const satisfies Record<string, Record<string, Vec2[]>>;

/**
 * How heavy the head is in each kind of rest: the share it turns of what is asked of it, and how quickly it comes round to where
 * the player turns it, as a share of the way a second. Lying down it hardly lifts from the pillow.
 */
const headed: Record<RestKind, { share: number; follows: number }> = {
    sit: { share: 0.75, follows: 10 },
    recline: { share: 0.65, follows: 7 },
    lie: { share: 0.55, follows: 5 },
    lean: { share: 1, follows: 14 },
    hold: { share: 1, follows: 14 },
};

/** How the head, settled, is never quite still: how far it sways in metres and turns in radians. */
const settledSway = { sway: 0.004, turn: 0.006, inSeconds: 4 };

/**
 * Sitting down, lying back, leaning on a rail or taking a hand held out, and getting up again: the body turns, bows and sinks into
 * the rest (`shapes`), stays there breathing, never quite still, while they look about as far as the body
 * lets them, and on {@link rise} leans forward and pushes back up onto their feet. Only the eye moves; the
 * player is handed the standing pose once it is done.
 */
export class Repose {
    private seconds = 0;
    /** Where the head is turned, from the way the body faces, and how it is tilted. */
    private turned = 0;
    private gazePitch: number;
    /** Where the player has turned and tilted it to, for it to come round to. */
    private wanted: { turned: number; pitch: number };
    private risingFrom?: { at: number; pose: EyePose };

    constructor(
        private readonly start: EyePose,
        readonly rest: Rest,
    ) {
        this.gazePitch = rest.pitch;
        this.wanted = { turned: 0, pitch: rest.pitch };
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

    /** Asks the head to turn by `yaw` and tilt by `pitch` radians. It comes round to it as it is heavy (`headed`), as far as the body lets it. */
    look(yaw: number, pitch: number): void {
        if (this.risingFrom) return;

        const { kind, turn, pitchRange } = this.rest;
        const { share } = headed[kind];
        this.wanted = {
            turned: bentTo(this.wanted.turned, yaw * share, [-turn, turn]),
            pitch: bentTo(this.wanted.pitch, pitch * share, pitchRange),
        };
    }

    advance(deltaSeconds: number): void {
        this.seconds += deltaSeconds;
        if (this.risingFrom) return;

        const ease = dampFactor(headed[this.rest.kind].follows, deltaSeconds);
        this.turned = lerp(this.turned, this.wanted.turned, ease);
        this.gazePitch = lerp(this.gazePitch, this.wanted.pitch, ease);
    }

    /** Starts getting up, from wherever the eye is now. */
    rise(): void {
        if (this.risingFrom) return;

        this.risingFrom = { at: this.seconds, pose: this.pose };
    }

    /** Where the eye is now. */
    get pose(): EyePose {
        const { rest, start } = this;
        const { bow, rising, give, nod } = bodily[rest.kind];
        const forward: Vec2 = [-Math.sin(rest.yaw), -Math.cos(rest.yaw)];
        if (this.risingFrom) {
            const { at, pose } = this.risingFrom;
            const t = Math.min(1, (this.seconds - at) / timing[rest.kind].rise);
            const { across, up, bow: bowing, gaze } = shapes.rise;
            const standing = this.standing;
            const h = curveThrough(across, t);
            const lean = curveThrough(bowing, t) * rising;
            const quiet = 1 - smoothFraction(t);
            return {
                position: [
                    lerp(pose.position[0], standing.position[0], h) + forward[0] * lean,
                    lerp(pose.position[1], standing.position[1], curveThrough(up, t)) - lean * 0.3,
                    lerp(pose.position[2], standing.position[2], h) + forward[1] * lean,
                ],
                yaw: pose.yaw,
                pitch: lerp(pose.pitch, standing.pitch, curveThrough(gaze, t)) - curveThrough(bowing, t) * nod,
                roll: (pose.roll ?? 0) * quiet,
            };
        }
        const t = Math.min(1, this.seconds / timing[rest.kind].settle);
        const { across, turn, down, bow: bowing, give: sinking, gaze } = shapes.settle;
        const h = curveThrough(across, t);
        const lean = curveThrough(bowing, t) * bow;
        const drop = start.position[1] - rest.eye[1];
        const turning = turnTo(start.yaw, rest.yaw + this.turned);
        const sway = this.sway;
        return {
            position: [
                lerp(start.position[0], rest.eye[0], h) + forward[0] * lean + sway.x,
                lerp(start.position[1], rest.eye[1], curveThrough(down, t)) -
                    lean * 0.3 -
                    curveThrough(sinking, t) * give * drop +
                    this.breath * smoothFraction(t),
                lerp(start.position[2], rest.eye[2], h) + forward[1] * lean + sway.z,
            ],
            yaw: start.yaw + turning * curveThrough(turn, t) + sway.yaw,
            pitch:
                lerp(start.pitch, this.gazePitch, curveThrough(gaze, t)) - curveThrough(bowing, t) * nod + sway.pitch,
            // Turning to sit, the head tips a little into the turn, and comes level as the body settles.
            roll: (start.roll ?? 0) * (1 - h) + Math.sign(turning) * 0.04 * Math.sin(Math.PI * curveThrough(turn, t)),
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
        const depth = this.rest.kind === 'recline' || this.rest.kind === 'lie' ? 0.007 : 0.005;
        return Math.sin(this.seconds * 1.3) * depth;
    }

    /** How far the settled head has wandered, along `x` and `z` and in its turn and tilt, growing over the first seconds at rest. */
    private get sway(): { x: number; z: number; yaw: number; pitch: number } {
        const { sway, turn, inSeconds } = settledSway;
        const seconds = this.restedSeconds;
        const grown = smoothFraction(Math.min(1, seconds / inSeconds));
        return {
            x: wander(seconds, 1) * sway * grown,
            z: wander(seconds, 2) * sway * grown,
            yaw: wander(seconds, 3) * turn * grown,
            pitch: wander(seconds, 4) * turn * grown,
        };
    }
}
