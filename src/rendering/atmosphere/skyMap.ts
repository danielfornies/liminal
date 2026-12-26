import { channels } from './atmosphereBlend';

/** How much of the sky a place under a roof still counts for: nothing beside open air, and all of it far from any. */
const underRoof = 0.004;

/** How much a place with the air `vector` has a say in the sky's colour: one that is open to it, or has a sky of its own. */
export const shareOfSky = (vector: Float32Array): number =>
    Math.max(vector[channels.open], vector[channels.beyond], vector[channels.cityBeyond], underRoof);

/** The weights of a bell curve from its middle out, `spread` cells wide, that add up to 1 both ways. */
const bellOf = (spread: number): number[] => {
    const half = Array.from({ length: Math.ceil(spread * 2.6) + 1 }, (_, at) => Math.exp(-0.5 * (at / spread) ** 2));
    const sum = half.reduce((total, weight, at) => total + weight * (at ? 2 : 1), 0);
    return half.map((weight) => weight / sum);
};

/** Blurs a square of `size` cells a side, `components` values each, down its columns or along its rows. */
const blurAlong = (
    [source, target]: readonly [Float32Array, Float32Array],
    size: number,
    components: number,
    bell: readonly number[],
    isDown: boolean,
): void => {
    const [step, line] = isDown ? [size * components, components] : [components, size * components];
    for (let across = 0; across < size; across++)
        for (let along = 0; along < size; along++) {
            const here = across * line + along * step;
            for (let component = 0; component < components; component++) {
                let sum = source[here + component] * bell[0];
                for (let far = 1; far < bell.length; far++) {
                    // At the border the edge cell stands in for those beyond, as the texture clamps.
                    const before = across * line + Math.max(0, along - far) * step + component;
                    const after = across * line + Math.min(size - 1, along + far) * step + component;
                    sum += (source[before] + source[after]) * bell[far];
                }
                target[here + component] = sum;
            }
        }
};

/** Blurs a square of `components` values a cell over a bell curve `spread` cells wide, in place. */
export const soften = (values: Float32Array, size: number, components: number, spread: number): void => {
    const bell = bellOf(spread);
    const swap = new Float32Array(values.length);
    blurAlong([values, swap], size, components, bell, false);
    blurAlong([swap, values], size, components, bell, true);
};
