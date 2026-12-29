import { cameraPosition, clamp, exp, float, int, max, min, mix, select, smoothstep, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { afterglow, glowInHaze } from './eveningSky';
import { weatheredSky } from './weather/weatherAir';

/**
 * The sky's soft copy of the air (see `skyChannels` in AtmosphereMap.ts) at a world point: 0 haze colour and
 * density, 1 zenith and stars, 2 sun (or moon) and cloud cover, each under the weather (`weatherAir.ts`); 3
 * the structure beyond, the sea of cloud and the height of its base; 4 the auroras, the city beyond and how open the
 * place is to the sky.
 */
export const skyAir = (shared: SharedUniforms, position: Node<'vec2'>, layer: number): Node<'vec4'> => {
    const coordinates = position.sub(shared.u_atmosphereWindow.xy).div(shared.u_atmosphereWindow.z);
    const air = shared.u_skyAir.sample(coordinates).depth(int(layer)).level(float(0));
    return weatheredSky(shared, air, layer, position);
};

/** How clear the air of a place is, from 0 in thick haze to 1, `haze` being its layer 0 of {@link skyAir}. */
export const clearnessOf = (haze: Node<'vec4'>): Node<'float'> => smoothstep(0.012, 0.03, haze.a).oneMinus();

/** Where the haze towards the horizon is read, in metres from the eye, and how much of the way each stands for. */
const horizonReads = [
    { at: 8, over: 16 },
    { at: 30, over: 28 },
    { at: 62, over: 36 },
    { at: 100, over: 40 },
] as const;

/** How far off the haze towards the horizon is looked through, in metres: about as far as anything on land is drawn. */
export const horizonReach = horizonReads.reduce((sum, { over }) => sum + over, 0);

/**
 * The air the horizon is lost in one way from the eye, `way` a unit vector along `x` and `z`: its colour, as the sky
 * dome has it there with its mist, and how thick the haze is on the whole as far as `horizonReach`: at one point of it a
 * bank of fog before the eye would go unseen. What runs out to the horizon fades to this, or it stands
 * against the sky as a band. It is smooth all the way round, so a vertex can work it out.
 */
export const horizonAir = (shared: SharedUniforms, way: Node<'vec2'>): Node<'vec4'> => {
    const eye = cameraPosition.xz;
    const far = skyAir(shared, eye.add(way.mul(60)), 0).toVar();
    let depth: Node<'float'> = float(0);
    let left: Node<'float'> = float(1);
    let gathered: Node<'vec3'> = vec4(0).rgb;
    for (const { at, over } of horizonReads) {
        const fog = skyAir(shared, eye.add(way.mul(at)), 0).toVar();
        depth = depth.add(fog.a.mul(over)).toVar();
        const remaining = exp(depth.mul(depth).negate()).toVar();
        gathered = gathered.add(left.sub(remaining).mul(fog.rgb)).toVar();
        left = remaining;
    }
    const beyond = far.rgb.add(skyAir(shared, eye, 1).rgb.mul(0.175));
    const mist = clamp(far.a.mul(22), 0.25, 1).mul(0.6);
    const evening = afterglow(shared, vec3(way.x, 0, way.y)).mul(mix(glowInHaze, 1, left.mul(mist.oneMinus())));
    return vec4(mix(beyond.mul(left).add(gathered), far.rgb, mist).add(evening), depth.div(horizonReach));
};

/**
 * How much of what lies `distance` along a ray from the eye to `height` shows through the haze, `density`
 * per metre. The haze thins above head height, as the sky's does, but never quite goes, so the storeys
 * overhead recede into it too.
 */
export const clearThrough = (
    shared: SharedUniforms,
    distance: Node<'float'>,
    height: Node<'float'>,
    density: Node<'float'>,
) => {
    const rate = shared.u_atmosphereWindow.w;
    const low = min(cameraPosition.y, height);
    const high = max(cameraPosition.y, height);
    const rise = high.sub(low);
    const below = select(rise.lessThan(0.01), select(low.lessThan(4), 1, 0), clamp(float(4).sub(low).div(rise), 0, 1));
    const [from, to] = [max(low, 4).sub(4), max(high, 4).sub(4)];
    const above = select(
        to.sub(from).lessThan(0.5),
        exp(from.add(to).mul(0.5).mul(rate).negate()),
        exp(from.mul(rate).negate())
            .sub(exp(to.mul(rate).negate()))
            .div(rate.mul(to.sub(from))),
    );
    const thinning = mix(below.add(below.oneMinus().mul(above)), 1, 0.35);
    const depth = density.mul(distance).mul(thinning);
    return exp(depth.mul(depth).negate());
};

/** The sky's air at a world point, by layer: see {@link skyAir}. */
export type AirAt = (position: Node<'vec2'>, layer: number) => Node<'vec4'>;
