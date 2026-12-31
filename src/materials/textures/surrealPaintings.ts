import { polar } from '../../shared/geometry';
import {
    blobPath,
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

/** Limp, soft forms slung over a dead branch and a block on an empty desert plain, long shadows lying out. */
export const paintDraped: Painter = (context, random, width, height) => {
    const horizon = height * random.range(0.5, 0.58);
    const sky = random.pick([
        ['#6a96b8', '#f2d8a8'],
        ['#c9a070', '#f6e0b8'],
        ['#4a6a88', '#e6b890'],
    ] as const);
    context.fillStyle = vertical(context, horizon, [
        [0, sky[0]],
        [1, sky[1]],
    ]);
    context.fillRect(0, 0, width, horizon);
    context.fillStyle = vertical(context, height, [
        [0.5, '#c2a070'],
        [1, '#6a4a2a'],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    context.fillStyle = '#7a8aa0';
    context.beginPath();
    context.moveTo(width * 0.6, horizon);
    context.lineTo(width * 0.75, horizon - height * 0.1);
    context.lineTo(width * 0.9, horizon - height * 0.04);
    context.lineTo(width, horizon);
    context.fill();
    const block = width * random.range(0.2, 0.35);
    const top = height * 0.74;
    context.fillStyle = '#6a5038';
    context.fillRect(block, top, width * 0.2, height * 0.12);
    context.fillStyle = '#8a6a48';
    context.fillRect(block, top, width * 0.2, height * 0.02);
    // The branch: a dead trunk with one arm.
    const trunk = width * random.range(0.6, 0.72);
    context.strokeStyle = '#2a1e14';
    context.lineCap = 'round';
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(trunk, height * 0.9);
    context.lineTo(trunk - 6, height * 0.55);
    context.stroke();
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(trunk - 6, height * 0.6);
    context.quadraticCurveTo(trunk - width * 0.1, height * 0.5, trunk - width * 0.2, height * 0.56);
    context.stroke();
    const flesh = random.pick(['#e8cfa8', '#d8b890', '#efdcc0']);
    const drape = (x: number, y: number, size: number) => {
        context.fillStyle = flesh;
        blobPath(context, random, [x, y], [size, size * 0.4], 0.12);
        context.fill();
        fillPolygon(
            context,
            [
                [x - size * 0.5, y],
                [x - size * 0.4, y + size * random.range(0.8, 1.4)],
                [x - size * 0.25, y + size * 0.1],
            ],
            flesh,
        );
        fillPolygon(
            context,
            [
                [x + size * 0.2, y],
                [x + size * 0.32, y + size * random.range(0.5, 1.1)],
                [x + size * 0.5, y + size * 0.05],
            ],
            flesh,
        );
        context.fillStyle = 'rgba(120, 80, 40, 0.28)';
        context.fillRect(x - size * 0.9, y + size * 0.3, size * 1.8, size * 0.1);
    };
    drape(trunk - width * 0.12, height * 0.545, width * 0.1);
    drape(block + width * 0.1, top, width * 0.09);
    fillEllipse(context, [width * random.range(0.1, 0.2), height * 0.86], [width * 0.07, height * 0.035], flesh);
    for (const [x, y] of [
        [block + width * 0.1, top + height * 0.12],
        [trunk, height * 0.9],
    ] as const) {
        context.fillStyle = 'rgba(60, 40, 20, 0.35)';
        context.beginPath();
        context.ellipse(x + width * 0.2, y, width * 0.2, height * 0.012, 0, 0, Math.PI * 2);
        context.fill();
    }
    vignette(context, width, height, 0.25);
};

/** A great rock hanging above a calm sea, a smaller one of the same, its shadow lying on the water. */
export const paintFloatingRock: Painter = (context, random, width, height) => {
    const horizon = height * 0.58;
    context.fillStyle = vertical(context, horizon, [
        [0, random.pick(['#3a5a8a', '#2a3a6a', '#5a7aa0'])],
        [1, '#e6d8c0'],
    ]);
    context.fillRect(0, 0, width, horizon);
    for (let cloud = 0; cloud < 5; cloud++)
        fillEllipse(
            context,
            [random.range(0, width), random.range(horizon * 0.5, horizon * 0.95)],
            [random.range(30, 90), random.range(5, 12)],
            'rgba(255, 250, 240, 0.7)',
        );
    context.fillStyle = vertical(context, height, [
        [0.58, '#5a8a94'],
        [1, '#122a38'],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    const rock: Point = [width * random.range(0.4, 0.6), height * random.range(0.25, 0.34)];
    const radius = width * random.range(0.2, 0.28);
    fillEllipse(
        context,
        [rock[0], horizon + (height - horizon) * 0.4],
        [radius * 1.1, height * 0.025],
        'rgba(10, 30, 40, 0.5)',
    );
    const stone = context.createLinearGradient(rock[0] - radius, 0, rock[0] + radius, 0);
    stone.addColorStop(0, '#d8d2c4');
    stone.addColorStop(1, '#4a4a50');
    fillPolygon(
        context,
        [
            [rock[0] - radius, rock[1] - height * 0.04],
            [rock[0] + radius, rock[1] - height * 0.04],
            [rock[0] + radius * 0.5, rock[1] + radius * 0.9],
            [rock[0] + radius * 0.1, rock[1] + radius * 1.45],
            [rock[0] - radius * 0.3, rock[1] + radius * 1.1],
            [rock[0] - radius * 0.7, rock[1] + radius * 0.5],
        ],
        stone,
    );
    context.fillStyle = random.pick(['#6a8a4a', '#8a9a5a']);
    blobPath(context, random, [rock[0], rock[1] - height * 0.04], [radius, height * 0.03], 0.12);
    context.fill();
    context.strokeStyle = 'rgba(30, 30, 36, 0.5)';
    context.lineWidth = 1.5;
    for (let crack = 0; crack < 6; crack++) {
        const x = rock[0] + random.range(-radius * 0.8, radius * 0.8);
        context.beginPath();
        context.moveTo(x, rock[1] + 2);
        context.lineTo(x + random.range(-14, 14), rock[1] + random.range(radius * 0.4, radius * 1.1));
        context.stroke();
    }
    if (random.chance(0.6))
        fillPolygon(
            context,
            [
                [rock[0] - 5, rock[1] - height * 0.04],
                [rock[0] - 5, rock[1] - height * 0.12],
                [rock[0] + 7, rock[1] - height * 0.04],
            ],
            '#e8dcc0',
        );
    silhouette(context, width * random.range(0.1, 0.9), height * 0.99, height * 0.05, '#0a1218');
};

/** A figure in a long coat before a low wall and the sea, the face hidden by something floating before it. */
export const paintHiddenFace: Painter = (context, random, width, height) => {
    const horizon = height * 0.5;
    context.fillStyle = vertical(context, horizon, [
        [0, random.pick(['#8aa0b4', '#a8b4b0', '#b4aab4'])],
        [1, '#e4e0d6'],
    ]);
    context.fillRect(0, 0, width, horizon);
    context.fillStyle = '#5a7a88';
    context.fillRect(0, horizon, width, height * 0.18);
    context.fillStyle = '#8a8a86';
    context.fillRect(0, height * 0.68, width, height * 0.32);
    context.fillStyle = '#6a6a68';
    context.fillRect(0, height * 0.68, width, 6);
    const x = width * random.range(0.42, 0.58);
    const coat = random.pick(['#1c1e26', '#2a2a30', '#2a1c1c']);
    fillPolygon(
        context,
        [
            [x - width * 0.28, height],
            [x - width * 0.2, height * 0.5],
            [x - width * 0.08, height * 0.4],
            [x + width * 0.08, height * 0.4],
            [x + width * 0.2, height * 0.5],
            [x + width * 0.28, height],
        ],
        coat,
    );
    fillPolygon(
        context,
        [
            [x - width * 0.06, height * 0.4],
            [x, height * 0.56],
            [x + width * 0.06, height * 0.4],
        ],
        '#e8e4d8',
    );
    fillPolygon(
        context,
        [
            [x - 4, height * 0.5],
            [x + 4, height * 0.5],
            [x + 6, height * 0.75],
            [x - 6, height * 0.75],
        ],
        '#8a1a1a',
    );
    fillEllipse(context, [x, height * 0.28], [width * 0.1, width * 0.12], '#d8bc9c');
    const hair = random.pick(['#2a1e14', '#6a5a46', '#18140e']);
    fillEllipse(context, [x, height * 0.2], [width * 0.105, width * 0.07], hair);
    const object = random.pick(['sphere', 'lemon', 'leaf', 'sheet', 'dove'] as const);
    const at: Point = [x + random.range(-6, 6), height * 0.275];
    if (object === 'sphere') {
        const shade = context.createRadialGradient(at[0] - 12, at[1] - 14, 2, at[0], at[1], width * 0.12);
        shade.addColorStop(0, '#d8e6f4');
        shade.addColorStop(1, '#1a3a72');
        fillEllipse(context, at, [width * 0.12, width * 0.12], shade);
    } else if (object === 'lemon') {
        fillEllipse(context, at, [width * 0.13, width * 0.09], '#e4c438', 0.3);
        fillEllipse(context, [at[0] - 10, at[1] - 8], [width * 0.05, width * 0.025], 'rgba(255,250,200,0.5)', 0.3);
    } else if (object === 'leaf') {
        fillPolygon(
            context,
            [
                [at[0], at[1] - height * 0.13],
                [at[0] + width * 0.11, at[1]],
                [at[0], at[1] + height * 0.13],
                [at[0] - width * 0.11, at[1]],
            ],
            '#3a7a3a',
        );
        context.strokeStyle = '#1a4a1a';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(at[0], at[1] - height * 0.13);
        context.lineTo(at[0], at[1] + height * 0.13);
        context.stroke();
    } else if (object === 'sheet')
        fillPolygon(
            context,
            [
                [at[0] - width * 0.1, at[1] - height * 0.1],
                [at[0] + width * 0.09, at[1] - height * 0.09],
                [at[0] + width * 0.11, at[1] + height * 0.1],
                [at[0] - width * 0.08, at[1] + height * 0.12],
            ],
            '#f0ece0',
        );
    else {
        fillEllipse(context, at, [width * 0.09, width * 0.05], '#f4f4f0');
        fillPolygon(
            context,
            [
                [at[0], at[1]],
                [at[0] - width * 0.18, at[1] - height * 0.08],
                [at[0] - width * 0.04, at[1] + height * 0.02],
            ],
            '#e8e8e4',
        );
        fillPolygon(
            context,
            [
                [at[0], at[1]],
                [at[0] + width * 0.18, at[1] - height * 0.08],
                [at[0] + width * 0.04, at[1] + height * 0.02],
            ],
            '#e8e8e4',
        );
    }
};

/** A plain room in perspective filled wall to wall by one huge fruit or flower, a window and a picture squeezed by it. */
export const paintGiantFruit: Painter = (context, random, width, height) => {
    const [vx, vy] = [width / 2, height * 0.5];
    const far = { x0: width * 0.2, x1: width * 0.8, y0: height * 0.2, y1: height * 0.8 };
    const wall = random.pick(['#c8bca0', '#a8b4a0', '#c4a8a0']);
    fillPolygon(
        context,
        [
            [0, 0],
            [width, 0],
            [far.x1, far.y0],
            [far.x0, far.y0],
        ],
        '#e4dfd0',
    );
    fillPolygon(
        context,
        [
            [0, 0],
            [far.x0, far.y0],
            [far.x0, far.y1],
            [0, height],
        ],
        '#a09478',
    );
    fillPolygon(
        context,
        [
            [width, 0],
            [far.x1, far.y0],
            [far.x1, far.y1],
            [width, height],
        ],
        '#8a7e66',
    );
    fillPolygon(
        context,
        [
            [0, height],
            [far.x0, far.y1],
            [far.x1, far.y1],
            [width, height],
        ],
        '#6a4a30',
    );
    context.fillStyle = wall;
    context.fillRect(far.x0, far.y0, far.x1 - far.x0, far.y1 - far.y0);
    context.fillStyle = '#d8e4ec';
    context.fillRect(width * 0.62, height * 0.28, width * 0.12, height * 0.2);
    context.fillStyle = '#4a3a2a';
    context.fillRect(width * 0.62 + width * 0.06 - 1, height * 0.28, 2, height * 0.2);
    const kind = random.pick(['apple', 'pear', 'rose'] as const);
    const [cx, cy, r] = [vx + random.range(-8, 8), vy + height * 0.04, height * 0.4];
    const palette = {
        apple: ['#ff8a70', '#a81c14', '#2a0604'],
        pear: ['#f4ee90', '#a8b83a', '#2a3008'],
        rose: ['#f4a0b0', '#b82a50', '#3a0618'],
    }[kind];
    const skin = context.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r * 1.1);
    skin.addColorStop(0, palette[0]);
    skin.addColorStop(0.55, palette[1]);
    skin.addColorStop(1, palette[2]);
    if (kind === 'pear') {
        fillEllipse(context, [cx, cy + r * 0.25], [r * 0.9, r * 0.8], skin);
        fillEllipse(context, [cx, cy - r * 0.45], [r * 0.55, r * 0.55], skin);
    } else fillEllipse(context, [cx, cy], [r * 1.05, r * 0.95], skin);
    if (kind === 'rose') {
        context.strokeStyle = 'rgba(60, 0, 20, 0.5)';
        context.lineWidth = 3;
        for (let ring = 1; ring < 6; ring++) {
            context.beginPath();
            context.ellipse(
                cx + ring * 2,
                cy - ring * 2,
                r * (1 - ring * 0.16),
                r * (0.9 - ring * 0.15),
                ring,
                0.4,
                5.4,
            );
            context.stroke();
        }
    } else {
        context.strokeStyle = '#2a1a0c';
        context.lineWidth = 6;
        context.beginPath();
        context.moveTo(cx, cy - r * 0.8);
        context.quadraticCurveTo(cx + 8, cy - r * 1.05, cx + 20, cy - r * 1.1);
        context.stroke();
        fillEllipse(context, [cx + 26, cy - r * 0.95], [width * 0.07, height * 0.025], '#3a7a2a', -0.4);
    }
    glow(context, [width * 0.68, height * 0.35], width * 0.4, [255, 250, 220], 0.15);
};

/** A deserted square at the hour when every shadow lies long and the sky has turned green. */
export const paintArcadedPiazza: Painter = (context, random, width, height) => {
    const horizon = height * 0.58;
    context.fillStyle = vertical(context, horizon, [
        [0, random.pick(['#1e4a3a', '#2a5a48', '#143a46'])],
        [1, '#e8c070'],
    ]);
    context.fillRect(0, 0, width, horizon);
    context.fillStyle = vertical(context, height, [
        [0.58, '#d6a860'],
        [1, '#8a5a2a'],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    const near = width * 0.42;
    fillPolygon(
        context,
        [
            [0, height * 0.12],
            [near, horizon - height * 0.1],
            [near, horizon + height * 0.12],
            [0, height * 0.9],
        ],
        '#c8a060',
    );
    const arches = random.integer(5, 7);
    for (let arch = 0; arch < arches; arch++) {
        const t0 = arch / arches;
        const t1 = (arch + 0.62) / arches;
        const lerp = (t: number, a: number, b: number) => a + (b - a) * t;
        const [x0, x1] = [lerp(t0, 0, near), lerp(t1, 0, near)];
        const [top0, bottom0] = [
            lerp(t0, height * 0.42, horizon - height * 0.04),
            lerp(t0, height * 0.9, horizon + height * 0.1),
        ];
        const [top1, bottom1] = [
            lerp(t1, height * 0.42, horizon - height * 0.04),
            lerp(t1, height * 0.9, horizon + height * 0.1),
        ];
        fillPolygon(
            context,
            [
                [x0, top0],
                [x1, top1],
                [x1, bottom1],
                [x0, bottom0],
            ],
            '#1c1008',
        );
        context.fillStyle = '#c8a060';
        context.beginPath();
        context.ellipse((x0 + x1) / 2, (top0 + top1) / 2, (x1 - x0) / 2, (bottom0 - top0) * 0.12, 0, Math.PI, 0);
        context.fill();
    }
    const statue = width * random.range(0.62, 0.8);
    context.fillStyle = '#9a8a6a';
    context.fillRect(statue - 14, horizon + height * 0.05, 28, height * 0.12);
    silhouette(context, statue, horizon + height * 0.05, height * 0.2, '#6a5a44');
    context.fillStyle = 'rgba(40, 20, 10, 0.5)';
    fillPolygon(
        context,
        [
            [statue - 12, horizon + height * 0.17],
            [statue + 10, horizon + height * 0.17],
            [0, horizon + height * 0.3],
            [width * 0.1, horizon + height * 0.28],
        ],
        'rgba(40, 20, 10, 0.5)',
    );
    fillPolygon(
        context,
        [
            [near, horizon + height * 0.12],
            [near, horizon + height * 0.3],
            [width, horizon + height * 0.36],
            [width, horizon + height * 0.2],
        ],
        'rgba(50, 24, 10, 0.4)',
    );
    silhouette(context, width * random.range(0.25, 0.5), horizon + height * 0.3, height * 0.1, '#1a1008');
    context.fillStyle = '#e8e4d8';
    context.fillRect(width * 0.9, horizon - height * 0.1, width * 0.1, height * 0.1);
    glow(context, [width * 0.95, horizon], width * 0.4, [255, 220, 130], 0.4);
};

/** A single door, closed or ajar on a light that is not there, standing in a plain with nothing behind it. */
export const paintLoneDoor: Painter = (context, random, width, height) => {
    const horizon = height * 0.66;
    context.fillStyle = vertical(context, horizon, [
        [0, random.pick(['#4a78b4', '#8a7ab0', '#d68a60'])],
        [1, '#f0e6c8'],
    ]);
    context.fillRect(0, 0, width, horizon);
    context.fillStyle = vertical(context, height, [
        [0.66, '#7a8a56'],
        [1, '#3a4a2a'],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    const [x, w, h] = [width * random.range(0.42, 0.58), width * 0.3, height * 0.56];
    const base = height * 0.86;
    fillPolygon(
        context,
        [
            [x - w / 2, base],
            [x + w / 2, base],
            [x + w * 1.8, base + height * 0.04],
            [x + w * 0.6, base + height * 0.04],
        ],
        'rgba(20, 30, 10, 0.4)',
    );
    context.fillStyle = '#e8e2d2';
    context.fillRect(x - w / 2 - 8, base - h - 8, w + 16, h + 8);
    const ajar = random.chance(0.6);
    context.fillStyle = ajar ? '#fff0b8' : '#6a4a2a';
    context.fillRect(x - w / 2, base - h, w, h);
    if (ajar) {
        fillPolygon(
            context,
            [
                [x - w / 2, base - h],
                [x - w / 2 + w * 0.55, base - h + 10],
                [x - w / 2 + w * 0.55, base - 10],
                [x - w / 2, base],
            ],
            '#5a3a1e',
        );
        glow(context, [x, base - h / 2], w * 1.6, [255, 240, 170], 0.35);
    } else {
        context.strokeStyle = '#3a2410';
        context.lineWidth = 3;
        for (const [px, py, pw, ph] of [
            [0.12, 0.08, 0.76, 0.36],
            [0.12, 0.54, 0.76, 0.38],
        ] as const)
            context.strokeRect(x - w / 2 + w * px, base - h + h * py, w * pw, h * ph);
        fillEllipse(context, [x + w * 0.36, base - h * 0.5], [5, 5], '#d8b24a');
    }
};

/** A street asleep in lamplight under a sky that is full day, a pale moon still up in it. */
export const paintDayNight: Painter = (context, random, width, height) => {
    const roof = height * 0.5;
    context.fillStyle = vertical(context, roof, [
        [0, '#3a7ac4'],
        [1, '#b8d8f0'],
    ]);
    context.fillRect(0, 0, width, roof);
    for (let cloud = 0; cloud < 7; cloud++) {
        const [x, y] = [random.range(0, width), random.range(roof * 0.2, roof * 0.85)];
        for (let puff = 0; puff < 4; puff++)
            fillEllipse(
                context,
                [x + puff * 18, y + random.range(-5, 5)],
                [random.range(18, 32), random.range(9, 15)],
                'rgba(255, 255, 255, 0.92)',
            );
    }
    fillEllipse(
        context,
        [width * random.range(0.2, 0.8), roof * 0.35],
        [width * 0.03, width * 0.03],
        'rgba(255, 252, 235, 0.75)',
    );
    context.fillStyle = vertical(context, height, [
        [0.5, '#0c1220'],
        [1, '#05070e'],
    ]);
    context.fillRect(0, roof, width, height - roof);
    let x = -4;
    while (x < width) {
        const w = random.range(width * 0.14, width * 0.26);
        const top = roof - random.range(0, height * 0.1);
        context.fillStyle = random.pick(['#0a0e18', '#10141e', '#161a24']);
        context.fillRect(x, top, w, height);
        for (let row = 0; row < 4; row++)
            for (let column = 0; column < 3; column++) {
                context.fillStyle = random.chance(0.45) ? '#ffcf70' : '#161c2a';
                context.fillRect(
                    x + w * (0.12 + column * 0.28),
                    top + height * 0.06 + row * height * 0.1,
                    w * 0.16,
                    height * 0.065,
                );
            }
        x += w + 3;
    }
    const lamp = width * random.range(0.35, 0.65);
    context.fillStyle = '#222';
    context.fillRect(lamp - 2, height * 0.62, 4, height * 0.38);
    fillEllipse(context, [lamp, height * 0.62], [9, 7], '#ffe4a0');
    glow(context, [lamp, height * 0.66], width * 0.28, [255, 210, 120], 0.6);
};

/** A bare bedroom with cloud rolling about its floorboards and gathering at the ceiling, a chair half sunk in it. */
export const paintCloudRoom: Painter = (context, random, width, height) => {
    const [fx0, fx1, fy0, fy1] = [width * 0.14, width * 0.86, height * 0.2, height * 0.74];
    fillPolygon(
        context,
        [
            [0, 0],
            [width, 0],
            [fx1, fy0],
            [fx0, fy0],
        ],
        '#d8d2c0',
    );
    fillPolygon(
        context,
        [
            [0, 0],
            [fx0, fy0],
            [fx0, fy1],
            [0, height],
        ],
        '#9a8a72',
    );
    fillPolygon(
        context,
        [
            [width, 0],
            [fx1, fy0],
            [fx1, fy1],
            [width, height],
        ],
        '#85765f',
    );
    fillPolygon(
        context,
        [
            [0, height],
            [fx0, fy1],
            [fx1, fy1],
            [width, height],
        ],
        '#5a4028',
    );
    const paper = random.pick(['#8a9a8a', '#a8928a', '#9aa0b4']);
    context.fillStyle = paper;
    context.fillRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
    context.fillStyle = 'rgba(255,255,255,0.12)';
    for (let stripe = fx0; stripe < fx1; stripe += 16) context.fillRect(stripe, fy0, 7, fy1 - fy0);
    context.fillStyle = '#e8f0f4';
    context.fillRect(width * 0.58, height * 0.3, width * 0.16, height * 0.26);
    context.fillStyle = '#9ac0e0';
    context.fillRect(width * 0.6, height * 0.32, width * 0.12, height * 0.22);
    context.fillStyle = '#4a3220';
    const chair = width * random.range(0.3, 0.44);
    context.fillRect(chair, height * 0.5, width * 0.1, height * 0.04);
    context.fillRect(chair, height * 0.34, 6, height * 0.2);
    context.fillRect(chair + 2, height * 0.54, 5, height * 0.2);
    context.fillRect(chair + width * 0.09, height * 0.54, 5, height * 0.2);
    const puff = (x: number, y: number, size: number, alpha: number) => {
        for (let lobe = 0; lobe < 6; lobe++)
            fillEllipse(
                context,
                [x + random.range(-size, size), y + random.range(-size * 0.3, size * 0.3)],
                [size * random.range(0.5, 0.9), size * random.range(0.35, 0.6)],
                `rgba(255, 255, 255, ${alpha})`,
            );
    };
    for (let cloud = 0; cloud < 10; cloud++)
        puff(random.range(0, width), height * random.range(0.62, 0.95), width * random.range(0.07, 0.14), 0.7);
    for (let cloud = 0; cloud < 7; cloud++)
        puff(random.range(0, width), height * random.range(0.02, 0.2), width * random.range(0.06, 0.12), 0.8);
    puff(width * random.range(0.4, 0.6), height * 0.4, width * 0.08, 0.5);
    glow(context, [width * 0.66, height * 0.42], width * 0.4, [255, 255, 240], 0.25);
};

/** A chequered plain running to the horizon, a few tall pieces on it and their shadows reaching for the dusk. */
export const paintChessPlain: Painter = (context, random, width, height) => {
    const horizon = height * random.range(0.34, 0.42);
    context.fillStyle = vertical(context, horizon, [
        [0, random.pick(['#6a2a4a', '#2a2a5a', '#7a3a1a'])],
        [1, '#f4b870'],
    ]);
    context.fillRect(0, 0, width, horizon);
    const rows = 18;
    const [columns, vanish] = [14, width / 2 + random.range(-width * 0.1, width * 0.1)];
    for (let row = rows - 1; row >= 0; row--) {
        const t0 = (row / rows) ** 2.2;
        const t1 = ((row + 1) / rows) ** 2.2;
        const [y0, y1] = [horizon + (height - horizon) * t0, horizon + (height - horizon) * t1];
        const [spread0, spread1] = [width * (0.05 + t0 * 4), width * (0.05 + t1 * 4)];
        for (let column = -columns; column < columns; column++) {
            const dark = (column + row) % 2 === 0;
            fillPolygon(
                context,
                [
                    [vanish + (column * spread0) / columns, y0],
                    [vanish + ((column + 1) * spread0) / columns, y0],
                    [vanish + ((column + 1) * spread1) / columns, y1],
                    [vanish + (column * spread1) / columns, y1],
                ],
                dark ? '#14101a' : '#e8dcc4',
            );
        }
    }
    const haze = vertical(context, height, [
        [0.3, 'rgba(244, 184, 112, 0.7)'],
        [0.55, 'rgba(244, 184, 112, 0)'],
    ]);
    context.fillStyle = haze;
    context.fillRect(0, 0, width, height);
    for (let piece = 0; piece < random.integer(3, 5); piece++) {
        const depth = random.range(0.25, 1);
        const [x, foot] = [random.range(width * 0.1, width * 0.9), horizon + (height - horizon) * depth * 0.9];
        const size = height * (0.1 + depth * 0.4);
        const colour = random.chance(0.5) ? '#f2ead8' : '#1a1418';
        fillPolygon(
            context,
            [
                [x, foot],
                [x + size * 1.4, foot + size * 0.05],
                [x + size * 1.5, foot + size * 0.12],
                [x + size * 0.1, foot + size * 0.06],
            ],
            'rgba(20, 8, 20, 0.45)',
        );
        fillPolygon(
            context,
            [
                [x - size * 0.2, foot],
                [x - size * 0.1, foot - size * 0.1],
                [x + size * 0.1, foot - size * 0.1],
                [x + size * 0.2, foot],
            ],
            colour,
        );
        fillPolygon(
            context,
            [
                [x - size * 0.1, foot - size * 0.08],
                [x - size * 0.05, foot - size * 0.65],
                [x + size * 0.05, foot - size * 0.65],
                [x + size * 0.1, foot - size * 0.08],
            ],
            colour,
        );
        fillEllipse(context, [x, foot - size * 0.78], [size * 0.14, size * 0.14], colour);
    }
};

/** A sitter, flat and wide-eyed, among great leaves in every green, a flower or a bird tucked in among them. */
export const paintJungleFigure: Painter = (context, random, width, height) => {
    context.fillStyle = random.pick(['#1a3a2a', '#2a4a30', '#143a3a']);
    context.fillRect(0, 0, width, height);
    const greens = ['#2a6a3a', '#3a8a4a', '#1a5a3a', '#5aa050', '#0e4a30', '#7ab05a'];
    const leaves = (count: number) => {
        for (let leaf = 0; leaf < count; leaf++) {
            const [x, y] = [random.range(0, width), random.range(0, height)];
            const size = random.range(width * 0.12, width * 0.3);
            context.save();
            context.translate(x, y);
            context.rotate(random.range(0, Math.PI * 2));
            fillPolygon(
                context,
                [
                    [0, -size],
                    [size * 0.28, -size * 0.2],
                    [size * 0.2, size * 0.7],
                    [0, size],
                    [-size * 0.2, size * 0.7],
                    [-size * 0.28, -size * 0.2],
                ],
                random.pick(greens),
            );
            context.strokeStyle = 'rgba(10, 40, 20, 0.6)';
            context.lineWidth = 2;
            context.beginPath();
            context.moveTo(0, -size);
            context.lineTo(0, size);
            context.stroke();
            context.restore();
        }
    };
    leaves(18);
    const x = width * random.range(0.42, 0.58);
    fillPolygon(
        context,
        [
            [x - width * 0.26, height],
            [x - width * 0.16, height * 0.58],
            [x + width * 0.16, height * 0.58],
            [x + width * 0.26, height],
        ],
        random.pick(['#d83a2a', '#e8a22a', '#2a5aa8', '#f0e0c8']),
    );
    fillEllipse(context, [x, height * 0.36], [width * 0.12, width * 0.16], '#c89468');
    fillEllipse(context, [x, height * 0.27], [width * 0.125, width * 0.08], '#14100c');
    for (const side of [-1, 1]) {
        fillEllipse(context, [x + side * width * 0.05, height * 0.36], [width * 0.03, width * 0.018], '#f4f0e4');
        fillEllipse(context, [x + side * width * 0.05, height * 0.36], [width * 0.012, width * 0.014], '#14100c');
    }
    fillEllipse(context, [x, height * 0.46], [width * 0.03, width * 0.015], '#a82a2a');
    context.strokeStyle = '#14100c';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x - width * 0.1, height * 0.33);
    context.quadraticCurveTo(x - width * 0.05, height * 0.3, x - width * 0.015, height * 0.33);
    context.moveTo(x + width * 0.1, height * 0.33);
    context.quadraticCurveTo(x + width * 0.05, height * 0.3, x + width * 0.015, height * 0.33);
    context.stroke();
    leaves(7);
    for (let flower = 0; flower < 4; flower++) {
        const [fx, fy] = [random.range(0, width), random.range(0, height * 0.5)];
        for (let petal = 0; petal < 6; petal++)
            fillEllipse(
                context,
                polar([fx, fy], petal, 9),
                [7, 4],
                random.pick(['#f06a8a', '#f4c43a', '#f0f0f0']),
                petal,
            );
        fillEllipse(context, [fx, fy], [5, 5], '#e8a020');
    }
};

/** A figure beside a plain flat horse on a floor of loud diagonal stripes, a window of sky behind. */
export const paintStripedHorse: Painter = (context, random, width, height) => {
    context.fillStyle = random.pick(['#e8d8a8', '#a8c8d8', '#d8a8a0']);
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#7ab4e0';
    context.fillRect(width * 0.62, height * 0.1, width * 0.28, height * 0.34);
    const floor = height * 0.58;
    const [first, second] = random.pick([
        ['#c8281e', '#f0e4c8'],
        ['#1c3a8a', '#e8c42a'],
        ['#2a6a3a', '#f0e4c8'],
    ] as const);
    context.save();
    context.beginPath();
    context.rect(0, floor, width, height - floor);
    context.clip();
    for (let stripe = -width; stripe < width * 2; stripe += width * 0.07) {
        fillPolygon(
            context,
            [
                [stripe, floor],
                [stripe + width * 0.035, floor],
                [stripe + width * 0.035 - width * 0.3, height],
                [stripe - width * 0.3, height],
            ],
            second,
        );
        fillPolygon(
            context,
            [
                [stripe + width * 0.035, floor],
                [stripe + width * 0.07, floor],
                [stripe + width * 0.07 - width * 0.3, height],
                [stripe + width * 0.035 - width * 0.3, height],
            ],
            first,
        );
    }
    context.restore();
    const coat = random.pick(['#f4f0e4', '#8a5a34', '#2a2018']);
    const horse = width * random.range(0.55, 0.7);
    fillEllipse(context, [horse, height * 0.56], [width * 0.2, height * 0.1], coat);
    fillPolygon(
        context,
        [
            [horse - width * 0.12, height * 0.5],
            [horse - width * 0.2, height * 0.3],
            [horse - width * 0.14, height * 0.28],
            [horse - width * 0.02, height * 0.48],
        ],
        coat,
    );
    fillEllipse(context, [horse - width * 0.2, height * 0.28], [width * 0.05, height * 0.04], coat, -0.5);
    context.fillStyle = coat;
    for (const leg of [-0.14, -0.08, 0.1, 0.16])
        context.fillRect(horse + width * leg - 5, height * 0.6, 10, height * 0.3);
    fillPolygon(
        context,
        [
            [horse + width * 0.18, height * 0.52],
            [horse + width * 0.26, height * 0.7],
            [horse + width * 0.2, height * 0.72],
        ],
        '#14100c',
    );
    const figureX = width * random.range(0.2, 0.32);
    figure(
        context,
        figureX,
        height * 0.92,
        height * 0.7,
        { skin: '#d8a070', cloth: random.pick(['#e8a22a', '#d83a8a', '#2a5aa8']), hair: '#14100c' },
        0.01,
    );
    fillEllipse(context, [figureX - 8, height * 0.27], [4, 3], '#14100c');
    fillEllipse(context, [figureX + 8, height * 0.27], [4, 3], '#14100c');
};

/** A still life gone bright and flat: halved watermelons and rinds on a table against a blue wall, black seeds counted out. */
export const paintMelons: Painter = (context, random, width, height) => {
    context.fillStyle = random.pick(['#2a5aa8', '#1a8a8a', '#d86a3a']);
    context.fillRect(0, 0, width, height);
    context.fillStyle = random.pick(['#f0e4c8', '#e8c42a']);
    context.fillRect(0, height * 0.62, width, height * 0.38);
    context.fillStyle = 'rgba(0, 0, 0, 0.15)';
    context.fillRect(0, height * 0.62, width, 5);
    for (let melon = 0; melon < random.integer(2, 4); melon++) {
        const [x, y] = [width * random.range(0.15, 0.85), height * random.range(0.6, 0.82)];
        const radius = width * random.range(0.1, 0.17);
        context.fillStyle = '#1a5a2a';
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI);
        context.fill();
        context.fillStyle = '#e8f0c8';
        context.beginPath();
        context.arc(x, y, radius * 0.92, 0, Math.PI);
        context.fill();
        context.fillStyle = '#e8283a';
        context.beginPath();
        context.arc(x, y, radius * 0.8, 0, Math.PI);
        context.fill();
        context.fillStyle = '#14100c';
        for (let seed = 0; seed < 8; seed++)
            fillEllipse(
                context,
                [x + random.range(-0.6, 0.6) * radius, y + random.range(0.1, 0.65) * radius],
                [3, 5],
                '#14100c',
                random.range(-0.5, 0.5),
            );
        fillEllipse(context, [x + radius * 1.2, y + radius * 0.05], [radius * 0.5, radius * 0.07], '#e8283a');
    }
    for (let leaf = 0; leaf < 3; leaf++)
        fillEllipse(
            context,
            [random.range(0, width), random.range(height * 0.1, height * 0.5)],
            [width * 0.09, height * 0.03],
            random.pick(['#3a8a4a', '#7ab05a']),
            random.range(-0.7, 0.7),
        );
};
