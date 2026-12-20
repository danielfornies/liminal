import { hash, SeededRandom } from '../../shared/random';
import {
    paintBiomorphs,
    paintChevrons,
    paintDots,
    paintFacets,
    paintFloatingShapes,
    paintGridBlocks,
    paintOpWaves,
    paintPours,
    paintTargets,
} from './abstractPaintings';
import {
    paintBaroque,
    paintBattle,
    paintBlackFigures,
    paintCourtGroup,
    paintGoldPanel,
    paintMythology,
    paintNightCity,
    paintPanelScene,
    paintPastoral,
    paintSeaStorm,
    paintVanitas,
    paintWinterSkaters,
} from './classicPaintings';
import { writeRgb } from './colors';
import { type Canvas2D, fillPolygon, type Painter, silhouette, vertical } from './paintingKit';
import {
    paintArcadedPiazza,
    paintChessPlain,
    paintCloudRoom,
    paintDayNight,
    paintDraped,
    paintFloatingRock,
    paintGiantFruit,
    paintHiddenFace,
    paintJungleFigure,
    paintLoneDoor,
    paintMelons,
    paintStripedHorse,
} from './surrealPaintings';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** What the old masters painted: portraits and still lifes, storms, battles, a gold-ground saint. */
export const classicPaintingSubjects = [
    'portrait',
    'shore',
    'window',
    'house',
    'horse',
    'table',
    'crowd',
    'vanitas',
    'seaStorm',
    'mythology',
    'courtGroup',
    'goldPanel',
    'pastoral',
    'battle',
    'blackFigures',
    'winterSkaters',
    'nightCity',
    'baroque',
    'panelScene',
] as const;

/** Dreams painted plainly: rooms, plains and skies that cannot be. */
export const surrealPaintingSubjects = [
    'corridor',
    'stairs',
    'moon',
    'pool',
    'draped',
    'floatingRock',
    'hiddenFace',
    'giantFruit',
    'arcadedPiazza',
    'loneDoor',
    'dayNight',
    'cloudRoom',
    'chessPlain',
    'jungleFigure',
    'stripedHorse',
    'melons',
] as const;

/** Colour, line and shape with nothing in them to recognise. */
export const abstractPaintingSubjects = [
    'colourField',
    'stripes',
    'squares',
    'monochrome',
    'gesture',
    'gridBlocks',
    'targets',
    'opWaves',
    'facets',
    'floatingShapes',
    'pours',
    'dots',
    'chevrons',
    'biomorphs',
] as const;

/**
 * The subjects the places before the galleries hang (palace, hotel, office, homes): where nothing asks for a
 * canvas they keep the first, so that no place already built changes. Galleries ask, or hang the others.
 */
export const firstCanvasSubjects: readonly PaintingSubject[] = [
    'portrait',
    'corridor',
    'shore',
    'window',
    'house',
    'horse',
    'stairs',
    'table',
    'moon',
    'pool',
    'crowd',
];

/** The scenes a painting may hold. */
export type PaintingSubject =
    | (typeof classicPaintingSubjects)[number]
    | (typeof surrealPaintingSubjects)[number]
    | (typeof abstractPaintingSubjects)[number];

/** A sitter in a dark coat against umber, their face left unpainted: a smooth pale oval. */
const paintPortrait = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = vertical(context, height, [
        [0, '#2a2018'],
        [0.6, '#3b2c1f'],
        [1, '#1a130e'],
    ]);
    context.fillRect(0, 0, width, height);
    const glow = context.createRadialGradient(width * 0.45, height * 0.35, 0, width * 0.45, height * 0.35, width * 0.6);
    glow.addColorStop(0, 'rgba(120, 90, 55, 0.55)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
    const cx = width * random.range(0.46, 0.54);
    context.fillStyle = random.pick(['#141516', '#1d1a24', '#2a1717']);
    context.beginPath();
    context.moveTo(cx - width * 0.42, height);
    context.quadraticCurveTo(cx - width * 0.36, height * 0.58, cx - width * 0.1, height * 0.55);
    context.lineTo(cx + width * 0.1, height * 0.55);
    context.quadraticCurveTo(cx + width * 0.36, height * 0.58, cx + width * 0.42, height);
    context.fill();
    context.fillStyle = '#d8c8b0';
    context.fillRect(cx - width * 0.045, height * 0.47, width * 0.09, height * 0.1);
    context.fillStyle = '#efe3cf';
    context.beginPath();
    context.moveTo(cx - width * 0.08, height * 0.56);
    context.lineTo(cx, height * 0.64);
    context.lineTo(cx + width * 0.08, height * 0.56);
    context.fill();
    const face = context.createRadialGradient(cx - width * 0.03, height * 0.32, 0, cx, height * 0.34, width * 0.16);
    face.addColorStop(0, '#f1e2cc');
    face.addColorStop(1, '#a88d70');
    context.fillStyle = face;
    context.beginPath();
    context.ellipse(cx, height * 0.34, width * 0.13, height * 0.13, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = random.pick(['#2a1c12', '#6b5a48', '#1a1410']);
    context.beginPath();
    context.ellipse(cx, height * 0.25, width * 0.14, height * 0.07, 0, Math.PI, Math.PI * 2);
    context.fill();
};

/** The ceiling, walls and floor of a corridor in one-point perspective, closing in on the rect `far`. */
const paintCorridorBox = (
    context: Canvas2D,
    width: number,
    height: number,
    far: { x0: number; x1: number; y0: number; y1: number },
    wall: string,
) => {
    const near = { x0: 0, x1: width, y0: 0, y1: height };
    // Each surface runs from two corners of the picture's edge to the matching corners of the far end.
    const surfaces: [keyof typeof near, keyof typeof near, keyof typeof near, keyof typeof near, string][] = [
        ['x0', 'y0', 'x1', 'y0', '#d9d2b8'],
        ['x0', 'y0', 'x0', 'y1', wall],
        ['x1', 'y0', 'x1', 'y1', wall],
        ['x0', 'y1', 'x1', 'y1', '#6f6650'],
    ];
    for (const [ax, ay, bx, by, color] of surfaces)
        fillPolygon(
            context,
            [
                [near[ax], near[ay]],
                [near[bx], near[by]],
                [far[bx], far[by]],
                [far[ax], far[ay]],
            ],
            color,
        );
};

/** A corridor running away under a row of lights, a door at its far end, ajar and lit. */
const paintCorridor = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    const [vx, vy] = [width * random.range(0.45, 0.55), height * 0.52];
    const far = { x0: vx - width * 0.07, x1: vx + width * 0.07, y0: vy - height * 0.12, y1: vy + height * 0.1 };
    const wall = random.pick(['#bfae6e', '#9fa58a', '#c4b8a0']);
    paintCorridorBox(context, width, height, far, wall);
    context.fillStyle = '#4a4436';
    context.fillRect(far.x0, far.y0, far.x1 - far.x0, far.y1 - far.y0);
    const door = { x: vx - width * 0.025, w: width * 0.05, y: far.y1 - height * 0.15 };
    context.fillStyle = '#fff6dc';
    context.fillRect(door.x, door.y, door.w, far.y1 - door.y);
    for (let light = 0; light < 6; light++) {
        const t = 1 - light / 6;
        const y = vy - (vy - far.y0) - t * t * height * 0.4;
        const half = width * (0.02 + t * t * 0.08);
        context.fillStyle = '#fffbea';
        context.fillRect(vx - half, Math.max(0, y), half * 2, Math.max(2, t * t * height * 0.025));
    }
    const shade = context.createRadialGradient(vx, vy, width * 0.05, vx, vy, width * 0.8);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(1, 'rgba(20, 16, 8, 0.55)');
    context.fillStyle = shade;
    context.fillRect(0, 0, width, height);
};

/** A grey sea at dusk under a low sky, someone standing at the water's edge with their back to us. */
const paintShore = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    const horizon = height * random.range(0.42, 0.55);
    context.fillStyle = vertical(context, horizon, [
        [0, '#3e4656'],
        [0.7, '#9d8f8a'],
        [1, '#d7b79a'],
    ]);
    context.fillRect(0, 0, width, horizon);
    context.fillStyle = vertical(context, height, [
        [0, '#3c4c55'],
        [1, '#1b2226'],
    ]);
    context.fillRect(0, horizon, width, height - horizon);
    context.fillStyle = 'rgba(230, 210, 180, 0.35)';
    for (let streak = 0; streak < 18; streak++) {
        const y = horizon + random.range(0.01, 0.4) * (height - horizon);
        context.fillRect(random.range(0, width), y, random.range(20, 90), 1.5);
    }
    const beach = height * 0.82;
    context.fillStyle = '#6d6252';
    context.fillRect(0, beach, width, height - beach);
    silhouette(context, width * random.range(0.3, 0.7), beach + height * 0.04, height * 0.3, '#16130f');
};

/** A dark room, a tall window full of white light, and a figure standing in it. */
const paintWindow = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = vertical(context, height, [
        [0, '#1c1a18'],
        [1, '#0d0c0b'],
    ]);
    context.fillRect(0, 0, width, height);
    const [x0, x1, y0, y1] = [width * 0.3, width * 0.7, height * 0.12, height * 0.78];
    context.fillStyle = '#f4efe2';
    context.fillRect(x0, y0, x1 - x0, y1 - y0);
    context.fillStyle = '#2a2622';
    context.fillRect((x0 + x1) / 2 - 3, y0, 6, y1 - y0);
    context.fillRect(x0, (y0 + y1) * 0.45, x1 - x0, 5);
    context.fillStyle = 'rgba(244, 239, 226, 0.12)';
    context.beginPath();
    context.moveTo(x0, y1);
    context.lineTo(x1, y1);
    context.lineTo(width * 0.95, height);
    context.lineTo(width * 0.05, height);
    context.fill();
    if (random.chance(0.8))
        silhouette(context, width * random.range(0.42, 0.58), y1 + height * 0.04, height * 0.5, '#0b0a09');
};

/** A house at night across a dark field, one window lit upstairs. */
const paintHouse = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = vertical(context, height, [
        [0, '#0d1220'],
        [0.6, '#1d2638'],
        [1, '#11140f'],
    ]);
    context.fillRect(0, 0, width, height);
    const ground = height * 0.68;
    context.fillStyle = '#151a12';
    context.fillRect(0, ground, width, height - ground);
    const [hx, hw, hh] = [width * random.range(0.35, 0.6), width * 0.22, height * 0.22];
    context.fillStyle = '#0a0c0d';
    context.fillRect(hx - hw / 2, ground - hh, hw, hh);
    context.beginPath();
    context.moveTo(hx - hw / 2 - 6, ground - hh);
    context.lineTo(hx, ground - hh - height * 0.12);
    context.lineTo(hx + hw / 2 + 6, ground - hh);
    context.fill();
    const lit = random.integer(0, 2);
    for (let window = 0; window < 3; window++) {
        context.fillStyle = window === lit ? '#ffd88a' : '#151718';
        context.fillRect(hx - hw / 2 + hw * (0.15 + window * 0.28), ground - hh * 0.8, hw * 0.14, hh * 0.24);
    }
    context.fillStyle = 'rgba(255, 216, 138, 0.08)';
    context.beginPath();
    context.arc(hx, ground - hh * 0.6, width * 0.25, 0, Math.PI * 2);
    context.fill();
};

/** A pale horse standing alone in a dusk field, its head down, a fence going off into the dark. */
const paintHorse = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = vertical(context, height, [
        [0, '#5a4f63'],
        [0.55, '#c9a78a'],
        [0.56, '#3a3b2a'],
        [1, '#15170f'],
    ]);
    context.fillRect(0, 0, width, height);
    const ground = height * 0.64;
    const [x, scale] = [width * random.range(0.4, 0.6), height * 0.3];
    context.fillStyle = '#e4ddd0';
    context.beginPath();
    context.ellipse(x, ground - scale * 0.55, scale * 0.55, scale * 0.22, 0, 0, Math.PI * 2);
    context.fill();
    for (const leg of [-0.4, -0.28, 0.28, 0.4])
        context.fillRect(x + leg * scale - 3, ground - scale * 0.5, 6, scale * 0.5);
    fillPolygon(
        context,
        [
            [x + scale * 0.4, ground - scale * 0.65],
            [x + scale * 0.7, ground - scale * 0.2],
            [x + scale * 0.8, ground - scale * 0.15],
            [x + scale * 0.62, ground - scale * 0.12],
            [x + scale * 0.35, ground - scale * 0.5],
        ],
        '#e4ddd0',
    );
    context.fillStyle = '#2c2a22';
    for (let post = 0; post < 7; post++) {
        const t = post / 7;
        context.fillRect(width * (0.05 + t * 0.35), ground - height * (0.1 - t * 0.04), 5, height * (0.1 - t * 0.04));
    }
};

/** A flight of stairs climbing in the dark to a door with light round its edges. */
const paintStairs = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = '#120f0d';
    context.fillRect(0, 0, width, height);
    const steps = random.integer(9, 14);
    for (let step = 0; step < steps; step++) {
        const t = step / steps;
        const w = width * (0.7 - t * 0.4);
        const y = height * (0.95 - t * 0.55);
        context.fillStyle = `rgb(${Math.round(60 - t * 20)}, ${Math.round(52 - t * 20)}, ${Math.round(44 - t * 10)})`;
        context.fillRect((width - w) / 2, y, w, height * 0.05);
    }
    const door = { x: width * 0.44, y: height * 0.28, w: width * 0.12, h: height * 0.18 };
    const glow = context.createRadialGradient(width / 2, door.y + door.h, 0, width / 2, door.y + door.h, width * 0.5);
    glow.addColorStop(0, 'rgba(255, 226, 160, 0.6)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#fff2cc';
    context.fillRect(door.x, door.y, door.w, door.h);
};

/** A table laid for a meal, one chair pulled out, the plates cold, a window gone dark behind. */
const paintTable = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = '#231a14';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#0f1520';
    context.fillRect(width * 0.62, height * 0.12, width * 0.26, height * 0.38);
    context.fillStyle = '#5c4533';
    context.fillRect(width * 0.08, height * 0.58, width * 0.84, height * 0.06);
    context.fillRect(width * 0.14, height * 0.64, 8, height * 0.3);
    context.fillRect(width * 0.84, height * 0.64, 8, height * 0.3);
    const plates = random.integer(3, 5);
    for (let plate = 0; plate < plates; plate++) {
        context.fillStyle = '#d8d0bf';
        context.beginPath();
        context.ellipse(
            width * (0.2 + (plate / plates) * 0.62),
            height * 0.585,
            width * 0.04,
            height * 0.012,
            0,
            0,
            Math.PI * 2,
        );
        context.fill();
    }
    context.fillStyle = '#3d2e22';
    const chair = width * random.range(0.3, 0.6);
    context.fillRect(chair, height * 0.68, width * 0.1, 6);
    context.fillRect(chair, height * 0.52, 6, height * 0.16);
    context.fillRect(chair, height * 0.68, 5, height * 0.24);
    context.fillRect(chair + width * 0.1, height * 0.68, 5, height * 0.24);
    context.fillStyle = 'rgba(255, 190, 110, 0.25)';
    context.beginPath();
    context.arc(width * 0.5, height * 0.45, width * 0.18, 0, Math.PI * 2);
    context.fill();
};

/** One bare tree on a bare hill under a moon too large and too near. */
const paintMoon = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = vertical(context, height, [
        [0, '#0a0d1c'],
        [1, '#232a40'],
    ]);
    context.fillRect(0, 0, width, height);
    const moon = { x: width * random.range(0.4, 0.6), y: height * 0.38, r: width * 0.3 };
    const halo = context.createRadialGradient(moon.x, moon.y, moon.r * 0.9, moon.x, moon.y, moon.r * 1.8);
    halo.addColorStop(0, 'rgba(230, 230, 210, 0.3)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = halo;
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#e8e4d2';
    context.beginPath();
    context.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(150, 146, 130, 0.35)';
    for (let crater = 0; crater < 9; crater++) {
        context.beginPath();
        context.arc(
            moon.x + random.range(-0.7, 0.7) * moon.r,
            moon.y + random.range(-0.7, 0.7) * moon.r,
            random.range(4, 16),
            0,
            Math.PI * 2,
        );
        context.fill();
    }
    context.fillStyle = '#07080c';
    context.beginPath();
    context.ellipse(width * 0.5, height * 1.02, width * 0.7, height * 0.2, 0, Math.PI, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#07080c';
    context.lineWidth = 7;
    const [tx, ty] = [width * random.range(0.25, 0.75), height * 0.84];
    context.beginPath();
    context.moveTo(tx, ty);
    context.lineTo(tx, ty - height * 0.22);
    context.stroke();
    context.lineWidth = 3;
    for (let branch = 0; branch < 7; branch++) {
        const y = ty - height * (0.06 + branch * 0.03);
        const side = branch % 2 ? 1 : -1;
        context.beginPath();
        context.moveTo(tx, y);
        context.lineTo(tx + side * width * random.range(0.04, 0.1), y - height * random.range(0.03, 0.07));
        context.stroke();
    }
};

/** A still blue pool from above, a ladder going down into it, nobody swimming. */
const paintPool = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = '#d6d2c4';
    context.fillRect(0, 0, width, height);
    const edge = { x: width * 0.1, y: height * 0.12, w: width * 0.8, h: height * 0.76 };
    const water = vertical(context, height, [
        [0, '#5cc2cf'],
        [1, '#2a7f98'],
    ]);
    context.fillStyle = water;
    context.fillRect(edge.x, edge.y, edge.w, edge.h);
    context.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    context.lineWidth = 2;
    for (let line = 0; line < 14; line++) {
        const y = edge.y + random.range(0, edge.h);
        context.beginPath();
        context.moveTo(edge.x + random.range(0, edge.w * 0.5), y);
        context.quadraticCurveTo(
            edge.x + edge.w * 0.5,
            y + random.range(-8, 8),
            edge.x + edge.w * random.range(0.6, 1),
            y,
        );
        context.stroke();
    }
    context.strokeStyle = '#aab0b4';
    context.lineWidth = 5;
    const lx = edge.x + edge.w * random.range(0.2, 0.8);
    for (const dx of [-8, 8]) {
        context.beginPath();
        context.moveTo(lx + dx, edge.y - 10);
        context.lineTo(lx + dx, edge.y + edge.h * 0.3);
        context.stroke();
    }
    for (let rung = 0; rung < 4; rung++) {
        context.beginPath();
        context.moveTo(lx - 8, edge.y + rung * 22);
        context.lineTo(lx + 8, edge.y + rung * 22);
        context.stroke();
    }
};

/** Rows of people in dark coats from behind, all looking at something beyond the frame, and one looking out. */
const paintCrowd = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = vertical(context, height, [
        [0, '#b8a98c'],
        [1, '#6d604d'],
    ]);
    context.fillRect(0, 0, width, height);
    const odd = random.integer(0, 11);
    for (let row = 0; row < 3; row++)
        for (let column = 0; column < 4; column++) {
            const index = row * 4 + column;
            const x = width * (0.14 + column * 0.24) + random.range(-8, 8) + (row % 2) * 14;
            const size = height * (0.34 + row * 0.1);
            silhouette(context, x, height * (0.5 + row * 0.22), size, random.pick(['#141211', '#1f1a1a', '#16181c']));
            if (index === odd) {
                context.fillStyle = '#e4d6bd';
                context.beginPath();
                context.ellipse(
                    x,
                    height * (0.5 + row * 0.22) - size * 0.925,
                    size * 0.065,
                    size * 0.075,
                    0,
                    0,
                    Math.PI * 2,
                );
                context.fill();
            }
        }
};

const contemporaryPalettes = [
    ['#c8402c', '#e9a23a', '#2a2a30'],
    ['#2f4f8f', '#d8d4c8', '#b8332a'],
    ['#1f6f5f', '#e8c84a', '#f1ece0'],
    ['#6a2a6e', '#e86a8a', '#f4d8a8'],
    ['#101018', '#d63a2a', '#8a8a92'],
] as const;

/** Two or three soft-edged bars of colour floating one over another on a stained ground. */
const paintColourField = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    const [ground, first, second] = random.pick(contemporaryPalettes);
    context.fillStyle = ground;
    context.fillRect(0, 0, width, height);
    context.filter = 'blur(6px)';
    const bars = random.integer(2, 3);
    let top = height * 0.07;
    for (let bar = 0; bar < bars; bar++) {
        const thickness = (height * 0.86) / bars - height * 0.04;
        context.fillStyle = bar % 2 ? second : first;
        context.fillRect(width * 0.08, top, width * 0.84, thickness);
        top += thickness + height * 0.04;
    }
    context.filter = 'none';
};

/** Vertical stripes of several widths in a few colours, as if unrolled from a bolt of cloth. */
const paintStripes = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    const colours = random.pick(contemporaryPalettes);
    let left = 0;
    while (left < width) {
        const stripe = random.range(width * 0.025, width * 0.14);
        context.fillStyle = random.chance(0.3) ? '#efeae0' : random.pick(colours);
        context.fillRect(left, 0, stripe, height);
        left += stripe;
    }
};

/** A grid of squares, each its own colour, ruled off by thin white lines. */
const paintSquares = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    const colours = random.pick(contemporaryPalettes);
    const [columns, rows] = [random.integer(4, 7), random.integer(3, 5)];
    context.fillStyle = '#efeae0';
    context.fillRect(0, 0, width, height);
    for (let column = 0; column < columns; column++)
        for (let row = 0; row < rows; row++) {
            context.fillStyle = random.chance(0.2) ? '#efeae0' : random.pick(colours);
            context.fillRect(
                (column * width) / columns + 3,
                (row * height) / rows + 3,
                width / columns - 6,
                height / rows - 6,
            );
        }
};

/** One colour from edge to edge, a little lighter towards the middle where the roller passed twice. */
const paintMonochrome = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    const colour = random.pick(['#c8402c', '#1c2a5a', '#e8e4da', '#101014', '#d6b23a']);
    context.fillStyle = colour;
    context.fillRect(0, 0, width, height);
    const sheen = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width * 0.7);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
    sheen.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
    context.fillStyle = sheen;
    context.fillRect(0, 0, width, height);
};

/** A few broad strokes of one dark colour thrown across white, and a scatter of drips. */
const paintGesture = (context: Canvas2D, random: SeededRandom, width: number, height: number) => {
    context.fillStyle = '#ece8de';
    context.fillRect(0, 0, width, height);
    context.lineCap = 'round';
    context.strokeStyle = random.pick(['#14141a', '#a82a1e', '#1c2a5a']);
    for (let stroke = 0; stroke < random.integer(2, 4); stroke++) {
        context.lineWidth = random.range(10, 26);
        context.beginPath();
        context.moveTo(width * random.range(0.05, 0.4), height * random.range(0.1, 0.9));
        context.bezierCurveTo(
            width * random.range(0.2, 0.8),
            height * random.range(-0.2, 1.2),
            width * random.range(0.2, 0.8),
            height * random.range(-0.2, 1.2),
            width * random.range(0.6, 0.95),
            height * random.range(0.1, 0.9),
        );
        context.stroke();
    }
    context.fillStyle = context.strokeStyle;
    for (let drip = 0; drip < 18; drip++) {
        context.beginPath();
        context.arc(random.range(0, width), random.range(0, height), random.range(1, 4), 0, Math.PI * 2);
        context.fill();
    }
};

const painters = {
    portrait: paintPortrait,
    corridor: paintCorridor,
    shore: paintShore,
    window: paintWindow,
    house: paintHouse,
    horse: paintHorse,
    stairs: paintStairs,
    table: paintTable,
    moon: paintMoon,
    pool: paintPool,
    crowd: paintCrowd,
    colourField: paintColourField,
    stripes: paintStripes,
    squares: paintSquares,
    monochrome: paintMonochrome,
    gesture: paintGesture,
    vanitas: paintVanitas,
    seaStorm: paintSeaStorm,
    mythology: paintMythology,
    courtGroup: paintCourtGroup,
    goldPanel: paintGoldPanel,
    pastoral: paintPastoral,
    battle: paintBattle,
    blackFigures: paintBlackFigures,
    winterSkaters: paintWinterSkaters,
    nightCity: paintNightCity,
    baroque: paintBaroque,
    panelScene: paintPanelScene,
    draped: paintDraped,
    floatingRock: paintFloatingRock,
    hiddenFace: paintHiddenFace,
    giantFruit: paintGiantFruit,
    arcadedPiazza: paintArcadedPiazza,
    loneDoor: paintLoneDoor,
    dayNight: paintDayNight,
    cloudRoom: paintCloudRoom,
    chessPlain: paintChessPlain,
    jungleFigure: paintJungleFigure,
    stripedHorse: paintStripedHorse,
    melons: paintMelons,
    gridBlocks: paintGridBlocks,
    targets: paintTargets,
    opWaves: paintOpWaves,
    facets: paintFacets,
    floatingShapes: paintFloatingShapes,
    pours: paintPours,
    dots: paintDots,
    chevrons: paintChevrons,
    biomorphs: paintBiomorphs,
} as const satisfies Record<PaintingSubject, Painter>;

/** Proportions of each subject's canvas, width over height. */
export const paintingAspect: Record<PaintingSubject, number> = {
    portrait: 0.78,
    corridor: 1.3,
    shore: 1.5,
    window: 0.75,
    house: 1.4,
    horse: 1.4,
    stairs: 0.8,
    table: 1.3,
    moon: 0.9,
    pool: 1.2,
    crowd: 1.35,
    colourField: 0.8,
    stripes: 1.2,
    squares: 1.4,
    monochrome: 1,
    gesture: 1.3,
    vanitas: 0.85,
    seaStorm: 1.45,
    mythology: 1.3,
    courtGroup: 1.5,
    goldPanel: 0.7,
    pastoral: 1.4,
    battle: 1.6,
    blackFigures: 1.2,
    winterSkaters: 1.4,
    nightCity: 1.3,
    baroque: 1.35,
    panelScene: 0.9,
    draped: 1.4,
    floatingRock: 1,
    hiddenFace: 0.8,
    giantFruit: 1.2,
    arcadedPiazza: 1.3,
    loneDoor: 0.75,
    dayNight: 1.2,
    cloudRoom: 1,
    chessPlain: 1.5,
    jungleFigure: 0.8,
    stripedHorse: 1.2,
    melons: 1.25,
    gridBlocks: 1,
    targets: 1,
    opWaves: 1,
    facets: 0.8,
    floatingShapes: 1,
    pours: 1.2,
    dots: 1.2,
    chevrons: 1.3,
    biomorphs: 1.1,
};

const defaultRows = 384;

/**
 * Rows of texels where a canvas is worth more than the usual 384: the hard edges of an abstract picture, and
 * the scenes that galleries hang largest.
 */
const paintingRows: Partial<Record<PaintingSubject, number>> = {
    gridBlocks: 640,
    targets: 640,
    opWaves: 640,
    chevrons: 640,
    floatingShapes: 640,
    seaStorm: 512,
    baroque: 640,
    panelScene: 512,
    mythology: 512,
    courtGroup: 512,
    battle: 512,
    pastoral: 512,
    winterSkaters: 512,
    goldPanel: 512,
    pours: 512,
    dots: 512,
    facets: 512,
};

/** The scene of `subject` painted flat, before varnish: the canvas and its width in texels. */
export const paintScene = (
    subject: PaintingSubject,
    seed: number,
): { context: Canvas2D; columns: number; rows: number } => {
    const rows = paintingRows[subject] ?? defaultRows;
    const columns = Math.round((rows * paintingAspect[subject]) / 32) * 32;
    const context = new OffscreenCanvas(columns, rows).getContext('2d');
    if (!context) throw new Error('2D canvas unavailable');

    painters[subject](context, new SeededRandom(seed), columns, rows);
    return { context, columns, rows };
};

/**
 * An oil painting of `subject`: the scene, darkened by old varnish, with brush strokes raised in its
 * relief and a little craquelure.
 */
export const paintingTexture = (subject: PaintingSubject, seed: number): TextureSet => {
    const { context, columns, rows } = paintScene(subject, seed);
    const pixels = context.getImageData(0, 0, columns, rows).data;
    const canvas = new TexelCanvas(columns, rows, true).paint((texel, { x, y }) => {
        const index = ((rows - 1 - y) * columns + x) * 4;
        const stroke = hash(seed, Math.floor(x / 5), Math.floor(y / 2) + (Math.floor(x / 5) % 3)) / 4294967296;
        const crack = hash(seed, x >> 4, y >> 4) % 37 === 0 && (x + y) % 16 === 0;
        const shade = (crack ? 0.6 : 1) * (0.9 + stroke * 0.12);
        writeRgb(
            texel.color,
            [pixels[index] / 255, (pixels[index + 1] / 255) * 0.98, (pixels[index + 2] / 255) * 0.9],
            shade,
        );
        texel.relief = 0.4 + stroke * 0.35 - (crack ? 0.3 : 0);
        texel.roughness = 0.45 + stroke * 0.2;
    });
    return canvas.toTextureSet(2);
};

/** Every subject there is. */
export const paintingSubjectIds: readonly PaintingSubject[] = [
    ...classicPaintingSubjects,
    ...surrealPaintingSubjects,
    ...abstractPaintingSubjects,
];
