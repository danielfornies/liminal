import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

/**
 * Sheets folded flat and piled: six thick folds one on another, each rounded over at its edge with the dark of the next
 * fold under it, no two quite as thick, as white or as straight.
 */
export const foldedLinenTexture = ({ seed, color, size = 256 }: { seed: number; color: Rgb; size?: number }) => {
    const noise = new PeriodicNoise(seed);
    const folds = 6;
    const crease: Rgb = [0.2, 0.18, 0.16];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const at = v * folds + (noise.fractal(u, v, 3, 2) - 0.5) * 0.35;
            const fold = ((Math.floor(at) % folds) + folds) % folds;
            const across = (at - Math.floor(at)) * 2 - 1;
            const round = Math.sqrt(Math.max(0, 1 - across * across));
            // A sheet folded in three shows its own leaves along the edge.
            const leaf = Math.abs(Math.sin(at * Math.PI * 3)) ** 0.4;
            const tone = mixRgb(color, [0.62, 0.58, 0.5], hashUnit(seed, fold, 3) * 0.35);
            const lit = Math.min(1, round * 1.15) * (0.82 + leaf * 0.18);
            writeRgb(texel.color, mixRgb(crease, tone, lit), 0.96 + noise.sample(u, v, 40) * 0.05);
            texel.relief = round * 0.85 + leaf * 0.12;
            texel.roughness = 0.95;
        })
        .toTextureSet(3);
};
