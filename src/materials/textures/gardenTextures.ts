import { clamp, lerp, smoothstep } from '../../shared/math';
import { hashUnit, SeededRandom } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, rgbFromHex, scaleRgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { type Texel, TexelCanvas, type TextureSet } from './TexelCanvas';

/**
 * The botanical gardens' own surfaces: whole leaves, each painted on a card from its stalk at `v` = 0 to its tip at
 * 1 with its midrib up the middle, the misted glass of a hothouse with leaves pressed against it, and raked gravel.
 */

type LeafOptions = { seed: number; color: Rgb; tip: Rgb; size?: number };

/** Paints a leaf's flesh at a texel: `lit` runs its colour towards the tip's, `shade` darkens it, `relief` raises it. */
const flesh = (texel: Texel, { color, tip }: LeafOptions, lit: number, shade: number, relief: number): void => {
    writeRgb(texel.color, mixRgb(color, tip, clamp(lit, 0, 1)), shade);
    texel.relief = relief;
    texel.roughness = 0.55;
    texel.alpha = 1;
};

type FeatherOptions = LeafOptions & {
    /** Leaflets down each side. */
    leaflets: number;
    /** How far each leaflet leans towards the tip by its end, in shares of the frond. */
    rake: number;
    /** The share of the space between two leaflets that they fill, from 0 to 1. */
    fullness: number;
    /** Where up the frond the leaflets begin: below it is bare stalk. */
    stalk: number;
    /** Where up the frond its leaflets are longest. */
    broadest: number;
    /** Lobes along each leaflet, as a fern's have; a palm's have none. */
    lobes?: number;
};

/** A frond of leaflets down both sides of a midrib: a palm's long and bladed, a fern's short and lobed. */
export const featherLeafTexture = (options: FeatherOptions): TextureSet => {
    const { seed, leaflets, rake, fullness, stalk, broadest, lobes = 0, size = 512 } = options;
    const longest = (v: number): number => {
        const rising = clamp((v - stalk) / (broadest - stalk), 0, 1);
        const falling = clamp((1 - v) / (1 - broadest), 0, 1);
        return Math.min(0.35 + 0.65 * smoothstep(0, 1, rising), Math.sqrt(falling) * 0.96 + 0.04);
    };
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            const side = u < 0.5 ? 0 : 1;
            const out = Math.abs(u - 0.5) * 2;
            if (out < 0.035 * (1 - v * 0.75)) {
                flesh(texel, options, 0.85, 1.05, 1);
                return;
            }
            // The leaflet that reaches this far out here grew from lower down, curving up as it went.
            const from = v - rake * out ** 1.25;
            const scaled = ((from - stalk) / (1 - stalk)) * leaflets + side * 0.5;
            const leaflet = Math.floor(scaled);
            if (from < stalk || from > 0.99) return;

            const reach = longest(from) * (0.88 + 0.12 * hashUnit(seed, leaflet, side));
            const along = out / reach;
            if (along >= 1) return;

            const lobe = lobes ? 0.72 + 0.28 * Math.abs(Math.sin(along * lobes * Math.PI)) : 1;
            const half = 0.5 * fullness * lobe * (1 - along ** 2.4);
            const across = Math.abs(scaled - leaflet - 0.5);
            if (across > half) return;

            const crease = smoothstep(0, 0.12, across);
            const tone = hashUnit(seed, leaflet, side, 'tone');
            flesh(
                texel,
                options,
                along * 0.45 + tone * 0.35 + v * 0.2,
                (0.78 + 0.22 * crease) * (0.9 + 0.2 * tone),
                0.4 + 0.5 * crease * (1 - across / half),
            );
        })
        .toTextureSet(1.2);
};

/** A banana's leaf: one broad blade with fine veins running out from a pale midrib, torn along them by the wind. */
export const bladeLeafTexture = (options: LeafOptions & { tears: number }): TextureSet => {
    const { seed, tears, size = 512 } = options;
    const veins = 46;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            const side = u < 0.5 ? 0 : 1;
            const out = Math.abs(u - 0.5) * 2;
            if (out < 0.05 * (1 - v * 0.7)) {
                flesh(texel, options, 1, 1.15, 1);
                return;
            }
            if (v < 0.1) return;

            const blade = (v - 0.1) / 0.9;
            const reach = 0.97 * Math.sin(Math.PI * blade ** 0.85) ** 0.55;
            if (out > reach) return;

            const from = v - 0.09 * out;
            const vein = from * veins;
            const torn = Math.floor(vein / 3);
            const isTorn = hashUnit(seed, torn, side, 'tear') < tears;
            const gap = Math.abs(vein / 3 - torn - 0.5) * (1 + 0.4 * hashUnit(seed, torn, side));
            const starts = 0.12 + 0.5 * hashUnit(seed, torn, side, 'depth');
            if (isTorn && out > starts && gap < 0.1 * (out - starts) + 0.012) return;

            const ripple = Math.abs((vein % 1) - 0.5) * 2;
            const tone = hashUnit(seed, torn, side, 'tone');
            const dry = smoothstep(0.86, 1, out / reach) * 0.3;
            flesh(texel, options, 0.2 + tone * 0.4 + out * 0.2, 0.86 + 0.16 * ripple - dry, 0.4 + 0.3 * ripple);
        })
        .toTextureSet(1);
};

/** A fan palm's leaf: blades pleated round from the end of the stalk, split from one another towards their ends. */
export const fanLeafTexture = (options: LeafOptions & { blades: number }): TextureSet => {
    const { seed, blades, size = 512 } = options;
    const heart: Vec2 = [0.5, 0.42];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            const [du, dv] = [u - heart[0], v - heart[1]];
            if (v < heart[1] && Math.abs(du) < 0.014) {
                flesh(texel, options, 0.8, 1, 1);
                return;
            }
            const reach = Math.hypot(du, dv) / 0.54;
            // Round from straight down, where the stalk comes in and no blade grows.
            const round = (Math.atan2(du, -dv) / (Math.PI * 2) + 1) % 1;
            if (round < 0.07 || round > 0.93) return;

            const scaled = ((round - 0.07) / 0.86) * blades;
            const blade = Math.floor(scaled);
            const across = Math.abs(scaled - blade - 0.5) * 2;
            const length = 0.84 + 0.14 * hashUnit(seed, blade) - 0.16 * Math.abs(round - 0.5) * 2;
            const split = smoothstep(0.5, 1, reach / length);
            if (reach > length || across > 1 - split * 0.94) return;

            flesh(texel, options, reach * 0.7 + hashUnit(seed, blade, 'tone') * 0.3, 1.05 - across * 0.35, 1 - across);
        })
        .toTextureSet(1.4);
};

/** A climber's great heart-shaped leaf, cut in from its edge between the veins and holed beside its midrib. */
export const splitLeafTexture = (options: LeafOptions & { fingers: number }): TextureSet => {
    const { seed, fingers, size = 256 } = options;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            const side = u < 0.5 ? 0 : 1;
            const out = Math.abs(u - 0.5) * 2;
            if (v < 0.16 && out > 0.05) {
                // The two lobes of the heart, either side of the stalk.
                const lobe = Math.hypot((out - 0.4) / 0.42, (v - 0.18) / 0.16);
                if (lobe > 1) return;
            }
            const reach = 0.95 * Math.sin(Math.PI * clamp(0.2 + v * 0.8, 0, 1) ** 0.82) ** 0.75;
            if (out > reach || v > 0.985) return;

            if (out < 0.025) {
                flesh(texel, options, 1, 1.1, 1);
                return;
            }
            const scaled = (v - 0.34 * out) * fingers + side * 0.35;
            const finger = Math.floor(scaled);
            const across = Math.abs(scaled - finger - 0.5) * 2;
            const cut = 0.45 + 0.25 * hashUnit(seed, finger, side);
            const isCut = out / reach > cut && across > 1.02 - 0.42 * (out / reach - cut + 0.35);
            const hole = Math.hypot((out - 0.2) / 0.09, (across - 1) / 0.32) < 1 && v > 0.2 && v < 0.8;
            if ((isCut && v > 0.12 && v < 0.93) || hole) return;

            const vein = smoothstep(0, 0.14, across);
            flesh(texel, options, 0.25 + (1 - vein) * 0.6 + v * 0.15, 0.86 + 0.14 * vein, 0.5 + 0.3 * vein);
        })
        .toTextureSet(1.2);
};

/** The shadows leaves throw on misted glass: how dark each spot of a wrapping square is, from 0 to 1. */
const pressedLeaves = (seed: number, fronds: number, side: number): Float32Array => {
    const shade = new Float32Array(side * side);
    const random = new SeededRandom(seed);
    const wrap = (value: number) => ((value % side) + side) % side;
    const dab = (x: number, y: number, radius: number, depth: number): void => {
        for (let row = Math.floor(y - radius); row <= y + radius; row++)
            for (let column = Math.floor(x - radius); column <= x + radius; column++) {
                if (Math.hypot(column - x, row - y) > radius) continue;

                const index = wrap(row) * side + wrap(column);
                shade[index] = Math.max(shade[index], depth);
            }
    };
    for (let frond = 0; frond < fronds; frond++) {
        const depth = random.range(0.35, 1);
        const length = random.range(0.2, 0.42) * side;
        const [x, y] = [random.range(0, side), random.range(0, side)];
        const heading = Math.PI / 2 + random.range(-1.3, 1.3);
        const bend = random.range(-1.5, 1.5);
        const [leaflets, reach] = [Math.round(length / (side * 0.017)), random.range(0.05, 0.09) * side];
        let [px, py] = [x, y];
        for (let leaflet = 0; leaflet < leaflets; leaflet++) {
            const t = leaflet / leaflets;
            const angle = heading + bend * t;
            px += (Math.cos(angle) * length) / leaflets;
            py += (Math.sin(angle) * length) / leaflets;
            dab(px, py, side * 0.0022, depth);
            const long = reach * Math.sin(Math.PI * (0.15 + t * 0.85)) ** 0.7;
            for (const hand of [-1, 1])
                for (let step = 1; step < long; step += 1.2) {
                    const lean = angle + hand * (1.1 - t * 0.4);
                    const width = side * 0.0036 * (1 - (step / long) ** 1.6) + 0.2;
                    dab(px + Math.cos(lean) * step, py + Math.sin(lean) * step, width, depth);
                }
        }
    }
    return softened(shade, side);
};

/** A wrapping square blurred a little, as what stands behind misted glass is. */
const softened = (values: Float32Array, side: number): Float32Array => {
    const reach = 1;
    let from = values;
    for (const [dx, dy] of [
        [1, 0],
        [0, 1],
    ]) {
        const to = new Float32Array(from.length);
        for (let y = 0; y < side; y++)
            for (let x = 0; x < side; x++) {
                let sum = 0;
                for (let step = -reach; step <= reach; step++)
                    sum += from[((y + dy * step + side) % side) * side + ((x + dx * step + side) % side)];
                to[y * side + x] = sum / (reach * 2 + 1);
            }
        from = to;
    }
    return from;
};

type HothouseGlassOptions = {
    seed: number;
    /** Leaves pressed against it to a repeat. */
    fronds: number;
    /** How much algae has greened it, from 0 (none) to 1. */
    algae: number;
    size?: number;
};

/** The evening behind a hothouse's glass, from the ground up: how high each colour lies, as a share of the glass. */
const eveningSky: readonly (readonly [number, Rgb])[] = [
    [0, rgbFromHex('#ffa23c')],
    [0.24, rgbFromHex('#ff9438')],
    [0.42, rgbFromHex('#ef7040')],
    [0.66, rgbFromHex('#b0587a')],
    [1, rgbFromHex('#5a55a0')],
];

const eveningAt = (height: number): Rgb => {
    const above = eveningSky.findIndex(([from]) => from >= height);
    const [low, high] = [eveningSky[Math.max(0, above - 1)], eveningSky[above]];
    return mixRgb(low[1], high[1], clamp((height - low[0]) / Math.max(1e-4, high[0] - low[0]), 0, 1));
};

/**
 * A hothouse's misted wall as a glow map, twice as tall as it is wide: the last of a gold evening behind it, trees dark
 * against the foot of the sky, the glass running with wet and greening low down, and the shadows of the leaves pressed
 * against it.
 */
export const hothouseGlassTexture = ({ seed, fronds, algae, size = 1024 }: HothouseGlassOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const side = 512;
    const leaves = pressedLeaves(seed, fronds, side);
    // The mist, the trees and the algae change slowly over the glass, so they are worked out once to several texels.
    const broad = 256;
    const clouding = (period: number): Float32Array =>
        Float32Array.from({ length: broad * broad }, (_, index) =>
            noise.fractal((index % broad) / broad, Math.floor(index / broad) / broad, period, 4),
        );
    const [mists, slimes] = [clouding(5), clouding(9)];
    const treetops = Float32Array.from({ length: size }, (_, x) => noise.fractal(x / size, 0.5, 4, 5));
    const further = Float32Array.from({ length: size }, (_, x) => noise.fractal(x / size, 0.1, 3, 5));
    const [shadow, slime, near, far] = [
        rgbFromHex('#141a08'),
        rgbFromHex('#3c4a10'),
        rgbFromHex('#1c1606'),
        rgbFromHex('#a85a1c'),
    ];
    return {
        map: new TexelCanvas(size)
            .paint((texel, { u, v, x }) => {
                const patch = Math.floor(v * broad) * broad + Math.floor(u * broad);
                const soft = 0.02;
                const behind = 1 - smoothstep(-soft * 2, soft * 2, v - 0.16 - further[x] * 0.22);
                const before = 1 - smoothstep(-soft, soft, v - 0.04 - treetops[x] * 0.24);
                const trees = mixRgb(mixRgb(eveningAt(v), far, behind * 0.7), near, before * 0.82);
                const mist = 0.86 + (mists[patch] - 0.5) * 0.4;
                const run = smoothstep(0.7, 0.86, noise.sample(u, v, 128, 5)) * 0.1;
                const green = algae * smoothstep(0.5, 0.75, slimes[patch]) * (1 - smoothstep(0.1, 0.6, v) * 0.6);
                const leaf = leaves[Math.floor(v * side) * side + Math.floor(u * side)];
                const glass = scaleRgb(mixRgb(trees, slime, clamp(green, 0, 0.85)), mist - run);
                writeRgb(texel.color, mixRgb(glass, shadow, leaf * 0.7));
            })
            .colorImage(),
    };
};

/** Pale gravel raked into straight furrows, a stray stone or two rolled out of line. */
export const rakedGravelTexture = ({
    seed,
    color,
    furrows,
    size = 512,
}: Pick<LeafOptions, 'seed' | 'color' | 'size'> & { furrows: number }): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const wander = (noise.fractal(u, v, 4, 2) - 0.5) * 0.02;
            const ridge = 0.5 + 0.5 * Math.sin((v + wander) * furrows * Math.PI * 2);
            const stone = hashUnit(seed, x >> 1, y >> 1);
            writeRgb(texel.color, color, 0.72 + ridge * 0.22 + (stone - 0.5) * 0.3);
            texel.relief = ridge * 0.7 + stone * 0.3;
            texel.roughness = 0.95;
        })
        .toTextureSet(1.8);
};

/** A thicket of bamboo seen from outside: pale jointed culms, darker ones behind them, and black between. */
export const bambooThicketTexture = ({ seed, color, tip, size = 512 }: LeafOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const rows = [
        { culms: 34, shade: 0.28, thick: 0.34 },
        { culms: 22, shade: 0.55, thick: 0.3 },
        { culms: 13, shade: 1, thick: 0.24 },
    ];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            writeRgb(texel.color, rgbFromHex('#10160a'));
            texel.relief = 0;
            texel.roughness = 0.9;
            for (const [depth, { culms, shade, thick }] of rows.entries()) {
                const place = u * culms;
                const culm = Math.floor(place);
                const tone = hashUnit(seed, depth, culm);
                const across = Math.abs(place - culm - 0.3 - tone * 0.4) / (thick * (0.7 + tone * 0.5));
                if (across > 1) continue;

                const joint = (v * 16 + tone * 7) % 1;
                const ring = joint < 0.04 ? 0.6 : 1;
                writeRgb(
                    texel.color,
                    mixRgb(color, tip, tone * 0.8),
                    shade * ring * (0.55 + 0.45 * Math.sqrt(1 - across * across)),
                );
                texel.relief = 0.3 + depth * 0.3 * Math.sqrt(1 - across * across);
                texel.roughness = 0.5;
            }
            // Leaves hang over them in drifts, thicker the higher up.
            const drift = noise.fractal(u, v, 24, 2);
            if (drift > 0.62) writeRgb(texel.color, mixRgb(color, tip, (drift - 0.62) * 4), 0.7);
        })
        .toTextureSet(1.4);
};

/** One leaf or flower of a spray, seen `out` from its middle (1 at the longest it gets) and `angle` round from its tip. */
type SprayPiece = {
    count: number;
    length: Vec2;
    edge: (angle: number) => number;
    tint?: (out: number) => number;
    /** How many shoots its pieces grow along, out from the middle, so that the spray has no outline of its own; none, all over it. */
    shoots?: number;
};

/** A spray of small leaves or flowers scattered over a card and laid one over the next, those higher up it the paler. */
const sprayTexture = (
    { seed, color, tip, size = 512 }: LeafOptions,
    { count, length, edge, tint, shoots }: SprayPiece,
) => {
    const pieces = Array.from({ length: count }, (_, index) => {
        const shoot = shoots ? index % shoots : 0;
        const along = Math.sqrt(hashUnit(seed, index, 1));
        const reach = shoots ? along * lerp(0.24, 0.45, hashUnit(seed, shoot, 7)) : 0.43 * along;
        // A shoot bends a little on its way, and what grows on it stands off it to either side.
        const around = shoots
            ? ((shoot + 0.7 * hashUnit(seed, shoot, 8)) / shoots) * Math.PI * 2 +
              (hashUnit(seed, shoot, 9) - 0.5) * along * 1.6 +
              (hashUnit(seed, index, 2) - 0.5) * 0.5
            : hashUnit(seed, index, 2) * Math.PI * 2;
        return {
            u: 0.5 + Math.cos(around) * reach,
            v: 0.5 + Math.sin(around) * reach,
            points: around + (hashUnit(seed, index, 3) - 0.5) * 1.6,
            length: length[0] + (length[1] - length[0]) * hashUnit(seed, index, 4),
            tone: hashUnit(seed, index, 5),
        };
    });
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            for (let index = pieces.length - 1; index >= 0; index--) {
                const piece = pieces[index];
                const [du, dv] = [u - piece.u, v - piece.v];
                const out = Math.hypot(du, dv) / piece.length;
                if (out >= 1) continue;

                const turned = Math.atan2(dv, du) - piece.points;
                const rim = edge(Math.atan2(Math.sin(turned), Math.cos(turned)));
                if (out >= rim) continue;

                const lit = smoothstep(0.1, 0.9, v) * 0.45 + piece.tone * 0.55 - (tint?.(out) ?? 0);
                writeRgb(texel.color, mixRgb(color, tip, clamp(lit, 0, 1)), 1.05 - 0.2 * out);
                texel.relief = 1 - out / rim;
                texel.roughness = 0.65;
                texel.alpha = 1;
                break;
            }
        })
        .toTextureSet(1);
};

/** A spray of Japanese maple: small leaves of seven points, the longest ahead and the two by the stalk the shortest. */
export const mapleSprayTexture = (options: LeafOptions) =>
    sprayTexture(options, {
        count: 170,
        length: [0.05, 0.08],
        edge: (angle) => (0.24 + 0.76 * Math.abs(Math.cos(angle * 3.5)) ** 2.2) * (0.5 + 0.5 * Math.cos(angle / 2)),
    });

/** A bough of cherry in full flower: five notched petals to each, deeper pink at the heart. */
export const cherrySprayTexture = (options: LeafOptions) =>
    sprayTexture(options, {
        count: 120,
        length: [0.045, 0.07],
        edge: (angle) => {
            const petal = Math.abs(Math.cos(angle * 2.5));
            return 0.4 + 0.6 * petal ** 0.6 - 0.16 * smoothstep(0.93, 1, petal);
        },
        tint: (out) => 1 - smoothstep(0.12, 0.4, out),
    });

/** A spray of vine: broad leaves of five blunt points that lie over one another like tiles, thick enough for a roof. */
export const vineSprayTexture = (options: LeafOptions) =>
    sprayTexture(options, {
        count: 74,
        shoots: 7,
        length: [0.06, 0.105],
        edge: (angle) =>
            (0.62 + 0.38 * Math.abs(Math.cos(angle * 2.5)) ** 1.3) *
            (0.72 + 0.28 * Math.cos(angle)) *
            // The notch where the stalk goes in.
            (1 - 0.55 * smoothstep(2.75, Math.PI, Math.abs(angle))),
        tint: (out) => 0.16 * smoothstep(0.5, 0, out),
    });

/** A spray of bougainvillea: papery bracts in threes, paler towards their edges, hardly a leaf to be seen among them. */
export const bractSprayTexture = (options: LeafOptions) =>
    sprayTexture(options, {
        count: 150,
        shoots: 8,
        length: [0.032, 0.056],
        edge: (angle) => 0.5 + 0.5 * Math.abs(Math.cos(angle * 1.5)) ** 0.7,
        tint: (out) => 0.3 * (1 - smoothstep(0.05, 0.35, out)),
    });

/** One mat of tatami, twice as long as it is wide: fine rush woven across it, bound down both long edges in dark cloth. */
export const tatamiTexture = ({ seed, color, size = 512 }: Omit<LeafOptions, 'tip'>): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const rush = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 * 90);
            const seam = Math.min(v, 1 - v) < 0.004;
            const bound = Math.min(u, 1 - u) < 0.032;
            const worn = noise.fractal(u, v, 3, 3);
            writeRgb(texel.color, bound ? [0.012, 0.016, 0.014] : color, seam ? 0.4 : 0.82 + rush * 0.12 + worn * 0.2);
            texel.relief = bound ? 0.9 : rush * 0.4;
            texel.roughness = bound ? 0.8 : 0.72;
        })
        .toTextureSet(1);
};
