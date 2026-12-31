import type { SeededRandom } from '../../shared/random';
import {
    blobPath,
    type Canvas2D,
    fillEllipse,
    fillPolygon,
    glow,
    type Painter,
    type Point,
    vertical,
    vignette,
} from './paintingKit';

/** A stroke through `points`, `wide` across, its corners rounded off. */
const strokeThrough = (context: Canvas2D, points: readonly Point[], wide: number, color: string | CanvasGradient) => {
    context.strokeStyle = color;
    context.lineWidth = wide;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
    context.stroke();
};

/** A calm sea at evening, and a fried egg going down into it where the sun should be, its yolk run out along the water. */
export const paintEggSunset: Painter = (context, random, width, height) => {
    const horizon = height * random.range(0.56, 0.62);
    const [high, low] = random.pick([
        ['#3d5a80', '#f0b98a'],
        ['#5a4a78', '#f2a98c'],
        ['#2f6070', '#f4d09a'],
    ] as const);
    context.fillStyle = vertical(context, horizon, [
        [0, high],
        [1, low],
    ]);
    context.fillRect(0, 0, width, horizon);
    const middle = width * random.range(0.42, 0.58);
    const white = height * random.range(0.27, 0.31);
    glow(context, [middle, horizon - white * 0.3], white * 2.4, [255, 236, 190], 0.5);
    context.fillStyle = '#d9cbb2';
    blobPath(context, random, [middle + 5, horizon - white * 0.18], [white * 1.32, white * 0.98], 0.16);
    context.fill();
    context.fillStyle = '#fbf6e8';
    blobPath(context, random, [middle, horizon - white * 0.24], [white * 1.28, white * 0.94], 0.16);
    context.fill();
    const yolk = white * 0.47;
    const gold = context.createRadialGradient(
        middle - yolk * 0.3,
        horizon - white * 0.34,
        yolk * 0.1,
        middle,
        horizon - white * 0.2,
        yolk * 1.1,
    );
    gold.addColorStop(0, '#ffd75a');
    gold.addColorStop(0.7, '#f3a01e');
    gold.addColorStop(1, '#c86a12');
    fillEllipse(context, [middle, horizon - white * 0.2], [yolk, yolk * 0.94], gold);
    fillEllipse(
        context,
        [middle - yolk * 0.35, horizon - white * 0.2 - yolk * 0.42],
        [yolk * 0.2, yolk * 0.1],
        'rgba(255, 250, 225, 0.85)',
        -0.5,
    );
    context.fillStyle = vertical(context, height, [
        [0.58, '#6d8a94'],
        [1, '#1d3440'],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    // The yolk lies along the water in shorter and shorter dashes, as a low sun does.
    for (let dash = 0; dash < 46; dash++) {
        const down = random.range(0, 1) ** 1.3;
        const y = horizon + 3 + down * (height - horizon) * 0.92;
        const spread = yolk * (0.75 + down * 0.8);
        fillEllipse(
            context,
            [middle + random.range(-spread, spread) * 0.7, y],
            [random.range(8, 34) * (0.6 + down), 1.6 + down * 2.4],
            random.pick(['rgba(246, 178, 52, 0.85)', 'rgba(252, 208, 96, 0.8)', 'rgba(214, 120, 30, 0.7)']),
        );
    }
    // A boat that has gone out for a closer look.
    const boat = middle + (random.chance(0.5) ? 1 : -1) * width * random.range(0.24, 0.32);
    fillPolygon(
        context,
        [
            [boat - 15, horizon + 6],
            [boat + 15, horizon + 6],
            [boat + 10, horizon + 13],
            [boat - 10, horizon + 13],
        ],
        '#1a2228',
    );
    fillPolygon(
        context,
        [
            [boat, horizon + 5],
            [boat, horizon - 25],
            [boat + 13, horizon + 3],
        ],
        '#efe6d2',
    );
    vignette(context, width, height, 0.28);
};

/**
 * One kitchen chair, `tall` from the grass to the top of its back, seen a little from one side. One that `grazes` has tipped
 * forward on to its front legs, as a beast lets its head down.
 */
const paintGrazingChair = (context: Canvas2D, [x, foot]: Point, tall: number, facing: 1 | -1, grazes: boolean) => {
    const [wood, light, dark] = ['#a8642e', '#d49150', '#5c3014'];
    fillEllipse(context, [x, foot], [tall * 0.42, tall * 0.055], 'rgba(28, 40, 12, 0.5)');
    context.save();
    context.translate(x, foot);
    context.scale(tall * facing, tall);
    // It turns about its front feet.
    if (grazes) {
        context.translate(0.2, 0);
        context.rotate(0.42);
        context.translate(-0.2, 0);
    }
    const wide = 0.055;
    strokeThrough(
        context,
        [
            [-0.1, -0.46],
            [-0.1, -0.06],
        ],
        wide,
        dark,
    );
    strokeThrough(
        context,
        [
            [0.3, -0.46],
            [0.3, -0.05],
        ],
        wide,
        dark,
    );
    // The back stands over the front legs, where a beast's head would be.
    for (const post of [0.2, 0.36])
        strokeThrough(
            context,
            [
                [post, -0.44],
                [post + 0.05, -1],
            ],
            wide,
            wood,
        );
    for (const rail of [0.62, 0.78, 0.95])
        strokeThrough(
            context,
            [
                [0.2 + (rail - 0.44) * 0.09, -rail],
                [0.36 + (rail - 0.44) * 0.09, -rail - 0.02],
            ],
            0.075,
            light,
        );
    fillPolygon(
        context,
        [
            [-0.24, -0.44],
            [0.22, -0.44],
            [0.38, -0.51],
            [-0.08, -0.51],
        ],
        light,
    );
    strokeThrough(
        context,
        [
            [-0.24, -0.43],
            [0.22, -0.43],
        ],
        0.05,
        wood,
    );
    strokeThrough(
        context,
        [
            [-0.22, -0.42],
            [-0.23, 0],
        ],
        wide,
        wood,
    );
    strokeThrough(
        context,
        [
            [0.2, -0.42],
            [0.2, 0],
        ],
        wide,
        wood,
    );
    context.restore();
};

/** A herd of kitchen chairs out at grass on a green hill, and one of them with its head up. */
export const paintChairHerd: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height * 0.6, [
        [0, random.pick(['#7fa3bd', '#8d9fb0', '#6f97b5'])],
        [1, '#efe5cc'],
    ]);
    context.fillRect(0, 0, width, height);
    for (let cloud = 0; cloud < 6; cloud++) {
        context.fillStyle = 'rgba(252, 248, 238, 0.75)';
        blobPath(
            context,
            random,
            [random.range(0, width), height * random.range(0.08, 0.3)],
            [random.range(40, 95), random.range(9, 20)],
            0.25,
        );
        context.fill();
    }
    const ridge = (base: number, swell: number, phase: number, color: string | CanvasGradient) => {
        const points: Point[] = [[0, height]];
        for (let step = 0; step <= 24; step++)
            points.push([(step / 24) * width, height * (base - Math.sin((step / 24) * Math.PI * 1.4 + phase) * swell)]);
        fillPolygon(context, [...points, [width, height]], color);
    };
    const phase = random.range(0, 1.2);
    ridge(0.5, 0.05, phase + 2, '#9db08c');
    ridge(0.56, 0.07, phase + 0.9, '#7f9a5e');
    ridge(
        0.64,
        0.08,
        phase,
        vertical(context, height, [
            [0.55, '#87a24e'],
            [1, '#42602a'],
        ]),
    );
    const herd = Array.from({ length: 8 }, (_, index): [number, number] => [
        (index + random.range(0.35, 0.65)) / 8,
        random.range(0, 1),
    ]);
    const listening = random.integer(4, 7);
    for (const [index, [across, near]] of herd.sort((a, b) => a[1] - b[1]).entries())
        paintGrazingChair(
            context,
            [across * width, height * (0.68 + near * 0.27)],
            height * (0.15 + near * 0.17),
            random.chance(0.7) ? 1 : -1,
            index !== listening,
        );
    for (let blade = 0; blade < 240; blade++) {
        const [x, y] = [random.range(0, width), height * random.range(0.72, 1)];
        strokeThrough(
            context,
            [
                [x, y],
                [x + random.range(-2, 3), y - random.range(3, 8)],
            ],
            1,
            'rgba(38, 62, 20, 0.5)',
        );
    }
    vignette(context, width, height, 0.25);
};

/** The storm in a teacup: a black sky and a small ship going over, all of it inside a cup on a quiet table. */
export const paintTeacupGale: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height * 0.7, [
        [0, random.pick(['#c9bfa6', '#b9b7a4', '#c4b3a0'])],
        [1, '#e3d9c0'],
    ]);
    context.fillRect(0, 0, width, height);
    context.fillStyle = vertical(context, height, [
        [0.68, '#8a5a36'],
        [1, '#4e2f1c'],
    ]);
    context.fillRect(0, height * 0.7, width, height * 0.3);
    const [x, rim, reach] = [width / 2, height * 0.46, width * 0.27];
    fillEllipse(context, [x + 20, height * 0.86], [reach * 1.5, height * 0.05], 'rgba(30, 16, 8, 0.45)');
    fillEllipse(context, [x, height * 0.835], [reach * 1.4, height * 0.055], '#e8e4d8');
    fillEllipse(context, [x, height * 0.828], [reach * 1.18, height * 0.04], '#c9c6ba');
    // The weather, standing up out of the cup in a column.
    for (let cloud = 0; cloud < 24; cloud++) {
        const up = random.range(0, 1);
        context.fillStyle = random.pick(['rgba(28, 34, 44, 0.8)', 'rgba(56, 64, 76, 0.75)', 'rgba(92, 100, 110, 0.6)']);
        blobPath(
            context,
            random,
            [x + random.range(-1, 1) * reach * (0.75 + up * 0.35), rim - height * (0.2 + up * 0.2)],
            [reach * random.range(0.24, 0.5), height * random.range(0.035, 0.075)],
            0.28,
        );
        context.fill();
    }
    const strike = x + reach * random.range(-0.5, 0.5);
    strokeThrough(
        context,
        [
            [strike, rim - height * 0.24],
            [strike - 11, rim - height * 0.15],
            [strike + 6, rim - height * 0.13],
            [strike - 6, rim - height * 0.01],
        ],
        3,
        '#fdf6cf',
    );
    for (let rain = 0; rain < 90; rain++) {
        const [from, top] = [x + random.range(-0.95, 0.95) * reach, rim - height * random.range(0.02, 0.2)];
        strokeThrough(
            context,
            [
                [from, top],
                [from - 5, top + 13],
            ],
            1,
            'rgba(210, 220, 228, 0.45)',
        );
    }
    // The sea in it, the far side of the rim behind.
    fillEllipse(context, [x, rim], [reach, height * 0.052], '#f4f0e4');
    fillEllipse(context, [x, rim + 3], [reach * 0.94, height * 0.043], '#1f3b46');
    const ship = x + reach * random.range(-0.25, 0.25);
    const tilt = random.pick([-1, 1]) * random.range(0.25, 0.45);
    context.save();
    context.translate(ship, rim - 8);
    context.rotate(tilt);
    context.scale(2.1, 2.1);
    fillPolygon(
        context,
        [
            [-24, -4],
            [27, -4],
            [17, 9],
            [-16, 9],
        ],
        '#2a1a12',
    );
    for (const mast of [-11, 4, 15]) {
        strokeThrough(
            context,
            [
                [mast, -4],
                [mast, -36],
            ],
            1.6,
            '#2a1a12',
        );
        fillPolygon(
            context,
            [
                [mast - 7, -33],
                [mast + 7, -32],
                [mast + 9, -13],
                [mast - 6, -13],
            ],
            '#9c3a2c',
        );
    }
    context.restore();
    const wave: Point[] = [[x - reach * 0.94, rim + 3]];
    for (let step = 0; step <= 18; step++)
        wave.push([
            x - reach * 0.94 + (step / 18) * reach * 1.88,
            rim + 2 - Math.abs(Math.sin(step * 1.05 + tilt * 9)) * height * 0.034 * Math.sin((step / 18) * Math.PI),
        ]);
    wave.push(
        [x + reach * 0.94, rim + 3],
        [x + reach * 0.5, rim + height * 0.043],
        [x - reach * 0.5, rim + height * 0.043],
    );
    fillPolygon(context, wave, '#2d5560');
    strokeThrough(context, wave.slice(1, -3), 2, 'rgba(236, 244, 242, 0.8)');
    // The cup itself, from the near side of its rim down.
    const china = context.createLinearGradient(x - reach, 0, x + reach, 0);
    china.addColorStop(0, '#cfcabb');
    china.addColorStop(0.35, '#fbf8ee');
    china.addColorStop(1, '#a9a598');
    context.fillStyle = china;
    context.beginPath();
    context.moveTo(x - reach, rim);
    context.ellipse(x, rim, reach, height * 0.052, 0, Math.PI, 0, true);
    context.bezierCurveTo(
        x + reach * 0.96,
        rim + height * 0.24,
        x + reach * 0.5,
        height * 0.8,
        x + reach * 0.36,
        height * 0.82,
    );
    context.lineTo(x - reach * 0.36, height * 0.82);
    context.bezierCurveTo(x - reach * 0.5, height * 0.8, x - reach * 0.96, rim + height * 0.24, x - reach, rim);
    context.fill();
    context.strokeStyle = '#d8d3c4';
    context.lineWidth = width * 0.022;
    context.beginPath();
    context.ellipse(x + reach * 1.06, rim + height * 0.12, reach * 0.24, height * 0.075, 0.2, -1.7, 1.75);
    context.stroke();
    context.strokeStyle = random.pick(['#27476e', '#7a2a2a', '#2f5a44']);
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(x, rim + 7, reach * 0.985, height * 0.054, 0, 0.05, Math.PI - 0.05);
    context.stroke();
    vignette(context, width, height, 0.3);
};

/** Where the long neck of a sitter goes: up from the collar, out of the picture, and back in to the head. */
const neckLine = (random: SeededRandom, width: number, height: number): Point[] => {
    const side = random.pick([-1, 1]);
    const [x, bend] = [width * 0.5, width * random.range(0.26, 0.31) * side];
    return [
        [x, height * 0.72],
        [x + bend * 0.1, height * 0.55],
        [x + bend, height * 0.44],
        [x + bend * 0.9, height * 0.2],
        [x, height * 0.1],
        [x - bend * 0.95, height * 0.2],
        [x - bend * 0.85, height * 0.42],
        [x - bend * 0.1, height * 0.47],
        [x + bend * 0.12, height * 0.36],
    ];
};

/** A sitter in black with a white ruff, painted with every respect, whose neck goes once round the picture on its way up. */
export const paintLongNeck: Painter = (context, random, width, height) => {
    const ground = random.pick(['#3a2f22', '#2c3230', '#40281f']);
    context.fillStyle = ground;
    context.fillRect(0, 0, width, height);
    glow(context, [width * 0.4, height * 0.35], width * 0.7, [150, 120, 80], 0.35);
    const coat = random.pick(['#14120f', '#1b1420', '#101a18']);
    context.fillStyle = coat;
    context.beginPath();
    context.moveTo(width * 0.04, height);
    context.bezierCurveTo(width * 0.08, height * 0.82, width * 0.3, height * 0.78, width * 0.4, height * 0.75);
    context.lineTo(width * 0.6, height * 0.75);
    context.bezierCurveTo(width * 0.7, height * 0.78, width * 0.92, height * 0.82, width * 0.96, height);
    context.fill();
    for (let button = 0; button < 5; button++)
        fillEllipse(context, [width * 0.5, height * (0.82 + button * 0.04)], [3.2, 3.2], '#a98a48');
    const line = neckLine(random, width, height);
    const curve = (color: string, wide: number, shift = 0) => {
        context.strokeStyle = color;
        context.lineWidth = wide;
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(line[0][0] + shift, line[0][1]);
        for (let index = 1; index < line.length - 1; index++) {
            const [a, b] = [line[index], line[index + 1]];
            context.quadraticCurveTo(a[0] + shift, a[1], (a[0] + b[0]) / 2 + shift, (a[1] + b[1]) / 2);
        }
        context.lineTo(line[line.length - 1][0] + shift, line[line.length - 1][1]);
        context.stroke();
    };
    const wide = width * 0.105;
    curve('rgba(10, 6, 4, 0.5)', wide * 1.25, 5);
    curve('#b98d68', wide);
    curve('#dcb48e', wide * 0.66, -wide * 0.08);
    curve('rgba(250, 224, 194, 0.55)', wide * 0.2, -wide * 0.2);
    const pleats = 18;
    for (let pleat = 0; pleat <= pleats; pleat++) {
        const angle = Math.PI * (pleat / pleats);
        fillEllipse(
            context,
            [width * 0.5 - Math.cos(angle) * width * 0.17, height * 0.715 + Math.sin(angle) * height * 0.03],
            [width * 0.026, height * 0.026],
            pleat % 2 ? '#f3efe4' : '#cfcabb',
        );
    }
    const [hx, hy] = line[line.length - 1];
    const [rx, ry] = [width * 0.098, height * 0.092];
    fillEllipse(context, [hx, hy - ry * 0.72], [rx * 1.3, ry * 1.1], random.pick(['#2a1c12', '#5a3a1e', '#8a8478']));
    fillEllipse(context, [hx, hy - ry * 0.32], [rx, ry * 1.04], '#dcb48e');
    fillEllipse(context, [hx - rx * 0.22, hy - ry * 0.38], [rx * 0.66, ry * 0.8], 'rgba(246, 218, 188, 0.6)');
    for (const eye of [-0.38, 0.34]) {
        fillEllipse(context, [hx + eye * rx, hy - ry * 0.44], [rx * 0.17, ry * 0.075], '#f2ebdc');
        fillEllipse(context, [hx + eye * rx, hy - ry * 0.43], [rx * 0.075, ry * 0.075], '#20160e');
        strokeThrough(
            context,
            [
                [hx + (eye - 0.2) * rx, hy - ry * 0.62],
                [hx + (eye + 0.2) * rx, hy - ry * 0.64],
            ],
            1.6,
            '#5a3c26',
        );
    }
    strokeThrough(
        context,
        [
            [hx, hy - ry * 0.42],
            [hx - rx * 0.1, hy - ry * 0.06],
            [hx + rx * 0.08, hy - ry * 0.04],
        ],
        1.8,
        '#a87650',
    );
    strokeThrough(
        context,
        [
            [hx - rx * 0.24, hy + ry * 0.24],
            [hx + rx * 0.24, hy + ry * 0.22],
        ],
        2.4,
        '#96473a',
    );
    vignette(context, width, height, 0.45);
};
