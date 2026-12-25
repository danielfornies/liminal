import { DataTexture, LinearFilter, RedFormat, RepeatWrapping } from 'three';
import { float, texture } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { lerp, smoothFraction } from '../shared/math';
import { hash, latticeUnit } from '../shared/random';

/** Cells a side of the sky's noise, which repeats after them, and texels to each. */
const cells = 64;
const texelsPerCell = 8;

const createSkyNoise = (): DataTexture => {
    const size = cells * texelsPerCell;
    const seed = hash('sky') | 0;
    const lattice = Float32Array.from({ length: cells * cells }, (_, index) =>
        latticeUnit(seed, index % cells, Math.floor(index / cells)),
    );
    const data = new Uint8Array(size * size);
    for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
            const [u, v] = [(x + 0.5) / texelsPerCell, (y + 0.5) / texelsPerCell];
            const [column, row] = [Math.floor(u), Math.floor(v)];
            const at = (i: number, j: number) => lattice[((row + j) % cells) * cells + ((column + i) % cells)];
            const [across, down] = [smoothFraction(u - column), smoothFraction(v - row)];
            data[y * size + x] = Math.round(
                lerp(lerp(at(0, 0), at(1, 0), across), lerp(at(0, 1), at(1, 1), across), down) * 255,
            );
        }
    const noise = new DataTexture(data, size, size, RedFormat);
    Object.assign(noise, {
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        wrapS: RepeatWrapping,
        wrapT: RepeatWrapping,
        unpackAlignment: 1,
        needsUpdate: true,
    });
    return noise;
};

const baked = texture(createSkyNoise());

/**
 * TSL: smooth noise from 0 to 1, one cell a unit, for the sky's clouds and auroras: read from a texture, since the sky
 * asks for it over a dozen times a pixel and working it out each time cost most of what the sky does.
 */
export const skyNoise = (point: Node<'vec2'>): Node<'float'> => baked.sample(point.div(cells)).level(float(0)).r;
