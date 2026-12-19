import { smoothstep } from '../../shared/math';
import { hashUnit, SeededRandom } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/**
 * Glass that the sun shines through from somewhere behind it, never showing what is out there: frosted
 * panes, glass block, reeded and leaded glass, paper screens, louvres, and frosting with the shadows of
 * leaves moving on it. Each is a glow map, brightest where the most light comes through; the material's
 * colour tints it.
 */

const lead: Rgb = [0.035, 0.035, 0.04];

/** A frosted pane's light: brightest towards the top, where more sky reaches it, and a little uneven. */
const frosting = (noise: PeriodicNoise, u: number, v: number): number =>
    0.82 + (1 - v) * 0.12 + (noise.fractal(u, v, 4, 3) - 0.5) * 0.1;

/** Frosted panes in a grid of steel glazing bars, `columns` by `rows` to a repeat. */
export const backlitPaneTexture = (seed: number, columns: number, rows: number, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const bar = 0.03;
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const paneU = (u * columns) % 1;
                const paneV = (v * rows) % 1;
                const mullion = Math.min(paneU, 1 - paneU) < bar || Math.min(paneV, 1 - paneV) < bar * 0.8;
                writeRgb(texel.color, mullion ? lead : [1, 1, 1], mullion ? 1 : frosting(noise, u, v));
            })
            .colorImage(),
    };
};

/** Glass block: square bricks of pressed glass in pale mortar, each brighter in its rippled heart. */
export const glassBlockTexture = (seed: number, blocks = 4, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const mortar: Rgb = [0.16, 0.16, 0.15];
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const [bu, bv] = [(u * blocks) % 1, (v * blocks) % 1];
                const edge = Math.min(bu, 1 - bu, bv, 1 - bv);
                if (edge < 0.045) {
                    writeRgb(texel.color, mortar);
                    return;
                }
                const [cx, cy] = [bu - 0.5, bv - 0.5];
                const ripple = 0.5 + 0.5 * Math.cos(Math.hypot(cx, cy) * 38 + noise.sample(u, v, 8) * 3);
                const rim = smoothstep(0.045, 0.16, edge);
                const which = hashUnit(seed, Math.floor(u * blocks), Math.floor(v * blocks));
                writeRgb(texel.color, [1, 1, 1], (0.5 + rim * 0.38 + ripple * 0.12) * (0.88 + which * 0.12));
            })
            .colorImage(),
    };
};

/** Reeded glass: upright flutes, each a bright line between two soft ones, the light bent along them. */
export const reededGlassTexture = (seed: number, flutes = 24, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const flute = (u * flutes) % 1;
                const lens = Math.sin(flute * Math.PI);
                const glint = smoothstep(0.82, 1, lens) * 0.18;
                writeRgb(texel.color, [1, 1, 1], 0.6 + lens * 0.26 + glint + (noise.sample(u, v, 6, 3) - 0.5) * 0.06);
            })
            .colorImage(),
    };
};

/** A paper screen in a lattice of thin wooden bars, the paper a little uneven, warmer where it is thicker. */
export const paperScreenTexture = (seed: number, columns = 3, rows = 4, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const wood: Rgb = [0.09, 0.06, 0.035];
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const [cu, cv] = [(u * columns) % 1, (v * rows) % 1];
                if (Math.min(cu, 1 - cu) < 0.035 || Math.min(cv, 1 - cv) < 0.028) {
                    writeRgb(texel.color, wood);
                    return;
                }
                const fibre = noise.fractal(u, v, 16, 3);
                writeRgb(texel.color, mixRgb([1, 1, 1], [1, 0.9, 0.76], fibre * 0.6), 0.78 + fibre * 0.08);
            })
            .colorImage(),
    };
};

/**
 * Frosted glass with the blurred shadows of a tree outside lying on it: branches and clumps of leaves,
 * as if the sun stood behind a garden nobody can see.
 */
export const dappledGlassTexture = (seed: number, size = 512): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const random = new SeededRandom(seed);
    // Branches, as wandering lines across the repeat, wrapping at its edges.
    const branches = Array.from({ length: 5 }, () => ({
        u: random.range(0, 1),
        slope: random.range(-0.6, 0.6),
        bend: random.range(-0.15, 0.15),
        width: random.range(0.006, 0.016),
    }));
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const leaves = smoothstep(0.5, 0.62, noise.fractal(u, v, 6, 4));
                let branch = 0;
                for (const b of branches) {
                    const along = b.u + b.slope * v + b.bend * Math.sin(v * Math.PI * 2);
                    const off = Math.abs(((u - along + 1.5) % 1) - 0.5);
                    branch = Math.max(branch, 1 - smoothstep(b.width, b.width * 2.6, off));
                }
                const shade = Math.max(leaves * 0.55, branch * 0.5);
                writeRgb(texel.color, [1, 1, 1], frosting(noise, u, v) * (1 - shade));
            })
            .colorImage(),
    };
};

/** Leaded glass: quarries of tinted glass set diagonally in lead cames, some panes a little darker. */
export const leadedGlassTexture = (seed: number, diamonds = 4, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const [a, b] = [(u + v) * diamonds, (u - v + 1) * diamonds];
                const [fa, fb] = [a % 1, b % 1];
                if (Math.min(fa, 1 - fa) < 0.04 || Math.min(fb, 1 - fb) < 0.04) {
                    writeRgb(texel.color, lead);
                    return;
                }
                const pane = hashUnit(seed, Math.floor(a), Math.floor(b));
                const seeded = 0.9 + (noise.sample(u, v, 32) - 0.5) * 0.14;
                writeRgb(texel.color, mixRgb([1, 1, 1], [1, 0.82, 0.58], pane * 0.5), (0.7 + pane * 0.22) * seeded);
            })
            .colorImage(),
    };
};

/** Light between the slats of louvres, each slat dark below and catching the light on its top edge. */
export const louvreTexture = (seed: number, slats = 10, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const s = (v * slats) % 1;
                const slat = s < 0.55;
                const lit = slat ? smoothstep(0.38, 0.55, s) * 0.35 : 0.85 + (noise.sample(u, v, 4) - 0.5) * 0.1;
                writeRgb(texel.color, [1, 1, 1], slat ? 0.05 + lit : lit);
            })
            .colorImage(),
    };
};

/** Milk glass with no bars at all: only the faint cloud of the frosting. */
export const milkGlassTexture = (seed: number, size = 256): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) =>
                writeRgb(texel.color, [1, 1, 1], 0.84 + (noise.fractal(u, v, 3, 4) - 0.5) * 0.14),
            )
            .colorImage(),
    };
};
