import { polarOffset } from '../../shared/geometry';
import { clamp, smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

/**
 * The bed of a railway: broken stones a few centimetres across, crowded together every way up, each a grey of its own with a
 * face of it to the light, dark between them, and some brown with the dust off the rails. Tiles.
 */
export const ballastTexture = ({
    seed,
    tones,
    rust,
    stones = 38,
    size = 1024,
}: {
    seed: number;
    tones: readonly Rgb[];
    rust: Rgb;
    /** How many stones lie across one repeat. */
    stones?: number;
    size?: number;
}) => {
    const noise = new PeriodicNoise(seed);
    const each = Array.from({ length: stones ** 2 }, (_, stone) => {
        const draw = (salt: number) => hashUnit(seed, stone, salt);
        const turn = draw(3) * Math.PI * 2;
        const steep = 0.35 + draw(4) * 0.75;
        return {
            at: [0.12 + draw(1) * 0.76, 0.12 + draw(2) * 0.76],
            tilt: polarOffset(turn, steep),
            tone: tones[Math.floor(draw(5) * tones.length) % tones.length],
            shade: 0.72 + draw(6) * 0.5,
            high: draw(7),
        };
    });
    const wrapped = (cell: number) => ((cell % stones) + stones) % stones;
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [x, y] = [u * stones, v * stones];
            const [column, row] = [Math.floor(x), Math.floor(y)];
            let [nearest, second] = [9, 9];
            let owner = each[0];
            let away = [0, 0];
            for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) {
                    const stone = each[wrapped(row + dy) * stones + wrapped(column + dx)];
                    const [ax, ay] = [x - column - dx - stone.at[0], y - row - dy - stone.at[1]];
                    // Straight sides rather than round ones: broken, not rolled.
                    const distance = Math.max(Math.abs(ax * 0.9 + ay * 0.44), Math.abs(ay * 0.9 - ax * 0.44));
                    if (distance < nearest) {
                        second = nearest;
                        nearest = distance;
                        owner = stone;
                        away = [ax, ay];
                    } else if (distance < second) second = distance;
                }
            const face = smoothstep(0.02, 0.16, second - nearest);
            const grit = noise.sample(u, v, 200);
            const dust = smoothstep(0.5, 0.75, noise.fractal(u, v, 5, 3)) * 0.4;
            const lie = away[0] * owner.tilt[0] + away[1] * owner.tilt[1];
            const stone = mixRgb(owner.tone, rust, dust * (0.4 + owner.high * 0.6));
            writeRgb(texel.color, stone, (0.22 + 0.78 * face) * owner.shade * (0.92 + grit * 0.16) * (1 + lie * 0.22));
            texel.relief = clamp(face * (0.45 + owner.high * 0.25 + lie * 0.42), 0, 1);
            texel.roughness = 0.94;
        })
        .toTextureSet(3);
};
