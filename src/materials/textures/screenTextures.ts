import { SeededRandom } from '../../shared/random';
import type { Canvas2D } from './paintingKit';
import { inCells, paintedCanvas, sheetTexture } from './sheetKit';
import type { TextureSet } from './TexelCanvas';

/** Paints one screen's picture, `width` by `height` pixels, over a dark tube. */
type Picture = (context: Canvas2D, random: SeededRandom, width: number, height: number) => void;

const fill = (context: Canvas2D, color: string, x: number, y: number, width: number, height: number): void => {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
};

const stroke = (context: Canvas2D, color: string, width: number, points: readonly (readonly [number, number])[]) => {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    for (const [x, y] of points) context.lineTo(x, y);
    context.stroke();
};

/** Lines of writing in no alphabet, run on down the screen: words of blocks, indented here and there. */
const listing =
    (color: string, back: string, bright: string): Picture =>
    (context, random, width, height) => {
        fill(context, back, 0, 0, width, height);
        const line = height / 20;
        let indent = 0;
        for (let row = 1; row < 19; row++) {
            indent = Math.max(0, Math.min(4, indent + random.integer(-1, 1)));
            if (random.chance(0.12)) continue;

            const end = width * random.range(0.35, 0.92);
            for (let x = width * (0.05 + indent * 0.05); x < end; ) {
                const word = random.integer(2, 9) * (width / 64);
                fill(context, random.chance(0.12) ? bright : color, x, row * line, word, line * 0.52);
                x += word + width / 60;
            }
        }
        fill(context, bright, width * 0.05, 18.9 * line, width / 34, line * 0.7);
    };

/** Traces wandering over a ruled grid. */
const traces: Picture = (context, random, width, height) => {
    fill(context, '#04121a', 0, 0, width, height);
    for (let rule = 1; rule < 10; rule++) {
        fill(context, '#0e3142', (rule * width) / 10, 0, 1, height);
        fill(context, '#0e3142', 0, (rule * height) / 10, width, 1);
    }
    for (const color of ['#54e0ff', '#ffb648', '#7dff9c']) {
        let y = random.range(0.25, 0.75);
        const points = Array.from({ length: 60 }, (_, index) => {
            y = Math.max(0.08, Math.min(0.92, y + random.range(-0.07, 0.07)));
            return [(index / 59) * width, y * height] as const;
        });
        stroke(context, color, 2.4, points);
    }
};

const bars: Picture = (context, random, width, height) => {
    fill(context, '#0a0f1c', 0, 0, width, height);
    for (let bar = 0; bar < 18; bar++) {
        const tall = random.range(0.08, 0.82) * height;
        const color = tall > height * 0.68 ? '#ff5a3c' : '#4aa2ff';
        fill(context, color, width * (0.05 + bar * 0.05), height * 0.94 - tall, width * 0.034, tall);
    }
};

/** The plan of a maze, one square of it lit: you are here, or something is. */
const plan: Picture = (context, random, width, height) => {
    fill(context, '#03140c', 0, 0, width, height);
    const cell = height / 12;
    for (let x = 0; x < width; x += cell)
        for (let y = 0; y < height; y += cell) {
            if (random.chance(0.55)) fill(context, '#2fae6a', x, y, cell, 2);
            if (random.chance(0.55)) fill(context, '#2fae6a', x, y, 2, cell);
        }
    fill(context, '#ff4a36', cell * 9 + 5, cell * 5 + 5, cell - 8, cell - 8);
};

const waves: Picture = (context, random, width, height) => {
    fill(context, '#020a06', 0, 0, width, height);
    for (let wave = 0; wave < 5; wave++) {
        const [turns, phase] = [random.range(1.5, 7), random.range(0, 6)];
        const middle = height * (0.14 + wave * 0.18);
        const points = Array.from({ length: 90 }, (_, index) => {
            const u = index / 89;
            return [u * width, middle + Math.sin(u * turns * 6.28 + phase) * height * 0.06] as const;
        });
        stroke(context, '#62ff9a', 2.2, points);
    }
};

/** Rank on rank of little figures, a few of them gone red. */
const figures: Picture = (context, random, width, height) => {
    fill(context, '#050b12', 0, 0, width, height);
    for (let column = 0; column < 16; column++)
        for (let row = 0; row < 14; row++) {
            const color = random.chance(0.05) ? '#ff4a36' : random.chance(0.3) ? '#d5efff' : '#4d86a8';
            const wide = random.range(0.35, 0.72) * (width / 16);
            fill(context, color, ((column + 0.18) * width) / 16, ((row + 0.25) * height) / 14, wide, height / 28);
        }
};

const snow: Picture = (context, random, width, height) => {
    for (let x = 0; x < width; x += 3)
        for (let y = 0; y < height; y += 3) {
            const level = Math.round(random.range(20, 190));
            fill(context, `rgb(${level},${level},${Math.min(255, level + 14)})`, x, y, 3, 3);
        }
};

/** What a camera over a corridor sees: its walls going away, lamps along its roof, and now and then `someone` at its end. */
const corridor =
    (someone: boolean): Picture =>
    (context, _random, width, height) => {
        fill(context, '#1c2422', 0, 0, width, height);
        const [cx, cy] = [width * 0.5, height * 0.46];
        const corners = (depth: number) =>
            [
                [cx - width * 0.5 * depth, cy - height * 0.48 * depth],
                [cx + width * 0.5 * depth, cy - height * 0.48 * depth],
                [cx + width * 0.5 * depth, cy + height * 0.56 * depth],
                [cx - width * 0.5 * depth, cy + height * 0.56 * depth],
            ] as const;
        for (const [depth, color] of [
            [1, '#39443f'],
            [0.62, '#55625b'],
            [0.38, '#7c8b82'],
            [0.23, '#a7b8ad'],
            [0.13, '#d3e2d7'],
        ] as const) {
            const [a, , c] = corners(depth);
            fill(context, color, a[0], a[1], c[0] - a[0], c[1] - a[1]);
            stroke(context, '#141a18', 2, [...corners(depth), corners(depth)[0]]);
        }
        for (const depth of [0.8, 0.5, 0.3])
            fill(context, '#eefaf2', cx - width * 0.06 * depth, cy - height * 0.46 * depth, width * 0.12 * depth, 3);
        if (someone) {
            context.fillStyle = '#0a0d0c';
            context.beginPath();
            context.arc(cx, cy - height * 0.02, height * 0.017, 0, 7);
            context.fill();
            fill(context, '#0a0d0c', cx - height * 0.02, cy, height * 0.04, height * 0.075);
        }
        for (let y = 0; y < height; y += 4) fill(context, 'rgba(0,0,0,0.28)', 0, y, width, 1.6);
        fill(context, '#e8fff0', width * 0.05, height * 0.06, width * 0.2, height * 0.03);
    };

const radar: Picture = (context, random, width, height) => {
    fill(context, '#02100a', 0, 0, width, height);
    const [cx, cy, reach] = [width / 2, height / 2, height * 0.45];
    context.strokeStyle = '#1f8a55';
    context.lineWidth = 1.6;
    for (const ring of [0.33, 0.66, 1]) {
        context.beginPath();
        context.arc(cx, cy, reach * ring, 0, 7);
        context.stroke();
    }
    context.fillStyle = 'rgba(80,255,150,0.32)';
    context.beginPath();
    context.moveTo(cx, cy);
    context.arc(cx, cy, reach, -1.2, -0.5);
    context.fill();
    for (let echo = 0; echo < 6; echo++) {
        const [angle, far] = [random.range(0, 6.28), random.range(0.2, 0.9) * reach];
        fill(context, '#b8ffd2', cx + Math.cos(angle) * far, cy + Math.sin(angle) * far, 5, 5);
    }
};

/** A box laid over whatever was being done, with one thing to press. */
const alarm: Picture = (context, random, width, height) => {
    listing('#4a2320', '#160606', '#6b2f2a')(context, random, width, height);
    fill(context, '#e23a28', width * 0.16, height * 0.28, width * 0.68, height * 0.44);
    fill(context, '#1a0505', width * 0.18, height * 0.36, width * 0.64, height * 0.33);
    for (const row of [0.42, 0.48]) fill(context, '#ffc9bf', width * 0.24, height * row, width * 0.5, height * 0.025);
    fill(context, '#ff8a78', width * 0.42, height * 0.58, width * 0.16, height * 0.07);
};

/** Nothing at all but a mark, waiting. */
const waiting: Picture = (context, _random, width, height) => {
    fill(context, '#0a2f8c', 0, 0, width, height);
    for (const [row, wide] of [
        [0.1, 0.34],
        [0.17, 0.22],
    ])
        fill(context, '#c6d8ff', width * 0.08, height * row, width * wide, height * 0.03);
    fill(context, '#ffffff', width * 0.08, height * 0.27, width * 0.035, height * 0.05);
};

/** What is joined to what: everything, by way of one of them. */
const web: Picture = (context, random, width, height) => {
    fill(context, '#0b0716', 0, 0, width, height);
    const middle = [width * 0.52, height * 0.5] as const;
    const others = Array.from(
        { length: 22 },
        () => [random.range(0.06, 0.94) * width, random.range(0.08, 0.92) * height] as const,
    );
    for (const at of others) {
        stroke(context, '#6a49b8', 1.4, [at, random.chance(0.7) ? middle : random.pick(others)]);
        fill(context, '#c7a8ff', at[0] - 4, at[1] - 4, 8, 8);
    }
    fill(context, '#ffffff', middle[0] - 8, middle[1] - 8, 16, 16);
};

const colourBars: Picture = (context, _random, width, height) => {
    const colors = ['#b9b9b9', '#b7b51f', '#22b5b5', '#22b022', '#b124b1', '#b02222', '#2424b0'];
    for (const [index, color] of colors.entries())
        fill(context, color, (index * width) / 7, 0, width / 7 + 1, height * 0.78);
    fill(context, '#101010', 0, height * 0.78, width, height * 0.22);
    fill(context, '#e6e6e6', width * 0.36, height * 0.78, width * 0.28, height * 0.22);
};

/** A face of blocks, looking out, as something drew it that had only had faces described to it. */
const face: Picture = (context, random, width, height) => {
    fill(context, '#020706', 0, 0, width, height);
    const cell = height / 22;
    for (let x = 0; x < width; x += cell)
        for (let y = 0; y < height; y += cell) {
            const [u, v] = [
                (x + cell / 2 - width / 2) / (height * 0.34),
                (y + cell / 2 - height * 0.5) / (height * 0.45),
            ];
            if (Math.hypot(u, v) > 1) continue;

            const eye = Math.hypot(Math.abs(u) - 0.42, (v + 0.16) * 1.4) < 0.2;
            const mouth = Math.abs(v - 0.52) < 0.07 && Math.abs(u) < 0.42;
            const level = eye || mouth ? 0.08 : random.range(0.45, 0.9);
            fill(context, `rgba(120,255,205,${level})`, x + 1, y + 1, cell - 2, cell - 2);
        }
};

/** The pictures, left to right and top to bottom, as `screenPictures` in `construction/props/mainframeProps.ts` names them. */
const pictures: readonly Picture[] = [
    listing('#37c46b', '#02120a', '#c2ffd6'),
    listing('#d58a2c', '#140b02', '#ffe0b0'),
    traces,
    bars,
    plan,
    waves,
    figures,
    snow,
    corridor(false),
    corridor(true),
    radar,
    alarm,
    waiting,
    web,
    colourBars,
    face,
];

/** What screens show, sixteen pictures to a sheet, four across. */
export const screenPicturesTexture = (seed: number, size = 1024): TextureSet => {
    const sheet = paintedCanvas(seed, size, size, (context) =>
        inCells(
            context,
            { x: 0, y: 0, width: size / 4, height: size / 4, columns: 4 },
            pictures.map((picture, index) => (cell, width, height) => {
                picture(cell, new SeededRandom(seed + index), width, height);
            }),
        ),
    );
    return { map: sheetTexture(sheet, () => undefined, 1).map };
};
