import { hash, SeededRandom } from '../../shared/random';
import { writeRgb } from './colors';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** The scenes a painting may hold. Each is dim, a little too quiet, and has someone, or no one, in it. */
export type PaintingSubject = 'portrait' | 'corridor' | 'shore' | 'window' | 'house';

type Canvas2D = OffscreenCanvasRenderingContext2D;

const vertical = (context: Canvas2D, height: number, stops: [number, string][]) => {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    return gradient;
};

/** A person seen from behind or in shadow: shoulders, a head, nothing else. */
const silhouette = (context: Canvas2D, x: number, foot: number, height: number, color: string) => {
    const head = height * 0.075;
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, foot - height + head, head * 0.85, head, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(x - height * 0.13, foot - height * 0.78);
    context.quadraticCurveTo(x, foot - height * 0.86, x + height * 0.13, foot - height * 0.78);
    context.lineTo(x + height * 0.1, foot - height * 0.42);
    context.lineTo(x + height * 0.07, foot);
    context.lineTo(x - height * 0.07, foot);
    context.lineTo(x - height * 0.1, foot - height * 0.42);
    context.closePath();
    context.fill();
};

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

const fillPolygon = (context: Canvas2D, points: readonly [number, number][], color: string) => {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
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

const painters = {
    portrait: paintPortrait,
    corridor: paintCorridor,
    shore: paintShore,
    window: paintWindow,
    house: paintHouse,
};

/** Proportions of each subject's canvas, width over height. */
export const paintingAspect: Record<PaintingSubject, number> = {
    portrait: 0.78,
    corridor: 1.3,
    shore: 1.5,
    window: 0.75,
    house: 1.4,
};

/**
 * An oil painting of `subject`: the scene, darkened by old varnish, with brush strokes raised in its
 * relief and a little craquelure.
 */
export const paintingTexture = (subject: PaintingSubject, seed: number): TextureSet => {
    const rows = 384;
    const columns = Math.round((rows * paintingAspect[subject]) / 32) * 32;
    const context = new OffscreenCanvas(columns, rows).getContext('2d');
    if (!context) throw new Error('2D canvas unavailable');

    painters[subject](context, new SeededRandom(seed), columns, rows);
    const pixels = context.getImageData(0, 0, columns, rows).data;
    const canvas = new TexelCanvas(columns, rows).paint((texel, { x, y }) => {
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
