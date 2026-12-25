import {
    abs,
    asin,
    clamp,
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
    pow,
    sin,
    smoothstep,
    sqrt,
    vec2,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';

/** How far a bolt strays from a straight line, as a share of its length, and its forks: where, which way and how long. */
const boltConfig = {
    strays: 0.34,
    kinks: [
        [3, 0.5],
        [8, 0.27],
        [21, 0.13],
        [55, 0.06],
    ],
    forks: [
        { from: 0.18, turns: 0.75, length: 0.36 },
        { from: 0.34, turns: -0.6, length: 0.42 },
        { from: 0.52, turns: 0.5, length: 0.3 },
        { from: 0.68, turns: -0.85, length: 0.2 },
    ],
    /** How bright its channel and the air round it are. */
    core: 34,
    halo: 1.5,
} as const;

/** A value from 0 to 1 for each kink of a bolt. */
const kinkHash = (kink: Node<'float'>): Node<'float'> => fract(sin(kink.mul(12.9898)).mul(43758.5453));

/** How far to one side a bolt has strayed `along` its way, from 0 to 1: straight from kink to kink, as lightning goes. */
const strayedAt = Fn(
    ([along, seed]: [Node<'float'>, Node<'float'>]) => {
        const sum = float(0).toVar();
        boltConfig.kinks.forEach(([count, share], octave) => {
            const at = along
                .mul(count)
                .add(seed.mul(97.3 + octave * 31.7))
                .toVar();
            const kink = floor(at);
            sum.addAssign(
                mix(kinkHash(kink), kinkHash(kink.add(1)), fract(at))
                    .sub(0.5)
                    .mul(share),
            );
        });
        return sum.mul(boltConfig.strays * 2).mul(smoothstep(0, 0.08, along));
    },
    { along: 'float', seed: 'float', return: 'float' },
);

/** The light of a bolt that `starts` and `ends` as given, `width` wide, at a point of the sky, all in radians, fading along its way. */
const boltLight = Fn(
    ([at, starts, ends, width, seed]: [Node<'vec2'>, Node<'vec2'>, Node<'vec2'>, Node<'float'>, Node<'float'>]) => {
        const way = ends.sub(starts).toVar();
        const reach = max(length(way), 1e-4).toVar();
        const ahead = way.div(reach).toVar();
        const off = at.sub(starts).toVar();
        const along = dot(off, ahead).div(reach).toVar();
        const light = float(0).toVar();
        const aside = off.x.mul(ahead.y).sub(off.y.mul(ahead.x)).div(reach).toVar();
        If(along.greaterThan(-0.05).and(along.lessThan(1.05)).and(abs(aside).lessThan(0.5)), () => {
            const on = clamp(along, 0, 1).toVar();
            const strayed = strayedAt(on, seed).toVar();
            const slope = strayedAt(on.add(0.004), seed).sub(strayed).div(0.004);
            const past = abs(along.sub(on)).mul(reach);
            const distance = abs(aside.sub(strayed))
                .mul(reach)
                .div(sqrt(slope.mul(slope).add(1)))
                .add(past)
                .toVar();
            const near = distance.div(width).toVar();
            light.assign(
                exp(near.mul(near).negate())
                    .mul(boltConfig.core)
                    .add(pow(near.mul(0.35).add(1), -1.7).mul(boltConfig.halo)),
            );
        });
        return light;
    },
    { at: 'vec2', starts: 'vec2', ends: 'vec2', width: 'float', seed: 'float', return: 'float' },
);

/** The point `along` the way of a bolt between `from` and `to`. */
const pointOn = (from: Node<'vec2'>, to: Node<'vec2'>, along: number, seed: Node<'float'>): Node<'vec2'> => {
    const way = to.sub(from);
    return from.add(way.mul(along)).add(vec2(way.y, way.x.negate()).mul(strayedAt(float(along), seed)));
};

/**
 * TSL: the bolt of the last strike (`u_bolt`) seen along `direction`, with its forks, as bright as it flashes now. Between
 * strikes it costs one comparison.
 */
export const boltIn = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'float'> => {
    const { u_bolt, u_boltLook, u_weatherFlash } = shared;
    const light = float(0).toVar();
    const flash = u_weatherFlash.w.mul(u_boltLook.y).toVar();
    If(flash.greaterThan(0.004).and(dot(direction.xz, u_weatherFlash.xy).greaterThan(0.1)), () => {
        const right = vec3(u_weatherFlash.y.negate(), 0, u_weatherFlash.x);
        const at = vec2(asin(clamp(dot(direction, right), -1, 1)), asin(clamp(direction.y, -1, 1))).toVar();
        const [from, to] = [u_bolt.xy.toVar(), u_bolt.zw.toVar()];
        const [seed, width] = [u_boltLook.x, u_boltLook.z];
        light.assign(boltLight(at, from, to, width, seed));
        for (const [index, { from: along, turns, length: share }] of boltConfig.forks.entries()) {
            const start = pointOn(from, to, along, seed).toVar();
            const way = to.sub(from).toVar();
            const [cos, sine] = [Math.cos(turns), Math.sin(turns)];
            const turned = vec2(way.x.mul(cos).sub(way.y.mul(sine)), way.x.mul(sine).add(way.y.mul(cos)));
            const fork = boltLight(
                at,
                start,
                start.add(turned.mul(share)),
                width.mul(0.55),
                seed.add(index * 3.7 + 1.3),
            );
            light.addAssign(fork.mul(0.4));
        }
        light.assign(min(light, 60).mul(flash));
    });
    return light;
};
