import { hash, type SeededRandom } from '../../shared/random';
import { type BandOf, type BandSheet, bandCount, bandSheets } from '../wallSheets';
import { layAsSmalt } from './muralTexture';
import { type Canvas2D, fillEllipse, fillPolygon, type Point } from './paintingKit';
import { paintedCanvas, sheetTexture, soften } from './sheetKit';
import type { TextureSet } from './TexelCanvas';

/** A sheet of bands is this many texels a side, each band an eighth of it tall. */
const [columns, rows] = [1024, 1024];
const tall = rows / bandCount;

/** Paints one band, `tall` high and as long as the sheet, whose two ends must meet without a seam. */
type BandPainter = (context: Canvas2D, random: SeededRandom) => void;

/**
 * Calls `draw` for each repeat of a motif `pitch` long, with the canvas moved to where it begins, and for one
 * past either end of the band, whose edges run on into it.
 */
const repeated = (context: Canvas2D, pitch: number, draw: (index: number) => void): void => {
    for (let index = -1; index <= columns / pitch; index++) {
        context.save();
        context.translate(index * pitch, 0);
        draw(index);
        context.restore();
    }
};

const strokeLine = (context: Canvas2D, points: readonly Point[], width: number, color: string): void => {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.stroke();
};

/** Points along the band where `heightAt` puts them, past both its ends so that a stroke runs on. */
const trace = (heightAt: (x: number) => number, step = 4): Point[] =>
    Array.from({ length: columns / step + 5 }, (_, index) => [(index - 2) * step, heightAt((index - 2) * step)]);

const ground = (context: Canvas2D, color: string, edge?: string, line = 10): void => {
    context.fillStyle = color;
    context.fillRect(0, 0, columns, tall);
    if (!edge) return;

    context.fillStyle = edge;
    context.fillRect(0, 4, columns, line);
    context.fillRect(0, tall - 4 - line, columns, line);
};

/** One turn of a Greek key, `pitch` long, its line `line` thick. */
const keyLine = (context: Canvas2D, pitch: number, line: number, color: string): void => {
    const [low, high] = [tall - 26, 26];
    const step = (low - high) / 4;
    context.lineJoin = 'miter';
    repeated(context, pitch, () =>
        strokeLine(
            context,
            [
                [-line, low],
                [pitch * 0.12, low],
                [pitch * 0.12, high],
                [pitch * 0.82, high],
                [pitch * 0.82, low - step],
                [pitch * 0.36, low - step],
                [pitch * 0.36, high + step * 1.6],
                [pitch * 0.58, high + step * 1.6],
            ],
            line,
            color,
        ),
    );
    strokeLine(
        context,
        [
            [0, low],
            [columns, low],
        ],
        line,
        color,
    );
};

/** Two or three strands plaited along the band round a row of eyes. */
const plait = (context: Canvas2D, pitch: number, strands: readonly string[], line: number, outline: string): void => {
    const swing = tall * 0.24;
    for (let half = 0; half < (columns / pitch) * 2 + 2; half++)
        for (const strand of [half % 2, 1 - (half % 2)]) {
            const start = (half - 1) * (pitch / 2);
            const points = Array.from({ length: 13 }, (_, index): Point => {
                const x = start + (index / 12) * (pitch / 2);
                const sign = strand ? -1 : 1;
                return [x, tall / 2 + sign * swing * Math.sin((x / pitch) * Math.PI * 2)];
            });
            strokeLine(context, points, line + 8, outline);
            strokeLine(context, points, line, strands[strand % strands.length]);
        }
};

const petals = (context: Canvas2D, [x, y]: Point, count: number, reach: number, width: number, color: string): void => {
    for (let petal = 0; petal < count; petal++) {
        const angle = (petal / count) * Math.PI * 2;
        const at: Point = [x + Math.cos(angle) * reach * 0.55, y + Math.sin(angle) * reach * 0.55];
        fillEllipse(context, at, [reach * 0.45, width], color, angle);
    }
};

const smalt = {
    cream: '#efe6cf',
    white: '#f4f1e8',
    deep: '#163a5f',
    sea: '#2f8f9d',
    pale: '#9fd0c8',
    gold: '#d9a441',
    brick: '#a8452e',
    black: '#20262a',
} as const;

const fishAt = (context: Canvas2D, x: number, y: number, length: number, color: string, eye: string): void => {
    fillEllipse(context, [x, y], [length * 0.4, length * 0.19], color);
    fillPolygon(
        context,
        [
            [x - length * 0.3, y],
            [x - length * 0.58, y - length * 0.2],
            [x - length * 0.5, y],
            [x - length * 0.58, y + length * 0.2],
        ],
        color,
    );
    fillEllipse(context, [x + length * 0.24, y - length * 0.05], [5, 5], eye);
};

/** The borders of a bath hall, laid in smalt: after Roman floors, Victorian pools and the sea. */
const mosaicBands = {
    key: (context) => {
        ground(context, smalt.cream, smalt.deep, 8);
        keyLine(context, 128, 14, smalt.deep);
    },
    wave: (context) => {
        ground(context, smalt.pale, smalt.deep, 8);
        repeated(context, 128, () => {
            context.fillStyle = smalt.deep;
            context.beginPath();
            context.moveTo(0, tall - 12);
            context.bezierCurveTo(18, 66, 46, 22, 92, 26);
            context.bezierCurveTo(124, 30, 124, 74, 94, 72);
            context.bezierCurveTo(80, 70, 80, 54, 92, 52);
            context.bezierCurveTo(66, 44, 62, 104, 128, tall - 12);
            context.fill();
        });
    },
    guilloche: (context) => {
        ground(context, smalt.black, smalt.cream, 8);
        plait(context, 128, [smalt.gold, smalt.cream], 18, smalt.black);
        repeated(context, 64, () => fillEllipse(context, [16, tall / 2], [8, 8], smalt.brick));
    },
    fish: (context) => {
        ground(context, smalt.sea, smalt.white, 8);
        strokeLine(
            context,
            trace((x) => 98 + Math.sin((x / 64) * Math.PI * 2) * 5),
            7,
            smalt.pale,
        );
        repeated(context, 256, (index) => {
            fishAt(context, 78, 56, 112, index % 2 ? smalt.gold : smalt.white, smalt.black);
            fishAt(context, 200, 62, 78, smalt.brick, smalt.white);
        });
    },
    diamonds: (context) => {
        ground(context, smalt.white, smalt.sea, 12);
        repeated(context, 128, () => {
            for (const [size, color] of [
                [46, smalt.deep],
                [30, smalt.white],
                [16, smalt.brick],
            ] as const)
                fillPolygon(
                    context,
                    [
                        [64 - size * 1.3, tall / 2],
                        [64, tall / 2 - size],
                        [64 + size * 1.3, tall / 2],
                        [64, tall / 2 + size],
                    ],
                    color,
                );
        });
    },
    rosettes: (context) => {
        ground(context, smalt.deep, smalt.gold, 8);
        repeated(context, 128, () => {
            petals(context, [64, tall / 2], 8, 40, 11, smalt.white);
            fillEllipse(context, [64, tall / 2], [11, 11], smalt.gold);
            fillEllipse(context, [0, tall / 2], [9, 9], smalt.sea);
            fillEllipse(context, [128, tall / 2], [9, 9], smalt.sea);
        });
    },
    ripples: (context) => {
        ground(context, smalt.white);
        for (const [index, color] of [smalt.pale, smalt.sea, smalt.deep, smalt.sea].entries())
            strokeLine(
                context,
                trace((x) => 26 + index * 25 + Math.sin((x / 128) * Math.PI * 2 + index * 0.7) * 9),
                15,
                color,
            );
    },
    checker: (context) => {
        ground(context, smalt.white);
        for (let row = 0; row < 4; row++)
            repeated(context, 32, (index) => {
                context.fillStyle = (row + index) % 2 ? smalt.sea : smalt.white;
                context.fillRect(0, row * 32, 32, 32);
            });
    },
} satisfies Record<BandOf<'mosaic'>, BandPainter>;

/** How high the ground of a carved band lies, and how high its edges and its carving stand, as greys. */
const [sunk, proud, crest] = ['#4a4a4a', '#b8b8b8', '#ffffff'];

const carvedGround = (context: Canvas2D): void => ground(context, sunk, proud, 13);

/** Leaves either side of a stem, all lying one way. */
const leaves = (context: Canvas2D, pitch: number, reach: number, stem: (x: number) => number): void =>
    repeated(context, pitch, (index) => {
        for (const side of [-1, 1]) {
            const x = pitch * (side > 0 ? 0.5 : 0);
            const y = stem(index * pitch + x);
            fillEllipse(
                context,
                [x + reach * 0.4, y + side * reach * 0.42],
                [reach * 0.52, reach * 0.19],
                crest,
                side * 0.7,
            );
        }
    });

/** Friezes carved into wood, stone and plaster, painted as heights: dark lies deep, white stands proud. */
const carvedBands = {
    vine: (context) => {
        carvedGround(context);
        const stem = (x: number) => tall / 2 + Math.sin((x / 256) * Math.PI * 2) * 20;
        strokeLine(context, trace(stem), 8, crest);
        leaves(context, 64, 42, stem);
        repeated(context, 128, (index) => {
            const y = stem(index * 128 + 48);
            for (const [dx, dy] of [
                [0, 0],
                [10, 6],
                [-2, 13],
            ])
                fillEllipse(context, [48 + dx, y + (index % 2 ? -34 : 20) + dy], [6, 6], proud);
        });
    },
    quatrefoil: (context) => {
        carvedGround(context);
        repeated(context, 128, () => {
            for (const [dx, dy] of [
                [-16, 0],
                [16, 0],
                [0, -16],
                [0, 16],
            ])
                fillEllipse(context, [64 + dx, tall / 2 + dy], [23, 23], proud);
            for (const [dx, dy] of [
                [-16, 0],
                [16, 0],
                [0, -16],
                [0, 16],
            ])
                fillEllipse(context, [64 + dx, tall / 2 + dy], [16, 16], sunk);
            petals(context, [64, tall / 2], 4, 22, 6, crest);
            strokeLine(
                context,
                [
                    [0, 18],
                    [0, tall - 18],
                ],
                10,
                proud,
            );
        });
    },
    zigzag: (context) => {
        carvedGround(context);
        for (const [index, color] of [proud, crest, proud].entries())
            strokeLine(
                context,
                trace((x) => {
                    const phase = (((x / 64) % 1) + 1) % 1;
                    return 48 + index * 16 + Math.abs(phase - 0.5) * 60 - 15;
                }, 32),
                7,
                color,
            );
    },
    laurel: (context) => {
        carvedGround(context);
        strokeLine(
            context,
            [
                [0, tall / 2],
                [columns, tall / 2],
            ],
            6,
            proud,
        );
        leaves(context, 64, 62, () => tall / 2);
    },
    stars: (context) => {
        carvedGround(context);
        repeated(context, 128, () => {
            for (let point = 0; point < 8; point++) {
                const angle = (point / 8) * Math.PI * 2;
                const at = (turn: number, reach: number): Point => [
                    64 + Math.cos(angle + turn) * reach,
                    tall / 2 + Math.sin(angle + turn) * reach,
                ];
                fillPolygon(context, [at(0, 0), at(-Math.PI / 8, 19), at(0, 42), at(0, 0)], crest);
                fillPolygon(context, [at(0, 0), at(Math.PI / 8, 19), at(0, 42), at(0, 0)], proud);
            }
            for (const y of [36, tall / 2, tall - 36]) fillEllipse(context, [0, y], [7, 7], proud);
            for (const y of [36, tall / 2, tall - 36]) fillEllipse(context, [128, y], [7, 7], proud);
        });
    },
    waves: (context) => {
        carvedGround(context);
        for (let row = 0; row < 3; row++)
            strokeLine(
                context,
                trace((x) => 40 + row * 24 + Math.sin((x / 128) * Math.PI * 2) * 10),
                9,
                row === 1 ? crest : proud,
            );
    },
    arcade: (context) => {
        carvedGround(context);
        repeated(context, 64, () => {
            context.strokeStyle = crest;
            context.lineWidth = 9;
            context.beginPath();
            context.moveTo(8, tall - 16);
            context.lineTo(8, 58);
            context.quadraticCurveTo(12, 34, 32, 26);
            context.quadraticCurveTo(52, 34, 56, 58);
            context.lineTo(56, tall - 16);
            context.stroke();
            fillEllipse(context, [32, 78], [8, 15], proud);
        });
    },
    palmette: (context) => {
        carvedGround(context);
        repeated(context, 128, () => {
            for (let leaf = -3; leaf <= 3; leaf++) {
                const angle = -Math.PI / 2 + leaf * 0.42;
                const reach = 68 - Math.abs(leaf) * 9;
                fillEllipse(
                    context,
                    [64 + Math.cos(angle) * reach * 0.6, 102 + Math.sin(angle) * reach * 0.6],
                    [reach * 0.42, 7],
                    crest,
                    angle,
                );
            }
            for (const side of [0, 128]) {
                fillEllipse(context, [side, 64], [15, 34], proud);
                fillEllipse(context, [side, 72], [7, 20], sunk);
            }
        });
    },
} satisfies Record<BandOf<'carved'>, BandPainter>;

const crayons = ['#d23a2e', '#e8a020', '#2f7fbf', '#3a9a58', '#8a4fa8', '#e06a9a'] as const;

const crayonAt = (index: number): string => crayons[(index + crayons.length) % crayons.length];

/** A child's hand pressed on the wall in paint, `size` across, its fingers up. */
const handprint = (context: Canvas2D, random: SeededRandom, [x, y]: Point, size: number, color: string): void => {
    context.save();
    context.translate(x, y);
    context.rotate(random.range(-0.35, 0.35));
    if (random.chance(0.5)) context.scale(-1, 1);
    fillEllipse(context, [0, 0], [size * 0.26, size * 0.27], color);
    for (const [angle, reach] of [
        [-0.42, 0.56],
        [-0.14, 0.64],
        [0.14, 0.62],
        [0.42, 0.52],
        [1.15, 0.46],
    ])
        fillEllipse(
            context,
            [Math.sin(angle) * size * reach * 0.8, -Math.cos(angle) * size * reach * 0.8],
            [size * 0.2, size * 0.065],
            color,
            angle - Math.PI / 2,
        );
    context.restore();
};

const measureStrip: BandPainter = (context) => {
    ground(context, '#d9d5c8');
    repeated(context, 32, (index) => {
        context.fillStyle = '#1d1e20';
        context.fillRect(0, tall - (index % 8 ? (index % 4 ? 30 : 52) : 86), 5, tall);
        if (index % 8 === 2) context.fillRect(8, 22, 60, 16);
    });
    context.fillStyle = '#b5482a';
    context.fillRect(0, 0, columns, 10);
};

/** Bands of flat paint: a school's, an arcade's and a works' own. */
const paintedBands = {
    hands: (context, random) => {
        ground(context, '#efe9d8');
        repeated(context, 64, (index) =>
            handprint(context, random, [32, 74 + random.range(-6, 8)], 66, crayonAt(index * 5)),
        );
    },
    dolls: (context) => {
        ground(context, '#a9cfd6');
        repeated(context, 64, (index) => {
            const color = index % 2 ? '#f4efe0' : '#f0b23c';
            fillEllipse(context, [32, 34], [13, 14], color);
            fillPolygon(
                context,
                [
                    [26, 46],
                    [38, 46],
                    [50, 98],
                    [14, 98],
                ],
                color,
            );
            strokeLine(
                context,
                [
                    [0, 68],
                    [32, 54],
                    [64, 68],
                ],
                9,
                color,
            );
            for (const x of [25, 39]) context.fillRect(x - 4, 96, 8, 20);
        });
    },
    squiggles: (context, random) => {
        ground(context, '#1f2340');
        repeated(context, 128, (index) => {
            const [a, b, c] = [0, 1, 2].map((shift) => crayonAt(index + shift * 2));
            context.lineCap = 'round';
            strokeLine(
                context,
                [
                    [14, 84],
                    [28, 60],
                    [42, 84],
                    [56, 60],
                    [70, 84],
                ],
                9,
                a,
            );
            fillEllipse(context, [98, 36], [17, 17], b);
            fillPolygon(
                context,
                [
                    [84, 108],
                    [102, 70],
                    [118, 108],
                ],
                c,
            );
            for (let dot = 0; dot < 9; dot++)
                fillEllipse(context, [10 + (dot % 3) * 16 + 8, 14 + Math.floor(dot / 3) * 13], [3, 3], '#f1ead2');
            if (random.chance(0.5)) fillEllipse(context, [98, 36], [8, 8], '#1f2340');
        });
    },
    triangles: (context) => {
        ground(context, '#ece4cc');
        const tones = ['#c05a22', '#1f6e6a', '#d9a02c', '#8e3a1e'];
        repeated(context, 64, (index) => {
            fillPolygon(
                context,
                [
                    [0, tall],
                    [32, 4],
                    [64, tall],
                ],
                tones[(index + 4) % 4],
            );
            fillPolygon(
                context,
                [
                    [16, tall],
                    [32, 62],
                    [48, tall],
                ],
                tones[(index + 5) % 4],
            );
        });
    },
    hazard: (context) => {
        ground(context, '#d6a21e');
        for (let index = -2; index < columns / 64 + 1; index++)
            fillPolygon(
                context,
                [
                    [index * 64, tall],
                    [index * 64 + 32, tall],
                    [index * 64 + 32 + tall, 0],
                    [index * 64 + tall, 0],
                ],
                '#1c1c1e',
            );
    },
    measure: measureStrip,
    glyphs: (context, random) => {
        ground(context, '#22252a', '#b5482a', 6);
        repeated(context, 64, (index) => {
            if (index < 0 || index % 8 > 5) return;

            // Marks of no alphabet: a few bars of a square, never the same few twice.
            context.fillStyle = '#ddd8c8';
            for (const [x, y, width, height] of random
                .shuffle([
                    [10, 30, 40, 11],
                    [10, 58, 40, 11],
                    [10, 87, 40, 11],
                    [10, 30, 11, 68],
                    [40, 30, 11, 68],
                    [25, 30, 11, 68],
                ])
                .slice(0, 3))
                context.fillRect(x, y, width, height);
        });
    },
    bigTop: (context) => {
        ground(context, '#efe3c4');
        repeated(context, 128, () => {
            context.fillStyle = '#a82a24';
            context.beginPath();
            context.moveTo(0, 0);
            context.lineTo(64, 0);
            context.lineTo(64, 78);
            context.arc(32, 78, 32, 0, Math.PI);
            context.fill();
            fillEllipse(context, [96, 78], [9, 9], '#d9a02c');
            fillEllipse(context, [32, 62], [9, 9], '#efe3c4');
        });
        context.fillStyle = '#d9a02c';
        context.fillRect(0, 0, columns, 14);
    },
} satisfies Record<BandOf<'painted'>, BandPainter>;

const bandPainters = { mosaic: mosaicBands, carved: carvedBands, painted: paintedBands } satisfies {
    [S in BandSheet]: Record<BandOf<S>, BandPainter>;
};

/** Paints every band of `sheet` on one canvas, the first at its foot (see `wallSheets.ts`). */
const paintedSheet = (sheet: BandSheet, seed: number): Canvas2D =>
    paintedCanvas(seed, columns, rows, (context, random) => {
        const painters: Record<string, BandPainter> = bandPainters[sheet];
        for (const [row, band] of bandSheets[sheet].entries()) {
            context.save();
            context.beginPath();
            context.rect(0, rows - (row + 1) * tall, columns, tall);
            context.clip();
            context.translate(0, rows - (row + 1) * tall);
            painters[band](context, random);
            context.restore();
        }
    });

/** Every mosaic border of the baths, laid in small smalt tiles. */
export const mosaicBandTexture = (seed: number): TextureSet => {
    const pixels = paintedSheet('mosaic', seed).getImageData(0, 0, columns, rows).data;
    return layAsSmalt(seed, pixels, columns, rows, 8);
};

/**
 * Every carved frieze, in near white, so each material tints it as its own wood, stone, plaster or gold. Its
 * hollows are darker, as dirt and shadow gather there.
 */
export const carvedBandTexture = (seed: number): TextureSet => {
    const context = paintedSheet('carved', seed);
    soften(context, 3);
    return sheetTexture(
        context,
        (texel) => {
            const height = texel.color[0];
            texel.relief = height;
            const shade = 0.5 + height * 0.5;
            texel.color = [shade, shade * 0.985, shade * 0.96];
            texel.roughness = 0.75 - height * 0.2;
        },
        7,
    );
};

/** Every painted band, in flat paint a little worn. */
export const paintedBandTexture = (seed: number): TextureSet =>
    sheetTexture(
        paintedSheet('painted', seed),
        (texel, column, row) => {
            const speck = (hash(seed, column >> 1, row >> 1) & 255) / 255;
            for (let channel = 0; channel < 3; channel++)
                texel.color[channel] *= speck > 0.985 ? 0.8 : 0.96 + speck * 0.04;
            texel.relief = 0.5;
            texel.roughness = 0.7;
        },
        0,
    );
