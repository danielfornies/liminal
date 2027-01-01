import type { Vec2, Vec3 } from '../types/geometry';
import type { Drive, DriveKind, GivesWay } from '../types/machinery';
import { times } from './vectors';

/** The order the shaders know the drives by. */
export const driveKinds = [
    'turn',
    'rock',
    'slide',
    'slam',
    'convey',
    'piston',
    'rod',
    'arm',
    'labour',
    'strung',
    'hawser',
    'float',
    'torn',
    'felled',
    'adrift',
] as const satisfies readonly DriveKind[];

/** Numbers a corner carries to be driven: the pivot, the kind and phase, then the axis or the travel, and the rate. */
export const driveStride = 8;

/** A crank's rod is this many times as long as the crank. */
export const rodRatio = 4;

/** The rod's length, pin to pin, on a crank of `radius`. */
export const rodLength = (radius: number): number => radius * rodRatio;

/** Heights of a robot arm's joints at a scale of 1, in metres over the floor, and of the tip of its tool. */
export const armJoints = { shoulder: 0.8, elbow: 2.1, wrist: 3.2, tip: 3.9 } as const;

/** How far each joint of a robot's arm goes from straight up, least and most, in radians, and its turntable each way. */
export const armReach = {
    turntable: [-1.25, 1.25],
    shoulder: [-0.7, 0.75],
    elbow: [0.3, 1.7],
    wrist: [-0.9, 0.9],
} as const;

/** When in its turn a press falls, lands, lifts and is back up: see `slam`. */
export const slamBeat = { falls: 0.45, lands: 0.52, lifts: 0.64, returned: 0.94 } as const;

/**
 * How a labouring ram goes: it is hauled up from `starts` to `held` in so many `hitches`, each as deep as it can be
 * without the ram slipping back, strains there, and is let go at `drops`, to land as its turn ends.
 */
export const labourBeat = { starts: 0.1, held: 0.74, drops: 0.9, hitches: 7 } as const;

/**
 * How a slung cable moves. The wind leans it by its speed squared times `drag`, to `steepest` radians at most, and buffets
 * it by a share of that; in still air it stirs by `draught`. A blow throws it `jolt` radians out and it dies away,
 * `fades` a second, trembling at `trembles` radians a second. A `hawser` goes `hawserGive` as far in all of it.
 */
export const strungConfig = {
    drag: 0.012,
    steepest: 0.75,
    buffet: 0.4,
    draught: 0.018,
    jolt: 0.3,
    fades: 2.6,
    trembles: 27,
    hawserGive: 0.5,
} as const;

/**
 * How a thing afloat goes in one turn: it `bobs` and `tips` so many times, up and down by `lift` metres and over by `tilt`
 * radians, and turns by `sway` radians each way. With less than `grounds` metres left under it, it does less and less of that.
 *
 * It goes round rather than to and fro, down one side with the current and back up the other in the slack, `wide` as far across
 * as along, and `hurries` on the way down. One whose way is longer than `spins` metres turns right round with it. While the sea goes
 * out by a door, or comes in by one, it leans up to `drawn` metres that way. What of it lies no more than `thin` metres
 * over the water stays on top of it.
 */
export const floatConfig = {
    bobs: 9,
    lift: 0.014,
    tips: 7,
    tilt: 0.045,
    sway: 0.4,
    grounds: 0.06,
    wide: 0.36,
    hurries: 0.45,
    spins: [0.3, 0.7],
    drawn: 0.28,
    thin: 0.02,
} as const;

/** How far what gives way before the great wave goes while anyone can see it, in metres (`design/shoreGives.ts`). */
const givesReach = { torn: 90, felled: 0, adrift: 170 } as const satisfies Record<GivesWay['kind'], number>;

/** A drive's pivot and its axis or travel, scaled by whatever else its kind says; `yaw` is the way an arm's frame faces. */
const vectorsOf = (drive: Drive, yaw: number): [Vec3, Vec3] => {
    switch (drive.kind) {
        case 'turn':
            return [drive.pivot, drive.axis];
        case 'rock':
            return [drive.pivot, times(drive.axis, drive.angle)];
        case 'piston':
            return [[0, 0, 0], times(drive.up, drive.radius)];
        case 'rod':
            return [drive.pivot, times(drive.axis, drive.radius)];
        case 'strung':
        case 'hawser':
            return [drive.pivot, times(drive.axis, drive.sag)];
        case 'float':
            return [drive.pivot, [drive.travel[0], drive.draught, drive.travel[2]]];
        case 'torn':
        case 'felled':
        case 'adrift':
            return [drive.pivot, [0, 0, 0]];
        case 'arm':
            return [drive.pivot, [drive.scale, yaw, drive.link]];
        default:
            return [[0, 0, 0], drive.travel];
    }
};

/** What each corner of a driven part carries. Its vectors must be in chunk coordinates, its axis of length 1. */
export const encodedDrive = (drive: Drive, yaw: number): number[] => {
    const [pivot, along] = vectorsOf(drive, yaw);
    const phase = drive.phase - Math.floor(drive.phase);
    return [
        ...pivot,
        driveKinds.indexOf(drive.kind) + Math.min(phase, 0.999),
        ...along,
        'holds' in drive ? drive.holds : drive.rate,
    ];
};

const swingsRound: ReadonlySet<DriveKind> = new Set<DriveKind>([
    'turn',
    'rock',
    'rod',
    'arm',
    'float',
    'torn',
    'felled',
    'adrift',
]);

/** Whether what these corners belong to gives way before the great wave, and so cannot be taken to stay near where it was built. */
export const areGiven = (drives: Float32Array): boolean => driveKinds[Math.floor(drives[3])] in givesReach;

/** Moves the pivot a driven corner turns about up by what `liftAt` says of where it stands. */
export const liftDrive = (drives: number[], corner: number, liftAt: (pivot: Vec2) => number): void => {
    const at = corner * driveStride;
    if (swingsRound.has(driveKinds[Math.floor(drives[at + 3])])) drives[at + 1] += liftAt([drives[at], drives[at + 2]]);
};

/** The radius round `center` that holds driven corners wherever their machine takes them. */
export const drivenRadius = (positions: Float32Array, drives: Float32Array, center: Vec3): number => {
    let radius = 0;
    for (let corner = 0; corner < positions.length / 3; corner++) {
        const [x, y, z] = positions.subarray(corner * 3, corner * 3 + 3);
        const drive = drives.subarray(corner * driveStride, (corner + 1) * driveStride);
        const kind = driveKinds[Math.floor(drive[3])];
        const travel = Math.hypot(drive[4], drive[5], drive[6]);
        if (swingsRound.has(kind)) {
            const arm = Math.hypot(x - drive[0], y - drive[1], z - drive[2]);
            const out = Math.hypot(drive[0] - center[0], drive[1] - center[1], drive[2] - center[2]);
            const { lift, drawn } = floatConfig;
            const goes = kind === 'rod' ? travel * 2 : kind === 'float' ? travel + lift + drawn + drive[1] : 0;
            const given = kind === 'torn' || kind === 'adrift' ? givesReach[kind] : 0;
            radius = Math.max(radius, out + arm + goes + given);
        } else {
            const reach = kind === 'piston' ? travel * 2 : travel;
            radius = Math.max(radius, Math.hypot(x - center[0], y - center[1], z - center[2]) + reach);
        }
    }
    return radius;
};
