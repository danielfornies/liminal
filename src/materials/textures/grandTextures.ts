import { smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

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
            const stain = smoothstep(0.6, 0.9, noise.fractal(u, v, 1, 4)) * 0.25;
            const colour = wide || hair ? ink : ground;
            writeRgb(texel.color, mixRgb(colour, [0.35, 0.3, 0.22], stain), 0.92 + silk * 0.08);
            texel.relief = wide ? 0.6 : 0.4;
            texel.roughness = wide ? 0.5 : 0.8;
        })
        .toTextureSet(0.8);
};

/** Herringbone parquet: short boards laid in chevrons, each its own tone, waxed. */
export const parquetTexture = ({
    seed,
    color,
    pairs = 6,
    size = 512,
}: {
    seed: number;
    color: Rgb;
    pairs?: number;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            // Boards run at forty-five degrees, a column of them leaning one way and the next the other.
            const column = Math.floor(u * pairs);
            const lean = column % 2 ? 1 : -1;
            const along = (v * pairs * 2 + lean * ((u * pairs) % 1) * 2 + column) % 2;
            const board = Math.floor(v * pairs * 2 + lean * ((u * pairs) % 1) * 2 + column);
            const edge = Math.min((u * pairs) % 1, 1 - ((u * pairs) % 1));
            const seam = edge < 0.03 || Math.abs(along - Math.round(along)) < 0.03;
            const tone = hashUnit(seed, column, board);
            const grain = 0.5 + 0.5 * Math.sin(((u * pairs * 12) % 1) * Math.PI * 2 + noise.fractal(u, v, 2, 3) * 5);
            writeRgb(texel.color, color, seam ? 0.3 : 0.72 + tone * 0.22 + grain * 0.1);
            texel.relief = seam ? 0 : 0.7;
            texel.roughness = seam ? 1 : 0.4 + grain * 0.1;
        })
        .toTextureSet(1.4);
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
}: {
    seed: number;
    color: Rgb;
    ribs?: number;
    size?: number;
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
export const bushHammeredTexture = ({
    seed,
    color,
    size = 512,
}: {
    seed: number;
    color: Rgb;
    size?: number;
}): TextureSet => {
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
    courses = 6,
    size = 512,
}: {
    seed: number;
    color: Rgb;
    courses?: number;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const course = Math.floor(v * courses);
            const local = (v * courses) % 1;
            const blocks = 2 + (hash(seed, course) % 3);
            const shifted = (u + hashUnit(seed, course)) % 1;
            const block = Math.floor(shifted * blocks);
            const across = (shifted * blocks) % 1;
            const joint = Math.min(local, 1 - local) < 0.04 || Math.min(across, 1 - across) < (0.03 / blocks) * 3;
            const tone = 0.82 + hashUnit(seed, course, block) * 0.2;
            const grit = noise.sample(u, v, 160);
            writeRgb(texel.color, color, joint ? 0.45 : tone + grit * 0.08);
            texel.relief = joint ? 0 : 0.6 + grit * 0.3;
            texel.roughness = joint ? 0.95 : 0.7;
        })
        .toTextureSet(1.6);
};
