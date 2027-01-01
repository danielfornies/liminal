import { Color, LinearSRGBColorSpace, SRGBColorSpace } from 'three';
import { isPacked, type TextureImage } from './packedImage';

/** Every this many texels are read to find an image's mean colour. */
const meanStride = 7;

/** The mean colour of an image of four channels, linear. */
export const meanColor = (image: TextureImage): Color => {
    const { pixels, isColor } = isPacked(image) ? image.mean : image;
    const sum = [0, 0, 0];
    let count = 0;
    const linear = new Color();
    const space = isColor ? SRGBColorSpace : LinearSRGBColorSpace;
    for (let index = 0; index < pixels.length; index += 4 * meanStride) {
        linear.setRGB(pixels[index] / 255, pixels[index + 1] / 255, pixels[index + 2] / 255, space);
        sum[0] += linear.r;
        sum[1] += linear.g;
        sum[2] += linear.b;
        count++;
    }
    return new Color(sum[0] / count, sum[1] / count, sum[2] / count);
};
