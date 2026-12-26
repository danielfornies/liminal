import { describe, expect, it } from 'vitest';
import { atmosphereVector, channels } from '../../rendering/atmosphere/atmosphereBlend';
import type { ChunkCoordinates } from '../../types/world';
import { archetypeWeights } from '../archetypes';
import { chimneyCathedrals } from '../chimneyCathedrals';
import { liesOpen, openYardRoom } from '../openYards';
import { quarterOdds } from '../quarters';
import { chimneysHeaped, roofscapeOf } from '../roofChimneys';
import { worldConfig } from '../worldConfig';

const span = Array.from({ length: 30 }, (_, index) => index - 15);
const chunks: ChunkCoordinates[] = span.flatMap((x) => span.map((z) => ({ x, z })));

describe('open yards', () => {
    it('are bare ash from side to side, and no crowded yard has any', () => {
        const odds = archetypeWeights('gasworks');
        for (const chunk of chunks) {
            const rooms = Object.keys(quarterOdds(5, chunk, 'gasworks', odds, 'lonely'));
            if (liesOpen(5, chunk)) expect(rooms).toEqual([openYardRoom]);
            else expect(rooms).not.toContain(openYardRoom);
        }
    });

    it('have a clearer sky than the yards round them, by day as in every finish', () => {
        const [crowded, open] = [atmosphereVector('gasworks'), atmosphereVector('gasworks', 0, openYardRoom)];
        for (const channel of [channels.smog, channels.fogDensity, channels.clouds, channels.heat])
            expect(open[channel]).toBeLessThan(crowded[channel]);
        expect(atmosphereVector('gasworks', 0, 'slagRidges')).toEqual(crowded);
    });
});

describe('the plant on the roofs of the works', () => {
    const roofs = chunks.map((chunk) => ({ chunk, ...roofscapeOf(5, chunk) }));

    it('is the same however often it is asked for', () => {
        for (const { chunk, ...scape } of roofs.slice(0, 40)) expect(roofscapeOf(5, chunk)).toEqual(scape);
    });

    it('stands on its own roof, storey on storey, a chimney on every ledge it leaves', () => {
        for (const { storeys, chimneys } of roofs) {
            for (const [index, { from, to }] of storeys.entries()) {
                expect(from).toBe(index ? storeys[index - 1].to : 0);
                expect(to).toBeGreaterThan(from);
            }
            const ledges = [0, ...storeys.map(({ to }) => to)];
            for (const { at, radius, foot, top } of chimneys) {
                expect(ledges).toContain(foot);
                expect(top).toBeGreaterThan(foot + 5);
                for (const along of at) {
                    expect(along - radius).toBeGreaterThanOrEqual(0);
                    expect(along + radius).toBeLessThanOrEqual(worldConfig.chunkSize);
                }
            }
        }
    });

    it('is heaped into rises with low roofs between, some smoking and some on fire', () => {
        const peak = ({ chimneys }: (typeof roofs)[number]) => Math.max(0, ...chimneys.map(({ top }) => top));
        const high = roofs.filter(({ chunk }) => chimneysHeaped(5, chunk) > 0.7);
        const low = roofs.filter(({ chunk }) => chimneysHeaped(5, chunk) < 0.2);
        expect(high.length).toBeGreaterThan(50);
        expect(low.length).toBeGreaterThan(50);
        expect(Math.min(...high.map(peak))).toBeGreaterThan(Math.max(...low.map(peak)));
        expect(low.some(({ chimneys }) => !chimneys.length)).toBe(true);
        for (const poured of ['smoke', 'fire'] as const) {
            const pouring = roofs.filter(({ chimneys }) => chimneys.some(({ pours }) => pours === poured));
            expect(pouring.length).toBeGreaterThan(80);
        }
    });
});

describe('the cathedrals of chimneys past the works', () => {
    const range = chimneyCathedrals(5);

    it('are the same all through a dream, and others in another', () => {
        expect(chimneyCathedrals(5)).toEqual(range);
        expect(chimneyCathedrals(6)).not.toEqual(range);
    });

    it('stand clear of whoever looks at them, whichever way they look', () => {
        for (const { middle, cathedral } of range) {
            const reaches = cathedral.storeys.map(({ at, size }) => Math.hypot(...at) + Math.hypot(...size) / 2);
            expect(Math.hypot(...middle) - Math.max(...reaches)).toBeGreaterThan(95);
        }
        const bearings = range.map(({ middle }) => Math.atan2(middle[1], middle[0])).sort((a, b) => a - b);
        const gaps = bearings.map((bearing, index) => (bearings[index + 1] ?? bearings[0] + Math.PI * 2) - bearing);
        expect(Math.max(...gaps)).toBeLessThan(Math.PI / 2);
    });

    it('climb tier over tier to a spire, chimneys setting off from every height, and one of them on fire', () => {
        for (const seed of [1, 2, 3, 4, 5, 6])
            for (const { cathedral } of chimneyCathedrals(seed)) {
                const { chimneys, storeys, pipes, windows } = cathedral;
                const roof = Math.max(...storeys.map(({ to }) => to));
                const highest = chimneys.reduce((one, other) => (other.top > one.top ? other : one));
                expect(highest.at).toEqual([0, 0]);
                expect(highest.top).toBeGreaterThan(roof * 1.5);
                for (const [low, high] of [
                    [0.05, 0.3],
                    [0.3, 0.6],
                    [0.6, 1],
                ])
                    expect(chimneys.some(({ foot }) => foot > low * roof && foot < high * roof)).toBe(true);
                for (const { from, to } of pipes) expect(to[1]).toBeGreaterThan(from[1]);
                expect(windows).toHaveLength(5);
                expect(chimneys.filter(({ pours }) => pours === 'fire')).toHaveLength(1);
                expect(chimneys.some(({ pours }) => pours === 'smoke')).toBe(true);
            }
    });
});
