import { hash, hashUnit, SeededRandom } from '../../shared/random';
import { type FigureStyle, paintBody } from './paintingFigures';
import { painterlyFinish } from './paintingFinish';
import { type Canvas2D, fillEllipse, fillPolygon, glow, type Painter, type Point, vertical } from './paintingKit';
import { inCells, paintedCanvas, sheetTexture } from './sheetKit';
import type { TextureSet } from './TexelCanvas';

/** The colours the palace's painters had by the bucket: rose, lapis, ochre, sea green, plum and white lead. */
const robes = ['#b8485a', '#2f55a0', '#cf9334', '#4a8a78', '#7d3f6e', '#ece2cc', '#c9643a'] as const;
const skins = ['#e2bc9c', '#d6aa86', '#c08a64', '#8a5a3e'] as const;
/** How wide a painted body is for its height, against one drawn from life. */
const slenderness = 0.7;
const hairs = ['#3a2412', '#8a5a26', '#1c1410', '#b8b0a4'] as const;

/** Someone in a robe to the foot, their dress, hair and bearing drawn from `random`. */
const dressed = (random: SeededRandom, pose: FigureStyle['pose'], light: number): FigureStyle => {
    const [cloth, sash] = random.shuffle([...robes]);
    return {
        skin: random.pick(skins),
        cloth,
        sash: random.chance(0.6) ? sash : undefined,
        hair: random.pick(hairs),
        pose,
        // An arm held out is held out to the right, so that is where its light falls from.
        light: pose === 'reach' ? 1 : light,
        robe: random.range(0.8, 1),
    };
};

/** Someone `tall` texels high standing at `foot`, as long in the body as the palace liked its company. */
const slender = (context: Canvas2D, random: SeededRandom, foot: Point, tall: number, style: FigureStyle): void => {
    context.save();
    context.translate(...foot);
    context.scale(slenderness, 1);
    paintBody(context, random, 0, 0, tall, style);
    context.restore();
};

/** A heap of cloud round `at`, lit from the side `towards` (a unit vector) and warm grey on the other. */
const heapCloud = (context: Canvas2D, random: SeededRandom, [x, y]: Point, size: number, [tx, ty]: Point): void => {
    for (let puff = 0; puff < 16; puff++) {
        const at: Point = [x + random.range(-1, 1) * size, y + random.range(-0.6, 0.6) * size];
        const radius = size * random.range(0.28, 0.6);
        glow(context, [at[0] - tx * radius * 0.5, at[1] - ty * radius * 0.5], radius * 1.25, [150, 122, 126], 0.5);
        glow(context, at, radius * 1.1, [226, 206, 192], 0.75);
        glow(context, [at[0] + tx * radius * 0.35, at[1] + ty * radius * 0.35], radius * 0.8, [255, 246, 222], 0.85);
    }
};

/** A pair of wings spread behind the shoulders of a figure `height` tall whose feet are at the origin. */
const spreadWings = (context: Canvas2D, height: number): void => {
    for (const side of [-1, 1])
        for (let feather = 0; feather < 9; feather++) {
            const angle = -0.25 - feather * 0.16;
            const reach = height * (0.42 - feather * 0.022);
            const from: Point = [side * height * 0.08, -height * 0.74];
            fillEllipse(
                context,
                [from[0] + side * Math.cos(angle) * reach * 0.6, from[1] + Math.sin(angle) * reach * 0.6],
                [reach * 0.6, height * 0.035],
                feather % 2 ? '#f6ecd8' : '#d9c6b4',
                side * angle,
            );
        }
};

/**
 * A ceiling opened onto the sky: gold light breaking at the middle, clouds heaped round it ring behind ring, and on them
 * a company in robes, feet to the cornice and heads to the light, so that it stands right from every side of the room.
 */
const skyOpened: Painter = (context, random, width, height) => {
    const middle: Point = [width / 2, height / 2];
    const sky = context.createRadialGradient(...middle, 0, ...middle, width * 0.72);
    sky.addColorStop(0, '#fff6d6');
    sky.addColorStop(0.14, '#ffe3a0');
    sky.addColorStop(0.3, '#bcd0dc');
    sky.addColorStop(0.6, '#5f8fc4');
    sky.addColorStop(1, '#2c4f8c');
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    for (let ray = 0; ray < 26; ray++) {
        const angle = ((ray + random.range(-0.3, 0.3)) / 26) * Math.PI * 2;
        const [reach, half] = [width * random.range(0.26, 0.5), random.range(0.015, 0.05)];
        const tip = (turn: number): Point => [
            middle[0] + Math.cos(angle + turn) * reach,
            middle[1] + Math.sin(angle + turn) * reach,
        ];
        fillPolygon(context, [middle, tip(-half), tip(half)], 'rgba(255, 232, 170, 0.22)');
    }
    // From the light outwards, so that each ring of the company stands before the one behind it.
    for (const { count, reach, tall, cloud } of [
        { count: 11, reach: 0.25, tall: 0.1, cloud: 0.045 },
        { count: 13, reach: 0.38, tall: 0.15, cloud: 0.075 },
        { count: 16, reach: 0.52, tall: 0.2, cloud: 0.11 },
    ]) {
        const first = random.range(0, Math.PI * 2);
        const spots = Array.from({ length: count }, (_, index) => {
            const angle = first + ((index + random.range(-0.2, 0.2)) / count) * Math.PI * 2;
            // The outer rings follow the square of the room rather than a circle, out into its corners.
            const square = 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
            const out = width * reach * (1 + (square - 1) * (reach > 0.3 ? 0.75 : 0.2));
            return { angle, at: [middle[0] + Math.cos(angle) * out, middle[1] + Math.sin(angle) * out] as Point };
        });
        for (const { angle, at } of spots)
            heapCloud(context, random, at, width * cloud, [-Math.cos(angle), -Math.sin(angle)]);
        for (const { angle, at } of spots) {
            if (random.chance(0.14)) continue;

            context.save();
            context.translate(...at);
            context.rotate(angle - Math.PI / 2 + random.range(-0.25, 0.25));
            const figureHeight = width * tall * random.range(0.85, 1.1);
            if (random.chance(0.45)) spreadWings(context, figureHeight);
            const pose = random.pick(['reach', 'arms-up', 'stand', 'kneel', 'point', 'lean'] as const);
            slender(context, random, [0, 0], figureHeight, dressed(random, pose, random.pick([-1, 1])));
            context.restore();
        }
        for (const { angle, at } of spots)
            heapCloud(
                context,
                random,
                [at[0] + Math.cos(angle) * width * cloud * 0.5, at[1] + Math.sin(angle) * width * cloud * 0.5],
                width * cloud * 0.38,
                [-Math.cos(angle), -Math.sin(angle)],
            );
    }
    glow(context, middle, width * 0.2, [255, 240, 196], 0.9);
};

/** A dark spire of cypress, `tall` high with its foot at `at`. */
const cypress = (context: Canvas2D, [x, y]: Point, tall: number, color: string): void => {
    fillEllipse(context, [x, y - tall * 0.48], [tall * 0.085, tall * 0.5], color);
    fillEllipse(context, [x - tall * 0.02, y - tall * 0.4], [tall * 0.045, tall * 0.34], 'rgba(120, 140, 110, 0.18)');
};

/** A gilt border painted round a picture, a red line inside it and a boss at each corner. */
const giltBorder = (context: Canvas2D, width: number, height: number): void => {
    for (const [inset, wide, color] of [
        [9, 18, '#8a5f20'],
        [9, 10, '#dcb458'],
        [9, 3, '#fbe6a6'],
        [23, 4, '#7c2a24'],
    ] as const) {
        context.lineWidth = wide;
        context.strokeStyle = color;
        context.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
    }
    for (const x of [16, width - 16])
        for (const y of [16, height - 16]) {
            fillEllipse(context, [x, y], [15, 15], '#8a5f20');
            fillEllipse(context, [x, y], [11, 11], '#e6c069');
            fillEllipse(context, [x - 3, y - 3], [4, 4], '#fff2c4');
        }
};

/** A company crossing the hills at dusk in single file, each with a tall candle, and the first stars out over them. */
const lampsAtDusk: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#1b2a5a'],
        [0.35, '#46609a'],
        [0.58, '#d99a72'],
        [0.68, '#f2c98a'],
    ]);
    context.fillRect(0, 0, width, height);
    for (let star = 0; star < 90; star++)
        fillEllipse(context, [random.range(0, width), random.range(0, height * 0.36)], [1.6, 1.6], '#fff0c8');
    for (const [rise, color] of [
        [0.6, '#7f86a4'],
        [0.68, '#5c6f7c'],
        [0.76, '#4a5a48'],
    ] as const)
        for (let hill = 0; hill < 6; hill++)
            fillEllipse(
                context,
                [((hill + random.range(-0.3, 0.3)) / 5) * width, height * (rise + 0.2)],
                [width * random.range(0.14, 0.26), height * random.range(0.18, 0.26)],
                color,
            );
    for (let tree = 0; tree < 15; tree++)
        cypress(
            context,
            [random.range(0, width), height * random.range(0.74, 0.8)],
            height * random.range(0.2, 0.42),
            '#22362c',
        );
    context.fillStyle = vertical(context, height, [
        [0.78, '#8a7444'],
        [1, '#4e3d28'],
    ]);
    context.fillRect(0, height * 0.79, width, height * 0.21);
    const company = 8;
    for (let index = 0; index < company; index++) {
        const x = ((index + 0.5 + random.range(-0.12, 0.12)) / company) * width;
        const foot = height * random.range(0.9, 0.95);
        const tall = height * random.range(0.44, 0.52);
        slender(context, random, [x, foot], tall, dressed(random, 'reach', 1));
        const hand: Point = [x + tall * 0.21 * 1.7 * slenderness, foot - tall * 0.92];
        context.strokeStyle = '#efe2c0';
        context.lineWidth = 7;
        context.beginPath();
        context.moveTo(hand[0], hand[1] + tall * 0.12);
        context.lineTo(hand[0], hand[1] - tall * 0.1);
        context.stroke();
        glow(context, [hand[0], hand[1] - tall * 0.15], tall * 0.34, [255, 206, 120], 0.6);
        fillEllipse(context, [hand[0], hand[1] - tall * 0.15], [5, 13], '#fff6d8');
    }
    giltBorder(context, width, height);
};

/** Five arches on piers, a red curtain tied back at either side of each. */
const curtainedArcade = (context: Canvas2D, width: number, height: number): void => {
    const bays = 5;
    const bay = width / bays;
    context.fillStyle = '#e8d3b0';
    context.beginPath();
    context.rect(0, 0, width, height * 0.42);
    for (let index = 0; index < bays; index++) {
        const middle = (index + 0.5) * bay;
        context.moveTo(middle + bay * 0.4, height * 0.42);
        context.arc(middle, height * 0.42, bay * 0.4, 0, Math.PI, true);
        context.closePath();
    }
    context.fill('evenodd');
    for (let pier = 0; pier <= bays; pier++) {
        const x = pier * bay;
        const shaft = context.createLinearGradient(x - bay * 0.1, 0, x + bay * 0.1, 0);
        shaft.addColorStop(0, '#fbeed2');
        shaft.addColorStop(0.55, '#dcbf94');
        shaft.addColorStop(1, '#96744e');
        context.fillStyle = shaft;
        context.fillRect(x - bay * 0.075, height * 0.42, bay * 0.15, height * 0.42);
        context.fillStyle = '#d6a648';
        context.fillRect(x - bay * 0.1, height * 0.4, bay * 0.2, height * 0.035);
        for (const side of [-1, 1])
            fillPolygon(
                context,
                [
                    [x + side * bay * 0.08, height * 0.3],
                    [x + side * bay * 0.34, height * 0.22],
                    [x + side * bay * 0.12, height * 0.66],
                    [x + side * bay * 0.08, height * 0.66],
                ],
                side > 0 ? '#a8283a' : '#7c1a2a',
            );
    }
};

/** Dishes of fruit down a table, and five branches of candles burning on it. */
const layTable: Painter = (context, random, width, height) => {
    for (let dish = 0; dish < 22; dish++) {
        const at: Point = [random.range(0.1, 0.9) * width, height * random.range(0.715, 0.75)];
        fillEllipse(context, at, [17, 7], '#d9a93c');
        fillEllipse(context, [at[0], at[1] - 7], [9, 9], random.pick(['#a8322c', '#c9822e', '#5c7a3a', '#6a2a4a']));
    }
    for (let light = 0; light < 5; light++) {
        const x = ((light + 0.5) / 5) * width;
        context.fillStyle = '#c8942e';
        context.fillRect(x - 3, height * 0.55, 6, height * 0.17);
        for (const arm of [-22, 0, 22]) {
            glow(context, [x + arm, height * 0.52], 36, [255, 220, 140], 0.7);
            fillEllipse(context, [x + arm, height * 0.52], [3.5, 9], '#fffbe6');
        }
    }
};

/** A supper under an arcade, seen from the garden: a white table, red curtains, and nobody sitting down to it. */
const supperInTheArcade: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#6fa2c8'],
        [0.5, '#e4dcc0'],
        [0.7, '#93a672'],
    ]);
    context.fillRect(0, 0, width, height);
    for (let tree = 0; tree < 12; tree++)
        cypress(context, [random.range(0, width), height * 0.72], height * random.range(0.25, 0.5), '#3d5a3e');
    context.fillStyle = vertical(context, height, [
        [0.72, '#d8b98c'],
        [1, '#a0744c'],
    ]);
    context.fillRect(0, height * 0.72, width, height * 0.28);
    curtainedArcade(context, width, height);
    const poses = ['stand', 'reach', 'point', 'lean', 'arms-up'] as const;
    for (let guest = 0; guest < 8; guest++)
        slender(
            context,
            random,
            [((guest + 0.5 + random.range(-0.2, 0.2)) / 8) * width, height * 0.86],
            height * random.range(0.46, 0.53),
            dressed(random, random.pick(poses), -1),
        );
    fillPolygon(
        context,
        [
            [width * 0.06, height * 0.7],
            [width * 0.94, height * 0.7],
            [width * 0.97, height * 0.93],
            [width * 0.03, height * 0.93],
        ],
        vertical(context, height, [
            [0.7, '#fffaf0'],
            [0.93, '#c9bba4'],
        ]),
    );
    layTable(context, random, width, height);
    giltBorder(context, width, height);
};

/** `canvas` repainted in the strokes of a brush on wet plaster, then turned to a texture, dry and faintly crazed. */
const onPlaster = (canvas: Canvas2D, random: SeededRandom, seed: number): TextureSet => {
    const { width, height } = canvas.canvas;
    const painted = painterlyFinish(canvas, random, width, height, 'light', [0.5, 0.5]);
    // The drawing shows through the strokes, as it does where the plaster was still wet.
    painted.globalAlpha = 0.5;
    painted.drawImage(canvas.canvas, 0, 0);
    painted.globalAlpha = 1;
    painted.strokeStyle = 'rgba(70, 52, 40, 0.2)';
    painted.lineWidth = 1;
    for (let crack = 0; crack < 26; crack++) {
        let [x, y] = [random.range(0, width), random.range(0, height)];
        painted.beginPath();
        painted.moveTo(x, y);
        for (let step = 0; step < 12; step++) {
            [x, y] = [x + random.range(-24, 24), y + random.range(-24, 24)];
            painted.lineTo(x, y);
        }
        painted.stroke();
    }
    return sheetTexture(
        painted,
        (texel, column, row) => {
            texel.alpha = 1;
            texel.relief = 0.5 + hashUnit(seed, column >> 1, row >> 1) * 0.06;
            texel.roughness = 0.72;
        },
        0.7,
    );
};

/** The painted sky of a palace ceiling, one picture to a room: see {@link skyOpened}. */
export const skyFrescoTexture = (seed: number): TextureSet =>
    onPlaster(paintedCanvas(seed, 1024, 1024, skyOpened), new SeededRandom(hash(seed, 'brush')), seed);

/** The palace's wall paintings, twice as wide as tall, one above the other on a sheet (`palaceFrescoCells`). */
export const wallFrescoTexture = (seed: number): TextureSet => {
    const sheet = paintedCanvas(seed, 1024, 1024, (context, random) =>
        inCells(
            context,
            { x: 0, y: 0, width: 1024, height: 512, columns: 1 },
            [lampsAtDusk, supperInTheArcade].map(
                (paint) => (cell: Canvas2D, width: number, height: number) => paint(cell, random, width, height),
            ),
        ),
    );
    return onPlaster(sheet, new SeededRandom(hash(seed, 'brush')), seed);
};
