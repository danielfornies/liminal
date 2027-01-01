import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, scaleRgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { overlayPhoto, scatteredPhoto } from './surfacePhotos';
import { pileContrast } from './surfaceTextures';
import { type InkedOptions, TexelCanvas, type TextureOptions, type TextureSet } from './TexelCanvas';

/** 1 inside a shape and 0 outside it, by the distance to its edge (below 0 inside), softened over `soft`. */
const within = (distance: number, soft: number): number => 1 - smoothstep(-soft, soft, distance);

/** How far a point `along` a leaf's spine and `across` it lies outside a leaf `long` and at its widest `wide`. */
const leafDistance = (along: number, across: number, long: number, wide: number): number => {
    if (along < 0 || along > long) return Math.min(Math.hypot(along, across), Math.hypot(along - long, across));

    return Math.abs(across) - wide * Math.sin((along / long) ** 0.8 * Math.PI);
};

/** The leaves of a palmette, each leaning so far from upright, so long and so wide, against its height. */
const palmetteLeaves = [
    [0, 0.42, 0.055],
    [0.42, 0.37, 0.05],
    [0.84, 0.29, 0.045],
    [1.3, 0.22, 0.04],
] as const;

/** How far a point lies outside a palmette, `aside` of its axis and `up` from its heart, two leaves curling over at its foot. */
const palmetteDistance = (aside: number, up: number): number => {
    const x = Math.abs(aside);
    let nearest = Number.POSITIVE_INFINITY;
    for (const [lean, long, wide] of palmetteLeaves) {
        const [dx, dy] = [Math.sin(lean), Math.cos(lean)];
        const rise = up + 0.1;
        nearest = Math.min(nearest, leafDistance(x * dx + rise * dy, x * dy - rise * dx, long, wide));
    }
    const curled = up + 0.15 + x * x * 2.6;
    const calyx = leafDistance(x * 0.98 - curled * 0.2, curled, 0.21, 0.022);
    const drop = leafDistance(-(up + 0.17), x, 0.2, 0.034);
    return Math.min(nearest, calyx, drop);
};

/**
 * How much ink of an ogee pattern lies at a point: bands that swell and close about a palmette, each row of them set half
 * a step on from the last, `columns` by `rows` to a repeat. From 0 for the bare ground to 1.
 */
const ogeeInk = (u: number, v: number, [columns, rows]: Vec2, soft: number): number => {
    const across = Math.abs(((u * columns) % 1) - 0.5);
    const down = (v * rows) % 1;
    const swell = 0.25 + 0.17 * Math.cos((down - 0.5) * Math.PI * 2);
    const isInner = across < swell;
    const band = Math.abs(across - swell);
    // Whichever palmette the band here closes about: the one in the middle of the cell, or the one half a step on.
    const aside = isInner ? across : 0.5 - across;
    const up = isInner ? 0.5 - down : down < 0.5 ? -down : 1 - down;
    const motif = palmetteDistance(aside * 1.05, up * 1.05);
    return Math.max(within(band - 0.016, soft), within(Math.abs(band - 0.042) - 0.004, soft), within(motif, soft));
};

/** Silk damask: palmettes in ogees, woven in a glossier thread than their ground, with the fine ribs of the weave across both. */
export const ogeeDamaskTexture = ({ seed, ground, ink, size = 512 }: InkedOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, y }) => {
            const motif = ogeeInk(u, v, [2, 2], 0.008);
            const rib = y % 2 ? 1 : 0.955;
            const slub = 0.96 + noise.sample(u, v, 24, 180) * 0.07;
            writeRgb(texel.color, mixRgb(ground, ink, motif), rib * slub);
            texel.relief = 0.4 + motif * 0.35;
            texel.roughness = 0.82 - motif * 0.4;
        })
        .toTextureSet(1.1);
};

/** Deep pile carpet woven in the same ogees: palmettes in one ink, the bands about them in another. */
export const ogeeCarpetTexture = ({ seed, ground, ink, size = 512 }: InkedOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const motif = ogeeInk(u, v, [4, 3], 0.012);
            const fibre = hashUnit(seed, x, y);
            const tread = noise.fractal(u, v, 3, 3);
            writeRgb(texel.color, mixRgb(ground, ink, motif), 0.78 + fibre * 0.2 + tread * 0.08);
            texel.relief = fibre;
            texel.roughness = 0.96;
        })
        .toTextureSet(1.2);
};

/** How far a point lies inside a frame that stands `inset` metres in from the sides of a panel `wide` by `tall`; below 0 outside it. */
const insideFrame = (x: number, y: number, [wide, tall]: Vec2, inset: number): number =>
    Math.min(x - inset, wide - inset - x, y - inset, tall - inset - y);

/**
 * Painted panelling as in a Paris drawing room: tall panels, each in a carved moulding with a gilt bead run along it and
 * a finer frame within. One panel to a repeat, its foot `foot` metres up the repeat, where the dado ends.
 */
export const boiserieTexture = ({
    seed,
    paint,
    gilt,
    meters,
    foot,
    size = 512,
}: {
    seed: number;
    paint: Rgb;
    gilt: Rgb;
    /** The metres the texture covers along `u` and `v`, as its material's `repeatMeters`. */
    meters: Vec2;
    foot: number;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const [wide, tall] = meters;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const x = u * wide;
            const y = ((1 - v) * tall - foot + 2 * tall) % tall;
            const outer = insideFrame(x, y, meters, 0.09);
            const inner = insideFrame(x, y, meters, 0.17);
            // A torus, a hollow and a bead, from the outside of the moulding in.
            const torus = Math.max(0, 1 - ((outer - 0.012) / 0.012) ** 2);
            const hollow = Math.max(0, 1 - ((outer - 0.034) / 0.012) ** 2);
            const fillet = Math.max(0, 1 - ((inner - 0.004) / 0.004) ** 2);
            const gilded = Math.max(within(Math.abs(outer - 0.05) - 0.006, 0.0015), fillet > 0 ? 0.85 : 0);
            const bead = 0.75 + 0.25 * Math.abs(Math.sin(((x + y) / 0.018) * Math.PI));
            const shade = 1 - hollow * 0.2 - Math.max(0, 0.06 * (1 - Math.abs(outer) / 0.004));
            const brush = 0.97 + noise.sample(u, v, 12, 90) * 0.04;
            writeRgb(texel.color, mixRgb(paint, gilt, gilded), shade * (gilded > 0.5 ? bead : brush));
            texel.relief = 0.45 + torus * 0.5 - hollow * 0.3 + gilded * 0.35;
            texel.roughness = 0.55 - gilded * 0.22;
        })
        .toTextureSet(2.4);
};

/**
 * Wallpaper that has hung too long: a small sprig in ranks gone nearly to nothing, a drop every half metre whose seams
 * have lifted and browned, and the glue ghosting through.
 */
export const fadedPaperTexture = ({
    seed,
    ground,
    sprig,
    meters,
    size = 512,
}: {
    seed: number;
    ground: Rgb;
    sprig: Rgb;
    meters: Vec2;
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const drops = Math.max(1, Math.round(meters[0] / 0.53));
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [column, row] = [u * drops * 4, v * Math.round(meters[1] / 0.16)];
            const shifted = column + (Math.floor(row) % 2 ? 0.5 : 0);
            const [dx, dy] = [(shifted % 1) - 0.5, 0.5 - (row % 1)];
            const petals = Math.hypot(dx, dy - 0.08) - 0.13 - 0.05 * Math.cos(Math.atan2(dy - 0.08, dx) * 5);
            const stalk = Math.max(Math.abs(dx - dy * 0.12) - 0.018, dy - 0.02, -dy - 0.34);
            const print = Math.max(within(petals, 0.03), within(stalk, 0.02) * 0.8);
            const fade = 0.22 + noise.fractal(u, v, 3, 3) * 0.5;
            const drop = (u * drops) % 1;
            const seam = Math.min(drop, 1 - drop) * 0.53;
            const lifted = within(seam - 0.0025, 0.0015);
            const browned = Math.max(0, 1 - seam / 0.03) * (0.25 + noise.sample(u, v, 2, 9) * 0.5);
            const mottle = 0.9 + noise.fractal(u, v, 5, 4) * 0.14;
            const paper = mixRgb(mixRgb(ground, sprig, print * fade), [0.3, 0.2, 0.09], clamp(browned, 0, 1) * 0.6);
            writeRgb(texel.color, paper, mottle * (1 - lifted * 0.32));
            texel.relief = 0.5 + browned * 0.4 - lifted * 0.4 + noise.fractal(u, v, 7, 3) * 0.12;
            texel.roughness = 0.86;
        })
        .toTextureSet(1.6);
};

/** The wallpaper of 1974: rounded lozenges one inside the other, four inks deep, in columns that touch. */
export const lozengePaperTexture = ({
    seed,
    inks,
    size = 512,
}: {
    seed: number;
    /** From the ground between the lozenges to the heart of each. */
    inks: readonly [Rgb, Rgb, Rgb, Rgb];
    size?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const row = v * 3;
            const column = u * 3;
            const nearest = [0, 0.5]
                .map((shift) => {
                    const dx = Math.abs(((column + shift) % 1) - 0.5) * 2;
                    const dy = Math.abs(((row + shift) % 1) - 0.5) * 2;
                    return (dx ** 1.5 + dy ** 1.5) ** (1 / 1.5);
                })
                .reduce((a, b) => Math.min(a, b));
            let ink = inks[0];
            for (const [index, edge] of [0.92, 0.62, 0.32].entries())
                ink = mixRgb(ink, inks[index + 1], within(nearest - edge, 0.012));
            const age = noise.fractal(u, v, 3, 4);
            writeRgb(texel.color, mixRgb(ink, [0.45, 0.36, 0.2], age * 0.22), 0.94 + age * 0.06);
            texel.relief = 0.5;
            texel.roughness = 0.6;
        })
        .toTextureSet(0.6);
};

/** Cheap ply, its grain printed on and a groove cut every hand or so to pass for boards, scuffed at the foot. */
export const groovedPlyTexture = ({ seed, color, size = 512 }: TextureOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const grooves = [0, 0.13, 0.31, 0.42, 0.62, 0.71, 0.9];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const board = grooves.filter((at) => at <= u).length;
            const distance = Math.min(...[...grooves, 1].map((at) => Math.abs(u - at)));
            const groove = within(distance - 0.004, 0.0015);
            const streak = noise.sample((u + hashUnit(seed, board)) % 1, v, 150, 3);
            const figure = noise.sample((u + hashUnit(seed, board, 1)) % 1, v, 28, 2);
            const tone = 0.86 + hashUnit(seed, board, 2) * 0.16;
            writeRgb(texel.color, color, groove ? 0.3 : tone * (0.74 + streak * 0.24 + figure * 0.18));
            texel.relief = groove ? 0 : 0.7;
            texel.roughness = 0.5 + streak * 0.12;
        })
        .toTextureSet(1.4);
};

/** Carpet walked flat: whatever was woven into it a shade off its ground now, the pile matted into clots. */
export const mattedCarpetTexture = ({
    seed,
    color,
    meters,
    size = 768,
}: TextureOptions & { meters: Vec2 }): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const pile = scatteredPhoto({ seed, meters, photo: 'carpet', patch: 0.5, turned: false, canvas });
    return canvas
        .paint((texel, { u, v, x, y }) => {
            const across = Math.abs(((u * 5) % 1) - 0.5) + Math.abs(((v * 5) % 1) - 0.5);
            const ghost = within(Math.abs(across - 0.36) - 0.05, 0.04);
            const clot = noise.fractal(u, v, 24, 3);
            const fibre = hashUnit(seed, x, y);
            const ink = mixRgb(color, scaleRgb(color, 1.5), ghost * 0.3);
            writeRgb(texel.color, ink, 0.62 + clot * 0.42 + fibre * 0.16);
            texel.relief = clot * 0.7 + fibre * 0.3;
            texel.roughness = 0.98;
            overlayPhoto(texel, pile, u, v, pileContrast);
        })
        .toTextureSet(1.5);
};
