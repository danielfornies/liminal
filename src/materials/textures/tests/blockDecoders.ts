/* Readers of packed blocks, written from the formats' specifications apart from the writers they check. */

type Texels = number[][];
type Reader = (from: number, count: number) => number;

const readerOf = (block: Uint8Array): Reader => {
    const bit = (at: number) => (block[at >> 3] >> (at & 7)) & 1;
    return (from, count) => {
        let value = 0;
        for (let i = 0; i < count; i++) value |= bit(from + i) << i;
        return value;
    };
};

/** BC7's mode 6, the only one the game writes. */
export const readBc7 = (block: Uint8Array): Texels => {
    const read = readerOf(block);
    expect(read(0, 7)).toBe(64);
    const ends = [0, 1].map((end) =>
        [0, 1, 2, 3].map((channel) => (read(7 + channel * 14 + end * 7, 7) << 1) | read(63 + end, 1)),
    );
    const shares = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];
    return Array.from({ length: 16 }, (_, texel) => {
        const share = shares[texel ? read(64 + texel * 4, 4) : read(65, 3)];
        return ends[0].map((low, channel) => ((64 - share) * low + share * ends[1][channel] + 32) >> 6);
    });
};

export const readBc5 = (block: Uint8Array): Texels => {
    const channels = [0, 64].map((start) => {
        const read = readerOf(block);
        const [first, second] = [read(start, 8), read(start + 8, 8)];
        const values = [first, second];
        for (let i = 1; i < 7; i++) values.push(((7 - i) * first + i * second) / 7);
        // Ends the other way round would name six places and both extremes.
        expect(first).toBeGreaterThanOrEqual(second);
        return Array.from({ length: 16 }, (_, texel) => values[read(start + 16 + texel * 3, 3)]);
    });
    return Array.from({ length: 16 }, (_, texel) => channels.map((values) => values[texel]));
};
