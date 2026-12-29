import { DoubleSide } from 'three';
import {
    abs,
    cameraPosition,
    cameraProjectionMatrix,
    clamp,
    dot,
    exp,
    Fn,
    float,
    If,
    length,
    max,
    min,
    mix,
    modelViewMatrix,
    normalize,
    positionLocal,
    positionWorld,
    pow,
    reflect,
    smoothstep,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu';
import { afterglow } from '../rendering/eveningSky';
import { normalOf, type SeaPoint, type Surge, surgeAt } from '../rendering/sea/swell';
import { horizonAir, horizonReach, skyAir } from '../rendering/skyAir';
import { throughHaze } from '../rendering/weather/weatherAir';
import { atmosphereLayer, lampsInSea, sampleLightField } from './nodes/air';
import { leftByDark } from './nodes/followingDark';
import { isEyeUnderSea, seaWithoutEnd, throughSea } from './nodes/sea';
import type { SharedUniforms } from './sharedUniforms';

/**
 * How the sea looks from over it. `clears` is how much of the light coming up through it each metre takes; `fades` how
 * far off, in metres, the haze has it, times the haze's thickness; `ripples` the sizes its fine ripples are laid at, in
 * metres, how fast they drift and how steep they are.
 */
const oceanLook = {
    clears: 0.75,
    fades: 3.4,
    ripples: [
        { meters: 7.3, drift: [0.031, 0.019], steepness: 0.34 },
        { meters: 23, drift: [-0.011, 0.017], steepness: 0.3 },
        { meters: 97, drift: [0.004, -0.003], steepness: 0.22 },
    ],
    foam: { meters: 5.2, coarse: 17 },
} as const;

/** How much of the sea, and of what floats on it, the haze has `distance` metres off, where it lies `thick` to the metre. */
export const seaVeil = (distance: Node<'float'>, thick: Node<'float'>): Node<'float'> =>
    exp(pow(distance.mul(thick).div(oceanLook.fades), 0.9).negate()).oneMinus();

/**
 * How much of the water close by the haze has: as much as of the rocks and the sand beside it, up to `within` metres, or in
 * fog its foam lies dark on a white shore. The mist low over the ground adds `mist` to the haze a metre.
 */
const nearHaze = { within: 40, mist: 0.05 } as const;

const nearVeil = (shared: SharedUniforms, distance: Node<'float'>, thick: Node<'float'>): Node<'float'> => {
    const density = thick.add(shared.u_groundMist.mul(nearHaze.mist));
    return throughHaze(shared, min(distance, nearHaze.within).mul(density)).oneMinus();
};

/** What the chart says of the sea at a world point, as the tide has it. */
const chartAt = (shared: SharedUniforms, at: Node<'vec2'>): SeaPoint => {
    const { u_seaWindow, u_seaChart, u_seaTide } = shared;
    const texel = u_seaChart.sample(at.sub(u_seaWindow.xy).mul(u_seaWindow.z)).level(float(0)).toVar();
    return {
        depth: texel.x.sub(u_seaTide.x),
        out: texel.y.sub(u_seaTide.y),
        atRest: texel.y,
        outward: texel.zw,
    };
};

/** The sky one way from the sea, plainly: its haze low down, its zenith overhead, its cloud over both, and its sun. */
export const skyIn = (
    shared: SharedUniforms,
    direction: Node<'vec3'>,
    gloss: Node<'float'>,
    haze: Node<'vec3'>,
): Node<'vec3'> => {
    const eye = cameraPosition.xz;
    const zenith = skyAir(shared, eye, 1).rgb.toVar();
    const sun = skyAir(shared, eye, 2).toVar();
    const up = max(direction.y, 0);
    const evening = afterglow(shared, direction).toVar();
    const clear = mix(haze, zenith, exp(up.mul(-3.4)).oneMinus()).add(evening);
    const clouded = zenith.mul(0.5).add(haze.mul(0.6)).add(evening.mul(0.6));
    const open = clamp(sun.a, 0, 1).oneMinus().toVar();
    const towards = max(dot(direction, shared.u_sunDirection), 0);
    const glitter = pow(towards, mix(60, 700, gloss))
        .mul(mix(0.6, 2.6, gloss))
        .add(pow(towards, 9).mul(0.12));
    return mix(clouded, clear, open.mul(0.8).add(0.2)).add(sun.rgb.mul(glitter).mul(open.mul(0.9).add(0.1)));
};

/** The slope of the fine ripples at a point, each size drifting its own way; the finest are lost with distance. */
const ripplesAt = (shared: SharedUniforms, at: Node<'vec2'>, distance: Node<'float'>): Node<'vec2'> => {
    const slope = vec2(0).toVar();
    for (const { meters, drift, steepness } of oceanLook.ripples) {
        const read = shared.u_seaPattern.sample(at.div(meters).add(shared.u_time.mul(vec2(...drift))));
        const near = smoothstep(meters * 5, meters * 26, distance).oneMinus();
        slope.addAssign(
            read.zw
                .sub(0.5)
                .mul(steepness * 2)
                .mul(near),
        );
    }
    return slope;
};

/** How thick foam lies at a point, from 0 to 1: tumbling at the breakers' crests, trailing behind, and at the edge. */
const foamAt = (shared: SharedUniforms, at: Node<'vec2'>, { depth, out }: SeaPoint, surge: Surge): Node<'float'> => {
    const { u_seaPattern, u_time } = shared;
    const { meters, coarse } = oceanLook.foam;
    const drift = u_time.mul(0.012);
    const fine = u_seaPattern.sample(at.div(meters).add(vec2(drift, drift.mul(-0.7)))).toVar();
    const broad = u_seaPattern.sample(at.div(coarse).sub(vec2(drift.mul(0.4), drift.mul(0.3)))).toVar();
    const breaking = smoothstep(0.1, 0.3, surge.rise).toVar();
    // A crest tumbles where the unevenness lets it, and leaves its lace behind until the next.
    const tumbling = exp(surge.behind.mul(-9)).add(smoothstep(0.94, 1, surge.behind));
    const uneven = smoothstep(0.3, 0.7, broad.y).toVar();
    const crest = tumbling.mul(breaking).mul(uneven.mul(0.7).add(0.45));
    const trail = exp(surge.behind.mul(-2.4)).mul(breaking).mul(0.62).mul(uneven.mul(0.6).add(0.5));
    const surfZone = smoothstep(-1, 3, out).mul(smoothstep(12, 26, out).oneMinus());
    const wash = surfZone.mul(0.42).mul(uneven.mul(0.7).add(0.4));
    const edge = smoothstep(0.02, 0.3, depth.add(surge.height)).oneMinus().mul(0.8);
    const caps = smoothstep(0.62, 0.95, surge.swell.add(broad.y.sub(0.5).mul(0.7)))
        .mul(smoothstep(30, 60, out))
        .mul(0.55)
        .mul(shared.u_sea.w);
    const amount = clamp(max(max(crest, trail), max(max(wash, edge), caps)), 0, 1).toVar();
    const lace = fine.x.mul(0.75).add(broad.x.mul(0.35));
    return smoothstep(amount.oneMinus(), amount.oneMinus().add(0.35), lace.add(crest.mul(0.45)))
        .mul(smoothstep(0, 0.12, amount))
        .toVar();
};

/** The surface from under the sea: the day through a window overhead, the deep mirrored past it. */
const fromUnder = (shared: SharedUniforms, look: Node<'vec3'>, normal: Node<'vec3'>): Node<'vec4'> => {
    const facing = abs(dot(normal, look));
    const window = smoothstep(0.6, 0.74, facing).toVar();
    // Light bends flat at the surface, so the whole sky is gathered in the window.
    const bent = normalize(vec3(look.x.mul(1.33), look.y, look.z.mul(1.33)).add(vec3(normal.x, 0, normal.z).mul(0.5)));
    const haze = skyAir(shared, cameraPosition.xz.add(bent.xz.mul(60)), 0).rgb.toVar();
    const day = skyIn(shared, bent, float(0.4), haze).mul(1.15);
    const lampsAt = lampsInSea(shared);
    const deep = seaWithoutEnd(shared, vec3(look.x, look.y.negate(), look.z), lampsAt).add(shared.u_seaLight.mul(0.12));
    return vec4(throughSea(shared, mix(deep, day, window), positionWorld, lampsAt), mix(0.97, 0.82, window));
};

/** A point of the surface as the eye over it finds it: `at` is where it lies at rest. */
type Seen = {
    point: SeaPoint;
    wave: Surge;
    distance: Node<'float'>;
    look: Node<'vec3'>;
    slope: Node<'vec2'>;
    at: Node<'vec2'>;
    /** The air its far reaches are lost in: see `horizonAir`. */
    haze: Node<'vec4'>;
};

/** The surface from over it, `rgb` its light and `a` how much it hides of the bed. */
const fromOver = (shared: SharedUniforms, { point, wave, distance, look, slope, at, haze }: Seen): Node<'vec4'> => {
    const normal = normalOf(slope).toVar();
    // At a glancing look only the faces turned to the eye are seen, which mirror less than level water would.
    const facing = max(dot(normal, look.negate()), 0).add(0.055).toVar();
    const mirrored = pow(clamp(facing.oneMinus(), 0, 1), 5)
        .mul(0.96)
        .add(0.02)
        .toVar();
    const gloss = smoothstep(20, 220, distance).oneMinus();
    const bounce = reflect(look, normal).toVar();
    const sky = skyIn(
        shared,
        normalize(vec3(bounce.x, abs(bounce.y).add(smoothstep(10, 160, distance).mul(0.2).add(0.03)), bounce.z)),
        gloss,
        haze.rgb,
    );
    const water = max(point.depth.add(wave.height), 0).toVar();
    const down = max(look.y.negate(), 0.05);
    // The look bends down as it goes in, so the way through the water is never much longer than it is deep.
    const path = water.div(max(down.mul(0.75).add(0.35), 0.35));
    const shown = exp(path.mul(-oceanLook.clears)).toVar();
    const field = sampleLightField(shared, positionWorld.add(vec3(0, 0.4, 0))).toVar();
    const lamps = field.rgb.mul(smoothstep(40, 64, distance).oneMinus()).toVar();
    // A breaker's back lets the light through it, thin and green.
    const thin = smoothstep(0.02, 0.34, wave.height)
        .mul(smoothstep(4, 10, point.out))
        .mul(0.8);
    const body = shared.u_seaLight
        .mul(smoothstep(0.2, 14, water).mul(-0.55).add(1).add(thin))
        .add(lamps.mul(0.05))
        .mul(shown.oneMinus());
    const fill = atmosphereLayer(shared, at, 0).rgb.add(atmosphereLayer(shared, at, 2).rgb.mul(0.35));
    const white = foamAt(shared, at, point, wave);
    // Far off it is never darker than the sky over it, or foam by a darker shore would lie on the sea as holes.
    const froth = max(fill.mul(0.27), sky.mul(smoothstep(16, 56, distance).mul(0.45))).add(lamps.mul(0.3));
    const covered = mix(mirrored.add(shown.oneMinus().mul(mirrored.oneMinus())), 1, white.mul(0.92)).toVar();
    const added = mix(
        body.mul(mirrored.oneMinus()).add(sky.mul(mirrored)).add(lamps.mul(mirrored).mul(0.15)),
        froth,
        white.mul(0.92),
    );
    const veil = max(seaVeil(distance, haze.a), nearVeil(shared, distance, haze.a)).toVar();
    const alpha = mix(covered, 1, veil).toVar();
    const colour = mix(added.div(max(covered, 0.02)), haze.rgb, veil);
    // Where the last of a wave runs out, it thins to nothing.
    return vec4(colour, alpha.mul(smoothstep(-0.02, 0.05, water)));
};

/**
 * The land that goes on behind a shore past the last stand-in, which would else end there with the sky under it: from how
 * far off it is drawn, in metres, how dark it lies before the haze, and how wide its heaths and fields are.
 */
const farLand = { from: 84, shade: [0.5, 0.47, 0.4], patches: 190 } as const;

const landFarOff = (
    shared: SharedUniforms,
    at: Node<'vec2'>,
    distance: Node<'float'>,
    haze: Node<'vec4'>,
): Node<'vec4'> => {
    const patch = shared.u_seaPattern.sample(at.div(farLand.patches)).x;
    const land = haze.rgb.mul(vec3(...farLand.shade)).mul(patch.mul(0.5).add(0.75));
    return vec4(mix(land, haze.rgb, seaVeil(distance, haze.a)), 1);
};

/**
 * The air the horizon is lost in one way from the eye, and how thick the haze is on the way `off` to a point of the sea: a
 * bank of fog before the eye has the water behind it as it has the rocks, or foam lies dark on a white sea.
 */
const hazeOverSea = (shared: SharedUniforms, off: Node<'vec2'>): Node<'vec4'> => {
    const air = horizonAir(shared, normalize(off.add(1e-4))).toVar();
    const halfWay = skyAir(shared, cameraPosition.xz.add(off.mul(0.5)), 0).a;
    return vec4(air.rgb, mix(halfWay, air.a, smoothstep(horizonReach * 0.4, horizonReach, length(off))));
};

/**
 * The sea's surface: the sky in its swell and its breakers, the bed showing through where it is shallow, foam where it
 * breaks, and out to a horizon in the haze. From under it, the day comes in through a window overhead, and past that
 * it mirrors the deep.
 */
export const createOceanMaterial = (shared: SharedUniforms): MeshBasicNodeMaterial => {
    const { u_sea, u_time } = shared;
    const material = new MeshBasicNodeMaterial({
        name: 'ocean',
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
    });
    const rest = varying(positionLocal.xz.add(cameraPosition.xz), 'v_seaAt');
    const horizon = varying(hazeOverSea(shared, positionLocal.xz), 'v_seaHorizon');
    material.positionNode = Fn(() => {
        const at = positionLocal.xz.add(cameraPosition.xz).toVar();
        const { height } = surgeAt(at, chartAt(shared, at), u_time, u_sea.w);
        // Far off the swell is only shading: the mesh there is too coarse to carry it.
        const carried = smoothstep(70, 160, length(positionLocal.xz)).oneMinus();
        return vec3(positionLocal.x, height.mul(carried), positionLocal.z);
    })();
    // It runs on far past all that is drawn, so there it lies just inside the far plane, before the sky.
    material.vertexNode = Fn(() => {
        const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionLocal, 1)).toVar();
        return vec4(clip.xy, min(clip.z, clip.w.mul(0.99995)), clip.w);
    })();
    material.outputNode = Fn(() => {
        const ray = positionWorld.sub(cameraPosition).toVar();
        const chart = chartAt(shared, rest);
        const point: SeaPoint = {
            depth: chart.depth.toVar(),
            out: chart.out.toVar(),
            atRest: chart.atRest.toVar(),
            outward: chart.outward.toVar(),
        };
        const isLand = point.depth.lessThan(-0.45).toVar();
        // Close by the land itself is there, and to an eye lower than the sea it would hang in the sky.
        const isNear = length(ray.xz).lessThan(farLand.from).or(ray.y.greaterThan(0));
        isLand.and(isNear).discard();
        const wave = surgeAt(rest, point, u_time, u_sea.w);
        const distance = length(ray).toVar();
        const look = ray.div(distance).toVar();
        const slope = wave.slope.add(ripplesAt(shared, rest, distance).mul(u_sea.w)).toVar();
        const seen = vec4(0).toVar();
        If(isEyeUnderSea(shared), () => {
            seen.assign(fromUnder(shared, look, normalOf(slope, 0.7)));
        })
            .ElseIf(isLand, () => {
                seen.assign(landFarOff(shared, rest, distance, horizon));
            })
            .Else(() => {
                seen.assign(fromOver(shared, { point, wave, distance, look, slope, at: rest, haze: horizon }));
            });
        return vec4(seen.rgb.mul(leftByDark(shared, rest)), seen.a.mul(u_sea.y));
    })();

    return material;
};
