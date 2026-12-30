import {
    abs,
    clamp,
    cos,
    dot,
    exp,
    float,
    length,
    log,
    max,
    min,
    mix,
    mx_fractal_noise_float,
    mx_noise_float,
    screenSize,
    sin,
    smoothstep,
    vec2,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { waveFallConfig } from '../design/waveFall';
import type { Vec2 } from '../types/geometry';

/** What is seen under the wave (`design/waveFall.ts`): how long they have been there, how far over they have rolled, and a beat of the heart. */
export type UnderTheWaveView = {
    /** Seconds since it struck; 0 where nobody is under it. */
    under: Node<'float'>;
    /** Radians. */
    rolled: Node<'float'>;
    /** From 0 to 1, as the heart beats. */
    pulse: Node<'float'>;
};

const turnedBy = (at: Node<'vec2'>, angle: Node<'float'>): Node<'vec2'> =>
    vec2(at.x.mul(cos(angle)).sub(at.y.mul(sin(angle))), at.x.mul(sin(angle)).add(at.y.mul(cos(angle))));

/** How far a point is from the line between two others. */
const fromLine = (at: Node<'vec2'>, from: Node<'vec2'>, to: Node<'vec2'>): Node<'float'> => {
    const [out, along] = [at.sub(from).toVar(), to.sub(from).toVar()];
    return length(out.sub(along.mul(clamp(dot(out, along).div(dot(along, along)), 0, 1))));
};

/** Somebody hanging in the water with their arms floating up, about 2 high about `at`: how much of a point they cover. */
const somebody = (at: Node<'vec2'>, seconds: Node<'float'>): Node<'float'> => {
    const drift = sin(seconds.mul(0.8)).mul(0.07).toVar();
    const swung = cos(seconds.mul(0.6)).mul(0.06).toVar();
    /** An arm or a leg, bent where it has a joint. */
    const limb = (from: Vec2, joint: Vec2, end: Vec2, thick: number, sways: number) => {
        const [knee, foot] = [
            vec2(drift.mul(sways).add(joint[0]), joint[1]),
            vec2(
                drift
                    .mul(sways * 2.2)
                    .add(swung.mul(sways))
                    .add(end[0]),
                swung.mul(0.5).add(end[1]),
            ),
        ];
        return min(fromLine(at, vec2(...from), knee).sub(thick), fromLine(at, knee, foot).sub(thick * 0.72));
    };
    const shape = [
        // The head has fallen forward.
        length(at.sub(vec2(drift.add(0.05), 0.6)).mul(vec2(1.15, 1))).sub(0.125),
        fromLine(at, vec2(0.02, 0.4), vec2(0, 0.08)).sub(0.165),
        fromLine(at, vec2(0, 0.08), vec2(-0.02, -0.14)).sub(0.15),
        limb([-0.15, 0.4], [-0.38, 0.53], [-0.45, 0.83], 0.062, 1),
        limb([0.17, 0.4], [0.36, 0.42], [0.55, 0.62], 0.062, -0.8),
        limb([-0.08, -0.18], [-0.13, -0.58], [-0.27, -0.94], 0.09, -0.8),
        limb([0.07, -0.18], [0.17, -0.55], [0.1, -0.97], 0.09, 1.1),
    ].reduce((nearest, part) => min(nearest, part));
    return smoothstep(0.1, -0.05, shape);
};

/** A door off its hinges, or something else as flat, `half` as wide and high. */
const door = (at: Node<'vec2'>, [wide, high]: [number, number]): Node<'float'> => {
    const past = abs(at).sub(vec2(wide, high));
    return smoothstep(0.03, -0.02, max(past.x, past.y));
};

/** A chair, side on. */
const chair = (at: Node<'vec2'>): Node<'float'> => {
    const legs = max(door(at.sub(vec2(-0.09, -0.02)), [0.014, 0.2]), door(at.sub(vec2(0.09, -0.12)), [0.014, 0.1]));
    return max(legs, door(at.sub(vec2(0, -0.02)), [0.1, 0.018]));
};

/**
 * Under the wave: struck white, then rolled over and over in water that streams past, with the light of the surface somewhere
 * and each time further off. What it took with it goes by against that light. It narrows with each beat of the heart until
 * there is none. `fromCentre` is where in the picture, from its middle, v running down.
 */
export const underTheWave = (fromCentre: Node<'vec2'>, { under, rolled, pulse }: UnderTheWaveView): Node<'vec3'> => {
    const whole = waveFallConfig.under;
    const at = fromCentre
        .mul(vec2(screenSize.x.div(screenSize.y), -1))
        .mul(2)
        .toVar();
    const deep = clamp(under.div(whole * 0.86), 0, 1)
        .pow(1.25)
        .toVar();
    const turned = turnedBy(at, rolled).toVar();
    // It streams from somewhere out of sight, and never from the same way for long.
    const stream = turned.sub(vec2(sin(under.mul(0.7)).mul(0.9).add(0.5), cos(under.mul(0.5)).mul(0.8))).toVar();
    const away = length(at).toVar();
    // Water streams by on every side of the eye, slower the longer it has had hold of it.
    const round = stream.div(max(length(stream), 0.001)).toVar();
    const past = under.mul(3.4).mul(exp(under.mul(-0.16)));
    const inward = log(length(stream).add(0.12)).mul(1.5).sub(past).toVar();
    const churn = mx_fractal_noise_float(vec3(turned.mul(1.3), under.mul(0.55)), 3).toVar();
    const streaks = mx_noise_float(vec3(round.mul(5.5), inward))
        .mul(0.6)
        .add(mx_noise_float(vec3(round.mul(17), inward.mul(2.6))).mul(0.5))
        .mul(smoothstep(0.05, 0.6, length(stream)))
        .add(churn.mul(0.8))
        .toVar();
    const froth = exp(under.mul(-0.42)).toVar();
    const white = smoothstep(0.05, 0.75, streaks.add(froth.mul(1.5)).sub(0.62)).mul(froth.mul(0.9).add(0.06));

    const surface = vec2(0, deep.mul(0.75).add(0.3));
    const toLight = turned.sub(surface).toVar();
    const rippled = churn.mul(0.55).add(0.85);
    const light = exp(dot(toLight, toLight).mul(deep.mul(6).add(1.5)).negate())
        .mul(rippled)
        .mul(deep.oneMinus().pow(0.9))
        .toVar();
    const water = mix(vec3(0.045, 0.125, 0.115), vec3(0.004, 0.011, 0.014), deep.pow(0.55)).mul(
        churn.mul(0.8).add(0.8),
    );
    const seen = water.add(vec3(0.42, 0.7, 0.58).mul(light)).toVar();

    const doorAt = turnedBy(toLight.sub(vec2(under.mul(0.5).sub(1.3), under.mul(-0.1).add(0.3))), under.mul(0.5));
    const chairAt = turnedBy(toLight.sub(vec2(under.mul(-0.42).add(1.5), under.mul(0.1).sub(0.55))), under.mul(-0.8));
    // They were there before you were.
    const size = float(0.17).add(under.mul(0.018));
    const other = toLight.sub(vec2(sin(under.mul(0.3)).mul(0.16), under.mul(-0.035).add(0.02))).div(size);
    const shows = smoothstep(3.6, 4.6, under);
    const between = max(
        max(door(doorAt, [0.13, 0.29]), chair(chairAt)),
        somebody(turnedBy(other, sin(under.mul(0.4)).mul(0.25)), under).mul(shows),
    );
    seen.mulAssign(between.mul(0.9).oneMinus());
    seen.assign(mix(seen, vec3(0.6, 0.7, 0.68), clamp(white, 0, 1)));

    // The blow itself, and then the dark coming in with every beat.
    const blow = exp(under.mul(-5.5)).mul(0.8);
    const rim = mix(1.95, 0.62, deep).sub(pulse.mul(deep.mul(0.16).add(0.08)));
    const narrowed = smoothstep(rim, rim.sub(0.85), away);
    const left = smoothstep(whole - 0.5, whole - 2, under);
    return mix(seen, vec3(0.8, 0.86, 0.84), blow)
        .mul(narrowed)
        .mul(left);
};
