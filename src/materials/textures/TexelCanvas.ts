import {
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    NoColorSpace,
    RepeatWrapping,
    RGBAFormat,
    SRGBColorSpace,
    type Texture,
} from 'three';
import type { Vec3 } from '../../types/geometry';

/** The maps one procedural surface contributes to a material. */
export type TextureSet = { map: Texture; normalMap?: Texture; roughnessMap?: Texture };

/** One texel being painted. `color` is sRGB in `[0, 1]`; `relief` is height in `[0, 1]`. */
export type Texel = { color: Vec3; relief: number; roughness: number };

/** Texture coordinates of the texel being painted, in `[0, 1)`, and its integer position. */
export type TexelPosition = { u: number; v: number; x: number; y: number };

const toByte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)));

const dataTexture = (pixels: Uint8Array, columns: number, rows: number, isColor: boolean): DataTexture => {
    const texture = new DataTexture(pixels, columns, rows, RGBAFormat);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.colorSpace = isColor ? SRGBColorSpace : NoColorSpace;
    texture.needsUpdate = true;
    return texture;
};

/**
 * CPU buffers for colour, relief and roughness, painted texel by texel and turned into tiling textures.
 * The normal map is derived from relief with wrap-around, so it tiles like the colour does.
 */
export class TexelCanvas {
    readonly color: Float32Array;
    readonly relief: Float32Array;
    readonly roughness: Float32Array;

    constructor(
        readonly columns: number,
        readonly rows: number = columns,
    ) {
        const count = columns * rows;
        this.color = new Float32Array(count * 3);
        this.relief = new Float32Array(count);
        this.roughness = new Float32Array(count).fill(0.8);
    }

    paint(shader: (texel: Texel, position: TexelPosition) => void): this {
        const texel: Texel = { color: [0, 0, 0], relief: 0, roughness: 0.8 };
        const position: TexelPosition = { u: 0, v: 0, x: 0, y: 0 };
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.columns; x++) {
                position.x = x;
                position.y = y;
                position.u = (x + 0.5) / this.columns;
                position.v = (y + 0.5) / this.rows;
                shader(texel, position);
                const index = y * this.columns + x;
                this.color.set(texel.color, index * 3);
                this.relief[index] = texel.relief;
                this.roughness[index] = texel.roughness;
            }
        }
        return this;
    }

    /** @param normalStrength Slope multiplier: relief change per texel times this tilts the normal. */
    toTextureSet(normalStrength: number): TextureSet {
        return {
            map: this.colorTexture(),
            normalMap: normalStrength > 0 ? this.normalTexture(normalStrength) : undefined,
            roughnessMap: this.roughnessTexture(),
        };
    }

    colorTexture(): DataTexture {
        const pixels = new Uint8Array(this.columns * this.rows * 4);
        for (let i = 0; i < this.columns * this.rows; i++) {
            pixels[i * 4] = toByte(this.color[i * 3]);
            pixels[i * 4 + 1] = toByte(this.color[i * 3 + 1]);
            pixels[i * 4 + 2] = toByte(this.color[i * 3 + 2]);
            pixels[i * 4 + 3] = 255;
        }
        return dataTexture(pixels, this.columns, this.rows, true);
    }

    /** Roughness in the green channel, where three.js reads it. */
    private roughnessTexture(): DataTexture {
        const pixels = new Uint8Array(this.columns * this.rows * 4);
        for (let i = 0; i < this.columns * this.rows; i++) {
            pixels[i * 4 + 1] = toByte(this.roughness[i]);
            pixels[i * 4 + 3] = 255;
        }
        return dataTexture(pixels, this.columns, this.rows, false);
    }

    private normalTexture(strength: number): DataTexture {
        const { columns, rows, relief } = this;
        const pixels = new Uint8Array(columns * rows * 4);
        const at = (x: number, y: number) => relief[((y + rows) % rows) * columns + ((x + columns) % columns)];
        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < columns; x++) {
                const nx = (at(x - 1, y) - at(x + 1, y)) * strength;
                const ny = (at(x, y - 1) - at(x, y + 1)) * strength;
                const length = Math.hypot(nx, ny, 1);
                const index = (y * columns + x) * 4;
                pixels[index] = toByte((nx / length) * 0.5 + 0.5);
                pixels[index + 1] = toByte((ny / length) * 0.5 + 0.5);
                pixels[index + 2] = toByte((1 / length) * 0.5 + 0.5);
                pixels[index + 3] = 255;
            }
        }
        return dataTexture(pixels, columns, rows, false);
    }
}
