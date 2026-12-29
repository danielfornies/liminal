import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

/**
 * The strips side by side across the corn's sheet, foot to tip up the image: leaves from the greenest to the
 * deadest, then the stalk, the husk round a cob and the straw of a tassel.
 */
export const cornStrips = ['green', 'turning', 'dry', 'dead', 'stalk', 'husk', 'tassel', 'shaded'] as const;

export type CornStrip = (typeof cornStrips)[number];

/** How many joints a stalk has, foot to head. */
const joints = 9;

type Tones = { green: Rgb; turning: Rgb; dry: Rgb; dead: Rgb };

type CornOptions = { seed: number; tones: Tones };

/** The colours a strip runs between, from its fresh parts to where it has dried, and how far it has dried already. */
const strippedTones = ({
    green,
    turning,
    dry,
    dead,
}: Tones): Record<CornStrip, { from: Rgb; to: Rgb; dried: number }> => ({
    green: { from: green, to: turning, dried: 0.05 },
    turning: { from: turning, to: dry, dried: 0.3 },
    dry: { from: dry, to: dead, dried: 0.2 },
    dead: { from: dead, to: dry, dried: 0.15 },
    stalk: { from: turning, to: dry, dried: 0.3 },
    husk: { from: dry, to: turning, dried: 0.25 },
    tassel: { from: dry, to: dead, dried: 0.3 },
    shaded: { from: mixRgb(green, dead, 0.5), to: dead, dried: 0.35 },
});

/**
 * Everything a stalk of corn is made of, a strip to each part (`cornStrips`): fine veins along every leaf beside a
 * pale rib, its edges and its tip dried and blotched, its foot dark where it leaves the stalk.
 */
export const cornLeafTexture = ({ seed, tones }: CornOptions) => {
    const noise = new PeriodicNoise(seed);
    const looks = strippedTones(tones);
    return new TexelCanvas(1024, 512)
        .paint((texel, { u, v }) => {
            const index = Math.min(cornStrips.length - 1, Math.floor(u * cornStrips.length));
            const strip = cornStrips[index];
            const { from, to, dried } = looks[strip];
            const across = (u * cornStrips.length - index) * 2 - 1;
            const side = Math.abs(across);
            const vein = noise.sample(u, v * 0.5, 320);
            const blotch = noise.fractal(u, v, 9, 4);
            const isLeaf = index < 4 || strip === 'shaded';
            const edge = isLeaf ? smoothstep(0.45, 1, side) * 0.45 + smoothstep(0.55, 1, v) * 0.6 : 0;
            const dry = clamp(dried + edge + (blotch - 0.5) * 1.5, 0, 1);
            const rib = isLeaf ? smoothstep(0.13, 0.05, side) * (1 - v * 0.7) : 0;
            const joint = strip === 'stalk' ? smoothstep(0.1, 0.02, Math.abs(((v * joints) % 1) - 0.5)) : 0;
            const foot = strip === 'stalk' ? 0.42 + 0.58 * smoothstep(0, 0.55, v) : 0.5 + 0.5 * smoothstep(0, 0.3, v);
            const speck = blotch > 0.66 ? 0.72 : 1;
            const shade = foot * speck * (0.78 + vein * 0.44) * (1 - joint * 0.45) * (strip === 'shaded' ? 0.5 : 1);
            writeRgb(texel.color, mixRgb(mixRgb(from, to, dry), tones.dry, rib * 0.6), shade * (1 + rib * 0.35));
            texel.roughness = 0.72 + dry * 0.22;
        })
        .toTextureSet(0);
};

/** What the drawing of a stand holds for each texel: which plant part lies there, how lit it is and how dry. */
export type Drawn = { columns: number; rows: number; shade: Float32Array; dry: Float32Array };

/** Stamps a brushstroke from the point `x`, `y` (texels), `half` wide either side across the way it runs. */
export const stamp = ({ columns, rows, shade, dry }: Drawn, { x, y, across, half, tone, dryness }: Stroke): void => {
    const steps = Math.ceil(half * 2.4) + 1;
    for (let step = 0; step <= steps; step++) {
        const side = (step / steps) * 2 - 1;
        const column = Math.round(x + across[0] * side * half);
        const row = Math.round(y + across[1] * side * half);
        if (row < 0 || row >= rows) continue;

        const at = row * columns + (((column % columns) + columns) % columns);
        const rib = Math.abs(side) < 0.16 && half > 2 ? 1.22 : 1;
        shade[at] = tone * rib * (0.82 + 0.3 * side * across[0] + 0.12 * (1 - Math.abs(side)));
        dry[at] = clamp(dryness + Math.abs(side) * 0.2, 0, 1);
    }
};

type Stroke = { x: number; y: number; across: [number, number]; half: number; tone: number; dryness: number };

/** A curved leaf, stroke by stroke from the stalk to its tip, bowing over as its own weight takes it. */
export const drawLeaf = (
    drawn: Drawn,
    leaf: { x: number; y: number; length: number; half: number; rise: number; droop: number; side: number },
    { tone, dryness }: Pick<Stroke, 'tone' | 'dryness'>,
): void => {
    const { length, half, rise, droop, side } = leaf;
    let { x, y } = leaf;
    const steps = Math.ceil(length * 1.8);
    for (let step = 0; step < steps; step++) {
        const t = step / steps;
        const angle = rise - droop * t ** 1.25;
        const [dx, dy] = [Math.cos(angle) * side, Math.sin(angle)];
        x += (dx * length) / steps;
        y += (dy * length) / steps;
        // Turning over as it goes, so it shows now its breadth and now its edge.
        const turned = 0.45 + 0.55 * Math.abs(Math.cos(t * droop * 1.6 + rise * 5));
        const width = half * Math.min(1, 0.5 + t * 3) * (1 - t ** 2.2) * turned;
        const lit = 0.72 + 0.5 * Math.max(0, Math.sin(angle)) + 0.15 * t;
        stamp(drawn, { x, y, across: [-dy, dx], half: width, tone: tone * lit, dryness: dryness + t * 0.35 });
    }
};

/** One plant of the stand rooted at `x`: its stalk, its leaves to either side and the tassel over it. */
const drawPlant = (drawn: Drawn, seed: number, plant: number, x: number, tone: number): void => {
    const random = (salt: number, part = 0) => hashUnit(seed, plant, part, salt);
    const metre = drawn.rows / cornStandSize[1];
    const height = (2.45 + 0.55 * random(1)) * metre;
    const lean = (random(2) - 0.5) * 0.08;
    const stalkAt = (up: number) => x + lean * up * (up / height);
    for (let up = 0; up < height; up += 0.6)
        stamp(drawn, {
            x: stalkAt(up),
            y: up,
            across: [1, 0],
            half: metre * (0.016 - 0.008 * (up / height)),
            tone: tone * (Math.abs(((up / height) * joints) % 1) < 0.08 ? 0.6 : 0.95),
            dryness: 0.45,
        });
    for (let branch = 0; branch < 7; branch++)
        drawLeaf(
            drawn,
            {
                x: stalkAt(height),
                y: height - metre * 0.05,
                length: metre * (0.2 + 0.12 * random(3, branch)),
                half: metre * 0.0045,
                rise: 1.5 - random(4, branch) * 0.9,
                droop: 0.5 + random(5, branch) * 0.5,
                side: branch % 2 ? 1 : -1,
            },
            { tone: tone * 1.1, dryness: 0.7 },
        );
    const leaves = 15;
    for (let index = 0; index < leaves; index++) {
        const up = 0.06 + (index / leaves) * 0.86;
        const withered = random(6, index) < 0.75 - up * 1.05;
        drawLeaf(
            drawn,
            {
                x: stalkAt(up * height),
                y: up * height,
                length: metre * (0.32 + 0.5 * random(7, index)) * (1.1 - up * 0.45),
                half: metre * (0.014 + 0.019 * random(8, index)) * (withered ? 0.6 : 1),
                rise: (withered ? 0.1 : 0.95) + random(9, index) * 0.55,
                droop: (withered ? 1.7 : 0.7) + random(10, index) * 1.9,
                side: (index + plant) % 2 ? 1 : -1,
            },
            { tone: tone * (0.55 + 0.8 * random(11, index)), dryness: withered ? 0.75 : 0.45 - up * 0.35 },
        );
    }
};

/** The metres of a stand one repeat of its drawing covers, along it and up it. */
export const cornStandSize = [2.8, 3.3] as const;

/** How many metres up a stand's drawing has no air in it anywhere. */
export const cornStandSolid = 1.45;

/**
 * A stand of corn seen from its edge, too thick to see through: plants behind plants, the furthest lost in the dark
 * between them. Solid to over a head's height, then ragged leaves and tassels with clear air between.
 */
export const cornStandTexture = ({ seed, tones }: CornOptions) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(1024, 1024);
    const { columns, rows } = canvas;
    const texels = columns * rows;
    const drawn: Drawn = {
        columns,
        rows,
        shade: new Float32Array(texels),
        dry: new Float32Array(texels),
    };
    const ranks = [
        { plants: 16, tone: 0.2 },
        { plants: 13, tone: 0.45 },
        { plants: 10, tone: 0.85 },
    ];
    for (const [rank, { plants, tone }] of ranks.entries())
        for (let plant = 0; plant < plants; plant++) {
            const at = (plant + 0.2 + 0.6 * hashUnit(seed, rank, plant, 0)) / plants;
            drawPlant(drawn, seed + rank * 101, plant, at * columns, tone);
        }
    return canvas
        .paint((texel, { u, v }) => {
            const index = Math.floor(v * rows) * columns + Math.floor(u * columns);
            const shade = drawn.shade[index];
            const blotch = noise.fractal(u, v, 12, 3);
            const dry = clamp(drawn.dry[index] + (blotch - 0.5) * 0.7, 0, 1);
            const tone =
                dry < 0.4
                    ? mixRgb(tones.green, tones.turning, dry / 0.4)
                    : mixRgb(tones.turning, tones.dry, (dry - 0.4) / 0.6);
            const height = v * cornStandSize[1];
            const sunk = 0.42 + 0.58 * smoothstep(0.2, 2.2, height);
            // What lies deep in the shade keeps no warmth.
            writeRgb(
                texel.color,
                mixRgb([0.42, 0.45, 0.36], tone, clamp(shade * 1.6, 0.15, 0.9)),
                (shade || 0.02) * sunk * (0.85 + blotch * 0.3),
            );
            // Its foot is litter and earth, ragged where it meets the stalks, so it ends in no line on the ground.
            const earth = smoothstep(0.1, -0.1, height - 0.08 - noise.sample(u, 0.3, 40) * 0.4);
            if (earth)
                texel.color = mixRgb(texel.color, mixRgb([0.09, 0.085, 0.07], [0.15, 0.135, 0.11], blotch), earth);
            texel.roughness = 0.88;
            texel.alpha = shade || height < cornStandSolid + noise.sample(u, 0.5, 23) * 0.95 ? 1 : 0;
        })
        .toTextureSet(0);
};
