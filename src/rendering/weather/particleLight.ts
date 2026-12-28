import { Continue, dot, exp, Fn, float, If, length, max, min, smoothstep, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { atmosphereLayer, lightFieldLevel, sampleLightField } from '../../materials/nodes/air';
import { leftByDark } from '../../materials/nodes/followingDark';
import { namedLoop } from '../../materials/nodes/namedLoop';
import { glassTint, throughWindow, windowOpen } from '../../materials/nodes/stainedLight';
import { type SharedUniforms, spotCount } from '../../materials/sharedUniforms';

/**
 * Whether a spot's light leaving `from` reaches the air at `position` past the walls between them: a few reads
 * of the map of walls (see `spotReach`), enough for a mote, which no one looks at closely.
 */
const particleReach = (shared: SharedUniforms, from: Node<'vec3'>, position: Node<'vec3'>): Node<'float'> => {
    const delta = position.xz.sub(from.xz).toVar();
    const blocked = float(0).toVar();
    for (let index = 1; index <= 5; index++) {
        const at = from.xz.add(delta.mul(index / 6)).div(shared.u_lightFieldSpan.x);
        blocked.assign(max(blocked, shared.u_lightOcclusion.sample(at).level(float(0)).r));
    }
    const level = lightFieldLevel(shared, position.xz);
    const low = smoothstep(level.add(2.2), level.add(3.4), min(from.y, position.y)).oneMinus();
    return low.mul(smoothstep(0.2, 0.6, blocked)).oneMinus();
};

/** One spot as `u_spots` packs it, four vectors whose meaning its kind in `light.w` sets: see `spots.ts`. */
type PackedSpot = { first: Node<'vec4'>; second: Node<'vec4'>; light: Node<'vec4'>; shape: Node<'vec4'> };

/**
 * A work lamp at `first.xyz` aimed along `second.xyz` for `second.w` metres, soft between the slopes in `shape`.
 * Motes show the beam only once it has left the lamp, and faintly, so those drifting just in front of it never
 * blaze.
 */
const workLampOnMote = (shared: SharedUniforms, position: Node<'vec3'>, spot: PackedSpot): Node<'vec3'> => {
    const { first, second, light, shape } = spot;
    const received = vec3(0).toVar();
    const offset = position.sub(first.xyz).toVar();
    const along = dot(offset, second.xyz).toVar();
    const rangeSquared = dot(offset, offset).toVar();
    If(along.greaterThanEqual(0.05).and(rangeSquared.lessThanEqual(second.w.mul(second.w))), () => {
        const beam = smoothstep(shape.y, shape.x, length(offset.sub(second.xyz.mul(along))).div(along)).oneMinus();
        const window = rangeSquared.div(second.w.mul(second.w)).oneMinus().toVar();
        const lit = beam
            .mul(window)
            .mul(window)
            .mul(smoothstep(0.5, 2, along))
            .mul(0.05)
            .div(rangeSquared.add(2))
            .toVar();
        If(lit.greaterThan(0), () => {
            received.assign(light.rgb.mul(lit).mul(particleReach(shared, first.xyz, position)));
        });
    });
    return received;
};

/** A lit pool `first` with water at `second.x`, or lava: it glows up through the steam or the ash over it. */
const poolGlowOnMote = (position: Node<'vec3'>, spot: PackedSpot): Node<'vec3'> => {
    const { first, second, light } = spot;
    const above = position.y.sub(second.x);
    const inside = smoothstep(first.xy.sub(0.3), first.xy.add(0.3), position.xz)
        .mul(smoothstep(first.zw.sub(0.3), first.zw.add(0.3), position.xz).oneMinus())
        .toVar();
    return light.rgb.mul(
        inside.x
            .mul(inside.y)
            .mul(0.35)
            .mul(exp(max(above, 0).mul(-1.6))),
    );
};

/** A shaft from the opening `first` at height `second.x` down to `second.y`, sliding by `second.zw`. */
const shaftOnMote = (position: Node<'vec3'>, spot: PackedSpot): Node<'vec3'> => {
    const { first, second, light } = spot;
    const received = vec3(0).toVar();
    const top = second.x;
    If(position.y.lessThanEqual(top).and(position.y.greaterThanEqual(second.y)), () => {
        const through = position.xz.sub(second.zw.mul(top.sub(position.y)));
        const inside = smoothstep(first.xy.sub(0.08), first.xy.add(0.08), through)
            .mul(smoothstep(first.zw.sub(0.08), first.zw.add(0.08), through).oneMinus())
            .toVar();
        received.assign(light.rgb.mul(inside.x.mul(inside.y)));
    });
    return received;
};

/** A great window's light (see `spotWindow` in `materials/nodes/spots.ts`): dust takes the colour of the glass. */
const windowOnMote = (shared: SharedUniforms, position: Node<'vec3'>, spot: PackedSpot): Node<'vec3'> => {
    const { first, second, light, shape } = spot;
    const received = vec3(0).toVar();
    const { at, out } = throughWindow(first, second, position);
    If(out.greaterThan(0.3).and(out.lessThan(15.7)), () => {
        received.assign(
            light.rgb.mul(glassTint(shared, shape, at.y.div(shape.x))).mul(windowOpen(at, first.w, shape, float(0.1))),
        );
    });
    return received;
};

/**
 * A cone from `first.xyz` down to `first.w`, soft between the slopes `second.y` and `second.x`, gone past
 * `second.z` metres.
 */
const coneOnMote = (shared: SharedUniforms, position: Node<'vec3'>, spot: PackedSpot): Node<'vec3'> => {
    const { first, second, light } = spot;
    const received = vec3(0).toVar();
    const offset = position.sub(first.xyz).toVar();
    const down = offset.y.negate().toVar();
    const rangeSquared = dot(offset, offset).toVar();
    const below = down
        .greaterThanEqual(0.05)
        .and(position.y.greaterThanEqual(first.w.sub(0.3)))
        .and(rangeSquared.lessThanEqual(second.z.mul(second.z)));
    If(below, () => {
        const cone = smoothstep(second.y, second.x, length(offset.xz).div(down)).oneMinus();
        const window = rangeSquared.div(second.z.mul(second.z)).oneMinus().toVar();
        const lit = cone.mul(window).mul(window).div(rangeSquared.add(0.3)).toVar();
        If(lit.greaterThan(0), () => {
            received.assign(light.rgb.mul(lit).mul(particleReach(shared, first.xyz, position)));
        });
    });
    return received;
};

/**
 * The light of the shafts and hooded lamps near the player falling on the air at `position`, from every side at
 * once: dust shows where a sunbeam crosses it, rain where it falls through a street lamp's cone, drips where they
 * fall through a work lamp's beam.
 */
const particleSpots = (shared: SharedUniforms, position: Node<'vec3'>): Node<'vec3'> =>
    Fn(() => {
        const sum = vec3(0).toVar();
        namedLoop('spot', { start: 0, end: spotCount }, (i) => {
            const base = i.mul(4);
            const light = shared.u_spots.element(base.add(2)).toVar();
            If(light.w.lessThan(0).or(light.w.greaterThan(2.5).and(light.w.lessThan(3.5))), () => {
                Continue();
            });
            const spot: PackedSpot = {
                first: shared.u_spots.element(base).toVar(),
                second: shared.u_spots.element(base.add(1)).toVar(),
                light,
                shape: shared.u_spots.element(base.add(3)),
            };
            If(light.w.greaterThan(5.5), () => {
                sum.addAssign(poolGlowOnMote(position, spot).mul(0.25));
            })
                .ElseIf(light.w.greaterThan(4.5), () => {
                    sum.addAssign(windowOnMote(shared, position, spot));
                })
                .ElseIf(light.w.greaterThan(3.5), () => {
                    sum.addAssign(workLampOnMote(shared, position, spot));
                })
                .ElseIf(light.w.greaterThan(1.5), () => {
                    sum.addAssign(poolGlowOnMote(position, spot));
                })
                .ElseIf(light.w.lessThan(0.5), () => {
                    sum.addAssign(shaftOnMote(position, spot));
                })
                .Else(() => {
                    sum.addAssign(coneOnMote(shared, position, spot));
                });
        });
        return sum;
    })();

/**
 * The light falling on the air at `position`, as a white surface there would send it to the eye: the sky and
 * ground fill of the place and the fixtures' light spread through it, its sun, and the spots.
 */
export const particleLight = (shared: SharedUniforms, position: Node<'vec3'>): Node<'vec3'> => {
    const field = sampleLightField(shared, position).toVar();
    const fill = atmosphereLayer(shared, position.xz, 0)
        .rgb.add(atmosphereLayer(shared, position.xz, 1).rgb)
        .mul(0.5);
    const sun = atmosphereLayer(shared, position.xz, 2).rgb;
    return fill
        .mul(field.a)
        .add(field.rgb)
        .add(sun.mul(0.5))
        .add(particleSpots(shared, position))
        .mul(1 / Math.PI)
        .mul(leftByDark(shared, position.xz));
};
