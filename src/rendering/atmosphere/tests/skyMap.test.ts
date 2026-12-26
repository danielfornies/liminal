import { atmosphereVector, channels } from '../atmosphereBlend';
import { shareOfSky, soften } from '../skyMap';

const size = 34;

/** The sky's haze along a line of cells across the border between two places, at the middle of the map. */
const acrossBorder = (left: Float32Array, right: Float32Array): number[] => {
    const values = new Float32Array(size * size);
    const shares = new Float32Array(size * size);
    for (let cell = 0; cell < values.length; cell++) {
        const place = cell % size < size / 2 ? left : right;
        shares[cell] = shareOfSky(place);
        values[cell] = place[channels.fog] * shares[cell];
    }
    for (const map of [values, shares]) soften(map, size, 1, 3);
    const row = (size / 2) * size;
    return Array.from({ length: size }, (_, column) => values[row + column] / shares[row + column]);
};

const [downs, cave, winter] = (['downs', 'cave', 'winter'] as const).map((zone) => atmosphereVector(zone));

describe("the sky's map", () => {
    test('a cave beside open land leaves no mark on the sky over it', () => {
        const haze = acrossBorder(downs, cave);
        const own = downs[channels.fog];
        for (const seen of haze.slice(0, size / 2 + 2)) expect(Math.abs(seen - own)).toBeLessThan(own * 0.05);
    });

    test('a room far from any open air keeps the sky of its own place', () => {
        const haze = acrossBorder(cave, cave);
        for (const seen of haze) expect(seen).toBeCloseTo(cave[channels.fog], 5);
    });

    test('two open places run into one another with no edge between them', () => {
        const haze = acrossBorder(downs, winter);
        const whole = Math.abs(downs[channels.fog] - winter[channels.fog]);
        for (let at = 1; at < haze.length; at++) expect(Math.abs(haze[at] - haze[at - 1])).toBeLessThan(whole * 0.16);
    });
});
