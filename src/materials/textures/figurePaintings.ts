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

const flesh = ['#e8c4a0', '#d4a47c', '#f0d4b4', '#c89468'] as const;
const hairs = ['#2a1a0e', '#6a4a22', '#c8a050', '#1a1208'] as const;

/** A cloud heaped in light and shadow, one edge lit. */
const cloudMass = (context: Canvas2D, [x, y]: Point, size: number, tint: [number, number, number], alpha: number) => {
    for (let lobe = 0; lobe < 6; lobe++) {
        const [lx, ly] = [x + Math.cos(lobe * 1.9) * size * 0.5, y + Math.sin(lobe * 2.3) * size * 0.2];
        const puff = context.createRadialGradient(lx - size * 0.1, ly - size * 0.1, 1, lx, ly, size * 0.45);
        puff.addColorStop(0, `rgba(${tint.join(',')}, ${alpha})`);
        puff.addColorStop(1, `rgba(${tint.map((value) => value * 0.3).join(',')}, 0)`);
        context.fillStyle = puff;
        context.fillRect(lx - size * 0.5, ly - size * 0.5, size, size);
    }
};

/** Bodies and billowing cloth on a hillside under a bruised sky: gods, or people playing at them. */
export const paintMythology: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, random.pick(['#43506a', '#5a4a52', '#2a3a4a'])],
        [0.45, '#d29a62'],
        [0.68, '#4c4a2a'],
        [1, '#1f1f12'],
    ]);
    context.fillRect(0, 0, width, height);
    for (let cloud = 0; cloud < 7; cloud++)
        cloudMass(
            context,
            [random.range(0, width), random.range(0, height * 0.4)],
            random.range(width * 0.2, width * 0.4),
            random
                .pick([
                    [250, 220, 180],
                    [90, 80, 90],
                ] as const)
                .slice() as [number, number, number],
            0.45,
        );
    glow(context, [width * random.range(0.3, 0.7), height * 0.35], width * 0.6, [255, 215, 160], 0.4);
    const temple = width * random.range(0.05, 0.75);
    context.fillStyle = '#a89878';
    context.fillRect(temple, height * 0.42, width * 0.18, height * 0.035);
    for (let column = 0; column < 5; column++)
        context.fillRect(temple + column * width * 0.04 + 3, height * 0.455, 6, height * 0.14);
    fillPolygon(
        context,
        [
            [temple - 4, height * 0.42],
            [temple + width * 0.09, height * 0.36],
            [temple + width * 0.22, height * 0.42],
        ],
        '#948564',
    );
    context.fillStyle = vertical(context, height, [
        [0.58, '#4a5a2e'],
        [1, '#14160c'],
    ]);
    context.beginPath();
    context.moveTo(0, height);
    context.lineTo(0, height * 0.68);
    context.quadraticCurveTo(width * 0.5, height * 0.58, width, height * 0.7);
    context.lineTo(width, height);
    context.fill();
    const count = random.integer(5, 8);
    const cloths = ['#8a2a24', '#2a3a5a', '#8a6a2a', '#3a5a3a', '#c8bca4'];
    const figures = Array.from({ length: count }, () => ({
        depth: random.range(0, 1),
        x: random.range(0.12, 0.88),
    })).sort((a, b) => a.depth - b.depth);
    for (const { depth, x } of figures) {
        paintBody(
            context,
            random,
            width * x,
            height * (0.8 + depth * 0.18),
            height * (0.4 + depth * 0.2) * random.range(0.9, 1.1),
            {
                skin: random.pick(flesh),
                cloth: random.pick(cloths),
                sash: random.pick(cloths),
                hair: random.pick(hairs),
                pose: random.pick(['reach', 'lean', 'lean', 'point', 'kneel', 'arms-up'] as const),
                light: x < 0.5 ? 1 : -1,
                robe: random.chance(0.25) ? 0.2 : random.range(0.85, 1),
                haze: (1 - depth) * 0.3,
            },
        );
    }
    // A great swag of cloth blown across the sky.
    const swag = random.pick(cloths);
    context.fillStyle = shade(swag, 0.1, 0.85);
    context.beginPath();
    context.moveTo(0, height * 0.1);
    context.bezierCurveTo(width * 0.3, height * 0.3, width * 0.5, 0, width, height * 0.18);
    context.lineTo(width, height * 0.3);
    context.bezierCurveTo(width * 0.6, height * 0.16, width * 0.3, height * 0.42, 0, height * 0.24);
    context.fill();
    vignette(context, width, height, 0.5);
};

/** Black-clad sitters in ruffs about a table in a dark hall, each face a pale lamp, hands showing. */
export const paintCourtGroup: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#0f0d0b'],
        [1, '#1b1612'],
    ]);
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#2a1414';
    context.fillRect(width * 0.04, 0, width * 0.14, height * 0.62);
    folds(context, random, '#5a1c1c', [width * 0.04, width * 0.18], 0, height * 0.6, 4);
    context.fillStyle = '#26323a';
    context.fillRect(width * 0.78, height * 0.06, width * 0.1, height * 0.38);
    glow(context, [width * 0.83, height * 0.25], width * 0.4, [150, 170, 190], 0.2);
    const count = random.integer(5, 8);
    const rows = [0, 1] as const;
    for (const row of rows) {
        const people = row === 0 ? Math.ceil(count / 2) : Math.floor(count / 2);
        for (let sitter = 0; sitter < people; sitter++) {
            const x =
                width * ((sitter + (row ? 0.5 : 0.25) + random.range(-0.05, 0.05)) / (people + 0.4)) + width * 0.05;
            const head = height * (row ? 0.15 : 0.19);
            const neck = height * (row ? 0.4 : 0.52);
            const dark = random.pick(['#0c0c0e', '#14110f', '#1a1218', '#121820']);
            const light = x > width / 2 ? -1 : 1;
            const sleeve = context.createLinearGradient(x - head * 1.6, 0, x + head * 1.6, 0);
            sleeve.addColorStop(light > 0 ? 0 : 1, lift(dark, 0.4));
            sleeve.addColorStop(light > 0 ? 1 : 0, dark);
            context.fillStyle = sleeve;
            context.beginPath();
            context.moveTo(x - head * 1.7, height);
            context.quadraticCurveTo(x - head * 1.6, neck + head * 0.6, x - head * 0.6, neck);
            context.lineTo(x + head * 0.6, neck);
            context.quadraticCurveTo(x + head * 1.6, neck + head * 0.6, x + head * 1.7, height);
            context.fill();
            paintRuff(context, [x, neck - head * 0.05], head * 0.78);
            paintFace(context, [x, neck - head * 0.62], head, {
                skin: random.pick(['#e8c8a8', '#d8b090', '#efd4b4']),
                light,
                age: random.range(0.1, 0.9),
                hair: random.pick(['#2a1c10', '#6a5a46', '#1a1410', '#9a9288']),
                beard: random.chance(0.5),
                cap: row === 0 && random.chance(0.3) ? '#101012' : undefined,
            });
            if (!row && random.chance(0.6))
                fillEllipse(context, [x + light * head * 0.9, height * 0.84], [head * 0.3, head * 0.2], '#d8b494');
        }
    }
    context.fillStyle = '#4a1818';
    context.fillRect(0, height * 0.86, width, height * 0.14);
    folds(context, random, '#6a2020', [0, width], height * 0.86, height, 9);
    context.fillStyle = 'rgba(232, 224, 208, 0.75)';
    for (let paper = 0; paper < 3; paper++)
        context.fillRect(width * random.range(0.2, 0.7), height * 0.88, width * 0.06, height * 0.03);
    vignette(context, width, height, 0.6);
};

/** The gold of a tooled panel: a ground punched with small rings, and a halo ringed and rayed. */
const tooledGround = (context: Canvas2D, width: number, height: number) => {
    const leaf = context.createLinearGradient(0, 0, width, height);
    leaf.addColorStop(0, '#dcae48');
    leaf.addColorStop(0.5, '#f2d072');
    leaf.addColorStop(1, '#b8862c');
    context.fillStyle = leaf;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = 'rgba(110, 70, 14, 0.4)';
    context.lineWidth = 1.2;
    for (let row = 0; row < height; row += 14)
        for (let column = (row / 14) % 2 ? 7 : 0; column < width; column += 14) {
            context.beginPath();
            context.arc(column, row, 2.2, 0, Math.PI * 2);
            context.stroke();
        }
};

const halo = (context: Canvas2D, [x, y]: Point, radius: number) => {
    const disc = context.createRadialGradient(x - radius * 0.2, y - radius * 0.2, 1, x, y, radius);
    disc.addColorStop(0, '#f8dc80');
    disc.addColorStop(1, '#c89a34');
    fillEllipse(context, [x, y], [radius, radius], disc);
    context.strokeStyle = '#7a4a14';
    for (const [scale, line] of [
        [1, 3],
        [0.86, 1.5],
        [0.66, 1],
    ] as const) {
        context.lineWidth = line;
        context.beginPath();
        context.arc(x, y, radius * scale, 0, Math.PI * 2);
        context.stroke();
    }
    for (let ray = 0; ray < 36; ray++) {
        const angle = (ray / 36) * Math.PI * 2;
        context.beginPath();
        context.moveTo(x + Math.cos(angle) * radius * 0.7, y + Math.sin(angle) * radius * 0.7);
        context.lineTo(x + Math.cos(angle) * radius * 0.84, y + Math.sin(angle) * radius * 0.84);
        context.stroke();
    }
};

/** A pointed arch panel of tooled gold: a saint or a Madonna and child in robes of folds, the haloes punched and rayed. */
export const paintGoldPanel: Painter = (context, random, width, height) => {
    context.fillStyle = '#3a2410';
    context.fillRect(0, 0, width, height);
    context.save();
    context.beginPath();
    context.moveTo(width * 0.04, height * 0.97);
    context.lineTo(width * 0.04, height * 0.32);
    context.quadraticCurveTo(width * 0.06, height * 0.14, width / 2, height * 0.03);
    context.quadraticCurveTo(width * 0.94, height * 0.14, width * 0.96, height * 0.32);
    context.lineTo(width * 0.96, height * 0.97);
    context.closePath();
    context.clip();
    tooledGround(context, width, height);
    const x = width / 2;
    const robe = random.pick(['#1f3a7a', '#7a1a1a', '#2a5a3a']);
    const lining = random.pick(['#a82a2a', '#d8c070', '#e8e0cc']);
    const madonna = random.chance(0.6);
    halo(context, [x, height * 0.24], width * 0.19);
    // Robe from the shoulders, spreading across a seat or to the foot, with the mantle over it.
    const body = context.createLinearGradient(x - width * 0.3, 0, x + width * 0.3, 0);
    body.addColorStop(0, lift(robe, 0.22));
    body.addColorStop(0.5, robe);
    body.addColorStop(1, shade(robe, 0.55));
    fillPolygon(
        context,
        [
            [x - width * 0.13, height * 0.36],
            [x + width * 0.13, height * 0.36],
            [x + width * 0.34, height * 0.96],
            [x - width * 0.34, height * 0.96],
        ],
        body,
    );
    fillPolygon(
        context,
        [
            [x - width * 0.14, height * 0.36],
            [x, height * 0.5],
            [x + width * 0.14, height * 0.36],
            [x + width * 0.05, height * 0.96],
            [x - width * 0.05, height * 0.96],
        ],
        lining,
    );
    folds(context, random, robe, [x - width * 0.3, x + width * 0.3], height * 0.45, height * 0.96, 8);
    folds(context, random, lining, [x - width * 0.05, x + width * 0.05], height * 0.5, height * 0.96, 2);
    paintFace(context, [x, height * 0.245], width * 0.17, {
        skin: random.pick(['#e0c298', '#d4b088']),
        light: -1,
        age: madonna ? 0.1 : 0.5,
        woman: madonna,
        hair: '#3a2412',
        cap: madonna ? robe : undefined,
    });
    fillEllipse(context, [x - width * 0.07, height * 0.5], [width * 0.04, width * 0.025], '#e0c298', -0.3);
    if (madonna) {
        const child = x + width * 0.17;
        halo(context, [child, height * 0.5], width * 0.07);
        fillPolygon(
            context,
            [
                [child - width * 0.06, height * 0.56],
                [child + width * 0.06, height * 0.56],
                [child + width * 0.08, height * 0.78],
                [child - width * 0.05, height * 0.8],
            ],
            '#e8e0cc',
        );
        paintFace(context, [child, height * 0.5], width * 0.08, {
            skin: '#e8cca4',
            light: -1,
            age: 0,
            hair: '#8a6a3a',
        });
        folds(
            context,
            random,
            '#e8e0cc',
            [child - width * 0.06, child + width * 0.08],
            height * 0.57,
            height * 0.79,
            3,
        );
    }
    context.restore();
    context.strokeStyle = '#6a3a0c';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(width * 0.04, height * 0.97);
    context.lineTo(width * 0.04, height * 0.32);
    context.quadraticCurveTo(width * 0.06, height * 0.14, width / 2, height * 0.03);
    context.quadraticCurveTo(width * 0.94, height * 0.14, width * 0.96, height * 0.32);
    context.lineTo(width * 0.96, height * 0.97);
    context.stroke();
    context.fillStyle = 'rgba(50, 28, 8, 0.3)';
    for (let crack = 0; crack < 30; crack++)
        context.fillRect(random.range(0, width), random.range(0, height), random.range(8, 40), 1);
};

/** An early narrative panel: a small scene under painted arches, a tiled floor running back, gilt sky and haloed figures. */
export const paintPanelScene: Painter = (context, random, width, height) => {
    tooledGround(context, width, height);
    const floor = height * 0.62;
    const [vx, tint] = [
        width * random.range(0.4, 0.6),
        random.pick([
            ['#a8503a', '#e0d0a8'],
            ['#4a5a6a', '#d8c8a0'],
            ['#8a6a3a', '#e8e0c8'],
        ] as const),
    ];
    for (let row = 0; row < 8; row++)
        for (let column = -8; column < 9; column++) {
            const [t0, t1] = [(row / 8) ** 1.6, ((row + 1) / 8) ** 1.6];
            const [y0, y1] = [floor + (height - floor) * t0, floor + (height - floor) * t1];
            const [s0, s1] = [width * (0.04 + t0 * 0.14), width * (0.04 + t1 * 0.14)];
            fillPolygon(
                context,
                [
                    [vx + column * s0, y0],
                    [vx + (column + 1) * s0, y0],
                    [vx + (column + 1) * s1, y1],
                    [vx + column * s1, y1],
                ],
                (row + column) % 2 ? tint[0] : tint[1],
            );
        }
    // Walls with arches, and columns at the sides.
    const wall = random.pick(['#c8a878', '#b88a6a', '#a8b4a0']);
    context.fillStyle = wall;
    context.fillRect(0, floor - height * 0.34, width, height * 0.34);
    for (let bay = 0; bay < 3; bay++) {
        const cx = width * (0.2 + bay * 0.3);
        context.fillStyle = '#6a4a2a';
        context.beginPath();
        context.arc(cx, floor - height * 0.12, width * 0.1, Math.PI, 0);
        context.fillRect(cx - width * 0.1, floor - height * 0.12, width * 0.2, height * 0.12);
        context.fill();
        context.fillStyle = '#3a2a18';
        context.beginPath();
        context.arc(cx, floor - height * 0.12, width * 0.075, Math.PI, 0);
        context.fillRect(cx - width * 0.075, floor - height * 0.12, width * 0.15, height * 0.12);
        context.fill();
    }
    for (const side of [0, 1]) {
        const shaft = context.createLinearGradient(width * (side * 0.9), 0, width * (side * 0.9 + 0.1), 0);
        shaft.addColorStop(0, '#6a5a44');
        shaft.addColorStop(0.5, '#d8c8a4');
        shaft.addColorStop(1, '#6a5a44');
        context.fillStyle = shaft;
        context.fillRect(width * (side * 0.9), height * 0.08, width * 0.1, floor + height * 0.05);
    }
    context.fillStyle = '#c8b48a';
    context.fillRect(0, height * 0.06, width, height * 0.04);
    const count = random.integer(2, 4);
    const robes = ['#8a2a24', '#2a3a5a', '#2a5a3a', '#d8ccae', '#5a2a4a'];
    for (let member = 0; member < count; member++) {
        const x = width * (0.2 + (member / (count - 1 || 1)) * 0.6);
        const tall = height * random.range(0.42, 0.52);
        const foot = floor + height * (0.18 + (member % 2) * 0.08);
        const head: Point = [x, foot - tall * 0.93];
        paintBody(context, random, x, foot, tall, {
            skin: '#e4c49a',
            cloth: random.pick(robes),
            sash: random.chance(0.4) ? random.pick(robes) : undefined,
            hair: random.pick(hairs),
            pose: random.pick(['stand', 'point', 'reach'] as const),
            light: 1,
            robe: 1,
        });
        halo(context, [head[0], head[1] - tall * 0.02], tall * 0.1);
        paintFace(context, head, tall * 0.13, {
            skin: '#e4c49a',
            light: 1,
            hair: random.pick(hairs),
            age: random.range(0, 0.7),
        });
    }
    context.strokeStyle = '#8a1c1c';
    context.lineWidth = Math.max(8, width * 0.025);
    context.strokeRect(0, 0, width, height);
    context.strokeStyle = '#c8962c';
    context.lineWidth = 3;
    context.strokeRect(
        Math.max(8, width * 0.025),
        Math.max(8, width * 0.025),
        width - Math.max(16, width * 0.05),
        height - Math.max(16, width * 0.05),
    );
};

/** A crowded history canvas: a stormy sky with a lit rent in it, horses rearing and bodies twisting beneath. */
export const paintBaroque: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#15201e'],
        [0.4, random.pick(['#6a4c34', '#4a5a54', '#7a4a38'])],
        [0.66, '#2a2418'],
        [1, '#0e0c08'],
    ]);
    context.fillRect(0, 0, width, height);
    const [lx, ly] = [width * random.range(0.38, 0.62), height * random.range(0.2, 0.3)];
    glow(context, [lx, ly], width * 0.55, [255, 214, 150], 0.65);
    for (let cloud = 0; cloud < 10; cloud++)
        cloudMass(
            context,
            [random.range(-width * 0.1, width * 1.1), random.range(0, height * 0.5)],
            random.range(width * 0.2, width * 0.45),
            random.chance(0.6) ? [30, 34, 34] : [220, 170, 120],
            0.5,
        );
    glow(context, [lx, ly], width * 0.3, [255, 230, 180], 0.5);
    // The ground, dark, and far figures hazy against it.
    context.fillStyle = vertical(context, height, [
        [0.6, '#3a3020'],
        [1, '#0a0806'],
    ]);
    context.fillRect(0, height * 0.62, width, height * 0.38);
    const cloths = ['#8a2a24', '#7a1a18', '#2a3a5a', '#8a6a2a', '#2a4a30', '#c8bca4', '#5a2a4a'];
    const figures: { depth: number; x: number }[] = Array.from({ length: random.integer(14, 19) }, () => ({
        depth: random.range(0, 1),
        x: random.range(0.05, 0.95),
    }));
    figures.sort((a, b) => a.depth - b.depth);
    for (const { depth, x } of figures) {
        const centred = 1 - Math.min(1, Math.abs(x - lx / width) * 2.4);
        const tall = height * (0.22 + depth * 0.5);
        paintBody(context, random, width * x, height * (0.66 + depth * 0.3), tall, {
            skin: random.pick(flesh),
            cloth: random.pick(cloths),
            sash: random.chance(0.6) ? random.pick(cloths) : undefined,
            hair: random.pick(hairs),
            pose: random.pick(['reach', 'arms-up', 'lean', 'point', 'kneel', 'stand'] as const),
            light: x < lx / width ? 1 : -1,
            robe: random.range(0.85, 1),
            haze: Math.max(0, 0.38 - depth * 0.4) * (1 - centred * 0.5),
        });
    }
    for (const [x, rider] of [
        [random.range(0.16, 0.3), true],
        [random.range(0.7, 0.84), false],
    ] as const) {
        const size = height * random.range(0.34, 0.44);
        drawHorse(context, random, width * x, height * 0.86, size, random.pick(['#ece4d4', '#8a5a34', '#c8c0b0']), {
            pose: rider ? 'rear' : 'gallop',
            facing: rider ? 1 : -1,
        });
    }
    // Banners and lances raked across the storm.
    context.strokeStyle = '#1c1812';
    context.lineWidth = 4.5;
    for (let lance = 0; lance < 5; lance++) {
        const lanceX = random.range(0, width);
        context.beginPath();
        context.moveTo(lanceX, height * 0.8);
        context.lineTo(lanceX + random.range(-0.4, 0.4) * height * 0.5, height * 0.3);
        context.stroke();
    }
    fillPolygon(
        context,
        [
            [width * 0.62, height * 0.16],
            [width * 0.74, height * 0.2],
            [width * 0.62, height * 0.28],
        ],
        '#a22a22',
    );
    vignette(context, width, height, 0.6);
};

/** A cavalry clash under smoke: riders on rearing and galloping horses, lances raked across the sky, a flag still up. */
export const paintBattle: Painter = (context, random, width, height) => {
    context.fillStyle = vertical(context, height, [
        [0, '#4a4a52'],
        [0.5, '#c28a52'],
        [0.62, '#3a3220'],
        [1, '#17120c'],
    ]);
    context.fillRect(0, 0, width, height);
    for (let smoke = 0; smoke < 10; smoke++)
        cloudMass(
            context,
            [random.range(0, width), random.range(height * 0.1, height * 0.6)],
            random.range(width * 0.2, width * 0.4),
            [70, 62, 62],
            0.5,
        );
    glow(context, [width * 0.55, height * 0.5], width * 0.5, [255, 170, 90], 0.35);
    context.strokeStyle = '#1c1812';
    context.lineWidth = 4;
    for (let lance = 0; lance < 7; lance++) {
        const x = random.range(0, width);
        context.beginPath();
        context.moveTo(x, height * 0.68);
        context.lineTo(x + random.range(-0.5, 0.5) * height * 0.6, height * 0.15);
        context.stroke();
    }
    const flag = width * random.range(0.2, 0.8);
    context.fillStyle = '#2a1c10';
    context.fillRect(flag, height * 0.08, 3, height * 0.55);
    fillPolygon(
        context,
        [
            [flag, height * 0.08],
            [flag + width * 0.1, height * 0.12],
            [flag, height * 0.2],
        ],
        '#a22a22',
    );
    const horses = random.integer(5, 8);
    const coats = ['#e4dcc8', '#4a2e1a', '#2a2018', '#8a5a34', '#b8b0a0'];
    const mounted = Array.from({ length: horses }, () => random.range(0, 1)).sort((a, b) => a - b);
    for (const depth of mounted) {
        const size = height * (0.2 + depth * 0.24);
        const [x, ground] = [random.range(width * 0.08, width * 0.92), height * (0.7 + depth * 0.25)];
        const facing = random.pick([-1, 1] as const);
        drawHorse(context, random, x, ground, size, random.pick(coats), {
            pose: random.chance(0.4) ? 'rear' : 'gallop',
            facing,
        });
        paintBody(context, random, x + facing * size * 0.05, ground - size * 0.5, size * 0.7, {
            skin: '#c8a080',
            cloth: random.pick(['#1a1816', '#5a1a1a', '#2a3a5a', '#7a6a4a']),
            pose: random.pick(['arms-up', 'point'] as const),
            light: 1,
            robe: 0.35,
        });
    }
    vignette(context, width, height, 0.55);
};
