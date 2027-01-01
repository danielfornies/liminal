import { lerp2, polar } from '../../shared/geometry';
import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import type { Vec2 } from '../../types/geometry';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { overlayPhoto, scatteredPhoto } from './surfacePhotos';
import { type Texel, TexelCanvas, type TextureOptions } from './TexelCanvas';

/** For a generator that lays a photograph: the metres it covers along `u` and `v`, as its `repeatMeters`. */
type LaidOptions = TextureOptions & { meters: Vec2 };

/** Pebbledash: a render thrown with small stones, flaking off in patches. Its stains are the material's `patches`. */
export const pebbledashTexture = ({ seed, color, size = 512 }: TextureOptions) => {
    const noise = new PeriodicNoise(seed);
    const bare: Rgb = [0.5, 0.46, 0.4];
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const stone = hashUnit(seed, x >> 1, y >> 1);
            const flake = smoothstep(0.66, 0.74, noise.fractal(u, v, 3, 4));
            const pebble = stone > 0.72 ? 1.18 : stone < 0.2 ? 0.78 : 1;
            writeRgb(texel.color, mixRgb(color, bare, flake), pebble);
            texel.relief = flake > 0.5 ? 0.2 : 0.5 + (stone > 0.72 ? 0.4 : 0) + (stone < 0.2 ? -0.2 : 0);
            texel.roughness = 0.94;
        })
        .toTextureSet(1.8);
};

/** Mud plaster over straw: smoothed by hand, cracked in the sun, a few stalks left showing. */
export const adobeTexture = ({ seed, color, size = 512 }: TextureOptions) => {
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
export const saltCrustTexture = ({ seed, color, size = 512 }: TextureOptions) => {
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
export const birchBarkTexture = ({ seed, color, size = 512 }: TextureOptions) => {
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
export const rootBankTexture = ({ seed, color, meters, size = 512 }: LaidOptions) => {
    const noise = new PeriodicNoise(seed);
    const root: Rgb = [0.36, 0.28, 0.2];
    const canvas = new TexelCanvas(size);
    const soil = scatteredPhoto({ seed, meters, photo: 'soil', canvas });
    return canvas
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
            overlayPhoto(texel, soil, u, v, 1 - Math.min(1, tangle) * 0.7);
        })
        .toTextureSet(2.2);
};

/** Leaves of a clipped hedge across its texture, and how many of them lie over one another at each. */
const hedgeCells = 44;
const hedgeLayers = 3;

/**
 * The small narrow leaves of a clipped hedge, lying over one another every way, the outermost catching the light
 * and the ones beneath in the shade of them. `rows` is how many leaves stand up the texture. A `ragged` strip is the
 * hedge's top edge: shoots standing up from its foot (v = 0), ever fewer the higher, with clear air between.
 */
const hedgeLeaves = (
    { seed, color, tip, size = 512 }: TextureOptions & { tip: Rgb },
    rows: number,
    ragged: boolean,
) => {
    const noise = new PeriodicNoise(seed);
    const leaves = Array.from({ length: hedgeCells * rows * hedgeLayers }, (_, index) => {
        const random = (salt: number) => hashUnit(seed, index, salt);
        const angle = ragged ? Math.PI / 2 + (random(3) - 0.5) * 1.7 : random(3) * Math.PI * 2;
        return {
            across: random(1),
            up: random(2),
            cos: Math.cos(angle),
            sin: Math.sin(angle),
            length: 0.55 + 0.4 * random(4),
            width: 0.17 + 0.09 * random(5),
            depth: random(6),
            tone: random(7),
        };
    });
    return new TexelCanvas(size, (size * rows) / hedgeCells)
        .paint((texel, { u, v }) => {
            const [x, y] = [u * hedgeCells, v * rows];
            const [column, row] = [Math.floor(x), Math.floor(y)];
            const young = noise.fractal(u, v, 3, 3);
            let top = -1;
            writeRgb(texel.color, color, 0.42);
            texel.relief = 0;
            texel.roughness = 0.96;
            texel.alpha = ragged ? 0 : 1;
            for (let cell = 0; cell < 9; cell++) {
                const [i, j] = [column + (cell % 3) - 1, row + Math.floor(cell / 3) - 1];
                if (ragged && (j < 0 || j >= rows)) continue;

                const first = (((j + rows) % rows) * hedgeCells + ((i + hedgeCells) % hedgeCells)) * hedgeLayers;
                for (let layer = 0; layer < hedgeLayers; layer++) {
                    const leaf = leaves[first + layer];
                    if (leaf.depth <= top || (ragged && leaf.tone < (j + leaf.up) / rows)) continue;

                    const [dx, dy] = [x - i - leaf.across, y - j - leaf.up];
                    const along = (dx * leaf.cos + dy * leaf.sin) / leaf.length;
                    const beside = Math.abs(dy * leaf.cos - dx * leaf.sin) / leaf.width;
                    if (beside > 1 - along * along) continue;

                    top = leaf.depth;
                    const light = 0.62 + 0.42 * leaf.depth - 0.1 * smoothstep(0.25, 0, beside);
                    writeRgb(texel.color, mixRgb(color, tip, 0.45 * leaf.tone + 0.55 * young), light);
                    texel.relief = 0.3 + 0.5 * leaf.depth + 0.2 * (1 - beside);
                    texel.roughness = 0.88 + 0.08 * leaf.tone;
                    texel.alpha = 1;
                }
            }
        })
        .toTextureSet(1.4);
};

/** The face of a clipped hedge, close-leaved. */
export const clippedHedgeTexture = (options: TextureOptions & { tip: Rgb }) => hedgeLeaves(options, hedgeCells, false);

/** How much wider than tall the strip of {@link hedgeFringeTexture} is. */
export const hedgeFringeAspect = 11;

/** The shoots along the top of a clipped hedge, seen side on, for a card standing along its edge. */
export const hedgeFringeTexture = (options: TextureOptions & { tip: Rgb }) =>
    hedgeLeaves(options, hedgeCells / hedgeFringeAspect, true);

/** Straw: bundled stalks lying one way, bright and dull strands, a darker weathered patch. */
export const strawTexture = ({ seed, color, size = 256 }: TextureOptions) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x }) => {
            const strand = hashUnit(seed, x, Math.floor(noise.sample(u, v, 2, 8) * 4));
            const grey = smoothstep(0.5, 0.8, noise.fractal(u, v, 9, 3));
            writeRgb(texel.color, mixRgb(color, [0.45, 0.4, 0.28], grey * 0.4), 0.7 + strand * 0.5);
            texel.relief = strand * 0.7;
            texel.roughness = 0.95;
        })
        .toTextureSet(2);
};

/** Ploughed soil: furrows running across it, clods on the crests, a damp dark line in each trough. */
export const furrowTexture = ({ seed, color, meters, size = 512 }: LaidOptions) => {
    const noise = new PeriodicNoise(seed);
    const canvas = new TexelCanvas(size);
    const soil = scatteredPhoto({ seed, meters, photo: 'soil', canvas });
    return canvas
        .paint((texel, { u, v, x, y }) => {
            const wave = 0.5 + 0.5 * Math.sin((v * 8 + noise.fractal(u, v, 3, 3) * 0.4) * Math.PI * 2);
            const clod = hashUnit(seed, x >> 2, y >> 2) * noise.sample(u, v, 50);
            writeRgb(texel.color, color, 0.55 + wave * 0.5 + clod * 0.3);
            texel.relief = wave * 0.7 + clod * 0.3;
            texel.roughness = 0.97;
            overlayPhoto(texel, soil, u, v);
        })
        .toTextureSet(2.2);
};

/** How many clumps of grass stand side by side across a tuft texture, each one card's worth. */
export const tuftClumps = 4;

/** How many shades of blade lie side by side across a sheet of them, and how many of those are green. */
export const bladeTones = { all: 16, green: 12 } as const;

/**
 * Clumps of grass seen side on, `tuftClumps` side by side, for crossed cards that each show one: in each,
 * blades rise from a tight root in the middle of the foot (v = 0) and splay out as they climb, bowing over,
 * the tallest in the middle, with clear air between them; darker at the root, `tip` towards the ends.
 */
export const grassTuftTexture = ({
    seed,
    color,
    tip,
    foot,
    size = 256,
}: TextureOptions & { tip: Rgb; foot?: number }) => {
    const clumps = Array.from({ length: tuftClumps }, (_, clump) =>
        Array.from({ length: 34 }, (_, index) => {
            const random = (salt: number) => hashUnit(seed, clump, index, salt);
            // Rooted close together, then splaying out the further from the middle they rise.
            const base = 0.5 + (random(1) - 0.5) * 0.22;
            const splay = (base - 0.5) * 2.6 + (random(2) - 0.5) * 0.5;
            const outward = Math.abs(base - 0.5) * 2;
            return {
                base,
                splay,
                height: (0.4 + 0.6 * random(3) ** 0.6) * (1 - outward * 0.35),
                width: 0.028 + 0.026 * random(4),
                tone: random(5),
            };
        }),
    );
    return new TexelCanvas(size * tuftClumps, size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            // Grass with a bright foot is its own colour between the blades too, so none darkens far off.
            if (foot !== undefined) writeRgb(texel.color, color, 1);

            const clump = Math.min(tuftClumps - 1, Math.floor(u * tuftClumps));
            const across = u * tuftClumps - clump;
            for (const blade of clumps[clump]) {
                const t = v / blade.height;
                if (t >= 1) continue;

                // Out from the root, curving over as it goes: steep at the foot, leaning most near the tip.
                const centre = clamp(blade.base + blade.splay * 0.75 * t ** 1.5, 0.04, 0.96);
                const offset = Math.abs(across - centre);
                const half = blade.width * (1 - t) ** 0.8;
                if (offset > half) continue;

                const ridge = 1 - offset / half;
                const shade = (foot ?? 0.6) + (1 - (foot ?? 0.6)) * t + 0.15 * ridge;
                writeRgb(texel.color, mixRgb(color, tip, t * 0.75 + blade.tone * 0.3), shade);
                texel.relief = ridge;
                texel.roughness = 0.75;
                texel.alpha = 1;
            }
        })
        .toTextureSet(1.2);
};

/**
 * Blades of long grass cut one by one from a sheet: root to tip up it, green to its `tip`, and in the last quarter across it
 * straw, `dry` to `dryTip`, each strip a shade of its own.
 */
export const grassBladeTexture = ({
    seed,
    color,
    tip,
    dry,
    dryTip,
    size = 64,
}: TextureOptions & { tip: Rgb; dry: Rgb; dryTip: Rgb }) =>
    new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const strip = Math.floor(u * bladeTones.all);
            const isStraw = strip >= bladeTones.green;
            const share = clamp(v * 0.75 + hashUnit(seed, strip) * 0.3, 0, 1);
            writeRgb(texel.color, isStraw ? mixRgb(dry, dryTip, share) : mixRgb(color, tip, share), 0.62 + 0.45 * v);
            texel.roughness = 0.75;
        })
        .toTextureSet(1);

/**
 * A spray of leaves seen from outside a crown: pointed leaves radiating from the middle of the card, each
 * with a darker midrib, lit from above so the spray reads as rounded. Clear everywhere else. `narrow` ones, as an
 * olive has, are more and slimmer.
 */
export const leafClusterTexture = ({
    seed,
    color,
    tip,
    size = 256,
    narrow = false,
}: TextureOptions & { tip: Rgb; narrow?: boolean }) => {
    const leaves = Array.from({ length: narrow ? 300 : 140 }, (_, index) => {
        const reach = 0.42 * Math.sqrt(hashUnit(seed, index, 1));
        const around = hashUnit(seed, index, 2) * Math.PI * 2;
        const [u, v] = polar([0.5, 0.5], around, reach);
        // Radiating from the middle of the spray, as leaves do along their twigs.
        const angle = around + (hashUnit(seed, index, 3) - 0.5) * 1.4;
        const length = (0.045 + 0.04 * hashUnit(seed, index, 4)) * (narrow ? 0.8 : 1);
        return { u, v, cos: Math.cos(angle), sin: Math.sin(angle), length, width: length * (narrow ? 0.2 : 0.42) };
    });
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            if (narrow) clearBetween(texel, color, tip);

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

/**
 * Leaves the clear of a card between its leaves the colour they have on the whole. From afar the two are read as one, and the
 * bare canvas would turn a crown of fine leaves grey.
 */
const clearBetween = (texel: Texel, color: Rgb, tip: Rgb): void => {
    texel.alpha = 0;
    texel.roughness = 0.85;
    writeRgb(texel.color, mixRgb(color, tip, 0.4), 0.8);
};

/** How far out from its middle a plane leaf reaches `turn` radians off its stalk, as a share of its longest lobe: five lobes, toothed. */
const lobedReach = (turn: number): number => {
    const lobes = Math.max(
        ...[0, 0.95, -0.95, 1.9, -1.9].map((at, lobe) => {
            const off = Math.abs(Math.atan2(Math.sin(turn - at), Math.cos(turn - at)));
            return [1, 0.9, 0.9, 0.62, 0.62][lobe] * (1 - 0.5 * smoothstep(0.04, 0.5, off));
        }),
    );
    return lobes * (0.95 + 0.05 * Math.cos(turn * 23));
};

/**
 * A twig of a plane tree seen from outside its crown: a few broad leaves of five lobes lying over one another every way, each a
 * green of its own with paler veins, the ones beneath darker. Clear between them.
 */
export const planeTwigTexture = ({ seed, color, tip, size = 512 }: TextureOptions & { tip: Rgb }) => {
    const leaves = Array.from({ length: 46 }, (_, index) => {
        const around = index * 2.39996 + hashUnit(seed, index, 2) * 0.7;
        const [u, v] = polar([0.5, 0.5], around, 0.385 * Math.sqrt((index + 0.5) / 46));
        const angle = around + (hashUnit(seed, index, 3) - 0.5) * 1.8;
        // Some hang edge on, so that no two show the same shape.
        return {
            u,
            v,
            angle,
            long: 0.095 + 0.035 * hashUnit(seed, index, 4),
            flat: 0.55 + 0.45 * hashUnit(seed, index, 5),
        };
    });
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            clearBetween(texel, color, tip);
            for (let index = leaves.length - 1; index >= 0; index--) {
                const leaf = leaves[index];
                const [du, dv] = [u - leaf.u, v - leaf.v];
                if (Math.abs(du) > leaf.long || Math.abs(dv) > leaf.long) continue;

                const [cos, sin] = [Math.cos(leaf.angle), Math.sin(leaf.angle)];
                const [along, across] = [du * cos + dv * sin, (-du * sin + dv * cos) / leaf.flat];
                const [out, turn] = [Math.hypot(along, across) / leaf.long, Math.atan2(across, along)];
                const reach = lobedReach(turn);
                if (out >= reach) continue;

                const vein = Math.min(
                    ...[0, 0.95, -0.95, 1.9, -1.9].map((at) =>
                        Math.cos(turn - at) > 0 ? Math.abs(Math.sin(turn - at)) * out : 1,
                    ),
                );
                const depth = index / leaves.length;
                const lit = hashUnit(seed, index, 6) * 0.55 + depth * 0.45;
                writeRgb(
                    texel.color,
                    mixRgb(color, tip, clamp(lit + (1 - smoothstep(0.01, 0.045, vein)) * 0.3, 0, 1)),
                    0.68 + 0.36 * depth + 0.08 * (1 - out / reach),
                );
                texel.relief = 0.35 + 0.4 * depth + 0.25 * smoothstep(0, 0.12, vein);
                texel.roughness = 0.58;
                texel.alpha = 1;
                break;
            }
        })
        .toTextureSet(1.1);
};

/** The tufts of needles at the ends of the twigs on one card, how far out each grows and how much of the sun it has. */
const pineTufts = (seed: number, count: number) =>
    Array.from({ length: count }, (_, index) => {
        const around = index * 2.39996 + hashUnit(seed, index, 1) * 1.1;
        const away = 0.36 * Math.sqrt((index + 0.3) / count) * (0.82 + 0.3 * hashUnit(seed, index, 6));
        const [u, v] = polar([0.5, 0.5], around, away);
        return {
            u,
            v,
            around,
            away,
            long: 0.085 + 0.055 * hashUnit(seed, index, 2),
            needles: 46 + Math.floor(14 * hashUnit(seed, index, 3)),
            lit: hashUnit(seed, index, 7),
        };
    });

/**
 * The end of a pine bough seen from outside its crown: twigs forking out from the middle, each ending in a tuft of long needles,
 * with air between one tuft and the next. The tufts in front are pale at their points, and those behind them in their shade.
 */
export const pineTuftTexture = ({ seed, color, tip, size = 512 }: TextureOptions & { tip: Rgb }) => {
    const count = 32;
    const tufts = pineTufts(seed, count);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            clearBetween(texel, color, tip);
            for (let index = count - 1; index >= 0; index--) {
                const { u: cu, v: cv, around, long, needles, lit } = tufts[index];
                const [du, dv] = [u - cu, v - cv];
                // Swept outwards, as needles are by the twig they grow on.
                const heading = Math.atan2(dv, du);
                const swept = 1 + 0.45 * Math.cos(heading - around);
                const out = Math.hypot(du, dv) / (long * swept);
                if (out >= 1) continue;

                const at = ((heading / (2 * Math.PI) + 1) % 1) * needles;
                const needle = Math.floor(at);
                const reach = 0.5 + 0.5 * hashUnit(seed, index, needle, 4);
                const aside = (Math.abs(at - needle - 0.5) * 2 * Math.PI * out * long * swept) / needles;
                if (out > reach || (out > 0.12 && aside > 0.0036 * (1.2 - 0.6 * out))) continue;

                const depth = index / count;
                const share = out / reach;
                writeRgb(
                    texel.color,
                    mixRgb(
                        color,
                        tip,
                        clamp(share * 0.7 + (lit - 0.5) * 0.5 + hashUnit(seed, index, needle, 5) * 0.25, 0, 1),
                    ),
                    (0.42 + 0.58 * share) * (0.6 + 0.3 * depth + 0.25 * lit),
                );
                texel.relief = 0.3 + 0.4 * depth + 0.3 * share;
                texel.roughness = 0.88;
                texel.alpha = 1;
                break;
            }
            if (texel.alpha) return;

            for (const { around, away } of tufts) {
                const [x, y] = [u - 0.5, v - 0.5];
                const along = x * Math.cos(around) + y * Math.sin(around);
                if (along < 0 || along > away || Math.abs(y * Math.cos(around) - x * Math.sin(around)) > 0.0035)
                    continue;

                writeRgb(texel.color, twigBrown, 0.7);
                texel.roughness = 0.9;
                texel.alpha = 1;
                return;
            }
        })
        .toTextureSet(1.2);
};

const twigBrown: Rgb = [0.3, 0.22, 0.15];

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
 * raked forward along it and along a few side shoots, lighter towards the tips. Clear everywhere else. `close` ones are a
 * cypress's, which keep their colour from afar.
 */
export const frondTexture = ({
    seed,
    color,
    tip,
    size = 256,
    close = false,
}: TextureOptions & { tip: Rgb; close?: boolean }) => {
    const stem: [Vec2, Vec2] = [
        [0.5, 0.98],
        [0.5 + (hashUnit(seed, 0, 1) - 0.5) * 0.15, 0.06],
    ];
    const shoots = Array.from({ length: 6 }, (_, shoot): [Vec2, Vec2] => {
        const t = 0.15 + (shoot / 6) * 0.6;
        const from = lerp2(stem[0], stem[1], t);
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
            if (close) clearBetween(texel, color, tip);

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

/** A willow strand falling from the top of its card: where it hangs across, where it ends, how it wavers. */
type Strand = { x: number; end: number; sway: number; phase: number };

/** How a willow card's leaves hang, in texels: how far apart down a stem, how long and wide at most, how they droop. */
const willowLeaf = { spacing: 0.018, length: 0.05, breadth: 0.016, droop: 0.45 } as const;

/**
 * The leaf of `strand` covering a texel `[x, y]` texels into a card `height` texels tall, as how far along it
 * and how far across it the texel lies, each from 0 to 1, and its own jitter; none if no leaf reaches it.
 */
const willowLeafAt = (
    seed: number,
    strand: Strand,
    index: number,
    [x, y]: Vec2,
    [width, height]: Vec2,
): { along: number; across: number; jitter: number } | undefined => {
    const [spacing, length, breadth] = [
        willowLeaf.spacing * height,
        willowLeaf.length * height,
        willowLeaf.breadth * width,
    ];
    // Only the leaves whose bases hang just above the texel can reach it.
    const first = Math.max(0, Math.floor((height - y - length) / spacing - 0.5));
    const last = Math.floor((height - y) / spacing);
    for (let leaf = first; leaf <= last; leaf++) {
        const base = height - (leaf + 0.5) * spacing;
        if (base < strand.end) return undefined;

        const side = leaf % 2 ? 1 : -1;
        const jitter = hashUnit(seed, index, leaf, 5);
        const droop = willowLeaf.droop + jitter * 0.3;
        const [ax, ay] = [side * Math.sin(droop), -Math.cos(droop)];
        const [px, py] = [x - strandCentre(strand, base, height), y - base];
        const along = (px * ax + py * ay) / (length * (0.7 + 0.3 * jitter));
        if (along <= 0 || along >= 1) continue;

        const across = Math.abs(-px * ay + py * ax) / (breadth * Math.sin(Math.PI * along) ** 0.7);
        if (across < 1) return { along, across, jitter };
    }
    return undefined;
};

/**
 * How `strand` looks at a texel `point` of its card, if it covers it at all: a leaf, or the bare stem
 * between leaves.
 */
const willowTexelAt = (
    seed: number,
    strand: Strand,
    index: number,
    point: Vec2,
    card: Vec2,
): { tone: number; shade: number; relief: number } | undefined => {
    const [x, y] = point;
    const height = card[1];
    const reach = willowLeaf.length * height;
    const away = Math.abs(x - strandCentre(strand, y, height));
    if (y < strand.end - reach || away > reach) return undefined;

    if (y >= strand.end && away < 1.2) return { tone: 0, shade: 0.75, relief: 0.6 };

    const leaf = willowLeafAt(seed, strand, index, point, card);
    if (!leaf) return undefined;

    return {
        tone: (1 - y / height) * 0.35 + leaf.along * 0.35 + leaf.jitter * 0.3,
        shade: leaf.across < 0.15 ? 0.8 : 0.95 + 0.15 * (1 - leaf.across),
        relief: 1 - leaf.across ** 2,
    };
};

/** Where `strand` hangs across its card at `y` texels up a card `height` texels tall. */
const strandCentre = (strand: Strand, y: number, height: number): number =>
    strand.x + strand.sway * Math.sin(strand.phase + (y / height) * 9);

/**
 * A curtain of willow strands hung from the top edge of a tall card (v = 1): thin stems falling to uneven
 * lengths, each hung with narrow leaves on alternate sides, drooping, paler towards their tips. Clear between.
 */
export const willowStrandTexture = ({ seed, color, tip, size = 256 }: TextureOptions & { tip: Rgb }) => {
    const card: Vec2 = [size, size * 2];
    const [width, height] = card;
    const strandCount = 9;
    const strands: Strand[] = Array.from({ length: strandCount }, (_, index) => ({
        x: ((index + 0.25 + 0.5 * hashUnit(seed, index, 1)) / strandCount) * width,
        end: height * (0.03 + 0.5 * hashUnit(seed, index, 2) ** 1.5),
        sway: width * 0.014 * hashUnit(seed, index, 3),
        phase: hashUnit(seed, index, 4) * Math.PI * 2,
    }));
    return new TexelCanvas(width, height)
        .paint((texel, { u, v }) => {
            texel.alpha = 0;
            const point: Vec2 = [u * width, v * height];
            for (const [index, strand] of strands.entries()) {
                const look = willowTexelAt(seed, strand, index, point, card);
                if (!look) continue;

                writeRgb(texel.color, mixRgb(color, tip, look.tone), look.shade);
                texel.relief = look.relief;
                texel.roughness = 0.7;
                texel.alpha = 1;
                return;
            }
        })
        .toTextureSet(1);
};

/** Cushion moss close to: a dense fur of tiny stems, greener on the crowns and darker in the hollows. */
export const mossTexture = ({ seed, color, tint, size = 256 }: TextureOptions & { tint: Rgb }) => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x, y }) => {
            const crowns = noise.fractal(u, v, 14, 3);
            const stems = hashUnit(seed, x, y);
            const fur = noise.sample(u, v, 64);
            const lit = smoothstep(0.35, 0.7, crowns);
            writeRgb(
                texel.color,
                mixRgb(color, tint, lit * 0.45 + stems * 0.2 + 0.1),
                0.55 + 0.35 * fur + 0.25 * stems,
            );
            texel.relief = crowns * 0.5 + fur * 0.35 + stems * 0.15;
            texel.roughness = 0.97;
        })
        .toTextureSet(3);
};
