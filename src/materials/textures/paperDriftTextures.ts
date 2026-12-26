import { SeededRandom } from '../../shared/random';
import type { Canvas2D, Painter } from './paintingKit';
import { inCells, paintedCanvas, sheetTexture } from './sheetKit';
import type { TextureSet } from './TexelCanvas';

/** Office paper: single pages of it, and a floor of pages lying over one another. */

/** A page of the atlas: its stock, the ink of its rows, and whether it is ruled into a form. */
const stocks = [
    { stock: '#f4f3ee', ink: '#55565a', isForm: false },
    { stock: '#e2d9bc', ink: '#5a564c', isForm: true },
    { stock: '#c9d6e2', ink: '#3f5878', isForm: false },
    { stock: '#e6d488', ink: '#5c5a48', isForm: false },
] as const;

type Stock = (typeof stocks)[number];

/** A typed page filling `width` by `height`: a heading, rows of print too small to read, and a form's ruling. */
const typePage = (
    context: Canvas2D,
    random: SeededRandom,
    [width, height]: [number, number],
    { stock, ink, isForm }: Stock,
): void => {
    context.fillStyle = stock;
    context.fillRect(0, 0, width, height);
    context.fillStyle = ink;
    const margin = width * 0.12;
    context.fillRect(margin, height * 0.09, width * 0.42, height * 0.035);
    for (let y = height * 0.2; y < height * 0.9; y += height * 0.052) {
        const reach = (width - margin * 2) * (random.chance(0.22) ? random.range(0.2, 0.6) : random.range(0.85, 1));
        for (let x = 0; x < reach; ) {
            const word = Math.min(random.range(0.04, 0.16) * width, reach - x);
            context.fillRect(margin + x, y, word, Math.max(1, height * 0.016));
            x += word + width * 0.025;
        }
    }
    if (isForm)
        for (let y = height * 0.3; y < height * 0.9; y += height * 0.156)
            context.fillRect(margin, y - height * 0.012, width - margin * 2, Math.max(1, height * 0.005));
};

const finished = (context: Canvas2D): TextureSet =>
    sheetTexture(
        context,
        (texel) => {
            texel.roughness = 0.9;
        },
        0,
    );

/** Four pages alike in make, two to a row, each with the faint shade of its own edge. */
export const loosePagesTexture = (seed: number): TextureSet => {
    const paint: Painter = (context, random, width, height) => {
        const page = (stock: Stock) => (canvas: Canvas2D, wide: number, tall: number) => {
            typePage(canvas, random, [wide, tall], stock);
            canvas.strokeStyle = 'rgba(60, 56, 48, 0.6)';
            canvas.lineWidth = 6;
            canvas.strokeRect(0, 0, wide, tall);
        };
        inCells(context, { x: 0, y: 0, width: width / 2, height: height / 2, columns: 2 }, stocks.map(page));
    };
    return finished(paintedCanvas(seed, 512, 512, paint));
};

/** How a floor of pages is laid: the ground under them and how many there are to the repeat. */
export type Strewing = { ground: string; count: number };

/** Pages dropped one on another over `ground`, each with its shadow, running on unbroken from one repeat to the next. */
export const strewnPagesTexture = (seed: number, { ground, count }: Strewing): TextureSet => {
    const paint: Painter = (context, random, width, height) => {
        context.fillStyle = ground;
        context.fillRect(0, 0, width, height);
        const [wide, tall] = [width * 0.11, height * 0.153];
        for (let index = 0; index < count; index++) {
            const at = [random.range(0, width), random.range(0, height)];
            const turn = random.range(0, Math.PI * 2);
            const stock = stocks[random.pick([0, 0, 0, 0, 1, 2, 3] as const)];
            const print = random.integer(1, 1_000_000);
            for (const dx of [-width, 0, width])
                for (const dz of [-height, 0, height]) {
                    const [x, z] = [at[0] + dx, at[1] + dz];
                    if (x < -tall || x > width + tall || z < -tall || z > height + tall) continue;

                    context.save();
                    context.translate(x, z);
                    context.rotate(turn);
                    context.translate(-wide / 2, -tall / 2);
                    context.fillStyle = 'rgba(34, 30, 24, 0.45)';
                    context.fillRect(3, 5, wide, tall);
                    typePage(context, new SeededRandom(print), [wide, tall], stock);
                    context.restore();
                }
        }
    };
    return finished(paintedCanvas(seed, 512, 512, paint));
};
