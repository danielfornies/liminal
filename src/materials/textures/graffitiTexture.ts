import { hash, type SeededRandom } from '../../shared/random';
import { type Canvas2D, fillEllipse, fillPolygon, type Point } from './paintingKit';
import { inCells, paintedCanvas, sheetTexture } from './sheetKit';
import type { TextureSet } from './TexelCanvas';

const sprays = [
    ['#e8437a', '#f6b13c', '#1b1b22', '#f3efe4'],
    ['#38b6c9', '#8fe0c0', '#1d1830', '#f3efe4'],
    ['#f0c22e', '#e2602a', '#20160f', '#f6eed8'],
    ['#7a54c7', '#e67ac0', '#17131f', '#e9f0f2'],
    ['#c9ccd0', '#8b9198', '#16171a', '#d23a34'],
] as const;

const strokeCurve = (context: Canvas2D, points: readonly Point[], width: number, color: string): void => {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(...points[0]);
    for (let index = 1; index < points.length - 1; index++) {
        const [a, b] = [points[index], points[index + 1]];
        context.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    context.lineTo(...points[points.length - 1]);
    context.stroke();
};

/** Paint run down from `[x, y]` in a thin line, a bead at its end. */
const drip = (context: Canvas2D, [x, y]: Point, length: number, color: string): void => {
    context.fillStyle = color;
    context.fillRect(x - 1.5, y, 3, length);
    fillEllipse(context, [x, y + length], [3, 4.5], color);
};

/**
 * The bones of one swollen letter of no alphabet, in a box `width` by `height` round the origin: a bowl, a
 * hook, a fork or a loop.
 */
const letterBones = (random: SeededRandom, width: number, height: number): Point[] => {
    const [w, h] = [width / 2, height / 2];
    const forms: Point[][] = [
        // A hook curling in on itself.
        [
            [w * 0.7, h],
            [-w, h * 0.7],
            [-w * 0.8, -h],
            [w, -h * 0.8],
            [w * 0.7, h * 0.1],
            [-w * 0.1, 0],
        ],
        // A step down, with a foot kicked out.
        [
            [-w, -h * 0.7],
            [w * 0.1, -h],
            [0, -h * 0.05],
            [w, h * 0.05],
            [w * 0.5, h],
            [-w, h * 0.9],
        ],
        // A horn over a bowl.
        [
            [-w * 0.4, -h],
            [-w, h * 0.3],
            [-w * 0.2, h],
            [w, h * 0.5],
            [w * 0.7, -h * 0.4],
        ],
        // A bolt with a loop in its tail.
        [
            [w * 0.6, -h],
            [-w, -h * 0.2],
            [w, h * 0.05],
            [-w * 0.7, h],
            [w, h * 0.95],
        ],
        // A crook standing on its end.
        [
            [-w, h],
            [-w * 0.4, -h * 0.6],
            [w * 0.5, -h],
            [w, -h * 0.1],
            [w * 0.2, h * 0.3],
            [w * 0.9, h],
        ],
    ];
    // Turned over, so that no two side by side fall into a letter anyone reads.
    const [across, down] = [random.chance(0.6) ? -1 : 1, random.chance(0.6) ? -1 : 1];
    return random
        .pick(forms)
        .map(([x, y]): Point => [x * across + random.range(-6, 6), y * down + random.range(-6, 6)]);
};

/** A broad piece: swollen letters leaning on one another, outlined twice, shaded and flecked with shine. */
const paintPiece = (random: SeededRandom, colors: (typeof sprays)[number]) => {
    const [fill, second, dark, light] = colors;
    return (context: Canvas2D, width: number, height: number): void => {
        context.lineCap = 'round';
        context.lineJoin = 'round';
        const count = random.integer(3, 4);
        const pitch = (width - 190) / (count - 1);
        const letters = Array.from({ length: count }, (_, index) => ({
            at: [95 + index * pitch, height / 2 + random.range(-10, 6)] as Point,
            turn: random.range(-0.16, 0.16),
            bones: letterBones(random, pitch * 0.55, height * 0.42),
        }));
        const layer = (line: number, color: string | CanvasGradient, shift = 0) => {
            for (const { at, turn, bones } of letters) {
                context.save();
                context.translate(at[0] + shift, at[1] + shift);
                context.rotate(turn);
                context.lineWidth = line;
                context.strokeStyle = color;
                context.beginPath();
                context.moveTo(...bones[0]);
                for (const bone of bones.slice(1)) context.lineTo(...bone);
                context.stroke();
                context.restore();
            }
        };
        const shade = context.createLinearGradient(0, height * 0.2, 0, height * 0.8);
        shade.addColorStop(0, fill);
        shade.addColorStop(1, second);
        layer(74, light);
        layer(60, dark, 5);
        layer(58, dark);
        layer(42, shade);
        for (const { at, bones } of letters)
            for (const bone of bones.slice(0, 2))
                strokeCurve(
                    context,
                    [
                        [at[0] + bone[0] - 9, at[1] + bone[1] - 10],
                        [at[0] + bone[0] + 5, at[1] + bone[1] - 12],
                    ],
                    5,
                    light,
                );
        for (let run = 0; run < 4; run++)
            drip(context, [random.range(60, width - 60), height * 0.76], random.range(12, 38), dark);
    };
};

/** A tag: one quick line of marker or can, looped and struck under. */
const paintTag = (random: SeededRandom, color: string) => (context: Canvas2D, width: number, height: number) => {
    context.lineCap = 'round';
    context.lineJoin = 'round';
    const count = random.integer(8, 12);
    const points = Array.from(
        { length: count },
        (_, index): Point => [
            34 + ((width - 78) * index) / (count - 1) + random.range(-14, 14),
            height * (index % 2 ? random.range(0.24, 0.4) : random.range(0.5, 0.7)),
        ],
    );
    const line = random.range(6, 12);
    strokeCurve(context, points, line, color);
    strokeCurve(
        context,
        [
            [40, height * 0.8],
            [width * 0.5, height * random.range(0.72, 0.84)],
            [width - 34, height * 0.75],
        ],
        line * 0.8,
        color,
    );
    if (random.chance(0.6)) drip(context, points[2], random.range(26, 60), color);
};

type Stencil = (context: Canvas2D) => void;

/** Pictures cut out of card and sprayed through, on a cell 256 across. */
const stencils: readonly Stencil[] = [
    // A bird with its wings up.
    (context) => {
        fillEllipse(context, [128, 142], [42, 20], '#17181a', -0.3);
        fillEllipse(context, [168, 118], [15, 13], '#17181a');
        fillPolygon(
            context,
            [
                [180, 114],
                [202, 120],
                [180, 124],
            ],
            '#b8322a',
        );
        for (const lean of [0, 26])
            fillPolygon(
                context,
                [
                    [104 + lean, 140],
                    [70 + lean * 1.6, 50],
                    [134 + lean * 0.8, 128],
                ],
                '#17181a',
            );
        fillPolygon(
            context,
            [
                [92, 146],
                [44, 170],
                [88, 160],
            ],
            '#17181a',
        );
    },
    // An eye, open, a tear under it.
    (context) => {
        context.fillStyle = '#17181a';
        context.beginPath();
        context.moveTo(40, 122);
        context.quadraticCurveTo(128, 44, 216, 122);
        context.quadraticCurveTo(128, 196, 40, 122);
        context.fill();
        fillEllipse(context, [128, 121], [58, 36], '#e6e1d4');
        fillEllipse(context, [128, 120], [31, 31], '#2d6296');
        fillEllipse(context, [128, 120], [14, 14], '#17181a');
        fillEllipse(context, [186, 188], [9, 15], '#2d6296');
    },
    // Someone running with an umbrella.
    (context) => {
        const ink = '#17181a';
        context.fillStyle = '#b8322a';
        context.beginPath();
        context.arc(152, 82, 56, Math.PI, 0);
        context.fill();
        context.fillStyle = ink;
        context.fillRect(150, 34, 4, 100);
        fillEllipse(context, [112, 92], [13, 15], ink);
        fillEllipse(context, [106, 138], [18, 34], ink, 0.2);
        for (const [from, knee, foot] of [
            [
                [104, 162],
                [132, 186],
                [118, 222],
            ],
            [
                [104, 162],
                [84, 194],
                [48, 202],
            ],
            [
                [110, 120],
                [134, 138],
                [152, 128],
            ],
        ] as [Point, Point, Point][])
            strokeCurve(context, [from, knee, foot], 14, ink);
    },
    // A crown over a heart.
    (context) => {
        const ink = '#17181a';
        fillPolygon(
            context,
            [
                [70, 104],
                [62, 44],
                [98, 74],
                [128, 34],
                [158, 74],
                [194, 44],
                [186, 104],
            ],
            '#d9a02c',
        );
        for (const x of [-1, 1]) fillEllipse(context, [128 + x * 24, 148], [30, 28], ink);
        fillPolygon(
            context,
            [
                [76, 160],
                [180, 160],
                [128, 224],
            ],
            ink,
        );
    },
];

/** Names, letters and pictures left on a wall in spray and marker, none of them spelling anything. */
export const graffitiTexture = (seed: number): TextureSet => {
    const canvas = paintedCanvas(seed, 1024, 1024, (context, random) => {
        const order = random.shuffle([...sprays]);
        inCells(
            context,
            { x: 0, y: 0, width: 512, height: 256, columns: 2 },
            order.slice(0, 4).map((colors) => paintPiece(random, colors)),
        );
        inCells(
            context,
            { x: 0, y: 512, width: 256, height: 256, columns: 4 },
            ['#17181a', '#c9ccd0', '#b8322a', '#2d6296'].map((color) => paintTag(random, color)),
        );
        inCells(context, { x: 0, y: 768, width: 256, height: 256, columns: 4 }, stencils);
    });
    return sheetTexture(
        canvas,
        (texel, column, row) => {
            // Overspray and the wall's pores: paint thins to nothing in specks.
            const speck = (hash(seed, column, row) & 255) / 255;
            if (texel.alpha > 0 && speck > 0.988) texel.alpha = 0;
            texel.relief = 0.5;
            texel.roughness = 0.62;
        },
        0,
    );
};
