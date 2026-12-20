import type { SeededRandom } from '../../shared/random';
import { mixRgb, type Rgb, rgbFromHex } from './colors';
import { type Canvas2D, fillEllipse, fillPolygon, type Point } from './paintingKit';

const css = ([r, g, b]: Rgb, alpha = 1) =>
    `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;

/** `colour` darkened by `amount` (0 to 1) towards a warm umber. */
export const shade = (colour: string, amount: number, alpha = 1): string =>
    css(mixRgb(rgbFromHex(colour), [0.09, 0.06, 0.03], amount), alpha);

/** `colour` lifted by `amount` (0 to 1) towards warm light. */
export const lift = (colour: string, amount: number, alpha = 1): string =>
    css(mixRgb(rgbFromHex(colour), [1, 0.93, 0.78], amount), alpha);

/** A gradient across a shape, lit from `light` (-1 for the left, 1 for the right) and shadowed on the far side. */
const modelled = (context: Canvas2D, colour: string, [x0, x1]: Point, light: number): CanvasGradient => {
    const gradient = context.createLinearGradient(light > 0 ? x1 : x0, 0, light > 0 ? x0 : x1, 0);
    gradient.addColorStop(0, lift(colour, 0.28));
    gradient.addColorStop(0.45, colour);
    gradient.addColorStop(1, shade(colour, 0.55));
    return gradient;
};

/** A limb: a round tube from `from` through a bend to `to`, shadowed on one side and lit on the other. */
export const limb = (context: Canvas2D, from: Point, to: Point, bend: number, width: number, colour: string) => {
    const middle: Point = [(from[0] + to[0]) / 2 + bend, (from[1] + to[1]) / 2];
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = shade(colour, 0.5);
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(...from);
    context.quadraticCurveTo(...middle, ...to);
    context.stroke();
    context.strokeStyle = colour;
    context.lineWidth = width * 0.72;
    context.beginPath();
    context.moveTo(from[0] - width * 0.08, from[1]);
    context.quadraticCurveTo(middle[0] - width * 0.08, middle[1], to[0] - width * 0.08, to[1]);
    context.stroke();
    context.strokeStyle = lift(colour, 0.35, 0.7);
    context.lineWidth = width * 0.25;
    context.beginPath();
    context.moveTo(from[0] - width * 0.2, from[1]);
    context.quadraticCurveTo(middle[0] - width * 0.2, middle[1], to[0] - width * 0.2, to[1]);
    context.stroke();
};

/** Fold lines running down a cloth from `top` to `hem`, dark in the hollows and bright on the ridges. */
export const folds = (
    context: Canvas2D,
    random: SeededRandom,
    colour: string,
    [x0, x1]: Point,
    top: number,
    hem: number,
    count: number,
) => {
    context.lineCap = 'round';
    for (let fold = 0; fold < count; fold++) {
        const t = (fold + random.range(0.1, 0.9)) / count;
        const [xTop, xHem] = [x0 + (x1 - x0) * (0.2 + t * 0.6), x0 + (x1 - x0) * (t + random.range(-0.1, 0.1))];
        const sway = random.range(-0.08, 0.08) * (x1 - x0);
        context.strokeStyle = shade(colour, 0.6, 0.45);
        context.lineWidth = Math.max(1.5, (x1 - x0) * 0.04);
        context.beginPath();
        context.moveTo(xTop, top + (hem - top) * random.range(0, 0.2));
        context.quadraticCurveTo((xTop + xHem) / 2 + sway, (top + hem) / 2, xHem, hem);
        context.stroke();
        context.strokeStyle = lift(colour, 0.4, 0.3);
        context.lineWidth = Math.max(1, (x1 - x0) * 0.025);
        context.beginPath();
        context.moveTo(xTop + 3, top + (hem - top) * 0.1);
        context.quadraticCurveTo((xTop + xHem) / 2 + sway + 3, (top + hem) / 2, xHem + 3, hem);
        context.stroke();
    }
};

export type FaceOptions = {
    skin: string;
    /** -1 for light from the left, 1 from the right. */
    light: number;
    /** 0 for young, 1 for old: lines and hollows. */
    age?: number;
    hair?: string;
    /** A cap or hat colour covering the top of the head, if any. */
    cap?: string;
    beard?: boolean;
    woman?: boolean;
};

/** A head `height` tall: shadowed eye sockets, a nose in shade, a lit cheek and a small dark mouth. */
export const paintFace = (context: Canvas2D, [x, y]: Point, height: number, options: FaceOptions) => {
    const { skin, light, age = 0.3 } = options;
    const width = height * 0.74;
    const head = context.createRadialGradient(
        x + light * width * 0.25,
        y - height * 0.1,
        height * 0.05,
        x,
        y,
        height * 0.62,
    );
    head.addColorStop(0, lift(skin, 0.3));
    head.addColorStop(0.55, skin);
    head.addColorStop(1, shade(skin, 0.6));
    if (options.hair && options.woman)
        fillEllipse(context, [x, y - height * 0.04], [width * 0.62, height * 0.58], options.hair);
    fillEllipse(context, [x, y], [width / 2, height / 2], head);
    // The brow and sockets, in shade.
    for (const side of [-1, 1]) {
        const lit = side === light;
        fillEllipse(
            context,
            [x + side * width * 0.2, y - height * 0.06],
            [width * 0.14, height * 0.07],
            shade(skin, lit ? 0.55 : 0.75, 0.7),
        );
        fillEllipse(
            context,
            [x + side * width * 0.2, y - height * 0.05],
            [width * 0.07, height * 0.025],
            'rgba(15, 8, 4, 0.85)',
        );
    }
    // The nose: a lit ridge and its shadow on the far side.
    fillPolygon(
        context,
        [
            [x - light * width * 0.02, y - height * 0.04],
            [x - light * width * 0.16, y + height * 0.14],
            [x + light * width * 0.02, y + height * 0.15],
        ],
        shade(skin, 0.5, 0.5),
    );
    fillEllipse(
        context,
        [x + light * width * 0.02, y + height * 0.03],
        [width * 0.04, height * 0.12],
        lift(skin, 0.4, 0.35),
    );
    fillEllipse(
        context,
        [x + light * width * 0.24, y + height * 0.12],
        [width * 0.14, height * 0.1],
        lift(skin, 0.35, 0.3),
    );
    context.strokeStyle = 'rgba(70, 20, 14, 0.75)';
    context.lineWidth = Math.max(1, height * 0.025);
    context.beginPath();
    context.moveTo(x - width * 0.12, y + height * 0.27);
    context.quadraticCurveTo(x, y + height * 0.3, x + width * 0.12, y + height * 0.27);
    context.stroke();
    fillEllipse(context, [x, y + height * 0.31], [width * 0.09, height * 0.025], shade(skin, 0.45, 0.6));
    if (age > 0.55) {
        context.strokeStyle = shade(skin, 0.6, 0.35);
        context.lineWidth = 1;
        for (const offset of [0.1, 0.17]) {
            context.beginPath();
            context.moveTo(x - width * 0.3, y - height * offset);
            context.lineTo(x + width * 0.3, y - height * offset);
            context.stroke();
        }
    }
    if (options.hair && !options.woman) {
        context.fillStyle = options.hair;
        context.beginPath();
        context.ellipse(x, y - height * 0.22, width * 0.56, height * 0.34, 0, Math.PI, Math.PI * 2);
        context.fill();
        fillEllipse(context, [x - width * 0.5, y + height * 0.05], [width * 0.12, height * 0.3], options.hair);
        fillEllipse(context, [x + width * 0.5, y + height * 0.05], [width * 0.12, height * 0.3], options.hair);
    }
    if (options.beard)
        fillEllipse(context, [x, y + height * 0.34], [width * 0.4, height * 0.2], options.hair ?? '#2a1c10');
    if (options.cap) {
        context.fillStyle = options.cap;
        context.beginPath();
        context.ellipse(x, y - height * 0.3, width * 0.62, height * 0.3, 0, Math.PI, Math.PI * 2);
        context.fill();
        fillEllipse(context, [x, y - height * 0.3], [width * 0.7, height * 0.06], shade(options.cap, 0.3));
    }
};

export type FigureStyle = {
    skin: string;
    cloth: string;
    /** A second cloth, swept across the hips or over a shoulder. */
    sash?: string;
    hair?: string;
    pose: 'stand' | 'reach' | 'lean' | 'kneel' | 'arms-up' | 'point';
    light: number;
    /** 0 for a naked body, 1 for a robe to the foot. */
    robe: number;
    /** How hazy the figure is, 0 to 1: far figures are greyer and paler. */
    haze?: number;
    face?: boolean;
};

/**
 * A figure `height` tall with its feet at `foot`: legs, a torso modelled light to dark, arms in a pose, a robe
 * with folds, a sash and a head with a face. Standing figures are drawn from the back forward.
 */
export const paintBody = (
    context: Canvas2D,
    random: SeededRandom,
    x: number,
    foot: number,
    height: number,
    style: FigureStyle,
) => {
    const { light } = style;
    const shoulder = foot - height * 0.8;
    const hip = foot - height * 0.5;
    const lean = style.pose === 'lean' ? height * 0.07 * light : 0;
    const width = height * 0.21;
    const skin = style.skin;
    const sleeve = style.robe > 0.3 ? style.cloth : skin;
    const kneel = style.pose === 'kneel';
    const bottom = kneel ? foot - height * 0.18 : foot;
    // Legs.
    if (style.robe < 0.85) {
        limb(
            context,
            [x - width * 0.35, hip],
            [x - width * 0.45 - (kneel ? height * 0.2 : 0), bottom],
            3,
            height * 0.12,
            skin,
        );
        limb(
            context,
            [x + width * 0.35, hip],
            [x + width * 0.4 + (kneel ? height * 0.05 : 0), bottom],
            -3,
            height * 0.12,
            skin,
        );
    }
    // Trunk, shaded across.
    context.fillStyle = modelled(context, skin, [x - width, x + width], light);
    context.beginPath();
    context.moveTo(x - width * 1.05 + lean, shoulder);
    context.quadraticCurveTo(x - width * 0.75, hip - height * 0.1, x - width * 0.85, hip);
    context.lineTo(x + width * 0.85, hip);
    context.quadraticCurveTo(x + width * 0.75, hip - height * 0.1, x + width * 1.05 + lean, shoulder);
    context.quadraticCurveTo(x + lean, shoulder - height * 0.05, x - width * 1.05 + lean, shoulder);
    context.fill();
    // The robe: from the shoulders to a hem somewhere between the hips and the feet.
    if (style.robe > 0) {
        const hem = hip + (bottom - hip) * style.robe;
        const flare = width * (1.3 + style.robe * 0.9);
        context.fillStyle = modelled(context, style.cloth, [x - flare, x + flare], light);
        context.beginPath();
        context.moveTo(x - width * 1.1 + lean, shoulder);
        context.quadraticCurveTo(x - width * 1.0, hip, x - flare, hem);
        context.quadraticCurveTo(x, hem + height * 0.03, x + flare, hem);
        context.quadraticCurveTo(x + width * 1.0, hip, x + width * 1.1 + lean, shoulder);
        context.quadraticCurveTo(x + lean, shoulder + height * 0.06, x - width * 1.1 + lean, shoulder);
        context.fill();
        folds(
            context,
            random,
            style.cloth,
            [x - flare, x + flare],
            shoulder + height * 0.12,
            hem,
            5 + Math.round(style.robe * 3),
        );
    }
    if (style.sash) {
        context.fillStyle = modelled(context, style.sash, [x - width, x + width * 1.2], light);
        context.beginPath();
        context.moveTo(x - width * 0.95 + lean, shoulder);
        context.lineTo(x - width * 0.35 + lean, shoulder - height * 0.01);
        context.quadraticCurveTo(x + width * 0.5, hip - height * 0.1, x + width * 1.1, hip + height * 0.12);
        context.lineTo(x + width * 0.55, hip + height * 0.14);
        context.quadraticCurveTo(
            x - width * 0.3,
            hip - height * 0.05,
            x - width * 0.95 + lean,
            shoulder + height * 0.06,
        );
        context.fill();
    }
    // Arms.
    const hands: Record<FigureStyle['pose'], [Point, Point]> = {
        stand: [
            [x - width * 1.4, hip + height * 0.02],
            [x + width * 1.4, hip],
        ],
        reach: [
            [x - width * 1.2, hip - height * 0.06],
            [x + width * 1.7 * (light || 1), shoulder - height * 0.12],
        ],
        lean: [
            [x - width * 1.5, hip],
            [x + width * 1.8, hip - height * 0.15],
        ],
        kneel: [
            [x - width * 1.2, hip + height * 0.05],
            [x + width * 1.6, shoulder + height * 0.1],
        ],
        'arms-up': [
            [x - width * 1.3, shoulder - height * 0.2],
            [x + width * 1.3, shoulder - height * 0.24],
        ],
        point: [
            [x - width * 1.4, hip],
            [x + width * 1.9, shoulder - height * 0.04],
        ],
    };
    const [leftHand, rightHand] = hands[style.pose];
    limb(
        context,
        [x - width * 1.05 + lean, shoulder + height * 0.02],
        leftHand,
        -height * 0.04,
        height * 0.075,
        sleeve,
    );
    limb(
        context,
        [x + width * 1.05 + lean, shoulder + height * 0.02],
        rightHand,
        height * 0.04,
        height * 0.075,
        sleeve,
    );
    fillEllipse(context, leftHand, [height * 0.03, height * 0.035], skin);
    fillEllipse(context, rightHand, [height * 0.03, height * 0.035], skin);
    // The neck and head.
    const head = height * 0.145;
    context.fillStyle = shade(skin, 0.35);
    context.fillRect(x + lean - head * 0.22, shoulder - head * 0.5, head * 0.44, head * 0.55);
    if (style.face !== false)
        paintFace(context, [x + lean, shoulder - head * 0.95], head, {
            skin,
            light,
            hair: style.hair,
            age: random.range(0, 0.7),
        });
    else fillEllipse(context, [x + lean, shoulder - head * 0.95], [head * 0.37, head * 0.5], skin);
    if (style.haze) {
        context.fillStyle = `rgba(150, 140, 130, ${style.haze})`;
        context.fillRect(x - width * 3, foot - height * 1.1, width * 6, height * 1.2);
    }
};

/**
 * A horse in profile, `size` long: a modelled barrel, a curved neck and head, jointed legs with hooves, a
 * mane and a tail. `facing` is 1 for the head to the right.
 */
export const drawHorse = (
    context: Canvas2D,
    random: SeededRandom,
    x: number,
    ground: number,
    size: number,
    coat: string,
    options: { pose: 'stand' | 'graze' | 'rear' | 'gallop'; facing: 1 | -1 },
) => {
    const { facing, pose } = options;
    context.save();
    context.translate(x, ground);
    context.scale(facing, 1);
    if (pose === 'rear') context.rotate(-0.55);
    const hip = -size * 0.55;
    const barrel = context.createLinearGradient(0, hip - size * 0.2, 0, hip + size * 0.25);
    barrel.addColorStop(0, lift(coat, 0.3));
    barrel.addColorStop(0.5, coat);
    barrel.addColorStop(1, shade(coat, 0.6));
    const [legFront, legBack] = pose === 'gallop' ? [0.5, -0.5] : [0.3, -0.3];
    for (const [side, shadeAmount] of [
        [-1, 0.45],
        [1, 0],
    ] as const) {
        const spread = pose === 'gallop' ? side * 0.4 : side * 0.08;
        const front = shadeAmount ? shade(coat, shadeAmount) : coat;
        limb(
            context,
            [size * 0.28, hip + size * 0.05],
            [size * (0.3 + spread + legFront * 0.2), -size * 0.28],
            size * 0.03,
            size * 0.07,
            front,
        );
        limb(
            context,
            [size * (0.3 + spread + legFront * 0.2), -size * 0.28],
            [size * (0.3 + spread * 1.5 + legFront * 0.3), -size * 0.02],
            -size * 0.02,
            size * 0.045,
            front,
        );
        limb(
            context,
            [-size * 0.3, hip + size * 0.05],
            [-size * (0.3 - spread + legBack * 0.1), -size * 0.25],
            -size * 0.05,
            size * 0.09,
            front,
        );
        limb(
            context,
            [-size * (0.3 - spread + legBack * 0.1), -size * 0.25],
            [-size * (0.28 - spread + legBack * 0.2), -size * 0.02],
            size * 0.03,
            size * 0.05,
            front,
        );
        fillEllipse(
            context,
            [size * (0.3 + spread * 1.5 + legFront * 0.3), -size * 0.01],
            [size * 0.03, size * 0.018],
            '#1a120c',
        );
        fillEllipse(
            context,
            [-size * (0.28 - spread + legBack * 0.2), -size * 0.01],
            [size * 0.03, size * 0.018],
            '#1a120c',
        );
    }
    fillEllipse(context, [0, hip], [size * 0.45, size * 0.2], barrel);
    fillEllipse(context, [-size * 0.28, hip - size * 0.02], [size * 0.2, size * 0.2], barrel);
    fillEllipse(context, [size * 0.26, hip - size * 0.03], [size * 0.17, size * 0.19], barrel);
    const base: Point = [size * 0.3, hip - size * 0.1];
    const head: Point = pose === 'graze' ? [size * 0.66, hip + size * 0.3] : [size * 0.68, hip - size * 0.44];
    limb(context, base, head, pose === 'graze' ? size * 0.06 : -size * 0.04, size * 0.17, coat);
    const angle = Math.atan2(head[1] - base[1], head[0] - base[0]);
    const muzzle: Point = [
        head[0] + Math.cos(angle + 0.5) * size * 0.09,
        head[1] + Math.sin(angle + 0.5) * size * 0.09 + size * 0.02,
    ];
    limb(context, head, muzzle, 0, size * 0.1, shade(coat, 0.1));
    fillEllipse(context, [muzzle[0], muzzle[1]], [size * 0.045, size * 0.035], shade(coat, 0.5));
    fillPolygon(
        context,
        [
            [head[0] - size * 0.06, head[1] - size * 0.06],
            [head[0] - size * 0.1, head[1] - size * 0.15],
            [head[0] - size * 0.02, head[1] - size * 0.08],
        ],
        shade(coat, 0.4),
    );
    fillEllipse(context, [head[0] + size * 0.02, head[1] - size * 0.01], [size * 0.012, size * 0.012], '#120c08');
    context.strokeStyle = shade(coat, 0.7);
    context.lineWidth = size * 0.04;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(size * 0.3, hip - size * 0.2);
    context.quadraticCurveTo(size * 0.42, hip - size * 0.4, head[0] - size * 0.1, head[1] - size * 0.08);
    context.stroke();
    context.beginPath();
    context.moveTo(-size * 0.45, hip - size * 0.08);
    context.quadraticCurveTo(-size * 0.7, hip + size * random.range(0, 0.2), -size * 0.62, hip + size * 0.38);
    context.stroke();
    context.restore();
};

/** A fluted ruff: a ring of white pleats about a neck. */
export const paintRuff = (context: Canvas2D, [x, y]: Point, radius: number) => {
    fillEllipse(context, [x, y], [radius, radius * 0.4], '#e8e0cc');
    context.strokeStyle = 'rgba(120, 108, 88, 0.5)';
    context.lineWidth = 1;
    for (let pleat = 0; pleat < 24; pleat++) {
        const angle = (pleat / 24) * Math.PI * 2;
        context.beginPath();
        context.moveTo(x + Math.cos(angle) * radius * 0.5, y + Math.sin(angle) * radius * 0.2);
        context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * 0.4);
        context.stroke();
    }
};
