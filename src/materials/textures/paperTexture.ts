import type { SeededRandom } from '../../shared/random';
import {
    type Canvas2D,
    figure,
    fillEllipse,
    fillPolygon,
    glow,
    type Painter,
    type Point,
    silhouette,
    vertical,
    vignette,
} from './paintingKit';
import { inCells, paintedCanvas, sheetTexture } from './sheetKit';
import type { TextureSet } from './TexelCanvas';

type Paper = (context: Canvas2D, random: SeededRandom, width: number, height: number) => void;

const fill = (context: Canvas2D, width: number, height: number, color: string | CanvasGradient): void => {
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);
};

/** A line of glyphs of no alphabet, as a poster's title is set: blocks with bites taken out of them. */
const title = (
    context: Canvas2D,
    random: SeededRandom,
    [x, y]: Point,
    [width, height]: Point,
    ink: string,
    count = 6,
): void => {
    const pitch = width / count;
    context.lineWidth = height * 0.2;
    context.strokeStyle = ink;
    for (let glyph = 0; glyph < count; glyph++) {
        const [left, right] = [x + glyph * pitch + pitch * 0.14, x + (glyph + 1) * pitch - pitch * 0.14];
        const [top, foot, middle] = [y + height * 0.1, y + height * 0.9, y + height * 0.5];
        const bars: [Point, Point][] = [
            [
                [left, top],
                [right, top],
            ],
            [
                [left, middle],
                [right, middle],
            ],
            [
                [left, foot],
                [right, foot],
            ],
            [
                [left, top],
                [left, foot],
            ],
            [
                [right, top],
                [right, foot],
            ],
            [
                [left, foot],
                [right, top],
            ],
        ];
        context.beginPath();
        for (const [from, to] of random.shuffle(bars).slice(0, 3)) {
            context.moveTo(...from);
            context.lineTo(...to);
        }
        context.stroke();
    }
};

/** Rows of small print, too small to read, the last of each few short. */
const print = (context: Canvas2D, random: SeededRandom, [x, y]: Point, [width, height]: Point, ink: string): void => {
    context.fillStyle = ink;
    for (let row = 0; row * 9 < height; row++) {
        const reach = width * (row % 4 === 3 ? random.range(0.3, 0.7) : random.range(0.86, 1));
        for (let at = 0; at < reach; ) {
            const word = Math.min(random.range(6, 24), reach - at);
            context.fillRect(x + at, y + row * 9, word, 3.5);
            at += word + 4;
        }
    }
};

const wavesOver = (context: Canvas2D, width: number, height: number, top: number, colors: readonly string[]): void => {
    for (const [band, color] of colors.entries()) {
        context.fillStyle = color;
        context.beginPath();
        context.moveTo(0, height);
        for (let x = 0; x <= width + 6; x += 6) context.lineTo(x, top + band * 24 + Math.sin(x / 20 + band * 1.7) * 6);
        context.lineTo(width + 6, height);
        context.fill();
    }
};

/** Posters stuck up in the street, at the fair, in the club and the arcade. */
const townPosters: readonly Paper[] = [
    // A gig: rings bursting from a loudspeaker.
    (context, random, width, height) => {
        fill(context, width, height, '#e2552a');
        for (let ring = 9; ring > 0; ring--)
            fillEllipse(context, [width / 2, height * 0.44], [ring * 17, ring * 17], ring % 2 ? '#1c1a24' : '#f0c95a');
        title(context, random, [18, height * 0.82], [width - 36, 40], '#1c1a24', 5);
        title(context, random, [18, 16], [width - 36, 22], '#1c1a24', 9);
    },
    // A film: a figure in a lit doorway, its shadow long.
    (context, random, width, height) => {
        fill(context, width, height, '#141820');
        fillPolygon(
            context,
            [
                [106, 90],
                [150, 90],
                [240, height],
                [16, height],
            ],
            '#c89a3a',
        );
        context.fillStyle = '#f0d58a';
        context.fillRect(100, 60, 56, 150);
        silhouette(context, 128, 214, 96, '#0c0e13');
        title(context, random, [22, height - 62], [width - 44, 34], '#d8443a', 6);
    },
    // A lost cat, on a sheet run off at a copier.
    (context, random, width, height) => {
        fill(context, width, height, '#e9e6dc');
        title(context, random, [30, 22], [width - 60, 44], '#1a1a1a', 4);
        context.fillStyle = '#9b9a95';
        context.fillRect(34, 88, width - 68, 160);
        fillEllipse(context, [128, 206], [44, 42], '#3a3a3a');
        fillEllipse(context, [128, 144], [31, 27], '#3a3a3a');
        for (const side of [-1, 1]) {
            fillPolygon(
                context,
                [
                    [128 + side * 28, 142],
                    [128 + side * 26, 102],
                    [128 + side * 6, 124],
                ],
                '#3a3a3a',
            );
            fillEllipse(context, [128 + side * 12, 142], [5, 6], '#e9e6dc');
        }
        print(context, random, [34, 268], [width - 68, 56], '#3a3a3a');
        for (let strip = 0; strip < 8; strip++) {
            context.fillStyle = '#55534d';
            context.fillRect(strip * 32 + 31, height - 44, 1.5, 44);
        }
    },
    // The circus: a big top and a star over it.
    (context, random, width, height) => {
        fill(context, width, height, '#efdca8');
        for (let ray = 0; ray < 12; ray++) {
            const angle = (ray / 12) * Math.PI * 2;
            fillPolygon(
                context,
                [
                    [128, 200],
                    [128 + Math.cos(angle) * 400, 200 + Math.sin(angle) * 400],
                    [128 + Math.cos(angle + 0.26) * 400, 200 + Math.sin(angle + 0.26) * 400],
                ],
                '#e2a238',
            );
        }
        for (let stripe = 0; stripe < 8; stripe++)
            fillPolygon(
                context,
                [
                    [128, 118],
                    [24 + stripe * 26, 216],
                    [50 + stripe * 26, 216],
                ],
                stripe % 2 ? '#f6ead0' : '#a82a24',
            );
        for (let stripe = 0; stripe < 8; stripe++) {
            context.fillStyle = stripe % 2 ? '#f6ead0' : '#a82a24';
            context.fillRect(34 + stripe * 23.5, 216, 24, 70);
        }
        title(context, random, [20, 24], [width - 40, 54], '#1e3054', 6);
        title(context, random, [30, 312], [width - 60, 40], '#a82a24', 7);
    },
    // A drink in a glass, in the flat colours of an advert.
    (context, random, width, height) => {
        fill(context, width, height, '#1f6e6a');
        fillEllipse(context, [128, 190], [104, 104], '#e8c23a');
        fillPolygon(
            context,
            [
                [84, 110],
                [172, 110],
                [156, 280],
                [100, 280],
            ],
            '#f4efe2',
        );
        fillPolygon(
            context,
            [
                [90, 150],
                [167, 150],
                [154, 272],
                [102, 272],
            ],
            '#d8432e',
        );
        for (let bubble = 0; bubble < 12; bubble++)
            fillEllipse(context, [random.range(102, 152), random.range(165, 262)], [4, 4], '#f0a48a');
        context.fillStyle = '#f4efe2';
        context.fillRect(142, 70, 7, 100);
        title(context, random, [22, 318], [width - 44, 44], '#f4efe2', 5);
    },
    // A ship under a tall bow, for a crossing nobody took.
    (context, random, width, height) => {
        fill(
            context,
            width,
            height,
            vertical(context, height, [
                [0, '#e7a13a'],
                [0.7, '#f0d9a0'],
            ]),
        );
        fillPolygon(
            context,
            [
                [128, 70],
                [218, 110],
                [168, 300],
                [128, 306],
                [88, 300],
                [38, 110],
            ],
            '#1c2c44',
        );
        fillPolygon(
            context,
            [
                [128, 70],
                [128, 306],
                [88, 300],
                [38, 110],
            ],
            '#2d4668',
        );
        context.fillStyle = '#a82a24';
        context.fillRect(104, 28, 48, 50);
        wavesOver(context, width, height, 286, ['#2f8f9d', '#1e5a78']);
        title(context, random, [20, 344], [width - 40, 30], '#f0e6cc', 8);
    },
    // A face cut into strips and pasted back wrong.
    (context, random, width, height) => {
        fill(context, width, height, '#d9d4c6');
        for (let strip = 0; strip < 9; strip++) {
            context.save();
            context.beginPath();
            context.rect(0, 40 + strip * 32, width, 31);
            context.clip();
            context.translate(random.range(-24, 24), 0);
            fillEllipse(context, [128, 176], [74, 108], '#b98d6c');
            fillEllipse(context, [128, 90], [80, 46], '#2a211c');
            for (const side of [-1, 1]) fillEllipse(context, [128 + side * 30, 160], [15, 8], '#1a1a1a');
            fillEllipse(context, [128, 236], [26, 9], '#8c2e2a');
            context.restore();
        }
        title(context, random, [24, 338], [width - 48, 30], '#1a1a1a', 10);
    },
    // A moth over a neon ring, for a night out.
    (context, random, width, height) => {
        fill(context, width, height, '#15101f');
        glow(context, [128, 180], 170, [214, 50, 140], 0.5);
        context.strokeStyle = '#ff7ac0';
        context.lineWidth = 7;
        context.beginPath();
        context.arc(128, 180, 88, 0, Math.PI * 2);
        context.stroke();
        for (const side of [-1, 1]) {
            fillPolygon(
                context,
                [
                    [128, 160],
                    [128 + side * 92, 112],
                    [128 + side * 78, 192],
                    [128 + side * 10, 196],
                ],
                '#e9e2cf',
            );
            fillPolygon(
                context,
                [
                    [128, 186],
                    [128 + side * 56, 206],
                    [128 + side * 30, 252],
                ],
                '#b9a98a',
            );
            fillEllipse(context, [128 + side * 56, 152], [12, 12], '#15101f');
        }
        fillEllipse(context, [128, 188], [9, 40], '#4a3c36');
        title(context, random, [34, 316], [width - 68, 36], '#59d3e0', 6);
    },
];

/** Posters and prints put up indoors: travel, exhibitions, charts for a classroom, notices of safety. */
const housePosters: readonly Paper[] = [
    // Mountains over a lake, as a railway sold them.
    (context, random, width, height) => {
        fill(
            context,
            width,
            height,
            vertical(context, height, [
                [0, '#f0b45a'],
                [0.6, '#f6e2b4'],
            ]),
        );
        fillEllipse(context, [186, 92], [30, 30], '#f9f0d6');
        for (const [x, peak, color, snow] of [
            [70, 110, '#5c7f96', '#f4f1e6'],
            [180, 140, '#3f627c', '#e6ecec'],
        ] as const) {
            fillPolygon(
                context,
                [
                    [x - 130, 272],
                    [x, peak],
                    [x + 130, 272],
                ],
                color,
            );
            fillPolygon(
                context,
                [
                    [x - 32, peak + 40],
                    [x, peak],
                    [x + 32, peak + 40],
                    [x + 10, peak + 32],
                    [x - 8, peak + 48],
                ],
                snow,
            );
        }
        context.fillStyle = '#2f8f9d';
        context.fillRect(0, 262, width, 66);
        context.fillStyle = '#1e3a30';
        context.fillRect(0, 318, width, height);
        title(context, random, [22, 334], [width - 44, 34], '#f6e2b4', 7);
    },
    // An exhibition: three shapes on a pale ground, and a lot of air.
    (context, random, width, height) => {
        fill(context, width, height, '#e9e4d6');
        fillEllipse(context, [100, 150], [62, 62], '#c0392b');
        context.fillStyle = '#1d2f55';
        context.fillRect(128, 96, 64, 156);
        fillPolygon(
            context,
            [
                [44, 262],
                [140, 262],
                [92, 178],
            ],
            '#e0a92e',
        );
        print(context, random, [24, 316], [92, 44], '#2a2a2a');
        title(context, random, [24, 26], [112, 22], '#1a1a1a', 7);
    },
    // How to leave a building, in two men and a stair.
    (context, random, width, height) => {
        fill(context, width, height, '#f0ede0');
        context.fillStyle = '#2f7a4a';
        context.fillRect(0, 0, width, 62);
        title(context, random, [24, 16], [width - 48, 30], '#f0ede0', 6);
        for (const [x, y] of [
            [24, 82],
            [136, 82],
            [24, 226],
            [136, 226],
        ]) {
            context.strokeStyle = '#2f7a4a';
            context.lineWidth = 4;
            context.strokeRect(x, y, 96, 96);
            silhouette(context, x + random.range(34, 62), y + 88, 70, '#24302a');
            print(context, random, [x, y + 108], [96, 24], '#6a6a64');
        }
    },
    // A plant from root to flower, for a wall chart.
    (context, random, width, height) => {
        fill(context, width, height, '#efe6cc');
        context.strokeStyle = '#4a6a34';
        context.lineWidth = 6;
        context.beginPath();
        context.moveTo(128, 300);
        context.quadraticCurveTo(112, 190, 134, 84);
        context.stroke();
        for (let leaf = 0; leaf < 6; leaf++)
            fillEllipse(
                context,
                [124 + (leaf % 2 ? 34 : -32), 262 - leaf * 28],
                [34, 11],
                leaf % 3 ? '#5c8440' : '#44682e',
                leaf % 2 ? -0.5 : 0.5,
            );
        for (let petal = 0; petal < 8; petal++) {
            const angle = (petal / 8) * Math.PI * 2;
            fillEllipse(context, [134 + Math.cos(angle) * 23, 74 + Math.sin(angle) * 23], [20, 9], '#b8433a', angle);
        }
        fillEllipse(context, [134, 74], [11, 11], '#d9a02c');
        context.lineWidth = 2;
        context.strokeStyle = '#8a6a44';
        for (let root = 0; root < 9; root++) {
            context.beginPath();
            context.moveTo(128, 300);
            context.lineTo(random.range(76, 180), random.range(322, 350));
            context.stroke();
        }
        for (const x of [20, 196]) print(context, random, [x, 120], [40, 80], '#7a6a50');
    },
    // The planets on their rings.
    (context, _random, width, height) => {
        fill(context, width, height, '#182040');
        for (let star = 0; star < 90; star++)
            fillEllipse(context, [_random.range(0, width), _random.range(0, height)], [1.2, 1.2], '#d8dcec');
        const sun: Point = [128, 384];
        fillEllipse(context, sun, [54, 54], '#f0b43a');
        const colors = ['#b98a5c', '#d8c49a', '#4c8cc0', '#c05a3a', '#d0a878', '#e0c890', '#8fc0c8'];
        for (const [index, color] of colors.entries()) {
            const reach = 84 + index * 42;
            context.strokeStyle = 'rgba(216, 220, 236, 0.4)';
            context.lineWidth = 1.5;
            context.beginPath();
            context.arc(...sun, reach, 0, Math.PI * 2);
            context.stroke();
            const angle = -Math.PI / 2 + Math.sin(index * 2.1) * 0.45;
            const size = [4, 7, 8, 6, 17, 14, 10][index];
            fillEllipse(
                context,
                [sun[0] + Math.cos(angle) * reach, sun[1] + Math.sin(angle) * reach],
                [size, size],
                color,
            );
        }
    },
    // A swimmer in a long blue pool, seen from above.
    (context, random, width, height) => {
        fill(context, width, height, '#e8dfc8');
        context.fillStyle = '#3fa0b8';
        context.fillRect(38, 34, width - 76, 270);
        for (const x of [92, 146]) {
            context.fillStyle = '#e9f2f0';
            context.fillRect(x + 6, 34, 4, 270);
        }
        fillEllipse(context, [127, 176], [11, 32], '#d8a47c');
        fillEllipse(context, [127, 138], [10, 11], '#c0392b');
        for (const side of [-1, 1]) fillEllipse(context, [127 + side * 17, 146], [5, 24], '#d8a47c', side * 0.8);
        title(context, random, [38, 328], [width - 76, 30], '#1e3054', 8);
    },
    // Cranes, chimneys and a sun: pride in the work.
    (context, random, width, height) => {
        fill(context, width, height, '#d8c79c');
        fillEllipse(context, [128, 168], [92, 92], '#c23a28');
        context.fillStyle = '#26282c';
        for (const [x, top, wide] of [
            [30, 178, 34],
            [78, 130, 22],
            [112, 152, 22],
            [156, 196, 72],
        ])
            context.fillRect(x, top, wide, 300 - top);
        context.lineWidth = 6;
        context.strokeStyle = '#26282c';
        context.beginPath();
        context.moveTo(196, 196);
        context.lineTo(196, 66);
        context.lineTo(98, 66);
        context.moveTo(196, 96);
        context.lineTo(150, 66);
        context.stroke();
        figure(context, 196, 320, 120, { skin: '#d8c79c', cloth: '#8e2418' });
        title(context, random, [20, 326], [width - 40, 40], '#26282c', 6);
    },
    // An eye chart that gives up on letters.
    (context, random, width, height) => {
        fill(context, width, height, '#f2f0e8');
        for (let row = 0; row < 7; row++) {
            const size = 62 - row * 8;
            const count = row + 1;
            const wide = Math.min(width - 40, count * size * 1.15);
            title(
                context,
                random,
                [(width - wide) / 2, 24 + row * 58 - row * row * 2.6],
                [wide, size],
                '#1c1c1c',
                count,
            );
        }
    },
];

const lined = (context: Canvas2D, width: number, height: number, color = '#f1eee2'): void => {
    fill(context, width, height, color);
    context.fillStyle = 'rgba(60, 90, 140, 0.25)';
    for (let y = 22; y < height; y += 12) context.fillRect(0, y, width, 1);
};

/** The small papers a corkboard gathers, on cells 128 across. */
const papers: readonly Paper[] = [
    (context, random, width, height) => {
        fill(context, width, height, '#f1eee4');
        title(context, random, [12, 10], [60, 13], '#26303c', 7);
        print(context, random, [12, 34], [width - 24, 82], '#6c6c68');
    },
    (context, _random, width, height) => {
        fill(context, width, height, '#f3f1ea');
        for (const [bar, reach] of [44, 70, 30, 84, 58].entries()) {
            context.fillStyle = bar === 3 ? '#c0392b' : '#3a6a9a';
            context.fillRect(18 + bar * 20, height - 16 - reach, 14, reach);
        }
        context.fillStyle = '#26303c';
        context.fillRect(12, height - 16, width - 24, 2);
    },
    (context, random, width, height) => {
        fill(context, width, height, '#f4f2ec');
        context.fillStyle = '#9cc0d0';
        context.fillRect(8, 8, width - 16, 88);
        context.fillStyle = '#5a7a44';
        context.fillRect(8, 66, width - 16, 30);
        silhouette(context, random.range(40, 60), 92, 52, '#3a3230');
        silhouette(context, random.range(70, 86), 92, 46, '#5a3a34');
    },
    (context, random, width, height) => {
        lined(context, width, height, '#f0dc72');
        context.strokeStyle = '#26303c';
        context.lineWidth = 2;
        for (let row = 0; row < 4; row++) {
            context.beginPath();
            context.moveTo(12, 30 + row * 22);
            for (let x = 12; x < random.range(70, 114); x += 6)
                context.lineTo(x + 6, 30 + row * 22 + random.range(-5, 5));
            context.stroke();
        }
    },
    (context, _random, width, height) => {
        fill(context, width, height, '#f2efe6');
        for (const [index, color] of ['#c0392b', '#3a6a9a', '#e0a92e', '#4c7a3a'].entries()) {
            context.fillStyle = color;
            context.beginPath();
            context.moveTo(64, 62);
            context.arc(64, 62, 42, index * 1.4 + index * index * 0.12, (index + 1) * 1.4 + (index + 1) ** 2 * 0.12);
            context.fill();
        }
        context.fillStyle = '#6c6c68';
        context.fillRect(24, 114, 80, 4);
    },
    (context, _random, width, height) => {
        fill(context, width, height, '#f6f1df');
        context.fillStyle = '#d24a3a';
        context.fillRect(36, 58, 56, 46);
        fillPolygon(
            context,
            [
                [28, 60],
                [64, 28],
                [100, 60],
            ],
            '#2f6a9a',
        );
        fillEllipse(context, [106, 22], [12, 12], '#e8b02a');
        context.fillStyle = '#4c8a50';
        context.fillRect(0, 104, width, 14);
        context.fillStyle = '#5a3a24';
        context.fillRect(58, 78, 14, 26);
    },
    (context, random, width, height) => {
        fill(context, width, height, '#efe9d6');
        title(context, random, [10, 10], [width - 20, 24], '#1e1e1e', 5);
        print(context, random, [10, 44], [width - 20, 32], '#5c5a54');
        context.fillStyle = '#8a867a';
        for (let strip = 1; strip < 9; strip++) context.fillRect(strip * 14.2, 88, 1.5, 40);
        context.fillStyle = '#b58a5c';
        context.fillRect(57, 90, 14, 38);
        context.fillRect(99, 90, 14, 38);
    },
    (context, _random, width, height) => {
        fill(context, width, height, '#ece7d6');
        context.fillStyle = '#c0392b';
        context.fillRect(0, 0, width, 26);
        context.fillStyle = '#4a4a48';
        for (let day = 0; day < 31; day++)
            context.fillRect(12 + (day % 7) * 15.5, 38 + Math.floor(day / 7) * 17, day === 17 ? 0 : 7, 7);
        fillEllipse(context, [62, 76], [8, 8], '#c0392b');
    },
    (context, random, width, height) => {
        fill(context, width, height, '#bcd4b0');
        print(context, random, [12, 14], [width - 24, 100], '#33502e');
    },
    (context, _random, width, height) => {
        fill(context, width, height, '#26466e');
        context.strokeStyle = '#d6e2ee';
        context.lineWidth = 1.8;
        context.strokeRect(16, 18, 96, 74);
        for (const [a, b] of [
            [
                [54, 18],
                [54, 60],
            ],
            [
                [16, 60],
                [82, 60],
            ],
            [
                [82, 40],
                [82, 92],
            ],
        ] as [Point, Point][]) {
            context.beginPath();
            context.moveTo(...a);
            context.lineTo(...b);
            context.stroke();
        }
        context.fillStyle = '#d6e2ee';
        context.fillRect(72, 102, 40, 12);
    },
    (context, _random, width, height) => {
        fill(context, width, height, '#e6d3a0');
        fillEllipse(context, [58, 60], [46, 34], '#7fa06a');
        fillEllipse(context, [86, 82], [26, 24], '#7fa06a');
        context.strokeStyle = '#c0392b';
        context.lineWidth = 3;
        context.setLineDash([6, 5]);
        context.beginPath();
        context.moveTo(22, 66);
        context.quadraticCurveTo(60, 30, 98, 88);
        context.stroke();
        context.setLineDash([]);
        fillEllipse(context, [98, 88], [5, 5], '#c0392b');
    },
    (context, random, width, height) => {
        fill(
            context,
            width,
            height,
            vertical(context, height, [
                [0, '#d8a878'],
                [1, '#7a4a3a'],
            ]),
        );
        silhouette(context, 64, height + 40, 128, '#3a2420');
        vignette(context, width, height, 0.5);
        context.strokeStyle = '#efe6d0';
        context.lineWidth = 12;
        context.strokeRect(0, 0, width, height);
        random.next();
    },
    (context, _random, width, height) => {
        fill(context, width, height, '#f09aa8');
        for (const side of [-1, 1]) fillEllipse(context, [64 + side * 15, 54], [18, 17], '#b8322a');
        fillPolygon(
            context,
            [
                [32, 62],
                [96, 62],
                [64, 100],
            ],
            '#b8322a',
        );
    },
    (context, random, width, height) => {
        lined(context, width, height);
        context.strokeStyle = '#3a6a9a';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(12, 96);
        for (let x = 12; x < 116; x += 13) context.lineTo(x + 13, 96 - x * 0.55 + random.range(-14, 14));
        context.stroke();
        context.fillStyle = '#26303c';
        context.fillRect(12, 14, 2, 94);
        context.fillRect(12, 106, 104, 2);
    },
    (context, _random, width, height) => {
        fill(context, width, height, '#f3f0e4');
        fillEllipse(context, [64, 58], [34, 34], '#e8b02a');
        for (const side of [-1, 1]) fillEllipse(context, [64 + side * 12, 50], [4, 6], '#26282c');
        context.strokeStyle = '#26282c';
        context.lineWidth = 4;
        context.beginPath();
        context.arc(64, 60, 18, 0.3, Math.PI - 0.3);
        context.stroke();
        context.fillStyle = '#6c6c68';
        context.fillRect(28, 108, 72, 4);
    },
    (context, random, width, height) => {
        fill(context, width, height, '#e9e5da');
        for (let row = 0; row < 7; row++) {
            context.fillStyle = '#26303c';
            context.fillRect(12, 16 + row * 15, 9, 9);
            context.fillStyle = '#6c6c68';
            context.fillRect(28, 19 + row * 15, random.range(40, 86), 4);
            if (row > 3) continue;

            context.fillStyle = '#4c8a50';
            context.fillRect(14, 18 + row * 15, 5, 5);
        }
    },
];

const posterSheets = { town: townPosters, house: housePosters } as const;

/** Eight posters over sixteen small papers, each printed on stock a little yellowed (see `wallSheets.ts`). */
export const paperTexture = (seed: number, sheet: keyof typeof posterSheets): TextureSet => {
    const paint: Painter = (context, random) => {
        const bound = (paper: Paper) => (canvas: Canvas2D, width: number, height: number) => {
            paper(canvas, random, width, height);
            vignette(canvas, width, height, 0.16);
        };
        inCells(context, { x: 0, y: 0, width: 256, height: 384, columns: 4 }, posterSheets[sheet].map(bound));
        inCells(context, { x: 0, y: 768, width: 128, height: 128, columns: 8 }, papers.map(bound));
    };
    return sheetTexture(
        paintedCanvas(seed, 1024, 1024, paint),
        (texel) => {
            texel.relief = 0.5;
            texel.roughness = 0.78;
        },
        0,
    );
};
