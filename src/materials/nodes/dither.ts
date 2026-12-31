import { floor, fract } from 'three/tsl';
import type { Node } from 'three/webgpu';

const bayer2 = (cell: Node<'vec2'>): Node<'float'> => {
    const whole = floor(cell).toVar();
    return fract(whole.x.div(2).add(whole.y.mul(whole.y).mul(0.75)));
};

/** A 4×4 ordered dither threshold in [0, 1), the pattern of old consoles' 15-bit colour. */
export const bayer = (cell: Node<'vec2'>): Node<'float'> => bayer2(cell.mul(0.5)).mul(0.25).add(bayer2(cell));
