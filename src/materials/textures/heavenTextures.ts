import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';
import { tuftClumps } from './wildTextures';

type Options = { seed: number; color: Rgb; size?: number };

/**
 * Lush grass seen from above, sprinkled with tiny flowers in `petals`, a few to every hand's breadth, so a
 * hillside reads as flowering even where no tuft stands.
 */
export const flowerLawnTexture = ({ seed, color, petals, size = 512 }: Options & { petals: readonly Rgb[] }) => {
    const noise = new PeriodicNoise(seed);
    const deep: Rgb = [color[0] * 0.55, color[1] * 0.7, color[2] * 0.5];
    const cell = 7;
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y, fx, fy }) => {
            const blade = hashUnit(seed, x, Math.floor(y / 3));
            const tone = noise.fractal(u, v, 4, 3);
            writeRgb(texel.color, mixRgb(color, deep, 0.6 - tone * 0.6), 0.75 + blade * 0.45);
            texel.relief = blade * 0.8;
            texel.roughness = 0.92;
            // One flower at most in each cell of the grid, set off its centre, a few texels across.
            const [cx, cy] = [Math.floor(fx / cell), Math.floor(fy / cell)];
            if (hashUnit(seed, cx, cy, 1) > 0.42) return;
            const [px, py] = [
                (cx + 0.2 + hashUnit(seed, cx, cy, 2) * 0.6) * cell,
                (cy + 0.2 + hashUnit(seed, cx, cy, 3) * 0.6) * cell,
            ];
            const radius = 0.9 + hashUnit(seed, cx, cy, 4) * 1.1;
            const distance = Math.hypot(fx - px, fy - py);
            if (distance > radius) return;
            const petal = petals[Math.floor(hashUnit(seed, cx, cy, 5) * petals.length)];
            const heart = distance < radius * 0.35;
            writeRgb(texel.color, heart ? [0.98, 0.82, 0.3] : petal, 1);
            texel.relief = 1;
            texel.roughness = 0.7;
        })
        .toTextureSet(1.6);
};

/**
 * Clumps of flowering stems seen side on, `tuftClumps` side by side, as `grassTuftTexture` lays its blades:
 * fine stems and a few leaves rising from a tight root, each topped with a round head of petals in one of
 * the clump's colours, a darker or golden heart in the middle. Clear everywhere else.
 */
export const flowerTuftTexture = ({
    seed,
    color,
    heads,
    size = 256,
}: Options & { heads: readonly (readonly Rgb[])[] }) => {
    const clumps = Array.from({ length: tuftClumps }, (_, clump) =>
        Array.from({ length: 16 }, (_, index) => {
            const random = (salt: number) => hashUnit(seed, clump, index, salt);
            const base = 0.5 + (random(1) - 0.5) * 0.2;
            const height = 0.45 + 0.5 * random(3) ** 0.7;
            const splay = (base - 0.5) * 2.2 + (random(2) - 0.5) * 0.7;
            const palette = heads[clump % heads.length];
            return {
                base,
                splay,
                height,
                head: { radius: 0.045 + 0.045 * random(4), color: palette[Math.floor(random(5) * palette.length)] },
                leaf: random(6) < 0.4,
            };
        }),
    );
    const stemAt = (stem: (typeof clumps)[number][number], t: number) =>
        clamp(stem.base + stem.splay * 0.5 * t ** 1.4, 0.06, 0.94);
    return new TexelCanvas(size * tuftClumps, size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            const clump = Math.min(tuftClumps - 1, Math.floor(u * tuftClumps));
            const across = u * tuftClumps - clump;
            for (const stem of clumps[clump]) {
                // The head, a disc of petals round a heart, at the top of the stem.
                const [hu, hv] = [stemAt(stem, 1), stem.height];
                const reach = Math.hypot((across - hu) * 1.1, v - hv);
                if (reach < stem.head.radius) {
                    const heart = reach < stem.head.radius * 0.32;
                    const shade = 0.8 + 0.25 * (1 - reach / stem.head.radius);
                    writeRgb(texel.color, heart ? [0.92, 0.7, 0.18] : stem.head.color, shade);
                    texel.relief = 1 - reach / stem.head.radius;
                    texel.roughness = 0.6;
                    texel.alpha = 1;
                    continue;
                }
                const t = v / stem.height;
                if (t >= 1) continue;
                const offset = Math.abs(across - stemAt(stem, t));
                const leafy = stem.leaf && t > 0.15 && t < 0.55 ? 0.03 * Math.sin(((t - 0.15) / 0.4) * Math.PI) : 0;
                if (offset > 0.008 + leafy) continue;
                writeRgb(texel.color, mixRgb(color, [0.42, 0.62, 0.22], t * 0.6), 0.75 + 0.3 * t);
                texel.relief = 0.5;
                texel.roughness = 0.8;
                texel.alpha = 1;
            }
        })
        .toTextureSet(1);
};

/** The tops of clouds seen from above: soft heaps of white, shadowed lilac in their hollows. */
export const cloudTopTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    const hollow: Rgb = [0.78, 0.76, 0.92];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const heap = noise.fractal(u, v, 3, 5);
            const puff = smoothstep(0.3, 0.75, heap);
            writeRgb(texel.color, mixRgb(hollow, color, puff), 0.92 + puff * 0.1);
            texel.relief = puff;
            texel.roughness = 1;
        })
        .toTextureSet(0.8);
};
