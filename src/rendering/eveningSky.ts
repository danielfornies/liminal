import {
    clamp,
    cross,
    dot,
    exp,
    Fn,
    float,
    If,
    length,
    max,
    mix,
    normalize,
    pow,
    smoothstep,
    vec2,
    vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { skyNoise } from './skyNoise';

/**
 * How the light the sun leaves in the sky lies, by the height of a unit vector. `fire` is how fast the band on the horizon
 * gives out upwards, `heart` how fast its yellow middle does; `blush` where the red and pink over it are deepest and how
 * far they reach either side; `belt` the same of the rose band over the far horizon.
 */
const bands = {
    fire: 6.6,
    heart: 13,
    blush: { height: 0.22, reach: 0.21 },
    belt: { height: 0.15, reach: 0.1, share: 0.5 },
} as const;

/** How much of the afterglow the haze and the mist before it take on, so what is far off is lost in fire rather than in grey. */
export const glowInHaze = 0.8;

/** How much of the evening's light a lid of cloud keeps out, and mist low over the ground. */
const dulledBy = { cloud: 0.8, mist: 0.55 } as const;

/**
 * The rays that fan out from the sun: how finely they are cut, how fast they turn as the clouds that cut them drift, how
 * fast they give out away from the sun, how much of them is left where they draw together again on the far side, and how
 * dark the shade of the cloud lies between them.
 */
const rayLook = { broad: 2.3, fine: 9.5, turns: 0.02, thins: 1.9, across: 0.35, darkens: 0.34 } as const;

/** How far `direction` lies on the side the sun goes down, from 0 opposite it to 1, all the way round the horizon. */
const towardsSunset = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'float'> =>
    dot(normalize(direction.xz.add(1e-4)), shared.u_sunsetWay)
        .mul(0.5)
        .add(0.5);

/** TSL: what of the light the sun leaves in the sky the weather lets through. */
export const throughWeather = ({ u_weatherHaze, u_groundMist }: SharedUniforms): Node<'float'> => {
    const lid = clamp(u_weatherHaze.a, 0, 1);
    return lid
        .mul(lid)
        .mul(-dulledBy.cloud)
        .add(1)
        .mul(clamp(u_groundMist, 0, 1).mul(-dulledBy.mist).add(1));
};

const band = (height: Node<'float'>, { height: middle, reach }: { height: number; reach: number }): Node<'float'> => {
    const off = height.sub(middle).div(reach);
    return exp(off.mul(off).negate());
};

/**
 * TSL: what the sun has left in the sky along `direction` as it goes and after it has gone: yellow where it went down, a
 * band of fire along the horizon either side, red and pink over that, and a band of rose over the far horizon.
 */
export const afterglow = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'vec3'> =>
    Fn(() => {
        const { u_hourGlow, u_hourBlush } = shared;
        const seen = vec3(0).toVar();
        If(u_hourGlow.x.greaterThan(0.002), () => {
            const towards = towardsSunset(shared, direction).toVar();
            const up = max(direction.y, 0).toVar();
            const near = towards.mul(towards).mul(towards).toVar();
            const heart = exp(up.mul(-bands.heart)).mul(near.mul(near).mul(near)).toVar();
            const fire = u_hourGlow
                .mul(mix(vec3(1), vec3(1.25, 2.1, 1.5), heart))
                .mul(exp(up.mul(-bands.fire)))
                .mul(near.mul(0.93).add(0.07));
            const across = towards.oneMinus();
            const blush = u_hourBlush.rgb.mul(
                band(up, bands.blush)
                    .mul(towards.mul(towards).mul(0.88).add(0.12))
                    .add(band(up, bands.belt).mul(across).mul(across).mul(bands.belt.share)),
            );
            seen.assign(fire.add(blush).mul(throughWeather(shared)));
        });
        return seen;
    })();

/**
 * TSL: how the evening lights cloud from beneath along `direction`, long after the ground has lost the sun: gold and
 * orange towards it, red further round, rose on the far side.
 */
export const litFromBeneath = (shared: SharedUniforms, direction: Node<'vec3'>): Node<'vec3'> => {
    const { u_hourGlow, u_hourBlush } = shared;
    const towards = towardsSunset(shared, direction);
    const low = exp(max(direction.y, 0).mul(-2.4));
    const gold = pow(towards, 4).mul(low).toVar();
    return u_hourGlow
        .mul(gold.mul(0.95))
        .add(u_hourBlush.rgb.mul(towards.mul(1.35).add(0.45)))
        .mul(throughWeather(shared));
};

/**
 * TSL: `sky` behind the rays of a low sun along `direction`, fanning out from it over the whole sky, cut by cloud past the horizon: gold
 * while it is up, rose once it is under. They draw together again, faintly, over the place opposite it.
 */
export const raysOver = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    cover: Node<'float'>,
    sky: Node<'vec3'>,
): Node<'vec3'> =>
    Fn(() => {
        const { u_hourRays, u_sunDirection, u_time } = shared;
        const seen = vec3(sky).toVar();
        If(max(u_hourRays.x, u_hourRays.y).greaterThan(0.002), () => {
            const sun = normalize(u_sunDirection).toVar();
            const right = normalize(vec3(sun.z.negate(), 0, sun.x)).toVar();
            const round = vec2(dot(direction, right), dot(direction, cross(right, sun))).toVar();
            // A point on a circle rather than an angle, so no seam shows where the angle begins again.
            const way = round.div(max(length(round), 1e-3)).toVar();
            const turned = u_time.mul(rayLook.turns).toVar();
            const broad = skyNoise(way.mul(rayLook.broad).add(vec2(turned, 11.3)));
            const fine = skyNoise(way.mul(rayLook.fine).add(vec2(47.1, turned.mul(-1.6))));
            const shaft = smoothstep(0.34, 0.76, broad.mul(0.6).add(fine.mul(0.4)));
            const facing = dot(direction, sun).toVar();
            // Some reach right over the sky, and others give out soon.
            const lasts = skyNoise(way.mul(5.3).add(vec2(83.7, turned)))
                .mul(2.4)
                .add(0.2);
            const thins = exp(facing.oneMinus().mul(-rayLook.thins).mul(lasts))
                // Round the sun itself they run into one another.
                .mul(smoothstep(0.0, 0.035, facing.oneMinus()))
                .add(pow(max(facing.negate(), 0), 3).mul(rayLook.across));
            // Broken cloud cuts the most of them; a lid lets none through.
            const cut = smoothstep(0, 0.35, cover)
                .mul(0.5)
                .add(0.6)
                .mul(smoothstep(0.55, 1, cover).oneMinus());
            const amount = thins
                .mul(cut)
                .mul(smoothstep(-0.03, 0.08, direction.y))
                .mul(throughWeather(shared))
                .toVar();
            const strength = clamp(max(u_hourRays.x, u_hourRays.y).mul(2.5), 0, 1);
            seen.mulAssign(shaft.oneMinus().mul(amount).mul(strength).mul(-rayLook.darkens).add(1));
            seen.addAssign(u_hourRays.mul(shaft).mul(amount));
        });
        return seen;
    })();

/**
 * TSL: `sky` behind the thin cloud that comes out high up in the evening: long combed wisps, and between them ripples like
 * the sand of a beach, lit from beneath. `drift` is how far the wind has carried the sky.
 */
export const wispsOver = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    drift: Node<'vec2'>,
    sky: Node<'vec3'>,
): Node<'vec3'> =>
    Fn(() => {
        const seen = vec3(sky).toVar();
        const { w: amount } = shared.u_hourBlush;
        If(amount.greaterThan(0.004).and(direction.y.greaterThan(0)), () => {
            const sheet = direction.xz.div(direction.y.add(0.14)).sub(drift.mul(0.35)).toVar();
            const bend = vec2(skyNoise(sheet.mul(0.5).add(3.7)), skyNoise(sheet.mul(0.5).add(61.9)))
                .sub(0.5)
                .toVar();
            const combed = sheet.add(bend.mul(1.1)).toVar();
            const along = vec2(
                combed.x.mul(0.8).add(combed.y.mul(0.6)),
                combed.y.mul(0.8).sub(combed.x.mul(0.6)),
            ).toVar();
            const strands = skyNoise(along.mul(vec2(0.9, 5.2)))
                .mul(0.55)
                .add(skyNoise(along.mul(vec2(2.3, 15)).add(8.1)).mul(0.3))
                .add(skyNoise(along.mul(vec2(6, 34)).add(27.3)).mul(0.15));
            const gathers = skyNoise(sheet.mul(0.62).add(19.4)).toVar();
            const wisps = smoothstep(0.42, 0.8, strands).mul(smoothstep(0.46, 0.74, gathers));
            const ripples = smoothstep(
                0.5,
                0.78,
                skyNoise(along.mul(vec2(5, 11)).add(bend.mul(6)))
                    .mul(0.7)
                    .add(skyNoise(along.mul(17)).mul(0.3)),
            ).mul(smoothstep(0.52, 0.76, skyNoise(sheet.mul(0.8).add(83.2))));
            const there = clamp(wisps.add(ripples.mul(0.7)), 0, 1)
                .mul(amount)
                .mul(smoothstep(0.015, 0.14, direction.y))
                .toVar();
            // The thin edges burn, and what is thick keeps some of the night in it.
            const lit = litFromBeneath(shared, direction).mul(there.mul(-0.55).add(1.25)).add(sky.mul(0.5));
            seen.assign(mix(sky, lit, there.mul(0.8)));
        });
        return seen;
    })();

/** TSL: how low the sun stands, from 0 well up to 1 on the horizon. */
export const lowSun = (shared: SharedUniforms): Node<'float'> =>
    smoothstep(0.03, 0.3, shared.u_sunDirection.y)
        .oneMinus()
        .mul(clamp(max(shared.u_hourGlow.x, float(0)).mul(4), 0, 1));
