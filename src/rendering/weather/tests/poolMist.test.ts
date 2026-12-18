import { poolMistConfig, type SteamingPool, wispsOver } from '../PoolMist';

const pool = (x0: number, z0: number, x1: number, z1: number, mist = 1): SteamingPool => ({
    rect: { x0, z0, x1, z1 },
    water: 2.5,
    mist,
});

describe('pool mist', () => {
    test('wisps rise from the water, clear of the pool edge', () => {
        const wisps = wispsOver([pool(10, 20, 16, 24)]);
        expect(wisps.length).toBeGreaterThan(10);
        const { inset } = poolMistConfig;
        for (const { from } of wisps) {
            expect(from[0]).toBeGreaterThanOrEqual(10 + inset);
            expect(from[0]).toBeLessThanOrEqual(16 - inset);
            expect(from[2]).toBeGreaterThanOrEqual(20 + inset);
            expect(from[2]).toBeLessThanOrEqual(24 - inset);
            expect(from[1]).toBe(2.5);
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
        expect(wisps.filter(({ from }) => from[0] < 12)).toHaveLength(poolMistConfig.perPool);
    });
});
