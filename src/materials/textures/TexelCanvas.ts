import type { Vec3 } from '../../types/geometry';

/** RGBA8 pixels of one tiling image; `isColor` marks sRGB colour data as opposed to linear data. */
export type PixelImage = { columns: number; rows: number; pixels: Uint8Array; isColor: boolean };

/**
 * The images one procedural surface contributes to a material. Plain data, so it can be generated in a
 * worker and sent to the main thread, where it becomes GPU textures.
 */
export type TextureSet = { map: PixelImage; normalMap?: PixelImage; roughnessMap?: PixelImage };

/** One texel being painted. `color` is sRGB in `[0, 1]`; `relief` is height in `[0, 1]`; `alpha` is coverage. */
export type Texel = { color: Vec3; relief: number; roughness: number; alpha: number };

/** Texture coordinates of the texel being painted, in `[0, 1)`, and its integer position. */
export type TexelPosition = { u: number; v: number; x: number; y: number };

const toByte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)));

/**
 * CPU buffers for colour, relief, roughness and alpha, painted texel by texel and turned into tiling images.
 * The normal map is derived from relief with wrap-around, so it tiles like the colour does.
 */
export class TexelCanvas {
    readonly color: Float32Array;
    readonly relief: Float32Array;
    readonly roughness: Float32Array;
    readonly alpha: Float32Array;

    constructor(
        readonly columns: number,
        readonly rows: number = columns,
    ) {
        const count = columns * rows;
        this.color = new Float32Array(count * 3);
        this.relief = new Float32Array(count);
        this.roughness = new Float32Array(count).fill(0.8);
        this.alpha = new Float32Array(count).fill(1);
    }

    paint(shader: (texel: Texel, position: TexelPosition) => void): this {
        const texel: Texel = { color: [0, 0, 0], relief: 0, roughness: 0.8, alpha: 1 };
        const position: TexelPosition = { u: 0, v: 0, x: 0, y: 0 };
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.columns; x++) {
                position.x = x;
                position.y = y;
                position.u = (x + 0.5) / this.columns;
                position.v = (y + 0.5) / this.rows;
                texel.alpha = 1;
                shader(texel, position);
                const index = y * this.columns + x;
                this.color.set(texel.color, index * 3);
                this.relief[index] = texel.relief;
                this.roughness[index] = texel.roughness;
                this.alpha[index] = texel.alpha;
            }
        }
        return this;
    }

    /** @param normalStrength Slope multiplier: relief change per texel times this tilts the normal. */
    toTextureSet(normalStrength: number): TextureSet {
        return {
            map: this.colorImage(),
            normalMap: normalStrength > 0 ? this.normalImage(normalStrength) : undefined,
            roughnessMap: this.roughnessImage(),
        };
    }

    colorImage(): PixelImage {
        return this.image(true, (pixels, i) => {
            pixels[i * 4] = toByte(this.color[i * 3]);
            pixels[i * 4 + 1] = toByte(this.color[i * 3 + 1]);
            pixels[i * 4 + 2] = toByte(this.color[i * 3 + 2]);
            pixels[i * 4 + 3] = toByte(this.alpha[i]);
        });
    }

    /** Roughness in the green channel, where three.js reads it. */
    private roughnessImage(): PixelImage {
        return this.image(false, (pixels, i) => {
            pixels[i * 4 + 1] = toByte(this.roughness[i]);
            pixels[i * 4 + 3] = 255;
        });
    }

    private normalImage(strength: number): PixelImage {
        const { columns, rows, relief } = this;
        const at = (x: number, y: number) => relief[((y + rows) % rows) * columns + ((x + columns) % columns)];
        return this.image(false, (pixels, i) => {
            const x = i % columns;
            const y = Math.floor(i / columns);
            const nx = (at(x - 1, y) - at(x + 1, y)) * strength;
            const ny = (at(x, y - 1) - at(x, y + 1)) * strength;
            const length = Math.hypot(nx, ny, 1);
            pixels[i * 4] = toByte((nx / length) * 0.5 + 0.5);
            pixels[i * 4 + 1] = toByte((ny / length) * 0.5 + 0.5);
            pixels[i * 4 + 2] = toByte((1 / length) * 0.5 + 0.5);
            pixels[i * 4 + 3] = 255;
        });
    }

    private image(isColor: boolean, write: (pixels: Uint8Array, index: number) => void): PixelImage {
        const pixels = new Uint8Array(this.columns * this.rows * 4);
        for (let i = 0; i < this.columns * this.rows; i++) write(pixels, i);
        return { columns: this.columns, rows: this.rows, pixels, isColor };
    }
}
