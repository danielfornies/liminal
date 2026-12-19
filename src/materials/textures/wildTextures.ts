import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

type Options = { seed: number; color: Rgb; size?: number };

/** Pebbledash: a render thrown with small stones, stained under every sill and flaking off in patches. */
export const pebbledashTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    const bare: Rgb = [0.5, 0.46, 0.4];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const stone = hashUnit(seed, x >> 1, y >> 1);
            const flake = smoothstep(0.66, 0.74, noise.fractal(u, v, 3, 4));
            const stain = smoothstep(0.45, 0.8, noise.fractal(u, v, 2, 3, 6));
            const pebble = stone > 0.72 ? 1.18 : stone < 0.2 ? 0.78 : 1;
            writeRgb(texel.color, mixRgb(mixRgb(color, bare, flake), [0.2, 0.2, 0.18], stain * 0.35), pebble);
            texel.relief = flake > 0.5 ? 0.2 : 0.5 + (stone > 0.72 ? 0.4 : 0) + (stone < 0.2 ? -0.2 : 0);
            texel.roughness = 0.94;
        })
        .toTextureSet(1.8);
};

/** Mud plaster over straw: smoothed by hand, cracked in the sun, a few stalks left showing. */
export const adobeTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const swell = noise.fractal(u, v, 3, 4);
            const crackField = Math.abs(noise.fractal(u, v, 5, 3, 5) - 0.5);
            const crack = smoothstep(0.015, 0.004, crackField);
            const straw = hashUnit(seed, x >> 2, y) > 0.985 ? 1 : 0;
            writeRgb(texel.color, color, 0.82 + swell * 0.3 - crack * 0.35 + straw * 0.25);
            texel.relief = 0.5 + swell * 0.3 - crack * 0.5 + straw * 0.2;
            texel.roughness = 0.93;
        })
        .toTextureSet(1.6);
};

/** Dried salt: white crust broken into plates, grey-pink earth in the seams, a faint glitter. */
export const saltCrustTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    const earth: Rgb = [0.55, 0.47, 0.42];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const cell = noise.sample(u, v, 7, 7);
            const edge = smoothstep(0.02, 0, Math.abs(((cell * 5) % 1) - 0.5) - 0.46);
            const ridge = Math.abs(noise.fractal(u, v, 6, 3) - 0.5);
            const seam = smoothstep(0.03, 0.006, ridge);
            const glint = hashUnit(seed, x, y) > 0.97 ? 0.14 : 0;
            writeRgb(
                texel.color,
                mixRgb(color, earth, seam * 0.8 + edge * 0.15),
                0.9 + noise.fractal(u, v, 4, 3) * 0.2 + glint,
            );
            texel.relief = 0.6 - seam * 0.5 + noise.sample(u, v, 40) * 0.25;
            texel.roughness = 0.8 - glint * 2;
        })
        .toTextureSet(2);
};

/** Birch bark: chalk-white with dark horizontal lenticels, peeling in thin curls. */
export const birchBarkTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    const dark: Rgb = [0.06, 0.055, 0.05];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const band = noise.sample(u, v, 3, 24);
            const mark = smoothstep(0.62, 0.74, band) * smoothstep(0.3, 0.6, noise.sample(u, v, 9, 5));
            const peel = smoothstep(0.58, 0.66, noise.fractal(u, v, 2, 4, 5));
            writeRgb(
                texel.color,
                mixRgb(mixRgb(color, [0.78, 0.74, 0.66], peel * 0.6), dark, mark),
                0.9 + noise.sample(u, v, 60) * 0.15,
            );
            texel.relief = 0.5 - mark * 0.4 + peel * 0.25;
            texel.roughness = 0.82;
        })
        .toTextureSet(1.8);
};

/** A bank of earth with roots in it: pale tangled strands over dark soil, small stones. */
export const rootBankTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    const root: Rgb = [0.36, 0.28, 0.2];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const warp = noise.fractal(u, v, 3, 3) * 0.5;
            const strand = Math.abs(Math.sin((u * 7 + warp * 3 + v * 2.5) * Math.PI));
            const tangle =
                smoothstep(0.1, 0.02, Math.abs(noise.fractal(u, v + warp * 0.2, 4, 3) - 0.5)) +
                smoothstep(0.08, 0.01, strand * 0.2);
            const stone = hashUnit(seed, x >> 3, y >> 3) > 0.93 ? 1 : 0;
            writeRgb(
                texel.color,
                mixRgb(color, root, Math.min(1, tangle)),
                0.75 + noise.fractal(u, v, 5, 3) * 0.4 + stone * 0.25,
            );
            texel.relief = 0.35 + Math.min(1, tangle) * 0.5 + stone * 0.15;
            texel.roughness = 0.95;
        })
        .toTextureSet(2.2);
};

/** Dense foliage: overlapping leaves in a few tones of `color` shifting to `tint`, dark gaps between. */
export const thicketTexture = ({ seed, color, tint, size = 512 }: Options & { tint: Rgb }) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const leaves = noise.sample(u, v, 36);
            const fine = noise.sample(u, v, 90);
            const leaf = smoothstep(0.38, 0.55, leaves);
            const tone = hashUnit(seed, Math.floor(leaves * 20), Math.floor(fine * 4));
            const shift = smoothstep(0.4, 0.7, noise.fractal(u, v, 2, 3));
            writeRgb(texel.color, mixRgb(color, tint, shift * 0.6 + tone * 0.3), 0.25 + leaf * (0.65 + tone * 0.5));
            texel.relief = leaf * 0.7 + fine * 0.2;
            texel.roughness = 0.88;
        })
        .toTextureSet(1.8);
};

/** Straw: bundled stalks lying one way, bright and dull strands, a darker weathered patch. */
export const strawTexture = ({ seed, color, size = 256 }: Options) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x }) => {
            const strand = hashUnit(seed, x, Math.floor(noise.sample(u, v, 2, 8) * 4));
            const grey = smoothstep(0.5, 0.8, noise.fractal(u, v, 2, 3));
            writeRgb(texel.color, mixRgb(color, [0.45, 0.4, 0.28], grey * 0.6), 0.7 + strand * 0.5);
            texel.relief = strand * 0.7;
            texel.roughness = 0.95;
        })
        .toTextureSet(2);
};

/** Ploughed soil: furrows running across it, clods on the crests, a damp dark line in each trough. */
export const furrowTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const wave = 0.5 + 0.5 * Math.sin((v * 8 + noise.fractal(u, v, 3, 3) * 0.4) * Math.PI * 2);
            const clod = hashUnit(seed, x >> 2, y >> 2) * noise.sample(u, v, 50);
            writeRgb(texel.color, color, 0.55 + wave * 0.5 + clod * 0.3);
            texel.relief = wave * 0.7 + clod * 0.3;
            texel.roughness = 0.97;
        })
        .toTextureSet(2.2);
};

/**
 * A tuft of grass seen side on, for crossed cards: blades rising from the foot of the image (v = 0),
 * tapering and bowing as they go, clear air between them; darker at the root, `tip` towards the ends.
 */
export const grassTuftTexture = ({ seed, color, tip, size = 256 }: Options & { tip: Rgb }) => {
    const blades = Array.from({ length: 70 }, (_, index) => ({
        base: hashUnit(seed, index, 1),
        height: 0.35 + 0.65 * hashUnit(seed, index, 2) ** 0.7,
        lean: (hashUnit(seed, index, 3) - 0.5) * 0.3,
        width: 0.008 + 0.012 * hashUnit(seed, index, 4),
        tone: hashUnit(seed, index, 5),
    }));
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            for (const blade of blades) {
                const t = v / blade.height;
                if (t >= 1) continue;

                const centre = blade.base + blade.lean * t * t;
                const offset = Math.abs(((((u - centre) % 1) + 1.5) % 1) - 0.5);
                const half = blade.width * (1 - t) ** 0.7;
                if (offset > half) continue;

                const ridge = 1 - offset / half;
                writeRgb(texel.color, mixRgb(color, tip, t * 0.8 + blade.tone * 0.25), 0.55 + 0.45 * t + 0.2 * ridge);
                texel.relief = ridge;
                texel.roughness = 0.75;
                texel.alpha = 1;
            }
        })
        .toTextureSet(1.2);
};

/**
 * A spray of leaves seen from outside a crown: pointed leaves radiating from the middle of the card, each
 * with a darker midrib, lit from above so the spray reads as rounded. Clear everywhere else.
 */
export const leafClusterTexture = ({ seed, color, tip, size = 256 }: Options & { tip: Rgb }) => {
    const leaves = Array.from({ length: 140 }, (_, index) => {
        const reach = 0.42 * Math.sqrt(hashUnit(seed, index, 1));
        const around = hashUnit(seed, index, 2) * Math.PI * 2;
        const [u, v] = [0.5 + Math.cos(around) * reach, 0.5 + Math.sin(around) * reach];
        // Radiating from the middle of the spray, as leaves do along their twigs.
        const angle = around + (hashUnit(seed, index, 3) - 0.5) * 1.4;
        const length = 0.045 + 0.04 * hashUnit(seed, index, 4);
        return { u, v, cos: Math.cos(angle), sin: Math.sin(angle), length, width: length * 0.42 };
    });
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            for (let index = leaves.length - 1; index >= 0; index--) {
                const leaf = leaves[index];
                const [du, dv] = [u - leaf.u, v - leaf.v];
                const along = (du * leaf.cos + dv * leaf.sin) / leaf.length;
                if (Math.abs(along) >= 1) continue;

                const across = Math.abs(-du * leaf.sin + dv * leaf.cos) / leaf.width;
                const edge = (1 - along * along) ** 0.8;
                if (across >= edge) continue;

                const rib = across < 0.12 * edge ? 0.75 : 1;
                const lit = smoothstep(0.1, 0.9, v) * 0.6 + hashUnit(seed, index, 5) * 0.4;
                writeRgb(texel.color, mixRgb(color, tip, lit), rib * (0.85 + 0.25 * (1 - across)));
                texel.relief = 1 - (across / edge) ** 2;
                texel.roughness = 0.7;
                texel.alpha = 1;
                break;
            }
        })
        .toTextureSet(1);
};

type Stroke = { from: Vec2; to: Vec2; width: number; tone: number };

/** Needles along a shoot from `from` to `to`, both sides, raked forward towards its tip. */
const needlesAlong = (seed: number, shoot: number, from: Vec2, to: Vec2, reach: number): Stroke[] => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dy);
    const [ax, ay] = [dx / length, dy / length];
    const count = Math.round(length * 160);
    return Array.from({ length: count * 2 }, (_, index) => {
        const t = Math.floor(index / 2) / count;
        const side = index % 2 ? 1 : -1;
        const jitter = hashUnit(seed, shoot, index);
        const at: Vec2 = [from[0] + dx * t, from[1] + dy * t];
        // Shorter towards the tip of the shoot, raked about 50° forward.
        const needle = reach * (1 - t * 0.6) * (0.75 + 0.5 * jitter);
        const [rake, out] = [0.65, 0.76];
        return {
            from: at,
            to: [at[0] + (ax * rake - ay * out * side) * needle, at[1] + (ay * rake + ax * out * side) * needle],
            width: 0.006,
            tone: jitter,
        };
    });
};

/**
 * A spruce frond seen from above: a stem from the top edge of the card to near its foot, close-set needles
 * raked forward along it and along a few side shoots, lighter towards the tips. Clear everywhere else.
 */
export const frondTexture = ({ seed, color, tip, size = 256 }: Options & { tip: Rgb }) => {
    const stem: [Vec2, Vec2] = [
        [0.5, 0.98],
        [0.5 + (hashUnit(seed, 0, 1) - 0.5) * 0.15, 0.06],
    ];
    const shoots = Array.from({ length: 6 }, (_, shoot): [Vec2, Vec2] => {
        const t = 0.15 + (shoot / 6) * 0.6;
        const from: Vec2 = [stem[0][0] + (stem[1][0] - stem[0][0]) * t, stem[0][1] + (stem[1][1] - stem[0][1]) * t];
        const side = shoot % 2 ? 1 : -1;
        const reach = 0.32 * (1 - t * 0.7);
        return [from, [from[0] + side * reach * 0.8, from[1] - reach * 0.75]];
    });
    const strokes: Stroke[] = [
        ...[stem, ...shoots].map(([from, to], shoot) => ({ from, to, width: shoot ? 0.006 : 0.01, tone: 0 })),
        ...needlesAlong(seed, 0, ...stem, 0.11),
        ...shoots.flatMap(([from, to], shoot) => needlesAlong(seed, shoot + 1, from, to, 0.07)),
    ];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            for (const { from, to, width, tone } of strokes) {
                const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
                const t = clamp(((u - from[0]) * dx + (v - from[1]) * dy) / (dx * dx + dy * dy), 0, 1);
                const away = Math.hypot(u - from[0] - dx * t, v - from[1] - dy * t);
                if (away > width * (1 - t * 0.5)) continue;

                writeRgb(texel.color, mixRgb(color, tip, t * 0.5 + tone * 0.4 + (1 - v) * 0.2), 1);
                texel.relief = 1 - away / width;
                texel.roughness = 0.75;
                texel.alpha = 1;
                break;
            }
        })
        .toTextureSet(0.8);
};

/** Cushion moss close to: a dense fur of tiny stems, greener on the crowns and darker in the hollows. */
export const mossTexture = ({ seed, color, tint, size = 256 }: Options & { tint: Rgb }) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const crowns = noise.fractal(u, v, 6, 3);
            const stems = hashUnit(seed, x, y);
            const fur = noise.sample(u, v, 64);
            const lit = smoothstep(0.35, 0.7, crowns);
            writeRgb(texel.color, mixRgb(color, tint, lit * 0.7 + stems * 0.2), 0.55 + 0.35 * fur + 0.25 * stems);
            texel.relief = crowns * 0.5 + fur * 0.35 + stems * 0.15;
            texel.roughness = 0.97;
        })
        .toTextureSet(3);
};
