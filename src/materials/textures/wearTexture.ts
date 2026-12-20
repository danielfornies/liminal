import type { PixelImage } from './TexelCanvas';

/** The encoded value that means "no change" in every channel of the wear. */
const centre = 128;

const toLinear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

const toByte = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

/**
 * The pixels of one image under `public/textures/`, with its bottom row first, as three.js lays an image
 * it loads, so a normal map's green still points up the texture.
 */
const decode = async (path: string): Promise<{ columns: number; rows: number; pixels: Uint8ClampedArray }> => {
    const response = await fetch(`${import.meta.env.BASE_URL}textures/${path}`);
    if (!response.ok) throw new Error(`No scan at ${path}: ${response.status}`);

    const bitmap = await createImageBitmap(await response.blob(), {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
    });
    const { width: columns, height: rows } = bitmap;
    const context = new OffscreenCanvas(columns, rows).getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('No 2D canvas to decode a scan on');

    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const read = context.getImageData(0, 0, columns, rows).data;
    const pixels = new Uint8ClampedArray(read.length);
    const rowBytes = columns * 4;
    for (let row = 0; row < rows; row++) {
        pixels.set(read.subarray((rows - 1 - row) * rowBytes, (rows - row) * rowBytes), row * rowBytes);
    }
    return { columns, rows, pixels };
};

/**
 * Marks broader than this, in texels of the 1024-texel scan (about 15 cm), are taken out of the wear: a stain
 * that size would show its repeat every 3 m across a floor, and the surface's own mottling gives the broad
 * variation instead.
 */
const broadTexels = 48;

/**
 * How far past its typical size, in root mean squares, a mark may reach before it is eased back, so no one
 * blot or gouge stands out enough to be seen again at every repeat.
 */
const loudest = 4;

/** Changes round zero with their outliers eased back smoothly towards {@link loudest}. */
const tamed = (changes: Float32Array): Float32Array => {
    const limit = loudest * Math.sqrt(changes.reduce((sum, change) => sum + change * change, 0) / changes.length);
    return changes.map((change) => limit * Math.tanh(change / limit));
};

/** One pass of a box blur along the rows of a tiling image, wrapping at its edges. */
const blurRows = (values: Float32Array, columns: number, rows: number): Float32Array => {
    const blurred = new Float32Array(values.length);
    const span = broadTexels * 2 + 1;
    for (let row = 0; row < rows; row++) {
        const start = row * columns;
        let sum = 0;
        for (let k = -broadTexels; k <= broadTexels; k++) sum += values[start + ((k + columns) % columns)];
        for (let column = 0; column < columns; column++) {
            blurred[start + column] = sum / span;
            sum += values[start + ((column + broadTexels + 1) % columns)];
            sum -= values[start + ((column - broadTexels + columns) % columns)];
        }
    }
    return blurred;
};

/** A tiling image turned a quarter, so rows become columns. */
const transposed = (values: Float32Array, columns: number, rows: number): Float32Array => {
    const turned = new Float32Array(values.length);
    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) turned[column * rows + row] = values[row * columns + column];
    }
    return turned;
};

/** The broad shading of a square tiling image, blurred twice each way so it carries no box edges. */
const broadOf = (values: Float32Array, size: number): Float32Array => {
    let blurred = values;
    for (let pass = 0; pass < 4; pass++) blurred = transposed(blurRows(blurred, size, size), size, size);
    return blurred;
};

/**
 * The scuffs and scratches of use, taken from a scan of a worn concrete floor (`public/textures/wear/`, CC0
 * from Poly Haven, 3 m across), with its broad stains taken out, as one tiling image of linear data, each channel centred on no change:
 * the slope of its relief along `u` and `v` in red and green, how much lighter or darker it is than its mean
 * in blue, and how much rougher or glossier in alpha, each against its own surroundings. The scan's own colour is dropped, so it wears any
 * surface without tinting it.
 */
export const wearImage = async (): Promise<PixelImage> => {
    const [color, normal, roughness] = await Promise.all([
        decode('wear/color.jpg'),
        decode('wear/normal.jpg'),
        decode('wear/roughness.jpg'),
    ]);
    const { columns, rows } = color;
    if (columns !== rows) throw new Error(`The wear scan is ${columns}×${rows}, not square`);

    const count = columns * rows;
    const luminance = new Float32Array(count);
    const gloss = new Float32Array(count);
    const slopeU = new Float32Array(count);
    const slopeV = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const [r, g, b] = [0, 1, 2].map((channel) => toLinear(color.pixels[i * 4 + channel] / 255));
        luminance[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        // The scan keeps roughness in green, beside ambient occlusion in red.
        gloss[i] = roughness.pixels[i * 4 + 1] / 255;
        slopeU[i] = normal.pixels[i * 4];
        slopeV[i] = normal.pixels[i * 4 + 1];
    }
    const [broadLuminance, broadGloss, broadU, broadV] = [luminance, gloss, slopeU, slopeV].map((values) =>
        broadOf(values, columns),
    );
    const [tiltU, tiltV, shade, sheen] = [
        slopeU.map((value, i) => (value - broadU[i]) / centre),
        slopeV.map((value, i) => (value - broadV[i]) / centre),
        luminance.map((value, i) => value / broadLuminance[i] - 1),
        gloss.map((value, i) => value - broadGloss[i]),
    ].map(tamed);
    const pixels = new Uint8Array(count * 4);
    for (let i = 0; i < count; i++) {
        pixels[i * 4] = toByte(centre + tiltU[i] * centre);
        pixels[i * 4 + 1] = toByte(centre + tiltV[i] * centre);
        pixels[i * 4 + 2] = toByte(centre + shade[i] * centre);
        pixels[i * 4 + 3] = toByte(centre + sheen[i] * centre);
    }
    return { columns, rows, pixels, isColor: false };
};
