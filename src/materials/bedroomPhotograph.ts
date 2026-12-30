import { LinearFilter, SRGBColorSpace, TextureLoader } from 'three';
import { servedUrl } from '../shared/served';
import type { SharedUniforms } from './sharedUniforms';

/**
 * Loads the photograph of the real bedroom for the exit's doorway (see `design/bedroomView.ts`), and shows it
 * there once its colours and its depth are both in. Until then, or without them, the doorway is full of light.
 */
export const showBedroom = async (shared: SharedUniforms, anisotropy: number): Promise<void> => {
    const loader = new TextureLoader().setPath(servedUrl('bedroom/'));
    try {
        const [color, depth] = await Promise.all([loader.loadAsync('colour.webp'), loader.loadAsync('depth.webp')]);
        color.colorSpace = SRGBColorSpace;
        color.anisotropy = anisotropy;
        depth.minFilter = LinearFilter;
        depth.generateMipmaps = false;
        for (const picture of [color, depth]) {
            picture.flipY = false;
            picture.needsUpdate = true;
        }
        shared.u_bedroomColor.value = color;
        shared.u_bedroomDepth.value = depth;
        shared.u_bedroomSeen.value = 1;
    } catch (error) {
        console.error('The bedroom beyond the exit failed to load', error);
    }
};
