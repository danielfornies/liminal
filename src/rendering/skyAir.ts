import { float, int } from 'three/tsl';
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
