import { smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, scaleRgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { overlayPhoto, scatteredPhoto } from './surfacePhotos';
import { TexelCanvas, type TextureOptions, type TextureSet } from './TexelCanvas';

/** Regency stripes: wide and hair-thin bands of two inks, a faint watermark of silk between them. */
export const stripeWallTexture = ({
    seed,
    ground,
    ink,
    bands = 6,
    size = 512,
}: {
    seed: number;
    ground: Rgb;
    ink: Rgb;
    bands?: number;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const local = (u * bands) % 1;
            const wide = local > 0.3 && local < 0.62;
            const hair = Math.abs(local - 0.8) < 0.025;
            const silk = 0.5 + 0.5 * Math.sin((v * 40 + noise.fractal(u, v, 2, 4) * 6) * Math.PI);
            writeRgb(texel.color, wide || hair ? ink : ground, 0.92 + silk * 0.08);
            texel.relief = wide ? 0.6 : 0.4;
            texel.roughness = wide ? 0.5 : 0.8;
        })
        .toTextureSet(0.8);
};

/** Tartan carpet: crossed bands of two inks over a ground, a hotel corridor's idea of the Highlands. */
export const tartanTexture = ({
    seed,
    ground,
    inks,
    size = 512,
}: {
    seed: number;
    ground: Rgb;
    inks: [Rgb, Rgb];
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const band = (value: number) => {
        const local = (value * 2) % 1;
        if (Math.abs(local - 0.25) < 0.1) return 1;
        if (Math.abs(local - 0.7) < 0.03 || Math.abs(local - 0.8) < 0.03) return 2;
        return 0;
    };
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const across = band(u);
            const down = band(v);
            const weave = (x + y) % 2 ? 1 : 0.94;
            const fibre = hashUnit(seed, x, y);
            let colour = ground;
            if (across === 1 || down === 1) colour = mixRgb(ground, inks[0], across && down ? 0.85 : 0.6);
            else if (across === 2 || down === 2) colour = inks[1];
            const wear = noise.fractal(u, v, 2, 4);
            writeRgb(texel.color, mixRgb(colour, [0.45, 0.4, 0.35], wear * 0.2), weave * (0.84 + fibre * 0.2));
            texel.relief = fibre;
            texel.roughness = 0.97;
        })
        .toTextureSet(1);
};

/** Lobby tile: octagons of one stone with small squares of another set in the corners, grouted. */
export const lozengeTileTexture = ({
    seed,
    octagon,
    dot,
    grout,
    size = 512,
}: {
    seed: number;
    octagon: Rgb;
    dot: Rgb;
    grout: Rgb;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const cellU = ((u * 3) % 1) - 0.5;
            const cellV = ((v * 3) % 1) - 0.5;
            const octa = Math.max(Math.abs(cellU), Math.abs(cellV), (Math.abs(cellU) + Math.abs(cellV)) * 0.72);
            const cell = `${Math.floor(u * 3)},${Math.floor(v * 3)}`;
            const small =
                Math.min(Math.abs(Math.abs(cellU) - 0.5), 1) < 0.1 &&
                Math.min(Math.abs(Math.abs(cellV) - 0.5), 1) < 0.1;
            const isOctagon = octa < 0.4;
            const isGrout = !isOctagon && !small;
            const tone = 0.9 + hashUnit(seed, hash(seed, cell)) * 0.12;
            const cloud = noise.fractal(u, v, 3, 4);
            writeRgb(texel.color, isGrout ? grout : isOctagon ? octagon : dot, tone * (0.96 + cloud * 0.08));
            texel.relief = isGrout ? 0 : 0.8;
            texel.roughness = isGrout ? 0.9 : 0.14;
        })
        .toTextureSet(1);
};

/** Concrete with its pebbles showing: a washed surface of rounded stones in a grey matrix. */
export const aggregateTexture = ({
    seed,
    matrix,
    stones,
    size = 512,
}: {
    seed: number;
    matrix: Rgb;
    stones: Rgb[];
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const cell = noise.sample(u, v, 72);
            const pebble = smoothstep(0.52, 0.6, noise.sample(u, v, 56));
            const choice = stones[Math.floor(hashUnit(seed, Math.floor(cell * 60)) * stones.length)];
            const colour = pebble > 0.5 ? choice : matrix;
            writeRgb(texel.color, colour, 0.86 + noise.sample(u, v, 200) * 0.2);
            texel.relief = pebble > 0.5 ? 0.9 : 0.35;
            texel.roughness = pebble > 0.5 ? 0.35 : 0.85;
        })
        .toTextureSet(2);
};

/** Concrete cast in vertical ribs, each a hand wide, their crowns worn pale and their valleys stained. */
export const ribbedConcreteTexture = ({
    seed,
    color,
    ribs = 8,
    size = 512,
}: TextureOptions & {
    ribs?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const local = (u * ribs) % 1;
            const crown = Math.sin(local * Math.PI);
            const stain = smoothstep(0.5, 0.85, noise.fractal(u * 0.3, v, 2, 3, 1)) * (1 - crown);
            writeRgb(texel.color, color, 0.72 + crown * 0.26 - stain * 0.22 + noise.sample(u, v, 128) * 0.06);
            texel.relief = crown;
            texel.roughness = 0.9;
        })
        .toTextureSet(2.4);
};

/** Bush-hammered concrete: a surface pocked all over by the hammer, in small dark craters. */
export const bushHammeredTexture = ({ seed, color, size = 512 }: TextureOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const pit = smoothstep(0.58, 0.72, noise.sample(u, v, 90));
            const coarse = noise.fractal(u, v, 2, 5);
            writeRgb(texel.color, color, 0.88 + coarse * 0.12 - pit * 0.3);
            texel.relief = 0.75 - pit * 0.6;
            texel.roughness = 0.94;
        })
        .toTextureSet(2.2);
};

/** A woven cloth: warp and weft threads in two colours, a band of pattern across it, frayed with age. */
export const wovenTextileTexture = ({
    seed,
    warp,
    weft,
    pattern,
    size = 512,
}: {
    seed: number;
    warp: Rgb;
    weft: Rgb;
    pattern: Rgb;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const over = (x + y * 2) % 4 < 2;
            const stripe = Math.abs(((v * 3) % 1) - 0.5) < 0.09;
            const zigzag =
                Math.abs(((u * 8) % 1) - 0.5) * 2 < smoothstep(0, 1, Math.abs(((v * 3) % 1) - 0.5) * 8) * 0.9;
            const motif = stripe && zigzag;
            const thread = over ? warp : weft;
            const fibre = hashUnit(seed, x, y);
            const wear = noise.fractal(u, v, 2, 4);
            writeRgb(texel.color, mixRgb(motif ? pattern : thread, [0.4, 0.34, 0.26], wear * 0.25), 0.8 + fibre * 0.24);
            texel.relief = over ? 0.8 : 0.5;
            texel.roughness = 0.95;
        })
        .toTextureSet(1.2);
};

/** Dressed sandstone laid in courses of uneven height, each block its own warm tone, mortared. */
export const courseStoneTexture = ({
    seed,
    color,
    meters,
    courses = 6,
    mortar,
    size = 512,
}: {
    seed: number;
    color: Rgb;
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
    courses?: number;
    /** The mortar of fine joints, where they are not wide and black with age. */
    mortar?: Rgb;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const stone = scatteredPhoto({ seed, meters, photo: 'rock', patch: 1, canvas });
    return canvas
        .paint((texel, { u, v }) => {
            const course = Math.floor(v * courses);
            const local = (v * courses) % 1;
            const blocks = 2 + (hash(seed, course) % 3);
            const shifted = (u + hashUnit(seed, course)) % 1;
            const block = Math.floor(shifted * blocks);
            const across = (shifted * blocks) % 1;
            const wide = mortar ? 0.4 : 1;
            const joint =
                Math.min(local, 1 - local) < 0.04 * wide || Math.min(across, 1 - across) < (0.03 / blocks) * 3 * wide;
            const tone = 0.82 + hashUnit(seed, course, block) * 0.2;
            const grit = noise.sample(u, v, 160);
            if (joint && mortar) writeRgb(texel.color, mortar, 0.92 + grit * 0.1);
            else writeRgb(texel.color, color, joint ? 0.45 : tone + grit * 0.08);
            texel.relief = joint ? (mortar ? 0.3 : 0) : 0.6 + grit * 0.3;
            texel.roughness = joint ? 0.95 : 0.7;
            if (!joint) overlayPhoto(texel, stone, u, v, 0.6);
        })
        .toTextureSet(1.6);
};

/** The leathers and cloths old books are bound in. */
const bindings: readonly Rgb[] = [
    [0.36, 0.15, 0.1],
    [0.22, 0.12, 0.08],
    [0.13, 0.2, 0.15],
    [0.45, 0.3, 0.16],
    [0.15, 0.16, 0.26],
    [0.52, 0.42, 0.28],
    [0.28, 0.07, 0.08],
];

/**
 * Shelves of old books, five to a repeat and forty-four places to a shelf: no two spines of a height, gilt bands and a
 * label on the better ones, sets of a few in one binding, and dark over the tops of them.
 */
export const bookWallTexture = (seed: number, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const [places, shelves] = [44, 5];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const shelf = Math.floor(v * shelves);
            const up = 1 - (v * shelves - shelf);
            const place = Math.floor(u * places);
            const across = u * places - place;
            // Books come in sets of four places: some sets share a binding, the rest are bound one by one.
            const set = Math.floor(place / 4);
            const isSet = hashUnit(seed, set, shelf, 1) < 0.45;
            const book = isSet ? 1000 + set : place;
            const tall = 0.62 + hashUnit(seed, book, shelf, 2) * 0.22 + (isSet ? 0 : hashUnit(seed, place, 3) * 0.03);
            texel.roughness = 0.7;
            if (up < 0.07) {
                writeRgb(texel.color, [0.16, 0.1, 0.07], 0.9 + noise.sample(u, v, 32) * 0.2);
                texel.relief = 1;
                return;
            }
            if (up > 0.07 + tall || across < 0.05 || across > 0.96) {
                writeRgb(texel.color, [0.03, 0.022, 0.016], 1);
                texel.relief = 0;
                return;
            }
            const height = (up - 0.07) / tall;
            const binding = bindings[Math.floor(hashUnit(seed, book, shelf, 4) * bindings.length)];
            const isBanded = hashUnit(seed, book, shelf, 5) < 0.6;
            const band = isBanded && [0.12, 0.3, 0.72, 0.9].some((at) => Math.abs(height - at) < 0.012);
            const label = isBanded && height > 0.5 && height < 0.64;
            const round = Math.sqrt(Math.max(0, 1 - ((across - 0.5) * 1.9) ** 2));
            const leather = label ? scaleRgb(binding, 0.5) : binding;
            writeRgb(
                texel.color,
                band ? [0.72, 0.55, 0.26] : leather,
                (0.45 + round * 0.55) * (0.85 + noise.sample(u, v, 64) * 0.3),
            );
            texel.relief = 0.35 + round * 0.4 + (band ? 0.1 : 0);
        })
        .toTextureSet(1.2);
};

/** Carpet of fans laid like scales, four across a repeat: ribs opening from each foot, a border and a rim in a second ink. */
export const fanCarpetTexture = ({
    seed,
    ground,
    rib,
    rim,
    size = 512,
}: {
    seed: number;
    ground: Rgb;
    rib: Rgb;
    rim: Rgb;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const [across, up] = [u * 4, v * 4];
            // The scale on top is the lowest one that reaches here, since each row covers the feet of the row above it.
            let row = Math.floor(up / 0.25) - 2;
            let [dx, dy] = [0, 0];
            for (; row * 0.25 <= up; row++) {
                const offset = row % 2 ? 0.5 : 0;
                dx = across - offset - Math.round(across - offset);
                dy = up - row * 0.25;
                if (Math.hypot(dx, dy) < 0.5) break;
            }
            const out = Math.hypot(dx, dy) * 2;
            const fold = (Math.atan2(dy, dx) / Math.PI) * 11;
            const ribbed = Math.abs(fold - Math.round(fold)) < 0.09 / Math.max(out, 0.2);
            const ink =
                out > 0.92 || Math.abs(out - 0.74) < 0.025
                    ? rim
                    : ribbed && out < 0.72
                      ? rib
                      : scaleRgb(ground, 0.72 + out * 0.4);
            const fibre = hashUnit(seed, x, y);
            writeRgb(texel.color, ink, 0.8 + fibre * 0.22 + noise.fractal(u, v, 2, 4) * 0.08);
            texel.relief = fibre;
            texel.roughness = 0.96;
        })
        .toTextureSet(1.2);
};

/**
 * The pigeonholes behind a hotel's desk, eight by eight to a repeat: dark boxes in a wooden rack, a brass number under
 * each, a key on its tasselled fob hanging in most and a letter leaning in a few.
 */
export const keyRackTexture = (seed: number, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const count = 8;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [column, row] = [Math.floor(u * count), Math.floor(v * count)];
            const [across, up] = [u * count - column, 1 - (v * count - row)];
            const isRack = across < 0.07 || across > 0.93 || up < 0.2 || up > 0.95;
            texel.roughness = 0.6;
            if (isRack) {
                const isPlate = Math.abs(across - 0.5) < 0.16 && up > 0.05 && up < 0.15;
                const grain = 0.8 + noise.sample(u, v * 4, 64) * 0.35;
                writeRgb(texel.color, isPlate ? [0.8, 0.64, 0.32] : [0.52, 0.31, 0.18], isPlate ? 1 : grain);
                texel.relief = isPlate ? 1 : 0.85;
                return;
            }
            const hung = hashUnit(seed, column, row, 1);
            const sway = (hashUnit(seed, column, row, 2) - 0.5) * 0.14;
            const center = 0.5 + sway * (0.95 - up);
            const isKey = hung < 0.72 && up > 0.6 && up < 0.88 && Math.abs(across - center) < (up > 0.78 ? 0.07 : 0.03);
            const isFob = hung < 0.72 && up > 0.28 && up < 0.6 && Math.abs(across - center) < 0.05 + (0.6 - up) * 0.16;
            const isLetter = hung > 0.86 && up < 0.62 + across * 0.12 && across > 0.18 && across < 0.8;
            const depth = 0.35 + 0.65 * smoothstep(0, 0.5, Math.min(across, 1 - across) + 0.1) * (1 - up * 0.6);
            if (isKey) writeRgb(texel.color, [0.82, 0.66, 0.34], 1);
            else if (isFob) writeRgb(texel.color, [0.68, 0.1, 0.11], 0.85 + across * 0.3);
            else if (isLetter) writeRgb(texel.color, [0.78, 0.72, 0.6], 0.9);
            else writeRgb(texel.color, [0.17, 0.095, 0.06], depth);
            texel.relief = isKey || isFob ? 0.7 : isLetter ? 0.4 : 0;
        })
        .toTextureSet(1.4);
};
