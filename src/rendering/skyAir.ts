import { cameraPosition, clamp, exp, float, int, mix, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { SharedUniforms } from '../materials/sharedUniforms';
import { weatheredSky } from './weather/weatherAir';

/**
 * The sky's soft copy of the air (see `skyChannels` in AtmosphereMap.ts) at a world point: 0 haze colour and
 * density, 1 zenith and stars, 2 sun (or moon) and cloud cover, each under the weather (`weatherAir.ts`); 3
 * the structure beyond, the sea of cloud and the height of its base; 4 the aurora.
 */
export const skyAir = (shared: SharedUniforms, position: Node<'vec2'>, layer: number): Node<'vec4'> => {
    const coordinates = position.sub(shared.u_atmosphereWindow.xy).div(shared.u_atmosphereWindow.z);
    const air = shared.u_skyAir.sample(coordinates).depth(int(layer)).level(float(0));
    return weatheredSky(shared, air, layer, position);
};

/** Where the haze towards the horizon is read, in metres from the eye, and how much of the way each stands for. */
const horizonReads = [
    { at: 8, over: 16 },
    { at: 30, over: 28 },
    { at: 62, over: 36 },
    { at: 100, over: 40 },
] as const;

/**
 * The air the horizon is lost in one way from the eye, `way` a unit vector along `x` and `z`: its colour, as the sky
 * dome has it there with its mist, and how thick the haze is. What runs out to the horizon fades to this, or it stands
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
    return vec4(mix(beyond.mul(left).add(gathered), far.rgb, mist), far.a);
};
