import {
    attribute,
    cos,
    cross,
    dot,
    Fn,
    float,
    floor,
    fract,
    If,
    max,
    mix,
    normalGeometry,
    normalize,
    normalLocal,
    positionGeometry,
    sin,
    smoothstep,
    sqrt,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { armJoints, armReach, driveKinds, rodRatio, slamBeat } from '../../shared/drives';
import type { DriveKind } from '../../types/machinery';
import type { SharedUniforms } from '../sharedUniforms';

/** The vertex attributes that hold what `encodedDrive` packs: the pivot, kind and phase, and the axis and rate. */
export const driveAttributes = { pivot: 'drivePivot', along: 'driveAlong' } as const;

/** `offset` turned by `angle` round the unit `axis` (Rodrigues' rotation). */
const turnedRound = Fn(
    ([offset, axis, angle]: [Node<'vec3'>, Node<'vec3'>, Node<'float'>]) => {
        const cosine = cos(angle).toVar();
        return offset
            .mul(cosine)
            .add(cross(axis, offset).mul(sin(angle)))
            .add(axis.mul(dot(axis, offset)).mul(cosine.oneMinus()));
    },
    { offset: 'vec3', axis: 'vec3', angle: 'float', return: 'vec3' },
);

/** A number from 0 to 1 for joint `joint` of the robot `seed` in its `pose`. */
const poseHash = Fn(
    ([pose, joint, seed]: [Node<'float'>, Node<'float'>, Node<'float'>]) =>
        fract(sin(dot(vec3(pose, joint, seed.mul(97)), vec3(12.9898, 78.233, 37.719))).mul(43758.5453)),
    { pose: 'float', joint: 'float', seed: 'float', return: 'float' },
);

/** Where a joint is between its least and most at `clock` poses: it holds, then snatches to the next, and shudders. */
const jointAngle = (
    clock: Node<'float'>,
    seed: Node<'float'>,
    joint: number,
    [least, most]: readonly [number, number],
) => {
    const own = clock.add(joint * 0.13).toVar();
    const pose = floor(own).toVar();
    const share = mix(
        poseHash(pose, float(joint), seed),
        poseHash(pose.add(1), float(joint), seed),
        smoothstep(0.5, 0.86, fract(own)),
    );
    const shudder = sin(own.mul(61)).mul(0.012);
    return mix(float(least), float(most), share).add(shudder);
};

/** How far through its fall a press is at `turn`, from 0 up to 1 down. */
const slamAt = (turn: Node<'float'>): Node<'float'> => {
    const { falls, lands, lifts, returned } = slamBeat;
    const fall = turn
        .sub(falls)
        .div(lands - falls)
        .clamp()
        .toVar();
    return fall.mul(fall).sub(smoothstep(lifts, returned, turn));
};

/**
 * TSL: where a vertex of a machine is now (see `Drive`), turning its normal with it. Its geometry carries
 * {@link driveAttributes}. The parts of one machine share a rate and a phase, so they keep time.
 */
export const drivenPosition = (shared: SharedUniforms): Node<'vec3'> =>
    Fn(() => {
        const first = attribute<'vec4'>(driveAttributes.pivot, 'vec4').toVar();
        const second = attribute<'vec4'>(driveAttributes.along, 'vec4').toVar();
        const kind = floor(first.w).toVar();
        const phase = fract(first.w).toVar();
        const beats = shared.u_time.mul(second.w).add(phase).toVar();
        const turn = fract(beats).toVar();
        const angle = turn.mul(Math.PI * 2).toVar();
        const along = second.xyz;
        const offset = positionGeometry.sub(first.xyz).toVar();
        const moved = vec3(positionGeometry).toVar();
        const facing = vec3(normalGeometry).toVar();
        const is = (name: DriveKind) => kind.equal(driveKinds.indexOf(name));

        If(is('turn'), () => {
            moved.assign(first.xyz.add(turnedRound(offset, along, angle)));
            facing.assign(turnedRound(facing, along, angle));
        })
            .ElseIf(is('rock'), () => {
                const most = max(along.length(), 1e-5).toVar();
                const swing = sin(angle).mul(most).toVar();
                const axis = along.div(most).toVar();
                moved.assign(first.xyz.add(turnedRound(offset, axis, swing)));
                facing.assign(turnedRound(facing, axis, swing));
            })
            .ElseIf(is('slide'), () => {
                moved.addAssign(along.mul(sin(angle)));
            })
            .ElseIf(is('slam'), () => {
                moved.addAssign(along.mul(slamAt(turn)));
            })
            .ElseIf(is('convey'), () => {
                moved.addAssign(along.mul(turn));
            })
            .ElseIf(is('piston'), () => {
                const across = sin(angle).toVar();
                const height = cos(angle).add(
                    sqrt(
                        across
                            .mul(across)
                            .negate()
                            .add(rodRatio * rodRatio),
                    ),
                );
                moved.addAssign(along.mul(height.sub(1 + rodRatio)));
            })
            .ElseIf(is('rod'), () => {
                const radius = max(along.length(), 1e-5).toVar();
                const axis = along.div(radius).toVar();
                const upright = vec3(0, 1, 0);
                const pin = turnedRound(upright, axis, angle).mul(radius);
                const lean = sin(angle).div(-rodRatio).asin().toVar();
                moved.assign(first.xyz.add(pin).add(turnedRound(offset.sub(upright.mul(radius)), axis, lean)));
                facing.assign(turnedRound(facing, axis, lean));
            })
            .Else(() => {
                const [scale, heading, link] = [along.x, along.y, along.z];
                const up = vec3(0, 1, 0);
                const across = vec3(1, 0, 0);
                const point = turnedRound(offset, up, heading.negate()).div(scale).toVar();
                const normal = turnedRound(facing, up, heading.negate()).toVar();
                const joint = (at: number, bend: Node<'float'>) => {
                    const turned = bend.toVar();
                    const height = vec3(0, at, 0);
                    point.assign(turnedRound(point.sub(height), across, turned).add(height));
                    normal.assign(turnedRound(normal, across, turned));
                };
                If(link.greaterThan(2.5), () => joint(armJoints.wrist, jointAngle(beats, phase, 3, armReach.wrist)));
                If(link.greaterThan(1.5), () => joint(armJoints.elbow, jointAngle(beats, phase, 2, armReach.elbow)));
                If(link.greaterThan(0.5), () =>
                    joint(armJoints.shoulder, jointAngle(beats, phase, 1, armReach.shoulder)),
                );
                const yaw = heading.add(jointAngle(beats, phase, 0, armReach.turntable)).toVar();
                moved.assign(first.xyz.add(turnedRound(point, up, yaw).mul(scale)));
                facing.assign(turnedRound(normal, up, yaw));
            });
        normalLocal.assign(normalize(facing));
        return moved;
    })();
