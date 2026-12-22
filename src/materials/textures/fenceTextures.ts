import type { Rgb } from './colors';
import { writeRgb } from './colors';
import { TexelCanvas } from './TexelCanvas';

/** Diamonds of wire across a repeat of the texture, each way. */
const diamonds = 4;

/** Half a wire's thickness, as a share of a diamond. */
const halfWire = 0.075;

/** Chain-link: galvanised wire woven into diamonds, clear between them. */
export const chainLinkTexture = ({ color, size = 256 }: { color: Rgb; size?: number }) =>
    new TexelCanvas(size)
        .paint((texel, { u, v }) => {
            const off = (across: number) => Math.abs(across - Math.round(across));
            const [rising, falling] = [off((u + v) * diamonds), off((u - v) * diamonds)];
            const nearest = Math.min(rising, falling);
            // Rounded across the wire, and one wire passing over the other where they cross.
            const round = Math.max(0, 1 - nearest / halfWire);
            writeRgb(texel.color, color, 0.55 + 0.45 * round);
            texel.relief = round;
            texel.roughness = 0.45;
            texel.alpha = nearest < halfWire ? 1 : 0;
        })
        .toTextureSet(1);
