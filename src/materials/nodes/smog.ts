import { abs, cameraPosition, clamp, exp, Fn, float, If, length, max, mix, sin, smoothstep, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../sharedUniforms';
import { dustNoise } from '../volumeMaterial';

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
    colour: { belly: [0.008, 0.006, 0.005], lit: [0.16, 0.098, 0.044], glow: [0.5, 0.12, 0.018] },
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
            const broad = dustNoise(at).toVar();
            const fine = dustNoise(at.mul(2.9).add(vec3(broad.mul(1.3), churn, 7.1))).toVar();
            const wisps = dustNoise(at.mul(8.3).add(vec3(fine.mul(1.6), churn.mul(2.2), 3.7)));
            const bellies = broad.mul(0.55).add(fine.mul(0.3)).add(wisps.mul(0.15)).toVar();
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
            const patch = dustNoise(vec3(meets.x, 40, meets.z).div(billow * 1.7));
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
