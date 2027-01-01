import {
    Break,
    cameraPosition,
    ceil,
    clamp,
    dot,
    exp,
    Fn,
    float,
    floor,
    If,
    int,
    ivec2,
    length,
    max,
    min,
    mix,
    mod,
    screenCoordinate,
    screenSize,
    select,
    smoothstep,
    sqrt,
    vec3,
    vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { channels, gpuChannel, particleChannels } from '../../rendering/atmosphere/atmosphereBlend';
import { afterglow, glowInHaze } from '../../rendering/eveningSky';
import { lightFieldConfig, wayBytes } from '../../rendering/lightField/bake';
import { fogLyingAt, groundMistAt, lampsInMist, throughHaze, weatheredAir } from '../../rendering/weather/weatherAir';
import type { SharedUniforms } from '../sharedUniforms';
import { clearedByLair, leftByDark, leftInLair } from './followingDark';
import { namedLoop } from './namedLoop';
import { seaOver, throughSea, underSeaOr } from './sea';
import { throughSmog } from './smog';

export const luminance = vec3(0.2126, 0.7152, 0.0722);

/** The slot of the light field that holds the chunk `position` lies in. */
export const chunkSlot = (shared: SharedUniforms, position: Node<'vec2'>): Node<'int'> => {
    const { slots } = lightFieldConfig;
    const chunk = shared.u_lightFieldSpan.x.div(slots);
    // mod() can round up to the slot count itself; never read past the last.
    const slot = ivec2(clamp(mod(floor(position.div(chunk)), slots), 0, slots - 1)).toVar();
    return slot.x.add(slot.y.mul(slots));
};

/** The floor plane of the chunk whose cells hold `position`: each chunk is baked for the heights about its own floor. */
export const lightFieldLevel = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> =>
    shared.u_lightFieldLevels.element(chunkSlot(shared, position));

/** Where a world position lies in the lower half of the light field's texture, which holds the light. */
const lightFieldPlace = (shared: SharedUniforms, position: Node<'vec3'>): Node<'vec3'> => {
    const span = shared.u_lightFieldSpan;
    // Layers lie by the height of the world and wrap round, so those of chunks on different levels blend height for height.
    const lowest = floor(lightFieldLevel(shared, position.xz)).add(span.y).toVar();
    const height = clamp(position.y, lowest.add(0.5), lowest.add(span.z).sub(0.5));
    const held = mod(height.sub(0.5), span.z).add(0.5);
    return vec3(position.x.div(span.x), held.div(lightFieldConfig.heldLayers * 2), position.z.div(span.x));
};

/** What the texture holds of the light at a place: fixture light in rgb, the factor on the ambient fill in a. */
const lightHeldAt = (shared: SharedUniforms, place: Node<'vec3'>): Node<'vec4'> => {
    const texel = shared.u_lightField.sample(place).level(float(0)).toVar();
    const light = texel.rgb.mul(texel.rgb).mul(shared.u_lightFieldSpan.w).mul(shared.u_lightFieldStrength);
    return vec4(light, texel.a.mul(2));
};

/** The light field at a world position: fixture light in rgb, the factor on the ambient fill in a. */
export const sampleLightField = (shared: SharedUniforms, position: Node<'vec3'>): Node<'vec4'> =>
    lightHeldAt(shared, lightFieldPlace(shared, position));

/** How much more of the lamps' light a surface takes that faces the way all of it comes from, and how much less one turned away. */
export const facingShare = 0.8;

/**
 * The light field as a surface facing `normal` takes it at a world position: more of it the more it faces where the lamps and
 * the lit walls are. Light that comes from all round is the same to every side.
 */
export const lightFieldOn = (shared: SharedUniforms, position: Node<'vec3'>, normal: Node<'vec3'>): Node<'vec4'> => {
    const place = lightFieldPlace(shared, position).toVar();
    const field = lightHeldAt(shared, place).toVar();
    const held = shared.u_lightField.sample(place.add(vec3(0, 0.5, 0))).level(float(0)).rgb;
    const way = held.mul(255).sub(wayBytes.middle).div(wayBytes.span);
    return vec4(field.rgb.mul(dot(way, normal).mul(facingShare).add(1)), field.a);
};

/** Where a world point falls in the atmosphere map. */
const airCoordinates = (shared: SharedUniforms, position: Node<'vec2'>): Node<'vec2'> =>
    position.sub(shared.u_atmosphereWindow.xy).div(shared.u_atmosphereWindow.z);

/** Layer `layer` of the atmosphere map at a world point, as it lies in the map, unweathered. */
const rawLayer = (shared: SharedUniforms, position: Node<'vec2'>, layer: number): Node<'vec4'> =>
    shared.u_atmosphere.sample(airCoordinates(shared, position)).depth(int(layer)).level(float(0));

/** Component `index` of a vector: 0 x, 1 y, 2 z, 3 w. */
const componentOf = (vector: Node<'vec4'>, index: number): Node<'float'> =>
    [vector.x, vector.y, vector.z, vector.w][index];

/** A channel of the atmosphere map at a world point, as it lies in the map. */
export const airChannel = (shared: SharedUniforms, position: Node<'vec2'>, channel: number): Node<'float'> => {
    const { layer, component } = gpuChannel(channel);
    return componentOf(rawLayer(shared, position, layer), component);
};

/** How open to the sky a world point is, from 0 under a roof to 1 out in the weather. */
export const openAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> =>
    airChannel(shared, position, channels.open);

/**
 * Layer `layer` of the air at a world point (see `channels` in atmosphereBlend.ts): 0 sky fill, 1 ground fill and reflection, 2 sun and exposure, 3 fog colour and density, 4 zenith and stars,
 * 5 onwards how thick each kind of particle hangs (`particleChannels`). The first four take the weather, as
 * far as the place is open to the sky (`weatherAir.ts`): `open`, for a caller that has read it already.
 */
export const atmosphereLayer = (
    shared: SharedUniforms,
    position: Node<'vec2'>,
    layer: number,
    open: Node<'float'> = openAt(shared, position),
): Node<'vec4'> => {
    if (layer > 3) return rawLayer(shared, position, layer);

    return Fn(() => {
        const air = rawLayer(shared, position, layer).toVar();
        const exposed = open.toVar();
        // Under a roof the weather changes nothing, so its banks and flashes are not worked out.
        If(exposed.greaterThan(0), () => {
            if (layer === 3) air.assign(weatheredHazeAt(shared, position, air, exposed, fogLyingAt(shared, position)));
            else air.assign(weatheredAir(shared, air, layer, exposed));
        });
        return air;
    })();
};

/** The haze at a world point under the weather, `air` as the map has it there, the fog lying as `lies` says. */
const weatheredHazeAt = (
    shared: SharedUniforms,
    position: Node<'vec2'>,
    air: Node<'vec4'>,
    open: Node<'float'>,
    lies: Node<'vec3'>,
): Node<'vec4'> => {
    const fill = vec3(0).toVar();
    // Only haze that glows is lit by the sky.
    If(shared.u_weatherGlow.greaterThan(0), () => {
        fill.assign(rawLayer(shared, position, 0).rgb);
    });
    return weatheredAir(shared, air, 3, open, fill, lies);
};

/** How many metres of sea lie over a world point: 0 out of the water, and anywhere that is not the sea's. */
export const seaDepthAt = (shared: SharedUniforms, position: Node<'vec3'>): Node<'float'> =>
    Fn(() => {
        const depth = float(0).toVar();
        If(shared.u_sea.y.greaterThan(0).and(position.y.lessThan(shared.u_sea.x)), () => {
            depth.assign(seaOver(shared, position.y, airChannel(shared, position.xz, channels.sea)));
        });
        return depth;
    })();

/** How thick the rain hangs at a world point, for the drops that ring puddles and pools. */
export const rainAt = (shared: SharedUniforms, position: Node<'vec2'>): Node<'float'> => {
    const { layer, component } = gpuChannel(particleChannels.rain);
    return componentOf(atmosphereLayer(shared, position, layer), component);
};

/** How brightly the light of lamps, as the light field holds it, lights the haze it falls through. */
const hazeOfLamps = 0.6;

/**
 * How brightly haze where the light field reads `field` is lit, as a factor on its colour: dark in an unlit wing,
 * glowing under working lights. Past the chunks the light field holds (`beyond` 1), the haze keeps its own colour.
 */
const hazeLight = (field: Node<'vec4'>, beyond: Node<'float'>): Node<'float'> => {
    const lit = clamp(field.a.add(dot(field.rgb, luminance).mul(hazeOfLamps)), 0.07, 1.05);
    return mix(lit, 1, beyond);
};

/**
 * What is left of something glowing `depth` metres in front of the eye after the haze where the player stands:
 * 1 close by, falling as exponential-squared fog does. For glowing air and particles, which are added over the
 * scene and so are fogged by fading rather than by the haze's own colour.
 */
export const fadeIntoHaze = (shared: SharedUniforms, depth: Node<'float'>): Node<'float'> => {
    const optical = shared.u_fogDensity.mul(max(depth.sub(shared.u_shelteredReach), 0));
    return exp(optical.mul(optical).negate());
};

/**
 * Stretches of the view ray the haze is marched through: one for every `stretch` metres, or `misty` metres where mist lies
 * over the ground, from `fewest` to `most`, or to `walled` where the haze hangs in walls, since each then reads how they
 * lie as well. Close by there is too little haze for more to show, and once less than `swallowed` of the light behind comes
 * through, nothing more is looked for.
 */
const fogSteps = { stretch: 3, misty: 1.5, fewest: 2, most: 6, walled: 5, swallowed: 0.008 } as const;

/** The glow of the lamps round a point in the sea, out as far as the light field is read. */
export const lampsInSea =
    (shared: SharedUniforms) =>
    (point: Node<'vec3'>): Node<'vec3'> => {
        const near = smoothstep(40, 64, length(point.sub(cameraPosition))).oneMinus();
        return sampleLightField(shared, point).rgb.mul(0.09).mul(near);
    };

/**
 * What lies between the eye and `position`: the haze of the places the look crosses, or, for an eye under it, the sea.
 * What `shinesInTheDark` keeps its light in the dark that follows, and what is not `fromSea` is never seen from under it.
 */
export const applyAtmosphericFog = (
    shared: SharedUniforms,
    color: Node<'vec3'>,
    position: Node<'vec3'>,
    { shinesInTheDark = false, fromSea = true }: { shinesInTheDark?: boolean; fromSea?: boolean } = {},
): Node<'vec3'> => {
    const left = () => (shinesInTheDark ? 1 : leftByDark(shared, position.xz).mul(leftInLair(shared, position)));
    const dry = () => throughAir(shared, color, position, left());
    if (!fromSea) return dry();

    return underSeaOr(shared, () => throughSea(shared, color, position, lampsInSea(shared)).mul(left()), dry);
};

/** `color` at `position` through the works' smog, which hangs over the open air and the works themselves. */
export const smogBefore = (shared: SharedUniforms, color: Node<'vec3'>, position: Node<'vec3'>): Node<'vec3'> =>
    throughSmog(shared, color, position, () => {
        const { layer, component } = gpuChannel(channels.smog);
        const air = rawLayer(shared, position.xz, layer).toVar();
        return max(componentOf(air, component), componentOf(air, gpuChannel(channels.open).component));
    });

/**
 * The haze of a view: a picture `across` by `down`, in `deep` layers, closer together near by, out to `far` metres
 * from where the haze begins, which is past the corners of the view.
 */
export const hazeGridConfig = { across: 160, down: 90, deep: 56, far: 260 } as const;

/** What has been gone through of the haze along a look: how thick it was, what it lets through, and the light it adds. */
type AirCrossed = {
    opticalDepth: Node<'float'>;
    transmittance: Node<'float'>;
    scattered: Node<'vec3'>;
    /** What the haze out in the open takes on of the evening's light that way. */
    evening: Node<'vec3'>;
};

/** The air along a look `way` from the eye, a unit vector, before any of it is crossed. */
export const clearAir = (shared: SharedUniforms, way: Node<'vec3'>): AirCrossed => ({
    evening: afterglow(shared, way).mul(glowInHaze).toVar(),
    opticalDepth: float(0).toVar(),
    transmittance: float(1).toVar(),
    scattered: vec3(0).toVar(),
});

/** A stretch of a look, all in metres from the eye: its middle, `point`, lies `distance` off. */
type Stretch = { point: Node<'vec3'>; distance: Node<'float'>; from: Node<'float'>; to: Node<'float'> };

/**
 * Takes `air` on through the haze over one stretch of a look, which dims what lies behind it and adds its own lit haze, so
 * looking from a dark street into a sandstorm shows the street's night first and the desert's glow beyond. Mist out in the
 * weather is lit by the sky as well as the lamps (`u_weatherGlow`), so fog in a dark wood is a pale wall rather than a black
 * one. Low over the ground it lies thicker, and lamps glow into it. The dark that follows takes the light of both.
 */
export const hazeOver = (
    shared: SharedUniforms,
    { opticalDepth, transmittance, scattered, evening }: AirCrossed,
    { point, distance, from, to }: Stretch,
): void => {
    const open = openAt(shared, point.xz).toVar();
    const fog = rawLayer(shared, point.xz, 3).toVar();
    const mist = float(0).toVar();
    If(open.greaterThan(0), () => {
        const lies = fogLyingAt(shared, point.xz).toVar();
        fog.assign(weatheredHazeAt(shared, point.xz, fog, open, lies));
        mist.assign(groundMistAt(shared, point, open, lies));
    });
    const thinning = exp(max(point.y.sub(shared.u_hazeBase).sub(4), 0).negate().mul(shared.u_atmosphereWindow.w));
    const density = fog.a.mul(thinning).add(mist).mul(clearedByLair(shared, point));
    // In a cabin the haze begins outside its walls: only what of this stretch lies past them has any in it.
    const past = clamp(to.sub(shared.u_shelteredReach), 0, to.sub(from));
    opticalDepth.addAssign(density.mul(past));
    const remaining = throughHaze(shared, opticalDepth).toVar();
    const field = sampleLightField(shared, point).toVar();
    const beyond = smoothstep(40, 64, distance).toVar();
    const lit = mix(hazeLight(field, beyond), 1, shared.u_weatherGlow.mul(open));
    const lamps = lampsInMist(shared, field.rgb, open).mul(beyond.oneMinus());
    scattered.addAssign(
        transmittance
            .sub(remaining)
            .mul(fog.rgb.mul(lit).add(lamps).add(evening.mul(open)))
            .mul(leftByDark(shared, point.xz))
            .mul(leftInLair(shared, point)),
    );
    transmittance.assign(remaining);
};

/** The haze along `ray` from the eye, marched through every place it crosses. */
const marchHaze = (shared: SharedUniforms, ray: Node<'vec3'>): Node<'vec4'> => {
    const rayLength = length(ray).toVar();
    const stretch = select(shared.u_groundMist.greaterThan(0), fogSteps.misty, fogSteps.stretch);
    const most = select(shared.u_fogWalls.z.greaterThan(0), fogSteps.walled, fogSteps.most);
    const steps = clamp(ceil(rayLength.div(stretch)), fogSteps.fewest, most).toVar();
    const stepLength = rayLength.div(steps).toVar();
    const air = clearAir(shared, ray.div(max(rayLength, 1e-3)));
    namedLoop('fogStep', { start: 0, end: fogSteps.most }, (i) => {
        If(float(i).greaterThanEqual(steps).or(air.transmittance.lessThan(fogSteps.swallowed)), () => {
            Break();
        });
        const along = float(i).add(0.5).div(steps).toVar();
        hazeOver(shared, air, {
            point: cameraPosition.add(ray.mul(along)).toVar(),
            distance: rayLength.mul(along),
            from: stepLength.mul(float(i)),
            to: stepLength.mul(float(i).add(1)),
        });
    });
    return vec4(air.scattered, air.transmittance);
};

/** The haze along `ray` from the eye as the grid of the view being drawn holds it. */
const gatheredHaze = (
    shared: SharedUniforms,
    grid: NonNullable<SharedUniforms['u_hazeGrid']>,
    ray: Node<'vec3'>,
): Node<'vec4'> => {
    const { deep, far } = hazeGridConfig;
    const layers = sqrt(max(length(ray).sub(shared.u_shelteredReach), 0).div(far))
        .mul(deep)
        .toVar();
    // Each layer holds the haze as far as its far side.
    const at = vec3(screenCoordinate.xy.div(screenSize), layers.sub(0.5).div(deep));
    return mix(vec4(0, 0, 0, 1), grid.sample(at).level(float(0)), min(layers, 1));
};

/** `color` at `position` through the smog and the haze before it, `left` of it by the dark that follows. */
const throughAir = (
    shared: SharedUniforms,
    color: Node<'vec3'>,
    position: Node<'vec3'>,
    left: Node<'float'> | number,
): Node<'vec3'> => {
    const ray = position.sub(cameraPosition).toVar();
    const grid = shared.u_hazeGrid;
    const haze = (grid ? gatheredHaze(shared, grid, ray) : marchHaze(shared, ray)).toVar();
    return smogBefore(shared, color, position).mul(haze.a).mul(left).add(haze.rgb);
};
