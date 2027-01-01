import type { BlockBits } from './blockBits';
import { blockLine, blockTexels, fitLine, type LineFit, lineScale, roundToBytes, turnRoundLine } from './blockLine';

/*
 * The formats the graphics cards of computers read, as Direct3D 11 defines them: BC7 for colours, in its mode 6 alone, one
 * line of sixteen places through all four channels, and BC5 for two channels that have nothing to do with each other, each
 * on a line of eight places of its own.
 */

const line = blockLine();

/** BC7's sixteen places, in 64ths of the way. */
const places = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64].map((share) => share / 64);

/** The lowest bit, which the channels of an end share, that leaves it nearest to where it should be. */
const roundEnd = (end: Float32Array): void => {
    let [best, bestBit] = [Number.POSITIVE_INFINITY, 1];
    for (const bit of [1, 0]) {
        // What is opaque stays so, for which the bit has to be 1.
        if (bit === 0 && end[3] > 254.5) continue;

        let error = 0;
        for (const value of end) error += (Math.min(127, Math.round((value - bit) / 2)) * 2 + bit - value) ** 2;
        if (error < best) [best, bestBit] = [error, bit];
    }
    for (let c = 0; c < end.length; c++)
        end[c] = Math.max(0, Math.min(127, Math.round((end[c] - bestBit) / 2))) * 2 + bestBit;
};

const colorFit: LineFit = {
    channels: { from: 0, count: 4 },
    scale: lineScale(places),
    round: ({ low, high }) => {
        roundEnd(low);
        roundEnd(high);
    },
};

/** Writes a block of colour and coverage as BC7. */
export const writeBc7 = (texels: Float32Array, bits: BlockBits): void => {
    fitLine(texels, colorFit, line);
    // The highest bit of the first texel's place is left out, and so has to be 0.
    if (line.picks[0] >= places.length / 2) turnRoundLine(line, places.length);
    bits.put(1 << 6, 7);
    for (let c = 0; c < 4; c++) bits.put(line.low[c] >> 1, 7).put(line.high[c] >> 1, 7);
    bits.put(line.low[0] & 1, 1).put(line.high[0] & 1, 1);
    for (let texel = 0; texel < blockTexels; texel++) bits.put(line.picks[texel], texel ? 4 : 3);
};

/** BC5's eight places for a channel. */
const steps = 8;

const channelFits = [0, 1].map(
    (from): LineFit => ({
        channels: { from, count: 1 },
        scale: lineScale(Array.from({ length: steps }, (_, step) => step / (steps - 1))),
        round: roundToBytes,
    }),
);

/** Writes the red and the green of a block as BC5. */
export const writeBc5 = (texels: Float32Array, bits: BlockBits): void => {
    for (const fit of channelFits) {
        fitLine(texels, fit, line);
        const [low, high] = [line.low[0], line.high[0]];
        bits.put(high, 8).put(low, 8);
        // The ends come first, the high one before the low, then the places between them from the high one down.
        for (let texel = 0; texel < blockTexels; texel++) {
            const pick = line.picks[texel];
            bits.put(low === high || pick === steps - 1 ? 0 : pick === 0 ? 1 : steps - pick, 3);
        }
    }
};
