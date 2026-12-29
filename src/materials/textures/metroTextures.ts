import { smoothstep } from '../../shared/math';
import { hash, hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas, type TextureOptions, type TextureSet } from './TexelCanvas';

/**
 * The inside of a tunnel of cast iron rings: panels sunk between deep flanges, bolted through on every side, one ring after
 * another. Dust lies on every ledge, and rust shows as far as `rusted` says, from 0 to 1.
 */
export const ironRingTexture = ({
    seed,
    color,
    rust,
    rusted = 0.3,
    rings = 2,
    size = 512,
}: TextureOptions & {
    rust: Rgb;
    rusted?: number;
    /** Rings along one repeat; one panel to each goes round it. */
    rings?: number;
}): TextureSet => {
    const noise = new PeriodicNoise(seed);
    const dust: Rgb = [0.3, 0.27, 0.22];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const ring = Math.floor(u * rings);
            const [along, round] = [(u * rings) % 1, (v + (ring % 2) * 0.5) % 1];
            // Metres to the nearest flange, a panel being half as long along the tunnel as it is round it.
            const toRing = Math.min(along, 1 - along) * 0.5;
            const toEnd = Math.min(round, 1 - round);
            const edge = Math.min(toRing, toEnd);
            const flange = smoothstep(0.052, 0.04, edge);
            const joint = smoothstep(0.007, 0.003, edge);
            const shade = smoothstep(0.12, 0.05, edge) * (1 - flange);
            const boltsAt = (away: number, run: number, pitch: number) =>
                Math.hypot(away - 0.026, (((run / pitch) % 1) - 0.5) * pitch);
            const bolt = smoothstep(
                0.017,
                0.012,
                Math.min(boltsAt(toRing, round, 1 / 6), boltsAt(toEnd, along * 0.5, 0.5 / 3)),
            );
            const wear = noise.fractal(u, v, 9, 4);
            const bloom = smoothstep(0.75 - rusted * 0.45, 1.05 - rusted * 0.45, wear + shade * 0.2);
            const settled = smoothstep(0.35, 0.8, noise.fractal(u, v, 5, 3)) * 0.55;
            const tone = 0.86 + hashUnit(hash(seed, ring, Math.floor(v + (ring % 2) * 0.5)), 1) * 0.16;
            const iron = mixRgb(mixRgb(color, dust, settled), rust, bloom);
            writeRgb(texel.color, iron, tone + flange * 0.14 + bolt * 0.12 - joint * 0.5 - shade * 0.3);
            texel.relief = 0.25 + flange * 0.5 + bolt * 0.2 - joint * 0.4 + (wear - 0.5) * 0.06;
            texel.roughness = 0.62 + bloom * 0.25 + settled * 0.2;
        })
        .toTextureSet(3);
};
