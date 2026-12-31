import { polarOffset } from '../../shared/geometry';
import { hashUnit, SeededRandom } from '../../shared/random';
import { type CeilingPicture, ceilingPictures } from '../wallSheets';
import { lift, shade } from './paintingFigures';
import { painterlyFinish } from './paintingFinish';
import { type Canvas2D, fillEllipse, glow, type Painter, type Point, vertical } from './paintingKit';
import { inCells, paintedCanvas, sheetTexture } from './sheetKit';
import type { TextureSet } from './TexelCanvas';

const cloths = ['#b8452e', '#2f5f96', '#d9a03a', '#6f8a4e', '#8a4a78', '#e6dcc4', '#c8683a'] as const;
const hairs = ['#4a2e18', '#8a5a2a', '#2a1a12', '#b89058'] as const;
const skins = ['#e2b48c', '#c98f66', '#f0cfa8', '#a8704a'] as const;

/** A bank of cloud along a line of points, heaped in light above and shadow below. */
const cloudBank = (context: Canvas2D, random: SeededRandom, points: readonly Point[], size: number): void => {
    for (const [lit, colour] of [
        [0.16, '142, 128, 138'],
        [0, '226, 208, 190'],
        [-0.14, '255, 246, 224'],
    ] as const)
        for (const [x, y] of points) {
            const reach = size * random.range(0.6, 1.1);
            const at: Point = [x + random.range(-0.3, 0.3) * size, y + lit * size + random.range(-0.12, 0.12) * size];
            const puff = context.createRadialGradient(...at, reach * 0.1, ...at, reach);
            puff.addColorStop(0, `rgba(${colour}, 0.85)`);
            puff.addColorStop(0.6, `rgba(${colour}, 0.5)`);
            puff.addColorStop(1, `rgba(${colour}, 0)`);
            context.fillStyle = puff;
            context.fillRect(at[0] - reach, at[1] - reach, reach * 2, reach * 2);
        }
};

/** What the arms of somebody on a ceiling do: where each elbow and hand is, in shares of their height, from the left. */
const gestures = {
    lifted: [
        [-0.2, -0.94, -0.17, -1.12],
        [0.21, -0.9, 0.24, -1.08],
    ],
    beckoning: [
        [-0.2, -0.66, -0.13, -0.52],
        [0.23, -0.82, 0.38, -0.92],
    ],
    open: [
        [-0.23, -0.7, -0.38, -0.78],
        [0.23, -0.7, 0.38, -0.78],
    ],
    clasped: [
        [-0.19, -0.64, 0.02, -0.68],
        [0.19, -0.64, 0.03, -0.7],
    ],
} as const satisfies Record<string, readonly [readonly number[], readonly number[]]>;
type Gesture = keyof typeof gestures;

/** A long curved shape between two edges, each a list of points down it from its top, in shares of `height`. */
const drapedPath = (context: Canvas2D, left: readonly Point[], right: readonly Point[], height: number): void => {
    const outline = [...left, ...[...right].reverse()].map(([x, y]): Point => [x * height, y * height]);
    const between = ([ax, ay]: Point, [bx, by]: Point): Point => [(ax + bx) / 2, (ay + by) / 2];
    context.beginPath();
    context.moveTo(...between(outline[outline.length - 1], outline[0]));
    for (const [index, point] of outline.entries())
        context.quadraticCurveTo(...point, ...between(point, outline[(index + 1) % outline.length]));
    context.closePath();
};

/** Light on one side of a cloth and shadow on the other, `reach` either side of the middle. */
const clothLight = (context: Canvas2D, colour: string, reach: number, light: number): CanvasGradient => {
    const across = context.createLinearGradient(-reach * light, 0, reach * light, 0);
    across.addColorStop(0, shade(colour, 0.5));
    across.addColorStop(0.45, colour);
    across.addColorStop(0.8, lift(colour, 0.35));
    across.addColorStop(1, shade(colour, 0.15));
    return across;
};

/** An arm in a wide sleeve to the elbow and bare from there, from the shoulder at `side`. */
const paintArm = (
    context: Canvas2D,
    side: -1 | 1,
    [ex, ey, hx, hy]: readonly number[],
    { height, skin, cloth }: { height: number; skin: string; cloth: string },
): void => {
    const shoulder: Point = [side * 0.095 * height, -0.79 * height];
    const [elbow, hand]: [Point, Point] = [
        [ex * height, ey * height],
        [hx * height, hy * height],
    ];
    context.lineCap = 'round';
    for (const [colour, width, from, to] of [
        [skin, 0.036, elbow, hand],
        [cloth, 0.082, shoulder, elbow],
    ] as const) {
        context.strokeStyle = colour;
        context.lineWidth = width * height;
        context.beginPath();
        context.moveTo(...from);
        context.lineTo(...to);
        context.stroke();
    }
    fillEllipse(context, hand, [height * 0.024, height * 0.032], skin);
};

/**
 * Somebody in a robe blown about by a wind of its own, their feet at `foot` and turned `lean` about them, now and then a
 * ring of gold behind the head. Nobody on these ceilings has a face.
 */
const robed = (
    context: Canvas2D,
    random: SeededRandom,
    foot: Point,
    height: number,
    { lean = 0, gesture = random.pick(Object.keys(gestures) as Gesture[]) }: { lean?: number; gesture?: Gesture } = {},
): void => {
    const [cloth, cloak] = random.shuffle([...cloths]);
    const skin = random.pick(skins);
    const light = random.pick([-1, 1] as const);
    const [sway, blown] = [random.range(-0.07, 0.07), random.range(0.16, 0.42) * -light];
    context.save();
    context.translate(...foot);
    context.rotate(lean);

    context.fillStyle = clothLight(context, shade(cloak, 0.15), height * 0.4, light);
    drapedPath(
        context,
        [
            [-0.09, -0.83],
            [-0.12 + blown * 0.4, -0.55],
            [-0.1 + blown, -0.28],
            [-0.02 + blown * 1.5, -0.12],
        ],
        [
            [0.09, -0.83],
            [0.12 + blown * 0.3, -0.5],
            [0.13 + blown * 0.6, -0.2],
            [0.08 + blown, -0.02],
        ],
        height,
    );
    context.fill();

    context.fillStyle = clothLight(context, cloth, height * 0.16, light);
    drapedPath(
        context,
        [
            [-0.105, -0.82],
            [-0.08, -0.62],
            [-0.125 + sway * 0.5, -0.42],
            [-0.12 + sway, -0.18],
            [-0.19 + sway * 1.6, 0.01],
        ],
        [
            [0.105, -0.82],
            [0.08, -0.62],
            [0.12 + sway * 0.5, -0.42],
            [0.12 + sway, -0.18],
            [0.17 + sway * 1.6, 0.02],
        ],
        height,
    );
    context.fill();
    for (let fold = 0; fold < 7; fold++) {
        const across = -0.75 + fold * 0.25;
        context.strokeStyle = fold % 2 ? lift(cloth, 0.4, 0.55) : shade(cloth, 0.55, 0.6);
        context.lineWidth = height * 0.011;
        context.beginPath();
        context.moveTo(across * 0.07 * height, -0.6 * height);
        context.bezierCurveTo(
            (across * 0.12 + sway * 0.5) * height,
            -0.42 * height,
            (across * 0.1 + sway) * height,
            -0.2 * height,
            (across * 0.17 + sway * 1.6) * height,
            -0.01 * height,
        );
        context.stroke();
    }
    // The end of the cloak, brought round over the hip.
    context.fillStyle = clothLight(context, cloak, height * 0.2, light);
    drapedPath(
        context,
        [
            [-0.1 * light, -0.82],
            [0.02 * light, -0.64],
            [0.13 * light + sway * 0.5, -0.46],
        ],
        [
            [-0.05 * light, -0.83],
            [0.09 * light, -0.68],
            [0.15 * light + sway * 0.5, -0.36],
        ],
        height,
    );
    context.fill();

    const [left, right] = gestures[gesture];
    paintArm(context, -1, left, { height, skin, cloth: shade(cloth, 0.12) });
    paintArm(context, 1, right, { height, skin, cloth: lift(cloth, 0.08) });
    const head: Point = [sway * height * 0.35, -0.925 * height];
    if (random.chance(0.4)) {
        context.strokeStyle = '#f2cf6a';
        context.lineWidth = height * 0.014;
        context.beginPath();
        context.ellipse(...head, height * 0.105, height * 0.105, 0, 0, Math.PI * 2);
        context.stroke();
    }
    context.fillStyle = shade(skin, 0.3);
    context.fillRect(head[0] - height * 0.022, head[1] + height * 0.03, height * 0.044, height * 0.08);
    fillEllipse(context, [head[0], head[1] - height * 0.012], [height * 0.056, height * 0.066], random.pick(hairs));
    fillEllipse(
        context,
        [head[0] + light * height * 0.012, head[1] + height * 0.004],
        [height * 0.042, height * 0.056],
        skin,
    );
    context.restore();
};

const line = (count: number, at: (share: number) => Point): Point[] =>
    Array.from({ length: count }, (_, index) => at(count > 1 ? index / (count - 1) : 0.5));

/** The blue a painted heaven begins with, going to gold where the light is. */
const heaven = (context: Canvas2D, width: number, height: number, [x, y]: Point): void => {
    context.fillStyle = vertical(context, height, [
        [0, '#5f8fb8'],
        [0.6, '#a9bfc4'],
        [1, '#d9c39a'],
    ]);
    context.fillRect(0, 0, width, height);
    glow(context, [x, y], width * 0.62, [255, 226, 150], 0.95);
};

const ceilingPainters: Record<CeilingPicture, Painter> = {
    /** People going up in a slant through the clouds, smaller and smaller, to a light. */
    ascent: (context, random, width, height) => {
        heaven(context, width, height, [width * 0.7, height * 0.16]);
        for (let step = 8; step >= 0; step--) {
            const near = 1 - step / 9;
            const at: Point = [width * (0.72 - near * 0.5), height * (0.24 + near * 0.72)];
            cloudBank(
                context,
                random,
                line(3, (share) => [at[0] + (share - 0.5) * 190 * near, at[1]]),
                30 + near * 62,
            );
            robed(context, random, at, 52 + near * 215, { lean: 0.3, gesture: random.pick(['lifted', 'beckoning']) });
        }
    },
    /** A crowd along the foot of the picture, all of them looking up at nothing. */
    gathering: (context, random, width, height) => {
        heaven(context, width, height, [width / 2, height * 0.2]);
        cloudBank(
            context,
            random,
            line(8, (share) => [share * width, height * (0.42 - Math.sin(share * Math.PI) * 0.2)]),
            66,
        );
        for (const [row, size] of [190, 262].entries())
            for (let person = 0; person < 8 - row * 2; person++) {
                const x = ((person + 0.5) / (8 - row * 2)) * width;
                robed(context, random, [x, height * (0.93 + row * 0.1)], size * random.range(0.92, 1.06));
            }
    },
    /** One great figure coming down with its arms out, two small ones letting go of its robe. */
    descent: (context, random, width, height) => {
        heaven(context, width, height, [width / 2, height * 0.34]);
        context.save();
        context.translate(width / 2, height * 0.34);
        for (let ray = 0; ray < 26; ray++)
            fillEllipse(
                context,
                polarOffset(ray * 0.2417, 170),
                [150, ray % 2 ? 3 : 6],
                'rgba(255, 236, 178, 0.5)',
                ray * 0.2417,
            );
        context.restore();
        robed(context, random, [width / 2, height * 0.88], height * 0.78, { gesture: 'open' });
        robed(context, random, [width * 0.17, height * 0.95], height * 0.46, { lean: 0.35, gesture: 'lifted' });
        robed(context, random, [width * 0.84, height * 0.96], height * 0.43, { lean: -0.35, gesture: 'beckoning' });
        cloudBank(
            context,
            random,
            line(7, (share) => [share * width, height * 0.95]),
            70,
        );
    },
    /** The same clouds and the same light, and everybody gone from them but for a cloth. */
    vacancy: (context, random, width, height) => {
        heaven(context, width, height, [width / 2, height * 0.42]);
        for (let ring = 0; ring < 3; ring++)
            cloudBank(
                context,
                random,
                line(16, (share) => [
                    width / 2 + Math.cos(share * Math.PI * 2) * width * (0.3 + ring * 0.11),
                    height / 2 + Math.sin(share * Math.PI * 2) * height * (0.28 + ring * 0.11),
                ]),
                44 + ring * 16,
            );
        fillEllipse(context, [width * 0.53, height * 0.66], [50, 15], '#a83a28', -0.3);
        fillEllipse(context, [width * 0.5, height * 0.65], [28, 9], '#d0603e', -0.5);
    },
};

/** Fresh plaster takes the shine off paint: dry all over, a fine crackle in it, and gone a little pale with age. */
const plastered = (context: Canvas2D, seed: number): TextureSet =>
    sheetTexture(
        context,
        (texel, column, row) => {
            const grain = hashUnit(seed, column, row);
            const crack = hashUnit(seed, column >> 4, row >> 4) > 0.975 && (column + row * 2) % 17 === 0;
            const pale = [0.93, 0.87, 0.76];
            for (let channel = 0; channel < 3; channel++)
                texel.color[channel] =
                    (texel.color[channel] * 0.9 + pale[channel] * 0.1) * (crack ? 0.7 : 0.97 + grain * 0.05);
            texel.relief = 0.5 + grain * 0.12 - (crack ? 0.3 : 0);
            texel.roughness = 0.86;
        },
        0.8,
    );

/** The pictures of a basilica's painted vaults, on one sheet, each brushed over stroke by stroke. */
export const ceilingPicturesTexture = (seed: number): TextureSet => {
    const canvas = paintedCanvas(seed, 1024, 1024, (context, random) =>
        inCells(
            context,
            { x: 0, y: 0, width: 512, height: 512, columns: 2 },
            ceilingPictures.map((name) => (cell: Canvas2D, width: number, height: number) => {
                const composed = paintedCanvas(random.integer(1, 1e9), width, height, ceilingPainters[name]);
                cell.drawImage(painterlyFinish(composed, random, width, height, 'light').canvas, 0, 0);
            }),
        ),
    );
    return plastered(canvas, seed);
};

/**
 * What a great dome is painted with, seen from under it: the light in the middle, and round it three rings of people on
 * banks of cloud, their feet to the rim and their heads to the light, a gap in the innermost.
 */
export const paintedDomeTexture = (seed: number): TextureSet => {
    const side = 1024;
    const middle = side / 2;
    const composed = paintedCanvas(seed, side, side, (context, random) => {
        context.fillStyle = '#5c86ae';
        context.fillRect(0, 0, side, side);
        glow(context, [middle, middle], middle * 0.95, [255, 220, 140], 1);
        glow(context, [middle, middle], middle * 0.4, [255, 250, 226], 1);
        for (const { reach, people, height } of [
            { reach: 0.97, people: 26, height: 172 },
            { reach: 0.6, people: 20, height: 112 },
            { reach: 0.35, people: 13, height: 72 },
        ]) {
            const at = (angle: number, share = reach): Point => [
                middle + Math.cos(angle) * middle * share,
                middle + Math.sin(angle) * middle * share,
            ];
            for (let person = 0; person < people; person++) {
                if (height < 80 && person === 4) continue;

                const angle = ((person + random.range(-0.2, 0.2)) / people) * Math.PI * 2;
                robed(context, random, at(angle), height * random.range(0.9, 1.1), { lean: angle - Math.PI / 2 });
            }
            cloudBank(
                context,
                random,
                Array.from({ length: people * 2 }, (_, puff) => at((puff / people) * Math.PI, reach + 0.02)),
                height * 0.24,
            );
        }
    });
    return plastered(painterlyFinish(composed, new SeededRandom(seed ^ 0x9e3779b9), side, side, 'light'), seed);
};
