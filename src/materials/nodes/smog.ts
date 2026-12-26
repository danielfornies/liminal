import {
    abs,
    cameraPosition,
    clamp,
    exp,
    Fn,
    float,
    If,
    length,
    max,
    mix,
    select,
    sin,
    smoothstep,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';
import { dustNoise } from '../volumeMaterial';
import { namedLoop } from './namedLoop';

/**
 * The smog every chimney of the works pours into: a ceiling of filth over the yards, thickening from `from` metres
 * over the land to as thick as it gets `deepens` metres higher, its underside hanging `hangs` metres lower in some
 * places than in others. `perMeter` is how thick that is, `billow` how many metres across its bellies are, and `rolls`
 * how many metres a second they churn. `glow` is the fires of the yards on its belly, and `beats` how fast they flare.
 */
export const smogConfig = {
    from: 19,
    deepens: 13,
    hangs: 8,
    perMeter: 0.16,
    billow: 15,
    rolls: 0.55,
    colour: { belly: [0.006, 0.0065, 0.007], lit: [0.105, 0.108, 0.106], glow: [0.36, 0.1, 0.022] },
    beats: 0.33,
} as const;

/** How much smog a column of air holds from under the ceiling up to `height` over its lowest point, in metres of its thickest. */
const smogBelow = (height: Node<'float'>): Node<'float'> => {
    const share = clamp(height.div(smogConfig.deepens), 0, 1);
    return share
        .mul(share)
        .mul(smogConfig.deepens / 2)
        .add(max(height.sub(smogConfig.deepens), 0));
};

/**
 * TSL: how much of what lies far off one way from the eye the smog leaves, `direction` a unit vector: the sky's own smog,
 * without its bellies. `hangs` is how low its underside hangs there, from 0 to 1.
 */
export const clearOfSmog = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    distance: number,
    hangs: Node<'float'>,
): Node<'float'> => {
    const { x: strength, y: land } = shared.u_smog;
    const climbs = max(direction.y.mul(distance), 0.05);
    const over = cameraPosition.y.sub(land.add(smogConfig.from).sub(hangs.mul(smogConfig.hangs)));
    const crossed = smogBelow(over.add(climbs)).sub(smogBelow(over));
    return exp(crossed.div(climbs).mul(distance).mul(smogConfig.perMeter).mul(strength).negate());
};

/**
 * TSL: `color` at `position` as the smog between it and the eye leaves it: a chimney goes up into it and is gone. The
 * bellies are read once, where the look meets the ceiling, so it costs nothing in the many pixels that stay under it.
 * `lies` is how much of it hangs at the place looked at, from 0 to 1.
 */
export const throughSmog = (
    shared: SharedUniforms,
    color: Node<'vec3'>,
    position: Node<'vec3'>,
    lies: () => Node<'float'>,
): Node<'vec3'> =>
    Fn(() => {
        const { from, hangs, perMeter, billow, rolls, colour, beats } = smogConfig;
        const seen = vec3(color).toVar();
        const { x: strength, y: land } = shared.u_smog;
        const lowest = land.add(from - hangs);
        If(strength.greaterThan(0.002).and(max(position.y, cameraPosition.y).greaterThan(lowest)), () => {
            const ray = position.sub(cameraPosition).toVar();
            const climbs = mix(float(-0.05), 0.05, ray.y.greaterThan(0).select(1, 0)).toVar();
            climbs.assign(abs(ray.y).lessThan(0.05).select(climbs, ray.y));
            const meets = cameraPosition
                .add(ray.mul(clamp(land.add(from).sub(cameraPosition.y).div(climbs), 0, 1)))
                .toVar();
            const churn = shared.u_time.mul(rolls / billow).toVar();
            const at = vec3(meets.x, 0, meets.z)
                .div(billow)
                .add(vec3(churn.mul(0.8), churn.mul(0.35), churn.mul(0.45)));
            const fires = vec3(meets.x, 40, meets.z).div(billow * 1.7);
            const bellies = float(0).toVar();
            const patch = float(0).toVar();
            namedLoop('smogReading', { start: 0, end: 4 }, (index) => {
                const isFires = index.equal(3);
                const {
                    x: finer,
                    y: bends,
                    z: rises,
                    w: starts,
                } = select(
                    index.equal(0),
                    vec4(1, 0, 0, 0),
                    select(index.equal(1), vec4(2.9, 1.3, 1, 7.1), vec4(8.3, 1.6, 2.2, 3.7)),
                ).toVar();
                const billows = at.mul(finer).add(vec3(patch.mul(bends), churn.mul(rises), starts));
                patch.assign(dustNoise(select(isFires, fires, billows)));
                const weight = select(index.equal(0), 0.55, select(index.equal(1), 0.3, 0.15));
                bellies.addAssign(select(isFires, 0, patch.mul(weight)));
            });
            const floor = land
                .add(from)
                .sub(smoothstep(0.35, 0.8, bellies).mul(hangs))
                .toVar();
            const crossed = smogBelow(cameraPosition.y.add(climbs).sub(floor)).sub(
                smogBelow(cameraPosition.y.sub(floor)),
            );
            const depth = crossed.div(climbs).mul(length(ray)).mul(perMeter).mul(strength).mul(lies());
            const veil = exp(max(depth, 0).negate()).oneMinus();
            // The fires below light its belly in patches, each flaring and dying back in its own time.
            const flares = sin(shared.u_time.mul(beats).add(patch.mul(40)))
                .mul(0.35)
                .add(0.65);
            const glow = smoothstep(0.52, 0.86, patch)
                .mul(flares)
                .mul(smoothstep(0.75, 0.3, bellies));
            const body = mix(vec3(...colour.lit), vec3(...colour.belly), smoothstep(0.36, 0.62, bellies))
                .mul(shared.u_openHaze)
                .add(vec3(...colour.glow).mul(glow));
            seen.assign(mix(seen, body, veil));
        });
        return seen;
    })();
