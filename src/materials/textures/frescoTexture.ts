import { hashUnit, type SeededRandom } from '../../shared/random';
import { type Fresco, frescoes, type RockPicture, rockPictures } from '../wallSheets';
import { blobPath, type Canvas2D, figure, fillEllipse, fillPolygon, type Point, vertical } from './paintingKit';
import { inCells, paintedCanvas, sheetTexture } from './sheetKit';
import type { TextureSet } from './TexelCanvas';

type Picture = (context: Canvas2D, random: SeededRandom, width: number, height: number) => void;

const plaster = {
    ground: '#d9c8a2',
    red: '#9a4a32',
    green: '#5f7a5c',
    blue: '#4a6f8c',
    gold: '#c99a3c',
    dark: '#4a3a30',
};

/** A red line and a green one ruled round a picture, as in the catacombs of Rome. */
const ruled = (context: Canvas2D, width: number, height: number): void => {
    context.lineWidth = 9;
    context.strokeStyle = plaster.red;
    context.strokeRect(34, 34, width - 68, height - 68);
    context.lineWidth = 3;
    context.strokeStyle = plaster.green;
    context.strokeRect(48, 48, width - 96, height - 96);
};

const peacock = (context: Canvas2D, [x, y]: Point, size: number, facing: number): void => {
    for (let feather = 0; feather < 9; feather++) {
        const reach = size * (0.9 + (feather % 3) * 0.14);
        const angle = Math.PI / 2 + facing * (0.25 + feather * 0.11);
        const tip: Point = [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach * 0.75];
        context.strokeStyle = plaster.green;
        context.lineWidth = 9;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(...tip);
        context.stroke();
        fillEllipse(context, tip, [11, 15], plaster.gold);
        fillEllipse(context, tip, [6, 8], plaster.blue);
    }
    fillEllipse(
        context,
        [x + facing * size * 0.12, y - size * 0.08],
        [size * 0.27, size * 0.17],
        plaster.blue,
        facing * -0.5,
    );
    fillEllipse(
        context,
        [x + facing * size * 0.32, y - size * 0.36],
        [size * 0.075, size * 0.24],
        plaster.blue,
        facing * 0.2,
    );
    fillEllipse(context, [x + facing * size * 0.38, y - size * 0.58], [size * 0.09, size * 0.08], plaster.blue);
    fillPolygon(
        context,
        [
            [x + facing * size * 0.45, y - size * 0.61],
            [x + facing * size * 0.57, y - size * 0.56],
            [x + facing * size * 0.45, y - size * 0.54],
        ],
        plaster.gold,
    );
};

const frescoPainters: Record<Fresco, Picture> = {
    /** Robed figures in a row, a gold ring behind each head, their faces gone. */
    procession: (context, random, width, height) => {
        context.fillStyle = vertical(context, height, [
            [0, '#4f7490'],
            [0.72, '#a9b8a8'],
            [1, '#a89468'],
        ]);
        context.fillRect(0, 0, width, height);
        const cloths = ['#a3523a', '#e0d4b4', '#5f7a5c', '#c08a3c', '#7a5468'];
        for (const [index, cloth] of random.shuffle(cloths).entries()) {
            const x = 76 + index * 90;
            fillEllipse(context, [x, 158], [38, 38], '#d9b04c');
            figure(context, x, 452, 330, { skin: '#c9a078', cloth });
            context.strokeStyle = 'rgba(60, 40, 30, 0.4)';
            context.lineWidth = 4;
            for (const fold of [-18, 0, 18]) {
                context.beginPath();
                context.moveTo(x + fold * 0.5, 230);
                context.quadraticCurveTo(x + fold * 1.4, 340, x + fold * 1.6, 450);
                context.stroke();
            }
        }
        ruled(context, width, height);
    },
    /** A garden painted on the wall of a room with none: fruit trees, a low fence, birds. */
    garden: (context, random, width, height) => {
        context.fillStyle = vertical(context, height, [
            [0, '#8fb4b4'],
            [0.7, '#b8c4a0'],
        ]);
        context.fillRect(0, 0, width, height);
        for (let leaf = 0; leaf < 700; leaf++)
            fillEllipse(
                context,
                [random.range(0, width), height - random.range(0, 1) ** 1.6 * height * 0.92],
                [random.range(6, 17), random.range(3, 6)],
                random.pick(['#4f6b45', '#6d8452', '#3f5a44', '#8a9a62']),
                random.range(-1.5, 1.5),
            );
        for (let fruit = 0; fruit < 34; fruit++)
            fillEllipse(
                context,
                [random.range(20, width - 20), random.range(150, 400)],
                [8, 8],
                random.pick(['#c98a34', '#a8452e']),
            );
        for (let bird = 0; bird < 6; bird++) {
            const at: Point = [random.range(60, width - 60), random.range(60, 260)];
            fillEllipse(context, at, [17, 8], random.pick(['#efe4cc', '#4a6f8c']), -0.3);
            fillEllipse(context, [at[0] + 15, at[1] - 9], [6, 6], '#efe4cc');
        }
        context.strokeStyle = '#d8c08c';
        context.lineWidth = 5;
        for (let x = -60; x < width + 60; x += 34)
            for (const lean of [-1, 1]) {
                context.beginPath();
                context.moveTo(x, 496);
                context.lineTo(x + lean * 60, 420);
                context.stroke();
            }
    },
    /** A blue vault of gold stars, a sun and a moon with a face each, worn almost away. */
    heavens: (context, random, width, height) => {
        context.fillStyle = '#33527a';
        context.fillRect(0, 0, width, height);
        for (let row = 0; row < 11; row++)
            for (let column = 0; column < 11; column++) {
                const at: Point = [column * 50 + (row % 2) * 25 + random.range(-4, 4), 14 + row * 48];
                for (let point = 0; point < 8; point++)
                    fillEllipse(context, at, [point % 2 ? 7 : 12, 1.8], plaster.gold, (point / 8) * Math.PI);
            }
        for (const [x, color] of [
            [160, '#d9a83c'],
            [352, '#d8d2bc'],
        ] as const) {
            if (x === 160)
                for (let ray = 0; ray < 16; ray++) {
                    const angle = (ray / 16) * Math.PI * 2;
                    fillEllipse(context, [x + Math.cos(angle) * 78, 256 + Math.sin(angle) * 78], [26, 7], color, angle);
                }
            fillEllipse(context, [x, 256], [60, 60], color);
            for (const side of [-1, 1]) fillEllipse(context, [x + side * 20, 244], [8, 5], plaster.dark);
            fillEllipse(context, [x, 282], [15, 4], '#9a4a32');
        }
    },
    /** Two peacocks at a cup, on pale plaster ruled in red and green. */
    peacocks: (context, random, width, height) => {
        context.fillStyle = plaster.ground;
        context.fillRect(0, 0, width, height);
        peacock(context, [140, 260], 165, 1);
        peacock(context, [372, 260], 165, -1);
        fillPolygon(
            context,
            [
                [222, 210],
                [290, 210],
                [266, 262],
                [262, 306],
                [286, 330],
                [226, 330],
                [250, 306],
                [246, 262],
            ],
            plaster.gold,
        );
        for (let sprig = 0; sprig < 26; sprig++)
            fillEllipse(
                context,
                [random.range(70, width - 70), random.range(400, 440)],
                [14, 4],
                sprig % 4 ? plaster.green : plaster.red,
                random.range(-1, 1),
            );
        ruled(context, width, height);
    },
};

/**
 * Old paintings on plaster: worn through in patches to the wall beneath, crazed with cracks, and each fading
 * into the wall round its ragged edge.
 */
export const frescoTexture = (seed: number): TextureSet => {
    const canvas = paintedCanvas(seed, 1024, 1024, (context, random) => {
        inCells(
            context,
            { x: 0, y: 0, width: 512, height: 512, columns: 2 },
            frescoes.map((name) => (cell: Canvas2D, width: number, height: number) => {
                cell.save();
                blobPath(cell, random, [width / 2, height / 2], [width * 0.72, height * 0.72], 0.07, 15);
                cell.clip();
                frescoPainters[name](cell, random, width, height);
                cell.restore();
                cell.globalCompositeOperation = 'destination-out';
                // Kept off the cell's own border, then fallen away in flakes, most of them near the edges.
                cell.lineWidth = 16;
                cell.strokeRect(0, 0, width, height);
                for (let flake = 0; flake < 44; flake++) {
                    const angle = random.range(0, Math.PI * 2);
                    const reach = random.range(0.36, 0.66);
                    const at: Point = [
                        width * (0.5 + Math.cos(angle) * reach),
                        height * (0.5 + Math.sin(angle) * reach),
                    ];
                    blobPath(cell, random, at, [random.range(6, 34), random.range(6, 26)], 0.4, 9);
                    cell.fill();
                }
                cell.globalCompositeOperation = 'source-over';
                cell.strokeStyle = 'rgba(70, 55, 45, 0.45)';
                cell.lineWidth = 1.4;
                for (let crack = 0; crack < 9; crack++) {
                    let [x, y] = [random.range(60, width - 60), random.range(60, height - 60)];
                    cell.globalCompositeOperation = 'source-atop';
                    cell.beginPath();
                    cell.moveTo(x, y);
                    for (let step = 0; step < 9; step++) {
                        [x, y] = [x + random.range(-26, 26), y + random.range(-6, 30)];
                        cell.lineTo(x, y);
                    }
                    cell.stroke();
                }
            }),
        );
    });
    return sheetTexture(
        canvas,
        (texel, column, row) => {
            // Time takes the colour out of it, in blotches.
            const worn = 0.2 + hashUnit(seed, column >> 3, row >> 3) * 0.1 + hashUnit(seed, column, row) * 0.08;
            const pale = [0.82, 0.75, 0.62];
            for (let channel = 0; channel < 3; channel++)
                texel.color[channel] += (pale[channel] - texel.color[channel]) * worn;
            texel.relief = 0.5 + hashUnit(seed, column >> 1, row >> 1) * 0.1;
            texel.roughness = 0.9;
        },
        1,
    );
};

const ochres = ['#8a3a20', '#a8562a', '#3a241c', '#2a1c18', '#b8783a'] as const;

/** A hand held to the rock and blown round with ochre: the rock shows through where it was. */
const blownHand = (context: Canvas2D, random: SeededRandom, [x, y]: Point, size: number, color: string): void => {
    context.save();
    context.translate(x, y);
    context.rotate(random.range(-0.5, 0.5));
    if (random.chance(0.5)) context.scale(-1, 1);
    for (let speck = 0; speck < 900; speck++) {
        const angle = random.range(0, Math.PI * 2);
        const reach = size * (0.12 + random.range(0, 1) * 0.42);
        const at: Point = [Math.cos(angle) * reach, Math.sin(angle) * reach * 1.12 - size * 0.14];
        const spread = size * random.range(0.01, 0.034);
        fillEllipse(context, at, [spread, spread], color);
    }
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = '#000';
    fillEllipse(context, [0, 0], [size * 0.15, size * 0.17], '#000');
    fillEllipse(context, [0, size * 0.32], [size * 0.085, size * 0.24], '#000');
    for (const [angle, reach] of [
        [-0.4, 0.4],
        [-0.13, 0.48],
        [0.13, 0.46],
        [0.38, 0.38],
        [1.1, 0.33],
    ])
        fillEllipse(
            context,
            [Math.sin(angle) * size * reach * 0.78, -Math.cos(angle) * size * reach * 0.78],
            [size * reach * 0.5, size * 0.036],
            '#000',
            angle - Math.PI / 2,
        );
    context.restore();
};

/** An animal in a few sweeps of ochre: a heavy shoulder, a small head, legs like marks. */
const beast = (
    context: Canvas2D,
    random: SeededRandom,
    [x, y]: Point,
    size: number,
    { color, horns }: { color: string; horns: 'long' | 'antlers' | 'none' },
): void => {
    const facing = random.pick([-1, 1]);
    context.save();
    context.translate(x, y);
    context.scale(facing, 1);
    context.fillStyle = color;
    context.strokeStyle = '#2a1c18';
    context.lineWidth = size * 0.022;
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(-size * 0.5, -size * 0.12);
    context.bezierCurveTo(-size * 0.3, -size * 0.26, size * 0.05, -size * 0.36, size * 0.26, -size * 0.28);
    context.quadraticCurveTo(size * 0.42, -size * 0.3, size * 0.56, -size * 0.12);
    context.quadraticCurveTo(size * 0.56, -size * 0.04, size * 0.48, -size * 0.05);
    context.quadraticCurveTo(size * 0.36, -size * 0.06, size * 0.3, size * 0.06);
    context.quadraticCurveTo(0, size * 0.18, -size * 0.36, size * 0.08);
    context.quadraticCurveTo(-size * 0.54, size * 0.04, -size * 0.5, -size * 0.12);
    context.fill();
    context.stroke();
    context.lineCap = 'round';
    context.lineWidth = size * 0.045;
    for (const [from, reach, lean] of [
        [-0.4, 0.34, -0.06],
        [-0.3, 0.32, 0.05],
        [0.16, 0.34, 0.08],
        [0.25, 0.32, 0.16],
    ]) {
        context.beginPath();
        context.moveTo(size * from, size * 0.06);
        context.lineTo(size * (from + lean), size * reach);
        context.stroke();
    }
    context.lineWidth = size * 0.028;
    if (horns === 'long')
        for (const lift of [0.24, 0.32]) {
            context.beginPath();
            context.moveTo(size * 0.42, -size * 0.24);
            context.quadraticCurveTo(size * 0.52, -size * lift * 1.5, size * 0.66, -size * lift);
            context.stroke();
        }
    if (horns === 'antlers')
        for (const lean of [-0.12, 0.1]) {
            context.beginPath();
            context.moveTo(size * 0.42, -size * 0.24);
            context.lineTo(size * (0.42 + lean), -size * 0.6);
            for (const tine of [0.36, 0.48]) {
                context.moveTo(size * (0.42 + lean * tine * 1.6), -size * tine);
                context.lineTo(size * (0.42 + lean * tine * 1.6 + 0.1), -size * (tine + 0.1));
            }
            context.stroke();
        }
    context.restore();
};

const rockPainters: Record<RockPicture, Picture> = {
    hands: (context, random) => {
        for (const [index, at] of (
            [
                [130, 140],
                [370, 150],
                [140, 380],
                [372, 372],
            ] as const
        ).entries())
            blownHand(context, random, at, random.range(190, 215), ochres[index % 4]);
    },
    herd: (context, random) => {
        for (const [x, y, size, horns] of [
            [170, 150, 200, 'long'],
            [370, 210, 180, 'none'],
            [170, 350, 170, 'none'],
            [370, 400, 170, 'long'],
        ] as const)
            beast(context, random, [x, y], size, { color: random.pick(ochres.slice(0, 2)), horns });
    },
    hunt: (context, random) => {
        beast(context, random, [330, 210], 260, { color: ochres[1], horns: 'antlers' });
        context.strokeStyle = ochres[3];
        context.lineCap = 'round';
        for (let hunter = 0; hunter < 5; hunter++) {
            const [x, y] = [70 + hunter * 72, 400 + random.range(-24, 24)];
            context.lineWidth = 7;
            context.beginPath();
            context.moveTo(x, y - 46);
            context.lineTo(x, y);
            context.lineTo(x - 18, y + 42);
            context.moveTo(x, y);
            context.lineTo(x + 20, y + 40);
            context.moveTo(x - 18, y - 24);
            context.lineTo(x + 28, y - 34);
            context.stroke();
            fillEllipse(context, [x, y - 58], [9, 10], ochres[3]);
            context.lineWidth = 3;
            context.beginPath();
            context.moveTo(x + 4, y - 8);
            context.lineTo(x + 54, y - 62);
            context.stroke();
        }
    },
    signs: (context, random) => {
        for (let row = 0; row < 4; row++)
            for (let dot = 0; dot < 11; dot++)
                fillEllipse(
                    context,
                    [50 + dot * 28 + random.range(-4, 4), 90 + row * 34 + random.range(-4, 4)],
                    [9, 9],
                    ochres[0],
                );
        context.strokeStyle = ochres[1];
        context.lineWidth = 9;
        for (let ring = 1; ring < 5; ring++) {
            context.beginPath();
            context.arc(410, 160, ring * 17, 0, Math.PI * 2);
            context.stroke();
        }
        context.strokeStyle = ochres[2];
        for (let line = 0; line < 3; line++) {
            context.beginPath();
            context.moveTo(50, 300 + line * 34);
            for (let x = 50; x < 430; x += 26)
                context.lineTo(x + 26, 300 + line * 34 + (((x - 50) / 26) % 2 ? 0 : 22) + random.range(-3, 3));
            context.stroke();
        }
        for (let mark = 0; mark < 9; mark++) {
            context.beginPath();
            context.moveTo(70 + mark * 40, 436);
            context.lineTo(78 + mark * 40, 478);
            context.stroke();
        }
    },
};

/** Paintings in ochre and soot on bare rock, soaked into its grain. */
export const rockPictureTexture = (seed: number): TextureSet => {
    const canvas = paintedCanvas(seed, 1024, 1024, (context, random) =>
        inCells(
            context,
            { x: 0, y: 0, width: 512, height: 512, columns: 2 },
            rockPictures.map((name) => (cell: Canvas2D, width: number, height: number) => {
                rockPainters[name](cell, random, width, height);
            }),
        ),
    );
    return sheetTexture(
        canvas,
        (texel, column, row) => {
            if (hashUnit(seed, column, row) > 0.9 || hashUnit(seed, column >> 2, row >> 2) > 0.95) texel.alpha *= 0.2;
            texel.relief = 0.5;
            texel.roughness = 0.95;
        },
        0,
    );
};
