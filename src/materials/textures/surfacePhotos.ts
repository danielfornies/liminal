import { clamp, lerp } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { servedUrl } from '../../shared/served';
import type { Vec2 } from '../../types/geometry';
import type { Rgb } from './colors';
import { type PhotoName, photoCatalog } from './photoCatalog';
import type { Texel, TexelCanvas } from './TexelCanvas';

/** The pixels of a decoded image, RGBA8, its bottom row first. */
export type DecodedImage = { columns: number; rows: number; pixels: Uint8ClampedArray };

/**
 * The pixels of one image under `public/textures/`, with its bottom row first, as three.js lays an image
 * it loads, so a normal map's green still points up the texture.
 */
const decodeImage = async (path: string): Promise<DecodedImage> => {
    const response = await fetch(servedUrl(`textures/${path}`));
    if (!response.ok) throw new Error(`No image at ${path}: ${response.status}`);

    const bitmap = await createImageBitmap(await response.blob(), {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
    });
    const { width: columns, height: rows } = bitmap;
    const context = new OffscreenCanvas(columns, rows).getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('No 2D canvas to decode an image on');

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

/** The three images of a photographed surface: its colour, its OpenGL normal map and its AO/roughness/metal. */
export const decodePhotoImages = (name: PhotoName): Promise<[DecodedImage, DecodedImage, DecodedImage]> =>
    Promise.all([
        decodeImage(`${name}/color.webp`),
        decodeImage(`${name}/normal.jpg`),
        decodeImage(`${name}/arm.webp`),
    ]);

/**
 * What a photograph shows at a point: its sRGB `color`, the `tilt` of its relief as the slope of the normal
 * along the caller's two axes, its `roughness`, and its `occlusion`, from 0 in a deep crevice to 1 in the open.
 */
export type PhotoTexel = { color: Rgb; tilt: [number, number]; roughness: number; occlusion: number };

/** Bytes kept for each pixel: red, green, blue, the normal's x, y and z, roughness and occlusion. */
const stride = 8;

/**
 * A photograph of a real surface, `meters` across, tiling, read at any point in metres. Its `mean` colour
 * and roughness let a generator tone it to the colour a material asks for while keeping its variation.
 */
export class SurfacePhoto {
    readonly mean: { color: Rgb; roughness: number; occlusion: number };
    private coarser?: SurfacePhoto;

    private constructor(
        readonly meters: number,
        private readonly columns: number,
        private readonly rows: number,
        private readonly data: Uint8Array,
    ) {
        const sums = new Float64Array(stride);
        for (let i = 0; i < data.length; i++) sums[i % stride] += data[i];
        const count = columns * rows * 255;
        this.mean = {
            color: [sums[0] / count, sums[1] / count, sums[2] / count],
            roughness: sums[6] / count,
            occlusion: sums[7] / count,
        };
    }

    /**
     * This photograph as texels `texelMeters` across see it: halved, pixels averaged in fours, until its pixels
     * are no less than half a texel, so its finest detail blurs away rather than shimmering as noise.
     */
    seenAt(texelMeters: number): SurfacePhoto {
        if ((this.meters / this.columns) * 2 >= texelMeters || this.columns < 8 || this.rows < 8) return this;

        this.coarser ??= this.halved();
        return this.coarser.seenAt(texelMeters);
    }

    private halved(): SurfacePhoto {
        const [columns, rows] = [this.columns >> 1, this.rows >> 1];
        const data = new Uint8Array(columns * rows * stride);
        for (let row = 0; row < rows; row++) {
            for (let column = 0; column < columns; column++) {
                const at = (dx: number, dy: number) => ((row * 2 + dy) * this.columns + column * 2 + dx) * stride;
                const corners = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)];
                for (let channel = 0; channel < stride; channel++) {
                    const sum = corners.reduce((total, corner) => total + this.data[corner + channel], 0);
                    data[(row * columns + column) * stride + channel] = Math.round(sum / 4);
                }
            }
        }
        return new SurfacePhoto(this.meters, columns, rows, data);
    }

    /** A photograph `meters` across from its three images, as {@link decodePhotoImages} reads them. */
    static fromImages(meters: number, [color, normal, arm]: [DecodedImage, DecodedImage, DecodedImage]): SurfacePhoto {
        const { columns, rows } = color;
        const data = new Uint8Array(columns * rows * stride);
        for (let i = 0; i < columns * rows; i++) {
            data.set([color.pixels[i * 4], color.pixels[i * 4 + 1], color.pixels[i * 4 + 2]], i * stride);
            data.set([normal.pixels[i * 4], normal.pixels[i * 4 + 1], normal.pixels[i * 4 + 2]], i * stride + 3);
            // The AO/roughness/metal map keeps roughness in green and occlusion in red.
            data[i * stride + 6] = arm.pixels[i * 4 + 1];
            data[i * stride + 7] = arm.pixels[i * 4];
        }
        return new SurfacePhoto(meters, columns, rows, data);
    }

    /**
     * Writes into `into` what the photograph shows at `x`, `y` metres along the caller's axes, those axes
     * turned `turn` radians against the photograph's, blended between its four nearest pixels.
     */
    sample(x: number, y: number, into: PhotoTexel, turn = 0): PhotoTexel {
        const [cos, sin] = turn ? [Math.cos(turn), Math.sin(turn)] : [1, 0];
        const column = ((x * cos - y * sin) / this.meters) * this.columns - 0.5;
        const row = ((x * sin + y * cos) / this.meters) * this.rows - 0.5;
        const [left, bottom] = [Math.floor(column), Math.floor(row)];
        const [across, up] = [column - left, row - bottom];
        const at = (dx: number, dy: number) =>
            ((((bottom + dy) % this.rows) + this.rows) % this.rows) * this.columns +
            ((((left + dx) % this.columns) + this.columns) % this.columns);
        const corners = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)].map((index) => index * stride);
        const weights = [(1 - across) * (1 - up), across * (1 - up), (1 - across) * up, across * up];
        const channel = (offset: number) =>
            (this.data[corners[0] + offset] * weights[0] +
                this.data[corners[1] + offset] * weights[1] +
                this.data[corners[2] + offset] * weights[2] +
                this.data[corners[3] + offset] * weights[3]) /
            255;
        into.color[0] = channel(0);
        into.color[1] = channel(1);
        into.color[2] = channel(2);
        const normalZ = Math.max(0.05, channel(5) * 2 - 1);
        const slopeX = (channel(3) * 2 - 1) / normalZ;
        const slopeY = (channel(4) * 2 - 1) / normalZ;
        into.tilt[0] = slopeX * cos + slopeY * sin;
        into.tilt[1] = slopeY * cos - slopeX * sin;
        into.roughness = channel(6);
        into.occlusion = channel(7);
        return into;
    }
}

/** A photograph a generator asked for before it was loaded; the bake loads it and runs the generator again. */
export class MissingPhoto extends Error {
    constructor(readonly name: PhotoName) {
        super(`The photograph ${name} is not loaded`);
    }
}

const loaded = new Map<PhotoName, SurfacePhoto>();
const loading = new Map<PhotoName, Promise<void>>();

/**
 * The photograph `name` as texels `texelMeters` across see it (see {@link SurfacePhoto.seenAt}), or a
 * {@link MissingPhoto} thrown for the bake to load it first.
 */
export const photo = (name: PhotoName, texelMeters: number): SurfacePhoto => {
    const found = loaded.get(name);
    if (!found) throw new MissingPhoto(name);

    return found.seenAt(texelMeters);
};

/** The metres across the largest texel of `canvas` when it covers `meters`. */
export const texelMetersOf = (canvas: TexelCanvas, meters: Vec2): number =>
    Math.max(meters[0] / canvas.columns, meters[1] / canvas.rows);

/** Loads the photograph `name` for {@link photo} to find, once until {@link forgetPhotos}. */
export const loadPhoto = (name: PhotoName): Promise<void> => {
    let load = loading.get(name);
    if (!load) {
        load = decodePhotoImages(name).then((images) => {
            loaded.set(name, SurfacePhoto.fromImages(photoCatalog[name].meters, images));
        });
        loading.set(name, load);
    }
    return load;
};

/** Lets go of every photograph, some ten megabytes each. The next bake that wants one loads it again. */
export const forgetPhotos = (): void => {
    loaded.clear();
    loading.clear();
};

/** A blank {@link PhotoTexel} for a generator to sample into, texel after texel. */
export const photoTexel = (): PhotoTexel => ({ color: [0, 0, 0], tilt: [0, 0], roughness: 0, occlusion: 1 });

/**
 * Paints `texel` with what `photo` showed at `sample`: its colour toned so the photograph's mean becomes
 * `color` times `shade`, its roughness moved so its mean becomes `roughness`, each keeping the photograph's
 * own variation `contrast` times as strong, its crevices darkened by their occlusion and its relief tilting
 * the normal.
 */
export const paintPhoto = (
    texel: Texel,
    { mean }: SurfacePhoto,
    sample: PhotoTexel,
    { color, roughness, shade = 1, contrast = 1 }: { color: Rgb; roughness: number; shade?: number; contrast?: number },
): void => {
    const lit = (shade * (0.4 + 0.6 * sample.occlusion)) / (0.4 + 0.6 * mean.occlusion);
    for (let channel = 0; channel < 3; channel++) {
        const ratio = sample.color[channel] / Math.max(mean.color[channel], 0.01);
        texel.color[channel] = color[channel] * lit * Math.max(0, lerp(1, ratio, contrast));
    }
    texel.roughness = clamp(roughness + (sample.roughness - mean.roughness) * contrast, 0.05, 1);
    texel.tilt[0] = sample.tilt[0];
    texel.tilt[1] = sample.tilt[1];
};

/**
 * How many times finer than its own `photo.meters` to read a photograph so a whole number of its repeats spans
 * `meters`, so a texture that many metres long runs on unbroken across its edge.
 */
export const fittedTo = (meters: number, photo: SurfacePhoto): number =>
    (Math.max(1, Math.round(meters / photo.meters)) * photo.meters) / meters;

/** A photograph laid over a texture, and what it shows at a point of that, in a sample shared from one call to the next. */
export type LaidPhoto = { photo: SurfacePhoto; at: (u: number, v: number) => PhotoTexel };

export type ScatterOptions = {
    seed: number;
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
    photo: PhotoName;
    /** Rough metres across a patch. */
    patch?: number;
    /** Whether the patches are turned, as on the ground, or only shifted, for bark whose furrows run along `v`. */
    turned?: boolean;
    /** How abruptly one patch gives way to the next: high for rock, where a hard edge passes for a joint. */
    edge?: number;
    /** The canvas the photograph is laid over, to read it as its texels see it. */
    canvas: TexelCanvas;
};

/**
 * A photograph laid over a texture `meters` across in patches about `patch` metres across, each shifted its
 * own way, turned too unless it has a grain, and blended into the next, so its own repeat never shows: `at`
 * says what it shows at a point of the texture, in a sample shared from one call to the next.
 */
export const scatteredPhoto = ({
    seed,
    meters,
    photo: name,
    patch = 0.8,
    turned = true,
    edge = 4,
    canvas,
}: ScatterOptions): LaidPhoto => {
    const surface = photo(name, texelMetersOf(canvas, meters));
    const [across, down] = meters.map((length) => Math.max(1, Math.round(length / patch)));
    const sample = photoTexel();
    const blended = photoTexel();
    const add = (weight: number) => {
        for (let channel = 0; channel < 3; channel++) blended.color[channel] += sample.color[channel] * weight;
        blended.tilt[0] += sample.tilt[0] * weight;
        blended.tilt[1] += sample.tilt[1] * weight;
        blended.roughness += sample.roughness * weight;
        blended.occlusion += sample.occlusion * weight;
    };
    /** Where in its cell the middle of each patch lies, how far the photograph is shifted there, and its turn. */
    const patches = Array.from({ length: across * down }, (_, index) => {
        const draw = (salt: number) => hashUnit(seed, index % across, Math.floor(index / across), salt);
        return {
            centre: [0.2 + draw(1) * 0.6, 0.2 + draw(2) * 0.6],
            shift: [draw(3) * surface.meters, draw(4) * surface.meters],
            turn: turned ? draw(5) * Math.PI * 2 : 0,
        };
    });
    const at = (u: number, v: number): PhotoTexel => {
        const [x, y] = [u * meters[0], v * meters[1]];
        const [column, row] = [Math.floor(u * across), Math.floor(v * down)];
        let total = 0;
        blended.color.fill(0);
        blended.tilt.fill(0);
        blended.roughness = 0;
        blended.occlusion = 0;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const cell = patches[((row + dy + down) % down) * across + ((column + dx + across) % across)];
                const centreX = ((column + dx + cell.centre[0]) * meters[0]) / across;
                const centreY = ((row + dy + cell.centre[1]) * meters[1]) / down;
                const reach = 1 - Math.hypot(x - centreX, y - centreY) / (patch * 1.25);
                if (reach <= 0) continue;

                surface.sample(x - centreX + cell.shift[0], y - centreY + cell.shift[1], sample, cell.turn);
                const weight = reach ** edge;
                add(weight);
                total += weight;
            }
        }
        for (let channel = 0; channel < 3; channel++) blended.color[channel] /= total;
        blended.tilt[0] /= total;
        blended.tilt[1] /= total;
        blended.roughness /= total;
        blended.occlusion /= total;
        return blended;
    };
    return { photo: surface, at };
};

/** A photograph laid edge to edge over a texture `meters` across, for cloth, whose threads run on through every patch of it. */
export const tiledPhoto = ({
    meters,
    photo: name,
    canvas,
}: Pick<ScatterOptions, 'meters' | 'photo' | 'canvas'>): LaidPhoto => {
    const surface = photo(name, texelMetersOf(canvas, meters));
    const [across, down] = meters.map((length) => length * fittedTo(length, surface));
    const sample = photoTexel();
    return { photo: surface, at: (u, v) => surface.sample(u * across, v * down, sample) };
};

/**
 * Lays the photograph `laid` shows at `u`, `v` over a texel a generator has already painted: its colour
 * and roughness vary round the texel's own, `contrast` times as strongly as the photograph's, and its relief
 * tilts the normal.
 */
export const overlayPhoto = (texel: Texel, laid: LaidPhoto, u: number, v: number, contrast = 1): void => {
    const own: Rgb = [texel.color[0], texel.color[1], texel.color[2]];
    paintPhoto(texel, laid.photo, laid.at(u, v), { color: own, roughness: texel.roughness, contrast });
};
