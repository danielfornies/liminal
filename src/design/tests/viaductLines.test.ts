import { describe, expect, test } from 'vitest';
import { type ChunkCoordinates, sides } from '../../types/world';
import { neighborOf } from '../../world/chunkKeys';
import { WorldLayout } from '../../world/WorldLayout';
import { emptySave } from '../../world/worldSave';
import { parseSteps } from '../dreamSteps';
import { spansNear, viaductConfig, viaductRooms, viaductWay } from '../viaductLines';

const around: ChunkCoordinates[] = Array.from({ length: 24 * 24 }, (_, index) => ({
    x: (index % 24) - 18,
    z: Math.floor(index / 24) - 36,
}));

describe('the roads of the viaducts', () => {
    const { steps } = parseSteps('parking,viaduct,viaduct,megastructure');
    const layout = new WorldLayout(7, { ...emptySave(), steps });
    const rooms = around
        .filter((chunk) => layout.zoneOf(chunk) === 'viaduct')
        .map((chunk) => ({ chunk, info: layout.commitInfo(chunk) }));

    test('run on from room to room, with the air between one and the next', () => {
        expect(rooms.length).toBeGreaterThan(60);
        const count = { through: { open: 0, all: 0 }, apart: { open: 0, all: 0 } };
        for (const { chunk, info } of rooms)
            for (const side of sides) {
                const next = neighborOf(chunk, side);
                const way = layout.zoneOf(next) === 'viaduct' ? viaductWay(7, [chunk, next]) : undefined;
                if (!way || info.edges[side].rise !== 0) continue;

                count[way].all++;
                if (info.edges[side].shape.kind === 'open') count[way].open++;
            }
        expect(count.through.open / count.through.all).toBeGreaterThan(0.85);
        expect(count.apart.all).toBeGreaterThan(40);
        // A road crosses where the walk would have no other way on.
        expect(count.apart.open / count.apart.all).toBeLessThan(0.3);
    });

    test('have booths, signs and places to pull in along them', () => {
        const laid = new Set<string>(rooms.map(({ info }) => info.record.archetype));
        for (const room of viaductRooms) expect(laid).toContain(room);
    });

    test('have others over and under them, none so near that it is in the way', () => {
        const { under, over } = viaductConfig.spans;
        const spans = rooms.flatMap(({ chunk, info }) =>
            spansNear(7, [chunk.x * 16 + 8, chunk.z * 16 + 8], info.elevation, 12).map(
                ({ height }) => height - info.elevation,
            ),
        );
        expect(spans.length / rooms.length).toBeGreaterThan(1);
        expect(spans.some((height) => height > 0)).toBe(true);
        expect(spans.some((height) => height < 0)).toBe(true);
        expect(spans.every((height) => height <= -under || height >= over)).toBe(true);
    });

    test('are laid in no world planned before them', () => {
        const older = new WorldLayout(7, { ...emptySave(), journey: 55 });
        expect(around.filter((chunk) => older.zoneOf(chunk) === 'viaduct')).toEqual([]);
    });
});
