import { clamp } from './math';

/** Several arrays end to end as one. */
export const joined = (arrays: readonly Float32Array[]): Float32Array => {
    const out = new Float32Array(arrays.reduce((sum, array) => sum + array.length, 0));
    let at = 0;
    for (const array of arrays) {
        out.set(array, at);
        at += array.length;
    }
    return out;
};

/**
 * Reads what lies `u` and `v` steps into square grids of `count` values a side, laid row by row, evenly between the four
 * values round it.
 */
export const gridReader = (count: number, u: number, v: number): ((values: Float32Array) => number) => {
    const [across, down] = [clamp(u, 0, count - 1.001), clamp(v, 0, count - 1.001)];
    const [i, j] = [Math.floor(across), Math.floor(down)];
    const [s, t] = [across - i, down - j];
    const at = j * count + i;
    const [w00, w10, w01, w11] = [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t];
    return (values) =>
        values[at] * w00 + values[at + 1] * w10 + values[at + count] * w01 + values[at + count + 1] * w11;
};
