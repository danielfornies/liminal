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

/**
 * A limb: a round tube from `from` through a bend to `to`, thick at the root and thinner at the end
 * (`taper` is the end's share of `width`), shadowed on one side and lit on the other.
 */
export const limb = (
    context: Canvas2D,
    from: Point,
    to: Point,
    bend: number,
    width: number,
    colour: string,
    taper = 0.62,
) => {
    const middle: Point = [(from[0] + to[0]) / 2 + bend, (from[1] + to[1]) / 2];
    const steps = 9;
    const at = (t: number): Point => [
        (1 - t) * (1 - t) * from[0] + 2 * (1 - t) * t * middle[0] + t * t * to[0],
        (1 - t) * (1 - t) * from[1] + 2 * (1 - t) * t * middle[1] + t * t * to[1],
    ];
    const layers: [string, number, number][] = [
        [shade(colour, 0.5), 1, 0],
        [colour, 0.72, -0.08],
        [lift(colour, 0.35, 0.75), 0.3, -0.2],
    ];
    for (const [paint, share, offset] of layers)
        for (let step = 0; step <= steps; step++) {
            const t = step / steps;
            const [x, y] = at(t);
            const radius = (width * (1 - t * (1 - taper)) * share) / 2;
            fillEllipse(context, [x + offset * width * (1 - t * 0.4), y], [radius, radius], paint);
        }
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
    /** How deep in shadow the figure stands, 0 to 1: its colours darken and its limbs are left out. */
    dark?: number;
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
    given: FigureStyle,
) => {
    const { light } = given;
    const dim = given.dark ?? 0;
    const style: FigureStyle = dim
        ? {
              ...given,
              skin: shade(given.skin, dim * 0.75),
              cloth: shade(given.cloth, dim * 0.7),
              sash: given.sash && shade(given.sash, dim * 0.7),
          }
        : given;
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
    const hidden = (style.dark ?? 0) > 0.5;
    if (!hidden) {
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
    }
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
 * A horse in profile, `size` long: a slim barrel with deep shoulders and haunch, a long neck rising to a long
 * narrow head, long thin cannons with a visible knee and hock, a mane and a tail. `facing` is 1 for the head to
 * the right.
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
    const S = size;
    const p = (u: number, v: number): Point => [u * S, -v * S * 0.78];
    context.save();
    context.translate(x, ground);
    context.scale(facing, 1);
    if (pose === 'rear') context.rotate(-0.5);
    const far = shade(coat, 0.4);
    const stretch = pose === 'gallop';
    // Legs: [hip or shoulder, knee or hock, foot]; the far side first, a little darker.
    const frontLegs: [Point, Point, Point][] = stretch
        ? [
              [p(0.22, 0.5), p(0.42, 0.36), p(0.52, 0.28)],
              [p(0.22, 0.5), p(0.1, 0.3), p(0.02, 0.12)],
          ]
        : pose === 'rear'
          ? [
                [p(0.22, 0.5), p(0.34, 0.6), p(0.38, 0.5)],
                [p(0.22, 0.5), p(0.3, 0.64), p(0.26, 0.52)],
            ]
          : [
                [p(0.22, 0.5), p(0.25, 0.27), p(0.3, 0.03)],
                [p(0.22, 0.5), p(0.18, 0.27), p(0.14, 0.03)],
            ];
    const hindLegs: [Point, Point, Point][] = stretch
        ? [
              [p(-0.22, 0.52), p(-0.44, 0.38), p(-0.56, 0.2)],
              [p(-0.22, 0.52), p(-0.3, 0.26), p(-0.22, 0.04)],
          ]
        : [
              [p(-0.22, 0.52), p(-0.3, 0.3), p(-0.25, 0.03)],
              [p(-0.22, 0.52), p(-0.2, 0.3), p(-0.1, 0.03)],
          ];
    const drawLeg = ([top, joint, foot]: [Point, Point, Point], paint: string, thick: number) => {
        limb(context, top, joint, 0, S * thick, paint, 0.5);
        limb(context, joint, foot, 0, S * 0.05, paint, 0.7);
        fillEllipse(context, joint, [S * 0.03, S * 0.035], paint);
        fillEllipse(context, [foot[0] + S * 0.01, foot[1]], [S * 0.03, S * 0.017], '#150f0a');
    };
    drawLeg(frontLegs[1], far, 0.085);
    drawLeg(hindLegs[1], far, 0.12);
    // The barrel, chest and haunch.
    const barrel = context.createLinearGradient(0, -S * 0.78, 0, -S * 0.42);
    barrel.addColorStop(0, lift(coat, 0.3));
    barrel.addColorStop(0.5, coat);
    barrel.addColorStop(1, shade(coat, 0.6));
    fillEllipse(context, p(0, 0.62), [S * 0.34, S * 0.16], barrel);
    fillEllipse(context, p(0.22, 0.6), [S * 0.13, S * 0.2], barrel);
    fillEllipse(context, p(-0.24, 0.62), [S * 0.14, S * 0.18], barrel);
    // Neck and head.
    const [withers, poll, muzzle]: [Point, Point, Point] =
        pose === 'graze' ? [p(0.26, 0.72), p(0.5, 0.3), p(0.54, 0.1)] : [p(0.26, 0.72), p(0.48, 1.04), p(0.66, 0.88)];
    limb(context, p(0.2, 0.58), poll, pose === 'graze' ? S * 0.05 : -S * 0.04, S * 0.22, coat, 0.42);
    limb(context, poll, muzzle, 0, S * 0.1, shade(coat, 0.1), 0.55);
    fillPolygon(
        context,
        [
            [poll[0] - S * 0.03, poll[1] - S * 0.02],
            [poll[0] - S * 0.01, poll[1] - S * 0.1],
            [poll[0] + S * 0.03, poll[1] - S * 0.02],
        ],
        shade(coat, 0.45),
    );
    fillEllipse(
        context,
        [poll[0] + (muzzle[0] - poll[0]) * 0.25, poll[1] + (muzzle[1] - poll[1]) * 0.15 - S * 0.015],
        [S * 0.011, S * 0.011],
        '#120c08',
    );
    context.strokeStyle = shade(coat, 0.75);
    context.lineWidth = S * 0.045;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(...p(0.24, 0.76));
    context.quadraticCurveTo(...p(0.36, 0.98), ...p(0.46, 1.06));
    context.stroke();
    context.lineWidth = S * 0.05;
    context.beginPath();
    context.moveTo(...p(-0.34, 0.72));
    context.quadraticCurveTo(...p(-0.5 - random.range(0, 0.06), 0.55), ...p(-0.46, 0.3 - random.range(0, 0.08)));
    context.stroke();
    drawLeg(frontLegs[0], coat, 0.09);
    drawLeg(hindLegs[0], coat, 0.13);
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
