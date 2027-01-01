import { type BlockBits, blockBytes } from './blockBits';
import { blockLine, blockTexels, fitLine, type LineFit, lineScale, roundToBytes, turnRoundLine } from './blockLine';

/*
 * The format phones and Apple's own chips read, as Khronos defines it (Data Format Specification, § ASTC), in blocks of four
 * texels by four. A block says for itself how it is laid out. Four layouts are written here, each with its ends in whole
 * bytes and as many places along the line as the bits left allow.
 */

/**
 * Digits in base 3 or 5, packed a group to one code. The code is laid among the group's plain bits in `pieces`, one after
 * each, and `codes` tells it by the number the digits make.
 */
type Digits = { base: 3 | 5; pieces: readonly number[]; codes: Uint8Array };

const bitsOf = (value: number, high: number, low: number): number => (value >> low) & ((1 << (high - low + 1)) - 1);

/** The five digits in base 3 a byte stands for, the first lowest. */
const tritsOf = (code: number): number[] => {
    const isLong = bitsOf(code, 4, 2) === 7;
    const c = isLong ? (bitsOf(code, 7, 5) << 2) | bitsOf(code, 1, 0) : bitsOf(code, 4, 0);
    const last = isLong
        ? [2, 2]
        : bitsOf(code, 6, 5) === 3
          ? [bitsOf(code, 7, 7), 2]
          : [bitsOf(code, 6, 5), bitsOf(code, 7, 7)];
    const pair = (high: number, low: number) => (high << 1) | (low & ~high & 1);
    if (bitsOf(c, 1, 0) === 3) return [pair(bitsOf(c, 3, 3), bitsOf(c, 2, 2)), bitsOf(c, 4, 4), 2, ...last];
    if (bitsOf(c, 3, 2) === 3) return [bitsOf(c, 1, 0), 2, 2, ...last];

    return [pair(bitsOf(c, 1, 1), bitsOf(c, 0, 0)), bitsOf(c, 3, 2), bitsOf(c, 4, 4), ...last];
};

/** The three digits in base 5 seven bits stand for, the first lowest. */
const quintsOf = (code: number): number[] => {
    if (bitsOf(code, 2, 1) === 3 && bitsOf(code, 6, 5) === 0) {
        const first = code & 1;
        return [4, 4, (first << 2) | ((bitsOf(code, 4, 4) & ~first & 1) << 1) | (bitsOf(code, 3, 3) & ~first & 1)];
    }
    const isLong = bitsOf(code, 2, 1) === 3;
    const c = isLong ? (bitsOf(code, 4, 3) << 3) | ((~bitsOf(code, 6, 5) & 3) << 1) | (code & 1) : bitsOf(code, 4, 0);
    const last = isLong ? 4 : bitsOf(code, 6, 5);
    return bitsOf(c, 2, 0) === 5 ? [bitsOf(c, 4, 3), 4, last] : [bitsOf(c, 2, 0), bitsOf(c, 4, 3), last];
};

const digitsOf = (base: 3 | 5, pieces: readonly number[], decode: (code: number) => number[]): Digits => {
    const codes = new Uint8Array(base ** pieces.length);
    // The lowest code of those that stand for the same digits wins, since a group cut short has nothing in its high bits.
    for (let code = (1 << pieces.reduce((sum, piece) => sum + piece)) - 1; code >= 0; code--)
        codes[decode(code).reduceRight((number, digit) => number * base + digit, 0)] = code;
    return { base, pieces, codes };
};

const trits = digitsOf(3, [2, 2, 1, 2, 1], tritsOf);
const quints = digitsOf(5, [3, 2, 2], quintsOf);

/**
 * How finely the places along a line are told: `range` and `isFine` as the layout's first bits say it, and how many plain
 * `bits` a place takes under its digit, if it has one.
 */
type Precision = { range: number; isFine: boolean; bits: number; digits?: Digits };

/** What the unpacking of a place multiplies its digit by, for each base and number of plain bits. */
const digitFactors: Record<Digits['base'], Partial<Record<number, number>>> = { 3: { 1: 50, 2: 23 }, 5: {} };

/** The share of the way each value a place may be written as stands for, in 64ths. */
const shareOf = (value: number, { bits, digits }: Precision): number => {
    const plain = value & ((1 << bits) - 1);
    const spread = (share: number) => (share > 32 ? share + 1 : share);
    if (!digits) return spread((value << (6 - bits)) | (value >> (2 * bits - 6)));

    const digit = value >> bits;
    if (bits === 0) return spread((digits.base === 3 ? [0, 32, 63] : [0, 16, 32, 47, 63])[digit]);

    const flip = plain & 1 ? 127 : 0;
    const factor = digitFactors[digits.base][bits];
    if (factor === undefined) throw new Error(`No layout has places of a digit and ${bits} bits`);

    const turned = (digit * factor + (bits > 1 ? (plain >> 1) * 0b1000101 : 0)) ^ flip;
    return spread((flip & 0x20) | (turned >> 2));
};

/** Every place of a precision, in order along the line, and the value each is written as. */
const placesOf = (precision: Precision) => {
    const count = (precision.digits?.base ?? 1) << precision.bits;
    const values = Array.from({ length: count }, (_, value) => value).sort(
        (a, b) => shareOf(a, precision) - shareOf(b, precision),
    );
    return { values, scale: lineScale(values.map((value) => shareOf(value, precision) / 64)) };
};

/** How the ends of a line are written, by the number the format gives each way. */
const endModes = { luminance: 0, luminanceAlpha: 4, color: 8, colorAlpha: 12 } as const;

/** A layout of blocks of four texels by four: its first bits, its places, and the way each of its lines is fitted. */
const layoutOf = (precision: Precision, ends: keyof typeof endModes, channels: readonly LineFit['channels'][]) => {
    const { range, isFine } = precision;
    const { values, scale } = placesOf(precision);
    const isDouble = channels.length > 1;
    return {
        precision,
        values,
        /** The size of the grid, the range of its places, one set of colours, and the way the ends are written. */
        head:
            ((range >> 1) & 1) |
            (((range >> 2) & 1) << 1) |
            ((range & 1) << 4) |
            (1 << 6) |
            (Number(isFine) << 9) |
            (Number(isDouble) << 10) |
            (endModes[ends] << 13),
        fits: channels.map((through): LineFit => ({ channels: through, scale, round: roundToBytes })),
    };
};
type Layout = ReturnType<typeof layoutOf>;
const headBits = 17;

const brightnessOf = ([red, green, blue]: Float32Array): number => red + green + blue;

const opaqueLayout = layoutOf({ range: 3, isFine: true, bits: 2, digits: trits }, 'color', [{ from: 0, count: 3 }]);
const coveredLayout = layoutOf({ range: 6, isFine: false, bits: 1, digits: trits }, 'colorAlpha', [
    { from: 0, count: 4 },
]);
const pairLayout = layoutOf({ range: 5, isFine: false, bits: 0, digits: quints }, 'luminanceAlpha', [
    { from: 0, count: 1 },
    { from: 1, count: 1 },
]);
const greenLayout = layoutOf({ range: 7, isFine: true, bits: 5 }, 'luminance', [{ from: 1, count: 1 }]);

/** The places of a block in the order they are written: each texel's on every line, as the values they are written as. */
const written = new Uint8Array(blockTexels * 2);

/** Writes the first `count` of `written` from the block's last bit backwards, and says how many bits they took. */
const writePlaces = (bits: BlockBits, count: number, { bits: plain, digits }: Precision): number => {
    let taken = 0;
    const put = (value: number, size: number) => {
        bits.putBackwards(value, size, taken);
        taken += size;
    };
    if (!digits) {
        for (let index = 0; index < count; index++) put(written[index], plain);
        return taken;
    }
    const { base, pieces, codes } = digits;
    for (let start = 0; start < count; start += pieces.length) {
        const end = Math.min(start + pieces.length, count);
        let number = 0;
        for (let index = end - 1; index >= start; index--) number = number * base + (written[index] >> plain);
        let code = codes[number];
        for (let index = start; index < end; index++) {
            const piece = pieces[index - start];
            put(written[index], plain);
            put(code, piece);
            code >>= piece;
        }
    }
    return taken;
};

const lines = [blockLine(), blockLine()];

const write = (texels: Float32Array, { fits, values, head, precision }: Layout, bits: BlockBits): void => {
    bits.put(head, headBits);
    const { count } = fits[0].channels;
    for (const [index, fit] of fits.entries()) {
        const line = lines[index];
        fitLine(texels, fit, line);
        // Ends in three colours or more are read the other way where the second is the darker.
        if (count > 2 && brightnessOf(line.high) < brightnessOf(line.low)) turnRoundLine(line, values.length);
        for (let c = 0; c < count; c++) bits.put(line.low[c], 8).put(line.high[c], 8);
        for (let texel = 0; texel < blockTexels; texel++)
            written[texel * fits.length + index] = values[line.picks[texel]];
    }
    const taken = writePlaces(bits, blockTexels * fits.length, precision);
    // The second line is the alpha's.
    if (fits.length > 1) bits.at(blockBytes * 8 - taken - 2).put(3, 2);
};

/** Writes a block of colour and coverage. */
export const writeAstcColor = (texels: Float32Array, bits: BlockBits): void => {
    let isOpaque = true;
    for (let texel = 0; texel < blockTexels; texel++) isOpaque &&= texels[texel * 4 + 3] === 255;
    write(texels, isOpaque ? opaqueLayout : coveredLayout, bits);
};

/** Writes the red and the green of a block, each as finely as the other: the red is read from all three colours, the green from the alpha. */
export const writeAstcPair = (texels: Float32Array, bits: BlockBits): void => write(texels, pairLayout, bits);

/** Writes the green of a block alone, which is read from all three colours. */
export const writeAstcGreen = (texels: Float32Array, bits: BlockBits): void => write(texels, greenLayout, bits);
