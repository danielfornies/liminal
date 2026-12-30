import { clamp, lerp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { type Drawn, drawLeaf, stamp } from './cornTextures';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

/** The metres of a stand of giant reeds its drawing covers, along it and up it. */
export const reedStandSize = [3.2, 5.2] as const;

/** The share of the drawing at either edge that no cane is rooted in, so that a card of it ends in leaves and never in a line. */
const margin = 0.2;

type ReedTones = { green: Rgb; turning: Rgb; dry: Rgb; plume: Rgb };

/** One cane rooted at `x`: bowing over near its top, long leaves off it to either side in turn, and a plume on some. */
const drawCane = (drawn: Drawn, seed: number, cane: number, { x, tone }: { x: number; tone: number }): void => {
    const random = (salt: number, part = 0) => hashUnit(seed, cane, part, salt);
    const metre = drawn.rows / reedStandSize[1];
    // Lowest and leaning out furthest at either side, so that a clump has a crown and no corners.
    const out = clamp((x / drawn.columns - 0.5) / (0.5 - margin), -1, 1);
    const height = (3.1 + 1.3 * random(1)) * (1 - 0.42 * out ** 2) * metre;
    const lean = (random(2) - 0.5) * 0.2 + out * 0.13;
    const dryness = random(3) < 0.14 ? 0.5 : -0.28;
    const at = (up: number) => x + lean * up * (up / height);
    for (let up = 0; up < height; up += 0.6)
        stamp(drawn, {
            x: at(up),
            y: up,
            across: [1, 0],
            half: metre * (0.015 - 0.009 * (up / height)),
            tone: tone * (((up / metre) * 4) % 1 < 0.07 ? 0.6 : 0.95),
            dryness: 0.5,
        });
    const leaves = 30;
    for (let leaf = 0; leaf < leaves; leaf++) {
        const up = 0.12 + (leaf / leaves) * 0.86;
        const isWithered = random(4, leaf) < 0.3 - up * 0.45;
        drawLeaf(
            drawn,
            {
                x: at(up * height),
                y: up * height,
                length: metre * (0.45 + 0.4 * random(5, leaf)) * (1.15 - up * 0.3),
                half: metre * (0.01 + 0.011 * random(6, leaf)),
                rise: (isWithered ? 0.4 : 1.12) + random(7, leaf) * 0.32,
                droop: 0.35 + random(8, leaf) * 1.35,
                side: (leaf + cane) % 2 ? 1 : -1,
            },
            {
                tone: tone * (0.65 + 0.7 * random(9, leaf)),
                dryness: isWithered ? 0.8 : dryness + (1 - up) * 0.22,
            },
        );
    }
    if (random(10) > 0.45) return;

    // The plume: a feather of fine strokes, all swept the way the cane leans.
    const swept = lean < 0 ? -1 : 1;
    for (let stroke = 0; stroke < 70; stroke++) {
        const up = height + metre * 0.55 * (stroke / 70);
        drawLeaf(
            drawn,
            {
                x: at(height) + lean * (up - height) * 2,
                y: up - metre * 0.08,
                length: metre * (0.22 - 0.13 * (stroke / 70)) * (0.7 + 0.6 * random(11, stroke)),
                half: metre * 0.007,
                rise: 1.35 - random(12, stroke) * 0.5,
                droop: 0.5,
                side: random(13, stroke) < 0.7 ? swept : -swept,
            },
            { tone: tone * (0.8 + 0.4 * random(14, stroke)), dryness: 1 },
        );
    }
};

/**
 * A clump of giant reeds, twice as high as a man: canes behind canes, the furthest lost in the shade, their
 * grey-green leaves arching over and here and there a plume. Clear air between them from the height of a head.
 */
export const reedStandTexture = ({ seed, tones }: { seed: number; tones: ReedTones }) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(1024, 1024);
    const { columns, rows } = canvas;
    const drawn: Drawn = {
        columns,
        rows,
        shade: new Float32Array(columns * rows),
        dry: new Float32Array(columns * rows),
    };
    const ranks = [
        { canes: 18, tone: 0.5 },
        { canes: 15, tone: 0.78 },
        { canes: 12, tone: 1.1 },
    ];
    for (const [rank, { canes, tone }] of ranks.entries())
        for (let cane = 0; cane < canes; cane++)
            drawCane(drawn, seed + rank * 101, cane, {
                x: lerp(margin, 1 - margin, (cane + 0.2 + 0.6 * hashUnit(seed, rank, cane, 0)) / canes) * columns,
                tone,
            });
    return canvas
        .paint((texel, { u, v }) => {
            const index = Math.floor(v * rows) * columns + Math.floor(u * columns);
            const shade = drawn.shade[index];
            const blotch = noise.fractal(u, v, 12, 3);
            const isPlume = drawn.dry[index] >= 1;
            const dry = clamp(drawn.dry[index] + (blotch - 0.5) * 0.5, 0, 1);
            const leaf =
                dry < 0.5
                    ? mixRgb(tones.green, tones.turning, dry / 0.5)
                    : mixRgb(tones.turning, tones.dry, (dry - 0.5) / 0.5);
            const height = v * reedStandSize[1];
            const sunk = 0.5 + 0.5 * smoothstep(0, 2.4, height);
            writeRgb(texel.color, isPlume ? tones.plume : leaf, (shade || 0.3) * sunk * (0.88 + blotch * 0.24));
            texel.roughness = 0.85;
            const within = smoothstep(0.1, margin + 0.06, Math.min(u, 1 - u));
            texel.alpha = shade || height < (0.5 + noise.sample(u, 0.5, 19) * 1.1) * within ? 1 : 0;
        })
        .toTextureSet(0);
};
