import { poolMistConfig, type SteamSource, wispsOver } from '../PoolMist';

const pool = (x0: number, z0: number, x1: number, z1: number, mist = 1): SteamSource => ({
    kind: 'pool',
    rect: { x0, z0, x1, z1 },
    top: 2.5,
    steam: mist,
});

describe('pool mist', () => {
    test('wisps rise from the water, clear of the pool edge, the low bank further in', () => {
        const wisps = wispsOver([pool(10, 20, 16, 24)]);
        expect(wisps.length).toBeGreaterThan(10);
        for (const { from, kind } of wisps) {
            const inset = poolMistConfig.inset[kind];
            expect(from[0]).toBeGreaterThanOrEqual(10 + inset);
            expect(from[0]).toBeLessThanOrEqual(16 - inset);
            expect(from[2]).toBeGreaterThanOrEqual(20 + inset);
            expect(from[2]).toBeLessThanOrEqual(24 - inset);
            expect(from[1]).toBe(2.5);
        }
    });

    test('most of the steam lies low along the water, and some curls up out of it', () => {
        const wisps = wispsOver([pool(0, 0, 12, 8)]);
        const plumes = wisps.filter(({ kind }) => kind === 'plume').length;
        expect(plumes).toBeGreaterThan(0);
        expect(plumes).toBeLessThan(wisps.length / 2);
    });

    test('a pool narrower than the bank keeps it down its middle', () => {
        for (const { from } of wispsOver([pool(0, 0, 1, 6)])) {
            expect(from[0]).toBeGreaterThanOrEqual(poolMistConfig.inset.plume);
            expect(from[0]).toBeLessThanOrEqual(1 - poolMistConfig.inset.plume);
        }
    });

    test('steam off hot stones all goes up, from anywhere on them, and a small stove makes some', () => {
        const wisps = wispsOver([{ ...pool(3, 3, 3.5, 3.5, 0.8), kind: 'stones' }]);
        expect(wisps.length).toBeGreaterThan(3);
        for (const { from, kind } of wisps) {
            expect(kind).toBe('plume');
            expect(from[0]).toBeGreaterThanOrEqual(3);
            expect(from[0]).toBeLessThanOrEqual(3.5);
        }
    });

    test('a pool steams the same way every time it comes near', () => {
        expect(wispsOver([pool(10, 20, 16, 24)])).toEqual(wispsOver([pool(10, 20, 16, 24)]));
    });

    test('warmer water steams more thickly, and cold water not at all', () => {
        expect(wispsOver([pool(0, 0, 6, 4, 0.4)]).length).toBeLessThan(wispsOver([pool(0, 0, 6, 4, 1)]).length);
        expect(wispsOver([pool(0, 0, 6, 4, 0)])).toHaveLength(0);
    });

    test('the nearest pools get their wisps first, and there are never more than it can draw', () => {
        const pools = Array.from({ length: 10 }, (_, index) => pool(index * 20, 0, index * 20 + 12, 10));
        const wisps = wispsOver(pools);
        expect(wisps).toHaveLength(poolMistConfig.capacity);
        expect(wisps[0].from[0]).toBeLessThan(12);
        expect(wisps.filter(({ from }) => from[0] < 12)).toHaveLength(poolMistConfig.perSource);
    });
});
