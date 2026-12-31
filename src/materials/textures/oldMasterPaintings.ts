import { lerp } from '../../shared/math';
import type { SeededRandom } from '../../shared/random';
import { drawHorse, folds, lift, paintBody, paintFace, paintRuff, shade } from './paintingFigures';
import {
    type Canvas2D,
    fillEllipse,
    fillPolygon,
    glow,
    type Painter,
    type Point,
    vertical,
    vignette,
} from './paintingKit';

/** A curtain of heavy cloth hanging from the top edge, gathered at one side, in folds. */
const curtain = (
    context: Canvas2D,
    random: SeededRandom,
    [x0, x1]: Point,
    height: number,
    colour: string,
    light: number,
) => {
    const cloth = context.createLinearGradient(x0, 0, x1, 0);
    cloth.addColorStop(0, shade(colour, 0.5));
    cloth.addColorStop(0.5, light > 0 ? colour : lift(colour, 0.2));
    cloth.addColorStop(1, light > 0 ? lift(colour, 0.2) : shade(colour, 0.5));
    fillPolygon(
        context,
        [
            [x0, 0],
            [x1, 0],
            [x1 - (x1 - x0) * 0.15, height],
            [lerp(x0, x1, 0.1), height * 0.96],
        ],
        cloth,
    );
    folds(context, random, colour, [x0, x1], 0, height * 0.95, 7);
};

/** A sitter in half-length or bust before a dark ground, a curtain, a column or a window on a landscape. */
export const paintPortrait: Painter = (context, random, width, height) => {
    const woman = random.chance(0.45);
    const age = random.pick([0.15, 0.45, 0.85]);
    const light = random.pick([-1, 1] as const);
    const background = random.pick(['dark', 'curtain', 'landscape', 'column'] as const);
    const half = random.chance(0.5);
    const costume = random.pick(
        woman ? (['blackDress', 'redVelvet', 'lace'] as const) : (['ruff', 'doublet', 'redVelvet', 'collar'] as const),
    );
    const skin = random.pick(['#e2bc9c', '#d6aa86', '#efd2b2', '#c89874']);
    context.fillStyle = vertical(context, height, [
        [0, random.pick(['#2a2118', '#1c2220', '#2a1c1a'])],
        [1, '#0e0a07'],
    ]);
    context.fillRect(0, 0, width, height);
    if (background === 'curtain')
        curtain(
            context,
            random,
            light > 0 ? [0, width * 0.38] : [width * 0.62, width],
            height,
            random.pick(['#6a1a1e', '#1f3a2a', '#2a3a6a']),
            light,
        );
    else if (background === 'landscape') {
        const [x, y, w, h] = [width * (light > 0 ? 0.62 : 0.06), height * 0.08, width * 0.3, height * 0.34];
        context.fillStyle = vertical(context, y + h, [
            [0, '#7a8a9a'],
            [0.6, '#d8c09a'],
            [0.61, '#4a5a3a'],
            [1, '#2a3422'],
        ]);
        context.fillRect(x, y, w, h);
        context.fillStyle = '#6a7a6a';
        fillEllipse(context, [x + w * 0.3, y + h * 0.62], [w * 0.5, h * 0.12], '#566a5a');
        context.strokeStyle = '#1c140e';
        context.lineWidth = 5;
        context.strokeRect(x, y, w, h);
    } else if (background === 'column') {
        const column = context.createLinearGradient(width * 0.04, 0, width * 0.24, 0);
        column.addColorStop(0, '#2a2420');
        column.addColorStop(0.5, '#7a6e5a');
        column.addColorStop(1, '#2a2420');
        context.fillStyle = column;
        context.fillRect(width * (light > 0 ? 0.74 : 0.04), 0, width * 0.2, height);
    }
    glow(context, [width * (0.5 - light * 0.15), height * 0.3], width * 0.7, [190, 140, 85], 0.5);
    const centre = width * 0.5 + light * width * 0.02;
    const headHeight = height * (half ? 0.2 : 0.25);
    const headY = height * (half ? 0.27 : 0.32);
    const shoulderY = headY + headHeight * 0.82;
    const reach = headHeight * (half ? 1.7 : 1.9);
    const cloth = {
        blackDress: '#16151a',
        doublet: '#18141a',
        redVelvet: '#78181e',
        collar: '#1c1a1e',
        lace: '#1e1a22',
        ruff: '#141418',
    }[costume];
    const body = context.createLinearGradient(centre - reach * light, 0, centre + reach * light, 0);
    body.addColorStop(0, lift(cloth, 0.25));
    body.addColorStop(0.5, cloth);
    body.addColorStop(1, shade(cloth, 0.6));
    context.fillStyle = body;
    context.beginPath();
    context.moveTo(centre - reach * 1.35, height);
    context.quadraticCurveTo(centre - reach * 1.3, shoulderY + headHeight * 0.4, centre - reach * 0.5, shoulderY);
    context.lineTo(centre + reach * 0.5, shoulderY);
    context.quadraticCurveTo(centre + reach * 1.3, shoulderY + headHeight * 0.4, centre + reach * 1.35, height);
    context.fill();
    folds(
        context,
        random,
        cloth,
        [centre - reach * 1.2, centre + reach * 1.2],
        shoulderY + headHeight * 0.5,
        height,
        6,
    );
    if (costume === 'redVelvet') {
        context.strokeStyle = 'rgba(255, 150, 120, 0.25)';
        context.lineWidth = 4;
        for (let sheen = 0; sheen < 4; sheen++) {
            context.beginPath();
            context.moveTo(centre - reach * 1.0 + sheen * reach * 0.5, shoulderY + headHeight * 0.8);
            context.quadraticCurveTo(
                centre - reach * 0.8 + sheen * reach * 0.5,
                height * 0.8,
                centre - reach * 1.1 + sheen * reach * 0.55,
                height,
            );
            context.stroke();
        }
    }
    // The neck, then the collar over it.
    fillPolygon(
        context,
        [
            [centre - headHeight * 0.3, headY + headHeight * 0.3],
            [centre + headHeight * 0.3, headY + headHeight * 0.3],
            [centre + headHeight * 0.3, shoulderY + headHeight * 0.1],
            [centre - headHeight * 0.3, shoulderY + headHeight * 0.1],
        ],
        shade(skin, 0.35),
    );
    if (costume === 'ruff') paintRuff(context, [centre, shoulderY - headHeight * 0.05], headHeight * 0.85);
    else if (costume === 'collar' || costume === 'lace') {
        fillPolygon(
            context,
            [
                [centre - headHeight * 0.55, shoulderY - headHeight * 0.1],
                [centre, shoulderY + headHeight * 0.55],
                [centre + headHeight * 0.55, shoulderY - headHeight * 0.1],
                [centre + headHeight * 0.4, shoulderY - headHeight * 0.2],
                [centre - headHeight * 0.4, shoulderY - headHeight * 0.2],
            ],
            '#e8e2d0',
        );
        if (costume === 'lace')
            for (let dot = 0; dot < 18; dot++)
                fillEllipse(
                    context,
                    [centre + random.range(-0.4, 0.4) * headHeight, shoulderY + random.range(-0.1, 0.4) * headHeight],
                    [2, 2],
                    'rgba(140, 130, 110, 0.6)',
                );
    } else if (woman) {
        for (let pearl = 0; pearl < 12; pearl++) {
            const t = pearl / 11;
            fillEllipse(
                context,
                [centre + (t - 0.5) * headHeight * 1.2, shoulderY + Math.sin(t * Math.PI) * headHeight * 0.3],
                [3.5, 3.5],
                '#efe6d4',
            );
        }
    }
    if (half) {
        // A hand resting at the chest, holding a glove or a paper.
        const hand: Point = [centre - light * reach * 0.5, height * 0.8];
        fillEllipse(context, hand, [headHeight * 0.3, headHeight * 0.22], skin);
        for (let finger = 0; finger < 4; finger++)
            fillEllipse(
                context,
                [hand[0] + (finger - 1.5) * headHeight * 0.11 + light * headHeight * 0.15, hand[1] + headHeight * 0.18],
                [headHeight * 0.05, headHeight * 0.14],
                lift(skin, 0.1),
                0.2 * light,
            );
        fillEllipse(
            context,
            [hand[0] + light * headHeight * 0.3, hand[1] + headHeight * 0.08],
            [headHeight * 0.2, headHeight * 0.1],
            '#e6dcc4',
            0.4,
        );
    }
    paintFace(context, [centre + light * headHeight * 0.05, headY], headHeight, {
        skin,
        light,
        age,
        woman,
        hair: random.pick(woman ? ['#3a2412', '#6a4a22', '#1c1410'] : ['#2a1c10', '#6a5a46', '#1a1410', '#9a9288']),
        beard: !woman && random.chance(0.4),
        cap: costume === 'doublet' || (woman && costume === 'blackDress') ? '#16151a' : undefined,
    });
    vignette(context, width, height, 0.6);
};

type Weather = { sky: [string, string, string]; sea: [string, string]; glow: [number, number, number] };

const weathers = {
    dusk: { sky: ['#3e4656', '#9d8f8a', '#d7b79a'], sea: ['#3c4c55', '#1b2226'], glow: [240, 190, 140] },
    dawn: { sky: ['#6a7a8a', '#e0c0a0', '#f6e2b8'], sea: ['#5a7078', '#2a3a40'], glow: [255, 225, 170] },
    storm: { sky: ['#222a30', '#4a545a', '#8a8a80'], sea: ['#2a3a40', '#0e161a'], glow: [200, 200, 180] },
    noon: { sky: ['#5a8ab4', '#a8c8e0', '#f0e8d0'], sea: ['#3a6a80', '#16323c'], glow: [255, 245, 220] },
} as const satisfies Record<string, Weather>;

/** A shore under one of four skies, a headland, boats on the sea and one to three figures standing at the water. */
export const paintShore: Painter = (context, random, width, height) => {
    const weather = weathers[random.pick(['dusk', 'dawn', 'storm', 'noon'] as const)];
    const horizon = height * random.range(0.4, 0.55);
    context.fillStyle = vertical(context, horizon, [
        [0, weather.sky[0]],
        [0.65, weather.sky[1]],
        [1, weather.sky[2]],
    ]);
    context.fillRect(0, 0, width, horizon);
    for (let cloud = 0; cloud < 9; cloud++)
        fillEllipse(
            context,
            [random.range(0, width), random.range(0, horizon * 0.9)],
            [random.range(40, 160), random.range(6, 20)],
            'rgba(230, 220, 210, 0.18)',
        );
    glow(context, [width * random.range(0.2, 0.8), horizon * 0.9], width * 0.5, [...weather.glow], 0.45);
    context.fillStyle = vertical(context, height, [
        [0.4, weather.sea[0]],
        [1, weather.sea[1]],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    context.strokeStyle = 'rgba(235, 225, 205, 0.35)';
    for (let streak = 0; streak < 40; streak++) {
        const y = lerp(horizon, height, random.range(0.01, 0.4));
        context.lineWidth = 1 + ((y - horizon) / height) * 3;
        context.beginPath();
        context.moveTo(random.range(0, width), y);
        context.lineTo(random.range(0, width) * 0.1 + random.range(20, 90) + context.lineWidth * 20, y);
        context.stroke();
    }
    if (random.chance(0.5)) {
        const side = random.pick([-1, 1] as const);
        const x = side > 0 ? width : 0;
        fillPolygon(
            context,
            [
                [x, horizon - height * 0.1],
                [x - side * width * 0.3, horizon - height * 0.02],
                [x - side * width * 0.5, horizon + height * 0.02],
                [x, horizon + height * 0.06],
            ],
            shade(weather.sea[0], 0.5),
        );
    }
    for (let boat = 0; boat < random.integer(0, 3); boat++) {
        const [x, y, size] = [
            width * random.range(0.1, 0.9),
            horizon + height * random.range(0.02, 0.1),
            height * random.range(0.03, 0.07),
        ];
        fillPolygon(
            context,
            [
                [x - size, y],
                [x + size, y],
                [x + size * 0.6, y + size * 0.3],
                [x - size * 0.7, y + size * 0.3],
            ],
            '#1c1410',
        );
        fillPolygon(
            context,
            [
                [x, y - size * 2],
                [x + size * 0.9, y - size * 0.1],
                [x, y - size * 0.1],
            ],
            '#d8ccb0',
        );
    }
    const beach = height * 0.8;
    context.fillStyle = vertical(context, height, [
        [0.8, '#8a7a62'],
        [1, '#3a3226'],
    ]);
    context.beginPath();
    context.moveTo(0, height);
    context.lineTo(0, beach);
    context.quadraticCurveTo(width * 0.5, beach - height * 0.05, width, beach + height * 0.02);
    context.lineTo(width, height);
    context.fill();
    for (let rock = 0; rock < random.integer(2, 5); rock++)
        fillEllipse(
            context,
            [random.range(0, width), height * random.range(0.9, 1)],
            [random.range(20, 60), random.range(8, 24)],
            shade('#5a5448', 0.4),
        );
    const people = random.integer(1, 3);
    for (let person = 0; person < people; person++)
        paintBody(
            context,
            random,
            width * (0.25 + (person / people) * 0.5 + random.range(-0.05, 0.05)),
            beach + height * random.range(0.02, 0.1),
            height * random.range(0.24, 0.34),
            {
                skin: '#c8a888',
                cloth: random.pick(['#2a2420', '#4a2a22', '#243040']),
                pose: random.pick(['stand', 'lean'] as const),
                light: random.pick([-1, 1] as const),
                robe: 1,
            },
        );
    vignette(context, width, height, 0.4);
};

/** A dark room with a tall window of light and, for most, a woman or a man standing or leaning in it. */
export const paintWindow: Painter = (context, random, width, height) => {
    const warm = random.chance(0.5);
    context.fillStyle = vertical(context, height, [
        [0, warm ? '#2a2018' : '#1c2024'],
        [1, '#0c0b0a'],
    ]);
    context.fillRect(0, 0, width, height);
    const panes = random.integer(1, 3);
    const [x0, x1, y0, y1] = [
        width * (panes > 1 ? 0.2 : 0.32),
        width * (panes > 1 ? 0.8 : 0.68),
        height * 0.1,
        height * 0.74,
    ];
    context.fillStyle = vertical(context, y1, [
        [0, warm ? '#f4e8c8' : '#dce8f0'],
        [1, '#fff8e8'],
    ]);
    context.fillRect(x0, y0, x1 - x0, y1 - y0);
    context.fillStyle = '#2a2420';
    for (let bar = 1; bar < panes; bar++) context.fillRect(x0 + ((x1 - x0) * bar) / panes - 3, y0, 6, y1 - y0);
    context.fillRect(x0, (y0 + y1) * 0.45, x1 - x0, 5);
    context.strokeStyle = '#1c1612';
    context.lineWidth = 8;
    context.strokeRect(x0, y0, x1 - x0, y1 - y0);
    // The floor in tiles, with the light lying across it.
    for (let row = 0; row < 6; row++)
        for (let column = -4; column < 10; column++) {
            const [t0, t1] = [(row / 6) ** 1.5, ((row + 1) / 6) ** 1.5];
            const [y_0, y_1] = [lerp(y1, height, t0), lerp(y1, height, t1)];
            const [s0, s1] = [width * (0.3 + t0 * 0.9), width * (0.3 + t1 * 0.9)];
            fillPolygon(
                context,
                [
                    [width / 2 + (column - 3) * s0 * 0.2, y_0],
                    [width / 2 + (column - 2) * s0 * 0.2, y_0],
                    [width / 2 + (column - 2) * s1 * 0.2, y_1],
                    [width / 2 + (column - 3) * s1 * 0.2, y_1],
                ],
                (row + column) % 2 ? '#3a3128' : '#201a14',
            );
        }
    fillPolygon(
        context,
        [
            [x0, y1],
            [x1, y1],
            [width * 0.97, height],
            [width * 0.03, height],
        ],
        'rgba(244, 235, 205, 0.16)',
    );
    glow(context, [width / 2, height * 0.4], width * 0.6, [240, 225, 190], 0.25);
    if (random.chance(0.35))
        curtain(context, random, [0, width * 0.16], height * 0.8, random.pick(['#5a1a1e', '#243a5a']), 1);
    const figureKind = random.pick(['woman', 'man', 'none', 'woman'] as const);
    if (figureKind !== 'none')
        paintBody(context, random, width * random.range(0.34, 0.66), y1 + height * 0.2, height * 0.62, {
            skin: '#d6b090',
            cloth: figureKind === 'woman' ? random.pick(['#2a3a5a', '#5a2a22', '#2a4a3a']) : '#1c1816',
            sash: figureKind === 'woman' ? '#d8d0b8' : undefined,
            hair: '#2a1c10',
            pose: 'lean',
            light: random.pick([-1, 1] as const),
            robe: 1,
        });
    if (random.chance(0.5)) {
        context.fillStyle = '#4a3220';
        context.fillRect(width * 0.7, height * 0.78, width * 0.22, height * 0.04);
        context.fillRect(width * 0.72, height * 0.82, 6, height * 0.15);
        fillEllipse(context, [width * 0.82, height * 0.74], [width * 0.04, height * 0.05], '#7a8a9a');
    }
    vignette(context, width, height, 0.5);
};

/** One or two houses across a field under a night, dusk or storm sky, trees, a path and a window or two lit. */
export const paintHouse: Painter = (context, random, width, height) => {
    const time = random.pick(['night', 'dusk', 'storm'] as const);
    const sky = { night: ['#0d1220', '#1d2638'], dusk: ['#3a3a5a', '#e0a070'], storm: ['#1c2226', '#5a6264'] }[time];
    context.fillStyle = vertical(context, height * 0.7, [
        [0, sky[0]],
        [1, sky[1]],
    ]);
    context.fillRect(0, 0, width, height);
    for (let cloud = 0; cloud < 8; cloud++)
        fillEllipse(
            context,
            [random.range(0, width), random.range(0, height * 0.4)],
            [random.range(40, 140), random.range(8, 22)],
            `rgba(${time === 'dusk' ? '250, 190, 140' : '120, 130, 140'}, 0.25)`,
        );
    if (time !== 'storm')
        fillEllipse(
            context,
            [width * random.range(0.1, 0.9), height * random.range(0.1, 0.25)],
            [width * 0.03, width * 0.03],
            time === 'night' ? '#eef0e0' : '#fbe8b8',
        );
    const ground = height * 0.68;
    context.fillStyle = vertical(context, height, [
        [0.68, '#232a18'],
        [1, '#0c0f09'],
    ]);
    context.fillRect(0, ground, width, height - ground);
    context.fillStyle = '#4a4a3a';
    fillPolygon(
        context,
        [
            [width * 0.46, height],
            [width * 0.54, height],
            [width * 0.52, ground],
            [width * 0.49, ground],
        ],
        '#3a3626',
    );
    const houses = random.integer(1, 2);
    for (let house = 0; house < houses; house++) {
        const [hx, hw, hh] = [
            width * (houses > 1 ? 0.28 + house * 0.42 : random.range(0.35, 0.6)),
            width * random.range(0.2, 0.28),
            height * random.range(0.18, 0.26),
        ];
        const wall = context.createLinearGradient(hx - hw / 2, 0, hx + hw / 2, 0);
        wall.addColorStop(0, '#1c1a18');
        wall.addColorStop(1, '#0a0a0c');
        context.fillStyle = wall;
        context.fillRect(hx - hw / 2, ground - hh, hw, hh);
        fillPolygon(
            context,
            [
                [hx - hw / 2 - 8, ground - hh],
                [hx - hw * 0.1, ground - hh - height * 0.12],
                [hx + hw / 2 + 8, ground - hh],
            ],
            '#0c0a0b',
        );
        context.fillRect(hx + hw * 0.25, ground - hh - height * 0.1, hw * 0.07, height * 0.08);
        const windows = random.integer(2, 4);
        for (let pane = 0; pane < windows; pane++) {
            const lit = random.chance(0.5);
            context.fillStyle = lit ? '#ffd88a' : '#151718';
            context.fillRect(
                hx - hw / 2 + hw * (0.1 + pane * (0.8 / windows)),
                ground - hh * 0.75,
                hw * 0.12,
                hh * 0.28,
            );
            if (lit)
                glow(
                    context,
                    [hx - hw / 2 + hw * (0.16 + pane * (0.8 / windows)), ground - hh * 0.6],
                    hw * 0.7,
                    [255, 200, 120],
                    0.3,
                );
        }
    }
    for (let tree = 0; tree < random.integer(1, 4); tree++) {
        const [x, size] = [width * random.range(0.04, 0.96), height * random.range(0.12, 0.26)];
        context.fillStyle = '#120e0a';
        context.fillRect(x - 3, ground - size * 0.5, 6, size * 0.5);
        for (let crown = 0; crown < 4; crown++)
            fillEllipse(
                context,
                [x + random.range(-size * 0.2, size * 0.2), ground - size * (0.6 + crown * 0.12)],
                [size * 0.28, size * 0.2],
                '#101a0e',
            );
    }
    context.fillStyle = '#2c2a22';
    for (let post = 0; post < 9; post++)
        context.fillRect(width * (0.02 + post * 0.1), ground + height * 0.02, 4, height * 0.06);
    vignette(context, width, height, 0.5);
};

/** One to three horses in a dusk, noon or storm field, grazing or standing, a fence, a tree and sometimes someone with them. */
export const paintHorse: Painter = (context, random, width, height) => {
    const mood = random.pick([
        ['#5a4f63', '#c9a78a'],
        ['#6a98c0', '#e8e0c8'],
        ['#3a4046', '#8a8a7a'],
    ] as const);
    const horizon = height * random.range(0.5, 0.62);
    context.fillStyle = vertical(context, horizon, [
        [0, mood[0]],
        [1, mood[1]],
    ]);
    context.fillRect(0, 0, width, horizon);
    for (let hill = 0; hill < 2; hill++) {
        context.fillStyle = hill ? '#3a4a2a' : '#5a6a52';
        context.beginPath();
        context.moveTo(0, horizon + 4);
        for (let x = 0; x <= width; x += 10)
            context.lineTo(x, horizon - height * (0.05 - hill * 0.03) * (1 + Math.sin(x / (50 + hill * 30) + hill)));
        context.lineTo(width, horizon + 4);
        context.fill();
    }
    context.fillStyle = vertical(context, height, [
        [0.55, '#3c4a2a'],
        [1, '#12160c'],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    if (random.chance(0.6)) {
        const x = width * random.range(0.05, 0.95);
        context.fillStyle = '#1c140e';
        context.fillRect(x - 4, horizon - height * 0.18, 8, height * 0.2);
        for (let crown = 0; crown < 5; crown++)
            fillEllipse(
                context,
                [x + random.range(-30, 30), horizon - height * random.range(0.18, 0.3)],
                [width * 0.07, height * 0.06],
                '#1a2a14',
            );
    }
    context.fillStyle = '#2c2a22';
    for (let post = 0; post < 8; post++)
        context.fillRect(width * (0.02 + post * 0.13), horizon + height * 0.02, 5, height * 0.1);
    context.fillRect(0, horizon + height * 0.05, width, 3);
    const herd = random.integer(1, 2);
    for (let animal = 0; animal < herd; animal++)
        drawHorse(
            context,
            random,
            width * (herd === 1 ? random.range(0.4, 0.6) : 0.2 + animal * 0.3 + random.range(-0.04, 0.04)),
            horizon + height * (0.22 + animal * 0.06),
            (height * random.range(0.42, 0.6)) / (1 + animal * 0.2),
            random.pick(['#e4ddd0', '#7a4a2a', '#2a2018', '#a07a50']),
            {
                pose: random.pick(['stand', 'stand', 'graze'] as const),
                facing: random.pick([-1, 1] as const),
            },
        );
    if (random.chance(0.4))
        paintBody(context, random, width * 0.9, horizon + height * 0.3, height * 0.34, {
            skin: '#c8a888',
            cloth: '#3a2a22',
            pose: 'stand',
            light: 1,
            robe: 1,
        });
    vignette(context, width, height, 0.45);
};

/** A table set for a meal in a dark room: cloth, plates, a candle, a jug and fruit, a chair pulled out, a window behind. */
export const paintTable: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#2a1e16'],
        [1, '#150f0b'],
    ]);
    context.fillRect(0, 0, width, height);
    const night = random.chance(0.5);
    const [wx, wy, ww, wh] = [width * random.range(0.1, 0.62), height * 0.1, width * 0.26, height * 0.36];
    context.fillStyle = vertical(context, wy + wh, [
        [0, night ? '#0e1420' : '#8a9aa8'],
        [1, night ? '#1c2634' : '#e8dcc0'],
    ]);
    context.fillRect(wx, wy, ww, wh);
    context.strokeStyle = '#1c140e';
    context.lineWidth = 6;
    context.strokeRect(wx, wy, ww, wh);
    context.beginPath();
    context.moveTo(wx + ww / 2, wy);
    context.lineTo(wx + ww / 2, wy + wh);
    context.stroke();
    if (random.chance(0.5)) curtain(context, random, [width * 0.84, width], height * 0.7, '#4a1a1e', -1);
    const top = height * 0.6;
    const cloth = random.pick(['#e8e0cc', '#6a1c22', '#2a3a5a']);
    const sheet = context.createLinearGradient(0, top, 0, height);
    sheet.addColorStop(0, lift(cloth, 0.1));
    sheet.addColorStop(1, shade(cloth, 0.6));
    context.fillStyle = sheet;
    context.fillRect(width * 0.06, top, width * 0.88, height * 0.07);
    fillPolygon(
        context,
        [
            [width * 0.06, top + height * 0.07],
            [width * 0.94, top + height * 0.07],
            [width * 0.9, height],
            [width * 0.1, height],
        ],
        sheet,
    );
    folds(context, random, cloth, [width * 0.1, width * 0.9], top + height * 0.08, height, 5);
    const plates = random.integer(2, 5);
    for (let plate = 0; plate < plates; plate++) {
        const x = width * (0.14 + (plate / plates) * 0.6) + random.range(-8, 8);
        fillEllipse(context, [x, top - 2], [width * 0.05, height * 0.015], '#d8d0bc');
        fillEllipse(context, [x, top - 4], [width * 0.035, height * 0.01], '#f0e8d4');
        if (random.chance(0.4))
            fillEllipse(
                context,
                [x, top - 8],
                [width * 0.02, height * 0.015],
                random.pick(['#c4301e', '#d9a52a', '#7a9a2c']),
            );
    }
    for (let vessel = 0; vessel < random.integer(1, 3); vessel++) {
        const x = width * random.range(0.65, 0.88);
        const body = context.createLinearGradient(x - 14, 0, x + 14, 0);
        body.addColorStop(0, lift('#6a7a6a', 0.3));
        body.addColorStop(1, shade('#3a4a3a', 0.5));
        fillEllipse(context, [x, top - height * 0.06], [14, height * 0.06], body);
        context.fillStyle = '#8a9a8a';
        context.fillRect(x - 4, top - height * 0.16, 8, height * 0.06);
    }
    const flame = width * random.range(0.5, 0.6);
    context.fillStyle = '#ece0bc';
    context.fillRect(flame - 6, top - height * 0.2, 12, height * 0.19);
    fillEllipse(context, [flame, top - height * 0.225], [6, 12], '#ffd070');
    glow(context, [flame, top - height * 0.225], width * 0.35, [255, 190, 90], 0.5);
    if (random.chance(0.7)) {
        context.fillStyle = '#4a3322';
        context.fillRect(width * 0.02, height * 0.42, 8, height * 0.55);
        context.fillRect(width * 0.02, height * 0.42, width * 0.1, 8);
        context.fillRect(width * 0.02, height * 0.64, width * 0.1, 8);
    }
    vignette(context, width, height, 0.55);
};

/** A gathering in a square: rows of figures in dark clothes, the far ones smaller and hazier, a church or arcade behind. */
export const paintCrowd: Painter = (context, random, width, height) => {
    const horizon = height * 0.5;
    context.fillStyle = vertical(context, horizon, [
        [0, random.pick(['#8a9ab0', '#b8a888', '#6a7684'])],
        [1, '#e8d8b8'],
    ]);
    context.fillRect(0, 0, width, horizon);
    const backdrop = random.pick(['church', 'arcade', 'houses'] as const);
    context.fillStyle = '#8a7a66';
    if (backdrop === 'church') {
        const x = width * random.range(0.3, 0.7);
        context.fillRect(x - width * 0.12, horizon - height * 0.36, width * 0.24, height * 0.36);
        fillPolygon(
            context,
            [
                [x - width * 0.14, horizon - height * 0.36],
                [x, horizon - height * 0.55],
                [x + width * 0.14, horizon - height * 0.36],
            ],
            '#6a5a4a',
        );
        context.fillStyle = '#2a201a';
        context.beginPath();
        context.arc(x, horizon - height * 0.12, width * 0.05, Math.PI, 0);
        context.fillRect(x - width * 0.05, horizon - height * 0.12, width * 0.1, height * 0.12);
        context.fill();
    } else {
        for (let bay = 0; bay < 9; bay++) {
            context.fillRect(width * (bay / 9), horizon - height * 0.25, width / 9 + 1, height * 0.25);
            context.fillStyle = '#2a201a';
            context.beginPath();
            context.arc(width * ((bay + 0.5) / 9), horizon - height * 0.1, width * 0.035, Math.PI, 0);
            context.fillRect(
                width * ((bay + 0.5) / 9) - width * 0.035,
                horizon - height * 0.1,
                width * 0.07,
                height * 0.1,
            );
            context.fill();
            context.fillStyle = backdrop === 'arcade' ? '#8a7a66' : random.pick(['#9a8a76', '#7a6a58']);
        }
    }
    context.fillStyle = vertical(context, height, [
        [0.5, '#8a7a62'],
        [1, '#3a3226'],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    const rows = 3;
    for (let row = 0; row < rows; row++) {
        const depth = row / (rows - 1);
        const count = random.integer(3, 5) + (rows - row);
        for (let person = 0; person < count; person++) {
            const x = width * ((person + random.range(0.1, 0.9)) / count);
            const tall = height * (0.26 + depth * 0.3);
            paintBody(context, random, x, horizon + height * (0.12 + depth * 0.36), tall, {
                skin: random.pick(['#d8b494', '#c49a7a']),
                cloth: random.pick(['#1c1a1e', '#2a2018', '#3a2a22', '#243040', '#5a2a24', '#d8d0bc']),
                sash: random.chance(0.2) ? '#8a2a22' : undefined,
                hair: random.pick(['#2a1c10', '#6a5a46', '#1a1410']),
                pose: random.pick(['stand', 'stand', 'lean', 'point'] as const),
                light: random.pick([-1, 1] as const),
                robe: random.range(0.7, 1),
                haze: (1 - depth) * 0.35,
            });
        }
    }
    vignette(context, width, height, 0.4);
};
