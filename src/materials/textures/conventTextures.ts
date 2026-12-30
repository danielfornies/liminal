import { smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, scaleRgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureOptions, type TextureSet } from './TexelCanvas';

/** The painted tiles of the convent on the cliff: a border of keys and daisies, and a table painted with lemons. */

/** One turn of a Greek key on seven squares by seven, its line drawn where there is a 1. */
const key = ['1111111', '1000001', '1011101', '1010101', '1010001', '1011111', '1000000'] as const;

/**
 * A border laid round a floor of brown tiles: a black key along both its sides, and between them a row of white daisies on
 * ochre. It runs along `u`, four tiles to a repeat, and `v` goes once across it.
 */
export const keyBorderTexture = ({
    seed,
    dark,
    pale,
    ochre,
}: {
    seed: number;
    dark: Rgb;
    pale: Rgb;
    ochre: Rgb;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(512)
        .paint((texel, { u, v }) => {
            const across = Math.min(v, 1 - v);
            const tile = u * 4;
            const [tu, tv] = [tile % 1, (v - 0.5) * 2.4];
            let color = pale;
            if (across < 0.03) color = dark;
            else if (across < 0.27) {
                const cell = (tile * 2) % 1;
                const row = Math.min(6, Math.floor(((across - 0.03) / 0.24) * 7));
                color = key[row][Math.min(6, Math.floor(cell * 7))] === '1' ? dark : pale;
            } else if (across < 0.3) color = dark;
            else {
                const [x, y] = [tu - 0.5, tv * 0.5];
                const reach = Math.hypot(x, y);
                const angle = Math.atan2(y, x);
                const petal = 0.2 * (0.55 + 0.45 * Math.abs(Math.cos(angle * 4)));
                const diamond = Math.abs(Math.abs(x) - 0.5) + Math.abs(y);
                color = diamond < 0.16 ? dark : reach < 0.045 ? ochre : reach < petal ? pale : ochre;
            }
            const joint = smoothstep(0.012, 0.004, Math.min(tu, 1 - tu));
            const wear = noise.fractal(u, v, 6, 4);
            const tone = 0.92 + hashUnit(hash(seed, Math.floor(tile)), 1) * 0.1 - joint * 0.35;
            writeRgb(texel.color, mixRgb(color, pale, smoothstep(0.62, 0.95, wear) * 0.35), tone);
            texel.relief = 0.6 - joint * 0.4;
            texel.roughness = 0.35 + wear * 0.3;
        })
        .toTextureSet(1.2);
};

/** Lime plaster thrown on a vault by hand and never floated: ridges and dabs lying all one way, along `u`, one over the next. */
export const thrownPlasterTexture = ({ seed, color, size = 512 }: TextureOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const bend = noise.fractal(u, v, 3, 3) * 0.12;
            const dabs = noise.sample(u, v + bend, 5, 15) * 0.6 + noise.sample(u, v + bend, 9, 31) * 0.4;
            const lips = smoothstep(0.3, 0.8, dabs);
            const mottle = noise.fractal(u, v, 4, 4);
            writeRgb(texel.color, color, 0.95 + (mottle - 0.5) * 0.1 + lips * 0.04);
            texel.relief = lips * 0.8 + mottle * 0.2;
            texel.roughness = 0.62 + (1 - lips) * 0.2;
        })
        .toTextureSet(6);
};

/** Sisal woven in ribs, two threads of it a little paler than the rest. */
export const sisalTexture = ({ seed, color, size = 256 }: TextureOptions): TextureSet => {
    const noise = new PeriodicNoise(seed);
    return new TexelCanvas(size)
        .paint((texel, { u, v, x }) => {
            const rib = Math.abs(((v * 26) % 1) - 0.5) * 2;
            const twist = Math.abs(((u * 40 + (Math.floor(v * 26) % 2) * 0.5) % 1) - 0.5) * 2;
            const thread = hashUnit(hash(seed, x >> 2), Math.floor(v * 26));
            const tone = 0.72 + (1 - rib) * 0.22 + (1 - twist) * 0.12 + thread * 0.16;
            writeRgb(texel.color, color, tone * (0.94 + noise.fractal(u, v, 4, 3) * 0.12));
            texel.relief = (1 - rib) * 0.7 + (1 - twist) * 0.3;
            texel.roughness = 0.95;
        })
        .toTextureSet(2.5);
};

/** What a ring of the table is painted with: how far out it runs, and the ground of it. */
type Band = { to: number; ground: Rgb };

/**
 * The top of a table of painted lava stone, once over the whole of it: a sun of rings in the middle, a wreath of lemons
 * among their leaves on blue, and a border of eyes round the rim.
 */
export const lemonTableTexture = ({
    seed,
    blue,
    leaf,
    lemon,
    rose,
    cream,
}: {
    seed: number;
    blue: Rgb;
    leaf: Rgb;
    lemon: Rgb;
    rose: Rgb;
    cream: Rgb;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const bands: readonly Band[] = [
        { to: 0.1, ground: lemon },
        { to: 0.16, ground: blue },
        { to: 0.2, ground: cream },
        { to: 0.25, ground: scaleRgb(blue, 0.6) },
        { to: 0.88, ground: blue },
        { to: 1, ground: cream },
    ];
    const things = 46;
    const scattered = Array.from({ length: things }, (_, index) => {
        const roll = (draw: number) => hashUnit(hash(seed, 'fruit', index), draw);
        const angle = index * 2.39996;
        const out = 0.3 + 0.52 * Math.sqrt((index + 0.5) / things);
        return {
            x: Math.cos(angle) * out,
            y: Math.sin(angle) * out,
            turn: roll(1) * Math.PI,
            size: 0.055 + roll(2) * 0.03,
            color: index % 3 === 0 ? lemon : index % 7 === 1 ? rose : leaf,
            long: index % 3 === 0 ? 1.35 : 2.2,
        };
    });
    return new TexelCanvas(512)
        .paint((texel, { u, v }) => {
            const [x, y] = [u * 2 - 1, v * 2 - 1];
            const reach = Math.hypot(x, y);
            const angle = Math.atan2(y, x);
            const ground = (bands.find(({ to }) => reach < to) ?? bands[bands.length - 1]).ground;
            const brush = noise.fractal(u, v, 14, 4);
            let color = mixRgb(ground, cream, smoothstep(0.55, 0.9, brush) * 0.4);
            if (reach > 0.27 && reach < 0.88)
                for (const thing of scattered) {
                    const [dx, dy] = [x - thing.x, y - thing.y];
                    const [cos, sin] = [Math.cos(thing.turn), Math.sin(thing.turn)];
                    const [along, aside] = [(dx * cos + dy * sin) / thing.long, dy * cos - dx * sin];
                    const away = Math.hypot(along, aside) / thing.size;
                    if (away < 1)
                        color = mixRgb(
                            scaleRgb(thing.color, away > 0.82 ? 0.5 : 0.85 + brush * 0.3),
                            cream,
                            smoothstep(0.35, 0.05, Math.hypot(along - 0.02, aside + 0.02) / thing.size) * 0.35,
                        );
                }
            if (reach > 0.88) {
                const eye = ((angle / (Math.PI * 2)) * 48 + 48) % 1;
                const away = Math.hypot((eye - 0.5) * 0.12, reach - 0.94);
                if (away < 0.045) color = away < 0.014 ? cream : away < 0.03 ? scaleRgb(blue, 0.4) : lemon;
            }
            writeRgb(texel.color, color, 0.96 + brush * 0.08);
            texel.relief = 0.5 + brush * 0.1;
            texel.roughness = 0.12 + brush * 0.12;
        })
        .toTextureSet(0.8);
};
