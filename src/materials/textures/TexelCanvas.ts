import { clamp } from '../../shared/math';
import type { Vec3 } from '../../types/geometry';
import { type Rgb } from './colors';

/**
 * The pixels of one tiling image, a byte for each channel: four of them, or red and green alone (see {@link channelsOf}).
 * `isColor` marks sRGB colour data as opposed to linear data.
 */
export type PixelImage = { columns: number; rows: number; pixels: Uint8Array; isColor: boolean };

/** How many channels each texel of an image has: 4, or 2 where red and green say it all. */
export const channelsOf = ({ columns, rows, pixels }: Omit<PixelImage, 'isColor'>): number =>
    pixels.length / (columns * rows);

/**
 * The images one procedural surface contributes to a material. Plain data, so it can be generated in a
 * worker and sent to the main thread, where it becomes GPU textures.
 */
export type TextureSet = { map: PixelImage; normalMap?: PixelImage; roughnessMap?: PixelImage };

/** What a texture of one colour is painted from, `size` texels a side. */
export type TextureOptions = { seed: number; color: Rgb; size?: number };

/** What a pattern is painted from: its ink, or two of them, over a ground. */
export type InkedOptions = { seed: number; ground: Rgb; ink: Rgb; size?: number };
export type TwiceInkedOptions = { seed: number; ground: Rgb; inks: [Rgb, Rgb]; size?: number };

/**
 * One texel being painted. `color` is sRGB in `[0, 1]`; `relief` is height in `[0, 1]`; `alpha` is coverage.
 * `tilt` is a slope along `u` and `v` added to the one the relief makes, as a photograph's normal map gives it.
 */
export type Texel = { color: Vec3; relief: number; roughness: number; alpha: number; tilt: [number, number] };

/**
 * Texture coordinates of the texel being painted, in `[0, 1)`, and where it lies on the grid the generator
 * was written for, at texture detail 1. `x` and `y` are whole numbers there, so a hash of them or a weave
 * keeps the size it was designed at. `fx` and `fy` are the same place without the rounding, for edges
 * and lines that should come out sharper at a finer detail.
 */
export type TexelPosition = { u: number; v: number; x: number; y: number; fx: number; fy: number };

/** The most texels a baked texture has along a side. */
export const maximumTextureSide = 1024;

let textureScale = 1;

/** How many times finer than a generator's own size the canvases made now are (see {@link withTextureScale}). */
export const currentTextureScale = (): number => textureScale;

/**
 * Runs `bake`, in which every {@link TexelCanvas} has `scale` times the texels along each side its generator
 * asked for, up to {@link maximumTextureSide}. Generators work in the texels of their own size, so a
 * texture comes out the same, only finer.
 */
export const withTextureScale = <Result>(scale: number, bake: () => Result): Result => {
    const previous = textureScale;
    textureScale = scale;
    try {
        return bake();
    } finally {
        textureScale = previous;
    }
};

/** An image with half the texels along each side, each the mean of the four it stands for. */
const halved = (image: PixelImage): PixelImage => {
    const { columns, rows, pixels, isColor } = image;
    const channels = channelsOf(image);
    const half: PixelImage = {
        columns: columns / 2,
        rows: rows / 2,
        pixels: new Uint8Array(pixels.length / 4),
        isColor,
    };
    const rowBytes = columns * channels;
    for (let y = 0; y < half.rows; y++)
        for (let x = 0; x < half.columns; x++)
            for (let channel = 0; channel < channels; channel++) {
                const from = y * 2 * rowBytes + x * 2 * channels + channel;
                const below = from + rowBytes;
                const sum = pixels[from] + pixels[from + channels] + pixels[below] + pixels[below + channels];
                half.pixels[(y * half.columns + x) * channels + channel] = Math.round(sum / 4);
            }
    return half;
};

/** The images of a set halved, for a screen too small to show them whole. */
export const halvedSet = ({ map, normalMap, roughnessMap }: TextureSet): TextureSet => ({
    map: halved(map),
    normalMap: normalMap && halved(normalMap),
    roughnessMap: roughnessMap && halved(roughnessMap),
});

const toByte = (value: number) => clamp(Math.round(value * 255), 0, 255);

/**
 * CPU buffers for colour, relief, roughness and alpha, painted texel by texel and turned into tiling images.
 * The normal map is derived from relief with wrap-around, so it tiles like the colour does.
 */
export class TexelCanvas {
    readonly color: Float32Array;
    readonly relief: Float32Array;
    readonly roughness: Float32Array;
    readonly alpha: Float32Array;
    readonly tilt: Float32Array;

    /** Texels per generator texel along each side. */
    private readonly scaleX: number;
    private readonly scaleY: number;
    readonly columns: number;
    readonly rows: number;

    /**
     * @param logicalColumns The width in texels the generator is written for.
     * @param fixed Keeps exactly that size at any texture detail, for generators that paint pixel by pixel.
     */
    constructor(logicalColumns: number, logicalRows: number = logicalColumns, fixed = false) {
        const scale = fixed
            ? 1
            : Math.max(1, Math.min(textureScale, maximumTextureSide / Math.max(logicalColumns, logicalRows)));
        this.columns = Math.round(logicalColumns * scale);
        this.rows = Math.round(logicalRows * scale);
        this.scaleX = this.columns / logicalColumns;
        this.scaleY = this.rows / logicalRows;
        const count = this.columns * this.rows;
        this.color = new Float32Array(count * 3);
        this.relief = new Float32Array(count);
        this.roughness = new Float32Array(count).fill(0.8);
        this.alpha = new Float32Array(count).fill(1);
        this.tilt = new Float32Array(count * 2);
    }

    paint(shader: (texel: Texel, position: TexelPosition) => void): this {
        const texel: Texel = { color: [0, 0, 0], relief: 0, roughness: 0.8, alpha: 1, tilt: [0, 0] };
        const position: TexelPosition = { u: 0, v: 0, x: 0, y: 0, fx: 0, fy: 0 };
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.columns; x++) {
                position.fx = (x + 0.5) / this.scaleX - 0.5;
                position.fy = (y + 0.5) / this.scaleY - 0.5;
                position.x = Math.floor(position.fx + 0.5);
                position.y = Math.floor(position.fy + 0.5);
                position.u = (x + 0.5) / this.columns;
                position.v = (y + 0.5) / this.rows;
                texel.alpha = 1;
                texel.tilt[0] = 0;
                texel.tilt[1] = 0;
                shader(texel, position);
                const index = y * this.columns + x;
                this.color.set(texel.color, index * 3);
                this.relief[index] = texel.relief;
                this.roughness[index] = texel.roughness;
                this.alpha[index] = texel.alpha;
                this.tilt.set(texel.tilt, index * 2);
            }
        }
        return this;
    }

    /**
     * @param normalStrength Slope multiplier: relief change per texel times this tilts the normal. It is
     * for the generator's own texels, and grows with the texture detail to tilt as steeply.
     */
    toTextureSet(normalStrength: number): TextureSet {
        return {
            map: this.colorImage(),
            normalMap:
                normalStrength > 0 ? this.normalImage(normalStrength * Math.max(this.scaleX, this.scaleY)) : undefined,
            roughnessMap: this.roughnessImage(),
        };
    }

    colorImage(): PixelImage {
        return this.image(true, 4, (pixels, i) => {
            pixels[i * 4] = toByte(this.color[i * 3]);
            pixels[i * 4 + 1] = toByte(this.color[i * 3 + 1]);
            pixels[i * 4 + 2] = toByte(this.color[i * 3 + 2]);
            pixels[i * 4 + 3] = toByte(this.alpha[i]);
        });
    }

    /** Roughness in the green channel, where three.js reads it, with no more channels than that takes. */
    private roughnessImage(): PixelImage {
        return this.image(false, 2, (pixels, i) => {
            pixels[i * 2 + 1] = toByte(this.roughness[i]);
        });
    }

    private normalImage(strength: number): PixelImage {
        const { columns, rows, relief } = this;
        const at = (x: number, y: number) => relief[((y + rows) % rows) * columns + ((x + columns) % columns)];
        return this.image(false, 4, (pixels, i) => {
            const x = i % columns;
            const y = Math.floor(i / columns);
            const nx = (at(x - 1, y) - at(x + 1, y)) * strength + this.tilt[i * 2];
            const ny = (at(x, y - 1) - at(x, y + 1)) * strength + this.tilt[i * 2 + 1];
            const length = Math.hypot(nx, ny, 1);
            pixels[i * 4] = toByte((nx / length) * 0.5 + 0.5);
            pixels[i * 4 + 1] = toByte((ny / length) * 0.5 + 0.5);
            pixels[i * 4 + 2] = toByte((1 / length) * 0.5 + 0.5);
            pixels[i * 4 + 3] = 255;
        });
    }

    private image(isColor: boolean, channels: 2 | 4, write: (pixels: Uint8Array, index: number) => void): PixelImage {
        const pixels = new Uint8Array(this.columns * this.rows * channels);
        for (let i = 0; i < this.columns * this.rows; i++) write(pixels, i);
        return { columns: this.columns, rows: this.rows, pixels, isColor };
    }
}
