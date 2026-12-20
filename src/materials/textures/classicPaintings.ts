import type { SeededRandom } from '../../shared/random';
import {
    blobPath,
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
        skullX - skull * 0.3,
        table - skull * 1.3,
        0,
        skullX,
        table - skull,
        skull * 1.3,
    );
    bone.addColorStop(0, '#f1e6c8');
    bone.addColorStop(1, '#6b5a3a');
    fillEllipse(context, [skullX, table - skull * 0.95], [skull * 0.9, skull], bone);
    fillPolygon(
        context,
        [
            [skullX - skull * 0.55, table - skull * 0.2],
            [skullX + skull * 0.55, table - skull * 0.2],
            [skullX + skull * 0.4, table + 2],
            [skullX - skull * 0.4, table + 2],
        ],
        bone,
    );
    for (const side of [-1, 1])
        fillEllipse(
            context,
            [skullX + side * skull * 0.38, table - skull * 0.9],
            [skull * 0.22, skull * 0.26],
            '#0b0805',
        );
    fillPolygon(
        context,
        [
            [skullX, table - skull * 0.7],
            [skullX - skull * 0.08, table - skull * 0.45],
            [skullX + skull * 0.08, table - skull * 0.45],
        ],
        '#1a120a',
    );
    context.fillStyle = '#2a1e12';
    for (let tooth = -3; tooth <= 3; tooth++)
        context.fillRect(skullX + tooth * skull * 0.1 - 1, table - skull * 0.28, 2, skull * 0.2);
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
    const [x, y, size, heel] = [
        width * random.range(0.35, 0.65),
        height * 0.66,
        height * 0.32,
        random.range(-0.2, 0.2),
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
    context.fillStyle = '#d8cfae';
    for (const [mast, sail] of [
        [-0.25, 0.55],
        [0.05, 0.7],
        [0.3, 0.45],
    ] as const) {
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
        context.fillStyle = '#cfc4a0';
        context.fill();
        context.fillStyle = '#d8cfae';
    }
    context.restore();
    vignette(context, width, height, 0.45);
};

const fleshTones = ['#e8c9a8', '#d9b08a', '#efd5b6'] as const;

/** A group of bodies and billowing cloth on a hillside under a bruised sky: gods, or people playing at them. */
export const paintMythology: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, random.pick(['#43506a', '#5a4a52'])],
        [0.5, '#d29a62'],
        [0.7, '#4c4a2a'],
        [1, '#1f1f12'],
    ]);
    context.fillRect(0, 0, width, height);
    for (let cloud = 0; cloud < 6; cloud++)
        fillEllipse(
            context,
            [random.range(0, width), random.range(0, height * 0.45)],
            [random.range(40, 130), random.range(10, 28)],
            'rgba(240, 214, 170, 0.22)',
        );
    // A temple on the rise behind.
    const temple = width * random.range(0.1, 0.8);
    context.fillStyle = '#a89878';
    context.fillRect(temple, height * 0.4, width * 0.16, height * 0.04);
    for (let column = 0; column < 4; column++)
        context.fillRect(temple + column * width * 0.045 + 3, height * 0.44, 5, height * 0.14);
    fillPolygon(
        context,
        [
            [temple - 4, height * 0.4],
            [temple + width * 0.08, height * 0.34],
            [temple + width * 0.2, height * 0.4],
        ],
        '#948564',
    );
    const ground = height * 0.88;
    const count = random.integer(3, 5);
    const cloths = ['#a8261c', '#2c4a8a', '#c9a23a', '#4a7a4a', '#d8d0c0'];
    for (let member = 0; member < count; member++) {
        const x = width * (0.18 + (member / (count - 1 || 1)) * 0.64) + random.range(-14, 14);
        const tall = height * random.range(0.5, 0.68);
        const foot = ground + random.range(-0.04, 0.05) * height;
        const skin = random.pick(fleshTones);
        const lean = random.range(-0.12, 0.12);
        figure(
            context,
            x,
            foot,
            tall,
            { skin, cloth: skin, hair: random.pick(['#3a2412', '#7a5a2a', '#1a1208']) },
            lean,
        );
        // A cloth swept across the hips and over an arm.
        const cloth = random.pick(cloths);
        fillPolygon(
            context,
            [
                [x - tall * 0.15, foot - tall * 0.5],
                [x + tall * 0.17, foot - tall * 0.58],
                [x + tall * 0.3 * (random.chance(0.5) ? 1 : -1), foot - tall * 0.2],
                [x - tall * 0.12, foot],
            ],
            cloth,
        );
        context.strokeStyle = skin;
        context.lineCap = 'round';
        context.lineWidth = tall * 0.04;
        context.beginPath();
        context.moveTo(x + tall * 0.1, foot - tall * 0.74);
        context.lineTo(x + tall * random.range(0.2, 0.34), foot - tall * random.range(0.9, 1.05));
        context.stroke();
    }
    vignette(context, width, height, 0.5);
};

/** Black-clad sitters in ruffs about a table in a dark hall, each face a pale lamp. */
export const paintCourtGroup: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#0f0d0b'],
        [1, '#1b1612'],
    ]);
    context.fillRect(0, 0, width, height);
    // Hangings on the back wall and one tall window.
    context.fillStyle = '#2a1414';
    context.fillRect(width * 0.04, 0, width * 0.14, height * 0.6);
    context.fillStyle = '#26323a';
    context.fillRect(width * 0.78, height * 0.08, width * 0.1, height * 0.36);
    const count = random.integer(5, 7);
    for (let sitter = 0; sitter < count; sitter++) {
        const x = width * (0.12 + (sitter / (count - 1)) * 0.76) + random.range(-8, 8);
        const tall = height * random.range(0.52, 0.64);
        const foot = height * (0.98 + (sitter % 2) * 0.04);
        const head = tall * 0.075;
        const neck = foot - tall * 0.8;
        fillPolygon(
            context,
            [
                [x - tall * 0.15, neck],
                [x + tall * 0.15, neck],
                [x + tall * 0.2, foot],
                [x - tall * 0.2, foot],
            ],
            random.pick(['#0c0c0e', '#14110f', '#1a1218']),
        );
        fillEllipse(context, [x, neck], [head * 1.7, head * 0.9], '#e8e0d0');
        const face = context.createRadialGradient(x - head * 0.3, neck - head * 1.2, 0, x, neck - head, head * 1.4);
        face.addColorStop(0, '#f2d8b8');
        face.addColorStop(1, '#8a6a4a');
        fillEllipse(context, [x, neck - head * 1.1], [head * 0.95, head * 1.15], face);
        fillEllipse(context, [x, neck - head * 2.1], [head, head * 0.5], random.pick(['#14100c', '#0c0c0e']));
    }
    context.fillStyle = '#4a1818';
    context.fillRect(0, height * 0.86, width, height * 0.14);
    context.fillStyle = 'rgba(232, 224, 208, 0.7)';
    for (let paper = 0; paper < 3; paper++)
        context.fillRect(width * random.range(0.2, 0.7), height * 0.88, width * 0.06, height * 0.03);
    vignette(context, width, height, 0.65);
};

/** A saint on a gold ground under a pointed arch, a halo behind the head, a robe of one deep colour. */
export const paintGoldPanel: Painter = (context, random, width, height) => {
    context.fillStyle = '#3a2410';
    context.fillRect(0, 0, width, height);
    const arch = (inset: number, colour: string | CanvasGradient) => {
        context.fillStyle = colour;
        context.beginPath();
        context.moveTo(inset, height - inset);
        context.lineTo(inset, height * 0.3);
        context.quadraticCurveTo(inset, inset, width / 2, inset);
        context.quadraticCurveTo(width - inset, inset, width - inset, height * 0.3);
        context.lineTo(width - inset, height - inset);
        context.fill();
    };
    const leaf = context.createLinearGradient(0, 0, width, height);
    leaf.addColorStop(0, '#d8aa44');
    leaf.addColorStop(0.5, '#f0cc6a');
    leaf.addColorStop(1, '#b8862c');
    arch(width * 0.04, leaf);
    context.strokeStyle = '#7a4a1a';
    context.lineWidth = 3;
    for (let dot = 0; dot < 46; dot++) {
        const angle = Math.PI + (dot / 45) * Math.PI;
        context.beginPath();
        context.arc(
            width / 2 + Math.cos(angle) * width * 0.4,
            height * 0.3 + Math.sin(angle) * height * 0.24,
            1.5,
            0,
            Math.PI * 2,
        );
        context.stroke();
    }
    const x = width / 2;
    const robe = random.pick(['#1f3a7a', '#7a1a1a', '#2a5a3a']);
    fillEllipse(context, [x, height * 0.24], [width * 0.19, width * 0.19], '#c89a34');
    context.strokeStyle = '#6a4210';
    context.lineWidth = 2.5;
    context.beginPath();
    context.arc(x, height * 0.24, width * 0.19, 0, Math.PI * 2);
    context.stroke();
    fillPolygon(
        context,
        [
            [x - width * 0.14, height * 0.38],
            [x + width * 0.14, height * 0.38],
            [x + width * 0.3, height * 0.95],
            [x - width * 0.3, height * 0.95],
        ],
        robe,
    );
    fillPolygon(
        context,
        [
            [x - width * 0.14, height * 0.38],
            [x, height * 0.5],
            [x + width * 0.14, height * 0.38],
            [x + width * 0.04, height * 0.95],
            [x - width * 0.04, height * 0.95],
        ],
        random.pick(['#8a2a2a', '#d8c070']),
    );
    const face = context.createRadialGradient(x - 6, height * 0.2, 0, x, height * 0.24, width * 0.1);
    face.addColorStop(0, '#e8cca0');
    face.addColorStop(1, '#a07848');
    fillEllipse(context, [x, height * 0.245], [width * 0.07, width * 0.095], face);
    context.fillStyle = '#4a2a14';
    for (const side of [-1, 1]) fillEllipse(context, [x + side * width * 0.028, height * 0.235], [4, 2.5], '#4a2a14');
    context.fillRect(x - 1, height * 0.25, 2, height * 0.035);
    const child = x + width * random.pick([-0.2, 0.2]);
    fillEllipse(context, [child, height * 0.6], [width * 0.065, width * 0.065], '#c89a34');
    fillEllipse(context, [child, height * 0.605], [width * 0.04, width * 0.05], '#e0c096');
    fillPolygon(
        context,
        [
            [child - width * 0.05, height * 0.66],
            [child + width * 0.05, height * 0.66],
            [child + width * 0.07, height * 0.82],
            [child - width * 0.07, height * 0.82],
        ],
        '#e8e0cc',
    );
    context.fillStyle = 'rgba(40, 20, 6, 0.4)';
    for (let crack = 0; crack < 20; crack++)
        context.fillRect(random.range(0, width), random.range(0, height), random.range(8, 40), 1);
};

/** A shepherd's country in warm light: ruined arches on a rise, dark trees, sheep and tiny figures. */
export const paintPastoral: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height * 0.6, [
        [0, '#7a9ab4'],
        [0.8, '#f0d8a0'],
        [1, '#f4c880'],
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
    const tree = width * random.range(0.08, 0.22);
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
    silhouette(context, width * random.range(0.3, 0.45), height * 0.86, height * 0.1, '#3a2418');
    glow(context, [width * 0.8, height * 0.28], width * 0.5, [255, 220, 150], 0.4);
    vignette(context, width, height, 0.4);
};

/** A cavalry clash under smoke: horses rearing, lances raked across the sky, a flag still up. */
export const paintBattle: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#4a4a52'],
        [0.5, '#c28a52'],
        [0.62, '#3a3220'],
        [1, '#17120c'],
    ]);
    context.fillRect(0, 0, width, height);
    for (let smoke = 0; smoke < 12; smoke++)
        fillEllipse(
            context,
            [random.range(0, width), random.range(height * 0.2, height * 0.6)],
            [random.range(30, 100), random.range(12, 30)],
            `rgba(60, 54, 56, ${random.range(0.25, 0.5)})`,
        );
    context.strokeStyle = '#1c1812';
    context.lineWidth = 2;
    for (let lance = 0; lance < 16; lance++) {
        const x = random.range(0, width);
        const tilt = random.range(-0.5, 0.5);
        context.beginPath();
        context.moveTo(x, height * 0.65);
        context.lineTo(x + tilt * height * 0.6, height * 0.65 - height * 0.5);
        context.stroke();
    }
    context.fillStyle = '#9a1c1c';
    const flag = width * random.range(0.2, 0.8);
    context.fillRect(flag, height * 0.1, 2, height * 0.5);
    fillPolygon(
        context,
        [
            [flag, height * 0.1],
            [flag + width * 0.09, height * 0.14],
            [flag, height * 0.2],
        ],
        '#a22a22',
    );
    const horses = random.integer(5, 9);
    const coats = ['#e4dcc8', '#4a2e1a', '#2a2018', '#8a5a34', '#b8b0a0'];
    for (let horse = 0; horse < horses; horse++) {
        const depth = random.range(0, 1);
        const size = height * (0.14 + depth * 0.22);
        const x = random.range(width * 0.08, width * 0.92);
        const foot = height * (0.7 + depth * 0.25);
        const coat = random.pick(coats);
        const rear = random.chance(0.4) ? -0.35 : 0;
        context.save();
        context.translate(x, foot);
        context.rotate(rear);
        fillEllipse(context, [0, -size * 0.6], [size * 0.55, size * 0.22], coat);
        fillPolygon(
            context,
            [
                [size * 0.35, -size * 0.7],
                [size * 0.62, -size * 1.05],
                [size * 0.78, -size * 0.98],
                [size * 0.55, -size * 0.55],
            ],
            coat,
        );
        context.strokeStyle = coat;
        context.lineWidth = size * 0.07;
        for (const leg of [-0.4, -0.25, 0.3, 0.45]) {
            context.beginPath();
            context.moveTo(size * leg, -size * 0.5);
            context.lineTo(size * (leg + random.range(-0.15, 0.2)), 0);
            context.stroke();
        }
        silhouette(
            context,
            size * 0.05,
            -size * 0.65,
            size * 0.6,
            random.pick(['#1a1816', '#5a1a1a', '#2a3a5a', '#7a6a4a']),
        );
        context.restore();
    }
    glow(context, [width * 0.5, height * 0.55], width * 0.5, [255, 170, 90], 0.3);
    vignette(context, width, height, 0.55);
};

/** Huddled bodies in a darkness the colour of old soot, pale smudges for faces, one turned to look. */
export const paintBlackFigures: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#0a0907'],
        [1, '#16110c'],
    ]);
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#1a1612';
    context.fillRect(0, height * 0.72, width, height * 0.28);
    for (let body = 0; body < random.integer(4, 6); body++) {
        const x = width * random.range(0.12, 0.88);
        const y = height * random.range(0.48, 0.8);
        const size = height * random.range(0.2, 0.34);
        context.fillStyle = random.pick(['#2a2118', '#201a14', '#2c2620', '#1c1a1a']);
        blobPath(context, random, [x, y], [size * 0.6, size * 0.8], 0.25);
        context.fill();
        const smudge = context.createRadialGradient(x, y - size * 0.62, 0, x, y - size * 0.62, size * 0.2);
        smudge.addColorStop(0, `rgba(190, 170, 130, ${random.range(0.55, 0.9)})`);
        smudge.addColorStop(1, 'rgba(190, 170, 130, 0)');
        context.fillStyle = smudge;
        context.fillRect(x - size * 0.2, y - size * 0.85, size * 0.4, size * 0.4);
        context.fillStyle = '#080605';
        for (const side of [-1, 1])
            fillEllipse(context, [x + side * size * 0.06, y - size * 0.64], [size * 0.025, size * 0.04], '#080605');
        fillEllipse(context, [x, y - size * 0.55], [size * 0.04, size * 0.025], '#0a0807');
    }
    glow(context, [width * random.range(0.2, 0.8), height * 0.3], width * 0.4, [120, 100, 70], 0.2);
    vignette(context, width, height, 0.5);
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

/** A crowded history canvas under dark varnish: a rearing white horse, reds, bare flesh and wind-torn cloth, a sky split by light. */
export const paintBaroque: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#1a2420'],
        [0.4, random.pick(['#7a5a3a', '#5a6a58', '#8a5a44'])],
        [0.65, '#2a2418'],
        [1, '#0e0c08'],
    ]);
    context.fillRect(0, 0, width, height);
    for (let cloud = 0; cloud < 10; cloud++)
        fillEllipse(
            context,
            [random.range(0, width), random.range(0, height * 0.45)],
            [random.range(40, 140), random.range(10, 30)],
            `rgba(${random.pick(['240, 200, 150', '60, 50, 40'])}, ${random.range(0.2, 0.4)})`,
            random.range(-0.3, 0.3),
        );
    glow(context, [width * random.range(0.3, 0.7), height * 0.3], width * 0.5, [255, 210, 150], 0.35);
    const cloths = ['#a81e1a', '#8a1414', '#2a4a8a', '#c8a040', '#2a5a3a', '#d8d0c0'];
    const bodies = random.integer(9, 13);
    for (let body = 0; body < bodies; body++) {
        const depth = random.range(0, 1);
        const tall = height * (0.34 + depth * 0.4);
        const x = width * random.range(0.08, 0.92);
        const foot = height * (0.7 + depth * 0.3);
        const skin = random.pick(['#e8c4a0', '#d4a47c', '#f0d4b4', '#b88a64']);
        const dark = 1 - depth * 0.4;
        const swirl = random.pick(cloths);
        fillPolygon(
            context,
            [
                [x - tall * 0.18, foot - tall * 0.55],
                [x + tall * 0.2, foot - tall * 0.7],
                [
                    x + tall * random.range(0.25, 0.45) * (random.chance(0.5) ? 1 : -1),
                    foot - tall * random.range(0.1, 0.4),
                ],
                [x, foot],
            ],
            swirl,
        );
        figure(
            context,
            x,
            foot,
            tall,
            { skin, cloth: random.chance(0.5) ? skin : swirl, hair: random.pick(['#2a1a0e', '#6a4a22', '#c8a050']) },
            random.range(-0.15, 0.15),
        );
        context.fillStyle = `rgba(10, 8, 4, ${(1 - dark) * 0.7})`;
        context.fillRect(x - tall * 0.2, foot - tall, tall * 0.4, tall);
    }
    const horse = width * random.range(0.2, 0.4);
    const size = height * 0.42;
    context.save();
    context.translate(horse, height * 0.78);
    context.rotate(-0.4);
    fillEllipse(context, [0, -size * 0.5], [size * 0.6, size * 0.25], '#ece4d4');
    fillPolygon(
        context,
        [
            [size * 0.4, -size * 0.6],
            [size * 0.62, -size * 1.0],
            [size * 0.8, -size * 0.95],
            [size * 0.55, -size * 0.45],
        ],
        '#ece4d4',
    );
    context.strokeStyle = '#ece4d4';
    context.lineWidth = size * 0.07;
    for (const leg of [-0.45, -0.3, 0.3, 0.5]) {
        context.beginPath();
        context.moveTo(size * leg, -size * 0.4);
        context.lineTo(size * (leg + random.range(-0.2, 0.3)), size * 0.1);
        context.stroke();
    }
    context.restore();
    vignette(context, width, height, 0.6);
};

/** A small early panel: a scene of a few figures in red and blue before a gilt sky and a stage of painted architecture. */
export const paintPanelScene: Painter = (context, random, width, height) => {
    const leaf = context.createLinearGradient(0, 0, width, height);
    leaf.addColorStop(0, '#d4a63e');
    leaf.addColorStop(1, '#b8862c');
    context.fillStyle = leaf;
    context.fillRect(0, 0, width, height);
    const floor = height * 0.72;
    context.fillStyle = random.pick(['#8a5a3a', '#6a4a30']);
    context.fillRect(0, floor, width, height - floor);
    context.fillStyle = '#2a1a0a';
    for (let line = 0; line < 5; line++) context.fillRect(0, floor + (line * (height - floor)) / 5, width, 1.5);
    const arch = width * random.range(0.1, 0.25);
    context.fillStyle = random.pick(['#b8a47c', '#a87a5a']);
    context.fillRect(arch, height * 0.1, width * 0.08, floor - height * 0.1);
    context.fillRect(width - arch - width * 0.08, height * 0.1, width * 0.08, floor - height * 0.1);
    context.beginPath();
    context.arc(width / 2, height * 0.1 + width * 0.2, width * 0.5 - arch - width * 0.04, Math.PI, 0);
    context.lineWidth = width * 0.06;
    context.strokeStyle = '#b8a47c';
    context.stroke();
    const count = random.integer(2, 4);
    for (let member = 0; member < count; member++) {
        const x = width * (0.22 + (member / (count - 1 || 1)) * 0.56);
        figure(context, x, floor + height * 0.18, height * random.range(0.5, 0.62), {
            skin: '#e4c49a',
            cloth: random.pick(['#a81e1a', '#2a4a8a', '#2a6a4a', '#e0d4b0']),
            hair: random.pick(['#3a2412', '#8a6a3a']),
        });
        fillEllipse(context, [x, floor - height * 0.37], [width * 0.06, width * 0.06], 'rgba(220, 170, 50, 0.9)');
    }
    context.strokeStyle = '#4a2a0a';
    context.lineWidth = 3;
    context.strokeRect(2, 2, width - 4, height - 4);
};
