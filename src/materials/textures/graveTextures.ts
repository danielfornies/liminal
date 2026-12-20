import { smoothstep } from '../../shared/math';
import { hashUnit } from '../../shared/random';
import { mixRgb, type Rgb, writeRgb } from './colors';
import { PeriodicNoise } from './PeriodicNoise';
import { TexelCanvas } from './TexelCanvas';

type Options = { seed: number; color: Rgb; size?: number };

const gap: Rgb = [0.07, 0.05, 0.035];

/**
 * Bones stacked as an ossuary stacks them: courses of long bones laid with their knuckled ends out, and
 * between them a course of skulls, eye sockets black, the gaps behind them darker still. Each knob and
 * skull is a little browner or paler than the next.
 */
export const boneStackTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    const rows = 8;
    const knobs = 8;
    const skulls = 8;
    const stain: Rgb = [0.45, 0.33, 0.2];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const row = Math.floor(v * rows);
            const skullRow = row % 2 === 1;
            const columns = skullRow ? skulls : knobs;
            const cell = u * columns;
            const column = Math.floor(cell);
            const [localX, localY] = [(cell - column) * 2 - 1, (v * rows - row) * 2 - 1];
            const id = hashUnit(seed, column, row);
            const tone = mixRgb(color, stain, id * 0.55 + noise.fractal(u, v, 6, 3) * 0.3);
            let shade = gap;
            let lit = 0;
            let height = 0;
            if (skullRow) {
                const crown = Math.hypot(localX * 0.9, (localY - 0.1) * 1.05);
                const jaw = Math.abs(localX) < 0.42 && localY > 0.35 && localY < 0.82;
                if (crown < 0.86 || jaw) {
                    height = Math.max(0, 1 - crown) * 0.8 + 0.2;
                    const eyes = [-0.36, 0.36].some((eye) => Math.hypot(localX - eye, localY - 0.12) < 0.2);
                    const nose = Math.abs(localX) < 0.07 && localY > 0.34 && localY < 0.52;
                    const teeth = jaw && localY > 0.6 && Math.sin(localX * 34) > 0.2;
                    lit = eyes || nose ? 0 : teeth ? 0.55 : 0.6 + height * 0.5;
                    if (eyes || nose) height = 0;
                    shade = mixRgb(gap, tone, lit);
                }
            } else {
                // Two knuckled ends side by side in each cell.
                const [pairX, pairY] = [localX - Math.sign(localX || 1) * 0.5, localY];
                const knob = Math.hypot(pairX, pairY);
                if (knob < 0.46) {
                    height = 1 - knob * 2;
                    const ring = smoothstep(0.25, 0.42, knob);
                    lit = 0.5 + height * 0.55 - ring * 0.22;
                    shade = mixRgb(gap, tone, lit);
                }
            }
            writeRgb(
                texel.color,
                shade,
                0.9 + (hashUnit(seed, Math.floor(u * size), Math.floor(v * size)) - 0.5) * 0.08,
            );
            texel.relief = height * 0.9 + noise.sample(u, v, 64) * 0.08;
            texel.roughness = lit > 0 ? 0.7 : 0.95;
        })
        .toTextureSet(3);
};

/**
 * A wall of burial niches cut into soft stone, in courses: most dark and shelved, some with the ends of
 * bones showing, some bricked up behind a slab of lime plaster scratched with a name or a cross.
 */
export const loculiWallTexture = ({ seed, color, size = 512 }: Options) => {
    const noise = new PeriodicNoise(seed);
    const columns = 4;
    const rows = 4;
    const bone: Rgb = [0.72, 0.65, 0.5];
    const plaster: Rgb = [0.74, 0.68, 0.56];
    const soot: Rgb = [0.38, 0.3, 0.22];
    return new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const [cellX, cellY] = [u * columns, v * rows];
            const [column, row] = [Math.floor(cellX), Math.floor(cellY)];
            const [localX, localY] = [(cellX - column) * 2 - 1, (cellY - row) * 2 - 1];
            const id = hashUnit(seed, column, row);
            const inside = Math.abs(localX) < 0.82 && Math.abs(localY) < 0.62;
            const rock = mixRgb(color, soot, noise.fractal(u, v, 5, 4) * 0.5);
            let tone = rock;
            let brightness = 0.82 + noise.fractal(u, v, 14, 3) * 0.35;
            texel.relief = 0.6 + noise.fractal(u, v, 24, 3) * 0.2;
            texel.roughness = 0.9;
            if (inside) {
                const edge = Math.min(0.82 - Math.abs(localX), 0.62 - Math.abs(localY));
                if (id < 0.32) {
                    // A sealed niche: a slab of plaster standing a little proud of the rock.
                    tone = mixRgb(plaster, soot, noise.fractal(u, v, 9, 3) * 0.4);
                    brightness = 0.95 - (1 - smoothstep(0, 0.1, edge)) * 0.2;
                    texel.relief = 0.78;
                    const scratch = Math.abs(localX) < 0.04 && Math.abs(localY + 0.1) < 0.36;
                    const bar = Math.abs(localY + 0.02) < 0.04 && Math.abs(localX) < 0.22;
                    if (scratch || bar) {
                        brightness *= 0.55;
                        texel.relief = 0.6;
                    }
                } else {
                    brightness = 0.1 + smoothstep(0, 0.16, edge) * 0.05;
                    texel.relief = 0.15;
                    if (id < 0.7 && localY > 0.15) {
                        const ends = Math.floor((localX + 1) * 3.5);
                        const knob = Math.hypot((((localX + 1) * 3.5) % 1) - 0.5, (localY - 0.38) * 2.2);
                        if (knob < 0.45 && ends % 2 === 0) {
                            tone = bone;
                            brightness = 0.7 - knob * 0.5;
                            texel.relief = 0.4;
                        }
                    }
                }
            }
            writeRgb(texel.color, tone, brightness);
        })
        .toTextureSet(2.4);
};
