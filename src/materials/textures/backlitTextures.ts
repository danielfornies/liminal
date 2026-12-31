import { lerp, smoothstep } from '../../shared/math';
import { hashUnit, SeededRandom } from '../../shared/random';
import { mixRgb, type Rgb, scaleRgb, writeRgb } from './colors';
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

/** Coloured glass with a light behind it: amber twice, dark green, clear, brown, wine and a smoky blue. */
const bottleGlass: Rgb[] = [
    [0.62, 0.3, 0.05],
    [0.5, 0.2, 0.03],
    [0.09, 0.22, 0.08],
    [0.66, 0.6, 0.46],
    [0.24, 0.09, 0.03],
    [0.26, 0.03, 0.03],
    [0.3, 0.4, 0.4],
];

/** Half the width of a bottle at `height` of its own, from 0 at its foot to 1 at its cork, as a part of its place. */
const bottleHalfWidth = (height: number, wide: number, shoulder: number): number =>
    lerp(wide, 0.1, smoothstep(shoulder, shoulder + 0.16, height)) - 0.05 * smoothstep(0.05, 0, height);

/** The light through one bottle, `across` its middle by a part of its half width and `height` up it, or its cork or label. */
const bottleLight = (glass: Rgb, across: number, height: number, label: number): Rgb => {
    if (height > 0.93) return [0.05, 0.03, 0.02];

    const round = Math.sqrt(Math.max(0, 1 - across * across));
    if (label > 0.45 && height > 0.14 && height < 0.38) return scaleRgb([0.34, 0.27, 0.17], 0.25 + round * 0.6);

    // The glass is thickest at its sides and its foot, and a streak of the light stands down one side of it.
    const thick = 0.12 + round ** 1.6 * 0.95 - 0.5 * smoothstep(0.08, 0, height);
    const streak = smoothstep(0.12, 0, Math.abs(across + 0.55)) * 0.5;
    return mixRgb(scaleRgb(glass, Math.max(0.05, thick)), [1, 0.86, 0.6], streak * 0.5);
};

/**
 * Shelves of bottles with a glowing wall behind them, four rows of fourteen to a repeat, no two alike, and the dark
 * shapes of a second row in the gaps between them. The light rises from the back of each shelf and fades as it goes.
 */
export const bottleWallTexture = (seed: number, size = 512): TextureSet => {
    const [columns, rows] = [14, 4];
    /** Where a texel falls on the bottle of one rank that stands in its way, if one does. */
    const strike = (rank: number, at: number, row: number, fromFoot: number) => {
        const column = ((Math.floor(at) % columns) + columns) % columns;
        const draw = (index: number) => hashUnit(seed + rank * 17 + index, column, row);
        const height = fromFoot / (0.6 + draw(1) * 0.26);
        if (height > 1) return;

        const across =
            (at - Math.floor(at) - 0.5) / bottleHalfWidth(height, 0.31 + draw(2) * 0.13, 0.5 + draw(3) * 0.18);
        if (Math.abs(across) < 1)
            return { across, height, glass: bottleGlass[Math.floor(draw(4) * bottleGlass.length)], label: draw(5) };
    };
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const row = Math.floor(v * rows);
                const fromFoot = 1 - (v * rows - row);
                const wall = scaleRgb([1, 0.84, 0.58], 0.3 + 0.62 * (1 - fromFoot) ** 1.5);
                const near = strike(0, u * columns, row, fromFoot);
                if (near) {
                    writeRgb(texel.color, bottleLight(near.glass, near.across, near.height, near.label));
                    return;
                }
                const far = strike(1, u * columns + 0.5, row, fromFoot * 1.06);
                writeRgb(texel.color, far ? mixRgb(wall, scaleRgb(far.glass, 0.5), 0.72) : wall);
            })
            .colorImage(),
    };
};

/** The rows of towers of a night city, the nearest first: how many to a repeat, how tall, how small their windows and how lit the haze. */
const towerRows = [
    { towers: 7, tall: [0.16, 0.5], windows: [5, 46], haze: 0, lit: 0.2 },
    { towers: 11, tall: [0.28, 0.72], windows: [6, 70], haze: 0.35, lit: 0.26 },
    { towers: 17, tall: [0.34, 0.86], windows: [5, 96], haze: 0.62, lit: 0.3 },
] as const;

/**
 * A city by night, seen from a high floor through haze lit from the streets: three rows of towers, each paler than the one
 * before it, with a few of their windows lit and a red lamp on the tallest. One repeat across; its top is the sky.
 */
export const nightCityTexture = (seed: number, size = 1024): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v }) => {
                const up = 1 - v;
                const glow = Math.exp(-up * 2.6) * (0.85 + noise.fractal(u, v, 3, 3) * 0.3);
                const sky = mixRgb([0.012, 0.018, 0.045], [0.42, 0.24, 0.13], glow);
                for (const [index, row] of towerRows.entries()) {
                    const tower = Math.floor(u * row.towers);
                    const draw = (salt: number) => hashUnit(seed + index * 31 + salt, tower);
                    const across = u * row.towers - tower;
                    const margin = 0.02 + draw(1) * 0.16;
                    const height = row.tall[0] + draw(2) * (row.tall[1] - row.tall[0]);
                    const crown =
                        across > margin * 2 + 0.12 && across < 0.84 - margin ? height + draw(3) * 0.06 : height;
                    if (across < margin || across > 1 - margin * 0.7 || up > crown) continue;

                    const inside = (across - margin) / (1 - margin * 1.7);
                    const [columns, floors] = row.windows;
                    const [column, floor] = [Math.floor(inside * columns), Math.floor(up * floors)];
                    const [inColumn, inFloor] = [inside * columns - column, up * floors - floor];
                    const isPane = inColumn > 0.24 && inColumn < 0.78 && inFloor > 0.28 && inFloor < 0.74;
                    const chance = hashUnit(seed + index, tower * 97 + column, floor);
                    const facade = mixRgb([0.012, 0.014, 0.024], sky, row.haze + 0.06);
                    const warm = hashUnit(seed + 5, tower * 53 + column, floor) < 0.75;
                    const lamp: Rgb = warm ? [1, 0.74, 0.4] : [0.62, 0.78, 1];
                    const isLit = isPane && up < height - 0.02 && chance < row.lit * (0.5 + draw(4));
                    writeRgb(texel.color, isLit ? mixRgb(lamp, sky, row.haze * 0.8) : facade);
                    return;
                }
                writeRgb(texel.color, sky);
            })
            .colorImage(),
    };
};
