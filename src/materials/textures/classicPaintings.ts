import type { SeededRandom } from '../../shared/random';
import { paintBody, paintFace } from './paintingFigures';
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

/** A skull and ripe fruit on a dark table, a candle burnt low: the reminder that it all passes. */
export const paintVanitas: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#17110c'],
        [1, '#0a0705'],
    ]);
    context.fillRect(0, 0, width, height);
    const light = width * random.range(0.2, 0.4);
    glow(context, [light, height * 0.3], width * 0.7, [190, 140, 80], 0.5);
    const table = height * 0.72;
    context.fillStyle = vertical(context, height, [
        [0.72, '#3a2616'],
        [1, '#150d07'],
    ]);
    context.fillRect(0, table, width, height - table);
    // A cloth thrown over the table's edge.
    fillPolygon(
        context,
        [
            [width * 0.5, table],
            [width, table - height * 0.03],
            [width, height],
            [width * 0.58, height],
            [width * 0.62, table + height * 0.1],
        ],
        random.pick(['#5a1a1a', '#1f3a4a', '#3a4a22']),
    );
    const skullX = width * random.range(0.35, 0.5);
    const skull = width * 0.15;
    const bone = context.createRadialGradient(
        skullX - skull * 0.4,
        table - skull * 1.5,
        0,
        skullX,
        table - skull,
        skull * 1.4,
    );
    bone.addColorStop(0, '#f6ecd0');
    bone.addColorStop(0.5, '#cdbd96');
    bone.addColorStop(1, '#3a2c1c');
    // The jaw, set a little forward of the cranium and in its shade, with a row of teeth.
    const jaw = context.createLinearGradient(skullX - skull * 0.5, 0, skullX + skull * 0.5, 0);
    jaw.addColorStop(0, '#b8a880');
    jaw.addColorStop(1, '#4a3a28');
    fillPolygon(
        context,
        [
            [skullX - skull * 0.52, table - skull * 0.42],
            [skullX + skull * 0.52, table - skull * 0.42],
            [skullX + skull * 0.42, table + 2],
            [skullX + skull * 0.1, table + skull * 0.04],
            [skullX - skull * 0.3, table + 2],
        ],
        jaw,
    );
    fillEllipse(context, [skullX, table - skull * 1.02], [skull * 0.92, skull * 1.02], bone);
    fillEllipse(
        context,
        [skullX - skull * 0.3, table - skull * 1.35],
        [skull * 0.35, skull * 0.3],
        'rgba(255, 248, 225, 0.35)',
    );
    for (const side of [-1, 1]) {
        fillEllipse(
            context,
            [skullX + side * skull * 0.38, table - skull * 0.9],
            [skull * 0.24, skull * 0.27],
            '#0b0805',
        );
        fillEllipse(
            context,
            [skullX + side * skull * 0.62, table - skull * 0.62],
            [skull * 0.13, skull * 0.16],
            'rgba(60, 44, 26, 0.55)',
        );
    }
    fillPolygon(
        context,
        [
            [skullX, table - skull * 0.72],
            [skullX - skull * 0.1, table - skull * 0.42],
            [skullX + skull * 0.1, table - skull * 0.42],
        ],
        '#1a120a',
    );
    context.fillStyle = '#e8dcb8';
    for (let tooth = -4; tooth <= 4; tooth++)
        context.fillRect(skullX + tooth * skull * 0.095 - 2, table - skull * 0.4, skull * 0.08, skull * 0.16);
    context.fillStyle = 'rgba(30, 20, 10, 0.6)';
    for (let tooth = -4; tooth <= 4; tooth++)
        context.fillRect(skullX + tooth * skull * 0.095 + skull * 0.05, table - skull * 0.4, 1.2, skull * 0.16);
    const fruits = ['#c4301e', '#d9a52a', '#7a9a2c', '#7a2a5c'];
    for (let fruit = 0; fruit < random.integer(3, 5); fruit++) {
        const radius = width * random.range(0.035, 0.06);
        const x = skullX + (random.chance(0.5) ? 1 : -1) * skull * random.range(1.2, 2.8) + random.range(-8, 8);
        const colour = random.pick(fruits);
        const shine = context.createRadialGradient(
            x - radius * 0.35,
            table - radius * 1.3,
            0,
            x,
            table - radius,
            radius * 1.2,
        );
        shine.addColorStop(0, '#fff2d0');
        shine.addColorStop(0.25, colour);
        shine.addColorStop(1, '#0c0705');
        fillEllipse(context, [x, table - radius * 0.8 + random.range(0, 6)], [radius, radius * 0.92], shine);
    }
    const candle = width * random.range(0.72, 0.84);
    context.fillStyle = '#e4d6b0';
    context.fillRect(candle - 7, table - height * 0.2, 14, height * 0.2);
    fillEllipse(context, [candle, table - height * 0.225], [5, 11], '#ffd070');
    glow(context, [candle, table - height * 0.225], width * 0.22, [255, 190, 90], 0.45);
    vignette(context, width, height, 0.6);
};

const waveBand = (
    context: Canvas2D,
    random: SeededRandom,
    width: number,
    top: number,
    amplitude: number,
    fill: string | CanvasGradient,
    bottom: number,
) => {
    const [phase, length] = [random.range(0, 6), random.range(60, 140)];
    context.fillStyle = fill;
    context.beginPath();
    context.moveTo(0, bottom);
    for (let x = 0; x <= width; x += 6)
        context.lineTo(
            x,
            top +
                Math.sin(x / length + phase) * amplitude +
                Math.sin(x / (length * 0.37) + phase * 2) * amplitude * 0.4,
        );
    context.lineTo(width, bottom);
    context.fill();
};

/** A ship heeled over on a heaving sea under a sky that is breaking open at the horizon. */
export const paintSeaStorm: Painter = (context, random, width, height) => {
    const horizon = height * random.range(0.4, 0.5);
    context.fillStyle = vertical(context, horizon + 4, [
        [0, '#1b2428'],
        [0.55, '#4d5a58'],
        [1, random.pick(['#d6bf8c', '#c9c4a8'])],
    ]);
    context.fillRect(0, 0, width, horizon + 4);
    for (let cloud = 0; cloud < 9; cloud++)
        fillEllipse(
            context,
            [random.range(0, width), random.range(0, horizon * 0.8)],
            [random.range(width * 0.1, width * 0.3), random.range(8, 26)],
            `rgba(20, 28, 32, ${random.range(0.25, 0.5)})`,
        );
    const sea = vertical(context, height, [
        [0.4, '#33474a'],
        [1, '#0e1a1d'],
    ]);
    context.fillStyle = sea;
    context.fillRect(0, horizon, width, height - horizon);
    const bands = 7;
    for (let band = 0; band < bands; band++) {
        const t = band / bands;
        waveBand(
            context,
            random,
            width,
            horizon + (height - horizon) * (t * 0.9 + 0.04),
            4 + t * 18,
            `rgba(${20 + t * 10}, ${44 + t * 18}, ${48 + t * 14}, 0.85)`,
            height,
        );
        context.strokeStyle = `rgba(230, 236, 226, ${0.2 + t * 0.35})`;
        context.lineWidth = 1 + t * 2.5;
        for (let crest = 0; crest < 6; crest++) {
            const x = random.range(0, width);
            const y = horizon + (height - horizon) * (t * 0.9 + 0.04) - 2;
            context.beginPath();
            context.moveTo(x, y);
            context.quadraticCurveTo(x + 12 + t * 20, y - 6 - t * 10, x + 28 + t * 40, y + 1);
            context.stroke();
        }
    }
    const ships = random.integer(1, 3);
    for (let ship = 0; ship < ships; ship++) {
        const big = ship === 0;
        const [x, y, size, heel] = [
            width * (big ? random.range(0.3, 0.7) : random.range(0.1, 0.9)),
            height * (big ? random.range(0.62, 0.72) : random.range(0.5, 0.56)),
            height * (big ? random.range(0.3, 0.4) : random.range(0.1, 0.15)),
            random.range(-0.25, 0.25),
        ];
        context.save();
        context.translate(x, y);
        context.rotate(heel);
        fillPolygon(
            context,
            [
                [-size * 0.55, -size * 0.06],
                [size * 0.55, -size * 0.1],
                [size * 0.38, size * 0.09],
                [-size * 0.4, size * 0.09],
            ],
            '#1a1008',
        );
        for (const [mast, sail] of [
            [-0.25, 0.55],
            [0.05, 0.7],
            [0.3, 0.45],
        ] as const) {
            context.fillStyle = '#2a1c10';
            context.fillRect(size * mast - 1.5, -size * sail - size * 0.05, 3, size * sail);
            const bulge = random.range(0.04, 0.09) * size;
            context.beginPath();
            context.moveTo(size * mast - size * 0.16, -size * sail + size * 0.05);
            context.quadraticCurveTo(
                size * mast,
                -size * sail * 0.5 + bulge,
                size * mast + size * 0.16,
                -size * sail + size * 0.05,
            );
            context.lineTo(size * mast + size * 0.18, -size * 0.1);
            context.lineTo(size * mast - size * 0.18, -size * 0.1);
            context.closePath();
            const sailCloth = context.createLinearGradient(size * (mast - 0.18), 0, size * (mast + 0.18), 0);
            sailCloth.addColorStop(0, '#e4dcc0');
            sailCloth.addColorStop(1, '#8a8470');
            context.fillStyle = sailCloth;
            context.fill();
        }
        context.restore();
    }
    vignette(context, width, height, 0.45);
};

const _fleshTones = ['#e8c9a8', '#d9b08a', '#efd5b6'] as const;

/** A shepherd's country in warm light: ruined arches on a rise, dark trees, sheep and tiny figures. */
export const paintPastoral: Painter = (context, random, width, height) => {
    const [high, low] = random.pick([
        ['#7a9ab4', '#f4c880'],
        ['#6a7a88', '#c8c4a8'],
        ['#8a6a8a', '#f0b890'],
    ] as const);
    context.fillStyle = vertical(context, height * 0.6, [
        [0, high],
        [0.8, '#f0d8a0'],
        [1, low],
    ]);
    context.fillRect(0, 0, width, height);
    for (const [colour, base, rise] of [
        ['#8aa0a8', 0.5, 0.08],
        ['#6a8a6e', 0.58, 0.07],
    ] as const) {
        context.fillStyle = colour;
        context.beginPath();
        context.moveTo(0, height);
        for (let x = 0; x <= width; x += 10)
            context.lineTo(
                x,
                height * base - Math.sin(x / 70 + random.range(0, 0.2)) * height * rise - Math.sin(x / 31) * 3,
            );
        context.lineTo(width, height);
        context.fill();
    }
    const foreground = vertical(context, height, [
        [0.65, '#56693a'],
        [1, '#1c2412'],
    ]);
    context.fillStyle = foreground;
    context.beginPath();
    context.moveTo(0, height);
    context.lineTo(0, height * 0.72);
    context.quadraticCurveTo(width * 0.5, height * 0.6, width, height * 0.74);
    context.lineTo(width, height);
    context.fill();
    // The ruin: two arches and a broken column.
    const ruin = width * random.range(0.5, 0.7);
    context.fillStyle = '#b6a47c';
    context.fillRect(ruin, height * 0.46, width * 0.24, height * 0.2);
    context.fillStyle = '#3a4a2a';
    for (const offset of [0.025, 0.13]) {
        context.beginPath();
        context.moveTo(ruin + width * offset, height * 0.66);
        context.lineTo(ruin + width * offset, height * 0.54);
        context.arc(ruin + width * (offset + 0.04), height * 0.54, width * 0.04, Math.PI, 0);
        context.lineTo(ruin + width * (offset + 0.08), height * 0.66);
        context.fill();
    }
    context.fillStyle = '#c4b28a';
    context.fillRect(ruin - width * 0.06, height * 0.56, 11, height * 0.12);
    // Trees at the left, their crowns in layers of dusk green.
    const tree = width * (random.chance(0.5) ? random.range(0.08, 0.22) : random.range(0.78, 0.92));
    context.fillStyle = '#2a1e12';
    context.fillRect(tree - 4, height * 0.5, 8, height * 0.25);
    for (const [dx, dy, r] of [
        [0, 0.4, 0.09],
        [-0.05, 0.46, 0.07],
        [0.06, 0.45, 0.07],
        [0, 0.34, 0.06],
    ] as const)
        fillEllipse(
            context,
            [tree + dx * width, height * dy],
            [width * r, width * r * 0.8],
            random.pick(['#22351a', '#2c4220', '#1a2a14']),
        );
    for (let sheep = 0; sheep < random.integer(4, 8); sheep++) {
        const [x, y] = [width * random.range(0.1, 0.55), height * random.range(0.74, 0.9)];
        fillEllipse(context, [x, y], [7, 5], '#efe8d8');
        fillEllipse(context, [x + 6, y - 1], [3, 2.5], '#2a2218');
    }
    for (let person = 0; person < random.integer(1, 3); person++)
        paintBody(
            context,
            random,
            width * random.range(0.25, 0.6),
            height * random.range(0.8, 0.92),
            height * random.range(0.12, 0.18),
            {
                skin: '#c8a080',
                cloth: random.pick(['#8a2a24', '#2a3a5a', '#c8bca4', '#5a4a2a']),
                pose: random.pick(['stand', 'lean', 'point'] as const),
                light: 1,
                robe: 0.9,
            },
        );
    glow(context, [width * 0.8, height * 0.28], width * 0.5, [255, 220, 150], 0.4);
    vignette(context, width, height, 0.4);
};

/** Huddled bodies in a darkness the colour of old soot, pale smudges for faces, one turned to look. */
export const paintBlackFigures: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#0a0907'],
        [1, '#16110c'],
    ]);
    context.fillRect(0, 0, width, height);
    const huddle = width * random.range(0.35, 0.65);
    glow(context, [huddle, height * 0.45], width * 0.5, [190, 150, 100], 0.35);
    const people = random.integer(4, 7);
    for (let person = 0; person < people; person++) {
        const x = huddle + random.range(-0.3, 0.3) * width;
        const y = height * random.range(0.55, 0.95);
        const size = height * random.range(0.25, 0.4);
        const mass = context.createRadialGradient(x - size * 0.2, y - size * 0.6, 1, x, y, size);
        mass.addColorStop(0, random.pick(['#4a3a2a', '#3a3028']));
        mass.addColorStop(1, '#0c0907');
        context.fillStyle = mass;
        blobPath(context, random, [x, y], [size * 0.55, size * 0.8], 0.22);
        context.fill();
        if (person < 3 || random.chance(0.3))
            paintFace(context, [x, y - size * 0.66], size * 0.28, {
                skin: random.pick(['#d8b890', '#c8a078']),
                light: x < huddle ? 1 : -1,
                age: random.range(0.2, 1),
                hair: '#1a140e',
                cap: random.chance(0.4) ? '#16110c' : undefined,
            });
        else fillEllipse(context, [x, y - size * 0.66], [size * 0.06, size * 0.08], 'rgba(120, 100, 76, 0.35)');
    }
    vignette(context, width, height, 0.55);
};

const bareTree = (
    context: Canvas2D,
    random: SeededRandom,
    x: number,
    y: number,
    length: number,
    angle: number,
    depth: number,
) => {
    if (depth === 0 || length < 3) return;
    const [nx, ny] = [x + Math.sin(angle) * length, y - Math.cos(angle) * length];
    context.lineWidth = depth * 0.9;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(nx, ny);
    context.stroke();
    const branches = random.integer(2, 3);
    for (let branch = 0; branch < branches; branch++)
        bareTree(
            context,
            random,
            nx,
            ny,
            length * random.range(0.62, 0.78),
            angle + random.range(-0.7, 0.7),
            depth - 1,
        );
};

/** A frozen canal under a flat pale sky, steep roofs and a church spire at its end, skaters and bare trees. */
export const paintWinterSkaters: Painter = (context, random, width, height) => {
    const horizon = height * 0.42;
    context.fillStyle = vertical(context, horizon, [
        [0, '#b4b8b0'],
        [1, '#e8dcc0'],
    ]);
    context.fillRect(0, 0, width, horizon);
    context.fillStyle = vertical(context, height, [
        [0.42, '#c8c6b8'],
        [1, '#8a8e88'],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    const roofs = random.integer(7, 11);
    for (let roof = 0; roof < roofs; roof++) {
        const x = (roof / roofs) * width + random.range(-6, 6);
        const w = width / roofs + 4;
        const h = height * random.range(0.07, 0.14);
        context.fillStyle = random.pick(['#5a4a3a', '#6a5a46', '#4a3e34']);
        context.fillRect(x, horizon - h, w, h);
        fillPolygon(
            context,
            [
                [x - 3, horizon - h],
                [x + w / 2, horizon - h - height * 0.06],
                [x + w + 3, horizon - h],
            ],
            '#e8e4da',
        );
        fillPolygon(
            context,
            [
                [x + 3, horizon - h],
                [x + w / 2, horizon - h - height * 0.05],
                [x + w - 3, horizon - h],
            ],
            '#5a3a2a',
        );
    }
    const spire = width * random.range(0.55, 0.8);
    context.fillStyle = '#4a4036';
    context.fillRect(spire, horizon - height * 0.28, width * 0.035, height * 0.28);
    fillPolygon(
        context,
        [
            [spire - 2, horizon - height * 0.28],
            [spire + width * 0.0175, horizon - height * 0.42],
            [spire + width * 0.037, horizon - height * 0.28],
        ],
        '#3a322a',
    );
    context.strokeStyle = '#2a2018';
    context.lineCap = 'round';
    bareTree(context, random, width * random.range(0.08, 0.2), height * 0.9, height * 0.2, random.range(-0.2, 0.2), 6);
    bareTree(
        context,
        random,
        width * random.range(0.8, 0.92),
        height * 0.82,
        height * 0.14,
        random.range(-0.2, 0.2),
        5,
    );
    for (let skater = 0; skater < random.integer(14, 22); skater++) {
        const depth = random.range(0, 1);
        const y = horizon + height * (0.04 + depth * 0.5);
        const size = height * (0.025 + depth * 0.07);
        const x = random.range(width * 0.1, width * 0.9);
        context.fillStyle = random.pick(['#1a1612', '#3a2418', '#1c2a3a', '#6a2a1a']);
        context.fillRect(x - size * 0.15, y - size, size * 0.3, size);
        fillEllipse(context, [x, y - size * 1.12], [size * 0.14, size * 0.16], '#2a2018');
        context.fillStyle = 'rgba(60, 60, 60, 0.25)';
        context.fillRect(x - size * 0.4, y, size * 0.8, 1.5);
    }
    vignette(context, width, height, 0.25);
};

/** A city asleep under the moon: black roofs, a few lit windows, a river carrying the lamps off. */
export const paintNightCity: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#070b1c'],
        [0.5, '#1c2a4a'],
        [0.62, '#3a4560'],
        [1, '#080a14'],
    ]);
    context.fillRect(0, 0, width, height);
    const moon: Point = [width * random.range(0.15, 0.85), height * random.range(0.1, 0.24)];
    glow(context, moon, width * 0.3, [200, 210, 240], 0.35);
    fillEllipse(context, moon, [width * 0.035, width * 0.035], '#eef0e4');
    context.fillStyle = '#e8ecff';
    for (let star = 0; star < 30; star++)
        context.fillRect(random.range(0, width), random.range(0, height * 0.4), 1.5, 1.5);
    const shore = height * 0.7;
    const lamps: number[] = [];
    let x = -10;
    while (x < width) {
        const w = random.range(width * 0.05, width * 0.12);
        const h = random.range(height * 0.1, height * 0.36);
        context.fillStyle = random.pick(['#0a0c14', '#0e1018', '#12141c']);
        context.fillRect(x, shore - h, w, h);
        if (random.chance(0.3))
            fillPolygon(
                context,
                [
                    [x, shore - h],
                    [x + w / 2, shore - h - w * 0.5],
                    [x + w, shore - h],
                ],
                '#0a0c14',
            );
        for (let row = 0; row < h / 14; row++)
            for (let column = 0; column < w / 12; column++) {
                if (!random.chance(0.32)) continue;
                context.fillStyle = random.pick(['#ffd78a', '#ffc870', '#f4e6b4']);
                context.fillRect(x + 4 + column * 12, shore - h + 6 + row * 14, 5, 7);
                if (random.chance(0.15)) lamps.push(x + 6 + column * 12);
            }
        x += w + 1;
    }
    context.fillStyle = vertical(context, height, [
        [0.7, '#1c2640'],
        [1, '#05060c'],
    ]);
    context.fillRect(0, shore, width, height - shore);
    for (const lamp of lamps) {
        context.fillStyle = 'rgba(255, 210, 130, 0.35)';
        context.fillRect(lamp, shore + 2, 2, random.range(10, height * 0.2));
    }
    fillEllipse(
        context,
        [moon[0], shore + (height - shore) * 0.4],
        [width * 0.01, height * 0.12],
        'rgba(220, 230, 255, 0.25)',
    );
    vignette(context, width, height, 0.4);
};
