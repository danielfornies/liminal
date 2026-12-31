import { clamp, floorMod, lerp, smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { overlayPhoto, scatteredPhoto } from './surfacePhotos';
import { TexelCanvas, type TextureOptions, type TextureSet } from './TexelCanvas';

/**
 * Surfaces centuries old: brick worn round, paint come away in scales, stones trodden smooth and rock cut by hand. Whatever
 * is broad and would be known again at the next repeat is left to the material's `patches`.
 */

/** How near a point lies to a hairline, from 0 to 1: a crack a texel or two across that wanders over the surface and gives out. */
const hairline = (noise: PeriodicNoise, u: number, v: number, period: number, thin: number): number => {
    const runs = smoothstep(0.5, 0.68, noise.sample(u, v, period + 1, period + 2));
    return runs && runs * smoothstep(thin * runs, 0, Math.abs(noise.fractal(u, v, period, 4) - 0.5));
};

type OldBrickOptions = {
    seed: number;
    /** The colours the bricks of it were fired in, each as common as it is often named. */
    bricks: readonly Rgb[];
    mortar: Rgb;
    /** How black the smoke of the city has turned it, from 0 to 1. */
    soot: number;
    columns: number;
    rows: number;
    size?: number;
};

/**
 * Brick laid by hand and left out in the weather: no two quite alike, their corners gone round, the face of one here and
 * there blown off by the frost, and the mortar crumbled back out of the joints or gone from them.
 */
export const oldBrickTexture = ({
    seed,
    bricks,
    mortar,
    soot,
    columns,
    rows,
    size = 768,
}: OldBrickOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    // The shape of a brick in the wall, for corners and joints as wide along it as across it.
    const long = rows / columns;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const sag = (noise.fractal(u, v, 4, 2) - 0.5) * 0.3;
            const y = v * rows + sag;
            const row = Math.floor(y);
            const x =
                u * columns + (floorMod(row, 2) ? 0.5 : 0) + (hashUnit(seed, 'lay', floorMod(row, rows)) - 0.5) * 0.12;
            const column = Math.floor(x);
            const own = hash(seed, floorMod(column, columns), floorMod(row, rows));
            const [bx, by] = [(x - column - 0.5) * long, y - row - 0.5];
            // Each stands a little askew, short and thick of its place.
            const askew = (hashUnit(own, 'askew') - 0.5) * 0.05;
            const [halfLong, halfHigh] = [
                long / 2 - lerp(0.05, 0.1, hashUnit(own, 'long')),
                0.5 - lerp(0.055, 0.11, hashUnit(own, 'high')),
            ];
            const corner = lerp(0.1, 0.24, hashUnit(own, 'corner'));
            const [ex, ey] = [Math.abs(bx) - halfLong + corner, Math.abs(by + bx * askew) - halfHigh + corner];
            const worn = (noise.fractal(u, v, 56, 3) - 0.5) * 0.16 + (noise.sample(u, v, 18) - 0.5) * 0.08;
            const inside = corner - Math.hypot(Math.max(ex, 0), Math.max(ey, 0)) - Math.min(Math.max(ex, ey), 0) + worn;
            const face = smoothstep(-0.02, 0.07, inside);

            const blown = hashUnit(own, 'blown') < 0.12 ? smoothstep(0.42, 0.52, noise.fractal(u, v, 30, 3)) : 0;
            const pits = smoothstep(0.66, 0.8, noise.sample(u, v, 150)) * 0.8;
            const fired = mixRgb(
                bricks[Math.floor(hashUnit(own, 'fired') * bricks.length)],
                bricks[Math.floor(hashUnit(own, 'again') * bricks.length)],
                noise.fractal(u, v, 22, 3) * 0.7,
            );
            const tone = 0.84 + hashUnit(own, 'tone') * 0.26 + (noise.fractal(u, v, 70, 3) - 0.5) * 0.4;
            const smoked = soot * clamp(0.35 + noise.fractal(u, v, 9, 4) * 0.9 - blown * 0.35, 0, 1);
            const brick = mixRgb(mixRgb(fired, bricks[0], blown * 0.5), [0.09, 0.08, 0.075], smoked);

            const lost = smoothstep(0.5, 0.64, noise.fractal(u, v, 16, 3, 24));
            const grit = noise.sample(u, v, 230);
            const joint = mixRgb(mixRgb(mortar, [0.1, 0.09, 0.08], soot * 0.6), [0.06, 0.055, 0.05], lost * 0.8);
            writeRgb(texel.color, mixRgb(joint, brick, face), lerp(0.75 + grit * 0.4, tone - pits * 0.3, face));
            texel.relief = lerp(
                0.34 - lost * 0.3 + grit * 0.1,
                0.86 + hashUnit(own, 'proud') * 0.12 - blown * 0.24 - pits * 0.1 + noise.fractal(u, v, 80, 2) * 0.1,
                face,
            );
            texel.roughness = 0.94 - smoked * 0.12;
        })
        .toTextureSet(3.4);
};

type FlakingOptions = TextureOptions & {
    /** The coat under the one that shows, and what both were put on. */
    under: Rgb;
    bare: Rgb;
    /** How much of the paint still holds, from 0 to 1. */
    holds: number;
    /** How coarse the scales are: how many lie across the texture. */
    scales?: number;
};

/**
 * Paint put on over older paint, again and again, and coming away: chalked and crazed where it holds, lifting at its edges, in
 * scales that let the last colour show and here and there the wall itself.
 */
export const flakingPaintTexture = ({
    seed,
    color,
    under,
    bare,
    holds,
    scales = 20,
    size = 768,
}: FlakingOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const field = noise.fractal(u, v, scales, 5) + (noise.fractal(u, v, scales * 5, 2) - 0.5) * 0.1;
            // Paint is thin: its edge is as sharp as a texel lets it be.
            const top = smoothstep(holds, holds - 0.012, field);
            const second = smoothstep(holds + 0.07, holds + 0.055, field);
            const lifted = smoothstep(holds - 0.035, holds - 0.004, field) * top;
            const crazed = hairline(noise, u, v, 26, 0.012) * top;
            const cracked = hairline(noise, u, v, 5, 0.0065);
            const chalk = noise.fractal(u, v, 7, 4);
            const grit = noise.sample(u, v, 240);
            const dirt = smoothstep(0.45, 0.8, noise.fractal(u, v, 11, 4, 5));

            const wall = mixRgb(bare, [0.2, 0.18, 0.16], noise.fractal(u, v, 40, 3) * 0.5);
            const coat = mixRgb(color, [0.8, 0.78, 0.72], chalk * 0.3);
            const painted = mixRgb(mixRgb(wall, under, second), coat, top);
            const tone = 0.88 + (noise.fractal(u, v, 34, 3) - 0.5) * 0.24 + lifted * 0.1 - dirt * 0.2;
            writeRgb(texel.color, painted, tone - crazed * 0.3 - cracked * 0.45 + (grit - 0.5) * 0.06 * (2 - top));
            texel.relief =
                0.3 +
                second * 0.16 +
                top * 0.2 +
                lifted * 0.16 -
                crazed * 0.12 -
                cracked * 0.3 +
                grit * (1 - top) * 0.14;
            texel.roughness = lerp(0.95, 0.68 + chalk * 0.2, top);
        })
        .toTextureSet(2.6);
};

type RoundStoneOptions = {
    seed: number;
    stones: readonly Rgb[];
    joint: Rgb;
    moss: number;
    meters: Vec2;
    /** How many stones lie along a row, and how many rows there are: even, or the rows would not meet at the repeat. */
    count: number;
    size?: number;
};

/**
 * Cobbles out of a river, set in earth on their ends in rows that wander, and trodden for five hundred years: domed, polished on
 * their crowns and never two of a size, with moss in what is left between them.
 */
export const roundStoneTexture = ({
    seed,
    stones,
    joint,
    moss,
    meters,
    count,
    size = 768,
}: RoundStoneOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const rock = scatteredPhoto({ seed, meters, photo: 'rock', patch: 0.5, canvas });
    const green: Rgb = [0.17, 0.2, 0.09];
    return canvas
        .paint((texel, { u, v }) => {
            const [x, y] = [
                u * count + (noise.sample(u, v, 5) - 0.5) * 0.5,
                v * count + (noise.sample(u, v, 4, 5) - 0.5) * 0.6,
            ];
            let [nearest, second, owner] = [9, 9, 0];
            for (let row = Math.floor(y) - 1; row <= Math.floor(y) + 1; row++) {
                const shift = floorMod(row, 2) * 0.5;
                for (let column = Math.floor(x - shift) - 1; column <= Math.floor(x - shift) + 1; column++) {
                    const own = hash(seed, floorMod(column, count), floorMod(row, count));
                    const dx = x - shift - column - 0.5 - (hashUnit(own, 'x') - 0.5) * 0.36;
                    const dy = y - row - 0.5 - (hashUnit(own, 'y') - 0.5) * 0.3;
                    // Long stones and squat ones, by how far each reaches along the row.
                    const distance = Math.hypot(dx / lerp(0.86, 1.16, hashUnit(own, 'long')), dy * 1.08);
                    if (distance < nearest) [nearest, second, owner] = [distance, nearest, own];
                    else if (distance < second) second = distance;
                }
            }
            // As far as the next stone lets it, and never further than it is round.
            const round = lerp(0.52, 0.66, hashUnit(owner, 'round')) - nearest;
            const edge = Math.min((second - nearest) * 0.8, round) + (noise.fractal(u, v, 60, 2) - 0.5) * 0.04;
            const stone = smoothstep(0.03, 0.1, edge);
            const dome = Math.sqrt(clamp((edge - 0.02) / 0.46, 0, 1));
            const crown = smoothstep(0.55, 1, dome);
            const shade = 0.72 + hashUnit(owner, 'tone') * 0.4 + crown * 0.12;
            const own = stones[Math.floor(hashUnit(owner, 'kind') * stones.length)];
            const grown = clamp(moss * smoothstep(0.35, 0.65, noise.fractal(u, v, 7, 3)) * 1.4, 0, 1);
            const between = mixRgb(joint, green, grown);
            writeRgb(texel.color, mixRgb(between, own, stone), lerp(0.6 + noise.sample(u, v, 170) * 0.6, shade, stone));
            texel.relief =
                dome * 0.92 + noise.fractal(u, v, 90, 2) * 0.05 + (1 - stone) * noise.sample(u, v, 130) * 0.08;
            texel.roughness = lerp(0.95, 0.72 - crown * 0.3, stone);
            overlayPhoto(texel, rock, u, v, stone * 0.7);
        })
        .toTextureSet(4.4);
};

/** How many courses of blocks lie one over another in the texture, an even number or they would not meet at the repeat, and how many blocks in each. */
const hewn = { courses: 6, blocks: 4 } as const;

/**
 * Rock hewn into blocks by hand: every face pecked over with the point of a chisel, each its own way, the corners knocked off and
 * gone round, and the whole of it worn where shoulders and hands have passed.
 */
export const carvedRockTexture = ({
    seed,
    color,
    meters,
    size = 768,
}: TextureOptions & { meters: Vec2 }): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const rock = scatteredPhoto({ seed, meters, photo: 'rock', patch: 0.9, canvas });
    const { courses, blocks } = hewn;
    const long = courses / blocks;
    /** Where the joint after a block lies, off its even place along the course. */
    const jointAfter = (column: number, row: number): number =>
        column + 1 + (hashUnit(seed, 'joint', floorMod(column, blocks), floorMod(row, courses)) - 0.5) * 0.5;
    const pecks = 74;
    return canvas
        .paint((texel, { u, v }) => {
            const y = v * courses + (noise.fractal(u, v, 5, 3) - 0.5) * 0.22;
            const row = Math.floor(y);
            const x = u * blocks + floorMod(row, 2) * 0.5 + (noise.fractal(u, v, 9, 2) - 0.5) * 0.08;
            let column = Math.floor(x);
            if (x > jointAfter(column, row)) column++;
            else if (x < jointAfter(column - 1, row)) column--;
            const own = hash(seed, floorMod(column, blocks), floorMod(row, courses));
            const toSide = Math.min(x - jointAfter(column - 1, row), jointAfter(column, row) - x) * long;
            const toBed = Math.min(y - row, row + 1 - y);
            const corner = 0.16;
            const [ax, ay] = [Math.max(0, corner - toSide), Math.max(0, corner - toBed)];
            const chipped = (noise.fractal(u, v, 30, 3) - 0.5) * 0.1;
            const edge = Math.min(corner - Math.hypot(ax, ay), toSide, toBed) + chipped;
            const face = smoothstep(0, 0.045, edge);
            const shoulder = Math.sqrt(clamp(edge / corner, 0, 1));

            // The marks of the point: short strokes, a few to a hand's breadth, all of one block leaning one way.
            const angle = (hashUnit(own, 'angle') - 0.5) * 2.4;
            const [along, across] = [
                u * pecks * Math.cos(angle) + v * pecks * Math.sin(angle),
                v * pecks * Math.cos(angle) - u * pecks * Math.sin(angle),
            ];
            const [strokeX, strokeY] = [along * 0.42, across];
            const [cx, cy] = [Math.floor(strokeX), Math.floor(strokeY)];
            const struck = hash(own, cx, cy);
            const [px, py] = [
                strokeX - cx - 0.5 - (hashUnit(struck, 'x') - 0.5) * 0.5,
                strokeY - cy - 0.5 - (hashUnit(struck, 'y') - 0.5) * 0.5,
            ];
            const peck = hashUnit(struck, 'struck') < 0.72 ? smoothstep(0.42, 0.08, Math.hypot(px * 0.9, py * 1.5)) : 0;
            const worn = smoothstep(0.4, 0.66, noise.fractal(u, v, 6, 3));
            const bite = peck * lerp(0.9, 0.2, worn) * face;

            const tone = 0.8 + hashUnit(own, 'tone') * 0.3 + (noise.fractal(u, v, 24, 3) - 0.5) * 0.3;
            const warm = mixRgb(color, [0.42, 0.33, 0.22], hashUnit(own, 'warm') * 0.4);
            writeRgb(
                texel.color,
                mixRgb([0.17, 0.148, 0.118], warm, face),
                lerp(0.8, tone - bite * 0.22 + worn * 0.06, face),
            );
            texel.relief = lerp(0.1, 0.5 + shoulder * 0.34 - bite * 0.13 + noise.fractal(u, v, 18, 4) * 0.18, face);
            texel.roughness = 0.95 - worn * 0.22 * face;
            overlayPhoto(texel, rock, u, v, 0.85 * face);
        })
        .toTextureSet(4.2);
};
