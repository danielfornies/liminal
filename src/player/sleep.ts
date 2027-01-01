import { worldConfig } from '../design/worldConfig';
import { yawAlong } from '../shared/geometry';
import { clamp, smoothstep } from '../shared/math';
import type { Vec2, Vec3 } from '../types/geometry';
import type { Bed, PlacedSpawn, Stance } from '../types/world';
import { curveThrough, wander } from './motion';

/**
 * Where the eye is and where it looks: yaw 0 looks down -z, a pitch above 0 looks up, and a `roll` above 0 tips
 * the head to the left. A level head has no roll.
 */
export type EyePose = { position: Vec3; yaw: number; pitch: number; roll?: number };

/** A pose the eye has reached `at` seconds in. Two keys sharing one pose hold the eye still, breathing. */
type Key = { at: number; pose: EyePose };

/** How far open the eyes are, from 0 to 1, `[seconds, openness]`, eased in between. */
type EyeCurve = Vec2[];

/** A sound a scene of the eye asks for along the way: someone knocking at the door, or a door shutting behind them. */
export type SceneSound = 'knock' | 'doorShut';

/** A sound heard `at` seconds into a scene. */
type Cue = { at: number; sound: SceneSound };

/** The six ways the eye moves, each a curve through the keys: where it is, and how it is turned. */
type Channels = { x: Vec2[]; y: Vec2[]; z: Vec2[]; yaw: Vec2[]; pitch: Vec2[]; roll: Vec2[] };

/** The keys' poses as curves, each yaw turned the short way round from the one before. */
const channelsOf = (keys: readonly Key[]): Channels => {
    const channels: Channels = { x: [], y: [], z: [], yaw: [], pitch: [], roll: [] };
    let yaw = keys[0].pose.yaw;
    for (const { at, pose } of keys) {
        yaw += Math.atan2(Math.sin(pose.yaw - yaw), Math.cos(pose.yaw - yaw));
        channels.x.push([at, pose.position[0]]);
        channels.y.push([at, pose.position[1]]);
        channels.z.push([at, pose.position[2]]);
        channels.yaw.push([at, yaw]);
        channels.pitch.push([at, pose.pitch]);
        channels.roll.push([at, pose.roll ?? 0]);
    }
    return channels;
};

/** How the living body moves the eye about the curves: its breath, in metres, and how far the head wanders. */
const aliveness = { breath: 0.006, breathsPerSecond: 0.22, sway: 0.004, turn: 0.008, easeSeconds: 0.8 };

/**
 * A scripted move of the eye through poses, with the eyes opening or closing along the way: getting out of
 * bed, or into it. The eye flows through each pose rather than stopping at it, breathing and never quite still.
 * Only the eye moves; the player is handed the last pose once it is done.
 */
export class EyeSequence {
    private seconds = 0;
    /** How long it lasts, in seconds. */
    readonly length: number;
    private readonly channels: Channels;

    constructor(
        private readonly keys: readonly Key[],
        private readonly eyes: EyeCurve,
        private readonly cues: readonly Cue[] = [],
    ) {
        this.length = Math.max(keys[keys.length - 1].at, eyes[eyes.length - 1][0]);
        this.channels = channelsOf(keys);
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
        return clamp(curveThrough(this.eyes, this.seconds), 0, 1);
    }

    /** Where the eye is now, on its way through the poses, breathing and wandering a little between the ends. */
    get pose(): EyePose {
        const { seconds, channels } = this;
        if (this.done) return this.last;

        const along = (curve: Vec2[]) => curveThrough(curve, seconds);
        const { breath, breathsPerSecond, sway, turn, easeSeconds } = aliveness;
        const alive = smoothstep(0, easeSeconds, seconds) * smoothstep(0, easeSeconds, this.length - seconds);
        return {
            position: [
                along(channels.x) + wander(seconds, 1) * sway * alive,
                along(channels.y) + Math.sin(seconds * breathsPerSecond * 2 * Math.PI) * breath * alive,
                along(channels.z) + wander(seconds, 2) * sway * alive,
            ],
            yaw: along(channels.yaw) + wander(seconds, 3) * turn * alive,
            pitch: along(channels.pitch) + wander(seconds, 4) * turn * alive,
            roll: along(channels.roll) + wander(seconds, 5) * turn * alive,
        };
    }

    /** Where the eye ends. */
    get last(): EyePose {
        return this.keys[this.keys.length - 1].pose;
    }
}

/**
 * The poses of getting out of bed, from lying on the pillow to standing at `standing`: stretching, rising
 * onto an elbow towards the side the bed is left by, sitting up, swung round onto the edge with the head
 * hung, leaning forward over the knees, pushing up, and finding the balance standing.
 */
const bedside = ({ pillow, facing }: Bed, standing: PlacedSpawn) => {
    const forward: Vec2 = [-Math.sin(facing), -Math.cos(facing)];
    const right: Vec2 = [Math.cos(facing), -Math.sin(facing)];
    const satAt: Vec3 = [pillow[0] + forward[0] * 0.45, pillow[1] + 0.45, pillow[2] + forward[1] * 0.45];
    const out: Vec2 = [standing.position[0] - satAt[0], standing.position[1] - satAt[2]];
    const outward = Math.hypot(...out) || 1;
    const outwardUnit: Vec2 = [out[0] / outward, out[1] / outward];
    // Which way the bed is left: 1 to the right of where the feet point, -1 to the left.
    const side = out[0] * right[0] + out[1] * right[1] >= 0 ? 1 : -1;
    const outYaw = yawAlong(out);
    const edgeAt: Vec3 = [satAt[0] + out[0] * 0.6, standing.height + 1.12, satAt[2] + out[1] * 0.6];
    const along = (from: Vec3, metres: number, height: number): Vec3 => [
        from[0] + outwardUnit[0] * metres,
        height,
        from[2] + outwardUnit[1] * metres,
    ];
    const standingEye: Vec3 = [standing.position[0], standing.height + worldConfig.eyeHeight, standing.position[1]];
    // From the edge of the bed to where the feet stand: the head leans out over the knees, then on up.
    const reach = outward * 0.4;
    const leanOut = Math.min(0.24, reach * 0.6);
    return {
        lying: { position: pillow, yaw: facing, pitch: 1.3, roll: 0 },
        stretched: { position: [pillow[0], pillow[1] - 0.015, pillow[2]], yaw: facing, pitch: 1.4, roll: 0.03 * side },
        propped: {
            position: [
                pillow[0] + forward[0] * 0.12 + right[0] * side * 0.1,
                pillow[1] + 0.2,
                pillow[2] + forward[1] * 0.12 + right[1] * side * 0.1,
            ],
            yaw: facing - 0.25 * side,
            pitch: 0.55,
            roll: -0.22 * side,
        },
        sat: { position: satAt, yaw: facing, pitch: -0.12, roll: -0.03 * side },
        slumped: { position: [satAt[0], satAt[1] - 0.04, satAt[2]], yaw: facing, pitch: -0.3 },
        edge: { position: edgeAt, yaw: outYaw, pitch: -0.55, roll: 0.02 * side },
        edgeLooking: { position: [edgeAt[0], edgeAt[1] + 0.02, edgeAt[2]], yaw: outYaw, pitch: -0.2 },
        leaning: { position: along(edgeAt, leanOut, edgeAt[1] - 0.1), yaw: outYaw, pitch: -0.5 },
        pushing: {
            position: along(edgeAt, (leanOut + reach) / 2, standing.height + worldConfig.eyeHeight - 0.2),
            yaw: outYaw + Math.atan2(Math.sin(standing.yaw - outYaw), Math.cos(standing.yaw - outYaw)) * 0.4,
            pitch: -0.3,
            roll: -0.015 * side,
        },
        overshoot: {
            position: [standingEye[0], standingEye[1] + 0.012, standingEye[2]],
            yaw: standing.yaw,
            pitch: -0.1,
            roll: 0.012 * side,
        },
        stood: { position: standingEye, yaw: standing.yaw, pitch: -0.05 },
    } satisfies Record<string, EyePose>;
};

/** When someone knocks at the door of a sleeper `knocked` awake, and how long the eyes then stay shut. */
const knocking = { at: 0.8, shutSeconds: 2.4 };

/**
 * Waking in bed: the eyes open and blink, the sleeper stretches, rises onto an elbow and sits up, swings round
 * onto the edge of the bed with the head hung a moment, then leans forward, pushes up and stands at
 * `standing`, facing its way. One `knocked` awake first hears a knock at the door in the dark.
 */
export const wakingUp = (bed: Bed, standing: PlacedSpawn, knocked = false): EyeSequence => {
    const poses = bedside(bed, standing);
    const lead = knocked ? knocking.shutSeconds : 0;
    return new EyeSequence(
        [
            { at: 0, pose: poses.lying },
            { at: lead + 3, pose: poses.lying },
            { at: lead + 3.45, pose: poses.stretched },
            { at: lead + 3.9, pose: poses.lying },
            { at: lead + 4.6, pose: poses.propped },
            { at: lead + 5.3, pose: poses.sat },
            { at: lead + 5.7, pose: poses.slumped },
            { at: lead + 6.8, pose: poses.edge },
            { at: lead + 7.4, pose: poses.edge },
            { at: lead + 7.9, pose: poses.edgeLooking },
            { at: lead + 8.4, pose: poses.leaning },
            { at: lead + 8.95, pose: poses.pushing },
            { at: lead + 9.5, pose: poses.overshoot },
            { at: lead + 10, pose: poses.stood },
        ],
        // A heavy first parting, then two blinks as quick as waking ones are: a tenth of a second shut,
        // a quarter of one to open again. One more, slower, sitting on the edge of the bed.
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
            [lead + 7.1, 1],
            [lead + 7.22, 0],
            [lead + 7.3, 0],
            [lead + 7.6, 1],
        ],
        knocked ? [{ at: knocking.at, sound: 'knock' }] : [],
    );
};

/**
 * Going back to bed from wherever the eye is now: over to the bedside, turning to sit, lowering onto the edge,
 * lifting the legs in and lying back, and the eyes growing heavy until they close. It ends asleep, in the
 * dark for a while.
 */
export const fallingAsleep = (bed: Bed, standing: PlacedSpawn, from: EyePose): EyeSequence => {
    const poses = bedside(bed, standing);
    // Over to the bedside at an unhurried walk, turning to sit on the way, however far away the eye starts.
    const turned = { ...poses.stood, yaw: poses.edge.yaw, pitch: -0.15 };
    const away = Math.hypot(...from.position.map((value, axis) => value - turned.position[axis]));
    const turning = Math.abs(Math.atan2(Math.sin(turned.yaw - from.yaw), Math.cos(turned.yaw - from.yaw)));
    const t = Math.max(1.3, away / 1.2, turning / 1.6);
    return new EyeSequence(
        [
            { at: 0, pose: from },
            { at: t, pose: turned },
            { at: t + 0.55, pose: { ...poses.pushing, yaw: poses.edge.yaw } },
            { at: t + 1.15, pose: poses.edge },
            { at: t + 1.9, pose: poses.edgeLooking },
            { at: t + 2.9, pose: poses.sat },
            { at: t + 3.6, pose: poses.propped },
            { at: t + 4.4, pose: poses.lying },
            { at: t + 7.3, pose: poses.lying },
        ],
        // A quick blink while sitting down, then, lying back, the lids drooping, blinking shut and fluttering
        // open, each time a little less, until they close for good.
        [
            [0, 1],
            [t + 1.5, 1],
            [t + 1.6, 0],
            [t + 1.65, 0],
            [t + 1.9, 1],
            [t + 4, 1],
            [t + 4.8, 0.4],
            [t + 4.9, 0],
            [t + 4.96, 0],
            [t + 5.2, 0.45],
            [t + 5.5, 0.4],
            [t + 5.6, 0],
            [t + 5.66, 0],
            [t + 5.9, 0.22],
            [t + 6.2, 0.2],
            [t + 6.9, 0],
        ],
    );
};

/**
 * In out of the hallway into the dark house, at `inside`: the lids come down as the eye goes in, the door falls shut
 * behind, and they part again slowly, on a dark they have to get used to.
 */
export const comingIn = ({ position: [x, z], yaw }: Stance, floor = 0): EyeSequence => {
    const stood: EyePose = { position: [x, floor + worldConfig.eyeHeight, z], yaw, pitch: -0.04 };
    return new EyeSequence(
        [
            { at: 0, pose: stood },
            { at: 3.4, pose: stood },
        ],
        [
            [0, 0],
            [1.3, 0],
            [2, 0.3],
            [2.3, 0.34],
            [2.42, 0],
            [2.5, 0],
            [3.4, 1],
        ],
        [{ at: 0.35, sound: 'doorShut' }],
    );
};

/** Dropping off on their feet, or in a chair: the lids fall and flutter, the head sinks, and it is dark. */
export const noddingOff = (from: EyePose, floor = 0): EyeSequence => {
    const [x, y, z] = from.position;
    const sunk = (metres: number, pitch: number, roll: number): EyePose => ({
        position: [x, y - metres, z],
        yaw: from.yaw,
        pitch,
        roll,
    });
    // Someone already sitting or lying has less far to go.
    const drop = clamp(y - floor - 0.55, 0.05, 1.1);
    return new EyeSequence(
        [
            { at: 0, pose: from },
            { at: 1.2, pose: sunk(drop * 0.08, -0.35, 0.05) },
            { at: 2, pose: sunk(drop * 0.05, -0.12, 0) },
            { at: 3.4, pose: sunk(drop * 0.6, -0.5, 0.16) },
            { at: 4.4, pose: sunk(drop, -0.3, 0.5) },
            { at: 5.4, pose: sunk(drop, -0.3, 0.5) },
        ],
        [
            [0, 1],
            [0.9, 0.3],
            [1.3, 0.05],
            [1.7, 0.7],
            [2.1, 0.75],
            [2.9, 0.3],
            [3.5, 0],
            [5.4, 0],
        ],
    );
};

/** Fast asleep in `bed`, the eyes shut, for as long as the night takes to pass. */
export const asleep = ({ pillow, facing }: Bed): EyeSequence => {
    const lying: EyePose = { position: pillow, yaw: facing, pitch: 1.3, roll: 0 };
    return new EyeSequence(
        [
            { at: 0, pose: lying },
            { at: 3, pose: lying },
        ],
        [
            [0, 0],
            [3, 0],
        ],
    );
};

/**
 * Out of the front door into the morning, `door` its middle and the way out through it: the eye turns to the light and
 * goes on into it at an easy walk, slower the nearer it comes, for as long as the light takes to fill the view.
 */
export const goingOut = (from: EyePose, { position: [x, z], yaw }: Stance, floor = 0): EyeSequence => {
    const eyeHeight = floor + worldConfig.eyeHeight;
    const facing = from.yaw + Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
    const short = (metres: number): Vec3 => [x + Math.sin(yaw) * metres, eyeHeight, z + Math.cos(yaw) * metres];
    return new EyeSequence(
        [
            { at: 0, pose: from },
            { at: 1.6, pose: { position: short(0.42), yaw: facing, pitch: 0.02 } },
            { at: 3.6, pose: { position: short(0.24), yaw: facing, pitch: 0.06 } },
        ],
        [
            [0, 1],
            [3.6, 1],
        ],
    );
};

/** The eyes of someone awake at `pose` falling shut, or, `parting`, opening on it: how someone is brought away from a place unseen. */
export const lidsMoving = (pose: EyePose, parting: boolean): EyeSequence =>
    new EyeSequence(
        [
            { at: 0, pose },
            { at: 0.5, pose },
        ],
        parting
            ? [
                  [0, 0],
                  [0.35, 0],
                  [1.2, 1],
              ]
            : [
                  [0, 1],
                  [0.45, 0],
              ],
    );

/** The eyes shut at a stroke, and kept shut for `seconds`. */
export const allDark = (pose: EyePose, seconds: number): EyeSequence =>
    new EyeSequence(
        [
            { at: 0, pose },
            { at: seconds, pose },
        ],
        [
            [0, 0],
            [seconds, 0],
        ],
    );

/** Seconds in the dark while someone is dragged off, before their eyes open. */
export const draggedSeconds = 4.6;

/**
 * Coming round on the floor at `feet` after being dragged there in the dark: on one side, the eyes parting on a tilted
 * floor and falling shut again, then up on the hands, onto the knees, and standing, facing `yaw`. The dark lasts `lead`
 * seconds.
 */
export const comingRound = (feet: Vec3, yaw: number, lead: number = draggedSeconds): EyeSequence => {
    const [x, y, z] = feet;
    const forward: Vec2 = [-Math.sin(yaw), -Math.cos(yaw)];
    const pose = (height: number, ahead: number, pitch: number, roll: number, turned = 0): EyePose => ({
        position: [x + forward[0] * ahead, y + height, z + forward[1] * ahead],
        yaw: yaw + turned,
        pitch,
        roll,
    });
    const lying = pose(0.17, -0.12, 0.05, 1.25, 0.35);
    return new EyeSequence(
        [
            { at: 0, pose: lying },
            { at: lead + 2.7, pose: lying },
            { at: lead + 3.6, pose: pose(0.3, -0.1, -0.15, 0.9, 0.25) },
            { at: lead + 4.6, pose: pose(0.52, 0.05, -0.75, 0.22, 0.08) },
            { at: lead + 5.6, pose: pose(0.55, 0.06, -0.9, 0.1) },
            { at: lead + 6.5, pose: pose(0.95, -0.02, -0.25, -0.08, -0.12) },
            { at: lead + 7.2, pose: pose(1, 0, -0.3, -0.04) },
            { at: lead + 8.3, pose: pose(worldConfig.eyeHeight - 0.05, 0.05, -0.22, 0.05) },
            { at: lead + 9.1, pose: pose(worldConfig.eyeHeight, 0, -0.05, 0) },
        ],
        [
            [0, 0],
            [lead, 0],
            [lead + 0.9, 0.3],
            [lead + 1.2, 0.26],
            [lead + 1.4, 0],
            [lead + 1.7, 0],
            [lead + 2.3, 0.7],
            [lead + 2.9, 0.75],
            [lead + 3.05, 0],
            [lead + 3.15, 0],
            [lead + 3.6, 1],
            [lead + 5, 1],
            [lead + 5.12, 0],
            [lead + 5.25, 0],
            [lead + 5.6, 1],
        ],
    );
};
