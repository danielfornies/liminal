import { Color } from 'three';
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
export type TextureSet<Image = PixelImage> = { map: Image; normalMap?: Image; roughnessMap?: Image };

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

/** How finely light is told when it is turned back into a byte of an sRGB colour: finer than the darkest two are apart. */
const lightSteps = 8192;
/** The light each byte of an sRGB colour stands for, and the byte nearest to each step of light. */
const lightOf = Float32Array.from({ length: 256 }, (_, byte) => new Color(byte / 255, 0, 0).convertSRGBToLinear().r);
const byteOfLight = Uint8Array.from({ length: lightSteps + 1 }, (_, step) =>
    Math.round(new Color(step / lightSteps, 0, 0).convertLinearToSRGB().r * 255),
);

/** The texels from one side of a rectangle of an image to the other, the last of each left out. */
type TexelSpan = { left: number; right: number; top: number; bottom: number };

/** Writes the mean of the texels in a span of `image` into `target` at `to`, a byte a channel. */
const writeMean = (image: PixelImage, channels: number, span: TexelSpan, target: Uint8Array, to: number): void => {
    const { columns, pixels, isColor } = image;
    const count = (span.bottom - span.top) * (span.right - span.left);
    for (let channel = 0; channel < channels; channel++) {
        const isLight = isColor && channel < 3;
        let sum = 0;
        for (let row = span.top; row < span.bottom; row++)
            for (let column = span.left; column < span.right; column++) {
                const byte = pixels[(row * columns + column) * channels + channel];
                sum += isLight ? lightOf[byte] : byte;
            }
        target[to + channel] = isLight ? byteOfLight[Math.round((sum / count) * lightSteps)] : Math.round(sum / count);
    }
};

/**
 * An image with half the texels along each side, a side of one left as it is, each the mean of those it stands for. Colours
 * are averaged as the light they give, as a graphics card averages them, so that a fine pattern keeps its brightness.
 */
export const halved = (image: PixelImage): PixelImage => {
    const { columns, rows, isColor } = image;
    const channels = channelsOf(image);
    const [across, down] = [columns, rows].map((side) => Math.max(1, Math.floor(side / 2)));
    const pixels = new Uint8Array(across * down * channels);
    const span: TexelSpan = { left: 0, right: 0, top: 0, bottom: 0 };
    for (let y = 0; y < down; y++) {
        span.top = Math.floor((y * rows) / down);
        span.bottom = Math.ceil(((y + 1) * rows) / down);
        for (let x = 0; x < across; x++) {
            span.left = Math.floor((x * columns) / across);
            span.right = Math.ceil(((x + 1) * columns) / across);
            writeMean(image, channels, span, pixels, (y * across + x) * channels);
        }
    }
    return { columns: across, rows: down, pixels, isColor };
};

/** The images of a set halved, for a screen too small to show them whole. */
export const halvedSet = ({ map, normalMap, roughnessMap }: TextureSet): TextureSet => ({
    map: halved(map),
    normalMap: normalMap && halved(normalMap),
    roughnessMap: roughnessMap && halved(roughnessMap),
});

/**
 * How the relief of a surface shades itself, as light from all round would, in its colours alone. `reach` is how far a texel
 * looks for what rises round it, in texels of the generator's own. What lies in a hollow goes darker by as much as `deepest`
 * and rougher by as much as `dust`, as dirt gathers there, and what stands proud a little paler, by `worn` as much.
 *
 * The whole surface is then lightened so that it keeps its mean colour, by a share of `most` at most: a mosaic is half joints,
 * and its hollows are shaded less.
 */
const hollowConfig = { reach: 3, deepest: 0.5, worn: 0.35, dust: 0.12, most: 0.06 } as const;

/** The mean of `values`, `columns` to a row, over the texels up to `reach` away along one axis, wrapping round its ends. */
const evenedAlong = (values: Float32Array, columns: number, reach: number, isAcross: boolean): Float32Array => {
    const rows = values.length / columns;
    const [lines, length] = isAcross ? [rows, columns] : [columns, rows];
    const [toNextLine, toNext] = isAcross ? [columns, 1] : [1, columns];
    const evened = new Float32Array(values.length);
    for (let line = 0; line < lines; line++) {
        const start = line * toNextLine;
        let sum = 0;
        for (let i = -reach; i <= reach; i++) sum += values[start + ((i + length) % length) * toNext];
        for (let i = 0; i < length; i++) {
            evened[start + i * toNext] = sum / (reach * 2 + 1);
            sum += values[start + ((i + reach + 1) % length) * toNext];
            sum -= values[start + ((i - reach + length) % length) * toNext];
        }
    }
    return evened;
};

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
        if (normalStrength > 0) this.shadeHollows(normalStrength);
        return {
            map: this.colorImage(),
            normalMap:
                normalStrength > 0 ? this.normalImage(normalStrength * Math.max(this.scaleX, this.scaleY)) : undefined,
            roughnessMap: this.roughnessImage(),
        };
    }

    /** Darkens and roughens what lies lower than the relief round it (see {@link hollowConfig}). */
    private shadeHollows(normalStrength: number): void {
        const { columns, rows, relief, color, roughness } = this;
        const { reach, deepest, worn, dust, most } = hollowConfig;
        const [across, down] = [Math.round(reach * this.scaleX), Math.round(reach * this.scaleY)];
        if (across * 2 >= columns || down * 2 >= rows) return;

        const depths = evenedAlong(evenedAlong(relief, columns, across, true), columns, down, false);
        // The slope up to what lies round a texel, as steep as the normal map has it.
        const steepness = (normalStrength * 2) / reach;
        let [light, lost] = [0, 0];
        for (let i = 0; i < depths.length; i++) {
            const depth = clamp((depths[i] - relief[i]) * steepness, -1, 1) * deepest;
            depths[i] = depth > 0 ? depth : depth * worn;
            const brightness = color[i * 3] + color[i * 3 + 1] + color[i * 3 + 2];
            light += brightness;
            lost += brightness * depths[i];
        }
        const share = lost / Math.max(light, 1e-6);
        const held = Math.min(1, most / Math.max(Math.abs(share), 1e-6));
        const paler = 1 / (1 - share * held);
        for (let i = 0; i < depths.length; i++) {
            const depth = depths[i] * held;
            for (let channel = i * 3; channel < i * 3 + 3; channel++)
                color[channel] = Math.min(1, color[channel] * (1 - depth) * paler);
            if (depth > 0) roughness[i] = Math.min(1, roughness[i] + (depth / deepest) * dust);
        }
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
