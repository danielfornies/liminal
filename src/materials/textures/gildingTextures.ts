import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { TexelCanvas, type TextureSet } from './TexelCanvas';

/** What is laid in gold in a basilica: the mosaic of its walls and the coffers of its ceilings. */

const golds: readonly Rgb[] = [
    [1, 0.66, 0.12],
    [1, 0.74, 0.2],
    [0.94, 0.56, 0.07],
    [1, 0.84, 0.36],
    [0.84, 0.46, 0.05],
];
const deepGold: Rgb = [0.66, 0.29, 0.03];
const mortar: Rgb = [0.52, 0.3, 0.1];

/** Acanthus scrolls growing up either side of a stem: the eye of each, from the stem and up it, how far it curls and which way. */
const scrolls = [
    { eye: [0.27, 0.25], reach: 0.2, way: 1 },
    { eye: [0.27, 0.75], reach: 0.2, way: -1 },
] as const;

/** Whether a point (`dx`, `dy`) from the eye of a scroll lies on its stem, on a leaf curling off it, or on the flower at its eye. */
const onScroll = (dx: number, dy: number, reach: number): boolean => {
    const out = Math.hypot(dx, dy) / reach;
    if (out > 1.12) return false;

    const angle = Math.atan2(dy, dx);
    if (out < 0.3) return out < 0.17 + 0.1 * Math.abs(Math.cos(angle * 3));

    const turn = (angle / (Math.PI * 2) + 1) % 1;
    const stem = ((out * 1.35 + turn) % 1) - 0.5;
    // Leaves come off the outside of the stem, seven to a turn, each a hook that thins to its tip.
    const leaf = (turn * 9 + out * 2.2) % 1;
    return Math.abs(stem) < 0.035 || (stem > 0 && stem < 0.17 * (1 - leaf) ** 1.4);
};

/**
 * What a stone at (`x`, `y`) of the pattern, each from 0 to 1, is cut from where it is not of the bright gold: great scrolls
 * in a deeper one, mirrored either side of a stem, and a stone of `jewel` at the heart of each and strung up the stem.
 */
const inlayAt = (x: number, y: number, jewel: Rgb): Rgb | undefined => {
    const side = Math.abs(x - 0.5);
    for (const { eye, reach, way } of scrolls) {
        const [dx, dy] = [side - eye[0], (y - eye[1]) * way];
        if (Math.hypot(dx, dy) < 0.014) return jewel;
        if (onScroll(dx, dy, reach)) return deepGold;
    }
    const bead = (y * 8) % 1;
    if (Math.hypot(side, (bead - 0.5) / 8) < 0.01) return jewel;
    return Math.abs(side - 0.02) < 0.004 ? deepGold : undefined;
};

/**
 * Mosaic of gold: stones `across` to a repeat, each set by hand at a tilt of its own, so that a wall of them glints here
 * and there as it is walked past. Scrolls in a deeper gold are laid in it, and `jewel` here and there.
 */
export const goldMosaicTexture = ({
    seed,
    jewel,
    across = 170,
}: {
    seed: number;
    jewel: Rgb;
    across?: number;
}): TextureSet => {
    const stones = Array.from({ length: across * across }, (_, index) => {
        const [column, row] = [index % across, Math.floor(index / across)];
        const roll = (salt: string) => hashUnit(seed, column, row, salt);
        const inlay = inlayAt((column + 0.5) / across, (row + 0.5) / across, jewel);
        return {
            colour: inlay ?? golds[Math.floor(roll('gold') * golds.length)],
            shade: 0.9 + roll('shade') * 0.16,
            // Its edges are cut by eye.
            cut: 0.06 + roll('cut') * 0.06,
            roughness: 0.22 + roll('polish') * 0.2,
            tilt: [(roll('lean') - 0.5) * 0.34, (roll('nod') - 0.5) * 0.34],
        };
    });
    return new TexelCanvas(1024)
        .paint((texel, { u, v }) => {
            const [inX, inY] = [(u * across) % 1, (v * across) % 1];
            const { colour, shade, cut, roughness, tilt } =
                stones[Math.floor(v * across) * across + Math.floor(u * across)];
            const stone = smoothstep(-0.06, 0.08, Math.min(inX, inY, 1 - inX, 1 - inY) - cut);
            writeRgb(texel.color, mixRgb(mortar, colour, stone), shade);
            texel.relief = stone * 0.4;
            texel.roughness = stone > 0.5 ? roughness : 0.8;
            texel.tilt[0] = tilt[0] * stone;
            texel.tilt[1] = tilt[1] * stone;
        })
        .toTextureSet(1);
};

/**
 * A ceiling of gilded coffers, `count` to a repeat each way: a beaded frame stepping back three times to a ground of
 * `ground`, and on it a rosette of two rows of petals.
 */
export const giltCoffersTexture = ({ ground, count = 2 }: { ground: Rgb; count?: number }): TextureSet =>
    new TexelCanvas(1024)
        .paint((texel, { u, v }) => {
            const [x, y] = [((u * count) % 1) - 0.5, ((v * count) % 1) - 0.5];
            const edge = 0.5 - Math.max(Math.abs(x), Math.abs(y));
            const out = Math.hypot(x, y);
            const angle = Math.atan2(y, x);
            const petals = (reach: number, many: number, turn: number) =>
                clamp((reach * (0.72 + 0.28 * Math.abs(Math.cos((angle * many) / 2 + turn))) - out) / 0.05, 0, 1);
            const flower = Math.max(petals(0.24, 8, 0) * 0.55, petals(0.13, 8, Math.PI / 8) * 0.85);
            const boss = clamp((0.045 - out) / 0.03, 0, 1);
            const rosette = Math.max(flower, boss);
            // Three steps down from the beam between two coffers, a row of beads along the middle one.
            const steps = 1 - Math.floor(clamp(edge / 0.045, 0, 2.99)) / 3;
            const along = Math.abs(x) > Math.abs(y) ? y : x;
            const bead =
                edge > 0.05 && edge < 0.085 ? 0.2 * (1 - Math.min(1, Math.hypot((along * 26) % 1 || 0, 0))) : 0;
            const isGround = edge > 0.135 && rosette < 0.05;
            const relief = isGround ? 0 : edge > 0.135 ? 0.25 + rosette * 0.7 : steps + bead;
            const shine = 0.72 + relief * 0.32;
            writeRgb(texel.color, isGround ? ground : golds[1], isGround ? 1 : shine);
            texel.relief = relief * 3;
            texel.roughness = isGround ? 0.6 : 0.28;
        })
        .toTextureSet(1.4);
