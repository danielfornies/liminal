import {
    atan,
    clamp,
    dot,
    exp,
    float,
    If,
    length,
    luminance,
    max,
    mix,
    normalize,
    pow,
    sin,
    smoothstep,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../../materials/sharedUniforms';
import { skyNoise } from '../skyNoise';
import { lightningColor, towardStrike } from './weatherAir';

const frontConfig = {
    /**
     * The wall of dust or snow: how high it reaches as it arrives, in radians, how far round to either side it stretches at
     * first and at last, as the cosine of the way off its middle, and how fast it boils over.
     */
    wall: { highest: 0.62, stretches: [0.45, -0.75], boils: 0.035 },
    /**
     * The shelf of cloud: how far upwind its edge lies at first and as it has passed over, in heights of the cloud, how close
     * its tiers lie, and how far its edge bows back to either side.
     */
    shelf: { from: 11, to: -2.5, tiers: 13, bows: 0.009 },
} as const;

/** TSL: lumps heaped on lumps, from 0 to 1, at a point of the front's face. */
const heaped = (at: Node<'vec2'>): Node<'float'> =>
    skyNoise(at)
        .mul(0.5)
        .add(skyNoise(at.mul(2.3).add(17.3)).mul(0.29))
        .add(skyNoise(at.mul(5.1).add(5.9)).mul(0.21));

/** A look at the front: how far round from its middle, in radians, how high, and what is seen without it. */
type FrontView = { direction: Node<'vec3'>; aside: Node<'float'>; facing: Node<'float'>; haze: Node<'vec3'> };

/** The sky a front stands before along a look at it. */
type FrontSky = { haze: Node<'vec3'>; zenith: Node<'vec3'>; bolt: Node<'float'> };

/** TSL: the wall of dust or snow, climbing the sky as it comes, its top heaped up and boiling. In `w`, how far it hides the sky. */
const wallOf = (shared: SharedUniforms, { direction, aside, facing, haze }: FrontView): Node<'vec4'> => {
    const { u_front, u_frontLook, u_time, u_openSun } = shared;
    const { highest, stretches, boils } = frontConfig.wall;
    const wall = vec4(0).toVar();
    const comes = u_front.z.toVar();
    const up = atan(direction.y, length(direction.xz)).toVar();
    // It stands low and far for a long while, then rises quickly over the last of its way.
    const reach = comes.mul(comes).mul(highest).add(0.035);
    const edge = mix(stretches[0], stretches[1], comes).toVar();
    const crest = skyNoise(vec2(aside.mul(2.1).add(3.7), u_time.mul(0.012)));
    const top = reach
        .mul(crest.mul(0.75).add(0.55))
        .mul(smoothstep(edge, edge.add(0.6), facing))
        .toVar();
    If(up.lessThan(top.mul(1.35).add(0.01)).and(top.greaterThan(0.004)), () => {
        // Its lumps grow as it nears, and roll up its face and over.
        const at = vec2(aside, up.mul(1.25))
            .mul(mix(15, 4.2, pow(comes, 0.6)))
            .add(vec2(u_time.mul(boils), u_time.mul(boils * -3)))
            .toVar();
        const lumps = heaped(at).toVar();
        const high = clamp(up.div(max(top, 1e-3)), 0, 1.4).toVar();
        const solid = smoothstep(0, 0.16, float(1).sub(high).add(lumps.sub(0.5).mul(0.62)));
        // Each lump is lit from above and from the side, and shades the one under it.
        const relief = lumps.sub(heaped(at.add(vec2(0.16, 0.3)))).mul(2.6);
        const shade = clamp(relief.add(high.mul(0.6)).add(0.26), 0.1, 1.1);
        // The thicker the colour it brings, the deeper it stands: sand brown, snow still white.
        const body = haze.mul(u_frontLook.xyz).mul(u_frontLook.xyz).add(u_openSun.mul(haze).mul(0.06));
        // Far off it pales into the air before it, as its foot always does.
        const paled = mix(haze, body.mul(shade), mix(0.55, 0.95, comes));
        const foot = exp(max(up, 0).mul(-26)).mul(0.35);
        wall.assign(vec4(mix(paled, haze, foot), solid));
    });
    return wall;
};

/**
 * TSL: the shelf of cloud along the edge of a storm, `zenith` over it: a lid that slides over the land, its edge drawn out
 * in tiers, one under another, and ragged beneath. In `w`, how far it hides the sky.
 */
const shelfOf = (
    shared: SharedUniforms,
    { direction, haze }: FrontView,
    { zenith, bolt }: Pick<FrontSky, 'zenith' | 'bolt'>,
): Node<'vec4'> => {
    const { u_front, u_frontLook, u_time } = shared;
    const { from, to, tiers, bows } = frontConfig.shelf;
    const shelf = vec4(0).toVar();
    If(direction.y.greaterThan(0.004), () => {
        // Where the ray meets the lid, in heights of it: how far upwind, and how far along its edge.
        const on = direction.xz.div(direction.y.add(0.02)).toVar();
        const upwind = dot(on, u_front.xy).toVar();
        const along = on.x.mul(u_front.y).sub(on.y.mul(u_front.x)).toVar();
        // The edge bows towards the eye in the middle and wanders along its length.
        const wanders = skyNoise(vec2(along.mul(0.3), u_time.mul(0.01)))
            .sub(0.5)
            .mul(1.4);
        const edge = mix(from, to, u_front.z).add(along.mul(along).mul(bows).min(9)).add(wanders);
        const past = upwind.sub(edge).toVar();
        If(past.greaterThan(-0.6), () => {
            const drawn = vec2(along.mul(0.5), past.mul(1.7).sub(u_time.mul(0.02)));
            const torn = heaped(drawn).toVar();
            const inside = past.add(torn.sub(0.5).mul(0.9)).toVar();
            // Tiers near the edge, closest together at its lip, giving way to torn cloud behind.
            const tier = sin(pow(max(inside, 0).add(0.02), 0.6).mul(tiers).add(torn.mul(1.8)))
                .mul(0.5)
                .add(0.5);
            const lip = exp(max(inside, 0).mul(-0.75)).toVar();
            // So deep a cloud lets no blue through: it is grey under any sky.
            const above = mix(zenith, vec3(luminance(zenith)), 0.75).toVar();
            const air = mix(haze, vec3(luminance(haze)), 0.45).toVar();
            const dark = above.mul(0.1).add(air.mul(u_frontLook.xyz).mul(0.09)).toVar();
            const pale = above.mul(0.3).add(air.mul(0.4));
            const lit = mix(torn.mul(torn).mul(0.3), tier.mul(tier).mul(0.6).add(lip.mul(0.12)), lip);
            // Behind it, low down, the light comes grey and green through the rain.
            const far = smoothstep(1.6, 9, past.add(torn.mul(2.5)));
            const cloud = mix(mix(dark, pale, lit), air.mul(vec3(0.7, 0.86, 0.76)), far);
            // Lightning goes about in its belly, lighting the tiers round it, and falls through the rain beneath.
            const lightUp = pow(towardStrike(shared, direction), 16).mul(lit.add(0.3)).mul(shared.u_weatherFlash.w);
            const struck = lightningColor.mul(lightUp.mul(0.7).add(bolt.mul(far).mul(0.6)));
            shelf.assign(vec4(cloud.add(struck), smoothstep(0, 0.22, inside)));
        });
    });
    return shelf;
};

/**
 * TSL: the `sky` along `direction` with the front of the next weather (`u_front`) before it, `haze` the air it is seen
 * against, `zenith` the sky's own colour overhead and `bolt` how bright a bolt of lightning is there. With no front it costs one comparison.
 */
export const frontOver = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    { haze, zenith, bolt }: FrontSky,
    sky: Node<'vec3'>,
): Node<'vec3'> => {
    const { u_front, u_frontLook } = shared;
    const seen = sky.toVar();
    If(u_front.w.greaterThan(0.002), () => {
        const flat = normalize(direction.xz.add(1e-5)).toVar();
        const facing = dot(flat, u_front.xy).toVar();
        const aside = atan(flat.x.mul(u_front.y).sub(flat.y.mul(u_front.x)), facing).toVar();
        const view = { direction, aside, facing, haze };
        const front = vec4(0).toVar();
        If(u_frontLook.w.greaterThan(0.5), () => {
            front.assign(shelfOf(shared, view, { zenith, bolt }));
        }).Else(() => {
            front.assign(wallOf(shared, view));
        });
        seen.assign(mix(sky, front.rgb, front.a.mul(u_front.w)));
    });
    return seen;
};
