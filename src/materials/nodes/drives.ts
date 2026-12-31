import {
    attribute,
    cos,
    cross,
    dot,
    exp,
    Fn,
    float,
    floor,
    fract,
    If,
    length,
    max,
    min,
    mix,
    modelWorldMatrix,
    normalGeometry,
    normalize,
    normalLocal,
    positionGeometry,
    sin,
    smoothstep,
    sqrt,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { channels } from '../../rendering/atmosphere/atmosphereBlend';
import { windSpeedAt } from '../../rendering/weather/swing';
import {
    armJoints,
    armReach,
    driveKinds,
    floatConfig,
    labourBeat,
    rodRatio,
    slamBeat,
    strungConfig,
} from '../../shared/drives';
import type { DriveKind } from '../../types/machinery';
import type { SharedUniforms } from '../sharedUniforms';
import { airChannel } from './air';
import { seaDrawAt } from './seaRooms';
import { waterHeightAt } from './waterDisturbance';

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

/** Where a joint is between its least and most at `clock` poses: it holds, now and then in a fit, then snatches to the next, and shudders. */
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
    // In some poses a fit takes the joint while it holds.
    const within = fract(own);
    const fit = smoothstep(0.12, 0.18, within)
        .mul(smoothstep(0.24, 0.42, within).oneMinus())
        .mul(
            poseHash(pose, float(joint + 7), seed)
                .greaterThan(0.45)
                .select(0.045, 0),
        );
    return mix(float(least), float(most), share)
        .add(shudder)
        .add(sin(own.mul(211)).mul(fit));
};

/** How far up a labouring ram is at `turn`, from 0 landed to 1 (see `labourBeat`). */
const labourAt = (turn: Node<'float'>): Node<'float'> => {
    const { starts, held, drops, hitches } = labourBeat;
    const steps = hitches * Math.PI * 2;
    const hauled = turn
        .sub(starts)
        .div(held - starts)
        .clamp()
        .toVar();
    const climbed = hauled.sub(sin(hauled.mul(steps)).div(steps));
    const strains = smoothstep(held - 0.04, held, turn).mul(sin(turn.mul(260)).mul(0.006));
    const dropped = turn
        .sub(drops)
        .div(1 - drops)
        .clamp()
        .toVar();
    return climbed.add(strains).mul(dropped.mul(dropped).oneMinus());
};

/**
 * How far round the line between its ends a slung cable has swung, in radians, `along` metres from its first end: leant
 * by the wind across it, and thrown by the last blow of the machine it is tied to, `since` seconds ago, a long one less.
 */
const strungAngle = (
    shared: SharedUniforms,
    {
        pivot,
        axis,
        sag,
        along,
        since,
    }: Record<'pivot' | 'axis', Node<'vec3'>> & Record<'sag' | 'along' | 'since', Node<'float'>>,
): Node<'float'> => {
    const { drag, steepest, buffet, draught, jolt, fades, trembles } = strungConfig;
    const { u_time, u_weather } = shared;
    const at = modelWorldMatrix.mul(vec4(pivot, 1)).xyz.toVar();
    const phase = at.x.mul(1.37).add(at.z.mul(2.11)).add(at.y).toVar();
    // Which way it swings out for an angle over 0, as long as the cable is level.
    const across = vec3(axis.z, 0, axis.x.negate()).toVar();
    const speed = windSpeedAt(shared, at.xz);
    const push = speed
        .mul(speed)
        .mul(airChannel(shared, at.xz, channels.wind))
        .mul(drag)
        .toVar();
    const lean = push.div(push.div(steepest).add(1)).toVar();
    const leant = lean.mul(across.x.mul(u_weather.x).add(across.z.mul(u_weather.y)));
    const swing = sqrt(float(8).div(sag.add(0.12)))
        .mul(u_time)
        .add(phase)
        .toVar();
    const stirred = lean
        .mul(buffet)
        .add(draught)
        .mul(sin(swing).add(sin(swing.mul(1.83).add(along.mul(0.9))).mul(0.45)));
    const thrown = exp(since.mul(-fades))
        .mul(sin(since.mul(trembles).sub(along.mul(1.6))))
        .mul(jolt)
        .div(max(sag.mul(1.2), 1))
        .mul(smoothstep(0, 0.05, since));
    return leant.add(stirred).add(thrown);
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
            .ElseIf(is('labour'), () => {
                moved.addAssign(along.mul(labourAt(turn)));
            })
            .ElseIf(is('strung').or(is('hawser')), () => {
                const sag = max(along.length(), 1e-4).toVar();
                const axis = along.div(sag).toVar();
                // Tied to nothing that strikes, its last blow was long ago.
                const since = mix(float(60), turn.div(max(second.w, 0.01)), second.w.greaterThan(0).select(1, 0));
                const angle = strungAngle(shared, {
                    pivot: first.xyz,
                    axis,
                    sag,
                    along: dot(offset, axis),
                    since,
                })
                    .mul(is('hawser').select(strungConfig.hawserGive, 1))
                    .toVar();
                moved.assign(first.xyz.add(turnedRound(offset, axis, angle)));
                facing.assign(turnedRound(facing, axis, angle));
            })
            .ElseIf(is('float'), () => {
                const { bobs, lift, tips, tilt, sway, grounds, wide, hurries, spins, drawn, thin } = floatConfig;
                // It goes down with the water until it lies on the floor, and there it stays.
                const over = max(first.y.sub(along.y), 0).toVar();
                const afloat = smoothstep(0, grounds, over.sub(shared.u_drained)).toVar();
                const lean = phase.mul(Math.PI * 6).toVar();
                const across = vec3(cos(lean), 0, sin(lean)).toVar();
                const tipped = sin(angle.mul(tips).add(lean)).mul(tilt).mul(afloat).toVar();
                const round = angle.add(sin(angle).mul(hurries)).toVar();
                const reach = length(along.xz);
                const turned = mix(cos(angle).mul(sway), round, smoothstep(spins[0], spins[1], reach))
                    .mul(afloat)
                    .toVar();
                const up = vec3(0, 1, 0);
                const [down, aside] = [sin(round).mul(afloat), cos(round).mul(wide).mul(afloat)];
                const { u_seaDraw } = shared;
                const at = modelWorldMatrix.mul(vec4(first.x, first.y.sub(shared.u_drained), first.z, 1)).xyz.toVar();
                const leans = seaDrawAt(shared, at.xz).mul(u_seaDraw.z.mul(3).clamp(-1, 1)).mul(afloat).mul(drawn);
                const sunk = min(shared.u_drained, over);
                // On the wake of whoever wades by, too.
                const wake = waterHeightAt(shared, at).toVar();
                const heaves = sin(angle.mul(bobs)).mul(lift).add(wake.mul(1.4));
                const rides = heaves.mul(afloat).sub(sunk);
                const ride = vec3(
                    along.x.mul(down).sub(along.z.mul(aside)).add(leans.x),
                    rides,
                    along.z.mul(down).add(along.x.mul(aside)).add(leans.y),
                );
                moved.assign(first.xyz.add(turnedRound(turnedRound(offset, up, turned), across, tipped)).add(ride));
                // What lies flat on the water, a sheet of paper or a mat of weed, gives with it and is never washed over.
                const isFlat = offset.y.greaterThan(5e-4).and(offset.y.lessThan(thin));
                const lies = first.y.sub(sunk).add(wake).add(offset.y);
                moved.y.assign(isFlat.select(max(moved.y, lies), moved.y));
                facing.assign(turnedRound(turnedRound(facing, up, turned), across, tipped));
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
