import {
    attribute,
    cos,
    dot,
    float,
    max,
    min,
    modelWorldMatrix,
    positionLocal,
    sin,
    sqrt,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { airChannel } from '../../materials/nodes/air';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { minus } from '../../shared/vectors';
import type { Vec2, Vec3 } from '../../types/geometry';
import type { Hang } from '../../types/lights';
import { channels } from '../atmosphere/atmosphereBlend';
import { gustAtPoint, type WindNow, windConfig, windGustAt, windSpeedOf } from './wind';

/**
 * How lamps hanging on cables swing. The wind leans a lamp away from it, harder as the square of its speed,
 * and buffets it to and fro at the lamp's own pendulum rate, so a long cable swings slowly and a short one
 * quickly. In still air, indoors, a draught stirs each lamp a little. The bulb in its shader and the light
 * it throws both read {@link swingTilt}, so the light swings with the bulb.
 */
export const swingConfig = {
    /** The lean's tangent for each (metre a second)² of wind where all of it reaches: drag on a bulb over its weight. */
    drag: 0.006,
    /** The steepest the wind leans a lamp, in radians, however hard it blows. */
    steepest: 0.5,
    /** How far a lamp swings to and fro along the wind, and half of that across it, as a share of its lean. */
    buffet: 0.5,
    /** Radians a lamp circles by in still air. */
    draught: 0.012,
    /** Metres of cable past which a lamp swings no wider, only slower. */
    longest: 2.5,
} as const;

const gravity = 9.81;

/** The weather a lamp swings in, blowing as hard as `strength`: what `WeatherRig` hands the shaders as `u_weather` and `u_weatherWind`. */
export type SwingWeather = { seconds: number; wind: WindNow; gustiness: number; strength: number };

/** The lamp's phase, from where its hook is: linear, so the shaders' single precision agrees with this. */
const phaseOf = (x: number, z: number): number => x * 1.37 + z * 2.11;

/**
 * Which way and how far a lamp hanging from `hang` swings out under `weather`, where `exposure` (from 0 to 1)
 * of the wind reaches it: a tilt `[x, z]` whose direction is where the lamp swings to and whose length is
 * the angle from straight down, in radians. {@link hangingPosition} is the same in a shader.
 */
export const swingTilt = ({ pivot, length }: Hang, weather: SwingWeather, exposure: number): Vec2 => {
    const { drag, steepest, buffet, draught, longest } = swingConfig;
    const { seconds, wind, gustiness, strength } = weather;
    const cable = Math.max(length, 0.05);
    const rate = Math.sqrt(gravity / cable) * seconds;
    const phase = phaseOf(pivot[0], pivot[2]);
    const [wx, wz] = wind.direction;
    const speed = windSpeedOf(gustAtPoint(seconds, [pivot[0], pivot[2]], wind, gustiness)) * strength;
    const push = drag * exposure * speed * speed;
    const lean = push / (1 + push / steepest);
    const along = lean * (1 + buffet * Math.sin(rate + phase));
    const across = lean * buffet * 0.5 * Math.sin(rate * 1.09 + phase * 2);
    const narrower = Math.min(1, longest / cable);
    return [
        (wx * along - wz * across + draught * Math.sin(rate + phase)) * narrower,
        (wz * along + wx * across + draught * Math.cos(rate * 0.93 + phase * 1.7)) * narrower,
    ];
};

/** `point` on a lamp hung from `pivot`, swung out by `tilt` (see {@link swingTilt}): the lamp turns whole about its hook. */
export const swungPoint = (point: Vec3, pivot: Vec3, [tx, tz]: Vec2): Vec3 => {
    const angle = Math.hypot(tx, tz);
    if (angle < 1e-9) return point;

    // Rodrigues' rotation about the level axis square to the tilt.
    const [ax, az] = [-tz / angle, tx / angle];
    const [vx, vy, vz] = minus(point, pivot);
    const [cosine, sine] = [Math.cos(angle), Math.sin(angle)];
    const along = (ax * vx + az * vz) * (1 - cosine);
    return [
        pivot[0] + vx * cosine - az * vy * sine + ax * along,
        pivot[1] + vy * cosine + (az * vx - ax * vz) * sine,
        pivot[2] + vz * cosine + ax * vy * sine + az * along,
    ];
};

/** A gust's wind speed in a shader, as {@link windSpeedOf} gives it. */
const shaderSpeedOf = (gust: Node<'float'>): Node<'float'> =>
    gust.mul(windConfig.gusting - windConfig.calm).add(windConfig.calm);

/** TSL: the wind's speed at a world point now, in metres a second, as hard as the weather blows. */
export const windSpeedAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> =>
    shaderSpeedOf(windGustAt(shared, position)).mul(shared.u_weather.w).toVar();

/**
 * The name of the vertex attribute that holds what the wind moves each vertex about: the hook of a hanging lamp and
 * its cable's length, or the root of a tree and the height it sways as, below 0 (see `treeSway.ts`).
 */
export const hangAttribute = 'hang';

/**
 * TSL: where a vertex of a hanging lamp goes as it swings, as {@link swingTilt} and {@link swungPoint} give it.
 * Its geometry carries {@link hangAttribute}: the hook, in the mesh's own frame, and the cable's length.
 */
export const hangingPosition = (shared: SharedUniforms): Node<'vec3'> => {
    const { drag, steepest, buffet, draught, longest } = swingConfig;
    const { u_time, u_weather } = shared;
    const hang = attribute<'vec4'>(hangAttribute, 'vec4');
    const pivot = modelWorldMatrix.mul(vec4(hang.xyz, 1)).xyz.toVar();
    const cable = max(hang.w, 0.05).toVar();
    const rate = sqrt(float(gravity).div(cable)).mul(u_time).toVar();
    const phase = dot(pivot.xz, vec2(1.37, 2.11)).toVar();
    const exposure = airChannel(shared, pivot.xz, channels.wind);
    const speed = windSpeedAt(shared, pivot.xz);
    const push = speed.mul(speed).mul(exposure).mul(drag).toVar();
    const lean = push.div(push.div(steepest).add(1)).toVar();
    const along = lean.mul(sin(rate.add(phase)).mul(buffet).add(1));
    const across = lean.mul(buffet * 0.5).mul(sin(rate.mul(1.09).add(phase.mul(2))));
    const wind = u_weather.xy;
    const narrower = min(1, float(longest).div(cable));
    const tilt = vec2(
        wind.x
            .mul(along)
            .sub(wind.y.mul(across))
            .add(sin(rate.add(phase)).mul(draught)),
        wind.y
            .mul(along)
            .add(wind.x.mul(across))
            .add(cos(rate.mul(0.93).add(phase.mul(1.7))).mul(draught)),
    )
        .mul(narrower)
        .toVar();
    const angle = max(tilt.length(), 1e-6).toVar();
    const axis = vec2(tilt.y.negate(), tilt.x).div(angle).toVar();
    const offset = positionLocal.sub(hang.xyz).toVar();
    const [cosine, sine] = [cos(angle).toVar(), sin(angle).toVar()];
    const turned = dot(axis, offset.xz).mul(cosine.oneMinus()).toVar();
    return hang.xyz.add(
        vec3(
            offset.x.mul(cosine).sub(axis.y.mul(offset.y).mul(sine)).add(axis.x.mul(turned)),
            offset.y.mul(cosine).add(axis.y.mul(offset.x).sub(axis.x.mul(offset.z)).mul(sine)),
            offset.z.mul(cosine).add(axis.x.mul(offset.y).mul(sine)).add(axis.y.mul(turned)),
        ),
    );
};
