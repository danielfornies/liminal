import { latticeUnit, type SeededRandom, valueNoise } from '../../shared/random';
import { hex } from '../catalog/helpers';
import { algaeOverWater, type Mould, moulds, type Scum, scums } from '../wallSheets';
import { blobPath, type Canvas2D, fillEllipse, type Painter, type Point } from './paintingKit';
import { inCells, paintedCanvas, sheetTexture } from './sheetKit';
import type { TextureSet } from './TexelCanvas';

/** What a colony is coloured: its `rim`, where it is youngest, and one of its `hearts`. */
type Colony = { rim?: string; hearts: readonly string[] };

/** Where something of a growth lies: within `reach` of its middle, as a share of the cell, crowded towards it by `crowding`. */
type Growth = (reach: number, crowding: number) => Point;

/** One growth over a cell: it has spread further one way than another, and from more places than one. */
const growthOver = (random: SeededRandom, size: number): Growth => {
    const phases = [2, 3, 5].map((lobes) => ({ lobes, turn: random.range(0, Math.PI * 2) }));
    const starts = Array.from({ length: 5 }, (_, start) => ({
        at: [random.range(-0.17, 0.17), random.range(-0.17, 0.17)] as const,
        share: start === 0 ? 1 : random.range(0.35, 0.75),
    }));
    return (reach, crowding) => {
        const { at, share } = random.pick(starts);
        const angle = random.range(0, Math.PI * 2);
        const lobed = phases.reduce((sum, { lobes, turn }) => sum + 0.13 * Math.sin(lobes * angle + turn), 0.68);
        const away = random.next() ** crowding * reach * share * lobed;
        return [size * (0.5 + at[0] + Math.cos(angle) * away), size * (0.5 + at[1] + Math.sin(angle) * away)];
    };
};

const colony = (context: Canvas2D, random: SeededRandom, at: Point, radius: number, { rim, hearts }: Colony): void => {
    const lumps = radius > 9 ? 13 : 7;
    const lean = random.range(0.8, 1.2);
    if (rim) {
        blobPath(context, random, at, [radius * 1.18, radius * 1.18 * lean], 0.16, lumps);
        context.fillStyle = rim;
        context.fill();
    }
    blobPath(context, random, at, [radius, radius * lean], 0.22, lumps);
    context.fillStyle = random.pick(hearts);
    context.fill();
};

/**
 * Colonies as mould throws them on a damp wall: a few that have run together in the middle, and round them ever more of ever
 * smaller ones, out to a dust of specks. Each kind of spot is `[how many, least radius, most, reach, crowding]`.
 */
const colonies = (
    context: Canvas2D,
    random: SeededRandom,
    growth: Growth,
    look: Colony,
    spots: readonly (readonly [number, number, number, number, number])[],
): void => {
    for (const [count, least, most, reach, crowding] of spots)
        for (let spot = 0; spot < count; spot++)
            colony(context, random, growth(reach, crowding), random.range(least, most), look);
};

/** Colour so thin that only some of its grains lie there, thinning out to nothing at `radius`. */
const bloom = (context: Canvas2D, [x, y]: Point, radius: number, color: string, most: number): void => {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    const shade = (alpha: number) =>
        `${color}${Math.round(alpha * 255)
            .toString(16)
            .padStart(2, '0')}`;
    gradient.addColorStop(0, shade(most));
    gradient.addColorStop(0.55, shade(most * 0.6));
    gradient.addColorStop(1, shade(0));
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

/** Threads that fork as they run outwards, as the strands of a fungus do behind paper. */
const threads = (
    context: Canvas2D,
    random: SeededRandom,
    [x, y]: Point,
    angle: number,
    width: number,
    left: number,
): void => {
    if (left <= 0 || width < 0.5) return;

    const length = random.range(10, 26);
    const next: Point = [x + Math.cos(angle) * length, y + Math.sin(angle) * length];
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(...next);
    context.stroke();
    threads(context, random, next, angle + random.range(-0.3, 0.3), width * 0.9, left - 1);
    if (random.chance(0.42))
        threads(
            context,
            random,
            next,
            angle + (random.chance(0.5) ? 1 : -1) * random.range(0.35, 0.8),
            width * 0.66,
            left - 1,
        );
};

const mouldPainters: Record<Mould, Painter> = {
    /** The black mould of a wall that never dries, green where it is thin. */
    black: (context, random, size) => {
        const growth = growthOver(random, size);
        for (let cloud = 0; cloud < 7; cloud++) bloom(context, growth(0.2, 1), size * 0.27, '#4a4f3a', 0.34);
        const hearts = ['#171a16', '#20241d', '#2a2f25', '#1c211d', '#30362a'];
        colonies(context, random, growth, { rim: '#3b4234', hearts }, [
            [120, 5, 12, 0.26, 0.9],
            [520, 2.4, 6, 0.4, 0.75],
            [1700, 1.1, 3, 0.52, 0.66],
            [4200, 0.6, 1.4, 0.6, 0.6],
        ]);
    },
    /** Blue-green and furred, white round the edge of each colony where it is still spreading. */
    green: (context, random, size) => {
        const growth = growthOver(random, size);
        for (let cloud = 0; cloud < 6; cloud++) bloom(context, growth(0.2, 1), size * 0.24, '#7f8870', 0.4);
        const hearts = ['#5d6c5b', '#52665a', '#6c7762', '#485b51', '#78806a'];
        colonies(context, random, growth, { rim: '#b4b6a2', hearts }, [
            [70, 6, 15, 0.3, 0.9],
            [320, 2.2, 6, 0.44, 0.75],
        ]);
        colonies(context, random, growth, { hearts: ['#5f6d58', '#7e8970', '#495a4c'] }, [
            [2600, 0.7, 2.2, 0.55, 0.65],
        ]);
    },
    /** Where water has come through and dried, and come through again: a brown tide line round each time, and specks in it. */
    damp: (context, random, size) => {
        for (let ring = 0; ring < 3; ring++) {
            const at: Point = [size * random.range(0.42, 0.58), size * random.range(0.42, 0.58)];
            const reach = size * (0.35 - ring * 0.09);
            const lean = random.range(0.75, 1.15);
            blobPath(context, random, at, [reach, reach * lean], 0.13, 27);
            context.fillStyle = 'rgba(128, 102, 62, 0.17)';
            context.fill();
            for (const [width, alpha] of [
                [26, 0.12],
                [12, 0.2],
                [5, 0.3],
                [1.8, 0.4],
            ]) {
                context.lineWidth = width;
                context.strokeStyle = `rgba(92, 68, 38, ${alpha})`;
                context.stroke();
            }
        }
        colonies(context, random, growthOver(random, size), { hearts: ['#2b2a20', '#3a3526', '#232820'] }, [
            [160, 1.3, 3.6, 0.42, 0.8],
            [1500, 0.6, 1.5, 0.52, 0.7],
        ]);
    },
    /** Dry rot: pale strands fanning out from where it eats the wall, fur where they meet. */
    rot: (context, random, size) => {
        const growth = growthOver(random, size);
        bloom(context, [size / 2, size / 2], size * 0.34, '#cfc8b4', 0.45);
        context.lineCap = 'round';
        for (const [color, count] of [
            ['#a89f88', 15],
            ['#d6cfbc', 19],
        ] as const) {
            context.strokeStyle = color;
            for (let strand = 0; strand < count; strand++)
                threads(context, random, growth(0.07, 1), random.range(0, Math.PI * 2), random.range(2.6, 5.5), 11);
        }
        colonies(context, random, growth, { hearts: ['#8f7a5c', '#6e573e', '#b9ae97'] }, [[260, 1, 4.5, 0.22, 0.9]]);
    },
};

/** Lets whatever is painted on a cell thin out to nothing before the cell's edge, all round. */
const thinOut = (cell: Canvas2D, width: number, height: number): void => {
    const [x, y] = [width / 2, height / 2];
    const gradient = cell.createRadialGradient(x, y, width * 0.36, x, y, width * 0.49);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 1)');
    cell.globalCompositeOperation = 'destination-out';
    cell.fillStyle = gradient;
    cell.fillRect(0, 0, width, height);
};

/** How much of what lies under it a grain hides, where a colour `alpha` strong was laid: some more than others. */
const grained = (seed: number, alpha: number, column: number, row: number): number =>
    Math.min(1, alpha * (0.45 + 1.1 * latticeUnit(seed, column, row)));

/** Four growths of mould, a cell to each, every one fading out into the wall before its cell ends. */
export const mouldTexture = (seed: number): TextureSet => {
    const canvas = paintedCanvas(seed, 1024, 1024, (context, random) =>
        inCells(
            context,
            { x: 0, y: 0, width: 512, height: 512, columns: 2 },
            moulds.map((name) => (cell: Canvas2D, width: number, height: number) => {
                mouldPainters[name](cell, random, width, height);
                thinOut(cell, width, height);
            }),
        ),
    );
    return sheetTexture(
        canvas,
        (texel, column, row) => {
            const fur = latticeUnit(seed + 1, column, row);
            const mottle = valueNoise(column / 9, row / 9, seed) * 0.1 + (fur - 0.5) * 0.12;
            for (let channel = 0; channel < 3; channel++) texel.color[channel] *= 1 + mottle;
            texel.alpha = grained(seed, texel.alpha, column, row);
            texel.relief = texel.alpha * (0.4 + fur * 0.6);
            texel.roughness = 0.96;
        },
        1,
    );
};

/** The algae of a waterline as it lives, wet at its foot, and as it has dried on where the water stood before. */
export type AlgaeState = 'living' | 'dried';

/**
 * How each state of it looks: its film, from the thinnest to the thickest, its specks, how far up the strip it climbs and hangs down
 * from the line, and how much of the wall the film hides at the line.
 */
const algaeLooks = {
    living: {
        film: ['#4b4d2c', '#333820', '#1d2214'],
        specks: ['#262b18', '#3a4022', '#4f5330', '#1a1e12'],
        climbs: 0.34,
        hangs: 0.3,
        hides: 0.97,
    },
    dried: {
        film: ['#8a7f58', '#6f6a45', '#5a5638'],
        specks: ['#5b5736', '#6d6745', '#454327'],
        climbs: 0.16,
        hangs: 0.4,
        hides: 0.42,
    },
} as const satisfies Record<AlgaeState, unknown>;

/**
 * Algae along a line water stands or stood at, running on without a seam: a film of slime that climbs higher here than there,
 * thinning upward into grains where the wall only just stays wet, lines of scum one over another where the water rested, and
 * runs where it dripped back.
 */
export const algaeTexture = (seed: number, state: AlgaeState): TextureSet => {
    const [columns, rows] = [1024, 512];
    const { film, specks, climbs, hangs, hides } = algaeLooks[state];
    const line = rows * algaeOverWater;
    const [turned, noise] = [(2 * Math.PI) / columns, 3];
    /** Noise that comes round again at the strip's end, `across` repeats of it. */
    const ring = (x: number, y: number, across: number, salt: number): number =>
        valueNoise(Math.cos(x * turned) * across + noise, Math.sin(x * turned) * across + y, seed + salt);
    const canvas = paintedCanvas(seed, columns, rows, (context, random) => {
        for (let speck = 0; speck < 3400; speck++) {
            const x = random.range(14, columns - 14);
            const high = 0.5 + 0.5 * ring(x, 0, 9, 1);
            const up = random.next() ** 2.2 * rows * climbs * (0.5 + high) * 1.3;
            const at: Point = [x, line - up + random.range(-4, 14)];
            const radius = random.range(0.7, 3.2) * random.range(0.5, 1);
            colony(context, random, at, radius, { hearts: specks });
        }
    });
    return sheetTexture(
        canvas,
        (texel, column, row) => {
            const high = 0.5 + 0.5 * ring(column, 0, 5, 2) + 0.22 * ring(column, 0, 26, 3);
            const run = Math.max(0, ring(column, row / 260, 70, 4)) ** 2;
            const over = (line - row) / rows;
            const reach = over > 0 ? climbs * (0.45 + 0.75 * high) : hangs * (0.35 + 0.5 * high + run * 1.6);
            const thick = Math.max(0, 1 - Math.abs(over) / reach);
            const patchy = 0.72 + 0.4 * ring(column, row / 40, 24, 5) + 0.22 * ring(column, row / 9, 90, 6);
            // The scum it left each time it rested on its way down.
            const rested = [0, 0.045, 0.1].reduce((sum, at, index) => {
                const away = Math.abs(over - at * climbs * 3 - 0.006 * ring(column, index, 12, 7));
                return Math.max(sum, Math.max(0, 1 - away / 0.007) * (0.9 - index * 0.25));
            }, 0);
            const cover = Math.max(Math.min(1, thick * 1.9) * patchy * hides, rested * hides);
            const grain = latticeUnit(seed + 1, column, row);
            const isSpeck = texel.alpha > 0.5;
            if (!isSpeck) {
                const depth = Math.min(1.999, Math.max(0, (thick * 0.9 + rested * 0.7) * patchy * 2));
                const [from, to] = [film[Math.floor(depth)], film[Math.floor(depth) + 1]].map(hex);
                for (let channel = 0; channel < 3; channel++)
                    texel.color[channel] = from[channel] + (to[channel] - from[channel]) * (depth % 1);
            }
            for (let channel = 0; channel < 3; channel++) texel.color[channel] *= 0.86 + grain * 0.28;
            texel.alpha = isSpeck ? 1 : grained(seed, Math.max(0, cover), column, row);
            texel.relief = texel.alpha * (0.45 + grain * 0.4);
            texel.roughness = state === 'living' ? 0.3 + Math.max(0, over) * 1.6 : 0.95;
        },
        0.9,
    );
};

const scumPainters: Record<Scum, Painter> = {
    /** Duckweed drifted together: hundreds of leaves the size of a lentil, in twos and threes. */
    duckweed: (context, random, size) => {
        const growth = growthOver(random, size);
        for (let plant = 0; plant < 1700; plant++) {
            const at = growth(0.62, 0.66);
            const color = random.pick(['#62712f', '#738238', '#51622a', '#868c48', '#465325']);
            for (let leaf = random.integer(2, 3); leaf > 0; leaf--) {
                const angle = random.range(0, Math.PI * 2);
                const radius = random.range(2.6, 5);
                fillEllipse(
                    context,
                    [at[0] + Math.cos(angle) * radius, at[1] + Math.sin(angle) * radius],
                    [radius, radius * 0.78],
                    color,
                    angle,
                );
            }
        }
    },
    /** Blanket weed: fine green hair, matted, with the bubbles it holds itself up by. */
    blanket: (context, random, size) => {
        const growth = growthOver(random, size);
        for (let cloud = 0; cloud < 9; cloud++) bloom(context, growth(0.26, 1), size * 0.2, '#3f461f', 0.75);
        context.lineCap = 'round';
        for (let hair = 0; hair < 1900; hair++) {
            const at = growth(0.46, 0.72);
            const [angle, long] = [valueNoise(at[0] / 70, at[1] / 70, 7) * Math.PI * 2.4, random.range(14, 46)];
            const bend = angle + random.range(-0.5, 0.5);
            context.strokeStyle = random.pick(['#545c2a', '#6a7038', '#3f4720', '#7f8049', '#343a1b']);
            context.lineWidth = random.range(0.8, 2.1);
            context.beginPath();
            context.moveTo(...at);
            context.quadraticCurveTo(
                at[0] + Math.cos(angle) * long * 0.6,
                at[1] + Math.sin(angle) * long * 0.6,
                at[0] + Math.cos(bend) * long,
                at[1] + Math.sin(bend) * long,
            );
            context.stroke();
        }
        for (let bubble = 0; bubble < 130; bubble++) {
            const at = growth(0.42, 0.8);
            const radius = random.range(1.2, 3.4);
            fillEllipse(context, at, [radius, radius], '#a9ad7d');
            fillEllipse(context, [at[0] - radius * 0.3, at[1] - radius * 0.3], [radius * 0.4, radius * 0.4], '#e4e4c6');
        }
    },
    /** Wrack torn off the bed: brown straps and the bladders on them. */
    wrack: (context, random, size) => {
        context.lineCap = 'round';
        const growth = growthOver(random, size);
        for (let strap = 0; strap < 90; strap++) {
            let [x, y] = growth(0.4, 0.8);
            let angle = random.range(0, Math.PI * 2);
            context.strokeStyle = random.pick(['#3a3216', '#2b2611', '#4c421d', '#574a22']);
            const width = random.range(4, 11);
            for (let step = 0; step < 6; step++) {
                const next: Point = [x + Math.cos(angle) * 17, y + Math.sin(angle) * 17];
                context.lineWidth = width * (1 - step * 0.12);
                context.beginPath();
                context.moveTo(x, y);
                context.lineTo(...next);
                context.stroke();
                if (random.chance(0.22)) fillEllipse(context, next, [width * 0.7, width * 0.5], '#6a5b2c', angle);
                [x, y] = next;
                angle += random.range(-0.55, 0.55);
            }
        }
    },
    /** The dirty froth a flood gathers in its corners: bubbles in rafts, and the dust they caught. */
    froth: (context, random, size) => {
        const growth = growthOver(random, size);
        for (let bubble = 0; bubble < 3200; bubble++) {
            const at = growth(0.62, 0.66);
            const radius = random.range(1, 8.5) * random.next() ** 1.4 + 0.8;
            fillEllipse(context, at, [radius, radius], random.pick(['#a49a80', '#8e8468', '#b9b097']));
            if (radius > 3) fillEllipse(context, at, [radius * 0.72, radius * 0.72], '#6b644c');
        }
        colonies(context, random, growth, { hearts: ['#3a3524', '#4d4630'] }, [[400, 0.8, 2.4, 0.44, 0.6]]);
    },
};

/** Four kinds of what floats on dead water, a cell to each, seen from above. */
export const scumTexture = (seed: number): TextureSet => {
    const canvas = paintedCanvas(seed, 1024, 1024, (context, random) =>
        inCells(
            context,
            { x: 0, y: 0, width: 512, height: 512, columns: 2 },
            scums.map((name) => (cell: Canvas2D, width: number, height: number) => {
                scumPainters[name](cell, random, width, height);
                thinOut(cell, width, height);
            }),
        ),
    );
    return sheetTexture(
        canvas,
        (texel, column, row) => {
            texel.alpha = grained(seed, texel.alpha, column, row);
            texel.relief = texel.alpha * (0.5 + latticeUnit(seed, column >> 1, row >> 1) * 0.4);
            texel.roughness = 0.5;
        },
        1,
    );
};
