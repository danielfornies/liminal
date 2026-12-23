import {
    attribute,
    cos,
    dot,
    Fn,
    max,
    modelWorldMatrix,
    positionGeometry,
    positionWorld,
    select,
    sin,
    sqrt,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { airChannel } from '../../materials/nodes/air';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { channels } from '../atmosphere/atmosphereBlend';
import { hangAttribute, hangingPosition, windSpeedAt } from './swing';

/**
 * How trees give to the wind. Each stands rooted and bends as a mast does, not at all at its foot and most at its
 * crown, leaning with the gust and rocking slowly about that lean. The taller it is, the further its crown goes
 * and the longer it takes over it. Its limbs rise and dip the further they reach out from the trunk.
 */
export const treeSwayConfig = {
    /** The lean of the crown, as a share of the tree's height, for each (metre a second)² of wind that reaches it. */
    push: 0.006,
    /** The furthest a crown leans, as a share of its height, however hard it blows. */
    furthest: 0.09,
    /** How far it rocks to and fro about its lean, and half of that across the wind, as a share of the lean. */
    rock: 0.55,
    /** Radians a second a tree a metre tall would rock at; a taller one is slower by the root of its height. */
    rate: 4.4,
    /** How far the tip of a limb rises and dips for each metre it reaches out, as a share of the lean. */
    limbs: 1.6,
} as const;

/** TSL: where a vertex of a tree goes. Its geometry's {@link hangAttribute} holds its root, and its sway height below 0. */
const swayingTree = (shared: SharedUniforms): Node<'vec3'> => {
    const { push, furthest, rock, rate, limbs } = treeSwayConfig;
    const { u_time, u_weather } = shared;
    const tree = attribute<'vec4'>(hangAttribute, 'vec4');
    const height = max(tree.w.negate(), 0.5).toVar();
    const root = modelWorldMatrix.mul(vec4(tree.xyz, 1)).xyz.toVar();
    const offset = positionGeometry.sub(tree.xyz).toVar();
    const speed = windSpeedAt(shared, root.xz);
    const pressed = speed
        .mul(speed)
        .mul(airChannel(shared, root.xz, channels.wind))
        .mul(push)
        .toVar();
    const lean = pressed.div(pressed.div(furthest).add(1)).toVar();
    const turn = u_time.mul(rate).div(sqrt(height)).toVar();
    const phase = dot(root.xz, vec2(1.37, 2.11)).toVar();
    const along = lean.mul(sin(turn.add(phase)).mul(rock).add(1));
    const across = lean.mul(rock * 0.5).mul(sin(turn.mul(1.17).add(phase.mul(2))));
    const wind = u_weather.xy;
    const bend = vec2(wind.x.mul(along).sub(wind.y.mul(across)), wind.y.mul(along).add(wind.x.mul(across))).toVar();
    const up = max(offset.y, 0).div(height).toVar();
    // Neighbouring limbs answer one after the other, by where on the tree they grow.
    const limb = dot(offset, vec3(0.55, 0.4, 0.7)).add(phase);
    const dip = sin(turn.mul(2.3).add(limb)).mul(offset.xz.length()).mul(lean).mul(limbs).mul(up);
    const moved = bend.mul(up.mul(up)).mul(height);
    return positionGeometry.add(
        vec3(moved.x, dip.sub(dot(bend, offset.xz).mul(up).mul(2)), moved.y).add(
            vec3(cos(turn.mul(1.9).add(limb)), 0, sin(turn.mul(1.7).add(limb))).mul(dip.abs().mul(0.35)),
        ),
    );
};

/** TSL: whether a vertex belongs to a rooted tree rather than a hanging lamp. */
const isRooted = () => attribute<'vec4'>(hangAttribute, 'vec4').w.lessThan(0);

/** TSL: where a vertex that the wind carries goes: with its tree, or with the lamp it hangs on. */
export const carriedPosition = (shared: SharedUniforms): Node<'vec3'> =>
    Fn(() => select(isRooted(), swayingTree(shared), hangingPosition(shared)))();

/**
 * TSL: where a tree throws its shadow from and where shadows fall on it: at rest. The sun's shadows are drawn only
 * now and then, so a trunk that had moved since would stand in the shadow it threw before.
 */
export const shadowsAtRest = (shared: SharedUniforms): { cast: Node<'vec3'>; received: Node<'vec3'> } => ({
    cast: Fn(() => select(isRooted(), positionGeometry, hangingPosition(shared)))(),
    received: select(isRooted(), modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz, positionWorld),
});
